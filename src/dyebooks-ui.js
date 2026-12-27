/* Shardfall dye tub and book panels (UOR-1c, UOR-9b; docs/design/DYE_TUBS_AND_BOOKS.md). The rules are src/dyebooks.js (SF.DYE, SF.BOOK).
   Offline these actions change the character; online src/online.js intercepts the same buttons (owDyeBookAct) and sends item ops
   instead, so the server decides. Both panels are ordinary side panels (the HUD stays, WASD still walks while no field is focused). */
let DY_TUB = null;                                   // the open tub's uid
const BK = { uid: null, page: 0, drafts: {} };       // the open book: its uid, the page shown, unsaved text per page
const dyeSwatch = hex => `<i class="dyesw" style="display:inline-block;width:.9em;height:.9em;border:1px solid #0006;border-radius:2px;vertical-align:-.1em;background:${esc(hex)}"></i>`;
/* every cloth piece that could take dye: the pack, then what is worn */
function dyePieces() { return [...P.pack.items.map(it => ({ it, worn: false })), ...Object.values(P.equip || {}).filter(Boolean).map(it => ({ it, worn: true }))].filter(x => SF.DYE.canDye(x.it)); }
function dyePanel() {
  const t = P.pack.items.find(i => i.uid === DY_TUB && i.id === 'dye_tub'); if (!t) return null; const D = SF.DYE, h = D.tubHue(t), n = D.tubUses(t), u = t.uid;
  let s = `<p class="note">${h && n ? dyeSwatch(h.hex) + ' ' + esc(h.n) + ' · ' + n + ' of ' + D.TUB_USES + ' uses left. Each use dyes one piece of cloth.' : 'The tub is empty. Pour a pot of dye into it.'} Only cloth takes dye; leather and metal never do.</p>`;
  const pots = P.pack.items.filter(i => D.hueOfPot(i.id));
  if (pots.length) s += '<p class="note">Pour in a pot (4 uses; one colour at a time):</p>' + pots.map(p => `<div class="row"><span class="nm">${dyeSwatch(D.hueOfPot(p.id).hex)} ${esc(SF.itemName(p))} × ${p.qty}</span>${btn('dpour', 'Pour', { u, p: p.uid }, 'ac')}</div>`).join('');
  else s += '<p class="note">You carry no dye. The tailors sell it.</p>';
  const L = dyePieces(); s += '<p class="note">Your cloth:</p>' + (L.length ? L.map(({ it, worn }) => { const own = D.dyeOf(it); return `<div class="row"><span class="nm">${own ? dyeSwatch(own) + ' ' : ''}${esc(SF.itemName(it))}${worn ? ' <span class="note">(worn)</span>' : ''}</span>${h && n ? btn('ddye', 'Dye', { u, t: it.uid }, 'ac') : ''}${own ? btn('dwash', 'Wash out', { t: it.uid }) : ''}</div>`; }).join('') : '<p class="note">You carry no cloth to dye.</p>');
  return ['Dye tub', s];
}
/* a book: read it, or (unsigned) write in it */
function bookPanel() {
  const b = P.pack.items.find(i => i.uid === BK.uid && i.id === 'book'); if (!b) return null; const B = SF.BOOK, pages = B.pages(b), signed = B.signed(b), u = b.uid;
  const total = Math.max(1, signed ? pages.length : Math.min(B.PAGES, pages.length + 1)); BK.page = Math.max(0, Math.min(BK.page, total - 1));
  for (const i in BK.drafts) if (B.clean(BK.drafts[i], B.PAGE_CHARS) === (pages[i] || '')) delete BK.drafts[i];   // it is in the book
  const text = !signed && Object.hasOwn(BK.drafts, BK.page) ? BK.drafts[BK.page] : (pages[BK.page] || '');
  let s = signed ? `<p><b>${esc(B.title(b))}</b><br><span class="note">by ${esc(B.author(b))} · signed, it can never be changed</span></p>`
    : `<div class="row"><span class="nm">Title <input id="booktitle" type="text" maxlength="${B.TITLE}" value="${esc(B.title(b))}" style="width:14em" aria-label="Book title" autocomplete="off"></span>${btn('btitle', 'Set title', { u })}</div>`;
  s += `<p class="note">Page ${BK.page + 1} of ${total}</p>`;
  s += signed ? `<div style="white-space:pre-wrap;min-height:6em">${esc(text) || '<span class="note">(blank)</span>'}</div>`
    : `<textarea id="bookpage" rows="9" maxlength="${B.PAGE_CHARS}" style="width:100%;box-sizing:border-box" aria-label="Page text" autocomplete="off" placeholder="Write here. A page holds ${B.PAGE_CHARS} characters and ${B.PAGE_LINES} lines.">${esc(text)}</textarea>`;
  s += `<div>${btn('bgo', '‹ Previous', { u, d: -1 })}${btn('bgo', 'Next ›', { u, d: 1 })}`;
  if (!signed) s += btn('bsave', 'Save page', { u }, 'ac') + btn('bsign', 'Sign book…', { u });
  return ['Book', s + '</div>' + (signed ? '' : '<p class="note">Signing puts your name on the book and locks it for good. An empty last page is taken out when saved.</p>')];
}
/* the clothing bless deed (SF.BLESS): choose the piece; the deed is gone for good, so the choice is pressed twice */
let BLS = { u: null, t: null };
function blessPieces() { return [...P.pack.items.map(it => ({ it, worn: false })), ...Object.values(P.equip || {}).filter(Boolean).map(it => ({ it, worn: true }))].filter(x => !SF.BLESS.refusal(x.it)); }
function blessPanel() {
  const deed = P.pack.items.find(i => i.uid === BLS.u && i.id === SF.BLESS.DEED); if (!deed) return null; const L = blessPieces();
  return ['Clothing bless deed', '<p class="note">Choose one piece of clothing. It stays with you when you die, no thief can take it, and it keeps the blessing when you trade it. The deed is used up.</p>'
    + (L.length ? L.map(({ it, worn }) => `<div class="row"><span class="nm">${esc(SF.itemName(it))}${worn ? ' <span class="note">(worn)</span>' : ''}</span>${btn('blessdo', BLS.t === it.uid ? 'Use the deed on this' : 'Bless', { u: deed.uid, t: it.uid }, 'ac')}</div>`).join('') : '<p class="note">You carry no clothing it can bless.</p>')
    + '<p class="note">Armour, weapons, jewellery and clothes that hold a spell cannot be blessed.</p>'];
}
/* true once the same piece is pressed a second time */
function blessSure(d) { if (BLS.t === +d.t) { BLS.t = null; return true; } BLS.t = +d.t; renderPanel(); return false; }
function dyebooksItemActions(it) { return it.id === SF.BLESS.DEED ? btn('blessopen', 'Bless clothing…', { u: it.uid }) : it.id === 'dye_tub' ? btn('dtub', 'Open', { u: it.uid }) : it.id === 'book' ? btn('bopen', SF.BOOK.signed(it) ? 'Read' : 'Open', { u: it.uid }) : ''; }
function bookStash() { const el = document.getElementById('bookpage'); if (el) BK.drafts[BK.page] = el.value; }
/* what is typed and not yet in the book: signing locks it for good, so every page and the title go in first (bug hunt 2026-12-27:
   text typed on another page, and a title typed but not set, were lost) */
function bookUnsaved(b) {
  bookStash(); const saved = SF.BOOK.pages(b), el = document.getElementById('booktitle'), title = el && el.value.trim() !== SF.BOOK.title(b) ? el.value : null;
  return { title, pages: Object.keys(BK.drafts).map(Number).sort((x, y) => x - y).filter(i => SF.BOOK.clean(BK.drafts[i], SF.BOOK.PAGE_CHARS) !== (saved[i] || '')).map(i => [i, BK.drafts[i]]) };
}
function dyeBooksUi() {
  if (SHOPS.tailor && !SHOPS.tailor.includes('dye_tub')) SHOPS.tailor.push('dye_tub', ...SF.DYE.HUES.map(h => SF.DYE.POT + h[0]), 'book');
  for (const k of ['mage', 'apothecary']) if (SHOPS[k] && !SHOPS[k].includes('book')) SHOPS[k].push('book');
  Object.assign(PANELS, { dyetub: dyePanel, book: bookPanel, bless: blessPanel });
  Object.assign(ACT, {
    blessopen: d => { BLS = { u: +d.u, t: null }; openPanel('bless'); },
    blessdo: d => { if (!blessSure(d)) return; const it = blessPieces().map(x => x.it).find(i => i.uid === +d.t), nm = it && SF.itemName(it), r = SF.BLESS.apply(P.pack, P.pack.items.find(i => i.uid === +d.u), it);
      log(r.ok ? `The deed crumbles. Blessed: ${nm}.` : r.reason, r.ok ? '#c79bff' : '#ffb070'); if (r.ok) { snd('ui.page'); save(); closePanel(); } else renderPanel(); },
    dtub: d => { DY_TUB = +d.u; openPanel('dyetub'); },
    dpour: d => { const r = SF.DYE.pour(P.pack, P.pack.items.find(i => i.uid === +d.u), P.pack.items.find(i => i.uid === +d.p)); log(r.ok ? `You pour ${r.hue.n.toLowerCase()} into the tub (${r.uses} uses).` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { snd('ui.page'); save(); } renderPanel(); },
    ddye: d => { const it = dyePieces().map(x => x.it).find(i => i.uid === +d.t), r = SF.DYE.apply(P.pack, P.pack.items.find(i => i.uid === +d.u), it); log(r.ok ? `The ${SF.ITEMS[it.id].n.toLowerCase()} takes the ${r.hue.n.toLowerCase()} dye (${r.left} use${r.left === 1 ? '' : 's'} left).` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { snd('ui.page'); save(); } renderPanel(); },
    dwash: d => { const it = dyePieces().map(x => x.it).find(i => i.uid === +d.t), r = SF.DYE.wash(P.pack, it); log(r.ok ? `You wash the dye out of the ${SF.ITEMS[it.id].n.toLowerCase()}.` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { save(); } renderPanel(); },
    bopen: d => { BK.uid = +d.u; BK.page = 0; BK.drafts = {}; openPanel('book'); },
    bgo: d => { const b = P.pack.items.find(i => i.uid === BK.uid), n = b ? SF.BOOK.pages(b).length : 0; bookStash(); if (+d.d > 0 && BK.page >= n && BK.drafts[BK.page] && BK.page < SF.BOOK.PAGES - 1) log('Save this page first, then turn to a new one.', '#ffb070'); BK.page = Math.max(0, BK.page + +d.d); renderPanel(); },
    bsave: () => { const b = P.pack.items.find(i => i.uid === BK.uid), el = document.getElementById('bookpage'), r = SF.BOOK.write(P.pack, b, BK.page, el ? el.value : ''); log(r.ok ? 'The page is written.' : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { delete BK.drafts[BK.page]; snd('ui.page'); save(); } renderPanel(); },
    btitle: () => { const b = P.pack.items.find(i => i.uid === BK.uid), el = document.getElementById('booktitle'), r = SF.BOOK.setTitle(P.pack, b, el ? el.value : ''); log(r.ok ? 'The title is set.' : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) save(); renderPanel(); },
    bsign: () => { const b = P.pack.items.find(i => i.uid === BK.uid), un = bookUnsaved(b);
      for (const [i, t] of un.pages) { const w = SF.BOOK.write(P.pack, b, i, t); if (!w.ok) { log(w.reason, '#ffb070'); return renderPanel(); } delete BK.drafts[i]; }
      if (un.title !== null) SF.BOOK.setTitle(P.pack, b, un.title);
      const r = SF.BOOK.sign(P.pack, b, P.name); log(r.ok ? `You sign the book "${SF.BOOK.title(b)}". It can never be changed now.` : r.reason, r.ok ? '#ffe08a' : '#ffb070'); if (r.ok) { snd('ui.page'); save(); } renderPanel(); } });
}
