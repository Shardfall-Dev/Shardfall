// UOR-1a bank notes and UOR-1b rune tomes, offline: the bank panel writes and cashes a note; the rune tome takes marked runes and
// Recall scrolls, Rune Recall goes to a tome entry, and a charge recalls with no reagents, mana or Magery.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, MG = SF.MAGERY, out = {};
  const step = (sec) => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  const click = (a, sel) => { const b = document.querySelector(`#panel [data-a="${a}"]${sel || ''}`) || document.querySelector(`[data-a="${a}"]${sel || ''}`); if (b) b.click(); return !!b; };
  S.setRng(() => .01);
  for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'pet') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
  /* bank notes */
  const banker = S.ents.find(e => e.kind === 'npc' && (e.role === 'banker' || e.role === 'campbank'));
  P.x = banker.x + .8; P.y = banker.y + .8; P.talkTo = banker; SF.addItem(P.bank, SF.newItem('gold', 4000));
  S.openPanel('bank'); out.bankPanel = S.PANEL;
  const inp = document.getElementById('notegold'); out.input = !!inp; if (inp) inp.value = '2500';
  out.wrote = click('notewrite');
  const note = P.pack.items.find(i => i.id === 'bank_note');
  out.note = note ? { value: note.value, name: SF.itemName(note) } : null; out.bankAfter = SF.count(P.bank, 'gold');
  out.cash = click('notecash', note ? `[data-u="${note.uid}"]` : ''); out.bankCashed = SF.count(P.bank, 'gold'); out.noteGone = !P.pack.items.some(i => i.id === 'bank_note');
  S.closePanel && S.closePanel();
  /* rune tomes */
  P.skills.magery.v = 1000; P.base.int = P.int = 100; P.mana = 100;
  const book = P.pack.items.find(i => i.id === 'spellbook'); book.spells = MG.SPELLS.map(s => s.id);
  const home = { x: P.x, y: P.y }, far = { x: home.x - 3, y: home.y - 3 };
  const tome = SF.newItem('rune_tome', 1); SF.addItem(P.pack, tome);
  SF.addItem(P.pack, SF.newItem('rune', 1, { mark: { x: far.x, y: far.y, name: 'By the bank' } })); SF.addItem(P.pack, SF.newItem(MG.SPELL['magery.32'].scroll, 3));
  S.ACT.mtome({ u: tome.uid }); out.tomePanel = S.PANEL;
  out.added = click('mtomeadd'); out.runes = MG.tomeRunes(tome).length; out.runesLeft = P.pack.items.filter(i => i.id === 'rune' && i.mark).length;
  out.charged = click('mtomecharge'); out.charges = MG.tomeCharges(tome);
  /* Rune Recall cast from the book, then a place chosen in the tome */
  S.castSlot('magery.32'); step(MG.SPELL['magery.32'].prep + .3); out.held = !!P.held; out.runePanel = S.PANEL;
  out.chosen = click('mrune', `[data-u="${tome.uid}"][data-e="0"]`);
  out.recalled = Math.hypot(P.x - far.x, P.y - far.y) < .01;
  /* a charge: Magery 0, no mana, no reagents */
  P.x = home.x; P.y = home.y; P.skills.magery.v = 0; P.mana = 0; P.spellReadyAt = 0;
  for (const r of Object.keys(MG.REAGENTS)) SF.removeQty(P.pack, r, SF.count(P.pack, r));
  S.ACT.mtome({ u: tome.uid }); out.go = click('mtomego', '[data-e="0"]'); step(MG.SPELL['magery.32'].prep + .3);
  out.chargeRecall = Math.hypot(P.x - far.x, P.y - far.y) < .01; out.chargesAfter = MG.tomeCharges(tome);
  S.ACT.mtome({ u: tome.uid }); out.out = click('mtomeout', '[data-e="0"]'); out.runeBack = P.pack.items.some(i => i.id === 'rune' && i.mark && i.mark.name === 'By the bank');
  S.setRng(null);
  return out;
})();
