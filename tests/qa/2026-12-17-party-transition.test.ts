/* PvP rules before launch (owner, 2026-12-17; PL-05 audit O-01, O-02, O-03; docs/STANDING_DECISIONS.md "PvP rules before launch"):
   · O-03: a Greenhand may not help a criminal or a murderer: no heal, cure, boon or bandage on a grey or red, no trade and no party
     with one, either way; the refusal is the prompt to revoke the status ("I WANT TO REVOKE MY GREENHAND STATUS" twice).
   · O-02: the public moongates stay open in a fight (tests/server/unit/voyages.test.ts "no fight check at a moongate").
   · O-01: the server's line of sight stops at the town kit's walls and at shut doors, as the game's los does (shared/collision.js
     sightCut, one function for both). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadEconomy } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import GH = require('../../shared/greenhand');
import { World, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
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


test('QA: existing party after veteran becomes grey by attacking another innocent', () => {
  const {w}=world();const p=openPatch();
  const gh=join(w,'Fern',p.x,p.y,GH.fresh()), vet=join(w,'Vesk',p.x+1,p.y,GH.veteran()), victim=join(w,'Bo',p.x+2,p.y,GH.veteran());
  for(let i=0;i<5;i++)w.step();
  assert.equal(w.party(gh.characterId,{op:'invite',nid:vet.nid}),null);
  assert.equal(w.party(vet.characterId,{op:'accept'}),null);
  assert.equal(w.party(gh.characterId,{op:'loot',on:true}),null);
  assert.equal(w.target(vet.characterId,victim.nid),null);
  for(let i=0;i<300&&w.lawOf('realm').notoriety(vet.characterId,w.now)==='innocent';i++)w.step();
  assert.equal(w.lawOf('realm').notoriety(vet.characterId,w.now),'criminal');
  w.target(vet.characterId,null);for(let i=0;i<80;i++)w.step();
  const pt=w.partyOf(gh.characterId);
  console.log('PARTY_CRIME',JSON.stringify({grey:w.lawOf('realm').notoriety(vet.characterId,w.now),ghActive:GH.active(gh.gh),party:pt?.members,partyLoot:w.partyLoot(gh.characterId,vet.characterId)}));
  assert.ok(!pt?.members.some(m=>m.id===vet.characterId),'Greenhand remains in party with criminal');
});
