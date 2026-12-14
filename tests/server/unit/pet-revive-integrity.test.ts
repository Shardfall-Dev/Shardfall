/* QA-019 (issue #492): a bonded pet's spirit called back online (server/src/world/world.ts reviveStart / reviveStep) under faults
   between its stages: no room to stand, a throw while placing it, a crash before or after the write, a dropped connection, a
   character that leaves and comes back, a repeated request. Never two live pets, never a lost spirit; a bandage is used only by a
   real attempt. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { cleanRows } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const B = SF.SK.BOND; const DAY = SF.SK.STABLE.DAY;
let n = 0;
function tamer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const petNews = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'pet').map(m => m[2]);
const ghosts = (a: Actor) => (a.pets || []).filter(r => r.gh === 1);

/* a tamer in the wild with a bonded rat that has just died: its spirit row (gh: 1) and two bandages, 90/90 Veterinary and Lore */
function scene() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  const led = new Ledger(); w.ledger = led; let clock = 1_000 * DAY; w.wallNow = () => clock;
  const p = w.population('realm', false)!;
  const sp0 = spawner('rat'); let W: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !W; r++) for (let dx = -r; dx <= r && !W; dx++) for (const dy of [-r, r]) { const x = sp0.x + dx, y = sp0.y + dy; let ok = true;
    for (let i = 0; i <= 10; i++) if (!p.stand(x + i * .6, y) || !p.los(x, y, x + i * .6, y)) ok = false; if (ok) { W = { x, y }; break; } }
  assert.ok(W, 'room in the wild');
  const join = (pets?: unknown, ch = tamer('Dorna')) => {
    const a = w.add({ characterId: 'Dorna', accountId: 'acc-Dorna', realmId: 'realm', info: { characterId: 'Dorna', name: 'Dorna', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: W!.x, y: W!.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
    a.s.x = W!.x; a.s.y = W!.y; a.viewing = true; return a;
  };
  const a = join(); setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 90); setSkill(a, 'veterinary', 90);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'bandage');
  const rat = p.spawnAt(sp0.key, W!.x + 1.5, W!.y) as Creature; assert.ok(rat);
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: rat.nid }), null); ticks(w, SF.TAME.time + .2); }); assert.ok(rat.pet, 'tamed');
  rat.pet!.bonded = true; (w as any).petHurt(rat, 9999, null);
  assert.equal(w.livePets(a).length, 0); assert.equal(ghosts(a).length, 1, 'its spirit');
  give(a, 'bandage', 2); fixRng(w, .1);
  return { w, out, led, p, a, join, tick: (ms: number) => { clock += ms; } };
}
/* the invariant every fault must keep: the spirit is either still a spirit or exactly one live, bonded pet, never both, never none */
function oneRat(w: World, a: Actor) {
  const live = w.livePets(a), spirits = ghosts(a);
  assert.equal(live.length + spirits.length, 1, 'exactly one rat: live ' + live.length + ', spirits ' + spirits.length);
  assert.equal(a.pets!.length, 1, 'one row');
  if (live.length) { assert.equal(a.pets![0].id, live[0].id, 'its row is the live one'); assert.ok(live[0].pet!.bonded); }
  return live.length ? 'live' : 'spirit';
}

test('QA-019: no room to stand beside its owner refuses before the bandage and the rolls are spent', () => {
  const { w, out, led, p, a } = scene();
  checks(true, () => {
    assert.equal(w.pet('Dorna', { op: 'revive' }), null);
    const stand = p.petStand.bind(p); p.petStand = () => false;   // fault: the ground beside the owner turns unstandable for a pet
    try { ticks(w, B.time + .3); } finally { p.petStand = stand; }
  });
  assert.equal(oneRat(w, a), 'spirit', 'the spirit stays with its owner');
  assert.equal(count(a, 'bandage'), 2, 'no bandage used for an attempt that could not happen');
  assert.match(String(petNews(out, a).at(-1).msg), /no room/);
  assert.ok(!(led as any).takeCharacter('Dorna').some((r: any) => r.op === 'pet.vet'), 'no journal row claims a revival');
  /* room again: it comes back, one bandage */
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, B.time + .3); });
  assert.equal(oneRat(w, a), 'live'); assert.equal(count(a, 'bandage'), 1);
});

test('QA-019: a throw while placing it never loses or doubles the pet', () => {
  const { w, p, a } = scene();
  checks(true, () => {
    assert.equal(w.pet('Dorna', { op: 'revive' }), null);
    const at = p.petAt.bind(p); p.petAt = () => { throw new Error('injected: placing the pet failed'); };
    try { ticks(w, B.time + .3); } finally { p.petAt = at; }
  });
  assert.equal(oneRat(w, a), 'spirit');
  assert.equal((w as any).revives.size, 0, 'the attempt is over');
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, B.time + .3); });
  assert.equal(oneRat(w, a), 'live');
});

test('QA-019: the bandage and the revived row are one write; a crash on either side of it restores one rat', async () => {
  const { w, a, join } = scene();
  /* the gateway's item write snapshots when its turn in the queue comes (after the tick that asked for it): emulate that */
  const writes: { pets: any; ch: any }[] = [];
  (w as any).onInventory = (x: Actor) => { if (x === a) queueMicrotask(() => writes.push({ pets: JSON.parse(JSON.stringify(w.savedPets(a))), ch: JSON.parse(JSON.stringify(a.ch)) })); };
  const before = { pets: JSON.parse(JSON.stringify(w.savedPets(a))), ch: structuredClone(a.ch) };
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, B.time + .3); });
  await new Promise(r => setImmediate(r));
  assert.equal(oneRat(w, a), 'live');
  assert.equal(writes.length, 1, 'one write for the revival');
  const wr = writes[0];
  assert.equal(SF.count(wr.ch.pack, 'bandage'), 1, 'the write carries the bandage used');
  assert.equal(wr.pets.length, 1); assert.equal(wr.pets[0].gh, undefined, 'and the pet back, in the same write'); assert.equal(wr.pets[0].bd, 1, 'still bonded');
  assert.equal(wr.pets[0].id, w.livePets(a)[0].id);
  /* crash after the write: the restart restores one live bonded rat, no spirit */
  w.remove('Dorna'); for (const c of [...(w as any).petLive.values()]) assert.notEqual(c.pet.owner, 'Dorna');
  let b = join(wr.pets, wr.ch);
  assert.equal(oneRat(w, b), 'live'); assert.equal(count(b, 'bandage'), 1);
  /* crash before the write: the database still holds the spirit and both bandages; it is a spirit again, to be called once more */
  w.remove('Dorna');
  b = join(before.pets, before.ch);
  assert.equal(oneRat(w, b), 'spirit'); assert.equal(count(b, 'bandage'), 2);
  assert.equal(cleanRows(SF, DATA.species, before.pets)[0].gh, 1);
});

test('QA-019: a dropped connection ends the calling (as taming and bandaging do); the bandage is kept', () => {
  const { w, out, a } = scene();
  checks(true, () => {
    assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, 2);
    w.detach('Dorna'); ticks(w, B.time + .3);
  });
  assert.equal(oneRat(w, a), 'spirit'); assert.equal(count(a, 'bandage'), 2);
  assert.equal((w as any).revives.size, 0);
  assert.ok(!petNews(out, a).some(m => m.ph === 'revived' && m.ok), 'never revived while away');
});

test('QA-019: a character that leaves mid-call and comes back later does not finish the old call', () => {
  const { w, a, join, tick } = scene();
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, 2); });
  const saved = { pets: JSON.parse(JSON.stringify(w.savedPets(a))), ch: structuredClone(a.ch) };
  w.remove('Dorna');
  assert.equal((w as any).revives.size, 0, 'nothing left behind for a character no longer in the world');
  tick(60_000); ticks(w, B.time + .3);
  const b = join(saved.pets, saved.ch);
  checks(true, () => ticks(w, 1));
  assert.equal(oneRat(w, b), 'spirit', 'still a spirit: the ten seconds were not stood out'); assert.equal(count(b, 'bandage'), 2);
});

test('QA-019: repeated requests: one call at a time, one revival, then nothing to call', () => {
  const { w, out, a } = scene();
  checks(true, () => {
    assert.equal(w.pet('Dorna', { op: 'revive' }), null);
    assert.match(String(w.pet('Dorna', { op: 'revive' })), /already/);
    ticks(w, B.time + .3);
    assert.equal(w.pet('Dorna', { op: 'revive' }), SF.SK.BOND_LINES.none);
    ticks(w, B.time + .3);
  });
  assert.equal(oneRat(w, a), 'live'); assert.equal(count(a, 'bandage'), 1, 'one bandage for one revival');
  assert.equal(petNews(out, a).filter(m => m.ph === 'revived' && m.ok).length, 1);
});
