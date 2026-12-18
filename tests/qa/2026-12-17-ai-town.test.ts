/* MP-04-02, townsfolk online (server/src/world/townsfolk.ts, docs/server/TOWNSFOLK.md): the build's townsfolk with a daily routine
   stand where the world clock says while nobody is near (the nobody-online test: time passes, they move by their schedule, a
   restart puts them back where the clock says), and walk there on a path, through doors, when somebody can see them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadTownsfolk, checkTownsfolk, FOLK, type Folk } from '../../server/src/world/townsfolk';
import { World, type Actor } from '../../server/src/world/world';
import { loadResources, spotAt } from '../../server/src/world/gather';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const HOUR_MS = 300_000;   // a 120-minute day
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out, c, setHour: (h: number) => { c.t = clockAt(h); } };
}
const folkOf = (w: World) => w.folk.get('realm')!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
function hero() {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
function join(w: World, x: number, y: number) {
  const ch = hero();
  return w.add({ characterId: 'Wren', accountId: 'acc', realmId: 'realm', info: { characterId: 'Wren', name: 'Wren', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
/* where the schedule puts f at this hour (the block's spots) */
const spotsAt = (f: Folk, hour: number) => { const b = SIM.scheduleAt(f.d.blocks, hour)!; return f.d.blocks[b.i][3]; };
const atOneOf = (f: Folk, spots: number[][], r = FOLK.there) => spots.some(([x, y]) => Math.hypot(f.s.x - x, f.s.y - y) <= r);
/* MP-04-02c: at the block's place, or on an inn chair within reach of it (a meal or the evening's gathering) */
const placed = (f: Folk, spots: number[][]) => f.seated ? FD.seats[f.seat][0] === f.s.x && FD.seats[f.seat][1] === f.s.y && spots.some(([x, y]) => Math.abs(f.s.x - x) + Math.abs(f.s.y - y) <= FOLK.sitReach + .01) : atOneOf(f, spots);


test('200 town observers watch all 78 scheduled NPCs across six day periods',()=>{
 const clock={t:clockAt(5)};
 const w=new World(T,{creatures:{data:{...DATA,spawners:[],camps:[]},sim:SIM,clock:worldClock(SIM,()=>clock.t),seed:5},combat:{SF,seed:9},townsfolk:FD});
 w.setSink(()=>{});w.openRealm('realm',false);
 const f=folkOf(w),spots:number[][]=[],seen=new Set<string>();
 for(const d of FD.people)for(const p of [d.home,...d.blocks.flatMap(b=>b[3])]){
  const q=COL.nearestStand(T.world,p[0]+3,p[1]+2,5);if(!q)continue;const key=q.x.toFixed(1)+','+q.y.toFixed(1);
  if(seen.has(key))continue;seen.add(key);spots.push([q.x,q.y]);
 }
 assert.ok(spots.length>=200);
 const goals=FD.people.flatMap(d=>[d.home,...d.blocks.flatMap(b=>b[3])]);
 const remaining=new Set(goals.map((q,i)=>i)), chosen:number[][]=[], left=spots.slice(), rr=(w.viewRadius+FOLK.seenPad-2)**2;
 while(remaining.size&&chosen.length<200){let bi=-1,bn=0;for(let i=0;i<left.length;i++){let n=0;for(const j of remaining){const q=goals[j];if((q[0]-left[i][0])**2+(q[1]-left[i][1])**2<=rr)n++}if(n>bn){bn=n;bi=i}}if(bi<0)break;const [v]=left.splice(bi,1);chosen.push(v);for(const j of remaining){const q=goals[j];if((q[0]-v[0])**2+(q[1]-v[1])**2<=rr)remaining.delete(j)}}
 chosen.push(...left.slice(0,200-chosen.length));
 const uncovered=remaining.size; assert.equal(uncovered,0);
 
 for(let i=0;i<200;i++){const ch=hero(),name='Watch'+i,[x,y]=chosen[i];w.add({characterId:name,accountId:'acc'+i,realmId:'realm',info:{characterId:name,name,body:'female',appearance:{},title:null,town:'quay',equip:{}},position:{x,y},stam:SF.maxStam(ch),ctx:MV.ctxFor(SF,ch),ch} as any)}
 const coverage=goals.filter(q=>[...w.actors.values()].some(a=>Math.hypot(q[0]-a.s.x,q[1]-a.s.y)<=w.viewRadius+FOLK.seenPad)).length;
 const phases:any[]=[],invalid:any[]=[];let serial=0;
 const stalled=new Map<string,any>(),long=new Map<string,any>(), searches=new Map<string,any>(),starved=new Map<string,any>();
 for(const hour of [6.5,9.5,12.5,17.5,20.5,23.5]){
   clock.t=clockAt(hour);
   const from={...f.stats};
   for(let i=0;i<1800;i++){w.step();if(i%20!==19)continue;serial++;
    for(const n of f.list){const id=n.d.id;if(!COL.canStand((w as any).worldOf('realm'),n.s.x,n.s.y)&&invalid.length<20)invalid.push({id,hour,x:n.s.x,y:n.s.y});
     const sr=n.search, lastSearch=searches.get(id), wait=sr&&lastSearch&&sr===lastSearch.obj&&sr.expanded===lastSearch.expanded?lastSearch.wait+1:0;
     searches.set(id,{obj:sr,expanded:sr?.expanded,wait});
     if(wait>=5&&(!starved.has(id)||starved.get(id).wait<wait))starved.set(id,{name:n.d.name,hour,wait,expanded:sr?.expanded,goal:n.goal});
     const last=stalled.get(id),goal=n.goal ? n.goal.x+','+n.goal.y :'none',d=n.goal?Math.hypot(n.s.x-n.goal.x,n.s.y-n.goal.y):0;
     const sec=n.goal&&d>1.2&&last&&last.goal===goal&&Math.hypot(n.s.x-last.x,n.s.y-last.y)<.2?last.sec+1:0;
     stalled.set(id,{x:n.s.x,y:n.s.y,goal,sec});
     if(sec>=12&&(!long.has(id)||long.get(id).sec<sec))long.set(id,{name:n.d.name,town:n.d.town,hour,sec,x:n.s.x,y:n.s.y,goal,d,doing:n.doing,search:!!n.search});
    }
   }
   phases.push({hour,walking:f.stats.walking,walks:f.stats.walks-from.walks,jumps:f.stats.jumps-from.jumps,failed:f.stats.failed-from.failed,gaveUp:f.stats.gaveUp-from.gaveUp,stairs:f.stats.stairs-from.stairs});
 }
 console.log('TOWN200',JSON.stringify({actors:200,folk:f.list.length,goals:goals.length,coverage,seconds:540,phases,stalls:[...long.values()].sort((a,b)=>b.sec-a.sec),searchStarvation:[...starved.values()].sort((a,b)=>b.wait-a.wait),invalid,stats:f.stats,worldErrors:w.stats.errors}));
 assert.equal(w.stats.errors,0); assert.equal(invalid.length,0);
});
