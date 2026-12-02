import json,sys
from PIL import Image,ImageDraw,ImageFont
D=json.load(open(sys.argv[1])); out=sys.argv[2]; mode=sys.argv[3]; title=sys.argv[4]
X0,Y0=380,1015; S=14; M=40
T=D['T']; inv={v:k for k,v in T.items()}
COL={'G':(150,178,116),'TR':(78,118,66),'WA':(64,104,170),'SH':(110,150,196),'RD':(196,192,182),'FL':(226,206,168),'WL':(110,102,96),'CW':(96,94,92),'DI':(186,160,120),'BR':(150,112,70),'SBR':(160,160,160),'FN':(130,98,56),'HB':(150,170,100)}
rows=D['tiles']; w=len(rows[0]); h=len(rows)
im=Image.new('RGB',(w*S+2*M+330,h*S+2*M+30),(250,248,242)); g=ImageDraw.Draw(im,'RGBA')
def f(sz,b=False):
  try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),sz)
  except: return ImageFont.load_default()
F=f(10);FB=f(12,True);FT=f(18,True)
P=lambda x,y:(M+(x-X0)*S,M+30+(y-Y0)*S)
for j,r in enumerate(rows):
  for i,t in enumerate(r):
    a=P(X0+i,Y0+j); g.rectangle([a[0],a[1],a[0]+S-1,a[1]+S-1],fill=COL.get(inv.get(t,''),(205,195,185)))
for x in range(X0,X0+w+1,5):
  a=P(x,Y0); g.line([a[0],a[1],a[0],P(x,Y0+h)[1]],fill=(0,0,0,30)); g.text((a[0],M+14),str(x),font=F,fill=(60,60,60),anchor='mm')
for y in range(Y0,Y0+h+1,5):
  a=P(X0,y); g.line([a[0],a[1],P(X0+w,y)[0],a[1]],fill=(0,0,0,30)); g.text((M-14,a[1]),str(y),font=F,fill=(60,60,60),anchor='mm')
for b in D['kb']:
  a=P(b['x'],b['y']);c=P(b['x']+b['w'],b['y']+b['h']); g.rectangle([a,c],fill=(110,100,92,200),outline=(40,30,20))
  g.text(((a[0]+c[0])/2,(a[1]+c[1])/2),b['id'].replace('ab_',''),font=FB,fill=(255,255,255),anchor='mm')
  d=b['door']; dx,dy=P(d['x']+.5,d['y']+(0 if d['side']=='S' else 0)); g.rectangle([dx-5,dy-3,dx+5,dy+3],fill=(230,40,40))
# keep circles
for k in D['keep']:
  a=P(k[0]-k[2],k[1]-k[2]);c=P(k[0]+k[2],k[1]+k[2]); g.ellipse([a,c],fill=(255,210,0,40) if k[2]<=1.15 else (255,140,0,70))
for wk in D['plan']['walks']:
  pts=[P(*p) for p in wk['pts']]; g.line(pts,fill=(30,90,200,200),width=3)
for e in D['ecol']:
  a=P(e[0],e[1]);c=P(e[2],e[3]); g.rectangle([a,c],outline=(200,0,0),width=1)
import collections
# props
def lab(x,y,t,col):
  a=P(x,y); g.ellipse([a[0]-5,a[1]-5,a[0]+5,a[1]+5],fill=col,outline=(0,0,0)); g.text((a[0]+7,a[1]-1),t,font=F,fill=(0,0,0),anchor='lm')
SRC={'sets':(150,60,200),'plaza':(255,120,0),'authored':(20,160,80)}
short=lambda i:i.replace('td_','').replace('stall_','st.').replace('lantern','lamp')
for l in D['log']:
  if not l['ok'] or not(X0<=l['x']<=X0+w and Y0<=l['y']<=Y0+h): continue
  s=l['src'].split('@')[0].split(':')[0]; lab(l['x'],l['y'],short(l['id']),SRC.get(s,(120,120,120)))
for l in D['log']:
  if mode=='authored' and l['src'].startswith('authored') and not l['ok']:
    a=P(l['x'],l['y']); g.line([a[0]-6,a[1]-6,a[0]+6,a[1]+6],fill=(220,0,0),width=3); g.line([a[0]-6,a[1]+6,a[0]+6,a[1]-6],fill=(220,0,0),width=3); g.text((a[0]+8,a[1]+8),short(l['id'])+' ('+l['why']+')',font=F,fill=(200,0,0))
for q in D['pieces']:
  if q['lm'] and X0<=q['x']<=X0+w and Y0<=q['y']<=Y0+h: lab(q['x'],q['y'],q['lm'],(60,60,200))
for s in D['shrines']: lab(s['x']+.5,s['y']+.5,'SHRINE',(255,230,0))
for e in D['ents']:
  if X0<=e['x']<=X0+w and Y0<=e['y']<=Y0+h: a=P(e['x'],e['y']); g.polygon([(a[0],a[1]-7),(a[0]-6,a[1]+5),(a[0]+6,a[1]+5)],fill=(0,0,0)); g.text((a[0],a[1]+12),e['role'],font=F,fill=(0,0,0),anchor='mm')
g.text((M,8),title,font=FT,fill=(30,30,30))
lx=w*S+2*M+10; ly=M+40
for t,c in [('blue line: acceptance walks (smoke-timed)',(30,90,200)),('yellow: walk keep-clear 1.1',(255,210,0)),('orange: anchor / shrine keep',(255,140,0)),('red box: collider (ECOL)',(200,0,0)),('red bar: door',(230,40,40)),('purple dot: TD_SETS prop',SRC['sets']),('orange dot: tdPlazas prop',SRC['plaza']),('green dot: authored slot',SRC['authored']),('blue dot: AB landmark (lm)',(60,60,200)),('triangle: NPC',(0,0,0))]:
  g.rectangle([lx,ly,lx+12,ly+12],fill=c); g.text((lx+18,ly+6),t,font=F,fill=(0,0,0),anchor='lm'); ly+=20
im.save(out); print(out,im.size)
