/* ---------- MP-08h-02: player houses on the client (docs/design/HOUSING.md sections 4.2 and 10, docs/server/HOUSING.md) ----------
   Online (the offline game's houses are src/housing-offline.js, on this file's building, ghost and bar). The server's houses (welcome / resync `houses`, then combat { k: 'house', op: 'add' | 'remove' }) are built with the
   town kit the towns use (game.js kitBuilding / kitBuildingZ / kitBuildingL), so a house looks like the buildings of Mynoc; every
   piece, collider, light and floor tile one adds is remembered so the house can come down again (a refused write, a resync). The
   kit's door is not one of the realm's doors (the server numbers only the world's own doors), so it is taken out of DOORS and kept
   on the house (MP-08h-03): its leaf shows the server's door state, and E or a tap on it asks the server (house { op: 'door' }).
   MP-08h-03 also brings the sign: standing by a house's door (or inside) shows a carved "House sign" button; its window reads the
   sign and, for the owner and co-owners, keeps the lists (co-owners, friends, bans: chosen from the people in view), puts someone
   out, renames, sets the doors open to all or locked, and changes the locks (rekey). The prediction walks against the same walls the server does:
   SF_COLLISION.setHouses with shared/housing.js walls and rects.
   Placing: a deed's (or the surveyor's rod's) bag button opens the survey. A ghost of the plan follows a point 4 m ahead of the
   character (or the last tap on the ground); every change asks the server (house { op: 'survey' }), whose answer tints the
   tiles green or paints the blocked ones red with the reason. Turn (R) swaps the door side, Place (Enter) sends house { op:
   'place' } with the deed, Cancel (Esc) closes it; with the rod, ◀ ▶ cycle the plans. The ghost is drawn in code (no art). */
const HSU = { houses: new Map(), on: false, plan: null, side: 'S', deed: null, rod: false, pin: null, fx: 0, fy: 1, lx: 0, ly: 0,
  key: '', sentKey: '', ans: null, lastOp: 0, placing: false, q: [], lastAsk: '', demolishArm: false, giveArm: null, offer: null, offerT: 0 };
const hsKey = (plan, x, y, side) => plan + '|' + x + '|' + y + '|' + side;
const hsTiles = l => Array.isArray(l) ? l.filter(t => Array.isArray(t) && Number.isInteger(t[0]) && Number.isInteger(t[1])).slice(0, 400) : [];

/* ---- houses standing in the realm ---- */
function hsBuild(v, keep) {   // keep (MP-08h-08, offline): the kit door stays one of the world's doors (src/housing-offline.js)
  const HS = SF_HOUSING, p = HS.plan(v.plan); if (!p || p.later || !HS.SIDES.includes(v.side) || !Number.isInteger(v.x) || !Number.isInteger(v.y)) return null;
  const rs = HS.rects(p, v.x, v.y, v.side), b = HS.bounds(rs);
  if (!(b[0] >= 0 && b[1] >= 0 && b[2] <= W && b[3] <= H)) return null;
  const keys = []; for (let y = Math.max(0, b[1] - 3); y <= Math.min(H - 1, b[3] + 3); y++) for (let x = Math.max(0, b[0] - 3); x <= Math.min(W - 1, b[2] + 3); x++) keys.push(y * W + x);
  const pc0 = new Map(keys.map(k => [k, (PIECES.get(k) || []).length])), ec0 = new Map(keys.map(k => [k, (ECOL.get(k) || []).length]));
  const tiles = []; for (const r of rs) for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) tiles.push([x, y, map[y * W + x]]);
  const d0 = DOORS.length, l0 = LIGHTS.length, k0 = KBUILD.length, b0 = BUILD.length;
  const f = p.foot[v.side], m = f[0], turned = v.side === 'E' || v.side === 'W', ch = hlChimney(p, m, v.x + m[0], v.y + m[1], turned);   // the look: src/houselooks.js
  try {
    const kmat = hlKit(v.plan, v.look);
    if (p.l && f[1]) {
      const wg = f[1];
      kitBuildingL(v.x + m[0], v.y + m[1], m[2], m[3], v.side, p.mat, 'house', { wing: { at: turned ? (wg[1] === m[1] ? 'N' : 'S') : (wg[0] === m[0] ? 'W' : 'E'), w: wg[2], d: wg[3] }, kmat, chimney: ch });
    } else kitBuilding(v.x + m[0], v.y + m[1], m[2], m[3], v.side, p.mat, 'house', { kmat, chimney: ch });
    hlFinish(v, p, rs, ch);
  } catch (e) { console.error(e); }
  const rec = { v, rs, tiles, pieces: [], ecol: [], lights: LIGHTS.slice(l0), kb: KBUILD.slice(k0), bd: BUILD.slice(b0), door: null };
  for (const k of keys) { const a = PIECES.get(k), n = pc0.get(k); if (a && a.length > n) rec.pieces.push([k, a.slice(n)]); const c = ECOL.get(k), e = ec0.get(k); if (c && c.length > e) rec.ecol.push([k, c.slice(e)]); }
  for (const d of keep ? DOORS.slice(d0) : DOORS.splice(d0)) { if (!rec.door) rec.door = d; if (keep) continue; for (const [k, a] of DOORK) { const i = a.indexOf(d); if (i >= 0) { a.splice(i, 1); if (!a.length) DOORK.delete(k); } } }
  hlWindows(rec.pieces, v.look);
  if (!keep) hsDoorShow(rec);
  for (const o of rec.kb) o.house = v.id;
  for (const l of LIGHTS) if (l.x > b[0] - 12 && l.x < b[2] + 12 && l.y > b[1] - 12 && l.y < b[3] + 12) l._dlK = -1;   // which house a lamp hangs in is looked up again (src/daylight.js): a new look builds the house anew
  try { NAV.epoch++; } catch (e) { }
  return rec;
}
function hsUnbuild(rec) {
  const drop = (m, k, list) => { const a = m.get(k); if (!a) return; const s = new Set(list), b = a.filter(o => !s.has(o)); if (b.length) m.set(k, b); else m.delete(k); };
  for (const [k, l] of rec.pieces) drop(PIECES, k, l);
  for (const [k, l] of rec.ecol) drop(ECOL, k, l);
  const cut = (arr, list) => { for (const o of list) { const i = arr.indexOf(o); if (i >= 0) arr.splice(i, 1); } };
  cut(LIGHTS, rec.lights); cut(KBUILD, rec.kb); cut(BUILD, rec.bd);
  for (const [x, y, t] of rec.tiles) tSet(x, y, t);
  try { NAV.epoch++; } catch (e) { }
}
function hsRecollide() {
  if (!ONW || !ONW.world) return;
  SF_COLLISION.setHouses(ONW.world, [...HSU.houses.values()].map(r => ({ walls: SF_HOUSING.walls(r.v.plan, r.v.x, r.v.y, r.v.side, !r.v.door), floor: r.rs })));   // MP-08h-03: a shut door walls the doorway, as on the server
}
/* MP-08h-03: the kit door's leaf shows whether the server has the door open */
function hsDoorShow(rec) { const d = rec && rec.door; if (!d || !d.leaf) return; const open = !!rec.v.door; if (d.open !== open && typeof DOORS_SHUT === 'number') DOORS_SHUT += open ? -1 : 1; d.open = open; d.leaf.id = open ? d.openId : 'door_closed_' + (d.axis || 'x'); try { NAV.epoch++; } catch (e) { } }
function hsAdd(v, quiet) {
  if (!v || typeof v.id !== 'string') return; const old = HSU.houses.get(v.id);
  if (old) { if (old.v.plan === v.plan && old.v.x === v.x && old.v.y === v.y && old.v.side === v.side && SF_HOUSING.lookKey(old.v.look) === SF_HOUSING.lookKey(v.look)) { const dc = !old.v.door !== !v.door; old.v = v; if (dc) { hsDoorShow(old); if (!quiet) hsRecollide(); } return; } hsUnbuild(old); HSU.houses.delete(v.id); }
  const rec = hsBuild(v); if (rec) HSU.houses.set(v.id, rec);
  if (!quiet) hsRecollide();
}
function hsRemove(id) { const r = HSU.houses.get(id); if (!r) return; hsUnbuild(r); HSU.houses.delete(id); hsRecollide(); }
/* the welcome, a reconnect or a resync: the realm's houses as they stand now replace ours */
function hsSetAll(list) {
  if (!Array.isArray(list)) return; const want = new Map(list.filter(v => v && typeof v.id === 'string').map(v => [v.id, v]));
  for (const id of [...HSU.houses.keys()]) if (!want.has(id)) { hsUnbuild(HSU.houses.get(id)); HSU.houses.delete(id); }
  for (const v of want.values()) hsAdd(v, true);
  hsRecollide();
}

/* ---- the survey and placing ---- */
function hsBagBtn(it) {
  if (!it) return ''; const d = SF.ITEMS[it.id];   // MP-08h-08: offline too (src/housing-offline.js) if (!d) return '';
  return d.deed ? btn('hsuse', 'Place house', { u: it.uid }) : d.survey ? btn('hsuse', 'Survey land', { u: it.uid }) : '';
}
function hsStart(u) {
  if (P.ghost) return log('The dead cannot build.', '#ffb070');
  const it = P.pack.items.find(i => i.uid === +u); if (!it) return; const d = SF.ITEMS[it.id];
  const plans = Object.keys(SF_HOUSING.PLANS).filter(k => !SF_HOUSING.PLANS[k].later);
  if (d.deed) { HSU.plan = d.deed; HSU.deed = it; HSU.rod = false; }
  else if (d.survey) { HSU.plan = HSU.plan && plans.includes(HSU.plan) ? HSU.plan : plans[0]; HSU.deed = null; HSU.rod = true; }
  else return;
  try { closePanel(); } catch (e) { }
  HSU.on = true; HSU.side = 'S'; HSU.pin = null; HSU.ans = null; HSU.sentKey = ''; HSU.lx = P.x; HSU.ly = P.y;
  log(HSU.rod ? 'The rod shows where a house may stand. Walk, or tap the ground; ◀ ▶ change the plan.' : 'Walk, or tap the ground, to choose the spot. Turn (R) swaps the door, Place (Enter) builds.', '#e8d8b0');
  hsBarRender();
}
function hsStop() { HSU.on = false; HSU.deed = null; HSU.ans = null; HSU.pin = null; HSU.placing = false; const el = $('#hsbar'); if (el) el.hidden = true; }
/* online the bag is made anew whenever the server sends it: the deed is followed by its server id. back: after a dropped connection,
   when the answer to Place may have been lost with the line: a deed that is gone was built, one still here may be placed again */
function hsDeedTrack(back) {
  if (!HSU.on || !HSU.deed) return;
  const it = P.pack.items.find(i => i.sid && i.sid === HSU.deed.sid);
  if (it) { HSU.deed = it; if (back && HSU.placing) { HSU.placing = false; HSU.sentKey = ''; hsBarRender(); } return; }
  if (back) { const built = HSU.placing; hsStop(); log(built ? 'Your house stands. The key is in your backpack.' : 'The deed is no longer in your backpack.', built ? '#7ee08a' : '#ffb070'); }
}
/* the line came back: an open sign or storage window is asked for again (an answer may have been lost with it, and the window showed
   things put away as still in the bag) */
function hsBack() {
  const op = PANEL === 'hstore' ? 'storage' : PANEL === 'hsign' ? 'sign' : '', id = op === 'sign' ? HSU.signFor : HSU.storeFor; if (!op || !id) return;
  hsPress({ op, id });   // waits its turn: the Decorate button asks at the same moment
}
/* where the footprint stands now: its corner tile, from the point 4 m ahead (or the tap) */
function hsSpot() {
  const p = SF_HOUSING.plan(HSU.plan); if (!p) return null;
  const rs = SF_HOUSING.rects(p, 0, 0, HSU.side), b = SF_HOUSING.bounds(rs);
  const c = HSU.pin || { x: P.x + HSU.fx * 4, y: P.y + HSU.fy * 4 };
  return { x: Math.round(c.x - b[2] / 2), y: Math.round(c.y - b[3] / 2) };
}
const hsWait = () => HSU.lastOp + SF_HOUSING.OP_PACE_MS + 30 - Date.now();   // ms until the next house command may go
function hsSend(type, p) {
  if (hsWait() > 0) return false;
  HSU.lastOp = Date.now(); HSU.lastAsk = JSON.stringify(p); return owSend(type, p);
}
/* a button pressed while the last request (the page asks for things by itself too) still holds the pace waits its turn, a few of them in
   order (#734: it was lost). The same press over again is a double tap: that one is dropped (no()), so nothing is paid or given twice.
   Without no() it is the page's own question, asked again because the answer changed */
function hsPress(p, no) {
  const Q = HSU.q, k = JSON.stringify(p), wait = hsWait() > 0;
  if (!Q.length && !wait) { if (!hsSend('house', p) && no) no(); return; }
  if (Q.length > 3 || k === (Q.length ? JSON.stringify(Q[Q.length - 1]) : no ? HSU.lastAsk : '')) { if (no) no(); return; }
  Q.push(p); if (Q.length === 1) hsPump();
}
function hsPump() { setTimeout(() => { const Q = HSU.q; if (hsWait() <= 0) hsSend('house', Q.shift()); if (Q.length) hsPump(); }, Math.max(20, hsWait())); }   // the line lost meanwhile: hsSend drops it
function hsTurn() { const S = SF_HOUSING.SIDES; HSU.side = S[(S.indexOf(HSU.side) + 1) % S.length]; HSU.ans = null; hsBarRender(); }
function hsPlan(step) {
  if (!HSU.rod) return; const plans = Object.keys(SF_HOUSING.PLANS).filter(k => !SF_HOUSING.PLANS[k].later);
  HSU.plan = plans[(plans.indexOf(HSU.plan) + step + plans.length) % plans.length]; HSU.ans = null; hsBarRender();
}
function hsPlace() {
  if (!HSU.on || HSU.rod) return;
  if (!ONW) return hoPlace();   // MP-08h-08: the offline game builds it here
  const it = HSU.deed; if (!it || !it.sid || !P.pack.items.includes(it)) { log('The deed is no longer in your backpack.', '#ffb070'); return hsStop(); }
  const s = hsSpot(); if (!s) return;
  if (HSU.placing) return; HSU.placing = true; hsBarRender();   // no survey goes out meanwhile (one house op per pace on the server)
  const go = last => { if (HSU.on && hsSend('house', { op: 'place', deed: it.sid, x: s.x, y: s.y, side: HSU.side })) return true; if (last) { HSU.placing = false; hsBarRender(); } return false; };
  if (!go(false)) setTimeout(() => go(true), SF_HOUSING.OP_PACE_MS + 60);
}
/* each frame while surveying: follow the character's heading, ask the server when the spot changed */
function hsTick() {
  if (!HSU.on || !P) return null;
  if (P.ghost) { hsStop(); return null; }
  const dx = P.x - HSU.lx, dy = P.y - HSU.ly, dd = Math.hypot(dx, dy);
  if (dd > .15) { HSU.fx = dx / dd; HSU.fy = dy / dd; HSU.lx = P.x; HSU.ly = P.y; if (HSU.pin && Math.hypot(P.x - HSU.pin.x, P.y - HSU.pin.y) > SF_HOUSING.PLACE_REACH + 4) HSU.pin = null; }
  const s = hsSpot(); if (!s) return null;
  HSU.key = hsKey(HSU.plan, s.x, s.y, HSU.side);
  if (!HSU.placing && HSU.key !== HSU.sentKey && (ONW ? hsSend('house', { op: 'survey', plan: HSU.plan, x: s.x, y: s.y, side: HSU.side }) : hoSurvey(s))) HSU.sentKey = HSU.key;   // MP-08h-08: offline the game judges the ground (src/housing-offline.js)
  return s;
}
/* game.js drawOverlay: the ghost (tinted tiles and the wall outline), drawn in code */
function hsDrawGhost(g, S) {
  const s = hsTick(); if (!s) return;
  const HS = SF_HOUSING, rs = HS.rects(HSU.plan, s.x, s.y, HSU.side), a = HSU.ans && HSU.ans.key === HSU.key ? HSU.ans : null;
  const ok = !!(a && a.ok), red = new Set(a && !a.ok ? (a.tiles || []).map(t => t[0] + ',' + t[1]) : []);
  const dia = (x, y) => { const p = [S(x, y), S(x + 1, y), S(x + 1, y + 1), S(x, y + 1)]; g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < 4; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); };
  g.save();
  for (const r of rs) for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) {
    dia(x, y); g.fillStyle = !a ? 'rgba(232,216,176,.22)' : ok ? 'rgba(110,200,110,.32)' : red.has(x + ',' + y) ? 'rgba(220,70,60,.45)' : 'rgba(232,216,176,.22)'; g.fill();
  }
  for (const k of red) { const [x, y] = k.split(',').map(Number); if (HS.inside(rs, x, y)) continue; dia(x, y); g.fillStyle = 'rgba(220,70,60,.35)'; g.fill(); }
  g.lineWidth = 2; g.strokeStyle = ok ? '#8fe08a' : a ? '#ff8a6a' : '#e8d8b0';
  for (const w of HS.walls(HSU.plan, s.x, s.y, HSU.side)) { const p = [S(w[0], w[1]), S(w[2], w[1]), S(w[2], w[3]), S(w[0], w[3])]; g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < 4; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.stroke(); }
  const dr = HS.doorOf(HSU.plan, s.x, s.y, HSU.side); if (dr) { const q = dr.axis === 'x' ? S(dr.x + .5, dr.y) : S(dr.x, dr.y + .5); g.fillStyle = '#f0c94a'; g.beginPath(); g.arc(q[0], q[1], 4, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
/* owTap: a tap on the ground moves the ghost there while surveying */
function hsTap(sx, sy) {
  if (!HSU.on) return false; const w = screenToWorld(sx, sy);
  if (Math.hypot(w.x - P.x, w.y - P.y) > SF_HOUSING.PLACE_REACH + 4) { log('Too far away to survey.', '#ffb070'); return true; }
  HSU.pin = { x: w.x, y: w.y }; return true;
}
/* a house changed hands, or you were put on one of its lists: what you may do there was asked before that and no longer holds (the new
   owner of a house was still a visitor to the Decorate button until they came back another day), so it is asked again */
function hsStandingNew(id) {
  if (HSU.store && HSU.store.id === id) HSU.store = null; if (typeof DEC !== 'undefined') DEC.asked.delete(id);
  if (typeof PANEL !== 'undefined' && (PANEL === 'hstore' && HSU.storeFor === id || PANEL === 'hsign' && HSU.signFor === id)) hsBack();   // #734: the open sign too (it went on saying "You own this house" after the house was given away)
}
/* combat { k: 'house' } from the server */
function hsNews(p) {
  if (p.op === 'add') { if (p.h && HLU.want && HLU.want.id === p.h.id && SF_HOUSING.lookKey(p.h.look) === SF_HOUSING.lookKey(HLU.want.look)) HLU.want = null; const had = p.h && HSU.houses.get(p.h.id); if (had && had.v.owner !== p.h.owner) hsStandingNew(p.h.id); const fresh = p.h && !HSU.houses.has(p.h.id); hsAdd(p.h); if (fresh && HSU.houses.has(p.h.id)) WFX.built(SF_HOUSING.rects(p.h.plan, p.h.x, p.h.y, p.h.side)); const th = p.h && HSU.things.get(p.h.id); if (th && th.some(t => t && t.d === SF_HOUSING.LIBRARY.TOME)) hsLibAsk(p.h.id); return; }   // SBX-2: made public or private: who may use its library changed
  if (p.op === 'remove') { hsRemove(p.id); HSU.things.delete(p.id); if (typeof fnClear === 'function') fnClear('on:' + p.id); if (HSU.offer && HSU.offer.id === p.id) hsOfferHide(); if (HSU.signFor === p.id && typeof PANEL !== 'undefined' && PANEL === 'hsign') closePanel(); return; }
  if (p.op === 'survey') { HSU.ans = { key: hsKey(p.plan, p.x, p.y, p.side), ok: !!p.ok, msg: String(p.msg || ''), tiles: hsTiles(p.tiles) }; hsBarRender(); return; }
  if (p.op === 'blocked') { HSU.placing = false; if (HSU.on) HSU.ans = { key: HSU.key, ok: false, msg: String(p.msg || ''), tiles: hsTiles(p.tiles) }; log(p.msg || 'The house cannot stand there.', '#ffb070'); hsBarRender(); return; }
  if (p.op === 'placed') { hsStop(); log(p.msg || 'Your house stands.', '#7ee08a'); try { snd('door.wood.close', { key: 'P' }); } catch (e) { } return; }
  if (p.op === 'refused') { log(p.msg || 'The house could not be saved.', '#ffb070'); return; }
  /* MP-08h-03 */
  if (p.op === 'door') { const r = HSU.houses.get(p.id); if (!r) return; r.v.door = p.open ? 1 : 0; hsDoorShow(r); hsRecollide(); const d = r.door;
    if (d && !p.late) try { sndAt(p.open ? 'door.' + d.mat + '.open' : 'door.' + d.mat + '.close', { x: d.x + .1, y: d.y }, { key: 'door' + d.key }); } catch (e) { } return; }
  if (p.op === 'sign') { if (!p.s || typeof p.s.id !== 'string') return; HSU.sign = p.s; HSU.signErr = ''; if (typeof PANEL !== 'undefined' && PANEL === 'hsign') renderPanel(true); return; }
  if (p.op === 'done') { HSU.rekeyArm = false; HSU.demolishArm = false; HSU.giveArm = null; if (p.msg) log(p.msg, '#7ee08a'); return; }
  if (p.op === 'offer') { if (typeof p.id === 'string') { hsOfferShow(p); log((p.from || 'Someone') + ' offers you ' + (p.name || 'a house') + '.', '#e8d8b0'); } return; }   /* MP-08h-06 */
  /* MP-08h-04: the house's lock downs and secure containers where they stand (everyone), and the storage window (you) */
  if (p.op === 'things') { if (typeof p.id === 'string' && Array.isArray(p.t)) { HSU.things.set(p.id, p.t.slice(0, 600)); if (typeof fnShow === 'function') fnShow('on:' + p.id, HSU.things.get(p.id), p.w === 1); if (p.t.some(t => t && t.d === SF_HOUSING.LIBRARY.TOME)) hsLibAsk(p.id); } return; }   // SBX-2: a rune library stands here: ask what it holds   // SBX-1a: its furniture stands as itself   // shown on coming in (may come before the house itself)
  if (p.op === 'storage') { if (!p.s || typeof p.s.id !== 'string') return; HSU.store = p.s; HSU.storeErr = ''; hsLibSet(p.s); if (typeof PANEL !== 'undefined' && PANEL === 'mtome') renderPanel(true); if (typeof PANEL !== 'undefined' && PANEL === 'hstore') renderPanel(true); return; }
  /* MP-08h-05: a week paid, a week that could not be paid, a warning at login, the fall */
  if (p.op === 'upkeep') { if (p.msg) log(String(p.msg), p.warn || /fallen|owes|could not|not seen/.test(String(p.msg)) ? '#ffb070' : '#e8d8b0'); if (typeof PANEL !== 'undefined' && PANEL === 'hsign' && HSU.signFor === p.id) hsBack(); return; }
  if (p.op === 'listed') hsStandingNew(p.id);
  if (p.op === 'listed' || p.op === 'ejected') { log(p.msg || '', p.op === 'listed' && p.list !== 'bans' ? '#7ee08a' : '#ffb070'); if (p.op === 'ejected' && typeof PANEL !== 'undefined' && PANEL === 'hsign') closePanel(); return; }
}

/* ---- MP-08h-03: the house's door ---- */
const hsDoorMid = d => d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y];
/* the house door within r of the character (E), nearest first */
function hsNearDoor(r) { let best = null, bd = r || 1.6; for (const rec of HSU.houses.values()) { const d = rec.door; if (!d) continue; const [mx, my] = hsDoorMid(d), dd = Math.hypot(mx - P.x, my - P.y); if (dd < bd) { bd = dd; best = rec; } } return best; }
/* the house door a tap lands on (the leaf stands about a storey above its edge, as game.js doorAtScreen) */
function hsDoorAtScreen(wx, wy) { for (const rec of HSU.houses.values()) { const d = rec.door; if (!d) continue; const [mx, my] = hsDoorMid(d), X = SX(mx, my), Y = SY(mx, my); if (Math.abs(wx - X) < 22 && wy < Y + 8 && wy > Y - 76) return rec; } return null; }
function hsUseDoor(rec) {
  if (!rec || !ONW) return false; if (P.ghost) { log('You cannot do that as a ghost.', '#ffb070'); return true; }
  const [mx, my] = hsDoorMid(rec.door); if (Math.hypot(mx - P.x, my - P.y) > 2.2) { log('Walk up to the door.'); return true; }
  if (GT < (rec.ask || 0)) return true; rec.ask = GT + .45;
  hsSend('house', { op: 'door', id: rec.v.id, open: !rec.v.door }); return true;
}

/* ---- MP-08h-03: the sign ---- */
/* the house whose sign is within reach (the point outside its door) or whose floor you stand on */
function hsSignNear() {
  const HS = SF_HOUSING, fx = Math.floor(P.x), fy = Math.floor(P.y); let best = null, bd = HS.SIGN_REACH + .3;
  for (const rec of HSU.houses.values()) {
    if (HS.inside(rec.rs, fx, fy)) return rec;
    const q = HS.outside(HS.doorOf(rec.v.plan, rec.v.x, rec.v.y, rec.v.side)), d = Math.hypot(q.x - P.x, q.y - P.y); if (d < bd) { bd = d; best = rec; }
  }
  return best;
}
/* each frame (game.js drawOverlay): the carved "House sign" button while a sign is in reach */
function hsFrame() {
  let el = $('#hssign'); const rec = ONW && P && !P.ghost && !HSU.on && !(typeof PANEL !== 'undefined' && PANEL === 'hsign') ? hsSignNear() : null;   /* hidden while the sign window is open: it sat over the window */
  if (!rec) { if (el && !el.hidden) el.hidden = true; return; }
  if (!el) { el = document.createElement('button'); el.id = 'hssign'; el.type = 'button'; el.className = 'ccb sm'; document.body.appendChild(el); el.addEventListener('click', e => { e.preventDefault(); if (el.dataset.id) hsOpenSign(el.dataset.id); }); }
  const said = 'House sign: ' + String(rec.v.name || 'a house') + (rec.v.pub ? ' (public)' : '');   /* SBX-2: a public house says so */
  if (el.dataset.id !== rec.v.id || el.dataset.said !== said) { el.dataset.id = rec.v.id; el.dataset.said = said; el.textContent = said; el.setAttribute('aria-label', 'Read the sign of ' + String(rec.v.name || 'the house')); }   /* the name too: a house renamed or given away kept the old one on the button */
  if (el.hidden) el.hidden = false;
}
function hsOpenSign(id) {
  if (!ONW) return; HLU.on = null; HSU.signFor = id; HSU.signErr = ''; HSU.rekeyArm = false; HSU.demolishArm = false; HSU.giveArm = null; if (!HSU.sign || HSU.sign.id !== id) HSU.sign = null;
  if (!hsSend('house', { op: 'sign', id })) setTimeout(() => hsSend('house', { op: 'sign', id }), SF_HOUSING.OP_PACE_MS + 60);
  uiOpen('hsign');
}
const HS_LIST_N = { coowners: 'Co-owners', friends: 'Friends', bans: 'Banned' };
function hsSignPanel() {
  if (!ONW) return null; const s = HSU.sign && HSU.sign.id === HSU.signFor ? HSU.sign : null;
  if (!s) return ['House sign', '<p class="note">Reading the sign…</p>'];
  const near = [...ONW.remotes.values()].filter(e => e.kind === 'remote' && Number.isInteger(e.nid) && !e.ghost).sort((a, b) => dist(a, P) - dist(b, P)).filter(e => dist(e, P) < 24).slice(0, 10);
  const at = HSU.houses.get(s.id); if (HLU.on === s.id && s.role === 'owner' && at) return ['House looks', (HSU.signErr ? `<p class="note" style="color:#ffb070" role="alert">${esc(HSU.signErr)}</p>` : '') + hlPanel(at.v.plan, at.v.look, 'hllookback', hlDraft(at.v))];
  return ['House sign', hsSignHtml(s, near)];
}
/* the sign window's body (s: the server's sign view; near: the people in view, nearest first) */
function hsSignHtml(s, near) {
  const own = s.role === 'owner', co = own || s.role === 'coowner', roleN = { owner: 'You own this house.', coowner: 'You are a co-owner.', friend: 'You are a friend of the house.', banned: 'You are banned from this house.', anyone: '' }[s.role] || '';
  let h = HSU.signErr ? `<p class="note" style="color:#ffb070" role="alert">${esc(HSU.signErr)}</p>` : '';
  h += `<div class="row"><span class="nm"><b>${esc(s.name)}</b><br><span class="note">${esc(s.plan)} of ${esc(s.owner)} · ${esc(s.cond)}</span></span></div>`;
  h += `<p class="note">${esc(roleN)} ${s.doors === 'open' ? 'A public house: its doors open to anyone' : 'A private house: its doors are locked'}${s.key ? '; you carry a key' : ''}.${s.pending ? ' The house is still being saved.' : ''}</p>`;   /* SBX-2: public or private */
  h += `<div class="acts">${btn('hsdoor', s.door ? 'Shut the door' : 'Open the door')}${btn('hsstore', 'Storage')}</div>`;   /* MP-08h-04 */
  if (own) {
    h += '<div class="sec">House</div>';
    h += `<div class="row"><input id="hsname" maxlength="${SF_HOUSING.NAME_MAX}" value="${esc(s.name)}" aria-label="House name" style="flex:1;min-width:0;background:#140d08;border:1px solid #6f5631;color:#efe2c4;border-radius:5px;font:inherit;padding:5px">${btn('hsname', 'Rename')}</div>`;
    h += `<div class="acts">${btn('hsdoors', s.doors === 'open' ? 'Make it private' : 'Open it to the public', { o: s.doors === 'open' ? '0' : '1' })}${btn('hsrekey', HSU.rekeyArm ? 'Pay ' + s.fee + ' gold: change the locks' : 'Change the locks…', {}, HSU.rekeyArm ? 'ac' : '')}</div>`;
    h += `<div class="acts">${btn('hllookopen', 'House looks…')}</div>`;   /* roof, garden, windows …: src/houselooks.js */
    h += `<p class="note">A public house lets anyone in (never the banned), and the nearest town's crier calls it. A rune tome you lock down becomes a rune library: whoever may come in can travel from it and spend its charges.</p>`;   /* SBX-2 */
    h += `<p class="note">Changing the locks makes every old key useless (${s.fee} gold, backpack then bank) and gives you two new keys.</p>`;
    /* MP-08h-06: fold the house back into its deed (a second tap confirms) */
    h += `<div class="acts">${btn('hsdemolish', HSU.demolishArm ? 'Yes: turn it back into its deed' : 'Turn back into a deed…', {}, HSU.demolishArm ? 'ac' : '')}</div>`;
    h += `<p class="note">Stand inside, a minute out of combat, with nothing locked down or secured and nothing owed. The deed and the upkeep purse come back to you; the architect buys deeds back at ${Math.round(SF_HOUSING.BUYBACK_RATE * 100)} % of the price.</p>`;
  }
  if (s.up) h += hsUpkeepHtml(s.up);   /* MP-08h-05 */
  if (s.lists) for (const l of ['coowners', 'friends', 'bans']) {
    const arr = s.lists[l] || []; if (!co && !arr.length) continue;
    h += `<div class="sec">${HS_LIST_N[l]} <span class="note">${arr.length}/${(s.caps || {})[l] || ''}</span></div>`;
    if (!arr.length) h += '<p class="note">Nobody.</p>';
    for (const e of arr) { const may = e.you ? l !== 'bans' : l === 'coowners' ? own : co;
      h += `<div class="row"><span class="nm">${esc(e.name)}${e.you ? ' (you)' : ''}</span>${may ? btn('hsunlist', e.you ? 'Leave' : 'Remove', { l, r: e.ref }) : ''}</div>`; }
  }
  if (co) {
    h += '<div class="sec">People near you</div>';
    if (!near.length) h += '<p class="note">Nobody is near. Stand by someone to add them.</p>';
    for (const e of near) h += `<div class="row"><span class="nm">${esc(e.name || 'Someone')}</span><span class="v">${dist(e, P).toFixed(0)} m</span></div><div class="acts">${btn('hslist', 'Friend', { l: 'friends', n: e.nid })}${own ? btn('hslist', 'Co-owner', { l: 'coowners', n: e.nid }) : ''}${btn('hslist', 'Ban', { l: 'bans', n: e.nid })}${btn('hseject', 'Put out', { n: e.nid })}${own ? btn('hsgive', HSU.giveArm === e.nid ? 'Yes: give the house' : 'Give house…', { n: e.nid }, HSU.giveArm === e.nid ? 'ac' : '') : ''}</div>`;
    h += '<p class="note">Friends open the locked doors and may log out here at once; co-owners also keep the lists. A ban reaches someone in the house or at its door, and puts them out.</p>';
    if (own) h += `<p class="note">Giving the house away: they must stand within ${SF_HOUSING.TRANSFER.REACH} m of you and accept. The lists are cleared and the locks changed for them.</p>`;
  }
  return h;
}
PANELS.hsign = hsSignPanel;

/* ---- MP-08h-04: what the house holds (docs/design/HOUSING.md section 6) ----
   The sign window's Storage button opens a carved-wood window that shows what the server sent (house { op: 'storage' }): how many
   lock downs and secure containers the house uses, and to the owner and co-owners every lock down (Release) and what in their backpack
   can be locked down where they stand (Lock down; a lockbox can also be secured). A secure container shows its contents and the
   backpack's goods (Put, Take) to those its access lets in, standing within reach; the owner and co-owners set who opens it. Lock
   downs and secure containers are drawn where they stand while you are inside the house (the house's own fittings come with the art
   batch, MP-08h-10). Every button is one house command; the server checks everything. */
HSU.store = null; HSU.storeFor = null; HSU.storeErr = ''; HSU.things = new Map();   // things: house id → its lock downs where they stand, as last shown
const hsStoreCur = () => HSU.store && HSU.store.id === HSU.storeFor ? HSU.store : null;
function hsOpenStore(id) {
  if (!ONW) return; HSU.storeFor = id; HSU.storeErr = ''; if (!HSU.store || HSU.store.id !== id) HSU.store = null;
  if (!hsSend('house', { op: 'storage', id })) setTimeout(() => hsSend('house', { op: 'storage', id }), SF_HOUSING.OP_PACE_MS + 60);
  uiOpen('hstore');
}
/* SBX-2, rune libraries: the storage view's lib (the tomes this character may use) kept as items in src/magic.js LIB, one stable item per
   tome (its uid stays while the panels are open); asked for on coming into a house where one stands (at most every few seconds) */
const HS_LIB = { items: new Map(), asked: new Map() };
function hsLibSet(s) {
  if (typeof LIB === 'undefined') return; const keep = new Set();
  for (const o of Array.isArray(s.lib) ? s.lib.slice(0, 100) : []) {
    if (!o || typeof o.id !== 'string' || o.itemDef !== SF_HOUSING.LIBRARY.TOME) continue;
    let it = HS_LIB.items.get(o.id); if (!it) { it = SF.newItem(o.itemDef, 1); HS_LIB.items.set(o.id, it); }
    for (const k of ['runes', 'charges', 'name', 'hue']) delete it[k]; Object.assign(it, o.props || {}, { sid: o.id, id: o.itemDef, qty: 1 });
    LIB.at.set(it, { house: s.id, sid: o.id, x: +o.x || 0, y: +o.y || 0 }); keep.add(o.id);
  }
  for (const [sid, it] of HS_LIB.items) if (!keep.has(sid) && LIB.at.get(it) && LIB.at.get(it).house === s.id) HS_LIB.items.delete(sid);
  LIB.list = [...HS_LIB.items.values()];
}
function hsLibAsk(id) { const r = HSU.houses.get(id), v = r && r.v; if (!v || !P || !SF_HOUSING.inside(SF_HOUSING.rects(v.plan, v.x, v.y, v.side), Math.floor(P.x), Math.floor(P.y))) return;   // only from inside it
  const t = HS_LIB.asked.get(id) || 0, now = Date.now(); if (now - t < 4000) return; HS_LIB.asked.set(id, now); hsSend('house', { op: 'storage', id }); }
const hsReach = (o, r) => Math.hypot((+o.x || 0) - P.x, (+o.y || 0) - P.y) <= (r || SF_HOUSING.STORE.REACH);
function hsStoreItem(o) { return Object.assign(SF.newItem(o.itemDef, o.qty), o.props || {}); }
function hsStorePanel() {
  if (!ONW) return null; const s = hsStoreCur(); if (!s) return ['House storage', '<p class="note">Looking around the house…</p>'];
  return ['House storage', hsStoreHtml(s)];
}
/* the window's body (s: the server's storage view) */
function hsStoreHtml(s) {
  const HS = SF_HOUSING, co = s.role === 'owner' || s.role === 'coowner', R = s.reach || HS.STORE.REACH;
  let h = HSU.storeErr ? `<p class="note" style="color:#ffb070" role="alert">${esc(HSU.storeErr)}</p>` : '';
  h += `<p class="note">Lock downs ${s.down}/${s.downCap} · secure containers ${s.secure}/${s.secureCap}.${s.neglected ? ' The house owes upkeep: nothing more can be locked down.' : ''}</p>`;
  if (!s.inside) h += '<p class="note">Step inside to use what the house holds.</p>';
  for (const o of s.lib || []) {   // SBX-2: the rune libraries this character may use
    const it = HS_LIB.items.get(o.id), near = hsReach(o, SF_HOUSING.LIBRARY.REACH), M = SF.MAGERY;
    h += `<div class="sec">Rune library <span class="note">${M.tomeRunes(o.props || {}).length} place${M.tomeRunes(o.props || {}).length === 1 ? '' : 's'} · ${M.chargesText(o.props || {})}</span></div>`;
    h += it && near && s.inside ? `<div class="acts">${btn('mtome', 'Open', { u: it.uid }, 'ac')}</div>` : '<p class="note">Walk up to the tome to travel from it.</p>';
  }
  for (const b of s.boxes || []) {
    const it = hsStoreItem(b), near = hsReach(b, R);
    h += `<div class="sec">${esc(iname(it))} <span class="note">${b.n}/${s.box} · opens for ${esc(HS.ACCESS_N[b.acc] || b.acc)}</span></div>`;
    if (co) h += `<div class="acts">${HS.ACCESS.filter(x => x !== b.acc && (x !== 'owner' || s.role === 'owner')).map(x => btn('hsacc', 'For ' + HS.ACCESS_N[x], { b: b.id, x })).join('')}</div>`;
    if (!b.open) { h += '<p class="note">Locked to you.</p>'; continue; }
    if (!near) h += '<p class="note">Walk up to it to put things in or take them out.</p>';
    h += (b.in || []).map(o => { const t = hsStoreItem(o); return `<div class="row">${rowIcon(t)}<span class="nm">${esc(iname(t))}</span>${near ? btn('hstake', 'Take', { s: o.id }) : ''}</div>`; }).join('') || '<p class="note">Empty.</p>';
    if (near) {
      const goods = P.pack.items.filter(i => i && i.sid && !HS.putRefusal({ role: s.role, access: b.acc, inside: true, n: 0, it: i, def: SF.ITEMS[i.id] }));
      if (goods.length) h += `<p class="note">Put in from your backpack:</p>` + goods.map(i => `<div class="row">${rowIcon(i)}<span class="nm">${esc(iname(i))}</span>${btn('hsput', 'Put', { b: b.id, s: i.sid })}</div>`).join('');
    }
    if (co && near && !b.n) h += `<div class="acts">${btn('hsrelease', 'Release the container', { s: b.id })}</div>`;
  }
  if (co) {
    h += `<div class="sec">Locked down <span class="note">${s.down}/${s.downCap}</span></div>`;
    h += (s.items || []).map(o => { const t = hsStoreItem(o), near = hsReach(o, R); return `<div class="row">${rowIcon(t)}<span class="nm">${esc(iname(t))}</span>${near ? btn('hsrelease', 'Release', { s: o.id }) : '<span class="note">walk up to it</span>'}</div>` + (near && s.inside && SF.FURN && typeof fnArrangeBtns === 'function' ? `<div class="acts">${fnArrangeBtns(t, 'hsarrange', { s: o.id })}</div>` : ''); }).join('') || '<p class="note">Nothing yet.</p>';
    if (s.inside) {
      const used = { down: s.down, secure: s.secure };
      const goods = P.pack.items.filter(i => i && i.sid && !HS.storeItemRefusal(i, SF.ITEMS[i.id]));
      h += '<div class="sec">From your backpack</div><p class="note">A lock down stays where you stand: nobody picks it up or steals it. It can then be moved, raised, lowered and turned (Decorate, inside the house). A secured lockbox keeps things for the people you choose.</p>';
      h += goods.map(i => { const d = SF.ITEMS[i.id], dn = !HS.downRefusal({ role: s.role, inside: true, plan: HSU.houses.get(s.id) ? HSU.houses.get(s.id).v.plan : '', used, it: i, def: d });
        const sc = HS.isBox(i) && !HS.downRefusal({ role: s.role, inside: true, plan: HSU.houses.get(s.id) ? HSU.houses.get(s.id).v.plan : '', used, it: i, def: d, secure: true });
        return dn || sc ? `<div class="row">${rowIcon(i)}<span class="nm">${esc(iname(i))}</span>${dn ? btn('hsdown', 'Lock down', { s: i.sid }) : ''}${sc ? btn('hssecure', 'Secure', { s: i.sid }) : ''}</div>` : ''; }).join('') || '<p class="note">Nothing in your backpack can be locked down.</p>';
    }
  }
  return h;
}
PANELS.hstore = hsStorePanel;
const hsStoreGo = p => { const s = hsStoreCur(); if (!s) return; HSU.storeErr = ''; hsPress(Object.assign({ id: s.id }, p), () => { HSU.storeErr = 'A moment…'; renderPanel(true); }); };
ACT.hsstore = () => { const s = hsCur(); if (s) hsOpenStore(s.id); };
/* MP-08h-05: the upkeep (owner and co-owners): the weekly fee, the purse and what it covers, arrears, the visit clock */
function hsUpkeepHtml(u) {
  const g = n => Number(n || 0).toLocaleString('en-GB'), wk = Math.max(1, +u.week || 1), cover = Math.floor((+u.purse || 0) / wk);
  let h = '<div class="sec">Upkeep</div>';
  if (u.frozen) h += '<p class="note">Upkeep is paused on this server.</p>';
  h += `<div class="row"><span class="nm">Weekly fee</span><span class="v">${g(u.week)} gold</span></div>`;
  h += `<div class="row"><span class="nm">Upkeep purse</span><span class="v">${g(u.purse)} gold (${cover} week${cover === 1 ? '' : 's'})</span></div>`;
  h += `<p class="note">The next week falls due in ${u.due} day${u.due === 1 ? '' : 's'}. It is paid from the purse first, then from your bank${u.debt ? '; ' + g(u.debt) + ' gold is owed from your bank and leaves it when you next come in' : ''}.</p>`;
  if (u.unpaid) h += `<p class="note" style="color:#ffb070" role="alert">${u.unpaid} week${u.unpaid === 1 ? '' : 's'} unpaid: ${g(u.owed)} gold.${u.noDown ? ' Nothing more can be locked down until it is paid.' : ''}${u.left !== null && u.left !== undefined ? ' The house falls in ' + u.left + ' day' + (u.left === 1 ? '' : 's') + ' unless it is paid.' : ''}</p><div class="acts">${btn('hspay', 'Pay ' + g(u.owed) + ' gold now')}</div>`;
  if (u.quiet >= 30) h += `<p class="note" style="color:#ffb070">Nobody who keeps the house has come by in ${u.quiet} days. A visit by the owner or a co-owner keeps it standing (it falls after 90).</p>`;
  if (u.room > 0) h += `<div class="acts">${btn('hsprepay', 'Fill the purse (' + g(Math.min(u.room, typeof SF !== 'undefined' && P && P.pack ? SF.count(P.pack, 'gold') : u.room)) + ' gold)')}${u.room >= wk ? btn('hsprepay', 'Add one week (' + g(wk) + ')', { g: String(wk) }) : ''}</div>`;
  h += `<p class="note">The purse takes up to ${u.weeks} weeks ahead, from your backpack. A house falls after four unpaid weeks, or ninety days without a visit; what it held then lies in its ruins for anyone to take.</p>`;
  return h;
}
ACT.hspay = () => { const s = hsCur(); if (s) hsGo({ op: 'pay', id: s.id }); };
ACT.hsprepay = d => { const s = hsCur(); if (!s) return; const n = parseInt(d && d.g, 10); hsGo(Number.isSafeInteger(n) && n > 0 ? { op: 'prepay', id: s.id, gold: n } : { op: 'prepay', id: s.id }); };
ACT.hsdown = d => hsStoreGo({ op: 'down', item: String(d.s) });
ACT.hssecure = d => hsStoreGo({ op: 'secure', item: String(d.s) });
ACT.hsrelease = d => hsStoreGo({ op: 'release', item: String(d.s) });
ACT.hsarrange = d => hsStoreGo(d.k === 'turn' ? { op: 'turn', item: String(d.s) } : d.k === 'up' || d.k === 'down' ? { op: 'lift', item: String(d.s), dir: d.k } : { op: 'nudge', item: String(d.s), dir: String(d.k) });   // SBX-1a: turn or nudge a piece of furniture (SBX-1c: any lock down, and raise or lower it)
ACT.hsacc = d => hsStoreGo({ op: 'access', box: String(d.b), access: String(d.x) });
ACT.hsput = d => hsStoreGo({ op: 'put', box: String(d.b), item: String(d.s) });
ACT.hstake = d => hsStoreGo({ op: 'take', item: String(d.s) });
/* SBX-1c: the lock downs and secure containers stand in the world as themselves (src/furniture-ui.js fnShow, from the things view);
   hsDrawThings is kept for the hook in game.js drawOverlay and draws nothing now */
function hsDrawThings() { }
const hsCur = () => HSU.sign && HSU.sign.id === HSU.signFor ? HSU.sign : null;
const hsGo = p => { HSU.signErr = ''; hsPress(p, () => { HSU.signErr = 'A moment…'; renderPanel(true); }); };
ACT.hsdoor = () => { const s = hsCur(), r = s && HSU.houses.get(s.id); if (!r) return; if (r.door && Math.hypot(hsDoorMid(r.door)[0] - P.x, hsDoorMid(r.door)[1] - P.y) <= 2.2) hsUseDoor(r); else log('Walk up to the door.'); };
ACT.hsname = () => { const s = hsCur(), el = $('#hsname'); if (s && el) hsGo({ op: 'name', id: s.id, name: el.value.slice(0, 64) }); };
ACT.hsdoors = d => { const s = hsCur(); if (s) hsGo({ op: 'doors', id: s.id, open: d.o === '1' }); };
ACT.hsrekey = () => { const s = hsCur(); if (!s) return; if (!HSU.rekeyArm) { HSU.rekeyArm = true; renderPanel(true); return; } HSU.rekeyArm = false; hsGo({ op: 'rekey', id: s.id }); };
ACT.hslist = d => { const s = hsCur(); if (s) hsGo({ op: 'list', id: s.id, list: d.l, nid: +d.n }); };
ACT.hsunlist = d => { const s = hsCur(); if (s) hsGo({ op: 'unlist', id: s.id, list: d.l, ref: String(d.r) }); };
ACT.hseject = d => { const s = hsCur(); if (s) hsGo({ op: 'eject', id: s.id, nid: +d.n }); };
/* MP-08h-06: demolish to a deed, give the house away (both ask for a second tap), and the answer to an offer */
ACT.hsdemolish = () => { const s = hsCur(); if (!s) return; if (!HSU.demolishArm) { HSU.demolishArm = true; renderPanel(true); return; } HSU.demolishArm = false; hsGo({ op: 'demolish', id: s.id }); };
ACT.hsgive = d => { const s = hsCur(), n = +d.n; if (!s) return; if (HSU.giveArm !== n) { HSU.giveArm = n; renderPanel(true); return; } HSU.giveArm = null; hsGo({ op: 'transfer', id: s.id, nid: n }); };
function hsOfferShow(p) {
  let el = $('#hsoffer');
  if (!el) { el = document.createElement('div'); el.id = 'hsoffer'; el.className = 'ccw'; el.setAttribute('role', 'dialog'); el.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:60;width:max-content;max-width:min(92vw,420px);padding:10px 12px;background:#1d140c;border:2px solid #6f5631;border-radius:8px;color:#efe2c4;text-align:center'; document.body.appendChild(el); }
  HSU.offer = { id: p.id, until: performance.now() + Math.max(1, +p.s || 30) * 1000 };
  el.innerHTML = `<p>${esc(String(p.from || 'Someone'))} offers you <b>${esc(String(p.name || 'a house'))}</b> (${esc(String(p.plan || 'a house'))}).</p><p class="note">Your account may own one house. Accepting changes its locks for you.</p><div class="acts"><button type="button" class="ccb sm ac" data-hso="1">Accept</button> <button type="button" class="ccb sm" data-hso="0">Decline</button></div>`;
  for (const b of el.querySelectorAll('button')) b.addEventListener('click', e => { e.preventDefault(); const o = HSU.offer; hsOfferHide(); if (o) hsPress({ op: b.dataset.hso === '1' ? 'accept' : 'decline', id: o.id }); });   // waits its turn: the page's own question a moment before swallowed the answer, and the offer ran out
  el.hidden = false; clearTimeout(HSU.offerT); HSU.offerT = setTimeout(hsOfferHide, Math.max(1, +p.s || 30) * 1000);
}
function hsOfferHide() { HSU.offer = null; clearTimeout(HSU.offerT); const el = $('#hsoffer'); if (el) el.hidden = true; }
/* a refusal from the server (combat { k: 'refused', what: 'house' }): placing may be tried again; the sign shows why */
function hsRefused(reason) { HSU.placing = false; hsBarRender(); if (typeof PANEL !== 'undefined' && PANEL === 'hsign') { HSU.signErr = String(reason || ''); HSU.rekeyArm = false; HSU.demolishArm = false; HSU.giveArm = null; renderPanel(true); }
  if (typeof PANEL !== 'undefined' && PANEL === 'hstore') { HSU.storeErr = String(reason || ''); renderPanel(true); } }   // MP-08h-04

/* ---- the carved-wood bar under the ghost ---- */
function hsBarRender() {
  let el = $('#hsbar');
  if (!HSU.on) { if (el) el.hidden = true; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'hsbar'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Place a house'); document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-hs]'); if (!b) return; e.preventDefault(); const k = b.dataset.hs;
      if (k === 'turn') hsTurn(); else if (k === 'place') hsPlace(); else if (k === 'cancel') { hsStop(); log('You put the plans away.'); } else if (k === 'prev') hsPlan(-1); else if (k === 'next') hsPlan(1); });
  }
  const p = SF_HOUSING.plan(HSU.plan), a = HSU.ans && HSU.ans.key === HSU.key ? HSU.ans : null, side = { S: 'south', E: 'east', N: 'north', W: 'west' }[HSU.side];
  const msg = HSU.placing ? 'Building…' : a ? a.msg : 'Surveying…';
  const html = `<div class="hsh">${HSU.rod ? '<button type="button" class="ccb sm" data-hs="prev" aria-label="Previous plan">◀</button>' : ''}<b>${onEsc(p ? p.n : '')}</b>${HSU.rod ? '<button type="button" class="ccb sm" data-hs="next" aria-label="Next plan">▶</button>' : ''}<span class="hss">door ${side}</span></div>`
    + `<div class="hsm ${a ? (a.ok ? 'ok' : 'no') : ''}">${onEsc(msg)}</div>`
    + `<div class="hsb"><button type="button" class="ccb sm" data-hs="turn">Turn (R)</button>${HSU.rod ? '' : `<button type="button" class="ccb sm pri" data-hs="place"${HSU.placing ? ' disabled' : ''}>Place (Enter)</button>`}<button type="button" class="ccb sm" data-hs="cancel">Cancel (Esc)</button></div>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  el.hidden = false;
}
addEventListener('keydown', e => {
  if (!HSU.on || !P || e.target.matches('input,select,textarea') || e.target.isContentEditable) return;
  const k = e.key; let hit = true;
  if (k === 'r' || k === 'R') hsTurn(); else if (k === 'Enter') hsPlace(); else if (k === 'Escape') { hsStop(); log('You put the plans away.'); }
  else if (k === '[' && HSU.rod) hsPlan(-1); else if (k === ']' && HSU.rod) hsPlan(1); else hit = false;
  if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
ACT.hsuse = d => hsStart(d.u);
/* for the browser suite (tests/housing-smoke): what a house adds to the world, counted */
function hsCounts() { let pc = 0, ec = 0, dk = 0, t = 0; for (const a of PIECES.values()) pc += a.length; for (const a of ECOL.values()) ec += a.length; for (const a of DOORK.values()) dk += a.length; for (let i = 0; i < map.length; i += 7) t = (t * 31 + map[i]) >>> 0; return [pc, ec, LIGHTS.length, KBUILD.length, BUILD.length, DOORS.length, dk, t]; }
const hsFloorAt = (x, y) => map[y * W + x] === T.FL;
if (window.__SF) Object.assign(window.__SF, { HSU, hsBuild, hsUnbuild, hsSetAll, hsSpot, hsKey, hsTurn, hsPlan, hsStop, hsBarRender, hsBagBtn, hsCounts, hsFloorAt, KBUILD, DOORS, hsNews, hsDoorShow, hsSignPanel, hsSignHtml, hsSignNear, hsNearDoor, hsFrame, hsRecollide, hsStoreHtml, hsStorePanel, hsLibSet, HS_LIB, hsOpenStore, hsDrawThings });
