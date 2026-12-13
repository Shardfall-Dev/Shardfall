<script>
/* Shardfall furniture and house decorating (SBX-1a, docs/design/SANDBOX_AUDIT_2.md; docs/design/FURNITURE.md).
   Pure, renderer-free, network-free. Extends the rules module (SF) with SF.FURN: the furniture pieces, the items they are, the
   recipes that make them (Carpentry for the wooden pieces, Tailoring for rugs and the dress form, Tinkering for the candelabra and
   the mirror), and the two rules a placed piece follows in a house: turning it (one step through its facings) and nudging it (a
   quarter pace along one of the floor's two axes, never closer than SF.FURN.WALL to the floor's edge). The same file is evaluated by
   the server (shared/game-rules-adapter.js), so offline and online follow one set of rules.
   A piece is an ordinary tradeable item (cat 'furniture'): crafted into the backpack, carried, traded, sold on a player vendor,
   locked down in a house (shared/housing.js H.downRefusal; it counts as one lock down) where it is drawn as the piece itself, not an
   icon. Its facing is the item's own prop `fr` (0 when it has none), so it is saved with the item everywhere: the offline save's
   house, the server's game.house_items row. Merchants do not buy furniture (nosell): it is made for homes and for other players.
   The art is the town kit's and the interiors' own paintings (src/envkit-art*.js; src/furniture-ui.js draws them): a facing is a
   painting, or a painting mirrored (in the 2:1 isometric view a left-right mirror is the same piece turned a quarter). */
(function (root) {
const SF = root.SF; if (!SF || !SF.ITEMS || SF.FURN) return;

const F = { VERSION: '1.0.0', STEP: .25, WALL: .3, CAT: 'Furniture' };
/* [id, name, kg, skill, min, diff, inputs, facings, opts]. facings: [art id, mirrored?] per facing, in turning order. opts.flat: lies
   on the floor (a rug: drawn under everything else); opts.anchor: [x, y] the painting's anchor when the kit's does not sit at the
   piece's middle. Skill windows step from 0 to 90 so every piece teaches its own band (SK.routes reads the recipes). */
const B = (id) => [[id], [id, 1]];
F.LIST = [
  ['fn_stool', 'Stool', 3, 'carpentry', 0, 15, { pine: 3 }, [['int_stool']]],
  ['fn_crates', 'Stacked crates', 6, 'carpentry', 5, 20, { pine: 4 }, B('td_crates')],
  ['fn_bench', 'Plain bench', 6, 'carpentry', 10, 25, { pine: 5 }, B('bench_oak')],
  ['fn_chair', 'Wooden chair', 4, 'carpentry', 10, 30, { pine: 4 }, [['td_chair_se'], ['td_chair_sw'], ['td_chair_nw'], ['td_chair_ne']]],
  ['fn_chest', 'Wooden chest', 8, 'carpentry', 15, 35, { pine: 6, ironshard: 2 }, B('int_chest')],
  ['fn_barrels', 'Barrels', 10, 'carpentry', 20, 40, { pine: 8, ironshard: 2 }, B('td_barrels')],
  ['fn_table', 'Small table', 8, 'carpentry', 20, 40, { pine: 6 }, B('int_table')],
  ['fn_cabinet', 'Cabinet', 10, 'carpentry', 25, 45, { pine: 7 }, B('int_counter')],
  ['fn_table_long', 'Long table', 14, 'carpentry', 30, 50, { pine: 10 }, B('int_table_long')],
  ['fn_table_round', 'Round tavern table', 10, 'carpentry', 35, 55, { pine: 7 }, [['td_inn_table']]],
  ['fn_keg', 'Ale keg', 12, 'carpentry', 35, 55, { pine: 8, ironshard: 2 }, B('td_inn_keg')],
  ['fn_bottle_rack', 'Bottle rack', 12, 'carpentry', 35, 55, { pine: 8 }, B('td_inn_shelf_bottles')],
  ['fn_settle', 'Cushioned settle', 14, 'carpentry', 40, 60, { pine: 8, cloth: 2 }, B('td_inn_settle')],
  ['fn_pantry', 'Pantry shelf', 14, 'carpentry', 40, 60, { pine: 9 }, B('td_shelf_provisions')],
  ['fn_desk', 'Writing desk', 12, 'carpentry', 45, 65, { pine: 8 }, B('int_desk')],
  ['fn_bookcase', 'Bookcase', 16, 'carpentry', 50, 70, { pine: 10 }, B('int_shelf')],
  ['fn_curio', 'Curio shelf', 14, 'carpentry', 55, 75, { pine: 10 }, B('td_scroll_shelf')],
  ['fn_bed', 'Bed', 20, 'carpentry', 55, 75, { pine: 12, cloth: 4 }, B('int_bed')],
  ['fn_screen', 'Folding screen', 8, 'carpentry', 60, 80, { pine: 6, cloth: 4 }, B('kp_screen')],
  ['fn_banquet', 'Laid banquet table', 24, 'carpentry', 70, 90, { pine: 16, cloth: 2 }, B('td_inn_table_long')],
  ['fn_rug_blue', 'Woven rug', 3, 'tailoring', 25, 45, { cloth: 6 }, B('kp_rug'), { flat: true }],
  ['fn_rug_red', 'Bordered red rug', 4, 'tailoring', 35, 55, { cloth: 8 }, B('td_inn_rug'), { flat: true, anchor: [54, 28] }],
  ['fn_dress_form', 'Dress form', 6, 'tailoring', 45, 65, { cloth: 3, pine: 2 }, [['td_dress_form']]],
  ['fn_candelabra', 'Candelabra', 5, 'tinkering', 40, 60, { ironbar: 2, ironshard: 2 }, [['td_candelabra']]],
  ['fn_mirror', 'Standing mirror', 8, 'tinkering', 60, 80, { ironbar: 2, pine: 3 }, B('kp_mirror')]];
const TOOL = { carpentry: 'knife', tailoring: 'sewkit', tinkering: 'tongs' };
F.BY = {};
for (const [id, n, kg, skill, min, diff, inputs, facings, o] of F.LIST) {
  const opts = o || {}, price = Math.round(Object.entries(inputs).reduce((a, [k, q]) => a + (SF.PRICES[k] || 2) * q, 0) * 1.5 + diff);
  F.BY[id] = { id, n, skill, facings, flat: !!opts.flat, anchor: opts.anchor || null };
  SF.ITEMS[id] = { id, n, kg, cat: 'furniture', furn: true, trade: true, nosell: true };
  SF.PRICES[id] = price;   // what the piece is worth (a vendor's owner sets the real price); merchants never buy it (nosell)
  SF.RECIPES.push({ id, name: n, out: id, qty: 1, skill, min, diff, station: 'bench', tool: TOOL[skill], cat: F.CAT, inputs: Object.assign({}, inputs) });
}
if (typeof SF.reindexRecipes === 'function') SF.reindexRecipes(); else SF.RECIPE && F.LIST.forEach(r => { SF.RECIPE[r[0]] = SF.RECIPES.find(x => x.id === r[0]); });

F.is = it => !!(it && F.BY[it.id]);
/* a piece's facing: its prop fr, a whole number below its facings' count, else 0 */
F.facing = it => { const p = it && F.BY[it.id]; if (!p) return 0; const r = it.fr; return Number.isSafeInteger(r) && r >= 0 && r < p.facings.length ? r : 0; };
/* the facing one turn on (the same when the piece has only one) */
F.turned = it => { const p = it && F.BY[it.id]; return p ? (F.facing(it) + 1) % p.facings.length : 0; };
/* the painting of a facing: [art id, mirrored (0 or 1)] */
F.art = (id, fr) => { const p = F.BY[id]; if (!p) return null; const f = p.facings[Number.isSafeInteger(fr) && fr >= 0 && fr < p.facings.length ? fr : 0]; return [f[0], f[1] ? 1 : 0]; };
/* nudging: dir is one of F.DIRS (along the floor's x or y axis, a quarter pace); the spot must keep WALL from every edge of the
   floor (insideTile(tx, ty): that whole tile is the house's floor). The new spot, rounded to hundredths, or null. */
F.DIRS = { xm: [-1, 0], xp: [1, 0], ym: [0, -1], yp: [0, 1] };
F.spotOk = (insideTile, x, y) => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false; const g = F.WALL;
  for (const [dx, dy] of [[0, 0], [-g, -g], [g, -g], [-g, g], [g, g]]) if (!insideTile(Math.floor(x + dx), Math.floor(y + dy))) return false;
  return true;
};
F.nudged = (insideTile, x, y, dir) => {
  const d = Object.prototype.hasOwnProperty.call(F.DIRS, dir) ? F.DIRS[dir] : null; if (!d) return null;
  const nx = Math.round((x + d[0] * F.STEP) * 100) / 100, ny = Math.round((y + d[1] * F.STEP) * 100) / 100;
  return F.spotOk(insideTile, nx, ny) ? { x: nx, y: ny } : null;
};
/* the refusal for turning or nudging a lock down (o: { role, inside, near, it }), or null */
F.arrangeRefusal = o => {
  if (!o || !F.is(o.it)) return 'Only furniture can be turned or moved.';
  if (o.role !== 'owner' && o.role !== 'coowner') return 'Only the owner or a co-owner may arrange the house.';
  if (!o.inside || !o.near) return 'Walk up to it.';
  return null;
};
SF.FURN = F;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
