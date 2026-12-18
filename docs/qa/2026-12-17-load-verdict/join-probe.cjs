// Reproduce LV09 with the checked-out real joiner; does not contact the server.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'soak-join-negative-'));
try {
for(let i=0;i<5;i++){
 const p=path.join(dir,'run-s'+(i+1));fs.mkdirSync(p);
 const r={startedAt:new Date(Date.UTC(2026,11,17)+i*6*3600000).toISOString(),seconds:60,ok:true,fails:[],windows:[{bots:200,connectedAtEnd:1,tick:{avgMs:7,p99Ms:10,overrunShare:0},memory:{rssMB:100}}],series:[0,60].map(t=>({t,connected:1,rssMB:100,heapMB:50,tickAvg:7}))};
 fs.writeFileSync(path.join(p,'load-staging-soak.json'),JSON.stringify(r));
}
const r=cp.spawnSync(process.execPath,['tests/server/load/soak-join.js',dir],{encoding:'utf8'});
console.log(r.stdout);console.log('joiner exit='+r.status+' (expected nonzero; 0 reproduces the defect)');
process.exitCode=r.status===0?1:0;
}finally{fs.rmSync(dir,{recursive:true,force:true});}
