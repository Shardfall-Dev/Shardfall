/* ================= MOVING WATER: surf, wet sand, shallows and wind lines over every sea, lake and river =================
   Drawn right after the ground, before anything stands on it. The look is stepped like the rest of the pixel art: seven pictures a second,
   whole pixels, two-by-two dither. The wave maths and the palette are adapted from "Pixel water and 2.5D layers" by Cayden Tan (MIT, notice in
   docs/art/WATER_V1.md). One small WebGL picture is made per step and copied over the ground, so walking costs one copy a frame.
   Two small maps steer it, both cut from the tiles round the view: F, how far each spot is from the shore (smoothed, so the beach curves
   instead of following the tiles), how sandy the nearest bank is and how open the water is; K, the kind of tile.
   The maps for the next stretch of coast are made ahead of time in slices of about 2 ms a frame, and swapped in when ready.
   Lighter version (four pictures a second, a quarter of the pixels, no wind lines): Options > Reduced effects, or when frames run long.
   Without WebGL, or with ?water=old, the painted still shore stays as it was. */
const WTR = { on: false, N: 112, Q: 3, M: 48, mv: -1, cls: null, job: null, step: -1, draws: 0, fields: 0, slice: 0, light: false };
const WTR_FS = `precision highp float; uniform sampler2D F; uniform sampler2D K; uniform vec2 O, R, C; uniform float S, N, t7, L;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float bay(vec2 p){ vec2 m=mod(p,2.); return m.y<.5?(m.x<.5?0.:.5):(m.x<.5?.75:.25); }
void main(){
  vec2 cell=floor(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)); vec2 wpx=O+(cell+.5)*S;            // world pixels
  vec2 w=vec2(wpx.x/32.+wpx.y/16.,wpx.y/16.-wpx.x/32.)*.5; vec2 uv=(w-C)/N;
  vec4 k=texture2D(K,uv); float cls=floor(k.r*255./50.+.5); if(cls<.5||cls>3.5){ gl_FragColor=vec4(0.); return; }
  vec4 f=texture2D(F,uv); float d=(f.r*255.-128.)/14.; float sand=f.g, open=f.b;
  vec2 px=floor(wpx/S)*S/1.5; float b=bay(floor(wpx/S));
  float sdf=(d-.22)*42./1.5;                                                                        // 0 at the painted bank
  vec2 ct=normalize(vec2(w.x-w.y,.0)+vec2(1e-4)); float u=(w.x-w.y)*22./1.5*.9+(w.x+w.y)*5./1.5;
  float amp=mix(.18,1.,open)*mix(.35,1.,sand);
  float wig=sin(u*.048+t7*.85)*2.1+sin(u*.125-t7*.55)*1.05; wig*=mix(.5,1.,open);
  float ph=fract(t7*.21+sin(u*.018)*.07), surge;
  if(ph<.38){ float s=ph/.38; surge=1.-(1.-s)*(1.-s);} else if(ph<.5) surge=1.-(ph-.38)*.4; else { float s=(ph-.5)/.5; surge=.95*(1.-s*s*(3.-2.*s)); }
  float edge=3.-surge*11.*amp+wig*.8*amp, wet=-8.5*amp+wig*.5;
  float p2=fract(t7*.21+.48+sin(u*.024)*.06), c2=34.-p2*33.+wig*1.15, p3=fract(t7*.21+.14+sin(u*.02)*.05), c3=68.-p3*44.+wig*1.3;
  float lace=(sin((px.x+floor(t7*2.5))*.42+px.y*.28)+cos(px.x*.26-(px.y+floor(t7*2.))*.48))*.5;
  vec3 hi=vec3(.878,.941,.925), mid=vec3(.737,.871,.839), aq=vec3(.50,.73,.70), ca=vec3(.47,.70,.74), sp=vec3(.79,.91,.90);
  vec4 o=vec4(0.); float e=sdf-edge;
  if(cls>2.5){                                                                                       // sand: the swash climbs it and leaves it wet
    if(sand<.3){ gl_FragColor=vec4(0.); return; }
    if(e>=0.){ if(e<1.85) o=vec4(hi,1.); else if(e<3.6&&lace>-.1+b*.5) o=vec4(mid,.95); else o=vec4(mix(vec3(.115,.285,.385),vec3(.27,.53,.56),.66),1.); }
    else if(sdf>=wet){ float q=(edge-sdf)/max(1.,edge-wet); if(q<.55+b*.22) o=vec4(.36,.27,.16,.34); else if(q<.85+b*.18) o=vec4(.36,.27,.16,.18); }
  } else {
    float d2=abs(sdf-c2); float dep=sdf+(b-.4)*7.+wig*2.; vec3 shal=vec3(.27,.53,.56); float sh=mix(.45,1.,sand)*mix(.5,1.,open);
    vec3 dp=vec3(.115,.285,.385); vec4 bg=sand>.3?(dep<17.?vec4(mix(dp,shal,sh*(dep<7.?.66:.44)),1.):vec4(shal,sh*(dep<30.?.24:dep<46.?.1:0.))):vec4(0.);
    if(e<0.) o=sand>.3?vec4(sdf>wet+b*2.?vec3(.56,.48,.335):vec3(.695,.61,.43),1.):vec4(0.);
    else if(e<1.9*mix(.75,1.,open)&&(sand>.3||lace>mix(.25,-.45,open))) o=vec4(mix(mid,hi,max(open,sand)),mix(mix(.5,.85,open),1.,sand));
    else if((open>.35||sand>.3)&&e<5.5*mix(.6,1.,open)&&lace>.15+(e-1.9)*.12) o=vec4(lace>.48?hi:mid,.95);
    else if(open*mix(.45,1.,sand)>.4&&p2>.12&&p2<.96&&d2<2.1&&((d2<1.15&&lace>-.35)||lace>.08)) o=vec4(d2<1.15&&lace>-.35?hi:mid,.92*smoothstep(.35,.7,open));
    else if(open*mix(.45,1.,sand)>.4&&p2>.25&&sdf>c2&&sdf-c2<5.5&&lace>.45) o=vec4(mid,.9);
    else if(open*mix(.45,1.,sand)>.4&&abs(sdf-c3)<1.15&&lace>.28) o=vec4(lace>.52?sp:ca,.75);
    else if(sdf>3.&&L<.5){
      vec2 q=floor(wpx/S)*S; float sl=q.x*.018+sin(q.y*.021+t7*.12)*1.7, v=q.y+sin(q.x*.03+sin(q.y*.05)*2.)*5.+sin(q.x*.011-t7*.25)*7.;
      float gust=sin(q.x*.0061+q.y*.0093-t7*.16)+sin(q.x*-.0083+q.y*.0052+t7*.11);                  // wind patches: busier and calmer water
      float row=floor((v-t7*5.)/11.), fr=fract((v-t7*5.)/11.), rr=hash(vec2(row,7.)), len=sin(q.x*(.034+.03*rr)+rr*40.+t7*(.3+.5*rr))+.6*sin(q.x*.091+rr*90.);
      float th=1.18-gust*.24;
      if(fr<.1&&len>th) o=vec4(len>th+.28&&hash(q)>.4?sp:ca,len>th+.28?.72:.5);
      else if(fr>=.1&&fr<.2&&len>th+.12) o=vec4(.04,.15,.25,.3);
    }
    gl_FragColor=vec4(mix(bg.rgb*bg.a,o.rgb,o.a),o.a+bg.a*(1.-o.a)); return;
  }
  gl_FragColor=vec4(o.rgb*o.a,o.a);
}`;
function wtrGL() {   // the program and its two maps; false when this device cannot
  const c = document.createElement('canvas'), g = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!g) return false;
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; };
  const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); g.attachShader(p, sh(g.FRAGMENT_SHADER, WTR_FS)); g.linkProgram(p); g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); g.useProgram(p); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const tx = (u, f) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); };
  tx(0, g.LINEAR); tx(1, g.NEAREST); WTR.c = c; WTR.g = g; WTR.u = {}; for (const n of ['F', 'K', 'O', 'R', 'C', 'S', 'N', 't7', 'L']) WTR.u[n] = g.getUniformLocation(p, n); g.uniform1i(WTR.u.F, 0); g.uniform1i(WTR.u.K, 1);
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); WTR.g = null; wtrSwitch(false); }); c.addEventListener('webglcontextrestored', () => wtrInit());
  return true;
}
/* squared distance transform, one row (Felzenszwalb) */
function wtrEdt(f, n, st, off, d, v, z) { let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9; const F = i => f[off + i * st]; for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (F(q) + q * q - F(r) - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = q - v[k]; d[q] = r * r + F(v[k]); } for (let q = 0; q < n; q++) f[off + q * st] = d[q]; }
/* the maps round (cx, cy), as a generator: it yields every few rows so that wtrWork can spread it over frames */
function* wtrField(cx, cy) {
  const N = WTR.N, Q = WTR.Q, n = N * Q, X0 = Math.floor(cx - N / 2), Y0 = Math.floor(cy - N / 2), mv = MAPV;
  const k = new Uint8Array(N * N * 4), cl = new Uint8Array(N * N);   // 0 other land, 1 water, 2 shallow, 3 sand, 4 pier
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const t = tAt(X0 + x, Y0 + y), c = levelAt(X0 + x, Y0 + y) ? 0 : t === T.WA ? 1 : t === T.SH ? 2 : t === T.BR || t === T.SBR ? 4 : t === T.SA || t === T.SB || t === T.SC ? 3 : 0; cl[y * N + x] = c; k[(y * N + x) * 4] = c * 50; if (x === N - 1 && y % 16 === 15) yield; }
  const old = WTR.cls; if (old && WTR.x0 === X0 && WTR.y0 === Y0 && old.every((c, i) => c === cl[i])) { WTR.mv = mv; return; }   // a tile changed, but no shore did
  const wet = c => c === 1 || c === 2 || c === 4, A = new Float32Array(n * n), B = new Float32Array(n * n), INF = 1e6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = wet(cl[(y / Q | 0) * N + (x / Q | 0)]); A[y * n + x] = w ? INF : 0; B[y * n + x] = w ? 0 : INF; if (x === n - 1 && y % 48 === 47) yield; }
  const d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (const f of [A, B]) { for (let x = 0; x < n; x++) { wtrEdt(f, n, n, x, d, v, z); if (x % 24 === 23) yield; } for (let y = 0; y < n; y++) { wtrEdt(f, n, 1, y * n, d, v, z); if (y % 24 === 23) yield; } }
  const D = new Float32Array(n * n), D2 = new Float32Array(n * n); for (let i = 0; i < n * n; i++) D[i] = Math.max(-4, Math.min(9, (A[i] > 0 ? Math.sqrt(A[i]) - .5 : .5 - Math.sqrt(B[i])) / Q));
  yield; for (let p = 0; p < 2; p++) for (const [st, ln, s, o] of [[1, n, D, D2], [n, 1, D2, D]]) for (let a = 0; a < n; a++) { if (a % 48 === 47) yield; const o0 = a * ln, R = 2; let m = 0; for (let i = -R; i <= R; i++) m += s[o0 + Math.max(0, Math.min(n - 1, i)) * st]; for (let i = 0; i < n; i++) { o[o0 + i * st] = m / (2 * R + 1); m += s[o0 + Math.min(n - 1, i + R + 1) * st] - s[o0 + Math.max(0, i - R) * st]; } }
  // openness: how far from land the water gets within 7 tiles; sand: share of sand in the land within 2 tiles
  const op = new Float32Array(N * N), tmp = new Float32Array(N * N), sa = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) op[y * N + x] = Math.sqrt(A[(y * Q + 1) * n + x * Q + 1]) / Q;
  const r = 10; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let m = 0; for (let i = Math.max(0, x - r); i <= Math.min(N - 1, x + r); i++) m = Math.max(m, op[y * N + i]); tmp[y * N + x] = m; if (x === N - 1 && y % 16 === 15) yield; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let m = 0; for (let i = Math.max(0, y - r); i <= Math.min(N - 1, y + r); i++) m = Math.max(m, tmp[i * N + x]); op[y * N + x] = Math.max(0, Math.min(1, (m - 6) / 3)); if (x === N - 1 && y % 16 === 15) yield; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, l = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= N || b >= N) continue; const c = cl[b * N + a]; if (c === 3) { s++; l++; } else if (!c) l++; } sa[y * N + x] = l ? s / l : 1; if (x === N - 1 && y % 8 === 7) yield; }
  const F = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dd = D[i], q = (y / Q | 0) * N + (x / Q | 0); F[i * 4] = Math.max(0, Math.min(255, 128 + dd * 14)); F[i * 4 + 1] = sa[q] * 255; F[i * 4 + 2] = op[q] * 255; F[i * 4 + 3] = 255; if (x === n - 1 && y % 48 === 47) yield; }
  const g = WTR.g; if (!g) return; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, n, 0, g.RGBA, g.UNSIGNED_BYTE, F); g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, N, N, 0, g.RGBA, g.UNSIGNED_BYTE, k); g.uniform2f(WTR.u.C, X0, Y0); g.uniform1f(WTR.u.N, N);
  WTR.x0 = X0; WTR.y0 = Y0; WTR.mv = mv; WTR.cls = cl; WTR.any = cl.some(c => c === 1 || c === 2); WTR.step = -1; WTR.fields++;
  // how much water lies in any upright rectangle of the screen: a running sum over screen columns (x - y) and rows (x + y), so waterDraw copies only where there is some
  const M = 2 * N, U = new Int32Array((M + 1) * (M + 1)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wet(cl[y * N + x])) U[(x + y + 1) * (M + 1) + x - y + N + 1] = 1;
  for (let v = 1; v <= M; v++) for (let u = 1, s = 0; u <= M; u++) { s += U[v * (M + 1) + u]; U[v * (M + 1) + u] = s + U[(v - 1) * (M + 1) + u]; } WTR.sum = U;
}
/* is there water in this rectangle of world pixels, or near enough for its surf to reach it (3 tiles)? */
function wtrWet(x, y, w, h) {
  const M = 2 * WTR.N, U = WTR.sum, c = v => Math.max(0, Math.min(M, v)), ou = WTR.N - WTR.x0 + WTR.y0, ov = -WTR.x0 - WTR.y0;
  const u0 = c(Math.floor(x / HW) - 7 + ou), u1 = c(Math.ceil((x + w) / HW) + 7 + ou), v0 = c(Math.floor(y / HH) - 8 + ov), v1 = c(Math.ceil((y + h) / HH) + 7 + ov);
  return U[v1 * (M + 1) + u1] - U[v0 * (M + 1) + u1] - U[v1 * (M + 1) + u0] + U[v0 * (M + 1) + u0] > 0;
}
function wtrSwitch(on) { if (WTR.on === on) return; WTR.on = on; if (typeof WG !== 'undefined') WG.cache.clear(); MAPV++; }   // the painted foam line comes and goes with it (wgMake)
function wtrInit() {
  WTR.cls = null; WTR.job = null; WTR.x0 = 1e9; let ok = false;
  try { ok = !/[?&#]water=old\b/.test(location.search + location.hash) && wtrGL(); } catch (e) { console.warn('water: still shore', e); }
  wtrSwitch(ok);
}
/* a slice of the map being made: about 2 ms a frame (12 when you arrive somewhere new and there is nothing to show yet), and at least one step so that it always ends */
function wtrWork(cx, cy, urgent) {
  if (!WTR.job || (urgent && Math.hypot(cx - WTR.jx, cy - WTR.jy) > 12)) { WTR.job = wtrField(cx, cy); WTR.jx = cx; WTR.jy = cy; }
  const t0 = performance.now(), ms = urgent ? 12 : 2; let d; do d = WTR.job.next().done; while (!d && performance.now() - t0 < ms);
  if (d) WTR.job = null; WTR.slice = Math.max(WTR.slice, performance.now() - t0);
}
function waterDraw(ctx, camX, camY, vw, vh) {
  if (!WTR.on) return; const g = WTR.g, N = WTR.N;
  const cx = ((camX + vw / 2) / HW + (camY + vh / 2) / HH) / 2, cy = ((camY + vh / 2) / HH - (camX + vw / 2) / HW) / 2, half = (vw / HW + vh / HH) / 4 + 4;
  const room = Math.min(cx - half - WTR.x0, cy - half - WTR.y0, WTR.x0 + N - cx - half, WTR.y0 + N - cy - half), ready = WTR.cls && room >= 0;
  if (WTR.job || !ready || room < 14 || WTR.mv !== MAPV) {
    const keep = ready && room >= 14;   // only a tile changed: the same stretch again
    wtrWork(keep ? WTR.x0 + N / 2 : cx, keep ? WTR.y0 + N / 2 : cy, !ready); if (!WTR.g) return;
  }
  if (!ready || !WTR.any) return;
  /* the part of the view that has water, in eighths of its width and quarters of its height: nothing is made or copied for the rest */
  let bx0 = 8, bx1 = -1, by0 = 4, by1 = -1; const cw = vw / 8, ch = vh / 4; if (wtrWet(camX, camY, vw, vh)) for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) if (wtrWet(camX + i * cw, camY + j * ch, cw, ch)) { bx0 = Math.min(bx0, i); bx1 = Math.max(bx1, i); by0 = Math.min(by0, j); by1 = Math.max(by1, j); }
  if (bx1 < 0) return;
  const light = SETTINGS.fx === 'reduced' || detlCalm() || (typeof VFX !== 'undefined' && VFX.dens < .6), S = light ? 2 : 1, M = WTR.M, fps = light ? 4 : 7, step = Math.floor(GT * fps);
  const w = Math.ceil((vw + 2 * M) / S), h = Math.ceil((vh + 2 * M) / S);
  if (WTR.c.width !== w || WTR.c.height !== h) { WTR.c.width = w; WTR.c.height = h; g.viewport(0, 0, w, h); WTR.step = -1; }
  if (step !== WTR.step || light !== WTR.light || camX < WTR.ox || camY < WTR.oy || camX + vw > WTR.ox + w * S || camY + vh > WTR.oy + h * S) {
    WTR.step = step; WTR.light = light; WTR.ox = Math.floor((camX - M) / S) * S; WTR.oy = Math.floor((camY - M) / S) * S; WTR.draws++;
    g.uniform2f(WTR.u.O, WTR.ox, WTR.oy); g.uniform2f(WTR.u.R, w, h); g.uniform1f(WTR.u.S, S); g.uniform1f(WTR.u.L, light ? 1 : 0); g.uniform1f(WTR.u.t7, step / fps % 2000); g.drawArrays(g.TRIANGLES, 0, 3);
  }
  const sx = Math.max(0, Math.floor((camX + bx0 * cw - WTR.ox) / S)), sy = Math.max(0, Math.floor((camY + by0 * ch - WTR.oy) / S)), sw = Math.min(w, Math.ceil((camX + (bx1 + 1) * cw - WTR.ox) / S)) - sx, sh = Math.min(h, Math.ceil((camY + (by1 + 1) * ch - WTR.oy) / S)) - sy;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(WTR.c, sx, sy, sw, sh, WTR.ox + sx * S, WTR.oy + sy * S, sw * S, sh * S);
}
window.__WTR = WTR;   // tests
