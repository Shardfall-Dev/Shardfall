/* MP-04-03, the town watch online (the PvP law, part 2; server/src/world/watch.ts, docs/design/PVP_LAW.md): guards at their posts,
   greys and reds attacked in town, "Guards!", witnesses, the jurisdictions as offline, murderers refused at shops and trainers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import LAWC = require('../../shared/law');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadResources } from '../../server/src/world/gather';
import { loadEconomy } from '../../server/src/world/economy';
import { World, type Actor } from '../../server/src/world/world';
import { inJur, townAt, type Guard } from '../../server/src/world/watch';
import { groundOf } from '../../server/src/world/townsfolk';
import { Ledger } from '../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0, uid = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  return { w, out };
}
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number) {
  const id = cid(), ch = person();
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
}
const guards = (w: World) => w.watches.get('realm')!.list;
const post = (town: string) => WD.posts.find(p => p[2] === town)!;
/* a standable spot d metres from (x, y), in the open (both ways in sight) */
function near(w: World, x: number, y: number, d: number) {
  const pop = w.population('realm')!;
  for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (COL.canStand(T.world, px, py) && pop.los(x, y, px, py)) return { x: px, y: py }; }
  throw new Error('no spot near ' + x + ',' + y);
}
const crime = (w: World, a: Actor) => w.lawOf('realm').crime(a.characterId, w.now, 'test');
const murderer = (w: World, a: Actor) => { const L = w.lawOf('realm'); for (let i = 0; i < 5; i++) L.count(a.characterId, w.now, 'k' + i + a.characterId); };
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
const lawMsgs = (out: [Actor, string, any][], a: Actor, ph: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === ph).map(m => m[2].msg);


test('watch pursuit at a real town obstacle with a reachable offender',()=>{
 const {w}=world();w.setSink(()=>{});w.openRealm('realm',false);
 const W=w.watches.get('realm')!,p=w.population('realm')!,G=groundOf(T.world);
 let pick:any=null;
 for(const g of W.list){
  if(g.sh)continue;
  for(let dy=-9;dy<=9&&!pick;dy++)for(let dx=-9;dx<=9&&!pick;dx++){
   const x=Math.floor(g.s.x+dx)+.5,y=Math.floor(g.s.y+dy)+.5,d=Math.hypot(x-g.s.x,y-g.s.y);
   if(d<5||d>WD.sight-1||!inJur(WD.jur[g.town],x,y)||!COL.canStand(T.world,x,y)||!p.los(g.s.x,g.s.y,x,y)||G.free(g.s.x,g.s.y,x,y))continue;
   const [sx,sy]=G.snap(g.s.x,g.s.y),[gx,gy]=G.snap(x,y);
   const S=SIM.newSearch({sx,sy,gx,gy,passable:G.passable,canStep:G.canStep,minCost:1,maxNodes:12000,goalR:.1,bounds:[Math.min(sx,gx)-20,Math.min(sy,gy)-20,Math.max(sx,gx)+20,Math.max(sy,gy)+20]});
   if(S.step(12000)!=='found'||!S.path||S.path.length>35)continue;
   pick={g,x,y,path:S.path};
  }
  if(pick)break;
 }
 assert.ok(pick,'real town guard post with visible offender behind a walk-blocking obstacle and alternate path');
 const {g,x,y,path:route}=pick,home={...g.s},a=join(w,'Rook',x,y);
 // Isolate this guard's movement, not crime/damage/collision.
 W.list.splice(0,W.list.length,g);crime(w,a);
 let acquired=false,best=Infinity,states:any[]=[];
 for(let i=0;i<1200&&!a.ghost;i++){w.step();acquired ||= g.foe===a.characterId;best=Math.min(best,Math.hypot(g.s.x-a.s.x,g.s.y-a.s.y));if(i%200===199)states.push({t:(i+1)*MV.STEP,x:g.s.x,y:g.s.y,d:Math.hypot(g.s.x-a.s.x,g.s.y-a.s.y),foe:g.foe});}
 console.log('GUARD_ROUTE',JSON.stringify({town:g.town,name:g.name,home,target:{x,y},route,acquired,best,final:g.s,dead:a.ghost,states,errors:w.stats.errors}));
 assert.ok(acquired,'guard saw criminal');assert.ok(best<2,'guard should reach the visible offender through a walkable detour');
});
