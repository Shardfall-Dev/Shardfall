import json, math
from playwright.sync_api import sync_playwright
f='../../../Shardfall_v0.141.html'
R={}
def run(name, fn):
  try: R[name]=fn()
  except Exception as e: R[name]='EXC '+str(e)[:400]
  print(name, json.dumps(R[name])[:1000], flush=True)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium'); pg=b.new_page(viewport={'width':844,'height':390}); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':'blacksmith','town':'abeerdoom'}); pg.wait_for_timeout(3000)
  E=pg.evaluate
  def travel():
    gs=E("()=>__SF.ANN.gates.map(g=>[g.n,Math.round(g.x),Math.round(g.y)])")
    out=[]
    for i in range(len(gs)):
      g=gs[i]
      E("([x,y])=>{const P=__SF.P;P.x=x+1;P.y=y+1}",[g[1],g[2]]); pg.wait_for_timeout(200)
      E("(i)=>__SF.annGateTo(i)",i); pg.wait_for_timeout(600)
      out.append({'to':g[0],'pos':E("()=>[Math.round(__SF.P.x),Math.round(__SF.P.y)]"),'ok':E("()=>__SF.canStand(__SF.P,__SF.P.x,__SF.P.y)")})
    return {'gates':gs,'visits':out}
  run('moongates',travel)
  def doors():
    E("()=>{const P=__SF.P;P.x=415;P.y=1052}")
    ds=E("()=>__SF.DOORS.filter(d=>Math.hypot(d.x-415,d.y-1052)<60).slice(0,4).map(d=>({x:d.x,y:d.y,open:d.open,mat:d.mat}))")
    E("()=>{const d=__SF.DOORS.filter(d=>Math.hypot(d.x-415,d.y-1052)<60)[0];__SF.useDoor(d)}"); pg.wait_for_timeout(600)
    return {'near':ds,'afterOpen':E("()=>__SF.DOORS.filter(d=>Math.hypot(d.x-415,d.y-1052)<60)[0].open")}
  run('doors',doors)
  def trade():
    k=E("()=>{const S=__SF;const m=S.mktKeepers();return Object.keys(m).map(t=>[t,m[t].length,m[t].slice(0,3).map(n=>n.name+':'+n.role)])}")
    E("""()=>{const S=__SF,P=S.P;const n=S.mktKeepers().abeerdoom[0];window.__n=n;P.x=n.x+1;P.y=n.y+1;P.talkTo=n;S.talk(n)}"""); pg.wait_for_timeout(600)
    pg.screenshot(path='shots/shop.png')
    items=E("()=>{const S=__SF,n=window.__n;const s=S.mktShop(n);return JSON.stringify(s).slice(0,400)}")
    return {'keepers':k,'shop':items,'who':E("()=>window.__n.name+' '+window.__n.role")}
  run('trade_open',trade)
  def trade2():
    r=E("""()=>{const S=__SF,P=S.P,n=window.__n;const d=S.mktDefs(n);const ids=(d||[]).map(x=>x.id).slice(0,8);
      const g0=S.SF.count(P.pack,'gold');const b=ids.length?S.mktBuy(n,ids[0],1,g0):null;return {ids,b:b&&JSON.stringify(b).slice(0,200),g0}}""")
    return r
  run('trade_buy',trade2)
  def craft():
    E("()=>{__SF.closePanel()}")
    E("""()=>{const S=__SF,P=S.P;const a=S.STATIONS.find(t=>t.k==='anvil'&&t.town==='abeerdoom');P.x=a.x+.5;P.y=a.y+1.5;
       S.SF.addItem&&S.SF.addItem(P.pack,'ironbar',3);}""")
    inv=E("()=>__SF.P.pack.items.map(i=>i.id+'x'+i.qty).join(',')")
    return {'inv':inv,'has_addItem':E("()=>typeof __SF.SF.addItem")}
  run('craft_setup',craft)
  b.close()
json.dump({'R':R,'errs':errs[:6]},open('s4.json','w'),indent=1); print('ERRS',errs[:6])
