/* Anticheat audit 2026-12-18 (PL-05 O-04): one place that says which client addresses count as "the same client".
   An IPv6 home or phone line is given a whole /64 (2^64 addresses), so a limit keyed by the full IPv6 address is one an attacker
   steps round by changing the last half. Every per-address limit (the API rate limits, the WebSocket per-address cap, the
   suspicious-activity and banner-war hashes) keys an IPv6 address by its /64 prefix instead; IPv4 (and IPv4-mapped IPv6) stays
   the whole address. Pure. */

/* the address a per-client limit counts: IPv4 as it is, IPv6 as its /64 ("2001:db8:1:2::/64") */
export function addrPrefix(ip: string): string {
  let s = String(ip || '').trim().toLowerCase(); if (s.startsWith('::ffff:') && s.includes('.')) s = s.slice(7);
  const z = s.indexOf('%'); if (z >= 0) s = s.slice(0, z);   // a zone id (fe80::1%eth0) is not part of the address
  if (!s.includes(':')) return s;
  const [head, tail] = s.split('::'), h = head ? head.split(':') : [], t = tail !== undefined && tail ? tail.split(':') : [];
  const full = tail === undefined ? h : h.concat(Array(Math.max(0, 8 - h.length - t.length)).fill('0'), t);
  return full.slice(0, 4).map(x => (x || '0').replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/* the key the API rate limits use (Fastify's request.ip; TRUST_PROXY decides what that is, behind Cloudflare ops/player-address.ts) */
export const rateKey = (req: { ip: string }) => 'ip:' + addrPrefix(req.ip);
