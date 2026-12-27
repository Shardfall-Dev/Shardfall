/* Server configuration — environment only (see .env.example). Secrets never have defaults; a missing one stops the server at
   start-up with a clear message instead of running half-configured. */
import { captchaConfig, type CaptchaConfig } from '../auth/captcha';
import { betaConfig, type BetaConfig } from '../auth/beta';
import { guestConfig, type GuestConfig } from '../auth/guests';   // GUEST_PLAY, GUEST_MAX
import { playerAlertConfig, type PlayerAlertConfig } from '../ops/player-alerts';
import fs = require('node:fs');
import path = require('node:path');
import { parseGmHash, type GmHash } from '../gm/password';
import { parseGmRoles, type GmRole } from '../gm/roles';
import { parseThresholds, type Thresholds } from '../gm/watch';   // PL-03-06
import crypto = require('node:crypto');

export interface Config {
  env: 'development' | 'test' | 'production';
  host: string; port: number;
  publicUrl: URL;                       // where players reach the game (the API and the game page are served from here)
  allowedOrigins: Set<string>;          // exact origins allowed to call the API and open the WebSocket
  databaseUrl: string; databaseSsl: false | { rejectUnauthorized: boolean };
  authUrl: string;                      // Supabase Auth base, e.g. https://<ref>.supabase.co/auth/v1 (local: http://127.0.0.1:54321/auth/v1)
  authSecretKey: string | null;   // sb_secret_ key: lets the server forward the player's address (Sb-Forwarded-For)
  authAnonKey: string;                  // Supabase publishable / anon key (public by design; sent as the apikey header)
  authServiceKey: string | null;        // Supabase secret / service_role key — account deletion and unfinished sign-ups (auth/signup.ts); server side only
  sessionKey: Buffer;                   // 32 bytes: AES-256-GCM key for provider tokens and PKCE verifiers at rest
  cookieSecure: boolean; cookiePrefix: string;
  sessionTtlMs: number; sessionIdleMs: number; recoveryTtlMs: number; reauthWindowMs: number; providerRecheckMs: number; providerGraceMs: number;
  oauth: { google: boolean; apple: boolean; discord: boolean };
  captcha: CaptchaConfig | null;   // TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY: optional Cloudflare Turnstile on email sign-up/sign-in/reset (auth/captcha.ts)
  beta: BetaConfig | null;   // BETA_CODE + BETA_MAX_ACCOUNTS: closed beta, one shared sign-up code (auth/beta.ts); null: sign-up as always
  guest: GuestConfig | null;   // guest play (auth/guests.ts): null = off
  playersPassword: string | null;   // PLAYERS_PAGE_PASSWORD: the owner's own password for the live page (ops/live-page.ts); null: a made one
  playerAlerts: PlayerAlertConfig | null;   // PLAYER_ALERT_WEBHOOK: a Discord ping when somebody starts playing (ops/player-alerts.ts); null: off
  warband: boolean;   // WARBAND: the repeating realm event (server/src/world/warband.ts); off until the owner says so
  roadAftermath: boolean;   // ROAD_AFTERMATH: a robbery on the cart road leaves a scene and tracks (server/src/world/aftermath.ts)
  onlineOnly: boolean;   // ONLINE_ONLY (owner, 2026-12-16): the page this realm serves offers no single-player game
  characterPurgeDays: number;
  newCharactersPerDay: number;   // CHARACTERS_NEW_PER_DAY: how many characters an account may make on a realm in 24 hours, deleted ones counted; 0 is no limit
  serveGame: boolean; repoRoot: string;
  trustProxy: boolean | number | string;   // true: every hop; a number: that many proxy hops (Fly.io: 1); a string: trusted proxy addresses
  originSecret: string | null;   // CF_ORIGIN_SECRET: behind Cloudflare, only requests carrying it are served (ops/origin.ts), with the address Cloudflare states (ops/player-address.ts); adds Cloudflare's hop to a TRUST_PROXY count
  logLevel: string;
  metricsToken: string | null; metricsLogSeconds: number;   // GET /api/metrics bearer token (public aggregates when unset); seconds between 'server metrics' log lines (0 = off)
  rateLimit: { globalPerMin: number; authPerMin: number };
  authAnswerMs: number;   // sign-up and password reset are answered this long after they are asked, whatever the address (auth/even.ts); 0 (tests): when the work is done
  viewRadius: number;
  /* connection admission (MP-01-03, R-09): open sockets per account and per client address (the address Fastify reports, which
     honours TRUST_PROXY), every socket on this process, and how long a socket may stay open without a hello.
     reserved: of `total`, the places only a returning player (its character is still in the world) or a Game Master may take;
     reservedGm: of those, the ones only a Game Master may take */
  admission: { perAccount: number; perIp: number; total: number; reserved: number; reservedGm: number; helloMs: number };
  queue: { max: number; holdMs: number };   // the waiting line of a full realm (realtime/waitline.ts): people in it at most (0: no line), and how long a page that has gone quiet keeps its place
  /* D-05 (owner 2026-12-06, docs/server/LOGOUT.md): how long a character whose player left (or lost the connection) stays in the
     world, attackable, unless it rested safely (an inn out of combat, its own secure camp). 0 turns the rule off (only the short
     reconnect grace; sign-outs leave at once; another character of the account takes over): the server test suites use that */
  logoutLingerMs: number;
  tickStallExitMs: number;   // PL-03-02: stalled-tick watchdog, 0 = off
  shutdownGraceMs: number;
  startTown: string | null;   // every new character's town (owner, 2026-12-17: Abeerdoom); null only for the test suites, whose fixtures start where they say
  creatures: boolean; busyRespawn: boolean;
  dragons: boolean;   // DRAGONS: the wild dragons' lairs are filled (shared/dragons.js, docs/design/DRAGONS.md); off until their art is in
  npcCustody: boolean;   // NPC_CUSTODY: NPCs keep people's things as themselves (docs/server/NPC_CUSTODY.md); off by default
  roadRescue: boolean;   // ROAD_RESCUE: beasts and brigands can beat down the people on the roads, and a bandage helps them up (server/src/world/rescue.ts)
  roadWitness: boolean;   // ROAD_WITNESS: the people on the roads tell of what is really about them (server/src/world/witness.ts)
  hearthwake: 'auto' | 'on' | 'off';   // the Hearthwake winter event at start (shared/hearthwake.js): auto follows the calendar; a GM can change it live
  gm: { hash: GmHash | null; accounts: Set<string> | null; roles: Map<string, GmRole>; sessionMs: number; loginPerWindow: number; adminFreshMs: number; requireMfa: boolean };   // Game Master (v0.44): off unless GM_PASSWORD_HASH is set
  /* PL-03-06 (gm/watch.ts): the suspicious-activity limits (SUSPICION_THRESHOLDS, a host secret; secret false = the public
     development defaults) and the key addresses are hashed under (SUSPICION_ADDR_SECRET, else BANNER_ADDR_SECRET, else random) */
  suspicion: { table: Thresholds; secret: boolean; addrSecret: string };
}

export function findRepoRoot(from = __dirname): string {
  let d = from;
  for (let i = 0; i < 8; i++) { if (fs.existsSync(path.join(d, 'build.sh')) && fs.existsSync(path.join(d, 'src', 'creation.js'))) return d; d = path.dirname(d); }
  throw new Error('cannot find the Shardfall repository root (build.sh) above ' + from);
}

const bool = (v: string | undefined, dflt: boolean) => v === undefined || v === '' ? dflt : /^(1|true|yes|on)$/i.test(v);
const num = (v: string | undefined, dflt: number, min: number, max: number, name: string) => {
  if (v === undefined || v === '') return dflt; const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be a number from ${min} to ${max}`); return n;
};

/* the places on this process and how many of them are kept (Config.admission). Unset, a small process keeps fewer (a tenth) */
function places(e: NodeJS.ProcessEnv) {
  const total = num(e.WS_MAX_CONNECTIONS, 2000, 1, 1000000, 'WS_MAX_CONNECTIONS');
  const reserved = Math.floor(num(e.WS_RESERVED_PLACES, Math.min(12, Math.floor(total / 10)), 0, total - 1, 'WS_RESERVED_PLACES'));
  return { total, reserved, reservedGm: Math.floor(num(e.WS_RESERVED_GM, Math.min(2, reserved), 0, reserved, 'WS_RESERVED_GM')) };
}

/* the live page's password (docs/server/LIVE_PAGE.md). Too short a one is not used, and never stops the server */
function playersPassword(e: NodeJS.ProcessEnv): string | null {
  const p = (e.PLAYERS_PAGE_PASSWORD || '').trim(); if (!p) return null; if (p.replace(/[\s-]/g, '').length >= 8) return p;
  console.error('Anniabreen Online server: PLAYERS_PAGE_PASSWORD needs 8 characters or more; the made one is used'); return null;
}

export function loadConfig(e: NodeJS.ProcessEnv = process.env): Config {
  const missing: string[] = []; const need = (k: string) => { const v = e[k]; if (!v) missing.push(k); return v || ''; };
  const env = (e.NODE_ENV === 'production' ? 'production' : e.NODE_ENV === 'test' ? 'test' : 'development') as Config['env'];
  const publicUrlRaw = need('PUBLIC_URL'); const databaseUrl = need('DATABASE_URL'); const authUrl = need('SUPABASE_AUTH_URL');
  const authAnonKey = need('SUPABASE_ANON_KEY'); const keyB64 = need('SESSION_ENCRYPTION_KEY');
  if (missing.length) throw new Error('missing required environment variables: ' + missing.join(', ') + ' (see .env.example)');
  let publicUrl: URL; try { publicUrl = new URL(publicUrlRaw); } catch { throw new Error('PUBLIC_URL is not a URL'); }
  const sessionKey = Buffer.from(keyB64, 'base64');
  if (sessionKey.length !== 32) throw new Error('SESSION_ENCRYPTION_KEY must be 32 random bytes, base64 (openssl rand -base64 32)');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(publicUrl.hostname);
  if (env === 'production' && publicUrl.protocol !== 'https:') throw new Error('PUBLIC_URL must be https in production');
  // Secure cookies everywhere except plain-http localhost development (browsers drop Secure cookies on http)
  const cookieSecure = bool(e.COOKIE_SECURE, publicUrl.protocol === 'https:');
  if (env === 'production' && !cookieSecure) throw new Error('COOKIE_SECURE cannot be off in production');
  if (!cookieSecure && !local) throw new Error('COOKIE_SECURE=false is only allowed for a localhost PUBLIC_URL');
  const origins = new Set<string>([publicUrl.origin]);
  for (const o of (e.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)) { try { origins.add(new URL(o).origin); } catch { throw new Error('ALLOWED_ORIGINS has a bad origin: ' + o); } }
  const sslMode = (e.DATABASE_SSL || (local ? 'off' : 'verify')).toLowerCase();
  const databaseSsl = sslMode === 'off' ? false : { rejectUnauthorized: sslMode !== 'no-verify' };
  const H = 3600_000;
  const authSecretKey = (e.SUPABASE_SECRET_KEY || '').trim() || null;
  if (authSecretKey && !authSecretKey.startsWith('sb_secret_')) throw new Error('SUPABASE_SECRET_KEY must be a new secret key (sb_secret_…, Project Settings → API Keys); the legacy service_role key cannot forward addresses');
  const originSecret = (e.CF_ORIGIN_SECRET || '').trim() || null;
  if (originSecret && originSecret.length < 24) throw new Error('CF_ORIGIN_SECRET must be at least 24 characters (a password-manager generated string)');
  if (originSecret && e.TRUST_PROXY && !/^\d+$/.test(e.TRUST_PROXY)) throw new Error('CF_ORIGIN_SECRET needs TRUST_PROXY as a hop count (Fly.io: 1)');
  // Game Master: only a salted scrypt hash is ever configured (npm run gm:hash); a malformed one stops the server rather than
  // silently disabling or weakening the check. GM_ACCOUNT_IDS (optional) limits who may use it to those account UUIDs.
  const gmRaw = (e.GM_PASSWORD_HASH || '').trim(); const gmHash = gmRaw ? parseGmHash(gmRaw) : null;
  if (gmRaw && !gmHash) throw new Error('GM_PASSWORD_HASH is not a valid hash — make one with: npm run gm:hash (never put the password itself here)');
  const gmIds = (e.GM_ACCOUNT_IDS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  for (const id of gmIds) if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error('GM_ACCOUNT_IDS has a value that is not an account UUID: ' + id);
  // MP-01-05: on a real host (production and staging both run NODE_ENV=production) a GM password alone is not enough: without
  // an account allow-list any signed-in account could try it. Refuse to start rather than enable GM for everyone.
  // MP-09-02: roles (gm/roles.ts). An account named in GM_ROLES is allowed as well; the allow-list is both lists together.
  const gmRoles = parseGmRoles(e.GM_ROLES);
  for (const id of gmRoles.keys()) if (!gmIds.includes(id)) gmIds.push(id);
  // PL-11-02: GM powers need the session at Supabase assurance level aal2 (a verified authenticator code). Always on in production
  // (staging too): turning it off there stops the server rather than quietly weakening GM sign-in. Development and tests may choose.
  const gmMfa = bool(e.GM_REQUIRE_MFA, env === 'production');
  const susp = parseThresholds(e.SUSPICION_THRESHOLDS);   // PL-03-06: throws on a malformed table
  if (env === 'production' && !gmMfa) throw new Error('GM_REQUIRE_MFA cannot be off in production: Game Masters must sign in with an authenticator code');
  if (env === 'production' && gmHash && !gmIds.length) throw new Error('GM_PASSWORD_HASH is set but GM_ACCOUNT_IDS is not — in production the Game Master must be limited to named accounts (comma-separated account UUIDs); unset GM_PASSWORD_HASH to keep GM off');
  return {
    env, host: e.HOST || (env === 'production' ? '0.0.0.0' : '127.0.0.1'), port: num(e.PORT, 8787, 1, 65535, 'PORT'),
    publicUrl, allowedOrigins: origins, databaseUrl, databaseSsl,
    authUrl: authUrl.replace(/\/+$/, ''), authAnonKey, authServiceKey: e.SUPABASE_SERVICE_ROLE_KEY || null, sessionKey,
    authSecretKey,   // SUPABASE_SECRET_KEY (optional): forwards each player's address to Supabase Auth (auth/supabase.ts)
    cookieSecure, cookiePrefix: cookieSecure ? '__Host-' : '',
    sessionTtlMs: num(e.SESSION_TTL_HOURS, 720, 1, 24 * 90, 'SESSION_TTL_HOURS') * H,
    sessionIdleMs: num(e.SESSION_IDLE_HOURS, 168, 1, 24 * 90, 'SESSION_IDLE_HOURS') * H,
    recoveryTtlMs: 30 * 60_000,
    reauthWindowMs: num(e.REAUTH_WINDOW_MINUTES, 10, 1, 60, 'REAUTH_WINDOW_MINUTES') * 60_000,
    providerRecheckMs: num(e.PROVIDER_RECHECK_MINUTES, 10, 0, 1440, 'PROVIDER_RECHECK_MINUTES') * 60_000,
    providerGraceMs: 60 * 60_000,
    oauth: { google: bool(e.OAUTH_GOOGLE_ENABLED, false), apple: bool(e.OAUTH_APPLE_ENABLED, false), discord: bool(e.OAUTH_DISCORD_ENABLED, false) },
    captcha: captchaConfig(e),   // anticheat audit 2026-12-18: off unless both Turnstile keys are set
    beta: betaConfig(e),
    guest: guestConfig(e),
    onlineOnly: bool(e.ONLINE_ONLY, false),
    playerAlerts: playerAlertConfig(e),
    playersPassword: playersPassword(e),
    roadAftermath: bool(e.ROAD_AFTERMATH, true),
    warband: bool(e.WARBAND, false),
    characterPurgeDays: num(e.CHARACTER_PURGE_DAYS, 7, 0, 90, 'CHARACTER_PURGE_DAYS'),
    newCharactersPerDay: num(e.CHARACTERS_NEW_PER_DAY, 8, 0, 1000, 'CHARACTERS_NEW_PER_DAY'),
    serveGame: bool(e.SERVE_GAME, true), repoRoot: findRepoRoot(),
    /* a hop count is the safe setting behind one proxy that appends the client's address (Fly.io): `true` trusts the
       left-most X-Forwarded-For entry, which the client itself can write, so per-address limits could be dodged */
    /* Behind Cloudflare (CF_ORIGIN_SECRET set) the player's address is the one Cloudflare states (ops/player-address.ts). The hop
       count, one more for Cloudflare, is only the fallback for a request without that header, and it is right only where the
       host's proxy appends to X-Forwarded-For; behind Fly.io it gives Cloudflare's address. */
    trustProxy: (() => { const t = e.TRUST_PROXY ? (/^true$/i.test(e.TRUST_PROXY) ? true : /^\d+$/.test(e.TRUST_PROXY) ? num(e.TRUST_PROXY, 1, 1, 10, 'TRUST_PROXY') : e.TRUST_PROXY) : false;
      return originSecret && typeof t === 'number' ? t + 1 : t; })(),
    originSecret,
    logLevel: e.LOG_LEVEL || (env === 'test' ? 'warn' : 'info'),
    metricsToken: e.METRICS_TOKEN || null, metricsLogSeconds: num(e.METRICS_LOG_SECONDS, env === 'test' ? 0 : 60, 0, 3600, 'METRICS_LOG_SECONDS'),
    viewRadius: num(e.WORLD_VIEW_RADIUS, 40, 2, 200, 'WORLD_VIEW_RADIUS'),
    admission: { perAccount: num(e.WS_MAX_PER_ACCOUNT, 3, 1, 100, 'WS_MAX_PER_ACCOUNT'), perIp: num(e.WS_MAX_PER_IP, 30, 1, 100000, 'WS_MAX_PER_IP'),
      ...places(e), helloMs: num(e.WS_HELLO_SECONDS, 10, 1, 300, 'WS_HELLO_SECONDS') * 1000 },
    queue: { max: num(e.WS_LINE_MAX, 5000, 0, 100000, 'WS_LINE_MAX'), holdMs: num(e.WS_LINE_HOLD_SECONDS, 180, 10, 3600, 'WS_LINE_HOLD_SECONDS') * 1000 },
    tickStallExitMs: num(e.TICK_STALL_EXIT_SECONDS, env === 'test' ? 0 : 60, 0, 3600, 'TICK_STALL_EXIT_SECONDS') * 1000,   // PL-03-02 watchdog (ops/watchdog.ts); 0 = off
    logoutLingerMs: num(e.LOGOUT_LINGER_SECONDS, 300, 0, 3600, 'LOGOUT_LINGER_SECONDS') * 1000,
    shutdownGraceMs: num(e.SHUTDOWN_GRACE_SECONDS, 25, 1, 3600, 'SHUTDOWN_GRACE_SECONDS') * 1000,   // keep under the host's kill_timeout (30 s on Fly)
    startTown: (() => { const v = (e.START_TOWN || 'abeerdoom').toLowerCase(); if (v === 'chosen') { if (env !== 'test') throw new Error('START_TOWN=chosen is for the test suites only'); return null; } if (v !== 'abeerdoom') throw new Error('START_TOWN must be abeerdoom'); return v; })(),
    roadRescue: bool(e.ROAD_RESCUE, false),
    roadWitness: bool(e.ROAD_WITNESS, false),
    hearthwake: (() => { const v = (e.HEARTHWAKE || 'auto').toLowerCase(); if (v !== 'auto' && v !== 'on' && v !== 'off') throw new Error('HEARTHWAKE must be auto, on or off'); return v as 'auto' | 'on' | 'off'; })(),
    busyRespawn: bool(e.BUSY_RESPAWN, false),   // PL-07-01: creatures come back sooner where many hunt (world/respawn.ts); off until the owner says so
    dragons: bool(e.DRAGONS, false),
    npcCustody: bool(e.NPC_CUSTODY, false),
    creatures: bool(e.WORLD_CREATURES, true),   // Server Creatures v1: the world's wildlife and monsters (off only for diagnosis)
    authAnswerMs: num(e.AUTH_ANSWER_MS, 2000, e.NODE_ENV === 'production' ? 1000 : 0, 10_000, 'AUTH_ANSWER_MS'),
    rateLimit: { globalPerMin: num(e.RATE_LIMIT_PER_MINUTE, 300, 10, 100000, 'RATE_LIMIT_PER_MINUTE'), authPerMin: num(e.AUTH_RATE_LIMIT_PER_MINUTE, 10, 1, 10000, 'AUTH_RATE_LIMIT_PER_MINUTE') },
    gm: { hash: gmHash, accounts: gmIds.length ? new Set(gmIds) : null, roles: gmRoles,
      adminFreshMs: num(e.GM_ADMIN_FRESH_MINUTES, 15, 1, 24 * 60, 'GM_ADMIN_FRESH_MINUTES') * 60_000, sessionMs: num(e.GM_SESSION_MINUTES, 120, 5, 24 * 60, 'GM_SESSION_MINUTES') * 60_000,
      loginPerWindow: num(e.GM_LOGIN_ATTEMPTS_PER_15_MINUTES, 5, 1, 1000, 'GM_LOGIN_ATTEMPTS_PER_15_MINUTES'), requireMfa: gmMfa },
    suspicion: { table: susp.table, secret: susp.secret, addrSecret: e.SUSPICION_ADDR_SECRET || e.BANNER_ADDR_SECRET || crypto.randomBytes(32).toString('hex') },
  };
}
