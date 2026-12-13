/* ================= LIAR'S KEEP (vNEXT): the tier-2 dungeon, a ruined tower of illusions ================= /
   The second of the five sealed frontier mouths to open (plan: docs/design/DUNGEONS.md, tier 2 between the Sunken Bell and Hollowdeep).
   Deceit in spirit: nothing is what it seems. Three levels, each harder than the one above:
     1 · the gatehall        skeletons, zombies and ratmen among cracked mirrors and masks.
     2 · the mirror stair    mummies, ghouls, skeletal mages; some chests are mimics, and a false wall hides a vault.
     3 · the throne of lies  the wraith court and skeletal knights; the False King on his throne, who splits into reflections.
   Like Hollowdeep, the levels are sealed 90×90 pockets of the one world map (in the empty south-west sea, beside Hollowdeep's) and
   stairs move you there at once. Only existing creatures: the False King is the mummy, scaled up, wrapped in gold and given the boss
   flag; his reflections are pale mummies that fade; the mimic is a procedural chest (no Ludo, no new sheet).
   The layout comes from its own seeded stream (mulberry(5113)) and is generated after Hollowdeep, so nothing outside the three pockets
   and the mouth's stair tile moves. Mining: every rock face rolls from its level's table (SF.DUNGEON_ORE lk1-lk3, better ore deeper,
   between the surface tiers and Hollowdeep's). Props are procedural placeholders until a Blender kit exists. */
const LK = { site: null, rooms: {}, veins: {}, stairs: {}, vaults: {}, falseWalls: {}, levers: [], mimics: [], open: {}, fading: [] };
LEVELS.push(
  { id: 7, x0: 310, y0: 1420, dg: 'liarskeep', zone: 'lk1', name: "Liar's Keep 1", grade: 1 },
  { id: 8, x0: 410, y0: 1420, dg: 'liarskeep', zone: 'lk2', name: "Liar's Keep 2", grade: 2 },
  { id: 9, x0: 510, y0: 1420, dg: 'liarskeep', zone: 'lk3', name: "Liar's Keep 3", grade: 2 });
const LK_ZONES = { lk1: "Liar's Keep · the gatehall", lk2: "Liar's Keep · the mirror stair", lk3: "Liar's Keep · the throne of lies" };
Object.assign(ZONE_NAME, LK_ZONES); for (const z in LK_ZONES) ZONE_MUSIC[z] = '04-the-empty-watch';
ANN_ZONE_NAME.site_liarskeep = ZONE_NAME.site_liarskeep = "Liar's Keep · wilderness";   // the mouth is open now, no longer "sealed"
FRONT_SITES.find(s => s.id === 'liarskeep').open = 1;
/* per level: rooms, creature mix (type, max, pack) in turn, rock faces, chest tiers, mimic chests, a vault behind a false wall.
   Mean creature difficulty rises with depth (about 54 / 59 / 64; the Bell's levels run 55 to 73, Hollowdeep's 64 to 80). */
const LK_LEVEL = {
  lk1: { rooms: 9, veins: 4, chest: [0, 1], mimics: 0, vault: false, mix: [['skeleton', 2, 2], ['ratman', 2, 1], ['zombie', 2, 2], ['skeleton', 2, 1], ['zombie', 1, 1]] },
  lk2: { rooms: 10, veins: 5, chest: [1, 1], mimics: 2, vault: true, mix: [['mummy', 1, 1], ['ghoul', 2, 1], ['skeletal_mage', 1, 1], ['mummy', 1, 1], ['ratman', 2, 2]] },
  lk3: { rooms: 7, veins: 6, chest: [1, 2], mimics: 2, vault: true, mix: [['wraith', 2, 1], ['skeletal_knight', 1, 1], ['mummy', 1, 1], ['wraith', 2, 2], ['skeletal_knight', 1, 1]] } };

/* creatures: made when the Bestiary 2.0 species exist (the mummy is derived there), from ecoSpecies (src/ecology.js) */
function lkSpecies() {
  if (MON.false_king || !MON.mummy) return;
  /* the False King: the mummy, 1.6× and wrapped in gold. Boss numbers sit between the Bellkeeper (450) and the Hollow Mother (700);
     damage is written already doubled like every MON entry (_x2). His "decree" is a ground slam, his lie a thrown curse. */
  MON.false_king = Object.assign({}, MON.mummy, {
    n: 'the False King', size: 1.7, h: 140, artScale: 1.45, hp: 560, atk: 84, def: 76, dmg: [42, 58], reach: 2.0, tele: 1.0, rec: 1.6, speed: 2.7, aggro: 12, leash: 16,
    armor: 40, diff: 92, boss: 1, aoe: 2.4, aoeSnd: 'combat.warn', ranged2: { dmg: [24, 34], range: 8, tele: 1.0, magic: 5 }, boltCol: '#d8b0ff',
    fallLine: 'The crown rolls free. It was never gold.',
    loot: { gold: [250, 450], bandage: [3, 8], cloth: [4, 10] },
    rare: [['ring', .5], ['necklace', .4], ['bracelet', .35], ['robe', .3], ['cloak', .3], ['kryss', .25]], _x2: 1 });
  delete MON.false_king.b2;
  /* his reflections: pale mummies that come when he is down to half, hit softly, leave nothing and fade after 40 s */
  MON.kings_reflection = Object.assign({}, MON.mummy, { n: 'reflection of the King', size: 1.1, artScale: 1, hp: 60, atk: 60, def: 50, dmg: [14, 22], speed: 3.2, diff: 55, armor: 10, loot: {}, _x2: 1 });
  delete MON.kings_reflection.rare; delete MON.kings_reflection.b2;
  /* the mimic: a chest that bites. Procedural art (lkMimicArt): shut, it is a chest; moving or striking, its lid gapes. */
  MON.mimic = { n: 'mimic', col: '#7a5230', size: 1, h: 40, art: 'mimic', hp: 110, atk: 66, def: 62, dmg: [22, 32], reach: 1.4, tele: .55, rec: 1.3, speed: 3.0, aggro: 8, leash: 14,
    armor: 24, diff: 66, loot: { gold: [60, 160], lockpick: [0, 2] }, rare: [['ring', .2], ['necklace', .12], ['bracelet', .12]], _x2: 1 };
  const mum = ecoP('mummy');
  ECO.false_king = Object.assign({}, mum, { grp: [1, 1], resp: 900, terr: 8, hear: 10, agg: 1, art: 'mummy sheet, gold wrappings, scaled (boss)', boss: true });
  ECO.kings_reflection = Object.assign({}, mum, { grp: [1, 1], resp: 0, agg: 1, art: 'mummy sheet, pale (the False King\'s reflection)' });
  ECO.mimic = Object.assign({}, ecoP('skeleton'), { hab: ['dungeon'], hours: 'always', temper: 'hostile', agg: 1, cour: 1, social: 'solo', grp: [1, 1], terr: 6, resp: 0, art: 'procedural (a chest)', snd: null, sortie: undefined });
  for (const id of ['false_king', 'kings_reflection', 'mimic']) if (SPECIES_CLASS.mummy) SPECIES_CLASS[id] = SPECIES_CLASS.mummy;
  if (CRE.mummy) CRE.false_king = CRE.kings_reflection = CRE.mummy;
  if (SF.SK && SF.SK.CREATURE_DIFF) Object.assign(SF.SK.CREATURE_DIFF, { false_king: 92, kings_reflection: 55, mimic: 66 });
  lkArt();
}
/* art: the mummy's own sheet and colour mask, shared through BALIAS and painted gold (the King) or pale (his reflections), the way
   Bestiary 2.0 paints a variant; the base sheet decodes only when one is on screen */
function lkArt() {
  const a = 'mummy'; if (!(BESTIARY.src[a] && BMOB[a])) return;
  for (const [id, col] of [['false_king', '#c9a23c'], ['kings_reflection', '#b4c2dc']]) { if (BALIAS[id]) continue;
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: BESTIARY.mask && BESTIARY.mask[a] ? [{ id: 'natural' }, { id, primary: col }] : undefined });
    MON[id].bsVari = BESTIARY.mask && BESTIARY.mask[a] ? 1 : 0; }
}
/* the mimic's look, drawn by beastSprite (src/game.js) in place of a sheet */
function lkMimicArt(g, fr, atk) {
  const open = atk || fr > 0, gape = atk ? 10 : open ? 3 + (fr % 2) * 3 : 0, wood = '#7a5230', dark = '#4e3218', band = '#3a3430', gold = '#c8a040';
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, -1, 15, 5, 0, 0, 7); g.fill();
  g.fillStyle = wood; g.fillRect(-13, -16, 26, 15); g.fillStyle = dark; g.fillRect(-13, -3, 26, 2); g.fillStyle = band; g.fillRect(-10, -16, 3, 15); g.fillRect(7, -16, 3, 15);
  if (open) { g.fillStyle = '#2a0a0a'; g.fillRect(-12, -17 - gape, 24, gape + 2); g.fillStyle = '#b8404a'; g.fillRect(-6, -17 - Math.floor(gape / 2), 12, 3);
    g.fillStyle = '#efe6cc'; for (let i = -11; i <= 9; i += 4) { g.fillRect(i, -17, 2, 3); g.fillRect(i + 1, -17 - gape, 2, 3); } }
  g.save(); g.translate(0, -16 - gape); g.fillStyle = shade(wood, 12); g.fillRect(-13, -8, 26, 8); g.fillStyle = band; g.fillRect(-10, -8, 3, 8); g.fillRect(7, -8, 3, 8);
  g.fillStyle = gold; g.fillRect(-2, -2, 4, 4); if (open) { g.fillStyle = '#ffe070'; g.fillRect(-6, -6, 2, 2); g.fillRect(4, -6, 2, 2); } g.restore();
}
{ const base = beastArt; beastArt = function (g, type, fr, atk, col) { if (type === 'mimic') return lkMimicArt(g, fr, atk); return base.apply(this, arguments); }; }

/* procedural props in the kit's palette and pixel scale: cracked mirrors, masks, theatre curtains, torn banners, candelabra, the throne,
   the reveal levers. Each is a drawn landmark (place('__lm')) that only shows underground on its own level (p.dun). */
const LKLMD = {
  mirror(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 12, 5);
    g.fillStyle = '#5a4428'; g.fillRect(X - 11, Y - 50, 22, 50); g.fillStyle = '#8a6a34'; g.fillRect(X - 11, Y - 52, 22, 3); g.fillRect(X - 3, Y - 56, 6, 5);
    g.fillStyle = '#9aa6b4'; g.fillRect(X - 8, Y - 46, 16, 40); g.fillStyle = '#c8d2dc'; g.fillRect(X - 7, Y - 45, 5, 38);
    g.fillStyle = `rgba(255,255,255,${(.25 + .25 * Math.sin(GT * 1.3 + p.x)).toFixed(2)})`; g.fillRect(X + 1, Y - 44, 2, 30);
    g.strokeStyle = '#3a3a44'; g.lineWidth = 1; g.beginPath(); g.moveTo(X - 6, Y - 40); g.lineTo(X + 1, Y - 30); g.lineTo(X - 3, Y - 22); g.moveTo(X + 1, Y - 30); g.lineTo(X + 7, Y - 34); g.moveTo(X + 1, Y - 30); g.lineTo(X + 4, Y - 14); g.stroke(); },
  masks(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 14, 5);
    g.fillStyle = '#4a3a28'; g.fillRect(X - 14, Y - 40, 28, 3); g.fillRect(X - 13, Y - 40, 3, 40); g.fillRect(X + 10, Y - 40, 3, 40);
    for (const [ox, c, smile] of [[-6, '#e8e0cc', 1], [6, '#2a2228', 0]]) { g.fillStyle = c; g.beginPath(); g.ellipse(X + ox, Y - 28, 5, 7, 0, 0, 7); g.fill();
      g.fillStyle = c === '#e8e0cc' ? '#1a1418' : '#c8b890'; g.fillRect(X + ox - 3, Y - 31, 2, 2); g.fillRect(X + ox + 1, Y - 31, 2, 2);
      g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.beginPath(); if (smile) g.arc(X + ox, Y - 26, 3, .2, Math.PI - .2); else g.arc(X + ox, Y - 22, 3, Math.PI + .2, -.2); g.stroke(); } },
  curtain(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), sw = Math.sin(GT * .9 + p.x) * 1.5; annShadow(g, X, Y + 1, 18, 6);
    g.fillStyle = '#3a2a1a'; g.fillRect(X - 18, Y - 58, 36, 4); g.fillRect(X - 18, Y - 58, 2, 58); g.fillRect(X + 16, Y - 58, 2, 58);
    for (const s of [-1, 1]) { g.fillStyle = '#7a1a22'; g.beginPath(); g.moveTo(X + s * 16, Y - 54); g.lineTo(X + s * 2, Y - 54); g.quadraticCurveTo(X + s * (6 + sw), Y - 28, X + s * 10, Y); g.lineTo(X + s * 16, Y); g.fill();
      g.fillStyle = '#a02a30'; for (let k = 0; k < 3; k++) g.fillRect(X + s * (5 + k * 4) - 1, Y - 52, 1, 50); }
    g.fillStyle = '#c8a040'; g.fillRect(X - 17, Y - 55, 34, 1); },
  banner(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), sw = Math.round(Math.sin(GT * 1.1 + p.y) * 1.5); annShadow(g, X, Y + 1, 6, 3);
    g.fillStyle = '#3a2e22'; g.fillRect(X - 1, Y - 60, 3, 60); g.fillRect(X - 9, Y - 58, 18, 2);
    g.fillStyle = '#4a2a5a'; g.beginPath(); g.moveTo(X - 8, Y - 56); g.lineTo(X + 8, Y - 56); g.lineTo(X + 8 + sw, Y - 34); g.lineTo(X + 4 + sw, Y - 38); g.lineTo(X + 1 + sw, Y - 30); g.lineTo(X - 3 + sw, Y - 37); g.lineTo(X - 8 + sw, Y - 32); g.fill();
    g.fillStyle = '#c8a040'; g.beginPath(); g.ellipse(X, Y - 48, 3, 4, 0, 0, 7); g.fill(); g.fillStyle = '#4a2a5a'; g.fillRect(X - 1, Y - 49, 2, 2); },
  candles(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 8, 3);
    g.fillStyle = '#4a4440'; g.fillRect(X - 1, Y - 30, 3, 30); g.fillRect(X - 7, Y - 2, 15, 2); g.fillRect(X - 9, Y - 30, 19, 2);
    for (const ox of [-8, 0, 8]) { g.fillStyle = '#e8e0c8'; g.fillRect(X + ox - 1, Y - 36, 3, 6); const f = .6 + .4 * Math.sin(GT * 9 + ox + p.x);
      g.fillStyle = `rgba(255,${180 + Math.round(f * 60)},90,.95)`; g.fillRect(X + ox, Y - 39 - Math.round(f), 1, 3); } },
  throne(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 2, 26, 9);
    annPoly(g, '#5a5450', [[X - 22, Y - 6], [X, Y + 6], [X + 22, Y - 6], [X, Y - 18]]); annPoly(g, '#3a3634', [[X - 16, Y - 14], [X - 16, Y - 64], [X, Y - 74], [X + 16, Y - 64], [X + 16, Y - 14], [X, Y - 8]]);
    annPoly(g, '#6a2440', [[X - 11, Y - 18], [X - 11, Y - 58], [X, Y - 64], [X + 11, Y - 58], [X + 11, Y - 18], [X, Y - 13]]);
    g.fillStyle = '#c8a040'; for (const ox of [-14, 12]) g.fillRect(X + ox, Y - 70, 3, 8); g.fillRect(X - 2, Y - 78, 4, 6); g.fillRect(X - 16, Y - 22, 32, 2); },
  carpet(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), L = p.len || 6;
    g.fillStyle = '#5a1a2a'; g.beginPath(); g.moveTo(X - 16, Y); g.lineTo(X + 16, Y); g.lineTo(X + 16 - L * 32, Y - L * 16); g.lineTo(X - 16 - L * 32, Y - L * 16); g.fill();
    g.strokeStyle = '#a08030'; g.lineWidth = 1; g.stroke(); },
  lever(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), on = !!LK.open[p.zone]; annShadow(g, X, Y + 1, 9, 4);
    g.fillStyle = '#5a5654'; g.fillRect(X - 7, Y - 12, 14, 12); g.fillStyle = '#3a3634'; g.fillRect(X - 7, Y - 13, 14, 2);
    g.strokeStyle = '#6a5038'; g.lineWidth = 3; g.beginPath(); g.moveTo(X, Y - 10); g.lineTo(X + (on ? 9 : -9), Y - 26); g.stroke(); g.fillStyle = on ? '#c8a040' : '#8a2a2a'; g.beginPath(); g.arc(X + (on ? 9 : -9), Y - 27, 3, 0, 7); g.fill(); } };
/* Blender kit keep-v1 (src/envkit-art-keep.js) where it has the piece; the procedural placeholder above otherwise */
const LK_KIT = { mirror: 'kp_mirror', masks: 'kp_masks', curtain: 'kp_curtain', banner: 'kp_banner', candles: 'kp_candelabra', throne: 'kp_throne', lever: 'kp_lever_off' };
function lkProp(kind, x, y, o) { o = o || {}; const k = LK_KIT[kind];
  if (k && ENV_SPR[k]) { const p = place(k, x, y, { d: o.d !== undefined ? o.d : x + y, col: !!o.col && !!ENV_COL[k] }); p.dun = 1; p.lm = kind; Object.assign(p, o.extra || {}); return p; }
  const p = place('__lm', x, y, { d: o.d !== undefined ? o.d : x + y }); p.draw = LKLMD[kind] || FLMD[kind] || LMD[kind]; p.lm = kind; p.dun = 1; Object.assign(p, o.extra || {});
  if (o.col) addCol(x - o.col, y - o.col, x + o.col, y + o.col); return p; }
/* the lever's sprite follows the false wall (a procedural lever reads LK.open itself) */
function lkLeverArt(p, open) { if (p && ENV_SPR.kp_lever_on) p.id = open ? 'kp_lever_on' : 'kp_lever_off'; }
/* more dressing for every hall, after the creatures and chests so nothing else moves: broken columns, statues, armour stands, bookcases, banquet tables, shards */
const LK_EXTRA = { lk1: [['kp_pillar', 3], ['kp_armour', 2], ['kp_statue', 2], ['kp_rubble', 3], ['kp_shards', 2], ['kp_candelabra', 2], ['kp_bookcase', 1], ['kp_banner', 2], ['kp_rug', 3], ['kp_screen', 1], ['kp_mask_pile', 2], ['kp_gilt_mirror', 2]],
  lk2: [['kp_bookcase', 3], ['kp_pillar', 2], ['kp_pillar_broken', 2], ['kp_statue', 2], ['kp_armour', 2], ['kp_shards', 3], ['kp_banquet', 2], ['kp_candelabra', 2], ['kp_masks', 1], ['kp_curtain', 1], ['kp_chess', 2], ['kp_screen', 2], ['kp_chandelier_fallen', 2], ['kp_rug', 2], ['kp_mask_pile', 2], ['kp_gilt_mirror', 3]],
  lk3: [['kp_pillar', 3], ['kp_statue', 3], ['kp_armour', 3], ['kp_banquet', 2], ['kp_candelabra', 3], ['kp_shards', 2], ['kp_masks', 2], ['kp_banner', 2], ['kp_rubble', 1], ['kp_chandelier_fallen', 2], ['kp_chess', 2], ['kp_rug', 3], ['kp_mask_pile', 2], ['kp_screen', 1], ['kp_gilt_mirror', 3]] };
const LK_COURT = [['kp_pillar', 5], ['kp_statue', 3], ['kp_armour', 4], ['kp_candelabra', 3], ['kp_banner', 2], ['kp_rug', 3], ['kp_chandelier_fallen', 2], ['kp_chess', 1], ['kp_gilt_mirror', 3]];

function genLiarsKeep() {   // chest traps roll on the game's R: give them a stream of their own, so the shared stream (and every seeded test) is untouched
  const R0 = R; R = mulberry(5119); try { lkGen(); } finally { R = R0; }
}
function lkGen() {
  const r = mulberry(5113), pk = a => a[Math.floor(r() * a.length)], Ls = LEVELS.filter(L => L.dg === 'liarskeep');
  Object.assign(LK, { rooms: {}, veins: {}, stairs: {}, vaults: {}, falseWalls: {}, levers: [], mimics: [], open: {}, fading: [] });
  const overlaps = (R2, x, y, w, h, gap) => R2.some(o => x < o.x + o.w + gap && x + w + gap > o.x && y < o.y + o.h + gap && y + h + gap > o.y);
  // 1. stone, halls (the throne hall first, in the far corner of level 3), floors, two-wide passages between halls and a few loops
  for (const L of Ls) {
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const C = LK_LEVEL[L.zone], R2 = []; let tries = 0;
    if (L.zone === 'lk3') { const bx = L.x0 + 62, by = L.y0 + 60; R2.push({ x: bx, y: by, w: 22, h: 24, cx: bx + 11, cy: by + 12, boss: true }); }
    while (R2.length < C.rooms + (L.zone === 'lk3' ? 1 : 0) && tries++ < 600) { const w = 8 + Math.floor(r() * 7), h = 7 + Math.floor(r() * 7), x = L.x0 + 4 + Math.floor(r() * (LV - w - 8)), y = L.y0 + 4 + Math.floor(r() * (LV - h - 8));
      if (overlaps(R2, x, y, w, h, 3)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    R2.sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0) || (a.cx + a.cy) - (b.cx + b.cy));   // the throne hall is always last
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    const dig = (a, b) => { for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); };
    for (let i = 0; i < R2.length - 1; i++) dig(R2[i], R2[i + 1]);
    for (let i = 0; i + 3 < R2.length - 1; i += 3) dig(R2[i], R2[i + 3]);
    LK.rooms[L.zone] = R2;
    // 2. the vault: a small hall reached only by a one-wide passage whose first stone is a false wall; a lever beside it (and one inside) opens it
    if (C.vault) for (let k = 0; k < 400 && !LK.vaults[L.zone]; k++) {
      const w = 6, h = 5, x = L.x0 + 3 + Math.floor(r() * (LV - w - 6)), y = L.y0 + 3 + Math.floor(r() * (LV - h - 6));
      let clear = true; for (let yy = y - 2; yy < y + h + 2 && clear; yy++) for (let xx = x - 2; xx < x + w + 2; xx++) if (tAt(xx, yy) !== T.WL) { clear = false; break; } if (!clear) continue;
      const src = R2.filter((o, i) => i > 0 && !o.boss).map(o => ({ o, d: Math.abs(o.cx - (x + 3)) + Math.abs(o.cy - (y + 2)) })).sort((a, b) => a.d - b.d)[0]; if (!src || src.d > 34) continue;
      const o = src.o, v = { x, y, w, h, cx: x + 3, cy: y + 2 }, path = lpath(o.cx, o.cy, v.cx, v.cy), out = path.filter(([px, py]) => !(px >= o.x && px < o.x + o.w && py >= o.y && py < o.y + o.h) && !(px >= x && px < x + w && py >= y && py < y + h));
      if (out.length < 2) continue;
      const inPath = new Set(out.map(q => q + '')), inRect = (px, py, R) => px >= R.x && px < R.x + R.w && py >= R.y && py < R.y + R.h;
      // the passage must run through solid stone only, touching nothing but its own hall, the vault and itself (no back way in)
      const ok = out.every(([px, py]) => tAt(px, py) === T.WL && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => { const nx = px + dx, ny = py + dy; return tAt(nx, ny) === T.WL || inPath.has([nx, ny] + '') || inRect(nx, ny, o) || inRect(nx, ny, v); }));
      if (!ok) continue;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) tSet(xx, yy, T.CF);
      for (const [px, py] of out) tSet(px, py, T.CF);
      const fw = out[0]; tSet(fw[0], fw[1], T.WL); LK.falseWalls[L.zone] = [fw]; v.from = o; v.wall = fw; LK.vaults[L.zone] = v;
    }
  }
  for (const L of Ls) for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) !== T.WL) { near = true; break; } if (!near) VOID[y * W + x] = 1; }
  // 3. stairs: the keep's door → gatehall → mirror stair → throne of lies
  const A = LK.rooms.lk1, B = LK.rooms.lk2, Cc = LK.rooms.lk3, st = (o, t) => { tSet(o.cx, o.cy, t); return [o.cx, o.cy]; };
  const link = (ax, ay, bx, by) => STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 }, dg: 'liarskeep' });
  const s = LK.site = FRONT.sites.find(o => o.id === 'liarskeep'); tSet(s.x, s.y, T.SD);
  const e1 = st(A[0], T.SU), d1 = st(A[A.length - 1], T.SD), u2 = st(B[0], T.SU), d2 = st(B[B.length - 1], T.SD), u3 = st(Cc[0], T.SU);
  link(s.x, s.y, e1[0], e1[1]); link(e1[0], e1[1], s.x, s.y); link(d1[0], d1[1], u2[0], u2[1]); link(u2[0], u2[1], d1[0], d1[1]); link(d2[0], d2[1], u3[0], u3[1]); link(u3[0], u3[1], d2[0], d2[1]);
  LK.stairs = { mouth: [s.x, s.y], e1, d1, u2, d2, u3 };
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  const fwNear = (x, y) => Object.values(LK.falseWalls).some(f => f.some(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) <= 2));
  // 4. rock faces on the hall walls (never in a passage mouth, never by a false wall)
  const spots = (o) => { const out = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y, o.y + o.h - 1]) out.push([x, y]); for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (const x of [o.x, o.x + o.w - 1]) out.push([x, y]);
    return out.filter(([x, y]) => Math.abs(x - o.cx) > 2 && Math.abs(y - o.cy) > 2 && Math.abs(x - (o.cx + 1)) > 2 && Math.abs(y - (o.cy + 1)) > 2 && free(x, y) && !fwNear(x, y)); };
  for (const L of Ls) { const R2 = LK.rooms[L.zone], C = LK_LEVEL[L.zone], V = LK.veins[L.zone] = [];
    const pool = R2.filter((o, i) => i > 0 && !o.boss); let guard = 0;
    while (V.length < C.veins && guard++ < 400) { const o = pk(pool), c = spots(o); if (!c.length) continue; const [x, y] = pk(c); if (V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 3)) continue; tSet(x, y, T.RK); V.push([x, y]); } }
  // 5. dressing: lamps, cracked mirrors and masks up top; curtains, mirrors and banners on the stair; the court's banners and candles below;
  //    the throne hall gets the throne, a carpet, curtains and candelabra
  const at = (o, k0) => { for (let k = 0; k < 14; k++) { const x = o.x + 1 + Math.floor(r() * (o.w - 2)), y = o.y + 1 + Math.floor(r() * (o.h - 2)); if (free(x, y) && Math.abs(x - o.cx) > 1 && Math.abs(y - o.cy) > 1 && !fwNear(x, y)) return [x + .5, y + .5]; } return null; };
  const DRESS = { lk1: ['mirror', 'masks', 'mirror', 'banner'], lk2: ['curtain', 'mirror', 'mirror', 'masks', 'banner'], lk3: ['banner', 'candles', 'mirror', 'curtain'] };
  for (const L of Ls) { const R2 = LK.rooms[L.zone];
    R2.forEach((o, i) => { if (free(o.x + 1, o.y + 1)) tSet(o.x + 1, o.y + 1, T.LP);
      if (o.boss) { const tx = o.cx + .5, ty = o.y + 3.5; lkProp('throne', tx, ty, { col: .9 }); lkProp('carpet', tx, ty + 1.5, { d: -1e6, extra: { len: 0 } });
        for (const [dx, k] of [[-6, 'curtain'], [6, 'curtain'], [-9, 'candles'], [9, 'candles'], [-4, 'banner'], [4, 'banner']]) { lkProp(k, tx + dx, o.y + 1.6, { col: .3 }); if (k === 'candles') LIGHTS.push({ x: Math.floor(tx + dx), y: o.y + 1, r: 4 }); }
        for (let k = 0; k < 4; k++) { const q = at(o); if (q) { lkProp('candles', q[0], q[1], { col: .25 }); LIGHTS.push({ x: Math.floor(q[0]), y: Math.floor(q[1]), r: 4 }); } } return; }
      const n = i === 0 ? 1 : 2; for (let k = 0; k < n; k++) { const q = at(o); if (!q) continue; const kind = DRESS[L.zone][(i + k) % DRESS[L.zone].length]; lkProp(kind, q[0], q[1], { col: kind === 'banner' || kind === 'candles' ? .2 : .35 });
        if (kind === 'candles') LIGHTS.push({ x: Math.floor(q[0]), y: Math.floor(q[1]), r: 4 }); } }); }
  // 6. the vaults: a lever in the hall beside the false wall and one inside (nobody is ever shut in); two chests, one of them a mimic on the throne level
  for (const L of Ls) { const v = LK.vaults[L.zone]; if (!v) continue; const o = v.from;
    const near = []; for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (let x = o.x + 1; x < o.x + o.w - 1; x++) if (free(x, y) && Math.abs(x - v.wall[0]) + Math.abs(y - v.wall[1]) <= 6 && Math.abs(x - v.wall[0]) + Math.abs(y - v.wall[1]) >= 2) near.push([x, y]);
    near.sort((a, b) => (Math.abs(a[0] - v.wall[0]) + Math.abs(a[1] - v.wall[1])) - (Math.abs(b[0] - v.wall[0]) + Math.abs(b[1] - v.wall[1])));
    const lv = near[Math.min(near.length - 1, 2)] || [o.cx + 2, o.cy + 2];
    for (const [x, y] of [lv, [v.x + v.w - 2, v.y + 1]]) { const p = lkProp('lever', x + .5, y + .5, { col: .3, extra: { zone: L.zone } }); LK.levers.push({ x: x + .5, y: y + .5, zone: L.zone, p }); }
    lkProp('mirror', v.x + 1.5, v.y + 1.5, { col: .35 }); lkProp('candles', v.x + v.w - 1.5, v.y + v.h - 1.5, { col: .2 }); LIGHTS.push({ x: v.x + v.w - 2, y: v.y + v.h - 2, r: 4 });
    placeChest(v.x + 2, v.y + v.h - 2, 2); placeChest(v.x + 4, v.y + v.h - 2, L.zone === 'lk3' ? 2 : 1); }
  // 7. creatures and chests (the Bell's spawner and chest rules); never in the entrance hall, on a stair or in a vault; some chests are mimics
  const mk = (o, [type, max, pack], extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.max(1, Math.min(o.w, o.h) / 2 - 1), max, pack: pack || 1, n: 0, next: 0, dg: 'liarskeep' }, extra || {}));
  for (const L of Ls) { const R2 = LK.rooms[L.zone], C = LK_LEVEL[L.zone], cand = [];
    R2.forEach((o, i) => { if (i === 0) return;
      if (o.boss) { mk(o, ['false_king', 1, 1], { r: 1, delay: 600, boss: true, y: o.y + 6.5 }); placeChest(o.x + 2, o.y + 2, 2); placeChest(o.x + o.w - 3, o.y + 2, 2); return; }
      mk(o, C.mix[(i - 1) % C.mix.length]); if (r() < .55) { const k = CHESTS.size; placeChest(o.x + 2, o.y + o.h - 2, C.chest[i % 2]); if (CHESTS.size > k) cand.push([...CHESTS.values()].pop()); } });
    for (let k = 0; k < C.mimics && cand.length; k++) { const c = cand.splice(Math.floor(r() * cand.length), 1)[0]; c.mimic = 1; c.trap = 45; c.trapSeen = false; LK.mimics.push({ c, zone: L.zone, m: null, back: 0 }); } }
  for (const L of Ls) dunDress(LK.rooms[L.zone], L.zone, 5131 + L.id, LK_EXTRA[L.zone], L.zone === 'lk1' ? 5 : 7, LK_COURT);
}

/* the reveal levers and the mimic chests (before the ordinary chest rules in interactExtra) */
function lkInteract() {
  if (!P || P.ghost) return false;
  const lv = LK.levers.find(l => Math.hypot(l.x - P.x, l.y - P.y) <= 1.8);
  if (lv) { if (LK.open[lv.zone]) { log('The lever is thrown. The false wall stands open.', '#e8d8b0'); return true; }
    LK.open[lv.zone] = 1; for (const l of LK.levers) if (l.zone === lv.zone) lkLeverArt(l.p, 1); for (const [x, y] of LK.falseWalls[lv.zone] || []) { tSet(x, y, T.CF); VOID[y * W + x] = 0; }
    log('You throw the lever. Somewhere close, stone grinds aside: that wall was a lie.', '#e8d8b0'); sndAt('door.iron.open', lv, { key: 'lklever' }); return true; }
  for (const M of LK.mimics) { const c = M.c; if (CHESTS.get(c.y * W + c.x) !== c || Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) > 2) continue;
    if (c.trapSeen && !(M.warned > GT)) { M.warned = GT + 6; floater(c.x + .5, c.y + .5, 'it breathes', '#ffe08a'); log('Something under that lid breathes. This chest is a mimic. (Interact again to wake it.)', '#ffb070'); return true; }
    lkSpring(M); return true; }
  return false;
}
function lkSpring(M) {
  const c = M.c; CHESTS.delete(c.y * W + c.x); tSet(c.x, c.y, T.CF); const d = MON.mimic;
  const m = addEnt({ kind: 'mon', type: 'mimic', name: d.n, x: c.x + .5, y: c.y + .5, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: c.x + .5, y: c.y + .5 }, sect: 0, ward: 0 });
  M.m = m; M.back = GT + 900; say(m, '*the lid snaps open*'); log('The chest grins at you. It is a mimic!', '#ff8a6a'); snd('combat.warn');
}
{ const base = interactExtra; interactExtra = function () { return lkInteract() || base.apply(this, arguments); }; }
/* each frame (after the world tick): the False King splits at half his life; a slain mimic's chest comes back after a while */
function lkTick() {
  if (!P) return; const L = levelOf(Math.floor(P.x), Math.floor(P.y));
  if (L && L.zone === 'lk3') for (const e of ents) { if (e.type !== 'false_king' || e.gone || e.dead || e.lkSplit || e.hp > e.max * .5) continue;
    e.lkSplit = 1; say(e, 'Which of us is the King?'); log('The False King\'s image splits: two reflections step out of him.', '#d8b0ff');
    for (const a of [-1, 1]) { const d = MON.kings_reflection, x = e.x + a * 1.6, y = e.y + .8, ok = !BLK[tAt(Math.floor(x), Math.floor(y))];
      const m = addEnt({ kind: 'mon', type: 'kings_reflection', name: d.n, x: ok ? x : e.x, y: ok ? y : e.y, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: e.x, y: e.y }, sect: 0, ward: 0 }); if (m) { m.lkFade = GT + 40; LK.fading.push(m); } } }
  if (LK.fading.length) { for (const e of LK.fading) if (!e.gone && !e.dead && GT > e.lkFade) { floater(e.x, e.y, 'fades', '#b4c2dc'); rmEnt(e); } LK.fading = LK.fading.filter(e => !e.gone && !e.dead); }
  for (const M of LK.mimics) { if (!M.back || GT < M.back || (M.m && !M.m.gone && !M.m.dead)) continue; const c = M.c;
    if (tAt(c.x, c.y) !== T.CF || Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) < 8) continue;
    tSet(c.x, c.y, T.CH); Object.assign(c, { open: false, cont: null, refill: 0, trap: 45, trapSeen: false }); CHESTS.set(c.y * W + c.x, c); M.m = null; M.back = 0; }
}
{ const base = worldTick; worldTick = function () { const out = base.apply(this, arguments); lkTick(); return out; }; }
/* the False King wears his crown: drawn over his head on the gold-wrapped mummy */
{ const base = drawEnt; drawEnt = function (e) { base.apply(this, arguments); if (e.type !== 'false_king' || e.kind !== 'mon') return;
  const g = ctx, d = MON.false_king, x = Math.round(SX(e.x, e.y)), y = Math.round(SY(e.x, e.y) - d.h * .74);   // on his head: the body is about three quarters of h tall (the name height measures the whole sheet cell)
  g.fillStyle = '#c9a23c'; g.fillRect(x - 8, y - 4, 16, 4); for (const ox of [-8, -2, 4]) g.fillRect(x + ox, y - 9, 4, 5); g.fillStyle = '#8a2a4a'; g.fillRect(x - 1, y - 3, 2, 2); g.fillStyle = '#6a4a14'; g.fillRect(x - 8, y, 16, 1); }; }
Object.assign(window.__SF, { LK, LK_LEVEL, genLiarsKeep, lkInteract, lkSpring, lkTick, lkSpecies });
