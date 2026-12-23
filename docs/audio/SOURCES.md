# Where the sounds come from

The game is public and may take donations or subscriptions, so every sound must be free for commercial use. One line per file from pack
v1.1.0 on. The v1.0.0 pack was made for this game with its own SoundFont; the music is listed in `assets/music/`.

| File (`assets/audio/sfx/`) | Source | Licence | Heard and approved |
|---|---|---|---|
| `magic.heal_01_v1.1.0` | la-sfx-skill preset `power_up_fantasy_harp`, seed 1 | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.heal.great_01_v1.1.0` | la-sfx-skill preset `say_wow_wand_chimes`, seed 1 | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.fireball_01_v1.1.0` | la-sfx-skill `explosion size=0.35 debris=0.15 distance=0.1` | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.fireball.fly_01_v1.1.0` | la-sfx-skill `pass_by seconds=0.6 speed=0.9 weight=0.3` | made by code; tool MIT | Asmax, 2026-12-23 |
| `world.fire_01_v1.1.0` | la-sfx-skill `fire seconds=8 crackle=0.6 pops=0.4 --seed 4` | made by code; tool MIT | Asmax, 2026-12-23 |

la-sfx-skill: https://github.com/latentastronaut/la-sfx-skill, commit e62c3e9. It makes sound with numpy; nothing of the tool is in the game.
