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
  swap(LMD, { ab_throne: 'kp_throne', ab_pillar: 'kp_pillar', tower: 'rm_tower', dome: 'rm_dome', portal: 'rm_adit', beam: 'rm_beam' });
  swap(MYNOC_LMD, { beam: 'rm_beam' });
  swap(FLMD, { bones: 'rm_bones', crypt: 'rm_crypt' });
  // the stage is as long as its piece says, one metre of boards repeated along it
  if (ENV_SPR.rm_stage) for (const T of [MYNOC_LMD, LMD]) if (T.stage) T.stage = (g, p) => { const n = Math.round(p.len || 4); for (let i = 0; i < n; i++) envDraw(g, 'rm_stage', p.x - n / 2 + i + .5, p.y); };
  if (ENV_SPR.rm_ferry) LMD.ferry = (g, p) => { g.save(); g.translate(0, Math.sin(GT * 2) * 1.5); envDraw(g, 'rm_ferry', p.x, p.y); g.restore(); };
  // the lamp itself stays a drawn glow in the lantern's glass
  if (ENV_SPR.rm_lantern) LMD.lantern = (g, p) => { envDraw(g, 'rm_lantern', p.x, p.y); g.fillStyle = 'rgba(255,210,122,.8)'; g.fillRect(SX(p.x, p.y) - 3, SY(p.x, p.y) - 35, 6, 6); };
  swap(FLMD, { tent: 'cp_tent_hide', hut: 'cp_hut_reed', campfire: 'cp_fire', totem: 'cp_totem' });
})();
