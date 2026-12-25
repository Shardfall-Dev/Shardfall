/* ---------- House looks (docs/design/HOUSE_LOOKS.md) ----------
   What a player's house looks like beyond its plan: the owner's choices (shared/housing.js H.LOOK: roof, limewash, garden, windows,
   floor, fireplace) and the dressing every house has with no choice made (pots and wood by the door, a chimney that smokes).
   Pictures only: no collider, no tile, no price. The server's walls (SF_HOUSING.walls) and every placement rule stay the plan's, and
   everything stands inside the two open tiles the rules keep round a house (SF_HOUSING.MARGIN).
   No new art files: a coloured roof or wall is the town kit's own cells, tinted once into a small canvas the first time a house in that
   colour comes into the world (about 0.3 MB a colour). src/housing-ui.js hsBuild calls hlKit before and hlDress after the kit builds. */
const HLK = { made: {} };   // made: each tinted sheet's size
/* ---- colours: the source pixel's own light and dark, in another hue. keep(r, g, b): what is left as it was (beams, trims, stone) ---- */
const HL_ROOF = { russet: [118, 66, 50], moss: [80, 90, 58], heather: [80, 86, 110], straw: [138, 114, 70], char: [56, 55, 58] };
const HL_WASH = { cream: [1.02, .93, .74], rose: [1.02, .8, .74], sky: [.8, .92, 1.02], sage: [.84, .95, .76] };
const HL_SLATE = ['far', 'near', 'verge_far', 'verge_near', 'valley_a', 'valley_b', 'valley_c', 'valley_d'];
/* a small atlas made from cells of the kit's: list of [new id, source id]. It counts as loaded when its source is (game.js envIm) */
function hlAtlas(key, list, paint) {
  if (HLK.made[key]) return true;
  list = list.filter(([, from]) => ENV_SPR[from] && !ENV_SPR[from][7]); if (!list.length) return false;
  let x = 0, y = 0, rh = 0, w = 0; const cells = [];
  for (const [id, from] of list) { const s = ENV_SPR[from]; if (x + s[3] > 512) { x = 0; y += rh + 1; rh = 0; } cells.push([s, x, y]); ENV_SPR[id] = [key, x, y, s[3], s[4], s[5], s[6]]; if (ENV_COL[from]) ENV_COL[id] = ENV_COL[from]; x += s[3] + 1; w = Math.max(w, x); rh = Math.max(rh, s[4]); }
  const srcs = [...new Set(cells.map(c => c[0][0]))];
  HLK.made[key] = [w, y + rh];
  ENVQ[key] = Promise.all(srcs.map(c => envWant(c, { count: true }))).then(() => {
    const c = document.createElement('canvas'); c.width = w; c.height = y + rh; const g = c.getContext('2d', { willReadFrequently: true });
    for (const [s, cx, cy] of cells) if (ENVI[s[0]]) g.drawImage(ENVI[s[0]], s[1], s[2], s[3], s[4], cx, cy, s[3], s[4]);
    const d = g.getImageData(0, 0, c.width, c.height); paint(d.data); g.putImageData(d, 0, 0); ENVI[key] = c; ENVN++;
  });
  return true;
}
const hlClamp = (v, a, b) => Math.max(a, Math.min(b, v)), hlLum = (r, g, b) => r * .3 + g * .59 + b * .11;
function hlRoofPaint(rgb, slate) {
  return a => { let n = 0, sum = 0; const is = i => a[i + 3] > 0 && (slate ? a[i] - a[i + 2] < 22 : a[i + 1] > a[i] + 2);   // the tiles, not the wooden trims
    for (let i = 0; i < a.length; i += 4) if (is(i)) { sum += hlLum(a[i], a[i + 1], a[i + 2]); n++; }
    const mean = sum / (n || 1), own = hlLum(...rgb);
    for (let i = 0; i < a.length; i += 4) if (is(i)) { const l = hlLum(a[i], a[i + 1], a[i + 2]) / mean, k = Math.min(1.45, 1 + (l - 1) * (slate ? 1.15 : .72)), lift = Math.max(0, k - 1) * own * .2; for (let j = 0; j < 3; j++) a[i + j] = Math.max(0, Math.min(255, rgb[j] * k + lift)); } };
}
function hlWashPaint(m) {   // only the plaster: light and nearly colourless; on the shaded walls a cool grey, where the stone below is darker or warmer
  return a => { for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const r = a[i], g = a[i + 1], b = a[i + 2], l = hlLum(r, g, b), t = (l > 111 && l < 134 && b > r ? 1 : hlClamp((l - 128) / 34, 0, 1)) * hlClamp((60 - (Math.max(r, g, b) - Math.min(r, g, b))) / 20, 0, 1);
    for (let j = 0; j < 3; j++) a[i + j] = Math.min(255, a[i + j] * (1 + (m[j] - 1) * t)); } };
}
/* the material set and the options the kit builds this house with */
function hlKit(planId, look) {
  const p = SF_HOUSING.plan(planId), K = Object.assign({}, kitMat(p.mat)), L = k => SF_HOUSING.lookOf(look, k), slate = /^roof_slate_/.test(K.roofFar);
  const roof = L('roof'), wash = L('wash'), floor = L('floor');
  if (HL_ROOF[roof]) {
    const pre = 'hlroof_' + roof + (slate ? '_s_' : '_t_'), list = [];
    if (slate) for (const c of HL_SLATE) for (const b of ['', '_b']) list.push([pre + c + '_x' + b, 'roof_slate_' + c + '_x' + b]);
    else for (const c of ['far', 'near']) for (const a of ['x', 'z']) list.push([pre + c + '_' + a, 'roof_' + c + '_' + a]);
    if (hlAtlas(pre, list, hlRoofPaint(HL_ROOF[roof], slate))) {
      K.roofFar = pre + 'far_x'; K.roofNear = pre + 'near_x';
      if (slate) { K.vergeFar = pre + 'verge_far_x'; K.vergeNear = pre + 'verge_near_x'; K.valley = { a: pre + 'valley_a_x', b: pre + 'valley_b_x', c: pre + 'valley_c_x', d: pre + 'valley_d_x' }; }
    }
  }
  if (HL_WASH[wash] && K.wall === 'whitewash') {
    const w = 'whitewash' + wash, list = [['corner_' + w, 'corner_whitewash'], ['gable_' + w + '_far_x', 'gable_whitewash_far_x'], ['gable_' + w + '_near_x', 'gable_whitewash_near_x']];
    for (const v of ['', 'window_', 'doorframe_']) for (const a of ['x', 'z']) for (const b of ['', '_b']) list.push(['wall_' + w + '_' + v + a + b, 'wall_whitewash_' + v + a + b]);
    if (hlAtlas('hlwash_' + wash, list, hlWashPaint(HL_WASH[wash]))) Object.assign(K, { wall: w, corner: 'corner_' + w, gableFar: 'gable_' + w + '_far_x', gableNear: 'gable_' + w + '_near_x' });
  }
  const fl = { timber: 'floor_timber', flag: 'floor_flagstone', earth: 'floor_earth' }[floor]; if (fl && ENV_SPR[fl]) K.floor = fl;
  return K;
}
/* every house has a chimney; on the kinds the kit gives none (timber, dark timber, limewash) it stands where the others have theirs */
function hlChimney(p, m, x, y, turned) { return [turned ? x + .8 : x + .45, turned ? y + .45 : y + .8, kitMat(p.mat).chimney || (p.mat === 'timber' ? 'chimney_saltstone' : 'chimney_cottage')]; }

/* ---- the open walls the camera sees (south and east), as runs without the doorway: { ax, at, a, b } along x or y ---- */
function hlRuns(rs, door) {
  const out = [], add = (ax, at, a, b) => { if (b - a > .9) out.push({ ax, at, a, b }); };
  for (const r of rs) for (const ax of ['x', 'z']) {
    const at = ax === 'x' ? r[3] : r[2]; let a = ax === 'x' ? r[0] : r[1], b = ax === 'x' ? r[2] : r[3];
    for (const o of rs) if (o !== r) {   // a wing on this wall
      const touch = ax === 'x' ? o[1] <= at && o[3] > at : o[0] <= at && o[2] > at, oa = ax === 'x' ? o[0] : o[1], ob = ax === 'x' ? o[2] : o[3]; if (!touch || ob <= a || oa >= b) continue;
      if (oa <= a) a = ob; else b = oa; }
    const on = door && (ax === 'x' ? door.axis === 'x' && door.y === at : door.axis === 'z' && door.x === at);
    if (on) { const m = (ax === 'x' ? door.x : door.y) + .5; add(ax, at, a, m - .75); add(ax, at, m + .75, b); } else add(ax, at, a, b);
  }
  return out;
}
/* what stands by the walls. Sizes are half-lengths along the wall; nothing reaches past the two open tiles */
const HL_STEP = { timber: 'td_firewood', stone: 'td_barrels', whitewash: 'td_shrub_flowering', darktimber: null, granite: null };
function hlDress(v, p, rs, main) {
  const L = k => SF_HOUSING.lookOf(v.look, k), HS = SF_HOUSING, door = HS.doorOf(p, v.x, v.y, v.side), runs = hlRuns(rs, door), garden = L('garden'), h0 = hash(v.x, v.y);
  const way = door && HS.outside(door);   // the tile before the door stays clear, also where a wing's wall runs past it
  const put = (id, run, t, off, half) => { if (!ENV_SPR[id]) return null; const x = run.ax === 'x' ? t : run.at + off, y = run.ax === 'x' ? run.at + off : t; if (way && Math.hypot(x - way.x, y - way.y) < .75) return null; const q = place(id, x, y, { d: x + y + Math.min(.9, half || .3) + .25 }); q.look = 1; return q; };
  const box = (run, t, col) => put('sk_box_' + col + '_' + (run.ax === 'x' ? 'x' : 'y'), run, t, .34, .55);
  const len = r => r.b - r.a, front = runs.filter(r => door && (r.b === (r.ax === 'x' ? door.x : door.y) - .25 || r.a === (r.ax === 'x' ? door.x : door.y) + 1.25) && r.at === (r.ax === 'x' ? door.y : door.x)), sides = runs.filter(r => !front.includes(r));
  const byDoor = r => r.a === (r.ax === 'x' ? door.x : door.y) + 1.25 ? r.a + .3 : r.b - .3;   // the end of a front run next to the door
  const along = (r, gap, f) => { const n = Math.max(1, Math.floor((len(r) - .5) / gap)), s = (len(r) - (n - 1) * gap) / 2; for (let i = 0; i < n; i++) f(r.a + s + i * gap, i); };
  if (garden === 'step') {   // no choice made: a lived-in doorstep
    const own = HL_STEP[p.mat];   // none: a flower box
    front.forEach((r, i) => { if (i === front.length - 1) put('td_flowerpots', r, byDoor(r), .42, .3); else if (own) put(own, r, r.a + len(r) / 2 - .1, .5, .5); else box(r, r.a + len(r) / 2, ['red', 'gold', 'blue'][h0 % 3]); });
    sides.forEach((r, i) => { if (len(r) < 2) return; put(['td_barrels', 'sk_woodpile', 'td_firewood', 'td_sacks'][(h0 + i) % 4], r, r.a + len(r) * .3, .55, .8); if (len(r) > 4) put('td_shrub_round', r, r.b - .7, .5, .4); });
  } else if (garden === 'cottage') {   // flowers all along the walls, a round bed and a bench
    runs.forEach((r, i) => along(r, 1.25, (t, k) => box(r, t, ['red', 'gold', 'blue'][(k + i + h0) % 3])));
    runs.forEach((r, i) => along(r, 1.5, (t, k) => put(['td_shrub_flowering', 'wd_yellow_1', 'wd_white_2', 'td_shrub_round', 'wd_yellow_3'][(k * 2 + i) % 5], r, t + .2, 1.15, .3)));
    if (sides[0]) { put('td_flowerbed', sides[0], sides[0].b - 1, 1.15, .8); }
  } else if (garden === 'kitchen') {   // beds, hives and a coop
    const kit = ['sk_garden', 'td_veg_plot', 'td_beehives', 'sk_garden', 'td_chicken_coop', 'td_veg_plot'];
    let n = 0; for (const r of [...sides, ...front]) if (len(r) >= 1.7) along(r, 1.95, t => put(kit[n++ % kit.length], r, t, 1.05, .85));
    front.forEach(r => put('td_flowerpots', r, byDoor(r), .42, .3));
  } else if (garden === 'orchard') {   // blossom trees at the corners, petals and a bench under them
    for (const r of sides) { put('td_tree_blossom', r, r.a + .4, 1.35, .3); if (len(r) > 5) put('td_tree_blossom', r, r.b - .5, 1.5, .3); along(r, .9, (t, k) => put('wd_white_' + (1 + (k + h0) % 5), r, t, .7 + (k % 3) * .4, .2)); if (len(r) > 3) put('td_bench_wood', r, r.a + len(r) * .5, .75, .7); }
    front.forEach((r, i) => { put('wd_white_' + (1 + i), r, r.a + .6, .9, .2); put('td_shrub_flowering', r, byDoor(r), .45, .3); });
  } else if (garden === 'hedge') {   // clipped balls in a row, a tree in a tub either side of the door
    front.forEach(r => put('td_tree_planter', r, byDoor(r) + (byDoor(r) > r.b - .5 ? -.05 : .05), .5, .3));
    front.forEach(r => along(r, .72, t => put('td_shrub_round', r, t, 1.3, .3)));
    for (const r of sides) along(r, .72, t => put('td_shrub_round', r, t, .75, .3));
  }
  /* the fireplace: against the back wall (north, or west in a turned house), only when chosen: an owner's own things may stand there */
  if (L('hearth') === 'yes' && ENV_SPR.td_inn_fireplace) { const f = main, x = f[0] + (f[2] - f[0] > 5 ? 2 : 1.6), y = f[1] + .62; const q = place('td_inn_fireplace', x, y, { d: x + y + .1 }); q.look = 1; LIGHTS.push({ x: x - .5, y: y + .2, r: 4, kind: 'fire' }); }
}
/* the windows' hours (src/daylight.js windowLit reads p._dlW when it is already set) */
function hlWindows(pieces, look) {
  const w = SF_HOUSING.lookOf(look, 'windows'); if (w === 'own') return;
  for (const [, l] of pieces) for (const p of l) if (/^wall_.*_window_[xz]/.test(p.id)) p._dlW = w === 'dark' ? 0 : { on: 17.3 + (hash(Math.floor(p.x), Math.floor(p.y)) % 40) / 100, off: 31, up: 4.5 };
}
/* ---- chimney smoke: one soft puff, drawn small once; it leans with the wind (src/weather.js). A fire is lit in the morning and from
   late afternoon to bedtime, all day where the owner chose a fireplace, and in no house whose windows are always dark ---- */
let HL_PUFF = null;
function hlPuff() { if (HL_PUFF) return HL_PUFF; const c = HL_PUFF = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 1, 16, 16, 16); gr.addColorStop(0, 'rgba(214,212,208,.85)'); gr.addColorStop(.55, 'rgba(200,198,196,.42)'); gr.addColorStop(1, 'rgba(196,194,192,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return c; }
function hlSmokes(look, h) { const S = SF_HOUSING; if (S.lookOf(look, 'hearth') === 'yes') return true; if (S.lookOf(look, 'windows') === 'dark') return false; return (h > 5.5 && h < 9) || h > 16.5 || h < .5; }
function hlSmoke(v, ch, B) {
  const s = ENV_SPR[ch[2]]; if (!s) return; const p = place('__fx', ch[0], ch[1], { d: B.x + B.w + B.y + B.h - .35 }), ph = hash(v.x, v.y) % 97; p.look = 1; p.smoke = 1;
  p.draw = g => {
    if (!hlSmokes(v.look, WS ? WS.clock.hourAt(GT) : 12) || (P && !VIEW && insideBuild(P.x, P.y) === B)) return;
    const X = SX(ch[0], ch[1]) - s[5] + s[3] / 2, Y = SY(ch[0], ch[1]) - s[6] + 7, wind = typeof WX !== 'undefined' && WX.wind || .3, im = hlPuff(), a = g.globalAlpha;
    for (let i = 0; i < 9; i++) { const t = ((GT + ph) * .11 + i / 9) % 1, r = 6 + t * 15; g.globalAlpha = a * .85 * Math.min(1, t * 8) * Math.pow(1 - t, 1.2); g.drawImage(im, X - r + Math.sin(GT * .5 + i * 2.1 + ph) * 3 * t + t * t * 34 * wind, Y - r - t * 70, r * 2, r * 2); }
    g.globalAlpha = a; };
}
/* what one house adds on top of the kit; called by hsBuild while it is still counting what the house places */
function hlFinish(v, p, rs, ch) { hlDress(v, p, rs, rs[0]); const B = KBUILD.find(b => b.x === rs[0][0] && b.y === rs[0][1] && b.kit && !b.main); if (B) hlSmoke(v, ch, B); }

/* ---- the chooser: the owner's page behind the house sign, online and offline. Offline a tap changes the
   house where it stands; online it asks the server, whose news to everyone changes it ---- */
const HLU = { on: null, want: null };   // on: the house whose looks page is open; want: the look asked for and not answered yet (two quick taps add up)
function hlPanel(planId, look, back, draft) {   // draft: what has been picked and not used a deed on yet (the look itself when nothing was)
  const S = SF_HOUSING, d = draft === undefined ? look : draft, need = S.lookDeeds(planId, look, d), changed = S.lookKey(d) !== S.lookKey(look), has = id => P.pack.items.filter(i => i.id === id).length;
  const by = id => { const r = SF.RECIPE[id]; return r ? `${SF.SKILL[r.skill].n} ${r.min}` : ''; }, miss = need.filter(id => !has(id));
  let h = '<p class="note">How the house looks to everyone. Nothing else changes: not its size, its rooms, its upkeep or what it holds. Each new choice uses up one deed made by a crafter; no shop sells them. Going back to as built is free.</p>';
  for (const k of S.lookKeys(planId)) { const o = S.LOOK[k], cur = S.lookOf(d, k), kinds = [null, ...new Set(Object.values(S.LOOK_DEEDS[k] || {}))];
    h += `<div class="sec">${esc(o.n)}</div>`;
    for (const id of kinds) {   // the free choices, then each deed's
      const cs = Object.keys(o.opts).filter(c => S.lookDeed(k, c) === id); if (!cs.length) continue;
      if (id) h += `<p class="note" style="margin:6px 0 2px">${esc(SF.ITEMS[id].n)} (${by(id)}). You carry ${has(id)}.</p>`;
      h += `<div class="acts" role="group" aria-label="${esc(o.n + (id ? ', ' + SF.ITEMS[id].n : ''))}">` + cs.map(c => btn('hllook', o.opts[c], { k, c }, c === cur ? 'ac' : '')).join('') + '</div>'; }
    if (k === 'hearth') h += '<p class="note">For the look only: to cook at home, set down a stone hearth of your own.</p>'; }
  /* the last row stays in sight while the choices scroll under it */
  return h + `<div class="acts">${btn('hllook', 'All as built', { k: 'all', c: '' })}${btn(back, 'Back to the sign')}</div>`
    + (changed ? `<div id="hluse" style="position:sticky;bottom:-14px;z-index:1;padding:6px 8px 16px;background:#2a1a10;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px"><p class="note" style="margin:0;flex:1 1 150px${miss.length ? ';color:#ffb070' : ''}">${miss.length ? 'You still need: ' + miss.map(id => esc(SF.ITEMS[id].n)).join(', ') + '.' : need.length ? 'Uses up: ' + need.map(id => esc(SF.ITEMS[id].n)).join(', ') + '.' : 'No deed needed.'}</p><div class="acts" style="margin:0">${miss.length ? '' : btn('hluse', need.length ? 'Use the deed' + (need.length > 1 ? 's' : '') : 'Change it', {}, 'ac')}${btn('hlundo', 'Undo')}</div></div>` : '');
}
/* the look with one choice changed (k 'all': none left) */
function hlWith(planId, look, k, c) { return k === 'all' ? null : SF_HOUSING.cleanLook(planId, Object.assign({}, look, { [k]: c })); }
const hlAt = () => typeof ONW !== 'undefined' && ONW ? HSU.houses.get(HSU.signFor) && HSU.houses.get(HSU.signFor).v : hoCur();
const hlDraft = h => HLU.want && HLU.want.id === h.id ? HLU.want.look : h.look || null;   // picks are only a draft until the deeds are used
let hlT = 0;
function hlAsk(id, look) {   // one house command per pace on the server: a tap too soon goes out a moment later. The same look twice uses nothing the second time
  clearTimeout(hlT); HSU.signErr = '';
  const go = () => { if (ONW && !hsSend('house', { op: 'look', id, look: look || {} })) hlT = setTimeout(go, SF_HOUSING.OP_PACE_MS / 2); }; go();
}
ACT.hllookopen = () => { const h = hlAt(); if (!h) return; HLU.on = h.id; HLU.want = null; renderPanel(); };
ACT.hllookback = () => { HLU.on = null; HLU.want = null; renderPanel(); };
ACT.hllook = d => { const h = hlAt(); if (!h || HLU.on !== h.id) return; HLU.want = { id: h.id, look: hlWith(h.plan, hlDraft(h), String(d.k), String(d.c)) }; renderPanel(true); };
ACT.hlundo = () => { HLU.want = null; renderPanel(true); };
ACT.hluse = () => {
  const h = hlAt(); if (!h || HLU.on !== h.id || !HLU.want || HLU.want.id !== h.id) return; const look = HLU.want.look;
  if (ONW) return hlAsk(h.id, look);
  if (hoLook(h, look)) HLU.want = null; renderPanel(true);
};
if (window.__SF) Object.assign(window.__SF, { HLK, HLU, hlArt: k => !!ENVI[k], hlSmokes, hlPanel, hlWith });   // tests/housing-smoke/looks.py
