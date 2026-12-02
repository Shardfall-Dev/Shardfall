import os
import sys,glob,re
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
  for f in sorted(glob.glob(sys.argv[1]+'/*.svg')):
    s=open(f).read(); m=re.search(r'width="(\d+)" height="(\d+)"',s); w,h=int(m[1]),int(m[2])
    pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1.5); pg.set_content('<body style="margin:0">'+s+'</body>'); pg.screenshot(path=f[:-4]+'.png',animations='disabled',timeout=90000); pg.close(); print(f,w,h)
  b.close()
