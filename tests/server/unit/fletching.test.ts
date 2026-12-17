/* CRAFT-10 bowcraft and fletching (docs/design/CRAFTING_BOWCRAFT.md): a log becomes a bundle of shafts; a bundle, ten feathers and an
   iron shard make forty arrows or bolts; harpies give feathers when carved and fletchers sell them; arrows stay at a list price of 1 and
   no shop buys them back (CRAFT-16a), so fletching cannot mint gold; exceptional ammunition is prestige only. Shared rules, so the game
   and the server agree. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('fs');
import path = require('path');
import adapter = require('../../../shared/game-rules-adapter');

const R = adapter.load(); const SF = R.SF; SF.SK.addInscription();
const ch = (v: number) => { const skills = SF.newSkills(); skills.bowcraft.v = v * 10; return { id: 'c1', name: 'Wren', skills, statLocks: {} }; };
const ok = () => 0;   // a roll that always succeeds and never comes out exceptional below the cap
const CAP = { slots: 99, kg: 999 };

test('a log of any wood is cut into one bundle of shafts that carries no material', () => {
  const r = SF.RECIPE.shafts; assert.equal(r.skill, 'bowcraft'); assert.equal(r.out, 'shaft'); assert.equal(r.min, 0);
  for (const wood of ['pine', 'oak']) {
    const pack = SF.newContainer('pack', 'c1'); SF.addItem(pack, SF.newItem(SF.logId(wood), 2));
    const p = SF.craftPlan(ch(100), pack, r, wood); assert.ok(p.ok, wood + ': ' + p.reason);
    const res = SF.craftAttempt(ch(100), pack, p, () => .5, CAP, {}); assert.equal(res.success, true);
    const b = pack.items.find((i: any) => i.id === 'shaft'); assert.equal(b.qty, 1); assert.equal(b.material, undefined, 'shafts stack whatever the log');
    assert.equal(SF.count(pack, SF.logId(wood)), 1);
  }
  assert.equal(SF.qualityOf('shaft'), 'commodity'); assert.equal(SF.qualityOf('feather'), 'none');
});

test('arrows and bolts: a bundle, ten feathers and a shard make forty; the old pine-and-shard way is gone', () => {
  for (const [id, out] of [['arrows', 'arrow'], ['bolts', 'bolt']]) {
    const r = SF.RECIPE[id], lines = SF.recipeLines(r).map((l: any) => l.item + ':' + l.qty).sort();
    assert.equal(JSON.stringify(lines), JSON.stringify(['feather:10', 'ironshard:1', 'shaft:1'])); assert.equal(r.qty, 40);
    const pack = SF.newContainer('pack', 'c1'); SF.addItem(pack, SF.newItem('pine', 5)); SF.addItem(pack, SF.newItem('ironshard', 5));
    assert.equal(SF.craftPlan(ch(50), pack, r).ok, false, 'logs and shards alone no longer make ammunition');
    SF.addItem(pack, SF.newItem('shaft', 1)); SF.addItem(pack, SF.newItem('feather', 10));
    const p = SF.craftPlan(ch(50), pack, r); assert.ok(p.ok, p.reason);
    const res = SF.craftAttempt(ch(50), pack, p, ok, CAP, {}); assert.equal(res.success, true);
    assert.equal(SF.count(pack, out), 40); assert.equal(SF.count(pack, 'feather'), 0); assert.equal(SF.count(pack, 'shaft'), 0);
  }
});

test('ammunition stays cheap and is no gold faucet; exceptional arrows are prestige only', () => {
  assert.equal(SF.PRICES.arrow, 1); assert.equal(SF.PRICES.bolt, 1);
  assert.equal(SF.npcBuys('arrow'), false); assert.equal(SF.npcBuys('bolt'), false);
  assert.ok(SF.REF_COST.arrow.gm < .5, 'forty arrows cost under twenty gold of inputs at GM');
  assert.ok(SF.sellPrice(SF.newItem('shaft', 1)) < SF.REF_COST.shaft.gm, 'a shop pays less for a bundle than its log');
  assert.equal(SF.qualityOf('arrow'), 'consumable_combat');
});

test('feathers: harpies give them when carved, fletchers keep them on the shelf, Ash lends them for the arrow lesson', () => {
  const root = path.join(__dirname, '../../..');
  const game = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8'), ann = fs.readFileSync(path.join(root, 'src/anniabreen.js'), 'utf8');
  assert.match(game, /harpy: [^\n]*skin: \{ meat: \[1, 2\], feather: \[10, 20\] \}/);
  assert.match(ann, /fletcher: \['arrow', 'bolt', 'feather'/);
  const pop = JSON.parse(fs.readFileSync(path.join(root, 'server/data/population.json'), 'utf8'));
  const harpy = JSON.stringify(pop).match(/"harpy":\{[^]*?"skin":(\{[^}]*\})/); assert.ok(harpy && /feather/.test(harpy[1]), 'the server carves feathers from harpies too');
  const eco = fs.readFileSync(path.join(root, 'server/data/economy.json'), 'utf8'); assert.match(eco, /"feather"/, 'the online fletchers sell feathers');
  const res = JSON.parse(fs.readFileSync(path.join(root, 'server/data/resources.json'), 'utf8')), br1 = res.quests.quests.find((q: any) => q.id === 'BR1');
  assert.ok(br1.grant.some((g: any) => g.id === 'feather' && g.qty === 10 && g.ifNone), 'BR1 lends ten feathers online too');
});
