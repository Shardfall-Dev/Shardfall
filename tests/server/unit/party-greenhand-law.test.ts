/* GP-03 (gameplay audit 2026-12-17, PR #631; owner 2026-12-17: a Greenhand has no party with a grey or red, either way): a party that
   already holds a Greenhand when another member turns grey or red. The Greenhand leaves the party, told why, and keeps the standing
   (never a silent revoke); the other members play on; party looting between a Greenhand and a grey or red is refused at once, before
   the party step has run. A party of veterans with a grey in it is not touched (the law's own rules apply). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import GH = require('../../../shared/greenhand');
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function healer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['magery', 50], ['healing', 30], ['anatomy', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
function openPatch() {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    let ok = true; for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 4 && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown) {
  const ch = healer(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}

import { greenhandsToDrop, PARTY, LINES as PARTY_LINES } from '../../../server/src/world/party';
const lawless = (w: World, grey: Actor[], red: Actor[]) => { (w as any).notoOf = (x: Actor) => red.includes(x) ? 'murderer' : grey.includes(x) ? 'criminal' : 'innocent'; };
const ids = (w: World, a: Actor) => (w.partyOf(a.characterId)?.members || []).map(m => m.id).sort();
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
function partyOf3(w: World, lead: Actor, ...rest: Actor[]) {
  for (const b of rest) { assert.equal(w.party(lead.characterId, { op: 'invite', nid: b.nid }), null); assert.equal(w.party(b.characterId, { op: 'accept' }), null); steps(w, Math.ceil(PARTY.inviteCd / .05) + 2); }
}

test('GP-03: a veteran in a Greenhand\'s party turns grey by a real attack: the Greenhand leaves, told why, standing kept', () => {
  const { w, out } = world(); const p = openPatch();
  const gh = join(w, 'Fern', p.x, p.y, GH.fresh()), vet = join(w, 'Vesk', p.x + 1, p.y, GH.veteran()), pal = join(w, 'Pell', p.x, p.y + 1, GH.veteran()), victim = join(w, 'Bo', p.x + 2, p.y, GH.veteran());
  steps(w, 5);
  partyOf3(w, gh, vet, pal);
  assert.equal(w.party(gh.characterId, { op: 'loot', on: true }), null);
  assert.equal(w.party(vet.characterId, { op: 'loot', on: true }), null);
  assert.equal(w.partyLoot(gh.characterId, vet.characterId), true, 'lawful party looting works before the crime');
  assert.equal(w.target(vet.characterId, victim.nid), null);
  for (let i = 0; i < 300 && w.lawOf('realm').notoriety(vet.characterId, w.now) === 'innocent'; i++) w.step();
  assert.equal(w.lawOf('realm').notoriety(vet.characterId, w.now), 'criminal', 'the veteran turned grey by the law, not by hand');
  /* fail closed at once, both ways, before the party step */
  assert.equal(w.partyLoot(gh.characterId, vet.characterId), false, 'the grey may not loot the Greenhand');
  assert.equal(w.partyLoot(vet.characterId, gh.characterId), false, 'the Greenhand may not loot the grey');
  w.target(vet.characterId, null); steps(w, PARTY.statusEvery + 1);
  assert.equal(w.partyOf(gh.characterId), undefined, 'the Greenhand is out of the party');
  assert.deepEqual(ids(w, vet), ['Pell', 'Vesk'], 'the veterans play on, the old leader gone');
  assert.equal(w.partyOf(vet.characterId)!.leader === gh.characterId, false, 'a new leader');
  assert.equal(GH.active(gh.gh), true, 'the Greenhand standing is never revoked by this');
  assert.ok(out.some(([a, t, m]) => a === gh && t === 'combat' && m.k === 'party' && m.msg === PARTY_LINES.greenhandLeft), 'the Greenhand is told why');
  assert.ok(out.some(([a, t, m]) => a === pal && t === 'combat' && m.k === 'party' && /Fern leaves the party/.test(m.msg || '')), 'the others hear it');
  assert.equal(w.party(gh.characterId, { op: 'loot', on: true }), 'You are not in a party.');
  assert.equal(w.party(vet.characterId, { op: 'invite', nid: gh.nid }), GH.LINES.aidThem, 'and cannot be asked back while grey');
});

test('GP-03: a red leader, a red member, two Greenhands: every Greenhand leaves; a party of two ends', () => {
  const { w } = world(); const p = openPatch();
  const a = join(w, 'Ash', p.x, p.y, GH.veteran()), g1 = join(w, 'Gil', p.x + 1, p.y, GH.fresh()), g2 = join(w, 'Gwen', p.x + 2, p.y, GH.fresh()), b = join(w, 'Bryn', p.x, p.y + 1, GH.veteran());
  steps(w, 5); partyOf3(w, a, g1, g2, b);
  assert.equal(w.party(a.characterId, { op: 'loot', on: true }), null); assert.equal(w.party(g1.characterId, { op: 'loot', on: true }), null);
  lawless(w, [], [a]);   // the leader is a murderer now
  assert.equal(w.partyLoot(a.characterId, g2.characterId), false); assert.equal(w.partyLoot(g1.characterId, a.characterId), false);
  assert.equal(w.partyLoot(g1.characterId, b.characterId), true, 'between lawful members it still works until the step');
  steps(w, PARTY.statusEvery + 1);
  assert.equal(w.partyOf(g1.characterId), undefined); assert.equal(w.partyOf(g2.characterId), undefined);
  assert.deepEqual(ids(w, a), ['Ash', 'Bryn']);
  assert.ok(GH.active(g1.gh) && GH.active(g2.gh), 'both keep the standing');
  /* a two-member party: Greenhand + member who turns grey ends */
  const { w: w2 } = world(); const q = openPatch();
  const gh = join(w2, 'Fern', q.x, q.y, GH.fresh()), v = join(w2, 'Vesk', q.x + 1, q.y, GH.veteran());
  steps(w2, 5); partyOf3(w2, v, gh); lawless(w2, [v], []); steps(w2, PARTY.statusEvery + 1);
  assert.equal(w2.partyOf(gh.characterId), undefined); assert.equal(w2.partyOf(v.characterId), undefined, 'a party of one ends');
});

test('GP-03: veterans keep a grey in their party; a Greenhand invited just before the inviter turned grey cannot accept', () => {
  const { w } = world(); const p = openPatch();
  const a = join(w, 'Ash', p.x, p.y, GH.veteran()), b = join(w, 'Bryn', p.x + 1, p.y, GH.veteran()), gh = join(w, 'Fern', p.x, p.y + 1, GH.fresh());
  steps(w, 5); partyOf3(w, a, b);
  assert.equal(w.party(a.characterId, { op: 'loot', on: true }), null);
  assert.equal(w.party(a.characterId, { op: 'invite', nid: gh.nid }), null);
  lawless(w, [a], []);
  steps(w, PARTY.statusEvery + 1);
  assert.deepEqual(ids(w, a), ['Ash', 'Bryn'], 'no Greenhand in it: the party is untouched');
  assert.equal(w.partyLoot(a.characterId, b.characterId), true, 'veterans loot as before');
  assert.equal(w.party(gh.characterId, { op: 'accept' }), GH.LINES.aid, 'the pending invitation is refused on accepting');
  assert.equal(w.partyOf(gh.characterId), undefined);
});

test('GP-03: the rule alone (greenhandsToDrop)', () => {
  const pt = { id: 1, realmId: 'r', leader: 'a', members: [{ id: 'a', loot: false }, { id: 'g', loot: true }, { id: 'b', loot: false }] };
  assert.deepEqual(greenhandsToDrop(pt, id => id === 'g', () => false), [], 'all lawful: nobody leaves');
  assert.deepEqual(greenhandsToDrop(pt, id => id === 'g', id => id === 'b'), ['g'], 'a grey member: the Greenhand leaves');
  assert.deepEqual(greenhandsToDrop(pt, () => false, id => id === 'b'), [], 'no Greenhand: nobody leaves');
});
