# Work orders (SBX-3)

A steady loop for crafters: keepers who work a craft hand out orders for pieces, and pay for them with gold and a reward. An idea from
after the old era, built under our own name (owner decision 2026-12-13, `docs/STANDING_DECISIONS.md`). Rules: `src/workorders.js`
(`SF.WORK`, shared by the page and the server). Offline panel: `src/workorders-ui.js`. Server: `server/src/world/world.ts`
(`orderView`, `orderCounter`).

## Who gives work

| Craft | Keepers (roles) | Pieces |
| --- | --- | --- |
| Smith (Blacksmithy) | `smith`, `armourer`, `weaponsmith` | every smithed weapon, armour piece, helm and shield (not dragon scale) |
| Tailor (Tailoring) | `tailor`, `tanner` | cloth, leather, studded and bone pieces, clothes |
| Carpenter (Carpentry) | `carpenter`, `workshop` | staves, clubs, the buckler and the wooden shield |

The shop panel of such a keeper has an **Orders** tab.

## The hour's offer

- One offer per craft per hour (`SLOT_MS`), worked out from the crafter (character id online, name offline), the craft, the skill and
  the hour (`SF.WORK.offer`, a seeded stream). The page and the server see the same offer; nothing is stored to show it.
- Only pieces the crafter can already make (recipe minimum ≤ skill), mostly near the top of what they can make.
- **Small order:** one piece, 5, 10 or 15 of it. **Large order** (from skill 40, a quarter of offers when a set fits): a set (`SF.WORK.SETS`:
  ringmail, chainmail, plate, helms, shields, blades, axes, polearms, maces; leather, studded, bone; staves, wooden shields), every piece
  of the set the crafter can make, 5 or 10 of each.
- **Exceptional** from skill 50 (chance rising to 60 %). **Material** from skill 65 (35 %): a coloured metal (no mithril, valorite rarely)
  or oak, ash or yew, only one every piece of the order can be worked in at that skill.
- Taking it puts a **work order** item (`work_order`, the order in its `wo` property) in the backpack. Once an hour per craft:
  offline the hour taken is kept in the save's `cx` bag (`P.cx.wo`), online on the character (`game.characters.work_orders`),
  written in the same transaction as the order item, so a restart within the hour does not offer that hour's order again
  (QA-013, issue #492: the pay comes out of a purse, but the reward is new goods, so a second order was not harmless).
- The item can be carried, banked, traded, stolen and looted like a bank note. A damaged or forged order reads as spoilt
  (`SF.WORK.read` checks everything) and no keeper honours it. It has no shop price and no keeper buys it.

## Handing in

- At any keeper of the order's craft, **Hand in** takes what fits from the backpack and counts it on the order; partial orders keep
  their count on the item.
- A piece fits when it is the asked piece, made by a crafter (`origin: 'crafted'`: never bought or looted), at full condition, not
  magic or charmed, not starter gear, exceptional if asked, of the asked material if asked (any material otherwise).
- A complete order is **turned in**: pay and one reward, the order taken. All or nothing: if the reward does not fit the pack, nothing
  changes.

## Pay and the economy

- Pay = half the shop price of every piece × 1.5 exceptional × (1 + 0.15 × the material's rank) × 1.25 large, rounded to 5,
  at least 10, **at most 1,000 gold online** (`PAY_MAX`; owner, 2027-01-01, "Yes for smith": it was 600, and a third of a grandmaster
  smith's orders paid less than the counter gives for the same pieces; now a tenth) and 600 in the single-player game.
- **Paid out of the keeper's purse** (owner decision D-03). A purse that holds less than the pay keeps the order waiting ("come back when
  I have sold some"); the order stays complete in the backpack. 1,000 is a fresh purse online, 600 offline (`SIM.MKT_CFG.purse`, which never refills past it: `W.payMax`),
  so a fresh purse always covers one order.
- No gold is made by work orders: the purse refill (online 150 gold an hour a shop) stays the only source of shop gold, as for sales. Online
  the pay is journaled `work_order` (a source, like `shop_sell`), with the pieces handed in, the order and the reward as item moves.
- Arbitrage: pieces must be crafted and full condition; materials bought from shops cost more than the pay (a plate chest takes 25 ingots).
- Rewards are materials, tools and cosmetics. No stat, no fighting bonus, no new gold.

## Rewards

One item per order from the order's tier (0 small plain, +1 exceptional, +1 material, +2 large; at most 4), with a 15 % chance of a step up:

| Tier | Smith | Tailor | Carpenter |
| --- | --- | --- | --- |
| 0 | fine tongs (300 uses), repair kit, 10 dull copper ingots | fine sewing kit, 30 cloth, 10 thick hides | fine knife, 40 pine, repair kit |
| 1 | 15 dull copper / shadow iron / copper ingots, fine tongs | 15 silk, 10 wolf hides, midnight blue dye, fine sewing kit | 15 oak / ash logs, deep forest dye, fine knife |
| 2 | 15 bronze / 12 golden ingots, 2 ember red dyes, 3 repair kits | spined / horned hides, 2 dusk violet or deep forest dyes | 12 yew logs, rare dyes, 2 repair kits |
| 3 | 12 agapite / 10 verite ingots, ember red dye tub, 2 old gold dyes | troll / barbed hides, dusk violet or midnight blue dye tub | heartwood / bloodwood logs, deep forest dye tub |
| 4 | 8 valorite / 20 verite ingots, old gold or midnight blue dye tub | 6 dragon hides, ember red / old gold / deep forest dye tub | 10 frostwood logs, dusk violet or old gold dye tub |

**Rare dyes** (`SF.WORK.RARE_HUES`): ember red, midnight blue, deep forest, old gold, dusk violet. Inside the shop palette's limits (no
black, no white), only from work orders, never sold (`nosell`). They pour into any dye tub like a shop dye. A fine tool is the ordinary
tool with 300 uses instead of 100. Art: existing icons (the scroll, the vial, the tools); no new art, no Ludo credits.

## Online

- The counter view of a crafting shop carries `orders { craft, offer, why }`.
- `counter { op: 'order', at, act: 'take' }` and `counter { op: 'order', at, act: 'fill', item }` (`shared/protocol.js` `ORDER_ACTS`),
  confirmed after commit like a purchase. Keepers give no work to a murderer (the shop rule).
- Tests: `tests/server/unit/work-orders.test.ts` (rules, protocol, online take, fill, pay, journal, refusals), offline smoke
  `tests/magery-smoke/workorders.js`.

## Later

- Furniture rewards once the carpentry furniture is in `main` (SBX-1), and orders for it.
- Orders for bowcraft, tinkering and alchemy.
- Combining small orders into a large one.
