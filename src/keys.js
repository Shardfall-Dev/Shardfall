/* ---------- key bindings and the input resolver (v0.64; controls overhaul stage 1, docs/design/CONTROLS_PROGRAMME.md) ----------
   Every gameplay key goes through one resolver: a key chord (Shift, Ctrl and Alt are part of it) names one action id, and
   inputRun(id, source) runs that action through one adapter, offline or online: a key, a controller button and a hotbar slot reach
   the same code, and online the adapter only ever asks the server (never the offline rules). One deliberate press is one intent:
   a held key's repeats run nothing. Windows and actions have default keys; any spell, skill ability or action can be given a key
   of your choice in Options > Key bindings. Stored per character on this device only (localStorage shardfall.keys.v1.<character>),
   never in the save: { v: 1, b: { actionId: chord | null }, s: { actionId: chord | null } } holds only what you changed (b = first key, s = second key, null = unbound; a build before the second key ignores s). A chord is the key in
   lower case after its modifiers in a fixed order: 'g', 'shift+g', 'ctrl+alt+1', 'num4', 'f3' (stage 1; stage-1 builds read the
   old one-letter values unchanged). Keys never fire while typing in a field, on a full screen or with Cmd held. Movement
   (W A S D, arrows), Shift, Enter (chat), Escape and the fixed keys Space (arm), Tab (war / peace) stay fixed and cannot be
   assigned; the action bar's twelve slots default to 1-0 - = and can be moved. Shift is also the run key: Shift with a key that has no Shift binding of its
   own runs that key's plain binding, so running never blocks the hotbar; a Shift binding, when there is one, wins alone. */
const KB = { listen: null, n: 0, conflict: null, cache: null, s: null, key: null, msg: '', cat: 'All', q: '' };   // n: which key of the action is being chosen (0 first, 1 second)
const INPUT = { trace: [], last: null, down: new Set() };   // trace: the last 60 intents { id, src, online, t } (tests and the dev console read it); down: the keys held now that ran an action (by kbBase), so one press is one intent
const kbListening = () => { if (KB.listen && PANEL !== 'keys') { KB.listen = null; KB.conflict = null; } return !!KB.listen; };
/* walking: four directions on the screen (up, down, left, right), a first and a second key each (W A S D and the arrows by default), and the run key */
const KB_DIRS = [['u', 'up the screen', 'w', 'arrowup'], ['d', 'down the screen', 's', 'arrowdown'], ['l', 'left', 'a', 'arrowleft'], ['r', 'right', 'd', 'arrowright']];
const KB_DEF2 = { 'mv:sprint': null }; for (const [d, , , k2] of KB_DIRS) KB_DEF2['mv:' + d] = k2;   // default second keys
const KB_RESERVED = new Set([' ', 'tab']);   // fixed keys (bare); their Ctrl / Alt / Shift chords are free (1-0 - = are the action bar's slot keys, rebindable)
const KB_BROWSER = new Set(['ctrl+w', 'ctrl+t', 'ctrl+n', 'ctrl+q', 'ctrl+r', 'ctrl+l', 'ctrl+tab', 'ctrl+shift+w', 'ctrl+shift+t', 'ctrl+shift+n', 'ctrl+shift+q', 'ctrl+shift+i', 'ctrl+shift+j', 'ctrl+shift+c', 'ctrl+shift+r', 'alt+f4', 'f5', 'f11', 'f12', 'shift+f5', 'ctrl+f5', 'ctrl+shift+tab']);   // the browser or the system keeps these (Shift+F5 is the GM menu)
const KB_WIN = [['ui:character', 'Character (paper doll)', 'c'], ['ui:bag', 'Backpack', 'b'], ['ui:journal', 'Journal and quests', 'l'], ['ui:spells', 'Spellbook', 'p'], ['ui:skills', 'Skills', 'k'], ['ui:map', 'World map', 'm'], ['ui:menu', 'Options', 'o'], ['ui:log', 'Event log', null]];
const KB_ACT = [['act:cycle', 'Next hostile target', 'q'], ['act:interact', 'Interact (talk, gather, loot)', 'e'], ['act:firstaid', 'Bandage yourself', 'f'], ['act:ride', 'Mount or dismount your horse', 'r']];
const KB_FIXED = [['act:arm', 'Attack, or use the waiting bar action on your target', ' '], ['act:war', 'War / Peace', 'tab']];
const KB_SLOT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];   // the bottom action bar's twelve slots (src/actionbar.js); a slot key is a position binding, rebindable like any other
const KB_UIOPEN = { 'ui:bag': 'bag', 'ui:journal': 'journal', 'ui:spells': 'spells', 'ui:skills': 'skills', 'ui:menu': 'menu', 'ui:log': 'log' };
const KB_CODE = { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`', Space: ' ', Tab: 'tab', NumpadAdd: 'num+', NumpadSubtract: 'num-', NumpadMultiply: 'num*', NumpadDivide: 'num/', NumpadDecimal: 'num.' };
/* the key itself, without what Shift does to it: the digit row and punctuation by their place (Shift+1 is '1', not '!'), letters
   by their letter (so other keyboard layouts keep their letters), the number pad and F keys by name */
function kbBase(e) {
  if (e.type && /^(mouse|aux|pointer)/.test(e.type)) return ({ 1: 'mouse3', 3: 'mouse4', 4: 'mouse5' })[e.button] || '';   // middle, back, forward (the left and right buttons play the game)
  const c = e.code || '', k = e.key || ''; let m;
  if ((m = /^Digit(\d)$/.exec(c))) return m[1];
  if ((m = /^Numpad(\d)$/.exec(c))) return 'num' + m[1];
  if (KB_CODE[c] !== undefined) return KB_CODE[c];
  if ((m = /^F(\d{1,2})$/.exec(k)) && +m[1] >= 1 && +m[1] <= 12) return 'f' + m[1];
  if (k === 'Tab') return 'tab';
  if (/^Arrow(Up|Down|Left|Right)$/.test(k) || /^(Home|End|PageUp|PageDown|Insert)$/.test(k)) return k.toLowerCase();
  if (k.length === 1) return k.toLowerCase();
  return '';
}
const KB_MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS']);
function kbChord(e) {   // '' for a key that is no chord (a modifier alone, Cmd, a named key such as Escape)
  if (e.metaKey || KB_MODS.has(e.key)) return ''; const b = kbBase(e); if (!b) return '';
  return (e.ctrlKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '') + b;
}
const KB_BASE_RE = /^([a-z0-9,.;'\[\]\-=\/\\`]|num[0-9+\-*\/.]|f([1-9]|1[0-2])|arrow(up|down|left|right)|home|end|pageup|pagedown|insert|mouse[345])$/;
function kbSplit(v) { const m = /^(ctrl\+)?(alt\+)?(shift\+)?(.+)$/.exec(v); return m ? { ctrl: !!m[1], alt: !!m[2], shift: !!m[3], base: m[4] } : null; }
const KB_MV = /^mv:[udlr]$/;
const KB_MODKEY = { shift: 'Shift', ctrl: 'Control', alt: 'Alt' };
/* is this chord allowed for this action, by its shape alone (the storage reader uses this; kbAssign adds what depends on the other keys) */
const kbOkShape = (v, id) => {
  if (typeof v !== 'string' || v.length > 24) return false;
  if (id === 'mv:sprint' && KB_MODKEY[v]) return true;   // Shift, Ctrl or Alt alone can be the run key
  const p = kbSplit(v); if (!p || !KB_BASE_RE.test(p.base) || KB_BROWSER.has(v)) return false;
  if (KB_MV.test(id || '') || id === 'mv:sprint') return !p.ctrl && !p.alt && !p.shift && !/^mouse/.test(p.base) && !KB_RESERVED.has(p.base);   // walking and running take a plain key (Shift is the run key)
  if (!p.ctrl && !p.alt && !p.shift && KB_RESERVED.has(p.base)) return false; return true;
};
function kbMoveBases() {   // the plain keys that walk right now
  const out = new Set(); for (const [d, , k1, k2] of KB_DIRS) for (const [n, def] of [[0, k1], [1, k2]]) { const v = kbKeyAt('mv:' + d, def, n); if (v) out.add(v); }
  return out;
}
/* allowed for this action right now: the right shape, and (for anything but walking) not Shift with a key that walks (that is running; Ctrl and Alt chords are free) */
function kbOk(v, id) {
  if (!kbOkShape(v, id)) return false; if (/^mv:/.test(id || '')) return true;
  const p = kbSplit(v); return !(p.shift && !p.ctrl && !p.alt && kbMoveBases().has(p.base));   // Shift with a walking key is running; a plain walking key can be taken, after the Replace question
}
function kbLabel(v) {   // 'shift+g' -> 'Shift+G', 'num4' -> 'Num 4', ' ' -> 'Space'
  const p = v ? kbSplit(v) : null; if (!p) return '';
  if (KB_MODKEY[v]) return KB_MODKEY[v] === 'Control' ? 'Ctrl' : KB_MODKEY[v];   // the run key may be a modifier alone
  const NAMED = { ' ': 'Space', tab: 'Tab', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', pageup: 'Page Up', pagedown: 'Page Down', home: 'Home', end: 'End', insert: 'Insert', mouse3: 'Middle Mouse', mouse4: 'Mouse Back', mouse5: 'Mouse Forward' };
  const b = NAMED[p.base] || (/^num./.test(p.base) ? 'Num ' + p.base.slice(3) : p.base.toUpperCase());
  return (p.ctrl ? 'Ctrl+' : '') + (p.alt ? 'Alt+' : '') + (p.shift ? 'Shift+' : '') + b;
}
function kbStoreKey() { return P ? 'shardfall.keys.v1.' + String(P.charId || P.name || 'player').slice(0, 80) : null; }
function kbLoad() {
  const k = kbStoreKey(); if (!k) return {}; if (KB.cache && KB.key === k) return KB.cache; KB.key = k; KB.cache = {}; KB.s = {};
  try {
    const o = JSON.parse(localStorage.getItem(k) || 'null');
    if (o && o.v === 1) for (const [from, to] of [[o.b, KB.cache], [o.s, KB.s]]) if (from && typeof from === 'object') for (const [id, v] of Object.entries(from)) if (/^(ui|act|spell|slot|vis|mv|tgt|eq|pad):[\w.-]{1,40}$/.test(id) && (v === null || kbOkShape(v, id))) to[id] = v;
  } catch (_) { }
  return KB.cache;
}
const kbLoad2 = () => { kbLoad(); return KB.s || (KB.s = {}); };   // the second keys
function kbSave() {   // false when the browser refused the write (storage full or blocked): the change works until a reload, and the panel says so
  const k = kbStoreKey(); if (!k || !KB.cache) return true;
  try { localStorage.setItem(k, JSON.stringify({ v: 1, b: KB.cache, s: KB.s || {} })); return true; } catch (_) { KB.msg = 'This browser would not save the key (storage full or blocked). It works until you reload.'; return false; }
}
const KB_PETS = new Set(['tame', 'lore', 'vet', 'feed', 'herd', 'callpet', 'freepet']), KB_MAGE = new Set(['meditate', 'evalint']), KB_CONS = new Set(['bandother']), KB_COMBAT = new Set(['poison']);
const KB_CAT_OF = { 'act:cycle': 'Targeting', 'act:interact': 'Interaction', 'act:firstaid': 'Consumables', 'act:ride': 'Mounts', 'act:arm': 'Combat', 'act:war': 'Combat' };
function kbCatOf(id) {   // the Controls category an action belongs to
  if (KB_CAT_OF[id]) return KB_CAT_OF[id]; const i = id.indexOf(':'), k = id.slice(0, i), w = id.slice(i + 1);
  if (k === 'mv') return 'Movement'; if (k === 'ui') return 'Interface'; if (k === 'slot' || k === 'vis') return 'Action bars'; if (k === 'spell') return 'Magery'; if (k === 'tgt') return 'Targeting'; if (k === 'eq') return 'Equipment';
  if (KB_PETS.has(w)) return 'Pets'; if (KB_MAGE.has(w)) return 'Magery'; if (KB_CONS.has(w)) return 'Consumables'; if (KB_COMBAT.has(w)) return 'Combat'; return 'Skills';
}
const KB_CATS = ['Movement', 'Combat', 'Targeting', 'Magery', 'Skills', 'Equipment', 'Consumables', 'Crafting', 'Gathering', 'Pets', 'Mounts', 'Interaction', 'Interface', 'Action bars'];   // the order of the chips; a category with no action yet is not shown
function kbDefs() {   // every bindable action: [id, name, defaultKey, category, fixed, defaultSecondKey]
  const out = [];
  for (const [d, n, k1] of KB_DIRS) out.push(['mv:' + d, 'Walk ' + n, k1, 'Movement', false, KB_DEF2['mv:' + d]]);
  out.push(['mv:sprint', 'Run (hold, or toggle in the options below)', 'shift', 'Movement', false, null]);
  for (const a of [...KB_WIN, ...KB_ACT, ...KB_FIXED]) out.push([a[0], a[1], a[2], kbCatOf(a[0]), KB_FIXED.includes(a), null]);
  for (let i = 1; i <= HOTBAR_ALL; i++) out.push(['slot:' + i, i <= HOTBAR_SLOTS ? 'Action bar slot ' + i : 'Bar ' + Math.ceil(i / HOTBAR_SLOTS) + ' slot ' + ((i - 1) % HOTBAR_SLOTS + 1), KB_SLOT_KEYS[i - 1] || null, 'Action bars', false, null]);   // bars 2-4 start unbound (Quick Bind or Options, Keys)
  try { for (const sp of MG.SPELLS) if (knownSpells().has(sp.id)) out.push(['spell:' + sp.id, sp.n, null, 'Magery', false, null]); } catch (_) { }
  if (typeof tgtDefs === 'function') for (const d of tgtDefs()) out.push([d[0], d[1], d[2], 'Targeting', false, null]);   // controls C8 + C9 (src/targeting.js)
  if (typeof eqDefs === 'function') for (const d of eqDefs()) out.push(d);   // controls C7: each owned item by itself (src/equipslots.js)
  try { for (const [id, n] of ABIL_LIST) if (ABIL[id] || ['hide', 'track', 'meditate'].includes(id)) out.push(['act:' + id, n.replace(/ \(.*\)$/, ''), null, kbCatOf('act:' + id), false, null]); } catch (_) { }
  return out;
}
function kbKeyAt(id, def, n) { const b = n ? kbLoad2() : kbLoad(); return Object.prototype.hasOwnProperty.call(b, id) ? b[id] : (n ? (KB_DEF2[id] || null) : def); }   // the key now on an action: n 0 first, 1 second
function kbKeyOf(id, def) { return kbKeyAt(id, def, 0); }
function kbKeyOf2(id) { return kbKeyAt(id, null, 1); }
/* chord -> action id. A binding you chose comes before any default, so a default never takes a key you gave to something else.
   A direct binding stays with its action (a spell, an ability), never with a hotbar position. Both keys of an action count. */
function kbMap() {
  const m = {}, b = kbLoad(), s = kbLoad2(), defs = kbDefs(), fixed = new Set(KB_FIXED.map(f => f[0]));
  for (const st of [b, s]) for (const [id, v] of Object.entries(st)) if (v && !fixed.has(id) && !m[v]) m[v] = id;   // also a spell not in the book right now: pressing it says why it cannot be cast
  for (const d of defs) {
    if (!(!d[4] && Object.prototype.hasOwnProperty.call(b, d[0])) && d[2] && !m[d[2]]) m[d[2]] = d[0];
    if (d[5] && !Object.prototype.hasOwnProperty.call(s, d[0]) && !m[d[5]]) m[d[5]] = d[0];
  }
  return m;
}
/* who holds a chord: { id, n } or null (n: which of its keys) */
function kbHolder(key) {
  const defs = kbDefs(), b = kbLoad(), s = kbLoad2();
  for (const [n, st] of [[0, b], [1, s]]) for (const [id, v] of Object.entries(st)) if (v === key) return { id, n };
  for (const d of defs) {
    if (d[2] === key && (d[4] || !Object.prototype.hasOwnProperty.call(b, d[0]))) return { id: d[0], n: 0 };
    if (d[5] === key && !Object.prototype.hasOwnProperty.call(s, d[0])) return { id: d[0], n: 1 };
  }
  return null;
}
function kbOwner(key, except) { const h = kbHolder(key); return h && h.id !== except ? h.id : null; }
function kbName(id) { const d = kbDefs().find(x => x[0] === id); return d ? d[1] : id; }
const kbMvLeft = id => [kbKeyAt(id, KB_DIRS.find(d => 'mv:' + d[0] === id)[2], 0), kbKeyAt(id, null, 1)].filter(Boolean).length;   // keys a walking direction has
const kbDirName = id => 'walking ' + KB_DIRS.find(d => 'mv:' + d[0] === id)[1];
function kbSet(id, n, v) { (n ? kbLoad2() : kbLoad())[id] = v; }
/* give an action a key (n 0 first key, 1 second), or null to clear it. Returns '' when done, or a message; a key somebody else holds is only taken when force is true
   (the panel asks with Replace or Cancel first). Walking always keeps at least one key per direction. */
function kbAssign(id, key, force, n) {
  n = n ? 1 : 0; KB.conflict = null;
  if (key === null) {
    if (KB_MV.test(id) && kbKeyAt(id, KB_DIRS.find(d => 'mv:' + d[0] === id)[2], n) && kbMvLeft(id) <= 1) return 'That is the only key for ' + kbDirName(id) + '. Give it another key first.';
    kbSet(id, n, null); kbSave(); return '';
  }
  if (!kbOk(key, id)) return kbLabel(key) ? kbLabel(key) + ' cannot be assigned' + (KB_BROWSER.has(key) ? ' (the browser keeps it).' : kbMoveBases().has((kbSplit(key) || {}).base) && !KB_MV.test(id) ? ' (Shift with a walking key is running; Ctrl or Alt with it are free).' : '.') : 'That key cannot be assigned.';
  const h = kbHolder(key);
  if (h && h.id === id && h.n === n) { kbSave(); return ''; }   // already there
  if (h && h.id === id) return kbLabel(key) + ' is already this action\'s ' + (h.n ? 'second' : 'first') + ' key.';
  if (h && !force) { KB.conflict = { id, key, n, other: h.id, on: h.n }; return kbLabel(key) + ' already ' + (KB_MV.test(h.id) ? 'walks: ' : 'opens ') + kbName(h.id) + '.'; }
  if (h) {
    if (KB_MV.test(h.id) && kbMvLeft(h.id) <= 1) return 'That is the only key for ' + kbDirName(h.id) + '. Give that direction another key first.';
    kbSet(h.id, h.n, null);
  }
  kbSet(id, n, key); kbSave(); return '';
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
  if (!id || id.startsWith('mv:')) return null;   // walking and running are held keys, read by the key handlers themselves (src/game.js keyMove)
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
/* Space (owner, 2026-12-19: "Space is the skill chosen on the bar, not only attack"): while a bar action waits for its target (a held
   spell, or a skill's targeting cursor such as Animal Taming), Space uses it on what you have selected; otherwise it is Attack, as before */
function inputSpace() {
  if (typeof tgtPending !== 'function' || !tgtPending()) return false; const s = P.sel;
  if (!s || s.kind === 'node') return false; tgtRun('current'); return true;
}
const inputVis = n => n - 1 + (P.hbPage || 0) * 3;   // vis:1 .. vis:3: the slot shown in that place on the round hotbar now
function inputOffline(id) {
  const i = id.indexOf(':'), kind = id.slice(0, i), what = id.slice(i + 1);
  if (kind === 'ui') return inputUi(id, what);
  if (id === 'act:war') return toggleWar();
  if (SCREEN) return;
  if (id === 'act:arm') return inputSpace() || (armMash() ? undefined : toggleArm());
  if (kind === 'vis') return useSlot(inputVis(+what));
  if (kind === 'slot') return useSlot(+what - 1);
  if (id === 'act:cycle') return tgtRun('nexthostile');
  if (kind === 'tgt') return tgtRun(what);   // targeting and precast (src/targeting.js)
  if (id === 'act:interact') return interact();
  if (id === 'act:firstaid') return firstAid(P);
  if (id === 'act:ride') return rideToggle();   // UOR-5c (src/mounts.js)
  if (kind === 'spell') return castSlot(what);
  if (kind === 'eq') return eqRun(what);   // controls C7: this very item (src/equipslots.js)
  if (kind === 'act') return useEntry({ k: 'act', id: what });
}
/* online: only the server's own commands (src/online.js). Nothing here may reach an offline rule: what the server does not run yet says so */
const inputNo = what => log(what + ' is not available online yet.', '#ffb070');
function inputOnline(id) {
  const i = id.indexOf(':'), kind = id.slice(0, i), what = id.slice(i + 1);
  if (kind === 'ui') return inputUi(id, what);
  if (id === 'act:war') return ONW.combat ? owToggleWar() : inputNo('War mode');
  if (SCREEN) return;
  if (id === 'act:arm') return inputSpace() || (ONW.combat ? (armMash() ? undefined : owToggleArm()) : inputNo('Attack'));
  if (kind === 'vis' || kind === 'slot') { if (!ONW.items) return inputNo('The hotbar'); return owUseSlot(kind === 'vis' ? inputVis(+what) : +what - 1); }
  if (id === 'act:cycle') return tgtRun('nexthostile');   // the selection is this page's own; acting on it asks the server
  if (kind === 'tgt') return tgtRun(what);   // src/targeting.js: releases go through owRelease, attacks through owToggleArm
  if (id === 'act:interact') return owInteractNear();
  if (id === 'act:firstaid') return ONW.items ? owUse('bandage') : inputNo('Bandaging');
  if (id === 'act:ride') return ONW.pets ? rideToggle() : inputNo('Riding');
  if (kind === 'spell') return castSlot(what);   // magic.js castSlot -> owCast when online
  if (kind === 'eq') return ONW.items ? eqRun(what) : inputNo('Equipping');   // controls C7: the server's equip command for this very item
  if (kind === 'act') return owRunEntry({ k: 'act', id: what });
}
/* walking and running read these from the key handlers (src/game.js, and the online capture in src/online.js) */
function kbMoveDir(e) {   // 'u' 'd' 'l' 'r' for a key press that walks (Shift, Ctrl and Alt chords never do), else null
  if (e.ctrlKey || e.altKey || e.metaKey) return null; const b = kbBase(e); if (!b) return null;
  for (const [d, , k1, k2] of KB_DIRS) if (b === kbKeyAt('mv:' + d, k1, 0) || b === kbKeyAt('mv:' + d, null, 1)) return d;
  return null;
}
function kbSprintHit(e) {   // is this key event one of the run keys
  for (const v of [kbKeyAt('mv:sprint', 'shift', 0), kbKeyAt('mv:sprint', null, 1)]) {
    if (!v) continue; if (KB_MODKEY[v]) { if (e.key === KB_MODKEY[v]) return true; } else if (!e.ctrlKey && !e.altKey && !e.metaKey && kbBase(e) === v) return true;
  }
  return false;
}
/* choosing a key: the next key press (or middle / side mouse button) goes to the key box being edited */
function kbCapture(e, k) {   // k: the chord, or '' when the press is no chord; handles Escape, Delete and the take-over question
  const id = KB.listen, n = KB.n;
  if (e.key === 'Escape') { KB.listen = null; KB.conflict = null; KB.msg = ''; }
  else if (e.key === 'Backspace' || e.key === 'Delete') { KB.listen = null; KB.msg = kbAssign(id, null, false, n); }
  else {
    const msg = k ? kbAssign(id, k, false, n) : 'That key cannot be assigned.';
    if (msg) { KB.msg = msg; if (KB.conflict) KB.listen = null; } else { KB.msg = ''; KB.listen = null; }
  }
  if (PANEL === 'keys') renderPanel();
}
addEventListener('keydown', e => {
  if (!P || !kbListening()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.repeat) return;   // a held key never chooses anything
  if (KB_MODS.has(e.key)) { if (KB.listen === 'mv:sprint' && KB_MODKEY_REV[e.key]) { const msg = kbAssign('mv:sprint', KB_MODKEY_REV[e.key], false, KB.n); KB.msg = msg; if (!msg || !KB.conflict) { if (!msg) KB.listen = null; } else KB.listen = null; if (PANEL === 'keys') renderPanel(); } return; }   // a modifier alone waits for the key (only the run key may be one)
  kbCapture(e, kbChord(e));
}, true);
const KB_MODKEY_REV = { Shift: 'shift', Control: 'ctrl', Alt: 'alt' };
addEventListener('pointerdown', e => {   // pointer events: the world's own pointerdown handler holds back the old mouse events
  if (!P || e.pointerType !== 'mouse' || (e.button !== 1 && e.button !== 3 && e.button !== 4)) return;
  if (kbListening()) { e.preventDefault(); e.stopImmediatePropagation(); kbCapture(e, kbChord(e)); return; }
  const id = inputResolve(e); if (!id) return;
  e.preventDefault(); inputRun(id, 'mouse');
}, true);
for (const ev of ['mouseup', 'auxclick', 'pointerup']) addEventListener(ev, e => { if (P && (e.button === 1 || e.button === 3 || e.button === 4) && (kbListening() || kbMap()[kbChord(e)])) e.preventDefault(); }, true);   // the browser's own middle-click scroll and back / forward steps stay off a mouse button you gave to the game
const KB_CATS_SHOWN = defs => KB_CATS.filter(c => defs.some(d => d[3] === c));
const kbKeyBtn = (d, n) => {
  const [id, name, def1, , , def2] = d, v = n ? kbKeyAt(id, null, 1) : kbKeyAt(id, def1, 0), on = KB.listen === id && KB.n === n;
  return `<button class="btn sm kbkey ${on ? 'ac' : ''}" data-a="kbset" data-id="${id}" data-n="${n}" aria-label="${n ? 'Second' : 'First'} key for ${esc(name)}: ${v ? esc(kbLabel(v)) : 'none'}">${on ? 'Press a key…' : v ? esc(kbLabel(v)) : (n ? '+' : '—')}</button>`
    + (v && !on ? `<button class="btn sm kbx" data-a="kbclear" data-id="${id}" data-n="${n}" aria-label="Clear the ${n ? 'second' : 'first'} key for ${esc(name)}" title="Clear">×</button>` : '');
};
function kbMatches(d, q) {
  if (!q) return true; q = q.toLowerCase().trim(); if (d[1].toLowerCase().includes(q) || d[3].toLowerCase().includes(q)) return true;
  return [kbKeyAt(d[0], d[2], 0), kbKeyAt(d[0], null, 1)].some(v => v && (kbLabel(v).toLowerCase().includes(q) || v.includes(q)));
}
function kbListHtml(defs) {
  const q = KB.q.trim(), cat = KB.cat, rng = (k, n, lo, hi, def, note) => { const v = Math.round((SETTINGS[k] === undefined ? def : SETTINGS[k]) * 100);
    return `<div class="optrow"><span class="nm">${n}<br><span class="note">${note}</span></span><input type="range" min="${lo}" max="${hi}" step="1" data-kbpad="${k}" value="${v}" aria-label="${n}"><span class="note kbpct">${v}%</span></div>`; };
  let h = '';
  if (!q && (cat === 'All' || cat === 'Movement')) {
    h += '<div class="sec">Running</div>' + `<div class="optrow"><span class="nm">Run key<br><span class="note">Hold it to run, or press it once to switch running on and off (the Sprint button does the same). Running still costs stamina.</span></span><span class="seg" role="group">${btn('kbsprint', 'Hold', { v: 0 }, SETTINGS.sprintToggle ? '' : 'ac')}${btn('kbsprint', 'Toggle', { v: 1 }, SETTINGS.sprintToggle ? 'ac' : '')}</span></div>`;
    h += `<div class="optrow"><span class="nm">Stick sprint<br><span class="note">Pushing the touch or controller stick all the way runs.</span></span>${btn('sprintt', SETTINGS.stickSprint ? 'On' : 'Off', {}, SETTINGS.stickSprint ? 'ac' : '')}</div>`;
  }
  let g = '', n = 0;
  for (const d of defs) {
    if (cat !== 'All' && d[3] !== cat) continue; if (!kbMatches(d, q)) continue; n++;
    if (d[3] !== g) { g = d[3]; h += `<div class="sec">${esc(g)}</div>`; }
    if (d[4]) { h += `<div class="optrow"><span class="nm">${esc(d[1])}</span><span class="note">${esc(kbLabel(d[2]))} (fixed)</span></div>`; continue; }
    h += `<div class="optrow"><span class="nm">${esc(d[1])}</span><span class="kbbtns">${kbKeyBtn(d, 0)}${kbKeyBtn(d, 1)}</span></div>`;
  }
  if (!n && !(cat === 'Gamepad' && !q)) h += `<p class="note">${q ? 'Nothing matches “' + esc(q) + '”.' : 'Nothing to bind here yet.'}</p>`;
  if (cat === 'Magery' && !q && !defs.some(d => d[3] === 'Magery' && d[0].startsWith('spell:'))) h += '<p class="note">Spells in your spellbook appear here.</p>';
  if (!q && (cat === 'All' || cat === 'Gamepad')) {
    h += '<div class="sec">Gamepad</div>' + rng('padDead', 'Left stick dead zone', 5, 50, .22, 'How far the stick must move before you walk. Raise it if the character drifts.')
      + rng('padDeadR', 'Right stick (menus) threshold', 30, 90, .6, 'How far the right stick must move to step through a window.');
    if (typeof GP_HELP !== 'undefined' && !(typeof plLayered === 'function' && plLayered())) h += '<p class="note">' + (GP.on ? 'Controller connected.' : 'Connect a controller (Steam Deck, Xbox, PlayStation) and press any button.') + ' Each button runs the same action as its key, wherever that key is.</p>' + GP_HELP.map(([b, nm]) => `<div class="optrow"><span class="nm">${esc(nm)}</span><span class="note">${esc(b)}</span></div>`).join('');
  }
  return h;
}
function keysPanel() {
  const defs = kbDefs(), cats = ['All', ...KB_CATS_SHOWN(defs), 'Gamepad']; if (!cats.includes(KB.cat)) KB.cat = 'All';
  let h = `<p class="note">Give any action a first and a second key: click a key box, then press the key (Shift, Ctrl and Alt combinations, the number pad, F keys, the middle and side mouse buttons all work). Backspace clears it, Escape cancels. Keys are saved for this character on this device, and never work while you type. Fixed: Space arms, Tab switches War/Peace; the right mouse button walks. The twelve action bar slots are on 1 2 3 4 5 6 7 8 9 0 - = by default (change them under Action bars). Next target: ${kbKeyOf('act:cycle', 'q') ? esc(kbLabel(kbKeyOf('act:cycle', 'q'))) : 'no key'} (change it under Targeting).</p>`;
  if (KB.msg && !KB.conflict) h += `<p class="note warn" role="alert">${esc(KB.msg)}</p>`;
  if (KB.conflict) { const c = KB.conflict; h += `<div class="kbconf" role="alert"><span>${esc(KB.msg)} Give it to <b>${esc(kbName(c.id))}</b> instead?</span><span>${btn('kbreplace', 'Replace')}${btn('kbcancel', 'Cancel')}</span></div>`; }
  h += `<div class="kbtools"><input type="search" class="kbq" data-kbq="1" value="${esc(KB.q)}" placeholder="Search an action or a key" aria-label="Search an action or a key" maxlength="40" autocomplete="off"></div>`;
  h += `<div class="seg kbchips" role="group">${cats.map(c => btn('kbcat', c, { v: c }, KB.cat === c ? 'ac' : '')).join('')}</div>`;
  h += `<div id="kbList">${kbListHtml(defs)}</div>`;
  h += `<div class="sec">Reset</div><div class="grid2">${KB.cat !== 'All' && KB.cat !== 'Gamepad' ? btn('kbresetcat', 'Reset ' + esc(KB.cat)) : ''}${btn('kbreset', 'Back to default keys')}${btn('open', 'Back to Options', { p: 'menu' })}</div>`;
  return ['Controls', h];
}
Object.assign(ACT, {
  kbset: d => { const n = +d.n ? 1 : 0, same = KB.listen === d.id && KB.n === n; KB.listen = same ? null : d.id; KB.n = n; KB.conflict = null; KB.msg = ''; resetInput(); renderPanel(); },   // a held walk stops while a key is chosen
  kbclear: d => { KB.msg = kbAssign(d.id, null, false, +d.n ? 1 : 0); KB.listen = null; renderPanel(); },
  kbreplace: () => { const c = KB.conflict; KB.conflict = null; KB.msg = c ? kbAssign(c.id, c.key, true, c.n) : ''; resetInput(); renderPanel(); },
  kbcancel: () => { KB.conflict = null; KB.msg = ''; renderPanel(); },
  kbcat: d => { KB.cat = d.v; renderPanel(); },
  kbsprint: d => { SETTINGS.sprintToggle = !!+d.v; saveSettings(); resetInput(); renderPanel(); },
  kbresetcat: () => { const b = kbLoad(), s = kbLoad2(); for (const d of kbDefs()) if (d[3] === KB.cat && !d[4]) { delete b[d[0]]; delete s[d[0]]; } if (KB.cat === 'Movement') { delete SETTINGS.sprintToggle; saveSettings(); } kbSave(); KB.conflict = null; KB.msg = ''; KB.listen = null; resetInput(); renderPanel(); },
  kbreset: () => { KB.cache = {}; KB.s = {}; KB.msg = ''; kbSave(); KB.listen = null; KB.conflict = null; delete SETTINGS.sprintToggle; delete SETTINGS.padDead; delete SETTINGS.padDeadR; saveSettings(); resetInput(); renderPanel(); },
});
/* the search box and the stick sliders: only the list is redrawn, so the box keeps its focus */
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.dataset) return;
  if (t.dataset.kbq) { KB.q = t.value.slice(0, 40); const l = $('#kbList'); if (l) l.innerHTML = kbListHtml(kbDefs()); }
  else if (t.dataset.kbpad) { const v = Math.max(.05, Math.min(.9, (+t.value || 0) / 100)); SETTINGS[t.dataset.kbpad] = v; saveSettings(); const o = t.nextElementSibling; if (o) o.textContent = Math.round(v * 100) + '%'; }
});
/* leaving the panel or switching character drops any half-finished choice */
{ const base = closePanel; closePanel = function () { KB.listen = null; KB.conflict = null; KB.msg = ''; KB.q = ''; return base.apply(this, arguments); }; }
if (window.__SF) Object.assign(window.__SF, { KB, INPUT, KEYS, RMB, kbMap, kbAssign, kbKeyOf, kbKeyOf2, kbHolder, kbLoad, kbDefs, kbChord, kbLabel, kbOk, kbMoveDir, kbSprintHit, inputResolve, inputRun });
