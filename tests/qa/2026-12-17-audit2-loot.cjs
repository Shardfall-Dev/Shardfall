const A=require('../../shared/game-rules-adapter').load(),SF=A.SF,{rollLoot}=require('../../server/src/world/items.ts');const p=require('../../server/data/population.json');
let fails={},n=0,rolls=0,magic=0;let seed=20261217,rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};
for(let [k,d] of Object.entries(p.species))for(let i=0;i<500;i++){rolls++;for(let it of rollLoot(SF,d,rand,undefined,{type:k,winter:i%2===0})){n++;let err=A.checkStoredItem({item_def:it.id,qty:it.qty,container:'pack',props:it});if(!SF.itemShapeOk(it)||err){let key=k+' '+it.id+' '+err;fails[key]=(fails[key]||0)+1;}if(it.magic||it.bonus||it.affixes)magic++;}}
console.log({species:Object.keys(p.species).length,rolls,items:n,magic,fails});require('node:assert/strict').deepEqual(fails,{});
