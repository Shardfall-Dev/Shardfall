/* ---------- controllers (Steam Deck and any standard gamepad), presentation and input only ----------
   The Gamepad API in the UO spirit: the left stick walks (the same intent as the touch stick, so online play sends the same
   moves), and every button stands in for a key the game already has: it sends that key through the page's own key handlers,
   so offline and online behave exactly as the keyboard does, and a rebound key (Options > Key bindings) moves with it.
   No pressed combat abilities: X arms your swings (Space), Y switches War / Peace (Tab), RT is Next target (Q).
     A  interact (talk, gather, loot, open) or press the highlighted window button     B  Escape (close, cancel, clear target)
     X  attack (arm swings, Space)     Y  War / Peace (Tab)     LB  Backpack     RB  Character (paper doll)
     LT hold to run     RT  next target     View  World map     Menu  Options     L3  Say (speech line)     R3  Journal
     D-pad  left / up / right: hotbar 1 / 2 / 3, down: bandage yourself
     Right stick  moves the highlight between the buttons of the open window (on the title screen the D-pad does too)
   Windows never take the left stick away: you keep walking with a window open, as with W A S D. Nothing here is saved
   except the one-off Handheld interface size the first time a Steam Deck's own controller is seen on a small screen. */
var GP = { on: false, id: '', idx: -1, x: 0, y: 0, run: false, prev: [], held: {}, rs: 0, rsT: 0, focus: null, told: false, pads: 0 };
const GP_DEAD = .22, GP_RS = .6, GP_REPEAT = 220;
const GP_NAV_SEL = 'button:not([disabled]),[data-a],a[href],input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])';
const gpDeck = id => /steam deck|28de|valve/i.test(id || '');
const gpKey = (id, def) => { try { const k = typeof kbKeyOf === 'function' ? kbKeyOf(id, def) : def; return k || null; } catch (_) { return def; } };
/* the button table: index in the standard mapping → what it does. Keys go through the page's handlers like real ones. */
const GP_MAP = {
  0: { key: () => gpKey('act:interact', 'e'), n: 'Interact' }, 1: { key: () => 'Escape', n: 'Back / cancel' },
  2: { key: () => ' ', n: 'Attack (arm swings)' }, 3: { key: () => 'Tab', n: 'War / Peace' },
  4: { key: () => gpKey('ui:bag', 'b'), n: 'Backpack' }, 5: { key: () => gpKey('ui:character', 'c'), n: 'Character' },
  7: { key: () => gpKey('act:cycle', 'q'), n: 'Next target' }, 8: { key: () => gpKey('ui:map', 'm'), n: 'World map' },
  9: { key: () => gpKey('ui:menu', 'o'), n: 'Options' }, 10: { key: () => 'Enter', n: 'Say' }, 11: { key: () => gpKey('ui:journal', 'l'), n: 'Journal' },
  12: { key: () => '2', n: 'Hotbar 2' }, 13: { key: () => gpKey('act:firstaid', 'f'), n: 'Bandage yourself' }, 14: { key: () => '1', n: 'Hotbar 1' }, 15: { key: () => '3', n: 'Hotbar 3' },
};
const GP_HELP = [['Left stick', 'Walk (hold LT to run)'], ['A', 'Interact, or press the highlighted button'], ['B', 'Back: close a window, cancel, clear the target'], ['X', 'Attack: arm your swings on the target'], ['Y', 'War / Peace'], ['RT', 'Next target'], ['LB / RB', 'Backpack / Character'], ['D-pad', 'Hotbar 1 2 3 (left, up, right), bandage yourself (down)'], ['Right stick', 'Move between the buttons of the open window'], ['View / Menu', 'World map / Options'], ['L3 / R3', 'Say / Journal']];
function gpSend(key, type) {   // a key through the page's own listeners (body target: a focused window button never swallows Space)
  if (!key) return; const code = key === ' ' ? 'Space' : key.length === 1 && /[a-z]/i.test(key) ? 'Key' + key.toUpperCase() : key.length === 1 && /\d/.test(key) ? 'Digit' + key : key;
  try { document.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true })); } catch (e) { console.error(e); }
}
/* the window the highlight lives in: the topmost open one, or the title / character screens before you are in the world */
function gpScope() {
  const vis = el => el && !el.hidden && el.getClientRects().length > 0;   // fixed windows have no offsetParent
  for (const id of ['owend', 'ipop', 'ctxm']) { const el = document.getElementById(id); if (vis(el)) return el; }
  const top = typeof winTop === 'function' ? winTop() : null; if (top && vis(document.getElementById(top))) return document.getElementById(top);
  for (const id of ['menuScr', 'panel', 'eqwin']) { const el = document.getElementById(id); if (vis(el)) return el; }
  if (typeof SCREEN !== 'undefined' && SCREEN) { const el = document.querySelector('.scr:not([hidden])'); if (el) return el; }
  const cc = document.getElementById('cc'); if (cc && !cc.hidden) return cc;
  return null;
}
function gpTargets(scope) {
  const out = []; for (const el of scope.querySelectorAll(GP_NAV_SEL)) { if (el.closest('[hidden]')) continue; const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue; if (el.parentElement && el.parentElement.closest(GP_NAV_SEL) && el.parentElement.closest(GP_NAV_SEL) !== el && scope.contains(el.parentElement.closest(GP_NAV_SEL))) continue; out.push(el); }
  return out;
}
function gpSetFocus(el) {
  if (GP.focus && GP.focus !== el) GP.focus.classList.remove('gpf'); GP.focus = el || null; if (!el) return;
  el.classList.add('gpf'); try { el.focus({ preventScroll: true }); } catch (_) { } try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) { }
}
function gpNav(dx, dy) {   // spatial: the nearest button in that direction, favouring the straight line
  const scope = gpScope(); if (!scope) return gpSetFocus(null); const list = gpTargets(scope); if (!list.length) return gpSetFocus(null);
  const cur = GP.focus && scope.contains(GP.focus) && list.includes(GP.focus) ? GP.focus : null;
  if (!cur) { list.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); }); return gpSetFocus(list[0]); }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = Infinity;
  for (const el of list) { if (el === cur) continue; const r = el.getBoundingClientRect(), ex = r.left + r.width / 2, ey = r.top + r.height / 2, vx = ex - cx, vy = ey - cy, along = vx * dx + vy * dy; if (along <= 2) continue; const across = Math.abs(vx * dy - vy * dx), s = along + across * 2.5; if (s < bs) { bs = s; best = el; } }
  if (best) gpSetFocus(best);
}
function gpPress(i) {
  if (i === 0 && GP.focus && document.contains(GP.focus) && gpScope() && gpScope().contains(GP.focus)) { GP.focus.click(); return; }   // A on a highlighted button presses it
  if (i === 1 && GP.focus) gpSetFocus(null);
  if (!P && i >= 12 && i <= 15) return gpNav(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0);   // title screen and creator: the D-pad moves the highlight
  if (!P && i !== 0 && i !== 1) return;
  if (typeof CHAT !== 'undefined' && CHAT.open && i !== 1) return;   // typing a line: only B (Escape) closes it
  const m = GP_MAP[i]; if (!m) return; const k = m.key(); if (!k) return; GP.held[i] = k; gpSend(k, 'keydown');
}
function gpRelease(i) { const k = GP.held[i]; if (k) { delete GP.held[i]; gpSend(k, 'keyup'); } }
function gpFirst(pad) {
  GP.told = true; const deck = gpDeck(pad.id);
  if (deck && Math.min(screen.width, screen.height) <= 800 && SETTINGS.uiScale === undefined && typeof UI_SCALES !== 'undefined' && UI_SCALES.includes(1.3)) { SETTINGS.uiScale = 1.3; saveSettings(); try { applyUiScale(); placeAll(false); } catch (_) { } }
  if (P) log('Controller ready: left stick walks, A interacts, X attacks, Y War / Peace, RT next target, LB / RB backpack and character, B goes back. Options > Key bindings lists every button.' + (deck && uiScale() === 1.3 ? ' Interface size is set to Handheld (Options).' : ''), '#9fd0ff');
}
function gpPoll() {
  let pads = []; try { pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch (_) { }
  const pad = pads.find(p => p.connected && p.mapping === 'standard') || pads.find(p => p.connected) || null; GP.pads = pads.length;
  if (!pad) { if (GP.on) gpLost(); return; }
  if (!GP.on || GP.idx !== pad.index) { GP.on = true; GP.idx = pad.index; GP.id = pad.id; GP.prev = []; document.body.classList.add('gp'); }
  if (!GP.told && P) gpFirst(pad);
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, m = Math.hypot(ax, ay);
  if (m > GP_DEAD) { const k = Math.min(1, (m - GP_DEAD) / (1 - GP_DEAD - .05)) / m; GP.x = ax * k; GP.y = ay * k; } else { GP.x = 0; GP.y = 0; }
  const bv = j => { const b = pad.buttons[j]; return b ? (typeof b === 'object' ? b.pressed || b.value > .5 : b > .5) : false; };
  GP.run = bv(6);
  for (let j = 0; j < pad.buttons.length && j < 17; j++) { const now = bv(j), was = !!GP.prev[j]; if (now && !was) gpPress(j); else if (!now && was) gpRelease(j); GP.prev[j] = now; }
  const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0, t = performance.now();   // right stick: the window highlight, with a repeat while held
  if (Math.hypot(rx, ry) > GP_RS) { const dx = Math.abs(rx) >= Math.abs(ry) ? Math.sign(rx) : 0, dy = dx ? 0 : Math.sign(ry); if (!GP.rs || t - GP.rsT > GP_REPEAT) { gpNav(dx, dy); GP.rsT = t; } GP.rs = 1; } else GP.rs = 0;
  if (GP.focus && (!document.contains(GP.focus) || !gpScope() || !gpScope().contains(GP.focus))) gpSetFocus(null);
}
function gpLost() { for (const i of Object.keys(GP.held)) gpRelease(i); GP.on = false; GP.x = GP.y = 0; GP.run = false; GP.prev = []; gpSetFocus(null); document.body.classList.remove('gp'); }
/* the walk intent from the stick, the same shape as the touch stick's (src/game.js moveIntent) */
function gpIntent() {
  if (!GP.on || (!GP.x && !GP.y) || !P || P.dead || (typeof CHAT !== 'undefined' && CHAT.open)) return null;
  const jx = GP.x, jy = GP.y, tx = jx / HW + jy / HH, ty = jy / HH - jx / HW, tm = Math.hypot(tx, ty); if (!tm) return null; const m = Math.hypot(jx, jy);
  return { vx: tx / tm, vy: ty / tm, want: Math.min(1, m), sprint: GP.run || !!P.sprintOn || (SETTINGS.stickSprint && m > .95) };
}
{ const gpLoop = () => { try { gpPoll(); } catch (e) { console.error(e); } requestAnimationFrame(gpLoop); }; requestAnimationFrame(gpLoop); }
addEventListener('gamepadconnected', () => { try { gpPoll(); } catch (_) { } });
addEventListener('gamepaddisconnected', () => { try { gpPoll(); } catch (_) { } });
{ const base = resetInput; resetInput = function () { for (const i of Object.keys(GP.held)) gpRelease(i); GP.x = GP.y = 0; GP.run = false; return base.apply(this, arguments); }; }
if (window.__SF) Object.assign(window.__SF, { GP, GP_MAP, GP_HELP, gpPoll, gpNav, gpScope, gpIntent, gpDeck });
