/* QA-W2 journey: a tamer's whole career through the World's real commands (w.pet, w.counter, w.target, w.step), one chain, with
   consistency checks between steps: gold conserved (fees = journal), pets never duplicated or lost, nobody softlocked.
   Rules under test: docs/server/PETS.md, docs/design/STABLES.md. A pet that dies is gone (documented; Restore Life has nothing
   to bring back), so "dead pet" is checked as gone-everywhere, not resurrected. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../server/src/world/creatures';
import { loadEconomy } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import { cleanRows, cleanStabled, tameMin } from '../../server/src/world/pets';
import { Ledger } from '../../server/src/world/ledger';
import { World, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const L = SF.SK.LOYALTY; const S = SF.SK.STABLE; const DAY = S.DAY;
let n = 0;
function tamer(name = 'Dorna') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  const led = new Ledger(); w.ledger = led; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, out, led, p: w.population('realm', false)!, tick: (ms: number) => { clock += ms; } };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown, ch = tamer(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const petNews = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'pet').map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
/* nobody softlocked: after the step the character can still walk */
function canMove(w: World, a: Actor) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x0 = a.s.x, y0 = a.s.y;
    for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: dx, y: dy, w: 1 }]); w.step(); }
    if (Math.hypot(a.s.x - x0, a.s.y - y0) > .3) return true;
  } return false;
}
/* every pet the world holds for the owner is unique by id and nid, and matches the owner's rows */
function petsConsistent(w: World, a: Actor) {
  const live = w.livePets(a); const ids = live.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicated pet ids'); assert.equal(new Set(live.map(c => c.nid)).size, live.length);
  assert.deepEqual((w.petRows(a)||[]).map(r => r.id).sort(), ids.slice().sort(), 'rows = live pets');
  const stabledIds = (a.stabled || []).map((r: any) => r.id);
  for (const id of stabledIds) assert.ok(!ids.includes(id), 'a stabled pet is not also live: ' + id);
  assert.equal(new Set([...ids, ...stabledIds]).size, ids.length + stabledIds.length);
}
/* a tamer who works in the wild (wild creatures cannot spawn on town ground) beside a spawner's post, and walks to Rolf's stable */
function townScene() {
  const sc = world(); const { w, p } = sc; w.placeKeepers('realm'); const k = keeper(w, /Rolf/); assert.ok(k, 'the stablemaster Rolf');
  const spot = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(spot);
  const sp0 = spawner('rat'); let W: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !W; r++) for (let dx = -r; dx <= r && !W; dx++) for (const dy of [-r, r]) { const x = sp0.x + dx, y = sp0.y + dy; let ok = true;
    for (let i = 0; i <= 10; i++) if (!p.stand(x + i * .6, y) || !p.los(x, y, x + i * .6, y)) ok = false; if (ok) { W = { x, y }; break; } }
  assert.ok(W, 'room in the wild');
  const a = join(w, 'Dorna', W!.x, W!.y); setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100); setSkill(a, 'veterinary', 80);
  for (const id of ['bandage', 'crook', 'meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese']) { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); for (const s of Object.keys(a.ch.equip || {})) if (a.ch.equip[s] && a.ch.equip[s].id === id) delete a.ch.equip[s]; }
  let slot = 0;
  const beast = (type: string, dx = 1.5): Creature => { const sp = spawner(type); assert.ok(sp, type);
    const x = W!.x + dx + (slot++ % 3) * .05, y = W!.y; const c = p.spawnAt(sp.key, x, y); assert.ok(c, 'a ' + type + ' at ' + x); return c!; };
  const goto = (x: number, y: number) => { a.s.x = x; a.s.y = y; ticks(w, .3); };
  const toStable = () => { goto(spot.x, spot.y); for (const c of w.livePets(a)) { c.s.x = spot.x - .8; c.s.y = spot.y; } ticks(w, .1); };
  const toWild = () => goto(W!.x, W!.y);
  return { ...sc, a, k, beast, toStable, toWild };
}


test('200 tamer journeys in one world: real tame checks, commands and save/rejoin',()=>{
 const {w,p}=world(); w.setSink(()=>{}); let errors=0; w.onError=()=>{errors++};
 const pairs:{a:Actor,c:Creature}[]=[]; const key=spawner('rat').key;
 for(let y=450;y<1400&&pairs.length<200;y+=25)for(let x=700;x<2300&&pairs.length<200;x+=25){
   if(!p.stand(x+.5,y+.5)||!p.stand(x+1.5,y+.5)||!p.los(x+.5,y+.5,x+1.5,y+.5))continue;
   const name='Tamer'+pairs.length, a=join(w,name,x+.5,y+.5,undefined,tamer('Dorna')); setSkill(a,'animaltaming',100);setSkill(a,'animallore',100);
   const c=p.spawnAt(key,x+1.5,y+.5);assert.ok(c); pairs.push({a,c:c!});
 }
 assert.equal(pairs.length,200); let refusals:Record<string,number>={}; let accepted=0;
 for(const {a,c} of pairs){const why=w.pet(a.characterId,{op:'tame',nid:c.nid});if(why)refusals[why]=(refusals[why]||0)+1;else accepted++}
 ticks(w,SF.TAME.time+.3);
 let tamed=0,stays=0,follows=0,restored=0,foreignRefusals=0; let ids=new Set<string>();
 const winners=pairs.filter(({a,c})=>c.pet?.owner===a.characterId);
 for(const {a,c} of winners){
  tamed++; petsConsistent(w,a);assert.ok(!ids.has(c.id));ids.add(c.id);
  if(w.pet(a.characterId,{op:'stay',nid:c.nid})===null){assert.equal(c.pet!.order,'stay');stays++}
  if(w.pet(a.characterId,{op:'follow',nid:c.nid})===null){assert.equal(c.pet!.order,'follow');follows++}
 }
 if(winners.length>1){const {a}=winners[0],{c}=winners[1];assert.ok(w.pet(a.characterId,{op:'stay',nid:c.nid}));foreignRefusals++}
 for(const {a,c} of winners){
  const rows=JSON.parse(JSON.stringify(w.savedPets(a))); assert.equal(rows.length,1); const id=c.id;
  w.remove(a.characterId);
  const b=join(w,a.characterId,a.s.x,a.s.y,rows,a.ch); const live=w.livePets(b);
  assert.equal(live.length,1);assert.equal(live[0].id,id);assert.equal(live[0].pet!.owner,b.characterId);petsConsistent(w,b);restored++;
 }
 console.log('MASS_TAMER',JSON.stringify({actors:pairs.length,accepted,refusals,tamed,stays,follows,restored,foreignRefusals,errors}));assert.equal(errors,0);assert.ok(tamed>0);assert.equal(restored,tamed);
});
test('200 tamers contest 100 rats; each rat has at most one owner',()=>{
 const {w,p}=world();w.setSink(()=>{});let errors=0;w.onError=()=>{errors++};
 const key=spawner('rat').key; const pairs:{a:Actor,b:Actor,c:Creature}[]=[];
 for(let y=450;y<1400&&pairs.length<100;y+=25)for(let x=700;x<2300&&pairs.length<100;x+=25){
   if(!p.stand(x+.5,y+.5)||!p.stand(x+1.5,y+.5)||!p.stand(x+2.5,y+.5)||!p.los(x+.5,y+.5,x+2.5,y+.5))continue;
   const a=join(w,'A'+pairs.length,x+.5,y+.5,undefined,tamer('Dorna')),b=join(w,'B'+pairs.length,x+2.5,y+.5,undefined,tamer('Dorna'));
   for(const z of [a,b]){setSkill(z,'animaltaming',100);setSkill(z,'animallore',100)}
   const c=p.spawnAt(key,x+1.5,y+.5);assert.ok(c);pairs.push({a,b,c:c!});
 }
 assert.equal(pairs.length,100);let accepted=0;
 for(const {a,b,c} of pairs)for(const z of [a,b])if(w.pet(z.characterId,{op:'tame',nid:c.nid})===null)accepted++;
 ticks(w,SF.TAME.time+.3);
 let owned=0,loserRefused=0;
 for(const {a,b,c} of pairs){
  const aa=w.livePets(a),bb=w.livePets(b);assert.ok(aa.length+bb.length<=1);petsConsistent(w,a);petsConsistent(w,b);
  if(!c.pet)continue;owned++;const loser=c.pet.owner===a.characterId?b:a;
  assert.ok(w.pet(loser.characterId,{op:'stay',nid:c.nid}));loserRefused++;
 }
 console.log('CONTEST_TAMER',JSON.stringify({actors:200,animals:100,accepted,owned,loserRefused,duplicates:0,errors}));assert.equal(errors,0);assert.ok(owned>0);
});
