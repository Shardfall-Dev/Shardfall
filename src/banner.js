/* ================= THE BANNER WAR in the world (BW-02): strongholds, banner stones and town standards ================= /
   docs/design/BANNER_WAR.md §6. The war itself is fought online (server/src/world/banner.ts, the rules in shared/banner.js, SF_BANNER);
   this file puts its places into the one world map, the same offline and online, so the export (tools/export-world.py) carries them:
     · Oathwatch, the Crown's Oath's royal hill fort, in the wild land between Skara Bryn and Mynoc (1144, 604);
     · Scarlet Spire, the Scarlet Pact's ruined tower fort, south-west of Vespar by the southern shore (1584, 990);
       both more than 600 m from Abeerdoom's gates (outside the starter grounds), off the roads and away from the dungeon mouths;
     · in each: the side's banner stone (where one swears or resigns) and the side's standard plinth (where a stolen standard turns, BW-06);
     · a town standard on a stone pedestal by the shrine of Mynoc, Vespar, Brackenwold and Moonglen (never Abeerdoom, never the old
       starter island).
   Placed last of all (after the storeys), on its own seeded stream (mulberry(8209) for the Spire's ruin): no older tile, spawner, prop or
   creature moves. The forts stand where no spawner's centre falls inside the walls (the wilds still roam round and through them: a
   stronghold is not guarded). Art: the castle stone wall set (T.CW, abWallTile) and Abeerdoom's towers for Oathwatch, the ruined tower and
   broken walls for the Spire; the stones, plinths, pedestals and flags are drawn here in the side's colours. No Ludo, no new sprites.
   Offline the stone says the war is fought online; online (src/online.js owBannerOpen) it opens the banner stone's window. */
const BW = { forts: [], stones: [], plinths: [], pedestals: [], flags: [], fallen: [] };
const BW_SITES = [
  { side: 'oath', n: 'Oathwatch', cx: 1144, cy: 604, half: 13, ruin: false },
  { side: 'pact', n: 'Scarlet Spire', cx: 1584, cy: 990, half: 13, ruin: true } ];
const BW_TOWNS = [['mynoc', 'Mynoc'], ['vespar', 'Vespar'], ['skara', 'Brackenwold'], ['moonglen', 'Moonglen']];
const BW_COL = { oath: ['#2a4fa8', '#d8b03a', '#1a3270'], pact: ['#b01e24', '#141010', '#6e1014'], town: ['#d8ccb0', '#6a5a3a', '#9a8a6a'] };
function genStrongholds() {
  BW.forts.length = BW.stones.length = BW.plinths.length = BW.pedestals.length = BW.flags.length = 0;
  for (const s of BW_SITES) bwFort(s);
  for (const [id, n] of BW_TOWNS) bwPedestal(id, n);
}
function bwLm(kind, x, y, o) { o = o || {}; const p = place('__lm', x, y, { d: x + y }); p.draw = LMD[kind] || FLMD[kind]; p.lm = kind; Object.assign(p, o.extra || {}); if (o.col) addCol(x - o.col, y - o.col, x + o.col, y + o.col); return p; }
function bwFort(s) {
  const { cx, cy, half: h } = s, x0 = cx - h, y0 = cy - h, x1 = cx + h, y1 = cy + h, r = mulberry(8209 + (s.ruin ? 1 : 0));
  // the ground: trees and stones cleared round the walls, a trodden yard inside
  for (let y = y0 - 4; y <= y1 + 4; y++) for (let x = x0 - 4; x <= x1 + 4; x++) { const t = tAt(x, y); if (t === T.TR || t === T.MR || t === T.RK) tSet(x, y, T.G); }
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) tSet(x, y, s.ruin && r() < .35 ? T.G : T.DI);
  // the walls (castle stone), a gate of three on the south side; the Spire's are broken in places (never at a corner or by the gate)
  const gate = x => x >= cx - 1 && x <= cx + 1;
  for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) { if (y === y1 && gate(x)) { tSet(x, y, T.DI); continue; } tSet(x, y, T.CW); }
  for (let y = y0 + 1; y < y1; y++) for (const x of [x0, x1]) tSet(x, y, T.CW);
  if (s.ruin) for (let k = 0; k < 6; k++) {   // breaches: a short run of wall fallen to rubble
    const side = Math.floor(r() * 4), at = 4 + Math.floor(r() * (2 * h - 8)), len = 1 + Math.floor(r() * 2);
    for (let i = 0; i < len; i++) { const [x, y] = side === 0 ? [x0 + at + i, y0] : side === 1 ? [x1, y0 + at + i] : side === 2 ? [x0, y0 + at + i] : [x0 + at + i, y1]; if (!(y === y1 && Math.abs(x - cx) <= 3)) tSet(x, y, T.WL); }
  }
  // corner towers
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) bwLm(s.ruin ? 'bw_stump' : 'ab_tower', x + .5, y + .5, { extra: { small: 1 } });
  // the keep (Oathwatch: a stone hall; the Spire: the ruined tower itself)
  if (!s.ruin) kitBuilding(cx - 5, y0 + 3, 10, 6, 'S', 'stone', 'bw_keep');
  else { for (let y = y0 + 3; y <= y0 + 6; y++) for (let x = cx - 2; x <= cx + 1; x++) tSet(x, y, T.DI); bwLm('tower', cx, y0 + 5, { col: 1.6 }); }
  // the banner stone in the yard, the standard plinth beside it, the side's flags by the gate and over the keep
  const stone = { side: s.side, x: cx + .5, y: cy + 2.5, sect: 0, fort: s.n }, plinth = { side: s.side, x: cx + 6.5, y: cy + 4.5, sect: 0, fort: s.n };
  bwLm('bw_stone', stone.x, stone.y, { col: .45, extra: { side: s.side } }); Object.defineProperty(plinth, 'lm', { value: bwLm('bw_plinth', plinth.x, plinth.y, { col: .7, extra: { side: s.side } }), enumerable: false });
  for (const [fx, fy] of [[cx - 2.5, y1 + 1.5], [cx + 3.5, y1 + 1.5], [cx - 6.5, y0 + 2.5], [cx + 7.5, y0 + 2.5]]) { bwLm('bw_flag', fx, fy, { col: .15, extra: { side: s.side } }); BW.flags.push([fx, fy]); }
  for (const [lx, ly] of [[cx - 4, cy + 2], [cx + 4, cy + 8]]) if (tAt(lx, ly) === T.DI || tAt(lx, ly) === T.G) tSet(lx, ly, T.LP);
  if (s.ruin) { tSet(cx - 6, cy + 6, T.FP); LIGHTS.push({ x: cx - 6, y: cy + 6, r: 6 }); bwLm('bones', cx - 8.5, cy + 3.5); bwLm('totem', cx + 9.5, cy - 4.5); }
  // a dirt track from the gate to the nearest road, and a sign
  const road = bwNearestRoad(cx, y1 + 2, 140);
  if (road) for (const [x, y] of lpath(cx, y1 + 1, road[0], road[1])) for (const ox of [0, 1]) { const t = tAt(x + ox, y); if (t === T.G || t === T.TR || t === T.MR) tSet(x + ox, y, T.DI); }
  bwLm('sign', cx - 3.5, y1 + 3.5, { col: .12 });
  ANN.signs.push({ x: cx - 3.5, y: y1 + 3.5, lines: [s.n, s.side === 'oath' ? "Stronghold of the Crown's Oath" : 'Stronghold of the Scarlet Pact', 'No town guard keeps this ground'] });
  ANN.labels.push({ n: s.n, x: cx, y: cy - h - 3 });
  BW.forts.push({ side: s.side, n: s.n, x0, y0, x1, y1, cx, cy, gate: [cx + .5, y1 + .5] }); BW.stones.push(stone); BW.plinths.push(plinth);
}
/* the nearest road tile within `R` (a spiral of rings), or null */
function bwNearestRoad(x, y, R) { for (let d = 1; d <= R; d++) for (let k = -d; k <= d; k++) for (const [a, b] of [[x + k, y - d], [x + k, y + d], [x - d, y + k], [x + d, y + k]]) { const t = tAt(a, b); if (t === T.RD || t === T.BR) return [a, b]; } return null; }
/* a town's standard: a stone pedestal by the shrine, on the first free spot (rings 4 to 16 m out; one can walk round it) */
function bwPedestal(id, n) {
  const s = SHRINES.find(o => o.id === id); if (!s) return;
  const free = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = tAt(x + dx, y + dy); if (BLK[t] || t === T.WA || t === T.SH || t === T.AK || t === T.LP || DOORK.has((y + dy) * W + x + dx) || ECOL.has((y + dy) * W + x + dx) || !canStand({ kind: 'player' }, x + dx + .5, y + dy + .5)) return false; }
    if (insideBuild(x + .5, y + .5)) return false; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (!canStand({ kind: 'player' }, x + .5 + Math.cos(a) * 1.6, y + .5 + Math.sin(a) * 1.6)) return false; } return true; };
  for (let d = 4; d <= 16; d++) for (let k = 0; k < 8 * d; k++) { const a = k / (8 * d) * Math.PI * 2, x = Math.round(s.x + Math.cos(a) * d), y = Math.round(s.y + Math.sin(a) * d);
    if (!free(x, y)) continue;
    const p = { town: id, n, x: x + .5, y: y + .5, sect: 0 }; Object.defineProperty(p, 'lm', { value: bwLm('bw_pedestal', p.x, p.y, { col: .4, extra: { town: id } }), enumerable: false }); BW.pedestals.push(p); return; }
}
/* what the server needs (resources.json banner): the stones (swearing), the plinths and the pedestals (BW-06), the forts' walls */
function bwExport() {
  const r1 = v => Math.round(v * 10) / 10;
  return { stones: BW.stones.map(s => ({ side: s.side, x: r1(s.x), y: r1(s.y), sect: s.sect })), plinths: BW.plinths.map(s => ({ side: s.side, x: r1(s.x), y: r1(s.y), sect: s.sect })),
    pedestals: BW.pedestals.map(p => ({ town: p.town, x: r1(p.x), y: r1(p.y), sect: p.sect })), forts: BW.forts.map(f => ({ side: f.side, n: f.n, box: [f.x0, f.y0, f.x1, f.y1], gate: f.gate })) };
}
/* BW-06, online: where the four standards are (combat { k: 'standards', list } from the server). A pedestal shows its standard in
   the holder's colours, or stands bare while it is away; a plinth shows the standards turning on it; a fallen standard lies on the
   ground where its bearer died. Offline nothing calls this: every pedestal keeps its standard. */
function bwStandards(list) {
  if (!Array.isArray(list)) return;
  const at = {}; for (const s of list) if (s && typeof s.town === 'string') at[s.town] = s;
  for (const p of BW.pedestals) { const s = at[p.town], lm = p.lm; if (!lm) continue; lm.holder = s && (s.holder === 'oath' || s.holder === 'pact') ? s.holder : null; lm.empty = !!s && s.state !== 'home'; }
  for (const p of BW.plinths) { const lm = p.lm; if (!lm) continue; lm.stds = list.filter(s => s && s.state === 'plinth' && s.plinth === p.side).map(s => ({ town: s.town, turned: !!s.turned })).slice(0, 4); }
  for (const f of BW.fallen) { const a = PIECES.get(f.k); if (a) { const i = a.indexOf(f.p); if (i >= 0) a.splice(i, 1); } }   // the ones that lay here before
  BW.fallen.length = 0;
  for (const s of list) if (s && s.state === 'ground' && Number.isFinite(s.x) && Number.isFinite(s.y) && s.x >= 0 && s.y >= 0 && s.x < W && s.y < H) {
    const p = bwLm('bw_fallen', s.x, s.y, { extra: { town: s.town } }); BW.fallen.push({ p, k: Math.floor(s.y) * W + Math.floor(s.x), town: s.town, x: s.x, y: s.y, sect: s.sect | 0 }); }
}
/* BW-08b, online: the side traps this character can see (combat { k: 'btraps' }): a small plate on the ground in the side's colour,
   its kind in the teeth (saw, spikes, a gas pot, a powder keg). Offline nothing calls this. */
BW.traps = [];
function bwTraps(list) {
  if (!Array.isArray(list)) return;
  for (const f of BW.traps) { const a = PIECES.get(f.k); if (a) { const i = a.indexOf(f.p); if (i >= 0) a.splice(i, 1); } }
  BW.traps.length = 0;
  for (const t of list) if (t && Number.isFinite(t.x) && Number.isFinite(t.y) && t.x >= 0 && t.y >= 0 && t.x < W && t.y < H) {
    const p = bwLm('bw_trap', t.x, t.y, { extra: { kind: t.kind, side: t.side } }); BW.traps.push({ p, k: Math.floor(t.y) * W + Math.floor(t.x) }); }
}
/* the place of a standard beside you (online): its pedestal, a plinth, or where it lies; { town?, side?, x, y, kind } */
function bwNearStd(rr) {
  if (!P) return null; let best = null, bd = rr;
  const at = (o, kind) => { const d = Math.hypot(o.x - P.x, o.y - P.y); if (d <= bd) { bd = d; best = Object.assign({ kind }, o); } };
  for (const p of BW.pedestals) at(p, 'pedestal'); for (const p of BW.plinths) at(p, 'plinth'); for (const f of BW.fallen) at(f, 'ground');
  return best;
}
/* a bearer's standard over the shoulder, and a purple glow at its feet (drawn after the body) */
function bwCarryDraw(g, x, y, holder) {
  const c = BW_COL[holder] || ['#7a4fb0', '#e8d9a0', '#3e2766'], s = Math.sin(GT * 3.1 + x * .05) * 3;   // an unheld town's standard: the purple of a stolen banner
  g.save(); g.globalAlpha = .6; g.strokeStyle = '#b070ff'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, 18, 8.5, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
  g.strokeStyle = '#2a1c10'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 10, y - 14); g.lineTo(x + 9, y - 128); g.stroke();
  g.strokeStyle = '#7a5530'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 10, y - 14); g.lineTo(x + 9, y - 128); g.stroke();
  g.fillStyle = '#e0bc50'; g.beginPath(); g.arc(x + 9, y - 130, 4, 0, 7); g.fill();
  const fl = [[x + 8, y - 122], [x + 44, y - 116 + s], [x + 41, y - 70 + s], [x + 26, y - 78 + s * .7], [x + 6, y - 70]];
  g.strokeStyle = 'rgba(10,6,4,.85)'; g.lineWidth = 2; g.beginPath(); fl.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.stroke();
  annPoly(g, c[0], fl); g.fillStyle = c[1]; g.fillRect(x + 12, y - 108 + s * .5, 24, 3); g.fillRect(x + 12, y - 96 + s * .5, 18, 3); g.fillRect(x + 20, y - 104 + s * .5, 6, 10);
  g.restore();
}
/* the banner stone (or standard) beside you */
const bwNearStone = rr => P ? BW.stones.find(s => Math.hypot(s.x - P.x, s.y - P.y) <= rr) : null;
const bwNearPedestal = rr => P ? BW.pedestals.find(s => Math.hypot(s.x - P.x, s.y - P.y) <= rr) || BW.plinths.find(s => Math.hypot(s.x - P.x, s.y - P.y) <= rr) : null;
const BW_SIDE_NAME = { oath: "Crown's Oath", pact: 'Scarlet Pact' };
function bwInteract() {
  const s = bwNearStone(2.5); if (s) { log(`The banner stone of the ${BW_SIDE_NAME[s.side]}. Here the sworn swear their oath and give it up. The banner war is fought online.`, '#e0c070'); return true; }
  const p = bwNearPedestal(2.2); if (p) { log(p.town ? `The standard of ${p.n}. In the banner war a side may steal it and turn it at its stronghold. The banner war is fought online.` : `The standard plinth of the ${BW_SIDE_NAME[p.side]}: here a stolen standard turns. The banner war is fought online.`, '#e0c070'); return true; }
  return false;
}
const bwCanInteract = () => !!(bwNearStone(2.5) || bwNearPedestal(2.2));

/* ---- art (procedural, in the kit's palette and pixel scale) ---- */
function bwBanner(g, X, Y, c, w, h, wave) { const s = Math.sin(GT * 2.6 + X * .07) * (wave || 0);
  annPoly(g, c[0], [[X, Y], [X + w, Y - w * .5 + s], [X + w, Y - w * .5 + h + s], [X + w * .5, Y - w * .25 + h + 8 + s * .5], [X, Y + h]]);
  g.fillStyle = c[1]; g.fillRect(X + 1, Y + 3, Math.max(2, w - 2) * .9, 2); g.fillRect(X + w * .4, Y + h * .35 - w * .2, 3, 3); }
Object.assign(LMD, {
  bw_stone(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL[p.side] || BW_COL.town; annShadow(g, X + 6, Y + 2, 20, 8);
    annPoly(g, '#8a877e', [[X - 14, Y], [X, Y + 7], [X + 14, Y], [X + 12, Y - 58], [X, Y - 66], [X - 12, Y - 58]]); annPoly(g, '#6d6a62', [[X, Y + 7], [X + 14, Y], [X + 12, Y - 58], [X, Y - 66]]);
    g.fillStyle = 'rgba(30,26,22,.55)'; for (let i = 0; i < 4; i++) g.fillRect(X - 8, Y - 46 + i * 8, 7, 1);   // the carved roll of names
    g.fillStyle = c[1]; g.fillRect(X - 3, Y - 62, 6, 6);
    g.fillStyle = '#4a3418'; g.fillRect(X - 18, Y - 84, 36, 3); g.fillRect(X - 1, Y - 92, 2, 30); bwBanner(g, X - 14, Y - 81, c, 28, 30, 0);
    g.fillStyle = c[2]; for (let k = 0; k < 3; k++) g.fillRect(X - 10 + k * 8, Y - 50 + 22, 2, 2); },
  bw_plinth(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL[p.side] || BW_COL.town; annShadow(g, X, Y + 2, 30, 11);
    annPoly(g, '#9a968c', [[X - 30, Y], [X, Y - 15], [X + 30, Y], [X, Y + 15]]); annPoly(g, '#77736a', [[X - 30, Y], [X, Y + 15], [X, Y + 21], [X - 30, Y + 6]]); annPoly(g, '#5f5c55', [[X, Y + 15], [X + 30, Y], [X + 30, Y + 6], [X, Y + 21]]);
    g.fillStyle = '#3c3f44'; for (const [ox, oy] of [[-18, -1], [18, -1], [0, -10], [0, 8]]) { g.fillRect(X + ox - 1.5, Y + oy - 22, 3, 22); g.fillStyle = c[0]; g.fillRect(X + ox - 2.5, Y + oy - 24, 5, 3); g.fillStyle = '#3c3f44'; }
    g.fillStyle = c[0]; g.globalAlpha = .55; annPoly(g, c[0], [[X - 12, Y], [X, Y - 6], [X + 12, Y], [X, Y + 6]]); g.globalAlpha = 1;
    (p.stds || []).forEach((sd, i) => { const ox = X - 6 + i * 8, oy = Y - 2 - i * 2, k = sd.turned ? c : BW_COL.town; g.fillStyle = '#5a3e22'; g.fillRect(ox - 1.5, oy - 80, 3, 80);   // standards turning on the plinth (BW-06)
      annPoly(g, k[0], [[ox + 1, oy - 76], [ox + 16, oy - 72], [ox + 14, oy - 42], [ox + 1, oy - 46]]); if (!sd.turned) { g.fillStyle = 'rgba(176,112,255,.5)'; g.fillRect(ox + 2, oy - 60, 11, 2); } }); },
  bw_pedestal(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL[p.holder] || BW_COL.town; annShadow(g, X + 4, Y + 3, 24, 9);   // playtest 2026-12-12: a town standard in the strongholds' stone, at the banner stone's scale
    // two worn steps, as the plinths (the strongholds' palette)
    annPoly(g, '#9a968c', [[X - 22, Y - 1], [X, Y - 12], [X + 22, Y - 1], [X, Y + 10]]); annPoly(g, '#77736a', [[X - 22, Y - 1], [X, Y + 10], [X, Y + 15], [X - 22, Y + 4]]); annPoly(g, '#5f5c55', [[X, Y + 10], [X + 22, Y - 1], [X + 22, Y + 4], [X, Y + 15]]);
    annPoly(g, '#a6a297', [[X - 14, Y - 6], [X, Y - 13], [X + 14, Y - 6], [X, Y + 1]]); annPoly(g, '#827e74', [[X - 14, Y - 6], [X, Y + 1], [X, Y + 5], [X - 14, Y - 2]]); annPoly(g, '#67645c', [[X, Y + 1], [X + 14, Y - 6], [X + 14, Y - 2], [X, Y + 5]]);
    // the block, as the banner stone: lit west face, shaded east face, a capstone, the town's mark cut in it
    annPoly(g, '#8a877e', [[X - 9, Y - 4], [X, Y], [X, Y - 34], [X - 9, Y - 38]]); annPoly(g, '#6d6a62', [[X, Y], [X + 9, Y - 4], [X + 9, Y - 38], [X, Y - 34]]);
    annPoly(g, '#b2aea4', [[X - 11, Y - 38], [X, Y - 43], [X + 11, Y - 38], [X, Y - 33]]); annPoly(g, '#8c887e', [[X - 11, Y - 38], [X, Y - 33], [X, Y - 31], [X - 11, Y - 36]]); annPoly(g, '#716e66', [[X, Y - 33], [X + 11, Y - 38], [X + 11, Y - 36], [X, Y - 31]]);
    g.fillStyle = 'rgba(30,26,22,.55)'; g.fillRect(X - 6, Y - 26, 4, 1); g.fillRect(X - 5, Y - 23, 2, 6); g.fillRect(X - 7, Y - 20, 6, 1);   // a carved cross-mark
    g.fillStyle = c[1]; g.fillRect(X + 3, Y - 26, 3, 3);   // the holder's stud (the town's bronze while it is home)
    // the iron socket and the pole, the crossbar and the hanging standard (as the banner stone's); bare: an empty socket and a hanging chain
    g.fillStyle = '#3c3f44'; g.fillRect(X - 3, Y - 47, 6, 6);
    if (p.empty) { g.fillStyle = '#2c2e32'; g.fillRect(X - 1, Y - 46, 2, 2); g.strokeStyle = '#55585e'; g.lineWidth = 1; g.beginPath(); g.moveTo(X + 3, Y - 44); g.quadraticCurveTo(X + 8, Y - 36, X + 9, Y - 30); g.stroke(); return; }
    g.fillStyle = '#4a3418'; g.fillRect(X - 1.5, Y - 112, 3, 66); g.fillRect(X - 15, Y - 104, 30, 3); g.fillStyle = '#c9a646'; g.beginPath(); g.arc(X, Y - 114, 3, 0, 7); g.fill(); g.fillRect(X - 16.5, Y - 104.5, 3, 4); g.fillRect(X + 13.5, Y - 104.5, 3, 4);
    bwBanner(g, X - 12, Y - 101, c, 24, 34, 1.2); g.fillStyle = c[2]; g.fillRect(X - 3, Y - 82, 6, 6); },
  bw_fallen(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL.town; annShadow(g, X, Y + 2, 26, 6);   // a standard on the ground (BW-06)
    g.strokeStyle = '#5a3e22'; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 26, Y + 4); g.lineTo(X + 24, Y - 6); g.stroke();
    annPoly(g, c[0], [[X - 4, Y], [X + 18, Y - 5], [X + 20, Y + 6], [X - 2, Y + 10]]); g.fillStyle = '#b070ff'; g.globalAlpha = .35 + .25 * Math.sin(GT * 4); g.beginPath(); g.ellipse(X, Y + 2, 28, 10, 0, 0, 7); g.fill(); g.globalAlpha = 1; },
  bw_trap(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL[p.side] || BW_COL.town;   // a side trap (BW-08b)
    annPoly(g, '#3a342c', [[X - 11, Y], [X, Y - 5], [X + 11, Y], [X, Y + 5]]); g.strokeStyle = c[0]; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X - 11, Y); g.lineTo(X, Y - 5); g.lineTo(X + 11, Y); g.lineTo(X, Y + 5); g.closePath(); g.stroke();
    if (p.kind === 'saw') { g.fillStyle = '#c8ccd0'; g.beginPath(); g.arc(X, Y - 3, 5, Math.PI, 0); g.fill(); g.fillStyle = '#6a6e72'; for (let i = -4; i <= 4; i += 2) g.fillRect(X + i, Y - 8 - Math.abs(i) * .2, 1, 2); }
    else if (p.kind === 'spike') { g.fillStyle = '#b8bcc0'; for (let i = -6; i <= 6; i += 3) { g.beginPath(); g.moveTo(X + i - 1, Y); g.lineTo(X + i, Y - 7); g.lineTo(X + i + 1, Y); g.fill(); } }
    else if (p.kind === 'gas') { annPoly(g, '#4e6a3a', [[X - 3, Y - 1], [X + 3, Y - 1], [X + 4, Y - 7], [X - 4, Y - 7]]); g.fillStyle = 'rgba(120,200,90,' + (.25 + .15 * Math.sin(GT * 3)) + ')'; g.beginPath(); g.ellipse(X, Y - 10, 6, 3, 0, 0, 7); g.fill(); }
    else { annPoly(g, '#6b4a2a', [[X - 4, Y], [X + 4, Y], [X + 4, Y - 8], [X - 4, Y - 8]]); g.fillStyle = '#2a1c10'; g.fillRect(X - 4, Y - 6, 8, 1); g.fillRect(X - 4, Y - 3, 8, 1); g.fillStyle = '#e0a040'; g.fillRect(X - .5, Y - 11, 1, 3); } },
  bw_flag(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), c = BW_COL[p.side] || BW_COL.town; annShadow(g, X, Y, 6, 2); g.fillStyle = '#4a3418'; g.fillRect(X - 1.5, Y - 112, 3, 112); g.fillStyle = '#c9a646'; g.fillRect(X - 2.5, Y - 115, 5, 3); bwBanner(g, X + 1, Y - 108, c, 26, 40, 3); },
  bw_stump(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y) + 6; annShadow(g, X + 10, Y, 34, 11);   // a broken corner tower of the Spire
    annPoly(g, '#8e8778', [[X - 22, Y - 4], [X, Y + 6], [X, Y - 70], [X - 7, Y - 60], [X - 13, Y - 74], [X - 22, Y - 58]]); annPoly(g, '#66604f', [[X, Y + 6], [X + 22, Y - 4], [X + 22, Y - 52], [X + 13, Y - 62], [X + 6, Y - 54], [X, Y - 70]]);
    g.fillStyle = 'rgba(40,34,28,.35)'; for (let i = 10; i < 50; i += 10) { g.fillRect(X - 22, Y - 4 - i, 22, 1); g.fillRect(X, Y - i, 22, 1); }
    g.fillStyle = '#1a1612'; g.fillRect(X - 12, Y - 40, 4, 10); g.fillStyle = BW_COL.pact[0]; g.fillRect(X + 8, Y - 46, 6, 14); } });
Object.assign(window.__SF, { BW, BW_SITES, genStrongholds, bwExport, bwNearStone, bwInteract, bwStandards, bwNearStd, bwTraps });   // for the browser suites (tests/world-smoke/banner.py)
