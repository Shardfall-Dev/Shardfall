import os
import sys
from playwright.sync_api import sync_playwright
f,tag=sys.argv[1],sys.argv[2]; out=sys.argv[3]
V=[('bank_approach',400.5,1044.0),('fountain',426.5,1054.0),('market_rowA',413.0,1040.0),('rowB_herald',436.0,1044.0),('crown_green',395.0,992.0),('castle_court',320.0,990.0)]
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
  for dev,vp in [('desktop',{'width':1280,'height':720}),('phone',{'width':844,'height':390})]:
    pg=b.new_page(viewport=vp)
    pg.goto('file://'+f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("o => __CC.quick(o)",{'name':'Mapper','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(1500)
    for n,x,y in V:
      if dev=='phone' and n not in('bank_approach','fountain'): continue
      pg.evaluate("([x,y]) => { const S=__SF; S.P.x=x; S.P.y=y; S.update(.05); S.render(); }",[x,y]); pg.wait_for_timeout(700)
      pg.screenshot(path=f'{out}/{tag}_{dev}_{n}.png')
    pg.close()
  b.close()
