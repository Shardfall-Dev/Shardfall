/* Control profiles (controls programme stage C11, owner brief §15-16, docs/controls/PROFILES.md).
   A profile is a whole controls setup under a name: the key bindings (first and second keys, src/keys.js), the run and stick
   settings, the twelve action bar slots and the bar's layout (src/actionbar.js), the controller layout with its 3 sets × 28
   positions (src/padlayers.js) and a few interface choices (left-handed touch, names, window handling, UI size).
   Where it lives: on this device only (localStorage), never in the save and never on the server.
     shardfall.profiles.v1               the library, shared by every character on this device: { v: 1, list: [{ name, at, data, own }] }
     shardfall.profiles.char.v1.<char>   this character's choices: { v: 1, active: name | null, auto: bool, prev: { data, own, at } }
   A profile's data is the same portable object a file holds (format 'anniabreen-controls', v 1): it never carries an item's own id
   (uid or server id), a character id, a password, a token, a save, the backpack, a target or anyone's position. Equipment shortcuts
   become portable item descriptions ({ id, name, mat?, exceptional? }, src/equipslots.js eqPortable) numbered 'eq#1'...; only the
   library keeps, beside the data, the exact items of the character that saved it (own: { char, refs }), so loading your own profile
   back finds the very same sword. Another character, another device or an imported file links an item again only when exactly one
   owned item fits; otherwise the slot stays empty and the preview says to drag the item onto it (never another of the same kind).
   Import reads a .json file, a .txt file (a readable "Action = Key" list followed by the JSON block) or pasted text; it is checked
   entry by entry (64 KB at most, the format and version, action ids, key chords, bar entries, controller positions) and shown as a
   preview first: Replace or Merge, and which parts. Applying anything (a load, an import, defaults) first keeps the setup as it was
   ("Restore previous setup"). Online an imported bar goes to the server through the normal hotbar sync, which checks it again. */
const PF_LIB = 'shardfall.profiles.v1', PF_CHAR = 'shardfall.profiles.char.v1.', PF_FORMAT = 'anniabreen-controls', PF_V = 1;
const PF_MAX_BYTES = 65536, PF_MAX_PROFILES = 40, PF_MAX_ITEMS = 64;
const PF_KEYID = /^(ui|act|spell|slot|vis|mv|tgt|pad):[\w.-]{1,40}$/, PF_EQK = /^eq#([1-9]\d?)$/, PF_BARID = /^[a-z0-9_.]{1,40}$/;
const PF_PARTS = [['keys', 'Key bindings'], ['move', 'Running and sticks'], ['bar', 'Action bar slots'], ['layout', 'Action bar layout'], ['pad', 'Controller layout'], ['ui', 'Interface and touch']];
const PF_UI = { mirror: 'bool', names: 'bool', ctrlHint: 'bool', winMove: 'bool', winRemember: 'bool', bagStyle: ['classic', 'grid'], uiScale: 'scale' };
const PF_JSON_MARK = '--- JSON (the game reads this part; keep it whole) ---';
const PF = { msg: '', warn: false, imp: null, name: '', paste: '', del: null, applying: false, dirtyT: 0, sig: '' };
const pfClone = o => JSON.parse(JSON.stringify(o));
const pfClean = (s, n) => String(s).replace(/[\u0000-\u001f<>&"`\\]/g, '').trim().slice(0, n);
const pfCharId = () => P ? String(P.charId || P.name || 'player').slice(0, 80) : null;
const pfOnline = () => typeof ONW !== 'undefined' && !!ONW;

/* ---------- storage ---------- */
function pfLib() {
  let o = null; try { o = JSON.parse(localStorage.getItem(PF_LIB) || 'null'); } catch (_) { }
  const out = { v: 1, list: [] };
  if (o && o.v === 1 && Array.isArray(o.list)) for (const e of o.list.slice(0, PF_MAX_PROFILES)) {
    if (!e || typeof e.name !== 'string' || !pfClean(e.name, 32)) continue;
    const r = pfRead(e.data); if (!r.ok) continue;
    out.list.push({ name: pfClean(e.name, 32), at: Number.isFinite(e.at) ? e.at : 0, data: r.data, own: pfOwnOk(e.own) });
  }
  return out;
}
function pfLibSave(lib) { try { localStorage.setItem(PF_LIB, JSON.stringify(lib)); return true; } catch (_) { PF.msg = 'This browser would not save the profile (storage full or blocked).'; PF.warn = true; return false; } }
const pfOwnOk = o => o && typeof o.char === 'string' && Array.isArray(o.refs) ? { char: o.char.slice(0, 80), refs: o.refs.slice(0, PF_MAX_ITEMS).map(r => typeof r === 'string' && eqRefOk(r) ? r : null) } : null;
function pfChar() {
  const id = pfCharId(), out = { v: 1, active: null, auto: true, prev: null }; if (!id) return out;
  try { const o = JSON.parse(localStorage.getItem(PF_CHAR + id) || 'null');
    if (o && o.v === 1) { if (typeof o.active === 'string') out.active = pfClean(o.active, 32) || null; out.auto = o.auto !== false;
      if (o.prev && typeof o.prev === 'object') { const r = pfRead(o.prev.data); if (r.ok) out.prev = { data: r.data, own: pfOwnOk(o.prev.own), at: Number.isFinite(o.prev.at) ? o.prev.at : 0 }; } } } catch (_) { }
  return out;
}
function pfCharSave(c) { const id = pfCharId(); if (!id) return false; try { localStorage.setItem(PF_CHAR + id, JSON.stringify(c)); return true; } catch (_) { PF.msg = 'This browser would not save the profile choice (storage full or blocked).'; PF.warn = true; return false; } }
const pfFind = (lib, name) => lib.list.find(e => e.name.toLowerCase() === String(name || '').toLowerCase()) || null;

/* ---------- capture: the setup in play now, as portable data (and, for the library only, the exact items) ---------- */
function pfCapture(name) {
  const items = [], refs = [];
  const item = (id, ref) => {   // an equipment shortcut -> 'eq#n' (the same item twice is one entry)
    if (!ref || !eqRefOk(ref)) return null; const at = refs.indexOf(ref); if (at >= 0) return 'eq#' + (at + 1);
    if (!id) { const f = eqFind(ref); if (!f.it) return null; id = f.it.id; }
    const p = eqPortable({ k: 'eq', id, ref }); if (!p || items.length >= PF_MAX_ITEMS) return null;
    const o = { id: p.id, name: pfItemName(p) }; if (p.mat) o.mat = pfClean(p.mat, 24); if (p.exceptional) o.exceptional = true;
    items.push(o); refs.push(ref); return 'eq#' + items.length;
  };
  const keyId = id => id.startsWith('eq:') ? item(null, id.slice(3)) : PF_KEYID.test(id) ? id : null;
  const keys = { b: {}, s: {} };
  kbLoad(); for (const [src, dst] of [[KB.cache || {}, keys.b], [KB.s || {}, keys.s]]) for (const [id, v] of Object.entries(src)) { const k = keyId(id); if (k) dst[k] = v; }
  const move = { sprintToggle: !!SETTINGS.sprintToggle, stickSprint: !!SETTINGS.stickSprint };
  hotbarFill(P);
  const slots = P.hotbar.slice(0, HOTBAR_ALL).map(s => { if (!s) return null; if (s.k === 'eq') { const k = item(s.id, s.ref); return k ? { k: 'eq', item: +k.slice(3) } : null; } return PF_BARID.test(s.id || '') ? { k: s.k, id: s.id } : null; });
  while (slots.length > HOTBAR_SLOTS && !slots[slots.length - 1]) slots.pop();   // the extra bars only as far as they are used
  const ab = abPref(), layout = { scale: ab.scale, dx: ab.dx, dy: ab.dy, lock: !!ab.lock, hideEmpty: !!ab.hideEmpty, compact: !!ab.compact };
  const c = pfClone(plLoad()), pid = v => v && v.startsWith('eq:') ? item(null, v.slice(3)) : v;
  for (const s of c.sets) for (const L of PL_LAYERS) if (s[L]) for (const b of Object.keys(s[L])) s[L][b] = pid(s[L][b]);
  for (const k of ['face', 'taps']) for (const b of Object.keys(c[k])) c[k][b] = pid(c[k][b]);
  const pad = { layout: c.layout, active: c.active, sets: c.sets, face: c.face, taps: c.taps };
  for (const [k, def] of [['padDead', .22], ['padDeadR', .6], ['padTrigOn', .5]]) pad[k] = Number.isFinite(SETTINGS[k]) ? SETTINGS[k] : def;
  pad.padHud = SETTINGS.padHud !== false;
  const ui = {}; for (const k of Object.keys(PF_UI)) if (SETTINGS[k] !== undefined) ui[k] = SETTINGS[k];
  const data = { format: PF_FORMAT, v: PF_V, name: pfClean(name || 'My controls', 32) || 'My controls', made: new Date().toISOString().slice(0, 10), items, keys, move, bar: { slots, layout }, pad, ui };
  return { data, own: { char: pfCharId(), refs } };
}
function pfItemName(p) { const d = SF.ITEMS[p.id]; return pfClean((p.exceptional ? 'Exceptional ' : '') + ((d && (d.n || d.base)) || p.id), 60); }

/* ---------- reading: a file, a paste or a stored profile. Anything wrong changes nothing and says why ---------- */
function pfParseText(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, err: 'There is nothing to read.' };
  let bytes = text.length; try { bytes = new TextEncoder().encode(text).length; } catch (_) { }
  if (bytes > PF_MAX_BYTES) return { ok: false, err: 'That is too large for a controls profile (' + Math.round(bytes / 1024) + ' KB; at most 64 KB).' };
  let t = text.replace(/^\uFEFF/, ''); const m = t.indexOf(PF_JSON_MARK); if (m >= 0) t = t.slice(m + PF_JSON_MARK.length);
  const a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a < 0 || z < a) return { ok: false, err: 'No profile found in that text: it should hold a block that starts with { and ends with }.' };
  let o; try { o = JSON.parse(t.slice(a, z + 1)); } catch (e) { return { ok: false, err: 'The profile text is damaged (it is not valid JSON). Copy or export it again.' }; }
  return pfRead(o);
}
/* check every entry; keep what this game knows, count what it skipped */
function pfRead(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, err: 'That is not a controls profile.' };
  if (o.format !== PF_FORMAT) return { ok: false, err: 'That is not an Anniabreen Online controls profile.' };
  if (!Number.isInteger(o.v) || o.v < 1) return { ok: false, err: 'The profile has no valid version number.' };
  if (o.v > PF_V) return { ok: false, err: 'That profile was made by a newer version of the game (format ' + o.v + '). This version reads format ' + PF_V + '.' };
  let skipped = 0; const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const d = { format: PF_FORMAT, v: PF_V, name: pfClean(typeof o.name === 'string' ? o.name : '', 32) || 'Imported controls', made: typeof o.made === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.made) ? o.made : null, items: [] };
  if (Array.isArray(o.items)) for (const it of o.items.slice(0, PF_MAX_ITEMS)) {
    if (obj(it) && typeof it.id === 'string' && Object.prototype.hasOwnProperty.call(SF.ITEMS, it.id) && SF.ITEMS[it.id].slot) {
      const x = { id: it.id, name: pfClean(typeof it.name === 'string' ? it.name : '', 60) || pfItemName({ id: it.id }) }; if (typeof it.mat === 'string' && pfClean(it.mat, 24)) x.mat = pfClean(it.mat, 24); if (it.exceptional === true) x.exceptional = true; d.items.push(x);
    } else { d.items.push(null); skipped++; }
  }
  const eqOk = k => { const m = PF_EQK.exec(k); return !!(m && d.items[+m[1] - 1]); };
  if (obj(o.keys)) { d.keys = { b: {}, s: {} }; for (const w of ['b', 's']) { const src = o.keys[w]; if (!obj(src)) continue; let n = 0;
    for (const [id, v] of Object.entries(src)) { if (++n > 400) { skipped++; continue; }
      const okId = PF_KEYID.test(id) || eqOk(id); const okV = v === null || kbOkShape(v, PF_EQK.test(id) ? 'eq:x' : id);
      if (okId && okV) d.keys[w][id] = v; else skipped++; } } }
  if (obj(o.move)) { d.move = {}; for (const k of ['sprintToggle', 'stickSprint']) if (typeof o.move[k] === 'boolean') d.move[k] = o.move[k]; }
  if (obj(o.bar)) { d.bar = {};
    if (Array.isArray(o.bar.slots)) { d.bar.slots = []; for (let i = 0; i < Math.min(HOTBAR_ALL, Math.max(HOTBAR_SLOTS, o.bar.slots.length)); i++) { const s = o.bar.slots[i];
      if (s === null || s === undefined) { d.bar.slots.push(null); continue; }
      const good = obj(s) && (s.k === 'eq' ? Number.isInteger(s.item) && !!d.items[s.item - 1]
        : typeof s.id === 'string' && PF_BARID.test(s.id) && (s.k === 'act' || (s.k === 'spell' && Object.prototype.hasOwnProperty.call(SF.SPELL, s.id)) || (s.k === 'item' && Object.prototype.hasOwnProperty.call(SF.ITEMS, s.id))));
      if (good) d.bar.slots.push(s.k === 'eq' ? { k: 'eq', item: s.item } : { k: s.k, id: s.id }); else { d.bar.slots.push(null); skipped++; } }
      while (d.bar.slots.length > HOTBAR_SLOTS && d.bar.slots[d.bar.slots.length - 1] === null) d.bar.slots.pop();
      if (o.bar.slots.length > HOTBAR_ALL) skipped += o.bar.slots.length - HOTBAR_ALL; }
    const L = o.bar.layout; if (obj(L)) { d.bar.layout = {}; if (AB_SCALES.includes(L.scale)) d.bar.layout.scale = L.scale;
      for (const k of ['dx', 'dy']) if (Number.isFinite(L[k])) d.bar.layout[k] = Math.max(-4000, Math.min(4000, Math.round(L[k])));
      for (const k of ['lock', 'hideEmpty', 'compact']) if (typeof L[k] === 'boolean') d.bar.layout[k] = L[k]; } }
  if (obj(o.pad)) { const p = o.pad, okP = v => v === null || (typeof v === 'string' && (PF_EQK.test(v) ? eqOk(v) : PL_ID_RE.test(v) && !v.startsWith('eq:'))); d.pad = {};
    if (p.layout === 'layered' || p.layout === 'legacy') d.pad.layout = p.layout; if (Number.isInteger(p.active) && p.active >= 0 && p.active < 3) d.pad.active = p.active;
    if (Array.isArray(p.sets)) { d.pad.sets = []; for (let i = 0; i < 3; i++) { const s = p.sets[i], out = {}; if (obj(s)) { if (typeof s.name === 'string' && pfClean(s.name, 24)) out.name = pfClean(s.name, 24);
      for (const Lr of PL_LAYERS) if (obj(s[Lr])) { out[Lr] = {}; for (const b of (Lr === 'base' ? PL_DIRS : PL_ALL)) if (Object.prototype.hasOwnProperty.call(s[Lr], b)) { if (okP(s[Lr][b])) out[Lr][b] = s[Lr][b]; else skipped++; } } } d.pad.sets.push(out); } }
    for (const k of ['face', 'taps']) if (obj(p[k])) { d.pad[k] = {}; for (const b of Object.keys(k === 'face' ? PL_DEFAULT_FACE : PL_DEFAULT_TAPS)) if (Object.prototype.hasOwnProperty.call(p[k], b)) { if (okP(p[k][b])) d.pad[k][b] = p[k][b]; else skipped++; } }
    for (const [k, lo, hi] of [['padDead', .05, .9], ['padDeadR', .05, .9], ['padTrigOn', .2, .9]]) if (Number.isFinite(p[k])) d.pad[k] = Math.max(lo, Math.min(hi, p[k]));
    if (typeof p.padHud === 'boolean') d.pad.padHud = p.padHud; }
  if (obj(o.ui)) { d.ui = {}; for (const [k, t] of Object.entries(PF_UI)) { const v = o.ui[k]; if (v === undefined) continue;
    if (t === 'bool' ? typeof v === 'boolean' : t === 'scale' ? (typeof UI_SCALES !== 'undefined' && UI_SCALES.includes(v)) : t.includes(v)) d.ui[k] = v; else skipped++; } }
  return { ok: true, data: d, skipped };
}

/* ---------- linking equipment back: own exact items first, else exactly one owned item that fits ---------- */
function pfLink(data, own) {
  const same = own && own.char === pfCharId();
  return data.items.map((p, i) => {
    if (!p) return { ref: null, why: 'gone' };
    const r = same && own.refs[i]; if (r && eqFind(r).where) return { ref: r, how: 'own' };
    const fit = eqCandidates(p).filter(it => (!p.mat || (SF.matOf && SF.matOf(it) === p.mat)) && !!p.exceptional === (it.quality === 'exceptional'));
    if (fit.length === 1) return { ref: eqRefOf(fit[0]), how: 'one' };
    return { ref: null, why: fit.length ? 'many' : 'none', n: fit.length };
  });
}
const pfItemLabel = p => p ? p.name + (p.mat && !p.name.toLowerCase().includes(p.mat.toLowerCase()) ? ' (' + p.mat + ')' : '') : 'an item';

/* ---------- the preview: what would change, before anything does ---------- */
function pfPreview(data, own, mode, parts) {
  const links = pfLink(data, own), out = { changed: [], conflicts: [], spells: [], items: [], unknown: [], slots: [], device: [] };
  const live = eq => { const m = PF_EQK.exec(eq); if (!m) return eq; const l = links[+m[1] - 1]; return l && l.ref ? 'eq:' + l.ref : null; };
  let known = null; try { known = knownSpells(); } catch (_) { }
  data.items.forEach((p, i) => { const l = links[i]; if (p && !l.ref) out.items.push(pfItemLabel(p) + (l.why === 'many' ? ': you have ' + l.n + ' that fit; drag the one you mean onto the slot' : ': not with you; drag an item onto the slot to link it again')); });
  if (parts.keys && data.keys) {
    const defs = kbDefs(), defOf = id => (defs.find(x => x[0] === id) || [])[2] || null;
    for (const [n, w] of [[0, 'b'], [1, 's']]) for (const [id0, v] of Object.entries(data.keys[w])) {
      const id = live(id0); if (!id) continue;
      const now = kbKeyAt(id, n ? null : defOf(id), n); if (now === v) continue;
      out.changed.push((PF_EQK.test(id0) ? pfItemLabel(data.items[+PF_EQK.exec(id0)[1] - 1]) : kbName(id)) + (n ? ' (second key)' : '') + ': ' + (now ? kbLabel(now) : 'none') + ' → ' + (v ? kbLabel(v) : 'none'));
      if (v && mode === 'merge') { const h = kbHolder(v); if (h && h.id !== id) out.conflicts.push(kbLabel(v) + ' is on ' + kbName(h.id) + ' now: the profile gives it to ' + (PF_EQK.test(id0) ? pfItemLabel(data.items[+PF_EQK.exec(id0)[1] - 1]) : kbName(id)) + '.'); }
      if (id.startsWith('spell:') && known && !known.has(id.slice(6))) out.spells.push(kbName(id));
      if (id.startsWith('act:') && typeof actionOf === 'function' && !actionOf(id) && !defs.some(x => x[0] === id)) out.unknown.push(id.slice(4));
    }
    if (mode === 'replace') { const mine = Object.keys(KB.cache || {}).length + Object.keys(KB.s || {}).length; if (mine) out.changed.push('Every key not in the profile goes back to its default.'); }
  }
  if (parts.bar && data.bar && data.bar.slots) { hotbarFill(P); data.bar.slots.forEach((s, i) => {
    if (!s && mode === 'merge') return; const was = P.hotbar[i], label = x => !x ? 'empty' : x.k === 'eq' ? (x.item ? pfItemLabel(data.items[x.item - 1]) : (f => f.it ? eqName(f.it) : eqDefName(x.id))(eqFind(x.ref))) : pfSlotName(x);
    const now = s && s.k === 'eq' ? (links[s.item - 1].ref ? { k: 'eq', id: data.items[s.item - 1].id, ref: links[s.item - 1].ref } : null) : s;
    if (JSON.stringify(was || null) === JSON.stringify(now || null)) return;
    out.slots.push('Slot ' + (i + 1) + ': ' + label(was) + ' → ' + (s && s.k === 'eq' && !now ? label(s) + ' (needs linking, stays empty)' : label(now)));
    if (s && s.k === 'spell' && known && !known.has(s.id)) out.spells.push(pfSlotName(s));
    if (s && s.k === 'act' && typeof actionOfBar === 'function' && !actionOfBar(s) && !(typeof ABIL !== 'undefined' && ABIL[s.id])) out.unknown.push(s.id);
  }); }
  if (parts.pad && data.pad) { if (!(typeof GP !== 'undefined' && GP.on)) out.device.push('No controller is connected: the controller layout is kept for when one is.'); if (data.pad.layout === 'legacy') out.device.push('The profile uses the Legacy controller layout.'); }
  if (parts.ui && data.ui && data.ui.uiScale !== undefined && data.ui.uiScale !== (SETTINGS.uiScale === undefined ? 1 : SETTINGS.uiScale)) out.device.push('The profile sets the interface size to ×' + data.ui.uiScale + ' (made for another screen?).');
  if (parts.ui && data.ui && data.ui.mirror !== undefined && !!data.ui.mirror !== !!SETTINGS.mirror) out.device.push('Left-handed touch controls ' + (data.ui.mirror ? 'on' : 'off') + '.');
  out.spells = [...new Set(out.spells)]; out.unknown = [...new Set(out.unknown)];
  return out;
}
function pfSlotName(s) { try { if (s.k === 'spell') return (SF.SPELL[s.id] || { n: s.id }).n; if (s.k === 'item') return s.id === 'bandage' ? 'Bandage self' : (SF.ITEMS[s.id] || { n: s.id }).n; const a = typeof actionOfBar === 'function' && actionOfBar(s); if (a) return a.n; if (typeof ABIL !== 'undefined' && ABIL[s.id]) return ABIL[s.id].n; } catch (_) { } return s.id; }

/* ---------- applying: the one path for Load, Import, Restore and Defaults. The setup in play is kept first ---------- */
function pfBackup() { const c = pfChar(), cap = pfCapture('Previous setup'); c.prev = { data: cap.data, own: cap.own, at: Date.now() }; pfCharSave(c); }
function pfApply(data, own, mode, parts, backup) {
  if (!P) return []; PF.applying = true; const notes = [];
  try {
    if (backup !== false) pfBackup();
    if (typeof QB !== 'undefined' && QB.on && typeof qbEnd === 'function') qbEnd(false);   // a half-done Quick Bind is dropped, not saved over the profile
    const links = pfLink(data, own), live = v => { const m = v && PF_EQK.exec(v); if (!m) return v; const l = links[+m[1] - 1]; return l && l.ref ? 'eq:' + l.ref : null; };
    data.items.forEach((p, i) => { if (p && !links[i].ref) notes.push(pfItemLabel(p) + ' needs linking: drag it onto its slot or key again.'); });
    if (parts.keys && data.keys) {
      kbLoad(); const b = mode === 'merge' ? Object.assign({}, KB.cache) : {}, s = mode === 'merge' ? Object.assign({}, KB.s || {}) : {};
      if (mode === 'merge') { KB.cache = b; KB.s = s; for (const [n, w] of [[0, 'b'], [1, 's']]) for (const [id0, v] of Object.entries(data.keys[w])) { const id = live(id0); if (!id) continue;
        if (v === null) { if (!KB_MV.test(id)) kbSet(id, n, null); continue; } const msg = kbAssign(id, v, true, n); if (msg) notes.push(kbName(id) + ': ' + msg); } }
      else { for (const [dst, w] of [[b, 'b'], [s, 's']]) for (const [id0, v] of Object.entries(data.keys[w])) { const id = live(id0); if (id) dst[id] = v; } KB.cache = b; KB.s = s; }
      KB.conflict = null; KB.listen = null; kbSave();
    }
    if (parts.move && data.move) { for (const k of ['sprintToggle', 'stickSprint']) if (data.move[k] !== undefined) SETTINGS[k] = data.move[k]; else if (mode === 'replace') delete SETTINGS[k]; saveSettings(); }
    if (parts.bar && data.bar && data.bar.slots) { hotbarFill(P);
      data.bar.slots.forEach((s, i) => { if (!s && mode === 'merge') return; if (s && s.k === 'eq') { const l = links[s.item - 1]; P.hotbar[i] = l && l.ref ? { k: 'eq', id: data.items[s.item - 1].id, ref: l.ref } : null; } else P.hotbar[i] = s ? { k: s.k, id: s.id } : null; });
      if (ABX) ABX.sig = [];
      if (pfOnline()) { try { owHotbarSync(); } catch (e) { console.error(e); } } else { try { save(); } catch (_) { } }   // online: the server checks the bar again and keeps what it allows
    }
    if (parts.layout && data.bar && data.bar.layout) { const p = abPref(), L = data.bar.layout; if (mode === 'replace') Object.assign(p, AB_DEF); Object.assign(p, L); abSavePref(); try { abApplyLayout(); } catch (_) { } }
    if (parts.pad && data.pad) { const d = data.pad, c = mode === 'merge' ? pfClone(plLoad()) : plDefaults();
      if (d.layout) c.layout = d.layout; if (d.active !== undefined) c.active = d.active;
      if (d.sets) d.sets.forEach((s, i) => { if (!c.sets[i]) return; if (s.name) c.sets[i].name = s.name; for (const L of PL_LAYERS) if (s[L]) for (const [b, v] of Object.entries(s[L])) { if (v === null && mode === 'merge') continue; c.sets[i][L][b] = live(v); } });
      for (const k of ['face', 'taps']) if (d[k]) for (const [b, v] of Object.entries(d[k])) { if (v === null && mode === 'merge') continue; c[k][b] = live(v); }
      PL.cfg = plSanitize(c); PL.undo = []; plSave(); plReset(); PL.hudSig = '';
      for (const k of ['padDead', 'padDeadR', 'padTrigOn', 'padHud']) if (d[k] !== undefined) SETTINGS[k] = d[k]; else if (mode === 'replace') delete SETTINGS[k];
      saveSettings(); }
    if (parts.ui && data.ui) { for (const k of Object.keys(PF_UI)) if (data.ui[k] !== undefined) SETTINGS[k] = data.ui[k]; else if (mode === 'replace') delete SETTINGS[k];
      saveSettings(); document.body.classList.toggle('mirror', !!SETTINGS.mirror); try { applyUiScale(); if (typeof placeAll === 'function') placeAll(false); } catch (_) { } }
    resetInput(); refreshHud();
  } finally { PF.applying = false; }
  PF.sig = pfSig(); return notes;
}
const pfAll = () => Object.fromEntries(PF_PARTS.map(([k]) => [k, true]));
function pfDefaults() {   // the game's own controls; the bar's slots stay as they are (the bar is what you own and know)
  pfBackup(); PF.applying = true;
  try { KB.cache = {}; KB.s = {}; kbSave(); for (const k of ['sprintToggle', 'stickSprint', 'padDead', 'padDeadR', 'padTrigOn', 'padHud']) delete SETTINGS[k]; saveSettings();
    const p = abPref(); Object.assign(p, AB_DEF); abSavePref(); try { abApplyLayout(); } catch (_) { }
    PL.cfg = plDefaults(); PL.undo = []; plSave(); plReset(); PL.hudSig = ''; resetInput(); refreshHud(); } finally { PF.applying = false; }
  PF.sig = pfSig();
}
/* ---------- automatic saving: a change you make while a profile is active is written to it (only a change you make) ---------- */
function pfSig() { try { return P ? JSON.stringify(Object.assign(pfCapture('x').data, { made: null })) : ''; } catch (_) { return ''; } }
function pfDirty() { if (PF.applying || !P) return; clearTimeout(PF.dirtyT); PF.dirtyT = setTimeout(pfAutosave, 800); }
function pfAutosave() {
  if (!P || PF.applying) return; const c = pfChar(); if (!c.active || !c.auto) return;
  const sig = pfSig(); if (sig === PF.sig) return;
  const lib = pfLib(), e = pfFind(lib, c.active); if (!e) return;
  const cap = pfCapture(e.name); e.data = cap.data; e.own = cap.own; e.at = Date.now(); if (pfLibSave(lib)) PF.sig = sig;
}
/* every place a controls change is written: the key store, the controller store, the bar's layout and slots (saveSettings is a
   constant, so a click anywhere also checks; the check compares the whole setup and writes only when it differs) */
{ const wrap = f => function () { const r = f.apply(this, arguments); pfDirty(); return r; };
  kbSave = wrap(kbSave); plSave = wrap(plSave); abSavePref = wrap(abSavePref); abSet = wrap(abSet); abSwap = wrap(abSwap); }   // eslint-disable-line no-func-assign
addEventListener('pointerup', () => { if (P && pfChar().active) pfDirty(); }, true);   // drags onto the bar and other direct changes

/* ---------- export ---------- */
function pfFileName(name, ext) { return 'Anniabreen-' + (String(name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'Controls') + '.' + ext; }
function pfJson(data) { return JSON.stringify(data, null, 2); }
function pfTxt(data) {
  const L = ['Anniabreen Online controls profile: ' + data.name, 'Format ' + data.v + (data.made ? ', exported ' + data.made : '') + '. Open it in the game: Options > Controls > Profiles > Import (open this file, or paste all of it).', '', 'Key bindings (only the keys this profile changes; every other key is the game\'s default)'];
  const nm = id => { const m = PF_EQK.exec(id); if (m) return 'Equip ' + pfItemLabel(data.items[+m[1] - 1]); try { const n = kbName(id); if (n && n !== id) return n; } catch (_) { } return id; };
  let n = 0; if (data.keys) for (const [w, tag] of [['b', ''], ['s', ' (second key)']]) for (const [id, v] of Object.entries(data.keys[w])) { L.push('  ' + nm(id) + tag + ' = ' + (v ? kbLabel(v) : 'no key')); n++; }
  if (!n) L.push('  (none: the default keys)');
  if (data.bar && data.bar.slots) { L.push('', 'Action bar'); data.bar.slots.forEach((s, i) => L.push('  ' + (i + 1) + ' (' + (KB_SLOT_KEYS[i] || '') + ') = ' + (!s ? 'empty' : s.k === 'eq' ? 'Equip ' + pfItemLabel(data.items[s.item - 1]) : pfSlotName(s)))); }
  if (data.pad) { L.push('', 'Controller: ' + (data.pad.layout === 'legacy' ? 'Legacy layout' : 'Layered layout') + (data.pad.sets ? ', sets ' + data.pad.sets.map((s, i) => (i + 1) + '. ' + (s.name || PL_DEFAULT_SETS[i].name)).join(', ') : '')); }
  L.push('', 'This file holds no sign-in details, account or character ids, items or targets. Equipment is named by kind and must be linked again on another character.', '', PF_JSON_MARK, pfJson(data));
  return L.join('\n') + '\n';
}
function pfDownload(name, text, type) {
  try { const blob = new Blob([text], { type: type + ';charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); PF.last = { name, text }; return true; }
  catch (_) { PF.msg = 'This browser would not save the file. Use Copy instead.'; PF.warn = true; return false; }
}
function pfCopy(text) {
  PF.last = { name: 'clipboard', text };
  const fall = () => { try { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (_) { return false; } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => { PF.msg = 'Copied. Paste it anywhere: a note, a message, another device.'; PF.warn = false; pfRender(); }, () => { PF.msg = fall() ? 'Copied.' : 'This browser would not copy. Use the file export instead.'; PF.warn = !PF.msg.startsWith('Copied'); pfRender(); });
  else { PF.msg = fall() ? 'Copied.' : 'This browser would not copy. Use the file export instead.'; PF.warn = !PF.msg.startsWith('Copied'); }
}
/* what an export of the setup in play (or a stored profile) holds: never refs, ids or anything of the account */
function pfExportData(name) { const lib = pfLib(), e = name ? pfFind(lib, name) : null; return e ? pfClone(e.data) : pfCapture(pfChar().active || 'My controls').data; }

/* ---------- import: read, preview, then the player decides ---------- */
function pfImportText(text, from) {
  const r = pfParseText(text); if (!r.ok) { PF.imp = null; PF.msg = r.err + ' Nothing was changed.'; PF.warn = true; return false; }
  const parts = {}; for (const [k] of PF_PARTS) parts[k] = k === 'bar' ? !!(r.data.bar && r.data.bar.slots) : k === 'layout' ? !!(r.data.bar && r.data.bar.layout) : !!r.data[k];
  PF.imp = { data: r.data, skipped: r.skipped || 0, from: from || 'text', mode: 'replace', parts }; PF.msg = ''; PF.warn = false; return true;
}
function pfUniqueName(lib, name) { let n = pfClean(name, 28) || 'Imported controls', out = n, i = 2; while (pfFind(lib, out)) out = n + ' (' + i++ + ')'; return out; }

/* ---------- the panel: Options > Controls > Profiles ---------- */
function pfRender() { if (typeof PANEL !== 'undefined' && PANEL === 'profiles' && !$('#panel').hidden) renderPanel(); }
function pfPanel() {
  if (!P) return ['Profiles', '<p class="note">Enter the world first.</p>'];
  const lib = pfLib(), c = pfChar(), F = (op, label, data, cls) => btn('pf', label, Object.assign({ op }, data || {}), cls);
  let h = `<p class="note">A profile is your whole controls setup: keys, the action bar, the controller and a few interface choices. Profiles are kept in this browser on this device and shared by your characters here; they are not on the server. To take them to another device, export a TXT or JSON file (or copy the text) and import it there.</p>`;
  if (PF.msg) h += `<p class="note${PF.warn ? ' warn' : ''}" role="${PF.warn ? 'alert' : 'status'}">${esc(PF.msg)}</p>`;
  if (PF.imp) return ['Import a profile', h + pfImpHtml()];
  const act = c.active && pfFind(lib, c.active);
  h += `<div class="optrow"><span class="nm">In play<br><span class="note">${act ? esc(act.name) + (c.auto ? ': your changes are saved to it as you make them.' : ': changes are only saved when you press Save.') : 'Your own setup (no profile chosen).'}</span></span>${act ? F('auto', c.auto ? 'Auto-save: on' : 'Auto-save: off', {}, c.auto ? 'ac' : '') : ''}</div>`;
  h += '<div class="sec">Your profiles</div>';
  if (!lib.list.length) h += '<p class="note">None yet. Name your setup below and press Save as new profile.</p>';
  for (const e of lib.list) {
    const on = act && act.name === e.name, d = PF.del === e.name;
    h += `<div class="pfrow"><div class="nm"><b>${esc(e.name)}</b>${on ? ' <span class="note">● in play</span>' : ''} <span class="note">${e.at ? '· saved ' + esc(new Date(e.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })) : ''}</span></div><div class="kbbtns">`;
    h += d ? `<span class="note">Delete “${esc(e.name)}”?</span>${F('delyes', 'Delete', { n: e.name })}${F('delno', 'Keep')}`
      : F('load', on ? 'Load again' : 'Load', { n: e.name }) + F('save', 'Save', { n: e.name }) + F('rename', 'Rename', { n: e.name }) + F('dup', 'Duplicate', { n: e.name }) + F('exptxt', 'TXT', { n: e.name }) + F('expjson', 'JSON', { n: e.name }) + F('del', 'Delete', { n: e.name });
    h += '</div></div>';
  }
  h += `<div class="sec">New profile</div><div class="kbtools"><input type="text" data-pfname="1" value="${esc(PF.name)}" placeholder="Name, e.g. PvP Mage" aria-label="Profile name" maxlength="32" autocomplete="off"></div>`;
  h += `<div class="grid2">${F('saveas', 'Save as new profile')}<span class="note">Rename uses this name too.</span></div>`;
  h += `<div class="sec">Export the setup in play</div><div class="grid2">${F('exptxt', 'Export TXT')}${F('expjson', 'Export JSON')}${F('copy', 'Copy as text')}</div>`;
  h += `<div class="sec">Import</div><p class="note">Open a .txt or .json profile, or paste one. You see what would change before anything does.</p>`;
  h += `<div class="grid2"><label class="btn sm pffile">Open a file…<input type="file" accept=".txt,.json,text/plain,application/json" data-pffile="1" hidden></label>${F('clip', 'Paste from clipboard')}</div>`;
  h += `<textarea class="pfpaste" data-pfpaste="1" rows="3" maxlength="70000" placeholder="…or paste the profile text here" aria-label="Profile text to import">${esc(PF.paste)}</textarea><div class="grid2">${F('readpaste', 'Read pasted text')}</div>`;
  h += `<div class="sec">Recover</div><div class="grid2">${c.prev ? F('prev', 'Restore previous setup') : '<span class="note">No previous setup kept yet.</span>'}${F('defaults', 'Restore defaults')}${btn('open', 'Back to Controls', { p: 'keys' })}</div>`;
  h += `<p class="note">Restore previous setup undoes the last load, import or reset. Restore defaults puts back the game's keys, controller and bar layout; the bar's slots stay as they are.</p>`;
  return ['Profiles', h];
}
function pfImpHtml() {
  const I = PF.imp, d = I.data, F = (op, label, data, cls) => btn('pf', label, Object.assign({ op }, data || {}), cls);
  const pv = pfPreview(d, null, I.mode, I.parts), list = (t, a, max) => a.length ? `<div class="sec">${t} (${a.length})</div><ul class="pflist">${a.slice(0, max || 40).map(x => '<li>' + esc(x) + '</li>').join('')}${a.length > (max || 40) ? '<li>…and ' + (a.length - (max || 40)) + ' more</li>' : ''}</ul>` : '';
  let h = `<div class="optrow"><span class="nm">“${esc(d.name)}”<br><span class="note">${d.made ? 'Made ' + esc(d.made) + '. ' : ''}From ${esc(I.from)}.${I.skipped ? ' ' + I.skipped + ' entr' + (I.skipped === 1 ? 'y' : 'ies') + ' this game does not know were left out.' : ''}</span></span></div>`;
  h += `<div class="sec">How</div><div class="seg" role="group">${F('mode', 'Replace', { v: 'replace' }, I.mode === 'replace' ? 'ac' : '')}${F('mode', 'Merge', { v: 'merge' }, I.mode === 'merge' ? 'ac' : '')}</div><p class="note">${I.mode === 'replace' ? 'Replace: the chosen parts become exactly the profile\'s.' : 'Merge: only what the profile sets changes; your other keys, slots and positions stay.'}</p>`;
  h += `<div class="sec">Parts</div><div class="seg pfparts" role="group">${PF_PARTS.map(([k, n]) => { const has = k === 'bar' ? !!(d.bar && d.bar.slots) : k === 'layout' ? !!(d.bar && d.bar.layout) : !!d[k]; return has ? F('part', (I.parts[k] ? '☑ ' : '☐ ') + n, { v: k }, I.parts[k] ? 'ac' : '') : ''; }).join('')}</div>`;
  h += list('Changed keys', pv.changed) + list('Conflicts (the profile wins)', pv.conflicts) + list('Action bar', pv.slots) + list('Spells not in your spellbook (kept, shown disabled)', pv.spells) + list('Equipment to link again', pv.items) + list('Actions this character cannot use here', pv.unknown) + list('This device', pv.device);
  if (!pv.changed.length && !pv.slots.length && !Object.values(I.parts).some(Boolean)) h += '<p class="note">Nothing chosen to apply.</p>';
  h += `<p class="note">Your setup now is kept first: Restore previous setup undoes this. Importing never gives you items, spells or skills.</p>`;
  h += `<div class="grid2">${F('apply', 'Apply')}${F('impsave', 'Save as a profile only')}${F('impcancel', 'Cancel')}</div>`;
  return h;
}
PANELS.profiles = () => pfPanel();
Object.assign(ACT, { pf: d => {
  if (!P) return; const lib = pfLib(), c = pfChar(); PF.msg = ''; PF.warn = false; const nm = pfClean(PF.name, 32);
  switch (d.op) {
    case 'saveas': { if (!nm) { PF.msg = 'Type a name for the profile first.'; PF.warn = true; break; }
      if (pfFind(lib, nm)) { PF.msg = 'A profile called “' + nm + '” already exists. Press Save on its row to overwrite it, or choose another name.'; PF.warn = true; break; }
      if (lib.list.length >= PF_MAX_PROFILES) { PF.msg = 'You have ' + PF_MAX_PROFILES + ' profiles: delete one first.'; PF.warn = true; break; }
      const cap = pfCapture(nm); lib.list.push({ name: nm, at: Date.now(), data: cap.data, own: cap.own }); if (pfLibSave(lib)) { c.active = nm; pfCharSave(c); PF.sig = pfSig(); PF.name = ''; PF.msg = 'Saved “' + nm + '”. It is now in play.'; } break; }
    case 'save': { const e = pfFind(lib, d.n); if (!e) break; const cap = pfCapture(e.name); e.data = cap.data; e.own = cap.own; e.at = Date.now(); if (pfLibSave(lib)) { c.active = e.name; pfCharSave(c); PF.sig = pfSig(); PF.msg = 'Saved the setup in play to “' + e.name + '”.'; } break; }
    case 'load': { const e = pfFind(lib, d.n); if (!e) break; const notes = pfApply(e.data, e.own, 'replace', pfAll()); c.active = e.name; const c2 = pfChar(); c2.active = e.name; pfCharSave(c2); PF.msg = 'Loaded “' + e.name + '”.' + (notes.length ? ' ' + notes.join(' ') : '') + ' Restore previous setup undoes it.'; PF.warn = notes.length > 0; log('Controls profile “' + e.name + '” loaded.', '#9fd0ff'); break; }
    case 'rename': { const e = pfFind(lib, d.n); if (!e) break; if (!nm) { PF.msg = 'Type the new name in the box under “New profile”, then press Rename.'; PF.warn = true; break; }
      const o = pfFind(lib, nm); if (o && o !== e) { PF.msg = 'A profile called “' + nm + '” already exists.'; PF.warn = true; break; }
      const was = e.name; e.name = nm; if (pfLibSave(lib)) { if (c.active === was) { c.active = nm; pfCharSave(c); } PF.name = ''; PF.msg = '“' + was + '” is now “' + nm + '”.'; } break; }
    case 'dup': { const e = pfFind(lib, d.n); if (!e) break; if (lib.list.length >= PF_MAX_PROFILES) { PF.msg = 'You have ' + PF_MAX_PROFILES + ' profiles: delete one first.'; PF.warn = true; break; }
      const n2 = pfUniqueName(lib, nm && !pfFind(lib, nm) ? nm : e.name + ' copy'), cp = pfClone(e); cp.name = n2; cp.data.name = n2; cp.at = Date.now(); lib.list.push(cp); if (pfLibSave(lib)) { PF.name = ''; PF.msg = 'Copied to “' + n2 + '”. Changing one never changes the other.'; } break; }
    case 'del': PF.del = d.n; break;
    case 'delno': PF.del = null; break;
    case 'delyes': { const i = lib.list.findIndex(e => e.name === d.n); PF.del = null; if (i < 0) break; lib.list.splice(i, 1); if (pfLibSave(lib)) { if (c.active === d.n) { c.active = null; pfCharSave(c); } PF.msg = 'Deleted “' + d.n + '”. The setup in play did not change.'; } break; }
    case 'auto': c.auto = !c.auto; pfCharSave(c); PF.sig = pfSig(); break;
    case 'exptxt': case 'expjson': { const data = pfExportData(d.n), json = d.op === 'expjson'; if (pfDownload(pfFileName(data.name, json ? 'json' : 'txt'), json ? pfJson(data) + '\n' : pfTxt(data), json ? 'application/json' : 'text/plain')) PF.msg = 'Exported “' + data.name + '” as ' + (json ? 'JSON' : 'TXT') + '.'; break; }
    case 'copy': pfCopy(pfTxt(pfExportData(null))); break;
    case 'clip': if (navigator.clipboard && navigator.clipboard.readText) { navigator.clipboard.readText().then(t => { PF.paste = String(t || '').slice(0, 70000); pfImportText(PF.paste, 'the clipboard'); pfRender(); }, () => { PF.msg = 'This browser would not read the clipboard. Paste into the box below instead.'; PF.warn = true; pfRender(); }); return; }
      PF.msg = 'This browser would not read the clipboard. Paste into the box below instead.'; PF.warn = true; break;
    case 'readpaste': pfImportText(PF.paste, 'pasted text'); break;
    case 'mode': if (PF.imp) PF.imp.mode = d.v === 'merge' ? 'merge' : 'replace'; break;
    case 'part': if (PF.imp && Object.prototype.hasOwnProperty.call(PF.imp.parts, d.v)) PF.imp.parts[d.v] = !PF.imp.parts[d.v]; break;
    case 'apply': { const I = PF.imp; if (!I) break; if (!Object.values(I.parts).some(Boolean)) { PF.msg = 'Choose at least one part.'; PF.warn = true; break; }
      const notes = pfApply(I.data, null, I.mode, I.parts); PF.imp = null; PF.paste = ''; c.active = null; const c2 = pfChar(); c2.active = null; pfCharSave(c2);
      PF.msg = 'Imported “' + I.data.name + '” (' + (I.mode === 'merge' ? 'merged' : 'replaced') + ').' + (notes.length ? ' ' + notes.join(' ') : '') + ' Restore previous setup undoes it; Save as new profile keeps it.'; PF.warn = notes.length > 0; PF.name = I.data.name; log('Controls profile “' + I.data.name + '” imported.', '#9fd0ff'); break; }
    case 'impsave': { const I = PF.imp; if (!I) break; if (lib.list.length >= PF_MAX_PROFILES) { PF.msg = 'You have ' + PF_MAX_PROFILES + ' profiles: delete one first.'; PF.warn = true; break; }
      const n2 = pfUniqueName(lib, I.data.name), data = pfClone(I.data); data.name = n2; lib.list.push({ name: n2, at: Date.now(), data, own: null }); if (pfLibSave(lib)) { PF.imp = null; PF.paste = ''; PF.msg = 'Saved as “' + n2 + '” (not in play yet: press Load to use it).'; } break; }
    case 'impcancel': PF.imp = null; PF.msg = 'Import cancelled. Nothing was changed.'; break;
    case 'prev': { if (!c.prev) break; const p = c.prev; const notes = pfApply(p.data, p.own, 'replace', pfAll(), false); const c2 = pfChar(); c2.prev = null; c2.active = null; pfCharSave(c2); PF.msg = 'Your previous setup is back.' + (notes.length ? ' ' + notes.join(' ') : ''); break; }
    case 'defaults': pfDefaults(); { const c2 = pfChar(); c2.active = null; pfCharSave(c2); } PF.msg = 'The default controls are back. Restore previous setup undoes it.'; break;
  }
  pfTabText(); renderPanel();
} });
/* the name box, the paste box and the file picker keep their focus: only state is written */
document.addEventListener('input', e => { const t = e.target; if (!t || !t.dataset) return; if (t.dataset.pfname) PF.name = t.value.slice(0, 32); else if (t.dataset.pfpaste) PF.paste = t.value.slice(0, 70000); });
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.dataset || !t.dataset.pffile || !t.files || !t.files[0]) return; const f = t.files[0];
  if (f.size > PF_MAX_BYTES) { PF.imp = null; PF.msg = 'That file is too large for a controls profile (at most 64 KB). Nothing was changed.'; PF.warn = true; pfRender(); return; }
  const r = new FileReader(); r.onload = () => { pfImportText(String(r.result || ''), pfClean(f.name, 60) || 'a file'); pfRender(); }; r.onerror = () => { PF.msg = 'That file could not be read. Nothing was changed.'; PF.warn = true; pfRender(); }; r.readAsText(f, 'utf-8');
});
{ const base = closePanel; closePanel = function () { PF.del = null; if (PF.imp) { PF.imp = null; PF.msg = ''; } return base.apply(this, arguments); }; }   // eslint-disable-line no-func-assign
/* Options > Controls shows the profile in play and opens the manager */
{ const base = keysPanel; keysPanel = function () {   // eslint-disable-line no-func-assign
  const r = base.apply(this, arguments); if (r && r[1] && P) { const c = pfChar(), act = c.active && pfFind(pfLib(), c.active);
    r[1] = `<div class="optrow"><span class="nm">Profile: ${act ? esc(act.name) : 'your own setup'}<br><span class="note">Save, switch, export and import whole setups (keys, action bar, controller).</span></span>${btn('open', 'Profiles', { p: 'profiles' })}</div>` + r[1]; }
  return r;
}; }
/* the quick selector beside the action bar: the profile in play, one press to the manager */
function pfTab(el) {
  if (!el || el.querySelector('.pftab')) return; pfCss();
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pftab'; b.setAttribute('aria-label', 'Controls profiles');
  b.addEventListener('click', e => { e.stopPropagation(); if (typeof PANEL !== 'undefined' && PANEL === 'profiles' && !$('#panel').hidden) closePanel(); else { closeMenu(true); uiOpen('profiles'); } }); el.appendChild(b); pfTabText();
}
function pfTabText() { const b = document.querySelector('#abar .pftab'); if (!b || !P) return; const c = pfChar(); const t = 'Profile: ' + (c.active || 'own'); if (b.textContent !== t) { b.textContent = t; b.title = 'Controls profiles (' + (c.active || 'your own setup') + ')'; } }
function pfCss() {
  if (document.getElementById('pfcss')) return; const c = document.createElement('style'); c.id = 'pfcss';
  c.textContent = `#abar .pftab{position:absolute;right:0;top:-19px;height:17px;max-width:46%;overflow:hidden;text-overflow:ellipsis;padding:0 7px;border-radius:5px 5px 0 0;border:1px solid #120b05;background:linear-gradient(#4a3320,#2c1d10);box-shadow:0 0 0 1px #8c6b33;color:#f0d8a0;font:700 10px var(--px);letter-spacing:.04em;cursor:pointer;white-space:nowrap}
#panel .pfrow{padding:5px 0;border-bottom:1px solid rgba(140,107,51,.35)}#panel .pfrow .nm{margin-bottom:4px}#panel .pfrow .kbbtns{display:flex;flex-wrap:wrap;gap:3px}#panel .pfpaste{width:100%;box-sizing:border-box;margin:4px 0;background:#1a120a;color:#f0dcb0;border:1px solid #6b5230;border-radius:4px;font:12px ui-monospace,monospace;resize:vertical}
#panel .pflist{margin:2px 0 6px 16px;padding:0;font-size:12px}#panel .pffile{cursor:pointer}#panel .pfparts .btn{min-width:0}`;
  document.head.appendChild(c);
}
if (typeof abBuild === 'function') { const base = abBuild; abBuild = function () { const el = base.apply(this, arguments); pfTab(el); return el; }; if (typeof ABX !== 'undefined' && ABX.el) pfTab(ABX.el); }   // eslint-disable-line no-func-assign
setInterval(pfTabText, 1000);
if (window.__SF) Object.assign(window.__SF, { PF, pfCapture, pfParseText, pfRead, pfPreview, pfApply, pfDefaults, pfLink, pfLib, pfChar, pfTxt, pfJson, pfExportData, pfImportText, pfAutosave, pfDirty, pfSig });
