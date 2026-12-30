# Playtest: phone, controller and a two-player party (2026-12-29)

Phase 2, journeys 8 (touch), 9 (controller) and 10 (party) of the owner's "adversarial real-player QA" brief, with the Phase 4
evidence for every confirmed fault.

**Build:** v0.366, commit `77ac0c80`, unmodified, for all play. **Where:** a private realm (`tests/e2e/realm_server.ts`, `LIVE=1`: the
living world, PostgreSQL 16), headless Chromium, one browser per player. The live beta was not touched.
**How:** four new characters made in the creator, played at the same time and in real time with the device's own input only: touches
(two-finger where needed), a controller's buttons and sticks through the Gamepad API, or keys and mouse. No teleport, no GM, no
gifts, no finished quests. One separate staged probe (Sprint on horseback) is marked as such.
**Emulated only:** the phones (844×390 and 390×844, touch, 2×) and the controller. No real iPhone, Android phone, Steam Deck or
pad was used, and Safari on an iPhone was not tested.

## Confirmed faults, all fixed in this PR

### PMG-01 Online, your own bandage gives no sign that it is running (medium, high for newcomers)
- **Where:** every online player, every device.
- **Steps:** play online, lose more than half your health, press the bandage.
- **Expected:** the "Bandaging self" bar under your feet, the slot lit, and the help line quiet, as offline.
- **Actual:** nothing for the 15 s, and the errand card goes on saying "Hurt? Press F to bandage yourself". Pressing again is answered
  "You are already applying a bandage" (27 times in one archer's log). A newcomer who follows the line stands still and stops fighting.
- **Cause:** `owUseNews` (`src/online.js`) wrote the server's words into the log but never set `P.bandage`, which the bar, the slot and
  `src/newtips.js` read.
- **Fix:** `owBandNews`: begin, slip and done keep `P.bandage`. Somebody else's hands on you do not start or end your own. Death, a
  dropped line and a lost "done" clear it. Only a picture: the server still does the healing.
- **After:** on a realm with the new build the bar runs and the slot is lit ([picture](img/2026-12-29-phone-pad-party/bandage.jpg)).

### PMG-02 The Chat log button lies under the online bar (medium)
- **Where:** windows about 1024 to 1100 px wide and the handheld size
  (Steam Deck, 1280×800). New in v0.366.
- **Steps:** play online at 1024×768. Look for Chat log beside the minimap and press where it should be.
- **Expected:** the chat log. **Actual:** the button is hidden and the press lands on **Leave world**
  ([before and after](img/2026-12-29-phone-pad-party/chatlog.jpg)).
- **Cause:** `#b-heard` stands in the top row, where the centred `#owbar` reaches (`src/head.html`).
- **Fix:** online, between 621 and 1400 px wide and in the handheld size, it stands below the bar. Phones are unchanged.

### PMG-03 Upright phone: the target frame covers the errand's help line (low to medium)
- **Steps:** hold the phone upright, have an errand with a help line, tap a person.
- **Expected:** both can be read. **Actual:** the frame lies over the end of the line
  ([before and after](img/2026-12-29-phone-pad-party/target.jpg)).
- **Fix:** while somebody is selected the errand card keeps to its own side (`src/head.html`).

### PMG-04 A party invitation shuts the window you have open (medium)
- **Steps:** open the bank on one phone. Another player beside you sends a party invitation.
- **Expected:** the bank stays, as it does for a guild invitation. **Actual:** the bank is replaced by the invitation, with **Accept** close
  to where **Deposit all gold** was a moment ago ([picture](img/2026-12-29-phone-pad-party/invite.jpg)). The code does the same to a shop
  or a trade. Anybody could do this to anybody.
- **Cause:** `owPartyNews` always called `openPanel('party')`; `owGuildNews` already waited.
- **Fix:** the same rule as for guilds. The log says "Press Party on your own target frame to answer", and while an invitation waits that
  frame shows Party first, so a phone shows it without opening ⋯ (`src/online.js`, `src/hud-ui.js`).

### PMG-05 Upright phone: Cancel for a held spell stands where your friend or foe stands (medium)
- **Steps:** as a mage on an upright phone, prepare Lesser Mend with a party member about 2.6 m to your right, tap them.
- **Expected:** they are mended. **Actual:** "You let Lesser Mend go.": the tap lands on Cancel
  ([picture](img/2026-12-29-phone-pad-party/cancel.jpg)). The same happens to a creature in reach on that side.
- **Fix:** upright, Cancel stands at the screen's edge between Interact and Attack (`src/head.html`).

### PMG-06 An archer out of range is told to walk up and strike (low)
- **Steps:** with a bow in hand, press Attack on a creature out of bowshot.
- **Expected:** "Out of range: move closer." **Actual:** "Walk up to it: you strike by yourself."
- **Cause:** `armedLine` (`src/game.js`) asked the weapon for `type` and `ranged`, which weapons do not have. **Fix:** it asks for `ammo`.

**Regression test for all six:** `tests/layout-smoke/online_hud.py`, run by `tests/layout-smoke/run.py` (CI job "layout"). All pass on the
new build. The layout checks (02, 03, 05) were run on the old build and fail there; the others call functions this PR makes reachable
for tests, so they cannot run on the old build, where the faults were seen in play.

## Asked for separately: "Sprint threw me off my horse" (reported on v0.362)
**Not reproduced on v0.366.** Staged: a made character with 2,000 gold beside the stablemaster on the online realm. Everything after
that was touch: buy the horse, tap it, Ride. Then 14 taps on Sprint standing (its middle, edges and corners), 20 while riding with the
stick held by the other thumb, and 8 upright: 42 of 42 stayed mounted. A line dropped for 7 s kept the horse too. Dismount does
dismount. Dismount now stands 52 px above Sprint; it was close to it until v0.364, so a missed tap is still the likeliest cause.
This has not been tried on a real iPhone.

## The three journeys

| At | Phone (Tamsin, swordsman, sideways) | Controller (Gareth, smith) | Party (Aldric, archer, keys; Hanna, mage, upright phone) |
| --- | --- | --- | --- |
| 5 min | First quests to the king done by touch, 0 deaths; the Stolen Letter paid at 5.6 min | Rats and the king done; the Stolen Letter at 8.7 min, 0 deaths | Invited, accepted on the phone; "In Good Company" for both; Hanna died once to the letter thief, back in 2 s |
| 15 min | Barracks and Cemetery Gate paid, leather worn, first purchase, map, journal, lessons seen | Leather put on and A Blade for the Watch paid with the D-pad alone | Shoulder to Shoulder and the footpads done together |
| 30 min | Footpads paid; bank deposit and withdrawal; said a line and read it back in the chat log; every window opened and shut | First ore, bar and dagger; repaired it with a kit; all paid | Both killed in the cemetery (drowned skeleton, ghoul), carried to the healer, restored; first spell; a trade with a changed offer |
| 60 min | To Brackenwold on foot, Wolves Past the Fields paid, a road bandit beaten, the phone turned while walking; 8 errands done, 0 deaths | Mynoc by moongate, Ore for the Forge paid, back by moongate, the cemetery skeleton beaten; 9 errands done, 0 deaths | Brackenwold by moongate and ferry together, Tamsin joined, a boar and wolves; line drops, a reload, the leader leaving; Aldric killed by a wolf when out of arrows; 6 and 5 errands done |

### Passed
- **Phone:** joystick, taps on people, foes and ground, Sprint, Say with the keyboard, bag, gear, spells, skills, help, options,
  bank, shop, map, journal; a second tap on a bar button shuts its window; turning the phone in play.
- **Controller:** every opening quest, equipping, crafting, repair, claims and moongate travel with buttons and sticks alone.
- **Party:** invite, accept, decline, a third member, places on the minimap, shared quest credit, Lesser Mend on a
  friend, travel together by moongate and ferry. A trade refuses an Accept given on an offer that has just changed.
- **Connection:** a drop of 7 to 8 s kept the place, the horse, the party and the errand. A reload came back to the same spot
  with the same gold and errand.
- **Client and server:** 0 to 2 position corrections in the whole session, no page error, no console error of the game's own.

### Player experience, not changed
- **A reload or a break of more than 10 s ends a newcomer's party.** A Greenhand leaves the world after the 10 s grace, and leaving the
  world leaves the party (`World.remove`, `partyGone`); a party of two is dissolved. As designed (`docs/server/LOGOUT.md`), but on a
  phone a call is enough. Suggestion: hold a member's place for five minutes. (Built 2026-12-30: `docs/server/SOCIAL.md` "Parties".)
- **After a reload the start page puts the gold button on the offline "New character"**, also for somebody who was playing online a moment ago.
- **Controller, A on a chosen enemy only logs "Selected".** The attack is RT + X, while Space on a keyboard attacks. An owner decision.
- An archer who runs out of arrows in the wild is told "You have no arrows" at each attack; the help line does not say where to get more.
- An item in the bag is 8 to 13 D-pad presses away.
- The arrow to somebody indoors far away is labelled "The door · 937 m" and does not name the person or town.
  (Handed over: PR #1007 changes it.)
- Lesser Mend on a friend writes no line for either player; only the health bar moves.
- After "Offer 1" in a trade the rest of that stack cannot be offered until the first is taken back.
- On a sideways phone a quest message covers the action bar for a few seconds, and the same line is in the log.
- The footpad errand is not offered to a new mage (it needs Tactics 10), and nothing says so.
- "Bind keys" stands on a phone's action bar in the joystick's area, where there are no keys to bind.

### Balance, seen but not judged
- Four newcomers starting on the same square draw each other's rats: lowest health 12 to 27 of 60 to 75.
- Self-bandaging at Healing 0 mostly fails.
- Quests paid the two busiest characters about 155 gold each in the first hour. The riding horse costs 550.

### Suspected, not confirmed
- Impersonation: a player may take a townsperson's full name (our archer is "Aldric Vane", as the king's chamberlain is called). Whether
  that can mislead anybody was not tried.

### Not tested
Real devices and Safari on an iPhone; looting a party member's body (all four were Greenhands, who keep their belongings); bandaging a friend; the
controller's legacy layout by hand (the gamepad suite covers it); a party in a dungeon.

## Checks run on the new build
`online_hud.py`, `layout-smoke/run.py`, `layout-smoke/hud.py`, `gamepad-smoke/run.py`, `gamepad-smoke/layers.py`, `world-smoke/guidance.py`, `keys-smoke/run.py`, `check-build.py`.
Not run here: the Safari-engine suite (WebKit is not installed in this container; CI runs what it has).

