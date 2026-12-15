import os,sys,pathlib,json
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 for width,height in [(1280,800),(844,390)]:
  pg=b.new_page(viewport=dict(width=width,height=height),is_mobile=width==844,has_touch=width==844)
  pg.set_default_timeout(90000)
  pg.on('pageerror',lambda e: print('error',e))
  pg.goto(pathlib.Path(sys.argv[1]).resolve().as_uri())
  pg.evaluate("()=>__CC.quick({name:'Astrid',template:'warrior'})")
  pg.wait_for_function('window.__SF && !!__SF.P')
  def check(tag,src):
   print(width,tag,json.dumps(pg.evaluate("""()=>{const S=__SF,P=S.P,SF=S.SF,H=SF_HOUSING,D=S.stableDev,X=__SHIPS,click=q=>document.querySelector(q).click(),last=()=>S.LOG.slice(-1)[0].t,add=(bag,id,n)=>{let it=SF.newItem(id,n);let r=SF.addItem(bag,it,bag===P.pack?SF.EQ.capFor(P):undefined);if(!r.ok)throw Error(r.reason);return it},near=role=>{let e=S.ents.find(x=>x.kind==='npc'&&x.role===role);P.x=e.x+1;P.y=e.y+.5;P.talkTo=e;return e};"""+src+"}")),flush=True)
  check('deeds',"""const n=near('architect'),gold=()=>SF.count(P.pack,'gold')+SF.count(P.bank,'gold');add(P.bank,'gold',600000);S.talk(n);
    return Object.keys(H.PLANS).filter(k=>!H.PLANS[k].later).map(k=>{const before=gold();click('[data-a=hobuy][data-k='+k+']');const paid=before-gold(),base=gold();click('[data-a=hosell]');return [k,paid,gold()-base,Math.floor(paid*70/100),SF.count(P.pack,H.deedId(k))]})""")
  check('horse',"""const n=S.ents.find(e=>e.kind==='npc'&&/Rolf/.test(e.name));P.x=n.x+1;P.y=n.y+.5;P.talkTo=n;P.pack.items=P.pack.items.filter(i=>i.id!=='gold');add(P.pack,'gold',700);
    D.openPanel('trainer');click('[data-a=packbuy][data-t=pack_horse]');const h=S.ents.find(e=>e.kind==='pet'&&e.type==='pack_horse');P.sel=h;h.x=P.x+.8;h.y=P.y;const loads=[];
    for(let i=0;i<4;i++){const it=add(P.pack,'ironbar',60);S.ACT.beastopen();click('[data-a=beastput][data-u="'+it.uid+'"]');loads.push(SF.count(h.cont,'ironbar'))}
    click('[data-a=beasttake]');return {loads,stacks:h.cont.items.length,cap:SF.carryCap(P),weight:SF.containerKg(h.cont)*SF.WU,left:SF.count(h.cont,'ironbar'),last:last(),save:S.save()}""")
  pg.screenshot(path=str(width)+'horse.png')
  check('sloop',"""const n=near('shipwright');S.talk(n);click('[data-a=shipbuy][data-k=sloop]');const deed=P.pack.items.find(x=>x.id==='shipdeed_sloop');P.x=331.5;P.y=1120.5;X.place(deed.uid,{x:331.5,y:1124.5});X.tick(.05);X.cmd('board');const s=X.V.list[0],q=[0,.7,-.7].map(d=>X.S.toWorld(s,X.S.parts(s.kind).hold[0]-1,d)).find(q=>X.S.deckOk(s,...q));[P.x,P.y]=q;const loads=[];
    for(let i=0;i<5;i++){const it=add(P.pack,'ironbar',45);X.cmd('hold');click('[data-a=shipstow][data-u="'+it.uid+'"]');loads.push(SF.count(s.hold,'ironbar'))}
    click('[data-a=shiptake]');return {loads,stacks:s.hold.items.length,cap:SF.carryCap(P),weight:SF.containerKg(s.hold)*SF.WU,left:SF.count(s.hold,'ironbar'),last:last(),save:S.save()}""")
  pg.screenshot(path=str(width)+'ship.png')
  pg.reload();pg.locator('[data-c=cont]').first.click();pg.wait_for_function('window.__SF && !!__SF.P')
  check('reload',"""const s=X.V.list[0];X.cmd('hold');click('[data-a=shiptake]');const take=last();[P.x,P.y]=X.S.boardSpot(s,331.5,1120.5);X.cmd('dock');return {take,dock:last(),left:SF.count(s.hold,'ironbar'),pack:SF.count(P.pack,'ironbar'),ships:X.V.list.length}""")
  pg.close()
 b.close()
