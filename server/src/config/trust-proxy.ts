/* TRUST_PROXY as a hop count, for Fastify 5.12+ (launch PL-05-01). Fastify no longer accepts a bare number: a hop count alone
   cannot tell a real proxy from a client that connects straight to the server and writes its own X-Forwarded-For, so Fastify
   now treats a number as "trust nobody" and every player would share the proxy's address (per-address limits would then be
   realm-wide). This keeps the hop count but checks the peer: the immediate peer (hop 0) must be a private, loopback or
   link-local address, which is what Fly.io's proxy connects from (172.16.0.0/12 or its fdaa::/16 network); the next hops (Cloudflare's
   edge, when CF_ORIGIN_SECRET is set) are trusted by count, because the origin lock already refuses requests that did not come
   through Cloudflare (the player's own address then comes from ops/player-address.ts, not from this count). A client on the public internet that reaches the process directly is never believed. */
import net = require('node:net');

const PRIVATE = new net.BlockList();
for (const [a, p] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]] as const) PRIVATE.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]] as const) PRIVATE.addSubnet(a, p, 'ipv6');

export function isPrivatePeer(addr: string | undefined): boolean {
  if (!addr) return false;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(addr);
  if (v4) return PRIVATE.check(v4[1], 'ipv4');
  const kind = net.isIP(addr);
  return kind === 4 ? PRIVATE.check(addr, 'ipv4') : kind === 6 ? PRIVATE.check(addr, 'ipv6') : false;
}

export type TrustProxyFn = (address: string, hop: number) => boolean;

/** The Fastify `trustProxy` option for a configured TRUST_PROXY value (see config/index.ts). */
export function fastifyTrustProxy(t: boolean | number | string): boolean | string | TrustProxyFn {
  if (typeof t !== 'number') return t;
  return (address, hop) => (hop === 0 ? isPrivatePeer(address) : hop < t);
}
