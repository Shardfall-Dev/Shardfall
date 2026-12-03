import json, math
from playwright.sync_api import sync_playwright
f='../../../Shardfall_v0.141.html'
R={}
def run(name, fn):
  try: R[name]=fn()
  except Exception as e: R[name]='EXC '+str(e)[:400]
  print(name, json.dumps(R[name])[:1000], flush=True)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium'); pg=b.new_page(viewport={'width':1280,'height':720}); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(3000)
  E=pg.evaluate
  def law():
    E("""()=>{const S=__SF,P=S.P;const c=S.ents.find(e=>e.kind==='npc'&&e.role==='resident'&&Math.hypot(e.x-P.x,e.y-P.y)<20);P.x=c.x-1;P.y=c.y;P.sel=c;window.__v=c}""")
    pg.wait_for_timeout(300)
    n0=E("()=>({noto:__SF.notoOf(__SF.P),name:__v.name,hp:__v.hp})")
    pg.keyboard.press('Tab')
    for i in range(30):
      E("()=>{const S=__SF,P=S.P,c=window.__v;if(c.hp>0&&!c.gone){P.sel=c;P.x=c.x-.8;P.y=c.y}}")
      pg.keyboard.press('Space'); pg.wait_for_timeout(500)
    pg.wait_for_timeout(2000)
    r=E("""()=>{const S=__SF,P=S.P;const g=S.ents.filter(e=>e.kind==='npc'&&e.role==='guard');
      return {noto:S.notoOf(P),victimHp:window.__v.hp,victimDown:!!window.__v.downed,dead:!!window.__v.dead,
       guardsTargeting:g.filter(x=>x.foe===P||x.target===P||(x.npcFight&&JSON.stringify(x.npcFight).includes('Tess'))).length,guards:g.length,LAWF:JSON.stringify(S.LAWF),
       crim:JSON.stringify(S.P.crim||S.P.law||null).slice(0,200),hp:P.hp}}""")
    # let guards act
    pg.wait_for_timeout(8000)
    r2=E("""()=>{const S=__SF,P=S.P;const g=S.ents.filter(e=>e.kind==='npc'&&e.role==='guard');return {hp:P.hp,ghost:P.ghost,guardsNear:g.filter(x=>Math.hypot(x.x-P.x,x.y-P.y)<10).length,LAWF:JSON.stringify(S.LAWF),noto:S.notoOf(P)}}""")
    return {'n0':n0,'after':r,'later':r2}
  run('law_assault',law)
  pg.screenshot(path='shots/law.png')
  b.close()
json.dump({'R':R,'errs':errs[:6]},open('s3.json','w'),indent=1); print('ERRS',errs[:6])
