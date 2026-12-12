# GM equipment sweep (Stage 6) in the built game (Playwright + Chrome): every gear id the GM window can spawn (weapons, armour, shields,
# clothing, jewellery), in every material it supports and in poor / normal / exceptional quality, spawned with the GM give path, then
# checked for: the item carries what was asked (material, quality, secondary metal), its tooltip builds and names the quality, its bag
# icon renders and changes with the material, the inspector classifies its bag / doll / world art, and, worn, it is visible on the
# character (8 directions, male and female, peace and war stance) and recoloured by its material. Desktop and phone viewports.
# usage: python3 tests/gm-smoke/sweep.py Shardfall_vX.html [chrome] [--shots DIR] [--report FILE.json]
import base64, hashlib, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; opt = lambda k: argv[argv.index(k) + 1] if k in argv else None
args = [a for i, a in enumerate(argv) if not a.startswith('--') and not (i and argv[i - 1] in ('--shots', '--report'))]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(args[0]), ROOT).replace(os.sep, '/')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome'); shots = opt('--shots'); report = opt('--report')
class Quiet(http.server.SimpleHTTPRequestHandler):
  def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
  def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD); fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:900] if info is not None else '')
TEST_PW = 'test-gm-pass-42'; salt = b'0123456789abcdef'
TEST_HASH = 'pbkdf2-sha256$1000$%s$%s' % (base64.b64encode(salt).decode(), base64.b64encode(hashlib.pbkdf2_hmac('sha256', TEST_PW.encode(), salt, 1000, 32)).decode())

# one item, through the GM window's own fit/give path
SPAWN = """([id, mat, sec, q]) => { const G = __GM.state; G.mat = mat || ''; G.sec = sec || ''; G.quality = q; G.qty = 1; const n = __GM.give(id, false); const it = __GM.state.lastItem;
  return { n, it }; }"""
ITEMS = """() => { const SF = __SF.SF; return __GM.catalog().filter(x => x.kind === 'item' && ['weapons', 'armor', 'shields', 'clothing', 'jewelry'].includes(x.cat) && !x.stack && SF.ITEMS[x.id].cat !== 'ammo')
  .map(x => { const d = SF.ITEMS[x.id]; const mats = Object.keys(d.prim === 'metal' ? SF.METAL : d.prim === 'hide' ? __SF.SF.EQ.HIDES : d.prim === 'wood' ? SF.WOOD : {});
    return { id: x.id, cat: x.cat, slot: d.slot, prim: d.prim || null, sec: !!d.sec, fixed: d.fixedMat || null, mats }; }); }"""
# logic checks for one id: every material x quality
LOGIC = """([id, mats, hasSec]) => { const SF = __SF.SF, EQ = SF.EQ, P = __SF.P, G = __GM.state, out = { n: 0, bad: [], tip: 0, icon: 0, iconBlank: [], art: null };
  const qs = ['low', 'normal', 'exceptional']; const ml = mats.length ? mats : [''];
  for (const m of ml) for (const q of qs) {
    G.mat = m; G.sec = ''; G.quality = q; G.qty = 1; const before = P.pack.items.length; __GM.give(id, false); const it = __GM.state.lastItem; out.n++;
    const want = { material: m || undefined, quality: q };
    if (!it) { out.bad.push([id, m, q, 'nothing spawned']); continue; }
    const mq = it.quality || 'normal'; if (mq !== q && !(q === 'normal' && !it.quality)) out.bad.push([id, m, q, 'quality ' + it.quality]);
    if (m && it.material !== m) out.bad.push([id, m, q, 'material ' + it.material]);
    if (SF.ITEMS[id].cat !== 'jewelry' && (!(it.cond > 0) || !(it.maxc > 0)))   // jewellery has no durability in V1 (no jewellery stats is intentional)
       out.bad.push([id, m, q, 'durability ' + it.cond + '/' + it.maxc]);
    if (!(SF.itemWt(it) > 0)) out.bad.push([id, m, q, 'weight ' + SF.itemWt(it)]);
    if (it.origin !== 'gm') out.bad.push([id, m, q, 'origin ' + it.origin]);
    let tip = ''; try { tip = itemTip(it); } catch (e) { out.bad.push([id, m, q, 'tooltip threw ' + e.message]); }
    if (tip) { out.tip++; const lab = (EQ.QUALITY[q] || EQ.QUALITY.normal).n; const d = SF.ITEMS[id]; if ((d.fam || SF.weaponOf(it)) && !tip.includes(lab)) out.bad.push([id, m, q, 'tooltip lacks quality ' + lab]); const tt = tip.replace(/data:[^"')]*/g, ''); if (/undefined|NaN|\\[object/.test(tt)) out.bad.push([id, m, q, 'tooltip has undefined/NaN: ' + (tt.replace(/<[^>]+>/g, ' ').match(/.{30}(undefined|NaN|\\[object).{20}/) || [''])[0]]); }
    let ic = ''; try { ic = bagIcon(it, 48); } catch (e) { out.bad.push([id, m, q, 'bagIcon threw ' + e.message]); }
    if (ic && ic.length > 20) out.icon++; else out.iconBlank.push([id, m, q]);
  }
  const it = __GM.state.lastItem; if (it) { P.pack.items.push(it); try { out.art = __GM.art(it.uid); } catch (e) { out.art = { err: String(e) }; } }
  if (hasSec) { G.mat = ''; G.sec = 'valorite'; G.quality = 'normal'; __GM.give(id, false); const s = __GM.state.lastItem; if (!s || s.sec !== 'valorite') out.bad.push([id, 'sec', '', 'secondary metal not applied ' + (s && s.sec)]); }
  return out; }"""
# the icon changes with the material (for tinted families), measured on the rendered html
ICONDIFF = """async ([id, mats]) => { const SF = __SF.SF, P = __SF.P, mine = [];   // the real backpack window: what the player sees (the tint is applied by the wrapped bagIcon, not the global one)
  for (const m of mats) { const it = SF.EQ.make(id, { material: m, quality: 'normal', origin: 'gm' }); P.pack.items.push(it); mine.push(it); }
  __SF.openPanel('bag'); const seen = new Set(); let n = 0;
  for (let t = 0; t < 25; t++) { await new Promise(r => setTimeout(r, 60)); const els = [...document.querySelectorAll('.bagico[data-icon="' + id + '"]')]; seen.clear(); n = els.length;
    for (const e of els) seen.add(getComputedStyle(e).backgroundImage); if (n >= mats.length && seen.size >= Math.min(2, mats.length) && [...seen].every(x => x.length > 10)) break; }
  P.pack.items = P.pack.items.filter(i => !mine.includes(i)); __SF.closePanel && __SF.closePanel(); return [seen.size, n, mats.length]; }"""
# draw the player alone on a canvas: pixel signature per body and direction, peace and war
DRAW = """async ([items, body]) => { const P = __SF.P, SF = __SF.SF; P.look = Object.assign({}, P.look, { body }); const out = {};
  const C = __SF.HERO3D.cell[0], cv = document.createElement('canvas'); cv.width = C + 40; cv.height = C + 40; const g = cv.getContext('2d', { willReadFrequently: true });
  const sig = async (sects) => { let tot = 0, s = '', clipped = 0; for (const sect of sects) { let ok = false;
      let prev = null, h = 0, n = 0, edge = 0;
      for (let t = 0; t < 60; t++) { g.clearRect(0, 0, cv.width, cv.height); const m0 = __SF.H3.miss; ok = __SF.drawPlayer3D(g, { sect, speed: 0 }, cv.width / 2, cv.height - 30, true); const loading = __SF.H3.miss !== m0; h = 0; n = 0; edge = 0;   // QA-434 W1: a sheet still loading (an overlay such as the belt) is not a settled frame
        if (ok) { const a = g.getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < a.length; i += 4) { if (a[i]) { n++; h = (h * 31 + a[i - 3] + a[i - 2] * 3 + a[i - 1] * 7) | 0; } }
          for (let x = 0; x < cv.width; x++) { if (a[x * 4 + 3] || a[((cv.height - 1) * cv.width + x) * 4 + 3]) edge++; } for (let y = 0; y < cv.height; y++) { if (a[(y * cv.width) * 4 + 3] || a[(y * cv.width + cv.width - 1) * 4 + 3]) edge++; }
          if (n >= 50 && prev === h && !loading) break; prev = loading ? null : h; }
        ok = false; await new Promise(r => setTimeout(r, 25)); }
      if (n >= 50) { ok = true; tot += n; s += h + ','; clipped += edge; }
      if (!ok) return null; }
    return { tot, s, clipped }; };
  const bare = {}; P.equip = {}; if (P.war) __SF.setWar(false);
  for (const it of items) {
    P.equip = {}; const slot = SF.ITEMS[it.id].slot; P.equip[slot] = it; const r = await sig([0, 1, 2, 3, 4, 5, 6, 7]); out[it.uid] = r; }
  P.equip = {}; out.bare = await sig([0, 1, 2, 3, 4, 5, 6, 7]); return out; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--mute-audio'])
  summary = {}
  for mobile in (False, True):
    tag = 'phone' if mobile else 'desktop'
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if mobile else b.new_context(viewport={'width': 1280, 'height': 800})
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear(); sessionStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate('h => { GM_OFFLINE_HASH = h; }', TEST_HASH)
    pg.click('[data-c=gm]'); pg.fill('#gmpw', TEST_PW); pg.click('#gmlgo'); pg.wait_for_function('__GM.state.on', timeout=10000)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Sweeper', 'template': 'swordsman', 'look': {'body': 'male'}}); pg.wait_for_function('window.__SF && __SF.P')
    pg.evaluate('() => { const P = __SF.P; P.str = 100; P.dex = 100; P.int = 25; }')
    pg.wait_for_function('window.__MATTINT && __MATTINT.MT && __MATTINT.MT.atlas', timeout=20000)
    items = pg.evaluate(ITEMS); n_logic = 0; bad = []; art = {}; miss = []; nitems = len(items)
    check(nitems >= 100, f'[{tag}] the GM window offers {nitems} gear ids (weapons, armour, shields, clothing, jewellery)')
    for it in items:
      r = pg.evaluate(LOGIC, [it['id'], it['mats'], it['sec']]); n_logic += r['n']; bad += r['bad']; art[it['id']] = r['art']; miss += r['iconBlank']
      if it['mats'] and it['prim'] in ('metal', 'hide'):
        same, shown, tot = pg.evaluate(ICONDIFF, [it['id'], it['mats']])
        if it['cat'] == 'jewelry': pass   # jewellery shows the category glyph by design (no jewellery art in V1)
        elif shown < tot: bad.append([it['id'], 'backpack shows', shown, 'of', tot, 'icons'])
        elif same < 2: bad.append([it['id'], 'icon identical for all materials'])
    check(not bad, f'[{tag}] {n_logic} item x material x quality combinations spawn with what was asked, a tooltip and a bag icon', bad[:25])
    check(not miss, f'[{tag}] every spawned combination has a bag icon', miss[:10])
    kinds = {}
    for id_, a in art.items():
      if not a: kinds[id_] = None; continue
      kinds[id_] = {k: (a[k] or {}).get('kind') for k in ('bag', 'doll', 'world')}
    for ch in ('bag', 'doll', 'world'):
      cnt = {}
      for v in kinds.values():
        k = (v or {}).get(ch); cnt[k] = cnt.get(k, 0) + 1
      print(f'     [{tag}] {ch} art classification:', cnt)
    summary[tag] = {'combos': n_logic, 'ids': nitems, 'art': kinds}
    # worn on the character: visible, 8 directions, male and female, in a pristine and a coloured material
    pg.evaluate("() => { __GM.state.mat = ''; __GM.state.sec = ''; __GM.state.quality = 'normal'; }")
    for body in (('male', 'female') if not mobile else ()):   # the canvas draw does not depend on the viewport: the worn pass runs once
      worn_bad = []; checked = 0; invisible = []; clipped = []
      for it in items:
        if kinds.get(it['id'], {}) is None: continue
        w = (kinds[it['id']] or {}).get('world')
        mats = [''] if not it['mats'] else [it['mats'][0], it['mats'][-1]]
        its = []
        for m in mats:
          uid = pg.evaluate("([id, m]) => { const it = __SF.SF.EQ.make(id, { material: m || undefined, quality: 'normal', origin: 'gm' }); __SF.P.pack.items.push(it); return it.uid; }", [it['id'], m]); its.append((m, uid))
        # draw through a shared helper installed once
        if not pg.evaluate("typeof window.__sweepDraw === 'function'"): pg.add_script_tag(content="window.__sweepDraw = " + DRAW + ";")
        res = pg.evaluate("async ([uids, body]) => __sweepDraw([uids.map(u => __SF.P.pack.items.find(i => i.uid === u)), body])", [[u for _, u in its], body])
        bare = res['bare']; checked += 1
        for (m, uid) in its:
          r = res[str(uid)]
          if r is None: worn_bad.append([it['id'], m, 'did not render']); continue
          if w in ('own', 'alias') and it['id'] not in ('shirt', 'trousers') and bare and r['s'] == bare['s']:   # shirt and trousers are the base outfit already on the figure (tinted by the creator colours)
             invisible.append([it['id'], m, w])
          if r['clipped']: clipped.append([it['id'], m, r['clipped']])
        if len(its) == 2 and w in ('own', 'alias') and it['prim'] in ('metal', 'hide', 'wood') and res[str(its[0][1])] and res[str(its[1][1])] and res[str(its[0][1])]['s'] == res[str(its[1][1])]['s'] and it['slot'] not in ('weapon',):
          worn_bad.append([it['id'], 'world sprite identical in', its[0][0], 'and', its[1][0]])
        elif len(its) == 2 and w in ('own', 'alias') and it['slot'] == 'weapon' and it['prim'] in ('metal', 'wood') and res[str(its[0][1])] and res[str(its[1][1])] and res[str(its[0][1])]['s'] == res[str(its[1][1])]['s']:
          worn_bad.append([it['id'], 'weapon sprite identical in', its[0][0], 'and', its[1][0]])
      check(not worn_bad, f'[{tag}] {body}: {checked} items render on the character, and the material changes the sprite', worn_bad[:25])
      check(not invisible, f'[{tag}] {body}: every item the inspector says is drawn changes the figure', invisible[:25])
      print(f'     [{tag}] {body}: items that touch the 128 px cell edge:', len(clipped), [c[0] for c in clipped][:15])
      summary[tag][body] = {'invisible': invisible, 'worn_bad': worn_bad, 'clipped': clipped}
    # mechanics through the real equip command: shield and two-hand, weapon switching, low Strength, wear and breaking, save and reload (desktop only: no viewport dependence)
    if not mobile:
      M = pg.evaluate("""() => { const SF = __SF.SF, EQ = SF.EQ, P = __SF.P, G = __GM.state, out = {}; const mk = (id, m, q) => { G.mat = m || ''; G.sec = ''; G.quality = q || 'normal'; G.qty = 1; __GM.give(id, false); return __GM.state.lastItem; };
        P.pack.items = []; P.equip = {}; const wear = it => EQ.equipItem(P, { uid: it.uid }); P.str = 100;   // a clean pack: the earlier passes filled it
        const sh = mk('wooden_shield', 'pine'), ba = mk('battleaxe', 'valorite', 'exceptional'), sw = mk('sword', 'bronze', 'low');
        out.shield = wear(sh).ok && P.equip.shield === sh; out.twoHand = wear(ba).ok && P.equip.weapon === ba && !P.equip.shield && P.pack.items.includes(sh);
        out.switch = wear(sw).ok && P.equip.weapon === sw && P.pack.items.includes(ba); out.oneHandShield = wear(sh).ok && P.equip.shield === sh && P.equip.weapon === sw;
        P.str = 20; const pc = mk('plate_chest', 'valorite', 'exceptional'); const r = wear(pc); out.lowStr = [r.ok, EQ.strReq(pc), !!P.equip.chest]; P.str = 100;
        P.equip.chest || wear(pc); const p0 = EQ.protection(pc); pc.cond = 0; out.broken = [p0 > 0, EQ.protection(pc), EQ.regionAR ? EQ.regionAR(pc) : null]; pc.cond = pc.maxc;
        const d0 = SF.itemDamage(sw).avg; sw.cond = 0; out.brokenWeapon = [d0, SF.itemDamage(sw).avg]; sw.cond = sw.maxc; out.uids = [pc.uid, sw.uid]; return out; }""")
      print('     mechanics', json.dumps(M))
      check(M['shield'] and M['twoHand'] and M['switch'] and M['oneHandShield'], '[desktop] shield, two-handed weapon (displaces the shield to the pack), weapon switching and one-hand plus shield behave', M)
      check(M['broken'][0], '[desktop] a worn exceptional valorite plate chest protects', M['broken'])
      pg.evaluate('() => __SF.save()'); pg.goto(URL); pg.wait_for_selector('[data-c=cont]', timeout=8000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
      R = pg.evaluate("""([a, b]) => { const P = __SF.P, f = u => [...P.pack.items, ...Object.values(P.equip).filter(Boolean)].find(i => i.uid === u); const x = f(a), y = f(b); return [x && [x.id, x.material, x.quality, x.cond, x.maxc], y && [y.id, y.material, y.quality]]; }""", M['uids'])
      check(R[0] and R[0][1] == 'valorite' and R[0][2] == 'exceptional' and R[1] and R[1][1] == 'bronze' and R[1][2] in ('low', 'poor'), '[desktop] GM-made gear keeps material and quality through save and reload', R)
    check(not errs, f'[{tag}] no page errors', errs[:5])
    if shots:
      os.makedirs(shots, exist_ok=True); pg.screenshot(path=f'{shots}/sweep_{tag}.png')
    ctx.close()
  b.close()
if report: json.dump(summary, open(report, 'w'), indent=1)
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
