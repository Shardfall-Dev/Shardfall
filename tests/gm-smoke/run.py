# Game Master v0.44 in the built game (Playwright + Chrome): the title-screen GM sign-in (wrong password refused, a test hash
# accepted, the real hash is never the password), the GM menu on desktop and phone (Spawn grouped by category with sub-groups
# and search, mobs / NPCs / weapons / armor sets with materials / stackables, Skills with set-all, Stats within the cap,
# god mode, unseen, heal, gold, teleport), saves that still load, and no page errors.
# usage: python3 tests/gm-smoke/run.py Shardfall_v0.44.html [chrome] [--shots DIR]
import base64, hashlib, json, os, sys
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
URL = 'file://' + f; fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:600] if info is not None else '')
TEST_PW = 'test-gm-pass-42'; salt = b'0123456789abcdef'
TEST_HASH = 'pbkdf2-sha256$1000$%s$%s' % (base64.b64encode(salt).decode(), base64.b64encode(hashlib.pbkdf2_hmac('sha256', TEST_PW.encode(), salt, 1000, 32)).decode())

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for mobile in (False, True):
    tag = 'phone' if mobile else 'desktop'
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if mobile else b.new_context(viewport={'width': 1280, 'height': 800})
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear(); sessionStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    real = pg.evaluate('GM_OFFLINE_HASH')
    check(real.startswith('pbkdf2-sha256$') and int(real.split('$')[1]) >= 100000, f'[{tag}] the build ships a PBKDF2 hash with at least 100k rounds, not a password', real[:24])
    # wrong password against the real hash: refused, no GM button, no GM state
    pg.click('[data-c=gm]'); pg.fill('#gmpw', 'definitely-wrong'); pg.click('#gmlgo'); pg.wait_for_function("document.querySelector('#gmlerr').textContent.length > 0", timeout=20000)
    check(not pg.evaluate('__GM.state.on'), f'[{tag}] a wrong password is refused', pg.inner_text('#gmlerr'))
    pg.click('#gmlx')
    # a test hash and its password: accepted from the title screen
    pg.evaluate('h => { GM_OFFLINE_HASH = h; }', TEST_HASH)
    pg.click('[data-c=gm]'); pg.fill('#gmpw', TEST_PW); pg.click('#gmlgo'); pg.wait_for_function('__GM.state.on', timeout=10000)
    check(pg.is_visible('[data-c=gm-off]'), f'[{tag}] the title screen shows Game Master mode on')
    pg.evaluate("o => __CC.quick(o)", {'name': 'Gamemaster', 'template': 'advanced', 'stats': [35, 10, 35], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_function('window.__SF && __SF.P')
    pg.wait_for_selector('#gmb', timeout=5000); pg.click('#gmb'); pg.wait_for_selector('#gmw')
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=f'{shots}/gm_spawn_{tag}.png')
    # Spawn: categories and sub-groups come from the game's tables
    # (the dragons stay out of it while they are switched off, src/dragons.js; tests/world-smoke/dragons.py has the menu with them on)
    cat = pg.evaluate("() => { const c = __GM.catalog(); const by = k => c.filter(x => x.cat === k); return { mobs: by('mobs').length, mon: Object.keys(__SF.MON).filter(k => !__SF.DRR.is(k)).length, dragons: by('mobs').filter(x => __SF.DRR.is(x.id)).length, npcs: by('npcs').length, armorSubs: [...new Set(by('armor').map(x => x.sub))], weapons: by('weapons').length, items: c.filter(x => x.kind === 'item').length, total: Object.keys(__SF.SF.ITEMS).length }; }")
    check(cat['mobs'] == cat['mon'] and cat['dragons'] == 0 and cat['npcs'] > 3 and cat['weapons'] > 10 and {'Platemail', 'Leather', 'Chainmail'} <= set(cat['armorSubs']) and cat['items'] > 200, f'[{tag}] every creature, townsfolk role and item is in the menu, armor by material family', cat)
    # a mob, 3 at once, and removing them
    pg.click('[data-gm=cat][data-v=mobs]'); pg.click('[data-gm=count][data-v="3"]'); n0 = pg.evaluate("__SF.ents.filter(e => e.kind === 'mon' && e.type === 'orc' && !e.gone).length")
    pg.click('[data-gm=spawn][data-v=orc]'); n1 = pg.evaluate("__SF.ents.filter(e => e.kind === 'mon' && e.type === 'orc' && !e.gone).length")
    check(n1 - n0 == 3, f'[{tag}] spawning 3 orcs puts 3 orcs in the world', [n0, n1])
    pg.click('[data-gm=clearspawn]'); check(pg.evaluate("__SF.ents.filter(e => e.gmSpawned && !e.gone).length") == 0, f'[{tag}] "Remove what I spawned" removes them')
    pg.click('[data-gm=cat][data-v=npcs]'); pg.click('[data-gm=count][data-v="1"]'); pg.locator('[data-gm=spawn][data-k=npc]').first.click()
    check(pg.evaluate("__SF.ents.some(e => e.kind === 'npc' && e.gmSpawned)"), f'[{tag}] an NPC can be spawned')
    # armor: a whole plate set in valorite, exceptional
    pg.click('[data-gm=cat][data-v=armor]'); pg.select_option('[data-gm=mat]', 'valorite'); pg.select_option('[data-gm=quality]', 'exceptional')
    pg.click('[data-gm=set][data-v=Platemail]')
    r = pg.evaluate("() => __SF.P.pack.items.filter(i => i.origin === 'gm' && /^plate_/.test(i.id)).map(i => [i.id, i.material, i.quality])")
    check(len(r) >= 5 and all(x[1] == 'valorite' and x[2] == 'exceptional' for x in r), f'[{tag}] a whole valorite platemail set, exceptional, lands in the backpack', r)
    # stackables: 100 bandages; search finds them
    pg.fill('#gmq', 'bandage'); pg.wait_for_selector('[data-gm=spawn][data-v=bandage]'); pg.click('[data-gm=qty][data-v="100"]'); b0 = pg.evaluate("__SF.SF.count(__SF.P.pack, 'bandage')")
    pg.click('[data-gm=spawn][data-v=bandage]'); check(pg.evaluate("__SF.SF.count(__SF.P.pack, 'bandage')") - b0 == 100, f'[{tag}] search finds bandages and adds 100')
    pg.fill('#gmq', '')
    # Skills: set all to 100, then one to 42.5
    pg.click('[data-gm=tab][data-v=skills]'); pg.click('[data-gm=skillall][data-v="100"]')
    sk = pg.evaluate("() => Object.values(__SF.P.skills).every(s => s.v === 1000)"); check(sk, f'[{tag}] "All 100" sets every skill to 100')
    pg.fill('[data-gm=skill][data-k=magery]', '42.5'); pg.dispatch_event('[data-gm=skill][data-k=magery]', 'change')
    check(pg.evaluate('__SF.P.skills.magery.v') == 425, f'[{tag}] one skill can be set to any value', pg.evaluate('__SF.P.skills.magery.v'))
    if shots: pg.screenshot(path=f'{shots}/gm_skills_{tag}.png')
    # Stats: a preset within the cap; over the cap refused
    pg.click('[data-gm=tab][data-v=stats]'); pg.click('[data-gm=statpre][data-v="100,100,25"]')
    st = pg.evaluate("() => { const b = __SF.SF.STATS.natural(__SF.P); return [b.str, b.dex, b.int]; }"); check(st == [100, 100, 25], f'[{tag}] stats preset applied', st)
    pg.fill('[data-gm=stat][data-k=int]', '100'); pg.dispatch_event('[data-gm=stat][data-k=int]', 'change')
    check(pg.evaluate("__SF.SF.STATS.total(__SF.P)") == 225 and pg.is_visible('.gmerr'), f'[{tag}] stats above the 225 total are refused with a message')
    # equipment through the real GM window: search, pick Material / Studs / Quality in the selects, click the row, then equip what landed and compare it with the rules
    pg.click('[data-gm=tab][data-v=spawn]'); pg.click('[data-gm=qty][data-v="1"]')
    EQ_JS = """async ([full, from, to]) => {
      const SF = __SF.SF, EQ = SF.EQ, P = __SF.P, G = __GM.state; const bad = []; let n = 0, equipped = 0;
      const set = (sel, v) => { const e = document.querySelector(sel); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      const search = q => { const e = document.querySelector('#gmq'); e.value = q; e.dispatchEvent(new Event('input', { bubbles: true })); };
      const QD = { low: .85, normal: 1, exceptional: 1.10 };
      const ids = __GM.catalog().filter(x => x.kind === 'item' && ['weapons', 'armor', 'shields', 'clothing', 'jewelry'].includes(x.cat) && !x.stack && SF.ITEMS[x.id].cat !== 'ammo').map(x => x.id);
      const only = full ? ids : ids.filter((id, i) => i % 6 === 0 || id === 'studded_tunic' || id === 'waraxe' || id === 'shortbow' || id === 'buckler' || id === 'plate_chest');
      for (const id of only.slice(from, to)) {
        await new Promise(r => setTimeout(r, 0));   // let the page breathe between items
        const d = SF.ITEMS[id], mats = Object.keys(d.prim === 'metal' ? SF.METAL : d.prim === 'hide' ? EQ.HIDES : d.prim === 'wood' ? SF.WOOD : {});
        const everyHide = full && id === 'studded_tunic';   // 8 hides x 10 metals x 3 qualities on one studded piece; the others get the ends
        const pickM = everyHide ? mats : mats.length ? [mats[0], mats[mats.length >> 1], mats[mats.length - 1]] : [];
        const tryMats = [''].concat(pickM, d.prim === 'metal' ? ['regular'] : ['valorite']);
        search(id);
        if (!document.querySelector(`[data-gm=spawn][data-v="${id}"]`)) { bad.push([id, 'no row in the GM window']); continue; }
        const secs = d.sec ? (everyHide ? Object.keys(EQ.METAL_ARMOR) : ['iron', 'valorite']) : [''];
        for (const m of tryMats) for (const sec of secs) for (const q of ['low', 'normal', 'exceptional']) {
          set('[data-gm=mat]', m); set('[data-gm=sec]', sec); set('[data-gm=quality]', q);
          P.pack.items.length = 0; document.querySelector(`[data-gm=spawn][data-v="${id}"]`).click(); n++;
          const it = P.pack.items.find(i => i.id === id); if (!it) { bad.push([id, m, q, 'nothing in the pack']); continue; }
          const fits = m && (d.prim === 'metal' ? SF.METAL[m] : d.prim === 'hide' ? EQ.HIDES[m] : d.prim === 'wood' ? SF.WOOD[m] : null);
          const exp = fits ? m : d.fam ? SF.matOf({ id }) : undefined, M = exp ? (SF.MAT[exp] || EQ.mat(exp)) : null;
          const wantQ = SF.QUALITY_CATS[d.cat] ? q : undefined;
          if ((it.material || undefined) !== (d.fixedMat ? undefined : exp || undefined) || (wantQ && it.quality !== wantQ) || it.origin !== 'gm') bad.push([id, m, q, 'material/quality', it.material, it.quality]);
          if (d.sec && it.sec !== (sec || 'iron')) bad.push([id, m, q, sec, 'studs', it.sec]);
          const baseDur = d.fam ? EQ.maxDur(id, d.fixedMat || exp, q) : Math.round(100 * (M ? M.dur : 1) * QD[q]);
          if (it.omax !== baseDur) bad.push([id, m, q, 'durability', it.omax, baseDur]);
          const kg = d.fam ? (EQ.mat(d.fixedMat || exp).wt !== 1 ? EQ.mat(d.fixedMat || exp).wt : undefined) : (M && M.mass !== 1 ? M.mass : undefined);
          if (it.kgMul !== kg) bad.push([id, m, q, 'weight', it.kgMul, kg]);
          const nm = __GM.itemName(it); if (q === 'exceptional' && !/^Exceptional/.test(nm) && wantQ) bad.push([id, m, q, 'name', nm]);
          if (SF.EQ.isGear(id) || SF.WEARABLE(id)) { const r = EQ.equipItem(P, { uid: it.uid }); if (r.ok) { equipped++; const slot = Object.keys(P.equip).find(k => P.equip[k] && P.equip[k].uid === it.uid); EQ.unequipItem(P, { slot }); } else bad.push([id, m, q, 'equip refused', r.reason]); }
        }
      }
      set('[data-gm=mat]', ''); set('[data-gm=sec]', ''); set('[data-gm=quality]', 'normal'); search('');
      return { n, equipped, bad: bad.slice(0, 12), nbad: bad.length, ids: only.length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 };
    }"""
    t0 = __import__('time').time(); r = {'n': 0, 'equipped': 0, 'bad': [], 'nbad': 0, 'ids': 0}
    for lo in range(0, 200, 10):
      c = pg.evaluate(EQ_JS, [not mobile, lo, lo + 10])
      for k in ('n', 'equipped', 'nbad'): r[k] += c[k]
      r['bad'] += c['bad']; r['ids'] = c['ids']; print('   chunk', lo, 'heap MB', c['heap'], flush=True)
      if lo + 10 >= c['ids']: break
    dt = __import__('time').time() - t0
    check(r['nbad'] == 0 and r['n'] > (900 if not mobile else 150), f"[{tag}] GM window: {r['n']} spawns over {r['ids']} gear ids (material x studs x quality) all match the rules; {r['equipped']} equipped ({dt:.0f}s, real browser, UI events)", r)
    
    # materials and notes in the window: a wood bow, the label, the unfit note, tools say fixed
    pg.fill('#gmq', 'shortbow'); pg.select_option('[data-gm=mat]', 'yew'); pg.select_option('[data-gm=quality]', 'exceptional'); pg.wait_for_selector('[data-gm=spawn][data-v=shortbow]')
    lab = pg.inner_text('[data-gm=spawn][data-v=shortbow]'); check('Exceptional' in lab and 'Yew' in lab, f'[{tag}] the shortbow row names the chosen wood and quality', lab)
    pg.fill('#gmq', 'hatchet'); lab = pg.inner_text('[data-gm=spawn][data-v=hatchet]'); check('fixed material' in lab, f'[{tag}] a tool row says its material and quality are fixed', lab)
    pg.fill('#gmq', 'kite'); lab = pg.inner_text('[data-gm=spawn][data-v=kite_shield]'); pg.select_option('[data-gm=mat]', 'wolf'); lab2 = pg.inner_text('[data-gm=spawn][data-v=kite_shield]')
    check('does not fit' in lab2, f'[{tag}] a hide chosen for a metal shield shows a note instead of silently falling back', lab2)
    pg.click('[data-gm=spawn][data-v=kite_shield]'); msg = pg.inner_text('.gmmsg'); check('Added 1' in msg and 'kite shield' in msg and 'does not fit' in msg, f'[{tag}] and the confirmation names the real item and the note', msg)
    pg.select_option('[data-gm=mat]', ''); pg.select_option('[data-gm=quality]', 'normal'); pg.fill('#gmq', '')
    # full suit: one piece per slot including a helmet; Whole set stays the family batch; overflow lands at the feet; saved
    pg.click('[data-gm=cat][data-v=armor]'); pg.select_option('[data-gm=mat]', 'mithril'); pg.select_option('[data-gm=quality]', 'exceptional')
    pg.evaluate("() => { __SF.P.pack.items.length = 0; }")
    pg.click('[data-gm=suit][data-v=plate]'); suit = pg.evaluate("() => __SF.P.pack.items.filter(i => i.origin === 'gm').map(i => i.id)")
    check(set(suit) == {'plate_gorget', 'plate_chest', 'plate_arms', 'plate_gauntlets', 'plate_leggings', 'plate_helm'} and len(suit) == 6, f'[{tag}] the plate Full suit is five pieces and a plate helm', suit)
    worn = pg.evaluate("() => { const P = __SF.P, E = __SF.SF.EQ; return P.pack.items.filter(i => i.origin === 'gm').map(i => E.equipItem(P, { uid: i.uid }).ok); }")
    check(all(worn) and pg.evaluate("__SF.P.equip.head && __SF.P.equip.head.id") == 'plate_helm', f'[{tag}] the whole suit can be worn at once, helmet on the head', worn)

    pg.evaluate("() => { const P = __SF.P; P.pack.items.push(__SF.SF.newItem('plate_chest', 1, { kgMul: 5000 })); }")
    d0 = pg.evaluate("() => __SF.ents.filter(e => e.pile).reduce((a, e) => a + e.cont.items.length, 0)"); pg.click('[data-gm=suit][data-v=chain]')
    check(pg.evaluate("() => __SF.P.pack.items.filter(i => i.origin === 'gm').length + __SF.ents.filter(e => e.pile).reduce((a, e) => a + e.cont.items.length, 0)") - d0 >= 3, f'[{tag}] a suit still arrives when the pack cannot take it (pieces at your feet)')
    pg.evaluate("() => { __SF.P.pack.items.length = 0; }"); pg.select_option('[data-gm=mat]', 'wolf'); pg.select_option('[data-gm=sec]', 'valorite'); pg.click('[data-gm=suit][data-v=studded]')
    st = pg.evaluate("() => __SF.P.pack.items.filter(i => i.origin === 'gm').map(i => [i.id, i.material, i.sec])")
    check(len(st) == 6 and all(x[1] == 'wolf' for x in st if x[0] != 'leather_cap') and all(x[2] == 'valorite' for x in st if x[0].startswith('studded')), f'[{tag}] a studded suit takes the chosen hide and its own rivet metal', st)
    pg.click('[data-gm=tab][data-v=player]'); pg.click('[data-gm=save]'); pg.evaluate("localStorage.getItem('shardfall.save.v1')")
    pg.click('[data-gm=tab][data-v=spawn]'); pg.select_option('[data-gm=mat]', ''); pg.select_option('[data-gm=sec]', ''); pg.select_option('[data-gm=quality]', 'normal')
    if shots: pg.screenshot(path=f'{shots}/gm_equipment_{tag}.png')
    # Player: god mode blocks damage; unseen; heal; gold; teleport
    pg.click('[data-gm=tab][data-v=player]'); pg.check('[data-gm=god]')
    hp = pg.evaluate("() => { const P = __SF.P, h = P.hp; __SF.damagePlayer(50, null, 'phys'); return [h, P.hp]; }"); check(hp[0] == hp[1], f'[{tag}] god mode: damage does nothing', hp)
    pg.check('[data-gm=invis]'); seen = pg.evaluate("() => { const m = __SF.spawnMon('orc', 2, 0); const s = __SF.ecoSeesPlayer(m); __SF.rmEnt(m); return s; }"); check(seen is False, f'[{tag}] unseen: an orc beside you does not notice you')
    pg.uncheck('[data-gm=god]'); pg.evaluate("__SF.damagePlayer(10, null, 'phys')"); pg.click('[data-gm=heal]')
    check(pg.evaluate('__SF.P.hp === __SF.SF.maxHp(__SF.P)'), f'[{tag}] heal restores full health')
    g0 = pg.evaluate("__SF.SF.count(__SF.P.pack, 'gold')"); pg.click('[data-gm=gold][data-v="1000"]'); check(pg.evaluate("__SF.SF.count(__SF.P.pack, 'gold')") - g0 == 1000, f'[{tag}] +1000 gold')
    places = pg.evaluate('__GM.places()'); far = places[-1]
    pg.click(f'[data-gm=tp][data-v="{far["id"]}"]'); pos = pg.evaluate('[__SF.P.x, __SF.P.y]')
    check(len(places) >= 3 and abs(pos[0] - far['x']) < 15 and abs(pos[1] - far['y']) < 15 and pg.evaluate('__SF.canStand(__SF.P, __SF.P.x, __SF.P.y)'), f'[{tag}] teleport to {far["n"]} lands on open ground', [places, pos])
    if shots: pg.screenshot(path=f'{shots}/gm_player_{tag}.png')
    # everything saves and loads; GM flags are not in the save
    pg.click('[data-gm=save]'); raw = pg.evaluate("localStorage.getItem('shardfall.save.v1')")
    check('"god"' not in raw and 'gmSpawned' not in raw, f'[{tag}] the save holds no GM flags')
    pg.goto(URL); pg.wait_for_selector('[data-c=cont]', timeout=8000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
    after = pg.evaluate("() => ({ mag: __SF.P.skills.magery.v, plate: __SF.P.pack.items.filter(i => i.origin === 'gm' && i.material === 'wolf').length, gm: __GM.state.on })")
    check(after['mag'] == 425 and after['plate'] >= 5 and after['gm'], f'[{tag}] after a reload the GM changes are kept and GM mode is still on in this tab', after)
    check(not errs, f'[{tag}] no page errors', errs)
    ctx.close()
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
