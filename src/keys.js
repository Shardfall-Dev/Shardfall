/* ---------- key bindings and the input resolver (v0.64; controls overhaul stage 1, docs/design/CONTROLS_PROGRAMME.md) ----------
   Every gameplay key goes through one resolver: a key chord (Shift, Ctrl and Alt are part of it) names one action id, and
   inputRun(id, source) runs that action through one adapter, offline or online: a key, a controller button and a hotbar slot reach
   the same code, and online the adapter only ever asks the server (never the offline rules). One deliberate press is one intent:
   a held key's repeats run nothing. Windows and actions have default keys; any spell, skill ability or action can be given a key
   of your choice in Options > Key bindings. Stored per character on this device only (localStorage shardfall.keys.v1.<character>),
   never in the save: { v: 1, b: { actionId: chord | null } } holds only what you changed (null = unbound). A chord is the key in
   lower case after its modifiers in a fixed order: 'g', 'shift+g', 'ctrl+alt+1', 'num4', 'f3' (stage 1; stage-1 builds read the
   old one-letter values unchanged). Keys never fire while typing in a field, on a full screen or with Cmd held. Movement
   (W A S D, arrows), Shift, Enter (chat), Escape and the fixed keys Space (arm), Tab (war / peace) and 1 2 3 (the visible
   hotbar slots) stay fixed and cannot be assigned. Shift is also the run key: Shift with a key that has no Shift binding of its
   own runs that key's plain binding, so running never blocks the hotbar; a Shift binding, when there is one, wins alone. */
const KB = { listen: null, conflict: null, cache: null, key: null, msg: '' };
const INPUT = { trace: [], last: null, down: new Set() };   // down: the keys held now that ran an action (by kbBase), so one press is one intent   // trace: the last 60 intents { id, src, online, t } (tests and the dev console read it)
const kbListening = () => { if (KB.listen && PANEL !== 'keys') { KB.listen = null; KB.conflict = null; } return !!KB.listen; };
const KB_MOVE = new Set(['w', 'a', 's', 'd']);   // never a base key, with or without modifiers (Shift+W is running north)
const KB_RESERVED = new Set([' ', 'tab']);   // fixed keys (bare); their Ctrl / Alt / Shift chords are free
const KB_BROWSER = new Set(['ctrl+w', 'ctrl+t', 'ctrl+n', 'ctrl+q', 'ctrl+r', 'ctrl+l', 'ctrl+tab', 'ctrl+shift+w', 'ctrl+shift+t', 'ctrl+shift+n', 'ctrl+shift+q', 'ctrl+shift+i', 'ctrl+shift+j', 'ctrl+shift+c', 'ctrl+shift+r', 'alt+f4', 'f5', 'f11', 'f12', 'shift+f5', 'ctrl+f5', 'ctrl+shift+tab']);   // the browser or the system keeps these (Shift+F5 is the GM menu)
const KB_WIN = [['ui:character', 'Character (paper doll)', 'c'], ['ui:bag', 'Backpack', 'b'], ['ui:journal', 'Journal and quests', 'l'], ['ui:spells', 'Spellbook', 'p'], ['ui:skills', 'Skills', 'k'], ['ui:map', 'World map', 'm'], ['ui:menu', 'Options', 'o'], ['ui:log', 'Event log', null]];
const KB_ACT = [['act:cycle', 'Next hostile target', 'q'], ['act:interact', 'Interact (talk, gather, loot)', 'e'], ['act:firstaid', 'Bandage yourself', 'f'], ['act:ride', 'Mount or dismount your horse', 'r']];
const KB_FIXED = [['act:arm', 'Attack (arm your swings)', ' '], ['act:war', 'War / Peace', 'tab']];
const KB_SLOT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];   // the bottom action bar's twelve slots (src/actionbar.js); a slot key is a position binding, rebindable like any other
const KB_UIOPEN = { 'ui:bag': 'bag', 'ui:journal': 'journal', 'ui:spells': 'spells', 'ui:skills': 'skills', 'ui:menu': 'menu', 'ui:log': 'log' };
const KB_CODE = { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`', Space: ' ', Tab: 'tab', NumpadAdd: 'num+', NumpadSubtract: 'num-', NumpadMultiply: 'num*', NumpadDivide: 'num/', NumpadDecimal: 'num.' };
/* the key itself, without what Shift does to it: the digit row and punctuation by their place (Shift+1 is '1', not '!'), letters
   by their letter (so other keyboard layouts keep their letters), the number pad and F keys by name */
function kbBase(e) {
  const c = e.code || '', k = e.key || ''; let m;
  if ((m = /^Digit(\d)$/.exec(c))) return m[1];
  if ((m = /^Numpad(\d)$/.exec(c))) return 'num' + m[1];
  if (KB_CODE[c] !== undefined) return KB_CODE[c];
  if ((m = /^F(\d{1,2})$/.exec(k)) && +m[1] >= 1 && +m[1] <= 12) return 'f' + m[1];
  if (k === 'Tab') return 'tab';
  if (k.length === 1) return k.toLowerCase();
  return '';
}
const KB_MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS']);
function kbChord(e) {   // '' for a key that is no chord (a modifier alone, Cmd, a named key such as Escape)
  if (e.metaKey || KB_MODS.has(e.key)) return ''; const b = kbBase(e); if (!b) return '';
  return (e.ctrlKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '') + b;
}
const KB_BASE_RE = /^([a-z0-9,.;'\[\]\-=\/\\`]|num[0-9+\-*\/.]|f([1-9]|1[0-2]))$/;
function kbSplit(v) { const m = /^(ctrl\+)?(alt\+)?(shift\+)?(.+)$/.exec(v); return m ? { ctrl: !!m[1], alt: !!m[2], shift: !!m[3], base: m[4] } : null; }
const kbOk = v => { if (typeof v !== 'string' || v.length > 24) return false; const p = kbSplit(v); if (!p || !KB_BASE_RE.test(p.base) || KB_MOVE.has(p.base) || KB_BROWSER.has(v)) return false; if (!p.ctrl && !p.alt && !p.shift && KB_RESERVED.has(p.base)) return false; return true; };
function kbLabel(v) {   // 'shift+g' -> 'Shift+G', 'num4' -> 'Num 4', ' ' -> 'Space'
  const p = v ? kbSplit(v) : null; if (!p) return '';
  const b = p.base === ' ' ? 'Space' : p.base === 'tab' ? 'Tab' : /^num./.test(p.base) ? 'Num ' + p.base.slice(3) : p.base.toUpperCase();
  return (p.ctrl ? 'Ctrl+' : '') + (p.alt ? 'Alt+' : '') + (p.shift ? 'Shift+' : '') + b;
}
function kbStoreKey() { return P ? 'shardfall.keys.v1.' + String(P.charId || P.name || 'player').slice(0, 80) : null; }
function kbLoad() {
  const k = kbStoreKey(); if (!k) return {}; if (KB.cache && KB.key === k) return KB.cache; KB.key = k; KB.cache = {};
  try { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (o && o.v === 1 && o.b && typeof o.b === 'object') for (const [id, v] of Object.entries(o.b)) if (/^(ui|act|spell|slot|tgt):[\w-]{1,40}$/.test(id) && (v === null || kbOk(v))) KB.cache[id] = v; } catch (_) { }
  return KB.cache;
}
function kbSave() {   // false when the browser refused the write (storage full or blocked): the change works until a reload, and the panel says so
  const k = kbStoreKey(); if (!k || !KB.cache) return true;
  try { localStorage.setItem(k, JSON.stringify({ v: 1, b: KB.cache })); return true; } catch (_) { KB.msg = 'This browser would not save the key (storage full or blocked). It works until you reload.'; return false; }
}
function kbDefs() {   // every bindable action: [id, name, defaultKey, group, fixed]
  const out = [...KB_WIN.map(a => [...a, 'Windows']), ...KB_ACT.map(a => [...a, 'Actions']), ...KB_FIXED.map(a => [...a, 'Fixed keys', true])];
  for (let i = 1; i <= HOTBAR_SLOTS; i++) out.push(['slot:' + i, 'Action bar slot ' + i, KB_SLOT_KEYS[i - 1] || null, 'Action bar']);
  try { for (const sp of MG.SPELLS) if (knownSpells().has(sp.id)) out.push(['spell:' + sp.id, sp.n, null, 'Spells']); } catch (_) { }
  if (typeof tgtDefs === 'function') out.push(...tgtDefs());   // controls C8 + C9 (src/targeting.js)
  try { for (const [id, n] of ABIL_LIST) if (ABIL[id] || ['hide', 'track', 'meditate'].includes(id)) out.push(['act:' + id, n.replace(/ \(.*\)$/, ''), null, 'Abilities']); } catch (_) { }
  return out;
}
function kbKeyOf(id, def) { const b = kbLoad(); return Object.prototype.hasOwnProperty.call(b, id) ? b[id] : def; }
/* chord -> action id. A binding you chose comes before any default, so a default never takes a key you gave to something else.
   A direct binding stays with its action (a spell, an ability), never with a hotbar position. */
function kbMap() {
  const m = {}, b = kbLoad(), defs = kbDefs(), fixed = new Set(KB_FIXED.map(f => f[0]));
  for (const [id, v] of Object.entries(b)) if (v && !fixed.has(id) && !m[v]) m[v] = id;   // also a spell not in the book right now: pressing it says why it cannot be cast
  for (const d of defs) { if (!d[4] && Object.prototype.hasOwnProperty.call(b, d[0])) continue; if (d[2] && !m[d[2]]) m[d[2]] = d[0]; }
  return m;
}
function kbOwner(key, except) { const m = kbMap(); return m[key] && m[key] !== except ? m[key] : null; }
function kbName(id) { const d = kbDefs().find(x => x[0] === id); return d ? d[1] : id; }
function kbAssign(id, key, force) {   // returns '' when done, or a message when it needs a second press
  if (key === null) { kbLoad()[id] = null; kbSave(); return ''; }
  if (!kbOk(key)) return kbLabel(key) ? kbLabel(key) + ' cannot be assigned' + (KB_BROWSER.has(key) ? ' (the browser keeps it).' : '.') : 'That key cannot be assigned.';
  const o = kbOwner(key, id);
  if (o && !force) { KB.conflict = { id, key, other: o }; return kbLabel(key) + ' already opens ' + kbName(o) + '.'; }
  if (o) kbLoad()[o] = null;
  kbLoad()[id] = key; kbSave(); KB.conflict = null; return '';
}
/* ---------- the resolver: which action, if any, a key press is ---------- */
function inputResolve(e) {
  if (typeof P === 'undefined' || !P || kbListening() || e.metaKey) return null;
  const t = e.target; if (t && t.matches && (t.matches('input,select,textarea') || t.isContentEditable)) return null;
  if (typeof CHAT !== 'undefined' && CHAT.open) return null;
  if (typeof MENU !== 'undefined' && MENU.open) return null;   // the main menu keeps its own keys (src/ui-shell.js)
  if (typeof HSU !== 'undefined' && HSU.on && /^(r|R|Enter|\[|\])$/.test(e.key)) return null;   // placing a house: src/housing-ui.js
  const c = kbChord(e); if (!c) return null;
  const m = kbMap(); let id = m[c];
  if (!id && e.shiftKey && !e.ctrlKey && !e.altKey) id = m[c.slice(6)];   // Shift runs: a plain binding still works while running
  if (!id) return null;
  if (id === 'act:arm' && t && t.closest && t.closest('button,a,[role=button]')) return null;   // Space presses a focused button
  if (typeof SCREEN !== 'undefined' && SCREEN && !(SCREEN === 'map' && id === 'ui:map') && id !== 'act:war') return null;   // on the map only the map key (whatever it is) closes it
  return id;
}
function keyDispatch(e) {   // true when the key was a binding and has been used (a held key's repeats are swallowed and run nothing)
  const id = inputResolve(e); if (!id) return false;
  e.preventDefault(); const k = kbBase(e);
  if (e.repeat || INPUT.down.has(k)) return true;   // still held: a repeat, or a second keydown before its keyup (one physical press)
  INPUT.down.add(k); inputRun(id, 'key'); return true;
}
addEventListener('keyup', e => { INPUT.down.delete(kbBase(e)); }, true);
addEventListener('blur', () => INPUT.down.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) INPUT.down.clear(); });
/* ---------- one intent: the same adapter for a key, a controller button, a hotbar slot ---------- */
function inputRun(id, src) {
  if (typeof P === 'undefined' || !P || typeof id !== 'string') return false;
  const online = typeof ONW !== 'undefined' && !!ONW;
  INPUT.trace.push({ id, src: src || 'key', online, t: Math.round(performance.now()) }); if (INPUT.trace.length > 60) INPUT.trace.shift(); INPUT.last = id;
  try { if (online) inputOnline(id); else inputOffline(id); } catch (err) { console.error(err); }
  return true;
}
function inputUi(id, what) {   // windows only draw: the same offline and online
  if (what === 'character') return toggleCharacter();
  if (what === 'map') { if (SCREEN === 'map') return ACT.scrclose(); return ACT.map(); }
  if (SCREEN) return;
  const pk = KB_UIOPEN[id]; if (!pk) return; if (PANEL === pk && !$('#panel').hidden) { closePanel(); snd('ui.close'); } else { closeMenu(true); uiOpen(pk); }
}
const inputVis = n => n - 1 + (P.hbPage || 0) * 3;   // vis:1 .. vis:3: the slot shown in that place on the round hotbar now
function inputOffline(id) {
  const i = id.indexOf(':'), kind = id.slice(0, i), what = id.slice(i + 1);
  if (kind === 'ui') return inputUi(id, what);
  if (id === 'act:war') return toggleWar();
  if (SCREEN) return;
  if (id === 'act:arm') return toggleArm();
  if (kind === 'vis') return useSlot(inputVis(+what));
  if (kind === 'slot') return useSlot(+what - 1);
  if (id === 'act:cycle') return tgtRun('nexthostile');
  if (kind === 'tgt') return tgtRun(what);   // targeting and precast (src/targeting.js)
  if (id === 'act:interact') return interact();
  if (id === 'act:firstaid') return firstAid(P);
  if (id === 'act:ride') return rideToggle();   // UOR-5c (src/mounts.js)
  if (kind === 'spell') return castSlot(what);
  if (kind === 'act') return useEntry({ k: 'act', id: what });
}
/* online: only the server's own commands (src/online.js). Nothing here may reach an offline rule: what the server does not run yet says so */
const inputNo = what => log(what + ' is not available online yet.', '#ffb070');
function inputOnline(id) {
  const i = id.indexOf(':'), kind = id.slice(0, i), what = id.slice(i + 1);
  if (kind === 'ui') return inputUi(id, what);
  if (id === 'act:war') return ONW.combat ? owToggleWar() : inputNo('War mode');
  if (SCREEN) return;
  if (id === 'act:arm') return ONW.combat ? owToggleArm() : inputNo('Attack');
  if (kind === 'vis' || kind === 'slot') { if (!ONW.items) return inputNo('The hotbar'); return owUseSlot(kind === 'vis' ? inputVis(+what) : +what - 1); }
  if (id === 'act:cycle') return tgtRun('nexthostile');   // the selection is this page's own; acting on it asks the server
  if (kind === 'tgt') return tgtRun(what);   // src/targeting.js: releases go through owRelease, attacks through owToggleArm
  if (id === 'act:interact') return owInteractNear();
  if (id === 'act:firstaid') return ONW.items ? owUse('bandage') : inputNo('Bandaging');
  if (id === 'act:ride') return ONW.pets ? rideToggle() : inputNo('Riding');
  if (kind === 'spell') return castSlot(what);   // magic.js castSlot -> owCast when online
  if (kind === 'act') return owRunEntry({ k: 'act', id: what });
}
/* choosing a key: the next key press goes to the row being edited */
addEventListener('keydown', e => {
  if (!P || !kbListening()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (KB_MODS.has(e.key) || e.repeat) return;   // a modifier alone waits for the key; a held key never confirms a take-over
  const id = KB.listen;
  if (e.key === 'Escape') { KB.listen = null; KB.conflict = null; KB.msg = ''; }
  else if (e.key === 'Backspace' || e.key === 'Delete') { KB.listen = null; kbAssign(id, null); KB.msg = ''; }
  else {
    const k = kbChord(e);
    const force = KB.conflict && KB.conflict.id === id && KB.conflict.key === k;
    const msg = k ? kbAssign(id, k, force) : 'That key cannot be assigned.';
    KB.msg = msg ? msg + (KB.conflict ? ' Press it again to take it over.' : '') : (KB.msg || ''); if (!msg) KB.listen = null;
  }
  if (PANEL === 'keys') renderPanel();
}, true);
function keysPanel() {
  const defs = kbDefs(); let h = `<p class="note">Choose a key for a window, a spell, a skill ability or a hotbar slot. Click a key box, then press the key you want; Shift, Ctrl and Alt combinations work (Shift+G). Backspace clears it, Escape cancels. Keys are saved for this character on this device and never work while you type. Fixed: W A S D and arrows move, Shift runs, Space arms, Tab switches War/Peace, 1 2 3 4 5 6 7 8 9 0 - = use the twelve action bar slots (change them under Action bar). Next target: ${kbKeyOf('act:cycle', 'q') ? esc(kbLabel(kbKeyOf('act:cycle', 'q'))) : 'no key'} (change it below).</p>`;
  if (KB.msg) h += `<p class="note warn" role="alert">${esc(KB.msg)}</p>`;
  let g = '';
  for (const [id, n, def, grp, fixed] of defs) {
    if (grp !== g) { g = grp; h += `<div class="sec">${grp}</div>`; }
    const k = kbKeyOf(id, def), on = KB.listen === id;
    if (fixed) { h += `<div class="optrow"><span class="nm">${esc(n)}</span><span class="note">${esc(kbLabel(def))}</span></div>`; continue; }
    h += `<div class="optrow"><span class="nm">${esc(n)}</span><span><button class="btn sm kbkey ${on ? 'ac' : ''}" data-a="kbset" data-id="${id}" aria-label="Key for ${esc(n)}: ${k ? esc(kbLabel(k)) : 'none'}">${on ? 'Press a key…' : k ? esc(kbLabel(k)) : 'None'}</button>${k && !on ? `<button class="btn sm" data-a="kbclear" data-id="${id}" aria-label="Clear key for ${esc(n)}">×</button>` : ''}</span></div>`;
  }
  if (!defs.some(d => d[3] === 'Spells')) h += '<div class="sec">Spells</div><p class="note">Spells in your spellbook appear here.</p>';
  if (typeof GP_HELP !== 'undefined') h += '<div class="sec">Controller</div><p class="note">' + (GP.on ? 'Controller connected.' : 'Connect a controller (Steam Deck, Xbox, PlayStation) and press any button.') + ' Each button runs the same action as its key, wherever that key is.</p>' + GP_HELP.map(([b, n]) => `<div class="optrow"><span class="nm">${esc(n)}</span><span class="note">${esc(b)}</span></div>`).join('');
  h += `<div class="sec">Reset</div><div class="grid2">${btn('kbreset', 'Back to default keys')}${btn('open', 'Back to Options', { p: 'menu' })}</div>`;
  return ['Key bindings', h];
}
Object.assign(ACT, {
  kbset: d => { KB.listen = KB.listen === d.id ? null : d.id; KB.conflict = null; KB.msg = ''; resetInput(); renderPanel(); },   // a held walk stops while a key is chosen
  kbclear: d => { kbAssign(d.id, null); KB.msg = ''; renderPanel(); },
  kbreset: () => { KB.cache = {}; KB.msg = ''; kbSave(); KB.listen = null; KB.conflict = null; renderPanel(); },
});
/* leaving the panel or switching character drops any half-finished choice */
{ const base = closePanel; closePanel = function () { KB.listen = null; KB.conflict = null; KB.msg = ''; return base.apply(this, arguments); }; }
if (window.__SF) Object.assign(window.__SF, { KB, INPUT, kbMap, kbAssign, kbKeyOf, kbLoad, kbDefs, kbChord, kbLabel, kbOk, inputResolve, inputRun });
