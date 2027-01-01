// SBX-3 crafting work orders, offline: an armourer's Orders tab offers the hour's order, taking it puts a work order in the pack (once an
// hour), pieces a crafter made are handed in and the finished order is paid out of the keeper's purse with a reward item.
(() => {
  const S = window.__SF, P = S.P, SF = S.SF, W = SF.WORK, out = {};
  const click = (a, sel) => { const b = document.querySelector(`#panel [data-a="${a}"]${sel || ''}`); if (b) b.click(); return !!b; };
  const html = () => document.getElementById('panel').innerHTML;
  P.skills.blacksmithy.v = 900;
  const k = S.ents.find(e => e.kind === 'npc' && e.role === 'armourer' && !e.gone); out.keeper = !!k;
  P.x = k.x + .8; P.y = k.y + .8; P.talkTo = k;
  S.openPanel('shop'); out.tab = !!document.querySelector('#panel [data-a="tab"][data-t="orders"]');
  click('tab', '[data-t="orders"]'); out.offerShown = /This hour's work/.test(html()) && !!document.querySelector('#panel [data-a="wotake"]');
  out.take = click('wotake'); const it = P.pack.items.find(i => i.id === 'work_order'); out.order = !!(it && W.read(it));
  out.saved = !!(P.cx && P.cx.wo && P.cx.wo.smith === W.slot(Date.now()));
  out.onceAnHour = !document.querySelector('#panel [data-a="wotake"]') && /this hour's work/.test(html());
  const o = W.read(it);
  for (const l of o.lines) for (let i = 0; i < o.q; i++) SF.addItem(P.pack, Object.assign(SF.newItem(l.i, 1, { quality: o.x ? 'exceptional' : 'normal', origin: 'crafted', creatorName: 'Tess', omax: 100, maxc: 100, cond: 100 }), o.m ? { material: o.m } : {}));
  SF.addItem(P.pack, SF.newItem(o.lines[0].i, 1, { origin: 'npc', quality: 'normal', maxc: 100, cond: 100 }));   // a bought piece: never counts
  const g0 = SF.count(P.pack, 'gold'), purse0 = S.mktPurse ? S.mktPurse(k) : null, n0 = P.pack.items.length;
  out.fill = click('wofill');
  out.paid = SF.count(P.pack, 'gold') - g0 === W.pay(o);
  out.orderGone = !P.pack.items.some(i => i.id === 'work_order');
  out.boughtKept = P.pack.items.some(i => i.id === o.lines[0].i && i.origin === 'npc');
  out.reward = P.pack.items.length >= n0 - o.lines.length * o.q;   // the pieces and the order went, the reward came (gold may join a stack)
  out.purse = purse0 === null || S.mktPurse(k) === purse0 - W.pay(o);
  out.most = W.PAY_MAX === 1000 && W.payMax() === 600;   // alone, no order asks more than a purse can ever hold
  S.closePanel();
  return out;
})();
