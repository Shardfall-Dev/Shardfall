# The HUD of the online game, on a page that is told it is online (playtest of phone, controller and party play, 2026-12-29):
#   - the Chat log button answers at its own centre at every size: the online bar lay over it on screens up to about 1120 px wide, for a
#     guest (one button more) up to 1250, and in the handheld size (Steam Deck);
#   - the online bar lies over neither the errand line, the player frame nor the minimap (it did on an upright tablet and in a small window);
#   - upright on a phone the message lines do not run under the Interact button;
#   - upright on a phone the target frame stands beside the errand card, not over its help line;
#   - upright, Cancel for a held spell is not where the person beside you stands;
#   - an invitation to a party leaves an open window alone;
#   - an archer out of bowshot is told to move closer, not to walk up and strike;
#   - a bandage the server is working shows its bar under your feet, lights its slot and quiets the help line that asked for it.
# usage: python3 tests/layout-smoke/online_hud.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import os, sys, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]; shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots: args = [a for a in args if a != shots]; os.makedirs(shots, exist_ok=True)
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME'); fails, errs = [], []
def check(ok, msg, got=None):
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got)[:500] + ')'))
  if not ok: fails.append(msg)
ONLINE = """guest => { const S = __SF, ws = { readyState: 1, send() {}, addEventListener() {}, close() {} };
  S.owStdOnw({ L: { ws, status: 'connected', rtt: 120, guest }, combat: true, items: true, economy: true, partyOn: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map(), nid: 1 });
  document.body.classList.add('online', 'online-items', 'online-fight'); S.owBar(); const b = document.getElementById('owbar');
  if (guest && !b.querySelector('[data-ow=keep]')) { const k = document.createElement('button'); k.className = 'ccb sm'; k.dataset.ow = 'keep'; k.textContent = 'Keep'; b.appendChild(k); }
  document.getElementById('b-heard').hidden = false; }"""
COVERS = """() => { const q = i => { const e = document.querySelector(i); return e && !e.hidden ? e.getBoundingClientRect() : null; }, b = q('#owbar'), out = {};
  for (const i of ['#me', '#obj', '#topr']) { const r = q(i); if (r && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 12 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 12) out[i] = [r.left, r.top, r.right, r.bottom].map(Math.round); }
  if (Object.keys(out).length) out.bar = [b.left, b.top, b.right, b.bottom].map(Math.round); return out; }"""
HIT = """() => { const b = document.getElementById('b-heard'), r = b.getBoundingClientRect(), o = document.getElementById('owbar').getBoundingClientRect(), m = document.querySelector('#topr .mm').getBoundingClientRect(), bad = [];
  for (const [x, y] of [[.5, .5], [.12, .12], [.88, .12], [.12, .88], [.88, .88]]) { const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); if (!e || !(e === b || b.contains(e))) bad.push(e ? e.id || e.className || e.tagName : 'nothing'); }
  return { bad, button: [r.left, r.top, r.right, r.bottom].map(Math.round), bar: [o.left, o.top, o.right, o.bottom].map(Math.round), in: r.left >= 0 && r.right <= innerWidth }; }"""
SIZES = [(1024, 768, True), (1024, 768, False), (1100, 700, False), (1180, 820, True), (1200, 800, False), (1280, 720, False), (1366, 768, False), (1920, 1080, False), (768, 1024, True), (844, 390, True), (667, 375, True), (750, 342, True), (820, 1180, True), (800, 600, False), (390, 844, True)]
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
  for touch in (False, True):
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_function('window.__CC && window.__SF'); pg.wait_for_timeout(300); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'town': 'abeerdoom'}); pg.wait_for_timeout(1000)
    if touch and pg.locator('#rot [data-a=rotok]').count() and pg.locator('#rot [data-a=rotok]').is_visible(): pg.click('#rot [data-a=rotok]')
    for guest in (False, True):
      pg.evaluate(ONLINE, guest)
      for w, h, t in SIZES:
        if t != touch: continue
        pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(350); r = pg.evaluate(HIT); tag = f"{w}x{h}{' touch' if touch else ''}{' guest' if guest else ''}"
        check(not r['bad'] and r['in'], f'{tag}: the Chat log button is clear of the online bar', r)
        c = pg.evaluate(COVERS); check(not c, f'{tag}: the online bar covers neither the errand line, the player frame nor the minimap', c)
        if shots: pg.screenshot(path=os.path.join(shots, tag.replace(' ', '-') + '.png'))
      if not touch:
        pg.set_viewport_size({'width': 1280, 'height': 800}); pg.evaluate("() => document.body.classList.add('hh')"); pg.wait_for_timeout(350); r = pg.evaluate(HIT)
        check(not r['bad'] and r['in'], f"handheld size 1280x800{' guest' if guest else ''}: the Chat log button is clear of the online bar", r); pg.evaluate("() => document.body.classList.remove('hh')")
    if touch:   # upright, something to interact with: the message lines end before the Interact button
      pg.set_viewport_size({'width': 390, 'height': 844}); pg.evaluate("() => { const S = __SF; S.log('A long line a newcomer is given: put on the leather cap, one more rat ran up the lane, follow the golden arrow to it.'); }"); pg.wait_for_timeout(300)
      r = pg.evaluate("""() => { const S = __SF, b = document.getElementById('b-int'), was = b.hidden; b.hidden = false; S.hudFit(); const a = b.getBoundingClientRect(), l = document.getElementById('log').getBoundingClientRect(), o = { log: [l.left, l.top, l.right, l.bottom].map(Math.round), act: [a.left, a.top, a.right, a.bottom].map(Math.round) }; b.hidden = was; return o; }""")
      check(r['log'][2] <= r['act'][0] or r['act'][3] <= r['log'][1] or r['act'][1] >= r['log'][3], '390x844 upright: the message log ends before the Interact button', r)
    if touch:   # upright, somebody selected: the target frame beside the errand card and its help line, not over them
      for w, h in ((390, 844), (360, 740), (430, 932)):
        pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => { const S = __SF, P = S.P, near = S.ents.filter(e => e.kind === 'npc' && !e.gone).sort((a, b) => S.dist(a, P) - S.dist(b, P))[0]; P.sel = near; S.refreshHud();
          const b = i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }; return { who: near && near.name, tgt: b('tgt'), obj: b('obj') }; }"""); t, o = r['tgt'], r['obj']
        check(r['who'] and t[2] > t[0] and o[2] > o[0] and (o[2] <= t[0] or o[1] >= t[3] or o[3] <= t[1]), f'{w}x{h} upright: the target frame is clear of the errand card', r)
        if shots: pg.screenshot(path=os.path.join(shots, f'sel-{w}.png'))
        r = pg.evaluate("""() => { const S = __SF, P = S.P; P.sel = null; S.ACT.close(); S.refreshHud(); const c = document.getElementById('b-mcancel'); c.hidden = false;
          const q = S.pxOf(P.x, P.y), x = (q[0] - S.CAM.x) / S.CAM.f, y = (q[1] - S.CAM.y) / S.CAM.f - 14, taken = [], b = c.getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), hits = [];
          for (let dx = -88; dx <= 88; dx += 8) for (let dy = -40; dy <= 40; dy += 8) { const e = document.elementFromPoint(x + dx, y + dy); if (e && e.closest('#b-mcancel')) taken.push([dx, dy]); }
          for (const i of ['b-int', 'b-atk', 'b-run', 'b-war']) { const e = document.getElementById(i), h = e.hidden; e.hidden = false; const r = e.getBoundingClientRect(); e.hidden = h; if (r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom) hits.push(i); }
          c.hidden = true; return { taken: taken.length, answers: !!(at && at.closest('#b-mcancel')), hits, cancel: [b.left, b.top, b.right, b.bottom].map(Math.round), me: [Math.round(x), Math.round(y)] }; }""")
        check(not r['taken'] and r['answers'] and not r['hits'], f'{w}x{h} upright: Cancel for a held spell is clear of whoever stands beside you, and of the other buttons', r)
    if not touch:   # the server's words about a bandage, as World.use sends them (server/src/world/world.ts)
      r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, out = {}; P.hp = Math.floor(SF.maxHp(P) * .3); if (!SF.count(P.pack, 'bandage')) SF.addItem(P.pack, SF.newItem('bandage', 5));
        const say = (o, t) => S.owUseNews(Object.assign({ k: 'use', id: 'bandage' }, o), null, t); out.before = !!P.bandage;
        say({ ph: 'tended', kind: 'heal', dur: 5, a: 7 }, P); out.tended = !!P.bandage;
        say({ ph: 'begin', kind: 'heal', dur: 15, t: 1 }, P); const b = P.bandage; out.begin = b && [b.self, b.kind, Math.round(b.t1 - b.t0), b.slips];
        say({ ph: 'slip', slips: 2 }, null); out.slips = P.bandage && P.bandage.slips; say({ ph: 'done', kind: 'heal', a: 7 }, null); out.other = !!P.bandage;
        say({ ph: 'done', kind: 'heal', t: 1 }, P); out.done = P.bandage;
        say({ ph: 'begin', kind: 'res', dur: 10, t: 9 }, { name: 'Hanna' }); out.friend = P.bandage && [P.bandage.self, P.bandage.kind, P.bandage.e.name]; say({ ph: 'done', kind: 'res' }, null); return out; }""")
      check(r['before'] is False and r['begin'] == [True, 'heal', 15, 0], 'online: a bandage begun is shown while it goes on', r)
      check(r['tended'] is False and r['other'] is True, 'somebody else tending you is not your own bandage, and does not end it', r)
      check(r['slips'] == 2 and r['done'] is None, 'slips are counted and the end clears it', r); check(r['friend'] == [False, 'res', 'Hanna'], 'a friend’s bandage names the friend', r)
    if not touch:   # an archer was told to walk up to a creature out of bowshot (game.js armedLine asked the weapon for fields it does not have)
      r = pg.evaluate("""() => { const S = __SF, P = S.P, had = P.equip.weapon, foe = d => ({ name: 'wolf', x: P.x + d, y: P.y }), out = {};
        out.sword = S.armedLine(foe(6)); P.equip.weapon = S.SF.newItem('shortbow', 1); out.bow = S.armedLine(foe(30)); out.near = S.armedLine(foe(5)); P.equip.weapon = had; return out; }""")
      check('Walk up' in r['sword'] and 'Out of range' in r['bow'] and 'Walk up' not in r['bow'] and r['near'].endswith('wolf.'), 'attacking from too far: a sword walks up, a bow moves closer, a bow in range says neither', r)
    # an invitation to a party never takes the window you have open (it shut the bank, a shop or a trade); your own target frame answers it
    pg.set_viewport_size({'width': 844, 'height': 390} if touch else {'width': 1280, 'height': 800}); r = pg.evaluate("""() => { const S = __SF, P = S.P, out = {}, inv = { k: 'pinvite', from: 'x', name: 'Aldric', until: 30 }, open = () => { const p = document.getElementById('panel'); return p.hidden ? null : p.dataset.kind; };
      S.ACT.close(); P.sel = null; S.owPartyNews(inv); out.free = open(); S.ACT.close(); S.openPanel('skills'); S.owPartyNews(inv); out.busy = open(); out.log = S.LOG[S.LOG.length - 1].t;
      P.sel = P; S.refreshHud(); const b = document.querySelector('#tgt [data-a=popen]'); out.button = !!b; if (b) { b.click(); out.after = open(); out.accept = !!document.querySelector('#panel [data-a=paccept]'); } S.ACT.close(); P.sel = null; return out; }""")
    check(r['free'] == 'party' and r['busy'] == 'skills', f"{'touch' if touch else 'keyboard'}: a party invitation opens its window only when none is open", r)
    check(r['button'] and r.get('after') == 'party' and r.get('accept') and 'target frame' in r['log'], f"{'touch' if touch else 'keyboard'}: it can still be answered from your own target frame", r)
    ctx.close()
  b.close()
check(not errs, 'no page errors', errs[:3]); print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
