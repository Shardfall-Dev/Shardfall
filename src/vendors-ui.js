/* ---------- UOR-4a: player vendors on the client (docs/design/VENDORS.md, docs/server/VENDORS.md) ----------
   Online only (houses stand only in the online world). A vendor contract's bag button places a vendor where you stand, inside a
   house you own or co-own. A vendor is a keeper (counter 'vendor'): tap it or press the interact key beside it to open its window,
   drawn in the game's own carved-wood panel. A buyer sees each good with its price and description and buys it at that price (the
   page sends the price it shows: a changed price never buys). The vendor's owner also sees its gold and wage, stocks goods from the
   backpack with a price and a description, changes a price, takes a good back, gives gold for the wage, collects the takings,
   renames the vendor and dismisses it. Everything is the server's: the window only shows what it sent (combat { k: 'vendor',
   op: 'view' }) and every button is one vendor command. The panel sits where the game's panels sit and never covers the HUD. */
const VND = { view: null, stockSid: null };
const vnGold = n => (Number(n) || 0).toLocaleString('en-GB');
/* the bag: a contract places a vendor where you stand */
function vnBagBtn(it) {
  if (!ONW || !it) return ''; const d = SF.ITEMS[it.id]; return d && d.vendor ? btn('vnplace', 'Place vendor here', { u: it.uid }) : '';
}
ACT.vnplace = d => {
  if (!ONW) return log('Vendors work only in the online world, inside a house.', '#ffb070');
  if (P.ghost) return log('The dead cannot hire.', '#ffb070');
  const it = P.pack.items.find(i => i.uid === +d.u); if (!it || !it.sid) return;
  owSend('vendor', { op: 'place', item: it.sid, x: Math.round(P.x * 1000) / 1000, y: Math.round(P.y * 1000) / 1000 });
};
/* tap or interact: open its window */
function vnOpen(e) {
  if (!ONW) return;
  if (P.ghost) return log('The vendor cannot see you.', '#ffb070');
  if (dist(e, P) > SF_HOUSING.VENDOR.REACH) return log(`Walk up to ${String(e.name || 'the vendor').split(',')[0]}.`);
  P.talkTo = e; VND.view = null; owSend('vendor', { op: 'open', at: e.nid });
}
/* combat { k: 'vendor' }: the window, a sale while you are away, a vendor that quit or left; without op, an event about one in view */
function vnNews(p) {
  if (!p.op) {
    const e = ONW && ONW.remotes.get(p.t); if (!e) return;
    if (typeof p.name === 'string') e.name = p.name;
    if (p.quit) { e.quit = true; if (VND.view && VND.view.nid === p.t) { VND.view.quit = true; if (PANEL === 'vendor') renderPanel(); } }
    return;
  }
  if (p.op === 'view') {
    const e = ONW.remotes.get(p.nid);
    /* a vendor just hired: its window is sent a moment before the vendor itself comes into view. It was dropped, so hiring one opened
       nothing and said nothing (bug hunt 2027-01-01) */
    if (!e) { const tries = (p.tries || 0) + 1, W = ONW; if (tries <= 30) setTimeout(() => { if (ONW === W && ONW) vnNews(Object.assign(p, { tries })); }, 100); return; }
    VND.view = p; P.talkTo = e; if (typeof p.name === 'string') e.name = p.name; e.quit = !!p.quit;
    if (p.msg) log(p.msg, '#e8d8b0');
    if (PANEL !== 'vendor') { openPanel('vendor'); try { snd('ui.open'); } catch (x) { } } else renderPanel();
    return;
  }
  if (p.op === 'sold') { log(p.msg || 'Your vendor made a sale.', '#a0e0a0'); try { snd('loot.coin'); } catch (x) { } vnSold(p); return; }
  if (p.op === 'quit') { log(p.msg || 'Your vendor has quit.', '#ffb070'); return; }
  if (p.op === 'gone') { log(p.msg || 'The vendor leaves.', '#e8d8b0'); if (VND.view && VND.view.id === p.id) { VND.view = null; if (PANEL === 'vendor') closePanel(); } P.talkTo = null; return; }
}
const vnItem = o => Object.assign(SF.newItem(o.itemDef, o.qty), o.props || {});
function vnPanel() {
  const v = VND.view, e = P.talkTo; if (!v || !e || e.nid !== v.nid) return null;
  if (dist(e, P) > SF_HOUSING.VENDOR.REACH + 1) { VND.view = null; P.talkTo = null; return null; }
  const goods = v.goods.map(o => {
    const it = vnItem(o), d = o.desc ? `<span class="note"> · ${esc(o.desc)}</span>` : '';
    const act = v.mine
      ? `<input class="vnp" id="vnp_${esc(o.id)}" type="number" min="1" max="${SF_HOUSING.VENDOR.PRICE_MAX}" step="1" value="${o.price}" style="width:6em" aria-label="Price">${btn('vnprice', 'Set', { s: o.id })}${btn('vntake', 'Take back', { s: o.id })}`
      : (v.quit ? '' : btn('vnbuy', 'Buy', { s: o.id, p: o.price }, 'ac'));
    return `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}${d}</span><span class="pr">${vnGold(o.price)} gold</span>${act}</div>`;
  }).join('') || '<p class="note">Nothing for sale.</p>';
  let h = `<p class="note">${v.quit ? esc(String(v.name).split(',')[0]) + ' has quit and sells nothing.' : 'Hired by ' + esc(v.owner) + '.'}${v.mine ? '' : ' You have ' + vnGold(v.purse) + ' gold with you and in the bank.'}</p>`
    + `<div class="sec">For sale</div>${goods}`;
  if (v.mine) {
    const pack = P.pack.items.filter(i => i.sid && SF.ITEMS[i.id] && !SF_HOUSING.vendorGoodRefusal(i, SF.ITEMS[i.id]));
    const sel = VND.stockSid && pack.some(i => i.sid === VND.stockSid) ? VND.stockSid : null;
    h += `<div class="sec">Wage</div><p class="note">Holds ${vnGold(v.gold)} gold. Wage ${vnGold(v.wage)} gold a day (20, and 1 for every 500 gold of goods on show): paid for ${v.days} day${v.days === 1 ? '' : 's'}. ${v.quit ? '' : 'If the gold runs out, they quit and keep your goods for you.'}</p>`
      + `<div class="row"><input id="vngold" type="number" min="1" step="1" value="" placeholder="gold" style="width:6em" aria-label="Gold">${v.quit ? '' : btn('vngive', 'Give', {})}${btn('vncollect', 'Collect', {})}${btn('vncollect', 'Collect all', { all: 1 })}</div>`;
    if (!v.quit) h += `<div class="sec">Put up for sale (${v.goods.length}/${v.slots})</div>`
      + (pack.length ? pack.map(i => `<div class="row">${rowIcon(i)}<span class="nm">${esc(iname(i))}</span>${btn('vnpick', i.sid === sel ? '✔ Chosen' : 'Choose', { s: i.sid })}</div>`).join('') : '<p class="note">Nothing in your backpack can be sold here.</p>')
      + (sel ? `<div class="row"><input id="vnprice" type="number" min="1" max="${SF_HOUSING.VENDOR.PRICE_MAX}" step="1" placeholder="price" style="width:6em" aria-label="Price"><input id="vndesc" type="text" maxlength="${SF_HOUSING.VENDOR.DESC_MAX}" placeholder="description (optional)" aria-label="Description" style="flex:1">${btn('vnstock', 'Put up', {}, 'ac')}</div>` : '');
    h += `<div class="sec">Vendor</div><div class="row"><input id="vnname" type="text" maxlength="${SF_HOUSING.VENDOR.NAME_MAX}" value="${esc(String(v.name).split(',')[0])}" aria-label="Name" style="flex:1">${btn('vnrename', 'Rename', {})}${btn('vndismiss', 'Dismiss', {})}</div>`
      + '<p class="note">Dismissing gives back every good and all the gold (what does not fit goes to your bank).</p>';
  }
  if (v.away) h += `<div class="sec">Your house</div><div class="row"><span class="nm">You own this house and may send this vendor out of it.</span>${btn('vndismiss', 'Send away', {})}</div>`
    + `<p class="note">The goods and gold go to the bank of ${esc(v.owner)}.</p>`;
  return [String(v.name).split(',')[0] + (v.quit ? ' (closed)' : ', vendor'), h];
}
PANELS.vendor = vnPanel;
/* the hirer's open window after a sale: the good is gone and the gold is there. While something is being typed the window waits for the
   next answer, so a sale never wipes a half-written price */
function vnSold(p) {
  const v = VND.view; if (!v || v.id !== p.id || !p.item) return;
  v.goods = v.goods.filter(g => g.id !== p.item); if (Number.isFinite(p.gold)) v.gold = p.gold;
  const f = document.activeElement; if (PANEL === 'vendor' && !(f && f.tagName === 'INPUT' && f.closest && f.closest('#panel'))) renderPanel();
}
function vnSend(p) { const v = VND.view; if (!v) return; owSend('vendor', Object.assign({ at: v.nid }, p)); }
const vnNum = id => { const el = document.getElementById(id); const n = el ? Math.floor(+el.value) : NaN; return Number.isSafeInteger(n) ? n : NaN; };
ACT.vnbuy = d => { vnSend({ op: 'buy', item: d.s, price: +d.p }); try { snd('loot.coin'); } catch (x) { } };
ACT.vnpick = d => { VND.stockSid = d.s; renderPanel(); };
ACT.vnstock = () => {
  const n = vnNum('vnprice'); if (!SF_HOUSING.vendorPriceOk(n)) return log(`Set a price from 1 to ${vnGold(SF_HOUSING.VENDOR.PRICE_MAX)} gold.`, '#ffb070');
  const el = document.getElementById('vndesc'), desc = el ? SF_HOUSING.vendorDesc(el.value) : '';
  if (!VND.stockSid) return; vnSend(desc ? { op: 'stock', item: VND.stockSid, price: n, desc } : { op: 'stock', item: VND.stockSid, price: n }); VND.stockSid = null;
};
ACT.vnprice = d => { const n = vnNum('vnp_' + d.s); if (!SF_HOUSING.vendorPriceOk(n)) return log(`Set a price from 1 to ${vnGold(SF_HOUSING.VENDOR.PRICE_MAX)} gold.`, '#ffb070'); vnSend({ op: 'price', item: d.s, price: n }); };
ACT.vntake = d => vnSend({ op: 'take', item: d.s });
ACT.vngive = () => { const n = vnNum('vngold'); if (!(n >= 1)) return log('How much gold?', '#ffb070'); vnSend({ op: 'give', qty: n }); try { snd('loot.coin'); } catch (x) { } };
ACT.vncollect = d => { if (d.all) return vnSend({ op: 'collect' }); const n = vnNum('vngold'); if (!(n >= 1)) return log('How much gold?', '#ffb070'); vnSend({ op: 'collect', qty: n }); };
ACT.vnrename = () => { const el = document.getElementById('vnname'), n = el ? SF_HOUSING.vendorName(el.value, '') : ''; if (!n) return; vnSend({ op: 'rename', name: n }); };
ACT.vndismiss = () => { if (!confirmVendorDismiss()) return; vnSend({ op: 'dismiss' }); };
/* a second press within 4 s confirms (no browser dialog: they block the page) */
let vnDismissAt = 0;
function confirmVendorDismiss() { const now = Date.now(); if (now - vnDismissAt < 4000) { vnDismissAt = 0; return true; } vnDismissAt = now; log(`Press ${VND.view && VND.view.mine ? 'Dismiss' : 'Send away'} again to send the vendor away.`, '#ffb070'); return false; }
if (window.__SF) Object.assign(window.__SF, { VND, vnBagBtn, vnOpen, vnNews, vnPanel });
