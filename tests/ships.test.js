// usage: node tests/ships.test.js — player ships' pure rules (shared/ships.js, docs/design/SHIPS.md, UOR-6 step 1): kinds and deeds,
// geometry (local ⇄ world, the deck, planks, hatch, tillerman), the sea (deep water only, pockets kept clear, other ships),
// placement beside land, sailing one step, "one" orders, turning and carrying people aboard, the spoken orders and the tillerman's
// answers, wear and sinking, and the saved shape. Run in CI's rules suites.
const S = require('../shared/ships.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

/* a test sea: 80 × 60 of deep water, land in the west (x < 10) and a sealed pocket far east */
const W = 80, H = 60, land = (x, y) => x < 10 || (x >= 40 && x < 42 && y >= 20 && y < 24);
const sea = { W, H, water: (x, y) => !land(x, y), pockets: [[70, 0, 80, 10]] };
const stand = (x, y) => x >= 0 && x < 10 && y >= 0 && y < H;   // the shore

/* ---- kinds and deeds ---- */
eq(Object.keys(S.KINDS), ['sloop', 'caravel'], 'small and medium ships first (owner, 2026-12-11)');
eq(Object.values(S.KINDS).every(k => k.L % 2 === 1 && k.B % 2 === 1 && k.hold.slots > 0 && k.price > 0), true, 'odd hull sizes (the centre line is a tile middle), a hold and a price');
eq([S.deedId('sloop'), S.kindOfDeed('shipdeed_caravel'), S.kindOfDeed('shipdeed_toString'), S.kindOfDeed('deed_sloop')], ['shipdeed_sloop', 'caravel', null, null], 'deeds name their kind; inherited and house names are no kind');
eq(S.ITEMS().map(i => [i.id, i.price]), [['shipdeed_sloop', 7500], ['shipdeed_caravel', 9500]], 'the deed items and their prices');
eq(/Britannia|Trammel|Felucca|Vesper|Minoc|Skara Brae|Moonglow|dragon ship/i.test(JSON.stringify(S.KINDS) + JSON.stringify(S.LINES)), false, 'only the game\'s own names in the text');

/* ---- geometry ---- */
const s0 = { kind: 'sloop', x: 20.5, y: 30.5, f: 1 };   // facing east
eq(S.rect('sloop', 20.5, 30.5, 1), [17, 29, 24, 32], 'facing east the hull runs 7 along x, 3 along y');
eq(S.rect('sloop', 20.5, 30.5, 0), [19, 27, 22, 34], 'facing north it runs along y');
eq(S.star(0), [1, 0], 'facing north, starboard is east'); eq(S.star(1), [0, 1], 'facing east, starboard is south');
{ let ok = true; for (let f = 0; f < 4; f++) { const s = { kind: 'sloop', x: 5.25, y: 7.5, f }; for (const [a, b] of [[1, 0], [-2.5, 1.2], [3.1, -.7]]) { const w = S.toWorld(s, a, b), l = S.toLocal(s, w[0], w[1]); ok = ok && near(l[0], a) && near(l[1], b); } } eq(ok, true, 'local ⇄ world round trips in every facing'); }
eq([S.deckOk(s0, 19, 30.5), S.deckOk(s0, 20.5, 30.5), S.deckOk(s0, 20.5, 29.1), S.deckOk(s0, 25, 30.5), S.deckOk(s0, 17.5, 30.5)], [true, false, false, false, false], 'the deck: open aft of the mast, not on the mast, the rail, beyond the bow or at the tillerman');
eq(S.deckOk(s0, ...S.holdAt(s0)), false, 'the hatch is solid');
eq(S.plankAt(s0, 0), [20.5, 29], 'the port plank, mid-ships on the north side facing east'); eq(S.plankAt(s0, 1), [20.5, 32], 'the starboard plank on the south');

/* ---- the sea ---- */
eq(S.clearRefusal(sea, 'sloop', 20.5, 30.5, 1, []), null, 'open water is clear');
eq(S.clearRefusal(sea, 'sloop', 12.5, 30.5, 1, []), 'land', 'a hull over the shore is refused');
eq(S.clearRefusal(sea, 'sloop', 60.5, 12.5, 1, []), 'land', 'within 14 tiles of a sealed pocket is refused (never sail near the pockets)');
eq(S.clearRefusal(sea, 'sloop', 77.5, 30.5, 1, []), 'land', 'off the map is refused');
eq(S.clearRefusal(sea, 'sloop', 21.5, 31.5, 1, [{ id: 'a', ...s0 }]), 'ship', 'another ship blocks'); eq(S.clearRefusal(sea, 'sloop', 21.5, 31.5, 1, [{ id: 'a', ...s0 }], 'a'), null, 'but not itself');

/* ---- placement ---- */
{ const r = S.place(sea, 'sloop', 12.2, 30.9, { x: 9, y: 30.5 }, stand, []); eq([r.ok, r.x, r.y, r.f], [true, 12.5, 30.5, 0], 'beside the shore the hull lies along it (side to the placer), snapped to a tile middle'); }
eq(S.place(sea, 'sloop', 12.5, 30.5, { x: 1, y: 30.5 }, stand, []).ok, false, 'beyond 10 paces is refused');
eq(S.place(sea, 'sloop', 30.5, 30.5, { x: 25, y: 30.5 }, stand, []).reason, 'Place it beside a pier or the shore, so it can be boarded.', 'open water with no land by a plank is refused');
eq(S.place(sea, 'sloop', 9.5, 30.5, { x: 9, y: 30.5 }, stand, []).ok, false, 'on land is refused');
eq(S.place(sea, 'nothing', 12.5, 30.5, { x: 9, y: 30.5 }, stand, []).ok, false, 'an unknown kind is refused');
eq(S.place(sea, 'sloop', 12.5, 31.5, { x: 9, y: 30.5 }, stand, [{ id: 'a', kind: 'sloop', x: 12.5, y: 30.5, f: 0 }]).reason, 'Another ship lies there.', 'on another ship is refused');
{ const s = { kind: 'sloop', x: 12.5, y: 30.5, f: 0 }, a = S.boardSpot(s, 9, 30.5, []), b = S.boardSpot(s, 9, 30.5, [a]);
  eq([S.deckOk(s, ...a), S.deckOk(s, ...b), a[0] < s.x, Math.hypot(a[0] - b[0], a[1] - b[1]) >= .55], [true, true, true, true], 'boarding spots are on deck, by the near plank, and apart'); }

/* ---- sailing ---- */
{ const s = { id: 'a', kind: 'sloop', x: 20.5, y: 30.5, f: 1, anchor: true, cmd: 'fwd' };
  eq(S.step(s, .05, sea, []), { dx: 0, dy: 0, stop: null }, 'anchored: no move');
  s.anchor = false; const m = S.step(s, .5, sea, []); eq([near(m.dx, 1.3), m.dy, near(s.x, 21.8)], [true, 0, true], 'forward at 2.6 tiles a second, along the bow');
  s.cmd = 'left'; const l = S.step(s, .5, sea, []); eq([l.dx, near(l.dy, -.78)], [0, true], 'Left slides to port at 0.6 of the speed');
  s.cmd = 'fwd'; let st = null; for (let i = 0; i < 2000 && !st; i++) st = S.step(s, .05, sea, []).stop; eq([st, s.cmd, S.clearRefusal(sea, 'sloop', s.x, s.y, s.f, [])], ['blocked', null, null], 'she stops (still clear) when the next step meets the edge of the sea');
  const t = { id: 'b', kind: 'sloop', x: 20.5, y: 40.5, f: 1, anchor: false, cmd: 'fwd', left: 1 }; let a = null; for (let i = 0; i < 40 && !a; i++) a = S.step(t, .05, sea, []).stop;
  eq([a, t.x, t.y, t.cmd], ['arrived', 21.5, 40.5, null], 'a "one" order goes exactly one tile and stops'); }
{ const s = { id: 'a', kind: 'sloop', x: 20.5, y: 30.5, f: 1, anchor: false }, who = S.toWorld(s, -2, .6), fn = S.turn(s, 1, sea, []);
  const q = fn(who[0], who[1]); eq([s.f, S.toLocal(s, q[0], q[1]).map(v => Math.round(v * 1e9) / 1e9), S.deckOk(s, ...q)], [2, [-2, .6], true], 'turning right faces south; the one aboard keeps their place on deck'); }
eq(S.turn({ id: 'a', kind: 'sloop', x: 11.5, y: 30.5, f: 0 }, 1, sea, []), null, 'no room to turn beside the shore');

/* ---- orders ---- */
eq(['Forward', 'forward one', 'Back', 'turn LEFT!', 'Come about', 'Raise anchor', 'drop anchor', 'Stop', 'tillerman forward right', 'hello', 'forwards and onwards'].map(t => S.parse(t)),
  [{ op: 'move', move: 'fwd', one: false }, { op: 'move', move: 'fwd', one: true }, { op: 'move', move: 'back', one: false }, { op: 'turn', q: -1 }, { op: 'turn', q: 2 }, { op: 'anchor', down: false }, { op: 'anchor', down: true }, { op: 'stop' }, { op: 'move', move: 'fr', one: false }, null, null],
  'spoken orders parse; other speech is not an order');
{ const s = { id: 'a', kind: 'sloop', x: 20.5, y: 30.5, f: 1, anchor: true, cmd: null };
  eq(S.order(s, { op: 'move', move: 'fwd' }, sea, []).line, S.LINES.anchorDown, 'anchored: the tillerman refuses to sail');
  eq([S.order(s, { op: 'anchor', down: false }, sea, []).line, s.anchor], [S.LINES.anchorRaised, false], 'raise anchor');
  eq([S.order(s, { op: 'move', move: 'fwd', one: true }, sea, []).line, s.cmd, s.left], [S.LINES.aye, 'fwd', 1], 'forward one');
  eq([S.order(s, { op: 'stop' }, sea, []).line, s.cmd, s.left], [S.LINES.stop, null, undefined], 'stop');
  s.x = 20.8; const r = S.order(s, { op: 'turn', q: -1 }, sea, []); eq([r.line, s.f, s.x, typeof r.turn], [S.LINES.aye, 0, 20.5, 'function'], 'turn left snaps to the tile middle and turns'); }

/* ---- wear ---- */
{ const s = { used: 1000 }; eq([0, 2, 4, 6, 7.5, 8.5].map(d => S.condition(s, 1000 + d * S.DAY)), ['like new', 'slightly worn', 'somewhat worn', 'fairly worn', 'greatly worn', 'in danger of sinking'], 'the condition words');
  eq([S.sinks(s, 1000 + 8.99 * S.DAY), S.sinks(s, 1000 + 9 * S.DAY)], [false, true], 'she sinks after 9 days unused'); }

/* ---- the saved shape ---- */
eq(S.clean({ id: 'sx1', kind: 'sloop', x: 1.5, y: 2.5, f: 3, anchor: false, planks: [1, 0], locked: 0, keyId: 'kabc', name: 'x'.repeat(60), owner: 'c1', used: 5, hold: [{ id: 'gold' }] }),
  { id: 'sx1', kind: 'sloop', x: 1.5, y: 2.5, f: 3, anchor: false, planks: [true, false], locked: false, keyId: 'kabc', name: 'x'.repeat(40), owner: 'c1', used: 5, hold: [{ id: 'gold' }] }, 'a saved row is cleaned');
eq([S.clean(null), S.clean({ id: 'a', kind: 'galleon', x: 1, y: 1, f: 0 }), S.clean({ id: 'a', kind: 'sloop', x: NaN, y: 1, f: 0 }), S.clean({ id: 'a b', kind: 'sloop', x: 1, y: 1, f: 0 }), S.clean({ id: 'a', kind: 'sloop', x: 1, y: 1, f: 4 })], [null, null, null, null, null], 'damaged rows are dropped');

console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
