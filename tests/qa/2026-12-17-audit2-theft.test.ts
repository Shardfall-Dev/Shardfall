/* MP-05-08b, Snooping and Stealing online (server/src/world/theft.ts, World.thief / snoop / stealStart / stealStep), as src/game.js
   snoopUse / stealStart / TASKS.steal / npcPack / killMon's pack2 and the classic shard's rules for other players: a humanoid
   creature's pack is rolled once and its body holds what is left; a theft from a character moves the item between the two, written
   as one pair (as a trade); a thief caught in the act is revealed, and a character noticed stealing commits a crime. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import P = require('../../shared/protocol');
import GH = require('../../shared/greenhand');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { Ledger } from '../../server/src/world/ledger';
import { HIDE } from '../../server/src/world/stealth';
import { THEFT, THEFT_LINES, rollPack, stealPick } from '../../server/src/world/theft';
import { World, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['hiding', 50], ['snooping', 30], ['stealing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string, string][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  w.onInventory = a => saved.push(a.characterId); w.onPair = (a, b, what) => pairs.push([a.characterId, b.characterId, what]);
  w.openRealm('realm', false); return { w, out, pairs, saved };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown = { s: 0, end: 'veteran' }, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const thefts = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'theft');
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
/* a thief who never fails (Snooping and Stealing 100), hidden so the creature beside it does not see it */
function scene(type = 'orc') {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100); setSkill(a, 'hiding', 100);
  const c = pop(env.w).spawnAt(keyOf(type), o.x + 1.5, o.y + .5)!; assert.ok(c, 'a ' + type + ' stands there'); c.rootUntil = 1e9;   // held in place: no wandering off mid-test
  env.w.step();
  return Object.assign(env, { a, c, o });
}
function hideNow(w: World, a: Actor) { for (const c of pop(w).creatures) { c.target = 0; c.state = 'idle'; } assert.equal(w.hide(a.characterId, 'hide'), null); ticks(w, HIDE.wind + .1); assert.equal(a.hidden, true); }
/* a thief beside another character with a dagger and some gold */
function pair(victimGh: unknown = { s: 0, end: 'veteran' }) {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100);
  const v = join(env.w, 'Bo', o.x + 1.5, o.y + .5, victimGh); v.ch.pack.items.push(SF.newItem('dagger', 1)); env.w.inventoryChanged(v, false);
  env.w.step();
  return Object.assign(env, { a, v, o });
}


for(const [id,material] of [['ringmail_tunic','golden'],['plate_chest','mithril']]){
 test('material-dependent theft: '+material+' '+id,()=>{
  const {w,out,a,v,pairs}=pair();fixRng(w,.01);
  const piece=SF.EQ.make(id,{material,origin:'crafted',creatorName:'Smith'});
  assert.equal(R.checkStoredItem({item_def:id,qty:1,container:'pack',props:piece}),null);
  v.ch.pack.items.push(piece);w.inventoryChanged(v,false);
  const actual=SF.itemWt(piece),base=SF.itemWt({id,qty:1});
  assert.equal(w.thief('Nim',{op:'snoop',nid:v.nid}),null);
  const displayed=thefts(out,a).find(p=>p.ph==='pack').items.find((i:any)=>i.id===piece.sid).wt;
  assert.equal(w.thief('Nim',{op:'steal',nid:v.nid,item:piece.sid}),null);ticks(w,THEFT.wind+.1);
  const eligibility=stealPick(SF,[piece],piece.sid,100,()=>0); const stolen=a.ch.pack.items.some((i:any)=>i.sid===piece.sid),msg=thefts(out,a).at(-1);
  console.log('THEFT_MATERIAL',JSON.stringify({id,material,actual,base,displayed,eligible:!('why' in eligibility),stolen,pairWrites:pairs.length,msg}));
  assert.equal(stolen,actual<=SF.SK.STEAL.maxStones,'the 10-stone cap must use actual item weight');
 });
}
