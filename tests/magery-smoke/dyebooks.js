// UOR-1c dye tubs and UOR-9b writable books, offline: the tailor stocks them, the tub panel pours and dyes a worn shirt (the paper
// doll's colour follows) and washes it out; a book is opened, written, titled, signed, and then refuses every change.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, out = {};
  const click = (a, sel) => { const b = document.querySelector(`#panel [data-a="${a}"]${sel || ''}`); if (b) b.click(); return !!b; };
  out.tailorStock = ['dye_tub', 'dye_pot_woad', 'book'].every(id => S.SHOPS.tailor.includes(id)); out.mageBook = S.SHOPS.mage.includes('book');
  /* the tub */
  const tub = SF.newItem('dye_tub', 1), pot = SF.newItem('dye_pot_woad', 2); SF.addItem(P.pack, tub); SF.addItem(P.pack, pot);
  let shirt = P.equip.shirt; if (!shirt) { shirt = SF.newItem('shirt', 1); P.equip.shirt = shirt; }
  S.ACT.dtub({ u: tub.uid }); out.tubPanel = S.PANEL;
  out.pour = click('dpour', `[data-p="${pot.uid}"]`); out.uses = tub.uses; out.potsLeft = SF.count(P.pack, 'dye_pot_woad');
  out.tubName = SF.itemName(tub);
  out.dye = click('ddye', `[data-t="${shirt.uid}"]`); out.shirtDye = shirt.dye; out.usesAfter = tub.uses; out.shirtName = SF.itemName(shirt);
  out.wash = click('dwash', `[data-t="${shirt.uid}"]`); out.shirtWashed = shirt.dye === undefined;
  const boots = SF.newItem('boots', 1); SF.addItem(P.pack, boots); out.bootsListed = !!document.querySelector(`#panel [data-t="${boots.uid}"]`);
  S.closePanel();
  /* the book */
  const book = SF.newItem('book', 1); SF.addItem(P.pack, book);
  S.ACT.bopen({ u: book.uid }); out.bookPanel = S.PANEL; out.area = !!document.getElementById('bookpage'); out.titleBox = !!document.getElementById('booktitle');
  document.getElementById('booktitle').value = 'Tide Notes'; out.titled = click('btitle'); out.title = book.title;
  document.getElementById('bookpage').value = 'The tide came in at dusk.\n\n\n\nGulls everywhere.'; out.saved = click('bsave'); out.page0 = book.pages[0];
  out.next = click('bgo', '[data-d="1"]'); document.getElementById('bookpage').value = 'Second page.'; click('bsave'); out.pages = book.pages.length;
  /* signing takes in everything typed: another page's text and a title not yet set (bug hunt 2026-12-27) */
  click('bgo', '[data-d="-1"]'); document.getElementById('bookpage').value = 'Dawn, not dusk.'; click('bgo', '[data-d="1"]'); document.getElementById('booktitle').value = 'Dawn Notes';
  out.signed = click('bsign'); out.typedKept = book.pages[0] === 'Dawn, not dusk.' && book.pages[1] === 'Second page.' && book.title === 'Dawn Notes'; out.by = book.by; out.name = SF.itemName(book);
  out.readOnly = !document.getElementById('bookpage') && !document.getElementById('booktitle'); out.cannotEdit = !SF.BOOK.write(P.pack, book, 0, 'x').ok;
  S.closePanel();
  return out;
})();
