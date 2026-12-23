/* The committed single-file game page, as it is sent when there is no pack (server/src/webgame.ts). */
import crypto = require('node:crypto');
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import zlib = require('node:zlib');
import { pipeline } from 'node:stream';

/* The game page is one file of about 48 MB. Sent as it is, with "no-cache" and nothing to compare, every visit and every reload
   downloaded all of it again: about 20 s of dark screen at 20 Mbit/s (closed beta review, 2026-12-23). So the page carries an
   ETag (the build's name, size and date) and an unchanged page is answered with 304, and it is gzipped once into the temp folder
   (about 34 MB, made in the background on the first visit and found again by later processes; until it exists the plain file
   goes out). */
export function gamePage(html: string, build: string, warn: (m: string) => void = () => {}) {
  const st = fs.statSync(html), tag = `${build.replace(/[^\w.]/g, '')}-${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}`;
  const file = path.join(os.tmpdir(), `sf-page-${tag}.html.gz`); let size = 0, making = false;
  const ready = () => { if (!size) { try { size = fs.statSync(file).size; } catch { /* not made yet */ } } return size > 0; };
  const make = () => {
    if (making) return; making = true; const part = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.part`;
    pipeline(fs.createReadStream(html), zlib.createGzip({ level: 6 }), fs.createWriteStream(part), err => {
      if (err) { warn('the game page could not be compressed: ' + err.message); fs.rm(part, { force: true }, () => {}); making = false; return; }
      fs.rename(part, file, e => { if (e) { warn('the compressed game page could not be kept: ' + e.message); fs.rm(part, { force: true }, () => {}); } making = false; });   // whole or not at all
    });
  };
  return {
    tag, size: st.size,
    /* a weak ETag, the same for the plain and the gzipped page (the same page, not the same bytes). Cloudflare stands in front
       and compresses the page again (br): it drops a strong ETag when it does, and reloads downloaded everything again (seen on
       the test realm, 2026-12-23); a weak one it passes on */
    etag: `W/"${tag}"`,
    gzip(): { file: string; size: number } | null { if (ready()) return { file, size }; make(); return null; },
    same(inm: unknown) { return typeof inm === 'string' && inm.split(',').some(t => { const v = t.trim().replace(/^W\//, ''); return v === `"${tag}"` || v === `"${tag}-gz"`; }); },
  };
}
