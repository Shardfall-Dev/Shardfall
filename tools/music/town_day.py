"""Bread on the Sill: town by day. G mixolydian, 4/4 at 96, 40 bars, loops. Every note is written here."""
import sys,json,os; sys.path.insert(0,os.environ['MUSIC_SKILL'])
from pathlib import Path
from musiclib import blocks, expression
from musiclib.builder import Song
T='Bread on the Sill (town by day)'; HERE=Path(os.environ.get('MUSIC_OUT','work/music'))/'s2-town-day'; HERE.mkdir(parents=True,exist_ok=True)
s=Song(T,bars=40,tempo=96.0,meter=(4,4),tail_seconds=5,performance={'version':2},config=os.environ['MUSIC_CFG'])
s.section('door',8,intent='recorder states the tune over lute-like strumstick and harp')
s.section('market',8,intent='tune again, varied, with drum and an answering flute')
s.section('well',8,intent='calm middle in the relative minor, flute leads, no drum')
s.section('lane',8,intent='recorder and flute trade short phrases, plucked psaltery sparkles')
s.section('home',8,intent='tune at its fullest with strings, turning back to the start')
A1=['G','F','C','Dm','G','Em','F','G']; A2=['G','F','C','Dm','G','C','Dm','G']; B=['Em','C','G','D','Em','C','Am','D']; C=['C','G','F','C','Am','Em','F','D']; A3=['G','F','C','Dm','G','Em','F','Dm']
CH=A1+A2+B+C+A3
for i,c in enumerate(CH): s.harmony(i+1,1,c)
V={'G':[43,55,59,62,67],'F':[41,53,57,60,65],'C':[48,55,60,64,67],'Dm':[50,57,62,65,69],'Em':[40,52,59,64,67],'Am':[45,57,60,64,69],'D':[50,57,62,66,69]}
rec=s.part('recorder','melody','vcsl_winds 0:74',keys=(70,98),mix={'level_dbfs':-21,'pan':.08,'highpass':300,'lowpass':8000,'reverb_db':-13})
fl=s.part('flute','countermelody','iowa_winds 0:73',keys=(55,91),performance={'legato':{'mode':'crossfade','crossfade_ms':90,'max_interval':9}},mix={'level_dbfs':-22,'pan':-.18,'highpass':170,'lowpass':7500,'reverb_db':-12})
lute=s.part('lute','harmony','vcsl_world 0:25',keys=(48,83),mix={'level_dbfs':-26,'pan':-.3,'highpass':130,'lowpass':7000,'reverb_db':-15})
harp=s.part('harp','harmony','vcsl_world 0:46',keys=(34,94),mix={'level_dbfs':-25,'pan':.28,'highpass':50,'reverb_db':-13})
psal=s.part('psaltery','countermelody','vcsl_world 0:15',keys=(68,92),mix={'level_dbfs':-32,'pan':.45,'highpass':400,'lowpass':8000,'reverb_db':-11})
strg=s.part('strings','texture','vsco 0:48',keys=(40,84),mix={'level_dbfs':-29,'highpass':120,'lowpass':5500,'reverb_db':-11,'width':.9})
drum=s.part('drum','drums','vcsl_world 128:25',mix={'level_dbfs':-29,'pan':-.05,'lowpass':5000,'reverb_db':-13})
def line(p,ph,o,ns,tr=0,dv=0):
    for bar,b,k,d,v in ns: p.note(o+bar,b,k+tr,d,velocity=v+dv,phrase=ph)
a=[(1,1,74,1.5,76),(1,2.5,71,.5,62),(1,3,72,.5,65),(1,3.5,74,.5,68),(1,4,79,1,74),(2,1,77,1,74),(2,2,76,.5,62),(2,2.5,72,1,66),(2,4,72,.5,60),(2,4.5,74,.5,64)]
b=[(3,1,76,1.5,76),(3,2.5,79,.5,66),(3,3,76,.5,65),(3,3.5,74,.5,62),(3,4,72,1,66),(4,1,74,.5,66),(4,1.5,77,.5,68),(4,2,81,1.75,72)]
c=[(5,1,74,1.5,76),(5,2.5,71,.5,62),(5,3,72,.5,65),(5,3.5,74,.5,68),(5,4,83,1,80),(6,1,79,1,74),(6,2,76,.5,64),(6,2.5,79,.5,66),(6,3,83,1,74),(6,4,79,.5,66),(6,4.5,76,.5,62)]
d=[(7,1,77,.75,70),(7,1.75,76,.25,58),(7,2,72,1,64),(7,3,77,.5,68),(7,3.5,81,.5,72),(7,4,77,1,70),(8,1,79,2.5,70)]
c2=[(5,1,74,1,76),(5,2,79,.5,68),(5,2.5,78-1,.5,64),(5,3,76,.5,65),(5,3.5,74,.5,62),(5,4,79,1,74),(6,1,84,1.5,82),(6,2.5,83,.5,70),(6,3,79,1,70),(6,4,76,1,66)]
d2=[(7,1,77,.5,70),(7,1.5,81,.5,74),(7,2,77,.5,68),(7,2.5,74,.5,64),(7,3,72,.5,62),(7,3.5,74,.5,64),(7,4,77,1,70),(8,1,74,.5,64),(8,1.5,76,.25,60),(8,1.75,77,.25,62),(8,2,79,2,72)]
d3=[(7,1,77,.75,70),(7,1.75,76,.25,58),(7,2,72,1,64),(7,3,74,.5,66),(7,3.5,77,.5,68),(7,4,81,1,72),(8,1,77,1,68),(8,2,76,.5,62),(8,2.5,74,1.5,62)]
line(rec,'a',0,a);line(rec,'b',0,b);line(rec,'c',0,c);line(rec,'d',0,d)
line(rec,'a2',8,a);line(rec,'b2',8,b);line(rec,'c2',8,c2);line(rec,'d2',8,d2)
line(fl,'k1',8,[(2,3.5,69,.5,56),(2,4,67,1,58),(3,1,67,2,60),(3,3,64,2,58),(4,1,64,1.5,58),(4,2.5,67,.5,58),(4,3,69,1,62),(4,4,72,1,64),(5,1,71,3,62),(6,1,67,2,60),(6,3,72,2,62),(7,1,69,2,60),(7,3,65,2,58),(8,1,67,3,58)])
line(fl,'w1',16,[(1,1,67,2,66),(1,3,71,1,66),(1,4,76,1,72),(2,1,74,1,70),(2,2,72,2,66),(2,4,67,1,60),(3,1,71,1.5,66),(3,2.5,72,.5,62),(3,3,74,2,68),(4,1,69,2.5,62)])
line(fl,'w2',16,[(5,1,67,1,64),(5,2,71,1,68),(5,3,76,1.5,74),(5,4.5,78,.5,70),(6,1,79,2,78),(6,3,76,1,70),(6,4,72,1,66),(7,1,74,.5,66),(7,1.5,76,.5,66),(7,2,72,1,64),(7,3,69,2,62),(8,1,66,1,60),(8,2,69,1,62),(8,3,74,1.5,66)])
line(rec,'l1',24,[(1,1,76,.5,70),(1,1.5,79,.5,70),(1,2,84,1.5,78),(2,1,83,.5,72),(2,1.5,79,.5,66),(2,2,74,1.5,66),(5,1,81,.5,72),(5,1.5,79,.5,66),(5,2,76,1.5,68),(6,1,79,.5,70),(6,1.5,76,.5,64),(6,2,71+3-3+0+0,1.5,64)])
line(fl,'l2',24,[(1,3.5,67,.5,62),(1,4,72,1,66),(2,3.5,71,.5,62),(2,4,74,1,66),(3,1,72,1,66),(3,2,69,1,62),(3,3,65,2,60),(4,1,67,1,62),(4,2,72,.5,62),(4,2.5,74,.5,64),(4,3,76,2,68),(5,3.5,72,.5,62),(5,4,76,1,66),(6,3.5,67,.5,60),(6,4,71,1,64),(7,1,69,1,64),(7,2,72,1,66),(7,3,77,2,70),(8,1,74,1.5,66),(8,2.5,69,1.5,62)])
line(rec,'l3',24,[(7,4,77,.5,64),(7,4.5,79,.5,66),(8,1,81,1,72),(8,2,78,1,68),(8,3,74,1,66),(8,4,72,.5,62),(8,4.5,72+1-1,.25,58)])
line(rec,'a3',32,a);line(rec,'b3',32,b);line(rec,'c3',32,c2);line(rec,'d3',32,d3)
line(fl,'h1',32,[(1,1,67,2,62),(1,3,71,2,62),(2,1,69,2,62),(2,3,65,2,60),(3,1,67,2,62),(3,3,72,2,64),(4,1,69,3,62),(4,4,71,1,62),(5,1,71,3,64),(5,4,74,1,64),(6,1,76,2,66),(6,3,71,2,62),(7,1,69,2,62),(7,3,72,2,62),(8,1,69,3.5,58)])
LP=[[(1,2),(1.5,3),(2.5,4),(3,2),(3.5,3),(4.5,4)],[(1,2),(2,3),(2.5,4),(3.5,3),(4,2),(4.5,3)],[(1.5,3),(2,4),(3,2),(3.5,4),(4,3)]]
for i,ch in enumerate(CH):
    bar=i+1; v=V[ch]; sec=i//8
    # harp: root and fifth, then a rising figure that changes with the section
    harp.note(bar,1,v[0],3,velocity=64); harp.note(bar,3,v[1],2,velocity=52)
    fig={0:[(2,2),(3.5,3),(4,4)],1:[(1.5,2),(2,3),(2.5,4),(4,3)],2:[(1.5,1),(2,2),(2.5,3),(3,4),(3.5,3),(4,2),(4.5,1)],3:[(2,3),(2.5,4),(4,2),(4.5,3)],4:[(1.5,2),(2,3),(2.5,4),(3.5,3),(4,4),(4.5,2)]}[sec]
    for k,(bt,n) in enumerate(fig): harp.note(bar,bt,v[n]+(12 if sec in(1,3) and n==4 else 0),min(1.0,5-bt),velocity=46+(k%3)*4)
    if sec!=2:
        for k,(bt,n) in enumerate(LP[(i*2+sec)%3]): lute.note(bar,bt,v[n] if v[n]>=48 else v[n]+12,min(.6,5-bt),velocity=60 if bt==1 else 48+(k%2)*6)
    else:
        for n in(2,3,4): lute.note(bar,1+.04*n,v[n],2.8,velocity=44)
    if sec in(2,4):
        for n in(1,2,3): strg.note(bar,1,v[n],4,velocity=50 if sec==2 else 56)
    if sec in(1,3,4):
        for bt,k,ve in ([(1,35,62),(2.5,37,44),(3,37,50),(4,35,46),(4.5,37,40)] if i%2 else [(1,35,64),(2,37,46),(3.5,37,42),(4,37,48)]): drum.note(bar,bt,k,min(.5,5-bt),velocity=ve)
for bar,b,k in [(26,2.5,79),(26,3,83),(28,1,84),(28,1.5,79),(30,2.5,76),(30,3,79),(32,3,86),(36,3.5,81),(36,4,77),(40,3,77),(40,3.5,74),(24,4,81),(24,4.5,78)]: psal.note(bar,b,k,min(1.5,5-b),velocity=60)
expression.apply(s.project,{},blocks.seed(T),drift='time')
s.project['loop']={'start_bar':0}
for t in s.project['tracks']:
    for n in t['notes']:
        if n.get('timing_ms',0)<0 and n.get('on',99)<.6: n['timing_ms']=0
s.project['association']={'none':'the brief fixed the scene, the mood and the instruments'}
(s.save if hasattr(s,'save') else s.write)(HERE/'song.json')
