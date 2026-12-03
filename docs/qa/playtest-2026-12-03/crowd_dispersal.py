from playwright.sync_api import sync_playwright
f='../../../Shardfall_v0.141.html'
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium'); pg=b.new_page(viewport={'width':844,'height':390})
  pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(2000)
  E=pg.evaluate
  q="()=>{const S=__SF,P=S.P;const n=S.ents.filter(e=>e.kind==='npc'&&e.life&&e.life.prof==='citizen');return JSON.stringify({total:n.length,near:n.filter(e=>Math.hypot(e.x-P.x,e.y-P.y)<12).length,atHome:n.filter(e=>e.home&&Math.hypot(e.x-e.home.x,e.y-e.home.y)<6).length,hour:+S.hourOfDay().toFixed(2),tiers:n.reduce((a,e)=>(a[e.tier]=(a[e.tier]||0)+1,a),{}),moving:n.filter(e=>e.nav&&e.nav.state==='moving').length})}"
  print(E(q))
  for k in range(4):
    E("()=>__SF.skipGT(300)"); pg.wait_for_timeout(8000); print(E(q))
  pg.screenshot(path='shots/crowd_later.png')
  b.close()
