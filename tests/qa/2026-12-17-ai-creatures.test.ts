/* Server Creatures v1: the exported population, the world clock, spawning, footing, senses and choices, tiers, interest. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, ACTIVE_RADIUS, type Creature } from '../../server/src/world/creatures';
import { World, type Actor } from '../../server/src/world/world';

import os = require('node:os');

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;   // 120-minute day: 300 s per game hour
const info = (name: string) => ({ characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
function world(hour = 12, seed = 1999) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const join = (w: World, name: string, x: number, y: number) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: info(name), position: { x, y }, stam: ctx.stamMax, ctx }).actor;
const pop = (w: World) => w.populations.get('realm')!;
const dist = (a: { s: { x: number; y: number } }, b: { s: { x: number; y: number } }) => Math.hypot(a.s.x - b.s.x, a.s.y - b.s.y);
/* a creature-standable open patch at least `r` tiles around, away from protected ground, found by search so the test follows the map */
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
const sees = (ax: number, ay: number, bx: number, by: number) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / .25); for (let i = 1; i < n; i++) if (DATA.sightBlock[COL.tileAt(T.world, Math.floor(ax + (bx - ax) * i / n), Math.floor(ay + (by - ay) * i / n))]) return false; return true; };
function openPatch(_w: World | null, r: number, from = [700, 400]) {
  for (let y = from[1]; y < 1400; y += 7) for (let x = from[0]; x < 2500; x += 9) {
    let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    if (ok && sees(x - r, y, x + r, y) && sees(x, y - r, x, y + r)) return { x, y };
  }
  throw new Error('no open patch');
}
const keyOf = (type: string) => { const s = DATA.spawners.find(o => o.type === type); assert.ok(s, 'a ' + type + ' spawner exists'); return s!.key; };


test('Mynoc Cemetery return: after successful fence pursuit, retrace to original spawn',()=>{
 const {w}=world(20);w.setSink(()=>{});
 const a=join(w,'Prey',1292.5,331.5),p=pop(w);p.clear();
 const c=p.spawnAt(keyOf('skeleton'),1292.5,325.5)!; assert.ok(c);
 const home={...c.home};c.state='stalk';c.target=a.nid;
 let reached=false;for(let i=0;i<600;i++){w.step();if(dist(c,a)<1.5){reached=true;break}}
 assert.ok(reached,'control: pursuit reached far side');const at={...c.s};
 // A distant watcher keeps the scene active without becoming a fresh quarry.
 join(w,'Watcher',1292.5,360.5);w.remove('Prey');
 // Suppress new quarry selection, not movement or return logic, to isolate return.
 c.thinkAt=1e12;
 const route=(p as any).pathFor(c,home.x,home.y);assert.ok(route,'there is a walkable route back');
 let min=Infinity,homeChanged=false,states:Record<string,number>={},samples:any[]=[];
 for(let i=0;i<1600;i++){w.step();min=Math.min(min,Math.hypot(c.s.x-home.x,c.s.y-home.y));homeChanged ||= c.home.x!==home.x||c.home.y!==home.y;states[c.state]=(states[c.state]||0)+1;
 if(i%200===199)samples.push({t:(i+1)*MV.STEP,x:+c.s.x.toFixed(2),y:+c.s.y.toFixed(2),state:c.state,why:c.why,home:c.home});}
 console.log('FENCE_RETURN',JSON.stringify({home,at,route,final:c.s,min,homeChanged,states,samples,errors:w.stats.errors}));
 assert.ok(min<1.2&&!homeChanged,'must return to original reachable home without moving the spawn anchor');
});
test('200 observers, natural aggro and movement across 200 real terrain sites',()=>{
 const {w}=world(12,21);w.setSink(()=>{}); const roster:{a:Actor,c:Creature,initial:any,best:number,stalk:boolean,strike:boolean,invalid:boolean,stalled:number,maxStall:number,last:number}[]=[];
 const spots:{x:number,y:number}[]=[];
 for(let y=450;y<1600&&spots.length<200;y+=30)for(let x=700;x<2500&&spots.length<200;x+=30){
  let ok=true;for(let dy=-2;dy<=2&&ok;dy++)for(let dx=-2;dx<=8&&ok;dx++)ok=stand(x+dx+.5,y+dy+.5);
  if(ok&&sees(x+.5,y+.5,x+6.5,y+.5))spots.push({x:x+.5,y:y+.5});
 }
 assert.equal(spots.length,200);
 const types=['hound','skeleton','boar','dire_wolf'];
 for(let i=0;i<200;i++){const s=spots[i],a=join(w,'Observer'+i,s.x+6,s.y);a.viewing=true;
  const p=pop(w);if(i===0)p.clear();const c=p.spawnAt(keyOf(types[i%4]),s.x,s.y)!;assert.ok(c);
  roster.push({a,c,initial:{...c.s},best:dist(c,a),stalk:false,strike:false,invalid:false,stalled:0,maxStall:0,last:dist(c,a)});
 }
 const p=pop(w);const initialStrikes=p.stats.strikes;
 const times:number[]=[];
 for(let i=0;i<600;i++){const t=performance.now();w.step();times.push(performance.now()-t);
  for(const z of roster){const {a,c}=z,d=dist(c,a);z.best=Math.min(z.best,d);z.stalk ||= c.state==='stalk'||c.state==='tele'||c.state==='rec';z.strike ||= c.state==='tele'||c.state==='rec';z.invalid ||= !p.stand(c.s.x,c.s.y);
   if(i%20===19){z.stalled=c.state==='stalk'&&d>2&&d>z.last-.1?z.stalled+1:0;z.maxStall=Math.max(z.stalled,z.maxStall);z.last=d;}
  }
 }
 const byType:any={};for(const z of roster){const t=byType[z.c.type]||={count:0,aggro:0,attack:0,invalid:0,stalls:0};t.count++;t.aggro+=+z.stalk;t.attack+=+z.strike;t.invalid+=+z.invalid;t.stalls+=+(z.maxStall>=4);}
 times.sort((a,b)=>a-b);console.log('AI200',JSON.stringify({actors:200,seconds:30,byType,strikes:p.stats.strikes-initialStrikes,worldErrors:w.stats.errors,tickP95:times[Math.floor(times.length*.95)],tickMax:times.at(-1),popStats:p.stats}));
 assert.equal(w.stats.errors,0);assert.ok(roster.every(z=>!z.invalid));assert.ok(roster.some(z=>z.strike));
});
