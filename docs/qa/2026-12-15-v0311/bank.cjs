// Run from the repository root with node --import tsx. Disposable test database only.
const req=require('node:module').createRequire(process.cwd()+'/package.json');
const {startServer,Client,creation,WsClient,ADMIN_DB}=req('./tests/server/helpers.ts');
const assert=require('node:assert/strict');
const lib=n=>req('./server/src/world/'+n+'.ts');
(async()=>{
 assert.ok(['localhost','127.0.0.1'].includes(new URL(ADMIN_DB).hostname));
 const srv=await startServer();let w;
 try {
  const s=await srv.app.sessions.create({user:{id:'qa-'+crypto.randomUUID()},access_token:'x',refresh_token:'x',expires_at:Math.floor(Date.now()/1000)+3600});
  const c=new Client(srv.base);c.cookies.set('sf_session',s.token);c.csrf=s.csrf;
  const made=await c.post('/api/realms/anniabreen/characters',creation('Meadow'));
  assert.equal(made.status,201);const id=made.json.character.id;
  const t=lib('terrain').loadTerrain(process.cwd()),bank=lib('economy').loadEconomy(process.cwd(),t.hash).posts.find(p=>p.name==='Odile, banker');
  const spot=req('./shared/collision').nearestStand(t.world,bank.x,bank.y+1.2,6);
  await srv.db.query('update game.characters set position=$2 where id=$1',[id,JSON.stringify({map:'anniabreen',town:'quay',x:spot.x,y:spot.y})]);
  w=(await WsClient.open(srv,c)).w;w.send('hello',{characterId:id});await w.wait(m=>m.type==='welcome',12000);
  const at=(await w.wait(m=>m.type==='actor.enter'&&m.p.name===bank.name,8000)).p.nid;
  const ch=srv.app.world.actors.get(id).ch;
  for(const [def,q] of [['bandage',9],['gold',90]]){
   const totals=async()=>Object.fromEntries((await srv.db.query('select container,sum(qty)::int as n from game.items where character_id=$1 and item_def=$2 group by container',[id,def])).rows.map(r=>[r.container,r.n]));
   for(const action of ['deposit',q,'all','deposit',1,'deposit',1,1]){
    const op=action==='deposit'?'deposit':'withdraw',qty=typeof action==='number'?action:undefined;
    const from=op==='deposit'?'pack':'bank',to=op==='deposit'?'bank':'pack';
    const item=ch[from].items.find(i=>i.id===def),amount=qty??item.qty,before=await totals();
    const rid=w.send('counter',{op,at,item:item.sid,qty});
    await w.wait(m=>m.id===rid&&m.type==='combat'&&m.p.k==='saved',12000);
    const after=await totals(),row=(await srv.db.query('select op,items,detail,gold from game.econ_journal where actor=$1 order by seq desc limit 1',[id])).rows[0];
    assert.equal(row.op,'counter.'+op);assert.equal((after[to]||0)-(before[to]||0),amount);assert.equal((before[from]||0)-(after[from]||0),amount);
    const recorded=row.items.reduce((z,i)=>z+(i.def===def?i.qty:0),0);
    console.log(JSON.stringify({op,def,amount,before,after,recorded,entries:row.items.length,detail:row.detail,delta:Number(row.gold)}));
   }
  }
  await srv.app.gateway.itemQueue;await srv.app.living.save();await srv.app.gateway.itemQueue;
  const a=await lib('ledger').auditSupply(srv.app.db,'anniabreen');
  console.log(JSON.stringify({drift:a.drift,holdersOffCount:a.holdersOffCount}));
 } finally {w?.close();await srv.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
