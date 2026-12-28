
/* ================= UI SHELL (v0.64): the compact menu, the window manager, interface settings =================
   Presentation only. Nothing here changes items, stats or the save; windows route to the existing panels (#panel), the
   Character window (#eqwin, src/equipment-ui.js) and the map screen. Settings live in SETTINGS (localStorage
   'shardfall.settings'): bagStyle, uiScale, winMove, winRemember, winPos (per window kind), eqPos, charDetails. */

/* ---------- interface scale: windows and the menu are drawn smaller or larger, the world and the HUD are not ---------- */
const UI_SCALES = [.85, 1, 1.15, 1.3];   // 1.3 Handheld (Steam Deck): the HUD grows too (body.hh, src/head.html)
function uiScale() { const v = +SETTINGS.uiScale; return UI_SCALES.includes(v) ? v : 1; }
function applyUiScale() { document.documentElement.style.setProperty('--uis', String(uiScale())); document.body.classList.toggle('hh', uiScale() === 1.3); }
applyUiScale();

/* ---------- window order: the Character window and the panel window; the last one touched is on top ---------- */
const WIN = { order: [], tmp: {} };
const winTop = () => WIN.order[WIN.order.length - 1] || null;
function winApplyZ() { WIN.order.forEach((id, i) => { const el = document.getElementById(id); if (el) el.style.zIndex = String(11 + i); }); }
function winRaise(id) { WIN.order = WIN.order.filter(x => x !== id); WIN.order.push(id); winApplyZ(); }
function winOpened(id) { winRaise(id); }
function winClosed(id) { WIN.order = WIN.order.filter(x => x !== id); winApplyZ(); }
document.addEventListener('pointerdown', e => { const w = e.target.closest && e.target.closest('#panel,#eqwin'); if (w && winTop() !== w.id) winRaise(w.id); }, true);
document.addEventListener('focusin', e => { const w = e.target.closest && e.target.closest('#panel,#eqwin'); if (w && winTop() !== w.id) winRaise(w.id); });
{ const base = closePanel; closePanel = function () { const was = !$('#panel').hidden; base(); if (was) winClosed('panel'); }; }
const rectsMeet = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const visRect = id => { const el = document.getElementById(id); return el && !el.hidden ? el.getBoundingClientRect() : null; };


/* ---------- default places (UX-07, UX-09): scored against what the player must keep seeing ----------
   A fresh Character window or backpack/journal goes where it covers nothing that matters: first the player's own figure, the other
   open window, the minimap and the action buttons; then, much less, the status frame, the event log and the controls hint.
   Where no free place exists (a landscape phone) the two gear windows take turns: opening one closes the other, so neither hides the player.
   A place the player chose (saved or dragged) always wins; this only picks the first one. */
const winSideBySide = () => VH < 520 || uiScale() >= 1.3;   // a landscape phone or the Handheld size: both gear windows stay open, side by side
function winOverlap(a, b) { return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); }
function winSlot(w, h, takenIds) {
  if (!SAFE.ok) readSafe();
  const L = SAFE.l + 4, T = SAFE.t + 4, R = VW - SAFE.r - 4, B = VH - SAFE.b - 4;
  const box = (id, m) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? { left: r.left - m, right: r.right + m, top: r.top - m, bottom: r.bottom + m } : null; };
  const hard = [{ left: VW / 2 - 34, right: VW / 2 + 34, top: VH / 2 - 52, bottom: VH / 2 + 42 }], soft = [];   // the player stands at the centre of the screen
  const me = box('me', 0), tr = box('topr', 0), act = box('act', 0), taken = (takenIds || []).map(id => box(id, 4)).filter(Boolean);
  for (const id of ['topr', 'act']) { const r = box(id, 4); if (r) hard.push(r); }
  hard.push(...taken);
  for (const id of ['me', 'log', 'gph']) { const r = box(id, 0); if (r) soft.push({ r, k: id === 'me' ? 5 : 1 }); }
  const xs = [L, R - w], ys = [T];
  if (me) ys.unshift(me.bottom + 6); if (tr) ys.push(tr.bottom + 10);
  if (act) { xs.push(act.left - 10 - w); ys.push(act.top - 6 - h); }
  for (const t of taken) { xs.push(t.right + 6, t.left - 6 - w); ys.push(t.top + 4); }
  ys.push(B - h);
  let best = null;
  for (const y0 of ys) for (const x0 of xs) {
    const x = cl(x0, L, Math.max(L, R - w)), y = cl(y0, T, Math.max(T, B - h)), r = { left: x, right: x + w, top: y, bottom: y + h };
    let hs = 0, ss = 0; for (const o of hard) hs += winOverlap(r, o); for (const o of soft) ss += o.k * winOverlap(r, o.r);
    if (!best || hs < best.hs || (hs === best.hs && ss < best.ss)) best = { x, y, hs, ss };
  }
  return best;
}

/* ---------- Character: one entry point for the menu, the C key, the backpack button and the old Gear page ---------- */
function openCharacter() {
  if (!P) return; const el = $('#eqwin');
  if (!SETTINGS.eqOpen || el.hidden) toggleEqWin(true); else { snd('ui.open'); renderEqWin(true); }
  winRaise('eqwin'); try { el.focus({ preventScroll: true }); } catch (_) { }
}
/* C: open; open but covered by another window: bring it forward; on top already: close */
function toggleCharacter() {
  const el = $('#eqwin');
  if (SETTINGS.eqOpen && !el.hidden && winTop() !== 'eqwin' && rectsMeet(visRect('eqwin'), visRect('panel'))) { winRaise('eqwin'); return; }
  toggleEqWin(); if (SETTINGS.eqOpen) winRaise('eqwin');
}

/* ---------- the panel window: a size for each kind of content, a remembered place, moved by its title bar ---------- */
const winKey = kind => String(kind || 'panel');
const PANEL_MAXH = { bag: 600, menu: 620, journal: 620, skills: 680, spells: 680, abilities: 600, log: 600, chat: 600 };   // tall content scrolls inside a window of a sensible height
function winSaved(key) { return SETTINGS.winRemember !== false ? (SETTINGS.winPos && SETTINGS.winPos[key]) || null : WIN.tmp[key] || null; }
function winStore(key, p) { if (SETTINGS.winRemember !== false) { SETTINGS.winPos = SETTINGS.winPos || {}; SETTINGS.winPos[key] = p; } else WIN.tmp[key] = p; }
/* first place: the backpack beside the Character window (desktop) or at the right, clear of the minimap (phone);
   anything else centred, moved right when it would cover the Character window and there is room */
function panelDefault(kind, w, h) {
  const eq = visRect('eqwin'), tr = $('#topr') && $('#topr').getBoundingClientRect(), phone = VH < 520 || VW < 600;
  const right = VW - SAFE.r - 6;
  if (kind === 'bag' || kind === 'journal') {
    let s = winSlot(w, h, eq ? ['eqwin'] : []);
    if (eq && s.hs > 0) {
      /* no free place beside the Character window. On a landscape phone dragging between the backpack and the slots matters, so the two sit side by side
         (the backpack narrowed to the room left of the action buttons) and may cover the player; with too little room the two take turns */
      const act = $('#act'), ar = act && act.getBoundingClientRect(), x = eq.right + 4, room = (ar && ar.width ? ar.left - 6 : right) - x;
      if (winSideBySide() && room >= 250) {
        let y = Math.max(SAFE.t + 4, Math.min(eq.top, VH - SAFE.b - 4 - h)), mw = room;
        if (tr && y < tr.bottom + 4 && x + Math.min(w, mw) > tr.left - 4) {   // never under the minimap: narrower beside it, else below it
          if (tr.left - 6 - x >= 250) mw = tr.left - 6 - x; else y = Math.min(tr.bottom + 10, Math.max(SAFE.t + 4, VH - SAFE.b - 4 - h));
        }
        return { x, y, auto: true, maxW: mw / uiScale() };
      }
      toggleEqWin(false); s = winSlot(w, h, []);
    }
    /* a window wider than the free strip beside the player is narrowed to it (its content scrolls), never drawn over the player */
    const room = VW / 2 - 34 - 6 - s.x;
    return { x: s.x, y: s.y, auto: true, maxW: s.hs > 0 && s.x < VW / 2 && room >= 240 ? room / uiScale() : 0 };
  }
  let x = (VW - w) / 2; const y = Math.max(SAFE.t + 6, (VH - h) / 2);
  if (phone && !eq) {   // QA-434 W3: no window sits over the action buttons (Sprint, Peace, hotbar, Attack) or the minimap: slide it left of them when there is room
    let lim = tr ? tr.left - 6 : right; const act = $('#act');
    if (act) for (const bt of act.querySelectorAll('button')) { const r = bt.getBoundingClientRect(); if (r.width && r.height && r.bottom > y && r.top < y + h && r.left < lim) lim = r.left - 6; }
    if (x + w > lim) x = Math.max(SAFE.l + 4, lim - w);
  }
  if (eq && rectsMeet(eq, { left: x, right: x + w, top: y, bottom: y + h }) && eq.right + 10 + w <= right) x = Math.max(eq.right + 10, Math.min(x, right - w));
  return { x, y };
}
function placePanel(fresh) {
  const el = $('#panel'); if (!el || el.hidden) return; if (!SAFE.ok) readSafe(); const k = uiScale(), kind = winKey(el.dataset.kind);
  el.style.maxHeight = Math.max(180, Math.min(PANEL_MAXH[kind] || 1e4, (VH - SAFE.t - SAFE.b - 12) / k)) + 'px';
  let w = el.offsetWidth * k, h = el.offsetHeight * k;
  el.style.maxWidth = '';
  const p = winSaved(kind) || (fresh || !el._pos ? panelDefault(kind, w, h) : el._pos); el._pos = p;
  el.classList.toggle('narrow', !!p.maxW);
  if (p.maxW) { el.style.maxWidth = Math.round(p.maxW) + 'px'; w = el.offsetWidth * k; h = el.offsetHeight * k; }
  /* online, the bar (top on wide screens, bottom on narrow ones) is drawn over windows: a window under it keeps its title clear */
  let top = SAFE.t, bot = SAFE.b; const ob = document.getElementById('owbar'), obr = ob && !ob.hidden ? ob.getBoundingClientRect() : null;
  const px = cl(p.x, SAFE.l + 4, Math.max(SAFE.l + 4, VW - SAFE.r - w - 4));
  if (obr && obr.height && px < obr.right && px + w > obr.left) {
    if (obr.top < VH / 2) top = Math.max(top, obr.bottom + 2); else bot = Math.max(bot, VH - obr.top + 2);
    el.style.maxHeight = Math.max(180, Math.min(PANEL_MAXH[kind] || 1e4, (VH - top - bot - 12) / k)) + 'px'; w = el.offsetWidth * k; h = el.offsetHeight * k;
  }
  /* QA 2026-12-18: on a screen at least 600 px tall (Steam Deck and up) a window that would cover part of the hotbar sits above it
     (the backpack hid slots 6-12 at 1280x800); landscape phones keep their own rules */
  const hb = VH >= 600 && document.getElementById('abar'), hbr = hb && !hb.hidden ? hb.getBoundingClientRect() : null;
  if (hbr && hbr.height && hbr.top > VH / 2 && px < hbr.right && px + w > hbr.left && VH - hbr.top + 2 > bot) {
    bot = VH - hbr.top + 2; el.style.maxHeight = Math.max(180, Math.min(PANEL_MAXH[kind] || 1e4, (VH - top - bot - 12) / k)) + 'px'; w = el.offsetWidth * k; h = el.offsetHeight * k;
  }
  /* QA-434 W4: on a landscape phone a window never covers the player frame (HP, stamina, mana): it starts right of it and narrows to stay left of the action buttons.
     A phone with a notch loses about 47 px at each side as well: 250 px were left, which broke the Skills list into bits of words, so there a window keeps 330 px and lies over Sprint and Peace while it is open */
  const me = VH < 520 && kind !== 'bag' && kind !== 'journal' && $('#me') && $('#me').getBoundingClientRect();
  if (me && me.width && p.x < me.right + 6 && top + 4 < me.bottom) { let lim = VW - SAFE.r - 4; const act = $('#act');
    if (act) for (const bt of act.querySelectorAll('button')) { const r = bt.getBoundingClientRect(); if (r.width && r.height && r.bottom > top && r.left > me.right && r.left - 6 < lim) lim = r.left - 6; }
    p.x = me.right + 6; el.style.maxWidth = Math.max(SAFE.l + SAFE.r > 40 ? 330 : 220, (lim - p.x) / k) + 'px'; w = el.offsetWidth * k; h = el.offsetHeight * k; }
  /* a first place (auto) keeps its top, which clears the minimap: a window too tall for the room down to the hotbar gets shorter (its
     content scrolls) rather than sliding up under the minimap (1280x800, the 190 px computer minimap) */
  if (p.auto && p.y > top + 4 && p.y + h > VH - bot - 4) { const room = VH - bot - 4 - p.y;
    if (room >= 180 * k) { el.style.maxHeight = Math.floor(room / k) + 'px'; w = el.offsetWidth * k; h = el.offsetHeight * k; } }
  const x0 = SAFE.l + 4, y0 = top + 4, x1 = VW - SAFE.r - w - 4, y1 = VH - bot - h - 4;
  el.style.left = Math.round(cl(p.x, x0, Math.max(x0, x1))) + 'px'; el.style.top = Math.round(cl(p.y, y0, Math.max(y0, y1))) + 'px';
  if (fresh) winRaise('panel');
}
{ let mv = null;
  document.addEventListener('pointerdown', e => {
    const hd = e.target.closest && e.target.closest('#panel .ph'); if (!hd || e.target.closest('button,input,select,a') || SETTINGS.winMove === false) return;
    const el = $('#panel'), r = el.getBoundingClientRect(); mv = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, kind: winKey(el.dataset.kind) };
    try { hd.setPointerCapture(e.pointerId); } catch (_) { } e.preventDefault(); });
  document.addEventListener('pointermove', e => { if (!mv || e.pointerId !== mv.id) return; const el = $('#panel'); const p = { x: Math.round(e.clientX - mv.dx), y: Math.round(e.clientY - mv.dy) }; winStore(mv.kind, p); el._pos = p; placePanel(false); if (IPOP.key) placeIpop(); });
  const end = e => { if (mv && e.pointerId === mv.id) { mv = null; saveSettings(); } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); }

/* ---------- free windows: every other window moves by its title bar too, and keeps its place (Asmax 2026-12-18: "everything should move").
   winFree(selector, title bar selector, key, raise): key names its place in SETTINGS.winPos (a string, or a function of the window
   element); raise puts it on top of the panel and Character windows while it is dragged. A window never moved keeps its own place. */
const FREEWIN = [];
function winFree(sel, hd, key, raise) { FREEWIN.push({ sel, hd, key: key || (el => el.id), raise: !!raise }); }
const winFreeKey = (f, el) => typeof f.key === 'function' ? f.key(el) : f.key;
function winFreePlace(el, key) {
  if (!el || el.hidden) return false; const p = winSaved(key);
  if (!p) { if (el._free0) { Object.assign(el.style, el._free0); el._free0 = null; } return false; }   // back to its own place (Reset layout)
  if (!el._free0) el._free0 = { left: el.style.left, top: el.style.top, right: el.style.right, bottom: el.style.bottom, transform: el.style.transform };
  if (!SAFE.ok) readSafe();
  el.style.right = el.style.bottom = 'auto'; el.style.transform = 'none';
  const r = el.getBoundingClientRect(), x0 = SAFE.l + 4, y0 = SAFE.t + 4, x1 = Math.max(x0, VW - SAFE.r - r.width - 4), y1 = Math.max(y0, VH - SAFE.b - 44);   // the title bar always stays on screen
  el.style.left = Math.round(cl(p.x, x0, x1)) + 'px'; el.style.top = Math.round(cl(p.y, y0, y1)) + 'px'; return true;
}
function winFreeAll() { for (const f of FREEWIN) for (const el of document.querySelectorAll(f.sel)) winFreePlace(el, winFreeKey(f, el)); }
{ let mv = null;
  document.addEventListener('pointerdown', e => {
    if (SETTINGS.winMove === false || !e.target.closest || e.target.closest('button,input,select,textarea,a')) return;
    for (const f of FREEWIN) {
      const hd = e.target.closest(f.sel + ' ' + f.hd), el = hd && hd.closest(f.sel); if (!el) continue;
      const r = el.getBoundingClientRect(); mv = { id: e.pointerId, el, key: winFreeKey(f, el), dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { hd.setPointerCapture(e.pointerId); } catch (_) { } if (f.raise) winRaise(el.id); e.preventDefault(); e.stopPropagation(); return;
    }
  }, true);   // capture: some windows stop their own pointer events from reaching the page (the GM window)
  document.addEventListener('pointermove', e => { if (!mv || e.pointerId !== mv.id) return; winStore(mv.key, { x: Math.round(e.clientX - mv.dx), y: Math.round(e.clientY - mv.dy) }); winFreePlace(mv.el, mv.key); });
  const end = e => { if (mv && e.pointerId === mv.id) { mv = null; saveSettings(); } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  addEventListener('resize', () => winFreeAll()); }
winFree('#menuScr', '.mh', 'menuScr');

/* ---------- the menu: a compact card beside the HUD menu button; the world and the HUD stay visible ---------- */
const MENU = { open: false, swallow: 0 };
{ const m = $('#menuScr'); if (m) for (const b of m.querySelectorAll('[data-icon]')) { const n = b.closest('.mfoot') ? 24 : 34; b.insertAdjacentHTML('afterbegin', `<i class="mico mico-${b.dataset.p}" aria-hidden="true" style="width:${n}px;height:${n}px"></i>`); }; }
function placeMenu() {
  const el = $('#menuScr'), bt = $('#b-menu'); if (!el || el.hidden || !bt) return; if (!SAFE.ok) readSafe();
  const k = uiScale(), r = bt.getBoundingClientRect(), w = el.offsetWidth * k, h = el.offsetHeight * k, leftSide = r.left + r.width / 2 < VW / 2;
  let x = leftSide ? r.left : r.right - w, y = r.bottom + 6;
  if (y + h > VH - SAFE.b - 6) { x = leftSide ? r.right + 6 : r.left - w - 6; y = r.top; }   // short screens: beside the button instead of under it
  if (winSaved('menuScr')) { winFreePlace(el, 'menuScr'); return; }   // moved by its title bar: it opens where it was left
  el.style.left = Math.round(cl(x, SAFE.l + 4, Math.max(SAFE.l + 4, VW - SAFE.r - w - 4))) + 'px'; el.style.top = Math.round(cl(y, SAFE.t + 4, Math.max(SAFE.t + 4, VH - SAFE.b - h - 4))) + 'px';
}
function openMenu() {
  const el = $('#menuScr'); if (!el || MENU.open) return; if (typeof closeItemPop === 'function') closeItemPop(); hideCtx(); hideTip(); resetInput();
  MENU.open = true; el.hidden = false; placeMenu(); popOpen('menu', () => closeMenu(true, true)); $('#b-menu').setAttribute('aria-expanded', 'true'); snd('ui.open');
  const first = el.querySelector('.mgrid button'); if (first) try { first.focus({ preventScroll: true }); } catch (_) { }
}
function closeMenu(quiet, fromStack) {
  const el = $('#menuScr'); if (!el || !MENU.open) return; MENU.open = false; const had = el.contains(document.activeElement); el.hidden = true;
  if (!fromStack) popDrop('menu'); $('#b-menu').setAttribute('aria-expanded', 'false'); if (had) try { $('#b-menu').focus({ preventScroll: true }); } catch (_) { }
  if (!quiet) snd('ui.close');
}
function toggleMenu() { if (MENU.open) closeMenu(); else openMenu(); }
/* a press outside the open menu closes it and goes no further: no walking, no target, no attack, no other button */
document.addEventListener('pointerdown', e => {
  if (!MENU.open || (e.target.closest && e.target.closest('#menuScr,#b-menu'))) return;
  closeMenu(); e.stopPropagation(); e.preventDefault(); MENU.swallow = performance.now() + 700; resetInput();
}, true);
document.addEventListener('click', e => { if (MENU.swallow && performance.now() < MENU.swallow && !(e.target.closest && e.target.closest('#menuScr'))) { e.stopPropagation(); e.preventDefault(); MENU.swallow = 0; } }, true);
document.addEventListener('contextmenu', e => { if (MENU.swallow && performance.now() < MENU.swallow) e.preventDefault(); }, true);
/* arrow keys move through the menu; its keys never reach the world */
{ const m = $('#menuScr'); if (m) m.addEventListener('keydown', e => {
    const items = [...m.querySelectorAll('.mgrid button,.mfoot button')], i = items.indexOf(document.activeElement);
    const step = { ArrowDown: 2, ArrowUp: -2, ArrowRight: 1, ArrowLeft: -1, Home: -99, End: 99 }[e.key];
    if (step !== undefined) { e.preventDefault(); e.stopPropagation(); const j = step === -99 ? 0 : step === 99 ? items.length - 1 : cl((i < 0 ? 0 : i) + step, 0, items.length - 1); items[j].focus(); return; }
    if (e.key !== 'Escape' && e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopPropagation();
  }); }

/* ---------- Escape: popups first (src/hud-ui.js), then the menu (also a popup), then the window on top, then the world ---------- */
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !P || kbListening()) return;   // a key being chosen: Escape only cancels that (src/keys.js)
  if (e.target && e.target.matches && e.target.matches('input,select,textarea')) { e.target.blur(); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (SCREEN) return;                                                   // the map screen: the game's own handler closes it
  const top = winTop(); if (!top) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (top === 'panel' && PANEL === 'trade' && $('#panel .ph .x')) $('#panel .ph .x').click();   // Escape means what × means: the trade is cancelled, not left open out of sight
  else if (top === 'panel') { closePanel(); snd('ui.close'); } else if (WIN.close && WIN.close[top]) WIN.close[top](); else toggleEqWin(false);   // WIN.close: other windows say how they close (the Pets window, src/petwin.js)
  const next = winTop(); if (next) try { document.getElementById(next).focus({ preventScroll: true }); } catch (_) { }
  refreshHud();
}, true);

/* ---------- window focus: a window opened from the menu takes the keyboard focus ---------- */
{ const base = openPanel; openPanel = function (k, tab) { base(k, tab); const el = $('#panel'); if (k !== 'gear' && !el.hidden && MENU.focusNext) { MENU.focusNext = false; try { el.focus({ preventScroll: true }); } catch (_) { } } }; }
{ const base = ACT.mgo; ACT.mgo = d => { MENU.focusNext = true; base(d); MENU.focusNext = false; }; }
/* the panel re-renders often (health, timers): keep the focused control focused */
{ const base = renderPanel; renderPanel = function (top) {
    const el = $('#panel'), ae = document.activeElement, keep = ae && el && el.contains(ae) && ae !== el && !ae.id && ae.dataset && ae.dataset.a ? ae.dataset : null;
    const sel = keep ? `[data-a="${keep.a}"]` + ['s', 'k', 'u', 'p', 'v', 'f', 'id'].filter(k => keep[k] !== undefined).map(k => `[data-${k}="${CSS.escape(keep[k])}"]`).join('') : null;
    /* what is being typed stays: the box in hand and the ones in its row (a guild's name and its letters, a price and its note). Only while
       the panel itself offers the same value as before (a new one means the server or the page changed it), and only in the same window */
    const typing = ae && el && el.contains(ae) && ae.id && ae.matches('input,textarea') ? [ae, ...(ae.closest('.row') || ae).querySelectorAll('input,textarea')].filter(i => i.id && i.type !== 'range' && i.type !== 'checkbox' && i.value !== i.defaultValue).map(i => [i.id, i.defaultValue, i.value]) : [], kind = el && el.dataset.kind;
    let at = null; if (typing.length) try { at = [ae.selectionStart, ae.selectionEnd]; } catch (_) { }
    base(top);
    if (typing.length && el.dataset.kind === kind) for (const [id, d, v] of typing) { const i = document.getElementById(id); if (i && el.contains(i) && i !== ae && i.defaultValue === d && i.value !== v) { i.value = v; if (id === ae.id && at && at[0] !== null) try { i.setSelectionRange(at[0], at[1]); } catch (_) { } } }
    if (sel && !el.contains(document.activeElement)) { const q = el.querySelector(sel); if (q) try { q.focus({ preventScroll: true }); } catch (_) { } } }; }
/* the Character window follows item changes made anywhere (its slot popup included) */
{ const base = renderEqWin; renderEqWin = function (force) { base(force); if (IPOP.key && (IPOP.key.startsWith('slot:') || IPOP.key.startsWith('eq:'))) refreshItemPop(); }; }

/* ---------- Options → Interface ---------- */
function resetLayout() { delete SETTINGS.winPos; delete SETTINGS.eqPos; WIN.tmp = {}; EQW.tmp = null; EQW.auto = null; const pn = $('#panel'); if (pn) pn._pos = null; saveSettings(); placeAll(true); }
function placeAll(fresh) { SAFE.ok = false; if (SETTINGS.eqOpen && !$('#eqwin').hidden) placeEqWin(); placePanel(!!fresh); winFreeAll(); placeMenu(); if (IPOP.key) placeIpop(); }
Object.assign(ACT, {
  optbag: d => { SETTINGS.bagStyle = d.v === 'grid' ? 'grid' : 'classic'; saveSettings(); renderPanel(); snd('ui.page'); },
  optscale: d => { SETTINGS.uiScale = UI_SCALES.includes(+d.v) ? +d.v : 1; saveSettings(); applyUiScale(); renderPanel(); placeAll(false); },
  optmove: () => { SETTINGS.winMove = SETTINGS.winMove === false; saveSettings(); renderPanel(); },
  optremember: () => { SETTINGS.winRemember = SETTINGS.winRemember === false; if (SETTINGS.winRemember === false) { WIN.tmp = Object.assign({}, SETTINGS.winPos || {}); EQW.tmp = SETTINGS.eqPos || null; } saveSettings(); renderPanel(); },
  optreset: () => { resetLayout(); log('Window layout reset.'); renderPanel(); } });
addEventListener('resize', () => placeAll(false));
addEventListener('orientationchange', () => setTimeout(() => { EQW.auto = null; placeAll(true); }, 250));

/* test hook additions (see tests/ui-shell-smoke) */
if (window.__SF) Object.assign(window.__SF, { PANELS, renderPanel: t => renderPanel(t), WIN, MENU, openMenu, closeMenu, toggleMenu, openCharacter, toggleCharacter, placePanel, uiScale, resetLayout, get SETTINGS() { return SETTINGS; } });
