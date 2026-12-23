/* ================= HOLLOWDEEP (v0.91): the mining dungeon under the Northern Ridge ================= /
   The first of the five sealed frontier mouths to open (plan: docs/design/DUNGEONS.md). Despair under the mountain: an abandoned mining
   deep, dark and wet. Three levels, each harder than the one above, each with more and better ore than the one above:
     1 · upper galleries  ratmen, lizardmen, one earth elemental. The miners' old camp by the stairs keeps a working forge and anvil.
     2 · drowned shafts   ogres, trolls, earth elementals, standing water.
     3 · the hollow heart earth elemental packs, trolls and ogres, and the Hollow Mother in the great cavern.
   Like the Sunken Bell, the levels are sealed 90×90 pockets of the one world map (out in the empty south-west sea, far from any land) and
   stairs move you there at once: no loading screen, no separate map, a save is still a spot on the map. Only existing creatures live here:
   the Hollow Mother is the earth elemental, scaled up, tinted with moss and given the boss flag. No Ludo art; props, ground and rock faces come
   from the Blender kit hollowdeep-v1 (src/envkit-art-hollowdeep.js, docs/art/ENVKIT_HOLLOWDEEP_V1.md), with procedural fallbacks.
   The layout comes from its own seeded stream (mulberry(4093)) and is generated after the rest of the world, so nothing outside the three
   pockets and the mouth's stair tile moves. Mining: every rock face in a level rolls from that level's table (SF.DUNGEON_ORE in
   src/rules.js), deeper is better. */
const HD = { site: null, rooms: {}, veins: {}, stairs: {} };
LEVELS.push(
  { id: 4, x0: 10, y0: 1420, dg: 'hollowdeep', zone: 'hd1', name: 'Hollowdeep 1', grade: 2 },
  { id: 5, x0: 110, y0: 1420, dg: 'hollowdeep', zone: 'hd2', name: 'Hollowdeep 2', grade: 3 },
  { id: 6, x0: 210, y0: 1420, dg: 'hollowdeep', zone: 'hd3', name: 'Hollowdeep 3', grade: 3 });
const HD_ZONES = { hd1: 'Hollowdeep · upper galleries', hd2: 'Hollowdeep · drowned shafts', hd3: 'Hollowdeep · the hollow heart' };
Object.assign(ZONE_NAME, HD_ZONES); for (const z in HD_ZONES) ZONE_MUSIC[z] = '04-the-empty-watch';
ANN_ZONE_NAME.site_hollowdeep = ZONE_NAME.site_hollowdeep = 'Hollowdeep · wilderness';   // the mouth is open now, no longer "sealed"
FRONT_SITES.find(s => s.id === 'hollowdeep').open = 1;
/* per level: rooms, creature mix (type, max, pack), how many rock faces, chest tier. Difficulty rises with depth. */
const HD_LEVEL = {
  hd1: { rooms: 10, veins: 8, chest: [0, 1], mix: [['ratman', 2, 2], ['ratman', 2, 2], ['lizardman', 2, 1], ['lizardman', 1, 1]], solo: ['earth_elemental', 1, 1] },
  hd2: { rooms: 10, veins: 10, chest: [1, 1], mix: [['ogre', 1, 1], ['troll', 1, 1], ['earth_elemental', 1, 1], ['lizardman', 2, 2]] },
  hd3: { rooms: 8, veins: 12, chest: [2, 2], mix: [['earth_elemental', 2, 2], ['earth_elemental', 2, 2], ['troll', 1, 1], ['ogre', 1, 1]] } };

/* the Hollow Mother: the earth elemental, scaled up and mossed over. Boss numbers sit between the Lich Lord (520) and the planned
   tier-4 boss (Shardfall tuning, docs/design/DUNGEONS.md); damage is written already doubled like every MON entry (_x2). */
MON.hollow_mother = Object.assign({}, MON.earth_elemental, {
  n: 'the Hollow Mother', size: 2.6, h: 175, artScale: 1.75, hp: 700, atk: 86, def: 82, dmg: [40, 56], reach: 2.4, tele: 1.3, rec: 2.0, speed: 2.4, aggro: 12, leash: 16,
  armor: 50, diff: 96, boss: 1, aoe: 2.8, aoeSnd: 'combat.warn', ward: 30, wardEvery: 24, ranged2: { dmg: [26, 36], range: 8, tele: 1.1 },
  deathOf: 'earth_elemental', tint: [.74, .96, .62, -6, .7], fallLine: 'The mountain lets out a long breath, and is still.',
  loot: { gold: [350, 600], ironbar: [6, 12], ore_verite: [2, 5], ore_valorite: [0, 3] },
  rare: [['plate_chest', .45], ['plate_leggings', .35], ['great_helm', .25], ['hammer', .3], ['pickaxe', .5]], _x2: 1 });
ECO.hollow_mother = Object.assign({}, ECO.earth_elemental, { grp: [1, 1], resp: 900, terr: 8, hear: 10, agg: 1, art: 'earth elemental sheet, scaled and moss-tinted (boss)', boss: true });
if (SF.SK && SF.SK.CREATURE_DIFF) SF.SK.CREATURE_DIFF.hollow_mother = 96;

/* procedural placeholder props for the mine (the Blender kit replaces them); the mine kit's own carts, timber and beams are reused */
const HDLMD = {
  fungus(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), h = hash(Math.floor(p.x * 7), Math.floor(p.y * 7));
    for (let i = 0; i < 5; i++) { const ox = ((h >>> (i * 3)) % 22) - 11, oy = ((h >>> (i * 3 + 1)) % 9) - 4, s = 2 + ((h >>> (i + 2)) % 4);
      g.fillStyle = '#d8d0b0'; g.fillRect(Math.round(X + ox - 1), Math.round(Y + oy - s * 2), 2, s * 2);
      g.fillStyle = `rgba(110,232,196,${(.7 + .3 * Math.sin(GT * 1.7 + i + p.x)).toFixed(2)})`; g.beginPath(); g.ellipse(X + ox, Y + oy - s * 2, s + 1.5, s * .7, 0, 0, 7); g.fill(); } },
  cage(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); annShadow(g, X, Y + 2, 16, 6); g.fillStyle = '#3a3634'; g.fillRect(X - 14, Y - 2, 28, 3); g.fillRect(X - 14, Y - 40, 28, 3);
    g.fillStyle = '#5c5854'; for (let k = 0; k < 7; k++) g.fillRect(X - 13 + k * 4, Y - 38, 2, 36); g.fillStyle = '#d8d0b8'; g.fillRect(X - 4, Y - 8, 8, 3); g.fillRect(X - 2, Y - 13, 5, 5); },
  puddle(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y); g.fillStyle = 'rgba(40,70,90,.55)'; g.beginPath(); g.ellipse(X, Y, 22, 9, 0, 0, 7); g.fill(); g.fillStyle = `rgba(160,200,220,${(.15 + .1 * Math.sin(GT * 2 + p.x)).toFixed(2)})`; g.fillRect(Math.round(X - 8), Math.round(Y - 2), 10, 1); },
  lamp(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)); g.fillStyle = '#4a3a28'; g.fillRect(X - 1, Y - 34, 3, 34); g.fillRect(X - 1, Y - 34, 10, 2); g.fillStyle = '#2a2420'; g.fillRect(X + 6, Y - 32, 6, 7); g.fillStyle = '#ffcf70'; g.fillRect(X + 7, Y - 31, 4, 4); } };
/* Blender kit hollowdeep-v1 (src/envkit-art-hollowdeep.js) where it has the piece; the procedural placeholder otherwise */
const HD_KIT = { ore_cart: 'hd_cart', cartwheel: 'hd_cart_tipped', beam: 'hd_beam_fallen', timber: 'hd_pick_rack', rack: 'hd_pick_rack', crates: 'hd_crates', ore_pile: 'hd_ore_pile',
  puddle: 'hd_puddle', fungus: ['hd_fungus_a', 'hd_fungus_b'], cage: 'hd_cage', bones: 'hd_bones', spoil: 'hd_spoil' };
function hdProp(kind, x, y, o) { o = o || {};
  if (kind === 'rails' && ENV_SPR.hd_rails_x) { for (let tx = Math.floor(x); tx <= Math.floor(o.extra.x1); tx++) { const p = place('hd_rails_x', tx + .5, y, { d: tx + y - .4 }); p.dun = 1; }   // one tile of track at a time, a loaded cart on it
    const cx = Math.floor(x + (o.extra.x1 - x) * .7) + .5; if (ENV_SPR.hd_cart) { const p = place('hd_cart', cx, y, { col: true }); p.dun = 1; } return; }
  let k = HD_KIT[kind]; if (Array.isArray(k)) k = k[hash(Math.floor(x * 3), Math.floor(y * 3)) % k.length];
  if (k && ENV_SPR[k]) { const p = place(k, x, y, { col: !!o.col && !!ENV_COL[k] }); p.dun = 1; return p; }
  const p = place('__lm', x, y, { d: x + y }); p.draw = HDLMD[kind] || MYNOC_LMD[kind] || FLMD[kind] || LMD[kind] || HDLMD.lamp; p.lm = kind; p.dun = 1; Object.assign(p, o.extra || {}); if (o.col) addCol(x - o.col, y - o.col, x + o.col, y + o.col); return p; }
/* drawing underground: the kit's wet cave floor and standing water, Blender rock faces (tinted to their metal once you have
   surveyed and identified them, spent when exhausted), the camp smelter and hanging lanterns. Falls back to the old tiles. */
const HD_FLOOR = new Set([T.CF, T.RK, T.LP, T.FG, T.AN, T.CH]);
const hdIn = (x, y) => { const L = levelOf(x, y); return !!L && L.dg === 'hollowdeep'; };
function dunGroundId(t, x, y) { if (!hdIn(x, y)) return null; const v = 1 + hash(x, y) % 4, id = t === T.SH ? 'ground_hd_floor_wet_' + v : HD_FLOOR.has(t) ? 'ground_hd_floor_' + v : null; return id && ENV_SPR[id] ? id : null; }
const HD_TINT = new Map(), HD_MASKI = {};
function hdTinted(id, metal) {
  const key = id + '#' + metal; if (HD_TINT.has(key)) return HD_TINT.get(key);
  const src = typeof ENV_MASK !== 'undefined' && ENV_MASK[id], s = ENV_SPR[id], im = s && ENVI[s[0]]; if (!src || !im) return null;
  let mk = HD_MASKI[id]; if (!mk) { mk = HD_MASKI[id] = new Image(); mk.src = src; } if (!mk.complete || !mk.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = s[3]; c.height = s[4]; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(mk, 0, 0); const M = g.getImageData(0, 0, s[3], s[4]).data; g.clearRect(0, 0, s[3], s[4]); g.drawImage(im, s[1], s[2], s[3], s[4], 0, 0, s[3], s[4]);
  const d = g.getImageData(0, 0, s[3], s[4]), A = d.data, col = SF.METAL[metal].col, Pc = [1, 3, 5].map(j => parseInt(col.slice(j, j + 2), 16)), ref = 140;   // the ore is painted as plain iron (luminance about 140)
  for (let i = 0; i < A.length; i += 4) { if (!A[i + 3] || !M[i]) continue; const wp = M[i] / 255, tt = (.299 * A[i] + .587 * A[i + 1] + .114 * A[i + 2]) / ref; for (let j = 0; j < 3; j++) A[i + j] = A[i + j] * (1 - wp) + bsTone(Pc[j], tt) * wp; }
  g.putImageData(d, 0, 0); HD_TINT.set(key, c); return c;
}
/* every dungeon draws its lamps, ore faces and chests with kit art; the lamp is the one its own kit has */
const DUN_LAMP = { bell: 'sb_lantern', liarskeep: 'kp_candelabra', giltmaw: 'gm_brazier', sorrowstone: 'sr_ghostlamp', wyrmhold: 'wh_brazier' };
function dunTall(g, t, x, y) {
  if (t !== T.RK && t !== T.FG && t !== T.LP && t !== T.CH) return false;
  const L = levelOf(x, y); if (!L) return false;
  let id = t === T.FG ? 'hd_forge' : t === T.LP ? DUN_LAMP[L.dg] || 'hd_lantern' : null, metal = null;
  if (t === T.CH) { const c = CHESTS.get(y * W + x); id = c && c.open ? 'gm_chest_broken' : 'chest_iron'; }
  if (t === T.RK) { const st = RES.get(y * W + x); if (st && st.n <= 0) id = 'hd_vein_spent'; else { id = ['hd_vein_a', 'hd_vein_b', 'hd_vein_c'][hash(x, y) % 3]; const sv = P && P.cx && P.cx.survey && surveyOf(x, y); if (sv && sv.id && sv.id !== 'iron') metal = sv.id; } }
  const s = ENV_SPR[id]; if (!s || !ENVI[s[0]]) return false;
  const tc = metal && hdTinted(id, metal); if (tc) { g.drawImage(tc, Math.round(SX(x + .5, y + .5) - s[5]), Math.round(SY(x + .5, y + .5) - s[6])); return true; }
  envDraw(g, id, x + .5, y + .5); return true;
}

function genHollowdeep() {   // chest traps roll on the game's R: give them a stream of their own, so the shared stream (and every seeded test) is untouched
  const R0 = R; R = mulberry(4111); try { hdGen(); } finally { R = R0; } hdArt();
}
function hdGen() {
  const r = mulberry(4093), pk = a => a[Math.floor(r() * a.length)], Ls = LEVELS.filter(L => L.dg === 'hollowdeep');
  HD.rooms = {}; HD.veins = {}; HD.stairs = {};
  // 1. rock, rooms (the boss cavern first, in the far corner of the hollow heart), floors, two-wide galleries between rooms and a few loops
  for (const L of Ls) {
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const C = HD_LEVEL[L.zone], R2 = []; let tries = 0;
    if (L.zone === 'hd3') { const bx = L.x0 + 60, by = L.y0 + 60; R2.push({ x: bx, y: by, w: 25, h: 23, cx: bx + 12, cy: by + 11, boss: true }); }
    while (R2.length < C.rooms + (L.zone === 'hd3' ? 1 : 0) && tries++ < 600) { const w = 8 + Math.floor(r() * 8), h = 7 + Math.floor(r() * 7), x = L.x0 + 4 + Math.floor(r() * (LV - w - 8)), y = L.y0 + 4 + Math.floor(r() * (LV - h - 8));
      if (R2.some(o => x < o.x + o.w + 3 && x + w + 3 > o.x && y < o.y + o.h + 3 && y + h + 3 > o.y)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    R2.sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0) || (a.cx + a.cy) - (b.cx + b.cy));   // the boss cavern is always last
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    const dig = (a, b) => { for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); };
    for (let i = 0; i < R2.length - 1; i++) dig(R2[i], R2[i + 1]);
    for (let i = 0; i + 3 < R2.length - 1; i += 3) dig(R2[i], R2[i + 3]);   // loops, so a level is not one long corridor
    HD.rooms[L.zone] = R2;
  }
  for (const L of Ls) for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) !== T.WL) { near = true; break; } if (!near) VOID[y * W + x] = 1; }
  // 2. stairs: the ridge mouth → upper galleries → drowned shafts → hollow heart
  const A = HD.rooms.hd1, B = HD.rooms.hd2, Cc = HD.rooms.hd3, st = (o, t) => { tSet(o.cx, o.cy, t); return [o.cx, o.cy]; };
  const link = (ax, ay, bx, by) => STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 }, dg: 'hollowdeep' });
  const s = HD.site = FRONT.sites.find(o => o.id === 'hollowdeep'); tSet(s.x, s.y, T.SD);
  const e1 = st(A[0], T.SU), d1 = st(A[A.length - 1], T.SD), u2 = st(B[0], T.SU), d2 = st(B[B.length - 1], T.SD), u3 = st(Cc[0], T.SU);
  link(s.x, s.y, e1[0], e1[1]); link(e1[0], e1[1], s.x, s.y); link(d1[0], d1[1], u2[0], u2[1]); link(u2[0], u2[1], d1[0], d1[1]); link(d2[0], d2[1], u3[0], u3[1]); link(u3[0], u3[1], d2[0], d2[1]);
  HD.stairs = { mouth: [s.x, s.y], e1, d1, u2, d2, u3 };
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  // 3. the miners' camp by the entrance: a working forge and anvil to smelt what you dig, timber, crates and a lamp; nothing spawns here
  { const o = A[0], fx = o.x + 2, fy = o.y + 1; tSet(fx, fy, T.FG); tSet(fx + 2, fy, T.AN); STATIONS.push({ k: 'forge', x: fx, y: fy, town: 'hollowdeep' }, { k: 'anvil', x: fx + 2, y: fy, town: 'hollowdeep' });
    hdProp('ore_pile', o.x + o.w - 2.5, o.y + 1.5); hdProp('crates', o.x + o.w - 2.5, o.y + o.h - 1.5, { col: .4 }); hdProp('rack', o.x + 1.5, o.y + o.h - 1.5); tSet(o.x + o.w - 2, o.y + 1 + Math.floor(o.h / 2), T.LP); }
  // 4. rock faces: on the walls of the rooms, never in a gallery mouth (the galleries meet a room on its centre row and column)
  const spots = (o) => { const out = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y, o.y + o.h - 1]) out.push([x, y]); for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (const x of [o.x, o.x + o.w - 1]) out.push([x, y]);
    return out.filter(([x, y]) => Math.abs(x - o.cx) > 2 && Math.abs(y - o.cy) > 2 && Math.abs(x - (o.cx + 1)) > 2 && Math.abs(y - (o.cy + 1)) > 2 && free(x, y)); };
  for (const L of Ls) { const R2 = HD.rooms[L.zone], C = HD_LEVEL[L.zone], V = HD.veins[L.zone] = [];
    const pool = R2.filter((o, i) => i > 0 && !o.boss); let guard = 0;
    while (V.length < C.veins && guard++ < 400) { const o = pk(pool), c = spots(o); if (!c.length) continue; const [x, y] = pk(c); if (V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 3)) continue; tSet(x, y, T.RK); V.push([x, y]); }
    const boss = R2.find(o => o.boss); if (boss) { let n = 0; for (const [x, y] of spots(boss)) { if (n >= 5) break; if (r() < .12 && !V.some(v => Math.abs(v[0] - x) + Math.abs(v[1] - y) < 4)) { tSet(x, y, T.RK); V.push([x, y]); n++; } } } }
  // 5. dressing by level: lamps, carts on rails and spoil up top; standing water and fallen beams in the shafts; fungus, cages and bones in the heart
  for (const L of Ls) { const R2 = HD.rooms[L.zone];
    R2.forEach((o, i) => { if (i === 0 && L.zone === 'hd1') return;
      if (free(o.x + 1, o.y + 1)) tSet(o.x + 1, o.y + 1, T.LP);
      const at = () => { for (let k = 0; k < 12; k++) { const x = o.x + 1 + Math.floor(r() * (o.w - 2)), y = o.y + 1 + Math.floor(r() * (o.h - 2)); if (free(x, y) && Math.abs(x - o.cx) > 1 && Math.abs(y - o.cy) > 1) return [x + .5, y + .5]; } return null; };
      if (L.zone === 'hd1') { if (r() < .5) { const y = o.y + o.h - 2.5; hdProp('rails', o.x + 1.5, y, { extra: { x1: o.x + o.w - 2.5, y1: y } }); } else { const q = at(); if (q) hdProp('ore_cart', q[0], q[1], { col: .4 }); }
        const q = at(); if (q) hdProp(pk(['timber', 'cartwheel', 'beam']), q[0], q[1]); }
      if (L.zone === 'hd2') { if (r() < .55) { const px = o.x + 2 + Math.floor(r() * (o.w - 4)), py = o.y + 2 + Math.floor(r() * (o.h - 4)), rx = 2 + r() * 2.5, ry = 1.5 + r() * 2;
          for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (Math.hypot((x - px) / rx, (y - py) / ry) < 1 && free(x, y)) tSet(x, y, T.SH); }   // standing water: wade through it, nothing drowns the way
        for (let k = 0; k < 2; k++) { const q = at(); if (q) hdProp(k ? 'puddle' : 'beam', q[0], q[1]); } }
      if (L.zone === 'hd3') { const n = o.boss ? 7 : 2; for (let k = 0; k < n; k++) { const q = at(); if (q) { hdProp('fungus', q[0], q[1]); LIGHTS.push({ x: Math.floor(q[0]), y: Math.floor(q[1]), r: 3 }); } }
        if (!o.boss && r() < .4) { const q = at(); if (q) hdProp('cage', q[0], q[1], { col: .45 }); } else if (!o.boss) { const q = at(); if (q) hdProp('bones', q[0], q[1]); } }
    }); }
  // 6. creatures and chests (the Sunken Bell's spawner and chest rules); creatures never spawn in the entrance camp or on a stair
  const mk = (o, [type, max, pack], extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.max(1, Math.min(o.w, o.h) / 2 - 1), max, pack: pack || 1, n: 0, next: 0, dg: 'hollowdeep' }, extra || {}));
  const chest = (o, tier) => placeChest(o.x + 2, o.y + o.h - 2, tier);
  for (const L of Ls) { const R2 = HD.rooms[L.zone], C = HD_LEVEL[L.zone], mid = Math.floor(R2.length / 2);
    R2.forEach((o, i) => { if (i === 0) return;
      if (o.boss) { mk(o, ['hollow_mother', 1, 1], { r: 1, delay: 600, boss: true }); placeChest(o.x + 2, o.y + 2, 2); placeChest(o.x + o.w - 3, o.y + 2, 2); return; }
      mk(o, C.solo && i === mid ? C.solo : C.mix[(i - 1) % C.mix.length]); if (r() < .5) chest(o, C.chest[i % 2]); }); }   // the mix in turn, so every level gets all of its creatures
  /* more mine dressing, after the creatures and chests so nothing else moves (own stream): carts, timbers, crates, ore, spoil and picks up top; water, beams and
     spoil in the shafts; fungus, cages, bones and rubble in the heart. Kit pieces only (hollowdeep-v1, keep-v1). */
  const HD_EXTRA = { hd1: [['hd_ore_pile', 3], ['hd_crates', 3], ['hd_spoil', 3], ['hd_pick_rack', 2], ['hd_beam_fallen', 2], ['hd_cart', 1], ['hd_timber_set', 1], ['hd_bones', 1], ['hd_support', 3], ['hd_winch', 1], ['hd_stalagmites', 1], ['hd_miner_remains', 1], ['hd_crusher', 1]],
    hd2: [['hd_puddle', 3], ['hd_beam_fallen', 3], ['hd_spoil', 3], ['hd_ore_pile', 2], ['hd_bones', 2], ['hd_fungus_b', 2], ['hd_crates', 1], ['hd_cart_tipped', 1], ['hd_stalagmites', 3], ['hd_support', 2], ['hd_miner_remains', 2], ['hd_winch', 1], ['hd_crystals', 1], ['hd_crusher', 2]],
    hd3: [['hd_fungus_a', 3], ['hd_fungus_b', 3], ['hd_bones', 3], ['hd_cage', 2], ['hd_spoil', 2], ['kp_rubble', 2], ['hd_puddle', 2], ['hd_ore_pile', 1], ['hd_crystals', 3], ['hd_stalagmites', 3], ['hd_miner_remains', 2], ['hd_crusher', 2]] };
  for (const L of Ls) dunDress(HD.rooms[L.zone], L.zone, 4241 + L.id, HD_EXTRA[L.zone], L.zone === 'hd1' ? 5 : 7, [['hd_fungus_a', 4], ['hd_fungus_b', 3], ['hd_bones', 3], ['hd_cage', 2], ['hd_spoil', 2], ['hd_ore_pile', 2], ['hd_crystals', 3], ['hd_stalagmites', 3], ['hd_support', 2], ['hd_crusher', 2]]);
}
/* the Hollow Mother's art: the earth elemental's sheet, recoloured once it has decoded (a masked sheet would share the base, like Bestiary 2.0) */
let hdArtTimer = 0;
function hdArt() {
  const id = 'hollow_mother', a = 'earth_elemental', d = MON[id]; if (BSI[id] || BALIAS[id]) return;
  try {
    if (BESTIARY.src[a] && BESTIARY.mask && BESTIARY.mask[a] && BMOB[a]) { BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: d.n, variants: [{ id: 'natural' }, { id, primary: '#5e7a44' }] }); d.bsVari = 1; return; }
    if (BESTIARY.src[a]) { if (BSI[a]) { BSI[id] = b2TintSheet(BSI[a], d.tint); BSR[id] = bsRows(BSI[id]); BSL[id] = 1; return; } bsLoad(a); }
    else if (MON_SHEETS[a]) { if (!MON_SHEETS[id]) MON_SHEETS[id] = MON_SHEETS[a]; if (MSI[a]) { MSI[id] = b2TintSheet(MSI[a], d.tint); return; } }
    else return;
  } catch (err) { console.warn('hollowdeep: could not recolour the Hollow Mother', err); return; }
  if (!hdArtTimer) hdArtTimer = setTimeout(() => { hdArtTimer = 0; hdArt(); }, 400);
}
Object.assign(window.__SF, { HD, HD_LEVEL, levelOf, genHollowdeep, frontierCanInteract, dunGroundId, dunTall, hdTinted });
