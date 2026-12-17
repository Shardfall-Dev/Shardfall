// Run from repository root on 20c034ad. Source lines pinned. Findings print as observations.
const load=p=>require('node:fs').readFileSync(p,'utf8').replace(/\r/g,'')
const SF=(()=>{let root={};for(let x of 'rules procs skills magery equipment stats creation dyebooks disguise boards workorders furniture alchemy textiles pricing wardrobe gear'.split(' ')){try{Function('globalThis','module',load('src/'+x+'.js').replace(/<\/?script>/g,''))(root,undefined)}catch(e){throw e}}return root.SF})()
const matrix=(SF)=>{let errors=[],outputs=0,plans=0,transfers=0,failures=0,materials=new Set(),ch={name:'QA',id:1,sk:new Proxy({},{get:()=>100})},box=()=>({items:[],ver:0});
for(let r of SF.RECIPES)for(let mat of new Set([r.defMat,...Object.keys(SF.MAT).filter(m=>r.prim&&SF.MAT[m].kind===r.prim)]))try{
let b=box(),p=SF.craftPlan(ch,b,r,mat);for(let l of p.lines)SF.addItem(b,SF.newItem(l.id,l.qty,l.mat?{material:l.mat}:null));p=SF.craftPlan(ch,b,r,mat);if(!p.ok)throw Error(p.reason);plans++;materials.add(p.mat);
for(let ex of p.exc>0?[false,true]:[false])for(let i of SF.craftOutputs(ch,p,ex,{mark:true},false)){outputs++;if(!SF.itemShapeOk(i)||!Number.isFinite(SF.itemKg(i))||i.id!==r.out)throw Error('output');let a=box(),d=box();SF.addItem(a,i);let before=JSON.stringify([a,d]);if(SF.transfer(a,d,i.uid,1,{cap:{kg:-1,slots:0}}).ok||before!==JSON.stringify([a,d]))throw Error('rollback');failures++;let n=i.qty;if(!SF.transfer(a,d,i.uid,1).ok||!SF.transfer(d,a,d.items[0].uid,1).ok||a.items.length!==1||a.items[0].qty!==n)throw Error('return');transfers+=2}
}catch(e){errors.push([r.id,mat,e.message])}
return {plans,outputs,transfers,failures,materials:[...materials],errors:errors.slice(0,6),count:errors.length}}
const sale=(SF)=>{let P={str:50,equip:{},pack:SF.newContainer('pack',1),talkTo:{role:'smith'}},i=SF.newItem('scroll.57',1);SF.addItem(P.pack,i);SF.addItem(P.pack,SF.newItem('gold',85950));let kg=()=>SF.containerKg(P.pack),before=kg();let noop=()=>{};Function('P','SF','findU','log','renderPanel','questEvent','snd',`const MKT={on:false};const MYP_BUYS = { weighmaster: { ore: .6, ironbar: .55 }, tanner: { hide: .55, sinew: .5 }, butcher: { meat: .55 } };
function mypSellRate(role, id) { const r = MYP_BUYS[role]; return r && r[id] ? r[id] : .4; }
const mktWant = (n, id) => MKT.on && MKT_TT ? MKT_TT.want(mktTownOf(n), id) : 0;
function mktSellPrice(n, it) { const w = mktWant(n, it.id); if (w) return MKT_TT.cargoEach(SF.PRICES[it.id], w, MKT_TT.demandOf(MKT.demand, mktTownOf(n), it.id, GT, mktHourLen()));   // a trade good where it is wanted
  const base = SF.sellPrice(it, mypSellRate(n.role, it.id) * (MKT.on ? mktTownMul(mktTownOf(n), it.id) : 1)); if (!MKT.on) return base; const d = mktDef(n, it.id); if (!d) return base;
  return SF.capBuyback(it.id, Math.max(1, Math.floor(base * SIM.mktSellMul(mktShop(n), d, MKT.cfg))), it); }   // CRAFT-16a: never over the buy-back cap (src/pricing.js)
/* selling: how many the keeper takes (its purse limits it) */
function mktSell(n, it, qty) {
  const w = mktWant(n, it.id);
  if (w) { const s = mktShop(n), town = mktTownOf(n), q = MKT_TT.cargoQuote(SF.PRICES[it.id], w, MKT_TT.demandOf(MKT.demand, town, it.id, GT, mktHourLen()), qty, s.g);   // each unit lowers the next one's pay; the purse pays
    if (q.qty < 1) { MKT.stats.broke++; return { ok: false, reason: 'I cannot afford that. Come back when I have sold some.' }; }
    s.g = Math.max(0, s.g - q.gold); MKT_TT.demandAdd(MKT.demand, town, it.id, q.qty, GT, mktHourLen()); MKT.stats.sold += q.qty; MKT.stats.cargo = (MKT.stats.cargo || 0) + q.qty;
    return { ok: true, qty: q.qty, gold: q.gold, short: q.qty < qty }; }
  const each = mktSellPrice(n, it); if (!MKT.on) return { ok: true, qty, gold: each * qty };
  const s = mktShop(n), d = mktDef(n, it.id) || { id: it.id, price: SF.PRICES[it.id] || 1, stack: !!SF.ITEMS[it.id].stack, untracked: true };
  const st = d.untracked ? s.s[it.id] : undefined, r = SIM.mktSell(s, d, qty, each, MKT.cfg); if (d.untracked) { if (st === undefined) delete s.s[it.id]; else s.s[it.id] = st; }   // only what the keeper sells is tracked
  if (!r.ok) { MKT.stats.broke++; return { ok: false, reason: 'I cannot afford that. Come back when I have sold some.' }; }
  MKT.stats.sold += r.qty; return { ok: true, qty: r.qty, gold: r.gold, short: r.qty < qty };
}
({  sell: d => { const it = findU(P.pack, d.u); if (!it) return; if (it.starter) return log('Merchants do not buy back starter gear.', '#ffb070'); if (SF.ITEMS[it.id].nosell) return log('Merchants will not buy that. Any banker cashes a bank note.', '#ffb070'); if (SF.ITEMS[it.id].deed) return log('Only the architect buys back a house deed (Oswin Marl, Mynoc).', '#ffb070'); if (!SF.npcBuys(it.id)) return log('Merchants will not buy that.', '#ffb070');   /* CRAFT-16a, as online */ /* as online (economy.ts sellPrice): no keeper buys a deed */ const q = mktSell(P.talkTo, it, d.all ? it.qty : 1); if (!q.ok) { say(P.talkTo, q.reason); return log(q.reason, '#ffb070'); } const n = q.qty, g = q.gold; if (q.short) say(P.talkTo, 'That is all I can pay for today.'); it.qty -= n; if (it.qty <= 0) P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++; SF.addItem(P.pack, SF.newItem('gold', g)); snd('loot.coin'); questEvent({ type: 'trade', op: 'sell' }); renderPanel(); },}).sell({u:P.pack.items[0].uid})`)(P,SF,(c,u)=>c.items.find(it=>it.uid===u),noop,noop,noop,noop);return [before,kg(),SF.EQ.capFor(P).kg]}
function hunt(){
const P={name:'QA',str:50,equip:{},pack:SF.newContainer('pack',1)}, GT=0, MON={}, addEnt=x=>x,log=()=>{},renderPanel=log,save=log,lootGuard=()=>true,findU=(c,u)=>c.items.find(i=>i.uid===u)
const e={type:'pack_horse',cont:SF.newContainer('pack',2)}
function packDrop(e, why) {
  if (!e || !e.cont || !e.cont.items.length) { if (e) e.cont = null; return null; }
  const cont = SF.newContainer('pile'); cont.items = e.cont.items; e.cont = null;
  const c = addEnt({ kind: 'corpse', pile: true, name: (MON[e.type] ? MON[e.type].n : 'pack animal') + '’s pack', x: e.x, y: e.y, cont, expires: GT + 600 });
  if (why) log(why, '#ffb070');
  return c;
}
const act={
  take: d => { const c = P.lootOpen; if (!lootGuard(c, 2)) { renderPanel(); return; } const it = findU(c.cont, d.u); if (!it) return; const r = SF.EQ.pickupItem(P, c.cont, { uid: it.uid, qty: d.half ? Math.ceil(it.qty / 2) : it.qty }); if (!r.ok) log(r.reason, '#ffb070'); else { if (it.id === 'gold') snd('loot.coin'); npcdLooted(c, P); /* a person's body: robbing an innocent inside its loot-rights window is a crime (src/npcdeath.js) */ } renderPanel(); if (c.mine || c.pile || c.kind === 'chest') save(); },
  takeall: () => { const c = P.lootOpen; if (!c) return; if (!lootGuard(c, 2)) { renderPanel(); return; } let n = 0, gold = 0; for (const it of c.cont.items.slice()) { const r = SF.EQ.pickupItem(P, c.cont, { uid: it.uid, qty: it.qty }); if (r.ok) { n++; if (it.id === 'gold') gold++; } else { log('Stopped: ' + r.reason, '#ffb070'); break; } } if (n) { snd(gold ? 'loot.coin' : 'loot.rummage'); npcdLooted(c, P); } /* one cue for the whole transfer; Take all is looting too (v0.39) */ renderPanel(); if (c.mine || c.pile || c.kind === 'chest') save(); },
}
for(let j=0;j<5;j++){
 const i=SF.newItem('ore',60)
 if(!SF.addItem(P.pack,i,SF.EQ.capFor(P)).ok||SF.SK.packLoadRefusal(i,e.cont.items)||!SF.transfer(P.pack,e.cont,i.uid,60,{cap:{kg:SF.SK.packKg(e.type),slots:Infinity}}).ok)throw Error('load')
}
const c=P.lootOpen=packDrop(e),u=c.cont.items[0].uid
act.take({u});act.take({u,half:1});act.takeall()
const stranded=SF.count(c.cont,'ore'),control=SF.EQ.pickupItem(P,c.cont,{uid:u,qty:60})
return {stranded,control,remaining:SF.count(c.cont,'ore'),expires:c.expires}
}
function deaths(){
let trials=0
for(const id of Object.keys(SF.ITEMS))for(const blessed of [true,false]){
 const i=SF.newItem(id,1),p={id:1,equip:{},pack:SF.newContainer('pack',1)}
 i.blessed=blessed;p.pack.items.push(i)
 const c=SF.deathTransaction(p,0,{x:1,y:1}),drop=!!SF.ITEMS[id].trade&&!blessed
 if(c.items.includes(i)!==drop||p.pack.items.includes(i)===drop)throw Error(id)
 trials++
}
return trials
}
console.log({matrix:matrix(SF),deathCases:deaths(),saleKg:sale(SF),pile:hunt()})
