/* ---------------- SBX-1c: the house decorator (owner 2026-12-19, docs/design/FURNITURE.md "The decorator") ----------------
   The old game's interior decorator, as a small carved-wood toolbar instead of typed commands. While you stand in a house you own (or
   co-own, online) a Decorate button shows; it opens the bar, which works on the chosen lock down: any lock down, not only furniture
   (rares, candles, plates, books: everything you have locked down stands in the world as itself, src/furniture-ui.js fnShow).
     ◀ ▶      choose the lock down before or after (the nearest is chosen when the bar opens); a click or tap on one in the world chooses it
     ↖ ↗ ↙ ↘  nudge it that way on screen (a quarter pace, or a twentieth with Fine)
     Raise / Lower  lift it off the floor or set it lower (0.1, Fine 0.02, up to SF.FURN.Z.MAX): a plate raised to a table's top stands on it
     Turn     the next facing (furniture through its own facings, anything else mirrored)
     Lock down…  pick something from your backpack: it is locked down where you stand and chosen
     Release  back into your backpack
   The rules are the realm's (src/furniture.js SF.FURN, shared/housing.js): offline the house's things change here (src/housing-offline.js
   hoArrange, hoDown, hoRelease); online every button is one house command the server checks (owner or co-owner, inside, within reach) and
   answers with a fresh storage view and things. Lock downs count against the plan's limit (SF_HOUSING.PLANS lockdowns), shown on the bar;
   anything merely dropped in a house decays after its hour like anywhere else (SF.GROUND), a lock down stays until released.
   The bar is never a window: it takes no keys but Escape (W A S D, the action bar and every other key keep working), its buttons give
   the keyboard focus back to the game, and with a controller it is the window the highlight lives in while it is open (src/gamepad.js
   gpScope: right stick or D-pad between its buttons, A presses, B closes it). On phones it folds into one low row. */
var DEC = { on: false, sel: null, fine: false, pick: false, msg: '', house: null, asked: new Map(), q: [], qT: 0, want: null };
const DEC_TICK = 250, DEC_ASK_MS = 5000, DEC_HIT = 26;
const decF = () => SF.FURN;
/* the house you stand in and may decorate: { on, id, key, plan, cap, used, list: [{ ref, it, x, y, box }] }, or null */
function decHouse() {
  if (!P || P.ghost) return null; const fx = Math.floor(P.x), fy = Math.floor(P.y);
  if (typeof ONW !== 'undefined' && ONW) {
    if (typeof HSU === 'undefined') return null; let rec = null; for (const r of HSU.houses.values()) if (SF_HOUSING.inside(r.rs, fx, fy)) { rec = r; break; }
    if (!rec) return null; const id = rec.v.id, s = HSU.store && HSU.store.id === id ? HSU.store : null;
    if (!s) { decAsk(id); return null; }
    if (s.role !== 'owner' && s.role !== 'coowner') return null;
    const one = (o, box) => ({ ref: o.id, it: hsStoreItem(o), x: +o.x || 0, y: +o.y || 0, box });
    return { on: true, id, key: 'on:' + id, plan: rec.v.plan, cap: s.downCap, used: s.down, secure: s.secure, secureCap: s.secureCap, list: (s.items || []).map(o => one(o, false)).concat((s.boxes || []).map(o => one(o, true))), s };
  }
  if (typeof HO === 'undefined') return null; const h = HO.list.find(o => hoInside(o, P.x, P.y)); if (!h) return null; const p = SF_HOUSING.plan(h.plan);
  return { on: false, id: h.id, key: 'off:' + h.id, plan: h.plan, cap: p ? p.lockdowns : 0, used: h.things.length, list: h.things.map((t, i) => ({ ref: i, it: t.it, x: t.x, y: t.y, box: false })), h };
}
/* online: what the house holds, asked for once on coming in (and again after a while), as the storage window does */
function decAsk(id) { const t = DEC.asked.get(id) || 0, now = Date.now(); if (now - t < DEC_ASK_MS) return; DEC.asked.set(id, now); if (typeof hsSend === 'function') hsSend('house', { op: 'storage', id }); }
const decCur = H => H && DEC.sel !== null ? H.list.find(o => o.ref === DEC.sel) || null : null;
const decNear = o => Math.hypot(o.x - P.x, o.y - P.y) <= SF_HOUSING.STORE.REACH;
function decNearest(H) { let best = null, bd = Infinity; for (const o of H.list) { const d = Math.hypot(o.x - P.x, o.y - P.y); if (d < bd) { bd = d; best = o; } } return best; }
function decChoose(o, H) { DEC.sel = o ? o.ref : null; DEC.msg = ''; FN_SEL = o ? { key: H.key, d: o.it.id, x: o.x, y: o.y } : null; decRender(); }
function decStep(n) {
  const H = decHouse(); if (!H || !H.list.length) return;
  const l = H.list.slice().sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y));   // nearest first
  const j = l.findIndex(o => o.ref === DEC.sel); decChoose(j < 0 ? l[0] : l[(j + n + l.length) % l.length], H);
}
function decOpen() { const H = decHouse(); if (!H) return; DEC.on = true; DEC.pick = false; DEC.msg = ''; if (decCur(H) === null) decChoose(decNearest(H), H); decRender(); }
function decClose() { DEC.on = false; DEC.pick = false; DEC.sel = null; FN_SEL = null; decRender(); }
/* one arranging step on the chosen lock down: k 'turn', a SF.FURN.DIRS key, 'up' or 'down' */
function decDo(k) {
  const H = decHouse(), o = decCur(H); if (!H) return decClose(); if (!o) { DEC.msg = H.list.length ? 'Choose something first.' : 'Nothing is locked down here yet.'; return decRender(); }
  if (!decNear(o)) { DEC.msg = 'Walk up to it.'; return decRender(); }
  const fine = DEC.fine, lift = k === 'up' || k === 'down';
  if (!H.on) return decOffline(H, o, k, fine);
  decSend(k === 'turn' ? { op: 'turn', id: H.id, item: o.ref } : Object.assign({ op: lift ? 'lift' : 'nudge', id: H.id, item: o.ref, dir: k }, fine ? { fine: 1 } : {}));
}
function decOffline(H, o, k, fine) {
  const why = hoArrange(o.ref, k, fine, true); if (why) DEC.msg = why; else DEC.msg = '';
  const t = H.h.things[o.ref]; if (t) FN_SEL = { key: H.key, d: t.it.id, x: t.x, y: t.y }; decRender();
}
/* online: house commands go one at a time at the server's pace (SF_HOUSING.OP_PACE_MS); presses made in between wait their turn, in order */
function decSend(p) { if (DEC.q.length >= 8) DEC.q.shift(); DEC.q.push(p); decPump(); }
function decPump() {
  clearTimeout(DEC.qT); if (!DEC.q.length) return;
  if (hsSend('house', DEC.q[0])) { DEC.q.shift(); }
  if (DEC.q.length) DEC.qT = setTimeout(decPump, SF_HOUSING.OP_PACE_MS + 40);
}
/* Lock down…: the backpack's goods that may be locked down here */
function decGoods(H) {
  if (!H.on) return P.pack.items.filter(it => it && !hoStoreRefusal(it));
  const HS = SF_HOUSING, used = { down: H.used, secure: H.secure || 0 };
  return P.pack.items.filter(i => i && i.sid && !HS.storeItemRefusal(i, SF.ITEMS[i.id]) && !HS.downRefusal({ role: H.s.role, inside: true, plan: H.plan, used, it: i, def: SF.ITEMS[i.id] }));
}
function decDown(ref) {
  const H = decHouse(); if (!H) return; DEC.pick = false;
  if (!H.on) { const it = P.pack.items.find(i => i.uid === +ref); if (!it) return decRender(); const n = H.h.things.length; HO.signFor = H.id; hoDown(it.uid); const H2 = decHouse(); if (H2 && H2.used > n) decChoose(H2.list[H2.list.length - 1], H2); else decRender(); return; }
  DEC.want = String(ref); decSend({ op: 'down', id: H.id, item: String(ref) }); decRender();
}
function decRelease() {
  const H = decHouse(), o = decCur(H); if (!H || !o) return;
  if (!decNear(o)) { DEC.msg = 'Walk up to it.'; return decRender(); }
  if (!H.on) { const n = H.h.things.length; HO.signFor = H.id; hoRelease(o.ref); const H2 = decHouse(); if (H2 && H2.used < n) decChoose(decNearest(H2), H2); else decRender(); return; }
  if (o.box) { DEC.msg = 'Empty a secure container at the sign before you release it.'; return decRender(); }
  decSend({ op: 'release', id: H.id, item: o.ref }); DEC.sel = null; FN_SEL = null; decRender();
}
/* the bar */
const decName = it => (typeof iname === 'function' ? iname(it) : SF.itemName(it));
const decB = (k, label, aria, cls, dis) => `<button type="button" class="ccb sm${cls ? ' ' + cls : ''}" data-dec="${k}" aria-label="${aria}"${dis ? ' disabled' : ''}>${label}</button>`;
function decRender() {
  const H = DEC.on || (P && !P.ghost) ? decHouse() : null; let open = $('#hdopen'), bar = $('#hdbar');
  if (DEC.on && !H) { DEC.on = false; DEC.pick = false; DEC.sel = null; FN_SEL = null; }
  const showOpen = !!H && !DEC.on && !(typeof HSU !== 'undefined' && HSU.on);
  if (showOpen && !open) { open = document.createElement('button'); open.id = 'hdopen'; open.type = 'button'; open.className = 'ccb sm'; open.textContent = 'Decorate'; open.setAttribute('aria-label', 'Decorate the house: arrange what is locked down'); document.body.appendChild(open); open.addEventListener('click', e => { e.preventDefault(); open.blur(); decOpen(); }); }
  if (open) open.hidden = !showOpen;
  if (!DEC.on) { if (bar) bar.hidden = true; return; }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'hdbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Decorate the house'); document.body.appendChild(bar);
    bar.addEventListener('click', e => { const b = e.target.closest('[data-dec]'); if (!b || b.disabled) return; e.preventDefault(); if (e.detail) b.blur();   // a mouse click hands the keys back to the game (a pad's A keeps its highlight)
      const k = b.dataset.dec;
      if (k === 'prev') decStep(-1); else if (k === 'next') decStep(1); else if (k === 'fine') { DEC.fine = !DEC.fine; decRender(); }
      else if (k === 'pick') { DEC.pick = !DEC.pick; decRender(); } else if (k === 'release') decRelease(); else if (k === 'done') decClose();
      else if (k.startsWith('down:')) decDown(k.slice(5)); else decDo(k); });
  }
  const o = decCur(H), F = decF(), z = o ? F.height(o.it) : 0, many = o && F.facingsOf(o.it) > 1, far = o && !decNear(o);
  const count = `Locked down ${H.used}/${H.cap}` + (H.on && H.secureCap ? ` · secure ${H.secure}/${H.secureCap}` : '');
  const what = o ? `<b>${esc(decName(o.it))}</b><span class="hds">${z ? 'height ' + z.toFixed(2) : 'on the floor'}${far ? ' · walk up to it' : ''}</span>` : `<span class="hds">${H.list.length ? 'Choose something: ◀ ▶ or click it' : 'Nothing locked down yet'}</span>`;
  let html = `<div class="hdh">${decB('prev', '◀', 'Choose the one before')}<span class="hdw">${what}</span>${decB('next', '▶', 'Choose the next one')}</div>`
    + `<div class="hdb" role="group" aria-label="Move it">${decB('xm', '↖', 'Move it up and left', '', !o)}${decB('ym', '↗', 'Move it up and right', '', !o)}${decB('yp', '↙', 'Move it down and left', '', !o)}${decB('xp', '↘', 'Move it down and right', '', !o)}`
    + `${decB('up', 'Raise', 'Raise it', '', !o || z >= F.Z.MAX - 1e-9)}${decB('down', 'Lower', 'Lower it', '', !o || !z)}${decB('turn', 'Turn', 'Turn it', '', !many)}${decB('fine', DEC.fine ? 'Fine ✓' : 'Fine', 'Fine steps ' + (DEC.fine ? 'on' : 'off'), DEC.fine ? 'ac' : '')}</div>`
    + `<div class="hdb">${decB('pick', 'Lock down…', 'Lock down something from your backpack', DEC.pick ? 'ac' : '', H.used >= H.cap)}${decB('release', 'Release', 'Release it into your backpack', '', !o)}${decB('done', 'Done (Esc)', 'Close the decorator')}<span class="hds">${count}</span></div>`;
  if (DEC.pick) { const g = decGoods(H).slice(0, 24); html += `<div class="hdp" role="group" aria-label="Lock down from your backpack">${g.map(it => `<button type="button" class="ccb sm hdi" data-dec="down:${H.on ? esc(String(it.sid)) : it.uid}" aria-label="Lock down ${esc(decName(it))}" title="${esc(decName(it))}">${typeof rowIcon === 'function' ? rowIcon(it) : ''}<span>${esc(decName(it))}</span></button>`).join('') || '<span class="hds">Nothing in your backpack can be locked down here.</span>'}</div>`; }
  if (DEC.msg) html += `<div class="hdm" role="status">${esc(DEC.msg)}</div>`;
  if (bar.dataset.h !== html) { bar.innerHTML = html; bar.dataset.h = html; }
  bar.hidden = false;
}
/* a click or tap in the world on a lock down of this house chooses it (game.js tapWorld, online too): its picture, at its height */
function decTap(sx, sy) {
  if (!DEC.on || typeof screenToWorld !== 'function') return false; const H = decHouse(); if (!H || !H.list.length) return false;
  const w = screenToWorld(sx, sy), F = decF(); let best = null, bd = DEC_HIT;
  for (const o of H.list) { const X = SX(o.x, o.y), Y = SY(o.x, o.y) - F.height(o.it) * HPX - 12, d = Math.hypot(w.wx - X, w.wy - Y); if (d < bd) { bd = d; best = o; } }
  if (!best) return false; decChoose(best, H); return true;
}
{ const tw = tapWorld; tapWorld = function (sx, sy) { if (decTap(sx, sy)) return; return tw.apply(this, arguments); }; if (window.__SF && window.__SF.tapWorld) { const st = window.__SF.tapWorld; window.__SF.tapWorld = function (sx, sy) { if (decTap(sx, sy)) return; return st.apply(this, arguments); }; } }   // tests keep the tap they had (main's double-click wrapper stays out of __SF.tapWorld), with the decorator's choice in front
/* online: the server's answers (a refusal is shown on the bar; a new lock down is chosen once the storage view holds it) */
if (typeof hsRefused === 'function') { const hr = hsRefused; hsRefused = function (reason) { if (DEC.on) { DEC.msg = String(reason || ''); DEC.q.length = 0; decRender(); } return hr.apply(this, arguments); }; }
function decTick() {
  try {
    if (DEC.want && DEC.on) { const H = decHouse(), o = H && H.list.find(x => x.ref === DEC.want); if (o) { DEC.want = null; decChoose(o, H); } }
    if (DEC.on) { const H = decHouse(), o = decCur(H); if (H && o) FN_SEL = { key: H.key, d: o.it.id, x: o.x, y: o.y }; else if (H && DEC.sel !== null && !o) { DEC.sel = null; FN_SEL = null; } }
    decRender();
  } catch (e) { console.error(e); }
}
setInterval(decTick, DEC_TICK);
/* Escape closes the bar when no window is open (a controller's B sends Escape); no other key is taken */
addEventListener('keydown', e => {
  if (!DEC.on || e.key !== 'Escape' || (typeof PANEL !== 'undefined' && PANEL) || (typeof HSU !== 'undefined' && HSU.on) || (typeof winTop === 'function' && winTop())) return;
  if (e.target && e.target.matches && e.target.matches('input,select,textarea')) return;
  decClose(); e.preventDefault(); e.stopImmediatePropagation();
}, true);
if (window.__SF) Object.assign(window.__SF, { DEC, decHouse, decOpen, decClose, decDo, decStep, decDown, decRelease, decRender, decTap, decTick });
