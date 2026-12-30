/* MP-05-07b pet care online, on the offline game's rules (src/game.js petLoyaltyTick, feedPet, vetStart / TASKS.vet, loreUse,
   herdPick / herdUse; src/skills.js LOYALTY, DIET, FOOD, vetRange, vetChance, vetCureChance, HERD). docs/server/PETS.md */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { CARE, loyaltyAt, petFood, loreReport, herdDiff, hasCrook, cleanRows } from '../../../server/src/world/pets';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const L = SF.SK.LOYALTY;
let n = 0;
function tamer() {
  const v = R.validateCreation({ name: 'Dorna', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  return { w, out, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown) {
  const ch = tamer();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const news = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'pet').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const strip = (a: Actor, id: string) => { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); for (const k of Object.keys(a.ch.equip || {})) if (a.ch.equip[k] && a.ch.equip[k].id === id) delete a.ch.equip[k]; };   // a new tamer starts with a crook and bandages
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const now = (w: World) => (w as any).now as number;
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
/* a creature of the kind at its post and a tamer standing 1.5 m away */
function scene(type: string) {
  const { w, out, p } = world(); const s = spawner(type); assert.ok(s, 'a ' + type + ' spawner');
  let c: Creature | null = null, a: Actor | null = null;
  for (let k = 0; k < 40 && !a; k++) {
    const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !p.los(x, y, x + 1.5, y)) continue;
    c = p.spawnAt(s.key, x, y); a = join(w, 'Dorna', x + 1.5, y);
  }
  assert.ok(c && a, 'room for the scene');
  setSkill(a!, 'animaltaming', 100); setSkill(a!, 'animallore', 100); for (const id of ['bandage', 'crook', 'meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese']) strip(a!, id);
  return { w, out, p, c: c!, a: a! };
}
function tamed(type: string) {
  const sc = scene(type);
  checks(true, () => { assert.equal(sc.w.pet(sc.a.characterId, { op: 'tame', nid: sc.c.nid }), null); ticks(sc.w, SF.TAME.time + .2); });
  assert.ok(sc.c.pet, 'tamed'); fixRng(sc.w, .5); return sc;
}

test('the rules are the game’s: loyalty steps, diets, Animal Lore’s figures, Herding’s window, the crook', () => {
  assert.equal(L.max, 10); assert.equal(L.step, 600);
  assert.equal(loyaltyAt(SF, 10, 0, 599), 10); assert.equal(loyaltyAt(SF, 10, 0, 600), 9); assert.equal(loyaltyAt(SF, 10, 0, 7 * 600 + 1), 3);
  assert.equal(loyaltyAt(SF, 4, 0, 600), 4, 'never above what it has'); assert.equal(loyaltyAt(SF, 10, 0, 99999), 0);
  const meat = SF.newItem('meat', 1), bad = Object.assign(SF.newItem('cookedmeat', 1), { poison: 2 }), root = SF.newItem('marshroot', 1);
  assert.equal(petFood(SF, 'hound', [bad, meat]).item, meat, 'a clean piece first'); assert.equal(petFood(SF, 'hound', [bad]).item, bad);
  assert.equal(petFood(SF, 'hound', [root]).item, null); assert.equal(petFood(SF, 'hound', [root]).diet, 'meat');
  assert.equal(petFood(SF, 'deer', [meat, root]).item, root); assert.equal(petFood(SF, 'rat', [root]).item, root, 'a rat eats anything');
  assert.equal(petFood(SF, 'orc', [meat]).diet, null);
  const bear = DATA.species.bear;
  const lo = loreReport(SF, 'bear', bear, 33.4, bear.hp, 50, 7); assert.equal(lo.exact, false); assert.equal(lo.str % 10, 0); assert.equal(lo.hp, 33); assert.equal(lo.min, 41.1); assert.equal(lo.diet, 'any'); assert.equal(lo.loyal, 7);
  assert.equal(loreReport(SF, 'bear', bear, 10, bear.hp, 80, null).exact, true); assert.equal(loreReport(SF, 'orc', DATA.species.orc, 10, 10, 80, null).min, null);
  assert.equal(herdDiff(SF, 'hound', DATA.species.hound), 35.1); assert.equal(herdDiff(SF, 'cow', { ...DATA.species.cow, diff: undefined }), 11.1);
  assert.equal(hasCrook({ pack: { items: [] }, equip: {} }), false); assert.equal(hasCrook({ pack: { items: [{ id: 'crook' }] }, equip: {} }), true); assert.equal(hasCrook({ pack: { items: [] }, equip: { weapon: { id: 'crook' } } }), true);
  assert.equal(cleanRows(SF, DATA.species, [{ id: 'a', type: 'rat', hp: 3, fedAgo: 1234.4 }])[0].fedAgo, 1234);
  assert.equal(cleanRows(SF, DATA.species, [{ id: 'a', type: 'rat', hp: 3, fedAgo: 1e12 }])[0].fedAgo, L.max * L.step);
  assert.equal(cleanRows(SF, DATA.species, [{ id: 'a', type: 'rat', hp: 3, fedAgo: -5 }])[0].fedAgo, 0);
});

test('the protocol: feed, vet, lore need a creature; herd needs a spot', () => {
  const V = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'pet', p }));
  for (const op of ['feed', 'vet', 'lore']) { assert.equal(V({ op, nid: 3 }).ok, true, op); assert.equal(V({ op }).ok, false, op); assert.equal(V({ op, nid: 3, x: 1, y: 1 }).ok, false, op); }
  assert.equal(V({ op: 'herd', nid: 3, x: 10.5, y: 20 }).ok, true); assert.equal(V({ op: 'herd', nid: 3, x: 10 }).ok, false); assert.equal(V({ op: 'herd', x: 1, y: 1 }).ok, false);
  assert.equal(V({ op: 'herd', nid: 3, x: -1, y: 1 }).ok, false); assert.equal(V({ op: 'herd', nid: 3, x: 'a', y: 1 }).ok, false); assert.equal(V({ op: 'follow', x: 1, y: 1 }).ok, false);
});

test('loyalty falls a step every 10 minutes in the world; hungry at 3; fed, it is wonderfully happy again', () => {
  const { w, out, a, c } = tamed('hound');
  assert.equal(c.pet!.loyal, 10); assert.ok(c.pet!.fedAt! <= now(w) && c.pet!.fedAt! > now(w) - 1, 'fed when tamed');
  c.pet!.fedAt = now(w) - 7 * L.step - 1; ticks(w, 1.1);
  assert.equal(c.pet!.loyal, 3); const m = news(out, a).filter(o => o.ph === 'mood').at(-1); assert.equal(m.loyal, 3); assert.equal(m.hungry, true);
  assert.equal(w.petRows(a)![0].loyal, 3); assert.ok(Math.abs(w.petRows(a)![0].fedAgo! - 7 * L.step) < 5, 'written as seconds since its meal');
  assert.match(w.pet(a.characterId, { op: 'feed', nid: c.nid })!, /wants meat/);
  give(a, 'marshroot'); assert.match(w.pet(a.characterId, { op: 'feed', nid: c.nid })!, /wants meat/, 'a hound does not eat greens');
  give(a, 'meat', 2);
  a.s.x += 4; assert.match(w.pet(a.characterId, { op: 'feed', nid: c.nid })!, /closer/); a.s.x -= 4; c.s.x = a.s.x - .8; c.s.y = a.s.y;
  assert.equal(w.pet(a.characterId, { op: 'feed', nid: c.nid }), null);
  assert.equal(count(a, 'meat'), 1, 'one piece eaten'); assert.equal(count(a, 'marshroot'), 1);
  assert.equal(c.pet!.loyal, 10); const f = news(out, a).at(-1); assert.equal(f.ph, 'fed'); assert.equal(f.food, 'meat'); assert.equal(f.loyal, 10);
  assert.equal(w.petRows(a)![0].fedAgo, 0);
  const o = scene('orc'); assert.match(o.w.pet(o.a.characterId, { op: 'feed', nid: o.c.nid })!, /not your pet/);
});

test('a pet left unfed goes wild where it stands; its hunger is kept while its owner is away', () => {
  const s1 = tamed('rat');
  { const { w, out, a, c, p } = s1; c.pet!.fedAt = now(w) - 10 * L.step - 10; ticks(w, 1.1);
    const wild = news(out, a).at(-1); assert.equal(wild.ph, 'wild'); assert.equal(wild.type, 'rat');
    assert.equal(c.pet, undefined); assert.deepEqual(w.petRows(a), []); assert.equal(w.livePets(a).length, 0);
    if (p.creatures.has(c)) { assert.equal(c.sp.key, 'pet:rat'); assert.ok(out.some(m => m[1] === 'actor.leave' && m[2].nid === c.nid), 'met again as a wild creature'); }
    assert.equal(p.pack().rows.length, p.creatures.size, 'a wild former pet is in the population'); }
  const { w, a, c, p } = tamed('rat');
  c.pet!.fedAt = now(w) - 3 * L.step - 30; ticks(w, 1.1); assert.equal(c.pet!.loyal, 7);
  const rows = JSON.parse(JSON.stringify(w.remove(a.characterId)!.pets)); assert.ok(rows[0].fedAgo >= 3 * L.step);
  ticks(w, 5); assert.ok(!p.creatures.has(c));
  const b = join(w, 'Dorna', a.s.x, a.s.y, rows), back = w.livePets(b)[0];
  assert.equal(back.pet!.loyal, 7); assert.ok(Math.abs(now(w) - back.pet!.fedAt! - rows[0].fedAgo) < .01, 'the time away does not count');
});

test('Veterinary: a bandage on a hurt pet, 3 s, Veterinary and Animal Lore checked, healed by the game’s range', () => {
  const { w, out, a, c } = tamed('bear'); setSkill(a, 'veterinary', 80);
  c.s.x = a.s.x - .8; c.s.y = a.s.y;
  assert.match(w.pet(a.characterId, { op: 'vet', nid: c.nid })!, /need a bandage/);
  give(a, 'bandage', 2);
  assert.match(w.pet(a.characterId, { op: 'vet', nid: c.nid })!, /not hurt/);
  c.hp = 10; c.lastHurt = (w.population('realm', false) as any).t;
  assert.equal(w.pet(a.characterId, { op: 'vet', nid: c.nid }), null);
  assert.equal(news(out, a).at(-1).ph, 'treating'); assert.equal(news(out, a).at(-1).dur, SF.VET.time);
  assert.match(w.pet(a.characterId, { op: 'vet', nid: c.nid })!, /already treating/);
  assert.equal(count(a, 'bandage'), 2, 'used when it lands');
  fixRng(w, .1); ticks(w, SF.VET.time + .1);
  const d = news(out, a).at(-1); assert.equal(d.ph, 'treated'); assert.match(d.msg, /You treat your/);
  const [lo, hi] = SF.SK.vetRange(SF.SK.value(a.ch, 'veterinary'), SF.SK.value(a.ch, 'animallore'));
  assert.ok(d.amt >= Math.min(lo, c.max - 10) && d.amt <= hi, 'healed ' + d.amt); assert.equal(count(a, 'bandage'), 1);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'heal' && m[2].t === c.nid), 'everyone in view sees it');
  // walking away spoils it; a failed roll says the healing failed, not that anything bleeds (QA-07)
  c.hp = 10; assert.equal(w.pet(a.characterId, { op: 'vet', nid: c.nid }), null); a.s.x += 6; w.pet(a.characterId, { op: 'stay', nid: c.nid }); c.pet!.order = 'stay'; ticks(w, SF.VET.time + .1);
  assert.match(news(out, a).at(-1).msg, /did not stay close enough/); assert.equal(count(a, 'bandage'), 1);
  a.s.x -= 6; c.s.x = a.s.x - .8; c.s.y = a.s.y; fixRng(w, .99); w.pet(a.characterId, { op: 'vet', nid: c.nid }); ticks(w, SF.VET.time + .1);
  assert.match(news(out, a).at(-1).msg, /^You fail to heal your /); assert.equal(count(a, 'bandage'), 0);
  // a poisoned pet is cured only from 60 / 60
  give(a, 'bandage', 2); c.poison = { tier: 1, ticks: 5, next: 99, src: 0 } as any;
  setSkill(a, 'veterinary', 40); w.pet(a.characterId, { op: 'vet', nid: c.nid }); assert.equal(news(out, a).at(-1).cure, true); ticks(w, SF.VET.time + .1);
  assert.match(news(out, a).at(-1).msg, /needs 60 Veterinary/); assert.ok(c.poison);
  setSkill(a, 'veterinary', 90); fixRng(w, .1); w.pet(a.characterId, { op: 'vet', nid: c.nid }); ticks(w, SF.VET.time + .1);
  assert.equal(news(out, a).at(-1).cured, true); assert.equal(c.poison, undefined);
});

test('Animal Lore: any creature within 8 m, once a second; figures to the nearest ten below 76', () => {
  const { w, out, a, c } = scene('hound'); setSkill(a, 'animallore', 50);
  checks(false, () => assert.equal(w.pet(a.characterId, { op: 'lore', nid: c.nid }), null));
  assert.equal(news(out, a).at(-1).ok, false);
  assert.match(w.pet(a.characterId, { op: 'lore', nid: c.nid })!, /not ready/);
  ticks(w, 1.1);
  checks(true, () => assert.equal(w.pet(a.characterId, { op: 'lore', nid: c.nid }), null));
  const r = news(out, a).at(-1); assert.equal(r.ph, 'lore'); assert.equal(r.ok, true); assert.equal(r.type, 'hound'); assert.equal(r.min, 35.1); assert.equal(r.diet, 'meat'); assert.equal(r.exact, false); assert.equal(r.loyal, undefined);
  a.s.x += 12; ticks(w, 1.1); assert.match(w.pet(a.characterId, { op: 'lore', nid: c.nid })!, /Move within 8 m/);
});

test('Herding: a crook, a wild animal within 8 m, a spot within 12 m; it walks there until hurt or out of time', () => {
  const { w, out, a, c, p } = scene('hound');
  const to = { x: a.s.x + 6, y: a.s.y };
  assert.match(w.pet(a.characterId, { op: 'herd', nid: c.nid, x: to.x, y: to.y })!, /crook/);
  give(a, 'crook');
  assert.match(w.pet(a.characterId, { op: 'herd', nid: c.nid, x: a.s.x + 20, y: a.s.y })!, /too far/);
  checks(false, () => assert.equal(w.pet(a.characterId, { op: 'herd', nid: c.nid, x: to.x, y: to.y }), null));
  assert.equal(news(out, a).at(-1).ok, false); assert.equal(c.lured, undefined);
  assert.match(w.pet(a.characterId, { op: 'herd', nid: c.nid, x: to.x, y: to.y })!, /not ready/); ticks(w, 1.1);
  checks(true, () => assert.equal(w.pet(a.characterId, { op: 'herd', nid: c.nid, x: to.x, y: to.y }), null));
  assert.equal(news(out, a).at(-1).ok, true); assert.ok(c.lured);
  const d0 = Math.hypot(c.s.x - to.x, c.s.y - to.y); ticks(w, 3);
  assert.ok(Math.hypot(c.s.x - to.x, c.s.y - to.y) < d0 - .5 || Math.hypot(c.s.x - to.x, c.s.y - to.y) < 1.7, 'it walked toward the spot');
  c.lastHurt = (p as any).t + 1; ticks(w, .2); assert.equal(c.lured, undefined, 'hurt: it is itself again');
  const o = scene('orc'); give(o.a, 'crook'); assert.match(o.w.pet(o.a.characterId, { op: 'herd', nid: o.c.nid, x: o.a.s.x, y: o.a.s.y })!, /only herd animals/);
  const t = tamed('rat'); give(t.a, 'crook'); assert.match(t.w.pet(t.a.characterId, { op: 'herd', nid: t.c.nid, x: t.a.s.x, y: t.a.s.y })!, /only herd animals/, 'not a pet');
});
