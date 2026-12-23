/* ================= WYRMHOLD (vNEXT): the tier-6 dungeon, the Crimson Tithe's slaughterhouse ================= /
   The last of the five sealed frontier mouths to open, and the one brutal dungeon (plan: docs/design/DUNGEONS.md, tier 6 above
   Sorrowstone). The Crimson Tithe, a cult that bargains with daemons, holds the old gargoyle fortress under Greyspine. Four levels,
   each harder than the one above:
     1 · the Tithe Gate       acolytes and flayers on watch with the old gargoyle guard; a Tithe-priest keeps the gate.
     2 · the Trophy Halls     rows of hanging heads, flayers and priests, stone gargoyles and a dread spider kept as a pit beast.
     3 · the Slaughter Pits   chained butchers (a cyclops, an ogre), pit beasts (dread spiders, giant serpents) and blood channels.
     4 · the Red Altar        daemons, the High Priest and the Tithe's priests; the Archdaemon at the altar.
   The mouth is the old sealed cave in Greyspine (FRONT_SITES 'wyrmhold'). Like the other dungeons the levels are sealed 90×90 pockets
   of the one world map, here in the empty eastern sea west and north of Sorrowstone's last level (x 2330-2515, y 1125-1310), and stairs
   move you there at once.
   The cult is ordinary humans: Tithe acolytes (butcher's aprons, cleavers), flayers (fast, their knives open wounds that bleed),
   Tithe-priests (blood-red robes, bone masks, casters who call a bound daemon) and the High Priest (an iron mask, a circle 7 caster), drawn
   from the player's 3D sheets and dressed by the wardrobe (src/wardrobe.js W.HOSTILE tithe_*). The daemon is the Bestiary 2.0 pack's own
   sheet given its stat line (src/bestiary2.js); the Archdaemon is that daemon, scaled up, painted blood-dark and given the boss flag.
   No new creature art, no Ludo.
   Captives: each level holds the cult's prisoners in cages. Freeing one pays (their thanks and what they hid) but the Tithe hears the
   cage door: cultists come running. Tithe bowls: the cult's offering bowls hold gold; take it and a bound daemon is called down on you.
   Blood channels (levels 3 and 4) slow anyone wading through them. The Archdaemon floods the altar hall with pools of blood at two
   thirds of its life (standing in one burns) and calls two bound daemons at one third.
   Reduced gore (Options, SETTINGS.gore): heads become carved wooden effigies, blood becomes dark water, carcasses become sacks; the same
   props, the same rules (WH_GORE swaps each gory piece for its _rg twin). The layout comes from its own seeded stream (mulberry(8161),
   chests and traps on mulberry(8167), dressing on 8181 plus the level) and is generated after Sorrowstone, so nothing outside the four
   pockets and the mouth's stair tile moves.
   Mining: every rock face rolls from its level's table (SF.DUNGEON_ORE wh1-wh4: agapite, verite and the realm's best valorite chance).
   Props: the Blender Tithe kit tithe-v1 (src/envkit-art-tithe.js), rendered on the owner's PC. */
const WHS = { site: null, rooms: {}, veins: {}, stairs: {}, captives: [], bowls: [], channels: [], gore: [], bound: [], pools: [], altar: null, casters: [], castT: -1 };
LEVELS.push(
  { id: 17, x0: 2425, y0: 1220, dg: 'wyrmhold', zone: 'wh1', name: 'Wyrmhold 1', grade: 3 },
  { id: 18, x0: 2330, y0: 1220, dg: 'wyrmhold', zone: 'wh2', name: 'Wyrmhold 2', grade: 3 },
  { id: 19, x0: 2330, y0: 1125, dg: 'wyrmhold', zone: 'wh3', name: 'Wyrmhold 3', grade: 3 },
  { id: 20, x0: 2425, y0: 1125, dg: 'wyrmhold', zone: 'wh4', name: 'Wyrmhold 4', grade: 3 });
const WH_ZONES = { wh1: 'Wyrmhold · the Tithe Gate', wh2: 'Wyrmhold · the Trophy Halls', wh3: 'Wyrmhold · the Slaughter Pits', wh4: 'Wyrmhold · the Red Altar' };
Object.assign(ZONE_NAME, WH_ZONES); for (const z in WH_ZONES) ZONE_MUSIC[z] = '04-the-empty-watch';
ANN_ZONE_NAME.site_wyrmhold = ZONE_NAME.site_wyrmhold = 'Wyrmhold · wilderness';   // the mouth is open now, no longer "sealed"
FRONT_SITES.find(s => s.id === 'wyrmhold').open = 1;
/* per level: rooms, creature mix (type, max, pack) in turn, rock faces, chest tiers, captives, offering bowls, blood channels, what a
   freed captive pays and who answers the alarm. Mean creature difficulty rises with depth and sits above Sorrowstone's on every level. */
const WH_LEVEL = {
  wh1: { rooms: 9, veins: 4, chest: [1, 2], captives: 1, bowls: 0, channels: 0, gold: [80, 160], alarm: ['tithe_acolyte', 1],
    mix: [['tithe_acolyte', 2, 1], ['gargoyle', 2, 1], ['tithe_acolyte', 2, 2], ['stone_gargoyle', 1, 1], ['tithe_flayer', 1, 1], ['tithe_priest', 1, 1]] },
  wh2: { rooms: 9, veins: 5, chest: [2, 2], captives: 2, bowls: 1, channels: 0, gold: [110, 200], alarm: ['tithe_flayer', 2],
    mix: [['tithe_flayer', 2, 1], ['tithe_priest', 1, 1], ['tithe_acolyte', 2, 2], ['stone_gargoyle', 1, 1], ['tithe_flayer', 2, 2], ['dread_spider', 1, 1]] },
  wh3: { rooms: 8, veins: 5, chest: [2, 2], captives: 2, bowls: 1, channels: 6, gold: [150, 260], alarm: ['tithe_flayer', 2],
    mix: [['cyclops', 1, 1], ['tithe_flayer', 2, 2], ['giant_serpent', 2, 1], ['tithe_priest', 2, 1], ['ogre', 2, 1], ['tithe_acolyte', 2, 2]] },
  wh4: { rooms: 6, veins: 6, chest: [2, 2], captives: 1, bowls: 1, channels: 4, gold: [200, 320], alarm: ['tithe_priest', 2],
    mix: [['daemon', 1, 1], ['tithe_high_priest', 1, 1], ['daemon', 2, 1], ['tithe_priest', 2, 1], ['cyclops', 1, 1]] } };
const WH_THANKS = [['bandage', 3, 6], ['black_pearl', 2, 5], ['blood_moss', 2, 5], ['nightshade', 2, 5], ['mandrake_root', 2, 4], ['stamtonic', 1, 2], ['manatonic', 1, 2]];
const WH_CULT = ['tithe_acolyte', 'tithe_flayer', 'tithe_priest', 'tithe_high_priest'];
/* reduced gore: each gory piece and its twin from the same frame (tools/envkit/kit_blender.py kit_tithe_v1) */
const WH_GORE = { wh_heads_chain: 'wh_heads_chain_rg', wh_head_spikes: 'wh_head_spikes_rg', wh_pool: 'wh_pool_rg', wh_pool_big: 'wh_pool_big_rg', wh_channel: 'wh_channel_rg',
  wh_butcher: 'wh_butcher_rg', wh_hooks: 'wh_hooks_rg', wh_gibbet: 'wh_gibbet_rg', wh_altar: 'wh_altar_rg' };
const whReduced = () => SETTINGS.gore === 'reduced';

/* creatures: made when the Bestiary 2.0 species exist (the daemon gets its stat line there), from ecoSpecies (src/ecology.js) */
function whSpecies() {
  if (MON.archdaemon || !MON.daemon || !MON.smuggler) return;
  /* the Crimson Tithe: humans, built on the brine smuggler's rules (a human fighter) with their own numbers. Damage is written already
     doubled like every MON entry (_x2). They never hide (no hideChance) and fight to the end. */
  const hum = o => { const d = Object.assign({}, MON.smuggler, { hideChance: 0, size: 1, h: 66, reach: 1.4, tele: .5, rec: 1.0, aggro: 9, leash: 20 }, o, { _x2: 1 }); return d; };
  MON.tithe_acolyte = hum({ n: 'Tithe acolyte', scout: '#6e1a1a', hp: 170, atk: 80, def: 72, dmg: [32, 46], speed: 4.0, armor: 24, diff: 80, resist: 40, purse: [20, 60],
    loot: { gold: [60, 120], bandage: [0, 3] }, rare: [['cleaver', .06]] });
  MON.tithe_flayer = hum({ n: 'Tithe flayer', scout: '#4a1a1a', hp: 150, atk: 88, def: 80, dmg: [28, 40], tele: .4, rec: .8, speed: 4.6, armor: 20, diff: 86, resist: 45, purse: [20, 60],
    bleed: [24, .4, 6], loot: { gold: [70, 140], bandage: [0, 2] }, rare: [['butcherknife', .08]] });
  MON.tithe_priest = hum({ n: 'Tithe-priest', scout: '#8a1414', hp: 210, atk: 70, def: 74, dmg: [20, 30], speed: 3.8, armor: 22, diff: 90, resist: 60, purse: [30, 80],
    ranged2: { dmg: [36, 50], range: 9, tele: 1.0, magic: 6 }, boltCol: '#ff3a30', loot: { gold: [110, 200], blood_moss: [1, 4], nightshade: [1, 4], black_pearl: [0, 3] },
    rare: [['robe', .1], ['spellbook', .05], ['gnarledstaff', .04]] });
  MON.tithe_high_priest = hum({ n: 'High Priest of the Tithe', scout: '#5a0a0a', hp: 520, atk: 92, def: 86, dmg: [40, 58], speed: 3.8, armor: 36, diff: 97, resist: 72, aggro: 11, purse: [60, 140],
    ranged2: { dmg: [42, 58], range: 10, tele: 1.0, magic: 7 }, boltCol: '#ff2a20', loot: { gold: [400, 700], blood_moss: [3, 8], black_pearl: [3, 8], nightshade: [3, 8] },
    rare: [['robe', .4], ['closed_helm', .15], ['spellbook', .2], ['ring', .25], ['boneharvester', .08]] });
  /* the bound daemon: a lesser daemon a priest (or the Archdaemon) calls; it carries nothing and is pulled back after 45 s */
  MON.bound_daemon = Object.assign({}, MON.daemon, { n: 'bound daemon', hp: 170, diff: 84, loot: {}, _x2: 1 }); delete MON.bound_daemon.rare; delete MON.bound_daemon.b2;
  /* the Archdaemon: the daemon at about twice its size, painted blood-dark. The strongest boss in Anniabreen: above the Lich of
     Sorrowstone (1150). A circle 7 caster at range, a sweep of its wings round it (aoe); at two thirds of its life it floods its hall with
     blood, at one third it calls two bound daemons. */
  MON.archdaemon = Object.assign({}, MON.daemon, {
    n: 'the Archdaemon', size: 2.7, h: Math.round((MON.daemon.h || 130) * 1.45), artScale: (MON.daemon.artScale || 1) * 1.5, hp: 1600, atk: 98, def: 92, dmg: [52, 72], reach: 2.4, tele: 1.1, rec: 1.5,
    speed: 3.0, aggro: 13, leash: 16, armor: 52, diff: 99, boss: 1, aoe: 3.2, aoeSnd: 'combat.warn', ranged2: { dmg: [46, 62], range: 10, tele: 1.0, magic: 7 }, boltCol: '#ff3020', resist: 78,
    fallLine: 'The altar fires gutter out. Whatever the Tithe was paying for, the debt is cancelled.',
    loot: { gold: [1400, 2200], blood_moss: [6, 12], black_pearl: [6, 12], sulfurous_ash: [6, 12], ore_valorite: [1, 3] },
    rare: [['dragon_helm', .25], ['plate_helm', .4], ['ring', .6], ['necklace', .5], ['bracelet', .5], ['spellbook', .4], ['ore_valorite', .4], ['boneharvester', .2]], _x2: 1 });
  delete MON.archdaemon.b2;
  MON_WPN.tithe_acolyte = 'cutlass'; MON_WPN.tithe_flayer = 'cutlass';
  Object.assign(HUMANOID, { tithe_acolyte: 1, tithe_flayer: 1, tithe_priest: 1, tithe_high_priest: 1 });
  const cult = o => Object.assign({}, ecoP('smuggler'), { f: 'tithe', hab: ['dungeon'], hours: 'always', temper: 'hostile', agg: 1, cour: 1, int: .7, nv: 1, hear: 10, terr: 12,
    social: 'camp', grp: [1, 2], call: 14, flee: 0, resp: 300, snd: null, sndNote: 'no human take yet: human war cries' }, o);
  ECO.tithe_acolyte = cult({ art: 'player 3D sheets, wardrobe tithe_acolyte (butcher\'s apron, cleaver)' });
  ECO.tithe_flayer = cult({ art: 'player 3D sheets, wardrobe tithe_flayer (leathers, flaying knife)' });
  ECO.tithe_priest = cult({ grp: [1, 1], resp: 420, art: 'player 3D sheets, wardrobe tithe_priest (blood-red robe, bone mask)' });
  ECO.tithe_high_priest = cult({ grp: [1, 1], resp: 900, art: 'player 3D sheets, wardrobe tithe_high_priest (dark robe, iron mask)' });
  const dm = ecoP('daemon');
  ECO.bound_daemon = Object.assign({}, dm, { grp: [1, 1], resp: 0, art: 'daemon sheet, painted soot-black (called by a Tithe-priest)' });
  ECO.archdaemon = Object.assign({}, dm, { grp: [1, 1], resp: 1200, terr: 8, hear: 10, agg: 1, hab: ['dungeon'], art: 'daemon sheet, painted blood-dark, scaled (boss)', boss: true });
  for (const id of WH_CULT) SPECIES_CLASS[id] = 'criminal';
  for (const id of ['bound_daemon', 'archdaemon']) { if (SPECIES_CLASS.daemon) SPECIES_CLASS[id] = SPECIES_CLASS.daemon; if (CRE.daemon) CRE[id] = CRE.daemon; }
  if (SF.SK && SF.SK.CREATURE_DIFF) Object.assign(SF.SK.CREATURE_DIFF, { tithe_acolyte: 80, tithe_flayer: 86, tithe_priest: 90, tithe_high_priest: 97, bound_daemon: 84, archdaemon: 99, daemon: MON.daemon.diff });
  /* the cult's place among the factions: hostile to every human not of the Tithe, allied with the daemons it serves and the gargoyle
     guard it took over, friendly with the giants and beasts it keeps; the daemons are hostile to every human */
  for (const h of SIM.HUMANS) { ECO_FACTIONS.set('tithe', h, 'hostile'); ECO_FACTIONS.set('daemons', h, 'hostile'); }
  for (const [f, rel] of [['daemons', 'allied'], ['constructs', 'allied'], ['giants', 'allied'], ['arachnids', 'friendly'], ['predators', 'friendly']]) ECO_FACTIONS.set('tithe', f, rel);
  for (const f of ['constructs', 'giants', 'arachnids', 'predators']) ECO_FACTIONS.set('daemons', f, 'friendly');
  whArt();
}
/* art: the Archdaemon and the bound daemon share the daemon's own sheet and colour mask through BALIAS and are painted, the way
   Bestiary 2.0 paints a variant; the sheet decodes only when one is on screen */
function whArt() {
  const a = 'daemon'; if (!(BESTIARY.src[a] && BMOB[a])) return;
  for (const [id, col] of [['archdaemon', '#5a0c0c'], ['bound_daemon', '#2a2224']]) { if (BALIAS[id]) continue;
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: BESTIARY.mask && BESTIARY.mask[a] ? [{ id: 'natural' }, { id, primary: col }] : undefined });
    MON[id].bsVari = BESTIARY.mask && BESTIARY.mask[a] ? 1 : 0; }
}

/* props: the Tithe kit tithe-v1. The pieces you use (cages, bowls) fall back to a plain procedural block if the kit is missing. */
const WHLMD = {
  cage(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 22, 8);
    g.fillStyle = '#3a3434'; g.fillRect(X - 22, Y - 6, 44, 6); g.fillStyle = '#2a2a2e'; for (let i = 0; i < 9; i++) g.fillRect(X - 21 + i * 5, Y - 66, 2, 60); g.fillRect(X - 22, Y - 68, 44, 3);
    if (!p.open) { g.fillStyle = '#8a7a62'; g.fillRect(X - 6, Y - 30, 12, 22); g.fillStyle = '#b89a86'; g.fillRect(X - 4, Y - 38, 8, 8); } },
  bowl(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 12, 4);
    g.fillStyle = '#5e5654'; g.fillRect(X - 4, Y - 30, 8, 30); g.fillStyle = '#2a2a2e'; g.fillRect(X - 13, Y - 36, 26, 7);
    if (!p.taken) { g.fillStyle = '#d8b048'; g.fillRect(X - 11, Y - 40, 22, 5); } },
  pool(g, p) { if (!p.on) return; const f = .7 + .3 * Math.sin(GT * 3 + p.x);
    if (ENV_SPR.wh_pool_big) return envDraw(g, whReduced() ? 'wh_pool_big_rg' : 'wh_pool_big', p.x, p.y);
    const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); g.fillStyle = whReduced() ? `rgba(30,42,48,${f})` : `rgba(122,14,16,${f})`; g.beginPath(); g.ellipse(X, Y, 34, 15, 0, 0, 7); g.fill(); } };
const WH_KIT = { cage: ['wh_cage_captive', 'wh_cage_open'], bowl: ['wh_tithe_bowl'] };
function whProp(id, x, y, o) { o = o || {};
  if (ENV_SPR[id]) { const p = place(id, x, y, { d: o.d !== undefined ? o.d : x + y, col: o.col !== false && !!ENV_COL[id] }); p.dun = 1; Object.assign(p, o.extra || {}); if (WH_GORE[id]) { p.whBase = id; WHS.gore.push(p); } return p; }
  const kind = o.lm; if (!kind || !WHLMD[kind]) return null;
  const p = place('__lm', x, y, { d: o.d !== undefined ? o.d : x + y }); p.draw = WHLMD[kind]; p.lm = kind; p.dun = 1; Object.assign(p, o.extra || {});
  if (kind !== 'pool') addCol(x - .5, y - .5, x + .5, y + .5); return p; }
/* reduced gore: every gory piece shows its twin (same frame, same collider); called after generation and when the option changes */
function whGoreApply() { const rg = whReduced(); for (const p of WHS.gore) { const id = rg ? WH_GORE[p.whBase] : p.whBase; if (ENV_SPR[id]) p.id = id; } }
function whCageArt(c) { c.p.open = c.freed; if (c.p.id !== '__lm' && ENV_SPR.wh_cage_open) c.p.id = c.freed ? 'wh_cage_open' : 'wh_cage_captive'; }
function whBowlArt(b) { b.p.taken = b.taken; }
/* more dressing for every hall, after the creatures and chests so nothing else moves */
const WH_EXTRA = {
  wh1: [['wh_head_spikes', 3], ['wh_banner', 3], ['wh_brazier', 2], ['wh_pillar', 2], ['wh_rack', 2], ['wh_candles', 2], ['wh_pool', 1], ['wh_pillar_broken', 1], ['wh_obelisk', 2], ['wh_idol', 2], ['wh_sigil', 2], ['wh_cauldron', 1], ['wh_brand_forge', 1]],
  wh2: [['wh_heads_chain', 5], ['wh_head_spikes', 2], ['wh_gibbet', 2], ['wh_chandelier', 2], ['wh_banner', 2], ['wh_pool', 2], ['wh_candles', 2], ['wh_pillar', 1], ['wh_brand_forge', 2], ['wh_idol', 2], ['wh_obelisk', 1], ['wh_sigil', 1]],
  wh3: [['wh_butcher', 3], ['wh_hooks', 3], ['wh_grate', 2], ['wh_pool', 2], ['wh_gibbet', 2], ['wh_rack', 1], ['wh_brazier', 2], ['wh_heads_chain', 1], ['wh_cauldron', 3], ['wh_brand_forge', 2], ['wh_sigil', 2], ['wh_obelisk', 1]],
  wh4: [['wh_chandelier', 3], ['wh_pillar', 3], ['wh_brazier', 2], ['wh_candles', 3], ['wh_banner', 2], ['wh_bell', 1], ['wh_pool', 2], ['wh_head_spikes', 2], ['wh_obelisk', 3], ['wh_sigil', 4], ['wh_idol', 2], ['wh_cauldron', 1]] };
const WH_ALTAR = [['wh_pillar', 5], ['wh_chandelier', 3], ['wh_candles', 4], ['wh_banner', 2], ['wh_head_spikes', 2], ['wh_brazier', 2], ['wh_obelisk', 4], ['wh_sigil', 3], ['wh_idol', 2]];

function genWyrmhold() {   // chest traps roll on the game's R: give them a stream of their own, so the shared stream (and every seeded test) is untouched
  const R0 = R; R = mulberry(8167); try { whGen(); } finally { R = R0; }
}
function whGen() {
  const r = mulberry(8161), pk = a => a[Math.floor(r() * a.length)], Ls = LEVELS.filter(L => L.dg === 'wyrmhold');
  Object.assign(WHS, { rooms: {}, veins: {}, stairs: {}, captives: [], bowls: [], channels: [], gore: [], bound: [], pools: [], altar: null, casters: [], castT: -1 });
  const overlaps = (R2, x, y, w, h, gap) => R2.some(o => x < o.x + o.w + gap && x + w + gap > o.x && y < o.y + o.h + gap && y + h + gap > o.y);
  // 1. stone, halls (the altar hall first, in the far corner of level 4), floors, two-wide passages between halls and a few loops
  for (const L of Ls) {
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const C = WH_LEVEL[L.zone], R2 = [], boss = L.zone === 'wh4'; let tries = 0;
    if (boss) { const bx = L.x0 + 58, by = L.y0 + 58, w = 26; R2.push({ x: bx, y: by, w, h: w, cx: bx + w / 2, cy: by + w / 2, boss: true }); }
    while (R2.length < C.rooms + (boss ? 1 : 0) && tries++ < 600) { const w = 8 + Math.floor(r() * 8), h = 7 + Math.floor(r() * 7), x = L.x0 + 4 + Math.floor(r() * (LV - w - 8)), y = L.y0 + 4 + Math.floor(r() * (LV - h - 8));
      if (overlaps(R2, x, y, w, h, 3)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    R2.sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0) || (a.cx + a.cy) - (b.cx + b.cy));   // the altar hall is always last
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    const dig = (a, b) => { for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); };
    for (let i = 0; i < R2.length - 1; i++) dig(R2[i], R2[i + 1]);
    for (let i = 0; i + 3 < R2.length - 1; i += 3) dig(R2[i], R2[i + 3]);
    WHS.rooms[L.zone] = R2;
  }
  for (const L of Ls) for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) !== T.WL) { near = true; break; } if (!near) VOID[y * W + x] = 1; }
  // 2. stairs: the Greyspine cave → Tithe Gate → Trophy Halls → Slaughter Pits → the Red Altar
  const Z = ['wh1', 'wh2', 'wh3', 'wh4'].map(z => WHS.rooms[z]), st = (o, t) => { tSet(o.cx, o.cy, t); return [o.cx, o.cy]; };
  const link = (ax, ay, bx, by) => STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 }, dg: 'wyrmhold' });
  const s = WHS.site = FRONT.sites.find(o => o.id === 'wyrmhold'); tSet(s.x, s.y, T.SD);
  const e1 = st(Z[0][0], T.SU), d1 = st(Z[0][Z[0].length - 1], T.SD), u2 = st(Z[1][0], T.SU), d2 = st(Z[1][Z[1].length - 1], T.SD),
    u3 = st(Z[2][0], T.SU), d3 = st(Z[2][Z[2].length - 1], T.SD), u4 = st(Z[3][0], T.SU);
  for (const [a, b] of [[[s.x, s.y], e1], [d1, u2], [d2, u3], [d3, u4]]) { link(a[0], a[1], b[0], b[1]); link(b[0], b[1], a[0], a[1]); }
  WHS.stairs = { mouth: [s.x, s.y], e1, d1, u2, d2, u3, d3, u4 };
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  // 3. rock faces on the hall walls (never in a passage mouth)
  const spots = (o) => { const out = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y, o.y + o.h - 1]) out.push([x, y]); for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (const x of [o.x, o.x + o.w - 1]) out.push([x, y]);
    return out.filter(([x, y]) => Math.abs(x - o.cx) > 2 && Math.abs(y - o.cy) > 2 && Math.abs(x - (o.cx + 1)) > 2 && Math.abs(y - (o.cy + 1)) > 2 && free(x, y)); };
  for (const L of Ls) { const R2 = WHS.rooms[L.zone], C = WH_LEVEL[L.zone], V = WHS.veins[L.zone] = [];
    const pool = R2.filter((o, i) => i > 0 && !o.boss); let guard = 0;
    while (V.length < C.veins && guard++ < 400) { const o = pk(pool), c = spots(o); if (!c.length) continue; const [x, y] = pk(c); if (V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 3)) continue; tSet(x, y, T.RK); V.push([x, y]); } }
  // 4. captives' cages, offering bowls and blood channels (one feature to a hall, away from the stairs), lamps, and the altar hall
  const at = (o, m) => { m = m || 1; for (let k = 0; k < 18; k++) { const x = o.x + 1 + m + Math.floor(r() * (o.w - 2 - 2 * m)), y = o.y + 1 + m + Math.floor(r() * (o.h - 2 - 2 * m)); if (free(x, y) && free(x + 1, y) && free(x - 1, y) && free(x, y + 1) && free(x, y - 1) && Math.abs(x - o.cx) > 1 && Math.abs(y - o.cy) > 1) return [x + .5, y + .5]; } return null; };
  const inHall = (o, q) => q.x >= o.x && q.x < o.x + o.w && q.y >= o.y && q.y < o.y + o.h;
  const used = o => WHS.captives.some(q => inHall(o, q)) || WHS.bowls.some(q => inHall(o, q));
  const cage = (zone, x, y) => { const p = whProp('wh_cage_captive', x, y, { lm: 'cage', extra: { zone } }); if (p) WHS.captives.push({ x, y, zone, p, freed: 0, back: 0 }); };
  const bowl = (zone, x, y) => { const p = whProp('wh_tithe_bowl', x, y, { lm: 'bowl', extra: { zone } }); if (p) WHS.bowls.push({ x, y, zone, p, taken: 0, back: 0 }); };
  for (const L of Ls) { const R2 = WHS.rooms[L.zone], C = WH_LEVEL[L.zone];
    R2.forEach(o => { if (!o.boss && free(o.x + 1, o.y + 1)) tSet(o.x + 1, o.y + 1, T.LP); });
    const pool = R2.filter((o, i) => i > 0 && !o.boss), order = pool.map((o, i) => [o, (i * 5 + 2) % 7 + r() * .5]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
    for (const o of order) { if (WHS.captives.filter(c => c.zone === L.zone).length >= C.captives) break; if (used(o)) continue; const q = at(o, 2) || at(o, 1); if (q) cage(L.zone, q[0], q[1]); }
    for (const o of order.slice().reverse()) { if (WHS.bowls.filter(c => c.zone === L.zone).length >= C.bowls) break; if (used(o)) continue; const q = at(o, 1); if (q) bowl(L.zone, q[0], q[1]); }
    // blood channels: runs of gutter across the middle of the larger halls (each piece is 2 m along x)
    let made = 0; for (const o of pool) { if (made >= C.channels) break; if (o.w < 11) continue; const y = o.cy + 2;
      for (const x0 of [o.x + 2, o.x + o.w - 4]) { if (made >= C.channels) break; if (!free(x0, y) || !free(x0 + 1, y)) continue; const p = whProp('wh_channel', x0 + 1, y + .5, { col: false, d: x0 + y - 2 });
        if (p) { WHS.channels.push({ x0, x1: x0 + 2, y0: y + .15, y1: y + .85, zone: L.zone }); made++; } } }
    const b = R2.find(o => o.boss); if (!b) continue;
    const cx = b.cx, cy = b.cy; WHS.altar = whProp('wh_altar', cx + .5, b.y + b.h - 4.5, {});   // at the far end: the passage comes in at the top, down the hall's middle
    for (const [x, y] of [[b.x + 1.5, b.y + 1.5], [b.x + b.w - 1.5, b.y + 1.5], [b.x + 1.5, b.y + b.h - 1.5], [b.x + b.w - 1.5, b.y + b.h - 1.5]]) {
      if (!free(Math.floor(x), Math.floor(y))) continue; whProp('wh_brazier', x, y, {}); LIGHTS.push({ x: Math.floor(x), y: Math.floor(y), r: 5 }); }
    for (const [dx, dy] of [[-4, 7], [4, 7], [-6, -3], [6, -3]]) whProp('wh_banner', cx + dx + .5, cy + dy + .5, {});
    for (const [dx, dy] of [[-3, -7], [3, -7], [-7, 4], [7, 4]]) whProp('wh_candles', cx + dx + .5, cy + dy + .5, { col: false });
    for (const [dx, dy] of [[-10, 9], [10, 9]]) whProp('wh_heads_chain', cx + dx + .5, cy + dy + .5, {});
    // the flood: pools that well up at two thirds of the Archdaemon's life (hidden until then)
    for (const [dx, dy] of [[-6, 2], [6, 2], [0, -5], [-4, 9], [4, 9], [0, 4]]) { const p = whProp('wh_pool_big', cx + dx + .5, cy + dy + .5, { lm: 'pool', d: cx + dx + cy + dy - 3 });
      if (p && p.id !== '__lm') { p.draw = WHLMD.pool; } if (p) WHS.pools.push({ x: cx + dx + .5, y: cy + dy + .5, p, until: 0 }); }
    LIGHTS.push({ x: cx, y: b.y + b.h - 5, r: 6 }); }
  // 5. creatures and chests (the Bell's spawner and chest rules); never in the entrance hall or on a stair. Every chest is trapped.
  const mk = (o, [type, max, pack], extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.max(1, Math.min(o.w, o.h) / 2 - 1), max, pack: pack || 1, n: 0, next: 0, dg: 'wyrmhold' }, extra || {}));
  const chest = (x, y, tier, L) => { const k = CHESTS.size; placeChest(x, y, tier); if (CHESTS.size === k) return; const c = [...CHESTS.values()].pop(); c.trapMin = 55 + 15 * L.grade; c.trap = Math.max(c.trap || 0, c.trapMin); c.trapSeen = false; };
  for (const L of Ls) { const R2 = WHS.rooms[L.zone], C = WH_LEVEL[L.zone];
    R2.forEach((o, i) => { if (i === 0) return;
      if (o.boss) { mk(o, ['archdaemon', 1, 1], { r: 1, delay: 600, boss: true, y: o.y + o.h - 7.5 }); chest(o.x + 2, o.y + 2, 2, L); chest(o.x + o.w - 3, o.y + 2, 2, L); chest(o.x + 2, o.y + o.h - 3, 2, L); chest(o.x + o.w - 3, o.y + o.h - 3, 2, L); return; }
      mk(o, C.mix[(i - 1) % C.mix.length]); if (r() < .6) chest(o.x + 2, o.y + o.h - 2, C.chest[i % 2], L); }); }
  for (const L of Ls) dunDress(WHS.rooms[L.zone], L.zone, 8181 + L.id, WH_EXTRA[L.zone], L.zone === 'wh1' ? 5 : 7, WH_ALTAR, (x, y) => WHS.channels.some(c => x + .5 > c.x0 - 1 && x + .5 < c.x1 + 1 && Math.abs(y + .5 - (c.y0 + c.y1) / 2) < 1.1));
  // the gory pieces dunDress laid down join the reduced-gore swap list
  for (const a of PIECES.values()) for (const p of a) if (p && p.id && WH_GORE[p.id] && !p.whBase) { const L = levelOf(Math.floor(p.x), Math.floor(p.y)); if (L && L.dg === 'wyrmhold') { p.whBase = p.id; WHS.gore.push(p); } }
  whGoreApply();
}

/* the captives and the offering bowls (before the chest rules) */
function whInteract() {
  if (!P || P.ghost) return false;
  const c = WHS.captives.find(q => Math.hypot(q.x - P.x, q.y - P.y) <= 1.9);
  if (c) { if (c.freed) { log('The cage stands open and empty.', '#c8c0b0'); return true; } return whFree(c); }
  const b = WHS.bowls.find(q => Math.hypot(q.x - P.x, q.y - P.y) <= 1.7); if (!b) return false;
  if (b.taken) { log('The offering bowl is empty. The Tithe will fill it again.', '#c8c0b0'); return true; }
  return whTake(b);
}
function whFree(c) {
  const C = WH_LEVEL[c.zone], n = rnd(C.gold[0], C.gold[1]); c.freed = 1; whCageArt(c); c.back = GT + 1500; give('gold', n); snd('door.iron.open');
  const g = WH_THANKS[Math.floor(R() * WH_THANKS.length)], q = rnd(g[1], g[2]); if (SF.ITEMS[g[0]]) give(g[0], q);
  floater(c.x, c.y, '+' + n + ' gold', '#ffe08a');
  log(`You wrench the cage open. "Bless you, bless you. Take this, I hid it from them." (${n} gold and ${q} ${SF.ITEMS[g[0]] ? SF.ITEMS[g[0]].n.toLowerCase() : g[0]}) The captive runs for the stairs.`, '#e8e0c8');
  // the Tithe hears the cage door
  const [type, k] = C.alarm, made = [];
  for (let i = 0; i < k; i++) { const m = whSpawn(type, c.x + (i ? -2.2 : 2.2), c.y + 2.4, c); if (m) { made.push(m); if (!i) say(m, '*An offering escapes!*'); } }
  if (made.length) { log('Somewhere a bell clangs. The Tithe is coming.', '#ff8a6a'); snd('combat.warn'); }
  c.alarm = made; return true;
}
function whTake(b) {
  const n = rnd(120, 260) + 40 * (+b.zone.slice(2) - 1); b.taken = 1; whBowlArt(b); b.back = GT + 1200; give('gold', n); snd('loot.coin');
  floater(b.x, b.y, '+' + n + ' gold', '#ffe08a'); log(`You tip the offering bowl into your pack: ${n} gold. The air goes hot and red.`, '#e8e0c8');
  const m = whSpawn('bound_daemon', b.x + 1.5, b.y + 1.5, b);
  if (m) { m.whFade = GT + 45; WHS.bound.push(m); say(m, '*WHO STEALS THE TITHE*'); log('A bound daemon tears out of the air to collect the debt!', '#ff6a4a'); snd('combat.warn'); }
  b.daemon = m; return true;
}
function whSpawn(type, x, y, from) {
  const d = MON[type]; if (!d) return null; const ok = !BLK[tAt(Math.floor(x), Math.floor(y))] && canStand({ kind: 'mon' }, x, y);
  return addEnt({ kind: 'mon', type, name: d.n, x: ok ? x : from.x, y: ok ? y : from.y + 1, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: from.x, y: from.y }, sect: 0, ward: 0 });
}
{ const base = interactExtra; interactExtra = function () { return whInteract() || base.apply(this, arguments); }; }
/* each frame (after the world tick), only while the player is in Wyrmhold: Tithe-priests call bound daemons; the bound are pulled back
   after 45 s; blood channels slow the wader; the Archdaemon floods its hall at two thirds and calls two daemons at one third; the flood
   burns; freed captives are replaced and bowls refilled out of sight */
function whTick() {
  if (!P) return; const L = levelOf(Math.floor(P.x), Math.floor(P.y)), inW = !!(L && L.dg === 'wyrmhold');
  if (WHS.bound.length) { for (const e of WHS.bound) if (!e.gone && !e.dead && GT > e.whFade) { floater(e.x, e.y, 'banished', '#ff8a6a'); rmEnt(e); } WHS.bound = WHS.bound.filter(e => !e.gone && !e.dead); }
  // freed captives are replaced and bowls refilled once you are out of sight (also after you leave Wyrmhold)
  for (const c of WHS.captives) { if (!c.freed || GT < c.back || Math.hypot(c.x - P.x, c.y - P.y) < 10) continue; c.freed = 0; whCageArt(c); c.back = 0; c.alarm = null; }
  for (const b of WHS.bowls) { if (!b.taken || GT < b.back || Math.hypot(b.x - P.x, b.y - P.y) < 10) continue; b.taken = 0; whBowlArt(b); b.back = 0; b.daemon = null; }
  if (!inW) return;
  // the priests: once every 2 s list the casters near; one in a fight calls a bound daemon, then waits 40 s
  if (GT - WHS.castT > 2) { WHS.castT = GT; WHS.casters = ents.filter(e => (e.type === 'tithe_priest' || e.type === 'tithe_high_priest') && !e.gone && !e.dead && Math.abs(e.x - P.x) < 20 && Math.abs(e.y - P.y) < 20); }
  for (const e of WHS.casters) { if (e.gone || e.dead || e.target !== P || e.state === 'idle' || e.state === 'return' || GT < (e.whSum || 0) || dist(e, P) > 10 || P.ghost) continue;
    e.whSum = GT + 40; const m = whSpawn('bound_daemon', e.x + 1.2, e.y + 1.2, e); if (m) { m.whFade = GT + 45; WHS.bound.push(m); say(e, '*By the Tithe, rise!*'); log(`${e.name} slashes a palm and calls a bound daemon!`, '#ff6a4a'); snd('combat.warn'); } }
  // blood channels: wading through slows you (the trap slow)
  for (const c of WHS.channels) if (c.zone === L.zone && P.x >= c.x0 && P.x < c.x1 && P.y >= c.y0 && P.y < c.y1) { if (!(P.slowUntil > GT + .1)) P.slowUntil = GT + .3; break; }
  if (L.zone === 'wh4') {
    for (const e of ents) { if (e.type !== 'archdaemon' || e.gone || e.dead) continue;
      const stage = e.hp <= e.max / 3 ? 2 : e.hp <= e.max * 2 / 3 ? 1 : 0; if (stage <= (e.whStage || 0)) continue;
      for (let s = (e.whStage || 0) + 1; s <= stage; s++) {
        if (s === 1) { say(e, '*DROWN IN WHAT YOU OWE*'); log(whReduced() ? 'The Archdaemon roars, and black water wells up through the floor of the hall!' : 'The Archdaemon roars, and the blood channels overflow: the hall floods red!', '#ff6a4a'); snd('combat.warn');
          for (const q of WHS.pools) { q.until = GT + 40; q.p.on = 1; } }
        if (s === 2) { say(e, '*COME, MY BOUND*'); log('The Archdaemon tears two bound daemons out of the altar fire!', '#ff6a4a'); snd('combat.warn');
          const a = WHS.altar || e; for (const dx of [-2, 2]) { const m = whSpawn('bound_daemon', a.x + dx, a.y + 1.6, e); if (m) { m.whFade = GT + 45; WHS.bound.push(m); } } } }
      e.whStage = stage; }
    let hurt = false; for (const q of WHS.pools) { if (!q.until) continue; if (GT > q.until) { q.until = 0; q.p.on = 0; continue; } if (!hurt && !P.ghost && Math.hypot(q.x - P.x, (q.y - P.y) * 1.25) < 1.1) hurt = true; }
    if (hurt && GT >= (WHS.burnT || 0)) { WHS.burnT = GT + 1; damagePlayer(12, null, 'magic'); if (!P.ghost && GT >= (WHS.burnSay || 0)) { WHS.burnSay = GT + 6; log(whReduced() ? 'The black water burns like ice. Get out of it!' : 'The blood burns like acid. Get out of it!', '#ff6a4a'); } }
  }
}
{ const base = worldTick; worldTick = function () { const out = base.apply(this, arguments); whTick(); return out; }; }
Object.assign(window.__SF, { WHS, WH_LEVEL, WH_GORE, genWyrmhold, whInteract, whFree, whTake, whTick, whSpecies, whGoreApply, whPieces: PIECES, ECO_FACTIONS, SETTINGS, optionsPanel });
