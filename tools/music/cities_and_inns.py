from lay import Piece
def abeerdoom():
    A='D | A/C# | Bm | G | D/F# | G | A | D'; A2='D | A/C# | Bm | G | D/F# | Em | A | D'
    p=Piece('s2-city-abeerdoom','Banners over the Bay',86,(4,4),[('gate',0,'horn states the tune over harp',A),('square',3,'violins take it with a walking bass and soft timpani',A2),
     ('gardens',-4,'oboe and flute in a quieter key, no drum','Bm | F#m | G | D | Em | Bm | G | Asus4 A'),('harbour',2,'the brass answers, the sea air comes in','G | D/F# | C | G | Em | D | C | A'),('crown',7,'the tune at full height, then home',A2)])
    a='a3:2 d4:3 e:1 f#:2 | e4:3 c#:1 a3:2 e4:2 | f#4:3 g:1 a:2 b:2 | b4:1 a:1 g:2 d:4 | a3:2 d4:3 f#:1 a:2 | b4:3 a:1 g:2 b:2 | a4:2 e:2 g:2 f#:1 e:1 | d4:6 -:2'
    b='a4:2 d5:3 e:1 f#:2 | e5:3 c#:1 a4:2 e5:2 | d5:3 f#:1 e:2 d:2 | d5:1 c#:1 b4:2 g:3 a:1 | a4:2 d5:3 f#:1 a:2 | g5:3 f#:1 e:2 b4:2 | c#5:2 e:2 g:2 f#:1 e:1 | d5:6 -:2'
    p.tune('horn','gate',a,v=66); p.tune('violin','square',b,v=66)
    p.tune('horn','square','- :8'.replace(' ','')+' | c#4:4 e:4 | d4:6 f#:2 | g4:4 d:4 | f#4:6 a:2 | g4:4 e:4 | e4:4 c#:4 | d4:6 -:2',v=54,role='countermelody')
    p.tune('oboe','gardens','f#5:3 e:1 d:2 b4:2 | c#5:4 a4:2 c#5:2 | b4:2 d5:2 g:3 f#:1 | f#5:2 e:1 d:1 a4:4 | g4:2 b:2 e5:3 g:1 | f#5:3 e:1 d:4 | b4:2 d5:2 e:2 d:2 | d5:4 c#:3 -:1',v=64)
    p.tune('aflute','gardens','-:8 | -:4 f#4:4 | g4:4 b:4 | a4:4 f#:4 | b4:4 g:4 | f#4:4 b:4 | d4:4 g:4 | e4:6 -:2',v=52,role='countermelody')
    p.tune('horn','harbour','d4:1 g:1 b:2 d5:4 | a4:3 b:1 a:2 f#:2 | e4:1 g:1 c5:2 b4:2 g:2 | d4:6 -:2 | e4:1 g:1 b:2 e5:4 | d5:3 c#:1 a4:4 | g4:2 e:2 g:2 c5:2 | c#5:2 b4:1 a:1 e:4',v=70)
    p.tune('trum','harbour','-:8 | -:4 d5:1 e:1 f#:2 | g5:6 e:2 | d5:4 b4:4 | -:8 | -:4 a4:1 d5:1 f#:2 | e5:4 g:4 | e5:6 -:2',v=58,role='countermelody')
    p.tune('violin','crown',b,v=70); p.tune('trum','crown','-:4 a4:2 d5:2 | c#5:6 e:2 | d5:4 b4:4 | d5:6 -:2 | -:4 a4:2 d5:2 | b4:4 g:4 | a4:4 c#5:4 | d5:6 -:2',v=60,role='countermelody')
    p.tune('horn','crown','d4:4 a:4 | a4:4 e:4 | f#4:6 b:2 | b4:4 g:4 | f#4:4 a:4 | g4:4 b:4 | e4:4 a:4 | f#4:6 -:2',v=56,role='countermelody')
    p.fig('harp','gate square harbour crown',['0.1234.3','0.2345.4','012.3.54'],lo=38,v=54); p.fig('harp','gardens',['01234543','0.234.32'],lo=38,v=48)
    p.pad('strings','gate gardens',3,55,74,44); p.pad('strings','square harbour crown',4,50,76,48); p.bass('low','square harbour crown',['0...0.1.','0.......'],36,56)
    p.hit('timp','square crown',{50:['x.......','......o.'],45:['....o...','x...o.x.']},v=52,bars=lambda i,n:i%4==3 or i==0); p.hit('timp','harbour',{43:'x...o...'},v=48,bars=lambda i,n:i in(0,3)); p.done()
def inn():
    A='G | C | G | D | G | C | D | G'; B='Em | Bm | C | G | Am | Em | C | D'
    p=Piece('s2-inn','The Third Tankard',112,(6,8),[('hearth',0,'lute-like strings alone set the jig, recorder joins',A),('table',2,'tune again with drum and claps',A),('song',-1,'the tune turns minor, low recorder',B),('dance',4,'fiddle takes over',A),('story',-4,'the room quiets for a story','C | G | Am | Em | F | C | Am | D'),('song2',1,'minor tune with fiddle',B),('dance2',6,'everybody plays',A),('last',2,'last round','G | F | C | G | Em | C | D | G')])
    a='d5:1 g:1 b:1 a:2 g:1 | e5:1 g:1 e:1 c:2 e:1 | d5:1 g:1 b:1 d6:2 b5:1 | a5:3 f#:2 d:1 | g5:1 a:1 b:1 d6:2 b5:1 | g5:1 e:1 c:1 e:2 g:1 | a5:1 f#:1 d:1 e:1 f#:1 a:1 | g5:3 g:2 -:1'
    a2='b5:2 a:1 g:1 a:1 b:1 | c6:2 g5:1 e:2 g:1 | b5:1 a:1 g:1 d:1 g:1 b:1 | a5:2 f#:1 d:3 | b5:2 d6:1 b5:1 a:1 g:1 | e5:1 g:1 c6:1 b5:1 a:1 g:1 | f#5:1 a:1 d6:1 c6:1 a5:1 f#:1 | g5:3 g:2 -:1'
    b='e5:2 g:1 b:2 g:1 | f#5:2 d:1 b4:3 | e5:1 g:1 c6:1 b5:1 g:1 e:1 | d5:3 g:3 | c6:2 a5:1 e:2 a:1 | b5:2 g:1 e:3 | g5:1 e:1 c:1 e:1 g:1 c6:1 | a5:1 b:1 a:1 f#:1 e:1 d:1'
    s='g4:2 e5:1 d:2 c:1 | b4:3 d5:3 | c5:2 a4:1 e5:2 c:1 | b4:3 g:3 | a4:2 c5:1 f:2 a:1 | g5:3 e:3 | c5:2 b4:1 a:2 c5:1 | a4:3 d5:3'
    l='d5:1 g:1 b:1 d6:2 b5:1 | c6:2 a5:1 f:2 a:1 | g5:1 e:1 g:1 c6:2 g5:1 | b5:3 d:3 | e5:1 g:1 b:1 g:2 e:1 | g5:1 a:1 g:1 e:2 c:1 | d5:1 e:1 f#:1 a:1 g:1 f#:1 | g5:3 g:2 -:1'
    p.tune('srec','hearth',a); p.tune('srec','table',a2); p.tune('trec','song',b,tr=-12+12 if 0 else 0,v=66) if 0 else p.tune('arec','song',b,v=66); p.tune('violin','dance',a2,v=68); p.tune('aflute','story',s,v=62); p.tune('violin','song2',b,v=66); p.tune('srec','dance2',a,v=70); p.tune('violin','dance2',a2,tr=-12,v=62,role='countermelody'); p.tune('srec','last',l,v=68)
    p.fig('lute','hearth table song dance song2 dance2 last',['0.3423','043.24','0.3243'],lo=43,v=56,ring=.6); p.fig('lute','story',['02345.'],lo=43,v=46,ring=2)
    p.fig('fharp','table dance song2 dance2 last story',['0..1..','0..2..'],lo=36,v=58,ring=1.4); p.pad('strings','story song',3,55,72,42)
    p.hit('drum','table dance dance2 last',{35:['x....o','x..o..'],37:['...x.o','..ox.o']},v=52); p.hit('drum','song2',{35:'x.....',37:'...o..'},v=50); p.hit('drum','dance2',{39:'...x..'},v=44); p.hit('kit','dance dance2',{54:'..x..x'},v=42); p.done()
def dungeon():
    p=Piece('s2-dungeon','Where the Lamp Stops',58,(4,4),[('stairs',-2,'low strings and a far bell','Cm | Cm | Ab | Cm | Fm | Cm | Db | Gsus4'),('hall',0,'low flute feels its way','Cm | Gm | Ab | Fm | Cm | Db | Fm | G'),('depth',3,'the lowest place, horns under tremolo','Ab | Fm | Db | Cm | Ab | Bbm | Db | G'),('echo',-4,'the tune comes back in pieces','Cm | Gm | Ab | Cm | Fm | Cm | Db | Cm')],tail=7)
    p.tune('bflute','stairs','-:8 | -:4 g4:2 ab:2 | g4:3 eb:1 c:4 | -:8 | -:2 f4:2 ab:2 g:1 f:1 | eb4:3 d:1 c:4 | db4:2 f:2 ab:3 g:1 | g4:5 -:3',v=60)
    p.tune('bflute','hall','c4:2 eb:2 g:3 f:1 | d4:4 bb3:2 d4:2 | c4:2 eb:2 ab:3 g:1 | f4:3 eb:1 c:4 | c5:3 bb4:1 g:2 eb:2 | f4:2 ab:2 db5:3 c:1 | ab4:2 f:2 c5:2 ab4:2 | b4:3 g:1 d:4',v=64)
    p.tune('horn','depth','-:4 c4:2 eb:2 | f4:6 c:2 | db4:3 eb:1 f:4 | eb4:6 -:2 | -:4 eb4:2 ab:2 | bb4:3 ab:1 f:4 | ab4:3 g:1 f:4 | g4:5 -:3',v=60)
    p.tune('trec','depth','-:8 | -:4 ab4:3 g:1 | f4:4 -:4 | -:4 g4:3 eb:1 | c5:4 -:4 | -:4 db5:3 c:1 | ab4:6 -:2 | b4:4 -:4',v=48,role='countermelody')
    p.tune('bflute','echo','-:8 | -:2 bb4:3 a:1 g:2 | eb4:2 c:4 -:2 | -:8 | f4:2 ab:2 c5:3 ab4:1 | g4:6 -:2 | f4:3 eb:1 db:4 | c4:6 -:2',v=58)
    p.tune('bow','echo','g5:6 -:2 | -:8 | ab5:4 -:4 | -:4 g5:4 | -:8 | eb6:5 -:3 | -:8 | g5:6 -:2',v=48,role='countermelody')
    p.pad('strings','hall echo',3,50,70,42); p.pad('trem','depth',3,55,74,46); p.bass('low','stairs hall depth echo','0',36,52)
    p.fig('harp','stairs echo',['0...2.3.','0..1..5.','0....4..'],lo=36,v=50,ring=3); p.fig('harp','hall',['0.2.3.4.','0..2.5..'],lo=36,v=50,ring=3); p.fig('harp','depth',['0.......'],lo=31,v=56,ring=4)
    p.tune('bells','stairs','c4:8 | -:8 | -:8 | -:4 g4:4 | -:8 | -:8 | c#4:8 | -:8'.replace('c#4','f4'),v=40,role='texture'); p.hit('timp','depth',{43:'o.......',36+8:'......,.'},v=48,bars=lambda i,n:i%2==0); p.done()
def fight1():
    A='Dm | Dm | Bb | C | Dm | F | Gm | A'; B='Gm | Dm | Bb | F | Gm | Dm | Eb | A'
    p=Piece('s2-fight-1','Hold the Ford',138,(4,4),[('charge',0,'low strings drive, drums enter',"Dm | Dm | C | Dm | Dm | Dm | Bb | A"),('blade',4,'horns carry the tune',A),('press',6,'violins above it',A),('wheel',2,'second tune, more air',B),('close',-4,'the ring closes: low and quiet','Dm | C | Bb | A | Dm | C | Gm | A'),('wheel2',5,'second tune in full',B),('blade2',9,'the first tune with everything',A),('turn',5,'drums and low brass lead back','Dm | C | Bb | A | Dm | C | Bb | A')])
    a='d4:3 e:1 f:2 a:2 | g4:1 f:1 e:1 f:1 d:4 | f4:3 g:1 bb:2 d5:2 | c5:3 bb4:1 g:4 | a4:3 g:1 f:2 d:2 | c5:3 a4:1 f:2 a:2 | bb4:2 a:1 g:1 d5:3 bb4:1 | a4:3 g:1 e:2 c#:2'
    v1='a5:2 -:1 d:1 f:2 e:1 d:1 | a5:2 g:1 f:1 e:1 f:1 d:2 | bb5:2 -:1 f:1 d:2 f:2 | g5:2 e:1 g:1 c6:4 | a5:2 f:1 a:1 d6:2 a5:2 | c6:2 a5:1 c6:1 a5:2 f:2 | g5:1 a:1 bb:1 a:1 g:2 d:2 | e5:2 c#:1 e:1 a:4'
    b='bb4:4 d5:2 g:2 | f5:3 e:1 d:4 | d5:3 c:1 bb4:2 d5:2 | c5:4 a4:4 | bb4:2 d5:2 g:3 a:1 | a5:3 f:1 d:4 | eb5:3 d:1 bb4:2 g:2 | a4:4 c#5:4'
    p.tune('horn','blade',a,v=78); p.tune('horn','press',a,v=72); p.tune('violin','press',v1,v=72,role='countermelody'); p.tune('violin','wheel',b,v=76); p.tune('horn','wheel','-:8 | a3:4 d4:4 | f4:6 d:2 | f4:4 c:4 | d4:4 bb3:4 | f4:4 a:4 | g4:6 eb:2 | e4:4 a3:4',v=60,role='countermelody')
    p.tune('bclar','close','d3:3 e:1 f:2 e:1 d:1 | c3:4 e:2 g:2 | f3:3 d:1 bb2:4 | c#3:4 e:4 | f3:3 g:1 a:2 f:2 | e3:3 g:1 c4:4 | bb3:3 a:1 g:2 d:2 | e3:2 a:2 c#4:4',v=70); p.tune('violin','wheel2',b,v=78); p.tune('trum','wheel2','-:4 d5:4 | a4:4 f:4 | bb4:4 f:4 | a4:4 c5:4 | d5:4 bb4:4 | a4:4 d5:4 | bb4:4 g:4 | c#5:4 a4:4',v=66,role='countermelody')
    p.tune('horn','blade2',a,v=78); p.tune('trum','blade2',a,v=62,role='countermelody'); p.tune('violin','blade2',v1,v=74,role='countermelody')
    S=['00.00.02','00.00.12','00.02.00']; p.fig('spic','charge blade press wheel2 blade2 turn',S,lo=38,v=62,ring=.4); p.fig('spic','wheel close',['0.0.0.0.','0.0.2.1.'],lo=38,v=56,ring=.4); p.bass('low','blade press wheel wheel2 blade2',['0...0...'],36,60)
    p.pad('strings','wheel wheel2 blade2',3,57,76,52); p.pad('trem','close',3,57,74,44); p.fig('stab','charge blade2 turn',['0.......','0.....0.'],lo=38,v=64,ring=.8); p.fig('stab','charge blade2 turn',['3.......','3.....3.'],lo=50,v=58,ring=.8)
    D={35:['X..o.xo.','X.xo..x.'],37:['..o.x.oo','.o..x..o']}; p.hit('drum','charge blade press blade2 wheel2 turn',D,v=62); p.hit('drum','wheel',{35:'X...x...',37:'..o...o.'},v=58); p.hit('drum','close',{35:'x.......',37:'......o.'},v=50)
    p.hit('timp','charge blade press wheel2 blade2 turn',{38:['X.....x.','X..x....'],45:['....x...','......xx']},v=60); p.hit('kit','press wheel2 blade2 turn',{36:'X.......'},v=58,bars=lambda i,n:i%2==0); p.done()
if __name__=='__main__':
    for f in (abeerdoom,inn,dungeon,fight1): f()
