/* Checks a deploy secrets file before it goes to Fly.io: node --import tsx server/deploy/check-env.ts server/deploy/.env.production
   It runs the server's own loadConfig on the file (with fly.toml's fixed [env]), so anything the server would refuse at start
   is refused here, and adds the hosting mistakes the server cannot see: the Supabase transaction pooler, http URLs, a
   verified Supabase connection without its CA, placeholders left in. Prints names only, never values. Exit 1 on any error. */
import fs = require('node:fs');
import util = require('node:util');
import { loadConfig } from '../src/config';

const flyImport = process.argv.includes('--fly-import');   // after the checks pass, print the file as `fly secrets import` reads it
const file = process.argv.slice(2).find(a => !a.startsWith('--'));
if (!file || !fs.existsSync(file)) { console.error('usage: check-env.ts <secrets file>   (copy server/deploy/secrets.example.env)'); process.exit(2); }
const vars = util.parseEnv(fs.readFileSync(file, 'utf8')) as Record<string, string>;
const errors: string[] = [], warnings: string[] = [];
const FIXED = ['NODE_ENV', 'HOST', 'PORT', 'TRUST_PROXY'];   // set in fly.*.toml [env]; a secret of the same name would win there
for (const k of FIXED) if (k in vars) errors.push(`${k} is set in fly.toml [env]; remove it from the secrets file`);
for (const [k, v] of Object.entries(vars)) if (/^(replace|your|todo|xxx|<)/i.test(v) || /replace-with|your-domain/i.test(v) || v.includes('<project-ref>')) errors.push(`${k} still holds the template's placeholder`);
try { loadConfig({ ...vars, NODE_ENV: 'production', HOST: '0.0.0.0', PORT: '8787', TRUST_PROXY: '1' }); }
catch (e) { errors.push('the server would refuse to start: ' + (e as Error).message); }
const db = vars.DATABASE_URL || '';
let dbUrl: URL | null = null; try { dbUrl = new URL(db); } catch { /* reported by loadConfig */ }
if (dbUrl) {
  if (dbUrl.port === '6543') errors.push('DATABASE_URL uses port 6543 (Supabase transaction pooler); use the session pooler or direct connection on 5432');
  const ssl = (vars.DATABASE_SSL || 'verify').toLowerCase();
  if (/supabase\.(co|com)$/.test(dbUrl.hostname) && ssl === 'verify' && !vars.DATABASE_CA_CERT) errors.push('DATABASE_SSL=verify against Supabase needs DATABASE_CA_CERT (the PEM from Database → SSL Configuration), or set DATABASE_SSL=no-verify');
  if (ssl === 'no-verify') warnings.push('DATABASE_SSL=no-verify: the connection is encrypted but the server is not checked; prefer DATABASE_CA_CERT');
  if (ssl === 'off') errors.push('DATABASE_SSL=off on a hosted database sends the password in the clear');
}
if (vars.DATABASE_CA_CERT && !/-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/.test(vars.DATABASE_CA_CERT)) errors.push('DATABASE_CA_CERT is not a PEM certificate (keep the BEGIN/END lines; quote the value across lines)');
if (!vars.SUPABASE_SERVICE_ROLE_KEY) warnings.push('SUPABASE_SERVICE_ROLE_KEY is empty: players cannot delete their accounts, and sign-up does not settle unfinished earlier sign-ups (Supabase → Project Settings → API keys → secret / service_role)');
if (!vars.SUPABASE_SECRET_KEY) warnings.push('SUPABASE_SECRET_KEY is empty: Supabase Auth counts every player as this server\'s one address (sign-ins 30 per 5 min realm-wide unless the limits are raised)');
if (!vars.METRICS_TOKEN) warnings.push('METRICS_TOKEN is empty: /api/metrics is public (aggregates only)');
if (!vars.GM_PASSWORD_HASH) warnings.push('GM_PASSWORD_HASH is empty: the Game Master is off');
if (vars.PUBLIC_URL && dbUrl && vars.SUPABASE_AUTH_URL && !vars.SUPABASE_AUTH_URL.startsWith('https://')) errors.push('SUPABASE_AUTH_URL must be https');
warnings.push(vars.BETA_CODE?.trim().toLowerCase() === 'open' ? `beta with no code: anyone can make an account, at most ${vars.BETA_MAX_ACCOUNTS || 50}` : vars.BETA_CODE ? `closed beta: new accounts need the code, at most ${vars.BETA_MAX_ACCOUNTS || 50}` : vars.BETA_MAX_ACCOUNTS ? 'closed beta without a BETA_CODE: nobody can make a new account' : 'BETA_CODE is empty: anyone can make an account');
const say = flyImport ? console.error : console.log;   // stdout carries only the import text in that mode
say(`${file}: ${Object.keys(vars).length} variables (${Object.keys(vars).sort().join(', ')})`);
for (const w of warnings) say('warning: ' + w);
for (const e of errors) console.error('ERROR: ' + e);
if (errors.length) process.exit(1);
say('ok: the server would start with these settings');
if (flyImport) for (const [k, v] of Object.entries(vars)) if (v !== "") process.stdout.write(v.includes('\n') ? `${k}="""\n${v}\n"""\n` : `${k}=${v}\n`);   // fly's multi-line form
