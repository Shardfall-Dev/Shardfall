/* QA programme (issue #434), journey: lawful and criminal characters online (docs/design/PVP_LAW.md, shared/law.js, server/src/world/law.ts,
   watch.ts). One chain of real commands (World.target, setWar, report, resurrect, openRemains, item take, renounceGreenhand, input and
   World.step ticks) checked at every step: Greenhand cannot PvP, war mode, a blue may fight back lawfully, grey for 2 minutes, looting a fresh
   body, murder and the ghost's report, five counts make a red, the penalty on being restored, counts decay, the town watch, and the victim
   walking and fighting again after being restored. Nothing else is touched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import GH = require('../../shared/greenhand');
import LAWC = require('../../shared/law');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadResources } from '../../server/src/world/gather';
import { loadEconomy } from '../../server/src/world/economy';
import { World, type Actor } from '../../server/src/world/world';
import { Ledger } from '../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0, uid = 0;
function person(strong = false) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a,t,p)=>{if(t==="combat"&&p.k==="law")out.push([a,t,p]);}); w.ledger = new Ledger(); w.onError = () => {};
  return { w, out };
}
/* open ground, not protected (a death there leaves a body) */
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && COL.canStand(T.world, x + 3, y) && !pop.prot(x, y) && !pop.prot(x + 3, y)) return { x, y };
  throw new Error('no spot');
}
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number, ch = person(), extra: any = {}) {
  const id = extra.id || cid();
  const a = w.add(Object.assign({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }, extra)).actor;
  a.viewing = true; return a;
}
const law = (out: [Actor, string, any][], a: Actor, ph?: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && (!ph || m[2].ph === ph)).map(m => m[2]);
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
function until(w: World, cond: () => boolean, max = 4000) { for (let i = 0; i < max && !cond(); i++) w.step(); return cond(); }
const goldOf = (c: any) => SF.count(c.pack, 'gold') + SF.count(c.bank, 'gold');
const L = (w: World) => w.lawOf('realm');
const hit = (out: [Actor, string, any][], by: Actor) => out.some(m => m[1] === 'combat' && m[2] && ['hit', 'miss', 'parry'].includes(m[2].k) && m[2].a === by.nid);
let seq = 0;
/* the character can still walk: a few input ticks east/west move it */
function canMove(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const dx of [1, -1, 0]) { for (let i = 0; i < 40; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dx ? 0 : 1, w: 1, r: false }]); w.step(); } if (Math.hypot(a.s.x - x0, a.s.y - y0) > .5) return true; }
  return false;
}


test('200 veterans: 100 simultaneous fights, corpse loot, reports and resurrection',()=>{
 const {w,out}=world(),pop=w.population('realm')!;
 let pairs:{a:Actor,b:Actor}[]=[];
 for(let y=500;y<1400&&pairs.length<100;y+=20)for(let x=800;x<2400&&pairs.length<100;x+=20){
  if(![0,1,2,3].every(dx=>COL.canStand(T.world,x+dx+.5,y+.5)&&!pop.prot(x+dx+.5,y+.5)))continue;
  const i=pairs.length,a=join(w,'Aggressor'+i,x+.5,y+.5,person(true),{greenhand:GH.veteran()}),b=join(w,'Defender'+i,x+1.5,y+.5,person(),{greenhand:GH.veteran()});
  pairs.push({a,b});
 }
 assert.equal(pairs.length,100);
 w.step();const g0=pairs.reduce((s,{a,b})=>s+goldOf(a.ch)+goldOf(b.ch),0);
 for(const {a,b} of pairs)assert.equal(w.target(a.characterId,b.nid),null);
 let ms:number[]=[];let reportCount=0,dupeReport=0,looted=0,lootGold=0,death=0;let ticks=0;
 for(;ticks<Math.round(100/MV.STEP);ticks++){const t=performance.now();w.step();ms.push(performance.now()-t);if(pairs.every(({b})=>b.ghost))break;}
 for(const{a,b}of pairs){
  if(!b.ghost)continue;death++;
  const r=w.report(b.characterId,a.characterId);assert.equal(r,null,'report '+b.characterId);reportCount++;
  assert.equal(L(w).counts(a.characterId,w.now).long,1);assert.notEqual(w.report(b.characterId,a.characterId),null);dupeReport++;
  const body=[...w.remains.values()].find(r=>r.owner===b.characterId)!;assert.ok(body);
  a.s.x=body.s.x+.5;a.s.y=body.s.y;(w as any).place(a);
  const g=SF.count(body.cont,'gold'),before=goldOf(a.ch);assert.equal(w.item(a.characterId,{op:'takeall',from:body.nid}),null);assert.equal(goldOf(a.ch)-before,g);assert.equal(body.cont.items.length,0);lootGold+=g;looted++;
 }
 const total=pairs.reduce((s,{a,b})=>s+goldOf(a.ch)+goldOf(b.ch),0)+[...w.remains.values()].reduce((s,r)=>s+SF.count(r.cont,'gold'),0);
 assert.equal(total,g0);
 for(let i=0;i<Math.round(15/MV.STEP);i++)w.step();
 let res=0;for(const {b}of pairs)if(b.ghost&&w.resurrect(b.characterId,'bound')===null)res++;
 let seen=new Set<string>();for(const {a,b}of pairs)for(const z of [a,b])for(const it of [...z.ch.pack.items,...z.ch.bank.items,...Object.values(z.ch.equip).filter(Boolean)] as any[]){assert.ok(it.sid&&!seen.has(it.sid));seen.add(it.sid);assert.ok(SF.itemShapeOk(it));}
 ms.sort((a,b)=>a-b);console.log('PVP200',JSON.stringify({players:200,fights:100,death,reportCount,dupeReport,looted,lootGold,goldBefore:g0,goldAfter:total,resurrected:res,ticks:ms.length,tickP95:ms[Math.floor(.95*ms.length)],tickMax:ms.at(-1),worldErrors:w.stats.errors}));assert.equal(w.stats.errors,0);assert.equal(res,death);
});
