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
  /* the isles, the ferry, a reload and a beast: Brackenwold and Moonglen take travellers; a ferry carries the traveller; the journey comes back after a reload; an orc cuts them down */
  out.isles = !!(E.TOWNS.skara && E.TOWNS.moonglen && E.TOWNS.skara.isle) && E.pay('merchant', 'abeerdoom', 'skara') > E.pay('merchant', 'abeerdoom', 'mynoc') - 40;
  const take = () => { S.BDS.rest = 0; S.BDS.esc = null; P.talkTo = banker; P.x = banker.x + .8; P.y = banker.y + .8; S.openPanel('bank'); click('bdopen'); const b = click('bdtake'); S.closePanel(); return S.BDS.esc && S.BDS.esc.e; };
  let t2 = take(); out.again = !!t2; let spot = null;
  for (let r = 20; r < 400 && !spot; r += 6) for (let a = 0; a < 12 && !spot; a++) { const x = P.x + Math.cos(a / 12 * 6.28) * r, y = P.y + Math.sin(a / 12 * 6.28) * r; if (!S.protAt(x, y) && S.canStand(P, x, y) && S.canStand(P, x + 2, y)) spot = [x, y]; }
  out.spot = !!spot; window.annTravel({ x: spot[0], y: spot[1], n: 'the far shore' }, 'The ferry carries you across.');
  out.ferried = Math.hypot(t2.x - P.x, t2.y - P.y) < 3 && !S.BDS.esc.far;
  /* a stair takes the traveller along too, up a house and into a dungeon alike (2026-12-27: left at its foot, they gave you up for lost) */
  const st = S.STAIRS.find(o => S.canStand(P, o.x + 1.6, o.y + .5)); const bx = P.x, by = P.y; P.stairCd = 0; t2.x = st.x + 1.6; t2.y = st.y + .5; P.x = st.x + .5; P.y = st.y + .5; step(.2);
  out.stair = Math.hypot(P.x - st.x, P.y - st.y) > 3 && Math.hypot(t2.x - P.x, t2.y - P.y) < 3 && !S.BDS.esc.far; window.annTravel({ x: bx, y: by, n: 'the far shore' }, 'Back again.');
  step(2.5); out.saved = !!(P.cx && P.cx.escort && P.cx.escort.st.name === S.BDS.esc.st.name);
  const nm = S.BDS.esc.st.name; S.rmEnt(t2); S.BDS.esc = null; S.BDS.resumedFor = null; step(.2);
  out.resumed = !!S.BDS.esc && S.BDS.esc.st.name === nm && !!S.BDS.esc.e && !S.BDS.esc.e.gone;
  const t3 = S.BDS.esc.e, m = S.spawnMon('orc', 1.5, 1.5); const dx = t3.x - P.x, dy = t3.y - P.y, dl = Math.hypot(dx, dy) || 1; m.x = t3.x + dx / dl * 1.6; m.y = t3.y + dy / dl * 1.6;   /* beyond the traveller: nearer to them than to you */ const hp0 = t3.hp; S.setRng(() => .3);   /* blows land */
  step(3); out.hurt = t3.hp < hp0; step(25); out.slain = !S.BDS.esc && !!t3.downed; out.noRest = S.BDS.rest === 0; out.cleared = !(P.cx && P.cx.escort);
  return out;
})();
