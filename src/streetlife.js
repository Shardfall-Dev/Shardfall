/* ================= TOWN STREETS AND MARKETS (docs/art/STREET_KIT_V1.md) =================
   The street-v1 kit (market goods, carts, nets, washing lines, lamps, flower boxes, gardens) laid out town by town, on top of the town
   decoration. It runs at the end of the world's building, on fixed data and the places' own coordinates (no dice), and only places pictures:
   nothing here has a collider and no tile changes, so paths, saves, the server's map and the player's houses stay as they were.
   ?streets=old leaves every town as it was. */
const STREET = { on: !/[?&]streets=old/.test(location.search), put: [], lamps: [], towns: {}, spots: [], taken: [], zones: [] };
/* a piece's floor size along x and y, in tiles */
const STREET_SIZE = { sk_fruit: [1.5, 1.2], sk_veg: [1.6, 1.1], sk_bread: [1.6, 1.3], sk_cheese: [1.5, 1.2], sk_fishstall: [1.8, 1.2], sk_pots: [1.7, 1.2], sk_cloth: [1.6, 1.2], sk_herbs: [1.75, 1],
  sk_arms: [1.6, 1.2], sk_smith: [1.6, 1], sk_coal: [1.7, 1], sk_ore: [1.6, 1], sk_barrels: [1.4, 1.2], sk_crates: [1.4, 1.1], sk_sacks: [1.3, 1], sk_handcart: [1.7, 1], sk_wagon: [2.6, 1.5], sk_rugwares: [1.6, 1.1], sk_lamp: [.35, .35],
  sk_box_red_x: [1.1, .26], sk_box_red_y: [.26, 1.1], sk_box_blue_x: [1.1, .26], sk_box_blue_y: [.26, 1.1], sk_box_gold_x: [1.1, .26], sk_box_gold_y: [.26, 1.1], sk_garden: [1.6, 1.1], sk_washing_x: [2.2, .6], sk_washing_y: [.6, 2.2],
  sk_fishrack_x: [2, .5], sk_fishrack_y: [.5, 2], sk_nets_x: [2.1, .8], sk_nets_y: [.8, 2.1], sk_ropes: [1.3, 1], sk_toolrack: [1.5, .7], sk_hides: [1.7, .6], sk_woodpile: [1.7, .7], sk_target: [.9, .9], sk_banner_red: [.4, .4], sk_banner_blue: [.4, .4], sk_fence: [1.4, .2] };
/* what stands beside each of today's market stalls */
const STREET_STALL = { td_stall_produce: ['sk_fruit', 'sk_veg'], td_stall_bread: ['sk_bread', 'sk_sacks'], td_stall_cloth: ['sk_cloth', 'sk_crates'], td_stall_pottery: ['sk_pots', 'sk_crates'], td_stall_fish: ['sk_fishstall', 'sk_barrels'], td_stall_meat: ['sk_cheese', 'sk_barrels'] };
/* each town's own market: what it sells (the pieces go round in this order), its flower boxes, its banners and what hangs in its back yards */
const STREET_TOWN = {
  abeerdoom: { box: ['red', 'blue'], banner: ['sk_banner_red', 'sk_banner_blue'], yard: ['sk_washing_x', 'sk_garden', 'sk_washing_y', 'sk_woodpile'] },
  mynoc: { box: [], banner: [], yard: ['sk_woodpile', 'sk_washing_x', 'sk_coal', 'sk_toolrack'] },
  vespar: { box: ['blue'], banner: [], yard: ['sk_nets_x', 'sk_fishrack_y', 'sk_washing_x', 'sk_ropes'] },
  skara: { box: ['gold'], banner: [], yard: ['sk_woodpile', 'sk_hides', 'sk_garden', 'sk_washing_y'] },
  moonglen: { box: ['blue', 'gold'], banner: ['sk_banner_blue'], yard: ['sk_garden', 'sk_washing_x', 'sk_herbs', 'sk_garden'] },
  quay: { box: [], banner: [], yard: ['sk_nets_x', 'sk_ropes'] } };
/* market pitches, by hand: [id, x, y] in world tiles, or for the other towns [id, dx, dy] from the town's shrine */
const STREET_PITCH = {
  abeerdoom: { at: null, list: [
    // the East Market: goods along both margins of the aisle and between the two rows of stalls
    ['sk_veg', 569.0, 1058.3], ['sk_wagon', 563.5, 1058.5], ['sk_fruit', 575.3, 1056.4], ['sk_bread', 580.8, 1056.2], ['sk_rugwares', 569.0, 1068.8], ['sk_pots', 575.3, 1070.6], ['sk_handcart', 563.8, 1069.0], ['sk_cloth', 580.8, 1070.8], ['sk_cheese', 586.3, 1056.2], ['sk_barrels', 593.0, 1062.0], ['sk_sacks', 593.2, 1067.2], ['sk_crates', 565.8, 1055.6], ['sk_veg', 586.4, 1070.9],
    ['sk_banner_red', 567.5, 1061.0], ['sk_banner_blue', 567.5, 1066.2], ['sk_banner_red', 594.0, 1060.6], ['sk_banner_blue', 594.0, 1068.8], ['sk_lamp', 570.0, 1063.6], ['sk_lamp', 586.0, 1063.6],
    // Exchange Square: cloth and fine wares on the west rows
    ['sk_cloth', 431.0, 1037.0], ['sk_rugwares', 431.0, 1044.0], ['sk_bread', 413.5, 1040.0], ['sk_fruit', 413.5, 1036.2], ['sk_banner_red', 420.5, 1037.0], ['sk_banner_blue', 440.0, 1047.0], ['sk_wagon', 390.5, 1047.5] ] },
  quay: { at: null, list: [['sk_nets_x', 333.0, 1109.0], ['sk_ropes', 347.0, 1112.0], ['sk_fishrack_x', 464.0, 1111.5], ['sk_barrels', 383.0, 1108.5], ['sk_crates', 401.0, 1109.0], ['sk_nets_x', 520.0, 1111.0], ['sk_fishrack_x', 500.0, 1112.0], ['sk_ropes', 528.0, 1112.5], ['sk_sacks', 420.0, 1108.5], ['sk_handcart', 410.0, 1112.0]] },
  mynoc: { list: [['sk_ore', 6, -5], ['sk_coal', 9, -3], ['sk_toolrack', -7, -5], ['sk_smith', -8, 4], ['sk_handcart', 7, 6], ['sk_woodpile', -5, 8], ['sk_wagon', 11, 2], ['sk_barrels', 4, 8], ['sk_crates', -9, -1], ['sk_sacks', 2, -8], ['sk_bread', -4, -8], ['sk_ore', -11, 7]] },
  vespar: { list: [['sk_fishstall', 4, -6], ['sk_fishrack_x', -6, -5], ['sk_nets_x', -9, 3], ['sk_barrels', 9, -3], ['sk_fishstall', 8, 4], ['sk_ropes', -5, 7], ['sk_crates', 11, 0], ['sk_fishrack_y', -12, -1], ['sk_handcart', 3, 8], ['sk_veg', -3, -8], ['sk_wagon', 12, 7], ['sk_nets_y', -11, 8], ['sk_sacks', 0, -9], ['sk_pots', 7, -9], ['sk_lamp', 5, 3], ['sk_lamp', -4, -3]] },
  skara: { list: [['sk_veg', 5, -5], ['sk_hides', -7, -4], ['sk_woodpile', -8, 4], ['sk_target', 9, -2], ['sk_target', 9, 1], ['sk_fruit', 6, 5], ['sk_handcart', -5, 7], ['sk_barrels', 3, 8], ['sk_cheese', -3, -8], ['sk_wagon', 11, 6], ['sk_herbs', -10, -1], ['sk_sacks', 2, -8]] },
  moonglen: { list: [['sk_herbs', -5, -5], ['sk_rugwares', 0, -6], ['sk_herbs', 5, -5], ['sk_pots', -7, 0], ['sk_bread', 7, 0], ['sk_fruit', -5, 5], ['sk_cloth', 0, 6], ['sk_veg', 5, 5], ['sk_crates', -8, -5], ['sk_barrels', 8, -5], ['sk_handcart', -8, 5], ['sk_sacks', 8, 5], ['sk_wagon', 0, -10],
    ['sk_banner_blue', -3, -8], ['sk_banner_blue', 3, -8], ['sk_banner_blue', -3, 8], ['sk_banner_blue', 3, 8], ['sk_garden', -10, -8], ['sk_garden', 10, -8], ['sk_garden', -10, 8], ['sk_garden', 10, 8], ['sk_lamp', -4, -2], ['sk_lamp', 4, -2], ['sk_lamp', -4, 3], ['sk_lamp', 4, 3]] } };
const stkHash = (x, y, k) => Math.abs((hash(Math.round(x * 4), Math.round(y * 4)) * 31 + k * 7919) >> 4);
const stkRect = (id, x, y) => { const s = STREET_SIZE[id]; return [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2, y + s[1] / 2]; };
const stkHit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/* is this spot inside a piece of the markets? lifeSpot (townlife.js) asks, so no one chooses to stand in one: a stroller's spot goes with the
   actor number and the hour, too many places to keep the goods off */
const stkUnder = (x, y) => STREET.put.some(p => { const s = STREET_SIZE[p[0]]; return Math.abs(x - p[1]) < s[0] / 2 + .1 && Math.abs(y - p[2]) < s[1] / 2 + .1; });
/* free for a picture: open ground with no collider under it, outside every building, off door approaches, named walks, shrines, gates and
   stations, clear of everything already standing; on a street only where the paving is wide (a square), never in a lane */
function stkFree(id, x, y, o) {
  const r = stkRect(id, x, y), rad = Math.max(r[2] - r[0], r[3] - r[1]) / 2;
  if (STREET.taken.some(t => stkHit(r, t))) return false;
  let paved = false;
  for (let ty = Math.floor(r[1]); ty <= Math.floor(r[3] - .01); ty++) for (let tx = Math.floor(r[0]); tx <= Math.floor(r[2] - .01); tx++) {
    const t = tAt(tx, ty); if (BLK[t] || t === T.WA || t === T.SH || t === T.BR || t === T.SD || t === T.SU || t === T.CH) return false; if (t === T.RD) paved = true; }
  if (paved && !(o && o.wall)) for (let dy = -3; dy <= 3; dy += 3) for (let dx = -3; dx <= 3; dx += 3) { const t = tAt(Math.floor(x) + dx, Math.floor(y) + dy); if (t !== T.RD && !BLK[t] && !tdInB(x + dx, y + dy, 1)) return false; }
  for (let yy = r[1]; yy <= r[3] + .001; yy += Math.max(.2, (r[3] - r[1]) / 4)) for (let xx = r[0]; xx <= r[2] + .001; xx += Math.max(.2, (r[2] - r[0]) / 4)) { if (colBlocked(xx, yy, .12) || tdInB(xx, yy, 0)) return false; }
  if (tdDoorNear(x, y, rad)) return false;
  for (const k of TD.keep) if (Math.abs(k[0] - x) < k[2] + rad * .7 && Math.abs(k[1] - y) < k[2] + rad * .7) return false;
  for (const p of STREET.spots) if (p[0] > r[0] - .35 && p[0] < r[2] + .35 && p[1] > r[1] - .35 && p[1] < r[3] + .35) return false;
  return true;
}
function stkPut(town, id, x, y, o) {
  if (!ENV_SPR[id] || !STREET_SIZE[id] || !STREET.zones.some(z => x >= z[0] && x <= z[2] + 1 && y >= z[1] && y <= z[3] + 1) || !stkFree(id, x, y, o)) return false;
  const p = place(id, x, y, o && o.d !== undefined ? { d: o.d } : {}); p.stk = 1; STREET.taken.push(stkRect(id, x, y)); STREET.put.push([id, x, y, town]); STREET.towns[town] = (STREET.towns[town] || 0) + 1;
  if (id === 'sk_lamp') { STREET.lamps.push([+(x + .4).toFixed(2), +y.toFixed(2), town]); LIGHTS.push({ x: x + .4 - .5, y: y - .5, r: 4.5, up: 70 }); }
  return true;
}
/* the hand pitch, or the first free spot close by */
function stkNear(town, id, x, y) {
  for (const [dx, dy] of [[0, 0], [.75, 0], [-.75, 0], [0, .75], [0, -.75], [1.25, 1.25], [-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 1], [-3, -1], [1, 3], [-1, -3]]) if (stkPut(town, id, x + dx, y + dy)) return true;
  return false;
}
function* streetLife() {   // in steps (genWorldSteps, src/game.js)
  STREET.put.length = STREET.lamps.length = STREET.spots.length = STREET.taken.length = 0; STREET.towns = {};
  if (!STREET.on || TD_OFF || !ENV_SPR.sk_fruit) return;
  // only inside the towns' own ground, where no house plot can lie (shared/housing.js keeps houses TOWN_GAP off it)
  STREET.zones = ANN.zones.filter(z => ANN.towns.some(t => t.id === z.id)).map(z => [z.x0, z.y0, z.x1, z.y1]);
  if (AB_PLAN) STREET.zones.push(AB_PLAN.box); if (ZONES.quay) STREET.zones.push([ZONES.quay.x0, ZONES.quay.y0, ZONES.quay.x1, ZONES.quay.y1]);
  const towns = ANN.towns.map(t => ({ id: t.id, x: t.x, y: t.y }));
  const townAt = (x, y) => { let best = null, bd = 190; for (const t of towns) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t.id; } } return best; };
  // where people stand or sit, and everything already standing (a stall and a fountain take more than their foot)
  if (typeof ANN !== 'undefined' && ANN.seatMap) for (const s of ANN.seatMap.values()) STREET.spots.push([s.x, s.y]);
  for (const e of ents) if (e.kind === 'npc') { STREET.spots.push([e.x, e.y]); if (e.life && e.life.home) STREET.spots.push([e.life.home.x, e.life.home.y]); }
  const stalls = [];
  for (const a of PIECES.values()) for (const p of a) { if (/^(floor_|ground_|road_|verge_)/.test(p.id) || p.up || p.roof) continue;
    const id = p.id; if (STREET_STALL[id]) stalls.push(p);
    const big = /stall|fountain|wagon|statue|obelisk|well|gazebo|tent|boat|ferry/.test(id + (p.lm || '')), h = big ? 1.15 : /tree|cart|cask|bench|trough|table/.test(id + (p.lm || '')) ? .65 : /^(wall_|corner_|door|post_|gate_|fence_)/.test(id) ? 0 : .35;
    if (h) STREET.taken.push([p.x - h, p.y - h, p.x + h, p.y + h]); }
  // the markets
  for (const [town, P] of Object.entries(STREET_PITCH)) { yield; const t = towns.find(q => q.id === town), ox = P.at === null ? 0 : t && t.x, oy = P.at === null ? 0 : t && t.y; if (ox === undefined) continue; for (const [id, x, y] of P.list) stkNear(town, id, ox + x, oy + y); }
  yield;
  // goods beside today's stalls
  for (const p of stalls) { const town = townAt(p.x, p.y); if (!town) continue; let n = 0; const G = STREET_STALL[p.id], h = stkHash(p.x, p.y, 3);
    for (const [dx, dy] of [[-2.1, .1], [2.1, .1], [-1.9, -1.3], [1.9, -1.3], [0, -1.9], [-2.1, 1.4], [2.1, 1.4]]) { if (n >= 2) break; if (stkPut(town, G[(n + h) % G.length], p.x + dx, p.y + dy)) n++; } }
  // flower boxes under the windows (south and east walls), and something in the back yard of every second house
  let n = 0; for (const B of KBUILD) { if (++n % 24 === 1) yield; const town = townAt(B.cx, B.cy), S = town && STREET_TOWN[town]; if (!S) continue; const h = stkHash(B.x, B.y, 5);
    if (S.box.length) { const col = S.box[h % S.box.length]; let n = 0, m = 0;
      for (let x = B.x + 1.1; x < B.x + B.w - .7 && n < 2; x += 2.6) if (stkPut(town, 'sk_box_' + col + '_x', x, B.y + B.h + .36, { wall: 1 })) n++;
      for (let y = B.y + 1.1; y < B.y + B.h - .7 && m < 1; y += 2.6) if (stkPut(town, 'sk_box_' + col + '_y', B.x + B.w + .36, y, { wall: 1 })) m++; }
    if (tdKind(B) === 'home' && h % 2 === 0) { const id = S.yard[(h >> 3) % S.yard.length], side = B.door ? B.door.side : 'S', ys = side === 'S' ? [B.y - 2.6, B.y - 4] : [B.y + B.h + 2.6, B.y + B.h + 4];
      for (const [x, y] of [[B.x + B.w / 2, ys[0]], [B.x - 2, B.y + B.h / 2], [B.x + B.w + 2, B.y + B.h / 2], [B.x + B.w / 2, ys[1]]]) if (stkPut(town, id, x, y)) break; } }
}
Object.assign(window.__SF, { STREET, STREET_SIZE, streetLife });
