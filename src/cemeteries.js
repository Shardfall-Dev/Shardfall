/* ================= TOWN CEMETERIES (v0.92): every town has a graveyard of restless dead, outside its guard zone =================
   Owner's rule (2026-11-29): every city has a cemetery with classic undead (skeletons, skeletal knights, ghouls, zombies and,
   now and then, a stronger lich), close to town but outside the guards' protection: the first place a new character goes for
   loot and practice. Each cemetery is data (CEMETERIES, global coordinates after the Anniabreen stretch): a fenced rectangle,
   a two-tile gate, the path to town, rows of graves, a crypt and a dead oak. genCemeteries carves it into the map (fence =
   T.FN, headstones = T.GV, grave plots and paths = T.DI, so the shared collision and the server see it like any fence or
   grave) and refuses ground that is protected, water or built on (CEM_LOG says what it did; tests/cemetery-smoke checks it).
   Art: the cemetery kit (assets/art/envkit/cemetery-v1, rendered in Blender by tools/envkit/kit_blender.py --kit cemetery-v1):
   wrought-iron fence runs, posts and gate arch, eight headstones, grave mounds, an open grave, bones and skulls, a crypt and
   a dead oak. CEMK marks cemetery tiles so the fence and headstones draw with that kit (cemTall, called from envTall).
   Spawns (cemPopulate, from ecoGenerate after Bestiary 2.0): region 'cemetery:<id>', kind 'graveyard'. More dead rise at
   night and sink again at dawn (nightMax, src/ecology.js); the skeletal knight walks only at night and the lich is a rare
   night visitor (one at most, CEM_LICH_DELAY s between risings). Loot: the creature's own table plus CEM_LOOT, a small
   chance of bone armour, a plain weapon, bandages and garlic (offline; the online server keeps the creature's own table).
   Abeerdoom's cemetery is built with the capital (same kit, same spawn table: CEM_SPAWNS). */
const CEMETERIES = [
  // id, town, name, fence rectangle [x0, y0, x1, y1], gate: side + first tile along that side, path: waypoints from the gate to town
  { id: 'quay', town: 'quay', n: 'Quayside Cemetery', box: [91, 222, 110, 244], gate: ['E', 232], path: [[111, 232], [116, 232]], crypt: 'NW', tree: [107, 226] },
  { id: 'mynoc', town: 'mynoc', n: 'Mynoc Cemetery', box: [1268, 300, 1300, 328], gate: ['E', 313], path: [[1301, 313], [1326, 313]], crypt: 'NW', tree: [1296, 304] },
  { id: 'vespar', town: 'vespar', n: 'Vespar Cemetery', box: [1735, 714, 1767, 742], gate: ['E', 727], path: [[1768, 727], [1782, 727]], crypt: 'NW', tree: [1763, 738] },
  { id: 'skara', town: 'skara', n: 'Brackenwold Cemetery', box: [892, 746, 922, 774], gate: ['S', 906], path: [[906, 775], [906, 782]], crypt: 'NE', tree: [896, 750] },
  { id: 'moonglen', town: 'moonglen', n: 'Moonglen Cemetery', box: [2214, 700, 2246, 728], gate: ['E', 713], path: [[2247, 713], [2267, 713]], crypt: 'NW', tree: [2242, 704] }];
// the undead of a town cemetery: [type, day cap, night cap, pack]; the lich is separate (rare)
const CEM_SPAWNS = [['skeleton', 2, 4, 1], ['zombie', 1, 2, 1], ['ghoul', 1, 2, 1], ['skeletal_knight', 0, 1, 1]];   // by day four easy dead; at night more, and a knight
const CEM_LICH_DELAY = 1500;   // game seconds between a lich's risings at one cemetery (it rises only at night and sinks at dawn)
// first loot: extra chances on a cemetery kill, on top of the creature's own table. [item, chance, min, max]
const CEM_LOOT = {
  skeleton: [['bone_helm', .04], ['bone_gloves', .04], ['bone_arms', .03], ['bone_legs', .03], ['dagger', .03], ['club', .03], ['garlic', .25, 1, 2], ['bandage', .2, 1, 3]],
  zombie: [['bandage', .25, 1, 3], ['garlic', .25, 1, 2], ['club', .04], ['knife', .04]],
  ghoul: [['bandage', .3, 1, 4], ['nightshade', .3, 1, 2], ['bone_gloves', .05], ['mace', .04]],
  skeletal_knight: [['bone_chest', .12], ['bone_legs', .15], ['bone_arms', .15], ['bone_helm', .15], ['broadsword', .1], ['mace', .1], ['bandage', .4, 2, 5]],
  lich: [['black_pearl', .8, 2, 5], ['nightshade', .8, 2, 5], ['garlic', .8, 2, 5], ['bone_chest', .3]] };
let CEMK = null;   // W×H, 1 = a cemetery tile (fence and headstones draw with the cemetery kit); made by genCemeteries
const CEM_LOG = [];
const CEM_NATURAL = () => [T.G, T.TR, T.MR, T.RB, T.HB, T.DI, T.RK];   // open ground the yard may replace (trees, shrubs and boulders are cleared)
for (const c of CEMETERIES) if (c.town !== 'quay') {   // the Quay's lies in the Saltmarsh slice (zoneAt, src/game.js)
  ANN_ZONE_NAME['cem_' + c.id] = c.n + ' · wilderness'; ANN_ZONE_MUSIC['cem_' + c.id] = '04-the-empty-watch'; }
const cemAt = (x, y) => { for (const c of CEMETERIES) { const b = c.box; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return c; } return null; };
const cemZoneAt = (x, y) => { const c = cemAt(x, y); return c ? 'cem_' + c.id : null; };
function genCemeteries() {
  const nat = CEM_NATURAL(); CEMK = new Uint8Array(W * H);
  for (const c of CEMETERIES) {
    const [x0, y0, x1, y1] = c.box, bad = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (protAt(x, y)) bad.push('protected ' + x + ',' + y); else if (!nat.includes(tAt(x, y))) bad.push('tile ' + tAt(x, y) + ' at ' + x + ',' + y); }
    if (bad.length) { CEM_LOG.push({ id: c.id, ok: false, bad: bad.slice(0, 6), n: bad.length }); console.warn('cemetery ' + c.id + ' not built:', bad.slice(0, 6)); continue; }
    const [side, g0] = c.gate, gate = new Set();
    for (const k of [g0, g0 + 1]) gate.add(side === 'E' ? x1 + ',' + k : side === 'W' ? x0 + ',' + k : side === 'S' ? k + ',' + y1 : k + ',' + y0);
    // ground: grass inside, the fence round it, a dirt aisle from the gate across the yard
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === y0 || y === y1; CEMK[y * W + x] = 1;
      if (edge) tSet(x, y, gate.has(x + ',' + y) ? T.DI : T.FN); else tSet(x, y, T.G);
    }
    const ew = side === 'E' || side === 'W', aisle = (x, y) => ew ? (y === g0 || y === g0 + 1) : (x === g0 || x === g0 + 1);
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) if (aisle(x, y)) tSet(x, y, T.DI);
    // the crypt (3 x 3 tiles) in a back corner, clear of the aisle
    // two crypts: one in the named back corner, a second in the far corner on the other side (yards 24+ tiles across)
    const crs = [c.crypt === 'NE' ? [x1 - 4, y0 + 2] : [x0 + 2, y0 + 2]];
    if (x1 - x0 >= 24 && y1 - y0 >= 24) crs.push(c.crypt === 'NE' ? [x0 + 2, y0 + 2] : [x0 + 2, y1 - 4]);
    const inCrypt = (x, y) => crs.some(cr => x >= cr[0] - 1 && x <= cr[0] + 3 && y >= cr[1] - 1 && y <= cr[1] + 3);
    for (const cr of crs) kitProp('crypt_stone', cr[0] + 1.5, cr[1] + 1.5);
    const tr = c.tree; kitProp(['tree_dead_oak', 'tree_ndead_b', 'tree_ndead_a'].filter(id => ENV_SPR[id])[hash(tr[0], tr[1]) % (ENV_SPR.tree_ndead_a ? 3 : 1)], tr[0] + .5, tr[1] + .5);
    const nearTree = (x, y) => Math.abs(x - tr[0]) <= 1 && Math.abs(y - tr[1]) <= 3;
    // graves in rows: a headstone at the head (north) and two tiles of turned earth below it; every row leaves a walk
    let graves = 0;
    for (let gy = y0 + 2; gy + 2 <= y1 - 2; gy += 4) for (let gx = x0 + 2; gx <= x1 - 2; gx += 2) {
      if ([0, 1, 2].some(k => aisle(gx, gy + k) || aisle(gx - 1, gy + k) || inCrypt(gx, gy + k) || nearTree(gx, gy + k))) continue;
      const h = hash(gx * 3 + 1, gy * 5 + 2);
      if (h % 12 === 0) continue;   // gaps in the rows
      tSet(gx, gy, T.GV); tSet(gx, gy + 1, T.DI); tSet(gx, gy + 2, T.DI); graves++;
      place(h % 6 === 0 ? 'grave_open_z' : h % 4 === 1 ? 'grave_bones_z' : 'grave_mound_z', gx + .5, gy + 2, { d: gx + gy + 1.2 });
    }
    // bones and skulls on the grass
    let bones = 0;
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) { const h = hash(x * 7 + 3, y * 11 + 5); if (tAt(x, y) !== T.G || inCrypt(x, y) || h % 13) continue;
      place(['bones_1', 'bones_2', 'bones_skulls', 'bones_1', 'bones_skeleton'][(h >> 5) % 5], x + .5, y + .5); bones++; }
    // gate arch over the opening, and the path to town (natural ground only, never through a wall, water or a fence)
    if (ew) place('gate_iron_z', (side === 'E' ? x1 : x0) + .5, g0, { d: (side === 'E' ? x1 : x0) + g0 + 1.6 });
    else place('gate_iron_x', g0, (side === 'S' ? y1 : y0) + .5, { d: g0 + (side === 'S' ? y1 : y0) + 1.6 });
    let px = c.path[0][0], py = c.path[0][1];
    for (const [tx, ty] of c.path.slice(1)) while (px !== tx || py !== ty) { px += Math.sign(tx - px); py += Math.sign(ty - py);
      for (const [ox, oy] of ew ? [[0, 0], [0, 1]] : [[0, 0], [1, 0]]) { const t = tAt(px + ox, py + oy); if (nat.includes(t) && t !== T.DI) tSet(px + ox, py + oy, T.DI); } }
    for (const k of [c.path[0]]) for (const [ox, oy] of ew ? [[0, 0], [0, 1]] : [[0, 0], [1, 0]]) if (nat.includes(tAt(k[0] + ox, k[1] + oy))) tSet(k[0] + ox, k[1] + oy, T.DI);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; c.x = cx; c.y = cy;
    if (x0 >= SW || y0 >= SW) { ANN.zones.push({ id: 'cem_' + c.id, x0, y0, x1, y1 }); ANN.labels.push({ n: c.n, x: cx, y: y0 - 2, minor: true }); }
    CEM_LOG.push({ id: c.id, ok: true, graves, bones });
  }
}
/* spawners: one region per cemetery; the dead spawn inside the fence (ecoSpot keeps them off the headstones, fence and paths) */
function cemPopulate() {
  for (const c of CEMETERIES) {
    if (!CEM_LOG.some(l => l.id === c.id && l.ok)) continue;
    const region = 'cemetery:' + c.id, b = c.box, r = Math.min(b[2] - b[0], b[3] - b[1]) / 2 - 2;
    ECOS.regions.set(region, { id: region, kind: 'graveyard', name: c.n, x: c.x, y: c.y });
    for (const [type, max, nightMax, pack] of CEM_SPAWNS) if (MON[type]) SPAWNS.push({ type, x: c.x + .5, y: c.y + .5, r, max, nightMax, pack, n: 0, next: 0, region, cem: c.id, eco: 1 });
    if (MON.lich) SPAWNS.push({ type: 'lich', x: c.x + .5, y: c.y + .5, r: r * .6, max: 0, nightMax: 1, n: 0, next: 0, region, cem: c.id, delay: CEM_LICH_DELAY, rare: 1 });
  }
}
/* a cemetery kill's extra loot (killMon) */
function cemLoot(cont, m) {
  const L = m.sp && m.sp.cem && CEM_LOOT[m.type]; if (!L) return;
  for (const [id, ch, a, b] of L) if (SF.ITEMS[id] && R() < ch) cont.items.push(lootItem(id, a ? rnd(a, b) : 1, a ? 100 : rnd(45, 85)));
  if (m.type === 'lich') cont.items.push(magicLoot(lootItem(R() < .5 ? 'broadsword' : 'mace', 1, rnd(70, 100)), 3, 1));   // a lich always leaves one enchanted weapon (chance 1: never plain, whatever the dice)
}
/* drawing: the cemetery kit replaces the generic fence and the procedural headstone on cemetery tiles */
function cemTall(g, t, x, y) {
  if (!CEMK || !CEMK[y * W + x]) return false;
  if (t === T.GV) { envDraw(g, 'grave_stone_' + (1 + hash(x, y) % 8), x + .5, y + .5); return true; }
  if (t === T.FN) {
    const l = tAt(x - 1, y) === T.FN, r = tAt(x + 1, y) === T.FN, u = tAt(x, y - 1) === T.FN, d = tAt(x, y + 1) === T.FN, cx = x + .5, cy = y + .5;
    if (r) envDraw(g, 'fence_iron_x', cx, cy);   // each tile draws the run to its east and south neighbours' centres, so every link is drawn once
    if (d) envDraw(g, 'fence_iron_z', cx, cy);
    if ((l || r) && (u || d) || (l + r + u + d) < 2 || hash(x, y) % 4 === 0) envDraw(g, 'fence_iron_post', cx, cy);   // corners, ends (the gate) and every few tiles
    return true;
  }
  return false;
}
