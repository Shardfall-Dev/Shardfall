/* ---------- gear sets and restocking (Asmax 2026-12-23 / 12-26; docs/design/GEAR_SETS.md) ----------
   The dress and restock helpers an old-school player knows from the assistants, as part of the game. A gear set is a list of your own
   real pieces: one press puts on the ones that are in your backpack and names what it left out. The restock list is an amount to carry
   of each thing; one press beside a banker tops the backpack up. The rules are shared/loadout.js (SF_LOADOUT), the same for this page
   and the server. Offline they run here; online the page only asks (item { op: 'dress' }, counter { op: 'restock' }) and the server
   checks every piece and every unit, then answers combat { k: 'kit' }.
   The lists are P.kit (saved with the character; online the server keeps them, kitSync). Actions act:set_1 .. act:set_5, act:restock and
   the window ui:kit are ordinary entries of the action catalogue, so a key, a mouse button, a bar slot, a controller position and a
   phone button all run them, and Quick Bind finds them under the window's own buttons. Nothing here repeats by itself. */
const KITUI = { sure: null, last: null, holdT: 0, quiet: 0, asked: null };
const KIT_CATS = ['medic', 'ammo', 'reagent', 'potion', 'food'];   // what "add what I carry" takes: what a fight or a trip uses up
const KIT_BASICS = ['bandage', 'arrow', 'bolt'];   // always on offer, even with none in the backpack or the bank
function kitOf() { if (!P) return SF_LOADOUT.empty(); if (!P.kit || !Array.isArray(P.kit.sets) || !Array.isArray(P.kit.stock) || !Array.isArray(P.kit.macros)) P.kit = SF_LOADOUT.clean(SF, P.kit); return P.kit; }
const kitName = i => { const s = kitOf().sets[i]; return s && s.n ? s.n : 'Gear set ' + (i + 1); };
const kitLess = () => !!(typeof ONW !== 'undefined' && ONW && !ONW.kit);   // online on a server without the helpers
/* a list changed: the catalogue's names and the bar's pictures follow, and it is kept (offline the save, online kitSync within a second) */
function kitChanged() { ACTC.list = null; if (typeof ABX !== 'undefined') ABX.sig = []; if (!ONW) { try { save(); } catch (_) { } } renderPanel(); refreshHud(); }
const kitLow = it => eqName(it).toLowerCase();
/* the pieces of a set and where each is now */
function kitPieces(s) { return Object.entries(s.it).map(([slot, [id, ref]]) => { const f = eqFind(ref); return { slot, id, ref, it: f.it && f.it.id === id ? f.it : null, where: f.it && f.it.id === id ? f.where : null }; }); }
const kitWhere = p => p.where === 'bank' ? 'in your bank' : p.where === 'remains' ? 'with your remains' : 'no longer with you';
function kitWear(i) {
  const s = kitOf().sets[i]; if (!s) return log('Gear set ' + (i + 1) + ' is empty. Open Gear sets and press Save what I wear.', '#ffb070');
  if (P.ghost) return log('Ghosts cannot handle equipment.', '#ffb070'); if (kitLess()) return actNoOnline('Gear sets');
  if (!ONW && SF_LOADOUT.fighting(P.lastCombat || -99, GT)) return log(SF_LOADOUT.LINES.fight, '#ffb070');
  const all = kitPieces(s), have = all.filter(p => p.where === 'pack'), lost = all.filter(p => p.where !== 'pack' && p.where !== 'equip');
  const miss = () => { if (lost.length) log('Left out: ' + lost.map(p => (p.it ? kitLow(p.it) : eqDefName(p.id).toLowerCase()) + ' (' + kitWhere(p) + ')').join(', ') + '.', '#ffb070'); };
  if (!have.length) { if (all.length > lost.length) log('You already wear ' + (lost.length ? 'the rest of ' : '') + kitName(i) + '.'); return miss(); }
  if (ONW) { KITUI.asked = i; if (owItemCmd('dress', { items: have.map(p => p.ref) })) miss(); return; }
  const r = SF_LOADOUT.dress(SF, P, have.map(p => p.it));
  if (r.on.length) { try { snd('item.equip'); } catch (_) { } if (r.on.some(it => SF.ITEMS[it.id].slot === 'weapon')) weaponChanged(); eqChanged(); save(); }
  log(SF_LOADOUT.dressLine(SF, kitName(i), r), r.on.length ? '#ffe08a' : '#ffb070'); miss(); renderPanel(); refreshHud();
}
/* what you wear now becomes set i; taking the place of another set, and clearing one, ask once more */
function kitSure(k, line) { if (KITUI.sure && KITUI.sure.k === k && GT < KITUI.sure.until) { KITUI.sure = null; return true; } KITUI.sure = { k, until: GT + 4 }; log(line, '#ffb070'); renderPanel(); return false; }
const kitAsked = k => !!(KITUI.sure && KITUI.sure.k === k && GT < KITUI.sure.until);
function kitStore(i) {
  const it = {}; for (const slot of SF.EQ.SLOT_IDS) { const w = P.equip[slot], ref = w && eqRefOf(w); if (ref) it[slot] = [w.id, ref]; }
  if (!Object.keys(it).length) return log('You are not wearing anything to save.', '#ffb070');
  const old = kitOf().sets[i]; if (old && !kitSure('save' + i, 'Press again to replace ' + kitName(i) + ' with what you wear now.')) return;
  kitOf().sets[i] = { n: old ? old.n : '', it }; log(kitName(i) + ' saved: ' + Object.keys(it).length + (Object.keys(it).length === 1 ? ' piece.' : ' pieces.'), '#ffe08a'); kitChanged();
}
function kitClear(i) { if (!kitOf().sets[i] || !kitSure('clear' + i, 'Press again to clear ' + kitName(i) + '. Your gear stays where it is.')) return; const n = kitName(i); kitOf().sets[i] = null; log(n + ' cleared.'); kitChanged(); }
/* the nearest banker you can use right now (or a camp's strongbox), without its window being open */
function kitBanker() {
  if (!P) return null; let best = null, bd = 4;
  if (ONW) { for (const e of ONW.remotes.values()) if (e.kind === 'npc' && e.counter === 'bank' && !e.gone && dist(e, P) <= bd) { best = e; bd = dist(e, P); } return best; }
  for (const e of ents) if (e.kind === 'npc' && MERCHANT_ROLES[e.role] && npcAvail(e) && dist(e, P) <= bd) { best = e; bd = dist(e, P); } return best;
}
function kitRestock() {
  if (P.ghost) return log('The keeper cannot see you.', '#ffb070'); if (kitLess()) return actNoOnline('Restocking');
  const stock = kitOf().stock; if (!stock.length) return log(SF_LOADOUT.LINES.none + ' Open Gear sets and restock to fill it.', '#ffb070');
  const n = kitBanker(); if (!n) return log(SF_LOADOUT.LINES.bank, '#ffb070');
  if (ONW) { if (PANEL !== 'bank') KITUI.quiet = performance.now() + 3000; return void owSend('counter', { op: 'restock', at: n.nid, stock }); }
  const r = SF_LOADOUT.restock(SF, P, stock);
  if (r.got.length) { questEvent({ type: 'trade', op: 'withdraw' }); try { snd('loot.rummage'); } catch (_) { } save(); }
  log(SF_LOADOUT.restockLine(SF, r), r.got.length || r.full ? '#ffe08a' : '#ffb070'); renderPanel(); refreshHud();
}
/* ---- the restock list ---- */
const kitCarry = id => SF_LOADOUT.carried(P, id);
const kitBank = id => P.bank.items.reduce((n, it) => n + (it.id === id && !SF_LOADOUT.tainted(it) ? it.qty : 0), 0);
function kitOffers() {   // what can still be put on the list: the basics and whatever stacks in the backpack or the bank
  const have = new Set(kitOf().stock.map(r => r[0])), ids = new Set(KIT_BASICS); for (const it of [...P.pack.items, ...P.bank.items]) ids.add(it.id);
  return [...ids].filter(id => !have.has(id) && SF_LOADOUT.canStock(SF, id)).sort((a, b) => SF.ITEMS[a].n.localeCompare(SF.ITEMS[b].n));
}
const kitQty = v => Math.max(1, Math.min(SF_LOADOUT.QTY_MAX, Math.floor(+v) || 1));
const kitStep = n => n < 10 ? 1 : n < 100 ? 10 : 50;   // + and − : small steps for small amounts, so a phone or a controller can set them
const kitFull = () => { if (kitOf().stock.length < SF_LOADOUT.STOCK_MAX) return false; log('Your restock list is full (' + SF_LOADOUT.STOCK_MAX + ' kinds).', '#ffb070'); return true; };
Object.assign(ACT, {
  kitopen: () => { if (PANEL === 'kit') return closePanel(); uiOpen('kit'); },
  kitwear: d => inputRun('act:set_' + (+d.i + 1), 'window'), kitstore: d => kitStore(+d.i), kitclear: d => kitClear(+d.i), kitrestock: () => inputRun('act:restock', 'window'),
  kitstep: d => { const r = kitOf().stock.find(x => x[0] === d.id); if (!r) return; const down = +d.d < 0; r[1] = kitQty(down ? r[1] - kitStep(r[1] - 1) : r[1] + kitStep(r[1])); KITUI.holdT = 0; kitChanged(); },
  kitdrop: d => { const k = kitOf(); k.stock = k.stock.filter(x => x[0] !== d.id); kitChanged(); },
  kitadd: () => { const s = document.getElementById('kitpick'), q = document.getElementById('kitqty'); if (!s || !SF_LOADOUT.canStock(SF, s.value) || kitFull() || kitOf().stock.some(r => r[0] === s.value)) return; kitOf().stock.push([s.value, kitQty(q ? q.value : 1)]); kitChanged(); },
  kitcarry: () => { let n = 0; for (const it of P.pack.items) { const id = it.id; if (!KIT_CATS.includes(SF.ITEMS[id].cat) || !SF_LOADOUT.canStock(SF, id) || kitOf().stock.some(r => r[0] === id)) continue; const q = kitCarry(id); if (!q) continue; if (kitFull()) break; kitOf().stock.push([id, kitQty(q)]); n++; }
    log(n ? n + (n === 1 ? ' kind' : ' kinds') + ' added to your restock list, with the amounts you carry now.' : 'Nothing new to add: bandages, reagents, arrows, potions and food in your backpack are added with this.'); if (n) kitChanged(); },
});
/* a name or an amount typed in the window: kept at once, drawn again a moment later, so the press that left the field still lands */
document.addEventListener('change', e => {
  const t = e.target; if (!P || PANEL !== 'kit' || !t || !t.dataset) return;
  if (t.dataset.kitname !== undefined) { const s = kitOf().sets[+t.dataset.kitname]; if (!s) return; s.n = SF_LOADOUT.name(t.value); t.value = s.n; }
  else if (t.dataset.kitamt !== undefined) { const r = kitOf().stock.find(x => x[0] === t.dataset.kitamt); if (!r) return; r[1] = kitQty(t.value); t.value = r[1]; }
  else return;
  kitHold();
});
function kitHold() { KITUI.holdT = performance.now() + 400; kitChanged(); setTimeout(() => { if ((PANEL === 'kit' || PANEL === 'macros') && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#panel') && document.activeElement.matches('input,select'))) renderPanel(); }, 450); }
function kitCss() {
  if (document.getElementById('kitcss')) return; const st = document.createElement('style'); st.id = 'kitcss';
  st.textContent = `.kitset{border:1px solid rgba(142,112,64,.55);border-radius:6px;padding:7px;margin:6px 0;background:rgba(0,0,0,.14)}
.kitset .kth{display:flex;gap:6px;align-items:center}.kitset .kth b{min-width:16px;text-align:center}.kitset .kth input{flex:1;min-width:0;min-height:34px}
.kitset .ktp{display:flex;flex-wrap:wrap;gap:3px;margin:6px 0}.kitset .ktp span{position:relative;display:inline-flex;width:32px;height:32px;border:1px solid rgba(142,112,64,.4);border-radius:4px;align-items:center;justify-content:center;overflow:hidden}
.kitset .ktp span.on{border-color:#a8d06a}.kitset .ktp span.off{opacity:.38;border-style:dashed}.kitset .ktb{display:flex;flex-wrap:wrap;gap:5px}.kitset .ktb .btn{flex:1 1 auto;min-height:38px}
.kitrow{display:flex;align-items:center;gap:5px;min-height:40px}.kitrow .nm{flex:1;min-width:0;line-height:1.15}.kitrow .nm .note{display:block}.kitrow input{width:4.6em;text-align:right;min-height:34px}.kitrow .btn{min-width:34px;min-height:34px}
.kitadd{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.kitadd select{flex:1 1 140px;min-width:0;min-height:36px}.kitadd input{width:5em;min-height:36px}
.mactabs{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.mactabs .btn{min-height:36px;min-width:36px}.mactabs .none{opacity:.6}.kitrow.next{background:rgba(168,208,106,.16);border-radius:4px}.kitrow>b{min-width:18px;text-align:center}
#macrec{position:fixed;z-index:30;left:50%;top:calc(env(safe-area-inset-top) + 8px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:calc(100vw - 16px);padding:5px 8px;color:#efe2c4;background:rgba(43,16,12,.95);border:1px solid #c0644c;border-radius:7px;font:13px var(--wsans,sans-serif)}#macrec[hidden]{display:none}#macrec b{color:#ff9a7a;white-space:nowrap}#macrec span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#macrec .btn{min-height:36px}`;
  document.head.appendChild(st);
}
/* the two windows of saved things, one press apart */
const kitTabs = on => `<div class="tabs">${btn('open', 'Gear sets and restock', { p: 'kit' }, on === 'kit' ? 'ac' : '')}${btn('open', 'Macros', { p: 'macros' }, on === 'macros' ? 'ac' : '')}</div>`;
function kitSetHtml(i) {
  const s = kitOf().sets[i]; if (!s) return `<div class="kitset"><div class="kth"><b>${i + 1}</b><span class="note" style="flex:1">Empty</span>${btn('kitstore', 'Save what I wear', { i })}</div></div>`;
  const ps = kitPieces(s), off = ps.filter(p => p.where !== 'pack' && p.where !== 'equip').length, key = pwKey('act:set_' + (i + 1));
  const icons = ps.map(p => { const c = p.where === 'equip' ? 'on' : p.where === 'pack' ? '' : 'off', t = (p.it ? eqName(p.it) : eqDefName(p.id)) + (p.where === 'equip' ? ': worn' : p.where === 'pack' ? ': in your backpack' : ': ' + kitWhere(p)); return `<span class="${c}" role="img" title="${esc(t)}" aria-label="${esc(t)}">${bagIcon(p.it || { id: p.id }, 28)}</span>`; }).join('');
  return `<div class="kitset"><div class="kth"><b>${i + 1}</b><input data-kitname="${i}" maxlength="${SF_LOADOUT.NAME_MAX}" value="${esc(s.n)}" placeholder="Gear set ${i + 1}" autocomplete="off" aria-label="Name of gear set ${i + 1}"></div><div class="ktp">${icons}</div>`
    + (off ? `<p class="note">${off === 1 ? 'One piece is' : off + ' pieces are'} not with you and will be left out.</p>` : '')
    + `<div class="ktb"><button class="btn sm ac" data-a="kitwear" data-i="${i}" data-qbid="act:set_${i + 1}">Put on${key ? ' (' + esc(key) + ')' : ''}</button>${btn('assign', 'Slot', { k: 'act', id: 'set_' + (i + 1) })}${btn('kitstore', kitAsked('save' + i) ? 'Sure?' : 'Save what I wear', { i })}${btn('kitclear', kitAsked('clear' + i) ? 'Sure?' : 'Clear', { i })}</div></div>`;
}
function kitStockRow([id, want]) {
  const have = kitCarry(id), bank = kitBank(id), n = SF.ITEMS[id].n;
  return `<div class="kitrow">${bagIcon({ id }, 26)}<span class="nm">${esc(n)}<span class="note">you carry ${have}, bank ${bank}</span></span>${btn('kitstep', '−', { id, d: -1 })}<input data-kitamt="${id}" type="number" inputmode="numeric" min="1" max="${SF_LOADOUT.QTY_MAX}" step="1" value="${want}" aria-label="How many ${esc(n)} to carry">${btn('kitstep', '+', { id, d: 1 })}${btn('kitdrop', '×', { id })}</div>`;
}
PANELS.kit = () => {
  kitCss(); if (kitLess()) return ['Gear sets and restock', '<p class="note">Gear sets and restocking are not available on this server yet.</p>'];
  if (KITUI.last && performance.now() < KITUI.holdT) return KITUI.last;
  const st = kitOf().stock, offers = kitOffers(), key = pwKey('act:restock');
  let h = kitTabs('kit') + '<p class="note">A gear set remembers the exact pieces you wear. Put them on again with one press; they have to be in your backpack. Sets do not work within 10 seconds of a fight.</p>' + kitOf().sets.map((_, i) => kitSetHtml(i)).join('');
  h += `<div class="sec">Restock from the bank</div><p class="note">How much of each thing you want to carry. Beside a banker, one press tops your backpack up from your bank, as far as you can carry it.</p>`;
  h += st.map(kitStockRow).join('') || '<p class="note">Nothing on the list yet.</p>';
  if (offers.length) h += `<div class="kitadd"><select id="kitpick" aria-label="What to add">${offers.map(id => `<option value="${id}">${esc(SF.ITEMS[id].n)}</option>`).join('')}</select><input id="kitqty" type="number" inputmode="numeric" min="1" max="${SF_LOADOUT.QTY_MAX}" step="1" value="50" aria-label="How many">${btn('kitadd', 'Add')}</div>`;
  h += `<p>${btn('kitcarry', 'Add what I carry')} <button class="btn sm ac" data-a="kitrestock" data-qbid="act:restock">Restock now${key ? ' (' + esc(key) + ')' : ''}</button> ${btn('assign', 'Slot', { k: 'act', id: 'restock' })}</p><p class="note">Give any of these a key with Bind keys: hover the button and press the key.</p>`;
  return KITUI.last = ['Gear sets and restock', h];
};
/* the ways in: the bank window restocks, the backpack and the character window open the lists */
{ const bankP = PANELS.bank; PANELS.bank = () => { const r = bankP(); if (!r || kitLess()) return r; const n = kitOf().stock.length;
  return [r[0], `<div class="row"><span class="nm">Restock <span class="note">${n ? n + (n === 1 ? ' kind' : ' kinds') + ' on your list' : 'your list is empty'}</span></span>${n ? '<button class="btn sm ac" data-a="kitrestock" data-qbid="act:restock">Restock</button>' : ''}${btn('kitopen', n ? 'Edit list' : 'Make a list')}</div>` + r[1], ...r.slice(2)]; }; }
/* in the backpack's own row of tools: a line of its own made the window taller, and at 1280x800 the character window then no longer fitted beside it */
{ const bagP = PANELS.bag; PANELS.bag = () => { const r = bagP(); return r && !kitLess() ? [r[0], r[1].replace(/(<div class="bagtools">[\s\S]*?)<\/div>/, '$1<button class="btn sm" data-a="kitopen" data-qbid="ui:kit" title="Gear sets and restock" aria-label="Gear sets and restock">Sets</button></div>'), ...r.slice(2)] : r; }; }
/* ---- the catalogue: keys, bar slots, controller positions and the phone's buttons all read it ---- */
ACT_WIN.push(['kit', 'Gear sets and restock', 'Equipment']); KB_WIN.push(['ui:kit', 'Gear sets and restock', null]); KB_CAT_OF['ui:kit'] = 'Equipment'; KB_UIOPEN['ui:kit'] = 'kit';
{ const base = actBuild; actBuild = function () {   // eslint-disable-line no-func-assign
  base();
  for (let i = 0; i < SF_LOADOUT.SETS; i++) { const s = kitOf().sets[i];
    actAdd({ id: 'act:set_' + (i + 1), n: 'Gear set ' + (i + 1) + (s && s.n ? ': ' + s.n : ''), cat: 'Equipment', tgt: 'none', kind: 'direct', desc: 'Put on the saved pieces that are in your backpack. Not within 10 seconds of a fight.', icon: { item: kitFace(i) }, bar: { k: 'act', id: 'set_' + (i + 1) }, own: true,
      avail: () => kitLess() ? 'Not available on this server.' : kitOf().sets[i] ? '' : 'Empty: save what you wear in Gear sets.', run: () => kitWear(i) }); }
  actAdd({ id: 'act:restock', n: 'Restock from the bank', cat: 'Consumables', tgt: 'a banker beside you', kind: 'contextual', desc: 'Top your backpack up from the bank to the amounts on your restock list.', icon: { item: 'bandage' }, bar: { k: 'act', id: 'restock' }, own: true,
    avail: () => kitLess() ? 'Not available on this server.' : !kitOf().stock.length ? 'Your restock list is empty.' : kitBanker() ? '' : 'Needs a banker beside you.', run: () => kitRestock() });
  return ACTC.list;
}; }
/* a set's picture: the piece that tells sets apart best */
function kitFace(i) { const s = kitOf().sets[i]; if (s) for (const slot of ['weapon', 'chest', 'robe', 'shield', ...Object.keys(s.it)]) if (s.it[slot]) return s.it[slot][0]; return 'ringmail_tunic'; }
for (let i = 1; i <= SF_LOADOUT.SETS; i++) AB_ACT_MARK['set_' + i] = `<span class="abbd">${i}</span>`;
AB_ACT_MARK.restock = '<span class="abbd">+</span>';
/* ---- online ---- */
/* the lists go to the server when they changed (beside the hotbar, once a second); it cleans them and keeps them with the character */
const kitWire = () => ({ sets: kitOf().sets, stock: kitOf().stock, macros: kitOf().macros });
function kitSync() { if (!ONW || !ONW.kit) return; const j = JSON.stringify(kitWire()); if (j !== ONW.kitSent && owSend('kit', kitWire())) ONW.kitSent = j; }
{ const base = owHotbarSync; owHotbarSync = function () { base.apply(this, arguments); kitSync(); }; }   // eslint-disable-line no-func-assign
/* combat { k: 'kit' }: what the server did with a press */
function kitNews(p) {
  if (p.op === 'dress') {
    const byId = sid => [...P.pack.items, ...Object.values(P.equip)].find(it => it && it.sid === sid), name = KITUI.asked === null ? '' : kitName(KITUI.asked); KITUI.asked = null;
    const r = { on: (p.on || []).map(byId).filter(Boolean), worn: p.worn | 0, gone: p.gone | 0, refused: (p.refused || []).map(x => ({ item: byId(x[0]), why: String(x[1]) })).filter(x => x.item) };
    log(SF_LOADOUT.dressLine(SF, name, r), r.on.length ? '#ffe08a' : '#ffb070'); if (r.on.length) { try { snd('item.equip'); } catch (_) { } } return;
  }
  if (p.op === 'restock') {
    const ok = r => Array.isArray(r) && SF.ITEMS[r[0]], r = { got: (p.got || []).filter(ok), short: (p.short || []).filter(ok), full: !!p.full }; if (!r.got.length) KITUI.quiet = 0;
    log(SF_LOADOUT.restockLine(SF, r), r.got.length || r.full ? '#ffe08a' : '#ffb070'); if (r.got.length) { try { snd('loot.rummage'); } catch (_) { } }
  }
}
/* the bank's contents after a restock pressed away from the bank window: taken in, the window stays shut */
const kitQuiet = () => { const q = performance.now() < KITUI.quiet && PANEL !== 'bank'; KITUI.quiet = 0; return q; };
if (window.__SF) Object.assign(window.__SF, { KITUI, kitOf, kitWear, kitRestock, kitBanker, kitSync, kitNews, kitPieces, kitChanged });   // tests/keys-smoke/loadout.py
