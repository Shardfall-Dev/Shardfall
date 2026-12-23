/* Launch PL-03-02: the stalled-tick watchdog (server/src/ops/watchdog.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import cp = require('node:child_process');
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import { startWatchdog } from '../../../server/src/ops/watchdog';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

test('off at 0: nothing runs', () => {
  const d = startWatchdog({ stallMs: 0, lastTickAt: () => 1, onStall: () => assert.fail('fired') });
  assert.equal(d.heartbeat, null); d.stop();
});

test('no stall before the first tick, nor while the tick moves', async () => {
  let last = 0, fired = 0;
  const d = startWatchdog({ stallMs: 300, checkMs: 50, lastTickAt: () => last, onStall: () => fired++ });
  await sleep(450); assert.equal(fired, 0, 'boot: no tick yet');
  const t = setInterval(() => { last = Date.now(); }, 50);
  await sleep(600); clearInterval(t); assert.equal(fired, 0, 'ticking');
  d.stop();
});

test('a stalled tick asks for the shutdown once', async () => {
  const last = Date.now(); let fired = 0, since = 0;
  const d = startWatchdog({ stallMs: 200, checkMs: 50, lastTickAt: () => last, onStall: ms => { fired++; since = ms; } });
  await sleep(600); d.stop();
  assert.equal(fired, 1); assert.ok(since > 200);
});

test('a blocked event loop is killed from the worker', async () => {
  const mod = path.join(__dirname, '..', '..', '..', 'server', 'src', 'ops', 'watchdog.ts');
  const src = `const { startWatchdog } = require(${JSON.stringify(mod)});
    startWatchdog({ stallMs: 1000, checkMs: 100, lastTickAt: () => Date.now(), onStall: () => {} });
    setTimeout(() => { const end = Date.now() + 15000; while (Date.now() < end) {} process.exit(0); }, 300);`;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-')), 'blocked.js'); fs.writeFileSync(file, src);
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;   // the child is a plain script, not a test file
  const r = cp.spawnSync(process.execPath, ['--import', 'tsx', file], { encoding: 'utf8', timeout: 20000, env });
  assert.equal(r.signal, 'SIGKILL', `expected a kill, got status ${r.status} signal ${r.signal}: ${r.stderr}`);
  assert.match(r.stderr, /event loop blocked/);
});
