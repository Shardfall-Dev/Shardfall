# The Winter Ledger

Anniabreen's first long story: six chapters through five towns and all six dungeons, ending in a choice of three. It runs on the
ordinary quest system (`GQD` in `src/game.js`, `STEP_RULES` in `server/src/world/quests.ts`), offline and online alike.

Everything here builds on the lore bible (`docs/lore/LORE_BIBLE.md`): the Long Winter, the Winter Levy, the legends of the six
dungeons and the bible's writers' guide (debts, ledgers, lanterns; no chosen ones; the Crimson Tithe is people making bad bargains).

## Marks

The story is told by the people in it. Nothing below settles a question the bible leaves open (**[U]**):

- Whether the Red Altar ended the Long Winter is **not answered**. The clerk believed it. Astronomer Iska's tide tables say the thaw
  began three nights before the date on his writ. Nobody in the story knows more than that.
- Lord Scottish did not know. He never speaks in the story; the Chamberlain quotes one of the king's own sayings from the game.
- New names (added to the bible's register as **[P]**): **Eustace Hewett**, under-clerk of the Exchange, of Brackenwold; **Padrig
  Hewett**, his brother, a fisher lost to the bell. ⚑ for the owner: the story assumes the Winter Levy was paid off long ago and
  that a forged "second weighing" has run every season since.

## The story

1. **A Clerk's Last Breath** (Sister Ilse, Mercy House, Abeerdoom; the Sunken Bell). Eustace Hewett dies at Mercy House and, as
   the dead do, names who wronged him: himself. "The winter was paid for twice." Aldous Penwright admits a leaf is cut from the
   Winter Ledger. Under the harbour the clerk's drowned brother still has the seal ring ("Tell my brother I kept the ring"), and
   its face is cut backwards.
2. **A Seal Seen in a Glass** (Archivist Venn, Moonglen; Liar's Keep). The False King's court had a seal nobody doubted. The clerk
   read those pages the spring after the Long Winter and copied the levy seal in a mirror. Astronomer Iska dates his writ against
   the tide: the ice had already broken.
3. **Twice Weighed** (Tollin, Mynoc; Hollowdeep). Mynoc paid its levy in ore, and then a "second weighing" every season since,
   marked "for the hill". The carters' tallies on the wall of the old camp and Bess Kettleby's memory agree: the carts went east.
4. **By the Maw** (Quill, Vespar; Gilt Maw). The factor's house that carried for the forged seal kept its second books in the old
   counting rooms. The entry is one word, tithe, and the surety is a Brackenwold name.
5. **The Name She Wrote** (Old Rowan, Brackenwold; Sorrowstone). Rowan buried the clerk's mother and sister in the Long Winter,
   four days before the king's sledges came. The sister was buried with the name of the one who wronged her; the keeper's book
   has it, and it is her brother's, for leaving. His letter at Maeve's inn tells the rest: he walked to Greyspine and asked the
   Red Altar to lift the snow, and has paid its tithe in the towns' coin ever since so that it would not be paid in blood. With
   him dead the coin has stopped, and the Tithe is taking its due off the eastern road.

## The choice

The cut leaf can go to one of three people. Taking one ending shuts the other two for that character for good (`not` on the quest;
`gqShut` in the game, `accept` on the server).

| Ending | Giver | What you do | What happens |
| --- | --- | --- | --- |
| **The Crown's Leaf** | Aldous Penwright, West Bank | Take the leaf to Chamberlain Aldric Vane, then answer the Tithe's collectors in Wyrmhold | The king strikes the second weighing quietly. The towns find the levy lighter and never learn why. The crown remembers you. 60 gold, 10 bandages. |
| **Read at the Charter Hall** | Tollin, Mynoc | Carry word to Quill and Maeve, fight through to Wyrmhold's cages, bind wounds | All four towns hear it on one day. The weighing ends, and so does some of the love for the song about the Long Winter. 45 gold, 20 arrows. |
| **A Candle for a Clerk** | Sister Ilse, Mercy House | Enter Wyrmhold without killing: hide, bind wounds | The leaf is burnt. The forgery dies with the forger. Nobody living knows; nobody thanks you. 20 gold, 15 bandages. |

## Rules of the build

- Eight quests (`WL1` to `WL5`, `WL6K`, `WL6T`, `WL6C`), each once per character and each `after` the one before. No new items,
  creatures, people or art; no change to any price. A character earns 220 gold over the five chapters and 20 to 60 for the
  ending, with bandages or arrows.
- Dungeon steps count the dungeon's own creatures, with the boss worth more, so a strong character can take the short way and a
  party can share the long one. Wyrmhold differs by ending: a fight, a rescue, or no fighting at all.
- Tests: `tests/server/unit/quests.test.ts` (the whole story by the server's rules, the choice at the givers' counters) and
  `tests/abeerdoom-smoke/run.py` block 10j (the page).
