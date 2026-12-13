/* Starter kit (owner, 2026-12-13): a footpad of Abeerdoom's outer fields leaves a worn piece of plain leather now and then, online as
   offline: one table (SF.STARTER_KIT, src/equipment.js) rolled by game.js killMon and server rollLoot; the footpad's species and
   spawners come to the server through population.json (tools/export-world.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { rollLoot } from '../../../server/src/world/items';
import { HUMANOID } from '../../../server/src/world/theft';

const SF = adapter.load().SF, ROOT = path.join(__dirname, '..', '..', '..');
const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('the kit table: plain leather and studded pieces that exist, light pieces most often, worn', () => {
  const K = SF.STARTER_KIT; assert.ok(K && K.pieces.length >= 6);
  for (const [id, w] of K.pieces) { assert.ok(SF.ITEMS[id], id); assert.ok(SF.EQ.isGear(id), id); assert.ok(w > 0); assert.match(id, /^(leather|studded)_/); }
  const n: Record<string, number> = {}, rng = seeded(7); for (let i = 0; i < 20000; i++) { const id = K.pick(rng); n[id] = (n[id] || 0) + 1; }
  assert.ok(n.leather_cap > n.leather_tunic && n.leather_tunic > n.studded_tunic && n.studded_tunic > 0, JSON.stringify(n));
  assert.equal(K.roll({ diff: 55 }, () => 0), null, 'a species without kit leaves none');
  assert.equal(K.roll({ kit: .35 }, () => .99), null);
  const r = K.roll({ kit: .35 }, () => 0); assert.ok(r && SF.ITEMS[r.id] && r.pct >= K.cond[0] && r.pct <= K.cond[1]);
});

test('online a footpad leaves a kit piece about one time in three, worn, plain, beside its own loot', () => {
  const pop = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'population.json'), 'utf8'));
  const d = pop.species.footpad; assert.ok(d, 'footpad species exported'); assert.equal(d.kit, .35); assert.ok(d.diff < 50 && d.diff > 25);
  assert.ok(pop.spawners.filter((s: any) => s.type === 'footpad').length >= 10, 'footpad spawners exported');
  assert.ok(HUMANOID.footpad, 'a footpad carries a pack worth snooping, as offline');
  const rng = seeded(11); let kit = 0, n = 2000;
  for (let i = 0; i < n; i++) { const items = rollLoot(SF, d, rng); const g = items.filter((it: any) => SF.STARTER_KIT.pieces.some((p: any) => p[0] === it.id));
    assert.ok(g.length <= 1); if (g.length) { kit++; const it = g[0]; assert.ok(it.cond > 0 && it.omax && it.cond < it.omax, 'worn'); assert.ok(!it.magic, 'plain'); } }
  assert.ok(kit > n * .28 && kit < n * .42, 'about 35 %: ' + kit + ' of ' + n);
  assert.ok(!pop.species.bandit.kit && !pop.species.hound.kit, 'only the footpad carries the starter kit');
});

test('game and server agree on who carries a pack (HUMANOID)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'game.js'), 'utf8'); const m = /const HUMANOID = (\{[^}]*\})/.exec(src); assert.ok(m);
  assert.deepEqual(Object.keys(eval('(' + m![1] + ')')).sort(), Object.keys(HUMANOID).sort());
});
