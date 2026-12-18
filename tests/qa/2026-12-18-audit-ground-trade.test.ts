import test from 'node:test';
import assert from 'node:assert/strict';
import {world,character,join,give,openSpots,secs,SF,census,journal,uid,timing} from './2026-12-17-ga2-lib';
import HS = require('../../shared/housing');
import {ITEMS} from '../../server/src/world/items';
const skills: [string,number][] = [['swordsmanship',50],['tactics',30],['healing',20]];
function fixedPile(name:string,life:number){
  const {w}=world({spawners:false});const [o]=openSpots(w,1);const a=join(w,'Tester',o.x,o.y,character('Tester',skills));
  give(a.ch,'bandage',3);const loot=a.ch.pack.items.find((i:any)=>i.id==='bandage');const special=SF.newItem('gold',50);special.sid=uid();
  const p=(w as any).addRemains(a.realmId,{name,items:[special],x:o.x,y:o.y,sect:0,life,pile:true});
  const expiry=p.expires;
  assert.equal(w.command(a.characterId,()=>w.item(a.characterId,{op:'drop',item:loot.sid,qty:1})),null);
  return {w,p,expiry,a};
}
test('ruins must retain their one-hour lifetime when a passerby drops an ordinary bandage',()=>{
  const {w,p,expiry}=fixedPile(HS.RUINS_PREFIX+'a cottage',HS.RUINS_LIFE_S);
  console.log('ruins',JSON.stringify({before:expiry,after:p.expires,items:p.cont.items.map((i:any)=>[i.id,i.qty]),piles:w.remains.size}));
  assert.equal(p.expires,expiry,'normal dropping must not shorten the ruin lifetime');
});
test('Tobin cargo must not get mixed with player rubbish or change its own expiry',()=>{
  const {w,p,expiry}=fixedPile("Tobin's cargo",ITEMS.corpseLife);
  console.log('cargo',JSON.stringify({before:expiry,after:p.expires,items:p.cont.items.map((i:any)=>[i.id,i.qty]),piles:w.remains.size}));
  assert.equal(p.expires,expiry); assert.equal(p.cont.items.length,1);
});
test('100 simultaneous trade pairs: revisions, cancellation, completion, units and gold',()=>{
  const {w,L}=world({spawners:false});const errors:any[]=[];w.onError=(...e:any[])=>errors.push(e);const spots=openSpots(w,100);assert.equal(spots.length,100);
  const pairs=spots.map((s,i)=>{const a=join(w,'Seller'+i,s.x-.6,s.y,character('Seller'+i,skills)),b=join(w,'Buyer'+i,s.x+.6,s.y,character('Buyer'+i,skills)); give(a.ch,'bandage',8);const item=a.ch.pack.items.find((i:any)=>i.id==='bandage');give(b.ch,'gold',50);return {a,b,item};});
  secs(w,1);const before=census(w);const p=timing(w);
  for(const {a,b,item} of pairs){assert.equal(w.trade(a.characterId,{op:'open',nid:b.nid}),null);const t=(w as any).tradeBy.get(a.characterId);assert.equal(w.trade(a.characterId,{op:'add',id:t.id,item:item.sid,qty:3}),null);assert.equal(w.trade(b.characterId,{op:'gold',id:t.id,gold:7}),null);}
  secs(w,2);let cancelled=0,stale=0,done=0;
  for(let i=0;i<100;i++){const {a,b}=pairs[i],t=(w as any).tradeBy.get(a.characterId);if(i%4===0){assert.equal(w.trade(a.characterId,{op:'cancel',id:t.id}),null);cancelled++;continue;}const old=t.rev;assert.equal(w.trade(a.characterId,{op:'accept',id:t.id,rev:old}),null);if(i%4===1){assert.equal(w.trade(b.characterId,{op:'gold',id:t.id,gold:9}),null);assert.match(w.trade(b.characterId,{op:'accept',id:t.id,rev:old})!,/offer changed/i);assert.equal(t.a.ok,false);stale++;continue;}assert.equal(w.trade(b.characterId,{op:'accept',id:t.id,rev:t.rev}),null);done++;}
  secs(w,2);for(let i=1;i<100;i+=4){const {a,b}=pairs[i],t=(w as any).tradeBy.get(a.characterId);assert.equal(w.trade(a.characterId,{op:'accept',id:t.id,rev:t.rev}),null);assert.equal(w.trade(b.characterId,{op:'accept',id:t.id,rev:t.rev}),null);done++;}
  const after=census(w);assert.deepEqual(after.units,before.units);assert.equal(after.supply,before.supply);assert.deepEqual(after.dupes,[]);assert.deepEqual(after.bad,[]);assert.equal(errors.length,0);assert.equal((w as any).trades.size,0);assert.equal(journal(L).filter(e=>e.op==='trade').length,75);
  console.log('trade',JSON.stringify({actors:w.actors.size,cancelled,stale,done,supply:after.supply,errors:errors.length,timing:p.summary()}));
});
test('Tobin reclaiming his cargo must not reclaim a bystander’s dropped bandage',()=>{
  const {w}=world({spawners:false}); const [o]=openSpots(w,1);const a=join(w,'Tester',o.x,o.y,character('Tester',skills));const band=a.ch.pack.items.find((i:any)=>i.id==='bandage');assert.ok(band);
  const id=(w as any).dropCargo(a.realmId,o.x,o.y,[{id:'cookedmeat',qty:4}]);assert.ok(id);
  assert.equal(w.command(a.characterId,()=>w.item(a.characterId,{op:'drop',item:band.sid,qty:1})),null);
  const loot=(w as any).takeBackCargo(a.realmId,id);console.log('reclaimed',JSON.stringify({loot,remaining:[...w.remains.values()].flatMap(r=>r.cont.items.map((it:any)=>[it.id,it.qty]))}));
  assert.ok(!loot.some((it:any)=>it.id==='bandage'),'merchant must not take a player’s dropped bandage');
});
test('ordinary nearby piles still merge and keep all the dropped items',()=>{
  const {w}=world({spawners:false}); const [o]=openSpots(w,1);const a=join(w,'Tester',o.x,o.y,character('Tester',skills));const band=a.ch.pack.items.find((i:any)=>i.id==='bandage');assert.ok(band);
  assert.equal(w.item(a.characterId,{op:'drop',item:band.sid,qty:1}),null);assert.equal(w.item(a.characterId,{op:'drop',item:band.sid,qty:1}),null);
  assert.equal(w.remains.size,1);assert.equal([...w.remains.values()][0].cont.items.reduce((s:number,it:any)=>s+it.qty,0),2);
});
