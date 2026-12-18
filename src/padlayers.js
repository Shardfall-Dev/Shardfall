/* ---------- controller action layers (controls programme stage C10, owner brief §11-14; docs/controls/GAMEPAD.md) ----------
   The layered controller in the WoW Forever manner, with our own art and our own rules. Two diamonds: the D-pad on the left, the
   face buttons (Y top, B right, A bottom, X left, where they sit on the pad) on the right. Holding a trigger changes what the
   diamonds do: LT, RT and LT + RT each give eight positions, the D-pad alone four, so a set holds 4 + 8 + 8 + 8 = 28 positions;
   three sets (Combat, Healing and support, Crafting and utility) make 84. The face buttons without a trigger are four global
   controls (Target current, Back, Interact, Last target), also changeable. Every position holds an action id of the one resolver
   (src/keys.js inputRun: the same adapter as a key and a bar slot, offline and online), `slot:N` to link a position to the
   desktop bar's slot N explicitly, or nothing. Nothing here is a new rule: it only decides which action a press means.
   Input rules: the whole pad is sampled before anything runs; a trigger counts as held from its press point and lets go below a
   lower release point (hysteresis); a trigger alone never acts, nor does letting one go; LT + RT works in either order; a press
   acts once, on the press, in the layer held at that moment, and never again when the layer changes or the button is let go; an
   empty position on a held layer does nothing (it never falls back to the plain button); a bumper tap acts on release, only when
   nothing else was pressed while it was down; both bumpers make a chord (sets, windows). After a connect, a resume or a profile
   switch, buttons still held are ignored until they are let go. Only one controller is read at a time (the one last used), so a
   Steam Deck that also shows Steam Input's virtual pad never acts twice.
   Stored on this device only (localStorage shardfall.pad.v1): the layout choice, the three sets, the global buttons, the bumper
   taps and the active set. The Legacy layout (before this stage) stays selectable in Options > Controls > Controller layout. */
const PL_KEY = 'shardfall.pad.v1';
const PL_DIRS = ['up', 'right', 'down', 'left'], PL_FACE = ['y', 'b', 'a', 'x'], PL_ALL = PL_DIRS.concat(PL_FACE);
const PL_LAYERS = ['base', 'lt', 'rt', 'ltrt'], PL_LNAME = { base: 'No trigger', lt: 'LT held', rt: 'RT held', ltrt: 'LT + RT held' };
const PL_BTN = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const PL_GLYPH = { up: '▲', right: '▶', down: '▼', left: '◀', a: 'A', b: 'B', x: 'X', y: 'Y' };
const PL_COL = { a: '#4fb04f', b: '#d4503c', x: '#3f7fd8', y: '#e0b030' };
const PL_ID_RE = /^(act|ui|tgt|spell|slot|eq|vis):[\w.\-]{1,80}$/;
/* the brief's defaults (§12); empty positions with a hint are ready for the player's own weapons */
const PL_DEFAULT_SETS = [
  { name: 'Combat',
    base: { up: 'tgt:nearesthostile', right: 'act:cycle', down: 'act:firstaid', left: 'tgt:prevhostile' },
    lt: { a: 'spell:magery.04', b: 'tgt:self', x: 'act:firstaid', y: 'tgt:lastfriend', up: 'act:bandother', right: 'tgt:nextfriend', down: 'spell:magery.11', left: 'tgt:prevfriend' },
    rt: { a: 'spell:magery.05', b: 'spell:magery.18', x: 'act:arm', y: 'tgt:lasthostile', up: null, right: null, down: null, left: 'act:war' },
    ltrt: { a: 'spell:magery.32', b: 'act:use_draught', x: 'ui:spells', y: 'ui:bag', up: 'act:ride', right: 'act:tame', down: 'act:craft_blacksmithy', left: 'act:gather_mining' } },
  { name: 'Healing and support',
    base: { up: 'tgt:party', right: 'tgt:nextfriend', down: 'act:firstaid', left: 'tgt:prevfriend' },
    lt: { a: 'spell:magery.29', b: 'tgt:self', x: 'act:firstaid', y: 'tgt:lastfriend', up: 'act:bandother', right: 'spell:magery.25', down: 'spell:magery.11', left: 'spell:magery.15' },
    rt: { a: 'spell:magery.17', b: 'spell:magery.07', x: 'act:vet', y: 'tgt:pet', up: 'act:pet_follow', right: 'act:pet_attack', down: 'act:pet_stay', left: 'act:feed' },
    ltrt: { a: 'spell:magery.59', b: 'act:use_draught', x: 'act:use_antidote', y: 'act:use_manatonic', up: 'act:meditate', right: 'act:hide', down: 'act:use_stamtonic', left: 'act:detect' } },
  { name: 'Crafting and utility',
    base: { up: 'act:gather_mining', right: 'act:gather_lumberjacking', down: 'act:firstaid', left: 'act:gather_fishing' },
    lt: { a: 'act:craft_blacksmithy', b: 'act:smelt', x: 'act:craft_tailoring', y: 'act:craft_carpentry', up: 'act:craft_tinkering', right: 'act:craft_alchemy', down: 'act:craft_cooking', left: 'act:craft_bowcraft' },
    rt: { a: 'act:tame', b: 'act:lore', x: 'act:camp', y: 'act:track', up: 'act:gather_forage', right: 'act:armslore', down: 'act:itemid', left: 'act:dig' },
    ltrt: { a: 'spell:magery.32', b: 'spell:magery.45', x: 'ui:spells', y: 'ui:bag', up: 'act:ride', right: 'ui:skills', down: 'ui:journal', left: 'ui:map' } }];
const PL_HINT = { '0.rt.up': 'Weapon 1', '0.rt.right': 'Weapon 2', '0.rt.down': 'Shield' };   // shown on an empty default position: bind your own item (X on it in the backpack or paper doll)
const PL_DEFAULT_FACE = { a: 'tgt:current', b: 'tgt:cancel', x: 'act:interact', y: 'tgt:last' };
const PL_DEFAULT_TAPS = { lb: 'tgt:nextfriend', rb: 'act:cycle' };
/* fixed while a bumper is held (not stored): LB + RB together, RB alone, LB alone */
const PL_CHORD = { left: ['pad:setprev', 'Previous set'], right: ['pad:setnext', 'Next set'], b: ['ui:bag', 'Backpack'], up: ['ui:journal', 'Journal'], down: ['pad:chat', 'Say something'], y: ['ui:character', 'Character and effects'], a: ['ui:skills', 'Skills'], x: ['ui:spells', 'Spellbook'] };
const PL_RB = { left: 'tgt:prevhostile', right: 'act:cycle', up: 'tgt:nearesthostile', down: 'tgt:lasthostile' };
const PL_LB = { up: 'tgt:party', down: 'tgt:pet', left: 'tgt:prevfriend', right: 'tgt:nextfriend' };
const PL_TAP_MS = 600;
var PL = { cfg: null, lt: false, rt: false, lb: { down: false, used: false, t: 0 }, rb: { down: false, used: false, t: 0 }, cap: null, conf: null, flash: null, last: null, undo: [],
  rsLatch: false, edit: 0, pick: null, msg: '', hudSig: '', saveOk: true };
const plClone = o => JSON.parse(JSON.stringify(o));
const plOkId = v => v === null || (typeof v === 'string' && PL_ID_RE.test(v));
function plDefaults() { return { v: 1, layout: 'layered', active: 0, sets: plClone(PL_DEFAULT_SETS), face: Object.assign({}, PL_DEFAULT_FACE), taps: Object.assign({}, PL_DEFAULT_TAPS) }; }
/* read the stored layout and keep only what is valid: an unknown or broken value is the default, never a crash */
function plSanitize(o) {
  const d = plDefaults(); if (!o || typeof o !== 'object') return d;
  if (o.layout === 'legacy' || o.layout === 'layered') d.layout = o.layout;
  if (Number.isInteger(o.active) && o.active >= 0 && o.active < 3) d.active = o.active;
  if (Array.isArray(o.sets)) for (let i = 0; i < 3; i++) { const s = o.sets[i]; if (!s || typeof s !== 'object') continue;
    if (typeof s.name === 'string' && s.name.trim()) d.sets[i].name = s.name.replace(/[<>&"]/g, '').trim().slice(0, 24) || d.sets[i].name;
    for (const L of PL_LAYERS) { const src = s[L]; if (!src || typeof src !== 'object') continue; for (const b of (L === 'base' ? PL_DIRS : PL_ALL)) if (Object.prototype.hasOwnProperty.call(src, b) && plOkId(src[b])) d.sets[i][L][b] = src[b]; } }
  for (const k of ['face', 'taps']) if (o[k] && typeof o[k] === 'object') for (const b of Object.keys(d[k])) if (Object.prototype.hasOwnProperty.call(o[k], b) && plOkId(o[k][b])) d[k][b] = o[k][b];
  return d;
}
function plLoad() { if (PL.cfg) return PL.cfg; let o = null; try { o = JSON.parse(localStorage.getItem(PL_KEY) || 'null'); } catch (_) { } PL.cfg = plSanitize(o); return PL.cfg; }
function plSave() { try { localStorage.setItem(PL_KEY, JSON.stringify(plLoad())); PL.saveOk = true; } catch (_) { PL.saveOk = false; } return PL.saveOk; }
const plLayered = () => plLoad().layout !== 'legacy';
const plSet = i => plLoad().sets[i === undefined ? plLoad().active : i];
/* a position: { s: set index | -1 for the global face buttons, l: layer, b: button } */
function plGet(pos) { const c = plLoad(); if (pos.s < 0) return pos.l === 'tap' ? c.taps[pos.b] || null : c.face[pos.b] || null; const L = c.sets[pos.s][pos.l]; return L ? L[pos.b] || null : null; }
function plPut(pos, id) {
  if (!plOkId(id)) return false; const c = plLoad(); PL.undo.push(plClone(c)); if (PL.undo.length > 30) PL.undo.shift();
  if (pos.s < 0) (pos.l === 'tap' ? c.taps : c.face)[pos.b] = id; else c.sets[pos.s][pos.l][pos.b] = id;
  plSave(); PL.hudSig = ''; return true;
}
function plUndo() { const o = PL.undo.pop(); if (!o) return false; PL.cfg = plSanitize(o); plSave(); PL.hudSig = ''; return true; }
const plPosName = pos => pos.s < 0 ? (pos.l === 'tap' ? pos.b.toUpperCase() + ' tap' : PL_GLYPH[pos.b] + ' (no trigger)') : (pos.l === 'base' ? '' : (pos.l === 'ltrt' ? 'LT+RT+' : pos.l.toUpperCase() + '+')) + (PL_DIRS.includes(pos.b) ? 'D-pad ' + pos.b : pos.b.toUpperCase());
/* what an action id is called and looks like (the bar's own description, src/actionbar.js abInfo) */
function plEntry(id) {
  if (!id || !P) return null;
  const m = /^(slot|vis):(\d+)$/.exec(id); if (m) { const i = m[1] === 'vis' ? (typeof inputVis === 'function' ? inputVis(+m[2]) : +m[2] - 1) : +m[2] - 1, s = P.hotbar && P.hotbar[i];
    const inf = s && typeof abInfo === 'function' ? abInfo(s) : null; return { s, inf, name: 'Bar slot ' + (i + 1) + (inf ? ': ' + inf.name : ' (empty)') }; }
  if (id.startsWith('eq:')) { const f = typeof eqFind === 'function' ? eqFind(id.slice(3)) : { where: null }; const s = { k: 'eq', id: f.it ? f.it.id : '', ref: id.slice(3) };
    const inf = f.it && typeof abInfo === 'function' ? abInfo(s) : null; return { s, inf, name: inf ? inf.name : 'Missing item' , gone: !f.it }; }
  const a = typeof actionOf === 'function' ? actionOf(id) : null; if (!a) return { s: null, inf: null, name: /^spell:/.test(id) ? 'Spell not in your book' : id, gone: true };
  let inf = null; try { inf = a.bar && typeof abInfo === 'function' ? abInfo(a.bar) : null; } catch (_) { }
  return { s: a.bar, inf, name: a.n, why: typeof actionAvail === 'function' ? actionAvail(id) : '' };
}
const plName = id => { const e = plEntry(id); return e ? e.name : 'Empty'; };
const plShort = n => String(n || '').replace(/ \(.*\)$/, '').replace(/^(Pets|Use|Eat): /, '').replace(/^Target (current|self)$/i, (m, w) => w[0].toUpperCase() + w.slice(1)).replace(/^Bar slot (\d+): /, '$1: ');
/* ---------- the pad state machine (called by src/gamepad.js gpPoll for each frame while the layered layout is on) ---------- */
const plTrigOn = () => Math.max(.15, Math.min(.95, SETTINGS.padTrigOn === undefined ? .5 : +SETTINGS.padTrigOn || .5));
const plTrigOff = () => Math.max(.05, plTrigOn() - .2);
const plLayer = () => PL.lt && PL.rt ? 'ltrt' : PL.lt ? 'lt' : PL.rt ? 'rt' : 'base';
function plReset() {   // disconnect, focus loss, sleep, profile switch: nothing stays held, nothing fires on the way back
  PL.lt = PL.rt = false; PL.lb = { down: false, used: false, t: 0 }; PL.rb = { down: false, used: false, t: 0 }; PL.rsLatch = false; GP.guard = true; PL.hudSig = '';
}
function plRun(id, how) {
  PL.last = { id, how: how || 'pad', t: Math.round(performance.now()), layer: plLayer() };
  if (id === 'pad:setprev' || id === 'pad:setnext') return plSwitchSet(id === 'pad:setnext' ? 1 : -1);
  if (id === 'pad:chat') { if (typeof chatOpen === 'function') chatOpen(); return; }
  if (typeof inputRun === 'function') inputRun(id, 'pad');
}
function plSwitchSet(step) {
  const c = plLoad(); c.active = (c.active + step + 3) % 3; plSave(); PL.hudSig = '';
  if (P) log('Controller set ' + (c.active + 1) + ': ' + c.sets[c.active].name + '.', '#9fd0ff');
}
function plFlash(pos, ok) { PL.flash = { k: pos.l + '.' + pos.b, ok, t: performance.now() }; PL.hudSig = ''; }
/* one frame: now[] holds every button's state (already read), val(j) a trigger's value */
function plStep(pad, now, val) {
  const v6 = val(6), v7 = val(7);
  PL.lt = PL.lt ? v6 > plTrigOff() : v6 >= plTrigOn(); PL.rt = PL.rt ? v7 > plTrigOff() : v7 >= plTrigOn();
  if (GP.guard) { GP.prev = now.slice(); GP.guard = false; PL.lb.down = !!now[4]; PL.rb.down = !!now[5]; PL.lb.used = PL.rb.used = true; return; }
  const edge = j => now[j] && !GP.prev[j], up = j => !now[j] && GP.prev[j], any = now.some((b, j) => b && GP.prev[j] !== b);
  if (any) { GP.lastIn = performance.now(); GP.mode = 'pad'; }
  // bumpers first (a chord is both of them)
  for (const [j, me, other] of [[4, PL.lb, PL.rb], [5, PL.rb, PL.lb]]) {
    if (edge(j)) { me.down = true; me.t = performance.now(); me.used = other.down; if (other.down) other.used = true; }
    else if (up(j)) { const tap = !me.used && !other.down && performance.now() - me.t < PL_TAP_MS; me.down = false; me.used = false;
      if (tap && P && !PL.cap && !PL.conf && !(typeof CHAT !== 'undefined' && CHAT.open) && !plWindow()) { const id = plLoad().taps[j === 4 ? 'lb' : 'rb']; if (id) plRun(id, j === 4 ? 'lb tap' : 'rb tap'); } }
  }
  for (const j of [0, 1, 2, 3, 12, 13, 14, 15]) if (edge(j)) { if (PL.lb.down) PL.lb.used = true; if (PL.rb.down) PL.rb.used = true; plPress(PL_BTN[j]); }
  if (edge(8)) { if (PL.cap || PL.conf) plCapEnd('Binding cancelled.'); else if (P) plRun('ui:map'); }
  if (edge(9)) { if (PL.cap || PL.conf) plCapEnd('Binding cancelled.'); else if (P) plRun('ui:menu'); }
  if (edge(10) && P && typeof ACT !== 'undefined' && ACT.sprint && !(typeof CHAT !== 'undefined' && CHAT.open)) { PL.last = { id: 'act:sprint', how: 'l3', t: Math.round(performance.now()) }; ACT.sprint(); }
  if (edge(11) && P) plRun('tgt:setlast', 'r3');
  GP.prev = now.slice();
  // RB held + the right stick: the hostile that way on the screen (selection only)
  const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0, rm = Math.hypot(rx, ry);
  if (PL.rb.down && !plWindow() && P) { if (rm > gpRs()) { PL.rb.used = true; if (!PL.rsLatch) { PL.rsLatch = true; plAimSelect(rx, ry); } } else if (rm < gpRs() * .6) PL.rsLatch = false; }
  else if (PL.lb.down && !plWindow() && P) { if (rm > gpRs()) { PL.lb.used = true; if (!PL.rsLatch) { PL.rsLatch = true; plAimSelect(rx, ry, 'person'); } } else if (rm < gpRs() * .6) PL.rsLatch = false; }   // QA-16 (PR #690): LB held + the right stick: the person that way (townsfolk, players, your hireling)
  else if (typeof AIM !== 'undefined' && AIM && P && !plWindow()) plAimMove(rx, ry, rm);
  else PL.rsLatch = false;
}
/* a window the controller is working in (the highlight, A presses, B goes back) */
function plWindow() { const sc = typeof gpScope === 'function' ? gpScope() : null; return sc && sc.id !== 'cc' ? sc : null; }
function plPress(b) {
  if (typeof CHAT !== 'undefined' && CHAT.open) { if (b === 'b') { gpSend('Escape', 'keydown'); gpSend('Escape', 'keyup'); } return; }   // typing: only B (Escape) closes the line
  if (PL.conf) return plConfPress(b);
  if (PL.cap) return plCapPress(b);
  if (!P) { const j = +Object.keys(PL_BTN).find(k => PL_BTN[k] === b); return gpPress(j); }   // title and creator screens: the old navigation
  if (PL.lb.down && PL.rb.down) { const c = PL_CHORD[b]; if (c) plRun(c[0], 'lb+rb'); return; }
  if (PL.rb.down && PL_RB[b]) return plRun(PL_RB[b], 'rb');
  if (PL.lb.down && PL_LB[b]) return plRun(PL_LB[b], 'lb');
  const layer = plLayer(), win = layer === 'base' ? plWindow() : null;
  if (typeof SCREEN !== 'undefined' && SCREEN && layer === 'base' && b === 'b') { gpSend('Escape', 'keydown'); gpSend('Escape', 'keyup'); return; }   // the world map and other screens
  if (typeof AIM !== 'undefined' && AIM && AIM.pt && layer === 'base' && !win && b === 'a') return plAimConfirm();
  if (win) {   // a window: A presses the highlighted button, B goes back, X binds (or takes all from a body), the D-pad moves the highlight
    if (b === 'a' && GP.focus && document.contains(GP.focus) && win.contains(GP.focus)) { PL.last = { id: 'ui:press', how: 'a' }; GP.focus.click(); return; }
    if (b === 'b') { if (GP.focus) gpSetFocus(null); gpSend('Escape', 'keydown'); gpSend('Escape', 'keyup'); PL.last = { id: 'ui:back', how: 'b' }; return; }
    if (b === 'x') { if (typeof PANEL !== 'undefined' && PANEL === 'loot') { const ta = document.querySelector('#panel:not([hidden]) [data-a="takeall"]'); if (ta) { ta.click(); return; } }
      const hit = GP.focus && plBindable(GP.focus); if (hit) return plCapStart(hit); }
    if (PL_DIRS.includes(b)) { const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b]; return gpNav(d[0], d[1]); }
  }
  const pos = layer === 'base' ? (PL_DIRS.includes(b) ? { s: plLoad().active, l: 'base', b } : { s: -1, l: 'face', b }) : { s: plLoad().active, l: layer, b };
  const id = plGet(pos); plFlash(pos, !!id);
  if (!id) { PL.last = { id: null, how: 'empty', pos: plPosName(pos), layer }; return; }   // an empty position is empty: never the plain button's action
  plRun(id, plPosName(pos));
}
const plPadPanel = () => typeof PANEL !== 'undefined' && PANEL === 'padlayout' && !$('#panel').hidden;
/* ---------- ground aim: the right stick moves the circle, A places it, B cancels (tgt:cancel) ---------- */
function plAimMove(rx, ry, rm) {
  if (!AIM.pt) AIM.pt = { x: P.x, y: P.y };
  if (rm > gpDead()) { const dt = 1 / 60, sp = 6 * Math.min(1, (rm - gpDead()) / (1 - gpDead())), tx = rx / HW + ry / HH, ty = ry / HH - rx / HW, tm = Math.hypot(tx, ty) || 1;
    let nx = AIM.pt.x + tx / tm * sp * dt, ny = AIM.pt.y + ty / tm * sp * dt; const d = Math.hypot(nx - P.x, ny - P.y), R = AIM.range || 8;
    if (d > R) { nx = P.x + (nx - P.x) * R / d; ny = P.y + (ny - P.y) * R / d; } AIM.pt = { x: nx, y: ny }; }
}
function plAimConfirm() {
  const pt = AIM.pt; if (Math.hypot(pt.x - P.x, pt.y - P.y) > AIM.range) return log('Out of range.', '#ffb070');
  PL.last = { id: 'aim:confirm', how: 'a', t: Math.round(performance.now()) };
  if (typeof ONW !== 'undefined' && ONW && typeof owTap === 'function') { const s = { x: (SX(pt.x, pt.y) - CAM.x) / CAM.f, y: (SY(pt.x, pt.y) - CAM.y) / CAM.f }; if (owTap(s.x, s.y)) return; }   // online: the page's own tap path asks the server
  return AIM.fn(pt);
}
/* ---------- RB + right stick: the hostile in that direction on the screen ---------- */
function plAimSelect(rx, ry, kind) {
  kind = kind || 'hostile'; const what = kind === 'person' ? 'person' : 'hostile';
  if (typeof tgtCandidates !== 'function') return; const L = tgtCandidates(kind); if (!L.length) return log(kind === 'person' ? 'No one in sight.' : 'No hostile in sight.', '#b6a68a');
  const me = { x: SX(P.x, P.y), y: SY(P.x, P.y) }, a0 = Math.atan2(ry, rx); let best = null, bs = Infinity;
  for (const e of L) { const dx = SX(e.x, e.y) - me.x, dy = SY(e.x, e.y) - me.y; let da = Math.abs(Math.atan2(dy, dx) - a0); if (da > Math.PI) da = 2 * Math.PI - da; if (da > Math.PI / 3) continue; const s = da * 3 + Math.hypot(dx, dy) / 400; if (s < bs) { bs = s; best = e; } }
  if (!best) return log('No ' + what + ' that way.', '#b6a68a');
  PL.last = { id: 'tgt:direction', how: kind === 'person' ? 'lb+stick' : 'rb+stick', t: Math.round(performance.now()) }; tgtSelect(best);
}
/* ---------- controller Quick Bind (§14): highlight an action in a window, X, then the position ---------- */
function plBindable(el) {
  if (typeof qbOf !== 'function') return null; const h = qbOf(el); if (h && h.id) return { id: h.id, name: h.name || plName(h.id) };
  const pk = el.closest && el.closest('[data-a=padl][data-op=set][data-id]'); if (pk) return { id: pk.dataset.id, name: plName(pk.dataset.id) };
  return null;
}
function plCapStart(hit) { PL.cap = { id: hit.id, name: hit.name }; PL.conf = null; PL.msg = ''; plCapShow(); }
function plCapEnd(msg) { PL.cap = null; PL.conf = null; PL.msg = msg || ''; plCapShow(); if (msg && P) log(msg, '#9fd0ff'); }
function plCapPress(b) {
  const layer = plLayer();
  if (layer === 'base' && b === 'b') return plCapEnd('Binding cancelled.');
  if (layer === 'base' && !PL_DIRS.includes(b)) { PL.msg = 'A, X and Y without a trigger are the global buttons: change them in Options > Controls > Controller layout. Hold LT or RT, or use the D-pad.'; return plCapShow(); }
  const pos = { s: plLoad().active, l: layer, b }, cur = plGet(pos);
  if (cur === PL.cap.id) return plCapEnd(PL.cap.name + ' is already on ' + plPosName(pos) + '.');
  if (cur) { PL.conf = { pos, id: PL.cap.id, name: PL.cap.name, old: cur }; PL.msg = ''; return plCapShow(); }
  plAssign(pos, PL.cap.id, PL.cap.name);
}
function plConfPress(b) {
  if (b === 'a') { const c = PL.conf; return plAssign(c.pos, c.id, c.name); }
  if (b === 'b') { PL.conf = null; PL.msg = 'Kept as it was. Choose another position, or B to stop.'; return plCapShow(); }
}
function plAssign(pos, id, name) {
  plPut(pos, id); plFlash(pos, true); const set = plSet(pos.s);
  plCapEnd(name + ' is on ' + plPosName(pos) + ' in set ' + (pos.s + 1) + ' (' + set.name + ').' + (PL.saveOk ? '' : ' This browser would not save it: it works until you reload.'));
  if (plPadPanel()) renderPanel();
}
function plCapShow() {
  let el = document.getElementById('padcap'); const on = !!(PL.cap || PL.conf);
  if (!on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'padcap'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-live', 'assertive'); document.body.appendChild(el); }
  const g = (c, t) => `<span class="pg" style="background:${PL_COL[c]}">${t}</span>`;
  el.innerHTML = PL.conf ? `<b>${esc(plPosName(PL.conf.pos))}</b> holds <b>${esc(plName(PL.conf.old))}</b>. Put <b>${esc(PL.conf.name)}</b> there instead?<div class="pcb">${g('a', 'A')} Replace &nbsp; ${g('b', 'B')} Cancel</div>`
    : `Bind <b>${esc(PL.cap.name)}</b> to set ${plLoad().active + 1} (${esc(plSet().name)}): hold <b>LT</b> and / or <b>RT</b> and press a D-pad direction or ${g('a', 'A')} ${g('b', 'B')} ${g('x', 'X')} ${g('y', 'Y')}, or press the D-pad alone.<div class="pcb">${g('b', 'B')} alone or Start: stop</div>${PL.msg ? '<div class="pcm">' + esc(PL.msg) + '</div>' : ''}`;
  el.hidden = false;
}
/* Quick Bind (src/quickbind.js) and the controller bind: equipment on the paper doll and wearable backpack items bind the exact
   item (stage C7, src/equipslots.js: eq:<ref>), never another of the same kind */
if (typeof qbHook === 'function') qbHook(el => {
  if (!P || typeof eqRefOf !== 'function' || !el.closest) return null;
  const es = el.closest('[data-a=eqsel][data-s]'); if (es) { const it = P.equip && P.equip[es.dataset.s]; if (!it) return { id: null, el: es, name: 'Empty slot', note: 'Nothing is worn here.' };
    const ref = eqRefOf(it); return ref ? qbHit('eq:' + ref, es, 'Equip ' + eqName(it)) : null; }
  const bi = el.closest('[data-a=baginspect][data-u]'); if (bi && P.pack) { const it = findU(P.pack, bi.dataset.u); if (it && eqWearable(it.id)) { const ref = eqRefOf(it); if (ref) return qbHit('eq:' + ref, bi, 'Equip ' + eqName(it)); } }
  return null;
});
/* ---------- the HUD: the two diamonds, the trigger badges and the set (shown while the controller is in use) ---------- */
function plCss() {
  if (document.getElementById('padcss')) return; const st = document.createElement('style'); st.id = 'padcss';
  st.textContent = `#padhud{position:fixed;inset:auto 0 calc(env(safe-area-inset-bottom) + 10px) 0;height:0;z-index:9;pointer-events:none;font:600 10px var(--px,system-ui)}
#padhud[hidden]{display:none}
.pdia{position:absolute;bottom:0;width:150px;height:150px}.pdia.l{left:calc(env(safe-area-inset-left) + 14px)}.pdia.r{right:calc(env(safe-area-inset-right) + 14px)}
.pdia::before{content:'';position:absolute;inset:22px;transform:rotate(45deg);border-radius:12px;background:radial-gradient(circle at 50% 40%,rgba(74,51,32,.96),rgba(22,13,6,.97));box-shadow:0 0 0 1px #120b05,0 0 0 3px #6b5230,0 0 0 4px #120b05,0 6px 14px rgba(0,0,0,.6),inset 0 0 12px rgba(0,0,0,.7)}
.pc{position:absolute;width:48px;height:48px;border-radius:9px;background:linear-gradient(#3a2714,#1c1108);box-shadow:0 0 0 1px #120b05,0 0 0 2px #8c6b33,inset 0 1px 0 rgba(240,216,160,.25),0 2px 5px rgba(0,0,0,.7);overflow:hidden}
.pc.up,.pc.y{left:51px;top:0}.pc.right,.pc.b{left:102px;top:51px}.pc.down,.pc.a{left:51px;top:102px}.pc.left,.pc.x{left:0;top:51px}
.pc .pi{position:absolute;inset:3px;border-radius:6px;background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center}
.pc .pi .abg,.pc .pi .pgl{font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0;text-shadow:0 1px 2px #000;background:radial-gradient(#4a3320,#1e1209);border:1px solid #8c6b33;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center}
.pc .pk{position:absolute;left:2px;top:1px;min-width:13px;height:13px;padding:0 2px;border-radius:7px;font:700 9px/13px var(--px,system-ui);text-align:center;color:#120b05;background:#d8c08a;box-shadow:0 0 2px #000}
.pc .pn{position:absolute;left:0;right:0;bottom:0;padding:1px 2px;font:600 8px/1.1 var(--wsans,system-ui);color:#f2e6c8;background:linear-gradient(transparent,rgba(10,6,2,.9) 40%);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc .pcd{position:absolute;inset:0;background:rgba(0,0,0,.62);transform-origin:50% 100%}
.pc.empty .pi,.pc.empty .pn{opacity:.5}.pc.empty .pi{background:repeating-linear-gradient(45deg,rgba(255,255,255,.03) 0 4px,transparent 4px 8px)}
.pc.no .pi{filter:grayscale(1) brightness(.55)}.pc.held{box-shadow:0 0 0 1px #120b05,0 0 0 2px #ffd060,0 0 12px rgba(255,208,96,.8)}
.pc.fl{box-shadow:0 0 0 1px #120b05,0 0 0 2px #fff2b0,0 0 14px rgba(255,236,160,.95)}.pc.fe{box-shadow:0 0 0 1px #120b05,0 0 0 2px #a04030}
.ptr{position:absolute;bottom:156px;padding:2px 9px;border-radius:9px 9px 3px 3px;font:700 11px var(--px,system-ui);color:#a8977a;background:linear-gradient(#2c1d10,#160d06);box-shadow:0 0 0 1px #120b05,0 0 0 2px #5a4426}
.ptr.on{color:#120b05;background:linear-gradient(#ffe08a,#c89a3a);box-shadow:0 0 0 1px #120b05,0 0 0 2px #ffd060,0 0 10px rgba(255,208,96,.7)}
.ptr.lt{left:calc(env(safe-area-inset-left) + 20px)}.ptr.rt{right:calc(env(safe-area-inset-right) + 20px)}
.pset{position:absolute;bottom:156px;left:calc(env(safe-area-inset-left) + 62px);max-width:150px;padding:2px 8px;border-radius:4px;color:#f0d8a0;font:700 11px var(--wserif,Georgia,serif);background:rgba(18,11,5,.82);box-shadow:0 0 0 1px #6b5230;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.play{position:absolute;bottom:156px;right:calc(env(safe-area-inset-right) + 62px);padding:2px 8px;border-radius:4px;color:#f2dfa8;font:600 11px var(--px,system-ui);background:rgba(18,11,5,.82);box-shadow:0 0 0 1px #6b5230;white-space:nowrap}
#padcap{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:70;max-width:min(92vw,520px);padding:12px 16px;border-radius:8px;color:#efe3c3;font:14px/1.45 var(--wsans,system-ui);background:linear-gradient(rgba(42,29,18,.97),rgba(18,11,5,.98));box-shadow:0 0 0 1px #120b05,0 0 0 3px #8c6b33,0 0 0 4px #120b05,0 10px 26px rgba(0,0,0,.75)}
#padcap[hidden]{display:none}#padcap b{color:#ffe08a}#padcap .pcb{margin-top:8px;color:#d8c08a}#padcap .pcm{margin-top:6px;color:#ff9a6a}
.pg{display:inline-block;min-width:18px;height:18px;border-radius:50%;font:700 11px/18px var(--px,system-ui);text-align:center;color:#fff;text-shadow:0 1px 1px #000;box-shadow:0 0 0 1px #120b05}
.plgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0 8px}.plgrid .btn{display:flex;flex-direction:column;align-items:flex-start;gap:1px;min-height:40px;text-align:left;font-size:11px;line-height:1.15}
.plgrid .btn i{font-style:normal;font:700 10px var(--px,system-ui);color:#d8c08a}.plgrid .btn.emp{opacity:.65}
.plpick{display:flex;flex-direction:column;gap:2px;max-height:46vh;overflow:auto}.plpick .btn{text-align:left}
body.padon #b-run,body.padon #b-war,body.padon #b-atk,body.padon #b-int,body.padon #b-cancel{display:none!important}
body.padon #b-say{left:calc(env(safe-area-inset-left) + 14px + 150px + 8px);right:auto;bottom:calc(env(safe-area-inset-bottom) + 12px)}   /* the left diamond owns the corner: Say sits just right of it (the bar keeps clear of both; above the diamond there is no room on a landscape phone: the log and the LT badge are there) */
body.padon #gph{bottom:calc(env(safe-area-inset-bottom) + 196px)}
@media (max-height:560px){body.padon #gph{display:none}}
@media (max-width:900px) and (max-height:520px){body.padon #b-say{left:calc(env(safe-area-inset-left) + 14px + 117px + 8px)}.pdia{transform:scale(.78);transform-origin:bottom left}.pdia.r{transform-origin:bottom right}.ptr,.pset,.play{bottom:122px}}`;
  document.head.appendChild(st);
}
function plHudBuild() {
  let el = document.getElementById('padhud'); if (el) return el; plCss();
  el = document.createElement('div'); el.id = 'padhud'; el.setAttribute('aria-hidden', 'true');
  const cells = list => list.map(b => `<div class="pc ${b}" data-b="${b}"><span class="pi"></span><span class="pk"></span><span class="pn"></span><span class="pcd" hidden></span></div>`).join('');
  el.innerHTML = `<div class="ptr lt">LT</div><div class="pset"></div><div class="pdia l">${cells(PL_DIRS)}</div><div class="play"></div><div class="ptr rt">RT</div><div class="pdia r">${cells(PL_FACE)}</div>`;
  document.body.appendChild(el); return el;
}
/* what each of the eight shown positions means right now: [button, id or null, label override, hint] */
function plShown() {
  const c = plLoad(), s = c.active, layer = plLayer(), out = {};
  if (PL.lb.down && PL.rb.down) { for (const b of PL_ALL) out[b] = PL_CHORD[b] ? { id: PL_CHORD[b][0], label: PL_CHORD[b][1] } : null; return { out, title: 'LB + RB: sets and windows' }; }
  if (PL.rb.down) { for (const b of PL_DIRS) out[b] = { id: PL_RB[b] }; }
  else if (PL.lb.down) { for (const b of PL_DIRS) out[b] = { id: PL_LB[b] }; }
  const win = layer === 'base' ? plWindow() : null;
  for (const b of PL_ALL) { if (out[b]) continue;
    if (win && b === 'a') { out[b] = { label: 'Press', glyph: 'A' }; continue; }
    if (win && b === 'b') { out[b] = { label: 'Back', glyph: '↩' }; continue; }
    if (win && b === 'x') { out[b] = { label: typeof PANEL !== 'undefined' && PANEL === 'loot' ? 'Take all' : 'Bind', glyph: '⌘' }; continue; }
    if (win && PL_DIRS.includes(b) && GP.focus) { out[b] = { label: 'Choose', glyph: PL_GLYPH[b] }; continue; }
    const pos = layer === 'base' ? (PL_DIRS.includes(b) ? { s, l: 'base', b } : { s: -1, l: 'face', b }) : { s, l: layer, b };
    out[b] = { id: plGet(pos), hint: PL_HINT[s + '.' + pos.l + '.' + b] || '', pos }; }
  return { out, title: PL.rb.down ? 'RB: hostile targets' : PL.lb.down ? 'LB: friends and party' : PL_LNAME[layer] };
}
function plHudShow() {
  return !!(GP.on && plLayered() && typeof P !== 'undefined' && P && !P.ghost && !(typeof SCREEN !== 'undefined' && SCREEN) && SETTINGS.padHud !== false && GP.mode === 'pad');   // a key or a click hands the screen back to the mouse layout
}
function plHud() {
  const show = plHudShow(); let el = document.getElementById('padhud');
  if (document.body.classList.contains('padon') !== show) document.body.classList.toggle('padon', show);
  if (!show) { if (el && !el.hidden) el.hidden = true; return; }
  el = plHudBuild(); if (el.hidden) { el.hidden = false; PL.hudSig = ''; }
  const sh = plShown(), c = plLoad(), fl = PL.flash && performance.now() - PL.flash.t < 220 ? PL.flash : null;
  const rows = PL_ALL.map(b => { const o = sh.out[b]; if (!o) return [b, null]; const e = o.id ? plEntry(o.id) : null; return [b, o, e]; });
  const sig = JSON.stringify([PL.lt, PL.rt, c.active, c.sets[c.active].name, sh.title, fl && fl.k + fl.ok, rows.map(([b, o, e]) => [b, o && [o.id, o.label], e && [e.name, e.why, e.inf && [e.inf.qty, Math.ceil(e.inf.cd || 0), e.inf.flags.join()]]])]);
  if (sig === PL.hudSig) return; PL.hudSig = sig;
  el.querySelector('.ptr.lt').classList.toggle('on', PL.lt); el.querySelector('.ptr.rt').classList.toggle('on', PL.rt);
  el.querySelector('.pset').textContent = (c.active + 1) + ' · ' + c.sets[c.active].name; el.querySelector('.play').textContent = sh.title;
  const layer = plLayer();
  for (const [b, o, e] of rows) {
    const cell = el.querySelector('.pc.' + b), pi = cell.querySelector('.pi'), pk = cell.querySelector('.pk'), pn = cell.querySelector('.pn'), cd = cell.querySelector('.pcd');
    pk.textContent = PL_GLYPH[b]; pk.style.background = PL_COL[b] ? PL_COL[b] : ''; pk.style.color = PL_COL[b] ? '#fff' : '';
    const inf = e && e.inf, name = o && (o.label || (e ? e.name : o.hint || 'Empty'));
    cell.classList.toggle('empty', !o || (!o.id && !o.label)); cell.classList.toggle('no', !!(e && (e.gone || e.why || (inf && inf.flags.includes('missing')))));
    cell.classList.toggle('held', !!(inf && (inf.flags.includes('held') || inf.flags.includes('prep'))));
    const k = o && o.pos ? o.pos.l + '.' + o.pos.b : null; cell.classList.toggle('fl', !!(fl && fl.ok && fl.k === k)); cell.classList.toggle('fe', !!(fl && !fl.ok && fl.k === k));
    pn.textContent = plShort(name || (o && o.hint) || ''); cell.title = name || '';
    if (inf && inf.url) { pi.innerHTML = ''; pi.style.backgroundImage = `url(${inf.url})`; }
    else if (e && e.s && (e.s.k === 'item' || e.s.k === 'eq') && SF.ITEMS[e.s.id] && typeof bagIcon === 'function') { pi.style.backgroundImage = ''; pi.innerHTML = bagIcon(inf && inf.item || { id: e.s.id }, 36); }
    else if (inf && inf.iconItem && typeof bagIcon === 'function') { pi.style.backgroundImage = ''; pi.innerHTML = bagIcon({ id: inf.iconItem }, 36); }
    else if (e && e.s && typeof actIconId === 'function' && actIconId(e.s)) { pi.style.backgroundImage = ''; pi.innerHTML = actIconHtml(e.s.id, 36); }
    else { pi.style.backgroundImage = ''; const g = o && o.glyph ? o.glyph : inf && inf.icon ? inf.icon : e ? (typeof actIconGlyph === 'function' ? actIconGlyph(e.name) : '?') : (o && o.hint ? '+' : ''); pi.innerHTML = g ? `<span class="pgl">${esc(g)}</span>` : ''; }
    cd.hidden = !(inf && inf.cd); if (inf && inf.cd) cd.style.transform = 'scaleY(' + Math.min(1, inf.cd / (inf.cdMax || inf.cd)) + ')';
  }
  void layer;
}
/* the targeting indicator (src/targeting.js) shows the pad's buttons for Current / Last / Self while the pad is in use */
function plGlyphOf(id) {
  if (!GP.on || GP.mode !== 'pad' || !plLayered()) return null; const c = plLoad();
  for (const b of PL_FACE) if (c.face[b] === id) return PL_GLYPH[b];
  for (const L of PL_LAYERS) for (const b of (L === 'base' ? PL_DIRS : PL_ALL)) if (c.sets[c.active][L][b] === id) return plPosName({ s: c.active, l: L, b });
  return null;
}
/* ---------- Options > Controls > Controller layout (the panel; a controller works it: right stick or D-pad, A, B) ---------- */
function plPanel() {
  const c = plLoad(), s = Math.max(0, Math.min(2, PL.edit)), set = c.sets[s], P_ = (op, label, data, cls) => btn('padl', label, Object.assign({ op }, data || {}), cls);
  let h = `<p class="note">The controller's two diamonds: the D-pad and the face buttons. Hold LT, RT or both to change what they do: each set has 28 positions, three sets make 84. LB + RB with the D-pad left or right changes the set in play. Kept on this device (not on the server, not in the cloud); profiles (Options > Controls) carry them to another device.</p>`;
  h += `<div class="seg" role="group">${P_('layout', 'Layered (new)', { v: 'layered' }, c.layout !== 'legacy' ? 'ac' : '')}${P_('layout', 'Legacy (classic)', { v: 'legacy' }, c.layout === 'legacy' ? 'ac' : '')}</div>`;
  if (c.layout === 'legacy') h += `<p class="note">Legacy: LT runs, RT next target, LB / RB backpack and character, D-pad hotbar 1 2 3 and bandage, A interact, X attack, Y War / Peace.</p>`;
  if (PL.pick) return ['Controller layout', h + plPickHtml()];
  if (PL.msg) h += `<p class="note warn" role="status">${esc(PL.msg)}</p>`;
  h += `<div class="seg" role="group">${[0, 1, 2].map(i => P_('edit', (i + 1) + '. ' + esc(c.sets[i].name) + (c.active === i ? ' ●' : ''), { v: i }, s === i ? 'ac' : '')).join('')}</div>`;
  h += `<div class="grid2">${c.active === s ? '<span class="note">This set is in play.</span>' : P_('active', 'Play with this set', { v: s })}${P_('rename', 'Rename (keyboard)', { v: s })}</div>`;
  const cell = pos => { const id = plGet(pos), hint = PL_HINT[pos.s + '.' + pos.l + '.' + pos.b]; return P_('pick', `<i>${esc(PL_GLYPH[pos.b])}</i>${esc(id ? plName(id) : hint ? hint + ' (empty)' : 'Empty')}`, { s: pos.s, l: pos.l, b: pos.b }, id ? '' : 'emp'); };
  for (const L of PL_LAYERS) { h += `<div class="sec">${L === 'base' ? 'D-pad, no trigger' : PL_LNAME[L]}</div><div class="plgrid">`; for (const b of (L === 'base' ? PL_DIRS : PL_ALL)) h += cell({ s, l: L, b }); h += '</div>'; }
  h += `<div class="sec">Global buttons (every set)</div><div class="plgrid">${PL_FACE.map(b => cell({ s: -1, l: 'face', b })).join('')}</div>`;
  h += `<div class="plgrid">${['lb', 'rb'].map(b => P_('pick', `<i>${b.toUpperCase()} tap</i>${esc(c.taps[b] ? plName(c.taps[b]) : 'Empty')}`, { s: -1, l: 'tap', b }, c.taps[b] ? '' : 'emp')).join('')}</div>`;
  h += `<p class="note">Fixed: LB + RB with ◀ ▶ changes the set, B backpack, ▲ journal, ▼ say, Y character, A skills, X spellbook. RB with the D-pad or the right stick picks hostiles, LB with the D-pad friends, party and pets. L3 runs, R3 sets your last target, Start options, View the map. In a window: A presses, B goes back, X binds the highlighted action (then hold the triggers and press the position).</p>`;
  const tr = Math.round(plTrigOn() * 100);
  h += `<div class="sec">Triggers</div><div class="optrow"><span class="nm">Trigger press point<br><span class="note">How far LT / RT go down before the layer changes; it lets go 20 points lower.</span></span><span><input type="range" min="20" max="90" step="5" value="${tr}" data-plt="1" aria-label="Trigger press point"> <output>${tr}%</output></span></div>`;
  h += `<div class="sec">Undo and reset</div><div class="grid2">${P_('undo', 'Undo')}${P_('resetset', 'Reset this set')}${P_('resetall', 'Reset the whole controller')}${P_('hud', SETTINGS.padHud === false ? 'Diamonds: hidden' : 'Diamonds: shown')}${btn('open', 'Back to Controls', { p: 'keys' })}</div>`;
  return ['Controller layout', h];
}
function plPickHtml() {
  const k = PL.pick, cats = ['Targeting', 'Combat', 'Magery', 'Consumables', 'Skills', 'Equipment', 'Crafting', 'Gathering', 'Pets', 'Mounts', 'Interaction', 'Interface', 'Action bar'];
  const P_ = (op, label, data, cls) => btn('padl', label, Object.assign({ op }, data || {}), cls);
  let h = `<div class="sec">${esc(plPosName(k.pos))}: now ${esc(plName(plGet(k.pos)) || 'empty')}</div>`;
  h += `<div class="seg kbchips" role="group">${cats.map(c => P_('cat', c, { v: c }, k.cat === c ? 'ac' : '')).join('')}</div>`;
  h += `<div class="kbtools"><input type="search" data-plq="1" value="${esc(k.q || '')}" placeholder="Search an action" aria-label="Search an action" maxlength="40" autocomplete="off"></div><div class="plpick">`;
  h += P_('set', 'Empty (clear this position)', { id: '' });
  const q = (k.q || '').toLowerCase();
  if (k.cat === 'Action bar' && !q) { for (let i = 1; i <= 12; i++) h += P_('set', esc(plName('slot:' + i)) + ' <span class="note">(follows the desktop bar)</span>', { id: 'slot:' + i }); }
  else if (k.cat === 'Equipment' && !q && typeof eqDefs === 'function') { for (const d of eqDefs()) h += P_('set', esc(d[1]), { id: d[0] }); }
  else { const list = (typeof actionList === 'function' ? actionList() : []).filter(a => q ? (a.n + ' ' + a.cat).toLowerCase().includes(q) : a.cat === k.cat);
    let known = null; try { known = knownSpells(); } catch (_) { }
    for (const a of list) { if (a.spell && known && !known.has(a.spell) && !q) continue; const why = typeof actionAvail === 'function' ? actionAvail(a.id) : ''; h += P_('set', esc(a.n) + (why && a.kind !== 'window' ? ' <span class="note">· ' + esc(why) + '</span>' : ''), { id: a.id }); }
    if (!list.length) h += '<p class="note">Nothing here.</p>'; }
  h += `</div><div class="grid2">${P_('pickoff', 'Cancel')}</div>`;
  return h;
}
PANELS.padlayout = () => plPanel();
Object.assign(ACT, { padl: d => {
  const c = plLoad(); PL.msg = '';
  switch (d.op) {
    case 'layout': c.layout = d.v === 'legacy' ? 'legacy' : 'layered'; plSave(); plReset(); PL.msg = c.layout === 'legacy' ? 'Legacy controller layout.' : 'Layered controller layout.'; break;
    case 'edit': PL.edit = +d.v || 0; break;
    case 'active': c.active = Math.max(0, Math.min(2, +d.v || 0)); plSave(); plReset(); break;
    case 'rename': { const i = +d.v || 0; const nm = typeof prompt === 'function' ? prompt('Name for set ' + (i + 1), c.sets[i].name) : null; if (nm && nm.trim()) { PL.undo.push(plClone(c)); c.sets[i].name = nm.replace(/[<>&"]/g, '').trim().slice(0, 24) || c.sets[i].name; plSave(); } break; }
    case 'pick': PL.pick = { pos: { s: +d.s, l: d.l, b: d.b }, cat: 'Targeting', q: '' }; break;
    case 'cat': if (PL.pick) { PL.pick.cat = d.v; PL.pick.q = ''; } break;
    case 'set': if (PL.pick) { const id = d.id || null; if (plOkId(id)) { plPut(PL.pick.pos, id); PL.msg = plPosName(PL.pick.pos) + ': ' + (id ? plName(id) : 'empty') + '.' + (PL.saveOk ? '' : ' This browser would not save it.'); } PL.pick = null; } break;
    case 'pickoff': PL.pick = null; break;
    case 'undo': PL.msg = plUndo() ? 'Undone.' : 'Nothing to undo.'; break;
    case 'resetset': { PL.undo.push(plClone(c)); const s = PL.edit, nm = c.sets[s].name; c.sets[s] = plClone(PL_DEFAULT_SETS[s]); c.sets[s].name = nm; plSave(); PL.msg = 'Set ' + (s + 1) + ' is back to its defaults.'; break; }
    case 'resetall': { PL.undo.push(plClone(c)); PL.cfg = plDefaults(); plSave(); plReset(); PL.msg = 'The whole controller is back to its defaults.'; break; }
    case 'hud': SETTINGS.padHud = SETTINGS.padHud === false; saveSettings(); break;
  }
  PL.hudSig = ''; renderPanel();
} });
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.dataset) return;
  if (t.dataset.plq && PL.pick) { PL.pick.q = t.value.slice(0, 40); const at = t.selectionStart; renderPanel(); const n = document.querySelector('[data-plq]'); if (n) { n.focus(); try { n.setSelectionRange(at, at); } catch (_) { } } }
  else if (t.dataset.plt) { SETTINGS.padTrigOn = Math.max(.2, Math.min(.9, (+t.value || 50) / 100)); saveSettings(); const o = t.nextElementSibling; if (o) o.textContent = Math.round(SETTINGS.padTrigOn * 100) + '%'; }
});
{ const base = closePanel; closePanel = function () { PL.pick = null; PL.msg = ''; return base.apply(this, arguments); }; }
/* the Controls panel's Gamepad part points here */
{ const base = kbListHtml; kbListHtml = function (defs) {   // eslint-disable-line no-func-assign
  let h = base.apply(this, arguments); const cat = KB.cat, q = (KB.q || '').trim();
  if (!q && (cat === 'All' || cat === 'Gamepad')) h += `<div class="optrow"><span class="nm">Controller layout<br><span class="note">${plLayered() ? 'Layered: 3 sets × 28 positions (LT, RT, LT + RT).' : 'Legacy layout.'} Change any position, the triggers, the sets.</span></span>${btn('open', 'Controller layout', { p: 'padlayout' })}</div>`;
  return h;
}; }
/* the whole pad goes back to rest when the page is left, hidden or put to sleep, or a controller goes away */
addEventListener('blur', () => { if (GP.on) plReset(); });
document.addEventListener('visibilitychange', () => { if (GP.on) plReset(); });
addEventListener('gamepaddisconnected', () => { plReset(); if (PL.cap || PL.conf) plCapEnd(''); });
{ const loop = () => { try { plHud(); } catch (e) { console.error(e); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
if (window.__SF) Object.assign(window.__SF, { PL, plLoad, plSave, plSanitize, plDefaults, plGet, plPut, plUndo, plStep, plReset, plLayer, plEntry, plName, plPosName, plShown, plHud, plGlyphOf, plCapStart, plBindable,
  plSetLayout: v => { plLoad().layout = v === 'legacy' ? 'legacy' : 'layered'; plSave(); plReset(); }, plFresh: () => { PL.cfg = null; PL.undo = []; return plLoad(); }, PL_DEFAULT_SETS });
