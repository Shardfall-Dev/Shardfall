from lay import Piece
def night():
    A='F | C/E | Dm | Bb | F/A | Gm | C | F'; B='Dm | Am | Bb | F | Gm | Dm | Eb | C'
    p=Piece('s2-town-night','Candles in the Window',80,(3,4),[('dusk',-2,'harp and a low recorder',A),('lamps',1,'clarinet answers',A),('alley',-3,'minor middle, strings under',B),('sill',2,'violin sings the tune softly',A),('watch',-4,'the watchman passes: bass flute',B),('sleep',-3,'the recorder closes the shutters',A)],tail=7)
    a='c5:3 a4:1 f:2 | g4:3 e:1 c:2 | d4:2 f:1 a:1 d5:2 | c5:1 bb4:1 f:4 | a4:3 bb:1 c5:2 | d5:2 bb4:1 g:1 d:2 | e4:2 g:2 bb:1 g:1 | f4:5 -:1'
    c='a4:3 c5:1 f:2 | e5:3 d:1 c:2 | f5:3 e:1 d:1 a4:1 | bb4:2 d5:2 f:2 | c5:3 a4:1 f:2 | bb4:2 g:2 d5:2 | c5:1 bb4:1 g:2 e:2 | f4:5 -:1'
    b='d5:3 e:1 f:2 | e5:2 c:1 a4:3 | bb4:2 d5:1 c:1 bb4:2 | a4:3 c5:3 | bb4:2 g:2 d5:2 | f5:2 d:2 a4:2 | g4:2 bb:2 eb5:2 | e4:2 g:1 bb:1 c5:2'
    p.tune('trec','dusk',a,v=60);p.tune('clar','lamps',c,v=62);p.tune('trec','lamps','-:6 | -:6 | a4:6 | d4:6 | f4:6 | g4:6 | e4:6 | a4:5 -:1',v=48,role='countermelody');p.tune('violin','alley',b,v=58);p.tune('violin','sill',c,v=62);p.tune('clar','sill','f4:6 | c4:6 | f4:4 a:2 | f4:6 | a4:6 | bb3:4 d4:2 | c4:6 | f4:5 -:1',v=50,role='countermelody');p.tune('bflute','watch',b,tr=-12,v=62);p.tune('trec','sleep',a,v=56)
    p.fig('harp','dusk lamps alley sill watch sleep',['0.23.4','0.3.42','013.5.'],lo=36,v=50,ring=2.2);p.pad('strings','lamps alley sill watch',3,53,71,42);p.bass('low','sill watch','0',36,46);p.fig('chime','dusk sleep',['....5.','......','...7..','......'],lo=48,v=40,ring=2);p.done()
def wildsday():
    A='D | C | G | D | Bm | C | G | A'; A2='D | C | G | D | Bm | C | Asus4 | D'; B='G | A | F#m | Bm | G | Em | C | A'
    p=Piece('s2-wilds-day','Heather and Lark',92,(4,4),[('heath',0,'flute over plucked strings',A),('ridge',2,'recorder joins',A2),('stream',-3,'harp runs, oboe tune',B),('sky',4,'violins open the view',A2),('rest',-3,'bass flute and larks','Bm | G | D | A | Bm | G | Em | A')])
    a='f#5:2 d:1 a4:1 d5:4 | e5:3 g:1 e:2 c:2 | b4:2 d5:1 g:3 f#:1 e:1 | f#5:3 e:1 d:2 a4:2 | b4:2 d5:1 f#:1 b5:4 | g5:2 e:1 c:1 e:4 | d5:2 b4:2 g:2 b:2 | c#5:3 b4:1 a:4'
    a2='f#5:2 d:1 a4:1 d5:2 f#:2 | g5:3 e:1 c:2 e:2 | d5:1 b4:1 d5:2 g:3 a:1 | a5:4 f#:2 d:2 | b5:3 a:1 f#:2 d:2 | e5:1 g:1 c6:2 b5:1 a:1 g:2 | e5:2 d:2 a4:2 e5:2 | d5:6 -:2'
    b='b4:3 c#5:1 d:2 g:2 | e5:4 c#:2 a4:2 | c#5:3 a4:1 f#:4 | b4:2 d5:2 f#:4 | g5:3 f#:1 d:2 b4:2 | g4:2 b:2 e5:3 d:1 | c5:4 e:2 g:2 | e5:2 c#:2 a4:4'
    c='-:2 b4:2 d5:4 | b4:3 a:1 g:4 | f#4:2 a:2 d5:4 | c#5:3 b4:1 a:4 | -:2 f#4:2 b:4 | d5:3 b4:1 g:4 | e4:2 g:2 b:4 | a4:4 c#5:4'
    p.tune('aflute','heath',a,v=66);p.tune('aflute','ridge',a2,v=66);p.tune('trec','ridge','-:8 | -:4 g4:4 | b4:4 g:4 | a4:6 -:2 | f#4:4 b:4 | g4:4 c5:4 | a4:4 e:4 | f#4:6 -:2',v=52,role='countermelody');p.tune('oboe','stream',b,v=62);p.tune('violin','sky',a2,v=66);p.tune('horn','sky','d4:4 a:4 | g4:4 e:4 | g4:6 b:2 | a4:4 f#:4 | f#4:4 d:4 | e4:4 g:4 | e4:4 a:4 | f#4:6 -:2',v=56,role='countermelody');p.tune('bflute','rest',c,v=62)
    p.tune('srec','rest','-:8 | -:5 d6:1 b5:1 d6:1 | -:8 | -:4 e6:1 c#:1 a5:2 | -:8 | -:5 g6:1 d:1 b5:1 | -:8 | -:4 a5:1 c#6:1 e:2',v=44,role='countermelody')
    p.fig('lute','heath ridge sky',['0.2.3.4.','0.23.43.','02.34.2.'],lo=43,v=52,ring=.9);p.fig('fharp','heath ridge sky rest',['0...1...','0..1..2.'],lo=38,v=54,ring=2);p.fig('harp','stream',['01234543','02345432'],lo=38,v=46,ring=1.5);p.pad('strings','ridge stream sky rest',3,55,74,43);p.bass('low','sky','0...0...',36,48);p.hit('drum','sky',{35:'x...o...',37:'..o...o.'},v=42);p.done()
def road():
    A='Am | G | Am | D | F | C | G | Am'; B='C | G | Dm | Am | C | G | F | E'
    p=Piece('s2-road',"A Day's Walk East",106,(4,4),[('gate',0,'plucked strings and drum set the pace','Am | G | Am | D | Am | G | F | G'),('milestone',1,'recorder tune',A),('hill',3,'fiddle takes it',A),('orchard',-1,'brighter tune',B),('ford',-4,'only harp and flute','F | C | Dm | Am | F | C | Bb | E'),('milestone2',3,'recorder and fiddle together',A),('home',1,'bright tune, last light',B)])
    a='a5:2 e:1 a:1 b:1 c6:1 b5:1 a:1 | g5:2 d:1 g:1 b:2 g:2 | e5:1 g:1 a:2 c6:2 a5:2 | f#5:3 e:1 d:4 | a5:1 c6:1 a5:1 f:1 c:2 f:2 | e5:1 g:1 c6:2 g5:2 e:2 | d5:1 g:1 b:1 d6:1 b5:2 g:2 | a5:6 -:2'
    b='g5:3 e:1 c:2 e:2 | d5:1 e:1 g:2 b:4 | a5:2 f:1 a:1 d6:2 a5:2 | c6:3 b5:1 a:4 | g5:1 e:1 g:2 c6:2 e:2 | d6:2 b5:1 g:1 d:4 | f5:2 a:2 c6:2 a5:2 | g#5:3 b:1 e:4'
    f='c5:3 a4:1 f:4 | e4:2 g:2 c5:4 | d5:3 c:1 a4:2 f:2 | e4:2 a:2 c5:4 | a4:2 c5:2 f:3 e:1 | g5:3 e:1 c:4 | d5:2 bb4:2 f:4 | e4:2 g#:2 b:4'
    p.tune('srec','milestone',a,v=66);p.tune('violin','hill',a,tr=-12,v=68);p.tune('srec','orchard',b,v=64);p.tune('aflute','ford',f,v=62);p.tune('srec','milestone2',a,v=66);p.tune('violin','milestone2','e4:4 a:4 | d4:4 g:4 | c5:4 a4:4 | a4:4 f#:4 | f4:4 a:4 | g4:4 e:4 | g4:4 d5:4 | c5:6 -:2',v=56,role='countermelody');p.tune('violin','home',b,tr=-12,v=66)
    p.tune('bsn','gate','a2:4 e3:4 | g2:4 d3:4 | a2:4 c3:4 | d3:4 a2:4 | a2:4 e3:4 | g2:4 b:4 | f2:4 c3:4 | g2:4 b:4',v=56,role='countermelody')
    p.fig('lute','gate milestone hill orchard milestone2 home',['0.23.423','0.32.434','02.3.243'],lo=45,v=58,ring=.6);p.fig('fharp','ford hill home milestone2',['0.2.3.4.','0..23.5.'],lo=41,v=50);p.pad('strings','hill orchard ford milestone2 home',3,55,74,42);p.bass('pizz','milestone hill orchard milestone2 home','0...1...',36,56,ring=.6)
    p.hit('drum','gate milestone hill orchard milestone2 home',{35:['x...x.o.','x..o....'],37:['..o..o.o','..o.o..o']},v=50);p.done()
def sea():
    A='Em | D | Em | Bm | C | G | D | Em'; B='G | D | Em | C | G | D | C | D'
    p=Piece('s2-sea','Salt on the Rail',92,(6,8),[('harbour',-1,'harp rocks like a moored boat','Em | Em | C | D | Em | Em | C | D'),('out',1,'low flute sets out',A),('swell',4,'strings and horn, open water',B),('gulls',-2,'high recorder over long strings','Am | Em | C | G | Am | Em | F | D'),('out2',3,'fiddle takes the tune',A),('swell2',6,'the open water again, full',B),('lee',-3,'sails down, back to the mooring',A)],tail=6)
    a='b4:3 e5:2 f#:1 | g5:1 f#:1 e:1 f#:2 d:1 | e5:3 g:2 e:1 | f#5:1 e:1 d:1 b4:3 | c5:2 e:1 g:2 e:1 | d5:2 b4:1 g:3 | a4:1 b:1 d5:1 f#:2 e:1 | e5:5 -:1'
    b='d5:3 g:2 a:1 | f#5:3 d:3 | g5:2 b:1 b:2 g:1 | e5:3 c:2 e:1 | d5:2 g:1 b:2 g:1 | a5:3 f#:2 d:1 | e5:2 g:1 c6:2 g5:1 | a5:5 -:1'
    c='e5:3 c:2 a4:1 | b4:3 g:3 | c5:2 e:1 g:3 | d5:3 b4:3 | e5:2 a:1 c6:2 a5:1 | g5:3 e:3 | f5:2 c:1 a4:2 c5:1 | d5:3 f#:3'
    p.tune('aflute','out',a,v=66);p.tune('violin','swell',b,v=68);p.tune('horn','swell','b3:6 | a3:6 | b3:6 | g3:6 | d4:6 | d4:6 | e4:6 | f#4:6',v=58,role='countermelody');p.tune('arec','gulls',c,v=58);p.tune('violin','out2',a,v=66);p.tune('horn','swell2',b,tr=-12,v=70);p.tune('violin','swell2',b,v=68);p.tune('aflute','lee',a,v=58)
    p.fig('harp','harbour out out2 lee',['012345','0.2354'],lo=36,v=52,ring=1.5);p.fig('harp','swell swell2',['023564','012354'],lo=36,v=56,ring=1.5);p.fig('harp','gulls',['0..3..'],lo=36,v=48,ring=3);p.pad('strings','swell gulls out2 swell2 lee',3,55,74,45);p.bass('low','swell gulls swell2 out2','0',36,54);p.hit('drum','swell swell2',{35:['x.....','x....o'],37:'...o..'},v=46);p.hit('kit','swell2',{49:'o.....'},v=30,bars=lambda i,n:i==0);p.done()
def court():
    A='G | D/F# | Em | Bm | C | G/B | Am | D'; A2='G | D/F# | Em | Bm | C | G/B | D | G'; B='Em | B | Em | D | G | C | A | D'
    p=Piece('s2-court','The Long Carpet',96,(3,4),[('doors',0,'oboe opens over plucked strings',A),('bow',1,'and closes the sentence',A2),('gallery',2,'violins, a shade darker',B),('petition',-3,'bassoon speaks, flute replies',B),('banner',4,'strings in full',A),('dance',4,'the sentence closed in full',A2),('leave',-1,'the oboe again, more softly',A2)])
    a='d5:3 b4:1 g:2 | a4:2 d5:2 f#:2 | e5:3 f#:1 g:2 | f#5:2 d:2 b4:2 | c5:3 d:1 e:2 | d5:2 b4:2 g:2 | a4:1 b:1 c5:2 e:2 | d5:4 -:2'
    a2='g5:3 d:1 b4:2 | a4:2 f#5:2 d:2 | e5:1 f#:1 g:2 b:2 | f#5:3 e:1 d:2 | e5:2 c:2 g4:2 | b4:2 d5:2 g:2 | f#5:1 e:1 d:1 c:1 a4:1 f#:1 | g4:5 -:1'
    b='g5:3 f#:1 e:2 | d#5:2 f#:2 b:2 | b5:2 g:2 e:2 | a5:3 g:1 f#:2 | g5:2 d:2 b4:2 | c5:2 e:2 g:2 | e5:1 c#:1 a4:2 c#5:2 | d5:4 -:2'
    p.tune('oboe','doors',a,v=62);p.tune('oboe','bow',a2,v=62);p.tune('violin','gallery',b,v=64);p.tune('bsn','petition',b,tr=-24,v=64);p.tune('aflute','petition','-:4 b4:2 | f#4:4 -:2 | -:4 e5:2 | d5:3 a4:3 | -:4 g4:2 | g4:4 -:2 | -:2 e4:4 | f#4:4 -:2',v=52,role='countermelody');p.tune('violin','banner',a,v=66);p.tune('violin','dance',a2,v=66);p.tune('horn','banner','b3:4 d4:2 | a3:6 | b3:4 e4:2 | d4:6 | e4:4 g:2 | d4:6 | c4:4 e:2 | d4:4 -:2',v=54,role='countermelody');p.tune('horn','dance','d4:6 | d4:4 a3:2 | b3:6 | d4:6 | c4:4 e:2 | d4:6 | d4:4 c:2 | b3:5 -:1',v=54,role='countermelody');p.tune('oboe','leave',a2,v=54)
    p.fig('pizz','doors bow gallery petition banner dance',['0.3.4.','0.4.3.'],lo=43,v=54,ring=.5);p.fig('harp','doors bow leave banner dance',['0.2345','02.4.3','0.3.52'],lo=38,v=48);p.pad('strings','gallery banner dance leave petition',3,55,74,43);p.bass('low','banner dance gallery','0',36,50);p.hit('timp','banner dance',{43:'x.....',50:'....o.'},v=40,bars=lambda i,n:i%4 in(0,3));p.done()
if __name__=='__main__':
    for f in (night,wildsday,road,sea,court): f()
