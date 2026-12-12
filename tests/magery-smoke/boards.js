// UOR-9b notice boards and UOR-1d escort journeys, offline: the bank panel offers the board, a notice is pinned and taken down, a traveller is
// taken from the offers, follows the player's trail, and the fee is paid in gold at the destination's bank.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, E = SF.ESCORT, out = {};
  const step = (sec) => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  const click = (a, sel) => { const b = document.querySelector(`#panel [data-a="${a}"]${sel || ''}`); if (b) b.click(); return !!b; };
  S.setRng(() => .99);
  for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'pet') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
  const banker = S.ents.find(e => e.kind === 'npc' && e.role === 'banker' && SF.BOARD.townOf({ role: e.role, town: e.town, name: e.name }) === 'abeerdoom') || S.ents.find(e => e.kind === 'npc' && e.role === 'banker');
  const town = SF.BOARD.townOf({ role: banker.role, town: banker.town, name: banker.name }); out.town = !!town;
  P.x = banker.x + .8; P.y = banker.y + .8; P.talkTo = banker;
  S.openPanel('bank'); out.bankHasBoard = /Read the board/.test(document.getElementById('panel').innerHTML);
  out.open = click('bdopen'); out.panel = S.PANEL;
  document.getElementById('bdtitle').value = 'Wanted: lamp oil'; document.getElementById('bdtext').value = 'Ten flasks,\n\n\n\nfair price at the inn.';
  out.pin = click('bdpin'); out.listed = /Wanted: lamp oil/.test(document.getElementById('panel').innerHTML);
  out.mine = click('bdrm'); out.removed = !/Wanted: lamp oil/.test(document.getElementById('panel').innerHTML);
  S.closePanel();
  /* the escort */
  if (E.TOWNS[town]) {
    S.openPanel('bank'); click('bdopen'); out.offers = document.querySelectorAll('#panel [data-a="bdtake"]').length;
    out.take = click('bdtake'); const t = S.ents.find(e => e.escort); out.traveller = !!t;
    const x0 = t.x, y0 = t.y; S.closePanel();
    const startD = Math.hypot(P.x - t.x, P.y - t.y);
    for (let k = 0; k < 40; k++) { S.moveBy(P, .5, 0); step(.5); }
    out.followed = Math.hypot(t.x - x0, t.y - y0) > 3; out.close = Math.hypot(P.x - t.x, P.y - t.y) < 12;
    /* arrive: stand by a banker of the destination town, traveller beside */
    const J = S.BDS.esc, dest = E.TOWNS[J.st.to];
    P.x = dest.x + .5; P.y = dest.y + .5; t.x = P.x + 1; t.y = P.y; J.trail.length = 0; J.last = [P.x, P.y];
    P.talkTo = { kind: 'npc', role: 'banker', town: J.st.to, name: 'Clerk', x: P.x + .8, y: P.y, hp: 10, max: 10 };
    const before = SF.count(P.pack, 'gold'); S.openPanel('board');
    out.claim = click('bdclaim'); out.paid = SF.count(P.pack, 'gold') - before; out.over = !S.BDS.esc;
    out.feePositive = out.paid >= 20;
  }
  S.closePanel();
  return out;
})();
