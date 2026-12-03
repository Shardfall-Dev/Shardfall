# Shardfall — Anniabreen narrative masterplan
Draft 0.1 | 2026-12-03 | Design proposal, not approved canon or shipped functionality

## 0. Contract
An inhabited world with a history, not a compulsory campaign. Every character arrives in Abeerdoom as an ordinary person. Skills, travel, trainers, combat, crafting, trade, housing when implemented, dungeons and future PvP must never depend on story completion. No chosen one, levels, talent tree, story-exclusive best-in-slot gear, mandatory dialogue, daily story chores or cutscenes. Quest prompts are opt-in, dismissible, and never auto-accept. No persistent HUD tracker unless selected. No global reset of the living world because one character completes a chapter. Narrative reveals context, not permission to play. Keep first-time skill hints, optional trainer lessons and royal audience distinct. Players may skip, pause, abandon and return without penalty. Existing player saves remain valid.

Source baseline: main had Shardfall_v0.139.html at inspection, with merge train #246 and tutorial integrity #225 open. Read AGENTS.md, CLAUDE.md, STANDING_DECISIONS.md, docs/design/ABEERDOOM_SKILL_TUTORIALS.md, DUNGEONS.md and relevant source before implementation. Existing spell, item, actor, zone and quest IDs win; do not rename, move or replace a landmark to fit lore. Abeerdoom is the sole new character start; Lord Scottish is the exact king name; Anniabreen is the realm. Existing towns and planned dungeon names below are repository names, not imports from other games. Verify implementation status in main; this document does not imply planned dungeons are already playable. No Ludo credits or assets required for first phase. Public repo: full design spoilers are visible to readers of this file; never advertise this as spoiler-free. If confidential twists matter, owner should store them privately instead.

## 1. Creative direction
Grounded medieval fantasy (roughly 70%), supernatural mystery (20%), disturbing darkness (10%). Warm lamps, crowded markets, skilled artisans, credible government and working farms contrast with unsafe roads and ancient ruins. Fear comes from the familiar behaving strangely, not constant apocalypse. The question is what civilization owes the people whose sacrifices made it possible. Humor, recipes, love letters, gossip, folk songs and domestic history make the world worth saving. No lifted Ultima plots, virtues, characters, factions, terminology or prose.

### Canon timeline (proposed)
- Before 0 AS (After Shardfall): independent kingdoms discover Heartstones, crystalline deposits capable of storing impressions of memory and carrying magical energy. Engineers, miners and scholars build the Weave, an underground network linking deposits. It helps transport, communications and magic, but effects are uneven and knowledge remains limited.
- Year 0: a network-wide ritual fails; earthquakes, flooded settlements, fractured deposits and restless dead. The event is called the Shardfall. Cause disputed. The original builders had tried to contain accumulated dangerous memory echoes, not simply generate power.
- 1–86 AS, Long Silence: famine, isolation, migration, undead outbreaks and destruction of records. Survivors adapt local wards and rebuild.
- 87 AS, Five Banners: surviving settlements establish a defensive and trading compact (names/signatories subject to mapping with town canon; the term does not limit the number of present towns).
- 164 AS, Founding of the Crown: Abeerdoom becomes seat of a united kingdom; competing local traditions survive.
- 289 AS, Red Schism: a forbidden movement resurfaces, eventually becoming the Crimson Tithe. It argues that the living owe the dead a debt and that sacrifice can restore or command the Weave.
- 317 AS, present: Lord Scottish reigns. Prosperity and ordinary unrest coexist; shipments go missing, graves stir and old instruments behave oddly. Do not assign age or ancestry to the king without owner approval.

### Internal writer truth (spoilers; working proposal)
The Weave's memory echoes were side effects of engineering, not proof of reincarnation. The builders routed unstable echoes into isolated containment chambers. A coalition of officials knowingly authorized a dangerous transfer from failing chambers to occupied districts to protect the capital and trade routes. They underestimated the spread; the disaster destroyed regions and much of the network. A later royal archive withheld the evidence to avoid renewing regional war; today's king did not cause the original event, and his precise knowledge is left open until the owner decides. The Tithe has recovered incomplete instructions and interprets them as a way to resurrect the dead. It can amplify echoes but cannot reliably restore a person. Daemons and other supernatural creatures already exist in the setting: the Tithe's bargains are real, but the network is not an explanation for all species or all magic. Never make a playable Heartstone ore, gear tier, mandatory fuel or skill without a separate balance decision. Public-facing facts: the Shardfall happened; fragments exist in historical accounts; competing explanations exist. Witness claims are fallible, and at least two independent pieces of evidence should support major reveals. Echoes cannot read minds, reliably predict futures, or restore souls. A living character retains agency.

## 2. Geography as history
| Place | Identity and local questions | Lore delivery (existing locations first) |
|---|---|---|
| Abeerdoom / Crownlands | Capital, two banks, palace, King's Mine, cemetery; prosperity built on unevenly distributed risk | royal proclamations, bridge toll accounts, Chapel of Rest grave registers, dock manifests |
| Mynoc | Practical mining and smithing culture; contracts, safety, debt and missing miners | shift records, forge marks, ore samples described in books, miners' tavern songs |
| Vespar | River trade, island merchants, salvage and information | ledgers, invoices, ferry notices, manifests, conflicting accounts of Gilt Maw |
| Skara Bryn | Seafaring community, boat repair, fishing, tides and family memory | weather logs, letters, old fishing charts |
| Moonglen | Magical scholarship, rival schools, cautious researchers | marginalia, debate transcripts, experiments, map fragments pointing to Liar's Keep |
| Saltmarsh / Ashfen | Flooded settlements and survivors' traditions; bell as warning not villain | salvagers' notes, bell maintenance, ruined plaques |
| Southwatch / Southern Reach | Frontier watch, traders, road patrols; shortages and practical politics | guard dispatches, caravan schedules, requests from camps |

Verify town identities against current geography and actual services; these are writing briefs, not orders to rebuild towns. Every city cemetery remains beginner-friendly by existing rule; local names and epitaphs give it history. Every settlement needs at least one benign local concern unrelated to the Shardfall. Every town gets two recognizable recurring residents, one place-specific custom, one readable document and one small optional job. Never place lore props in doors, roads, moongates, shrines or existing spawner positions.

## 3. Factions (proposed; no new mechanical reputation in first release)
- Crown and Watch: lawful administration and safety; tension between public stability and open records. Not automatically heroic or evil. Lord Scottish is a living political figure, not a final boss.
- Lantern Collegium: scholars preserving conflicting sources; some favor restricted access to dangerous knowledge. Possible Moonglen contacts; name and positions provisional.
- Guild of the Deep Ledger: miners, smiths and merchants who want reliable contracts and safer workings; disagreement over closing profitable mines.
- Keepers of the Last Light: burial attendants, healers and families who protect the dead and the bereaved; do not replace existing chapel or House of the White Hand identities.
- Crimson Tithe: existing Wyrmhold cult, humans using ordinary NPC appearance and existing demon allies. Believes lost lives can be recovered or owed. A militant cell exploits that belief. No forced membership, real-world religious references, or gore beyond existing settings.
Narrative affiliation, dialogue and voluntary reporting can exist before a faction system. No reputation stat, PvP flag, guard hostility, vendor lockout or skill gate without separate approved design. NPCs have conflicting duties; not all faction members share an opinion.

## 4. Launch story: The Names Beneath the Bell
Target: 30–60 minutes optional introductory investigation, depending on travel and reading. No mandatory dungeon, no minimum skill/stat, and no need to have visited the king first. Chapter 1 should use Abeerdoom only; its own resolution is satisfying even without future episodes.

Opening: an ordinary arrival. A registrar at an existing reachable public location offers a sealed notice: a shipment of memorial tablets was returned, including one whose inscription lists someone as dead before their recorded birth. The player can ignore it or speak to the relevant clerk. Provisional character Mara Vale is an archive clerk, not a replacement for existing named NPCs; prefer an existing suitable clerk if present, or a new stable NPC with legal path/availability after verification. No forced arrival cinematic. First-minute hint prioritizes selected skill teachers; separate modest story invitation via NPC or noticeboard, not an intrusive popup.

| ID | Quest | Giver / actions / resolution | Proposed reward |
|---|---|---|---|
| lore.ch1.01 | A Name Out of Place | Optional accept at clerk. Read the returned memorial transcription, compare with the public grave register; choose which discrepancy to ask about. Evidence records are in safe public space, with cemetery excursion optional. | 5 gold |
| lore.ch1.02 | What the River Brought | Ask an existing dock worker or manifest clerk, inspect a returned crate receipt; alternate archived statement if worker is off duty. Link it to an abandoned salvage route, not a new mechanic. | 10 gold |
| lore.ch1.03 | The Uncounted | Compare testimony from a burial attendant with an old maintenance note. Optional daylight cemetery-margin investigation, or obtain a copied rubbing from the attendant. No combat required. Never require grave desecration or dangerous night spawns. | 5 gold, copy of the note if book UI exists |
| lore.ch1.04 | A Matter for the Crown | Submit copies to clerk for public record, request private review, or keep them and decline reporting. Each ends the chapter; optional royal audience may add a line later without being required. Do not alter court quest flags. | 10 gold for any resolution; personal journal record |
| lore.ch1.05 | The Road to Ashfen | Optional lead, not a requirement: a maintenance ledger mentions Sunken Bell. Add text to journal only when asked. No reward for repeatedly reading/untracking. | none |

Rewards are placeholders subject to economy review; total 30 gold once per character, no equipment or power rewards. No story quest XP system. Story steps are conversations, readings and evidence inspection using existing interactions or a small shared interface. No fetch grind. All clues have a reason to exist. Every clue has stable ID and original location; if a movable NPC is missing, provide a documented alternative. All routes to chapter closure equal in mechanical reward. Player-facing opening dialogue:
Clerk: "You can make your way in this city without ever speaking to me again. But if you have a moment, I have a name that will not fit its grave."
Player: "Show me the record." / "What is the work worth?" / "Perhaps another day."
Attendant: "I know the graves. I don't know the dead. There's a difference."

### Optional profession perspectives
Existing skill tutorial plan stays canonical for lessons, trainers, counts and rewards. After a normal lesson, a smith might see an odd maker's mark; a miner hears an old safety warning; a mage receives a researcher’s note; a fighter hears a cemetery rumor; a fisher finds a reference to the bell; a tailor sees dates sewn into a mourning cloth. These are one-time optional rumors or book pointers, not additional skill requirements or new loot rolls. No story content mandatory after tutorial, no lore objectives tied to training, no separate combat class path. Other professions can learn the same facts via public copies, trade or dialogue.

## 5. Long-term episodes (each independently skippable)
- Chapter 2, The Bell That Never Rang (Ashfen, Sunken Bell): maintenance log, witness stories and an anomalous date. Bellkeeper optional; a noncombat archive copy gives story facts, never boss loot. Reveal: bell signaled pressure failures, not an invasion.
- Chapter 3, The Weight of Iron (Mynoc / Hollowdeep): work orders expose impossible shipments and a sealed shaft. Hollow Mother remains an existing boss. Reveal: miners were told to keep a failing system open. Trade/crafting alternatives use ordinary supported actions with no exclusive advantage.
- Chapter 4, A Crown of Glass (Moonglen / Liar's Keep): contradictory royal decrees and forged signatures; False King unchanged. Reveal: copies were circulated to disguise responsibility.
- Chapter 5, Gold Against Silence (Vespar / Gilt Maw): accounts trace compensation paid to some families and denied to others. Gilded Wyrm unchanged. Reveal: officials transferred risk away from profitable districts.
- Chapter 6, The City of Names (Sorrowstone): a memorial list and personal letters disclose that people were knowingly left in harm's way. Lich of Sorrowstone unchanged. Handle grief with restraint.
- Chapter 7, The Debt of the Living (Wyrmhold): Tithe propaganda, internal dissent and ancient containment instructions; Archdaemon unchanged. Reveal the incomplete ritual and its danger. Players can preserve and publish evidence, submit it to authorities, or leave it unresolved. The realm persists and content never disappears. No requirement to kill final boss to use any sandbox system.
For every dungeon maintain existing tier, depth, resource, creature/boss and travel rules; do not add story locks to stairs, loot, veins or entrances. Surface copies can be less atmospheric but contain the same essential evidence. Difficult dungeon expeditions remain valuable through ordinary existing loot, not story power. Personal epilogues and letters vary, not shared-world state. Further optional independent mysteries can concern smuggling, family disputes, local monsters, voyages, ancient craftsmanship or politics without referencing the Shardfall.

## 6. Readable books and documents
A small book is a real object or stationary readable surface, with title, author or anonymous attribution, in-world date, text, provenance and optional clue IDs. Distinguish reliable records, rumors, fiction and intentionally unreliable testimony internally, not by an immersion-breaking label. Read is separate from take. Books placed in public locations remain readable if players steal, destroy or trade portable copies; only allow portable items after integrating existing item, weight, theft, save and trade rules. Never spawn infinite sellable copies. No writing by players in first release. No automatic quest acceptance or skill gain when reading. Journal can record discovered titles and clue facts without requiring inventory ownership; optional reading history by character. Mobile typography, page navigation, scalable text, close without losing controls, keyboard escape, accessible read labels. Keep short text 40–120 words; larger books 200–600 in pages. Do not create a giant modal that covers the entire desktop.

### Ready-to-edit initial texts (original)
**B01 — A Short Account of the Shardfall** | Archivist Elian Marr, 302 AS | Capital archive | public history
"In the last days of the old kingdoms, the roads were crowded with wagons carrying stone beneath canvas. Men who knew the reason are not among those who lived to tell it. On the third night, the wells shone. By dawn, the southern shore had moved, and names familiar to every merchant were missing from the maps. I have been asked whether the old kings were fools or criminals. Our records allow me to answer neither. I can only say that the people who buried their children had not been consulted."

**B02 — The Bellman's Pocketbook** | Anonymous maintenance worker, final entry before 0 AS | Ashfen salvage copies | evidence
"First bell: the needle returns. Second bell: shut the western feed. Third bell: all workers above ground. A deputy says we must leave the feed open until the convoy reaches the capital. He is not the man who sleeps above this chamber. I have written his instruction on the reverse of the work order. If he changes his mind tomorrow, let the ink remember."

**B03 — A Letter Never Sent** | Nessa to her brother, undated, around 0 AS | burial archive | personal
"Dear Arven, Father insists the mine will reopen by harvest. I told him I would rather have him home with half a purse than underground with a full one. He laughed and asked whether I would feed us on opinions. I have mended your coat. The blue thread was dear, so you had better wear it until it falls apart. Come home before the rains. I am tired of writing to empty rooms."

**B04 — The Deep Ledger, page 17** | Quarry office copy, pre-0 AS | Mynoc | evidence
"Twenty wagons dispatched. Nineteen received. Loss entered under ordinary breakage. No compensation payable to workers temporarily assigned below the lower gate. At the request of the receiving office, the original manifest is to be retained separately. Clerk's note: a wagon can be replaced. I do not know the account in which the four missing men are to be entered."

**B05 — On the Nature of Echoes** | Sera Venn, 246 AS | Moonglen study | theory, not certainty
"A stone repeats what I said yesterday, yet will not answer what I ask today. It imitates grief without knowing whom it mourns. The distinction matters. If my instrument speaks in the voice of my mother, I may wish to believe that I have found her. Wishing is not evidence. I have sealed the instrument and asked my colleagues not to test it upon the recently bereaved."

**B06 — The Price of a Loaf** | anonymous baker, 315 AS | tavern or market | daily life
"Water before flour, and salt after the first kneading. A good loaf needs time more than cleverness. A customer from the palace asked whether I blessed my bread with magic. I said the only spell I knew was paying my miller before he came to collect. He bought two loaves and paid for one. Royal education must be a marvelous thing."

**B07 — The Red Testament, fragment** | anonymous Tithe copy, after 289 AS | late cult site | propaganda
"They have written our names in their books as losses. We are not losses. We are debts. The Crown builds bridges over waters that remember our mothers. We shall remind it that every stone in its walls was purchased with a life. Trust no scholar who says the voices are empty. What man of learning can prove his own soul?"

**B08 — The Returned Tablet** | present-day transcription, 317 AS | Abeerdoom records office | Chapter 1 clue
"Return entry 42: memorial tablet, no claim made. Inscription reads: 'Edrin of the lower gate, died 12 Frostwane, year 18.' Matching register entry: Edrin, son of Mara of Eastbank, born year 21. Either the tablet belongs to another person, or one of these records has been altered. Do not release to family until checked."
Writer note: Edrin is a fictional proposed historical person; the registrar must recognize the possibility of mistaken identity. No date impossibility proves supernatural activity.

**B09 — The Ferryman's Rule** | boatman proverb collection, 309 AS | Skara Bryn / Vespar | daily life
"Count heads before coin. Count oars before heads. Never call a man a coward for waiting out the wind. When a stranger asks the depth of the river, tell him the depth at your own landing and no further. The river does not read maps."

**B10 — The Notice from Eastbank** | clerk copy, 317 AS | Abeerdoom noticeboard | Chapter 1 clue
"Returned cargo: three bundles of slate, one crate of damaged brass fittings, one wrapped tablet. Source listed as southern salvage. The seal was unbroken. The dock office has retained the shipping slip. Payment held until a claimant is found."

Additional launch target: 12 readable texts total (10 drafts above, plus verified chapel register excerpt and capital proclamation). Later: 35–50 across towns and dungeons, including cookery, craft guides, humor, children's tales, maps, local legends and conflicting histories. Do not make all books clues. Proposed date-month name Frostwane needs calendar review; until accepted use ordinary numbered days. Books do not state unimplemented gameplay as fact. Never insert UO text. Keep public player wiki spoiler-light, with hidden/clearly warned lore index and no fabricated shipped content.

## 7. Side quests and ambient narrative
- A missing apprentice: locate a living NPC via two testimonies, not combat mandatory.
- The Bridge Toll: compare two legal receipts; choose which office gets a copy, with no economic manipulation.
- A Smith's Promise: deliver a normal commissioned item using existing recipe verification; no repeatable reward arbitrage.
- A Quiet Grave: return a family note; no cemetery kill requirement.
- A Ferryman's Last Trip: ask about a missing passenger, optional lawful travel.
- An Honest Weight: compare weights/receipts through supported interactions; no forced crime.
Each has one local motive, two plausible viewpoints, a clear voluntary end and standard economy review. Rumors are short, contextual and throttled; don't spam overhead chat or conflict with active combat. Existing world sim keeps moving. Use existing actor schedules and stable IDs, not permanent new copies of named actors. A player may investigate through direct conversation or archival fallback. No quest arrow to every book; use real directions and opt-in tracking. No mandatory quest log clutter, no forced map icons everywhere.

## 8. Implementation contract and staged queue
Inspect existing quest/journal and actor interactions in src/game.js, tutorial docs and current PRs first; extend rather than duplicate. Shared declarative definitions should have stable ids, contentVersion, prerequisites (story only), giver anchor/actor ID, step IDs, supported action filters, evidence IDs, alternatives, texts, journal summary, reward and per-mode availability. Keep canonical facts separately from character testimony. Validate references and localization-ready string keys. Proposed schema is a contract, not an order to create a particular filename: book {id,title,author,date,pages,placementRefs,clueIds}; quest {id,version,steps,prereqs,reward,mode}; player state {accepted,completed,claimed,stepIds,discoveredClueIds,readBookIds,choiceIds,trackedQuestId}; migrate existing saves, never infer completed old quests from inventory. Books stored in definitions, not duplicated in saves. No secrets in browser or public repo. Consider bounded personal state, no arbitrary client progress online.

Offline first; online later only for server-authoritative interactions. Client sends accept/read/interact/claim intent. Server validates actor/evidence existence, state, distance, current step and character. Deduplicate action IDs and atomically grant one-time rewards with claim record; online cannot trust offline progress. No shared town takeover, destroyed public book or phased dungeon per player. Existing online availability rules apply; label offline-only and don't show broken offers. Preserve story and quest availability through NPC schedules, reload, death, abandonment and old saves. Abandon clears active tracking but not legitimately discovered lore or already claimed rewards; reaccept resumes from safe validated evidence, never remints gold. All paid item/skill mechanics remain independent. No write-player-books, voice acting, Ludo, new map area, new enemies, reputation mechanics or campaign completion systems in launch scope.

| Stage | Deliverable | Model & effort | Gate |
|---|---|---|---|
| N0 | Owner reviews canon and names; map existing quests, actor ids, placements, open PRs, and book reader capabilities | Sonnet medium | no code; report gaps and conflicts |
| N1 | Minimal opt-in journal/reading primitives if absent, save migration only if required, mobile reader | Opus medium for state; Sonnet medium separate UI thread if necessary | old save, skip path, reader controls and book references tests |
| N2 | 10–12 public readable texts and safe placements in current maps, no dungeon prerequisites | Sonnet medium (Haiku low for mechanical copy after review) | placement, pathing, readability, no lore spam, no reward loops |
| N3 | Chapter 1 five offers, alternate safe evidence routes and one-time rewards; no forced path | Opus medium for state/integration; Sonnet medium for text | all endings and offline smoke matrix |
| N4 | Town rumors and six independent local stories, one town per PR if needed | Sonnet medium | existing actor schedules and economy intact |
| N5 | Chapter 2 first; each later dungeon episode a fresh PR only once relevant dungeon available | Sonnet medium content, Opus medium only if mechanics changed | no dungeon locks or global state changes |
| N6 | Authoritative online parity when dependencies are ready, separate server work | Opus medium | persistence, replay, race and restart tests |
Follow CLAUDE.md: max four builder threads plus exactly one Haiku merge queue, no Fable without approval, one task per fresh session, builders open PR and stop after triggering CI, merge queue handles waiting and versions. Do not use parallel threads editing the same quest/save/UI files. No gameplay version bump for this design-only branch. Update player wiki in feature PRs only for shipped behavior.

## 9. QA / release acceptance
Fresh character of every starting template can ignore story, leave Abeerdoom, train, buy/sell, craft, fight, gather, travel and enter permitted dungeons without accepting or completing it. Old characters retain quests, items, skills, bindings and location. Story can be accepted before or after tutorials, hidden, paused, switched, abandoned/reaccepted, and resolved with every choice. No story flag influences equipment, ore, spell availability, combat or PvP. Inspect each quest on desktop and phone; confirm no modal blocks movement or controls after close. Test off-duty/dead/moving NPC, missing clue, no combat, full inventory, offline reload, death, duplicate clicks, lost portable item, sequence changes and duplicate reward claims. Validate all placements against current map, collision, existing paths, visibility and safe routes. Check that public book surfaces remain accessible. Test new and old saves with migration/backup if changed. Run repo fast checks, relevant browser/world smoke and build verification per current workflow; online later tests two simultaneous claims, disconnect between claim and response, restart, forged read and impossible distance, per-character isolation. No unsupported mechanics advertised. Record results with evidence; no simulated tester claims. Release fails if sandbox skip path breaks or story permanently locks existing content.

## 10. Claude handoff
Read this file and existing tutorial, dungeon, standing-decision and routing documents. This is proposed lore pending owner's approval. Start with N0 only: compare main and open PRs, list existing quest/story state, actual book reader support, map and actor identifiers and conflicts. Keep Abeerdoom as start and Lord Scottish exact. Return a short implementation plan and cost-sensitive sequence; do not create code, spend Ludo credits, change game version, modify world geometry, or merge this design. Once owner approves, assign each subsequent stage a separate fresh thread and explicit model/effort. Keep every chapter voluntary and independently skip-safe; the core sandbox must be playable without touching the narrative.
