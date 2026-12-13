# Herald adverts (SBX-7)

Row SBX-7 of [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md): a player pays a town's crier to call their words, so shops, public houses,
guild drives and trade offers can be found without a search window. Overhead speech stays the only chat: no window is added.

## What a player does
At any town bank (Abeerdoom, Mynoc, Vespar, Brackenwold, Moonglen, the Quay) the bank panel shows **Town crier**. Write 8 to 90
characters, choose **1 hour (50 gold), 6 hours (225) or 24 hours (700)** and hire. The fee comes from the bank's gold first, then the pack.
The town's crier then cries "Hear ye! *Name* bids me cry: "…"" on his flavour turns whenever someone is in earshot, in turn with the
other adverts of that town. Every second flavour turn is an advert, so news, the hour and ships keep two thirds of his calls.

## Rules
- One advert per account per town; three live per account; six per town; five minutes between two hirings.
- Words are cleaned like overhead speech, quotation marks softened, and refused if they swear, carry a slur, a web address, shout (over
  60 % capitals) or are not words. The list is short on purpose (whole words for ambiguous ones: "cockatrice" is a beast); a Game Master
  removes what slips through.
- Murderers (red) are refused, as shopkeepers refuse them. A disguised character's advert carries the name they show.
- An author may call their advert off at any time. There is no refund for a call-off or a Game Master's removal.
- Adverts are the realm's, not the crier's: he introduces each with the hirer's name, so no advert can pass for the crier's news.

## Gold
The fee is a **sink** (journal category `herald`). It is small beside repairs and stable fees and does not change the 25 to 40 % sink
target of [GOLD_SINKS.md](GOLD_SINKS.md); changing the fees needs the owner.

## Abuse path
Players report an advert through the help menu ("Report a player", the hirer's name is in the line). Game Masters with the `notice`
permission list every advert with its author's account and remove any (`GET /api/gm/heralds`, `POST /api/gm/heralds/:id/remove`,
audited as `gm.herald_remove`).

## Offline
Not built: a crier has no audience in a one-person game, and the notice board already serves the offline player's own memory.

## Follow-ups
- Pay for the advert at the crier himself (a keeper post for criers) instead of the bank.
- Name the advertiser's town or house automatically once public houses (SBX-2, PR #482) are in: "…at Halden's hall".
- A refund path for a Game Master's removal if players report mistakes (a `gm_grant` today).
