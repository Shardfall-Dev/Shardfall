const req=require('node:module').createRequire(process.cwd()+'/package.json');
const SF=req('./shared/game-rules-adapter').load().SF, {sell,buyDeed}=req('./server/src/world/economy.ts'),p={kind:'shop',role:'architect'},c={str:45,pack:SF.newContainer('pack'),bank:SF.newContainer('bank'),equip:{}};
const state=()=>({gold:SF.count(c.pack,'gold'),bank:SF.count(c.bank,'gold'),weight:SF.EQ.encumbrance(c)});
SF.addItem(c.pack,SF.newItem('gold',79000)); console.log(state(),buyDeed(SF,c,p,'deed_cottage_timber',1),state());
c.pack.items=[]; SF.addItem(c.pack,SF.newItem('gold',49000));SF.addItem(c.pack,SF.newItem('deed_cottage_timber',1));console.log('projected',state());
c.pack.items=[];c.str=40;SF.addItem(c.bank,SF.newItem('gold',140000)); console.log(buyDeed(SF,c,p,'deed_longhouse_l',1),sell(SF,{},c,p,c.pack.items[0],1),state());
