import os
import sys
from playwright.sync_api import sync_playwright
f,tag=sys.argv[1],sys.argv[2]; out=sys.argv[3]
V=[('bank_approach',400.5,1044.0),('fountain',426.5,1054.0),('market_rowA',413.0,1040.0),('rowB_herald',436.0,1044.0),('crown_green',395.0,992.0),('castle_court',320.0,990.0),('castle_avenue',352.0,990.0),('castle_statue',292.0,996.0),('hold_yard',463.0,842.0),('east_market',575.0,1062.0),('quay_west',395.0,1116.0),('quay_east',540.0,1116.0),('fish_hall',510.0,1110.0),('guild_street',436.0,942.0),('crown_road',436.0,988.0),('lyre_garden',399.0,921.0),('lute_lane',442.0,909.0),('east_homes',526.0,882.0),('east_lamp',526.0,958.0),('gazebo_garden',571.0,917.0),('temple_approach',567.0,990.0),('east_gate',631.0,990.0)]
# optional 4th argument: a comma list of view names (default: all); the Stage 2 views are shot on the phone too
ONLY=set(sys.argv[4].split(',')) if len(sys.argv)>4 else None
PHONE={'bank_approach','fountain','crown_green','castle_court','castle_avenue','castle_statue','hold_yard','east_market','quay_west','quay_east','fish_hall','guild_street','crown_road','lyre_garden','lute_lane','east_homes','east_lamp','gazebo_garden','temple_approach','east_gate'}
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
  for dev,vp in [('desktop',{'width':1280,'height':720}),('phone',{'width':844,'height':390})]:
    pg=b.new_page(viewport=vp)
    pg.goto('file://'+f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("o => __CC.quick(o)",{'name':'Mapper','template':'swordsman','town':'abeerdoom'}); pg.wait_for_timeout(1500)
    for n,x,y in V:
      if ONLY and n not in ONLY: continue
      if dev=='phone' and n not in PHONE: continue
      pg.evaluate("([x,y]) => { const S=__SF; S.P.x=x; S.P.y=y; S.update(.05); S.render(); }",[x,y]); pg.wait_for_timeout(700)
      pg.screenshot(path=f'{out}/{tag}_{dev}_{n}.png')
    pg.close()
  b.close()
