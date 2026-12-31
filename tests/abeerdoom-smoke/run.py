# Abeerdoom, the royal capital (v0.86), in the real game (Playwright + Chrome):
#   python3 tests/abeerdoom-smoke/run.py Shardfall_v0.92.html [/path/to/chrome] [--shots DIR]
# The plan in src/abeerdoom.js is what got built; the Crownlands joined the world without moving anything old; every
# building is reachable on foot from the East Gate (a half-tile flood fill through the game's own canStand); doors and
# anchors are standable; bridges carry you over the river and nobody walks on water beside them; the castle route reaches the
# throne; the acceptance walks are walked with the real joystick and timed; the two banks share one ledger across a
# save and reload; Lord Scottish holds an audience; new characters start in Abeerdoom; an old save keeps its exact place;
# drawing the busiest square costs about what Mynoc does; no page errors.
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.abspath(sys.argv[1])
args = [a for a in sys.argv[2:] if not a.startswith('--')]; chrome = args[0] if args and not args[0].startswith('/tmp') else '/usr/bin/google-chrome'
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
WALK = open(os.path.join(here, '..', 'anniabreen-smoke', 'walker.js')).read()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
import subprocess   # practice creatures give no materials and the bank lesson counts gold only (Codex QA 2026-12-23)
r = subprocess.run([sys.executable, os.path.join(here, 'starter_integrity.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip()); print(r.stderr[-1500:])
if r.returncode != 0: fails.append('starter_integrity.py')
def run(pg, body): return pg.evaluate('() => {' + WALK + body + '; return out; }')
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  # 0. a new character with the creator's defaults starts on Exchange Square, beside the Abeerdoom shrine
  r = pg.evaluate("""() => { const o = { name: 'Tess', template: 'swordsman', town: 'abeerdoom' }; __CC.quick(o); const S = __SF; return { x: S.P.x, y: S.P.y, zone: S.zoneAt(Math.floor(S.P.x), Math.floor(S.P.y)), bound: S.P.bound || (S.P.cx && S.P.cx.bound) || null,
    def: (typeof CR !== 'undefined' ? null : null) }; }""")
  pg.wait_for_timeout(1200)
  check(r['zone'] == 'abeerdoom' and abs(r['x'] - 414.5) < 3 and abs(r['y'] - 1051.7) < 3, f"a character created for Abeerdoom starts on Exchange Square ({r['x']:.1f}, {r['y']:.1f}, zone {r['zone']})", r)
  r = pg.evaluate("() => { const o = __SF.questObjective(); return o ? o.t : null; }")
  check(r and 'Lord Scottish' in r, f'a new Abeerdoom character is first sent to court ({r})', r)
  r = pg.evaluate("() => { const c = __SF.SF.CREATION; return { first: c.TOWNS[0].id, tpl: c.TEMPLATES.map(t => t.town) }; }")
  check(r['first'] == 'abeerdoom' and all(t == 'abeerdoom' for t in r['tpl']), 'Abeerdoom is the first starting town and every template suggests it', r)
  # 1. the plan was built: every building where the plan puts it, inside the capital, a clear tile apart
  r = run(pg, """const M = S.AB_PLAN, B = S.AB.b, bad = []; let n = 0;
    for (const b of M.buildings) { const kb = B[b.id]; if (!kb) { bad.push('missing ' + b.id); continue; } n++; if (kb.w !== b.w || kb.h !== b.d || kb.x !== b.x || kb.y !== b.y) bad.push(b.id + ' size');
      const z = S.zoneAt(Math.floor(kb.cx), Math.floor(kb.cy)); if (z !== (b.district === 'grave' ? 'abgrave' : 'abeerdoom')) bad.push(b.id + ' zone ' + z); }
    const LB = Object.values(B); for (let i = 0; i < LB.length; i++) for (let j = i + 1; j < LB.length; j++) { const a = LB[i], c = LB[j]; if (a.x < c.x + c.w + 1 && c.x < a.x + a.w + 1 && a.y < c.y + c.h + 1 && c.y < a.y + a.h + 1) bad.push(a.id + ' touches ' + c.id); }
    out.plan = M.buildings.map(b => b.id); out.n = n; out.homes = S.AB.homes.length; out.bad = bad; out.town = S.ANN.towns.find(t => t.id === 'abeerdoom'); out.shrine = S.SHRINES.find(s => s.id === 'abeerdoom');
    out.labels = ['West Bank', 'East Bank', 'Royal Castle', 'Royal Docks'].filter(l => S.ANN.labels.some(x => x.n === l));""")
  check(not r['bad'] and r['n'] == len(r['plan']) and r['homes'] >= 40, f"all {r['n']} establishments and {r['homes']} homes are built where the plan puts them, inside Abeerdoom, a clear tile apart", r['bad'])
  check(r['town'] and r['town']['n'] == 'Abeerdoom' and r['shrine'] and len(r['labels']) == 4, 'Abeerdoom has its town marker, shrine and the map labels West Bank, East Bank, Royal Castle and Royal Docks', r)
  # 2. the world grew west without moving anything old: the towns, Brackenwold, the Quay and the frontier keep their places
  r = run(pg, """out.towns = Object.fromEntries(S.ANN.towns.map(t => [t.id, [t.x, t.y]])); out.skara = S.zoneAt(818, 864); out.quay = S.zoneAt(92, 300); out.land = 0; out.newland = 0;
    for (let y = 630; y < 1320; y += 4) for (let x = 30; x < 960; x += 4) { if (S.AB.mask[y * S.GW + x] && S.tAt(x, y) !== S.T.WA) out.newland++; }
    out.crown = S.zoneAt(150, 900); out.sea = S.zoneAt(300, 600); out.grave = S.zoneAt(320, 840); out.protGrave = S.protAt(320, 840); out.protSquare = S.protAt(414, 1048);""")
  check(r['towns']['mynoc'] == [1388, 398] and r['towns']['vespar'] == [1870, 786] and r['towns']['skara'] == [828, 860] and r['towns']['moonglen'] == [2348, 813], 'the old towns keep their exact positions', r['towns'])
  check(r['skara'] == 'skara' and r['quay'] == 'quay' and r['crown'] == 'crownlands' and r['newland'] * 16 > 250000, f"Brackenwold and the Quay are unchanged; the Crownlands add about {r['newland'] * 16} tiles of new land west of the old mainland", r)
  check(r['grave'] == 'abgrave' and not r['protGrave'] and r['protSquare'], 'the cemetery is its own unguarded zone; Exchange Square is protected', r)
  # 3. every building interior, door and anchor can be reached on foot from the East Gate (and the West Gate, and the throne)
  r = run(pg, """const M = S.AB_PLAN, B = S.AB.b, A = S.AB.anchors, npc = { kind: 'npc' }, st = (x, y) => S.canStand(npc, x, y) && S.canStand(P, x, y);
    const G0 = [M.box[0] - 6, M.box[1] - 6], NW = (M.box[2] - M.box[0] + 12) * 2, NH = (M.box[3] - M.box[1] + 12) * 2, seen = new Uint8Array(NW * NH);
    const cx = i => G0[0] + i / 2 + .5, cy = j => G0[1] + j / 2 + .5, q = [], start = [Math.round((A.gate_east.x - .5 - G0[0]) * 2), Math.round((A.gate_east.y - .5 - G0[1]) * 2)];
    seen[start[1] * NW + start[0]] = 1; q.push(start);
    while (q.length) { const [i, j] = q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= NW || c >= NH || seen[c * NW + a]) continue;
      if (!st(cx(a), cy(c)) || !st((cx(a) + cx(i)) / 2, (cy(c) + cy(j)) / 2)) continue; seen[c * NW + a] = 1; q.push([a, c]); } }
    const reach = (x, y) => { for (const [ox, oy] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5], [.5, .5], [-.5, -.5]]) { const i = Math.floor((x + ox - G0[0]) * 2), j = Math.floor((y + oy - G0[1]) * 2); if (i >= 0 && j >= 0 && i < NW && j < NH && seen[j * NW + i]) return true; } return false; };
    out.unreached = []; out.doorBad = [];
    for (const [k, kb] of Object.entries(B)) { const d = kb.door; if (!reach(kb.cx, kb.cy) && !reach(kb.x + 1.5, kb.y + kb.h - 1) && !reach(kb.x + 1.5, kb.y + 1)) out.unreached.push(k);
      const ox = d.x + .5, oy = d.side === 'S' ? d.y + .6 : d.y - .6, iy = d.side === 'S' ? d.y - .6 : d.y + .6; if (!st(ox, oy) || !st(ox, iy)) out.doorBad.push([k, st(ox, oy), st(ox, iy)]); }
    out.anchors = Object.keys(A).filter(k => !['noticeboard', 'cart', 'packhorse', 'throne', 'dock_ship', 'road_in', 'gazebo'].includes(k)).filter(k => !reach(A[k].x, A[k].y));
    out.throneSide = reach(A.audience.x, A.audience.y); out.westGate = reach(A.gate_west.x, A.gate_west.y); out.cells = seen.reduce((a, v) => a + v, 0); out.start = [A.gate_east.x, A.gate_east.y, st(A.gate_east.x, A.gate_east.y)];""")
  check(not r['unreached'], f"every building interior in Abeerdoom can be walked into from the East Gate ({r['cells']} cells, start {r['start']})", r['unreached'])
  check(not r['doorBad'], 'both sides of every door are standable for the player and for townsfolk', r['doorBad'])
  check(not r['anchors'] and r['throneSide'] and r['westGate'], 'every named anchor, the West Gate and the foot of the throne can be reached on foot', r['anchors'])
  # 3b. L-shaped buildings (Building shapes Stage 3), in Abeerdoom and Mynoc: the wing is open to the main block (one room, no wall or
  # collider across the join), its outer walls block, standing in the wing counts as inside the main block (one roof fades), and on
  # slate roofs the two roofs meet in valley pieces (the main block's halves a / b, the wing's c / d, drawn after the main roof)
  r = run(pg, """const npc = { kind: 'npc' }, st = (x, y) => S.canStand(npc, x, y); out.L = []; out.bad = [];
    for (const B of S.KBUILD) { if (!B.wings) continue; const W = B.wings[0], turn = B.axis === 'z', e = { id: B.id, wing: [W.x, W.y, W.w, W.h] }; out.L.push(B.id);
      if (W.main !== B || W.role !== 'wing' || !S.KBUILD.includes(W)) out.bad.push([B.id, 'wing record']);
      if (S.insideBuild(W.x + W.w / 2, W.y + W.h / 2) !== B) out.bad.push([B.id, 'wing not inside main']);
      // across the join: from inside the main block to inside the wing, every quarter tile standable
      const [ax, ay, bx, by] = turn ? [B.x + B.w - 1.5, W.y + W.h / 2, W.x + 1.5, W.y + W.h / 2] : [W.x + W.w / 2, B.y + B.h - 1.5, W.x + W.w / 2, W.y + 1.5];
      for (let k = 0; k <= 12; k++) { const x = ax + (bx - ax) * k / 12, y = ay + (by - ay) * k / 12; if (!st(x, y)) { out.bad.push([B.id, 'join blocked', +x.toFixed(2), +y.toFixed(2)]); break; } }
      // the wing's outer walls block: its far end and both sides, away from any door
      const wd = W.door; const probes = turn ? [[W.x + W.w, W.y + 1.5], [W.x + 1.5, W.y], [W.x + 1.5, W.y + W.h]] : [[W.x + 1.5, W.y + W.h], [W.x, W.y + 1.5], [W.x + W.w, W.y + 1.5]];
      for (const [x, y] of probes) { if (wd && Math.hypot(x - (wd.x + .5), y - (wd.y + .5)) < 1.6) continue; if (st(x, y)) out.bad.push([B.id, 'outer wall open', x, y]); }
      const ids = [...B.roof, ...W.roof].map(r => r[0]), slate = /slate/.test(B.roof.map(r => r[0]).join());
      if (slate && !(['a', 'b'].every(k => B.roof.some(r => r[0].startsWith('roof_slate_valley_' + k))) && ['c', 'd'].every(k => W.roof.some(r => r[0].startsWith('roof_slate_valley_' + k)))))
        out.bad.push([B.id, 'valley pieces', ids.filter(i => /valley/.test(i)).length]);
      if (slate && W.roof.some(r => /gable/.test(r[0]) && (turn ? r[1] <= W.x + .5 : r[2] <= W.y + .5))) out.bad.push([B.id, 'wing gable at the join']); }""")
  check(len(r['L']) >= 8 and not r['bad'], f"{len(r['L'])} L-shaped buildings: one room across the join, outer walls block, the wing counts as inside the main block, slate roofs meet in valley pieces", r['bad'])
  # 4. bridges: every deck is walkable end to end; the water on either side of each river bridge is not
  r = run(pg, """out.br = {}; for (const b of S.AB_PLAN.bridges) { const [x0, y0, x1, y1] = b.rect, my = (y0 + y1 + 1) / 2, mx = (x0 + x1 + 1) / 2; let deck = true, side = 0, sideW = 0;
      if (b.moat && b.id === 'holddraw') { for (let y = y0; y <= y1; y++) if (!S.canStand(P, mx, y + .5)) deck = false; }
      else { for (let x = x0; x <= x1; x++) if (!S.canStand(P, x + .5, my)) deck = false; for (let x = x0; x <= x1; x++) for (const yy of [y0 - 1.5, y1 + 2.5]) { const t = S.tAt(x, Math.floor(yy)); if (t === S.T.WA) { sideW++; if (S.canStand(P, x + .5, yy)) side++; } } }
      out.br[b.id] = { deck, side, sideW }; }""")
  check(all(v['deck'] for v in r['br'].values()), 'every bridge and drawbridge deck is walkable end to end', r['br'])
  check(all(v['side'] == 0 for v in r['br'].values()) and all(r['br'][k]['sideW'] > 4 for k in ['north', 'crown', 'exchange', 'dock', 'west']), 'nobody can stand on the water beside a bridge, and water shows on both sides of each crossing', r['br'])
  # 5. the acceptance walks at full stick (no sprint)
  r = run(pg, """out.walks = {}; for (const w of S.AB_PLAN.walks) { tp(w.pts[0][0], w.pts[0][1]); const res = walk(w.pts.slice(1), { maxT: 200 }); res.end = posG(); out.walks[w.id] = res; }""")
  for k, w in r['walks'].items(): check(w['ok'], f"walk '{k}' completes on foot in {w.get('t')} s", w)
  # masterplan Stage 1: the authored Exchange Square keeps every timed walk within 10 % of the Stage 0 baseline (v0.106)
  BASE = {'mine': 13.1, 'arrival': 118.6, 'banks': 46.0, 'return': 66.5, 'king': 37.9, 'cargo': 57.6}
  slow = {k: [r['walks'].get(k, {}).get('t'), v] for k, v in BASE.items() if not (r['walks'].get(k, {}).get('t') is not None and abs(r['walks'][k]['t'] - v) <= .1 * v)}
  check(not slow, 'every acceptance walk (mine, arrival, banks, return, king, cargo) takes within 10 % of its Stage 0 time', slow)
  # 5b. Exchange Square is an authored zone (masterplan Stage 1, src/towndecor.js TD_AUTHORED): every slot placed where it is
  # written, nothing automatic inside it, one fountain, one noticeboard, no well, at most four stalls, none at the bank door
  r = run(pg, """const TD = S.TD, Z = [383.5, 1032.5, 444.9, 1062.9], inZ = p => p.x >= Z[0] && p.x <= Z[2] && p.y >= Z[1] && p.y <= Z[3], props = [];
    for (const a of S.PIECES.values()) for (const p of a) if (inZ(p) && (p.lm || /^td_/.test(p.id)) && !S.insideBuild(p.x, p.y)) props.push({ k: p.lm || p.id, x: p.x, y: p.y });
    out.slots = TD.authored.filter(a => a.zone === 'exchange_square'); out.bad = out.slots.filter(a => !a.placed || !props.some(p => p.k === a.id && Math.abs(p.x - a.x) < 1e-6 && Math.abs(p.y - a.y) < 1e-6)).map(a => [a.slot, a.placed, a.why]);
    out.stray = props.filter(p => /^td_/.test(p.k) && !out.slots.some(a => a.id === p.k && Math.abs(p.x - a.x) < 1e-6 && Math.abs(p.y - a.y) < 1e-6)).map(p => [p.k, p.x, p.y]);
    const n = re => props.filter(p => re.test(p.k)).length; out.fountain = n(/fountain/); out.well = n(/well/); out.board = n(/notice/); out.stalls = n(/stall_|^awning$|^stall$/);
    const wb = S.AB.b.westbank, dx = wb.door.x + .5, dy = wb.door.y + 1; out.bankStalls = props.filter(p => /stall_|^awning$|^stall$/.test(p.k) && Math.hypot(p.x - dx, p.y - dy) < 3).map(p => [p.k, p.x, p.y]);""")
  check(len(r['slots']) == 31 and not r['bad'], f"all {len(r['slots'])} authored Exchange Square slots are placed at their coordinates", r['bad'])
  check(not r['stray'], 'no automatic decoration inside Exchange Square, only its authored slots', r['stray'][:8])
  check(r['fountain'] == 1 and r['well'] == 0 and r['board'] == 1, f"Exchange Square has one fountain ({r['fountain']}), no well ({r['well']}) and one noticeboard ({r['board']})", r)
  check(r['stalls'] <= 4 and not r['bankStalls'], f"at most 4 market stalls in the square ({r['stalls']}), none within 3 tiles of the West Bank door", r['bankStalls'])
  # 5b2. masterplan Stage 2: the castle courtyard, Crown Green and the Greymantle Hold yard are authored zones too. Every slot is
  # placed where it is written and nothing automatic is inside; the courtyard and the hold yard hold no market stall and no well;
  # Crown Green's ceremonial pieces (knights, lions, banners, the obelisk) actually stand
  r = run(pg, """const TD = S.TD; out.z = {};
    for (const z of TD.zones) { if (z.id === 'exchange_square') continue; const [x0, y0, x1, y1] = z.rect, props = [];
      for (const a of S.PIECES.values()) for (const p of a) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && (p.lm || /^td_/.test(p.id)) && !S.insideBuild(p.x, p.y)) props.push({ k: p.lm || p.id, x: p.x, y: p.y });
      const slots = TD.authored.filter(a => a.zone === z.id), at = (a, p) => p.k === a.id && Math.abs(p.x - a.x) < 1e-6 && Math.abs(p.y - a.y) < 1e-6;
      const n = re => props.filter(p => re.test(p.k)).length;
      out.z[z.id] = { slots: slots.length, bad: slots.filter(a => !a.placed || !props.some(p => at(a, p))).map(a => [a.slot, a.placed, a.why]),
        stray: props.filter(p => /^td_/.test(p.k) && !slots.some(a => at(a, p))).map(p => [p.k, p.x, p.y]),
        stalls: n(/stall_|^awning$|^stall$/), wells: n(/well/), carts: n(/handcart/), statues: n(/statue|obelisk|fountain|^monument$/), park: n(/flowerbed|tree_|td_shrub|bench_stone/), nonFishStalls: props.filter(p => /stall_|^awning$|^stall$/.test(p.k) && !/stall_fish/.test(p.k)).length, fishStalls: n(/stall_fish/),
        pierBlocked: props.filter(p => p.y > 1114 && [352.5, 393.5, 434.5, 522.5, 558.5].some(px => Math.abs(p.x - px) < 2.5)).map(p => [p.k, p.x, p.y]), knights: n(/statue_knight/), lions: n(/statue_lion/), banners: n(/td_banner/), obelisk: n(/obelisk/), monument: n(/^monument$/) }; }""")['z']
  STAGE4 = ('lyre_garden', 'lute_north', 'lute_quarter', 'lute_lane', 'guild_street', 'crown_office', 'crown_road', 'east_north', 'east_orchard', 'gazebo_garden', 'east_lamp', 'east_temple_street', 'east_temple', 'east_lane', 'east_gate', 'east_row_w', 'east_row_e')
  STAGE6 = ('west_gate_yard', 'mine_yard')
  for zid in ('castle_court', 'crown_green', 'greymantle_yard', 'east_market', 'royal_quay', 'east_quay') + STAGE4 + STAGE6:
    z = r.get(zid) or {'slots': 0, 'bad': ['zone missing'], 'stray': []}
    check(z['slots'] > 0 and not z['bad'], f"all {z['slots']} authored slots of {zid} are placed at their coordinates", z['bad'])
    check(not z['stray'], f"no automatic decoration inside {zid}, only its authored slots", z['stray'][:8])
  for zid in ('castle_court', 'greymantle_yard'):
    z = r.get(zid, {}); check(z.get('stalls') == 0 and z.get('wells') == 0, f"{zid} holds no market stall ({z.get('stalls')}) and no well ({z.get('wells')})", z)
  check(r.get('castle_court', {}).get('carts') == 0, 'the castle courtyard holds no handcart', r.get('castle_court'))
  # 5b3. masterplan Stage 3: the East market is a neighbourhood market (4 to 8 stalls, no royal or military monument, the bank
  # forecourt and the aisle open); the Royal Docks quays are a working waterfront (no statue, no fountain, no park planting,
  # no stall but a fish stall, nothing in the pier approaches)
  m = r.get('east_market', {})
  check(4 <= m.get('stalls', 0) <= 8 and m.get('statues') == 0 and m.get('knights') == 0 and m.get('lions') == 0 and m.get('obelisk') == 0 and m.get('wells') == 0, f"the East market has {m.get('stalls')} stalls (4 to 8) and no statue, knight, lion, obelisk or well", m)
  for zid in ('royal_quay', 'east_quay'):
    q = r.get(zid, {})
    check(q.get('statues') == 0 and q.get('park') == 0 and q.get('nonFishStalls') == 0 and q.get('fishStalls', 0) <= 1, f"{zid} is a working quay: no statue or fountain ({q.get('statues')}), no park planting or stone seat ({q.get('park')}), no market stall but the fish stall ({q.get('nonFishStalls')} other, {q.get('fishStalls')} fish)", q)
    check(not q.get('pierBlocked'), f"{zid}: nothing stands in the approach to a pier", q.get('pierBlocked'))
  rr = run(pg, """const keep = [], aisle = []; for (const a of S.PIECES.values()) for (const p of a) if (/^td_/.test(p.id || '')) { if (p.x >= 557.5 && p.x <= 567.5 && p.y >= 1051 && p.y <= 1066) keep.push([p.id, p.x, p.y]); if (p.x >= 569 && p.x <= 599 && p.y >= 1060.6 && p.y <= 1065.4) aisle.push([p.id, p.x, p.y]); } out.keep = keep; out.aisle = aisle;""")
  check(not rr['keep'] and not rr['aisle'], 'the East Bank forecourt (x 558-567, down to the aisle) and the market aisle (y 1061-1065, x 569-599) hold no prop', rr)
  # 5b4. masterplan Stage 4: the trades, culture and homes. Seventeen authored zones (every slot placed, nothing automatic inside);
  # no market stall, statue, knight, lion, obelisk or fountain stands in any of them (homes' rows, trade streets, gardens); every
  # bench in the two gardens faces its focus (within 9 tiles of the bandstand or the gazebo); the conservatory approach, the
  # East Gate plaza and the Temple Street frontage stay open; every home door has its two front props and a rear composition
  for zid in STAGE4:
    z = r.get(zid, {}); check(z.get('stalls') == 0 and z.get('statues') == 0 and z.get('wells') == 0, f"{zid} holds no market stall ({z.get('stalls')}), statue or fountain ({z.get('statues')}) and no well", z)
  rr = run(pg, """const TD = S.TD, P2 = [], B = S.AB.b, out0 = {}; for (const a of S.PIECES.values()) for (const p of a) if (/^td_/.test(p.id || '')) P2.push(p);
    const near = (cx, cy, R, re) => P2.filter(p => re.test(p.id) && Math.hypot(p.x - cx, p.y - cy) < R);
    out.lyreBenches = P2.filter(p => /bench/.test(p.id) && p.x >= 386 && p.x <= 413 && p.y >= 914 && p.y <= 938).map(p => Math.hypot(p.x - 398.5, p.y - 924.5));
    out.gazeboBenches = P2.filter(p => /bench_stone/.test(p.id) && p.x >= 554 && p.x <= 606 && p.y >= 898 && p.y <= 944).map(p => Math.hypot(p.x - 570.5, p.y - 914.5));
    out.conservatory = P2.filter(p => p.x > 400.2 && p.x < 404.8 && p.y > 906.6 && p.y < 916.2).map(p => [p.id, p.x, p.y]);
    out.gateBand = P2.filter(p => p.x >= 624 && p.x <= 637 && p.y >= 987.4 && p.y <= 992.6).map(p => [p.id, p.x, p.y]);
    out.gateKit = { sign: near(631, 990, 14, /signpost/).length, bench: near(631, 995, 8, /bench/).length, trough: near(631, 997, 10, /trough/).length, tree: near(631, 998, 12, /tree_/).length };
    out.homes = []; for (const h of S.AB.homes) { const b = h.B, d = b.door; if (d.axis === 'z') continue; const s = d.side === 'S' ? 1 : -1, fy = (s > 0 ? b.y + b.h : b.y) + s * 1.2;
      const frontN = P2.filter(p => Math.abs(p.x - (d.x + .5)) < 3.3 && Math.abs(p.y - fy) < 1.4).length, rearN = P2.filter(p => p.x > b.x - 2 && p.x < b.x + b.w + 2 && (s > 0 ? p.y < b.y : p.y > b.y + b.h) && Math.abs(p.y - (s > 0 ? b.y : b.y + b.h)) < 4.2).length;
      if (S.TD.zones.some(z => z.id !== 'exchange_square' && /^(lute|guild|crown_office|crown_road|east_)/.test(z.id) && b.cx >= z.rect[0] && b.cx <= z.rect[2] && b.cy >= z.rect[1] && b.cy <= z.rect[3]) && (frontN < 2 || rearN < 1)) out.homes.push([h.id, frontN, rearN]); }
    out.doorBlocked = []; for (const [k, b] of Object.entries(B)) { const d = b.door, s = d.side === 'S' ? 1 : -1; const blocked = P2.filter(p => /^td_(statue|stall|fountain|well|obelisk|bench|tree_|crates|barrels|firewood|hay|handcart|brazier|planter|flowerbed|sacks|weapon|polearm|veg|beehive|chicken|washing|shrub|dress|armor|shield|hide|trough|herb|bow|stocks|notice|torch|banner|lantern|signpost|instruments)/.test(p.id) && (d.axis === 'z' ? Math.abs(p.y - (d.y + .5)) < 1.3 && Math.abs(p.x - (d.x + (d.side === 'E' ? 1 : -1) * 1.6)) < 1.6 : Math.abs(p.x - (d.x + .5)) < 1.3 && Math.abs(p.y - (d.y + s * 1.6)) < 1.6)); if (blocked.length) out.doorBlocked.push([k, blocked.map(p => p.id)]); }""")
  check(rr['lyreBenches'] and all(d < 9 for d in rr['lyreBenches']), f"every bench in the Lyre Garden faces the bandstand ({len(rr['lyreBenches'])} benches, all within 9 tiles)", rr['lyreBenches'])
  check(len(rr['gazeboBenches']) >= 4 and all(d < 9 for d in rr['gazeboBenches']), f"Gazebo Garden has quiet seating around the gazebo ({len(rr['gazeboBenches'])} stone benches, all within 9 tiles)", rr['gazeboBenches'])
  check(not rr['conservatory'], 'the conservatory approach to Lyre Garden holds no prop', rr['conservatory'])
  check(not rr['gateBand'] and rr['gateKit']['sign'] >= 3 and rr['gateKit']['bench'] >= 2 and rr['gateKit']['trough'] >= 1 and rr['gateKit']['tree'] >= 3, 'the East Gate plaza road band is open; way-signs, a rest bay with benches, a trough and shade trees stand around it', [rr['gateBand'], rr['gateKit']])
  check(not rr['homes'], 'every home in the Stage 4 districts has its front props and a rear composition', rr['homes'][:6])
  check(not rr['doorBlocked'], 'no building door has a prop on its approach', rr['doorBlocked'][:6])
  g = r.get('crown_green', {})
  check(g.get('knights') == 2 and g.get('lions') == 2 and g.get('banners', 0) >= 4 and g.get('obelisk') == 1 and g.get('monument') == 1, f"Crown Green has its knights ({g.get('knights')}), lions ({g.get('lions')}), banners ({g.get('banners')}), obelisk ({g.get('obelisk')}) and the King's Lantern", g)
  # 5c. decoration outside Abeerdoom is unchanged: count and hash of the placed kit props per town (pinned at v0.108; a PR that
  # means to redecorate a town updates its line here; turned buildings in Vespar and Moonglen re-pinned those two; Stage 2 re-pinned Mynoc, Vespar and Moonglen; Stage 3 L wings re-pinned Mynoc; Stage 2c, turned buildings deeper than wide, re-pinned Mynoc, Vespar and Moonglen)
  r = run(pg, """const towns = {}; for (const a of S.PIECES.values()) for (const p of a) if (/^td_/.test(p.id || '')) { const z = S.zoneAt(Math.floor(p.x), Math.floor(p.y)) || '?'; (towns[z] = towns[z] || []).push(p.id + '@' + p.x.toFixed(2) + ',' + p.y.toFixed(2)); }
    const h = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };
    out.towns = {}; for (const [z, l] of Object.entries(towns)) out.towns[z] = [l.length, h(l.sort().join('|'))];""")
  PIN = {'moonglen': [763, '6982d004'], 'mynoc': [241, '33f5b964'], 'quay': [214, 'c7be3cc9'], 'skara': [121, 'f44782f1'], 'vespar': [693, 'ff9bad81'], 'abgrave': [76, 'ee3fefb7'], 'mine': [1, '9bc18207']}
  moved = {k: [r['towns'].get(k), v] for k, v in PIN.items() if r['towns'].get(k) != v}
  check(not moved, 'decoration in every other town is unchanged (count and hash of placed props)', moved)
  # 5c2. the walk between the Lyre Garden and the Gazebo Garden goes round by the Exchange Bridge: the navigator, given the wide box town life
  # gives Abeerdoom (pad 130), finds it both ways (with the old 40-tile box it said "unreachable")
  r = pg.evaluate("""() => { const S = __SF, res = {}; for (const [k, a, b] of [['there', [398, 925], [580, 930]], ['back', [580, 930], [398, 925]]]) {
    const j = S.navRequest(a[0], a[1], b[0], b[1], { doors: true, direct: true, maxNodes: 400000, pad: 130 }); let g = 0; while (j.status === 'running' && g++ < 2000) S.navTick();
    res[k] = { status: j.status, n: j.path && j.path.length, reason: j.reason }; } return res; }""")
  check(r['there']['status'] == 'found' and r['back']['status'] == 'found', 'the navigator finds a way from the Lyre Garden to the Gazebo Garden and back', r)
  HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
  def life_page(q):   # a page of its own (the game day moves the clock; the court tests below need the day they had); the whole town runs wherever the player is when tiers are off
    pq = b.new_page(viewport={'width': 844, 'height': 390}); pq.on('pageerror', lambda e: errs.append(str(e))); pq.add_init_script(HOLD); pq.goto('file://' + f + q); pq.wait_for_timeout(400)
    pq.evaluate('localStorage.clear()'); pq.reload(); pq.wait_for_timeout(400); pq.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pq.wait_for_timeout(700); return pq
  # 5d/5e. urban life, the full game day and the watch's jurisdiction live in tests/abeerdoom-smoke/life.py (its own CI line)
  # 5c3. building shapes masterplan: the Lute & Laurel is an L on the corner of North Road and King's Way (main door north, the wing's door
  # west onto King's Way). Walkers sent from the streets around it into the common room, the beer-garden side and the wing all get in (the
  # full-day sim once left citizens standing at its north door; this is the direct check)
  pl = life_page('?adv=off&tiers=off')   # a page of its own: two minutes of world time pass
  r = pl.evaluate("""() => { const S = __SF, b = S.AB.b.lute, w = b.wings && b.wings[0], starts = [[426.5, 866.5], [416.5, 880.5], [416.5, 905.5], [440.5, 867], [404.5, 867], [428.5, 884.5], [446.5, 912], [426.5, 912]];
    const goals = [[b.cx, b.cy], [b.x + 2.5, b.y + 2.5], [b.x + b.w - 2.5, b.y + 3.5]].concat(w ? [[w.x + w.w / 2, w.y + w.h / 2]] : []), runs = [];
    starts.forEach((st, i) => goals.forEach((g, k) => { const e = S.addEnt({ kind: 'npc', role: 'traveller', dev: true, name: 'Lute walker ' + i + '.' + k, x: st[0], y: st[1], sect: 0, home: { x: st[0], y: st[1] } });
      S.navTo(e, g[0], g[1], { doors: true, direct: true, speed: S.SF.WALK * .55, maxNodes: 400000, name: 'the Lute & Laurel' }); runs.push({ e, st, g }); }));
    for (let t = 0; t < 120; t += .05) S.update(.05);
    const out = { wing: !!w, wingDoor: w && w.door && w.door.side, n: runs.length, miss: runs.filter(r => Math.hypot(r.e.x - r.g[0], r.e.y - r.g[1]) > 1.5).map(r => [r.st, r.g, +r.e.x.toFixed(1), +r.e.y.toFixed(1), r.e.nav && r.e.nav.state, r.e.nav && r.e.nav.reason]) };
    for (const r of runs) S.rmEnt(r.e); return out; }""")
  check(r['wing'] and r['wingDoor'] == 'W' and not r['miss'], f"the Lute & Laurel is an L with a King's Way door, and all {r['n']} walkers from the streets around it get into the common room, the garden side and the wing", r)
  pl.close()
  # 6. the two banks share one ledger: deposit a marked item at West Bank, save, reload, withdraw it at East Bank, exactly one copy
  r = run(pg, """const ring = S.SF.newItem('ring', 1, { name: 'Tess’s marked ring', mark: 'abeerdoom-test' }); P.pack.items.push(ring);
    const wb = npcNamed('Aldous'); tp(wb.x, wb.y + 1.4); talkTo('Aldous'); out.panel1 = S.PANEL_K; S.ACT.dep({ u: ring.uid }); S.closePanel(); S.save();
    out.inBank = P.bank.items.filter(i => i.mark === 'abeerdoom-test').length; out.inPack = P.pack.items.filter(i => i.mark === 'abeerdoom-test').length;""")
  check(r['panel1'] == 'bank' and r['inBank'] == 1 and r['inPack'] == 0, 'the West Bank banker opens the bank and takes the marked ring', r)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
  r = run(pg, """const eb = npcNamed('Ambrose'); tp(eb.x, eb.y + 1.4); talkTo('Ambrose'); out.panel = S.PANEL_K; const it = P.bank.items.find(i => i.mark === 'abeerdoom-test'); if (it) S.ACT.wd({ u: it.uid }); S.closePanel();
    out.inBank = P.bank.items.filter(i => i.mark === 'abeerdoom-test').length; out.inPack = P.pack.items.filter(i => i.mark === 'abeerdoom-test').length; out.where = S.zoneAt(Math.floor(P.x), Math.floor(P.y));""")
  check(r['panel'] == 'bank' and r['inBank'] == 0 and r['inPack'] == 1, 'after a reload, East Bank pays out the same ring: exactly one copy, now in the pack', r)
  # 6b. #492: part of a stack out of the bank. A stack too heavy for the pack was stuck for good; now the row has an amount box and
  # Take: only that many come out, the rest stays banked, and a whole-stack Take all that is too heavy is still refused
  r = run(pg, """const eb = npcNamed('Ambrose'); tp(eb.x, eb.y + 1.4); const ore = S.SF.newItem('ore', 6000); P.bank.items.push(ore); const total0 = S.SF.count(P.bank, 'ore') + S.SF.count(P.pack, 'ore');
    talkTo('Ambrose'); out.panel = S.PANEL_K; const box = document.getElementById('bankq-' + ore.uid); out.hasBox = !!box; out.boxMax = box && +box.max;
    S.ACT.wd({ u: ore.uid }); out.whole = S.SF.count(P.pack, 'ore');   // the whole stack: too heavy, refused, nothing moves
    box.value = '25'; document.querySelector('[data-a=wd][data-part]').click();
    out.part = S.SF.count(P.pack, 'ore'); out.rest = ore.qty; out.total = S.SF.count(P.bank, 'ore') + S.SF.count(P.pack, 'ore') - total0;
    box.value = '0'; S.ACT.wd({ u: ore.uid, part: 1 }); out.zero = S.SF.count(P.pack, 'ore'); S.closePanel();""")
  check(r['panel'] == 'bank' and r['hasBox'] and r['boxMax'] == 6000 and r['whole'] == 0 and r['part'] == 25 and r['rest'] == 5975 and r['total'] == 0 and r['zero'] == 25, 'the bank takes part of a stack out: 25 of 6000 ore, the rest stays, a whole heavy stack and a zero are refused, nothing made or lost', r)
  # 7. the court: Lord Scottish on his throne in the Great Hall, an audience by day, closed at night; the chamberlain and herald know the hours
  r = run(pg, """const k = npcNamed('Lord Scottish'); out.king = k && { x: k.x, y: k.y, inside: (S.insideBuild(k.x, k.y) || {}).id, role: k.role }; const said = [];
    const orig = k && k.say; S.setHour && 0; out.open = S.abCourtOpen(); tp(S.AB.anchors.audience.x, S.AB.anchors.audience.y); P.sel = k; S.interact(); step(8); out.aud = (P.cx.abAud || {}).n || 0; out.objAfter = S.questObjective();
    out.offPost = S.ents.filter(e => e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom' && !(e.life && e.life.shift !== undefined) && e.home && Math.hypot(e.x - e.home.x, e.y - e.home.y) > 3).map(e => [e.name, e.x, e.y]);
    out.chamberlain = !!npcNamed('Chamberlain'); out.herald = !!npcNamed('Herald'); out.guards = S.ents.filter(e => e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom' && !(e.life && e.life.shift !== undefined)).length;
    out.services = ['banker', 'healer', 'smith', 'provisioner', 'innkeeper', 'mage', 'reagents', 'tailor', 'fishmonger', 'stable', 'jeweller', 'carpenter', 'tanner', 'armourer', 'fletcher', 'weaponsmith', 'miner'].filter(r => !S.ents.some(e => e.kind === 'npc' && e.role === r && e.town === 'abeerdoom'));""")
  check(r['king'] and r['king']['inside'] == 'ab_hall' and r['king']['role'] == 'king', 'Lord Scottish stands at his throne inside the Great Hall', r['king'])
  check((not r['open']) or r['aud'] >= 1, f"speaking to Lord Scottish during court hours opens an audience (court open: {r['open']}, audiences: {r['aud']})", r)
  check((not r['open']) or (r['objAfter'] and 'Roderic Hale' in r['objAfter']['t']), 'after the audience the errand is the giver the king named: a swordsman is sent to Sergeant Hale (no arrow to the far Saltmarsh Quay)', r['objAfter'])
  check(not r['offPost'], 'every Abeerdoom guard stays at the post the plan gives it', r['offPost'])
  check(r['chamberlain'] and r['herald'] and r['guards'] >= 15 and not r['services'], f"the chamberlain, the herald, {r['guards']} guards and every service keeper are in place", r)
  # 8. stations and signs
  r = run(pg, """out.st = S.STATIONS.filter(s => s.town === 'abeerdoom').map(s => s.k).sort(); out.signs = S.ANN.signs.filter(s => S.zoneAt(Math.floor(s.x), Math.floor(s.y)) === 'abeerdoom').length; out.gate = !!S.ANN.gates.find(g => g.id === 'abeerdoom'); out.boat = !!S.ANN.routes.find(r => r.id === 'royal');""")
  check(r['st'] == ['anvil', 'anvil', 'bench', 'bench', 'fire', 'forge', 'forge', 'still'] and r['signs'] >= 5 and r['gate'] and r['boat'], f"the Kingsforge, the mine forge, the joinery benches, the Castle Kitchens hearth, the Mortar & Moon alchemy still, {r['signs']} signposts, the Abeerdoom moongate and the royal packet are in place", r)
  # 8b. the King's Mine: a mountain and a cave floor that are ore everywhere (UO-style), a pickaxe brings ore out of both
  r = run(pg, """let cliff = 0, floor = 0, reach = 0; const [x0, y0, x1, y1] = S.AB_PLAN.mine.rect;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const m = S.AB.mine && S.abMineAt(x, y), n = S.nodeAt(x, y); if (m === 1 && n && n.skill === 'mining') cliff++; if (m === 2 && n && n.skill === 'mining') floor++; }
    out.cliff = cliff; out.floor = floor; out.quay = !!S.nodeAt(95, 297) || true;
    const ore = () => P.pack.items.filter(i => /ore/.test(i.id)).reduce((a, i) => a + i.qty, 0);
    if (!P.pack.items.some(i => i.id === 'pickaxe')) P.pack.items.push(S.SF.newItem('pickaxe', 1));
    out.dig = {}; for (const [nm, tx, ty] of [['floor', 592, 813], ['face', null, null]]) { let X = tx, Y = ty;
      if (nm === 'face') { outer: for (let y = 846; y > 790; y--) for (let x = 560; x < 630; x++) if (S.abMineAt(x, y) === 1 && S.canStand(P, x + .5, y + 1.5) && S.abMineAt(x, y + 1) === 0) { X = x; Y = y; break outer; } }
      tp(X + .5, Y + 1.5); const n = S.nodeAt(X, Y), o0 = ore(); let k = 0; while (ore() === o0 && k++ < 40) { S.startGather(n); step(5); }
      out.dig[nm] = { at: [X, Y], name: n && n.name, got: ore() - o0, tries: k }; }
    out.foreman = !!npcNamed('Greta Delve'); out.smith = !!npcNamed('Tobias Ironhand'); out.arms = ['Edric Mailwright', 'Rosalind Edge'].filter(n => !npcNamed(n));""")
  check(r['cliff'] > 200 and r['floor'] > 300, f"the King's Mine: {r['cliff']} mountain tiles and {r['floor']} floor tiles can be mined", r)
  check(all(v['got'] > 0 for v in r['dig'].values()), 'a pickaxe brings ore out of the mine floor and out of the mountain face', r['dig'])
  check(r['foreman'] and r['smith'] and not r['arms'], 'the mine foreman, the mine-forge smith, the armourer and the weaponsmith are at their posts', r)
  # 8b2. First Iron (tutorial 1): Greta Delve's offer, walked end to end by a pure miner (Mining 50, Blacksmithy 0)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Miner', template: 'blacksmith', town: 'abeerdoom', skills: [['mining', 50], ['lumberjacking', 50]] })"); pg.wait_for_timeout(900)
  r = run(pg, """out.smith = P.skills.blacksmithy.v; out.recs = (P.cx.recs || []).map(x => x.q); out.obj = S.questObjective() && S.questObjective().t; out.state = S.gq('FI1').s;
    S.openPanel('journal'); out.jr = document.querySelector('#panel').innerText.includes('Greta Delve') && document.querySelector('#panel').innerText.includes('First Iron'); S.closePanel();
    out.picks0 = SF.count(P.pack, 'pickaxe'); out.gold0 = SF.count(P.pack, 'gold');""")
  check(r['smith'] == 0 and r['recs'] == ['FI1'] and r['obj'] and 'Lord Scottish' in r['obj'] and r['state'] == 'none' and r['jr'],
        'a fresh pure miner is offered First Iron in the journal and nothing is accepted for them; the court stays the first objective', r)
  r = run(pg, """tp(595.5, 851.4); const g = talkTo('Greta Delve'); out.panel = S.PANEL_K; out.work = !!document.querySelector('[data-a=tab][data-t=work]'); out.shop = !!document.querySelector('[data-a=buy]') && !!document.querySelector('[data-a=tab][data-t=learn]'); document.querySelector('[data-a=tab][data-t=work]').click(); const html = document.querySelector('#panel').innerHTML;
    out.offer = html.includes('First Iron') && html.includes('data-a="gqacc"') && html.includes('Mining');
    document.querySelector('[data-a=gqacc][data-q=FI1]').click(); out.state = S.gq('FI1').s; out.track = P.cx.track; out.obj = S.questObjective().t; out.markerNpc = !!g.name;""")
  check(r['panel'] == 'shop' and r['work'] and r['offer'] and r['shop'] and r['state'] == 'active' and r['track'] == 'FI1',
        'Greta shows the offer with her lessons still on the panel; Accept starts First Iron and tracks it', r)
  r = run(pg, """let X, Y; outer: for (let y = 846; y > 790; y--) for (let x = 560; x < 630; x++) if (S.abMineAt(x, y) === 1 && S.canStand(P, x + .5, y + 1.5) && S.abMineAt(x, y + 1) === 0) { X = x; Y = y; break outer; }
    const ore = () => SF.count(P.pack, 'ore'), mine = want => { tp(X + .5, Y + 1.5); const n = S.nodeAt(X, Y); let k = 0; while (ore() < want && k++ < 80) { if (!S.nodeStock(X, Y).n) S.nodeStock(X, Y).n = 11; S.startGather(n); step(5); } return k; };
    out.k1 = mine(3); out.ore1 = ore(); out.p0 = S.gq('FI1').p[0]; out.obj1 = S.questObjective().t;
    // a failed smelt (forced): 3 ore become 2, step 2 stays open, the objective points back at the mine face
    tp(566.0, 854.4); S.setRng(() => .999); S.startCraft('ironbar', 1, null); step(4); S.setRng(lcg(11));
    out.afterFail = { ore: ore(), bars: SF.count(P.pack, 'ironbar'), p1: S.gq('FI1').p[1] || 0, obj: S.questObjective().t, at: S.questObjective().at };
    P.batch = null; P.task = null; out.k2 = mine(3); out.ore2 = ore();
    tp(566.0, 854.4); S.setRng(() => 0); S.startCraft('ironbar', 1, null); step(4); S.setRng(lcg(12));
    out.afterWin = { ore: ore(), bars: SF.count(P.pack, 'ironbar'), p1: S.gq('FI1').p[1] || 0, obj: S.questObjective().t, ready: S.gq('FI1').s === 'active' };""")
  af, aw = r['afterFail'], r['afterWin']
  check(r['ore1'] >= 3 and r['p0'] == 3 and '%' in r['obj1'], f"mining 3 iron ore at the King's Mine face counts for step 1 ({r['p0']}/3 after {r['k1']} strokes)", r)
  check(af['bars'] == 0 and af['ore'] == r['ore1'] - 1 and af['p1'] == 0 and af['at']['y'] < 850, f"a failed smelt costs exactly 1 ore, leaves step 2 open and points back to the mine face ({af['obj']})", r)
  check(r['ore2'] >= 3 and aw['bars'] == 1 and aw['p1'] == 1 and aw['ore'] == r['ore2'] - 3, f"after more ore, a smelt at the mine forge makes the bar and completes step 2 (retry mined {r['k2']} strokes)", r)
  r = run(pg, """tp(595.5, 851.4); const g = talkTo('Greta Delve'); out.tabDefault = document.querySelector('[data-a=tab][data-t=work].ac') !== null; const g0 = SF.count(P.pack, 'gold'), p0 = SF.count(P.pack, 'pickaxe'); out.claimBtn = !!document.querySelector('[data-a=gqclaim][data-q=FI1]');
    document.querySelector('[data-a=gqclaim][data-q=FI1]').click(); out.state = S.gq('FI1').s; out.dGold = SF.count(P.pack, 'gold') - g0; out.dPick = SF.count(P.pack, 'pickaxe') - p0;
    out.newPick = P.pack.items.filter(i => i.id === 'pickaxe' && i.starter).length; out.bar = SF.count(P.pack, 'ironbar'); out.track = P.cx.track;
    S.ACT.gqclaim({ q: 'FI1' }); S.ACT.gqpay({ q: 'FI1' }); out.dGold2 = SF.count(P.pack, 'gold') - g0; out.dPick2 = SF.count(P.pack, 'pickaxe') - p0; out.owed = S.gq('FI1').pending || 0;""")
  check(r['tabDefault'] and r['claimBtn'] and r['state'] == 'done' and r['dGold'] == 20 and r['dPick'] == 1 and r['newPick'] >= 2 and r['bar'] == 1 and r['track'] is None and r['dGold2'] == 20 and r['dPick2'] == 1 and r['owed'] == 0,
        'turn-in pays exactly 20 gold and one starter-flagged pickaxe, keeps the bar, and a second claim or collect pays nothing', r)
  pg.evaluate("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = pg.evaluate("() => { const S = __SF, SF = S.SF, q = S.gq('FI1'), g = S.ents.find(e => e.kind === 'npc' && e.name.startsWith('Greta Delve')); S.P.x = g.x; S.P.y = g.y + 1.5; S.P.talkTo = g; S.ACT.gqclaim({ q: 'FI1' }); return { s: q.s, pending: q.pending || 0, items: (q.pendingItems || []).length, picks: SF.count(S.P.pack, 'pickaxe'), gold: SF.count(S.P.pack, 'gold') }; }")
  check(r['s'] == 'done' and r['pending'] == 0 and r['items'] == 0 and r['picks'] == 2, 'after a save and reload First Iron is still done and a claim pays nothing more', r)
  # a full pack never loses the reward: it waits owed, and is paid once when there is room
  r = run(pg, """tp(595.5, 851.4); talkTo('Greta Delve'); const q = S.gq('FI1'); q.pending = 20; q.pendingItems = [{ id: 'pickaxe', starter: true }]; const g0 = SF.count(P.pack, 'gold'), p0 = SF.count(P.pack, 'pickaxe');
    const bag = P.pack.items.slice(); P.pack.items.push(SF.newItem('ironbar', 400)); S.ACT.gqpay({ q: 'FI1' }); out.blocked = [q.pending, q.pendingItems.length, SF.count(P.pack, 'gold') - g0];
    P.pack.items.pop(); S.ACT.gqpay({ q: 'FI1' }); out.paid = [q.pending, (q.pendingItems || []).length, SF.count(P.pack, 'gold') - g0, SF.count(P.pack, 'pickaxe') - p0]; S.ACT.gqpay({ q: 'FI1' }); out.again = [SF.count(P.pack, 'gold') - g0, SF.count(P.pack, 'pickaxe') - p0];""")
  check(r['blocked'][0] == 20 and r['blocked'][1] == 1 and r['paid'] == [0, 0, 20, 1] and r['again'] == [20, 1], 'a full pack keeps the reward owed (nothing lost), and it is paid once when there is room', r)
  # a character who ignores Greta and goes to court is unaffected
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Walker', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """out.guild = Object.keys(S.Q.guild || {}).length; out.recs = (P.cx.recs || []).map(x => x.q); out.obj = S.questObjective().t; S.P.cx.abAud = { n: 1 }; out.after = S.questObjective(); out.nogreta = S.gq('FI1').s;""")
  check(r['guild'] == 0 and r['recs'] == ['BW1'] and 'Lord Scottish' in r['obj'] and r['nogreta'] == 'none' and r['after'] is None, 'a swordsman who never speaks to Greta has no quest state (Hale is only suggested) and the court objective works as before', r)
  # 8b3. tutorial Stage 2: A Blade for the Watch (Hale, yard rats), The Cemetery Gate (one weakened skeleton), An Edge for Hammer & Mail (Tobias, dagger)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Recruit', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """out.recs = (P.cx.recs || []).map(x => x.q); out.obj = S.questObjective().t; out.markerFree = !S.ents.some(e => e.quest === 'yard');
    const h = npcNamed('Sergeant-at-arms Roderic Hale'); tp(h.x, h.y + 1.5); talkTo('Sergeant-at-arms Roderic Hale'); const html = document.querySelector('#panel').innerHTML;
    out.panel = S.PANEL_K; out.lessons = html.includes('data-a="learn"') || html.includes('Learn'); out.workTab = !!document.querySelector('[data-a=tab][data-t=work]'); document.querySelector('[data-a=tab][data-t=work]').click(); const html2 = document.querySelector('#panel').innerHTML;   // v0.256: a trainer with starter work shows Lessons and Work tabs
    out.offer = html2.includes('data-a="gqacc" data-q="BW1"') || !!document.querySelector('[data-a=gqacc][data-q=BW1]'); out.cgLocked = !document.querySelector('[data-a=gqacc][data-q=CG1]') && html2.includes('After A Blade for the Watch');
    out.cgEarly = (S.ACT.gqacc({ q: 'CG1' }), S.gq('CG1').s); out.reward = html2.includes('15 gold and 5 bandages');
    document.querySelector('[data-a=gqacc][data-q=BW1]').click(); out.state = S.gq('BW1').s; out.step = S.gqStep('BW1'); out.obj2 = S.questObjective(); out.gold0 = SF.count(P.pack, 'gold'); out.band0 = SF.count(P.pack, 'bandage');""")
  check(r['recs'] == ['BW1'] and 'Lord Scottish' in r['obj'] and r['panel'] == 'trainer' and r['workTab'] and r['lessons'] and r['offer'] and r['cgLocked'] and r['cgEarly'] == 'none' and r['reward'],
        'a fresh swordsman is suggested Hale; Hale shows his lessons, the offer and its reward, and the Cemetery Gate stays locked until the first drill is done', r)
  check(r['state'] == 'active' and r['step'] == 1 and 'barracks yard' in r['obj2']['t'],
        f"Accept starts A Blade for the Watch; with the starter sword in hand the objective is the yard ({r['obj2']['t']})", r)
  # the walker clears every creature at the start of each run, so the drill is spawned and fought inside one run (a rat still fighting you may finish its fight)
  # a guard's kill, a spell's kill and a pet's kill give no credit; your own blade does, on the practice rats only (QA B03-001)
  r = run(pg, """const y = S.questObjective().at; tp(y.x, y.y + 2.5); S.TUT_PRACTICE.yard.next = 0; step(2); const rats = () => S.ents.filter(e => e.quest === 'yard' && !e.gone && e.hp > 0);
    out.spawned = rats().length; out.onGuarded = rats().every(m => S.protAt(Math.floor(m.x), Math.floor(m.y)));
    const guard = S.ents.find(e => e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom'); const r0 = rats()[0]; S.damageMon(r0, 999, 'phys', guard); out.guardKill = S.gq('BW1').p[1] || 0;
    step(7); const r1 = rats()[0]; if (r1) S.damageMon(r1, 999, 'spell', P); out.spellKill = S.gq('BW1').p[1] || 0;
    let k = 0; while (S.gqStep('BW1') === 1 && k++ < 400) { const r = rats()[0]; if (r) { if (Math.hypot(r.x - P.x, r.y - P.y) > 1) { P.x = r.x + .8; P.y = r.y; } P.sel = r; P.armed = true; } step(.5); }
    out.k = k; out.p = S.gq('BW1').p[1]; out.ready = S.gqReady('BW1'); out.hp = Math.round(P.hp); out.war = P.war; step(8); out.left = rats().filter(m => !m.target).length; out.obj = S.questObjective().t;""")
  check(r['spawned'] == 2 and r['onGuarded'], 'two practice rats rise in the yard south of the barracks, on guarded ground, for the recruit on the step', r)
  check(r['guardKill'] == 0 and r['spellKill'] == 0, 'a rat killed by a guard or by a spell gives no credit', r)
  check(r['p'] == 2 and r['ready'] and r['war'] and r['left'] == 0 and 'Roderic Hale' in r['obj'], f"two rats killed with the sword in war mode finish the drill ({r['k'] / 2:.0f} s, {r['hp']} hp left); no new rat rises and the objective points back to Hale", r)
  r = run(pg, """const h = npcNamed('Sergeant-at-arms Roderic Hale'); tp(h.x, h.y + 1.5); talkTo('Sergeant-at-arms Roderic Hale'); const g0 = SF.count(P.pack, 'gold'), b0 = SF.count(P.pack, 'bandage');
    document.querySelector('[data-a=gqclaim][data-q=BW1]').click(); out.s = S.gq('BW1').s; out.dg = SF.count(P.pack, 'gold') - g0; out.db = SF.count(P.pack, 'bandage') - b0;
    S.ACT.gqclaim({ q: 'BW1' }); S.ACT.gqpay({ q: 'BW1' }); out.dg2 = SF.count(P.pack, 'gold') - g0; out.db2 = SF.count(P.pack, 'bandage') - b0;
    out.cgOpen = !!document.querySelector('[data-a=gqacc][data-q=CG1]'); S.ACT.gqacc({ q: 'CG1' }); out.cg = S.gq('CG1').s; out.obj = S.questObjective();""")
  check(r['s'] == 'done' and r['dg'] == 15 and r['db'] == 5 and r['dg2'] == 15 and r['db2'] == 5, 'Hale pays exactly 15 gold and 5 bandages, once', r)
  check(r['cgOpen'] and r['cg'] == 'active' and 'cemetery gate' in r['obj']['t'], 'then the Cemetery Gate opens and points at the gate', r)
  # the cemetery skeleton: a beginner can win it by day; the retreat east reaches guarded ground the ordinary dead cannot enter
  r = run(pg, """const g = S.TUT_SPOT.grave(), res = []; out.inGrave = S.zoneAt(Math.floor(g.x), Math.floor(g.y)); out.prot = S.protAt(Math.floor(g.x), Math.floor(g.y));
    let safe = null; for (let x = g.x; x < g.x + 20; x += .5) if (S.protAt(Math.floor(x), Math.floor(g.y))) { safe = x - g.x; break; } out.safe = safe;
    out.deadBlocked = !S.canStand({ kind: 'mon' }, g.x + safe + .5, g.y); out.questOk = S.canStand({ kind: 'mon', quest: 'grave' }, g.x + safe + .5, g.y);
    const hp0 = P.hp; for (let i = 0; i < 8; i++) { S.Q.guild.CG1 = { s: 'active', p: [], at: 0 }; for (const e of S.ents.slice()) if (e.quest === 'grave') S.rmEnt(e); P.hp = hp0; S.TUT_PRACTICE.grave.next = 0;
      tp(g.x + 4, g.y); step(1); const sk = S.ents.find(e => e.quest === 'grave' && !e.gone); if (!sk) { res.push('none'); continue; } let t = 0;
      while (t < 120 && !P.ghost && P.hp > 0 && !sk.gone && sk.hp > 0) { if (Math.hypot(sk.x - P.x, sk.y - P.y) > 1.1) { P.x = sk.x + .9; P.y = sk.y; } P.sel = sk; P.armed = true; step(.5); t += .5; }
      res.push(P.ghost ? 'died' : sk.gone || sk.hp <= 0 ? 'won' : 'draw'); if (P.ghost) S.resurrect(); }
    out.res = res; out.p = S.gq('CG1').p[0]; out.ready = S.gqReady('CG1'); out.sk = S.ents.filter(e => e.quest === 'grave' && !e.gone).length;""")
  check(r['inGrave'] == 'abgrave' and not r['prot'] and r['safe'] is not None and r['safe'] <= 10 and r['deadBlocked'],
        f"the restless skeleton stands just inside the cemetery gate; guarded ground the ordinary dead cannot enter is {r['safe']} tiles east", r)
  check(r['res'].count('won') >= 7 and r['ready'] and r['sk'] == 0, f"a fresh swordsman beats the restless skeleton: {r['res'].count('won')} of {len(r['res'])} fights won", r['res'])
  r = run(pg, """const h = npcNamed('Sergeant-at-arms Roderic Hale'); tp(h.x, h.y + 1.5); talkTo('Sergeant-at-arms Roderic Hale'); const g0 = SF.count(P.pack, 'gold'); S.ACT.gqclaim({ q: 'CG1' }); S.ACT.gqclaim({ q: 'CG1' }); out.dg = SF.count(P.pack, 'gold') - g0; out.s = S.gq('CG1').s;""")
  check(r['dg'] == 15 and r['s'] == 'done', 'the Cemetery Gate pays 15 gold once', r)
  pg.evaluate("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = pg.evaluate("() => { const S = __SF; return [S.gq('BW1').s, S.gq('CG1').s, S.ents.filter(e => e.quest === 'yard' || e.quest === 'grave').length]; }")
  check(r == ['done', 'done', 0], 'after a reload both drills stay done and no practice creature comes back', r)
  # a recruit with no melee weapon is lent a sword on Accept
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Mage', template: 'mage', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """const h = npcNamed('Sergeant-at-arms Roderic Hale'); tp(h.x, h.y + 1.5); talkTo('Sergeant-at-arms Roderic Hale'); out.w0 = P.equip.weapon && P.equip.weapon.id; S.ACT.gqacc({ q: 'BW1' }); out.s = S.gq('BW1').s; out.step = S.gqStep('BW1');
    out.sword = P.pack.items.filter(i => i.id === 'sword' && i.starter).length; out.obj = S.questObjective().t;""")
  check(r['s'] == 'active' and r['sword'] == 1 and r['step'] == 0 and 'sword' in r['obj'].lower(), 'a recruit with no melee weapon gets a starter-flagged sword and is told to equip it first', r)
  # An Edge for Hammer & Mail: a pure smith takes the practice iron, a failed forge costs a bar and a strap, the dagger is handed in for 20 gold and fresh tongs
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Smith', template: 'blacksmith', town: 'abeerdoom', skills: [['blacksmithy', 50], ['armslore', 50]] })"); pg.wait_for_timeout(900)
  r = run(pg, """out.recs = (P.cx.recs || []).map(x => x.q); const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); out.panel = S.PANEL_K;
    const wt = document.querySelector('[data-a=tab][data-t=work]'); if (wt) wt.click(); out.offer = !!document.querySelector('[data-a=gqacc][data-q=ED1]'); out.reward = document.querySelector('#panel').innerText.includes('20 gold and a fresh smith');
    const b = npcNamed('Bertram Stoneharrow'); out.bertram = b ? S.gqHere(b).length : -1; const tg0 = SF.count(P.pack, 'tongs');
    S.ACT.gqacc({ q: 'ED1' }); out.s = S.gq('ED1').s; out.bars = SF.count(P.pack, 'ironbar'); out.straps = SF.count(P.pack, 'strap'); out.tongs = SF.count(P.pack, 'tongs') - tg0; out.obj = S.questObjective().t;""")
  check('ED1' in r['recs'] and r['panel'] == 'shop' and r['offer'] and r['bertram'] == 0 and r['s'] == 'active' and r['bars'] == 3 and r['straps'] == 3 and r['tongs'] == 0 and '%' in r['obj'],
        f"a pure smith is suggested Tobias; Accept hands over 3 bars and 3 straps (no second tongs: they have some) and the objective shows the chance ({r['obj']}); the royal smith offers nothing", r)
  r = run(pg, """const a = S.TUT_SPOT.anvil(); tp(a.x, a.y); S.setRng(() => .999); S.startCraft('dagger', 1, 'iron'); step(5); S.setRng(lcg(21));
    out.fail = { bars: SF.count(P.pack, 'ironbar'), straps: SF.count(P.pack, 'strap'), p: S.gq('ED1').p[0] || 0, dag: SF.count(P.pack, 'dagger') };
    P.batch = null; P.task = null; S.setRng(() => 0); S.startCraft('dagger', 1, 'iron'); step(5); S.setRng(lcg(22));
    out.win = { bars: SF.count(P.pack, 'ironbar'), p: S.gq('ED1').p[0] || 0, dag: SF.count(P.pack, 'dagger'), step: S.gqStep('ED1'), obj: S.questObjective().t };""")
  check(r['fail']['bars'] == 2 and r['fail']['straps'] == 2 and r['fail']['p'] == 0 and r['fail']['dag'] == 0, 'a failed forge at the mine forge anvil uses up one bar and one strap and leaves the step open', r)
  check(r['win']['dag'] == 1 and r['win']['p'] == 1 and r['win']['step'] == 2 and 'Tobias' in r['win']['obj'], 'a good forge makes the iron dagger and the objective turns to Tobias', r)
  r = run(pg, """const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); const g0 = SF.count(P.pack, 'gold'), tg0 = SF.count(P.pack, 'tongs');
    S.ACT.gqclaim({ q: 'ED1' }); out.s = S.gq('ED1').s; out.dg = SF.count(P.pack, 'gold') - g0; out.dt = SF.count(P.pack, 'tongs') - tg0; out.dag = SF.count(P.pack, 'dagger'); out.newT = P.pack.items.filter(i => i.id === 'tongs' && i.starter).length;
    S.ACT.gqclaim({ q: 'ED1' }); S.ACT.gqpay({ q: 'ED1' }); out.dg2 = SF.count(P.pack, 'gold') - g0;""")
  check(r['s'] == 'done' and r['dg'] == 20 and r['dt'] == 1 and r['dag'] == 0 and r['dg2'] == 20, 'Tobias takes the forged dagger and pays exactly 20 gold and fresh tongs, once', r)
  # the practice iron runs out: Tobias tops it up once; a fencer cannot hand in the starter dagger; under Blacksmithy 10 the lesson is labelled for later
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Fen', template: 'swordsman', town: 'abeerdoom', skills: [['fencing', 50], ['blacksmithy', 50]] })"); pg.wait_for_timeout(900)
  r = run(pg, """const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); P.pack.items.push(Object.assign(SF.newItem('dagger', 1), { starter: true })); S.ACT.gqacc({ q: 'ED1' }); out.tongs = SF.count(P.pack, 'tongs');
    S.Q.guild.ED1.p = [1]; out.readyStarter = S.gqReady('ED1'); S.Q.guild.ED1.p = [];
    SF.removeQty(P.pack, 'ironbar', 3); talkTo('Tobias Ironhand'); const wt = document.querySelector('[data-a=tab][data-t=work]'); if (wt) wt.click(); out.moreBtn = !!document.querySelector('[data-a=gqmore][data-q=ED1]'); S.ACT.gqmore({ q: 'ED1' }); out.bars = SF.count(P.pack, 'ironbar'); SF.removeQty(P.pack, 'ironbar', 2); S.ACT.gqmore({ q: 'ED1' }); out.bars2 = SF.count(P.pack, 'ironbar');""")
  check(r['tongs'] == 1 and not r['readyStarter'] and r['moreBtn'] and r['bars'] == 2 and r['bars2'] == 0, 'a character without tongs is lent a pair; the starter dagger does not count; Tobias tops up the practice iron once, not twice', r)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Low', template: 'swordsman', town: 'abeerdoom', skills: [['swordsmanship', 50], ['tactics', 45], ['blacksmithy', 5]] })"); pg.wait_for_timeout(900)
  r = run(pg, """const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); const wt = document.querySelector('[data-a=tab][data-t=work]'); if (wt) wt.click(); const txt = document.querySelector('#panel').innerText;
    out.label = txt.includes('Come back at Blacksmithy 10') && txt.includes('lesson'); out.btn = !!document.querySelector('[data-a=gqacc][data-q=ED1]'); S.ACT.gqacc({ q: 'ED1' }); out.s = S.gq('ED1').s; out.bars = SF.count(P.pack, 'ironbar');""")
  check(r['label'] and not r['btn'] and r['s'] == 'none' and r['bars'] == 0, 'below Blacksmithy 10 Tobias offers a lesson and labels the dagger for later; nothing is handed over', r)
  # QA Batch 03 Stage 1 (B03-001..006, 008): tutorial integrity
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Integ', template: 'swordsman', town: 'abeerdoom', skills: [['swordsmanship', 50], ['blacksmithy', 50]] })"); pg.wait_for_timeout(1200)
  # B03-001/002: only the practice creatures count; an ordinary rat or skeleton killed with your own blade gives no credit
  r = run(pg, """S.Q.guild = S.Q.guild || {}; S.Q.guild.BW1 = { s: 'active', p: [], at: 0 }; S.Q.guild.CG1 = { s: 'active', p: [], at: 0 };
    const mk = (type, x, y) => S.addEnt({ kind: 'mon', type, x, y, hp: 20, max: 20, state: 'idle', home: { x, y }, sect: 0, ward: 0, purse: 0 });
    const kill = m => { P.sel = m; S.damageMon(m, 999, 'phys', P, { w: SF.weaponOf(P.equip.weapon) }); };
    kill(mk('rat', P.x + 2, P.y)); kill(mk('skeleton', P.x - 2, P.y)); out.ordinary = [S.gq('BW1').p[1] || 0, S.gq('CG1').p[0] || 0];
    const at = S.TUT_SPOT.yard(); tp(at.x, at.y + 2.5); S.TUT_PRACTICE.yard.next = 0; S.TUT_PRACTICE.grave.next = 0; step(2);
    const pr = S.ents.find(e => e.quest === 'yard' && !e.gone); out.hasPractice = !!pr; if (pr) kill(pr); out.practice = S.gq('BW1').p[1] || 0;""")
  check(r['ordinary'] == [0, 0] and r['hasPractice'] and r['practice'] == 1, 'an ordinary rat or skeleton killed with your own blade gives no tutorial credit; a practice rat does (B03-001/002)', r)
  # B03-008: practice creatures leave an empty body, so kills that give no credit cannot farm loot; an ordinary rat still pays gold
  r = run(pg, """const mk = (q) => S.addEnt({ kind: 'mon', type: 'rat', quest: q, x: P.x + 1.5, y: P.y, hp: 14, max: 14, state: 'idle', home: { x: P.x, y: P.y }, sect: 0, ward: 0, purse: 5 });
    const body = m => { P.sel = m; S.damageMon(m, 999, 'phys', P, { w: SF.weaponOf(P.equip.weapon) }); return S.ents.filter(e => e.kind === 'corpse').pop(); };
    const a = body(mk('yard')), b = body(S.addEnt({ kind: 'mon', type: 'rat', x: P.x + 1.5, y: P.y, hp: 14, max: 14, state: 'idle', home: { x: P.x, y: P.y }, sect: 0, ward: 0, purse: 5 }));
    out.practice = a.cont.items.length; out.ordinary = b.cont.items.length;""")
  check(r['practice'] == 0 and r['ordinary'] >= 1, f"a practice rat leaves an empty body; an ordinary rat still leaves loot ({r['practice']} vs {r['ordinary']} items)", r)
  # B03-006: a practice creature never rises on top of you or of another actor
  r = run(pg, """for (const e of S.ents.slice()) if (e.quest === 'yard') S.rmEnt(e); S.Q.guild.BW1 = { s: 'active', p: [0, 0], at: 0 };
    const at = S.TUT_SPOT.yard(); tp(at.x, at.y); const blocker = S.addEnt({ kind: 'mon', type: 'rat', x: at.x + 1, y: at.y, hp: 20, max: 20, state: 'idle', home: { x: at.x, y: at.y }, sect: 0, ward: 0, purse: 0 });
    S.TUT_PRACTICE.yard.next = 0; S.tutTick(); const rs = S.ents.filter(e => e.quest === 'yard' && !e.gone);
    out.n = rs.length; out.minP = Math.min(...rs.map(m => Math.hypot(m.x - P.x, m.y - P.y))); out.minB = Math.min(...rs.map(m => Math.hypot(m.x - blocker.x, m.y - blocker.y)));""")
  check(r['n'] == 2 and r['minP'] >= 1.2 and r['minB'] >= .8, f"practice rats rise clear of the player (nearest {r['minP']:.2f}) and of another creature ({r['minB']:.2f})", r)
  # B03-005: a refused grant puts the pack back exactly, even with several stacks of one id with different metadata
  r = run(pg, """S.Q.guild.ED1 = undefined; delete S.Q.guild.ED1; const c = P.pack; c.items.length = 0; const cp = SF.EQ.capFor(P);
    c.items.push(SF.newItem('ironbar', 1)); c.items.push(Object.assign(SF.newItem('ironbar', 2), { q: 60 }));
    const ki = SF.ITEMS.ironbar.kg, ks = SF.ITEMS.strap.kg, ka = SF.ITEMS.arrow.kg, LEAVE = 3 * ki + 1.5 * ks;   // weight is the only cap: leave room for the 3 bars (they join a stack) but not for the 3 straps
    let free = cp.kg - SF.containerKg(c); const nb = Math.max(0, Math.floor((free - LEAVE) / ki) - 1); c.items.push(Object.assign(SF.newItem('ironbar', nb || 1), { q: 77 })); free = cp.kg - SF.containerKg(c);
    const na = Math.floor((free - LEAVE) / ka); if (na > 0) c.items.push(Object.assign(SF.newItem('arrow', na), { q: 88 })); out.left = +(cp.kg - SF.containerKg(c) - 3 * ki).toFixed(2); out.need = +(3 * ks).toFixed(2);
    const snap = JSON.stringify(c.items); const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); S.ACT.gqacc({ q: 'ED1' });
    out.state = S.gq('ED1').s; out.same = JSON.stringify(c.items) === snap; out.bars = [c.items[0].qty, c.items[1].qty, c.items[1].q];""")
  check(r['state'] == 'none' and r['same'] and r['bars'] == [1, 2, 60], 'a refused practice-materials grant leaves the pack exactly as it was (same stacks, same metadata)', r)
  # B03-003/004: ED1 needs an Abeerdoom anvil and the very dagger you forged; a bought or sold-and-replaced dagger is refused
  r = run(pg, """const c = P.pack; c.items.length = 0; for (const e of S.ents.slice()) if (e.quest) S.rmEnt(e);
    const t = npcNamed('Tobias Ironhand'); tp(t.x, t.y + 1.5); talkTo('Tobias Ironhand'); S.ACT.gqacc({ q: 'ED1' }); out.s = S.gq('ED1').s;
    S.questEvent({ type: 'make', rid: 'dagger', out: 'dagger', mat: 'iron', qty: 1, uid: 999999, stn: 'anvil', town: 'mynoc' }); out.otherTown = S.gq('ED1').p[0] || 0;
    S.questEvent({ type: 'make', rid: 'dagger', out: 'dagger', mat: 'iron', qty: 1, uid: 999998, stn: 'forge', town: 'abeerdoom' }); out.otherStation = S.gq('ED1').p[0] || 0;
    const a = S.TUT_SPOT.anvil(); tp(a.x, a.y); step(15); S.setRng(() => 0); S.startCraft('dagger', 1, 'iron'); step(5); S.setRng(lcg(31));
    out.made = S.gq('ED1').p[0] || 0; const mine = c.items.find(i => i.id === 'dagger'); out.own = (S.gq('ED1').own || []).includes(mine.uid);
    c.items.splice(c.items.indexOf(mine), 1); const swap = Object.assign({}, mine, { uid: SF.newItem('dagger', 1).uid }); c.items.push(swap); out.swapReady = S.gqReady('ED1');
    c.items.splice(c.items.indexOf(swap), 1); c.items.push(mine); out.ownReady = S.gqReady('ED1');
    delete S.gq('ED1').own; c.items.splice(c.items.indexOf(mine), 1); c.items.push(swap); out.legacyReady = S.gqReady('ED1');""")
  check(r['s'] == 'active' and r['otherTown'] == 0 and r['otherStation'] == 0 and r['made'] == 1 and r['own'], 'a dagger forged at another town\'s anvil or at a forge gives no credit; the forged dagger is recorded', r)
  check(r['swapReady'] is False and r['ownReady'] is True and r['legacyReady'] is True, 'Tobias takes only the dagger you forged, not an identical one that replaced it; a save made before this fix keeps the old rule', r)
  # 8c. the cemetery: an iron fence closed but for the gate, the mausoleum and the chapel, rows of graves with open pits (cemetery kit)
  r = run(pg, """const [X0, Y0, X1, Y1] = S.AB_PLAN.grave, x0 = X0 + 4, y0 = Y0 + 4, x1 = X1 - 4, y1 = Y1 - 4; let fence = 0, gaps = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || y === y0 || y === y1) { if (S.tAt(x, y) === S.T.FN) fence++; else gaps.push([x, y]); }
    let gv = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (S.tAt(x, y) === S.T.GV) gv++;
    out.fence = fence; out.gaps = gaps; out.gv = gv; out.cem = S.AB.cem;
    out.bld = ['mausoleum', 'chapel'].filter(k => !S.AB.b[k]);""")
  check(not r['bld'] and r['cem']['graves'] >= 80 and r['gv'] == r['cem']['graves'] and r['cem']['pits'] >= 3 and len(r['gaps']) == 2 and r['fence'] > 200,
        f"the cemetery: an iron fence ({r['fence']} tiles, one gate), the Royal Mausoleum and the Chapel of Rest, {r['cem']['graves']} graves, {r['cem']['pits']} open pits", r)
  # 9. an old save (a character standing in Vespar and one on the Quay) keeps its exact place
  for town, spot in [('vespar', None), ('quay', None)]:
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("t => __CC.quick({ name: 'Old', template: 'swordsman', town: t })", town); pg.wait_for_timeout(900)
    a = pg.evaluate("() => { const S = __SF; S.P.x += .37; S.save(); return [S.P.x, S.P.y]; }")
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
    c = pg.evaluate("() => [__SF.P.x, __SF.P.y, __SF.zoneAt(Math.floor(__SF.P.x), Math.floor(__SF.P.y))]")
    check(abs(a[0] - c[0]) < 1e-6 and abs(a[1] - c[1]) < 1e-6, f"a saved character in {town} reloads at exactly the same spot ({c[2]})", [a, c])
  # 10. save inside the capital, reload, leave again by the West Gate
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  pg.evaluate("() => { const S = __SF; S.P.x = 340.5; S.P.y = 990.5; S.save(); }"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1000)
  r = run(pg, """out.at = posG(); out.zone = S.zoneAt(Math.floor(P.x), Math.floor(P.y)); out.king = !!npcNamed('Lord Scottish'); const w = walk([[372, 990.5], [381.5, 990.5], [388.5, 990.5], [388.5, 1033.5], [416.5, 1040], [416.5, 1112.5], [302.5, 1112.5], [280.5, 1112.5], [244.5, 1107], [236.5, 1101]], { maxT: 150 }); out.walk = w; out.out = S.zoneAt(Math.floor(P.x), Math.floor(P.y));""")
  check(r['zone'] == 'abeerdoom' and r['king'] and r['walk']['ok'] and r['out'] == 'crownlands', 'a save made in the castle courtyard reloads there; the court is still in place; the player leaves by the West Bridge into the Crownlands', r)
  # 12. starter fix pass (QA 2026-12-03): the journal tracks what the HUD and map track; Brann acts only beside him and pays within the pack's caps; the Castle Kitchens hearth cooks
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """const txt = () => document.querySelector('#panel').innerText; S.openPanel('journal'); out.j = txt(); S.closePanel(); out.obj = S.questObjective().t;
    P.cx.abAud = { n: 1 }; S.openPanel('journal'); out.j2 = txt(); S.closePanel(); out.obj2 = S.questObjective(); delete P.cx.abAud;
    const lbl = (x, y) => { tp(x, y); S.refreshHud(); return document.querySelector('#zone').textContent; }; out.square = lbl(414.5, 1051.7); out.outskirts = lbl(297.5, 1131.5); out.prot = S.protAt(297.5, 1131.5);""")
  check(('Tracked: ' + r['obj']) in r['j'] and 'Lord Scottish' in r['obj'] and 'Now: Speak to the Quaywarden' not in r['j'] and 'Abeerdoom’s streets' in r['j'] and 'Everywhere else is full-loot' not in r['j'],
        'a fresh Abeerdoom character: the journal tracks the same court objective as the HUD and describes Abeerdoom’s protection, not the Quay’s', r['j'][:400])
  check(r['obj2'] is None and 'Tracked: nothing' in r['j2'] and 'You have been received at court' in r['j2'], 'after the royal audience the HUD clears and the journal says so, with what to do next', r['j2'][:400])
  check(r['square'] == 'Abeerdoom · protected' and not r['prot'] and r['outskirts'] == 'Abeerdoom outskirts · wilderness', 'past the West Gate the place name says wilderness, not protected (it is full-loot ground)', r)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => __CC.quick({ name: 'Salt', template: 'swordsman', town: 'quay' })"); pg.wait_for_timeout(900)
  r = run(pg, """const qw = S.ents.find(e => e.role === 'quaywarden'), at = d => { tp(qw.x + d, qw.y + d); P.talkTo = qw; }, inv = () => [S.Q.beacon, SF.count(P.pack, 'wick'), SF.count(P.pack, 'bandage'), SF.count(P.pack, 'gold')];
    at(1); S.openPanel('quest'); at(6.6); S.ACT.qaccept(); out.far = inv(); at(1); S.ACT.qaccept(); out.near = inv();
    SF.removeQty(P.pack, 'wick', 1); at(6.6); S.ACT.qwick(); out.wickFar = inv(); S.Q.beacon = 2; S.ACT.qturn(); out.turnFar = inv();
    at(1); const c = SF.EQ.capFor(P); let left = c.kg - SF.containerKg(P.pack); SF.addItem(P.pack, SF.newItem('ironbar', Math.floor(left / SF.ITEMS.ironbar.kg))); left = c.kg - SF.containerKg(P.pack); SF.addItem(P.pack, SF.newItem('gold', Math.round(left / .001)));
    const b0 = SF.count(P.pack, 'bandage'), g0 = SF.count(P.pack, 'gold'); S.ACT.qturn(); out.full = [S.Q.beacon, SF.count(P.pack, 'bandage') - b0, SF.count(P.pack, 'gold') - g0, Object.assign({}, S.Q.owed)];
    SF.removeQty(P.pack, 'gold', 60); const g1 = SF.count(P.pack, 'gold'); S.ACT.qpay(); out.part = [SF.count(P.pack, 'bandage') - b0, SF.count(P.pack, 'gold') - g1, Object.assign({}, S.Q.owed)];
    SF.removeQty(P.pack, 'ironbar', 5); S.ACT.qpay(); out.all = [SF.count(P.pack, 'bandage') - b0, SF.count(P.pack, 'gold') - g1, S.Q.owed || null]; S.save(); out.tot = [SF.count(P.pack, 'bandage'), SF.count(P.pack, 'gold')];""")
  check(r['far'] == [0, 0, 10, 100] and r['near'][:2] == [1, 1] and r['wickFar'][1] == 0 and r['turnFar'][0] == 2 and r['turnFar'][2:] == [10, 100],
        'Brann’s Accept, new wick and Claim do nothing from 9 tiles away; beside him Accept gives the wick', r)
  check(r['full'][:3] == [3, 0, 0] and r['full'][3] == {'bandage': 5, 'gold': 40} and r['part'] == [0, 40, {'bandage': 5, 'gold': 0}] and r['all'] == [5, 40, None],
        'at exactly full pack weight the beacon reward waits with Brann; room for part pays the gold, then room for all pays the bandages', r)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = run(pg, """const qw = S.ents.find(e => e.role === 'quaywarden'); tp(qw.x + 1, qw.y + 1); P.talkTo = qw; S.ACT.qturn(); S.ACT.qpay(); out.tot = [SF.count(P.pack, 'bandage'), SF.count(P.pack, 'gold')]; out.b = S.Q.beacon; out.owed = S.Q.owed || null;""")
  check(r['b'] == 3 and r['owed'] is None, f"after a reload the beacon reward is not paid again (bandages and gold {r['tot']})", r)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => __CC.quick({ name: 'Cook', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """const k = S.AB.b.kitchens, f = S.STATIONS.find(s => s.k === 'fire' && s.town === 'abeerdoom'); out.f = f && [f.x, f.y]; out.inside = f && f.x >= k.x && f.x < k.x + k.w && f.y >= k.y && f.y < k.y + k.h; out.tile = f && S.tAt(f.x, f.y) === S.T.FP;
    tp(k.door.x + .5, k.door.y + 1.5); out.walkIn = walk([[k.door.x + .5, k.door.y - .8], [f.x + .5, f.y + 1.5]]); P.pack.items.push(SF.newItem('fish', 1)); P.sel = null; S.interact(); out.panel = S.PANEL_K; out.st = S.CUI && S.CUI.st;
    S.setRng(() => 0); S.startCraft('cookedfish', 1, null); step(6); S.setRng(lcg(13)); out.fish = SF.count(P.pack, 'fish'); out.grilled = SF.count(P.pack, 'cookedfish');
    out.walkOut = walk([[k.door.x + .5, k.door.y - .8], [k.door.x + .5, k.door.y + 1.5], [k.door.x + .5, k.door.y - .8], [k.x + 2.5, k.y + 3.5]]);""")
  check(r['inside'] and r['tile'] and r['walkIn']['ok'] and r['panel'] == 'craft' and r['st'] == 'fire' and r['fish'] == 0 and r['grilled'] == 1 and r['walkOut']['ok'],
        f"the Castle Kitchens hearth at {r['f']} is a public cooking fire: walked in through the door, Interact opens cooking, one fish grills; the doorway still works both ways", r)
  r = run(pg, """const m = S.AB.b.mortar, f = S.STATIONS.find(s => s.k === 'still' && s.town === 'abeerdoom'); out.f = f && [f.x, f.y]; out.inside = f && f.x > m.x && f.x < m.x + m.w - 1 && f.y > m.y && f.y < m.y + m.h - 1; out.tile = f && S.tAt(f.x, f.y) === S.T.ST;
    tp(m.door.x + .5, m.door.y - 1.5); out.walkIn = walk([[m.door.x + .5, m.door.y + .8], [f.x + .5, f.y + 1.5]]); P.pack.items.push(SF.newItem('blacksalt', 1), SF.newItem('vial', 1)); P.sel = null; S.interact(); out.panel = S.PANEL_K; out.st = S.CUI && S.CUI.st;
    S.setRng(() => 0); S.startCraft('poison_lesser', 1, null); step(6); S.setRng(lcg(13)); out.salt = SF.count(P.pack, 'blacksalt'); out.poison = SF.count(P.pack, 'poison_lesser');""")
  check(r['inside'] and r['tile'] and r['walkIn']['ok'] and r['panel'] == 'craft' and r['st'] == 'still' and r['salt'] == 0 and r['poison'] == 1,
        f"Mortar & Moon has an alchemy still at {r['f']}: walked in through the door, Interact opens the still, a vial of lesser poison is brewed (Abeerdoom had no still before)", r)
  r = pg.evaluate("""() => { const S = __SF, t = k => { S.openCraft(k); const x = document.querySelector('#panel').innerText.split('\\n')[0]; S.closePanel(); return x; }; return { scribe: t('scribe'), map: t('map'), still: t('still'), fire: t('fire'), bench: t('bench') }; }""")
  check(r == {'scribe': 'Inscription', 'map': 'Cartography', 'still': 'Alchemy still', 'fire': 'Cooking fire', 'bench': 'Workbench'}, "every crafting panel has a title (Inscription and Cartography used to read 'undefined')", r)
  # 10b. SF-QA-034: the capital teaches Carpentry, Lumberjacking (the joiner's Lessons tab) and Hiding, Lockpicking, Stealing (the dock fixer)
  pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => __CC.quick({ name: 'Wood', template: 'carpenter', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  r = run(pg, """const j = S.ents.find(e => e.kind === 'npc' && e.role === 'carpenter' && e.town === 'abeerdoom'), f = S.ents.find(e => e.kind === 'npc' && e.role === 'rogue' && e.town === 'abeerdoom');
    out.j = !!j; out.f = f && [f.name, f.x, f.y]; out.fStand = !!f && S.canStand({ kind: 'npc' }, f.x, f.y); out.jt = S.SF.SK.TRAINERS.carpenter; out.ft = S.SF.SK.TRAINERS.rogue;
    out.zone = f && S.zoneAt(Math.floor(f.x), Math.floor(f.y)); P.skills.carpentry.v = 100; P.skills.lumberjacking.v = 100; out.hint = S.trainerHint(true);
     tp(j.x + 1, j.y + 1.5); P.talkTo = j; S.SF.addItem(P.pack, S.SF.newItem('gold', 200)); S.talk(j); out.jp = S.PANEL_K; S.ACT.tab({ t: 'learn' }); out.html = document.body.innerHTML.includes('Lumberjacking') && document.body.innerHTML.includes('Carpentry');
    const g0 = SF.count(P.pack, 'gold'), l0 = P.skills.lumberjacking.v; S.ACT.train({ k: 'lumberjacking' }); out.learned = [P.skills.lumberjacking.v - l0, g0 - SF.count(P.pack, 'gold')];
    tp(f.x + 1, f.y + 1.5); P.talkTo = f; S.talk(f); out.fp = S.PANEL_K; out.fhtml = ['Hiding', 'Lockpicking', 'Stealing'].every(n => document.body.innerHTML.includes(n));
    const h0 = P.skills.hiding.v; S.ACT.train({ k: 'hiding' }); out.hid = P.skills.hiding.v - h0;""")
  check(r['j'] and r['f'] and r['fStand'] and r['zone'] == 'abeerdoom' and r['jt'] == ['carpentry', 'lumberjacking'] and r['ft'][:3] == ['hiding', 'lockpicking', 'stealing'],
        f"Abeerdoom has a joiner who teaches Carpentry and Lumberjacking and a dock fixer ({r['f']}) who teaches Hiding, Lockpicking and Stealing", r)
  check(r['jp'] == 'shop' and r['html'] and r['learned'][0] > 0 and r['learned'][1] == r['learned'][0], f"the joiner's Lessons tab teaches Lumberjacking at a gold per tenth ({r['learned']})", r)
  check(r['fp'] == 'trainer' and r['fhtml'] and r['hid'] > 0, f"the dock fixer's panel lists the three thief skills and teaches Hiding ({r['hid']} tenths)", r)
  check('Edwin' in r['hint'] and ('Carpentry' in r['hint']), f"a new carpenter's trainer line names the joiner ({r['hint']})", r)
  # 10b2. every skill has a teacher in the capital (2026-12-25): Nell Cutter's other lessons, the beggar and the watch's tracker, who keep no shop
  r = run(pg, """const T = S.SF.SK.TRAINERS, here = S.ents.filter(e => e.kind === 'npc' && e.town === 'abeerdoom' && T[e.role] && e.role !== 'guard'), taught = new Set(here.flatMap(e => T[e.role]));
    out.missing = Object.keys(S.SF.SKILL).filter(k => !taught.has(k)); out.who = {};
    for (const [role, k] of [['beggar', 'begging'], ['tracker', 'tracking'], ['tracker', 'detectinghidden'], ['rogue', 'snooping'], ['rogue', 'poisoning'], ['rogue', 'stealth'], ['rogue', 'removetrap']]) {
      const e = here.find(x => x.role === role); if (!e) { out.who[k] = null; continue; }
      S.SF.addItem(P.pack, S.SF.newItem('gold', 100)); tp(e.x + 1, e.y + .5); S.closePanel(); S.talk(e); const g0 = SF.count(P.pack, 'gold'), v0 = P.skills[k].v; S.ACT.trto({ k, t: v0 + 20 }); S.ACT.train({ k });
      out.who[k] = [S.canStand({ kind: 'npc' }, e.x, e.y), S.PANEL_K, P.skills[k].v - v0, g0 - SF.count(P.pack, 'gold')]; }""")
  check(not r['missing'], 'every skill has a teacher in Abeerdoom', r['missing'])
  check(all(r['who'][k] == [True, 'trainer', 20, 20] for k in ['begging', 'tracking', 'detectinghidden', 'snooping', 'poisoning']), 'the beggar, the watch tracker and the dock fixer each sell a lesson of 2.0 for 20 gold', r['who'])
  check(all(r['who'][k] == [True, 'trainer', 0, 0] for k in ['stealth', 'removetrap']), 'Stealth and Remove Trap wait for the skills they need, and take no gold', r['who'])
  # 10c. Stage 4 starter lessons: the bank, a purchase and a sale, a bandage, a paid lesson, each counted once and paid once
  r = run(pg, """P.pack.items.length = 0; S.SF.addItem(P.pack, S.SF.newItem('gold', 300)); const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); talkTo(n); return e; }, gold = () => SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold');
    near('Aldous'); out.bankBlock = document.body.innerHTML.includes('A Safe Place for Gold'); const g0 = SF.count(P.pack, 'gold'); S.ACT.gqacc({ q: 'BK1' }); out.bk1 = [S.gq('BK1').s, SF.count(P.pack, 'gold') - g0];
    S.ACT.depgold(); const b = P.bank.items.find(i => i.id === 'gold'); S.ACT.wd({ u: b.uid }); out.bk1p = S.gq('BK1').p.slice(); S.ACT.gqclaim({ q: 'BK1' }); out.bk1d = [S.gq('BK1').s, gold()];
    near('Hal Brightwater'); S.ACT.gqacc({ q: 'FP1' }); S.ACT.buy({ id: 'bandage', n: 2 }); const it = P.pack.items.find(i => i.id === 'bandage'); out.fp1a = S.gq('FP1').p.slice(); S.ACT.sell({ u: it.uid, all: 1 }); out.fp1b = S.gq('FP1').p.slice(); S.ACT.gqclaim({ q: 'FP1' }); out.fp1d = S.gq('FP1').s;
    near('Brother Cael'); const b0 = SF.count(P.pack, 'bandage'); S.ACT.gqacc({ q: 'BD1' }); out.bd1g = SF.count(P.pack, 'bandage') - b0; S.questEvent({ type: 'bandage', kind: 'cure' }); out.bd1c = S.gq('BD1').p.slice(); S.questEvent({ type: 'bandage', kind: 'heal' }); S.questEvent({ type: 'bandage', kind: 'heal' }); S.ACT.gqclaim({ q: 'BD1' }); out.bd1d = S.gq('BD1').s;
    near('Sister Ilse'); S.ACT.gqacc({ q: 'LS1' }); S.ACT.train({ k: 'healing' }); out.ls1p = S.gq('LS1').p.slice(); S.ACT.gqclaim({ q: 'LS1' }); out.ls1d = S.gq('LS1').s; S.ACT.gqclaim({ q: 'LS1' }); out.again = gold();""")
  check(r['bankBlock'] and r['bk1'] == ['active', 20] and r['bk1p'] == [1, 1] and r['bk1d'][0] == 'done', 'A Safe Place for Gold: the West Bank offers it, twenty gold to start, deposit then withdraw, claimed', r)
  check(r['fp1a'] == [1] and r['fp1b'] == [1, 1] and r['fp1d'] == 'done', 'A Fair Price: one purchase then one sale at Hal counts, then it is claimed', r)
  check(r['bd1g'] == 3 and r['bd1c'] == [] and r['bd1d'] == 'done', 'Binding Wounds: three bandages, a cure does not count, two treatments do', r)
  check(r['ls1p'] == [1] and r['ls1d'] == 'done', 'A Lesson Paid For: a lesson bought from a teacher counts and pays once', r)
  # 10d. Stage 5 starter lessons, batch 2: a spell, a tamed hare, war then peace, a word with Brother Cael
  r = run(pg, """P.pack.items.length = 0; P.war = false; const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); talkTo(n); return e; };
    near('Magister Vell'); P.skills.magery.v = Math.max(P.skills.magery.v, 30); S.ACT.gqacc({ q: 'MG1' }); out.mg1g = SF.count(P.pack, 'garlic'); S.questEvent({ type: 'tame', mon: 'hare' }); out.mg1c = S.gq('MG1').p.slice(); S.questEvent({ type: 'cast', spell: 'magery.04' }); S.ACT.gqclaim({ q: 'MG1' }); out.mg1d = S.gq('MG1').s;
    near('Rolf Tanager'); S.ACT.gqacc({ q: 'TM1' }); S.questEvent({ type: 'tame', mon: 'bear' }); out.tm1c = S.gq('TM1').p.slice(); S.questEvent({ type: 'tame', mon: 'hare' }); S.ACT.gqclaim({ q: 'TM1' }); out.tm1d = S.gq('TM1').s;
    near('Sergeant-at-arms Roderic'); S.ACT.gqacc({ q: 'WM1' }); S.ACT.gqacc({ q: 'LW1' }); S.ACT.war(); out.wm1a = S.gq('WM1').p.slice(); S.ACT.war(); out.wm1b = S.gq('WM1').p.slice(); S.ACT.gqclaim({ q: 'WM1' }); out.wm1d = S.gq('WM1').s;
    out.lw1a = S.gq('LW1').p.slice(); near('Brother Cael'); out.lw1b = S.gq('LW1').p.slice(); near('Sergeant-at-arms Roderic'); S.ACT.gqclaim({ q: 'LW1' }); out.lw1d = S.gq('LW1').s;""")
  check(r['mg1g'] >= 1 and r['mg1c'] == [] and r['mg1d'] == 'done', 'A First Spell: reagents on Accept, only a cast counts', r)
  check(r['tm1c'] == [] and r['tm1d'] == 'done', 'A Gentle Hand: only a tamed hare or rat counts', r)
  check(r['wm1a'] == [1] and r['wm1b'] == [1, 1] and r['wm1d'] == 'done', 'Stand and Stand Down: war then peace counts and pays', r)
  check(r['lw1a'] == [] and r['lw1b'] == [1] and r['lw1d'] == 'done', 'The King\'s Peace: speaking to Brother Cael counts and Hale pays', r)
  # 10e. Stage 6 starter lessons, batch 3: logs, fish, a fire and a camp, a hiding
  r = run(pg, """P.pack.items.length = 0; const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); talkTo(n); return e; };
    near('Edwin Hartwood'); S.ACT.gqacc({ q: 'TJ1' }); out.tj1g = SF.count(P.pack, 'hatchet'); S.questEvent({ type: 'harvest', skill: 'mining', mat: 'iron', qty: 3 }); out.tj1c = S.gq('TJ1').p.slice(); S.questEvent({ type: 'harvest', skill: 'lumberjacking', mat: null, qty: 3 }); S.ACT.gqclaim({ q: 'TJ1' }); out.tj1d = S.gq('TJ1').s;
    near('Dunstan Reel'); S.ACT.gqacc({ q: 'FS1' }); out.fs1g = SF.count(P.pack, 'rod'); S.questEvent({ type: 'harvest', skill: 'fishing', mat: null, qty: 2 }); S.ACT.gqclaim({ q: 'FS1' }); out.fs1d = S.gq('FS1').s;
    near('Wendel Crane'); S.ACT.gqacc({ q: 'CF1' }); out.cf1g = [SF.count(P.pack, 'kindling'), SF.count(P.pack, 'bedroll')]; S.questEvent({ type: 'camp', op: 'lit' }); out.cf1c = S.gq('CF1').p.slice(); S.questEvent({ type: 'camp', op: 'made' }); S.ACT.gqclaim({ q: 'CF1' }); out.cf1d = S.gq('CF1').s;
    near('Nell Cutter'); S.ACT.gqacc({ q: 'HD1' }); S.questEvent({ type: 'hide' }); S.ACT.gqclaim({ q: 'HD1' }); out.hd1d = S.gq('HD1').s;""")
  check(r['tj1g'] == 1 and r['tj1c'] == [] and r['tj1d'] == 'done', 'Timber for the Hearth: a hatchet on Accept, only felled logs count', r)
  check(r['fs1g'] == 1 and r['fs1d'] == 'done', 'A Line in the Water: a rod on Accept, two fish pay', r)
  check(r['cf1g'] == [4, 1] and r['cf1c'] == [1] and r['cf1d'] == 'done', 'A Fire in the Wild: kindling and a bedroll, the fire then the camp', r)
  check(r['hd1d'] == 'done', 'Out of Sight: a hiding that worked pays Nell Cutter', r)
  # 10f. Stage 7 starter lessons, batch 4: a crook, a fish on the fire, a bank note, the stable, a mended piece
  r = run(pg, """P.pack.items.length = 0; const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); talkTo(n); return e; };
    const G = (id, p) => { gqAll()[id] = { s: 'done', p: p || [] }; };
    near('Edwin Hartwood'); G('TJ1'); S.ACT.gqacc({ q: 'CR1' }); out.cr1g = SF.count(P.pack, 'pine'); S.questEvent({ type: 'make', out: 'buckler', mat: null, qty: 1 }); out.cr1c = S.gq('CR1').p.slice(); S.questEvent({ type: 'make', out: 'crook', mat: null, qty: 1 }); S.ACT.gqclaim({ q: 'CR1' }); out.cr1d = S.gq('CR1').s;
    near('Dunstan Reel'); G('FS1'); S.ACT.gqacc({ q: 'CK1' }); out.ck1g = SF.count(P.pack, 'fish'); S.questEvent({ type: 'make', out: 'cookedfish', mat: null, qty: 1 }); S.ACT.gqclaim({ q: 'CK1' }); out.ck1d = S.gq('CK1').s;
    near('Aldous Penwright'); G('BK1'); S.ACT.gqacc({ q: 'NT1' }); S.questEvent({ type: 'trade', op: 'note' }); out.nt1c = S.gq('NT1').p.slice(); S.questEvent({ type: 'trade', op: 'cash' }); S.ACT.gqclaim({ q: 'NT1' }); out.nt1d = S.gq('NT1').s;
    near('Rolf Tanager'); G('TM1'); S.ACT.gqacc({ q: 'ST1' }); S.questEvent({ type: 'stable', op: 'in' }); out.st1c = S.gq('ST1').p.slice(); S.questEvent({ type: 'stable', op: 'out' }); S.ACT.gqclaim({ q: 'ST1' }); out.st1d = S.gq('ST1').s;
    near('Tobias Ironhand'); S.ACT.gqacc({ q: 'RP1' }); out.rp1g = SF.count(P.pack, 'repairkit'); { const d = P.pack.items.find(x => x.id === 'dagger'); out.rp1w = !!d && !!d.starter && d.cond < d.maxc; } S.questEvent({ type: 'repair' }); S.ACT.gqclaim({ q: 'RP1' }); out.rp1d = S.gq('RP1').s;""")
  check(r['cr1g'] == 6 and r['cr1c'] == [] and r['cr1d'] == 'done', 'A Shepherd\'s Crook: logs on Accept, only a crook counts', r)
  check(r['ck1g'] == 2 and r['ck1d'] == 'done', 'Fish on the Fire: two fish on Accept, a cooked fish pays', r)
  check(r['nt1c'] == [1] and r['nt1d'] == 'done', 'A Note for the Road: write then cash a note', r)
  check(r['st1c'] == [1] and r['st1d'] == 'done', 'A Stall for a Friend: board then collect a pet', r)
  check(r['rp1g'] == 3 and r['rp1w'] and r['rp1d'] == 'done', 'Mend What Wears: three kits and a worn practice dagger on Accept, a mended piece pays', r)
  # 10g. Stage 8 starter lessons, batch 5: a gate there and back, a notice, an escort, Help; the online-only work is shown offline, never taken
  r = run(pg, """P.pack.items.length = 0; const near = n => { const e = npcNamed(n); tp(e.x, e.y + 1.5); talkTo(n); return e; };
    const G = (id, p) => { gqAll()[id] = { s: 'done', p: p || [] }; };
    near('Magister Vell Arrant'); S.ACT.gqacc({ q: 'VY1' }); const g = S.ANN.gates; S.annGateTo(g.indexOf(g.reduce((b, x) => Math.hypot(x.x - P.x, x.y - P.y) < Math.hypot(b.x - P.x, b.y - P.y) ? x : b))); out.vy1z = S.gq('VY1').p.slice();
    S.questEvent({ type: 'voyage', kind: 'gate' }); S.questEvent({ type: 'voyage', kind: 'boat' }); near('Magister Vell Arrant'); S.ACT.gqclaim({ q: 'VY1' }); out.vy1d = S.gq('VY1').s;
    near('Aldous Penwright'); G('BK1'); S.ACT.gqacc({ q: 'NB1' }); S.questEvent({ type: 'board', op: 'pin' }); S.ACT.gqclaim({ q: 'NB1' }); out.nb1d = S.gq('NB1').s;
    S.ACT.gqacc({ q: 'ES1' }); S.questEvent({ type: 'escort', op: 'take' }); out.es1c = S.gq('ES1').p.slice(); S.questEvent({ type: 'escort', op: 'done' }); S.ACT.gqclaim({ q: 'ES1' }); out.es1d = S.gq('ES1').s;
    S.ACT.gqacc({ q: 'GD1' }); out.gd1 = S.gq('GD1').s;
    near('Wendel Crane'); S.ACT.gqacc({ q: 'HL1' }); S.openPanel('help'); S.closePanel(); near('Wendel Crane'); S.ACT.gqclaim({ q: 'HL1' }); out.hl1d = S.gq('HL1').s;
    near('Edwin Hartwood'); S.ACT.gqacc({ q: 'HS1' }); out.hs1 = S.gq('HS1').s; out.hs1rod = SF.count(P.pack, 'survey_rod');""")
  check(r['vy1z'] == [1] and r['vy1d'] == 'done', 'Roads of Light and Water: a trip only by gate or boat, twice', r)
  check(r['nb1d'] == 'done', 'Word on the Board: a pinned notice pays', r)
  check(r['es1c'] == [1] and r['es1d'] == 'done', 'Safe Passage: a traveller taken on, then brought safely', r)
  check(r['hl1d'] == 'done', 'Where to Turn: the How to play page counts offline', r)
  check(r['gd1'] == 'none' and r['hs1'] == 'none' and r['hs1rod'] == 0, 'guilds and house land are online-only work: never taken offline', r)
  # 10h. Stage 9 road quests, batch 6: mid-level work in Mynoc, Vespar, Brackenwold, Moonglen and Abeerdoom's outer fields
  r = run(pg, """P.pack.items.length = 0; for (const k of ['mining', 'tactics', 'cooking', 'animaltaming', 'tailoring', 'bowcraft', 'magery']) P.skills[k].v = Math.max(P.skills[k].v, 600);
    const near = n => { const e = npcNamed(n); if (!e) { out.missing = (out.missing || []).concat(n); return null; } tp(e.x, e.y + 1.5); P.talkTo = e; return e; };   // by hand: a door beside an innkeeper would take the press of E
    const Q = S.questEvent, give = (id, n) => S.SF.addItem(P.pack, S.SF.newItem(id, n)), done = id => S.gq(id).s, G = (id, p) => { gqAll()[id] = { s: 'done', p: p || [] }; };
    const kill = mon => Q({ type: 'kill', mon, practice: null, wskill: 'swordsmanship', ranged: false });
    out.t = {};
    near('Brega'); S.ACT.gqacc({ q: 'MY1' }); Q({ type: 'harvest', skill: 'mining', mat: 'iron', qty: 6 }); Q({ type: 'smelt', out: 'ironbar', mat: 'iron', qty: 3 }); S.ACT.gqclaim({ q: 'MY1' }); out.t.my1a = done('MY1'); give('ironbar', 3); S.ACT.gqclaim({ q: 'MY1' }); out.t.my1 = done('MY1');
    near('Tollin'); S.ACT.gqacc({ q: 'MY2' }); kill('rat'); out.t.my2n = (S.gq('MY2').p || []).slice(); kill('ratman'); kill('ratman'); kill('ratman'); S.ACT.gqclaim({ q: 'MY2' }); out.t.my2 = done('MY2');
    near('Bess Kettleby'); S.ACT.gqacc({ q: 'MY3' }); Q({ type: 'make', out: 'cookedmeat', mat: null, qty: 4 }); give('cookedmeat', 4); S.ACT.gqclaim({ q: 'MY3' }); out.t.my3 = done('MY3');
    near('Wat'); S.ACT.gqacc({ q: 'TM2' }); Q({ type: 'tame', mon: 'hare' }); out.t.tm2n = (S.gq('TM2').p || []).slice(); Q({ type: 'tame', mon: 'horse' }); S.ACT.gqclaim({ q: 'TM2' }); out.t.tm2 = done('TM2');
    near('Bree Holloway'); S.ACT.gqacc({ q: 'RD1' }); Q({ type: 'ride', op: 'up' }); Q({ type: 'stable', op: 'in' }); S.ACT.gqclaim({ q: 'RD1' }); out.t.rd1 = done('RD1');
    { const G = S.gqAll(), old = G.RD1, m0 = P.mount; delete G.RD1; P.mount = { type: 'horse', id: 'x' }; S.ACT.gqacc({ q: 'RD1' }); out.t.rd1m = (S.gq('RD1').p || [])[0]; P.mount = m0; G.RD1 = old; }   // the horse you came on counts
    near('Adda'); S.ACT.gqacc({ q: 'VS1' }); Q({ type: 'voyage', kind: 'boat', to: 'Moonglen' }); Q({ type: 'talk', npc: 'Sela, college bank' }); S.ACT.gqclaim({ q: 'VS1' }); out.t.vs1 = done('VS1');
    near('Merrin'); S.ACT.gqacc({ q: 'VS2' }); Q({ type: 'make', out: 'bandage', mat: null, qty: 10 }); give('bandage', 5); S.ACT.gqclaim({ q: 'VS2' }); out.t.vs2 = done('VS2');
    near('Brother Lune'); S.ACT.gqacc({ q: 'VS3' }); for (let i = 0; i < 4; i++) kill('skeleton'); S.ACT.gqclaim({ q: 'VS3' }); out.t.vs3 = done('VS3');
    near('Ash'); S.ACT.gqacc({ q: 'BR1' }); Q({ type: 'make', out: 'arrow', mat: null, qty: 20 }); give('arrow', 15); S.ACT.gqclaim({ q: 'BR1' }); out.t.br1 = done('BR1');
    near('Magister Orrin'); S.ACT.gqacc({ q: 'ML1' }); for (let i = 0; i < 3; i++) Q({ type: 'cast', spell: 'magery.1' }); Q({ type: 'talk', npc: 'Astronomer Iska' }); S.ACT.gqclaim({ q: 'ML1' }); out.t.ml1 = done('ML1');
    near('Sergeant-at-arms Roderic Hale'); S.ACT.gqacc({ q: 'FT1' }); out.t.ft1a = S.gq('FT1').s; kill('bandit'); out.t.ft1n = (S.gq('FT1').p || []).slice(); for (let i = 0; i < 3; i++) kill('footpad'); S.ACT.gqclaim({ q: 'FT1' }); out.t.ft1 = done('FT1');""")
  check(not r.get('missing'), 'the road quests\' givers all stand in their towns', r.get('missing'))
  t = r['t']
  check(t['my1a'] == 'active' and t['my1'] == 'done', 'Ore for the Forge: the bars must be handed over', t)
  check(t['my2n'] in ([], [0]) and t['my2'] == 'done', 'Ratmen in the Old Workings: a rat is not a ratman', t)
  check(t['my3'] == 'done' and t['tm2n'] in ([], [0]) and t['tm2'] == 'done', 'Supper for the Shift and A Horse of Your Own: cooked meat, a horse (not a hare)', t)
  check(all(t[k] == 'done' for k in ('rd1', 'vs1', 'vs2', 'vs3', 'br1', 'ml1')), 'Saddle Up, Word for Moonglen, Cloth for the Wounded, The Drowned Dead, Arrows for the Wardens, The Lamps of Moonglen', t)
  check(t.get('rd1m') == 1, 'Saddle Up: the horse you came on counts as ridden', t.get('rd1m'))
  check(t['ft1a'] == 'active' and t['ft1n'] in ([], [0]) and t['ft1'] == 'done', 'Footpads in the Outer Fields: open without the sword drills; only footpads count', t)
  # 10i. Road quests, batch 7: Brackenwold, Moonglen, Vespar, the six dungeons. Taken and paid at the giver by the page's own panel
  # actions; kills are real blows (damageMon) and talks the game's own talk(); the other steps are fed as their events (the real
  # server drives every one of them in tests/server/road-quests.test.ts)
  r = run(pg, """P.pack.items.length = 0; for (const k of ['tactics', 'alchemy', 'fishing', 'cartography', 'tracking']) P.skills[k].v = Math.max(P.skills[k].v, 1000);
    const near = n => { const e = npcNamed(n); if (!e) { out.missing = (out.missing || []).concat(n); return null; } tp(e.x, e.y + 1.5); for (let i = 0; i < 40; i++) S.update(.05); tp(e.x, e.y + 1.5); P.talkTo = e; return e; };   // the ticks wake a townsperson who was out of view
    const Q = S.questEvent, give = (id, n) => { for (let i = 0; i < (S.SF.ITEMS[id].stack ? 1 : n); i++) S.SF.addItem(P.pack, S.SF.newItem(id, S.SF.ITEMS[id].stack ? n : 1)); };
    const kill = mon => { const m = S.addEnt({ kind: 'mon', type: mon, x: P.x + 1, y: P.y, hp: 1, max: 1, state: 'idle', home: { x: P.x + 1, y: P.y }, sect: 0, ward: 0, purse: 0 }); S.damageMon(m, 999, 'phys', P, { w: { skill: 'swordsmanship' } }); };
    const talk = n => { const e = near(n); if (e) { S.talk(e); S.closePanel(); } };
    out.t = {};
    const quest = (q, giver, steps, pay) => { near(giver); S.ACT.gqacc({ q }); const took = S.gq(q).s; steps(); near(giver); const g0 = S.SF.count(P.pack, 'gold'); S.ACT.gqclaim({ q }); out.t[q] = [took, S.gq(q).s, S.SF.count(P.pack, 'gold') - g0 === pay]; };
    quest('BN1', 'Maeve', () => { Q({ type: 'voyage', kind: 'ferry' }); talk('Dorn'); give('sinew', 4); }, 40);
    quest('BN2', 'Ranger-captain Hale', () => { kill('grey_wolf'); kill('timber_wolf'); kill('dire_wolf'); }, 40);
    quest('BN3', 'Old Rowan', () => { talk('Sister Moira'); Q({ type: 'make', out: 'draught_lesser', mat: null, qty: 2 }); give('draught_lesser', 2); }, 35);
    quest('BN4', 'Dorn', () => { talk('Old Cray'); talk('Wat'); }, 30);
    for (let i = 0; i < 2000 && !(S.hourOfDay() >= 20); i++) S.skipGT(10);   // Astronomer Iska keeps the stars' hours and sleeps the mornings
    quest('MO1', 'Astronomer Iska', () => { Q({ type: 'make', out: 'map_local', mat: null, qty: 1 }); Q({ type: 'camp', op: 'made' }); talk('Archivist Venn'); }, 35);
    quest('MO2', 'Nettle', () => { kill('harpy'); kill('stone_harpy'); Q({ type: 'hide' }); give('marshroot', 4); }, 40);
    quest('MO3', 'Pell, innkeeper', () => { Q({ type: 'harvest', skill: 'fishing', mat: null, qty: 4 }); give('cookedfish', 4); }, 35);
    quest('VS4', 'Adda', () => { Q({ type: 'board', op: 'pin' }); Q({ type: 'escort', op: 'take' }); Q({ type: 'escort', op: 'done' }); }, 35);
    quest('DB1', 'Salt Hanna', () => { kill('captain'); }, 40);
    quest('DL1', 'Archivist Venn', () => { kill('mummy'); kill('mummy'); kill('mummy'); talk('Astronomer Iska'); }, 40);
    quest('DH1', 'Sister Ewe', () => { kill('earth_elemental'); kill('earth_elemental'); talk('Tollin'); }, 45);
    quest('DG1', 'Quill', () => { kill('giant_serpent'); kill('giant_serpent'); Q({ type: 'trade', op: 'deposit', gold: 10 }); }, 45);
    quest('DS1', 'Sister Ilse', () => { kill('grave_knight'); kill('pale_wraith'); talk('Brother Cael'); }, 45);
    quest('DW1', 'Sister Moira', () => { kill('tithe_acolyte'); kill('tithe_acolyte'); kill('tithe_acolyte'); for (let i = 0; i < 3; i++) Q({ type: 'bandage', kind: 'heal' }); }, 45);
    out.tithe = !!S.MON.tithe_acolyte;""")
  check(not r.get('missing'), 'batch 7: every giver and named person stands where the quests say', r.get('missing'))
  bad = {q: v for q, v in r['t'].items() if v != ['active', 'done', True]}
  check(len(r['t']) == 14 and not bad and r['tithe'], 'batch 7: all 14 road quests are taken, finished and paid (Brackenwold, Moonglen, Vespar, the six dungeons)', bad or r)
  # 10j. The Winter Ledger: six chapters in order through five towns and six dungeons, taken and paid at each giver by the panel's
  # own actions; then the choice of three, where the ending taken shuts the other two (their Accept is gone and gqacc refuses)
  r = run(pg, """P.pack.items.length = 0;
    const near = n => { const e = npcNamed(n); if (!e) { out.missing = (out.missing || []).concat(n); return null; } tp(e.x, e.y + 1.5); for (let i = 0; i < 40; i++) S.update(.05); tp(e.x, e.y + 1.5); P.talkTo = e; return e; };
    const Q = S.questEvent, kill = mon => { const m = S.addEnt({ kind: 'mon', type: mon, x: P.x + 1, y: P.y, hp: 1, max: 1, state: 'idle', home: { x: P.x + 1, y: P.y }, sect: 0, ward: 0, purse: 0 }); S.damageMon(m, 999, 'phys', P, { w: { skill: 'swordsmanship' } }); };
    const talk = n => { const e = near(n); if (e) { S.talk(e); S.closePanel(); } };
    out.t = {}; out.early = (near('Archivist Venn'), S.ACT.gqacc({ q: 'WL2' }), S.gq('WL2').s);
    const quest = (q, giver, steps, pay) => { near(giver); S.ACT.gqacc({ q }); const took = S.gq(q).s; steps(); near(giver); const g0 = S.SF.count(P.pack, 'gold'); S.ACT.gqclaim({ q }); out.t[q] = [took, S.gq(q).s, S.SF.count(P.pack, 'gold') - g0 === pay]; };
    quest('WL1', 'Sister Ilse', () => { talk('Aldous Penwright'); kill('sentinel'); kill('captain'); }, 40);
    quest('WL2', 'Archivist Venn', () => { kill('mummy'); kill('mummy'); kill('mummy'); for (let i = 0; i < 2000 && !(S.hourOfDay() >= 20); i++) S.skipGT(10); talk('Astronomer Iska'); }, 40);
    quest('WL3', 'Tollin', () => { kill('hollow_mother'); talk('Bess Kettleby'); }, 45);
    quest('WL4', 'Quill', () => { kill('giant_serpent'); kill('giant_serpent'); kill('giant_serpent'); talk('Old Cray'); }, 45);
    quest('WL5', 'Old Rowan', () => { kill('grave_knight'); kill('grave_knight'); talk('Maeve'); }, 50);
    const html = n => { S.closePanel(); for (let i = 0; i < 60 && !S.PANEL_K; i++) S.talk(near(n));   /* a keeper still walking to their post after the clock was moved opens no counter yet: keep them company until they do */ const w = document.querySelector('[data-a=tab][data-t=work]'); if (w) w.click(); const h = document.querySelector('#panel').innerHTML; S.closePanel(); return h; };
    out.open = ['Aldous Penwright', 'Tollin', 'Sister Ilse'].map(n => /Accept: The Winter Ledger/.test(html(n)));
    for (let i = 0; i < 2000 && !(S.hourOfDay() >= 10 && S.hourOfDay() < 16); i++) S.skipGT(10);   // the court sits by day
    quest('WL6K', 'Aldous Penwright', () => { talk('Chamberlain Aldric Vane'); kill('tithe_high_priest'); kill('tithe_acolyte'); }, 60);
    out.shut = ['Tollin', 'Sister Ilse'].map(n => { const h = html(n); return /gave your word elsewhere/.test(h) && !/Accept: The Winter Ledger/.test(h); });
    near('Tollin'); S.ACT.gqacc({ q: 'WL6T' }); near('Sister Ilse'); S.ACT.gqacc({ q: 'WL6C' }); out.other = [S.gq('WL6T').s, S.gq('WL6C').s];
    out.mons = ['sentinel', 'captain', 'bellkeeper', 'mummy', 'false_king', 'earth_elemental', 'hollow_mother', 'giant_serpent', 'gilded_wyrm', 'pale_wraith', 'grave_knight', 'sorrow_lich', 'tithe_acolyte', 'tithe_flayer', 'tithe_priest', 'tithe_high_priest', 'archdaemon'].filter(k => !S.MON[k]);""")
  check(not r.get('missing') and not r['mons'], 'The Winter Ledger: every giver, every named person and every creature it counts is in the world', [r.get('missing'), r['mons']])
  bad = {q: v for q, v in r['t'].items() if v != ['active', 'done', True]}
  check(r['early'] == 'none' and len(r['t']) == 6 and not bad, 'The Winter Ledger: a chapter waits for the one before; all six are taken, finished and paid', [r['early'], bad or r['t']])
  check(r['open'] == [True, True, True] and r['shut'] == [True, True] and r['other'] == ['none', 'none'], 'The Winter Ledger: three endings are offered; the one taken shuts the other two for good', [r['open'], r['shut'], r['other']])
  # 11. drawing cost: Exchange Square against Mynoc's Charter Square (same viewport)
  r = pg.evaluate("""() => { const S = __SF, t = (x, y) => { S.P.x = x; S.P.y = y; S.update(.05); for (let i = 0; i < 5; i++) S.render(); /* best of five bursts: a shared CI runner stalls now and then, and the fastest burst is the real draw cost */ let best = 1e9; for (let k = 0; k < 5; k++) { const t0 = performance.now(); for (let i = 0; i < 20; i++) S.render(); best = Math.min(best, (performance.now() - t0) / 20); } return best; };
    const [mx, my] = S.annWarp(546.5, 306.5); return { square: t(414.5, 1047.5), castle: t(340.5, 990.5), docks: t(400.5, 1116.5), mynoc: t(mx, my) }; }""")
  check(max(r['square'], r['castle'], r['docks']) < max(2.0 * r['mynoc'], 10), f"drawing Abeerdoom costs about what Mynoc does (square {r['square']:.2f} ms, castle {r['castle']:.2f} ms, docks {r['docks']:.2f} ms, Mynoc {r['mynoc']:.2f} ms per frame)", r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASSED' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
