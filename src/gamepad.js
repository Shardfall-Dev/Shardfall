/* ---------- controllers (Steam Deck and any standard gamepad), presentation and input only ----------
   The Gamepad API in the UO spirit: the left stick walks (the same intent as the touch stick, so online play sends the same
   moves), and every button runs the same action as the key the game already has for it (src/keys.js inputRun: one adapter,
   offline and online), wherever that key has been rebound.
   No pressed combat abilities: X arms your swings (Space), Y switches War / Peace (Tab), RT is Next hostile (Q).
     A  interact (talk, gather, loot, open) or press the highlighted window button     B  Escape (close, cancel, clear target)
     X  attack (arm swings, Space)     Y  War / Peace (Tab)     LB  Backpack     RB  Character (paper doll)
     LT hold to run     RT  next target     View  World map     Menu  Options     L3  Say (speech line)     R3  Journal
     D-pad  left / up / right: hotbar 1 / 2 / 3, down: bandage yourself
     Right stick  moves the highlight between the buttons of the open window (on the title screen the D-pad does too)
   Windows never take the left stick away: you keep walking with a window open, as with W A S D. Nothing here is saved
   except the one-off Handheld interface size the first time a Steam Deck's own controller is seen on a small screen. */
var GP = { guard: false, mode: 'kb', lastIn: 0, sig: '', fr: null, skey: '', hintKey: '', on: false, id: '', idx: -1, x: 0, y: 0, run: false, prev: [], held: {}, rs: 0, rsT: 0, focus: null, told: false, pads: 0 };
const GP_REPEAT = 220;
const gpDead = () => Math.max(.05, Math.min(.6, SETTINGS.padDead === undefined ? .22 : +SETTINGS.padDead || .22)), gpRs = () => Math.max(.3, Math.min(.9, SETTINGS.padDeadR === undefined ? .6 : +SETTINGS.padDeadR || .6));   // Options > Controls > Gamepad
const GP_NAV_SEL = 'button:not([disabled]),[data-a],a[href],summary,input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])';
const gpLayered = () => typeof plLayered === 'function' && plLayered();   // controls C10: the layered layout is the default; Legacy is the old table below
const gpDeck = id => /steam deck|28de|valve/i.test(id || '');
const gpKey = (id, def) => { try { const k = typeof kbKeyOf === 'function' ? kbKeyOf(id, def) : def; return k || null; } catch (_) { return def; } };
/* the button table: index in the standard mapping → the action it runs (src/keys.js inputRun, the same adapter as the key, offline
   and online; controls stage 1: no pretend key presses for gameplay). Only B (Escape: close, cancel, clear) and L3 (Enter: say)
   still go through the page's key handlers, because every window and popup layers its own Escape. */
const GP_MAP = {
  0: { act: 'act:interact', n: 'Interact' }, 1: { key: () => 'Escape', n: 'Back / cancel' },
  2: { act: 'act:arm', n: 'Attack (arm swings)' }, 3: { act: 'act:war', n: 'War / Peace' },
  4: { act: 'ui:bag', n: 'Backpack' }, 5: { act: 'ui:character', n: 'Character' },
  7: { act: 'act:cycle', n: 'Next hostile' }, 8: { act: 'ui:map', n: 'World map' },
  9: { act: 'ui:menu', n: 'Options' }, 10: { n: 'Say' }, 11: { act: 'ui:journal', n: 'Journal' },
  12: { act: 'vis:2', n: 'Hotbar 2' }, 13: { act: 'act:firstaid', n: 'Bandage yourself' }, 14: { act: 'vis:1', n: 'Hotbar 1' }, 15: { act: 'vis:3', n: 'Hotbar 3' },
};
const GP_HELP = [['Left stick', 'Walk (hold LT to run)'], ['A', 'Interact, or press the highlighted button'], ['B', 'Back: close a window, cancel, clear the target'], ['X', 'Attack: arm your swings on the target'], ['Y', 'War / Peace'], ['RT', 'Next hostile'], ['LB / RB', 'Backpack / Character'], ['D-pad', 'Hotbar 1 2 3 (left, up, right), bandage yourself (down)'], ['Right stick', 'Move between the buttons of the open window'], ['View / Menu', 'World map / Options'], ['L3 / R3', 'Say / Journal']];
function gpSend(key, type) {   // a key through the page's own listeners (body target: a focused window button never swallows Space)
  if (!key) return; const code = key === ' ' ? 'Space' : key.length === 1 && /[a-z]/i.test(key) ? 'Key' + key.toUpperCase() : key.length === 1 && /\d/.test(key) ? 'Digit' + key : key;
  try { document.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true })); } catch (e) { console.error(e); }
}
/* the window the highlight lives in: the topmost open one, or the title / character screens before you are in the world */
function gpScope() {
  const vis = el => el && !el.hidden && el.getClientRects().length > 0;   // fixed windows have no offsetParent
  for (const id of ['owend', 'gkeepw', 'hsoffer', 'ipop', 'ctxm', 'owline']) { const el = document.getElementById(id); if (vis(el)) return el; }
  const top = typeof winTop === 'function' ? winTop() : null; if (top && vis(document.getElementById(top))) return document.getElementById(top);
  for (const id of ['menuScr', 'panel', 'eqwin']) { const el = document.getElementById(id); if (vis(el)) return el; }
  { const el = document.getElementById('hdbar'); if (typeof DEC !== 'undefined' && DEC.on && vis(el)) return el; }   // SBX-1c: the house decorator's bar, while it is open (B closes it)
  if (typeof SCREEN !== 'undefined' && SCREEN) { const el = document.querySelector('.scr:not([hidden])'); if (el) return el; }
  const cc = document.getElementById('cc'); if (cc && !cc.hidden) return cc;
  /* bars that are not windows but have no other way in for a pad: the ghost's Return to shrine and Report, placing a house, and the helm
     while you are aboard. The stick still walks, and X stays Interact unless a button that can be bound is highlighted */
  if (typeof P !== 'undefined' && P) for (const id of [P.ghost ? 'ghost' : '', 'hsbar', P.ship ? 'shipbar' : '']) { const el = id && document.getElementById(id); if (vis(el)) return el; }
  return null;
}
function gpTargets(scope, all) {   // all: also what a scrolling window has above or below the screen (the highlight scrolls it into view)
  const out = []; for (const el of scope.querySelectorAll(GP_NAV_SEL)) { if (el.closest('[hidden]')) continue; const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || (!all && (r.bottom < 0 || r.top > innerHeight)) || r.right < 0 || r.left > innerWidth) continue; if (el.parentElement && el.parentElement.closest(GP_NAV_SEL) && el.parentElement.closest(GP_NAV_SEL) !== el && scope.contains(el.parentElement.closest(GP_NAV_SEL))) continue; out.push(el); }
  return out;
}
const gpSig = el => el.tagName + '|' + ['a', 'u', 'id', 't', 's', 'v', 'p', 'k'].map(k => el.dataset[k] || '').join('|') + '|' + (el.id || '') + '|' + (el.getAttribute('aria-label') || '');
/* windows that redraw (loot and shops every few ticks, after each take) replace their buttons: find the same button again, or the nearest one */
function gpRefind(scope) {
  const list = gpTargets(scope); if (!list.length) return null;
  const same = list.filter(el => gpSig(el) === GP.sig); if (same.length) return same[0];
  if (!GP.fr) return null; let best = null, bd = Infinity;
  for (const el of list) { const r = el.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - GP.fr[0], r.top + r.height / 2 - GP.fr[1]); if (d < bd) { bd = d; best = el; } }
  return best;
}
/* windows that take the pad on their own when they open (a pad cannot point): everything with buttons to press, except the pure readers */
const GP_NOAUTO = new Set(['bag', 'skills', 'log', 'chat', 'help', 'helppage', 'spells', 'keys', 'journal', 'abilities', 'names', 'skview']);
function gpAuto(scope) {
  if (scope.id === 'owend' || scope.id === 'owline') return scope.querySelector('button');   // Disconnected: one button, and A presses it
  if (scope.id !== 'panel' || GP_NOAUTO.has(scope.dataset.kind) || performance.now() - GP.lastIn > 10000) return null;
  const list = gpTargets(scope).filter(el => el.dataset.a !== 'close'); if (!list.length) return null;
  const ac = list.filter(el => el.classList.contains('ac') && !el.closest('.seg,.tabs')); const pool = ac.length && scope.dataset.kind === 'loot' ? ac : list;   // a loot window opens on Take all, the rest on their first button
  pool.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); }); return pool[0];
}
function gpSetFocus(el) {
  if (GP.focus && GP.focus !== el) GP.focus.classList.remove('gpf'); GP.focus = el || null; if (!el) return;
  GP.sig = gpSig(el); const fr = el.getBoundingClientRect(); GP.fr = [fr.left + fr.width / 2, fr.top + fr.height / 2]; { const sc = gpScope(); GP.skey = sc ? sc.id + ':' + (sc.dataset.kind || '') : ''; }
  el.classList.add('gpf'); try { el.focus({ preventScroll: true }); } catch (_) { } try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) { }
}
function gpNav(dx, dy) {   // spatial: the nearest button in that direction, favouring the straight line
  const scope = gpScope(); if (!scope) return gpSetFocus(null); const list = gpTargets(scope); if (!list.length) return gpSetFocus(null);
  const cur = GP.focus && scope.contains(GP.focus) && list.includes(GP.focus) ? GP.focus : null;
  if (!cur) { list.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); }); return gpSetFocus(list[0]); }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = Infinity;
  for (const el of gpTargets(scope, true)) { if (el === cur) continue; const r = el.getBoundingClientRect(), ex = r.left + r.width / 2, ey = r.top + r.height / 2, vx = ex - cx, vy = ey - cy, along = vx * dx + vy * dy; if (along <= 2) continue; const across = Math.abs(vx * dy - vy * dx), s = along + across * 2.5; if (s < bs) { bs = s; best = el; } }
  if (best) gpSetFocus(best);
}
function gpPress(i) {
  if (i === 0 && GP.focus && document.contains(GP.focus) && gpScope() && gpScope().contains(GP.focus)) { GP.focus.click(); return; }   // A on a highlighted button presses it
  if (i === 1 && GP.focus) gpSetFocus(null);
  if (!P && i >= 12 && i <= 15) return gpNav(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0);   // title screen and creator: the D-pad moves the highlight
  if (!P && i !== 0 && i !== 1) return;
  if (i === 2 && P && typeof PANEL !== 'undefined' && PANEL === 'loot') { const ta = document.querySelector('#panel:not([hidden]) [data-a="takeall"]'); if (ta) { ta.click(); return; } }   // X in a loot window: Take all
  if (typeof CHAT !== 'undefined' && CHAT.open && i !== 1) return;   // typing a line: only B (Escape) closes it
  if (i === 10) { if (typeof chatOpen === 'function') chatOpen(); return; }   // L3: the speech line, opened directly (no pretend Enter)
  const m = GP_MAP[i]; if (!m) return;
  if (m.act) { if (typeof SCREEN !== 'undefined' && SCREEN && !(SCREEN === 'map' && m.act === 'ui:map') && m.act !== 'act:war') return; inputRun(m.act, 'pad'); return; }   // one press, one intent (a held button never repeats)
  const k = m.key(); if (!k) return; GP.held[i] = k; gpSend(k, 'keydown');
}
function gpRelease(i) { const k = GP.held[i]; if (k) { delete GP.held[i]; gpSend(k, 'keyup'); } }
function gpFirst(pad) {
  GP.told = true; const deck = gpDeck(pad.id);
  if (deck && Math.min(screen.width, screen.height) <= 800 && SETTINGS.uiScale === undefined && typeof UI_SCALES !== 'undefined' && UI_SCALES.includes(1.3)) { SETTINGS.uiScale = 1.3; saveSettings(); try { applyUiScale(); placeAll(false); } catch (_) { } }
  if (P && gpLayered()) log('Controller ready: left stick walks (L3 runs), A target current, B back, X interact, Y last target. Hold LT, RT or both for more actions; LB / RB tap for friends / hostiles; LB + RB with the D-pad changes the set. Options > Controls > Controller layout changes any of it (Legacy is there too).' + (deck && uiScale() === 1.3 ? ' Interface size is set to Handheld (Options).' : ''), '#9fd0ff');
  else if (P) log('Controller ready: left stick walks, A interacts, X attacks, Y War / Peace, RT next target, LB / RB backpack and character, B goes back. Options > Controls lists every button.' + (deck && uiScale() === 1.3 ? ' Interface size is set to Handheld (Options).' : ''), '#9fd0ff');
}
function gpPoll() {
  let pads = []; try { pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch (_) { }
  /* one controller at a time: the one in use stays until another one is used while it is idle (a Steam Deck can show its own pad
     and Steam Input's virtual one; reading both would act twice) */
  const live = pads.filter(p => p.connected), busy = p => p.buttons.some(b => b && (typeof b === 'object' ? b.pressed : b > .5)) || p.axes.some(a => Math.abs(a) > .5);
  let pad = live.find(p => p.index === GP.idx) || null;
  if (!pad || !busy(pad)) { const other = live.find(p => p !== pad && busy(p)); if (other) pad = other; }
  if (!pad) pad = live.find(p => p.mapping === 'standard') || live[0] || null; GP.pads = pads.length;
  if (!pad) { if (GP.on) gpLost(); return; }
  if (!GP.on || GP.idx !== pad.index) { for (const i of Object.keys(GP.held)) gpRelease(i); GP.on = true; GP.idx = pad.index; GP.id = pad.id; GP.prev = []; GP.guard = true; document.body.classList.add('gp'); if (typeof plReset === 'function') plReset(); }   // buttons already down when a pad appears are ignored until let go
  if (!GP.told && P) gpFirst(pad);
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, m = Math.hypot(ax, ay);
  const gd = gpDead(); if (m > gd) { const k = Math.min(1, (m - gd) / (1 - gd - .05)) / m; GP.x = ax * k; GP.y = ay * k; } else { GP.x = 0; GP.y = 0; }
  const bv = j => { const b = pad.buttons[j]; return b ? (typeof b === 'object' ? b.pressed || b.value > .5 : b > .5) : false; };
  const val = j => { const b = pad.buttons[j]; return b ? (typeof b === 'object' ? Math.max(+b.value || 0, b.pressed ? 1 : 0) : +b || 0) : 0; };
  const now = []; for (let j = 0; j < 17; j++) now[j] = j < pad.buttons.length && bv(j);   // the whole pad is read before anything runs
  if (gpLayered()) { GP.run = false; plStep(pad, now, val); }   // controls C10: the layered layout (src/padlayers.js)
  else {
    GP.run = bv(6);
    if (GP.guard) { GP.prev = now.slice(); GP.guard = false; }
    for (let j = 0; j < 17; j++) { const was = !!GP.prev[j]; if (now[j] && !was) { GP.lastIn = performance.now(); GP.mode = 'pad'; gpPress(j); } else if (!now[j] && was) gpRelease(j); GP.prev[j] = now[j]; }
  }
  const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0, t = performance.now();   // right stick: the window highlight, with a repeat while held
  if (m > gd || Math.hypot(rx, ry) > gd) { GP.lastIn = t; GP.mode = 'pad'; }
  if (Math.hypot(rx, ry) > gpRs()) { const dx = Math.abs(rx) >= Math.abs(ry) ? Math.sign(rx) : 0, dy = dx ? 0 : Math.sign(ry); if (!GP.rs || t - GP.rsT > GP_REPEAT) { gpNav(dx, dy); GP.rsT = t; } GP.rs = 1; } else GP.rs = 0;
  const sc = gpScope();
  if (GP.focus && (!document.contains(GP.focus) || !sc || !sc.contains(GP.focus))) {
    const old = GP.focus, same = sc && GP.skey === sc.id + ':' + (sc.dataset.kind || ''); GP.focus = null; if (old) old.classList.remove('gpf');
    const back = same ? gpRefind(sc) : null; gpSetFocus(back || null);
  } else if (!GP.focus && sc) { const a = gpAuto(sc); if (a) gpSetFocus(a); }
}
function gpLost() { for (const i of Object.keys(GP.held)) gpRelease(i); if (typeof plReset === 'function') plReset(); GP.on = false; GP.x = GP.y = 0; GP.run = false; GP.prev = []; gpSetFocus(null); document.body.classList.remove('gp'); }
/* the walk intent from the stick, the same shape as the touch stick's (src/game.js moveIntent) */
function gpIntent() {
  if (!GP.on || (!GP.x && !GP.y) || !P || P.dead || (typeof CHAT !== 'undefined' && CHAT.open)) return null;
  const jx = GP.x, jy = GP.y, tx = jx / HW + jy / HH, ty = jy / HH - jx / HW, tm = Math.hypot(tx, ty); if (!tm) return null; const m = Math.hypot(jx, jy);
  return { vx: tx / tm, vy: ty / tm, want: Math.min(1, m), sprint: GP.run || !!P.sprintOn || (SETTINGS.stickSprint && m > .95) };
}

/* ---------- the controls hint (left side of the screen): what each button or key does right now ----------
   Options > Controls hint turns it off (SETTINGS.ctrlHint, on by default). It shows pad glyphs while the pad was the last thing
   you used and keys otherwise, follows what is open (a loot window says A takes, X takes all, B closes), never takes a click
   (pointer-events none) and stays off a touch screen with no controller. */
for (const t of ['keydown', 'pointerdown']) document.addEventListener(t, e => { if (e.isTrusted && !(t === 'pointerdown' && e.pointerType === 'touch')) GP.mode = 'kb'; }, true);
const gpEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const gpKeyName = k => !k ? '' : typeof kbLabel === 'function' ? kbLabel(k) : k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;   // kbLabel: a chord reads 'Shift+E', not 'shift+e'
function gpHintRows(pad) {   // [[glyph, what]]
  if (pad && gpLayered()) {   // controls C10: the diamonds show the actions; the hint only says how to reach them
    const kind = typeof PANEL !== 'undefined' ? PANEL : null, open = document.getElementById('panel') && !document.getElementById('panel').hidden && kind;
    if (open === 'loot') return [['A', 'Take'], ['X', 'Take all'], ['R-stick', 'Choose'], ['B', 'Close']];
    if (open) return [['A', 'Press'], ['X', 'Bind the highlighted action'], ['R-stick', 'Choose'], ['B', 'Close'], ['L-stick', 'Walk']];
    return [['L-stick', 'Walk (L3 runs)'], ['LT / RT', 'More actions'], ['RB / LB', 'Next hostile / friend'], ['LB + R-stick', 'Person that way'], ['LB + RB', 'Sets and windows'], ['Start', 'Options']];
  }
  const k = (id, def) => gpKeyName(gpKey(id, def)) || '–', kind = typeof PANEL !== 'undefined' ? PANEL : null;
  const open = document.getElementById('panel') && !document.getElementById('panel').hidden && kind;
  if (open === 'loot') return pad ? [['A', 'Take'], ['X', 'Take all'], ['R-stick', 'Choose'], ['B', 'Close']] : [['Click', 'Take'], ['Esc', 'Close'], ['W A S D', 'Walk away']];
  if (open && !GP_NOAUTO.has(open)) return pad ? [['A', 'Press'], ['R-stick', 'Choose'], ['B', 'Close'], ['L-stick', 'Walk']] : [['Click', 'Press'], ['Esc', 'Close'], ['W A S D', 'Walk']];
  if (open) return pad ? [['R-stick', 'Choose'], ['A', 'Press'], ['B', 'Close'], ['L-stick', 'Walk']] : [['Esc', 'Close'], ['W A S D', 'Walk']];
  return pad ? [['L-stick', 'Walk'], ['LT', 'Run'], ['A', 'Interact'], ['X', 'Attack'], ['Y', 'War / Peace'], ['RT', 'Next hostile'], ['LB', 'Backpack'], ['RB', 'Character'], ['Menu', 'Options']]
    : [['W A S D', 'Walk'], ['Hold right mouse', 'Walk that way'], ['Shift', 'Run'], [k('act:interact', 'e'), 'Interact'], ['Space', 'Attack / use bar action'], ['Tab', 'War / Peace'], [k('act:cycle', 'q'), 'Next hostile'], [k('tgt:nextperson', 'shift+e'), 'Next person'], [k('ui:bag', 'b'), 'Backpack'], [k('ui:character', 'c'), 'Character'], [k('ui:journal', 'l'), 'Journal'], [k('ui:map', 'm'), 'Map'], [k('ui:menu', 'o'), 'Options']];
}
const GP_COL = { A: '#4fb04f', B: '#d4503c', X: '#3f7fd8', Y: '#e0b030' };
function gpHint() {
  let el = document.getElementById('gph');
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  const show = typeof P !== 'undefined' && !!P && SETTINGS.ctrlHint !== false && !(typeof SCREEN !== 'undefined' && SCREEN) && !(coarse && !GP.on);
  if (!show) { if (el && !el.hidden) el.hidden = true; return; }
  const pad = GP.on && GP.mode === 'pad', rows = gpHintRows(pad), key = (pad ? 'p' : 'k') + JSON.stringify(rows);
  if (!el) { el = document.createElement('div'); el.id = 'gph'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  if (key !== GP.hintKey) { GP.hintKey = key; el.innerHTML = '<div class="gph-t">' + (pad ? 'Controller' : 'Controls') + '</div>' + rows.map(([g, w]) => `<div class="gph-r"><span class="gph-g${pad ? ' pad' : ''}"${pad && GP_COL[g] ? ` style="background:${GP_COL[g]}"` : ''}>${gpEsc(g)}</span><span class="gph-w">${gpEsc(w)}</span></div>`).join(''); }
  if (el.hidden) el.hidden = false;
}
{ const gpLoop = () => { try { gpPoll(); gpHint(); } catch (e) { console.error(e); } requestAnimationFrame(gpLoop); }; requestAnimationFrame(gpLoop); }
addEventListener('gamepadconnected', () => { try { gpPoll(); } catch (_) { } });
addEventListener('gamepaddisconnected', () => { try { gpPoll(); } catch (_) { } });
{ const base = resetInput; resetInput = function () { for (const i of Object.keys(GP.held)) gpRelease(i); GP.x = GP.y = 0; GP.run = false; return base.apply(this, arguments); }; }
if (window.__SF) Object.assign(window.__SF, { gpHint, gpHintRows, GP, GP_MAP, GP_HELP, gpPoll, gpNav, gpScope, gpIntent, gpDeck, gpSetFocus, gpLayered });
