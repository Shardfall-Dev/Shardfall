# Anniabreen Online

(Working name until 2026-12-14: Shardfall. The repository, build file names `Shardfall_vX.Y.html`, storage keys and `SF.*` keep the old name on purpose; see `docs/STANDING_DECISIONS.md`.)

A T2A-era Ultima Online-style 2.5D isometric sandbox RPG for phones, built as a single-file web game.

## v0.375 — A breath after death, and more gold for new mages

- **Creatures leave you be for 8 seconds** after you are restored to life at a shrine or by a healer, outlaws too. It ends at once when you or your pet attack, begin a spell that fights, steal or provoke. Players are not held back by it. In a playtest a tamer who stood up at once beside hostile creatures at the outlaws' shrine died over 70 times in six minutes.
- **A mage's first ten errands pay 100 gold more each** (Magery 30 or more; the market rats do not count). In a playtest reagents ran out for good at minute 47; with this they lasted to minute 88 after six errands, and each further errand buys about ten minutes more.
- Tests: `tests/server/unit/greenhand.test.ts`, `tests/server/unit/quests.test.ts`.

## v0.374 — The game is played online

- The public realm's title no longer offers a game played alone. If you played alone in this browser, the title says that your character is still saved there; nothing is deleted.
- If the server does not answer, the page says so and offers **Try again**.
- The test realm now runs with `ONLINE_ONLY=true`, as production will. The offline build stays for tests and capture.

## v0.373 — Bug hunt: several players and the world

- **Party:** when the leader leaves, the lead goes to a member who is there, not to one whose place is only being kept. A deleted character no longer holds a place.
- **At the edge of the screen** you see what really happens to the others: their deaths, clothes, names, mounts and emptied bodies.
- **Pets:** the Pets window follows a pet that heals by itself or goes back to following after a fight.
- **Taming together:** the animal keeps still until both tamers are done.
- Tests: `tests/server/several-players.test.ts`. Notes: `docs/server/SOCIAL.md`, `docs/server/PETS.md`.
- **You stay in sight.** Hearths, shop signs, statues, pillars, big trees, towers, moongates, two-storey roofs and the castle gatehouse turn see-through while you stand behind them. Of 74,495 walkable spots beside scenery in the towns and dungeons, 1,247 hid you almost completely; 53 are left, where several see-through walls stand one behind another and you show faintly.
- **Creatures and people no longer walk through each other.** Two meeting head-on now step to different sides, and bodies that overlap push apart.
- **Two townspeople no longer stay standing inside each other:** whoever goes to the next stop first steps away, however near that stop is.
- **A new disguise never gives one of your last twelve names again.**
- **A ship that turns no longer breaks off** the spell or work of those aboard.
- **Hired vendors.** Hiring one now opens its window and says so at once (the answer came a moment before the vendor and was dropped). Your open vendor window shows a sale: the sold thing is gone and its gold is there.
- Tests: `tests/world-smoke/hidden_behind.py`, `tests/world-smoke/crowdwalk.py`, `tests/e2e/house_flow.py`, `tests/server/unit/vendors.test.ts`, `tests/server/unit/crowd-steer.test.ts`, `tests/server/unit/disguise.test.ts`, `tests/server/unit/townsfolk.test.ts`, `tests/server/unit/ships.test.ts`, `tests/magery-smoke/disguise.js`.
- **Upright tablets and small windows:** the online bar no longer lies over the quest line, your health bars or the minimap. Where it would, it takes two rows in the room between them.
- **Upright phones:** the message lines end before the Interact button instead of running under it.
- **World map:** on a new character's first map the goal marker covered "West Bank". Its tag now goes where no name is written, town and land names move clear of its cross and seal, and a building's name stays under its building.
- Tests: `tests/layout-smoke/online_hud.py`, `tests/map-smoke/run.py`.
- **Hunts from the notice board** count whatever you bring down: by weapon, by its bleed, venom or second blow, by spell, or by a pet or summon beside you (20 m). A friend's kill still does not count.
- **Online, a hunt you took is kept while you are away** and through a restart of the realm, with its count. While nobody who took it is in the world, its poster may take it down.
- **A lapsed hunt frees its place.** You may hold three hunts. One left from yesterday (single-player), or one somebody else finished (online), was on no board to claim or drop, and still kept you from taking another.
- **Work orders pay up to 1,000 gold online** (they stopped at 600). About one in ten of a grandmaster smith's orders now pays less than the shop counter would for the same pieces; it was one in three. In single-player the limit stays 600, because that is all a shop's purse holds there.
- **Two hunters, one hunt:** whoever took the same hunt hears at once that somebody else was paid for it.
- **Loose rivets are iron rivets.** Rivets found in caches near Mynoc, or in a smith's pocket, carried no metal: no recipe and no quest took them, and they lay in a heap of their own.
- **At the 700 skill cap** the page shows every skill that paid for a gain. When two skills set to Lower paid for one, the second looked too high until you came back.
- The new player's extra gold lies in one heap with the creature's other coins.
- **A press on the target card counts** while the creature moves. About one press in six on Tame or Pets attack was lost when the creature took a step under it.
- Played without finding a bug, the economy run on v0.372, and what was not tested: `docs/qa/2027-01-01-quests-and-progress.md`.
- Tests: `tests/server/unit/contracts.test.ts`, `tests/server/unit/work-orders.test.ts`, `tests/server/unit/greenhand.test.ts`, `tests/magery-smoke/contracts.js`, `tests/magery-smoke/workorders.js`, `tests/ui-smoke/run.py`, `tests/rules.test.js`, `tests/skills-gain.test.js`.

## v0.372 — More gold and reagents for new mages

- **Every quest pays reagents to a mage:** with Magery 30 or more, 10 black pearls and 10 nightshade on top of its reward, once for each quest.
- **More gold for new players:** while you are a Greenhand (your first 5 hours), weak creatures that carry gold carry 6 to 12 more when you kill them. Older characters get what they always got.
- Two mages played an hour with both and kept casting to the end. They first ran short at minutes 46 and 56, and town errands topped them up.
- Tests: `tests/server/unit/quests.test.ts`, `tests/server/unit/greenhand.test.ts`, `tests/world-smoke/first_hour.py`.

## v0.371 — Reagents for new mages

- **A First Spell** and **The Lamps of Moonglen** also pay 10 black pearls and 10 nightshade each: twenty Arcane Arrows in all. In two one-hour playtests a new mage was out of reagents and money by minute 22 to 33, because nearly everything near town that they can kill carries no gold. Shop prices are unchanged. It is a first help, not a cure: with it a third mage still ran dry, at minute 34.
- Test: `tests/server/unit/quests.test.ts`.

## v0.370 — Seven journeys, one hour each

- **Hale's barracks rats fight back online.** Online they stood still beside a recruit; now they come at you first, as Hale says.
- **"You strike by yourself. Stay beside it."** shows only when your blade can reach. A step too far away, the line tells you to move closer.
- **Interact beside Tobias** does what your errand asks: it opens the forge while the dagger is still to be made, and hands the dagger to Tobias once it is.
- **Tame** stands on an animal's target card for everyone who has begun Animal Taming, no longer behind the ⋯ button.
- **Saddle Up** counts the horse you came on.
- **A target that got away** online no longer keeps your attack for ever: "Your target got away.", and the next creature you attack is struck. "Attacking" stands only on the one you are attacking.
- **A mage is told when their spells stop teaching** Magery, and which circle would; the spellbook lists the circles that still teach.
- Tests: `tests/server/target-got-away.test.ts`, `tests/magery-smoke/outgrown.js`, `tests/server/barracks-rats.test.ts`, `tests/world-smoke/guidance.py`, `tests/abeerdoom-smoke/run.py`. Playtest notes: `docs/qa/2026-12-29-seven-journeys.md`; the player script is `tools/qa/journeys.py`.

## v0.369 — The Cemetery Gate pays at the gate, and the arrow finds the gate

- **The Cemetery Gate.** The longest walk of Sergeant Hale's first errands (443 m there and back) paid 10 gold, and only once you were back. The restless skeleton now carries a purse of 15 gold, for whoever puts it down with their own blade, once. Hale adds 15.
- **On the way.** When one errand is ready to hand in and another you hold is close by, the arrow goes there first and says so. The skeleton and the letter thief are 73 m apart: both errands together were 795 m of walking, now 461 m.
- **The line of help** now speaks up in the skeleton fight too: how to strike, and when to bandage. By Hale's rats it no longer tells a mage to throw a spell, which never counted there.
- **A few errands at a time.** Sergeant Hale put up to six pieces of work on one page. A giver with more than three now shows what you have in hand and a few that suit you; **Ask what else there is** shows all the rest. Nothing is locked and nothing has to be done first that did not before.
- **Shoulder to Shoulder** takes two players, so it is offered only when another player is near or you are in a party.
- **After a moongate** the arrow to the nearest trees, water or ore looks again at once. It could point at the old place for up to 15 seconds.
- **Newcomer counts:** the server counts, as day totals only, which errands new players take, finish and leave open (`docs/server/NEWCOMER_STEPS.md`).
- Evidence: `docs/audits/2026-12-30-first-hour-time-to-reward.md`. Tools: `tools/qa/quest_pace.py`, `tools/qa/hale_round.py`.
- **Round the wall, not through it.** The golden arrow leads to the next gate or corner when a wall, a moat or a fence stands between you and your goal, and the map's dashed line bends the same way. From the barracks to the cemetery that is the castle gate, the drawbridge, the road and the cemetery gate. It only points: nobody is walked anywhere, and with nothing in between it is the plain arrow it was (`wayRound`, `src/leads.js`).
- **The door the arrow marks.** The mark stands in the doorway now, not two metres out in the yard, and Interact beside that door opens it even with a guard at your elbow. A step out of reach it names the door, not somebody behind the wall. At a shop's shut door Interact opens the door, not the shop you have just closed. A click on a door in reach opens it even where the shop's sign hangs across it.
- **Named from afar.** The arrow names the person you go to, not "The door · 937 m", and it stays on screen while you stand in a doorway.
- **Dry feet for the Royal Guard.** The two guards of the drawbridge stood in the moat, and the Exchange Bridge watchman in a lamp post. `tests/world-smoke/npc_stands.py` now checks where every person in the realm is put.
- **What a Greenhand keeps.** The map's key, the journal and Brine Road Gate say that a Greenhand keeps their belongings outside the walls too, and for how long.
- **What a bandage failed at.** A failed bandage says it failed to heal, not that it failed to stop bleeding, for you, for others and for pets.
- Report: `docs/audits/2026-12-29-qa-01-07.md`.
## v0.368 — Your place in a party is kept

- **A reload or a lost signal no longer ends your party.** Your place is kept for five minutes from the moment the line dropped, also for a Greenhand, whose body leaves the world after ten seconds. The others are told, the Party window shows who is missing, and a leader who comes back still leads.
- Leaving the world on purpose from a safe place leaves the party at once, as before. The others can always leave, and a leader can remove a missing member.
- Server and page; no save or database change. Rules: `PARTY.keepFor` in `server/src/world/party.ts`, docs in `docs/server/SOCIAL.md`. Tests: `tests/server/unit/party.test.ts`.

## v0.367 — Bandage bar online, and buttons out of each other's way

- **Your own bandage shows online.** The bar under your feet runs for as long as the server works on the bandage, its slot is lit, and the help line stops asking you to press what you have already pressed.
- **Chat log** no longer hides behind the online bar on smaller windows and in the handheld (Steam Deck) size.
- On a phone held upright the target frame leaves the errand's help line readable, and **Cancel** for a held spell has moved to the edge of the screen: it stood where the person beside you stands, so tapping them let the spell go.
- **A party invitation no longer shuts your bank, shop or trade.** With a window open the invitation waits: press Party on your own target frame to answer it.
- An archer who attacks from too far is told to move closer, no longer to walk up and strike.
- Tests: `tests/layout-smoke/online_hud.py`. Playtest notes: `docs/qa/2026-12-29-phone-pad-party.md`.

## v0.366 — A chat log you can open

- Missed what someone said? Press **Chat log** by the minimap: every line said near you since you opened the game, with its time and who said it.
- A gold number on the button counts the lines you have not read. The log stays shut until you press it.
- It holds only what you could hear. Players you ignore are left out.

## v0.365 — Snow no longer lies on open water

- **Sea and rivers in the snow.** When snow lay on the ground, open water looked like a chessboard: the snow cover was cleared off only a small box in the middle of each water tile, so white corners stayed. The whole tile is cleared now (`wxTileOut`, `src/weather-fx.js`).
- Tests: `tests/world-smoke/weather_sea.py` (snow on the grass by the sea, none on open water, checked at the tiles' corners).

## v0.364 — The phone buttons as they were, and Dismount out of Sprint's way

- On phones **Dismount** stands well above Sprint, so a thumb going for Sprint no longer lands on it.
- The words stay inside the Dismount and Attack buttons, the ping no longer splits the online bar's buttons, and the empty strip under the mana bar is gone.
- On phones the message log is shorter (three lines) and does not repeat the same line.
- Upright, the two-row action bar and its buttons are back as they were before v0.363. The start-page line about playing sideways stays, and the log stays off your character.

## v0.363 — A clearer view on a phone held upright

- The message log now sits under your character's feet, so it no longer covers you, your name or the person beside you.
- The action bar is one row of six upright (the 7–12 button shows the rest), and Interact and the other buttons stand lower.
- The start page says how to play sideways when an app holds the screen upright: open the page in Safari before you start.
- Phones held sideways, tablets and computers are unchanged.

## v0.362 — You are seen on the king's drawbridge, and no spell is cast on the run

Two reports from a player (28 December).

- **The drawbridge to Lord Scottish's castle** no longer hides you. Its planks were drawn over anyone on the half by the gate. The near chain still hangs in front of you, the far one behind.
- **No spell can be prepared while you move.** Lesser Mend and Arcane Arrow (book, scroll or wand) were allowed at a slow walk, and online nothing slowed you, so they could be cast at a full run. Now you stand still for every spell, and then walk or run with it ready for about 30 seconds, as before.
- **The magic teacher** in Abeerdoom says it as it is.
- Tests: `tests/world-smoke/drawbridge.py`, `tests/server/unit/magic.test.ts` (all 64 spells, scrolls, a wand and a charm, walking and running).
## v0.361 — A title that says what is wrong

A player could not get past signing in with the Brave browser, on 27 and 28 December, and Chrome worked at once. Real Brave 1.101 plays the game with Shields at their defaults, and neither strict Shields nor all of Brave's own block lists stop anything of ours, so what stopped it in that player's browser is **not known**. What we could mend:

- **The title says when the server's answer did not arrive**, what to try (in Brave: Shields, by name) and offers Try again. Before, it quietly came up without the guest start.
- **Someone already signed in is told so on the title**, which also explains why there is no guest start there.
- **A lost question is asked the last time in an older way** (XMLHttpRequest), which some things that get in front of the page leave alone. An answer that is cut short counts as lost too.
- **For the realm's owner:** the report of a lost request says whether it was stopped at once (something in the browser) or after some seconds (the line), and whether it was Brave (`docs/server/NEWCOMER_STEPS.md`).
- Tests: `tests/world-smoke/sign_in_lost.py`; it also runs in Brave (give its path as the browser).

## v0.360 — When the line drops just after you sign in

A player's sign-ins were all accepted, but they never got to make a character (27 December). The page lost its next questions to the server, took that for "signed out" and showed the sign-in form again.

- **No more going round in circles.** If the server cannot say who you are, the page says so, tells you that you need not sign up or sign in again, and offers Try again. The sign-in form comes only when you really are signed out.
- **A lost question is asked again**, twice, before you are told anything. What changes something is still sent once.
- **Characters that did not load** have a Try again button.
- **For the realm's owner:** a request that never got an answer is listed with the browser errors (`request`, "No answer to GET /api/session"), so the next one leaves a trace (`docs/server/NEWCOMER_STEPS.md`).
- Tests: `tests/world-smoke/sign_in_lost.py`.

## v0.359 — The first hour, checked again

Fixes from the independent audit of v0.356 (`docs/audits/2026-12-27-v0356-gameplay-edge-cases.md`, with what became of each finding).

- **The line of help tells the truth.** With no mana or no reagents it says so, names another spell that is ready, or your weapon. It names the button or key a thing really has on your keyboard, the Legacy controller and each set of the Layered one, and says when it has none. An archer is told to stand still, not to stay beside the foe.
- **Next hostile (Q, RT)** goes to your errand's foe first when only a harmless animal stands closer. A wolf at your side still comes first, and pressing again walks the list as before.
- **The king's letter stays with you.** It goes into no bank and no hold, so nobody ends with two. If you had already banked it, the errand line sends you to the bank.
- **The arrow leads to the body with your letter**, not to another hunter's or an empty one.
- **Several players after the letter at once:** a thief no longer vanishes under your blows because somebody else has finished.
- **The opening rewards** come as soon as there is room, also when you only swapped something heavy for something light.
- **For the realm's owner:** a first errand sold or kept now counts as a first errand done, like one returned.
- Tests: `tests/world-smoke/guidance.py`, `tests/server/stolen-letter.test.ts`, `tests/server/unit/quests.test.ts`; `tools/qa/first_adventure.py` plays from the character creator to the end of the letter with inputs only.
## v0.358 — Taming that is not a grind

- **Animal Taming rises faster:** three times as readily up to 60, easing to half again as readily at 100. From 50.3 to 53 takes about 35 tries, not 100.
- **More animals to tame near the towns:** herds of horses, timber wolves, black bears, grey wolves and great harts near each of Abeerdoom's gates and round Mynoc, Vespar, Moonglen and Southwatch. The strong pets are as rare as before.
- **A beast that comes at you can be tamed.** It holds still while you try. One that you or your pet has just struck is still too angry, and any blow ends the attempt.
- Measured before and after with a tamer in the real server world (`tools/progress/taming_pace.ts`, `docs/design/TAMING_PACE.md`).

## v0.357 — Whose horse is it

- **A horse you are given says how to ride it.** After a trade that brings you a horse, the log tells you to stand beside it and double-tap it, or select it and press Ride.
- **Someone else's horse says so.** Double-tapping it did nothing, and the Ride key claimed you had no horse. Both now name the owner and say that a horse changes hands through Trade.
- **The Pets window counts control slots:** how many of your five are filled, how many each pet takes, and the followers that are not standing beside you (the horse you ride, a bonded pet's spirit). The refusal says how many slots the animal needs and how many you have free.
- Tests: `tests/server/unit/pet-trade.test.ts` (a traded horse is ridden by its new owner at once and stops filling the giver's slots), `tests/keys-smoke/petwin.py`, `tests/keys-smoke/dblclick.py`.

## v0.356 — The Stolen Letter

A new player's first real adventure after the king (owner's choice, `docs/design/STOLEN_LETTER.md`).

- **The king has lost a letter.** At the first audience he says so and the arrow leads to Sergeant Hale. It stays a suggestion: other work is in the journal as before.
- **A thief outside the North Gate**, with something to say and a real fight in him. A blade, a bow, a spell or a pet will do.
- **The first body worth looting:** the letter, a small purse, bandages and worn leather leggings.
- **What you do with the letter is yours:** return it to Hale (35 gold and 5 bandages), sell it to Nell Cutter at the docks (50 gold), or break the seal, read it and keep it. One of the three, once, and people remember.
- **Attack goes for your errand's foe** when only a harmless animal stands closer.

## v0.355 — Where new players' visits end

- **For the realm's owner:** the morning post and the Game Master page now say how each new player's visit ended (pressed Leave, closed the page, lost the line, after an error, server restart), how long they had played, which errand they stood before, how many were back after a break, and how many came back on a later day. Day totals only, no names (`docs/server/NEWCOMER_STEPS.md`).

From the new-player report of 27 December (`docs/audits/2026-12-27-new-player-retention-v0353.md`, notes in `docs/design/NEWCOMER_TIPS.md`).

- **One line of help under your errand**, for a Greenhand: how your own character fights (a mage is told about the spell, not the fists), when to bandage, how to put on the first cap, which button talks or opens the door, how a ghost comes back. It names your keys, your thumb buttons or your controller's buttons, and goes with "Stop tracking".
- **The first rats suit the hand that fights them.** With little fighting skill the practice creatures of the opening have fewer hit points; from 30.0 they are as before.
- **Attack does what you meant.** The first press no longer stands down a fight that began by itself, and with another creature picked it goes to that one. Never to a person, a pet or a friend.
- **A full pack keeps the reward.** The opening errands pay as soon as there is room, once, and the journal shows what is waiting with a Claim button.
- **The journal** counts the opening errands, keeps what the king said, and shows other ways to go once you have done three.
- **Easier to see:** a tree or lamp in front of you fades, names stand back while a practice creature is near you, and Talk waits until you can see the person.
- **Practice creatures** leave no empty window to loot, and the yard sends only as many rats as you still need.

## v0.354 — Weapon changes, the capital's watch, the Winter Ledger's fourth chapter, the way to the king, and a new-player opening

- **Changing weapons** between blows no longer brings a slow weapon round sooner: a weapon put on is ready once its own delay has passed since your last blow. Changing after that costs nothing, as before. Game and server alike (`SF.swingEquip`).
- **Abeerdoom's guards** come when they are called from far down a street. The capital's watch was meant to answer from 120 m, but a guard more than 24 m away gave up as soon as he set out (`server/src/world/watch.ts`, `src/npcfight.js`).
- **The Winter Ledger: By the Maw** is easier for now. Quill gives you five antidotes against the serpents' poison, and two giant serpents are enough instead of three. Measured in `docs/design/QUEST_DIFFICULTY.md`.
- Tests: `tests/combat.test.js`, `tests/combat-smoke/swaps.js`, `tests/abeerdoom-smoke/life.py`, and in `tests/server/unit/` `watch`, `procs` and `quests`.

The first walk of the game, from the rats at the market to Lord Scottish, is easier to follow and has something on it.

- **The golden arrow stays until you are there.** It used to vanish as soon as its goal came into view. Now it stands over the goal and points down at it, with the name and the metres. It also shows the way to the market rats.
- **The drawbridge:** from beside the bridge the arrow pointed across the moat. It now leads onto the bridge first.
- **The Big One:** after the three market rats a bigger one waits up the lane, on the way to the castle, for 25 gold and leather gloves.
- **Shorter words:** the Greenhand welcome no longer covers your character on a phone.
- **Counts for the realm's owner:** how many newcomers finish the rats and how many meet the king (`docs/server/NEWCOMER_STEPS.md`).

## v0.353 — A night of bug hunting: pets, fights, towns, quests, items and controls

- **Pets.** A horse hurt almost to death is no longer lost when you get off it. A pet with no room beside you comes back when there is room. Another player's pet or summon wears a neutral name, red only when it is after you. A rare coat is named when you tame the animal online too.
- **Coming back.** Entering the world works whatever has happened in the realm. After a reload or a dropped line you see again what still works on you (boons, wards, night sight, a disguise, poison, the spell you hold), and a ghost can still report its murderer. Fires, dug chests, false walls, camps and event props that went while you were away are gone from the screen too (`World.welcomeBack`, `owTilesAll`).
- **Shrines.** Interact beside a shrine binds your soul there online, as offline, and "Return to shrine" takes you to it, also after a restart (`resurrect { at: 'bind' }`).
- **Fights.** A Deep Wound also lessens healing spells. Messages name the creature that did it.
- **Dungeons.** The False King splits into two reflections online. Your own body beside a locked chest or a station answers the interact key first, so your lockpicks are never out of reach.
- **Smaller.** "Bandage other" works from the Abilities page and on a selected pet. War traps go off with sight and sound for everyone near. Tending somebody in disguise does not give their name away.
- Tests: `tests/online-buttons.test.js`, and in `tests/server/unit/` `pet-safety`, `pvp`, `disguise`, `combat`, `summons`, `ships` and `wards`; `tests/server/fence.test.ts`.
- **Macros online.** The Recording strip no longer lies under the online bar, so Stop can be pressed. Open windows lie over it. The Attack, War and Interact buttons are recorded too, and the Macros window has Stop and Cancel for controller players.
- **Trade.** Escape cancels a trade like its ×; it used to hide the window and leave the trade open. Pressing Trade again brings back a trade covered by another window.
- **Phones.** Lifting the finger after a long press on an action bar slot uses nothing. Left-handed and upright, Say is no longer under Last, Target and Self. A narrowed window keeps its title.
- **Smaller.** The controls hint reads "Shift+E". Quick Bind shows one tooltip. The controller reaches the guest's Keep your character window. The live page no longer says "at least under a minute".
- **Signposts point the right way.** Every arrow on a sign was written for a map with north at the top and shown on a view where north lies up and to the right, so "↑ Mynoc" sent people beside the road. Arrows now follow the screen, on the sign and in the journal.
- **Guards** no longer stand in walls, shelves or each other, a chase goes through a house's doorway instead of stopping at the wall beside it, and standing guards keep out of the way of the rounds.
- **Townsfolk** in the inns and at the wells no longer stand inside each other. Criers and neighbours only speak of what their town has: no inn at Southwatch, no quay at Mynoc. A murder in a dungeon is cried by the town above it. Stables hold hay, not market stalls.
- **Distances in words:** a body, a party member or a goal in a dungeon is named by its place, never by a made-up number of metres.
- **At sea,** Interact opens a body on deck before the hold, and the hold no longer offers to stow the skill journal, which never leaves you.
- **Weather** carries on over a roof: the journal no longer says "The weather clears." on every stair in the rain, and upstairs you hear it. Two quest lines and the wiki said Wyrmhold lies east; from Moonglen it is south.
- **Looks:** snow lies round graves and lamps and is seen from upstairs, the quest mark stands above a name and not on it, the lodger is dressed, and the game page has its tab icon.
- **Server:** the scan of who is near forgets places nobody stands in; memory used to creep up as people walked about and now stays level.
- Tests: `tests/map-smoke/run.py`, `tests/magery-smoke/boards.js`, `tests/ships-smoke/run.py`, `tests/world-smoke/weather_sea.py`, and in `tests/server/unit/`: `watch`, `watch-shifts`, `watch-floors`, `townsfolk`, `folktalk`, `roadlife`, `boards-escort`, `crowd`, `gather`, `murder-news`.
- **Pets after a server crash.** Two animals of one character could end up with the same id, and one of them was dropped at the next login. Each now gets its own. Tests: `tests/server/pets-campaign.test.ts`.
- **Hired vendors.** A vendor whose house is gone goes home and leaves its goods and gold in its hirer's bank, instead of standing on land where someone else's new house could shut its hirer out. An empty contract of hire says what is missing. Tests: `tests/server/unit/vendors.test.ts`, `tests/e2e/house_flow.py`; `docs/server/VENDORS.md`.
- **Contracts board.** A post that is refused says why, and a press the server cannot take is always answered.
- **Books.** Signing takes in every page and the title you have typed; if a save is refused, your text stays in the window. Tests: `tests/magery-smoke/dyebooks.js`.
- **Guild charter.** The box opens with the charter in it, so Set cannot wipe it by accident.
- **Deleting an account** waits until its characters have left the world and are saved, and says so. Before, a body could be left standing with nobody behind it. Tests: `tests/server/guests.test.ts`, `tests/server/beta-keepsake.test.ts`.
- **House signs.** An owner with a long name gets "Wilhelmina's cottage" when the full name does not fit, never a word cut in half. Tests: `tests/server/unit/housing.test.ts`.
- **Offline houses.** A piece you had raised lies flat again once it leaves the house. Tests: `tests/housing-smoke/offline.py`.
- One charge is "1 charge" on rune tomes and in rune libraries, and a dye tub says "1 use". Tests: `tests/server/unit/notes-tomes.test.ts`.
- For builders: in the conservation test (`npm run test:conservation`) every bot now plays again after a restart; about half used to be left outside.
- Friends who formed a party before asking for **Shoulder to Shoulder** or **Nobody Walks Alone** had to leave it and join again. A party you are already in now counts.
- So does a traveller you took on before asking for **Safe Passage** or **Nobody Walks Alone**.
- A giver waiting for something that is in your hand now says to put it in your pack. Tobias says to forge another if your dagger is gone.
- Test: `tests/server/road-quests.test.ts`.

## v0.352 — Entering the world works every time

- Signing in or reloading no longer stops on "Entering the world" after certain things have happened in the realm. Test: `tests/online-buttons.test.js`.

## v0.351 — Gear sets, the bank restock, a live page of who is playing, and macros

- **Macros.** Eight per character, up to twelve steps each: spells, skills, items, targets, pet orders, gear sets, one exact weapon. Press Record and play, or pick the steps from a list; name them, move them, take one out.
- **One press, one step.** The next press does the next step, then it starts over. No loops, timers, pauses or conditions, and a macro cannot hold another macro. A target step pressed while the spell is still being prepared waits for the next press.
- **Any button.** A macro goes on a key, a mouse button, the action bar, a controller position or a phone's bar. Its slot shows the picture of the next step.
- Online nothing new can be done with it: each step is the same single command as its own button, checked by the server, which only keeps the lists (`kit { macros }`).
- Design `docs/design/MACROS.md`. Tests: `tests/keys-smoke/macros.py`, `tests/server/unit/loadout.test.ts`, `tests/server/movement.test.ts`.
- **Gear sets.** Save what you wear as one of five sets, name it, and put it all back on with one press. A set remembers the exact pieces, never "a sword like that one". What is in the bank, broken or gone is left out and named; the rest goes on. Not within 10 seconds of a fight.
- **Restock from the bank.** Make a list of what you want to carry (100 bandages, 50 ginseng). Beside a banker one press tops the backpack up from the bank, as far as the bank and the weight limit allow, and says what was short.
- **One window, any button.** Gear sets and restock opens from the backpack and the bank. Sets, restocking and the window can go on a key, a mouse button, the action bar, a controller position or a phone's bar like any other action.
- Online the server checks every piece and every unit, journals a restock as a bank move and keeps the lists with the character (`game.characters.kit`, a new migration). Old saves load with empty lists.
- Design `docs/design/GEAR_SETS.md`. Tests: `tests/server/unit/loadout.test.ts`, `tests/server/bank-journal.test.ts`, `tests/server/movement.test.ts`, `tests/keys-smoke/loadout.py`.

- **`/players` on the realm, behind a password, made for a phone:** who is in the world, where, since when, playing or idle, time played, quests, guest or signed up, and the site, country and device they came by; below it the new players of 30 days and 14 days of totals. It keeps itself up to date.
- The owner's own characters and our tests are marked and not counted. No email, address or account id is sent to the page, and search engines are told to stay away.
- Nothing to set up: the server makes the password and sends it with the address to the private Discord channel of the player alerts. `PLAYERS_PAGE_PASSWORD` sets another. `docs/server/LIVE_PAGE.md`.
- Tests: `tests/server/live-page.test.ts`, `tests/server/unit/whereabouts.test.ts`.

## v0.350 — Where new players come from, and pets that come with you

- **The first alert about a new player says where they came from:** the site or app whose link brought them (YouTube, Discord, Reddit, our website and so on), the country, and phone, tablet or computer. The morning post has the day's totals.
- **Game Master page:** "New players" lists everybody who joined in the last 30 days with the same facts, guest or email, and the time played; the newcomer counts can be read by site, country and device.
- A visitor who comes to the website from elsewhere and then presses Play counts for the site that sent them. Nothing is stored in the browser.
- Only the site's name and the country are kept, for 30 days on a new account, never an address; the privacy notice says so. How to read it: `docs/server/NEWCOMER_STEPS.md`.
- Tests: `tests/server/unit/steps.test.ts`, `tests/server/steps.test.ts`, `tests/site-smoke/pages.py`.

- **Pets come with you wherever you go online**: down a dungeon's stairs and back out, up a house's stairs, through moongates and Rune Gates, by Rune Recall and by ferry, when they follow or guard you and are within 24 metres. At stairs they always waited at the entrance, and elsewhere only those within 6 metres came, though they trail farther than that behind a rider. One left behind all the same catches up by itself. Pets told to stay or stop still wait.
- **Arriving inside a house by Rune Recall, Blink Step or a Rune Gate shows its furniture at once**, and its crafting stations work at once. A player who had not walked in since coming online stood in bare rooms until the first step.
- Dismissing a summoned creature says that it fades away; it said it was released into the wild.
- The box of a held spell stands above the House sign and Decorate buttons and a ship's helm bar; they covered it.
- Tests: `tests/server/unit/travel-matrix.test.ts`, `tests/server/unit/housing.test.ts`, `tests/server/unit/summons-spells.test.ts`, `tests/housing-smoke/decorate.py`.

- **A smith's armour.** The givers and the journal say to wear armour a smith has made for the Winter Ledger's fights and the six dungeon stories. In shop armour nobody finished one alone in the measured runs.
- **Honest numbers.** "A Seal Seen in a Glass" names Tactics 75 (was 45), "By the Maw" 95 (was 65), and "The Name She Wrote" and "The Crown’s Leaf" say they are for company of three or more. It is a warning: anybody may still take them.
- **Your pet's kill counts** for the Winter Ledger's dungeon steps, when you are alive and within 20 m, and so does a summon's. Tamers could not play the story.
- Measured in `docs/design/QUEST_DIFFICULTY.md`. Tests: `tests/server/unit/quests.test.ts`, `tests/world-smoke/quest_ways.py`.

## v0.349 — A horse keeps its colour, and the Winter Ledger in company

- **A horse (any tamed animal) keeps its colour** when you ride it, get down, stable it, claim it, trade it, turn it into a deed, or leave the game in the saddle. The ordinary coat came from the number an animal has while it stands in the world, and it gets a new one every time it steps back in. The coat is now the animal's own (`coat` on the pet's row, `SF_RAREHUES.coatOf`; rows without one keep the coat they are first seen in). Onlookers see the same coat under the rider, and a creature's body lies in the coat it lived in.
- **Ride and Pack are on the card of your own animal**, as the stablemaster says; they were on no card, so on a phone there was no button to mount.
- **Letting a pet go asks twice, and never guesses.** Dismiss on somebody else's summoned creature let your own first pet go for good. Their creatures now show no orders, and with several pets you must choose one.
- Phones held upright: turning the phone, or a keyboard opening, no longer puts "Turn your phone sideways" over a running online game; a ghost's bar shows Help, Options and Leave again; the Pets button no longer lies over the ghost panel; the house plan bar is one row and stays under an open window; a second line of effects (poisoned and four more) is no longer hidden behind the errand line.
- "Right here" in the journal and on the map means within 2 metres, the reach of a forge; it said so from 4 metres away.
- Tests: `tests/server/unit/mounts.test.ts`, `tests/pet-smoke/run.py`, `tests/layout-smoke/hud.py`, `tests/online-buttons.test.js`.

- **A party shares the kill.** In the Winter Ledger's dungeons, a last blow by a party member within 20 m counts for you too. Three friends used to need three times the kills. Quests that ask for your own weapon, board hunts, deeds and loot are not shared.
- **Sorrowstone asks for less:** two pale wraiths, or one grave knight, instead of twice that. It is still a place for company (`docs/design/QUEST_DIFFICULTY.md`).
- Tests: `tests/server/unit/quests.test.ts`, `tests/server/winter-ledger.test.ts`.

## v0.348 — The quests played on foot, with monsters at full strength

- **A mage can play the Winter Ledger.** The story is offered to every trade, but only a weapon's own blow counted, so nothing a mage killed for it did. A last blow by spell now counts for its dungeon steps and for the footpads, and the steps say whose blow counts. Quests that ask for your own weapon still do.
- A creature that falls to your weapon's second hit, wide swing, bleed or venom counts as your weapon's kill, as the second hit always did offline.
- **"Another’s Stall"** says where hired vendors are found, and its arrow points at one in sight. It used to lead back to Hal, who had nothing to say.
- **Attack, pressed quickly,** goes to the enemy beside you when the one you were attacking has run off. Those presses did nothing for as long as you kept pressing.
- How hard the dungeon quests are for the character they are offered to: `docs/design/QUEST_DIFFICULTY.md`, measured with `tools/combat/quest_walk.ts`. No numbers were changed.
- Tests: `tests/server/unit/quests.test.ts`, `tests/world-smoke/quest_ways.py`, `tests/keys-smoke/targeting.py`.

## v0.347 — From login to the last quest, in Abeerdoom and beyond

### Login and Abeerdoom

- **Coming back.** A browser that was signed in to an account shows Sign in first, above the guest start. Before, a player who had signed out, or had kept their guest character from another device, was offered a new, empty guest. The server tells the page so from the cookie it already keeps (`Guests.returning`); nothing new is stored in the browser.
- A name that is reserved or kept for somebody leads back to the name field, like one that is taken.
- **"Out of Sight" can be finished.** The first try at hiding works while the quest is open; it was one chance in a hundred every ten seconds.
- **The golden arrow** points at hares for the first taming, at rats for the first bandage when you are unhurt, at game for the camp fire meal, and at the bank a traveller in your care asked for, by ferry over the water. In every dungeon it leaves a room that is empty for the next one.
- Taming reaches as far as the game shows while an animal moves.
- Greta lends a pickaxe for "First Iron" to who has none, and Edwin gives six logs for the crook, enough for a failed try or two. Pressing E beside dungeon stairs says to walk onto them. The lines about your starting trade no longer offer a lesson you have done.
- Clearer steps for the first spell, the first taming, hiding, lessons and the crook. A traveller is named in full.
- Tests: `tests/world-smoke/first_hour.py`, `tests/e2e/guest_flow.py`, `tests/server/guests.test.ts`, `tests/server/unit/stealth.test.ts`, `tests/server/unit/quests.test.ts`.

### Every quest outside Abeerdoom, played online to its reward

- **Boats and ferries count as ways.** The golden arrow now leads to the captain or ferry whose crossing is shortest, and it finds a way to a place as well as to a person: dungeons over the water had a straight line across the sea. "Word for Moonglen" pointed at the boat to Abeerdoom, and any crossing finished its first step.
- **No more dead ends.** Vespar and Brackenwold have no workbench and Brackenwold no still, so "Cloth for the Wounded", "Arrows for the Wardens" and "Rowan’s Winter Shelf" sent you back to the giver; the arrow now leads to a bench or still, and the text says where. Marshroot, a fire for Pell’s fish and the way back out of the Sunken Bell have arrows too. Ash lends one iron shard, Pell three kindling.
- **Tollin’s ratmen are really there.** The nearest lived 900 m from Mynoc. Two small posts of them now live on the open ground by the old workings (`OLD_WORKINGS`, `src/wilds.js`).
- **Interact does what the work asks.** It takes the vein, tree or herb the arrow points at and not the crop beside it; it no longer reopens a keeper’s window at a vein beside them, no longer argues about the door while you stand in a shop doorway, and cooks at your campfire on the shore instead of fishing again.
- Selecting a herb patch broke the target card and every refresh of the screen after it.
- Tests: `tests/world-smoke/quest_ways.py`, `tests/server/unit/quests.test.ts`.

## v0.346 — Bugs found by playing the first quests online

- **The golden arrow was missing online** for steps that send you to someone who gives no work: "Speak to Sela", "Ask in Vespar" (a bard's first suggestion), "Speak to Old Cray", "Speak to the Chamberlain", "Show Dena your bar" and "Give Mara 4 rivets".
- **"A Plot of One's Own" can be finished by everybody.** The surveyor's rod refused guests and anyone who already had a house. Looking at land is open to all; placing a house has the same rules as before.
- From the middle of Abeerdoom the wood and campfire quests pointed back at their giver; the arrow now finds the trees outside the walls.
- With several quests in hand the arrow goes first to the one that is ready to hand in, and no longer to work that needs a second player.
- Esc puts away the house plan, the surveyor's rod and the decorating bar online, as they say it does.
- An item's tooltip no longer stays on the screen after its window closed. "All 1 slots are in use" reads "Your one character slot is in use".
- Tests: `tests/world-smoke/first_hour.py`, `tests/e2e/house_flow.py`, `tests/server/unit/quests.test.ts`, `tests/server/unit/housing.test.ts`.

## v0.345 — Which ad brought which players

- An ad's link to the online game ends in `utm_content=a` or `b`. The day's totals now also say, for each ad, how many opened the game, pressed Play, started as a guest, entered the world and played one and five minutes (`server/src/ops/steps.ts`, `tools/web/steps.js`). Any other value is ignored.
- The morning post in `#player-alerts` has a line for each ad, and the Game Master page a table. Players see no numbers.
- Totals only. A guest's account carries the ad's letter until five minutes of play, six days at most; the privacy notice says so.
- One migration, additive (`game.accounts.came_by`).
- Tests: `tests/server/steps.test.ts`, `tests/server/unit/steps.test.ts`. Design and limits: `docs/server/NEWCOMER_STEPS.md`.

## v0.344 — Deeds, and titles to wear for them

- **A Deeds page in the journal** (`src/deeds.js`, `src/deeds-ui.js`, `docs/design/DEEDS.md`): 49 deeds with your progress, in six groups: first times, the deep places, named foes, masteries, work and roads, the wilds. "Within reach" shows the three nearest to done.
- **Titles for the harder ones.** Wear one in front of your skill title ("Crowncracker, Adept Swordsman"); others see it on your paper doll at once. Beta Veteran stays until you choose another. A borrowed name or shape hides it.
- Recognition only: no gold, items, power or levels, and nothing says how many others have done a deed.
- Works offline and online, on phones, and for guests, whose deeds stay when they add an email. Online the server counts (`server/src/world/deeds.ts`), from what it resolved itself. A dungeon's lord, an altar's champion or a named foe counts for everyone who fought it and their party beside them.
- Characters from before are given, once and in one line, what their skills and finished work already show.
- A skill that reaches its next rank now shows to others without a new login.
- One migration, additive (`game.characters.deeds`).
- Tests: `tests/server/unit/deeds.test.ts`, `tests/server/deeds.test.ts`, `tests/world-smoke/deeds.py`.

## v0.343 — Something to do after the first few quests

- **Where next?** (`src/leads.js`). From the third finished quest on, the giver's window and the journal offer a new player up to three ways to go on, each with a reason, the way there and the pay; one press sets the arrow. The quest just handed in stands first in the window, so the choice is seen.
- **Every trade gets its own bigger work.** Fighters were told nothing after the wolves; mages, tamers, healers and craftsmen were sent round the bank and notice-board lessons. Now a mage is pointed at the college, a tamer at a horse of their own, a smith at Mynoc.
- **Archers** go to the footpads with their bow, not to the sword drills: Footpads in the Outer Fields no longer waits for The Cemetery Gate.
- **The arrow to somebody over the water** leads to the moongate, ferry or boat, not straight across the sea.
- **Coming back** with nothing in hand names the next piece of work.
- New players only, while they are Greenhands; Stop tracking and Hide suggestions still end it.
- Tests: `tests/world-smoke/first_hour.py`, `tests/keys-smoke/firsthour.py`, `tests/server/unit/quests.test.ts`.

## v0.342 — Play before signing up, and what beta players keep

- **One press and you are in the world** (`src/guest.js`, `server/src/auth/guests.ts`, `docs/server/GUESTS.md`). The realm's title suggests a name; tick that you are 16 or older, press Play now, and a ready-made swordsman stands in Abeerdoom. No email. "Choose my own look and skills first" opens the creator instead.
- **Keep the character.** A guest character is deleted after 7 days. Adding an email and a password, in the game or on the characters screen, keeps the same character with everything on it, and the running game goes on.
- **Fair to everyone else.** Guests take no beta place until they add an email, hold at most half of the world's places, never stand in the waiting line, and cannot start where a banned player just played. They cannot own houses, vendors, contracts, bounties or adverts, or swear to a side.
- Switched on with `GUEST_PLAY=true`.
- **Everyone who plays the beta keeps something** (owner, 2026-12-25; `docs/server/BETA_KEEPSAKE.md`): at launch the names of the characters they played are still theirs, and each of their characters gets a beta cape (royal blue with a gold hem) and the title Beta Veteran. No gold, no other items, no power: the cape protects like a plain cape and cannot be sold, traded, dropped or lost. It needs a confirmed email address and a character that has entered the world, so a guest earns it by adding an email.
- **The list exists before any wipe.** The realm notes when an account first plays and keeps a one-way code of its confirmed address, never the address. `npm run beta:list` carries the list to the launch realm, which refuses the kept names to everyone else.
- The promise stands on the website, in the FAQ, on Create an account and above your characters.
- **Leaving the world** says what is still in hand, or what could come next.
- Offline, a dragon no longer breathes in the first moment of a fight it starts by itself (`src/dragons.js`).
- Two migrations, additive.
- Tests: `tests/server/guests.test.ts`, `tests/e2e/guest_flow.py`, `tests/server/beta-keepsake.test.ts`, `tests/server/unit/beta-keepsake.test.ts`.

## v0.341 — One Play button

- **A clean way in** (`src/creation-ui.js`, `src/online.js`). The realm's title has one button, Play. Playing offline and the Game Master sign-in wait under "Other ways to play", which stands open for somebody with an offline character. Signing up takes an email address and one password, which can be shown; the display name (still on the Account screen) and the repeated password are gone, and so are the "Alpha" labels. The offline build keeps both ways to play.
- **Discord** is one press away on the title, in Help, in How to play, when the connection ends and after leaving the world.
- **Where newcomers stop** (`server/src/ops/steps.ts`, `tools/web/steps.js`, `docs/server/NEWCOMER_STEPS.md`): the server counts how many people a day open the page, press Play, sign up, confirm, make a character, enter, and play for 1, 5, 10 and 30 minutes, and collects the errors their browsers meet. Totals only, nothing about who. Yesterday's numbers are posted each morning in the private Discord channel, and the Game Master screen shows two weeks.
- Tests: `tests/server/steps.test.ts`, `tests/server/unit/steps.test.ts`, `tests/e2e/online_flow.py`.

## v0.340 — No player counter

The online bar no longer says how many players are nearby, and the screen you see while entering the world no longer counts or lists who else is there. The Help window and the answer to a guide call no longer say how many Greenhand guides are in the realm (owner, 2026-12-25: a small number makes people leave). Game Masters still see who is online.

## v0.339 — A full hour as a newcomer

Sixty-one minutes played online in one sitting as a new swordsman, and what got in the way (`src/leads.js`, `src/online.js`, `docs/server/QUESTS.md` "Leads"):

- **You strike back.** Online, a creature that bites you while you stand in war mode with no target becomes your target, as offline. The second and third market rat used to bite for half a minute while you stood there, sword out. Never from peace, never on a person or a pet, and not on a creature you called the attack off yourself.
- **Interact picks what is beside you.** Inside a shop, an open door waits for the shopkeeper in reach instead of swinging shut (from the doorstep or right at the doorway it still closes and opens), someone or something still selected across the square no longer blocks what is at your feet, and water you did not choose no longer comes before a ferryman.
- **Arrows go where the work is.** To the moongate or the ferry when the work says travel, to the forge, fire, bench or still when it says make, to deer when Maeve wants sinew, out of the gate for a campfire. Inside a dungeon the arrow leads down to the work; it used to say "the way out" all the way.
- **Hard work says so.** The Winter Ledger's chapters are open to anyone but are dungeon fights; below the Tactics they are made for, the giver and the journal say so, and no lead points back at them. After the footpads a fighter is pointed at Hale's wolves.
- **A Greenhand wakes whole.** Restored to life, a Greenhand has full health; everyone else still comes back at a quarter. A first death used to cost minutes of standing still.
- Tests: `tests/world-smoke/first_hour.py`, `tests/online-buttons.test.js`, `tests/greenhand.test.js`, `tests/server/unit/combat.test.ts`.

## v0.339 — The first fights are quicker and nearer

- **A footpad stands and fights.** Offline it judged every newcomer too strong and ran for 13 of a fight's 15 seconds; online it ran once badly hurt. It no longer runs, in either game.
- **A quicker fight:** 30 hit points (was 40), defence 30 (was 40), 7–11 damage (was 8–12). A fresh swordsman wins in about 11 s of blows (16 before), a fencer in about 14 (21 before). A master still needs about one blow. Loot and the worn leather are unchanged.
- **Nearer the start:** two posts of footpads by each of Abeerdoom's gates, 70 to 135 m out, off the roads (`WILDS_FIRST`, `src/wilds.js`). From the market the nearest is 225 m on foot, about 42 s at a run (was 392 m, about 74 s). A Greenhand is left alone until they strike first.
- **Online, a badly wounded fighter limps** (0.7 of its speed, was 0.85), as it always has offline. A wounded wolf used to run as fast as a walking player and was never caught; now a walk catches it in about 4 s. This holds for every kind that breaks off when hurt: wolves, cougars, bears, hounds, bandits, alligators.
- Nothing stronger moved and no older spawner moved. Tests: `tests/world-smoke/wilds.py`, `tests/server/unit/starter-kit.test.ts`.

## v0.338 — The first hour does not run dry

Minutes 10 to 60 played online as a stranger, a fighter on a phone and a blacksmith on a computer, and the places where they stood lost (`src/leads.js`, `docs/server/QUESTS.md` "Leads"):

- **A next lead.** Handing work in used to leave the errand line empty. A Greenhand is now pointed at one more giver (the follow-up, else work for their skills, else what is near). It is a hint: nothing is accepted for you, and Stop tracking ends it. The "opens in a later build" lines on finished work name real work instead.
- **A hunt's arrow goes to the hunt.** Footpads, ratmen, skeletons, wolves, harpies, wild horses, trees, fishing water and the ore for Brega: the arrow showed the way back to the giver; it now goes to the nearest place, and on to the next when a camp is empty.
- **Who teaches a skill.** The Skills window names the nearest teacher under each skill that can still be taught, how far and which way; press it and the arrow leads there. A character whose trade has no starter errand (a tinker, a tailor) is told who teaches it.
- **A dagger for the unarmed.** Crafters, gatherers and healers started with bare hands and could not put the first three rats down. Wrestlers and mages still start with empty hands.
- **Interact** talks to the errand's own person when they are in reach, not whoever stands nearer. **The forge and anvil** open on Smelt while you carry ore and no bars.
- Online the giver's window really closes after Accept when the work is elsewhere (the server's next message opened it again).
- A Greenhand who is badly hurt for the first time is told which button bandages.
## v0.338 — Every skill has a teacher in Abeerdoom

- **Nell Cutter**, the dock fixer on the Silver Net quay, now also teaches Snooping, Stealth, Remove Trap and Poisoning. Anyone may learn; there is no guild. Stealth still needs 80 Hiding first, and Remove Trap 50 Lockpicking and 50 Detecting Hidden.
- **Runa Tracewell, watch tracker**, in the Eastward Watch House, teaches Tracking and Detecting Hidden. **Old Jem Threadbare, beggar**, on Exchange Square, teaches Begging.
- Lessons go up to 33.0 at the usual price, offline and online. No new shop.

## v0.338 — A ping when somebody plays
## v0.337 — Something waits by the stairs down

- One new piece stands near each dungeon's stairs down, on every level that has them: the Bell's three drowned bells, the Liar's wall of masks, the Maw's gilded robber, Sorrowstone's walled skulls and Wyrmhold's oath stone, each lit in its dungeon's colour. Pictures only; Hollowdeep has none. Rendered in Blender, 0 Ludo.

## v0.337 — A ping when somebody plays

- The realm server posts a short message to a private Discord channel when somebody starts playing: the character's name and whether they are new. The owner and test accounts are left out, quick returns do not repeat it, and Discord being down changes nothing in the game (`docs/server/PLAYER_ALERTS.md`).

## v0.335 — A fight in the first minute

- **Rats at the Market.** A new character in Abeerdoom has its first fight where it arrives: three market rats come at it, and putting them down pays 15 gold and a leather cap on the spot, with no giver and no window. Their bites stop at 12 hit points, so they cannot kill; any kill of yours counts, a spell too; it is done once. Then the king's errand follows as before. Offline and online (`GQD.RM1` in `src/game.js`, `docs/server/QUESTS.md`).
- **Play Online first.** On the realm's own page the golden button is Play Online, a visitor who is not signed in lands on Create an account (I already have an account is right under it), and a first character walks straight into the world. The offline build keeps its title as it was.
- The giver's window closes after Accept when the work is somewhere else, and the Hearthwake greeting waits until a newcomer's first two minutes are over.
- Online, a practice creature no longer gives up because its recruit stands on town ground (it now fights back, as offline).
## v0.335 — Sign-up answers are the same in every case

- Creating an account, sending the e-mail again and "Forgot your password?" answer the same thing after the same two seconds, whatever the address. A sign-up with an address that already has an account sends its owner a link to choose a new password; the account is not changed.
- Pressing twice no longer spoils the e-mail on its way. When a newer e-mail has replaced an older one, opening the old link first no longer spoils the new one.
- Closed beta: 10 password resets a day from one connection and 250 sign-ups a day in all, so the daily e-mails are not used up (`docs/server/BETA_CODE.md`).

## v0.335 — Bugs found by playing the realm with several characters

Played online by two to four characters at once, on a computer and a phone: killing, looting one body together, revival, trading, decorating, giving a house away, sailing with a crew, levers and mimics, guilds, the town crier, thieving, deleting a character and the warband, with lines dropped in the middle.

- **A house given to you:** pressing Accept could do nothing, and the offer ran out. The answer now waits its turn like every other house button.
- **The House sign button** kept a house's old name after it was renamed or given away.
- **Decorating on a phone:** the bar was a tall column over the middle of the house. It is now a low, wide bar at the bottom.
- **Trading:** gold you typed but had not Set went back to the old sum when the other side changed its offer, and an item a thief had just taken from you was still listed to offer.
- **The warband's news** says "the Trollgate hungerers are mustering", no longer "is".
- Tests: `tests/e2e/house_flow.py`, `tests/server/unit/warband.test.ts`.

## v0.335 — Sign up without a beta code
## v0.336 — Places worth finding in the wilds

- **32 small places** in the emptiest parts of the wilds: ruins, abandoned camps, wayside shrines, hidden stashes. Each has a cache that fills again some hours after it is taken, and something to read. None is marked on the map.
- **16 named enemies** hold half of them. One able fighter can beat any of them; they come back in about an hour, and each has a trophy for your house that nothing else drops (about 1 kill in 25, for show only).
- **Every region has its own goods**, in the caches and now and then on its stronger creatures.
- Online and offline. No house plot is lost, nothing near Abeerdoom's gates changed, old saves load. `WILD_PLACES=off` stops the caches online.
- Design, map and numbers: `docs/design/WILD_PLACES.md` (spoilers). Check: `node tools/economy/wild_places.js`.
## v0.336 — A tinker in Abeerdoom

- **Odo Cogwell, tinker**, works at Oakheart Joinery in Abeerdoom. He teaches Tinkering up to 33.0, sells the tinker's tools and buys like every tinker, offline and online. Before, the nearest tinkers were in Mynoc and Vespar.
## v0.336 — No more stutter every few steps on a phone

- The ground, and snow that has settled, are painted ahead of you a small piece at a time. Before, a whole strip was painted in one frame every four tiles or so.
- Your own clothes stay loaded while you walk. Once a phone's picture limit was reached they were unloaded and loaded again without end.
- Measured in Safari's engine and Chrome, not on a real iPhone: `docs/qa/PHONE_STUTTER.md`.

## v0.336 — Sign up without a beta code

- A realm with `BETA_CODE` set to `open` asks new players for no code. They still tick that they are 16 or older and that characters are wiped before launch, confirm their e-mail, and the account limit holds. A code that somebody still types is accepted.
- Nothing changes until the setting is changed (`docs/server/BETA_CODE.md`).

## v0.334 — Smooth on a laptop's built-in graphics

- On Windows a page cannot choose the graphics card: Chrome draws every page on one, on a laptop usually the chip built into the processor. A computer that cannot keep up now draws less by itself:
  on a fast screen every second refresh, evenly; then calmer water, no mist, no long shadows; last, and only on a very large picture, the view comes a little closer.
- **Options > Detail** decides: Full never lowers anything, Low does it at once. Computers that keep up see no change.
- When the game has had to draw less, it says once how to give the browser the faster card in Windows, or that the browser draws without any card. The same text stays under Options > Detail.
- `src/detail.js`; numbers and method: `docs/qa/PC_GRAPHICS_PASS.md`; tool: `tools/perf/gpu_bench.js`. Tests: `tests/perf/fps-smoke.py`, `tests/perf/pc-pace.test.js`.

## v0.334 — A mistyped sign-up address can be put right

- **Check your email** now shows the address the link went to, says to check spam and that it comes from support@anniabreen.com.
- **Wrong address? Change it** goes back to Create an account with everything you typed.
- **Send it again** sends the same e-mail once more, at most once a minute.
- A likely slip such as `@gmial.com` or `.con` is asked about once before the account is made; pressing again keeps it as typed.

## v0.334 — Nightshade and spider silk cost 1 gold

They cost 3 before. They are the two reagents of Inflict Harm, so a new mage's kills roughly pay for the spell (owner, 2026-12-24). The low scrolls made with them cost 1 to 3 gold less. `MG.REAGENT_PRICE` in `src/magery.js`.

## v0.334 — Mining, chopping, fishing and smithing are animated

Working at a node or an anvil now moves the body, and others see it online. Mining and fishing use new motions (Kimodo), chopping uses Quaternius `TreeChopping_Loop` (CC0), and the anvil uses the war hammer swing the game already had. The tool takes the weapon's place while you work, the shield is put away, every armour layer is drawn, and the blow lands as the chips fly. There is a new fishing rod model. The work pictures are fetched only when somebody works and let go afterwards. Sources, licences and how to re-render: `assets/art/motion/work-moves/README.md`, `tools/art-pipeline/build_work_moves.py`.

## v0.334 — You see other players at work

Online, another player's mining, chopping, foraging, fishing and crafting moves the body and throws the same chips, splashes and
sparks as your own, both on one clock (`src/npc3d.js` `toilAt`). The server sends no strokes: twice a second it tells those in view who began, changed or ended their work
(`server/src/world/toil.ts`, `docs/server/GATHERING.md` "Seen at work"), never the recipe or the result, and nobody hears of a hidden
worker. With 200 bots, 120 of them working, the tick was 7.3 ms on average without it and 7.1 to 7.2 ms with it (one-minute windows).

## v0.334 — Doorways no longer catch you

- **Walk at a door a little askew and you go through** (issue #732). Before, about one such walk in four met the far side of the frame and slid off along the wall; now about one in a thousand does, at the steepest angles. The rule is in `shared/movement.js` (`walk`, `EASE.back`), one step for the offline game, the online page and the server, so there is nothing to correct afterwards. It covers keyboard, phone stick, controller and right mouse, and every doorway, passage and gate up to about three metres wide.
- Only an opening with something on both sides draws you in: at the open end of a wall you slide the way you lean, as before. Walls and shut or locked doors hold.
- **Pets and escorted travellers** take a doorway the same way. Townspeople, guards and adventurers follow planned paths through the middle of doors and are unchanged.
- Test: `tests/server/unit/movement.test.ts` walks at every door in the world, open and shut. Nothing in it is random.

## v0.334 — The banner war and houses, played online by several browsers

Issue #734: neither had been played by real browsers against a real server. Both have now, with the server killed in the middle.

- **Banner war: whoever stole a town's standard was never told that they carry it**, so **Set down the standard** did not appear and it could not be planted, unless they happened to open the banner stone on the way. The bearer now hears of every change: stolen, taken up, set down, dropped, returned.
- War-weary skills are no longer explained with "it is set to Lower" (only a skill you set to Lower says so); a slain guard is slain by a name, not a number; it is the sheriff who hires the next one; clocks no longer read "71 h 60 min".
- **A number box that has the cursor** when its window is drawn again (the other side of a trade changes its offer) keeps its number chosen: 300 typed over the 0 was becoming 3000 gold.
- **Houses:** a button pressed within a quarter of a second of the last one waits its turn instead of being lost ("A moment…"); a double tap still counts once. The old owner's open sign follows when the house is given away, and an open sign always follows a paid week.
- Tests: `tests/e2e/house_flow.py` (four browsers) and `tests/e2e/war_flow.py` (two a side and one outside the war), run by the Server workflow. They share `tests/e2e/realm.py` and `tests/e2e/realm_server.ts`.

## v0.333 — No more long freezes when you enter the world

- The world is now built in small slices while you look at your characters, make a new one or wait at the title with a saved one, and the snow and the ground are drawn piece by piece behind the loading cover (`worldAhead`, `GCACHE` in `src/game.js`, `hwMaskSteps` in `src/hearthwake.js`). The world itself is the same, tile for tile.
- Route searches, the travelling bards' roads and the first look at a person's clothes have a time limit per drawn frame.
- Processor slowed 4 times, on an emulated phone: online, the longest pause in the character list went from over 2 to about 0.3 seconds and after Play in a busy inn from about 1.4 to 0.6; offline, starting went from a 12 second freeze to at most 1 second. Not measured on a real phone.
- Numbers and method: `docs/qa/ENTRY_PAUSES.md`.

## v0.333 — Open fixes from the merge audit

- **Online, armour and weapons you are no longer strong enough for go to your backpack** (FMR-007, SF-QA-030), as they do offline: when a strength spell runs out, a hex lands, Strength is given up at the stat cap, or you come back into the world. You are told which piece. Nothing is dropped on the ground, and a ghost is left alone.
- **Chat cuts a very long word between whole characters**, so an emoji or an accented letter at the end of a line is no longer broken in two (SF-QA-006).
- **The message log shows a line that repeats at once a single time with a count** ("×3"), on the screen and in the Log window (QAF-070).
- `/api/health` and `/api/config` name the build and the git commit the realm runs (FMR-010); `tools/audit/release_check.py` compares it with `main`.
- CI (FMR-008, FMR-009): the ship, housing and craft-recipe rules, the trade-goods and inn-seat checks and the two-browser road test now run on every pull request; a new `gates` job runs the crafting, shop, trade-route and weapon balance gates; `.github/workflows/economy.yml` plays the 30-day economy once a week.
- Docs: trackers, QA registers and the marketing truth table say what is really in `main`; 25 QA reports and five design documents that existed only on branches are in `docs/qa/archive/` and `docs/design/archive/`.
- Tests: `tests/server/unit/boons.test.ts`, `tests/server/unit/chat.test.ts`, `tests/server/auth.test.ts`, `tests/craft-recipes.test.js`.

## v0.333 — Outlaws and adventurers get back to their bodies

- An outlaw or adventurer going back for its own body walked the last few metres straight at it, and stood there until the body decayed if a rock, a tent or a fence lay between (the 24-hour test found Mott the cutpurse at the rock in his own camp). It now finds the way round.
- A body nobody can reach is given up after five minutes of trying in all. The old limit of 150 seconds never ran out, because the stuck watchdog started it again every minute.
- Offline game only; the realm server counts this time its own way and is unchanged.
- Test: `tests/world-smoke/bodyreclaim.py`.

## v0.333 — The game in iPhone Safari

Played in Safari's own engine for the first time (WebKit on Linux, iPhone size; no real iPhone yet). What it found, fixed for Safari and
with nothing changed in how Chrome looks or plays, except that sideways on a phone with a notch the Skills window is wider:
- tapping the minimap or your own frame did nothing; it opens the map and your window now
- drawing in town went from about 17 to 27 frames a second there, because the HUD is only written when something on it changed
- pages no longer zoom on a pinch, a double tap or a small text field, and windows fit above Safari's bars
- iPhones older than iOS 16.4 refused the whole script; sound that comes back stuck after a lock or a call starts again at a tap

What was played, what was only reasoned, and what still needs a real iPhone: docs/qa/IPHONE_SAFARI.md. Check: `tests/webkit-smoke/run.py`.

## v0.332 — Sign-up: the person who opens the e-mail chooses the password

- An address that was signed up more than once before it was confirmed now ends on **Choose a new password**: the e-mail is opened, the password is chosen there, and only that one works. Signing up once, or again with the same password, is as it was.
- The sign-in page says what to do when a confirmation e-mail was opened on another device and the password is not accepted.
- "Forgot your password?" on an address nobody confirmed yet follows the same rule.
- Switched on by `SUPABASE_SERVICE_ROLE_KEY` (GitHub environment secret, `staging` and `production`); without it sign-up works as before. No new setting, no database change.
- Tests: `tests/server/signup-password.test.ts`.

## v0.332 — The first minutes in town take less memory

- Every piece of clothing, armour, hair and weapon is a sheet of pictures that is about 90 % empty. Each is now cut to its painted part when it is first needed, unpacked in the background where it can be, and closed again when nothing has used it for a while (`src/figcuts.js`; the painted parts are measured by `tools/art-pipeline/hero3d_boxes.py`). Same look.
- The small map keeps the 160 by 160 tiles around you instead of a picture of the whole realm.
- After a minute in Abeerdoom on an emulated phone: 148 to 155 MB of canvases instead of 245 to 269, and 80 to 170 MB less for the page. Not measured on a real phone.
- Numbers and method: `docs/qa/PHONE_MEMORY_PASS.md`, part 2. Test: `tests/perf/memory.py`.

## v0.332 — A long walk no longer fills a phone's memory

- Every creature and outfit you met stayed in memory for as long as the page was open. Now only the painted part of a creature's pictures is kept, and what nobody near you needs is let go and loaded again before it is seen; a creature that appears without warning is drawn standing until then (`bsPack`, `artNear`, `h3Far` in `src/game.js`, `n3Near` in `src/npc3d.js`). Same look.
- After five minutes from town through the wilds and two dungeons and back, on an emulated phone: 333 to 363 MB of canvases instead of 865 to 876, and about 300 to 500 MB less for the page. The start in town is as heavy as before. Not measured on a real phone.
- Numbers and method: `docs/qa/PHONE_MEMORY_PASS.md`. Test: `tests/perf/memory.py`.

## v0.332 — Packs surround you, and cowards run for help

Enemies fight a little smarter, offline and online alike. Loot, spawns and creature numbers are unchanged.

- **Packs surround you** (`PACK`, `packFlank` in `shared/movement.js`). The leader of a pack comes straight on and each follower takes its own side of you. Kill the leader and the rest come straight on; with water or a wall at your back they stay in front of you.
- **Cowards fetch help** (`FETCH` in `shared/movement.js`). Bandits, hounds and dire wolves already broke off when badly hurt. Now, if another of their kind stands idle within about 35 m and you are not in the way, they cry out and run there. Up to two come to where the blow fell, look round, and fight whoever they notice. Kill the runner on the way and nobody comes; hide and they go home. Those who were fetched never fetch others, and one creature does it at most once in two minutes.
- **New players:** a Greenhand is never surrounded and nobody fetches help against one. Within 350 m of Abeerdoom's gates nobody fetches help, and footpads never do.
- Online the cry is the event `combat { k: 'cry' }` (`docs/server/COMBAT.md`).
- Tests: `tests/server/unit/pack-surround.test.ts`, `tests/server/unit/fetch-help.test.ts`, `tests/world-smoke/packsurround.py`, `tests/world-smoke/fetchhelp.py`.

## v0.332 — Townspeople talk about the weather and come in out of the rain

- **Small talk that fits** (`shared/folktalk.js`, both games): lines follow the hour, the sky, what the person is doing and recent trouble in town (a creature at the gates, a crime somebody saw). One speaks, a neighbour answers about 3 s later, and nobody repeats a line among a town's last eight. They greet a passer-by within 5 m, never somebody hidden.
- **Rain:** strollers and people out on the square go to the inn, or home, about 15 s apart, and come out again after two dry minutes. Work goes on in the rain. Shops, banks, trainers and quest givers keep the hours they had.
- **Longer evenings:** townspeople stay at the inn until about 20:30 to 21:15 (they went home at 19:00).
- Speech bubbles are drawn after every name and bar, so no label covers them.
- Design `docs/design/TOWN_DAYS.md`, server `docs/server/TOWNSFOLK.md`. Tests: `tests/world-smoke/town_days.py`, `tests/server/unit/folktalk.test.ts`.

## v0.332 — Choose how your house looks

- The sign of your own house has a "House looks…" page, online and offline: six roofs, five limewashes for the whitewashed cottage, six gardens, window hours, four floors and a fireplace. Each new choice uses up a deed that a crafter makes (ten deeds across Carpentry, Tailoring, Tinkering and Blacksmithing; plain looks from skill 50, the finest from 75 to 82). No shop sells or buys them. Going back as built is free. Only the owner chooses; everyone sees it.
- Houses that already stand get a lived-in doorstep, a chimney and smoke morning and evening. Size, rooms, storage and upkeep do not change.
- Every kit building: the dotted pale line across shingle roofs is gone, and granite walls no longer glitter at night.
- No new art files and no Ludo credits (`src/houselooks.js`). Design: `docs/design/HOUSE_LOOKS.md`. Test: `tests/housing-smoke/looks.py`.

## v0.332 — Six small things after the first hour

- **Window buttons:** online, a second tap on Bag, Gear, Spells, Skills, Help or Options shuts the window it opened.
- **Bank:** your own things come first, then the banker's offers, then work that is still locked. Work in hand stays on top so it can be claimed.
- **Action bar on a sideways phone:** always one row of six slots with a button for the other six, instead of two rows on narrower phones. Buttons stay at least 44 px where the screen has room (a 568 px wide phone keeps about 38 px, as before). Where the row has no room for the settings button, the slot chooser has "Bar settings".
- **Bandage other** has a small figure on its icon, so it is told from Bandage self.
- **Quest titles** say the skill in words ("Magery 1.1 or more", "Mining, no skill needed yet") instead of "Mining 0".
- **Buying** says what, how many and the price ("Bought 10 × Bandage for 20 gold.").

## v0.332 — A first hour on a phone, smoothed

A new player's first hour was played online on a phone-sized screen, sideways and upright, with a second player and once at computer size. These are the things it tripped over.

- **Signing up:** a refused form keeps the ticked box and says why right above the field to mend.
- **Two fingers:** while one finger walks, a second one can tap a creature or a person in the world (buttons already answered it).
- **Finding the way:** the golden arrow and its words keep off the buttons, the message lines and your own name. A returning newcomer who has taken no work yet is pointed at the suggested giver again.
- **Interact online:** beside a guard or a townsperson it talks to them, beside a bare body it says nothing is left, and after dealing with a smith it opens the anvil you stand at instead of his shop again.
- **Reading:** speech bubbles stand clear of the message lines, or the lines fade while someone speaks. On a phone the newest messages also show over an open window (`winNote` in `src/hudfit.js`). The quest step you are on and the Greenhand note are dark enough for parchment.
- **Fitting the screen:** the action bar's slot chooser and settings no longer run off the top. Upright, another player's name can be read beside Trade. Sideways, the ghost box no longer covers the ghost.
- **Hand-ins:** a shopkeeper's last words stay up instead of the window jumping to Buy.
- **Tests:** `tests/keys-smoke/firsthour.py` has a check for each of these. The key, gamepad, daylight and sound suites no longer depend on chance or on how busy the machine is.

## v0.332 — A warband marches on the towns (off until switched on)

Online only, behind the server switch `WARBAND` (off). Every two hours or so a band of raiders musters in the wilds, is cried in every town and marked on every map, marches on a town and camps before it. Whoever turns up can break it; its numbers follow how many fight and its strength follows how strong they are, so a handful of new characters can win too. When the ranks are broken the chief comes out, and when the chief falls everyone who fought finds a share of the hoard in the bank. The timetable and the shares survive a restart. Three bands, five roads, none within 350 m of Abeerdoom. Design, limits and measurements: `docs/design/WARBAND.md`.

## v0.334 — Crowds of big creatures no longer slow a phone

- A creature drawn larger or smaller than its art is kept as a picture at its drawn size. Each picture held the whole frame, mostly empty, and a phone's cache was too small for a mixed crowd, so they were made again every frame. Only the part the creature fills is kept now (`bsBox`, `bsScaled` in `src/game.js`). Same look. A coloured creature drawn before its colour mask had loaded is no longer kept in the wrong colour.
- The breathing and walking of the eight oldest creature kinds is put together once and reused instead of drawn in bands every frame (`cmKept` in `src/creature-motion.js`).
- Numbers for v0.330 against the build before it: `docs/qa/PHONE_PERF_PASS.md`.

## v0.334 — Buttons work while you walk

On phones every button now answers a second finger while the first one walks. The skill gain sound plays only when a skill
passes a full ten. The Gear window shows STR, DEX and INT without opening Details.
## v0.334 — Townsfolk keep out of the market stalls

A townsperson's stroll could end inside one of the new market pieces, drawn overlapping the goods. Spots are now chosen clear of every piece; the server's townsfolk days are re-exported.
## v0.334 — Polearms and staves are held in the hand

Standing, walking and running, all 20 polearms and staves floated about a metre away from whoever carried them (guards with a bardiche, for example), on both bodies.

- **Cause:** the render script turned an upright weapon about a point given in the skeleton's own scaled units, not about the fist. It now turns it about the point where the fist closes on the shaft (`sf_grip`).
- A long weapon slides along the shaft, through the fist, so its head is not cut off at the edge of the sprite. The one-handed axe is now carried head up.
- Art only: the `Idle`, `Walk` and `Run` sheets of those 20 weapons under `assets/art/blender/hero3d/v1.1.0/`. Attack and war-stance sheets are unchanged.
## v0.334 — A drawn world map and a journal that says what to do next

The world map and the quest journal are redrawn in the new window look, for computers and phones. Nothing about quests, places or saves changes; this is how they are shown. Design note: `docs/design/MAP_AND_JOURNAL.md`.

- **World map** (`src/worldmap.js`): a hand-drawn chart on parchment, with an inked coast, washed land, trees, crags, reeds and waves, a compass rose and a scale bar. A red arrow marks you and the line at the top says where you stand; a dashed line runs to the tracked goal. Buttons: Find me, My goal, Fit, World, Nearby. **Nearby** lists the closest bank, inn, healer, shops, gates and ships with distance and direction, and a tap goes there. On a phone the list is a sheet over the chart.
- The map opens on you (and on your goal, when it is near) instead of on the whole realm. It shows only what the old map showed: dungeon levels and upper floors are still drawn as sea, and nothing unfound is named.
- **Journal** (`src/journal.js`): a "Now" card at the top with the tracked goal, who to go to, how far and which way, and how many steps are left (green when it is ready to hand in). All work lists quests in hand first, then offers with the nearest giver first; further offers, work not yet open and finished work are folded. Suggested quests are ordinary rows marked "suggested".
- The new buttons work online too (`OW_ACTIONS` in `src/online.js`).
- No new art files and no Ludo credits: the chart is drawn in code from the world's own tiles on the window skin's parchment.
- Tests: `tests/map-smoke/run.py`, `tests/stability-smoke/audit101.py` (its label check now reads every canvas, because the chart is drawn on a cached sheet), `tests/abeerdoom-smoke/run.py`, `tests/hearthwake-smoke/run.py`, `tests/layout-smoke/run.py`.

## v0.334 — The Winter Ledger: a long story with a choice of three endings

One connected story in six chapters, through Abeerdoom, Moonglen, Mynoc, Vespar and Brackenwold and all six dungeons, on the ordinary quest system, offline and online alike. It starts with Sister Ilse at Mercy House. The story and its lore notes are in `docs/lore/THE_WINTER_LEDGER.md`.

- **Chapters:** A Clerk's Last Breath (Sister Ilse, the Sunken Bell), A Seal Seen in a Glass (Archivist Venn, Liar's Keep), Twice Weighed (Tollin, Hollowdeep), By the Maw (Quill, Gilt Maw), The Name She Wrote (Old Rowan, Sorrowstone). Each waits for the one before.
- **The choice:** the last chapter is one of three, in Wyrmhold: The Crown's Leaf (Aldous Penwright: a fight), Read at the Charter Hall (Tollin: a rescue), A Candle for a Clerk (Sister Ilse: no fighting, hiding and bandages). Taking one shuts the other two for that character for good, and each ends differently.
- **Quest rule:** a quest may name others that shut it (`not`); the giver then shows "You gave your word elsewhere" in place of Accept, and the server refuses it the same way.
- Dungeon steps count that dungeon's own creatures, the boss for more. Rewards are 40 to 50 gold a chapter and 20 to 60 for the ending, once per character. No new items, creatures or art, and no price changed.
- Tests: `tests/server/winter-ledger.test.ts` (the whole story online, all three endings, through a dropped line, a restart and a crash), `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke/run.py` block 10j.

## v0.334 — Road quests: Brackenwold, Moonglen, Vespar and the six dungeons

Fourteen new quests for players past their first hours, with today's quest rules only (offline and online alike). Gold is 30 to 45 and each quest is once per character.

- **Brackenwold:** The Rope Across the Strait (Maeve), Wolves Past the Fields (Ranger-captain Hale: kill three or tame one), Rowan's Winter Shelf (Old Rowan), The Mule Called Turnip (Dorn).
- **Moonglen:** The Tide That Keeps Its Own Time (Astronomer Iska), Wings Over the Marsh Path (Nettle: harpies, or hiding), Fish Night at the College (Pell).
- **Vespar:** Nobody Walks Alone (Adda: a party or a notice, then an escort).
- **The dungeons:** The Bell Under the Boats (Salt Hanna), Mind the Mirrors (Archivist Venn), The Lantern That Came Back (Sister Ewe), Count What You Take (Quill), Names in the Keeper's Book (Sister Ilse), Those Who Asked for Bread (Sister Moira).
- Tests: `tests/server/road-quests.test.ts` (each one from the giver to the payment on a real server), `tests/abeerdoom-smoke/run.py` block 10i.

## v0.334 — Staying signed in when the sign-in service is busy

- When the sign-in service limits how often the server may ask, a player's regular check is tried again later. Before, it ended the session and signed the player out.
- A completed trade writes both traders' items from one view of the ground.
- Server only. Tests: `tests/server/auth.test.ts`, `tests/server/pair-ground.test.ts`.

## v0.334 — Fights with weight

Blows look like they land. The striker steps into the swing, holds a beat at contact and recovers; the one struck is knocked the way the blow went and settles again (a creature gives under it, a person is never drawn more than 5 px from their shadow). A miss carries the striker too far while the other sways aside, a blow on a shield throws the striker back off it, a bow kicks its archer, and an arrow or a spell knocks its mark. Creatures gather themselves while they wind up and throw their weight forward with the strike. A body takes its last blow down with it, and a big one shakes the ground as it lands. The camera kicks a few pixels when you are struck, when a heavy weapon of yours lands and when a great spell comes down. How heavy a blow looks comes from the weapon's mass and the striker's size, not from the damage rolled.
Pictures only: no rule, damage, timing or server change, and nothing is saved. Options > Reduced effects (and the system's reduce-motion setting) turns the camera kick and the flash off.
Code `src/fightfeel.js` (`FEEL`), hooked from `VFX.hit`, `VFX.swing`, `VFX.shot`, `VFX.land`, `missFx`, `drawEnt0`, `drawCorpse` and the camera in `render`; notes `docs/art/FIGHT_WEIGHT.md`; test `tests/combat-smoke/weight.js`.

## v0.334 — Creatures that breathe, and bosses that are no longer blocky

The eight creatures still on the oldest art (marsh hound, mud snapper, mire spider, bog slime, both gargoyles, earth elemental, the Hollow Mother) stood as one frozen picture. They now breathe where they stand, the slime wobbles, the spider drums its legs, and their steps follow the ground they cover instead of a clock. The enlarged bosses (cyclops, ettin, the altar bosses, the Gilded Wyrm, the Archdaemon and others) and the shrunk animals are resampled smoothly once, not stretched pixel by pixel. The False King and the Gilded Wyrm are gold with bronze shadows instead of one flat yellow, and the King's reflections are glass-pale and a little see-through. Charging animals (bears, boars, wolves, deer, rats, spiders) no longer pedal their legs up to ten times a second: the pace of the legs has a ceiling by body size, so a charge reads as a run. The newer creatures (orcs, skeletons, trolls, liches, bears, deer and the rest) sway in one smooth movement where they stand, not three jerks a second. A creature that turns about passes through the facings between and no longer flips in one frame. Drawing only: no rule, save or server change, no new art files.
Code `src/creature-motion.js` and `bsScaled` in `src/game.js`, notes `docs/art/CREATURE_MOTION.md`, test `tests/bestiary-smoke` (section 6).

## v0.334 — Six dungeons, six kinds of dark

Until now every dungeon had the same blue-black dark and the same warm lamps. Each now has its own dark, its own flame and its own air, and they get deeper with every level down.
- **Sunken Bell:** sea-green dark, pale green lanterns, cold blue light through the chapel windows, sea mist, drops falling on the wet floor.
- **Liar's Keep:** violet dark; now and then every candle in the keep gutters at once; dust turns in the candlelight.
- **Hollowdeep:** earth-black, and the dark closes in closest. Nothing is added to its drawing (it is the heaviest dungeon to draw).
- **Gilt Maw:** old-gold dark and gold fire; the coin heaps catch a light out in the dark.
- **Sorrowstone:** cold blue dark and ghost lamps, grave mist, pale lights rising; only the walls of wax candles are warm.
- **Wyrmhold:** red-black; the fires waver hard, embers rise, skulls and reliquaries glow, and on the last two levels the Red Altar's light beats.
- In every dungeon the boss's hall is lit in the dungeon's own colour, and the stairs down glow with it, so the way down shows from across a hall.
- One great piece on the far wall of each boss's hall, modelled in Blender (0 Ludo), pictures only: the Maw's golden serpent head, Sorrowstone's Weeper, Wyrmhold's furnace idol, the Liar's Great Glass and the Sunken Bell's great bell. Hollowdeep has none.

Pictures only, and only under Options → Light: Full: how dark a dungeon is for creatures, hiding, Night Sight and the server is unchanged, and nothing is added to the world. Reduced effects keeps the colours and holds everything still; under Reduced gore Wyrmhold's channels do not glow. No new pass over the screen: the dark, the lamps and the mist are in the light map that was drawn already (about 2 ms a frame more at phone size with the processor slowed four times, within the noise; not measured on a real phone).
Code `src/dungeonmood.js`, notes `docs/art/DUNGEON_MOOD.md`, test `tests/world-smoke/dungeonmood.py`; `?mood=old` shows the dungeons as before.

## v0.334 — Spells you can tell apart

- **Casting:** the spell's seal draws itself on the ground under the caster while the words are spoken, larger for a higher circle, and a charge grows at the hands and flares when the spell is ready. Fire gathers embers, lightning throws sparks to the ground, curses pull dark motes down, earth lifts stones.
- **On the way:** Arcane Arrow is a dart of light, Aether Bolt a ball of force with arcs jumping off it, Mindburst a run of widening waves; each leaves the hand with a flash. Until now all three were one comet in three colours.
- **Where it lands:** Flame Pillar is a painted column of fire as tall as a house, Delayed Explosion and Meteor Shower a rolling fire blast (meteors fall as fireballs). Blessings and curses show where they work: feet for quickness, head for wits, chest for strength; Stumble catches the ankles, Cloud Mind fogs the head, Sap Strength runs out of the body. Rebounding Armor is a fire-coloured shell that spits sparks, Ward of Protection a gold shell on a seal, Mirror Ward a doubled one. Cure shakes the venom out. Each elemental arrives in its own element.
- **What stays:** Wall of Flame burns with the painted flame of the campfires.
- Drawing only: no damage, timing, range, sound or server message changed. Cinderball, Forked Lightning and the heal keep their approved looks. No Ludo credits.
- Code `src/spellfx.js`, art `tools/pixelfx/own/spells.js` (five new sheets, two of them decoded only when first cast). `node tools/spellfx/gallery.js` films every spell at the same moments and `tools/spellfx/sheet.py` lays two builds side by side. List of what was weak or alike: `docs/art/EFFECTS_AUDIT.md` "Spells, one by one".

## v0.334 — Drag to the toolbars

Skills now have a square in the Skills window. Drag a square, a spell, a pet order or a backpack item onto any slot of any bar, with the
mouse or a finger (hold rows and spells until Add to bar opens, then move). While you carry something the bars come in front of the open
window, which turns see-through. Tapping, long press and Add to bar work as before. Code `src/touchui.js`, test `tests/keys-smoke/dragbar.py`.

## v0.334 — Ships and harbours

Ships are painted (a red strake, striped sails, pennants) and no longer have their hulls cut off flat; they sit on the water with a shadow and foam, throw a bow wave and leave a wake, and show a stern lantern at night. Piers have lantern posts, rope coils, crab pots, nets, tied-up rowing boats and gulls. Pictures only: sailing, boarding and walking are the same.
Code `src/harbour.js`, art `tools/ships/` and `tools/harbour/` (modelled here, no Ludo), notes `docs/art/SHIPS_V1.md`, test `tests/world-smoke/harbour.py`.

## v0.334 — Lord Scottish's castle looks like a royal seat

The castle of Abeerdoom now wears the crown's arms, a gold stag on royal blue. It has round towers with blue roofs, a gatehouse with a raised portcullis and banners, a paved way through the court with the royal seal, standards, braziers and stone stags, turrets and a porch on the Great Hall, and a throne room with a marble floor, a dais, the throne under its canopy, stained glass and banners. Pictures only: walking, doors and guards are as before. No Ludo credits.
Code `src/royalcastle.js`, kit `assets/art/envkit/royal-v1`, notes `docs/art/ROYAL_KIT_V1.md`, test `tests/world-smoke/castle.py`; `?castle=old` shows the castle as before.

## v0.334 — The wilds: new ground, plants and banks

- **Ground that changes with the country:** forest floor under trees, dark mud and puddles in the fens, scree by rocks and cliffs, dry grass in open country, rippled sand, and farm fields with furrows and standing flax.
- **Things growing on it:** grass tufts, flowers in drifts, ferns, nettles, fallen sticks, stones and shells. Low and quiet, and always drawn under creatures and dropped items.
- **Banks:** grass and mud now meet water in an earth bank with stones and reeds.
- Drawing only. CC0 textures and models from Poly Haven; no Ludo credits. `docs/art/ENVKIT_WILDS_V1.md`.

## v0.334 — Better weather

Rain fills puddles and darkens the ground, lamps reflect in it at night, snow settles, fog drifts and stays thin around you,
storms throw a forked bolt, and grass and trees move with the same gusts you hear. Picture and sound only: weather's effect on
play is unchanged. Drawn in code (`src/weather-fx.js`), no new art files. Options → Weather: Light keeps it gentler, Off hides it.

## v0.334 — Game windows in parchment, leather and wood

- Lists (skills, spellbook, journal, bank, shop, trainer, loot, trade and help) sit on a parchment page with dark ink; the windows have wood grain and stitched leather title straps; the backpack is grained leather; the character numbers are parchment tags; the action bar is a leather belt.
- Look only: no size, position or button changed.
- Textures are CC0 (ambientCG), about 11 KB in all, no Ludo credits (`assets/art/ui/skin-v2/`). Edit `tools/art-pipeline/ui_skin.css`, then run `python3 tools/art-pipeline/build_ui_skin.py` and rebuild.

## v0.334 — Less drawing work on phones

- The same picture for less work: dungeon floors are kept instead of drawn tile by tile every frame, moving water is made only where water is in view, names and your own character are drawn once and copied, the night light costs less.
- **Options > Detail** (Auto, Full, Low). Auto: when a phone cannot keep up, it draws names a little softer, then drops the mist, then the long shadows. You see just as much of the world. Computers and the Steam Deck keep full sharpness.
- `src/detail.js`; numbers and method: `docs/qa/PHONE_PERF_PASS.md`. Test: `tests/perf/fps-smoke.py`. Not measured on a real phone.

## v0.334 — A real mace, real shoes, shields that face you

- New models, on the paper doll and on the figure: the mace (flanged, as on its icon), maul, scepter and scythe.
- Shoes and boots are closed footwear with a sole, no longer the shape of the bare foot.
- Shields on the paper doll show their face, not the grip side; the heater shield is also the right way round in the world.
- Sources: `tools/art-pipeline/blender/build_simple_weapons.py`, `shoe_last` in `make_armor_set.py`, `face_shield` in `doll_pose.py`; before and after in `assets/art/paperdoll-v2/before-after-mace-shoes.jpg`. 0 Ludo credits.

## v0.334 — Faces no longer hidden by the cloak

The cloak's collar poked through the head in specks that covered part of the face, on every figure wearing a cape. They are gone
(`capeSpecks`, `src/cape.js`), and the figures on the online character list stand turned a little, so the face shows.

## v0.334 — Fuller town streets and markets

Market goods beside the stalls, carts, barrels, fish racks and nets, washing lines, gardens, flower boxes, banners and a few street lamps. Each town has its own: cloth and banners in Abeerdoom, ore and tools in Mynoc, fish and rope in Vespar, hides and targets in Brackenwold, herbs in Moonglen. Pictures only: nothing blocks, and `?streets=old` shows the old streets. See `docs/art/STREET_KIT_V1.md`.

## v0.334 — Every dungeon gets its own things

The halls of all six dungeons are furnished to match the place: a drowned chapel in the Sunken Bell, a decayed manor in Liar's Keep, a mine left in a hurry in Hollowdeep, treasure halls in the Gilt Maw, crypts in Sorrowstone, dragon bones and the cult's altars in Wyrmhold. Each boss's hall has its own picture in the floor. Pictures only: walking, sight, spawns, chests, levers and loot are the same.
Code `src/dungeonfurnish.js`, kit `assets/art/envkit/dungeonfurn-v1`, notes `docs/art/DUNGEON_FURNISHING_V1.md`, test `tests/world-smoke/dungeonfurnish.py`; `?dungeons=old` shows the halls as before.

## v0.334 — Every dungeon gets its own stone

- Each of the six dungeons has its own floor, walls and stairs: mossy wet slabs in the Sunken Bell, a worn chessboard and smooth blocks in Liar's Keep, broken mine rock in Hollowdeep, golden sandstone in the Gilt Maw, cold pale stone in Sorrowstone, near-black red-grey rock in Wyrmhold. Until now they shared one wall and one floor.
- Stairs stand up as a flight or sink into the floor as an opening. Hollowdeep's pools have a bank. Walls cast a shadow at their foot.
- Only the drawing changes: layouts, blocking, sight, saves and Reduced gore are as before. How it is made: `docs/art/DUNGEON_TEXTURES_V1.md`.

## v0.334 — Furnished shops, workshops, temples and castle rooms

The furniture of the homes and inns goes on into every other room (owner, 2026-12-23: "Furniture amazing. Keep smashing new graphics."). Each room is furnished for its trade: banks have coin chests and coins on the counter, smiths workbenches and shields, healers and mages shelves of bottles, scribes and libraries books and lecterns, kitchens crocks, casks and crates. The Hall of Lanterns gets an altar, long pews and a carpet up the aisle; the throne hall a red carpet from the door to the throne, banners and laid tables; barracks new beds and weapon stands. The shops of Saltmarsh, Vespar, Brackenwold and Moonglen that stood empty are furnished too. Candle stands and hanging lights light the rooms at night. Pictures only, as before.
Code: the second half of `src/homefurnish.js` (`HOMEF_TRADE`), kit `home-v1` (70 pieces), test `tests/world-smoke/homes.py`.

## v0.334 — Furnished homes and inns

Asmax saw one room and the plan on 2026-12-23 and said yes. Every home in Abeerdoom, Mynoc and Vespar (67; Vespar's stood empty) and all eight inns are laid out room by room with new wooden furniture: beds with quilts, laid tables with chairs, bookcases, cabinets, cask racks, chests, candle stands and hearths that light the room at night. Rich houses get the most, plain ones a little, and poor cottages keep their old furniture with a few plain things beside it. In the inns the chairs people sit on stay where they were. Pictures only: no collider, path, stair, seat, save or server message changes, and players' own houses are untouched. The models are the free Fantasy Props MegaKit (CC0), rendered with our camera; no Ludo credits.
Code `src/homefurnish.js`, kit `assets/art/envkit/home-v1`, notes `docs/art/HOME_KIT_V1.md`, test `tests/world-smoke/homes.py`; `?homes=old` shows the rooms as before.

## v0.334 — The whole soundtrack, written again in one style

- **25 new cues** for every place that had music: the towns by day and night, the five cities, the court, the inns, the roads, the wilds, the sea, the dungeons, Wyrmhold and the fights. Recorders, flutes, harps, fiddles, horns and hand drums, played by recorded instruments. All melodies are original.
- **Same places, same rules:** where and when each cue plays did not change, and a cue is still downloaded only when a place first asks for it (about 1.3 MB). All of them together are 34 MB against 33 MB before.
- 0 Ludo credits. Scores and render script in `tools/music/`, masters in `assets/music/v2.0.0/` (sources and licences in its README); v1.0.0 and v1.1.0 stay as archives. Tests: `tests/check-build.py`, `tests/ambience-smoke/run.py`, `tests/sfx-smoke/run.py`.

## v0.334 — Moving water on every coast, river and lake

- **New water:** surf runs up the beaches and leaves the sand wet, breakers roll in behind it, the shallows lighten and the wind draws lines on the open sea. Rivers, moats and ponds only lap. It replaces the shore foam below. Drawing only: no rule, save or server message changes.
- **Light on phones:** one picture of the water seven times a second; the coast ahead is prepared a little every frame, so walking to a new stretch no longer stops a frame. With Options > Reduced effects, or by itself when frames run long, a simpler version draws a quarter of the pixels four times a second. Without WebGL the old still shore stays (`?water=old` shows it).
- Cost at phone size with a 4 × slower processor (cloud machine, no graphics card, so the processor did the graphics work too): about 4 ms more a frame walking the coast. Not yet measured on a real phone.
- `src/water.js`, `docs/art/WATER_V1.md` (wave maths adapted from an MIT project by Cayden Tan, notice there). Tests: `tests/world-smoke/water.py`.

## v0.334 — Phone fixes from the closed beta

On phones the target window is one slim bar (name and the main action), Talk walks you there and the bar then gets out of the
way, and speech is kept clear of the top of the screen. Sideways phones open windows on the right so the left thumb can still
walk. Four Options switches work online again. The paper doll's "New art" button is gone. No weather is drawn indoors.

## v0.334 — The first ten minutes: where to go, how to get there, the first fight

Found by playing the opening of the beta build as someone who has never seen the game, on a local online realm, on a computer and at phone size.

- **First words, one at a time.** A new character got six lines (over a hundred words) at once; the log shows a line for 12 seconds and a phone showed two of them, so where to go and how to walk were gone unread. Now the first errand and how to walk come first and stay 40 seconds; how to talk comes after the first steps; the Greenhand rule, who has work for your skills and the keen hour follow in their own time (`owWelcome`, `logKeep`).
- **The golden arrow no longer leads into walls.** From Exchange Square it pointed straight at the castle green, through the West Bank: it now leads up the lane beside the bank, and does not go out four metres short of the Great Hall's door (`abCourtWay`). Every errand's arrow now goes by the door: inside a building the goal is not in, it points at that building's door; outside the building the goal is in, at its doorway (`arrowVia`).
- **Lord Scottish sends you on.** After the first audience the errand line used to empty, and the next step was in the journal behind a Track button. The king now names who has work for the skills you chose, and the arrow leads there; nothing is accepted until you speak to them.
- **Everyone has someone to go to.** Only fighters, miners, smiths and mages were given a first giver. Archers, tamers, healers, rogues, woodsmen, fishers and campers now get the giver of their strongest skill, and anyone else the banker (`startRecs`). No new quests: these are the starter quests that were already there.
- **Hammering Attack works.** Attack is a toggle, so a newcomer pressing Space again and again beside their first rat stood the attack down with every second press and never swung. A press of the key or button within 1.2 seconds of the last one no longer stands the attack down; a single press after a pause does, as before, and Escape, Cancel and Peace are unchanged (`armMash`).
- **Coming back.** A returning character is told what they were on their way to do and how much Greenhand protection is left.
- Played after the changes: a new swordsman following only the arrow reaches the king, is sent to Sergeant Hale, takes A Blade for the Watch and kills both rats while hammering Space. Not changed and worth a look later: the realm map opens on the whole world, the first quest's reward is one line in the log, and the title screen still offers Play Offline first on a realm that has both.
## v0.334 — The online game on a phone: top bar, stuck tips, keyboard words

- **Small phones held sideways:** the online bar no longer prints its words over each other or cuts off its buttons (667×375), no longer lies over the action bar (568×320), and a ghost's **Be restored** fits.
- **Touch:** tapping an action slot no longer leaves its tip on the screen; a held spell shows no key names and says **Cancel** lets it go, not Esc; upright, its strip stands above the action bar.
- A long name with its standing fits the status panel; the paper doll's title stays inside its frame.
- The action bar is laid out again only when something it reads has changed.
- Findings and drawing speed: `docs/qa/2026-12-23-phone-test.md`.
## v0.334 — The online game loads in seconds instead of minutes

The realm server sent the whole 45 MB game file on every visit. It now sends a small page and fetches pictures as they are needed; the browser keeps them.

- **First visit:** 3.5 MB until you can move instead of 31.7 MB. On a normal phone line (12 Mbit/s) that is 10 seconds instead of 33, on a slow one (1.6 Mbit/s) 19 instead of 169. **Next visits** download next to nothing until you can move, and a new version fetches only what changed.
- **Progress:** a bar while the game loads, one before you enter the world, and a short cover until your own figure and the place around you are drawn. A picture lost on a bad line is asked for again.
- **The world is built while you look at your characters**, so Play has less to wait for, and before you connect, so your character no longer stands in the world while the page is still busy.
- **The pictures are the same:** PNG becomes lossless WebP, checked pixel by pixel when the pack is made. `Shardfall_vX.Y.html` is still one file and `/play/` works as before.
- For builders: new art is drawn with `SF_ART.img(...)` or `envIm(...)`, never with a bare `new Image()`; how it works is in `docs/server/WEB_PACK.md`.
- Tests: `tests/server/unit/webgame.test.ts`, `tests/web-pack/run.py`.

## v0.334 — New mages and new players' ghosts

- **Attack spells do double damage to wild creatures** (`MG.VS_CREATURE`, `src/magery.js`). Players, townsfolk, guards, pets and summons take the same as before; Earthshaker is never doubled.
- A new mage starts with 30 of each reagent.
- **A new player's ghost is never carried across water:** it goes to a healer or shrine it can walk back from (`shared/greenhand.js`).
- Tests: `tests/server/unit/magic.test.ts`, `tests/server/ghost-shrine.test.ts`, `tests/greenhand.test.js`.

## v0.334 — The clothing bless deed

- **A new very rare find:** a deed that blesses one piece of clothing. The deed is used up, and the piece stays with you when you die, worn or in your backpack. No thief can take it, and it stays blessed when you trade it.
- Clothing only: cloth clothes (rare colours and named cloaks too), shoes, boots and belts. Never armour, weapons, jewellery or clothes that hold a spell. The deed can be traded, and until it is used it can be looted and stolen.
- It drops from strong creatures, chests and hoards, bandits and footpads, and the Crimson Tithe: about 47 a month over a full realm.
- Online the deed and the piece change in one saved step, so a crash or a dropped line can neither double nor lose either. Old saves load as before.
- Backpack icons v1.0.15. Design: `docs/design/BLESS_DEED.md`. Tests: `tests/server/unit/bless-deed.test.ts`, `tests/server/bless-deed.test.ts`, `tests/death-smoke/run.py`.

## v0.334 — Rare finds and robbed carts are on

- **Rare finds:** creatures, deep chests and dug treasure can now hold a rare, very rare or ultra rare find: house decorations, clothes in colours no dyer has, and named cloaks. They are for show only, with no stats, and no merchant buys them. About one rare in 3 hours of fighting, one very rare in 35 and one ultra in 700 (`SF.RARES.DROPS`, `docs/design/RARE_DROPS_PLAN.md` §11). They replace the old rare rolls, online and offline; rares already owned stay as they are.
- **Robbed carts (online):** when raiders rob Tobin on the road, the wrecked cart and their tracks stay for up to half an hour (`docs/server/ROAD_AFTERMATH.md`). `ROAD_AFTERMATH=off` stops it.

## v0.334 — The people on the road tell what they saw (off by default)

- With `ROAD_WITNESS=on`, the pilgrims, pedlars and lost travellers of the wilds warn those in earshot of what is really near them: orcs to the east, a camp, a wrecked cart, somebody lying hurt, a herd of deer. Roughly, in words, never anything hidden and never a player. Tap them to hear it again.
- No loot, dice, new creatures or saved data. Off, nothing changes; offline is unchanged.
- Design: `docs/server/ROAD_WITNESS.md`. Tests: `tests/server/unit/witness.test.ts`, `tests/e2e/witness_flow.py`.

## v0.334 — Guilds, houses, ships and fights with several players at once

Four players on a local realm, on computers and an upright phone, through the group side of the game with restarts, dropped lines and two people doing the same thing at once. No item or coin was lost or doubled.

- **Where others stand.** Someone moved by anything but walking (boarding, going ashore, sent back to a shrine, put out of a house, a pet that came along) was still drawn at the old place by everyone else until they next walked. Now they are seen where they are.
- **Ships.** After a sudden stop of the server the crew comes back on deck, not in the water. A passenger or ghost on a locked ship can always go ashore. **Rune Recall on a ship's key takes you to her deck**, offline and online. The helm bar goes away when you leave the ship and no longer lies over open windows.
- **Guilds.** Deleting a character takes it off its guild's roll, so a guild is not left with a master who is gone. An invitation to someone already considering one says only that.
- **Typing in a window** (a guild charter, a title, a price, a trade's gold) is no longer wiped when the window redraws because somebody joined or something was sold.
- **Houses.** The new owner of a house, or a new co-owner, can use Decorate and Storage at once. On an upright phone the House sign and Decorate buttons no longer cover the action bar.
- **Banner war.** Hired guards defend themselves.
- Tests: `tests/server/group-play.test.ts`, `tests/server/unit/ships.test.ts`, `guilds.test.ts`, `banner-offices.test.ts`, `tests/ships-smoke/run.py`, `tests/housing-smoke/run.py`, `tests/ui-shell-smoke/run.py`.

## v0.334 — Two or three players together: dropped lines, bodies, houses and vendors

Sixth round of the bug hunt: three players on a local realm trading, in a party and a guild, with a house, its storage and a hired vendor, then a dungeon trip, a death and the way back, with the line cut in the middle of each.

- **After a death you can find your body.** Being restored tells you where it lies and for how long, and the map marks it (a dungeon body at the dungeon's entrance) until you have emptied it. The mark comes back after a reload. Other players are never told.
- **After a dropped line:** a trade that was open says it was cancelled and nothing changed hands; work the server had dropped stops on the screen too; an open house storage or sign window is asked for again; the house placement bar no longer stays on "Building…"; a page reloaded in a party shows the party, and one reloaded inside a house shows the furniture. A party invitation answered while offline is kept.
- **Hired vendors:** a good someone else has just bought, or whose price changed, now leaves or changes in your window.
- Other players' ghosts are drawn as pale shades instead of living people. Dying closes the window of a body or person you were dealing with.
- In a dungeon or upstairs, a quest arrow for an errand outside points to the way out. The bank says it is one account at every bank.
- Numbers use full-height figures, so a zero no longer looks like the letter o.
- **Summoned elementals and the daemon are drawn from the creature sheets**, offline and online, each in its own colour; they were a plain egg with two eyes.
- Online, everyone near hears a wall spell rise, a Blink Step or recall, and a spell on a chest; only the caster did. The held-spell line reads right ("Tap yourself"), and the Borrowed Form window closes once the shape is taken.
- In winter, trees and bushes in and around towns stand in the snow instead of on a green diamond.
- Tests: `tests/online-reconnect.test.js`, `tests/magery-smoke/run.py`, `tests/server/unit/party.test.ts`, `vendors.test.ts`, `housing.test.ts`.

## v0.334 — A phone can open the journal and the skills online

- **Fixed:** online on a phone, tapping the errand line at the top left only said "Not available online yet", and after the first errand nothing opened the journal at all. The line opens the journal now, and stays there (it says Journal) when nothing is tracked. The bar at the bottom has a **Skills** button; all seven buttons fit phones from 360 points wide.
- Casting on a phone no longer covers the action bar with two hint boxes: Last, Target and Self are buttons there.
- A spell held at the moment of death is gone with you, instead of counting down under the ghost.
- Lord Scottish finishes his welcome. A click talks at once, and pressing E after it made him say "The court has risen" over it.
- A new mage is told who has work for them (Magister Vell Arrant, A First Spell), as a fighter, a miner and a smith already were.
- Tests: `tests/online-buttons.test.js`, `tests/e2e/online_flow.py` (a phone taps both).
## v0.334 — Every player counted by their own address behind Cloudflare

- Behind Cloudflare the game server took Cloudflare's address for the player's, so sign-up, wrong-code, request and connection limits counted many players as one. It now uses the address Cloudflare states for each visitor, and only on a request that proves with the origin secret that it came through Cloudflare. Everything else works as before.
- The same address is used everywhere: pages, the game connection, the limits and the server log. Nothing to set: it is on wherever `CF_ORIGIN_SECRET` is.
- A game connection the server refuses is now always closed by it at once, so a stop or restart does not wait for one.
- Tests: `tests/server/unit/player-address.test.ts`, `tests/server/player-address.test.ts`.

## v0.334 — One beta code for everyone

- Closed beta: a new player types one shared code once on **Create an account**, and accepts there that they are 16 or older and that characters are wiped before launch. Accounts that exist sign in as before.
- The game server keeps the rule where a game account is made, so a sign-up sent straight to Supabase, Google or Discord gets nothing without the code. Wrong codes, accounts per address and accounts in all are limited.
- `BETA_CODE` (secret) and `BETA_MAX_ACCOUNTS`; neither set, sign-up is as it was. The "Deploy server" workflow has `settings_only` to change them without a build. How to: `docs/server/BETA_CODE.md`.
- Tests: `tests/server/beta-code.test.ts`, `tests/server/unit/beta-code.test.ts`.

## v0.334 — Game Master tools for the evening

- The authenticator QR code shows again when a Game Master sets up two-step sign-in (it was a broken picture), with a link that opens the authenticator app on the same phone.
- A new **Give back a lost item** form for admin Game Masters: character name, item by its name in the game, how many, backpack or bank, and the reason. Event chests take item names too.
- A Game Master's notice stays on screen for a minute instead of 12 seconds, so a restart warning is not missed.
- The panel shows your GM role, asks for the password again when a change needs a fresh sign-in, and keeps what you typed when a form is refused.
- Tests: `tests/server/gm-commands.test.ts`.

## v0.334 — Dawn, dusk, moonlight and lit windows

The world's light, redrawn. Only the picture: how dark it is, creatures' senses, hiding, Night Sight and the server are unchanged.

- **The day:** golden mornings with a thin mist (thicker by water, in woods and on the marsh), a red-gold dusk, blue moonlit nights. Buildings and people cast soft shadows, long when the sun is low.
- **The night:** lamps, fires and braziers throw a warm pool on the ground and flicker softly. House windows light at dusk and go out as people go to bed. A lamp indoors no longer shines through the roof.
- **Every kind of place has its own mood:** towns, woods, marsh, ridges, cemeteries, the south and each dungeon.
- **Seeing at night:** creatures and paths stand out at least as well as before in Classic, Dark and Darkest nights (tested).
- **Options → Light:** Full, or Simple for the older light. A slow device drops the mist and long shadows by itself.
- Cost at phone size with a 4 × slower processor (cloud machine, no graphics card): the same at night in town, 1 to 5 ms a frame more at other times, most at dawn. Not yet measured on a real phone.
- How: `src/daylight.js` with small hooks; `docs/art/DAYLIGHT.md`. Tests: `tests/world-smoke/daylight.py`.

## v0.334 — Playing on a bad connection

Beta testers play over mobile data. The online game was played through a simulated bad line (`tests/e2e/badline.py`: 150, 300 and 600 ms, uneven delay, lost packets, gaps of 1 to 30 s, Wi-Fi to mobile data, a locked phone), before and after:

| | before | now |
|---|---|---|
| pulled back after a 1 or 2 s stall | 3.8 m | not at all |
| from a tap to something on the screen, 300 / 600 ms line | 0.33 / 0.65 s | at once (three dots, then the answer) |
| walking again after Wi-Fi to mobile data | 7.9 s | 3.9 s |
| walking again after a phone was locked for 20 s | 7.7 s | 2.6 s |
| walking again after a 5 s / 30 s gap ends | 3.1 / 9.1 s | 1.9 / 4.3 s |
| another player's jumps in 9 s, 300 ms uneven / 300 ms with 5 % lost | 10 / 30 | 1 / 0 |
| told that the line is weak or gone (phone) | never | after about 2 s |

- **Bug: old steps after a reconnect.** What a phone's old connection still had on the way moved the character again after it had come back on a new one. The server now takes nothing from a connection it is closing.
- **Bug:** on a slow line the Attack button went on, off and on again.
- The server decides exactly as before; its queue of steps is longer (44, was 10), its pace is not (one step a tick).
- A command that may have been lost is never sent again by itself: the player is told to look.
- Design: `docs/server/MOVEMENT.md`, "On a bad line". Tests: `tests/server/movement.test.ts`, `tests/server/unit/movement.test.ts`.
## v0.334 — Practice creatures give nothing, and the bank lesson wants real gold

From Codex's gameplay QA of v0.328 (2026-12-23), offline and online alike.

- **Practice creatures** (Hale's yard rats, the restless skeleton): their bodies can no longer be carved, by the recruit or by anyone else, however they died; the drill comes back, so it was endless hides. Online the body is saved as carved, so a restart opens nothing. They cannot be tamed either.
- Their bodies carry their own names (barracks rat remains, restless skeleton remains), and the first-loot hint waits for a body that holds something.
- **A Safe Place for Gold** counts coins going into the bank and nothing else: goods, worn pieces, bank notes and refused deposits do not. A quest that already counted its deposit keeps it.
- Its words name the buttons the bank shows: Take, Take all or Withdraw.
- Server tests wait for the server's own answer to an item, counter or trade command instead of sleeping (`answered`, `offerSettled` in `tests/server/helpers.ts`).
- Offline, the game no longer stops for a second or more when the first long journey sets out: the travel graph is built a little per frame (`navWarm`, `src/living.js`) and comes out identical.
- Offline, talking to Brega or Lark away from their post after hours answers when the shop opens instead of doing nothing. Two felled logs are "logs".
- Tests: `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke/starter_integrity.py`, `tests/world-smoke/mynoc_people.py`, `tests/world-smoke/phase2.py`. Full report: `docs/qa/2026-12-23-codex-qa-fixes.md`.

## v0.334 — A waiting line when the realm is full

- When the realm is full you now wait in line instead of being turned away. The page shows your place, how the line moves and about how long it will take, and takes you in by itself when it is your turn. It works on a phone too, where the screen stays on while you wait.
- If the page drops or you reload it, your place is kept for 3 minutes. One place per account; nobody can get in ahead of the line. Players who lost their connection while in the world, and Game Masters, still come back on the places kept for them.
- For the server: no socket and no database read while people wait; settings and counters in `docs/server/WAITING_LINE.md`.

## v0.334 — Your gear goes back on after death

- **Take your things from your own body and what you were wearing goes back on**, offline and online, with **Take all** or one piece at a time. Stolen pieces are skipped, nothing you have put on since is replaced, and a piece you are too weak for stays in the backpack with the reason. Worn pieces are taken before the rest, so a heavy load never keeps them on the body. A body from before this update works the old way.
- **Rules:** `SF.deathTransaction` notes what was worn (`corpse.worn`), `EQ.rewear` puts it back through `EQ.equipItem`, for the game and the server alike. Online it happens inside the take, so it is one write with it; the body's list is saved with the ground (row `wr`, optional) and told to nobody. Offline it is an optional field of the saved body. Old saves load as before.
- Tests: `tests/equipment.test.js`, `tests/server/unit/ground.test.ts`, `tests/death-smoke/run.py`.

## v0.334 — Effects for work, places, weather and events

The other half of the effects audit (`docs/art/EFFECTS_AUDIT.md`, lane B). Drawing only: no rule, timing or server message changes.

- **Work:** stone chips and dust from a rock face, wood chips and a few leaves from a tree, clods when you dig, splash and rings round a fishing line, hammer sparks, forge embers, sawdust, steam, coloured brews, thread. Your own work strikes while it goes on, offline and online; townsfolk at their stations do the same.
- **Things:** dust from doors and stairs, a glint from chests and locks, steel teeth, green gas or a burst of fire from traps, dust along the walls of a new house, soot where a camp is broken, flying earth and a quiet light when treasure comes up, a gleam on a rare find and a finished quest.
- **Water and weather:** falling water in town fountains, spray at a ship's bow, raindrops on ground and water, a far bolt when a storm flashes, falling leaves, fireflies at night, feast rockets over the towns during Hearthwake.
- **How:** `src/worldfx.js` (`WFX`) listens to the same calls that play the sounds, so sound and picture never part, also with the sound off. 29 sheets baked by `tools/pixelfx` (`--set world`, `src/pixelfx-art-world.js`, 10 MB decoded at most, each only when first needed). At most 26 at once; none but the traps with Options > Reduced effects or when frames run slow; Reduced gore keeps blood as water.
- Cost at phone size with a 4 × slower processor (cloud machine, no graphics card): nothing measurable in town, on the shore and in the woods; about 4 ms a frame with 26 effects at once. Not yet measured on a real phone.
- Tests: `tests/corpse-smoke/worldfx.py` (run by `tests/corpse-smoke/run.py`).

## v0.334 — Effects for every fight and every spell

The second set of effects, after an audit of the whole game (`docs/art/EFFECTS_AUDIT.md`). Drawing only: no rule, timing or server message changes.

- **Fights:** a steel arc or a thrust for the weapon swung (offline and online), claw marks instead of steel sparks from beasts, a mark for each of the 15 weapon specials, bubbles at every poison tick, roots on whoever is held, and dust rolling out of a creature's slam.
- **Magic:** all 64 spells drawn from one set of painted parts in the spell's own colours: seals burnt into the ground under people's feet, light climbing for blessings, smoke sinking for curses, wards that close, shafts of light, gates for summons, painted missiles for spells and creatures. The fireball's blast, the lightning and the healing light stay as approved.
- **Also:** a short light in the draught's colour when you drink or are cured, smoke when you hide, breath of fire, frost and venom ready for the dragons (`VFX.breath`), and moving flames over the painted campfires, braziers, torches, hearths and forges.
- **When too much happens** the least important goes first: decoration, then other people's blows, then their spells; danger and your own fight last. Sheets that are rare decode only when first needed. `src/pixelfx-art.js` is 675 KB, 27.6 MB decoded with everything loaded, plus at most 16 coloured copies.

## v0.334 — Blood, sparks and fire you can see

Blows, wounds and deaths get their own effects, offline and online. Drawing only: no rule, timing or server message changes.

- **New:** sparks and blood when a weapon or an arrow lands (bone chips from skeletons, ichor from spiders and slimes, nothing from spirits and stone), dust from blunt weapons, sparks alone on a parry, dust when a body goes down, and a pale soul leaving a dead person.
- **Replaced:** the fireball in flight, the lightning bolt, campfires, public moongates and Rune Gates. The fireball's blast and the healing light stay as they were: the new ones did not look better.
- **Options > Reduced effects:** half the sparks, no bursts of light and no souls. **Reduced gore** now turns all blood into dark water.
- The pictures are baked at build time from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT) in our own palette (`tools/pixelfx/`, `src/pixelfx-art.js`, 344 KB); none of its code runs in the game. They decode in the background and the older effect draws until they are ready; `?fx=old` shows the old look. At most 40 play at once, 14 for other people's fights, and half that when frames run long.

## v0.334 — Eighteen new trees in every forest

- **New trees beside the old ones.** Spruces, thick-trunked oaks and ashes, pale aspens, drooping swamp trees and bare dead ones now stand among today's trees in the forests, on the ridge, in the swamps, in and around the towns and in the outlaws' camp. Each region mixes its own kinds, so a forest no longer repeats the same few shapes.
- **Nothing else moves.** Every tree stands where it stood, blocks and is chopped as before, offline and online; saves and the server's world are unchanged. About 0.46 MB more to download.
- **Kit.** `trees-v1`: shapes from ez-tree (MIT, notice in `tools/envkit/eztree/`), our own bark and leaves, 0 Ludo credits (`docs/art/ENVKIT_TREES_V1.md`). Check: `tests/world-smoke/trees.py`.

## v0.334 — Wind, crowds and dungeons in the same style

- The sounds still made in code are takes now: wind, storm wind, the crowd in an inn and down the street, the hum and falling stone of a dungeon, a far smith. The code stays as the fallback. Sound pack v1.4.0.

## v0.334 — The last old sounds, redone in the same style

- Magic, skeletons, bells, bard songs, quest and skill chimes, windows, surf, wind and the rest now match pack v1.2.0. Quest and skill chimes are a harp, bard songs a lute. Sound pack v1.3.0; sources in `docs/audio/SOURCES.md`.

## v0.334 — New sounds for weapons, steps, creatures, work and places

- **Every creature has a voice** (`src/worldsound.js`): it calls, strikes and dies as its own kind, bigger ones deeper; wolves howl at night, cattle, sheep, horses and deer call. Most kinds shared one warning cue and died in silence.
- **Online blows are heard:** a blow that lands, a parry, other players' swings and spells leaving the hand, a creature's death. Only your own swing used to sound.
- New takes for weapon swings, blows, bows, footsteps (and snow under the Hearthwake cover), gathering, crafting, doors, chests and coins; an arrow lands and a spent tree falls. Repeated sounds vary a little in pitch.
- 23 spells that shared one soft release have a sound that fits them. Rain, thunder, crickets, birds, shore, owls and frogs come from recorded material instead of being made in code.
- Fixed: ship planks, the Wyrmhold cage and two buttons asked for sounds that did not exist. `tests/sfx-smoke/run.py` now fails on such a name and on a creature without a voice.
- Sound pack v1.2.0. Sources and licences: `docs/audio/SOURCES.md`; every sound: `docs/audio/SOUND_LIST.md`.

## v0.334 — New sounds for healing, the Cinderball and every fire

Asmax's picks from a today-against-new clip (2026-12-23). Healing is a harp run and Greater Mend a longer fall of wand chimes; the Cinderball roars away from the hand and lands as a real burst; every campfire, hearth and brazier-pit near you now crackles for as long as you stand by it (the three nearest, `SFXA.bed`), where a short crackle used to play now and then. Sound pack v1.1.0: five new files, 111 KB to download, made with code by la-sfx-skill (MIT) and cut by `tools/audio/make_pack.py`. Sources and licences: `docs/audio/SOURCES.md`.

## v0.334 — Dragons, built and switched off

- **Nothing changes for players yet.** Wild dragons stay off until their real art is in: `DRAGONS=on` on the server, `?dragons=on` offline for testing.
- Three breeds in eleven lairs of the far wilds: the moor drake (one strong warrior's fight), the cinder dragon (fire) and the rime dragon (frost), which want a party. The grown ones circle over their lairs and breathe a cone that is shown for a second first, in painted fire or frost.
- They can be tamed (84.3, 93.9 and 96.3), with softer numbers inside the pet balance, and stabled at three times the fee. Grown ones give the scales for dragon scale armour; shops do not buy scales.
- Old saves load as before. Design and played fights: `docs/design/DRAGONS.md`. Tests: `tests/server/unit/dragons.test.ts`, `tests/world-smoke/dragons.py`.

## v0.334 — The ruined tower, crypt, mine entrance, ferry and dome get real art

The ruined tower, observatory dome, mine entrance, crypt, ferry, bone pile, leaning beam, town stage, post lantern and the heap for dropped goods are `realm-v1` sprites instead of flat shapes. Art only.

## v0.334 — New ground, floors, stone walls and slate roofs

- Grass, dirt roads, cobbles, stone floors, granite walls and slate roofs have new textures (owner's pick, 2026-12-23): CC0 scans from Poly Haven and ambientCG and one floor of our own. Abeerdoom's town stone wears the same wall. Same sprites, sizes and colliders; the download grows by about 0.1 MB.
- Stone floors run on from tile to tile (`kitFloorId`, `src/envkit.js`) instead of repeating one tile.
- Sources, licences and how to rebuild: `docs/art/ENVKIT_TEXTURES_V2.md` (`tools/envkit/textures_v2.py`).

## v0.334 — Four-legged animals look around while they stand

- Wolf, deer, horse (ridden too), bear, boar, cougar, cow, goat, sheep, hare, giant rat and alligator have a new idle: the head turns and nods and the tail sways, over 8 frames instead of 6. The legs do not move, so a rider stays seated. Walk, attack, hit and death frames are unchanged.
- How: `quadruped.idle` in each config (`tools/art-pipeline/blender/quadruped_keys.py`), then `tools/art-pipeline/replace_anim.py` swaps only the idle columns. 0 Ludo credits.

## v0.334 — Ten creatures leave a body instead of a skull

The marsh hound, mud snapper, mire spider, bog slime, gargoyle and earth elemental keep their old art alive and gain a death strip made from that art (`tools/art-pipeline/death_strips.py`): onto their backs, into a puddle, toppled, or a heap of rocks. The stone gargoyle and the Hollow Mother tint the same strips. The wreck crab, ash wisp, bell sentinel and mimic get new Blender sheets for everything, built from code (`tools/art-pipeline/blender/creature_code.py`). The magenta fringe on the old slime, gargoyle and earth elemental sheets is cleaned off (`tools/art-pipeline/defringe.py`). 0 Ludo credits, `assets/bestiary/v1.4.0`.

## v0.334 — The realm comes back by itself after a crash or a database outage

- **Online.** After a database that went silent, or was read-only for a while, the realm saves again within seconds; before, it could stop saving until a restart. A server that starts while the database is away waits for it instead of giving up.
- When nothing can be saved for half a minute, everyone in the realm is told, and told again when it works. The page also tries again by itself when the server answers "try again in a moment".
- Rehearsal with load bots, results and how to run it: `docs/launch/CRASH_REHEARSAL.md`; what to do when the server is down: `docs/launch/SERVER_DOWN.md`.
- Tests: `tests/server/db-away.test.ts`, `tests/online-buttons.test.js`, `npm run test:rehearsal`.

## v0.334 — Controls and text no longer cover each other

- **Touch:** on the smallest phones held sideways (568×320, 667×375) the target buttons (Last, Target, Self) stood on the player's figure; they now move along the action bar to stay off it.
- **Welcome messages:** on a 1280×720 or 1366×768 screen the first messages ran under the Controls panel. The message log is now fitted to the free space (newest lines kept), the Controls panel stands in two columns on shorter windows, and on a phone where the left column is full the log sits beside the player panel (`src/hudfit.js`).
- Test: `tests/layout-smoke/hud.py` (hit tests at nine sizes and between them, game and fallback fonts, resize, rotation, reload).

## v0.334 — Ruin walls, shop counters, the Shore Beacon and the workshop yards in textured stone and wood

Wild ruin walls, the Shore Beacon tower (cold; its flame is still added when lit), shop counters, set snares, coal, bellows, vat, drafting table, timber stack, spoil heap, gears, roof truss and cut stone are now `realm-v1` sprites made with prop-forge and CC0 textures. Art only.

## v0.334 — Shrines, monuments and town things modelled with photo stone and wood

The shrine, town monument, boundary stone, ore bin, mugs, scales, wall map, tally board, rope coil, meat hooks and packs were flat code shapes. They are now sprites modelled with prop-forge and CC0 Poly Haven textures (`tools/envkit/realm/`, kit `realm-v1`). Art only; footprints and collisions are unchanged.

## v0.334 — Forges, anvils, tents and the throne stop being flat blocks

Forges, anvils, workbenches, stills, cooking fires, mine and wild camps, hearths, Abeerdoom's throne and hall pillars are drawn with Blender kit sprites the game already had (`src/propswap.js`). Art only; footprints and collisions are unchanged. The ranked list of what is left: `docs/art/PLACEHOLDERS.md`.

## v0.334 — A busy realm gathers movement only when it is sent

- With 100 or more players on, a player's movement goes out every second tick (`SEND_PACE`), but the server gathered it every tick and made two states into one. It now gathers both ticks' moves at once, in the tick it sends (`World.setPace`). Who comes and who goes is still told at once, and every player sees the same picture after every send (`tests/server/unit/pace.test.ts`).
- Side by side on one core each: about 5 % off the tick at 200 and at 400 players, 5 % fewer bytes.
- With the Supabase secret key set (staging and production), the first request switched on node's tracking of every asynchronous step, for the whole server. The player's address now travels with the call instead (`auth.from(ip)`, `sessions.from(ip)`). Switched on locally, the tracking cost about 9 % more processor time at 200 players.

## v0.334 — The server's slowest ticks at 200 players

Nothing about the game's rules changes. The first two points send players the same messages; the third moves some of them by less than a second.

- **Road parties** (travellers, bards, packs): with 200 players their path searches never ran dry and used their whole 1 ms of every tick. They now use the townsfolk's cheaper search and share line tests between both directions of a step, so half a millisecond gets as far; every path is the one found before.
- **Memory:** Node gave new objects 8 MB on the 2 GB machine and collected them several times a second. The image's entrypoint now asks for 64 MB (32 MB with 1 GB of memory, `NODE_NEW_SPACE_MB`), and on one processor Node's background threads get the lowest priority, so they no longer hold up a tick (`server/src/background.ts`, `docs/server/DEPLOYMENT.md`).
- **Once-a-second jobs no longer share a tick.** Half of all creatures in sight looked round on one and the same tick (about 500, the ticks beside it 30), and the townsfolk's, adventurers', road parties' and camps' checks fell on another. Each has its own tick now, and a creature that comes into sight takes its second look early, so none notices you later than before. The busiest tick of the second: 17.5 → 14.7 ms.
- All three, side by side with the version before on one core each with 1,500 ground piles: average 17.3 → 14.9 ms, p99 47 → 27, slowest tick 119 → 38; about 90 MB more memory.

## v0.334 — Doors, hired vendors and one-time rewards online

- **Doors:** a door's news goes to those near it at once and to anyone farther when they come near (`World.doorNews`), for town and house doors alike.
- **Hired vendors:** the owner of a house may send any vendor out of it (**Send away** in the vendor's window). Its goods and gold go to its hirer's bank, the next time the hirer is in the world (`docs/server/VENDORS.md`).
- **One-time rewards:** what a dungeon fixture or an escort pays and the row that marks it claimed are one transaction (`server/src/world/claims.ts`); which fixtures are used is saved with the realm. A shop or stable command that fails half-way also puts back the purse, the shelf and the pets (`World.counterUndoable`).
- Old saves load as before: the new `fixtures` row and the vendor field are optional.
- Tests: `tests/server/claims.test.ts`, `tests/server/unit/doors.test.ts`, `housing.test.ts`, `vendors.test.ts`, `stables.test.ts`.

## v0.334 — Room kept for players who dropped, and items safe through a death

- **Full realm:** of the realm's places, `WS_RESERVED_PLACES` (12) are kept for players who dropped and are coming back while their character is still in the world, and `WS_RESERVED_GM` (2 of those) for Game Masters. The total stays `WS_MAX_CONNECTIONS`.
- **Items in transit:** an item picked up just before a death stays on the saved ground until the pick-up is written (`Taken.own`, `packGround`).
- Tests: `tests/server/admission.test.ts`, `tests/server/conservation.test.ts`, `tests/server/unit/ground.test.ts`.

## v0.334 — Back online at once when the signal returns

- **Online.** When a phone's network came back while the page was still trying to connect without it, the page waited out its longest pause (up to 16 seconds) before trying again. It now drops that attempt and connects at once.
- Test: `tests/e2e/network_flow.py`, "online mid-attempt".

## v0.334 — The realm watch says when saving falls behind

- `/api/ready` reports `saving.behind`: two world saves in a row that were not whole, 150 s without a whole one, or a character unsaved for two minutes (`Living.behind`, `Gateway.degraded`). The realm watch opens a realm alert for it; both health endpoints still answer 200. What to do: `docs/server/RUNBOOKS.md` section 5.
- Tests: `tests/server/unit/text.test.ts`, `tests/server/text.test.ts`.

## v0.334 — Rare finds: ready to switch on, still off

- **Nothing drops differently: `SF.RARES.DROPS.ON` stays false until the owner turns it on.** What the wilderness test found missing is built and waits with it.
- A spawner that gives a very rare or ultra find runs dry for a while. Such a find says who found it, where and when, and an ultra its number on the realm. Every find is a `rare.drop` row in the economy journal.
- Rares now show their tier in the item's name colour and in words. That part is visible today, on the rares already in play.
- New wiki page "Rare finds", marked coming soon until the switch. Details: `docs/design/RARE_DROPS_PLAN.md` §11. Tests: `tests/server/unit/rarefinds.test.ts`, `tests/server/rares-campaign.test.ts`.

## v0.334 — Rare finds: 44 named cloaks, waiting for the roll

- 25 ultra rare and 19 very rare back capes, each with its own name, colour and hem (`SF.RARES.DROPS.CLOAKS`): the Emberlit cloak from Wyrmhold, the Spectral cloak from the undead, an old watch cloak from each region. Ultras smoulder, sparkle or are half see-through. 0 Ludo. **Nothing drops them yet:** the tiered roll is still off.
- They protect as a plain cape does. Rare-coloured clothes now show their colour in the backpack icon too.
- The supply gate has no blockers left: no find is over its monthly limit, and every tier has something to give wherever it is rolled. What is still to build before switching on: `docs/design/RARE_DROPS_PLAN.md` §11.

## v0.334 — Rare finds: clothes in colours no tailor can dye, waiting for the roll

- 14 rare colours on plain clothes, 102 finds (`SF.RARES.DROPS.HUES`, `CLOTHS`): bone white from the undead, gilded from the Gilt Maw, starless from Wyrmhold. 0 Ludo. **Nothing drops them yet:** the tiered roll is still off.
- They protect as the plain piece does, never wear out, and no dye tub, wash, banner oath or merchant takes them. Players may trade them.
- Tests: `tests/server/unit/rarecloth.test.ts`. The supply gate now finds no single rare or very rare too common; most ultras are still to be made (`docs/design/RARE_DROPS_PLAN.md` §11).

## v0.334 — Rare finds: 54 more decorations, waiting for the roll

- 54 rares cut from paintings the kits already had (`SF.RARES.MORE`), each from one dungeon, creature family or region: the drowned altar, a gilt mirror that lies, the last shift's cart, a clutch of wyrm eggs. 0 Ludo. **Nothing drops them yet:** the tiered roll is still off, and they are in no live pool.
- The roll now reads where a kill was, so dungeon depth and region tables work (`DROPS.place`). A boss's ultra is 0.1 %.
- Backpack icons v1.0.14. What still stands in the way of switching on: `docs/design/RARE_DROPS_PLAN.md` §11.

## v0.334 — Rare finds: the tiered roll and its supply gate, switched off

- The shared roll for rare, very rare and ultra rare finds (`SF.RARES.DROPS`, `src/furniture.js`), stage 1 of `docs/design/RARE_DROPS_PLAN.md`. **It is off: no drop, chance or die changes.** Cosmetic finds only, never gold or gear.
- One source gives one find at most. A place such as a camp can fix and save what it holds before anyone sees it (`offer`, `take`).
- `node tools/economy/rares_supply.js` counts the realm's supply from the world export, fails on a tier outside its band or a find that is not cosmetic, and lists what stands in the way of switching on. What it found and what the owner decides: §11 of the plan.
- Tests: `tests/server/unit/raredrops.test.ts`, `tests/housing-smoke/rares.py`.

## v0.334 — Tighter connection limits on the public realm

- Production allows 2 game connections per account (was 3) and 10 per address (was 30), so a handful of accounts can no longer fill the realm's 120 places. Staging and local servers keep the old defaults.
- A player turned away by the per-address limit now reads that a shared mobile, school or office network can cause it, and the server logs each such refusal (once a minute per address) so a too-low limit shows up in the first days.

## v0.334 — Buttons that did nothing online: crafting, moongates, attribute locks; and bodies, maps and quests

Second round of playing new characters on a local online realm (PL-09-01): the other ten starter quests, dying and being restored, the first jobs of a smith and a mage, the phone and the controller.

- **Crafting works online again.** No recipe could be opened: a merge had dropped the line that lets the crafting window's buttons through the online click filter. `tests/online-buttons.test.js` now reads the source, so a panel button nobody taught `src/online.js` fails the test.
- **Public moongates open online** (the page never placed them, and Interact skipped them), and so do town signs.
- **Attribute locks, magic charms, tidying the bag and "keep this item" work online.** The locks (raise, hold, lower) travel with the hotbar (`hotbar { slots, locks }`) and are saved with the character.
- **Interact beside your own body in a wood opens the body**, not the tree: bodies and keepers come before trees, rocks and stations.
- **A Fire in the Wild (CF1):** the kindling always catches until the errand's fire is lit (a beginner's chance was about 1 in 100), and the bedroll window has its **Make camp** button.
- **A traveller you escort steps off the ferry with you** on the page too; the escort windows say a moongate does not carry one.
- **Escape, M and the controller's B close the map online**, and the online bar no longer lies over it. The controller's highlight scrolls long windows. The Disconnected box is readable and its button has the focus.
- The Character window's title bar keeps the name, the title and the buttons on one row. Quest texts for Fish on the Fire, Binding Wounds and A Plot of One's Own say where to go, a stablemaster's tab reads "Stable", "Longsword" has its capital.

Third round (an hour of crafting, banking, trading, moongates and the Sunken Bell):

- **Dying in a dungeon goes by the dungeon's entrance.** A Greenhand's ghost was carried to the shrine nearest the level's own spot on the map, across the realm; it now goes to the shrine nearest the way in, and a ghost's golden arrow points to the way out first (`C.surface`, `shared/collision.js`).
- **A healer restores a ghost online**, as offline (not a murderer), and Interact beside a shrine or a healer does it.
- **A server restart no longer leaves the game under a "Disconnected" window.** The page always reconnected by itself, but the window stayed over the running game; now the journal says the server is restarting and play goes on.
- **Lamps, ore rocks and chests in the Sunken Bell, Liar's Keep, Gilt Maw, Sorrowstone and Wyrmhold use the kits' art** (`dunTall`, `src/hollowdeep.js`); only Hollowdeep's lamps and rocks did, the rest were plain coloured blocks.
- "… eyes you, but leaves a Greenhand be" is said once by each creature online, as offline. Deaths and rewards read properly ("of poison", "to the Hollow Mother", "new smith tongs").

Fourth round (several characters online at once: a mage, a tamer, a thief, a swordsman and a smith with a house, a vendor, a guild and a ship):

- Eleven Use buttons of the Skills window did nothing online (Animal Taming, Animal Lore, Herding, Veterinary, Camping, Inscription, Cartography, Detecting Hidden, Lockpicking, Poisoning, Remove Trap). So did Report murder on the ghost panel, the skill locks (raise, hold, lower: now kept by the server and saved, `hotbar { skills }`), Open on the spellbook in the bag, a tap on your own bars, Cancel beside Attack, and Back in the controls pages.
- Escape, Cancel and B on a controller stop the work under way (fishing, crafting, taming …) and an armed attack online, as offline.
- Enter opens chat and Space attacks again after a click on a button; they pressed that button once more.
- Interact talks to the shopkeeper, vendor, chest or station beside you when it is nearer than the door. It used to swing the door.
- At sea: Interact on chosen water fishes and no longer opens the hold, and the helm sits clear of the action bar on computers and phones.
- Controllers reach the ghost's Return to shrine and Report, the house placing bar and the helm.
- A skill set to Lower that pays for a gain at the 700 cap says so, and a stat that falls no longer says it "rises".
- Trade: gold typed but not Set goes on the table before Accept counts. Founding a guild is told once, and the banker stops offering a second charter.
- Phone held upright: War, Sprint and Ride sit beside Attack, and the Pets button leaves the target frame's × free. Recipe rows say what is missing instead of "at the any". The Options window hides Save now and Delete character online.

Fifth round (a brand new account online, mouse and keyboard only, following what the game says):

- **Doorways let you in** (`SF_MOVEMENT.walk`, game and server alike). Door frames and corner posts stand 2 cm proud of the wall, and that stopped a body sliding along it dead; the gap itself is narrower than a running step, so a slide could jump over it. A push beside an open door now steps into it.
- **The errand line and its golden arrow were hidden from every online player.** They show now; the arrow to the king leads over the drawbridge and to the Great Hall's door, not at its back wall; and the quest you follow is still followed after a login or a server restart.
- A newcomer's first royal audience is given at any hour (the court is shut for more than half the day), and it ends with who has work for you.
- **Numbers can be read.** The pixel font's 5 and 2 looked like S and 8 on the clock, item counts and distances; its ten figures now come from Jersey 15 (SIL OFL, `assets/fonts/`).
- The first words in the log tell a new player what to do instead of listing server systems; a refused sign-up form keeps what was typed; "Check your email" names the address.
- "Step closer to … to talk" and "Walk up to it: you strike by yourself" replace two dead ends. A trainer you were sent to for work opens on Work.
- **Snare kits work online**: set, hidden from others, found, disarmed or sprung, under the PvP law (`server/src/world/snares.ts`, docs/server/DUNGEON_DEVICES.md). The Talk button gets a word from ordinary townsfolk.

## v0.334 — The server restarts itself when its world freezes

- **Stalled-tick watchdog** (launch PL-03-02, `server/src/ops/watchdog.ts`): Fly's health check only takes a machine out of routing while `/api/health` is 503; it never restarts it. Now a world tick stalled for `TICK_STALL_EXIT_SECONDS` (default 60, 0 = off, off in tests) runs the normal shutdown (everyone saved, exit 1), and a worker thread kills the process if the event loop itself is blocked that long. Both Fly configs restart a failed machine (`[[restart]] on-failure`). Nothing fires before the first tick.
- **Admission cap** (PL-04-07): `fly.production.toml` sets `WS_MAX_CONNECTIONS = 120`, the proposed certified capacity of one performance-1x; the owner confirms the number before launch. Over it a login gets "The realm is full. Trying again…". Staging keeps the default so load tests can go to 200.
- Tests: `tests/server/unit/watchdog.test.ts` (no stall at boot or while ticking, one shutdown on a stall, a blocked loop is killed).

## v0.334 — Random camps in the wilds

- The online server puts up to four temporary camps in the mid and far wilds: brigands, orcs, lizardmen, ratmen, ogres, or friendly travellers who tell of a camp they saw. They stay 45 to 90 minutes, can be cleared, and stay as they fell until nobody looks: the fire out and a tent down.
- Members are creatures the wilds already hold, so there is no extra creature, loot or gold. Camps survive a restart (`wild_camps` row). On by default (Asmax, 2026-12-23); `WILD_CAMPS=off` takes them down. Design and numbers: `docs/design/RANDOM_CAMPS.md`.
- Fixed: human foes online (road bandits, footpads, smugglers) were drawn as a name and a shadow only; they are now dressed as in the offline game.

## v0.334 — Creatures with no way to you stand still instead of shaking

- **Owner, 2026-12-23:** "why npcs shaking and jumping instead of walking?" A bandit or smuggler kept from you by a cliff, a wall or water stepped to its side and slid back many times a second, its pose flickering between walking and standing. Now it notices that its steps undo each other and stands facing you until there is a way on, you move, or its packmates push it well aside (`SIDE`, `sideOk` / `sideNote` / `sideStay` in `shared/movement.js`). Walking round a post, a corner or along a wall is unchanged.
- The same rule for creatures online (`stepTo`, `server/src/world/creatures.ts`), and offline for pets and Wren. A creature that does slide along a wall is drawn walking, not gliding in its standing pose.
- Tests: `tests/world-smoke/chasepath.py` (4), `tests/server/unit/ai-nav-creatures.test.ts`.

## v0.334 — Bugs a new player meets online: bodies, the king, starter quests, upright phones

Found by playing eight new characters on a local online realm (PL-09-01), fixed and played again:

- **Shopkeepers, bankers, trainers and guards have their bodies back online.** Since #689 they were a name and a shadow: the server never said who they were, and the old sprites were gone.
- **Lord Scottish and the six court and crown officers stand at their posts online** (a counter of kind `talk`: words, no trade), so "Present yourself at court" can be finished. Which audience you have had is kept with your quests.
- **The quest arrow and the names in quest windows no longer go blank** when the giver is out of view: the welcome lists every giver's place (`givers`).
- **Dead bandits, footpads and smugglers lie down as people**, not as a skull marker (`src/corpses.js`), offline too.
- **Timber for the Hearth can be done:** every tree near the capital wanted Lumberjacking 30. In the starter ring (230 m) they are common pine, one in 41 stays rare (`abGroveTier`).
- **An Edge for Hammer & Mail** takes the finished dagger online (the page compared the wrong id).
- **A phone held upright:** the online bar lay over the hotbar, and the hotbar ran off the left edge. The bar is a strip along the bottom, the hotbar spans the width, Attack and Say stand above.
- Small: old "trading is not online yet" text, a blank name in the kill line, "You let The spell go.", a friendly spell tapped on your own body, repair wording, the creator's kit list.
- New tests: `tests/server/item-lifecycle.test.ts` (one item through 17 moves, the server killed in the middle of each and after it: never lost or doubled), `tests/hostile-text-smoke/run.py` (markup in names, books and marks is shown, never run).

## v0.334 — A restart no longer cuts off a busy realm's last saves

- On SIGTERM the server saves every character, then the world, then exits. It used to force-exit after 10 s, but a 200-player save drain has taken 17 s, so a restart under load could stop before every save finished. It now waits up to `SHUTDOWN_GRACE_SECONDS` (default 25 s, under Fly's 30 s `kill_timeout`) and logs a fatal line if it ever has to give up.

## v0.334 — Stricter checks on saved text, and a realm save that can go in by parts

- Text players write (books, notices, adverts, speech, guild titles and charters, proclamations, help pages) is always made of whole characters: checked when a message arrives, in each cleaner, and when it is stored (`shared/protocol.js` `goodText` / `cleanJson`, `server/src/db/json.ts`). Long text is cut between characters, so an emoji at the end of a line is kept or dropped whole. Nothing already saved changes.
- If the database refuses one row of a realm's save, the other rows still go in; creatures, goods and gold are always written together (`server/src/world/living.ts` `OWN_ROW`, `docs/server/LIVING_WORLD.md`).
- Economy journal rows of the banner war use names the table takes (`banner.trap_gone`, `trap_disarmed`, `trap_sprung`, `guard_slain`), and any name is put in that form before it is written (`journalName`, `server/src/world/ledger.ts`).
- Tests: `tests/server/unit/text.test.ts`, `tests/server/text.test.ts`, `tests/server/banner.test.ts`.

## v0.334 — Camp art: tents, fires, lookouts and huts for camps in the wilds

- A new environment kit, `camp-v1` (26 sprites, Blender, 0 Ludo): ridge tents, lean-tos, bedrolls and stakes in both orientations, a lit and a cold fire ring, a cookpot, a lookout post, an orc hide tent and skull totem, a reed hut, a drying rack, a log seat, a fallen tent and a broken crate. Ids are `cp_*` in `ENV_SPR` / `ENV_COL`.
- Art only: nothing places these pieces yet. The random camps feature looks them up by id.
- The cart robbery scene gets `cr_cart_wreck_x/_y`, `cr_wheel_flat`, and flat ground paint `cr_ruts_x/_y` (a 2 m stretch) and `cr_bootprints_x/_y` (leading toward +x / +y).

## v0.334 — A struck person stays on their shadow

- **Fixed, 2026-12-23:** the human `Hit` clip was rendered with the whole figure carried away from its feet (up to 28 px up or 55 px sideways by the last frame, depending on facing), so a hit player, townsperson or hireling jumped off their shadow for 0.3 s. The drawing now moves every layer (body, armour, weapon, cape, hair) back so the feet stay where they were (`H3_HIT`, `h3HitShift` in `src/game.js`, used by `drawPlayer3D` and `drawNpc3D`); the flinch itself is unchanged.
- The table is measured from the `Hit.png` sheets (male and female). Creatures are not affected: their hit frame is drawn in place. If the Hit clip is ever re-rendered, redo the table.

## v0.334 — A fifth off the server's 200-player tick

- **Tick cost, 2026-12-23** (launch limits: 200 players under 15 ms average, 40 ms p99). Every message to every player is the same as before, byte for byte; nothing about the game changes.
- **One object shape for each kind of body.** Creatures had eight shapes again (quality and flight fields were added after birth) and characters gained new ones as they played; every field is now there from the start (`Population.born`, `World.add`), and all species share one shape. A new optional field goes there too: `tests/server/unit/tick-shapes.test.ts` fails otherwise.
- **Interest:** a cell whose bodies stayed put is refreshed in place (only positions and movers), and a cell a player knows completely is skipped up to the leave radius, not only the view radius. Row numbers are looked up instead of written afresh.
- **Creatures:** each map cell lists its creatures and characters once until someone comes or goes. Open ground is one byte a tile (`server/src/world/openground.ts`), so most `canStand` questions are one read.
- **Send:** a state held back for a tick (`SEND_PACE`) is written as text once, when it leaves; plain-ASCII messages go to the socket as one string instead of two buffers each.
- 200 gameplay bots on a local server, before and after side by side: tick average 10.4 → 8.2 ms, p99 20.8 → 16.7; interest 3.8 → 2.8, creatures 2.5 → 1.6, move 0.94 → 0.71, fight 0.80 → 0.58, send 1.8 → 1.7. The hosted run decides.

## v0.334 — Ground piles cost the server little at 200 players

- **Tick cost, 2026-12-19:** since piles lie an hour (#758) a busy square holds hundreds, and staging's 200-player tick grew (interest 3.9 → 6.6 ms, send 4.2 → 5.5 ms). Every viewer read every pile near it every tick, and a walker at the edge of a square of piles was told each of them again and again.
- Each cell's still bodies (piles and corpses, not ships) are kept in its snapshot until one is dropped or taken away; a viewer re-reads them only when that set changes or it has walked far enough to change what it sees of them. The enters and leaves are exactly the ones the plain scan made (new cases in `tests/server/unit/crowd.test.ts`).
- A pile or corpse now leaves your view 8 m past the view radius instead of 4 (`STILL_MARGIN`, never past the scanned square). In the 1800-pile bench: pile enter/leave messages 35 → 10 a tick, interest about 2.6 → 2.3 ms (local box).

## v0.334 — A building atlas that fails to load is loaded again

- Discord report 2026-12-19 (Android Brave): the West Bank in Abeerdoom showed its roof but no walls. The wall pieces were all there; the small `abgrey` art atlas they draw from was not usable on that phone, and `envDraw` skips a sprite whose atlas is missing without a word. The reproduction (not the cause) is in `/mnt/project-files/bug-missing-wall/`: the bank's wall pieces removed by hand give the player's screenshot exactly.
- Every environment atlas (`ENV_ATLAS`, `src/game.js`) is now decoded before it counts as loaded, and one that fails is loaded again up to three times. If it still fails the game goes on and says so once in the console (`ENVI_FAIL`). The cause on that phone is not proven; this is the self-heal, not a confirmed fix.

## v0.334 — Cheaper socket sends on a busy server

- **Busy-realm send pacing** (`SEND_PACE` in `server/src/realtime/gateway.ts`, owner 2026-12-19: movement 10 times a second when 100+ are on): with 100 or more connections, a connection whose queue holds nothing but `state` (movement, its own place) is written every second tick (half the players on even ticks, half on odd), and its two states go as **one**: the newer tick and self, and the newest row of every body that moved in either tick. Anything else (a hit, a word, an enter or leave) goes out that tick with the state before it, and replies still go at once. No body's last place is lost, nothing is reordered, seq has no gap. Staging showed that only writing two states in one socket write cut writes by 44 % and saved nothing (the bytes are the cost), hence the merge. Local 200 bots, gameplay, 180 s runs off/on: send 2.55 / 2.51 → 1.55 / 1.74 ms, out 2.6 → 2.2 MB/s, states −33 %. Below 100 players nothing changes. `/api/metrics` realtime `paceHeld` / `paceMerged` count the held writes and merged states.
- The online client places other bodies' moves by the server tick they were made in (`owStamp` in `src/online.js`), so two states arriving together still play back 50 ms apart.
- Load reports: a window's `systemsMsPerTick` is now measured over the window. It was the average since the server started (the login ramp included), which made a steady 200-player tick look ~20 % larger than its systems ("time outside the systems").
- Tests: `tests/server/net-order.test.ts` (pacing keeps order, holds at most a tick, never holds other messages), `tests/server/unit/load-verdict.test.ts`.

## v0.334 — The house decorator: a toolbar to place, raise, stack and turn everything you lock down

- **Owner, 2026-12-19:** the old game's interior decorator, as a small house toolbar instead of commands. In your own house a **Decorate** button opens a carved-wood bar: choose a lock down with ◀ ▶ or by clicking it, nudge it with four arrows, **Raise** / **Lower** it (onto a table, onto a shelf), **Turn** it, tick **Fine** for small steps (0.05 across, 0.02 up), **Lock down…** from your backpack, **Release**. It shows "Locked down X / Y" (cottage 40/50, hall 90/110, corner house 160). Phone and controller ready; W A S D keep walking.
- **Every lock down stands in the house as itself**, at its height and in the world's draw order: rares, candles, books and plates as well as furniture (they used to be icons drawn over everything on the floor).
- Online the server checks every step (`house { op: 'lift' }`, `nudge` with `fine`; owner or co-owner, inside, within reach); the height is the item's `fz` prop, no schema change.
- Design: `docs/design/FURNITURE.md` (SBX-1c). Tests: `tests/housing-smoke/decorate.py`, `tests/server/unit/housing.test.ts`.

## v0.334 — Travellers on the road can be hurt, and a bandage helps them up (online, off)

- With `ROAD_RESCUE=on`, hostile creatures and brigands go for the pilgrims, pedlars and lost travellers they can see. One beaten down lies wounded, never dies, and their companions wait.
- Tap them and press **Bandage**. They thank you by name, say what hurt them and where it is now, and walk on to town. Unhelped, they get up alone after 3 minutes. It pays nothing.
- Design: `docs/server/ROAD_RESCUE.md`. Tests: `tests/server/unit/rescue.test.ts`, `tests/e2e/rescue_flow.py`.

## v0.334 — A stale save can no longer take an item another character holds

- When a character's items are saved, an item id that belongs to someone outside that save used to move over to the saver. Now the whole save is refused and rolled back, with its progress and journal rows (`Characters.replaceInventories`, `docs/server/ITEM_CUSTODY.md`). Trades and thefts still move items both ways.
- A refused save is named in the log, `item custody conflict`, with the item and the characters. It is retried and refused until someone looks: see `docs/server/RUNBOOKS.md` §2.
- Tests: `tests/server/item-custody.test.ts`.

## v0.334 — A robbery on the cart road leaves a wreck and tracks (online, off)

- **What a robbery leaves behind, behind `ROAD_AFTERMATH=on` (off by default):** when Tobin has to abandon his cart or is killed on the road, a split wheel, torn packing and the cart's ruts stay there for half an hour. If the raiders got away with goods, their boot prints lead off along the way they really took. Everyone can see it and examine it (E or a tap); Tracking ("people") beside the prints reads them further, for the tracker only. It holds no items and no gold. `server/src/world/aftermath.ts`, `src/roadscene.js`, [docs/server/ROAD_AFTERMATH.md](docs/server/ROAD_AFTERMATH.md).
- **Fixed, on for everyone:** raiders whom nobody was watching were home again the moment they turned back, because the time spent lying in wait counted as walking. They now walk home at their own pace, so they can be caught on the way (`server/src/world/raids.ts`).

## v0.334 — The boats moored at the piers are drawn from the real ship art

The tillerman is no longer a code-drawn figure: `shipCrew` (`src/ships.js`) makes him a pseudo-NPC with the wardrobe's `sailor` look and draws him through `drawNpc3D` like townsfolk, at the helm and facing the way the bow points, in all four facings, offline and online (same draw).

The royal packet at the Abeerdoom pier and the Vespar and Moonglen boats were still the old plank-and-stick stand-in (`boat` in `src/anniabreen.js`), so a harbour showed a tiny sail next to a player's Ludo caravel. They now draw the same hull and rig as the player ships (`shipDrawMoored` in `src/ships.js`): the caravel at Abeerdoom, the sloop elsewhere. Ship images are now decoded at game load, and a ship whose art is still decoding is skipped for a frame instead of drawn as the plank stand-in (the hull polygons remain only for builds without `SHIP_ART`). Player ships (offline and online) already used the art on `main`; checked with a caravel placed at the Abeerdoom quay.

## v0.334 — A broken body in a saved world no longer takes a good one's items with it

- When the world is restored, a body or pile whose own id was already used is dropped. Its items were still counted as seen, so the same items on a good row after it were dropped too. They are now free for that row (`unpackGround`, `server/src/world/ground.ts`).
- Tests: `tests/server/unit/ground.test.ts`.

## v0.334 — Rare-coloured animals, pet deeds and pet quality grades

- **Rare coats** (owner request 12-19, "rare spawn, not pokemon"): when a spawner brings a tameable animal back after a kill or a taming, one time in a thousand it comes in one of its kind's 2-4 rare coats (pale ghostly, sickly green, ember red, frost blue, shadow black, gilded, dusk violet), named for it ("a pale ghostly horse") and drawn in it. Tamed, it keeps the coat for life: pet save, stables, riding, bonding and revival, and the secure trade window, offline and online. Cosmetic only. Rules in `shared/rarehues.js` (new, shared with the server), design `docs/design/RARE_HUES.md`, wiki Taming page.
- **Grades** (owner 12-19, "Make grade of rare horses. Make horse half transparent ultra rare"): rare 80 %, very rare 18 %, ultra rare 2 % of rare respawns. The ultra-rare **spectral** coat (about 1 respawn in 50,000, any tameable kind) is drawn half see-through; Animal Lore and the taming line name the grade; the GM coat list shows it.
- **Pet deeds** (owner 12-19, "mamy deed na horse?"): **Deed** at any stablemaster turns a stabled pet into a `pet_deed` item to trade, bank, vend or give. **Claim from deed** at any stable brings the animal out (coat, grade and training kept; it bonds again). The tooltip shows its grade and numbers. Online counter `petdeed` / `petclaim`. `docs/design/PET_DEEDS.md`.
- **Pet quality** (owner 12-19): every tameable animal is born Weak, Poor, Ordinary, Fine, Strong, Superior, Exceptional or Legendary (−12 % to +15 % on a tamed pet's starting numbers; Legendary 1 in 2,000), and training adds its 20 % on top. Animal Lore shows the grade on wild animals and pets. A wild animal fights as its kind. `docs/design/PET_QUALITY.md`.
- Tests: `tests/server/unit/petdeeds.test.ts`, `tests/server/unit/petquality.test.ts`, and more checks in `tests/pet-smoke/rarehues.py`.
- **Game Masters** can raise an animal in a rare coat: the offline GM panel's Rare coat choice, and online the event spawn's `hue`; that event animal is the one a player may tame (the prize) and then stays theirs when the event stops.
- Offline stables now keep a stabled pet's bond and what it learned (`stableRows` dropped them whenever it read the stable list).
- Tests: new `tests/pet-smoke/rarehues.py` (offline, 31 checks) and `tests/server/unit/rarehues.test.ts` (6 tests).

## v0.334 — A robbed item can stay itself in an NPC's hands (server, off)

Nothing changes in play until `NPC_CUSTODY=on` is set. With it on, an outlaw who robs a body holds the very item: its id, maker, quality, metal, wear and salvage. It falls with him when he dies, and its owner can take the same item back, also after crashes and failed writes. He never sells it. `docs/server/NPC_CUSTODY.md` has the design and what is left to decide. Tests: `tests/server/npc-custody.test.ts`, `tests/server/npc-custody-live.test.ts`, `npm run test:conservation -- --outlaws`.

## v0.334 — Every item lies on the ground as itself; rare finds turn up in towns and dungeons

- **Ground items (owner, 2026-12-19):** a dropped item lies by itself, drawn with its backpack icon, and anyone can tap it to see it and **Pick up** the whole stack. Drops fan out a step apart (`SF.GROUND`), on standable ground only. Everything dropped lasts an hour (was 10 minutes online); each drop decays on its own clock. Bodies, ruins, cargo and overflow heaps keep their bag. Online a one-thing pile tells everyone what it is (`one` in the remains payload).
- **Rare finds:** six new decoration rares (fruit basket, dusty wine bottles, stack of old books, forgotten frying pan, skull candle, vase of dried flowers; icons painted in code, pack v1.0.13, 0 Ludo credits) appear at 37 fixed spots in kitchens, inns, libraries, chapels and every dungeon's deepest level (a dungeon spot gives that dungeon's rares). One at a time per spot; 1–3 days after it is taken; lies a day. Server `server/src/world/rarespots.ts` (guarded tick), offline timers in the save.
- Design and the calls taken: `docs/design/GROUND_ITEMS.md`. Tests: `tests/server/unit/rarespots.test.ts`, `tests/world-smoke/ground_items.py`, updated drop tests.

## v0.334 — The cloak picked in the creator is worn, in its colour

- Owner report 2026-12-19: the creator let you pick a cloak colour, but the character had no cloak, in the preview or in the game. A new character now starts wearing a cloak in the colour picked ("No cloak" gives none), offline and online alike: both use the one starter kit, `SF.CREATION.kit` (src/creation.js), through `shared/game-rules-adapter.js` on the server.
- The world figure never coloured the hooded-cloak sheet at all, not even for a dyed cloak: its cape is olive brown, which the robe tint skips. A new tint mode, `cloak` (`n3Tint`, src/npc3d.js), recolours only the cape and leaves the clothes and skin under it alone. An undyed cloak takes the creator's colour (`GEAR.cloakHex`, sea teal by default), as the icon and paper doll already said. A dye still wins. NPC looks are unchanged.
- The creator's previews wear it too. The traveller sprite shows the cloak. The painted portrait is now the game's own paper doll (v2), showing the starter shirt, trousers, shoes and cape. The v2 doll now paints a player's undyed cloak and shirt in the colours picked in the creator, as the world figure does. Dyes still win, and NPC looks keep their own colours.
- Characters made before this keep what they have. A cloak costs little at any provisioner.
- Tests: `tests/creation.test.js` (kit), `tests/server/unit/adapter.test.ts` (online starter item in the cloak slot), `tests/creation-smoke/run.py` (preview drawn crimson, world figure in crimson after Begin). Before/after: docs/qa/img/2026-12-19-creator-cloak.jpg.

## v0.334 — A UO-style back cape, worn over everything

- Owner 2026-12-19: the hooded cloak covers the whole body, so a shirt or armour could not show under it. The new **cape** (item `cape`, Tailoring 12) hangs from the shoulders down the back, over normal clothes and armour; the hooded `cloak` stays its own item.
- Art, no Ludo: modelled in Blender from the body (`make_gear_piece.py cape`, draped over the mesh, skinned to the spine and pelvis) and rendered for both bodies in every world clip (Idle, Walk, Run, the war and attack clips, Cast, Hit, Death for corpses, Ride and RideRun), 8 directions, as one neutral grey sheet (`cape_cape`). The paper doll v2 has its own `cape_cape` layer behind the body.
- Dye: `src/cape.js` tints the grey sheet to the item's dye, else to the cloak colour picked in the creator, keeping the folds. Dye books dye a cape like any cloth cloak.
- The creator's cloak pick now gives a cape (offline and online starter item); characters made before keep their hooded cloak.
- Tests: `tests/cape-smoke/run.py` (new CI line), `tests/creation.test.js`, `tests/server/unit/adapter.test.ts`, `tests/creation-smoke/run.py`; `tests/hero3d-smoke/run.py` now serves with threads (sheets dropped on Windows).

## v0.334 — Player experience QA III fixes (PR #708: QA-19 to QA-22)

- **The target card's button acts on that target only.** Talk, Trade, Bank, Loot, Mine, Chop, Fish and Gather on the card used to run the contextual Interact: with the person out of reach it could bind the shrine, open a door or gather something else beside you. Now out of reach or out of sight it says "Walk up to … first" (or "Move closer") and does nothing else, offline and online. E keeps its contextual meaning.
- **Sell tab:** starter gear is no longer offered and then refused; the tab says it is never bought back and names it. The Sell tab, the offline sale and the server read one rule, `SF.npcSellRefusal` (`src/pricing.js`).
- **How to play** gives the real spell hold (30 s, `SF.MAGERY.HOLD`), the twelve-slot action bar and the keys you have bound now; First Aid, body and skill numbers come from the rules.
- **First hints:** a character whose chosen skills are already past what teachers offer (a Blacksmith: Blacksmithy and Mining 50) is told they rise by work, with Greta Delve and Tobias Ironhand first, and the arms teacher only as optional.
- New `tests/keys-smoke/qa708.py` (in `run.py`).

## v0.334 — Player experience QA II fixes (PR #690: QA-11 to QA-18)

- **Escape** lets go of a held spell, a spell being prepared, or a skill waiting for its target first, as in the classic client, even with the backpack, spellbook, a popup or any window open. The next press closes the window. The controller's B does the same. A text field keeps Escape for itself.
- **Next person** (Shift+E; also Previous person and Next anyone, unbound): townsfolk, guards, merchants, adventurers, your hireling and other players. Q is labelled **Next hostile** everywhere. With no hostile near, Q points to Shift+E. Controller: hold LB and push the right stick to pick the person that way.
- Speech bubbles are part of the overhead label layout, so bubbles and names no longer overlap.
- Someone's paper doll opens below the minimap, not over it, and names and titles a townsperson as the target card does ("Pilgrim", not the clothing family "Villager").
- A stack's weight "each" is the item's own (bandages: 0.05 for 1, 19 or 100), not the rounded stack total divided back.
- The slot sheet marks each slot "replace", "already here" or "empty". Replacing a slot says what it replaced and offers Undo.
- Closing the backpack clears its search. A narrowed backpack says how many stacks it shows, with **Show everything**.
- New `tests/keys-smoke/qa690.py` (in `run.py`): keys, mouse, touch and a stand-in gamepad. Results: `docs/qa/2026-12-18-player-experience-ii-results.md`.
- The new Next person, Previous person and Next anyone actions take the shared targeting reticles on the bar (friend reticle with ☺▶ / ☺◀, neutral reticle with »), like the other targeting actions.

## v0.334 — Paper doll v2: the classic doll pose

- The paper doll is rebuilt in the classic pose: arms angled out from the body, forearms bent, a weapon held in the right fist and a shield or bow in the left. Asmax's call (2026-12-18): hands hanging straight down made every weapon look wrong.
- Each body is one painted base figure (rendered on the owner's PC, painted with Ludo: 8 credits, ledger in `assets/art/paperdoll-v2/README.md`) with one layer per item on top, drawn in a fixed order (cloak back, trousers, feet, shirt, legs, arms, chest, tunic, hands, robe, belt, neck, head, cloak, shield, weapon). Metal and cloth are coloured at draw time from masks, so every ore and dye shows.
- 111 layers for the male body and 110 for the female: every armour family and piece, 11 helms, 3 gorgets, 5 shields and all 49 weapons. They are built by `tools/art-pipeline/build_paperdoll_v2.py` (with a light painterly pass) and checked by `tools/art-pipeline/check_doll_proportions.py`. The layers themselves are rendered on the owner's PC by `tools/art-pipeline/render_paperdoll_v2.py` with `tools/art-pipeline/blender/doll_pose.py` (DollPose, masks, proportion check step).
- The base figure is bare and wears the character's own looks: the body takes their skin tone, and the head is their painted creator head (face, hair and beard) scaled onto the doll. Under a helmet the hair is left off, as before. Shirt, trousers, belt and footwear are separate pieces, and taking boots off shows bare feet.
- A ring sits under the glove and a bracelet over it, and a necklace goes over the clothes and under a gorget. The band or chain takes the item's metal and the gem keeps its colour. A cloak is a draped cape that hangs behind the figure. Items with no v2 layer are listed, not drawn. Royal outfits and bodies with no v2 layers keep the v1 doll.
- Pointing at an item on the figure still names it.
- Test: `tests/paperdoll-smoke/v2.py` (in CI).

## v0.334 — staves, crooks and spears carried upright

Staves, crooks, spears and polearms (the 20 Glaive-family weapons) now stay vertical in the hand while standing, walking and running, as in UO, instead of pointing along the forearm. `tools/sprites3d/sf_render.py` swings a layer's rigid weapon about the grip each frame (layer option `upright`, set for Glaive weapons by `tools/art-pipeline/build_hero3d.py`); Idle, Walk and Run sheets were re-rendered for both bodies. Combat clips (WarIdle, WarWalk, WarRun, attacks, Cast, Hit, Death) are unchanged.

## v0.334 — Fleeing animals no longer freeze against shores, rivers or walls

The owner saw a red deer standing stuck on the sea shore of the Abeerdoom east road (2026-12-18; earlier, 12-17: "animals running away get stuck on river"). A fleeing creature ran straight away from its fright and only sidestepped, always to its own left, once that step got nowhere; pressed against water, a cliff or a wall it shuffled on the spot for as long as the fright stayed in sight, which for a sated wolf lying nearby is for ever. The river fix (PR #606) never reached `main`; it is carried here and extended.

- `shared/movement.js` `fleeWay` (`SF_MOVEMENT.FLEE`, from #606): the creature looks 0.6 and 1.4 m ahead on its line of flight; if that ground is water, a wall or a cliff it takes the nearest open heading, turning in 30° steps either side up to 150°, so it runs along the bank or the beach, round the bend, or darts past out of a corner. A side once taken is held 2 s. Open ground: straight on, as before.
- `shared/movement.js` `fleeStuck` (new): a flight that has not moved 0.8 m in 1.5 s (a cove, a dead-end gully) is given up: the creature walks home by its routed walk, round whatever hemmed it in, and ignores that fright for 4 s so it does not bolt straight back into the same corner. A rooted or bound creature is never judged stuck. Being struck still makes it flee at once.
- Game (`src/game.js` aiMon `flee`, `src/ecology.js`) and server (`server/src/world/creatures.ts` `flee`, stat `cornered`) use the same rules. Server parity from #606: a creature hunting a creature keeps after it through its wind-up (the game's pounce).
- Map-wide survey (579 sampled shore, cliff and wall edges, a deer with a resting wolf or you 4 m inland): pinned more than 2 s 41 times by a wolf and 89 times by you on v0.321; now 0 and 0. Tests: `tests/world-smoke/riverflee.py` (river banks, the Abeerdoom shore spot, shores/cliffs/walls map-wide with a wolf and with you; in `world-smoke/run.py`), new `tests/server/unit/flee-shore.test.ts` (the rule, the Abeerdoom spot, 40 map edges online); `pets.test.ts` puts a startled hare back before taming it.

## v0.334 — Blender stair and floor joists for two-storey buildings (storey-v1 kit)

The stair of every two-storey building was nine boxes drawn in code; it is now a Blender piece, and the floor between storeys has a visible beam.

- **Stair.** `st_stair_x` (rises west) and `st_stair_y` (rises north): nine oak steps with stringers, risers and a rail on the open side, 3 tiles long and one storey (2.35 m) high, anchored at the stair's top corner. `drawStoreyStair` (`src/storeys.js`) draws the piece and keeps the old boxes as the fallback when the kit is not loaded. Seen from upstairs it is still clipped to the stairwell opening.
- **Joist band.** `st_joist_x`, `st_joist_z`, their `_b` texture twins and `st_joist_c` (corner block): the rim joist and the beam ends of the upper floor, a little proud of the wall, placed under every outer upper wall and corner piece by `storeyWalls`. The inn's partition walls upstairs stand on the floor and have none.
- **Kit.** `storey-v1` in `tools/envkit/kit_blender.py` (original, no Ludo, 7 sprites), packed to `assets/art/envkit/storey-v1/` and `src/envkit-art-storey.js` (in `build.sh` after the inn embed). Notes: `docs/art/ENVKIT_STOREY_V1.md`.
- Tests: `tests/storeys-smoke/run.py` checks the kit is loaded, every stair has its piece for its direction and every outer upper wall has a joist band.
- Docs: the stale "5 armour sets clip on attack frames" line in `docs/audits/CRAFTING_ASSET_GAPS.md` is gone: measured on the current sheets, attack clips never touch the cell edge; only Death and Hit do (QA S6B-2, wider cell is a later task).

## v0.334 — Faster interest management for 200 players (server tick)

- Server only, nothing a player sees changes: the interest step (who each character is sent each tick) does less work per viewer. Each viewer's square of grid cells is found once and kept until a cell in it is made or emptied, and shared by everyone standing in the same cell; a cell whose every body a viewer already knew (and nothing came, went, hid or showed since) is read for its movers only; the move rows are written as text once each, with a fast writer for their three-decimal numbers, and joined per viewer while they are collected, so the gateway writes a state's rows in one piece; the "you" part of every state is built field by field, and whether an unchanged character is sent again is decided from the values instead of a text signature built every tick.
- Same messages, same order, same text: `tests/server/unit/crowd.test.ts` checks every state's text against `P.encode`, every "you" against the old spread-built one (keys and order), when a state is sent against the old signature, and the move-row number writer against `JSON.stringify` (300,000+ numbers); the existing scene compares enters, rows and leavers with the plain per-body scan, tick by tick.
- Measured (local, 4 cores): in-process bench (200 characters: 90 at the Quay, 40 in towns, 70 in the wilds; 3,340 creatures) interest 3.41 → 2.52 ms a tick, whole step 10.75 → 9.48 ms, step CPU 12.2 → 10.5 ms. Live 200-bot gameplay mix (`npm run test:soak -- --stages 200 --mix gameplay`): see the PR.
- `world.ts` (`hood`, `fillView`, `Known.settled`, `MOVES_TEXT`, `numText`/`rowText`, `selfChanged`, `selfPayload`), `gateway.ts` `encodeState`.

## v0.334 — Server tick: socket send timed, idle creatures and interest cache cheaper (#700, #702, #706)

- Server only, nothing a player sees changes. Metrics time the socket flush as `send`, and per-character systems are timed once a pass (`World.guardEach`) instead of once per character (#700).
- Creatures share one object shape, and idle creatures in sight walk every other tick: about half the idle-creature cost at 200 players (#702).
- Interest: cell snapshots reuse their body list, settled cells are kept by place in the scanned square, and move rows live only in the cell snapshot (no per-tick map): about 16–20 % cheaper at 200 players (#706).

## v0.334 — Up to four action bars, horizontal or vertical, anywhere on the screen; Space uses the waiting bar action; classic double-click

- **More bars** (owner: "like in WoW, you can choose one, two, three, horizontal or vertical"): bars 2, 3 and 4, twelve slots each, shown from the bar's gear button (**Action bars**, also Options > Interface). Per bar: shown or hidden, horizontal or vertical, size, spacing; **Move bars** puts a handle on every bar (the main one too) to drag it anywhere, Done or Esc. Slots are `P.hotbar[12..47]`, kept by the server (`HOTBAR_SLOTS` 48; the page sends only up to the last slot used); keys `slot:13` … `slot:48` start unbound and take any key or Shift / Ctrl / Alt chord through Quick Bind or Options > Controls; controller positions and control profiles reach them too. Layout per device and character (`shardfall.abars.v1.<char>`). A phone held sideways shows only the main bar.
- **Space** (owner: "Space is the skill chosen on the bar, not only attack"): while a bar action waits for its target (a held spell, or a skill's cursor such as Animal Taming), Space uses it on your selection; otherwise Attack as before. The Controls hint and Keys list say so.
- **Double-click** (owner: "double click to attack must work, double click to loot, double click to talk"), offline and online (`src/dblclick.js`): a creature is attacked (war mode first); a person beside you is talked to, further away their paper doll opens (as before); in war mode a person is attacked (an innocent asks first); remains open; another player: paper doll in peace, attack in war. In the backpack, double-click food, a potion or a bandage to use it. Mounting your own horse stays with the pets change (`rideDbl`). A single click does what it did.
- Tests: new `tests/keys-smoke/bars.py` and `tests/keys-smoke/dblclick.py` (real mouse double-clicks); `input.py` expects 48 positions. Browser automation only; no real device.

## v0.334 — Pets go round fences to fight, keep their own spot behind you; double-click your horse to ride

- **Pets round fences (offline):** a pet or summon sent at a creature (Kill, Guard) or following you no longer presses on a fence: it walks straight while that gains ground, then round on the navigator and in by the gate (`petWalk`, src/game.js; one local search through the shared queue, never a jump). A creature it cannot reach: after 4 s it gives up, says "cannot find a way", and an attack order turns back to follow. Online already did this (server `followTo`, stage 5).
- **Followers spread out (offline and online):** each pet following you has its own spot behind you, at least 0.9 m from the next (`SF_PETORDERS.followSpot`, shared/petorders.js; game `petSpot`, server `Population.petSpot`), so two horses no longer stand in one another.
- **Double-click to mount:** two taps within 0.7 s on your own horse mount it (the Ride key's rules: yours, in reach, not aboard a ship), offline and online (`rideDbl`, src/mounts.js). Anything else keeps its double-click.
- Tests: new `tests/world-smoke/petfence.py` (Abeerdoom Cemetery east fence: 4 starts outside, a ghoul inside; following round the fence; unreachable gives up; followers apart; fails 5 checks on main), `tests/pet-smoke/run.py` (one tap selects, double tap mounts), `tests/server/unit/ai-nav-pets.test.ts` (followers apart online).

## v0.334 — Worn gear on NPC and other players' dolls shows its real weight

- **Weight NaN fixed:** pieces worn by NPCs and other players arrive without a stack count, so `SF.itemKg` multiplied by `undefined` and the tooltip showed "Weight NaN" and "weight ±NaN". A missing count now means 1. `tests/equipment.test.js` checks every wearable weighs a finite amount without a count.

## v0.334 — Every action has a picture, and the phone bar keeps clear of the ground below you

- **Action icons:** the 80 actions that showed letters on the action bar and the controller diamonds now have pictures: 46 hand-painted icons (Ludo, 23 credits, owner-approved; sources and ledger in `assets/art/ludo/actionicons/v1/`, built into `src/action-icons-art.js` by `tools/art-pipeline/build_actionicons.py`), the game's own item icons where the action is about an item (a lute for Musicianship, a lockpick for Lockpicking), and three reticles (hostile, friendly, anyone) with a small mark for the targeting actions. Mapping in `src/action-icons.js`. `docs/controls/ACTION_COVERAGE.md` now lists none lettered.
- **Phone bar:** on a phone held sideways with room (844×390 and wider) the bar folds to one row of six with the Last / Target / Self strip beside it and a **7–12** button; it now starts about 100 px below the player instead of just under their feet. Narrow phones keep two rows.
- **Pets window** first opens clear of the bar, shorter if needed; **Say** moves off a controller's left diamond on a phone.
- Tests: new `tests/keys-smoke/icons.py` (every catalogue action on the real bar, no lettered disc), `tests/keys-smoke/mobile.py` (folded bar, Pets window, Say). Emulated only; no real phone.

## v0.334 — Hair stays under robes and cloaks; a tabard looks like a tabard in the world

- Look (player-experience QA 2026-12-18): a character in a robe or a cloak keeps its own hair and hair colour in the world. The
  whole-outfit sheets are rendered bald, so a man in the default hairstyle went bald under them. `drawPlayer3D` now draws the
  player's own head piece over the outfit unless a helm covers it.
- Look: a tabard over plain clothes is drawn as the tabard outfit in the world, as its icon and the paper doll show (it drew the
  blacksmith's work apron).
- Test: `tests/equipment-smoke/look.py` (run by `tests/equipment-smoke/run.py`), both bodies, items put on from the backpack.

## v0.334 — Falls, hits, riding and polearm lunges are no longer cut off; Character window header fits on handhelds

- Art: Death, Hit, Ride, RideRun and Polearm sheets get their own frame box (`clips.<name>.box` = width, height, anchor x, anchor y in
  `tools/art-pipeline/configs/hero3d_v1.json`) and were re-rendered for every layer, both bodies, on the owner's PC (0 Ludo credits).
  The other clips keep the 128 px cell. `h3Box` in `src/game.js` draws them.
- UI: at Handheld size the Character window shows the name and title on two lines instead of cutting both off.
- Art: the shepherd's crook has its own hooked backpack icon and paper doll painting (it borrowed the spear and the quarterstaff).

## v0.334 — Winter snow no longer stalls walking outdoors

- Hearthwake switched itself on at 00:00 UTC on 18 December. Walking outdoors while it ran was very slow. The cause was the snow on the ground: each time the ground cache scrolled, it repainted the snow on every tile of the cached layer (about 2,000 clipped draws a scroll at 1080p) instead of only on the strips that had just come into view. The snow now follows the same rule as the ground tiles (`hwGround(…, hit)` from `gcPaint`), so it stays pixel-identical while walking (`tests/perf/fps-smoke.py` compares the result with a full redraw).
- Walking in Abeerdoom at 1080p, Chrome in the cloud (software canvas): the snow went from ~90 to ~20 extra image draws a frame. A frame that scrolls now costs about the same as with Winter snow off.
- Streets stay readable under the snow (player-experience QA UX-04). Roads, plazas and dirt paths are trodden lanes now: only scattered patches of snow lie on them, a few more along their edges, so the cobbles and paths show through. The lawn beside a lane is partly covered, so the edge follows the snow's own ragged rim instead of the tile diamonds, and a slow noise breaks up the drift bands round town. No snow lies inside a building's footprint or under the gazebo, bandstand or market awnings. The cover is worked out once per map (`hwCover` in `src/hearthwake.js`), so drawing costs the same. `tests/hearthwake-smoke` checks it on the ground layer's pixels at the West Bank.

## v0.326 — Ground banks: every 8 m square of land holds a shared store of ore, wood and fish
## v0.327 — 8x8 gain squares and the daily keen hour (owner, 2026-12-18)

- A skill over 10.0 gains at most 3 times in one 8 m square in 5 minutes (`SF.SK.MACRO`, `src/skills.js`); moving on (a sailing deck counts) teaches again. The player is told once. Weapon skills, Tactics, Parrying and the crafts are free; anyone the host cannot place (creatures, adventurers, townsfolk) is never held. Offline and online alike (server `SK.locate` in `server/src/world/world.ts`).
- The keen hour (`SF.SK.POWER`): each character's first hour of play every day triples the chance of a gain. Offline its clock is `localStorage` `shardfall.keenhour` beside the save (the save format is unchanged); online the server keeps it in memory per character and UTC day (`World.keenStep`), told with `combat { k: 'keen' }`.
- Tests: `tests/server/unit/gain-squares.test.ts`, `tests/world-smoke/gain_squares.py`. Design: `docs/design/GAIN_SQUARES.md`.

## v0.327 — Ground banks: every 8 m square of land holds a shared store of ore, wood and fish

Owner, 2026-12-18: macroing is allowed, as in the old game, and the land gets the old game's 8×8 resource banks (`docs/design/GROUND_BANKS.md`).

- Each 8 m square holds one shared bank of ore, one of wood and one of fish (`SF.BANK`, `SF.bankKey`, src/rules.js). Every rock face, tree or stretch of water in the square draws on it as well as on its own stock. A dry square says "The rock / trees around here are worked out for now" or "The fish have moved off from these waters for now", "try 8 or more paces off, or come back in about N min".
- Size, rolled when first worked: ore 2.5–4.25 × a face's stock (20–34 strokes on starter ground), wood 2.5–5.5 ×, fish 8–16 bites. The square comes back full on one timer from its first take: ore 2–4 × the face's refill (4–8 min on starter ground), wood 2.5–4.5 ×, fish 10–20 min.
- Fishing has a limit for the first time. Survey tells how much the ground around a face or tree still holds; the hover note on a node says when its square is worked out.
- Online: the server keeps the banks (`Nodes.bank`, `refuseStart`, `resolve` in server/src/world/gather.ts) and saves the worked squares in the realm's `resources` row (an old row loads with every square full). Busy ground hastens a square's timer as it does a node's (`CROWD.bankHeadroom`, `bankMax`, `bankMinRefill` in regrowth.ts). Offline the banks are not saved (a reload finds every square full; the save format is unchanged).
- Measured: one spot at the densest King's Mine faces gives 492 yields in an hour instead of 1,198; a miner who walks to the next face is unchanged; 100 gatherers at the Quay, the King's Mine and the west woods all keep above half the lone rate (`tools/economy/gather_crowd.ts`, now with `--no-banks`).
- Tests: `tests/server/unit/ground-banks.test.ts`, `tests/world-smoke/ground_banks.py`. Wiki Gathering page updated.

## v0.328 — Controls stage 13: final QA of the whole controls line

- One integrated build of the controls overhaul (C1–C12, C14, plus #682 / #692 / #693); every suite the brief names passes, the audit's nine bugs are fixed offline and online (stand-in session), and the owner brief's acceptance matrix has a test for every row: `docs/qa/CONTROLS_FINAL_QA.md` (with the gaps and the hardware still untried).
- New `tests/keys-smoke/integration.py` (in `run.py`): checks across stages (no clashing default keys, every catalogue action online leaves the character to the server, pets through Quick Bind / controller / profiles, walking with the new windows open).
- Wiki Controls page: the twelve-slot action bar, gear by the exact item, the phone bar and target strip, windows that move.
- Action bar art: Bandage other and Bandage yourself show the bandage, and catalogue actions with an item picture (crafting, Smelt ore) show it instead of letters (the controller diamonds already did). 78 actions still show letters until art is approved.

## v0.328 — Controls stage 12: mobile and touch

- **Phones and tablets:** the action bar becomes two rows of six 44 px slots between the Say button and the Attack cluster (between the diamonds when a controller is used), below the player frame and inside the safe areas. A small **Last / Target / Self** strip sits above it. Computers are unchanged.
- **Touch assignment:** long press a slot for the picker; drag slots with a finger to swap or clear (never fires, locked bar refuses); long press a spell, skill, item or pet command anywhere for **Add to bar** (twelve big slots, shortcut only). Quick Bind on touch picks by tap and says plainly that a key needs a keyboard or controller.
- The Controls search stays above the on-screen keyboard; the log no longer runs under a controller's diamonds.
- Docs `docs/controls/MOBILE.md` (emulated only; no real phone tested; a 568 px phone gets 38 px slots). Test `tests/keys-smoke/mobile.py` (in `run.py`). Code `src/touchui.js`, `src/actionbar.js`.

## v0.328 — Controls stage 11: saveable control profiles (TXT, JSON, clipboard)

- **Profiles:** Options > Controls > **Profiles**, or the **Profile:** tab above the action bar. Save your whole setup under a name (PvP Mage, Blacksmith, Steam Deck…): every key, the twelve bar slots and the bar's size and place, the controller's 3 sets × 28 positions, dead zones and trigger point, running and stick settings, and interface choices (left-handed touch, names, windows, UI size). Load, Save, Rename, Duplicate, Delete (asks first). Changes made while a profile is in play are saved to it automatically (can be turned off). Profiles are kept in this browser and shared by every character on the device; nothing is stored on the server.
- **Export and import:** a readable TXT ("Action = Key" list with the data at the end), JSON, or Copy as text; import from a file or pasted text. A preview shows changed keys, conflicts, bar slots, missing spells and equipment to link again before anything changes; choose Replace or Merge and which parts. Bad, foreign, newer or oversized files change nothing and say why; every entry is checked. Exports never hold passwords, ids, items or targets; equipment travels as "Iron sword" and links back only to the one item that fits (or stays empty for you to drag in).
- **Restore previous setup** undoes the last load, import or reset; **Restore defaults** puts back the game's controls (the bar's slots stay). Online an imported bar goes through the normal hotbar sync, so the server checks it as before.
- Docs `docs/controls/PROFILES.md`, examples `docs/controls/examples/`; wiki Controls page updated. Test `tests/keys-smoke/profiles.py` (run by `tests/keys-smoke/run.py`): browser offline plus a simulated online session; no real server, second device or hardware.

## v0.328 — Controls stage 14: the Pets window, with Guard and Stop orders

- **Pets window** (Shift+P, the Pets button under the minimap while you have pets, or the game menu): every pet with health, loyalty and its order; All Kill / Guard / Follow / Stay / Stop for all pets, the same per pet, and Release (press twice). Moves by its title bar and keeps its place; Escape or B closes it.
- **New orders, offline and online:** Guard (follow you and fight whoever attacks you, then keep guarding) and Stop (peace: drop the target and stand passive). The meaning is shared by game and server (`shared/petorders.js`); every order keeps the control roll. Online the page sends `pet { op: 'guard' | 'halt' }` and the server decides.
- **Bindable:** `act:pet_attack`, `act:pet_guard`, `act:pet_follow`, `act:pet_stay`, `act:pet_stop`, `act:pet_dismiss` and `ui:pets` on keys, the action bar, Quick Bind (hover a window button) and controller positions. Docs: `docs/controls/PETS_WINDOW.md`. Tests: `python3 tests/keys-smoke/petwin.py Shardfall_v0.321.html`, `tests/server/unit/pet-orders.test.ts`.

## v0.328 — Walking and talking with windows open (player-experience QA 2026-12-18)

From the player-experience QA report (docs/qa/2026-12-18-player-experience.md, UX-05, UX-06, UX-10), checked with real keys and
mouse in the browser offline and against a real local server with two online clients.
- **Opening a window no longer stops you.** Pressing B (backpack), L, K or any other window key while walking with the keys, the
  right mouse button or the stick stopped the character dead, offline and online (`openPanel` let go of every held input). Windows
  are not modal: you keep walking. A text field, chat, the Controls panel's "choose a key", leaving the tab and the full-screen map
  still stop you.
- **Enter talks with windows open.** Enter opened overhead speech only with no window open at all. Now it opens with the backpack,
  Character or other ordinary windows open, as long as the keyboard is on the world or a window's frame; a focused button or link
  in a window still takes its Enter, and a field never opens chat. The first Escape ends typing, the next closes the top window.
- **Online, Enter could never open chat on a computer.** The online key filter held Enter back, so desktop players had no way to
  talk (phones have the Say button). Fixed: two clients on a local server hear each other.
- **A held harmful spell no longer hits you by mistake.** With Arcane Arrow (or any "living target" spell) held, a click at your own
  feet, or a double-click on a body lying there, loosed it into yourself. Only "living target or self" spells (Lesser Mend and
  the like) take a tap at your feet as you now, offline and online; a harmful one stays held and says it needs a living target.
  `tests/magery-smoke/targeting.js` covers both.
- **Two keys together walk straight along the street.** W+D, W+A, S+A and S+D walked the 45° screen diagonal, a third of a step
  sideways for every step forward, so a player walking at a doorway caught the jamb and slid along the wall (seen at the West Bank
  in Abeerdoom). They now follow the tile grid, as in the classic client (W+D straight north). One key alone is unchanged.
  `tests/keys-smoke/grid.py` covers the eight directions and walking through the West Bank door.
- **On a Steam Deck the backpack no longer covers the hotbar.** With the new window layout and the hotbar together, the backpack
  opened over slots 6 to 12 at 1280x800. On screens at least 600 px tall a window now opens above the hotbar it would cover, as it
  already did for the online bar. Checked in `tests/keys-smoke/windows.py`.
- **No walking blind behind the world map.** Keys and the stick moved the character behind the full-screen map. Now the character
  stands while the map is open (the online world goes on); a key still held when the map closes walks again.
- Test: `tests/keys-smoke/windows.py` (run by `tests/keys-smoke/run.py`): real key and mouse events over http, an online stand-in
  session for the key filter. Screens of the online check: `/mnt/project-files/px-audit/online/` (project files).

## v0.328 — Controls stage 10: controller layers (two diamonds, LT / RT / LT + RT, 84 positions)

- **Two action diamonds** at the bottom corners while you play with a controller: the D-pad on the left, Y / B / A / X on the right in their places on the pad. Hold **LT**, **RT** or both and the diamonds change. A set holds 28 positions (D-pad alone, then 8 each on LT, RT and LT + RT); three sets (Combat, Healing and support, Crafting and utility) make 84, all changeable. The face buttons without a trigger are Target current, Cancel, Interact and Last target, also changeable.
- **Fixed helpers:** RB / LB tap next hostile / friend, RB with the D-pad or the right stick picks hostiles (the right stick by direction), LB with the D-pad party, pets and friends, LB + RB with the D-pad left / right changes the set and with the other buttons opens backpack, character, skills, spellbook, journal or the speech line. L3 runs, R3 sets your last target. The right stick aims a thrown flask or a ground spell (A places it).
- **Clean input:** the pad is read whole before anything runs; triggers have a press point and a lower release point (hysteresis); a trigger alone never acts; LT + RT in either order; a press acts once and never again on a layer change or release; an empty layered position never falls back to the plain button; one pad at a time (Steam Input's virtual pad never doubles a press); a pad plugged in, a focus loss or a sleep ignores buttons still held.
- **Controller Quick Bind:** highlight an action in the spellbook, skills, backpack, paper doll or Actions list, press **X**, then hold the triggers and press the position. A taken position asks Replace (A) or Cancel (B). Equipment binds the exact item. Keyboard Quick Bind now binds equipment too (paper doll and wearable backpack items).
- **Options > Controls > Controller layout:** every position of the three sets, a list of every action (or a link to a desktop bar slot), set names, trigger press point, Undo, resets, diamonds on / off, and **Legacy** (the old layout) for anyone who wants it. Kept on this device (`shardfall.pad.v1`).
- The precast indicator shows the pad's buttons for Current / Last / Self while you use the pad. Legacy L3 opens the speech line directly.
- Docs `docs/controls/GAMEPAD.md`; wiki Controls page updated. Test `tests/gamepad-smoke/layers.py` (fake gamepad: all 84 positions, triggers, chords, disconnects, precast, binding, simulated online), run by `tests/gamepad-smoke/run.py`. No real controller or Steam Deck was used.

## v0.328 — Controls stage 7: switch weapons and gear by the exact item

- **Gear on the action bar.** Drag a weapon, shield or any wearable piece from the backpack or the paper doll onto a slot of the bottom action bar (or pick it under "Equipment" in the slot picker). The slot is a shortcut to *that very item* (`{ k: 'eq', id, ref }` in `P.hotbar`; `src/equipslots.js`): its key equips it. Nothing moves when the shortcut is made.
- **Keys bound straight to an item.** Options > Controls > Equipment lists every piece you own by itself (identical ones are numbered); a key given there (`eq:<item>`) equips that item wherever it sits on the bar, so changing a slot never moves it.
- **Never another item.** Two longswords of different metal, quality, wear, venom or maker are two shortcuts. When the bound piece is broken, in the bank, on your remains, sold, traded or lost, the slot stays, is greyed and says why; a press does nothing and never picks another of the same kind. Taken back from your body it works again.
- One press is one equip through the game's own path: two-handed weapons and shields displace each other as before (you are told), Strength, ghosts and swing timers follow the existing rules. Online the page only sends the ordinary item equip for that item's server id; the server checks it is yours. Already in hand: nothing happens.
- The slot shows a brass corner mark while the piece is equipped, its durability and "envenomed" in the tooltip.
- Food shortcuts never eat a stack you know is tainted (tasted with Taste Identification); an untasted coating stays hidden as before.
- Online the server keeps gear slots with the hotbar (`hotbar { slots }` accepts `{ k: 'eq', id, ref }`, ref an item id; `World.setHotbar` keeps it for wearable items only and never acts on it). Saved games keep their shortcuts (the uid is already in the save); no save format change.
- Tests: `tests/keys-smoke/equipslots.py` (browser offline + a stand-in online session), protocol and `setHotbar` cases in `tests/server/unit/use-b.test.ts`.

## v0.328 — Controls stages 8 and 9: classic targeting and precasting with Last Target

Stages C8 and C9 of the controls overhaul (plan: `docs/design/CONTROLS_PROGRAMME.md`; code: `src/targeting.js`, after
`src/keys.js`). Stacked on stage 1.

- Targeting commands, every one bindable (Options > Key bindings, "Targeting"): next / previous / nearest hostile, next / previous
  friendly, next creature, party member or companion, pet, Target Current (T), Last Target (G), Target Self (Shift+G), Set Last
  Target, Last Hostile, Last Friendly, Previous Selection, Attack Last Hostile, Cancel Target (one step at a time), Clear Selection.
  Q is Next hostile (the old Next target; your own key for it is kept), Shift+Q previous hostile. A key you already gave to
  something else keeps it: the new defaults only take free keys.
- Separate state: the selection, the previous selection, the armed swing target, the last target, the last hostile and the last
  friendly one. Only an accepted deliberate act on someone else (a spell released at them, an attack armed, a bandage begun, a skill
  cursor answered) or Set Last Target changes the history; cycling, hovering, clicks and anything done to yourself never do.
- Cycling only selects: it never attacks, releases a spell or changes the last target. An armed swing keeps its own target while
  the selection moves (offline it used to follow the selection; online the selection snapped back to the swing target).
- Hostile lists hold wild creatures and greys, reds and enemy guilds or banner sides online; never an innocent stranger, a
  Greenhand, someone's pet, the hidden or the invisible. Order is nearest first and stays put during a quick run of presses.
- Precast: hold a spell, select B, press G and it goes to A (your last target); T sends it to B; Shift+G puts a helpful spell on you
  and never a harmful one. A last target that is gone, replaced under its old id, hidden, dead, out of range or out of sight gets a
  reason and the spell stays held: no fallback to the selection, yourself or the nearest one. Harmful spells on an innocent ask
  twice (offline too now when released this way); Greenhands are never harmed. Ground, field, chest and rune spells keep their own
  tap. The ~30 s hold, preparation, mana, reagents, recovery and swing timers are unchanged; the keys never start a cast.
- A dashed ring marks your last target; a small panel above the hotbar shows the held spell, its time left, the selection, the last
  target and the keys.
- Test: `tests/keys-smoke/targeting.py` (run by `tests/keys-smoke/run.py`): the brief's mage-PvP scenario offline (the game's own
  release path) and online (stand-in session: commands captured, no server).

## v0.328 — Controls stage 1: every key, button and slot goes through one input resolver

First stage of the controls, targeting, action bar and gamepad overhaul (plan and tracker: `docs/design/CONTROLS_PROGRAMME.md`;
audit: `docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md`).

- One resolver for every gameplay key (`src/keys.js` `inputResolve`, `inputRun`): a key, a controller button and a hotbar slot run
  the same action through one adapter, offline or online. Online the adapter only sends the server's own commands.
- Online, custom spell and skill keys, F (bandage yourself) and Q (next target) did nothing: the online key filter swallowed every
  key it did not know. They now work, and keys the server does not run yet say so.
- Holding W and Up and letting go of one no longer stops the walk; Shift pressed or let go mid-walk cannot leave a direction stuck;
  a hidden tab stops walking.
- A held key runs its action once (the offline hotbar ran on every key repeat).
- Shift, Ctrl and Alt combinations are real bindings (Shift+G and G are different keys; Ctrl+Alt+M works). Shift with a key that
  has no Shift binding runs the plain key, so running never blocks the hotbar. Keys the browser keeps (Ctrl+W, F5 ...) are refused.
- The hotbar has 12 positions everywhere (four pages of three on the round bar for now). Online the page kept only 9 of the
  server's 12 and the next sync cut the rest.
- A key bound to a spell stays with that spell; a key can also be bound to a hotbar position (`slot:1` .. `slot:12`).
- The controller runs actions directly instead of sending pretend key presses (B and L3 still send Escape and Enter for the window
  layers and the speech line).
- Online Bandage other no longer picks the nearest stranger: select the player first.
- Test: `tests/keys-smoke/input.py` (run by `tests/keys-smoke/run.py`); its online checks use a stand-in session (commands captured,
  no server).
## v0.328 — Controls stages 2 and 3: rebind walking and running, and the Controls panel

Stages C2 and C3 of the controls overhaul (`docs/design/CONTROLS_PROGRAMME.md`, details `docs/controls/KEYBOARD_BINDINGS.md`).

- Options > Controls (was Key bindings): every action has a first and a second key; Shift / Ctrl / Alt combinations, number pad,
  F keys, arrows, Home / End / Page Up / Page Down / Insert and the middle and side mouse buttons can be bound.
- Walking is rebindable (W A S D and the arrows are only the defaults, each direction has two keys and always keeps one). The run key
  is rebindable too (any plain key, or Shift / Ctrl / Alt alone) and can be hold or toggle (the Sprint button's rule and stamina).
  Speed, collision, reconciliation and stamina are unchanged. Online, rebound walking and run keys pass the key filter.
- A key someone else holds asks Replace or Cancel (a held repeat never confirms, no silent overwrite). Search by action or by key,
  category chips, reset a category or everything.
- Gamepad: left-stick dead zone and right-stick (menu) threshold sliders (Controls > Gamepad).
- Never stuck: blur, hidden tab, chat, choosing a key, a changed binding, a controller unplugged and a right mouse button released
  outside the window all stop walking.
- Test: `tests/keys-smoke/controls.py` (run by `tests/keys-smoke/run.py`): browser, real key events; the online checks use a
  stand-in session. Not run: real controller, phone, server.

## v0.328 — Controls stage C6: every action can be bound and put on the bar

Stage C6 of the controls overhaul (`docs/design/CONTROLS_PROGRAMME.md`).

- `src/actions-catalog.js` lists every active thing a character can do (175 actions): the six core actions, 17 targeting commands, 11 windows, 36 skill
  abilities, 64 spells, Cancel spell, 23 potions and foods, Blacksmithy, Tailoring, Carpentry, Bowcraft, Tinkering, Alchemy and
  Cooking at their stations, Smelt, Mine, Chop wood, Fish, Forage, and the pet commands (follow, stay, attack, release, open a
  pack animal's pack). Each has an id, a category, an icon from the game's own art where there is one, a description, what it
  targets and why it cannot be used right now. Passive skills (weapon skills, Tactics, Parrying, Resisting Spells) stay passive.
- New actions run through what the buttons and Interact already do: a crafting key opens that skill's recipes at the station
  beside you (or says which station and tool it needs), a gathering key works the nearest rock, tree, water or plant of that kind,
  a potion key uses one. Online they only send the server's own commands or open a window; Cartography, Inscription and
  Poisoning from the hotbar now work online (they said "not available online yet").
- With the bottom bar (C5): its slots name the new entries and its picker offers every catalogue action, targeting commands too.
- Coverage matrix: `docs/controls/ACTION_COVERAGE.md`, generated from the page by `tools/controls/action_coverage.py`.
- Test: `tests/keys-smoke/catalog.py` (run by `tests/keys-smoke/run.py`): blacksmith, tamer and mage probes offline and in the
  stand-in online session.

## v0.328 — Every window moves: paper dolls (several at once), the game menu, the GM window

- You can open other people's paper dolls side by side, up to four at once. The oldest closes to make room for a fifth. A new one opens down and left of the last one, so none hides another. Each window moves by its title bar and opens again where you left it. Escape closes the newest one first.
- The game menu card and the Game Master window now move by their title bars too. The backpack, spellbook, skills, journal, vendors and the Character window already did.
- Every moved place is kept under Options > Interface "Remember window places", and Reset layout puts everything back.
- Pointing at what someone wears names it. Hover over a weapon or a piece of armour on any painted paper doll, yours in the Character window or anyone else's, to see its tooltip. A click or tap pins it. The gear icons under someone else's doll show it too, and they take keyboard and controller focus.
- There is one shared helper for this, `winFree` in `src/ui-shell.js`.
- Window layout on small screens (QA UX-07/08/09). A fresh Character window, backpack or journal now goes where it covers least: never the player, the minimap, the action buttons or another open window, and as little as possible of the status frame, event log and controls hint (`winSlot` in `src/ui-shell.js`; the first place is chosen once per opening). At 1280 × 800 the Character window sits right of the player and the log and hint stay readable. On a landscape phone or the Handheld size the doll and backpack sit side by side (the backpack narrowed to the room before the action buttons) so dragging between them still works; with no room at all the two gear windows take turns. Places you moved or saved still win and are clamped on screen.
- The Character window's name and title wrap instead of ending in "…", and the weapon caption under Damage wraps.
- Test: `tests/layout-smoke/run.py` (real C, B, L presses and a drag at 1920 × 1080, 1440 × 900, 1280 × 800, Handheld 1.3 and 844 × 390: no overlaps, close buttons on screen, no ellipsis, off-screen saved place clamped).
- Test: `tests/paperdoll-smoke/run.py` opens three paper dolls, drags one, closes them with Escape, and drags and resets the menu.
## v0.322 — Running costs little, every paper doll is the world figure, a bigger minimap that names shops, painted shop signs in every town, the drawbridge has real chains

- Running: 0.4 stamina a second (was 5), the same rule offline and online (`SF.SPRINT_DRAIN`, shared/movement.js). A full bar now runs about 330 m for a 25-Dex swordsman (was 26 m) and 130 m for a 10-Dex mage (was 10 m). Weight is the limit: a Burdened pack costs 4× (was 1.5×), Overloaded still can't run (`EQ.ENCUMBRANCE`).
- Every person's paper doll is their world figure, from one source (`n3Figure` in src/npc3d.js): the world now draws townsfolk, guards and adventurers through the player's own per-piece renderer (`drawFigure3D`), and the doll (`pdCharOf`, `pdDyes`) reads the same look, equipment and cloth dyes, so they can't drift apart. Audit of 500 people near the start (`__PD.match`): 471 differed before (shirt colour 317, sleeves 263, legs 164, trousers colour 135, weapon 15), 0 now; paperdoll-smoke checks it for 400 people. Robes and cloaks have no painting on the doll yet: it shows them as clothes of the same colour. Finished figure frames are cached per clip, so a crowd draws faster than before (0.05 ms per person, was 0.24).
- The painted doll takes trouser and shirt dyes from the world figure (`ccTrousMask`, exact hex), and pale skin no longer burns white.
- Arms trainers (Sergeant-at-arms Roderic Hale and every `trainer`) wear the mercenary kit from docs/art/NPC_LOOK_ASSIGNMENTS.md §15: mail tunic and leggings, ringmail sleeves, open helm, sash. The world figure (chain sheet + helm) and the painted doll now both show mail; before, the doll showed armour and the world a brown leather figure that read as a villager.
- Minimap on a computer: 190 px across (was 64), drawn at 2× so it stays sharp; badges a quarter bigger; hovering a badge names it (Bank, Smith, Alchemist, a dungeon…; `shopMiniAt`). Phones keep 64 px and tap opens the world map as before.
- Shop signs: a painted hanging sign per shop kind (24 Ludo paintings, 13 credits, `assets/art/ludo/shopsigns/v1/ledger.tsv`), the same in every town, on an iron bracket beside the door of all 86 shops (Quay, Vespar, Brackenwold and Moonglen had none). Twice the old board's size. Pointing at one with the mouse or tapping it names the shop. `genShopSigns` (src/shopicons.js), art `src/shopsign-art.js` from `tools/art-pipeline/build_shopsigns.py`; the old Mynoc and Abeerdoom boards are replaced. Test: `tests/world-smoke/shopsigns.py`.
- Abeerdoom drawbridge: the two lifting chains are drawn as forged links (eye bolt on the deck, hole in the gatehouse wall) instead of two thin lines (`abChain`).
## v0.323 — Online: poison on food is learned by tasting, not from the item list

- The server no longer tells a player that a piece of food is poisoned until they have tasted it (Taste Identification) or are the one who coated it. Before, the coating came to the holder with the item, so a modified page could see it. Applies to the backpack, bank, remains and chests, house storage, pet packs, vendors' stalls, a trade window, snooping and the welcome (`server/src/world/items.ts` `shownProps` / `shownItem`; the saved record is unchanged).
- Coating food records who did it (`coatBy`, never sent to anyone) and a freshly coated piece forgets an earlier taste. A successful taste online now updates the page's copy at once.
- Offline play is unchanged. Test: `tests/server/unit/food-poison-hidden.test.ts`.

## v0.323 — Navigation figures in /api/metrics and the soak report (AI audit)

- `/api/metrics` `nav` now also reports, summed over the realms, the route plans, plans that found no way and stalled windows of creatures (walks home, pets, trips; and how many were put back home unseen), guards (pursuits and posts) and the walk-round walkers (escorts, Hale, adventurers, with the nodes their budget spent), beside the townsfolk's queue figures.
- The soak runner keeps `nav` in every sample of its report and logs a `nav:` line per sample, so a staging run shows the navigation figures. world.ts `nav` gauge; tests/server/load/soak.ts; check in `tests/server/unit/ai-nav-walkround.test.ts`.
## v0.324 — Online: Mynoc's keepers keep their own routines at their posts (MP-04-02h)

Brega, the veteran and the fiddler now do online what they do offline, without ever leaving their counters (`docs/server/TOWNSFOLK.md` "The keepers' routines").

- Brega the forgemistress works her round in the forge hours while anyone watches: the hearth, the anvil (the hammer rings) and back. When someone steps up to her counter she stops and serves where she stands.
- Veteran Gorm Ashby swings with the recruits in the drill hours and calls "Guard up!" or "Again!" to anyone within earshot.
- Lark the fiddler rehearses in the afternoon and plays his sets at night: a tune when the town sits about for the evening, "…to an empty hall" when nobody does.
- Like an old-school vendor, every keeper's counter stays open all day online: they never walk off for a meal or to bed.
- `tools/export-world.py` now writes the keepers' routines into `server/data/townsfolk.json` (`keepers`); the fiddler's lines moved into the game's `LIFE_LINES` so the server says the same ones.

## v0.324 — Sign in with Discord, and a realm that is online only

Owner, 2026-12-16: easy sign-up, and no single-player once the public realm is up (`docs/STANDING_DECISIONS.md`).

- **Discord sign-in** beside Google (and Apple): `OAUTH_DISCORD_ENABLED` plus the Discord provider in Supabase Auth; the button shows only when both are on. Linking, unlinking and re-authentication work as for Google. Setup in `docs/server/DEPLOYMENT.md` §2b.
- **Online only**: a realm with `ONLINE_ONLY=true` serves the page with `Server-Timing: sf-online-only` (and says so in `/api/config`), and the title then offers Play Online only (no offline game, no offline note). Production sets it in `fly.production.toml`, so it starts with the public launch; the public test realm sets it too (`fly.staging.toml`, owner 2027-01-01); GitHub Pages, file:// and local runs keep both modes. Test `tests/server/unit/online-only.test.ts`.
## v0.325 — Furniture shows its wood: natural timber shades and grain

- **Real wood shades.** The seven woods are honey, golden oak, pale ash, orange yew, walnut, mahogany and pale birch, with a painted grain that reads at game size (six Ludo textures, 3 credits, plus the existing oak).
- **Wood art.** Chairs, tables, beds, chests and the other plain wooden pieces are drawn in the wood they are made of. Where the town painting is richer (the park bench, the high-backed seat, stalls, bookcases, racks and so on) the painting stays. Backpack icons are unchanged.

## v0.326 — Anticheat: the server closes four gaps and flags bots; optional "I am human" check at sign-in

Report: `docs/security/ANTICHEAT_2026-12-18.md`. Installed anticheat does not exist for browsers or phones; the server is the
anticheat, the same on every device.

- Per-address limits count an IPv6 address by its /64 (a phone or home line owns a whole /64), one helper `server/src/ops/addr.ts`
  for the API rate limits, the WebSocket per-address cap and the address hashes (PL-05 O-04).
- `resync` is paced: one per 2 s a connection, the ones in between answered once at the end of the gap (`RESYNC_GAP_MS`, O-05).
- Online, a ghost's speech reaches the living as moans, as offline; ghosts and Spirit Speak hear the words (`GHOST_MOANS`, O-07).
- Two new suspicious-activity flags for moderators, never automatic: `machine_cadence` (commands at machine-exact intervals) and
  `marathon` (an account active 18 of 24 hours). Migration `20261218150000_suspicion_bot_signals.sql`. Load-test verdicts set them
  aside (bots are scripts by design).
- Optional Cloudflare Turnstile on email sign-up, sign-in and reset (`server/src/auth/captcha.ts`, `TURNSTILE_SITE_KEY` +
  `TURNSTILE_SECRET_KEY`, `docs/server/DEPLOYMENT.md` §3b). Off without the keys: nothing changes for players until the owner sets them.

## v0.321 — Camp trips and adventurers walk round fences (AI audit stage 6)

- Online, a camp trip's leader walking a leg in sight now goes round a fence (the pets' walk, `followTo`, from the walks-home search budget, not raised) instead of sliding along it until the leg's 90 s run out; a packmate fallen more than 5 m behind its leader finds its way the same way, and on a trip the others keep up with their walking leader. An adventurer walking in sight goes round what is in its way (walkround.ts, the realm's small walk-round budget) instead of sliding until it gives its target up. Out of sight both still hop as before.
- Mynoc cemetery fence: a trip leg across it was stuck 3.8 m off for the whole leg (then skipped); now walked round by the gate in 21 s. An adventurer: stuck 3.95 m off for 40 s; now there in 13 s. No jumps.
- creatures.ts `tripStep`, `idle` (followers), `followTo`; adventurers.ts `straight`; world.ts adventurers' host `round`. Tests: `tests/server/unit/ai-nav-trips.test.ts`; `adventurer-outlaws.test.ts` keeps the two characters beside Vesk while he hunts (he now roams off across his ground).

## v0.320 — Creatures killed mid-tick no longer linger on the map (server slowdown after hours)

- Server: a creature killed by another creature during the creatures' step (a bite, a camp fight) was still stepped later in that
  tick and put back on the world grid, where it stayed for good: an undead body that was stepped, pushed apart and shown to everyone
  near every tick. Dozens piled up over hours; the creatures' step cost doubled in an accelerated 4 h run, the likely cause of the
  24 h staging soak's slowdown from 4.5 h. Fixed in `Population.step` (`server/src/world/creatures.ts`), test
  `tests/server/unit/creature-dead-grid.test.ts`.
- Soak reports: every sample now carries each system's ms a tick and its worst call of the last minute or two
  (`recentMaxMs`), and the size of everything the world holds (`GET /api/metrics` `world`, incl. `gridDead*`, which must stay 0);
  the soak log prints the top ones each sample.

## v0.319 — Pets, escorted travellers and Hale walk round fences instead of jumping (AI audit stage 5)

- Online, a pet or summon following its owner (or sent at a creature) that is held by a fence now walks round it: judged by ground gained over 1 s (along its path once it has one), with a tile route from the walks-home search budget (sliced, not raised). The Mynoc cemetery case: before, it stayed pressed 3.95 m from its owner until they were 24 m off; now it is beside them in about 13 s. The 24 m catch-up (stairs, a recall) is unchanged.
- An escorted traveller wedged for 2 s is no longer set down on its character's trail (a 3.9 m jump through the fence): it walks round to them and takes up the trail again. Hale, Tobin's guard, wedged off his place is no longer set down on the road: he walks round; from more than 12 m away he is set down only where nobody sees him, else he runs up.
- `server/src/world/walkround.ts` (new: `roundStep`, `ROUND` budget 300 nodes / 0.25 ms a tick per realm, these walkers never searched before), `followTo` and `FOLLOW` in creatures.ts, escort.ts `round`, merchant.ts `escort`, world.ts `roundOf` / `folkRoute`. Tests: `tests/server/unit/ai-nav-pets.test.ts`, `tests/server/unit/ai-nav-walkround.test.ts`.

## v0.319 — Creatures find their way home round fences, and a bind no longer moves their home (AI audit stage 1)

- Online, a creature walking home after a chase (or back to its trip) is judged by ground gained toward home every 1.5 s, not by one step's movement. A window with no ground gained routes it round on a short tile path (the chase's search and box, legs of at most 50 m), searched in slices over as many ticks as it needs from a small budget of its own (600 nodes and 0.5 ms a tick for the realm, two new searches a tick), so a walk home never costs a tick spike on ground no search has crossed yet, planned again when it still gains nothing. Its home never moves because it is stuck (the old rule wrote its home where it stood after 4 s without moving), and after 8 windows without ground and out of everyone's sight it is put back home, as offline (game.js `retStuck`). Audit AI-01: the Mynoc cemetery skeleton that chased over the fence stalled 3.9 m from home for 80 s; it is now home by the gate in about 14 s.
- A creature held where it stands (Paralyzing Bind, a Paralyzing Blow, a tamer's hold) is not stuck: the window waits while it is held and it walks home once it can move. Audit AI-02: a bound hound had its home rewritten 5 s into the bind; its home now stays put through repeated binds.
- `RETURN`, `returnTo`, `immobile` and stats `retPlans`, `retNoPath`, `retStalls`, `stuckHomes` in server/src/world/creatures.ts. Tests: `tests/server/unit/ai-nav-creatures.test.ts` (fence return, repeated bind, open ground costs no search); the audit's probes `tests/qa/2026-12-17-ai-creatures.test.ts` and `-ai-bind.test.ts` (PR #646) pass.

## v0.318 — A Veil refused on a standard bearer stays held; Greenhands don't help outlaws' pets (gameplay audit III)

- Veil of Invisibility aimed at a standard bearer (another one, or yourself while carrying) is now refused before the spell is spent: it stays held, the hands do not start to recover and no "released" is sent, so the same Veil goes to a valid target next. Before, the refusal came after the spell had been let go, so the Veil, its reagents and mana were lost and the page dropped its held spell. Book, scroll and a worn veil charm's charge alike; the bearer still can never be hidden.
- `server/src/world/world.ts` (`release`: the bearer check moved into the preflight with the other target checks). Tests: `tests/server/unit/veil.test.ts` (new case: book, scroll, self, worn charm, out of range), and the audit's probes `tests/qa/2026-12-17-audit3-magic.test.ts` / `-pets.test.ts` (report `docs/qa/2026-12-17-gameplay-audit-iii.md`).
- Owner, 2026-12-17: a Greenhand cannot help a criminal's or murderer's pet either. Heal, cure, boon, ward, Night Sight and veil at such a pet are refused with the revoke prompt and stay held, and Circle of Cure / Circle of Protection pass over those pets (`World.ghAidPet`). Test: `tests/server/unit/pvp-rules-pl05.test.ts`. Wiki Greenhand page and `docs/STANDING_DECISIONS.md` updated.

## v0.319 — Town guards go round fences and stalls to reach a criminal, and walk back to their posts (AI audit stage 2)

- Online, a guard after a grey, a red or a creature walks straight while that gains ground; a second gaining less than 0.3 m routes him on a tile path (the townsfolk's ground, the game's own search, at most 4,000 tiles), kept inside his town's jurisdiction plus the 12 m he may follow past it and over what stands there now (a house is never walked through). He opens an ordinary shut door in his way and closes it behind him, as on his rounds; the path is planned again when his foe has moved 2 m (once a second at most), and he goes straight again once the line is clear and in sight. He still strikes only what he sees, within his glaive's reach. His searches run in slices from a small budget of the realm's (500 nodes and 0.4 ms a tick, two new searches a tick at most, 4,000 nodes each), so a route over ground nobody has crossed yet takes a few ticks rather than one long one. The same walk takes him back to his post, and an Abeerdoom shift guard back to his round after a fight. He is put at his post only where nobody can see him or the post, as before. Audit AI-03: the Mynoc warden that slid against a fence 7.5 m from a criminal for 60 s now reaches and strikes him.
- `GNAV`, `navTo`, `plan`, `freeLine` and stats `routes`, `noRoute`, `deferred`, `stalls` in server/src/world/watch.ts; the host's `route` in server/src/world/world.ts (`guardRoute`). Tests: `tests/server/unit/ai-nav-guards.test.ts` (fence pursuit, back to the post walking in sight, an innocent left alone, bounded budget); the shift suites (`watch-shifts.test.ts`) pass with the fight-to-round walk routed; the audit's probe `tests/qa/2026-12-17-ai-guard.test.ts` (PR #646) passes once its reach check allows the glaive's reach (the guard swings at 2.2 m, the probe asked for 2 m).

## v0.319 — Townsfolk no longer stand for 40 s waiting for a path when the hour changes (AI audit stage 3)

- Online, townsfolk who set out at once (a schedule change seen by many players) now share the tick's search budget fairly, on the same budget as before (1,500 nodes or 1.5 ms a tick; not raised). Every walker waiting on a path joins the realm's queue; each tick 80 % of the budget goes round the queue from where the last tick stopped (the budget over the number waiting, 12 to 64 nodes each, and at least a sixteenth of the queue every tick, so everyone is served within 0.8 s), and the rest goes to the shortest walk waiting, so most walkers, whose trips are short, set out at once. Before, the first walker in the list took the whole budget and later ones got nothing. Audit AI-04 workload (200 observers, 78 scheduled townsfolk, six schedule changes, a fresh server): 58 walkers waited up to 41 to 50 s with no work at all; now no waiting walker goes more than 1.1 s without work (1.75 s at worst with four copies running on four cores), half set out within 0.4 s, and the longest wait for a found path is 22 s, on ground no search had crossed yet (the budget is time-bound there).
- The search is the game's A* node for node (the same nodes expanded and the same path, checked on 120 real routes) with its open list on typed arrays: 3 to 4 times the nodes from the same time once the ground is known (230 → 560 to 860 nodes per ms).
- A walker waiting for its path is counted apart from one walking (`nav` 'queued' / 'walking'; stats `pending` and `walking`); walkers setting out from the same tile to the same stop share one search; a search is cancelled when its walk is dropped (a new goal, a fright, a jump); a cached path that a walk stuck on is dropped from the cache before it is planned again. Telemetry: stats `pending`, `queueAgeMax`, `starveMax`, `starvePeak`, `waitP50/P95/P99/Max`, `nodesAvg`, `nodes`, `searchMs`, `fullTicks`, `timeTicks`, `cancelled`, `staleRoutes`, `stuckNow`, `shared`, and a `nav` section in `/api/metrics`.
- server/src/world/townsfolk.ts (`serve`, `give`, `telemetry`, `queueState`), server/src/world/gridsearch.ts, server/src/world/world.ts (`nav` gauge). Tests: `tests/server/unit/folk-queue.test.ts` (every waiting walker served within 2 s, waiting never counted as walking, the budget unchanged), `tests/server/unit/gridsearch.test.ts`; the audit's workload `tests/qa/2026-12-17-ai-town.test.ts` (PR #646) reports no search starvation.

## v0.316 — Cargo comes back out of pack animals and ships in parts (QA v0.311 P1)

- A pack horse, a pack mule and a ship's hold now offer Take (and Load / Stow) for part of a stack: a number field set to what fits, a button for that many and one for the whole stack, on phones too. A load that merged into one stack too heavy to lift at once (four batches of 60 bars on a horse, five of 45 in a sloop's hold) comes out in legal trips, also on saves made before this build, so the animal can be stabled and the ship dry-docked again. Online the amount goes to the server as `qty` (already supported there). Nonsense or stale amounts are refused with nothing moved.
- The hold counts weight in the backpack's unit (wt), not stones; the shipwright's deeds do too. On a landscape phone the helm bar is hidden while the hold is open (the hide rule lost to the bar's inline style before).
- `SF.fitQty` (src/rules.js), `partField` / `partQty` (src/game.js), src/packbeasts.js, src/ships.js, src/online.js. Tests: `tests/cargo-smoke/run.py` (desktop and 844×390 touch), `tests/server/unit/stables.test.ts` (an oversized merged pack unloaded by qty online).

## v0.316 — The architect checks what you can carry (QA v0.311 P2)

- Buying a house deed checks the backpack as it will be once the coins paid from it are gone, before anything is charged: 79,000 gold carried at STR 45 (197.5 of 197.5 wt) now buys a 30,000 cottage and leaves 122.75 wt, instead of "Too heavy to carry". A backpack too full for the deed is refused with nothing taken from the pack or the bank (offline it was charged).
- Selling a deed back still pays 70 %, but the coins the character cannot carry go straight into the bank instead of leaving them Immobile (the corner longhouse's 98,000 gold is 245 wt). Call taken for the owner; see `docs/design/HOUSING.md`.
- `server/src/world/economy.ts` (`buyDeed`, `sell`, `deedPayPack`), `src/housing-offline.js`. Tests: `tests/server/unit/deed-capacity.test.ts`, `tests/housing-smoke/deed-buyback.py`.

## v0.316 — Gameplay audit fixes: shops buy cheap goods by the lot, weight after paying, Greenhands leave outlaw parties

**GP-01, shops buy goods under a coin each by the lot.** The 2026-12-17 gameplay audit (PR #631, GP-01) found a recipe that made gold from shops alone: 2 cloth bought at 2 gold make 5 bandages, which a shop paid a whole coin each for (+141 gold over 200 crafts), though `src/pricing.js` promises no recipe makes gold that way. The cause was the one-coin floor for goods worth under a coin to make. Owner call ("Shops pay per lot"): such goods (bandages, cloth, lockpicks, nails) are now bought by the lot at `SF.LOT_RATE` a unit, the cap share of their GM input cost (bandage 0.565), the lot rounded down. A lot worth under a coin is not bought ("Merchants buy these by the lot, at least 2 at a time."). Everything else sells exactly as before, and player-to-player sales are untouched.

- Rules: `SF.LOT_RATE`, `SF.lotGold`, `SF.lotFor`, `SF.lotMin`, `SF.lotLine` in `src/pricing.js`. Online `server/src/world/economy.ts` `sell` (purse pays the lot it covers); offline `src/market.js` `mktSell` and the Sell tab (`src/game.js`: "N gp for M" and a Sell all button for these goods).
- Tests: `tests/server/unit/lot-pricing.test.ts` (the audit's 200-cycle loop now loses gold; every recipe in every town at that town's prices pays no more than its inputs; lot, short purse and ordinary goods). Tests and bots that sold one bandage now sell a lot: the unit/DB ledger and economy tests, the FP1 "A Fair Price" quest test and Abeerdoom smoke (buy 2, sell both), the load trader role.

Two more defects from the 2026-12-17 gameplay audit (PR #631), fixed on the server with regression tests. Nothing changes offline.

- **GP-02: a purchase is weighed after paying** (`server/src/world/economy.ts` `buy`). The server checked the new good against the pack before the coins left it, so a pack full of coins could not buy a light good it would carry after paying (a 0.05 kg scroll refused at 79 kg of gold, 78.94 kg after). It now pays first and checks the pack as it will be, as the game's own `ACT.buy` always did. A refusal puts the coins, the pack's order, the shelf and the purse back exactly. Tests: `tests/server/unit/buy-weight.test.ts`.
- **GP-03: a Greenhand leaves a party when another member turns grey or red** (`World.partyLaw`, `greenhandsToDrop` in `server/src/world/party.ts`). Before, a veteran who turned criminal inside a Greenhand's party stayed in it, party looting included. Now party looting between a Greenhand and a grey or red is refused at once, and within 2 s the Greenhand leaves the party, told why. The Greenhand standing is never revoked by this; veterans keep the party. Tests: `tests/server/unit/party-greenhand-law.test.ts` (a real attack turns the veteran grey; reds, two Greenhands, a party of two, a pending invitation, a party of veterans).

## v0.317 — Stealing weighs the real item (gameplay audit II, GA2-01)

Stealing judged a crafted piece by its plain iron or leather weight. A golden ringmail tunic (13 stones) could be stolen past the 10-stone limit, and a mithril plate chest (6.3 stones) was refused as "too heavy". Now the 10-stone limit, the difficulty and the weight in the snoop window all use the item's real weight (its material, a keg's potions), online and offline. Nothing else about stealing changes: it stays open to everyone.

- `SF.unitWt(item)` (`src/equipment.js`): the weight of one, from the item's own data. Used by `server/src/world/theft.ts` (`stealPick`, `packView`) and the offline game (`TASKS.steal`, snoop panel).
- Tests: `tests/server/unit/theft-material.test.ts` (every recipe output in every legal material, secondary and quality, 3,752 pieces; all wearable gear in every material and quality; the 10-stone boundary; stacks; kegs; the World path: snoop weight, a refusal changes nothing, a theft moves the piece once and is journaled once). 6 of its 9 tests fail on the old code. Offline: `tests/magery-smoke/theft.js`.

## v0.317 — Cheaper creature deaths in big fights (gameplay audit II, tick spikes)

The gameplay audit's 200-actor PvE run showed tick spikes when many creatures died in the same tick. Each death walked the whole realm's creatures (about 3,300) to clear the pack and trip leaders that pointed at it, and all 1,700 spawners to see whether it died in a town cemetery. Now only a creature that has ever led others is looked for, and the cemetery spawners are kept per species. Nothing players see changes.

- `server/src/world/creatures.ts`: `led` is set on a pack leader at birth, a trip's leader and a leader restored from a save; `remove` walks the population only for those. `server/src/world/world.ts`: `cemeterySpawners(realm, type)`.
- Measured (native runner, this container): 200 deaths in one tick on a full realm cost 0.053–0.070 ms each before, 0.023–0.029 ms after. In the audit's PvE campaign (200 warriors, 200 rats) the tick where all the rats die spent 32.6–34.8 ms in fights before (3 runs) and 19.8 ms or less after; that campaign's p99 tick went from 15.3–24.8 ms to 11.2–18.3 ms (6 runs each).
- Not changed: the campaigns' largest tick (40–60 ms at tick 20) is their own set-up, which empties the realm and lets every spawner refill in one pulse. On a live server that happens once, at start; the respawn at dusk (94 creatures) costs about 3 ms.
- Tests: `tests/server/unit/creature-death-refs.test.ts` (no living creature or trip points at a dead leader after a realm-wide massacre with trips under way, after a save restore, and a cemetery's dead still carry its loot).

## v0.317 — Murders stay reportable in busy realms (gameplay audit II, GA2-W1)

The online law kept only 96 fight records for the whole realm, a limit sized for one offline player. With more than about 96 fights going on at once, the oldest live records were dropped. A defender's answer then counted as giving its attacker the right to fight back, so killing the defender was no longer a murder and could not be reported. In the 200-mage campaign 8 of 21 defenders who died could not report their killer.

- `server/src/world/law.ts`: `REALM_LAW` gives a realm's law 20,000 fight records and 8,192 remembered deaths. A record lasts 120 s and a death matters for the 300 s report window.
- `shared/law.js`: a law over its limit now drops expired records before any live one (offline too).
- Measured: the 200-mage campaign (`tests/qa/2026-12-17-ga2-magic-pvp.test.ts`, PR #641) goes from 8 of 21 defenders unreportable to 0 of 21 (21 reported). The audit's probe `tests/qa/2026-12-17-ga2-findings.test.ts` fails before and passes after.
- Tests: `tests/server/unit/law-capacity.test.ts` (1,000 fights at once stay murders; the old limit loses them; expired records go first; 3,000 deaths are remembered).

## v0.317 — Emptied bodies no longer stop a ship from dry-docking (owner, 2026-12-17)

After a fight on deck, a looted body kept a ship from being turned back into her deed until it decayed (the gameplay audit's ship campaign: 0 of 36 ships could dock). The owner chose: an emptied body or pile on deck no longer blocks dry-docking and is set down on the shore beside the plank; one still holding items keeps blocking, so loot never vanishes with her. Online only (offline ships have no deck bodies from other players).

- `server/src/world/world.ts` `shipDock`. Test: `tests/server/unit/ships.test.ts` (fails on the old code). The ship campaign (`tests/qa/2026-12-17-ga2-ships.test.ts`, #641) now docks 36 of 36.

## v0.315 — Security audit fixes (PL-05-02)

The launch security audit's confirmed findings, fixed with regression tests (`tests/server/pl05-security.test.ts`, all seven fail on the old code). Full report: `docs/security/PL05_AUDIT_2026-12-17.md`.

- A character in the world (playing, lingering after a logout, in its reconnect grace) or still being saved cannot be deleted (409 `in_world` / `saving`). Every item write locks its characters' rows first and is refused whole if one was deleted.
- A murder reported after the killer left the world (an inn, its own secure camp) is still counted, once, on the killer's row.
- The Game Master password hash runs only for allow-listed accounts and one at a time; `/api/ready` shares one probe for 5 s; character creation is limited per address, not per cookie.
- New character names cannot pass for staff or the king ("Game Master", "GM …", "Admin", "Lord Scottish", "Seer"…) or mix Latin with Cyrillic or Greek letters. House names drop bidi and zero-width characters. Rune tome commands check their item ids. A hidden character opening a door is no longer named to watchers. Open sockets recheck their session with Supabase Auth. The dev compose services listen on 127.0.0.1 only.

## v0.315 — PvP rules before launch: moongate escape, Greenhands help no outlaws, walls stop sight

Owner calls of 2026-12-17 on the PL-05 security audit (O-01, O-02, O-03; full text in `docs/STANDING_DECISIONS.md`).

- **Moongates stay an escape route.** Nothing changed in play: the public moongates, a Rune Gate and Rune Recall never refused a traveller fresh from a fight, offline or online, and now that is the rule on record (no PvP travel lock, so gates cannot be camped). Rune Recall's spellbook text no longer promises a 25 s lock.
- **A Greenhand cannot help criminals or murderers** (`shared/greenhand.js` `aidRefusal` / `dealRefusal`, `src/greenhand.js` `ghAidRefusal`, `World.ghAid` / `ghDeal`): no heal, cure, boon, ward, Night Sight, veil, bandage or Restore Life on a grey or red (friendly area spells pass over them), and no trade window or party with one, whoever asks. The refusal is the prompt: say "I WANT TO REVOKE MY GREENHAND STATUS" twice.
- **The revoking line is the owner's:** "I WANT TO REVOKE MY GREENHAND STATUS", twice within 30 s, any case. The old "I renounce my Greenhand standing" no longer works. Wiki, site guide and banner-war refusal updated.
- **Town walls and shut doors stop sight** (O-01): the town kit's walls and corner posts (`SF_COLLISION.SIGHT_WALL`) and closed doors now block line of sight in the game (`los`) and on the server (`Population.los`) through one shared test, `SF_COLLISION.sightCut`. Spells, arrows, melee and Blink Step no longer pass through buildings online, and creatures no longer see through them. The exported world carries which colliders are sight walls (`sight` in the world header, part of the hash), so `server/data/` is re-exported (`tools/export-world.py`, world hash changes; nothing else moved) and `tools/release-manifest.js` rerun.
- Tests: `tests/server/unit/pvp-rules-pl05.test.ts` (heal/boon/bandage refused with the prompt, trade and party both ways, walls and doors stop the server's sight, a bolt across a wall is refused), `tests/greenhand.test.js` and `tests/greenhand-smoke/run.py` updated for the new line and the aid rule.

## v0.315 — A suspicious-activity log for moderators (online)

Launch row PL-03-06. Moderators had no way to see a cheat in progress. The server now flags activity worth a look and never acts
by itself (`server/src/gm/watch.ts`, `server/src/gm/suspicions.ts`, docs `docs/server/SUSPICIOUS_ACTIVITY.md`, additive migration
`20261217040000_suspicious_activity.sql`). Built on the sanctions of PL-11-01 below.

- **Signals**, each a count in a sliding window, one flag when it passes its limit: gold gained fast (net of gold put down),
  items gained from elsewhere fast, skill gains by use, many trades and vendor deals, movement intents faster than the tick (a
  speed hack's only way in), actions over the rate limit, failed sign-ins from one address, wrong Game Master passwords or codes,
  many accounts from one address. Addresses are kept only as a keyed hash.
- **The limits are a host secret** (`SUSPICION_THRESHOLDS`); the public defaults are for development, and the server says so in
  its log, `/api/metrics` and the GM panel when the secret is missing.
- **GM panel**: a "Suspicious activity" list (observers read; moderators mark a flag reviewed with a note, and "Mute or suspend…"
  fills the character into the sanctions form). Every read and review is audited. Each flag is a warn log line and counts in
  `/api/metrics` (`suspicion`, aggregates only) for the realm watch's alerts.
- The bot soak fails if any flag is raised.
- Tests: `tests/server/unit/suspicion-watch.test.ts`, `tests/server/suspicions.test.ts` (new).

## v0.315 — Bans, suspensions, mutes and Game Master two-factor sign-in (online)

Launch rows PL-11-01 and PL-11-02. The online realm had no way to keep a harasser or a cheater out, and a Game Master needed only
a password.

- **Sanctions on an account** (`server/src/gm/sanctions.ts`, docs `docs/server/SANCTIONS.md`, additive migration
  `20261217030000_account_sanctions.sql`): a moderator mutes (up to 30 days) or suspends (up to 365 days), an admin bans for good,
  always with a reason the player is shown. A mute refuses overhead speech and notice-board posts; a suspension or ban refuses
  sign-in, ends every session and removes the player from the world at once with the reason. Lifting keeps the record. Everything
  is in the audit log for the GM and for the player's account, and it all survives a restart (the server reads the table).
  The online GM panel has a form and the list of sanctions in force.
- **Two-factor for Game Masters** (PL-11-02): with `GM_REQUIRE_MFA` (always on in production and staging; the server refuses to
  start with it off there) every GM route needs the session at Supabase assurance level aal2. The GM panel sets up an
  authenticator app once and then takes its 6-digit code with the GM password. No code, no authenticator, a wrong code, an
  unreadable token or an unreachable sign-in service all refuse (fail closed).
- Tests: `tests/server/sanctions.test.ts` (new), `tests/server/unit/gm-roles.test.ts`.

## v0.315 — Merchant payouts never carry you past your limit (launch QA 12-17, finding 3)

- Selling to a keeper used to add its gold to the backpack with no carrying check, offline (market on and off) and online. Now the full payout still arrives, but the coins that fit go to the backpack and the rest straight into the bank, with a line saying so (the architect's deed buy-back rule, #596). One switch, `SF.PAYOUT_OVERFLOW` in `src/equipment.js` (`'bank'` default, `'refuse'` refuses the sale before anything moves); game `ACT.sell` and server `economy.ts sell` (plain and trade-good paths) both use `EQ.payGold` / `EQ.payRefused`.
- Tests: `tests/server/unit/sell-capacity.test.ts` (6, red on main), `tests/backpack-smoke/sell-weight.py` (runs in the backpack job); the D-03 purse test now counts pack + bank.

## v0.315 — A dead pack animal's load comes up in trips (launch QA 12-17)

- When a pack horse or mule dies, is released or runs wild, its pack falls as a pile; five loads of ore merged into one stack heavier than you can carry used to be stuck: **Take**, **Half** and **Take all** all refused and the pile crumbled after 10 minutes. Now Take and Half take the most of that stack that fits ("You take 71 of 300: the rest is too heavy to carry"), and **Take all** no longer stops at the first refusal: it takes every whole thing that fits first (a light valuable behind a heavy stack is not left), then as much of the rest as fits. The same for any body or pile, offline and online.
- Never over the carrying limit, never more than asked, nothing when not one unit fits; a non-stacking item never splits. Range, loot rights, crimes, expiry and the journal are unchanged. Rules `SF.EQ.pickupMost` / `SF.EQ.takeAll` (`src/equipment.js`), server `World.itemOp` take/takeall. Tests: `tests/server/unit/pack-pile.test.ts` (death, release, loyalty loss, two looters, expiry, conservation), `tests/equipment.test.js`, pack pile section of `tests/pet-smoke/run.py`.

## v0.314 — the horse's fall fits its cell

The mounted and wild horse sheets (`horse`, `horse_over`) are re-rendered so no frame is cut by the 160 px cell: the dying horse no longer slides out of its frame as it rolls onto its side, and two walk frames no longer touch the bottom. `tools/sprites3d/sf_render.py` gains `recentre` (keeps a falling body over its anchor), `recentre_nudge` and `shift_back_m` (set for the horse in `configs/horse_ride.json`). Before and after: `docs/art/horse/death_cell_fit.png` (the odd rows are before). The bestiary smoke test allows no border touches again.

## Play

**Online:** every merge to `main` runs all checks (`.github/workflows/ci.yml`) and, if they pass, publishes the newest build on GitHub Pages (`.github/workflows/pages.yml`): `https://shardfall-dev.github.io/Shardfall/`. The repository is public and Pages is enabled (source: GitHub Actions). On iPhone, Share → Add to Home Screen gives it an app icon.

**On your computer:** run `python3 -m http.server` in this folder and open `http://localhost:8000/Shardfall_v0.113.html`. The game loads its sound and music from `assets/audio/web/`, so it needs to be served like this; opened straight from disk it plays silently. For a single file that plays from disk with sound effects, build `./build.sh 0.109 --offline`.

**Online (alpha):** the title screen offers **Play Offline** (the game as it has always been, saved in this browser) and **Play Online**: an account, five character slots per realm, and the real world where online characters walk together — the server decides where everyone walks, what the wildlife does, every blow, every item and every coin (`server/`, `docs/server/`: movement, creatures, combat, items, economy). Trading between players, crafting and magic are not online yet. GitHub Pages has no server, so there Play Online says it is not available. Run it locally: `docs/server/LOCAL_DEVELOPMENT.md`; host it: `docs/server/DEPLOYMENT.md`; how it works: `docs/server/README.md`.

**Game Master:** the title screen has a **Game Master sign-in** button. With the GM password a small **GM** button appears in the game and opens the GM menu: spawn any creature, townsfolk or item (grouped as Mobs, NPCs, Weapons, Armor by material, Shields, Clothing, Jewelry, Tools, Potions and food, Reagents, Resources, Scrolls; searchable), set every skill or any one to any value, set stats, god mode, unseen by creatures, heal, gold and teleport, and an **Inspect** tab that shows everything about any worn or carried item (see `src/gm-inspect.js`). Offline the page holds only a hash of the password; that is a convenience lock, not security (the page is public and can be edited in the browser). Online, sign in with your account, then **Game Master** in the online header; the server checks the password against its own secret hash (`docs/server/GAME_MASTER.md`).

**Developer panel:** add `?dev` to the address (for example `http://localhost:8000/Shardfall_v0.113.html?dev`) and press the small DEV button. It shows the world's live numbers (creatures by faction, regions, camps and what the ecosystem has been doing), lets you set the time, pause or fast-forward the simulation, send test travellers anywhere and inspect any actor you tap (a creature shows its faction, activity, what it decided and why, its senses, pack, camp and sound). Without `?dev` it does not exist.


Progress saves to the browser's local storage. If a save cannot be read, the start screen says why and offers to restore the last good save, export the save or delete it; nothing is overwritten silently (copies: `shardfall.save.v1.lastgood`, `.replaced`, `.damaged`). Open the game in one tab at a time: a second tab takes over saving, and a tab whose character was deleted or replaced in another tab stops saving instead of bringing it back. If the browser refuses to store the game (storage full or blocked), a **Not saved** notice stays on screen with **Export** (the current game as a file) and **Retry**; a new character is never shown as saved when it is not.

**Player wiki:** `https://shardfall-dev.github.io/Shardfall/wiki/`, a static guide for players (skills, magery, weapons, armour, crafting, bestiary, taming, towns, controls). `tools/wiki/build_wiki.js` generates it at deploy time from the game's own tables (`tools/wiki/load.js` reads the latest `Shardfall_v*.html` and the full creature set in `server/data/population.json`), so it never needs a version bump and cannot drift from the build; prose pages are in the script. Build it locally with `node tools/wiki/build_wiki.js _site/wiki`. Features not in `main` are marked "coming soon". The weapon page grows columns by itself when weapons gain `hands`, `dmgType`, `innate`, `proc` or `ppm` fields.

**Launch page:** `https://shardfall-dev.github.io/Shardfall/launch/`, a static landing page (hero, trailer, features, screenshots, Play now). Source in `site/launch/` (plain HTML and CSS, images captured from the game), copied to `_site/launch/` by `pages.yml`; `tests/check-site.py` (run by CI) checks its files and that it uses no classic-UO names. Play now points at `../`, the site front page, which is always the newest build. Features not in `main` are marked "coming soon". Refresh the screenshots and trailer from a current build when the look changes. No game build or version change.

## Layout

- `src/head.html` — page markup and CSS (HUD, panels).
- `src/rules.js` — the pure rules module (`SF`): items, the 49-skill registry (`SF.SKILL_DEFS`), recipes, materials, crafting and repair math, and the Second Age combat and First Aid rules. No DOM.
- `src/skills.js` — the skill engine (`SF.SK`): the v8 skill migration, skill checks and gains, real and displayed values, stat gains, creation rules, trainers, every skill's rules (Meditation, Stealth, taming, bard songs, stealing, poisoning, locks and traps, the ten added skills), the content that gives each skill a road to 100.0, and `SK.routes` that proves it. No DOM.
- `src/wardrobe.js` — NPC wardrobe and faction appearance (`SF.WARDROBE`, pure, deterministic): regional guard uniforms by rank, civilian roles and palettes, activity states, hostile human variants. `src/gear-render.js` draws what it chooses.
- `src/npc3d.js` — NPCs on the 3D sprites: townsfolk, guards, adventurers, the hireling and human enemies drawn from the HERO3D sheets; outfit from the wardrobe's chest piece, palette recolour of the cloth, wardrobe weapon, simulation pose; `?npc3d=0` turns it off.
- `src/stats.js` — attribute locks (`SF.STATS`): raise / hold / lower per stat, the lock command, save repair and tooltips. The gains themselves are in `src/skills.js` (`SK.statGain`), which honours the locks. No DOM.
- `src/creation.js` — the character creation rules (`SF.CREATION`): the shared validator (`validate`, used by the creator, boot and a future server), appearance allowlists, the twelve starting templates, the five starting towns, the skill-driven starter kit and the save conversion of appearances. No DOM.
- `src/equipment.js` — the equipment rules module (`SF.EQ`): 18 equipment slots, armor families and pieces, material variants (metals, hides, cloth, bone, dragon scale), body-region armor, weight units and carrying capacity, encumbrance, effective attributes, durability and repair risk, the validated item commands (`equipItem`, `unequipItem`, `moveItem`, `dropItem`, `pickupItem`, `splitStack`, `mergeStacks`, `craftItem`, `repairItem`), appearance data and the v0.24 → v0.25 save conversion. No DOM.
- `src/magery.js` — the Magery rules module (`SF.MAGERY`): the 64 spells (data from `docs/magery/spells.json`), success, resistance, damage, statuses, save migration. No DOM.
- `src/dyebooks.js` — dye tubs and writable books (`SF.DYE`, `SF.BOOK`): pure rules, run by the game and the server; `src/dyebooks-ui.js` draws the tub and book panels. Design: `docs/design/DYE_TUBS_AND_BOOKS.md`.
- `src/disguise.js` — disguise kits (`SF.DISGUISE`, SBX-6): pure rules run by the game and the server; `src/disguise-ui.js` puts them on and takes them off in the game. Design: `docs/design/DISGUISE_KITS.md`.
- `src/furniture.js`, `src/furniture-ui.js` — furniture (SBX-1a): the pieces, their items and recipes, turning and nudging (`SF.FURN`, pure, run by the game and the server); the pieces drawn standing in houses and the Storage window's arrange buttons. Design `docs/design/FURNITURE.md`.
- `src/textiles.js` — textiles (CRAFT-06, `SF.TEXTILE`, pure, run by the game and the server): wool, flax, yarn and linen thread, spinning and weaving into cloth at the spinning wheel and loom (home stations), the bedroll and dye tub recipes. Design: `docs/design/TEXTILES.md`.
- `src/craft-ui.js` — the crafting window (CRAFT-14a, `docs/design/CRAFTING_UI_SPEC.md`): one window per station (two panes on a wide screen, one on a phone or the Deck at Handheld size), search over the whole catalogue, Ready and ★ filters, last made, the Normal / Exceptional outcome from `SF.craftOutputs`, tool uses; presentation only, Make is the game's own `cmake`. Test: `python3 tests/craft-ui-smoke/run.py Shardfall_vX.html`.
- `src/housing-offline.js` — player houses in the single-player game (MP-08h-08): Oswin Marl's deeds, the survey judged in the game, the house in the save (`houses`, format 11), lock downs, upkeep on play time and the fall. Rules `shared/housing.js`; building, ghost and bar `src/housing-ui.js`.
- `shared/weather.js`, `src/weather.js` — weather (UOR-9a): seeded regional rain, storms, fog and northern snow (`SF_WEATHER`, shared with the server), drawn and heard by `src/weather.js`; Options → Weather.
- `shared/deepsea.js`, `src/deepsea.js` — deep-sea fishing (UOR-6d): deep water, its catch, bottled letters, wrecks and the serpent (`SF_DEEPSEA`, shared with the server's `gather.ts`).
- `src/gm.js` — Game Master (v0.44): the GM sign-in on the title screen (a PBKDF2 hash in the page, checked in the browser; a convenience lock, not security) and the GM menu (Spawn built from `MON`, the townsfolk roles and `SF.ITEMS`; Skills; Stats; Player and world). GM rights live in session storage, never in the save.
- `src/gm-inspect.js` — the GM item inspector (GM equipment Stage 5): the Inspect tab of the GM menu. For any worn or backpack item: id and uid, material and studs, quality, durability, weight, effective armour or damage (from `SF.EQ` and `SF.rawDamage`), strength, value, owner, origin and maker, and which bag icon, paper doll tile and world sprite it resolves to (own art, a stand-in's, or missing). Buttons: Equip full suit (in the Spawn material and quality), Remove all, Wear / Take off, and Material / Quality ◀ ▶ on the chosen item. No rule changes; inspector state is GM-only and never saved. Test: `tests/gm-smoke/inspector.py`.
- `server/src/gm/` — Game Master on the server (v0.44): `password.ts` (scrypt hash format, check), `routes.ts` (`/api/gm/*`: sign-in with the GM password over a signed-in session, who is online, a notice to everyone, remove a character). The password hash comes from the `GM_PASSWORD_HASH` secret; `npm run gm:hash` (`tools/gm_hash.ts`) makes one. Guide: `docs/server/GAME_MASTER.md`.
- `src/audio.js` — the Web Audio player for the sound pack (`SFXA`).
- `src/ambience.js` — generated ambience beds, scatter sounds and music moods (`SFXA.ambient`), see `docs/Shardfall_Audio.md`.
- `assets/audio/` — sound pack v1.0.0: `manifest.json` and mono WAV takes (the masters).
- `assets/audio/web/` — the small AAC copies the game loads (sound 2.1 MB, music 4.9 MB), made by `tools/encode_web_audio.sh` (needs ffmpeg). Re-run it after changing a sound.
- `assets/music/v1.0.0/` — the Saltmarsh soundtrack: five MIDI sources, MP3 renders and `soundtrack.json`.
- `src/assets.js` — embedded sprite sheets and art (data URIs; large, not meant for hand-editing).
- `src/magery-art.js` — the 64 spell signs as one embedded atlas.
- `src/bestiary-art.js` — the bestiary sheets and one merged manifest, embedded (generated: `python3 tools/embed_bestiary.py` merges `assets/bestiary/v1.3.0/` (Bestiary 2.0 creatures),  `assets/bestiary/Shardfall_Bestiary_v1.0.0.zip` (11 sheets), `assets/bestiary/v1.1.0/` (6 sheets, draft01) and `assets/bestiary/v1.2.0/` (the Blender orc, which replaces the v1.0.0 one); it rejects duplicate creature ids, wrong sizes, missing alpha and empty cells).
- `assets/bestiary/v1.2.0/` — bestiary v1.2.0: creatures rendered in Blender from Ludo models (the orc), each with its own layout, R mask and colour variants; made by `tools/art-pipeline/bestiary_pack.py` (see `docs/art/orc-pilot/`).
- `assets/bestiary/v1.1.0/` — bestiary v1.1.0 draft01: boar, marsh hound, mud snapper, mire spider, red deer and brown hare, with `manifest.json`, `validation.json` and `README.txt`; extracted from `assets/bestiary/Shardfall_Bestiary_v1.1.0_draft01.zip`.
- `src/magic.js` — casting in the world: prepare → hold → release, targets, effects, fields, runes, summons, spellbook panel, hotbar signs.
- `src/backpack-icons.js` — backpack icon atlas v1.0.2 and its id → rect map, embedded (generated: `python3 tools/embed_backpack_icons.py` reads `assets/backpack-icons/v1.0.0/Shardfall_Backpack_Icons_v1.0.0.zip` and adds the seven PNGs in `assets/backpack-icons/v1.0.1/icons_64/` and the war mace in `assets/backpack-icons/v1.0.2/icons_64/`; the extension step needs Pillow).
- `src/mynoc.js` — Mynoc v2 (v0.55), the first art-directed town: `MYNOC_PLAN` (the town as data in the Anniabreen local frame: rigid block and its pinned move, 18 establishments and the homes with footprints, doors, materials and roles, streets, yards, bedrock, named anchors, labels and the three designed walks), `annMynoc` (builds it inside `genAnniabreen`), the furnishing of each interior, placeholder prop art keyed by id (`MYNOC_LMD`, replaced by the environment kit) and the towed ore cart (`mynocTow`). Plan and table: `docs/design/mynoc-v2-plan.md`; overhead plan from the real grid: `tools/mynoc/`.
- `src/anniabreen.js` — Anniabreen v1.0: the mainland, Vespar's river islands, Brackenwold and Moonglen; towns, roads, the Mynoc mine, landmark art, ferries, boats, the public moongates and their map symbols. Since v0.23 it is drawn in its original frame and then stretched (`annStretch`: towns move whole, the wilds between them grow ×1.35; `annWarp` / `annUnwarp` convert).
- `src/frontier.js` — the world expansion (v0.23): the Southern Reach and the Long Causeway, Southwatch, eight camps and five sealed dungeon mouths, their art, zones and provisional camp spawners.
- `src/nameplate.js` — overhead names (`SF.NAMEPLATE`, pure, v0.58): name cleaning, the colour and tag for an actor from its notoriety, ownership and hostility, the visibility rule and the deterministic overlap layout. `src/game.js` measures each actor's drawn sprite top (`drawEnt`) and draws the names in one screen-space pass (`npOverlay`).
- `src/world.js` — the world simulation core (`SIM`): stable actor ids, archetypes and controllers, the structured event log, seeded streams, the fixed step, the world clock and light curve, A* and the travel graph. No DOM; tested in node like the rules.
- `src/living.js` — the Living World runtime in the game: the 50 ms step loop and interpolation, light and local lights, walkability, the travel graph from roads, piers, gates and stairs, the navigator (doors, stuck recovery) and the developer panel (`?dev`).
- `src/ecology.js` — the monster ecosystem (Living World phase 3): species profiles as data, factions, perception, decisions, roaming, packs, predator and prey, creature-against-creature fights, camp sorties, regional populations and persistent camps, graveyards that rise at night, creature sound, and the new procedural wildlife (deer, hares, bears).
- `src/wilds.js` — the living wilds: after the other populations, on its own seeded stream, every wild cell beyond the starter slice gets more wildlife, hostile groups by distance from the nearest town shrine (`WILDS_MIX` near / mid / far), the wandering dead at night (`WILDS_DEAD`), highwaymen by the roads and wild camps (`WILDS.camps`). `?wilds=off` leaves it out.
- `src/townlife.js` — town life (Living World phase 4): homes, workplaces and daily schedules for Vespar and Mynoc, residents, resource workers gathering real ore, wood and fish, guard patrols and the night watch, the travelling merchant on the cart road, shop hours, fear of creatures and resuming the day after a load.
- `src/abeerdoom.js` — Abeerdoom, the royal capital and starting town (v0.86): `AB_PLAN` (global coordinates: the Crownlands coast, river, moats, 7 crossings, castle, 49 establishments and 45 homes, the King's Mine, streets, anchors, labels and the five acceptance walks), `genAbeerdoom` (builds it after the frontier, on its own random stream), keepers and guards (`AB_PEOPLE`, `AB_GUARD_POSTS`), the court (`AB_COURT`, `abAudience`), the cemetery (`abCemetery`, drawn with the cemetery kit), the King's Mine (`abMineCarve`, `abMineNode`, `abMineTier`), castle wall tiles (`T.CW`, `abWallTile`, weathered stone sprites from `src/abeerdoom-art.js`, generated by `tools/abeerdoom/stone_pack.py`) and the castle props (`AB_LMD`). `AB_ROYAL` is the hook for Lord Scottish's future unique armour. Plan and tables: `docs/design/abeerdoom-plan.md`; overhead map from the real grid: `tools/abeerdoom/render_map.py`.
- `src/shopicons.js` — shop and service badges: every shop, bank, inn, healer, mage, stable, harbour, guild and workshop building shows a small round carved-wood badge with one drawn glyph on the round minimap and (zoomed in) on the world map; the kind comes from the building's role id (`SHOP_KIND_RULES`), so new towns are covered when their role ids match. Homes get none. Dungeon mouths (`FRONT.sites`, k `dungeon`) and Sunken Bell's two surface stairs get their own badge and name at every zoom; sealed ones (no `open` flag) are greyed. Drawn in code, no art assets.
- `src/cemeteries.js` — town cemeteries: `CEMETERIES` (one fenced graveyard per starting town, outside its guard zone, as data: fence box, gate, path to town, crypt corner, dead oak), `genCemeteries` (carves fence, headstones, grave plots and the path; refuses protected or built ground; `CEM_LOG`), `cemPopulate` (the `cemetery:<id>` graveyard regions: easy dead by day, more at night with a skeletal knight, a rare night lich), `CEM_LOOT` / `cemLoot` (first-loot extras: bone armour, plain weapons, bandages, garlic) and `cemTall` (draws fence and headstones with the cemetery kit).
- `src/mynoc-people.js` — Mynoc's people (v0.55): 29 named residents and keepers for the rebuilt mining town's 18 establishments, bound to building roles and anchors from `src/mynoc.js`; two mine crews with a 14:00 handover at the mine mouth, the ore carter's camp → Weigh House → forge run (ledger moves, nothing duplicated; the renderer draws his cart from `e.towing`), the forge cycle, the butcher's delivery to the tavern kitchen, drill, rehearsal and evening music, the surveyor, washing, the caravan camp, two more wardens and night watches at the south gate and on the ore road. New shops (armourer, butcher, outfitter, tanner, musician, weighmaster), better buy rates at the Weigh House, tanner and butcher, paid repairs at the armourer, directions from the counsellor, the clerk's live noticeboard and the shift boss's board. Old names and save ids kept; no save format change. `?mynocpeople=off` leaves them out. Test: `python3 tests/world-smoke/mynoc_people.py Shardfall_v0.85.html`.
- `src/abeerdoom-life.js` — Abeerdoom's urban life (masterplan Stage 5): 28 citizens with homes and seeded daily routines (market day, gardens, inns), porters on the cargo run, dock workers, kitchen and mews staff, and eight shift guards in four day/night pairs with a real shift change; built on town life (`src/townlife.js`), geometry registered in `LIFE.towns.abeerdoom`, Abeerdoom stays out of `LIFE_TOWNS`. `?ablife=off` leaves them out. Test: section 5d of `tests/abeerdoom-smoke/run.py`.
- `src/ambush.js` — merchant ambushes (Living World phase 7, step 1, v0.46): Hale, the travelling merchant's caravan guard (his jurisdiction travels with the cart; Tobin waits for him before a leg), the bandits of Brigand's Rest who raid the cart road when the cart sets out (out to an ambush point outside both towns' jurisdiction, hidden in wait, rising on Tobin, carrying the real cargo home), Tobin abandoning the cart when badly hurt and going back for it once the raiders are gone, adventurers answering the cry, and the save's `life.amb` (the next raid, the counters, what the raiders carry). `?amb=off` leaves out raids and escort. The pure decisions are in `src/world.js` (`SIM.ambushSpot`, `raidReady`, `raidWithdraw`, `cargoDrop`, `shareLoot`, `ambushRows`).
- `src/patrols.js` — camp patrols on the roads (Living World phase 7, step 2, v0.53): Kragmaw's orc patrols follow a route along the nearest road (never into a town's jurisdiction or water) and walk it back; the Ashen Barrows dead walk the road at night and turn back at dawn; Greywolf's pack travels to real hunting grounds (prey spawners 60–160 m from the den) and hunts there; fights between creatures beyond tier B of the player are settled at once from the creatures' own numbers (`SIM.resolveEncounter`; never with you, a pet, the hireling, a townsperson, an adventurer, a raid or a quest creature in them). `?patrol=off` brings back the phase 3 sorties. The pure rules are in `src/world.js` (`SIM.PATROL_CFG`, `densify`, `patrolRoute`, `huntGrounds`, `pickGround`, `resolveEncounter`).
- `src/recovery.js` — NPC healing and recovery (Living World phase 7, step 3, v0.92): rest heals faster than work; hurt or poisoned townsfolk and guards walk to the town healer (or home) once no creature is in sight; the town healers, Hale and the healer adventurer bandage people with the First Aid rules, never mid-fight. `?rec=off` restores the old flat regeneration.
- `src/market.js` — the market (Living World phase 7, step 4, v0.92): every shopkeeper has a real stock and a purse; prices move ×0.85–×1.5 with scarcity; restocking takes game time and the town's own stores (Mynoc's forge, the woodcutters' logs, Vespar's fish); the merchant's cargo restocks the town he reaches; NPC adventurers trade through the same shelves. Saved in `life.mkt`. `?mkt=off` restores fixed prices.
- `shared/altars.js`, `src/altars.js` — blood altars (SBX-10): four ruined altars in the wilds whose rites call waves of existing creatures and a tinted boss (`SF_ALTARS`, shared with the server's `server/src/world/altars.ts`); the stones are drawn in `src/altars.js`. Nothing of a rite is saved. `?altars=off` leaves the rites out. Design: `docs/design/BLOOD_ALTARS.md`.
- `src/roadlife.js` — Living world part 2 offline: bards walking the roads between inns and squares, a crier in each town, random encounters on the roads and in the wilds (pilgrims, pedlars, lost travellers, herds, beast packs, brigands). Nothing is saved. `?roadlife=off` leaves them out.
- `src/expeditions.js` — NPC dungeon expeditions (Living World phase 7, step 5, v0.92): two adventurers buy supplies, travel to a dungeon, work down its levels, retreat when hurt, short of supplies or loaded, and come home; one party per dungeon, then it rests. Any dungeon joins through `expRegister({ id, n, levels, open })`; the Sunken Bell registers itself. `?exp=off` leaves them out.
- `src/tiers.js` — simulation tiers (Living World phase 6): each actor's tier every step (A local: the screen plus a margin, every step; B regional: one step in four; C distant: not stepped, townsfolk placed by their schedule when they come back into range), fixed and busy actors always local, guards and the merchant never distant, `?tiers=off` to compare. Since v0.43 it also keeps creature remains through a reload (`remainsSave` / `remainsLoad`, the save's `remains`).
- `src/npcfight.js` — NPC combat (Living World phase 5, step 1): fighting profiles for townsfolk and guards, creatures targeting townsfolk outside protected ground, guards leaving their patrol to fight creatures in their jurisdiction, knock-downs and getting up, the NPC combat counters. Since v0.39 0 health is a death (src/npcdeath.js), not a knock-down.
- `src/npcdeath.js` — NPC death and NPC crime (Living World phase 5, step 4, v0.39): the death transaction for townsfolk, shopkeepers, guards and the merchant (a body with their real outfit and purse under the player's loot rules, murder reports), their return home after ten minutes (`NPCD.cfg`: `back`, `policy` 'return' / 'none'), looting crimes for you and NPCs alike, the saved dead and bodies, and the two outlaws of the Ashfen camp (`?crim=off` leaves them out).
- `src/law.js` — the law (Living World phase 5, step 2): notoriety (blue, grey, red) for you and the townsfolk, aggression records and self-defence, the criminal flag, witnesses who call the guards, guards fighting criminals and murderers in their jurisdiction, murder counts and reports, townsfolk who refuse murderers. The pure core is `SIM.newLaw` in `src/world.js`.
- `src/greenhand.js` — the Greenhand standing in the game (owner decision 2026-12-06): a new character's first 5 hours of play, with the rules in `shared/greenhand.js` (shared with the server). Creatures hold back unless struck, death keeps the belongings and carries the ghost to a healer or shrine, the loot, stealing and harm rules, renouncing, the green name and the time left on the Skills page. Online the server's word (`you.gh`). Design: `docs/design/GREENHAND.md`. Test: `python3 tests/greenhand-smoke/run.py Shardfall_vX.html`.
- `shared/roadlife.js` — Living world part 2 rules (`SF_ROADLIFE`), one pure core for the game and the server: the travelling bards' rounds (a position is a function of the world clock), the town criers' calls and news, and the wilderness encounter dice (per cell and time slot, scaled by danger; starter ground only peaceful). Design `docs/design/LIVING_WORLD_2.md`.
- `shared/ships.js` — player ships (`SF_SHIPS`, UOR-6): the pure rules shared by the game and (step 2) the server: ship kinds and deeds, the hull on the sea, deck, planks, hold and tillerman, placement, sailing, turning, spoken orders, wear and sinking. `src/ships.js` is the offline game's side (the shipwright, placing, boarding, the helm bar, the hold, drawing, the save in `char.cx.ships`). Design: `docs/design/SHIPS.md`.
- `shared/locks.js` — locks and keys (`SF_LOCKS`, UOR-1e): one pure lock model shared by the game and the server: lock level, which key fits, picking, the key item's fields. Lockboxes now; house doors and secure containers later (`docs/server/LOCKS.md`).
- `src/adventurers.js` — NPC adventurers (Living World phase 5, step 3): six named, persistent simulated players (sellsword, mace fighter, fencer, archer, mage, healer) who hunt, fight through the shared resolver, loot their own kills, bandage, drink draughts and cast Magery by your rules, sell, repair, restock and bank in town, flee, move between towns, and die like you (a body with their gear, a ghost, a healer, reclaiming the body). Saved whole in the save's `adv` block. `?adv=off` leaves them out. The pure decisions are in `src/world.js` (`SIM.advChoose`, `advTarget`, `advSpell`, `advShopping`).
- `src/envkit-world.js` — the world terrain kit (v0.57): ground materials for every tile, blended transitions, region tree mixes and cliff pieces; art in `src/envkit-art-world.js`, generated by `tools/envkit/world_ground.py`, `world_blender.py` and `kit_pack.py --kit world-v1` (`docs/art/ENVKIT_WORLD_V1.md`).
- `src/towndecor.js` — the town decoration kit: `townDecor()` dresses every town after the world is made, all from the tile hash (no randomness, so the server's exported colliders match): lanterns, benches, flower beds, shrubs and small trees beside the streets; barrels, crates, sacks, firewood and pots against the walls the camera sees; vegetable plots, coops, washing lines and beehives in back yards; little parks on open grass and market corners, wells and statues on big squares; districts designed prop by prop are authored zones (`TD_AUTHORED`, Exchange Square first) that the automatic passes leave alone (`?decor=debug` lists their slots); inside every shop what it sells (armour stands and weapon racks at the armourer and smith, potions at the alchemist, cloth at the tailor, casks at the inn, and so on). It also redraws the old canvas stand-ins (wells, stall bars and crate cubes, benches, notice boards, hitching posts, signposts, banners, big trees) with the kit's art in their old spots. Nothing goes on a road, a door approach, a moongate, a shrine, a station or a named walk point, and props beside roads have no collider, so no route closes. `?decor=off` leaves it all out. Art: `src/envkit-art-town.js`, generated by `tools/envkit/town_pack.py` from Ludo paintings in `assets/art/envkit/town-v1/` (`props.json`: size, foot point, collider; `ludo/LEDGER.tsv`: every Ludo job and its cost).
- `src/envkit-art-hollowdeep.js` — the Hollowdeep kit (v0.91, generated by `tools/envkit/kit_pack.py --kit hollowdeep-v1`; never edit by hand): sprites, colliders and the ore R masks (`ENV_MASK`) merged into the kit tables. Source and commands: `docs/art/ENVKIT_HOLLOWDEEP_V1.md`.
- `src/envkit-art-cemetery.js` — the cemetery kit (generated by `tools/envkit/kit_pack.py --kit cemetery-v1` from Blender renders of `tools/envkit/kit_blender.py --kit cemetery-v1`): wrought-iron fence runs, posts and gate arch, eight headstones, grave mounds and an open grave, bones and skulls, a crypt and a dead oak (`assets/art/envkit/cemetery-v1/`).
- `src/game.js` — the game: world generation, rendering, input, NPCs, quests, crafting UI, save/load, and the one physical-combat resolver every swing goes through.
- `src/creation-art.js` — the painted creation paperdoll pack (generated: `python3 tools/art-pipeline/build_creation_paperdoll.py --embed` from `assets/art/creation/paperdoll-v1/`).
- `src/hollowdeep.js` — Hollowdeep (v0.91), the mining dungeon under the Northern Ridge: three levels added to `LEVELS` (sealed pockets of the one map, reached by stairs from the open cave mouth), rooms and galleries from its own seeded stream, the miners' camp forge and anvil, rock faces that roll from `SF.DUNGEON_ORE` (better ore deeper), creatures by level (harder with depth), the Hollow Mother (a scaled, moss-tinted boss earth elemental) and placeholder mine props. Plan and rules: `docs/design/DUNGEONS.md`. Test: `python3 tests/hollowdeep-smoke/run.py Shardfall_v0.83.html`.
- `src/liarskeep.js` — Liar's Keep (tier 2), the ruined tower of illusions on Moonglen: three levels added to `LEVELS` after Hollowdeep's, halls and passages from its own seeded stream, mimic chests, false walls opened by levers, rock faces that roll from `SF.DUNGEON_ORE` lk1–lk3, creatures by level (harder with depth), the False King (a scaled, gold-painted, crowned boss mummy that splits into reflections) and props from the `keep-v1` Blender kit (`docs/art/ENVKIT_KEEP_V1.md`). Test: `python3 tests/liarskeep-smoke/run.py Shardfall_vX.html`.
- `src/giltmaw.js` — Gilt Maw (tier 4), the serpent-swallowed treasury above Vespar: three levels added to `LEVELS` after Liar's Keep's (south-east sea pockets), halls and passages from its own seeded stream, trapped chests, hoard piles that pay gold, wake serpents and curse the greedy (`GM_GREED`), rock faces that roll from `SF.DUNGEON_ORE` gm1–gm3, creatures by level (harder with depth), the Gilded Wyrm (a scaled, gold-painted boss giant serpent that calls its brood) and props from the `keep-v1` Blender kit. Test: `python3 tests/giltmaw-smoke/run.py Shardfall_vX.html`.
- `src/storeys.js` — two-storey buildings (Building shapes Stage 4): upper floors as sealed sea pockets linked by stairs, drawn over their buildings a storey up; `STOREY_PLAN` names the buildings. Test: `python3 tests/storeys-smoke/run.py Shardfall_vX.html`.
- `src/paperdoll-art.js` — painted gear layers for the paper doll (generated: `python3 tools/art-pipeline/build_paperdoll_gear.py --embed` from `assets/art/creation/paperdoll-v1/gear/`).
- `src/paperdoll.js` — the painted paper doll: the creation portrait dressed in worn gear (Character window) and the read-only paper doll of another player or NPC (double-click).
- `src/creation-ui.js` — the title screen and the four-step character creator (identity and appearance, profession, stats and skills, town and review) with the live portrait and world-sprite preview; it starts the game loop.
- `src/equipment-ui.js` — the equipment UI: paper doll window, backpack (search, sorts, filters, split and merge, virtualized grid), item tooltips with comparison, drag and drop, context menu, the Armor crafting category.
- `src/hud-ui.js` — the HUD UI (v0.29): the delayed item tooltip, the item information popup with actions and drop confirmation, one popup manager (Escape order, outside taps never reach the world) and the compact target frame with its retention rules (`TARGET_RETAIN`).
- `src/online.js` — online play in the game (Server Foundation v1): Play Online on the title screen, sign in / register / password reset / Google and Apple when the server offers them, the online roster (the existing creator, submitted to the server), account settings and the alpha presence lobby. Never touches the offline save.
- `shared/chat.js` — overhead chat rules (`SF_CHAT`, pure, v0.59, shared by the game and the server): the sanitiser, line length (100), hearing range (18 tiles), how long a line shows, word wrap, and the per-speaker rate limit (burst 3, one more every 2 s, repeats dropped). The input and bubbles are `chat*` in `src/game.js`; the server side is `Gateway.say` in `server/src/realtime/gateway.ts`.
- `shared/protocol.js` — the realtime protocol (`SF_PROTOCOL`), one file shared by the server and the game build.
- `shared/collision.js`, `shared/movement.js` — the game's walkable-ground rules and its 50 ms walking step as pure modules, shared by the server (authoritative) and the online client (prediction). `tools/export-world.py` exports the generated world for the server (`server/data/`) and proves the collision equal to the game's.
- `server/src/world/roadlife.ts` — Living world part 2 online: the same bards, criers and encounters as offline from the exported roads and grid (`server/data/townsfolk.json` `roadlife`), hosted by the townsfolk; news from `World.event`, guild wars and murder reports. Encounter beasts are `passing` creatures, never saved.
- `server/src/world/creatures.ts` — Server Creatures v1: the realm's creature population (spawning, world clock, idle life, senses, flee, stalk, tiers) on the shared collision and `src/world.js` (SIM); `server/data/population.json` and `server/data/ground.bin.gz` are exported from the build by `tools/export-world.py`. Docs: `docs/server/CREATURES.md`.
- `server/src/world/combat.ts` — Server Combat v1: one swing or creature blow on the game's rules (hit chance, damage, armour regions, parry, learning). Docs: `docs/server/COMBAT.md`.
- `server/src/world/items.ts` — Server Items v1: the characters' items on the server (shared `SF.EQ` commands), remains (creature loot, bodies, piles), wear and arrows. Docs: `docs/server/ITEMS.md`.
- `server/src/world/economy.ts` — Server Economy v1: the offline game's bankers and shopkeepers at their posts online, buying and selling at the build's prices and the bank, on the shared rules; since v0.52 also the teachers and their lessons (Server Trainers v1, `docs/server/TRAINERS.md`); `server/data/economy.json` is exported from the build by `tools/export-world.py`. Docs: `docs/server/ECONOMY.md`.
- `server/src/world/living.ts`, `server/src/world/store.ts` — Server Living World step 1: realms made when the server starts, the 5 s world pulse, and the world's own state (`core`, `population`) saved to and restored from `game.world_state` under one writer per realm. Design and build order: `docs/server/LIVING_WORLD.md`.
- `shared/game-rules-adapter.js` — loads the pure rules modules (`src/rules.js` … `src/creation.js`) for the server, so creation is validated and the starter kit generated by the same code as offline.
- `server/` — the game server (Node 22, TypeScript, Fastify, WebSocket, PostgreSQL, Supabase Auth): `server/src` (auth, accounts, characters, realtime, world tick, db), `server/dev` (docker compose: PostgreSQL + Supabase Auth + Mailpit), `server/Dockerfile`. `package.json` holds its scripts (`npm run dev`, `migrate`, `typecheck`, `test`). Docs: `docs/server/`.
- `supabase/migrations/` — the online database schema (schema `game`), applied by the Supabase CLI or `npm run migrate`.
- `src/tail.html` — closes the game script block and the page.
- `tools/art-pipeline/build_hero3d.py` — the 3D player sprites end to end (configs/hero3d_v1.json: bodies, outfits, clips, game weapons): master → fit → clean hands → weapons → render → pack → `src/hero3d-art.js`. Sheets: `assets/art/blender/hero3d/v1.0.0/`.
- `build.sh` — joins the parts into the game: `./build.sh 0.109` → `Shardfall_v0.113.html` (web build, about 11 MB); `./build.sh 0.109 --offline` → `Shardfall_v0.86_offline.html` (22 MB, every sound inside, not committed). Needs `python3`.
- `Shardfall_v0.113.html` — the current built game.
- `src/gear.js` — equipment appearance (`SF.GEAR`, pure, no DOM): one description of what a character looks like in its equipment, shared by the paper doll, the world sprite, NPCs and corpses: each piece's material channels (metal, wood, hide, cloth) from `SF.matOf` and `EQ.matColor`, stud metal, blade and handle, the occlusion rules (helmets and hair, two-handed weapons and the off hand), a stable appearance key, corpse snapshots, NPC presets and the clip → rig animation map.
- `src/human-rig.js` — the layered human rig (`HUMAN_RIG`, pure): the classic-humans-v2 body with the layered-armor-v1 armor painter, 112×100 cells, 8 directions, 29 animations, both bodies; builds draw lists that `src/gear-render.js` paints.
- `src/equipment-art.js` — Medieval Equipment Art v1 pieces and material masks, embedded (generated: `python3 tools/embed_equipment_art.py > src/equipment-art.js` reads `asset-packs/medieval-equipment-art-v1/Shardfall_Medieval_Equipment_Art_v1.zip`; needs Pillow).
- `src/gear-render.js` — the layered equipment renderer: the fitted paper doll with the painted pieces, per-channel recolouring through the masks, world strips from the rig, NPCs, corpses, caches, and the "New art" switch (off by default; `?gear=new` / `?gear=old`).
- `src/ui-shell.js` — the v0.64 window shell: one window order and focus, placement and per-window position memory, UI scale, the compact menu, Escape order, the Character window entry points. `src/keys.js` — desktop key bindings (C B L P K M O E F and your own keys for spells and abilities, stored per character on this device).
- `tools/sprites3d/` — the 3D → sprite pipeline (v1.0.0): `sf_render.py` renders a rigged Blender character and each armour piece as separate layers with material masks, in 8 directions; `sf_pack.py` packs and checks them into the 128×128 / anchor (64, 106) contract. How-to: `tools/sprites3d/README.md`; tests: `python3 tools/sprites3d/test_pack.py`.
- `tools/art-pipeline/` — art production in front of `tools/sprites3d/`: recovering Ludo generations with checksums (`ludo_recover.py`), GLB inspection, the Ludo ↔ Mixamo bone map, the Blender import of a Ludo base (`blender/import_ludo_base.py`), the male layer configs, candidate Ludo presets for the 29 rig animations, packing Ludo directional sheets (monsters) and dry-run credit pricing with a zero-budget guard (`ludo_cost.py`). How-to: `tools/art-pipeline/README.md`; tests: `python3 tools/art-pipeline/test_art_pipeline.py`; stage 1 report: `docs/art/ART_PRODUCTION_STAGE1.md`.
- `assets/art/ludo/hero-male/v1.0.0/` — the male Hero base model recovered from Ludo (rigged GLB, textures, concept, snapshots, 8 walk sheets, a free painted-style preview), with `manifest.json` checksums. Not used by the game yet.
- `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md` — what art is still missing for world sprites, the paper doll, icons and NPC outfits, in priority order.
- `docs/archive/superseded-renderers/` — docs, manifests and screenshots from the renderers v0.33 did not keep (#35, #36, #37, #39's rig, #40).
- `docs/equipment/RENDERING.md` — how equipment is drawn, the material channels, occlusion, caches, the review flag and the art still missing.
- `.github/workflows/pages.yml` — publishes the newest build to GitHub Pages as `index.html`, with the audio beside it.
- `docs/WORLD_SIMULATION_MASTER.md` — the Living World master roadmap (the full specification). `docs/WORLD_SIMULATION_PROGRESS.md` — what is built, phase by phase, the audit matrix, asset gaps and the next task.
- `docs/design/character-creation-v2.md` — the creation spec; `docs/design/character-creation-v2-status.md` — what v0.30 built, the decisions where the stat and skill designs disagreed, tuning, tests and the missing character art (`assets/character/missing-character-art.json`).
- `docs/Shardfall_Audio.md` — what plays when, the audio pipeline and sound-release versioning.
- `docs/Shardfall_Crafting_Guide.md` — the crafting design guide the build follows.
- `docs/equipment/STATUS.md` — equipment, paper doll, inventory and armor: the model, slots, families, materials, weight, UI, save conversion, approximations.
- `assets/equipment-icons/missing-icons.json` — the 101 icons the equipment pieces, new materials and the V1.1 weapons still need (ids, file names, 64×64, descriptions).
- `docs/skills/T2A_SKILL_PARITY_v1.md` — the skill audit and brief. `docs/skills/STATUS.md` — all 49 skills: state, mechanics, road to 100.0, deviations, migration, tests, gaps.
- `docs/combat/STATUS.md` — combat and First Aid: the rules, the weapon table, the save migration, sources and every approximation.
- `docs/bestiary/` — Bestiary 2.0: the UO creature catalogue (`catalogue.json`, generated by `tools/bestiary/build_catalogue.py`), coverage, the audit of every creature, the costed art manifest and dated source snapshots. `src/bestiary2.js` adds the batch-1 creatures. Brief: `docs/art/BESTIARY_V2_PRODUCTION_PLAN.md`.
- `docs/combat/WEAPON_SYSTEM_V1_1.md` — the Weapon System V1.1 spec (49 weapons, 15 automatic procs). `WEAPON_V1_1_AUDIT.md` (ID reconciliation and the roster as built), `WEAPON_V1_1_BALANCE.md` (final numbers and every deviation), `WEAPON_V1_1_SIMULATION.md` (1,000 seeded encounters per weapon and scenario), `WEAPON_V1_1_MIGRATION.md` (save v10), `WEAPON_V1_1_ART.md` (art still missing).
- `src/procs.js` — `SF.PROC` (pure): the automatic weapon procs (chance, cooldowns, effects, crowd-control diminishing returns, cooldown save/load) and the seeded duel simulator the balance tools use.
- `tools/combat/` — `weapon_sim.js` (the seeded balance simulation: `node tools/combat/weapon_sim.js Shardfall_v0.113.html 1000 --md docs/combat/WEAPON_V1_1_SIMULATION.md`), `roster_md.js` (the roster table), `load.js` (loads the rules from a build).
- `docs/magery/` — the Magery kit: brief (`Magery_Brief.txt`), illustrated book (`Shardfall_Spellbook.html`, `Spellbook.md`), `spells.json`, reference math, and `STATUS.md` (what is in, what differs, what is left).
- `tests/rules.test.js` — deterministic rules tests: `node tests/rules.test.js Shardfall_v0.113.html`
- `tests/equipment.test.js` — equipment rules tests (slots, layering, carrying capacity, Mithril, exceptional, two-handed, requirements, encumbrance, crafting variants, durability, repair risk, atomic rollback, split/merge, death, migration): `node tests/equipment.test.js Shardfall_v0.113.html`
- `tests/equipment-smoke/run.py` — paper doll in Chrome (C key, double-click, mouse and touch drag, drop validation, two-handed, context menu, tooltips and comparison, search/sort/filter, split/merge, 600 stacks, encumbrance and recovery, region mitigation, broken armor, meditation, window drag, Armor crafting, vendors, save/reload, v6 → v7 migration, phone): `python3 tests/equipment-smoke/run.py Shardfall_v0.113.html`
- `tests/creation.test.js` — character creation rules (every template, budgets, duplicates and aliases, names, appearance, kits, towns): `node tests/creation.test.js Shardfall_v0.113.html`
- `tests/stats.test.js` — attribute locks and the stat gains (raise / hold / lower, the 225 cap transfer from a Lower stat, the natural store): `node tests/stats.test.js Shardfall_v0.113.html`
- `tests/creation-smoke/run.py` — the creator in Chrome on desktop and three phone sizes, every template and town, first fights, casting, mining and smithing, natural gains, Continue, Replace, old v7 saves: `python3 tests/creation-smoke/run.py Shardfall_v0.113.html`
- `tests/magery.test.js` — Magery rules tests: `node tests/magery.test.js Shardfall_v0.113.html`
- `tests/combat.test.js` — combat and First Aid rules tests: `node tests/combat.test.js Shardfall_v0.113.html`
- `tests/procs.test.js` — Weapon System V1.1: 49 weapons and procs, damage types, metals, proc chance and cooldowns, swap and logout exploits, no recursion, crowd-control resistance, boss immunity, the v10 migration and a reduced seeded balance check: `node tests/procs.test.js Shardfall_v0.113.html`
- `tests/magery-smoke/run.py` — in-browser Magery scenarios, including classic precasting (`precast.js`: a spell held 30 s while the weapon keeps swinging, release right after a hit, Esc lets only the spell go, the phone's held-spell button) (Playwright + Chrome): `python3 tests/magery-smoke/run.py Shardfall_v0.113.html`
- `tests/combat-smoke/run.py` — in-browser combat, archery, First Aid, war mode, reload, old-save and phone play-test scenarios: `python3 tests/combat-smoke/run.py Shardfall_v0.113.html` (screenshots in `$COMBAT_SHOTS`, default `/tmp/combat-shots`)
- `tests/backpack-smoke/run.py` — in-browser backpack checks (saved character, three sorts, desktop hover, phone tap, actions after sorting): `python3 tests/backpack-smoke/run.py Shardfall_v0.113.html`
- `tests/backpack-smoke/panels.py` — the seven v1.0.1 icons everywhere items are listed (backpack tile, tooltip and tap card, Character, vendor buy and sell, loot, bank, crafting rows and inputs), weapon profiles unchanged, the wick still lights the Shore Beacon; desktop and two landscape phones: `python3 tests/backpack-smoke/panels.py Shardfall_v0.113.html`
- `tests/backpack-smoke/icons.py` — backpack icon checks (all 162 ids resolve, slot / tooltip / tap card use the same tile, stack counts readable after every sort, desktop and two landscape phones): `python3 tests/backpack-smoke/icons.py Shardfall_v0.113.html`
- `tests/ui-smoke/run.py` — the v0.29 inventory and target-frame checks in Chrome (no grid movement or scroll jump at the bottom of a 300-stack pack, 300 ms tooltip on screen, popup lines and actions, compare, equip, split, drop confirmation, Escape and outside taps, rapid inspection, listener count; frame hidden by default, size and position, 44 px close, pass-through body, monster / NPC / deposit / tree / corpse / ally, retention with hysteresis, despawn, kill, removed resource, travel, closing during combat, no idle rebuilds, save and reload; two landscape phones): `python3 tests/ui-smoke/run.py Shardfall_v0.113.html [chrome] [screenshot-dir]`
- `tests/ambience-smoke/run.py` — generated ambience and moods: beds by place and hour, moods, danger layer, volume sliders (Playwright): `python3 tests/ambience-smoke/run.py "$PWD/Shardfall_v0.113.html"`
- `tests/sfx-smoke/run.py` — browser checks for sound, music, doors and footsteps (Playwright + Chrome; serves the web build on a local port): `python3 tests/sfx-smoke/run.py "$PWD/Shardfall_v0.113.html"`
- `tests/anniabreen-smoke/run.py` — Anniabreen walk-through (Playwright + Chrome): a scripted walker drives the joystick through the real update loop and times the routes; mine/smelt/bank, ferries, boats, moongates, doors, touch and mouse over a bridge, reload, save migration, phone map: `python3 tests/anniabreen-smoke/run.py Shardfall_v0.113.html [--shots DIR]`
- `tests/bestiary2.test.js` — Bestiary 2.0 data checks (catalogue shape and provenance, batch-1 reference numbers match the catalogue): `node tests/bestiary2.test.js Shardfall_v0.113.html`
- `tests/bestiary2-smoke/run.py` — the batch-1 creatures in the running game (derivation, recoloured sheets, spawners, passive wildlife, fights, spells, corpses; optional lineup screenshot): `python3 tests/bestiary2-smoke/run.py Shardfall_v0.113.html [chrome] [shots]`
- `tests/bestiary-smoke/run.py` — bestiary checks for all 17 sheets, layout creatures by their own columns (geometry of every cell: alpha, no spill, feet on the pivot, real movement; sheets load and draw pixel-exact; 8 facings; walk / wind-up / impact / recover against the player; deer and hares fleeing and striking as pets; fallback to procedural art while a sheet decodes; a phone draw-cost check at 4x CPU slowdown; preview screenshots when the pack is extracted): `python3 tests/bestiary-smoke/run.py Shardfall_v0.113.html [chrome] [screenshot-dir]`
- `tests/inventory.test.js` — inventory conservation regressions (quantities, same-container moves, staged drops, audit and repair of duplicates): `node tests/inventory.test.js Shardfall_v0.113.html`
- `tests/stability-smoke/run.py` — save and reload in Chrome, phone and desktop: dropped piles, opened chests, spell preparation, poison, death, units conserved; damaged, truncated, future and broken saves, restore and export, two tabs, full storage: `python3 tests/stability-smoke/run.py Shardfall_v0.113.html`
- `tests/stability-smoke/fixes.py` — v0.61.3 regressions in Chrome (and SF-QA-010 potion cooldowns through a reload): an old tab cannot delete the current character, a load that fails in boot keeps the last good save (Restore, Export), dug treasure chests through a reload, offline teachers' Learn buttons, Tobin's cargo through a reload, an adventurer's two bodies, Eat on the chosen stack, the Sell tab's offer equals the payout: `python3 tests/stability-smoke/fixes.py Shardfall_v0.113.html`
- `tests/stability-smoke/audit068.py` — regressions in Chrome for both v0.68 audits: Halberd openings per attacker and defender, the Bellkeeper's blast and a provoked creature, pets rooted, slowed and poisoned (Veterinary, a lethal tick), pets and the Sunken Bell stairs, a rebound map key, held Tab and the key help, crafting odds, inscription mana, Remove Trap through both controls, snare kits, vendor weight after payment: `python3 tests/stability-smoke/audit068.py Shardfall_v0.113.html`
- `tests/stability-smoke/durability.py` — v0.33.1 save durability in Chrome: creating a character while storage refuses writes or is blocked (the Not saved notice, Export, Retry; a replaced save is never lost), stale tabs never recreating a character deleted, replaced or cleared in another tab (also with a missed storage event), pets told to Stay waiting where they were left through a reload with their actor id, owner and loyalty, and older saves migrating: `python3 tests/stability-smoke/durability.py Shardfall_v0.113.html`
- `tests/check-build.py` — every script compiles, the committed build equals `./build.sh` output, audio, music and art manifests are complete: `python3 tests/check-build.py Shardfall_v0.113.html`
- `tests/soak/run.py` — long-duration world simulation (default 3 game days, save and reload half way): step and draw times, heap, actors, path queue, logs, audio caches, errors and failed asset requests: `python3 tests/soak/run.py Shardfall_v0.113.html [--days 3]`. CI runs one game day on every push (blocking on errors and growth; times are diagnostics in the uploaded report). Since v0.43 also the long-running world checks: no species dies out or explodes, gold does not run away, no adventurer stuck, nobody dead past their time, bounded law records and events, remains through the reload.
- `tests/persist.test.js` — Living World phase 6 pure rules: tier radii, hysteresis and B-tier staggering; the saved creature rows (format, round trip, every kind of bad row dropped, never a duplicate): `node tests/persist.test.js Shardfall_v0.113.html`
- `tests/adventurers.test.js` — Living World phase 5 step 3 pure rules: the adventurer roster and archetypes on the real skill registry, what to do next, which creature, which spell, what to buy, the resurrection policies: `node tests/adventurers.test.js Shardfall_v0.113.html`
- `tests/npcdeath.test.js` — Living World phase 5 step 4 pure rules: who comes back and when, the purse, saved bodies (no duplicates, unknown owners or items, expired bodies), the outlaws' archetypes, whom a cutthroat preys on and which body a thief robs: `node tests/npcdeath.test.js Shardfall_v0.113.html`
- `tests/ambush.test.js` — Living World phase 7 step 1 pure rules: the ambush point (nearest the camp, never inside a town's jurisdiction), when a camp raids, when the party calls it off, when the merchant abandons his cart, how the plunder is shared, the saved raid state (unknown members, duplicates, bad items, a lost carrier's goods kept): `node tests/ambush.test.js Shardfall_v0.113.html`
- `tests/perf/phone.py` — phone performance profile (phone screens at pixel ratio 3, CPU slowed 4× and 6×, Quay and Vespar, noon and night, tiers on and off): step, draw, frame rate, actors per tier, heap. A measurement, not a CI check: `python3 tests/perf/phone.py Shardfall_v0.113.html [--quick]`
- `tests/world.test.js` — world simulation core tests: `node tests/world.test.js Shardfall_v0.113.html`
- `tests/world-smoke/run.py` — Living World checks in the built game: phase 1 (actor ids, controllers, shared damage, death once, bounded events, save/load identity, v4 → v5 migration, seeded determinism), then `phase2.py` (clock, light, travel graph, journeys by road, boat, moongate and stairs, doors, stuck recovery, search budget, live step rate, developer panel) and `expansion.py` (towns unchanged tile for tile, sites and camps, causeway and islands, long journeys, v0.22 → v0.23 save migration) and `phase3.py` (species profiles and factions, regional populations, predator and prey, creature-against-creature fights, timid wildlife, perception at night and in hiding, graveyards rising at night, persistent camps through a reload, packs, pursuit limits, camp patrols, the spatial index, and a seeded three-day run) and `phase5.py` (fighting profiles, creatures targeting townsfolk only outside protected ground, guards stepping in and returning to patrol, knock-down once and getting up, your blows reach townsfolk, health and knock-downs through a reload, a seeded day of fights) and `phase5_law.py` (notoriety, the two-press warning, unlawful aggression and the criminal flag, witnesses, guards fighting you and letting you go, self-defence, theft, refusals, murder reports and red, a murderer attacked on sight, a reload, creatures are no crime, the ghost report) and `phase4.py` (homes, workplaces and schedules, a full accelerated day, shop hours, miners on real rock faces, guard patrols and the night watch, the travelling merchant, fear of creatures, crowds spreading out, resuming the day after a reload) and `phase5_adv.py` (NPC adventurers: the roster, hunting, First Aid and draughts, NPC Magery and its interruption, flight, town errands, death, the ghost and the body reclaimed with nothing duplicated, a lost body re-kitted, the law, save and reload, older saves, the replace and none policies, `?adv=off`, tiers) and `phase5_death.py` (NPC death: once, a body with real items and a purse, murder reports, looting crimes with Take and Take all, the return home unseen, the 'none' policy, the dead and their bodies through a reload, older saves; the outlaws: the cutthroat's prey and murders, the cutpurse's robbery, guards against grey and red outlaws, adventurers fighting back, lawful attacks on outlaws, preying on you and the murder report, `?crim=off`, a long run with tiers on) and `phase6.py` (simulation tiers by distance and screen size, busy and fixed actors, distant creatures holding, townsfolk following their day out of range, no duplicate or lost actor across the world, the population through a reload with ids, packs and camps, bad save rows dropped, older saves, cost with and without tiers; phases 3–5 run with `?tiers=off`) and `phase6b.py` (creature remains through a reload with the same loot, carving state and time left, bad rows dropped, older saves; the merchant's cargo saved, on his body and sold on arrival; the phone back-buffer budget at pixel ratios 2 and 3, `?bb=full`, the desktop unchanged) and `leash.py` (v0.43.1: a creature heading home turns and fights when attacked, hit or miss; it heals only when nobody is fighting it; it walks home slower than you walk; it gets round trees; a fleeing, wounded hound chased at a walk dies) and `phase7.py` (merchant ambushes: Brigand's Rest and the ambush point outside both jurisdictions, Hale beside Tobin all the way and Tobin waiting for him, raids only when the cart sets out and never too early or too few, the party hidden in wait and rising on Tobin, Hale fighting, the cart abandoned and carried off with the same uids, the goods through a save and reload and in a killed raider's remains, Tobin going back for goods left on the road, adventurers answering the cry, a raid far from the player with tiers on, older and broken saves, `?amb=off`): `python3 tests/world-smoke/run.py Shardfall_v0.113.html`
- `tests/skills.test.js` — the skill system (registry, migration, gains, stats, creation, trainers, per-skill rules, every skill's road to 100.0; also runs `skills-gain.test.js` and `skills-mech.test.js`): `node tests/skills.test.js Shardfall_v0.113.html`
- `tests/skills-smoke/run.py` — skills in Chrome: creation, the Skills page, trainers, stat gain, a real v0.28.1 save migrating (required: the v0.28.1 build is read from the pinned commit `b362b46b440634b797b49f65d8ec07ca1acbede7`, fetched when missing; without it the check fails, it never skips), 30 skill scenarios (`scenarios.js`): `python3 tests/skills-smoke/run.py Shardfall_v0.113.html [chrome] [Shardfall_v0.28.1.html]`
- `tests/gear.test.js` — equipment appearance and rig tests (every item and weapon resolves, independent material channels, studs, blade/handle, two-handed off hand in all 29 animations × 8 directions, helmet hair, corpse snapshots, NPC presets, clip mapping): `node tests/gear.test.js Shardfall_v0.113.html`
- `tests/gear-smoke/run.py` — the layered renderer in Chrome (flag off leaves the previous renderer untouched; seven armor sets on both bodies through the real equip command; immediate doll and world updates; 8 directions × idle, walk, run, attack, casting; death, corpse and reload; persistence; NPCs, Wren and 70 actors with timings; backpack icons; phone): `python3 tests/gear-smoke/run.py Shardfall_v0.113.html [chrome] [--shots DIR]` (contact sheets and screenshots in `$GEAR_SHOTS`, default `/tmp/gear-shots`)
- `tests/wardrobe.test.js` — the NPC wardrobe (data validation, determinism, regional uniforms, real equipment untouched, every piece resolves in SF.GEAR): `node tests/wardrobe.test.js Shardfall_v0.113.html`
- `tests/server/save-order.test.ts` — save ordering and durable progression (SF-QA-018, SF-QA-023): a character read only after its own saves, failed saves retried after it left and at shutdown, a lesson's gold and skill in one transaction.
- `tests/server/` — server suites (`npm run test:unit` needs nothing; `npm run test:server` needs `server/dev/docker-compose.yml`): protocol, rules adapter and crypto units; accounts and sessions (register, email verification, login, logout, reset, expired / revoked sessions, CSRF, origins, rate limits, Google/Apple plumbing, export, deletion); characters (server-side validation, starter kit, forged values, names and slots under concurrency, ownership, delete / restore / purge); realtime (authenticated upgrade, two accounts' presence, takeover, reconnect, limits, refusing client-authoritative messages).
- `tests/e2e/online_flow.py` — two accounts in Chrome (desktop and an iPhone-sized touch browser): register, confirm by email, create with the creator, meet in the lobby, sign out; the offline save is byte-identical afterwards: `python3 tests/e2e/online_flow.py`
- `tests/e2e/network_flow.py` — a desktop and a phone player against the real stack, the phone behind a bad network (a proxy in the script: 100/200/400 ms latency, a silent network switch, offline/online, short and long background): correct resume, each player seen once, a gold drop applied exactly once: `python3 tests/e2e/network_flow.py` (`E2E_WEBKIT=1` for the iPhone 13 profile in WebKit)
- `tests/gm-smoke/run.py` — Game Master in Chrome, desktop and phone: a wrong password refused, a test hash accepted, the shipped hash is a hash; every creature, role and item in the menu, armor by family; spawning mobs and NPCs and removing them; a whole valorite platemail set; 100 bandages by search; all skills to 100 and one to any value; stats within the cap; god mode, unseen, heal, gold, teleport; the save holds no GM flags and reloads: `python3 tests/gm-smoke/run.py Shardfall_v0.113.html [chrome] [--shots DIR]`
- `tests/server/gm.test.ts`, `tests/server/unit/gm.test.ts` — Game Master on the server: hashing and config, sign-in needs a session and the password (CSRF, audit, never logged), the allow-list, rate limit, elevation ending with the session, GM tools and a player refused.
- `tests/server/suspicions.test.ts`, `tests/server/unit/suspicion-watch.test.ts` — the suspicious-activity log (PL-03-06): every signal flags once at its limit, net gold, hashed addresses, the limits from the host secret, moderators review and observers read, audit, metrics carry counts only.
- `tests/server/sanctions.test.ts` — bans, suspensions and mutes (PL-11-01) and GM two-factor (PL-11-02) against the real server and local Supabase Auth: speech and board posts refused, the player in the world removed with the reason, sign-in refused, admin-only bans, lifting, audit rows, a restart, the GM sign-in stepped up to aal2 with a TOTP code, fail closed.
- `tests/abeerdoom-smoke/run.py` — Abeerdoom in Chrome: the plan as built, the Crownlands added without moving old towns, every interior, door and anchor reachable on foot, bridges with no water walking, the five timed walks, a deposit at West Bank withdrawn at East Bank after a reload (one copy), Lord Scottish's audience, keepers and guards, old saves in place, drawing cost against Mynoc: `python3 tests/abeerdoom-smoke/run.py Shardfall_v0.113.html`.
- `tests/chat-smoke/run.py` — overhead chat in Chrome: Enter opens the one-line input, typing never moves or acts, Enter says it over your head, Escape cancels, expiry, burst limit, 100-character cut, a server line over the right character, the phone Say button: `python3 tests/chat-smoke/run.py Shardfall_v0.113.html`
- `tests/loot-smoke/run.py` — loot and carving guards in Chrome (ghost, stale window, pending open, expired body, reclaim, ghost HUD body), and through `steal_persist.py` stolen creature loot across save and reload (SF-QA-024): `python3 tests/loot-smoke/run.py Shardfall_v0.113.html`
- `tests/cemetery-smoke/run.py` — the town cemeteries in Chrome (one per starting town, outside and near the guard zone, fence and one gate, graves, kit sprites, the walk back to town, day and night spawns, the rare lich, first loot, the ghoul): `python3 tests/cemetery-smoke/run.py Shardfall_v0.84.html`
- `tests/world-smoke/roadwalkers.py` — the road's passers-by walk round fences and walls to the shrine (Abeerdoom's cemetery, rings round Mynoc and Abeerdoom) and the navigator's journey rules: `python3 tests/world-smoke/roadwalkers.py Shardfall_vX.html`
- `tests/world-smoke/crowdwalk.py` — walkers step round each other (pilgrims and creatures meeting head on), a crowd stays cheap, and passers-by north of Brackenwold go to a town on their own land (or by ferry to the island).
- `tests/world-smoke/chasepath.py` — a creature chases round a fence (a skeleton in Mynoc Cemetery comes out of the gate to you), straight on open ground, and gives up a quarry inside a town it may not enter.
- `tests/server/unit/roadlife.test.ts`, `tests/world-smoke/roadlife.py` — Living world part 2: exported roads standable, bards on the clock, criers only call with listeners and carry real news, encounters by danger and starter rule, nothing saved, leaving unseen, offline and online the same.
- `tests/server/unit/chat.test.ts` — the chat rules and the `say` protocol message; `tests/server/realtime.test.ts` covers delivery by range and limits.
- `tests/server/unit/backup.test.ts`, `tests/server/backup.test.ts` — MP-09-03 backups: a live backup is one snapshot, restored into an empty database identical to its manifest, the server boots on it with a balanced audit; damaged, unfinished, newer-server and non-empty-target cases refused (`docs/server/BACKUPS.md`). Needs `pg_dump` / `pg_restore` at least the server's major version.
- `tests/server/unit/living.test.ts`, `tests/server/living.test.ts` — Server Living World step 1: a realm alive with nobody online, the population through a restart (ids, places, spawner timers, time away, dice), settling, rejected rows, an unreadable database, epoch fencing; the second file runs it on PostgreSQL without a single client.
- `tests/housing.test.js` — player housing's pure rules (`shared/housing.js`, MP-08h-01): plans, placement against the exported mask, roles and lists, secure access, the weekly upkeep, unpaid stages, the visit clock and the fall: `node tests/housing.test.js`
- `tests/hearthwake-smoke/run.py` — the Hearthwake winter event in Chrome: forced on, a lit fir and lanterns by every town shrine on free tiles, snow on town ground only, the Options switch, Maud Ashgrove's three errands in order and the keepsake once, forced off, the GM menu's mode kept out of the save, taken work finished after the feast: `python3 tests/hearthwake-smoke/run.py Shardfall_v0.256.html [chrome] [--shots DIR]`
- `tests/ships.test.js` — player ships' pure rules (`shared/ships.js`): kinds, geometry, the sea and pockets, placement, sailing, "one" orders, turning with people aboard, spoken orders, wear, the saved shape: `node tests/ships.test.js`
- `tests/ships-smoke/run.py` — player ships in Chrome: the shipwright's deeds, placing by the Abeerdoom quay with two keys, boarding and the deck's edges, the tillerman's orders and carrying you, only the key holder commands, the hold, a save made aboard, going ashore, dry dock, sinking, the helm bar: `python3 tests/ships-smoke/run.py Shardfall_v0.254.html`
- `tests/world-smoke/trade_goods.py` — trade goods offline in Chrome: one home keeper, the shop panel, a town's falling pay as it is flooded, the plain buy-back at home, demand saved, loaded and recovering.
- `tests/server/unit/towntrade.test.ts` — town price gaps (SBX-5, `shared/towntrade.js`) and trade goods (routes, bounds, the bot farm): the table's bounds, no shop-to-shop loop for any good of any shop in any town, the gaps at real counters, a hauler bounded by the purse (in `npm run test:unit`)
- `tests/greenhand.test.js` — the Greenhand standing's pure rules (`shared/greenhand.js`): 5 hours, revoking twice, no help for greys and reds, damaged records are veterans, the harm and loot rules: `node tests/greenhand.test.js`
- `tests/greenhand-smoke/run.py` — the Greenhand standing in Chrome: green name, a hostile creature holds back until struck, death keeps the belongings and carries the ghost, another's kill waits two minutes, no attacking the innocent, renouncing, the time running out, reload, old saves are veterans: `python3 tests/greenhand-smoke/run.py Shardfall_v0.253.html`
- `tests/nameplate-smoke/run.py` — overhead names in Chrome: every drawn actor named with nothing selected, measured heights (rat, person, troll, boss), notoriety, hostility and ownership colours and tags, zoom, six overlapping rats, deterministic layout, selection, hidden / invisible / not drawn, ghost, Menu → Names, phone portrait and landscape, save and reload: `python3 tests/nameplate-smoke/run.py Shardfall_v0.113.html [chrome] [screenshot-dir]`
- `tests/controls-smoke/run.py` — v0.82 movement and targeting in Chrome: the one world speed constant (walk 4.1, run 5.3 tiles a second, shared with the online step), sprint drain 5 a second, holding the right mouse button walks toward the pointer (Shift runs, the pointer steers, release stops, no browser menu over the world, no drift on your own feet), keyboard walking, left click still selects, and the red outline on the creature you attack (a selected one keeps its ring only; name height still measured): `python3 tests/controls-smoke/run.py Shardfall_v0.113.html`
- `tests/gm-smoke/clips.py` — gear graphics beyond idle (Stage 6b) in Chrome: every weapon, armour set, clip, direction and body through the real renderer; art gaps graded against `tests/gm-smoke/clips_baseline.json`: `python3 tests/gm-smoke/clips.py Shardfall_v0.131.html [chrome] [--shots DIR] [--update-baseline]`
- `tests/craft-ui-smoke/run.py` — the crafting window (CRAFT-14a) in Chrome: desktop two panes, outcome and odds equal to the rules, tool uses, maker's mark, search over the whole catalogue, favourites, Ready, last made, HUD clear, WASD; landscape and upright phones (one pane, Back); Steam Deck with its controller at Handheld and Normal sizes: `python3 tests/craft-ui-smoke/run.py Shardfall_v0.321.html [chrome] [--shots DIR]`
- `tests/cargo-smoke/run.py` — QA v0.311 P1 in Chrome at 1280×800 and 844×390 touch: a merged load too heavy to lift comes out of a pack horse, a pack mule and an offline sloop's hold in parts (Take field defaulting to what fits), nonsense and stale amounts move nothing, units conserved and ids distinct after every trip, also after save and reload; then stable and dry-dock; the hold in wt; the helm bar hidden over the open hold on a phone: `python3 tests/cargo-smoke/run.py Shardfall_v0.311.html`
- `tests/los-smoke/run.py` — line of sight in Chrome through real mouse, touch and key events at desktop and phone sizes: a held spell (at a creature and at the ground), a bow shot, the Attack button's aim assist and the Q target cycle are refused behind a wall and work in the open, with the wall both placed by the test and a real building wall found in the world: `python3 tests/los-smoke/run.py Shardfall_v0.120.html`

## v0.323 — Pets learn from their fights

- A tamed pet slowly gets better by fighting worthy wild creatures, as in the classic era: fighting, defence, tactics and toughness, each at most once a minute and more slowly near its limit. At most +20 % over its kind; half that until it bonds, so bonded pets keep improving. Characters, other pets, summons, practice creatures and easy prey teach nothing. Offline and online alike (`src/skills.js` `SK.PET_GROW`, design `docs/design/PET_TRAINING.md`).
- Animal Lore shows what a pet has learned; the owner hears "Your boar grows more skilled at fighting." It stays with the pet through saves, restarts, stables, riding, a bonded spirit and a trade. No save migration: one more optional key (`gr`) on the existing pet rows.
- Tests: `tests/server/unit/pet-training.test.ts`, `tests/server/pet-training.test.ts` (gateway, PostgreSQL, restart), pets that grow in `tests/pet-smoke/run.py`. Wiki: Taming → Pets that learn.

## v0.316 — Bank journal rows match what was saved (QA v0.311 P2)

- Online, the economy journal row of a bank move now records the units that actually moved, under the source stack's id, with `into` naming the saved stack that holds them (the same id, the stack it merged into, or a part's new id). Before, a part withdrawn was journaled as the remainder left behind, and a stack merged away (the last unit out, one unit back onto a bank stack) was not journaled at all: 6 of the playtest's 16 operations. Items and gold themselves were always right; net gold of a bank move stays zero.
- Deposit all gold and deposit a worn item are journaled the same way (they recorded no items before).
- `server/src/world/world.ts` (`bankBefore` / `bankMoved`), `ItemMove.into` in `server/src/world/ledger.ts`. Test: `tests/server/bank-journal.test.ts` (the 16 operations, refusals, a failed write's retry, the same key again and after a restart).

## v0.316 — One crafting window with search, favourites and the outcome side by side (CRAFT-14a)

## v0.314 — Lord Scottish's royal armour, and jewellery on the paper doll

Lord Scottish wears his own armour: blackened plate with gilded edges, a crimson cape, a white fur collar and a gold crown (`tools/art-pipeline/blender/make_royal.py`, sheets `outfit_royal`). It is looks only: no item exists, so nobody else can own it. His paper doll (second click on him) is painted too: the armour, cape and crown as their own layers for both bodies, with a gauntleted fist for a held weapon (`gear/<m|f>-{suit-royal,helm-royal_crown,fist-royal}.webp`). Rings, bracelets and necklaces now show in gold on the painted paper doll when armour does not cover them; they are too small to show on the world figure.

## v0.314 — Painted paper doll in game; the creator preview follows hair and skin

## v0.313 — Bowcraft and fletching: shafts, feathers, arrows (CRAFT-10)

- Fletching is a chain now: cut a log into a **bundle of shafts** at a workbench, then a bundle, **10 feathers** and an iron shard make **40 arrows or bolts**. Feathers come from carving harpies (10–20) and every fletcher sells them; Ash's arrow lesson lends ten.
- Arrows stay 1 gold in shops and no shop buys them back, so fletching cannot make gold from NPCs; exceptional arrows are prestige only. Offline and online use the same rules; test `tests/server/unit/fletching.test.ts`; design `docs/design/CRAFTING_BOWCRAFT.md`.

## v0.313 — Player crafting pays over NPC shops (CRAFT-16a)

- Owner calls, 2026-12-16: weapons, armour, clothes and work tools bought from a shop are **Poor, shop-made** (a Poor work tool has 75 uses); plate, chainmail tunics and leggings, helms beyond the bascinet and the great two-handed weapons are no longer sold by any shop.
- A crafted good's list price now follows its materials (`SF.applyRefPrices`, never below the old price): a ringmail tunic 362, a bascinet 302, a knife 24. Shops still pay from the old price and never more than 70 % of what the materials cost a grandmaster, so maps, high-circle scrolls and cooked food no longer make gold at a shop; arrows and bolts are not bought.
- Nothing a player already owns changes. Offline and online use the same rules (`src/pricing.js`); `node tools/crafting/registry.js --gate`; test `tests/server/unit/pricing.test.ts`; design `docs/design/PLAYER_ECONOMY_ARCHITECTURE.md` section 8.

## v0.313 — Dungeon entrances worth finding

## v0.314 — Saves keep up with 100+ players (server, PL-04-08)

The realm saved every character, trade, ground and world change one at a time, so at 100 players on a database one network hop away saves fell a minute behind (`docs/server/LOAD_POPULATION.md`). The save queue is now ordered per key (`server/src/realtime/savequeue.ts`): each character's writes still land in the order they happened, and anything that passes between characters or touches the realm's own rows (the ground, a trade, a vendor, a contract, a house, guilds, the banner war, heralds) goes through the realm's key in order, but unrelated characters save side by side, up to 8 at once. The living world's saves are barriers (they wait for everything before them; everything after waits for them). A write that finds at its turn that it carries more than it was queued for is queued again behind those keys. A repeated item write of a character joins the one still waiting. Shutdown waits for every save as before.

- `tests/server/unit/savequeue.test.ts` — the queue alone: overlap, per-key order with failures, two-key jobs, barriers, lanes, requeue, idle and drain (in `npm run test:unit`).
- `tests/server/save-lanes.test.ts` — on a real database: one character's write stuck in the database does not hold up another's, its own later writes land in order, a world save waits for it, and repeats join the waiting write.

## v0.314 — Dungeon entrances worth finding

The overworld mouths of all six dungeons are now Ludo 3D landmarks rendered through the envkit instead of the old procedural stub: a drowned chapel arch with its bell (Sunken Bell, inside its old ruined enclosure), the masked gatehouse (Liar's Keep), the timber-braced mine adit with its ore cart (Hollowdeep), the golden serpent's jaws (Gilt Maw), the weeping-angel mausoleum (Sorrowstone) and the black dragon-skull gate (Wyrmhold). Each stands behind its stair tile with a collider, so nothing about entering changes. Pieces `en_*` live in the existing kits (`PASS4` in `tools/envkit/kit_blender.py`, GLBs in `assets/art/ludo/dungeons/v4/`, 27 Ludo credits); placement is `DG_ENTRANCE` in `src/frontier.js` and `genBellSite` in `src/game.js`.

## v0.314 — Weapons sit in the hand (re-rendered, the code shift removed)

The weapons that floated beside the body (scimitar, sai, maul, staffs and others) had been rendered against the old Idle, Walk and Run animations. Every weapon sheet is re-rendered in Blender on both bodies against the current ones (`build_hero3d.py`, weapon jobs, `--force`), so the runtime shift (`src/weapon-grip.js`, `tools/art-pipeline/fit_weapon_grip.py`) is gone. Idle weapon frames off the hand are back to the longsword's level (about 12%, grips hidden behind the body).

## v0.314 — Male trousers close at the knee

Art only. A bare band showed at the knee of the male trousers: the hidden body core used for layer stacking has a wide band at the knee that stuck out through the trouser leg and cut a hole in it. The `legs` piece slot no longer uses the core as a holdout (`pieces.no_core_slots` in `hero3d_v1.json`, read by `build_hero3d.py`); every male leg piece was re-rendered. Before/after: `docs/art/knee/`.

## v0.314 — Lunge clips stay inside the sprite cell

Art only. `Thrust1h` and `Polearm` carried the body out of its 128 px cell in every outfit (mostly on the female body). The importer has a new `#stay` flag on a clip (`import_ludo_base.py`): the root keeps its first-frame ground position, the arms still lunge. Both clips use it on both bodies, and every outfit, helmet, shield and piece sheet was re-rendered (`build_hero3d.py --clips Thrust1h,Polearm --force`). Long polearm weapon sheets (spear, pike, lance, staves) still touch the cell edge because the weapon itself is longer than the cell; that needs a bigger cell and is left alone.

## v0.314 — A real bow draw and release

Art only. The archer now plays a proper Ludo-animated draw instead of the old single-pose Bow clip, on both bodies: notch, draw, hold, release, return, with the bow in the left hand (`hand: "L"` in `armor_sets_v1.json`, new `hand` key in `make_armor_set.py`). No limb is drawn in code.

- Clip: three Ludo presets (`bow_notch_quaternius`, `bow_aim_neutral_quaternius`, `bow_shoot_quaternius`, 1.5 credits) in `assets/art/ludo/hero-male-clips/v1.3.0`, played in order by `import_ludo_base.py` (`+` joins files, `file@a:b` keeps seconds a to b). The female body reuses them (same skeleton).
- Re-rendered with `build_hero3d.py --clips Bow --force` on the owner's PC: every outfit, helmet, shield, piece and the bow weapons, both bodies. Before/after: `docs/art/bow/`.

## v0.314 — Your hairstyle and beard on your traveller

The figure in the world wears the hairstyle and beard chosen in the creator, in the chosen colours: long, pageboy, ponytail, receding and mohawk (men), buns and pigtails (women), and mustache, goatee, vandyke, short and long beards. They are grey overlay sheets rendered in Blender for every animation and direction (`tools/art-pipeline/blender/make_hair.py`, jobs `hair_*` and `beard_*` in `build_hero3d.py`) and tinted by the game. Helmets still hide hair; closed helms hide beards too. Robes and other whole outfits keep their rendered hair under the overlay.

## v0.314 — Seated riders on a real-size horse (UOR-5d)

The horse is re-rendered in Blender at real proportions (2.1 m to the ears beside a 1.8 m person, same camera and pixels per metre as the hero sheets, so `artScale` is 1 and nothing is scaled at run time) and replaces the old pony-sized sheet for wild, pet and ridden horses. A mounted player or NPC sits in a riding seat (`tools/art-pipeline/blender/mount_pose.py`, pose JSON in `assets/art/ludo/ride-pose/`): upright, thighs down the horse's sides, knees bent, hands forward. The `Ride` clip is rendered for every outfit, helmet, shield, neck, belt and piece. A second sheet, `horse_over` (the horse rendered with the rider as a holdout), is drawn over the rider, so the far leg is hidden by the horse's body. No new Ludo credits (the existing horse model). The horse has its own walk and gallop cycles (`run` in its layout; `quadruped.run` in `configs/horse_ride.json`), and the rider moves with them frame for frame (`Ride` walk, `RideRun` gallop: leaning forward, up out of the saddle). Held weapons are not drawn while mounted. Pictures: `docs/art/riding/`.

## v0.314 — Painted spell effects

Spells land with pixel-art flipbooks over the existing effects: rolling fire bursts (Fireball, Explosion, Flamestrike, meteor), a forked bolt from the sky (Lightning, Chain Lightning), rising healing light, sharp impact stars (Magic Arrow, Harm, Energy Bolt) and a churning orb for spells in flight. The sheets are made by `tools/art-pipeline/make_vfx.py` (no Ludo) and recoloured with each spell's palette. Presentation only; hits and timers are unchanged.

## v0.314 — Painted paper doll in game; the creator preview follows hair and skin

## v0.313 — Painted paper doll in game; the creator preview follows hair and skin

- **Creator preview:** the small world figure in character creation now follows your hair colour, a bald head and your skin tone (it used to draw one fixed figure with only the shirt tinted). Your own figure in the world gets the same hair, bald and skin look. The 3D sheets have one hairstyle and no beards, so other hairstyles and beards are not in the world figures yet (the creator says so); they need hair and beard renders in Blender on the owner's PC.
- **Painted paper doll:** the Character window shows the creator's painted portrait wearing what you wear: chest, arms, gloves, leggings, boots and gorget of plate, chain, ring, leather, studded, bone and dragon; ten helmets; four shields; all in their material colour (valorite is blue). Weapons hang from the right hand, closed into a fist round the grip: one painting per family (sword, curved sword, dagger, axe, great axe, mace, hammer, polearm, spear, staff, bow, crossbow), the metal in its material colour, sized to the body. The arm stays the suit's own, so the sleeve, gauntlet or bare skin always matches what is worn; the fist is the worn gloves' own (painted per set), or a bare fist in your skin tone. Anything outside those families falls back to the gear art. Under a helmet the head is drawn bald so hair does not poke through. The 3D world figure stays as a small inset. Pieces with no painted layer yet (robes, cloaks, tabards, aprons, jewellery) are listed under the doll as "Not painted yet".
- **Other people's paper dolls:** in peace, double-click (or double-tap) another player, an adventurer or a townsperson to open their paper doll: their painted figure, name and title, and their worn pieces. Online it uses the look and gear the server already sends. Escape or × closes it; it closes when they leave.
- Art: Ludo `editImage` picks of the creation figures (14 suits, 20 helmets, 8 shields, 16 fists) and 12 `createImage` weapon paintings, about 106 credits with retries, owner-approved; `tools/art-pipeline/build_paperdoll_gear.py --embed` cuts them into layers (`assets/art/creation/paperdoll-v1/gear-pack/`, `src/paperdoll-art.js`). No save change.
- `src/paperdoll.js`, test `tests/paperdoll-smoke/run.py` (painted doll per set, valorite colour, every weapon has a held painting and every glove set a fist on both bodies, a townsperson's doll, Escape).

## v0.313 — Every new character starts in Abeerdoom

- The creator has no start-town step any more: its last step is **Review**, which says every traveller begins in Abeerdoom, the royal capital (owner, 2026-12-17). Offline and online.
- Online the server ignores any town a client sends and creates the character in Abeerdoom (`START_TOWN`, default `abeerdoom`; any other value except `chosen` in the test suite refuses to start). Existing characters keep their town and position. No save change.
- Tests: `tests/server/start-town.test.ts` (a sent town is ignored, a missing town is fine, an existing character keeps its town, production refuses `chosen`); `tests/creation-smoke/run.py` (no town choice, the new character is bound to Abeerdoom).

## v0.313 — Server security updates: web framework and WebSocket library (launch PL-05-01)

- `fastify` 5.8.5 → 5.12.10, `ws` 8.21.3 → 8.23.3, `@fastify/static` 8.2.0 → 11.0.0: clears all 3 high and 2 moderate `npm audit --omit=dev` advisories (one is a memory-exhaustion attack on WebSocket servers). Nothing changes for players.
- Fastify 5.12 stopped honouring a bare proxy hop count (`TRUST_PROXY=1`): every player would have shared the proxy's address, so the per-address connection and rate limits would have become realm-wide. `server/src/config/trust-proxy.ts` keeps the hop count but believes forwarded addresses only when the direct peer is a private address (Fly.io's proxy); a client that reaches the server directly is never believed. Tests: `tests/server/unit/trust-proxy.test.ts`, `origin-lock.test.ts`.

## v0.313 — Website fixes from the launch audit (no game change)

Website and wiki only. The launch website audit of 2026-12-16 (branch `qa/launch-website-audit-2026-12-16`,
`docs/audits/LAUNCH_WEBSITE_QA_2026-12-16.md`) found the site pointing search engines at the old development host, an empty
gallery, dead links, a drawer that would not close and internal references in the text.

- One public address, `site/content/site.json` (`https://anniabreen.com/`): canonical links, Open Graph (with image size and
  alt), Twitter cards, structured data (WebSite + VideoGame on home, NewsArticle on dispatches) and both sitemaps come from it;
  `--origin=` builds a preview. `tools/site/root_files.js` writes the root `robots.txt`, a sitemap index and a root 404 page
  (`pages.yml`).
- The screenshot gallery is built from all 45 records of `site/content/screenshots.json` (subject filter, a viewer that closes
  on Escape and gives focus back, staged scenes labelled); the home page leads with the trailer, three calls to action, a short
  pitch and four pictures from the game; the Mage and Tamer cards link to their guides; the law card shows Greenhand.
- The trailer keeps its 16:9 box while loading and, if the video fails, brings the poster back with a message and a direct link.
  The phone contents drawer has a close button, closes on Escape or a tap outside, keeps focus inside while open.
- Copy checked against the code: the creator's starting town (Abeerdoom by default, others selectable), "up to three" starting
  skills, Greenhand (account-wide online, no stealing either way), the offline build vs the online realm (FAQ). Feature-row
  ids, PR numbers and repository paths removed from every public page; status tables lose their "Rows" column.
- Release gate: `--release=fixture.json` builds a gate state without touching `release.json`; an open gate needs an
  `https://` play address, an unknown state fails the build.
- Tests: `tests/check-site.py` gains checks for the host of every canonical/OG URL and sitemap entry, internal references,
  row-id columns, the news archive, the gallery count, the four cards' links, one h1 per page, doubled titles, and open/closed
  gate fixtures. New browser suite `tests/site-smoke/pages.py` (CI `sitepages`): every site and wiki page at 1366 and 390 px
  with no page error, console error, failed request or sideways scroll; a crawl of every local link; seven screen sizes; the
  drawer, the gallery and the trailer (playing and failing).
- Website at the domain root (owner, 2026-12-17): `anniabreen.com/` is the website, the wiki stays at `/wiki/`, and the
  offline single-player build moves to `/play/` (the playtest link is now `anniabreen.com/play/`). Old `/launch/…` pages and
  the old root `Shardfall_v….html` redirect (stub pages plus the root 404), `robots.txt` keeps search engines out of `/play/`.
  The online Play button stays off until the owner opens the realm. `check-site.py` and `pages.py` check the redirects, the
  `/play/` build and that no page links the game.
- The published game is locked (owner, 2026-12-17: nobody may play it while the website is shown): `tools/site/lock_game.js`
  gzips and encrypts the build (AES-256-GCM, PBKDF2-SHA-256 key) into `play/game.bin` behind a small password page that
  decrypts it in the browser and remembers the key on that device. The password is the repository secret `PLAY_PASSWORD`
  (never committed); without it Pages publishes a closed page and no game. The site has no offline button while it is locked.
  Limit: the repository is public and holds the built game, so this closes the website, not GitHub.

## v0.312 — Website and wiki tables fit the page

Website and wiki only (no game change). The owner saw Magery's spell rows hundreds of pixels tall and other tables scrolling sideways.

- `site/src/js/site.js` fits every table to its column: a table too wide (or with a squeezed column) first tries a compact setting, then becomes one card per row with each cell under its column's name (`site.css` `t-compact`, `t-stack`). Without scripts the old sideways scroll stays. The wiki's two bare trade tables get their wrapper.
- `tests/site-smoke/tables.py` (in the CI browser suites) builds the site and wiki and opens all 44 pages with tables at 1280 and 390 px: no table wider than its box, no page wider than the screen, no squeezed cell. Before the fix: 53 problems; after: 0.

## v0.313 — Tailoring from the field: wool, flax, spinning wheel and loom (CRAFT-06)

- Crafting Master Plan V2.0 stage CRAFT-06 (`docs/design/TEXTILES.md`, rules `src/textiles.js` `SF.TEXTILE`). Carving a sheep gives 2-3 wool; the farms' crop rows are forage grounds that give flax (no skill, no tool, offline and online).
- A spinning wheel turns 1 wool into 3 balls of yarn or 1 flax into 3 spools of linen thread; a loom weaves 4 of either into 6 cloth, the same cloth every garment takes. Both are home stations (`spin`, `loom`) like the SBX-1b forge: Carpentry makes them of any wood, the tailor sells them (300 and 500 gold), and locked down they work for the house's owner, co-owners and friends.
- New recipes: the bedroll (Tailoring 20, six cloth and two straps) and the dye tub (Carpentry 40, pine and iron). Neither pays more at a keeper than its inputs cost. The keepers still sell cloth, bedrolls and tubs (CRAFT-16 is the owner's call).
- Bags (containers inside the backpack) are left for CRAFT-06b. Stand-in art until the owner's Blender pieces (`TEXTILES.md` §6). Tests: `tests/server/unit/textiles.test.ts`, the home-station test in `housing.test.ts`; `server/data` re-exported.

## v0.313 — A news panel for the website (anniabreen.com/admin)

Website only (no game change). Owner, 2026-12-16: edit the website news himself, from a phone.

- `site/admin/`: Sveltia CMS (free, git-based). Publish commits the dispatch to `site/content/news/` on `main` and Pages rebuilds the site. Sign-in with a GitHub token (no setup) or a free Cloudflare Worker later (`site/admin/README.md`). Published at `/admin/` by `pages.yml`.
- `.github/workflows/news-discord.yml` + `tools/site/news_discord.js`: a new dispatch is announced on Discord once the secret `DISCORD_NEWS_WEBHOOK` is set.
- The site's front matter reader takes the YAML the panel writes (quoted text, block lists, folded lines); `check-site.py` checks it. Fixed on the way: `news/index.md` was listed as a dispatch called "index" on the home page, and a quoted title showed its quotes (Greenhand guide).

## v0.312 — One crafting window with search, favourites and the outcome side by side (CRAFT-14a)

- The station window is one window: on a computer the recipes sit on the left and the chosen recipe on the right; on a phone and on the Steam Deck at Handheld size it is one pane with Back. It never covers the player frame, minimap or action buttons when there is room beside them.
- Search looks through every recipe in the game, not only this station's (a recipe made elsewhere says where). Filters: All, Ready (what you can make here now) and ★ favourites. The last recipe made at a station is one press away. Favourites are kept on this device, not in the save.
- "One success makes" shows the Normal and the Exceptional piece side by side (name, maker's mark, weight, protection or damage, durability, tool uses, well-fed time), straight from the crafting rules; the tool line shows its metal and uses left of its maximum. Making is unchanged offline and online.
- `src/craft-ui.js`, spec `docs/design/CRAFTING_UI_SPEC.md`, test `tests/craft-ui-smoke/run.py`.

## v0.312 — Tools of any metal, with lasting uses (CRAFT-04)

- The six work tools can be made: pickaxe, hatchet, smith tongs and skinning knife by Tinkering (any metal head), the sewing kit by Tailoring, the fishing rod by Bowcraft (any wood).
- A tool's material and quality set its maximum uses (iron 100, valorite 200, exceptional ×1.5, mithril exceptional 338) and its weight; nothing else. Crafted tools show their maker.
- Old tools keep the uses they have (never refilled); work-order fine tools count 300 and now sell in proportion to the uses left (CR-QA-005).

## v0.312 — Carpentry: 46 new housing goods and a choice of wood (CRAFT-07)

Carpenters, tailors and tinkerers can make 46 more pieces for a home: wardrobes, a linen press, chest of drawers, weapon and bow racks, six market stalls, signposts and a notice board, planters and troughs, lanterns, banners and more (75 pieces in all). Every Carpentry piece made of logs takes any wood you can work, keeps it ("Oak bookcase"), can come out Exceptional, and turns and nudges in a house like the rest. They draw with the town's existing paintings for now; the dedicated wood paintings are a Blender kit waiting to be rendered. Rules: `src/furniture.js`; notes: `docs/design/FURNITURE.md` (CRAFT-07).

## v0.312 — Alchemy as a trade: potion families, vials, kegs (CRAFT-09)

- Crafting Master Plan V2.0 stage CRAFT-09 (`docs/design/ALCHEMY.md`, rules `src/alchemy.js` `SF.ALCH`, keg panel `src/alchemy-ui.js`). Potion families in strengths: healing (lesser, regular, greater), cure (lesser, regular), refresh (regular, greater), mana, strength and agility elixirs (regular, greater), night sight, explosion (regular, greater cinder flask); poison keeps its four strengths. Stamina and mana tonics are now brewable. 12 new alchemy recipes and one carpentry recipe; every new potion is player-made only.
- Empty vials are blown at a forge from gathered reed ash and shell dust (Alchemy 20, four a batch). The potion keg (Carpentry 45) holds 100 potions of one kind, one quality and one maker: pouring in gives the vials back, drawing needs an empty vial, it weighs what it holds, and it never mixes, so pouring cannot upgrade a potion. Offline and online (item ops `kegfill`, `kegdraw`).
- PvP review: an exceptional healing, stamina or mana potion restores 5 % more; cures, elixirs, night sight, flasks, poisons and bandages are prestige only. Cooldowns and the shared gap are unchanged; elixirs follow the spells' one-strongest-boon rule, so a potion never stacks on a spell. A lesser antidote refuses greater and deadly poison and is kept.
- No new buy-back arbitrage (40 % of each new list price is under its ingredient cost); manifests regenerated. Test: `tests/server/unit/alchemy.test.ts`.

## v0.312 — Every crafted product can be Exceptional (CRAFT-03)

- Crafting Master Plan V2.0 stage CRAFT-03 (`docs/design/CRAFTING_QUALITY_ARCHITECTURE.md`): one quality profile per product (`SF.QPROFILE`, `SF.qualityOf` in `src/rules.js`). All 240 recipes can now come out exceptional at GM skill, capped per profile (gear and garments 45 %, heal/combat consumables and scrolls 30 %, refined goods 15 %); raw resources have no quality.
- Exceptional and plain goods never share a stack; marked stacks merge only with the same maker; old items read as normal and keep stacking. No save format change.
- Effects: gear as before; exceptional food keeps you well fed 25 % longer (offline and online); an exceptional work tool has 150 uses. Everything else is prestige, and shopkeepers pay the plain price for it.
- Online: the stored-item check knows the shape of quality, maker's mark and tool uses. Test: `tests/server/unit/craft-quality.test.ts`.

## v0.312 — Online crafting confirmed after commit (CRAFT-19a)

- **Fix (CRAFT-19a)**: an online crafting attempt or repair is now held to the same rule as an item command (MP-02-03). It is
  confirmed (`combat { k: 'saved', what: 'craft' }`) only once its write has committed; a failed write is told at once
  (`'unsaved'`, then a late `'saved'`); while the write is in flight the character's item and counter commands wait, so a piece
  just made cannot be dropped, traded or banked before the database holds it; an attempt never starts while an earlier change is
  still being written. A crash between the tell and the commit loses that one attempt only (inputs, tool and skill back; no
  piece, no lockbox key). Gateway `taskValue`, `World.valueTask`. Kill tests in `tests/server/craft-crash.test.ts`.

## v0.312 — Supabase sees each player's address, not the server's

Server and deploy only; the browser build is unchanged.

- Every Supabase Auth call leaves from the realm's one address, so Supabase's per-address limits (sign-ins 30 per 5 minutes, token refreshes 150) were shared by the whole realm. With the new optional secret `SUPABASE_SECRET_KEY` (an `sb_secret_` key) and "Enable IP address forwarding" switched on in the Supabase project, calls made while serving a player carry that player's address in `Sb-Forwarded-For` (`server/src/auth/supabase.ts`, `authClientIp`). Without the key nothing changes. Admin calls (account deletion) still use the service key.
- The phone deploy carries the new secret to Fly (`env-from-ci.ts`, `deploy.yml`); `check-env` warns while it is missing. `docs/server/LAUNCH.md` says where to make it. `tests/server/unit/supabase-forward.test.ts` (in `npm run test:unit`).

## v0.312 — Crafting Master Plan V2.0 step 1, and the lockbox key fix

- **Crafting audit and plan** (docs and a read-only tool): `tools/crafting/registry.js` writes the runtime recipe and item
  registry to `docs/crafting/manifests/`; audits in `docs/audits/CRAFTING_*.md`; designs, plan and stage tracker in
  `docs/design/CRAFTING_*.md` and `docs/design/PLAYER_ECONOMY_ARCHITECTURE.md`.
- **Fix (CR-QA-001)**: a tinker's lockbox and its key now pass one capacity check, online (`server/src/world/craft.ts`
  `byproductRoom`) and offline; a pack with room for the box but not the key refuses the attempt and keeps everything, instead of
  ending over its limit. Test in `tests/server/unit/craft.test.ts`.
- **Fix (CR-QA-004)**: offline, a crafted trapped practice box is armed with its maker's Tinkering power again, as online (the line
  had slipped into a comment).

## v0.312 — Every shop weapon can be crafted (CRAFT-05a)

- Battle axe, glaive, kryss, spear, mace, war axe and war hammer now have Blacksmithy recipes (any metal, the same weight-based rule as the other weapons). New cheap high-skill smithing products: clasps (skill 50) and buckles (skill 65). Offline and online share the rules; `server/data` re-exported by hand for the two prices, manifests regenerated. No save change.

## v0.312 — Realm behind Cloudflare, and a deploy you can start from a phone

Server and deploy only; the browser build is unchanged. For the launch hosting the owner approved on 2026-12-15 (`docs/server/LAUNCH.md`).

- **Origin lock** (`server/src/ops/origin.ts`): with `CF_ORIGIN_SECRET` set, the realm serves only requests that came through Cloudflare (a Transform Rule adds the header `x-origin-secret`); everything else gets 403, except `/api/health` and `/api/ready` for Fly's checks. Attackers can no longer go round the shield through `<app>.fly.dev`.
- **Real player addresses behind Cloudflare**: with the secret set, a `TRUST_PROXY` hop count grows by one (Cloudflare, then Fly), so per-address limits (`WS_MAX_PER_IP`, rate limits) see players, not Cloudflare.
- **Deploy from a phone**: Actions → Deploy server now runs `deploy.sh sync` first. It creates the Fly app if it is missing, makes `SESSION_ENCRYPTION_KEY` and `METRICS_TOKEN` once, and stores the GitHub environment's secrets on Fly (`server/deploy/env-from-ci.ts`). Without a `DATABASE_CA_CERT` the database link is encrypted without the certificate check (`no-verify`). The smoke test runs against `<app>.fly.dev` unless `SMOKE_URL` is set.
- `docs/server/LAUNCH.md`: Brevo instead of Resend, the orange cloud with the origin lock (in that order), the phone route. `tests/server/unit/origin-lock.test.ts` (in `npm run test:unit`).

## v0.311 — Trade between towns pays, modestly

Owner yes (2026-12-14): the #492 final review found that carrying goods from one town to another never paid (0 of 290,245 routes in the 30-day sandbox sim). Now a few **trade goods** carry a real but bounded trader's run, offline and online alike (`shared/towntrade.js` `CARGO`, `docs/design/TOWN_TRADE.md` "Trade goods").

- Six heavy goods (20–30 kg a crate), each sold by one keeper of the town that makes it: Vespar's barrels of salt fish (fishmonger), Mynoc's crates of ironware (smith), Brackenwold's bales of furs (ranger) and bundles of seasoned oak (workshop), Moonglen's chests of dried herbs (reagents keeper) and Abeerdoom's bolts of fine linen (outfitter). Cheap off a full shelf (0.65 of the list), dearer as it empties; the shelf holds 10 and restocks a quarter of that a game hour.
- The towns that want a good pay 1.15–1.6 times its list for the first crate, more the farther they are; every crate the town buys lowers the next one's pay, and the want recovers 2 crates a game hour (saved offline in the town ledger, online in the market row). Home towns and towns that do not want it pay the plain 40 %, a loss. Every keeper pays only from its purse.
- Plain shop goods keep the SBX-5 rule: no shop-to-shop route pays.
- The sweep (`node --import tsx tools/economy/trade_routes.ts`): 23 routes pay; the best run one trader keeps up (a load out, another back) about 2,100 gold an hour, one-way runs about 600; 30 bots that teleport and carry anything take about 4,400 an hour for the whole realm, under the rules' bound. A hunter makes about 3,300 an hour.
- Tests: `tests/server/unit/towntrade.test.ts` (rules, counter, save, sweep, bot farm), `tests/world-smoke/trade_goods.py` (offline in Chrome). The sandbox economy sim's traders now run these routes. The wiki's Trade page lists the goods.

## v0.311 — Walkers step round each other in crowds, and pilgrims go to a town they can walk to (NPC pathfinding part 3)

Stacked on the NPC pathfinding PR above (owner, 2026-12-14: "can we work on better AI for NPC").

- Crowd steering (`SF_MOVEMENT.crowdSteer` in `shared/movement.js`, one rule for the game and the server): a walker that would walk into someone ahead eases round them instead of through them. It looks about a second of its own walk ahead (`CROWD.lookT`, 1.4 to 2.8 m), turns away from whoever is in the way (met head on, each keeps to its own left, so two walkers part instead of dancing), holds the side it chose for 0.8 s, eases the turn in and out, and keeps facing along its path. Offline the townsfolk, the road's passers-by, adventurers and creatures on the navigator (`navStep`) and creatures stepping straight (`aiMon`) use it through `crowdDir` in `src/living.js`; online the townsfolk, the passers-by and creatures (`crowdDir` in `server/src/world/townsfolk.ts`, the world's interest grid). Not in a doorway (one at a time, as before), not on the last stretch to the goal, never round a creature's own quarry (a creature on the hunt steps round other creatures only, so it never changes who it is after), not round someone standing at the walker's own goal, and not while a creature grazes about home (the old push apart keeps a herd from standing in itself). A steered step that a wall would cut short is taken back and the walker steps straight instead, so nobody is pinned against a corridor wall. A walker with nobody near looks again only every 0.2 s (`CROWD.quiet`), so the tick stays as cheap as before.
- Brackenwold stands on an island. Pilgrims and pedlars who came in on the mainland north of the strait were sent to its shrine, the nearest by the crow's flight, found no route (three tries) and stood; offline the travel graph even joined them at the island's moongate. Now the walkable lands are flooded from every town's shrine, a slice a step (`RL.lands` in `shared/roadlife.js`, offline `RLG.lands`, 2,000 tiles a step so it costs about 0.35 ms a step and is done in about a minute; online per ground, 8,000 tiles a tick), and a passer-by heads for the nearest town on its own land (`RL.nearestOnLand`); offline a journey on the travel graph joins it on the walker's own land (so a party told to go to Brackenwold from the north takes the ferry), and a passer-by whose goal is across the water goes straight to the travel graph.
- Adventurers keep their saved position to a hundredth of a metre (a tenth before), and the load looks a hair either way when the rounded spot falls inside a wall's margin: before, one standing close to a wall could come back at its town market (`phase5_adv.py` caught it once crowd steering moved a healer nearer a wall). Old saves still load.
- Tests: `tests/world-smoke/crowdwalk.py` (in `run.py`; on the old build 5 checks fail: two parties of pilgrims met head on at 0.23 m and two files of sheep at 0.24 m, the lands unknown, the Brackenwold party never got there), new cases in `tests/server/unit/creatures.test.ts` (two files of creatures walking home through each other: 0.23 m at closest before, 0.5 m now) and `tests/server/unit/roadlife.test.ts` (head-on parties online, and pilgrims north of the strait never bound for Brackenwold; both fail on the old code).

## v0.311 — Creatures chase round fences and walls (NPC pathfinding, part 2)

Owner's report (2026-12-14): a dock rat and pilgrims pinned against Abeerdoom's cemetery fence, "pathfinding in general must be bugged". Part 1 (v0.310) fixed the road's passers-by; this is the creatures.

- A creature's chase (offline `monChaseStep` in `src/game.js`, online `chaseTo` in `server/src/world/creatures.ts`): still straight at its quarry, but once that gets it nowhere for half a second (a fence, a wall, a building, the edge of a town) it follows a short local path round (planned again as the quarry moves, straight again once the line is clear). While it goes round, its sight leash stretches by half and a corner may hide the quarry for 3 s. A quarry it cannot reach (inside a town it may not enter, across water, or the path ends short) is given up after 4 s and it goes home, instead of pressing against the fence for as long as it can see you. Open ground costs no extra line test or search.
- Tests: `tests/world-smoke/chasepath.py` (on v0.307 a skeleton in Mynoc Cemetery stood 23.5 s against the fence and never gave up a quarry inside the town) and a new case in `tests/server/unit/creatures.test.ts` (the cemetery chase online; fails on the straight chase).

## v0.311 — Weapons sit in the hand again

Asmax saw the NPC Aldric's sword floating beside his body. The cause was in the art, not the code: about a quarter of all weapon frames (8,888 of 34,251 for the male body, 8,590 of 34,259 for the female) sat more than 1.5 px from the hand, in most clips and directions. The longsword was rendered right; scimitar, northern sword, maul, pike, tetsubo, sai, scepter and most others were off their hand bone by a few pixels that change with the arm pose. Re-rendering needs Blender on the owner's PC, so the game now shifts the weapon overlay instead: `tools/art-pipeline/fit_weapon_grip.py` fits, for every weapon sheet, clip, direction and frame, the shift that puts the nearest part of the weapon in the hand (never more than 16 px; a weapon already in the hand is not moved), and writes `src/weapon-grip.js` (`WGRIP`); `matOver` in `src/mattint.js` adds it for players and NPCs alike. After the fit 377 male and 212 female frames remain off the hand (hand hidden behind the body). Re-run the fit whenever weapon sheets are re-rendered, then delete or regenerate the table. Before/after lineups of all 49 weapons, both bodies, eight directions: `/mnt/project-files/weapon-grip/`. No save, rule or Ludo change.

## v0.310 — Gamepad windows work, and a controls hint

Playing with a pad on v0.308, a loot window could not be used: the highlight only started after a right-stick nudge nobody knew about, A (with nothing highlighted) was Interact, and every redraw of the window (loot and shops redraw after each take) dropped the highlight again.

- A window that has buttons to press now takes the pad on its own when you last used the pad: a loot window opens on **Take all**, the others on their first button. The highlight survives a redraw (same button, else the nearest). Readers (backpack, skills, spellbook, journal, log, help, key list) keep the old rule: right stick to start.
- **X in a loot window is Take all.** A takes the highlighted item, B closes.
- **Controls hint** (left side, `#gph`, `src/gamepad.js`): a small box of what each button or key does now. Pad glyphs while the pad was your last input, keys after a key press or click; it follows the open window (loot: A Take, X Take all, B Close). It never takes a click, is on by default, hidden on a touch screen with no controller, and Options > Controls > **Controls hint** turns it off (kept on this device, works offline and online).
- `tests/gamepad-smoke/run.py` now plays a loot window with the pad and checks the hint (pad, keys, loot, off/on, Options row).

## v0.310 — Weapon Balance v2: every weapon has a place, no weapon rules them all

Owner request 2026-12-14 ("do it best way possible to make it like it has never been balanced in any mmo"), from QA III's weapon matrix
(#506, PR #519). Contract and proof: `docs/combat/WEAPON_BALANCE_V2.md`. Offline and online use the same rules; no save, protocol or
item id change.

- **Armour leaves a gap.** A player's weapon always passes part of its blow past armour (`SF.WEAPON_GAP` 25 % plus a weapon's own gap,
  `SF.weaponGap`): daggers, knives, the sai and the fast swords now win 23–45 % of their duels in plate (were 0 %). Creatures' natural
  attacks are unchanged. Plate and chain resist slashing a little less and maces a little more than before.
- **Gear in percentages.** Exceptional quality is +8 % (was a flat +4, median +29 %), metals +1 % to +8 % (mithril equals valorite), woods
  +2 % to +8 % (they did nothing), magic +5 % to +25 %. Exceptional valorite is now about ×1.25 a plain iron weapon (was about ×2).
- **Every weapon refit** to a damage band (`SF.WEAPON_ROWS`); swing speeds unchanged. New or changed innates give the Crescent Blade and
  Scythe the best pack damage, the Double Bladed Staff a parry niche, the knife its beast niche, the War Fork its anti-plate niche.
- **Targets are binding** (B1–B7) and checked by `node tools/combat/weapon_balance.js` (scorecard in `docs/combat/WEAPON_BALANCE_V2_SCORECARD.md`);
  QA III's matrix now finds no dominant and no inferior weapon; server parity unchanged (no |z| over 3.5).
- Arms lore, the GM inspector, the equipment card and the wiki show damage bonuses as percentages; the wiki explains the balance.
- Tests: `tests/procs.test.js` (a reduced scorecard), `tests/combat.test.js`, `tests/combat-smoke/parity.js`, `tests/server/unit/innate.test.ts`.

## v0.310 — Formal gardens: a stone gazebo, hedges and a sundial

Asmax: the middle of Abeerdoom looked like placeholders. The Lyre Garden's bandstand and the Gazebo Garden's pavilion were flat canvas shapes (a blue pyramid on white sticks), with plain discs of flowers scattered on empty grass.

- The pavilion is now a painted stone gazebo (slate roof, carved columns, stepped base) from the town kit, `td_gazebo`; the bandstand uses it too. The old canvas shapes remain only as a fallback if the kit is missing.
- Both gardens are re-laid as formal gardens around it: low box hedges in four corner nooks, each with a flower bed, two stone benches and a shrub, double lanterns on the four axes, and a sundial (`td_sundial`) closing the Lyre Garden's south end. Hedges are walk-through, so townsfolk routes do not change.
- New kit props (Ludo, 4.5 credits, ledger in `assets/art/envkit/town-v1/ludo/LEDGER.tsv`): `td_gazebo`, `td_sundial`, `td_hedge_x` / `td_hedge_y`, `td_bench_stone_y` (the bench facing the other way).
- Only Abeerdoom's two garden zones change; every other town's decoration is untouched.

## v0.310 — Pilgrims find their way round fences and walls (NPC pathfinding, part 1)

Owner's report (2026-12-14): pilgrims pinned against the outside of Abeerdoom's cemetery fence, "very bad pathfinding".

- The road's passers-by (pilgrims, a pedlar, a lost traveller; living world part 2) walked straight at the shrine or market with a 45° or 90° sidestep, so any fence, wall, river or building in the way held them for good. They now walk on the navigator offline (`navTo`, one wide search within 320 m, the travel graph beyond) and on a tile path online (`server/src/world/roadlife.ts`, the townsfolk's ground and search). Struck, they stop for a moment; a failed walk is tried again after 8 s, three times, then they stand (and leave once nobody sees them). Ring probe of 73 pilgrims round seven towns, 240 s: 21 reached the shrine before, 66 now (the rest start north of Brackenwold, where no walkable way reaches the town).
- The shared navigator (`src/living.js`): a leg the 40-tile search cannot finish is searched again in a 130-tile box in the background lane; a journey whose way onto the travel graph is cut off (its nearest road point across a river) walks to the goal on one wide search instead; a journey on open ground no longer joins the graph at a house stair; progress to a new waypoint is measured afresh (every corner used to count as a stuck check).
- Online townsfolk (`server/src/world/townsfolk.ts`): a waypoint counts as reached only when the way on is clear, as offline since PR #169 (turning early, a walker clipped a door frame and slid along the wall), and progress to a new waypoint is measured afresh.
- Tests: `tests/world-smoke/roadwalkers.py` (fails on v0.307: 4 of 6 cemetery cases, Mynoc 3 of 10, Abeerdoom 0 of 6), a new case in `tests/server/unit/roadlife.test.ts`.

## v0.310 — A town's standard is carried on foot (QA-020)

## v0.310 — Disguise kits (SBX-6)

Every tailor sells a **disguise kit** (240 gold, five uses), offline and online; anyone may use one (no thieves' guild: owner, 2026-12-13). Rules and every choice made: `docs/design/DISGUISE_KITS.md`.

- A use gives a borrowed name (24 × 24 ordinary names, kept from character creation, never one already in the world) and a changed face (hair colour, hair style, beard) for 30 minutes; guild tag and banner badge are hidden. Using it again gives a new face.
- Notoriety shows through (blue, grey, red), guards act on it as before; murder counts, criminal flags, bounties, kill credit and bodies stay the character's own.
- Refused to ghosts, Greenhands, criminals (also a red with a live flag), standard bearers, Borrowed Form, hidden characters and anyone in a fight.
- Ends when its time is up, when taken off, at death, on attacking a person (character, townsperson, hired guard; by blow, arrow or spell, also via a pet), on a guard's blow, on taking up a standard, and when Veiled Identity or Borrowed Form is cast. Stealing and looting keep it (the victim hears the borrowed name).
- Offline, townsfolk who saw a crime know you again only by the face they saw (`src/law.js` `lawFace`).
- Online: `item { op: 'disguise', item }` / `item { op: 'undisguise' }`; everyone in view sees `look { name, look }`; the name comes from `crypto`, not the combat stream. Your own overhead name and body show the disguise too (also for Veiled Identity).
- Tests: `tests/server/unit/disguise.test.ts` (8), `tests/magery-smoke/disguise.js` (offline, in the magery smoke job). Security review: no critical; the findings are fixed in this PR.

## v0.311 — Darker nights, and rain puts out campfires (SBX-13)

Sandbox audit row SBX-13 (`docs/design/SANDBOX_AUDIT_2.md`), design notes in `docs/design/WEATHER_AND_DEEP_SEA.md`.

- **Options → Nights**: Dark (new default), Darkest, or Classic (the old, lighter night). Nights are deeper and bluer; lamps, braziers, torches, lit windows, campfires and spells carry the scene. Only the picture changes: `SIM.lightAt` (creatures' senses, the server) is untouched. `?nights=` forces it; automated browsers keep Classic unless they ask.
- **No more flat green disc round your character at night or dusk**: the patch round you is a smooth falloff that only thins the dark (Night Sight widens it). Lamp and fire light falls off smoothly and lifts the dark only partly, with a warmer glow, so lit grass reads as lamplight, not daylight. A burning campfire is now a light (offline and online). No per-frame gradients: one more cached sprite.
- **Rain on campfires**, offline and online with one rule (`SF_WEATHER.douseStep`, `DOUSE_S` 20 s): kindling will not catch where it is raining (none spent), and a burning campfire goes out after 20 s of rain or storm (a shorter shower spares it). Online the lighter hears `gather { k: 'camp', ph: 'doused' }`.
- Tests: `tests/world-smoke/night_rain.py` (in the world-smoke list) and the SBX-13 cases in `tests/server/unit/camping.test.ts` (which now pins a dry wall clock, so real weather cannot flake it).

## v0.308 — House deeds sell back for their worth offline

Bug found on v0.307: offline, Oswin Marl (Beam & Measure, Mynoc) took a house deed back and paid 1 gold, for every one of the six deeds. The counter read `SF_HOUSING.buyBack` as the 70 % rate, but it is the function the server uses (`buyBack(plan)`), so the price times a function was NaN and a NaN coin pile became 1 gold. The panel showed "NaN %". Online was never affected: the server's architect paid 70 %.

- Offline the architect now pays `SF_HOUSING.buyBack(plan)`, the server's own number: 21,000 / 25,200 / 25,200 / 50,400 / 58,800 / 98,000 gold for the timber, fieldstone and whitewashed cottages, the timber and granite halls and the corner house. It never comes from the keeper's purse or the market, and a sale that cannot be priced is refused and the deed kept, never paid short.
- The 70 % is taken as whole percent, so a granite hall pays 58,800 (it was 58,799 online from 84,000 × 0.7 in floating point). The other 30 % stays a sink: buying a deed and selling it back always loses gold.
- As online, no other keeper buys a house deed offline (a smith used to offer 40 % through its Sell tab).
- The old number `SF_HOUSING.buyBack = 0.7` that the function replaced is gone from `shared/housing.js`.
- Regression tests: `tests/housing-smoke/deed-buyback.py` (offline, all six deeds, the panel, buy-then-sell, another keeper; run by the housing job) and the "deed buy-back" test in `tests/server/unit/housing.test.ts` (online, all six deeds through the counter, one `shop_sell` journal row each).

## v0.309 — The game is now called Anniabreen Online

"Shardfall" clashed with a Ultima Online seasonal event and two Steam games (owner decision 2026-12-14, `docs/STANDING_DECISIONS.md`).
- Player-facing name changed in the page title, title screen, menu, online screens, save/account export file names, player wiki and launch page. Towns keep their names.
- Kept on purpose so saves, accounts and deploys still work: `shardfall.*` storage keys, `SF.*`, `X-Shardfall`, env vars, build file names `Shardfall_vX.Y.html`, the repository name.
- `tests/rename-smoke/run.py NEW.html OLD.html` loads a save made by an old-name build in the new one. `tests/check-build.py`, `tests/world-smoke/phase2.py` and `tests/skills-smoke/run.py` expect the new page title; `.github/scripts/automerge-build.sh` writes it.

## v0.309 — A town's standard is carried on foot (QA-020)

Issue #506 QA-020. The banner war's rule (docs/design/BANNER_WAR.md §7.2) is that a standard bearer cannot recall, gate, blink, use a rune, ride a ship or a beast. The Rune Gate, Recall, Blink, runes, hiding, roofs and the stuck journey already refused a bearer online, but the public moongates, the ferries and boats, boarding a player ship and mounting a horse did not, so a stolen standard could be carried across the map in seconds.

- Online, a bearer is now refused at every captain and ferry crew, at the public moongates, at a ship's plank and when mounting a horse ("You carry a town's standard: you cannot do that."). One check in the world covers both the wire command and the world call.
- A standard is no longer taken up, or stolen, from a saddle or a ship's deck ("Dismount first" / "Step ashore first"); a steal begun on foot slips if the thief mounts or boards during the wind-up.
- Stairs and dungeon levels stay open to a bearer: they are walked. The banner war is online only, so the offline game is unchanged.
- Regression tests: `tests/server/unit/standard-transport.test.ts` (each way across the world with a bearer beside a traveller who is not one; every ferry and boat route).

## v0.309 — Binds online follow the control rules (QA III #506)

Found by the crowd-control campaign of issue #506 (QA-021, QA-022, QA-023, campaign 1), checked against the Magery brief and the offline game.

- A wound breaks a Paralyzing Bind or a Wall of Paralysis hold online too, a poison tick included, and the 6 s control immunity starts then (it did offline; online a bound character could be beaten while rooted). A Paralyzing Blow's hold is not broken by a wound, as offline. Everyone in view is told `combat { k: 'unbind' }`, so the client lets the feet go.
- A Wall of Paralysis online honours the control immunity and starts it, as the spell and the offline wall do (it used to root the freshly freed and left no immunity behind).
- No refresh while bound (docs/STANDING_DECISIONS.md, 2026-12-14): a Paralyzing Bind or Wall of Paralysis on someone already bound does nothing ("already bound"), offline and online, so the immunity follows the first bind. Chains of several casters used to hold an unharmed target 15–58 s; now at most 2 s (3 s with a Paralyzing Blow), measured by `tools/combat/control_chain.ts`.
- Unchanged, by design: Blink Step works while rooted and while overweight (the brief calls it a tactical action, outside the travel rules that refuse Recall and Gate).
- Tests: `tests/server/unit/crowd-control.test.ts` (online), `tests/magery-smoke/control.js` (offline).

## v0.309 — Treasure maps always point where you can dig (QA III, issue #506)

The treasure-hunt campaign of the combat, dungeons and travel QA sprint (issue #506: QA-025, QA-026 and campaign 4). Stacked on #516 (QA-024, the dig and its chest saved together) and contains it.

- Where maps point (QA-025). 500,000 seeded maps on the real world, offline and online, found no map using the old fixed fallback point, but about 1 in 1,000 (511 of 500,000) pointed at a sealed cliff plateau or islet nobody can walk to, and one offline map pointed at a stair. A map now points only at ground that keeps every rule (open, walkable, not a stair, a doorway, a dungeon level, town ground or a house) and joins at least 1,000 walkable tiles. When 400 tries miss, the whole map is scanned in the seed's own order; if there is no spot at all, no map is made, never the unchecked (300, 300). After the fix the same sweep finds 0 bad maps of 1,000,000, and the game and the server pick the same spot for all 500,000 seeds. Maps already in packs keep their spots.
- Houses and changed ground (QA-026). A house can no longer be placed over a dug treasure chest. A map whose spot your house now covers points at the nearest open spot when you dig (and pins it). A dug chest restored where it can no longer stand (water, a wall, a stair, a doorway) moves to the nearest good spot with its level and trap instead of standing in the sea; nothing is deleted.
- Online digging is now a Mining check by the map's level, as it always was offline (0-50 at level 1 up to 60-110 at level 5); a failed dig keeps the map ("Keep digging").
- Tools and tests: `tools/qa/treasure_sweep.ts` and `tools/qa/treasure_sweep_offline.py` (the sweep), `tests/server/unit/treasure-spots.test.ts` (QA-025, QA-026, the Mining check; all failed before the fix), `tests/server/unit/treasure-campaign.test.ts` (every level: decode, dig, guardians, trap, lock, loot rolled 10,000 times a level, someone else taking, a full pack, a restart) and `tests/world-smoke/treasure_spots.py` (the same rules in the built game).

## v0.309 — A ghost can climb a dungeon stair offline

Found by the QA III dungeon journeys (issue #506, section H): all six dungeons walked down and back with the real mouse and joystick controls, boss fights, loot, death and body recovery.

- Offline, a ghost standing on a dungeon stair never changed level: the main tick skipped the whole world step for ghosts, and the stairs lived in it. A character who died deep in a dungeon could not walk out as a ghost (the Return-to-shrine button after 12 seconds always worked). The server's movement (`shared/movement.js`) has no ghost check, so online ghosts already climbed. The stair step is now its own function (`stairStep`) that the world step and the ghost branch both call; snares and the rest stay skipped for ghosts.
- Regression tests: `tests/death-smoke/run.py` (a ghost climbs Hollowdeep level 3, 2, 1 and out, still a ghost) and `tests/server/unit/ghost-stairs.test.ts` (the same on the server in Liar's Keep).
- No save, protocol or balance change.

## v0.309 — The banner war's stones, standards and traps answer whichever way you face (QA III #506 campaign 6)

Found by the standard-chase campaign of issue #506 (a bearer chased by sworn enemies through crowd control, travel, mounts, pets and the logout linger). Online, the banner war compared a character's facing (`s.sect`, the 8-way direction it last walked or cast in) with the floor of each banner spot, so a character could swear at a banner stone, steal or take up a standard, set one on a plinth, use the side's offices and healer, or set, see or disarm a side trap only while facing south, and a side trap sprang only on an enemy facing the way its setter had faced. A chaser who had just cast at the bearer could not pick the fallen standard up from where they stood.

- Every banner spot (stones, plinths, pedestals, side traps, a fallen standard) is on the ground floor: upper storeys and dungeon levels have their own map coordinates. The server now compares them with that one floor and never with a facing (`BW_FLOOR` in `server/src/world/world.ts`); the online client's side-trap panel does the same. Traps saved by the earlier build keep working.
- Unchanged and pinned by the campaign: whatever mix of Paralyzing Bind and Wall of Paralysis the chasers use, a bearer is held at most one hold (2 s) and walks on; Blink, moongates, horses and ships refuse a bearer, held or not, and a held Blink stays held; a fallen bearer drops the standard where it fell and the hour keeps running; a dropped connection lingers with the standard on the body; leaving gives it back.
- Tests: `tests/server/unit/standard-chase.test.ts` (`CHASE=1` prints the chase table).

## v0.311 — Spell and arrow visuals

Asmax's playtest videos showed spells that were a single dot and arrows that were a tiny dot. This is a presentation-only pass; no rules, numbers, saves or server messages change.

- New `src/spellfx.js` (`VFX`, loaded after `src/magic.js`): every one of the 64 spells has its own palette and recipe for cast, travel, impact and lingering effect, all drawn in code with a capped particle pool (about 520 particles, 56 live effects), cached glow sprites and a density that drops when the frame time rises, so the Steam Deck and phones keep their frame rate. It uses its own small random stream and never the sim's.
- Projectiles: Cinderball with an ember trail and a flame plume, Arcane Arrow, Aether Bolt, Mindburst, crackling spark ball; forked lightning, meteors and cracks for the area spells. Walls are drawn as stone blocks, flame tongues, a bubbling venom sheet, teal binding arcs and an aether rune pane. The Rune Gate is a proper portal. A held spell shows an orb at the hand.
- Bows and crossbows keep the body's own Bow clip. Arrows and bolts fly on a ballistic arc with a shadow and a streak, a flash and dust at the bow on release, a thud on a hit, and they stick in the ground on a miss. (A code-drawn archer pose was tried and dropped: its arms doubled the sprite's own.)
- Offline and online share it: `spellSnd` (offline `magic.js`, online `owMagicEvent`) calls `VFX.land`, the online `shot` event calls `VFX.shot` and `VFX.track`. The spell ids were added to the records in `magic.js` and `online.js` so each draws its own look.
- No Ludo art, no Blender: nothing generated, 0 credits.

## v0.311 — Blood altars in the wilds (SBX-10)

Four ruined altars in the wild land (sandbox audit 2, row SBX-10; an idea from after the era, under our own names: owner's call 2026-12-13). Design: `docs/design/BLOOD_ALTARS.md`.
- **Where:** the Thornheart Altar (woods, 1032, 696), the Cairnwatch Altar (hills, 1848, 312), the Drowned Altar (fen, 936, 1416) and the Red Barrow Altar (plains, 1992, 1440): all far from the towns, 497 to 1,433 m from Abeerdoom's gates (never in the starter grounds), off the roads, away from camps, forts and dungeon mouths. Named on the world map.
- **The rite:** step onto an idle altar's stones and it wakes. Four stages, each with its own existing creature (for the Thornheart: timber wolves, dire wolves, orcs, trolls), a number of kills (8 for the first two stages, 4 to 6 for the third, 3 for the last) and how many may be out at once (3 or 4, only 2 of the big ones); they come out of a ring 7 to 12 m round the altar, one every 3 s, and a fire kindles on the altar at every stage. Any kill counts, whoever makes it (a party, a rival, a pet, a guard). After the fourth stage the boss rises on the altar: Thornback (troll), the Cairn King (ettin), the Mire Warden (lizardman) or Grudmaw the Red (ogre), each an existing creature scaled up, painted through its sheet's colour mask and given the boss flag, like the dungeon bosses (480 to 600 life, under the Hollow Mother's 700). Its death cools the altar for an hour. With nobody alive within 36 m for 90 s the rite fails and its creatures go.
- **Loot:** ordinary creatures and remains, full loot, open to all. The bosses drop 240 to 480 gold, ore or hides, a chance of jewellery, a weapon or valorite, and (offline, as every boss) a treasure map.
- **Offline and online the same rules:** `shared/altars.js` (`SF_ALTARS`: sites, stages, bosses, `think`, `killed`, the ring's spots). Offline `src/altars.js`; online `server/src/world/altars.ts` (once a second in `World.step`, guarded), whose creatures are `alt:<type>` spawners that never fill by themselves. Everyone within 40 m is sent the altar's state and lines (`combat { k: 'altar' }`), which the client draws. Nothing of a rite is saved on either side: a reload or a restart finds every altar idle. `?altars=off` leaves the rites out offline.
- **Art:** code-drawn stones (a cracked slab, standing and fallen stones with a red rune, four fire bowls, a pulsing stain): props only, nothing blocks and no tile changes, so the terrain and every older spawner stay where they were. No Ludo credits.
- Server data re-exported (`tools/export-world.py`: 17 `alt:` spawners and the 4 bosses' species, nothing else changed; `tools/release-manifest.js`). Player wiki: a "Blood altars" section on the Anniabreen page.
- Tests: `tests/server/unit/altars.test.ts` (sites on open wild ground beyond the starter grounds, the rite's stages, boss, cooling and failing, the server class, a whole rite in a real World with remains and the crier's news) and `tests/world-smoke/altars.py` (in the run.py list: the stones and labels, the tinted bosses, a whole rite offline with loot, walking away, a reload, the online state, `?altars=off`).

## v0.302 — Spell scrolls can be saved, bought and sold online

Found while playing the public-house rune library campaign for issue #492 (campaign D) on the real server and PostgreSQL.

- The 64 spell scrolls are item kinds named `scroll.01` to `scroll.64`. The online database only accepted item kinds of letters, digits and underscores, so a character who held a scroll could not be saved at all (the server logged "saving items failed" and retried for ever, and whatever else changed in that write stayed unsaved), and a scroll could not be locked down in a house. The protocol also refused to buy or sell any scroll at a shop counter. A migration (`20261214080000_scroll_item_kinds.sql`) now lets an item kind contain a full stop in `game.items` and `game.house_items`, and the protocol's item-kind and contract-item checks accept it. No item is renamed, so old saves and shop stock are unchanged.
- Regression tests: `tests/server/scroll-persistence.test.ts` (every registered kind passes both database checks and the protocol, and a character holding a scroll is written to `game.items`), `tests/server/library-campaign.test.ts` (public houses and rune libraries: the permission matrix, stale and blocked runes, changes under a visitor mid-cast, containers, ownership, demolition, gates) and `tests/server/library-online.test.ts` (the same on the real server with a restart and a crash).

## v0.305 — Economy journal: a sale a short shop purse cuts short records what was sold

Found by the 30-game-day sandbox economy simulation (QA #492 Stage 4).

- Online, selling a stack to a shop whose purse could pay for only part of it (D-03) gave the right gold and kept the unsold units in the pack, but the economy journal wrote the whole stack as sold. The journal now writes the units the shop actually bought (`World.counter`, test in `tests/server/unit/economy.test.ts`).
- `npm run test:economy -- --sandbox` plays the sandbox trades on top of full play: crafters taking and filling work orders with the real crafting, ore delivery contracts, hunts and bounties with escrow, an outlaw killed for a bounty, player vendors in placed houses, regional traders on the live town prices and rares sold through the trade window. It also checks escrow, vendor gold, item ids held twice, rares never lost and ore, bar and work-order counts against the journal every hour (`docs/server/ECONOMY_SIM.md`).

## v0.300 — Playtest fixes for the sandbox wave

Found in the full playtest of v0.299 (offline and two online clients; findings in the project files, `playtest-2026-12-14/FINDINGS.md`).

- Ground piles (dropped items, a merchant's lost cargo, house ruins, a pack animal's load, a GM's prize chest online) were drawn as a dead body in a pool of blood. They are now a small crate and sack that glint while they hold anything (`drawPile`, `src/game.js`).
- The Sunken Bell's bell chamber now always has its altar: the boss hall's first piece is the altar, chosen without changing the dressing's draws, so every other piece keeps its place (`dunDress(…, centre)`). Before, the altar art from the dungeon art pass came up by chance and this seed never placed it. Server data re-exported (`tools/export-world.py`, `tools/release-manifest.js`).
- Notice board: paying out a townsfolk job names the poster in full ("Old Garret is grateful", was "Old is grateful").
- Crafting: an exceptional piece no longer logs "exceptional work!." with a stray full stop (game and online).

## v0.299 — Rares: collectable decorations from the dungeons and the Hearthwake feast

SBX-9 (`docs/design/SANDBOX_AUDIT_2.md`, design `docs/design/RARES.md`), on top of the furniture steps (SBX-1, SBX-2): 19 rare
decorations that nobody makes and no keeper sells, offline and online.

- Each dungeon's boss carries one of its own dungeon's rares 12 times in 100 (the Bellkeeper a drowned chapel bell, a brine-green
  lantern or a sea-worn anchor; the False King liars' masks, an unfinished chess game or a nameless herald's statue; and so on for
  Hollowdeep, Gilt Maw, the crypts and Sorrowstone, and Wyrmhold). Strong creatures anywhere (difficulty 75 up) hold any dungeon
  rare 4 times in 1,000, deep (tier 2) dungeon chests 2 in 100, dug treasure chests 2 to 10 in 100 by map level.
- During Hearthwake any wild creature of difficulty 20 up may carry a Hearthwake fir or a wreathed feast lantern (0.8 %), never out of
  season.
- A rare is furniture: locked down it stands in the house as its painting, turns and nudges, one lock down. It has no stats and no
  merchant buys it (nosell), so it is worth only what players pay: no gold is printed. Rare colour and its own lore line in the
  tooltip.
- One table, `SF.RARES` in `src/furniture.js`; offline `game.js` killMon / chestLoot / treasureLoot, online `items.ts` rollLoot
  (creature id + Hearthwake), `chests.ts` chestLoot, `treasure.ts` treasureLoot. No protocol or save change.
- Art: the dungeon kits' and the winter kit's own paintings; backpack icon pack v1.0.10 (19 icons cut from them,
  `tools/furniture/make_icons.py`). 0 Ludo credits.
- Tests: `tests/server/unit/rares.test.ts`, `tests/housing-smoke/rares.py` (in `tests/housing-smoke/run.py`);
  `tests/backpack-smoke/icons.py` expects v1.0.10 / 345 icons. Player wiki: Rares under Coming soon.

## v0.306 — Bank: take part of a stack out

Issue #492 (found by the 30-game-day economy sim, PR #508): the bank merged stacks and gave back only a whole stack, so a stack
heavier than the backpack could carry (three ore deliveries from contracts and work orders) could never be taken out.

- **The bank row** of a stack shows an amount box and **Take** (the box starts at half), beside **Take all**; a single item still says
  Withdraw. Offline `game.js` ACT.wd, online `counter { op: 'withdraw', item, qty }` (the protocol already allowed `qty`).
- **Atomic:** `SF.transfer` checks the amount (a whole number from 1 to the stack, stacking goods only) and splits and moves in one step;
  the remainder keeps its id, the part is stamped a new one, ids stay unique, units are conserved, the journal row carries the amount.
  A too-big, zero, fractional or non-stacking amount is refused before anything changes.
- Tests: `tests/server/unit/economy.test.ts` (failing before the fix), `tests/server/economy.test.ts` (saved at once, crash, restart,
  ids), the conservation harness now withdraws parts too, `tests/abeerdoom-smoke/run.py` step 6b. No save or version change.

## v0.302 — Public houses and rune libraries: open your house to everyone, and let visitors travel from your rune tomes

## v0.298 — Pet depth and Discordance: control slots, bonded pets that come back, a fourth bard song

Audit 2 rows SBX-14 and SBX-15 (`docs/design/SANDBOX_AUDIT_2.md`), after the era, under our own names (owner, 2026-12-13: later
ideas are welcome when they keep the UO spirit). Offline and online, no save migration.

- **Control slots:** five follower slots; a kind fills 1 below a taming minimum of 50, 2 below 80 and 3 from 80 (`SK.petSlots`), so
  five rats, or a dire wolf beside two easy pets. Taming, stable claims, bought animals and trades must fit; pets kept from before
  stay. The wiki's taming table shows the slots.
- **Bonding:** a pet two hours in the world with its owner bonds at its next meal. A bonded pet that dies leaves its spirit with its
  owner (saved, still filling its slots): Abilities → *Call back a pet's spirit* (80 Veterinary, 80 Animal Lore, a bandage, 10 s
  standing still) brings it back with a tenth of its health; *Let a pet's spirit go* frees the slots. A traded pet starts its bond
  again; a stabled or ridden one keeps it. Online `pet { op: 'revive' | 'free' }`, rows `bond` / `bd` / `gh` (`docs/server/PETS.md`).
- **Discordance:** Enticement's second song. One creature, a boss too, attacks, defends and hits worse by 4% to 28% (from 100
  Enticement) for 10 + skill / 10 seconds; a failure turns it on the bard. Online `bard { op: 'discord', nid }` (`docs/server/BARD.md`).
- The target frame's Lullaby and Discord buttons named abilities that did not exist and did nothing; they are now Lullaby
  (Peacemaking), Entice, Provoke and Discord (Discordance), the last on bosses too.
- Tests: `tests/server/unit/pet-depth.test.ts`, a Discordance test in `tests/server/unit/bard.test.ts`, and a pet depth block in
  `tests/pet-smoke/run.py`.

## v0.297 — Sandbox batch: work orders, town price gaps, contracts and bounties, herald adverts, GM event tools

### Work orders: smiths, tailors and carpenters hand out crafting work

Owner call taken under "Lfg" (2026-12-13): ideas from after the old era are fine under our own names (`docs/STANDING_DECISIONS.md`).
SBX-3 from `docs/design/SANDBOX_AUDIT_2.md`, offline and online. Design: `docs/design/WORK_ORDERS.md`.

- A crafting keeper's shop has an **Orders** tab: once an hour per craft it offers one order sized to your skill. Small orders ask for 5,
  10 or 15 of one piece; large orders for a set (plate, helms, axes, leather, staves…) with 5 or 10 of each; better crafters get
  exceptional or coloured-metal / better-wood orders.
- The order is a tradeable `work_order` item. **Hand in** takes pieces a crafter made (unworn, plain, right quality and material) at any
  keeper of the craft; a finished order pays half the pieces' shop price (more for exceptional, material, large; at most 600 gold) out
  of the keeper's purse (D-03: a short purse keeps it waiting) and one reward: coloured ingots, better hides or woods, fine tools
  (300 uses) or one of five rare dyes no shop sells, sometimes in a dye tub. No stat or fighting bonus; no new gold.
- Rules `src/workorders.js` (`SF.WORK`, also on the server), panel `src/workorders-ui.js`; online `counter { op: 'order', act: 'take' | 'fill' }`,
  journal category `work_order` (a source within the purse). Wiki: Anniabreen page, "Work orders".
- Tests: `tests/server/unit/work-orders.test.ts`, offline smoke `tests/magery-smoke/workorders.js` (in the magery suite).

### Town price gaps: trade between towns pays

SBX-5 of the second sandbox audit (`docs/design/SANDBOX_AUDIT_2.md`), offline and online. Every town has goods of its own and goods it
lacks: Vespar lands fish, Mynoc digs and forges metal, Brackenwold fells timber and tans hides, Moonglen keeps reagents and scrolls,
Abeerdoom is the crossroads. A town's keepers sell what it has plenty of for less and pay less for it, and charge and pay more for what
it lacks (factors 0.8 to 1.25, never past the market's ×1.5 top), so carrying ore, fish, logs or crafted arms to the right town pays.

- One shared table, `shared/towntrade.js` (`SF_TOWNTRADE`), in the page and on the server (rules hash): `src/market.js` and
  `server/src/world/market.ts` / `economy.ts` price with it, through the living market's own curve (`SIM.mktPrice` takes the shop
  item's `tf`).
- The shop's Buy and Sell tabs say what the town has plenty of and what it wants. The wiki's World page has the table.
- No loop prints gold: the cheapest any counter sells is 0.68 of the list price, the most any counter pays 0.55
  (`tests/server/unit/towntrade.test.ts` checks every good of every shop against every town); every keeper still pays only from its
  purse (D-03 unchanged).
- `?gaps=off` turns the gaps off offline. Design: `docs/design/TOWN_TRADE.md`.

### Contracts and bounties on the notice boards (SBX-4)

Every town's notice board now carries contracts. Online, players post a **delivery** (any tradeable goods to any town's bank: a
craft or fetch order too), a **hunt** (slay N of a creature, taken up and claimed at the board) or a **bounty** on a murderer's head
(owner decision: only on a red). The bank holds the reward in escrow from the moment it is posted and pays it only to whoever does
the job, or back to the poster when the contract lapses (7 days) or is taken down; a 5 % posting fee (at least 10 gold) is a gold
sink. What the bank keeps for you (rewards back, bounties earned, goods delivered) is collected at any bank. Offline, the townsfolk
post three jobs a town a day. Design `docs/design/CONTRACTS.md`, server `docs/server/CONTRACTS.md`; the escrow had an independent
security review (one high and three medium findings fixed or documented).

- `tests/server/unit/contracts.test.ts` — the rules, the escrow online (deliveries, hunts, bounties, lapsing, cancelling,
  collecting), the one-writer rule of the row, the undo of a failed command, the saved row and the protocol.
- `tests/magery-smoke/contracts.js` — the townsfolk's contracts offline in Chrome (part of `tests/magery-smoke/run.py`).

### Herald adverts: pay the town crier to cry your words

Row SBX-7 of the second sandbox audit. At any town bank the panel offers **Town crier**: 8 to 90 characters of your own, for 1, 6 or
24 hours (50, 225 or 700 gold, bank first, then pack). The crier cries them, introduced with your name, on every second flavour call
while someone is in earshot. Online only (a crier has no audience offline).

- Limits: one advert per account per town, three live per account, six per town, five minutes between hirings; murderers refused.
  Swears, slurs, web addresses and shouting are refused; a Game Master can list every advert with its author's account and remove any
  (`/api/gm/heralds`, audited). The fee is a journaled sink (`herald`).
- Files: `server/src/world/herald.ts`, `World.heraldCounter`, `Roadlife.advert`, `server/src/gm/heralds.ts`, the bank panel in `src/online.js`,
  counter op `herald` in `shared/protocol.js`. Docs: `docs/design/HERALD_ADVERTS.md`, `docs/server/HERALD.md`.
- Tests: `tests/server/unit/herald.test.ts` (rules, journal, crier call, restart, GM removal, protocol); `living.test.ts` lists the new system.

### Game Master live events online

Sandbox audit 2, row SBX-8 (launch is around Christmas: live events need these). Online Game Masters now run events in the world,
all audited and all inside the roles of MP-09-02:

- **Moderators** (`event`): start and stop an event; raise a named group of 1-20 creatures of an existing species where they stand
  (or at a point), despawn it; place heralds (criers) who call the GM's line overhead, once or every N seconds; set out props from
  the town kit (banners, braziers, stalls…); go unseen (walking and searches keep it, any act shows you). Event creatures act like
  the wild, are never saved and drop nothing: no loot, no carving, no stealing, no taming, no summons.
- **Admins** (fresh GM sign-in, a reason): event chests (new items in a pile, an hour on the ground) and groups that carry their
  loot, both written to the economy journal as `gm_event` sources naming the GM, the reason and the event; one-off rewards are
  compensations (`/api/gm/grant`) with `event`. A chest's request id is applied once.
- Stopping an event takes its creatures, heralds and props away; a restart ends every event. Players see props through
  `welcome.gmdecor` and `combat { k: 'gmdecor' }`.
- Code: `server/src/gm/events.ts`, `server/src/gm/eventroutes.ts`, `server/src/world/gmevents.ts`; page `src/online.js` (GM menu
  "Live events"). Tests: `tests/server/gm-events.test.ts`. Docs: `docs/server/GAME_MASTER.md` "Live events",
  `docs/server/ECONOMY_LEDGER.md` (`gm_event`). Independent security review done; its findings are fixed in this change.

## v0.296 — Public houses and rune libraries: open your house to everyone, and let visitors travel from your rune tomes

SBX-2 (`docs/design/SANDBOX_AUDIT_2.md`), on top of the furniture and home stations steps: the era's player-run hubs, offline and
online. Design: `docs/design/HOUSING.md` section 5.4.

- **Public houses** (online): the owner's "Open it to the public" at the sign lets anyone walk in (the banned never; the ban list
  still holds). Everyone sees "House sign: … (public)"; the sign window says "A public house". The nearest town's crier calls it for
  a few game hours: "Hear ye! *name* near *town* stands open to all, with a rune library for travellers! Visitors welcome!"
  "Make it private" locks the doors again.
- **Rune libraries**: a rune tome locked down in a house is a rune library. Standing beside it (2.5 m, inside), whoever the house lets
  use it (anyone in a public house, its people in a private one) casts Rune Recall or Rune Gate to its places as if it were in their
  pack, spends one of its charges (no reagents, mana or Magery), or binds their own Recall scrolls into it as charges. Its places change
  only when the owner or a co-owner releases it. Travel into houses is unchanged: a library sends people out. Offline, your own house's
  locked-down tomes are libraries for you (`src/magic.js libTomes`).
- **Online** the server decides (`World.libraryTome`, `SF_HOUSING.libraryRefusal`): the storage view carries `lib`; `cast` takes `house`
  with a tome's `rune`/`tome` and `entry`; `house { op: 'bind' }`. A charge spent or bound rides the character's next write like any
  house item change and waits while someone else's change to that tome is unsaved. Journal: `spell.charge` (`detail.house`),
  `house.bind`. No protocol version change, no migration, no save change.
- Art: none new (the tome lies as the strapped book). No Ludo credits, no Blender.
- Tests: `tests/server/unit/housing.test.ts` (SBX-2: protocol, rules, the crier's line; a visitor's Recall, Gate, charge and bind in a
  public house; private houses, bans, Mark Rune), `tests/housing-smoke/library.py` (offline library: storage window, the Rune library
  window, the rune panel, a charge recall saved with the house, binding; the online storage view and sign).

## v0.296 — Home crafting stations: a forge, an anvil, a workbench, an alchemy table and a hearth in your own house

Second step of SBX-1 (`docs/design/SANDBOX_AUDIT_2.md`), on top of the furniture step: a house can hold its own crafting stations, as in
the era, offline and online. Design: `docs/design/FURNITURE.md` (SBX-1b).

- **Five stations** (`src/furniture.js`, `SF.FURN.STATIONS`): a small forge and an anvil (Blacksmithy 50 and 40, made at an anvil with
  tongs from iron bars), a workbench (Carpentry 40), an alchemy table (Tinkering 45) and a stone hearth (Carpentry 60). Or buy them:
  smiths sell the forge and anvil (miners the anvil), carpenters and bowyers the workbench and hearth, tinkers the workbench,
  apothecaries the alchemy table (900, 600, 350, 450 and 700 gold: dearer than making one, and a gold sink). Like all furniture they
  are tradeable, never bought back by merchants, and turn and nudge in the Storage window.
- **Locked down** in a house, each is that kind of crafting station (forge, anvil, workbench, alchemy still, cooking fire) for the
  house's owner, co-owners and friends while they stand inside it, never through a wall. An anvil still needs a forge within 2 m, so a
  home smithy is both. Visitors are told "Only the owner, co-owners and friends of this house may work there." The craft window says
  "Your forge and anvil", "Your workbench" and so on.
- **Online** the server is the judge (`World.homeStations`, `stationsOf(realm, actor)`); the `things` view tells each person inside
  whether they may (`w: 1`). No protocol version change, no migration, no save change. Shops in `server/data/economy.json` re-exported.
- Art: the game's own paintings (the mine forge, the anvil, the interiors' workbench, the town alchemy table, the inn fireplace).
  5 backpack icons in pack v1.0.9 (`tools/furniture/make_icons.py`). No Ludo credits, no Blender.
- Not in this step: a loom (there is no painting of one, and no yarn or weaving to do at it yet).
- Tests: `tests/server/unit/housing.test.ts` (SBX-1b), `tests/housing-smoke/furniture.py` (a home smithy, through the wall, someone
  else's house, the shops), `tests/backpack-smoke/icons.py` (pack v1.0.9, 326 icons).

## v0.296 — Furniture: carpenters furnish houses, and pieces can be turned and moved

First step of SBX-1 from the second sandbox audit (`docs/design/SANDBOX_AUDIT_2.md`), under the owner's standing "full blast" go-ahead:
houses stood empty because Carpentry made no furniture. Now it does, offline and online. Design: `docs/design/FURNITURE.md`.

- **25 pieces** (`src/furniture.js`, `SF.FURN`): Carpentry makes the stool, stacked crates, plain bench, wooden chair, wooden chest,
  barrels, small table, cabinet, long table, round tavern table, ale keg, bottle rack, cushioned settle, pantry shelf, writing desk,
  bookcase, curio shelf, bed, folding screen and laid banquet table (skill 0 to 70, at a workbench with a knife, from pine, some with
  iron shards or cloth); Tailoring makes a woven rug, a bordered red rug and a dress form; Tinkering a candelabra and a standing mirror.
  Each is an ordinary tradeable item (it can go on a player vendor); merchants do not buy furniture (`nosell`).
- **In a house** a locked-down piece stands as itself (`src/furniture-ui.js`: a placed, depth-sorted piece, the town kit's and the
  interiors' own paintings; a rug lies under everything), not as a floating icon. The Storage window turns it (chairs four ways, most
  pieces two: the second facing is the painting mirrored) and nudges it a quarter pace along the floor, never closer than 0.3 to a
  wall. A piece counts as one lock down. Furniture does not block walking, like the town's own benches and barrels.
- **Online**: `house { op: 'turn' | 'nudge' }` (value commands, owner and co-owners, journaled), the facing saved in the item's props,
  the spot in the row's x, y (`docs/server/HOUSING.md`); the `things` view carries `r`. No protocol version change, no migration.
- **Offline**: the facing rides the item in the house's save (format 11 unchanged; older saves load as they are).
- 25 new backpack icons (pack v1.0.8, cut from the same paintings by `tools/furniture/make_icons.py`). No Ludo credits spent.
- Not in this step: home crafting stations (SBX-1b, the section above); furniture as containers.
- Tests: `tests/server/unit/housing.test.ts` (SBX-1a: protocol, recipes, turn and nudge, journal, restart),
  `tests/housing-smoke/furniture.py` (run by `tests/housing-smoke/run.py`: crafted, drawn as itself, turned, nudged, stopped by the
  wall, released, save and reload, the online view).

## v0.295 — Dungeon art pass 3: four Ludo-made props for the barest dungeons

Four hero props made with Ludo (one reference image and one prop model each, 18 credits in all, with Asmax's go-ahead of 2026-12-13) and rendered with the kit camera: a barnacled drowned altar with a verdigris censer for the Sunken Bell (`sb_altar`, in the bell chamber), a gilded coiled-serpent throne for Gilt Maw (`gm_serpent_throne`, levels 2 and 3 and the hoard hall), a tall cracked gilt mirror for Liar's Keep (`kp_gilt_mirror`, all three levels and the court) and an abandoned ore crusher full of blue crystal for Hollowdeep (`hd_crusher`, all three levels and the Hollow Heart). They join the existing kits (`PASS3` in `tools/envkit/kit_blender.py`; `ludo_prop()` imports a GLB from `assets/art/ludo/dungeons/v3/`), are placed through the same `dunDress` lists on the same seeded streams (so no layout, spawner or chest moves) and cost one sprite each, so phone drawing is unchanged. World data re-exported. Before and after shots are in the project files under `dungeons/art-pass-2/pass3/`.

## v0.294 — Road quests: mid-level work in Mynoc, Vespar, Brackenwold, Moonglen and the outer fields

Owner approved ("Tak zrób", 2026-12-13): the starter lessons cover Abeerdoom well, so this pack sends characters with some skill out
to the other towns and onto the newer systems. Eleven quests, offline and online, each with a skill minimum (so a new character does
not meet them before the starter lessons), modest rewards (30 to 45 gold, some with bandages) and original names only.

- **Mynoc:** Brega's *Ore for the Forge* (6 iron ore, 3 bars handed over; Mining 10), Tollin's *Ratmen in the Old Workings* (3 ratmen;
  Tactics 10), Bess Kettleby's *Supper for the Shift* (4 cooked slices; Cooking 10), Wat's *A Horse of Your Own* (tame a horse;
  Animal Taming 25).
- **Vespar:** Bree Holloway's *Saddle Up* (after A Horse of Your Own: ride, then stable a pet; Animal Taming 25), Adda's *Word for
  Moonglen* (any boat, ferry or gate there, then a word with Sela), Merrin's *Cloth for the Wounded* (10 bandages, 5 handed over;
  Tailoring 10), Brother Lune's *The Drowned Dead* (4 drowned skeletons; Tactics 15).
- **Brackenwold:** Ash's *Arrows for the Wardens* (20 arrows, 15 handed over; Bowcraft 10).
- **Moonglen:** Magister Orrin's *The Lamps of Moonglen* (3 spells, then Astronomer Iska; Magery 20).
- **Abeerdoom:** Hale's *Footpads in the Outer Fields* (after The Cemetery Gate: 3 footpads; Tactics 10).
- New event `ride { op: 'up' }` (a horse mounted; `src/mounts.js`, `World.rideOp`). Quests with a `town` now export online whatever the
  town (`onQuestSource`), and the guild journal lists the road quests. Rules `MY1.0`..`FT1.0` in `server/src/world/quests.ts`.
- Tests: `tests/server/unit/quests.test.ts` (every quest, accept and claim, wrong creatures and wrong items refused),
  `tests/abeerdoom-smoke/run.py` block 10h (offline, every giver in their town). Docs: `docs/server/QUESTS.md`.

## v0.293 — The outer fields: footpads, starter leather and a gentler ramp round Abeerdoom

Owner decision 2026-12-13 ("yes" to starter armour drops and mid-level creatures 200–350 m round Abeerdoom). Before, the step
outside the starter grounds went straight from rats and hares (difficulty 15) to marsh hounds and road bandits (55–60).

- **Footpads** (`src/frontier.js`, a derived human like the road bandit, drawn from the wardrobe's new `footpad` role, no new art):
  difficulty 38, 40 hit points, half a bandit's bite, alone, never hidden, criminals (Snoop and Steal work). Six small footpad camps
  (two to a gate), lone footpads by the roads, more scattered by the fill.
- **Starter kit** (`SF.STARTER_KIT`, `src/equipment.js`): a footpad leaves one worn (35–80 %) piece of plain leather one time in
  three; studded now and then. Weights: leather cap 4, gloves 4, gorget 3, sleeves 3, leggings 3, tunic 2; studded gloves 1,
  gorget 1, sleeves .5, leggings .5, tunic .25. Rolled by `game.js killMon` offline and `server/src/world/items.ts rollLoot`
  online from the same table; the species' `kit` chance is exported in `population.json`.
- **The outer fields pass** (`src/wilds.js wildsBand`, own seeded stream after the spread pass): 230–285 m from a gate holds only
  bridge creatures (difficulty 25–50: reed boars, cougars, bog slimes, mud snappers by biome, and footpads); the 32 stronger posts
  that stood there (hounds, bandits, the wandering dead) move out to 285–400 m, one at a time, keeping their old keys at cap 0 (old
  saves load); the band is filled until no point is more than 55 m from a bridge post. Boot cost about 30 ms.
- Server data re-exported (`tools/export-world.py`, `tools/release-manifest.js`). Player wiki: the new-player tips mention the outer fields.
- Tests: `tests/world-smoke/wilds.py` (inner fields hold nothing above diff 50, moved posts keep keys, camps at every gate, no gap,
  ~1 in 3 footpad kills leave worn starter leather), `tests/server/unit/starter-kit.test.ts` (table, online drop rate, export,
  HUMANOID parity). Population-dice tests made robust to the new spawners: `camp-trips.test.ts` (Kragmaw's road cleared of strays),
  `adventurers.test.ts` (a prey that does not bolt), `journeys-dungeon.test.ts` (Cy put on the body's level).

## v0.292 — Houses: deeds paid from the bank too, ruins lie an hour, a default name follows the new owner

Three calls from the online playtest of v0.287 (owner's standing rule: the recommended option), recorded in
`docs/STANDING_DECISIONS.md` "Houses: three playtest calls":

- **Deeds from the bank**: the architect takes a deed's (or a vendor contract's) price from the backpack, then the bank
  (`server/src/world/economy.ts buyDeed`), as the lock change does; carrying 30,000 gold in coin was 30 kg. The journal row splits the
  pack and bank parts. Tested live: 26,646 from the pack and 3,354 from the bank.
- **Ruins lie an hour**: a fallen house's piles last `SF_HOUSING.RUINS_LIFE_S` (3,600 s, was 10 minutes), also through a restart
  (`server/src/world/ground.ts` knows a `ruins of ` pile; an ordinary pile is still held to its 10 minutes).
- **House names**: when a house is given or sold, a name that is still the old owner's default ("Halden's timber cottage") becomes the
  new owner's; a chosen name stays (`SF_HOUSING.defaultName`, `nameAfter`; put back if the database refuses the transfer). Tested live: a
  gift renamed it "Wrenna's timber cottage".
- Tests: `tests/server/unit/housing.test.ts` (bank payment, names on gift, sale and a refused transfer, a kept custom name, the ruins'
  hour), `tests/server/unit/ground.test.ts` (the ruins keep their hour through a restart). Player wiki updated.

## v0.291 — Online playtest of houses, riding, taming and pet trading: four fixes

Two real browser clients (a desktop and a phone) played tonight's online features end to end against a local server, with server
restarts in between: house storage (lock downs, a secured lockbox and what is in it), the weekly upkeep (purse, then the bank as a
promise settled at the next login), selling a furnished house through the trade window, giving it away at the sign, turning it back
into a deed, the architect's 70 % buy-back, a neglected house falling into ruins, buying and riding a horse, taming a wild Bestiary 2.0
horse and selling it through the trade window. Gold, items, pets and houses all came through every restart, and `auditSupply` found
no drift beyond the gold added by hand for the test. Fixed:

- **Accepting a house given at the sign did nothing online**: the offer window's Accept and Decline buttons carried `data-a="1"` /
  `"0"`, which the online click filter (`src/online.js`, actions it does not know) held back. They use `data-hso` now
  (`src/housing-ui.js hsOfferShow`).
- **Keys swallowed online**: the online key filter stopped every key it did not know, so **R** never mounted or dismounted, and while
  placing a house **R** (Turn) and **Enter** (Place) did nothing (only the buttons worked). The ride key (`act:ride`, R by default) now
  calls `rideToggle` online, and the placement keys (R, Enter, `[`, `]`) pass to `src/housing-ui.js` while a house is being placed.
- **The Interact button never opened a door online** (a phone's only button for it): it went straight to `owInteract`, while only the
  E key checked for a door first. Both now go through `owInteractNear` (the house door or the world door beside you, else as before).
- **A gallop was about 1.9 × a foot run, not 1.45 ×** as the design (`docs/design/MOUNTS.md`), `SK.RIDE` and the shipped notes say:
  `shared/movement.js ctxFor` and `src/game.js playerMove` multiplied the mounted walk factor in twice. Now `SF.SPRINT × RIDE.sprint`
  on both sides (measured online: walk 5.3, gallop 7.5 tiles a second); `tests/server/unit/mounts.test.ts` checks the exact figure.
  `server/data/release.json` regenerated (the rules hash).
- The trade window no longer says "Nothing yet." above an offered pet or house.

Report and screenshots: `/mnt/project-files/playtest-online-2026-12-13/` (project files, not the repo).

## v0.290 — Small leftovers: cemetery loot online, caravel foremast, GM Shift+F5

- **Online cemetery loot.** A creature of a town cemetery's spawner now leaves the same extra first loot online as offline (`server/src/world/cemetery.ts`, mirroring `CEM_LOOT`; a lich always leaves one enchanted weapon). A unit test fails if the two tables drift.
- **Caravel foremast.** The caravel's second mast is in the shared ship rules (`SF_SHIPS.parts(...).fore`), so nobody walks through it, offline or online.
- **GM Shift+F5** opens and closes the Game Master menu for a signed-in GM (no login bypass).
- Bestiary 2 horse note no longer says it cannot be ridden.

## v0.289 — Greenhand guides (UOR-9c)

The classic companion programme, online, under our own name. A Game Master appoints trusted, experienced players as **guides** (GM tools → *Greenhand guides*: **Make guide** beside a player online; never a Greenhand or the GM's own account). A guide's name carries the tag **(guide)**. A Greenhand who wants a hand opens **Help** and presses **Call a guide**, with a few words if they like; every guide in the realm hears it in their journal and sees it in their own Help window, one **answers**, and the Greenhand is told who is coming. The guide may **step to the Greenhand's side** once per call (out of combat, innocent, never into a dungeon level, an upper floor, a deck or someone else's house; at most four steps an hour) and **step back** within ten minutes, so it is help and not free travel; every step is recorded for the Game Masters. A call ends when the guide finishes it, the Greenhand withdraws it or leaves, or after 15 minutes; a guide who leaves hands the call back. Server: `server/src/world/guides.ts`, `server/src/gm/guides.ts`, migration `20261213030000_account_guides.sql` (`game.accounts.guide_since`), protocol `guide { op }`. Design and decisions: `docs/server/GUIDES.md`. Tests: `tests/server/unit/guides.test.ts`, `tests/server/guides.test.ts`. Wiki: Greenhand → Guides.

## v0.288 — Player houses in the single-player game (MP-08h-08)

The offline game now has houses, on the same rules and plans as the online realm (`shared/housing.js`). Oswin Marl at Beam & Measure in Mynoc sells the deeds (timber, fieldstone and whitewashed cottages, timber and granite halls, the corner house) and the surveyor's rod, from your pack then your bank, and buys an unused deed back for 70 %. Unroll a deed in the wilds and the survey ghost is judged in the game: the same housing mask the server uses (made once, about two seconds, the first time you unroll one), other houses and anyone standing there. Place builds the house from the town kit; you, your pets and your companion step out to its door.

- **One house per character**, and its door opens for you alone: no keys, lists or rekeying offline. Townsfolk never open a house door and creatures are walled out.
- **The sign** (stand inside or by the door): rename it, **lock things down** (they stay where you set them and across saves, up to the plan's lock downs; goods only, gold belongs in the bank), fill the **upkeep purse** (up to 8 weeks ahead), pay unpaid weeks, or **take the house down** for its deed, with the purse and everything locked down back in your pack.
- **Upkeep on play time**: a week's fee (4 % of the deed) falls due after each week of play, never real time, paid from the purse then your bank. Four unpaid weeks, or 90 days of play without coming within 12 m, and the house falls; what it held lies in the ruins at its door.
- **Save format 11**: the save gains `houses`. An older save gets an empty list and is kept once as `shardfall.save.v1.prev10`. Offline houses never go online.
- Files: `src/housing-offline.js` (new), hooks in `src/housing-ui.js` (the offline branches of the survey and place), `src/game.js` (door, tick, overlay, save, boot, migration), `src/living.js`, `src/mynoc-people.js`. Design: `docs/design/HOUSING.md` §9.2.
- Tests: `tests/housing-smoke/offline.py` (run by the housing CI job through `tests/housing-smoke/run.py`): buying, the survey, placing, the door, lock downs, the save and reload, a format-10 save's migration and backup, upkeep paid, the fall into ruins, taking it down, one house per save.

## v0.284 — House upkeep and the fall (MP-08h-05)

## v0.287 — Houses change hands: back into a deed, given away, sold furnished through the trade window, deeds bought back (MP-08h-06)

Player houses can now change hands (online). At the house sign the owner can **turn the house back into its deed**: standing inside, a minute out of combat, with nothing locked down or secured, no hired vendors and no upkeep owed; the running week's upkeep so far is settled, the house comes down and the deed (and whatever gold is left in the upkeep purse) goes into the backpack, or the bank if the pack is full. The owner can also **give the house** to someone standing within 3 m: they get an Accept / Decline window for 30 seconds; on accepting the house is theirs, its friend, co-owner and ban lists are cleared, the locks are changed and the new owner gets two new keys (old keys open nothing). An account that already owns a house cannot take a second. Mynoc's architect now **buys deeds back** at 70 % of the price (a timber cottage's 30,000-gold deed fetches 21,000), so a house can be sold for gold by folding it into its deed and trading the deed in the ordinary trade window, or by selling the deed back. The demolished house's row is deleted in the same database write that gives the owner the deed; a gift is written with the new owner's keys and, if the database finds their account owns a house in another realm, everything goes back. **A house also sells as it stands, through the trade window:** the owner presses **Offer title deed** in an open trade; the buyer sees the house's name, place, contents count and upkeep purse and offers gold or items; when both accept, the house passes **furnished** (lock downs, secure containers and their contents, the purse), with the lists cleared, new locks and two keys for the buyer, in the same one database write as the gold and items, so nothing is duplicated or lost. The buyer's account must own no house (read again from the database when the deed is offered); if the database still refuses it, the whole trade goes back. Not in this step: houses in the single-player game (#460). Design `docs/design/HOUSING.md` section 8; server `docs/server/HOUSING.md` "Demolish, transfer, buy-back", `docs/server/TRADE.md` "Houses". Security-reviewed. Tests: `tests/server/unit/housing.test.ts`, `tests/server/housing.test.ts` (PostgreSQL).

## v0.285 — Combined train: starter quests, riding, taming online and pet trading

One integration train of #453, #463, #461, #462 and #464. Each part below keeps its own notes.

### Sell or give a pet through the trade window (UOR-3g, pets)

The Renaissance era's secure pet trading, online. Open a trade with another player and press **Offer** beside one of your pets under **Your pets**: it shows on your side as a pet deed (its kind and how content it is), and the other player puts gold or items on theirs. When both accept the same offer, the pet follows its new master, its loyalty and hunger kept, with the items and gold in the same one database write (the pet rows were already part of the trade's pair write), so a pet can never end up with both players or with neither.

- Which pets: your own, alive, within 8 m of you, at least "somewhat content" (the era's loyalty check: feed a hungry pet first); never a summon or a loaded pack animal; up to 5 on one side. A pet that dies, runs wild, goes hungry, is stabled or wanders off while the window is open leaves the offer as a new revision, so both must accept again.
- The new master needs a free follower place: nobody ends a trade with more than 5 pets (a one-for-one swap at 5 is fine). No taming check on the buyer, as in the era; a hard pet obeys by the usual control chance.
- The journal's `trade` row lists the pets that changed hands; the pet is redrawn for everyone as its new master's.
- Online only (offline has nobody to trade with). Selling a house the same way waits on housing step 6 (MP-08h-06).
- Protocol: `trade { op: 'pet' | 'unpet', id, pet }`, no version change. Docs: `docs/server/TRADE.md` "Pets"; wiki Taming page "Selling and giving pets". Tests: `tests/server/unit/pet-trade.test.ts`.

### Server taming data: every offline-tameable creature is tameable online

The server never loads `src/bestiary2.js`, so the Bestiary 2.0 kinds had no taming minimum online (horses, bears, wolves, cows and the rest could not be tamed there). `SK.B2_TAME` in `src/skills.js` now carries each kind's base kind and official minimum for both sides; diets follow the base kind. Newly tameable online: great hart 59.1, black bear 35.1, grizzly bear 59.1, timber wolf 23.1, grey wolf 53.1, dread spider 95.1, cougar 41.1, horse 29.1, cow 11.1, sheep 11.1, alligator 47.1. `tests/bestiary2.test.js` fails if the table drifts from the offline derivation or a kind is missing from the server species; `tests/server/unit/pets.test.ts` checks each kind is tameable by the server rules. Control slots and pet rows already work from species data, so nothing else was needed.

### Riding horses (mounts, UOR-5c)

Every stablemaster now sells a riding horse (550 gold), and any horse you own (bought or tamed, Animal Taming 29.1) can be ridden: walk up to it, tap it and press **Ride**, or press **R**. Mounted, your walk is a foot run and a gallop is faster still for half the stamina; **R** or **Dismount** gets you down. A blow of a quarter of your health or more may throw you, and you fall when you die (the horse waits beside you). You cannot ride onto a ship; the ridden horse travels with you and still counts as a follower. The lance's mounted charge (+25 % damage) now works. Offline and online (`pet { op: 'ride' | 'dismount' }`, `combat { k: 'ride' }`, the row kept in the pets column with `rd: 1`, no migration). The art is a stand-in (the horse's own sheet with the rider in the saddle) until the riding renders are made on the owner's PC. Design: `docs/design/MOUNTS.md`. Tests: `tests/server/unit/mounts.test.ts`, the mounts part of `tests/pet-smoke/run.py`.

### Playtest of v0.281: three starter lessons a new character could not finish

- **Mend What Wears (RP1):** Tobias's practice dagger came at 55 % condition, a repair difficulty that gave a character with Blacksmithy 0 no chance at all, so the three kits were always lost and the lesson could never be done (offline and online). The dagger now comes at 85 %: about six tries in ten succeed at Blacksmithy 0. `server/data` re-exported.
- **A Note for the Road (NT1):** a banker wrote notes only from 1,000 gold, which no new character has. The smallest note is now 100 gold (`SF.NOTE.MIN`, game and server).
- **Fish on the Fire (CK1):** the Fish Hall has no fire and the guide arrow pointed at Dunstan; it now points at the Castle Kitchens hearth, the capital's public cooking fire, and the step says so.

### Eight more starter quests: gates and boats, the notice board, escorts, parties, guilds, house land, vendors and Help

Abeerdoom's keepers teach the systems that had no lesson yet (`GQD` VY1, NB1, ES1, PT1, GD1, HS1, VD1, HL1; 10 to 20 gold each, original names): Magister Vell Arrant's **Roads of Light and Water** (a moongate, boat or ferry there and back), Aldous Penwright's **Word on the Board** (pin a notice), **Safe Passage** (take on a traveller and bring them safely) and **The Roll of Guilds** (read the guild roll or join a guild), Sergeant Hale's **Shoulder to Shoulder** (join a party), Edwin Hartwood's **A Plot of One's Own** (survey land with a surveyor's rod and find land good for a house), Hal Brightwater's **Another's Stall** (buy from a hired vendor) and Wendel Crane's **Where to Turn** (open Help). Parties, guilds, houses and vendors exist only online, so those four are shown offline but given only online. New quest events `voyage`, `board`, `escort`, `party`, `guild`, `house`, `vendor` and `help`, counted by the game offline and by the server online (`server/src/world/quests.ts`); anyone may now read the guild roll at a bank; the batch 3 and 4 errands now show under their keepers in the journal. Tests: `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke` block 10g.

## v0.282 — Server deployment ready for one click (Fly.io + Supabase)

Nothing is deployed or bought: these are the files the owner's launch needs, checked in a sandbox. Step by step: `docs/server/LAUNCH.md`.

- `server/deploy/`: Fly.io configs for staging and production (exactly one Machine, Frankfurt, `/api/health` check, 30 s to save on stop, migrations as the release command), `deploy.sh` (`secrets`, `check`, `deploy`, `status`; refuses a second Machine, smoke-tests health and readiness), a secrets template listing every value and where it comes from, and a checker that runs the server's own config rules on it.
- **Actions → Deploy server**: manual one-click deploy to staging or production; production takes an encrypted backup first.
- **Database backups** workflow: daily `age`-encrypted copies to Cloudflare R2 (8 daily, 5 weekly), and a monthly drill that restores the newest copy into an empty database and compares it. Off until switched on.
- Fixes found on the way: the server image did not contain the 3D player and NPC sheets (online players would have drawn no figures); Supabase's own database CA can now be trusted (`DATABASE_CA_CERT`) instead of turning certificate checks off; `TRUST_PROXY` takes a hop count (`1` on Fly.io), because `true` let a client choose its own address for the per-address limits.

## v0.280 — Server: road encounters no longer slow the tick over an hour (QA-434 soak)

The 2-hour 200-bot soak's tick doubled (8 → 17 ms) over its first hour. Cause: the Living World's road encounters (pilgrims, pedlars, herds, packs, brigands) stay while anyone can see them, so beside idle characters they build up to their cap (3 for every 4 characters online), and every one of them listed all characters and asked who could see each member on every tick: a cost of encounters × characters that grew all hour (0.9 → 3.3 ms a tick by 21 minutes in a local soak, still climbing). Two fixes: (1) the characters are listed once a tick for all encounters, each member's nearest character is found once, and an encounter past its time checks whether it may leave twice a second (`ROAD.leaveEvery`); (2) as in the offline game (at most 3 encounters about the player), nobody gets a new encounter while `ROAD.cap` (3) are already within `ROAD.aroundR` (60 m) of them, so a character who stands still no longer gathers them slot after slot. Encounters still come in out of sight and leave once nobody can see them. Regression tests in `tests/server/unit/roadlife.test.ts`.

## v0.279 — Five more starter quests: the bench, the fire, notes, the stable and worn gear

Abeerdoom's keepers teach five more systems, offline and online (`GQD` CR1, CK1, NT1, ST1, RP1; modest rewards, original names): Edwin Hartwood's **A Shepherd's Crook** (crafting at a bench, after Timber for the Hearth), Dunstan Reel's **Fish on the Fire** (cooking, after A Line in the Water), Aldous Penwright's **A Note for the Road** (write and cash a bank note, after A Safe Place for Gold), Rolf Tanager's **A Stall for a Friend** (board and collect a pet, after A Gentle Hand) and Tobias Ironhand's **Mend What Wears** (mend the worn practice dagger he hands over, with kits). New quest events `stable` and `repair`, and `trade` now carries `note` and `cash`; the server counts the same acts (`server/src/world/quests.ts`). Tests: `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke` block 10f. Still without a lesson: ferries, notice boards and escorts, parties and guilds, housing deeds, hired vendors, the Help menu (`docs/design/ABEERDOOM_TUTORIAL_QUEUE.md`).

## v0.278 — QA #434: notice boards load with unique notice ids (QA-005)

- A saved board whose notices repeat an id (a malformed or migrated row) loads with a new id for each repeat, in pinning order, so the same repair happens on every load, nothing is lost, and every author can take their own notice down (before, the second author was told "That is not your notice to take down"). Past the realm's bound the newest notices are kept, not the first in the row. `src/boards.js` `SF.BOARD.load`, game and server. Test: `tests/server/unit/boards-qa434.test.ts`.

## v0.277 — Painted icons for the last 49 items, jewellery included

Every backpack item now has a painted tile. QA #434 found 49 items still drawing a plain category symbol; they are painted now, in the same dark painterly style as the rest of the pack.

- **v1.0.7 icon pack** (`assets/backpack-icons/v1.0.7/`): mithril ore and ingot, bank note, three poisons and the greater draught, fish stew, meat pie, feast, lockbox, trapbox, key, sextant, spyglass, clockwork, map pen, scribe pen, blank map and scroll, local, city, sea and world maps, treasure map, message in a bottle, kindling, bedroll, seven hides, bone, dragon scale, ring, bracelet, necklace (jewellery has a painted tile at last), the six house deeds, vendor contract and both ship deeds. 64 px tiles in `icons_64/`, the Ludo originals in `ludo_src/` (they are downloaded here because Ludo links expire after 7 days). Painted with Ludo `createImage` (item icon, digital painting), 25 credits for 50 images (49 icons and one redo of the bracelet). No Blender.
- The atlas grows to 1024 x 1216 (296 icons); `tools/embed_backpack_icons.py` includes v1.0.7. Jewellery takes the metal's tint through the existing material tinting.
- `docs/art/GEAR_ASSET_EXCEPTIONS.json`: the ring, bracelet and necklace bag exceptions are gone; `docs/art/GEAR_ASSET_TABLE.tsv` regenerated. `tests/backpack-smoke/icons.py` now expects v1.0.7 and 296 icons.
- Still for the owner's PC: jewellery paper doll and world models (Blender renders go to the PC, nothing was rendered in the cloud).

## v0.276 — Online windows keep off the helm bar and the player frame (QA-434 W4)

- The "House sign" button also hides while any window is open (it lay over the vendor's Collect button); on a landscape phone the helm bar hides while a window such as the hold is open.
- On a landscape phone a window starts right of the player frame (HP, stamina, mana) and narrows to stay left of the action buttons.
- On a tablet held upright the online bar sits under the player frame instead of over it.
- QA-434 W4 checked the online vendor windows and the helm bar end to end against the local stack; the rest worked. Findings are on issue #434.

## v0.281 — Merge train: gold sinks, monster spread, Steam Deck, QA journeys, item matrix, ship art, soak bots

One build for #448, #449, #450, #440, #442, #439 and #372 (#446 left out). Each part below.

### Gold sinks: paid repairs at every crafting keeper, and an economy sim that plays like players
- Every keeper who works a craft mends kit for gold in a new **Repair** tab, offline and online: armourers and smiths (metal), tailors and tanners (cloth and leather), fletchers, bowyers and rangers (bows), carpenters (wood). The price is the condition missing × 0.5 % of the piece's shop price a point (at least 2 gold); a repair may cost a little maximum condition, as any repair. Mynoc's armourer, the only one before, charges the same as the rest (it was half). Online: `counter { op: 'repair', at, item }`, journal sink `repair`, the price into the keeper's purse up to its cap (D-03 unchanged).
- `npm run test:economy` now plays warriors, archers and mages: arrows and reagents bought and used, kit worn by every fight with the server's wear numbers and mended or replaced in town, house deeds bought; `--simple` keeps the old run. 30 game days: sinks take back **34.7 % / 30.4 %** of new gold (seeds 434 / 1; 33.1 % / 25.0 % without house deeds), against **6.8 %** before; supply growth at the end falls from +4.4 % to +3.1 % a day. Decision and table: `docs/design/GOLD_SINKS.md`.
- Wiki: a "Repairs at a keeper" section on the world page.
- **Tests:** new `tests/server/unit/repairs.test.ts`; `economy-sim.test.ts` checks repairs, arrows and casts.
### Monsters spread across the whole world, harder the further out

A survey of every overland spawner (offline and the server export, identical) found strong beasts at a town wall (an ogre camp with a cyclops 20 m from Mynoc's town ground), stray posts on top of named camps and dungeon mouths (a grizzly and bandits 11 m from Wyrmhold's mouth, an ettin, an earth elemental and bandits on Kragmaw's patrol road), a flat difficulty ramp and a few empty stretches. A new pass in `src/wilds.js` (`wildsBalance`, own seeded stream, existing creatures only) keeps anything stronger than difficulty 65 at least 130 m from town ground, clears 42 m round every named camp, fills the wild land that lay more than 85 m from any hostile post, and gives every deep wild cell (over 260 m out) a strong single. Moved posts keep their keys at cap 0, so old saves load. Strong or deadly share of the hostile cap: 4.5 % → 0.4 % at the wall, 23 % deep out; empty wild land 3.0 % → 0.3 %. Server data re-exported. Test: `tests/world-smoke/wilds.py`.
### Steam Deck: controller play and a Handheld interface size
Controllers work in the browser (`src/gamepad.js`, Gamepad API): left stick walks (LT runs), A interacts or presses the highlighted window button, B goes back, X arms swings, Y War / Peace, RT next target, LB / RB backpack and character, D-pad hotbar 1–3 and bandage, View map, Menu options, L3 Say, R3 journal; the right stick moves a highlight through the open window. Each button sends the game's own key, so offline and online behave as the keyboard does and rebound keys move with their buttons; windows never stop the walk. Options › Window size gains **Handheld** (windows ×1.3, HUD ×1.25), chosen once by itself when a Steam Deck's own controller is seen on a 1280 × 800 screen. Options › Key bindings lists the buttons. Wiki Controls page: controller table, Playing on Steam Deck, keys brought up to date. Test: `tests/gamepad-smoke/run.py` (fake gamepad; in CI).

## v0.275 — Phone UI: windows clear of the action buttons, 40 px targets, compact Backpack chips Online (stacked on this): the online bar's buttons are 40 px on touch screens; the Character window keeps its title clear of the bar; the hotbar, bar page, Interact and Cancel buttons are back online once the server holds items; the house placement bar sits low on a landscape phone instead of over the online bar; tablet buttons are 40 px; the turn-sideways gate is for phones only and stays away once dismissed.

QA-434 W3. On a phone, windows open to the left of the action buttons and minimap (Spellbook, Skills, Journal, Options), every button is at least 40 px (helm bar included), the Backpack's two chip rows become one row that scrolls sideways, and the Say bar stops short of Sprint and Peace. Findings: issue #434.

## v0.274 — QA #434: ships carry everyone exactly, and nobody is left in the open sea

- QA-001 / QA-006: a ship's step reports where she ended minus where she began, the snap to a tile middle after a "one" order included, so characters, pets, bodies and piles keep the same spot of her deck (they drifted by up to half a tile, and a pet or a pile could end over the water). `shared/ships.js` `S.step`, used by the game and the server.
- QA-003: a long step (a slow frame offline) is checked along its way in half-tile stretches, never only at its end.
- QA-008: only an order's own words are orders (`S.move`, own-property lookups): "constructor" and the like are speech, not orders.
- QA-009: a ship that sinks far out at sea (no land within 40 tiles, more than half the open sea) puts those aboard on land: online the character's own town and a pet beside its master; offline beside the nearest shrine. They were left standing in the water.
- QA-010: a passenger moved back onto the deck by the land check is put in the server's spatial grid at that final place.
- Tests: `tests/server/unit/ships-qa434.test.ts` (6), `tests/ships-smoke/run.py` step 10.

## v0.272 — House sign and hold window fixes

- The floating "House sign" button hides while the sign window is open (it sat over the window, worst on phone).
- Online, a window under the online bar is placed below it (or above it when the bar is at the bottom), so the bar no longer cuts off its title.
- The ship hold window's title no longer shows `&#39;` for an apostrophe (it was escaped twice).

## v0.271 — Music for every city, fights and travel

Ten more original cues. Abeerdoom, Mynoc, Vespar, Brackenwold and Moonglen each get their own daytime theme; fights in the open, underground and in Wyrmhold have their own combat cues (they start within half a second of the first blow and last until ten seconds after the last one, and a fight no longer ducks the music); roads and open country by day get two travelling cues. Each area still rotates through its list, never the same cue twice running. About 14 MB more MP3 and 11 MB of AAC for the web build, loaded only when an area asks. See `docs/Shardfall_Audio.md`.

## v0.271 — Daytime town music

Towns by day get their own cue, Market Morning (lute and recorder, an original tune), first in the town playlist beside the older cues. It completes the second score of ten cues.
### The beacon quest online again (MP-05-10c re-land, QA-434 W1)

- **A Light for the Quay works online.** Quaywarden Brann gives a dry wick (and a spare when one is lost), your own wreck crab rises at the Shore Beacon, the wick lights it in one journaled write, and he pays 40 gold and 5 bandages once. This was built in PR #321 but merged into a branch that had already landed, so it never reached `main`; this re-lands that commit onto v0.270.
- The dry wick is now a rules item (`src/rules.js`), so the server knows it; `tests/server/unit/item-matrix.test.ts` checks every item, material and quality online and offline.
### Ship art from Ludo

Player ships are drawn from a Ludo-made medieval cog instead of a flat deck: hull and deck under everyone aboard, mast and sail over them (see-through while you stand aboard), four facings, sloop and caravel. Rendered in Blender (`tools/ships/`), packed into `src/ships-art.js`; docs/art/SHIPS_V1.md. 4.5 Ludo credits. Rules, footprint, planks and the helm bar are unchanged.

### Server: a bot population with roles, ramps to 250 and soaks (MP-10-01)

A crowd of bots that play like players, to test the online server for hours (`docs/server/LOAD_POPULATION.md`). Tests and tools only: the game and the server are unchanged.

- Seven roles over the real gateway: hunters, walkers, miners, traders, bankers, talkers and characters who keep logging out and back in.
- `npm run test:soak` ramps 25, 100 and 250 bots, or holds a soak (2 h, 24 h), and judges each stage on the server's own numbers (tick time, overruns, command latency, save queue, memory drift, errors, disconnects). It writes a JSON report.
- Measured in a 4-core cloud container: 250 bots at 13.9 ms a tick (p99 24 ms), one overrun in 2 400 ticks, no errors or disconnects.
- A manual `Soak (manual)` workflow runs a ramp or a soak of up to 5 hours on GitHub; a short 14-bot run is part of the server tests.

## v0.270 — Escorts over the water, on the road and across a restart (UOR-1d follow-up)

Travellers at the banks now ask for Brackenwold and Moonglen too (a small fare more): the ferry and the boat carry the traveller along with you. A traveller can be cut down: hostile and territorial creatures go for them when they are the nearer of the two, and at no health the escort fails (no fee, no rest to wait). A journey survives a lost signal, a reload or a server restart (ten minutes): the traveller steps out beside you again with their health and nerve as they were. Offline and online. Design: docs/design/BOARDS_AND_ESCORTS.md.

## v0.269 — Ships keep to the sea; town standards and the Greenhand's banner stone

Follow-ups from the v0.266 playtest (choices taken by the recommended route; the owner may change them):

- **Ships launch and sail only in sea and harbour water** (UOR-6): a hull may lie only on water of a body wide enough to sail, never
  Abeerdoom's castle moat, a town river or a narrow creek. One rule for the game and the server, `SF_SHIPS.openSea` (water within
  `NAV_R` 6 tiles of water at least 6 tiles from land). Small boats, ferries and the royal packet are unchanged. A ship already lying
  in a moat or river keeps her place and can still be dry-docked.
- **Town standard pedestals** (banner war, BW-02) are drawn at the banner stone's scale in the strongholds' stone: two worn steps, a
  capstoned block with a carved mark and the holder's stud, an iron socket, a crossbar and a hanging standard in the holder's colours
  (bare: an empty socket and a hanging chain). Procedural, no new sprites.
- **Banner stone:** a Greenhand sees Swear greyed out, with "Greenhands cannot join the war" and how the standing ends, instead of a
  button the server refuses.

## v0.268 — Playtest fixes: ship, vendor, book and Say buttons online

A pre-launch playtest of v0.266 (offline on desktop and phone, online against a local server; findings in the project's
`playtest-2026-12-12/FINDINGS.md`).

- **Online, many buttons did nothing** but say "Not available online yet": the online click filter (`src/online.js`) holds every
  action it does not know, and these were never added to it. Ships: Place on a deed, the shipwright's Buy and Sell, the helm bar,
  the hold. Player vendors: every button (place, buy, stock, price, take, give, collect, rename, dismiss). Opening a book or a
  dye tub and turning a book's pages. The phone **Say** button (phone players could not speak online). The lesson length chips
  ("train to") at a teacher, the item pop-up's Stats and Compare, the skills view toggles, the bag style and the key settings.
  Their handlers already speak to the server online, so they now pass (`OW_PAGE_ACTS`).
- `tests/check-build.py` now fails when a button action is neither routed by the online click filter nor listed there as
  offline-only, so the next online feature cannot ship with dead buttons.
- Phone, landscape: the message log stopped running down under the Say button; it keeps its newest lines above it.
- Reading a bottled letter online no longer depends on the offline-only map pins.

## v0.267 — The banner war: side traps, spells on hired guards (BW-08b)

- **Side traps** (online only, `docs/design/BANNER_WAR.md` §9 and §14): a sworn tinker (Tinkering 90) sets a saw, spike, gas or explosion trap where they stand, near a standard their side holds or in their own stronghold, for war marks, iron ingots and (gas, explosion) a greater poison or a cinder flask; 15 a side. Traps harm only the side's sworn enemies; their own side always sees them, enemies only with Detecting Hidden, and Remove Trap 80 disarms one (a slip sets it off). The setter or the commander takes one up. Setting is atomic like sworn gear (held until the setter's item write carries the banner row); the row is now version 4 (older rows load). New banner commands `trap { kind }` and `disarm { trap }`; the page has a Side traps window and draws the traps it is told of.
- **Spells on hired guards**: bolts, Mindburst, Delayed Explosion and areas anchored on a guard land on him only from his side's sworn enemies (his own Resisting Spells); areas, cinder flasks and fire fields reach every enemy-side guard inside them. Other spells do nothing to a guard and stay held.
- Tests: `tests/server/unit/banner-traps.test.ts` (9), two conservation cases for an atomic trap in `tests/server/conservation.test.ts`.

## v0.265 — Online: boats, ferries and the moongates (UOR-1e)

The boat captains, the ferry crew and the public moongates now work online, as they do offline (`docs/server/VOYAGES.md`).

- The captains and ferry hands stand at their piers on the server. Walk up and tap one to sail to the other end of their route, free: the ferry across the strait, the boats between Vespar and Moonglen, the packet between Vespar and Saltmarsh Quay, and the royal packet from Abeerdoom.
- The dead are turned away, and nobody sails in the middle of a fight. Overloaded or rooted characters stay put, as with Recall.
- The public moongates open the same picker; Travel steps you out beside the gate you chose. Pets that follow you catch up by themselves.
- New client message `voyage { at }` / `voyage { to }` (no protocol version change); `server/data` re-exported with the captains (`economy.json`, kind `boat`) and the routes and moongates (`resources.json` `voyages`).
- Test: `node --import tsx --test tests/server/unit/voyages.test.ts`.

## v0.265 — The royal packet lands at Vespar; Skara Bryn becomes Brackenwold

- The royal packet from Abeerdoom now lands on Vespar's pier, beside the other boats, instead of in open water about 325 tiles west of the town. Mate Corwin Tidewell waits there and sails it back to the Royal Docks. Offline and online agree (`server/data` re-exported).
- Skara Bryn, the forest town of rangers across the strait, is renamed **Brackenwold** everywhere players see it (signs, gates, zones, NPC names and speech, the cemetery, character creation, the wiki, docs). Its old name was too close to a classic town's (owner rule: only the game's own names). Internal ids (`skara`, `skaraland`, `skara_*`) stay, so saves and the database keep working; no save format change.
- Test: `node --import tsx --test tests/server/unit/voyages.test.ts` (the royal packet's Vespar end is on the pier, and the mate sails back).

## v0.265 — Stables and pack animals (UOR-5a, UOR-5b)

The era's animal trainer and walking storage, offline and online (`docs/design/STABLES.md`).

- Every town has a stablemaster: Rolf Tanager (Abeerdoom), Wat (Mynoc), Dorn (Skara) and two new ones, Bree Holloway in Vespar and Wystan Selwyn in Moonglen (added after everyone else in the world's population, so no older actor id moves). Their panel opens with the stable, then their lessons.
- A tamed pet within 8 m goes in for 30 gold, a real week's keep; after the week it owes 5 gold a day, at most 150, paid when it is claimed. Fees come from the bank, then the backpack. Any stable gives it back, fed (wonderfully happy) and following; it needs a free follower place.
- How many you may stable is the era's rule (RunUO pre-AoS): 2, 3 at Taming + Lore + Veterinary 160, 4 at 200, 5 at 240, plus one for every ten points past 90 of each of the three at 100 or more. Rules: `SF.SK.STABLE`, `stableMax`, `stableDue`, `stablePay`, `stableRefusal` in `src/skills.js`, shared with the server; the game side is `src/stables.js` (saved as `char.stabled`).
- Online: counter ops `stable { pet }` and `claim { row }` at a stablemaster (`shared/protocol.js`); the stabled pets ride in `game.characters.pets` as rows with `st`, written with the items in the same transaction as the fee; each fee is a `stable` sink in the economy journal. Tests: `tests/server/unit/stables.test.ts`, the stables part of `tests/pet-smoke/run.py`.
- Pack animals: every stablemaster sells a pack horse (630 gold, carries 1,600 wt) and a pack mule (490 gold, 1,200 wt), tame and following. Tap it and press Pack to load from your backpack or take back within 2.5 m; it will not carry coin. If it dies, goes wild or is dismissed its pack falls where it stood for anyone to take; a loaded one cannot be stabled. Drawn with the horse's art (no new art). Game side `src/packbeasts.js`; rules `SK.PACK_BEASTS`, `packLoadRefusal` in `src/skills.js`.
- Pack animals online: counter `beast { itemDef }` buys one (a `stable` sink in the journal); `pet { op: 'pack' | 'load' | 'unload' }` shows and moves its pack, which is saved in the pet's row in `game.characters.pets` in the same write as the character's items (no migration). The two species are exported to `server/data/population.json`.

## v0.265 — Player ships, step 2: online (UOR-6)

Ships on the server (`docs/server/SHIPS.md`). Everything from step 1 now works in the online realm, held by the server.

- **Bram Keelson** sells and buys back deeds at his online counter (pack gold first, then the bank), journaled as `ship_buy` / `ship_sell`.
- **Placing** writes the deed out, both keys in (pack and bank) and the ship into the realm in one database transaction; **dry dock** is the reverse. A crash in between never leaves both the deed and the ship, or neither.
- **The server sails her**: only the key holder's orders are obeyed (said aloud or on the helm bar); everyone aboard, their pets and anything lying on deck ride with her; nobody aboard walks off her rails, on the server or in the page's prediction. Others board by an open plank; a locked one needs the key.
- **The hold** opens from the hatch on deck; anyone aboard may take (full loot, as offline), but not a Greenhand from another's ship. What a hold holds is bounded in size.
- **Saved** in the realm's ground row (no migration). Wear counts realm time only. Logged out aboard, you log back in aboard, unless she sailed on, sank, was docked or is locked against you: then on the nearest land.
- **Security review** done before the PR (key ids from the system's randomness and never sent, login beside a locked hull, hold size, ground-op gate, speech limit); findings and fixes in `docs/server/SHIPS.md`.
- New `server/src/world/ships.ts`, protocol `ship` message and item op `stow`; tests `tests/server/unit/ships.test.ts`, `tests/server/ships.test.ts`.

## v0.264 — Weather and deep-sea fishing (UOR-9a, UOR-6d)

- **Weather**: rain, storms with lightning and thunder, fog, and now and then snow in the cold north. Regional and seeded from the real
  clock (`shared/weather.js`), so everyone online sees the same sky; the welcome carries the server's clock. Drawn and heard in code
  (`src/weather.js`: tint, rain and snow, flashes; rain, wind and thunder on the ambience bus). None in dungeons or upstairs.
  Options → Weather: Full / Light / Off. Atmosphere only; a storm stirs the deep sea.
- **Deep-sea fishing**: water with no land within 4 tiles is fished at the third grade (`shared/deepsea.js`, `src/deepsea.js`):
  grey sea cod, silverjack, blackwater eel, the crownscale, bottled letters that name a wreck (Read pins it), the wreck's treasure chest
  hauled ashore by fishing near it (the treasure map system's chest), and from Fishing 50 a serpent that takes the line. Online the
  server decides every cast (`gather.ts deepCatch`, `world.ts deepAfter`), journalled. Sea steaks from any deep fish.
- Design: `docs/design/WEATHER_AND_DEEP_SEA.md`. Tests: `tests/world-smoke/weather_sea.py`, `tests/server/unit/deepsea.test.ts`.

## v0.260 — Pre-launch playtest fixes: online players visible, trade, houses, Abeerdoom start

A full playtest of v0.259, offline and online (findings: `/mnt/project-files/playtest-2026-12-11/FINDINGS.md`, a project file, not in the repo). Fixed:
- Online, every human was invisible: since v0.258 people are drawn only from the 3D sheets, which the page loads from `assets/art/blender/hero3d/`, and the game server served only the sound and music folders. `server/src/app.ts` now serves `assets/art/blender/hero3d` too (GitHub Pages already copied it).
- Online, the Trade window never opened, and the townsfolk's `folk` messages and the dungeon fixtures' `fixture` messages were lost: the page's WebSocket handler passed only a fixed list of message types on, without `trade`, `folk` and `fixture`. They are on it now (`src/online.js`).
- Online, a house deed's Place house and the house sign's buttons were held by the online click filter ("Not available online yet"). The housing actions now reach `src/housing-ui.js`, which talks to the server itself.
- Online character creation now starts in Abeerdoom, like offline (it defaulted to Saltmarsh Quay).
- Landscape phones: the online bar is compacted and moved clear of the status panel and the minimap.
- Computers are told W A S D / right mouse, Shift, click, Tab, Space and E at the start instead of "left stick" and "tap"; the online intro no longer says that only a few spells work online.

## v0.258 — The old character sprites are gone

Every human is drawn from the current 3D sheets (`HERO3D`) and nothing else. Deleted: the Saltmarsh Scout atlas and walk sheets embedded in `src/assets.js` (about 2 MB of the build, the hooded dark figures), the tinting code that recoloured them, `drawScout`, `drawRemote` and the old paper-doll image, the Painted Human Candidates v0.1 experiment (`src/painted*.js`, `assets/humans/`, its tests and tool) and the Stage 1 armour test renders (`assets/art/blender/armor-stage1/`). Other players online and the creator's "in the world" preview now use the 3D sheets too. While a sheet is still loading, a person shows only their shadow, never an old sprite. The clip timing table (`ANIM_CLIPS`) stays, without its images.

## v0.259 — Dungeon art pass: the Sunken Bell gets its own kit

The Sunken Bell, the starter dungeon, had no art of its own and borrowed pieces from other dungeons. New Blender kit `bell-v1` (17 pieces, `docs/art/ENVKIT_BELL_V1.md`): barnacle-crusted columns and pews, hanging fishing nets, kelp, rotted barrels, a rusted anchor and chain, a wreck's ribs, glowing chapel lamps and a fallen verdigris bell. Each level has its own mix and the bell chamber is dressed with the fallen bell, anchors and ribs. Dressing stays on its own seeded stream, so no layout, creature or chest moves. The other five dungeons already have kits (keep-v1, hollowdeep-v1, crypt-v1, tithe-v1). Zero Ludo credits.

Second half of the art pass: the five other dungeons (Liar's Keep, Hollowdeep, Gilt Maw, Sorrowstone, Wyrmhold) each get five new Blender set-dressing pieces in their own kits (25 in all: chessboard, fallen chandelier and rug for the Keep; stalagmites, glow-crystals and a winch for Hollowdeep; scales, a serpent statue and eggs for Gilt Maw; tombstones, a bier and ghost lamps for Sorrowstone; obelisks, sigils and a brand forge for Wyrmhold; details in `docs/art/ENVKIT_*_V1.md`). Every hall holds one to two more props than before, deeper levels lean on the new pieces, and the Bell's anchor and chain pile are redrawn. Layouts, spawners and chests do not move (dressing runs on each dungeon's own seeded stream); 0 Ludo credits.

## v0.257 — Living world: nobody stands frozen in town

The owner saw too many townsfolk standing still. Measured in the built game (player at each town's shrine, 90 s of game time, day and evening): 54 of 89 awake townsfolk who are not behind a counter never moved; Vespar's and Mynoc's evening crowds stood 9 of 9 and 29 of 30. A game hour is five real minutes, so an evening at the hall, a muster or a dockhand's shift was up to ten minutes of a crowd frozen on one spot. Now 6 of 89.

- `src/townlife.js` `lifePotter`: someone who has arrived for a standing act (the evening at the hall, a meal standing, an hour at home awake, study, a shift at work, Mynoc's muster, washing, the caravan's campfire, the courier's and orderly's rounds) moves every 14 to 34 s to another free spot within one to two and a half metres of where the act takes place, in the same room and on the same floor (`lifePotterSpot`). Keepers at their counters and desks, sleepers, the seated, guards, the merchant and the routines that already move (the forge, the drill, the ore run, Abeerdoom's strolls, work and hauls) are left as they were. Nothing is saved.
- A fix found on the way (`lifeGo`): every journey now starts its own stall watchdog. An old one, left over from the walk before, could end the next walk on its first tick as "close enough", leaving someone a step or two short of a counter.
- Online: `src/online.js` `onTownsfolkSource` gives each standing block up to four stops near its place (the same spots), so the server's townsfolk move between them every 14 to 30 s as a stroll does; `server/data/townsfolk.json` re-exported (standing blocks with one stop: 372 → 40), `release.json` regenerated.
- Tests: `tests/world-smoke/townsfolk_busy.py` (in `run.py`'s list: at most one in five awake townsfolk per town may stand still for 90 s, five towns, day and evening; fails on the old build with 54 of 89) and a new case in `tests/server/unit/townsfolk.test.ts` (standing blocks have stops close together; Vespar's evening crowd moves under a watching eye). Before/after GIF: project files `living-world-check/`.

## v0.263 — Notice boards and escort journeys (UOR-9b, UOR-1d)

Every town bank keeps a notice board: read it, pin a short notice (title and a few lines, kept 7 days, three per board) and take your own down; GMs can remove any notice online. Townsfolk at the Abeerdoom, Mynoc and Vespar banks ask to be escorted to another of those towns: the traveller follows you on foot, loses nerve when hostile creatures come near (the fee shrinks) and pays at the destination bank. One at a time, with a rest afterwards. Offline and online (server decides every notice and fee; fees are an `escort` gold source in the journal). Design: docs/design/BOARDS_AND_ESCORTS.md.

## v0.261 — Living world part 2: road encounters, travelling bards and town criers

The roads and the wilds have more going on, offline and online alike (design `docs/design/LIVING_WORLD_2.md`).

- **Encounters.** Travelling the wilds you now meet passers-by: pilgrims bound for a shrine, a pedlar with his pack, a lost traveller who follows you once you come near, herds, beast packs and brigand ambushes. They are rolled per patch of land and per stretch of time, so everyone in the same place meets the same thing, and the farther from a town the likelier and fiercer they are. Within 350 m of Abeerdoom's gates only peaceful folk and a lone wolf turn up (starter grounds rule). They leave when nobody is watching; nothing is saved.
- **Travelling bards.** Five bards (Merrow Quill, Elsbet Larkin, Sabeth Reedpipe, Quentin Fennick, Wynn Harrowgate) keep rounds between inns and market squares, walking the real roads between towns, and play and sing when you are near.
- **Town criers.** Every town has a crier who calls the hour and the news: a merchant raided, a camp cleared, a boss slain, a guild war declared, a murder reported, beasts or brigands on the roads, expeditions back, ships expected, and town gossip. Only when someone is in earshot.
- Online: the same people at the same places and times, from roads and an encounter grid exported into `server/data/townsfolk.json` (`roadlife`); encounter beasts use new `enc:` spawners in `population.json` and are flagged `passing` (never saved, not counted in camps). Passers-by online cannot be attacked yet (like townsfolk). No new messages, no save change. `?roadlife=off` turns it all off offline.

## v0.261 — Hearthwake: the winter launch event

Anniabreen keeps its midwinter feast, every year from 18 December to 6 January, offline and online (`docs/design/HEARTHWAKE.md`).

- **Snow in the towns**: snow on the open ground in and around every town, deep near the walls and patchy farther out (trodden on roads), and snow falling outdoors. Menu → Options → **Winter snow** turns both off on a slow phone.
- **Decorations**: a decorated Hearthwake fir and wreathed lanterns by every town shrine, at the King's Rest door and on Crown Green, placed only while the feast runs (nothing in the world or the save moves).
- **Maud Ashgrove's errands** at the King's Rest in Abeerdoom (Work tab), in order: *Logs for the Long Night* (4 pine logs), *The Hearthwake Greeting* (speak to Brother Cael, Hal Brightwater and Aldous Penwright), *Rest for the Restless* (put down 2 of the restless dead). Offered only while the feast runs; work already taken can be finished after it.
- **The Hearthwake star**: the last errand's keepsake, a carved and gilded star with its own icon. No shop buys it.
- **Game Master**: force the feast on or off, or back to the calendar: offline in the GM menu (this browser only), online in Game Master in the online menu for the whole realm (`POST /api/gm/hearthwake`, everyone hears it at once; `HEARTHWAKE` sets the mode at start).
- Online: the quests export with `season`, the server refuses a seasonal quest out of season, purses and items are journaled as quests; a kill by your own weapon counts as a quest event for any creature, as offline. New shared file `shared/hearthwake.js`, game file `src/hearthwake.js`. Tests: `tests/hearthwake-smoke/run.py`, `tests/server/unit/quests.test.ts`.

## v0.262 — Player ships, step 1: buy, place, sail (UOR-6)

Your own ship, the Renaissance way, offline for now (`docs/design/SHIPS.md`).

- **Bram Keelson** at Kingsway Shipwrights on Abeerdoom's docks sells deeds for a **small sloop** (7,500 gold) and a **caravel** (9,500, a bigger hold), from your pack and then your bank, and buys an unplaced deed back for 70 %.
- Use the deed and tap open, deep water beside a pier or the shore within 10 paces: she lies there anchored and locked, with two keys (pack and bank). Interact by her plank, tap her deck or use the helm bar to **board**; whoever holds the key unlocks her.
- **The tillerman** obeys the key holder aboard: say *Raise anchor*, *Forward*, *Back*, *Left*, *Right*, the diagonals, *Forward one*, *Turn left*, *Turn right*, *Come about*, *Stop*, *Drop anchor* (classic overhead speech, no chat window), or tap the carved **helm bar** at the foot of the screen, which says it for you. Everyone aboard sails with her; she stops when she would touch land.
- **The hold** by the forward hatch takes your goods; anyone aboard may take them (full loot), so lock her planks when you leave. The key is an ordinary item: loot or steal it and she is yours to sail.
- **Wear**: a ship unused for 9 days sinks with her hold. **Dry dock** (empty, beside land) turns her back into her deed.
- Saved in `char.cx.ships` (no save-format change). Never sails near the sealed dungeon or upper-storey pockets.
- Online: not yet. The shipwright says the ships are "on the slip"; the server contract for step 2 is in `docs/design/SHIPS.md` §6. The hull, sail and tillerman are drawn in code until the art (UOR-6c).
- New files `shared/ships.js`, `src/ships.js`; tests `tests/ships.test.js`, `tests/ships-smoke/run.py` (both in CI). Wiki: "Your own ship" on the world page.

## v0.266 — Player vendors (UOR-4a)

Hired vendors in player houses, online (`docs/design/VENDORS.md`, server details `docs/server/VENDORS.md`). Offline the contract exists but houses are online-only, so vendors are too.

- **Hire:** Oswin Marl sells a *Contract of hire: vendor* (1,250 gold, a `housing` sink). Use it inside a house you own or co-own to place a vendor where you stand (a cottage holds one, a hall or corner house two).
- **Stock:** hand the vendor backpack items, each with a price (1 to 10,000,000 gold) and a short description. Change prices, take goods back, give it gold, collect the takings, rename it, or dismiss it to take everything back (what does not fit goes to the bank). Coin and bank notes cannot be sold.
- **Buy:** anyone allowed in the house walks up and buys, paying from the backpack first and then the bank. The price you saw is the price you pay: if it changed, the buy is refused.
- **Wage:** 20 gold a realm day plus 1 gold per 500 gold listed (the day's peak), from the vendor's own gold (journal category `vendor_wage`, a sink). Unpaid, it quits and keeps your goods until you dismiss it. A vendor whose house is gone quits too. A character (or account) with a hired vendor cannot be deleted until it is dismissed.
- Server: `vendor` client message (`P.VENDOR_OPS`), `server/src/world/vendors.ts`, the realm's `vendors` row written in the character's own item transaction, every move journalled under holder `vendor:<id>`. Security-reviewed. Client `src/vendors-ui.js`. Tests `tests/server/unit/vendors.test.ts`, `tests/server/vendors.test.ts`.

## v0.254 — Online: guilds and guild wars (MP-08c)

Guilds the old-school way, online (`docs/server/GUILDS.md`).

- Found a guild at any banker: name it, give it an abbreviation of up to four letters, and pay 5,000 gold (bank first, then pack). Its Charter Stone is kept in the bank's registry until guild houses exist.
- Members carry **[ABBR]** after their name. The guildmaster and officers invite from another player's ⋯; the guildmaster appoints officers, grants titles, hands the guild over and writes the charter. Anyone may resign; the last one out ends the guild.
- A guildmaster may declare war on another guild or offer an alliance; the other guildmaster must accept, and either side can end it. Members of guilds at war may fight and loot each other anywhere, guarded towns too, with no crime, no murder count and no guards. Attacking anyone else is judged as always.
- Guildmates and allies are drawn green, enemies orange; criminals and murderers keep grey and red. No guild chat.
- Server: `guild` client message, counter op `charter`, `server/src/world/guilds.ts`, the realm's `guilds` row (the founding gold and the guild saved together), journal category `guild_found`; the law's new `atWar` hook in `shared/law.js`. Tests `tests/server/unit/guilds.test.ts`.

## v0.254 — Dye tubs and writable books (UOR-1c, UOR-9b)

Two small Renaissance-era pleasures, offline and online (`docs/design/DYE_TUBS_AND_BOOKS.md`).

- **Dye tubs**: tailors sell a dye tub and pots of dye in 16 plain cloth colours. Pour a pot into the tub (4 uses, one colour at a time), then dye a shirt, trousers, robe, cloak, tabard, cap or gloves, worn or carried; the paper doll and the body show the colour. Leather, metal and issued uniforms never take dye, and the dye can be washed out for free. Online each pot is journaled as an item used up and the server decides every dye.
- **Books**: a blank book (tailors, mage shops, apothecaries) holds 12 pages, a title and, once signed, your name. Write in it, set the title, then sign it: a signed book can never be changed. The text is an item property, saved with the book and carried with it (trade, theft, loot). Online the server cleans and cuts every text. No chat window is added.
- Left for later: notice boards (the other half of UOR-9b).
- Online: item ops `dyepour`, `dye`, `undye`, `bookwrite`, `booktitle`, `booksign` (`shared/protocol.js`). New files `src/dyebooks.js` (rules, also run by the server) and `src/dyebooks-ui.js` (panels). Tests: `tests/server/unit/dye-books.test.ts`, `tests/magery-smoke/dyebooks.js`.

## v0.266 — The banner war, step 4: offices, the quartermaster and the healer (BW-07, BW-08, BW-10)

Online only (`server/src/world/banner.ts`, rules `shared/banner.js`; design `docs/design/BANNER_WAR.md` §8, §9, step 4 notes).

- **Commander**: each side elects one a week at its banner stone (stand a day, vote a day; rank 6 and up, or while a side has fewer than three of rank 6, every member sworn 3 days; one vote a household). The commander sets the side's tithe of war marks for the treasury, speaks to the whole side once an hour, and names a sheriff and a steward for each town the side holds.
- **Sheriff**: hires up to four of the side's guards to keep the town's standard (1,000 marks each, 250 a day upkeep from the treasury); they fight only the side's enemies near it. The enemy can slay them (no body, points or marks), and a fallen guard must be hired again.
- **Steward**: sets the town's tax on what its shops sell (−25 %, 0, +25 % or +50 %, every 12 hours): the tax goes into the side's treasury, a discount comes out of it; shown in the shop's prices.
- **Quartermaster**: swears a weapon, armour or clothing piece to the side for 21 days (1,000 / 750 / 200 marks): side colours, never stolen, kept at death while you are sworn, worn only by the side (4 to 9 pieces by rank); the marks and the piece are saved in one transaction.
- **Healer**: a ghost of the side is restored at its banner stone (the Pact's healer restores murderers too).
- Saved row version 3; every treasury and marks move journaled (`banner.tithe`, `banner.hire`, `banner.fire`, `banner.tax`, `banner.gear`, `banner.elected`, `banner.unpaid`, `banner.proclaim`). Wiki: the banner war paragraph (coming soon).
- Left: side traps (BW-08b) and war horses (BW-09, waits for riding on `main`).
- Tests: `tests/server/unit/banner-offices.test.ts`, including a two-side soak of 60 bots over three simulated weeks. Security-reviewed (one high, four medium findings fixed; see the PR).

## v0.266 — The banner war, step 3: kill points, war marks and town standards (BW-05, BW-06)

Online only (`server/src/world/banner.ts`, the rules in `shared/banner.js`; design `docs/design/BANNER_WAR.md` §5, §7, §11).

- **Kill points**: killing an enemy takes 10 % of its points (at least 1 from 1 to 19); a victim at 0 falls into deficit (at most 6) and then gives 1 point, at the cap nothing. Points above 10 fall 1 % a day. Once a day a member with 10 points may give 5 to a member of its side (4 arrive). Ranks 1–10 and the side's titles follow from the points.
- **War marks**: 40 for each point taken (none from a victim in deficit), kept with the oath; written to the economy journal (`banner.marks`). Spent by the quartermaster in BW-08.
- **Anti-farm**: no points between accounts seen on one network address in the last day (hashed with a server key, never stored in the clear; `BANNER_ADDR_SECRET`), from the same victim to the same account more than once in 3 hours, when the killer's side did under half of the last two minutes' damage (the victim's own side's harm, its own hand and poison count neither way), or on a victim in the world under 2 minutes.
- **Town standards**: steal a town's standard from its pedestal (Stealing 80.0) and carry it to your side's plinth within the hour; it turns for a day, then carry it home to its pedestal: the side holds the town 3 days and its treasury earns 10,000 marks. A bearer cannot hide, be veiled, wear a borrowed name or form, recall, gate, blink, go under a roof or take the stuck journey; its name glows purple and the standard rides over its shoulder. Death drops it (any sworn character may take it up, the hour still running); leaving the world, the hour running out or a restart sends it back. Every move is told to the realm's sworn.
- The banner stone shows your points, rank, title, marks and the side's treasury, the four standards, and gives points; each pedestal, plinth or fallen standard has its own window (Steal, Take up, Set down).
- Fixes the overhead notoriety tag that step 1's tag line had cut off.
- Left for later rows: offices and the treasury's spending (BW-07), quartermaster, sworn gear and traps (BW-08), war horses (BW-09), review, soak and wiki (BW-10).
- Tests: `node tests/banner.test.js`, `tests/server/unit/banner-war.test.ts`. Security-reviewed (one high, five medium and three low findings, all fixed).

## v0.266 — The banner war, step 2: the strongholds, banner stones and war-weary (BW-02, BW-04)

The banner war's places are in the world (`src/banner.js`, placed last of all on its own seeded stream, so nothing older moves), and swearing works online.

- **Oathwatch** (the Crown's Oath, stone walls, corner towers and a stone keep) in the wild land between Brackenwold and Mynoc, and **Scarlet Spire** (the Scarlet Pact, a broken-walled fort round a ruined tower) by the southern shore south-west of Vespar. Both are more than 600 m from Abeerdoom's gates, off town ground and unguarded, with a gate on the south side, a dirt track to the nearest road, a sign, and their names on the world map. Each holds its side's **banner stone** and **standard plinth** (where a stolen standard will turn, BW-06).
- A **town standard** on a stone pedestal by the shrine of Mynoc, Vespar, Brackenwold and Moonglen (never Abeerdoom, never the old starter island).
- **The banner stone's window** online: use the stone (E or Interact) to see both sides, how many are sworn and which is open, your own standing, and Swear or Resign; a guildmaster sees who cannot follow before swearing the guild. Offline the stone says the war is fought online. No house may be placed in or against a stronghold or on a standard.
- **War-weary** (BW-04): a sworn character killed by an enemy (its blow, pet, spell, field, flask or trap, or anything while an enemy harmed it in the last two minutes) or by its own hand loses a third of every skill for 20 minutes of real time. The full values are kept in the skill records and saved with the skills; a restart neither clears nor doubles it; skills learned with the freed room are paid back first when it ends, never a skill's own full value.
- Exported with the world: `server/data/resources.json` `banner` (stones, plinths, pedestals, forts); `tools/export-world.py` re-run.
- Left for later rows: kill points and marks (BW-05), standards (BW-06), offices (BW-07), sworn gear and the strongholds' healer and quartermaster (BW-08), war horses (BW-09), review, soak and wiki (BW-10).
- Tests: `node tests/banner.test.js`, `tests/server/unit/banner.test.ts`, `python3 tests/world-smoke/banner.py`. Security-reviewed (no critical or high findings; three medium and two low fixed).

## v0.266 — The banner war, step 1: the two sides, swearing and the law (BW-01, BW-03, BW-04 part)

The first build rows of the banner war (`docs/design/BANNER_WAR.md`): two sworn sides, the **Crown's Oath** (Lord Scottish) and the **Scarlet Pact** (Vharra the Red). Online only. Nobody can swear yet: the banner stones come with the strongholds (BW-02).

- **Rules core:** `shared/banner.js` (`SF_BANNER`): sides and enemies, the 7-day resign and rejoin waits, who may swear (one sworn character per account, no Greenhand, the Oath takes a murderer only with a guild), the balance rule (1.5× once 30 are sworn), kill points and deficit, atrophy, gifts, ranks 1–10 and titles, sworn-gear caps, the anti-farm checks and war-weary. Tests: `node tests/banner.test.js`.
- **Swearing and leaving online** (`server/src/world/banner.ts`, saved as the realm's `banner` row at once): `banner { op: 'swear' | 'resign' | 'view' }` at a side's banner stone. A guild swears whole by its master, who first sees who cannot follow (Greenhands, a second character of a sworn account, the rejoin wait, the other side) and confirms; members away are checked when they next come into the world. A sworn guild invites only those who may follow, and its invitation says what joining means; a sworn character joins no guild of no side; no alliance across the sides. Resigning keeps a character sworn, and an enemy, for 7 days; then 7 days before it may swear again. A sworn or resigning character cannot be deleted.
- **The law:** two characters sworn to different sides fight, kill and loot each other anywhere without crime, murder count or guards (`SF_LAW.atWar`), with a 2-minute linger when an oath runs out. Everyone else, a Greenhand and one's own side are judged as always. Sworn players show `[Oath]` or `[Pact]` after their name; enemies are drawn orange, your own side green.
- Left for later rows (step 1): strongholds and stones (BW-02), war-weary on death (BW-04), kill points and marks (BW-05), standards (BW-06), offices (BW-07), sworn gear (BW-08), war horses (BW-09), review and soak (BW-10).
- Tests: `tests/server/unit/banner.test.ts`, `tests/server/banner.test.ts` (PostgreSQL). Security-reviewed (no critical or high findings; the medium and low ones are fixed).

## v0.256 — Player housing, step 3: doors, keys, the sign and who may come in (MP-08h-03)

The house becomes yours to keep shut (`docs/design/HOUSING.md` section 5, server details `docs/server/HOUSING.md`). Online only.

- **Locked door and two keys:** every house's door stands shut and locked. It opens for the owner, co-owners and friends, for anyone carrying one of its keys (one comes in your pack, one in your bank; a stolen key opens it too), and from inside for anyone. It swings shut by itself after 20 seconds. No lockpick or spell opens a house door.
- **The House sign:** stand by the door (or inside) and tap **House sign**. Everyone reads the name, owner and condition. The owner renames the house, opens the doors to all (a shop or a tavern) or locks them again, and **changes the locks** for 500 gold (backpack, then bank): every old key stops working and two new keys come. The owner adds **co-owners** (up to 10); the owner and co-owners add **friends** (up to 50), **ban** someone in the house or at its door (up to 50) and **put out** anyone inside who is neither. Lists keep characters, not names. Anyone may take themselves off a list.
- **Safe and closed to strangers:** inside your own house, or a friend's, out of combat 2 minutes, you log out at once. Blink Step, Rune Recall, Rune Gate, Mark Rune and summons never reach inside someone else's house; pets wait by the door; anyone who logs in on another's floor stands outside the door; a banned character is put out at once.
- **Deleting:** a character who owns or co-owns a house (or its account) cannot be deleted until the house is passed on or turned back into a deed, or the co-owner leaves the list.
- Tests: `tests/server/unit/housing.test.ts`, `tests/server/housing.test.ts` (PostgreSQL), `tests/housing-smoke/run.py`, `node tests/housing.test.js`. Security-reviewed.

## v0.255 — Player housing, step 2: deeds, the survey and the first houses online (MP-08h-02)

The first playable slice of player housing online (`docs/design/HOUSING.md`, server details `docs/server/HOUSING.md`). Offline play is unchanged.

- **Deeds at the architect:** Oswin Marl, Mynoc's master builder at Beam & Measure, keeps a counter online. He sells a deed for each plan that can be placed now (timber, fieldstone and whitewashed cottages, timber and granite halls, the corner house) at the plan's price, and a surveyor's rod (60 gold) that previews any plan without a deed. A deed's whole price leaves the economy (journal category `housing`); no shop buys a deed back yet.
- **Survey and place:** Place house (or Survey land) in the backpack opens the survey. A ghost of the house follows a point 4 m ahead of you, or the last spot you tap; the server answers each spot at once, so the tiles show green, or red with the reason. Turn (R) moves the door round the four sides, Place (Enter) builds, Cancel (Esc) puts the plans away. The deed is used and the house stands at once, built from the town kit, for everyone in the realm. One house per account.
- **Saved with the deed:** the house row (`game.houses`, new migration) is written in the same transaction as the placer's items, so the deed and the house reach the database together or not at all. If the account already owns a house in another realm, the house comes down and the deed comes back.
- **The survey bar** goes away after Cancel or Place, and on a phone held sideways it sits at the top of the screen so the preview ahead of you stays in sight.
- **Walls:** the walls stop walking and sight on the server and in the client's prediction; the doorway is open in this step (locked doors and keys are the next step). Wild creatures never walk into a house.
- Tests: `tests/server/unit/housing.test.ts` (placing, refusals, the deed once, the database refusal, boot load, the architect's deeds, sight through walls), `tests/housing-smoke/run.py` (every plan and side built from the kit and taken down cleanly, the survey bar).

## v0.258 — New player polish: first hour on a phone

A playthrough of the first hour on a phone (notes and before/after screenshots kept with the project files) turned up five small things, all fixed:

- Trainers who also give starter work (Roderic Hale, Brother Cael, Sister Ilse, Rolf Tanager, Nell Cutter) show **Lessons** and **Work** tabs like the shops. The work used to sit under the whole lesson list. Work opens first when something is ready to hand in or collect, and stays open after a hand-in.
- The target card wraps long names to two lines (it cut "Sergeant-at-arms Roderic Hale").
- Log lines sit on a faint dark plate so they read over grass and cobbles.
- The Skills page puts groups and skills you have trained first.
- The starter sword is a plain "longsword" (it was "Quay sword").
- An unchosen trainer lesson now buys about 30% of your gold (3.0 points for the first 100 gold) instead of all of it; the quick picks and the number box still go further.
- Character creation marks Abeerdoom "Recommended · first lessons" and Saltmarsh Quay "Small tutorial isle".

## v0.252 — Server: backups, the restore drill and incident runbooks (MP-09-03)

The online realm's data can now be backed up and brought back, and there are written steps for when things go wrong (`docs/server/BACKUPS.md`, `docs/server/RUNBOOKS.md`). Nothing about play changes.

- `npm run db:backup` takes one consistent copy of the game's data while the server runs: a single snapshot, a manifest with the file's checksum and a fingerprint of every table and each realm's gold. Player sessions are never in a backup.
- `npm run db:restore` restores only into an empty database, all or nothing, refuses a damaged file or a backup from a newer server, and checks the restored data against the fingerprint before anything else runs. `npm run db:drill` does both against a scratch database; `npm run db:status` shows each realm's owner, last save and economy audit.
- Runbooks for a database outage, a dupe, a leaked secret and two servers on one realm.
- Tests: `tests/server/backup.test.ts` (a backup taken while a writer commits comes back identical, the server boots on it and the gold audit balances; damaged, unfinished, newer and non-empty cases refused), `tests/server/unit/backup.test.ts`.

## v0.252 — Online: parties (MP-08b)

Players online can now band together the old-school way (`docs/server/SOCIAL.md` "Parties").

- Choose another player, press ⋯ and **Invite to party**. They have 30 seconds to accept in the Party window. A party holds up to ten, only the leader invites or removes, and the next member leads when the leader leaves.
- Members see each other's health in the Party window and as green dots on the minimap.
- **Let my party loot my body**: switched on, your party may take from your body without becoming criminals. Otherwise the law treats members like anyone else.
- No party chat: speech stays overhead. A party is not saved: leaving the world leaves it.
- Server: `party` client message, `server/src/world/party.ts`; tests `tests/server/unit/party.test.ts` and a gateway test in `tests/server/trade.test.ts`.

## v0.249 — Richer magic loot: durability, slayers, wands and charged jewellery (UOR-7)

More kinds of magic loot, offline and online, under Shardfall's own names (`docs/design/MAGIC_LOOT.md`; rules in `src/equipment.js` `SF.MAGIC_LOOT`, shared with the server).

- **Weapons**: damage (honed … doomwrought), accuracy (steady … fated), now also accuracy beside damage, **durability** levels (sturdy … everlasting: +20 % to +100 % condition) and **slayers** that deal double damage to one creature family (silvered vs the dead, consecrated vs daemons, shattering vs elementals and living stone, brutebane vs orcs and giants, webcutter vs spiders, huntsman's vs wild hunters, wyrms and harpies). **Armour**: defense (stout … adamant) and durability. The old ruin/vanquishing-style names are gone; old items keep their levels.
- **Wands** with 5–30 charges (Arcane Arrow, Inflict Harm, the three hexes, the mends, Cinderball, Drain Mana, Forked Lightning) and **charged rings, bracelets, necklaces, cloaks, robes, boots and belts** (Night Sight, Fleet Agility, Fox Cunning, Giant Strength, Ward of Protection, Mirror Ward, Blink Step, Veil of Invisibility). Use from the item card: one charge, the spell's own preparation, no reagents, mana or Magery; a worn charm's spell lands on the wearer. Identify first.
- **Drop table by tier**: every kill of a creature of difficulty 50+ rolls once for an extra magic item (3 % at tier 1 up to 15 % at tier 5, 50 % for tier 6 and bosses), on top of the older rare drops; dungeon chests and dug treasure can hold wands and charged pieces.
- **Merchants** pay a premium for identified magic inside the existing `SF.GEAR_SELL` ×2 cap; unidentified magic sells as plain.
- Online: loot is rolled on the server's seeded streams, slayers count in server swings, `cast { op: 'prep', spell, wand }` uses a charge (journal row `spell.wand`). New player wiki page "Magic items". Tests: `tests/server/unit/magic-loot.test.ts`, `tests/loot-smoke/magic_loot.py`.

## v0.248 — Starter lessons, batch 2: magic, taming, war mode and the law

Four more short Abeerdoom errands (`docs/design/ABEERDOOM_TUTORIAL_QUEUE.md` Stage 5; `docs/server/QUESTS.md`), offline and online.

- **A First Spell** (Magister Vell Arrant; Magery 1.1): reagents for the first book, cast any spell. **A Gentle Hand** (Rolf Tanager): tame a hare or a rat. **Stand and Stand Down** (Sergeant Hale): enter war mode, then return to peace. **The King's Peace** (Hale): the law (blue, grey, red, murder counts, full loot, the Greenhand standing and how to renounce it), then speak to Brother Cael.
- Four small quest events, `cast`, `tame`, `war` and `talk`, offline (`src/magic.js`, `src/game.js`) and online (`World.castOp`, `tameStep`, `setWar`, counter `open`; `STEP_RULES`). Tests: `quests.test.ts` and abeerdoom smoke 10d.

## v0.247 — Online: the help menu, player reports and the Game Master help queue (MP-08d)

The classic help menu, online (`docs/server/HELP.md`). Nothing changes offline.

- **Help** on the bottom bar (also Options → Help): page a Game Master when you are stuck, someone is harassing you, something is broken, or anything else. One page at a time; you are told when a Game Master has it and when it is closed, with their reply. **Withdraw** takes it back.
- **Report a player**: choose them, ⋯ → **Report**. What was said near you in the last few minutes (only lines you saw) goes with the report, with who stood near and where.
- **Help me to a town**: stand still for 30 seconds, out of combat and not a criminal, and you are taken to the nearest town (from a dungeon level, Abeerdoom). Once every 6 hours per account.
- Game Masters (moderator or admin) see the queue in the online GM tools: claim, go to the page with their own character, send a stuck player to town, close with a note and a reply. Every step is audited; a GM never answers their own page.
- Limits against spam: 2 minutes between pages, 10 a day per account. Old pages are cleared: unanswered after 14 days, the speech in a closed page after 30, the page after 180. The account export lists your pages; deleting the account deletes them.
- Server: migration `20261211100000_help_pages.sql` (`game.help_pages`), protocol `help { op }` (no version change), GM permission `help`.
- Tests: `tests/server/help.test.ts`, `tests/server/unit/help.test.ts`, and the browser flow `tests/e2e/online_flow.py` (a report from the phone).

## v0.246 — Server: a crowd's world tick 40 % cheaper

The 200-player crowd (`BOTS=200 SCENARIO=crowd npm run test:load`, 200 bots and 600 piles at Saltmarsh Quay) had crept up to its 15 ms limit as the online world grew. Profiling `World.step` showed the world systems were not the cause (all of them together about 2 ms a tick): two thirds of the tick was the interest scan, every character checking every body near it.

- The interest scan now reads each grid cell from a snapshot made once a tick (slot, nid, position, realm, moved), shared by every character near it, instead of each character reading the fields of 800 differently shaped bodies. A cell whose bodies are all beyond the leave radius is skipped.
- The bodies that leave a character's view are found during that scan; the character's whole known list is walked only when the scan could not account for every known body (one hidden since, one beyond the scanned cells).
- What is sent does not change: a new test plays a busy scene (walkers, teleports, hiding, a second realm, creatures, piles, joins and leaves) and checks tick by tick that every character gets the same enters in the same order, the same move rows in the same order and the same leavers as the plain scan sent (`tests/server/unit/crowd.test.ts`).
- Measured on one machine with #367's runner: main 16.8–20.5 ms a tick, now 11.6–11.7 ms; all 200 connected and seeing each other.
- A tick budget test (`tests/server/unit/tick-budget.test.ts`, in CI) plays the same crowd in process and fails when the step, the interest scan or any system goes over its ceiling, measured against a yardstick taken on the same machine (`docs/server/METRICS.md`).

## v0.250 — Online: Tracking, lockboxes and keys (UOR-1e)

Two more offline skills now run on the server, and locks get keys.

- **Tracking online**: choose animals, monsters or people, then whose trail to follow; the server checks the skill, lists the nearest in range and moves the arrow once a second until the trail goes cold (`docs/server/TRACKING.md`).
- **Keys**: a tinker's lockbox you make now comes with its own key (offline and online). Unlock it with the key at once; a box with a key needs it to lock again. Old and shop boxes lock as before.
- **Lockboxes and practice boxes online**: lock, unlock, pick (Lockpicking) and arm / disarm (Remove Trap) in the backpack, resolved on the server (`docs/server/LOCKS.md`).
- `shared/locks.js` is the one lock model the game and server share, ready for house doors and secure containers.

## v0.244 — Bank notes and rune tomes (UOR-1a, UOR-1b)

Two Renaissance-era conveniences, offline and online (`docs/design/BANK_NOTES_AND_RUNE_TOMES.md`).

- **Bank notes**: any banker writes a note for 1,000 to 1,000,000 gold out of your bank, and any banker cashes it back into the bank of whoever brings it. A note is a plain item: tradeable, lootable, never sold to merchants. Online, writing is a `note_write` sink and cashing a `note_cash` source in the economy journal, and the supply audit reports the notes written, cashed and held, so no gold is ever made.
- **Rune tomes**: a tome (reagent sellers, or Inscription 45.0) holds up to 16 marked runes and 10 charges. Put marked runes in, take them out again, and choose a place from the tome when casting Rune Recall or Rune Gate. Rune Recall scrolls bound in become charges: a charge recalls to any place in the tome with no reagents, mana or Magery, after Recall's preparation, and is spent only on arrival.
- Online: `counter { op: 'note' | 'cash' }`, item ops `tomeadd`, `tomeout`, `tomecharge`, and `entry` / `tome` on a cast (`shared/protocol.js`). Tests: `tests/server/unit/notes-tomes.test.ts`, `tests/magery-smoke/tome.js`.

## v0.243 — Online: the Ashfen outlaws and dungeon expeditions (MP-04-04e, part 3)

The last of the offline adventurer life now runs on the server too (`docs/server/ADVENTURERS.md` "Outlaws and expeditions").

- Vesk the cutthroat and Mott the cutpurse live at the Ashfen camp. Vesk attacks a lone person in the wild who looks weaker (never a Greenhand, never where a guard would see); both rob bodies.
- They answer to the PvP law as a character does: an attack on an innocent or robbing an innocent's body turns them grey, a killing counts a murder and five make them red. Their victims may fight back lawfully, guards go for them in town, and their names show grey or red.
- Now and then two adventurers of Mynoc or Vespar go down the Sunken Bell together, hunt its levels and come home with what they found (Moonglen is an island, so its two stay).
- `tools/export-world.py` now writes the outlaws and the way to the Sunken Bell into `server/data/townsfolk.json`.

## v0.245 — Server: a save whose answer was lost is read back, not retried blind (MP-02-06 follow-up)

When the connection to the database drops in the middle of a COMMIT, the server could not tell whether the save went in. It treated it as failed, and until the retry another save could put a picked-up item back on the ground (or leave a dropped one off it); a crash in that window duplicated or lost the item.

- The server now notes each save's transaction id when it begins, and when a COMMIT fails it asks the database what became of that transaction (`pg_xact_status`). Committed: the save is confirmed at once and nothing stays in transit. Aborted or unknown: it is retried as before.
- Applies to item, trade, position and world saves. `/api/metrics` counts lost, recovered, aborted and unknown COMMITs (`db.commits`).
- Docs: `docs/server/CONSERVATION.md` "Lost COMMIT answers". Tests: `tests/server/lost-commit.test.ts`.

## v0.245 — Starter lessons: the bank, a fair price, binding wounds and a paid lesson (offline and online)

Four short Abeerdoom errands that teach how the town's services work (`docs/design/ABEERDOOM_TUTORIAL_QUEUE.md` Stage 4, batch 1; `docs/server/QUESTS.md`).

- **A Safe Place for Gold** (Aldous Penwright, West Bank): deposit, then withdraw. **A Fair Price** (Hal Brightwater): buy one thing, sell one back. **Binding Wounds** (Brother Cael): carry two bandage treatments through. **A Lesson Paid For** (Sister Ilse): buy one lesson from any teacher; her speech also tells what a ghost does. No skill is asked; each gives a little gold to try with and a purse at the end.
- Two small new quest events, `trade` (buy, sell, deposit, withdraw, train) and `bandage`, fire from the counters and from a finished treatment, offline (`src/game.js`) and online (`World.counter`, `finishBandage`, `STEP_RULES` in `server/src/world/quests.ts`). The bank panel now shows its giver's quest like a shop does.
- `server/data/resources.json` re-exported. Tests: `tests/server/unit/quests.test.ts` and `tests/abeerdoom-smoke/run.py` (10c).

### Batch 3: timber, fish, a fire and a camp, and keeping out of sight

- **Timber for the Hearth** (Edwin Hartwood, joiner): fell 3 logs (a hatchet is lent if you have none). **A Line in the Water** (Dunstan Reel, Fish Hall): land 2 fish (a rod is lent). **A Fire in the Wild** (Wendel Crane, outfitter): light a campfire, then make camp by it (kindling and a bedroll handed over; it explains the logout rule). **Out of Sight** (Nell Cutter, dock fixer): hide successfully.
- Two small new quest events, `camp` (`lit`, `made`) and `hide`, plus fishing now reports a `harvest`; offline (`src/game.js`) and online (`World.lightKindling`, `campUse`, `hideStep`). Steps are independent counters, as in the earlier batches. Tests: `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke/run.py` (10e).

## v0.253 — Player housing, step 1: the rules and where a house may stand (MP-08h-01)

The first build step of player housing (`docs/design/HOUSING.md`). Nothing changes in play yet: this is the groundwork the next steps build on.

- `shared/housing.js` (`SF_HOUSING`, in the game and on the server) holds every housing rule and number: the nine plans (three cottages, two halls and the corner house now; tower, keep and castle later), footprints that fit the town kit in both orientations, placement (`canPlace`: a 2-tile open margin, 25 m from any town's guarded ground, clear of Abeerdoom's new-player grounds, 12 m from roads, creature haunts and camps, ore, groves and gathering spots, shrines, stairs, dungeon mouths, workplaces, posts and cemeteries, 12 m between houses, nobody standing there; never on the old Saltmarsh island or in a pocket), who may do what (owner, co-owner, friend, anyone, banned; list caps; secure access levels), and the owner's upkeep rule: a weekly fee of about 4 % of the deed price from the upkeep purse and then the bank, up to 8 weeks prepaid, warning stages, the fall after 4 unpaid weeks or 90 days with no visit.
- `tools/export-world.py` now writes where a house may stand: `server/data/housing.bin.gz` (one byte per tile saying why not, or open) with its hash and counts in `resources.json` `housing`; about a third of the dry wild land is open to houses. `server/src/world/housing.ts` loads it.
- Tests: `node tests/housing.test.js` (every rule) and `tests/server/unit/housing.test.ts` (the mask against the server's terrain).

## v0.242 — Online: the adventurers learn, mend their kit, walk back as ghosts and move between towns (MP-04-04e, part 2)

Aldric, Brenna, Corvin, Dara, Elsbeth and Fenwick now grow and travel online (`docs/server/ADVENTURERS.md` "Wear, learning, death and moving on").

- They learn their skills and stats from their own blows, bandages and spells, as offline, and keep what they learned.
- Their weapons and armour wear in fights; in town they have them mended, and the price goes to the town's smith (up to the shop purse's cap).
- One that falls leaves a ghost that walks to the nearest healer, rises at a quarter of its health and goes back for its body and kit. A body that is gone means buying the kit again from its bank.
- Every few trips, or when its town has no game, one of Mynoc's or Vespar's adventurers walks the road to the other town and lives and hunts there (Moonglen is an island and keeps its own two).
- `tools/export-world.py` now writes the roads between the adventurers' towns into `server/data/townsfolk.json` (`advTowns`).

## v0.241 — Online: the adventurers loot, trade and bank (MP-04-04e, part 1)

Aldric, Brenna, Corvin, Dara, Elsbeth and Fenwick now live off their hunting online (`docs/server/ADVENTURERS.md` "Loot, market and bank").

- They loot their own kills: gold, their supplies and light goods worth something. Near you they walk over and rummage; anyone may take what they leave.
- In town they sell the loot to their town's keepers, paid from the shop purses (only what a purse holds), and the goods go onto the shelves; they buy bandages, arrows, draughts and reagents off the shelves at today's prices, and the price goes into the keepers' purses. They bank what they do not need.
- One that falls leaves everything it carried on its body, and comes back with only its bank to buy supplies again.
- The economy journal records the gold they take off the ground as a new sink, `scavenge` (it was decaying in the remains before); it is back as loot when one dies.

## v0.240 — Online: Abeerdoom's guards walk their shifts (MP-04-03c)

Abeerdoom's eight patrol guards now keep their shifts online, as they do offline (`src/abeerdoom-life.js`, `server/src/world/watch.ts`).

- A day and a night guard at each of four sites (castle gate, Crown Bridge, East Gate, Exchange Square). On shift a guard walks his site's round point by point, standing a few seconds at each (longer by night); off shift he rests in the barracks or the Watch House.
- At the change of shift the relief walks from the barracks to the post, the old shift finishes his round to the post and waits there, they hand over ("Post is mine. Go and rest." / "All quiet at the castle gate."), and he walks back to rest. If the relief does not come within 150 s he goes anyway.
- They walk at the townsfolk's pace and open and close the doors in their way. Where nobody sees them they are simply where the hour puts them, so nothing is saved and a restart needs no catch-up.
- A fight comes first, as for every guard; afterwards he walks back to the walk he was on.
- The rounds and walks are exported from the build (`tools/export-world.py`, `server/data/resources.json` `watch.sites` and `watch.shifts`), searched on the ground the server walks; the export fails if any point of them cannot be stood on.
- No protocol or save change. Tests: `tests/server/unit/watch-shifts.test.ts`.

## v0.239 — Online: the wandering adventurers (MP-04-04d)

The game's six adventurers now live online too: Aldric, Brenna, Corvin, Dara, Elsbeth and Fenwick go out from Vespar, Mynoc and Moonglen to hunt, fight, heal themselves and come home, on the server and with nobody online (`docs/server/ADVENTURERS.md`).

- They decide as offline (`SIM.advChoose`, `advTarget`): rest in town, hunt, flee when badly hurt or outmatched, go home when low on supplies, at nightfall (the cautious) or when the hunting is poor. They walk ways to their hunting grounds worked out once by the export (`server/data/townsfolk.json` `adventurers`).
- They fight with the game's blows, arrows and spells (the mage and the healer cast by `SIM.advSpell`, with mana, reagents and the book chance), bandage themselves and drink healing draughts. Near you every blow is stepped; far from everyone a fight is settled at once.
- They answer Tobin's cry for help, and Mynoc's and Vespar's adventurers sometimes watch the cart road by Brigand's Rest while he is on it.
- They are innocent: striking one is a crime, killing one a murder count; they fight back in self-defence. One that dies leaves a body with its kit and purse and is back home ten minutes later.
- Saved through restarts (living system `adventurers`). Not yet: their loot, the market and bank, repairs, skill gains, moving town, the ghost's walk, the Ashfen outlaws and expeditions.

## v0.238 — Online: a crash never forgets a kill or a looting (MP-07-01)

Crimes and murder counts are saved the moment they happen, with the character's items, instead of with the next 30-second save (`docs/server/KILL_LOOT.md`).

- A crash right after a kill, a murder report, a theft or a looting keeps the killer's grey flag and count and the looter's crime.
- New crash test on the real database: a kill, the report and a looting, then a crash; the ghost, the body, the looted item, the crimes and the count are all there, every item in one place. A looting whose save failed, then a crash, leaves the item on the body.
- Spells and pets at Tobin and Hale stay refused, as in the offline game (now tested).

## v0.237 — Online: the town watch fights creatures (MP-04-03b)

Town guards now fight creatures online, as they do offline (`docs/design/PVP_LAW.md` part 2, `server/src/world/watch.ts`).

- A creature fighting a character, a pet or a townsperson inside a guarded town, or one hostile to townsfolk right beside a guard, draws the nearest guard in sight ("Halt, beast!"). He walks up, swings his glaive with the guard's own skills through the one blow resolver, and walks back to his post when it is dead, gone, hidden or out of his town.
- A creature comes first; a grey or red in sight waits until it is dealt with. A guard busy with a creature close by does not answer a cry.
- What he kills leaves its remains as any creature's, killed by him: nobody's kill, so anyone may loot it.
- He lets be a creature calmed by a song, a hidden one and Hale's practice drills, and only looks for creatures where a character could see him.
- Online nobody can harm a guard, so a creature he strikes keeps on whom it was after (offline it often turns on him).
- No protocol or save change. Tests: `tests/server/unit/watch-beasts.test.ts`.

## v0.236 — Online: trading at the travelling merchant's stall (MP-04-01d)

Tobin, the travelling merchant, now trades online while he is at a market, as he does offline (`docs/server/MERCHANT.md` "His stall").

- Tap him (or press E beside him) at Mynoc or Vespar market and his shop opens: bandages, food, lantern oil, arrows, bolts, cloth, vials, pine, iron bars and the basic tools, the goods his cart carries.
- His stall is a shop like any other: his own shelf in the living market (restocked from the stores of the town he is at), his own shop purse (1,000 gold, owner decision D-03), the same counter rules, refusals and journal rows; murderers are refused.
- On the road he says where to find him, and the panel closes when he packs up; dead, nobody is at his stall until he is back.
- No new message and no protocol change: his counter is opened at his own id with the existing `counter` command. His shelf and purse are saved with the realm's others.
- Not yet: spells, pets and far shots at Tobin or Hale; adventurers answering his cry.

## v0.235 — Online: the knowledge skills and Begging (MP-05-08d)

Anatomy, Evaluating Intelligence, Arms Lore, Item Identification, Taste Identification, Forensic Evaluation, Spirit Speak and Begging now work online, on the server, by the offline rules and with the game's own lines (`docs/server/LORE.md`).

- Anatomy and Evaluating Intelligence read yourself, another player, a creature or a pet within 8 m (Evaluating Intelligence a townsperson too); exact figures from 76 skill.
- Arms Lore (weapons and armour), Taste Identification (food, drink, potions) and Item Identification (a short still moment) work from the bag; identifying names a magic property and that is saved with the item.
- Forensic Evaluation tells whose remains lie near you, how long ago they fell and, from 50 skill, who killed them; at a chest whose lock was forced, when and (from 40) by whom.
- Spirit Speak opens the netherworld for 60 s plus the skill. Begging asks a townsperson for a few coins: each gives once in 10 minutes, from a purse of 3-25 gold a day; every coin is journaled as a source (category `begging`).
- New client message `lore { op, nid? }` and item ops `armslore`, `taste`, `appraise` (no protocol version change); the welcome's `authoritative.lore` says the server does them.

## v0.234 — Online: the bard's songs (MP-05-08c)

Bards can play online: Musicianship, Peacemaking, Enticement and Provocation now run on the server, by the offline rules (`docs/server/BARD.md`).

- Every song needs a reed lute and checks Musicianship (0-120) first; then the bardic skill against the hardest creature's difficulty ±25. A song takes a second to play; each skill waits 10 s (5 s after a failure).
- Peacemaking calms every wild creature in reach (bosses aside) for 6 s plus a tenth of the skill: they drop whoever they were after and go for nobody until something harms them. Your own pets stop fighting.
- Enticement draws one creature to where you played for 20 s; a failure turns a hostile one on you. Provocation sets two creatures on each other for 30 s, and nothing draws them off meanwhile; a failure turns both on you.
- Everyone nearby hears the song and sees creatures calmed, enticed or provoked. Playing reveals a hidden bard. New client message `bard { op, nid?, nid2? }` (no protocol version change); the welcome's `authoritative.bard` says the server does it.
- Not yet: Begging and the other lore skills, and songs aimed at characters (the game aims them at creatures only).

## v0.233 — Online: Snooping and Stealing (MP-05-08b)

Thieves work online now, by the game's own rules and the classic shard's rules for other players (`docs/server/THEFT.md`).

- **Snoop** and **Steal** are on the target frame's ⋯ for another player and for humanoid creatures (smugglers, road bandits, captains, orcs, lizardmen), and the Snooping and Stealing skills' Use buttons and hotbar slots work online.
- Snooping (within 1.5 m, in sight) reveals a hidden snooper and, on a success, opens the pack window: what is in the top of the pack, with a Steal button on each item that can change hands. A failure is noticed: a creature turns on you, a player is told you tried.
- Stealing takes a second standing still and does not reveal you. It takes the item you picked (or one at random), part of a stack by your skill, never more than 10 stones. Whether or not it works, you may be noticed ((150 − Stealing) / 150): you are revealed, a creature shouts "Thief!" and comes for you, and a player is told; stealing from a player caught in the act makes you a criminal for two minutes (the law). A Greenhand may not steal, and nobody may steal from a Greenhand.
- A creature's pack is rolled once; its body then holds what is left in it, and the pack is saved with the creature. A theft from a player moves the item between the two characters in one database transaction, as a trade does, journaled as op `steal`.
- Server: `server/src/world/theft.ts`, new client message `thief { op: 'snoop' | 'steal' | 'stop' }`, welcome `authoritative.theft`. Tests `tests/server/unit/theft.test.ts`.

## v0.232 — Online: raids on the travelling merchant (MP-04-01c)

The bandits of Brigand's Rest now raid Tobin's cart online, in every realm, whether or not anyone is watching (Living World step 7, `docs/server/MERCHANT.md` "Raids").

- When Tobin sets out with a full cart, the camp may send two or three bandits down to an ambush point beside his road (exported in `server/data/townsfolk.json` `trader.raid`). They hide, and when he comes close they burst from cover: he freezes, then runs, they go for him and Hale goes for them. Badly hurt, Tobin may abandon the cart; the goods lie on the road, and once the bandits are gone he walks back for what is left.
- The bandits take the goods, dearest first, and carry them home; kill one and its haul falls as "stolen goods". Near a character every blow is fought out; with nobody near the fight is settled at once by the offline rules, so the result is the same.
- Tobin and Hale can now be struck, as offline: a crime against an innocent, and killing one is a murder. His body holds the cargo and his purse; ten minutes later he is back at Mynoc's market with an empty cart.
- Saved as the living system `raids` (what each bandit carries); a raid in progress is called off by a restart, as offline.
- Server: `server/src/world/raids.ts`, fighters in `server/src/world/merchant.ts`; tests `tests/server/unit/raids.test.ts`.

## v0.231 — Online: the travelling merchant (MP-04-01b)

Tobin the travelling merchant and Hale, his caravan guard, now walk the cart road between Mynoc and Vespar online, in every realm, with or without anyone watching (Living World step 7, `docs/server/MERCHANT.md`).

- An hour of game time at each market (asleep at night, a meal at noon), then, by day, out along the road with a cart of up to six of his goods worth about 160 gold ("On to Vespar!"). He walks at the offline pace and hurries past a hostile creature in sight; Hale keeps a step behind him and stands beside his stall.
- Arriving ("Fresh goods from the road!"), his cargo goes onto the shelves of the town's shops that sell those goods (the living market), and a quarter of its worth into his purse.
- The cart road is the game's own, exported once by `tools/export-world.py` (`server/data/townsfolk.json` `trader`: 641 m one way, 648 m back, checked walkable with every door shut), so the server needs no long search.
- Saved as the living system `merchant` (where he is on the road, his hour, purse and cargo); a restart catches up the time away and he arrives if it was long enough. Tapping him on the road or Hale gets the offline lines.
- Not yet: trading at his stall (raids came with MP-04-01c).
- Server: `server/src/world/merchant.ts`; tests `tests/server/unit/merchant.test.ts`.

## v0.230 — Online: the living market (MP-04-01)

Online shops now keep real shelves, as the offline market does (Living World step 2, `docs/server/MARKET.md`).

- Each shop counter of a realm has so many of each good, shared by everyone in the realm. Buying takes from the shelf, each unit at its own price: scarce goods cost more (up to ×1.5), plentiful ones less (down to ×0.85). A shop can sell out ("Sold out. Come back later."); bandages, arrows, bolts, reagents, food, vials and the basic tools never run out (the last few at the top price).
- Selling a good the keeper sells puts it on the shelf and is paid on the same curve (a glut pays less, a shortage a little more). The keeper's gold is still the D-03 purse.
- Shelves restock on the world clock, a quarter of their target a game hour. Metal, wood and fish goods are made from their town's stores, which the townsfolk fill: Vespar's fisher, the woodcutters of Brackenwold and Mynoc, and Mynoc's ore runs to the forge yard. Without stores a shelf comes back only at a trickle. Abeerdoom and the Quay are supplied from afar.
- The counter shows how many are left ("3 left", "last stock", "sold out").
- Server: `server/src/world/market.ts` (the game's `SIM.mkt*` rules), living system `market` (shelves and the towns' stores, saved every minute; Mynoc's ore piles are now saved with it). The travelling merchant's cargo arrives since MP-04-01b; raids on it are still to come.
- Tests: `tests/server/unit/market.test.ts`.

## v0.229 — The law online, parts 3b and 3c: areas, effects, pets and summons against people

Everything that harms by touch or by blast, and every pet and summon, now reaches other characters online under the law (`docs/design/PVP_LAW.md` parts 3b and 3c).

**Part 3b: areas, fields, flasks, traps and weapon effects**

- Chain Lightning, Meteor Shower, Earthshaker and Mass Malison catch every other character in the ring (never the caster); the walls of flame, venom and paralysis touch whoever walks in; a cinder flask's burst deals its whole blast to another character; a rune trap fires on whoever opens the chest. Each is the maker's attack: a crime against an innocent, the victim told, the harm counted for a murder report. A Greenhand is never caught and never catches anyone.
- A weapon proc does to a character what it does offline, with the PvP numbers: Double Strike's share, bleeding from the striker, Stamina Drain, Armour Dent, Shield Disruption, Deep Wound, Concussion's mana cap, Paralyzing Blow, Hamstring (a quarter slower steps, shared with the page's prediction through `s.sl`) and Stagger. Cleave and the wide arc strike the creatures already fighting the striker.
- Riposte answers a parried blow between characters, lawfully.
- Tests: `tests/server/unit/pvp-effects.test.ts`; the area, field, hex-area and rune-trap tests that expected other characters to be left out now expect them caught.

**Part 3c: pets and summons**

- A pet or a controlled summon can be set on another character or on someone else's pet; a wild summon picks any creature, pet or person near it, as offline. Its blows are its owner's attack: a crime against an innocent, the victim told ("Brann's bear is attacking you!"), the harm counted for a murder report.
- Someone else's pet or summon can be struck, shot and cursed, and the areas, walls and flasks catch it (never your own pets). That is an attack on its owner, who may then fight back lawfully. Banishing someone else's summon is too. A pet killed is gone without remains and is never a murder. The page asks once before arming on an innocent's pet; aim assist never picks someone's pet.
- A Greenhand's pets harm no one and are harmed by no one; a Greenhand sets a pet on no one and is no summon's victim.
- Tests: `tests/server/unit/pvp-pets.test.ts`; the pet, pet-spell and summon tests that expected pets and other people to be left out now expect the law.

## v0.228 — The law online, part 3a: spells against people

Harmful single-target spells reach other characters online (`docs/design/PVP_LAW.md` part 3a; until now the server refused them).

- Inflict Harm, the bolts, Delayed Explosion, Mindburst, Inflict Poison, the hexes, Drain Mana, Mana Siphon and Paralyzing Bind can be cast at another character. Each is an attack under the law: a crime against an innocent, the victim told and free to answer, and a murder by spell reportable from the ghost.
- A Greenhand can neither cast them at people nor be their target. A Mirror Ward turns a reflectable spell back on its caster (then no attack was made, as offline).
- The page asks twice before a harmful spell at an innocent, as Attack does.
- Tests: `tests/server/unit/pvp-spells.test.ts`; the magic tests that expected a refusal now expect the attack. Next (part 3b): areas, fields, flasks, rune traps, summons and pets against characters, and the weapon procs' after-effects.

## v0.227 — The law online, part 2: the town watch

The guards of Anniabreen's towns online (MP-04-03; `docs/design/PVP_LAW.md` part 2). Offline they have fought criminals since v0.34.

- Every guard who fights offline (40 of them, in Abeerdoom, Mynoc, Vespar, Brackenwold and Moonglen) stands at his post online: `server/src/world/watch.ts`, exported to `server/data/resources.json` `watch` with each town's jurisdiction (a 60 m circle, or Abeerdoom's walled box without its cemetery).
- A guard goes for a grey or red character he sees in his town, walks up and swings his glaive with the offline guard's skills through the one blow resolver. He gives up as offline (flag run out, out of town, out of sight) and walks back. A character he kills is slain by the guard, no murder.
- A crime a guard sees brings him at once; one a townsperson sees makes them cry for the guards. "Guards!" said overhead calls the watch on a grey or red you can see, once every 6 s.
- Shopkeepers and trainers refuse a murderer, offline and online ("I will not deal with a murderer!"); the banker still serves.
- Online nobody can fight a guard. Not yet online: guards against creatures, Abeerdoom's shift routes.
- Tests: `tests/server/unit/watch.test.ts`. Next: spells, fields and pets on characters (part 3).

## v0.226 — The law online, part 1: players fight players, criminals and murderers

The PvP law as in the old days (owner decision 2026-12-06: "yes" to copying old-school UO; `docs/design/PVP_LAW.md`). The offline game has had it since v0.34; online had no PvP at all.

- One law core for game and server: `shared/law.js` (`SF_LAW`; `SIM.newLaw` in `src/world.js` is it). Blue innocent, grey criminal for two minutes, red murderer at five long-term counts; counts fade after 8 h (short-term) and 40 h (long-term) of play.
- Online, Attack on another character arms on them (an innocent asks twice). Melee and arrows between characters follow the offline blow rules with the PvP proc numbers (`server/src/world/combat.ts characterSwing`). Every swing is an aggression record: attacking an innocent you have no right over makes you a criminal, the attacked may fight back lawfully. A Greenhand neither harms nor is harmed.
- A character murdered online may report each murderer from the ghost (status bar button; `law { op: 'report', id }`). Each report is one count. Names show grey and red to everyone in view.
- A murderer who dies with five or more short-term counts loses 10–20 % of every skill and stat when restored (offline too).
- Full loot online: anyone may open and take from another character's body; taking from an innocent's in its first 90 s is a crime.
- The flag and counts are saved with the character as seconds (`game.characters.law`, migration `20261206230000_character_law.sql`), so they age only in play.
- Tests: `node tests/law.test.js` (also run by `tests/world.test.js`), `tests/server/unit/pvp.test.ts`. Next: guards online (part 2), spells and pets on characters (part 3).

## v0.225 — Greenhand: new players protected for their first 5 hours

Anniabreen is full loot, except for a new player's first 5 hours of play: the **Greenhand** standing (owner decision 2026-12-06), a full copy of the classic new-player status under the game's own name (`docs/design/GREENHAND.md`).

- A new character (offline) or a new account (online) is a Greenhand, shown by a green name and the tag "(Greenhand)". Saves and accounts from before the rule are veterans.
- Creatures that would attack on sight hold back unless the Greenhand strikes first, and the journal says when one does. Death keeps every belonging and carries the ghost to the nearest healer or shrine.
- No player may harm a Greenhand, and a Greenhand may harm no player (offline: no innocent townsperson either). A Greenhand may not steal. Nobody else may loot a Greenhand's kill, and a Greenhand may loot another's kill only two minutes after it fell.
- Online a Greenhand leaves the world at once when its player leaves, from anywhere, with no five-minute linger (`docs/server/LOGOUT.md`).
- It ends after 5 hours of play, or when the player says "I renounce my Greenhand standing" twice within 30 seconds. The Skills page shows the time left.
- Rules `shared/greenhand.js`; game `src/greenhand.js`; server: the account columns `greenhand_s` / `greenhand_end` (migration `20261206190000_account_greenhand.sql`), `World` "the Greenhand standing" and `creatures.ts` `held`. Tests `node tests/greenhand.test.js`, `python3 tests/greenhand-smoke/run.py Shardfall_vX.html`, `tests/server/unit/greenhand.test.ts`.

## v0.224 — Online: leaving the world as in the old days (D-05)

The owner's logout rule, as on the old shards (`docs/server/LOGOUT.md`, with the sources):

- A character whose player leaves, signs out, closes the page or loses the connection stays in the world for five minutes, where creatures can still attack it, then leaves. Coming back within that time resumes the same body.
- Inside an inn (out of combat for two minutes) or by your own secure camp with a bedroll, it leaves at once (a dropped connection keeps the short reconnect grace).
- While one character lingers or plays outside a safe place, another character of the same account cannot enter the realm (`error { code: 'in_world' }`, with the seconds left).
- The inns are exported from the build into `server/data/resources.json` `inns` (`src/online.js onInnSource`). `LOGOUT_LINGER_SECONDS` (default 300; 0 turns the rule off, as the other test suites do). Tests `tests/server/unit/logout.test.ts`, `tests/server/logout.test.ts`.

## v0.223 — Online: shop gold limits (D-03, MP-06-01)

- Owner decision D-03 settled by the numbers (`docs/server/SHOP_PURSES.md`, model `tools/economy/shop_purses.py`): online, every shop pays out of its own purse, one per shop per realm. A purse holds 1,000 gold and refills 150 gold an hour; what players pay for goods tops it up to 3,000. A shop pays only what it holds: part of a sale when short ("That is all I can pay for today."), nothing when empty. The realm's 52 shops can make at most 7,800 gold an hour whatever the population, instead of without limit.
- Online sale prices follow the owner's gear premium and wear (`SF.GEAR_SELL`), as offline.
- The online shop panel shows the server's prices and offers and, on the Sell tab, what the keeper can pay.
- Server: `server/src/world/purses.ts` (living system `purses`), `economy.ts`, `world.ts`; tests in `tests/server/unit/economy.test.ts`.

## v0.222 — Online: secure trade between players (MP-06-02)

Players can trade with each other online, the classic secure-trade way (`docs/server/TRADE.md`):

- Tap another player within 3 m and press **Trade**: both get one window with what each side offers, the gold, and whether each has accepted. Offer backpack items (all of a stack or one), take them back, set the gold; nothing leaves anyone's backpack until both accept the same offer, and any change takes both acceptances back.
- The server completes it in one step with the game's own conserving transfer and the receiver's carrying capacity; if anything does not fit, nothing moves. Both characters and one economy journal row (op `trade`) are written in one database transaction, and both are told when it is saved; until then neither trader's writes can land without the other's.
- A trade ends with nothing moved on Cancel, death, a lost connection, walking apart or five idle minutes. The `trade` message, reserved until now, is a client message (`shared/protocol.js`). Tests `tests/server/unit/trade.test.ts`, `tests/server/trade.test.ts`.

## v0.221 — Online: Game Master roles and audited compensations (MP-09-02)

Game Masters online get roles and a safe way to correct what a character holds (`docs/server/GAME_MASTER.md` "Roles", "Compensations"):

- Roles `observer` (reads), `moderator` (also notices and kicks) and `admin` (also compensations), set by the host in `GM_ROLES`; a GM account without an entry is a moderator, and every refused route is audited.
- `POST /api/gm/grant` and `/api/gm/revoke`: typed commands with a reason and a request id (applied once), a fresh GM sign-in, and one economy-journal row (`gm_grant` source / `gm_revoke` sink, naming the GM, the reason and the transaction it corrects) written in the same transaction as the items, whether the character is in play or not. The economy audit still balances.
- `GET /api/gm/characters/:id/items` and `GET /api/gm/commands`. Tests `tests/server/gm-commands.test.ts`, `tests/server/unit/gm-roles.test.ts`.

## v0.220 — Online: ignore another player's speech (MP-08a)

The first social slice of Stage 08 (`docs/server/SOCIAL.md`):

- Online, choose another player and press ⋯ in the target frame: **Ignore** stops their overhead speech reaching you; **Hear again** undoes it. Options lists everyone you ignore, each with **Hear again**.
- The server does the filtering (`ignore { op, id }`, `Gateway.say`): an ignored character's lines are never sent to you, whatever name or shape they wear; everyone else still hears them, and they are never told.
- The list (at most 100) is kept with the character (`game.characters.ignores`, additive migration) and comes back in the welcome. Tests `tests/server/unit/ignore.test.ts` and the "ignore" case in `tests/server/realtime.test.ts`.

## v0.218 — Online: Abeerdoom's dockers, gardener, grooms and scullion at work (MP-04-02g)

Abeerdoom's working townsfolk keep at their work online (`docs/server/TOWNSFOLK.md` "Abeerdoom's tending and docking"):

- The dockers and the netmender at the quays, the haulers in the mine yard, the gardener on Crown Green, the grooms at the mews and the scullion at the castle kitchen move between four spots of their place every 22 to 38 s and take a stroke every 5 to 8 s while someone watches (`folk { swing: 1 }`, the lunge as offline).
- Arriving at a stop of a stroll or of work, one time in three a townsperson says the act's line in earshot, then nothing for 40 s.
- `server/data/townsfolk.json` carries the four work spots (`src/online.js` export). Tests `tests/server/unit/townsfolk.test.ts`.

## v0.219 — Online: hidden smugglers and bandits, and their ambushes (MP-04-04c)

Creatures that lie hidden now do so online too (`docs/server/LIVING_WORLD.md` "Step 6, part 3"):

- Brine smugglers (one in two) and road bandits (three in ten) may lie hidden when they come into the world and whenever they get home, by the game's own `hideChance` (now exported with the species in `server/data/population.json`). Cutpurse Hollow's bandits hide while they lie in wait by the road and come out walking back. The save keeps who is hidden.
- Nobody is shown a hidden creature and nobody can choose it. One that has a character to go for creeps up unseen and, within 2.4 m, springs out with "Ambush!", its blow already winding up (the page shows the shout and the wind-up as it appears).
- Any blow or spell brings it out; so does Detecting Hidden when the search beats it (the species' `hide`, else 0.8 of its difficulty) and Unveil on the spell's roll. Both now count hidden creatures in what they found.
- Whether one hides draws from its own dice stream, so no other creature's rolls move. Tests `tests/server/unit/hidden-creatures.test.ts`.

## v0.216 — Online: Mynoc's fetch round, drill and ore runs (MP-04-02f)

Mynoc's townsfolk keep their routines online (`docs/server/TOWNSFOLK.md` "Mynoc's routines"):

- Jory, the forge apprentice, walks between the rack at the forge's door and the hearth while anyone watches; Rook and Elsie swing at the drill (`folk { swing: 1 }`, the page plays the lunge); the shift boss calls the muster when his crew stands with him; a handover, a delivery, a notice, a survey, the campfire and the other one-off acts get their line once on arrival, in earshot.
- The ore runs: Mynoc's miners leave their hauls at the mining camp, Garth the carter loads up to 24 there, weighs them in at the weigh house and takes up to 10 on to the forge yard every ten minutes. The page draws his ore cart behind him in his cart blocks, heaped while loaded (`folk { cart }`). The piles are the realm's and not saved, as offline.
- Offline: the apprentice's hearth-side stop is now open floor beside the anvil, so his fetch round really walks (the old spot stood in the anvil and he never went). `server/data/townsfolk.json` carries the round (`people[].steps`). A walker sliding to and fro against a corner now counts as stuck and plans again. Tests `tests/server/unit/townsfolk.test.ts`.

## v0.217 — Online: townsfolk sleep upstairs; the King's Rest's lodgers (MP-04-02e)

Online townsfolk now sleep where they sleep offline (`docs/server/TOWNSFOLK.md` "Beds upstairs"):

- The five Abeerdoom citizens whose house has an upper floor go up its stair to bed at night and come down in the morning; the King's Rest's three lodgers (Rosamund, Gideon and Briony) live online too, breakfast and evenings at the inn, the night in their own guest rooms.
- `server/data/townsfolk.json` carries each upper floor's stair (`storeys`: foot, landing, pocket box) and the beds where they are. A walk between floors goes to the stair, takes it in one step and walks on; unseen, they are simply there.
- Offline: the lodgers' daily shift comes from their names, not their actor numbers, so the export is the same on every load. The page draws a stair taken by someone else as a jump, not a slide across the map. Tests `tests/server/unit/townsfolk.test.ts`.

## v0.215 — Online: townsfolk carry their hauls to the buyer (MP-04-02d)

Online townsfolk now work and haul as they do offline (`docs/server/TOWNSFOLK.md` "Hauls"):

- Miners and woodcutters at work take a stroke every 6 s from the realm's own rock face or tree beside them, the same nodes players work: a face they empty is told to everyone near and gives nothing until it refills. Fishers land a fish every other cast. With 8 in hand they carry the haul to their buyer, sell it and go back to work; a scheduled trade block sells what they carry.
- Abeerdoom's porters walk their round in order (the ship, customs, the King's Warehouse, the market drop) with a crate, and say a haul line at the drop when someone is near.
- `server/data/townsfolk.json` gives the porters' haul block its four legs. No new message: `folk { act: 'trade' }` on the way to the buyer. Nothing is saved; nothing changes offline. Tests `tests/server/unit/townsfolk.test.ts`.

## v0.214 — Online: townsfolk sit at the inns' chairs (MP-04-02c)

Online townsfolk now take the inns' chairs as they do offline (`docs/server/TOWNSFOLK.md` "The inns' chairs"):

- At a meal or the evening's gathering, about seven in ten of those who reach the hall take a free chair near them, walk to it (or are simply there when nobody sees), and sit facing the table for about an hour of game time; then they get up, step back to the hall and may sit again later. A new block of the day or a fright gets them up at once. Each chair holds one.
- The 151 chairs are exported from the build into `server/data/townsfolk.json` (`seats`); `folk` and the townsperson's `actor.enter` gain an optional `sit: 1`, and the page draws the offline sitting pose. Tests `tests/server/unit/townsfolk.test.ts`. Nothing changes offline; no save change.
- A phone whose connection dies now notices sooner: every step or command the page sends also checks the line, so a socket that hears nothing for 6 s after one is dropped and the page reconnects (before, it waited for the next 5 s ping, 6 to 12 s in all). `tests/e2e/network_flow.py` also waits for each side to see the other again after a reconnect, not only A to see B.

## v0.213 — Online: camp patrols, hunting trips and creatures fighting each other (MP-04-04b)

Online, the wilds now move on their own, by the offline game's rules, kept by the server (`docs/server/LIVING_WORLD.md` "Step 6, part 2"):

- **Camps send members out.** Kragmaw's orcs and Scalemire's lizardmen patrol the nearest road and come back, the Ashen Barrows dead walk the road at night and turn back at dawn, Cutpurse Hollow's bandits wait beside the road, and Greywolf's pack travels to the deer grounds to hunt. Brigand's Rest stays home. Trips go on even when nobody is near.
- **Creatures fight and hunt each other.** Wolves and other predators hunt deer and hares when hungry and feed at the kill, prey bolts from them, orcs fight wolves, the undead attack the living. You see it blow by blow when you are near; a kill leaves remains you can loot.
- **Fights far from everyone** are settled at once by the same rules: the loser dies (remains and all) or gets away.

## v0.213 — Online: cleared camps stay cleared (MP-04-04a)

Online, the camps of the wilds now keep the offline game's rules for clearance, kept by the server (`docs/server/LIVING_WORLD.md` "Step 6, part 1"):

- Kill the last member of a camp (Kragmaw Camp, Greywolf Den, Brigand's Rest, Cutpurse Hollow, the Ashen Barrows, Silkwood, Trollgate, Scalemire, Harpy Roost, the Hollowdeep and Wyrmhold mouths) and it **falls silent**: nothing comes back for 25 minutes (15 at a dungeon mouth), then one member every 75 seconds until it is full again. Players near the camp see the message.
- A member that leaves without dying (tamed, sunk at dawn, banished) does not clear the camp.
- The clearance is saved with the world and keeps running while the server is down: after a restart a cleared camp gets back only the members it would have had by then.

## v0.212 — Online: townsfolk take fright and shelter, and talk (MP-04-02b)

Online townsfolk now react to danger and speak as they do offline (`docs/server/TOWNSFOLK.md` "Fear and shelter", "Talk lines"):

- A creature that would fight a townsperson, in sight within 12 m, frightens them: the first fright shouts "Get inside! Something is out there!" overhead, and they drop what they were doing and make for shelter (home if it is within 45 m, else the nearest building of their town). About three game minutes after the last sight of it they are calm again and go back to their day. A deer, a pet or a dead creature frightens nobody.
- At supper and the evening's gathering, a townsperson with company near says one of the game's own lines every half minute or so, and a sleeper says "Zzz…", only when a player is near enough to hear. Tapping a townsperson within reach gets a word from them on your screen.
- The shelters and the lines are exported from the build into `server/data/townsfolk.json`; `folk` gains an optional `say`. Tests `tests/server/unit/townsfolk.test.ts`. Nothing changes offline; no save change.

## v0.211 — Online: townsfolk going about their day (MP-04-02)

Online realms now have their townsfolk (Living World step 4, `docs/server/TOWNSFOLK.md`). The 76 people of Abeerdoom, Mynoc, Vespar, Brackenwold and Moonglen who keep a daily routine offline keep it online: miners go to the face at dawn, porters haul at the docks, citizens stroll and meet at the inns, everyone goes home at night.

- Where each block of their day takes them is exported from the build with the game's own rules (`server/data/townsfolk.json`, `tools/export-world.py`). Bankers, shopkeepers and teachers stay at their counters; guards, the travelling merchant and the King's Rest lodgers are not online yet.
- With nobody near, they are simply where the clock says (nothing to save; a restart puts them back). When a player can see them they walk there on a path, opening and closing doors as offline. They are drawn with the offline wardrobe, dressed for work or for rest by what they are doing.
- New server message `folk { nid, act, doing }` and `actor.enter` kind `folk`. Tests `tests/server/unit/townsfolk.test.ts`. Nothing changes offline; no save change.

## v0.210 — Online: Veil of Invisibility and Unveil (MP-05-06b)

Online, two more spells now work on the offline game's rules, kept by the server (`docs/server/MAGIC.md` "Veil of Invisibility and Unveil"):

- **Veil of Invisibility** hides you, or another player you cast it on, for 1.2 seconds per point of Magery. You vanish from other players' screens and creatures lose you. Moving, raising a weapon, taking a wound, casting or running out of time ends it. Cast over your own Hiding, it ends without giving you away.
- **Unveil**: tap the ground (or tap the spell again to centre it on yourself). Every veiled player within 3 m is revealed at once, and players hidden by skill are found on a roll of your Magery and Detecting Hidden against their Hiding and Stealth.

## v0.209 — Online: carving remains, kindling and campfires (MP-05-04b / MP-05-05b)

Online, two things the offline game has and the server did not now work too, on the offline game's rules (`docs/server/CAMPING.md`):

- **Carve** a creature's remains with any blade (a skinning knife, a knife or dagger in the pack, or an edged weapon in hand): 1.4 s standing still, then hides, meat, sinew or bone as the creature gives go into your pack, saved at once. Each remains carves once, by anyone, also after a server restart; what your pack cannot hold is left at your feet.
- **Camping**: with a blade by a tree, cut kindling; with kindling, light a campfire beside you (a Camping check). The fire is seen by everyone, is a cooking fire for anyone for two minutes, and becomes secure if you stay by it for 30 s; then a bedroll makes camp. Never inside a dungeon.
- Server data re-exported (`tools/export-world.py`): the species now carry what carving gives, and the resource layer the fire-pit and tree tiles. Tests `tests/server/unit/camping.test.ts`. Nothing changes offline; no save change.

## v0.208 — Online: Veiled Identity and Borrowed Form (MP-05-06b)

Online, two more spells now work on the offline game's rules (`docs/server/MAGIC.md` "Veiled Identity and Borrowed Form"):

- **Veiled Identity** gives you a borrowed name for 60 + Magery seconds. Other players see it over your head and in your speech; your body, kills and pets stay yours.
- **Borrowed Form** turns you into a marsh hound, reed boar or dock rat for 60 + Magery seconds. Other players now see the shape too. Gear, stats and footprint stay your own.
- Both end on death and are not saved.

## v0.207 — Online: active meditation and learning scrolls (MP-05-06b)

Online, two last pieces of magic now work on the offline game's rules, kept by the server (`docs/server/MAGIC.md` "Meditation and learning scrolls"):

- **Meditate** (Abilities, the Skills page or a hotbar slot): with empty hands and nothing hitting you, your Meditation is checked against how empty your mana is; 5 s between tries. In the trance your mana comes back about twice as fast; a step, a blow, preparing a spell, hiding, Escape or full mana ends it. Heavy armour still stops it.
- **Learn** on a spell scroll in your backpack writes the spell into your spellbook and uses up the scroll, as offline.

## v0.206 — Online: Hiding and Stealth (MP-05-08a)

Online, Hiding and Stealth now work on the offline game's rules, kept by the server (`docs/server/STEALTH.md`):

- **Hiding** (Abilities, the Skills page or a hotbar slot): stand still for a moment, then your Hiding is checked; 10 s between tries, and not with a creature on you within 2 m. Hidden, you vanish from other players' screens and creatures lose you and do not find you again.
- **Stealth** (80 real Hiding, light armour) gives you a quiet step for every 10 points; walking spends them, sprinting or running out reveals you. Without Stealth any step reveals you.
- Attacking, releasing a spell, Poisoning, Herding, decoding a map and death reveal you. **Detecting Hidden** now also finds hidden players near you and reveals them.

## v0.205 — Online: Drain Mana, Mana Siphon and Paralyzing Bind (MP-05-06b)

Online, three more spells now work on the offline game's rules (`docs/server/MAGIC.md` "Mana spells and Paralyzing Bind"):

- **Drain Mana** and **Mana Siphon** roll against the target's resist; on yourself Drain Mana spends your own mana. Creatures have no mana, so on them the spell only draws their anger ("no mana").
- **Paralyzing Bind** holds a creature where it stands for 4 + 0.08 × Magery seconds (shortened by its resist), or yourself for about 2 s. Bosses cannot be bound, and anyone just freed from a bind is immune for 6 s.
- Against other players all three wait for the PvP rules.

## v0.204 — Online: A Light for the Quay (MP-05-10c)

Online, Quaywarden Brann's beacon errand now works too, on the offline game's rules (`docs/server/QUESTS.md`):

- Talk to Brann at Saltmarsh Quay to accept **A Light for the Quay** and get a dry wick; lost it? He hands you another.
- A wreck crab of your own rises at the Shore Beacon while you are near; put it down with a blow or a spell, then interact with the beacon to light it (the wick is used up).
- Back at Brann, claim 40 gold and 5 bandages, once, saved together with the items. A reward that does not fit is refused until you make room, so nothing is ever owed.
- The crab is a practice creature: it leaves an empty body and is never saved. The gate notice past Brine Road Gate is shown as offline.

## v0.203 — Online: Conjure Rations, Night Sight and Restore Life (MP-05-06b)

Online, three more spells now work on the offline game's rules (`docs/server/MAGIC.md` "Provisions, Night Sight, Restore Life"):

- **Conjure Rations** puts a travel loaf, cooked fish or soft cheese in your pack; a pack that cannot take it keeps the spell held until there is room.
- **Night Sight** lifts the darkness for 120 + 3 × Magery seconds, on yourself or on another player; the server keeps the time, death ends it.
- **Restore Life** brings back another player's ghost within 2 m, where it stands, at a quarter of its health (tap the ghost while the spell is held).

## v0.202 — Online: healing and blessing your pets with magic (MP-05-07c)

Online, the friendly spells now work on pets as they do offline (`docs/server/PETS.md` "Spells on pets"):

- **Lesser and Greater Mend** heal a pet, **Cure Venom** cures one, and the **stat boons** and **Ward of Protection** go on a pet.
  Select your pet (or tap it while the spell is held). You can mend someone else's pet too.
- **Circle of Cure and Circle of Protection** take in the pets inside the circle, and a pet can be the circle's centre.
- A warded pet takes softer blows from creatures; a hexed wild creature hits a pet as weakly as it hits you.
- Hostile spells still never touch a pet. Nothing changes offline. Test `tests/server/unit/pet-spells.test.ts`.

## v0.201 — Online: the Quay's guild quests (MP-05-10b)

Online, the two guild quests at Saltmarsh Quay now work too, on the offline game's rules (`docs/server/QUESTS.md`):

- **Dena's A Vein by the Water** (Mining 0: three iron ore from a marked Quay face, a bar smelted, the bar shown and kept, 12 gold) and **Mara's Holdfast** (Blacksmithy 0: an iron bar, eight iron rivets forged, four handed over, 15 gold and her supply ledger).
- Dena and Mara keep their posts online: tap one beside you to read the work, accept and claim.
- While the work is open Dena lends a pick at the marked faces and Mara lends her tongs at her own anvil, as offline; nothing of yours wears out with them.
- Each reward is paid once, saved together with the items. The beacon quest (A Light for the Quay) is not online yet.

## v0.200 — Online: Abeerdoom's tutorial quests (MP-05-10)

Online, the optional quests of Abeerdoom are the server's, on the offline game's rules (`docs/server/QUESTS.md`):

- **Greta Delve's First Iron, Hale's A Blade for the Watch and The Cemetery Gate, Tobias Ironhand's An Edge for Hammer & Mail** can be taken, worked and claimed online. Accept and claim at the giver's counter, as offline.
- Progress comes only from what the server itself saw you do: ore from the King's Mine face, a bar smelted, the iron dagger you forged at an Abeerdoom anvil, and Hale's practice creatures put down by your own blade.
- Hale's yard rats and the restless skeleton at the cemetery gate rise for you alone when you are on that step, hit softly, leave empty bodies and are never saved.
- Each reward is paid once: the quest and its reward are saved together. Online there is nothing to collect later: if the reward does not fit, make room and claim again.
- The Quay's guild quests and the beacon quest are not online yet.

## v0.199 — Online: the summon spells (MP-05-06b summons)

The summon spells now work online. **Call Creature**, **Call Air / Earth / Fire / Water Elemental** and **Call Abyssal Daemon**
bring a helper onto free ground beside you that follows, stays or attacks what you tell it (the same Follow, Stay, Pets attack and
Dismiss as tamed pets), and the elementals and the daemon also throw bolts from range. **Spirit Blades** and **Aether Vortex** pick
their own victims among the creatures near them, and can turn on you if you are the toughest (or cleverest) thing around. Summons
share your two control slots with your pets, fade with time and are never saved. **Banish Summon** and **Mass Banishment** send
your summons away. For now wild summons never pick other players, and you can only banish your own, until the PvP rules come.
Nothing changes offline. Docs `docs/server/MAGIC.md` "Summons"; tests `tests/server/unit/summons-spells.test.ts`.

## v0.198 — Online: feeding pets, Veterinary, Animal Lore and Herding (MP-05-07b)

Online, caring for pets is now the server's, on the offline game's rules (`docs/server/PETS.md`):

- **Feeding and loyalty:** a pet grows less happy every 10 minutes it spends in the world unfed; at "unhappy" you hear it is hungry, and one left unfed long enough goes wild. Feed it (the Feed button on your pet, or the Feed a pet ability) with the food its kind eats: meat for hounds, wolves and spiders, fish for snappers and crabs, greens or bread for deer, hares and boars; rats and bears eat anything. Time while you are logged out does not count.
- **Veterinary:** Treat (a bandage, 3 seconds beside your pet) heals a hurt pet, or cures a poisoned one with 60 Veterinary and 60 Animal Lore.
- **Animal Lore:** Lore on any creature tells its health, strength, dexterity, armour, diet, taming minimum and, for a pet, its mood.
- **Herding:** with a shepherd's crook, Herd on a wild animal, then tap where it should go.
- The pet panel shows your pet's mood. Lore and Herd are on a tameable creature's panel. Healing spells on pets are not online yet.

## v0.198 — Online: taming and pets (MP-05-07)

Online, Animal Taming and pets are now the server's, on the offline game's rules (`docs/server/PETS.md`):

- **Taming:** select a creature that can be tamed and press Tame (or use Animal Taming). Stand still for 4 seconds while it holds still; the skill check can teach Animal Taming. A failure can anger the beast. Up to five pets.
- **Pets** follow you (through stairs and recalls), stay, or attack the creature you select ("Pets attack"). They fight with their own numbers, the creature turns on them, and a pet can die. Dismiss lets one go.
- **Saved with your character:** your pets leave the world with you and come back beside you; one told to stay waits where you left it. Everyone else sees them as your pets, and nobody can attack them.

## v0.197 — Online: Wyrmhold's blood channels slow waders (MP-05-09g)

**Blood channels** in Wyrmhold now slow you online as they do offline: wading through one of the gutters on the Slaughter Pits or
the level below cuts your pace by a quarter until you step out. The server and your own screen slow you on exactly the same
steps, so there is no rubber-banding at the edge of a channel. Creatures are not slowed. Nothing changes offline. Docs
`docs/server/DUNGEON_DEVICES.md` "Blood channels"; test `tests/server/unit/wades.test.ts`.

## v0.196 — Online: treasure maps (MP-05-09f)

**Treasure maps** now work online. Strong creatures sometimes leave one in their remains, bosses always do, and the deepest chests
hold one now and then. With a mapmaker's pen and enough Cartography, press Decode on the map: the spot is pinned on your map. Go
there with a pickaxe and press Dig: after three seconds a locked, trapped chest comes out of the ground and its guardians rise to
defend it. Pick the lock (Detecting Hidden and Remove Trap work on it too) for gold, good gear, magic and sometimes a better map.
A dug chest stays put through a server restart. Nothing changes offline. Docs `docs/server/DUNGEON_DEVICES.md` "Treasure maps";
tests `tests/server/unit/treasure.test.ts`.

## v0.195 — Online: the walls and Dispel Field (MP-05-06b fields)

The six field spells now work online. **Wall of Stone** and **Wall of Aether** raise a short wall across where you aim that
nobody can walk through (stone also blocks sight, spells and arrows), for everyone in the realm and for creatures too; **Wall of
Flame** burns, **Wall of Venom** poisons and **Wall of Paralysis** holds creatures that walk into it. For now these three only touch
creatures and the mage who cast them, never other players, until the PvP rules come. **Dispel Field** unravels one segment of a
wall or closes one mouth of a Rune Gate. Aim them by tapping the ground within 9 m. Nothing changes offline. Docs
`docs/server/MAGIC.md` "Fields"; tests `tests/server/unit/fields.test.ts`.

## v0.194 — Online: the chest spells (MP-05-06b containers)

Four chest spells now work online on the world's chests, as offline. **Rune Trap** puts a spark on a chest's latch that bursts when
the lid next lifts (for now it only hurts the mage who set it; on anyone else it bursts harmlessly until the PvP rules come);
**Unravel Trap** pulls it out; **Open Seal** undoes the lock for ten minutes at Magery 40 (second-tier chests) or 70 (third-tier),
so the next Interact opens the chest without lockpicks (an armed trap still fires); **Far Hand** touches the latch from afar and
sets off a rune trap there. **Arcane Lock** stays refused: no world chest is yours. Aim them by tapping a chest within 9 m. Also
fixed online: a chest trap's sound and blast now show (a comment had swallowed them). Nothing changes offline. Docs
`docs/server/MAGIC.md` "Containers"; tests `tests/server/unit/chest-spells.test.ts`.

## v0.193 — Online: Rune Gate (MP-05-06b travel)

**Rune Gate** now works online. Cast it on a marked rune and a pair of shimmering gates opens for 30 seconds: one where you stand,
one at the rune's place. The gates belong to the whole realm, so anyone (you, friends, strangers) who steps into either mouth is
asked "Step through?" and comes out beside the other mouth, on free ground. Ghosts, the overloaded and anyone held fast stay
behind. Players who log in while a gate is open see it too. Nothing changes offline. Docs `docs/server/MAGIC.md` "Travel"; tests
`tests/server/unit/travel-spells.test.ts`.

## v0.192 — Online: the dungeon bosses' summons and the Archdaemon's flood (MP-05-09e)

Online, the dungeons' summoners now call help as offline, run by the server (`docs/server/DUNGEON_DEVICES.md` "Summons"):

- The **Gilded Wyrm** calls three of its brood at half its life; they slither back after 45 s.
- The **Lich of Sorrowstone** raises two grave knights at its sarcophagi at two thirds of its life and two more at one third; they crumble after a minute.
- The **Archdaemon** floods its hall at two thirds (standing in a pool burns 12 a second for 40 s) and tears two bound daemons out of the altar fire at one third.
- **Tithe-priests** and the **High Priest** call a bound daemon when they fight you, then every 40 s; bound daemons are pulled back after 45 s.

Not online yet: treasure maps, the blood channels' slow, spell resistance for creatures' bolts.

## v0.191 — Online: Blink Step, Mark Rune and Rune Recall (MP-05-06b travel)

Three travel spells now work online, as offline. **Blink Step** takes a tap on open ground within 9 m and in sight (not a stair,
nobody standing there) and puts you there. **Mark Rune** opens the rune list: the rune you pick remembers where you stand (never
inside a dungeon level or on a stair) and keeps it, named after the place, through logouts and restarts; overwriting a marked rune
asks first. **Rune Recall** takes you to a marked rune's place (not while overloaded or held fast). A refused release keeps the
spell held. Rune Gate stays offline for now. Nothing changes offline. Docs `docs/server/MAGIC.md` "Travel"; tests
`tests/server/unit/travel-spells.test.ts`.

## v0.190 — Online: Rebounding Armor and Mirror Ward (MP-05-06b)

Online, the two wards now work as offline (`docs/server/MAGIC.md`, "Wards"):

- **Rebounding Armor**: a shell of 5 + Magery/5 points for 120 seconds. Each landed melee blow from a creature is soaked before your armour and your parry, up to what is left; a fifth of what it soaked goes back to the striker. Arrows, bolts and creatures' spells pass it. The HUD chip shows what is left; a spent shell is gone.
- **Mirror Ward**: one charge that turns the next reflectable hostile spell cast at you back on its caster, kept until used or death. Creatures' spells are not reflectable (as offline), and characters cannot cast hostile spells at each other online until the law comes (MP-07-00), so for now the charge is held and shown.
- The two are exclusive, go only on yourself and go off as soon as they are prepared, as offline. Death ends both; they are not saved.
- Tests: `tests/server/unit/wards.test.ts`.

## v0.189 — Online: Gilt Maw's hoards, Sorrowstone's tombs and shrines, Wyrmhold's captives and bowls (MP-05-09d)

Online, the dungeons' fixtures now work as offline, kept by the server (`docs/server/DUNGEON_DEVICES.md` "Fixtures"):

- **Hoard piles** (Gilt Maw) pay gold and may wake what sleeps under them; the third pile on a level warns you, the fourth curses you with the Maw's venom.
- **Tombs** (Sorrowstone) pay gold and grave goods and may raise their sleeper; past two on a level a pale wraith comes to mourn. **Mourning shrines** heal, cure and forgive the level's shame.
- **Cages** (Wyrmhold) free a captive who pays you, and the Tithe answers the alarm; **offering bowls** pay well, and a bound daemon comes to collect for 45 s.
- A used fixture is used for everyone in the realm and comes back out of sight, as offline. What your pack cannot hold is left in a pile there. Greed and shame are your own.

Not online yet: treasure maps, Tithe casters' summons, the bosses' brood and risen knights, hidden creatures and snares.

## v0.188 — Online: area spells (MP-05-06b areas)

Chain Lightning, Meteor Shower and Earthshaker now work online, as offline. Chain Lightning and Meteor Shower are released on a
creature, another person or yourself as the centre: everyone in view sees the warning ring, and a second later one 6d8 pool is
shared among the creatures within 2 m of that spot and in its sight (whole shares, the remainder to the nearest), each share
resisted and soaked by wards like any spell. Earthshaker is centred on the caster and takes half of each creature's current hit
points within 8 m. A pool over empty ground is lost. Other characters inside an area are left out until the PvP rules exist
(MP-07-00). Nothing changes offline. Docs `docs/server/MAGIC.md`; tests `tests/server/unit/areas.test.ts`.

## v0.187 — Online: boons and hexes (MP-05-06b)

Online, the stat spells and the armour spells now work as offline (`docs/server/MAGIC.md`):

- **Boons** (Fleet Agility, Fox Cunning, Giant Strength, Threefold Blessing) on yourself, another character or a creature: +Magery/10 to the stat for 20 + Magery seconds. Your health, mana and stamina caps follow at once; the pools never fill from a boon, and clamp down when it ends.
- **Hexes** (Stumble, Cloud Mind, Sap Strength, Threefold Curse, Mass Malison) on creatures and on yourself: −Magery/10, shortened by the recipient's Resisting Spells. A hexed creature turns on the caster; a strength hex weakens its blows, a dexterity hex its aim. Hexes on other characters wait for the law (MP-07-00); Mass Malison leaves other characters out.
- **Ward of Protection** and **Circle of Protection**: +Magery/5 armour rating against creatures' blows for the boon's time.
- One strongest boon and one strongest hex per stat, as offline. Death ends them all. They are not saved: a save always keeps your natural stats, and a stat point you gain meanwhile lands on the natural value.
- Tests: `tests/server/unit/boons.test.ts`.

## v0.186 — Online: Detecting Hidden and Remove Trap on dungeon chests (MP-05-09c)

Online, the dungeon chests' traps can now be found and disarmed as offline (`docs/server/DUNGEON_DEVICES.md`):

- **Detect Hidden** (Abilities, Skills or a hotbar slot): 0.8 s standing still, 10 s apart. On a success it finds the chest traps and mimics around you that your skill beats; what you find is yours alone.
- **Remove Trap** on a trap you found: 50 real Lockpicking and Detecting Hidden, 2 s standing still. A success clears the trap; a failure sets it off three times in ten.
- A mimic you found warns you once before it wakes, and cannot be disarmed. The Lockpicking button now works on the chest beside you.

Not online yet: treasure maps, Gilt Maw's hoards, Sorrowstone's tombs and shrines, Wyrmhold's captives, hidden creatures and snares.

## v0.185 — Online: venom on blades (MP-05-02c)

Poisoning now works online, as offline. The Poisoning panel applies a poison potion to the blade or point in hand, or to a piece of
food, in two seconds standing still; the server checks the potion and the target, rolls Poisoning in the potion's window, uses the
potion (the vial comes back) and loads the weapon with 18 / 16 / 14 / 12 charges by strength (the dagger and the butcher knife two
more). Every blow that wounds a creature spends a charge and poisons it, ticking like Inflict Poison and credited to you; the charges
are saved with the weapon. Poisoned food splits off one piece and poisons whoever eats it. Nothing changes offline. Docs
`docs/server/WEAPON_PROCS.md`; tests `tests/server/unit/venom.test.ts`.

## v0.184 — Online: creature venom, the cinder flask and the hotbar (MP-05-03b)

Online, three more things work as offline (`docs/server/USE.md`):

- **Creature venom**: a mire spider, giant spider, dread spider, bog slime or giant serpent poisons you by its own chance when one of its blows wounds you (`MON[type].poison`, now in the exported species). The poison ticks, and bandages, antidotes and Cure Venom clear it, as before.
- **Cinder flask**: tap the ground within 9 m (and in sight) to throw it. It is spent when thrown, shares the potion gap and has its own 14 s cooldown; 1.3 s later it bursts and burns every creature within 2.4 m for 15 + 5 × Alchemy / 100 (the thrower takes half when standing in it). Everyone in view sees it fly and burst. It never hurts another character (PvP waits for the law).
- **The hotbar is kept by the server**: a change on the page is sent (`hotbar { slots }`, checked once a second), saved with the character's position and given back on the next visit, also after a quick reconnect.

Not online yet: venom on weapons (Poisoning, MP-05-02c) and pets as patients (Veterinary, with taming).

## v0.183 — Online: chests, traps, mimics and levers

Online characters can now open the world's chests (MP-05-09b, first group of the dungeon devices; `docs/server/DUNGEON_DEVICES.md`). The 112 chests of the world (every dungeon's and the overworld's) are exported with the resource layer into `server/data/resources.json` by `tools/export-world.py`, with Liar's Keep's four mimics, its reveal levers and false walls.

- Interact (E) beside a chest: a locked chest needs lockpicks; the server picks the lock (2 s standing still, Lockpicking checked and learned; a failed pick breaks the lockpick three times in ten, saved and journaled at once). A picked lock lifts the lid: an armed trap fires (an explosion or a poison needle), then the loot lies in the chest for anyone beside it, looted like remains, for 10 minutes; then the chest relocks with a new trap roll. The loot is a `loot` source in the economy journal, and an open chest goes through a server restart with the ground.
- Gilt Maw, Sorrowstone and Wyrmhold chests keep their trap floor when they relock, online and offline (`trapMin`; offline the floor was lost at the first relock).
- A mimic chest wakes as a mimic; its chest is gone for everyone in the realm and comes back 15 minutes later, with the mimic dead and nobody near.
- Liar's Keep's levers open their false wall for the whole realm (until a restart, like doors); the client's prediction walks on the same ground (`tiles` message, `shared/collision.js setTile`).
- Not online yet (MP-05-09c): Detecting Hidden and Remove Trap on chests (online every trap fires), treasure maps from chests, the other devices (hoards, tombs, shrines, captives, Tithe casters).
- Tests: `tests/server/unit/chests.test.ts`.

## v0.182 — Online: the weapons' own numbers

Online fights now use every weapon's innate property, as offline (MP-05-02b). The broadsword's and scepter's skill bonuses, the
pike's and bows' point-blank penalty, the scimitar's cut on the move, the mace's reliable roll, the metal's extra damage (also on a
Riposte), the cleaver, executioner's axe, halberd and skinning-knife bonuses, the hammers' and crossbow's armour penetration, the
katana's quick recovery after a miss, the short bow's faster aim and the crescent blade's and scythe's wide arc all count on the
server. The online swing timer is now Weapon System V1.1's (each weapon's own interval, Dexterity and stamina), and each swing costs
the weapon's stamina. The exported creature list marks animals for the skinning knife. Nothing changes offline. Docs
`docs/server/WEAPON_PROCS.md`; tests `tests/server/unit/innate.test.ts`.

## v0.181 — Online: poison and cures (MP-05-06b)

Online, the poison spells now work as offline (`docs/server/MAGIC.md`):

- **Cure Venom** on yourself, another character or a creature: one roll (`MG.cureChance`, Magery against the poison's tier). Success clears the poison and its pending ticks and gives the second of immunity a cure gives offline; a failure leaves the poison as it was.
- **Circle of Cure** anchored on yourself, another character or a creature: everyone living within its 2 m ring and in sight of the anchor gets their own roll at +0.20. Everyone in view sees the ring and who was cured.
- **Inflict Poison** on a creature: tier 1, 2 or 3 by Magery, one tier lower when the creature resists; it ticks `SF.POISON[tier]` every 2 s, four times, credited to the caster, and the creature turns on you. On yourself it poisons you (bandages, potions and Cure Venom clear it). On other characters it stays refused until the law (MP-07-00).
- Any poison that reaches a character now honours the second of immunity after a cure, as offline (`game.js applyPoison`).
- Tests: `tests/server/unit/magic.test.ts`.

## v0.180 — Online: smelting, crafting and repairs

Online characters can now smelt, craft and repair (MP-05-05). The server knows every forge, anvil, workbench, alchemy still and cooking fire of the game (exported from the build into `server/data/resources.json` by `tools/export-world.py`) and resolves every attempt by the game's own rules: the station, tool, skill, material gate and inputs are checked, a success makes the piece with its quality, material and maker (exceptional work carries your mark at 100 if you ask), a failure loses a quarter of each input, the tool wears and breaks, the skill rises, and every attempt is saved at once and journaled. All recipes of the registry work, Inscription's included (it spends the spell's mana). Batches of up to 20 stop when you move, are hit or run short. Worn weapons and armour are mended at the anvil or a workbench with a repair kit. Interact (E) at a station opens the game's own crafting panel online. Nothing changes offline. Docs `docs/server/CRAFTING.md`; tests `tests/server/unit/craft.test.ts`.

## v0.179 — Online: bandages, potions and food

Online, bandages, potions and food work (MP-05-03, `docs/server/USE.md`). The bag's **Use**, **Eat**, **Bandage self** and **Bandage other** buttons and the hotbar (1-3) send `item { op: 'use' }`; the server checks it with the game's own rules, spends the item and saves it with the character's health in one transaction.

- Bandages as offline: 15 s on yourself, 5 s on another character within 2 m; heal, cure poison (60 Healing / 60 Anatomy) or bring another character's ghost back (80 / 80); a blow while working is a slip; each treatment teaches Healing and Anatomy.
- The healing draught, stamina tonic, antidote and mana tonic, each with its cooldown and the gap between any two. The cinder flask is not online yet.
- Food: one bite, fed for 5 minutes (health back at 1 HP/s out of combat); poisoned food poisons, and poison ticks on the server.
- Each use is a row in the economy journal (`item.use`, no gold). Cooldowns, poison and being fed survive a reconnect, not a server restart.
- Not online yet (MP-05-03b): creature and weapon venom, pets as patients, the cinder flask, the hotbar saved online.
- Tests: `tests/server/unit/use.test.ts`; the browser flow eats online (`tests/e2e/online_flow.py`).

## v0.178 — Online: mining, lumberjacking, foraging and fishing

Online characters can now gather (MP-04-05 and MP-05-04). The server keeps every tree, rock face, reed bed and dungeon vein the offline game has (exported from the build into `server/data/resources.*` by `tools/export-world.py`) and resolves every stroke by the game's own rules: the tool and the grade's skill minimum are checked, ore and logs (with the seam's specialty once your skill reaches its gate), reagents and fish go into your backpack within its carrying limit, the pickaxe, hatchet or rod wears and breaks, the skill rises, and every yield is saved at once and journaled. Nodes are shared by the whole realm: miners at one face empty it together, everyone sees a stump or a spent face, and it refills after its time, also through a server restart. Dungeon levels roll their rock faces from their own ore tables, as offline. E (Interact) and the target panel's Mine, Chop, Fish, Gather and Survey buttons work online as they do offline. Nothing changes offline. Docs `docs/server/GATHERING.md`; tests `tests/server/unit/gather.test.ts` and the browser flow (`tests/e2e/online_flow.py`), which now mines at a Quay face. The web build's background sound download now waits while the page is hidden or offline and is aborted when the page is left, so following the sign-in link no longer makes Safari log a failed load for each sound in flight.

## v0.177 — Online: weapon procs (MP-05-02)

Online, every weapon's automatic proc now fires as it does offline (`docs/server/WEAPON_PROCS.md`). Nothing is pressed: the server rolls each landed blow's proc on its own stream with the game's rules (`SF.PROC`) and applies it.

- On creatures: Bleeding Wound bleeds every 2 s, Double Strike strikes again, Cleave reaches the other creatures fighting you, Paralyzing Blow holds and Hamstring slows (bosses are immune), Stagger delays a wind-up, Armour Dent weakens armour, and Precision Hit, Crushing Blow and Armour Pierce change the hit itself. Cooldowns are per character and survive a reconnect; a weapon swap locks procs for 2 s.
- Creatures that fight with a weapon (`SF.MON_WPN`, now in `src/rules.js`) roll its proc on you: an orc's club drains stamina, a troll's maul dents your armour, a lizardman's spear holds you in place for a moment (your steps wait until it ends).
- Riposte online: a sword, cutlass, sai or quarterstaff parries without a shield at half the chance, as offline, and a parry can answer with a counterattack.
- You see the proc's name over the target, a journal line and its sound; bleeds and extra strikes show their damage.
- A boss's bolt with a magic circle is now a spell online again (the creature host dropped the circle).
- Tests: `tests/server/unit/procs.test.ts`.

## v0.176 — Online: magic, first group (MP-05-06)

Online, spells are cast on the server (`docs/server/MAGIC.md`). **Spells** on the online bar opens your spellbook; Cast (or Read for a scroll) prepares, the server holds the spell for 30 s, and a tap on a creature, a person or yourself releases it. Esc or the Cancel button lets it go.

- New client message `cast { op: prep | release | cancel }` (no longer reserved). The server checks the book or scroll, the Magery gate, the reagents, the mana, range and line of sight, and rolls the success, the resistance and the damage with the game's own rules (`server/src/world/magic.ts`, `World.cast`). Mana is the server's: spent at preparation, regenerated once a second at the Meditation rate, in the self state (`mana`, `manaMax`) and saved with the character. Reagents are taken when the preparation ends and journaled (`spell.cast`).
- A blow or a step interrupts a preparation (half the mana is lost, as offline); a held spell is never broken by blows.
- Online in this first group: Arcane Arrow, Inflict Harm, Cinderball, Forked Lightning, Aether Bolt, Delayed Explosion, Flame Pillar, Mindburst, Lesser Mend and Greater Mend. The other spells are refused before anything is spent (MP-05-06b).
- A creature's magic bolt (the liches, the Sorrow Lich, the Tithe priests, the Archdaemon, the ash wisp) is now a spell online as offline (`game.js magicStrike`): it always lands for half its roll, halved again when Resisting Spells resists, and Resisting Spells learns from it. The species export `magic`, `resist` and `int`.
- Tests: `tests/server/unit/magic.test.ts` (protocol, castSlot's checks, a full Arcane Arrow cast, range, sight and no spells on other people, interruptions, the 30 s hold, the mends, mana regeneration, the bolt and Resisting Spells, Mindburst).

## v0.175 — Online: the dungeons come alive, bosses included

Online, the six dungeons are no longer empty (MP-05-09). The stairs have led into them since MP-05-01, but the server left every creature inside the `LEVELS` pockets out of its population. Now the Sunken Bell, Hollowdeep, Liar's Keep, Gilt Maw, Sorrowstone and Wyrmhold are filled as offline, level by level, with the Crimson Tithe in Wyrmhold, and each boss waits in its lair: the Bellkeeper, the Hollow Mother, the False King, the Gilded Wyrm, the Sorrow Lich and the Archdaemon.

- `src/online.js onPopulationSource` no longer skips spawners inside `LEVELS`: 1544 spawners (66 species) are exported to `server/data/population.json`, each boss once with its long respawn (`delay`). The species also carry `wardEvery`, `ranged2` and `rare` now.
- The bosses fight as offline (`game.js aiMon` / `monStrike` / `damageMon` / `killMon`, in `server/src/world/creatures.ts` and `combat.ts`): an area slam (`aoe`) strikes every living character within its radius once; a bolt (`ranged2`) at whoever stands out of reach but within range, every 5 s, flies to where it was aimed (14 tiles a second) and is dodged by stepping more than 1.1 tiles aside; a boss ward takes at most half of each blow (`BOSS_WARD_SHARE`) and re-forms `wardEvery` seconds after it breaks. New combat events: `tele` with `mode: 'aoe' | 'r2'`, `blast`, `bolt`, `dodged`, `ward`. A bolt is resolved as a blow with the bolt's damage range (spell resistance for magic bolts comes with Magery online).
- Rare drops online (`server/src/world/items.ts rollLoot`), as offline: each by its chance, worn 60-100 %, a boss's always with a hidden magic property (up to level 5), another creature's one time in three (up to level 3).
- The online bar has an **Options** button: the settings kept on this device (Reduced gore, names, zoom, sound, music, handedness) work online. Reduced gore was already honoured online when set offline; now it can be changed there.
- Not online yet: dungeon ore (mining comes with gathering, MP-05-04), boss treasure maps, and the dungeons' own devices (chests and traps, levers, mimics, hoards, tombs, shrines, captives, the Tithe's casters): MP-05-09b in `docs/server/MP_BACKLOG.md`.
- Tests: `tests/server/unit/dungeons.test.ts` (every boss exported and spawned in its lair, a boss goes for a character who comes in, the slam strikes two characters once each, a bolt hits a character who stays and is dodged by one who steps aside, the boss ward share and re-forming, rare drops with magic).

## v0.174 — Online: doors open and close for everyone

## v0.174 — Online: phones and bad networks (MP-03-04)

A phone that changes network (Wi-Fi to mobile data) or comes back from the background could keep a connection the browser still called open while nothing reached either end: the online bar said **Connected**, the server had already let the character go, and the page never tried again. The page now pings every 5 seconds and treats 6 seconds without any answer as a dead connection: it drops it and reconnects, and the server resumes the character (or takes over its old socket). Coming back online or to the front skips the reconnect back-off and checks the connection at once. Paused timers (a frozen or background page) are not read as a dead line; the page asks again instead. Nothing is ever sent twice: a command that went into a dead connection is simply not applied.

New browser suite `tests/e2e/network_flow.py` (CI's Server job, WebKit with the iPhone 13 profile for the phone): a TCP proxy puts only the phone behind 100, 200 and 400 ms round trips, a silent network switch, offline then online, and a short and a long background (scripts paused past the server's heartbeat and grace). Each case checks the server's position, walking acknowledged with no corrections, each player seen exactly once by the other, and gold: a drop in flight during the switch is applied once, one sent into the dead socket not at all. Before the fix the switch left the phone stuck for good. `tests/e2e/online_flow.py` can now be imported for its helpers. Offline play is unchanged.

## v0.173 — Online: doors open and close for everyone

Online, doors work again (MP-05-01b). Before, every door stood open on the server and on every page. Now a character beside a door opens or closes it (the interact key, E by default, or a tap on the door, as offline), and everyone in the realm sees it at once: a closed door blocks walking for every character and creature, on the server and in each page's prediction.

- Every kit doorway of the game (156) is in the exported world in the game's `DOORS` order (`[x, y, axis, closed-leaf collider]`, `src/online.js onWorldSource`) and in the world hash. Which doors are shut is live state per realm (`shared/collision.js` `view` / `setDoor`; the server keeps one view per realm), not part of the hash. `tools/export-world.py` now also checks, with every door shut, that a closed leaf blocks exactly as the game's `colBlocked` does.
- The page asks `door { i, open }` (the state it wants, so two players pressing at once settle on one result) and changes nothing itself; the server checks reach (2.6 tiles from the doorway), the game's 0.45 s debounce, that the character is not a ghost, and never closes a door on anyone standing in it (a character, a ghost, a creature, a keeper). It tells everyone in the realm `door { i, open, by }`, near or far; `welcome` and a live resync carry the shut doors. Refusals come back as `combat { k: 'refused', what: 'door' }`. `/api/metrics` counts doors used and refused (`world.doors`, `world.doorsRefused`).
- Door state is not saved: after a server restart every door stands open, as the game starts.
- Tests: `tests/server/unit/doors.test.ts` (every door blocks when shut and lets you through when open, from both sides; realms apart; reach, ghosts, the debounce, nobody shut in a leaf; everyone hears it; creatures blocked too).

## v0.172 — Online: what lies in a body is seen only by whoever opens it

Online, the server used to send every item of every body, creature corpse and pile to everyone in sight, so a modified page could read what anyone was carrying when they died. Now remains are announced with only whether anything lies in them (the glint), and the contents go to a player who opens them from beside them, with the same right as taking (your own body, creature loot, piles), and keep updating while that player stays within reach. Everyone else hears only when remains become empty. Tapping remains asks the server to open them, and the loot window opens when the answer arrives. Nothing changes offline. Backlog MP-03-03, risk R-19; protocol notes in `shared/protocol.js`; tests in `tests/server/unit/items.test.ts` and `tests/server/items.test.ts`.

## v0.171 — Online: take the stairs into dungeons and upstairs

Online characters can now take every stair the offline game has (MP-05-01): the dungeon stairs down to the Sunken Bell, Hollowdeep, Liar's Keep, Gilt Maw, Sorrowstone and Wyrmhold levels (the sealed `LEVELS` pockets) and back up, and the house stairs to the upper floors of two-storey buildings (`src/storeys.js`). Before, the server had no stairs at all: walking onto one did nothing online.

- The stairs (60 links: 42 dungeon, 18 house) are part of the exported world (`tools/export-world.py` takes them from the game's `STAIRS` through `src/online.js onWorldSource`, the same rule as `game.js worldTick`: a dungeon stair on a stair tile, a house stair where `storeys.js` put it). `shared/collision.js` keeps them in the world file and in the world hash, so a page whose stairs differ from the server's is refused as before (world mismatch).
- The stair is taken inside `shared/movement.js step`, so the server, the page's prediction and its replay take it on the same step: no correction, no extra message. A stair rests for 1.5 s (dungeon) or 0.8 s (house) after use (`MV.STAIR_CD`, the game's `stairCd`), so nobody bounces back; the rest goes to the page in `state.you.sc`. Nothing a client sends can choose where a stair leads.
- A dungeon stair lowers your weapon and drops your target (server and page), fades in from black and names where you are, as offline. `/api/metrics` counts stairs taken (`world.stairs`).
- Not online yet: the creatures, bosses and ore of the dungeon levels (MP-05-09: the levels are empty online for now), and doors (still always open online, MP-05-01 follow-up).
- Tests: `tests/server/unit/travel.test.ts` (every stair walked onto and back, the rest, the world hash, two watchers above and below), and the browser flow (`tests/e2e/online_flow.py`) now walks a character down the Sunken Bell's stair with no correction.

## v0.170 — Online: dropped and taken items survive every crash; a database hiccup no longer stops the server

A new conservation harness (MP-02-06, `npm run test:conservation`) plays many bots buying, selling, dropping, picking up, depositing and withdrawing against the real server while it is killed with `kill -9`, cut off from the database and made to fail its writes, and after every crash checks that every item is in exactly one place, that the gold that exists equals the starting gold plus recorded sources minus recorded sinks, that every confirmed action was saved and none was applied twice. It found two faults, both fixed: an item picked up from the ground could vanish if the server crashed before the pick-up was saved while someone else's drop or a world save had already written the ground (now the ground keeps it until the pick-up is saved), and a dropped database connection in the middle of a save stopped the whole server (now that save fails and is retried). Server-only; docs `docs/server/CONSERVATION.md`; tests `tests/server/conservation.test.ts`.

## v0.168 — Online: damaged stored items are set aside, not played

Online, a stored item that no longer fit the rules (a stack of three daggers, a sword worn on the neck, an item id the game does not know) was loaded and saved again as if nothing were wrong, and an item id met twice was quietly reissued (MP-02-05, risk R-13). Now, when a character enters play, each such row is moved with its reason into `game.item_quarantine` (additive migration `20261204200000_item_quarantine.sql`) and is never sent, played or saved again; gold set aside is a `quarantine` sink in the economy journal. A reissued duplicate id is counted and logged. Counts are in `GET /api/metrics` (`integrity`); a GM lists the rows at `GET /api/gm/quarantine`. Details: `docs/server/ITEM_INTEGRITY.md`. Tests: `tests/server/integrity.test.ts`, unit `adapter.test.ts` and `items.test.ts`. No client or save change.

## v0.167 — Online: limits on game connections (MP-01-03)

The online server now caps game connections (risk R-09): at most 3 open at once for one account (a fourth window is told "This account is already connected in too many windows" and stops retrying), 30 from one network address (refused before the server even reads the session), and 2000 on the server (past that the page hears "The realm is full" and keeps retrying with its usual back-off). A connection that has not picked a character within 10 seconds is closed. All four are settings (`WS_MAX_PER_ACCOUNT`, `WS_MAX_PER_IP`, `WS_MAX_CONNECTIONS`, `WS_HELLO_SECONDS`); the address is the one Fastify reports, so behind a proxy `TRUST_PROXY` must be set (docs/server/DEPLOYMENT.md). New close code 4009 (`TOO_MANY`) in `shared/protocol.js`; refusals are counted in the gateway's counters. Tests: `tests/server/admission.test.ts`. Offline play is unchanged.

## v0.166 — Online: a page from another release is refused (MP-01-02)

One generated release manifest (`server/data/release.json`: build id, protocol version, a hash of the rules sources, world and content hashes, newest migration) now says what a build is. `build.sh` writes the page's `SF_RELEASE` (build, protocol, rules hash) into the build; the browser sends it in `hello`; the server compares it with the rules it runs and refuses a different or missing one (`release_mismatch`, close 4005) before the character joins, so an out-of-date page can send no gameplay command and is told to reload. The `welcome` carries the server's release for the page's own check. The build number is for people only: any build with the same protocol and rules hash may play. `node tools/release-manifest.js` writes the manifest, `--check` (run by `tests/check-build.py`) fails when it is stale, and the merge queue regenerates it at renumber time. A production server will not start if its manifest or database migration does not match.

## v0.165 — Online: a server error in the middle of an item or gold action changes nothing

Online, a bug that threw half-way through a buy, a sale, a drop, a pick-up or any other item or counter command could leave a stack half moved in the server's memory, and that state was then played and saved (MP-01-04, risk R-10). Now each such command runs on a copy of everything it can touch (the character's pack, bank, worn items and skills, the remains within a few metres, what is in transit, the drop record): if it throws, all of it is put back, the player is told "Something went wrong on the server. Nothing was changed.", a write it had already asked for writes the state from before, and no economy journal row is kept for it. If even the putting back fails, the process stops serving and saving at once (as when another process takes the realm) and exits, so the database keeps the state from before the command. Slot names such as `__proto__` are refused. Server-only; tests `tests/server/command-undo.test.ts` (over PostgreSQL) and `tests/server/unit/command-undo.test.ts`.

## v0.164 — Online: every gold and item transaction is journaled, and the money supply can be audited

Online, purchases, sales, lessons, bank moves, drops, pick-ups, deaths, creature loot and decay were logged to the console at most, so a duplicated or lost coin could not be traced and a retried command could be applied again after a restart (MP-02-04, risk R-06). Now each one is a row with its own transaction id in the append-only `game.econ_journal` (additive migration `20261204190000_econ_journal.sql`), written in the same database transaction as the change. Gold created and destroyed is recorded by source (starter purse, loot, shop sales — online shops still pay without limit, owner decision D-03 — and an opening row for the gold that existed before) and by sink (purchases, lessons, decay, purges), so `GET /api/gm/economy` can check that the supply the journal accounts for equals the gold that exists, per holder too. A command sent again with the same retry key after a server restart is answered from the journal, never applied twice. Server-only; docs `docs/server/ECONOMY_LEDGER.md`; tests `tests/server/ledger.test.ts`, `tests/server/unit/ledger.test.ts`, `tests/server/gm.test.ts`.

## v0.162 — Online: item and gold actions are confirmed only once they are saved

Online, a buy, a sale, a deposit, a drop or a pick-up used to be confirmed before the database had it, and a failed save followed by a crash could duplicate part of a split gold stack (MP-02-03, risks R-03 and R-04). Now each item or counter command is applied at once but confirmed (`combat { k: 'saved' }`) only after its transaction commits; a character's next such command waits for that commit. If the write fails the player is told at once, item and counter commands wait ("the server is still saving") while it is retried within seconds, `/api/ready` reports it under `saving`, and a late confirmation follows. What a character drops or leaves on its body stays theirs until their write commits: nobody else can take it and no other write puts it on the saved ground, so a crash rewinds the drop and never doubles it. A command sent again with the same retry key (a request id of 16+ characters) after a reconnect is answered and never applied twice. One character can no longer keep the realm's drop limit full by itself (400 drops per pile life). Tests `tests/server/ack-commit.test.ts` (fault injection with crash) and `tests/server/unit/ground.test.ts`.

## v0.161 — Dropped items and bodies survive a server restart

Online, the ground used to be lost at every restart: dropped piles, creature remains and a dead character's body (with all its gear) vanished. Now they are the world's own saved state (MP-02-02, `server/src/world/ground.ts`, one `game.world_state` row per realm, no migration): after a crash or a clean restart they are back under the same ids with the same items and quantities, decay timers resume where they stopped (a body gets at least 5 minutes), and only a body's owner can take from it. A drop, a take and a death write the ground together with the character's items in one transaction under the realm's epoch (MP-02-01), so an item is never both on the ground and with a character. Server-only; tests `tests/server/ground.test.ts` (drop 40 gold, crash, restart; death, crash, restart) and `tests/server/unit/ground.test.ts`.

## v0.159 — Crowds online: 200 players in one spot stay connected (SF-QA-021)

A crowd no longer disconnects everyone, and its world update fits the budget again (`docs/qa/EXTREME_BETA_REGISTER_2026-12-02.md` SF-QA-021, backlog MP-03-01). Server only: the game client is unchanged.

- **First view paced.** A character who arrives in a crowd is shown at most 40 bodies a tick, nearest first (`ENTER_PER_TICK`); 800 bodies arrive in under a second.
- **Send queue counted in bytes.** A client is closed as a slow consumer only when a tick's messages pass 1 MB or the socket's own buffer is full, no longer at 512 small messages.
- **Cheaper ticks.** Profiled first: the interest scan was two thirds of a crowd's tick, message text and socket writes most of the rest. Each viewer now checks "already shown?" with one array read (`Known`, indexed by the body's grid slot) and walks its known bodies only when someone may have left; a body's move row is made once a tick and written as text once for all viewers (`World.moveRow`, `encodeState`); a tick's messages to one client go out in one socket write.
- **Measured** (`BOTS=200 SCENARIO=crowd npm run test:load`, 200 bots and 600 piles at Saltmarsh Quay, bots in the same process): before, every bot was disconnected; the paced first view alone kept them connected at 29.7 ms a tick with 21 of 595 ticks over 50 ms; now 11.6 ms a tick, none over 50 ms, all 200 connected and seeing each other. The mixed 150-bot run: 4.2 ms.
- Tests: `tests/server/unit/crowd.test.ts` (state text identical to `P.encode`, shared rows, a reused grid slot never reads as known, a teleport leaves the view), the paced first view in `tests/server/unit/movement.test.ts`.

## v0.158 — Online characters can start in Abeerdoom

The database only allowed the five older towns as a starting town, so creating an online character in Abeerdoom (the capital and default start) failed with a server error. A new additive migration (`supabase/migrations/20261204160000_characters_abeerdoom_start.sql`) widens the check; no rows are touched. A server test creates an Abeerdoom character. The shared validation, spawns and protocol already listed Abeerdoom; no other town list was out of date.

## v0.157 — Inn chandeliers, and townsfolk upstairs

The inns are lit from above and the upper floors are lived in (owner's choice, 2026-12-04).

- **Hanging lights.** Every inn common room now has chandeliers over its tables (one style per inn: an oak cartwheel with eight candles, or a two-tier wrought-iron crown with ten) and a lantern over the bar; an inn's guest wing gets a lantern, and so does each guest room and each house's upper floor. Each one is a light at night and none is in anyone's way. The art is a new Blender kit, `inn-v1` (`tools/envkit/kit_blender.py`); it is rendered on the owner's PC in a follow-up PR, and until then the lights use the older painted chandelier. No Ludo credits. `docs/art/ENVKIT_INN_V1.md`.
- **Sleeping upstairs.** Abeerdoom's townsfolk sleep in a place called `bed`: whoever lives in one of the two-storey houses walks up the stairs to a bed on the upper floor at night and comes down in the morning; everyone else sleeps at home as before. A walk to or from an upper floor goes by the stair foot (`storeyVia`), so a long walk across town finds its way up.
- **The King's Rest's lodgers.** A pilgrim, a wool merchant and a minstrel (Rosamund, Gideon and Briony) lodge at the King's Rest, one in each guest room: breakfast in the common room, the day in the city, the evening back at the inn's tables, the night upstairs in their own room. They are made after every other actor, so no older actor moves; an old save simply has no record of them. Offline only, like the rest of Abeerdoom's townsfolk.
- **Cost.** Nothing new runs per tick: the walks are ordinary navigator trips through the stair link. An accelerated night (19:30 to 01:00, then 04:30 to 08:45) costs about 3.6 ms per world update.
- **Test.** `tests/storeys-smoke/upstairs_life.py` (run by `tests/storeys-smoke/run.py`): every common room has its lights, each lit and blocking nobody; a lodger in each guest room; by 01:00 everyone with a bed upstairs is beside it, nobody shares one; by 08:45 they have come down; the tick stays under 8 ms.

## v0.156 — Playtest fix: merchants pay for weapon quality

A coverage playtest of v0.154 (`docs/qa/playtest-2026-12-04.md`) found that merchant buy-back ignored material, quality and wear for weapons. Crafted weapons now follow the same modest rule as armour (owner, 2026-12-03): a premium for better material and quality, capped at x2, halved by wear. The item card shows what a merchant would pay for a weapon too. Tools and everything that is not gear are unchanged.

## v0.155 — Online reconnects that keep working (multiplayer beta, stage 1)

Three reconnect bugs from the extreme-beta register are fixed (`docs/qa/EXTREME_BETA_REGISTER_2026-12-02.md`). They hit a phone that drops its connection, a laptop that wakes from sleep, or a page reloaded mid-game.

- **Stuck after a reload (SF-QA-016).** Every connection now numbers its movement intents from 0. Before, a page reloaded inside the 10 s grace started again at 0 while the server still remembered the old numbers, so it ignored every step as "late" and the character stood still. `World.add` forgets the old numbering on a resume (`lastSeq`, `acked`, `credit`), and the client resets its counter on a reconnect.
- **Wrong body after the grace ran out (SF-QA-017).** A reconnect after the grace gets a new body with a new id. The client now takes that id from the welcome, so its own death, kills and target checks follow the right body. Open loot or counter panels and the old target are closed, and health and stance come from the server.
- **Old armour shown to others (SF-QA-019).** On a resume, the look others see now comes from the live character, not from the saved rows the hello read.
- Tests: `tests/server/unit/movement.test.ts` and `tests/server/unit/items.test.ts` (red before the fix, green after), plus a reload walk over the real gateway in `tests/server/movement.test.ts`.

## v0.154 — Abeerdoom masterplan: building shapes on purpose

The city masterplan now says how Abeerdoom (and every town after it) uses the new building shapes: both orientations, gable doors, doors on any wall and L shapes ("mix n match", owner 2026-12-03). The rules are in `docs/design/abeerdoom-urban-masterplan/MASTERPLAN.md` §10: a door faces the street that serves it, orientation follows the frontage, corners turn with an L or a gable door, the formal buildings (castle, banks, temple, Mint) keep their single axis door, and no more than three neighbours in a row look alike. Applied where the layout gains from it:

- **The Lute & Laurel** is now a whitewashed L on the corner of North Road and King's Way: the main block keeps its North Road door, a wing runs south along King's Way with its own door onto King's Way, and the beer garden sits in the angle (its benches, barrels and lantern moved two tiles east). The guest beds fit the wing and stay clear of its door, which also fixes a bed drawn in front of the King's Rest wing door.
- **The Crown Office** opens on its east gable onto King's Way (its old south door faced the back of Crown Green), with a lamp on each side.
- **Two houses** face their side streets: the corner house at Bell Street and Orchard Lane (east door) and the house on East Lane by Temple Street (west door).
- Every east or west door and every L wing door now gets a dirt path to its street, as south and north doors always did.

The building table in `docs/design/abeerdoom-plan.md` is regenerated from the built plan with each building's orientation, door side and wing. A new smoke check sends 32 walkers from the streets around the Lute & Laurel into its common room, garden side and wing; all get in. The "dead end near the Lute & Laurel door" from #251 was not a dead end: replaying that build's full game day, both flagged citizens had stood chatting at the inn's door front all evening (doing "social") and set off for home the moment the inn emptied; the day check counted that hour of chatting as an hour stuck because it only looked at what they were doing at the last sample. The check now counts only samples spent walking, and on #251's own build it then finds nobody stuck (with the old count it flagged the same two). Other towns are unchanged (their decoration fingerprints still match). Server world data re-exported (`tools/export-world.py`). No save change.

## v0.153 — Wyrmhold, the tier-6 dungeon

The last sealed frontier mouth opens: Wyrmhold, the Greyspine cave in the far east, where the Crimson Tithe pays a daemon in blood (`src/wyrmhold.js`, plan in `docs/design/DUNGEONS.md`). Four levels in new sealed pockets of the one map (x 2330–2515, y 1125–1310, the eastern sea north of Sorrowstone), generated after Sorrowstone from their own seeded stream, so nothing else in the world moves: the Tithe Gate, the Trophy Halls, the Slaughter Pits and the Red Altar. The Crimson Tithe are human NPCs dressed by the wardrobe (acolytes, flayers whose blows bleed, priests who call bound daemons, a high priest), with gargoyles, cyclops and ogre butchers, giant serpents and daemons; the daemon gets a Bestiary 2.0 stat line. The Archdaemon, a blood-red boss daemon (1600 hp, the strongest boss, above the Lich of Sorrowstone's 1150), floods its hall at two thirds of its life and calls two bound daemons at one third. Every chest is trapped; freeing a captive pays but raises the alarm; offering bowls pay and call a daemon; blood channels slow. New option: **Reduced gore** (Options), which swaps heads for effigies and blood for dark water; full gore is the default. Rock faces roll from `SF.DUNGEON_ORE` wh1–wh4 (the deepest level is the one place valorite is common, at 22%). Real art: the Blender Tithe kit `tithe-v1` (30 props, `docs/art/ENVKIT_TITHE_V1.md`), rendered on the owner's PC; 0 Ludo credits; no save format change. Test: `python3 tests/wyrmhold-smoke/run.py Shardfall_vX.html [chrome] [--shots DIR]`; ore tables in `tests/rules.test.js`; world data re-exported.

## v0.152 — Seated inn patrons

Townsfolk now use the inn chairs. Every chair `annInnFurnish` places is also a seat (`ANN.seatMap`: where he sits, the table he faces). A resident whose routine is a meal or an evening at the hall, once near an inn, takes a free chair about seven times in ten, walks there as a plain nav journey, sits facing the table for about an hour of game time and then gets up (`lifeSit` in `src/townlife.js`). A chair that cannot be reached is skipped by everyone for ten minutes and never stalls the routine; the rest stay empty. The sitting pose is drawn from the existing Idle frame (`N3_SIT` in `src/npc3d.js`: body dropped to the chair, legs folded, an occasional mug lift), so no new art. Seats are not saved. `tests/world-smoke/inn_seats.py` runs an accelerated evening (seats, no shared chairs, everyone stands up again, tick under 8 ms).

## v0.151 — two-storey buildings (Building shapes Stage 4, first slice)

Buildings can have an upper floor. The King's Rest has guest rooms upstairs (a passage behind the stair, four rooms with beds, chests and stools), and five Abeerdoom houses (`ab_home1`, `3`, `4`, `13`, `22`) have a bedroom over the ground floor. `src/storeys.js` (design in `docs/design/BUILDING_SHAPES.md`): an upper floor is a sealed pocket of the one map in the empty north-east sea (`STOREY_SEA`, x 2100–2600, y 12–120), like a dungeon level, so collision, line of sight, navigation, saves and the server export work on it unchanged; laid last in `genWorld` on fixed data, so nothing else moves. The building carries the look: its own wall pieces cloned a storey up (doorways become windows), the roof lifted a storey (L-shape valleys included), the floor, furniture and railing drawn a storey up. Outside you see both storeys; on the ground floor the floor above and the roof are hidden; upstairs the camera looks down from a storey up over the building and the town, with the ground floor's inside hidden under you. A wooden stair (drawn in code until a Blender piece exists) takes you up with no fade; the opening by the railing takes you down. Townsfolk can walk up and down with `navTo`. Server world data re-exported. Test: `python3 tests/storeys-smoke/run.py Shardfall_vX.html`.

## v0.150 — buildings that run the other way (Building shapes Stage 2c)

The turned buildings now really run along the other diagonal, SW to NE on screen ("/"). Before, `turn` only swapped the roof ridges: the footprints stayed wider than deep (8 × 6 homes, 10 × 8 shops), so a "turned" building was a row of short "/" ridges on a block whose long walls still ran NW to SE, and it read as the old angle. Every turned building is now deeper than wide, at least 1.6 : 1 (6 × 10 homes, 6 × 12 and 8 × 10 shops, 4 × 8 cottages), with its door on the same tile or the same lane wall, so paths, lanes and keepers stay where they were. Abeerdoom: 44 buildings reshaped (41 of 94 now run "/"), lane houses pair by overlapping rows, the Mortar & Moon still moves to the west side, and 84 authored decoration slots moved clear of the new walls. Mynoc: the cottages, the foreman's house, the Quiet Ward and Petition House reshaped (Sister Ewe stands inside the narrower ward), the butcher unturned (no room to deepen it) and Cog & Pin given a gable door on its east end. Vespar: four more houses turned, Moonglen: the college bank and the Magister's house, each beside an unturned neighbour so both diagonals stand side by side. Doors now sit on all four sides across both orientations. No new art. Town fingerprints re-pinned (Mynoc, Vespar, Moonglen tiles and decoration), server colliders re-exported. Plan: `docs/design/BUILDING_SHAPES.md` (Stage 2c).

## v0.149 — Sorrowstone, the tier-5 dungeon

The fourth sealed frontier mouth opens: Sorrowstone, the old crypt in Mirefen, a crypt city of shame and grief (`src/sorrowstone.js`, plan in `docs/design/DUNGEONS.md`). Four levels in new sealed pockets of the one map (x 2330–2610, y 1220–1405, the empty eastern sea north of Gilt Maw), generated after Gilt Maw from their own seeded stream, so nothing else in the world moves: the mourning court (mummies, ghouls, skeletal knights), the ossuary (pale wraiths), the bone cloisters (grave knights, liches) and the weeping throne (grave knights, elder liches). The Lich of Sorrowstone, a pale boss Lich Lord (1150 hp, above the Gilded Wyrm's 900) with circle 7 bolts and a cold wave, raises two grave knights from the sarcophagi at two thirds and again at one third of its life. Shame: every chest is trapped; tombs hold grave goods but may wake their dead, and the third tomb robbed on a level draws a mourning pale wraith. Grief: lighting a candle at a mourning shrine heals, cures and forgives the level's shame. New colour variants of existing sheets only (pale wraith, grave knight, elder lich). Rock faces roll from `SF.DUNGEON_ORE` sr1–sr4 (above Gilt Maw, under Hollowdeep's deepest, valorite at most 6%). Real art: the Blender crypt kit `crypt-v1` (18 props, `docs/art/ENVKIT_CRYPT_V1.md`), rendered on the owner's PC; 0 Ludo credits; no save format change. Test: `python3 tests/sorrowstone-smoke/run.py Shardfall_vX.html [chrome] [--shots DIR]`; ore tables in `tests/rules.test.js`; world data re-exported.

## v0.149 — Real art for the dungeons

The code-drawn props in Liar's Keep and Gilt Maw are replaced by Blender-made ones (kit `keep-v1`, 29 pieces: cracked gilt mirrors, masks, drapes, banners, candelabra, the throne, levers that flip when the wall opens, statues, armour stands, banquet tables, bookcases, columns, hoard heaps that shrink once taken, coin spills and stacks, counting tables, cracked vault doors, serpent bones, gilded urns, braziers, the golden idol, broken chests and shed skins; `docs/art/ENVKIT_KEEP_V1.md`). Every hall of the Sunken Bell, Hollowdeep, Liar's Keep and Gilt Maw gets more dressing from `dunDress`, run after creatures and chests on its own seeded stream, so no layout, spawner or chest moves. 0 Ludo credits. Rendered on the owner's PC.

## v0.149 — Gilt Maw, the tier-4 dungeon

The third sealed frontier mouth opens: Gilt Maw, the old cave in the north-east cliffs above Vespar, a treasury swallowed by a serpent nest (`src/giltmaw.js`, plan in `docs/design/DUNGEONS.md`). Three levels in new sealed pockets of the one map (x 2330–2610, y 1420–1510, empty south-east sea), generated after Liar's Keep from their own seeded stream, so nothing else in the world moves: the counting rooms (alligators, lizardmen), the vault coils (giant serpents, ogres) and the hoard (serpent pairs, ogres). The Gilded Wyrm, a gold-painted boss giant serpent (900 hp, above the Hollow Mother's 700) with a poison bite, a tail sweep and spat venom, calls three brood out of the hoard at half its life. Greed: every chest is trapped; hoard piles pay gold but can wake a serpent, and the fourth pile taken on a level brings the Maw's curse (poison). Rock faces roll from `SF.DUNGEON_ORE` gm1–gm3 (golden and agapite, better deeper, valorite at most 4%). The alligator and giant serpent, which had pack v1.3.0 sheets but no stats, are now Bestiary 2.0 own-art creatures (catalogue regenerated); the wilds already listed them, so four swamp spawners join (no older spawner moved). Only existing creatures; props are procedural placeholders; no Ludo, no save format change. Test: `python3 tests/giltmaw-smoke/run.py Shardfall_vX.html [chrome] [--shots DIR]`; ore tables in `tests/rules.test.js`; world data re-exported; world step 6.8 ms locally (limit 8).

## v0.148 — playtest fixes: shrine crowd, citizen looks, phone bag

- Abeerdoom's morning stroll (07:30–10:00) is now spread by person (`L.var.p0`: Exchange Square, East market, Lyre Garden or Gazebo Garden, nearest to home) instead of all fourteen citizens standing on the square where a new character starts at 09:00 (QA-0312-01).
- Citizens, porters, dockers, gardeners and the rest of the Abeerdoom crews now have wardrobe roles (`W.PROF_ALIAS`, `W.ACTOR_ROLE`); before, every one hit the "unknown role / prof citizen → villager fallback" and looked alike (QA-0312-02). The watchman was fine in a GPU-less test render; the crowd was the real bug.
- On a phone in landscape the Backpack opens clear of the action buttons as well as the minimap (QA-0312-03).

## v0.147 — three QA regressions fixed (items, counter orders, server data version)

- A non-stacking item (a dagger, a sword) with more than one unit is now an invalid item shape: `SF.itemShapeOk`, `EQ.audit` and `EQ.canEquip` refuse it, and `EQ.normalize` repairs a loaded save by splitting it into that many single items (no unit is lost).
- The counter refuses a purchase of more than one non-stacking item before it reaches `ACT.buy` (the normal UI only offers one; a console or scripted order took the gold and stock for several and delivered one).
- `server/data/*.json` build numbers match the client again. `tools/export-world.py --check` now also compares the build number when `EXPORT_CHECK_BUILD=1`, which the merge queue sets, so a renumbering at merge time re-exports.
- Counters only: `MKT.stats.extGold` totals gold the open-market fallback pays adventurers from outside the town (the fallback itself is unchanged), and `tests/qa/economy-soak.py` runs a seeded multi-day economy soak. Regression tests: `node --test tests/qa/adversarial-v0144.test.cjs`.

## v0.148 — playtest fixes: shrine crowd, citizen looks, phone bag

- Abeerdoom's morning stroll (07:30–10:00) is now spread by person (`L.var.p0`: Exchange Square, East market, Lyre Garden or Gazebo Garden, nearest to home) instead of all fourteen citizens standing on the square where a new character starts at 09:00 (QA-0312-01).
- Citizens, porters, dockers, gardeners and the rest of the Abeerdoom crews now have wardrobe roles (`W.PROF_ALIAS`, `W.ACTOR_ROLE`); before, every one hit the "unknown role / prof citizen → villager fallback" and looked alike (QA-0312-02). The watchman was fine in a GPU-less test render; the crowd was the real bug.
- On a phone in landscape the Backpack opens clear of the action buttons as well as the minimap (QA-0312-03).

## v0.148 — Lived-in inns

Inn common rooms (the King's Rest, Lute & Laurel, Drawbridge, Gull & Anchor, Lantern Gate, the Copper Kettle) are furnished by `annInnFurnish` in `src/mynoc.js`: a bar with bottle shelves, a keg and stools along the north wall, a stone hearth with candelabra, rows of round tables with a proper chair on every side facing the table (four facings from two Ludo paintings, the second pair mirrored), long laden tables, settles, rugs, barrels, and guest beds in the King's Rest wing. New town-v1 kit sprites `td_chair_*`, `td_inn_*` (6 Ludo credits, ledger in `assets/art/envkit/town-v1/ludo/LEDGER.tsv`). Furniture has no colliders, so patrons walk through. Screenshots: project files `inns/`.

## v0.146 — Liar's Keep, the tier-2 dungeon

The second sealed frontier mouth opens: Liar's Keep on Moonglen, a ruined tower of illusions between the Sunken Bell and Hollowdeep in difficulty (`src/liarskeep.js`, plan in `docs/design/DUNGEONS.md`). Three levels in new sealed pockets of the one map (x 310–600, y 1420–1510, beside Hollowdeep's), generated after Hollowdeep from their own seeded stream, so nothing else in the world moves: the gatehall (skeletons, zombies, ratmen), the mirror stair (mummies, ghouls, skeletal mages) and the throne of lies (wraiths, skeletal knights). The False King, a gold-wrapped, crowned boss mummy (560 hp), splits into two fading reflections at half his life. Some chests on the lower levels are mimics (Detecting Hidden warns), and a lever on levels 2 and 3 opens a false wall to a hidden vault. Rock faces roll from `SF.DUNGEON_ORE` lk1–lk3 (better deeper, under Hollowdeep, no valorite). Only existing creatures; props are procedural placeholders; no Ludo, no save format change. Test: `python3 tests/liarskeep-smoke/run.py Shardfall_vX.html [chrome] [--shots DIR]`; the ore tables are in `tests/rules.test.js`; world data re-exported.

## v0.145 — L-shaped buildings (Building shapes Stage 3)

Buildings are no longer all plain boxes: nine slate-roofed buildings are now L-shaped, a main block with one wing at right angles. In Abeerdoom, The King's Rest inn (now dark timber) and Hammer & Mail; four homes. In Mynoc, The Iron Oath, Wick & Wedge and a cottage. `kitBuildingL` in `src/game.js` builds the main block and the wing as two kit buildings sharing floor and walls (the main wall stays open where the wing joins; no wall, corner or collider inside). The roofs meet in valleys: the wing's 2-tile ridges run into the main block's last ridge, and on that row the tiles are new valley pieces (`roof_slate_valley_{a,b,c,d}_x`, the plain roof tile bisected along the valley, with a lead line), rendered in Blender on the owner's PC (`roof_cut` in `tools/envkit/kit_blender.py`, packed with the new `kit_pack.py --merge`, which keeps every shipped sprite byte for byte, and `--calibrate`, which checks another machine's renders against the shipped kit). Both layouts work: an unturned main block with a wing hanging south from its west or east end, and a turned main block with a wing running east from its north or south end (the wing's half of each valley is drawn mirrored with the wing's roof). The wing is its own `KBUILD` record (`role: 'wing'`, `.main`), so floors, decor and rectangle tests see both parts, while `insideBuild` answers with the main block and the whole roof fades together. Town data: `wing: { at, w, d, door }` on a building in `AB_PLAN` / `MYNOC_PLAN`, or a 7th entry on an Abeerdoom home. Only slate roofs get valleys; other roofs would butt the wing's gable against the main eave. Server colliders re-exported.

## v0.144 — the Sunken Bell moves next to Abeerdoom

- The beginner dungeon is now a short walk from the capital: a ruin on the harbour shore about 80 m south-west of the West Gate (`ZONES.bellsite`, `genBellSite` in `src/game.js`), with a dirt path from the West Road, a lamp, the fallen bell and a signpost. The West Gate sign and the city guards point the way. Its three levels and the Bellkeeper are unchanged.
- The old ruin in Ashfen keeps its stones (same draws, so nothing else in the world moves) but its stair is rubble now (zone "Old bell ruin"). The north Ashfen hatch still leads to the upper vault.
- The new ruin is laid after every population on its own stream: no spawner moved (`server/data/population.json` spawners identical), and `tools/export-world.py` was re-run.
- Old saves load as before: characters inside the Bell, at the old ruin or anywhere else stay where they were.
- The old starter island is reserved for a future murderers' pirate haven (owner, not now; `docs/STANDING_DECISIONS.md`).

## v0.143 — buildings front onto both road axes (Building shapes Stage 2 rework)

Doors no longer all face one way. In Abeerdoom 28 of the 45 homes are paired across new 4-tile north-south lanes (an east-door house and a west-door house facing each other), with varied footprints (6 or 8 wide, 6 to 10 deep) and varied walls and roofs (timber, whitewash, dark timber); the rest keep their street doors. In Mynoc the cottages front onto two alleys and Cog & Pin and the Quiet Ward face each other across the Cut. `MYNOC_PLAN.lanes` and `AB_PLAN.homes` (`[x, y, w, d, door, mat]`) carry the layout; `tdDoorNear` knows east and west doors. Authored decor slots of 17 moved-home props removed, town decor and Mynoc tile pins re-pinned, world re-exported. Tests: abeerdoom, mynoc, anniabreen, los, expansion (tile pin), wilds.

## v0.142 — turned buildings in Mynoc and Abeerdoom (Building shapes Stage 2)

Buildings in both orientations in the two big towns. `kitBuilding` gains `o.turn` (a ridge-along-Y "/" building whose door stays on the short north or south gable wall, so every street, door path, sign and NPC route is unchanged) and `o.gable` (an east or west door on the short wall of the "\\" building). Ten Mynoc buildings (`turn: 1` in `MYNOC_PLAN`: butcher, supply, ward, petition, tinker, foreman, four cottages) and about half of Abeerdoom's homes plus eight shops (`turn` in `AB_PLAN`, homes alternate) are turned. World export re-run; no save change. Tests: mynoc, abeerdoom, anniabreen smoke.

## v0.144 — Abeerdoom: acceptance pass and the walk between the gardens

The navigator could not find the way from the Lyre Garden to the Gazebo Garden: the route goes south round the river by the Exchange Bridge, outside the 40-tile search box a walk normally gets. Town life now gives Abeerdoom walkers a wider box (`pad` 130 in `lifeGo`, read by `navRequest`); other towns and creatures keep 40. Citizens may pick any two gardens for their afternoon walks again (Stage 5 kept them off that pair). Ten more citizens (the `local` routine in `src/abeerdoom-life.js`) keep to one quarter all day: the East Market (2), the castle court (3), Crown Road (3) and the east streets (2); Abeerdoom now has 44 citizens. Measured at 12:00 within 14 tiles: East Market 9 (was 0 to 2), castle court 3, Crown Road 2. The final scored city acceptance pass is written up at the end of `docs/design/abeerdoom-urban-masterplan/STAGE6_REPORT.md`, with 96 desktop and phone screenshots by day and night in the project files. No save change, no art.

## v0.140 — worn shoes and boots walk with the legs

The shoe, boot and cloth-glove sheets for the looping clips (Idle, Walk, Run, WarIdle, WarWalk, WarRun) had been rendered from a master made before the v1.2.0 animation clips, so the feet swung about seven frames out of step with the legs. They are re-rendered from the current clips (both bodies, 8 directions). `tools/art-pipeline/check_gear_phase.py` fails when a gear sheet drifts out of phase with the body again. Art only, no code change.

## v0.142 — held weapons stay in hand while casting, hit and dying (GM equipment Stage 6b, S6B-1)

## v0.141 — held weapons stay in hand while casting, hit and dying (GM equipment Stage 6b, S6B-1)

- All 49 weapon sheets (both bodies, 8 directions) now carry Cast1h, Hit and Death: 294 new sheets, 15,680 frames, rendered by `tools/art-pipeline/build_hero3d.py` (weapon jobs now include those three clips; use `--clips Cast1h,Hit,Death` to render only them). The game picks them up from `HERO3D.have` with no code change. Cells stay 128 px, so Death and Hit keep the known edge clipping (S6B-2). The `tests/gm-smoke/clips.py` sweep from the Stage 6b PR should be re-run against this build.

## v0.139 — gear graphics beyond idle: attack, cast, hit and death sweep (Batch 03 Stage 6)
- **Test only, no gameplay change.** `tests/gm-smoke/clips.py` draws the real player renderer frame by frame in every clip (all 49 weapons in their attack families, locomotion, cast, hit and death; every armour set; male and female; 8 directions) and checks the sheets, weapon attachment, cell clipping and feet anchor. `drawPlayer3D` takes an optional `e.clipAt = [clip, frame]` for it.
- Findings in `docs/qa/GM_EQUIPMENT_STAGE6B_2026-12-03.md`: weapons vanish in cast, hit and death (weapon sheets lack those clips, needs a render), death and hit frames are cut by the 128 px cell; no code-side defect.

## v0.142 — tutorial integrity: practice-only credit, own dagger, exact rollback, no practice loot (QA Batch 03 Stage 1)

## v0.141 — tutorial integrity: practice-only credit, own dagger, exact rollback, no practice loot (QA Batch 03 Stage 1)
- **B03-001/002 (confirmed).** A Blade for the Watch and The Cemetery Gate counted any rat or skeleton killed with your own blade, not only the practice creatures Hale's drill raises. Only `practice === 'yard'` / `'grave'` kills count now, matching the quest text (go to the yard, go to the cemetery gate).
- **B03-003/004 (confirmed).** An Edge for Hammer & Mail ignored where the dagger was forged and took any non-starter iron dagger. The committed craft event now carries the station and its town (`stn`, `town`) and the item uid. ED1 only counts an anvil in Abeerdoom and records the uid it saw you forge (`quest.own`); Tobias takes only that dagger, so selling it and buying a replacement does not work. A save made before this fix has no recorded uid and keeps the old rule. FI1/M1 smelting still accepts any forge: their text says "the forge" and they have no station rule to enforce (left as intended).
- **B03-005 (confirmed).** A refused quest grant (full pack) used to undo itself by item type from the end of the pack, which could take stacks with other metadata. `gqGrant` now restores the pack from a snapshot, exactly.
- **B03-006 (confirmed, narrowed).** Nothing in the game stops actors overlapping, so overlap in general is intended; but a practice creature could rise on top of you. It now rises at least 1.2 tiles from you and 0.8 from any creature or NPC.
- **B03-008 (confirmed).** Practice creatures respawn until a qualifying kill and gave full loot (gold, rare drops, maps) for kills that give no credit (ranged, spell). They now leave an empty body. A kill that does not count still does not progress the quest; practice stays repeatable but not profitable.
- B03-007 (arrow credit with a swapped weapon) is Stage 2 (combat attribution), not changed here.
- Tests: `tests/abeerdoom-smoke/run.py` gains six checks; all six fail against the v0.131 build and pass on this one. No save-format change (one additive `own` list on the ED1 quest record).

## v0.142 — buildings fade when you are hidden behind them

A building's roof and far walls now turn see-through, only around the player, when the player stands behind it (not only inside it), so a door on the north (back) side and the walk up to it stay visible; the rest of the building and other buildings stay solid (`roofTileHides` / `wallHides` in `src/game.js`).

## v0.142 — buildings in both orientations: turned houses with east and west doors

## v0.141 — buildings fade when you are hidden behind them

A building's roof and far walls now turn see-through, only around the player, when the player stands behind it (not only inside it), so a door on the north (back) side and the walk up to it stay visible; the rest of the building and other buildings stay solid (`roofTileHides` / `wallHides` in `src/game.js`).

## v0.141 — buildings in both orientations: turned houses with east and west doors

- Buildings no longer all face one way. Besides the classic building (ridge along "\\" on screen, door on the north or south wall), the kit now builds the same building turned a quarter: ridge along "/", door on the east or west wall (`kitBuilding(x, y, w, d, 'E' | 'W', …)` → `kitBuildingZ`, `src/game.js`). Walls and doors use the kit's own Z-wall art; the roof and gables are the X pieces mirrored (`kitMirror`, drawn from a mirrored atlas copy), which is exactly the X building with the world axes swapped. Doors on east and west walls open, close, collide, light up and let NPCs through like the others (`doorMid`, door `axis`).
- Five buildings in the world are turned: both west-bank homes and one home each on Workshop Island and the east bank in Vespar, and Nettle's reagent shop in Moonglen (its door now opens onto the college lane). Server world data re-exported (`tools/export-world.py`); the Vespar and Moonglen decoration fingerprints in the Abeerdoom smoke test are re-pinned.
- Plan for the next stages (doors on gable ends, L shapes, two storeys): `docs/design/BUILDING_SHAPES.md`.

## v0.138 — Tab (war/peace), Space and 1-3 work with the backpack open

- With the backpack open, Tab still toggles war and peace, Space and the 1-3 keys still act on the hotbar and the spellbook, and the menu no longer swallows them. Checked by `tests/controls-smoke/run.py`.

## v0.142 — Abeerdoom: West Gate, King's Mine and a watch that covers the city (masterplan Stage 6)

## v0.141 — Abeerdoom: West Gate, King's Mine and a watch that covers the city (masterplan Stage 6)

This section also carries Stage 5 (urban life, below), because it builds on that branch.
- **Guards for the whole city.** Abeerdoom's law was a 60 m circle round Exchange Square, so the West Gate, the King's Mine and the East Gate were outside it (a player killer there was in the wilds and no guard moved). The jurisdiction is now the walled city (the plan's box, a little past its gates); the cemetery stays the unguarded zone, the Crownlands stay wild. `ablJur` in `src/abeerdoom-life.js`, used by `npcInJurisdiction` and `lawRegion`.
- **More guards that fight.** The 17 named posts used to stand and talk but never fight (no life). They now hold their posts, fight and go back to them; four wardens are new: two at the West Gate, two on Mine Road. The shift guards of Stage 5 are unchanged.
- **UO-style "Guards!".** Say it overhead (Enter) and the watch comes for the criminal or murderer you can see (grey or red adventurers and outlaws, within 18 m, in sight). In Abeerdoom the cry carries the whole city: up to three guards answer, if they have a clear walk to you; elsewhere the old 30 m rule holds. One cry per 6 s, nothing happens with nobody in sight. A cry is also made by victims and witnesses as before.
- **West Gate yard** and **King's Mine forge yard** are authored zones (`TD_AUTHORED`, 27 and 22 slots, all placed; the mews props moved in from `TD_SETS`). Grooms (1), travellers (2) and mine haulers (3) join the citizens (`ABL_ROSTER` rows; places `wg` and `mineyard`): 34 citizens in all.
- Client-side offline only; the server does not simulate Abeerdoom's guards or law yet, so online none of this exists (no fake actors). No save-format change.
- Report: `docs/design/abeerdoom-urban-masterplan/STAGE6_REPORT.md`. Checks: `tests/abeerdoom-smoke/run.py` (sections 5b2 and 5e).

## Stage 5 — Abeerdoom: urban life (masterplan Stage 5)

Abeerdoom had 62 named service NPCs standing at fixed posts and nobody else. It now has people: **28 citizens** (4 porters, 6 dockers and a netmender on the two quays, a gardener on Crown Green, a scullion in the castle kitchens, a groom at the mews, and 14 market-day citizens) with a home each, and **8 patrol guards** in day/night pairs. Nothing is scripted to a bell: every citizen's day is shifted by a seeded offset of up to about half an hour, and the afternoon stops (Gazebo Garden, Lyre Garden, Exchange Square, East market) are chosen per person.

- **Citizens**: home, Exchange Square, East market, a garden, then one of the five inns for supper (indoors after nine), home. Busy at noon, indoors at night.
- **Porters** run the cargo walk: Royal Docks → Customs House → King's Warehouse → Exchange Square market drop, and back; a ledger moves (`ABL.stock`), nothing is duplicated.
- **Guards** hold shift change at the castle gate, Crown Bridge, the East Gate and Exchange Square: the relief leaves the barracks (the Watch House for the East Gate) a little early, the old watch waits at the post, hands over ("All quiet at the East Gate.") and walks back. The existing 17 named guards keep their posts.
- Client-side offline town life only; the server does not simulate these people yet, so online they are absent (no fake actors). `?ablife=off` leaves them out. No save-format change.
- Code: `src/abeerdoom-life.js` (new), small hooks in `src/townlife.js`. Report: `docs/design/abeerdoom-urban-masterplan/STAGE5_REPORT.md`. Checks: `tests/abeerdoom-smoke/run.py` (section 5d).

## v0.136 — tamers, bards and rogues start with a weapon

The three templates with no fighting skill started unarmed (a tamer died to a hound in under 30 s). Character creation now gives a tamer a shepherd's crook and a bard or rogue a dagger, when Strength allows. Existing items only; no change to saves.

## v0.134 — Continue greets the hero back (SF-QA-035)
- **Welcome line on Continue (SF-QA-035).** Loading a saved game always logged "Welcome to Saltmarsh Quay, <name>. Bank what you cannot afford to lose." even for an Abeerdoom or Mynoc character. A loaded game now says "Welcome back, <name>."; a new character still gets the town welcome. `tests/creation-smoke/run.py` checks it after Continue.
- Stage 6 browser campaign, second pass (archer, bard, tamer, thief, all 206 recipes, skill progression, saves from v0.93 to v0.110, the Quay start): `docs/qa/SINGLEPLAYER_CAMPAIGN_STAGE6_PASS2_2026-12-03.md`.

## v0.133 — item and loot integrity (QA Batch 02 Stage 1: B02-001, B02-006, B02-011)
- **Dropped items keep a full lifetime (B02-001).** An item dropped beside an older pile used to inherit that pile's remaining time and could vanish within seconds. Joining a heap now renews it to a full 600 s, and an already-expired heap is never joined.
- **Merchant cargo stays separate (B02-011).** Your drops only join heaps of your own dropped items, never Tobin's abandoned cargo or raiders' stolen goods, so cargo recovery and expiry are not affected by what you drop.
- **Chest windows die with the lid (B02-006).** The loot window checks the live chest (still open, same container, before its refill time) on every Take, so loot cannot be taken from a stale window after the chest relocks.
- Rejected: B02-003 (repair already revalidates the item, station and kit before using the kit, SF-QA-029). Test: `tests/loot-smoke/item_integrity.py`.

## v0.133 — magery smoke no longer flakes (test only, no version bump)

The phone held-spell check in `tests/magery-smoke/run.py` pins the prepare roll, so a fizzle can't hide the held-spell button, and it taps only a shown button. No game code changed.

## v0.137 — bard range and veterinary patients are re-checked (QA Batch 02 stage 2: B02-007, B02-012)

- **Provocation:** the second tap is the final selection, so the bard must still reach and see both creatures then (range from the player and line of sight, not only the distance between the two). Walking away between the two taps starts no fight and spends no cooldown.
- **Veterinary:** a treatment that lands on a pet that was released, died or left the world rolls no skill, heals nothing and gives the bandage back.
- **Remove Trap (B02-005, B02-008): already fixed in v0.122 (SF-QA-027)**; the new delayed-action checks still pass for them on the current build, so no change was needed.
- Test: `python3 tests/delayed-smoke/run.py Shardfall_v0.132.html` (new Provocation and Veterinary cases).

## v0.132 — worn boots, shoes and cloth gloves draw on the character (GM equipment Stage 6, S6-1)

Stage 6 found that cloth gloves, boots and shoes changed nothing on the figure: the stacked pieces always showed the default shoes and bare hands.
- **Three new single-slot piece sets**, rendered on the owner's PC with Blender, no Ludo credits, both bodies, 8 directions, every clip (`piece_shoes_feet`, `piece_boots_feet`, `piece_cloth_hands`). They are cut from the body like the other gear pieces (`make_armor_set.py` outfits `gear_*`, then `piece_core.py`), declared under `pieces.gear` in `tools/art-pipeline/configs/hero3d_v1.json` and built by `build_hero3d.py --pieces shoes,boots,cloth`.
- **`h3Pieces`** picks them from the worn item: boots and shoes draw over any leggings (they win over the leggings' own feet), cloth gloves draw on the hands unless an armoured glove is worn. Boots and shoes take their hide colour like the other pieces. The paper doll uses the same code.
- **Dragon armour already drew** (`piece_dragon_*`, red scale on the bone geometry); the GM inspector's list was stale and called it, bone and studded "missing" or "drawn as leather". `src/gm-inspect.js` now follows `h3Set`.
- Limits: a robe, tabard or cloak whole-outfit sheet still replaces the stacked pieces, so gloves and footwear do not show under those. Jewellery stays undrawn.
- Tests: `tests/hero3d-smoke/run.py` has four new piece cases.

## v0.141 — appraisal values gear by its real material and quality; poisoning food keeps the stack's fields (B03-009, B03-011)
- **Appraise (B03-011).** Item Identification used to price every piece of gear from its base id, so a valorite exceptional gorget read the same 14–42 gold as a plain iron one while the item panel's "Estimated value" said 236. Gear is now appraised from `SF.EQ.value` (material, quality, wear), and the line adds what a merchant would pay (`SF.sellPrice`, unchanged). Magic stays secret until identified.
- **Merchant buy-back (owner, 2026-12-03).** Gear now sells for the base price times a modest premium for its material and quality (+0.2 per step above plain, never above ×2), reduced by wear (down to half). Valorite exceptional gorget: 14 → 28 gold; non-gear unchanged. `SF.GEAR_SELL`, `SF.sellPrice` in `src/equipment.js`.
- **Poisoning food (B03-009).** The unit split off a stack now carries the stack's own fields (condition, material), and a food that disappears while the dose is being applied says so. Not reproduced as written: pack slots are unlimited (`EQ.capFor`) and the split adds no weight, so no item was ever lost.
- Tests: two new scenarios in `tests/skills-smoke/scenarios.js` (failing on v0.131, passing now).

## v0.141 — counters need an awake giver; pets spread on stairs (B03-012, stairs)

- **B03-012 confirmed and fixed.** A quest button (accept, claim, pay, more) and every shop, bank and trainer counter now check one rule, `npcAvail`: the person is still there, not asleep at home, not downed, not dead, and within 4 m. A panel left open when the giver falls asleep or is knocked down closes instead of staying live. Line of sight is deliberately not required: counters and desks sit behind walls and furniture.
- **Stair pet stacking fixed.** Pets that take stairs with you now land on separate legal spots (same placement as Recall and Gate) instead of all on one tile.
- New browser suite `tests/npc-avail-smoke/run.py` (red on v0.131: 4 failures; green now).

## v0.141 — kills are credited to the weapon that dealt them; the dead take no combat actions (QA Batch 03 Stage 2: B03-007, B03-010)
- **Kill credit follows the blow, not the hand (B03-007).** A kill counted for Hale's drills (A Blade for the Watch, The Cemetery Gate) by the weapon in your hand when the creature died, not the one that killed it. An arrow loosed from a bow that landed after you switched to a sword counted as a sword kill. Every physical blow now carries its weapon to the kill (`hx.w` from `applyBlow`, and from Cleave, Double Strike, the wide arc and Riposte through `secondaryBlow`), and `killMon` uses only that. A physical kill that is no weapon blow (a snare trap, Rebounding Armor's recoil, a cinder flask) no longer counts as a weapon kill either; a weapon proc's or wide arc's kill still counts for that weapon.
- **In-flight projectile contract (B03-010).** Decided, as the audit asked: an arrow or bolt the player, Wren or a townsperson looses needs a living archer when it lands, just as it already needs one who has not moved and still sees the target. An archer who dies while it is in the air loses it: no damage, no weapon wear, no skill gain, no kill credit to a ghost. A creature's bolt already in the air still lands where it was aimed (unchanged), but a blow resolved for any attacker that is already dead deals its damage and nothing else: no proc, no venom charge, no creature poison, no skill gain, no weapon wear, no wide arc. Target death before impact is unchanged ("Your target fell before the shot landed.").
- **Tests.** `tests/combat-smoke/attribution.js` (in the combat suite): a sword kill counts; a lethal arrow, then a swap to the sword before impact (bow wears, sword untouched, no drill credit); a sword kill straight after a bow swap counts; trap, recoil and flask kills do not count; a crescent blade's arc or Cleave kill counts; a blow from a dead attacker (damage only, no venom, wear or gain); an archer who dies with the arrow in the air. On v0.131 it failed 9 checks and passes with the fix. `tests/combat-smoke/attribution-play.py` plays the same three cases with real controls (mouse click on the rat, Space for Attack, the backpack to swap weapons mid-flight): on v0.131 a bow kill counted for the sword drill and a dead archer's arrow killed the rat, wore the bow and gave skill gains; with the fix all checks pass.
- `tests/combat-smoke/run.py` takes `COMBAT_ONLY=a.js,b.js` to run only those scenarios.

## v0.141 — an alchemy still in Abeerdoom; Inscription and Cartography panels have titles (Batch 03 Stage 5)
- **Alchemy works in the capital.** Abeerdoom had no alchemy still (only the Quay's apothecary did), so an Abeerdoom alchemist could not brew a single poison, antidote or draught. Mortar & Moon (Nim Halloway's reagent shop) now has one inside, east of the door. No other tile moves; the still is a station like the joinery bench (Interact opens it).
- **Crafting panel titles.** The Inscription and Cartography panels were titled "undefined" (no name for their station). Fixed.
- Stage 5 browser campaign (no GM, real Make button and real dice): `docs/qa/SINGLEPLAYER_CAMPAIGN_STAGE5_BATCH03_2026-12-03.md`.
- Tests: `tests/abeerdoom-smoke/run.py` (the still is in place and brews lesser poison; every crafting panel has a title).

## v0.135 — Abeerdoom teaches Carpentry, Lumberjacking, Hiding, Lockpicking and Stealing (SF-QA-034)
- **Joiner's Lessons tab.** Edwin Hartwood at Oakheart Joinery now teaches Carpentry and Lumberjacking from a Lessons tab beside Buy and Sell (`SK.TRAINERS.carpenter`), with the usual trainer rules: you choose how far the lesson goes, the price is shown first, the cap is 33.0.
- **Nell Cutter, dock fixer.** A shady but friendly teacher on the Royal Docks quay (new role `rogue`, a normal NPC, not a hostile outlaw) teaches Hiding, Lockpicking and Stealing. Stealth still needs Hiding 80 and the trainer cap still applies.
- The new-character "who teaches near here" line finds both (a carpenter is sent to the joiner, a thief to the dock fixer). `tests/abeerdoom-smoke/run.py` checks the teachers, their lessons and the hint.

## v0.137 — safe resurrection spots and honest wake-up messages (QA B02-004, B02-013)
- **Safe landing (B02-004).** Coming back at a shrine used to place the player a fixed 1.2 m south of the shrine stone, even with a creature, healer or guard standing there (confirmed at four of the eight shrines: Mynoc, Vespar, Brackenwold, Moonglen). `restSpot` in `src/game.js` now picks the nearest open spot a body can stand on (`canStand`), off the shrine stone, inside the 2.5 m shrine reach and free of creatures and townsfolk. A ghost restored beside a healer or guard who stands on it is nudged to free ground the same way.
- **Honest message (B02-013).** The wake-up line always said "Your body still holds your belongings", even after a protected-road death (no body), an emptied body, or a crumbled one. It now says which. A protected-road death sets the optional saved field `deathSafe` (no save version change; old saves without it fall back to the body checks).
- Test: `tests/death-smoke/run.py` (every shrine with the real Return to shrine button, a creature on the spot, interact beside a shrine, a healer, a guard, all four message cases, the saved flag); added to CI.

## v0.137 — item cards, the Character window and the swing agree (Batch 02 Stage 4, B02-009/010)
- **Confirmed by test, fixed.** Weapon cards and the Character window's damage ignored the identified magic damage level and the durability factor that `SF.rawDamage` applies on every swing, and armour totals leaked unidentified defence levels. `SF.itemDamage` now returns the magic bonus and wear (`worn` range, `avg`), cards and comparisons use it, a worn blade shows "blows land at N% of that", identified accuracy shows on the card, and the Character window's Damage is the worn weapon's real range times your skills.
- **Unidentified magic stays hidden** on cards, comparisons, the item popup and the Character window totals (`SF.itemDamage(it, {hideMagic})`, `EQ.regionAR(it, hide)`, `EQ.effective(ch, {hideUnid})`); combat still uses it, as before. Identified levels read "Damage +7", "Accuracy +15 skill", "Defense +2 armor" instead of raw keys.
- **Rejected / already fine:** the old `bagStats` in `src/game.js` is replaced at load by the richer `itemTip` (material, quality, durability and armour-by-material were already shown), so the audit's "base stats only" does not hold for v0.131. Tests: `tests/equipment.test.js`, `tests/equipment-smoke/stats.py`.

## v0.131 — new characters are told who teaches their own skills; stray conflict text removed from the page (SF-QA-032, SF-QA-033)
- **Trainer line fits the character (SF-QA-033).** The "who teaches near here" line on a new character's first screen (and in the help panel) used to name the arms trainer for everyone, so a new mage, healer, bard or tamer was sent to the barracks. It now names the nearest teacher of a skill the character already has and can still be taught (shopkeepers who teach from their Lessons tab count), listing that skill first; characters with nothing left to learn from a nearby teacher get the old arms-trainer line.
- **Page head cleaned (SF-QA-032).** `src/head.html` had leftover merge-conflict markers around the title since v0.127. Removed; `tests/check-build.py` now fails on conflict markers in the build or in `src/`, and the skills browser suite checks the title and page text.
- Stage 6 browser campaign (first pass, eleven templates, v0.130): `docs/qa/SINGLEPLAYER_CAMPAIGN_STAGE6_2026-12-03.md`; open design note SF-QA-034 (no capital teacher for Carpentry, Lumberjacking or the thief skills).

## v0.127 — saves land in order and progress is saved whole (SF-QA-018, SF-QA-023)
- **No rollback after leaving and coming back (SF-QA-018).** Every write of a character's state, items and positions alike, is captured from the live actor and runs in the one save queue, in order. When a character leaves the world (another character of the account, grace over, a kick), its next `hello` waits for that character's own queued writes before reading the database, and only when it has some: other players and other characters never wait. If the character leaves the world while it is being read, the read is repeated.
- **Failed saves are retried after the character has left.** A write that fails for a character no longer in the world is kept and retried by the 30 s save, by the next `hello` and at shutdown. While it still fails, the `hello` is refused with `try_later` instead of starting the character from older rows.
- **A paid lesson is saved whole (SF-QA-023).** The items write now carries the character's skills, stats, health, mana and ghost flag in the same transaction, so a lesson's gold and skill (or a death's pack and ghost) are both saved or neither. A position save never writes the skill of a character whose items write failed. No save-format change: old saves load as before.
- Tests: `tests/server/save-order.test.ts` (real gateway and PostgreSQL; a table lock delays writes, a trigger fails them): A to B to A during a slow save, grace running out during a slow save, a failed save retried after leaving with a refused `hello` in between, a failed save written at shutdown and kept after a restart, and a lesson's gold and skill at each write boundary, retried once.

## v0.126 — every backpack item has a real picture (GM equipment Stage 4b)

Asmax saw plate arms and plate legs in the backpack as plain generated squares. The cause: those pictures belong to the equipment-art atlas and were drawn only with the "new equipment art" setting on. Now every one is a real 64 px tile in the backpack icon pack, with the setting on or off, and `src/mattint.js` (when it lands) tints them like the other tiles.

- **v1.0.4**: 32 roster weapons (axe, bardiche, blackstaff, boneharvester, broadsword, butcherknife, cleaver, club, compositebow, crescentblade, cutlass, doubleaxe, doublestaff, executionersaxe, gnarledstaff, hammerpick, katana, lance, largebattleaxe, maul, pike, quarterstaff, repeatingcrossbow, sai, scepter, scimitar, scythe, shortspear, tetsubo, twohandedaxe, vikingsword, warfork), each rendered from the model its world sprite uses. `tools/art-pipeline/icons/make_weapon_icons.py` (needs the Stage 3b models, #181).
- **v1.0.5**: 44 armour, helmet, shield, cloak and robe tiles baked from the equipment-art atlas (`bake_gear_art_icons.py`): plate, chain, ringmail, leather, studded, bone and dragon arms, legs, gloves, chests, every helmet, the four shields, belt, boots.
- **v1.0.6**: shirt and tabard (garment cut from the Ludo outfit model), cloth gloves (leather gloves moved to linen).
- **v1.0.3**: the six piece tiles (cloth cap, three gorgets, trousers, shoes) are committed now; their PNGs were ignored by `.gitignore` in the earlier PR.
- Jewellery stays undrawn (accepted). 0 Ludo credits, no Blender. The embed list in `tools/embed_backpack_icons.py` now includes v1.0.3 to v1.0.6; the atlas grows to 1024 x 1024.

## v0.126 — no hair under NPC helmets

- **NPCs and adventurers in a helmet show no hair round it** (side and back views most of all): every outfit set (common, work, leather, chain, plate, tabard, cloak) has a helmed variant on both bodies, `outfit_<set>_helmed`, rendered with the hair taken off and the face kept (`tools/art-pipeline/blender/strip_hair.py`, a new step in `build_hero3d.py`, `helmed` in `configs/hero3d_v1.json`). `src/npc3d.js` uses it whenever the helmet has a model; the plain outfit draws while it loads. Players and the paper doll are unchanged. Before/after: `docs/art/npc_hair_under_helmets_before_after.png`. 0 Ludo credits. Saves: no change.
- Tests: `tests/npc3d-smoke/run.py` checks that every helmeted NPC wears the helmed outfit and that bare-headed NPCs keep their hair.

## v0.126 — paper doll polish: bigger figure, softer metal, no hair through helmets

- **The paper-doll figure fills its frame** (the canvas is cropped to the figure and drawn about 1.5x larger, same pixel art, same code as the world sprite).
- **Tinted metal keeps its form**: `matTintPixels` stretches the painted shading 1.45x, desaturates the material colour a little and lets 12% of the original steel through, so valorite and the other metals no longer read as a flat saturated fill. Icons, worn pieces and overlays all use it.
- **No hair through helmets** (player paper doll and world sprite): enclosed helms drop the head piece, open helms, the coif and the caps keep only the face (`h3HairMode`, `h3FaceStrip`), and the plate, leather and chain piece sheets, which each carry a second, bigger head with its own hair, lose that extra head (`h3Unhair`, erased per frame inside the real head's box, no new sheets). NPCs still draw whole outfit sheets and are unchanged.
- A dyed cloak takes its dye on the player.

## v0.126 — a paper doll that wears what you wear (GM equipment Stage 4)

**Stage 4, part 2 (gear icons and tooltips):** `docs/art/GEAR_ASSET_TABLE.tsv` lists, for every wearable and weapon id, whether its backpack icon, paper doll and world picture are own, alias, base, none or missing (generated by `node tools/gear-assets/gear_asset_table.js BUILD --write`; `tests/gear-assets.test.js` fails on a missing picture not accepted in `docs/art/GEAR_ASSET_EXCEPTIONS.json`). Six new backpack tiles (cloth cap, three gorgets, trousers, shoes; pack v1.0.3, cropped from existing renders, 0 credits). Tooltips use one helper, `SF.itemDamage` (Poor −4, Exceptional +4, metal bonus), show the raw range, the adjusted range and "Your damage", and the comparison now shows the true delta (iron normal vs exceptional valorite was 0). Prices unchanged. Still open: jewellery, cloth gloves and tabard tiles, untinted NPC body armour, and proper 64 px Blender icons for the stopgap tiles and the 36 alias weapon tiles (needs the owner's PC).

- The Character window's doll is now the character's own 3D figure, front view: the same code the world uses draws it (`paintPlayerDoll` in `src/game.js`), so helm, coif, gorget, chest, arms, gloves, legs, belt, shield, weapon, robe, tabard and cloak layer on the body exactly as in the world, in their material colour (valorite is blue, gold mail golden, spined leather green), for both bodies and for a ghost. The doll and the world can no longer disagree.
- The old painted doll stays behind the "New art" toggle; without the 3D sheets (`?hero3d=0`, `file://`) the old figure is shown.
- 0 Ludo credits, no new art, no save change. Icons, tooltips and the per-id asset table of Stage 4 are not in this PR.
- **Test:** `tests/paperdoll-smoke/run.py` (CI job `paperdoll`).

## v0.126 — helmets you can see out of; bone and dragon armour

- **Remodelled helmets** (owner request: the old helmets looked like "a pot with no holes to look through"). The open helm, norse helm, bascinet, closed helm and plate/great helm are now Blender shells built from the rig for both bodies (`tools/art-pipeline/blender/helm_shapes.py`, no Ludo). Open helm: brow band and long nasal. Norse helm: conical with a spectacle guard. Bascinet: tall pointed skull, open face, mail aventail. Closed helm: face guard, dark eye slit under a brow plate, breaths. Plate helm and great helm: flat-topped great helm with two eye slits split by a cross and vertical breaths. The face shows through the open helmets; the closed ones read as a dark slit at 72 px. Item ids and the `helmets` table keys are unchanged, so NPC wardrobes keep working.
- **Bone armour** has art of its own: ivory bone plates lashed over leather (ribs, sternum, spine, pauldrons, arm bands, vambraces, knee cops, shin plates, hand and boot plates; `tools/art-pipeline/blender/make_scale_set.py`) and a horned skull helm. **Dragon armour** is the same geometry in red scale with a crested helm, as its own set id so it can get its own art later. Both are per-piece sets (`piece_bone_*`, `piece_dragon_*`) and stack with other sets like the rest (`src/game.js` `h3Set`). NPCs in bone or dragon still draw the leather outfit (their art is per piece, player only).
- Rendered with the animation overhaul's clips (sheets in `assets/art/blender/hero3d/v1.1.0`). 0 Ludo credits spent. Saves: no change.
- **Tests:** `tests/hero3d-smoke/run.py` checks every remodelled helmet on both bodies (sheet size, no empty frame, face visible through open helmets, dark slit or sockets on closed ones), every clip of every bone and dragon piece, their colours, and the bone/dragon piece mapping. Contact sheet and in-game shots: `tools/art-pipeline/plans/hero3d_helms_bone_dragon_contact.png`, `hero3d_helms_bone_dragon_ingame.png`.

## v0.128 — Strength requirements hold when buffs end (QA SF-QA-030)

- **One Strength rule for worn gear** (`EQ.overStrength` in `src/equipment.js`, called from `recomputeStats` in `src/magic.js`). Whenever your effective Strength drops (Giant Strength or Threefold Blessing wearing off, Sap Strength, Threefold Curse, a point given up at the 225 cap), every worn piece that drop made too heavy goes back to the backpack with the message "… is too heavy for your Strength now". Before, a Strength buff let you equip a heavy weapon or armour and keep it for good after the buff ended. The backpack takes it even when you are overweight; nothing is dropped. Other stats changing never takes anything off.
- **V1.1 migration kept:** a weapon the V1.1 migration left in hand above its new requirement is only taken off by a drop that once carried it (docs/combat/WEAPON_V1_1_MIGRATION.md).
- **Reload while buffed:** buffs are not saved, so a save made while buffed records the buffed Strength (optional `strBuffed`, written only then) and the same rule runs on load. Older saves load unchanged; no save version change.
- Offline only for now: online play keeps the server's item authority, and the server can reuse the same pure rule later.
- **Tests:** new `tests/equipment-smoke/strength.py` (Chrome, the real spell and equip paths; `tests/equipment-smoke/run.py` runs it, so CI does too) and new `EQ.overStrength` checks in `tests/equipment.test.js`. Player wiki: one paragraph on the Armour page.

## v0.128 — the cinder flask is committed on release (QA Stage 4a: SF-QA-008)

- **No flask, no explosion (`src/game.js`, `throwFlask`).** Releasing an aimed cinder flask used to ignore whether the flask was still in the pack, and did not recheck the ghost state, the global consumable gap or the flask cooldown. Drop, bank or sell the flask (or drink another potion) while aiming and the throw still exploded, hurt creatures and set the cooldown. On release the game now checks the actor is alive, the target is in range, the gap and cooldown, and that the flask really leaves the pack, before anything is scheduled. On failure nothing changes and a line says why. Out of range keeps the aim so you can tap again. A flask already thrown still explodes. Saves: no change.
- **Test:** `tests/combat-smoke/flask.js` (in `tests/combat-smoke/run.py`): valid throw (one flask, one explosion, cooldown and gap set), item gone while aiming, cooldown, gap, ghost, out of range, cancel, two taps, and a flask already in flight.

## v0.129 — stolen goods stay stolen from townsfolk and adventurers

- **Townsfolk packs persist.** A townsperson's pack, once snooped or robbed, is saved by their actor id (the save's new optional `npcPacks` block). After a reload they carry exactly what was left, with the same items, never a refilled pack. Untouched packs are still rolled only when someone looks. Older saves load unchanged (no block: nobody has been robbed). The save's item uid counter covers these packs.
- **Adventurers are robbed from their real pack.** Snooping or stealing from an NPC adventurer now shows and takes from the pack they really carry (saved with them), instead of a separate made-up pack.
- **Death and return.** A townsperson's body still holds only what they wore and a purse (shop stock stays off it, SF-QA-003). Their snoopable pack is spent at death, and when they come back they carry a new pack, a different roll (`packGen`, saved), so a robbed person is not refilled by a reload and a killed one is not emptied for ever.
- Test: `python3 tests/loot-smoke/townsfolk_steal_persist.py Shardfall_v0.125.html` (also run by `tests/loot-smoke/run.py`).

## v0.124 — potion cooldowns survive a reload (QA Stage 5b: SF-QA-010)
- Healing draughts, tonics, the antidote and the cinder flask keep their cooldowns, and the shared 1.2 s consumable gap, through an autosave, a manual save and a reload. Before, reloading reset them, so a second draught was accepted right after a reload.
- Saved as seconds left (`char.consumeCd`, like the proc cooldowns' `char.procCd`) by `SF.consumeCdSave` / `SF.consumeCdLoad` in `src/rules.js`. Loading keeps only known families, clamps each to its own cooldown and the gap to 1.2 s, and drops damaged entries. The field is additive: no save version change, and older saves load with no cooldowns running, as before.
- Skill usage delays (`P.cdA`: Hiding, Tracking, Taming and the other at most 10 s delays) are still not saved; audited and left unchanged, as the stage asked.
- Tests: `tests/rules.test.js` (save/load round trip, older, damaged and tampered fields) and section 9 of `tests/stability-smoke/fixes.py` (autosave and manual save through a reload, exact expiry, the shared gap, older and damaged saves, a ghost).

## v0.124 — GM item inspector (GM equipment Stage 5)

- The GM menu has a new **Inspect** tab. Pick any worn or backpack item (one level into bags too) and it shows the item id and uid, where it is, material (fixed or default), studs, quality, durability (now / max, new, broken), weight, the armour it gives (region AR and share of the total) or its damage (base, the item with quality and material, and what you deal before armour), strength needed, magic, value, owner, origin and maker.
- It also shows which art the game draws for it, tagged **own**, **stand-in** or **missing**: the bag icon (own painted tile, a stand-in's tile, the equipment-art piece, or the silhouette/glyph), the paper doll (slot tile and figure piece) and the world sprite (the 3D sheet job: piece, helmet, gorget, belt, shield or weapon model, its stand-in or family model; jewellery is not drawn).
- Buttons: **Equip full suit** for any armour family, in the Material and Quality chosen in Spawn; **Remove all**; **Wear / Take off**; **Material ◀ ▶** and **Quality ◀ ▶** on the chosen item. Cycling keeps the same item (uid, maker, magic) and its worn fraction; durability and weight follow the game's own rules.
- No gameplay or rule changes, no save format change; inspector choices are GM session state and never go into the save. The GM password is not stored anywhere.
- Test: `tests/gm-smoke/inspector.py` (real clicks in the GM window, desktop and phone).

## v0.125 — starter grounds outside Abeerdoom, and prey you can catch

- **Starter grounds** (owner, 2026-12-03). The PR #197 playthrough found a fresh swordsman winning 1 of 14 first fights outside Abeerdoom (marsh hound packs of three north of the East Gate, bandit pairs south-west of the West Gate; even a lone hound beats a starter 5 times in 8). Now, UO-style, the fields by the capital are for learning (`src/wilds.js` `wildsStarter`, `WILDS_STARTER`):
  - within 230 m of the East, West and North gates only starter-fair creatures have posts: hares, rats, deer and the passive herds. The 29 hostile posts that stood there (marsh hounds, bandits and a bandit camp, the wandering dead) move straight out along their bearing to 240–350 m; their old spawner keeps its key with a cap of 0, so saved creatures on it are dropped on load and the new post refills;
  - out to 350 m hostile packs come one at a time, at most two to a post (14 posts);
  - 18 new hare, rat and deer posts (six per gate) stand 20–170 m from the three gates.
  Its own seeded stream, after the wilds pass: no older spawner moves (the wilds smoke test checks the keys). The cemetery is untouched.
- **Prey you can catch** (owner: "critters running too fast no way to chase them"). A hare (5.8 m/s) or deer (5.4) used to outrun a running character (5.3) for 3 s and then run at about your walk. Now a timid creature running from a character bolts for 2 s at no more than 4.6 m/s, then runs at 3.4 m/s, under your 4.1 walk; it gets one burst per 30 s, and below half health it limps (`shared/movement.js` `PREY` / `preyFlee`, shared by the game and the server, `server/src/world/creatures.ts`). Flight from a predator is unchanged.
- Not changed: creature stats, other towns, the save format. `tools/export-world.py` re-exported `server/data/population.json`; the emptied posts are left out of it (`src/online.js` `onPopulationSource`).
- **Playthrough** (fresh swordsman, W A S D, Shift, Q, Space and F only, real time, 4 minutes a run): on the old build the starter died on the 2nd fight outside the East Gate (two marsh hounds, 30 s) and the 4th outside the West Gate. Now, over five runs from the East and West Gates, the starter won all 23 fights with hares, rats and deer, and also a lone marsh hound and a lone bandit met at the edge of the grounds (about 200 m). The two deaths came after that: to a second lone bandit at the edge, and to a lone bandit at 330 m after a long hare chase. A fleeing hare took 3 to 38 s to run down (median about 14 s), against 76 s before.
- **Tests:** `tests/world-smoke/wilds.py` (only starter-fair posts within 230 m of a gate, singles to 350 m, critter posts by every gate, moved posts keep their old keys at cap 0, a hare's burst under a run, then under a walk, no second burst), `tests/server/unit/creatures.test.ts` (the server hare bolts under a run, then tires), `tests/server/unit/living.test.ts` (the settle test picks a creature with room to stand 3 m off; the new population moved the old pick next to a rock).

## v0.125 — Abeerdoom tutorials Stage 2: Hale's yard rats, the Cemetery Gate, Tobias's dagger

- **A Blade for the Watch** (Sergeant-at-arms Roderic Hale, Royal Barracks in the castle courtyard; gold `!` over him, offer under his lessons). Take a sword in hand (a mace or a spear also count; a recruit with no melee weapon is lent a starter-flagged sword on Accept), go to the practice yard south of the barracks, enter war mode and kill 2 rats with your own weapon. Reward: 15 gold and 5 bandages, paid once. Two **barracks rats** rise in the yard only for a character on that step, only while they are near, on guarded ground, and hit softly; the watch stands back from them. A rat killed by a guard, a pet or a spell gives no credit; any rat you kill with your weapon (the wild ones too) does.
- **The Cemetery Gate** (Hale's optional follow-up, after the first drill): kill a skeleton at the cemetery gate for 10 gold. One **restless skeleton** (30 hp, softer blows) waits just inside the gate in the east fence; the step text says whether it is day (a good time) or night (more dead are up). Guarded ground the ordinary dead cannot enter is a few tiles east, by the watch post. Measured: a fresh swordsman won 8 of 8 fights against it (an ordinary skeleton killed 10 of 10 in Stage 0).
- **An Edge for Hammer & Mail** (Tobias Ironhand, mine forge; Blacksmithy 10). Accept hands over 3 iron bars and 3 leather straps, and tongs if you have none. Forge 1 iron dagger at the mine-forge anvil (the step shows your chance; a failed try uses up a bar and a strap), then give Tobias the dagger you forged (the starter dagger does not count). Reward: 20 gold and fresh starter-flagged tongs, paid once. When the practice iron runs out Tobias tops it up once (2 more sets). Below Blacksmithy 10 his panel offers a lesson and labels the dagger for later.
- **New characters are pointed at them.** An Abeerdoom character with Swordsmanship, Mace Fighting or Fencing is suggested Hale; one with Blacksmithy is suggested Tobias (journal "Suggested for you", one line each). Nothing is accepted until you speak to them; the court objective is unchanged.
- **Quest plumbing:** a quest can name its giver (`giver`, two smiths work in Abeerdoom), require an earlier quest (`after`), hand over items on Accept (`grant`, all or nothing) and pay item stacks (`qty`). Kills by your own weapon are quest events (`questEvent({ type: 'kill' })` from `killMon`). Practice creatures are `quest`-flagged like the wreck crab (never saved); the beacon quest now looks only for its own crab (`quest === true`). State stays in `P.quest.guild`: no save-format change.
- **Tests:** `tests/abeerdoom-smoke/run.py` walks all three quests: suggestions, Hale's lessons beside the offers, the locked follow-up, guard and spell kills giving no credit, the yard drill, 8 cemetery fights, the retreat line, rewards paid once, reload, the lent sword, Tobias's grants, a failed and a good forge, the starter dagger refused, the single top-up and the under-10 label.

## v0.123 — Abeerdoom starter fixes: one objective everywhere, Brann at the counter, a kitchen fire; First Iron

- **The journal tracks what the HUD and map track.** A new Abeerdoom character's journal (L) opened on the Saltmarsh errand ("Now: Speak to the Quaywarden") while the HUD and map pointed at Lord Scottish, and its safety note described the Quay. Every journal tab now starts with **Tracked:** (the same objective as the HUD chip, the map `!` and the guide arrow). Abeerdoom characters get an **Abeerdoom** tab: the court step (struck through after the audience, with what to do next), the First Iron suggestion for miners, and where the guard protects you (streets, squares, castle, docks), the unguarded cemetery, and the full-loot ground outside the walls. The Quay tab shows the beacon errand as "not started" until you take it; Saltmarsh characters see it as before.
- **Outside the gates the place name says wilderness.** The city's zone box reaches past the West Gate and the walls (about 10,000 tiles where wolves and bandits roam) and was labelled "Abeerdoom · protected" although death there is full loot. Unguarded ground in the box now reads "Abeerdoom outskirts · wilderness".
- **Quaywarden Brann acts only beside you.** Accept, Take a new wick, Claim reward and Collect are refused once you walk off (the same 4-tile counter rule as shops); a refused click changes nothing. Guild quest buttons (Accept, Show and claim, Collect) follow the same rule. Accepting needs room for the wick.
- **The beacon reward respects your pack.** At full weight or slots the 5 bandages and 40 gold wait with Brann (a `?` over him, a **Collect** button); whatever fits is paid, the rest stays owed, and it is paid exactly once (saved in `quest.owed`, an optional field: no save-format change).
- **The Castle Kitchens have a public cooking fire**: a hearth against the north wall, east of the butcher's block and clear of the south door. Interact beside it opens cooking (grill fish, cook meat).
- **Creator note tells the truth.** In the world the 3D sprite shows the body you chose and your shirt colour; skin tone, hair, beard and cloak are only on the portrait for now.
- **Tests:** `tests/abeerdoom-smoke/run.py` adds the journal, outskirts label, Brann range and capacity, reload and kitchen checks; `tests/sfx-smoke` and `tests/backpack-smoke` stand beside Brann before using his buttons.

### First Iron (Abeerdoom tutorial 1, from PR #152)

- **Greta Delve, the mine foreman, offers First Iron** (gold `!` over her head; the **Work** tab of her shop). Mine 3 iron ore at the mountain face by the King's Mine mouth, smelt 1 iron bar at the mine forge, show the bar to Greta (you keep it). Reward: 20 gold and a second, starter-flagged pickaxe, paid once. Smelting rolls Blacksmithy, not Mining, so the step shows your real chance (about 39% for a pure miner) and a failed try costs 1 ore; the guide arrow then points back to the same face. Anyone may take it; nothing is accepted until you press Accept.
- **Creator suggestion:** a new Abeerdoom character who chose Mining gets a note and a "Suggested for you" card at the top of the journal (Track Greta / Later). The court stays the first objective until tracked.
- Same state dictionary as the Quay guild quests (`P.quest.guild`), the reward waits owed when the pack is full: no save-format change. Offline only (the server has no mining, crafting or quests).
- **Tests:** `tests/abeerdoom-smoke/run.py` walks a pure miner through offer, mining, a forced failed smelt, retry, turn-in, a second claim, reload and a full pack.

## v0.129 — Abeerdoom: trades, culture and homes

- **Guild Street, Crown Road and the Crown Office** are trade streets: demonstration racks and stock at the Kingsforge and Steelward Armoury fronts, lumber and hides at the joinery and tannery, signs and planters at the Crown Office, banners at the Hall of the Free Guilds, material racks and stock at every workshop's service side, lamp pairs along the streets and planted trees along Crown Road (the road itself stays clear). The Drawbridge inn gets a hitching rail and a trough, the Mint torch posts and weapon racks.
- **The Lute Quarter and Lyre Garden**: low beds and lamps frame the conservatory approach, stone benches ring the bandstand, the Lute & Laurel and the Drawbridge have a courtyard of benches and barrels behind them, the clothier dries cloth on a line.
- **East residential blocks**: every home in the capital's trade and east districts has flowerpots or a planter at its door and one rear composition (vegetable plot, washing line, beehives, chicken coop, woodpile). **Gazebo Garden** has a loop of stone benches, beds and shrubs around the gazebo, lamps and a looser planted ring; the **Hall of Lanterns** has a clear formal approach with braziers, lamps, beds and tree planters; Mercy House, the Azure Spire, Mortar & Moon, the Watch House and the Trading House have their own kits.
- **East Gate rest bay**: the paved plaza keeps its road band open, with three way-signs, lamps and two benches at its edges, and a shaded rest bay south of it (trees, benches, a trough, a hitching rail, beds).
- Seventeen more authored decoration zones (596 slots, all placed; `TD_AUTHORED` in `src/towndecor.js`, written by `tools/abeerdoom/stage4/`). Walk times are unchanged, every other town's decoration and the earlier zones are unchanged. Server world export regenerated (115 fewer colliders). No save change.
- Report and before/after screenshots: `docs/design/abeerdoom-urban-masterplan/STAGE4_REPORT.md`; next stage: `STAGE5_HANDOFF.md` (urban life).

## v0.129 — Abeerdoom: East market and the quays

- **The East market is a neighbourhood market.** It used to get four knight statues, a flower cart and two stalls from the automatic plaza pass. It now has seven everyday stalls (produce, bread, a butcher, cloth, pottery, fish, a second greengrocer) in two short rows facing a clear aisle, stock at their backs, a small garden on the west, one compact seating node, a scribe's pitch across East Row from Inkwell & Quill, and low planting and lamps on its margins. The East Bank forecourt stays open and only framed.
- **The Royal Docks quays are working waterfronts.** The seven market stalls, tree planters, knights, benches and flower beds on the quays are gone. Crates, barrels, sacks, hay, firewood and carts now stand at the warehouse, customs, chandlery, shipwright and inn doors and along the deck; the fish hall has a fish stall, fish crates and a net line; torches stand beside each pier root; the quay passage and every pier approach stay clear.
- Three more authored decoration zones (`TD_AUTHORED` in `src/towndecor.js`); every slot places with the normal clearance rules (224 of 224). Walk times are unchanged, every other town's decoration and the earlier zones are unchanged. Server world export regenerated (15 fewer colliders). No save change.
- Report and before/after screenshots: `docs/design/abeerdoom-urban-masterplan/STAGE3_REPORT.md`; next stage: `STAGE4_HANDOFF.md` (residential and trades districts).

## v0.121 — choose how far a trainer teaches you (trainer onboarding)

- **You choose the lesson** (owner, 2026-12-03). A trainer's panel lists every skill they teach with a "Train to" field and quick picks (+1, +5, +10, Purse, 33.0). The gain and price ("+2.0 to 2.0 · 20 gold, 80 left") show before you pay and update as you type. Unchosen, a lesson goes to 33.0 when you can pay for it, else as far as your purse goes, with the price shown. A lesson to a value you chose is paid in full or refused with its price ("That lesson costs 330 gold."); it never quietly takes the whole purse.
- **The trainer cap is 33.0** (was 30.0): `SK.TRAIN_CAP` = 330 tenths, still one gold per tenth (`src/skills.js`; `SK.trainQuote(ch, k, gold, free, upTo)`).
- **New characters are told who teaches**: the welcome journal names the nearest arms trainer (or else the nearest teacher), how far and in which direction, and what they teach (Sergeant-at-arms Roderic Hale in Abeerdoom, Master Vey on the Quay). The How to play page says the same.
- **Online**: the counter `train` message may carry `upTo` (the skill value in tenths to reach; never a price or a number of points). The server clamps it to 33.0 and the 700 cap, prices it and gives it whole or refuses (`server/src/world/economy.ts train`). Old clients without `upTo` keep the purse rule. Protocol version unchanged (additive field).
- Not changed: who teaches what (`SK.TRAINERS`), the price, the save format.
- **Tests:** `tests/skills-gain.test.js` (train to 2.0, 20.0, past 33.0, refused when the purse is short, free lessons), `tests/skills-smoke/run.py` (the Train-to field, live price, refusal takes nothing, Learn by the real button), `tests/server/unit/trainers.test.ts` (protocol `upTo`, server all-or-nothing lessons), `tests/e2e/live_world.ts` (fills the field before Learn).

## v0.121 — people walk instead of shuffling (animation overhaul)

Owner, 2026-12-02: "our NPCs move like they have paralysis", "it walks like he is bent in half". Diagnosis: the 3D walk and run sheets took 8 frames spread across a whole 4-second clip, so every frame landed in a different step (the run even aliased backwards); the idle was 4 near-identical frames; the war walk was a deep crouch; and the cycle ran on the clock while people moved at any speed.

- **New clips** (`assets/art/ludo/hero-{male,female}-clips/v1.2.0`, Ludo library presets, 7 credits, ledger `docs/art/bestiary2/ludo_ledger.tsv`): a hand-animated walk loop, a jog for running, a breathing idle, and a one-handed walk and run for war mode. Each loop is rendered over exactly one cycle (`range_s` in `tools/sprites3d/sf_render.py` for longer takes), 12 frames for every gait, 10 for the idle.
- **War mode keeps the weapon raised** (standing rule): `--hold-pose` in `tools/art-pipeline/blender/import_ludo_base.py` holds the right arm in the raised war-mace pose (`hold_pose` in `configs/hero3d_v1.json`) while the body breathes, walks or runs, so the war idle is upright instead of a wide crouch.
- **Every layer re-rendered** (`assets/art/blender/hero3d/v1.1.0`, replaces v1.0.0): all outfits, per-piece armour, weapons, helmets and coifs, gorgets, the belt and shields on both bodies, so armour stays aligned. Attacks, casting, hit and death are unchanged. Pages now copies the whole `assets/art/blender/hero3d` folder.
- **Feet follow the ground.** Walk and run cycles (player and every 3D NPC) advance with the distance the actor covers (`gaitFrame` in `src/game.js`, `HERO3D.clips[c].stride` tiles per cycle). Standing still never advances a walk frame, a teleport does not spin it, and each actor starts at its own phase so a crowd never steps in unison. The strides are a little longer than the clips measure, because the game moves faster than real walking: a natural cadence with a slight slip instead of blurred legs.
- **Walk is walk, sprint is run.** The player showed the run clip whenever walking diagonally on the map (the move speed is counted per axis). Now the run clip plays only while sprinting (`P.sprinting`); NPCs run when their ground speed passes halfway from walk to sprint.
- **Idles breathe out of step** (per-actor offset), and the player flinches with the Hit clip when struck while standing.
- Tests: `tests/hero3d-smoke/run.py` checks the gait (no advance standing still, half a stride = half a cycle, teleports ignored); the coif check now counts the face opening inside the coif instead of probing fixed pixels.

## v0.120 — Rune Gate and Recall land you and your pets on legal ground (QA Stage 5a: SF-QA-009)

- **Gate landing is checked** (SF-QA-009, `landingSpot` and `moveWithFollowers` in `src/magic.js`). The far gate mouth was checked, but you landed 0.7 tiles south-east of it with no check, so a rune marked beside a wall, the shore, a prop or the map's edge put you inside the wall, in the water, inside the prop or off the map. You now land on the first legal point of a fixed search (the usual spot, then rings round the mouth up to 2.2 tiles): on the map, standable, on the mouth's level, in sight of it (never through a wall) and not on another creature; the mouth itself, which the gate already checks, is the last resort.
- **Followers land on legal ground too**, each on its own spot beside you, in sight of you, never on each other (Gate and Recall). A pet with no free spot stands on your own point. Recall still puts you exactly on the mark.
- **A refused step** (overweight, rooted, the far mouth blocked) no longer throws the gate prompt up again every frame: step out of the mouth and back in to be asked again. The gate stays open.
- Not changed: who follows (SF-QA-025), the debounce, travel locks, Recall's own checks, and the save format.
- **Tests:** new `tests/magery-smoke/landing.js` (in the Magery browser run, CI): real map spots beside a wall, the shore and a prop found by scanning the map, a creature on the landing spot, the map's last tile and a walled one-tile pocket (synthetic, restored), two pets through a Gate and a Recall, and a refused step.

## v0.119 — Veil of Invisibility ends cleanly (SF-QA-007)

- **Fix:** when Veil of Invisibility ran out on its own, the caster stayed hidden (the spell cleared its timer but never the hidden flag), and creatures kept ignoring them. The spell now remembers whether it made the hiding; at the end of the veil it reveals the caster only if it did. Hiding from the skill, in place before the cast or recast during the veil, is left alone.
- **Tests:** new `tests/magery-smoke/invis.js` (expiry just before and after, a hound finding the caster again, skill Hiding kept, manual reveal, recast, moving), run by `tests/magery-smoke/run.py`.

## v0.127 — near the skill cap, a gain fills the space that is left (QA: SF-QA-012)

Near 700.0 a random 0.1–0.4 gain was refused whole when it did not fit (699.8 with no skill set to Lower: nothing, though 0.2 was free), and with a donor the donor paid the whole gain even when part of it was free space. Now `SK.learn` fills the free space first and skills set to Lower pay only what is still missing, in rank order, never below 0; with no donor and no free space nothing changes (same message). Caps (100.0 per skill, 700.0 total) are unchanged and saves are untouched. Tests: `tests/skills-gain.test.js` (699.7/699.8/699.9, exactly 700.0, zero/one/several donors, rolls 0.1–0.4, per-skill cap, stats still rise).

## v0.130 — GM spawns keep material, quality and studs (GM equipment Stage 1)

Supersedes PR #125, which was stale and conflicted with main; its fix is re-applied fresh. Spawn and stats only: no art, no multiplayer, no balance change.

- **GM-001: weapons keep their material and quality.** `EQ.make` (`src/equipment.js`, new `EQ.looseFields`) gave every weapon outside the gear families a bare iron, normal, 100-durability body whatever the GM chose (an Exceptional valorite war axe came out iron, 100 durability, no +9 / +4 damage). It now sets material, quality, durability and weight the way a crafted piece does (`SF.craftOutputs`: `SF.MAT` durability, +10 % exceptional, `kgMul`; Poor is 85 % durability and −4 damage as the rules already say). A material of the wrong kind is ignored. Item names are unchanged (no `SF.itemName` rewrite).
- **GM-002a: wood for bows.** Shortbow, crossbow and heavy crossbow are wood-primary like their recipes, so the GM window offers all seven woods. The buckler stays fixed pine (its only recipe is pine); the four tools stay fixed.
- **GM-002b/d: no silent fallback.** A row says "fixed material and quality" for tools and "Wolf hide does not fit (metal only)" when the chosen material does not suit the item, and so does the "Added …" line. `GM.lastItem` makes that line name the item that really landed (`__GM.itemName`).
- **GM-002c: studs.** A new Studs picker (rivet metal) is passed to studded leather pieces; before, the rivets were always iron.
- **GM-008: Full suit.** Next to Whole set (still the family batch, unchanged; for Helmets it is now labelled "All helmets") each armour family gets a **Full suit**: one piece per slot with a helmet where the family has none (plate: plate helm, studded: leather cap, ringmail: open helm; boots only, not boots and shoes). The button's tooltip and the confirmation list the pieces.
- **Tests:** `tests/equipment.test.js` (isolated JS): 45 weapons × every material of their kind × 3 qualities (1,269 combinations) equal a crafted piece (material, quality, durability, `kgMul`) and carry the rules' damage bonus; 8 hides × 10 metals × 3 qualities × 5 studded pieces (1,200); a GM axe equipped and round-tripped through a save. `tests/gm-smoke/run.py` (real Chrome, real GM window, desktop and phone): 1,700 desktop and 300 phone spawns driven by the selects and row buttons, each equipped and compared with the rules; unfit-material and tool notes; the plate, chain and studded Full suits, worn at once, pieces at your feet when the pack is full; save and reload.

## v0.115 — network messages in order, resync from the live world (QA Stage 3: SF-QA-015, SF-QA-022)

- **Messages reach the client in the order they are numbered** (SF-QA-015, `server/src/realtime/gateway.ts`). Replies sent at once (pong, errors, refusals, welcome, kicked) used to overtake world messages still waiting for the tick flush, so the client saw seq n+1 before seq n, took it for a lost message and asked for a resync, which could repeat. An immediate message now first writes what was queued before it. The byte limit that closes a slow consumer, the 512-message queue limit, the rate limit and the close path are unchanged.
- **A resync is answered from the live world** (SF-QA-022). It used to send the character as last saved in the database, and the client only refreshed its lobby data. Now the snapshot carries the live self (position, hit points, stance), then the live inventory, then every actor in view again, with no database read. In the game the client rebuilds its view from it, replays movement the server has not applied yet, and asks for at most one resync until the answer arrives. The client's gap check is kept.
- Protocol: additive (`snapshot { live: true, you }`); no version change. Saves: no change.
- **Tests:** new `tests/server/net-order.test.ts` (real server, WebSocket and PostgreSQL): a queued line then ping, error and refusal; a GM kick right after a queued notice; a rate-limited burst; a mixed movement session; a resync after live changes the database has not seen. `tests/e2e/online_flow.py` forces a gap in the browser: one resync, the other player shown again, same place, walking clean after it.

## v0.117 — walkers round corners instead of looping; the spatial index stays exact

- **Walkers no longer loop at a wall corner or a narrow gap.** A walker counted a path's corner as reached 0.35 m early and turned, so its body clipped the corner it was meant to round. It slid away along the wall, planned again, walked back and clipped it again. Each new plan's first stretch counted as progress and cleared the stuck count, so it never gave up either. Adventurers stood in the same spot for game hours east of Mynoc's drill yard (Corvin in CI, Brenna in a local soak), at the fence gap north of it and on the outlaw camp's east side: the soak's "stands in the same spot" failure on main. Now a corner counts as reached early only if the body can go straight on from there (`segFree`); otherwise the walker takes the last few centimetres to the corner itself. A re-plan that has not brought the walker a metre nearer the end of its leg than the last one counts as a loop, and the third such re-plan gives up, so the adventurer chooses another way (`navReplanLoop`, `src/living.js`).
- **The spatial index is exact between steps.** It was synced only at the start of each step, so actors that crossed a cell edge during the step (about one in three steps), or died, stayed filed under their old cell until the next step. A radius query near a cell edge could then miss them: the `world (4)` failure "answers radius queries exactly … same: false". The index is now synced again once every controller has moved and `spawnTick` has run (`ecoGridSync`, `src/ecology.js`).
- **Tests:** `tests/world-smoke/phase2.py` walks from those corners and the gap at both paces (every step, and tier B's every fourth step) and requires each walk to arrive. The old build loops at the fence gap for the full 150 s. `tests/world-smoke/phase3.py` requires every live actor to be filed under the cell it ended each step in, over 400 steps, and no corpse to be filed at all.

## v0.122 — pets obey Stay on Recall and Gate, and load onto legal ground (QA Stage 2: SF-QA-025, SF-QA-026)

- **Recall and Gate leave a pet you told to Stay** (SF-QA-025): `moveWithFollowers` in `src/magic.js` now uses the same rule as the stairs: only following pets within reach and sight travel with you. Dead and rooted pets stay behind as before.
- **A saved pet is always put on legal ground** (SF-QA-026, `petLoadPos` in `src/game.js`): a following pet's saved spot beside you is checked; if it is blocked or taken, a bounded, deterministic ring search finds the nearest standable tile. A Stay pet whose saved spot became illegal goes to the nearest legal tile within three steps of it, otherwise beside you. No two pets share a tile, and a pet is never dropped (worst case it stands on you).
- Not changed: where followers land after a gate or stairs (SF-QA-009), and the save format.
- **Tests:** new `tests/pet-smoke/run.py` (real terrain; CI).

## v0.110 — adventurers never stall when every hunting ground is unreachable

- **Stuck adventurers fixed (`src/adventurers.js`).** An adventurer homed in Brackenwold no longer stands in the market for game hours when every hunting ground is out of walking reach. After two outings in a row where no ground was reached, it treats its town as having no game and moves on to another town. Regression scene 9b in `tests/world-smoke/phase5_adv.py` covers it.
- **Soak step budget (`tests/world-smoke/phase3.py`).** The world step budget is raised from 5 ms to 8 ms, because main itself measures up to 5.4 ms on CI runners.
- Known remaining risk: a rarer stuck actor (dara-archer in expedition shopping, Moonglen) is not fixed by this change.

## v0.111 — chest traps and lockpicking hold (QA Stage 2: SF-QA-011, SF-QA-013)

- **One physical opening for every chest lid** (`liftLid` in `src/game.js`). Whatever undid the lock, the loot is rolled once and never again while the chest stays open, an armed ordinary trap fires exactly once before anything shows, and a rune trap fires as before.
- **Open Seal only undoes the lock** (SF-QA-011). The chest stays shut for up to 10 minutes until you Interact with it; then the lid lifts and its trap fires unless someone used Remove Trap first (which now works on an unsealed chest). Before, the spell opened the lid and the ordinary trap never fired. An unsealed chest is not saved: after a reload it is locked again, with no loot lost.
- **A lockpicking completion is checked again when it lands** (SF-QA-013): still alive, the same chest still in the world and within reach, still locked, and a pick still in the pack. If any of these fails, nothing happens: no skill roll, no trap and no loot. A second completion can no longer reroll or replace a chest's contents. The tinker's lockbox gets the same check.
- **A lethal trap shows the ghost nothing.** The contents stay in the open chest for after resurrection.
- Saves: no format change. Opened chests and their contents load as before.
- **Tests:** new `tests/chest-smoke/run.py` (Playwright, the real Open Seal, Interact, Drop and lockpick task; CI). `tests/magery-smoke/spells.js` now expects Open Seal to leave the lid shut.

## v0.109 — one character per connection (SF-QA-004)

- **A connection plays exactly one character, even when hellos race.** The gateway marks a connection as joining before it loads the character, so a second `hello` sent before the first finishes gets `already_joined` instead of attaching a second character (two presence entries and two world actors on one socket) or taking over its own connection. Closing the socket now always cleans up the one character it played.
- Nothing is attached if the socket closes, or the character is deleted, while the hello is still loading. Reconnect within the grace period, takeover by a second connection and one-character-per-account-per-realm are unchanged.
- Regression test: `tests/server/join-race.test.ts` (real server, WebSocket and PostgreSQL; forces both orders of resolution, same and different realm).

## v0.118 — dead shopkeepers: the shop stays, the counter closes (QA SF-QA-003)

- **Policy, settled from the repo (status INTENTIONAL for the stock itself):** a shop is a persistent store keyed by its keeper, not something the keeper carries. `src/npcdeath.js` already says a dead keeper comes back as "the same person (same id, name, home, shop and quests)" so the game never loses a service, and death puts only what the keeper wore and a purse on the body. So the shelves and the shop's purse stay put when a keeper dies, the shop keeps restocking from the town's stores, and the same shelves are there when the keeper returns (UO's vendors in spirit). Nothing was removed. The rule is now written in the `src/market.js` header.
- **What was wrong (SF-QA-003):** access to a dead keeper's shop was inconsistent. Buying already skipped the dead (`mktSeller`, `mktAdvPurchase`, `mktAdvSell`), but `mktTownPrices` still quoted a closed shop to the adventurers, and the merchant's cargo went to the first keeper listed who deals in a good, dead or alive, and stopped there even when that shelf was full (the rest was lost). Worse, the town's list of keepers was built once from the living actors, so a keeper who was dead at a reload dropped out of the town's market for the whole session, even after coming back: no quotes, no adventurer trade, and cargo for that good was lost.
- **Fixed (`src/market.js`):** one rule, `mktOpen` (alive and here), for every kind of access, quotes included. The list of keepers includes the dead (`NPCD.dead`), so a reload never loses a shop. Cargo goes to living keepers first, spills over a full shelf to the next keeper who deals in the good, and is stored on a closed shop's shelves only when nobody living in town deals in it.
- **Saves:** no change.
- **Tests:** new `tests/world-smoke/market_dead_keeper.py` (in the world shards): a real death keeps the shop and the stock is not on the body; a closed shop is not quoted; it restocks while closed; cargo stored in a closed shop when nobody else deals in it; the return reopens the same shelves; cargo prefers the living keeper; spill-over across a full shelf; a keeper dead at save time is still in the market after a reload, and sells once back. On `main` before the fix, 6 of its 13 checks failed.
- Remaining: Tobin the travelling merchant is also listed as a keeper of the town he started in (Mynoc) wherever he is. Unchanged here.

## v0.116 — NPC purchases: what they get is what they pay for (QA SF-QA-002)

- **An adventurer's shopping is one transaction with the town's keepers.** It used to pay the quoted price and receive the whole order, and only then did the market take what its shelf held and record the keeper's gold for that part. An archer ordering 80 arrows from a shelf of 2 got 80 arrows and paid 80 gold, while the shelf gave up 2 and the keeper's purse took 18; a rising price was never charged to the buyer. Now `mktAdvPurchase` (`src/market.js`) buys from the cheapest living keeper first, each keeper once per order, each unit at its own price, never more than the shelves (and an essential's emergency stock) hold or the adventurer's gold covers, and returns what it really sold and charged. The adventurer (`advShop`, `src/adventurers.js`) gets exactly that and pays exactly that. Short is short: it goes without and tries again later.
- **Sources and sinks, now explicit:** an essential's emergency stock below an empty shelf (§21, at the top price) is the one intended source inside a town; gold above a keeper's purse cap pays its suppliers and leaves the economy (as for players). Goods no keeper in a town deals in at all (arrows in Vespar) are still bought from outside at the quoted price, as before. `?mkt=off` is unchanged. Dead or departed keepers sell nothing.
- Investigated, unchanged: `advRekit` buys lost weapons, armour and spellbooks from outside at the fixed price (no keeper sells them to adventurers, and nothing is credited to anyone, so the two sides cannot disagree); `advSell` sells loot to a keeper's purse and the part the purse cannot cover at a quarter price, or loot nobody deals in at half price, to the outside market. Both are external sources by design, not mismatches.
- **Saves:** no change.
- **Tests:** `tests/world-smoke/market_purchase.py` (new, in the world shards): the report case, several sellers, a dead seller, every seller dead, rising price, not enough gold, two shoppers a tick apart, the purse cap, a town with no dealer, save and reload, `?mkt=off`; each checks items and gold on both sides. `tests/market-accounting.test.js` section 7: the pure rule `SIM.mktBuyUpTo`.

## v0.122 — stolen creature loot stays stolen after a reload (QA SF-QA-024)

- **The bug, reproduced in the game.** With a world smuggler selected, Snooping from the Abilities window opens its pack and the Steal buttons take from it. After the game saved and the page was reloaded (Continue), the same smuggler (same actor id) had its whole pack back, and killing it dropped everything that had been stolen. Snooping or stealing rolls a creature's pack once (`npcPack`) and its body holds what is left (`killMon`), but the creature save (`ecoSave`, `SIM.packCreatures`) never wrote that pack, so a reload rolled it fresh.
- **Fix (`src/ecology.js`, `src/world.js`, `src/game.js`).** A creature whose pack has been rolled now saves it with its item uids as an optional thirteenth field of its population row, and gets it back on load. A pack robbed bare comes back empty and is never refilled. A pack that was never rolled is not saved, so untouched creatures still roll their loot when it is needed. Raiders carrying a merchant's goods stay with the ambush save. The saved items count in the save's uid scan. `SIM.unpackCreatures` drops broken, unknown or repeated items. A bag that is not a list comes back empty, so a damaged save never refills a pack. Rare drops, treasure maps and cemetery loot are still rolled only when the creature dies.
- **Saves:** additive, with no version change. Older saves have no bag field, so their creatures load as before with packs not yet rolled. Older builds read the first twelve fields and ignore the bag.
- **Not changed (recorded for a follow-up):** townsfolk and NPC adventurers do not keep a robbed pack across a reload either. Their pack is rolled again from the same seed, so a reload restocks it. That is part of the town-life save, outside this creature fix.
- **Tests:** new `tests/loot-smoke/steal_persist.py`, which `tests/loot-smoke/run.py` runs (so it runs in CI). It uses Playwright with five world creatures. It snoops through the Abilities window and steals with the real Steal buttons, then saves, reloads and presses Continue. It covers whole theft, partial theft, snooping only, an untouched creature, and a robbed creature killed before the save, and it checks the bodies after the reload. New population-row cases in `tests/persist.test.js` cover a bag, an empty bag, no bag, older twelve-field rows, and broken items, uids and bags. Both failed on v0.114 before the fix.

## v0.122 — delayed actions re-check their target (QA SF-QA-027, 028, 029)

- **Remove Trap (SF-QA-027):** a disarm that lands checks the same snare is still set and in reach, the chest still trapped, closed and in reach, or the trap box still armed in the pack. A stale completion no longer removes some other snare, grants a shard, rolls the skill or springs anything. A successful disarm and a genuinely failed one that springs are unchanged. Reached in play by a snare sprung by a creature, or a box dropped, while the task runs; the old code removed the last snare in the list.
- **Carving (SF-QA-028):** the blade (knife, dagger or an edged weapon in hand) must still be there when the carve lands; drop it mid-carve and nothing is gained and the body stays uncarved. Broken edged weapons still qualify (not changed, not shown to be a defect).
- **Repair (SF-QA-029):** a repair that lands checks the same item is still in the pack or worn, the anvil or bench is still in reach and a kit is still held before any kit is used or skill rolled. A real failed repair still uses the kit.
- **Tests:** new `tests/delayed-smoke/run.py` (Playwright, real Drop and task completion; CI line added). It failed 9 checks on v0.114 and passes with the fix. No save change, no server change.

## v0.127 — live combat and the balance simulator follow one contract (QA SF-QA-031)

The intended rules were settled from the repo before changing anything: the riposte order is the v0.100 contract (README v0.100, `docs/combat/WEAPON_V1_1_BALANCE.md`), and a loaded blade poisons through the wound, as creature venom in the game and the simulator already did. No weapon numbers, ids or procs changed; no save change; no server change.

- **Riposte lands after the blow it answers (live `applyBlow`).** It used to roll and hit before the parried blow's damage, so a parried blow that killed the defender could still kill the attacker too, and a dead attacker's blow still landed. Now the blow resolves first; the riposte rolls only if the defender and the attacker are both still standing, so a lethal blow arms no riposte cooldown and one exchange never kills both sides. Kill credit is unchanged: the riposter for a riposte kill, the striker for the blow.
- **A loaded blade poisons through the wound only (live).** A blow parried or absorbed to 0 used to spend a venom charge and poison the target anyway. Now only a blow that deals damage spends a charge and poisons. Shared rule `SF.PROC.venomHit` (`src/procs.js`).
- **Repeated hits no longer restart poison in the simulator (`SF.PROC.duel`).** Every damaging hit used to restart the poison clock, so a dagger hitting faster than the 2 s poison gap never let a tick land. The simulator now uses the game's rule through one shared function `SF.poisonOnto` (`src/rules.js`, also used by `applyPoison`): an equal or weaker tier keeps the running poison, a stronger one replaces it and keeps the pending tick. The simulator's riposte also now rolls after the blow, only from a defender still standing (it counted a proc and armed a cooldown for a defender already dead).
- **Balance report** (`tools/combat/weapon_sim.js`, 1,000 fights each, `docs/combat/WEAPON_V1_1_SIMULATION.md` regenerated): only the "orc, greater venom on the blade" scenario moved, because poison now ticks there as in the game. Dagger 5.77 to 5.97 DPS, Butcher Knife 6.16 to 6.43, Sai 6.99 to 7.22, Kryss 9.02 to 9.26, Katana 8.99 to 9.22. Every other scenario, the proc rates and the riposte table are unchanged. Still no dominant weapon and none without a niche.
- **Deliberate simulator abstractions, kept:** no terrain, line of sight, body regions, armour wear, skill gains or weapon STR checks; the riposte has no reach check; creature poison bites are not modelled; one fixed armour value per side.
- **Tests:** `tests/combat-smoke/parity.js` (new scenario in the combat suite) runs matched scenarios through live `applyBlow` and `SF.PROC.duel` in Chrome: an absorbed and a wounding poisoned blow, a survived and a lethal parried blow against a riposte, and poison ticks under a fast dagger. On v0.114 it failed (live: charge spent and poison through an absorbed blow, both fighters dead after a lethal parried blow, riposte cooldown armed; simulator: 0 poison ticks instead of 3, a riposte counted from a dead defender) and passes with the fix. `tests/procs.test.js` covers the two shared rules and the simulator cases.

## v0.114 — shops draw only the materials they actually use (QA SF-QA-001)
- `tests/pet-smoke/run.py` — pet travel and placement (SF-QA-025, SF-QA-026): Recall and Gate leave a Stay pet where it is, a saved pet lands on legal ground near its own spot and never on another pet: `python3 tests/pet-smoke/run.py Shardfall_v0.113.html`

- **Restocking no longer burns through a town's stores.** A smith, bowyer or fishmonger restocking from the town's ore, logs or fish used to round every partial restock up to a whole unit and to pay for the planned output before it was clamped to the shelf. The market brings every shop up to date every 20 s, so one sword (2 ore) cost 60 ore at that cadence, and a day away cost 24 ore for the same single sword. Now the planned output is capped to the shelf first and materials are drawn in whole units, with the part of a unit not yet worked kept on the shop (`shop.m`) and used for the next goods. The same restock costs the same ore whether the shop is updated every 20 s, every time someone looks, or once after a day away.
- Stores are never overdrawn, the slow supply from afar (the trickle) and the essentials' emergency stock are unchanged.
- **Saves:** additive. A shop row may carry `m` (the remainder, under one unit per material); an older row without it loads as 0, and an older build ignores it. Shop stock is now saved to four decimal places instead of two, so a save between two 20 s steps loses nothing.
- **Tests:** new `tests/market-accounting.test.js` (node, in CI): equal output and inputs for 20 s, 30 s, 300 s, one catch-up and every-second touches, the shelf cap, empty and fractional stores, two shops on one store, save and reload in the middle of a remainder, older rows.

## v0.122 — Online death tells the truth (QA-020)

- The online death message now follows the real outcome: belongings stay on protected ground, otherwise they lie on your body for 12 minutes (the old text always said they stay with you).
- Other players see the stripped look right after a death (`look` event after the corpse drop) and see you as a ghost, including when they arrive in view later (`ghost` in the player payload; remote ghosts render with the ghost tint, cleared on resurrection).
- Tests: two QA-020 cases in `tests/server/unit/combat.test.ts`.

## v0.127 — one persistent id per item in the whole world (SF-QA-014)

- **Root cause:** a part taken from a stack on the ground (`SF.transfer` with a quantity) copied every field of the stack, the server's persistent item id (`sid`) included, and only got a new session `uid`. The server's `stamp` only looked for repeats inside one character, so two characters could each hold a stack with the same id. Their saves (`saveInventory`, `on conflict (id)`) then handed the database row to whoever saved last: the other character lost those units on the next login. Reproduced red against the real PostgreSQL stack before the fix (the finder's row was taken over; one unit gone after reconnect).
- **Fix at the split:** a part split off is a new stack with no persistent id (`src/rules.js` `SF.transfer`, `src/equipment.js` `EQ.copyFields` for drop and split); the server gives it a fresh one. The remainder keeps its id, a whole stack moves with its id, and a stack merged into another is gone with its id. As a second guard the server's take / take-all re-stamps anything the taker holds that shares an id with what stays on the ground (`server/src/world/world.ts`).
- **Old saves:** nothing to migrate. `game.items.id` is a primary key, so the database never held one id twice; the defect showed as a row changing owner. Saved characters load unchanged. Units already lost that way cannot be traced back from the database.
- **Tests:** `tests/server/unit/items.test.ts` (two finders split a stack; 3,000 split sizes; three looters, take-all, merging into an own stack, a refused take and retry, drop splits and pack splits; no id twice anywhere in the world) and `tests/server/items.test.ts` (two real clients and PostgreSQL: both owners keep their units and ids, every unit once, reconnecting in both orders).

## v0.113 — Bellkeeper art

- **The Bellkeeper (boss of the Sunken Bell) is drawn from a Ludo model**: a hulking verdigris-and-barnacle bronze bell on two legs with heavy fists, rendered in Blender in the orc's contract (160 px cells, feet at 80,137, 8 independent directions) and packed into `assets/bestiary/v1.3.0` as the creature `bellkeeper` (idle 6, walk 12, attack 12 with the impact on column 7, hit 5, death 7 ending in the toppled bell). One colour variant (bronze), mask included. The sheet decodes on first sight like every own-layout sheet; until then, and if it ever fails, the old procedural bell (`drawMon 'bellkeeper'`) is drawn.
- **Stats untouched.** No `MON` line changed; only the ecosystem note (`art:`) in `src/ecology.js`.
- **Ludo spend: 7.5 credits** (concept 0.5, model with rig 5, four prompt clips 2.0; ledger batch `bellkeeper-v1` in `docs/art/bestiary2/ludo_ledger.tsv`). Sources, the 16 clip candidates and checksums: `assets/art/ludo/bellkeeper/v1.0.0/`.
- **Why the moves are keyed by hand:** Ludo's prompt clips are 16 frames and the arms and skirt are skinned into one shell, so the candidates were either nearly still or tore the sleeves. New `tools/art-pipeline/blender/biped_keys.py` keys every move with whole-limb rotations (waddle, overhead slam, ring-on-hit, topple, idle); config `tools/art-pipeline/configs/bellkeeper.json`.
- **Pipeline additions:** `sf_render.py` accepts `taa_samples` (fewer EEVEE anti-aliasing samples, for a machine without a GPU) and `look.max_metallic` (a metal creature renders black without an environment). `tests/bestiary-smoke/scenario.js` caps its approach distance at 1.2 tiles so the 2.6-reach boss is not pushed off its spawn tile.
- Rendered in the cloud with Blender 5.3 as the `bpy` Python module (pip) on software GL; see `docs/art/bestiary2/runs/bellkeeper/SUMMARY.txt`.

## v0.112 — bosses take damage and hit like bosses

- **Boss wards no longer swallow a fighter's damage.** A boss's ward (the Bellkeeper's bell hum, the Hollow Mother's stone skin) absorbs at most half of each blow (`SF.BOSS_WARD_SHARE`), so every hit that gets past armour lands at least partly. Once broken, the ward comes back only `wardEvery` seconds later; before, the Bellkeeper re-formed it every 20 seconds even while it still stood. Ordinary creatures' wards (the bell sentinel) are unchanged.
- **The Bellkeeper and the Lich Lord hit like bosses**: higher attack, heavier and quicker blows and ranged strikes. An unarmoured seasoned swordsman takes about 250–300 damage a minute from either; in full plate about 150–220, so the fight needs healing. Plain liches (cemeteries) are derived from the Lich Lord but keep their old pace and melee (`set` in `src/bestiary2.js`), so only the bosses get harder.
- Measured over a minute (seeded): a new swordsman (Swordsmanship 50, Tactics 20) does about 20–40 damage to these bosses, a seasoned one (Swordsmanship 90, Tactics 90, Anatomy 60) about 70–180. Before, the new swordsman did 0 to the Bellkeeper.
- **Test:** `tests/combat-smoke/boss.js` (in `tests/combat-smoke/run.py`): the ward share, a non-boss ward unchanged, the wait after a break, and a minute against the Bellkeeper, the Lich Lord and the Hollow Mother for a new and a seasoned swordsman.

## v0.119 — gear pieces: coif, caps, gorgets and belt in 3D, creator colours tint the clothes

- The chain coif, leather cap, cloth cap, plate, leather and studded gorgets and the belt are modelled in Blender from the body (`tools/art-pipeline/blender/make_gear_piece.py`, no Ludo) and rendered as overlay sheets for both bodies, every clip (`helm_*`, `neck_*`, `belt_belt` jobs). The coif is a mail hood with the face bare. The player and NPCs with real equipment draw them (`n3NeckJob`, `n3BeltJob`).
- The creator's clothing colour (or a dyed shirt or trousers) now tints the worn common and work clothes on the player, the way NPCs already were tinted. Models are neutral reference materials, so Stage 2's mask architecture can recolour them; no per-material sheets.
- Jewellery is not drawn: rings, bracelets and necklaces are too small to read at 128 px cells, recorded here as the decision.
- Contact sheet: `docs/qa/gear_pieces_contact_sheet.png` (idle, south frame, both bodies). Known nit: a small notch beside the forehead on the female coif.
- Tests: `tests/hero3d-smoke/run.py` checks the mappings, every clip, that each piece changes the figure, the coif face and the tint colours.

## v0.119 — per-piece armour: each worn piece shows on its own

- **Armour is drawn piece by piece, the UO way.** Before, the chest piece picked one whole-body outfit, so a plate chest dressed you in full plate and leggings, sleeves and gloves never showed. Now every dressed set (common clothes, work clothes, leather, chain, plate) is also rendered as separate legs, feet, chest, arms, hands and head layers, and the game stacks the set worn in each slot back to front and outlines the whole figure once (`h3Pieces` and `h3Stack` in `src/game.js`).
- **Which set each slot shows:** plate, chain or ringmail, leather or studded by the item worn there. An empty armour slot shows the clothes under it (the chest's own clothes when the chest is cloth, else common clothes), feet follow armoured leggings, and the head always comes from the common set so your face stays the same under any armour.
- **Still to come:** bone armour has no art of its own yet and is drawn as leather; the gorget has no piece (the neck belongs to the chest model). NPCs keep their whole outfits (`src/npc3d.js`), and ghosts draw the whole outfit too.
- **Art:** `piece_<set>_<slot>` sheets under `assets/art/blender/hero3d/v1.0.0/<body>/`, built by `tools/art-pipeline/build_hero3d.py` (new `pieces` step, `blender/piece_core.py`: each slot rendered with an inset copy of the body as a hidden holdout). Pieces render with Cycles at 16 samples, which also runs on a cloud machine with no GPU through the `bpy` wheel; `sf_render.py` learned `eevee_samples`, `cycles_samples` and to switch the Cycles add-on on. The pack step stops on a frame that rendered black.
- **Robe, tabard, cloak and buckler now show on the player.** They used to be invisible on you (only NPCs drew them). A robe (nothing armoured on the chest) draws the robe outfit in the robe's colour, a tabard over mail the tabard outfit, a cloak over leather or cloth the hooded-cloak outfit; mixed gear (say a plate gauntlet under a robe) keeps the stacked pieces. The buckler draws the wooden shield model.
- **Gear audit, what still has no art:** gorgets (no neck piece), chain coif, leather cap and cloth cap (no helmet model), bone and dragon armour, rings, bracelets, necklaces and belts, and shirt and trousers colours (the creator colour does not tint the 3D clothes). Each needs a new Blender model or Ludo art; none is built here.
- **Tests:** `tests/hero3d-smoke/run.py` checks the slot-to-set mapping for mixed suits and that plate chest over leather leggings draws stacked from piece sheets on both bodies.

## v0.122 — Abeerdoom: royal courtyards

- **The castle courtyard is a royal court, not a market.** The automatic plaza pass used to fill it with 30 market stalls, wells and a scatter of statues; the old well by the procession is gone too. It now has braziers inside the gate, a procession avenue of planted trees and red and blue banners from the gate to the turn, lamps and trees along the turn to the Great Hall, two knight statues framing the hall door with flowerbeds and braziers along the hall front, a training corner by the dummies (weapon and polearm racks, shields, mail, hay targets), the king's statue in a garden of beds, trees and benches, a tree-lined walk with benches, a knights' memorial obelisk, a parade ground framed by banners with archery butts, and a stores corner by the cart way. 139 authored pieces; the king walk and every guard post stay clear.
- **Crown Green finally has its ceremonial pieces.** The knights, lions, banners and obelisk that were always rejected now stand: knights at the drawbridge end, lions flanking the approach from Crown Road, four banners, the obelisk on the King's Lantern's axis, flowerbeds round the monument, a small formal garden with benches on the north side. Crown Road and Castle Lane stay open.
- **Greymantle Hold has a working estate yard** instead of a fair: braziers at the gate, an avenue of trees and lamps from the door to the gate, the estate's banners along the front, a stable side (hitching rails, troughs, the hay wagon, bales, sacks, barrels, a handcart) and an arms side (racks, armour stands, bow rack and hay targets, benches), cypress rows, a kitchen plot, beehives and a coop on the grass by the walls.
- All three are authored decoration zones (`TD_AUTHORED` in `src/towndecor.js`); every slot places with the normal clearance rules (234 of 234). Walk times are unchanged, every other town's decoration is unchanged, Exchange Square's slots are unchanged. Server world export regenerated (55 fewer colliders). No save change.
- Report and before/after screenshots: `docs/design/abeerdoom-urban-masterplan/STAGE2_REPORT.md`; next stage: `STAGE3_HANDOFF.md` (East Bank market, Royal Docks quays).

## v0.122 — Abeerdoom: an authored Exchange Square

- **Exchange Square is designed, not scattered.** Three decoration systems used to stack in the square outside West Bank (14 market stalls in no rows, a well six tiles from the fountain, a stray statue). It now has one fountain with benches and flowerbeds, a clear bank forecourt framed by lamps and planters, four stalls in two short rows with their stock behind, the shrine framed by lamps, a delivery corner by the cart, door aprons for the King's Rest and the Exchange Hall, and four edge trees. The herald's noticeboard, cart, packhorse, signpost, shrine, guard post and every keeper stay. Walk times are unchanged.
- **Authored decoration zones** (`TD_AUTHORED` in `src/towndecor.js`): a district can list its props slot by slot. The slots are placed with the normal clearance rules; then no automatic pass puts anything inside the zone (shop interiors still dress). A slot that does not fit is skipped and reported in `TD.authored`; `?decor=debug` prints the list. Every other town's decoration is unchanged.
- Server world export regenerated (12 fewer colliders in the square). No save change.
- Plan and measurements: `docs/design/abeerdoom-urban-masterplan/STAGE1_REPORT.md`; next stage: `STAGE2_HANDOFF.md` (castle courtyard, Crown Green, Greymantle Hold yard).
- Tests: `tests/abeerdoom-smoke/run.py` checks every slot, the square's composition, walk times against the Stage 0 baseline, and a fingerprint of the decoration in every other town.

## v0.106 — ghosts loot nothing, carving needs a body (v0.105 audit)

- **Ghosts touch no loot.** Dying closes an open loot window and cancels a corpse opening that was still pending; Take, Half, Take all and Carve refuse a ghost.
- **One guard for every physical loot step** (`lootGuard` in `src/game.js`): alive, body still there and not expired, within reach, in line of sight. Opening, Take, Half, Take all and Carve all use it.
- **Carving rewards need a real body.** A removed, expired or already-carved body gives nothing, and a body that crumbles while you carve cancels the task.
- **Ghost HUD points at the right body** (`ghostBody`): the nearest body that still carries gear, newest first on a tie; emptied bodies only as a fallback. Resurrection and reclaiming your body are unchanged.
- Online cemetery loot parity stays a separate server task.
- **Tests:** new `tests/loot-smoke/run.py` (Playwright, real fight/death/resurrection with the real loot buttons; CI).
- `tests/delayed-smoke/run.py` — stale Remove Trap, carve and repair completions in Chrome (SF-QA-027/028/029): `python3 tests/delayed-smoke/run.py Shardfall_v0.114.html`
- `tests/chest-smoke/run.py` — chest lifecycle in Chrome (SF-QA-011, SF-QA-013): Open Seal then Interact fires the armed trap once, picked and disarmed chests, rune plus ordinary trap, lethal traps and the ghost, a dropped last pick, Open Seal while picking, duplicate, out-of-reach and gone-chest completions, the lockbox, save and reload: `python3 tests/chest-smoke/run.py Shardfall_v0.113.html`
- **Tests:** new `tests/chest-smoke/run.py` (Playwright, the real Open Seal, Interact, Drop and lockpick task; CI). `tests/magery-smoke/spells.js` now expects Open Seal to leave the lid shut.

## v0.108 — GM spawn list shows the chosen material and quality

- **GM menu rows follow the Material and Quality pickers.** The spawn list always read "Iron plate chest" whatever was chosen, although the item that landed in the pack was right. Rows and the "Added …" line now name what a click makes (for example "Exceptional Valorite plate chest"); with Default material the row has no metal prefix.

## v0.107 — horses and deer at UO size

Horses (sheet art ×1.3), cows (×1.15), red deer (×1.35) and brown bears (×1.2) were drawn about human size or smaller; they now stand at UO-like proportions beside the player, and their overhead-name heights follow. Sprite scale only: no new art, stats unchanged.

## v0.105 — cleanup: no first-sight stall for recoloured creatures

A small cleanup and performance pass. No gameplay, art or save format change.

- **No more freeze the first time a recoloured creature shows up.** Colour variants (the Ludo orc, ogre, bear, deer, troll and the other 24 masked Bestiary 2.0 creatures) recolour against the mean brightness of their masked pixels. The game measured it by reading back the whole 5–6 k × 1.3 k sheet the first time each species' variant was drawn: 110–180 ms per species on a desktop, about four times that on a phone. `tools/embed_bestiary.py` now measures it once at embed time (`BESTIARY.maskRef`, Pillow + numpy; within 0.05 % of the browser's value, below one colour step) and `bsRef` reads it in 0 ms; a sheet embedded without it is still measured in the game as before.
- **Dead code removed:** `selMon` (game) and `bagFree` (equipment UI) were defined but never called.

## v0.104 — gameplay audit fixes (v0.101 audit)

Fixes from the 30 November gameplay audit (`docs/audits/2026-11-30-gameplay.md` on the audit branch). No save format change.

- **World map badges land on their tiles.** Shop, bank and dungeon badges on the turned world map were placed with one world coordinate instead of two, so their positions came out as NaN and nothing showed. They now go through the same projection as everything else (`mapPt`), at fit, after zooming and after panning, on desktop and phone. Each dungeon mouth carries one name (its badge), not two, and Hollowdeep's own surface stairs no longer get a stray "Sunken Bell" label; the real Sunken Bell entrances keep theirs.
- **Abeerdoom's cemetery gives first loot.** The capital's dead now roll the same cemetery extras as the other towns (bone armour, garlic, bandages and the rest). Layout, spawn counts and existing saves are unchanged; wilderness skeletons keep their ordinary loot.
- **The cemetery lich always leaves an enchanted weapon**, as promised: the bonus broadsword or mace always carries a magic property, whatever the roll.
- **Take all says when you are out of reach.** With a corpse window open between 2 and 3 m, Take all used to do nothing silently. It now says "Move within 2 m.", the window shows an out-of-reach note while you are too far, and back in reach Take all moves exactly what the corpse holds.
- **Map legend:** "north is up-right (N)", matching the compass and the 45° turned map.
- Tests: `tests/stability-smoke/audit101.py` (map markers, Take all, legend; in CI) and new Abeerdoom, wilderness and lich checks in `tests/cemetery-smoke/run.py`.

## v0.103 — the living wilds

Every wild region between the towns now has its share of life and danger (`src/wilds.js`): about 2,950 creatures at the start instead of 1,265.
- **More wildlife** for each biome, spread over several homes in each 150 m cell: deer, hares, harts, boars, sheep, horses, cows, snappers.
- **Danger grows with the distance from town**, as in the classic game: hounds, rats and small spiders near town; wolves, orcs, lizardfolk, harpies, ratmen and bandits further out; trolls, ettins, ogres, earth elementals and bigger war bands deep in the wilds.
- **The wandering dead** (skeletons, zombies, wraiths, skeletal knights) rise in the open at night away from town and sink at dawn.
- **Highwaymen** keep to the roads in the mid and far wilds, and **wild camps** (an orc camp in the woods, a bandit camp on the plains, a lizardfolk camp in the swamp, an ogre or harpy roost in the hills) hold a war band with its leader.
- Nothing older moves: the pass runs after the other populations on its own seeded stream, the starter slice and town ground get nothing, and `?wilds=off` leaves it out.

**Performance.** The busier world costs about what the old one did:
- **Creature pace.** A creature well away from you (beyond 40 m, off screen) that is not fighting you acts on a slower beat, after the passive and active AI speeds of a classic shard: calm creatures every 0.8 s, busy ones (fleeing, walking home, fighting each other) every 0.2 s, with the time saved up. Anything that changes its state or target, or you coming near, wakes it at once. With the simulation tiers on (the default) the tiers already do this; the pace covers `?tiers=off`. `?pace=off` steps every creature every step.
- **Long moves in short pieces**, so a creature stepped with a long time step (the pace, tier B) slides round a fence instead of jumping it.
- **No path search for a clear straight line** (the walker gets the same two-point path the search would have smoothed to); door lookups, the hireling's foe and body search and weapon-proc upkeep go through indexes instead of scanning every actor every step.
- Measured on one machine with every actor stepped (`?tiers=off`): the town-life step 6.7 → 4.1 ms, the three-day ecosystem run 6.5 → 4.8 ms (the same build without the wilds: 3.8 and 4.1 ms). With tiers on: 1.3 ms.

No save format change.

## v0.102 — Shop and service badges on the minimap and world map

Every shop and service building shows a small round badge (carved-wood rim, parchment face, one ink glyph) saying what it is: bank, smith, armourer, tailor, healer, mage, alchemist, inn, music, stable, harbour, fishmonger, customs or weigh house, bowyer, tannery, butcher, trainer, miners' guild, hall or guild, provisioner, workshop, jeweller, temple, scribe or library. Homes get none.

- The round minimap shows badges within 41 tiles; the world map shows them from moderate zoom, with names when zoomed in far. The Ashfen surface entrances of the Sunken Bell get the dungeon badge.
- The kind comes from the building's role id (`SHOP_KIND_RULES` in `src/shopicons.js`), in every town including Abeerdoom. The icons are original canvas paths. No save change.

## v0.101 — A cemetery outside every town

Owner's rule (2026-11-29): every town has a cemetery with classic undead, an easy place for first loot and practice, close to town but outside the guards' protection.

- **Five cemeteries:** Quayside (north-west of Saltmarsh Quay), Mynoc, Vespar, Brackenwold (by the ferry landing) and Moonglen, each 6–40 tiles outside the town's guard zone, with an iron fence, one gate, a dirt path back to town, rows of graves, a crypt, a dead oak and bones in the grass. The map shows their names and standing inside one says so. Abeerdoom's cemetery comes with the capital and uses the same kit and spawn table.
- **The dead:** by day each cemetery holds at most four easy undead (two skeletons, a zombie, a ghoul); at night more rise, with a skeletal knight, and sink again at dawn. Now and then a **lich** rises at night (one at most, about 25 game minutes between risings, never present when the world is first filled).
- **Ghoul:** a new Bestiary 2.0 creature, derived from the zombie by the UO reference ratio (community ServUO values, catalogued `b1`): tougher and quicker than a zombie, drawn with the zombie's art in a grey-green colour variant (no new model).
- **First loot:** a cemetery kill adds small chances of bone armour, a plain weapon, bandages and garlic; a skeletal knight drops bone armour more often; a lich leaves reagents and always one enchanted weapon. Online, creatures keep their own loot tables for now.
- **Cemetery kit:** an original prop kit rendered in Blender from code (`tools/envkit/kit_blender.py --kit cemetery-v1`, packed by `kit_pack.py`): wrought-iron fence, posts, gate arch, eight headstones, grave mounds, an open grave, bones, skulls, an old skeleton, a crypt and a dead oak. No Ludo credits were spent.
- **Unchanged:** no save format change (the dead are ordinary spawners appended after the existing ones), towns and guard zones untouched. The old fenced churchyard inside Vespar stays as it was (decor, guarded). The server's world and population were re-exported (`tools/export-world.py`).
- **Tests:** new `tests/cemetery-smoke/run.py` (CI).

## v0.100 — Fixes from the two v0.68 audits

Fourteen bugs found by two audits of v0.68 (main 3270e01), rechecked and fixed on top of v0.81. No new mechanics, no weapon numbers changed, no save format change.

Combat, input and the balance simulator:
- **Halberd openings** are tracked per attacker and per defender (`SF.PROC.openingHit`, weak maps, so nothing despawned is kept alive). Hitting A, then B, then A inside ten seconds gives opening, opening, not opening; A is an opening again after ten seconds without a hit on A.
- **The Bellkeeper's blast** now also strikes the creature it was aimed at (a provoked orc at its centre was missed). Every victim is struck once, with the normal hit and mitigation rolls; nobody outside the radius is hit.
- **Pets obey root and slow:** a rooted pet holds still (also on the long catch-up jump), a slowed pet moves at 75 % like a slowed creature, and both follow normally once it wears off. A rooted pet still bites what is already in reach.
- **A rebound map key closes the map:** on the map only the key bound to World map (whatever it is) closes it; the old M and other gameplay keys do nothing there.
- **Holding Tab** toggles war mode once per press: key repeat and a second keydown before the key comes up change nothing. The key help now says Tab switches War/Peace and shows the real Next target key, also after rebinding.
- **Simulator (`SF.PROC.duel`):** lethal damage resolves before the fallen side attacks again (a primary blow, a riposte or a poison or bleed tick), and a riposte lands after the blow it answers, only from a defender still standing. Stagger now delays the pending swing when it lands, as in the game (`SF.swingDelayBy`), for a ready and a charging swing.

Single player:
- **Poisoned pets** take their ticks on the normal schedule and do not heal while poisoned; Veterinary cures it; a lethal tick kills the pet once. Wild creatures and summons are unchanged.
- **The Sunken Bell stairs** take only your pets that are following you within 6 m (and in sight), chosen before you move. A pet told to Stay stays where it was left, near or far.
- **Crafting odds** read correctly: 40 % no longer shows as 4 %. One formatter (`pctText` in `src/game.js`) is used by both crafting panels; the crafting formula is unchanged.
- **Inscription** spends the spell's mana only once the attempt is real: a refused attempt (the blank scroll dropped meanwhile, no room) costs nothing; a success or a failed roll costs exactly one spell's mana.
- **Remove Trap through Interact** has the same requirements (50 real Lockpicking and Detecting Hidden) and the same 10 s cooldown as the skill button, on the snare you chose.
- **Setting a snare** needs the kit at the end: drop the last kit while setting it and no snare appears and no placement sound plays.
- **Vendors** check your pack after the payment and the purchase together: a pickaxe that fits once its price leaves your pack is sold; a refused purchase leaves the coins and the pack exactly as they were.

**Balance report** (`tools/combat/weapon_sim.js`, seeded, 1,000 fights per weapon and scenario, before and after; `docs/combat/WEAPON_V1_1_SIMULATION.md` regenerated): sustained DPS and every DPS ranking are unchanged. Win rates move where a riposte or a lethal tick used to land after the fight was decided: against the riposting Longsword in leather, Longsword 44.6 → 52.3 %, Broadsword 38.7 → 46.4 %, Bow 36.3 → 44.1 % (the top three stay Halberd, Executioner's Axe, Heavy Crossbow); War Mace in the plate mirror 46.2 → 51.5 %; Quarterstaff and Gnarled Staff against the troll about +5.5 points. Still no dominant weapon and none without a niche. No weapon numbers were changed.

- Tests: `node tests/procs.test.js Shardfall_v0.113.html` (simulator regressions) and `python3 tests/stability-smoke/audit068.py Shardfall_v0.113.html` (46 checks in Chrome; 23 of them fail on the v0.68 code before the fixes).

## v0.98 — The war mace, and a backpack like the old game's

**The War Mace has its own art.** Before this build it was one of the 33 weapons added in v0.61 that never got art of its own, and both fallbacks were broken: the backpack looked icons up only by the item's own id, so it showed the generic weapon glyph (crossed swords), and the 3D player had no model for it, so it took the first blunt weapon in its table, which was the pickaxe. Now:
- the backpack, Character slots, shops, loot and tooltips show a war mace icon rendered from our own war mace model (`assets/art/blender/war-mace/v1.0.0/war_mace.glb`, built from `docs/art/WAR_MACE_SPEC.md`): squat dark iron head, four side spikes and a tall top spike, stacked steel collars, the yellow cord grip and the banded pommel (`assets/backpack-icons/v1.0.2/`, made by `tools/art-pipeline/icons/`, no Blender or Ludo needed, 0 credits);
- the 3D player holds, walks and swings with the war mace model (the v0.85 sheets already had it, wired only to the plain Mace);
- the layered paper doll and the older sprite rig draw a war mace shape (spiked head, yellow grip) instead of a plain mace.

**Every other new weapon borrows the right look.** A V1.1 weapon without a model of its own now draws the model of its stand-in (`SF.WEAPON_ICON_STANDIN`): swords the longsword, axes the battle axe, polearms the glaive, spears, forks and staves the spear, maces and clubs the war mace, mauls, hammer picks and the tetsubo the war hammer, the sai the dagger, the cleaver the hatchet, the butcher knife the skinning knife, the composite bow the bow, the repeating crossbow the crossbow. The stand-in always shares the weapon's attack family, so the right swing plays; anything still unlisted takes its family's weapon, never a tool. The backpack shows the stand-in's icon instead of the glyph.

**The backpack is a UO container.** The Classic view (items lying freely on the leather bag, dragged anywhere, the last one touched on top) is now the default, and items have no square, frame or tile behind them: a picked item glows, a stack shows its count as plain text. Drag and drop, stacks, tooltips, the tap card, Tidy and the sort and filter chips work as before on desktop and phone. The Grid view is still in the view buttons and Options; a Grid choice saved before v0.91 is reset to Classic once (settings flag `bagStyleV`). Positions stay device-local (`shardfall.bagpos.v1.*`).

Not changed: no save format change (still save v10), no item ids, weapon numbers or procs. Still missing: the plain Mace and the Club share the war mace model until they get models of their own; the war mace hangs low in peace mode and is raised at head height in war mode, as the owner wants (2026-11-29); a front-facing paperdoll figure from the 3D body is still the plan in `docs/art/WAR_MACE_SPEC.md`.

## v0.99 — a painted paperdoll in character creation

The big figure on the creation screen was a hand-coded pixel doll. It is now a painted, full-body paperdoll in the style of the classic game, made with Ludo and shown larger on the left of Identity and Appearance. It follows every choice you make: body (male or female), skin tone, hairstyle and hair colour, facial hair and its colour, and shirt colour.

- **How it is made:** a bald, clean-shaven figure was painted for each body (`createImage`, then the background removed). Each hairstyle and beard was an `editImage` of that figure in platinum-grey hair, so nothing else moves. `tools/art-pipeline/build_creation_paperdoll.py` keeps only what each edit added as a grey layer, plus a skin mask and a shirt mask, and embeds the pack as `src/creation-art.js`. In the game the grey layers take your hair colour and the masked skin and shirt pixels take your tone while keeping the painted shading. Sources, job ids and credits: `assets/art/creation/paperdoll-v1/README.md` (about 19 Ludo credits).
- The small world-sprite preview, the online roster portraits and everything in the game world are unchanged. Cloakless looks and cloak colour still only show on the world sprite. If the layers fail to decode, the old pixel figure is drawn instead.
- No save change, no rules change.

## v0.97 — NPCs on the 3D sprites, dressed by who they are
Every townsperson, guard, NPC adventurer, the hireling Wren and the human enemies (bandits, smugglers, the drowned captain) are now drawn from the same Blender-rendered sheets as the player, instead of the old Scout sprites. What each one wears comes from the NPC wardrobe (`src/wardrobe.js`), which follows `docs/art/NPC_LOOK_ASSIGNMENTS.md` and the costume matrix.
- **Outfit.** The chest piece the wardrobe gives an NPC picks the sheet, the same rule as the player: plate, chain or ringmail, or leather, studded or bone. Guards wear their regional kit by rank (Mynoc, Vespar and Moonglen in chain, Brackenwold in studded leather, Saltmarsh in ringmail, captains in plate where their region has it). Without chest armour, blacksmiths, apron trades and labourers (farmers, fishers, sailors, miners, woodcutters, tanners, cooks, innkeepers) wear the work clothes, and everyone else the common clothes. Adventurers and Wren show their real equipment.
- **Colour.** The common and work clothes take each NPC's wardrobe palette: the shirt (or robe) colour on the shirt, the trouser colour on the trousers, with the rendered folds and shading kept. Skin, hair, leather, the apron and armour keep their rendered look. A crowd now varies the way the look docs ask, from the same five outfits.
- **Held.** Guards and human enemies hold their wardrobe weapon (mace, sword, spear, glaive, shortbow, dagger), and miners and woodcutters at work their pickaxe or hatchet, drawn like the player's weapon.
- **Motion.** NPCs walk, run, take the war stance, swing with their weapon's attack, flinch when hit and lie down when knocked down, all from the simulation's own timing.
- **Unchanged.** NPC names, save ids, rules, combat and the save format are untouched. Nothing an NPC wears is an item: no loot, no stats. `?npc3d=0` brings back the old sprites, and a page opened from disk keeps them (as with the 3D player).
- **Helmets and shields.** Five helmets (open, closed, norse, bascinet, plate) and four shields (metal, heater, kite, wooden) are rendered as their own sheets from models already owned and drawn over the outfit. Most guards wear their wardrobe helmet and many carry a shield, never beside a two-handed spear, glaive or bow. The 3D player wears them too.
- **Robes, tabards and cloaks.** Three new outfits from Ludo (33 credits, both bodies): robed roles (mages, priests, healers, scholars, bankers, nobles) wear a robe in their robe colour, guards in mail wear a tabard over it in their regional colour, and rangers, outlaws, boat folk and leather-clad guards wear a hooded cloak.
- **Not yet.** Heraldry on the tabard, caps, hoods and hats, aprons other than the work clothes, and most props (fishing rod, book, lantern). The female cloak hangs a little stiff and wide. The wardrobe still records every missing piece.

## v0.96 — Sprint moves to the action buttons; windows no longer hide the HUD or stop WASD

- **Sprint** used to sit alone in the bottom-left corner, where the Game Master badge covered it. It now lives in the right-hand action cluster with Bar, Peace/War, Interact and Cancel, on phones and computers alike. In the left-handed layout the cluster moves left and the Game Master badge moves to the right, so it never covers a button.
- **Windows keep the HUD.** Opening the backpack, skills, journal or any other window used to hide the hotbar, Sprint, Peace/War and Attack buttons. They now stay on screen; a window still draws over them where it overlaps on a small phone, so its own buttons stay tappable.
- **WASD and Shift keep working** with a window open, as in the classic game. Only a focused text field (the backpack search, chat, the Game Master boxes) takes the keys. The full-screen map still hides the HUD.

No save change, no rules change.
- `tests/phase7c.test.js` — Living World phase 7 rules (recovery, market, road trips, expeditions): `node tests/phase7c.test.js Shardfall_v0.113.html`
- `tests/map-smoke/run.py` — the turned maps: walking left, right, up and down on screen goes the same way on the map, north up-right, Fit keeps the player on the map: `python3 tests/map-smoke/run.py Shardfall_v0.113.html`.
- `tests/hero3d-smoke/run.py` — the 3D player in Chrome: all five outfits on both bodies, the chest piece picking the outfit, all 15 weapons, sheets loading, the Scout fallback and `?hero3d=0`: `python3 tests/hero3d-smoke/run.py Shardfall_v0.113.html [chrome]`
- `tests/npc3d-smoke/run.py` — NPCs on the 3D sprites in Chrome: every townsperson, guard, adventurer and human enemy gets a 3D look, guards in armour with a weapon, blacksmiths in work clothes, robed roles in their robe colour, palette variety, drawing from the sheets, the recolour keeping skin, `?npc3d=0`: `python3 tests/npc3d-smoke/run.py Shardfall_v0.113.html [chrome]`

## v0.95 — the maps turn with the camera

The game is seen from an isometric camera, but the minimap and the world map were drawn north-up, so walking left on screen walked south-west on the map: the maps sat 45° off the world. Now both maps are turned 45° the same way as the camera, as UO's radar is. Walking left on screen walks left on the map, up is up, right is right, and north points up-right (the N badge on the minimap sits on its up-right edge). Everything drawn on the maps turns with them: towns, roads, moongates, pins, the quest marker, shrines, creatures and the player arrow. Labels stay upright. Pan, pinch, Fit and World work as before.

- What changed: `drawMap`, `mapFit`, `drawMini` and the new `MAPROT` / `mapPt` / `mapHeading` in `src/game.js`; `annMapDraw` in `src/anniabreen.js` takes world points as `X(x, y)`, `Y(x, y)` (both coordinates, because the turn mixes them). New map symbols must use the two-argument form, and minimap symbols are drawn in the turned frame.
- What didn't: the world, movement, controls and saves. No save format change.
- Test: `python3 tests/map-smoke/run.py Shardfall_v0.97.html` (in CI).

## v0.92 — Living World phase 7 complete: healers, a living market, road trips and dungeon expeditions
The last phase of the Living World. The rules are pure functions in `src/world.js` so the server can run them later. No save version change: the new state is additive.
- **People heal and look after each other.** Resting heals about four times faster than working. A hurt or poisoned townsperson or guard walks to the town healer (Brother Lune, Old Rowan, Sister Moira, Mynoc's Quiet Ward) or home to bed. The healers, Hale and the healer adventurer bandage the wounded and cure poison with the same First Aid rules you use, never during a fight.
- **Shops have real stock, prices and purses.** Buy out a smith's swords and they are gone until more are made, from the town's own ore, logs or fish. Scarce goods cost up to half again; a glut sells cheaper. A keeper pays only from the purse, so selling forty hides empties it. Bandages, arrows, reagents, food and basic tools never run out. Tobin's cargo restocks the town he reaches, unless raiders take it. NPC adventurers trade through the same shelves.
- **More camps take to the roads.** Scalemire's lizardmen patrol the road near their marsh, and Cutpurse Hollow's bandits lie in wait beside theirs. Harpies, trolls, ettins and giant spiders keep their own ground.
- **Adventurers' far-off fights are settled too.** A fight between an NPC adventurer and creatures far from you is resolved at once from both sides' numbers, bandages and draughts included.
- **NPC dungeon expeditions.** Two adventurers form a party, buy supplies, take the packet boat to the Sunken Bell, fight their way down its levels and retreat when one is badly hurt, supplies run low or the bags are full. They never touch the boss, the chests or anything near you. Hollowdeep and other dungeons can join with `expRegister`.
- Developer panel lines for recovery, the market and expeditions; `?rec=off`, `?mkt=off`, `?exp=off` turn each off.
- Tests: `tests/phase7c.test.js` (rules, in CI), `tests/world-smoke/phase7c.py` (Chrome, run by `world-smoke/run.py`). Progress: `docs/WORLD_SIMULATION_PROGRESS.md`.

## v0.86 — Abeerdoom, the royal capital (phase 1)

New characters now start in **Abeerdoom**, the royal capital of Anniabreen, built in the spirit of the classic two-bank capital with Shardfall's own names and buildings.

- **The world grows west.** About 346,000 tiles of new land, the Crownlands, rise from the sea west of the old mainland, joined to it north of Bracken Sound. The world grid is unchanged, so every old town, road, spawn and saved position stays exactly where it was. No save format change.
- **The city:** the River Abbe runs north to south between two developed banks. West Bank sits on Exchange Square beside the moated Royal Castle; East Bank is across the water. Both banks share the one bank ledger. Five stone bridges (North, Crown, Exchange, Dock and the West Bridge by the King's Mews, the way out west) and two drawbridges. The Royal Docks have customs, warehouses, a shipwright, taverns and a packet to Vespar; a moongate stands outside the East Gate. Cobblestone streets throughout.
- **Castle and court:** moat, drawbridge, gatehouse, courtyard, Great Hall, throne. Lord Scottish, King of Anniabreen, holds court from 9 to 18 with his chamberlain; a herald calls the hours on the square; royal guards and the Abeerdoom watch keep the peace (17 in all).
- **Services:** 49 establishments and 45 homes: two banks, five inns, two healers, a mage, a temple, the Kingsforge (forge and anvil), a joinery (benches), armourer, jeweller, bowyer, clothier, tailor, tanner, reagents, fishmongers, provisioners, a stable and an arms trainer, with about 40 named keepers.
- **The King's Mine** (owner's request): a mountain north-east of the city with a timbered adit and a cave inside. As in the classic game, you can mine the mountain face itself and anywhere on the cave floor; the back of the cave gives better ore. Outside are a forge yard with a smelting forge and an anvil, Tobias Ironhand (smith and trainer), Greta Delve (mine foreman, mining trainer), and Hammer & Mail, the armourer Edric Mailwright and the weaponsmith Rosalind Edge.
- **Stone:** the city's stone buildings use their own weathered grey ashlar (`abgrey`, the Royal Mausoleum a darker mossy cut, `abtomb`; `src/envkit-art-abeerdoom.js`, made by `tools/abeerdoom/buildings_v1.py` from the paid stone texture, 0 credits), and the castle walls, towers, gate towers and bridge parapets draw weathered grey-stone sprites (phase 2 calibration with Ludo textures, 1.5 credits; `docs/art/ABEERDOOM_STONE_V1.md`).
- **Cemetery:** outside the north-west corner and unguarded: a wrought-iron fence with one gate on the north road, the Royal Mausoleum and the Chapel of Rest, a crypt, a dead oak, about 200 graves in rows with open pits and bones, drawn with the cemetery kit (`assets/art/envkit/cemetery-v1`, the same kit the other towns' cemeteries use). By day a few skeletons, zombies and ghouls; at night more rise, with a skeletal knight and now and then a lich.
- **Starting town:** Abeerdoom is the first town in the creator and every profession suggests it; the others are still there.
- **Not in this build:** the rest of the Ludo stone set (phase 2), town routines such as the guard change, porters and the court procession (phase 3), Lord Scottish's unique armour (later).
- Plan, landmark table, bridges and buildings: `docs/design/abeerdoom-plan.md`. Server: the world export, economy (four more bankers) and spawns are regenerated; server unit tests updated for ten banks.

## v0.85 — The 3D player: dressed armour sets on both bodies, with every weapon

The player is now drawn from 3D renders instead of the Scout sheets.
- **Outfits.** There are five dressed outfits: common clothes, work clothes, leather, chain and plate. Each is a Ludo figure fitted to the male and the female body, with clean gloved fists in place of the retargeted hands. The worn chest piece picks the outfit: plate, chain or ringmail, or leather, studded or bone. With no chest armour, a tunic-slot garment shows the work clothes, and anything else shows the common clothes. The body is the one chosen at character creation.
- **Weapons.** The 15 game weapons are drawn as a second sheet over the outfit, with the arm and hand still in front. The mace shows the war mace. Each weapon family has its own attack: dagger thrust, sword slash, mace bash, polearm thrust, bow and crossbow. The crossbow now sits level in the hand. Idle, walk and run show the weapon held at the side.
- **Clips.** Every outfit has 14 clips in 8 directions (idle, walk, run, war stance, war walk, five attacks, cast, hit and death), with 128 px cells and the feet at 64,106, the same contract as before.
- **Where the sheets live.** The sheets are not embedded. They live in `assets/art/blender/hero3d/v1.0.0/`, beside the build, and the game loads only the look the player wears. Pages publishes the folder too.
- **Fallback.** A missing sheet falls back to the Scout sheets. `?hero3d=0` turns the 3D player off, and a page opened straight from disk (file://) uses the Scout sheets, because sheets loaded from disk would block the canvas reads that nameplates and picking need.
- **Pipeline.** `tools/art-pipeline/build_hero3d.py` rebuilds everything from the committed inputs. On the owner's RTX 4090 that took about 30 minutes for both bodies.
- **Unchanged.** There is no save format change, no rules change, and NPCs keep their current sprites.
- **Not yet.** Per-piece armour mixing (for example a plate chest with leather legs) shows the chest's whole set. Cloaks are not drawn on the 3D player yet (helmets and shields are, since v0.88).

## v0.82 — Slower movement, UO mouse walking and a red outline on your attack target

- **Everything moves slower, together.** Walk speed drops from 6.15 to 4.1 tiles a second and running from 7.95 to 5.3 (UO's on-foot run is about 5). One constant does it: `SF.MOVE_SCALE` in `src/rules.js` (was 1.5, now 1.0). You, townsfolk, guards, the merchant, adventurers, raiders, pets, summons and every creature already moved at their speed × this number, offline and on the server (`shared/movement.js` keeps the same value; a unit test checks the two agree), so chases and fights keep their old balance: a hound still outpaces your walk and still loses to your run. When the towns are rebuilt, this is the one number to tune.
- **Running costs less stamina:** 5 a second instead of 7 (`SF.SPRINT_DRAIN`). Weapon swing stamina is unchanged (it belongs to the weapon registry and its balance sim).
- **UO-style mouse movement on computers.** Hold the right mouse button over the world and your character walks toward the pointer for as long as you hold it; hold Shift as well to run. The browser's right-click menu no longer opens over the world. WASD/arrows, Shift, the left-side drag stick and every touch control work as before; online play uses the same input.
- **Red outline on the creature or person you are attacking.** A target you only selected keeps the ring at its feet; once you attack it (armed in war mode), its sprite is outlined in red as well. Works for bestiary creatures, layered humans and every other renderer, offline and online, and overhead names still sit at the right height.
- In-game help and the player wiki's Controls page describe the new controls. No save format change: old saves load as before.

## v0.81 — Server Stability v1: a world that keeps ticking, and war mode on the server

The first launch-stability pass on the online server. No offline gameplay, balance, art or save changes.

- **The world tick can no longer freeze.** Before, one exception anywhere in a tick (a creature, a fight, an arrow, the view updates) left the server's loop without its next tick: the world stopped for everyone until a restart. Now each system runs guarded: the part that failed is skipped for that tick, the error is counted (`/api/ready` → `world.errors`) and logged (the first 20, then one in a hundred), and everything else goes on. `World.guard` in `server/src/world/world.ts`; new systems in the tick go through it.
- **The health check notices a stalled world.** `/api/health` answers 503 when the tick has not run for 5 s, so a host's health check restarts a frozen server. It also reports the tick and the error count.
- **Crashes stop cleanly.** An exception nobody caught saves everyone and stops the process (exit 1) for the host to restart; a promise nobody caught is logged, not fatal.
- **War mode is the server's** (protocol v8, `docs/server/COMBAT.md`): the server keeps each character's combat stance. `war { on }` takes or leaves it, arming on a creature takes it too, going back to peace stands the attack down, and nothing is swung from peace, whatever a client sends. Peace is the default on entering the world and is never saved; ghosts are always at peace. The online client sends its Tab / Peace-War toggle and follows the server's stance.
- **Fix:** online, arming no longer hid its "Attack armed on …" line (a comment in v0.67 swallowed it and the HUD refresh).
- **Load test with fights:** a third of the 150 load-test bots now take war mode and arm on creatures while everyone walks; any world error fails the run. Locally: 3.5 ms average tick, 11.5 ms worst, no overruns, no errors.
- Tests: `tests/server/unit/stability.test.ts` (protocol v8, the stance rules, a failing system and a failing whole step that the loop survives, the capped error log).

## v0.76 — New harpy and giant spider art; alligator and giant serpent sheets

- **Harpy and giant spider** now draw from their own Ludo models rendered in Blender in all 8 directions, replacing the first-pack sheets. The harpy flies with beating wings; the spider walks on eight legs. The stone harpy and dread spider paint the new sheets in their own colours.
- **Alligator and giant serpent** sheets are rendered and in bestiary pack v1.3.0. They are not in the world yet: their gameplay is the next step.
- **Pipeline:** `blender/motion_keys.py` keys a snake's slither and a winged hover; `quadruped_keys.py` gains `forward_bones`, a curling death and a death that settles on the ground.
- **Ludo:** 27.5 credits (ledger batch 3).
- **No gameplay or save format change.**

## v0.74 — The brown hare gets its own Ludo art, with a hop

- **New hare sheet.** The brown hare now draws from its own Ludo model rendered in Blender in all 8 directions (idle, hop, attack, hit, death, three coat colours). It replaces the v1.1.0 draft sheet. The model and clips were bought earlier (7 credits); nothing new was generated.
- **Hop gait.** `quadruped_keys.py` takes `"gait": "hop"`: the front and hind pairs step together and the body rises and pitches over the jump (`tools/art-pipeline/configs/hare.json`).
- **Zombie check.** The zombie's one-pixel walk warning came from the view angle (both feet behind the pivot in one frame seen from the north-west), not from floating feet, so its config allows 5 px. The re-rendered sheet matches the shipped one, which is unchanged.
- **No gameplay or save format change.**

## v0.72 — Giants stand taller than you

The big creatures were drawn at the same height as a person. They now tower over the player, as they did in the classic game: the cyclops is the biggest (1.85x), then the ettin (1.5x), the ogre (1.4x), the troll and the Lich Lord (1.3x). Only the draw scale changed, through `artScale` on the creature entry: no new art, no Ludo credits, no re-render (the 160 px cells have room). The click area (`h`) and the shadow (`size`) grew with the body; overhead names and corpses follow the same scale, and the lich variant keeps its own proportion to the Lich Lord. The earth elemental and the mummy are unchanged. Hit points, damage, reach, saves and the server are untouched.

## v0.70 — Backpack grid rework, HUD in the gump style, painted flap, buttons and menu icons

- **Fix:** the Backpack sort and filter chips wrap onto extra rows instead of scrolling sideways, so the last chip (Material) is never cut off.
- **Backpack Grid, Sort: Category:** one continuous grid. A category with two or more items gets a small banner tile (name and count) in the flow; a lone item carries its category as a tiny tag on its tile. No more one mostly empty row per category.
- **HUD:** the status block, target frame, radar, quest chip and round buttons (hotbar, Sprint, Say, menu) use the same carved-wood and brass look as the windows (CSS, same textures).
- **Art (Ludo, 12 credits, UI total 22 of 40):** a painted bag flap on the Classic backpack, an oak button plate on window buttons, and eight painted menu icons (Character, Backpack, Skills, Spellbook, Journal, Map, Options, Event log). Picks are in `assets/art/ui/` (`bag-flap-v1`, `button-v1`, `menu-icon-*-v1`); small copies are inlined in `src/head.html`. No save change.

## v0.68 — Bestiary 2.0: eleven creatures with their own Ludo art

- **Variants draw the Ludo sheets again.** The fourteen v0.61.2 variants (great hart, black bear and so on) had fallen back to plain shapes after the layout art system landed. They now share their base creature's layout, sheet and R mask (`BALIAS` in `src/game.js`, `b2Art` in `src/bestiary2.js`) and paint it in their own colour. The sheet still decodes only the first time one is on screen.
- **New creatures with their own Ludo + Blender sheets:** zombie, mummy, wraith, headless one, ratman, ogre, cyclops, cougar, horse, cow and sheep. Stats are derived from a Shardfall base by the UO reference ratios (zombie and headless one from the skeleton, mummy and ogre from the troll, cyclops from the ettin, ratman from the orc, cougar from the dire wolf, the farm animals from the deer); every extra tuning is a commented `adjust` or `set` with a reason (mummy and cyclops are capped so they stay fair). The wraith casts a circle-4 spell. Ratmen are vermin faction. Official, community and Shardfall values stay labelled apart.
- **Where they live:** wild cells by biome from their own RNG stream, plus camps and dungeons (`B2_SITES`, `B2_WILD`). Farm animals spawn on plains only; the horse is not rideable yet (mounts are a separate system).
- **Catalogue:** the eleven ids now have status `art1`. `build_catalogue.py --check` and `tests/bestiary2.test.js` cover them. Server data regenerated.
- **No save format change.** Old saves load as before.
- Test: `python3 tests/bestiary2-smoke/run.py Shardfall_v0.113.html` (25 creatures: definition, art, spawner, fight, spell, passive behaviour, corpse; two lineup screenshots).

## v0.67 — War mode online, and the wiki's controls

A small follow-up to v0.61's war mode.

- **Online world** (`src/online.js`): Tab and the Peace/War button now work online too. Attack raises the weapon before it asks the server to engage, and going back to peace stands the server down (the target is cleared), so online you also attack only from war mode. The server itself still holds no war flag; adding one, and refusing a target from a character in peace mode, is the follow-up.
- **Player wiki:** the Controls page lists Tab as war / peace, Space as Attack, Q as next target, and the phone's Peace/War and Attack buttons. War mode is no longer listed under "Coming soon".
- Nothing else changes: no gameplay, balance or save changes.

## v0.66 — Camp patrol fixes after the terrain update (fix)

- **Distant fights no longer settle twice.** When a fight between creatures far from you ended in a draw, the one that broke away is moved off out of reach. On the new terrain it sometimes found nowhere to go, and the same pair was settled again a second later. A pair that has just been settled is now left alone for 15 seconds, and the one breaking away tries more places to go.
- **A patrol at the end of its road says it is looking around** (developer panel) from the moment it arrives.
- **Patrol smoke:** the near-player fight check fights until a blow lands (up to 8 s): four blows in a row can all miss.
- Numbered v0.66 because the open PRs hold up to v0.65. No save-format change. Tests: `tests/world-smoke/phase7b.py`.

## v0.65 — Names stay under the roof (fix)

Names of people and creatures inside a building no longer show through its roof. As in Ultima Online, an actor under a roof is named only to someone inside the same building, which is exactly when the roof fades away; step inside and the shopkeeper's name is there, step out and it goes with the roof. Your own name always shows, and actors outside are named as before.

Not changed: save format, gameplay, art. `tests/nameplate-smoke/run.py` checks an NPC indoors from outside (no name) and from inside the same building (named).

## v0.64 — Menu, Character window, Backpack views and key bindings

- **Menu:** a small pop-out beside the menu button (Character, Backpack, Skills, Spellbook, Journal, Map; Options and Event log in a footer). On a phone it is three tiles across, about 236 px wide. Escape, close and an outside press dismiss it, and the dismissing press never moves, targets or attacks.
- **Character:** Gear, Equip and the paper doll are one window with all 18 slots around the figure. Armor, damage and carried weight are on the main view; the rest, including attribute locks, is under Details. Compare, equip, remove and repair update the numbers at once.
- **Backpack:** Grid and Classic views of the same inventory. Classic lets you place items freely and remembers positions per character on this device (`shardfall.bagpos.v1.<character>`, not in the save). Nothing is duplicated or lost when switching views, equipping or reloading.
- **Windows:** one family of title bars, close buttons and frames, a carved-wood gump look drawn in CSS. Options gained window size, movable windows, remembered positions and a layout reset.
- **Keys (desktop):** C character, B backpack, L journal, P spellbook, K skills, M map, O options, E interact, F bandage yourself (was B). Options > Key bindings gives any spell or ability its own key, warns on conflicts, never fires while typing, and saves per character on this device.
- **Art:** painted Ludo textures (parchment paperdoll backdrop, wood window surface, leather bag, stone item wells) in `assets/art/ui/`, inlined as small WebP tiles. 8 Ludo credits, logged in the UI ledger in the project files; the CSS gradients remain as the fallback.
- **No save-format change.**

## v0.61.3 — Eight save and gameplay fixes

A fix release from the v0.46 audit (main at f327470). No new mechanics, balance, art, world or item changes. Numbered v0.61.3: it follows v0.61.2 (bestiary) on main. The Sell tab keeps the Mynoc keepers' own buying rates (`mypSellRate`), now passed to `SF.sellPrice`, so their offers also count a tool's wear.

- **An old tab can no longer delete the current character.** Delete character now checks, when Yes is pressed, that the stored save is still this tab's own. A tab whose character was replaced in another tab refuses and stops saving, even if it never received the browser's storage event.
- **A failed load keeps your last good save.** Before, a save that broke during world restoration (for example a `piles` field that is not a list) left a half-built player and overwrote `shardfall.save.v1.lastgood` with the broken save. Now the whole boot is covered: the last good copy is written only after the game is running, the page reloads cleanly into the recovery screen with the reason, and Restore, Export and Delete work.
- **Dug treasure chests survive a reload.** Every chest still in the world comes back where it was: an opened one with what is left in it (the same items) and its relock time, an unopened one with its own trap and whether you found it. Before, an opened chest vanished and only the last unopened one returned, with its trap gone. Arcane Unlock on a treasure chest now gives the treasure, not ordinary chest loot.
- **Townsfolk teach what they offer.** Harl's Lessons tab (Blacksmithy), the Quay wardens (the combat skills) and every other teacher in `SF.SK.TRAINERS` now sell their lessons; before, only Master Vey did and the rest said "You are no longer at the counter." The distance and ghost checks are unchanged.
- **Tobin keeps his real goods through a reload.** Saved mid-leg, he is back at the market as before, but sets out again with the same goods instead of replacing them. Saved just after he abandoned the cart, the goods reload as *Tobin's cargo*, still his, with Tobin on the road beside them; he goes back for them once it is safe, and you can still pick them over first. A reload still calls off a raid.
- **An adventurer's second body is kept.** Every unexpired body comes back with its items and decay time. Saves with one body per adventurer load as before.
- **Eat eats the item you chose.** Eat in an item's popup or the right-click menu eats that stack (poisoned meat stays poisoned meat). The hotbar, which names no stack, still eats clean food first.
- **The Sell tab shows what you will be paid.** One sale price (`SF.sellPrice`) for the offer and the payout, so a worn tool shows its worn price (a pickaxe with 1 use left: 1 gp).
- **Saves:** additive, no save version bump, like the v0.36 and v0.46 blocks. New fields: `char.cx.tchests` (dug chests; the old single `tchest` is still read), `piles[].cargo` and `life.trader.phase / dest / lost`, `adv.list[].bodies` (`body` is still written for older builds and read from older saves). Older saves load unchanged.
- **Tests:** `tests/stability-smoke/fixes.py` (Chrome) covers all eight cases, including the two-tab delete with and without the storage event, Restore and Export after a failed load, a partly looted chest and two unopened ones, a real Learn button for each teacher, both Tobin timings, two adventurer bodies and an old one-body save, Eat from the popup, the context menu and the hotbar, and fresh and worn sale prices. `tests/rules.test.js` checks `SF.sellPrice`.

## v0.61.2 — Bestiary 2.0: the UO creature catalogue and fourteen classic creatures

- **A catalogue of 206 creature archetypes** (`docs/bestiary/`), built from the official uo.com tameable-creatures table (hit points, damage, taming for 118 creatures) and community values from the ServUO emulator (stats, skills, fame, loot, carving for 212). Official and community values are kept in separate blocks and never mixed; where they disagree (35 cases) official wins. Neither source is T2A-era, so era tags are marked unverified. `COVERAGE.md` lists what is still missing.
- **An audit of all 27 creatures in the game** against those references (`docs/bestiary/BESTIARY_V2_AUDIT.md`): taming minimums that followed a T2A community table rather than today's official one (now switched, below), starter animals with 1.5–3.7× the reference hit points, the Lich Lord with no home, sixteen creatures without sounds, and difficulty bands for placing spawns. Nothing existing was rebalanced.
- **Fourteen new creatures**, all classic UO archetypes, playing now on existing art (recoloured or resized): great hart, black bear, grizzly bear, timber wolf, grey wolf, dread spider, orcish mage, orcish lord, orc captain, skeletal knight, skeletal mage, stone harpy, stone gargoyle and lich. Each is derived from its Shardfall base by the ratio of the two UO reference values (hit points, damage, melee skill, armour, gold, hides), so Shardfall's balance stays in charge; casters (orcish mage, skeletal mage, dread spider, lich) cast through the existing creature-spell path at a circle chosen from their Magery. Tameable ones use the official taming minimum.
- **Where they live**: the orc camp gets its mage, lord and captain; the barrows their skeletal knight and mages; the harpy roost, Wyrmhold and Silkwood a stone harpy, a stone gargoyle and a dread spider; Sorrowstone, empty until now, a lich with skeletal mages. Wolves, bears and harts roam wild cells away from towns and outside the starter area, drawn from their own random stream so the existing wildlife is unchanged. Black bears and grey and timber wolves fight back but never start a fight, as in UO.
- **Easier taming** (owner's decision): creatures with a UO match now need the current official uo.com taming minimum instead of the old T2A community table: brown bear 41.1 (was 59.1), giant spider 59.1 (was 71.1), reed boar 29.1 (was 35), red deer 23.1 (was 23.6). The old table is kept in the code for reference.
- **The art plan** (`docs/bestiary/ART_MANIFEST.md`): 47 new Ludo models in four batches, about 290 credits for about 100 creatures with free colour variants. The owner approved about 300 credits; the art lead starts with batch 1.
- Saves: no format change. New creatures are saved and restored like the others; an old save loads unchanged.
- Tests: `node tests/bestiary2.test.js` (catalogue shape, reference numbers match the catalogue), `python3 tests/bestiary2-smoke/run.py` (each new creature in the running game: definition, art, spawner, fight, spells, corpse), and `python3 tools/bestiary/build_catalogue.py --check` in CI.

## v0.61 — Classic combat: Weapon System V1.1 and war mode

Two combat changes ship together because they touch the same code: every weapon gets an automatic proc and a passive trait (nothing to press), and attacks happen only from war mode, as in the classic game.

### Weapon System V1.1: 49 weapons, automatic procs

Every weapon now has its own identity, and there is still nothing to press. Spec: `docs/combat/WEAPON_SYSTEM_V1_1.md`.

**What changed**
- 49 weapons in one registry (`src/rules.js`): the 16 existing ones keep their item ids and saves, and 33 new ones (broadsword, katana, scimitar, cutlass, axes, bardiche, scythe, pike, lance, staves, maul, war mace, tetsubo, composite bow, repeating crossbow and more) can be bought, crafted and found.
- Each weapon has a passive innate (for example extended reach, shield pressure, poison charges, armour penetration) and one automatic proc out of 15 (`src/procs.js`): Crushing Blow, Bleeding Wound, Riposte, Hamstring, Cleave and the rest. Procs are speed-normalized, have internal cooldowns that survive weapon swaps and logout, never chain into each other and use a seeded random stream. Crowd control has shared diminishing returns and bosses are immune to roots and slows. NPCs and armed creatures use the same rules.
- Swing speed now depends on DEX and stamina (the spec formula); the classic swing timer behaviour is unchanged. Damage types (slash, pierce, crush, chop) work against armour types, reach is in tiles, metals add damage.
- Tooltips show damage, types, speed, reach, material, the innate and the automatic proc. Procs show a short overhead word, a journal line and a quiet sound. No cooldown timers are shown.
- Braced Guard is retired (no pressed combat abilities). Old hotbar slots still load.

**Balance.** A seeded simulation runs 1,000 encounters per weapon in nine PvE and PvP scenarios (`tools/combat/weapon_sim.js`, report in `docs/combat/WEAPON_V1_1_SIMULATION.md`). Every weapon has a niche and none is dominant. Four heavy weapons and the repeating crossbow were tuned away from the spec numbers (`docs/combat/WEAPON_V1_1_BALANCE.md`). Light weapons are still weak against heavy armour; they live on roles such as poison, cheapness and low strength.

**Saves.** Save version 10. Nothing is renamed or deleted; a shield next to the now two-handed pickaxe moves to the pack; a copy of the old save is kept (`.prev9`). See `docs/combat/WEAPON_V1_1_MIGRATION.md`.

**Not in this build.** New weapon art: the 33 new weapons use the closest existing icon and sprite (`docs/combat/WEAPON_V1_1_ART.md`, no Ludo credits spent). The server stack still needs to adopt the procs in its own combat PR. Mounts for the lance's bonus do not exist yet.

### War mode: the combat stance (folded in from the v0.56 PR)

Owner decision (2026-11-28): you only attack from the combat stance, as in the classic game. Peace mode and war mode are back.

- **Peace mode** is how every session starts. The weapon is held low, the character stands and walks relaxed, and tapping or double-tapping a creature or person only selects it. Nothing you do in peace mode swings a weapon.
- **War mode** raises the weapon: the stance clip plays when standing (each family's ready pose today) and the armed walk when moving. In war mode Attack engages your target, the second tap on a selected creature attacks it (the classic double-click), and a creature that strikes you while you have no target becomes your target. Back to peace ends the attack and lowers the weapon.
- **Controls.** Desktop: **Tab** toggles war and peace (the classic key). Target cycling, which used Tab, moves to **Q**. **Space** (Attack) still works from peace: it takes the stance first, then engages. Phone: a **Peace / War** button above the hotbar, and the same button on the paperdoll. The status line shows "war mode", and your health frame gets a red edge.
- **Creatures and townsfolk** show their stance while they are engaged: human NPCs use the rig's ready pose, and a creature pack that ships a `ready` (or `stance`) clip and a `stancewalk` clip uses them while it fights. Packs without them keep idle and walk.
- **Art hooks.** When the armour batch delivers dedicated stance clips, the game picks them up by name: `<Family>_Stance` sheets for the player, a `stance` or `stancewalk` rig animation (`SF.GEAR.stanceAnim`, `SF.GEAR.stanceWalk`) for the layered renderer, and `stance`/`ready`/`stancewalk` in a bestiary layout. Until then it falls back to the current ready poses.
- **Not changed:** spells, skills, bandages and pet commands work in either mode. Swing timers, damage and the law rules are untouched (attacking an innocent still asks first). War mode is never saved, so the save format is unchanged and old saves load as they did.
- **Online:** see v0.67 (war mode in the online world). The server does not hold a war flag yet: that is the follow-up.
- Test: `tests/combat-smoke/warmode.js` (in `tests/combat-smoke/run.py`): peace taps never attack, Tab and the stance clip, the second tap engages in war mode, peace stops the swings, Attack from peace, auto-defend only in war mode, nothing saved, clip fallback.

## v0.60.1 — The Brigand's Rest ambush springs again

- **Fixed:** since the v0.57 terrain and Mynoc rebuild, Tobin's cart takes a line on the Mynoc–Vespar road that passes about 6 m from the ambush point. The bandits only rose when he came within 6 m of the point itself, so they lay hidden while he drove past and never struck (`tests/world-smoke/phase7.py` failed 6 checks). Now they rise when he comes within sight of the point *or* of any raider lying in wait, still only with a clear line of sight (`src/ambush.js`). The spot, the timing, the escort and the loot rules are unchanged.
- **Tests:** `tests/mynoc-smoke/playtest.py` plays the new-player route through Mynoc (see the test list).
- No save change.

## v0.60 — Precast spells stay held (classic precasting)

A spell you finish preparing now stays held, ready to throw, for **30 seconds** instead of 3, the way precasting worked in the classic game.

- **Fight while it is held.** Your armed attack keeps swinging on its own swing timer while a spell is held (preparing still stops your swings, as before). Taking a blow or walking does not break a held spell; only a preparation can be interrupted.
- **The combo.** Precast, land a weapon hit, then release the held spell at once: tap the target, or tap the spell's slot again to throw it at your selected target. There is no second cast delay and the release does not touch the swing timer.
- **Letting it go.** Esc lets a held (or preparing) spell go and does nothing else: the attack stays armed on the same target, a second Esc disarms as before. On a phone, tap the glowing held-spell button by the action buttons (it counts down the seconds left). Unreleased, the spell fades after 30 s.
- The bar under your character shows the seconds left on the held spell.

Not changed: preparation times, mana, reagents, fizzles, the 0.35 s recovery, targeting rules, NPC adventurers' casting, saves (a held spell was never saved). The server does not simulate spells yet, so this is the offline game; when spells move to the server they should keep the same 30 s hold (`SF.MAGERY.HOLD`).

Tests: new `tests/magery-smoke/precast.js` (swings while held on a steady timer, held through a blow and a step, release on the same tick as a swing, the next swing on schedule, Esc keeps the attack armed, held at 29 s and faded at 30 s) and a phone check of the held-spell button.

## v0.59 — Classic overhead chat (no chat window)

Talk the way Ultima Online did: there is no chat window. On a computer press **Enter**, type, press **Enter** to say it (**Escape** cancels); on a phone tap the small **Say** button. The line appears over your head for a few seconds (longer lines stay longer, up to 8 s), wrapped, stacked above your overhead name, and is seen by people within 18 tiles. While the input is open nothing you type moves you or triggers a hotkey, and taps on the world are ignored; the bar rides above the phone keyboard. A ghost can only moan. NPC barks use the same bubbles.

Offline you see your own lines. Online, the client sends `say` and the server cleans the text (control and direction-override characters out, one line, 100 characters), limits each character (3 at once, then one every 2 s, the same line twice within 5 s refused) and sends the line to the speaker and to every character in the realm within range. Range uses the characters' positions in the shared world (`world.actors`), falling back to `Gateway.setPosition`; a character with no known position is heard by nobody but its speaker. The game shows server lines over the character whose `characterId` matches (`chatHear`), yourself included.

Not changed: save format (nothing about chat is saved), gameplay, art. Enter does nothing while a panel, screen or popup is open, so other keyboard shortcuts keep their keys.

## v0.58 — Overhead names on everyone (Bestiary 2.0, priority 0)

Every visible actor now has its name over its head all the time, with nothing selected and no hover: you, townsfolk and merchants (with their trade, "Odile, banker"), guards, NPC adventurers, outlaws, creatures and wildlife (by species), your pets (their own name), summons and Wren.

- **Placed on the real sprite.** While each actor is drawn, the game measures the top of the pixels it actually put on screen (cached per sprite frame), so the name sits on a rat's back, over a person's head and above a troll or the Bellkeeper, whichever renderer drew them (bestiary sheets, layered humans, procedural beasts, future Ludo creatures). It follows the camera at all four zoom levels and keeps one readable size: 13 px on desktop, 12 px on phones, light text with a dark outline.
- **Colours from the real game state.** People use the law's notoriety: blue innocent, grey criminal, red murderer. Creatures are red-orange when they would attack you (or are fighting you or yours), grey when they leave you alone, orange for bosses; your pets, summons and hireling are green. Colour is never the only sign: "(criminal)", "(murderer)", "(tame)", "(summoned)" and "(hireling)" are written out.
- **Crowds stay readable.** Names that would overlap step upwards in a fixed order (the actor you selected, you, whoever is attacking you, then the nearest), the same way every frame. Health bars sit under the name when a creature, pet or ally is hurt or selected; the attack "!" and speech sit above it.
- **No reveals.** Only actors the renderer drew this frame can have a name, so hidden and invisible actors, and anything off screen or on another level, show nothing. While you hide your own name stays, dimmed and marked "(hidden)". A ghost still sees only its own name (as before). Corpses keep their old rule.
- **Menu → Names: on / off.** On by default; off returns to the old rule (the selected actor and people within a few steps). Saved with the other settings.

Not changed: no gameplay, AI, item, art or save-format change; old saves load unchanged. Online, other players (v0.47 shared movement) get names the same way: measured height, blue (the server has no law yet), cleaned with `NAMEPLATE.clean`, and still shown with Names off. New test `tests/nameplate-smoke/run.py` (in CI).

## v0.57 — New terrain and trees across the whole world

- **Ground:** every terrain type outside the towns now draws with new hand-painted textures made with Ludo: meadow grass, forest floor (under and around woods), marsh, dirt paths, old stone roads, beach sand, shallow and deep water, upland rock and cave floor. Each texture spreads over 4×4 tiles, so the repeat doesn't show.
- **Transitions:** where two terrains meet, the higher one reaches into its neighbour through a ragged edge with a soft lip (foam along the water, a dark edge on land), and stair-stepped coasts and paths read as diagonals. The old hard diamond steps and the sand-only shoreline are gone.
- **Cliffs:** the grey blocks are now rock faces rendered in Blender with a Ludo rock texture, one piece per neighbour shape, so cliffs join without seams.
- **Trees:** 11 new tree sprites rendered in Blender and painted over by Ludo (two oaks, two Scots pines, summer and autumn birch, beech, spruce, willow, alder and a dead snag), with new stumps. Each region has its own mix: oak and beech in the woods and the Southern Reach, pines around Pinewatch, spruce with the Mynoc kit's larch and rowan on the Northern Ridge and in Moonglen, willow, alder and snags in Ashfen and the fens.
- **Unchanged:** the map, walkability, gathering, the Mynoc town kit (its own ground wins inside the town) and saves. `?terrain=old` shows the previous ground for comparison.
- **Phone:** the world kit adds about 1 MB of atlases to the build; drawing at 4× CPU slowdown on a phone screen costs 5–20 % more than before (woods are the heaviest). Transition tiles are composed once and cached (at most 1000).
- Art and tools: `tools/envkit/world_ground.py`, `tools/envkit/world_blender.py`, `assets/art/envkit/world-v1/` (atlases, manifest, Ludo picks, `ludo/LEDGER.json` with every job: 20.5 credits). Code: `src/envkit-world.js`, art `src/envkit-art-world.js` (generated). Docs: `docs/art/ENVKIT_WORLD_V1.md`.

## v0.55 — Mynoc rebuilt: the first art-directed town

Numbered v0.55 because the numbers below it were taken or reserved when it was claimed (server stack, merchant ambushes, Living World 7.2, the orc pilot). Plan and the table of 18 establishments: `docs/design/mynoc-v2-plan.md`.

- **Mynoc is Shardfall's Minoc, rebuilt in place.** Same name, zone id, shrine tile, mine, roads, moongate links and NPC names, so saves, runes and quests keep working. The town grew from 4 shop buildings and 4 cottages to 18 establishments and 9 homes, laid out from its routes: the South Road past the caravan camp, the Milepost and the Petition House into Charter Square (Counting House, Charter Hall and its noticeboard, the founders' monument, the well); the Ore Road from the mine mouth past the mining camp, the Weigh House scale and Redbell Forge's yard; Lamp Lane, the miners' foot route below Hammerback Ridge (Deepdelvers' Hall, Wick & Wedge, the Copper Kettle, the Cleaver Block, cottages up the slope round exposed bedrock); quiet Fiddle Street (Beam & Measure, the Hollow Fiddle, the Iron Oath's fenced yard); Rivet Row on the Vespar road (Rivet House, Cog & Pin, the Quiet Ward, Bridle Yard); Barkvat Yard downstream.
- **Every building can be entered**, with the roof cutaway; each interior is furnished on the customer and the work side. The forge, weigh house, stable and tannery have open fronts. Pictorial trade signs hang by every door, and signposts stand at the junctions of the three designed walks.
- **The town is data** (`src/mynoc.js`, `MYNOC_PLAN`), so the plan image, the tests and the people code read the same table, and later towns can follow the pattern. Named anchors (`ANN.anchors`) and building roles are the contract with the town-life code.
- **The world is unchanged outside Mynoc.** Mynoc's rigid block grew (`[486,186,664,344]`) with its v0.23 move pinned, so every other town is tile for tile the same and the walking times between towns are unchanged (fork → Mynoc 90 s, Mynoc → Vespar 104 s, forge → first ore face 20 s). No save format change: a save standing where the rebuild put something solid is moved to free ground on load.
- The props are procedural placeholders in the kit's palette until the mining environment kit (#74) replaces them by id; the residents and their routines come from the people work.
- Tests: new `tests/mynoc-smoke/run.py` (CI); `tests/anniabreen-smoke` walks the new streets; the town fixture in `tests/world-smoke/towns_v022.json` records the new Mynoc (other towns unchanged).
- `tests/rules.test.js` — deterministic rules tests: `node tests/rules.test.js Shardfall_v0.113.html`
- `tests/equipment.test.js` — equipment rules tests (slots, layering, carrying capacity, Mithril, exceptional, two-handed, requirements, encumbrance, crafting variants, durability, repair risk, atomic rollback, split/merge, death, migration): `node tests/equipment.test.js Shardfall_v0.113.html`
- `tests/equipment-smoke/run.py` — paper doll in Chrome (C key, double-click, mouse and touch drag, drop validation, two-handed, context menu, tooltips and comparison, search/sort/filter, split/merge, 600 stacks, encumbrance and recovery, region mitigation, broken armor, meditation, window drag, Armor crafting, vendors, save/reload, v6 → v7 migration, phone): `python3 tests/equipment-smoke/run.py Shardfall_v0.113.html`
- `tests/creation.test.js` — character creation rules (every template, budgets, duplicates and aliases, names, appearance, kits, towns): `node tests/creation.test.js Shardfall_v0.113.html`
- `tests/stats.test.js` — attribute locks and the stat gains (raise / hold / lower, the 225 cap transfer from a Lower stat, the natural store): `node tests/stats.test.js Shardfall_v0.113.html`
- `tests/creation-smoke/run.py` — the creator in Chrome on desktop and three phone sizes, every template and town, first fights, casting, mining and smithing, natural gains, Continue, Replace, old v7 saves: `python3 tests/creation-smoke/run.py Shardfall_v0.113.html`
- `tests/magery.test.js` — Magery rules tests: `node tests/magery.test.js Shardfall_v0.113.html`
- `tests/combat.test.js` — combat and First Aid rules tests: `node tests/combat.test.js Shardfall_v0.113.html`
- `tests/magery-smoke/run.py` — in-browser Magery scenarios, including classic precasting (`precast.js`: a spell held 30 s while the weapon keeps swinging, release right after a hit, Esc lets only the spell go, the phone's held-spell button) (Playwright + Chrome): `python3 tests/magery-smoke/run.py Shardfall_v0.113.html`
- `tests/combat-smoke/run.py` — in-browser combat, archery, First Aid, war mode, reload, old-save and phone play-test scenarios: `python3 tests/combat-smoke/run.py Shardfall_v0.113.html` (screenshots in `$COMBAT_SHOTS`, default `/tmp/combat-shots`)
- `tests/backpack-smoke/run.py` — in-browser backpack checks (saved character, three sorts, desktop hover, phone tap, actions after sorting): `python3 tests/backpack-smoke/run.py Shardfall_v0.113.html`
- `tests/backpack-smoke/panels.py` — the seven v1.0.1 icons everywhere items are listed (backpack tile, tooltip and tap card, Character, vendor buy and sell, loot, bank, crafting rows and inputs), weapon profiles unchanged, the wick still lights the Shore Beacon; desktop and two landscape phones: `python3 tests/backpack-smoke/panels.py Shardfall_v0.113.html`
- `tests/backpack-smoke/icons.py` — backpack icon checks (all 161 ids resolve, slot / tooltip / tap card use the same tile, stack counts readable after every sort, desktop and two landscape phones): `python3 tests/backpack-smoke/icons.py Shardfall_v0.113.html`
- `tests/ui-smoke/run.py` — the v0.29 inventory and target-frame checks in Chrome (no grid movement or scroll jump at the bottom of a 300-stack pack, 300 ms tooltip on screen, popup lines and actions, compare, equip, split, drop confirmation, Escape and outside taps, rapid inspection, listener count; frame hidden by default, size and position, 44 px close, pass-through body, monster / NPC / deposit / tree / corpse / ally, retention with hysteresis, despawn, kill, removed resource, travel, closing during combat, no idle rebuilds, save and reload; two landscape phones): `python3 tests/ui-smoke/run.py Shardfall_v0.113.html [chrome] [screenshot-dir]`
- `tests/ambience-smoke/run.py` — generated ambience and moods: beds by place and hour, moods, danger layer, volume sliders (Playwright): `python3 tests/ambience-smoke/run.py "$PWD/Shardfall_v0.113.html"`
- `tests/sfx-smoke/run.py` — browser checks for sound, music, doors and footsteps (Playwright + Chrome; serves the web build on a local port): `python3 tests/sfx-smoke/run.py "$PWD/Shardfall_v0.113.html"`
- `tests/anniabreen-smoke/run.py` — Anniabreen walk-through (Playwright + Chrome): a scripted walker drives the joystick through the real update loop and times the routes; mine/smelt/bank, ferries, boats, moongates, doors, touch and mouse over a bridge, reload, save migration, phone map: `python3 tests/anniabreen-smoke/run.py Shardfall_v0.113.html [--shots DIR]`
- `tests/bestiary-smoke/run.py` — bestiary checks for all 17 sheets, layout creatures by their own columns (geometry of every cell: alpha, no spill, feet on the pivot, real movement; sheets load and draw pixel-exact; 8 facings; walk / wind-up / impact / recover against the player; deer and hares fleeing and striking as pets; fallback to procedural art while a sheet decodes; a phone draw-cost check at 4x CPU slowdown; preview screenshots when the pack is extracted): `python3 tests/bestiary-smoke/run.py Shardfall_v0.113.html [chrome] [screenshot-dir]`
- `tests/inventory.test.js` — inventory conservation regressions (quantities, same-container moves, staged drops, audit and repair of duplicates): `node tests/inventory.test.js Shardfall_v0.113.html`
- `tests/stability-smoke/run.py` — save and reload in Chrome, phone and desktop: dropped piles, opened chests, spell preparation, poison, death, units conserved; damaged, truncated, future and broken saves, restore and export, two tabs, full storage: `python3 tests/stability-smoke/run.py Shardfall_v0.113.html`
- `tests/stability-smoke/durability.py` — v0.33.1 save durability in Chrome: creating a character while storage refuses writes or is blocked (the Not saved notice, Export, Retry; a replaced save is never lost), stale tabs never recreating a character deleted, replaced or cleared in another tab (also with a missed storage event), pets told to Stay waiting where they were left through a reload with their actor id, owner and loyalty, and older saves migrating: `python3 tests/stability-smoke/durability.py Shardfall_v0.113.html`
- `tests/check-build.py` — every script compiles, the committed build equals `./build.sh` output, audio, music and art manifests are complete: `python3 tests/check-build.py Shardfall_v0.113.html`
- `tests/soak/run.py` — long-duration world simulation (default 3 game days, save and reload half way): step and draw times, heap, actors, path queue, logs, audio caches, errors and failed asset requests: `python3 tests/soak/run.py Shardfall_v0.113.html [--days 3]`. CI runs one game day on every push (blocking on errors and growth; times are diagnostics in the uploaded report). Since v0.43 also the long-running world checks: no species dies out or explodes, gold does not run away, no adventurer stuck, nobody dead past their time, bounded law records and events, remains through the reload.
- `tests/persist.test.js` — Living World phase 6 pure rules: tier radii, hysteresis and B-tier staggering; the saved creature rows (format, round trip, every kind of bad row dropped, never a duplicate): `node tests/persist.test.js Shardfall_v0.113.html`
- `tests/adventurers.test.js` — Living World phase 5 step 3 pure rules: the adventurer roster and archetypes on the real skill registry, what to do next, which creature, which spell, what to buy, the resurrection policies: `node tests/adventurers.test.js Shardfall_v0.113.html`
- `tests/npcdeath.test.js` — Living World phase 5 step 4 pure rules: who comes back and when, the purse, saved bodies (no duplicates, unknown owners or items, expired bodies), the outlaws' archetypes, whom a cutthroat preys on and which body a thief robs: `node tests/npcdeath.test.js Shardfall_v0.113.html`
- `tests/ambush.test.js` — Living World phase 7 step 1 pure rules: the ambush point (nearest the camp, never inside a town's jurisdiction), when a camp raids, when the party calls it off, when the merchant abandons his cart, how the plunder is shared, the saved raid state (unknown members, duplicates, bad items, a lost carrier's goods kept): `node tests/ambush.test.js Shardfall_v0.113.html`
- `tests/perf/phone.py` — phone performance profile (phone screens at pixel ratio 3, CPU slowed 4× and 6×, Quay and Vespar, noon and night, tiers on and off): step, draw, frame rate, actors per tier, heap. A measurement, not a CI check: `python3 tests/perf/phone.py Shardfall_v0.113.html [--quick]`
- `tests/world.test.js` — world simulation core tests: `node tests/world.test.js Shardfall_v0.113.html`
- `tests/world-smoke/run.py` — Living World checks in the built game: phase 1 (actor ids, controllers, shared damage, death once, bounded events, save/load identity, v4 → v5 migration, seeded determinism), then `phase2.py` (clock, light, travel graph, journeys by road, boat, moongate and stairs, doors, stuck recovery, search budget, live step rate, developer panel) and `expansion.py` (towns unchanged tile for tile, sites and camps, causeway and islands, long journeys, v0.22 → v0.23 save migration) and `phase3.py` (species profiles and factions, regional populations, predator and prey, creature-against-creature fights, timid wildlife, perception at night and in hiding, graveyards rising at night, persistent camps through a reload, packs, pursuit limits, camp patrols, the spatial index, and a seeded three-day run) and `phase5.py` (fighting profiles, creatures targeting townsfolk only outside protected ground, guards stepping in and returning to patrol, knock-down once and getting up, your blows reach townsfolk, health and knock-downs through a reload, a seeded day of fights) and `phase5_law.py` (notoriety, the two-press warning, unlawful aggression and the criminal flag, witnesses, guards fighting you and letting you go, self-defence, theft, refusals, murder reports and red, a murderer attacked on sight, a reload, creatures are no crime, the ghost report) and `phase4.py` (homes, workplaces and schedules, a full accelerated day, shop hours, miners on real rock faces, guard patrols and the night watch, the travelling merchant, fear of creatures, crowds spreading out, resuming the day after a reload) and `phase5_adv.py` (NPC adventurers: the roster, hunting, First Aid and draughts, NPC Magery and its interruption, flight, town errands, death, the ghost and the body reclaimed with nothing duplicated, a lost body re-kitted, the law, save and reload, older saves, the replace and none policies, `?adv=off`, tiers) and `phase5_death.py` (NPC death: once, a body with real items and a purse, murder reports, looting crimes with Take and Take all, the return home unseen, the 'none' policy, the dead and their bodies through a reload, older saves; the outlaws: the cutthroat's prey and murders, the cutpurse's robbery, guards against grey and red outlaws, adventurers fighting back, lawful attacks on outlaws, preying on you and the murder report, `?crim=off`, a long run with tiers on) and `phase6.py` (simulation tiers by distance and screen size, busy and fixed actors, distant creatures holding, townsfolk following their day out of range, no duplicate or lost actor across the world, the population through a reload with ids, packs and camps, bad save rows dropped, older saves, cost with and without tiers; phases 3–5 run with `?tiers=off`) and `phase6b.py` (creature remains through a reload with the same loot, carving state and time left, bad rows dropped, older saves; the merchant's cargo saved, on his body and sold on arrival; the phone back-buffer budget at pixel ratios 2 and 3, `?bb=full`, the desktop unchanged) and `leash.py` (v0.43.1: a creature heading home turns and fights when attacked, hit or miss; it heals only when nobody is fighting it; it walks home slower than you walk; it gets round trees; a fleeing, wounded hound chased at a walk dies) and `phase7.py` (merchant ambushes: Brigand's Rest and the ambush point outside both jurisdictions, Hale beside Tobin all the way and Tobin waiting for him, raids only when the cart sets out and never too early or too few, the party hidden in wait and rising on Tobin, Hale fighting, the cart abandoned and carried off with the same uids, the goods through a save and reload and in a killed raider's remains, Tobin going back for goods left on the road, adventurers answering the cry, a raid far from the player with tiers on, older and broken saves, `?amb=off`): `python3 tests/world-smoke/run.py Shardfall_v0.113.html`
- `tests/skills.test.js` — the skill system (registry, migration, gains, stats, creation, trainers, per-skill rules, every skill's road to 100.0; also runs `skills-gain.test.js` and `skills-mech.test.js`): `node tests/skills.test.js Shardfall_v0.113.html`
- `tests/skills-smoke/run.py` — skills in Chrome: creation, the Skills page, trainers, stat gain, a real v0.28.1 save migrating (required: the v0.28.1 build is read from the pinned commit `b362b46b440634b797b49f65d8ec07ca1acbede7`, fetched when missing; without it the check fails, it never skips), 30 skill scenarios (`scenarios.js`): `python3 tests/skills-smoke/run.py Shardfall_v0.113.html [chrome] [Shardfall_v0.28.1.html]`
- `tests/gear.test.js` — equipment appearance and rig tests (every item and weapon resolves, independent material channels, studs, blade/handle, two-handed off hand in all 29 animations × 8 directions, helmet hair, corpse snapshots, NPC presets, clip mapping): `node tests/gear.test.js Shardfall_v0.113.html`
- `tests/gear-smoke/run.py` — the layered renderer in Chrome (flag off leaves the previous renderer untouched; seven armor sets on both bodies through the real equip command; immediate doll and world updates; 8 directions × idle, walk, run, attack, casting; death, corpse and reload; persistence; NPCs, Wren and 70 actors with timings; backpack icons; phone): `python3 tests/gear-smoke/run.py Shardfall_v0.113.html [chrome] [--shots DIR]` (contact sheets and screenshots in `$GEAR_SHOTS`, default `/tmp/gear-shots`)
- `tests/wardrobe.test.js` — the NPC wardrobe (data validation, determinism, regional uniforms, real equipment untouched, every piece resolves in SF.GEAR): `node tests/wardrobe.test.js Shardfall_v0.113.html`
- `tests/server/` — server suites (`npm run test:unit` needs nothing; `npm run test:server` needs `server/dev/docker-compose.yml`): protocol, rules adapter and crypto units; accounts and sessions (register, email verification, login, logout, reset, expired / revoked sessions, CSRF, origins, rate limits, Google/Apple plumbing, export, deletion); characters (server-side validation, starter kit, forged values, names and slots under concurrency, ownership, delete / restore / purge); realtime (authenticated upgrade, two accounts' presence, takeover, reconnect, limits, refusing client-authoritative messages).
- `tests/e2e/online_flow.py` — two accounts in Chrome (desktop and an iPhone-sized touch browser): register, confirm by email, create with the creator, meet in the lobby, sign out; the offline save is byte-identical afterwards: `python3 tests/e2e/online_flow.py`
- `tests/e2e/network_flow.py` — a desktop and a phone player against the real stack, the phone behind a bad network (a proxy in the script: 100/200/400 ms latency, a silent network switch, offline/online, short and long background): correct resume, each player seen once, a gold drop applied exactly once: `python3 tests/e2e/network_flow.py` (`E2E_WEBKIT=1` for the iPhone 13 profile in WebKit)
- `tests/ui-shell-smoke/run.py` — menu, Character, Grid and Classic backpack, equip flow, mouse and touch, old saves, scale, Escape order; `tests/keys-smoke/run.py` — default keys, your own bindings, conflicts, reserved keys, no firing while typing: `python3 tests/<dir>/run.py Shardfall_v0.113.html`.
- `tests/e2e/live_world.ts` — the built game against the real server `World` in Chrome (no database): keepers in view, the shop and bank panels with the real buttons, desktop and phone (`--phone`, `--shots DIR`). A developer harness, not in CI; needs Node Playwright: `NODE_PATH=… tsx tests/e2e/live_world.ts`
- `tests/gm-smoke/run.py` — Game Master in Chrome, desktop and phone: a wrong password refused, a test hash accepted, the shipped hash is a hash; every creature, role and item in the menu, armor by family; spawning mobs and NPCs and removing them; a whole valorite platemail set; 100 bandages by search; all skills to 100 and one to any value; stats within the cap; god mode, unseen, heal, gold, teleport; the save holds no GM flags and reloads: `python3 tests/gm-smoke/run.py Shardfall_v0.113.html [chrome] [--shots DIR]`
- `tests/server/gm.test.ts`, `tests/server/unit/gm.test.ts` — Game Master on the server: hashing and config, sign-in needs a session and the password (CSRF, audit, never logged), the allow-list, rate limit, elevation ending with the session, GM tools and a player refused.
- `tests/market-accounting.test.js` — the market's restock draws on the town's stores by what it makes, at any cadence (SF-QA-001), and an NPC's order changes the shelf and purse by exactly what it sold (SF-QA-002): `node tests/market-accounting.test.js Shardfall_v0.108.html`

## v0.53 — Camp patrols on the roads (Living World phase 7, step 2)

Built on v0.46 (merchant ambushes, #66). Numbered v0.53 because the open server PRs hold v0.47–v0.52 and v0.54 is claimed by the orc art pilot. Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

- **Orc patrols walk the roads.** Kragmaw Camp's patrols used to go 45 m down their trail and turn round. Now two or three orcs walk down to the nearest road, follow it for about 120 m (a waypoint every 22 m), look around and walk the road back. They never step into a town's jurisdiction or into water. Whatever they meet on the way (an adventurer, a traveller, wildlife, you) they fight with their usual decisions, and the survivors go back to the camp.
- **The dead walk at night.** After dark, pairs of skeletons from the Ashen Barrows walk the road towards Southwatch (stopping outside its jurisdiction) and turn back for their graves at dawn. By day they stay put.
- **Wolves go hunting.** Greywolf Den's pack travels to real hunting grounds, the places 60–160 m away where deer, hares and boar live, preferring the best stocked. They hunt there (a pack on any other trip does not), then go home.
- **Fights far away are settled, not stepped.** A fight between creatures only, everyone in it more than about 120 m from you (tier B), is settled at once from their own accuracy, defence, damage, armour, speed and retreat rules. The dead leave a body with its killer, camps and spawners count them, and a predator that won feeds. Nothing with you, a pet, Wren, a townsperson, an adventurer, a raid or a quest creature in it is settled this way, and nothing near enough to see. Raids (v0.46) still play out step by step.
- **Fix found on the way.** A patrol that broke off to fight measured its chase from the camp, so out on the road it gave up at once; it now fights from where it stands, and so do pack members out on a trip joining their leader's hunt.
- **Creatures no longer wedge themselves against trees.** Paths were smoothed straight through tree and rock trunks, so a creature could aim through a trunk and get stuck beside it (an orc patrol leaving Kragmaw wedged between a tree and the palisade). Paths now go round trunks.
- **Saves:** patrols are not saved. A reload ends a patrol in progress and its members walk home, like a raid. No save format change; older saves load.
- Not in this step: NPC healing and recovery, a shop economy that responds to trade and raids, dungeon expeditions (the next steps of phase 7).
- Tests: `tests/patrols.test.js` (rules), `tests/world-smoke/phase7b.py` (Chrome). `?patrol=off` brings back the phase 3 sorties and steps every fight.

## v0.52.1 — No more standing about at home, a path queue that never starves (fix)

**Found by the soak check again.** After v0.43.2 the stuck check still failed now and then on GitHub (on main and on #76). The soak's printout showed something new: the ones it named were not in the wild at all. Two adventurers stood in Mynoc's square in hunt mode, and an outlaw stood in its camp in return mode, for over two game hours.

- **Giving up the hunt at home rests in town.** If every hunting ground it tries fails to path, or an outlaw's camp has no game, it used to head "home". But it was already home, so it switched to town at once, and its next thought sent it hunting again. It flipped between hunt, return and town on the same spot. The stuck watchdog (town resets it) and the travel fallback (only for failed journeys) never looked there. Now it rests in town for five minutes and walks to its market spot (`advGiveUp`, `src/adventurers.js`).
- **Far from home, it heads home first, by the roads.** One run named an adventurer standing in Mynoc's square in hunt mode while its home was Brackenwold. Hunting grounds are picked within 180 m of home, so from 650 m away the short search meant to fail fast on an unreachable ground failed on every one. The stuck watchdog sent it home, but its next thought chose "hunt" again. Now an adventurer more than 240 m from home goes home first, and a trip that long follows the travel graph leg by leg, not one direct search that always ran out of time (`advFar`, `src/adventurers.js`).
- **Badly hurt in town, it rests before going back for its body.** A just-risen adventurer (25% health) used to walk straight back to whatever killed it, run, come back and run again, without end. In town it now rests to 90% first. Answering a merchant's cry on the road (v0.46) still works: a ground it already stands on is worked out before it heads home.
- **The town reaches past its inn.** Moonglen's inn stands 51 m from the square, beyond the 40 m "in town" radius. An adventurer walking there for the night left town at 40 m, was sent home, came back inside and shuffled on that line for game hours. A town now counts at least as far as its inn (`advInTown`).
- **Outlaws stop looping on what they can't reach.** An outlaw that sees a creature it can't walk to (a wisp in the ash, a smuggler behind a fence) now ignores it for longer each time it gives up (1, 4, 16, then 30 minutes), and an outlaw cornered at its guardless camp fights back. Raiders hide the moment they reach the ambush point, and two smoke races are fixed (`src/adventurers.js`, `src/ambush.js`).
- **Path searches nobody waits for are dropped.** A search stayed in the path queue after its walker gave up, picked a new goal or was removed. Those orphans used up the queue's budget, and the searches that mattered timed out. That is why every hunting ground failed from town late in a long run. The queue now drops a search whose walker no longer waits for it (`navTick`, `src/living.js`).
- **Test timing.** The sound smoke waits for the loot panel and for each kill instead of fixed pauses, so "opening the corpse rummages; Take All gives one coin cue" no longer races a slow runner (`tests/sfx-smoke/run.py`) Its mute check also waits for the voices to stop, rather than a fixed 250 ms. The creation smoke's "a new Swordsman kills a rat and bandages himself" now waits out the whole 15 s self-bandage and looks for the heal; at 9 s it only saw the slow natural regen, so one stray hit failed it (`tests/creation-smoke/run.py`). The soak's printout adds each one's town and rest timer.

Tests: check-build, all 15 rules suites, sound smoke (48/48), creation smoke, the adventurer, death, law, phase 5 and 6 and leash world smokes, and 1-day soaks pass (the last one on the final v0.46.1 build, after merging v0.46's merchant ambushes; the ambush rules suite and world smoke pass too). The adventurer smoke's body check now accepts bandages or draughts bought back while resting in town.

## v0.62 — Bestiary 2.0 art: Ludo creatures, rendered in Blender (pack v1.3.0)

Owner decision (2026-11-28): Ludo creatures replace the bestiary v1 art. This build embeds the first batches, made with the orc pipeline (`tools/art-pipeline/make_creature.py`, one command per creature).

- **Pack v1.3.0** (`assets/bestiary/v1.3.0/`): one sheet and one greyscale R mask per creature, each with its own layout (idle, walk, attack, hit, death in 8 directions) and colour variants. Creatures get no armour.
  - Replace the old art under the same ids: dire_wolf, lizardman, troll, ettin, lich_lord, deer, boar.
  - New sheets (ids ready for gameplay to wire up): rat, skeleton, bear, zombie, ratman, ogre, cougar, horse, cow, sheep, mummy, wraith, headless_one, cyclops, daemon, goat (the boar attack was re-rolled with Ludo's "Forward Gore" clip).
- **Quadrupeds** have no walk or death in Ludo's library, so `tools/art-pipeline/blender/quadruped_keys.py` keys a lateral-sequence walk and a tip-over death in Blender from the rig map found by `tools/art-pipeline/quadruped_rig_map.py`.
- **Humanoids** reuse the orc's Ludo clips by bone name (no new clips bought).
- `tools/embed_bestiary.py` now merges v1.3.0 too; deer and boar take over the v1.1.0-draft01 ones through `replaces`.
- Ledger of every Ludo job and credit: `docs/art/bestiary2/ludo_ledger.tsv`; per-creature render reports: `docs/art/bestiary2/runs/<id>/SUMMARY.txt`. Source GLBs and clips are under `assets/art/ludo/<creature>/v1.0.0/`.
- The hare (six-legged rig, needs a hop gait), winged creatures, spiders and serpents are not done yet.

## v0.52 — Server Trainers v1: lessons from the townsfolk, on the server (alpha)

- **Teachers online.** Master Vey, the healers, the scholars and the stablehand keep their posts in the online world beside the bankers and shopkeepers (34 counters in all, 10 of them teachers). Tap one beside you to open the same lesson panel as offline; shopkeepers who teach (the smiths, bowyers, apothecary, provisioners and others) offer the Lessons tab beside Buy and Sell.
- **The offline rules, decided by the server.** Up to 30.0 in a skill at one gold for each tenth of a point, a lighter purse buys a shorter lesson, never past the 700 total, never a skill on Hold or Lower. A client only names the skill; the server takes the gold and raises the skill, and both are saved.
- **Keepers stand at their workplace.** Townsfolk with a daily life now keep their online post where they work instead of at home, which also moves five v0.51 shopkeepers from their houses to their counters.
- Not online yet: repairs, crafting, trading between players, using items, magic. Protocol v7. Offline play is unchanged. Docs: `docs/server/TRAINERS.md`.

## v0.51 — Server Economy v1: banks and shops on the server (alpha)

- **Shopkeepers and bankers online.** The game's own bankers and shopkeepers keep their posts in the online world — Odile and Gus at the Quay, Harl the smith, the Mynoc, Vespar, Brackenwold and Moonglen counters, the camp strongbox and the fence: 24 counters in all. Tap one beside you to open the same bank or shop panel as offline.
- **Buy and sell at the posted prices.** Each shop sells its own stock at the build's price list; any shop buys what is tradeable at 40 % of its price (never gold or starter gear). The server keeps every coin: a client never sends a price or an amount of gold.
- **One bank account at every bank.** Deposit an item, all your gold or a worn piece, and withdraw within your carrying capacity — at any bank. The bank is saved by the server.
- Not online yet: trading between players, crafting, repairing, lessons from trainers, using items. Protocol v6. Offline play is unchanged. Docs: `docs/server/ECONOMY.md`.

## v0.50 — Server Items v1: loot, bodies and your backpack on the server (alpha)

- **Loot online.** Creatures you kill leave remains with their own loot; tap them beside you and take what you want. Drop things and they make a pile at your feet.
- **Your items are the server's.** Backpack, equipment and bank are held and saved by the server, and every equip, drop, take, split and merge goes through the game's own item rules. Press B for the backpack and C for the paper doll, or use Bag and Gear in the online bar.
- **Dying costs something.** Away from protected roads your tradeable belongings stay on your body for 12 minutes; only you can take them back online.
- **Wear and arrows.** Weapons, armour and shields wear in fights and can break; bows need arrows, one per shot.
- Not online yet: banker, vendors, crafting, repairing, using items, skinning, trading. Protocol v5. Offline play is unchanged. Docs: `docs/server/ITEMS.md`.

## v0.49 — Server Combat v1: every blow decided by the server (alpha)

- **Fight online.** Tap a creature and press Attack (or Space): the server swings on your weapon's timer when it is in reach and sight, and the creature fights back with its own wind-up, strike and recovery. Hit chance, damage, armour, shield parries and creature armour are the game's own rules.
- **Death and resurrection.** At 0 health you are a ghost; creatures leave you be. Walk to a shrine to be restored, or return to your bound shrine after 12 seconds. Online your belongings stay with you until items are server-owned.
- **You learn as you fight.** Weapon skill, Tactics, Anatomy and Parrying rise by the game's rules, stats with them, and the server saves your health, skills and stats.
- Not online yet: loot and items, item wear, arrows (bows are refused), magic, PvP. Protocol v4. Offline play is unchanged. Docs: `docs/server/COMBAT.md`.

## v0.48 — Server Creatures v1: the wildlife lives on the server (alpha)

- **Online, the creatures are the server's.** One population for everyone in the realm, from the game's own 417 spawners: deer and hares grazing, boars and bears on their ground, hound and wolf packs at dusk, the dead rising in graveyards at night — on one shared time of day.
- **They see you.** Herds bolt when you come close; hostile and territorial creatures stalk you to striking distance and give up at their limits. Towns and roads (protected ground) stay safe.
- **No attacks yet.** Combat is the next server phase; until then creatures can follow you but not hurt you, and the online screens say so.
- Protocol v3 (creatures in `actor.enter`, the world clock in the welcome). Offline play, saves, rules, balance and art are unchanged. Server, data export and tests: `docs/server/CREATURES.md`.

## v0.47 — Server Movement v1: walking together (alpha)

- **Play Online now enters the world.** The game's own renderer, the real Anniabreen map, and other online players walking around you.
- **Walking is server-authoritative.** Your device sends only intents (direction, push, sprint); the server moves everyone with the game's own speeds, stamina and collision, and the client predicts and reconciles so it feels instant. A client cannot teleport, speed up or walk through walls.
- **Interest management:** you receive the players within 40 tiles. **Positions persist** across reconnects, sign-outs and server restarts.
- Still not online: creatures, NPCs, combat, gathering, crafting, items and trading. Offline play and saves are unchanged (the online world never writes the offline save).
- Server, tests and load test: `docs/server/MOVEMENT.md`. No gameplay, balance, skill, stat or art changes offline.

## v0.46 — Merchant ambushes (Living World phase 7, step 1)

The first emergent encounter (master spec §22 "caravan attack"). Numbered v0.46 because the open server PRs have taken v0.40–v0.44 (#57, #58, #60, #62). Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

- **Brigand's Rest**, a new bandit camp in the rocks above the Mynoc–Vespar cart road, outside both towns' jurisdiction. Its bandits watch the road instead of sending scouts.
- **Raids.** When Tobin sets out with a full cart, the camp may send two or three of its bandits down to the road ahead of him (at most one raid every 15–25 minutes, never from a cleared camp). They hide at the ambush point and rise when he is on top of them. Tobin freezes for a moment, then runs and cries for help. Badly hurt, he abandons the cart to save his life. The raiders pick up the goods (the same items) and carry them back to the camp; if he dies, they rob his body. Kill a raider and what it carried lies in its remains.
- **Hale, the caravan guard**, walks beside Tobin on every leg and fights anyone who attacks him, wherever they are on the road. Tobin waits for him before setting out, and goes alone when Hale is dead. Hale dies and comes back like any guard.
- **The aftermath.** Adventurers close enough hear the cry and come. You can join in, ignore it or pick over what is left. Once the raiders are gone, Tobin goes back for any goods still lying on the road.
- **Nothing is faked.** A raid far from you plays out step by step exactly as it would beside you; no fight is resolved by dice.
- **Saves:** what the raiders carry (real uids), the counters and when the next raid may come are saved (`life.amb`, additive). A raid in progress is called off by a reload and the raiders walk home with whatever they have. Older saves load. No save version bump.
- Not in this step: camp patrols reaching the roads, NPC healing beyond today's regeneration and bandages, shop stock that responds to trade, dungeon expeditions (the next steps of phase 7).
- Tests: `tests/ambush.test.js` (rules), `tests/world-smoke/phase7.py` (Chrome); `expansion.py` now counts nine camps. `?amb=off` leaves out the raids and Hale.

## v0.45 — The orc, rebuilt from a 3D model (creature art pilot)

The first creature made the new way. Owner decision: Ludo creatures replace the bestiary v1 art one at a time. Each one is a Ludo model with Ludo animation clips, cleaned up and rendered in Blender in all 8 directions. Creatures get no layered armour; colour variants give them variety. Only player characters and human NPCs wear layered equipment.

- **The orc** (`assets/bestiary/v1.2.0/`, replaces the v1.0.0 orc) now has 33 frames per direction instead of 5:
  - idle (4 frames);
  - a walk locked to the distance it moves (8 frames, one cycle every 1.07 tiles, so the feet don't slide at any speed);
  - a right-handed diagonal cleaver slash (8 frames; the blade lands on the contact frame when the hit resolves);
  - a hit flinch (5 frames);
  - a death fall (8 frames), whose last frame stays on the ground as the corpse.
- **Colour variants:** each orc is olive, ash, rust or moss. Only its skin (the R mask) is recoloured, keeping the shading; the cleaver and leather stay the same.
- **Per-creature layouts in the game** (`src/game.js`, `tools/embed_bestiary.py`):
  - a creature in a v1.2.0+ pack brings its own columns and animations, and may replace an earlier pack's creature (`replaces`);
  - creatures without a layout (the other 16) draw exactly as before.
- **Clips:**
  - idle, attack, hit and death are Ludo clips bought for this orc (2.5 credits; job ids are in `assets/art/ludo/orc-clips/v1.0.0/manifest.json`);
  - the walk is the one that came free with the orc model. The bought walk clip never closes its loop and slides its feet (`docs/art/orc-pilot/walk_ludo.json`).
- **Blender pipeline fixes found on the way** (`tools/art-pipeline/`, `tools/sprites3d/sf_render.py`):
  - Ludo clip files have no skin, so they are now converted onto the orc's bones and checked against the model's own walk;
  - repeating clips are cut to their cleanest cycle;
  - the character turns about the feet, not the armature origin;
  - multi-material masks no longer collapse to one material;
  - the corpse is centred and drifts back so it fits the 160 px cell.
- **Tools:**
  - `tools/art-pipeline/bestiary_pack.py` packs the renders into a 256-colour sheet and an R mask, 0.6 MB for the orc;
  - `tools/art-pipeline/bestiary_gif.py` makes the animated preview `docs/art/orc-pilot/orc_preview.gif`.
- **Unchanged:** the orc's stats, AI and loot, the other creatures, and the save format.
- **Left out:** the skeleton (clip reuse test) and the giant rat (a quadruped) come next, in their own PRs.

## v0.44 — Game Master

Numbered v0.44, the first unused number below the open build PRs, so none of them has to renumber.

- **Game Master sign-in.** A **Game Master sign-in** button on the title screen. The GM password is never in the repository or the page: offline, the page holds a salted PBKDF2-SHA256 hash (600,000 rounds); on the server, a salted scrypt hash from the `GM_PASSWORD_HASH` secret. GM rights stay in this browser tab (or this device, if you tick Remember), never in the saved game.
- **Be honest about offline.** The offline lock keeps players out of the GM menu by accident; it is not security. The page is public, so someone could try to guess the password against the hash on their own computer, and the game can be changed in the browser's developer tools anyway. Use a different, long password for the server.
- **The GM menu** (the GM button in the game, desktop and phone): **Spawn** every creature (by strength, bosses apart), townsfolk role, weapon (by skill), armor piece (by family: cloth, leather, studded, bone, ringmail, chainmail, platemail, helmets, dragon scale; any metal or leather, any quality, or a whole set at once), shield, clothing, jewelry, tool, potion, food, reagent, resource and scroll, with search. The lists are built from the game's own tables, so new content appears by itself. **Skills**: any value per skill, or all at once (above the 700 total cap works, but skills then stop rising from use). **Stats** within the 225 total. **Player and world**: god mode, unseen by creatures, heal, resurrect, kill nearby hostiles, gold, teleport to every shrine and town or to coordinates, save.
- **Online GM** (Play Online → Game Master after signing in): who is online, a notice to everyone in the lobby, and removing a character from the realm. Every attempt and action is audited, attempts are rate limited, and elevation ends at sign-out or after two hours. In-world GM powers online come once the server simulates the world (the server stack PRs). Setup: `docs/server/GAME_MASTER.md`.
- Unchanged: rules, balance, art, the world and the save format (old saves load; GM changes are ordinary game state).
- Tests: `tests/gm-smoke/run.py` (Chrome), `tests/server/gm.test.ts`, `tests/server/unit/gm.test.ts`.

## v0.43.2 — Adventurers and outlaws no longer get stuck in the wild (fix)

**Found by the soak check.** The long-run check "no adventurer or outlaw stands in the same spot away from home for two game hours" (`tests/soak/run.py`, since v0.43) failed now and then on GitHub, on main's code and on unrelated branches, with a different adventurer or outlaw each time. With the soak now printing what a stuck one was doing, it showed an outlaw in a fight with a marsh hound 14 m away for over two game hours, never landing a blow and never moving.

**Cause** (`src/adventurers.js`): an adventurer can pick a creature it can see but cannot walk to (wedged against something, or across water). It gave up after 10 s, but then at once picked the next creature it could not reach. Each new pick restarted the 10 s rule, and each one cancelled the path search to its hunting ground before the search finished, so it never moved again.

**Fix:** a stuck watchdog. Away from town, an adventurer or outlaw that has neither moved 1.5 m nor traded a blow for a minute is treated as stuck, whatever it was doing. It drops the fight, leaves every creature it can see alone for two minutes, gives up that hunting ground and heads home. If it is still stuck a minute later, it is put back in its town, but only where you can't see it happen (the same rule adventurers already used for journeys that fail). Resting in town, casting and bandaging don't count as stuck.

**A second way to get stuck, caught by this PR's own soak run:** at night, adventurers wait in their town's hall. One that stopped 1.3 m short of its spot counted as arrived, and in Vespar that spot was the hall's only door, so the others inside could not get out. Now an adventurer walks the last metre to its spot. A walk in town that fails or ends short is tried again, and after a few tries it picks another spot, instead of making wherever it stopped its spot.

**Two more fixes found the same way:**
- An adventurer moving on to another town while every other town was marked hunted out picked no town at all, and the next step threw (`TypeError ... lifeTownGeo`, seen once in a soak on GitHub). Now it stays where it is.
- A camp patrol whose path search timed out in a busy path queue counted that as arriving, so it "patrolled" 2 m from its camp and went home (the flaky world smoke check "an orc patrol leaves Kragmaw"). Now it asks again, up to four times, and a leg that gains no ground for 20 s starts its path again. The 150 s limit on the way out still ends a patrol that really can't get there. If the check fails again, it now prints the patrol leader's step-by-step trace.

No new mechanics, items, art or save-format changes. Old saves load unchanged.

**Tests:** `tests/world-smoke/phase5_adv.py` gains a check that pins an adventurer in place with a creature it can't reach: within about a minute it heads home, and a minute later it is back in its town. When the soak's stuck check fails, it now prints each stuck actor's mode, reason, path, foe and timers. `tests/creation-smoke/run.py` now counts only the stat-gain journal lines from its own fight. It used to also count a gain from the rat fight before it, so it failed whenever that fight had already raised a stat.

## v0.43.1 — Creatures you can finish off (fix)

A fix release; no new mechanics, items, art or save changes. Reported in play: a marsh hound outside Mynoc could not be killed. It ran off faster than you walk, stuck on trees on its way home, healed in seconds while you hit it and kept saying it was going back. Four causes, all in how a creature goes home after a chase (`aiMon`, `return` state in `src/game.js`):

- **It turns and fights when you attack it.** It used to switch to chasing you and straight back to going home, because its pursuit limit was still measured from where the chase began. Now any attack, hit or miss, makes it fight from where it stands, and a creature walking home no longer flips to chasing you every time it merely sees you.
- **It heals only when nobody is fighting it**: after 10 seconds with no attack (misses count now) and no enemy player within 12 m, at 5 % a second. It used to be 15 % a second whenever 4 seconds passed without a *hit*.
- **It walks home slower than you walk** (75 % of its speed, about 4.9 m/s against your 6.2), and a badly wounded creature running from you limps (70 % instead of 85 %), so you can catch it without sprinting.
- **It gets round trees and rocks.** Close to home it used to walk in a straight line and could stand against a trunk forever. When it gains no ground for 1.5 s it now uses the navigator; stuck for about 12 s with nobody fighting it and out of your sight, it is put back at home.

Tests: new `tests/world-smoke/leash.py` (run by `world-smoke/run.py`). The adventurer First Aid check in `phase5_adv.py` now forces the bandage roll to pass while it checks the delay; with only a seed it failed whenever the rest of the world drew random numbers a different number of times first.

## v0.43 — Persistence and phone drawing (Living World phase 6, step 2)

Numbered v0.43 because the server work has taken v0.38–v0.42 (#57, #58, #60). Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

- **Creature remains survive a reload.** They keep their loot, whether they were carved and how long they have left. A reload no longer rolls the loot again or empties a body you were about to loot. Saved as validated rows (`remains`, additive; older saves load).
- **The travelling merchant carries real cargo.** Tobin loads goods worth about 160 gold onto his cart for each leg and sells them when he arrives. The cargo is saved with him, and if he is killed on the road it lies on his body for anyone to take.
- **Phones draw faster.** A phone now draws at most 600,000 back-buffer pixels: about half the drawing time on a pixel-ratio-2 phone (66 → 33 ms per frame at 4× CPU slowdown) and 20 % less at pixel ratio 3. The view is also closer to the intended zoom on every phone (pixel-ratio-2 phones used to show the world smaller). The desktop is unchanged. `?bb=full` brings back the old drawing.
- **The long soak checks the world**: no species dies out or explodes, gold does not run away, nobody is stuck or stays dead past their time, and remains come back through the reload.
- Tests: `tests/world-smoke/phase6b.py` (Chrome), new rules in `tests/persist.test.js`, new checks in `tests/soak/run.py`.

## v0.39 — NPC death, bodies and looting, and the first NPC outlaws (Living World phase 5, step 4)

Built on v0.37 alongside the server work in #57 (v0.38); nothing here touches the server. Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

- **Townsfolk can die.** Shopkeepers, residents, guards and the travelling merchant die at 0 health instead of being knocked down. They leave a body holding what they really wore and a purse of gold, as real items you can take. Killing an innocent is still one murder. The same person is back at home ten minutes later, out of your sight where possible, so shops, quests and schedules keep working. With `NPCD.cfg.policy = 'none'`, ordinary residents stay dead, but shops, guards and the merchant always come back.
- **Looting has rules.** Taking from an innocent's body in its first 90 seconds is a crime (grey). That applies to Take all too, which used to slip through. After 90 seconds a body is open to all.
- **Two outlaws live at the Ashfen camp.** Vesk the cutthroat attacks people alone in the wild who look weaker than him: townsfolk at work, the merchant on the road, adventurers, and you. He never does it where a guard would see, and at most once every few minutes. Mott the cutpurse robs fresh bodies he has no right to. They follow your law: they turn grey or red, witnesses call the guards, guards fight them inside their jurisdiction, adventurers fight back, and attacking a grey or red outlaw is lawful. If Vesk kills you, your ghost can report him for murder. `?crim=off` leaves them out.
- **Saved:** who is dead and for how long, and every body with its contents and time left (additive; old saves load, and a saved knock-down loads standing).
- Tests: `tests/npcdeath.test.js` (node) and `tests/world-smoke/phase5_death.py` (Chrome); `phase5.py` and `phase5_law.py` now test deaths instead of knock-downs.

## v0.37 — Server Foundation v1: accounts, online roster and a first multiplayer connection (alpha)

- **Play Offline is unchanged.** Same game, same save in this browser, same export. Nothing offline is ever uploaded or read by the server.
- **Play Online (alpha).** Accounts through Supabase Auth: email and password with email confirmation, password reset, sign out (here or everywhere), Google and Sign in with Apple once they are configured, account settings, linking, data export and deletion. Sessions live on the server (an opaque HttpOnly cookie, CSRF tokens, rate limits).
- **Online characters are made by the server.** Five slots per realm (one realm, Anniabreen), unique names, the existing creator — its choices are validated by the same `SF.CREATION.validate` and the starting skills and kit generated by the same rules, on the server, with server-owned item ids. Gold, items, stats and skills sent by a client are refused.
- **A first realtime connection.** An authenticated WebSocket into an alpha test lobby: players see who else is connected, with takeover, reconnect and heartbeat handled. The world is not simulated on the server yet — no movement, combat or trading online — and the lobby says so.
- Server, database migrations, tests, local setup and hosting guide: `docs/server/`. No gameplay, balance, skill, stat or art changes.

## v0.36 — NPC adventurers and NPC spellcasting (Living World phase 5, step 3)

- **Six adventurers live in Anniabreen.** Aldric the sellsword and Fenwick the healer in Vespar, Brenna the mace fighter and Corvin the fencer in Mynoc, Dara the archer and Elsbeth the mage in Moonglen. Each is a person with a name that stays theirs, real weapons and armour, skills that grow with use, a purse and a bank account.
- **They play by your rules.** They go out to hunting grounds, fight with the same combat rules as you, loot their own kills, bandage themselves (15 s, fingers slip when hit), drink healing draughts, and the mage and the healer cast Magery with mana, reagents, the book chance and interruption. Hurt or outmatched, they run for town; the cautious ones go home at nightfall. In town they sell their loot, repair, restock and bank, then go out again. Now and then they move to another town.
- **They die like you.** Their gear stays on their body; the ghost finds a healer, comes back at 25 % and walks back for its things. If the body is gone, they buy a new kit from the bank. Nothing is duplicated.
- **The law protects them.** They are innocent: attacking one is a crime and they fight back, killing one is a murder, and taking from an adventurer's body in its first 90 seconds is a crime. Guards help them. They help you when you are in trouble, never take a creature you have hit, and do not hunt within 50 m of you.
- **Saved whole**, with their bodies (additive; old saves start with the six fresh). Talk to them to hear what they are up to; the target frame and the developer panel show what they are doing and why. `?adv=off` leaves them out.
- **Fixes:** an innocent who fights back no longer gives its attacker a right over it (the law), and only your own gear reports wear in your log.
- Tests: `tests/adventurers.test.js` (node) and `tests/world-smoke/phase5_adv.py` (Chrome). Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

## v0.35 — Living World phase 6, step 1: simulation tiers and the population saved

Built alongside phase 5 step 2 (v0.34), without touching law or combat. The details are in `docs/WORLD_SIMULATION_PROGRESS.md`.

- **Simulation tiers A/B/C.** Actors on screen (plus a margin, never less than 40 m) run every step. Actors out to 120 m run one step in four. Actors farther away are not stepped: creatures hold, and townsfolk pick up their schedule when you come back. Fights, pets, Wren, guards and the travelling merchant are never cut back. The simulation step costs about 5× less (0.4 ms instead of 2.3 ms on desktop; about 3 ms instead of 10–17 ms on an emulated phone).
- **The population is saved.** Every creature comes back after a reload with its id, position, health and pack. A region you cleared stays cleared until its spawners refill at their own pace. Saves from earlier builds load with a fresh population. The save version is unchanged and the save stays under 100 KB.
- **Phone profiling.** `tests/perf/phone.py`. Drawing, not the simulation, is now what limits phones. The numbers and the next step are in the progress doc.

## v0.34 — Crime and the law (Living World phase 5, step 2)

- **You can attack townsfolk now, and it has consequences.** Select a townsperson and press Attack; for an innocent it warns first and arms on the second press. Aim assist still only picks creatures.
- **Notoriety.** Names are blue (innocent), grey (criminal) or red (murderer), for you (your name under the portrait shows it, with the time left on a criminal flag) and for every townsperson; the target frame shows it too. Creatures have none, and fighting them is never a crime.
- **Crimes.** Swinging at an innocent you have no right over, or being caught stealing, makes you a criminal for 120 s of play. Anyone who attacked you first may be fought back lawfully (self-defence), and attacking a criminal or a murderer is always lawful. Every swing at a person is an aggression record (attacker, victim, time, region, lawful, self-defence, expiry).
- **Witnesses and guards.** Townsfolk who see a crime remember you, flee, shout for the guards and will not talk or trade with you for ten minutes. Guards who see it or hear the cry fight you inside their town's jurisdiction with the same rules they use on creatures, and give up when you leave, hide, die or your flag runs out.
- **Murder.** Knocking an innocent down is reported as a murder (until townsfolk can really die, in step 4). Counts stay short-term for 8 hours and long-term for 40 hours of play; five long-term counts make you red: guards attack you on sight in town and townsfolk refuse you. If an NPC ever kills you unlawfully, the ghost window offers to report it.
- **Saved** with the town life (additive; old saves load clean). Developer panel: a law line; inspecting an actor shows its notoriety and counts.
- Tests: `tests/world-smoke/phase5_law.py` (Chrome) and 29 new law checks in `tests/world.test.js`. Details: `docs/WORLD_SIMULATION_PROGRESS.md`.

## v0.33.1 — Stabilization (no new content, no balance changes)

Fixes from the verified v0.33 audit (`docs/audits/v0.33-stability-2026-11-28.md`); results and test runs in `docs/audits/v0.33.1-results.md`. Existing saves load unchanged (still save format 9; new fields are optional and older builds ignore them).

- **Character creation when browser storage fails.** A new character whose save is refused (storage full, or storage blocked as in some private modes) still starts, but a **Not saved** notice stays on screen with Export and Retry, and the log says so; the game retries every autosave and says when it is saved again. Replacing a character first copies the old save aside; if even that copy cannot be written, nothing changes and the creator says why.
- **Stale tabs.** A tab whose character was deleted, replaced or cleared in another tab stops saving instead of writing it back. Besides the browser's storage event, every save first checks that the stored save is still the one this tab wrote.
- **Pets told to Stay** wait where they were left through a save and reload, even far away, instead of reappearing beside you. Pets keep their actor id and gain an owner (the character id). Saves from before v0.33.1 put a staying pet back at the same spot; a spot that is no longer standable falls back beside you. Following pets behave as before.
- **Tests.** The intermittent target-frame combat check is fixed at its cause (the player could be killed by the boar inside the check window, which ends the boar's fight; nothing isolated the fixture from guards, other creatures or the real game loop). It now runs on clear ground at full health with every hit recorded by source, and guard AI and an arrow already in flight are checked separately. The hover-tooltip delay is timed inside the page. The real v0.28.1 save migration is required (pinned commit, fetched in CI). Browser suites block the Pages deploy again, a new durability suite runs, and CI runs a one-day soak.
- **Not changed:** gameplay, balance, guard and creature AI, content, art defaults.

## v0.33 — Everything merged: skills, creator, stat locks, living world, layered equipment art and NPC wardrobes

One build from the parallel work of #25–#41. Where two or more PRs built the same thing, one was kept and the others ported onto it.

- **Skills and stats (#34 base).** The 49 Second Age skills (#34). The new four-step creator (#33): looks, templates, five starting towns, a skill-driven starter kit. Stat locks (#32/#33). There is one stat engine: natural Strength, Dexterity and Intelligence rise with skill gains. Only a stat set to ▲ Raise grows. At 225, one point moves from a stat set to ▼ Lower, and with none set to Lower nothing changes. Creation uses the late-1999 limits: 80 attribute points (10–60 each) and three skills totalling 100 (50 max). The 65-point option from #33 was dropped.
- **Saves.** v8 is the skill reform and v9 adds looks, stat locks and a character id. Backups: `.pret2a`, `.prev8`. The v0.28.2 recovery screen (restore the last good save, export, delete) is now part of the new title screen.
- **Living World phase 5, step 1 (#31)**, and the v0.29.2 stabilization, popups, target frame and wildlife sheets (#25–#28, #30), are included.
- **Equipment art (#38).** The layered `SF.GEAR` renderer with the Medieval Equipment Art v1 pieces. It is still behind the "New art" toggle in the equipment window. #41's painted human candidates stay behind the developer flag.
- **NPC wardrobes (#39) on SF.GEAR.** Guards wear their region's uniform by rank. Townsfolk dress by role and palette, and change between work and off-duty clothes. Bandits, smugglers and the drowned captain have their own variants. All cosmetic. #39's separate procedural rig was not ported.
- **Superseded renderers (#35, #36, #37, #40).** Their code is not merged. Their art and docs are kept in `docs/archive/superseded-renderers/` and `assets/humans/painted-v2.1/`.
- **Not merged: #29 (v0.28.3).** It fixed the same audit findings as the v0.28.2 stabilization in a different way, and conflicts with it. The v0.28.2 fixes are the ones kept.
- **What is still missing** for sprites, the paper doll and equipment: `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md`.

## v0.32.1 — Painted human candidates (developer flag only)

- **Nothing changes for players.** The new painted bodies are drawn only with `?dev&painted=strict` (or `?dev&painted=bodies`, a QA view) in the address, or from the **PAINTED** button next to DEV. The choice is not saved.
- **192 candidates checked, 101 accepted, 91 rejected.** The exact list and the reason for every rejection are in `assets/humans/painted-candidates-v0.1/qa.json`; the PAINTED button's atlas view crosses out each rejected frame and shows why on hover.
  - No frame facing south survived (each has dark background baked between the legs), and no frame facing north-east (each is really a side view with the face showing).
  - Rejected frames are left out of the game entirely. Nothing is mirrored, copied from another direction, duplicated or redrawn.
- **One path for everyone.** The player, Wren, townsfolk, guards and human enemies all go through the same check, using the same appearance and pose as the layered renderer. Body type follows character creation.
- **Strict mode draws a painted body only when it tells the truth:** the actor wears nothing (no armour, clothing or weapon overlays exist yet), and an accepted frame exists for that state and direction. In every other case the existing renderer draws the actor exactly as before. Running, weapon attacks, death, corpses, ghosts and tools always use the existing renderer.
- **Not shown by these bodies:** the hair, hair colour, skin tone and beard chosen in character creation (hair and skin are baked in). The paper doll is unchanged.

## v0.32 — Medieval equipment art (preview, off by default)

- **Layered equipment.** What you wear is now drawn piece by piece instead of as one recoloured traveller. Turn it on with **New art** in the paper doll's title bar (or add `?gear=new` to the address). The previous art stays the default until the new art has been reviewed.
  - **Paper doll:** a fitted male or female body wearing the new painted Medieval Equipment Art v1 pieces: armor of every family, helmets, robes, cloaks, boots, belts, shields and weapons.
  - **Materials are separate.** Each piece shows its own material: a valorite chest with mithril arms and iron legs, spined leather with golden studs, a verite blade on a pine grip, a bloodwood bow. Only that material's part of the painting changes, so trim, heraldry, buckles and bow strings keep their paint.
  - **In the world** you, Wren, townsfolk, guards and human enemies wear their gear in all eight directions and in every movement, combat, casting, gathering, bandaging and death animation.
  - **Townsfolk and guards** carry no equipment, so they wear outfits made of existing items. Those outfits are never added to any inventory or loot.
  - **Updates at once.** Equipping or removing an item changes the doll and the world sprite on the next frame.
  - **Corpses** keep the look their owner died in, including after a save and reload. What is looted is unchanged.
  - **Covering rules:** helmets trim or hide hair, closed helms hide the face, and a two-handed weapon hides the off hand in every pose.
- **No gameplay changes.** Items, slots, materials, weights, armor, combat, crafting and saves are as before. Saved corpses gain an optional `gear` field (appearance only), which older builds ignore.
- **Screenshots:** `docs/equipment/shots/`.
- **Still procedural in the world.** World sprites use the original articulated rig from the classic-humans-v2 and layered-armor-v1 packs, coloured from the real materials. The painted pieces are static and are not yet fitted to each animation frame. The art still missing is listed in `docs/equipment/RENDERING.md`.

## v0.30 — Townsfolk can be hurt, and guards fight back (Living World phase 5, step 1)

- **Outside protected ground, creatures may go after townsfolk.** Wolves, hounds, rats, spiders and the undead treat the merchant on the cart road, woodcutters at the edge of the woods and anyone else outside the town walls the way they treat you; inside protected ground everyone is still safe. Deer, hares and other wildlife leave people alone.
- **Townsfolk run and shout for the guards.** Someone who is hit drops what they are doing, runs for shelter and calls out; they remember what attacked them.
- **Guards fight back.** A guard who sees a creature attacking someone (a townsperson, the merchant, you or Wren) within his town's reach, or hears a cry for help nearby, leaves his patrol and fights it with his halberd. Guards wear chainmail and are strong fighters, but they use the same combat rules as you and can lose. He gives up when the creature runs out of the town's reach, and goes back to his patrol.
- **Knocked down, not killed.** A townsperson who loses all health falls and lies there for a minute, then gets up with a third of their health and goes home to recover. NPCs cannot die yet; that comes with corpses and looting later in phase 5.
- **You cannot hurt townsfolk yet.** Your blows and spells pass them by until the law arrives in the next step: criminal and murderer flags, and guards who come after you.
- Tap a townsperson to see their health bar once they are hurt, and *Knocked down* or *Fighting* in the target frame.
- A hurt or knocked-down townsperson stays that way through a save and reload.

## v0.30.0 — The Second Age skills

All 49 classic skills under their own names, with their own mechanics, a working way to train each to 100.0, stats that grow by use,
and old characters carried over point for point. Full status, sources and deviations: `docs/skills/STATUS.md`.

- **Skill gain fixed.** One classic check for every use: a difficulty window that teaches while the use is still a challenge. The old
  ±40 window, the three-uses-per-target limit and the recipe taper are gone. Every skill has a proven road from the trainer's 30.0 to 100.0.
- **49 skills.** Renamed and reworked: Magery, Evaluating Intelligence, Resisting Spells, Poisoning, Hiding, Stealth, Detecting Hidden,
  Stealing, Lockpicking, Remove Trap, Animal Taming, Animal Lore, Peacemaking, Enticement, Lumberjacking, Blacksmithy, Bowcraft &
  Fletching, Tinkering, Item Identification. Added: Arms Lore, Begging, Camping, Cartography, Forensic Evaluation, Herding, Inscription,
  Snooping, Spirit Speak, Taste Identification. Skinning and Foraging are activities now (no skill), their points kept in the skill pool.
- **The mechanics, not just names:** Hiding no longer walks for free (Stealth needs 80 Hiding, a step per 10 skill, armor matters);
  Meditation regenerates as in the Second Age (1/7 to 1 mana a second, the trance doubles it, metal and full hands block it); area
  Peacemaking, Enticement, two-target Provocation; creature-specific taming, control by Taming and Lore, feeding and loyalty; Veterinary
  with Animal Lore; stealing by weight with a chance of being noticed; four poison strengths; lockboxes and trapped boxes to practise
  on, trapped dungeon chests; creature spells you can resist; treasure maps, campfires, scrolls written from your spellbook, magic loot.
- **Stats grow by use** (225 total, atrophy at the cap); no one sells stats. **Creation:** 80 stat points (10–60), up to three skills.
- **Trainers:** each profession teaches its own skills to 30.0 at a gold per tenth (Lessons tab or a word with them).
- **Skills page:** the classic groups, search, real or displayed values, locks, one-tap Use, help and prerequisite badges.
- **Saves:** v7 → v8 once, with a backup; values, locks, gold, gear and the world are kept.
- New tests: `tests/skills.test.js` (+ `skills-gain`, `skills-mech`), `tests/skills-smoke/`.

## v0.30 — Character Creation v2.0

- **A new creator.** A title screen (Continue / New character) and four steps: Identity & Appearance, Starting Profession, Stats & Skills, Starting Town & Review. Dark wood, brass and parchment; works with mouse, keyboard and touch, from desktop down to a small phone held either way.
  - **Male or female**, skin tone, hairstyle, hair colour, facial hair, shirt colour and cloak. A live portrait shows every choice and the world sprite (turnable) shows your skin and cloak. Appearance never changes stats, gear, weight or combat. Female sprite sheets and hair, beard and clothing layers are not drawn yet: see *Missing art* below.
  - **Twelve editable templates** (Swordsman, Maceman, Fencer, Archer, Mage, Blacksmith, Carpenter, Rogue, Healer, Bard, Animal Tamer, Advanced). They only fill in numbers; change anything and you are Custom. There are no classes.
  - **Early Second Age start:** 65 attribute points (each 10–45) and 100 skill points over two or three different skills (each up to 50). Counters, sliders, ± buttons and typed values can never overspend. Every other skill starts at 0.0 and every lock at Raise.
  - **Five starting towns:** Saltmarsh Quay (the tutorial, recommended), Vespar, Mynoc, Brackenwold and Moonglen. You start beside the town shrine with your soul bound there.
  - **A starter kit that follows your skills:** plain clothes, journal, food, 100 gold, 10 bandages, and a weapon or tool for each skill that uses one (a sword, mace, dagger or bow you are strong enough for, a buckler beside a one-handed weapon with Parrying, pickaxe, hatchet, tongs, sewing kit, rod, lockpicks, a lute, a first-circle spellbook with its reagents). Starter tools and clothes cannot be sold back.
  - The review lists everything before you begin; Begin stays disabled, with the reason, until the character is valid. Starting a new character over a saved one asks first, offers a download of the old save, and keeps a copy.
- **Attributes grow naturally.** Using skills raises Strength, Dexterity and Intelligence (up to 100 each, 225 together). Each attribute has a lock on the Character page and the paper doll: ▲ raise, ■ hold, ▼ lower; at 225 a gain takes a point from an attribute set to Lower. Trainers no longer sell attribute points.
- **Classic skill names everywhere:** Magery, Evaluating Intelligence, Resisting Spells, Hiding, Stealth, Detecting Hidden, Stealing, Lockpicking, Remove Trap, Animal Taming, Animal Lore, Peacemaking, Lumberjacking, Blacksmithy, Bowcraft & Fletching, Tinkering, Item Identification, Poisoning. Saved skill values are untouched.
- **Saves:** v8. Old characters keep their stats (even above the new creation limits), skills, items, position and quests, get attribute locks and a character id, and are never given a second kit. A copy of the v7 save is kept once.

### Missing art

Female sheets, an unhooded base body, and hair, facial hair, cloak and clothing layers for every clip and facing, plus front-view paper-doll bodies. Details: `docs/design/character-creation-v2-status.md`, list: `assets/character/missing-character-art.json`.

## v0.29.2 — Everything merged: stabilization (v0.28.2, #27) + backpack popups, target frame and wildlife sheets (v0.29.1, #28)

- One build with every open branch together; it replaces PRs #25, #26, #27, #28 and #29. Nothing new beyond what those builds contain.
- #29 (v0.28.3) fixed the same audit findings as #27 independently; this build keeps #27's fixes (recovery screen, CI, soak) and drops #29's duplicate code.

## v0.29.1 — Everything merged: backpack popups and target frame (v0.29, #25) + wildlife sheets (v0.28.2, #26)

- One build with both open branches together; it replaces PRs #25 and #26. Nothing new beyond what those two builds contain, described below.
- Also brings in the v0.28.1 stabilization audit (`docs/audits/v0.28.1-stabilization.md`).

## v0.29 — Backpack popups and a compact target frame

- **The backpack stays still.** Selecting an item no longer puts its card above the grid, so the grid never jumps or scrolls, even at the bottom of a large pack. The tiles, sorts, filters, stack counts, weight bar and the weight-only limit are unchanged.
- **Item tooltips and popups.**
  - Desktop: rest the pointer on an item for about 300 ms for a compact tooltip beside the cursor; it never runs off the screen and goes when you move away.
  - Click (or tap on a phone) for the item's popup beside the tile. It shows only what applies to that item: material, quality, weight, durability, damage or armor, weapon speed, required skill and Strength, magical properties, quantity and a short description where the item has one. Its buttons do what the old card did (Equip, Use, Split half, Split 1, Slot, Repair, Appraise, Drop), plus **Inspect** to compare with what you wear.
  - On phones the popup has 44 px buttons and never resizes or moves the backpack.
  - Close it with ×, Escape or a tap outside. A tap on the game world only closes it: you don't walk, target or attack.
  - **Dropping valuable things asks first:** anything worth 25 gold or more, or exceptional, rare, magical, marked or maker-signed items, from the popup, the right-click menu or the paper doll.
- **A compact target frame.**
  - Hidden until you pick something: tap or click a creature, person, deposit, tree, corpse or fishing water, or use Attack, Tab or Interact. Walking past things never opens it, and picking something else replaces it at once.
  - It sits at the top centre, about 248 px wide on desktop and 208 px on phones, as tall as its contents. The × is a 44 px button, and taps on the rest of the frame pass through to the world.
  - It shows what matters for each kind of target:
    - creatures: hostility, what they are doing and a health bar;
    - townsfolk: role, a quest mark and Talk, Trade or Bank;
    - deposits and trees: the wood or ore once surveyed, the skill needed, what is left, and Mine or Chop;
    - remains: Loot, and loot rights on bodies that have them.
    Rarer actions (Tame, bard songs, Pickpocket, Anatomy, Dismiss) sit behind **⋯**.
  - **It clears itself** when:
    - you go beyond the retention distance: 12 tiles for characters and creatures, 5 for resources and objects (`TARGET_RETAIN` in `src/hud-ui.js`);
    - the target despawns, dies with nothing left to loot, hides, or the resource is removed;
    - you travel (moongate, stairs, boat) or change level;
    - you press × or Escape.
    A one-tile margin and a short grace stop it flickering at the edge, and something picked from further away is kept while you walk to it. These are retention distances only: attack, spell and interaction ranges are unchanged.
  - **Closing it ends your armed swing** on that target, as the × always did. It never starts an attack, uses an item or stops anything else.
- **Escape** now closes, in order: the item popup or menu, then the open panel, then cancels a cast, aim, task or armed attack, and then clears the target.
- No change to items, statistics, combat, the world or the save. Open popups and the target are not saved.
- New test: `tests/ui-smoke/run.py`. The backpack, equipment and combat browser tests now use the popup, the delayed tooltip and the shorter frame buttons.

## v0.28.2 — Stabilization (no new gameplay)

Fixes from the v0.28.1 technical audit (`docs/audits/v0.28.1-stabilization.md`; results in `docs/audits/v0.28.2-results.md`). Combat, balance, world, graphics and item IDs are unchanged, and existing saves load as before.

- **Items can no longer be duplicated or destroyed by bad moves.** Moving, dropping and taking only accept whole quantities from 1 to the stack size; moving into the same container, splitting a single item or moving a damaged item is refused with nothing changed. A dropped item reaches the ground only after every check has passed, so it can never end up both on the ground and in your pack or bank.
- **What a save keeps.**
  - Items you drop stay on the ground through a reload, for the time they had left.
  - A chest you opened keeps what you left in it and stays open until it relocks; a reload no longer refills it.
  - A spell you were preparing when the game was saved counts as interrupted on load: the reagents or scroll come back and half the mana is spent, exactly as Cancel, once.
  - Poison carries on after a reload.
- **Damaged saves.** A save that cannot be read no longer stops the game or gets overwritten: the start screen explains, and offers the last good save, an export, or deleting it after a confirmation. Making a new character keeps a copy of the old save. A save with a repeated item or a fractional stack is repaired on load without losing anything. If the game is open in two tabs, only the newest one saves. A full browser storage is reported.
- **Steadier.** Bank, shop and trainer buttons check that you are still at the counter. An error in drawing no longer stops the world, and the reverse. Switching away from the game releases held keys and the stick. The sound player's memory stays capped.
- **Display.** The loot window and backpack show the same weight line (everything you carry against your limit), not the old 45-stack limit; dropped piles and chests no longer say "criminal to loot for NaN s".
- **Checks.** Every push runs all rules suites, build freshness, asset manifests and every browser suite; Pages deploys only after they pass. New tests: `tests/inventory.test.js`, `tests/stability-smoke/run.py`, `tests/check-build.py`, `tests/soak/run.py`.

## v0.28.2 — Wildlife sheets (bestiary v1.1.0 draft01)

- **Six creatures get painted, animated sprites** in place of their code-drawn stand-ins: the reed boar, marsh hound, mud snapper, mire spider, red deer and brown hare. Each has 8 facings with idle, walk, wind-up and impact poses, at the same size as before.
  - Their stats, behaviour, spawns, loot, sounds and attack timing are unchanged. Deer and hares still bolt from you.
  - The other procedural creatures (bear, wreck crab, ash wisp, bell sentinel, the Bellkeeper) and the scout-tinted ones (drowned captain, smuggler, bandit) keep their current look until their sheets are finished. The 11 v1.0 bestiary sheets and the rat and skeleton sheets are untouched.
- **Tamed creatures with sheets now show their strike** (impact, then recover) when they attack for you. Before, a tamed dire wolf kept walking while it bit.
- **No invisible creatures while sheets load.** A creature whose sheet has not decoded yet is drawn with its code-drawn art for that moment.
- **Polymorph forms** use a bestiary sheet when the form has one.

## v0.28.1 — Life around Vespar (fix)

- **The wilds between towns are no longer empty.** Before, any 150 m stretch of land that touched a town got only a pair of hares and a few deer, and one spawn point per kind for the whole stretch, so the roads out of Vespar felt dead.
  - Land bordering a town (outside the Saltmarsh starter slice) now has the classic town-edge pests and small hunters: rats, marsh hounds and boars, and mire spiders and snappers in the swamps. Their spawn points stand at least 28 m back from protected ground, and creatures still never enter towns or attack you inside them.
  - Outside the starter slice every group of wildlife now has two homes in its stretch instead of one. That is about 940 creatures at the start (was about 475). Forests also get boars, open plains away from towns marsh hound packs, and wild swamps mire spiders.
  - Within 60 m of Vespar's walls: about 33 creatures (was 16). The Saltmarsh starter area is unchanged.
- **Strollers stroll again.** Townsfolk who wander the market picked the same spot every time and so stood still after their first walk. Each stroll now picks a new spot.

## v0.28 — Every town keeps its own day (Living World phase 4, part 2)

- **Brackenwold and Moonglen come alive too.**
  - Maeve's inn in Brackenwold and Pell's inn in Moonglen open mid-morning and stay open until 1 in the morning.
  - The bowyer, the fletcher and Magister Orrin keep shop hours.
  - The archivist works days at the library. Astronomer Iska works nights at the observatory and sleeps through the morning.
  - Brackenwold has no houses, so its people live in at their shops and the inn; the college people live in the college hall.
- **New residents:** Bryn the forester and Ysolde the herb gatherer in Brackenwold, and two students, Tibbet and Mira, who study at the library and gather at the college in the evening. Bryn fells the woods around Brackenwold and sells the wood to the fletcher.
- **Townsfolk remember you.** Talk to someone once and next time they greet you by name, as do shopkeepers at the counter. A closed shop apologises by name.
- **Memories last.** What townsfolk remember, how hungry and tired they are, what they carry and their purses are saved with your game, along with the town stores and where the travelling merchant is.
- **Steadier walking.** A townsperson who stops getting closer to where they are going for 6 seconds gives up that path. If they are close, they count as arrived; if not, they try a new path. Miners and woodcutters now sell their haul across the counter, so a crowded counter can't strand them.

## v0.27 — Towns come alive (Living World phase 4: living NPCs)

- **Vespar and Mynoc keep a daily rhythm** (all four towns since v0.28). Every shopkeeper has a home and a working day. The forgemistress wakes at 05:30 and is at the forge by 06:00. The tailor, the tinker, the supplier, the fishmonger and the mine stores open about 06:30. Everyone breaks for a meal at noon, gathers at the hall (Vespar) or the forge yard (Mynoc) in the evening, and goes home to sleep around 22:00. At night the shops are shut: knock and you are told when they open. **Banks, healers, the ferry, the boats and Saltmarsh Quay never close.**
- **New residents.**
  - In Vespar: Nell the fisherwoman, Garrick the dockhand, and townsfolk who stroll the market.
  - In Mynoc: two miners, Durn and Kessa, Fennick the woodcutter, and Mabry the cook.
- **Real work.** The miners take ore from the same rock faces in Mynoc Mine that you mine. They work the deep faces first, but a face they have worked needs time to refill. The woodcutter fells trees outside town and the fisherwoman fishes from the harbour. Each carries the haul to the mine stores or the fish hall and is paid for it.
- **Guards patrol** in all four Anniabreen towns, walking a round of doorways and the shrine. At night one guard per town keeps watch at the gate while the rest keep walking.
- **Tobin, the travelling merchant**, sells for an hour at the Mynoc market, then walks the cart road to Vespar's market and back, by day only. Catch him at either market. On the road he will only chat, and if he spots a wolf he hurries past.
- **Townsfolk notice danger.** A woodcutter who sees a wolf drops his axe and runs for shelter, remembers it, and goes back to work once it is safe. Talk to him later and he will warn you.
- **They remember and they need.** Each person has light needs (hunger, tiredness, company, safety) that bend the routine, and a short memory of recent encounters. The developer panel's inspector shows both, along with the schedule and why they are doing what they do.
- **A reload resumes the day.** Load at night and everyone is already at home, not walking back from their counters.
- Crowds spread out at the hall and at doorways, and people go through a door one at a time.

## v0.26 — everything merged: equipment (v0.25, #19), missing icons (v0.24.1, #18) and the monster ecosystem (#20)

- One build with the three open branches together. The equipment work and the monster ecosystem were both numbered v0.25; this build is v0.26 and replaces PRs #18, #19 and #20.
- Saves: the equipment save (v7) carries the ecosystem's `eco` block (camp clearances); v6 and older saves migrate as before.

## v0.26 — The living wilderness (Living World phase 3: the monster ecosystem)

- **Creatures live their own lives.** Every species has a profile: faction, habitat, waking hours, temperament, senses, territory, how far it will chase, what it hunts, whether it lives alone, in a pack or in a camp, and when it gives up a fight.
  - **Wolves hunt deer.** Packs move together behind a leader, chase down prey, and stay to feed on a kill. Hungry hunters track prey by scent; a fed one leaves the herds alone for a while.
  - **Deer and hares** are new, peaceful wildlife on the plains and in the woods. They graze and wander, bolt from wolves and from you, run together as a herd, and drift back home once it is quiet. **Bears** are new too: solitary, territorial and strong.
  - **Monsters fight each other.** Orcs, the undead, wolves, trolls and lizardmen each have their enemies. Skeletons attack anything living; orcs hunt wildlife and fight lizardmen and trolls. None of this needs the player. Killing a hostile creature is never a crime.
  - **Night changes things.** Skeletons are dormant by day and roam at night, and the graveyards fill with extra dead after dark that sink back to their graves at dawn. Wolves and hounds are dusk hunters with night vision. Most other creatures see only half as far at night, and deer and hares sleep in the small hours.
  - **Creatures see and hear, they do not know.** They notice what is in their sight (shorter at night, much shorter asleep) or what moves within earshot, and they call their kind for help. **Hiding works against all of them.**
  - **Pursuit limits.** A creature chases only so far from its ground, then walks home (along a real path when it is far).
- **Camps remember.** The eight camps and the dungeon-mouth guards are persistent populations. Orcs send patrols down their trail toward the road, and bandits go out to watch it. Clear a camp and it stays empty (through a reload too) for about 25 minutes, then members return one at a time until it is whole again.
- **A fuller world.** About 470 creatures at the start (was about 210), spread over ~100 habitat regions: forests, plains, mountains, swamps, graveyards, camps and dungeon levels. They spawn only out of sight (never within 22 m of you), never in towns, and no wolves, bears, trolls or orcs live in the Saltmarsh starter area. Distant idle creatures think at a quarter rate, so a simulation step still costs about half a millisecond.
- **Creature sound.** Every species with a sound plays it when it spots its prey or its enemy, attacks or dies. Dire wolves use the marsh hound's voice, bears the boar's and giant spiders the mire spider's (documented stand-ins). Nearby creatures call now and then, and at night you may hear wolves in the distance. Species with no sound yet stay silent rather than borrow a wrong one.
- **Developer panel (`?dev`):** creatures by faction, regions with counts and caps, every camp (alive / cap, cleared, recovering, on a sortie), ecosystem counters, a faction matrix, and per-creature decisions with their reasons. The perception overlay shows sight and hearing; the territory overlay shows territory and pursuit limit.
- The save gains a small `eco` block (camp clearances); older saves load unchanged.

## v0.25 — Equipment, paper doll, inventory and armor

- **Paper doll.** Press **C** (or Menu → **Equip**, or Character → **Paper doll**): a window you can drag and close, with your character in the middle and 18 slots around it. Head, neck, chest, arms, hands, legs, feet; main hand and off hand; cloak, ring, bracelet, necklace, belt; shirt, trousers, robe and tabard. A shirt can go under plate and a robe over it.
- **Handling gear.** You can:
  - drag between the backpack and the slots (on a phone, hold an item for a moment, then drag);
  - double-click or double-tap to put a piece on or take it off;
  - right-click, or long-press on a phone, for a menu.
  
  Two-handed weapons and bows clear the off hand. Strength requirements are checked. A failed change puts everything back.
- **Armor pieces.** Each piece is its own item, and you can mix families and materials freely:
  - cloth and leather;
  - studded leather, which uses rivets of any metal as studs;
  - bone;
  - ringmail, chainmail and platemail;
  - six metal helmets;
  - metal and wooden shields;
  - dragon scale (craftable, but there is no source of dragon scales yet).
  
  Each blow lands on one part of your body: torso, legs, arms, head, hands or neck. Only the armor on that part protects you. The **Armor rating** on the doll is what an average blow meets.
- **Materials.** Every metal makes every metal piece. **Mithril** is new: the lightest metal (a Mithril plate chest weighs 6.3 against 14 for iron). Valorite protects best. Leather pieces can be made from eight kinds of hide. Thick, wolf, spined, horned, troll and barbed hides come from skinning; bones come from skinning, skeletons and the Lich Lord.
- **Crafting.** The bench and the anvil have an **Armor** tab with families. Choose the material (and the stud metal for studded pieces) and see:
  - the chance of success and of exceptional work;
  - the finished weight, protection and durability;
  - the requirements.
  
  Exceptional pieces protect a little more, last longer and carry their crafter's name.
- **Durability and repair.** Armor wears where it is hit. A broken piece stops protecting but is never destroyed. A repair at a higher skill is less likely to lower the maximum durability.
- **Weight.** Weight is shown in weight units. You can carry 40 + 3.5 × Strength (215 at Strength 50), worn gear included. The backpack has no slot limit.
  - Above 75 %, sprinting costs more stamina.
  - Above 100 %, you are slower and cannot run.
  - Above 125 %, you cannot move until you drop something.
  
  Pickups and purchases that would overload you are refused.
- **Backpack.** Search, seven sorts, filters, split and merge stacks, and an encumbrance bar. A pack of hundreds of items still scrolls smoothly.
- **Tooltips everywhere.** Point at an item (tap on a phone) in the backpack, on the doll, in the crafting window, at a vendor, in loot or at the bank. The tooltip shows:
  - armor family, slot and material;
  - protection, weight, Strength, Dexterity and meditation;
  - durability, quality, crafter and value;
  - a green and red comparison with what you wear.
- **Vendors** sell the pieces in iron and plain leather. Old one-piece suits are no longer sold.
- **Saves move to v7.** A worn or stored v0.24 suit becomes its pieces. Material, quality, crafter and wear are kept. The old save is kept once as a backup.
- Details: `docs/equipment/STATUS.md`. Missing art: `assets/equipment-icons/missing-icons.json`. Your character's look in the world does not change with equipment yet.

## v0.24.1 — the seven missing inventory icons

- **Backpack icons v1.0.1.** The heavy crossbow, battle axe, mace, war axe, kryss, spear and the dry wick (the Quaywarden's *A Light for the Quay*, the storm-drowned Shore Beacon) now have painted icons instead of a category glyph. Every item in the game has its own icon.
  - The supplied 64 px PNGs (`assets/backpack-icons/v1.0.1/icons_64/`, branch `assets/missing-inventory-icons-v1.0.0`, commit `332a654`) are pasted into the atlas unchanged, in the free cells after the v1.0.0 icons; the atlas grows from 1024×640 to 1024×704. The 154 v1.0.0 tiles keep their place and every pixel.
  - `tools/embed_backpack_icons.py` builds the extended atlas and refuses to overwrite an icon that already exists.
- **Icons beside items everywhere.** The same atlas tile now sits in front of item rows on the Character panel (equipped gear), at vendors (buy and sell), in loot windows, at the bank and in crafting (recipe rows show what they make, inputs show what they use). Text, buttons and prices are as before.
- Item stats, prices, equip rules, crafting and quests are unchanged.
- New test: `tests/backpack-smoke/panels.py`.

## v0.24 — everything merged into one build

- One build with every open branch together: the world expansion (v0.23) with Living World phases 1–2 and Anniabreen v1.0, plus the two fixes made in parallel on v0.19:
  - **Gear menu fix (was v0.19.1, #14).** Menu → Gear opens the Character panel again; the weapon line shows the real Second Age swing time. A panel that fails to build now closes cleanly and gives the hotbars back.
  - **Backpack icons v1.0.0 (was v0.19.2, #15).** Backpack tiles, the desktop tooltip and the phone tap card show painted icons for 154 items; stack counts sit on a readable badge. Seven items with no painted icon yet kept their category glyph (heavy crossbow, battle axe, mace, war axe, kryss, spear, wick); they got theirs in v0.24.1.
- The Living World tests read the version from the build itself, and the save-migration test finds the v0.22 build by its commit, so they keep working after the old branches are merged and deleted.

## v0.23 — A bigger world: the Southern Reach, camps and dungeon mouths

- **Twice the land.** The world grew from about 1.9 to about 4 million tiles.
  - **Longer roads.** The four Anniabreen towns are exactly as they were, street for street, but the wilds between them are a third wider. Mynoc to Vespar by the cart road now takes about 104 seconds (was 78); the fork to Mynoc about 91 (was 67).
  - **The Southern Reach**, a new land across a strait, reached by the **Long Causeway** south of the forest fork:
    - **Southwatch** crossroads has a shrine to bind at and return to.
    - **Mirefen** is a swamp of pools and reeds.
    - The **Greyspine** range has cliffs and richer ore.
    - The **Ashen Barrows** is a field of old graves.
- **Eight camps** in the wilds, each marked on the map with a trail to the nearest road:
  - Cutpurse Hollow (road bandits)
  - Greywolf Den (dire wolves)
  - Silkwood (giant spiders)
  - Trollgate (trolls and an ettin)
  - Harpy Roost (harpies)
  - Kragmaw Camp (orcs, behind a palisade)
  - Scalemire (lizardmen and bog slimes)
  - Ashen Barrows (skeletons)

  Their creatures respawn for now. Persistent camp populations that patrol, defend and recover come with the next Living World phase.
- **Five dungeon mouths:** Hollowdeep, Wyrmhold, Liar's Keep, Sorrowstone and Gilt Maw. They are placed, lit and labelled; some are guarded. **They are sealed:** trying one tells you so. Their halls will be built one by one.
- **Saves move to v6.** A character, body, recall rune, shut door or worked ore face in Anniabreen moves with the map, and nobody loads inside a wall. The previous save is kept once as a backup.
- Starting the game takes a little longer (about 1.7 s on a desktop, was 1.0 s) because there is twice as much land to build.

## v0.22 — Living World, phase 2: clock, light and travel

- **The world clock.** A day now lasts two hours of play (five minutes an hour), with dawn, daylight, sunset, night and deep night. The clock under the minimap shows the time and a sun or moon. The time of day is saved; an older save keeps the hour it was at.
- **Day and night.** The light changes smoothly: a warm dawn, an orange-red sunset and a blue night that stays readable. Lamps, forges and fires glow, and doorways are lit after dark. Fire and magic in flight carry light. Dungeons stay dark at any hour. Night Sight now lifts most of the dark instead of turning night into day.
- **A steady simulation.** The world runs in fixed 50 ms steps whatever the frame rate, and movement is smoothed between steps on screen. While the game is hidden, the world waits.
- **Travel.** Characters can now find their way across the whole map:
  - Paths go around walls, trees and water and prefer roads.
  - Doors are opened and closed behind; creatures that cannot open doors stay out.
  - Journeys can include the ferry, the boats, the Quay packet, the moongates and the dungeon stairs.
  - A traveller who gets stuck tries again and, if there is no way, turns back.
  
  In this build only test travellers from the developer panel use it; townsfolk routines and roaming creatures build on it next.
- **Developer panel** behind `?dev` (above).
- New tests: `tests/world-smoke/phase2.py` (36 checks in Chrome) and 33 more node checks in `tests/world.test.js`.

## v0.21 — Living World, phase 1: actors and events

The first step of the Living World roadmap (`docs/WORLD_SIMULATION_MASTER.md`, progress in `docs/WORLD_SIMULATION_PROGRESS.md`). Groundwork only: play is unchanged.

- Every actor has a stable id that survives saving and loading: `player:p1`, `npc:odile-banker`, `npc:wren`, `mon:rat:42`. Creature numbers are never reused.
- Every actor has an archetype (player, civilian, merchant, guard, hireling, criminal, monster, animal, pet, summon) and a controller. The update loop drives actors through their controllers. A tamed creature keeps its id and becomes a pet.
- One damage entry for blows and spells, whoever deals or takes them. A creature, the player or Wren dies exactly once: one corpse, one loot roll.
- Important actions leave structured events with simulation time and actor ids: spawn, removal, damage, death, gathering and crafting. The log holds the newest 256.
- Dungeon chests and dungeon creature types are now the same in every session.
- Saves move to v5, an additive `sim` block. Older saves load unchanged, and an older build still reads a v5 save.
- New tests: `tests/world.test.js` (node) and `tests/world-smoke` (Chrome), including a seeded run that is identical step for step.

## v0.20 — Anniabreen v1.0

- A new world east of Saltmarsh, after classic Britannia's four towns, with original coastlines and streets:
  - **Mynoc** at the head of the valley under the northern ridge: the public forge's chimney is the first thing you see from the south road; smith, ore scales and a bank facing the anvil; miners' cottages to the west; the mine cut into the cliff with timber portal, cart siding and spoil heap, and a walkable first chamber of ore faces (grade 1 at the front, grade 2 at the back).
  - **Vespar** where the river splits into three channels: the road from Mynoc arrives on the west bank by a small cemetery; a stone bridge to Market Island (the bank opens onto the square), a timber bridge to Workshop Island (tailor, tinker, supplies), Customs Bridge to Customs Island (warehouses, fish hall, the harbour), a quay route back via a footbridge, and a footbridge to the east bank.
  - **Brackenwold** split by a narrow channel: fields, stable, ranger hall and ferry landing on the mainland; inn, bank, bowyer and fletcher round an old tree on the island, an archery range behind, and an orchard with the moongate.
  - **Moonglen** across the water from Vespar: harbour, reagent seller and inn, the walled college (bank and mage by the south arch), library and observatory dome through the far arch, a herb-garden loop, and the moongate among three standing stones.
- Roads: forest road from Brackenwold's landing to a signposted fork with a broken watchtower; north to Mynoc, east to Vespar; the ore-cart road Mynoc–Vespar past a waterwheel and **Miner's Cross** (sign: Mynoc Mine / Vespar Docks).
- Travel: the Brackenwold ferry and the Vespar–Moonglen boat both work in both directions with one interaction; the **Quay packet** links Saltmarsh Quay and Vespar. Three public moongates (Miner's Cross, Brackenwold, Moonglen): step in or Interact for a small picker (tap or click, Cancel); you step out on clear ground beside the gate, outside the radius that opens it.
- Walking times at normal speed, measured by the walk-through test: forge → first ore face 19 s · Mynoc forge → Vespar market by cart road 78 s · Brackenwold landing → fork 48 s · fork → Mynoc 67 s · fork → Vespar 77 s · Moonglen harbour → college 24 s.
- Woods and rock fields are passable: trees, rock faces and shrubs block only at the trunk or boulder, Anniabreen woods keep at most one tree in each 3×3 patch, and Saltmarsh's woods and rock outcrops are thinned too.
- The minimap and the full map are both **north-up** with an N marker (the minimap used to be turned 45° to the view). The map shows towns, roads, river channels, ferry and boat routes, moongates and you; on a phone it shows the four town names and travel symbols first. **Fit** frames the land you are on, **World** shows both.
- New characters still start at Saltmarsh Quay; quests, NPCs, encounters and saves carry over. Saves move to v4 (tile-keyed node and survey records follow the wider grid).

## v0.19 — everything together

- One build with every finished feature branch: sound pack v1.0.0 (#2), online web build and area music (#8), audio handoff (#7), bestiary v1 art and creatures (#4, #6) and the graphical backpack (#5).
- Opened straight from disk, the game no longer tries to download sound (browsers refuse it and logged an error for every take); serve the folder or use the online link for sound.
- Second Age combat and First Aid (#9) is in. The sound pack is rewired to the new resolver: a swing or release sound on every attempt (yours, Wren's), one impact per landed blow (flesh, bone, armor, blunt for maces and fists, shield on a parry), a shield or armor sound when a blow is fully absorbed, the ward sound when a spell soaks it, and the bandage sound when an application starts. Wren's hits, fall and return have sound too.
- The backpack card now names the weapon's skill, speed, Strength and hands, and bandages offer Bandage self, Bandage other and Slot other.

## v0.18c — Second Age combat and First Aid (built in parallel, #9)
- Combat skills are now Swordsmanship, Mace Fighting, Fencing, Archery, Wrestling, Parrying and Healing. Each weapon uses its UO profile: real dice, speed, STR, hands; the pack names its skill.
- Hit chance is your weapon skill against the defender's; Tactics, Anatomy and Strength set damage; armor absorbs part of each blow; a shield parries at half your Parrying; player recipients take half. Maces and war hammers drain stamina and wear armor.
- Swing speed comes from the weapon and your current stamina (quarter-second ticks, 1.25–10 s). One swing timer: a ready swing survives a target change, an unequip or a held spell; equipping during recovery restarts it.
- Bows and crossbows reload while you move but need you to stand still to aim; one arrow or bolt per release; the shot lands a second later.
- First Aid: bandage yourself (15 s; poison 18 s) or another (5 s; poison 6 s; resurrection 10 s). Cure at 60/60, resurrect at 80/80. Blows make your fingers slip. The application is saved with the game.
- Wren, a sellsword at the plaza, follows you on request, fights by the same rules, and can be bandaged or brought back from a ghost.
- Old saves migrate once (snapshot in `shardfall.save.v1.precombat`); merged points wait on the Skills page. Details: `docs/combat/STATUS.md`.

## v0.18b — Bestiary v1 (built in parallel with the music v0.18)

- Eleven creatures from the bestiary pack are in the game data and renderer: orc, ettin, troll, lizardman, gargoyle, earth elemental, giant spider, dire wolf, harpy, slime and the Lich Lord (boss).
- Sprites follow the existing combat states: neutral when standing, the walk cycle while moving, the wind-up pose for the whole telegraph and the impact pose on the strike resolution, then recover. Facing is locked from the telegraph to the end of the swing.
- Sheets are drawn untouched (no outline, tint or alpha cut), so the Lich Lord's turquoise rim and gold glints show as painted.
- Not yet: spawn placement, balance (stats are provisional placeholders), dedicated death art. Corpses use the standard bones. To see one, run `__SF.spawnMon('lich_lord')` in the browser console.

## v0.18 — online play and music

- The game is now a small web page (3.7 MB instead of 22 MB) published on GitHub Pages. Sounds are separate small files (2.1 MB in all instead of 14 MB) that download quietly after the first tap.
- Music: the five Saltmarsh tracks play by area — town, shore, road, marsh, ruins — with a soft crossfade. Each track downloads only when you first reach its area. Menu → **Music on/off**, remembered.

## v0.17 — sound pack v1.0.0

- 107 recorded sound events replace the old synth beeps: weapons by family timed to the contact frame, distinct impacts (flesh, bone, armor, blunt, shield), creature alerts, wind-ups and deaths, magic, gathering, crafting, loot, UI, quests and sparse ambience.
- World sounds pan with the view, fade with distance and stay silent for hidden foes and rooms out of sight. Up to 14 voices; mute is remembered; audio starts from your first tap or key press and pauses in the background.
- Kit building doors now open and close (Interact, E or tap the door), block movement when closed, and are remembered in your save. Older saves load with every door open.
- Footsteps follow the surface: timber piers and floors, stone, grass, dirt, sand, mud and shallows. A cobbled quayside now joins the piers to the plaza road.

## v0.16 — Cancel cast

- A dedicated **✕ Cancel** button appears above the hotbar while a spell is being prepared or held, with the time left. During preparation it counts as an interruption (half the mana, reagents back); a held spell is let go unused, with the normal 0.35 s recovery. Esc does the same.

## v0.15 — Magery: the Eight Circles

- The 64 classic spells replace the launch book: Shardfall names and chants, 1998 reagent recipes, eight new reagent items, sign art in the book and on the hotbar.
- Spellbook item: learn a spell by adding its scroll; cast from a scroll for a two-circle easier check. Magic starters get 10.0 Spellcraft and Lesser Mend + Arcane Arrow.
- Tap a slot to prepare (mana and reagents reserved), the spell is held for 3 s, then tap a target to release. No automatic targeting; a wrong tap keeps the spell.
- Resistance uses the recipient's Wardcraft; damage follows the book's dice and Focus formula. Fields, runes and gates, summons, wards, hexes and boons work in the world.
- Old saves migrate once (snapshot in `shardfall.save.v1.premagery`): genuine equivalents move to the new book and hotbar; launch-only spells like Sable Curtain keep working from old bars.

## v0.14 — crafting guide, build step 1

- Nine metals and seven woods as materials; each coloured ore, ingot and log has its own item ID.
- Rocks and trees roll a regional specialty per generation, deplete and refill on a timer, and persist in the save. Survey reveals stock and, at the gate, the material.
- New crafting screen: category → recipe → full preview (inputs, metal, tool uses, success and exceptional odds, failure cost), batches of up to 20.
- Exceptional quality, metal durability and mass, 100-use work tools, guide repair formula.
- Quests: Dena's *A Vein by the Water* (Mining) and Mara's *Holdfast* (Blacksmithing), a Guilds journal tab, tracking arrow and map pins.
- v1 saves migrate to v2 automatically; the original is backed up to `shardfall.save.v1.backup`.

Next: guide steps 2–4 (full smith pattern table, woodworking and carpentry, order boards).

## v0.259 — Ambient sound and generated music

Second score: nine new original cues (lute, harp, flute, recorder and soft strings) now play by place and time of day: towns at night, meadows, moonlit wilds, roads, the harbour, inns, dungeons, Wyrmhold and Abeerdoom's court. Each cue plays through, then another from the area's list takes over, never the same one twice in a row; the five older cues stay in the mix. The cues add about 13 MB of MP3 masters (about 11 MB of AAC for the web build) and load only when an area asks for them. The synthesised moods below stay as the fallback. See `docs/Shardfall_Audio.md`.

The world now sounds like where you are. Wind, surf, crickets, a town's murmur, the chatter of an inn and the weight of a dungeon run as continuous layers that fade into one another as you walk, with sparse birds by day, owls at night, frogs in the marsh, drips and distant stone underground, forge clangs near the smithies and the clink of mugs in inns. Three generated pieces of music join the five recorded tracks: a slow dungeon score (every dungeon but the Sunken Bell), a night score for the wilds, and a lute jig inside inns that is never the same twice; a fight brings a sting and a low pulse that duck the music while it lasts. Options has separate **Ambience** and **Music** volume sliders. All of it is synthesised in the browser: no new downloads, no credits spent. Nothing changes in saves or online play. Docs `docs/Shardfall_Audio.md`; test `tests/ambience-smoke/run.py`.
