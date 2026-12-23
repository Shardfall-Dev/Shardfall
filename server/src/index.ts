/* Shardfall server entry point: npm start (production) / npm run dev. Reads the environment (.env.example lists it). */
import fs = require('node:fs');
import path = require('node:path');
import { loadConfig, findRepoRoot } from './config';
import { buildApp } from './app';
import { lowerBackgroundThreads } from './background';
import { startWatchdog } from './ops/watchdog';
import { dbProblem, waitForDb } from './db/wait';

// optional .env for local development (never committed); real deployments set the environment directly
const envFile = path.join(findRepoRoot(), '.env');
if (process.env.NODE_ENV !== 'production' && fs.existsSync(envFile)) process.loadEnvFile(envFile);

(async () => {
  const cfg = loadConfig(), say = (msg: string) => console.error('Anniabreen Online server: ' + msg);
  /* until the realm is up there is nobody to save: a stop asked for meanwhile ends the start at once */
  const early = () => process.exit(0); process.on('SIGTERM', early); process.on('SIGINT', early);
  await waitForDb(cfg, say);
  let s: Awaited<ReturnType<typeof buildApp>>;
  /* the database went away in the middle of the start: what was built so far is thrown away with the process, but only once the
     database answers, so that an outage costs the host one restart and not all of them */
  try { s = await buildApp(cfg); } catch (e) { if (await dbProblem(cfg)) { say(`the start was interrupted (${(e as Error).message})`); await waitForDb(cfg, say); } throw e; }
  await s.app.listen({ host: cfg.host, port: cfg.port });
  const lowered = lowerBackgroundThreads();
  s.app.log.info({ publicUrl: cfg.publicUrl.origin, google: cfg.oauth.google, apple: cfg.oauth.apple, discord: cfg.oauth.discord, lowered }, 'Anniabreen Online server ready');
  let stopping = false;
  const stop = async (sig: string) => { if (stopping) return; stopping = true; dog?.stop(); s.app.log.info({ sig }, 'shutting down'); if (sig === 'uncaughtException') process.exitCode = 1; setTimeout(() => { s.app.log.fatal({ sig, graceS: cfg.shutdownGraceMs / 1000 }, 'shutdown took too long: exiting before every save finished'); process.exit(1); }, cfg.shutdownGraceMs); await s.close(); process.exit(process.exitCode || 0); };   // the grace timer (SHUTDOWN_GRACE_SECONDS, 25 s, under Fly's 30 s kill_timeout; a 200-player save drain has taken 17 s) is not unref'd: a close that never settles still exits 1
  s.gateway.onFatal = () => { process.exitCode = 1; void stop('command undo failed').then(() => {}, () => process.exit(1)); };   // MP-01-04
  /* PL-03-02: a world tick stalled for TICK_STALL_EXIT_SECONDS (default 60) stops the process (saving everyone first) so Fly
     restarts it; a blocked event loop is killed from a worker thread (ops/watchdog.ts) */
  const dog = startWatchdog({ stallMs: cfg.tickStallExitMs, lastTickAt: () => s.world.stats.lastTickAt,
    log: (msg, extra) => s.app.log.fatal(extra, msg),
    onStall: () => { process.exitCode = 1; void stop('tick stalled').then(() => {}, () => process.exit(1)); } });
  process.off('SIGTERM', early); process.off('SIGINT', early);
  process.on('SIGTERM', () => void stop('SIGTERM')); process.on('SIGINT', () => void stop('SIGINT'));
  /* v0.81: a promise nobody caught is logged, not fatal. An exception nobody caught leaves the process in an unknown state:
     save everyone and stop (exit 1), so the host restarts a clean server instead of serving a broken one. */
  process.on('unhandledRejection', e => s.app.log.error({ err: (e as Error)?.message, stack: (e as Error)?.stack }, 'unhandled rejection'));
  process.on('uncaughtException', e => { s.app.log.fatal({ err: e.message, stack: e.stack }, 'uncaught exception: saving and stopping'); process.exitCode = 1; void stop('uncaughtException').then(() => {}, () => process.exit(1)); });
})().catch(e => { console.error('Anniabreen Online server failed to start:', e.message); process.exit(1); });
