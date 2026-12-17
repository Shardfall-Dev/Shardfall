/* PL-04: which hosted realms the load runner (tests/server/load/soak.ts) may play. Staging only, by name; production never.
   Pure, so tests/server/unit/load-guard.test.ts checks it without a network. The runner also refuses, at run time, a realm with
   more than LOAD_MAX_PLAYER_CHARACTERS characters that are not bots and a database whose sessions the server does not accept. */
import fs = require('node:fs');
import path = require('node:path');

/* the only hosted realms the runner plays: the staging realm's Fly host (launch masterplan PL-04) */
export const STAGING_HOSTS = ['anniabreen-test.fly.dev'];
/* refused whatever the lists say: the production Fly app (server/deploy/fly.production.toml) */
export function productionHosts(root = path.join(__dirname, '../../..')) {
  const out = new Set<string>();
  try { const m = /^app\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(root, 'server/deploy/fly.production.toml'), 'utf8')); if (m) out.add(m[1] + '.fly.dev'); } catch { /* none */ }
  return out;
}
/* why a hosted run must not start, or null (pure; tests/server/unit/load-guard.test.ts) */
export function refuseHosted(serverUrl: string, env: NodeJS.ProcessEnv, prod = productionHosts()): string | null {
  let u: URL; try { u = new URL(serverUrl); } catch { return 'SERVER_URL is not a URL'; }
  const host = u.hostname.toLowerCase();
  if (env.LOAD_TARGET !== 'staging') return 'a hosted load run needs LOAD_TARGET=staging (production is never load tested)';
  if (/prod/i.test(String(env.LOAD_ENVIRONMENT || ''))) return 'this job runs in a production environment';
  if (u.protocol !== 'https:') return 'a hosted realm is reached over https';
  if (prod.has(host) || /^(play|www)\./.test(host) || /(^|[.-])(prod|production|live)([.-]|$)/.test(host)) return `${host} is a production host: the load runner never plays production`;
  const allowed = [...STAGING_HOSTS, ...String(env.LOAD_STAGING_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean)];
  if (!allowed.includes(host)) return `${host} is not a staging realm the load runner may play (${allowed.join(', ')}; add one with LOAD_STAGING_HOSTS)`;
  if (!env.DATABASE_URL || !env.SESSION_ENCRYPTION_KEY) return "a hosted run needs the realm's DATABASE_URL and SESSION_ENCRYPTION_KEY";
  return null;
}
