/* ---------- the left HUD column: objective, message log, controls panel (QA 2026-12-23) ----------
   The log grows down from under the objective and the controls panel (#gph) grows up from the bottom; on a 1280x720 screen a new
   character's welcome lines ran under the controls. Nothing here is placed by screen size: the log is fitted to the room that is left
   between what is really drawn above and below it, and keeps the newest lines when there is less room than text.
   - A short window stands the controls panel in two columns, which gives the log about 90 px more.
   - Where the column has no room at all (a phone held sideways), the log goes beside the player frame, above the player’s head and name.
   A phone held upright anchors the log to the bottom (src/head.html) and is left to that. */
const HF = { at: 0, sig: '', n: 0 };
const HF_ABOVE = ['#me', '#obj', '#chips', '#topr', '#tgt', '#ghost', '#owbar'], HF_BELOW = ['#gph', '#b-say', '#abar', '#abar .abtg', '#abar .qbtab', '#abar .pftab', '#act'];
function hfRect(sel) { const e = document.querySelector(sel); if (!e || e.hidden) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; }
function hfZoom(e) { return e.currentCSSZoom || parseFloat(getComputedStyle(e).zoom) || 1; }
/* the free height for a box spanning x0..x1 that starts at or below `from`: it moves down past what already covers that line,
   and ends above the first thing below */
function hfRoom(x0, x1, from, floor, rects) {
  let top = from, bottom = floor;
  const col = rects.filter(r => r && r.left < x1 && r.right > x0).sort((a, b) => a.top - b.top);
  for (const r of col) { if (r.top <= top + 24) { if (r.bottom + 6 > top) top = r.bottom + 6; } else bottom = Math.min(bottom, r.top - 6); }
  return { top, bottom, h: bottom - top };
}
/* the controls panel stands above the action bar and its tabs where the screen is narrow enough for them to meet */
function hfLift(gph) {
  if (gph.style.bottom) gph.style.bottom = '';
  if (document.body.classList.contains('padon')) return;
  const g = hfRect('#gph'); if (!g) return;
  const hit = ['#abar', '#abar .qbtab', '#abar .pftab'].map(hfRect).filter(r => r && r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top);
  if (hit.length) gph.style.bottom = Math.round((innerHeight - Math.min(...hit.map(r => r.top)) + 6) / hfZoom(gph)) + 'px';
}
/* fitting measures the log unfitted, so the page is laid out twice; done six times a second for the same answer, that was a good part of
   what Safari's engine spent on the HUD. The loop fits again only when something it reads has changed, and every two seconds anyway. */
function hfSig() {
  const log = document.getElementById('log'); return [innerWidth, innerHeight, document.body.className, log ? [log._h, log.childElementCount, log.scrollHeight, log.className, log.style.cssText].join() : '', playerKeepOut().top | 0,
    ...[...HF_ABOVE, ...HF_BELOW, '#b-int'].map(s => { const r = hfRect(s); return r ? [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0].join() : '-'; })].join(';');
}
function hfTick() { if (typeof macPlace === 'function') macPlace(); if (++HF.n % 13 && hfSig() === HF.sig) return; hudFit(); HF.sig = hfSig(); }
/* the errand line stands at a fixed height, and a second line of effects in the player frame (poisoned, a boon, a disguise) ran
   behind it: when the frame grows past that height, the line goes down with it */
function hfObj() {
  const o = document.getElementById('obj'); if (!o) return; if (o.style.top) o.style.top = '';
  const me = hfRect('#me'), r = hfRect('#obj'); if (!me || !r || r.top >= me.bottom || r.left >= me.right || r.right <= me.left) return;
  o.style.top = Math.round((me.bottom + 4) / hfZoom(o) - (parseFloat(getComputedStyle(o).marginTop) || 0)) + 'px';
}
/* A phone held upright (2026-12-28): the log stood over the character, their name and the person beside them. It now lives in the
   free ground between the errand line and the character's name; the buttons and the bar are where they always were. */
function hfUpright(log) {
  const z = hfZoom(log), me = playerKeepOut();
  let top = 8; for (const r of ['#me', '#obj', '#tgt', '#ghost'].map(hfRect)) if (r && r.top < me.top) top = Math.max(top, r.bottom + 6);
  const px = v => Math.round(v / z) + 'px', st = log.style, put = (k, v) => { if (st[k] !== v) st[k] = v; };
  const act = hfRect('#b-int'), wide = act && act.top < me.top && act.bottom > top && act.left > innerWidth / 2 ? Math.min(360, act.left - 14) : Math.min(innerWidth - 16, 360);   // Interact stands over that ground when something is near: the ends of the lines were under it
  log.classList.remove('side'); log.classList.add('fit');
  put('top', px(top - (parseFloat(getComputedStyle(log).marginTop) || 0) * z)); put('bottom', 'auto'); put('left', px(8)); put('right', 'auto'); put('width', px(wide)); put('maxHeight', px(Math.max(20, me.top - 20 - top)));
  log.classList.toggle('over', log.scrollHeight > log.clientHeight + 1);
}
/* the online bar stands in the middle of the top edge, and on a tablet held upright, a small laptop window or a short sideways phone it lay
   over the errand line, the player frame or the minimap (bug hunt 2027-01-01). Where it would, it takes two rows in the room between them. */
function hfBar() {
  const o = document.getElementById('owbar'); if (!o) return; const st = o.style; st.left = st.top = st.maxWidth = st.flexWrap = st.justifyContent = st.rowGap = '';
  const b = hfRect('#owbar'); if (!b || b.top > innerHeight / 2) return;   // an upright phone's bar lies at the bottom
  const me = hfRect('#me'), obj = hfRect('#obj'), map = hfRect('#topr');
  if (![me, obj, map].some(r => r && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 12 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 12)) return;
  const z = hfZoom(o), px = v => Math.round(v / z) + 'px';
  const l = Math.max(me ? me.right : 0, obj ? obj.right : 0) + 8, r = (map ? map.left : innerWidth) - 8;
  st.flexWrap = 'wrap'; st.justifyContent = 'center'; st.rowGap = '4px';
  if (r - l >= 240) { st.left = px((l + r) / 2); st.maxWidth = px(r - l); st.top = px(8); }
  else if (innerHeight > 500) { st.maxWidth = px(innerWidth - 16); st.top = px(Math.max(me ? me.bottom : 0, obj ? obj.bottom : 0, map ? map.bottom : 0) + 6); }
  else st.flexWrap = st.justifyContent = st.rowGap = '';   // the smallest phones sideways keep their own two rows (head.html)
}
function hudFit() {
  hfObj(); hfBar();
  const log = document.getElementById('log'), gph = document.getElementById('gph');
  if (gph) { gph.classList.toggle('two', innerHeight < 900 && !document.body.classList.contains('padon')); hfLift(gph); }
  if (!log) return;
  const off = getComputedStyle(log).display === 'none';
  if (!off && document.body.classList.contains('portrait') && !document.body.classList.contains('padon') && innerWidth <= 620) return hfUpright(log);
  if (off || document.body.classList.contains('portrait')) { log.classList.remove('fit', 'side', 'over'); log.style.top = log.style.bottom = log.style.left = log.style.right = log.style.width = log.style.maxHeight = ''; return; }
  const z = hfZoom(log);
  log.style.top = log.style.bottom = log.style.left = log.style.right = log.style.width = ''; log.classList.remove('side');
  const own = log.getBoundingClientRect(), css = getComputedStyle(log), home = own.top, x0 = own.left, x1 = own.left + own.width;
  const rects = [...HF_ABOVE, ...HF_BELOW].map(hfRect);
  let q = hfRoom(x0, x1, home, innerHeight - 8, rects), side = null;
  if (q.h < 60) {   // no room in the column: beside the player frame, clear of the minimap and the player
    const me = hfRect('#me'), map = hfRect('#topr'), obj = hfRect('#obj'), mirror = document.body.classList.contains('mirror');
    if (me) {
      const l = Math.max(me.right, obj ? obj.right : 0) + 8, r = Math.min(mirror ? innerWidth - 8 : (map ? map.left - 8 : innerWidth - 8), l + 360);
      const s = hfRoom(l, r, 8, playerKeepOut().top - 24, ['#tgt', '#ghost', '#owbar'].map(hfRect));
      if (r - l >= 160 && s.h > q.h) { q = s; side = { l, w: r - l }; }
    }
  }
  const px = v => Math.round(v / z) + 'px';
  if (side) { log.classList.add('side'); log.style.left = px(side.l); log.style.right = 'auto'; log.style.width = px(side.w); log.style.top = px(q.top - (parseFloat(css.marginTop) || 0) * z); }
  else if (q.top > home + 1) log.style.top = px(q.top - (parseFloat(css.marginTop) || 0) * z);
  log.classList.add('fit'); const mh = px(Math.max(0, q.h)); if (log.style.maxHeight !== mh) log.style.maxHeight = mh;
  log.classList.toggle('over', log.scrollHeight > log.clientHeight + 1);
}
{ const css = document.createElement('style'); css.id = 'hfcss';
  css.textContent = `#log.fit{display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;-webkit-mask-image:none;mask-image:none}#log.fit>div{flex:none}
#log.fit.over{-webkit-mask-image:linear-gradient(transparent,#000 16px);mask-image:linear-gradient(transparent,#000 16px)}
body.scr-open #log.fit{display:none}
#wnote{position:fixed;z-index:44;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 8px);display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;font-size:14px;line-height:1.25}
body.portrait.online #wnote{bottom:calc(env(safe-area-inset-bottom) + 62px)}
#wnote>div{max-width:min(520px,100%);padding:4px 10px;border-radius:4px;background:rgba(10,7,4,.9);box-shadow:0 0 0 1px #6b5128;text-align:center;overflow-wrap:anywhere}
@media (max-height:360px){#obj{margin-top:2px;padding-top:2px;padding-bottom:2px}}
#gph.two{width:auto;display:grid;grid-template-columns:auto auto;column-gap:12px}#gph.two[hidden]{display:none}#gph.two .gph-t{grid-column:1/-1}`;
  document.head.appendChild(css); }
{ const hfLoop = t => { if (t - HF.at > 150) { HF.at = t; try { hfTick(); } catch (e) { console.error(e); } } requestAnimationFrame(hfLoop); }; requestAnimationFrame(hfLoop); }
/* a phone's windows cover the message log: what the forge made, why the shop refused, what a quest paid all went unread. While a window
   is open the newest two lines also show for a moment along the bottom, over the window; they never take a tap */
const WN = { ms: 3600, max: 2 };
function winNote(t, c) {
  const eq = document.getElementById('eqwin'); if (typeof phoneUI !== 'function' || !phoneUI() || !(PANEL || (eq && !eq.hidden))) return;   // the setting eqOpen stays on while the paper doll is not shown
  let el = document.getElementById('wnote'); if (!el) { el = document.createElement('div'); el.id = 'wnote'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const d = document.createElement('div'); d.textContent = t; d.style.color = c || '#e8e2d2'; el.appendChild(d); while (el.children.length > WN.max) el.firstChild.remove();
  setTimeout(() => d.remove(), WN.ms + Math.min(3000, String(t).length * 25));
}
addEventListener('resize', () => { HF.at = 0; });
if (window.__SF) Object.assign(window.__SF, { hudFit, playerKeepOut });
