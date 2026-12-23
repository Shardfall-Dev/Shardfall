/* The browser game as the realm server serves it (server/src/webgame.ts, tools/web/pack.js): the pack when it is of this build, the single
   file otherwise; what a browser may keep and what it must ask about again. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import Fastify from 'fastify';
import { registerGame, notModified } from '../../../server/src/webgame';

const BUILD = 'Shardfall_v0.1.html', HERO = 'assets/art/blender/hero3d/v1.1.0/male/outfit_common', PNG = Buffer.from('89504e470d0a1a0a00', 'hex');
const put = (root: string, f: string, b: string | Buffer) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); };
function site(o: { pack?: boolean; stale?: boolean; png?: boolean } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-web-')), html = '<!DOCTYPE html><p>single file</p>'; put(root, BUILD, html); put(root, 'secret.txt', 'no');
  if (o.png) put(root, HERO + '/Idle.png', PNG);
  if (o.pack) { const page = '<!DOCTYPE html><p>packed</p>'; put(root, 'web/index.html', page); put(root, 'web/index.html.br', zlib.brotliCompressSync(page)); put(root, 'web/index.html.gz', zlib.gzipSync(page));
    put(root, 'web/w/abc.js', 'let a = 1;'); put(root, 'web/w/abc.js.br', zlib.brotliCompressSync('let a = 1;')); put(root, 'web/figures/v1.1.0/male/outfit_common/Idle.webp', 'RIFFwebp');
    put(root, 'web/pack.json', JSON.stringify({ build: BUILD, sha256: o.stale ? 'other' : crypto.createHash('sha256').update(html).digest('hex') })); }
  return root;
}
async function serve(root: string, onlineOnly = false) { const app = Fastify(); const pack = await registerGame(app, root, BUILD, onlineOnly); await app.ready(); return { app, pack, get: (url: string, headers: Record<string, string> = {}) => app.inject({ url, headers }) }; }

test('no pack, or one of another build: the committed single file, asked about again and not sent twice', async () => {
  for (const o of [{}, { pack: true, stale: true }]) {
    const { app, pack, get } = await serve(site({ ...o, png: true }), true); assert.equal(pack, null);
    const a = await get('/'); assert.equal(a.statusCode, 200); assert.match(a.body, /single file/); assert.equal(a.headers['cache-control'], 'no-cache'); assert.equal(a.headers['server-timing'], 'sf-online-only');
    const b = await get('/' + BUILD, { 'if-none-match': String(a.headers.etag) }); assert.equal(b.statusCode, 304); assert.equal(b.body, '');
    assert.match(String(a.headers.etag), /^W\/".+-online"$/, 'weak, and of an online-only realm');
    assert.equal((await get('/' + HERO + '/Idle.png')).statusCode, 200); assert.equal((await get('/assets/w/abc.js')).statusCode, 404); await app.close();
  }
});
test('the pack: a small page in the encoding the browser takes, files kept for a year, figures by their version', async () => {
  const { app, pack, get } = await serve(site({ pack: true })); assert.ok(pack);
  const plain = await get('/'); assert.match(plain.body, /packed/); assert.equal(plain.headers['content-encoding'], undefined); assert.equal(plain.headers['server-timing'], undefined);
  const br = await get('/', { 'accept-encoding': 'gzip, deflate, br, zstd' }); assert.equal(br.headers['content-encoding'], 'br'); assert.match(zlib.brotliDecompressSync(br.rawPayload).toString(), /packed/);
  const gz = await get('/', { 'accept-encoding': 'gzip' }); assert.equal(gz.headers['content-encoding'], 'gzip'); assert.match(zlib.gunzipSync(gz.rawPayload).toString(), /packed/);
  assert.match(String(br.headers.etag), /^W\/"[^"]+"$/, 'weak: Cloudflare drops a strong one'); assert.equal(plain.headers.etag, br.headers.etag);
  assert.equal((await get('/', { 'if-none-match': String(br.headers.etag) })).statusCode, 304);
  const js = await get('/assets/w/abc.js', { 'accept-encoding': 'br' }); assert.equal(js.statusCode, 200); assert.equal(js.headers['content-encoding'], 'br'); assert.match(String(js.headers['cache-control']), /max-age=31536000.*immutable/); assert.match(String(js.headers['content-type']), /javascript/);
  const fig = await get('/' + HERO + '/Idle.webp?v=12345678'); assert.equal(fig.headers['content-type'], 'image/webp'); assert.match(String(fig.headers['cache-control']), /immutable/);
  const old = await get('/' + HERO + '/Idle.png'); assert.equal(old.statusCode, 200); assert.doesNotMatch(String(old.headers['cache-control']), /immutable/);   // a page opened before this server was deployed
  await app.close();
});
test('nothing outside the pack is served', async () => {
  const { app, get } = await serve(site({ pack: true }));
  for (const u of ['/secret.txt', '/web/pack.json', '/assets/w/../pack.json', '/assets/w/%2e%2e/pack.json', '/assets/art/blender/hero3d/../../../../secret.txt', '/assets/art/blender/hero3d/%2e%2e/%2e%2e/index.webp', '/assets/art/blender/hero3d/..%2f..%2findex.html.webp', '/' + HERO + '/Nothing.webp'])
    assert.equal((await get(u)).statusCode, 404, u);
  await app.close();
});
test('If-None-Match as proxies rewrite it', () => {
  assert.ok(notModified('"a"', 'a')); assert.ok(notModified('W/"b", W/"a"', 'a')); assert.ok(notModified('*', 'a')); assert.ok(!notModified('"b"', 'a')); assert.ok(!notModified(undefined, 'a'));
});
