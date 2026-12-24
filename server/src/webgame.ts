/* The browser game, served from the same origin as the API. Two shapes of the same build:
     - the pack (tools/web/pack.js, written into web/ while the server image is built): a small page, compressed once and for all, whose
       code and pictures are files named by their content, so a browser keeps them for a year and a new version fetches only what changed;
     - the committed single file, when there is no pack or it was made from another build (local development, the browser suites).
   The page itself is always asked for again, and answered 304 when it has not changed. */
import crypto = require('node:crypto');
import fs = require('node:fs');
import path = require('node:path');
import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { gamePage } from './gamepage';

const YEAR = 31536000, HERO = '/assets/art/blender/hero3d/';
export interface PackInfo { dir: string; html: Buffer; br: Buffer; gz: Buffer; etag: string }

/* the pack in web/, or null when there is none or it is not of this build */
export function loadPack(root: string, build: string, sha256: string): PackInfo | null {
  const dir = path.join(root, 'web');
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8')); if (m.build !== build || m.sha256 !== sha256) return null;
    const html = fs.readFileSync(path.join(dir, 'index.html'));
    return { dir, html, br: fs.readFileSync(path.join(dir, 'index.html.br')), gz: fs.readFileSync(path.join(dir, 'index.html.gz')), etag: crypto.createHash('sha256').update(html).digest('hex').slice(0, 24) };
  } catch { return null; }
}
/* If-None-Match, as a proxy may have rewritten it: weak, quoted, several */
export const notModified = (header: unknown, etag: string) => String(header || '').split(',').some(t => { const v = t.trim().replace(/^W\//, '').replace(/"/g, ''); return v === '*' || v === etag; });

export async function registerGame(app: FastifyInstance, root: string, build: string | null, onlineOnly: boolean): Promise<PackInfo | null> {
  let pack: PackInfo | null = null;
  if (build) {
    const file = path.join(root, build), sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); pack = loadPack(root, build, sha);
    if (!pack && fs.existsSync(path.join(root, 'web', 'pack.json'))) app.log.warn({ build }, 'web/ was packed from another build; serving the single file');
    const page = pack ? null : gamePage(file, build, m => app.log.warn(m));
    /* Weak: Cloudflare compresses the page again and drops a strong tag when it does (seen on the test realm, 2026-12-23). An online-only
       realm has a tag of its own, so a page kept from before the realm was switched, without the header below, is never confirmed. */
    const etag = (pack ? pack.etag : page!.tag) + (onlineOnly ? '-online' : '');
    const send = async (req: any, reply: any) => {
      if (onlineOnly) reply.header('server-timing', 'sf-online-only');   // ONLINE_ONLY: the title offers Play Online only (src/online.js onProbeMode)
      reply.header('cache-control', 'no-cache').header('etag', `W/"${etag}"`).header('vary', 'accept-encoding');
      if (notModified(req.headers['if-none-match'], etag)) return reply.code(304).send();
      reply.type('text/html; charset=utf-8'); const enc = String(req.headers['accept-encoding'] || '');
      if (!pack) {
        const gz = /\bgzip\b/.test(enc) ? page!.gzip() : null;   // made in the background on the first visit
        if (gz) return reply.header('content-encoding', 'gzip').header('content-length', gz.size).send(fs.createReadStream(gz.file));
        return reply.header('content-length', page!.size).send(fs.createReadStream(file));
      }
      if (/\bbr\b/.test(enc)) return reply.header('content-encoding', 'br').send(pack.br);
      if (/\bgzip\b/.test(enc)) return reply.header('content-encoding', 'gzip').send(pack.gz);
      return reply.send(pack.html);
    };
    app.get('/', send); app.get('/' + build, send);
  }
  /* sound and music: names stay when a take is replaced, so they are kept a week, then asked about */
  for (const sub of ['audio/web', 'music']) {
    const dir = path.join(root, 'assets', sub);
    if (fs.existsSync(dir)) await app.register(fastifyStatic, { root: dir, prefix: '/assets/' + sub + '/', decorateReply: false, dotfiles: 'deny', index: false, maxAge: 7 * 86400_000 });
  }
  const png = path.join(root, 'assets', 'art/blender/hero3d'), figures = pack && path.join(pack.dir, 'figures');   // the 3D player and NPC sheets the page loads beside it (as on GitHub Pages)
  if (pack && figures) {
    await app.register(fastifyStatic, { root: path.join(pack.dir, 'w'), prefix: '/assets/w/', decorateReply: false, dotfiles: 'deny', index: false, preCompressed: true, immutable: true, maxAge: YEAR * 1000 });
    const inside = (dir: string, rel: string) => { const f = path.resolve(dir, rel); return f.startsWith(dir + path.sep) && fs.existsSync(f) ? f : null; };
    app.get(HERO + '*', async (req: any, reply) => {
      const rel = String(req.params['*']); if (!/^[\w./-]+\.(webp|png)$/.test(rel) || rel.includes('..')) return reply.callNotFound();
      const f = (rel.endsWith('.png') && inside(png, rel)) || inside(figures, rel.replace(/\.png$/, '.webp')); if (!f) return reply.callNotFound();   // .png: a page opened before this server was deployed
      const b = await fs.promises.readFile(f);
      return reply.type(b[0] === 0x89 ? 'image/png' : 'image/webp').header('cache-control', req.query && req.query.v ? `public, max-age=${YEAR}, immutable` : 'public, max-age=14400').send(b);
    });
  } else if (fs.existsSync(png)) await app.register(fastifyStatic, { root: png, prefix: HERO, decorateReply: false, dotfiles: 'deny', index: false });
  return pack;
}
