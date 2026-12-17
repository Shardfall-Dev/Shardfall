# Anniabreen Online — Gameplay audit III (2026-12-17)

## Scope and reproducibility
Latest main pinned at b80523386758189912ad2a272fc2452a2522f54f. Since preceding audit head adbc9cab only #633 (load role outcome reporting) merged; gameplay source v0.315 is unchanged. Executed locally against repository terrain, authoritative World, rules adapter, population and economy, with isolated seeded worlds. No live service or PostgreSQL traffic, no real browser/manual UI, no network capacity certification. Each cohort runs concurrently within its own World; 600 simulated actors across 3 separate 200-actor workloads, not 600 simultaneous connections. Skill/equipment/positions and faction membership are fixture setup; commands are real World entrypoints.

## A3-01 — P2: Veil rejected on standard bearer nevertheless consumed
Confirmed in two executable variations (caster casts on another bearer; bearer casts on self). World.cast prep with magery.44, real spellbook, mana and reagents; force success for deterministic repro; faction swear and standard take via banner book fixture, verify standardBound. Release at carrier then immediately retarget a valid character. 
Expected: refusal, no concealment of carrier, prepared spell remains held, recovery unchanged, no released event, retarget succeeds without extra mana/reagents.
Actual:
- refusal: "A standard bearer cannot be hidden. The spell is still held."
- held: null
- readyAt changes from -1000000000 to 2.15 (other bearer case)
- released event emitted: true
- retry: "No spell is held."
- self carrier remained visible (correct)
Source: server/src/world/world.ts release(), around L1303–1360. Concealment carrier validation happens after clearing g.held, setting g.readyAt and emitting released. Move the validation into the preflight before committing the spell; check worn charms and spell scroll path, preserve normal standard anti-concealment, never refund on actual successful cast, don't modify PvP law or combat balance. Test self/other, normal valid target, invalid out-of-range/LOS and charged charm/scroll edge cases. Verify client held UI remains synchronized. Severity proposed P2 (combat resource loss, not an exploit allowing hiding).

## A3 workload observations
- 200 mages: 600 spell preparations, 593 successes, 7 ordinary fizzles. Lesser Mend 199/200, Rebounding Armor 196/200 (auto-released, not manually released), Fleet Agility 198/200. 1600 reagent units exactly checked, mana at prep checked, effect verified. 4706 spell-related sink deliveries (not unique casts), no captured World errors.
- 200 tamers: 200/200 accepted and tamed rats with grandmaster skill, 200 stay, 200 follow, 200 JSON save/remove/rejoin restorations, unique IDs, one foreign order refusal, zero captured errors. No database claim.
- 200 more tamers competing for 100 rats: all 200 tame commands accepted; all 100 animals had one owner, zero duplicated pets, all 100 losing tamers refused when trying to order the winner's pet, no captured errors.
- Existing regression selection across 30 files: 225/225 passing; includes alchemy, banner-traps, banner-war, chest-spells, craft-quality, craft-tools, craft, greenhand, journeys-mage, journeys-tamer, magic-loot, magic, pet-care, pet-depth, pet-revive-integrity, pet-slots-restore, pet-spells, pet-trade, pets-campaign, pets, pvp-pets, pvp-spells, qa506-ward-procs, summons-spells, summons, travel-matrix, travel-spells, travel, veil, wards.
- New standalone probes: 3 passing, 2 intentionally failing reproductions of the same P2 defect. No production files edited.

## Run
From repo root, use the project's installed TypeScript test runner (e.g. `npx tsx --test tests/qa/2026-12-17-audit3-*.test.ts`). Local execution used Node 24 with a compatibility loader because the full dependency install was unavailable. The uploaded probes were rerun with their final paths and reproduced the same results. The two failure cases are intentionally red; fix before moving into normal CI. Other tests should remain green.
 
## Policy clarification, not a confirmed bug
Greenhand beneficial player-target spells check criminal/murderer standing; beneficial pet targets and area effects that reach pets do not consult the pet owner's standing in the same way. Current explicit owner rule speaks about grey/red characters, not their pets. Ask the owner whether aiding a criminal's pets is allowed; do not make a balance decision or label an exploit without confirmation.

## Release gate
Complete A3-01 fix and independent retest. These isolated gameplay runs do not certify hosted 200 WebSockets, live DB durability, desktop/mobile input, or launch readiness. Run on a dedicated staging realm with auth, persistence, real protocol and diverse actions (no load on public play realm without approval). Keep previous audit #637 open issues tracked separately.

## Fix and retest (2026-12-17, Claude)
- A3-01 reproduced on main v0.316 (ed2c7c8) with both probes red: `held: null`, `readyAt` -1e9 -> 2.15, `released: true`, retry "No spell is held."
- Fix: `World.release` checks the standard bearer with the other target checks, before the held spell is cleared, recovery starts or `released` is sent (the page drops its held spell only on `released`, so client and server stay in step). The later check is removed. Other release paths (travel, fields, summons, Unveil, chests) already refused before spending.
- After the fix: probes 5/5 (`held` kept, `readyAt` unchanged, no `released`, retarget succeeds); the audit's 30-file selection 226/226 (225 + the new `veil.test.ts` case); `npm run test:unit` 1201/1201; `npm run typecheck` clean. The three 200-actor workloads: mages 593/600 landed (7 fizzles, 0 errors), tamers 200/200 tamed/stay/follow/restored, contest 100 owned, 0 duplicates, 0 errors.
- Greenhand and criminals' pets: confirmed. Single-target friendly spells (Lesser/Greater Mend, Cure Venom, the boons, Ward of Protection, Night Sight, Veil) on another player's pet, and Circle of Cure / Circle of Protection reaching pets, never check the pet owner's standing; Veterinary works only on your own pets. Owner decided 2026-12-17 17:06 UTC: same rule as for players. Built: `World.ghAidPet`, used in `release` (friendly single-target spells) and in `cureArea` / `protectArea`; test in `tests/server/unit/pvp-rules-pl05.test.ts`.
