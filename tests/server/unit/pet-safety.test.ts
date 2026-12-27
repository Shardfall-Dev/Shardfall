/* What the hunt of 2026-12-27 found with pets online: a horse that is ridden while poisoned or bleeding is not killed (and lost) by the
   old wound; a pet that had no room to stand comes back when there is room; a bonded pet called back keeps its grade and training. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function scene(pets: unknown[]) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); w.ledger = new Ledger();
  const p = w.population('realm', false)!; let o: { x: number; y: number } | null = null;
  for (let y = 500; y < 1400 && !o; y += 7) for (let x = 800; x < 2400 && !o; x += 9) { let ok = !p.prot(x, y); for (let i = -4; i <= 4 && ok; i++) ok = p.petStand(x + i, y) && p.petStand(x, y + i); if (ok) o = { x, y }; }
  assert.ok(o, 'open ground');
  const v = R.validateCreation({ name: 'Edda', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: 'i' + (++n) }, i)));
  const a = w.add({ characterId: 'Edda', accountId: 'acc', realmId: 'realm', info: { characterId: 'Edda', name: 'Edda', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: o!, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets } as any).actor;
  a.viewing = true; return { w, out, p, a };
}
const row = (type: string, over: any = {}) => Object.assign({ id: 'pet:' + type + ':91', type, hp: 20, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0 }, over);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };

test('a horse ridden while poisoned and bleeding does not die of it under its rider', () => {
  const { w, out, p, a } = scene([row('horse', { hp: 3 })]); const [h] = w.livePets(a); assert.ok(h, 'the horse stands by');
  h.poison = { tier: 4, ticks: 12, next: p.now + .5, src: 0 } as any; (w as any).venomed.add(h);
  SF.PROC.addBleed(h, 0, 30, 6, p.now); (w as any).bleeding.add(h);
  h.s.x = a.s.x + .8; h.s.y = a.s.y;
  assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), null); assert.equal(a.ch.mount, 'horse');
  ticks(w, 20);
  assert.equal(a.pets!.length, 1, 'the horse is still theirs'); assert.ok(!out.some(m => m[2].k === 'pet' && m[2].ph === 'died'), 'and nobody says it died');
  assert.equal(w.pet('Edda', { op: 'dismount' }), null); assert.equal(w.livePets(a).length, 1, 'it stands beside its rider again');
});

test('a pet that had no room to stand comes back once its owner stands where it can', () => {
  const { w, p, a } = scene([]); const stand = p.petStand; let room = false; (p as any).petStand = (x: number, y: number) => room && stand.call(p, x, y);
  a.pets = [row('hound')] as any; ticks(w, 3);
  assert.equal(w.livePets(a).length, 0, 'no room yet'); assert.equal(a.pets!.length, 1);
  room = true; ticks(w, 3);
  assert.equal(w.livePets(a).length, 1, 'beside its owner'); assert.equal(a.pets!.length, 1, 'one row, one pet'); ticks(w, 5); assert.equal(w.livePets(a).length, 1);
});

test('a spell heals less under a Deep Wound, as a bandage does', () => {
  const heal = (wound: boolean) => { const { w, a } = scene([]); a.ch.skills.magery = { v: 1000, lock: 'lock' }; a.hp = 1; a.wfx = {}; if (wound) SF.PROC.setStatus(a, 'deep', .5, 30, w.now);
    a.mana = 40; a.mg.held = { id: 'magery.29', scroll: true, until: w.now + 30 } as any; a.mg.readyAt = 0; (w as any).crng = () => .5; w.cast('Edda', { op: 'release', nid: a.nid }); return { got: a.hp! - 1, mul: SF.PROC.healMul(a, w.now) }; };
  const whole = heal(false), cut = heal(true); assert.ok(whole.got > 5); assert.ok(cut.mul < 1); assert.ok(Math.abs(cut.got - whole.got * cut.mul) < .01, cut.got + ' of ' + whole.got);
});
