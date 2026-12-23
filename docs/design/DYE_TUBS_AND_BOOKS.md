# Dye tubs and writable books (UOR-1c, UOR-9b)

Two small Renaissance-era pleasures of [UOR_AUDIT_AND_PLAN.md](UOR_AUDIT_AND_PLAN.md), under Shardfall's own names. The rules are one
pure file, `src/dyebooks.js` (`SF.DYE`, `SF.BOOK`), evaluated by the game and by the server (`shared/game-rules-adapter.js`), so
offline and online follow the same numbers. The panels are `src/dyebooks-ui.js`.

## Dye tubs (UOR-1c)

- **Stock**: every tailor sells the **dye tub** (120 gold) and **pots of dye** (18 gold each) in 16 colours (`SF.DYE.HUES`: madder
  red, rose, rust orange, saffron, weld yellow, lichen green, fern green, sea green, teal, woad blue, indigo, heather, plum, walnut
  brown, clay, ash grey). Each colour is its own item id (`dye_pot_<hue>`), so pots stack by colour.
- **Fill**: *Open* on a tub; *Pour* uses up one pot and gives the tub that colour and 4 uses (at most 12). A tub holds one colour at
  a time; it must be used up before another colour goes in.
- **Dye**: each use dyes one piece of cloth, carried or worn: shirt, trousers, robe, cloak, tabard, cloth cap, cloth gloves. The piece
  gets the item property `dye` (`#rrggbb`), which the paper doll and the 3D body already paint (`SF.GEAR.piece`, `h3ClothTint`); other
  players see a worn dyed piece through the worn look. Nothing else changes: no stat, no price, no durability.
- **Hue limits** (as in the old tubs): only the palette's colours exist (nothing black or white, nothing brighter than a plain cloth
  dye); leather, metal, wood and the protected respawn garment never take dye; a piece with `nodye` (issued uniforms, clothes found in a rare colour) never does.
- **Wash out**: takes the dye off a piece, free.
- **Online**: item ops `dyepour { item: pot, into: tub }` (journaled `item.dyepour` like any item used up, no gold),
  `dye { item: piece, into: tub }`, `undye { item }`. The page hears `combat { k: 'dye', op, msg }` and the inventory; a worn piece
  resends the look.

## Books (UOR-9b)

- **Stock**: a blank **book** (35 gold, 0.5 kg) is sold by the tailors, the mage shops and the apothecaries.
- **Write**: *Open* on a book. It holds up to 12 pages of 400 characters and 14 lines, and a title of up to 40 characters. Text is
  cleaned the way overhead speech is (control and bidirectional characters out, lines trimmed, blank lines folded); saving an empty
  last page takes it out. Whoever holds an unsigned book may write in it.
- **Sign**: signing puts the signer's own name on the book (never a borrowed form's) and **locks it for good**: no change to text,
  title or signature, by anyone. A signed book reads `"Title" by Name`. An unsigned, untitled book is `Blank book` or `Book (n pages)`.
- **Keeps its text**: pages, title, author and the signed flag are item properties (`pages`, `title`, `by`, `signed`), saved with the
  item online and in the offline save, and travel with it: trade, theft, a body's loot, the bank.
- **No chat window**: a book is the one place for long player text; nothing here adds chat. Online the server is the only place text is
  accepted: `item { op: 'bookwrite', item, page, text }`, `booktitle { item, text }`, `booksign { item }` (a frame holds at most
  `P.BOOK_TEXT_MAX` = 2,000 characters of text, which the rules then cut to 400). The page hears `combat { k: 'book', op, msg }`.
- **Not in this PR**: notice boards (UOR-9b's second half: a board players pin short notes to), reporting a book to a Game Master, and
  book copying. A signed book is not editable, so a report is a Game Master looking at the item (the GM item inspector shows the
  properties).

## Tests

`tests/server/unit/dye-books.test.ts` (rules, protocol, online ops and journal, shop stock) and `tests/magery-smoke/dyebooks.js` (the
offline panels in the browser).
