/* Shardfall work orders: the Orders tab of a crafting keeper's shop panel (SBX-3; docs/design/WORK_ORDERS.md). The rules are
   src/workorders.js (SF.WORK). Offline the hour's offer is worked out here from the same rules, the hour taken is kept in the save's
   cx bag (P.cx.wo, one slot number per craft) and the keeper pays out of its market purse (src/market.js). Online src/online.js sends
   the same two buttons as counter { op: 'order', act: 'take' | 'fill' } and the server decides the offer, the hand-in and the pay. */
const WOUI = { msg: '' };
const woOnline = () => typeof ONW !== 'undefined' && !!ONW && !!ONW.economy;
if (SF.WORK) SF.WORK.payMax = () => woOnline() || typeof SIM === 'undefined' || !SIM.MKT_CFG ? SF.WORK.PAY_MAX : Math.min(SF.WORK.PAY_MAX, SIM.MKT_CFG.purse);   // alone, a keeper's purse never holds more than this: a dearer order would wait for ever
const woCraft = n => n && SF.WORK ? SF.WORK.craftOf(n.role) : null;
const woSkill = c => SF.sv(P, SF.WORK.CRAFTS[c].skill);
const woOffer = c => SF.WORK.offer(P.name || 'you', c, woSkill(c), Date.now());
const woTaken = c => P.cx && P.cx.wo ? P.cx.wo[c] : undefined;
const woOrders = () => P.pack.items.filter(it => it.id === 'work_order');
/* the tab: the hour's work, then the orders in your pack */
function woRows(n) {
  const c = woCraft(n); if (!c) return ''; const W = SF.WORK, now = Date.now();
  const oc = woOnline() && ONW.counter && ONW.counter.nid === n.nid ? ONW.counter : null, v = oc ? (oc.orders || {}) : null;
  const offer = v ? v.offer || null : woOffer(c), why = v ? v.why || null : W.takeRefusal(offer, woTaken(c), now);
  let h = WOUI.msg ? `<p class="note" style="color:#ffe08a">${esc(WOUI.msg)}</p>` : '';
  h += `<div class="sec">This hour's work</div>`;
  if (why) h += `<p class="note">${esc(why)}</p>`;
  else if (offer) h += `<div class="row">${rowIcon({ id: 'work_order' })}<span class="nm">${esc(offer.name)}<br><small>${offer.lines.length > 1 ? esc(offer.lines.map(l => SF.ITEMS[l.i].n).join(', ')) + ' · ' : ''}${offer.x ? 'exceptional pieces · ' : ''}pays ${offer.pay} gold and a reward</small></span>${btn('wotake', 'Take')}</div>`;
  const mine = woOrders();
  h += `<div class="sec">Your orders</div>`;
  if (!mine.length) h += `<p class="note">You carry no work order. Fill one with pieces you craft yourself (or buy from a crafter): unworn, plain, of the quality and metal or wood it asks for.</p>`;
  for (const it of mine) {
    const o = W.read(it); if (!o) { h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(SF.itemName(it))}</span></div>`; continue; }
    const here = o.c === c, lines = o.lines.map(l => `${esc(SF.ITEMS[l.i].n)} ${l.h}/${o.q}`).join(' · ');
    h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(W.title(o))}<br><small>${lines} · pays ${W.pay(o)} gold${here ? '' : ` · take it to a ${W.CRAFTS[o.c].n.toLowerCase()}`}</small></span>${here ? btn('wofill', W.done(o) ? 'Turn in' : 'Hand in', { u: it.uid }) : ''}</div>`;
  }
  const purse = oc ? oc.purse : (typeof mktPurse === 'function' ? mktPurse(n) : null);
  if (purse !== null && purse !== undefined) h += `<p class="note">The keeper's purse holds ${purse} gold today; a finished order is paid from it.</p>`;
  return h;
}
function woAt() { const n = P.talkTo; if (!n || n.gone || dist(n, P) > 4 || P.ghost) { log('You are too far away.', '#ffb070'); return null; } return n; }
/* offline: take the hour's order */
function woTake() {
  const n = woAt(), c = woCraft(n); if (!c) return; const W = SF.WORK, o = woOffer(c), why = W.takeRefusal(o, woTaken(c), Date.now());
  if (why) { WOUI.msg = why; say(n, why); return; }
  const r = W.take(P.pack, o, cap()); if (!r.ok) { WOUI.msg = r.reason; return log(r.reason, '#ffb070'); }
  P.cx = P.cx || {}; P.cx.wo = P.cx.wo || {}; P.cx.wo[c] = o.slot; WOUI.msg = '';
  say(n, W.LINES.take); log(`${n.name.split(',')[0]} hands you a work order: ${o.name}.`, '#7ee08a'); try { snd('ui.page'); } catch (e) { } save();
}
/* offline: hand in what fits (and, when the order is complete, turn it in for the pay and a reward) */
function woFill(d) {
  const n = woAt(), c = woCraft(n); if (!c) return; const W = SF.WORK, it = findU(P.pack, d.u); if (!it) return;
  const purse = typeof mktPurse === 'function' ? mktPurse(n) : null;
  const r = W.handIn(P.pack, it, c, purse, R, cap()); if (!r.ok) { WOUI.msg = r.reason; say(n, r.reason); return log(r.reason, '#ffb070'); }
  if (r.paid && purse !== null && typeof mktShop === 'function') mktShop(n).g = Math.max(0, mktShop(n).g - r.gold);
  const line = r.paid ? W.LINES.paid : r.short ? W.LINES.short : W.LINES.part; say(n, line); WOUI.msg = '';
  if (r.handed.length) log(`You hand over ${r.handed.length} piece${r.handed.length === 1 ? '' : 's'}.`, '#b6a68a');
  if (r.paid) { log(`${n.name.split(',')[0]} pays ${r.gold} gold and gives you ${W.rewardName(r.reward)}.`, '#7ee08a'); try { snd('loot.coin'); } catch (e) { } }
  else if (r.short) log(line, '#ffb070');
  save();
}
