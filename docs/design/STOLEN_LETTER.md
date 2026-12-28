# The Stolen Letter: a newcomer's first real adventure (quest LT1)

Owner, 2026-12-27: asked what a new player's first real adventure after the king should be, chose "The stolen royal letter": a thief outside
the gate holds a letter and his own small loot; return it, sell it or keep it. Optional, one new errand, no new land.

## What happens
1. Lord Scottish, at the first audience, says a thief ran out by the North Gate with a letter. The arrow leads to Sergeant Hale, as a
   suggestion: nothing is accepted for anybody, the journal lists the other work, "Stop tracking" ends it. Before this the arrow went to the
   trade's own first errand; that comes next, after the letter (`abFirstLead`, `gqNextLead`).
2. Hale gives LT1. Anybody may take it, once, at any skill and in any order with his other work.
3. One thief stands on the grass outside the North Gate, off guarded ground (`TUT_SPOT.letter`). He speaks as you come near, and again when he is
   losing: that second line is where a player hears that somebody buys the letter.
4. On his body: the letter, 18 gold, 4 bandages and worn leather leggings (60 per cent). It is the first body a newcomer loots.
5. The letter, one way of three, each final:

| Ending | Where | Pays |
| --- | --- | --- |
| returned | Sergeant Hale | 35 gold and 5 bandages |
| sold (`end: 'sell'`) | Nell Cutter, dock fixer, on the Silver Net quay | 50 gold |
| kept (`end: 'keep'`) | in the bag: "Break the seal and keep it", asked once more before it is done | the opened letter, which can be read; no shop buys it |

Hale and, at later audiences, the king have a line for each ending. No ending costs standing, closes other work or marks the player: it is a
choice, not a test.

## The fight
A real one: unlike the market rats nothing stops his blows at 12 hit points, so he can kill. A Greenhand keeps what they carry at death and the
thief is there again. He has 36 hit points and hits for 3 to 6; with less than 30.0 in the weapon in hand he has fewer (`SF.practiceHp`, as the
first rats). A blade, an arrow, a spell and a pet all count.

## Rules that keep it honest
- **Paid out once a character.** The thief's things are made only for the character whose step his fall moves (`drillHaul`, server
  `creatureRemains`), and that step is then done, so he never rises for them again. Someone who is not on the errand finds an empty body.
- **The letter is nobody's goods.** `SF.ITEMS.royal_letter`: no price, no trade, no drop, no bank, no hold (`SF.keepRefusal`), stays at death. Only someone on the errand without one may
  pick it up (`quest`, `questHold`), or it would sit in a stranger's pack for good.
- **Never stuck.** If the body is gone, Hale's man has found the letter ("Say the letter is lost"), one at a time, and not while the letter is in
  the bank (v0.356 let it in): then the line and the arrow lead there. A second sealed letter from that time is set aside at load (`SF.questSpare`,
  server `item_quarantine` reason `spare_quest_item`); an opened one is never touched.
- **Several at once.** Each has a thief of their own. One whose owner has finished or left stays for whoever on the errand is fighting him. Only the one
  whose kill it was is told that the letter lies on a body (`letter` on `actor.enter` and `remains`); a bystander learns nothing.
- **One ending.** Online the server decides all three (`counter { op: 'quest', act: 'claim' | 'sell' | 'keep' }`), in one write with the items. `sell` only
  beside Nell, `keep` needs nobody. `quests.LT1.end` remembers which.
- **Money.** All in, 53 gold returned, 68 sold, 18 kept, once for each character. An ordinary early errand pays 15 to 45.

## Data for the next such errand
`GQD[id].ends` gives a quest other endings (`sell` with its buyer, `keep` with nobody), `TUT_PRACTICE[key].loot` and `.talk` give its foe something to
carry and to say. Both are exported to the server with the quests.

## Checks
`tests/world-smoke/stolen_letter.py` (offline, with a mage's and a smith's fight by keys only), `tests/server/unit/quests.test.ts` ("The Stolen Letter"),
`tests/server/stolen-letter.test.ts` (four players at once over real sockets: three endings, full pack, bank, death, a dropped line, a restart).
Whether real newcomers like it is not known until it is live: see the day counts in `docs/server/NEWCOMER_STEPS.md`.
