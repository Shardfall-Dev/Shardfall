# Where the sounds come from

The game is public and may take donations or subscriptions, so every sound must be free for commercial use. One line per file from pack
v1.1.0 on. The v1.0.0 pack was made for this game with its own SoundFont; the music is listed in `assets/music/`; the soundtrack in use is v2.0.0 (sources in its README).

| File (`assets/audio/sfx/`) | Source | Licence | Heard and approved |
|---|---|---|---|
| `magic.heal_01_v1.1.0` | la-sfx-skill preset `power_up_fantasy_harp`, seed 1 | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.heal.great_01_v1.1.0` | la-sfx-skill preset `say_wow_wand_chimes`, seed 1 | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.fireball_01_v1.1.0` | la-sfx-skill `explosion size=0.35 debris=0.15 distance=0.1` | made by code; tool MIT | Asmax, 2026-12-23 |
| `magic.fireball.fly_01_v1.1.0` | la-sfx-skill `pass_by seconds=0.6 speed=0.9 weight=0.3` | made by code; tool MIT | Asmax, 2026-12-23 |
| `world.fire_01_v1.1.0` | la-sfx-skill `fire seconds=8 crackle=0.6 pops=0.4 --seed 4` | made by code; tool MIT | Asmax, 2026-12-23 |

la-sfx-skill: https://github.com/latentastronaut/la-sfx-skill, commit e62c3e9. It makes sound with numpy; nothing of the tool is in the game.

## Pack v1.2.0

Heard in four clips and approved by the owner, 2026-12-23 ("All sounds. And others same style cause it's excellent"). Every take is cut by `tools/audio/make_pack.py` from the recipe
`tools/audio/pack-v1.2.0.json`, which names the source of every layer. Two sources only:

- **earshot** by Leon Lin, https://github.com/Leonxlnx/earshot, MIT (the notice is kept in `LICENSE-EARSHOT.md`), taken from the npm package
  `@storytype/sounds-earshot` 1.6.1. These are sounds rendered again from recordings, not the recordings themselves. The recordings are all CC0
  or public domain; those behind the sounds used here are credited below.
- **la-sfx-skill** (above), for `magic.bless` and `magic.reveal`.

| Sound | Takes | Made from |
|---|---|---|
| `bear.alert` | 1 | bear-growl |
| `bear.attack` | 2 | bear-growl, lion-roar |
| `bear.death` | 1 | bear-growl |
| `beast.alert` | 1 | lion-roar |
| `beast.attack` | 2 | cat-hiss, lion-roar |
| `beast.death` | 1 | lion-roar |
| `block.shield` | 2 | shield-block |
| `boar.alert` | 1 | pig-oink |
| `boar.attack` | 2 | pig-oink |
| `boar.death` | 1 | pig-oink |
| `bow.release` | 3 | bow-shot |
| `chest.close` | 2 | book-shut, door-close, lock-latch |
| `chest.open` | 2 | chest-open |
| `cow.call` | 2 | cow-moo |
| `cow.death` | 1 | cow-moo |
| `craft.alchemy` | 2 | bottle-clink, bubble-rise, glass-clink |
| `craft.cook` | 2 | pan-sizzle |
| `craft.fletch` | 2 | hit-wood, knife-slice |
| `craft.saw` | 2 | saw-wood |
| `craft.smith` | 2 | anvil-strike |
| `craft.stitch` | 2 | cloth-rustle, scissors-snip |
| `craft.tinker` | 2 | ratchet-wrench |
| `crossbow.release` | 2 | crossbow-shot |
| `daemon.alert` | 1 | elephant-trumpet, fire-whoosh, lion-roar |
| `daemon.attack` | 1 | fire-whoosh, lion-roar |
| `daemon.death` | 1 | elephant-trumpet, lion-roar, rumble-quake |
| `deer.call` | 1 | goat-bleat |
| `deer.death` | 1 | goat-bleat |
| `door.iron.close` | 1 | gate-metal, metal-drop |
| `door.iron.open` | 2 | gate-metal |
| `door.locked` | 2 | lock-latch |
| `door.unlock` | 2 | lock-key |
| `door.wood.close` | 3 | door-close, door-slam |
| `door.wood.open` | 3 | door-creak, door-open, lock-latch |
| `fish.cast` | 2 | splash-small, swish-cane, swish-stick |
| `fish.catch` | 2 | splash-plunge, splash-small |
| `gather.chop` | 3 | hit-wood, knife-chop |
| `gather.forage` | 3 | step-grass, step-leaves, twigs-snap |
| `gather.mine` | 3 | anvil-strike, break-rock |
| `gather.treefall` | 1 | step-leaves, tree-fall |
| `ghost.alert` | 1 | scream-person, wind-gale |
| `ghost.attack` | 1 | rise-reverse, scream-person |
| `ghost.death` | 1 | scream-person |
| `harpy.alert` | 1 | parrot-squawk, wings-flap |
| `harpy.attack` | 2 | crow-caw, monkey-screech |
| `harpy.death` | 1 | parrot-squawk |
| `hit.armor` | 3 | clash-sword, hit-metal, punch-body |
| `hit.blunt` | 3 | hit-punch, land-dirt, punch-body |
| `hit.bone` | 3 | hit-wood, ice-crack, twigs-snap |
| `hit.flesh` | 3 | knife-slice, punch-body, sword-cut |
| `horse.call` | 2 | horse-neigh |
| `horse.death` | 1 | horse-neigh |
| `hound.alert` | 2 | dog-bark |
| `hound.attack` | 2 | dog-bark |
| `hound.death` | 1 | puppy-whimper |
| `human.alert` | 1 | gasp-breath, sword-draw |
| `human.attack` | 2 | gasp-breath |
| `human.death` | 1 | gasp-breath, person-fall |
| `item.bandage` | 2 | cloth-tear |
| `item.drink` | 2 | bubble-rise, cork-bottle, drink-pour |
| `item.eat` | 2 | apple-bite |
| `item.equip` | 2 | belt-buckle, leather-grab |
| `loot.coin` | 3 | coin-cup, coins-handful |
| `loot.rummage` | 2 | cloth-rustle, leather-grab |
| `magic.bless` | 2 | say_wow_wand_chimes, subtle_shimmer_bar_chimes |
| `magic.bolt` | 2 | impact-deep, magic-cast |
| `magic.cleanse` | 1 | bubble-rise, heal-chime |
| `magic.drain` | 1 | power_down-fall, rise-reverse |
| `magic.harm` | 1 | ice-crack, impact-deep |
| `magic.quake` | 1 | break-rock, rumble-quake |
| `magic.reveal` | 1 | reveal_swell_shimmer |
| `magic.rune` | 1 | gem-sparkle, lock-latch |
| `magic.veil` | 1 | gem-sparkle, reverse_swell-breath |
| `ogre.alert` | 1 | lion-roar, yawn-person |
| `ogre.attack` | 2 | gasp-breath, lion-roar, swing-heavy |
| `ogre.death` | 1 | land-heavy, yawn-person |
| `orc.alert` | 1 | lion-roar, pig-oink |
| `orc.attack` | 2 | gasp-breath, pig-oink |
| `orc.death` | 1 | person-fall, pig-oink |
| `parry.steel` | 3 | clash-sword |
| `projectile.land` | 3 | arrow-hit |
| `rat.alert` | 3 | mouse-squeak |
| `rat.death` | 2 | mouse-squeak |
| `ratman.alert` | 1 | mouse-squeak |
| `ratman.attack` | 2 | mouse-squeak |
| `ratman.death` | 1 | mouse-squeak |
| `serpent.alert` | 1 | cat-hiss, snake-rattle |
| `serpent.attack` | 2 | cat-hiss, snake-rattle |
| `serpent.death` | 1 | cat-hiss |
| `sheep.call` | 2 | sheep-bleat |
| `sheep.death` | 1 | sheep-bleat |
| `skin.cut` | 2 | knife-slice |
| `slime.alert` | 1 | step-mud |
| `slime.attack` | 2 | drip-bloop, step-mud |
| `slime.death` | 1 | bubble-rise, step-mud |
| `spider.alert` | 1 | cat-hiss, snake-rattle |
| `spider.death` | 1 | cat-hiss, ice-crack |
| `step.dirt` | 4 | land-dirt, step-gravel |
| `step.grass` | 4 | step-grass, step-lawn |
| `step.mud` | 4 | step-mud |
| `step.sand` | 4 | step-gravel, step-snow |
| `step.snow` | 4 | step-snow |
| `step.stone` | 4 | step-concrete, step-stone |
| `step.water` | 4 | step-puddle |
| `step.wood` | 4 | step-floorboard, step-wood |
| `stone.alert` | 1 | break-rock, rumble-quake |
| `stone.attack` | 2 | break-rock |
| `stone.death` | 1 | break-crate, break-rock, rumble-quake |
| `swing.dagger` | 3 | swing-blade, swish-blade, sword-swing |
| `swing.glaive` | 3 | swing-heavy, swish-cane, swish-stick |
| `swing.hammer` | 3 | swing-heavy, swish-stick, sword-swing |
| `swing.sword` | 3 | swing-blade, swish-blade, sword-swing |
| `trap.spring` | 2 | trap-snap |
| `ui.click` | 1 | click-soft |
| `ui.page` | 2 | page-turn |
| `undead.alert` | 2 | sigh-person, yawn-person |
| `undead.attack` | 2 | gasp-breath, sigh-person |
| `undead.death` | 1 | person-fall, sigh-person |
| `weapon.draw` | 2 | sword-draw |
| `weapon.stow` | 2 | belt-buckle, leather-grab |
| `wolf.alert` | 1 | bear-growl |
| `wolf.attack` | 2 | bear-growl, dog-bark |
| `wolf.death` | 1 | puppy-whimper |
| `wolf.howl` | 2 | wolf-howl |
| `world.birds` | 1 | forest-morning |
| `world.breeze` | 1 | wind-trees |
| `world.clink` | 2 | glass-clink |
| `world.crickets` | 1 | night-crickets |
| `world.frog` | 2 | frog-croak |
| `world.owl` | 2 | owl-hoot |
| `world.rainfall` | 1 | rain-leaves |
| `world.shore` | 1 | waves-sand |
| `world.thunder` | 3 | thunder-crack, thunder-distant, thunder-roll |

## Pack v1.3.0

The rest of the old sounds in the same style, asked for by the owner on 2026-12-23 ("And others same style cause it's excellent"). All made from
earshot; recipe `tools/audio/pack-v1.3.0.json`. Heard and accepted by the owner the same day ("everything is amaazing accept and work like this!!").

| Sound | Takes | Made from |
|---|---|---|
| `bard.discord` | 2 | note-nylon_guitar |
| `bard.lullaby` | 2 | note-nylon_guitar |
| `bard.provoke` | 2 | frame_drum-deep, note-nylon_guitar |
| `boss.bell` | 2 | gong-hit, note-church_bell |
| `combat.blast` | 2 | break-rock, explosion-near |
| `combat.warn` | 2 | lion-roar, snake-rattle |
| `crab.attack` | 2 | hit-wood, scissors-snip |
| `craft.fail` | 2 | break-crate, drop-sack |
| `craft.smelt` | 2 | fire-whoosh, water-sizzle |
| `door.knock` | 2 | knock-door |
| `gate.chain` | 2 | chain-rattle |
| `lock.pick` | 2 | lock-latch, tick-metal |
| `magic.blink` | 2 | teleport-in, teleport-out |
| `magic.dispel` | 2 | note-wind_chime, whoosh_big-reverse |
| `magic.fire` | 2 | fire-whoosh, water-sizzle |
| `magic.fizzle` | 2 | blow-puff, power_down-fall |
| `magic.frost` | 2 | ice-crack, ice-cubes, shine-air |
| `magic.hex` | 2 | reverse_swell-dark, sigh-person |
| `magic.poison` | 2 | bubble-rise, snake-rattle |
| `magic.prepare` | 2 | rise-breath, sparkle-magic |
| `magic.release` | 2 | magic-cast |
| `magic.root` | 2 | floor-creak, step-leaves |
| `magic.storm` | 2 | thunder-crack |
| `magic.summon` | 2 | rumble-quake, swell-gong |
| `magic.ward` | 2 | note-singing_bowl, shield-block |
| `player.death` | 2 | gasp-breath, person-fall |
| `player.hurt` | 2 | gasp-breath, hurt-thud, punch-body |
| `player.revive` | 2 | heal-glow, note-singing_bowl, reverse_swell-breath |
| `quest.accept` | 2 | note-harp, page-turn |
| `quest.complete` | 2 | note-harp, note-tubular_bell |
| `rat.attack` | 3 | mouse-squeak |
| `skeleton.alert` | 3 | dice-roll, dice-throw, twigs-snap |
| `skeleton.attack` | 3 | dice-throw, swing-heavy, swish-stick, twigs-snap |
| `skeleton.death` | 2 | dice-throw, drop-sack, hit-wood |
| `skill.gain` | 2 | note-harp |
| `spider.attack` | 2 | cat-hiss, teeth-chatter |
| `swing.unarmed` | 3 | swing-heavy, swish-soft, whoosh_fast-sleeve |
| `trap.set` | 2 | lock-latch, ratchet-wrench |
| `ui.close` | 2 | book-close |
| `ui.open` | 2 | book-open |
| `wisp.attack` | 2 | fire-whoosh, shine-air |
| `world.beacon` | 2 | fire-large, fire-whoosh |
| `world.bell` | 2 | note-church_bell |
| `world.drip` | 3 | drip-drop, drip-plink, water-drop |
| `world.gull` | 2 | geese-honk |
| `world.hearth` | 2 | fire-small |
| `world.marsh` | 2 | bubble-rise, drip-bloop |
| `world.surf` | 2 | waves-pebbles, waves-rocks |
| `world.wind` | 2 | wind-gale, wind-mountain |

## Pack v1.4.0

The last sounds that were still made in code (wind, storm wind, inn and street crowd, dungeon hum, falling stone), asked for by the owner
on 2026-12-23 ("everything is amaazing accept and work like this!! and redo"). From earshot; recipe `tools/audio/pack-v1.4.0.json`.
Heard and accepted by the owner the same day ("yes for sounds").

| Sound | Takes | Made from |
|---|---|---|
| `world.windbed` | 1 | wind-mountain |
| `world.gale` | 1 | wind-gale |
| `world.crowd` | 1 | cafe-busy |
| `world.cavern` | 1 | drone-dark |
| `world.rockfall` | 2 | break-rock, rumble-quake |

## Recordings behind the earshot sounds used

- "Pages that Turn #9" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/pages-that-turn-9-s2216.html>: `next/page`, `back/turn`, `back/leaf`, `flick/paper`, `slide/paper`, `page/turn`
- "Pages that Turn #5" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/pages-that-turn-5-s2212.html>: `next/page`, `back/turn`, `back/leaf`, `flick/paper`, `slide/paper`, `page/turn`
- "Pages that turn #6" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/pages-that-turn-6-s2213.html>: `next/page`, `back/turn`, `back/leaf`, `flick/paper`, `slide/paper`, `page/turn`
- "Champagne Cork" by KenRT (CC0 1.0), <https://freesound.org/people/KenRT/sounds/392624>: `receive/cork`, `cork/bottle`
- "Cork pop 2" by Andre_Desartistes (CC0 1.0), <https://freesound.org/people/Andre_Desartistes/sounds/335358>: `receive/cork`, `cork/bottle`
- "Wine Stopper #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/wine-stopper-3-s1719.html>: `receive/cork`, `cork/bottle`
- "Apartment door, closing #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/apartment-door-closing-3-s2423.html>: `close/door`, `thump/door`, `title/bag`, `title/door`, `impact/car`, `impact/slam`, `logo/door`, `drop/sack`, `door/shut`
- "Apartment door, closing #4" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/apartment-door-closing-4-s2424.html>: `close/door`, `thump/door`, `title/bag`, `title/door`, `impact/car`, `impact/slam`, `logo/door`, `drop/sack`, `door/shut`
- "Cutting board, zucchini #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cutting-board-zucchini-1-s2068.html>: `complete/chop`, `error/chop`, `knife/chop`
- "whoosh_med_low.wav (by DJT4NN3R)" by DJT4NN3R (CC0 1.0), <https://freesound.org/people/DJT4NN3R/sounds/449995>: `whoosh/deep`, `whoosh/long`, `pass/air`, `boom/door`, `hit/drop`, `slam/door`, `whoosh/low`, `whoosh/soft`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`
- "Deep Whoosh #1 (by Kinoton)" by Kinoton (CC0 1.0), <https://freesound.org/people/Kinoton/sounds/351256>: `whoosh/deep`, `whoosh/long`, `pass/air`, `boom/door`, `hit/drop`, `slam/door`, `whoosh/low`, `whoosh/soft`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`
- "Whoosh Bamboo 1 (by Sadiquecat)" by Sadiquecat (CC0 1.0), <https://freesound.org/people/Sadiquecat/sounds/706676>: `whoosh/deep`, `whoosh/long`, `pass/air`, `boom/door`, `hit/drop`, `slam/door`, `whoosh/low`, `whoosh/soft`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`
- "whoosh+boom.wav (by Capashen)" by Capashen (CC0 1.0), <https://freesound.org/people/Capashen/sounds/118934>: `whoosh/deep`, `whoosh/long`, `pass/air`, `boom/door`, `hit/drop`, `slam/door`, `whoosh/low`, `whoosh/soft`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`
- "Hiss of steam train #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/hiss-of-steam-train-1-s0227.html>: `whoosh/long`, `title/bag`, `title/door`, `logo/door`, `rise/breath`, `swell/air`, `impact/suck`, `rise/reverse`, `rise/air`, `fall/air`, `shine/air`, `sting/reveal`
- "Hiss of Steam Train #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/hiss-of-steam-train-2-s0228.html>: `whoosh/long`, `title/bag`, `title/door`, `logo/door`, `rise/breath`, `swell/air`, `impact/suck`, `rise/reverse`, `rise/air`, `fall/air`, `shine/air`, `sting/reveal`
- "Blow on piece" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/blow-on-piece-s0748.html>: `whoosh/long`, `title/bag`, `title/door`, `logo/door`, `rise/breath`, `swell/air`, `impact/suck`, `rise/reverse`, `rise/air`, `fall/air`, `shine/air`, `sting/reveal`
- "Blow on hand" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/blow-on-hand-s0747.html>: `whoosh/long`, `title/bag`, `title/door`, `logo/door`, `rise/breath`, `swell/air`, `impact/suck`, `rise/reverse`, `rise/air`, `fall/air`, `shine/air`, `sting/reveal`
- "Long spray" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/long-spray-s0043.html>: `whoosh/long`, `title/bag`, `title/door`, `logo/door`, `rise/breath`, `swell/air`, `impact/suck`, `rise/reverse`, `rise/air`, `fall/air`, `shine/air`, `sting/reveal`
- "Small Explosion (by lorenzgillner)" by lorenzgillner (CC0 1.0), <https://freesound.org/people/lorenzgillner/sounds/271979>: `boom/door`, `hit/drop`, `slam/door`, `explosion/huge`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `fall/sub`, `sting/reveal`, `explosion/near`
- "rpg-audio/dropLeather" by Kenney (kenney.nl) (CC0 1.0), <https://kenney.nl/assets/rpg-audio>: `hit/drop`, `title/bag`, `title/door`, `impact/car`, `impact/slam`, `logo/bag`, `drop/sack`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `sting/reveal`, `cloth/rustle`, `belt/buckle`, `door/creak`, `lock/latch`, `book/place`, `leather/grab`, `bag/drop`, `knife/slice`, `pot/clang`
- "Bag Drop Soft Surface 2" by BenjaminNelan (CC0 1.0), <https://freesound.org/people/BenjaminNelan/sounds/584441>: `hit/drop`, `title/bag`, `title/door`, `impact/car`, `impact/slam`, `logo/bag`, `drop/sack`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `sting/reveal`, `bag/drop`
- "Canvas bag on floor" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/canvas-bag-on-floor-s0576.html>: `hit/drop`, `title/bag`, `title/door`, `impact/car`, `impact/slam`, `logo/bag`, `drop/sack`, `boom/deep`, `boom/short`, `slam/title`, `impact/suck`, `sting/reveal`, `bag/drop`
- "Forest Thunder (by Electroviolence)" by Electroviolence (CC0 1.0), <https://freesound.org/people/Electroviolence/sounds/234536>: `explosion/huge`, `thunder/roll`
- "Thunder (by Fission9)" by Fission9 (CC0 1.0), <https://freesound.org/people/Fission9/sounds/465314>: `explosion/huge`, `thunder/roll`
- "Book Close (by xavierrrangel)" by xavierrrangel (CC0 1.0), <https://freesound.org/people/xavierrrangel/sounds/617410>: `thump/book`, `book/shut`
- "Slamming book closed rapidly, loud.wav (by mht23SD)" by mht23SD (CC0 1.0), <https://freesound.org/people/mht23SD/sounds/707336>: `thump/book`, `book/shut`
- "Closing a Book" by Kodack (CC0 1.0), <https://freesound.org/people/Kodack/sounds/256472>: `thump/book`, `book/shut`
- "book_snap_shut.wav" by j1987 (CC0 1.0), <https://freesound.org/people/j1987/sounds/573198/>: `thump/book`, `book/shut`
- "Book slamming shut 1" by zmobie (CC0 1.0), <https://freesound.org/people/zmobie/sounds/319809/>: `thump/book`, `book/shut`
- "Whoosh #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/whoosh-2-s0573.html>: `whoosh/blade`, `sword/swing`
- "Whoosh #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/whoosh-1-s0572.html>: `whoosh/blade`, `sword/swing`
- "Freezer closure" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/freezer-closure-s0446.html>: `impact/slam`, `rise/hit`, `door/slam`
- "Door closures" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/door-closures-s0545.html>: `impact/slam`, `rise/hit`, `door/slam`
- "Fire.ogg (by egomassive)" by egomassive (CC0 1.0), <https://freesound.org/people/egomassive/sounds/536783>: `whoosh/soft`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`, `fire/whoosh`
- "ESE - WHOOSH - CALM - Fire Flame.wav (by EpicSoundEffects)" by EpicSoundEffects (CC0 1.0), <https://freesound.org/people/EpicSoundEffects/sounds/475879>: `whoosh/soft`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`, `fire/whoosh`
- "red whoosh gladiator 04.wav (by martian)" by martian (CC0 1.0), <https://freesound.org/people/martian/sounds/178886>: `whoosh/soft`, `impact/suck`, `rise/reverse`, `rise/air`, `shine/air`, `sting/reveal`, `fire/whoosh`
- "Sword" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/sword-s0129.html>: `shine/blade`, `sword/draw`
- "Sword Drawing 1.wav (by paulfabb)" by paulfabb (CC0 1.0), <https://freesound.org/people/paulfabb/sounds/577619>: `shine/blade`, `sword/draw`
- "Drawing a sword (by Denys)" by Denys (CC0 1.0), <https://freesound.org/people/Denys/sounds/394338>: `shine/blade`, `sword/draw`
- "Man Footsteps on the Wooden Floor" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/man-footsteps-on-the-wooden-floor-s0165.html>: `step/floorboard`
- "feet (slipper on floor)" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/feet-slipper-on-floor-s0373.html>: `step/floorboard`
- "Cloth" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cloth-s0013.html>: `cloth/tear`
- "Coin in cup #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/coin-in-cup-3-s0341.html>: `coin/cup`
- "Coin in cup #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/coin-in-cup-1-s0339.html>: `coin/cup`
- "impact-sounds/footstep_grass_001" by Kenney (kenney.nl) (CC0 1.0), <https://kenney.nl/assets/impact-sounds>: `step/lawn`
- "Creaking Door #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/creaking-door-2-s3205.html>: `door/creak`
- "Creaking Door #8" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/creaking-door-8-s3211.html>: `door/creak`
- "Squeaking parquet #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/squeaking-parquet-1-s3051.html>: `floor/creak`
- "Squeaking parquet #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/squeaking-parquet-2-s3052.html>: `floor/creak`
- "Squeaking parquet #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/squeaking-parquet-3-s3053.html>: `floor/creak`
- "Interior door lock" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/interior-door-lock-s0037.html>: `lock/key`
- "Soft Cover Book Open 4.wav" by yossirafa100 (CC0 1.0), <https://freesound.org/people/yossirafa100/sounds/638379>: `book/open`
- "Two dice on wooden table" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/two-dice-on-wooden-table-s0581.html>: `dice/throw`
- "Quenching, cooling #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/quenching-cooling-1-s1694.html>: `water/sizzle`
- "Tiny Splash (by dslrguide)" by dslrguide (CC0 1.0), <https://freesound.org/people/dslrguide/sounds/321490>: `splash/plunge`
- "Splash-eau-goudron1.wav (by rombart)" by rombart (CC0 1.0), <https://freesound.org/people/rombart/sounds/186748>: `splash/plunge`
- "Medium chain #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/medium-chain-2-s0361.html>: `chain/rattle`
- "Medium Chain #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/medium-chain-1-s0360.html>: `chain/rattle`
- "Small chain #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/small-chain-3-s0357.html>: `chain/rattle`
- "Metal barrier: Closure #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/grinding-metal-barrier-closure-1-s2358.html>: `gate/metal`
- "Metal barrier: Opening #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/grinding-metal-barrier-opening-3-s2357.html>: `gate/metal`
- "Falling sheet steel bar #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/falling-sheet-steel-bar-1-s1771.html>: `metal/drop`
- "Broken twigs #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/broken-twigs-1-s1299.html>: `twigs/snap`
- "Broken twigs #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/broken-twigs-2-s1300.html>: `twigs/snap`
- "Saw Wood" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/saw-wood-s0559.html>: `saw/wood`
- "Steps in the Mud" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/steps-in-the-mud-s0495.html>: `step/mud`
- "Shoes in the Water" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/shoes-in-the-water-s0690.html>: `step/puddle`
- "Feet in leaves #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/feet-in-leaves-2-s2889.html>: `step/leaves`
- "chimpanzee.wav" by Radio_fragola_gorizia (CC0 1.0), <https://freesound.org/people/Radio_fragola_gorizia/sounds/400085/>: `monkey/screech`
- "chimpanzee2.wav" by Radio_fragola_gorizia (CC0 1.0), <https://freesound.org/people/Radio_fragola_gorizia/sounds/400084/>: `monkey/screech`
- "Reptiles - Snake; Timber Rattlesnake, Rattle, Close Perspective" by TheKingOfGeeks360 (CC0 1.0), <https://freesound.org/people/TheKingOfGeeks360/sounds/855914/>: `snake/rattle`
- "Small ratchet" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/small-ratchet-s0794.html>: `ratchet/wrench`
- "Large ratchet" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/large-ratchet-s0795.html>: `ratchet/wrench`
- "teeth chattering" by aisselles (CC0 1.0), <https://freesound.org/people/aisselles/sounds/706219/>: `teeth/chatter`
- "Macaw Parrot screaming in a park" by felix.blume (CC0 1.0), <https://freesound.org/people/felix.blume/sounds/504988/>: `parrot/squawk`
- "Trap" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/trap-s1234.html>: `trap/snap`
- "Blow hard #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/blow-hard-1-s1602.html>: `blow/puff`
- "Mouse screams" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/mouse-screams-s0459.html>: `mouse/squeak`
- "Crossbow Shot.wav" by spookymodem (CC0 1.0), <https://freesound.org/people/spookymodem/sounds/249810/>: `crossbow/shot`
- "Bear Angry Growl" by celldroid (CC0 1.0), <https://freesound.org/people/celldroid/sounds/763026/>: `bear/growl`
- "Chainsaw and falling tree" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/chainsaw-and-falling-tree-s2750.html>: `tree/fall`
- "Goose Honks - Multiple" by el_boss (CC0 1.0), <https://freesound.org/people/el_boss/sounds/740196/>: `geese/honk`
- "Whoodle Puppy Whimper" by i_o_i (CC0 1.0), <https://freesound.org/people/i_o_i/sounds/867939/>: `puppy/whimper`
- "Footsteps, Shoe on Concrete" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/footsteps-shoe-on-concrete-s0514.html>: `step/concrete`
- "Step, Shoe on Stone Staircase" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html>: `step/concrete`
- "Ice cubes in a glass #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/ice-cubes-in-a-glass-2-s2124.html>: `ice/cubes`
- "Ice cubes in a glass #4" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/ice-cubes-in-a-glass-4-s2126.html>: `ice/cubes`
- "Ice cubes in a glass #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/ice-cubes-in-a-glass-1-s2123.html>: `ice/cubes`
- "Bottle of beer, shocks #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/bottle-of-beer-shocks-3-s1937.html>: `bottle/clink`
- "Bottle of beer, shocks #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/bottle-of-beer-shocks-2-s1936.html>: `bottle/clink`
- "Bottle of beer, shocks #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/bottle-of-beer-shocks-1-s1935.html>: `bottle/clink`
- "Cracking ice #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cracking-ice-2-s2206.html>: `ice/crack`
- "Cracking ice #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cracking-ice-3-s2207.html>: `ice/crack`
- "Frying pan #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/frying-pan-3-s0145.html>: `pan/sizzle`
- "Frying in the Pan #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/frying-in-the-pan-1-s0143.html>: `pan/sizzle`
- "Eat a Rusk" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/eat-a-rusk-s0407.html>: `apple/bite`
- "Sheep #5" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/sheep-5-s2347.html>: `sheep/bleat`
- "Sheep #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/sheep-1-s2343.html>: `sheep/bleat`
- "Dwarf goat bleating" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/dwarf-goat-bleating-s0880.html>: `goat/bleat`
- "Bleating Goat #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/bleating-goat-1-s0279.html>: `goat/bleat`
- "Pig Grunt" by qubodup (CC0 1.0), <https://freesound.org/people/qubodup/sounds/442907/>: `pig/oink`
- "Pig Sound" by qubodup (CC0 1.0), <https://freesound.org/people/qubodup/sounds/442905/>: `pig/oink`
- "Flight of a pigeon" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/flight-of-a-pigeon-s0476.html>: `wings/flap`
- "Barking Dog #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/barking-dog-2-s2954.html>: `dog/bark`
- "Old dog barking #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/old-dog-barking-2-s2353.html>: `dog/bark`
- "Single Dog Bark" by kwahmah_02 (CC0 1.0), <https://freesound.org/people/kwahmah_02/sounds/277058/>: `dog/bark`
- "Carrion Crow #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/carrion-crow-2-s3462.html>: `crow/caw`
- "Crow #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/crow-2-s2765.html>: `crow/caw`
- "Crow #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/crow-1-s2764.html>: `crow/caw`
- "Tawny Owl #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/tawny-owl-1-s1763.html>: `owl/hoot`
- "Neighing of a Horse #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/neighing-of-a-horse-1-s0284.html>: `horse/neigh`
- "Horse Neighing #3" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/horse-neighing-3-s0863.html>: `horse/neigh`
- "Cow moos #5" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cow-moos-5-s2385.html>: `cow/moo`
- "Cow moos #4" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cow-moos-4-s2384.html>: `cow/moo`
- "Cow moos #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cow-moos-2-s2382.html>: `cow/moo`
- "22_Lobo_aullando.wav" by JoseAgudelo (CC0 1.0), <https://freesound.org/people/JoseAgudelo/sounds/472402/>: `wolf/howl`
- "Cat Hissing" by aunrea (CC0 1.0), <https://freesound.org/people/aunrea/sounds/485952/>: `cat/hiss`
- "cat hiss.wav" by patchytherat (CC0 1.0), <https://freesound.org/people/patchytherat/sounds/532225/>: `cat/hiss`
- "LION ROAR" by Podcapocalipsis (CC0 1.0), <https://freesound.org/people/Podcapocalipsis/sounds/559600/>: `lion/roar`
- "Big Lion Roar" by _justMonke_ (CC0 1.0), <https://freesound.org/people/_justMonke_/sounds/611721/>: `lion/roar`
- "Elephant scream.wav" by Jasher70 (CC0 1.0), <https://freesound.org/people/Jasher70/sounds/139052/>: `elephant/trumpet`
- "Elephant Trumpets Growls.flac" by D.jones (CC0 1.0), <https://freesound.org/people/D.jones/sounds/527845/>: `elephant/trumpet`
- "One frog" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/one-frog-s0819.html>: `frog/croak`
- "Sigh by the Mouth" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/sigh-by-the-mouth-s1405.html>: `sigh/person`
- "Male Gasp 1.wav" by jawbutch (CC0 1.0), <https://freesound.org/people/jawbutch/sounds/344407/>: `gasp/breath`
- "Male Gasp 4.wav" by jawbutch (CC0 1.0), <https://freesound.org/people/jawbutch/sounds/344415/>: `gasp/breath`
- "Gasp 4.wav" by jayfrosting (CC0 1.0), <https://freesound.org/people/jayfrosting/sounds/333396/>: `gasp/breath`
- "Glass of Soda" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/glass-of-soda-s0117.html>: `drink/pour`
- "Hot Water in Mug #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/hot-water-in-mug-2-s3312.html>: `drink/pour`
- "Cold water in mug #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/cold-water-in-mug-s1156.html>: `drink/pour`
- "Woman scream.wav" by Vidrik (CC0 1.0), <https://freesound.org/people/Vidrik/sounds/384213/>: `scream/person`
- "Yawn #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/yawn-1-s1406.html>: `yawn/person`
- "Restaurant" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/restaurant-s0624.html>: `cafe/busy`
- "Sea of the beach of Dellec #3" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/sea-of-the-beach-of-dellec-3-s2566.html>: `waves/pebbles`
- "Sea of the beach of Dellec #4" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/sea-of-the-beach-of-dellec-4-s2567.html>: `waves/rocks`
- "Strong Wind in a Village" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/strong-wind-in-a-village-s0625.html>: `wind/gale`
- "Small Waves, Froth and Beach" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/small-waves-froth-and-beach-s1447.html>: `waves/sand`
- "Wind in a cornfield" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/wind-in-a-cornfield-s1097.html>: `wind/trees`
- "Campaign at Night #4" by Joseph Sardin (BigSoundBank.com) (CC0 1.0), <https://bigsoundbank.com/campaign-at-night-4-s1880.html>: `night/crickets`
- "Thunder Clap in May.wav (by captainbenwick)" by captainbenwick (CC0 1.0), <https://freesound.org/people/captainbenwick/sounds/635121>: `thunder/crack`
- "Thunder Clap (by DaniloSFX)" by DaniloSFX (CC0 1.0), <https://freesound.org/people/DaniloSFX/sounds/672776>: `thunder/crack`
- "Body fall #4" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/body-fall-4-s2455.html>: `person/fall`
- "Body fall #5" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/body-fall-5-s2456.html>: `person/fall`
- "An arrow on a target" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/an-arrow-on-a-target-s0548.html>: `arrow/hit`
- "Arrow strike.mp3 (by plantmonkey)" by plantmonkey (CC0 1.0), <https://freesound.org/people/plantmonkey/sounds/410751>: `arrow/hit`
- "Arrow Impact 4 (by Ali_6868)" by Ali_6868 (CC0 1.0), <https://freesound.org/people/Ali_6868/sounds/384911>: `arrow/hit`
- "Archery" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/archery-s0549.html>: `bow/shot`
- "Sword That Cuts" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/sword-that-cuts-s0127.html>: `sword/cut`
- "Jumping on dirt road #1" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/jumping-on-dirt-road-1-s1837.html>: `land/dirt`
- "Sword Clash" by loudernoises (CC0 1.0), <https://freesound.org/people/loudernoises/sounds/334169/>: `clash/sword`
- "Punch #2" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/punches-s0444.html>: `punch/body`
- "Punch #5" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/punch-5-s2460.html>: `punch/body`
- "Punch #4" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/punch-4-s2459.html>: `punch/body`
- "Punch #6" by BigSoundBank (bigsoundbank.com) (CC0 1.0), <https://bigsoundbank.com/punch-6-s2461.html>: `punch/body`
- "Fist Punch or kick" by rcroller (CC0 1.0), <https://freesound.org/people/rcroller/sounds/424144/>: `punch/body`
- "Face Punch, Body Impact, 4x" by Kinoton (CC0 1.0), <https://freesound.org/people/Kinoton/sounds/503277/>: `punch/body`
