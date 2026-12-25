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
   painting, or a painting mirrored (in the 2:1 isometric view a left-right mirror is the same piece turned a quarter).
   SBX-1b: five of the pieces are home crafting stations (a small forge, an anvil, a workbench, an alchemy table, a stone hearth;
   CRAFT-06 adds the spinning wheel and the loom):
   made by crafters or bought from keepers, and once locked down they are stations for the house's owner, co-owners and friends. */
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
  ['fn_mirror', 'Standing mirror', 8, 'tinkering', 60, 80, { ironbar: 2, pine: 3 }, B('kp_mirror')],
  /* CRAFT-07: the housing-goods catalogue. Art: stand-ins from the town kit's own paintings until the dedicated pieces are rendered
     (tools/envkit/furniture_pack.py, docs/design/FURNITURE.md "CRAFT-07"); each piece below says the painting it borrows. */
  // seating and tables
  ['fn_bench_garden', 'Garden bench', 7, 'carpentry', 12, 27, { pine: 5 }, B('td_bench_wood')],
  ['fn_armchair', 'Fireside armchair', 10, 'carpentry', 42, 62, { pine: 6, cloth: 3 }, [['td_inn_settle_e'], ['td_inn_settle_e', 1]]],
  ['fn_table_trestle', 'Trestle table', 12, 'carpentry', 28, 48, { pine: 8 }, B('td_inn_table_long')],
  ['fn_high_seat', 'High-backed seat', 18, 'carpentry', 75, 92, { pine: 14, cloth: 4, ironshard: 4 }, B('kp_throne')],
  // storage
  ['fn_wardrobe', 'Tall wardrobe', 18, 'carpentry', 48, 68, { pine: 11 }, B('kp_bookcase')],
  ['fn_linen_press', 'Linen press', 14, 'carpentry', 42, 62, { pine: 8, cloth: 2 }, B('td_shelf_cloth')],
  ['fn_apothecary_shelf', 'Apothecary shelf', 12, 'carpentry', 45, 65, { pine: 8, vial: 2 }, B('td_shelf_potions')],
  ['fn_dresser', 'Chest of drawers', 12, 'carpentry', 32, 52, { pine: 7 }, B('int_counter')],
  ['fn_strongbox', 'Iron-bound strongbox', 12, 'carpentry', 40, 60, { pine: 6, ironbar: 2 }, B('int_strongbox')],
  ['fn_cask_rack', 'Cask rack', 16, 'carpentry', 38, 58, { pine: 10, ironshard: 2 }, B('td_cask_rack')],
  ['fn_firewood', 'Firewood stack', 8, 'carpentry', 0, 12, { pine: 4 }, [['td_firewood']]],
  ['fn_fish_crates', 'Fish crates', 8, 'carpentry', 8, 23, { pine: 5 }, [['td_fish_crates']]],
  ['fn_handcart', 'Handcart', 20, 'carpentry', 55, 75, { pine: 12, ironshard: 4 }, B('td_handcart')],
  ['fn_sacks', 'Grain sacks', 6, 'tailoring', 10, 28, { cloth: 5 }, [['td_sacks']]],
  // display furniture and shop counters
  ['fn_weapon_rack', 'Weapon rack', 14, 'carpentry', 35, 55, { pine: 8, ironshard: 2 }, B('td_weapon_rack')],
  ['fn_polearm_rack', 'Polearm rack', 14, 'carpentry', 40, 60, { pine: 9, ironshard: 2 }, B('td_polearm_rack')],
  ['fn_bow_rack', 'Bow rack', 10, 'carpentry', 35, 55, { pine: 7 }, B('td_bow_rack')],
  ['fn_shield_display', 'Shield display', 10, 'carpentry', 38, 58, { pine: 7, ironshard: 2 }, B('td_shield_display')],
  ['fn_armour_stand', 'Armour stand', 12, 'carpentry', 45, 65, { pine: 7, cloth: 2 }, B('td_armor_leather')],
  ['fn_jewel_table', "Jeweller's display table", 12, 'carpentry', 55, 75, { pine: 9, cloth: 2 }, B('td_jewel_table')],
  ['fn_instrument_stand', 'Instrument stand', 8, 'carpentry', 40, 60, { pine: 6 }, B('td_instruments')],
  ['fn_butcher_block', "Butcher's block", 20, 'carpentry', 25, 45, { pine: 10, ironshard: 2 }, B('td_butcher_block')],
  ['fn_stall_bread', 'Bread stall', 24, 'carpentry', 45, 65, { pine: 12, cloth: 4 }, B('td_stall_bread')],
  ['fn_stall_produce', 'Produce stall', 24, 'carpentry', 45, 65, { pine: 12, cloth: 4 }, B('td_stall_produce')],
  ['fn_stall_fish', 'Fishmonger stall', 24, 'carpentry', 45, 65, { pine: 12, cloth: 4 }, B('td_stall_fish')],
  ['fn_stall_meat', 'Butcher stall', 24, 'carpentry', 48, 68, { pine: 12, cloth: 4 }, B('td_stall_meat')],
  ['fn_stall_cloth', 'Cloth stall', 24, 'carpentry', 50, 70, { pine: 12, cloth: 6 }, B('td_stall_cloth')],
  ['fn_stall_pottery', 'Pottery stall', 24, 'carpentry', 50, 70, { pine: 12, cloth: 4 }, B('td_stall_pottery')],
  // signs
  ['fn_signpost', 'Signpost', 8, 'carpentry', 8, 23, { pine: 4 }, B('td_signpost')],
  ['fn_hanging_sign', 'Hanging shop sign', 6, 'carpentry', 30, 50, { pine: 4, ironshard: 2 }, B('int_signpost')],
  ['fn_notice_board', 'Notice board', 12, 'carpentry', 25, 45, { pine: 8, ironshard: 1 }, B('td_notice_board')],
  // decorative wood and garden
  ['fn_planter', 'Planter box', 10, 'carpentry', 10, 25, { pine: 5 }, B('td_planter_box')],
  ['fn_flowerpots', 'Flower pots', 6, 'carpentry', 5, 20, { pine: 3 }, [['td_flowerpots']]],
  ['fn_trough', 'Water trough', 14, 'carpentry', 12, 27, { pine: 7 }, B('td_trough')],
  ['fn_herb_rack', 'Herb drying rack', 8, 'carpentry', 20, 40, { pine: 5 }, B('td_herb_rack')],
  ['fn_hide_frame', 'Hide stretching frame', 10, 'carpentry', 22, 42, { pine: 6 }, B('td_hide_rack')],
  ['fn_hitching_rail', 'Hitching rail', 10, 'carpentry', 12, 27, { pine: 6 }, B('td_hitching_rail')],
  ['fn_cart_wheel', 'Cart wheel', 8, 'carpentry', 30, 50, { pine: 4, ironshard: 2 }, [['td_cart_wheel']]],
  ['fn_dummy', 'Training dummy', 14, 'carpentry', 20, 40, { pine: 8, cloth: 2 }, [['int_dummy']]],
  // light and cloth hangings (tinkering and tailoring)
  ['fn_lantern_stand', 'Standing lantern', 6, 'tinkering', 25, 45, { ironbar: 2, ironshard: 1 }, [['td_lantern']]],
  ['fn_lantern_double', 'Double lantern post', 9, 'tinkering', 40, 60, { ironbar: 3, ironshard: 2 }, [['td_lantern_double']]],
  ['fn_torch_post', 'Torch post', 8, 'tinkering', 20, 40, { ironbar: 2, pine: 2 }, [['td_torch_post']]],
  ['fn_brazier', 'Iron brazier', 12, 'tinkering', 35, 55, { ironbar: 3 }, [['td_brazier']]],
  ['fn_curtain', 'Heavy curtain', 5, 'tailoring', 35, 55, { cloth: 8 }, B('kp_curtain')],
  ['fn_banner_blue', 'Blue house banner', 4, 'tailoring', 30, 50, { cloth: 6, pine: 1 }, [['td_banner_blue']]],
  ['fn_banner_red', 'Red house banner', 4, 'tailoring', 30, 50, { cloth: 6, pine: 1 }, [['td_banner_red']]],
  /* SBX-1b: home crafting stations. opts.station: the kind of crafting station it is once locked down in a house (game.js STATIONS,
     server craft.ts stationFor), for the house's owner, co-owners and friends only (F.stationUser); opts.at: where it is made (the
     forge and anvil at an anvil with a forge alongside, as smiths make everything else); opts.price: what a keeper asks for it (the
     shops in src/furniture-ui.js F.SHOPS), above what its materials are worth so buying is the dearer road and a gold sink. */
  ['fn_forge', 'Small forge', 30, 'blacksmithy', 50, 75, { ironbar: 12, pine: 6 }, B('forge_hearth'), { station: 'forge', at: 'anvil', price: 900 }],
  ['fn_anvil', 'Anvil', 25, 'blacksmithy', 40, 65, { ironbar: 10 }, B('anvil_stump'), { station: 'anvil', at: 'anvil', price: 600 }],
  ['fn_workbench', 'Workbench', 18, 'carpentry', 40, 60, { pine: 14, ironshard: 4 }, B('int_workbench'), { station: 'bench', price: 350 }],
  ['fn_alchemy', 'Alchemy table', 10, 'tinkering', 45, 65, { pine: 6, ironbar: 1, vial: 4 }, B('td_alchemy_table'), { station: 'still', price: 450 }],
  ['fn_hearth', 'Stone hearth', 35, 'carpentry', 60, 80, { pine: 10, ironbar: 4 }, B('td_inn_fireplace'), { station: 'fire', price: 700 }],
  /* CRAFT-06 (src/textiles.js): the spinning wheel and the loom, where wool and flax become yarn and thread and those become cloth.
     Stand-in paintings (the cart wheel, the folding screen) until the owner's Blender pieces (docs/design/TEXTILES.md §6). */
  ['fn_spinwheel', 'Spinning wheel', 9, 'carpentry', 30, 50, { pine: 8, ironshard: 2 }, B('td_cart_wheel'), { station: 'spin', price: 300 }],
  ['fn_loom', 'Loom', 22, 'carpentry', 45, 65, { pine: 16, ironshard: 4 }, B('kp_screen'), { station: 'loom', price: 500 }]];
const TOOL = { carpentry: 'knife', tailoring: 'sewkit', tinkering: 'tongs', blacksmithy: 'tongs' };
F.BY = {};
for (const [id, n, kg, skill, min, diff, inputs, facings, o] of F.LIST) {
  const opts = o || {}, price = opts.price || Math.round(Object.entries(inputs).reduce((a, [k, q]) => a + (SF.PRICES[k] || 2) * q, 0) * 1.5 + diff);
  F.BY[id] = { id, n, skill, facings, flat: !!opts.flat, anchor: opts.anchor || null, station: opts.station || null, wood: false };
  SF.ITEMS[id] = { id, n, kg, cat: 'furniture', furn: true, trade: true, nosell: true };
  SF.PRICES[id] = price;   // what the piece is worth (a vendor's owner sets the real price); merchants never buy it (nosell)
  const r = { id, name: n, out: id, qty: 1, skill, min, diff, station: opts.at || 'bench', tool: TOOL[skill], cat: F.CAT, inputs: Object.assign({}, inputs) };
  /* CRAFT-07: a piece a carpenter makes of logs is wood-primary like a bow or a shield: any wood the carpenter can work (its working
     gate raises the skill the piece needs), kept on the item as its material, named for it ("Oak bookcase"). The other lines stay items. */
  if (skill === 'carpentry' && inputs.pine) {
    r.prim = 'wood'; r.defMat = 'pine'; delete r.inputs;
    r.lines = [{ form: 'log', qty: inputs.pine }].concat(Object.entries(inputs).filter(([k]) => k !== 'pine').map(([item, qty]) => ({ item, qty })));
    Object.assign(SF.ITEMS[id], { prim: 'wood', base: n.toLowerCase() });
    F.BY[id].wood = true;
  }
  SF.RECIPES.push(r);
}
if (typeof SF.reindexRecipes === 'function') SF.reindexRecipes(); else SF.RECIPE && F.LIST.forEach(r => { SF.RECIPE[r[0]] = SF.RECIPES.find(x => x.id === r[0]); });

/* CRAFT-07: the wood a piece is made of draws in that wood once its painting is rendered (tools/envkit/kit_blender.py --kit furniture-v1:
   fw_<painting>_<wood>); until then, or for a wood or piece with no painting, the stand-in's own painting is drawn. A piece's wood is
   the item's own prop `material`. WOODART: piece id → the fw_ painting it takes. */
/* a piece not listed keeps its town painting in every wood: the painting is richer than a model would be (owner, 2026-12-18) */
F.WOODART = { fn_stool: 'stool', fn_crates: 'crates', fn_bench: 'plain_bench', fn_chest: 'chest', fn_table: 'small_table', fn_cabinet: 'cabinet_low',
  fn_table_long: 'long_table', fn_bottle_rack: 'bottle_rack', fn_settle: 'settle', fn_desk: 'desk', fn_bed: 'bed', fn_workbench: 'workbench',
  fn_table_trestle: 'trestle', fn_wardrobe: 'wardrobe', fn_armchair: 'armchair', fn_dresser: 'dresser', fn_strongbox: 'strongbox', fn_shield_display: 'shield_display',
  fn_trough: 'trough', fn_cart_wheel: 'cart_wheel', fn_dummy: 'dummy', fn_spinwheel: 'spinwheel', fn_loom: 'loom',
  fn_table_round: 'round_table', fn_bench_garden: 'bench_garden', fn_bookcase: 'bookcase', fn_weapon_rack: 'weapon_rack', fn_bow_rack: 'bow_rack',
  fn_notice_board: 'notice_board', fn_planter: 'planter', fn_hitching_rail: 'hitching_rail', fn_signpost: 'signpost', fn_herb_rack: 'herb_rack',
  fn_hide_frame: 'hide_frame', fn_linen_press: 'linen_press', fn_cask_rack: 'cask_rack',   // 2026-12-19: the housing goods that kept a town painting in every wood
  fn_chair: ['chair_se', 'chair_sw', 'chair_nw', 'chair_ne'] };   // a painting per facing
/* housing goods whose borrowed painting was not of the thing itself: one with no recorded wood is drawn in pine */
F.PINEDEF = new Set(['fn_wardrobe', 'fn_dresser', 'fn_table_trestle', 'fn_armchair', 'fn_strongbox', 'fn_shield_display', 'fn_cart_wheel', 'fn_spinwheel', 'fn_loom']);
F.woodOf = it => { const m = it && it.material; return typeof m === 'string' && Object.prototype.hasOwnProperty.call(SF.WOOD, m) ? m : null; };
/* the wood painting for a piece made of a wood and a facing: [art id, mirrored], or null (the stand-in is drawn) */
F.woodArt = (id, mat, fr) => {
  let w = F.WOODART[id]; if (!w || !mat || !Object.prototype.hasOwnProperty.call(SF.WOOD, mat)) return null;
  const a = F.art(id, fr); if (Array.isArray(w)) w = w[F.facing({ id, fr })] || w[0];
  return ['fw_' + w + '_' + mat, a ? a[1] : 0];
};

F.is = it => !!(it && F.BY[it.id]);
/* SBX-1c (the house decorator, docs/design/FURNITURE.md): every lock down can be arranged, not only furniture. A piece of furniture turns
   through its own facings; anything else (a rare, a candle, a book) has two, as itself and mirrored (its backpack picture drawn the
   other way round). The facing is the item's prop fr, its height above the floor its prop fz (absent = on the floor). */
F.facingsOf = it => { const p = it && F.BY[it.id]; return p ? p.facings.length : it && it.id ? 2 : 1; };
/* a piece's facing: its prop fr, a whole number below its facings' count, else 0 */
F.facing = it => { if (!it) return 0; const n = F.facingsOf(it), r = it.fr; return Number.isSafeInteger(r) && r >= 0 && r < n ? r : 0; };
/* the facing one turn on (the same when the piece has only one) */
F.turned = it => it ? (F.facing(it) + 1) % F.facingsOf(it) : 0;
/* the painting of a facing: [art id, mirrored (0 or 1)] */
F.art = (id, fr) => { const p = F.BY[id]; if (!p) return null; const f = p.facings[Number.isSafeInteger(fr) && fr >= 0 && fr < p.facings.length ? fr : 0]; return [f[0], f[1] ? 1 : 0]; };
/* nudging: dir is one of F.DIRS (along the floor's x or y axis; a quarter pace, or F.FINE when fine); the spot must keep WALL from every
   edge of the floor (insideTile(tx, ty): that whole tile is the house's floor). The new spot, rounded to hundredths, or null. */
F.DIRS = { xm: [-1, 0], xp: [1, 0], ym: [0, -1], yp: [0, 1] };
F.FINE = .05;
F.spotOk = (insideTile, x, y) => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false; const g = F.WALL;
  for (const [dx, dy] of [[0, 0], [-g, -g], [g, -g], [-g, g], [g, g]]) if (!insideTile(Math.floor(x + dx), Math.floor(y + dy))) return false;
  return true;
};
F.nudged = (insideTile, x, y, dir, fine) => {
  const d = Object.prototype.hasOwnProperty.call(F.DIRS, dir) ? F.DIRS[dir] : null; if (!d) return null; const st = fine ? F.FINE : F.STEP;
  const nx = Math.round((x + d[0] * st) * 100) / 100, ny = Math.round((y + d[1] * st) * 100) / 100;
  return F.spotOk(insideTile, nx, ny) ? { x: nx, y: ny } : null;
};
/* SBX-1c: height. Raising or lowering moves a lock down Z.STEP (Z.FINE when fine) up or down, from the floor (0) to Z.MAX: about the top
   of a tall shelf, under the ceiling (a house's walls stand about 2.6 high: src/housing-ui.js). Stacking is by eye, as in the old game:
   a plate raised to a table's top stands on it. The height of a lock down: its prop fz, rounded to hundredths, within 0..Z.MAX, else 0. */
F.Z = { STEP: .1, FINE: .02, MAX: 2.4 };
F.height = it => { const z = it && it.fz; return typeof z === 'number' && Number.isFinite(z) && z > 0 ? Math.min(F.Z.MAX, Math.round(z * 100) / 100) : 0; };
F.LIFTS = ['up', 'down'];
/* the new height one step up or down, or null when it will go no further that way */
F.lifted = (z, dir, fine) => {
  if (!F.LIFTS.includes(dir)) return null; const st = fine ? F.Z.FINE : F.Z.STEP, h = Number.isFinite(z) && z > 0 ? z : 0;
  if (dir === 'up' ? h >= F.Z.MAX - 1e-9 : h <= 1e-9) return null;
  const n = Math.round(Math.max(0, Math.min(F.Z.MAX, h + (dir === 'up' ? st : -st))) * 100) / 100; return n;
};
/* sets an item's height (0 takes the prop away) */
F.setHeight = (it, z) => { if (z > 0) it.fz = z; else delete it.fz; };
/* what a lock down keeps of its arranging when it goes back to a pack: furniture keeps its facing (it is still that piece turned), nothing
   keeps a height, and anything else forgets its mirroring (so it stacks again with its like) */
F.unplace = it => { if (!it) return it; delete it.fz; if (!F.is(it)) delete it.fr; return it; };
/* the refusal for arranging a lock down (o: { role, inside, near, it }), or null */
F.arrangeRefusal = o => {
  if (!o || !o.it || !o.it.id) return 'That is not locked down here.';
  if (o.role !== 'owner' && o.role !== 'coowner') return 'Only the owner or a co-owner may arrange the house.';
  if (!o.inside || !o.near) return 'Walk up to it.';
  return null;
};
/* SBX-1b: home crafting stations. The kind of station a piece is (forge, anvil, bench, still, fire; CRAFT-06 spin, loom), or null; who may work at one:
   the house's owner, co-owners and friends (H.roleOf), never visitors or the banned (era: a house's tools were its people's). */
F.stationOf = id => (F.BY[id] && F.BY[id].station) || null;
F.STATIONS = F.LIST.filter(r => r[8] && r[8].station).map(r => r[0]);
F.stationUser = role => role === 'owner' || role === 'coowner' || role === 'friend';
F.STATION_NO = 'Only the owner, co-owners and friends of this house may work there.';
/* the keepers who sell the stations (shop role → pieces), the same offline (src/furniture-ui.js) and online (economy.json shops) */
F.SHOPS = { smith: ['fn_forge', 'fn_anvil'], miner: ['fn_anvil'], carpenter: ['fn_workbench', 'fn_hearth'], workshop: ['fn_workbench', 'fn_hearth'], tinker: ['fn_workbench'], apothecary: ['fn_alchemy'], tailor: ['fn_spinwheel', 'fn_loom'] };
/* SBX-9: rares (docs/design/RARES.md). Decorations that are never made and never sold by a keeper: they turn up seldom, on a
   dungeon's boss, on strong creatures anywhere, in a deep dungeon chest, in a dug treasure chest, and in the Hearthwake season on
   the creatures of the wilds. A rare is a piece of furniture in every other way (F.BY: drawn as itself, turned and nudged, one lock
   down) and an ordinary item (traded, carried, lost on death, sold on a player vendor at its owner's price), but it has no recipe
   and no merchant buys it (nosell): it is worth only what another player will give, so it prints no gold. It has no stats and no
   use in a fight. Its art is a dungeon kit's or the winter kit's own painting (src/envkit-art-*.js). The same rolls run offline
   (game.js killMon, chestLoot, treasureLoot) and online (server items.ts rollLoot, chests.ts chestLoot, treasure.ts treasureLoot).
   [id, name, kg, source, facings, flavour]. source: the dungeon whose boss drops it (bell, keep, deep, maw, crypt, wyrm) or winter. */
const RARE = { VERSION: '1.0.0',
  /* chances: a boss's kill (one of its own dungeon's rares), a strong creature's (diff 75 up, any dungeon rare), a tier 2 chest, a dug
     treasure chest by its map's level, a creature of the wilds (diff 20 up) while Hearthwake runs (a winter rare) */
  CH: { boss: .12, strong: .004, strongDiff: 75, chest: .02, tmap: [0, .02, .03, .05, .07, .1], winter: .008, winterDiff: 20 },
  BOSS: { bellkeeper: 'bell', false_king: 'keep', hollow_mother: 'deep', gilded_wyrm: 'maw', lich_lord: 'crypt', sorrow_lich: 'crypt', archdaemon: 'wyrm' },
  LIST: [
    ['rare_drowned_bell', 'Drowned chapel bell', 30, 'bell', B('sb_bell'), 'Green with the sea. It has not rung since the chapel went under.'],
    ['rare_brine_lantern', 'Brine-green lantern', 4, 'bell', B('sb_lantern'), 'Its glass is crusted with salt; the light inside never quite goes out.'],
    ['rare_sea_anchor', 'Sea-worn anchor', 40, 'bell', B('sb_anchor'), 'From a ship nobody remembers the name of.'],
    ['rare_liar_masks', "Heap of liars' masks", 6, 'keep', B('kp_masks'), "Every face the False King's court ever wore."],
    ['rare_chess_game', 'Unfinished chess game', 12, 'keep', B('kp_chess'), 'White to move. White has been thinking for a hundred years.'],
    ['rare_herald_statue', 'Statue of a nameless herald', 45, 'keep', B('kp_statue'), 'The plaque was chiselled off. Someone wanted him forgotten.'],
    ['rare_deepglow', 'Deepglow crystals', 15, 'deep', B('hd_crystals'), 'Cut from the walls far below Hollowdeep. They glow faintly in the dark.'],
    ['rare_glowcap', 'Glowcap cluster', 3, 'deep', B('hd_fungus_a'), 'It keeps growing, slowly, wherever it is set down.'],
    ['rare_last_lantern', "The last miner's lantern", 4, 'deep', B('hd_lantern'), 'Found beside the Hollow Mother. Its owner was not.'],
    ['rare_gilt_idol', 'Gilded idol', 20, 'maw', B('gm_idol'), 'Gold leaf over cheap stone, as everything in the Maw.'],
    ['rare_moneylender_scale', "Moneylender's balance", 8, 'maw', B('gm_balance'), 'One pan is always a little heavier than the other.'],
    ['rare_coiled_serpent', 'Coiled serpent statue', 40, 'maw', B('gm_serpent_statue'), 'Carved by the wyrm-worshippers. Its eyes follow you.'],
    ['rare_ghostlight', 'Ghostlight lamp', 5, 'crypt', B('sr_ghostlamp'), 'It burns cold and pale, and never needs oil.'],
    ['rare_grave_angel', 'Weeping grave angel', 50, 'crypt', B('sr_angel'), 'Damp under the eyes, whatever the weather.'],
    ['rare_mourning_bell', 'Mourning bell', 10, 'crypt', B('sr_funeral_bell'), 'Rung once for every burial at Sorrowstone. It has rung a great deal.'],
    ['rare_tithe_bowl', 'Empty tithe bowl', 8, 'wyrm', B('wh_tithe_bowl'), 'The Crimson Tithe has no more use for it.'],
    ['rare_cult_obelisk', 'Toppled cult obelisk', 60, 'wyrm', B('wh_obelisk'), 'Its carvings are best not read aloud.'],
    ['rare_hw_fir', 'Hearthwake fir', 25, 'winter', [['hw_tree_1'], ['hw_tree_2']], 'A fir dressed for the Hearthwake feast. Its needles never drop.'],
    ['rare_hw_lantern', 'Wreathed feast lantern', 6, 'winter', [['hw_lantern_1'], ['hw_lantern_2']], 'Hung at the Hearthwake feast, then kept, as the best ones are.']] };
/* stage 3 (docs/design/RARE_DROPS_PLAN.md §8): more decorations for DROPS, cut from paintings the kits already have. They are furniture like the
   rares above, but only DROPS hands them out: they stand in no RARE.POOL, so the old rolls (RARE.CH) never give one while DROPS is off.
   [id, name, kg, tier, where, facings, flavour]. where, the one place each comes from: 'den:' a dungeon, 'fam:' a creature family, 'reg:' a
   region (D.SHRINES), 'nam:' one named foe. */
RARE.MORE = [
  ['rare_leviathan_rib', 'Leviathan rib cage', 55, 1, 'den:bell', B('sb_ribs'), 'Whatever it belonged to swam under the chapel for a long time.'],
  ['rare_drowned_chain', 'Coil of drowned chain', 25, 1, 'den:bell', B('sb_chain'), 'It held the bell up. Then it held the bell down.'],
  ['rare_drowned_altar', 'Drowned altar', 60, 2, 'den:bell', B('sb_altar'), 'Weed grows in the carving. Something still polishes the top.'],
  ['rare_lying_mirror', 'Gilt mirror that lies', 18, 1, 'den:keep', B('kp_gilt_mirror'), 'You look well in it. Everyone does.'],
  ['rare_fallen_chandelier', 'Fallen chandelier', 30, 1, 'den:keep', B('kp_chandelier_fallen'), 'Half its candles went on burning where it fell.'],
  ['rare_fallen_banner', 'Banner of a fallen court', 6, 2, 'den:keep', B('kp_banner'), 'No herald living can name the arms on it.'],
  ['rare_last_cart', "The last shift's cart", 45, 1, 'den:deep', B('hd_cart'), 'Still loaded. Nobody came up to empty it.'],
  ['rare_star_moss', 'Cushion of star moss', 4, 1, 'den:deep', B('hd_fungus_b'), 'It glows brighter when the room is quiet.'],
  ['rare_old_crusher', 'Blue-ore crusher', 60, 2, 'den:deep', B('hd_crusher'), 'Its hopper is full of a blue ore no smith has a name for.'],
  ['rare_shed_skin', 'Shed wyrm skin', 5, 1, 'den:maw', B('gm_shed_skin'), 'Thin as paper. The rest of the wyrm has grown since.'],
  ['rare_gilt_urn', 'Gilded urn', 12, 1, 'den:maw', B('gm_urn'), 'Heavy at the bottom and stoppered with wax. Best left so.'],
  ['rare_serpent_seat', 'Seat of the serpent', 60, 2, 'den:maw', B('gm_serpent_throne'), 'Comfortable, until you notice who is looking over your shoulder.'],
  ['rare_wyrm_eggs', 'Clutch of wyrm eggs, still warm', 20, 3, 'den:maw', B('gm_eggs'), 'They have been warm for years. Do not think about it.'],
  ['rare_ossuary_shelf', 'Ossuary shelf', 55, 1, 'den:crypt', B('sr_ossuary'), 'Every niche is labelled, in a hand that never tires.'],
  ['rare_untended_shrine', 'Shrine nobody tends', 50, 2, 'den:crypt', B('sr_shrine_lit'), 'The candles are always fresh.'],
  ['rare_cult_bell', 'Summoning bell of the Tithe', 50, 1, 'den:wyrm', B('wh_bell'), 'Struck three times it called them. Nobody has tried a fourth.'],
  ['rare_candle_tree', 'Candle tree of the Tithe', 25, 2, 'den:wyrm', B('wh_chandelier'), 'The wax is red all the way through.'],
  ['rare_vigil_candles', 'Vigil candles', 3, 1, 'fam:undead', B('sr_candles'), 'Lit by someone who meant to come back.'],
  ['rare_ash_urn', 'Ash urn of an unknown lord', 12, 1, 'fam:undead', B('sr_urn'), 'The name was worn away long before he was.'],
  ['rare_grave_wreath', 'Wreath that never wilts', 2, 1, 'fam:undead', B('sr_wreath'), 'It was dry when it was laid, and it has stayed so.'],
  ['rare_cold_brazier', 'Cold-flame brazier', 14, 1, 'fam:undead', B('sr_brazier'), 'White fire, and no warmth in it at all.'],
  ['rare_empty_coffin', 'Coffin, unclaimed', 30, 1, 'fam:undead', B('sr_coffin'), 'Its owner got up and left.'],
  ['rare_mourner', 'Hooded mourner', 55, 2, 'fam:undead', B('sr_mourner'), 'Whoever lifts the veil finds only more stone.'],
  ['rare_leaning_stones', 'Three leaning gravestones', 45, 2, 'fam:undead', B('sr_tombstones'), 'A family, by the way they lean together.'],
  ['rare_red_candles', 'Red cult candles', 3, 1, 'fam:tithe', B('wh_candles'), 'They burn down and are never any shorter.'],
  ['rare_tithe_idol', 'Horned idol of the Tithe', 40, 1, 'fam:tithe', B('wh_idol'), 'It faces the door, however you set it down.'],
  ['rare_tithe_cauldron', 'Cauldron that is never empty', 28, 1, 'fam:tithe', B('wh_cauldron'), 'Something in it is still turning over.'],
  ['rare_tithe_banner', 'Banner of the Crimson Tithe', 8, 2, 'fam:tithe', B('wh_banner'), 'The dye has not faded. It is not dye.'],
  ['rare_daemon_brazier', 'Daemon-lit brazier', 14, 1, 'fam:daemons', B('wh_brazier'), 'Nobody has ever fed it.'],
  ['rare_ratman_hoard', "Ratman's trinket hoard", 8, 2, 'fam:vermin', B('gm_hoard_small'), 'All of it glitters. None of it is gold.'],
  ['rare_stone_lion', 'Crownlands lion', 55, 1, 'reg:abeerdoom', B('td_statue_lion'), 'One of a pair. The other is still being looked for.'],
  ['rare_stone_knight', 'Stone knight', 55, 1, 'reg:abeerdoom', B('td_statue_knight'), 'He guarded a bridge that is no longer there.'],
  ['rare_sundial', 'Old sundial', 40, 1, 'reg:abeerdoom', B('td_sundial'), 'Right twice a day, and only if you turn it.'],
  ['rare_old_guard', 'Armour of the old guard', 35, 2, 'reg:abeerdoom', B('td_armor_royal'), 'For show. The straps gave out three kings ago.'],
  ['rare_flower_cart', 'Flower cart', 30, 1, 'reg:vespar', B('td_flower_cart'), 'It lost a market day and never went back.'],
  ['rare_washing_line', 'Washing line', 8, 1, 'reg:vespar', B('td_washing_line'), 'Still damp. It is always still damp.'],
  ['rare_wild_hives', 'Wild beehives', 15, 1, 'reg:vespar', B('td_beehives'), 'The bees moved out. The humming stayed.'],
  ['rare_garden_fountain', 'Garden fountain', 60, 2, 'reg:vespar', B('td_fountain'), 'Nobody has found where the water comes from.'],
  ['rare_canary_cage', 'Canary cage', 20, 1, 'reg:mynoc', B('hd_cage'), 'Too big for a canary. The miners would not say more.'],
  ['rare_pick_rack', "Old miners' pick rack", 18, 1, 'reg:mynoc', B('hd_pick_rack'), 'Each handle is worn to a different hand.'],
  ['rare_old_winch', 'Old winch', 40, 1, 'reg:mynoc', B('hd_winch'), 'It hauled up more than ore, once.'],
  ['rare_singing_stone', 'Singing stalagmite', 45, 2, 'reg:mynoc', B('hd_stalagmites'), 'Put your ear to it. The mountain is humming.'],
  ['rare_blossom_tree', 'Ever-blossom tree', 40, 1, 'reg:skara', B('td_tree_blossom'), 'In flower the whole year round, and never a fallen petal.'],
  ['rare_tall_cypress', 'Tall cypress', 35, 1, 'reg:skara', B('td_tree_cypress'), 'Dug up whole, with the wind still in it.'],
  ['rare_wishing_well', 'Wishing well', 60, 2, 'reg:skara', B('td_well'), 'The coins are gone. The wishes are not.'],
  ['rare_college_candelabra', 'College candelabra', 8, 1, 'reg:moonglen', B('kp_candelabra'), 'It has watched a thousand scholars fall asleep.'],
  ['rare_clipped_bay', 'Clipped bay tree', 25, 1, 'reg:moonglen', B('td_tree_planter'), 'Perfectly round. A mage did it, for a wager.'],
  ['rare_founder_statue', 'Statue of the founder', 60, 2, 'reg:moonglen', B('td_statue_king'), 'Every college claims him. None has his name.'],
  ['rare_drowned_net', "Drowned fisher's net", 12, 1, 'reg:quay', B('sb_net'), 'It came up without him.'],
  ['rare_pearl_shells', 'Pearl-shell heap', 5, 1, 'reg:quay', B('sb_shells'), 'All empty. Somebody has been thorough.'],
  ['rare_old_stocks', 'The old stocks', 35, 1, 'reg:camp', B('td_stocks'), 'Ashfen has not used them since the rising.'],
  ['rare_watch_obelisk', 'Watch obelisk', 55, 1, 'reg:southwatch', B('td_obelisk'), 'A name for every man who held the wall. There is no room left.'],
  ['rare_watch_mail', "Watchman's mail on a stand", 30, 1, 'reg:southwatch', B('td_armor_chain'), 'Too rusted to wear, too well kept to throw away.'],
  ['rare_captain_plate', "Captain's plate on a stand", 38, 2, 'reg:southwatch', B('td_armor_plate'), 'Hollow, and dressed for the watch every night.'],
  /* the named foes' own (shared/wildplaces.js FOES; docs/design/WILD_PLACES.md): one each, from nobody else */
  ['rare_np_brask', 'Brask\'s toll board', 10, 2, 'nam:np_brask', B('rm_tally'), 'Nine marks are crossed out. The tenth space was for you.'],
  ['rare_np_gullet', 'Old Gullet\'s cooking pot', 30, 2, 'nam:np_gullet', B('cp_cookpot'), 'Scrubbed eleven times. It still smells of sheep, on a good day.'],
  ['rare_np_halvard', 'The unrelieved beacon', 50, 2, 'nam:np_halvard', B('rm_beacon'), 'He kept it burning until somebody came. Somebody came.'],
  ['rare_np_ysk', 'Climbing rope from the high nests', 6, 2, 'nam:np_ysk', B('rm_rope'), 'Good rope. It was never the rope.'],
  ['rare_np_vargha', 'Vargha\'s tallow totem', 35, 2, 'nam:np_vargha', B('cp_totem'), 'Made by hand, and proud of it.'],
  ['rare_np_greymuzzle', 'The twelfth snare', 5, 2, 'nam:np_greymuzzle', B('rm_snare'), 'The only one that ever caught anything. It caught the trapper.'],
  ['rare_np_marra', 'Marra Quickwater\'s customs map', 4, 2, 'nam:np_marra', B('rm_map'), 'Every customs post in the realm, and the hour each one goes to supper.'],
  ['rare_np_coil', 'Bones of the Reed Coil', 40, 2, 'nam:np_coil', B('gm_serpent_bones'), 'Laid out straight for the first time.'],
  ['rare_np_brothers', 'The Brothers\' fair scales', 12, 2, 'nam:np_brothers', B('rm_scales'), 'Used at every meal. Neither side ever agreed with them.'],
  ['rare_np_threnody', 'Lantern from the webs', 5, 2, 'nam:np_threnody', B('rm_lantern'), 'It was still lit when you found it. It is still lit now.'],
  ['rare_np_snagtooth', 'Gnawed boundary stone', 55, 2, 'nam:np_snagtooth', B('rm_boundary'), 'The teeth marks start above your head.'],
  ['rare_np_slate', 'Monument to nobody', 60, 2, 'nam:np_slate', B('rm_monument'), 'There is room on it for a name.'],
  ['rare_np_shift', 'Gears of the Ninth Shift', 28, 2, 'nam:np_shift', B('rm_gears'), 'They turn a little at night, about when the shift would end.'],
  ['rare_np_thornhide', 'Thornhide\'s scratching log', 30, 2, 'nam:np_thornhide', B('cp_logseat'), 'Worn smooth on one side by a very large back.'],
  ['rare_np_lodger', 'The Last Lodger\'s mugs', 2, 2, 'nam:np_lodger', B('rm_mugs'), 'Paid for, eventually.'],
  ['rare_np_quillon', 'Scholar Quillon\'s lectern', 14, 2, 'nam:np_quillon', B('hk_lectern'), 'The book on it is a hundred and forty years overdue.']];
RARE.BY = {}; RARE.POOL = {};
for (const [id, n, kg, src, facings, flavor] of RARE.LIST.concat(RARE.MORE.map(r => [r[0], r[1], r[2], null, r[5], r[6]]))) {
  RARE.BY[id] = { id, n, src };
  if (src) (RARE.POOL[src] = RARE.POOL[src] || []).push(id);
  F.BY[id] = { id, n, skill: null, facings, flat: false, anchor: null, station: null, rare: true };
  SF.ITEMS[id] = { id, n, kg, cat: 'furniture', furn: true, trade: true, nosell: true, rare: true, flavor: flavor + ' (A rare: never made, never sold by a keeper.)' };
  SF.PRICES[id] = 0;   // no keeper sells it and none buys it (nosell): its worth is whatever a player pays
}
RARE.DUNGEON = RARE.LIST.filter(r => r[3] !== 'winter').map(r => r[0]);
RARE.is = it => !!(it && (RARE.BY[typeof it === 'string' ? it : it.id] || RARE.DEED_BY[typeof it === 'string' ? it : it.id] || it.rhue));   // rhue: a piece of clothing in a rare colour (DROPS.HUES)
const pickOf = (l, rng) => l[Math.min(l.length - 1, Math.floor(rng() * l.length))];
const make = id => SF.newItem(id, 1);
/* a creature's kill (d: its MON entry, type: its id; winter: Hearthwake runs): a rare item, or null. A boss rolls once for one of its
   own dungeon's rares; any other creature of diff 75 up rolls for any dungeon rare; while Hearthwake runs a creature of diff 20 up
   rolls for a winter rare as well. Not for pets, allies, practice creatures or the dead of a robbed pack (the callers' rules).
   at: whose kill it was and where, for DROPS below ({ who, family, x, y, dry }); the rolls here do not read it. */
RARE.kill = (type, d, rng, winter, at) => {
  if (RARE.DROPS.ON) return RARE.DROPS.roll('kill', Object.assign({}, at, { type, d, winter }), rng);
  if (!d) return null; const C = RARE.CH; let out = null;
  if (d.boss) { if (rng() < C.boss) out = make(pickOf(RARE.POOL[RARE.BOSS[type]] || RARE.DUNGEON, rng)); }
  else if ((d.diff || 0) >= C.strongDiff && rng() < C.strong) out = make(pickOf(RARE.DUNGEON, rng));
  if (!out && winter && (d.diff || 0) >= C.winterDiff && rng() < C.winter) out = make(pickOf(RARE.POOL.winter, rng));
  return out;
};
/* a dungeon chest's lid lifted: tier 2 chests (the deep levels) only */
RARE.chest = (tier, rng, who) => (RARE.DROPS.ON ? RARE.DROPS.roll('chest', { tier, who }, rng) : tier >= 2 && rng() < RARE.CH.chest ? make(pickOf(RARE.DUNGEON, rng)) : null);
/* a dug treasure chest, by its map's level (1-5); had: its chest's own roll already gave a rare (one find to a hoard, once DROPS is on) */
RARE.treasure = (lvl, rng, who, had) => {
  if (RARE.DROPS.ON) return had ? null : RARE.DROPS.roll('treasure', { level: lvl, who }, rng);
  const c = RARE.CH.tmap[lvl] || 0; return c > 0 && rng() < c ? make(pickOf(RARE.DUNGEON, rng)) : null; };
/* rare spawns (owner, 2026-12-19: "tam byly super rare spawny roznych rzeczy jak kosz z owocami"; docs/design/GROUND_ITEMS.md). As the old
   game's daily rares: a few fixed spots in the towns' kitchens, inns, libraries, chapels and temples, and one deep in every dungeon, now and
   then have a rare lying on the floor, free to whoever finds it first. A spot holds one at a time; once it is taken (or has lain
   SPAWN.life unclaimed and crumbled) the spot waits SPAWN.again seconds before the next, and on a fresh start (a new world, a server
   restart, a new offline game) each spot first waits a random part of SPAWN.first, so they never all appear at once. Town spots have
   their own small finds (RARE.FINDS: drawn as their backpack picture wherever they lie, house floors included, so they need no furniture
   art and lock down like any other item); a dungeon's spot has one of that dungeon's own rares. Offline the spots run on the wall clock
   (game.js rsTick, saved), online on the server's (server/src/world/rarespots.ts, not saved: a restart rolls them afresh, as the old
   game's rares came with its daily restart).
   FINDS rows: [id, name, kg, flavour]; their 64 px icons are painted by tools/rares/paint_finds.py (assets/backpack-icons/v1.0.13). */
RARE.FINDS = [
  ['rare_fruit_basket', 'Fruit basket', 3, 'Apples, pears and a bunch of grapes, heaped in a wicker basket somebody forgot. They never seem to go soft.'],
  ['rare_dusty_wine', 'Dusty wine bottles', 4, 'Three bottles from the back of a cellar. The labels have faded past reading.'],
  ['rare_book_stack', 'Stack of old books', 6, 'Nobody has opened them in years. The top one is held shut by a candle stub.'],
  ['rare_forgotten_pan', 'Forgotten frying pan', 3, 'Two eggs, fried hard long ago, still in the pan.'],
  ['rare_skull_candle', 'Skull candle', 2, 'A yellowed skull with a candle melted onto its crown. It still lights.'],
  ['rare_dried_flowers', 'Vase of dried flowers', 3, 'Flowers left at a shrine and dried where they stood.']];
RARE.FIND_BY = {};
for (const [id, n, kg, flavor] of RARE.FINDS) {
  RARE.FIND_BY[id] = { id, n };
  SF.ITEMS[id] = { id, n, kg, cat: 'furniture', trade: true, nosell: true, rare: true, find: true, flavor: flavor + ' (A rare: found, never made, never sold by a keeper.)' };
  SF.PRICES[id] = 0;
}
/* deeds that are finds (owner, 2026-12-23): a thing to use once, not to show, so neither furniture nor a decoration */
RARE.DEED_BY = { bless_deed: { id: 'bless_deed', n: 'Clothing bless deed' } };
SF.ITEMS.bless_deed = { id: 'bless_deed', n: 'Clothing bless deed', kg: .1, cat: 'deed', trade: true, nosell: true, rare: true, flavor: 'Use it on one piece of clothing, and that piece stays with you when you die. The deed is used up; until then it can be lost like anything else. (A rare: found, never made, never sold by a keeper.)' };
SF.PRICES.bless_deed = 0;
RARE.isFind = it => !!(it && RARE.FIND_BY[typeof it === 'string' ? it : it.id]);
/* the spots: [id, x, y, pool]. pool: a find's id, or 'dg:' + a dungeon's rare source (RARE.POOL). Every spot stands on open floor inside
   its building or on its dungeon's deepest level (tests/server/unit/rarespots.test.ts walks the world's collision for each). */
RARE.SPOTS = [
  ['ab_kitchens', 269.5, 1023.5, 'rare_fruit_basket'], ['ab_provisions', 437.5, 1020.5, 'rare_fruit_basket'], ['ab_stores', 291.5, 1023.5, 'rare_fruit_basket'],
  ['mynoc_supply', 1414.5, 372.5, 'rare_fruit_basket'], ['vespar_supply', 1882.5, 734.5, 'rare_fruit_basket'], ['quay_provisioner', 97.5, 325.5, 'rare_fruit_basket'],
  ['ab_lute_inn', 421.5, 875.5, 'rare_dusty_wine'], ['ab_kingsrest_inn', 392.5, 1068.5, 'rare_dusty_wine'], ['ab_gull_inn', 423.5, 1097.5, 'rare_dusty_wine'],
  ['ab_lantern_inn', 557.5, 873.5, 'rare_dusty_wine'], ['mynoc_inn', 1380.5, 369.5, 'rare_dusty_wine'], ['skara_inn', 843.5, 849.5, 'rare_dusty_wine'], ['moon_inn', 2356.5, 908.5, 'rare_dusty_wine'],
  ['moon_library', 2320.5, 742.5, 'rare_book_stack'], ['ab_scribe', 573.5, 1037.5, 'rare_book_stack'], ['moon_mage', 2370.5, 834.5, 'rare_book_stack'],
  ['ab_office', 391.5, 949.5, 'rare_book_stack'], ['ab_council', 267.5, 951.5, 'rare_book_stack'], ['moon_observatory', 2342.5, 648.5, 'rare_book_stack'],
  ['ab_drawbridge_inn', 447.5, 975.5, 'rare_forgotten_pan'], ['mynoc_bunkhouse', 1387.5, 359.5, 'rare_forgotten_pan'], ['ab_barracks', 339.5, 949.5, 'rare_forgotten_pan'], ['vespar_fishhall', 1909.5, 774.5, 'rare_forgotten_pan'],
  ['ab_mausoleum', 301.5, 816.5, 'rare_skull_candle'], ['ab_chapel', 301.5, 848.5, 'rare_skull_candle'], ['ab_mortar', 522.5, 995.5, 'rare_skull_candle'],
  ['ab_temple', 557.5, 967.5, 'rare_dried_flowers'], ['ab_healer_w', 423.5, 917.5, 'rare_dried_flowers'], ['ab_mercy', 533.5, 995.5, 'rare_dried_flowers'],
  ['moon_reagents', 2334.5, 918.5, 'rare_dried_flowers'], ['quay_apothecary', 80.5, 325.5, 'rare_dried_flowers'],
  ['dg_bell', 36.5, 541.5, 'dg:bell'], ['dg_deep', 234.5, 1451.5, 'dg:deep'], ['dg_keep', 545.5, 1455.5, 'dg:keep'],
  ['dg_maw', 2545.5, 1450.5, 'dg:maw'], ['dg_crypt', 2548.5, 1253.5, 'dg:crypt'], ['dg_wyrm', 2462.5, 1157.5, 'dg:wyrm']];
RARE.SPOT_BY = {}; for (const s of RARE.SPOTS) RARE.SPOT_BY[s[0]] = s;
/* seconds: the first wait after a fresh start, the wait after one is taken or crumbles, how long one lies unclaimed */
RARE.SPAWN = { first: [300, 86400], again: [86400, 259200], life: 86400, every: 10, name: 'rare find' };
RARE.spotWait = (first, rng) => { const w = first ? RARE.SPAWN.first : RARE.SPAWN.again; return Math.round(w[0] + rng() * (w[1] - w[0])); };
/* the item a spot puts down now */
RARE.spotItem = (spot, rng) => { const p = spot[3]; return make(p.startsWith('dg:') ? pickOf(RARE.POOL[p.slice(3)] || RARE.DUNGEON, rng) : p); };
/* rare drops, stage 1 (owner 2026-12-19; docs/design/RARE_DROPS_PLAN.md §2-§4): the shared roll and its three tiers. On since
   2026-12-23 (the owner's yes). With ON false every kill, chest and hoard rolls RARE.CH above, dice for dice as before.
     · A SOURCE (a kill, a chest, a dug hoard, a camp) is a list of steps, each a chance per tier [rare, very rare, ultra] and a pool of
       items. The first step that hits gives one find and the roll stops: never two finds from one source.
     · One draw decides the tier (ultra first), one more the item. A tier with nothing in its pool yet gives the next tier down.
     · Whoever a find is offered to changes it: ctx.who 'player' (or that player's pet), 'greenhand' (plain rares only) or nothing (a
       guard's, an outlaw's or a beast's kill: no find). ctx.dry (dryOf): the spawner gave a very rare or an ultra not long ago.
     · offer() is the decision as plain data, the empty one too, for a place that must fix what it holds before anyone sees it (a camp):
       roll once, save the offer, make the item from it once (take). Never roll again for the same place.
   Finds are cosmetic: no gold, no gear, nothing with a stat. tools/economy/rares_supply.js checks that and counts the realm's supply;
   run it after any change here. */
const D = { ON: true, VERSION: '1.0.0',
  GRADES: ['', 'Rare', 'Very rare', 'Ultra rare'],
  /* an item's tier, where it is not 1 (every rare made so far is a plain rare) */
  GRADE: { bless_deed: 2 },
  /* a creature's kill by its difficulty: [below this diff, [rare, very rare, ultra]]; a boss by its own row */
  BANDS: [[40, [1 / 400, 1 / 6000, 0]], [70, [1 / 250, 1 / 3000, 1 / 60000]], [90, [1 / 150, 1 / 1800, 1 / 30000]], [Infinity, [1 / 100, 1 / 1000, 1 / 15000]]],
  BOSS: [.1, .025, .001],
  /* a dungeon's own pool on top, by how deep the kill was: the first level, the middle ones, the deepest */
  DEPTH: { first: [1 / 600, 0, 0], mid: [1 / 300, 1 / 5000, 0], deep: [1 / 200, 1 / 2500, 1 / 40000] },
  /* a region's own pool, for a wild kill of this diff or more */
  REGION: [1 / 800, 1 / 10000, 0], REGION_DIFF: 30,
  CHEST: [[0, 0, 0], [.005, 0, 0], [.02, .002, 0]],                                                                   // by chest tier 0-2
  TMAP: [[0, 0, 0], [.02, 0, 0], [.03, .002, 0], [.05, .005, 0], [.07, .01, 0], [.1, .02, .001]],                      // by map level 1-5
  CAMP: [0, 0, 0],                                                                                                    // a wild camp's find: no chance until the owner sets one
  /* pools, filled from RARE.LIST and RARE.MORE below: DENS a dungeon's own (its boss and its levels), ANY every dungeon's together but their
     ultras (chests, hoards, strong creatures), FAMILY by creature family (population's `f`), REGIONS by region. A family with no pool gives
     one of ANY from diff CH.strongDiff up, as RARE.CH.strong does, and nothing below it. */
  DENS: {}, ANY: [], FAMILY: {}, REGIONS: {}, CAMPS: [],
  /* a named foe's own decoration (shared/wildplaces.js FOES), by its id, and the chance of it a kill: 30 a month on the whole realm at the very most, one every 25 kills or so for whoever keeps at it */
  NAMED: {}, NAMED_CH: [0, .04, 0],
  /* where a kill was: each dungeon level's corner (a square of LEVEL), its dungeon and depth; else the region of the nearest shrine.
     The world's own (server/data resources.json `pockets`, world.json `shrines`): tests/server/unit/raredrops.test.ts compares them. */
  LEVEL: 90,
  LEVELS: [[6, 6, 'bell', 'first'], [506, 6, 'bell', 'mid'], [6, 506, 'bell', 'deep'], [10, 1420, 'deep', 'first'], [110, 1420, 'deep', 'mid'], [210, 1420, 'deep', 'deep'],
    [310, 1420, 'keep', 'first'], [410, 1420, 'keep', 'mid'], [510, 1420, 'keep', 'deep'], [2330, 1420, 'maw', 'first'], [2425, 1420, 'maw', 'mid'], [2520, 1420, 'maw', 'deep'],
    [2330, 1315, 'crypt', 'first'], [2425, 1315, 'crypt', 'mid'], [2520, 1315, 'crypt', 'mid'], [2520, 1220, 'crypt', 'deep'],
    [2425, 1220, 'wyrm', 'first'], [2330, 1220, 'wyrm', 'mid'], [2330, 1125, 'wyrm', 'mid'], [2425, 1125, 'wyrm', 'deep']],
  SHRINES: [['quay', 92, 300], ['camp', 472, 290], ['mynoc', 1390, 393], ['vespar', 1875, 808], ['skara', 829, 870], ['moonglen', 2342, 859], ['southwatch', 1296, 1189], ['abeerdoom', 414, 1050]],
  DRY: { high: 7200, half: 1800 } };   // seconds a spawner gives no very rare or ultra, and half as many rares, after giving one of those
for (const [id, , , src] of RARE.LIST) if (src !== 'winter') { (D.DENS[src] = D.DENS[src] || []).push(id); D.ANY.push(id); }
for (const [id, , , g, where] of RARE.MORE) {
  const [kind, k] = where.split(':'), o = { den: D.DENS, fam: D.FAMILY, reg: D.REGIONS, nam: D.NAMED }[kind];
  D.GRADE[id] = g; (o[k] = o[k] || []).push(id); if (kind === 'den' && g < 3) D.ANY.push(id);
}
/* stage 2: cloth in colours no dye tub holds (docs/design/RARE_DROPS_PLAN.md §5.1). A find of cloth is written piece~hue ('cloak~bone'): the
   plain piece with the item props `rhue` (the colour's id), `dye` (its #hex, which every figure, doll and icon already paints) and `nodye`
   (no tub, wash or oath changes it). It protects as the plain piece does, never wears out, and no merchant buys it. The names and
   colours the rare animals share with it are theirs (shared/rarehues.js; tests/server/unit/rarecloth.test.ts compares them). The ultra
   rares of cloth are the named cloaks (CLOAKS).
   HUES: [id, name, #hex, tier]. CLOTHS: [hue, pieces, places]: each piece in that colour is a find of each place, as in RARE.MORE. */
D.HUES = [
  ['pitch', 'pitch black', '#1b1b20', 1], ['bone', 'bone white', '#ece6d6', 1], ['tide', 'deep tide', '#174652', 1], ['verdigris', 'verdigris', '#4f9c86', 1],
  ['sickly', 'sickly green', '#8aa83a', 1], ['ember', 'ember red', '#a3301c', 1], ['frost', 'frost blue', '#7fb2e6', 1], ['shadow', 'shadow black', '#232b50', 1], ['dusk', 'dusk violet', '#6b4aa0', 1],
  ['ghostly', 'pale ghostly', '#b8e6ee', 2], ['gilded', 'gilded', '#d0a23a', 2], ['silvered', 'silvered', '#b4bec9', 2], ['bloodmoon', 'blood moon', '#6e1022', 2], ['starless', 'starless', '#1f1638', 2]];
const ALL8 = ['shirt', 'trousers', 'robe', 'cloak', 'cape', 'tabard', 'cloth_cap', 'cloth_gloves'], OUTER = ['cloak', 'cape', 'robe'];
D.CLOTHS = [
  ['bone', ALL8, ['fam:undead']], ['ember', ALL8, ['fam:orcs']], ['frost', ALL8, ['fam:predators']], ['shadow', ALL8, ['fam:predators']], ['sickly', ALL8, ['fam:vermin']],
  ['verdigris', ALL8, ['fam:constructs']], ['dusk', ['cloak', 'cape', 'robe', 'cloth_cap'], ['fam:harpies']], ['dusk', ['shirt', 'trousers', 'tabard', 'cloth_gloves'], ['fam:arachnids']],
  ['pitch', ['shirt', 'trousers', 'cloth_cap', 'cloth_gloves'], ['fam:criminals']], ['pitch', ['cloak', 'cape', 'robe', 'tabard'], ['fam:daemons']],
  ['tide', OUTER, ['fam:criminals']], ['tide', ['shirt', 'trousers', 'tabard', 'cloth_cap', 'cloth_gloves'], ['fam:lizardfolk']],
  ['silvered', OUTER, ['fam:criminals']], ['silvered', ['shirt', 'tabard'], ['fam:arachnids']], ['bloodmoon', ['cloak', 'robe'], ['fam:tithe']], ['bloodmoon', ['shirt', 'trousers', 'cape'], ['fam:orcs']],
  ['ghostly', ['cloth_gloves', 'cloth_cap'], ['fam:undead']], ['ghostly', ['cloak', 'cape', 'robe'], ['den:bell']], ['ghostly', ['shirt', 'trousers', 'tabard'], ['den:crypt']],
  ['gilded', OUTER, ['den:maw']], ['gilded', ['tabard', 'cloth_cap', 'shirt'], ['den:keep']], ['silvered', ['trousers', 'cloth_cap', 'cloth_gloves'], ['den:deep']], ['starless', OUTER, ['den:wyrm']]];
/* stage 5: named cloaks. A named cloak is a back cape with a name, a cloth colour and a hem of its own, written cape~id like a coloured piece
   and kept by the same rules; the ultra rare ones also have an effect (src/cape.js draws hem and effect; on the paper doll it stands still):
     ['see', how solid] half see-through   ['glow', #hex] a hem that smoulders   ['stars', #hex] sparks that come and go on the cloth
   [id, name, cloth #hex, hem #hex, tier, effect, places]. 'any' is every strong creature without a family of its own, chests and hoards. No two
   share a cloth colour, so a figure's cache can go by its dye. */
D.CLOAKS = [
  /* ultra rare */
  ['starfall', 'Starfall cloak', '#161c44', '#aebcf0', 3, ['stars', '#fff4c8'], ['any']],
  ['lamplighter', 'Cloak of the last lamplighter', '#40301e', '#e0a040', 3, ['glow', '#ffb648'], ['any']],
  ['snowfall', 'Cloak of falling snow', '#5f7f9e', '#eef6ff', 3, ['stars', '#ffffff'], ['any']],
  ['farshore', 'Cloak of the far shore', '#3f9a94', '#e6dcb0', 3, ['see', .6], ['any']],
  ['whitewolf', 'Cloak of the white wolf', '#e4eaf0', '#8fa6bc', 3, ['see', .7], ['fam:predators']],
  ['nightpelt', 'Nightpelt cloak', '#14151c', '#6fa8e8', 3, ['glow', '#78b8ff'], ['fam:predators']],
  ['moonrun', 'Cloak of the running moon', '#333a5c', '#d8dce8', 3, ['stars', '#dfe8ff'], ['fam:predators']],
  ['longwinter', 'Cloak of the long winter', '#a3cdf0', '#ffffff', 3, ['see', .55], ['fam:predators']],
  ['spectral', 'Spectral cloak', '#a8bcff', '#dfe6ff', 3, ['see', .5], ['fam:undead']],
  ['forgotten', 'Cloak of the forgotten lord', '#463f5e', '#d8cfa8', 3, ['glow', '#c8f0d0'], ['fam:undead']],
  ['crimsontithe', 'Cloak of the Crimson Tithe', '#7c0f1e', '#ff4038', 3, ['glow', '#ff3a30'], ['fam:tithe']],
  ['deepbell', 'Cloak of the deep bell', '#0f3640', '#56c8b4', 3, ['glow', '#58e0cc'], ['den:bell']],
  ['drowned', 'Cloak of the drowned', '#3a7480', '#a8e0dc', 3, ['see', .55], ['den:bell']],
  ['hollowmother', 'Cloak of the Hollow Mother', '#2c2044', '#9478dc', 3, ['stars', '#c8a8ff'], ['den:deep']],
  ['falseking', 'Mantle of the False King', '#6c1c5e', '#e8bc48', 3, ['glow', '#ffd060'], ['den:keep']],
  ['gildedwyrm', 'Cloak of the Gilded Wyrm', '#b8861e', '#fff0a0', 3, ['stars', '#fff2a8'], ['den:maw']],
  ['sorrow', 'Shroud of Sorrowstone', '#d2dade', '#7e94a0', 3, ['see', .5], ['den:crypt']],
  ['emberlit', 'Emberlit cloak', '#2a1614', '#ff7a2a', 3, ['glow', '#ff8a30'], ['den:wyrm', 'fam:daemons']],
  ['cutpurse', 'Cloak of the cutpurse king', '#20262a', '#d8b040', 3, ['stars', '#ffd860'], ['fam:criminals']],
  ['wakingstone', 'Cloak of the waking stone', '#6a726e', '#7ce0be', 3, ['glow', '#70f0c8'], ['fam:constructs']],
  ['stormfeather', 'Stormfeather cloak', '#3a4a64', '#e8ecf4', 3, ['stars', '#a8d8ff'], ['fam:harpies']],
  ['redcamp', 'Cloak of the red camp', '#5e2a16', '#e85a28', 3, ['glow', '#ff6a2c'], ['fam:orcs']],
  ['ratcourt', 'Cloak of the rat court', '#4c4836', '#a8c838', 3, ['glow', '#b4e040'], ['fam:vermin']],
  ['widowsilk', "Cloak of widow's silk", '#cfc8de', '#4c3a66', 3, ['see', .5], ['fam:arachnids']],
  ['marshlight', 'Marshlight cloak', '#2c4628', '#b8e060', 3, ['stars', '#d0ff78'], ['fam:lizardfolk']],
  /* very rare: the families that had none */
  ['wolfhunter', "Wolfhunter's cloak", '#7c828a', '#e6e2d8', 2, null, ['fam:predators']],
  ['coldpack', 'Cloak of the cold pack', '#56708c', '#c8d8e6', 2, null, ['fam:predators']],
  ['tawny', 'Tawny hunting cloak', '#a87840', '#5a3818', 2, null, ['fam:predators']],
  ['thornwood', 'Thornwood cloak', '#3c5030', '#9a6a3a', 2, null, ['fam:predators']],
  ['silenttrail', 'Cloak of the silent trail', '#52483c', '#a8a088', 2, null, ['fam:predators']],
  ['scaleback', 'Scaleback cloak', '#4a6a4c', '#c8c078', 2, null, ['fam:predators']],
  ['stonewright', "Stonewright's cloak", '#8a867c', '#46423c', 2, null, ['fam:constructs']],
  ['oldbronze', 'Cloak of old bronze', '#7c5c34', '#58a08c', 2, null, ['fam:constructs']],
  ['cliffwind', 'Cliffwind cloak', '#7e94b4', '#f0e8d4', 2, null, ['fam:harpies']],
  ['reedwater', 'Reedwater cloak', '#5c7c6c', '#d8d08c', 2, null, ['fam:lizardfolk']],
  ['ashwalker', "Ashwalker's cloak", '#4e4a4c', '#b0402c', 2, null, ['fam:daemons']],
  /* very rare: the old watch cloaks, one from the wilds of each region */
  ['watchquay', 'Old Saltmarsh watch cloak', '#2f5f74', '#e0d6b8', 2, null, ['reg:quay']],
  ['watchashfen', 'Old Ashfen watch cloak', '#66605a', '#c06a34', 2, null, ['reg:camp']],
  ['watchmynoc', 'Old Mynoc watch cloak', '#5a4630', '#d09a3c', 2, null, ['reg:mynoc']],
  ['watchvespar', 'Old Vespar watch cloak', '#2a5c8c', '#e8e0c4', 2, null, ['reg:vespar']],
  ['watchbracken', 'Old Brackenwold watch cloak', '#2a5a38', '#c8a858', 2, null, ['reg:skara']],
  ['watchmoonglen', 'Old Moonglen watch cloak', '#4c3a80', '#c8ccdc', 2, null, ['reg:moonglen']],
  ['watchsouth', 'Old Southwatch watch cloak', '#8a4a2c', '#2c2824', 2, null, ['reg:southwatch']],
  ['watchcrown', 'Old Crown watch cloak', '#8c1c2c', '#e4c25c', 2, null, ['reg:abeerdoom']]];
D.HUE = {}; for (const [id, n, hex, g] of D.HUES) D.HUE[id] = { id, n, hex, g };
for (const [id, n, hex, hem, g, fx] of D.CLOAKS) D.HUE[id] = { id, n, hex, g, hem, fx, on: 'cape' };
/* the beta keepsake (owner, 2026-12-25; docs/server/BETA_KEEPSAKE.md): what everyone who played the beta is given at launch, on every
   character of theirs. A back cape in its own colour, made by the server alone: no recipe, no drop, no shop. It protects as a plain
   cape does and never changes hands (trade: false), so it is never lost at death, stolen, dropped, sold or traded. Tier 0: not a rare find. */
D.HUE.beta = { id: 'beta', n: 'Beta cape', hex: '#1f47a6', g: 0, hem: '#f2c14a', fx: null, on: 'beta_cape' };
SF.ITEMS.beta_cape = Object.assign({}, SF.ITEMS.cape, { id: 'beta_cape', n: 'Beta cape', base: 'beta cape', icon: 'cloak', capeArt: 'cape', trade: false, nosell: true, price: 0,
  flavor: 'Given at launch to everyone who played the beta. It is yours alone and stays with you.' });
SF.BETA_KEEPSAKE = { ITEM: 'beta_cape', HONOUR: 'beta', make: () => Object.assign(SF.EQ.make('beta_cape', { origin: 'gift' }), { rhue: 'beta', dye: D.HUE.beta.hex, nodye: true }) };
/* a find's id read: { base, hue } for a coloured piece of cloth, else null */
D.cloth = id => {
  const m = typeof id === 'string' ? id.split('~') : []; if (m.length !== 2 || !D.HUE.hasOwnProperty(m[1]) || !Object.prototype.hasOwnProperty.call(SF.ITEMS, m[0])) return null;
  const hue = D.HUE[m[1]]; return (hue.on ? hue.on === m[0] : SF.DYE.canDye({ id: m[0] })) ? { base: m[0], hue } : null;
};
D.hueOf = it => { const c = it && typeof it.rhue === 'string' ? D.cloth(it.id + '~' + it.rhue) : null; return c ? c.hue : null; };
/* why a saved item's rare colour cannot be, or null (shared/game-rules-adapter.js checkStoredItem) */
D.hueFault = it => (it.rhue === undefined ? null : D.hueOf(it) && it.dye === D.hueOf(it).hex && it.nodye === true ? null : 'bad rare colour');
const makeFind = id => {
  const c = D.cloth(id); if (!c) return make(id);
  return Object.assign(SF.EQ.make(c.base, { origin: 'loot' }), { rhue: c.hue.id, dye: c.hue.hex, nodye: true });
};
{ const put = (where, id) => { if (where === 'any') return void D.ANY.push(id); const [kind, k] = where.split(':'), o = { den: D.DENS, fam: D.FAMILY, reg: D.REGIONS }[kind]; (o[k] = o[k] || []).push(id); if (kind === 'den' && D.cloth(id).hue.g < 3) D.ANY.push(id); };
  for (const [id, , , , , , places] of D.CLOAKS) for (const w of places) put(w, 'cape~' + id);
  for (const [hue, pieces, places] of D.CLOTHS) for (const p of pieces) for (const w of places) put(w, p + '~' + hue); }
/* the clothing bless deed: strong creatures without a family, chests and hoards; outlaws; the cult. About 45 a month on a full realm */
for (const l of [D.ANY, D.FAMILY.criminals, D.FAMILY.tithe]) l.push('bless_deed');
/* its name wherever an item is named: "Bone white cloak"; a named cloak has its own */
{ const plain = SF.itemName; SF.itemName = it => { const h = D.hueOf(it); if (!h) return plain(it); if (h.on) return h.n; const s = h.n + ' ' + SF.ITEMS[it.id].base; return s[0].toUpperCase() + s.slice(1); }; }
/* { dungeon, depth } or { region } for a spot in the world */
D.place = (x, y) => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return {};
  const l = D.LEVELS.find(l => x >= l[0] && x < l[0] + D.LEVEL && y >= l[1] && y < l[1] + D.LEVEL); if (l) return { dungeon: l[2], depth: l[3] };
  let best = null, bd = Infinity; for (const s of D.SHRINES) { const d = Math.hypot(s[1] - x, s[2] - y); if (d < bd) { bd = d; best = s[0]; } }
  return { region: best };
};
const own = (o, k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
D.grade = it => { const c = typeof it === 'string' ? D.cloth(it) : null, h = c ? c.hue : typeof it === 'string' ? null : D.hueOf(it); if (h) return h.g; const id = it && (typeof it === 'string' ? it : it.id); return id && (own(RARE.BY, id) || own(RARE.FIND_BY, id) || own(RARE.DEED_BY, id)) ? own(D.GRADE, id) || 1 : 0; };
D.gradeName = it => D.GRADES[D.grade(it)];
/* the tier a pool gives for a drawn tier g: g, or the nearest below it that the pool has; 0 when it has none */
const gradeIn = (pool, g) => { for (; g > 0; g--) if (pool.some(id => D.grade(id) === g)) return g; return 0; };
/* what a source rolls: [{ ch: [rare, very rare, ultra], pool: [ids] }], in order. src: 'kill' (ctx: type, d, family (else d.f), winter, x, y: where),
   'chest' (ctx: tier), 'treasure' (ctx: level), 'camp'. Empty when this source can give nothing to whoever is there. */
D.steps = (src, ctx) => {
  ctx = ctx || {}; if (ctx.who !== 'player' && ctx.who !== 'greenhand') return [];
  const out = [], dry = ctx.dry || {};
  const add = (ch, pool) => {
    if (!ch || !pool || !pool.length) return;
    const top = ctx.who === 'player' && !dry.high; out.push({ ch: [dry.half ? ch[0] / 2 : ch[0], top ? ch[1] : 0, top ? ch[2] : 0], pool });
  };
  if (src === 'kill') {
    const d = ctx.d, diff = (d && d.diff) || 0; if (!d || d.gmEv) return [];   // a Game Master's creature gives what the Game Master gives
    const at = D.place(ctx.x, ctx.y), den = own(D.DENS, at.dungeon);
    if (d.boss) add(D.BOSS, own(D.DENS, own(RARE.BOSS, ctx.type)) || D.ANY);
    else {
      add(D.NAMED_CH, own(D.NAMED, ctx.type));
      add(D.BANDS.find(b => diff < b[0])[1], own(D.FAMILY, ctx.family || d.f) || (diff >= RARE.CH.strongDiff ? D.ANY : null));
      if (den) add(own(D.DEPTH, at.depth), den);
      else if (diff >= D.REGION_DIFF) add(D.REGION, own(D.REGIONS, at.region));
    }
    if (ctx.winter && diff >= RARE.CH.winterDiff) add([RARE.CH.winter, 0, 0], RARE.POOL.winter);
  } else if (src === 'chest') add(D.CHEST[ctx.tier], D.ANY);
  else if (src === 'treasure') add(D.TMAP[ctx.level], D.ANY);
  else if (src === 'camp') add(D.CAMP, D.CAMPS);
  return out;
};
/* the exact chance of each find from a source, { id: p } (the supply gate counts with this, not with luck) */
D.odds = (src, ctx) => {
  const out = {}; let left = 1;
  for (const s of D.steps(src, ctx)) {
    let hit = 0;
    for (let g = 3; g >= 1; g--) { const k = gradeIn(s.pool, g); if (!k) continue; const l = s.pool.filter(id => D.grade(id) === k), p = s.ch[g - 1]; hit += p; for (const id of l) out[id] = (out[id] || 0) + left * p / l.length; }
    left *= 1 - hit;
  }
  return out;
};
const drawn = (src, ctx, rng) => {
  for (const s of D.steps(src, ctx)) {
    const u = rng(), c = s.ch, g = gradeIn(s.pool, u < c[2] ? 3 : u < c[2] + c[1] ? 2 : u < c[2] + c[1] + c[0] ? 1 : 0);
    if (g) return pickOf(s.pool.filter(id => D.grade(id) === g), rng);
  }
  return null;
};
/* the decision for one source, as plain data: { v, src, id, g }, id null for an empty one. null while the roll is off (nothing was decided) */
D.offer = (src, ctx, rng) => { if (!D.ON) return null; const id = drawn(src, ctx, rng); return { v: 1, src, id, g: id ? D.grade(id) : 0 }; };
/* the item an offer holds, or null (an empty offer, or an id this build does not know as a rare). The caller marks the offer taken. */
D.take = o => (o && o.v === 1 && D.grade(o.id) ? makeFind(o.id) : null);
D.roll = (src, ctx, rng) => D.take(D.offer(src, ctx, rng));
/* a spawner after giving a find of tier g at `now` (seconds): what to keep for it, and how that reads later (ctx.dry) */
D.dried = (g, now) => (g >= 2 ? { high: now + D.DRY.high, half: now + D.DRY.half } : null);
D.dryOf = (rec, now) => ({ high: !!rec && now < rec.high, half: !!rec && now < rec.half });
/* a find's own id, as the tables write it: a coloured piece of cloth is piece~hue */
D.idOf = it => (it && it.rhue ? it.id + '~' + it.rhue : it ? it.id : null);
/* where a find was made, as its line says it: a dungeon by name, else the wilds of the nearest town */
D.PLACES = { bell: 'the Sunken Bell', deep: 'Hollowdeep', keep: "Liar's Keep", maw: 'the Gilt Maw', crypt: 'Sorrowstone', wyrm: 'Wyrmhold',
  quay: 'Saltmarsh Quay', camp: 'Ashfen', mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen', southwatch: 'Southwatch', abeerdoom: 'Abeerdoom' };
D.placeName = (x, y) => { const p = D.place(x, y); return p.dungeon ? D.PLACES[p.dungeon] : p.region ? 'the wilds near ' + D.PLACES[p.region] : 'Anniabreen'; };
/* who found it (§5.2): a very rare or ultra rare item carries `found` { by, at, on: 'YYYY-MM-DD', no? }, written once as it drops and never
   again; no is how many of that ultra the realm has ever given, this one counted (online only). A plain rare carries nothing. */
D.sign = (it, by, x, y, day, no) => {
  const g = D.grade(it); if (g < 2 || it.found || typeof by !== 'string' || !by) return it;
  it.found = { by: by.slice(0, 40), at: D.placeName(x, y), on: day }; if (g === 3 && Number.isSafeInteger(no) && no > 0) it.found.no = no; return it;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* why a stored `found` cannot be, or null (shared/game-rules-adapter.js checkStoredItem) */
D.foundFault = it => {
  const f = it.found; if (f === undefined) return null; const bad = 'bad found line';
  if (!f || typeof f !== 'object' || Array.isArray(f) || Object.keys(f).some(k => !['by', 'at', 'on', 'no'].includes(k))) return bad;
  const g = D.grade(it), m = typeof f.on === 'string' ? /^\d{4}-(\d\d)-(\d\d)$/.exec(f.on) : null;
  if (g < 2 || typeof f.by !== 'string' || !f.by || f.by.length > 40 || typeof f.at !== 'string' || !f.at || f.at.length > 60) return bad;
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return bad;
  return f.no === undefined || (g === 3 && Number.isSafeInteger(f.no) && f.no > 0) ? null : bad;
};
/* the line itself, plain text ('' for an item without one) */
D.foundLine = it => {
  if (!it || !it.found || D.foundFault(it)) return ''; const f = it.found, [y, m, d] = f.on.split('-');
  return `Found by ${f.by} in ${f.at}, ${+d} ${MONTHS[m - 1]} ${y}.` + (f.no ? f.no === 1 ? ' The first ever found.' : ` The ${nth(f.no)} ever found.` : '');
};
RARE.DROPS = D;
/* ---- the clothing bless deed (owner, 2026-12-23: "Add tradable clothing bless deed to very rare drops"; docs/design/BLESS_DEED.md) ----
   One deed blesses one piece of clothing (`blessed: true` on the item, for good, whoever owns it later): it stays with its owner at death
   (SF.deathTransaction), no thief takes it (theft.ts, game.js TASKS.steal), no keeper buys it, and no quest or work order uses it up. It may be
   traded, dropped, banked, dyed and mended as before. Clothing is cloth in a clothing slot (rare colours and named cloaks too), shoes,
   boots and belts; never armour, weapons, jewellery, or clothes that hold a spell, so nothing that wins a fight escapes full loot. */
const BL = { DEED: 'bless_deed', LEATHER: ['shoes', 'boots', 'belt'] };
BL.isClothing = it => { const d = it && own(SF.ITEMS, it.id); return !!(d && d.trade && d.id !== 'garment' && ((d.fam === 'cloth' && d.fixedMat === 'cloth' && SF.DYE.CLOTH_SLOTS.includes(d.slot)) || BL.LEATHER.includes(d.id))); };
BL.refusal = it => !it ? 'That piece is gone.' : !BL.isClothing(it) ? 'The deed blesses clothing only: no armour, weapon or jewellery.' : it.blessed ? 'That piece is blessed already.'
  : it.magic || it.charm ? 'The blessing will not take on clothes that hold a spell.' : null;
/* use a deed from the pack on a piece the caller found in the pack or worn: both change in this one step, or neither does */
BL.apply = (pack, deed, it) => {
  if (!deed || deed.id !== BL.DEED || !pack.items.includes(deed)) return { ok: false, reason: 'Your bless deed is not in your pack.' };
  const no = BL.refusal(it); if (no) return { ok: false, reason: no };
  it.blessed = true; pack.items.splice(pack.items.indexOf(deed), 1); pack.ver++; return { ok: true };
};
/* why a stored blessing cannot be, or null (shared/game-rules-adapter.js checkStoredItem) */
BL.fault = it => (it.blessed === undefined || (it.blessed === true && BL.isClothing(it) && !it.magic && !it.charm) ? null : 'bad blessing');
BL.LINE = 'Blessed: it stays with you when you die, and no thief can take it.';
{ const plain = SF.itemName; SF.itemName = it => plain(it) + (it && it.blessed === true ? ' (blessed)' : ''); }
SF.BLESS = BL;
SF.RARES = RARE;
SF.FURN = F;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
