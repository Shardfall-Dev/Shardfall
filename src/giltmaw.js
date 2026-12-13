/* ================= GILT MAW (vNEXT): the tier-4 dungeon, a treasury swallowed by a serpent nest ================= /
   The third of the five sealed frontier mouths to open (plan: docs/design/DUNGEONS.md, tier 4 above Hollowdeep). Greed in spirit:
   gold everywhere, and nearly all of it bites. Three levels, each harder than the one above:
     1 · the counting rooms   alligators and lizardmen among ledgers, scales and spilled coin.
     2 · the vault coils      giant serpents in the cracked vaults, ogres hired as vault guards.
     3 · the hoard            the serpent brood and their ogres around a hall of gold; the Gilded Wyrm on the hoard.
   The mouth is the old sealed cave in the north-east cliffs above Vespar (FRONT_SITES 'giltmaw'). Like Hollowdeep and Liar's Keep the
   levels are sealed 90×90 pockets of the one world map, here in the empty south-east sea (x 2330-2610, y 1420-1510), and stairs move you
   there at once. Only existing creatures: the Gilded Wyrm is the giant serpent (pack v1.3.0 sheet), scaled up, painted gold through its
   colour mask and given the boss flag; its brood are small gold-flecked serpents that slither back into the hoard. No Ludo, no new sheet.
   Greed: every chest down here is trapped; the hoard piles pay out, but a pile can wake what sleeps under it, and whoever takes more
   than GM_GREED piles on one level is cursed (poisoned) by the Maw. The layout comes from its own seeded stream (mulberry(6131), chests
   and traps on mulberry(6137)) and is generated after Liar's Keep, so nothing outside the three pockets and the mouth's stair tile moves.
   Mining: every rock face rolls from its level's table (SF.DUNGEON_ORE gm1-gm3: golden and agapite, better deeper, valorite rare).
   Props are procedural placeholders until a Blender kit exists. */
const GMW = { site: null, rooms: {}, veins: {}, stairs: {}, hoards: [], greed: {}, brood: [] };
const GM_GREED = 3;   // hoard piles one may take on a level before the Maw's curse
LEVELS.push(
  { id: 10, x0: 2330, y0: 1420, dg: 'giltmaw', zone: 'gm1', name: 'Gilt Maw 1', grade: 2 },
  { id: 11, x0: 2425, y0: 1420, dg: 'giltmaw', zone: 'gm2', name: 'Gilt Maw 2', grade: 3 },
  { id: 12, x0: 2520, y0: 1420, dg: 'giltmaw', zone: 'gm3', name: 'Gilt Maw 3', grade: 3 });
const GM_ZONES = { gm1: 'Gilt Maw · the counting rooms', gm2: 'Gilt Maw · the vault coils', gm3: 'Gilt Maw · the hoard' };
Object.assign(ZONE_NAME, GM_ZONES); for (const z in GM_ZONES) ZONE_MUSIC[z] = '04-the-empty-watch';
ANN_ZONE_NAME.site_giltmaw = ZONE_NAME.site_giltmaw = 'Gilt Maw · wilderness';   // the mouth is open now, no longer "sealed"
FRONT_SITES.find(s => s.id === 'giltmaw').open = 1;
/* per level: rooms, creature mix (type, max, pack) in turn, rock faces, chest tiers, hoard piles, the gold a pile pays and what wakes in it.
   Mean creature difficulty rises with depth and sits above Hollowdeep's (64 to 80). */
const GM_LEVEL = {
  gm1: { rooms: 9, veins: 4, chest: [1, 1], hoards: 3, gold: [25, 70], wake: 'alligator',
    mix: [['alligator', 2, 1], ['lizardman', 2, 2], ['giant_serpent', 1, 1], ['alligator', 2, 2], ['lizardman', 2, 1]] },
  gm2: { rooms: 9, veins: 5, chest: [1, 2], hoards: 4, gold: [50, 120], wake: 'giant_serpent',
    mix: [['giant_serpent', 2, 1], ['ogre', 1, 1], ['giant_serpent', 1, 1], ['alligator', 2, 1], ['ogre', 1, 1]] },
  gm3: { rooms: 7, veins: 6, chest: [2, 2], hoards: 6, gold: [90, 200], wake: 'giant_serpent',
    mix: [['giant_serpent', 2, 2], ['ogre', 1, 1], ['giant_serpent', 2, 1], ['ogre', 2, 1], ['giant_serpent', 2, 2]] } };

/* creatures: made when the Bestiary 2.0 species exist (the giant serpent is derived there), from ecoSpecies (src/ecology.js) */
function gmSpecies() {
  if (MON.gilded_wyrm || !MON.giant_serpent) return;
  /* the Gilded Wyrm: the giant serpent, about twice its size and painted gold. Boss numbers sit above the Hollow Mother (700) and under
     the planned tier-5 boss; damage is written already doubled like every MON entry (_x2). Its bite poisons, its tail sweeps everyone
     close (aoe) and it spits venom at range. At half its life the hoard stirs and its brood comes out. */
  MON.gilded_wyrm = Object.assign({}, MON.giant_serpent, {
    n: 'the Gilded Wyrm', size: 2.6, h: 150, artScale: 2.3, hp: 900, atk: 92, def: 84, dmg: [44, 60], reach: 2.6, tele: 1.1, rec: 1.7, speed: 2.8, aggro: 12, leash: 16,
    armor: 48, diff: 97, boss: 1, aoe: 2.8, aoeSnd: 'combat.warn', poison: [4, .4], ranged2: { dmg: [22, 32], range: 7, tele: 1.0 }, boltCol: '#b8e04a',
    fallLine: 'The coils loosen. Underneath, the gold is only gold.',
    loot: { gold: [700, 1100], hide_spined: [4, 8], ore_golden: [2, 5], ore_agapite: [1, 3] },
    rare: [['ring', .6], ['necklace', .5], ['bracelet', .45], ['ore_verite', .3], ['ore_valorite', .08]], _x2: 1 });
  delete MON.gilded_wyrm.b2;
  /* its brood: small serpents flecked with gold that come out at half its life, carry nothing and slither back after 45 s */
  MON.wyrm_brood = Object.assign({}, MON.giant_serpent, { n: 'wyrm brood', size: .9, h: 44, artScale: .7, hp: 70, atk: 62, def: 52, dmg: [14, 22], speed: 3.8, diff: 60, armor: 14, poison: [2, .3], loot: {}, _x2: 1 });
  delete MON.wyrm_brood.rare; delete MON.wyrm_brood.b2; delete MON.wyrm_brood.skin;
  const sp = ecoP('giant_serpent');
  ECO.gilded_wyrm = Object.assign({}, sp, { grp: [1, 1], resp: 900, terr: 8, hear: 10, agg: 1, hab: ['dungeon'], art: 'giant serpent sheet, painted gold, scaled (boss)', boss: true });
  ECO.wyrm_brood = Object.assign({}, sp, { grp: [1, 1], resp: 0, agg: 1, hab: ['dungeon'], art: 'giant serpent sheet, gold-flecked, small (the Gilded Wyrm\'s brood)' });
  for (const id of ['gilded_wyrm', 'wyrm_brood']) if (SPECIES_CLASS.giant_serpent) SPECIES_CLASS[id] = SPECIES_CLASS.giant_serpent;
  if (CRE.giant_serpent) CRE.gilded_wyrm = CRE.wyrm_brood = CRE.giant_serpent;
  if (SF.SK && SF.SK.CREATURE_DIFF) Object.assign(SF.SK.CREATURE_DIFF, { gilded_wyrm: 97, wyrm_brood: 60 });
  gmArt();
}
/* art: the giant serpent's own sheet and colour mask, shared through BALIAS and painted gold, the way Bestiary 2.0 paints a variant;
   the base sheet decodes only when one is on screen */
function gmArt() {
  const a = 'giant_serpent'; if (!(BESTIARY.src[a] && BMOB[a])) return;
  for (const [id, col] of [['gilded_wyrm', '#d4a832'], ['wyrm_brood', '#a89a48']]) { if (BALIAS[id]) continue;
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: BESTIARY.mask && BESTIARY.mask[a] ? [{ id: 'natural' }, { id, primary: col }] : undefined });
    MON[id].bsVari = BESTIARY.mask && BESTIARY.mask[a] ? 1 : 0; }
}

/* procedural props in the kit's palette and pixel scale: hoard piles (the ones you can take), spilled coin, counting tables with scales,
   cracked vault doors, serpent skeletons, gilded urns and braziers. Each only shows underground on its own level (p.dun). */
const gmGlint = (g, X, Y, k, seed) => { for (let i = 0; i < k; i++) { const a = Math.sin(GT * 2.3 + seed + i * 1.7); if (a < .55) continue;
  const ox = ((seed * 13 + i * 29) % 23) - 11, oy = ((seed * 7 + i * 17) % 9) - 8; g.fillStyle = `rgba(255,248,200,${((a - .55) * 2.2).toFixed(2)})`; g.fillRect(Math.round(X + ox), Math.round(Y + oy), 1, 3); g.fillRect(Math.round(X + ox - 1), Math.round(Y + oy + 1), 3, 1); } };
const GMLMD = {
  hoard(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), h = p.taken ? .35 : 1, s = Math.floor(p.x * 7 + p.y * 3); annShadow(g, X, Y + 1, 18, 6);
    g.fillStyle = '#8a6418'; g.beginPath(); g.ellipse(X, Y - 2, 18, 7, 0, 0, 7); g.fill();
    if (h > .5) { g.fillStyle = '#b8861e'; g.beginPath(); g.moveTo(X - 16, Y - 2); g.quadraticCurveTo(X - 4, Y - 22, X + 2, Y - 20); g.quadraticCurveTo(X + 10, Y - 16, X + 16, Y - 2); g.fill();
      g.fillStyle = '#e0b440'; g.beginPath(); g.moveTo(X - 10, Y - 6); g.quadraticCurveTo(X - 2, Y - 19, X + 4, Y - 17); g.quadraticCurveTo(X + 8, Y - 12, X + 10, Y - 6); g.fill();
      g.fillStyle = '#7a4a2a'; g.fillRect(X + 6, Y - 12, 8, 6); g.fillStyle = '#c8a040'; g.fillRect(X + 6, Y - 12, 8, 1);   // a split coffer in the heap
      g.fillStyle = '#c0c8d0'; g.fillRect(X - 13, Y - 9, 6, 2); g.fillRect(X - 11, Y - 12, 2, 5); }   // a goblet
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? '#e8c050' : '#a87a20'; g.fillRect(X - 16 + ((s + i * 7) % 32), Y - 3 + ((s + i * 5) % 6), 3, 1); }
    gmGlint(g, X, Y - 6, h > .5 ? 6 : 2, s); },
  coins(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), s = Math.floor(p.x * 5 + p.y * 11);
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 4 ? '#d8aa38' : '#9a7020'; g.fillRect(Math.round(X - 14 + ((s + i * 9) % 28)), Math.round(Y - 4 + ((s + i * 5) % 9)), 3, 1); } gmGlint(g, X, Y + 2, 3, s); },
  counting(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 18, 6);
    annPoly(g, '#5a3e24', [[X - 18, Y - 18], [X, Y - 9], [X + 18, Y - 18], [X, Y - 27]]); g.fillStyle = '#3e2a18'; for (const ox of [-15, 15, -2]) g.fillRect(X + ox - 1, Y - 18, 3, 16);
    g.fillStyle = '#d8ccaa'; g.fillRect(X - 12, Y - 22, 9, 5); g.fillStyle = '#6a5a48'; for (let k = 0; k < 3; k++) g.fillRect(X - 11, Y - 21 + k * 2, 7, 1);   // an open ledger
    g.fillStyle = '#a08a5a'; g.fillRect(X + 5, Y - 34, 2, 13); g.fillRect(X - 1, Y - 34, 14, 1);   // the scales
    for (const [ox, dy] of [[-1, 2], [13, -1]]) { g.fillStyle = '#c8a040'; g.beginPath(); g.ellipse(X + ox, Y - 28 + dy, 3, 1.4, 0, 0, 7); g.fill(); }
    g.fillStyle = '#e0b440'; g.fillRect(X + 12, Y - 31, 3, 2); },
  vaultdoor(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 18, 6);
    g.fillStyle = '#4a4440'; g.beginPath(); g.ellipse(X, Y - 26, 19, 24, 0, 0, 7); g.fill(); g.fillStyle = '#6a625a'; g.beginPath(); g.ellipse(X, Y - 26, 16, 21, 0, 0, 7); g.fill();
    g.strokeStyle = '#3a3430'; g.lineWidth = 2; g.beginPath(); g.arc(X, Y - 26, 9, 0, 7); g.stroke(); g.fillStyle = '#a88a3a'; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; g.fillRect(Math.round(X + Math.cos(a) * 13) - 1, Math.round(Y - 26 + Math.sin(a) * 17) - 1, 3, 3); }
    g.strokeStyle = '#1e1a18'; g.lineWidth = 1; g.beginPath(); g.moveTo(X + 3, Y - 47); g.lineTo(X - 2, Y - 34); g.lineTo(X + 4, Y - 24); g.lineTo(X - 1, Y - 10); g.moveTo(X - 2, Y - 34); g.lineTo(X - 10, Y - 30); g.stroke(); },
  bones(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), s = Math.floor(p.x + p.y * 3) % 2 ? 1 : -1;
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(X, Y, 26, 7, 0, 0, 7); g.fill();
    for (let i = 0; i < 13; i++) { const t = i / 12, x = X - 24 + t * 48, y = Y - 3 + Math.sin(t * 6 + s) * 4; g.fillStyle = '#d8d0b8'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 2);
      g.fillStyle = '#bcb49c'; g.fillRect(Math.round(x), Math.round(y) - 5, 1, 4); g.fillRect(Math.round(x), Math.round(y) + 1, 1, 3); }
    g.fillStyle = '#e4dcc4'; g.beginPath(); g.ellipse(X + 26 * s, Y - 4, 6, 4, 0, 0, 7); g.fill(); g.fillStyle = '#2a2420'; g.fillRect(X + 26 * s - 2, Y - 6, 2, 2); },
  urn(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 1, 8, 3);
    g.fillStyle = '#a07a24'; g.beginPath(); g.ellipse(X, Y - 10, 7, 9, 0, 0, 7); g.fill(); g.fillStyle = '#c89a30'; g.fillRect(X - 4, Y - 22, 8, 5); g.fillRect(X - 6, Y - 23, 12, 2);
    g.fillStyle = '#e8c050'; g.fillRect(X - 4, Y - 14, 2, 6); g.fillStyle = '#6a4a14'; g.fillRect(X - 6, Y - 9, 12, 1); },
  brazier(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), f = .6 + .4 * Math.sin(GT * 8 + p.x); annShadow(g, X, Y + 1, 9, 3);
    g.fillStyle = '#3a3430'; g.fillRect(X - 1, Y - 18, 3, 18); g.fillRect(X - 6, Y - 1, 13, 2); g.fillStyle = '#8a6a2a'; g.beginPath(); g.ellipse(X, Y - 19, 8, 3, 0, 0, 7); g.fill();
    g.fillStyle = `rgba(255,${150 + Math.round(f * 70)},60,.95)`; g.beginPath(); g.moveTo(X - 6, Y - 20); g.quadraticCurveTo(X, Y - 32 - f * 4, X + 6, Y - 20); g.fill();
    g.fillStyle = 'rgba(255,240,170,.9)'; g.fillRect(X - 1, Y - 25, 2, 4); } };
/* Blender kit keep-v1 (src/envkit-art-keep.js) where it has the piece; the procedural placeholder above otherwise */
const GM_KIT = { hoard: 'gm_hoard', coins: ['gm_coins', 'gm_coinstacks'], counting: 'gm_counting', vaultdoor: 'gm_vaultdoor', bones: 'gm_serpent_bones', urn: 'gm_urn', brazier: 'gm_brazier' };
function gmProp(kind, x, y, o) { o = o || {}; let k = GM_KIT[kind]; if (Array.isArray(k)) k = k[hash(Math.floor(x * 3), Math.floor(y * 3)) % k.length];
  if (k && ENV_SPR[k]) { const p = place(k, x, y, { d: o.d !== undefined ? o.d : x + y, col: !!o.col && !!ENV_COL[k] }); p.dun = 1; p.lm = kind; Object.assign(p, o.extra || {}); return p; }
  const p = place('__lm', x, y, { d: o.d !== undefined ? o.d : x + y }); p.draw = GMLMD[kind] || FLMD[kind] || LMD[kind]; p.lm = kind; p.dun = 1; Object.assign(p, o.extra || {});
  if (o.col) addCol(x - o.col, y - o.col, x + o.col, y + o.col); return p; }
/* a taken hoard pile shows its small heap, a refilled one the full one (a procedural pile reads p.taken itself) */
function gmHoardArt(p) { if (p && p.lm === 'hoard' && ENV_SPR.gm_hoard_small) p.id = p.taken ? 'gm_hoard_small' : 'gm_hoard'; }
/* more dressing for every hall, after the creatures and chests so nothing else moves: gilded columns, spilled coin and coin stacks, broken chests,
   shed skins, serpent bones, the golden idol in the hoard hall */
const GM_EXTRA = { gm1: [['gm_coinstacks', 3], ['gm_coins', 2], ['gm_chest_broken', 2], ['gm_pillar', 2], ['kp_rubble', 2], ['gm_urn', 2], ['gm_counting', 1], ['gm_shed_skin', 1], ['gm_ingots', 2], ['gm_plates', 3], ['gm_balance', 1]],
  gm2: [['gm_shed_skin', 3], ['gm_serpent_bones', 2], ['gm_pillar', 3], ['gm_coinstacks', 2], ['gm_chest_broken', 2], ['gm_coins', 2], ['kp_rubble', 2], ['gm_brazier', 2], ['gm_urn', 1], ['gm_hoard_small', 2], ['gm_serpent_statue', 2], ['gm_eggs', 2], ['gm_plates', 2], ['gm_balance', 1], ['gm_ingots', 2], ['gm_serpent_throne', 1]],
  gm3: [['gm_pillar', 3], ['gm_idol', 2], ['gm_serpent_bones', 2], ['gm_shed_skin', 3], ['gm_chest_broken', 2], ['gm_coinstacks', 2], ['gm_coins', 2], ['gm_brazier', 2], ['gm_hoard_small', 3], ['gm_eggs', 3], ['gm_serpent_statue', 2], ['gm_ingots', 2], ['gm_balance', 1], ['gm_plates', 1], ['gm_serpent_throne', 2]] };
const GM_COURT = [['gm_pillar', 5], ['gm_idol', 3], ['gm_coinstacks', 3], ['gm_chest_broken', 2], ['gm_shed_skin', 3], ['gm_hoard_small', 3], ['gm_serpent_statue', 3], ['gm_ingots', 2], ['gm_eggs', 2], ['gm_serpent_throne', 3]];

function genGiltMaw() {   // chest traps roll on the game's R: give them a stream of their own, so the shared stream (and every seeded test) is untouched
  const R0 = R; R = mulberry(6137); try { gmGen(); } finally { R = R0; }
}
function gmGen() {
  const r = mulberry(6131), pk = a => a[Math.floor(r() * a.length)], Ls = LEVELS.filter(L => L.dg === 'giltmaw');
  Object.assign(GMW, { rooms: {}, veins: {}, stairs: {}, hoards: [], greed: {}, brood: [] });
  const overlaps = (R2, x, y, w, h, gap) => R2.some(o => x < o.x + o.w + gap && x + w + gap > o.x && y < o.y + o.h + gap && y + h + gap > o.y);
  // 1. stone, halls (the hoard hall first, in the far corner of level 3), floors, two-wide passages between halls and a few loops
  for (const L of Ls) {
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const C = GM_LEVEL[L.zone], R2 = []; let tries = 0;
    if (L.zone === 'gm3') { const bx = L.x0 + 60, by = L.y0 + 60; R2.push({ x: bx, y: by, w: 24, h: 24, cx: bx + 12, cy: by + 12, boss: true }); }
    while (R2.length < C.rooms + (L.zone === 'gm3' ? 1 : 0) && tries++ < 600) { const w = 8 + Math.floor(r() * 8), h = 7 + Math.floor(r() * 7), x = L.x0 + 4 + Math.floor(r() * (LV - w - 8)), y = L.y0 + 4 + Math.floor(r() * (LV - h - 8));
      if (overlaps(R2, x, y, w, h, 3)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    R2.sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0) || (a.cx + a.cy) - (b.cx + b.cy));   // the hoard hall is always last
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    const dig = (a, b) => { for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); };
    for (let i = 0; i < R2.length - 1; i++) dig(R2[i], R2[i + 1]);
    for (let i = 0; i + 3 < R2.length - 1; i += 3) dig(R2[i], R2[i + 3]);
    GMW.rooms[L.zone] = R2;
  }
  for (const L of Ls) for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) !== T.WL) { near = true; break; } if (!near) VOID[y * W + x] = 1; }
  // 2. stairs: the cave mouth → counting rooms → vault coils → the hoard
  const A = GMW.rooms.gm1, B = GMW.rooms.gm2, Cc = GMW.rooms.gm3, st = (o, t) => { tSet(o.cx, o.cy, t); return [o.cx, o.cy]; };
  const link = (ax, ay, bx, by) => STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 }, dg: 'giltmaw' });
  const s = GMW.site = FRONT.sites.find(o => o.id === 'giltmaw'); tSet(s.x, s.y, T.SD);
  const e1 = st(A[0], T.SU), d1 = st(A[A.length - 1], T.SD), u2 = st(B[0], T.SU), d2 = st(B[B.length - 1], T.SD), u3 = st(Cc[0], T.SU);
  link(s.x, s.y, e1[0], e1[1]); link(e1[0], e1[1], s.x, s.y); link(d1[0], d1[1], u2[0], u2[1]); link(u2[0], u2[1], d1[0], d1[1]); link(d2[0], d2[1], u3[0], u3[1]); link(u3[0], u3[1], d2[0], d2[1]);
  GMW.stairs = { mouth: [s.x, s.y], e1, d1, u2, d2, u3 };
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  // 3. rock faces on the hall walls (never in a passage mouth)
  const spots = (o) => { const out = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y, o.y + o.h - 1]) out.push([x, y]); for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (const x of [o.x, o.x + o.w - 1]) out.push([x, y]);
    return out.filter(([x, y]) => Math.abs(x - o.cx) > 2 && Math.abs(y - o.cy) > 2 && Math.abs(x - (o.cx + 1)) > 2 && Math.abs(y - (o.cy + 1)) > 2 && free(x, y)); };
  for (const L of Ls) { const R2 = GMW.rooms[L.zone], C = GM_LEVEL[L.zone], V = GMW.veins[L.zone] = [];
    const pool = R2.filter((o, i) => i > 0 && !o.boss); let guard = 0;
    while (V.length < C.veins && guard++ < 400) { const o = pk(pool), c = spots(o); if (!c.length) continue; const [x, y] = pk(c); if (V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 3)) continue; tSet(x, y, T.RK); V.push([x, y]); } }
  // 4. dressing: counting tables, spilled coin and urns up top; cracked vault doors and serpent bones in the coils; the hoard hall heaped
  //    with gold round the Wyrm, braziers at the corners. Hoard piles go in halls away from the stairs, one to a hall at most.
  const at = (o) => { for (let k = 0; k < 14; k++) { const x = o.x + 1 + Math.floor(r() * (o.w - 2)), y = o.y + 1 + Math.floor(r() * (o.h - 2)); if (free(x, y) && Math.abs(x - o.cx) > 1 && Math.abs(y - o.cy) > 1) return [x + .5, y + .5]; } return null; };
  const DRESS = { gm1: ['counting', 'coins', 'urn', 'counting'], gm2: ['vaultdoor', 'bones', 'coins', 'urn', 'vaultdoor'], gm3: ['bones', 'coins', 'urn', 'brazier'] };
  const hoard = (zone, x, y) => { const p = gmProp('hoard', x, y, { col: .35, extra: { zone } }); GMW.hoards.push({ x, y, zone, p, taken: 0, back: 0 }); };
  for (const L of Ls) { const R2 = GMW.rooms[L.zone], C = GM_LEVEL[L.zone];
    R2.forEach((o, i) => { if (free(o.x + 1, o.y + 1)) tSet(o.x + 1, o.y + 1, T.LP);
      if (o.boss) { const cx = o.cx + .5, cy = o.cy + .5;
        for (const [dx, dy] of [[-5, -4], [5, -4], [-6, 3], [6, 3], [0, 7], [-2, -7]]) hoard(L.zone, cx + dx, cy + dy);
        for (const [dx, dy] of [[-3, 0], [3, 1], [0, -3], [-1, 4], [4, -6], [-6, -1]]) gmProp('coins', cx + dx, cy + dy, { d: -1e6 });
        for (const [x, y] of [[o.x + 1.5, o.y + 1.5], [o.x + o.w - 1.5, o.y + 1.5], [o.x + 1.5, o.y + o.h - 1.5], [o.x + o.w - 1.5, o.y + o.h - 1.5]]) {
          if (!free(Math.floor(x), Math.floor(y))) continue; gmProp('brazier', x, y, { col: .25 }); LIGHTS.push({ x: Math.floor(x), y: Math.floor(y), r: 5 }); }
        gmProp('bones', o.x + 4.5, o.cy + .5, { col: .3 }); gmProp('bones', o.x + o.w - 4.5, o.cy - 3.5, { col: .3 }); return; }
      const n = i === 0 ? 1 : 2; for (let k = 0; k < n; k++) { const q = at(o); if (!q) continue; const kind = DRESS[L.zone][(i + k) % DRESS[L.zone].length];
        if (kind === 'coins') gmProp('coins', q[0], q[1], { d: -1e6 }); else gmProp(kind, q[0], q[1], { col: kind === 'urn' || kind === 'brazier' ? .2 : .35 });
        if (kind === 'brazier') LIGHTS.push({ x: Math.floor(q[0]), y: Math.floor(q[1]), r: 4 }); } });
    const pool = R2.filter((o, i) => i > 0 && !o.boss); for (let k = 0, made = 0; made < C.hoards - (L.zone === 'gm3' ? 6 : 0) && k < pool.length; k++) {
      const o = pool[(k * 3 + 1) % pool.length]; if (GMW.hoards.some(h => h.x >= o.x && h.x < o.x + o.w && h.y >= o.y && h.y < o.y + o.h)) continue; const q = at(o); if (!q) continue; hoard(L.zone, q[0], q[1]); made++; } }
  // 5. creatures and chests (the Bell's spawner and chest rules); never in the entrance hall or on a stair. Every chest is trapped.
  const mk = (o, [type, max, pack], extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.max(1, Math.min(o.w, o.h) / 2 - 1), max, pack: pack || 1, n: 0, next: 0, dg: 'giltmaw' }, extra || {}));
  const chest = (x, y, tier, L) => { const k = CHESTS.size; placeChest(x, y, tier); if (CHESTS.size === k) return; const c = [...CHESTS.values()].pop(); c.trapMin = 40 + 15 * L.grade; c.trap = Math.max(c.trap || 0, c.trapMin); c.trapSeen = false; };
  for (const L of Ls) { const R2 = GMW.rooms[L.zone], C = GM_LEVEL[L.zone];
    R2.forEach((o, i) => { if (i === 0) return;
      if (o.boss) { mk(o, ['gilded_wyrm', 1, 1], { r: 1, delay: 600, boss: true }); chest(o.x + 2, o.y + 2, 2, L); chest(o.x + o.w - 3, o.y + 2, 2, L); chest(o.x + 2, o.y + o.h - 3, 2, L); return; }
      mk(o, C.mix[(i - 1) % C.mix.length]); if (r() < .6) chest(o.x + 2, o.y + o.h - 2, C.chest[i % 2], L); }); }
  for (const L of Ls) dunDress(GMW.rooms[L.zone], L.zone, 6151 + L.id, GM_EXTRA[L.zone], L.zone === 'gm1' ? 5 : 7, GM_COURT);
}

/* the hoard piles: take the gold, maybe wake what sleeps in it; too many on one level and the Maw curses you (before the chest rules) */
function gmInteract() {
  if (!P || P.ghost) return false;
  const h = GMW.hoards.find(q => Math.hypot(q.x - P.x, q.y - P.y) <= 1.8); if (!h) return false;
  if (h.taken) { log('Only scattered coins are left in this heap, too few to bother with.', '#e8d8b0'); return true; }
  return gmTake(h);
}
function gmTake(h) {
  const C = GM_LEVEL[h.zone], n = rnd(C.gold[0], C.gold[1]); h.taken = 1; h.p.taken = 1; gmHoardArt(h.p); h.back = GT + 1200; give('gold', n); snd('loot.coin');
  floater(h.x, h.y, '+' + n + ' gold', '#ffe08a'); log(`You scoop ${n} gold from the hoard.`, '#ffe08a');
  const g = GMW.greed[h.zone] = (GMW.greed[h.zone] || 0) + 1;
  if (R() < (h.zone === 'gm1' ? .35 : .45)) { const d = MON[C.wake], a = R() * 6.283, x = h.x + Math.cos(a) * 1.4, y = h.y + Math.sin(a) * 1.4, ok = !BLK[tAt(Math.floor(x), Math.floor(y))];
    const m = addEnt({ kind: 'mon', type: C.wake, name: d.n, x: ok ? x : h.x, y: ok ? y : h.y, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: h.x, y: h.y }, sect: 0, ward: 0 });
    if (m) { say(m, '*the coins heave*'); log(`Something under the gold uncoils: a ${d.n}!`, '#ff8a6a'); snd('combat.warn'); h.woke = m; } }
  if (g > GM_GREED) { applyPoison(P, h.zone === 'gm1' ? 2 : 3); floater(P.x, P.y, 'cursed', '#b8e04a'); log('The Maw remembers every coin you take. Your blood burns with its venom.', '#b8e04a'); }
  else if (g === GM_GREED) log('A cold weight settles on you: the Maw has noticed. Take no more from this level.', '#e8d8b0');
  return true;
}
{ const base = interactExtra; interactExtra = function () { return gmInteract() || base.apply(this, arguments); }; }
/* each frame (after the world tick): the Gilded Wyrm calls its brood at half its life; the brood slithers back; taken piles slowly refill
   (out of sight), and a level's greed is forgiven when it has refilled */
function gmTick() {
  if (!P) return; const L = levelOf(Math.floor(P.x), Math.floor(P.y));
  if (L && L.zone === 'gm3') for (const e of ents) { if (e.type !== 'gilded_wyrm' || e.gone || e.dead || e.gmBrood || e.hp > e.max * .5) continue;
    e.gmBrood = 1; say(e, '*the hoard stirs*'); log('The Gilded Wyrm hisses, and the gold around it begins to crawl: its brood!', '#b8e04a');
    for (const a of [-1, 0, 1]) { const d = MON.wyrm_brood, x = e.x + a * 1.8, y = e.y + 1.2 - Math.abs(a) * .6, ok = !BLK[tAt(Math.floor(x), Math.floor(y))];
      const m = addEnt({ kind: 'mon', type: 'wyrm_brood', name: d.n, x: ok ? x : e.x, y: ok ? y : e.y, hp: d.hp, max: d.hp, state: 'chase', target: P, st: GT, home: { x: e.x, y: e.y }, sect: 0, ward: 0 }); if (m) { m.gmFade = GT + 45; GMW.brood.push(m); } } }
  if (GMW.brood.length) { for (const e of GMW.brood) if (!e.gone && !e.dead && GT > e.gmFade) { floater(e.x, e.y, 'slithers away', '#d4a832'); rmEnt(e); } GMW.brood = GMW.brood.filter(e => !e.gone && !e.dead); }
  for (const h of GMW.hoards) { if (!h.taken || GT < h.back || Math.hypot(h.x - P.x, h.y - P.y) < 10) continue; h.taken = 0; h.p.taken = 0; gmHoardArt(h.p); h.back = 0; h.woke = null;
    if (GMW.hoards.every(q => q.zone !== h.zone || !q.taken)) GMW.greed[h.zone] = 0; }
}
{ const base = worldTick; worldTick = function () { const out = base.apply(this, arguments); gmTick(); return out; }; }
Object.assign(window.__SF, { GMW, GM_LEVEL, GM_GREED, genGiltMaw, gmInteract, gmTake, gmTick, gmSpecies });
