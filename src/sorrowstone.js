/* ================= SORROWSTONE (vNEXT): the tier-5 dungeon, a crypt city of shame and grief ================= /
   The fourth of the five sealed frontier mouths to open (plan: docs/design/DUNGEONS.md, tier 5 above Gilt Maw). Cold, quiet and mournful
   rather than gory. Four levels, each harder than the one above:
     1 · the mourning court     mummies, ghouls and skeletal knights among the sarcophagi; a lich keeps the court.
     2 · the ossuary            pale wraiths (the wailing dead) and skeletal knights in halls walled with skulls.
     3 · the bone cloisters     grave knights, liches and pale wraiths under bone arches.
     4 · the weeping throne     grave knights and elder liches; the Lich of Sorrowstone on the Weeping Throne.
   The mouth is the old sealed crypt in Mirefen (FRONT_SITES 'sorrowstone'). Like the other dungeons the levels are sealed 90×90 pockets
   of the one world map, here in the empty eastern sea north of Gilt Maw (x 2330-2610, y 1220-1405), and stairs move you there at once.
   Only existing creatures: the Lich of Sorrowstone is the Lich Lord's sheet, scaled up, painted pale through its colour mask and given the
   boss flag; the pale wraith (the banshee stand-in), the grave knight and the elder lich are colour variants of the wraith, skeleton and
   Lich Lord sheets. No Ludo, no new creature sheet.
   Shame: the tombs (sarcophagi) hold grave goods, but opening one may wake its dead, and whoever robs more than SR_SHAME tombs on a level
   draws a pale wraith that mourns them. Grief: each level has mourning shrines; lighting a candle there heals, cures and forgives the
   level's shame, and the shrine burns down until it is relit out of sight. At two thirds and one third of its life the Lich raises grave
   knights from the throne hall's sarcophagi; they crumble after a minute. The layout comes from its own seeded stream (mulberry(7151),
   chests and traps on mulberry(7157)) and is generated after Gilt Maw, so nothing outside the four pockets and the mouth's stair tile moves.
   Mining: every rock face rolls from its level's table (SF.DUNGEON_ORE sr1-sr4: golden, agapite and verite, better deeper, valorite rare).
   Props: the Blender crypt kit crypt-v1 (src/envkit-art-crypt.js), rendered on the owner's PC. */
const SRS = { site: null, rooms: {}, veins: {}, stairs: {}, tombs: [], shrines: [], shame: {}, risen: [], raised: {} };
const SR_SHAME = 2;   // tombs one may open on a level before its dead come mourning
LEVELS.push(
  { id: 13, x0: 2330, y0: 1315, dg: 'sorrowstone', zone: 'sr1', name: 'Sorrowstone 1', grade: 3 },
  { id: 14, x0: 2425, y0: 1315, dg: 'sorrowstone', zone: 'sr2', name: 'Sorrowstone 2', grade: 3 },
  { id: 15, x0: 2520, y0: 1315, dg: 'sorrowstone', zone: 'sr3', name: 'Sorrowstone 3', grade: 3 },
  { id: 16, x0: 2520, y0: 1220, dg: 'sorrowstone', zone: 'sr4', name: 'Sorrowstone 4', grade: 3 });
const SR_ZONES = { sr1: 'Sorrowstone · the mourning court', sr2: 'Sorrowstone · the ossuary', sr3: 'Sorrowstone · the bone cloisters', sr4: 'Sorrowstone · the weeping throne' };
Object.assign(ZONE_NAME, SR_ZONES); for (const z in SR_ZONES) ZONE_MUSIC[z] = '04-the-empty-watch';
ANN_ZONE_NAME.site_sorrowstone = ZONE_NAME.site_sorrowstone = 'Sorrowstone · wilderness';   // the mouth is open now, no longer "sealed"
FRONT_SITES.find(s => s.id === 'sorrowstone').open = 1;
/* per level: rooms, creature mix (type, max, pack) in turn, rock faces, chest tiers, tombs, shrines, the gold a tomb holds and what wakes in it.
   Mean creature difficulty rises with depth: level 1 sits above Gilt Maw's first level, level 4 above Gilt Maw's hoard. */
const SR_LEVEL = {
  sr1: { rooms: 9, veins: 4, chest: [1, 2], tombs: 3, shrines: 1, gold: [40, 90], wake: 'mummy',
    mix: [['skeletal_knight', 1, 1], ['mummy', 2, 1], ['ghoul', 2, 2], ['skeletal_knight', 2, 1], ['lich', 1, 1], ['mummy', 1, 1]] },
  sr2: { rooms: 9, veins: 5, chest: [2, 2], tombs: 4, shrines: 1, gold: [60, 130], wake: 'mummy',
    mix: [['pale_wraith', 2, 1], ['mummy', 2, 1], ['skeletal_knight', 2, 1], ['lich', 1, 1], ['pale_wraith', 1, 1], ['skeletal_knight', 1, 1]] },
  sr3: { rooms: 8, veins: 5, chest: [2, 2], tombs: 4, shrines: 2, gold: [90, 180], wake: 'skeletal_knight',
    mix: [['grave_knight', 1, 1], ['skeletal_knight', 2, 2], ['pale_wraith', 2, 1], ['lich', 2, 1], ['grave_knight', 1, 1], ['pale_wraith', 2, 2]] },
  sr4: { rooms: 6, veins: 6, chest: [2, 2], tombs: 2, shrines: 2, gold: [120, 240], wake: 'grave_knight',
    mix: [['grave_knight', 2, 1], ['elder_lich', 1, 1], ['pale_wraith', 2, 2], ['grave_knight', 2, 2], ['elder_lich', 1, 1]] } };
/* what a robbed tomb may hold beyond its gold: reagents and bone, and now and then a robe, a cloak, a spellbook or a scroll */
const SR_GOODS = [['black_pearl', 1, 4], ['nightshade', 1, 4], ['sulfurous_ash', 1, 4], ['garlic', 1, 3], ['bone', 1, 4]];
const SR_RARE = [['robe', .12], ['cloak', .1], ['spellbook', .05], ['ring', .06]];

/* creatures: made when the Bestiary 2.0 species exist (the lich, skeletal knight and pale wraith bases are there), from ecoSpecies */
function srSpecies() {
  if (MON.sorrow_lich || !MON.lich_lord || !MON.wraith || !MON.skeletal_knight || !MON.lich) return;
  /* the Lich of Sorrowstone: the Lich Lord, larger and pale as old marble. Boss numbers sit above the Gilded Wyrm (900); damage is written
     already doubled like every MON entry (_x2). A caster first (circle 7 bolts at range), its grief is a cold wave round it (aoe), and it
     raises grave knights from the sarcophagi at two thirds and one third of its life. */
  MON.sorrow_lich = Object.assign({}, MON.lich_lord, {
    n: 'the Lich of Sorrowstone', size: 2.4, h: 160, artScale: 1.6, hp: 1150, atk: 96, def: 88, dmg: [46, 64], reach: 2.0, tele: 1.0, rec: 1.5, speed: 2.9, aggro: 13, leash: 16,
    armor: 44, diff: 99, boss: 1, aoe: 3.0, aoeSnd: 'combat.warn', ranged2: { dmg: [40, 56], range: 10, tele: 1.0, magic: 7 }, boltCol: '#a8d8ff', resist: 70,
    fallLine: 'It weeps no more. The candles all go out at once.',
    loot: { gold: [900, 1400], bone: [8, 14], black_pearl: [4, 10], nightshade: [4, 10], sulfurous_ash: [4, 10] },
    rare: [['robe', .6], ['cloak', .5], ['spellbook', .4], ['ring', .5], ['necklace', .4], ['bone_helm', .3], ['ore_verite', .3], ['ore_valorite', .1]], _x2: 1 });
  delete MON.sorrow_lich.b2;
  /* the pale wraith: the wraith in grave-white, the wailing dead that stand in for the banshee. Its wail is a circle 5 spell at range. */
  MON.pale_wraith = Object.assign({}, MON.wraith, { n: 'pale wraith', hp: 150, atk: 76, def: 66, dmg: [34, 50], armor: 26, diff: 82, resist: 62,
    ranged2: { dmg: [26, 36], range: 9, tele: 1.0, magic: 5 }, boltCol: '#d8ecff', loot: { gold: [80, 160], bone: [2, 5], nightshade: [0, 3] }, rare: [['robe', .06]], _x2: 1 });
  delete MON.pale_wraith.b2;
  /* the grave knight: the skeletal knight in verdigris-black, the dead lords' guard */
  MON.grave_knight = Object.assign({}, MON.skeletal_knight, { n: 'grave knight', h: 66, artScale: 1.12, size: 1.1, hp: 300, atk: 96, def: 90, dmg: [46, 66], armor: 36, diff: 94, resist: 58,
    loot: { gold: [120, 240], bone: [3, 7] }, rare: [['bone_helm', .08], ['bone_chest', .06], ['bone_arms', .06], ['bone_legs', .06]], _x2: 1 });
  delete MON.grave_knight.b2;
  /* the elder lich: the lich in mourning violet, a heavier caster (circle 6) */
  MON.elder_lich = Object.assign({}, MON.lich, { n: 'elder lich', hp: 380, atk: 82, def: 76, dmg: [34, 48], armor: 40, diff: 96, resist: 66,
    ranged2: { dmg: [34, 48], range: 9, tele: 1.0, magic: 6 }, boltCol: '#c8a0ff', loot: { gold: [250, 420], bone: [3, 6], black_pearl: [1, 4], sulfurous_ash: [1, 4] },
    rare: [['robe', .15], ['spellbook', .1], ['ring', .1]], _x2: 1 });
  delete MON.elder_lich.b2;
  /* the risen: grave knights the Lich raises; they carry nothing and crumble after a minute */
  MON.risen_knight = Object.assign({}, MON.grave_knight, { n: 'risen knight', hp: 140, diff: 80, loot: {}, _x2: 1 });
  delete MON.risen_knight.rare;
  const ec = (b, o) => Object.assign({}, ecoP(b), { hab: ['dungeon'], agg: 1 }, o);
  ECO.sorrow_lich = ec('lich_lord', { grp: [1, 1], resp: 900, terr: 8, hear: 10, art: 'Lich Lord sheet, painted pale, scaled (boss)', boss: true });
  ECO.pale_wraith = ec('wraith', { art: 'wraith sheet, painted grave-white (the banshee stand-in)' });
  ECO.grave_knight = ec('skeletal_knight', { art: 'skeleton sheet, painted verdigris-black' });
  ECO.elder_lich = ec('lich', { art: 'Lich Lord sheet, painted mourning violet' });
  ECO.risen_knight = ec('skeletal_knight', { grp: [1, 1], resp: 0, art: 'skeleton sheet, verdigris-black (raised by the Lich)' });
  for (const [id, b] of [['sorrow_lich', 'lich_lord'], ['pale_wraith', 'wraith'], ['grave_knight', 'skeletal_knight'], ['elder_lich', 'lich'], ['risen_knight', 'skeletal_knight']]) {
    if (SPECIES_CLASS[b]) SPECIES_CLASS[id] = SPECIES_CLASS[b]; if (CRE[b]) CRE[id] = CRE[b]; }
  if (SF.SK && SF.SK.CREATURE_DIFF) Object.assign(SF.SK.CREATURE_DIFF, { sorrow_lich: 99, pale_wraith: 82, grave_knight: 94, elder_lich: 96, risen_knight: 80 });
  srArt();
}
/* art: each variant shares its base sheet and colour mask through BALIAS and is painted, the way Bestiary 2.0 paints a variant;
   the base sheet decodes only when one is on screen */
function srArt() {
  for (const [id, a, col] of [['sorrow_lich', 'lich_lord', '#c8d2dc'], ['pale_wraith', 'wraith', '#dce6ee'], ['grave_knight', 'skeleton', '#3e4a44'], ['risen_knight', 'skeleton', '#5a665e'], ['elder_lich', 'lich_lord', '#5a3a6a']]) {
    if (BALIAS[id] || !(BESTIARY.src[a] && BMOB[a])) continue;
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: BESTIARY.mask && BESTIARY.mask[a] ? [{ id: 'natural' }, { id, primary: col }] : undefined });
    MON[id].bsVari = BESTIARY.mask && BESTIARY.mask[a] ? 1 : 0; }
}

/* props: the crypt kit crypt-v1 where it has the piece. The two kinds you use (tombs and shrines) fall back to a plain procedural block. */
const SRLMD = {
  tomb(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 26, 8);
    annPoly(g, '#6a6c70', [[X - 28, Y - 14], [X, Y], [X + 28, Y - 14], [X, Y - 28]]); g.fillStyle = '#55585d'; g.fillRect(X - 28, Y - 14, 28, 12); g.fillStyle = '#4a4c50'; g.fillRect(X, Y - 14, 28, 12);
    if (p.open) { g.fillStyle = '#141316'; g.beginPath(); g.moveTo(X - 20, Y - 14); g.lineTo(X, Y - 4); g.lineTo(X + 20, Y - 14); g.lineTo(X, Y - 24); g.fill(); } },
  shrine(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), f = .6 + .4 * Math.sin(GT * 7 + p.x); annShadow(g, X, Y + 1, 14, 5);
    g.fillStyle = '#7c7f83'; g.fillRect(X - 12, Y - 22, 24, 22); g.fillStyle = '#8a8c8e'; g.fillRect(X - 8, Y - 46, 16, 24);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#e6dfca'; g.fillRect(X - 10 + i * 5, Y - 28, 2, 6); if (p.lit) { g.fillStyle = `rgba(255,${190 + Math.round(f * 50)},90,.95)`; g.fillRect(X - 10 + i * 5, Y - 31, 2, 3); } } } };
const SR_KIT = { tomb: ['sr_sarcophagus', 'sr_sarcophagus_open'], shrine: ['sr_shrine_lit', 'sr_shrine_out'] };
function srProp(id, x, y, o) { o = o || {};
  if (ENV_SPR[id]) { const p = place(id, x, y, { d: o.d !== undefined ? o.d : x + y, col: o.col !== false && !!ENV_COL[id] }); p.dun = 1; Object.assign(p, o.extra || {}); return p; }
  const kind = o.lm; if (!kind || !SRLMD[kind]) return null;
  const p = place('__lm', x, y, { d: o.d !== undefined ? o.d : x + y }); p.draw = SRLMD[kind]; p.lm = kind; p.dun = 1; Object.assign(p, o.extra || {});
  addCol(x - .6, y - .4, x + .6, y + .4); return p; }
/* a tomb shows its lid off once robbed; a shrine its burnt-down candles once used (procedural fallbacks read p.open / p.lit) */
function srTombArt(t) { t.p.open = t.open; if (ENV_SPR.sr_sarcophagus_open && t.p.id !== '__lm') t.p.id = t.open ? 'sr_sarcophagus_open' : 'sr_sarcophagus'; }
function srShrineArt(s) { s.p.lit = s.lit; if (ENV_SPR.sr_shrine_out && s.p.id !== '__lm') s.p.id = s.lit ? 'sr_shrine_lit' : 'sr_shrine_out'; }
/* more dressing for every hall, after the creatures and chests so nothing else moves */
const SR_EXTRA = {
  sr1: [['sr_mourner', 3], ['sr_urn', 3], ['sr_candles', 3], ['sr_slab', 2], ['sr_pillar', 2], ['sr_coffin', 2], ['sr_angel', 1], ['sr_bonepile', 1], ['sr_tombstones', 3], ['sr_wreath', 4], ['sr_ghostlamp', 2], ['sr_funeral_bell', 1]],
  sr2: [['sr_ossuary', 4], ['sr_bonepile', 3], ['sr_skull_pyramid', 2], ['sr_candles', 2], ['sr_coffin', 2], ['sr_pillar_broken', 2], ['sr_urn', 1], ['sr_slab', 1], ['sr_bier', 2], ['sr_ghostlamp', 2], ['sr_wreath', 2], ['sr_tombstones', 1]],
  sr3: [['sr_bone_arch', 2], ['sr_pillar', 3], ['sr_mourner', 2], ['sr_ossuary', 2], ['sr_skull_pyramid', 2], ['sr_brazier', 2], ['sr_bonepile', 2], ['sr_angel', 2], ['sr_bier', 2], ['sr_funeral_bell', 2], ['sr_ghostlamp', 2], ['sr_wreath', 2]],
  sr4: [['sr_pillar', 3], ['sr_angel', 2], ['sr_mourner', 2], ['sr_brazier', 2], ['sr_skull_pyramid', 2], ['sr_candles', 3], ['sr_slab', 2], ['sr_pillar_broken', 2], ['sr_funeral_bell', 2], ['sr_ghostlamp', 3], ['sr_bier', 2], ['sr_wreath', 3]] };
const SR_COURT = [['sr_pillar', 5], ['sr_mourner', 3], ['sr_candles', 4], ['sr_skull_pyramid', 2], ['sr_angel', 2], ['sr_urn', 2], ['sr_ghostlamp', 3], ['sr_bier', 2], ['sr_funeral_bell', 2]];

function genSorrowstone() {   // chest traps roll on the game's R: give them a stream of their own, so the shared stream (and every seeded test) is untouched
  const R0 = R; R = mulberry(7157); try { srGen(); } finally { R = R0; }
}
function srGen() {
  const r = mulberry(7151), pk = a => a[Math.floor(r() * a.length)], Ls = LEVELS.filter(L => L.dg === 'sorrowstone');
  Object.assign(SRS, { rooms: {}, veins: {}, stairs: {}, tombs: [], shrines: [], shame: {}, risen: [], raised: {} });
  const overlaps = (R2, x, y, w, h, gap) => R2.some(o => x < o.x + o.w + gap && x + w + gap > o.x && y < o.y + o.h + gap && y + h + gap > o.y);
  // 1. stone, halls (the throne hall first, in the far corner of level 4), floors, two-wide passages between halls and a few loops
  for (const L of Ls) {
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const C = SR_LEVEL[L.zone], R2 = [], boss = L.zone === 'sr4'; let tries = 0;
    if (boss) { const bx = L.x0 + 58, by = L.y0 + 58, w = 26; R2.push({ x: bx, y: by, w, h: w, cx: bx + w / 2, cy: by + w / 2, boss: true }); }
    while (R2.length < C.rooms + (boss ? 1 : 0) && tries++ < 600) { const w = 8 + Math.floor(r() * 8), h = 7 + Math.floor(r() * 7), x = L.x0 + 4 + Math.floor(r() * (LV - w - 8)), y = L.y0 + 4 + Math.floor(r() * (LV - h - 8));
      if (overlaps(R2, x, y, w, h, 3)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    R2.sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0) || (a.cx + a.cy) - (b.cx + b.cy));   // the throne hall is always last
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    const dig = (a, b) => { for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); };
    for (let i = 0; i < R2.length - 1; i++) dig(R2[i], R2[i + 1]);
    for (let i = 0; i + 3 < R2.length - 1; i += 3) dig(R2[i], R2[i + 3]);
    SRS.rooms[L.zone] = R2;
  }
  for (const L of Ls) for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) !== T.WL) { near = true; break; } if (!near) VOID[y * W + x] = 1; }
  // 2. stairs: the crypt mouth → mourning court → ossuary → bone cloisters → the weeping throne
  const Z = ['sr1', 'sr2', 'sr3', 'sr4'].map(z => SRS.rooms[z]), st = (o, t) => { tSet(o.cx, o.cy, t); return [o.cx, o.cy]; };
  const link = (ax, ay, bx, by) => STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 }, dg: 'sorrowstone' });
  const s = SRS.site = FRONT.sites.find(o => o.id === 'sorrowstone'); tSet(s.x, s.y, T.SD);
  const e1 = st(Z[0][0], T.SU), d1 = st(Z[0][Z[0].length - 1], T.SD), u2 = st(Z[1][0], T.SU), d2 = st(Z[1][Z[1].length - 1], T.SD),
    u3 = st(Z[2][0], T.SU), d3 = st(Z[2][Z[2].length - 1], T.SD), u4 = st(Z[3][0], T.SU);
  for (const [a, b] of [[[s.x, s.y], e1], [d1, u2], [d2, u3], [d3, u4]]) { link(a[0], a[1], b[0], b[1]); link(b[0], b[1], a[0], a[1]); }
  SRS.stairs = { mouth: [s.x, s.y], e1, d1, u2, d2, u3, d3, u4 };
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  // 3. rock faces on the hall walls (never in a passage mouth)
  const spots = (o) => { const out = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y, o.y + o.h - 1]) out.push([x, y]); for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (const x of [o.x, o.x + o.w - 1]) out.push([x, y]);
    return out.filter(([x, y]) => Math.abs(x - o.cx) > 2 && Math.abs(y - o.cy) > 2 && Math.abs(x - (o.cx + 1)) > 2 && Math.abs(y - (o.cy + 1)) > 2 && free(x, y)); };
  for (const L of Ls) { const R2 = SRS.rooms[L.zone], C = SR_LEVEL[L.zone], V = SRS.veins[L.zone] = [];
    const pool = R2.filter((o, i) => i > 0 && !o.boss); let guard = 0;
    while (V.length < C.veins && guard++ < 400) { const o = pk(pool), c = spots(o); if (!c.length) continue; const [x, y] = pk(c); if (V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 3)) continue; tSet(x, y, T.RK); V.push([x, y]); } }
  // 4. tombs and shrines (one to a hall, away from the stairs), lamps, and the throne hall: the Weeping Throne, sarcophagi along its sides
  //    (the Lich raises its knights from them), braziers of cold fire at the corners, mourners and candles
  const at = (o, m) => { m = m || 1; for (let k = 0; k < 18; k++) { const x = o.x + 1 + m + Math.floor(r() * (o.w - 2 - 2 * m)), y = o.y + 1 + m + Math.floor(r() * (o.h - 2 - 2 * m)); if (free(x, y) && free(x + 1, y) && free(x - 1, y) && Math.abs(x - o.cx) > 1 && Math.abs(y - o.cy) > 1) return [x + .5, y + .5]; } return null; };
  const inHall = (o, q) => q.x >= o.x && q.x < o.x + o.w && q.y >= o.y && q.y < o.y + o.h;
  const tomb = (zone, x, y) => { const p = srProp('sr_sarcophagus', x, y, { lm: 'tomb', extra: { zone } }); if (p) SRS.tombs.push({ x, y, zone, p, open: 0, back: 0 }); };
  const shrine = (zone, x, y) => { const p = srProp('sr_shrine_lit', x, y, { lm: 'shrine', extra: { zone, lit: 1 } }); if (p) { SRS.shrines.push({ x, y, zone, p, lit: 1, back: 0 }); LIGHTS.push({ x: Math.floor(x), y: Math.floor(y), r: 4 }); } };
  for (const L of Ls) { const R2 = SRS.rooms[L.zone], C = SR_LEVEL[L.zone];
    R2.forEach(o => { if (!o.boss && free(o.x + 1, o.y + 1)) tSet(o.x + 1, o.y + 1, T.LP); });
    const pool = R2.filter((o, i) => i > 0 && !o.boss);
    for (let k = 0, made = 0; made < C.shrines && k < pool.length; k++) { const o = pool[(k * 4 + 1) % pool.length]; if (SRS.shrines.some(q => inHall(o, q))) continue; const q = at(o); if (!q) continue; shrine(L.zone, q[0], q[1]); made++; }
    const order = pool.map((o, i) => [o, (i * 5 + 3) % 7 + r() * .5]).sort((a, b) => a[1] - b[1]).map(a => a[0]);   // halls without a shrine first, then any hall
    for (const pass of [0, 1]) for (const o of order) { if (SRS.tombs.filter(t => t.zone === L.zone).length >= C.tombs) break;
      if (SRS.tombs.some(q => inHall(o, q)) || (!pass && SRS.shrines.some(q => inHall(o, q)))) continue; const q = at(o, 2) || at(o, 1); if (!q) continue; tomb(L.zone, q[0], q[1]); }
    const b = R2.find(o => o.boss); if (!b) continue;
    const cx = b.cx, cy = b.cy; SRS.throne = srProp('sr_throne', cx + .5, b.y + b.h - 4.5, { lm: 'throne' });   // at the far end: the passage comes in at the top, down the hall's middle
    SRS.raised = { at: [] };
    for (const [dx, dy] of [[-8, -4], [8, -4], [-8, 3], [8, 3]]) { const x = cx + dx + .5, y = cy + dy + .5; srProp('sr_sarcophagus', x, y, { lm: 'tomb' }); SRS.raised.at.push([x + (dx < 0 ? 1.6 : -1.6), y + 1]); }
    for (const [x, y] of [[b.x + 1.5, b.y + 1.5], [b.x + b.w - 1.5, b.y + 1.5], [b.x + 1.5, b.y + b.h - 1.5], [b.x + b.w - 1.5, b.y + b.h - 1.5]]) {
      if (!free(Math.floor(x), Math.floor(y))) continue; srProp('sr_brazier', x, y, {}); LIGHTS.push({ x: Math.floor(x), y: Math.floor(y), r: 5 }); }
    for (const [dx, dy] of [[-3, -6], [3, -6], [-5, 8], [5, 8]]) srProp('sr_candles', cx + dx + .5, cy + dy + .5, { col: false });
    for (const [dx, dy] of [[-11, -10], [11, -10]]) srProp('sr_mourner', cx + dx + .5, cy + dy + .5, {});
    LIGHTS.push({ x: cx, y: b.y + b.h - 5, r: 6 }); }
  // 5. creatures and chests (the Bell's spawner and chest rules); never in the entrance hall or on a stair. Every chest is trapped.
  const mk = (o, [type, max, pack], extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.max(1, Math.min(o.w, o.h) / 2 - 1), max, pack: pack || 1, n: 0, next: 0, dg: 'sorrowstone' }, extra || {}));
  const chest = (x, y, tier, L) => { const k = CHESTS.size; placeChest(x, y, tier); if (CHESTS.size === k) return; const c = [...CHESTS.values()].pop(); c.trapMin = 50 + 15 * L.grade; c.trap = Math.max(c.trap || 0, c.trapMin); c.trapSeen = false; };
  for (const L of Ls) { const R2 = SRS.rooms[L.zone], C = SR_LEVEL[L.zone];
    R2.forEach((o, i) => { if (i === 0) return;
      if (o.boss) { mk(o, ['sorrow_lich', 1, 1], { r: 1, delay: 600, boss: true, y: o.y + o.h - 7.5 }); chest(o.x + 2, o.y + 2, 2, L); chest(o.x + o.w - 3, o.y + 2, 2, L); chest(o.x + 2, o.y + o.h - 3, 2, L); return; }
      mk(o, C.mix[(i - 1) % C.mix.length]); if (r() < .6) chest(o.x + 2, o.y + o.h - 2, C.chest[i % 2], L); }); }
  for (const L of Ls) dunDress(SRS.rooms[L.zone], L.zone, 7171 + L.id, SR_EXTRA[L.zone], L.zone === 'sr1' ? 5 : 7, SR_COURT);
}

/* the tombs and the shrines (before the chest rules) */
function srInteract() {
  if (!P || P.ghost) return false;
  const s = SRS.shrines.find(q => Math.hypot(q.x - P.x, q.y - P.y) <= 1.9);
  if (s) return srPray(s);
  const t = SRS.tombs.find(q => Math.hypot(q.x - P.x, q.y - P.y) <= 2.0); if (!t) return false;
  if (t.open) { log('The tomb lies open and empty. Whatever rested here is gone.', '#c8d0d8'); return true; }
  return srRob(t);
}
function srRob(t) {
  const C = SR_LEVEL[t.zone], n = rnd(C.gold[0], C.gold[1]); t.open = 1; srTombArt(t); t.back = GT + 1500; give('gold', n); snd('loot.coin');
  const g = SR_GOODS[Math.floor(R() * SR_GOODS.length)], q = rnd(g[1], g[2]); give(g[0], q); let got = `${n} gold and ${q} ${SF.ITEMS[g[0]].n.toLowerCase()}`;
  for (const [id, ch] of SR_RARE) if (SF.ITEMS[id] && R() < ch) { give(id, 1); got += ', ' + SF.ITEMS[id].n.toLowerCase(); break; }
  floater(t.x, t.y, '+' + n + ' gold', '#ffe08a'); log(`You push the lid aside and take the grave goods: ${got}.`, '#e8e0c8');
  const sh = SRS.shame[t.zone] = (SRS.shame[t.zone] || 0) + 1;
  if (R() < (t.zone === 'sr1' ? .35 : .45)) { const m = srSpawn(C.wake, t.x + .9, t.y + 1.2, t); if (m) { say(m, '*the dead stir*'); log(`Its sleeper rises: a ${MON[C.wake].n}!`, '#ff8a6a'); snd('combat.warn'); t.woke = m; } }
  if (sh > SR_SHAME) { const m = srSpawn('pale_wraith', t.x - 1, t.y + 1.5, t); if (m) { say(m, '*a long, low wail*'); t.mourner = m; }
    log('A pale shape gathers out of the cold air, keening for the dead you robbed.', '#d8ecff'); }
  else if (sh === SR_SHAME) log('Shame settles on you like grave dust. The dead here will not forgive another theft.', '#c8d0d8');
  return true;
}
function srPray(s) {
  if (!s.lit) { log('The candles here have burnt down. Someone will light them again in time.', '#c8d0d8'); return true; }
  s.lit = 0; srShrineArt(s); s.back = GT + 900;
  P.hp = Math.max(P.hp, SF.maxHp(P)); P.mana = Math.max(P.mana || 0, SF.maxMana(P)); P.stam = Math.max(P.stam || 0, SF.maxStam(P)); P.poison = null;
  const was = SRS.shame[s.zone] || 0; SRS.shame[s.zone] = 0; snd('magic.heal'); floater(P.x, P.y, 'consoled', '#ffe8b0');
  log(was ? 'You light a candle for the dead you disturbed. The grief lifts, and with it your shame.' : 'You light a candle for the dead. Warmth returns to your limbs.', '#ffe8b0');
  return true;
}
function srSpawn(type, x, y, from) {
  const d = MON[type]; if (!d) return null; const ok = !BLK[tAt(Math.floor(x), Math.floor(y))];
  return addEnt({ kind: 'mon', type, name: d.n, x: ok ? x : from.x, y: ok ? y : from.y + 1, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: from.x, y: from.y }, sect: 0, ward: 0 });
}
{ const base = interactExtra; interactExtra = function () { return srInteract() || base.apply(this, arguments); }; }
/* each frame (after the world tick): the Lich raises grave knights at two thirds and one third of its life; the risen crumble after a
   minute; robbed tombs close and burnt shrines are relit out of sight */
function srTick() {
  if (!P) return; const L = levelOf(Math.floor(P.x), Math.floor(P.y));
  if (L && L.zone === 'sr4') for (const e of ents) { if (e.type !== 'sorrow_lich' || e.gone || e.dead) continue;
    const stage = e.hp <= e.max / 3 ? 2 : e.hp <= e.max * 2 / 3 ? 1 : 0; if (stage <= (e.srStage || 0)) continue; e.srStage = stage;
    say(e, stage === 1 ? '*Rise, my sorrowing lords*' : '*Weep with me*'); log('The Lich of Sorrowstone lifts its hands, and the sarcophagi grind open: grave knights rise!', '#a8d8ff'); snd('combat.warn');
    const pts = (SRS.raised.at || []).slice(stage === 1 ? 0 : 2, stage === 1 ? 2 : 4);
    for (const [x, y] of pts.length ? pts : [[e.x - 1.5, e.y + 1], [e.x + 1.5, e.y + 1]]) { const m = srSpawn('risen_knight', x, y, e); if (m) { m.srFade = GT + 60; SRS.risen.push(m); } } }
  if (SRS.risen.length) { for (const e of SRS.risen) if (!e.gone && !e.dead && GT > e.srFade) { floater(e.x, e.y, 'crumbles', '#c8d2dc'); rmEnt(e); } SRS.risen = SRS.risen.filter(e => !e.gone && !e.dead); }
  for (const t of SRS.tombs) { if (!t.open || GT < t.back || Math.hypot(t.x - P.x, t.y - P.y) < 10) continue; t.open = 0; srTombArt(t); t.back = 0; t.woke = t.mourner = null; }
  for (const s of SRS.shrines) { if (s.lit || GT < s.back || Math.hypot(s.x - P.x, s.y - P.y) < 10) continue; s.lit = 1; srShrineArt(s); s.back = 0; }
}
{ const base = worldTick; worldTick = function () { const out = base.apply(this, arguments); srTick(); return out; }; }
Object.assign(window.__SF, { SRS, SR_LEVEL, SR_SHAME, genSorrowstone, srInteract, srRob, srPray, srTick, srSpecies, srApplyPoison: applyPoison, srPieces: PIECES });
