#!/bin/sh
# Assemble the game from src/.
#   ./build.sh 0.18            → Shardfall_v0.18.html          web build (small; sound and music load from assets/audio/web/)
#   ./build.sh 0.18 --offline  → Shardfall_v0.18_offline.html  one big file with every sound embedded, plays from disk; not committed
# The web build needs to be served (GitHub Pages, or `python3 -m http.server` in this folder): opened straight
# from disk the game runs but stays silent. After changing any sound, run tools/encode_web_audio.sh first.
# Order matters: rules (SF) → weapon procs (SF.PROC) → skill engine (SF.SK) → magery rules (SF.MAGERY) → equipment rules (SF.EQ) → attribute locks (SF.STATS) → character creation rules (SF.CREATION) → world simulation core (SIM) → sound pack + player (SFXA) → assets (opens the game block) → magery art → bestiary art → backpack icons → 3D player sheets table (HERO3D) → magic → Anniabreen (world, travel, stretch) → frontier (Southern Reach, camps, dungeon sites) → Living World runtime (clock, light, navigation, dev panel) → ecosystem (species, factions, populations) → town life (homes, routines, patrols, the travelling merchant) → NPC combat (townsfolk as combatants, guards fight back) → law (notoriety, crimes, murder) → NPC adventurers (simulated players) → simulation tiers → law (notoriety, aggression, criminal flags, witnesses, murder counts) → merchant ambushes → camp patrols on the roads, hunting grounds, distant fights → simulation tiers (A/B/C) → game → equipment UI (paper doll, backpack, tooltips) → HUD UI (item tooltip and popup, popup manager, target frame) → character creator UI → tail (closes the game block).
# src/bestiary-art.js is generated: python3 tools/embed_bestiary.py
# src/backpack-icons.js is generated: python3 tools/embed_backpack_icons.py
# src/equipment-art.js is generated: python3 tools/embed_equipment_art.py > src/equipment-art.js
# Painted Human Candidates v0.1 (experimental, ?dev&painted=strict): src/painted-art.js is generated (python3 tools/painted_candidates.py --embed); src/painted.js (SF.PAINTED) is pure; src/painted-render.js draws it before the layered renderer.
# Online play (Server Foundation v1): shared/protocol.js (SF_PROTOCOL, the realtime protocol shared with server/) and src/online.js (accounts, roster, alpha lobby) come right before the creator UI, which hooks them into the title screen.
# Game Master (v0.44): src/gm.js (GM sign-in on the title screen, the in-game GM menu; offline lock is a hash, not security) comes after the renderers, before online play; src/gm-inspect.js (the GM item inspector tab) right after it.
# Equipment appearance: src/gear.js (SF.GEAR, after creation) and src/human-rig.js (HUMAN_RIG) are pure; src/gear-render.js draws them (after the equipment UI).
set -e
V="${1:?usage: ./build.sh <version> [--offline]}"
cd "$(dirname "$0")"
if [ "$2" = "--offline" ]; then OUT="Shardfall_v${V}_offline.html"; MODE=""; else OUT="Shardfall_v$V.html"; MODE="--hosted"; fi
python3 tools/embed_audio.py assets/audio $MODE > .sfx_embed.tmp
cat src/head.html src/rules.js src/procs.js src/skills.js src/magery.js src/equipment.js src/stats.js src/creation.js src/wardrobe.js src/gear.js src/human-rig.js src/painted-art.js src/painted.js src/nameplate.js src/world.js .sfx_embed.tmp src/audio.js src/assets.js shared/chat.js src/envkit-art.js src/envkit-art-world.js src/envkit-art-town.js src/envkit-art-hollowdeep.js src/envkit-art-cemetery.js src/envkit-art-abeerdoom.js src/envkit.js src/envkit-world.js src/magery-art.js src/bestiary-art.js src/backpack-icons.js src/hero3d-art.js src/equipment-art.js src/magic.js src/mynoc.js src/towndecor.js src/anniabreen.js src/frontier.js src/abeerdoom-art.js src/abeerdoom.js src/cemeteries.js src/living.js src/ecology.js src/bestiary2.js src/wilds.js src/townlife.js src/mynoc-people.js src/npcfight.js src/law.js src/adventurers.js src/npcdeath.js src/ambush.js src/patrols.js src/recovery.js src/market.js src/expeditions.js src/tiers.js src/shopicons.js src/game.js src/hollowdeep.js src/equipment-ui.js src/hud-ui.js src/gear-render.js src/npc3d.js src/mattint.js src/painted-render.js src/ui-shell.js src/keys.js src/gm.js src/gm-inspect.js shared/protocol.js shared/collision.js shared/movement.js src/online.js src/creation-art.js src/creation-ui.js src/tail.html > "$OUT"
rm -f .sfx_embed.tmp
echo "built $OUT ($(du -h "$OUT" | cut -f1))"
