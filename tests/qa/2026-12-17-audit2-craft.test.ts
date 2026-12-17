/* MP-05-05 crafting online: smelting, the recipe registry, quality, the maker's mark, what a failure costs and repairs on the
   server, by the offline game's rules (game.js craftStation / startCraft / finishCraft / the repair task, src/rules.js
   SF.craftPlan / SF.craftAttempt / SF.repair) with the server's random stream. Stations come from the game build
   (server/data/resources.json); every attempt is one command, journaled and saved at once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import P = require('../../shared/protocol');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadEconomy } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import { stationFor, planFor, refuseCraft, attempt } from '../../server/src/world/craft';
import { Ledger } from '../../server/src/world/ledger';
import { World, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({},loadPopulation(ROOT,T),{spawners:[]}); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function smith() {
  const v = R.validateCreation({ name: 'Mara', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a,t,p)=>{if(t==="craft")out.push([a,t,p]);}); w.onInventory = a => saved.push(a.characterId);
  const led = new Ledger(); w.ledger = led;
  return { w, out, saved, led };
}
function join(w: World, name: string, x: number, y: number, ch = smith()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const give = (a: Actor, id: string, qty = 1, extra?: any) => { a.ch.pack.items.push(SF.newItem(id, qty, extra)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
/* the Quay smithy: a forge and an anvil two tiles apart */
const st = (k: string, near: [number, number]) => RES.stations.filter(s => s[0] === k).sort((p, q) => Math.hypot(p[1] - near[0], p[2] - near[1]) - Math.hypot(q[1] - near[0], q[2] - near[1]))[0];
const FORGE = st('forge', [80, 272]), ANVIL = st('anvil', [80, 272]), BENCH = st('bench', [64, 326]);
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}


test('200 simultaneous crafters: 1,000 smelts and 1,000 tailoring batches',()=>{
 const {w,out,led,saved}=world();const roster:{a:Actor,rid:string,input:string,output:string,beforeIn:number,beforeOut:number}[]=[];
 const stations=RES.stations.filter(s=>['forge','bench'].includes(s[0]));
 for(let i=0;i<200;i++){
  const smelt=i<100,rid=smelt?'ironbar':'bandage',input=smelt?'ore':'cloth',output=smelt?'ironbar':'bandage';
  const pool=stations.filter(s=>s[0]===(smelt?'forge':'bench')); const s=pool[i%pool.length],pos=beside(s[1],s[2]);
  const a=join(w,'Crafter'+i,pos.x,pos.y);a.viewing=true;
  setSkill(a,smelt?'blacksmithy':'tailoring',100);a.ch.statLocks={str:'lock',dex:'lock',int:'lock'};
  give(a,input,smelt?30:20);if(!smelt)give(a,'sewkit');w.inventoryChanged(a,false);
  roster.push({a,rid,input,output,beforeIn:count(a,input),beforeOut:count(a,output)});
 }
 w.step();for(const {a,rid} of roster)assert.equal(w.craft(a.characterId,{op:'make',rid,n:10}),null,a.characterId);
 let ms:number[]=[];for(let k=0;k<2000&&roster.some(({a})=>a.craft);k++){const t=performance.now();w.step();ms.push(performance.now()-t);}
 let attempts=0,success=0,failed=0,consumedOre=0,consumedCloth=0,bars=0,bands=0,rows=0,ids=new Set<string>();
 for(const {a,rid,input,output,beforeIn,beforeOut} of roster){
  const done=msgs(out,a,'craft').filter(m=>m.k==='made');assert.equal(done.length,10,a.characterId);attempts+=done.length;
  const pass=done.filter(m=>m.success).length,fail=done.length-pass;success+=pass;failed+=fail;
  const taken=beforeIn-count(a,input),made=count(a,output)-beforeOut;assert.equal(taken,pass*(rid==='ironbar'?3:2)+fail);assert.equal(made,pass*(rid==='ironbar'?1:5));
  if(rid==='ironbar'){consumedOre+=taken;bars+=made;}else{consumedCloth+=taken;bands+=made;}
  const r=led.takeCharacter(a.characterId).filter(x=>x.op.startsWith('craft.'));assert.equal(r.length,10);rows+=r.length;
  for(const it of [...a.ch.pack.items,...a.ch.bank.items,...Object.values(a.ch.equip).filter(Boolean)] as any[]){assert.ok(it.sid&&!ids.has(it.sid));ids.add(it.sid);assert.ok(SF.itemShapeOk(it));}
 }
 ms.sort((a,b)=>a-b);console.log('CRAFT200',JSON.stringify({players:200,attempts,success,failed,consumedOre,consumedCloth,bars,bands,rows,ticks:ms.length,tickP95:ms[Math.floor(.95*ms.length)],tickMax:ms.at(-1),worldErrors:w.stats.errors}));
 assert.equal(w.stats.errors,0);
});
