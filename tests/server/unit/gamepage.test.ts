/* The game page as the server sends it (server/src/gamepage.ts, used by webgame.ts when there is no pack): one file of about 48 MB. Closed beta review, 2026-12-23:
   with "no-cache" and nothing to compare, every visit and every reload downloaded all of it again. It now has an ETag, so an
   unchanged page is a 304, and a gzipped copy made once in the background. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import zlib = require('node:zlib');
import { gamePage } from '../../../server/src/gamepage';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

test('the game page: an ETag that follows the file, a 304 for the same page, a gzipped copy made once and whole', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-page-test-')), html = path.join(dir, 'Shardfall_v9.999.html');
  const body = '<!doctype html><title>Anniabreen Online</title>' + 'data:image/png;base64,iVBORw0KGgo'.repeat(20000);
  fs.writeFileSync(html, body);
  const warned: string[] = []; const p = gamePage(html, 'Shardfall_v9.999.html', m => warned.push(m));
  try {
    assert.equal(p.size, Buffer.byteLength(body)); assert.match(p.tag, /^Shardfall_v9\.999\.html-[0-9a-z]+-[0-9a-z]+$/);
    /* weak, so Cloudflare keeps it when it compresses the page again; what a browser sends back is the same page */
    assert.equal(p.etag, `W/"${p.tag}"`); assert.ok(p.same(p.etag));
    /* the same page, whichever form the browser was sent before; anything else is not */
    assert.ok(p.same(`"${p.tag}"`)); assert.ok(p.same(`"${p.tag}-gz"`)); assert.ok(p.same(`W/"${p.tag}-gz"`)); assert.ok(p.same(`"x", "${p.tag}"`));
    assert.ok(!p.same('"Shardfall_v9.998.html-1-1"')); assert.ok(!p.same(undefined)); assert.ok(!p.same(''));
    /* the first ask starts the copy and is answered without it; soon it is there, and it is the page byte for byte */
    assert.equal(p.gzip(), null, 'not made yet: the plain file goes out');
    let gz = null as ReturnType<typeof p.gzip>; for (let i = 0; i < 100 && !(gz = p.gzip()); i++) await sleep(50);
    assert.ok(gz, 'made in the background'); assert.equal(fs.statSync(gz.file).size, gz.size); assert.ok(gz.size < p.size / 10);
    assert.equal(zlib.gunzipSync(fs.readFileSync(gz.file)).toString(), body);
    assert.deepEqual(fs.readdirSync(path.dirname(gz.file)).filter(f => f.startsWith(path.basename(gz.file)) && f.endsWith('.part')), [], 'no half-written copy left');
    /* another process (or a restart) finds the copy and does not make it again */
    const again = gamePage(html, 'Shardfall_v9.999.html'); assert.deepEqual(again.gzip(), gz);
    /* a changed page is another page */
    fs.writeFileSync(html, body + '<!-- next -->'); const next = gamePage(html, 'Shardfall_v9.999.html'); assert.notEqual(next.tag, p.tag); assert.ok(!next.same(`"${p.tag}"`));
    for (let i = 0; i < 100 && !next.gzip(); i++) await sleep(50); fs.rmSync(next.gzip()!.file, { force: true }); fs.rmSync(gz.file, { force: true });
    assert.deepEqual(warned, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
