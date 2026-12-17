/* QA-W2 (Grand QA, issue #434): a gameplay journey of one new adventurer, driven through the same World commands the gateway calls
   (counter, quest, item, target, setWar, resurrect, input, step), chained as one player would: the start kit, a purchase, a lesson,
   a starter quest, a fight with war mode, the loot, a death and a resurrection, the bank, and work afterwards. After every step the
   character's gold (pack + bank) and items are reconciled, the journal agrees with the purse, and the character can still walk. */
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
import { Ledger } from '../../server/src/world/ledger';
import { questBook, currentStep } from '../../server/src/world/quests';
import { World, COMBAT, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
/* the character as the gateway builds it: validateCreation, buildCharacter, rows */
function newcomer(name: string, town = 'abeerdoom') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town }); assert.ok(v.ok, JSON.stringify(v));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  return { ch, b };
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a,t,p)=>{if(t==="combat"&&p.k==="death")out.push([a,t,p]);}); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false); w.placeKeepers('realm');
  const ledger = new Ledger(); w.ledger = ledger;
  return { w, out, saved, ledger, pop: w.population('realm', false)! };
}
function join(w: World, name: string, ch: any, b: any, at?: { x: number; y: number }) {
  const pos = at || b.position;
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: b.startingTown, equip: {} }, position: pos, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: b.boundShrine }).actor;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function standBeside(w: World, a: Actor, who: string) {
  const k = keeper(w, who); assert.ok(k, who + ' keeps a post'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p);
  a.s.x = p.x; a.s.y = p.y; (w as any).place(a); return k;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (ch: any) => SF.count(ch.pack, 'gold') + SF.count(ch.bank, 'gold');
const items = (ch: any) => ch.pack.items.concat(ch.bank.items, Object.values(ch.equip).filter(Boolean));
let seq = 0;
/* the softlock check: some direction really moves the character, as the client's input would */
function canWalk(w: World, a: Actor, what: string) {
  const x0 = a.s.x, y0 = a.s.y; let best = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    a.s.x = x0; a.s.y = y0; (w as any).place(a);
    for (let i = 0; i < 6; i++) { w.input(a.characterId, [{ s: ++seq, x: dx, y: dy, w: 1 } as any]); w.step(); }
    best = Math.max(best, Math.hypot(a.s.x - x0, a.s.y - y0));
  }
  a.s.x = x0; a.s.y = y0; (w as any).place(a); w.step();
  assert.ok(best > .2, what + ': the character can still move (moved ' + best.toFixed(2) + ')');
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
/* no two items share a sid, and the count of every id is what the sum of its stacks says */
function uniqueSids(ch: any, what: string) {
  const seen = new Set<string>(); for (const it of items(ch)) { if (!it.sid) continue; assert.ok(!seen.has(it.sid), what + ': duplicate sid ' + it.sid + ' (' + it.id + ')'); seen.add(it.sid); }
}


test('200 starter-kit warriors against concurrent real rat actors',()=>{
 const {w,pop,ledger}=world();pop.clear();
 const spots:{x:number,y:number}[]=[];
 const stand=(x:number,y:number)=>COL.canStand(T.world,x,y)&&!(DATA.ground[Math.floor(y)*T.world.W+Math.floor(x)]&1)&&!COL.stairAt(T.world,x,y);
 for(let y=400;y<1400&&spots.length<200;y+=25)for(let x=700;x<2500&&spots.length<200;x+=25){
   let ok=true;for(let dy=-2;dy<=2&&ok;dy++)for(let dx=-2;dx<=2&&ok;dx++)ok=stand(x+dx+.5,y+dy+.5);
   if(ok)spots.push({x:x+.5,y:y+.5});
 }
 assert.equal(spots.length,200);
 const roster:{a:Actor,rat:any,gold:number}[]=[];
 const rk=DATA.spawners.find((s:any)=>s.type==='rat'&&!String(s.key).startsWith('tut:'))!.key;
 for(let i=0;i<200;i++){
  const p=spots[i],name='Warrior'+i,{ch,b}=newcomer(name);
  const a=join(w,name,ch,b,p);a.viewing=true;
  const rat=pop.spawnAt(rk,p.x+1,p.y);assert.ok(rat,'spawn '+i);
  roster.push({a,rat,gold:gold(ch)});
 }
 w.step();
 let starts=0;for(const {a,rat} of roster){assert.equal(w.setWar(a.characterId,true),null);const r=w.target(a.characterId,rat.nid);if(!r)starts++;else console.log('TARGET_REFUSED',a.characterId,r);}
 assert.equal(starts,200);
 const ms:number[]=[];let simulated=0;
 for(let k=0;k<Math.round(100/MV.STEP);k++){
  const t=performance.now();w.step();ms.push(performance.now()-t);simulated+=MV.STEP;
  if(roster.every(({a,rat})=>a.ghost||rat.dead))break;
 }
 let kills=0,dead=0,looted=0,lootGold=0,refused=0,standing=0,other=0;let seen=new Set<string>();
 for(const {a,rat,gold:g0} of roster){
  if(a.ghost)dead++;else standing++;
  if(rat.dead)kills++;else other++;
  if(!a.ghost&&rat.dead){
   const body=[...w.remains.values()].find((r:any)=>r.mon==='rat'&&r.kc===a.characterId&&r.cont.items.length);
   if(body){const g=body.cont.items.filter((it:any)=>it.id==='gold').reduce((s:number,it:any)=>s+it.qty,0);
    const p=COL.nearestStand(T.world,body.s.x,body.s.y,3)!;a.s.x=p.x;a.s.y=p.y;(w as any).place(a);
    const before=gold(a.ch);const err=w.item(a.characterId,{op:'takeall',from:body.nid});
    if(!err){looted++;lootGold+=g;assert.equal(gold(a.ch)-before,g,'loot coins');assert.equal(body.cont.items.length,0);assert.notEqual(w.item(a.characterId,{op:'takeall',from:body.nid}),null);}
    else refused++;
   }
  }
  for(const it of items(a.ch)){assert.ok(it.sid&&!seen.has(it.sid),'duplicate '+it.sid);seen.add(it.sid);assert.ok(SF.itemShapeOk(it));}
 }
 ms.sort((a,b)=>a-b);console.log('PVE200',JSON.stringify({players:roster.length,starts,kills,dead,standing,notKilled:other,looted,lootGold,refused,simulated,ticks:ms.length,tickP95:ms[Math.floor(ms.length*.95)],tickMax:ms.at(-1),worldErrors:w.stats.errors,creatureKills:w.stats.creatureKills}));
 assert.equal(w.stats.errors,0);assert.equal(w.stats.undoFailed,0);
});
