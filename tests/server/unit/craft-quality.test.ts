/* CRAFT-03 universal quality (docs/design/CRAFTING_QUALITY_ARCHITECTURE.md): every recipe whose product is not profile `none` can
   come out exceptional at GM skill, capped per profile; stacks never mix qualities and marked stacks merge only with the same maker;
   old items (no quality field) read as normal and keep stacking; the server's stored-item check knows the quality shape; exceptional
   food lasts longer; an exceptional work tool has more uses. Rules are the shared ones the game and the server both load. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');

const R = adapter.load(); const SF = R.SF; SF.SK.addInscription();
const gm = (skill: string) => { const skills = SF.newSkills(); skills[skill].v = 1000; return { id: 'c1', name: 'Aldric', skills, statLocks: {} }; };
const seq = (a: number[]) => { let i = 0; return () => a[i++ % a.length]; };

test('every recipe product has a profile and all but none can be exceptional at GM', () => {
  const byProfile: Record<string, number> = {};
  for (const r of SF.RECIPES) {
    const qp = SF.qualityOf(r.out); assert.ok(SF.QPROFILE[qp], r.id + ' has a known profile');
    assert.notEqual(qp, 'none', r.id + ' (' + SF.ITEMS[r.out].cat + ') is a product, not a raw resource');
    const p = SF.craftPlan(gm(r.skill), { items: [], ver: 0 }, r, r.defMat, r.defSec);
    assert.equal(p.quality, true, r.id + ' can be exceptional');
    assert.ok(p.exc > 0 && p.exc <= SF.QPROFILE[qp].cap + 1e-9, r.id + ' exceptional chance ' + p.exc + ' within cap ' + SF.QPROFILE[qp].cap);
    byProfile[qp] = (byProfile[qp] || 0) + 1;
  }
  for (const k of ['gear', 'garment', 'tool', 'consumable_heal', 'consumable_combat', 'consumable_food', 'scroll', 'placeable', 'commodity']) assert.ok(byProfile[k] > 0, 'some recipe uses ' + k);
  assert.equal(SF.qualityOf('ore'), 'none'); assert.equal(SF.qualityOf('log'), 'none'); assert.equal(SF.qualityOf('gold'), 'none');
  assert.equal(SF.qualityOf('poison_deadly'), 'consumable_combat'); assert.equal(SF.qualityOf('greater_draught'), 'consumable_heal');
});

test('gear keeps its old numbers (cap .45, the same plan)', () => {
  const ch = gm('blacksmithy'); const p = SF.craftPlan(ch, { items: [], ver: 0 }, SF.RECIPE.sword, 'iron');
  assert.equal(p.qp, 'gear'); assert.ok(Math.abs(p.exc - .45) < 1e-9);
});

test('exceptional stackables: own stack, no creator, mark only where the profile allows and with the same maker', () => {
  const ch = gm('bowcraft'), pack = SF.newContainer('pack', 'c1'); SF.addItem(pack, SF.newItem('shaft', 50)); SF.addItem(pack, SF.newItem('feather', 500)); SF.addItem(pack, SF.newItem('ironshard', 50));
  const r = SF.RECIPE.arrows, p = SF.craftPlan(ch, pack, r); assert.ok(p.ok, p.reason);
  const ex = SF.craftAttempt(ch, pack, p, seq([0, 0]), { slots: 99, kg: 999 }, { mark: true }); assert.equal(ex.exceptional, true);
  const it = ex.items[0]; assert.equal(it.quality, 'exceptional'); assert.equal(it.creatorId, undefined); assert.equal(it.maker, 'Aldric');
  const p2 = SF.craftPlan(ch, pack, r); const no = SF.craftAttempt(ch, pack, p2, seq([0, .99]), { slots: 99, kg: 999 }, {}); assert.equal(no.exceptional, false);
  assert.equal(no.items[0].quality, undefined, 'a normal stack carries no quality field (old stacks still merge)');
  const arrows = pack.items.filter((i: any) => i.id === 'arrow'); assert.equal(arrows.length, 2, 'exceptional and normal arrows stay apart');
  assert.equal(SF.canStack({ id: 'arrow', qty: 1 }, { id: 'arrow', qty: 1, quality: 'normal' }), true, 'absent quality reads as normal');
  assert.equal(SF.canStack({ id: 'arrow', qty: 1, quality: 'exceptional', maker: 'A' }, { id: 'arrow', qty: 1, quality: 'exceptional', maker: 'A' }), true, 'same maker merges');
  assert.equal(SF.canStack({ id: 'arrow', qty: 1, quality: 'exceptional', maker: 'A' }, { id: 'arrow', qty: 1, quality: 'exceptional', maker: 'B' }), false, 'different makers stay apart');
  assert.equal(SF.canStack({ id: 'arrow', qty: 1, quality: 'exceptional' }, { id: 'arrow', qty: 1 }), false);
  // a split copies quality and maker, so the halves merge back
  const big = arrows.find((i: any) => i.quality === 'exceptional'); const s = SF.EQ.splitStack(pack, { uid: big.uid, qty: 1 }); assert.ok(s.ok);
  const half = pack.items.find((i: any) => i.uid === s.uid); assert.equal(half.quality, 'exceptional'); assert.equal(half.maker, 'Aldric');
  assert.ok(SF.EQ.mergeStacks(pack, { from: half.uid, into: big.uid }).ok);
  // a commodity never carries a mark
  const ingots = SF.craftOutputs(gm('blacksmithy'), Object.assign(SF.craftPlan(gm('blacksmithy'), pack, SF.RECIPE.ironbar), {}), true, { mark: true }, true)[0];
  assert.equal(ingots.quality, 'exceptional'); assert.equal(ingots.maker, undefined);
});

test('non-stack products (furniture, tools) record their maker; NPC buy-back ignores prestige', () => {
  const ch = gm('carpentry'); const r = SF.RECIPES.find((x: any) => x.out === 'fn_chair'); const p = SF.craftPlan(ch, { items: [], ver: 0 }, r);
  const [n] = SF.craftOutputs(ch, p, false, {}, true), [e] = SF.craftOutputs(ch, p, true, { mark: true }, true);
  assert.equal(n.quality, undefined); assert.equal(n.creatorName, 'Aldric'); assert.equal(n.origin, 'crafted');
  assert.equal(e.quality, 'exceptional'); assert.equal(e.maker, 'Aldric'); assert.equal(SF.sellPrice(e), SF.sellPrice(n));
  assert.equal(SF.EQ.fullName(e), 'Exceptional ' + SF.itemName(e));
});

test('exceptional work tool: uses x1.5, sells in proportion to its own maximum', () => {
  const ch = gm('blacksmithy'); const r = { id: 't', out: 'pickaxe', qty: 1, skill: 'blacksmithy', min: 40, lines: [{ form: 'ingot', qty: 4 }], prim: 'metal', defMat: 'iron' };
  const p = SF.craftPlan(ch, { items: [], ver: 0 }, r, 'iron'); assert.equal(p.qp, 'tool');
  const [e] = SF.craftOutputs(ch, p, true, {}, true); assert.equal(e.maxu, 150); assert.equal(SF.toolUses(e), 150);
  assert.equal(SF.sellPrice(e), SF.sellPrice({ id: 'pickaxe', qty: 1 })); e.uses = 75; assert.equal(SF.sellPrice(e), SF.sellPrice({ id: 'pickaxe', qty: 1, uses: 50 }));
});

test('exceptional food keeps the well-fed regen 25 % longer', () => {
  assert.equal(SF.fedFor({ id: 'cookedmeat', qty: 1 }), 300); assert.equal(SF.fedFor({ id: 'cookedmeat', qty: 1, quality: 'exceptional' }), 375);
});

test('the stored-item check knows the quality shape, old rows pass', () => {
  const row = (props: any, def = 'arrow') => R.checkStoredItem({ item_def: def, qty: 5, container: 'pack', slot: null, props });
  assert.equal(row(undefined), null); assert.equal(row({}), null); assert.equal(row({ quality: 'exceptional', maker: 'Aldric' }), null);
  assert.equal(row({ quality: 'legendary' }), 'bad quality'); assert.equal(row({ maker: { x: 1 } }), 'bad maker'); assert.equal(row({ maker: 'x'.repeat(41) }), 'bad maker');
  assert.equal(R.checkStoredItem({ item_def: 'pickaxe', qty: 1, container: 'pack', slot: null, props: { uses: 140, maxu: 150 } }), null);
  assert.equal(R.checkStoredItem({ item_def: 'pickaxe', qty: 1, container: 'pack', slot: null, props: { uses: 140 } }), 'bad uses');
  assert.equal(R.checkStoredItem({ item_def: 'pickaxe', qty: 1, container: 'pack', slot: null, props: { uses: 50 } }), null);
});

/* CRAFT-07: the housing-goods catalogue. Wooden pieces are wood-primary: any wood, kept on the item, named for it, checked at load. */
test('CRAFT-07: a carpenter picks the wood of a piece of furniture; it is kept, named, gated and checked', () => {
  const F = SF.FURN; assert.ok(F.LIST.length >= 70, 'the catalogue has grown: ' + F.LIST.length);
  const wooden = F.LIST.filter((r: any[]) => F.BY[r[0]].wood); assert.ok(wooden.length >= 50, 'many pieces are wood-primary: ' + wooden.length);
  for (const [id] of F.LIST) { const r = SF.RECIPE[id], d = SF.ITEMS[id]; assert.ok(r && d && d.cat === 'furniture' && d.nosell, id);
    for (const ln of SF.recipeLines(r)) assert.ok(ln.form === 'log' || SF.ITEMS[ln.item], id + ' line ' + (ln.item || ln.form)); }
  const bookcase = SF.RECIPE.fn_bookcase; assert.equal(bookcase.prim, 'wood');
  const pack = () => ({ items: [SF.newItem('log_oak', 20), SF.newItem('pine', 20), SF.newItem('knife', 1)], ver: 0 });
  // oak is worked from Carpentry 65: a 50 carpenter makes the pine bookcase, not the oak one
  const mid = gm('carpentry'); mid.skills.carpentry.v = 600;
  assert.ok(SF.craftPlan(mid, pack(), bookcase, 'pine').ok); assert.match(SF.craftPlan(mid, pack(), bookcase, 'oak').reason, /needs Carpentry 65/);
  const ch = gm('carpentry'), pk = pack(), plan = SF.craftPlan(ch, pk, bookcase, 'oak'); assert.ok(plan.ok, plan.reason);
  assert.equal(plan.lines.map((l: any) => l.id).join(), 'log_oak');
  const res = SF.craftAttempt(ch, pk, plan, () => 0, null, {}); assert.ok(res.success);
  const it = pk.items.find((i: any) => i.id === 'fn_bookcase'); assert.equal(it.material, 'oak'); assert.equal(SF.itemName(it), 'Oak bookcase');
  assert.equal(SF.count(pk, 'log_oak'), 20 - bookcase.lines[0].qty);
  assert.equal(SF.itemName({ id: 'fn_bookcase', qty: 1 }), 'Bookcase', 'an old piece with no wood keeps its name');
  const row = (props: any) => ({ item_def: 'fn_bookcase', qty: 1, container: 'house', slot: null, props });
  assert.equal(R.checkStoredItem(row({ material: 'oak', quality: 'exceptional', fr: 1 })), null);
  assert.equal(R.checkStoredItem(row({ material: 'iron' })), 'bad material'); assert.equal(R.checkStoredItem(row({ material: 7 })), 'bad material');
  // the wood a piece is drawn in: its painting is fw_<painting>_<wood>; no wood, or a piece with no painting, draws the stand-in
  assert.equal(F.woodArt('fn_wardrobe', 'oak', 0).join(), 'fw_wardrobe_oak,0'); assert.equal(F.woodArt('fn_wardrobe', 'oak', 1).join(), 'fw_wardrobe_oak,1');
  assert.equal(F.woodArt('fn_wardrobe', null, 0), null); assert.equal(F.woodArt('fn_wardrobe', 'iron', 0), null); assert.equal(F.woodArt('fn_bed', 'oak', 0).join(), 'fw_bed_oak,0'); assert.equal(F.woodArt('fn_bookcase', 'oak', 0).join(), 'fw_bookcase_oak,0'); assert.equal(F.woodArt('fn_stall_bread', 'oak', 0), null);
  assert.equal(F.woodOf({ id: 'fn_wardrobe', material: 'yew' }), 'yew'); assert.equal(F.woodOf({ id: 'fn_wardrobe', material: 'iron' }), null);
  // metal and cloth pieces take no wood
  assert.equal(SF.RECIPE.fn_brazier.prim, undefined); assert.equal(SF.RECIPE.fn_curtain.prim, undefined);
});
