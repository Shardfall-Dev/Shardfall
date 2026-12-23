<script>
/* Shardfall dye tubs and writable books (UOR-1c, UOR-9b; docs/design/DYE_TUBS_AND_BOOKS.md). Pure, renderer-free, network-free.
   Extends the rules module (SF) with SF.DYE and SF.BOOK. The same file is evaluated by the server (shared/game-rules-adapter.js),
   so offline and online follow one set of rules.

   DYE TUBS. A tailor sells a dye tub (SF.ITEMS.dye_tub) and pots of dye (one item id per colour, dye_pot_<hue>). Pouring a pot
   into a tub gives it that colour and SF.DYE.POT_USES uses (up to SF.DYE.TUB_USES); a tub holds one colour at a time, so it must
   be used up before another colour goes in. A use dyes one cloth piece (shirt, trousers, robe, cloak, tabard, cloth cap, cloth
   gloves; never leather, metal or a protected garment) by setting the item's `dye` to the colour (the paper doll and the 3D body
   already paint a worn piece's `dye`). Hue limits, as in the old dye tubs: only the SF.DYE.HUES palette (no black or white, nothing
   brighter than a plain cloth dye), and a piece marked `nodye` (an issued guard uniform) is never dyed. Washing a piece takes the
   dye off again, free. Nothing here changes a stat or a price.

   BOOKS. A book (SF.ITEMS.book) holds up to SF.BOOK.PAGES pages of text, a title and, once signed, the author's name. An unsigned
   book can be written in by whoever holds it; signing locks it for good (nobody can change the text, not even the signer). The
   text is kept as item properties (pages: string[], title, by, signed) so it is saved with the item and travels with it (trade,
   theft, a body's loot). Online the server cleans every line the way overhead speech is cleaned (control and bidirectional
   characters out) and cuts it to the limits; there is no chat window, so a book is the only place players write long text. */
(function (root) {
const SF = root.SF; if (!SF || !SF.ITEMS) return;

/* ---------------- dyes ---------------- */
const D = { TUB_USES: 12, POT_USES: 4 };
/* [id, name, #hex]: plain cloth dyes. Dark enough to stay clothing, light enough to read on the doll; none is pure black or white. */
D.HUES = [
  ['madder', 'Madder red', '#8a3530'], ['rose', 'Rose', '#a85a66'], ['rust', 'Rust orange', '#a5602f'], ['saffron', 'Saffron', '#c29a2e'],
  ['weld', 'Weld yellow', '#b9a33a'], ['lichen', 'Lichen green', '#7d8a46'], ['fern', 'Fern green', '#4f7a43'], ['sea', 'Sea green', '#3f7468'],
  ['teal', 'Teal', '#397b82'], ['woad', 'Woad blue', '#3f5f94'], ['indigo', 'Indigo', '#2f3f7a'], ['heather', 'Heather', '#6e5a8c'],
  ['plum', 'Plum', '#6a3f6a'], ['walnut', 'Walnut brown', '#5e4330'], ['clay', 'Clay', '#9a6e4f'], ['ash', 'Ash grey', '#77797c'] ];
D.HUE = {}; for (const [id, n, hex] of D.HUES) D.HUE[id] = { id, n, hex };
D.POT = 'dye_pot_';
D.hueOfPot = id => typeof id === 'string' && id.startsWith(D.POT) && Object.hasOwn(D.HUE, id.slice(D.POT.length)) ? D.HUE[id.slice(D.POT.length)] : null;
for (const [id, n] of D.HUES) { SF.ITEMS[D.POT + id] = { id: D.POT + id, n: n + ' dye', kg: .3, stack: 1, cat: 'cloth', trade: true, icon: 'vial' }; SF.PRICES[D.POT + id] = 18; }
SF.ITEMS.dye_tub = { id: 'dye_tub', n: 'Dye tub', kg: 3, cat: 'tool', trade: true, icon: 'vial' };
SF.PRICES.dye_tub = 120;
D.CLOTH_SLOTS = ['shirt', 'trousers', 'robe', 'cloak', 'tunic', 'head', 'hands'];
/* the colour a tub holds (a palette entry) and its uses, read defensively (a saved row may be anything) */
D.tubHue = t => t && t.id === 'dye_tub' && typeof t.col === 'string' && Object.hasOwn(D.HUE, t.col) ? D.HUE[t.col] : null;
D.tubUses = t => D.tubHue(t) && Number.isSafeInteger(t.uses) && t.uses > 0 ? Math.min(t.uses, D.TUB_USES) : 0;
/* may this piece be dyed? (cloth family, in a clothing slot, not issued) */
D.canDye = it => { const d = it && SF.ITEMS[it.id]; return !!(d && d.fam === 'cloth' && d.fixedMat === 'cloth' && D.CLOTH_SLOTS.includes(d.slot) && !it.nodye && !(it.sworn && it.sworn.until > Date.now()) && it.id !== 'garment'); };   // BW-08: a sworn piece keeps its side's colours
D.dyeOf = it => it && typeof it.dye === 'string' && /^#[0-9a-f]{6}$/i.test(it.dye) ? it.dye.toLowerCase() : null;
D.hueNameOf = it => { const h = D.dyeOf(it); const f = h && D.HUES.find(x => x[2] === h); return f ? f[1] : h ? 'dyed' : null; };
/* pour one pot from the pack into a tub in the pack */
D.pour = (pack, tub, pot) => {
  if (!tub || tub.id !== 'dye_tub' || !pack.items.includes(tub)) return { ok: false, reason: 'Your dye tub is not in your pack.' };
  const h = pot && pack.items.includes(pot) ? D.hueOfPot(pot.id) : null; if (!h) return { ok: false, reason: 'That is not a pot of dye in your pack.' };
  const cur = D.tubHue(tub), left = D.tubUses(tub);
  if (cur && left && cur.id !== h.id) return { ok: false, reason: 'The tub still holds ' + cur.n.toLowerCase() + ' (' + left + ' use' + (left === 1 ? '' : 's') + '). Use it up first.' };
  if (cur && left >= D.TUB_USES) return { ok: false, reason: 'The tub is full.' };
  const n = Math.min(D.POT_USES, D.TUB_USES - (cur && left ? left : 0)); tub.col = h.id; tub.uses = (cur && left ? left : 0) + n;
  SF.removeQty(pack, pot.id, 1); pack.ver++; return { ok: true, hue: h, uses: tub.uses, pot: pot.id };
};
/* dye one piece with the tub's colour (the piece is in the pack or worn: the caller found it; pack is for the version bump) */
D.apply = (pack, tub, it) => {
  if (!tub || tub.id !== 'dye_tub' || !pack.items.includes(tub)) return { ok: false, reason: 'Your dye tub is not in your pack.' };
  const h = D.tubHue(tub); if (!h || !D.tubUses(tub)) return { ok: false, reason: 'The tub is empty. Pour a pot of dye into it.' };
  if (!it) return { ok: false, reason: 'That piece is gone.' };
  if (!D.canDye(it)) return { ok: false, reason: it && it.rhue ? 'No dye takes on a rare colour.' : it && it.nodye ? 'That piece is issued cloth and takes no dye.' : 'Only cloth takes dye (shirts, trousers, robes, cloaks, tabards, caps and gloves).' };
  if (D.dyeOf(it) === h.hex) return { ok: false, reason: 'It is that colour already.' };
  it.dye = h.hex; tub.uses = D.tubUses(tub) - 1; if (tub.uses <= 0) { delete tub.uses; delete tub.col; } pack.ver++; return { ok: true, hue: h, left: tub.uses || 0 };
};
/* take the dye off a piece (free) */
D.wash = (pack, it) => {
  if (!it || !D.canDye(it)) return { ok: false, reason: it && it.rhue ? 'A rare colour does not wash out.' : 'That piece takes no dye.' };
  if (!D.dyeOf(it)) return { ok: false, reason: 'It is not dyed.' };
  delete it.dye; pack.ver++; return { ok: true };
};
SF.DYE = D;

/* ---------------- books ---------------- */
const B = { PAGES: 12, PAGE_CHARS: 400, PAGE_LINES: 14, TITLE: 40, AUTHOR: 30 };
SF.ITEMS.book = { id: 'book', n: 'Book', kg: .5, cat: 'magic', trade: true, icon: 'journal' };   // icon: the strapped book tile (no new art)
SF.PRICES.book = 35;
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\ud800-\udfff]/gu;
/* the one text cleaner: control and bidirectional characters out, no more than PAGE_LINES lines, no more than PAGE_CHARS characters,
   lines trimmed, blank lines in a row folded into one; a title is one line (max chars) */
B.clean = (s, max, lines) => {
  if (typeof s !== 'string') return '';
  let t = s.replace(/\r\n?/g, '\n').replace(BAD, ' ').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim());
  if (lines === 1) t = [t.join(' ').replace(/\s+/g, ' ').trim()];
  const out = []; for (const l of t) { if (!l && (!out.length || !out[out.length - 1])) continue; out.push(l); }
  let r = out.slice(0, lines || B.PAGE_LINES).join('\n').trim(); const cps = Array.from(r); if (cps.length > max) r = cps.slice(0, max).join('').trimEnd(); return r;
};
B.pages = b => Array.isArray(b && b.pages) ? b.pages.slice(0, B.PAGES).map(p => B.clean(typeof p === 'string' ? p : '', B.PAGE_CHARS)) : [];
B.title = b => B.clean(typeof (b && b.title) === 'string' ? b.title : '', B.TITLE, 1);
B.signed = b => !!(b && b.signed === true && typeof b.by === 'string' && b.by);
B.author = b => B.signed(b) ? B.clean(b.by, B.AUTHOR, 1) : '';
const mine = (pack, b) => !!(b && b.id === 'book' && pack.items.includes(b));
/* write text onto page i (0 to the number of pages: the next page is a new one); empty text on the last page takes it away */
B.write = (pack, b, i, text) => {
  if (!mine(pack, b)) return { ok: false, reason: 'Your book is not in your pack.' };
  if (B.signed(b)) return { ok: false, reason: 'A signed book cannot be changed.' };
  const P = B.pages(b); if (!Number.isSafeInteger(i) || i < 0 || i > P.length || i >= B.PAGES) return { ok: false, reason: i >= B.PAGES ? 'A book holds ' + B.PAGES + ' pages.' : 'There is no such page.' };
  const t = B.clean(text, B.PAGE_CHARS);
  if (!t) { if (i === P.length - 1) P.pop(); else if (i < P.length) P[i] = ''; else return { ok: false, reason: 'Write something first.' }; }
  else P[i] = t; while (P.length && !P[P.length - 1]) P.pop();
  b.pages = P; pack.ver++; return { ok: true, pages: P.length, page: i };
};
B.setTitle = (pack, b, text) => {
  if (!mine(pack, b)) return { ok: false, reason: 'Your book is not in your pack.' };
  if (B.signed(b)) return { ok: false, reason: 'A signed book cannot be changed.' };
  const t = B.clean(text, B.TITLE, 1); if (t) b.title = t; else delete b.title; pack.ver++; return { ok: true, title: t };
};
/* sign (with the signer's own name): needs a page of text; the book is locked from now on */
B.sign = (pack, b, name) => {
  if (!mine(pack, b)) return { ok: false, reason: 'Your book is not in your pack.' };
  if (B.signed(b)) return { ok: false, reason: 'It is signed already.' };
  if (!B.pages(b).some(Boolean)) return { ok: false, reason: 'There is nothing written in it to sign.' };
  const by = B.clean(String(name || ''), B.AUTHOR, 1); if (!by) return { ok: false, reason: 'A book is signed with a name.' };
  b.pages = B.pages(b); if (!B.title(b)) b.title = 'Untitled'; b.by = by; b.signed = true; pack.ver++; return { ok: true, by };
};
SF.BOOK = B;

/* ---------------- names ---------------- */
const baseName = SF.itemName;
SF.itemName = it => {
  if (it.id === 'dye_tub') { const h = D.tubHue(it), u = D.tubUses(it); return h && u ? 'Dye tub (' + h.n.toLowerCase() + ', ' + u + ' use' + (u === 1 ? '' : 's') + ')' : 'Dye tub (empty)'; }
  if (it.id === 'book') { const t = B.title(it), n = B.pages(it).length; return B.signed(it) ? '"' + t + '" by ' + B.author(it) : t ? 'Book · ' + t : n ? 'Book (' + n + ' page' + (n === 1 ? '' : 's') + ')' : 'Blank book'; }
  return baseName(it);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
