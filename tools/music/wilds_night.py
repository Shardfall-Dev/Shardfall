"""Owls over the Heath: the wilds at night. E dorian, 4/4 at 63, 32 bars, loops. Every note is written here."""
import sys,os; sys.path.insert(0,os.environ['MUSIC_SKILL'])
from pathlib import Path
from musiclib import blocks, expression
from musiclib.builder import Song
T='Owls over the Heath (the wilds at night)'; HERE=Path(os.environ.get('MUSIC_OUT','work/music'))/'s2-wilds-night'; HERE.mkdir(parents=True,exist_ok=True)
s=Song(T,bars=32,tempo=63.0,meter=(4,4),tail_seconds=7,performance={'version':2},config=os.environ['MUSIC_CFG'])
s.section('dusk',8,intent='harp alone, then the low flute asks its question')
s.section('path',8,intent='the question again, answered by a bowed psaltery far off')
s.section('hollow',8,intent='strings move under a long line, the darkest place')
s.section('stars',8,intent='the question thinned out, back to the bare harp')
CH=['Em','A','Em','Bm','G','D','A','Em']+['Em','A','G','D','Em','Bm','A','A']+['G','Bm','Em','A','G','D','Bm','Bm']+['Em','A','Em','D','G','A','Bm','Bm']
for i,c in enumerate(CH): s.harmony(i+1,1,c)
V={'Em':[40,52,59,64,67,71],'A':[45,52,57,64,69,73],'Bm':[47,54,59,62,66,74],'G':[43,55,62,67,71,74],'D':[38,50,57,62,69,74]}
fl=s.part('flute','melody','iowa_winds 0:74',keys=(48,85),performance={'legato':{'mode':'crossfade','crossfade_ms':130,'max_interval':9}},mix={'level_dbfs':-20,'pan':-.08,'highpass':120,'lowpass':6500,'reverb_db':-9})
harp=s.part('harp','harmony','vcsl 0:46',keys=(24,103),mix={'level_dbfs':-23,'pan':.22,'highpass':38,'reverb_db':-10})
bow=s.part('psaltery','countermelody','vcsl_world 1:15',keys=(68,92),mix={'level_dbfs':-33,'pan':.5,'highpass':400,'lowpass':5500,'reverb_db':-6})
rec=s.part('recorder','countermelody','vcsl_winds 6:74',keys=(58,86),mix={'level_dbfs':-27,'pan':-.45,'highpass':250,'lowpass':5500,'reverb_db':-6})
strg=s.part('strings','texture','vsco 0:48',keys=(36,84),mix={'level_dbfs':-28,'highpass':38,'lowpass':4500,'reverb_db':-9,'width':.9})
def line(p,ph,ns):
    for bar,b,k,d,v in ns: p.note(bar,b,k,d,velocity=v,phrase=ph)
line(fl,'q1',[(3,2,64,1,58),(3,3,67,.5,58),(3,3.5,66,.5,56),(3,4,71,1.5,66),(4,1.5,69,.5,58),(4,2,66,2.5,58)])
line(fl,'q2',[(5,2,67,1,60),(5,3,71,.5,60),(5,3.5,69,.5,58),(5,4,74,1.5,70),(6,1.5,73,.5,60),(6,2,69,1.5,60),(6,3.5,66,.5,54),(6,4,69,1,58),(7,1,64,1.5,60),(7,2.5,66,.5,54),(7,3,61,1.5,54),(7,4.5,62,.5,54),(8,1,64,3,56)])
line(fl,'p1',[(9,2,64,1,62),(9,3,67,.5,60),(9,3.5,66,.5,58),(9,4,71,1.5,68),(10,1.5,73,.5,64),(10,2,76,2,72),(11,1,74,1.5,68),(11,2.5,71,.5,60),(11,3,67,1.5,60),(11,4.5,69,.5,56),(12,1,66,3,58)])
line(fl,'p2',[(13,2,67,1,60),(13,3,71,1,64),(13,4,76,1,72),(14,1,74,1,68),(14,2,73,.5,62),(14,2.5,71,1.5,62),(14,4,66,1,56),(15,1,69,2,60),(15,3,64,1,56),(15,4,66,1,56),(16,1,61,2.5,54)])
line(rec,'e1',[(8,3.5,76,.25,50),(8,3.75,74,1.25,52),(16,3,76,.25,50),(16,3.25,73,1.5,52),(24,2.5,78,.25,50),(24,2.75,74,1.5,52)])
line(bow,'b1',[(10,3,81,2,52),(12,2,78,2.5,52),(12,4.5,76,.5,46),(14,3,78,2,50),(16,1,76,2,48),(20,1,81,3,50),(22,3,78,2,48),(28,1,78,3,46),(30,1,76,3,44)])
line(fl,'h1',[(17,1,71,3,66),(17,4,74,1,66),(18,1,73,1,64),(18,2,71,1,62),(18,3,66,2,60),(19,1,67,2,62),(19,3,64,1,56),(19,4,59,1,54),(20,1,61,1.5,58),(20,2.5,64,.5,56),(20,3,69,2,64)])
line(fl,'h2',[(21,1,71,1,66),(21,2,74,1,70),(21,3,79,1.5,78),(21,4.5,78,.5,70),(22,1,76,.5,68),(22,1.5,74,.5,64),(22,2,69,2.5,64),(23,1,71,1.5,62),(23,2.5,69,.5,56),(23,3,66,2,56),(24,1,62,2,52)])
line(fl,'s1',[(26,2,64,1,54),(26,3,67,.5,54),(26,3.5,66,.5,52),(26,4,71,2.5,60),(28,1,69,1,54),(28,2,66,2,54),(29,3,71,1,56),(29,4,69,1,54),(30,1,64,3,52)])
P=[[(1,0),(2,1),(2.5,2),(3,3),(4,4)],[(1,0),(1.5,1),(2.5,3),(3.5,4),(4,5)],[(1,0),(2,2),(3,4),(3.5,3)],[(1,0),(2.5,2),(3,3),(3.5,5),(4.5,4)]]
for i,ch in enumerate(CH):
    bar=i+1;v=V[ch]
    for k,(b,n) in enumerate(P[(i*3+i//8)%4]): harp.note(bar,b,v[n],min(3.0,5-b),velocity=(60 if k==0 else 46+(k*5)%11))
    if 8<=i<28:
        for n in (1,2) if i<16 else (0,1,2,3): strg.note(bar,1,v[n],4,velocity=44 if i<16 else 54)
expression.apply(s.project,{},blocks.seed(T),drift='time')
s.project['loop']={'start_bar':0}
for t in s.project['tracks']:
    for n in t['notes']:
        if n.get('timing_ms',0)<0 and n.get('on',99)<.6: n['timing_ms']=0
s.project['association']={'none':'the brief fixed the scene, the mood and the instruments'}
(s.save if hasattr(s,'save') else s.write)(HERE/'song.json')
