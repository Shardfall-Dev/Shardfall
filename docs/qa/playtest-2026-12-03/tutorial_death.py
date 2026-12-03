import json, math
from playwright.sync_api import sync_playwright
f='../../../Shardfall_v0.141.html'
R={}
def run(name, fn):
  try: R[name]=fn()
  except Exception as e: R[name]='EXC '+str(e)[:400]
  print(name, json.dumps(R[name])[:900], flush=True)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/opt/pw-browsers/chromium'); pg=b.new_page(viewport={'width':1280,'height':720}); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('file://'+f); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o=>__CC.quick(o)",{'name':'Tess','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(3000)
  E=pg.evaluate
  def hale(): return "S.ents.find(e=>e.kind==='npc'&&e.name&&e.name.startsWith('Sergeant-at-arms Roderic Hale'))"
  def accept():
    E(f"()=>{{const S=__SF,P=S.P,h={hale()};P.x=h.x+1;P.y=h.y+1.5;P.talkTo=h;S.talk(h)}}")
    pg.wait_for_timeout(400)
    E("()=>{const S=__SF;S.ACT.gqacc({q:'BW1'})}"); pg.wait_for_timeout(300)
    return E("()=>JSON.stringify(__SF.gq('BW1'))")
  run('bw1_accept',accept)
  def rats():
    E("()=>{__SF.closePanel()}")
    E("()=>{const S=__SF,P=S.P,a=S.TUT_SPOT.yard();P.x=a.x;P.y=a.y;}"); pg.wait_for_timeout(1500)
    pg.keyboard.press('Tab'); pg.wait_for_timeout(200)
    war=E("()=>__SF.P.war")
    log=[]
    for i in range(80):
      st=E("""()=>{const S=__SF,P=S.P;const m=S.ents.filter(e=>e.kind==='mon'&&e.quest==='yard'&&!e.dead&&!e.gone);return {n:m.length,hp:P.hp,ghost:P.ghost,q:JSON.stringify(S.gq('BW1')),
        m:m[0]&&{x:m[0].x,y:m[0].y}}}""")
      if st['ghost'] or 'done' in st['q'] and 'claim' not in st['q'] and False: break
      if st['n']==0 and i>10: break
      if st['m']:
        E("([x,y])=>{const S=__SF,P=S.P;const m=S.ents.find(e=>e.kind==='mon'&&e.quest==='yard'&&!e.dead&&!e.gone);P.sel=m;P.x=m.x-.7;P.y=m.y-.4}",[0,0])
        pg.keyboard.press('Space')
      pg.wait_for_timeout(700)
    fin=E("()=>({q:JSON.stringify(__SF.gq('BW1')),hp:__SF.P.hp,ghost:__SF.P.ghost,war:__SF.P.war})")
    return {'warAfterTab':war,'final':fin}
  run('rats',rats)
  def claim():
    E(f"()=>{{const S=__SF,P=S.P,h={hale()};P.x=h.x+1;P.y=h.y+1.5;P.talkTo=h;S.talk(h)}}"); pg.wait_for_timeout(300)
    g0=E("()=>__SF.SF.count(__SF.P.pack,'gold')")
    E("()=>__SF.ACT.gqclaim({q:'BW1'})"); pg.wait_for_timeout(300)
    return {'gold':[g0,E("()=>__SF.SF.count(__SF.P.pack,'gold')")],'q':E("()=>JSON.stringify(__SF.gq('BW1'))"),'bandages':E("()=>__SF.SF.count(__SF.P.pack,'bandage')")}
  run('bw1_claim',claim)
  def death():
    E("()=>{__SF.closePanel()}")
    E("()=>{const S=__SF,P=S.P;P.x=415;P.y=1052;S.playerDies(null)}"); pg.wait_for_timeout(500)
    g=E("()=>({ghost:__SF.P.ghost,hp:__SF.P.hp,safe:__SF.P.deathSafe,pack:__SF.P.pack.items.length})")
    E("()=>{const S=__SF;S.resurrect(S.SHRINES&&S.SHRINES[0]&&S.SHRINES[0])}"); pg.wait_for_timeout(500)
    return {'ghost':g,'after':E("()=>({ghost:__SF.P.ghost,hp:__SF.P.hp,pack:__SF.P.pack.items.length,eq:__SF.P.equip.weapon&&__SF.P.equip.weapon.id})")}
  run('death_safe',death)
  def death_wild():
    E("()=>{const S=__SF,P=S.P;P.x=900;P.y=1300;}"); pg.wait_for_timeout(300)
    prot=E("()=>__SF.protAt(__SF.P.x,__SF.P.y)")
    E("()=>__SF.playerDies(null)"); pg.wait_for_timeout(300)
    g=E("()=>({ghost:__SF.P.ghost,pack:__SF.P.pack.items.map(i=>i.id),corpse:__SF.ents.filter(e=>e.kind==='corpse'&&e.mine).length})")
    E("()=>__SF.resurrect()"); pg.wait_for_timeout(300)
    return {'prot':prot,'ghost':g,'after':E("()=>({ghost:__SF.P.ghost,hp:__SF.P.hp,pack:__SF.P.pack.items.map(i=>i.id)})")}
  run('death_wild',death_wild)
  pg.screenshot(path='shots/after_death.png')
  b.close()
json.dump({'R':R,'errs':errs[:6]},open('s2.json','w'),indent=1); print('ERRS',errs[:6])
