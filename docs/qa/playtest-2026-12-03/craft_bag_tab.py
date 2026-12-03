import json
from playwright.sync_api import sync_playwright
f='../../../Shardfall_v0.141.html'
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium'); pg=b.new_page(viewport={'width':844,'height':390}); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':'blacksmith','town':'abeerdoom'}); pg.wait_for_timeout(3000)
  E=pg.evaluate
  print(E("()=>__SF.P.pack.items.map(i=>i.id+'x'+i.qty).join(',')"))
  E("""()=>{const S=__SF,P=S.P;const a=S.STATIONS.find(t=>t.k==='anvil'&&t.town==='abeerdoom');P.x=a.x+.5;P.y=a.y+1.5;
     for(const [id,q] of [['ironbar',3],['strap',3]]){const it=S.SF.ITEMS[id];P.pack.items.push({uid:9000+q+id.length,id,qty:q});}}""")
  print(E("()=>__SF.P.pack.items.map(i=>i.id+'x'+i.qty).join(',')"))
  print(E("()=>{try{return JSON.stringify(__SF.startCraft('dagger',1,'iron'))}catch(e){return 'EXC '+e.message}}"))
  pg.wait_for_timeout(9000)
  print(E("()=>__SF.P.pack.items.map(i=>i.id+'x'+i.qty).join(',')"), E("()=>JSON.stringify(__SF.P.task)"))
  # bag + Tab
  pg.keyboard.press('b'); pg.wait_for_timeout(600); pg.screenshot(path='shots/bag_phone.png')
  w0=E("()=>__SF.P.war"); pg.keyboard.press('Tab'); pg.wait_for_timeout(300); w1=E("()=>__SF.P.war"); print('Tab with bag open',w0,w1,E("()=>__SF.PANEL"))
  pg.keyboard.press('Escape')
  print('errs',errs[:5])
  b.close()
