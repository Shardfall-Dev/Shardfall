/* CRAFT-04 material tools (docs/design/CRAFTING_TOOL_SYSTEM.md): maximum uses from material × quality, the six work tools can be
   made, old tools never gain uses (migration, stored-item check), buy-back by uses / maxu (CR-QA-005), and the tool's material
   never changes what a stroke yields. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');

const R = adapter.load(); const SF = R.SF; SF.SK.addInscription();
const gm = (skill: string) => { const skills = SF.newSkills(); skills[skill].v = 1000; return { id: 'c1', name: 'Aldric', skills, statLocks: {} }; };
const seq = (a: number[]) => { let i = 0; return () => a[i++ % a.length]; };
const CAP = { slots: 99, kg: 999 };

test('maximum uses per material and quality follow the design table', () => {
  assert.equal(SF.toolMaxFor('pickaxe', 'iron', 'normal'), 100);
  assert.equal(SF.toolMaxFor('pickaxe', 'iron', 'exceptional'), 150);
  assert.equal(SF.toolMaxFor('pickaxe', 'iron', 'low'), 75);
  assert.equal(SF.toolMaxFor('pickaxe', 'valorite', 'normal'), 200);
  assert.equal(SF.toolMaxFor('pickaxe', 'valorite', 'exceptional'), 300);
  assert.equal(SF.toolMaxFor('hatchet', 'mithril', 'exceptional'), 338);
  assert.equal(SF.toolMaxFor('rod', 'heartwood', 'exceptional'), 240);
  assert.equal(SF.toolMaxFor('sewkit', undefined, 'exceptional'), 150);
  for (const m of [...Object.keys(SF.METAL), ...Object.keys(SF.WOOD)]) assert.ok(SF.TOOL_MAT_MUL[m] >= 1, m + ' has a multiplier');
});

test('all six work tools have a recipe; metal heads take any metal, the rod any wood', () => {
  for (const id of Object.keys(SF.WORK_TOOLS)) assert.ok(SF.RECIPES.some((r: any) => r.out === id), id + ' can be made');
  for (const id of Object.keys(SF.TOOL_DEF)) { const r = SF.RECIPES.find((x: any) => x.out === id); const k = SF.TOOL_DEF[id].kind; assert.equal(r.prim || null, k, id + ' material kind'); }
});

test('a crafted valorite pickaxe carries material, weight, uses and maker; exceptional ×1.5', () => {
  const ch = gm('tinkering'), pack = SF.newContainer('pack', 'c1');
  SF.addItem(pack, SF.newItem('ingot_valorite', 5)); SF.addItem(pack, SF.newItem('pine', 5));
  const r = SF.RECIPE.tool_pickaxe;
  const p = SF.craftPlan(ch, pack, r, 'valorite'); assert.ok(p.ok, p.reason);
  const no = SF.craftAttempt(ch, pack, p, seq([0, .99]), CAP, { mark: true }); assert.equal(no.success, true); assert.equal(no.exceptional, false);
  const a = no.items[0]; assert.equal(a.material, 'valorite'); assert.equal(a.maxu, 200); assert.equal(a.uses, 200); assert.equal(a.kgMul, SF.METAL.valorite.mass);
  assert.equal(a.creatorName, 'Aldric'); assert.equal(a.maker, undefined, 'a normal tool carries no mark');
  assert.equal(SF.itemName(a), 'Valorite pickaxe');
  const p2 = SF.craftPlan(ch, pack, r, 'valorite'); const ex = SF.craftAttempt(ch, pack, p2, seq([0, 0]), CAP, { mark: true });
  const b = ex.items[0]; assert.equal(b.quality, 'exceptional'); assert.equal(b.maxu, 300); assert.equal(b.uses, 300); assert.equal(b.maker, 'Aldric');
  assert.equal(SF.toolUses(b), 300); assert.equal(SF.toolMaxUses(b), 300);
});

test('an iron tool made by default is plain named and 100 uses; a heartwood rod is wood', () => {
  const ch = gm('tinkering'), pack = SF.newContainer('pack', 'c1'); SF.addItem(pack, SF.newItem('ironbar', 3));
  const p = SF.craftPlan(ch, pack, SF.RECIPE.tool_tongs); assert.ok(p.ok, p.reason);
  const t = SF.craftAttempt(ch, pack, p, seq([0, .99]), CAP, {}).items[0]; assert.equal(t.maxu, 100); assert.equal(SF.itemName(t), 'Smith tongs');
  const bw = gm('bowcraft'), bp = SF.newContainer('pack', 'c1'); SF.addItem(bp, SF.newItem('log_heartwood', 5)); SF.addItem(bp, SF.newItem('sinew', 2));
  const rp = SF.craftPlan(bw, bp, SF.RECIPE.tool_rod, 'heartwood'); assert.ok(rp.ok, rp.reason);
  const rod = SF.craftAttempt(bw, bp, rp, seq([0, .99]), CAP, {}).items[0]; assert.equal(rod.material, 'heartwood'); assert.equal(rod.maxu, 160);
});

test('legacy tools: no refill, fine tools read 300, buy-back by uses / maxu (CR-QA-005)', () => {
  const worn = { id: 'pickaxe', qty: 1, uses: 7 }; assert.equal(SF.toolMaxUses(worn), 100); assert.equal(SF.toolUses(worn), 7);
  const fresh = { id: 'pickaxe', qty: 1 }; assert.equal(SF.toolUses(fresh), 100);
  const oldFine = { id: 'tongs', qty: 1, uses: 300, fine: 1 }; assert.equal(SF.toolMaxUses(oldFine), 300); assert.equal(SF.toolUses(oldFine), 300);
  const odd = { id: 'tongs', qty: 1, uses: 140 }; assert.equal(SF.toolMaxUses(odd), 140, 'more uses than the default never shrink or grow');
  const list = Math.floor(SF.basePrice('tongs') * .4);   // CRAFT-16a: shops pay from the hand price
  assert.equal(SF.sellPrice(oldFine), list, 'a full fine tool sells as one tool, not three');
  assert.equal(SF.sellPrice({ id: 'tongs', qty: 1, uses: 150, maxu: 300, fine: 1 }), Math.max(1, Math.floor(SF.basePrice('tongs') * .4 * .5)));
  // spending: one use, breaks at 0, never raised
  const pack = SF.newContainer('pack', 'c1'); const t = SF.newItem('pickaxe', 1, { uses: 2, maxu: 200, material: 'valorite' }); SF.addItem(pack, t);
  assert.equal(SF.spendTool(pack, t), false); assert.equal(t.uses, 1); assert.equal(SF.spendTool(pack, t), true); assert.equal(pack.items.length, 0);
});

test('stored-item check: legacy fine tools pass, over-full or bad material fail', () => {
  const ok = (props: any) => R.checkStoredItem({ item_def: 'tongs', qty: 1, container: 'pack', slot: null, props });
  assert.equal(ok({ uses: 300, fine: 1 }), null);
  assert.equal(ok({ uses: 250, maxu: 300, fine: 1 }), null);
  assert.equal(ok({ uses: 120 }), 'bad uses');
  assert.equal(ok({ uses: 120, maxu: 100 }), 'bad uses');
  assert.equal(ok({ uses: 50, maxu: 200, material: 'valorite' }), null);
  assert.equal(ok({ uses: 50, material: 'constructor' }), 'bad material');
});

test('the tool material never changes what a stroke yields (seeded, 10,000 strokes)', () => {
  const run = () => { let r = 12345; const rng = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648; const out: Record<string, number> = {};
    for (let i = 0; i < 10000; i++) { const m = SF.strokeMaterial('mining', 'valorite', 100, rng); out[m] = (out[m] || 0) + 1; } return out; };
  // strokeMaterial takes no tool: the same seed gives the same ore whatever pickaxe is held
  assert.equal(SF.strokeMaterial.length, 4); assert.deepEqual(run(), run());
});
