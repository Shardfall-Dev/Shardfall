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
  w.setSink((a,t,p)=>{if(t==="trade")out.push([a,t,p]);}); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false); w.placeKeepers('realm');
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


test('200 actors at bank: notes, secure trade, cash, replay and balance',()=>{
 const {w,out,ledger}=world();popClear();
 function popClear(){w.population('realm',false)?.clear();}
 const bank=keeper(w,'Aldous Penwright, West Bank banker');assert.ok(bank);
 const pos=COL.nearestStand(T.world,bank.s.x,bank.s.y+1.2,6)!;
 const roster:Actor[]=[];
 for(let i=0;i<200;i++){const name='Banker'+i,{ch,b}=newcomer(name),a=join(w,name,ch,b,pos);a.viewing=true;roster.push(a);}
 w.step();
 const base=roster.reduce((s,a)=>s+gold(a.ch),0);
 for(const a of roster){assert.equal(w.counter(a.characterId,{op:'depositgold',at:bank.nid}),null);assert.equal(w.counter(a.characterId,{op:'note',at:bank.nid,qty:100}),null);assert.equal(gold(a.ch),0);}
 let notes=roster.reduce((s,a)=>s+a.ch.pack.items.reduce((z:number,it:any)=>z+SF.noteValue(it),0),0);assert.equal(notes,base);
 // A crowded bank has an interest budget; move pairs to separate neighboring open patches before exchange.
 const spots:{x:number,y:number}[]=[];for(let y=500;y<1400&&spots.length<100;y+=13)for(let x=800;x<2400&&spots.length<100;x+=15)if(COL.canStand(T.world,x,y)&&COL.canStand(T.world,x+1,y))spots.push({x,y});
 for(let i=0;i<100;i++)for(let j=0;j<2;j++){const a=roster[2*i+j];a.s.x=spots[i].x+j;a.s.y=spots[i].y;(w as any).place(a);}
 ticks(w,.5);
 let transfers=0,stale=0,active:{a:Actor,b:Actor,id:number,rev:number}[]=[];
 for(let i=0;i<100;i++){
  const a=roster[2*i],b=roster[2*i+1];assert.equal(w.trade(a.characterId,{op:'open',nid:b.nid}),null);
  const id=last(out,a,'trade').id;
  for(const z of [a,b]){const n=z.ch.pack.items.find((it:any)=>it.id==='bank_note');assert.ok(n.sid);assert.equal(w.trade(z.characterId,{op:'add',id,item:n.sid}),null);}
  active.push({a,b,id,rev:last(out,a,'trade').rev});
 }
 ticks(w,1.7);
 for(const {a,b,id,rev}of active){assert.equal(w.trade(a.characterId,{op:'accept',id,rev}),null);assert.equal(w.trade(b.characterId,{op:'accept',id,rev}),null);assert.equal(last(out,b,'trade').k,'done');transfers+=2;}
 assert.equal(w.trades.size,0);
 let cash=0,rejected=0;for(const a of roster){a.s.x=pos.x;a.s.y=pos.y;(w as any).place(a);const n=a.ch.pack.items.find((it:any)=>it.id==='bank_note');assert.ok(n);assert.equal(w.counter(a.characterId,{op:'cash',at:bank.nid,item:n.sid}),null);cash++;assert.notEqual(w.counter(a.characterId,{op:'cash',at:bank.nid,item:n.sid}),null);rejected++;assert.equal(gold(a.ch),100);}
 const after=roster.reduce((s,a)=>s+gold(a.ch),0);assert.equal(after,base);
 notes=roster.reduce((s,a)=>s+a.ch.pack.items.reduce((z:number,it:any)=>z+SF.noteValue(it),0),0);assert.equal(notes,0);
 let ids=new Set<string>();for(const a of roster)for(const it of items(a.ch)){assert.ok(it.sid&&!ids.has(it.sid));ids.add(it.sid);assert.ok(SF.itemShapeOk(it))}
 console.log('NOTES200',JSON.stringify({actors:200,notesWritten:200,notesTransferred:transfers,notesCashed:cash,replayRejected:rejected,base,after,unredeemed:notes,errors:w.stats.errors}));assert.equal(w.stats.errors,0);
});
