// Renders a backpack icon from a weapon GLB with three.js in headless Chromium (no Blender needed), then iconize.py makes the 64 px tile.
// usage (once: npm i --prefix /tmp/glbicon three@0.160.0):
//   THREE_DIR=/tmp/glbicon/node_modules/three node tools/art-pipeline/icons/render_glb_icon.js assets/art/blender/war-mace/v1.0.0/war_mace.glb /tmp/warmace512.png "tilt=-40&spin=0.785"
//   python3 tools/art-pipeline/icons/iconize.py /tmp/warmace512.png assets/backpack-icons/v1.0.2/icons_64/warmace.png
// tilt: degrees the weapon leans (head to the upper right, like the rest of the pack); spin: radians about its own long axis.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [glb, out, q] = process.argv.slice(2), THREE_DIR = process.env.THREE_DIR, page = fs.readFileSync(path.join(__dirname, 'glb_icon.html'), 'utf8')
  .replace('./node_modules/three/build/', '/three/build/').replace('./node_modules/three/examples/jsm/', '/three/examples/jsm/');
const srv = http.createServer((rq, rs) => { const u = decodeURIComponent(rq.url.split('?')[0]);
  const f = u === '/' ? null : u === '/model.glb' ? glb : u.startsWith('/three/') ? path.join(THREE_DIR, u.slice(7)) : null;
  if (u === '/') { rs.setHeader('Content-Type', 'text/html'); return rs.end(page); }
  if (!f || !fs.existsSync(f)) { rs.statusCode = 404; return rs.end(); }
  rs.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); fs.createReadStream(f).pipe(rs); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage();
  pg.on('pageerror', e => console.error(e.message));
  await pg.goto(`http://localhost:${srv.address().port}/?glb=/model.glb&${q || ''}`); await pg.waitForFunction('window.DONE', null, { timeout: 30000 });
  fs.writeFileSync(out, Buffer.from((await pg.evaluate('window.DONE')).split(',')[1], 'base64')); await b.close(); srv.close(); console.log('wrote', out); });
