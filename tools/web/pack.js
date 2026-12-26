#!/usr/bin/env node
// Pack the web build for the realm server: the same game, but a small page whose pictures and code are files of their own.
//   node tools/web/pack.js [--out web] [--figures-only | --page-only] [Shardfall_vX.Y.html]
// The committed build stays one HTML file (tests, the offline page). This runs while the server image is built (server/Dockerfile)
// and writes, under <out>:
//   index.html(.br, .gz)   the page: style, markup, a loading bar and the list of code files
//   w/<hash>.<ext>         every picture and script, named by its content: a name never changes meaning, so browsers keep it for a year
//   figures/<version>/…    the 3D figure sheets (assets/art/blender/hero3d) as WebP, fetched with ?v=<hash of their folder>
//   pack.json              which build this is (the server serves the pack only if it matches the build beside it)
// Nothing is allowed to look different: PNGs become lossless WebP, each is decoded again and compared with the original pixel by
// pixel, and one that differs, carries a colour profile or would not get smaller stays the PNG it was. Any picture embedded as a data: URL
// is found by itself; a new art pack needs no change here.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), os = require('os');
const sharp = require('sharp'), terser = require('terser');
const ROOT = path.resolve(__dirname, '..', '..'), arg = process.argv.slice(2), has = f => arg.includes(f);
const OUT = path.resolve(ROOT, has('--out') ? arg[arg.indexOf('--out') + 1] : 'web'), CPUS = Math.max(1, os.availableParallelism());
const FIG_SRC = path.join(ROOT, 'assets/art/blender/hero3d'), FIG_OUT = path.join(OUT, 'figures');
const MIN = 2000;                                                   // a data: URL shorter than this stays in the page (a request would cost more)
const RAW = ['SF.PAPERDOLL_ART', 'SF.PAPERDOLL_V2', 'SF.CREATION_ART'];  // modules that hold bare base64, read through SF_ART.b64 (src/artload.js)
const EXT = { 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'font/woff2': 'woff2', 'video/mp4': 'mp4' };
const hash = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const mb = n => (n / 1e6).toFixed(2) + ' MB';
sharp.concurrency(1); sharp.cache(false);

async function each(list, f) { let i = 0; await Promise.all(Array.from({ length: CPUS }, async () => { while (i < list.length) await f(list[i++]); })); }
/* a PNG that says how its colours are to be read (other than plain sRGB) is left alone: a browser would honour that */
function profiled(b) {
  for (let i = 8; i + 8 <= b.length;) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8); if (t === 'iCCP' || t === 'cICP' || (t === 'gAMA' && b.readUInt32BE(i + 8) !== 45455)) return true; if (t === 'IDAT') return false; i += n + 12; }
  return false;
}
const pixels = async b => (await sharp(b).ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true }));
function same(a, b) {
  if (a.info.width !== b.info.width || a.info.height !== b.info.height || a.data.length !== b.data.length) return false; const x = a.data, y = b.data;
  if (x.equals(y)) return true;
  for (let i = 0; i < x.length; i += 4) { if (x[i + 3] !== y[i + 3]) return false; if (x[i + 3] && (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2])) return false; }   // the colour of a fully clear pixel is never seen (a canvas reads it as 0)
  return true;
}
/* the picture as lossless WebP, or null when it has to stay as it is */
async function squeeze(png) {
  if (profiled(png) || (await sharp(png).metadata()).depth !== 'uchar') return null;
  const w = await sharp(png).webp({ lossless: true, effort: 4, quality: 75 }).toBuffer(); if (w.length >= png.length) return null;
  return same(await pixels(png), await pixels(w)) ? w : null;
}
const brotli = (b, q = 11) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: q, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } });
const writeText = (f, s) => { const b = Buffer.from(s); fs.writeFileSync(f, b); const br = brotli(b); fs.writeFileSync(f + '.br', br); fs.writeFileSync(f + '.gz', zlib.gzipSync(b, { level: 9 })); return br.length; };

/* ---- the 3D figure sheets ---- */
async function figures() {
  const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.png')) files.push(p); } })(FIG_SRC);
  let a = 0, z = 0, kept = 0; fs.rmSync(FIG_OUT, { recursive: true, force: true });
  await each(files, async f => {
    const png = fs.readFileSync(f), to = path.join(FIG_OUT, path.relative(FIG_SRC, f)).replace(/\.png$/, '.webp'); let w = await squeeze(png);
    if (!w) { w = png; kept++; }   // same name, still a PNG inside: the server names its type from the first bytes
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, w); a += png.length; z += w.length;
  });
  console.log(`figures: ${files.length} sheets, ${mb(a)} -> ${mb(z)}${kept ? `, ${kept} kept as PNG` : ''}`);
}
/* one short hash per folder ("male/outfit_common"): a changed sheet refetches its own folder, nothing else */
function figureVersions(base) {
  const root = path.join(FIG_OUT, base), v = {};
  for (const body of fs.readdirSync(root).sort()) for (const job of fs.readdirSync(path.join(root, body)).sort()) { const h = crypto.createHash('sha256'), d = path.join(root, body, job); for (const f of fs.readdirSync(d).sort()) h.update(f).update(fs.readFileSync(path.join(d, f))); v[body + '/' + job] = h.digest('hex').slice(0, 8); }
  return v;
}

/* ---- the page ---- */
/* the loading bar: fetches the code with its progress shown, then runs it in order. Kept free of anything a 2020 phone does not know */
function boot(files, total) {
  var bar = document.getElementById('sfbar'), txt = document.getElementById('sftxt'), box = document.getElementById('sfload'), got = files.map(function () { return 0; });
  function show() { var n = got.reduce(function (a, b) { return a + b; }, 0), k = Math.min(100, Math.round(100 * n / total)); bar.style.width = k + '%'; txt.textContent = k < 100 ? 'Loading the game… ' + k + ' %' : 'Starting…'; }
  function fail(e) { if (window.SF_STEPS) window.SF_STEPS.error('loading', e instanceof Error ? e : new Error('a code file did not run')); txt.textContent = 'The game could not be loaded. Check your connection.'; var b = document.createElement('button'); b.textContent = 'Try again'; b.style.cssText = 'font:inherit;padding:10px 22px;background:#5a3a1a;color:#eadcbc;border:1px solid #b08d4a;border-radius:5px'; b.onclick = function () { location.reload(); }; box.appendChild(b); }
  function get(i, tries) {
    got[i] = 0;
    return fetch(files[i][0]).then(function (r) {
      if (!r.ok) throw new Error(r.status); if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function () { got[i] = files[i][1]; show(); });
      var rd = r.body.getReader(); return rd.read().then(function next(c) { if (c.done) return; got[i] += c.value.length; show(); return rd.read().then(next); });
    }).catch(function (e) { if (!tries) throw e; return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return get(i, tries - 1); }); });
  }
  Promise.all(files.map(function (f, i) { return get(i, 5); })).then(function () {
    var left = files.length, bad = false;
    files.forEach(function (f) { var s = document.createElement('script'); s.src = f[0]; s.async = false; s.onload = function () { if (!--left && !bad && box.parentNode) box.parentNode.removeChild(box); }; s.onerror = function () { if (!bad) { bad = true; fail(); } }; document.body.appendChild(s); });
  }, fail);
}
const LOADER = '<div id="sfload" role="status" style="position:fixed;inset:0;z-index:99;background:#0a0f16;color:#eadcbc;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font:600 16px Cinzel,Georgia,serif"><b style="font-size:26px;letter-spacing:.04em">Anniabreen Online</b><div style="width:min(300px,64vw);height:10px;border:1px solid #b08d4a;border-radius:6px;overflow:hidden"><i id="sfbar" style="display:block;height:100%;width:0;background:#e0c27a"></i></div><span id="sftxt">Loading the game…</span></div>';

async function page(file) {
  const src = fs.readFileSync(path.join(ROOT, file)); let s = src.toString('utf8');
  const W = path.join(OUT, 'w'); fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true });
  /* pictures out */
  const pics = new Map(), key = (mime, d) => { const k = mime + ':' + hash(d); if (!pics.has(k)) pics.set(k, { mime, buf: Buffer.from(d, 'base64') }); return `\u0001${k}\u0002`; };
  s = s.replace(new RegExp(`data:(${Object.keys(EXT).join('|')});base64,([A-Za-z0-9+/]{${MIN},}={0,2})`, 'g'), (_, mime, d) => key(mime, d));
  s = s.split('\n').map(l => !RAW.some(r => l.startsWith(r)) ? l : l.replace(/"((?:UklG|iVBOR)[A-Za-z0-9+/]{1000,}={0,2})"/g, (_, d) => `"@${key(d[0] === 'U' ? 'image/webp' : 'image/png', d)}"`)).join('\n');
  let a = 0, z = 0; await each([...pics.values()], async p => {
    let ext = EXT[p.mime], b = p.buf; if (p.mime === 'image/png') { const w = await squeeze(b); if (w) { b = w; ext = 'webp'; } }
    const n = hash(b) + '.' + ext; fs.writeFileSync(path.join(W, n), b); p.url = 'assets/w/' + n; a += p.buf.length; z += b.length;
  });
  s = s.replace(/\u0001([^\u0002]+)\u0002/g, (_, k) => pics.get(k).url);
  const left = (s.match(/[A-Za-z0-9+/]{20000,}/g) || []).length; if (left) console.warn(`pack: ${left} long base64 strings stay in the code (not a picture this tool knows)`);
  /* code out: comments and white space go, names stay (an error report still reads) */
  const files = []; let js = 0; const codes = [...s.matchAll(/<script>([\s\S]*?)<\/script>\n?/g)].map(m => m[1]); s = s.replace(/<script>[\s\S]*?<\/script>\n?/g, '');
  for (const code of codes) {   // no compress, no mangle: the same tokens in the same order
    const c = (await terser.minify(code, { compress: false, mangle: false, format: { comments: false, ascii_only: false } })).code, n = hash(c) + '.js';
    js += writeText(path.join(W, n), c); files.push(['assets/w/' + n, Buffer.byteLength(c)]);
  }
  if (!files.length) throw new Error('pack: no scripts found in ' + file);
  const base = (/const HERO3D = \{[^\n]{0,200}?"base":"([^"]+)"/.exec(src.toString('utf8')) || [])[1]; if (!base) throw new Error('pack: HERO3D.base not found');
  const pack = { h3: { v: figureVersions(path.relative('assets/art/blender/hero3d', base)) } };
  s = s.replace(/(<link href="https:\/\/fonts\.googleapis\.com\/css2[^>]*?) rel="stylesheet">/, '$1 rel="stylesheet" media="print" onload="this.media=\'all\'">');   // the first paint does not wait for the web fonts
  const early = (await terser.minify(fs.readFileSync(path.join(__dirname, 'steps.js'), 'utf8'), { compress: false, mangle: false, format: { comments: false } })).code.replace('BUILD_NAME', file.replace(/^Shardfall_v|\.html$/g, ''));   // before anything else, so that it sees everything that goes wrong
  s = s.replace('<body>', () => `<body><script>${early}</script>` + LOADER).replace('</body>', () => `<script>window.SF_PACK=${JSON.stringify(pack)};(${boot})(${JSON.stringify(files)},${files.reduce((n, f) => n + f[1], 0)})</script>\n</body>`);
  if (!s.includes('id="sfload"') || !s.includes('window.SF_PACK=') || !s.includes('window.SF_STEPS=')) throw new Error('pack: the page has no body to put the loader in');
  const html = writeText(path.join(OUT, 'index.html'), s);
  fs.writeFileSync(path.join(OUT, 'pack.json'), JSON.stringify({ build: file, sha256: crypto.createHash('sha256').update(src).digest('hex') }) + '\n');
  console.log(`page: ${file} ${mb(src.length)} -> page ${mb(html)} + code ${mb(js)} (brotli) + ${pics.size} pictures ${mb(a)} -> ${mb(z)}`);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (!has('--page-only')) await figures();
  if (!has('--figures-only')) {
    const v = f => f.match(/\d+/g).map(Number), cmp = (a, b) => { a = v(a); b = v(b); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; };
    await page(arg.find(a => /^Shardfall_v[\d.]+\.html$/.test(a)) || fs.readdirSync(ROOT).filter(f => /^Shardfall_v\d+(\.\d+)+\.html$/.test(f)).sort(cmp).pop());
  }
})().catch(e => { console.error(e); process.exit(1); });
