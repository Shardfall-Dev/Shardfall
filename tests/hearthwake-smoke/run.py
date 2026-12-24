# Hearthwake, the winter launch event (shared/hearthwake.js, src/hearthwake.js, game.js GQD HW1-HW3), in the real game
# (Playwright + Chrome):
#   python3 tests/hearthwake-smoke/run.py Shardfall_v0.256.html [/path/to/chrome] [--shots DIR]
# Forced on (?dev&hearthwake=on): every town shrine but the outlaw camp gets a lit fir and lanterns, on free open tiles, with
# their lights; nothing in the world's generation moves; snow lies on town ground and falls outdoors, and the Options switch
# turns both off. Maud Ashgrove at the King's Rest offers her three errands in order: four pine logs (taken from the pack),
# the greeting to three keepers, two of the restless dead; the last pays the Hearthwake star, a keepsake with its own icon.
# Forced off: the errands are not offered and cannot be accepted, the decorations go; one already taken still counts.
# The GM menu switches the mode offline (kept in this browser, never in the save). No page errors.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
args = [a for a in sys.argv[2:] if not a.startswith('--')]; chrome = args[0] if args and not args[0].startswith('/tmp') and not args[0].startswith('/mnt') else '/usr/bin/google-chrome'
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
# served over http from the build's folder, so the hosted build's art (hero sheets, sound) loads as on the Pages site
import threading, functools, http.server
class Quiet(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(f)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(f))
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
H = """const S = window.__SF, P = S.P, SF = S.SF, out = {};
const npcNamed = n => S.ents.find(e => e.kind === 'npc' && e.name.startsWith(n));
function tp(x, y) { P.x = x; P.y = y; S.JOY.on = false; S.update(.01); }
const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); P.sel = e; S.interact(); return e; };"""
def run(pg, body): return pg.evaluate('() => {' + H + body + '; return out; }')
def boot(b, q, vp=None):
  pg = b.new_page(viewport=vp or {'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
  pg.goto(URL + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  pg.evaluate("() => __HW.sync()"); return pg, errs
DECOR = """() => { const S = window.__SF, hw = __HW.state, pcs = hw.pieces.map(([k, p]) => p);
  return { on: __HW.on(), mode: __HW.mode(), trees: pcs.filter(p => p.hw === 'tree').length, lanterns: pcs.filter(p => p.hw === 'lantern').length, lights: hw.lights.length,
    blocked: pcs.filter(p => !S.canStand({ kind: 'player' }, p.x, p.y)).map(p => [p.x, p.y]), inPieces: pcs.filter(p => (S.PIECES.get(Math.floor(p.y) * S.MAPW + Math.floor(p.x)) || []).includes(p)).length,
    near: S.SHRINES.filter(s => s.id !== 'camp').map(s => pcs.some(p => p.hw === 'tree' && Math.hypot(p.x - s.x, p.y - s.y) < 9)) } }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg, errs = boot(b, '?dev&hearthwake=on')
  # 1. forced on: the towns are dressed
  r = pg.evaluate(DECOR)
  check(r['on'] and r['mode'] == 'on', 'forced on with ?dev&hearthwake=on', r)
  check(r['trees'] >= len(r['near']) and all(r['near']), 'a lit fir by every town shrine but the outlaw camp (%d firs)' % r['trees'], r)
  check(r['lanterns'] >= 4 * len(r['near']) and r['lights'] == r['trees'] + r['lanterns'], '%d lanterns, every piece lit' % r['lanterns'], r)
  r2 = pg.evaluate("() => __HW.kit()")
  check(r2['atlas'] and r2['spr'], 'the winter kit (Ludo firs, lanterns and snow tiles) is loaded', r2)
  check(not r['blocked'] and r['inPieces'] == r['trees'] + r['lanterns'], 'every piece stands on a free walkable tile and is in the world', r)
  # 2. snow on the ground (town ground and round it, not far out in the wilds) and the Options switch
  r = pg.evaluate("""() => { const S = window.__SF, M = __HW.mask(), P = S.P, k = Math.floor(P.y) * S.MAPW + Math.floor(P.x);
    let wild = 0, town = 0; for (let i = 0; i < M.length; i += 997) { if (M[i] && !S.PROT[i]) wild++; if (M[i] && S.PROT[i]) town++; }
    return { here: M[k], prot: S.PROT[k], town, wild, far: M[300 * S.MAPW + 300] } }""")
  check(r['here'] > 200 and r['town'] > 0, 'snow lies thick on the guarded ground of Abeerdoom', r)
  check(r['far'] == 0, 'and not out in the wilds', r)
  r = pg.evaluate("""() => { const S = window.__SF; S.ACT.optsnow(); const off = S.SETTINGS.snow; S.ACT.optsnow(); return { off, on: S.SETTINGS.snow } }""")
  check(r['off'] is False and r['on'] is True, 'Options: Winter snow turns off and on again', r)
  # 2b. UX-04 (player-experience QA 2026-12-18): the streets stay readable under the snow. On the ground cache (ground only, no
  # actors) at the West Bank: cobbles on a lane's inner tiles show through (little snow-white), the lawn beside it stays white,
  # the two differ clearly, and no snow lies on the bank's floor or anywhere inside a building's footprint.
  r = pg.evaluate("""() => { const S = window.__SF, P = S.P, T = S.T, W = S.MAPW, C = __HW.cover(), G = S.GCACHE;
    const lane = t => t === T.RD || t === T.DI; let laneHeavy = 0, lanes = 0, inBuild = 0;
    for (const b of S.KBUILD) for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) if (C[y * W + x] >= 0) inBuild++;
    for (let y = 840; y < 1140; y++) for (let x = 280; x < 660; x++) { const v = C[y * W + x]; if (lane(S.tAt(x, y)) && v >= 0) { lanes++; if ((v & 3) >= 2) laneHeavy++; } }
    S.SETTINGS.snow = true; P.x = 400.5; P.y = 1040.5; S.JOY.on = false; S.update(.01); S.render();
    const c0 = document.createElement('canvas'), g = c0.getContext('2d', { willReadFrequently: true }), VX = (P.x - P.y) * 32 - S.LB.width / 2 | 0, VY = (P.x + P.y) * 16 - 34 - S.LB.height / 2 | 0; c0.width = S.LB.width; c0.height = S.LB.height; g.translate(-VX, -VY); G.copy(g, VX, VY, c0.width, c0.height);
    const SXY = (x, y) => [(x - y) * 32 - VX, (x + y) * 16 - VY];   // the ground layer's pixels round a tile's centre
    const white = (x, y) => { const [cx, cy] = SXY(x + .5, y + .5), d = g.getImageData(Math.round(cx) - 12, Math.round(cy) - 5, 24, 10).data; let w = 0, L = 0;
      for (let i = 0; i < d.length; i += 4) { const a = d[i], b = d[i + 1], c = d[i + 2]; L += (a + b + c) / 3; if (a > 195 && b > 195 && c > 195 && Math.max(a, b, c) - Math.min(a, b, c) < 32) w++; } return [w / 240, L / 240]; };
    const near = (ok) => { const out = []; for (let r = 0; r < 14 && out.length < 6; r++) for (let y = 1040 - r; y <= 1040 + r; y++) for (let x = 400 - r; x <= 400 + r; x++) { if (Math.max(Math.abs(x - 400), Math.abs(y - 1040)) !== r) continue; if (ok(x, y) && out.length < 6) out.push([x, y]); } return out; };
    const inner = near((x, y) => S.tAt(x, y) === T.RD && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].every(([dx, dy]) => S.tAt(x + dx, y + dy) === T.RD) && !S.insideBuild(x + .5, y + .5));
    const lawn = near((x, y) => S.tAt(x, y) === T.G && (C[y * W + x] & 3) === 3 && C[y * W + x] >= 0);
    const b = S.AB.b.westbank || S.insideBuild(400.5, 1026.5), floor = []; if (b) for (let y = Math.ceil(b.y) + 1; y < b.y + b.h - 1 && floor.length < 6; y += 2) for (let x = Math.ceil(b.x) + 1; x < b.x + b.w - 1 && floor.length < 6; x += 3) floor.push([x, y]);
    const avg = (ts) => { const v = ts.map(([x, y]) => white(x, y)); return [v.reduce((s, a) => s + a[0], 0) / Math.max(1, v.length), v.reduce((s, a) => s + a[1], 0) / Math.max(1, v.length)]; };
    return { lanes, laneHeavy, inBuild, inner: inner.length, lawn: lawn.length, floor: floor.length, road: avg(inner), grass: avg(lawn), indoor: avg(floor) } }""")
  check(r['lanes'] > 500 and r['laneHeavy'] == 0 and r['inBuild'] == 0, 'roads, plazas and paths keep only light trodden snow; none inside a building (%d lane tiles)' % r['lanes'], r)
  check(r['inner'] >= 3 and r['lawn'] >= 3 and r['road'][0] < .45 and r['grass'][0] > .7 and r['grass'][1] - r['road'][1] > 40,
    'the cobbles show through the snow and read against the white lawn (road %.0f%% white, lawn %.0f%%)' % (r['road'][0] * 100, r['grass'][0] * 100), r)
  check(r['floor'] >= 3 and r['indoor'][0] < .03, 'no snow on the West Bank floor', r)
  if shots:
    os.makedirs(shots, exist_ok=True)
    def shot(page, name, x, y, hour):
      page.evaluate("([x, y, h]) => { const S = window.__SF, P = S.P; for (const e of S.ents.slice()) if (e.kind === 'mon') { e.gone = true; } P.x = x; P.y = y; S.WS.clock.setHour(S.GT, h); S.closePanel && S.closePanel(); for (let i = 0; i < 30; i++) S.update(.05); }", [x, y, hour])
      page.wait_for_timeout(3000); page.screenshot(path=os.path.join(shots, name)); print('shot ' + name)
    sq = pg.evaluate("() => { const S = window.__SF, t = __HW.state.pieces.map(([k, p]) => p).find(p => p.hw === 'tree' && Math.hypot(p.x - 414, p.y - 1050) < 9); return [t.x + 1.5, t.y + 2.5]; }")
    shot(pg, 'hearthwake_exchange_desktop_day.png', sq[0], sq[1], 11)
    shot(pg, 'hearthwake_exchange_desktop_night.png', sq[0], sq[1], 21)
    gr = pg.evaluate("() => { const t = __HW.state.pieces.map(([k, p]) => p).find(p => p.hw === 'tree' && Math.hypot(p.x - 394.5, p.y - 990.5) < 8); return t ? [t.x + 2, t.y + 3] : [394.5, 993]; }")
    shot(pg, 'hearthwake_crown_green_desktop_dusk.png', gr[0], gr[1], 18.5)
  # 3. the errands, in order
  r = run(pg, """near('Maud Ashgrove'); S.ACT.tab({ t: 'work' }); out.html = document.querySelector('#panel').innerHTML; out.offered = out.html.includes('Logs for the Long Night'); out.second = out.html.includes('The Hearthwake Greeting') && out.html.includes('Accept: The Hearthwake Greeting');
    out.early = (S.ACT.gqacc({ q: 'HW2' }), S.gq('HW2').s); S.ACT.gqacc({ q: 'HW1' }); out.hw1 = S.gq('HW1').s; out.hatchet = SF.count(P.pack, 'hatchet') + (P.equip.weapon && P.equip.weapon.id === 'hatchet' ? 1 : 0);
    const g0 = SF.count(P.pack, 'gold'); S.ACT.gqclaim({ q: 'HW1' }); out.tooSoon = S.gq('HW1').s;
    SF.addItem(P.pack, SF.newItem('pine', 5), 999); out.ready1 = S.gqReady('HW1'); S.ACT.gqclaim({ q: 'HW1' }); out.hw1d = [S.gq('HW1').s, SF.count(P.pack, 'pine'), SF.count(P.pack, 'gold') - g0];
    S.ACT.gqacc({ q: 'HW2' }); out.hw2 = S.gq('HW2').s; S.closePanel();
    near('Brother Cael'); near('Hal Brightwater'); out.hw2p = S.gq('HW2').p.slice(); near('Aldous Penwright'); out.hw2q = S.gq('HW2').p.slice();
    near('Maud Ashgrove'); const m0 = SF.count(P.pack, 'cookedmeat'); S.ACT.gqclaim({ q: 'HW2' }); out.hw2d = [S.gq('HW2').s, SF.count(P.pack, 'cookedmeat') - m0];
    S.ACT.gqacc({ q: 'HW3' }); S.questEvent({ type: 'kill', mon: 'hare', practice: null, wskill: 'swordsmanship', ranged: false }); out.hw3a = S.gq('HW3').p.slice();
    S.questEvent({ type: 'kill', mon: 'skeleton', practice: null, wskill: 'swordsmanship', ranged: false }); S.questEvent({ type: 'kill', mon: 'zombie', practice: null, wskill: 'swordsmanship', ranged: false });
    out.hw3b = S.gq('HW3').p.slice(); S.ACT.gqclaim({ q: 'HW3' }); const star = P.pack.items.find(i => i.id === 'hearthstar'); out.hw3d = [S.gq('HW3').s, !!star];
    out.icon = star ? S.bagIcon(star, 48) : ''; out.again = (S.ACT.gqclaim({ q: 'HW3' }), P.pack.items.filter(i => i.id === 'hearthstar').length);
    out.priced = SF.PRICES.hearthstar; out.trade = SF.ITEMS.hearthstar.trade; out.journal = S.guildJournal().includes('Rest for the Restless')""")
  check(r['offered'] and not r['second'], 'Maud offers Logs for the Long Night, and the greeting only after it', {k: r[k] for k in r if k != 'html'})
  check(r['early'] == 'none' and r['hw1'] == 'active' and r['hatchet'] >= 1, 'the errands run in order; a hatchet comes with the first', r)
  check(r['tooSoon'] == 'active' and r['ready1'] and r['hw1d'] == ['done', 1, 15], 'four pine logs are taken from the pack and pay 15 gold', r)
  check(r['hw2'] == 'active' and r['hw2p'] == [1, 1] and r['hw2q'] == [1, 1, 1] and r['hw2d'] == ['done', 2], 'the greeting counts Brother Cael, Hal Brightwater and Aldous Penwright, and pays roast', r)
  check(r['hw3a'] == [] and r['hw3b'] == [2] and r['hw3d'] == ['done', True] and r['again'] == 1, 'only the restless dead count; two pay the Hearthwake star, once', r)
  check('data:image/png' in r['icon'], 'the star has its own drawn backpack icon', r['icon'][:120])
  check(r['priced'] is None and r['trade'] is True and r['journal'], 'no counter buys the keepsake (no gold source); it can be traded; the journal lists the work', r)
  # 4. the GM menu forces it off: not offered, not taken; decorations go; back to on brings them back
  r = run(pg, """const pre = S.gq('HW1').s; out.hadDone = pre; __HW.setMode('off'); out.mode = __HW.mode();""")
  pg2, errs2 = boot(b, '?dev&hearthwake=off')
  r = run(pg2, """out.on = __HW.on(); out.pieces = __HW.state.pieces.length; near('Maud Ashgrove'); S.ACT.tab({ t: 'work' }); out.html = document.querySelector('#panel').innerHTML.includes('Logs for the Long Night');
    S.ACT.gqacc({ q: 'HW1' }); out.s = S.gq('HW1').s; out.here = S.gqHere(npcNamed('Maud Ashgrove')); out.journal = S.guildJournal().includes('Logs for the Long Night')""")
  check(not r['on'] and r['pieces'] == 0, 'forced off: no decorations', r)
  check(not r['html'] and r['s'] == 'none' and r['here'] == [] and not r['journal'], 'forced off: Maud offers nothing and the work cannot be taken', r)
  pg3, errs3 = boot(b, '')
  r = run(pg3, """__HW.setMode('on'); out.on = __HW.on(); out.pieces = __HW.state.pieces.length; S.ACT.gqacc; out.ls = localStorage.getItem('shardfall.hearthwake'); out.save = JSON.stringify(localStorage.getItem('shardfall.save.v1') || '').includes('hearthwake');
    near('Maud Ashgrove'); S.ACT.gqacc({ q: 'HW1' }); __HW.setMode('off'); out.offPieces = __HW.state.pieces.length; out.still = S.gq('HW1').s; S.questEvent({ type: 'talk', npc: 'Brother Cael' });
    SF.addItem(P.pack, SF.newItem('pine', 4), 999); near('Maud Ashgrove'); S.ACT.tab({ t: 'work' }); out.html = document.querySelector('#panel').innerHTML.includes('Logs for the Long Night'); S.ACT.gqclaim({ q: 'HW1' }); out.done = S.gq('HW1').s; __HW.setMode('auto')""")
  check(r['on'] and r['pieces'] > 0 and r['ls'] == 'on' and not r['save'], 'the GM menu forces it on, kept in this browser and not in the save', r)
  check(r['offPieces'] == 0 and r['still'] == 'active' and r['html'] and r['done'] == 'done', 'work taken before the feast ended can still be finished and claimed', r)
  if shots:
    pp, errp = boot(b, '?dev&hearthwake=on', {'width': 844, 'height': 390})
    sq = pp.evaluate("() => { const t = __HW.state.pieces.map(([k, p]) => p).find(p => p.hw === 'tree' && Math.hypot(p.x - 414, p.y - 1050) < 9); return [t.x + 1.5, t.y + 2.5]; }")
    for name, h in (('hearthwake_exchange_phone_day.png', 11), ('hearthwake_exchange_phone_night.png', 21)):
      pp.evaluate("([x, y, h]) => { const S = window.__SF, P = S.P; for (const e of S.ents.slice()) if (e.kind === 'mon') e.gone = true; P.x = x; P.y = y; S.WS.clock.setHour(S.GT, h); for (let i = 0; i < 30; i++) S.update(.05); }", [sq[0], sq[1], h])
      pp.wait_for_timeout(3000); pp.screenshot(path=os.path.join(shots, name)); print('shot ' + name)
    pp.evaluate("() => { const S = window.__SF, P = S.P, e = S.ents.find(e => e.kind === 'npc' && e.name.startsWith('Maud')); P.x = e.x; P.y = e.y + 1.5; P.sel = e; S.interact(); S.ACT.tab({ t: 'work' }); }")
    pp.wait_for_timeout(900); pp.screenshot(path=os.path.join(shots, 'hearthwake_maud_phone.png')); print('shot hearthwake_maud_phone.png')
    errs += errp
  allerr = errs + errs2 + errs3
  check(not allerr, 'no page errors', allerr[:5])
  b.close()
print('\n%d failed' % len(fails) if fails else '\nall passed'); sys.exit(1 if fails else 0)
