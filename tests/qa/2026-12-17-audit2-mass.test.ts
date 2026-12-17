/* MP-06-02: secure two-party trade online (server/src/world/trade.ts, World.trade / tradeCommit, docs/server/TRADE.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import P = require('../../shared/protocol');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { allItems } from '../../server/src/world/items';
import { World, type Actor } from '../../server/src/world/world';
import { Ledger } from '../../server/src/world/ledger';
import { TRADE } from '../../server/src/world/trade';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const SETTLE = TRADE.settle;   // most tests accept at once; 'an acceptance counts only…' checks the wait
let n = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => { if(t === 'trade') out.push([a,t,p]); }); w.ledger = new Ledger(); w.onError = () => {};
  w.onInventory = a => saved.push(a.characterId); w.onPair = (a, b) => pairs.push([a.characterId, b.characterId]);
  return { w, out, pairs, saved };
}
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y)) return { x, y }; throw new Error('no spot'); }
function join(w: World, name: string, x: number, y: number, ch = person()) {
  ch.pack.items.push(SF.newItem('dagger', 1));   // something whole and tradeable in every backpack
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
function pair() {
  const o = spot(), env = world(), a = join(env.w, 'Ann', o.x, o.y), b = join(env.w, 'Bo', o.x + 1, o.y);
  env.w.step();   // each comes into the other's view
  return Object.assign(env, { a, b });
}
const give = (w: World, a: Actor, id: string, q: number) => { const it = SF.newItem(id, q); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const tradeMsgs = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'trade').map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor) => tradeMsgs(out, a).pop();
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
const nonGold = (a: Actor) => a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].trade && i.id !== 'gold' && !SF.ITEMS[i.id].stack);


test('200 actors exchange items and gold in overlapping trade sessions', () => {
  const {w,out,pairs,saved}=world();
  let actors: Actor[]=[]; let locs:{x:number,y:number}[]=[];
  for(let y=500;y<1400&&locs.length<100;y+=13) for(let x=800;x<2400&&locs.length<100;x+=15) {
    if(COL.canStand(T.world,x,y)&&COL.canStand(T.world,x+1,y))locs.push({x,y});
  }
  assert.equal(locs.length,100);
  for(let i=0;i<100;i++){
    const p=locs[i], a=join(w,'A'+i,p.x,p.y), b=join(w,'B'+i,p.x+1,p.y);
    for(const z of [a,b]){give(w,z,'gold',1000);give(w,z,'bandage',100);z.viewing=true;actors.push(z);}
  }
  const tally=()=>{const t:Record<string,number>={},ids=new Set<string>(); for(const a of actors)for(const it of allItems(a.ch)){t[it.id]=(t[it.id]||0)+it.qty;assert.ok(it.sid&&!ids.has(it.sid),'unique '+it.sid);ids.add(it.sid);assert.ok(SF.itemShapeOk(it));}return Object.entries(t).sort()};
  const base=tally(); let commits=0,cancels=0,stale=0,attempted=0,refusals:Record<string,number>={}; const tickMs:number[]=[];
  const ticks=(seconds:number)=>{for(let k=0;k<Math.ceil(seconds/MV.STEP);k++){const t=performance.now();w.step();tickMs.push(performance.now()-t)}};
  ticks(.2);
  const call=(a:Actor,p:any)=>{attempted++;const r=w.trade(a.characterId,p);if(r)refusals[r]=(refusals[r]||0)+1;return r};
  for(let round=0;round<10;round++){
    const active:{a:Actor,b:Actor,id:number,rev:number,staleRev?:number}[]=[];
    for(let i=0;i<100;i++){
      const a=actors[2*i+(round%2)],b=actors[2*i+1-(round%2)];
      assert.equal(call(a,{op:'open',nid:b.nid}),null,'open '+i);
      const id=last(out,a).id, band=a.ch.pack.items.find((it:any)=>it.id==='bandage'&&it.qty>=3);
      assert.ok(band);
      assert.equal(call(a,{op:'add',id,item:band.sid,qty:3}),null);
      assert.equal(call(b,{op:'gold',id,gold:7}),null);
      const rev=last(out,a).rev;
      if(i%10===0){assert.equal(call(a,{op:'cancel',id}),null);cancels++;continue;}
      active.push({a,b,id,rev});
    }
    ticks(SETTLE+.15);
    for(const {a,b,id,rev} of active){
      if(a.characterId.endsWith('1')){
        assert.equal(call(a,{op:'accept',id,rev:rev-1}),'The offer changed. Look again before you accept.');stale++;
      }
      assert.equal(call(a,{op:'accept',id,rev}),null);assert.equal(call(b,{op:'accept',id,rev}),null);commits++;
      assert.equal(last(out,b).k,'done');
    }
    assert.equal(w.trades.size,0);assert.deepEqual(tally(),base);assert.equal(pairs.length,commits);ticks(2.2);out.length=0;
  }
  tickMs.sort((a,b)=>a-b);
  console.log('MASS_TRADE',JSON.stringify({actors:actors.length,rounds:10,commits,cancels,stale,attempted,pairWrites:pairs.length,totals:base,refusals,ticks:tickMs.length,tickP95:tickMs[Math.floor(.95*tickMs.length)],tickMax:tickMs.at(-1),worldStats:w.stats}));
});
