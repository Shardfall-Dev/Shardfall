/* Anniabreen wild places (SF_WILDPLACES; docs/design/WILD_PLACES.md): small places worth finding in the parts of the wild that had
   nothing, named foes who hold some of them, and the goods each region is known for. One pure file (no DOM, no network, no clock of
   its own) shared by the game (build.sh puts it into the page; src/wildplaces.js) and the server (server/src/world/wildplaces.ts,
   items.ts rollLoot), so both make the same choices from the same inputs:
     · SITES: 32 places. Each has a middle where its cache lies, pictures round it (nothing blocks, no tile changes) and words to read.
       Every tile within 12 m of each middle could never hold a player's house (the housing map as it stood before them), so no plot is
       lost and no house stands on one: tests/server/unit/wildplaces.test.ts checks that against the exported map.
     · FOES: sixteen of the places are the lair of one named foe: an existing creature copied, a little larger, tougher and painted, on an
       ordinary spawner of one, back 36 to 84 minutes after it falls. Never a boss: one person who can beat its kind can beat it.
       Each has one decoration of its own (src/furniture.js RARE.MORE, where 'nam:<id>'), and that is prestige only.
     · the cache: a small pile of coin and the region's goods. Taken, it fills again after CACHE.again seconds, and never while anyone
       is near. One person alone can clear any of them.
     · GOODS and spoils(): what each region is known for. Caches hold it, the named foes carry it, and any stronger creature of that
       region now and then has a little of it on it.
   Nothing here sells for much: tools/economy/wild_places.js counts what it all adds and fails when it is more than a small share of an
   hour's fighting. */
(function (root, factory) {
  const A = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else root.SF_WILDPLACES = A;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const WP = { VERSION: '1.0.0' };

  /* seconds and metres. first: the wait after a fresh start (a restart, a new offline game); again: the wait after a cache is taken or has
     crumbled; clear: no cache fills while a living character is this near; life: how long one lies untouched; touched: how long what is
     left of an opened one lies; noticeR: how near you come before you notice the place; lookR: how near you read it; keepOff: the least
     distance from any gate of Abeerdoom (the new players' ground is not ours); resp: a named foe's return (the ecology rolls 0.6 to
     1.4 times it) */
  WP.CFG = { first: [300, 7200], again: [7200, 18000], clear: 45, life: 86400, touched: 1200, every: 10, noticeR: 13, lookR: 2.6, keepOff: 400, resp: 3600 };
  WP.CACHE = { quiet: { gold: [15, 40], goods: 2 }, held: { gold: [35, 75], goods: 3 }, rare: .03 };
  WP.SPOILS = { ch: .035, diff: 30 };

  /* what each region is known for: [item, least, most, weight]. Plain goods that keepers and crafters already trade. */
  WP.GOODS = {
    mynoc: [['ore', 4, 9, 4], ['ironbar', 1, 4, 3], ['ore_dull_copper', 3, 6, 2], ['ore_shadow_iron', 2, 5, 2], ['rivet', 4, 10, 1], ['pickaxe', 1, 1, 1], ['lanternoil', 2, 4, 1]],
    vespar: [['cloth', 5, 12, 4], ['silk', 2, 5, 3], ['thread', 5, 12, 2], ['dye_pot_madder', 1, 1, 1], ['dye_pot_indigo', 1, 1, 1], ['dye_pot_saffron', 1, 1, 1], ['silverjack', 1, 3, 2]],
    skara: [['log_oak', 4, 9, 3], ['log_yew', 3, 7, 2], ['hide', 4, 9, 3], ['hide_wolf', 2, 5, 2], ['feather', 8, 20, 2], ['shaft', 5, 12, 2], ['cookedmeat', 2, 4, 1]],
    moonglen: [['blankscroll', 3, 8, 3], ['black_pearl', 3, 8, 2], ['blood_moss', 3, 8, 2], ['mandrake_root', 3, 8, 2], ['sulfurous_ash', 3, 8, 2], ['scroll.09', 1, 1, 1], ['scroll.14', 1, 1, 1], ['scroll.19', 1, 1, 1]],
    southwatch: [['arrow', 10, 25, 3], ['bolt', 10, 25, 2], ['bandage', 4, 10, 3], ['strap', 4, 9, 2], ['hide_thick', 3, 6, 2], ['draught', 1, 2, 1], ['travelloaf', 2, 4, 1]],
    quay: [['seacod', 1, 3, 3], ['shelldust', 4, 9, 2], ['cloth', 4, 9, 2], ['lanternoil', 2, 4, 1]],
    camp: [['bone', 4, 9, 3], ['garlic', 3, 8, 2], ['bandage', 3, 8, 2], ['reedash', 3, 8, 1]],
    abeerdoom: [['travelloaf', 1, 3, 3], ['softcheese', 1, 3, 2], ['bandage', 2, 6, 2], ['yarn', 4, 9, 1]] };

  /* the named foes. mon is laid over a copy of the base's MON entry (src/wildplaces.js wpSpecies); damage is written already doubled,
     like every MON entry (_x2). k: how much larger it is drawn. goods: how many lots of its region's goods it carries (GOODS). */
  const foe = (base, tint, k, mon) => ({ base, tint, k, mon: Object.assign({ named: 1, _x2: 1 }, mon) });
  WP.FOES = {
    np_brask: foe('bandit', '#6a2a22', 1, { n: 'Brask Sixfinger', hp: 112, atk: 64, def: 62, dmg: [18, 28], armor: 26, diff: 66, hideChance: 0, purse: [20, 40], loot: { gold: [45, 80], ironbar: [2, 5], lockpick: [1, 4] }, rare: [['ring', .12], ['sword', .12]] }),
    np_gullet: foe('ogre', '#7a6a3a', 1.15, { n: 'Old Gullet', hp: 240, atk: 87, def: 77, dmg: [29, 40], armor: 24, diff: 95, loot: { gold: [60, 105], meatpie: [1, 3], bandage: [4, 10] }, rare: [['warmace', .12], ['bracelet', .1]] }),
    np_halvard: foe('skeletal_knight', '#5a6a7a', 1.1, { n: 'Sergeant Halvard', hp: 262, atk: 90, def: 82, dmg: [36, 58], armor: 28, diff: 90, loot: { gold: [60, 105], bone: [4, 8], arrow: [15, 30], bandage: [4, 8] }, rare: [['broadsword', .15], ['ring', .1]] }),
    np_ysk: foe('stone_harpy', '#7a8a9a', 1.2, { n: 'Ysk of the High Nests', hp: 262, atk: 74, def: 76, dmg: [29, 45], armor: 18, diff: 77, loot: { gold: [45, 85], feather: [15, 30], ore_shadow_iron: [2, 5] }, rare: [['necklace', .15], ['ring', .1]] }),
    np_vargha: foe('orc_captain', '#8a4a1a', 1.18, { n: 'Vargha Tallowhand', hp: 178, atk: 86, def: 80, dmg: [31, 47], armor: 29, diff: 88, loot: { gold: [60, 100], hide_thick: [3, 6], bandage: [2, 6] }, rare: [['waraxe', .18], ['bracelet', .1]] }),
    np_greymuzzle: foe('dire_wolf', '#8a8a8e', 1.25, { n: 'Greymuzzle', hp: 128, atk: 73, def: 67, dmg: [20, 30], armor: 16, diff: 72, loot: { gold: [25, 50], hide_wolf: [3, 6], arrow: [8, 16] }, rare: [['ring', .1]] }),
    np_marra: foe('smuggler', '#2a5a6a', 1, { n: 'Marra Quickwater', hp: 108, atk: 66, def: 64, dmg: [18, 28], armor: 22, diff: 66, speed: 4.4, hideChance: 0, purse: [20, 40], loot: { gold: [45, 80], silk: [3, 6], dye_pot_indigo: [0, 1] }, rare: [['cutlass', .15], ['necklace', .1]] }),
    np_coil: foe('giant_serpent', '#3a6a3a', 1.2, { n: 'the Reed Coil', hp: 250, atk: 82, def: 73, dmg: [31, 45], armor: 23, diff: 92, loot: { gold: [50, 90], hide_spined: [2, 5], antidote: [1, 2] }, rare: [['bracelet', .12]] }),
    np_brothers: foe('ettin', '#6a5a7a', 1.12, { n: 'the Quarrelling Brothers', hp: 280, atk: 76, def: 66, dmg: [31, 46], armor: 29, diff: 85, loot: { gold: [65, 115], ironbar: [3, 6], ore_dull_copper: [3, 7] }, rare: [['club', .2], ['necklace', .1]] }),
    np_threnody: foe('dread_spider', '#5a2a5a', 1.2, { n: 'Old Threnody', hp: 250, atk: 76, def: 69, dmg: [31, 45], armor: 26, diff: 81, loot: { gold: [30, 65], silk: [8, 14], ore: [3, 7] }, rare: [['ring', .12]] }),
    np_snagtooth: foe('troll', '#4a5a2a', 1.12, { n: 'Snagtooth', hp: 236, atk: 74, def: 64, dmg: [29, 41], armor: 27, diff: 83, loot: { gold: [60, 105], hide_troll: [1, 3], ore_shadow_iron: [2, 5] }, rare: [['maul', .12], ['ring', .1]] }),
    np_slate: foe('gargoyle', '#4a5260', 1.2, { n: 'the Slate Warden', hp: 184, atk: 74, def: 73, dmg: [25, 37], armor: 40, diff: 79, loot: { gold: [60, 100], ironbar: [2, 5], cloth: [4, 9] }, rare: [['spear', .12], ['ring', .1]] }),
    np_shift: foe('earth_elemental', '#6a4a2a', 1.12, { n: 'the Ninth Shift', hp: 310, atk: 73, def: 72, dmg: [29, 43], armor: 46, diff: 87, loot: { gold: [50, 90], ore: [6, 12], ore_copper: [3, 7], ironbar: [2, 5] }, rare: [['pickaxe', .3], ['bracelet', .1]] }),
    np_thornhide: foe('grizzly_bear', '#5a3a22', 1.18, { n: 'Thornhide', hp: 272, atk: 74, def: 67, dmg: [25, 38], armor: 26, diff: 81, loot: { gold: [20, 45], hide_thick: [4, 8], log_yew: [3, 7] }, rare: [['necklace', .1]] }),
    np_lodger: foe('wraith', '#4a6a6a', 1.12, { n: 'the Last Lodger', hp: 138, atk: 65, def: 57, dmg: [29, 43], armor: 21, diff: 68, loot: { gold: [50, 100], cloth: [4, 9], bone: [3, 6] }, rare: [['ring', .14]] }),
    np_quillon: foe('skeletal_mage', '#4a3a7a', 1.1, { n: 'Scholar Quillon', hp: 134, atk: 66, def: 57, dmg: [17, 27], armor: 25, diff: 67, loot: { gold: [50, 90], blankscroll: [4, 8], black_pearl: [3, 7], mandrake_root: [3, 7] }, rare: [['scroll.27', .2], ['ring', .1]] }) };

  /* the places. c: the cache [its name, its picture]; foe: who holds it; props: [picture, dx, dy] round the middle, tall things behind (up the
     screen: both less than 0). */
  const S = (id, x, y, n, c, foeId, say, props) => ({ id, x: x + .5, y: y + .5, n, c, foe: foeId || null, say, props });
  const BOX = ['old strongbox', 'hk_chest_n'], CRATE = ['stack of crates', 'hk_crates'], PACKS = ['hidden packs', 'rm_packs'], URN = ['offering urn', 'sr_urn'], CASK = ['sealed cask', 'hk_barrel'], SACKS = ['pile of sacks', 'td_sacks'], HEAP = ['picked-over heap', 'rm_heap'];
  WP.SITES = [
    /* ---- held by somebody ---- */
    S('sixth', 1371, 719, 'a toll nobody voted for', BOX, 'np_brask', 'A board counts every traveller who paid. The last nine marks have been crossed out, one by one.',
      [['cp_tent_x', -3.4, -2.6], ['rm_tally', -1.6, -2.2], ['cp_stakes_x', 1.6, -3.2], ['cp_fire', 2.2, .6], ['cp_logseat', 3, 2], ['hk_barrel', -3, 1.2]]),
    S('larder', 1571, 1374, 'a very large larder', SACKS, 'np_gullet', 'The pot is still warm. Most of the bones are sheep. Most of them.',
      [['cp_cookpot', -1.8, -1.6], ['cp_dryrack', -4, -1.2], ['rm_bones', 1.8, 1.4], ['sr_bonepile', 2.6, -1.4], ['cp_leanto_x', .4, -4], ['rm_bones', -2.4, 2.6]]),
    S('watchend', 1357, 966, 'a post that was never relieved', BOX, 'np_halvard', 'The roster is scratched into the stone. The same name fills the last forty nights.',
      [['rm_beacon', -2.4, -2.4], ['rm_wall_a', -4, .6], ['rm_wall_b', .8, -4], ['td_weapon_rack', 2.4, -2], ['cp_fire_cold', 1.8, 1.8], ['cp_bedroll_x', -1.6, 2.6]]),
    S('nests', 2160, 1300, 'the high nests', HEAP, 'np_ysk', 'Rope, a boot, half a ladder. Climbers came for the eggs. The nests were built out of what they left.',
      [['hd_stalagmites', -2.6, -2.4], ['rm_rope', 1.6, -1.4], ['rm_bones', 2.4, 1.2], ['gm_eggs', -1.8, 1.6], ['hd_stalagmites', 3.4, -2.6], ['rm_bones', -3, .2]]),
    S('tallow', 1655, 1209, 'the tallow yard', CRATE, 'np_vargha', 'Rows of dipped candles, all the same length. Whoever makes them is proud of the work.',
      [['cp_totem', -2.6, -2.2], ['cp_tent_hide', .8, -4], ['cp_stakes_y', 3.2, -1], ['hk_cauldron', -1.4, 1.8], ['sr_candles', 1.4, 1.4], ['cp_fire', 2.6, 2.4], ['rm_hooks', -4, .4]]),
    S('oldtrap', 1102, 1189, 'a trapper’s last line', PACKS, 'np_greymuzzle', 'Eleven snares, all sprung, all empty. The twelfth is tied neatly round the trapper’s own lantern.',
      [['rm_snare', -1.6, -1.2], ['rm_snare', 1.8, .8], ['cp_tent_fallen', -3, -3], ['rm_lantern', 1.2, -2.2], ['rm_bones', -2.2, 2], ['rm_snare', .6, 2.8], ['cp_logseat', 3.2, -1.4]]),
    S('dryharbour', 1540, 755, 'a harbour with no water', CASK, 'np_marra', 'Forty casks with Vespar’s tax seal, a map of every customs post, and no sea for a long way.',
      [['rm_map', -1.8, -1.8], ['cp_tent_y', -3.6, 1], ['td_barrels', 1.8, -2.4], ['td_barrels', 3, -1], ['cr_cart_wreck_x', .4, -4.2], ['cp_fire', 2.4, 1.8]]),
    S('reedbed', 1051, 1408, 'the flattened reeds', HEAP, 'np_coil', 'The reeds lie in one long curve, and then in another. It is not wind.',
      [['cp_hut_reed', -3.4, -3], ['gm_shed_skin', 1.8, -1], ['rm_bones', -1.8, 1.6], ['wd_reed_3', 2.8, 1.8], ['wd_reed_3', -2.8, .4], ['wd_reed_1', 1, 2.8], ['gm_shed_skin', -1, -2.4]]),
    S('halves', 992, 401, 'a camp divided', BOX, 'np_brothers', 'A line is scratched down the middle of the camp. Two fires, two stools, and one pot, cut in half.',
      [['cp_fire', -2.6, 1.6], ['cp_fire', 2.2, -2], ['hk_stool', -3.6, 2.4], ['hk_stool', 3.4, -2.6], ['cp_leanto_x', -3.4, -2.6], ['rm_scales', -.6, -2.6], ['rm_bones', 2.4, 1.6]]),
    S('webbed', 1749, 452, 'the lantern in the webs', PACKS, 'np_threnody', 'Someone hung a lantern here so they could find the way back. It is still lit. They did not.',
      [['rm_lantern', -1.4, -1.4], ['sr_pillar_broken', -3.2, -1.6], ['sr_pillar_broken', 1.8, -3.4], ['rm_bones', 1.6, 1.2], ['td_rubbish', -2.2, 2.2], ['sr_bonepile', 3, -.6]]),
    S('gnawed', 1138, 189, 'the gnawed boundary', BOX, 'np_snagtooth', 'The boundary stone has teeth marks in it. They start a good deal higher than your head.',
      [['rm_boundary', -1.4, -1.6], ['cr_cart_wreck_y', -3.8, -1.4], ['cr_wheel_flat', 2, -1.8], ['rm_bones', 1.8, 1.4], ['sr_bonepile', -2, 2.2], ['cp_crate_broken', 3.2, .6]]),
    S('slates', 1828, 1196, 'a monument to nobody', URN, 'np_slate', 'The names have been cut away with great care. Whatever did it has stayed to be sure they are not put back.',
      [['rm_monument', -2.8, -2.8], ['sr_pillar_broken', 2.2, -2.8], ['sr_pillar_broken', -3.4, 1.4], ['rm_stonework', 2.4, 1.2], ['kp_rubble', 1, 2.6], ['kp_rubble', -1.4, 1.2]]),
    S('ninth', 1831, 184, 'the shaft with no way out', CRATE, 'np_shift', 'Eight shifts signed the board. Under them, in mud, the hill has signed as well.',
      [['rm_adit', -3, -3.4], ['rm_ore_bin', 2, -2.2], ['hd_cart_tipped', -2.8, 1.4], ['rm_spoil', 2.8, .8], ['hd_miner_remains', 1.4, 2.4], ['rm_gears', -1.4, -1.2]]),
    S('beeyard', 997, 612, 'a broken bee yard', CASK, 'np_thornhide', 'Every hive has been opened, politely, from the top. The bees have given up arguing.',
      [['td_beehives', -2, -2], ['td_beehives', 1.4, -3], ['td_rubbish', 2.2, .8], ['cp_logseat', -2.6, 1.6], ['sk_woodpile', -4, -.8], ['cp_crate_broken', 1.8, 2.2]]),
    S('noinn', 2023, 1332, 'an inn without walls', CASK, 'np_lodger', 'The walls went years ago. The table is laid for one, and the bill beside it is a hundred and six years long.',
      [['td_inn_table', -1.6, -1.6], ['hk_stool', -.2, -2.4], ['td_inn_keg', -3.6, -1.6], ['rm_wall_a', -4.4, .8], ['rm_wall_b', 1.4, -4.4], ['sr_ghostlamp', 2.2, -1.6], ['cp_bedroll_y', 2.4, 1.8], ['rm_mugs', -2.2, 1.6]]),
    S('overdue', 2512, 681, 'the overdue reading room', BOX, 'np_quillon', 'A lectern, a dead lamp and a pile of college books. The slip in the top one reads: due back in spring.',
      [['hk_lectern', -1.4, -1.6], ['sb_pillar_broken', -3.2, -.8], ['sb_pillar_broken', .6, -3.6], ['hk_top_books', 1.6, -1.2], ['sr_candles', -1.8, 1.4], ['hk_top_books', 2.2, 1.4], ['kp_rubble', -2.8, 2.2]]),
    /* ---- quiet ones ---- */
    S('cairnring', 1263, 679, 'a ring of waystones', URN, null, 'Five stones, set by five families who agreed on nothing else.',
      [['rm_boundary', -2.4, -1.4], ['rm_boundary', 0, -2.8], ['rm_boundary', 2.4, -1.4], ['rm_boundary', 2, 1.8], ['rm_boundary', -2, 1.8]]),
    S('charcoal', 1059, 926, 'a charcoal burner’s clearing', SACKS, null, 'The mound was banked properly and left to burn slow. He meant to be back by morning.',
      [['rm_spoil', -2.2, -2], ['rm_coal', 1.6, -1.2], ['sk_woodpile', -4, .4], ['cp_leanto_y', .8, -4], ['cp_logseat', 1.8, 1.8]]),
    S('coldcamp', 1332, 1316, 'a cold camp', PACKS, null, 'Three bedrolls, still made up. Three pairs of boots, still beside them.',
      [['cp_fire_cold', -.2, -1.8], ['cp_bedroll_x', -2.4, -1.2], ['cp_bedroll_y', 2, -2.2], ['cp_bedroll_x', -1.8, 2], ['cp_tent_fallen', 2.6, 1.6]]),
    S('waycross', 1458, 901, 'a wayside shrine', URN, null, 'Travellers left what they could spare. Travellers who could spare nothing took it. That is what it is for.',
      [['rm_shrine', -1.8, -1.8], ['sr_candles', 1.4, -1.2], ['td_bench_stone', -2.6, 1.8], ['sr_wreath', .8, 1.4], ['td_flowerpots', 1.8, .6]]),
    S('gallery', 1472, 625, 'a surveyor’s table', PACKS, null, 'A plan of a town that was never built. It has a very good square.',
      [['rm_drafting', -1.6, -1.6], ['cp_tent_x', -4, .2], ['rm_timber', 1.4, -3], ['rm_boundary', 2.8, .8], ['cp_fire_cold', -.8, 2.2]]),
    S('lastbell', 1495, 1050, 'a bell under a tree', URN, null, 'The rope is long gone. In a hard wind it still tries.',
      [['sr_funeral_bell', -2, -2], ['sr_tombstones', 1.8, -2.2], ['sr_tombstones', -3.4, 1], ['sr_wreath', 1.2, 1.4], ['td_bench_stone_y', 2.8, .4]]),
    S('proving', 1603, 154, 'a prospector’s folly', CRATE, null, 'A hundred paces of trench, dug beside the vein from one end to the other.',
      [['rm_spoil', -2.4, -1.4], ['rm_spoil', 1.8, -2.6], ['hd_pick_rack', -1, -3], ['rm_bellows', 2.6, .8], ['cp_tent_fallen', -3.2, 1.8]]),
    S('drovers', 1752, 1471, 'a drovers’ halt', SACKS, null, 'The trough is dry. The rail is worn smooth by a hundred years of halters.',
      [['td_hitching_rail', -2, -2], ['td_trough', 1.6, -1.6], ['cp_logseat', -2.4, 1.6], ['td_hay_bales', 2.8, .8], ['cp_fire_cold', .4, 2]]),
    S('oathstone', 1277, 1459, 'a duelling ground', BOX, null, 'Two swords stand rusted into the turf, ten paces apart. Both of them are pointing the same way: home.',
      [['td_obelisk', -2.2, -2.4], ['td_weapon_rack', 1.8, -2], ['sr_tombstones', -3, 1.2], ['td_bench_stone', 2.6, 1.2]]),
    S('dyers', 1627, 906, 'a dyer’s washing place', CASK, null, 'The grass is blue here, and red over there, and nothing will grow on the green.',
      [['rm_vat', -2, -1.4], ['rm_vat', .2, -2.6], ['td_washing_line', -4, .6], ['td_shelf_cloth', 2.6, -1.8], ['rm_beam', 1.8, 1.6]]),
    S('ferryless', 1852, 528, 'a ferry on dry land', CRATE, null, 'The river moved. The ferryman did not see why he should.',
      [['rm_ferry', -2.6, -2.6], ['rm_rope', 1.6, -1.2], ['sb_net_heap', -2, 1.8], ['td_barrels', 2.6, -2], ['cp_logseat', 1.8, 1.8]]),
    S('eyrie', 2153, 1207, 'a hermit’s ledge', URN, null, 'One mug, one stool, one candle. A second stool lies underneath, still wrapped.',
      [['cp_leanto_x', -3, -2.8], ['hk_stool', 1.4, -1.4], ['sr_candles', -1.6, 1.2], ['rm_mugs', 2, .8], ['cp_fire_cold', .6, 2]]),
    S('cartgrave', 1698, 1303, 'where the carts end up', CRATE, null, 'Four carts, four different years. The road looks shorter from up there.',
      [['cr_cart_wreck_x', -3, -2], ['cr_cart_wreck_y', 1.2, -3.8], ['cr_wheel_flat', 1.8, 1.2], ['td_cart_wheel', -1.6, 1.8], ['cp_crate_broken', 3.2, -.8]]),
    S('snowmark', 1010, 228, 'a climbers’ cairn', PACKS, null, 'Every climber adds a stone going up. There are a good many more stones than names coming down.',
      [['rm_stonework', -1.6, -1.6], ['rm_boundary', .6, -2.6], ['rm_rope', 1.8, -.8], ['cp_tent_fallen', -3.2, 1.2], ['cp_fire_cold', 1.4, 1.8]]),
    S('players', 1633, 731, 'a stage in the grass', BOX, null, 'The players left mid-scene. The villain’s cue is still chalked on the boards, and the hero’s is not.',
      [['rm_stage', -2, -2], ['td_dress_form', -3.6, .4], ['kp_mask_pile', 1.4, -1.6], ['td_bench_wood', 1.8, 1.8], ['td_bench_wood', -.6, 2.8]]),
    S('orrery', 2488, 846, 'a stargazer’s garden', URN, null, 'The sundial is an hour slow. A note begs the reader, very politely, not to correct it.',
      [['td_sundial', -1.6, -1.6], ['td_bench_stone', -2.8, 1.4], ['sb_pillar_broken', 1.8, -2.6], ['td_flowerbed', 2.4, .8], ['td_flowerpots', .8, 2]])];
  WP.byId = id => WP.SITES.find(s => s.id === id) || null;
  /* the place at a cache's spot (a cache lies exactly on its middle), or null */
  WP.at = (x, y) => WP.SITES.find(s => Math.abs(s.x - x) < .01 && Math.abs(s.y - y) < .01) || null;
  WP.near = (x, y, r) => { let best = null, bd = r; for (const s of WP.SITES) { const d = Math.hypot(s.x - x, s.y - y); if (d <= bd) { bd = d; best = s; } } return best; };
  /* every cache name (a pile of one of these names is a cache: src/game.js drawPile, src/wildplaces.js) and its picture */
  WP.ART = {}; for (const s of WP.SITES) WP.ART[s.c[0]] = s.c[1];

  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
  const between = (a, b, rng) => a + Math.min(b - a, Math.floor(rng() * (b - a + 1)));
  /* n different lots of a region's goods: [[item, how many], ...] */
  WP.goods = (region, n, rng) => {
    const left = (own(WP.GOODS, region) || []).slice(), out = [];
    while (out.length < n && left.length) {
      let u = rng() * left.reduce((a, g) => a + g[3], 0), i = 0; while (i < left.length - 1 && (u -= left[i][3]) >= 0) i++;
      const g = left.splice(i, 1)[0]; out.push([g[0], between(g[1], g[2], rng)]);
    }
    return out;
  };
  /* what a kill leaves on top of its own loot, or null: a player's kill (who), in a region of the open world (region: null underground), of a
     creature of SPOILS.diff or more. The caller draws it last of all, so no other roll of the kill moves. */
  WP.spoils = (who, region, d, rng) => {
    if (!who || !region || !d || d.boss || d.gmEv || (d.diff || 0) < WP.SPOILS.diff || !(rng() < WP.SPOILS.ch)) return null;
    return WP.goods(region, 1, rng)[0] || null;
  };
  /* what a filled cache holds: { gold, goods: [[item, qty]], rare }; rare: also one of the region's own plain rares (the caller makes it) */
  WP.fill = (s, region, rng) => { const C = s.foe ? WP.CACHE.held : WP.CACHE.quiet; return { gold: between(C.gold[0], C.gold[1], rng), goods: WP.goods(region, C.goods, rng), rare: rng() < WP.CACHE.rare }; };
  WP.wait = (first, rng) => { const w = first ? WP.CFG.first : WP.CFG.again; return between(w[0], w[1], rng); };
  /* that as items (src/rules.js SF; the game and the server alike). A rare here is always a plain one: the caches hold no trophies. */
  WP.items = (SF, s, rng) => {
    const D = SF.RARES.DROPS, region = D.place(s.x, s.y).region, f = WP.fill(s, region, rng), out = [SF.newItem('gold', f.gold)];
    for (const [id, q] of f.goods) if (SF.ITEMS[id]) out.push(WP.make(SF, id, q));
    if (f.rare) { const pool = (own(D.REGIONS, region) || []).filter(id => D.grade(id) === 1); if (pool.length) { const it = D.take({ v: 1, id: pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] }); if (it) out.push(it); } }
    return out;
  };
  WP.make = (SF, id, q) => (SF.EQ.isGear(id) ? SF.EQ.make(id, { origin: 'loot' }) : SF.newItem(id, q, SF.WEARABLE(id) ? { cond: 60, maxc: 100 } : null));

  /* one cache's turn, the same offline and online. st: { at: when it fills next, n: how many things it held when filled, or null while empty }.
     seen: { n: things lying there now (0: gone), left: seconds it still lies, near: a living character within CFG.clear }.
     Returns { do: 'fill' } (the caller puts a cache down, then sets st.n), { do: 'fade', left } (somebody opened it: what is left goes sooner)
     or null. */
  WP.fresh = (now, rng) => ({ at: now + WP.wait(true, rng), n: null });
  WP.think = (st, now, seen, rng) => {
    if (seen.n > 0) { if (st.n === null) st.n = seen.n; return seen.n < st.n && seen.left > WP.CFG.touched ? { do: 'fade', left: WP.CFG.touched } : null; }
    if (st.n !== null) { st.n = null; st.at = now + WP.wait(false, rng); return null; }
    return now >= st.at && !seen.near ? { do: 'fill' } : null;
  };
  /* the spawners of the named foes, one each */
  WP.spawners = () => WP.SITES.filter(s => s.foe).map(s => ({ type: s.foe, x: s.x, y: s.y, r: 4, site: s.id }));

  WP.LINES = { notice: n => `You come upon ${n}.`, look: s => s.say };
  return WP;
});
