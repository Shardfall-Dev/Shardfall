/* Gear sets and restocking (SF_LOADOUT, Asmax 2026-12-23 and 2026-12-26; docs/design/GEAR_SETS.md): the dress and restock helpers
   an old-school player knows from the assistants, built in. One set of rules for the game (src/loadout.js) and the server
   (server/src/world/world.ts): what a saved list may hold, dressing a set and topping up from the bank. Helpers only: one press does
   one of these once; nothing here repeats, waits, attacks, heals or picks a target.
     · a gear set is up to one real item per slot, each by its own id (the server's item id online, the save's uid offline), never
       "a sword like that one". Only what is in the backpack goes on; a piece that is gone, broken, too heavy or not allowed is left
       out and named. Slots the set does not mention keep what they wear.
     · sets do not work within FIGHT seconds of a fight, so armour cannot be swapped in the middle of one.
     · the restock list is up to STOCK_MAX kinds with an amount to carry. At a bank each kind is topped up to its amount from the bank
       box, in the order of the list, as far as the bank and the carrying limit allow. It never puts anything away.
   Pure: no DOM, no network, no clock of its own. SF: the game's rules (src/rules.js + src/equipment.js). */
(function (root, factory) {
  const R = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.SF_LOADOUT = R;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const REF = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[1-9]\d{0,15})$/;
  const L = {
    SETS: 5, MACROS: 8, STEPS: 12, STOCK_MAX: 24, QTY_MAX: 5000, NAME_MAX: 20, FIGHT: 10,
    LINES: { fight: 'Not so soon after a fight: gear sets need 10 seconds of peace.', bank: 'Stand by a banker to restock.', none: 'Your restock list is empty.' },
    empty: () => ({ sets: [null, null, null, null, null], stock: [], macros: [null, null, null, null, null, null, null, null] }),
    refOk: r => typeof r === 'string' && REF.test(r),
    /* what a restock list may name: things that stack and can be traded (reagents, bandages, arrows, food, potions, gold, materials) */
    canStock: (SF, id) => typeof id === 'string' && own(SF.ITEMS, id) && !!SF.ITEMS[id].stack && !!SF.ITEMS[id].trade && !SF.ITEMS[id].nosell,
    name: n => String(n === undefined || n === null ? '' : n).replace(/[^\p{L}\p{N} .,'+&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, L.NAME_MAX).trim(),
    /* what a macro's step may be (src/macros.js, docs/design/MACROS.md): one ordinary action by its id. Never another macro (one press is one
       step), a bar slot (it could hold a macro), walking, a window, or letting a pet go for good */
    canStep: id => typeof id === 'string' && /^(act|spell|tgt|eq):[\w.-]{1,40}$/.test(id) && !/^act:(macro_|ui_|pet_dismiss$)/.test(id),
    /* any saved or received value → a well-formed one; whatever is not understood is dropped. Never throws */
    clean(SF, v) {
      const out = L.empty(); if (!isObj(v)) return out;
      if (Array.isArray(v.sets)) for (let i = 0; i < L.SETS; i++) {
        const s = v.sets[i]; if (!isObj(s) || !isObj(s.it)) continue; const it = {}, seen = new Set();
        for (const slot of SF.EQ.SLOT_IDS) { const p = own(s.it, slot) ? s.it[slot] : null;
          if (Array.isArray(p) && typeof p[0] === 'string' && own(SF.ITEMS, p[0]) && SF.ITEMS[p[0]].slot === slot && L.refOk(p[1]) && !seen.has(p[1])) { seen.add(p[1]); it[slot] = [p[0], p[1]]; } }
        if (Object.keys(it).length) out.sets[i] = { n: L.name(s.n), it };
      }
      if (Array.isArray(v.stock)) { const seen = new Set(); for (const r of v.stock.slice(0, 200)) {
        if (out.stock.length >= L.STOCK_MAX) break;
        if (!Array.isArray(r) || !L.canStock(SF, r[0]) || seen.has(r[0]) || !Number.isSafeInteger(r[1]) || r[1] < 1) continue;
        seen.add(r[0]); out.stock.push([r[0], Math.min(L.QTY_MAX, r[1])]); } }
      if (Array.isArray(v.macros)) for (let i = 0; i < L.MACROS; i++) { const m = v.macros[i]; if (!isObj(m) || !Array.isArray(m.s)) continue; const s = m.s.slice(0, L.STEPS).filter(L.canStep); if (s.length) out.macros[i] = { n: L.name(m.n), s }; }
      return out;
    },
    fighting: (lastCombat, now) => now - lastCombat < L.FIGHT,
    /* put a set on. items: the pieces themselves, found by the caller in this character's own things (null: not there). Each piece is
       one equipItem, with every check of dressing by hand and all or nothing by itself. may(it, slot): a further refusal or null (the
       server's sworn gear). Returns { on: [item], worn, gone, refused: [{ item, why }] } */
    dress(SF, ch, items, may) {
      const EQ = SF.EQ, out = { on: [], worn: 0, gone: 0, refused: [] };
      for (const it of items) {
        if (!it) { out.gone++; continue; }
        const slot = SF.ITEMS[it.id] && SF.ITEMS[it.id].slot;
        if (slot && ch.equip[slot] === it) { out.worn++; continue; }
        if (!ch.pack.items.includes(it)) { out.gone++; continue; }
        const no = EQ.broken && EQ.broken(it) ? 'it is broken' : may ? may(it, slot) : null;
        const r = no ? { ok: false, reason: no } : EQ.equipItem(ch, { uid: it.uid, slot });
        if (r.ok) out.on.push(it); else out.refused.push({ item: it, why: String(r.reason || 'not possible').replace(/\.$/, '') });
      }
      return out;
    },
    dressLine(SF, name, r) {
      const nm = it => SF.ITEMS[it.id].n, parts = [];
      if (r.on.length) parts.push(r.on.length === 1 ? 'You put on ' + (name ? name + ': ' : '') + nm(r.on[0]).toLowerCase() + '.' : 'You put on ' + (name || 'your gear') + ': ' + r.on.length + ' pieces.');
      else if (r.worn && !r.refused.length && !r.gone) parts.push('You already wear ' + (name || 'that') + '.');
      for (const x of r.refused) parts.push(nm(x.item) + ' stays in your backpack: ' + x.why + '.');
      if (r.gone) parts.push(r.gone === 1 ? 'One piece is not in your backpack.' : r.gone + ' pieces are not in your backpack.');
      return parts.join(' ') || 'Nothing to put on.';
    },
    /* a stack you know is tainted (poisoned and tasted) is neither counted nor taken; an untasted one is not given away */
    tainted: it => !!(it && it.poison && it.tasted),
    carried: (ch, id) => ch.pack.items.reduce((n, it) => n + (it.id === id && !L.tainted(it) ? it.qty : 0), 0),
    /* top the backpack up from the bank box. Every move is SF.transfer: units are conserved, the carrying limit holds.
       Returns { got: [[id, n]], short: [[id, n, 'bank' | 'heavy']], full: true when nothing was wanted } */
    restock(SF, ch, list) {
      const out = { got: [], short: [], full: true };
      for (const [id, want] of list) {
        if (!L.canStock(SF, id)) continue; let need = want - L.carried(ch, id), n = 0, heavy = false; if (need <= 0) continue; out.full = false;
        for (const it of ch.bank.items.filter(i => i.id === id && !L.tainted(i))) {
          if (need <= 0) break; const cap = SF.EQ.capFor(ch), ask = Math.min(need, it.qty), q = Math.min(ask, SF.fitQty(ch.pack, it, cap)); if (q < ask) heavy = true; if (q < 1) continue;
          const r = SF.transfer(ch.bank, ch.pack, it.uid, q, { cap }); if (!r.ok) { heavy = true; continue; }
          n += q; need -= q;
        }
        if (n) out.got.push([id, n]); if (need > 0) out.short.push([id, need, heavy ? 'heavy' : 'bank']);
      }
      return out;
    },
    restockLine(SF, r) {
      if (r.full) return 'You already carry everything on your restock list.';
      const say = (id, n) => n + ' ' + SF.ITEMS[id].n.toLowerCase(), some = a => a.length > 5 ? a.slice(0, 5).join(', ') + ' and ' + (a.length - 5) + ' more' : a.join(', ');
      const heavy = r.short.filter(x => x[2] === 'heavy').map(x => say(x[0], x[1])), none = r.short.filter(x => x[2] === 'bank').map(x => say(x[0], x[1])), parts = [];
      parts.push(r.got.length ? 'Restocked: ' + some(r.got.map(x => say(x[0], x[1]))) + '.' : 'Nothing restocked.');
      if (heavy.length) parts.push('Too heavy to carry: ' + some(heavy) + '.');
      if (none.length) parts.push('Not in your bank: ' + some(none) + '.');
      return parts.join(' ');
    },
  };
  return L;
});
