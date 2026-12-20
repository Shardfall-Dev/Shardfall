# Rare finds from loot, scenery and encounters

Research and design note for Asmax and Claude. This extends the acquisition options in [the rare drops plan](RARE_DROPS_PLAN.md) and [the ground finds design](GROUND_ITEMS.md). The supplemental collections proposal is in PR #797. Use the existing prestige tiers and ordinary item rules. This draft proposes neither a change to the live tables nor final drop rates.

## What the sources support

| Reference | What collectors valued | What to bring into Anniabreen |
| --- | --- | --- |
| Fruit baskets and kitchen clutter | A 2016 UO Second Age community runebook describes routes for recurring pickups, including fruit baskets, candles, mugs, jars and rope. An earlier price thread describes the fruit basket being camped despite many copies in circulation. The runebooks themselves were traded. Listed waits describe that community shard, and some timings were disputed in the thread. [Routes](https://forums.uosecondage.com/viewtopic.php?t=65353) · [Collector discussion](https://forums.uosecondage.com/viewtopic.php?t=11792) | A mundane object recognizable in its natural setting can anchor a collection. Preserve the pleasure of recognizing it. Rotate among suitable sites and vary availability so a coordinate and timer do not settle the outcome. |
| Black sandals and unusual clothing | Second Age marketplace threads distinguish blessed, unblessed and grandfathered variants. Collectors wanted to trade gold and other rares for them. The 2017 buying thread also discusses a separate dye route on that shard. Two collector lists put true-black sandals under spawning rares, while the marketplace threads distinguish different versions in circulation. The lists leave the sandals' precise source unspecified. These accounts cannot settle one original-era black-sandal drop rule. [Variant price check](https://forums.uosecondage.com/viewtopic.php?t=66904) · [Grandfathered distinction](https://forums.uosecondage.com/viewtopic.php?t=54693) · [Buying thread](https://forums.uosecondage.com/viewtopic.php?t=67451) · [Collector list](https://forums.uosecondage.com/viewtopic.php?t=57621) | Let a visibly distinct finish or cut make ordinary footwear coveted. Keep the equivalent slot stats and normal full-loot treatment. If ordinary dye can visually match it, the item record and tooltip still identify the authentic find. |
| Museum pieces and dungeon props | The official UO guide lists both ordinary-looking objects and powerful equipment among later dungeon artifacts. Examples of the former include books, lamps, a saddle and a brazier. They use varied spawn intervals and a Stealing requirement. [Official list](https://uo.com/wiki/ultima-online-wiki/items/artifact-collections/artifacts-doom-stealable/) · [Skill guide](https://uo.com/wiki/ultima-online-wiki/skills/stealing/) | Use place-specific visual finds and widely spaced opportunities. Apply the existing access rules to protected property. Leave unowned scenery pickups open to ordinary exploration. |
| Historical and event provenance | Second Age collectors separated recurring spawns, event rewards and server-birth pieces in trade. The distinction could matter even for the same object type. [Collector discussion](https://forums.uosecondage.com/viewtopic.php?t=11792) | Preserve origin in trade and display. Keep the first content batch repeatable. Any strictly limited event edition needs a separate owner decision. |

**Source boundary.** UO Second Age is a player-run shard and its economy and rules are evidence about that shard. The official dungeon guide describes later systems. UO Renaissance's own site and forum returned service errors during this research. Exact Renaissance-era or Renaissance-shard acquisition rules for these two items remain unverified. Historical names are retained here only as references. All proposed in-game names, assets and lore are Anniabreen's.

## Three ways to find one

| Source | When the opportunity is evaluated | Example candidate | Ownership boundary |
| --- | --- | --- | --- |
| Random authoritative loot | Once at the eligible reward event, after the existing loot eligibility rules. Restrict each table entry to a setting and source family that make sense. | **Sootstrap Sandals**, ordinary-stat footwear with soot-black straps and contrasting red stitching. A very rare Ashfen outlaw keepsake. | Persist the outcome and item ID with the corpse or other authorized reward holder. Reopening or reloading it shows the same contents. |
| Random world pickup | One persisted offer for a group of authored locations. Sample a suitable empty anchor, such as a dock bench, market-side shelf or abandoned outdoor kitchen. Leave it empty most of the time. | **Quayside Orchard Hamper**, a decorative arrangement of local fruit and woven reeds. Use the existing fruit-basket item for the first placement pilot if the design and art can serve both roles. | Reuse the ground pickup and display rules. Respect claim status, collision, town law, occupied houses and player visibility. An old pickup's disappearance cannot remove a player's copy. |
| Encounter find | Once per eligible committed incident, with the selected item or no-find outcome fixed before discovery. | **Vespar Bolt Seal** in recorded cargo, or a **Split-Rim Cask Cup** among genuine abandoned supplies. A clue can lead to the aftermath. | Put the item into an actual holder as part of the encounter outcome. Moving the load moves the same item. Two parties visiting the aftermath compete for the same object. |

Offer selected items through more than one credible source only where the combined issuance budget permits. Give each source a clear reason for finding the object there. A market basket fits a caravan that actually carried it. A technical trade crate never fabricates a prized weapon to sweeten the encounter.

### How to keep the chance very low

Choose the target supply per item across the whole realm first. Measure eligible events per week for each source and sum `eligible events × probability` across all sources for that item. Keep the active offer limit and total issuance ceiling separate. Track total ordinary kills as context, while using only eligible events in the denominator.

An illustrative upper budget is **0.5 expected copies per realm-week of one very rare item** before any ceiling. This is a calculation for discussion. It is not a request to change live rates or a guarantee that an item appears every two weeks.

| Source | Example eligible events per week | Example event chance | Expected copies |
| --- | ---: | ---: | ---: |
| Narrow loot table | 4,000 | 1 in 20,000 | 0.20 |
| Region pickup offers | 200 | 1 in 1,000 | 0.20 |
| Resolved encounter offers | 20 | 1 in 200 | 0.10 |
| Combined | | | **0.50** |

The pickup denominator counts world offers, never individual visits, and the encounter denominator counts eligible incidents, never party members or opened containers. The actual volumes may be very different. Verify them before proposing rates for a real definition. Start with one source per pilot definition so the effects can be measured. Preserve the existing odds until Asmax approves an adjustment.

### Another trip is worth taking

Make things valuable through appearance and local history. A weaver can seek the sandals for a set, a homeowner can display the hamper, and a merchant can barter for either. Use clues that help players choose where to look without naming an active rare or printing a timer. Keep source anchors reusable for ordinary scenery and encounters. Empty attempts, interruptions and missed finds are legitimate outcomes. Reveal the item through the normal world sprite and inspection, including on phone and controller.

## Implementation and evidence

1. **World pickup first.** Reuse the existing rare-spot system and one existing item. Survey a small set of acceptable anchors in one actual region. Preserve the old starter and fixed finds. Test visibility, rights, normal decay and house display before considering a new source.
2. **Clothing loot second.** Review an original stitched footwear variant and confirm the icon, world appearance and equipped layers. Reuse its ordinary equivalent's stats and existing full-loot rules. Require a saved source identity, a race test and recovery through trade and player death. Asmax owns any required character renders.
3. **Encounter source third.** Connect one documented Mynoc–Vespar cargo or Ashfen aftermath. Enable only after the outcome and custody commit together. Validate no double issuance after restart, partial cargo recovery or multiple visitors. Test the same item recovered from the actual source holder.
4. **Report before expanding.** Compare expected and observed issuance by source, unique copies, expiry and recovery, hours until first find, source concentration, repeat claims and shop gold creation. Rare items keep the existing keeper restrictions. Include load and repeated-restart checks on disposable infrastructure. Keep numerical odds, new art, and rollout decisions with Asmax.
