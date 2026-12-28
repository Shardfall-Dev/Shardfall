// Diagnostic only: runs extracted production functions with minimal context; outputs observed behavior, not an end-to-end playtest.
// From repo root: node tools/qa/v0356-edge-probes.cjs
const fs=require('node:fs'),vm=require('node:vm');
const {SF}=require('../../shared/game-rules-adapter').load();
const root=require('node:path').resolve(__dirname,'../..')+'/'; const src=p=>fs.readFileSync(root+p,'utf8');
const run=(code,ctx,expr)=>vm.runInNewContext(code+"\n"+expr,{...ctx});
const tips=src('src/newtips.js');
const spell=Object.entries(SF.SPELL).find(([id,s])=>s.effect==='direct'&&!s.radius&&s.min<=50);
const P={hotbar:[{k:'spell',id:spell[0]}],mana:0,pack:SF.newContainer('pack')};
const ctx={SF,P,GP:{on:false},sv:s=>s==='magery'?50:0,wDef:()=>({skill:'wrestling'}),kbKeyOf:(id,d)=>d,kbLabel:k=>k.toUpperCase()};
console.log('P1 exhausted mage:',run(tips,ctx,'JSON.stringify({ready:tipSpell().ready,tip:newFight(false)})'));
ctx.GP={on:true,mode:'pad'};ctx.plLayered=()=>false;
console.log('P2 legacy controller mage:',run(tips,ctx,'JSON.stringify({key:tipSpell().key,tip:newFight(false)})'));
ctx.plLayered=()=>true;ctx.plGlyphOf=()=>null;ctx.plLoad=()=>({taps:{lb:'tgt:nextfriend',rb:'act:cycle'}});
console.log('P3 unbound attack (layered):',run(tips,ctx,'newFight(false)'));
const pay=src('src/online.js').match(/let OW_PAY = \{\};\nfunction owAutoPay\(\) \{[\s\S]*?\n\}/)[0];
const asks=[];const payCtx={asks,ONW:{economy:true},P:{pack:{items:[{id:'heavy',qty:1}]}},GT:0,autoQuests:()=>['RM1'],gqReady:()=>true,GQD:{RM1:{reward:{items:[{id:'leather_cap'}]}}},SF:{newItem:id=>({id}),fitQty:()=>1},cap:()=>100,owAutoQuest:(...a)=>asks.push(a)};
console.log('P4 unchanged quantity lighter replacement:',run(pay,payCtx,"owAutoPay(); P.pack.items[0]={id:'light',qty:1}; GT=3; owAutoPay(); GT=10; owAutoPay(); JSON.stringify(asks)"));
const item=SF.newItem('royal_letter',1),pack=SF.newContainer('pack'),bank=SF.newContainer('bank');SF.addItem(pack,item);
console.log('P5 bank transfer:',JSON.stringify({transfer:SF.transfer(pack,bank,item.uid),pack:SF.count(pack,'royal_letter'),bank:SF.count(bank,'royal_letter')}));
const qsrc=src('server/src/world/quests.ts'),strip=require('node:module').stripTypeScriptTypes;
const snip=(a,b)=>qsrc.slice(qsrc.indexOf(a),qsrc.indexOf(b));
const qcode=strip((snip('function dlvOk','const hasTool')+snip('export function moreOk','/* MP-05-10c, game.js useBeacon')).replace(/export /g,''));
const ch={pack,bank,equip:{},str:60,dex:20,int:20,quests:{LT1:{s:'active',p:[1],at:1}}};
const d={id:'LT1',steps:[{need:1},{deliver:{id:'royal_letter',n:1,all:true}}]};const B={byId:new Map([['LT1',d]]),D:{more:{LT1:[{id:'royal_letter',qty:1}]}}};
console.log('P5 actual quest recovery after banking:',run(qcode,{SF,B,ch,questsOf:c=>c.quests},"JSON.stringify({result:more(SF,B,ch,'LT1'),pack:SF.count(ch.pack,'royal_letter'),bank:SF.count(ch.bank,'royal_letter')})"));
const rItem=SF.newItem('leather_cap',1),heavy=SF.newItem('sword',1),light=SF.newItem('dagger',1),bag=SF.newContainer('pack');SF.addItem(bag,heavy);const kg=SF.ITEMS[light.id].kg+SF.ITEMS[rItem.id].kg+.01;
const sends=[];const payReal={SF,ONW:{economy:true},P:{pack:bag},GT:0,autoQuests:()=>['RM1'],gqReady:()=>true,GQD:{RM1:{reward:{items:[{id:'leather_cap'}]}}},cap:()=>({kg,slots:Infinity}),owAutoQuest:(...a)=>sends.push(a),light,rItem,sends};
console.log('P4 real fit gate:',run(pay,payReal,"const before=SF.fitQty(P.pack,rItem,cap()); owAutoPay(); P.pack.items[0]=light; P.pack.ver++; GT=3; const after=SF.fitQty(P.pack,rItem,cap()); owAutoPay(); GT=10; owAutoPay(); JSON.stringify({before,after,sends})"));
const world=src('server/src/world/world.ts');const section=world.slice(world.indexOf("if (cmd.act === 'claim' && GH.active(a.gh))"),world.indexOf('return null;',world.indexOf("if (cmd.act === 'claim' && GH.active(a.gh))")));const marks=[];const telemetry={GH:{active:()=>true},a:{ch:{quests:{LT1:{s:'done'}}},accountId:'test'},B:{byId:new Map([['LT1',{auto:false}]])},d:{id:'LT1',auto:false},COURT:{ID:'COURT'},questsOf:c=>c.quests,marks};
for(const act of ['claim','sell','keep']){marks.length=0;run(section,{...telemetry,ch:telemetry.a.ch,cmd:{act},onNewcomer:(...x)=>marks.push(x)},'0'); console.log('P6 telemetry',act,JSON.stringify(marks));}
console.log('P6 telemetry guard:',section.trim().split('\n')[0]);
const tc=src('src/targeting.js');const tgtCode=tc.slice(0,tc.indexOf('/* the history:'));
const hare={kind:'mon',id:1,type:'hare',name:'brown hare',hp:5,x:1,y:0},thief={kind:'mon',id:2,type:'footpad',name:'letter thief',hp:20,x:3,y:0,quest:'letter'};const player={x:0,y:0,sel:null};const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
console.log('P7 mage first Q:',run(tgtCode,{P:player,ents:[hare,thief],dist,fighterAlive:e=>e.hp>0,los:()=>true,GT:1,performance:{now:()=>1}},'tgtCycle("hostile",1); P.sel.name'));
const corpseCode=src('src/game.js').match(/^const thiefBody = .*$/m)[0];const wrong={kind:'corpse',name:'letter thief remains',x:1,y:0,full:true,owner:'other'},right={kind:'corpse',name:'letter thief remains',x:5,y:0,full:true,owner:'me'};
console.log('P8 quest arrow corpse:',run(corpseCode,{ents:[wrong,right],P:player,dist},'thiefBody().owner'));
