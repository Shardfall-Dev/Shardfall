/* Props that were still flat code shapes are drawn with Blender kit sprites that already exist (docs/art/PLACEHOLDERS.md).
   Loaded after the prop tables and before the world is generated, which is when a placed piece takes its draw function.
   The crafting tiles (forge, anvil, bench, still, fire) are in envTall (src/game.js). A prop without its sprite keeps the old code. */
(function () {
  const swap = (T, map) => { for (const k in map) { const id = map[k]; if (T[k] && ENV_SPR[id]) T[k] = (g, p) => envDraw(g, id, p.x, p.y); } };
  const town = { anvil: 'anvil_stump', campfire: 'cp_fire', tent: 'cp_tent_x', ore_cart: 'hd_cart', slack_tub: 'slack_tub', quench: 'slack_tub', picks: 'hd_pick_rack', hearth: 'td_inn_fireplace',
    monument: 'rm_monument', ore_bin: 'rm_ore_bin', mugs: 'rm_mugs', scales: 'rm_scales', map: 'rm_map', tally: 'rm_tally', board: 'rm_tally', rope: 'rm_rope', hooks: 'rm_hooks', packs: 'rm_packs',
    coal: 'rm_coal', bellows: 'rm_bellows', vat: 'rm_vat', drafting: 'rm_drafting', timber: 'rm_timber', spoil: 'rm_spoil', gears: 'rm_gears', truss: 'rm_truss', stonework: 'rm_stonework' };
  swap(MYNOC_LMD, town); swap(LMD, town);
  // a shop counter is as long as its piece says: one metre of counter repeated along it
  if (ENV_SPR.rm_counter) for (const T of [MYNOC_LMD, LMD]) if (T.counter) T.counter = (g, p) => { const n = p.len || 3; for (let i = 0; i < Math.ceil(n); i++) envDraw(g, 'rm_counter', p.x + Math.min(i, n - 1) + .5, p.y); };
  swap(LMD, { ab_throne: 'kp_throne', ab_pillar: 'kp_pillar' });
  swap(FLMD, { tent: 'cp_tent_hide', hut: 'cp_hut_reed', campfire: 'cp_fire', totem: 'cp_totem' });
})();
