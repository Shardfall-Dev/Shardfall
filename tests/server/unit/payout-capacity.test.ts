/* QA launch 2026-12-17, the rest of finding 3 (stacked on #623, SF.PAYOUT_OVERFLOW in src/equipment.js): every other place the server
   paid gold into the backpack with no carrying check. A character at the limit who takes the money ends past it. Policy 'bank' (the
   default): the coins that fit go in the backpack, the rest into the bank, nothing lost; 'refuse': the action is refused with
   nothing moved. Paths here: the architect's deed buy-back, the shipwright's ship-deed buy-back, a dungeon hoard, begging. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import HS = require('../../../shared/housing');
import SHX = require('../../../shared/ships');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { FIX } from '../../../server/src/world/fixtures';
import { SHIPWRIGHT } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';
import { questBook, claim } from '../../../server/src/world/quests';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const EQ = SF.EQ;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
function trader(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 50, dex: 20, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['begging', 20]], town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  for (const s in ch.equip) ch.equip[s] = null; ch.skills.begging.v = 1000; return ch;   // empty equipment, as in the report
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(); w.ledger = L; w.openRealm('realm', false); return { w, out, L };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = trader(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const room = (ch: any) => EQ.capFor(ch).kg - SF.containerKg(ch.pack);   // kg left before the limit (negative: past it)
function fillToLimit(a: Actor) { const c = EQ.goldRoom(a.ch); if (c > 0) SF.addItem(a.ch.pack, SF.newItem('gold', c, null)); assert.ok(room(a.ch) >= -1e-9 && room(a.ch) < SF.ITEMS.gold.kg, 'at the limit: ' + room(a.ch)); }
const policy = (p: string, f: () => void) => { const was = SF.PAYOUT_OVERFLOW; SF.PAYOUT_OVERFLOW = p; try { f(); } finally { SF.PAYOUT_OVERFLOW = was; } };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);

test("the architect's deed buy-back at the limit: whole price, within the limit (bank takes the overflow); 'refuse' keeps the deed", () => {
  const plan = Object.keys(HS.PLANS).find(p => HS.buyBack(p) && SF.ITEMS[HS.deedId(p)])!; assert.ok(plan); const back = HS.buyBack(plan) as number;
  const go = (pol: string) => policy(pol, () => {
    const { w, L } = world(); w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.role === 'architect')!; assert.ok(k, 'an architect keeps a counter');
    const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; const a = join(w, 'Heavy', p.x, p.y);
    const deed = SF.newItem(HS.deedId(plan), 1, null); SF.addItem(a.ch.pack, deed, { kg: 1e9 }); stamp(SF, allItems(a.ch)); fillToLimit(a); w.inventoryChanged(a, false); L.takeCharacter('Heavy');
    const all0 = goldOf(SF, a.ch), bank0 = SF.count(a.ch.bank, 'gold'), res = w.counter('Heavy', { op: 'sell', at: k.nid, item: deed.sid });
    if (pol === 'bank') {
      assert.equal(res, null); assert.ok(!a.ch.pack.items.includes(deed), 'sold');
      assert.ok(room(a.ch) >= -1e-9, 'never past the limit: ' + room(a.ch) + ' kg'); assert.equal(goldOf(SF, a.ch) - all0, back, 'the whole price arrived');
      assert.ok(SF.count(a.ch.bank, 'gold') - bank0 > 0, 'the coins that did not fit are in the bank');
    } else { assert.match(res!, /could not carry that much gold/); assert.ok(a.ch.pack.items.includes(deed), 'the deed stays'); assert.equal(goldOf(SF, a.ch), all0); }
  });
  go('bank'); go('refuse');
});

test("the shipwright's ship-deed buy-back at the limit: whole price, within the limit; 'refuse' keeps the deed", () => {
  const spot = (() => { for (let r = 2; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.floor(SHIPWRIGHT.x) + dx + .5, y = Math.floor(SHIPWRIGHT.y) + dy + .5; if (stand(x, y)) return { x, y }; } throw new Error('no shore'); })();
  const go = (pol: string) => policy(pol, () => {
    const { w } = world(); const k = [...w.keepers.values()].find(x => x.post.key === SHIPWRIGHT.key)!; assert.ok(k);
    const a = join(w, 'Mate', spot.x, spot.y); a.s.x = k.s.x + 1; a.s.y = k.s.y;
    const deed = SF.newItem('shipdeed_sloop', 1, null); SF.addItem(a.ch.pack, deed, { kg: 1e9 }); stamp(SF, allItems(a.ch)); fillToLimit(a); w.inventoryChanged(a, false);
    const sloop = SHX.kind('sloop'); assert.ok(sloop, 'the sloop is a ship kind');
    const price = Math.floor(sloop.price * SHX.BUY_BACK), all0 = goldOf(SF, a.ch), res = w.counter('Mate', { op: 'sell', at: k.nid, item: deed.sid });
    if (pol === 'bank') { assert.equal(res, null); assert.ok(room(a.ch) >= -1e-9, 'never past the limit: ' + room(a.ch)); assert.equal(goldOf(SF, a.ch) - all0, price); assert.ok(SF.count(a.ch.bank, 'gold') > 0); }
    else { assert.match(res!, /could not carry that much gold/); assert.ok(a.ch.pack.items.includes(deed)); assert.equal(goldOf(SF, a.ch), all0); }
  });
  go('bank'); go('refuse');
});

test("a dungeon hoard at the limit: the gold is whole, within the limit, under either policy", () => {
  const FX = RES.fixtures.list, i = FX.findIndex((f: any) => f[0] === 'hoard' && f[3] === 'gm2'), f = FX[i]; assert.ok(i >= 0);
  const r = FIX.reach[f[0] as keyof typeof FIX.reach] - .2; let at: { x: number; y: number } | null = null;
  for (let k = 0; k < 64 && !at; k++) { const ang = k * .39, d = .6 + (k % 4) * .3; if (d > r) continue; const x = f[1] + Math.cos(ang) * d, y = f[2] + Math.sin(ang) * d; if (COL.canStand(T.world, x, y)) at = { x, y }; } assert.ok(at);
  const go = (pol: string) => policy(pol, () => {   // found gold is never refused for weight: the overflow goes to the bank under either policy
    const { w } = world(); (w as any).crng = () => .99; const a = join(w, 'Looter', at!.x, at!.y); fillToLimit(a); w.inventoryChanged(a, false);
    const all0 = goldOf(SF, a.ch), res = w.fixture('Looter', i);
    assert.equal(res, null); assert.ok(goldOf(SF, a.ch) > all0, 'paid'); assert.ok(room(a.ch) >= -1e-9, 'never past the limit: ' + room(a.ch)); assert.ok(SF.count(a.ch.bank, 'gold') > 0);

  });
  go('bank'); go('refuse');
});

test("begging at the limit: the alms are whole, within the limit", () => {
  const { w, out } = world(); const f = w.folk.get('realm')!.list[0]; const a = join(w, 'Beggar', f.s.x, f.s.y); a.s.x = f.s.x; a.s.y = f.s.y; fillToLimit(a); w.inventoryChanged(a, false);
  const all0 = goldOf(SF, a.ch); assert.equal(w.lore('Beggar', { op: 'beg', nid: f.nid }), null);
  const l = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'lore').map(m => m[2]).at(-1); assert.equal(l.ok, true, JSON.stringify(l));
  assert.equal(goldOf(SF, a.ch) - all0, l.gold, 'every coin arrived'); assert.ok(room(a.ch) >= -1e-9, 'never past the limit: ' + room(a.ch));
});

test("a quest purse at the limit: the claim is never blocked by weight and never carries past the limit (the rest goes to the bank)", () => {
  const B = questBook(RES.quests)!, d = B.byId.get('ML1')!; assert.ok(d && d.reward.gold > 0 && d.reward.items.length === 0);
  const clone = { ...d, steps: [] as any[] }; B.byId.set('TQ', clone as any);   // a purse-only quest with its work already done
  try {
    for (const pol of ['bank', 'refuse']) policy(pol, () => {
      const ch = trader('Heroine'); ch.quests = { TQ: { s: 'active', p: [], at: 1 } }; SF.addItem(ch.pack, SF.newItem('gold', EQ.goldRoom(ch), null));
      assert.ok(room(ch) >= -1e-9 && room(ch) < SF.ITEMS.gold.kg); const all0 = SF.count(ch.pack, 'gold') + SF.count(ch.bank, 'gold');
      const r = claim(SF, B, ch, 'TQ'); assert.ok(r.ok, JSON.stringify(r));
      assert.equal(SF.count(ch.pack, 'gold') + SF.count(ch.bank, 'gold') - all0, d.reward.gold, 'the whole purse'); assert.ok(room(ch) >= -1e-9, 'never past the limit: ' + room(ch));
      assert.equal(SF.count(ch.bank, 'gold') >= d.reward.gold, true, 'the overflow is in the bank'); assert.equal(ch.quests.TQ.s, 'done');
    });
  } finally { B.byId.delete('TQ'); }
});
