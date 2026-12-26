/* Builds a realm's Fly.io secrets from the GitHub environment the "Deploy server" workflow runs in, so the owner can set up
   a realm from a phone: every value is typed once into GitHub (Settings → Environments → <target> → secrets / variables)
   and nobody pastes keys anywhere else (docs/server/LAUNCH.md, "From a phone").
     node --import tsx server/deploy/env-from-ci.ts <check-file> --have "<secret names already on the Fly app>"  > import.txt
   stdout: the secrets in `fly secrets import` form. <check-file>: the same as a dotenv file for check-env.ts.
   SESSION_ENCRYPTION_KEY and METRICS_TOKEN are made here once (random) and never replaced: when the app already holds one,
   it is left alone, and the check file gets a throwaway stand-in so the server's own config check can still run.
   Exception: a METRICS_TOKEN given in the GitHub secrets (one repository secret, so the realm watch can read /api/metrics
   with the same value) is used and replaces the one on Fly.
   DATABASE_SSL follows DATABASE_CA_CERT: verify with the certificate, no-verify (still encrypted) without it.
   Prints names only on stderr, never values. */
import crypto = require('node:crypto');
import fs = require('node:fs');

const NAMES = ['PUBLIC_URL', 'DATABASE_URL', 'DATABASE_CA_CERT', 'SUPABASE_AUTH_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY',
  'CF_ORIGIN_SECRET', 'ALLOWED_ORIGINS', 'BETA_CODE', 'BETA_MAX_ACCOUNTS', 'GM_PASSWORD_HASH', 'GM_ACCOUNT_IDS', 'GM_ROLES', 'OAUTH_GOOGLE_ENABLED', 'OAUTH_APPLE_ENABLED', 'OAUTH_DISCORD_ENABLED',
  'PLAYER_ALERT_WEBHOOK', 'PLAYER_ALERT_MENTION', 'PLAYER_ALERT_SKIP', 'PLAYERS_PAGE_PASSWORD'];
const out = process.argv[2];
const hi = process.argv.indexOf('--have');
const have = new Set((hi > 0 ? process.argv[hi + 1] || '' : '').split(/\s+/).filter(Boolean));
if (!out || out.startsWith('--')) { console.error('usage: env-from-ci.ts <check-file> --have "<names>"'); process.exit(2); }

const vars: Record<string, string> = {};
for (const k of NAMES) { const v = (process.env[k] || '').trim(); if (v) vars[k] = v.replace(/\r\n/g, '\n'); }
vars.DATABASE_SSL = vars.DATABASE_CA_CERT ? 'verify' : 'no-verify';
const made: string[] = [];
const check: Record<string, string> = { ...vars };
for (const [k, gen] of [['SESSION_ENCRYPTION_KEY', () => crypto.randomBytes(32).toString('base64')], ['METRICS_TOKEN', () => crypto.randomBytes(24).toString('hex')]] as const) {
  const given = k === 'METRICS_TOKEN' ? (process.env.METRICS_TOKEN || '').trim() : '';
  if (given) { vars[k] = check[k] = given; continue; }   // from GitHub (realm watch reads the same secret)
  if (have.has(k)) { check[k] = gen(); continue; }   // stand-in for the check only; the app keeps its own
  vars[k] = check[k] = gen(); made.push(k);
}
const dotenv = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => v.includes('\n') ? `${k}="${v}"` : `${k}=${v}`).join('\n') + '\n';
fs.writeFileSync(out, dotenv(check), { mode: 0o600 });
for (const [k, v] of Object.entries(vars)) process.stdout.write(v.includes('\n') ? `${k}="""\n${v}\n"""\n` : `${k}=${v}\n`);
console.error(`from the GitHub environment: ${Object.keys(vars).filter(k => !made.includes(k)).sort().join(', ')}`);
if (made.length) console.error(`made once (random, stored only on Fly): ${made.join(', ')}`);
