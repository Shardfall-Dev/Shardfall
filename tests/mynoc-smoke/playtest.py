# The brief's new-player playtest of Mynoc, in the real game with the real joystick and real dice:
#   python3 tests/mynoc-smoke/playtest.py Shardfall_v0.55.html [desktop|phone] [OUTDIR]
# South road -> Counting House (bank opens) -> Tollin's mine stores (buy a pick) -> wait at Deepdelvers' Hall for the
# afternoon crew and follow one miner (breadcrumbs, never a teleport) to the ore faces -> mine -> Redbell Forge (smelt) ->
# after dark, find the Copper Kettle. Writes a screenshot per step and MODE_result.json to OUTDIR.
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); mode = sys.argv[2] if len(sys.argv) > 2 else 'desktop'
out = os.path.join(sys.argv[3] if len(sys.argv) > 3 else 'playtest-out', ''); os.makedirs(out, exist_ok=True)
WALK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'anniabreen-smoke', 'walker.js')).read()
def run(pg, body):
  try: return pg.evaluate('() => {' + WALK + body + '; return out; }')
  except Exception as e: return {'ERR': str(e)[:300]}
with sync_playwright() as p:
  b = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}), args=['--no-sandbox'])
  if mode == 'phone':
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
  else:
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=2)
  pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Wren', 'template': 'blacksmith'}); pg.wait_for_timeout(1500)
  R = {}
  def shot(n): pg.wait_for_timeout(400); pg.screenshot(path=f'{out}{mode}_{n}.png')
  # 1. arrive by the south road at dawn, walk to the Counting House, open the bank
  R['arrive'] = run(pg, """S.WS.clock.setHour(S.GT, 13.15); const [sx, sy] = L(534.5, 346); tp(sx, sy); out.gold = SF.count(P.pack, 'gold');
    out.w = walk([L(534.5, 340.5), L(539, 324), L(543, 314), L(545.5, 305), L(545.5, 298.4)]);""")
  shot('1_bank_arrival')
  R['bank'] = run(pg, """talkTo('Hobb'); out.panel = S.PANEL_K;""")
  shot('2_bank_panel'); pg.evaluate('__SF.ACT.close()')
  # 2. Wick & Wedge / mine stores: buy a pick from Tollin
  R['shop'] = run(pg, """out.w = walk([L(545.5, 305), L(555, 305), L(555, 292), L(552, 288.5), L(552, 287.5), L(575, 287.5), L(575, 285), L(575.5, 283.2)]);
    talkTo('Tollin'); out.panel = S.PANEL_K; const before = SF.count(P.pack, 'pickaxe'); S.ACT.buy({ id: 'pickaxe', n: 1 }); out.bought = SF.count(P.pack, 'pickaxe') - before; out.price = SF.PRICES.pickaxe;""")
  shot('3_buy_pick'); pg.evaluate('__SF.ACT.close()')
  # 3. follow the morning crew from the guild muster up to the ridge
  R['follow'] = run(pg, """out.w0 = walk([L(575.5, 285.5), L(575, 287.5), L(561.5, 287.5)]); const h0 = S.WS.clock.hourAt(S.GT); 
    const crew = () => S.ents.filter(e => !e.gone && e.life && e.life.prof === 'crewB');
    let lead = null; for (let k = 0; k < 900 && !lead; k++) { step(1); lead = crew().filter(e => e.life.doing === 'muster' && Math.hypot(e.x - P.x, e.y - P.y) < 9).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; }
    out.crew = crew().map(e => e.name.split(',')[0]); out.lead = lead && lead.name; out.waitedUntil = +S.WS.clock.hourAt(S.GT).toFixed(2); out.musterAt = lead && S.annUnwarp(lead.x, lead.y).map(v => +v.toFixed(1));
    out.wDoor = walk([L(561.5, 285.8)], { reach: .5 }); for (let k = 0; k < 600 && (lead.life.doing === 'muster' || S.insideBuild(lead.x, lead.y)); k++) step(.5); out.leftGuild = +S.WS.clock.hourAt(S.GT).toFixed(2);
    const crumbs = [[lead.x, lead.y]]; let last = [lead.x, lead.y], t = 0, stuck = 0; const trail = [], allc = []; out.allc = allc; out.stuckLog = [];
    const note = () => { if (Math.hypot(lead.x - last[0], lead.y - last[1]) > 1.2) { last = [lead.x, lead.y]; crumbs.push(last); allc.push(S.annUnwarp(last[0], last[1]).map(v => +v.toFixed(1))); } };
    for (; t < 400; ) { note();
      if (crumbs.length && Math.hypot(crumbs[0][0] - P.x, crumbs[0][1] - P.y) < 1) { crumbs.shift(); continue; }
      if (crumbs.length > 0 && Math.hypot(lead.x - P.x, lead.y - P.y) > 2) { const c = crumbs[0]; const r = walk([c], { reach: .9, maxT: 1 }); t += r.t || 1; if (!r.ok && Math.hypot(c[0] - P.x, c[1] - P.y) > 1) { if (++stuck > 12) { out.stuckLog.push([S.annUnwarp(P.x, P.y).map(v => +v.toFixed(1)), S.annUnwarp(c[0], c[1]).map(v => +v.toFixed(1))]); crumbs.shift(); stuck = 0; } } else { crumbs.shift(); stuck = 0; } }
      else { step(1); t += 1; }
      if ((t | 0) % 15 === 0) trail.push(S.annUnwarp(P.x, P.y).map(v => +v.toFixed(0)));
      if (lead.life.doing === 'gather' && Math.hypot(lead.x - P.x, lead.y - P.y) < 3 && (!lead.nav || lead.nav.state !== 'moving')) break; }
    out.t = +t.toFixed(0); out.leadDoing = lead.life.doing; out.leadAt = S.annUnwarp(lead.x, lead.y).map(v => +v.toFixed(1)); out.at = S.annUnwarp(P.x, P.y).map(v => +v.toFixed(1)); out.zone = S.zoneAt(Math.floor(P.x), Math.floor(P.y));
    out.trail = trail; out.crewWorking = crew().filter(e => e.life.doing === 'gather').length; out.hour = +S.WS.clock.hourAt(S.GT).toFixed(2);""")
  shot('4_follow_crew')
  # 4. mine with the real dice
  R['mine'] = run(pg, """const before = SF.count(P.pack, 'ore'); const faces = []; out.from = S.annUnwarp(P.x, P.y).map(v => +v.toFixed(1));
    for (let y = Math.floor(P.y) - 20; y <= P.y + 20; y++) for (let x = Math.floor(P.x) - 20; x <= P.x + 20; x++) if (S.tAt(x, y) === S.T.RK) faces.push({ x, y, d: Math.hypot(x + .5 - P.x, y + .5 - P.y) });
    faces.sort((a, b) => a.d - b.d); out.faces = faces.length; let fi = 0, tries = 0, moved = 0;   // a face the crew has worked out is left for the next one, as a player would
    const goFace = f => { const dx = f.x + .5 - P.x, dy = f.y + .5 - P.y, dl = Math.hypot(dx, dy) || 1; return walk([[f.x + .5 - dx / dl * 1.3, f.y + .5 - dy / dl * 1.3]], { reach: .3, maxT: 30 }); };
    let w = goFace(faces[0]);
    for (; tries < 80 && fi < faces.length && SF.count(P.pack, 'ore') - before < 6; tries++) { const f = faces[fi]; const node = { kind: 'node', x: f.x, y: f.y, t: S.T.RK, skill: 'mining', name: 'rock face' }; P.sel = node;
      if (!P.task) S.startGather(node); step(2.2); const last = S.LOG[S.LOG.length - 1].t; if (/exhausted|Move closer/.test(last)) { P.task = null; fi++; moved++; if (fi < faces.length) goFace(faces[fi]); } }
    out.tries = tries; out.facesTried = moved + 1; out.ore = SF.count(P.pack, 'ore') - before; out.at = S.annUnwarp(P.x, P.y).map(v => +v.toFixed(1));""")
  shot('5_mining')
  # 5. back down to the Redbell Forge and smelt (real dice)
  R['forge'] = run(pg, """const adit = [[589, 284], [589, 262], [598, 255], [609, 242], [614, 226], [615, 218]].map(([x, y]) => L(x, y));
    P.task = null; let near = 0, nd = 1e9; adit.forEach((q, i) => { const d = Math.hypot(q[0] - P.x, q[1] - P.y); if (d < nd) { nd = d; near = i; } });
    const down = [L(589.5, 285.6), L(589.5, 287.5), L(592, 295), L(586, 299.5), L(582.5, 299.4), L(576, 300.5), L(567, 302.5), L(565.5, 301.9), L(562.5, 299), L(562.5, 296.9)]; out.w = walk(adit.slice(0, near + 1).reverse().concat(down));
    if (!out.w.ok) { out.blocked = out.w; for (const side of [1, -1]) { walk([[P.x, P.y + side]], { maxT: 3 }); out.w = walk(adit.slice(0, near + 1).reverse().concat(down), { maxT: 120 }); if (out.w.ok) break; } }   // a miner in the way: step round, as a player would
    if (!out.w.ok) { out.diag = { near: S.ents.filter(e => !e.gone && e.kind === 'npc' && Math.hypot(e.x - P.x, e.y - P.y) < 2.5).map(e => [e.name, S.annUnwarp(e.x, e.y).map(v => +v.toFixed(1))]), stand: [[-1, 0], [1, 0], [0, -1], [0, 1], [-.5, 0], [-1, -1], [-1, 1]].map(([dx, dy]) => [dx, dy, S.canStand(P, P.x + dx, P.y + dy)]), tile: S.tAt(Math.floor(P.x), Math.floor(P.y)), adit: adit.map(q => S.annUnwarp(q[0], q[1])) }; }
    P.task = null; out.station = S.STATIONS.filter(st => Math.hypot(st.x + .5 - P.x, st.y + .5 - P.y) < 2.5).map(st => st.k);
    const bars = SF.count(P.pack, 'ironbar'); let k = 0; for (; k < 10 && SF.count(P.pack, 'ore') > 0 && SF.count(P.pack, 'ironbar') === bars; k++) { S.startCraft('ironbar', 1); step(4); }
    out.log = S.LOG.slice(-4).map(l => l.t);
    out.tries = k; out.bars = SF.count(P.pack, 'ironbar') - bars; out.oreLeft = SF.count(P.pack, 'ore'); out.hour = +S.WS.clock.hourAt(S.GT).toFixed(2);""")
  shot('6_forge')
  # 6. after dark: find the Copper Kettle
  R['tavern'] = run(pg, """S.WS.clock.setHour(S.GT, 21.2); step(30); out.light = S.lightNow ? S.lightNow() : null;
    out.w = walk([L(562.5, 299), L(556, 304), L(555, 292), L(552, 288.5), L(552, 287.5), L(543.5, 287.5), L(543.5, 285.5), L(543.5, 282.6)]);
    const B = S.ANN.mynoc.mynoc_inn; const inside = e => e.x >= B.x && e.x < B.x + B.w && e.y >= B.y && e.y < B.y + B.h;
    out.inside = inside(P); out.patrons = S.ents.filter(e => e.kind === 'npc' && inside(e)).map(e => e.name.split(',')[0]); out.hour = +S.WS.clock.hourAt(S.GT).toFixed(2);""")
  shot('7_tavern_night')
  R['errors'] = errs
  json.dump(R, open(out + mode + "_result.json", "w"), indent=1, default=str); print(json.dumps(R, default=str))
  b.close()
