import os
import sys,json
from playwright.sync_api import sync_playwright
f,out=sys.argv[1],sys.argv[2]; author=json.load(open(sys.argv[3])) if len(sys.argv)>3 else None
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']); pg=b.new_page(viewport={'width':1280,'height':720})
  errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
  if author: pg.add_init_script('window.__AUTHOR='+json.dumps(author))
  pg.goto('file://'+f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)",{'name':'Mapper','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(1500)
  D=pg.evaluate("""() => { const S=window.__SF; const {PIECES,ECOL,TD,KBUILD,ANN,SHRINES,STATIONS,LIGHTS,W,tAt}=__DBG(); const AB_PLAN=S.AB_PLAN; const box=[250,780,642,1152];
   const inb=(x,y)=>x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3];
   const pieces=[]; for (const a of PIECES.values()) for (const q of a) if (inb(q.x,q.y) && (q.lm || /^td_/.test(q.id) || /^tree_/.test(q.id))) pieces.push({id:q.id,lm:q.lm||null,x:+q.x.toFixed(2),y:+q.y.toFixed(2),col:!!q.col});
   const ecol=[]; for (let y=1015;y<=1082;y++) for (let x=380;x<=472;x++){const a=ECOL.get(y*W+x); if(a) for(const c of a) ecol.push(c.slice(0,4).map(v=>+v.toFixed(2)));}
   const tiles=[]; for (let y=1015;y<=1082;y++){const r=[];for(let x=380;x<=472;x++){const t=tAt(x,y);r.push(t);}tiles.push(r);}
   const T={};for(const k in S.T)T[k]=S.T[k];
   const kb=KBUILD.filter(B=>inb(B.cx,B.cy)).map(B=>({id:B.id,role:B.role,kind:B.kind,x:B.x,y:B.y,w:B.w,h:B.h,door:B.door?{x:B.door.x,y:B.door.y,side:B.door.side}:null}));
   const ents=S.ents.filter(e=>inb(e.x,e.y)&&e.kind==='npc').map(e=>({n:e.name,role:e.role,x:+e.x.toFixed(1),y:+e.y.toFixed(1),town:e.town,home:e.home?[e.home.x,e.home.y]:null}));
   const sq=TD.keep.filter(k=>k[0]>=380&&k[0]<=472&&k[1]>=1015&&k[1]<=1082);
   return {log:__TDLOG.filter(l=>inb(l.x,l.y)),pieces,ecol,tiles,T,kb,ents,keep:sq,why:TD.why,n:TD.n,towns:TD.towns,swapped:TD.swapped,signs:ANN.signs.filter(s=>inb(s.x,s.y)),shrines:SHRINES.filter(s=>inb(s.x,s.y)),stations:STATIONS.filter(s=>inb(s.x,s.y)),lights:LIGHTS.filter(l=>inb(l.x,l.y)).length,
     plan:{walks:AB_PLAN.walks,anchors:AB_PLAN.anchors,areas:AB_PLAN.areas,districts:AB_PLAN.districts,roads:AB_PLAN.roads}}; }""")
  D['errs']=errs; json.dump(D,open(out,'w')); b.close()
print('ok',len(D['log']),len(D['pieces']),errs[:3])
