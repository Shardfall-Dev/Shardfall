# Anniabreen Online rare finds and collections

Design proposal for Asmax and Claude. Builds on [the rare drops plan](RARE_DROPS_PLAN.md), [rare decorations](RARES.md), [ground finds](GROUND_ITEMS.md), [magic loot](MAGIC_LOOT.md), [rare coats](RARE_HUES.md), [pet quality](PET_QUALITY.md), [pet deeds](PET_DEEDS.md) and [riding](MOUNTS.md). The [standing decisions](../STANDING_DECISIONS.md) govern every batch. Keep the existing rarity tables and rules as the baseline.

## What players come back for

- **An evening out.** A traveller can follow evidence of a recent event, recover an unusual object or learn where to try next. A trip can end with ordinary goods and a story. A rare is a surprise.
- **A collection with a point of view.** Decorate a home as a shipwright's room, a miner's lodge or a camp kitchen. A few showpieces and ordinary crafted furniture should look good together. A collector can pursue one theme or trade into another.
- **A find worth telling someone about.** A named cloak, a distinctive creature or an unusual relic can travel through trades, estates and recoveries with its own history. Long-term goals come from scarce originals, alternate sources and player demand.
- **Several ways to play.** Give gatherers, explorers, tamers, dungeon parties and traders different things to find. Anyone can buy or barter for a tradeable find. Avoid daily participation locks, mandatory sets and reward chains that funnel everyone to one boss or timer.

## Four reward lanes

| Lane | What is scarce | What players get |
| --- | --- | --- |
| Prestige items | Rare, very rare or ultra rare originals from the existing framework | Unique decoration, lore, visual clothing and cloaks. Clothing keeps the normal equivalent for its slot. Collections confer no power. |
| Ordinary useful goods | Local supply, tools, skill and materials | Practical goods from crafting and the existing economy. Good weapon and armour demand stays with skilled makers. |
| Magic curios | Unusual appearance or finite utility through the existing magic item rules | Prestige curios can have harmless presentation effects. Any practical enchantment belongs to the separate magic lane and needs its own balance review. |
| Rare mounts | A genuine wild animal encountered and tamed | Distinct appearance, riding silhouette and provenance. The first proposed non-horse mount matches the riding horse's mobility and restrictions. Rare coat and pet quality remain separate systems. |

## Proposed content to place against the existing tables

Treat these as design entries. Map each one to an existing planned or shipped counterpart before creating a definition. Keep bosses, NPC law, fishing yields and normal crafting supplies as they are until approved work calls for a change.

| Collection | Candidate finds | Where the story comes from | Role |
| --- | --- | --- | --- |
| Harbour Cabinet | Pilot's Sounding Stone, Quay Lantern Plaque, Stormglass Bottle Rack | Fishing or a documented coastal aftermath near the Quay or Vespar. Use maritime objects with a reason to be there. | Small shelf pieces and one display piece |
| Cart Road Table | Mynoc Weigh House Token, Vespar Cloth Seal, Hale's Road Pennant | A witnessed shipment or a recoverable cache tied to a real incident. A seal comes from that shipment's recorded contents. The pennant is a cosmetic pattern, separate from Hale's actual kit. | Trade keepsakes and wall decor |
| Deep Workshop | Redbell Maker's Gauge, Hollowdeep Shift Board, Last Shift Lantern | Mynoc mining and Hollowdeep. Keep an existing rare lantern rather than publishing a second definition with the same story. | Desk, wall and floor pieces |
| Ashfen Hearth | Reedwork Trivet, Camp Cook's Ladle, Low Ember Mantle | Ashfen gathering and an abandoned camp when that system is ready. Visible camp clues can lead to the site without a map pin. | Kitchen display and an ordinary-stat cloak |
| Bell Archive | Salt-Stained Bell Rubbing, Tithe Ledger Clasp, Tide-Etched Bell Miniature | Sunken Bell exploration and authored finds. Avoid duplicating existing boss trophies. | Study set with a showpiece |
| Cloth and colour | Rain on Slate Cloak, Vespar Weave Shawl, Abeerdoom Procession Sash | Existing clothing drop families and appropriate human sources. Use the same slot stats as their ordinary equivalents and require supported rendered layers. | Social wear and paperdoll display |

**Rarity by role.** Rare finds give a collection its foundation. Very rare pieces distinguish it. Ultra rare pieces are optional showpieces. A display can feel complete without the ultra rare. Map items into the current tiers only after checking other rewards competing for the same source. Avoid adding ultra rare rolls to beginner routes simply to inflate traffic.

**Provenance.** Use server-issued identity and audited origin where supported. Separate historical discovery from current possession. The proposed journal for objects is optional, private by default and gives no power or currency. Moving or selling an original does not create another copy or change where it was found. Show character details only according to an approved privacy rule. Keep rare animal coats out of the item catalogue and any discovery checklist, as already decided.

## Magic that stays inside its lane

The existing magic system already has charged wands and charms, modifiers and slayers. Leave their tables alone in the first batch. Avoid attaching combat modifiers to named rare cloaks or collectible gear.

| Candidate | Use | Guardrail |
| --- | --- | --- |
| Bell Desk Lantern | A click changes the colour or animation of its flame on display. | No increase in sight range or reveal. Works as prestige furniture. |
| Tideglass Paperweight | Shifts its surface when examined. A caption describes the effect for players who cannot distinguish the colour. | Presentation only. No fishing, crafting or treasure bonus. |
| Last Light Charm | Possible practical sidegrade using the existing identified, finite-charge Night Sight effect. | Existing spell behavior only. Review against current charged loot, reagent demand and dungeon visibility. No extra effect while worn. |
| Unusual old wand | An existing charged effect in a visually distinctive, identified casing. | Review as ordinary magic gear. Keep its useful life finite and its spent casing free of benefits. New combat effects, recharge rules and drop chances require separate approval. |

Keep perfect crafted equipment legitimate. A named drop cannot claim a player maker, and a boss cosmetic cannot roll a top crafted base. Test stacked effects and repeat use against the existing pipeline. Reject any proposal granting extra travel speed, hidden-target information, PvP reliability or a required advantage in gathering or crafting through rare possession.

## Rare wild mounts

Today the rideable registry has one species, the horse. Pack horses and pack mules already have a different role. Keep horses available through current sources and make the first alternate a distinct species to tame, with the same mounted pace, stamina rules, follower cost, dismount risk, combat effects and restrictions as the riding horse.

| Candidate | Habitat and encounter | Approval gate |
| --- | --- | --- |
| **Fircrest Stag** | Proposed first mount. A large antlered grazer in forest clearings beyond Abeerdoom's protected starter grounds, initially surveyed on the routes beyond Mynoc. Ordinary herd tracks can lead into the search area. Taming uses the existing skill flow. | Verify habitat, safe approach, saddle proportions, antler readability and the correct mounted combat profile. Use the existing deer animation as reference only. |
| **Slateback Ram** | A sturdy horned mountain grazer beyond Mynoc's mines. Search open slopes and grazing shelves reachable without blocking the mine or road. | A separate silhouette and mounted rig. No climbing or knockback bonus. |
| **Mirestrider** | A proposed long-legged marsh grazer in the outer Ashfen marsh, found on firm reed banks. Its long stride is visual. | Approve the species and animation before development. No deep-water travel, pathing shortcut or terrain immunity. |

Prototype one species only, with one approved habitat and support for unmounted, walk, gallop, idle, saddle and dismount states. Asmax owns the Blender renders. Use properly rendered rider position and equipment overlays. Verify mobile readability before adding coat variants. A rare encounter must preserve the same animal through tame, ride, stable, deed, trade, recovery and restart. Reuse existing pet bonding and follower rules. Test skill failure, a competing tamer and a failed deed transaction. Taming threshold, spawn frequency and interactions with the existing pet-grade system are owner calls.

## Supply, identity and monitoring

- Record each issue by definition, source family, region and stable event or spawn-cycle key. The same committed opportunity cannot issue again after restart. Separate origin records from current holder and discovery credit.
- Limit issuance at the source. A specimen can be discovered on several routes across its range, subject to the same budget. Design away from predictable restart timers and fixed camping spots. Keep existing world finds on their own rules.
- Follow actual item and pet custody through trade, inspection, a locked-down display, death or an approved recovery. An NPC cache cannot safely carry tracked valuables until Living Wilderness has its atomic transfer path. Preserve the economy's existing treatment of rare items and pet deeds.
- Measure issued, held, in transit, retired and unresolved units. Watch one source dominating supply, unattended spawns, missing display items, loss on restore and reward concentration. Compare crafting sales, repair demand and stable demand before and after the batch. Set tolerances with Asmax using baseline results. Do not silently tune scarcity or compensating payouts.
- Publish no release date or promise of availability. Keep GM inspection roles and source details private.

## Delivery order and acceptance

1. **Reuse audit.** Map these proposals to existing rare definitions, source tables and available scenery. Pick one region, one small decoration group and one cloak. Verify display lock-down, trade, inspection and full-loot identity. Use existing art wherever it already fits.
2. **Quiet discovery pilot.** Add one approved find to a region with an existing valid source. Show ordinary evidence to a novice and better direction to a tracker. Test missed opportunities, two competing players and restart at issuance and pickup. Test connection loss during transfer on disposable PostgreSQL.
3. **Magic presentation pilot.** Add one optional animated display with a text cue. Prove it has no stats, effects or sight change. Consider a separate finite utility item only after a comparison of current magic sources and explicit approval.
4. **Mount pilot.** Implement the approved non-horse species after riding assets are ready. Run the full pet lifecycle, side-by-side travel timing against a horse, combat, gates, dismount, logout and failed transfer tests. Keep cosmetic colour and existing pet grades independently observable.
5. **Expand by region.** Add sources in small PRs after measured supply and independent review. Accept each batch only after persistence, accessibility, economy and art checks pass. Use the same disabled-admissions recovery rule as Living Wilderness.

**Recommended first approvals.** Start with the Deep Workshop collection built around one verified existing find, the Fircrest Stag as the first alternate mount concept, and presentation-only magic for the first batch. Decide practical magic separately after seeing how the current gear performs. Leave reward rates, live activation and art sign-off with Asmax.
