# Environmental sprite placement standard
Existing art lives in src/envkit-art-town.js and supporting envkit art; use actual registry ENV_SPR / ENV_COL. Source tdHas, tdRad, tdFree, tdPut, TD_SWAP and KBUILD. Do not invent a new asset ID in data unless it is registered and tested.

## Registry and placement contract
Each placed composition has stable id, district, zone, purpose, source asset id, world position, orientation/front vector, occupied footprint from actual collider, visual footprint (including canopy), walk-through flag if truly decorative, service/seat interaction point if applicable, protected route clearance, layer/occlusion group and optional visual variants. Maintain separate visual and collision footprints. Store composition id in debug output, not persistent player data. Determine orientation from existing sprite frames; if absent, choose composition orientation compatible with artwork or create an approved rotated variant; never rotate a 2D iso sprite arbitrarily. No nondeterministic placement. Use seeded choice only inside named slots. Repeated regeneration and server export must agree.

| Existing ID / family | Where allowed | Required composition / avoid |
|---|---|---|
| td_stall_produce, td_stall_fish, td_stall_cloth, td_stall_bread, td_stall_meat, td_stall_pottery | Market, appropriate shop frontage | 2–4 grouped stalls, aligned trading face, 2+ tile customer standing strip, rear stock; fish by waterfront if appropriate; no bank forecourt |
| td_fountain | Civic or enclosed garden | Single focal piece, circulation ring measured from collider, 2–3 seats face inward, edge planting; never stack with well/statue |
| td_statue_king, td_statue_knight, td_statue_lion, td_obelisk | Civic axis/castle | One focal monument or intentional flanking pair, no competing scattered monuments, avoid generic obelisk where no lore |
| td_bench_wood, td_bench_stone | Fountain, garden, waterfront rest bay | Orient toward view or social activity, keep standing clearance behind/front as relevant, not middle of thoroughfare |
| td_lantern and other existing lamp art | Streets/doors | Use one family per district; paired at important doors if compatible, rhythm from real street segments; keep path clear |
| td_flowerbed, td_planter_box, td_shrub_round, td_shrub_flowering, td_tree_small, td_tree_small_b, td_tree_blossom, td_tree_planter | Garden edges, residential frontage, civic boundary | Compose 2–5 accents in edge bands, canopy away from door/sightline, flowers in deliberate groups not scatter |
| td_barrels, td_crates, td_sacks, td_handcart, td_cart_wheel | Warehouses, shops, taverns, artisan service yards | Cluster against wall/rear of trader, reserve loading path; no random barrels in square or public door front |
| td_flower_cart | Florist or market edge | Named trading slot, face accessible customer area |
| td_notice_board, td_signpost | Bank, inn, junction, actual service entrance | Visible from approach, readable interaction space, preserve existing noticeboard identity |
| td_well, td_trough | Residential yard or stables | Practical access, do not use as additional civic focal point when fountain present |
| td_hay_wagon, td_hay_bales, td_hitching_rail | Mews, stable yard | Group by animal care use, avoid gate and bridge lane |
| td_veg_plot, td_washing_line, td_chicken_coop, td_beehives, td_pig_pen | Domestic back yard | One coherent household function per yard, fence/edge if available; keep home door route clear |
| td_firewood, td_hide_rack, td_fish_crates, td_butcher_block | Appropriate trades | Match adjacent service and keep workstation access |
| td_banner_red, td_armor_royal, td_weapon_rack, td_shield_display | Royal, guard and trade interiors | Use ceremonial or product display, avoid unrelated residential use |
| td_shelf_cloth, td_dress_form, td_shelf_potions, td_alchemy_table, td_herb_rack, td_jewel_table, td_scroll_shelf, td_shelf_provisions, td_cask_rack | Matching shop | Maintain counter and entrance routes, do not cover other interactive furnishings |
| td_stocks, td_rubbish | Law or back service area | Use sparingly where context justifies, not as ornamental civic clutter |

## New assets: only if actual gaps remain after pilot
P0: directional bench or stall variants (only needed where existing orientation blocks composition), door threshold/marker via existing renderer, reusable low planting edge. P1: matching hanging shop signs, stone planter borders, small fence corners, low hedge, subtle paving boundary (preserve cobblestone). P2: optional market canopy variant, seat idle, fountain animation, smoke and banners. For each gap report current asset alternatives, footprint, four/eight orientations actually needed, expected cost and visual sample. Use Blender reusable geometry and existing palette first. Only art-producer calls Ludo after owner approves priced batch per AI_TEAM_ROUTING. No bulk generation.
 
## Placement acceptance
Inspect 05-placement-patterns.svg. A well-composed space has clear edges, intentional landmark, legible circulation, logical relationship to adjoining building, usable interaction apron, and a small set of complementary props. Check generated sprites at actual zoom on desktop and phone, not only top-down. Use debug overlay to label composition and rejected slots. Fail if a placement is physically walkable but visually blocks a service door or if a storage cluster has no plausible service building. Never substitute arbitrary objects when a slot rejects; skip and report.
