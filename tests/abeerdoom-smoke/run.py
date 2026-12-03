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
  # 2. the world grew west without moving anything old: the towns, Skara Bryn, the Quay and the frontier keep their places
  r = run(pg, """out.towns = Object.fromEntries(S.ANN.towns.map(t => [t.id, [t.x, t.y]])); out.skara = S.zoneAt(818, 864); out.quay = S.zoneAt(92, 300); out.land = 0; out.newland = 0;
    for (let y = 630; y < 1320; y += 4) for (let x = 30; x < 960; x += 4) { if (S.AB.mask[y * S.GW + x] && S.tAt(x, y) !== S.T.WA) out.newland++; }
    out.crown = S.zoneAt(150, 900); out.sea = S.zoneAt(300, 600); out.grave = S.zoneAt(320, 840); out.protGrave = S.protAt(320, 840); out.protSquare = S.protAt(414, 1048);""")
  check(r['towns']['mynoc'] == [1388, 398] and r['towns']['vespar'] == [1870, 786] and r['towns']['skara'] == [828, 860] and r['towns']['moonglen'] == [2348, 813], 'the old towns keep their exact positions', r['towns'])
  check(r['skara'] == 'skara' and r['quay'] == 'quay' and r['crown'] == 'crownlands' and r['newland'] * 16 > 250000, f"Skara Bryn and the Quay are unchanged; the Crownlands add about {r['newland'] * 16} tiles of new land west of the old mainland", r)
  check(r['grave'] == 'abgrave' and not r['protGrave'] and r['protSquare'], 'the cemetery is its own unguarded zone; Exchange Square is protected', r)
  # 3. every building interior, door and anchor can be reached on foot from the East Gate (and the West Gate, and the throne)
  r = run(pg, """const M = S.AB_PLAN, B = S.AB.b, A = S.AB.anchors, npc = { kind: 'npc' }, st = (x, y) => S.canStand(npc, x, y) && S.canStand(P, x, y);
    const G0 = [M.box[0] - 6, M.box[1] - 6], NW = (M.box[2] - M.box[0] + 12) * 2, NH = (M.box[3] - M.box[1] + 12) * 2, seen = new Uint8Array(NW * NH);
    const cx = i => G0[0] + i / 2 + .5, cy = j => G0[1] + j / 2 + .25, q = [], start = [Math.round((A.gate_east.x - .5 - G0[0]) * 2), Math.round((A.gate_east.y - .25 - G0[1]) * 2)];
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
  for zid in ('castle_court', 'crown_green', 'greymantle_yard', 'east_market', 'royal_quay', 'east_quay') + STAGE4:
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
    out.homes = []; for (const h of S.AB.homes) { const b = h.B, d = b.door, s = d.side === 'S' ? 1 : -1, fy = (s > 0 ? b.y + b.h : b.y) + s * 1.2;
      const frontN = P2.filter(p => Math.abs(p.x - (d.x + .5)) < 3.3 && Math.abs(p.y - fy) < 1.4).length, rearN = P2.filter(p => p.x > b.x - 2 && p.x < b.x + b.w + 2 && (s > 0 ? p.y < b.y : p.y > b.y + b.h) && Math.abs(p.y - (s > 0 ? b.y : b.y + b.h)) < 4.2).length;
      if (S.TD.zones.some(z => z.id !== 'exchange_square' && /^(lute|guild|crown_office|crown_road|east_)/.test(z.id) && b.cx >= z.rect[0] && b.cx <= z.rect[2] && b.cy >= z.rect[1] && b.cy <= z.rect[3]) && (frontN < 2 || rearN < 1)) out.homes.push([h.id, frontN, rearN]); }
    out.doorBlocked = []; for (const [k, b] of Object.entries(B)) { const d = b.door, s = d.side === 'S' ? 1 : -1; const blocked = P2.filter(p => /^td_(statue|stall|fountain|well|obelisk|bench|tree_|crates|barrels|firewood|hay|handcart|brazier|planter|flowerbed|sacks|weapon|polearm|veg|beehive|chicken|washing|shrub|dress|armor|shield|hide|trough|herb|bow|stocks|notice|torch|banner|lantern|signpost|instruments)/.test(p.id) && Math.abs(p.x - (d.x + .5)) < 1.3 && Math.abs(p.y - (d.y + s * 1.6)) < 1.6); if (blocked.length) out.doorBlocked.push([k, blocked.map(p => p.id)]); }""")
  check(rr['lyreBenches'] and all(d < 9 for d in rr['lyreBenches']), f"every bench in the Lyre Garden faces the bandstand ({len(rr['lyreBenches'])} benches, all within 9 tiles)", rr['lyreBenches'])
  check(len(rr['gazeboBenches']) >= 4 and all(d < 9 for d in rr['gazeboBenches']), f"Gazebo Garden has quiet seating around the gazebo ({len(rr['gazeboBenches'])} stone benches, all within 9 tiles)", rr['gazeboBenches'])
  check(not rr['conservatory'], 'the conservatory approach to Lyre Garden holds no prop', rr['conservatory'])
  check(not rr['gateBand'] and rr['gateKit']['sign'] >= 3 and rr['gateKit']['bench'] >= 2 and rr['gateKit']['trough'] >= 1 and rr['gateKit']['tree'] >= 3, 'the East Gate plaza road band is open; way-signs, a rest bay with benches, a trough and shade trees stand around it', [rr['gateBand'], rr['gateKit']])
  check(not rr['homes'], 'every home in the Stage 4 districts has its front props and a rear composition', rr['homes'][:6])
  check(not rr['doorBlocked'], 'no building door has a prop on its approach', rr['doorBlocked'][:6])
  g = r.get('crown_green', {})
  check(g.get('knights') == 2 and g.get('lions') == 2 and g.get('banners', 0) >= 4 and g.get('obelisk') == 1 and g.get('monument') == 1, f"Crown Green has its knights ({g.get('knights')}), lions ({g.get('lions')}), banners ({g.get('banners')}), obelisk ({g.get('obelisk')}) and the King's Lantern", g)
  # 5c. decoration outside Abeerdoom is unchanged: count and hash of the placed kit props per town (pinned at v0.108; a PR that
  # means to redecorate a town updates its line here)
  r = run(pg, """const towns = {}; for (const a of S.PIECES.values()) for (const p of a) if (/^td_/.test(p.id || '')) { const z = S.zoneAt(Math.floor(p.x), Math.floor(p.y)) || '?'; (towns[z] = towns[z] || []).push(p.id + '@' + p.x.toFixed(2) + ',' + p.y.toFixed(2)); }
    const h = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };
    out.towns = {}; for (const [z, l] of Object.entries(towns)) out.towns[z] = [l.length, h(l.sort().join('|'))];""")
  PIN = {'moonglen': [762, '4e3f567d'], 'mynoc': [239, '8ac26f0f'], 'quay': [214, 'c7be3cc9'], 'skara': [121, 'f44782f1'], 'vespar': [696, '7c890820'], 'abgrave': [76, 'ee3fefb7'], 'mine': [1, '9bc18207']}
  moved = {k: [r['towns'].get(k), v] for k, v in PIN.items() if r['towns'].get(k) != v}
  check(not moved, 'decoration in every other town is unchanged (count and hash of placed props)', moved)
  # 6. the two banks share one ledger: deposit a marked item at West Bank, save, reload, withdraw it at East Bank, exactly one copy
  r = run(pg, """const ring = S.SF.newItem('ring', 1, { name: 'Tess’s marked ring', mark: 'abeerdoom-test' }); P.pack.items.push(ring);
    const wb = npcNamed('Aldous'); tp(wb.x, wb.y + 1.4); talkTo('Aldous'); out.panel1 = S.PANEL_K; S.ACT.dep({ u: ring.uid }); S.closePanel(); S.save();
    out.inBank = P.bank.items.filter(i => i.mark === 'abeerdoom-test').length; out.inPack = P.pack.items.filter(i => i.mark === 'abeerdoom-test').length;""")
  check(r['panel1'] == 'bank' and r['inBank'] == 1 and r['inPack'] == 0, 'the West Bank banker opens the bank and takes the marked ring', r)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
  r = run(pg, """const eb = npcNamed('Ambrose'); tp(eb.x, eb.y + 1.4); talkTo('Ambrose'); out.panel = S.PANEL_K; const it = P.bank.items.find(i => i.mark === 'abeerdoom-test'); if (it) S.ACT.wd({ u: it.uid }); S.closePanel();
    out.inBank = P.bank.items.filter(i => i.mark === 'abeerdoom-test').length; out.inPack = P.pack.items.filter(i => i.mark === 'abeerdoom-test').length; out.where = S.zoneAt(Math.floor(P.x), Math.floor(P.y));""")
  check(r['panel'] == 'bank' and r['inBank'] == 0 and r['inPack'] == 1, 'after a reload, East Bank pays out the same ring: exactly one copy, now in the pack', r)
  # 7. the court: Lord Scottish on his throne in the Great Hall, an audience by day, closed at night; the chamberlain and herald know the hours
  r = run(pg, """const k = npcNamed('Lord Scottish'); out.king = k && { x: k.x, y: k.y, inside: (S.insideBuild(k.x, k.y) || {}).id, role: k.role }; const said = [];
    const orig = k && k.say; S.setHour && 0; out.open = S.abCourtOpen(); tp(S.AB.anchors.audience.x, S.AB.anchors.audience.y); P.sel = k; S.interact(); step(8); out.aud = (P.cx.abAud || {}).n || 0; out.objAfter = S.questObjective();
    out.offPost = S.ents.filter(e => e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom' && e.home && Math.hypot(e.x - e.home.x, e.y - e.home.y) > 3).map(e => [e.name, e.x, e.y]);
    out.chamberlain = !!npcNamed('Chamberlain'); out.herald = !!npcNamed('Herald'); out.guards = S.ents.filter(e => e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom').length;
    out.services = ['banker', 'healer', 'smith', 'provisioner', 'innkeeper', 'mage', 'reagents', 'tailor', 'fishmonger', 'stable', 'jeweller', 'carpenter', 'tanner', 'armourer', 'fletcher', 'weaponsmith', 'miner'].filter(r => !S.ents.some(e => e.kind === 'npc' && e.role === r && e.town === 'abeerdoom'));""")
  check(r['king'] and r['king']['inside'] == 'ab_hall' and r['king']['role'] == 'king', 'Lord Scottish stands at his throne inside the Great Hall', r['king'])
  check((not r['open']) or r['aud'] >= 1, f"speaking to Lord Scottish during court hours opens an audience (court open: {r['open']}, audiences: {r['aud']})", r)
  check(r['objAfter'] is None, 'after the audience the capital sets no further errand (no arrow to the far Saltmarsh Quay)', r['objAfter'])
  check(not r['offPost'], 'every Abeerdoom guard stays at the post the plan gives it', r['offPost'])
  check(r['chamberlain'] and r['herald'] and r['guards'] >= 15 and not r['services'], f"the chamberlain, the herald, {r['guards']} guards and every service keeper are in place", r)
  # 8. stations and signs
  r = run(pg, """out.st = S.STATIONS.filter(s => s.town === 'abeerdoom').map(s => s.k).sort(); out.signs = S.ANN.signs.filter(s => S.zoneAt(Math.floor(s.x), Math.floor(s.y)) === 'abeerdoom').length; out.gate = !!S.ANN.gates.find(g => g.id === 'abeerdoom'); out.boat = !!S.ANN.routes.find(r => r.id === 'royal');""")
  check(r['st'] == ['anvil', 'anvil', 'bench', 'bench', 'forge', 'forge'] and r['signs'] >= 5 and r['gate'] and r['boat'], f"the Kingsforge, the mine forge, the joinery benches, {r['signs']} signposts, the Abeerdoom moongate and the royal packet are in place", r)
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
  # 11. drawing cost: Exchange Square against Mynoc's Charter Square (same viewport)
  r = pg.evaluate("""() => { const S = __SF, t = (x, y) => { S.P.x = x; S.P.y = y; S.update(.05); for (let i = 0; i < 5; i++) S.render(); /* best of five bursts: a shared CI runner stalls now and then, and the fastest burst is the real draw cost */ let best = 1e9; for (let k = 0; k < 5; k++) { const t0 = performance.now(); for (let i = 0; i < 20; i++) S.render(); best = Math.min(best, (performance.now() - t0) / 20); } return best; };
    const [mx, my] = S.annWarp(546.5, 306.5); return { square: t(414.5, 1047.5), castle: t(340.5, 990.5), docks: t(400.5, 1116.5), mynoc: t(mx, my) }; }""")
  check(max(r['square'], r['castle'], r['docks']) < max(2.0 * r['mynoc'], 10), f"drawing Abeerdoom costs about what Mynoc does (square {r['square']:.2f} ms, castle {r['castle']:.2f} ms, docks {r['docks']:.2f} ms, Mynoc {r['mynoc']:.2f} ms per frame)", r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASSED' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
