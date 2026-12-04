// Standalone regression tests against actual source modules, no browser needed.
// Run: node --test tests/qa/adversarial-v0144.test.cjs
// Expected to FAIL on the audited build until the three defects are fixed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const clean=s=>s.replace(/<\/?script[^>]*>/g,'');
function rules(){
  return new Function(clean(read('src/rules.js'))+'\n'+clean(read('src/equipment.js'))+'\nreturn globalThis.SF;')();
}
test('generated server metadata matches canonical client version',()=>{
  const version=read('src/head.html').match(/<title>Shardfall v([^<]+)<\/title>/)[1];
  for(const name of ['world','population','economy']){
    assert.equal(JSON.parse(read('server/data/'+name+'.json')).build,version,name);
  }
});
test('nonstackable item quantity invariant at validation, audit, transfer and equip',()=>{
  const SF=rules();
  const ch={str:100,dex:50,pack:SF.newContainer('pack'),bank:SF.newContainer('bank'),equip:{}};
  const it=SF.newItem('dagger',3);ch.pack.items.push(it);
  const dest=SF.newContainer('bank');
  const results={shape:SF.itemShapeOk(it),audit:SF.EQ.audit(ch).ok,transfer:SF.transfer(ch.pack,dest,it.uid,3).ok};
  if(results.transfer) SF.transfer(dest,ch.pack,it.uid,3);
  results.equip=SF.EQ.equipItem(ch,{uid:it.uid}).ok;
  assert.deepEqual(results,{shape:false,audit:false,transfer:false,equip:false});
});
test('malformed save normalization leaves no multi-unit nonstackable instances',()=>{
  const SF=rules();
  const ch={str:100,dex:50,pack:SF.newContainer('pack'),bank:SF.newContainer('bank'),equip:{}};
  ch.pack.items.push(SF.newItem('dagger',3));
  SF.EQ.normalize(ch);
  assert.ok(ch.pack.items.every(it=>SF.ITEMS[it.id].stack||it.qty===1));
});
test('counter refuses multi-unit nonstackable order before calling purchase handler',()=>{
  const SF=rules(), source=read('src/game.js');
  const start=source.indexOf('for (const k in COUNTER_ACT)');
  assert.ok(start>=0,'counter action guard missing; update test adapter');
  const end=source.indexOf('return fn(d); }; }',start);
  assert.ok(end>=0,'counter action guard changed; update test adapter');
  const guard=source.slice(start,end+'return fn(d); }; }'.length);
  let calls=0;
  const ACT={buy:()=>{calls++;}};
  new Function('SF','ACT','COUNTER_ACT','atCounter','P','SHOPS','log','closePanel',guard)(SF,ACT,{buy:'shop'},()=>true,{talkTo:{role:'smith'}},{smith:['dagger','arrow']},()=>{},()=>{});
  ACT.buy({id:'dagger',n:2});
  assert.equal(calls,0,'invalid order reached purchase handler');
  ACT.buy({id:'dagger',n:1});
  ACT.buy({id:'arrow',n:10});
  assert.equal(calls,2,'valid orders must continue to work');
});
