/* Gold sinks (2026-12-12, docs/design/GOLD_SINKS.md): paid repairs at a keeper who works the piece's craft (SF.NPC_REPAIR), the
   offline Repair tab online as counter { op: 'repair', item }: the price, the refusals, the journal's 'repair' sink, the purse. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { PURSES } from '../../../server/src/world/purses';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function fighter() {
  const v = R.validateCreation({ name: 'Mendy', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function beside(who: string) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(() => CLOCK_EPOCH_MS); w.ledger = L;
  w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.name === who)!; const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const ch = fighter(), name = 'Mendy';
  const a = w.add({ characterId: name, accountId: 'acc', realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch }).actor;
  a.s.x = p.x; a.s.y = p.y; return { w, a, k, L, out };
}
const give = (a: Actor, id: string, extra: any) => { const it = SF.newItem(id, 1, Object.assign({ sid: '00000000-0000-4000-9000-' + String(++n).padStart(12, '0') }, extra)); a.ch.pack.items.push(it); return it; };

test('the rule: crafting keepers mend their own craft, at the condition missing × list price, at least a floor', () => {
  assert.ok(SF.npcRepairs('armourer', { id: 'plate_chest' }) && SF.npcRepairs('smith', { id: 'sword' }) && SF.npcRepairs('tailor', { id: 'leather_tunic' }) && SF.npcRepairs('fletcher', { id: 'shortbow' }));
  assert.ok(!SF.npcRepairs('armourer', { id: 'shortbow' }) && !SF.npcRepairs('tailor', { id: 'plate_chest' }) && !SF.npcRepairs('innkeeper', { id: 'sword' }) && !SF.npcRepairs('smith', { id: 'bandage' }));
  const R0 = SF.NPC_REPAIR, cost = (id: string, cond: number) => SF.npcRepairCost({ id, cond, maxc: 100 });
  assert.equal(cost('plate_chest', 40), Math.ceil(60 * Math.max(R0.minPerPoint, SF.basePrice('plate_chest') * R0.perPoint)));
  assert.equal(cost('dagger', 99), R0.min, 'never under the floor');
  assert.ok(cost('plate_chest', 0) > cost('plate_chest', 50), 'more wear, more gold');
  assert.ok(P.COUNTER_OPS.includes('repair'));
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p })).ok;
  assert.ok(ok({ op: 'repair', at: 3, item: '11111111-1111-4111-8111-111111111111' }));
  assert.equal(ok({ op: 'repair', at: 3, item: 'sword' }), false);
});

test('online: a paid repair at the armourer mends the piece, takes the gold, fills the purse and is journaled as a repair sink', () => {
  const { w, a, k, L } = beside('Edric Mailwright, armourer');
  const it = give(a, 'plate_chest', { cond: 40, maxc: 100 }), price = SF.npcRepairCost(it), g0 = SF.count(a.ch.pack, 'gold');
  const purse = w.pursesOf('realm')!.of(k.post.key), p0 = purse.g;
  assert.ok(g0 >= price, 'a new character can pay for one repair');
  assert.equal(w.counter('Mendy', { op: 'repair', at: k.nid, item: it.sid }), null);
  assert.ok(it.cond >= 97 && it.cond === it.maxc, 'mended to its (perhaps lowered) maximum');
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 - price);
  assert.equal(purse.g, Math.min(PURSES.cap, p0 + price), 'the price goes into the keeper\'s purse, up to its cap (D-03)');
  const rows = L.takeCharacter('Mendy').filter(e => e.op === 'counter.repair');
  assert.equal(rows.length, 1); assert.equal(rows[0].category, 'repair'); assert.equal(rows[0].gold, -price); assert.deepEqual(rows[0].moves, { Mendy: -price });
});

test('online: refusals take nothing (wrong craft, nothing to mend, too worn, too poor, not a crafting keeper)', () => {
  const { w, a, k } = beside('Edric Mailwright, armourer');
  const bow = give(a, 'shortbow', { cond: 10, maxc: 100 }), whole = give(a, 'plate_helm', { cond: 100, maxc: 100 }), done = give(a, 'plate_arms', { cond: 5, maxc: 41, omax: 100 });
  const g0 = SF.count(a.ch.pack, 'gold');
  assert.match(w.counter('Mendy', { op: 'repair', at: k.nid, item: bow.sid })!, /not my trade/);
  assert.match(w.counter('Mendy', { op: 'repair', at: k.nid, item: whole.sid })!, /full condition/);
  assert.match(w.counter('Mendy', { op: 'repair', at: k.nid, item: done.sid })!, /too worn/);
  const dear = give(a, 'plate_leggings', { cond: 0, maxc: 100 }); SF.removeQty(a.ch.pack, 'gold', g0); SF.addItem(a.ch.pack, SF.newItem('gold', 1));
  assert.match(w.counter('Mendy', { op: 'repair', at: k.nid, item: dear.sid })!, /costs \d+ gold/);
  assert.equal(dear.cond, 0);
  const inn = beside('Gus, provisioner'); const s = give(inn.a, 'sword', { cond: 10, maxc: 100 });
  assert.match(inn.w.counter('Mendy', { op: 'repair', at: inn.k.nid, item: s.sid })!, /mends nothing/);
});
