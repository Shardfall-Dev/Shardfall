/* buildApp(cfg): the whole server as one Fastify instance (tests build it on a random port; index.ts listens). */
import fs = require('node:fs');
import os = require('node:os');
import zlib = require('node:zlib');
import { pipeline } from 'node:stream';
import crypto = require('node:crypto');
import path = require('node:path');
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { rateKey } from './ops/addr';
import fastifyStatic from '@fastify/static';
import { fastifyTrustProxy } from './config/trust-proxy';
import websocket from '@fastify/websocket';
import type { Config } from './config';
import { createPool, type Db } from './db/pool';
import { SupabaseAuth, AuthError } from './auth/supabase';
import { Sessions } from './auth/sessions';
import { makeGuards, HttpError } from './auth/guard';
import { registerAuthRoutes } from './auth/routes';
import { Captcha } from './auth/captcha';
import { registerAccountRoutes } from './accounts/routes';
import { Characters } from './characters/service';
import { registerCharacterRoutes } from './characters/routes';
import { World } from './world/world';
import { loadTerrain } from './world/terrain';
import { loadEconomy } from './world/economy';
import { loadResources } from './world/gather';
import { loadTownsfolk } from './world/townsfolk';
import { loadPopulation, worldClock } from './world/creatures';
import { Gateway } from './realtime/gateway';
import { registerLineRoutes } from './realtime/line';
import { Living } from './world/living';
import { PgWorldStore } from './world/store';
import { PgHouseStore, loadHousingMask } from './world/housing';   // MP-08h-02
import { auditGround } from './world/ground';
import { NpcCustody } from './world/custody';
import { Ledger, openRealm, goldIn } from './world/ledger';
import { countUltras } from './world/rarefinds';
import { registerGmRoutes } from './gm/routes';
import { createWatch, purgeSuspicions } from './gm/suspicions';   // PL-03-06
import { journalGains } from './gm/watch';
import { installOriginLock } from './ops/origin';
import { installPlayerAddress, requestLog } from './ops/player-address';
import { HelpPages } from './gm/pages';   // MP-08d
import { GuideBook } from './gm/guides';   // UOR-9c
import { loadRelease, checkSchema } from './release';
import P = require('../../shared/protocol');
import adapter = require('../../shared/game-rules-adapter');

export interface App { app: FastifyInstance; cfg: Config; db: Db; sessions: Sessions; chars: Characters; gateway: Gateway; world: World; living: Living | null; captcha: Captcha; close(): Promise<void> }

/* the newest committed browser build (Shardfall_vX.Y[.Z].html), the same file GitHub Pages publishes */
export function latestBuild(root: string): string | null {
  const v = (f: string) => f.replace(/^Shardfall_v|\.html$/g, '').split('.').map(Number);
  const files = fs.readdirSync(root).filter(f => /^Shardfall_v\d+(\.\d+)+\.html$/.test(f))
    .sort((a, b) => { const x = v(a), y = v(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; });
  return files.length ? files[files.length - 1] : null;
}

/* The game page is one file of about 48 MB. Sent as it is, with "no-cache" and nothing to compare, every visit and every reload
   downloaded all of it again: about 20 s of dark screen at 20 Mbit/s (closed beta review, 2026-12-23). So the page carries an
   ETag (the build's name, size and date) and an unchanged page is answered with 304, and it is gzipped once into the temp folder
   (about 34 MB, made in the background on the first visit and found again by later processes; until it exists the plain file
   goes out). */
export function gamePage(html: string, build: string, warn: (m: string) => void = () => {}) {
  const st = fs.statSync(html), tag = `${build.replace(/[^\w.]/g, '')}-${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}`;
  const file = path.join(os.tmpdir(), `sf-page-${tag}.html.gz`); let size = 0, making = false;
  const ready = () => { if (!size) { try { size = fs.statSync(file).size; } catch { /* not made yet */ } } return size > 0; };
  const make = () => {
    if (making) return; making = true; const part = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.part`;
    pipeline(fs.createReadStream(html), zlib.createGzip({ level: 6 }), fs.createWriteStream(part), err => {
      if (err) { warn('the game page could not be compressed: ' + err.message); fs.rm(part, { force: true }, () => {}); making = false; return; }
      fs.rename(part, file, e => { if (e) { warn('the compressed game page could not be kept: ' + e.message); fs.rm(part, { force: true }, () => {}); } making = false; });   // whole or not at all
    });
  };
  return {
    tag, size: st.size,
    /* a weak ETag, the same for the plain and the gzipped page (the same page, not the same bytes). Cloudflare stands in front
       and compresses the page again (br): it drops a strong ETag when it does, and reloads downloaded everything again (seen on
       the test realm, 2026-12-23); a weak one it passes on */
    etag: `W/"${tag}"`,
    gzip(): { file: string; size: number } | null { if (ready()) return { file, size }; make(); return null; },
    same(inm: unknown) { return typeof inm === 'string' && inm.split(',').some(t => { const v = t.trim().replace(/^W\//, ''); return v === `"${tag}"` || v === `"${tag}-gz"`; }); },
  };
}

export async function buildApp(cfg: Config, opts: { db?: Db } = {}): Promise<App> {
  const app = Fastify({
    logger: { level: cfg.logLevel, serializers: { req: requestLog(cfg.originSecret) }, redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]', 'req.headers["x-origin-secret"]', 'res.headers["set-cookie"]', '*.password', '*.access_token', '*.refresh_token'], censor: '[redacted]' } },
    trustProxy: fastifyTrustProxy(cfg.trustProxy), bodyLimit: 32 * 1024, disableRequestLogging: false,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false, useDefaults: false, allErrors: false } },
  });
  const db = opts.db || createPool(cfg);
  const rules = adapter.load();
  /* release compatibility (MP-01-02): the manifest must describe the files this server runs and the database must carry its
     newest migration; a production server that cannot say what it is does not start, elsewhere it is logged */
  const release = loadRelease(cfg.repoRoot);
  const schemaProblem = await checkSchema(db, release);
  if (schemaProblem) release.problems.push(schemaProblem);
  if (release.problems.length) {
    if (cfg.env === 'production') { if (!opts.db) await db.end().catch(() => {}); throw new Error('release manifest: ' + release.problems.join('; ')); }
    app.log.warn({ problems: release.problems }, 'release manifest is stale');
  }
  const auth = new SupabaseAuth(cfg.authUrl, cfg.authAnonKey, cfg.authServiceKey, 10_000, cfg.authSecretKey);
  const sessions = new Sessions(db, cfg, auth);
  const guards = makeGuards(cfg, sessions);
  const chars = new Characters(db, rules, cfg.characterPurgeDays, cfg.startTown);
  const terrain = loadTerrain(cfg.repoRoot); const sim = adapter.loadSim();
  const world = new World(terrain, { viewRadius: cfg.viewRadius, creatures: cfg.creatures ? { data: loadPopulation(cfg.repoRoot, terrain, cfg.dragons), sim, clock: worldClock(sim), busyRespawn: cfg.busyRespawn } : null,
    combat: cfg.creatures ? { SF: rules.SF } : null, economy: cfg.creatures ? loadEconomy(cfg.repoRoot, terrain.hash) : null, resources: cfg.creatures ? loadResources(cfg.repoRoot, terrain.hash) : null,
    townsfolk: cfg.creatures ? loadTownsfolk(cfg.repoRoot, terrain.hash) : null });   // MP-04-02
  world.rescueOn = cfg.roadRescue;   // ROAD_RESCUE (docs/server/ROAD_RESCUE.md)
  world.setHearthwake(cfg.hearthwake);   // the Hearthwake winter event's mode at start (shared/hearthwake.js)
  world.aftermathOn = cfg.roadAftermath;   // ROAD_AFTERMATH (docs/server/ROAD_AFTERMATH.md)
  world.metrics.watchDb(db);   // MP-03-02: every query, from the boot reads on, is timed
  const gateway = new Gateway(cfg, sessions, chars, world, app.log, release);
  /* PL-03-06: the suspicious-activity log (gm/watch.ts): it only counts and writes flags for moderators; it never acts */
  const watch = createWatch(cfg, db, app.log); world.watch = watch; gateway.watch = watch;
  /* Server Living World step 1 (docs/server/LIVING_WORLD.md): every realm that is not offline is made now, before any
     character joins, and restored from game.world_state. If its rows cannot be read the server does not start: a saved
     world is never replaced by a fresh one because the database was away. */
  let living: Living | null = null, ledger: Ledger | null = null;
  if (cfg.creatures) {
    living = new Living(world, new PgWorldStore(db), { log: (level, msg, extra) => app.log[level](extra || {}, 'living world: ' + msg),
      queue: job => gateway.enqueue(job) });   // MP-02-02: the world's saves and the characters' saves share one ordered queue
    /* MP-02-04: the economy journal, written with the characters' items and with the ground (server/src/world/ledger.ts) */
    ledger = new Ledger(); world.ledger = ledger; living.ledger = ledger; gateway.attachLedger(ledger);
    ledger.observe = e => {   // PL-03-06: gold and item gains, trades and vendor deals, from the journal's character rows
      for (const [cid, g] of journalGains(e)) {
        const who = { accountId: world.actors.get(cid)?.accountId ?? null, characterId: cid };
        if (g.gold) watch.note('gold_gain', cid, g.gold, who, { op: e.op, category: e.category });
        if (g.items) watch.note('item_gain', cid, g.items, who, { op: e.op });
        if (g.deal) watch.note('trade_churn', cid, 1, who, { op: e.op });
      }
    };
    try {
      const realms = (await db.query(`select id from game.realms where status <> 'offline' order by sort, id`)).rows.map((r: any) => r.id as string);
      await living.boot(realms);
      const twice = await auditGround(world, db);   // MP-02-02: nothing lies on the ground that a character also holds
      if (twice) app.log.error({ items: twice }, 'living world: items found both on the ground and with a character; the ground copies were removed');
      /* what NPCs hold as itself (docs/server/NPC_CUSTODY.md), whether they may take more or not: the ground's copy of it goes */
      const custody = new NpcCustody(db, { enabled: cfg.npcCustody });
      for (const realmId of living.realms.keys()) {
        const held = await custody.held(realmId); if (!Object.keys(held.holds).length) continue;
        const a = await custody.audit(living.fenceFor(realmId)!); world.forgetGroundItems(new Set(a.ground)); world.npcs.load(realmId, held);
        if (a.ground.length || a.character.length) app.log.error({ realm: realmId, ...a }, 'items an NPC holds were found elsewhere too: the ground copies were removed; those also with a character were left for a person to decide');
      }
      gateway.attachCustody(custody);
      /* MP-02-04: each realm's journal opens once (the gold that existed before it) and its ground is reconciled with what was
         restored, before anyone joins */
      for (const realmId of living.realms.keys()) {
        let ground = 0; for (const r of world.remains.values()) if (r.realmId === realmId) ground += goldIn(r.cont.items);
        const o = await openRealm(db, ledger, living.fenceFor(realmId)!, ground);
        if (world.raresOn) world.rares.restore(realmId, await countUltras(db, realmId));   // the realm's ultra rare finds so far, for their numbers
        if (o.opened !== undefined) app.log.info({ realm: realmId, gold: o.opened }, 'economy journal opened');
        if (o.reconciled !== undefined) app.log.warn({ realm: realmId, gold: o.reconciled }, 'economy journal: the restored ground differs from the journal (world-owned remains not saved before a stop, or decayed on restore); reconciled');
      }
      /* MP-08h-02: player houses, with the housing mask they were placed by, loaded for every realm before anyone joins */
      const houses = new PgHouseStore(db); world.attachHousing(loadHousingMask(cfg.repoRoot, terrain.hash), houses); gateway.attachHouses(houses);
      for (const realmId of living.realms.keys()) {
        const r = await world.loadHouses(realmId);
        app.log.info({ realm: realmId, houses: r.loaded }, 'houses loaded');
        if (r.skipped.length) app.log.error({ realm: realmId, skipped: r.skipped.slice(0, 20), count: r.skipped.length }, 'houses that no longer fit the rules were not served (left in the database for a GM)');
      }
      gateway.startHousePass();   // MP-08h-05: the houses' hourly upkeep pass
      gateway.attachLiving(living);   // MP-02-01: character and item writes carry the realm's epoch; a replaced process stops serving
    } catch (e) {
      if (!opts.db) await db.end().catch(() => {});
      throw new Error('the living world could not be restored (' + (e as Error).message + '). Is the database reachable and migrated (npm run migrate)?');
    }
  }

  installPlayerAddress(app, cfg.originSecret);   // first of all hooks: everything after it reads the player's address in req.ip
  /* before every hook that can refuse a request: the plugin closes the socket of a refused upgrade only if its own hook ran first */
  await app.register(websocket, { options: { maxPayload: P.MAX_MESSAGE_BYTES } });
  installOriginLock(app, cfg.originSecret);   // before the rate limit: requests that skipped Cloudflare cost nothing
  await app.register(cookie);
  // the API and the WebSocket upgrade are rate limited, per client address (an IPv6 one by its /64: anticheat audit O-04); the game page and its ~250 audio files are not (one page load would
  // otherwise use up a player's budget)
  await app.register(rateLimit, { global: true, max: cfg.rateLimit.globalPerMin, timeWindow: '1 minute', keyGenerator: rateKey, allowList: (req: any) => !(req.url.startsWith('/api/') || req.url.startsWith('/ws')) });

  // security headers for everything this server returns (the game page itself needs inline scripts and data: images)
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff'); reply.header('referrer-policy', 'same-origin'); reply.header('x-frame-options', 'DENY');
    reply.header('cross-origin-opener-policy', 'same-origin');
    if (cfg.cookieSecure) reply.header('strict-transport-security', 'max-age=31536000');
    if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
    return payload;
  });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: (err as any).details } });
    if (err instanceof AuthError && err.status === 403 && /^account_/.test(err.code)) return reply.code(403).send({ error: { code: err.code, message: err.code === 'account_banned' || err.code === 'account_suspended' ? err.message : 'This account cannot sign in.' } });   // PL-11-01: a ban or suspension says why
    if (err.validation) return reply.code(400).send({ error: { code: 'bad_request', message: 'The request is not valid.', details: err.validation.slice(0, 5).map((v: any) => ({ path: v.instancePath, message: v.message })) } });
    if (err.statusCode === 429) return reply.code(429).send({ error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: { code: 'bad_request', message: 'The request is not valid.' } });
    req.log.error({ err: { message: err.message, code: err.code } }, 'request failed');
    return reply.code(500).send({ error: { code: 'server_error', message: 'Something went wrong on the server.' } });
  });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: { code: 'not_found', message: 'Not found.' } }));

  /* MP-02-01: a replaced process changes nothing more over HTTP either (character create/delete/restore, account changes) */
  app.addHook('preHandler', async (req, reply) => {
    if (living && living.stats.fenced && req.method !== 'GET' && req.method !== 'HEAD' && req.url.startsWith('/api/')) return reply.code(503).send({ error: { code: 'try_later', message: 'The server is moving. Try again in a moment.' } });
  });
  const endSessions = (ids: string[]) => gateway.closeSessions(ids);
  const captcha = new Captcha(cfg.captcha);   // anticheat audit 2026-12-18: optional Cloudflare Turnstile (off without its keys)
  registerAuthRoutes(app, cfg, db, sessions, guards, endSessions, watch, captcha);
  registerAccountRoutes(app, cfg, db, sessions, guards, endSessions, id => gateway.closeAccount(id));
  chars.sworn = id => world.bannerHolds(id);   // BW-03: a sworn character is not deleted
  registerCharacterRoutes(app, chars, rules, guards, id => gateway.closeCharacter(id), id => gateway.deleteRefusal(id));
  const pages = new HelpPages(db); gateway.attachHelp(pages);   // MP-08d: the help queue
  const guides = new GuideBook(db); gateway.attachGuides(guides);   // UOR-9c: Greenhand guides
  registerGmRoutes(app, cfg, db, sessions, guards, gateway, () => living ? [...living.realms.keys()] : [], pages, guides);
  gateway.register(app);
  registerLineRoutes(app, cfg, guards, gateway);   // the waiting line of a full realm

  /* liveness (v0.81): also false when the world tick has stalled for 5 s, so a host's health check restarts a frozen world.
     Before the world starts (tests that never start it) lastTickAt is 0 and only the process is reported. */
  app.get('/api/health', { config: { rateLimit: false } }, async (_req, reply) => {
    const last = world.stats.lastTickAt, stalled = last > 0 && Date.now() - last > 5000, fenced = !!(living && living.stats.fenced);   // fenced: a newer process owns the realm
    return reply.code(stalled || fenced ? 503 : 200).send({ ok: !stalled && !fenced, tick: world.tick, sinceTickMs: last ? Date.now() - last : null, errors: world.stats.errors, fenced: fenced || undefined });
  });
  /* health metrics (MP-03-02, server/src/metrics.ts): tick, event loop, GC, memory, commands, bandwidth, queues, database. Aggregates only,
     nothing about a player. With METRICS_TOKEN set it needs `Authorization: Bearer <token>`. */
  app.get('/api/metrics', { config: { rateLimit: false } }, async (req, reply) => {
    if (cfg.metricsToken) {
      const h = (a: string) => crypto.createHash('sha256').update(a).digest(), given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!crypto.timingSafeEqual(h(given), h(cfg.metricsToken))) return reply.code(401).send({ error: { code: 'unauthorized', message: 'A metrics token is required.' } });
    }
    return reply.send(Object.assign(world.metrics.snapshot(), { suspicion: watch.info(), captcha: { on: captcha.on, ...captcha.stats } }));   // PL-03-06: flag counts only
  });
  /* PL-05-02: the database and Supabase Auth probes are shared for READY_PROBE_MS: /api/ready is open (no rate limit, reachable
     past the origin lock), so a flood of it must not fill the pool the saves use or call Supabase once per request */
  let probe: { at: number; p: Promise<{ db: boolean; auth: boolean }> } | null = null;
  const READY_PROBE_MS = 5000;
  const probeNow = (log: any) => {
    if (probe && Date.now() - probe.at < READY_PROBE_MS) return probe.p;
    const p = (async () => {
      const r = { db: false, auth: false };
      try { await db.query('select 1 from game.realms limit 1'); r.db = true; } catch (e) { log.warn({ err: (e as Error).message }, 'db not ready'); }
      try { await auth.health(); r.auth = true; } catch { /* reported below */ }
      return r;
    })();
    probe = { at: Date.now(), p }; return p;
  };
  app.get('/api/ready', { config: { rateLimit: false } }, async (req, reply) => {
    const out: Record<string, unknown> = Object.assign({}, await probeNow(req.log));
    out.realtime = gateway.stats(); out.world = world.stats; out.living = living ? living.info() : null;
    out.saving = gateway.degraded();   // PL-05-06: .behind is what the realm watch raises an alert on (RUNBOOKS.md section 5)
    out.ledger = ledger ? ledger.info() : null;   // MP-02-04: journal rows recorded, written, waiting   // MP-02-03: characters whose item write failed and is being retried (their item and counter commands wait)
    return reply.code(out.db && out.auth ? 200 : 503).send(out);
  });

  // the browser game, same origin as the API (cookies stay first-party). Only the build and its public assets are served.
  if (cfg.serveGame) {
    const build = latestBuild(cfg.repoRoot);
    if (build) {
      const html = path.join(cfg.repoRoot, build);
      const page = gamePage(html, build, m => app.log.warn(m));
      const send = async (req: any, reply: any) => {
        if (cfg.onlineOnly) reply.header('server-timing', 'sf-online-only');   // ONLINE_ONLY: the title offers Play Online only (src/online.js onProbeMode)
        const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) ? page.gzip() : null;
        reply.header('cache-control', 'no-cache').header('vary', 'Accept-Encoding').header('etag', page.etag);
        /* an online-only realm tells the page so in this response's own header, and whether every browser shows a 304's header to
           the page is not tested: there the page is always sent whole */
        if (!cfg.onlineOnly && page.same(req.headers['if-none-match'])) return reply.code(304).send();
        reply.type('text/html; charset=utf-8');
        if (gz) return reply.header('content-encoding', 'gzip').header('content-length', gz.size).send(fs.createReadStream(gz.file));
        return reply.header('content-length', page.size).send(fs.createReadStream(html));
      };
      app.get('/', send); app.get('/' + build, send);
    }
    for (const sub of ['audio/web', 'music', 'art/blender/hero3d']) {   // hero3d: the 3D player and NPC sheets the page loads beside it (as on GitHub Pages)
      const dir = path.join(cfg.repoRoot, 'assets', sub);
      if (fs.existsSync(dir)) await app.register(fastifyStatic, { root: dir, prefix: '/assets/' + sub + '/', decorateReply: false, dotfiles: 'deny', index: false });
    }
  }

  world.onError = (where, e) => app.log.error({ where, err: e && e.message, stack: e && e.stack }, 'world system failed; the tick goes on');
  world.metrics.start();
  const metricsLog = cfg.metricsLogSeconds > 0 ? setInterval(() => { try { app.log.info({ metrics: world.metrics.summary() }, 'server metrics'); world.metrics.resetWindow(); } catch { /* never stops the server */ } }, cfg.metricsLogSeconds * 1000) : null; metricsLog?.unref();
  world.start(); if (living) living.start();
  const purge = setInterval(() => { chars.purge().catch(() => {}); sessions.cleanup().catch(() => {}); pages.purge().catch(() => {}); purgeSuspicions(db).catch(() => {}); watch.prune(); }, 3600_000); purge.unref();
  return {
    app, cfg, db, sessions, chars, gateway, world, living, captcha,
    async close() { clearInterval(purge); if (metricsLog) clearInterval(metricsLog); world.stop(); world.metrics.stop(); await gateway.shutdown(); if (living) { living.stop(); await living.flush(); } await app.close(); if (!opts.db) await db.end(); },
  };
}
