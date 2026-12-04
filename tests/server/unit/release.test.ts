/* MP-01-02: the release manifest is generated, deterministic and complete; the refusal rule is protocol + rules only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import { execFileSync } from 'node:child_process';
import R = require('../../../shared/release');
import { findRepoRoot } from '../../../server/src/config';
import { loadRelease, refuseClient } from '../../../server/src/release';

const root = findRepoRoot();

test('the committed manifest matches the build, rules, world and content (tools/release-manifest.js --check)', () => {
  execFileSync('node', ['tools/release-manifest.js', '--check'], { cwd: root, stdio: 'pipe' });
  const rel = loadRelease(root); assert.deepEqual(rel.problems, []);
});

test('the manifest carries every field the backlog asks for', () => {
  const m = R.manifest(root);
  assert.match(m.build!, /^\d+(\.\d+)+$/); assert.equal(m.protocol, require('../../../shared/protocol').PROTOCOL_VERSION);
  assert.match(m.rules.sha256, /^[0-9a-f]{64}$/); assert.match(m.world.sha256, /^[0-9a-f]{64}$/); assert.ok(m.world.hash);
  for (const k of ['population', 'ground', 'economy'] as const) assert.match(m.content[k], /^[0-9a-f]{64}$/, k);
  assert.match(m.schema.latest!, /^\d{14}$/); assert.ok(m.schema.count >= 1);
  assert.equal(R.serialize(m), R.serialize(R.manifest(root)), 'deterministic');
});

test('the rules hash covers the adapter’s modules and src/world.js, and follows the bytes', () => {
  const adapterSrc = fs.readFileSync(path.join(root, 'shared/game-rules-adapter.js'), 'utf8');
  const mods = [...(adapterSrc.match(/const MODULES = \[([^\]]*)\]/)![1].matchAll(/'([^']+)'/g))].map(x => 'src/' + x[1]);
  for (const f of [...mods, 'src/world.js']) assert.ok(R.RULES_FILES.includes(f), f + ' is hashed');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-'));
  for (const f of R.RULES_FILES) { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(tmp, f)); }
  const a = R.rulesHash(tmp); assert.equal(a, R.rulesHash(root));
  fs.appendFileSync(path.join(tmp, 'src/skills.js'), '\n// edit\n'); assert.notEqual(R.rulesHash(tmp), a, 'an edit changes the hash');
  fs.copyFileSync(path.join(root, 'src/skills.js'), path.join(tmp, 'src/skills.js'));
  fs.writeFileSync(path.join(tmp, 'src/rules.js'), fs.readFileSync(path.join(root, 'src/rules.js'), 'utf8').replace(/\n/g, '\r\n')); assert.equal(R.rulesHash(tmp), a, 'line endings do not matter');
});

test('the build id is its own number: a renumber changes the manifest build, not the rules hash', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rel2-')); fs.writeFileSync(path.join(tmp, 'Shardfall_v0.9.html'), ''); fs.writeFileSync(path.join(tmp, 'Shardfall_v0.10.html'), '');
  assert.equal(R.buildId(tmp), '0.10', 'numeric, not alphabetical');
  assert.equal(R.rulesHash(root), R.manifest(root).rules.sha256);
});

test('refuseClient: the same rules join, other rules or no release never do', () => {
  const rel = loadRelease(root);
  assert.equal(refuseClient(rel, { rules: rel.rules, build: '0.1' }), null, 'any build id with the right rules');
  assert.ok(refuseClient(rel, { rules: 'f'.repeat(64) })); assert.ok(refuseClient(rel, undefined)); assert.ok(refuseClient(rel, {})); assert.ok(refuseClient(rel, { rules: 5 }));
});

test('the hello validator accepts a well-formed release and rejects a malformed one', () => {
  const P = require('../../../shared/protocol'); const ID = '11111111-1111-4111-8111-111111111111';
  const t = (release: unknown) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', p: { characterId: ID, release } })).ok;
  assert.equal(t({ rules: 'a'.repeat(64), build: '0.158' }), true); assert.equal(t({ rules: 'a'.repeat(64) }), true);
  assert.equal(t({ rules: 'xyz' }), false); assert.equal(t({ rules: 'a'.repeat(64), extra: 1 }), false); assert.equal(t('rules'), false);
});
