/* ---------- Touch and phone helpers (controls overhaul stage C12, docs/controls/MOBILE.md) ----------
   Everything C1 to C11 added has to work with touch alone. The bar's own phone layout, its touch drag and the target strip live in
   src/actionbar.js; this file adds what reaches across windows:
     - "Add to bar": long-press any bindable thing in a window (spellbook, skills, backpack, pet window, actions list) and a small sheet
       offers the twelve slots. A slot is only ever a shortcut (the same { k, id } the bar always holds); nothing is moved or used.
     - Quick Bind on touch: a tap picks the action as the mouse hover does. There is no key to press on a bare touch screen, so the strip says so
       and offers the same "Add to bar" sheet; a keyboard or a controller attached to the phone binds keys as usual.
     - The on-screen keyboard: --kbd holds its height, and a window with a field in it shrinks above it so the search box stays in view.
   Never changes a desktop layout: every rule here waits for a touch press (pointerType touch or pen) or for the keyboard to open. */
const TU = { swallow: false, touching: false, sheet: null, lp: null, kbd: 0 };
(function tuCss() {
  const c = document.createElement('style'); c.id = 'tucss';
  c.textContent = `#tusheet{position:fixed;z-index:75;width:min(318px,94vw);padding:8px;border-radius:7px;background:linear-gradient(rgba(30,18,8,.97),rgba(12,7,3,.98));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 0 0 3px #1e1209,0 8px 20px rgba(0,0,0,.75);color:#efe3c3}
#tusheet h4{margin:0 0 6px;font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0}#tusheet p{margin:0 0 6px;font:12px/1.3 var(--wsans,system-ui);color:#a8977a}
#tusheet .tug{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}
#tusheet .tug button{min-height:48px;padding:2px;border-radius:5px;border:1px solid #120b05;background:#2c1d10;box-shadow:0 0 0 1px #6b5230;color:#f2dfa8;font:700 11px/1.05 var(--px);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;touch-action:manipulation}
#tusheet .tug button small{font:9px/1 var(--wsans,system-ui);color:#a8977a;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#tusheet .tug button:active{box-shadow:0 0 0 1px #ffd060}
#tusheet .tug button.tufull{background:#3a2412}#tusheet .tug button .tutag{color:#d8a860;font-size:8px}#tusheet .tug2{display:flex;gap:6px}#tusheet .tug2 .tux{flex:1}
#tusheet .tux{margin-top:6px;width:100%;min-height:44px;border-radius:5px;border:1px solid #6b5230;background:#2c1d10;color:#f2dfa8;font:12px var(--px);cursor:pointer}
#qb .tuadd{min-height:44px}
@media (max-height:520px){body.padon:has(#abar.two) #log{max-height:calc(100dvh - env(safe-area-inset-bottom) - 330px)}}
@media (max-height:520px){body.padon:has(#abar.fold) #log{max-height:calc(100dvh - env(safe-area-inset-bottom) - 312px)}}   /* with a controller, Say stands above the folded bar's left end: the log ends above it */   /* a controller's diamonds and their badges own the corners: the log ends above them */
body:has(#abar.two) #qb{bottom:calc(env(safe-area-inset-bottom) + 8px + var(--abh,99px) + 26px)}   /* Quick Bind's strip sits above the two-row bar, never over it */
body:has(#abar.two) #log{max-height:calc(100dvh - env(safe-area-inset-bottom) - 316px);overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;-webkit-mask-image:linear-gradient(transparent,#000 16px);mask-image:linear-gradient(transparent,#000 16px)}   /* the two-row bar and its tabs own the strip above the bottom edge */
html.kbd-open #panel{top:4px!important;max-height:calc(var(--kbvh,100vh) - 8px)!important;transform:none!important}
@media (pointer:coarse){#abmenu .abl button,#abmenu .abset button{min-height:44px}#abmenu input{min-height:44px}#panel .kbtools{position:sticky;top:0;z-index:3;background:linear-gradient(#2e2015,#2a1d13);padding:4px 0}}`;
  document.head.appendChild(c);
})();

/* what a bindable thing puts on the bar: the catalogue's own entry for it ({ k, id }), or null (windows, passives, fixed keys) */
function tuEntryOf(el) {
  if (!el || !P || typeof qbOf !== 'function') return null; let h = null; try { h = qbOf(el); } catch (_) { }
  if (!h || !h.id) return null; const a = typeof actionOf === 'function' ? actionOf(h.id) : null; if (!a || !a.bar) return null;
  return { entry: { k: a.bar.k, id: a.bar.id }, name: h.name || a.n, id: h.id };
}
function tuSheetClose() { if (TU.sheet) { TU.sheet.remove(); TU.sheet = null; } ABX.addOpen = false; TU.undo = null; if (typeof popDrop === 'function') popDrop('tusheet'); }
function tuAddSheet(entry, name, near) {
  tuSheetClose(); abPickClose(); abTipHide(); ABX.addOpen = true; hotbarFill(P);
  const m = document.createElement('div'); m.id = 'tusheet'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Add ' + name + ' to the action bar');
  /* QA-17 (PR #690): every slot shows what it holds (a filled one is marked "replace", the same thing "already here"); a filled slot
     is replaced at once, without a confirmation, and the sheet then says what was there and offers Undo */
  const same = s => !!s && s.k === entry.k && s.id === entry.id && (entry.k !== 'eq' || s.ref === entry.ref);
  let g = ''; for (let i = 0; i < HOTBAR_SLOTS; i++) { const s = P.hotbar[i], inf = abInfo(s), kl = abKeyLabel(i), tag = !inf ? '' : same(s) ? 'already here' : 'replace';
    g += `<button type="button" data-slot="${i}" class="${inf && !same(s) ? 'tufull' : ''}" aria-label="Slot ${i + 1}${inf ? ', now ' + esc(inf.name) + (tag === 'replace' ? ', replace it' : ', already here') : ', empty'}" title="${inf ? esc(inf.name) + ' (' + tag + ')' : 'empty'}">${esc(kl || String(i + 1))}<small>${inf ? esc(inf.name) : 'empty'}</small>${inf ? '<small class="tutag">' + tag + '</small>' : ''}</button>`; }
  m.innerHTML = `<h4>Add ${esc(name)} to the bar</h4><p>Choose a slot. It is a shortcut only: nothing moves or is used up. A filled slot is replaced.</p><div class="tug">${g}</div><button type="button" class="tux" data-x="close">Cancel</button>`;
  document.body.appendChild(m); TU.sheet = m; abApplyLayout();
  m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x === 'close') return tuSheetClose();
    if (b.dataset.x === 'undo' && TU.undo) { const u = TU.undo; TU.undo = null; abSet(u.i, u.was); tuSheetClose(); log('Slot ' + (u.i + 1) + ' holds ' + u.wasName + ' again.'); return; }
    if (b.dataset.slot !== undefined) { const i = +b.dataset.slot, prev = P.hotbar[i] ? Object.assign({}, P.hotbar[i]) : null, was = abInfo(prev); abSet(i, entry);
      log(name + ' is on slot ' + (i + 1) + (was && !same(prev) ? ' (it replaced ' + was.name + ')' : '') + '.'); try { snd('ui.click'); } catch (_) { }
      if (!was || same(prev)) return tuSheetClose();
      TU.undo = { i, was: prev, wasName: was.name };
      m.innerHTML = `<h4>Slot ${i + 1}: ${esc(name)}</h4><p class="tudone">Slot ${i + 1} now holds ${esc(name)}. It replaced ${esc(was.name)}.</p><div class="tug2"><button type="button" class="tux" data-x="undo">Undo</button><button type="button" class="tux" data-x="close">Done</button></div>`;
      const d = m.querySelector('[data-x=close]'); if (d) d.focus({ preventScroll: true }); } });
  if (typeof popOpen === 'function') popOpen('tusheet', tuSheetClose);   // Escape (and the controller's B) closes the sheet first, before the window under it
  const w = Math.min(318, innerWidth * .94), h = m.offsetHeight, r = near && near.getBoundingClientRect ? near.getBoundingClientRect() : null;
  m.style.left = Math.max(4, Math.min(innerWidth - w - 4, r ? r.left + r.width / 2 - w / 2 : (innerWidth - w) / 2)) + 'px';
  m.style.top = Math.max(4, Math.min(innerHeight - h - 4, r ? r.bottom + 6 : (innerHeight - h) / 2)) + 'px';
  const f = m.querySelector('.tug button'); if (f) f.focus({ preventScroll: true });
}
/* long press on a bindable thing in a window */
const TU_WIN = '#panel,#eqwin,#qbcat,#menuScr';
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (e.pointerType !== 'mouse') { TU.touching = false; if (TU.swallow) setTimeout(() => { TU.swallow = false; }, 350); } }, true);   // the click that belongs to a long press comes within a few ms of the lift
addEventListener('pointerdown', e => {
  TU.swallow = false; TU.touching = e.pointerType !== 'mouse';
  if (e.pointerType === 'mouse' || !P || (typeof QB !== 'undefined' && QB.on) || !e.target.closest) return;
  clearTimeout(TU.lp); const t = e.target; if (TU.sheet && !t.closest('#tusheet')) tuSheetClose();
  if (!t.closest(TU_WIN) || t.closest('input,select,textarea,.x,[data-msp]')) return;   // a spell sign's long press is src/magic.js's: it calls ACT.assign, which opens this same sheet (below)
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
  const stop = ev => { if (ev.pointerId !== id) return; if (ev.type === 'pointermove' && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 10) return; clearTimeout(TU.lp); TU.lp = null; removeEventListener('pointermove', stop, true); removeEventListener('pointerup', stop, true); removeEventListener('pointercancel', stop, true); };
  addEventListener('pointermove', stop, true); addEventListener('pointerup', stop, true); addEventListener('pointercancel', stop, true);
  TU.lp = setTimeout(() => { TU.lp = null; stop({ pointerId: id, type: 'pointerup' }); const h = tuEntryOf(t); if (!h) return; TU.swallow = true; tuAddSheet(h.entry, h.name, t.closest('.row,.optrow,[data-a],button') || t); }, 520);
}, true);
/* the click that follows the lifted finger of a long press belongs to the press: it must neither run what was pressed nor choose a slot of the sheet under the finger */
for (const ev of ['click', 'contextmenu']) addEventListener(ev, e => { if (TU.swallow) { if (ev === 'click') TU.swallow = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* the older "Slot" / "Assign to slot" buttons and the spell sign's long press open the same sheet instead of the old three-slot page */
if (typeof ACT !== 'undefined' && ACT.assign) ACT.assign = d => {   // eslint-disable-line no-func-assign
  if (!P || !d || !d.k || !d.id) return; const inf = abInfo({ k: d.k, id: d.id }); TU.swallow = TU.touching;   // a long press: its lifted finger must not choose a slot
  tuAddSheet({ k: d.k, id: d.id }, inf ? inf.name : d.id, null);
};

/* Quick Bind on touch */
if (typeof qbRender === 'function') {
  const base = qbRender;
  qbRender = function () {   // eslint-disable-line no-func-assign
    base.apply(this, arguments); if (!QB.el) return; const q = QB.el.querySelector('.qbmsg'); let b = QB.el.querySelector('.tuadd');
    const touch = QB.on && QB.via === 'touch'; if (!touch) { if (b) b.remove(); return; }
    const h = QB.tgt && QB.tgt.id ? tuEntryOf(QB.tgt.el) : null;
    if (q && !QB.msg) q.textContent = QB.tgt ? (QB.tgt.id ? 'Touch picked ' + QB.tgt.name + '. A touch screen has no key to press: attach a keyboard or controller to bind one, or add it to a bar slot.' : (QB.tgt.note || '')) : 'Tap an action to pick it. A touch screen has no key to press: attach a keyboard or controller to bind keys.';
    if (h && !b) { b = document.createElement('button'); b.type = 'button'; b.className = 'tuadd'; b.textContent = 'Add to bar'; b.dataset.tu = 'add'; q.parentNode.insertBefore(b, q.nextSibling); b.addEventListener('click', ev => { ev.stopPropagation(); const k = QB.tgt && tuEntryOf(QB.tgt.el); if (k) tuAddSheet(k.entry, k.name, b); }); }
    else if (!h && b) b.remove();
  };
}

/* the on-screen keyboard: shrink the open window above it and keep the focused field in view */
function tuKb(h) {   // h: the keyboard's height in px (tests call it with a number)
  TU.kbd = Math.max(0, Math.round(h)); const de = document.documentElement, open = TU.kbd > 80;
  de.style.setProperty('--kbd', TU.kbd + 'px'); de.style.setProperty('--kbvh', (innerHeight - TU.kbd) + 'px'); de.classList.toggle('kbd-open', open);
  if (open) { const f = document.activeElement; if (f && f.matches && f.matches('input,textarea,select') && f.closest('#panel')) setTimeout(() => { try { f.scrollIntoView({ block: 'nearest' }); } catch (_) { } }, 30); }
}
if (window.visualViewport) { const k = () => tuKb(Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop)); visualViewport.addEventListener('resize', k); visualViewport.addEventListener('scroll', k); }
if (window.__SF) Object.assign(window.__SF, { TU, tuAddSheet, tuSheetClose, tuKb, tuEntryOf });
