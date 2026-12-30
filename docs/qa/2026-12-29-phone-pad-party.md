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
- **Where:** windows about 1024 to 1100 px wide (for guests up to about 1100, their bar has one more button) and the handheld size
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

**Regression test for all five:** `tests/layout-smoke/online_hud.py`, run by `tests/layout-smoke/run.py` (CI job "layout"). It fails on the
old build and passes on the new one.

## Asked for separately: "Sprint threw me off my horse" (reported on v0.362)
**Not reproduced on v0.366.** Staged: a made character with 2,000 gold beside the stablemaster on the online realm. Everything after
that was touch: buy the horse, tap it, Ride. Then 14 taps on Sprint standing (its middle, edges and corners), 20 while riding with the
stick held by the other thumb, and 8 upright: 42 of 42 stayed mounted. A line dropped for 7 s kept the horse too. Dismount does
dismount. Dismount now stands 52 px above Sprint; it was close to it until v0.364, so a missed tap is still the likeliest cause.
This has not been tried on a real iPhone.

@@JOURNEYS@@
