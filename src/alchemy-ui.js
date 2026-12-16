/* Anniabreen Online potion keg panel (CRAFT-09; docs/design/ALCHEMY.md). The rules are src/alchemy.js (SF.ALCH). Offline these actions
   change the character; online src/online.js intercepts the same buttons (OW_KEG_ACTS) and sends item { op: 'kegfill' | 'kegdraw' }
   instead, so the server decides. */
let KEG_UID = null;   // the open keg's uid
function kegPanel() {
  const K = SF.ALCH, k = P.pack.items.find(i => i.uid === KEG_UID && i.id === K.KEG); if (!k) return null; const u = k.uid, n = K.kegN(k);
  let s = `<p class="note">${n ? esc(K.kegLabel(k)) + ' · ' + n + ' of ' + K.KEG_CAP : 'The keg is empty.'} A keg holds one kind of potion of one quality and one maker. Pouring in gives you the vials back; each potion drawn needs an empty vial.</p>`;
  if (n) { const v = SF.count(P.pack, 'vial'); s += `<div class="row"><span class="nm">Empty vials: ${v}</span>${btn('kdraw', 'Draw 1', { u, q: 1 }, 'ac')}${btn('kdraw', 'Draw 10', { u, q: 10 })}</div>`; }
  const pots = P.pack.items.filter(i => SF.ITEMS[i.id] && SF.ITEMS[i.id].cat === 'potion' && (!n || (i.id === k.pot && (i.quality || 'normal') === (k.pq || 'normal') && (i.maker || null) === (k.pm || null))));
  s += pots.length ? '<p class="note">Pour in:</p>' + pots.map(p => `<div class="row"><span class="nm">${esc(SF.itemName(p))}${p.quality === 'exceptional' ? ' <span class="note">(exceptional)</span>' : ''} × ${p.qty}</span>${btn('kfill', 'Pour', { u, p: p.uid })}</div>`).join('')
    : `<p class="note">${n ? 'You carry no potion that matches the keg.' : 'You carry no potions.'}</p>`;
  return ['Potion keg', s];
}
function kegItemActions(it) { return it.id === SF.ALCH.KEG ? btn('kopen', 'Open', { u: it.uid }) : ''; }
function kegUi() {
  if (PANELS.keg) return;
  Object.assign(PANELS, { keg: kegPanel });
  Object.assign(ACT, {
    kopen: d => { KEG_UID = +d.u; openPanel('keg'); },
    kfill: d => { const r = SF.ALCH.kegFill(P.pack, P.pack.items.find(i => i.uid === +d.u), P.pack.items.find(i => i.uid === +d.p), cap()); log(r.ok ? `You pour ${r.moved} into the keg (${r.n} of ${SF.ALCH.KEG_CAP}).` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { snd('item.drink', { key: 'P' }); save(); } renderPanel(); },
    kdraw: d => { const r = SF.ALCH.kegDraw(P.pack, P.pack.items.find(i => i.uid === +d.u), +d.q || 1, cap()); log(r.ok ? `You draw ${r.moved} ${SF.ITEMS[r.pot].n.toLowerCase()} from the keg (${r.n} left).` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) save(); renderPanel(); } });
}
