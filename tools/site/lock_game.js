#!/usr/bin/env node
// Lock the offline build behind a password (owner, 2026-12-17: "noone is able to play it" while the website is shown).
//   PLAY_PASSWORD=… node tools/site/lock_game.js <game.html> <out-dir>
// Writes <out-dir>/game.bin (the game, gzipped and encrypted with AES-256-GCM under a PBKDF2-SHA-256 key from the password)
// and <out-dir>/index.html (a small page that asks for the password, decrypts the game in the browser and runs it in place).
// The password is never written anywhere: it comes from the PLAY_PASSWORD secret in pages.yml. Without it the page says the
// test build is closed and no game is published at all (fail closed).
// Limits, said plainly: this keeps the published site closed. The repository is public and holds the built game file, so
// anyone who downloads it from GitHub can still open it; only making the repository private closes that.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: PLAY_PASSWORD=… node tools/site/lock_game.js <game.html> <out-dir>'); process.exit(2); }
// Surrounding spaces and line breaks are dropped and the text NFC-normalised, here and on the page, so a password pasted into
// the secret box with a trailing newline still matches what a tester types (owner, 2026-12-17: "That password is not right.").
const raw = process.env.PLAY_PASSWORD || '';
const pw = raw.trim().normalize('NFC');
if (raw && raw !== pw) console.log('PLAY_PASSWORD had surrounding spaces or line breaks (or a non-NFC form); they were dropped');
const ITER = 600000;
fs.mkdirSync(out, { recursive: true });

let params = null;
if (pw) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pw, salt, ITER, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(fs.readFileSync(src), { level: 9 })), c.final(), c.getAuthTag()]);
  // the file name carries the salt, so a cached page from an earlier publish never pairs with a newer game file (or the reverse)
  const file = 'game.' + salt.toString('hex').slice(0, 12) + '.bin';
  fs.writeFileSync(path.join(out, file), body);
  params = { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: ITER, bytes: body.length, file };
}

const page = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Anniabreen Online · closed test</title>
<style>
html,body{margin:0;height:100%;background:#16120d;color:#e8dcc0;font:16px/1.5 Georgia,'Times New Roman',serif}
main{max-width:26rem;margin:0 auto;padding:12vh 1.25rem 2rem;text-align:center}
h1{font-size:1.5rem;letter-spacing:.04em;margin:0 0 .5rem;color:#f1d58a}
p{margin:.5rem 0 1.25rem;color:#cdbf9f}
form{display:flex;flex-direction:column;gap:.75rem}
input{font:inherit;padding:.6rem .7rem;background:#0e0b08;color:#f4ead3;border:1px solid #6b5634;border-radius:2px}
button{font:inherit;padding:.6rem;background:#6b1f17;color:#f4ead3;border:1px solid #a4483a;border-radius:2px;cursor:pointer}
button[disabled]{opacity:.6;cursor:wait}
#msg{min-height:1.5em;color:#f0a58f}
a{color:#f1d58a}
</style></head><body><main>
<h1>Closed test</h1>
${params ? `<p>This test build of Anniabreen Online is not open to the public yet.</p>
<form id="f"><label for="pw">Tester password</label><input id="pw" type="password" autocomplete="current-password" required>
<button id="go" type="submit">Enter</button></form>` : `<p>The test build is closed for now.</p>`}
<p id="msg" role="status"></p>
<p><a href="/">Back to the website</a></p>
</main>
${params ? `<script>
(function () {
  var P = ${JSON.stringify(params)}, KEY = 'anniabreen.play.key';
  var b64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  var msg = document.getElementById('msg'), go = document.getElementById('go'), form = document.getElementById('f');
  function say(t) { msg.textContent = t; }
  function derive(pw) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pw.trim().normalize('NFC')), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(P.salt), iterations: P.iter }, k, 256);
    });
  }
  var data = null;
  function bin() { return data || (data = fetch(P.file, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('download'); return r.arrayBuffer(); }, function () { throw new Error('download'); })); }
  function open(raw) {
    say('Opening…');
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']).then(function (key) {
      return bin().then(function (buf) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(P.iv) }, key, buf).catch(function () { throw new Error('password'); }); });
    }).then(function (gz) {
      if (typeof DecompressionStream === 'undefined') throw new Error('browser');
      return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    }).then(function (html) {
      try { localStorage.setItem(KEY, P.salt + ':' + btoa(String.fromCharCode.apply(null, new Uint8Array(raw)))); } catch (e) {}
      document.open(); document.write(html); document.close();
    });
  }
  try {
    var kept = (localStorage.getItem(KEY) || '').split(':');
    if (kept[0] === P.salt && kept[1]) { open(b64(kept[1]).buffer).catch(function () { localStorage.removeItem(KEY); say(''); }); }
  } catch (e) {}
  form.addEventListener('submit', function (e) {
    e.preventDefault(); go.disabled = true; say('Checking…');
    if (!window.crypto || !crypto.subtle) { go.disabled = false; say('This browser cannot open the test build here. Try a current Chrome, Edge, Firefox or Safari.'); return; }
    derive(document.getElementById('pw').value).then(open).catch(function (err) {
      go.disabled = false; var why = err && err.message;
      say(why === 'password' ? 'That password is not right.' : why === 'download' ? 'The game file could not be downloaded. Reload the page (Ctrl+F5) and try again.'
        : why === 'browser' ? 'This browser is too old to open the test build. Try a current Chrome, Edge, Firefox or Safari.' : 'The game could not be opened (' + (why || 'error') + '). Reload the page and try again.');
    });
  });
})();
</script>` : ''}
</body></html>
`;
fs.writeFileSync(path.join(out, 'index.html'), page);
console.log(params ? `locked ${path.basename(src)} -> ${out}/${params.file} (${(params.bytes / 1048576).toFixed(1)} MB)` : 'PLAY_PASSWORD not set: published a closed page and no game');
