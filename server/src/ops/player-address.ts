/* The player's address behind Cloudflare. Fly.io does not hand on Cloudflare's X-Forwarded-For entry, so a hop count gives
   Cloudflare's address there, and every player would share a few. Cloudflare states the visitor itself in `cf-connecting-ip`,
   and `x-origin-secret` (ops/origin.ts) is what proves that a request came from it: the header is believed with the valid
   secret and never without. Anything else (no secret set, a missing or wrong one, no header or not exactly one address in it)
   keeps the TRUST_PROXY address. Set as the request's own `ip`, so the rate limits, the sign-in and beta code limits, the
   socket caps (the WebSocket upgrade passes through onRequest too) and the flags all read the same address. */
import net = require('node:net');
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ORIGIN_HEADER, originMatches } from './origin';

export const PLAYER_ADDRESS_HEADER = 'cf-connecting-ip';

/* the address Cloudflare states, or null when the request does not prove that it came through Cloudflare */
export function cloudflareAddress(secret: string | null, headers: FastifyRequest['headers']): string | null {
  const given = headers[PLAYER_ADDRESS_HEADER];
  if (!secret || typeof given !== 'string' || !net.isIP(given)) return null;
  return originMatches(secret, headers[ORIGIN_HEADER]) ? given : null;
}

/* registered before every hook that reads the address */
export function installPlayerAddress(app: FastifyInstance, secret: string | null): void {
  if (!secret) return;
  app.addHook('onRequest', async req => {
    const ip = cloudflareAddress(secret, req.headers);
    if (ip) Object.defineProperty(req, 'ip', { value: ip, enumerable: true });
  });
}

/* Fastify's own request log fields; its "incoming request" line is written before any hook runs, so it asks for itself */
export const requestLog = (secret: string | null) => (req: FastifyRequest) => ({
  method: req.method, url: req.url, host: req.host,
  remoteAddress: (req.headers && cloudflareAddress(secret, req.headers)) || req.ip, remotePort: req.socket ? req.socket.remotePort : undefined,
});
