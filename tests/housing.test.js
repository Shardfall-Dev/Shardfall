// usage: node tests/housing.test.js — player housing's pure rules (shared/housing.js, docs/design/HOUSING.md, MP-08h-01): the plans,
// placement against the exported housing mask (server/data/housing.bin.gz) and the live rules, roles and lists, secure access, the
// weekly upkeep (purse then bank, all or nothing, prepaying), unpaid stages, the visit clock, the sign and the fall.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const H = require('../shared/housing.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };

/* ---- plans ---- */
const plans = Object.keys(H.PLANS);
eq(plans.length, 9, 'nine plans: three cottages, two halls, the corner house, tower, keep, castle');
eq(plans.filter(id => !H.PLANS[id].later).length, 6, 'six are placeable now; tower, keep and castle wait for two storeys and new art');
eq(plans.every(id => { const p = H.PLANS[id]; return Math.abs(p.upkeep / p.price - H.upkeepRate) < 0.01; }), true, 'every weekly upkeep is about 4 % of the deed price (owner, 2026-12-11)');
eq([H.upkeep('cottage_timber'), H.upkeep('tower_stone')], [1200, 10000], 'a timber cottage costs 1,200 a week, a stone tower 10,000');
eq(plans.filter(id => !H.PLANS[id].later).every(id => { const p = H.PLANS[id];
  const front = p.foot.S.every(r => r[3] % 2 === 0 || p.l), turned = p.foot.E.every(r => r[2] % 2 === 0 || p.l);
  const deep = p.l || p.foot.E.every(r => r[3] >= 1.6 * r[2]);
  return front && turned && deep && JSON.stringify(p.foot.S) === JSON.stringify(p.foot.N) && JSON.stringify(p.foot.E) === JSON.stringify(p.foot.W); }), true,
  'every placeable plan fits the kit: d even facing south or north; turned (east or west) w even and at least 1.6 × deeper than wide');
const L = H.PLANS.longhouse_l; eq(H.bounds(H.rects(L, 0, 0, 'S')), [0, 0, 9, 9], 'the corner house fills 9 × 9 with its wing'); eq(H.bounds(H.rects(L, 0, 0, 'E')), [0, 0, 9, 9], 'turned too');
eq([L.foot.S[1][2] % 2, L.foot.E[1][3] % 2], [0, 0], 'the wing is even across, as kitBuildingL wants');
eq(H.rects('cottage_timber', 10, 20, 'S'), [[10, 20, 15, 26]], 'a cottage facing south covers 5 × 6 from its corner');
eq(H.rects('cottage_timber', 10, 20, 'W'), [[10, 20, 14, 27]], 'turned to the west it covers 4 × 7');
eq([H.deedId('hall_granite'), H.planOfDeed('deed_hall_granite'), H.planOfDeed('deed_nothing'), H.planOfDeed('deed_toString')], ['deed_hall_granite', 'hall_granite', null, null], 'deeds name their plan; unknown and inherited names are no plan');
eq(/Britannia|Trammel|Felucca|Vesper|Minoc|Skara Brae|Moonglow/.test(JSON.stringify(H.PLANS) + JSON.stringify(H.TEXT)), false, 'only the game\'s own names in the text');

/* ---- the mask: distance test, packing, building ---- */
{ const W = 60, HH = 40, src = new Uint8Array(W * HH); src[20 * W + 30] = 1; src[2 * W + 2] = 1; src[39 * W + 59] = 1;
  const n = H.near(W, HH, src, 7.5); let bad = 0;
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) { const d = Math.min(Math.hypot(x - 30, y - 20), Math.hypot(x - 2, y - 2), Math.hypot(x - 59, y - 39)); if ((d < 7.5) !== !!n[y * W + x]) bad++; }
  eq(bad, 0, 'the distance test is exact (Euclidean, centre to centre)');
  const empty = H.near(W, HH, new Uint8Array(W * HH), 12); eq(empty.every(v => !v), true, 'with no source nothing is near'); }
{ const m = new Uint8Array(70000); m.fill(4, 100, 30000); m.fill(1, 30000, 30001); m[69999] = 11; const s = H.packMask(m), u = H.unpackMask(s, m.length);
  eq(u.every((v, i) => v === m[i]), true, 'the mask packs and unpacks exactly (runs of reasons)');
  let threw = 0; try { H.unpackMask(s, m.length + 1); } catch (e) { threw++; } try { H.unpackMask(s.slice(0, 4), m.length); } catch (e) { threw++; } eq(threw, 2, 'a cut or mismatched mask is refused, never half read'); }
{ const W = 120, HH = 80, N = W * HH, base = new Uint8Array(N), town = new Uint8Array(N), road = new Uint8Array(N);
  for (let y = 0; y < HH; y++) for (let x = 0; x < 6; x++) base[y * W + x] = H.R.water;          // a sea on the west
  for (let y = 0; y < 10; y++) for (let x = 100; x < 110; x++) town[y * W + x] = 1;              // a town's guarded ground
  for (let x = 0; x < W; x++) road[76 * W + x] = 1;                                                  // a road along y 76
  const m = H.maskFrom({ W, H: HH, base, town, starter: [{ x: 30, y: 30, r: 8 }], near: { road, spawn: [[70, 30]], node: [[50, 45]], site: [[90, 40]] } });
  const at = (x, y) => H.reasonName(m[y * W + x]);
  eq([at(3, 40), at(105, 5), at(105, 33), at(105, 36)], ['water', 'town', 'town', 'ok'], 'water is water; guarded ground and 25 m round it are the town\'s, past that open');
  eq([at(30, 30), at(37, 30), at(39, 30)], ['starter', 'starter', 'ok'], 'the new players\' grounds stay free to their edge');
  eq([at(40, 76), at(40, 65), at(40, 64)], ['road', 'road', 'ok'], 'nothing within 12 m of a road');
  eq([at(70, 30), at(70, 41), at(70, 42)], ['spawn', 'spawn', 'ok'], 'nor of a spawner\'s home or a camp');
  eq([at(50, 45), at(61, 45), at(62, 45)], ['node', 'node', 'ok'], 'nor of a resource node');
  eq([at(90, 40), at(90, 51), at(90, 52)], ['site', 'site', 'ok'], 'nor of a shrine, stair, station, post or cemetery');
  eq([at(116, 50), at(117, 50)], ['ok', 'edge'], 'and never at the world\'s edge');

  /* placement on that little world */
  const world = { W, H: HH, mask: m, houses: [] }, P = (id, x, y, s) => H.canPlace(world, id, x, y, s);
  eq(P('cottage_timber', 20, 10, 'S').ok, true, 'a cottage on open ground is allowed');
  eq(P('cottage_timber', 20, 10, 'S').rects, [[20, 10, 25, 16]], 'and says what it covers');
  const r1 = P('cottage_timber', 6, 10, 'S'); eq([r1.ok, r1.reason], [false, 'water'], 'its 2-tile margin must be open too: refused beside the sea');
  eq(r1.tiles.every(t => t[0] < 6) && r1.tiles.length > 0, true, 'with the offending tiles for the preview to paint red');
  eq(P('cottage_timber', 30, 62, 'S').reason, 'road', 'refused near the road, with the reason');
  eq(P('cottage_timber', 100, 20, 'S').reason, 'town', 'refused near the town');
  eq(P('cottage_timber', 27, 27, 'S').reason, 'starter', 'refused in the starter grounds');
  eq(P('cottage_timber', 112, 50, 'E').reason, 'edge', 'refused off the edge of the world');
  eq(P('tower_stone', 20, 10, 'S').reason, 'later', 'a tower cannot be built yet');
  eq([P('castle_of_glass', 20, 10, 'S').reason, P('cottage_timber', 20, 10, 'Q').reason, P('cottage_timber', 20.5, 10, 'S').reason], ['plan', 'side', 'edge'], 'unknown plans, sides and half tiles are refused');
  world.houses.push({ id: 'house:1', plan: 'cottage_timber', x: 20, y: 10, side: 'S' });
  eq(P('cottage_timber', 30, 10, 'S').reason, 'house', 'a second house 5 m away is too close');
  eq(P('cottage_timber', 37, 10, 'S').ok, true, 'one 12 m away may stand');
  eq(H.gap(H.rects('cottage_timber', 20, 10, 'S'), H.rects('cottage_timber', 37, 10, 'S')), 12, 'the gap is measured between footprints');
  world.occupied = (x0, y0, x1, y1) => 40 >= x0 && 40 < x1 && 12 >= y0 && 12 < y1;
  eq(P('cottage_timber', 37, 10, 'S').reason, 'occupied', 'someone standing on the footprint or margin blocks it');
  eq(Object.values(H.TEXT).every(t => typeof t === 'string' && t.length > 10), true, 'every reason has a line for the preview'); }

/* ---- the exported mask of the real world ---- */
{ const root = path.join(__dirname, '..'), res = JSON.parse(fs.readFileSync(path.join(root, 'server/data/resources.json'))), hs = res.housing;
  const raw = zlib.gunzipSync(fs.readFileSync(path.join(root, 'server/data/housing.bin.gz')));
  eq(crypto.createHash('sha256').update(raw).digest('hex'), hs.sha256, 'server/data/housing.bin.gz matches resources.json housing');
  eq(raw.length, hs.W * hs.H, 'one byte per tile of the world');
  const mask = new Uint8Array(raw), world = { W: hs.W, H: hs.H, mask, houses: [] }, at = (x, y) => H.reasonName(mask[Math.floor(y) * hs.W + Math.floor(x)]);
  const wj = JSON.parse(fs.readFileSync(path.join(root, 'server/data/world.json'))), ab = wj.spawns.abeerdoom;
  const box = (x0, y0, x1, y1) => { const c = {}; for (let y = Math.max(0, y0); y < Math.min(hs.H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(hs.W, x1); x++) { const k = at(x, y); c[k] = (c[k] || 0) + 1; } return c; };
  const town = box(ab.x - 40, ab.y - 40, ab.x + 40, ab.y + 40); eq(!town.ok && town.town > 0, true, 'Abeerdoom\'s heart is town ground, no house there');
  for (const [x, y] of [[300, 300], [200, 200], [450, 300]]) eq(['island', 'water', 'road', 'town'].includes(at(x, y)), true, 'the old Saltmarsh island takes no houses (' + x + ', ' + y + ': ' + at(x, y) + ')');
  const ring = box(ab.x - 300, ab.y - 300, ab.x + 300, ab.y + 300); let found = null;
  eq(ring.starter > 1000, true, 'the new players\' grounds round Abeerdoom\'s gates are kept free (' + ring.starter + ' tiles)');
  for (let y = 700; y < hs.H - 20 && !found; y += 7) for (let x = 700; x < hs.W - 20 && !found; x += 7) if (H.canPlace(world, 'cottage_timber', x, y, 'S').ok) found = [x, y];
  eq(!!found, true, 'somewhere in the wilds a cottage may stand: ' + JSON.stringify(found));
  eq(hs.count.ok > 0.2 * (hs.W * hs.H - hs.count.water - hs.count.pocket), true, 'a good share of the land is open to houses (' + hs.count.ok + ' tiles, ' + hs.spots + ' places a cottage fits)'); }

/* ---- who may place ---- */
eq(H.placeRefusal({ housesOfAccount: 0, warAgo: 60, dist: 4 }), null, 'a living character at peace, close by, with no house may place');
eq(H.placeRefusal({ housesOfAccount: 0, warAgo: 60, dist: 4, greenhand: true }), null, 'so may a Greenhand (the era let new players own houses)');
eq([!!H.placeRefusal({ housesOfAccount: 1 }), !!H.placeRefusal({ dead: true }), !!H.placeRefusal({ criminal: true }), !!H.placeRefusal({ murderer: true }), !!H.placeRefusal({ warAgo: 3 }), !!H.placeRefusal({ dist: 13 }), !!H.placeRefusal(null)],
  [true, true, true, true, true, true, true], 'refused: a second house for the account (owner: one each), the dead, criminals, murderers, fresh from war, too far');

/* ---- roles and lists ---- */
const house = { owner: 'c1', account: 'a1', coowners: ['c2'], friends: ['c3', 'c6'], bans: ['c4', 'c6'] };
const role = (id, account) => H.roleOf(house, { id, account });
eq([role('c1', 'a1'), role('c2', 'a2'), role('c3', 'a3'), role('c4', 'a4'), role('c5', 'a5'), role('c7', 'a1'), role('c6', 'a6')], ['owner', 'coowner', 'friend', 'banned', 'anyone', 'friend', 'banned'],
  'owner, co-owner, friend, banned, anyone; the owner\'s other characters are friends; a ban beats a friendship');
eq(H.roleOf(house, { id: 'c1x', account: 'a9', name: 'c1' }), 'anyone', 'lists hold ids, never names (a borrowed name changes nothing)');
eq([H.may('anyone', 'enter'), H.may('anyone', 'door'), H.may('friend', 'door'), H.may('friend', 'logout'), H.may('friend', 'travel'), H.may('friend', 'refresh'), H.may('friend', 'down')], [true, false, true, true, true, false, false],
  'anyone may come in through an open door; friends open locked doors, rest there and travel in, but do not keep the house or lock things down');
eq([H.may('coowner', 'down'), H.may('coowner', 'secure'), H.may('coowner', 'ban'), H.may('coowner', 'friends'), H.may('coowner', 'refresh'), H.may('coowner', 'coowners'), H.may('coowner', 'rekey'), H.may('coowner', 'demolish')], [true, true, true, true, true, false, false, false],
  'co-owners lock down, secure, ban, keep friends and keep the house; only the owner names co-owners, rekeys or demolishes');
eq(['coowners', 'name', 'rekey', 'doors', 'demolish', 'transfer'].every(a => H.may('owner', a)), true, 'the owner may do everything');
eq(Object.keys(H.ACTS).some(a => H.may('banned', a)), false, 'a banned character may do nothing, not even enter');
eq(H.may('owner', 'fly'), false, 'unknown acts are refused');
eq([H.secureOpen('friend', 'friend'), H.secureOpen('friend', 'coowner'), H.secureOpen('anyone', 'anyone'), H.secureOpen('coowner', 'owner'), H.secureOpen('owner', 'owner'), H.secureOpen('banned', 'anyone'), H.secureOpen('owner', 'gods')],
  [true, false, true, false, true, false, false], 'a secure opens for its access level and above, never for the banned or an unknown level');
const lr = (list, byId, tId) => H.listRefusal(house, list, { id: byId, account: 'x' }, tId ? { id: tId } : null);
eq([lr('friends', 'c2', 'c9'), lr('bans', 'c2', 'c9'), lr('coowners', 'c1', 'c9')], [null, null, null], 'a co-owner adds friends and bans; the owner adds co-owners');
eq([!!lr('coowners', 'c2', 'c9'), !!lr('friends', 'c3', 'c9'), !!lr('friends', 'c2', 'c3'), !!lr('bans', 'c2', 'c1'), !!lr('bans', 'c1', 'c2'), !!lr('friends', 'c2', null), !!lr('guests', 'c1', 'c9')],
  [true, true, true, true, true, true, true], 'refused: a co-owner naming co-owners, a friend adding friends, someone already listed, banning the owner or a co-owner, no one chosen, no such list');
{ const full = { owner: 'o', account: 'a', coowners: [], friends: Array.from({ length: 50 }, (_, i) => 'f' + i), bans: [] };
  eq(!!H.listRefusal(full, 'friends', { id: 'o' }, { id: 'new' }), true, 'lists have caps (50 friends, 10 co-owners, 50 bans)'); eq(H.CAPS, { coowners: 10, friends: 50, bans: 50 }, 'the caps'); }

/* ---- upkeep and decay ---- */
const D = H.DAY, Wk = H.WEEK;
eq([H.charge(1200, 500, 1000), H.charge(1200, 2000, 0), H.charge(1200, 0, 1200), H.charge(1200, 500, 600)], [{ purse: 500, bank: 700 }, { purse: 1200, bank: 0 }, { purse: 0, bank: 1200 }, null],
  'the fee comes from the purse first, then the bank; if both together hold less than the week, nothing is taken');
{ const h = H.fresh('cottage_timber', 0); eq(H.prepayRoom(h), 9600, 'the purse takes up to 8 weeks ahead'); h.purse = 9000; eq(H.prepayRoom(h), 600, 'and no more'); }
{ // a well-kept house: the bank pays every week
  let bank = 10000; const h = H.fresh('cottage_timber', 0), took = [];
  const r = H.pass(h, 3 * Wk + 5, () => bank, n => { bank -= n; took.push(n); });
  eq([r.paid.length, r.unpaid, r.fell, bank, took], [3, 0, null, 6400, [1200, 1200, 1200]], 'three weeks due, three paid from the bank, nobody online');
  eq(H.condition(h, 3 * Wk + 5).id, 'kept', 'the sign says well kept'); }
{ // the purse pays first, the bank tops up
  let bank = 1000; const h = H.fresh('cottage_timber', 0); h.purse = 700;
  H.pass(h, Wk, () => bank, n => { bank -= n; }); eq([h.purse, bank], [0, 500], 'purse first, then the bank'); }
{ // an owner gone broke: overdue, behind, neglected, fallen after 4 unpaid weeks
  let bank = 0; const h = H.fresh('cottage_stone', 0), take = n => { bank -= n; }, get = () => bank, st = [];
  for (let w = 1; w <= 4; w++) { h.visited = w * Wk; const r = H.pass(h, w * Wk, get, take); st.push([H.condition(h, w * Wk).id, r.fell]); }
  eq(st, [['overdue', null], ['behind', null], ['neglected', null], ['fall', 'unpaid']], 'unpaid weeks: overdue, falling behind, neglected, then the fall at 4 (owner: a long road, not 7 days)');
  eq(H.condition({ plan: 'cottage_stone', unpaid: 3, due: 4 * Wk, visited: 3 * Wk }, 3 * Wk).noNewLockdowns, true, 'a neglected house takes no new lock downs'); }
{ // arrears: retried once a day, all or nothing; paying at the sign clears every unpaid week
  let bank = 0; const h = H.fresh('cottage_timber', 0), get = () => bank, take = n => { bank -= n; };
  H.pass(h, Wk, get, take); H.pass(h, 2 * Wk, get, take); eq(h.unpaid, 2, 'two weeks unpaid');
  eq(H.condition(h, 2 * Wk).owed, 2400, 'the sign shows the sum owed');
  bank = 1300; H.pass(h, 2 * Wk + D / 2, get, take); eq([h.unpaid, bank], [2, 1300], 'not retried before a day has passed');
  H.pass(h, 2 * Wk + D + 1, get, take); eq([h.unpaid, bank], [1, 100], 'retried after a day: one whole week paid, the rest waits');
  eq(H.payArrears(h, 500), 0, 'paying at the sign with too little pays nothing'); eq([H.payArrears(h, 5000), h.unpaid, h.retry], [1200, 0, null], 'paying enough clears every unpaid week at once'); }
{ // the visit clock: paid but abandoned
  let bank = 1e9; const h = H.fresh('cottage_timber', 0), get = () => bank, take = n => { bank -= n; };
  const s = d => { H.pass(h, d * D, get, take); return H.condition(h, d * D).id; };
  eq([s(10), s(31), s(61), s(81)], ['kept', 'quiet', 'abandoned', 'close'], 'with no visit: quiet at 30 days, looks abandoned at 60, close to falling at 80');
  eq(H.pass(h, 90 * D, get, take).fell, 'visit', 'and it falls at 90 days even though the bank paid every week');
  const k = H.fresh('cottage_timber', 0); for (let d = 1; d <= 200; d++) { if (d % 80 === 0) H.visit(k, d * D); }
  eq(H.pass(k, 200 * D, get, take).fell, null, 'one visit in under three months keeps it standing');
  H.visit(k, 10); eq(k.visited, 160 * D, 'a visit never moves the clock back'); }
{ // the sign shows the worse clock, and the days left
  const h = { plan: 'cottage_timber', unpaid: 1, due: 2 * Wk, visited: 0 };
  eq(H.condition(h, Wk + 1).id, 'overdue', 'one unpaid week'); eq(H.condition(h, 65 * D).id, 'abandoned', 'a later, worse visit clock wins');
  eq(H.condition(h, Wk).days, 28 - 7, 'one unpaid week: 21 days left before the fall');
  eq(H.warning(h, Wk, 'north of Mynoc'), 'Your timber cottage north of Mynoc owes 1 week of upkeep (1,200 gold). It falls in 21 days.', 'the login warning names the house, where it is, the sum and the days');
  eq(H.warning({ plan: 'cottage_timber', unpaid: 0, due: 99 * Wk, visited: 0 }, 45 * D, null), 'Your timber cottage has not seen its owner in 45 days. It falls in 45 days.', 'and the quiet house');
  eq(H.warning(H.fresh('cottage_timber', 0), D, 'by Vespar'), null, 'a kept house warns nobody'); }
{ // a GM freeze: both clocks stand still, nothing is charged
  let bank = 1e6; const h = H.fresh('cottage_timber', 0), get = () => bank, take = n => { bank -= n; };
  H.pass(h, 3 * D, get, take); H.decayOn = false; const r = H.pass(h, 3 * D + 100 * D, get, take); H.decayOn = true;
  eq([r.paid.length, bank, h.due, h.visited], [0, 1e6, Wk + 100 * D, 100 * D], 'frozen: no fee, and the due day and last visit move on with the realm');
  eq(H.pass(h, 103 * D + 1, get, take).fell, null, 'after the freeze the house stands as it did'); }
{ // MP-08h-03: the door, its lock, who may open it, eject and unlist
  const door = H.doorOf('cottage_timber', 10, 10, 'S'); eq(H.doorLeaf(door), [12 - H.WALL / 2, 16 - H.WALL / 2, 13 + H.WALL / 2, 16 + H.WALL / 2], 'the leaf spans the doorway');
  eq(H.walls('cottage_timber', 10, 10, 'S', true).length, H.walls('cottage_timber', 10, 10, 'S').length + 1, 'a shut door adds its leaf to the walls');
  eq([H.nearDoor(door, 12.5, 17), H.nearDoor(door, 12.5, 20)], [true, false], 'within reach of the door');
  eq([H.inDoorway(door, 12.5, 16), H.inDoorway(door, 12.5, 17)], [true, false], 'standing in the doorway');
  const house = { owner: 'o', account: 'A', coowners: ['c'], friends: ['f'], bans: ['b'], flags: { keyId: 'kabcdefghij', open: false } };
  eq(H.lockOf(house), { locked: true, keyId: 'kabcdefghij', nopick: true }, 'a house lock: locked, its key, never picked');
  eq([H.doorRefusal({ role: 'anyone' }), H.doorRefusal({ role: 'friend' }), H.doorRefusal({ role: 'anyone', hasKey: true }), H.doorRefusal({ role: 'anyone', open: true }), H.doorRefusal({ role: 'anyone', inside: true }), H.doorRefusal({ role: 'banned', hasKey: true })],
    ['This door is locked.', null, null, null, null, 'You are banned from this house.'], 'who opens a house door');
  eq([H.ejectRefusal(house, { id: 'c' }, { id: 'x' }), H.ejectRefusal(house, { id: 'c' }, { id: 'o' }), H.ejectRefusal(house, { id: 'f' }, { id: 'x' })], [null, 'The owner and co-owners cannot be put out.', 'Only the owner or a co-owner may do that.'], 'eject');
  eq([H.unlistRefusal(house, 'friends', { id: 'f' }, 'f'), H.unlistRefusal(house, 'coowners', { id: 'c' }, 'c'), H.unlistRefusal(house, 'bans', { id: 'b' }, 'b'), H.unlistRefusal(house, 'coowners', { id: 'c' }, 'x'), H.unlistRefusal(house, 'friends', { id: 'c' }, 'f'), H.unlistRefusal(house, 'coowners', { id: 'f' }, 'c')],
    [null, null, 'Only the owner or a co-owner may do that.', 'They are not on that list.', null, 'Only the owner may do that.'], 'unlist: anyone leaves a list (never a ban), co-owners keep friends and bans, the owner co-owners');
  eq(H.listName('  A<b>\u0001 '), 'Ab', 'a list name is cleaned'); }
/* ---- looks (docs/design/HOUSE_LOOKS.md) ---- */
{ const C = H.cleanLook;
  eq(C('cottage_whitewash', { roof: 'moss', wash: 'rose', garden: 'hedge' }), { roof: 'moss', wash: 'rose', garden: 'hedge' }, 'known choices are kept');
  eq(C('cottage_timber', { roof: 'own', wash: 'rose', garden: 'step', hat: 'red', floor: 'lava', windows: 7, hearth: 'toString' }), null, 'defaults, limewash on timber, and anything unknown go; nothing left is no look');
  eq([C('cottage_timber', null), C('cottage_timber', ['roof']), C('cottage_timber', 'moss'), C('nowhere', { roof: 'moss' })], [null, null, null, null], 'anything but an object of a known plan is no look');
  eq(JSON.stringify(C('cottage_timber', JSON.parse('{"__proto__":"moss","constructor":"moss","roof":"moss"}'))), '{"roof":"moss"}', 'a hostile key is not kept');
  eq([H.lookKeys('cottage_whitewash').includes('wash'), H.lookKeys('hall_granite').includes('wash')], [true, false], 'limewash is offered on limewashed walls only');
  eq([H.lookOf(null, 'roof'), H.lookOf({ roof: 'moss' }, 'roof'), H.lookOf({ roof: 'x' }, 'roof'), H.lookOf(null, 'x')], ['own', 'moss', 'own', null], 'no choice reads as built');
  eq([H.lookKey(null), H.lookKey(undefined), H.lookKey({ garden: 'none', roof: 'moss' }) === H.lookKey({ roof: 'moss', garden: 'none' })], ['', '', true], 'two looks compare by their choices');
  { const F = H.lookDeeds, m = { roof: 'moss' };
    eq([F('cottage_timber', null, m), F('cottage_timber', m, { roof: 'char', garden: 'hedge', hearth: 'yes' })], [['look_roof_fine'], ['look_roof', 'look_garden_fine', 'look_hearth']], 'one deed for each new choice, a finer one for the finer looks');
    eq([F('cottage_timber', m, m), F('cottage_timber', m, null), F('cottage_timber', null, { garden: 'none', windows: 'dark' }), F('cottage_timber', null, { wash: 'rose' }), F('nowhere', null, m)], [[], [], [], [], []], 'the same, back as built, bare ground, dark windows, or what the plan does not offer take none');
    eq(H.LOOK_KEYS.every(k => Object.keys(H.LOOK_DEEDS[k]).every(c => c in H.LOOK[k].opts && c !== Object.keys(H.LOOK[k].opts)[0])), true, 'deeds name real choices'); }
  eq([H.may('owner', 'look'), H.may('coowner', 'look'), H.may('friend', 'look')], [true, false, false], 'only the owner chooses'); }
eq([H.unpaidFall, H.visitFall, H.prepayWeeks, H.upkeepRate], [4, 90, 8, 0.04], 'the first numbers: 4 unpaid weeks, 90 days, 8 weeks ahead, 4 % a week');
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
