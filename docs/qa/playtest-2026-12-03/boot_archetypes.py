import sys, json, os
from playwright.sync_api import sync_playwright
f=os.path.abspath('../../../Shardfall_v0.141.html')
T=['swordsman','maceman','fencer','archer','mage','blacksmith','carpenter','rogue','healer','bard','tamer','advanced']
out={}
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
  for vp,(w,h,mob) in {'desktop':(1280,720,False),'phone':(390,844,True)}.items():
    ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=mob,has_touch=mob,device_scale_factor=1)
    for t in T:
      pg=ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('C:'+m.text) if m.type=='error' else None)
      pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
      ok=pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':t,'town':'abeerdoom'}); pg.wait_for_timeout(1500)
      print(vp,t,ok,flush=True)
      info=pg.evaluate("""()=>{const S=__SF,P=S.P;if(!P)return {noP:1,screen:document.body.innerText.slice(0,200)};return {x:Math.round(P.x),y:Math.round(P.y),hp:P.hp,pack:JSON.stringify(P.pack).slice(0,500),equip:JSON.stringify(P.equip).slice(0,400),quest:JSON.stringify(P.quest).slice(0,200),bank:JSON.stringify(P.bank).slice(0,100)}}""")
      pg.wait_for_timeout(1500)
      pg.screenshot(path=f'shots/{vp}_{t}.png')
      out[f'{vp}/{t}']={'ok':ok,'info':info,'errs':errs[:4]}
      pg.close()
    ctx.close()
  b.close()
json.dump(out,open('a1.json','w'),indent=1)
for k,v in out.items(): print(k,v['ok'],v['errs'],json.dumps(v['info'])[:300])
