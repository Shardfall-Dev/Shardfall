/* Origin lock behind Cloudflare (launch plan 2026-12-15, docs/server/LAUNCH.md §Cloudflare). The realm's address on Fly.io
   (<app>.fly.dev) answers anyone, so an attacker could walk round Cloudflare's shield and its rate limits. With
   CF_ORIGIN_SECRET set, a Cloudflare Transform Rule adds the header `x-origin-secret: <the secret>` to every request it
   forwards, and this hook refuses any request without it, including WebSocket upgrades (which pass through onRequest).
   Only the health and readiness probes stay open: Fly.io's own checks call them on the Machine directly, without the header,
   and they reveal nothing. Compared in constant time. */
import crypto = require('node:crypto');
import type { FastifyInstance } from 'fastify';

export const ORIGIN_HEADER = 'x-origin-secret';
const OPEN = new Set(['/api/health', '/api/ready']);

export function originMatches(secret: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(secret).digest(), b = crypto.createHash('sha256').update(given).digest();
  return crypto.timingSafeEqual(a, b);
}

export function installOriginLock(app: FastifyInstance, secret: string | null): void {
  if (!secret) return;
  app.addHook('onRequest', async (req, reply) => {
    const p = req.url.split('?')[0];
    if (OPEN.has(p)) return;
    if (originMatches(secret, req.headers[ORIGIN_HEADER])) return;
    return reply.code(403).header('cache-control', 'no-store').send({ error: { code: 'direct_access', message: 'Connect through the realm address, not the server directly.' } });
  });
}
