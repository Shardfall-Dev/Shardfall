const A=require('../../shared/game-rules-adapter'), SF=A.load().SF, SIM=A.loadSim(), E=require('../../server/src/world/economy.ts'), {Market}=require('../../server/src/world/market.ts'), C=require('../../server/src/world/craft.ts'), P=require('../../server/src/world/purses.ts'), data=require('../../server/data/economy.json');
const mk=(skill)=>{let c={name:'QaTester',id:'qa',str:100,dex:50,int:100,skills:SF.newSkills(),statLocks:{str:'lock',dex:'lock',int:'lock'},pack:SF.newContainer('pack'),bank:SF.newContainer('bank'),equip:{}};if(skill)c.skills[skill].v=1000;return c};
const count=(c,id)=>SF.count(c.pack,id)+SF.count(c.bank,id);
const give=(c,id,qty,extra)=>{const a=SF.newItem(id,qty,extra);SF.addItem(c.pack,a);return a};
const post=r=>data.posts.find(x=>x.kind==='shop'&&x.role===r);
let matrix={recipes:SF.RECIPES.length,variants:0,attempts:0,pass:0,fail:[],unavailable:[]}, material=(k)=>k==='metal'?Object.keys(SF.METAL):k==='wood'?Object.keys(SF.WOOD):k==='hide'?Object.keys(SF.EQ.HIDES):[null];
for(const r of SF.RECIPES)for(const m of r.prim?material(r.prim):[null])for(const sec of r.sec?material(r.sec):[null]){
 matrix.variants++;
 for(const mode of ['normal','exceptional','failure']){
  const c=mk(r.skill), p0=SF.craftPlan(c,c.pack,r,m,sec);
  for(const l of p0.lines)give(c,l.id,l.qty+2,l.mat?{material:l.mat}:undefined);
  const p=SF.craftPlan(c,c.pack,r,m,sec);if(!p.ok){if(mode==='normal')matrix.unavailable.push([r.id,m,sec,p.reason]); continue;}
  matrix.attempts++;
  const before=Object.fromEntries(p.lines.map(l=>[l.id,SF.count(c.pack,l.id)]));let why=[];
  let i=0, rs=SF.craftAttempt(c,c.pack,p,()=>i++===0?(mode==='failure'?.999:0):(mode==='normal'?.999:0),{slots:Infinity,kg:1e9},{mark:true});
  if(!rs.ok||rs.success!==(mode!=='failure'))why.push('outcome '+JSON.stringify(rs));
  if(mode==='exceptional'&&p.exc>0&&!rs.exceptional)why.push('exceptional not produced');
  let needs={};for(const l of p.lines)needs[l.id]=(needs[l.id]||0)+(mode==='failure'?l.fail:l.qty);
  for(const[id,n]of Object.entries(needs)){let expected=before[id]-n+(mode!=='failure'&&r.out===id?r.qty:0);if(SF.count(c.pack,id)!==expected)why.push('quantity '+id+' '+SF.count(c.pack,id)+' expected '+expected);}
  if(rs.success){if(rs.items.reduce((a,b)=>a+b.qty,0)!==r.qty)why.push('output qty');for(const it of rs.items){let err=A.load().checkStoredItem({item_def:it.id,qty:it.qty,container:'pack',props:it});if(err||!SF.itemShapeOk(it))why.push('invalid saved shape '+err);}}
  if(why.length)matrix.fail.push([r.id,m,sec,mode,why]);else matrix.pass++;
 }
}
console.log('MATRIX',JSON.stringify(matrix));
let t=0;const market=new Market(SF,SIM,data,()=>t,()=>300);let c=mk('tailoring');give(c,'gold',1000);let supply=post('provisioner'),sink=post('smith'),start=count(c,'gold'), purchased=0,sold=0,failed=0,crafts=0,price=0,received=0;
for(let j=0;j<200;j++){t+=300;let purse={g:1000};if(!c.pack.items.some(x=>x.id==='sewkit')){let b=E.buy(SF,data,c,supply,'sewkit',1,purse,market);if(!b.ok){console.log('tool buy refusal',b);break;}price-=b.gold;}
 let b=E.buy(SF,data,c,supply,'cloth',2,purse,market);if(!b.ok){console.log('cloth buy refusal',b);break;}price-=b.gold;purchased+=2;
 let p=C.planFor(SF,c,{rid:'bandage'}), i=0;const v=C.attempt(SF,c,p,()=>i++===0?(j%50===49?.999:0):.99,t,false);
 if(v.success){crafts++;const it=c.pack.items.find(x=>x.id==='bandage');let res=E.sell(SF,data,c,sink,it,5,purse,market);if(!res.ok){console.log('sell refusal',res);break;}received+=res.gold;sold+=5;}else failed++;
}
console.log('BANDAGE_CYCLE',JSON.stringify({start,end:count(c,'gold'),net:count(c,'gold')-start,purchased,sold,crafts,failed,price,received,toolRemaining:c.pack.items.find(i=>i.id==='sewkit')?.uses,stockPrice:market.price(supply,'cloth'),outputPrice:E.sellPrice(SF,data,SF.newItem('bandage',1))}));
c=mk();c.str=45;const cap=SF.EQ.capFor(c).kg;let g=Math.floor(cap/SF.ITEMS.gold.kg);give(c,'gold',g);let merchant=post('outlaw'), id='scroll.33', unit=data.prices[id];let b=E.buy(SF,data,c,merchant,id,1,{g:1000});console.log('PURCHASE_WEIGHT',JSON.stringify({cap,g,weight:SF.containerKg(c.pack),price:unit,productKg:SF.ITEMS[id].kg,afterKg:(g-unit)*SF.ITEMS.gold.kg+SF.ITEMS[id].kg,result:b}));
