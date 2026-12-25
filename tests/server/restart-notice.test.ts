/* A deploy announces itself (server/src/ops/restart-notice.ts, server/deploy/deploy.sh): the real deploy script against a real
   server with a connected player. Only flyctl is a stand-in: `ssh console` runs the command on this computer with the server's
   environment, as Fly runs it on the Machine, and every other call is written down with the time. A minute lasts one second. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import { spawn } from 'node:child_process';
import { startServer, signUp, creation, WsClient, sleep, type TestServer } from './helpers';
import { NOTICE_PATH, restartKey, isLocal } from '../../server/src/ops/restart-notice';
import { findRepoRoot } from '../../server/src/config';
import P = require('../../shared/protocol');

const KEY = crypto.randomBytes(32).toString('base64'), ORIGIN = 'origin-' + 'x'.repeat(24);
const FIVE = 'The server restarts for an update in 5 minutes.', ONE = 'The server restarts for an update in 1 minute.';
let srv: TestServer, dir: string;
before(async () => {
  srv = await startServer({ SESSION_ENCRYPTION_KEY: KEY });
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-deploy-'));
  fs.writeFileSync(path.join(dir, 'flyctl'), `#!/usr/bin/env bash
t=\${EPOCHREALTIME/[.,]/}; echo "\${t:0:13} $*" >> "$FAKE_LOG"   # not date +%3N: Ubuntu 26.04's date drops its leading zeros, so a call in the first 100 ms of a second read as later
case "$1 $2" in
  "secrets list") echo '[{"Name":"PUBLIC_URL"},{"Name":"DATABASE_URL"},{"Name":"SUPABASE_AUTH_URL"},{"Name":"SUPABASE_ANON_KEY"},{"Name":"SESSION_ENCRYPTION_KEY"}]' ;;
  "machines list") echo '[{"id":"m1","state":"started","config":{}}]' ;;
  "ssh console")
    n=$(grep -c ' ssh console' "$FAKE_LOG"); case ",$FAKE_SSH_FAILS," in *",$n,"*) echo "Error: no tunnel" >&2; exit 1 ;; esac
    echo "Connecting to fdaa::1..."; exec sh -c "$6" ;;
  "deploy .") case "$*" in *--build-only*) exit "\${FAKE_BUILD:-0}" ;; esac ;;
esac
exit 0
`, { mode: 0o755 });
});
after(async () => { await srv?.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

let runs = 0;
async function deploy(cmd: 'deploy' | 'settings', env: Record<string, string> = {}) {
  const log = path.join(dir, `log-${++runs}`); fs.writeFileSync(log, '');
  const p = spawn('bash', [path.join(findRepoRoot(), 'server/deploy/deploy.sh'), cmd, 'staging'], { env: { PATH: process.env.PATH, HOME: dir, FLYCTL: path.join(dir, 'flyctl'), FAKE_LOG: log,
    SMOKE_URL: srv.base, PORT: new URL(srv.base).port, SESSION_ENCRYPTION_KEY: KEY, RESTART_MINUTE_SECONDS: '1', ...env } as any });
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const code = await new Promise<number | null>(r => p.on('close', r));
  const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map(l => ({ at: Number(l.slice(0, 13)), what: l.slice(14) }));
  return { code, out, calls, ssh: calls.filter(c => c.what.startsWith('ssh console')), build: calls.find(c => c.what.includes('--build-only')), go: calls.find(c => (c.what.startsWith('deploy .') && !c.what.includes('--build-only')) || c.what.startsWith('secrets deploy')) };
}
async function player(tag: string) {
  const u = await signUp(srv), made = await u.c.post('/api/realms/anniabreen/characters', creation(tag + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d])));
  const w = (await WsClient.open(srv, u.c)).w!, heard: { at: number; text: string }[] = [];
  w.ws.on('message', (d: any) => { const m = JSON.parse(String(d)); if (m.type === 'notice') heard.push({ at: Date.now(), text: m.p.text }); });
  w.send('hello', { characterId: made.json.character.id }); await w.wait(m => m.type === 'welcome');
  return { w, heard, c: u.c };
}
async function gone(w: WsClient) { w.close(); const end = Date.now() + 5000; while (srv.app.gateway.online()) { assert.ok(Date.now() < end, 'the player left'); await sleep(50); } }

test('nobody online: the deploy asks, waits for nobody and goes on with the image it built', async () => {
  const r = await deploy('deploy'); assert.equal(r.code, 0, r.out);
  assert.match(r.out, /nobody is online/); assert.equal(r.ssh.length, 2);
  const label = r.build!.what.match(/--image-label (\S+)/)![1];
  assert.match(r.go!.what, new RegExp(`--ha=false --image registry\\.fly\\.io/shardfall-staging:${label} `));
  assert.ok(r.go!.at - r.ssh[1].at < 3000, 'no wait');
});

test('a player online hears it at 5 minutes and at 1 minute, and the restart comes after the last minute', async () => {
  const a = await player('Warned');
  const r = await deploy('deploy'); assert.equal(r.code, 0, r.out);
  assert.deepEqual(a.heard.map(h => h.text), [FIVE, ONE]);
  assert.ok(r.build!.at < a.heard[0].at, 'built before anyone is told');
  assert.ok(a.heard[1].at - a.heard[0].at >= 3900, 'four minutes between them'); assert.ok(r.go!.at - a.heard[1].at >= 950, 'and one more before the restart');
  assert.equal(a.w.msgs.find(m => m.type === 'notice').p.from, 'realm', 'the realm speaks, not a Game Master');
  await gone(a.w);
});

test('a settings restart warns too; when everyone leaves, the rest of the wait is skipped', async () => {
  const a = await player('Leaves'); a.w.ws.on('message', (d: any) => { if (String(d).includes(FIVE)) a.w.close(); });
  const r = await deploy('settings'); assert.equal(r.code, 0, r.out);
  assert.deepEqual(a.heard.map(h => h.text), [FIVE]); assert.match(r.out, /nobody is online any more/); assert.match(r.go!.what, /^secrets deploy/);
  await gone(a.w);
});

test('a notice that fails never stops the deploy', async () => {
  const a = await player('Unheard');
  let r = await deploy('deploy', { FAKE_SSH_FAILS: '1' }); assert.equal(r.code, 0, r.out);   // an older server, or no way in: the one-step deploy of before
  assert.equal(r.build, undefined); assert.match(r.go!.what, /--dockerfile server\/Dockerfile --remote-only --build-arg GIT_COMMIT=/); assert.equal(a.heard.length, 0);
  r = await deploy('deploy', { FAKE_SSH_FAILS: '2' }); assert.equal(r.code, 0, r.out); assert.match(r.out, /::warning::The players could not be told/); assert.ok(r.go); assert.equal(a.heard.length, 0);
  r = await deploy('deploy', { FAKE_SSH_FAILS: '3' }); assert.equal(r.code, 0, r.out); assert.match(r.out, /::warning::The 1 minute notice/);
  assert.deepEqual(a.heard.map(h => h.text), [FIVE]); assert.ok(r.go!.at - a.heard[0].at >= 4900, 'the time they were given is waited out');
  r = await deploy('deploy', { SKIP_WARNING: 'true' }); assert.equal(r.code, 0, r.out); assert.equal(r.ssh.length, 0); assert.equal(r.build, undefined); assert.equal(a.heard.length, 1);
  await gone(a.w);
});

test('a build that fails warns nobody and replaces nothing', async () => {
  const a = await player('Builds'); const r = await deploy('deploy', { FAKE_BUILD: '1' });
  assert.notEqual(r.code, 0); assert.equal(r.go, undefined); assert.equal(a.heard.length, 0);
  await gone(a.w);
});

test('refused: without the key, with a wrong one, as a signed-in player, from another computer, and with anything but 5 or 1', async () => {
  const a = await player('Prankster'), good = { authorization: 'Bearer ' + restartKey(Buffer.from(KEY, 'base64')), 'content-type': 'application/json' };
  const post = (headers: Record<string, string>, body: unknown = { minutes: 5 }, base = srv.base) => fetch(base + NOTICE_PATH, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(x => x.status);
  assert.equal(await post({}), 401); assert.equal(await post({ authorization: 'Bearer ' + 'a'.repeat(64) }), 401); assert.equal(await post({ authorization: 'Bearer ' + KEY }), 401);
  assert.equal((await a.c.post(NOTICE_PATH, { minutes: 5 })).status, 401); assert.equal((await fetch(srv.base + NOTICE_PATH)).status, 401);
  for (const body of [{}, { minutes: 3 }, { minutes: '5' }, { minutes: 5, text: 'Free gold at the bank' }, { text: 'Free gold' }]) assert.equal(await post(good, body), 400, JSON.stringify(body));
  const far = await srv.app.app.inject({ method: 'POST', url: NOTICE_PATH, headers: { ...good, 'x-forwarded-for': '127.0.0.1' }, payload: { minutes: 5 }, remoteAddress: '172.19.0.2' }); assert.equal(far.statusCode, 404, 'the right key from elsewhere is still nothing');
  assert.equal(isLocal('10.0.0.1'), false); assert.equal(isLocal(undefined), false);
  assert.equal(a.heard.length, 0, 'nobody heard any of it');
  assert.equal(await post(good), 200); await a.w.wait(m => m.type === 'notice' && m.p.text === FIVE);
  await gone(a.w);
});

test('behind Cloudflare: the deploy passes the origin lock, and the restart itself sends the player back in', async () => {
  const own = srv, key = KEY; const dbUrl = own.dbUrl;
  const u = await signUp(own), ch = (await u.c.post('/api/realms/anniabreen/characters', creation('Back' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d])))).json.character;
  const first = (await WsClient.open(own, u.c)).w!; first.send('hello', { characterId: ch.id }); await first.wait(m => m.type === 'welcome');
  await own.app.close();   // what SIGTERM runs (index.ts)
  assert.equal((await first.wait(m => m.type === 'kicked').catch(() => first.msgs.find(m => m.type === 'kicked'))).p.reason, 'server_restart'); assert.equal((await first.waitClose()).code, P.CLOSE.GOING_AWAY);
  srv = await startServer({ SESSION_ENCRYPTION_KEY: key, PORT: new URL(own.base).port }, { dbUrl });
  const again = (await WsClient.open(srv, u.c)).w!; again.send('hello', { characterId: ch.id }); await again.wait(m => m.type === 'welcome', 10_000); again.close();
  const locked = await startServer({ SESSION_ENCRYPTION_KEY: KEY, CF_ORIGIN_SECRET: ORIGIN });
  try {
    assert.equal((await fetch(locked.base + NOTICE_PATH, { headers: { authorization: 'Bearer ' + restartKey(Buffer.from(KEY, 'base64')) } })).status, 403);
    const r = await deploy('settings', { PORT: new URL(locked.base).port, CF_ORIGIN_SECRET: ORIGIN, SMOKE_URL: locked.base }); assert.equal(r.code, 0, r.out); assert.match(r.out, /nobody is online/);
  } finally { await locked.close(); }
});
