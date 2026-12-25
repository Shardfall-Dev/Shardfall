<script>
/* Deeds for a house's look (owner, 2026-12-24: "To change color you need deed made by crafter", "Crafters need work";
   docs/design/HOUSE_LOOKS.md). Pure rules, loaded before src/pricing.js, by the game and the server alike (shared/game-rules-adapter.js).
   A new look on a house takes one deed for every choice that is new (shared/housing.js H.LOOK_DEEDS says which deed covers which
   choice, H.lookDeeds what a change takes). Plain looks are work for a practised crafter, fine ones for a master. No keeper sells a
   deed and none buys one: crafters make them and players set the price. A deed is an ordinary tradeable thing until it is used up. */
(function (G) {
'use strict';
const SF = G.SF; if (!SF || !SF.ITEMS || SF.LOOKDEED) return;
const D = SF.LOOKDEED = { CAT: 'House looks', IDS: [] };
/* id, name, what it covers, skill, min, diff, station, tool, inputs */
const LIST = [
  ['look_roof', 'Plain roofing deed', 'a russet, golden straw or charcoal roof', 'carpentry', 55, 75, 'bench', 'knife', { pine: 16, ironshard: 12 }],
  ['look_roof_fine', 'Fine roofing deed', 'a moss green or heather blue roof', 'carpentry', 80, 97, 'bench', 'knife', { pine: 20, ironbar: 2, ironshard: 16, shelldust: 6 }],
  ['look_wash', 'Plain limewash deed', 'cream or sage walls on a whitewashed cottage', 'tailoring', 50, 70, 'bench', 'sewkit', { shelldust: 10, cloth: 4, reedash: 4 }],
  ['look_wash_fine', 'Fine limewash deed', 'rose or pale blue walls on a whitewashed cottage', 'tailoring', 78, 95, 'bench', 'sewkit', { shelldust: 16, cloth: 6, reedash: 6, marshroot: 4 }],
  ['look_garden', 'Plain garden deed', 'a cottage garden or a kitchen garden', 'carpentry', 50, 70, 'bench', 'knife', { pine: 10, flax: 8, marshroot: 3 }],
  ['look_garden_fine', 'Fine garden deed', 'blossom trees or clipped hedges', 'carpentry', 78, 95, 'bench', 'knife', { pine: 16, flax: 12, marshroot: 6, ironshard: 6 }],
  ['look_lamps', 'House lamps deed', 'windows lit all night', 'tinkering', 50, 70, 'bench', 'tongs', { ironbar: 2, vial: 3, lanternoil: 4 }],
  ['look_floor', 'Plain floor deed', 'timber boards or packed earth', 'carpentry', 55, 75, 'bench', 'knife', { pine: 14, ironshard: 8 }],
  ['look_floor_fine', 'Flagstone floor deed', 'a floor of flagstones', 'blacksmithy', 75, 93, 'anvil', 'tongs', { ore: 14, ironbar: 1, shelldust: 6 }],
  ['look_hearth', 'Fireplace deed', 'a fireplace on the back wall', 'blacksmithy', 82, 98, 'anvil', 'tongs', { ironbar: 8, ore: 6, shelldust: 6 }]
];
for (const [id, n, what, skill, min, diff, station, tool, inputs] of LIST) {
  D.IDS.push(id);
  SF.ITEMS[id] = { id, n, kg: .1, cat: 'deed', icon: 'vendor_contract', trade: true, nosell: true, qp: 'commodity', lookDeed: true, flavor: 'For ' + what + '. Carry it to the sign of your own house and choose House looks. It is used up there.' };
  SF.PRICES[id] = 1;   // raised to what it costs to make by SF.applyRefPrices: a yardstick only, no keeper trades in it
  SF.RECIPES.push({ id, name: n, out: id, qty: 1, skill, min, diff, station, tool, cat: D.CAT, inputs });
}
if (typeof SF.reindexRecipes === 'function') SF.reindexRecipes();
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
