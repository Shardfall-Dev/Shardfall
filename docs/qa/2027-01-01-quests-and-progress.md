# Bug hunt, 1 January 2027: quests and progress after the first hour

On v0.372 (b4e6cc1), on local realms and offline builds. One of four hunts that day; the others took several players together, the world, and screens and browsers.

## Fixed

| What a player saw | Where |
|---|---|
| A hunt from the notice board did not count a creature that the weapon's bleed, venom or second blow finished. Kills by spell and by a pet did not count either, so a mage or a tamer could not do a hunt at all. They do now. | online and offline |
| A hunt that had lapsed or that somebody else had finished still held one of the three places. It was on no board, so it could not be dropped. Offline, three hunts left from yesterday blocked every new one for the whole day. | online and offline |
| Rivets from caches near Mynoc and from a smith's pocket had no metal: no recipe took them, Mara's quest refused them, and they did not stack with iron rivets. | online and offline |
| At the 700 cap, when two skills set to Lower paid for one gain, the page lowered only the first. | online |
| A Greenhand's extra gold lay as a second heap of coins on the body. | online and offline |

| Online, leaving the world or a restart of the server dropped every hunt you had taken, with its count. They are kept now. | online |
| Two hunters may take the same hunt, and only the first to claim is paid. The other heard of it only at the board; now they hear at once. | online |
| On a target card, the press was lost when the creature moved a metre between press and release: 7 of 40 presses of a tenth of a second on a creature moving at 3 m a second. It hit Tame, Pets attack and the rest of the card. Now 40 of 40 count. | online and offline |

That hunts count spells and pets, and that they are kept, was the coordinator's choice. The owner may change it.

## Work orders: the limit goes from 600 to 1,000 gold online

The owner's answer on 1 January 2027 to "Should I raise that limit?": "Yes for smith". 3,000 orders offered to a grandmaster:

| Limit | Smith's orders paying less than the shop counter | Worst order pays | Mean pay |
|---|---|---|---|
| 600 (before) | 33 % | 23 % of the counter | 510 |
| 800 | 17 % | | |
| **1,000** | **10 %** | 39 % of the counter | 699 |
| 1,500 | 7 % | | |
| none | 0 % | | 1,127 |

1,000 is what a shop's purse holds after its refill, so every order it offers can be paid, and the purse's refill of 150 gold an hour still bounds all of it. The orders that still pay less are ones one purse could not buy at the counter in one go either. The limit is one number for every craft: tailors go from 9 % to 3 %, carpenters had none. In single-player it stays 600, because a shop's purse there never holds more.

Effect on the economy (`sim.ts --sandbox`, 30 characters of whom 12 craft, 20 days, seed 1, the code before and after):

| | 600 | 1,000 |
|---|---|---|
| Gold paid for 21 orders | 5,860 | 6,135 |
| New gold a day | 36,250 | 36,886 |
| Recurring gold taken back | 29.0 % | 29.1 % |
| Violations | 0 | 0 |

Work orders are under half a per cent of all new gold. The rest of the difference is chance. Its orders averaged under 300 gold, so few reach either limit; `shop_purses.py` holds the upper bound and passes.

## Economy, first round

`tests/server/economy/sim.ts`, 100 characters, 30 game days, seed 1, through the same runner as the 12-23 runs.

| Run | Gold in the world at day 30 | New gold a day | Recurring gold taken back | Last week | Violations |
|---|---|---|---|---|---|
| 12-23 | 1,138,349 | 37,612 | 31.1 % | 35.1 % | 0 |
| v0.370 | 1,220,375 | 40,346 | 30.2 % | 32.5 % | 0 |
| v0.372 | 1,199,220 | 39,641 | 28.8 % | 33.0 % | 0 |
| v0.372, everyone a Greenhand | 1,237,361 | 40,912 | 29.1 % | 30.7 % | 0 |

The target for gold taken back is 25 to 40 %. The simulation's own characters have no Greenhand standing, so the second v0.372 run gave it to all of them for the whole run. The new gold came to 720 of 1,567,502 looted, because they seldom fight weak creatures. They do no quests, so the quest reagents are in none of these runs. One seed each: differences of a few per cent are chance.

`shop_purses.py`, `trade_routes.ts`, `wild_places.js` and `registry.js --gate` all pass.

## Played without finding a bug

- The quest rules of the game and of the server side by side: 80 characters, 32,000 random steps (accept, hand in, lose things, kills, talks, deliveries in any order, with and without Magery) over 70 quests. No difference in any state or reward.
- A grandmaster smith online: a 10-piece exceptional order taken, two pieces made and handed in, the server killed, the rest handed in, 600 gold and the reward paid.
- 48,400 work orders for every craft and skill: none impossible.
- Lessons at the 700 cap.
- Random presses in every window, offline (about 5,700 steps) and online (about 1,600 steps, with pack, skills and stats on the page compared to the server every 40): no errors, and the two agreed.
- An offline save and reload in the middle of An Edge for Hammer & Mail.

## The Winter Ledger fights again

`tools/combat/quest_walk.ts`, one swordsman. At the Tactics the story first meets you with, iron chain loses nearly every chapter fight alone, and plate wins chapters 1, 3 and the Tithe ending of 6 (three of four each) but not 2, 4, 5 or the King's ending. At the Tactics the game names: chapter 2 at 75, iron 4 of 6, plate 6 of 6; chapter 4 at 95, iron 4 of 6, plate 6 of 6; chapter 5 at 100, plate 3 of 6; the King's ending at 100, plate 2 of 6; the Tithe ending at 80, plate 5 of 6. Three together in plate won chapter 5 and the King's ending three times of three. This is what `docs/design/QUEST_DIFFICULTY.md` asks for, so nothing was changed.

## Two hours by script, in the real page

`tools/qa/journeys.py` on local realms. Page and server were compared all the way: no difference and no page error in any run.

- **A new mage, 120 minutes.** Eight errands, 33 kills, three deaths. Out of reagents and nearly out of money at minute 47 (35 gold), and never able to buy pearls again: 24 gold at the end, fighting with fists. Magery stood at 50.6 from the first half hour on.
- **A new tamer, 120 minutes.** Seven errands, 1,546 gold, one death. Four horses fight well beside them. Half of the presses on Tame never reached the button, which led to the target card fix.
- **A tamer with 76 Taming, 60 minutes.** Three board hunts done by the wolves alone and paid (60, 60 and 80 gold), with the page closed and opened in between. Then the Sunken Bell with four wolves: lost three times, all belongings with it.
- **A mage with 90 Magery, 60 minutes.** In an earlier run three board hunts by spell, paid the same way. The Sunken Bell alone in leather: lost. Without book or money the rest of the hour showed little.

These last two show that the first Winter Ledger dungeon is not for one mage or tamer alone in leather, as for a swordsman in iron. The script casts and bandages but does not draw creatures out one by one as a person would.

## For the owner to decide

- **Standing up beside what killed you.** At the outlaws' Ashfen shrine the tamer was restored at 26 % health with hostile creatures still beside the shrine, and died within seconds, more than 70 times in about six minutes. The script always accepted at once; a person could walk on as a ghost. Nothing protects somebody who was just restored. A few seconds in which creatures hold back would end it. Not changed.
- **A new mage's second hour.** With the reagents from every quest a mage still runs dry before the hour is over, and then has no way back that the script found.

## Not tested

Real phones, browsers other than Chromium, the hosted realm, and the economy with characters who do quests. The plays were by a script that presses the page's own keys and buttons, not by a person.
