/* SBX-4 contracts and bounties on the notice boards (docs/design/CONTRACTS.md, docs/server/CONTRACTS.md): the shared rules, and online
   the escrow: a post takes the reward and the clerk's fee (a sink) from the poster, the reward waits in the realm's contracts row and
   only ever goes to whoever did the job or back to the poster; deliveries, hunts, bounties (only on a red, never by the target's own
   account), lapsing, cancelling, collecting; the one-writer rule of the row (nothing runs ahead of a character's items), the undo of
   a failed command, the saved row and the protocol. Gold is counted everywhere: characters + the row + fees = what there was. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { World, COMMAND_UNDONE, type Actor } from '../../../server/src/world/world';
import { ContractBook, contractsSystem, unpackContracts, HOLDER } from '../../../server/src/world/contracts';
import { allItems } from '../../../server/src/world/items';
import { INTEGRITY } from '../../../server/src/world/integrity';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const C = SF.CONTRACT;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const uid = () => crypto.randomUUID();

function hero() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: uid() }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const ledger = new Ledger(() => NOON); w.ledger = ledger; w.placeKeepers('realm'); w.contractsLive = true;
  let clock = Date.UTC(2026, 11, 13, 12, 0, 0); w.wall = () => clock;
  return { w, out, ledger, advance: (ms: number) => { clock += ms; } };
}
const bankIn = (town: string) => ECO.posts.find(p => p.kind === 'bank' && p.role === 'banker' && SF.BOARD.townOf(p) === town)!;
/* the write that carries the row commits: it snapshots the row for that writer first (Gateway.saveItems), then reports */
const saved = (w: World, id: string) => { w.contractsOf('realm').pack(id); w.contractsSaved(id); };
function at(w: World, name: string, town: string, acct = uid()) {
  const post = bankIn(town), k = [...w.keepers.values()].find(x => x.post.key === post.key)!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const ch = hero(), id = uid();
  const a = w.add({ characterId: id, accountId: acct, realmId: 'realm', info: { characterId: id, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = p.x; a.s.y = p.y; a.viewing = true; return { a, k };
}
/* move a character to another town's bank */
function goTo(w: World, a: Actor, town: string) { const post = bankIn(town), k = [...w.keepers.values()].find(x => x.post.key === post.key)!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; a.s.x = p.x; a.s.y = p.y; return k; }
const bankGold = (a: Actor, n: number) => { SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', n), { sid: uid() })); };
const give = (a: Actor, id: string, qty = 1) => { const it = Object.assign(SF.newItem(id, qty), { sid: uid() }); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
const lastBoard = (out: [Actor, string, any][], a: Actor) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'board')?.[2];
const env = (type: string, p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type, p });
const okMsg = (type: string, p: object) => P.parseClient(env(type, p)).ok;
/* every gold piece: on characters, in the row, and the fees the clerk took */
function sums(L: Ledger, ids: string[]) { const m: Record<string, number> = {}; for (const id of ids) for (const e of (L as any).chars.get(id) || []) for (const k of Object.keys(e.moves)) m[k] = (m[k] || 0) + e.moves[k]; return m; }

test('rules: fee, refusals, what a delivery may ask for, the view', () => {
  assert.equal(C.fee(100), 10); assert.equal(C.fee(1000), 50); assert.equal(C.cost(1000), 1050);
  const ok = { kind: 'deliver', reward: 500, gold: 10_000, town: 'mynoc', item: 'ironbar', qty: 50, to: 'vespar', mine: 0, here: 0 };
  assert.equal(C.postRefusal(ok), null);
  assert.match(C.postRefusal({ ...ok, reward: 10 })!, /reward from 50/);
  assert.match(C.postRefusal({ ...ok, gold: 520 })!, /costs 525/);
  assert.match(C.postRefusal({ ...ok, item: 'gold' })!, /reward, not the goods/);
  assert.match(C.postRefusal({ ...ok, item: 'bank_note' })!, /reward, not the goods/);
  assert.match(C.postRefusal({ ...ok, item: 'vendor_contract' })!, /trade/);
  assert.match(C.postRefusal({ ...ok, item: 'sword', qty: 50 })!, /1 to 20/);
  assert.match(C.postRefusal({ ...ok, to: 'nowhere' })!, /town/);
  assert.match(C.postRefusal({ ...ok, mine: 3 })!, /3 contracts/);
  assert.match(C.postRefusal({ ...ok, here: 30 })!, /no room/);
  assert.equal(C.postRefusal({ ...ok, kind: 'hunt', mon: 'orc', n: 10 }), null);
  assert.match(C.postRefusal({ ...ok, kind: 'hunt', mon: 'dragon', n: 10 })!, /creature/);
  assert.match(C.postRefusal({ ...ok, kind: 'bounty', target: null })!, /No murderer/);
  assert.match(C.postRefusal({ ...ok, kind: 'bounty', target: { name: 'Blue', red: false, sameAccount: false } })!, /only be set on a red/);
  assert.match(C.postRefusal({ ...ok, kind: 'hunt', mon: 'constructor', n: 3 })!, /creature/);
  assert.equal(okMsg('contract', { op: 'post', at: 1, kind: 'constructor', reward: 100 }), false);
  assert.match(C.postRefusal({ ...ok, kind: 'bounty', target: { name: 'Me', red: true, sameAccount: true } })!, /own head/);
  assert.match(C.postRefusal({ ...ok, kind: 'bounty', reward: 60, target: { name: 'Red', red: true, sameAccount: false } })!, /from 100/);
  assert.equal(C.countIn([{ id: 'ore', qty: 30 }, { id: 'ore', qty: 5 }, { id: 'sword', qty: 1 }], 'ore'), 35);
  assert.equal(C.countIn([{ id: 'sword', qty: 1 }, { id: 'sword', qty: 1 }], 'sword'), 2);
  const nt = C.note('  a\u202e note '.repeat(20)); assert.ok(!/\u202e/.test(nt) && [...nt].length <= C.NOTE);
  const sp = (DATA as any).species, known = new Set<string>(Array.isArray(sp) ? sp.map((s: any) => s.id || s.type) : Object.keys(sp || {}));
  for (const id of C.HUNT_IDS) assert.ok(known.has(id), 'a hunt names a creature the world has: ' + id);
});

test('a delivery: the reward is held, the goods go to the poster, every gold piece accounted for', () => {
  const { w, out, ledger } = world();
  const { a: poster, k: mk } = at(w, 'Poster', 'mynoc'); bankGold(poster, 600); const before = goldOf(SF, poster.ch);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: mk.nid, kind: 'deliver', reward: 500, item: 'ore', qty: 40, to: 'vespar', note: 'Clean ore only' }), null);
  assert.equal(goldOf(SF, poster.ch), before - 525, 'the reward and a 25 gold fee');
  const B = w.contractsOf('realm'), c = B.contracts()[0];
  assert.equal(B.held(), 500); assert.equal(c.dirtyBy, poster.characterId); assert.ok(w.contractDue(poster.characterId));
  const e = (ledger as any).chars.get(poster.characterId).at(-1);
  assert.equal(e.op, 'contract.post'); assert.equal(e.category, 'contract_fee'); assert.equal(e.gold, -25); assert.deepEqual(e.moves, { [poster.characterId]: -525, [HOLDER]: 500 });
  /* the row: the world's own save does not carry an unsaved post; the poster's write does */
  assert.deepEqual(B.pack().r, []); assert.equal(B.pack(poster.characterId).r.length, 1); saved(w, poster.characterId); assert.equal(c.dirtyBy, null); assert.equal(B.pack().r.length, 1);
  /* the board in Vespar shows it; a deliverer with 45 ore hands in 40 */
  const { a: carrier, k: vk } = at(w, 'Carrier', 'vespar'); give(carrier, 'ore', 30); give(carrier, 'ore', 15);
  assert.equal(w.board(carrier.characterId, { op: 'read', at: vk.nid }), null);
  const v = lastBoard(out, carrier); assert.equal(v.contracts.length, 1); assert.equal(v.contracts[0].title, 'Wanted: 40 × Iron ore, to Vespar');
  assert.match(w.contract(carrier.characterId, { op: 'deliver', at: mk.nid, id: c.id })!, /no longer at the counter|There is no one/);
  assert.equal(w.contract(poster.characterId, { op: 'deliver', at: mk.nid, id: c.id }), 'You cannot fill your own contract.');
  const g0 = goldOf(SF, carrier.ch);
  assert.equal(w.contract(carrier.characterId, { op: 'deliver', at: vk.nid, id: c.id }), null);
  assert.equal(goldOf(SF, carrier.ch), g0 + 500); assert.equal(SF.count(carrier.ch.pack, 'ore'), 5);
  const parcels = B.parcels(poster.characterId); assert.equal(parcels.length, 1); assert.equal(C.countIn(parcels[0].goods, 'ore'), 40); assert.equal(B.held(), 0);
  assert.ok(w.contractDue(carrier.characterId)); assert.equal(B.pack().r.length, 1, 'others still write the contract as the database holds it');
  saved(w, carrier.characterId); assert.equal(B.pack().r.length, 1); assert.equal(B.pack().r[0].k, 'o');
  /* the poster collects the goods at any bank */
  assert.equal(w.contract(poster.characterId, { op: 'collect', at: mk.nid }), null);
  assert.equal(SF.count(poster.ch.bank, 'ore'), 40); assert.equal(B.parcels(poster.characterId).length, 0);
  assert.equal(w.contract(poster.characterId, { op: 'collect', at: mk.nid }), 'The bank keeps nothing for you.');
  /* gold: every move nets to the fee */
  const m = sums(ledger, [poster.characterId, carrier.characterId]); assert.equal(m[HOLDER], 0); assert.equal(m[poster.characterId] + m[carrier.characterId], -25);
});

test('a hunt counts only kills after it is taken, and is claimed at its own board; a taken hunt cannot be cancelled', () => {
  const { w, ledger } = world();
  const { a: poster, k: ab } = at(w, 'Poster', 'abeerdoom'); bankGold(poster, 1000);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: ab.nid, kind: 'hunt', reward: 200, mon: 'orc', n: 2 }), null);
  const B = w.contractsOf('realm'), c = B.contracts()[0]; saved(w, poster.characterId);
  const { a: hunter } = at(w, 'Hunter', 'abeerdoom');
  (w as any).contractKill(hunter, 'orc');
  assert.equal(w.contract(hunter.characterId, { op: 'claim', at: ab.nid, id: c.id }), 'You have not taken up that hunt.');
  assert.equal(w.contract(hunter.characterId, { op: 'take', at: ab.nid, id: c.id }), null);
  assert.equal(w.contract(poster.characterId, { op: 'cancel', at: ab.nid, id: c.id }), 'Someone has taken up that hunt. It stays until it is done or lapses.');
  (w as any).contractKill(hunter, 'troll'); (w as any).contractKill(hunter, 'orc');
  assert.equal(w.contract(hunter.characterId, { op: 'claim', at: ab.nid, id: c.id }), 'You have 1 of 2 orcs.');
  (w as any).contractKill(hunter, 'orc'); (w as any).contractKill(hunter, 'orc');
  const mynoc = goTo(w, hunter, 'mynoc');
  assert.equal(w.contract(hunter.characterId, { op: 'claim', at: mynoc.nid, id: c.id }), 'Claim it at the board in Abeerdoom.');
  goTo(w, hunter, 'abeerdoom'); const g0 = goldOf(SF, hunter.ch);
  assert.equal(w.contract(hunter.characterId, { op: 'claim', at: ab.nid, id: c.id }), null); assert.equal(goldOf(SF, hunter.ch), g0 + 200); assert.equal(B.held(), 0);
  assert.equal(w.contract(hunter.characterId, { op: 'claim', at: ab.nid, id: c.id }), 'That contract is gone from the board.');
  const m = sums(ledger, [poster.characterId, hunter.characterId]); assert.equal(m[HOLDER], 0); assert.equal(m[poster.characterId] + m[hunter.characterId], -10);
});

test('a bounty: only on a red in the realm, earned by another account\'s killing blow, collected at any bank', () => {
  const { w, ledger } = world();
  const { a: poster, k: q } = at(w, 'Poster', 'quay'); bankGold(poster, 2000);
  const shared = uid(); const { a: red } = at(w, 'Redhand', 'mynoc', shared); const { a: friend } = at(w, 'Alt', 'mynoc', shared);
  const reds = new Set<string>(); (w as any).notoOf = (x: Actor) => reds.has(x.characterId) ? 'murderer' : 'innocent';
  assert.match(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'bounty', reward: 500, target: 'Redhand' })!, /No murderer by that name/, 'the same answer as for someone not online');
  assert.match(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'bounty', reward: 500, target: 'Nobody' })!, /No murderer by that name/);
  reds.add(red.characterId);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'bounty', reward: 500, target: 'redhand' }), null);
  const B = w.contractsOf('realm'), c = B.contracts()[0]; assert.equal(c.target, red.characterId); saved(w, poster.characterId);
  /* the target's own account kills it: nothing */
  (w as any).die(red, 'Alt', friend); assert.equal(B.contracts().length, 1);
  red.ghost = false; red.hp = 50;
  /* a killer while the target is no longer red: nothing */
  const { a: hunter, k: mk } = at(w, 'Hunter', 'mynoc'); reds.delete(red.characterId); (w as any).die(red, 'Hunter', hunter); assert.equal(B.contracts().length, 1);
  red.ghost = false; red.hp = 50; reds.add(red.characterId);
  (w as any).die(red, 'Hunter', hunter);
  assert.equal(B.contracts().length, 0); const p = B.parcels(hunter.characterId); assert.equal(p.length, 1); assert.equal(p[0].gold, 500); assert.equal(p[0].why, 'bounty'); assert.equal(B.held(), 500);
  assert.equal(p[0].dirtyBy, null, 'a world change: the next row written carries it'); assert.equal(B.pack().r[0].k, 'o');
  const g0 = goldOf(SF, hunter.ch); assert.equal(w.contract(hunter.characterId, { op: 'collect', at: mk.nid }), null); assert.equal(goldOf(SF, hunter.ch), g0 + 500); assert.equal(B.held(), 0);
  const m = sums(ledger, [poster.characterId, hunter.characterId]); assert.equal(m[HOLDER], 0); assert.equal(m[poster.characterId] + m[hunter.characterId], -25);
});

test('a busy bounty is paid once its poster\'s write is in; lapsing and cancelling refund the reward, never the fee', () => {
  const { w, advance } = world();
  const { a: poster, k: q } = at(w, 'Poster', 'quay'); bankGold(poster, 5000);
  const { a: red } = at(w, 'Redhand', 'mynoc'); const { a: hunter } = at(w, 'Hunter', 'mynoc');
  (w as any).notoOf = (x: Actor) => x === red ? 'murderer' : 'innocent';
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'bounty', reward: 300, target: 'Redhand' }), null);
  const B = w.contractsOf('realm');
  (w as any).die(red, 'Hunter', hunter); assert.equal(B.contracts().length, 1, 'busy: still the poster\'s'); assert.equal(B.wins.length, 1);
  w.contractPulse('realm'); assert.equal(B.contracts().length, 1);
  saved(w, poster.characterId); w.contractPulse('realm');
  assert.equal(B.contracts().length, 0); assert.equal(B.parcels(hunter.characterId)[0].gold, 300);
  /* lapse */
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'deliver', reward: 100, item: 'fish', qty: 10, to: 'quay' }), null); saved(w, poster.characterId);
  advance(C.TTL_MS + 1000); w.contractPulse('realm');
  const lp = B.parcels(poster.characterId); assert.equal(lp.length, 1); assert.equal(lp[0].why, 'lapsed'); assert.equal(lp[0].gold, 100);
  /* cancel */
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'deliver', reward: 1000, item: 'fish', qty: 10, to: 'quay' }), null); saved(w, poster.characterId);
  const c = B.contracts()[0], g0 = goldOf(SF, poster.ch);
  const { a: other } = at(w, 'Other', 'quay'); assert.equal(w.contract(other.characterId, { op: 'cancel', at: q.nid, id: c.id }), 'Only the one who posted it may take a contract down.');
  assert.equal(w.contract(poster.characterId, { op: 'cancel', at: q.nid, id: c.id }), null); assert.equal(goldOf(SF, poster.ch), g0 + 1000);
});

test('one writer: a record a character is changing is busy for everyone else, and a failed command is put back whole', () => {
  const { w, ledger } = world();
  const { a: poster, k: q } = at(w, 'Poster', 'quay'); bankGold(poster, 700);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'deliver', reward: 200, item: 'fish', qty: 5, to: 'quay' }), null);
  const B = w.contractsOf('realm'), c = B.contracts()[0];
  const { a: carrier } = at(w, 'Carrier', 'quay'); give(carrier, 'fish', 5);
  assert.match(w.contract(carrier.characterId, { op: 'deliver', at: q.nid, id: c.id })!, /busy/);
  saved(w, poster.characterId);
  /* a command that throws after it moved everything: the row, the goods and the gold all come back */
  const g0 = goldOf(SF, carrier.ch), n0 = (ledger as any).chars.get(carrier.characterId)?.length || 0;
  const r = w.command(carrier.characterId, () => { const why = w.contract(carrier.characterId, { op: 'deliver', at: q.nid, id: c.id }); assert.equal(why, null); throw new Error('boom'); });
  assert.equal(r, COMMAND_UNDONE);
  assert.equal(goldOf(SF, carrier.ch), g0); assert.equal(SF.count(carrier.ch.pack, 'fish'), 5); assert.equal(B.contracts().length, 1); assert.equal(B.contracts()[0].dirtyBy, null);
  assert.equal(B.parcels(poster.characterId).length, 0); assert.equal((ledger as any).chars.get(carrier.characterId)?.length || 0, n0);
  /* and a failed write keeps the base: other writes still carry the contract as the database has it */
  assert.equal(w.contract(carrier.characterId, { op: 'deliver', at: q.nid, id: c.id }), null);
  B.pack(carrier.characterId); w.contractsFailed(carrier.characterId);
  assert.equal(B.pack().r.find((x: any) => x.k === 'c').id, c.id); assert.ok(w.contractDue(carrier.characterId));
  saved(w, carrier.characterId); assert.equal(B.pack(carrier.characterId).r.length, 1); saved(w, carrier.characterId);
  assert.equal(B.pack().r.length, 1); assert.equal(B.pack().r[0].k, 'o');
});

test('the saved row: round trip, malformed records kept untouched (their gold still counted), an unreadable row frozen', () => {
  const { w } = world();
  const { a: poster, k: q } = at(w, 'Poster', 'quay'); bankGold(poster, 2000); give(poster, 'fish', 9);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'hunt', reward: 100, mon: 'rat', n: 3 }), null);
  saved(w, poster.characterId);
  const B = w.contractsOf('realm'), row = JSON.parse(JSON.stringify(B.pack()));
  const bad = { k: 'c', id: uid(), ki: 'hunt', tw: 'quay', o: uid(), a: uid(), by: 'X', at: 0, x: 1, g: 70, f: 10, nt: '', m: 'dragon', n: 3 };
  row.r.push(bad, { k: 'o', id: 'nope', g: 5 });
  const u = unpackContracts(row, SF); assert.equal(u.records.length, 1); assert.equal(u.kept.length, 2);
  const sys = contractsSystem({ book: () => w.contractsOf('realm'), restore: d => w.restoreContracts('realm', d), freeze: d => w.freezeContracts('realm', d), pulse: () => w.contractPulse('realm') });
  sys.restore({ version: 1, data: row }); const B2 = w.contractsOf('realm');
  assert.equal(B2.contracts().length, 1); assert.equal(B2.pack().r.length, 3, 'kept records are written back');
  sys.restore({ version: 2, data: { r: 'x' } }); assert.deepEqual(B2.pack(), { r: 'x' } as any);
  assert.match(w.contract(poster.characterId, { op: 'collect', at: q.nid })!, /closed/);
  assert.ok(new ContractBook('x').roomy());
});

test('QA-011 (#492): a persistent item id met twice in the saved row (one parcel, two parcels) is kept aside, never collected twice or reissued', () => {
  const { w } = world();
  const { a: owner, k: q } = at(w, 'Owner', 'quay'), me = owner.characterId, acct = owner.accountId;
  const X = uid(), Y = uid(), Z = uid();
  const parcel = (it: any[], g = 0) => ({ k: 'o', id: uid(), o: me, a: acct, g, it, y: 'goods', s: 'Wanted: swords', at: 1 });
  const sword = (s: string) => ({ s, d: 'sword', n: 1 });
  /* one parcel holding the same non-stackable sword id twice; then a second parcel repeating an id an earlier one holds */
  const one = parcel([sword(X), sword(X)], 30), clean = parcel([sword(Y)], 20), two = parcel([sword(Y), sword(Z)], 40);
  const row = { r: [one, clean, two] };
  const u = unpackContracts(JSON.parse(JSON.stringify(row)), SF);
  assert.deepEqual(u.records.map(r => r.id), [clean.id], 'only the parcel whose ids are all unique is restored');
  assert.deepEqual(u.kept, [{ ...one, dup: 1 }, { ...two, dup: 1 }], 'both parcels repeating an id are kept aside whole, marked');
  assert.deepEqual(u.why, ['item id used twice', 'item id used twice']);
  /* kept parcels are written back with their goods and gold (nothing deleted, the audit still counts the gold) and never handed out */
  const sys = contractsSystem({ book: () => w.contractsOf('realm'), restore: d => w.restoreContracts('realm', d), freeze: d => w.freezeContracts('realm', d), pulse: () => w.contractPulse('realm') });
  sys.restore({ version: 1, data: JSON.parse(JSON.stringify(row)) }); const B = w.contractsOf('realm');
  assert.equal(B.pack().r.reduce((n: number, x: any) => n + x.g, 0), 90, 'all their gold is still in the row');
  const had = new Set(allItems(owner.ch).map((i: any) => i.sid)), dups0 = INTEGRITY.dupIds;
  assert.equal(w.contract(me, { op: 'collect', at: q.nid }), null);
  const swords = allItems(owner.ch).filter((i: any) => i.id === 'sword' && !had.has(i.sid));
  assert.deepEqual(swords.map((i: any) => i.sid), [Y], 'one sword per stored id: nothing duplicated, nothing reissued');
  assert.equal(INTEGRITY.dupIds, dups0, 'no duplicate id reached the character');
  saved(w, me);   // the collector's write commits
  /* restart after the collection: Y is now only in the character, so the second parcel would look clean; its mark keeps it aside */
  const after = JSON.parse(JSON.stringify(B.pack())); assert.deepEqual(after.r, [{ ...one, dup: 1 }, { ...two, dup: 1 }]);
  sys.restore({ version: 1, data: after });
  assert.equal(w.contractsOf('realm').parcels(me).length, 0, 'a kept parcel stays aside on every later restart');
  assert.equal(w.contract(me, { op: 'collect', at: q.nid }), 'The bank keeps nothing for you.');
  assert.equal(allItems(owner.ch).filter((i: any) => i.sid === Y).length, 1, 'Y was handed out once, across restarts');
});

test('review fixes: a lapsed parcel collected stays in every other write until the collection commits; notes of 80 emoji survive a restart; the bank keeps at most 20 lots a character', () => {
  const { w, advance } = world();
  const { a: poster, k: q } = at(w, 'Poster', 'quay'); bankGold(poster, 100_000);
  assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'hunt', reward: 400, mon: 'rat', n: 2, note: '🐀'.repeat(90) }), null); saved(w, poster.characterId);
  const B = w.contractsOf('realm'), row = JSON.parse(JSON.stringify(B.pack())); assert.equal(unpackContracts(row, SF).records.length, 1, 'the emoji note reads back');
  advance(C.TTL_MS + 1); w.contractPulse('realm'); assert.equal(B.parcels(poster.characterId).length, 1);
  assert.equal(w.contract(poster.characterId, { op: 'collect', at: q.nid }), null);
  const other = B.pack('someone-else').r; assert.equal(other.length, 1); assert.equal(other[0].g, 400, 'the gold is in every write but the collector\'s');
  assert.equal(B.pack(poster.characterId).r.length, 0); w.contractsSaved(poster.characterId); assert.equal(B.pack().r.length, 0);
  /* parcel cap: twenty lapsed lots, then no more posts until collected */
  for (let i = 0; i < C.PARCELS_MAX; i++) { (w as any).contractClock.clear(); assert.equal(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'hunt', reward: 50, mon: 'rat', n: 1 }), null); saved(w, poster.characterId); advance(C.TTL_MS + 1); w.contractPulse('realm'); }
  assert.equal(B.parcels(poster.characterId).length, C.PARCELS_MAX);
  assert.match(w.contract(poster.characterId, { op: 'post', at: q.nid, kind: 'hunt', reward: 50, mon: 'rat', n: 1 })!, /Collect it first/);
});

test('protocol: contract messages', () => {
  const at = 5, id = uid();
  assert.ok(okMsg('contract', { op: 'post', at, kind: 'deliver', reward: 500, item: 'ore', qty: 10, to: 'mynoc', note: 'hi' }));
  assert.ok(okMsg('contract', { op: 'post', at, kind: 'hunt', reward: 500, mon: 'orc', n: 10 }));
  assert.ok(okMsg('contract', { op: 'post', at, kind: 'bounty', reward: 500, target: 'Redhand' }));
  assert.ok(okMsg('contract', { op: 'deliver', at, id })); assert.ok(okMsg('contract', { op: 'collect', at }));
  assert.equal(okMsg('contract', { op: 'post', at, kind: 'hunt', reward: 500, mon: 'orc' }), false);
  assert.equal(okMsg('contract', { op: 'post', at, kind: 'bounty', reward: 500, target: 'Red', item: 'ore' }), false);
  assert.equal(okMsg('contract', { op: 'post', at, kind: 'deliver', reward: 1.5, item: 'ore', qty: 1, to: 'mynoc' }), false);
  assert.equal(okMsg('contract', { op: 'cancel', at, id: 'x' }), false);
  assert.equal(okMsg('contract', { op: 'collect', at, id }), false);
  assert.equal(okMsg('contract', { op: 'steal', at }), false);
});
