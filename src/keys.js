/* ---------- v0.64 key bindings (desktop) ----------
   Windows and actions have default keys; any spell, skill ability or action can be given a key of your choice in
   Options > Key bindings. Stored per character on this device only (localStorage shardfall.keys.v1.<character>), never in the
   save: { v: 1, b: { actionId: key | null } } holds only what you changed (null = unbound). Keys never fire while typing in
   a field or on a full screen, and never with Ctrl, Cmd or Alt held. Movement (W A S D, arrows), Shift, Space, Tab (war / peace), Enter (chat), Escape and
   the digits 1-3 (hotbar) stay fixed and cannot be assigned. */
const KB = { listen: null, conflict: null, cache: null, key: null, msg: '' };
const kbListening = () => { if (KB.listen && PANEL !== 'keys') { KB.listen = null; KB.conflict = null; } return !!KB.listen; };
const KB_RESERVED = new Set(['w', 'a', 's', 'd', ' ', 'tab', 'escape', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '1', '2', '3', 'enter']);
const KB_WIN = [['ui:character', 'Character (paper doll)', 'c'], ['ui:bag', 'Backpack', 'b'], ['ui:journal', 'Journal and quests', 'l'], ['ui:spells', 'Spellbook', 'p'], ['ui:skills', 'Skills', 'k'], ['ui:map', 'World map', 'm'], ['ui:menu', 'Options', 'o'], ['ui:log', 'Event log', null]];
const KB_ACT = [['act:cycle', 'Next target', 'q'], ['act:interact', 'Interact (talk, gather, loot)', 'e'], ['act:firstaid', 'Bandage yourself', 'f'], ['act:ride', 'Mount or dismount your horse', 'r']];
const KB_UIOPEN = { 'ui:bag': 'bag', 'ui:journal': 'journal', 'ui:spells': 'spells', 'ui:skills': 'skills', 'ui:menu': 'menu', 'ui:log': 'log' };
function kbStoreKey() { return P ? 'shardfall.keys.v1.' + String(P.charId || P.name || 'player').slice(0, 80) : null; }
function kbLoad() {
  const k = kbStoreKey(); if (!k) return {}; if (KB.cache && KB.key === k) return KB.cache; KB.key = k; KB.cache = {};
  try { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (o && o.v === 1 && o.b && typeof o.b === 'object') for (const [id, v] of Object.entries(o.b)) if (/^(ui|act|spell):[\w-]{1,40}$/.test(id) && (v === null || (typeof v === 'string' && kbOk(v)))) KB.cache[id] = v; } catch (_) { }
  return KB.cache;
}
function kbSave() { const k = kbStoreKey(); if (!k || !KB.cache) return; try { localStorage.setItem(k, JSON.stringify({ v: 1, b: KB.cache })); } catch (_) { } }
const kbOk = v => typeof v === 'string' && v.length === 1 && /[a-z0-9,.;'\[\]\-=\/\\`]/.test(v) && !KB_RESERVED.has(v);
function kbDefs() {   // every bindable action: [id, name, defaultKey, group]
  const out = [...KB_WIN.map(a => [...a, 'Windows']), ...KB_ACT.map(a => [...a, 'Actions'])];
  try { for (const sp of MG.SPELLS) if (knownSpells().has(sp.id)) out.push(['spell:' + sp.id, sp.n, null, 'Spells']); } catch (_) { }
  try { for (const [id, n] of ABIL_LIST) if (ABIL[id] || ['hide', 'track', 'meditate'].includes(id)) out.push(['act:' + id, n.replace(/ \(.*\)$/, ''), null, 'Abilities']); } catch (_) { }
  return out;
}
function kbKeyOf(id, def) { const b = kbLoad(); return Object.prototype.hasOwnProperty.call(b, id) ? b[id] : def; }
function kbMap() { const m = {}; for (const [id, , def] of kbDefs()) { const k = kbKeyOf(id, def); if (k && !m[k]) m[k] = id; } return m; }   // key -> action id
function kbOwner(key, except) { const m = kbMap(); return m[key] && m[key] !== except ? m[key] : null; }
function kbName(id) { const d = kbDefs().find(x => x[0] === id); return d ? d[1] : id; }
function kbAssign(id, key, force) {   // returns '' when done, or a message when it needs a second press
  if (key === null) { kbLoad()[id] = null; kbSave(); return ''; }
  if (!kbOk(key)) return 'That key cannot be assigned.';
  const o = kbOwner(key, id);
  if (o && !force) { KB.conflict = { id, key, other: o }; return key.toUpperCase() + ' already opens ' + kbName(o) + '.'; }
  if (o) kbLoad()[o] = null;
  kbLoad()[id] = key; kbSave(); KB.conflict = null; return '';
}
function kbRun(id) {
  const [kind, what] = id.split(':');
  if (kind === 'ui') {
    if (what === 'character') return toggleCharacter();
    if (what === 'map') { if (SCREEN === 'map') return ACT.scrclose(); return ACT.map(); }
    if (SCREEN) return;
    const pk = KB_UIOPEN[id]; if (PANEL === pk && !$('#panel').hidden) { closePanel(); snd('ui.close'); } else { closeMenu(true); uiOpen(pk); }
    return;
  }
  if (SCREEN) return;
  if (kind === 'act' && what === 'cycle') return ACT.cycle();
  if (kind === 'act' && what === 'interact') return interact();
  if (kind === 'act' && what === 'firstaid') return firstAid(P);
  if (kind === 'act' && what === 'ride') return rideToggle();   // UOR-5c (src/mounts.js)
  if (kind === 'spell') return castSlot(what);
  if (kind === 'act') return useEntry({ k: 'act', id: what });
}
function keyDispatch(e) {   // true when the key was a binding and has been used
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || kbListening()) return false;
  const k = e.key.length === 1 ? e.key.toLowerCase() : ''; if (!k) return false;
  const id = kbMap()[k]; if (!id) return false;
  if (SCREEN && !(SCREEN === 'map' && id === 'ui:map')) return false;   // v0.68.1: on the map only the key bound to World map (whatever it is) closes it
  e.preventDefault(); kbRun(id); return true;
}
/* choosing a key: the next key press goes to the row being edited */
addEventListener('keydown', e => {
  if (!P || !kbListening()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
  const id = KB.listen;
  if (e.key === 'Escape') { KB.listen = null; KB.conflict = null; KB.msg = ''; }
  else if (e.key === 'Backspace' || e.key === 'Delete') { KB.listen = null; kbAssign(id, null); KB.msg = ''; }
  else {
    const k = e.key.length === 1 ? e.key.toLowerCase() : '';
    const force = KB.conflict && KB.conflict.id === id && KB.conflict.key === k;
    const msg = k ? kbAssign(id, k, force) : 'That key cannot be assigned.';
    KB.msg = msg ? msg + (KB.conflict ? ' Press it again to take it over.' : '') : ''; if (!msg) KB.listen = null;
  }
  if (PANEL === 'keys') renderPanel();
}, true);
function keysPanel() {
  const defs = kbDefs(); let h = `<p class="note">Choose a key for a window, a spell or a skill ability. Click a key box, then press the key you want. Backspace clears it, Escape cancels. Keys are saved for this character on this device and never work while you type. Fixed: W A S D and arrows move, Space arms, Tab switches War/Peace, 1 2 3 use the hotbar. Next target: ${kbKeyOf('act:cycle', 'q') ? esc(kbKeyOf('act:cycle', 'q').toUpperCase()) : 'no key'} (change it below).</p>`;
  if (KB.msg) h += `<p class="note warn" role="alert">${esc(KB.msg)}</p>`;
  let g = '';
  for (const [id, n, def, grp] of defs) {
    if (grp !== g) { g = grp; h += `<div class="sec">${grp}</div>`; }
    const k = kbKeyOf(id, def), on = KB.listen === id;
    h += `<div class="optrow"><span class="nm">${esc(n)}</span><span><button class="btn sm kbkey ${on ? 'ac' : ''}" data-a="kbset" data-id="${id}" aria-label="Key for ${esc(n)}: ${k ? k.toUpperCase() : 'none'}">${on ? 'Press a key…' : k ? k.toUpperCase() : 'None'}</button>${k && !on ? `<button class="btn sm" data-a="kbclear" data-id="${id}" aria-label="Clear key for ${esc(n)}">×</button>` : ''}</span></div>`;
  }
  if (!defs.some(d => d[3] === 'Spells')) h += '<div class="sec">Spells</div><p class="note">Spells in your spellbook appear here.</p>';
  if (typeof GP_HELP !== 'undefined') h += '<div class="sec">Controller</div><p class="note">' + (GP.on ? 'Controller connected.' : 'Connect a controller (Steam Deck, Xbox, PlayStation) and press any button.') + ' Buttons follow the keys above, so a rebound key moves with its button.</p>' + GP_HELP.map(([b, n]) => `<div class="optrow"><span class="nm">${esc(n)}</span><span class="note">${esc(b)}</span></div>`).join('');
  h += `<div class="sec">Reset</div><div class="grid2">${btn('kbreset', 'Back to default keys')}${btn('open', 'Back to Options', { p: 'menu' })}</div>`;
  return ['Key bindings', h];
}
Object.assign(ACT, {
  kbset: d => { KB.listen = KB.listen === d.id ? null : d.id; KB.conflict = null; KB.msg = ''; renderPanel(); },
  kbclear: d => { kbAssign(d.id, null); KB.msg = ''; renderPanel(); },
  kbreset: () => { KB.cache = {}; kbSave(); KB.listen = null; KB.conflict = null; KB.msg = ''; renderPanel(); },
});
/* leaving the panel or switching character drops any half-finished choice */
{ const base = closePanel; closePanel = function () { KB.listen = null; KB.conflict = null; KB.msg = ''; return base.apply(this, arguments); }; }
if (window.__SF) Object.assign(window.__SF, { KB, kbMap, kbAssign, kbKeyOf, kbLoad, kbDefs });
