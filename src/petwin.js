/* ---------- the Pets window (controls programme stage C14, Asmax 2026-12-18; docs/controls/PETS_WINDOW.md) ----------
   "with controller mode we need pet window if u tamer. with attack guard peace etc. and of course that should be bindable" and "not
   only controller keyboard mouse too". A small window a tamer keeps open while playing: every pet of yours with its health, loyalty
   and current order, the five orders for all of them at once (All Kill, Guard me, Follow me, Stay, Stop) and the same five for each
   pet on its own row, plus Release (asks once more). It opens from the HUD paw button (shown only while you have pets here), the
   Pets window key (ui:pets, Shift+P by default) and the game menu; it moves by its title bar and keeps its place.
   Nothing here is a rule: every button runs the same action as its key, bar slot or controller position (act:pet_* in
   src/actions-catalog.js, through actPet: offline petCommand in src/game.js, online owPetCmd in src/online.js, which only asks the
   server). The orders' meanings are shared/petorders.js. Quick Bind binds a hovered button (data-qbid); on a controller the right
   stick (or the D-pad in a window) moves the highlight, A presses, X binds, B closes. */
const PW = { el: null, btn: null, sig: '', pets: [], sure: null, keys: null, keysAt: 0 };
const PW_CMDS = [['attack', 'Kill', 'act:pet_attack'], ['guard', 'Guard', 'act:pet_guard'], ['follow', 'Follow', 'act:pet_follow'], ['stay', 'Stay', 'act:pet_stay'], ['halt', 'Stop', 'act:pet_stop']];
const PW_ALL = { attack: 'All Kill', guard: 'All Guard me', follow: 'All Follow me', stay: 'All Stay', halt: 'All Stop' };
/* the window's place in the key list, the action bar picker and the pad picker (src/actions-catalog.js reads ACT_WIN, src/keys.js KB_WIN) */
ACT_WIN.push(['pets', 'Pets window', 'Pets']);
KB_WIN.push(['ui:pets', 'Pets window', 'shift+p']); KB_CAT_OF['ui:pets'] = 'Pets';
/* your pets here (the same as actPetsHere: someone else's summon and a wild one are not yours) */
const pwPets = () => ents.filter(e => e.kind === 'pet' && !e.gone && !e.foreign && !(e.summon && e.summon.wild));
/* the control slots your followers fill (SK.slotsOf), and the followers that are not in the list because they do not stand in the
   world: the horse you ride, a bonded pet's spirit, one that found no room here. Online the server says (pet 'slots' news). */
function pwSlots() {
  if (ONW) return ONW.petSlots || null;
  return { used: petCount(), off: (P.mount ? [{ type: P.mount.type, why: 'ridden' }] : []).concat((P.petGhosts || []).map(g => ({ type: g.type, why: 'spirit' }))) };
}
const PW_OFF = { ridden: 'you are riding it', spirit: 'its spirit is with you. “Call back a pet” or “Let a pet\'s spirit go” (Bind keys, Pets)', away: 'no room for it here, it comes back later' };
const pwSlotN = n => n + (n === 1 ? ' slot' : ' slots');
/* the first key on each action now (kbMap: what a press would run), read at most once a second */
function pwKeys() {
  if (PW.keys && performance.now() - PW.keysAt < 1000) return PW.keys;
  const out = {}; try { for (const [ch, id] of Object.entries(kbMap())) if (!out[id] || ch.length < out[id].length) out[id] = ch; } catch (_) { }
  PW.keys = out; PW.keysAt = performance.now(); return out;
}
const pwKey = id => { const v = pwKeys()[id]; return v ? kbLabel(v) : ''; };
function pwCss() {
  if (document.getElementById('pwcss')) return; const st = document.createElement('style'); st.id = 'pwcss';
  st.textContent = `#petwin{position:fixed;z-index:11;width:340px;max-width:calc(100vw - 16px);color:#efe2c4;background:linear-gradient(#2b1f15,#1d140d);border:1px solid #8e7040;border-radius:7px;box-shadow:0 6px 22px rgba(0,0,0,.6);font:13px var(--wsans,sans-serif);transform:scale(var(--uis,1));transform-origin:0 0;touch-action:none}
#petwin .pwh{display:flex;align-items:center;gap:4px;min-height:36px;padding:0 0 0 10px;background:linear-gradient(#3e2d1f,#2a1d13);border-bottom:1px solid #6f5631;border-radius:6px 6px 0 0;cursor:move;user-select:none;-webkit-user-select:none}
#petwin .pwh b{font:600 15px/1.15 var(--wserif,serif);color:#ecd6a0;letter-spacing:.04em;margin-right:auto}
#petwin .pwh .x{width:36px;height:36px;font-size:22px;line-height:1;color:#dcc79c;background:none;border:0;border-radius:5px;cursor:pointer}
#petwin .pwb{padding:8px;display:flex;flex-direction:column;gap:7px;max-height:min(calc(70*var(--vh)),520px);overflow:auto}
#petwin .pwall{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
#petwin button.pc{position:relative;min-height:38px;padding:3px 2px;background:linear-gradient(#4a3524,#2f2117);border:1px solid #8a6c3c;color:#efe2c4;font:600 12px var(--wsans,sans-serif);border-radius:5px;cursor:pointer;line-height:1.1}
#petwin button.pc:hover,#petwin button.pc.gpf{filter:brightness(1.2);outline:2px solid #e8c674;outline-offset:0}
#petwin button.pc kbd{display:block;font:500 10px var(--wsans,sans-serif);color:#bfa874;min-height:11px}
#petwin button.pc.on{background:linear-gradient(#5d7a3a,#36501f);border-color:#a8d06a}
#petwin button.pc.k{background:linear-gradient(#6a2c22,#3f1812);border-color:#c0644c}
#petwin button.pc.rel{background:linear-gradient(#3a2a2a,#231818);border-color:#7d5a4a;font-weight:500}
#petwin button.pc.rel.sure{background:linear-gradient(#8a2a1c,#541208);border-color:#ff9a6a}
#petwin .pwrow{border:1px solid #5b4428;border-radius:6px;padding:6px;background:rgba(0,0,0,.18)}
#petwin .pwrow.sel{border-color:#e8c674}
#petwin .pwn{display:flex;align-items:baseline;gap:6px}#petwin .pwn b{font-weight:600;color:#f3e3bd;cursor:pointer}#petwin .pwn span{color:#bfa874;font-size:12px;margin-left:auto;white-space:nowrap}
#petwin .pwhp{height:6px;margin:4px 0 5px;background:#120c07;border:1px solid #4b3820;border-radius:3px;overflow:hidden}#petwin .pwhp i{display:block;height:100%;background:#5fd068}
#petwin .pwcmd{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}#petwin .pwcmd button.pc{min-height:32px;font-size:11px}
#petwin .pwslots b{font-weight:600;color:#ecd6a0}#petwin .pwnote{color:#bfa874;font-size:12px}
#b-pets{position:fixed;z-index:6;width:46px;height:46px;padding:0;display:flex;align-items:center;justify-content:center;flex-direction:column;font:600 10px var(--wsans,sans-serif)}
#b-pets .bagico,#b-pets .bagglyph{margin-bottom:-2px}#b-pets[hidden]{display:none!important}`;   /* display:flex above would beat the hidden attribute: the button showed with no pets, unplaced at the top left */
  document.head.appendChild(st);
}
function pwBuild() {
  if (PW.el) return PW.el; pwCss();
  const el = document.createElement('div'); el.id = 'petwin'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Pets'); el.tabIndex = -1;
  el.innerHTML = '<div class="pwh"><b>Pets</b><button class="x" type="button" data-pw="close" aria-label="Close the Pets window">×</button></div><div class="pwb"></div>';
  document.body.appendChild(el); PW.el = el;
  if (typeof winFree === 'function') winFree('#petwin', '.pwh', 'petwin', true);   // PR #682 "every window moves": one place for all of them
  else pwDragOwn(el);
  return el;
}
/* moving by the title bar when the shared helper (src/ui-shell.js winFree, PR #682) is not in this build: the same rule and store */
function pwDragOwn(el) {
  let mv = null;
  el.addEventListener('pointerdown', e => {
    const hd = e.target.closest('.pwh'); if (!hd || e.target.closest('button') || SETTINGS.winMove === false) return;
    const r = el.getBoundingClientRect(); mv = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    try { hd.setPointerCapture(e.pointerId); } catch (_) { } winRaise('petwin'); e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('pointermove', e => { if (!mv || e.pointerId !== mv.id) return; winStore('petwin', { x: Math.round(e.clientX - mv.dx), y: Math.round(e.clientY - mv.dy) }); pwPlace(); });
  const end = e => { if (mv && e.pointerId === mv.id) { mv = null; saveSettings(); } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  addEventListener('resize', () => { if (PW.el && !PW.el.hidden) pwPlace(); });
}
/* where it opens: where you left it, else at the right below the minimap; the title bar always stays on screen */
function pwPlace() {
  const el = PW.el; if (!el || el.hidden) return; if (typeof SAFE !== 'undefined' && !SAFE.ok && typeof readSafe === 'function') readSafe();
  const sl = typeof SAFE !== 'undefined' ? SAFE : { l: 0, t: 0, r: 0, b: 0 }, r = el.getBoundingClientRect(), saved = winSaved('petwin');
  const pwb = el.querySelector('.pwb'); if (pwb) pwb.style.maxHeight = '';
  let p = saved; if (!p) { const tr = document.getElementById('topr'), tb = tr ? tr.getBoundingClientRect() : null; p = { x: VW - sl.r - r.width - 10, y: tb ? tb.bottom + 64 : 120 };
    /* its first place keeps clear of the action bar (QA 2026-12-18 gap 2: on a phone it covered half the bar): shorter (the pet list
       scrolls) so it ends above the bar, and on a phone the free place that covers least of the HUD and the player */
    const ab = document.getElementById('abar'), br = ab && !ab.hidden ? ab.getBoundingClientRect() : null;
    if (br && br.width) {
      let btop = br.top; for (const t of ab.querySelectorAll('.qbtab, .pftab, .abtg')) { const q = t.getBoundingClientRect(); if (q.width && q.height) btop = Math.min(btop, q.top); }   // its tabs and target strip too
      const phone = VH < 520, top = phone ? sl.t + 4 : p.y, room = btop - 6 - top, h = el.getBoundingClientRect().height;
      if (pwb && h > room) pwb.style.maxHeight = Math.max(90, pwb.getBoundingClientRect().height - (h - room)) + 'px';
      if (phone && typeof winSlot === 'function') { const q = el.getBoundingClientRect(), s0 = winSlot(q.width, q.height, ['abar']); if (s0) p = { x: s0.x, y: Math.min(s0.y, btop - 6 - q.height) }; }
    } }
  const x0 = sl.l + 4, y0 = sl.t + 4, x1 = Math.max(x0, VW - sl.r - r.width - 4), y1 = Math.max(y0, VH - sl.b - 44);
  el.style.left = Math.round(cl(p.x, x0, x1)) + 'px'; el.style.top = Math.round(cl(p.y, y0, y1)) + 'px';
}
function pwOpen() {
  if (!P) return; const el = pwBuild(); if (!el.hidden) { winRaise('petwin'); return; }
  el.hidden = false; PW.sig = ''; pwRender(); pwPlace(); winRaise('petwin'); snd('ui.open'); SETTINGS.petwinOpen = true; saveSettings();
  if (!pwPets().length) log('You have no pets here. Tame a creature (Animal Taming) and it will show in the Pets window.', '#9fd0ff');
}
function pwClose() { if (!PW.el || PW.el.hidden) return; PW.el.hidden = true; PW.sure = null; winClosed('petwin'); snd('ui.close'); SETTINGS.petwinOpen = false; saveSettings(); }
function pwToggle() { if (PW.el && !PW.el.hidden) pwClose(); else pwOpen(); }
/* the rows: rebuilt only when the pets or the keys change, so a highlight (mouse, Quick Bind, controller) stays where it is */
function pwRender() {
  const el = PW.el; if (!el || el.hidden) return; const pets = pwPets(), sl = pwSlots();
  const keys = PW_CMDS.map(c => pwKey(c[2])).join('|') + '|' + pwKey('act:pet_dismiss'), sig = pets.map(p => (p.id || p.nid) + ':' + (p.name || '')).join(',') + '#' + keys + '#' + (PW.sure ? PW.sure.k : '') + '#' + (sl ? sl.used + sl.off.map(o => o.type + o.why).join() : '');
  if (sig !== PW.sig) {
    PW.sig = sig; PW.pets = pets; const body = el.querySelector('.pwb');
    const allBtns = PW_CMDS.map(([c, n, id]) => `<button type="button" class="pc${c === 'attack' ? ' k' : ''}" data-pw="cmd" data-c="${c}" data-id="all:${c}" data-qbid="${id}" title="${esc(PW_ALL[c])} (${esc(pwDesc(id))})">${esc(n)}<kbd>${esc(pwKey(id))}</kbd></button>`).join('');
    const rows = pets.map((p, i) => {
      const k = String(p.id || p.nid), sure = PW.sure && PW.sure.k === k && GT < PW.sure.until;
      return `<div class="pwrow" data-i="${i}"><div class="pwn"><b data-pw="sel" data-i="${i}" title="Select ${esc(p.name)}">${esc(cap1(p.name || 'pet'))}</b><span class="pwst"></span></div><div class="pwhp"><i></i></div><div class="pwcmd">`
        + PW_CMDS.map(([c, n, id]) => `<button type="button" class="pc${c === 'attack' ? ' k' : ''}" data-pw="one" data-c="${c}" data-i="${i}" data-id="${k}:${c}" data-qbid="${id}" title="${esc(n)}: ${esc(cap1(p.name || 'pet'))} only">${esc(n)}</button>`).join('')
        + `<button type="button" class="pc rel${sure ? ' sure' : ''}" data-pw="release" data-i="${i}" data-id="${k}:release" data-qbid="act:pet_dismiss" title="Release ${esc(p.name)} into the wild for good">${sure ? 'Sure?' : 'Release'}</button></div></div>`;
    }).join('');
    const kinds = sl ? `<div class="pwslots"><b>Control slots: ${sl.used} of ${SF.SK.PET_LIMIT} filled</b></div>` + sl.off.map(o => `<div class="pwnote pwoff">${esc(cap1(MON[o.type].n))} (${pwSlotN(SF.SK.petSlots(o.type))}): ${esc(PW_OFF[o.why] || '')}</div>`).join('') : '';
    body.innerHTML = kinds + `<div class="pwall" role="group" aria-label="Orders for all your pets">${allBtns}</div>` + (pets.length ? rows : '<div class="pwnote">You have no pets here. Tame a creature with Animal Taming and it shows here.</div>')
      + '<div class="pwnote">Kill attacks your selection. Guard follows you and fights whoever attacks you. Stop: peace, stand passive. Hover a button and use Bind keys to give it a key.</div>';
    if (typeof GP !== 'undefined' && GP.focus && !document.contains(GP.focus) && typeof gpRefind === 'function') { const b = gpRefind(el); if (b) gpSetFocus(b); }
  }
  pwLive();
}
const pwDesc = id => { try { const a = actionOf(id); return a ? a.n.replace(/^Pets: /, '') : id; } catch (_) { return id; } };
/* the live part: health, loyalty, the order now, the selected pet; drawn in place every refresh */
function pwLive() {
  const el = PW.el; if (!el || el.hidden) return;
  for (const row of el.querySelectorAll('.pwrow')) {
    const p = PW.pets[+row.dataset.i]; if (!p) continue; const f = p.max ? cl(p.hp / p.max, 0, 1) : 0;
    const bar = row.querySelector('.pwhp i'); bar.style.width = (f * 100).toFixed(1) + '%'; bar.style.background = f > .5 ? '#5fd068' : f > .25 ? '#f0c040' : '#e0503c';
    const st = (SF_PETORDERS.LABEL[p.order] || p.order || '') + (p.type && p.loyal !== undefined ? ' · ' + loyaltyWord(p) : '') + ' · ' + Math.ceil(p.hp || 0) + '/' + (p.max || 0) + (p.type && !p.summon ? ' · ' + pwSlotN(SF.SK.petSlots(p.type)) : '');
    const s = row.querySelector('.pwst'); if (s.textContent !== st) s.textContent = st;
    row.classList.toggle('sel', P && P.sel === p);
    for (const b of row.querySelectorAll('button[data-pw=one]')) b.classList.toggle('on', p.order === b.dataset.c);
  }
  const all = PW.pets.length && PW.pets.every(p => p.order === PW.pets[0].order) ? PW.pets[0].order : null;
  for (const b of el.querySelectorAll('.pwall button')) b.classList.toggle('on', all === b.dataset.c);
}
/* a button: the same action as its key (inputRun keeps one path for keys, the bar, the pad and this window) */
function pwClick(b) {
  const k = b.dataset.pw;
  if (k === 'close') return pwClose();
  if (k === 'toggle') return pwToggle();
  const p = b.dataset.i !== undefined ? PW.pets[+b.dataset.i] : null;
  if (k === 'sel') { if (p && !p.gone) { P.sel = p; if (typeof refreshHud === 'function') refreshHud(); } return pwLive(); }
  if (k === 'cmd') { const a = PW_CMDS.find(c => c[0] === b.dataset.c); if (a) inputRun(a[2], 'window'); return pwLive(); }
  if (!p || p.gone || !pwPets().includes(p)) { PW.sig = ''; return pwRender(); }
  if (k === 'one') { if (!SF_PETORDERS.ok(b.dataset.c)) return; INPUT.trace.push({ id: 'act:pet_' + (b.dataset.c === 'halt' ? 'stop' : b.dataset.c), src: 'window', one: String(p.id || p.nid), online: !!ONW, t: Math.round(performance.now()) }); if (INPUT.trace.length > 60) INPUT.trace.shift(); actPet(b.dataset.c, p); return pwLive(); }
  if (k === 'release') {   // asks once more: the second press within 4 s lets it go for good
    const key = String(p.id || p.nid);
    if (PW.sure && PW.sure.k === key && GT < PW.sure.until) { PW.sure = null; actPet('dismiss', p); PW.sig = ''; return pwRender(); }
    PW.sure = { k: key, until: GT + 4 }; log('Press Release again to let ' + p.name + ' go for good.', '#ffb070'); PW.sig = ''; return pwRender();
  }
}
/* clicks: capture, so no other handler (the online command filter reads data-a only) takes them first */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#petwin [data-pw], #b-pets, #menuScr [data-pw]'); if (!b || !P) return;
  if (typeof QB !== 'undefined' && QB.on) return;   // Quick Bind: a press only picks what the next key goes to
  e.preventDefault(); e.stopImmediatePropagation(); if (b.closest('#menuScr')) { closeMenu(true); return pwOpen(); }
  try { pwClick(b); } catch (x) { console.error(x); }
}, true);
document.addEventListener('pointerdown', e => { if (PW.el && !PW.el.hidden && e.target.closest && e.target.closest('#petwin') && winTop() !== 'petwin') winRaise('petwin'); }, true);
/* Escape (and the controller's B) closes it when it is the window on top (src/ui-shell.js closes the top window) */
WIN.close = WIN.close || {}; WIN.close.petwin = () => pwClose();
/* the HUD paw button (only while you have pets here; a ghost commands none, and on a phone it lay over the ghost panel's words) and the menu entry */
function pwHudBtn() {
  if (PW.btn) return PW.btn; pwCss();
  const b = document.createElement('button'); b.type = 'button'; b.id = 'b-pets'; b.className = 'round'; b.dataset.pw = 'toggle'; b.dataset.qbid = 'ui:pets'; b.hidden = true;
  b.setAttribute('aria-label', 'Pets window'); b.title = 'Pets window'; b.innerHTML = (typeof bagIcon === 'function' ? bagIcon({ id: 'crook' }, 24) : '') + '<span>Pets</span>';
  document.body.appendChild(b); PW.btn = b; return b;
}
/* the menu's Pets entry is there only while you have pets (the menu stays the six destinations for everyone else) */
function pwMenu(on) {
  const g = document.querySelector('#menuScr .mgrid'), b = g && g.querySelector('[data-pw]'); if (!g || !!b === on) return;
  if (on) g.insertAdjacentHTML('beforeend', `<button type="button" data-pw="open" data-qbid="ui:pets">${typeof bagIcon === 'function' ? bagIcon({ id: 'crook' }, 30) : ''}<span>Pets</span><kbd>⇧P</kbd></button>`); else b.remove();
}
function pwTick() {
  if (!P) { if (PW.btn) PW.btn.hidden = true; pwMenu(false); if (PW.el && !PW.el.hidden) pwClose(); return; }
  const n = pwPets().length, b = pwHudBtn(); pwMenu(n > 0); const hide = !n || !!P.ghost || (typeof SCREEN !== 'undefined' && !!SCREEN);
  if (b.hidden !== hide) b.hidden = hide;
  if (!hide) { const tr = document.getElementById('topr'), r = tr && tr.getBoundingClientRect(); const right = (r && r.width ? Math.max(4, VW - r.right) : 8) + 'px'; let y = r && r.height ? r.bottom + 8 : 200;
    const tf = document.getElementById('tgt'), q = tf && !tf.hidden && tf.getBoundingClientRect(); if (q && q.height && q.right > VW - 54 && q.top < y + 46 && q.bottom > y) y = q.bottom + 6;   // on a phone the target frame sits right there: the button covered its ×
    const top = Math.round(y) + 'px'; if (b.style.top !== top) b.style.top = top; if (b.style.right !== right) b.style.right = right; }
  if (PW.el && !PW.el.hidden) pwRender();
}
setInterval(() => { try { pwTick(); } catch (x) { console.error(x); } }, 250);
/* the window's key: ui:pets runs through inputUi like every window key, offline and online */
{ const base = inputUi; inputUi = function (id, what) { if (what === 'pets') { if (typeof SCREEN !== 'undefined' && SCREEN) return; return pwToggle(); } return base.apply(this, arguments); }; }   // eslint-disable-line no-func-assign
ACT.pwopen = () => pwOpen();
if (window.__SF) Object.assign(window.__SF, { PW, pwOpen, pwClose, pwToggle, pwRender, pwPets, owPetNews: typeof owPetNews === 'function' ? owPetNews : undefined, pwTop: () => winTop(), petCommand: typeof petCommand === 'function' ? petCommand : undefined, PO: SF_PETORDERS });
