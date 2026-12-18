/* Weapon and item switching by exact item (controls programme stage C7, owner brief §8, docs/design/CONTROLS_PROGRAMME.md).
   An equipment shortcut names ONE item, never its kind: { k: 'eq', id: <item definition>, ref: <that item> } on the action bar
   (P.hotbar), and the action id 'eq:<ref>' for a key bound straight to the item (Options > Controls, category Equipment).
   ref is the item's own identity: offline its save-wide uid (kept in the save, never reused), online the server's item id (sid).
   Two longswords of different metal, quality, wear, poison or maker are two different shortcuts; when the bound one is gone the
   shortcut stays, says where it went and does nothing: it never picks another item of the same kind.
   Activation goes through the game's one equip path (game.js equipUid: offline SF.EQ.equipItem, online owEquip, the server's item
   command), so two-hander / shield swaps, Strength, ghosts and the swing timer rules (weaponChanged / the server) stay as they are.
   Online the page only asks; the paper doll changes when the server says so.
   Exports never carry ref (eqPortable): a profile file names the item by what it is, and has to be linked again on the other side.
   Consumables stay kind shortcuts ({ k: 'item', id }) that draw from every clean stack of that kind; a hotbar or key never picks a
   tainted (poisoned) stack: that one is only eaten from the backpack, on purpose. */
const EQS = { last: null };   // last: what the last activation did (tests and support read it): { ref, res, at }
const EQ_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const eqOnline = () => typeof ONW !== 'undefined' && !!ONW;
const eqWearable = id => !!(SF.ITEMS[id] && SF.ITEMS[id].slot);
/* the reference for an item in this game: the server's id online (stable through reconnects and container moves), the save's uid offline */
function eqRefOf(it) {
  if (!it) return null;
  if (eqOnline()) return typeof it.sid === 'string' && EQ_UUID.test(it.sid) ? it.sid : null;
  return Number.isSafeInteger(it.uid) && it.uid > 0 ? String(it.uid) : null;
}
const eqRefOk = ref => typeof ref === 'string' && (EQ_UUID.test(ref) || /^[1-9]\d{0,15}$/.test(ref));
const eqSame = (it, ref) => !!it && (eqOnline() ? it.sid === ref : String(it.uid) === ref);
/* where the bound item is now: { it, where: 'equip' | 'pack' | 'bank' | 'remains', slot } or { where: null } */
function eqFind(ref) {
  if (!P || !eqRefOk(ref)) return { where: null };
  for (const s in P.equip || {}) if (eqSame(P.equip[s], ref)) return { it: P.equip[s], where: 'equip', slot: s };
  for (const it of (P.pack && P.pack.items) || []) if (eqSame(it, ref)) return { it, where: 'pack' };
  for (const it of (P.bank && P.bank.items) || []) if (eqSame(it, ref)) return { it, where: 'bank' };
  try { for (const e of ents) if (e && e.kind === 'corpse' && e.mine && !e.gone && e.cont && Array.isArray(e.cont.items)) for (const it of e.cont.items) if (eqSame(it, ref)) return { it, where: 'remains' }; } catch (_) { }
  return { where: null };
}
const eqName = it => { try { return SF.EQ && SF.EQ.fullName ? SF.EQ.fullName(it) : SF.itemName(it); } catch (_) { return (SF.ITEMS[it.id] || {}).n || it.id; } };
const eqDefName = id => (SF.ITEMS[id] && (SF.ITEMS[id].n || SF.ITEMS[id].base)) || 'item';
const eqBroken = it => !!(SF.EQ && SF.EQ.broken ? SF.EQ.broken(it) : it.cond !== undefined && it.cond <= 0);
/* a shortcut to this exact item (for the action bar), or null when it cannot be one */
function eqEntryFor(it) {
  const ref = eqRefOf(it); if (!ref || !eqWearable(it.id)) return null;
  return { k: 'eq', id: it.id, ref };
}
/* why the shortcut cannot run now ('' when it can): shown in the tooltip and said on a press */
function eqWhy(f, id) {
  const nm = f.it ? eqName(f.it) : 'Your ' + eqDefName(id).toLowerCase();
  if (!f.where) return nm + ' from this shortcut is no longer with you (sold, traded, lost or destroyed). Drag the item you want onto the slot to link it again.';
  if (f.it && id && f.it.id !== id) return 'That shortcut no longer matches the item it was made for. Drag the item onto the slot again.';
  if (f.where === 'bank') return nm + ' is in your bank box. Take it out first.';
  if (f.where === 'remains') return nm + ' lies with your remains. Recover it first.';
  if (f.where === 'equip') return '';
  if (P.ghost) return 'Ghosts cannot handle equipment.';
  if (eqBroken(f.it)) return nm + ' is broken. Have it mended (or wear it from your backpack if you mean to).';
  return '';
}
/* run a shortcut: one press, at most one equip request; never another item */
function eqRun(ref, id) {
  const f = eqFind(ref), why = eqWhy(f, id);
  const done = res => { EQS.last = { ref, res, at: Math.round(performance.now()) }; return res; };
  if (why) { log(why, '#ffb070'); return done('refused'); }
  if (f.where === 'equip') { log(eqName(f.it) + ' is already ' + (f.slot === 'weapon' || f.slot === 'shield' ? 'in hand' : 'worn') + '.'); return done('already'); }
  const it = f.it, d = SF.ITEMS[it.id], two = !!(SF.EQ && SF.EQ.twoHanded && SF.EQ.twoHanded(it));
  if (d.slot === 'weapon' && two && P.equip.shield) log('Both hands for ' + eqName(it) + ': your ' + eqName(P.equip.shield).toLowerCase() + ' goes to your backpack.');
  if (d.slot === 'shield' && P.equip.weapon && SF.EQ && SF.EQ.twoHanded && SF.EQ.twoHanded(P.equip.weapon)) log('Your ' + eqName(P.equip.weapon).toLowerCase() + ' needs both hands: it goes to your backpack.');
  if (eqOnline()) {   // the server's item command for the bound id itself, not a uid round-trip (security review L1); the server checks it is yours
    if (!it.sid || it.sid !== ref || !owItemCmd('equip', { item: ref, slot: d.slot })) return done('refused');
    try { snd('item.equip'); } catch (_) { } return done('asked');
  }
  const r = equipUid(it.uid, d.slot);   // the one offline equip path (SF.EQ.equipItem, weaponChanged)
  return done(r === false ? 'refused' : 'equipped');
}
function eqRunEntry(s) { if (!s || s.k !== 'eq') return; return eqRun(s.ref, s.id); }
/* what an equipment slot shows (src/actionbar.js abInfo shape) */
function eqInfo(s) {
  const o = { name: '', sub: '', desc: '', qty: '', cd: 0, cdMax: 0, icon: '', url: '', flags: [], item: null };
  const f = eqFind(s.ref), why = eqWhy(f, s.id);
  o.item = f.it || null; o.name = f.it ? eqName(f.it) : eqDefName(s.id);
  o.desc = 'Equips this very item' + (f.it ? '' : ' (when you have it)') + '. Another of the same kind is never used instead.';
  if (f.it && f.it.cond !== undefined && SF.WEARABLE && SF.WEARABLE(f.it.id)) o.sub = 'durability ' + Math.max(0, Math.round(f.it.cond)) + ' / ' + (f.it.maxc || 100);
  if (f.it && f.it.poison && SF.ITEMS[f.it.id].slot === 'weapon') o.sub = (o.sub ? o.sub + ' · ' : '') + 'envenomed';
  if (f.where === 'equip') o.flags.push('equipped');
  if (why) { o.flags.push('missing'); o.why = why; }
  return o;
}
/* every item that can have a key of its own (Options > Controls, category Equipment): worn, in the backpack or the bank; and keys
   still bound to an item that is gone, so they can be cleared. [id, name, defaultKey, category, fixed, defaultSecondKey] */
function eqDefs() {
  if (!P) return []; const out = [], seen = new Set(), names = new Map();
  const add = (it, where) => { const ref = eqRefOf(it); if (!ref || seen.has(ref) || !eqWearable(it.id)) return; seen.add(ref);
    let n = eqName(it); const c = (names.get(n) || 0) + 1; names.set(n, c); if (c > 1) n += ' (' + c + ')';
    out.push(['eq:' + ref, 'Equip ' + n + (where === 'equip' ? ' · worn' : where === 'bank' ? ' · in the bank' : ''), null, 'Equipment', false, null]); };
  for (const s in P.equip || {}) if (P.equip[s]) add(P.equip[s], 'equip');
  for (const it of (P.pack && P.pack.items) || []) add(it, 'pack');
  for (const it of (P.bank && P.bank.items) || []) add(it, 'bank');
  try { for (const st of [kbLoad(), kbLoad2()]) for (const [id, v] of Object.entries(st)) if (v && id.startsWith('eq:') && !seen.has(id.slice(3))) { seen.add(id.slice(3)); out.push([id, 'Missing item (its key is kept; clear it or get the item back)', null, 'Equipment', false, null]); } } catch (_) { }
  return out;
}
/* ---------- profiles (stage C11 uses these): never a private item id in anything that leaves the device ---------- */
/* a description of the bound item for an exported profile: what it is, never which one it is */
function eqPortable(s) {
  if (!s || s.k !== 'eq' || !SF.ITEMS[s.id]) return null;
  const f = eqFind(s.ref), it = f.it, o = { k: 'eq', id: s.id, name: it ? eqName(it) : eqDefName(s.id) };
  if (it) { try { const m = SF.matOf && SF.matOf(it); if (m) o.mat = String(m).slice(0, 24); } catch (_) { } if (it.quality === 'exceptional') o.exceptional = true; }
  return o;
}
/* a portable description becomes a live shortcut only when the player picks the item: the owned items that fit it, best match first */
function eqCandidates(p) {
  if (!P || !p || !SF.ITEMS[p.id]) return [];
  const all = [...Object.values(P.equip || {}).filter(Boolean), ...P.pack.items].filter(it => it.id === p.id && eqRefOf(it));
  const score = it => { let n = 0; try { if (p.mat && SF.matOf(it) === p.mat) n += 2; } catch (_) { } if (!!p.exceptional === (it.quality === 'exceptional')) n += 1; if (p.name && eqName(it) === p.name) n += 1; return n; };
  return all.sort((a, b) => score(b) - score(a));
}
/* ---------- consumables: what a shortcut or a key may use ---------- */
/* known tainted: poisoned AND tasted (Taste Identification told you). An untasted coating is not revealed by the bar's count or by a
   refusal (security review M1); the old pick order (clean stacks first) is kept as it was */
const eqTainted = it => !!(it && it.poison && it.tasted);
function eqCleanCount(id) { let n = 0; for (const it of (P && P.pack && P.pack.items) || []) if (it.id === id && !eqTainted(it)) n += it.qty || 1; return n; }

if (window.__SF) Object.assign(window.__SF, { EQS, eqRun, eqRunEntry, eqFind, eqInfo, eqDefs, eqEntryFor, eqRefOf, eqPortable, eqCandidates, eqCleanCount, eqDrop: (src, i) => abDropItem(src, i), abChoices });   // tests/keys-smoke/equipslots.py
