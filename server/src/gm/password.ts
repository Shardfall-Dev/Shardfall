/* Game Master password hashing (v0.56).
   The GM password is never stored or committed in clear. The server keeps only a salted, memory-hard scrypt hash, supplied by
   the GM_PASSWORD_HASH environment variable (a host secret, never the repository). scrypt is built into node:crypto, so no
   native add-on is needed; its parameters follow the OWASP Password Storage Cheat Sheet (N = 2^17, r = 8, p = 1).
   Format:  scrypt$<log2 N>$<r>$<p>$<salt, base64>$<hash, base64>
   Make one with:  npm run gm:hash   (prompts for the password, prints the line to put in GM_PASSWORD_HASH) */
import crypto = require('node:crypto');

export const GM_SCRYPT = { logN: 17, r: 8, p: 1, saltBytes: 16, keyBytes: 32 };
const FORMAT = /^scrypt\$(\d{1,2})\$(\d{1,2})\$(\d{1,2})\$([A-Za-z0-9+/]{16,}={0,2})\$([A-Za-z0-9+/]{32,}={0,2})$/;
const maxmem = (logN: number, r: number) => 256 * r * (2 ** logN) + 1024 * 1024;   // scrypt needs 128·N·r bytes; leave headroom

export interface GmHash { logN: number; r: number; p: number; salt: Buffer; hash: Buffer }

/* parseGmHash(s) → the parts, or null when s is not a well-formed hash this server accepts */
export function parseGmHash(s: string | undefined | null): GmHash | null {
  const m = typeof s === 'string' ? FORMAT.exec(s.trim()) : null; if (!m) return null;
  const logN = +m[1], r = +m[2], p = +m[3];
  if (logN < 14 || logN > 22 || r < 8 || r > 32 || p < 1 || p > 16) return null;   // never accept weaker than N = 2^14, r = 8
  const salt = Buffer.from(m[4], 'base64'), hash = Buffer.from(m[5], 'base64');
  if (salt.length < 16 || hash.length < 32) return null;
  return { logN, r, p, salt, hash };
}

function derive(pw: string, h: { logN: number; r: number; p: number; salt: Buffer }, len: number): Promise<Buffer> {
  return new Promise((res, rej) => crypto.scrypt(pw.normalize('NFC'), h.salt, len, { N: 2 ** h.logN, r: h.r, p: h.p, maxmem: maxmem(h.logN, h.r) }, (e, k) => e ? rej(e) : res(k)));
}

/* hashGmPassword(pw) → a new hash line with a fresh random salt */
export async function hashGmPassword(pw: string, o: Partial<typeof GM_SCRYPT> = {}): Promise<string> {
  const c = Object.assign({}, GM_SCRYPT, o);
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 256) throw new Error('the GM password needs 8 to 256 characters');
  const salt = crypto.randomBytes(c.saltBytes);
  const key = await derive(pw, { logN: c.logN, r: c.r, p: c.p, salt }, c.keyBytes);
  return ['scrypt', c.logN, c.r, c.p, salt.toString('base64'), key.toString('base64')].join('$');
}

/* verifyGmPassword(pw, hash) → true only for the right password (constant-time compare). Never throws on bad input. */
export async function verifyGmPassword(pw: unknown, h: GmHash | null): Promise<boolean> {
  if (!h || typeof pw !== 'string' || pw.length < 1 || pw.length > 256) return false;
  try { const k = await derive(pw, h, h.hash.length); return crypto.timingSafeEqual(k, h.hash); } catch { return false; }
}
