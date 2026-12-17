<script>
/* Shardfall textiles (CRAFT-06, Crafting Master Plan V2.0; docs/design/TEXTILES.md).
   Pure, renderer-free, network-free. Extends the rules module (SF) with SF.TEXTILE, the cloth chain a tailor can run from the field
   to the finished garment without an NPC shelf:
     · wool, carved from a sheep's remains (src/bestiary2.js B2.sheep skin), and flax, picked from the crop rows of the farms
       (game.js NODE: a crop row is a forage ground; online server/data/resources.json forage, exported from the game);
     · spun on a spinning wheel into balls of yarn (wool) or spools of linen thread (flax);
     · woven on a loom into cloth, the same `cloth` every tailoring recipe already takes, so a garment never cares where its cloth
       came from. The keepers still sell cloth: the safety net stays until the owner's CRAFT-16 calls.
   The spinning wheel and the loom are home crafting stations (src/furniture.js SF.FURN, stations `spin` and `loom`): Carpentry
   makes them (any wood), the tailor sells them, and locked down in a house they work for its owner, co-owners and friends, like
   the forge or the workbench (SBX-1b). There is no public wheel or loom in the towns yet.
   Also here: the bedroll (Tailoring) and the dye tub (Carpentry), both sold by keepers until now with no player route.
   The same file is evaluated by the server (shared/game-rules-adapter.js), so offline and online follow one set of rules. Item and
   recipe ids are new; no existing id changes meaning, and old saves load unchanged. */
(function (G) {
'use strict';
const SF = G.SF; if (!SF || !SF.ITEMS || SF.TEXTILE) return;
const X = { VERSION: '1.0.0', CAT: 'Textiles', WOOL: 'wool', FLAX: 'flax', YARN: 'yarn', THREAD: 'thread' };
const ITEM = (id, o) => { SF.ITEMS[id] = Object.assign({ id, trade: true }, o); };

/* ---------------- the fibres and what they are spun into (icons: stand-ins until the owner's art, docs/design/TEXTILES.md §6) ---------------- */
ITEM(X.WOOL, { n: 'Wool', kg: .3, stack: 1, cat: 'cloth', icon: 'silk' });
ITEM(X.FLAX, { n: 'Flax', kg: .2, stack: 1, cat: 'cloth', icon: 'kindling' });
ITEM(X.YARN, { n: 'Ball of yarn', kg: .1, stack: 1, cat: 'cloth', icon: 'sinew', qp: 'commodity' });
ITEM(X.THREAD, { n: 'Spool of linen thread', kg: .05, stack: 1, cat: 'cloth', icon: 'wick', qp: 'commodity' });
/* list prices: the yardstick for valuation and buy-back. A fibre is worth half a cloth; spun, a third of one. */
Object.assign(SF.PRICES, { [X.WOOL]: 1, [X.FLAX]: 1, [X.YARN]: 1, [X.THREAD]: 1 });
/* woven cloth can come out exceptional (prestige only, CRAFT-03 commodity: it never changes a garment made of it) */
SF.ITEMS.cloth.qp = 'commodity';

/* ---------------- recipes (the existing crafting rules: SF.craftPlan / SF.craftAttempt) ----------------
   Numbers: one wool or one flax spins into 3; four of those weave 6 cloth. A sheep (2-3 wool) makes about 11 cloth, a robe takes 8.
   Spinning and weaving need no hand tool (the wheel and the loom are the tools); the bedroll needs a sewing kit as every sewn piece
   does, the dye tub a carpenter's knife. */
const RX = o => SF.RECIPES.push(Object.assign({ skill: 'tailoring', qty: 1, cat: X.CAT }, o));
RX({ id: 'spin_yarn', name: 'Spin wool into yarn', out: X.YARN, qty: 3, min: 0, diff: 15, station: 'spin', inputs: { [X.WOOL]: 1 } });
RX({ id: 'spin_thread', name: 'Spin flax into linen thread', out: X.THREAD, qty: 3, min: 0, diff: 15, station: 'spin', inputs: { [X.FLAX]: 1 } });
RX({ id: 'weave_wool', name: 'Weave woollen cloth', out: 'cloth', qty: 6, min: 10, diff: 35, station: 'loom', inputs: { [X.YARN]: 4 } });
RX({ id: 'weave_linen', name: 'Weave linen cloth', out: 'cloth', qty: 6, min: 15, diff: 40, station: 'loom', inputs: { [X.THREAD]: 4 } });
RX({ id: 'bedroll', name: 'Bedroll', out: 'bedroll', min: 20, diff: 40, station: 'bench', tool: 'sewkit', inputs: { cloth: 6, strap: 2 } });
/* the dye tub: staves and iron hoops; its inputs (56 g at list) stay above what a keeper pays back for one (48 g), below its shelf price */
RX({ id: 'dye_tub', name: 'Dye tub', out: 'dye_tub', skill: 'carpentry', min: 40, diff: 60, station: 'bench', tool: 'knife', inputs: { pine: 12, ironbar: 1, ironshard: 4 } });
if (typeof SF.reindexRecipes === 'function') SF.reindexRecipes(); else for (const r of SF.RECIPES) if (!SF.RECIPE[r.id]) SF.RECIPE[r.id] = r;

/* ---------------- the home stations' icons (stand-ins: the cart wheel and the folding screen) ---------------- */
if (SF.ITEMS.fn_spinwheel) SF.ITEMS.fn_spinwheel.icon = 'fn_cart_wheel';
if (SF.ITEMS.fn_loom) SF.ITEMS.fn_loom.icon = 'fn_screen';

/* the station names a crafting window and a refusal use (game.js STATION_N, server craft.ts STATION_N) */
X.STATION_N = { spin: 'spinning wheel', loom: 'loom' };
X.RECIPES = SF.RECIPES.filter(r => r.station === 'spin' || r.station === 'loom').map(r => r.id);
SF.TEXTILE = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
