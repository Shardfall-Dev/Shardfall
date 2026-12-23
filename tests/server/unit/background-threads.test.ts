/* 2026-12-23: the server's start-up settings for a small machine: node's background threads at the lowest priority when there is one
   processor (server/src/background.ts), and the space for new objects the image's entrypoint gives node (server/deploy/entrypoint.sh). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import fs = require('node:fs');
import os = require('node:os');
import cp = require('node:child_process');
import { lowerBackgroundThreads, BACKGROUND_NICE } from '../../../server/src/background';
import { hostSpeed } from '../../../server/src/hostspeed';

const ROOT = path.join(__dirname, '..', '..', '..'), linux = { skip: process.platform !== 'linux' };

test('one processor: every background thread is lowered, the game keeps its priority', linux, () => {
  const own = os.getPriority(process.pid);
  assert.equal(lowerBackgroundThreads(4), 0, 'nothing to win with more processors');
  const n = lowerBackgroundThreads(1); assert.ok(n > 0);
  assert.equal(os.getPriority(process.pid), own);
  let low = 0; for (const t of fs.readdirSync('/proc/self/task')) if (+t !== process.pid && os.getPriority(+t) === BACKGROUND_NICE) low++;
  assert.ok(low >= n, low + ' of ' + n);
  process.env.NODE_BACKGROUND_NICE = '0'; try { assert.equal(lowerBackgroundThreads(1), 0, 'switched off by hand'); } finally { delete process.env.NODE_BACKGROUND_NICE; }
});

test('the image gives node its space for new objects, and leaves other commands alone', linux, () => {
  const run = (mb: string | undefined, cmd: string[]) => { const env = Object.assign({}, process.env); delete env.DATABASE_CA_CERT; delete env.NODE_NEW_SPACE_MB; if (mb !== undefined) env.NODE_NEW_SPACE_MB = mb;
    return cp.execFileSync('/bin/sh', [path.join(ROOT, 'server/deploy/entrypoint.sh'), ...cmd], { env, encoding: 'utf8' }).trim(); };
  const args = ['node', '-p', 'process.execArgv.filter(a => a.startsWith("--m")).join(" ") + "|" + process.argv.slice(1).join(" ")', 'a b'];
  assert.equal(run('48', args), '--max-semi-space-size=48 --min-semi-space-size=48|a b');
  assert.equal(run('0', args), '|a b');
  assert.match(run(undefined, args), /^(--max-semi-space-size=(32|64) --min-semi-space-size=\2|)\|a b$/);
  assert.equal(run('48', ['echo', 'x']), 'x');
});

test('the metrics say how fast the machine is', () => {
  const h = hostSpeed(); assert.ok(h.computeMs > 0 && h.computeMs < 50 && h.memoryMs > 0 && h.memoryMs < 50, JSON.stringify(h));
  assert.equal(hostSpeed().cpu, h.cpu);
});
