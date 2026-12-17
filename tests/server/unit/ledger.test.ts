/* MP-02-04 (server/src/world/ledger.ts) on the in-memory world store: every economic transaction is one journal entry with its
   own id. A character's entries wait for that character's write; the ground's own (loot, decay) are written with the ground
   row that holds them and given back when that write fails. Conservation: after any mix of drops, takes, purchases, sales,
   bank moves, lessons, kills and decay, the entries explain every holder's gold exactly, and their sum is the supply. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, GROUND, goldOf, goldIn, type Entry } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
const ctx = MV.ctxFor(SF, ch());
const GUS = ECO.posts.find(p => p.name === 'Gus, provisioner')!;
const BANK = ECO.posts.find(p => p.kind === 'bank' && Math.hypot(p.x - GUS.x, p.y - GUS.y) < 60) || ECO.posts.find(p => p.kind === 'bank')!;
const near = (p: { x: number; y: number }) => COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!;

async function server(store = new MemoryWorldStore(), clock = { ms: NOON }) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const living = new Living(w, store, { now: () => clock.ms, log: () => {} });
  const ledger = new Ledger(() => clock.ms); w.ledger = ledger; living.ledger = ledger;
  await living.boot([REALM]);
  return { w, living, ledger, store, clock };
}
const join = (w: World, name: string, at: { x: number; y: number }) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: at, stam: ctx.stamMax, ctx, ch: ch() }).actor;
const keeper = (w: World, post: { key: string }) => [...w.keepers.values()].find(k => k.post.key === post.key)!;
const groundGold = (w: World) => { let g = 0; for (const r of w.remains.values()) g += goldIn(r.cont.items); return g; };
/* the journal folded: gold per holder and the supply */
function fold(list: Entry[]) {
  const by: Record<string, number> = {}; let supply = 0;
  for (const e of list) { supply += e.gold; for (const k of Object.keys(e.moves)) by[k] = (by[k] || 0) + e.moves[k]; }
  return { by, supply };
}

test('loot is a source and decay a sink, written with the ground row that holds them; a failed world save gives them back', async () => {
  const S = await server(); const w = S.w as any;
  w.creatureRemains(REALM, 'boar', { n: 'a boar', loot: {}, purse: [7, 7] }, GUS.x + 3, GUS.y, 0, 'Tess');
  assert.deepEqual(S.ledger.pending(), { characters: 0, ground: 1 });
  S.store.failSave = true; await S.living.save();
  assert.equal(S.store.journal.length, 0); assert.deepEqual(S.ledger.pending(), { characters: 0, ground: 1 }, 'given back');
  S.store.failSave = false; await S.living.save();
  assert.equal(S.store.journal.length, 1); const loot = S.store.journal[0];
  assert.equal(loot.op, 'loot'); assert.equal(loot.category, 'loot'); assert.equal(loot.gold, 7); assert.deepEqual(loot.moves, { [GROUND]: 7 });
  assert.match(loot.tx, /^[0-9a-f-]{36}$/);
  await S.living.save(); assert.equal(S.store.journal.length, 1, 'written once');
  for (const r of w.remains.values()) r.expires = 0;   // let it rot
  w.decayStep(); await S.living.save();
  const decay = S.store.journal[1]; assert.equal(decay.op, 'decay'); assert.equal(decay.gold, -7); assert.deepEqual(decay.moves, { [GROUND]: -7 });
  assert.equal(fold(S.store.journal).supply, 0);
});

test('item commands: one entry per command that changed something, gold moving between the character and the ground, with the retry key', async () => {
  const S = await server(); const a = join(S.w, 'Tess', near(GUS)); const g0 = goldOf(SF, a.ch);
  const coins = a.ch.pack.items.find((i: any) => i.id === 'gold');
  S.ledger.context = { req: 'k'.repeat(20) };
  assert.equal(S.w.item('Tess', { op: 'drop', item: coins.sid, qty: 12 }), null);
  S.ledger.context = { req: 'short' };
  assert.notEqual(S.w.item('Tess', { op: 'drop', item: crypto.randomUUID() }), null, 'refused');
  S.ledger.context = null;
  const list = S.ledger.takeCharacter('Tess'); assert.equal(list.length, 1, 'the refused command recorded nothing');
  const drop = list[0]; assert.equal(drop.op, 'item.drop'); assert.equal(drop.gold, 0); assert.equal(drop.category, null);
  assert.deepEqual(drop.moves, { Tess: -12, [GROUND]: 12 }); assert.equal(drop.req, 'k'.repeat(20)); assert.equal(drop.items[0].qty, 12);
  const pile = [...S.w.remains.values()].find(r => r.pile)!;
  S.w.settledUpTo('Tess', S.w.mark());
  assert.equal(S.w.item('Tess', { op: 'take', from: pile.nid, item: pile.cont.items[0].sid, qty: 5 }), null);
  const take = S.ledger.takeCharacter('Tess')[0]; assert.equal(take.op, 'item.take'); assert.deepEqual(take.moves, { Tess: 5, [GROUND]: -5 }); assert.equal(take.req, null, 'a short id is not a retry key');
  assert.equal(goldOf(SF, a.ch), g0 - 7);
});

test('counters: a purchase is a sink, a sale a source, the bank moves gold within the character', async () => {
  const S = await server(); const a = join(S.w, 'Tess', near(GUS)); const gus = keeper(S.w, GUS);
  const g0 = goldOf(SF, a.ch);
  assert.equal(S.w.counter('Tess', { op: 'buy', at: gus.nid, itemDef: 'bandage', qty: 3 }), null);
  const band = a.ch.pack.items.find((i: any) => i.id === 'bandage');
  assert.equal(S.w.counter('Tess', { op: 'sell', at: gus.nid, item: band.sid, qty: 2 }), null);
  assert.equal(S.w.counter('Tess', { op: 'open', at: gus.nid }), null);
  assert.notEqual(S.w.counter('Tess', { op: 'buy', at: gus.nid, itemDef: 'plate_chest' }), null);
  const [buy, sell, ...rest] = S.ledger.takeCharacter('Tess'); assert.equal(rest.length, 0, 'open and refusals record nothing');
  assert.equal(buy.category, 'shop_buy'); assert.equal(buy.gold, -SF.PRICES.bandage * 3); assert.deepEqual(buy.items, [{ def: 'bandage', qty: 3, to: 'Tess' }]);
  const each = Math.max(1, Math.floor(SF.PRICES.bandage * .4));
  assert.equal(sell.category, 'shop_sell'); assert.equal(sell.gold, SF.lotGold(band, 2, each)); assert.ok(sell.gold >= 1);   // GP-01: bandages are sold by the lot assert.equal(sell.detail.keeper, GUS.key);
  assert.equal(goldOf(SF, a.ch), g0 + buy.gold + sell.gold);
  /* the bank */
  const b = join(S.w, 'Bea', near(BANK)); const bank = keeper(S.w, BANK);
  assert.equal(S.w.counter('Bea', { op: 'depositgold', at: bank.nid }), null);
  const dep = S.ledger.takeCharacter('Bea')[0]; assert.equal(dep.gold, 0); assert.equal(dep.category, null); assert.deepEqual(dep.moves, {});
  assert.ok((dep.detail.bank as number) > 0 && dep.detail.pack === -(dep.detail.bank as number));
  void b;
});

test('conservation: after a random mix of everything, the journal explains every holder\'s gold and its sum is the supply', async () => {
  const S = await server(); const w = S.w as any; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const names = ['Ann', 'Bob', 'Cid']; for (const n of names) join(S.w, n, near(GUS));
  const gus = keeper(S.w, GUS);
  /* the opening: what exists before the journal */
  const all: Entry[] = [S.ledger.entry({ realm: REALM, op: 'opening', category: 'opening', gold: names.reduce((s, n) => s + goldOf(SF, S.w.actors.get(n)!.ch), 0), moves: Object.fromEntries(names.map(n => [n, goldOf(SF, S.w.actors.get(n)!.ch)])) })];
  const save = async () => { for (const n of names) all.push(...S.ledger.takeCharacter(n)); for (const r of [...w.remains.values()]) if (r.cont.items.length) for (const it of r.cont.items) S.w.settling.delete(it.sid); await S.living.save(); };
  for (let i = 0; i < 400; i++) {
    const n = names[Math.floor(rnd() * names.length)], a = S.w.actors.get(n)!, x = rnd();
    const coins = a.ch.pack.items.find((it: any) => it.id === 'gold'), piles = [...w.remains.values()].filter((r: any) => r.realmId === REALM);
    if (x < .2 && coins) S.w.item(n, { op: 'drop', item: coins.sid, qty: 1 + Math.floor(rnd() * Math.min(coins.qty, 30)) });
    else if (x < .4 && piles.length) { const r = piles[Math.floor(rnd() * piles.length)]; for (const it of r.cont.items) S.w.settling.delete(it.sid); a.s.x = r.s.x; a.s.y = r.s.y; S.w.item(n, { op: 'takeall', from: r.nid }); a.s.x = gus.s.x; a.s.y = gus.s.y + 1.2; }
    else if (x < .5) S.w.counter(n, { op: 'buy', at: gus.nid, itemDef: 'bandage', qty: 1 + Math.floor(rnd() * 4) });
    else if (x < .6) { const b = a.ch.pack.items.find((it: any) => it.id === 'bandage'); if (b) S.w.counter(n, { op: 'sell', at: gus.nid, item: b.sid, qty: b.qty }); }   // GP-01: by the lot
    else if (x < .7) w.creatureRemains(REALM, 'boar', { n: 'a boar', loot: {}, purse: [1, 20] }, a.s.x + 1, a.s.y, 0, n);
    else if (x < .75) { for (const r of piles) if (rnd() < .5) r.expires = 0; w.decayStep(); }
    else if (x < .8) await save();
  }
  await save();
  all.push(...S.store.journal);
  const f = fold(all);
  for (const n of names) assert.equal(f.by[n] || 0, goldOf(SF, S.w.actors.get(n)!.ch), n + '\'s gold is what the journal says');
  assert.equal(f.by[GROUND] || 0, groundGold(S.w), 'the ground\'s gold is what the journal says');
  assert.equal(f.supply, names.reduce((s, n) => s + goldOf(SF, S.w.actors.get(n)!.ch), 0) + groundGold(S.w), 'the supply is all the gold there is');
  const cats = new Set(all.map(e => e.category)); for (const c of ['loot', 'decay', 'shop_buy', 'shop_sell']) assert.ok(cats.has(c as any), 'saw ' + c);
  assert.equal(new Set(all.map(e => e.tx)).size, all.length, 'every transaction id once');
});

test('a body that decays before its owner\'s death is written leaves from the owner\'s own list, after the death entry', async () => {
  const S = await server(); const w = S.w as any; S.w.setTransitTracking(true);
  const open = (() => { const pop = S.w.populations.get(REALM)!; for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) { const ang = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, GUS.x + Math.cos(ang) * r, GUS.y + Math.sin(ang) * r, 2); if (q && !pop.prot(q.x, q.y)) return q; } throw new Error('no open ground'); })();
  const a = join(S.w, 'Tess', open); const g = goldOf(SF, a.ch);
  w.die(a, 'a test');
  const body = [...w.remains.values()].find((r: any) => r.owner === 'Tess'); assert.ok(body);
  body.expires = 0; w.decayStep();
  const list = S.ledger.takeCharacter('Tess'); assert.deepEqual(list.map(e => e.op), ['death', 'decay']);
  assert.deepEqual(list[0].moves, { Tess: -g, [GROUND]: g }); assert.deepEqual(list[1].moves, { [GROUND]: -g }); assert.equal(list[1].gold, -g);
  assert.deepEqual(S.ledger.pending(), { characters: 0, ground: 0 }, 'nothing on the ground\'s own list');
});
