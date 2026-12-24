import sys
s=open(sys.argv[1]).read()
def rep(a,b):
  global s; assert s.count(a)==1,a; s=s.replace(a,b)
rep('function tdPut(id, x, y, o) {', '''window.__TDLOG=[];window.__TDSRC='?';
function __inAZ(x,y){const A=window.__AUTHOR;if(!A)return null;for(const z of A.zones)if(x>=z[1]&&x<=z[3]&&y>=z[2]&&y<=z[4])return z[0];return null;}
function tdPut(id, x, y, o) { const src=window.__TDSRC; const az=__inAZ(x,y); if(az&&!/^authored/.test(src)&&!(o&&o.inside)){__TDLOG.push({src,id,x,y,ok:false,why:'authored-zone:'+az});return null;}
  const __w=Object.assign({},TD.why); const __r=tdPut0(id,x,y,o);
  __TDLOG.push({src,id,x,y,ok:!!__r,why:__r?null:(tdHas(id)?(Object.keys(TD.why).find(k=>(TD.why[k]||0)!==(__w[k]||0))||'?'):'noart')}); return __r; }
function tdPut0(id, x, y, o) {''')
rep('for (const z of zones) for (const [id, x, y, o] of (TD_SETS[z.id] || [])) tdPut(', "__TDSRC='sets'; for (const z of zones) for (const [id, x, y, o] of (TD_SETS[z.id] || [])) tdPut(")
rep('yield; tdInside(z); yield; tdWalls(z, dens); yield; yield* tdStreets(z, dens); yield; yield* tdParks(z, dens); yield; tdPlazas(z, dens);', "__TDSRC='inside:'+z.id;tdInside(z); __TDSRC='walls:'+z.id;tdWalls(z, dens); __TDSRC='streets:'+z.id;yield* tdStreets(z, dens); __TDSRC='parks:'+z.id;yield* tdParks(z, dens); __TDSRC='plazas:'+z.id;tdPlazas(z, dens);")
rep('for (const [id, dx, dy] of TD_PLAZA[', "__TDSRC='plaza@'+x+','+y+'#'+((h >>> 10) % TD_PLAZA.length)+':'+z.id; for (const [id, dx, dy] of TD_PLAZA[")
rep('for (const [id, dx, dy] of TD_PARKS[', "__TDSRC='park@'+x+','+y+'#'+((h >>> 10) % TD_PARKS.length)+':'+z.id; for (const [id, dx, dy] of TD_PARKS[")
rep('for (const [x, y] of [[396, 1040], [404, 1040], [424, 1056], [432, 1056], [440, 1052]])', 'if (!window.__AUTHOR) for (const [x, y] of [[396, 1040], [404, 1040], [424, 1056], [432, 1056], [440, 1052]])')
rep("lm('well', 426.5, 1044.5", "if (!window.__AUTHOR) lm('well', 426.5, 1044.5")
# NB the benches on that line follow the well in the same statement list; guard them too
import re
i=s.index("if (!window.__AUTHOR) lm('well', 426.5, 1044.5"); j=s.index('\n',i); line=s[i:j]
s=s[:i]+line.replace("lm('bench'","(!window.__AUTHOR) && lm('bench'")+s[j:]
rep('  const zones = [];\n  const ids = new Set(', "  if (window.__AUTHOR) for (const sl of window.__AUTHOR.slots) { __TDSRC='authored:'+sl[0]; tdPut(sl[1], sl[2], sl[3], Object.assign({ town: 'abeerdoom', road: 1 }, sl[4] || {})); }\n  const zones = [];\n  const ids = new Set(")
rep('function* townDecor() {', 'function* townDecor() { window.__DBG = () => ({ PIECES, ECOL, TD, KBUILD, ANN, SHRINES, STATIONS, LIGHTS, W, tAt, tdFree, tdPut, colBlocked });')
open(sys.argv[2],'w').write(s)
