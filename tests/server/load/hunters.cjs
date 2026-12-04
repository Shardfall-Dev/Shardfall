/* Active hunting load test; real gateway, World, Population and PostgreSQL. Never run against production.
 * BOTS=200 DURATION=1800 SCENARIO=distributed node --import tsx tests/server/load/hunters.cjs
 * SCENARIO=crowded places all hunters around Abeerdoom cemetery. Only initial positions are seeded.
 * No game rules changed. Reports are JSON even when a threshold fails. */
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const { performance, monitorEventLoopDelay } = require('node:perf_hooks');
const WebSocket = require('ws');
const { startServer, creation, ADMIN_DB, AUTH_URL, sleep } = require('../helpers.ts');
const P = require('../../../shared/protocol');
const COL = require('../../../shared/collision');
const { allItems, rowsOf } = require('../../../server/src/world/items.ts');
const data = require('../../../server/data/population.json');
const N = Number(process.env.BOTS || 200);
const DURATION = Number(process.env.DURATION || 1800);
const scenario = process.env.SCENARIO || 'distributed';
const seed = Number(process.env.SEED || 1999) >>> 0;
const reportPath = process.env.HUNTER_REPORT || '';
if (!Number.isInteger(N) || N < 1 || N > 1000 || !Number.isInteger(DURATION) || DURATION < 10 || DURATION > 7200 || !['distributed','crowded'].includes(scenario)) throw Error('Invalid BOTS, DURATION or SCENARIO');
for (const url of [ADMIN_DB, AUTH_URL]) if (!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) throw Error('Only local test DB and auth endpoints allowed');
let state = seed;
function rnd() { state = (Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; }
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const sum = (arr,f) => arr.reduce((n,x)=>n+f(x),0);
const round = n => +n.toFixed(3);
function stats(a) { const s = a.slice().sort((x,y)=>x-y); const q=p=>s.length ? round(s[Math.ceil(s.length*p)-1]) : null; return {n:s.length,avg:s.length?round(sum(s,x=>x)/s.length):null,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)}; }
const gold = items => sum(items,i=>i.id==='gold'?i.qty:0);
function addCounts(out,items,sign=1) { for(const i of items) out[i.id]=(out[i.id]||0)+sign*i.qty; }
function inventorySnapshot(w) {
  const counts={}, ids=new Set(), duplicates=[], invalid=[];
  function take(items) { addCounts(counts,items); for(const i of items) { if(!i.sid||ids.has(i.sid)) {if(duplicates.length<20)duplicates.push(i.sid||'missing');} ids.add(i.sid); if(!Number.isSafeInteger(i.qty)||i.qty<=0) {if(invalid.length<20)invalid.push(i.id);} } }
  for(const a of w.actors.values()) if(a.ch) take(allItems(a.ch));
  for(const r of w.remains.values()) take(r.cont.items);
  return {counts,duplicates,invalid,uniqueIds:ids.size};
}
function selectSites(world) {
  const candidates=data.spawners.filter(s=>s.max>0 && ['hostile','territorial'].includes(data.species[s.type].temper) && data.species[s.type].hp<=80);
  const pop=world.populations.get('anniabreen');
  if(!pop) throw Error('anniabreen population not available');
  const capital=candidates.filter(s=>s.region==='graves:abeerdoom');
  if(!capital.length) throw Error('Abeerdoom cemetery spawners not found');
  if(scenario==='crowded') return [capital[0]];
  const sorted=candidates.sort((a,b)=>b.max-a.max||a.key.localeCompare(b.key)); const out=[];
  for(const s of sorted) { if(out.every(o=>dist(o,s)>=65)) out.push(s); if(out.length>=Math.ceil(N/2))break; }
  if(!out.length)throw Error('No distributed sites'); return out;
}
function chooseStart(world,site,i) {
  const pop=world.populations.get('anniabreen');
  for(let k=0;k<120;k++) {
    const a=2*Math.PI*rnd(),r=scenario==='crowded'?4+10*rnd():12+10*rnd();
    const x=site.x+Math.cos(a)*r,y=site.y+Math.sin(a)*r;
    if(pop.stand(x,y))return {x,y,sect:i%8};
  }
  const p=COL.nearestStand(world.terrain.world,site.x,site.y,24);
  if(!p||pop.prot(p.x,p.y)) throw Error('No unprotected start at '+site.key); return {...p,sect:i%8};
}
// Collision-aware greedy movement with a deterministic side-step. If a target is inaccessible,
// a bot temporarily ignores it instead of endlessly hammering a wall. It never writes its position.
function steer(world,b,goal,reach) {
  const dx=goal.x-b.x,dy=goal.y-b.y,d=Math.hypot(dx,dy); if(d<=reach)return [0,0,0];
  const a=Math.atan2(dy,dx), turn=b.side||1;
  for(const o of [0,turn*.45,-turn*.45,turn*.9,-turn*.9,turn*1.5,-turn*1.5,Math.PI]) {
    const x=Math.cos(a+o),y=Math.sin(a+o),look=.55;
    if(COL.canStand(world.terrain.world,b.x+x*look,b.y+y*look))return [x,y,1];
  }
  return [0,0,0];
}
function nearest(b,kind,t) {
  let best=null,dd=Infinity;
  for(const e of b.seen.values()) {
    if(e.kind!==kind||((b.avoid.get(e.nid)||0)>t))continue;
    if(kind==='remains'&&(!e.items?.length||(e.owner&&e.owner!==b.id)))continue;
    if(kind==='creature'&&e.hp<=0)continue;
    const d=dist(b,e); if(d<dd){best=e;dd=d;}
  } return best;
}
function send(b,type,p) {
  if(b.ws.readyState!==WebSocket.OPEN)return false;
  const frame=JSON.stringify({v:P.PROTOCOL_VERSION,type,p,id:'h'+(++b.req)});
  b.sentBytes+=Buffer.byteLength(frame); b.ws.send(frame);return true;
}
function connect(srv,b,token) {
  const ws=b.ws=new WebSocket(srv.base.replace(/^http/,'ws')+'/ws',{headers:{origin:srv.origin,cookie:'sf_session='+token}});
  ws.on('open',()=>send(b,'hello',{characterId:b.id}));
  ws.on('close',(code,reason)=>{b.closed={code,reason:String(reason)};});
  ws.on('error',e=>{b.socketErrors++;b.lastError=e.message;});
  ws.on('message',raw=>{
    try {
      b.bytes+=raw.length;const m=JSON.parse(String(raw)),p=m.p||{};
      if(m.type==='welcome'){b.welcomed=true;b.authority=p.authoritative;}
      else if(m.type==='state'){
        b.states++;const u=p.you; if(u){
          b.nid=u.nid;b.x=u.x;b.y=u.y;b.armed=u.armed;b.hp=u.hp;b.hpMax=u.hpMax;
          if(u.ghost&&!b.ghost){b.deadSince=Date.now();b.deaths++;}
          if(!u.ghost&&b.ghost){b.resurrections++;b.home={x:u.x,y:u.y};b.roam=null;b.target=null;b.avoid.clear();}
          b.ghost=u.ghost;
        }
        for(const row of p.moves||[]){const e=b.seen.get(row[0]);if(e){e.x=row[1];e.y=row[2];}}
      } else if(m.type==='actor.enter'){b.seen.set(p.nid,{...p});}
      else if(m.type==='actor.leave'){b.seen.delete(p.nid);b.avoid.delete(p.nid);}
      else if(m.type==='remains'){const e=b.seen.get(p.nid);if(e)e.items=p.items;}
      else if(m.type==='inv'){b.inv=p;b.invMessages++;}
      else if(m.type==='pong'&&Number.isFinite(p.t)){b.rtts.push(performance.now()-p.t);}
      else if(m.type==='combat'){
        if(p.k==='death'){if(p.by===b.nid)b.kills++;const e=b.seen.get(p.t);if(e?.kind==='creature')e.hp=0;}
        if(p.a===b.nid&&(p.k==='hit'||p.k==='miss'))b.swings++;
        if(p.k==='hit'||p.k==='parry'){const e=b.seen.get(p.t);if(e?.kind==='creature')e.hp=p.hp;}
        if(p.k==='refused'){b.refused[p.what+': '+p.reason]=(b.refused[p.what+': '+p.reason]||0)+1;}
      } else if(m.type==='error'){b.protocolErrors++;b.lastError=p.code+': '+p.message;}
    } catch(e){b.protocolErrors++;b.lastError=e.message;}
  });
}
function decide(world,b,t) {
  if(!b.welcomed||!b.nid||b.ws.readyState!==WebSocket.OPEN)return;
  if(t>=b.pingAt){send(b,'ping',{t:performance.now()});b.pingAt=t+5000;}
  if(b.ghost){
    b.ghostPolls++;b.goal=null;b.target=null;
    if(t-b.deadSince>=12500&&t>=b.resAt){send(b,'resurrect',{at:'bound'});b.resAt=t+1500;}
    return;
  }
  // Prefer own corpse recovery, then nearby creature loot. Throttle attempts and use actual server responses.
  let corpse=nearest(b,'remains',t),mon=nearest(b,'creature',t);
  if(corpse&&dist(b,corpse)<=(corpse.owner===b.id?40:6)){
    if(dist(b,corpse)<=1.8){
      if(t>=b.lootAt){if(send(b,'item',{op:'takeall',from:corpse.nid}))b.lootRequests++;b.lootAt=t+800;b.avoid.set(corpse.nid,t+1800);}
      b.goal=null;return;
    }b.goal={...corpse,reach:1.6};return;
  }
  if(mon){
    if(b.target!==mon.nid||(!b.armed&&t-b.targetAt>1500)){
      if(send(b,'target',{nid:mon.nid}))b.arms++;b.target=mon.nid;b.targetAt=t;
    }
    b.goal={...mon,reach:1.15};
    if(dist(b,mon)<=1.4)b.fightPolls++;
    return;
  }
  b.noTargetPolls++;b.target=null;
  if(!b.roam||dist(b,b.roam)<1||t>=b.roamUntil){
    // After resurrection, search around the shrine or original site instead of teleporting.
    const a=rnd()*Math.PI*2,r=12+rnd()*24;
    b.roam={x:b.home.x+Math.cos(a)*r,y:b.home.y+Math.sin(a)*r};b.roamUntil=t+6000;
  }
  b.goal={...b.roam,reach:.8};
}
async function main(){
  const srv=await startServer({PROVIDER_RECHECK_MINUTES:'1440',LOG_LEVEL:'error'});
  const w=srv.app.world,bots=[],ticks=[],dbTimes={inventory:[],position:[]},dbErrors={inventory:0,position:0},created={},expired={},spawnBySite={},lootByBot={};
  let timer,logic,sampler,measuring=false; const lag=monitorEventLoopDelay({resolution:20});
  const result={version:1,scenario,bots:N,requestedSeconds:DURATION,seed,startedAt:new Date().toISOString(),status:'incomplete'};
  try{
    const sites=selectSites(w);
    w.stop(); // no creature combat during sequential account setup
    const setup=Date.now();
    // Hook the real server methods only for observation; delegate all gameplay to originals.
    const origStep=w.step.bind(w);w.step=()=>{const t=performance.now();try{return origStep();}finally{if(measuring)ticks.push(performance.now()-t);}};
    for(const [method,key] of [['saveInventory','inventory'],['savePositions','position']]){
      const old=srv.app.chars[method].bind(srv.app.chars);
      srv.app.chars[method]=async(...args)=>{const t=performance.now();try{return await old(...args);}catch(e){if(measuring)dbErrors[key]++;throw e;}finally{if(measuring)dbTimes[key].push(performance.now()-t);}};
    }
    const add=w.addRemains.bind(w);w.addRemains=(realm,o)=>{const r=add(realm,o);if(measuring&&o.mon)addCounts(created,r.cont.items);return r;};
    const remove=w.removeRemains.bind(w);w.removeRemains=r=>{if(measuring)addCounts(expired,r.cont.items);return remove(r);};
    const item=w.item.bind(w);w.item=(id,cmd)=>{
      const r=w.remains.get(cmd.from),isTake=cmd.op==='take'||cmd.op==='takeall',before=isTake&&r?gold(r.cont.items):0;
      const qty0=isTake&&r?sum(r.cont.items,i=>i.qty):0;const why=item(id,cmd);
      if(measuring&&isTake&&r){const n=qty0-sum(r.cont.items,i=>i.qty),g=before-gold(r.cont.items);if(n>0){const l=lootByBot[id]??={transactions:0,units:0,gold:0};l.transactions++;l.units+=n;l.gold+=g;}}return why;
    };
    for(const p of w.populations.values()){
      const old=p.spawnInto.bind(p);p.spawnInto=(s,boot,cap)=>{const n=old(s,boot,cap);if(measuring&&p.realmId==='anniabreen'){const row=spawnBySite[s.key]??={region:s.region||null,type:s.type,attempts:0,failed:0,spawned:0};row.attempts++;if(!n)row.failed++;row.spawned+=n;}return n;};
    }
    for(let i=0;i<N;i++){
      const site=sites[i%sites.length],pos=chooseStart(w,site,i),user={id:crypto.randomUUID(),email:'hunter'+i+'@load.test',app_metadata:{provider:'email'},user_metadata:{display_name:'Hunter '+i}};
      const session=await srv.app.sessions.create({access_token:'load-test',refresh_token:'load-test',expires_in:86400,user});
      const name='Hunter'+crypto.randomBytes(5).toString('hex').replace(/\d/g,d=>'abcdefghij'[+d]);
      const town='abeerdoom';
      const r=await srv.app.chars.create(session.accountId,'anniabreen',creation(name,{town}),null);
      const id=r.character.id;
      // Setup only: seed test-character position in disposable local DB before the first hello.
      await srv.db.query('update game.characters set position=$2::jsonb where id=$1',[id,JSON.stringify(pos)]);
      const b={id,ws:null,req:0,seq:0,nid:0,x:pos.x,y:pos.y,home:pos,seen:new Map(),avoid:new Map(),side:i%2?1:-1,goal:null,target:null,targetAt:0,armed:0,ghost:false,deadSince:0,resAt:0,lootAt:0,pingAt:0,bytes:0,sentBytes:0,states:0,kills:0,deaths:0,resurrections:0,swings:0,arms:0,lootRequests:0,invMessages:0,ghostPolls:0,noTargetPolls:0,fightPolls:0,socketErrors:0,protocolErrors:0,refused:{},rtts:[],welcomed:false,closed:null,stuck:0,lastX:pos.x,lastY:pos.y,lastMoveGoal:null};
      bots.push(b);connect(srv,b,session.token);
    }
    for(let i=0;i<300&&bots.some(b=>!b.welcomed);i++)await sleep(100);
    w.start();
    for(let i=0;i<100&&bots.some(b=>!b.nid);i++)await sleep(100);
    if(bots.some(b=>!b.welcomed||!b.nid||!b.authority?.combat||!b.authority?.items))throw Error('Not all hunters received authoritative combat/items welcome and state');
    // During setup some bots may be attacked. Snapshot initial state only after all have joined.
    const before=inventorySnapshot(w);const base={...w.stats};const popBase=[...w.populations.values()].map(p=>({...p.stats}));
    const baseLiving={...srv.app.living?.stats};const cpu0=process.cpuUsage();const t0=performance.now(),wall0=Date.now();
    let peakRss=process.memoryUsage().rss,peakHeap=process.memoryUsage().heapUsed,peakActive=0,peakCreatures=0,peakQueue=0,peakDbWaiting=0;
    const counters0=bots.map(b=>({bytes:b.bytes,sentBytes:b.sentBytes,states:b.states,deaths:b.deaths,kills:b.kills,swings:b.swings,resurrections:b.resurrections}));
    measuring=true;lag.enable();
    for(let i=0;i<N;i++)bots[i].pingAt=wall0+(i%50)*100;
    logic=setInterval(()=>{const t=Date.now();for(const b of bots)decide(w,b,t);},500);
    timer=setInterval(()=>{const t=Date.now();for(const b of bots){
      if(b.ws.readyState!==WebSocket.OPEN||!b.nid)continue;
      let v=[0,0,0];if(!b.ghost&&b.goal){
        v=steer(w,b,b.goal,b.goal.reach);
        if(v[2]&&dist(b,{x:b.lastX,y:b.lastY})<.025)b.stuck++;else b.stuck=0;
        if(b.stuck>=20){if(b.goal.nid)b.avoid.set(b.goal.nid,t+8000);b.side=-b.side;b.roam=null;b.goal=null;b.stuck=0;}
      }
      b.lastX=b.x;b.lastY=b.y;
      send(b,'move',{inputs:[0,1].map(()=>({s:b.seq++,x:v[0],y:v[1],w:v[2],r:false}))});
    }},100);
    sampler=setInterval(()=>{const m=process.memoryUsage();peakRss=Math.max(peakRss,m.rss);peakHeap=Math.max(peakHeap,m.heapUsed);peakActive=Math.max(peakActive,w.stats.creaturesActive);peakCreatures=Math.max(peakCreatures,w.stats.creatures);peakDbWaiting=Math.max(peakDbWaiting,srv.db.waitingCount||0);for(const b of bots)peakQueue=Math.max(peakQueue,b.ws.bufferedAmount||0);},1000);
    await sleep(DURATION*1000);clearInterval(timer);clearInterval(logic);clearInterval(sampler);
    const elapsed=(performance.now()-t0)/1000;const cpu=process.cpuUsage(cpu0);lag.disable();w.stop();
    const end=inventorySnapshot(w);const afterStats={...w.stats};const currentPops=[...w.populations.values()];
    // Final write verification uses the real persistence queue; keep connections open until comparison.
    const gw=srv.app.gateway;
    for(const a of w.actors.values())if(a.ch)void gw.saveItems(a);
    await gw.persist([...w.actors.values()]);await gw.itemQueue;
    const db=(await srv.db.query('select character_id,id,container,slot,item_def,qty from game.items')).rows;
    const actual=new Map(db.map(i=>[i.id,[i.character_id,i.container,i.slot,i.item_def,i.qty].join('|')]));
    const expected=new Map();for(const a of w.actors.values())if(a.ch)for(const r of rowsOf(a.ch))expected.set(r.id,[a.characterId,r.container,r.slot,r.item_def,r.qty].join('|'));
    let persistenceMismatches=0;for(const [id,val] of expected)if(actual.get(id)!==val)persistenceMismatches++;for(const id of actual.keys())if(!expected.has(id))persistenceMismatches++;
    measuring=false;
    const delta={};for(const k of new Set([...Object.keys(before.counts),...Object.keys(end.counts),...Object.keys(created),...Object.keys(expired)])){const d=(end.counts[k]||0)-(before.counts[k]||0)-(created[k]||0)+(expired[k]||0);if(d)delta[k]=d;}
    const span=afterStats.ticks-base.ticks,byBot=bots.map((b,i)=>({id:i,kills:b.kills-counters0[i].kills,deaths:b.deaths-counters0[i].deaths,resurrections:b.resurrections-counters0[i].resurrections,swings:b.swings-counters0[i].swings,loot:lootByBot[b.id]||{transactions:0,units:0,gold:0},noTargetPolls:b.noTargetPolls,ghostPolls:b.ghostPolls,refused:b.refused,closed:b.closed,protocolErrors:b.protocolErrors,socketErrors:b.socketErrors,states:b.states-counters0[i].states}));
    const spawn=Object.entries(spawnBySite).map(([key,v])=>({key,...v})),capital=spawn.filter(s=>s.region==='graves:abeerdoom');
    const fail=[];const tm=stats(ticks);
    const killed=sum(currentPops,(p)=>p.stats.killed)-sum(popBase,p=>p.killed);
    const spawned=sum(currentPops,p=>p.stats.spawned)-sum(popBase,p=>p.spawned);
    const over=afterStats.overruns-base.overruns,applied=afterStats.inputsApplied-base.inputsApplied;
    if(afterStats.errors!==base.errors)fail.push('world errors');if(tm.avg===null||tm.avg>15)fail.push('mean tick >15ms');if(tm.p95===null||tm.p95>=25)fail.push('p95 tick >=25ms');if(tm.p99===null||tm.p99>=50)fail.push('p99 tick >=50ms');if(over>span*.02)fail.push('overruns >2%');if(span/elapsed<19)fail.push('tick rate <19Hz');
    if(applied<N*20*elapsed*.9)fail.push('applied movement intents <90% expected');
    if(byBot.some(b=>b.closed||b.protocolErrors||b.socketErrors||b.states<elapsed))fail.push('connection, protocol or state delivery failures');
    if(before.duplicates.length||end.duplicates.length||before.invalid.length||end.invalid.length)fail.push('inventory id/quantity invariant');
    if(Object.keys(delta).length)fail.push('item conservation discrepancy');
    if(persistenceMismatches||dbErrors.inventory||dbErrors.position||(srv.app.living?.stats.saveErrors||0)>(baseLiving.saveErrors||0))fail.push('database save discrepancy/error');
    if(!killed||!sum(byBot,b=>b.loot.transactions)||!sum(byBot,b=>b.swings))fail.push('workload did not exercise hunting/loot');
    Object.assign(result,{status:fail.length?'fail':'pass',failures:fail,setupSeconds:round((wall0-setup)/1000),elapsedSeconds:round(elapsed),sites:sites.length,welcomed:bots.filter(b=>b.welcomed).length,ticks:span,ticksPerSecond:round(span/elapsed),tickMs:tm,overruns:over,worldErrors:afterStats.errors-base.errors,inputsApplied:applied,inputsDropped:afterStats.inputsDropped-base.inputsDropped,inputsLate:afterStats.inputsLate-base.inputsLate,peakRssMB:round(peakRss/1048576),peakHeapMB:round(peakHeap/1048576),combinedProcessCpuPct:round((cpu.user+cpu.system)/1e4/elapsed),eventLoopLagMs:{p95:round(lag.percentile(95)/1e6),p99:round(lag.percentile(99)/1e6),max:round(lag.max/1e6)},rttMs:stats(bots.flatMap(b=>b.rtts)),incomingKBps:round(sum(bots.map((b,i)=>b.bytes-counters0[i].bytes),x=>x)/1024/elapsed),outgoingKBps:round(sum(bots.map((b,i)=>b.sentBytes-counters0[i].sentBytes),x=>x)/1024/elapsed),peakClientWsBufferBytes:peakQueue,peakDbWaiting,dbWriteMs:{inventory:stats(dbTimes.inventory),position:stats(dbTimes.position)},dbErrors,persistenceMismatches,peakCreatures,peakActive,killed,spawned,spawnAttempts:sum(spawn,s=>s.attempts),failedSpawnAttempts:sum(spawn,s=>s.failed),capitalSpawnAttempts:sum(capital,s=>s.attempts),capitalFailedSpawnAttempts:sum(capital,s=>s.failed),goldGenerated:created.gold||0,goldExpired:expired.gold||0,goldLooted:sum(byBot,b=>b.loot.gold),conservationDelta:delta,duplicateIds:end.duplicates,invalidQuantities:end.invalid,playerDeaths:sum(byBot,b=>b.deaths),resurrections:sum(byBot,b=>b.resurrections),playersWithKills:byBot.filter(b=>b.kills>0).length,playersWithSwings:byBot.filter(b=>b.swings>0).length,playersWithLoot:byBot.filter(b=>b.loot.transactions>0).length,killDistribution:stats(byBot.map(b=>b.kills)),lootTransactions:sum(byBot,b=>b.loot.transactions),swings:sum(byBot,b=>b.swings),disconnects:byBot.filter(b=>b.closed).length,byBot,spawn});
  }catch(e){result.error=e.stack||String(e);result.status='error';}
  finally{
    measuring=false;clearInterval(timer);clearInterval(logic);clearInterval(sampler);lag.disable();
    try{await srv.close();}catch(e){result.cleanupError=String(e);result.status='error';}
    for(const b of bots)try{b.ws.terminate();}catch{}
    if(reportPath){fs.mkdirSync(require('node:path').dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(result,null,2));}
    const {byBot,spawn,...summary}=result;console.log(JSON.stringify(summary,null,2));
    process.exitCode=result.status==='pass'?0:1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
