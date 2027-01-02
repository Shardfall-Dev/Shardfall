<script>
/* Shardfall rules module — pure, renderer-free, network-free. Values from the master spec v1.0.
   Runs in the browser (globalThis.SF) and in node for tests (module.exports). */
(function (root) {
'use strict';
const SF = {};
const clamp = (lo, hi, v) => v < lo ? lo : v > hi ? hi : v;      // spec order: clamp(low, high, x)
const roundHalfUp = v => Math.floor(v + 0.5);
SF.clamp = clamp; SF.roundHalfUp = roundHalfUp;

/* ---------------- attributes ---------------- */
SF.STAT_MIN = 10; SF.STAT_MAX = 100; SF.STAT_CAP = 225;
SF.SKILL_MAX = 1000; SF.SKILL_CAP = 7000;   // tenths: 100.0 per skill, 700.0 in total
/* character creation (Character Creation v2.0, docs/design/character-creation-v2.md): the early Second Age start.
   80 attribute points, each 10–60 (late 1999, the same limits as src/skills.js SK.CREATE); 100 skill points (whole numbers)
   over two or three different skills, each at most 50.
   The 225 / 100 attribute caps and the 700.0 / 100.0 skill caps above are the progression caps; creation limits never apply
   to an existing character. Validation lives in src/creation.js (SF.CREATION.validate). */
SF.CREATE_STATS = 80; SF.CREATE_STAT_MIN = 10; SF.CREATE_STAT_MAX = 60;
SF.CREATE_SKILLS = 100; SF.CREATE_SKILL_MAX = 50; SF.CREATE_SKILL_SLOTS = 3;   // whole skill points (not tenths)
SF.maxHp = c => Math.floor(50 + 0.5 * c.str);
SF.maxStam = c => Math.max(1, c.dex + (c.eqDex || 0));   // eqDex: transient equipment Dexterity modifier (SF.EQ.refresh), never saved
SF.maxMana = c => c.int * (c.manaMul || 1);   // manaMul: transient Concussion Blow cap (src/game.js), never saved
/* weight: items keep their authored mass (kg) internally; the game shows and balances in weight units (SF.WU per kg).
   Carrying capacity is Strength-based (UO-inspired, configurable): 40 + 3.5 × STR weight units. The backpack has no slot limit. */
SF.WU = 2.5;
SF.CARRY = { base: 40, perStr: 3.5 };
SF.carryCap = c => SF.CARRY.base + SF.CARRY.perStr * c.str;            // weight units
SF.carryKg = c => SF.carryCap(c) / SF.WU;
SF.SLOTS = Infinity;                                                      // no backpack stack limit (v0.25)
/* MOVEMENT SPEED (v0.82, owner 2026-11-29: "movement is too fast"): every walker in the game (you, townsfolk, guards, adventurers,
   pets, every creature, offline and on the server) moves at its speed in m/s × SF.MOVE_SCALE tiles per second, so this one number
   slows or speeds up the whole world together and keeps chases and fights in balance. Walk 4.1 tiles/s, run 5.3 (UO's on-foot run
   is about 5 tiles/s). It was 1.5 before v0.82 (walk 6.15). shared/movement.js keeps the same number for the server (a test checks). */
SF.MOVE_SCALE = 1.0;
SF.WALK = 4.1; SF.SPRINT = 5.3; SF.SPRINT_DRAIN = 0.4; SF.STAM_REGEN = 5; SF.STAM_REGEN_COMBAT = 3; SF.STAM_DELAY = 0.75;   // run drain per second: 7 before v0.82, 5 until vNEXT (owner 12-18: "I can run like 3 meters"). Classic feel: an unburdened run costs little (a 25-Dex character runs ~330 m on a full bar, a 10-Dex mage ~130 m); weight is the limit (SF.EQ.ENCUMBRANCE stam)

/* ---------------- skills: the 49 classic skills of UO The Second Age (docs/skills/T2A_SKILL_PARITY_v1.md) ----------------
   One authoritative registry. Each row: id, display name, classic skill-window group, active (has a use button), target mode,
   usage delay (s), dependencies, stat-gain weights {str, dex, int} (chance per skill gain = weight / 33.3, RunUO-style; a
   reconstruction, not verified per patch), stat-bonus weights (how much each stat lifts the displayed value), state, help.
   state: 'live' = real mechanics in this build, 'partial' = works but with a documented gap, 'pending' = not yet usable.
   The engine (gain, stats, migration, per-skill mechanics) lives in src/skills.js (SF.SK). */
SF.SKILL_GROUPS = [['misc', 'Miscellaneous'], ['combat', 'Combat'], ['trade', 'Trade skills'], ['magic', 'Magic'], ['wild', 'Wilderness'], ['thief', 'Thieving'], ['bard', 'Bardic']];
SF.SKILL_DEFS = [
  // id, name, group, active, target, delay, deps, gain weights [s,d,i], bonus weights [s,d,i], state, help
  ['alchemy', 'Alchemy', 'trade', 0, 'craft', 0, [], [0, .5, .5], [0, .5, .5], 'live', 'Brew potions at an alchemy still: healing, cure, stamina, mana, explosion and four strengths of poison.'],
  ['anatomy', 'Anatomy', 'misc', 1, 'creature', 1, [], [.15, .15, .7], [0, 0, 1], 'live', 'Adds up to 20% weapon damage and improves bandage healing. Use it on a living target to judge its strength and dexterity.'],
  ['animallore', 'Animal Lore', 'wild', 1, 'creature', 1, [], [0, 0, 1], [0, 0, 1], 'live', 'Study a creature: its health, strength, diet and, for pets, how content it is. Helps you control difficult pets and treat them.'],
  ['itemidentification', 'Item Identification', 'misc', 1, 'item', 1, [], [0, 0, 1], [0, 0, 1], 'live', 'Reveal an item\'s hidden properties, maker, condition and fair price.'],
  ['armslore', 'Arms Lore', 'misc', 1, 'item', 1, [], [.75, .15, .1], [0, .5, .5], 'live', 'Judge a weapon or piece of armor: condition, quality, how hard it hits or how well it protects.'],
  ['parrying', 'Parrying', 'combat', 0, 'none', 0, [], [.75, .25, 0], [0, 1, 0], 'live', 'With a shield: half your Parrying as a percent chance to block part of a physical hit.'],
  ['begging', 'Begging', 'misc', 1, 'npc', 10, [], [0, 0, 0], [0, 0, 1], 'live', 'Plead with townsfolk for a few coins. Each person gives at most once in a while.'],
  ['blacksmithy', 'Blacksmithy', 'trade', 0, 'craft', 0, [], [1, 0, 0], [.5, .5, 0], 'live', 'Forge weapons, armor and fittings at an anvil, and repair metal gear.'],
  ['bowcraft', 'Bowcraft & Fletching', 'trade', 0, 'craft', 0, [], [.6, 1.6, 0], [0, 1, 0], 'live', 'Make bows, crossbows, arrows and bolts at a bench.'],
  ['peacemaking', 'Peacemaking', 'bard', 1, 'self', 10, ['musicianship'], [0, 0, 0], [0, .5, .5], 'live', 'Play to calm every creature around you; fighting stops for a few moments. Needs an instrument and a Musicianship check.'],
  ['camping', 'Camping', 'wild', 1, 'item', 2, [], [2, 1.5, 1.5], [0, .5, .5], 'live', 'Light kindling into a campfire. After a while the camp is secure: make camp with a bedroll to rest and save safely.'],
  ['carpentry', 'Carpentry', 'trade', 0, 'craft', 0, [], [2, .5, 0], [.5, .5, 0], 'live', 'Work wood into shields, furniture and kits at a bench, and repair wooden gear.'],
  ['cartography', 'Cartography', 'misc', 1, 'craft', 0, [], [0, .75, .75], [0, .5, .5], 'live', 'Draw maps with a mapmaker\'s pen, and decode treasure maps.'],
  ['cooking', 'Cooking', 'trade', 0, 'craft', 0, [], [0, 2, 3], [0, .5, .5], 'live', 'Cook meat, fish and meals over a fire.'],
  ['detectinghidden', 'Detecting Hidden', 'thief', 1, 'self', 10, [], [0, .4, .6], [0, 0, 1], 'live', 'Search the area around you for hidden creatures and traps. Range grows with skill.'],
  ['enticement', 'Enticement', 'bard', 1, 'creature', 10, ['musicianship'], [0, .25, .25], [0, .5, .5], 'live', 'Lure a creature to you with music: it leaves what it was doing and comes to listen. Its second song, Discordance, unsettles one creature (a boss too) so it attacks, defends and hits worse for a while.'],
  ['evaluatingintelligence', 'Evaluating Intelligence', 'magic', 1, 'creature', 1, [], [0, 0, 1], [0, 0, 1], 'live', 'Raises the damage of your spells. Use it on a creature to judge its intelligence and mana.'],
  ['healing', 'Healing', 'misc', 0, 'none', 0, ['anatomy'], [.6, .6, .8], [0, .5, .5], 'live', 'First Aid with bandages: heal wounds; cure poison at 60 Healing and 60 Anatomy; resurrect another player at 80 and 80.'],
  ['fishing', 'Fishing', 'wild', 0, 'ground', 0, [], [.5, .5, 0], [0, .5, .5], 'live', 'Fish open water with a rod. Skilled anglers sometimes pull up more than fish.'],
  ['forensicevaluation', 'Forensic Evaluation', 'misc', 1, 'corpse', 1, [], [0, .2, .8], [0, 0, 1], 'live', 'Examine a body or a forced lock: who did it and how long ago.'],
  ['herding', 'Herding', 'wild', 1, 'creature', 1, [], [1, 1, .1], [0, .5, .5], 'live', 'With a shepherd\'s crook, direct an animal to walk to a spot you choose.'],
  ['hiding', 'Hiding', 'thief', 1, 'self', 10, [], [0, .8, .2], [0, 1, 0], 'live', 'Slip out of sight. Walking reveals you unless you also have Stealth; acting or being found reveals you.'],
  ['provocation', 'Provocation', 'bard', 1, 'creature2', 10, ['musicianship'], [0, .45, .05], [0, .5, .5], 'live', 'Play to set one creature against another: choose the first, then the second. Failure turns them on you.'],
  ['inscription', 'Inscription', 'magic', 0, 'craft', 0, ['magery'], [0, .2, .8], [0, 0, 1], 'live', 'Write spell scrolls from your spellbook onto blank scrolls with the spell\'s reagents and mana.'],
  ['lockpicking', 'Lockpicking', 'thief', 1, 'item', 2, [], [0, 2, 0], [0, 1, 0], 'live', 'Pick locked chests and boxes with lockpicks. A lockbox you make comes with its own key.'],
  ['magery', 'Magery', 'magic', 0, 'none', 0, [], [0, 0, 1.5], [0, 0, 1], 'live', 'Cast the eight circles of spells from your spellbook. Higher circles need more skill.'],
  ['resistingspells', 'Resisting Spells', 'magic', 0, 'none', 0, [], [.25, .25, .5], [0, 0, 0], 'live', 'A chance to halve the damage of hostile spells. It rises when resistible magic strikes you.'],
  ['tactics', 'Tactics', 'combat', 0, 'none', 0, [], [2, 0, 0], [0, 0, 0], 'live', 'Weapon damage: 50% of the rolled damage at 0, 150% at 100. Does not change hit chance.'],
  ['snooping', 'Snooping', 'thief', 1, 'creature', 1, [], [0, 2.5, 0], [0, 1, 0], 'live', 'Peek into someone\'s pack without being noticed. Needed to see what you might steal.'],
  ['musicianship', 'Musicianship', 'bard', 1, 'self', 5, [], [0, .8, .2], [0, 1, 0], 'live', 'Play an instrument well. Every bardic skill checks it first.'],
  ['poisoning', 'Poisoning', 'thief', 1, 'item', 2, [], [0, .4, 1.6], [0, 0, 1], 'live', 'Apply a poison potion to a bladed or piercing weapon, or to food.'],
  ['archery', 'Archery', 'combat', 0, 'none', 0, [], [.25, .75, 0], [0, 1, 0], 'live', 'Hit chance with bows (arrows) and crossbows (bolts). Stand still to aim; the shot lands a second later.'],
  ['spiritspeak', 'Spirit Speak', 'magic', 1, 'self', 10, [], [0, 0, 1], [0, 0, 1], 'live', 'Open your ears to the dead for a while: ghosts and restless spirits speak plainly to you.'],
  ['stealing', 'Stealing', 'thief', 1, 'item', 10, [], [0, 1, 0], [0, 1, 0], 'live', 'Take an item from someone\'s pack. Heavier items are harder; being caught has consequences.'],
  ['tailoring', 'Tailoring', 'trade', 0, 'craft', 0, [], [.38, 1.63, .5], [0, 1, 0], 'live', 'Sew cloth and leather into clothing and armor, and make bandages.'],
  ['animaltaming', 'Animal Taming', 'wild', 1, 'creature', 10, [], [1.4, .2, .4], [0, 0, 1], 'live', 'Tame a wild creature. Each kind needs a minimum skill; stronger creatures need an experienced master to obey.'],
  ['tasteidentification', 'Taste Identification', 'misc', 1, 'item', 1, [], [.2, 0, .8], [0, 0, 1], 'live', 'Taste food, drink or a potion to find poison and how strong it is.'],
  ['tinkering', 'Tinkering', 'trade', 0, 'craft', 0, [], [.5, .2, .3], [0, .5, .5], 'live', 'Make tools, lockpicks, lockboxes, traps and devices.'],
  ['tracking', 'Tracking', 'wild', 1, 'self', 10, [], [0, 1.25, 1.25], [0, .5, .5], 'live', 'Choose animals, monsters or people, then one of them: an arrow follows its trail.'],
  ['veterinary', 'Veterinary', 'wild', 1, 'creature', 0, ['animallore'], [.8, .4, .4], [0, .5, .5], 'live', 'Bandage a pet: heal it; cure its poison at 60 Veterinary and 60 Animal Lore.'],
  ['swordsmanship', 'Swordsmanship', 'combat', 0, 'none', 0, [], [.75, .25, 0], [.5, .5, 0], 'live', 'Hit chance with swords, axes, the halberd and the skinning knife. Also your defence while one is in hand.'],
  ['macefighting', 'Mace Fighting', 'combat', 0, 'none', 0, [], [.9, .1, 0], [1, 0, 0], 'live', 'Hit chance with maces, war hammers, staves and the war axe. Mace and war hammer hits drain stamina and wear armor.'],
  ['fencing', 'Fencing', 'combat', 0, 'none', 0, [], [.45, .55, 0], [0, 1, 0], 'live', 'Hit chance with daggers, kryss and spears. Also your defence while one is in hand.'],
  ['wrestling', 'Wrestling', 'combat', 0, 'none', 0, [], [.9, .1, 0], [1, 0, 0], 'live', 'Unarmed attack and unarmed defence.'],
  ['lumberjacking', 'Lumberjacking', 'trade', 0, 'ground', 0, [], [2, 0, 0], [1, 0, 0], 'live', 'Chop logs from trees with a hatchet or axe. Rare woods need high skill.'],
  ['mining', 'Mining', 'trade', 0, 'ground', 0, [], [2, 0, 0], [1, 0, 0], 'live', 'Dig ore with a pickaxe and smelt it at a forge. Coloured ores need high skill.'],
  ['meditation', 'Meditation', 'magic', 1, 'self', 10, [], [0, 0, 2], [0, 0, 1], 'live', 'Passively speeds mana return in light armor; meditate to double it (at most 2 mana per second). Metal armor and anything in hand block it.'],
  ['stealth', 'Stealth', 'thief', 1, 'self', 10, ['hiding'], [0, 0, 0], [0, 1, 0], 'live', 'While hidden, with 80 Hiding: move a step for every 10 points of Stealth without being seen. Heavy armor makes it harder.'],
  ['removetrap', 'Remove Trap', 'thief', 1, 'item', 10, ['lockpicking', 'detectinghidden'], [0, 1, 0], [0, 1, 0], 'live', 'Disarm a trapped box or snare. Needs 50 Lockpicking and 50 Detecting Hidden.']];
/* tuples for older callers: [id, name, group, usable now] in alphabetical display order */
SF.SKILLS = SF.SKILL_DEFS.map(d => [d[0], d[1], d[2], d[9] === 'pending' ? 0 : 1]).sort((a, b) => a[1].localeCompare(b[1]));
SF.SKILL = {}; SF.SKILL_TIP = {};
for (const d of SF.SKILL_DEFS) {
  const [k, n, g, act, tgt, cd, deps, gw, bw, state, help] = d;
  SF.SKILL[k] = { k, n, g, live: state !== 'pending', active: !!act, tgt, cd, deps, gain: { str: gw[0], dex: gw[1], int: gw[2] }, bonus: { str: bw[0], dex: bw[1], int: bw[2] }, state, help };
  SF.SKILL_TIP[k] = help;
}
SF.SKILL_COUNT = SF.SKILL_DEFS.length;   // 49
SF.newSkills = () => { const s = {}; for (const [k] of SF.SKILLS) s[k] = { v: 0, lock: 'raise' }; return s; };
SF.totalSkill = ch => Object.values(ch.skills).reduce((a, s) => a + s.v, 0);
SF.sv = (ch, k) => (ch.skills && ch.skills[k] ? ch.skills[k].v / 10 : (ch.sk && ch.sk[k]) || 0);

/* creation rules, skill checks, gains and stat gains: src/skills.js (SF.SK). The old blanket gain window, the three-uses-per-target
   limit and the per-recipe taper are gone (docs/skills/T2A_SKILL_PARITY_v1.md §1). */
SF.opposed = (skill, diff) => clamp(0.10, 0.95, 0.55 + (skill - diff) / 125);

/* ---------------- combat: UO Second Age (T2A) reconstruction, issue #3 ----------------
   Sources (see docs/combat/STATUS.md): wiki.uosecondage.com Weapons, Category:Weapon_Skills, Tactics, Parrying, Healing;
   forums.uosecondage.com threads on swing timing (t=42668, t=13143), damage order (t=42652), archery (t=24145, t=2152).
   Every value marked "Shardfall choice" is a tuning decision where the references are silent or disagree. */
SF.TICK = .25; SF.SWING_MIN = 1.25; SF.SWING_MAX = 10;
SF.MELEE_REACH = 1.5;            // one UO tile including diagonals (1 tile = 1 world metre, as in docs/magery/spells.json) plus slack
SF.TILE_REACH = t => t + .5;      // weapon reach in tiles → metres (the same slack): 1 tile 1.5 m, polearms 2.5 m, the pike 3.5 m
SF.ARCHERY = { range: 10, aim: .5, flight: 1, drift: .3 };   // default range 10 tiles; aim and drift: Shardfall choice; 1 s delayed damage (UOSA)
/* ---------------- the canonical weapon registry: Weapon System V1.1 (docs/combat/WEAPON_SYSTEM_V1_1.md) ----------------
   49 weapons plus fists. One row per weapon: gameplay id (= the item's .wpn; existing ids are kept), name, skill (S F M A),
   hands, damage lo–hi (uniform), base attack interval (s), STR, kg, price, automatic proc, proc PPM, damage types, animation
   family, rig geometry (placeholder art reference until the weapon art batch lands), primary material, reference durability.
   Innate properties are numeric data (SF.INNATE_KEYS); every value the spec leaves open is a Shardfall choice documented in
   docs/combat/WEAPON_V1_1_BALANCE.md. Types: S slash, P pierce, C crush, H chop, in tenths. */
SF.WEAPON_ROWS = [
  // id               name                  sk hd  lo  hi  int  str  kg   gp   proc            ppm  types     fam         rig            mat     hp
  ['broadsword',      'Broadsword',         'S', 1, 15, 23, 2.8, 35, 3.0,  70, 'precision',    3,   'S8P2',   'Sword',    'broadsword',  'metal', 100, { atk: 5, def: 5 }, 'Balanced attack and defence: +5 attack and +5 defence skill.'],
  ['sword',           'Longsword',          'S', 1, 16, 24, 3.0, 40, 2.5,  70, 'riposte',      2.5, 'S7P3',   'Sword',    'sword',       'metal',  90, { riposteMul: .65 }, 'Improved counterattack: Riposte deals 65% instead of 50%.'],
  ['vikingsword',     'Viking Sword',       'S', 1, 18, 25, 3.5, 50, 3.5,  85, 'crushing',     2,   'S8H2',   'Sword',    'broadsword',  'metal', 100, { parryShield: 3 }, 'Shield compatibility: +3% parry chance with a shield.'],
  ['katana',          'Katana',             'S', 1, 13, 17, 2.2, 25, 2.5,  80, 'doublestrike', 2,   'S9P1',   'Sword',    'katana',      'metal',  90, { missRecover: .15, gap: .1 }, 'Fast recovery: after a miss the next swing is ready 15% sooner. A keen edge: armour takes at most 65% of a blow.'],
  ['scimitar',        'Scimitar',           'S', 1, 13, 22, 2.6, 30, 2.5,  70, 'bleeding',     3,   'S10',    'Sword',    'katana',      'metal',  90, { moveHit: .1, gap: .1 }, 'Cuts on the move: +10% hit chance against a target that moved in the last second. A curved edge slips past plates: armour takes at most 65% of a blow.'],
  ['cutlass',         'Cutlass',            'S', 1, 11, 22, 2.4, 25, 2.5,  60, 'riposte',      3,   'S9P1',   'Sword',    'sword',       'metal',  85, { parryShield: 5, wParry: 5, gap: .1 }, 'Improved parrying: +5% parry chance with a shield; parries with the blade alone (AR 5, half chance). A short heavy blade: armour takes at most 65% of a blow.'],
  ['boneharvester',   'Bone Harvester',     'S', 1, 15, 25, 2.9, 35, 3.0,  80, 'deepwound',    2.5, 'S8H2',   'Sword',    'sword',       'metal',  90, { deepBleed: .3 }, 'Increased bleeding: a Deep Wound also bleeds 30% of the hit over 6 s.'],
  ['crescentblade',   'Crescent Blade',     'S', 2, 18, 28, 3.4, 45, 4.0, 100, 'cleave',       3,   'S8H2',   'Glaive',   'greatsword',  'metal',  90, { arc: .3 }, 'Wide arc: every hit also strikes one adjacent foe for 30%.'],
  ['axe',             'Axe',                'S', 2, 17, 24, 3.2, 40, 4.0,  70, 'crushing',     2.5, 'H8S2',   'Glaive',   'axe',         'metal', 110, { hpMul: 1.2 }, 'Balanced chopping: 20% more durability.'],
  ['battleaxe',       'Battle Axe',         'S', 2, 21, 30, 3.8, 55, 4.0,  85, 'shielddisrupt',3,   'H9S1',   'Glaive',   'battleaxe',   'metal',  80, { shieldPress: 5 }, 'Shield pressure: the target parries 5% less often.'],
  ['doubleaxe',       'Double Axe',         'S', 2, 22, 32, 4.0, 60, 4.5, 100, 'cleave',       3,   'H10',    'Glaive',   'doubleaxe',   'metal',  90, { cleaveMul: .6 }, 'Improved secondary damage: Cleave carries 60% instead of 35%.'],
  ['executionersaxe', "Executioner's Axe",  'S', 2, 24, 32, 4.3, 65, 4.5, 110, 'deepwound',    2,   'H10',    'Glaive',   'battleaxe',   'metal',  90, { wounded: .15 }, 'Bonus against the wounded: +15% damage to targets under 35% health.'],
  ['largebattleaxe',  'Large Battle Axe',   'S', 2, 23, 34, 4.5, 70, 5.0, 115, 'crushing',     2.5, 'H10',    'Glaive',   'doubleaxe',   'metal',  90, {}, 'High individual hit damage (its damage range is the innate).'],
  ['twohandedaxe',    'Two-Handed Axe',     'S', 2, 23, 32, 4.1, 60, 4.5, 100, 'armourdent',   3,   'H10',    'Glaive',   'battleaxe',   'metal',  90, { armorWear: 2 }, 'Improved armour damage: twice the wear on the armour it strikes.'],
  ['hatchet',         'Hatchet',            'S', 1, 10, 17, 2.2, 15, 1.5,  20, 'bleeding',     3,   'H8S2',   'Sword',    'hatchet',     'metal',  80, { lowStam: 1 }, 'Low stamina cost. Still a lumberjacking tool.'],
  ['pickaxe',         'Pickaxe',            'S', 2, 13, 22, 3.3, 35, 2.5,  24, 'armourpierce', 2.5, 'P7C3',   'Hammer',   'pickaxe',     'metal',  60, { arPen: .2 }, 'Innate armour penetration: its spike ignores 20% of armour. Still a mining tool.'],
  ['bardiche',        'Bardiche',           'S', 2, 23, 33, 4.2, 65, 5.0, 100, 'cleave',       3,   'H8P2',   'Glaive',   'bardiche',    'metal',  90, {}, 'Extended reach: a polearm, strikes from 2 tiles.', { reach: 2 }],
  ['glaive',          'Halberd',            'S', 2, 23, 35, 4.8, 75, 4.0, 110, 'concussion',   2.5, 'H7P3',   'Glaive',   'halberd',     'metal',  80, { opening: .2 }, 'Strong opening: +20% on the first hit against a foe you have not struck in 10 s. Reach 2 tiles.', { reach: 2 }],
  ['scythe',          'Scythe',             'S', 2, 19, 30, 3.8, 50, 5.0,  80, 'hamstring',    3,   'S8P2',   'Glaive',   'bardiche',    'metal',  90, { arc: .3 }, 'Wide arc: every hit also strikes one adjacent foe for 30%. Reach 2 tiles.', { reach: 2 }],
  ['dagger',          'Dagger',             'F', 1,  7, 15, 1.7, 10, 0.8,  30, 'precision',    3.5, 'P8S2',   'Dagger',   'dagger',      'metal',  50, { lowStam: 1, charges: 2, gap: .2 }, 'Poison compatibility (+2 venom charges), low stamina cost, and it finds the gaps: armour takes at most 60% of a blow.'],
  ['kryss',           'Kryss',              'F', 1,  9, 19, 2.2, 20, 1.0,  70, 'armourpierce', 3,   'P10',    'Dagger',   'kryss',       'metal',  90, { pierceMul: 1.1 }, 'Improved piercing damage: +10%.'],
  ['warfork',         'War Fork',           'F', 1, 13, 21, 2.6, 35, 4.0,  70, 'bleeding',     3,   'P10',    'Glaive',   'shortspear',  'metal',  90, { arPenMetal: .3 }, 'Armour gap attacks: ignores 30% of chain, ring and plate armour.'],
  ['shortspear',      'Short Spear',        'F', 2, 15, 24, 2.8, 30, 3.0,  60, 'hamstring',    3,   'P10',    'Glaive',   'shortspear',  'metal',  80, {}, 'Fast reach attacks: strikes from 2 tiles.', { reach: 2 }],
  ['spear',           'Spear',              'F', 2, 19, 27, 3.6, 45, 3.5,  65, 'paralyzing',   2,   'P10',    'Glaive',   'spear',       'metal',  80, {}, 'Reach and spacing: strikes from 2 tiles.', { reach: 2 }],
  ['pike',            'Pike',               'F', 2, 21, 30, 4.0, 50, 5.0,  90, 'paralyzing',   2.5, 'P10',    'Glaive',   'spear',       'metal',  80, {}, 'Maximum melee reach: strikes from 3 tiles.', { reach: 3 }],
  ['lance',           'Lance',              'F', 1, 19, 29, 4.0, 55, 6.0, 100, 'armourpierce', 2.5, 'P10',    'Glaive',   'spear',       'metal', 100, { mounted: .25 }, 'Mounted charge: +25% damage while you ride (UOR-5c).'],
  ['doublestaff',     'Double Bladed Staff','F', 2, 17, 25, 3.2, 45, 3.5,  90, 'doublestrike', 2.5, 'S5P5',   'Glaive',   'quarterstaff','metal',  90, { lowStam: 1, wParry: 6 }, 'Efficient consecutive attacks: low stamina cost; parries with the staff alone (AR 6, half chance).'],
  ['sai',             'Sai',                'F', 1,   9, 18, 2.0, 15, 1.0,  50, 'riposte',      3,   'P8C2',   'Dagger',   'dagger',      'metal',  60, { parryShield: 5, wParry: 6, gap: .1 }, 'Defensive parrying: +5% parry chance with a shield; parries with the sai alone (AR 6, half chance); armour takes at most 70% of a blow.'],
  ['club',            'Club',               'M', 1, 11, 19, 2.3, 15, 3.0,  15, 'staminadrain', 3.5, 'C10',    'Hammer',   'club',        'wood',   60, { lowStam: 1 }, 'Cheap, and a low stamina cost.', { mace: true }],
  ['mace',            'Mace',               'M', 1, 14, 22, 2.8, 30, 3.0,  60, 'crushing',     2.5, 'C10',    'Hammer',   'mace',        'metal',  70, { reliable: 1 }, 'Reliable against armour: damage is the average of two rolls.', { mace: true }],
  ['maul',            'Maul',               'M', 1, 18, 23, 3.3, 45, 5.0,  70, 'armourdent',   3,   'C10',    'Hammer',   'maul',        'metal',  80, { armorWear: 1.5 }, 'Heavy armour pressure: 50% more wear on the armour it strikes.', { mace: true }],
  ['warmace',         'War Mace',           'M', 1, 16, 25, 3.5, 50, 5.5,  85, 'crushing',     3,   'C10',    'Hammer',   'mace',        'metal',  90, { crushMul: .1 }, 'Heavy impact: Crushing Blow adds 60% instead of 50%.', { mace: true }],
  ['hammer',          'War Hammer',         'M', 2, 20, 30, 4.5, 75, 3.2,  75, 'crushing',     3,   'C10',    'Hammer',   'warhammer',   'metal', 110, { arPen: .1 }, 'Heavy armour penetration: ignores 10% of armour.', { mace: true }],
  ['waraxe',          'War Axe',            'M', 1, 17, 25, 3.3, 45, 3.3,  75, 'armourpierce', 2.5, 'H5C5',   'Sword',    'axe',         'metal',  80, {}, 'Mixed chopping and crushing: half chop, half crush.'],
  ['hammerpick',      'Hammer Pick',        'M', 1, 17, 23, 3.2, 40, 4.0,  75, 'armourdent',   3,   'P5C5',   'Hammer',   'warhammer',   'metal',  90, { arPen: .15 }, 'High armour penetration: ignores 15% of armour.'],
  ['scepter',         'Scepter',            'M', 1, 13, 22, 2.6, 25, 3.0,  75, 'stagger',      2.5, 'C10',    'Hammer',   'mace',        'metal',  90, { def: 5 }, 'Defensive efficiency: +5 defence skill.', { mace: true }],
  ['blackstaff',      'Black Staff',        'M', 2, 15, 24, 3.1, 35, 3.0,  50, 'doublestrike', 2.5, 'C10',    'Glaive',   'staff',       'wood',   80, { atk: 5 }, 'Offensive staff: +5 attack skill.'],
  ['gnarledstaff',    'Gnarled Staff',      'M', 2, 14, 21, 2.7, 20, 3.0,  40, 'concussion',   2,   'C10',    'Glaive',   'staff',       'wood',   80, { def: 5 }, 'Defensive caster hybrid: +5 defence skill.'],
  ['quarterstaff',    'Quarter Staff',      'M', 2, 13, 22, 2.6, 25, 3.0,  30, 'riposte',      3,   'C10',    'Glaive',   'quarterstaff','wood',   80, { wParry: 8 }, 'Parrying without a shield: the staff parries (AR 8, half chance).'],
  ['crook',           "Shepherd's Crook",   'M', 2,  10, 16, 2.2, 15, 2.0,  15, 'hamstring',    3,   'C10',    'Glaive',   'staff',       'wood',   60, {}, 'Defensive spacing: strikes from 2 tiles. Still the Herding tool.', { reach: 2 }],
  ['tetsubo',         'Tetsubo',            'M', 2, 22, 31, 4.3, 70, 6.0, 110, 'staminadrain', 3,   'C10',    'Hammer',   'maul',        'metal', 100, { drainMul: 1.5 }, 'Increased stamina damage: its stamina drains are 50% stronger.', { mace: true }],
  ['shortbow',        'Bow',                'A', 2, 15, 24, 3.0, 25, 1.0,  60, 'precision',    3,   'P10',    'Shortbow', 'bow',         'wood',   60, { aim: .35 }, 'Short movement recovery: aims in 0.35 s instead of 0.5 s.', { ammo: 'arrow', range: 9 }],
  ['compositebow',    'Composite Bow',      'A', 2, 19, 26, 3.6, 40, 1.5, 100, 'armourpierce', 2.5, 'P10',    'Shortbow', 'longbow',     'wood',   80, {}, 'Increased effective range: 10 tiles.', { ammo: 'arrow', range: 10 }],
  ['crossbow',        'Crossbow',           'A', 2, 20, 29, 4.0, 35, 3.5,  95, 'armourpierce', 3,   'P10',    'Crossbow', 'crossbow',    'wood',   80, { arPen: .1 }, 'Improved armour penetration: ignores 10% of armour.', { ammo: 'bolt', range: 10 }],
  ['heavycrossbow',   'Heavy Crossbow',     'A', 2, 24, 38, 5.4, 65, 4.5, 140, 'crushing',     2.5, 'P10',    'Crossbow', 'heavycrossbow','wood', 100, {}, 'Maximum ranged burst (its damage and 12-tile range are the innate).', { ammo: 'bolt', range: 12 }],
  ['repeatingcrossbow','Repeating Crossbow','A', 2, 11, 17, 1.9, 30, 3.5, 110, 'doublestrike', 2,   'P10',    'Crossbow', 'crossbow',    'wood',   80, { gap: .1 }, 'Fast attack interval (its 1.9 s interval is the innate); close bolts find the gaps: armour takes at most 65% of a bolt. 7-tile range.', { ammo: 'bolt', range: 7 }],
  ['cleaver',         'Cleaver',            'S', 1,  10, 22, 2.4, 20, 1.5,  25, 'bleeding',     3,   'H8S2',   'Sword',    'hatchet',     'metal',  60, { light: .2 }, 'Light armour slashing: +20% against cloth and leather armour.'],
  ['butcherknife',    'Butcher Knife',      'S', 1,  9, 17, 2.0, 15, 0.8,  15, 'bleeding',     3.5, 'S8P2',   'Dagger',   'dagger',      'metal',  50, { charges: 2, gap: .15 }, 'Poison compatibility: +2 venom charges. Finds the gaps: armour takes at most 65% of a blow.'],
  ['knife',           'Skinning Knife',     'S', 1,  9, 12, 1.8, 10, 0.3,   8, 'precision',    3.5, 'S7P3',   'Dagger',   'dagger',      'metal',  40, { beast: .25, gap: .1 }, 'Bonus against beasts: +25% damage to animals; armour takes at most 70% of a blow. Still the skinning tool.'] ];
SF.INNATE_KEYS = ['atk', 'def', 'parryShield', 'wParry', 'arPen', 'arPenMetal', 'light', 'pierceMul', 'reliable', 'wounded', 'opening', 'arc', 'armorWear', 'shieldPress',
  'missRecover', 'aim', 'drainMul', 'beast', 'charges', 'crushMul', 'cleaveMul', 'riposteMul', 'deepBleed', 'hpMul', 'lowStam', 'moveHit', 'mounted', 'gap'];
SF.WEAPON_SKILL_CODE = { S: 'swordsmanship', F: 'fencing', M: 'macefighting', A: 'archery', W: 'wrestling' };
SF.DMG_TYPES = { S: 'slash', P: 'pierce', C: 'crush', H: 'chop' };
SF.parseTypes = s => { const o = { slash: 0, pierce: 0, crush: 0, chop: 0 }; for (const [, k, n] of s.matchAll(/([SPCH])(\d+)/g)) o[SF.DMG_TYPES[k]] += +n / 10; return o; };
SF.WEAPONS = {};
for (const [id, n, sk, hands, lo, hi, int, str, kg, price, proc, ppm, types, fam, rig, mat, hp, inn, innText, x] of SF.WEAPON_ROWS) {
  const X = x || {};
  const w = SF.WEAPONS[id] = { id, n, skill: SF.WEAPON_SKILL_CODE[sk], hands, two: hands === 2 || undefined, dmg: [lo, hi], int, str, dex: 0, kg, price, proc, ppm,
    types: SF.parseTypes(types), fam, rig, mat, hp: Math.round(hp * ((inn && inn.hpMul) || 1)), inn: inn || {}, innText, mace: X.mace || undefined, ammo: X.ammo || undefined };
  w.reachTiles = w.ammo ? X.range : X.reach || 1; w.reach = w.ammo ? w.reachTiles : SF.TILE_REACH(w.reachTiles);
  w.long = !w.ammo && w.reachTiles >= 2;                                  // long weapons: point-blank penalty (SF.POINT_BLANK)
  w.stam = Math.max(0, Math.min(3, Math.round(str / 25)) - (w.inn.lowStam ? 1 : 0));   // stamina per swing (Shardfall choice, conservative)
  w.poison = !w.ammo && (w.skill === 'swordsmanship' || w.skill === 'fencing') && (w.types.slash + w.types.pierce) >= .5;   // a blade or a point can carry venom
}
SF.WEAPONS.unarmed = { id: 'unarmed', n: 'Fists', skill: 'wrestling', hands: 0, dmg: [1, 8], int: 2.5, str: 0, dex: 0, kg: 0, price: 0, proc: null, ppm: 0, types: SF.parseTypes('C10'), fam: 'Unarmed', rig: 'fist', mat: null, inn: {}, innText: '', reachTiles: 1, reach: SF.MELEE_REACH, stam: 0, poison: false };
/* compatibility for code that still reads the T2A fields (the server stack, PRs #57–#72, until it rebases): dice is the uniform range
   as one die, speed the UOSA speed number that gives the same delay at full stamina and DEX 100 under the old formula */
for (const k in SF.WEAPONS) { const w = SF.WEAPONS[k]; w.dice = [1, w.dmg[1] - w.dmg[0] + 1, w.dmg[0] - 1]; w.speed = Math.round(15000 / (200 * w.int * .9) * 10) / 10; if (w.ammo) w.proj = w.reach / SF.ARCHERY.flight; }
/* creatures that fight with a weapon (game.js MON_WPN): their blows roll that weapon's automatic proc, offline and on the server
   (MP-05-02). Orcs club, smugglers and the drowned captain cut, lizardmen thrust, trolls maul, ettins club; Wyrmhold's Tithe
   blades (src/wyrmhold.js) cut too. A creature never parries, so a cutlass's Riposte never fires from one. */
SF.MON_WPN = { orc: 'club', smuggler: 'cutlass', captain: 'cutlass', lizardman: 'spear', troll: 'maul', ettin: 'club', tithe_acolyte: 'cutlass', tithe_flayer: 'cutlass', np_marra: 'cutlass', np_brothers: 'club', np_snagtooth: 'maul' };   // np_: named foes, as their kind (shared/wildplaces.js)
SF.WEAPON_SKILLS = ['swordsmanship', 'macefighting', 'fencing', 'archery', 'wrestling'];
SF.POINT_BLANK = { melee: .9, ranged: 2, mul: .85 };   // long melee weapons closer than 0.9 m, bows closer than 2 m: hit chance × 0.85 (Shardfall choice)
/* relative damage before armour mitigation by damage type and the struck armour (spec table; none = 100 %) */
SF.ARMOR_TYPE_MUL = {
  none: { slash: 1, pierce: 1, crush: 1, chop: 1 },
  cloth: { slash: 1.15, pierce: 1.10, crush: 1.00, chop: 1.15 }, leather: { slash: 1.05, pierce: 1.10, crush: .95, chop: 1.05 },
  studded: { slash: .95, pierce: 1.05, crush: 1.00, chop: 1.00 }, chain: { slash: .85, pierce: 1.10, crush: 1.05, chop: .95 },
  ring: { slash: .90, pierce: 1.00, crush: 1.10, chop: 1.00 }, plate: { slash: .90, pierce: .95, crush: 1.10, chop: 1.00 } };   // v2: slash .75 → .90, crush 1.20 → 1.10 (the flat absorb tripled the gap)
SF.ARMOR_CLASS_OF = { cloth: 'cloth', leather: 'leather', studded: 'studded', bone: 'studded', chain: 'chain', ringmail: 'ring', ring: 'ring', plate: 'plate', dragon: 'plate', dragonscale: 'plate' };
SF.METAL_ARMOR = { chain: 1, ring: 1, plate: 1 };
SF.TYPE_MUL_CAP = [.7, 1.35];
/* armour gaps (Weapon Balance v2): no suit is perfect, so armour takes at most 75 % of a weapon blow from a player-like fighter (a creature's
   natural blow is unchanged); a point that finds the joints (inn.gap: the dagger, knives, kryss, sai) adds its own share on top */
SF.WEAPON_GAP = .25;
SF.weaponGap = w => SF.WEAPON_GAP + ((w && w.inn && w.inn.gap) || 0);                          // all damage-type and innate damage modifiers together stay inside this band
SF.typeMul = (w, cls) => { const t = SF.ARMOR_TYPE_MUL[cls] || SF.ARMOR_TYPE_MUL.none; let m = 0; for (const k in w.types) m += w.types[k] * t[k] * (k === 'pierce' && w.inn && w.inn.pierceMul ? w.inn.pierceMul : 1); return m || 1; };
/* material damage (Weapon Balance v2, docs/combat/WEAPON_BALANCE_V2.md §5): a share of the weapon's own roll, so a coloured metal or a rare
   wood lifts a dagger and a halberd by the same proportion and the full-loot gear gap stays bounded. Metals follow their smithing gate,
   woods their working gate; the top tier of each (valorite and mithril, heartwood, bloodwood and frostwood) is equal, and they differ in
   durability and weight (SF.METALS, SF.WOODS). Durability keeps those multipliers. */
SF.MAT_DMG = { iron: 0, dull_copper: .01, shadow_iron: .02, copper: .02, bronze: .03, golden: .03, agapite: .05, verite: .06, valorite: .08, mithril: .08,
  pine: 0, oak: .02, ash: .04, yew: .05, heartwood: .08, bloodwood: .08, frostwood: .08 };
SF.MAGIC_DMG = [0, .05, .10, .15, .20, .25];   // a magic weapon's damage level (Ruin … Doomwrought) → share of the roll (src/skills.js SK.magicDmg)
/* the gear share an item adds to its roll: its material and its magic damage level (quality is SF.QUALITY_PCT, read by SF.rawDamage) */
SF.gearPct = (it, o) => !it ? 0 : (SF.MAT_DMG[SF.matOf(it)] || 0) + (o && o.hideMagic ? 0 : it.magic && it.magic.k === 'dmg' ? SF.MAGIC_DMG[it.magic.l] || 0 : 0);
// armor rating of the one body piece Shardfall has (UO body pieces: leather 13, chainmail 28, platemail 40); buckler AR 7
SF.ARMOR_AR = { none: 0, cloth: 3, leather: 13, chain: 28, plate: 40 };
SF.SHIELD_AR = { buckler: 7 };
SF.ARMOR = SF.ARMOR_AR;
SF.ARMOR_SPEED = { plate: .06, chain: .03 };
SF.ARMOR_MANA = { plate: .30, chain: .15 };
SF.SWAP_TIME = .25;             // presentation: stowing a drawn weapon before a cast
SF.BRACE_PARRY = .12;            // Shardfall's Braced Guard: +12 points of parry chance for 0.8 s (not in T2A)

/* hit chance (Category:Weapon_Skills): (attack + 50) / (2 × (defence + 50)), clamped to [0, 1]. Tactics, Anatomy and armor never enter it. */
SF.hitChance = (atk, def) => clamp(0, 1, (atk + 50) / (2 * (def + 50)));
/* swing delay (V1.1): baseInterval × (1.15 − DEX/400) × (1 + (100 − stamina %)/200), floored to the 0.25 s tick, within 1.25–10 s.
   DEX is clamped to 0–125; stamina % = stamina / maximum stamina (maxStam omitted: stam is read as a percentage). The re-attack timer
   itself (SF.swingTick below) is unchanged: it runs while you move and the swing fires when it is ready and the target is in reach.
   Legacy call (stam, speedNumber): the T2A formula 15000 / ((stamina + 100) × speed), kept only for the unmerged server stack. */
SF.swingDelay = (stam, w, dex, maxStam) => {
  if (typeof w === 'number') return clamp(SF.SWING_MIN, SF.SWING_MAX, Math.floor(15000 / ((Math.max(0, stam) + 100) * w) / SF.TICK) * SF.TICK);
  const d = clamp(0, 125, dex === undefined ? 100 : dex), pct = clamp(0, 100, maxStam ? Math.max(0, stam) / maxStam * 100 : stam);
  const v = w.int * (1.15 - d / 400) * (1 + (100 - pct) / 200);
  return clamp(SF.SWING_MIN, SF.SWING_MAX, Math.floor(v / SF.TICK + 1e-9) * SF.TICK);
};
SF.rollDice = (d, rng) => { let t = d[2] || 0; for (let i = 0; i < d[0]; i++) t += 1 + Math.floor(rng() * d[1]); return t; };
/* % of rolled damage dealt: 0.50 + Tactics/100 (Tactics page: Tactics + 50 %) + Anatomy/500 (0–20 %) + STR/500 (0–20 %) */
SF.damageScale = o => .5 + clamp(0, 100, o.tactics || 0) / 100 + clamp(0, 100, o.anatomy || 0) / 500 + clamp(0, 100, o.str || 0) / 500;
SF.QUALITY_PCT = { exceptional: .08, low: -.08 };                  // Weapon Balance v2: exceptional +8 % of the roll, poor −8 % (T2A had a flat ±4)
SF.wearFactor = (cond, maxc) => cond === undefined ? 1 : clamp(0, 1, .5 + .5 * cond / (maxc || 100));   // 100 % condition → 100 %, 1 % → ~50 %
SF.parryChance = (parry, braced) => clamp(0, 1, parry / 200 + (braced ? SF.BRACE_PARRY : 0));          // Parrying page: skill / 2 %
SF.absorbRoll = (ar, rng) => ar <= 0 ? 0 : Math.ceil(ar / 2) + Math.floor(rng() * (ar - Math.ceil(ar / 2) + 1));   // 50–100 % of AR
/* stage 1: what the swing carries before any defence. o = {dice | range [lo, hi], roll, quality, cond, maxc, tactics, anatomy, str, scale} */
/* a uniform roll in [lo, hi]; precision (Precision Hit) rolls in the top 25 % of the range, reliable (the mace) averages two rolls */
SF.rollRange = (r, rng, o) => { let lo = r[0]; const hi = r[1]; if (o && o.precision) lo = lo + Math.ceil(.75 * (hi - lo)); const one = () => lo + Math.floor(rng() * (hi - lo + 1));
  return o && o.reliable ? Math.round((one() + one()) / 2) : one(); };
SF.rawDamage = (o, rng) => {
  const roll = o.roll !== undefined ? o.roll : o.range ? SF.rollRange(o.range, rng, o) : SF.rollDice(o.dice, rng);
  // gear (v2): quality, material and magic level are shares of the roll (SF.QUALITY_PCT, SF.gearPct); bonus: flat points (tests, scenarios)
  const base = (roll + (o.bonus || 0)) * (1 + (SF.QUALITY_PCT[o.quality] || 0) + (o.gear || 0));
  const scale = o.scale !== undefined ? o.scale : SF.damageScale(o);
  const wear = SF.wearFactor(o.cond, o.maxc);
  return { roll, base, scale, wear, value: Math.max(0, base) * scale * wear };
};
/* stage 2: defence, each step once, in the reference order (t=42652): shield parry → armor absorb → halve for a player recipient → round.
   d = {parry (skill), braced, shieldAR, armorAR, player (bool), mace (bool)} */
/* V1.1 additions, all optional: wParry (a weapon that parries without a shield: its AR at half the chance), parryBonus (points of parry
   chance from the wielder's weapon, minus the attacker's shield pressure), shieldMul (Shield Disruption on the next block), arMul (armour
   effectiveness after penetration and Armour Dent, SF.PROC.arMul) */
SF.mitigate = (value, d, rng) => {
  const r = { before: value, parried: false, shield: 0, armor: 0, armorWear: 0, halved: false };
  let v = value; const wp = !(d.shieldAR > 0) && d.wParry > 0, sar = d.shieldAR > 0 ? d.shieldAR : wp ? d.wParry : 0;
  if (sar > 0) { r.parryChance = clamp(0, 1, SF.parryChance(d.parry || 0, d.braced) * (wp ? .5 : 1) + (d.parryBonus || 0) / 100); if (rng() < r.parryChance) { r.parried = true; r.weaponParry = wp; r.shield = Math.min(v, SF.absorbRoll(sar, rng) * (d.shieldMul === undefined ? 1 : d.shieldMul)); v -= r.shield; } }
  const ar = d.arMul === undefined ? d.armorAR : Math.round(d.armorAR * d.arMul);
  if (ar > 0 && v > 0) { r.armor = Math.min(v * (1 - clamp(0, 1, d.gap || 0)), SF.absorbRoll(ar, rng)); v -= r.armor; if (d.mace) r.armorWear = roundHalfUp(r.armor / 2); }   // gap (v2): a point that finds the joints, armour takes at most 1 − gap of the blow
  if (d.player) { v /= 2; r.halved = true; }
  r.final = Math.max(0, roundHalfUp(v)); return r;
};
SF.MACE_STAM = [3, 5];

/* the swing timer: one readiness state per fighter. The timer runs from the last swing (or equip restart) against the delay of the weapon
   in hand now, at current stamina. Once it completes the swing is ready and stays ready (a held swing survives unequipping, a new
   target or a held spell). Equipping while not ready restarts the timer for the new weapon: no fresh swing per equip. A ready swing carries
   over only as far as the new weapon's own delay has passed since the timer started (owner, 2026-12-27): changing to a quick weapon between
   blows never brings a slow one round sooner, and changing back costs nothing. */
SF.newSwing = () => ({ t: -1e9, ready: true });
SF.swingTick = (st, now, stam, w, dex, mx) => { if (!st.ready && now - st.t >= SF.swingDelay(stam, w, dex, mx) - 1e-9) st.ready = true; return st.ready; };
SF.swingSpend = (st, now) => { st.t = now; st.ready = false; };
SF.swingEquip = (st, now, stam, w, dex, mx) => { const was = st.ready; st.ready = false; if (!SF.swingTick(st, now, stam, w, dex, mx) && !was) st.t = now; return st.ready; };
SF.swingLeft = (st, now, stam, w, dex, mx) => st.ready ? 0 : Math.max(0, SF.swingDelay(stam, w, dex, mx) - (now - st.t));
/* Stagger: the next attack comes up to `d` seconds later (a ready swing becomes `d` seconds from ready) */
SF.swingDelayBy = (st, now, stam, w, dex, mx, d) => { if (st.ready) { st.ready = false; st.t = now - SF.swingDelay(stam, w, dex, mx) + d; } else st.t += d; };

/* First Aid (Healing page): delays self/other, thresholds, heal range. Success, slips and the curves above the thresholds are noted per value. */
SF.FIRST_AID = { range: 2, time: { heal: [15, 5], cure: [18, 6], res: [0, 10] }, cureMin: 60, resMin: 80, slipHp: 4, slipChance: .02 };
SF.firstAidKind = p => p.ghost ? 'res' : p.poisoned ? 'cure' : p.hp < p.max ? 'heal' : null;
SF.firstAidTime = (kind, self) => SF.FIRST_AID.time[kind][self ? 0 : 1];
SF.healRange = (heal, ana) => [Math.floor(3 + ana / 5 + heal / 5), Math.floor(10 + ana / 5 + heal / 2)];
SF.healChance = (heal, slips) => clamp(0, 1, (heal + 10) / 100 - SF.FIRST_AID.slipChance * (slips || 0));    // never fails from 90 with no slips (UOSA forum); Shardfall choice
SF.cureChance = (heal, ana, slips) => heal < SF.FIRST_AID.cureMin || ana < SF.FIRST_AID.cureMin ? 0 : clamp(0, 1, .80 + (Math.min(heal, ana) - 60) / 200 - SF.FIRST_AID.slipChance * (slips || 0));   // 80 % at 60/60 (Healing page); rise to 100 % at 100: Shardfall choice
SF.resChance = (heal, ana, slips) => heal < SF.FIRST_AID.resMin || ana < SF.FIRST_AID.resMin ? 0 : clamp(0, 1, .25 + .02 * (Math.min(heal, ana) - 80) - SF.FIRST_AID.slipChance * (slips || 0));   // 25 % at 80/80 (Healing page); 65 % at 100: Shardfall choice
/* validate a treatment before a bandage is spent. h = healer {self, dist}, p = patient state {ghost, poisoned, hp, max, isPlayer, pet} */
SF.firstAidCheck = (p, o) => {
  if (!p) return { ok: false, reason: 'Choose a patient first.' };
  if (p.pet) return { ok: false, reason: 'Pets are treated with Veterinary (Treat pet).' };
  if (p.ghost && o.self) return { ok: false, reason: 'You cannot resurrect yourself.' };
  if (p.ghost && !p.isPlayer) return { ok: false, reason: 'Only a player ghost can be brought back with bandages.' };
  const kind = SF.firstAidKind(p); if (!kind) return { ok: false, reason: o.self ? 'You are not hurt.' : 'Your patient is not hurt.' };
  if (!o.self && o.dist > SF.FIRST_AID.range) return { ok: false, reason: `Stand within ${SF.FIRST_AID.range} m of your patient.` };
  if (o.bandages <= 0) return { ok: false, reason: 'You have no bandages.' };
  if (o.busy) return { ok: false, reason: 'You are already applying a bandage.' };
  return { ok: true, kind, time: SF.firstAidTime(kind, o.self) };
};
/* resolve one finished application. o = {kind, heal, ana, slips, missing}. Draw order: success roll, then amount. */
SF.firstAidResolve = (o, rng) => {
  const s = o.slips || 0, r = { kind: o.kind, slips: s };
  if (o.kind === 'heal') {
    r.chance = SF.healChance(o.heal, s); r.range = SF.healRange(o.heal, o.ana);
    if (rng() >= r.chance) { r.success = false; r.amount = 0; r.note = 'failed'; return r; }
    r.roll = r.range[0] + Math.floor(rng() * (r.range[1] - r.range[0] + 1));
    let a = r.roll - SF.FIRST_AID.slipHp * s; r.note = s ? 'slipped' : 'healed'; if (a < 1) { a = 1; r.note = 'barely'; }
    r.amount = Math.min(a, Math.max(0, Math.ceil(o.missing - 1e-9))); r.success = true; return r;   // whole HP; the patient's maximum still caps it
  }
  if (o.kind === 'cure') { r.chance = SF.cureChance(o.heal, o.ana, s); if (!r.chance) { r.success = false; r.note = 'unskilled'; return r; } r.success = rng() < r.chance; r.note = r.success ? 'cured' : 'cure_failed'; return r; }
  r.chance = SF.resChance(o.heal, o.ana, s); if (!r.chance) { r.success = false; r.note = 'unskilled'; return r; }
  r.success = rng() < r.chance; r.note = r.success ? 'resurrected' : 'res_failed'; return r;
};

/* active Anatomy: a coarse read that sharpens with skill; stamina shows from 80 */
SF.anatomyRead = (skill, t) => {
  const w = Math.max(5, Math.round(40 - skill * .35)), band = v => { const lo = clamp(0, 100, Math.floor(v / w) * w); return [lo, Math.min(100, lo + w)]; };
  const word = (v, a) => a[Math.min(a.length - 1, Math.floor(clamp(0, 99.9, v) / (100 / a.length)))];
  return { str: band(t.str), dex: band(t.dex), strWord: word(t.str, ['frail', 'slight', 'of ordinary strength', 'strong', 'very strong', 'mighty']), dexWord: word(t.dex, ['sluggish', 'clumsy', 'of ordinary agility', 'quick', 'very agile', 'blindingly fast']), stam: skill >= 80 ? [Math.round(t.stam), Math.round(t.maxStam)] : null };
};

/* ---------- save migration: combat skill keys (Blades → Swordsmanship, …), once ---------- */
SF.COMBAT_MIGRATION = 1;
SF.LEGACY_SKILL = { blades: 'swordsmanship', hammers: 'macefighting', knives: 'fencing', brawling: 'wrestling', medicine: 'healing', shieldwork: 'parrying' };
SF.LEGACY_POLEARMS = ['glaive'];          // the only legacy polearm item; it maps to the halberd (Swordsmanship)
SF.migrateCombatSkills = c => {
  if (!c || !c.skills || (c.combatMig || 0) >= SF.COMBAT_MIGRATION) return { changed: false };
  const sk = c.skills, before = Object.values(sk).reduce((a, s) => a + (s.v || 0), 0), out = { changed: true, moved: [], displaced: 0, collisions: [] };
  const put = (from, to) => {
    const s = sk[from]; if (!s) return; delete sk[from];
    const cur = sk[to]; out.moved.push(from + '→' + to);
    if (!cur) { sk[to] = { v: s.v || 0, lock: s.lock || 'raise' }; return; }
    const lo = Math.min(s.v || 0, cur.v || 0); out.collisions.push({ to, kept: Math.max(s.v || 0, cur.v || 0), displaced: lo, from });
    if ((s.v || 0) > (cur.v || 0)) sk[to] = { v: s.v, lock: s.lock || 'raise' };
    out.displaced += lo;
  };
  for (const k in SF.LEGACY_SKILL) put(k, SF.LEGACY_SKILL[k]);
  if (sk.polearms) { const w = c.equip && c.equip.weapon, wid = w && SF.LEGACY_POLEARMS.includes(w.id) ? SF.ITEMS[w.id].wpn : 'glaive'; out.polearmsTo = SF.WEAPONS[wid].skill; put('polearms', out.polearmsTo); }
  for (const [k] of SF.SKILLS) if (!sk[k]) sk[k] = { v: 0, lock: 'raise' };
  c.skillPool = (c.skillPool || 0) + out.displaced;
  if (c.gainLog) { const g = {}; for (const key in c.gainLog) { const i = key.indexOf('|'), sk0 = i < 0 ? key : key.slice(0, i), nk = (SF.LEGACY_SKILL[sk0] || (sk0 === 'polearms' ? out.polearmsTo || 'swordsmanship' : sk0)) + (i < 0 ? '' : key.slice(i)); g[nk] = (g[nk] || []).concat(c.gainLog[key]); } c.gainLog = g; }
  if (Array.isArray(c.lowerRank)) c.lowerRank = [...new Set(c.lowerRank.map(k => SF.LEGACY_SKILL[k] || (k === 'polearms' ? out.polearmsTo : k)))];
  c.combatMig = SF.COMBAT_MIGRATION;
  out.conserved = Object.values(sk).reduce((a, s) => a + (s.v || 0), 0) + out.displaced === before;
  return out;
};
/* ---------- save migration: Weapon System V1.1 (save v10) ----------
   Item ids are kept, so every saved weapon stays what it was. The only fix-up: a shield worn beside a weapon that is now two-handed
   (pickaxe, crook) moves to the pack. Returns what moved. Idempotent. pack = the actor's pack item array. */
SF.migrateWeaponsV11 = (c, pack) => {
  const out = { moved: [] }; const e = c && c.equip; if (!e || !e.weapon || !e.shield) return out;
  const w = SF.weaponOf(e.weapon); if (!(w && w.two) || !Array.isArray(pack)) return out;
  pack.push(e.shield); out.moved.push(e.shield.id); e.shield = null; return out;
};
/* spend reform points from the pool on one skill: never past 100.0 or the 700.0 total */
SF.assignPool = (c, key, tenths) => {
  const s = c.skills[key]; if (!s || !(c.skillPool > 0)) return 0;
  const n = Math.max(0, Math.min(tenths, c.skillPool, SF.SKILL_MAX - s.v, SF.SKILL_CAP - SF.totalSkill(c)));
  s.v += n; c.skillPool -= n; return n;
};

SF.POISON = { 1: 2, 2: 3, 3: 4, 4: 6 }; SF.POISON_TICKS = 4; SF.POISON_GAP = 2;   // per tick: lesser, regular, greater, deadly
/* poison landing on someone already poisoned or not (pure; the game's applyPoison and the balance simulator both use it): none yet starts
   a fresh poison whose first tick is SF.POISON_GAP s away; a stronger tier replaces it and keeps the pending tick; an equal or weaker
   tier changes nothing (returns null), so repeated hits never restart the clock */
SF.poisonOnto = (cur, tier, now) => !(tier > 0) ? null : !cur ? { tier, ticks: SF.POISON_TICKS, next: now + SF.POISON_GAP }
  : tier > cur.tier ? { tier, ticks: SF.POISON_TICKS, next: cur.next } : null;
SF.CONSUMABLES = {
  draught:  { n: 'Healing draught', heal: 24, cd: 16, fam: 'heal' },
  stamtonic:{ n: 'Stamina tonic', stam: 25, cd: 14, fam: 'stam' },
  antidote: { n: 'Antidote', cure: true, cd: 10, fam: 'cure' },
  manatonic:{ n: 'Mana tonic', mana: 20, cd: 20, fam: 'mana' },
  cinder:   { n: 'Cinder flask', blast: 15, radius: 2.4, fuse: 1.3, cd: 14, fam: 'flask' }
};
SF.CONSUME_GAP = 1.2;
/* consumable timers through a save (SF-QA-010): per family and the shared gap, saved as seconds left like the proc cooldowns
   (SF.PROC.cdSave). Loading keeps only known families, clamps each to its own longest cooldown and the gap to SF.CONSUME_GAP,
   and drops damaged entries, so a tampered or broken save can never lock a potion for long and an older save without them loads as before. */
SF.CONSUME_FAMS = () => { const o = {}; for (const k in SF.CONSUMABLES) { const c = SF.CONSUMABLES[k]; o[c.fam] = Math.max(o[c.fam] || 0, c.cd); } return o; };
SF.consumeCdSave = (cd, gap, now) => { const o = {}; for (const k in cd || {}) { const left = Math.round((cd[k] - now) * 100) / 100; if (left > 0) o[k] = left; }
  const g = Math.round(((gap || 0) - now) * 100) / 100; if (g > 0) o._gap = g; return o; };
SF.consumeCdLoad = (o, now) => { const F = SF.CONSUME_FAMS(), cd = {}; let gap = 0;
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const k in o) { const v = +o[k]; if (!Number.isFinite(v) || v <= 0) continue;
    if (k === '_gap') gap = now + Math.min(v, SF.CONSUME_GAP); else if (Object.prototype.hasOwnProperty.call(F, k)) cd[k] = now + Math.min(v, F[k]); }
  return { cd, gap }; };

/* ---------------- magic (§7) ---------------- */
SF.REAGENT = { R: 'reedash', S: 'shelldust', M: 'marshroot', L: 'lanternoil', B: 'blacksalt' };
SF.SPELLS = [
  { id: 'mend', n: 'Mend', min: 0, mp: 5, prep: .35, r: 'M', t: 'ally', heal: [12, .07], walk: .7 },
  { id: 'needle', n: 'Needle Spark', min: 0, mp: 5, prep: .30, r: 'R', t: 'enemy', flat: 3, walk: .7 },
  { id: 'brightmark', n: 'Brightmark', min: 10, mp: 6, prep: .45, r: 'L', t: 'ground', range: 7, radius: 4, reveal: 3 },
  { id: 'cleanse', n: 'Cleanse', min: 20, mp: 8, prep: .60, r: 'MS', t: 'ally', cure: true },
  { id: 'ember', n: 'Ember Dart', min: 20, mp: 8, prep: .50, r: 'RL', t: 'enemy', dmg: 11, travel: .35, el: 'fire' },
  { id: 'hex', n: 'Dampening Hex', min: 25, mp: 8, prep: .55, r: 'BS', t: 'enemy', hex: 5 },
  { id: 'stoneveil', n: 'Stoneveil', min: 30, mp: 10, prep: .65, r: 'SM', t: 'ally', absorb: 16, dur: 6 },
  { id: 'step', n: 'Step Between', min: 35, mp: 12, prep: .65, r: 'RB', t: 'ground', range: 3, blink: true },
  { id: 'gmend', n: 'Greater Mend', min: 40, mp: 15, prep: 1.10, r: 'MLS', t: 'ally', heal: [25, .12] },
  { id: 'venom', n: 'Mire Venom', min: 45, mp: 12, prep: .75, r: 'MB', t: 'enemy', poison: 2, delay: .2 },
  { id: 'siltbind', n: 'Siltbind', min: 50, mp: 15, prep: .85, r: 'RM', t: 'ground', range: 7, radius: 1.8, root: 1.8 },
  { id: 'cinderseal', n: 'Cinder Seal', min: 55, mp: 17, prep: .90, r: 'RLB', t: 'enemy', dmg: 26, delay: 1.25, el: 'fire', mark: true },
  { id: 'tidelance', n: 'Tidelance', min: 60, mp: 19, prep: .95, r: 'RSL', t: 'enemy', dmg: 28, travel: .25, los: true },
  { id: 'unweave', n: 'Unweave', min: 65, mp: 17, prep: .80, r: 'SB', t: 'enemy', unweave: true },
  { id: 'lantern', n: 'Lantern Return', min: 65, mp: 20, prep: 3.0, r: 'MLB', t: 'self', recall: true },
  { id: 'curtain', n: 'Sable Curtain', min: 70, mp: 20, prep: 1.0, r: 'SMB', t: 'ground', range: 9, radius: 3, cloud: 4 },
  { id: 'saltstorm', n: 'Saltstorm', min: 75, mp: 25, prep: 1.25, r: 'RSLB', t: 'ground', range: 7, radius: 2.2, dmg: 22, warn: .65 },
  { id: 'bellfire', n: 'Bellfire', min: 80, mp: 27, prep: 1.45, r: 'RLMB', t: 'enemy', dmg: 36, delay: .45, el: 'fire' },
  { id: 'reedling', n: 'Call the Reedling', min: 85, mp: 32, prep: 1.60, r: 'RSMB', t: 'self', summon: 20 },
  { id: 'wakecall', n: 'Wakecall', min: 90, mp: 35, prep: 5.0, r: 'RSMLB', t: 'ally', revive: true }];
SF.SPELL = {}; for (const s of SF.SPELLS) SF.SPELL[s.id] = s;
SF.SPELL_RANGE = 9; SF.HOLD_TIME = 3; SF.SPELL_RECOVERY = .35; SF.PREP_DRIFT = .3;
SF.spellSuccess = (spellcraft, min) => clamp(.80, .99, .80 + .004 * (spellcraft - min));
SF.spellDamage = (base, focus, ward) => roundHalfUp(base * (.75 + .005 * focus) * (1 - .003 * ward));
SF.interruptCost = mp => Math.ceil(mp / 2);
SF.manaRegen = (med, armor) => (1 + .022 * med) * (1 - (typeof armor === 'number' ? clamp(0, 1, armor) : (SF.ARMOR_MANA[armor] || 0)));   // armor: a suit key (legacy) or the equipment's meditation interference 0–1
SF.MEDITATE_BONUS = 4; SF.MEDITATE_DELAY = 3; SF.MEDITATE_SETTLE = .6;

/* ---------------- items ---------------- */
// kg, stack, cat, trade (false = protected), extra fields
SF.ITEMS = {
  gold:       { n: 'Gold', kg: .001, stack: 1, cat: 'coin' },
  journal:    { n: 'Skill journal', kg: 0, cat: 'protected', trade: false },
  garment:    { n: 'Plain respawn tunic', kg: .3, cat: 'protected', trade: false, slot: 'armor', armor: 'none' },
  pine:       { n: 'Pine log', kg: 1.5, stack: 1, cat: 'timber' },
  ore:        { n: 'Iron ore', kg: 1.2, stack: 1, cat: 'ore' },
  ironbar:    { n: 'Iron bar', kg: .8, stack: 1, cat: 'metal' },
  ironshard:  { n: 'Iron shard', kg: .05, stack: 1, cat: 'metal' },
  hide:       { n: 'Hide', kg: .6, stack: 1, cat: 'hide' },
  sinew:      { n: 'Sinew', kg: .05, stack: 1, cat: 'hide' },
  strap:      { n: 'Leather strap', kg: .1, stack: 1, cat: 'hide' },
  cloth:      { n: 'Cloth', kg: .2, stack: 1, cat: 'cloth' },
  meat:       { n: 'Raw meat', kg: .4, stack: 1, cat: 'food' },
  cookedmeat: { n: 'Roast meat', kg: .3, stack: 1, cat: 'food', use: 'eat' },
  fish:       { n: 'Brine perch', kg: .5, stack: 1, cat: 'food' },
  cookedfish: { n: 'Grilled perch', kg: .3, stack: 1, cat: 'food', use: 'eat' },
  vial:       { n: 'Empty vial', kg: .1, stack: 1, cat: 'alch' },
  reedash:    { n: 'Reed ash', kg: .02, stack: 1, cat: 'reagent' },
  shelldust:  { n: 'Shell dust', kg: .02, stack: 1, cat: 'reagent' },
  marshroot:  { n: 'Marshroot', kg: .02, stack: 1, cat: 'reagent' },
  lanternoil: { n: 'Lantern oil', kg: .02, stack: 1, cat: 'reagent' },
  blacksalt:  { n: 'Black salt', kg: .02, stack: 1, cat: 'reagent' },
  bandage:    { n: 'Bandage', kg: .02, stack: 1, cat: 'medic', use: 'bandage' },
  draught:    { n: 'Healing draught', kg: .3, stack: 1, cat: 'potion', use: 'consume' },
  stamtonic:  { n: 'Stamina tonic', kg: .3, stack: 1, cat: 'potion', use: 'consume' },
  antidote:   { n: 'Antidote', kg: .3, stack: 1, cat: 'potion', use: 'consume' },
  manatonic:  { n: 'Mana tonic', kg: .3, stack: 1, cat: 'potion', use: 'consume' },
  cinder:     { n: 'Cinder flask', kg: .4, stack: 1, cat: 'potion', use: 'consume' },
  arrow:      { n: 'Arrow', kg: .01, stack: 1, cat: 'ammo' },
  bolt:       { n: 'Bolt', kg: .02, stack: 1, cat: 'ammo' },
  hatchet:    { n: 'Hatchet', kg: 1.5, cat: 'tool', tool: 'lumberjacking', slot: 'weapon', wpn: 'hatchet' },
  pickaxe:    { n: 'Pickaxe', kg: 2.5, cat: 'tool', tool: 'mining', slot: 'weapon', wpn: 'pickaxe' },
  knife:      { n: 'Skinning knife', kg: .3, cat: 'tool', tool: 'carve', slot: 'weapon', wpn: 'knife' },
  rod:        { n: 'Fishing rod', kg: 1, cat: 'tool', tool: 'fishing' },
  tongs:      { n: 'Smith tongs', kg: 1, cat: 'tool', tool: 'smithing' },
  sewkit:     { n: 'Sewing kit', kg: .3, cat: 'tool', tool: 'tailoring' },
  dagger:     { n: 'Iron dagger', kg: .8, cat: 'weapon', slot: 'weapon', wpn: 'dagger' },
  sword:      { n: 'Iron sword', kg: 2.5, cat: 'weapon', slot: 'weapon', wpn: 'sword' },
  hammer:     { n: 'War hammer', kg: 3.2, cat: 'weapon', slot: 'weapon', wpn: 'hammer' },
  glaive:     { n: 'Glaive', kg: 4, cat: 'weapon', slot: 'weapon', wpn: 'glaive' },
  shortbow:   { n: 'Shortbow', kg: 1, cat: 'weapon', slot: 'weapon', wpn: 'shortbow' },
  crossbow:   { n: 'Crossbow', kg: 3.5, cat: 'weapon', slot: 'weapon', wpn: 'crossbow' },
  heavycrossbow: { n: 'Heavy crossbow', kg: 4.5, cat: 'weapon', slot: 'weapon', wpn: 'heavycrossbow' },
  battleaxe:  { n: 'Battle axe', kg: 4, cat: 'weapon', slot: 'weapon', wpn: 'battleaxe' },
  mace:       { n: 'Mace', kg: 3, cat: 'weapon', slot: 'weapon', wpn: 'mace' },
  waraxe:     { n: 'War axe', kg: 3.3, cat: 'weapon', slot: 'weapon', wpn: 'waraxe' },
  kryss:      { n: 'Kryss', kg: 1, cat: 'weapon', slot: 'weapon', wpn: 'kryss' },
  spear:      { n: 'Spear', kg: 3.5, cat: 'weapon', slot: 'weapon', wpn: 'spear' },
  buckler:    { n: 'Pine buckler', kg: 2, cat: 'shield', slot: 'shield' },
  clothvest:  { n: 'Cloth gambeson', kg: 1.5, cat: 'armor', slot: 'armor', armor: 'cloth' },
  leather:    { n: 'Leather armor', kg: 6, cat: 'armor', slot: 'armor', armor: 'leather' },
  chain:      { n: 'Chain armor', kg: 12, cat: 'armor', slot: 'armor', armor: 'chain' },
  plate:      { n: 'Plate armor', kg: 18, cat: 'armor', slot: 'armor', armor: 'plate' },
  lockpick:   { n: 'Lockpick', kg: .02, stack: 1, cat: 'tool' },
  trapkit:    { n: 'Snare kit', kg: .8, stack: 1, cat: 'tool' },
  repairkit:  { n: 'Repair kit', kg: 1, stack: 1, cat: 'tool' },
  lute:       { n: 'Reed lute', kg: 1.5, cat: 'tool', tool: 'musicianship' },
  venom:      { n: 'Mire venom vial', kg: .2, stack: 1, cat: 'potion' },
  bellshard:  { n: 'Bell-bronze shard', kg: .3, stack: 1, cat: 'metal' },
  silk:       { n: 'Mire silk', kg: .05, stack: 1, cat: 'cloth' },
  /* Hearthwake (winter launch event, shared/hearthwake.js): the keepsake of its last quest. No price: no counter buys it, so it is never a gold source */
  hearthstar: { n: 'Hearthwake star', kg: .2, cat: 'keepsake', trade: true, flavor: 'A carved and gilded star, hung in a window on the longest night so that the lost find their way home. A keepsake of Hearthwake.' },
  wick:       { n: 'Dry wick', kg: .05, stack: 1, cat: 'quest', trade: false },   // A Light for the Quay (game.js); here since MP-05-10c, so the server knows it
  /* the stolen royal letter (quest LT1, docs/design/STOLEN_LETTER.md). quest: only someone on that errand, without one already, may pick it up.
     No price and nosell: selling it is an ending of the errand (GQD.LT1.ends), paid once, never a shop good */
  royal_letter: { n: 'Sealed royal letter', kg: .05, cat: 'quest', trade: false, nosell: true, quest: 'LT1', icon: 'bank_note', flavor: 'The king’s seal, still whole. Sergeant Hale at the barracks wants it back. Nell Cutter at the docks pays for what others want back. Break the seal and it is yours, and no one will take it any more.' },
  royal_letter_open: { n: 'The king’s letter, opened', kg: .05, cat: 'keepsake', trade: true, nosell: true, icon: 'blankscroll', flavor: '“To Captain Wavecrest, by hand. The bell rang again on Tuesday, from under the water by the West Gate shore. If your men heard it, it was the wind. You and I were boys when it last rang, and we both know whose hand was on the rope. Burn this. S.”' },
  /* trade goods (shared/towntrade.js CARGO, docs/design/TOWN_TRADE.md): bought where they are made, carried to the towns that want them.
     Heavy on purpose: a back carries a few, a pack beast or a ship's hold a load. icon: an existing backpack icon until their own art */
  tg_saltfish: { n: 'Barrel of salt fish', kg: 20, stack: 1, cat: 'cargo', icon: 'fish' },
  tg_ironware: { n: 'Crate of ironware', kg: 30, stack: 1, cat: 'cargo', icon: 'ironbar' },
  tg_furs:     { n: 'Bale of furs', kg: 20, stack: 1, cat: 'cargo', icon: 'hide' },
  tg_timber:   { n: 'Bundle of seasoned oak', kg: 30, stack: 1, cat: 'cargo', icon: 'pine' },
  tg_herbs:    { n: 'Chest of dried herbs', kg: 20, stack: 1, cat: 'cargo', icon: 'marshroot' },
  tg_linen:    { n: 'Bolt of fine linen', kg: 20, stack: 1, cat: 'cargo', icon: 'cloth' }
};
/* Weapon System V1.1: the 33 new weapons become items with their registry id (the 15 existing weapon items and the crook keep theirs).
   Until the weapon art batch lands each one borrows the backpack icon of its closest existing weapon (icon) and a rig geometry
   (SF.WEAPONS[id].rig); the missing art is listed in assets/equipment-icons/missing-icons.json and docs/combat/WEAPON_V1_1_ART.md.
   v0.91: the stand-in also picks the 3D player's weapon model (h3WeaponLook in src/game.js), so it must share the weapon's attack family. */
SF.WEAPON_ICON_STANDIN = { broadsword: 'sword', vikingsword: 'sword', katana: 'sword', scimitar: 'sword', cutlass: 'sword', boneharvester: 'sword', crescentblade: 'glaive',
  axe: 'battleaxe', doubleaxe: 'battleaxe', executionersaxe: 'battleaxe', largebattleaxe: 'battleaxe', twohandedaxe: 'battleaxe', bardiche: 'glaive', scythe: 'glaive',
  warfork: 'spear', shortspear: 'spear', pike: 'spear', lance: 'spear', doublestaff: 'spear', sai: 'dagger', club: 'mace', maul: 'hammer', warmace: 'mace', hammerpick: 'hammer',
  scepter: 'mace', blackstaff: 'spear', gnarledstaff: 'spear', quarterstaff: 'spear', tetsubo: 'hammer', compositebow: 'shortbow', repeatingcrossbow: 'crossbow', cleaver: 'hatchet',
  butcherknife: 'knife', crook: 'spear' };
SF.WEAPON_NEW = [];
for (const id in SF.WEAPONS) { const w = SF.WEAPONS[id]; if (id === 'unarmed' || id === 'crook' || SF.ITEMS[id]) continue;
  SF.ITEMS[id] = { n: w.n, kg: w.kg, cat: 'weapon', slot: 'weapon', wpn: id, icon: SF.WEAPON_ICON_STANDIN[id] }; SF.PRICES_NEW = SF.PRICES_NEW || {}; SF.PRICES_NEW[id] = w.price; SF.WEAPON_NEW.push(id); }
for (const k in SF.ITEMS) { SF.ITEMS[k].id = k; if (SF.ITEMS[k].trade === undefined) SF.ITEMS[k].trade = true; }
SF.PRICES = { pine: 3, ore: 4, ironbar: 16, ironshard: 1, hide: 4, sinew: 2, strap: 3, cloth: 2, meat: 2, cookedmeat: 6, fish: 3, cookedfish: 7, vial: 3,
  reedash: 2, shelldust: 2, marshroot: 3, lanternoil: 3, blacksalt: 4, bandage: 2, draught: 25, stamtonic: 18, antidote: 15, manatonic: 22, cinder: 30, arrow: 1, bolt: 1,
  hatchet: 20, pickaxe: 24, knife: 8, rod: 12, tongs: 15, sewkit: 6, dagger: 30, sword: 70, hammer: 75, glaive: 110, shortbow: 60, crossbow: 95, heavycrossbow: 140, battleaxe: 85, mace: 60, waraxe: 75, kryss: 70, spear: 65, buckler: 40,
  clothvest: 30, leather: 90, chain: 220, plate: 420, lockpick: 4, trapkit: 20, repairkit: 30, lute: 40, venom: 22, bellshard: 45, silk: 6,
  tg_saltfish: 60, tg_ironware: 85, tg_furs: 75, tg_timber: 50, tg_herbs: 80, tg_linen: 65 };
Object.assign(SF.PRICES, SF.PRICES_NEW); delete SF.PRICES_NEW;
/* MP-08h-02, player housing (docs/design/HOUSING.md): a deed for every plan that can be placed now, and the architect's surveyor's rod,
   from the housing rules (shared/housing.js SF_HOUSING: the plans and prices live there and nowhere else). The browser game calls this
   when shared/housing.js loads (after this file); the server's rules adapter calls it after loading the rules. A deed is an item like
   any other (traded, stolen, looted, banked), sold by an architect online only (`online`), never bought back by a shop (`deed`: the
   architect's buy-back is MP-08h-06). */
SF.addDeeds = HS => {
  if (!HS || !HS.PLANS || SF.ITEMS[HS.SURVEY_ROD]) return;
  for (const pid of Object.keys(HS.PLANS)) { const p = HS.PLANS[pid]; if (p.later) continue; const id = HS.deedId(pid);
    SF.ITEMS[id] = { id, n: 'Deed: ' + p.n.toLowerCase(), kg: .1, cat: 'scroll', icon: 'tmap', deed: pid, online: true, trade: true }; SF.PRICES[id] = p.price; }
  SF.ITEMS[HS.SURVEY_ROD] = { id: HS.SURVEY_ROD, n: 'Surveyor\'s rod', kg: 1, cat: 'tool', icon: 'rod', survey: true, trade: true }; SF.PRICES[HS.SURVEY_ROD] = HS.SURVEY_PRICE;
  if (HS.VENDOR) { const V = HS.VENDOR; SF.ITEMS[V.CONTRACT] = { id: V.CONTRACT, n: 'Contract of hire: vendor', kg: .1, cat: 'scroll', icon: 'tmap', vendor: true, online: true, trade: true }; SF.PRICES[V.CONTRACT] = V.PRICE; }   // UOR-4a: a player vendor, placed in your house
};

let UID = 1;
SF.setUidBase = n => { UID = Math.max(UID, n); };
SF.newItem = (id, qty, extra) => Object.assign({ uid: UID++, id, qty: qty || 1 }, extra || {});
SF.newContainer = (kind, owner) => ({ cid: 'c' + (UID++), kind, owner: owner || null, items: [], ver: 0 });
SF.itemKg = it => SF.ITEMS[it.id].kg * it.qty;
SF.containerKg = c => c.items.reduce((a, it) => a + SF.itemKg(it) + (it.items ? SF.containerKg(it) : 0), 0);   // nested containers count their contents
SF.count = (c, id) => c.items.reduce((a, it) => a + (it.id === id ? it.qty : 0), 0);
SF.canStack = (a, b) => SF.ITEMS[a.id].stack && a.id === b.id && (a.q || 0) === (b.q || 0) && !a.maker && !b.maker;

/* addItem respects slot and weight caps when cap is given; returns {ok, reason} */
SF.addItem = (c, it, cap) => {
  const ex = c.items.find(o => SF.canStack(o, it));
  if (cap) {
    if (!ex && c.items.length >= cap.slots) return { ok: false, reason: 'no free slot (' + cap.slots + ' stacks)' };
    if (SF.containerKg(c) + SF.itemKg(it) + (it.items ? SF.containerKg(it) : 0) > cap.kg + 1e-9) return { ok: false, reason: 'too heavy to carry' };
  }
  if (ex) ex.qty += it.qty; else c.items.push(it);
  c.ver++; return { ok: true };
};
SF.removeQty = (c, id, qty) => {
  if (qty === 0) return true; if (!Number.isSafeInteger(qty) || qty < 0) return false;
  if (SF.count(c, id) < qty) return false;
  for (let i = c.items.length - 1; i >= 0 && qty > 0; i--) { const it = c.items[i]; if (it.id !== id) continue; const t = Math.min(qty, it.qty); it.qty -= t; qty -= t; if (it.qty <= 0) c.items.splice(i, 1); }
  c.ver++; return true;
};
/* item shape: a known id, a positive safe-integer uid and quantity, and a single unit for anything that does not stack */
SF.validQty = q => Number.isSafeInteger(q) && q >= 1;
SF.itemShapeOk = it => !!(it && Number.isSafeInteger(it.uid) && it.uid > 0 && SF.ITEMS[it.id] && SF.validQty(it.qty) && (SF.ITEMS[it.id].stack || it.qty === 1));
/* transfer: move qty of the item with uid from -> to. Version guard optional. Conserves units exactly.
   qty undefined → the whole stack; otherwise a whole number from 1 to the stack size. Anything else, a move into the same
   container, a partial move of a non-stacking item or a malformed item is refused before anything changes. */
SF.transfer = (from, to, uid, qty, opt) => {
  opt = opt || {};
  if (!from || !to || !Array.isArray(from.items) || !Array.isArray(to.items)) return { ok: false, reason: 'no such container' };
  if (from === to) return { ok: false, reason: 'it is already there' };
  if (opt.fromVer !== undefined && opt.fromVer !== from.ver) return { ok: false, reason: 'container changed, try again' };
  const idx = from.items.findIndex(it => it.uid === uid); if (idx < 0) return { ok: false, reason: 'item is gone' };
  const it = from.items[idx]; if (!SF.itemShapeOk(it)) return { ok: false, reason: 'that item is damaged' };
  if (qty === undefined) qty = it.qty; else if (!SF.validQty(qty) || qty > it.qty) return { ok: false, reason: 'invalid quantity' };
  if (qty < it.qty && !SF.ITEMS[it.id].stack) return { ok: false, reason: 'that does not split' };
  // a part split off is a new stack: a new session uid and no persistent id (the server gives it its own; SF-QA-014). The
  // remainder keeps its ids, a whole stack moves with them, and a stack that merges into another is gone with its ids.
  let moving = it; if (qty < it.qty) { moving = Object.assign({}, it, { uid: UID++, qty }); delete moving.sid; }
  const r = SF.addItem(to, moving === it ? it : moving, opt.cap);
  if (!r.ok) return r;
  if (moving === it) { from.items.splice(idx, 1); } else { it.qty -= qty; }
  from.ver++; return { ok: true, qty };
};

/* what never leaves its character (trade: false: the journal, a quest's own thing) goes into no bank or hold either: the bank took the sealed royal
   letter, and its giver, who looked in the pack, handed out a second one (QA356-05). The page and the server ask the same; taking such a thing
   out of a bank it is already in stays open. '' when it may go */
SF.keepRefusal = it => it && SF.ITEMS[it.id] && SF.ITEMS[it.id].trade === false ? 'That stays with you: it cannot be put away.' : '';
/* a quest's own thing this character has, in the pack or (from before that rule) in the bank */
SF.questHas = (ch, id) => SF.count(ch.pack, id) + (ch.bank && ch.bank.items ? SF.count(ch.bank, id) : 0);
/* which of these stored things are spare quest things (SF.ITEMS[id].quest): all of them once the errand is not in hand, else all but one, the pack's
   first. rows: { id, bank }; active(quest). An opened letter is a keepsake, not one of these */
SF.questSpare = (rows, active) => { const seen = new Set(), of = r => SF.ITEMS[r.id] && SF.ITEMS[r.id].quest; return rows.filter(of).sort((a, b) => !!a.bank - !!b.bank).filter(r => !active(of(r)) || seen.has(r.id) || !seen.add(r.id)); };

/* QA v0.311 P1: how many units of stack `it` addItem would take into `to` under `cap` (no cap: the whole stack). The pack window,
   the ship's hold and the bank offer this as the default part to move, so a merged load too heavy to lift at once comes out in
   legal trips. 0 when nothing fits: no free slot for a new stack, or not even one unit's weight. */
SF.fitQty = (to, it, cap) => {
  if (!it || !SF.ITEMS[it.id] || !SF.validQty(it.qty)) return 0;
  if (!cap) return it.qty;
  const ex = to.items.find(o => o !== it && SF.canStack(o, it));
  if (!ex && to.items.length >= cap.slots) return 0;
  const unit = SF.ITEMS[it.id].kg, nest = it.items ? SF.containerKg(it) : 0, room = cap.kg - SF.containerKg(to) - nest + 1e-9;
  if (!SF.ITEMS[it.id].stack) return room >= unit * it.qty ? it.qty : 0;
  if (!(unit > 0)) return room >= 0 ? it.qty : 0;
  return Math.max(0, Math.min(it.qty, Math.floor(room / unit)));
};

/* death transaction (§4): all tradeable carried items + equipment move into one corpse; protected stays. */
SF.CORPSE_LIFE = 12 * 60; SF.LOOT_RIGHTS = 90;
SF.deathTransaction = (ch, now, pos) => {
  const corpse = SF.newContainer('corpse', ch.id); corpse.pos = pos; corpse.diedAt = now; corpse.expires = now + SF.CORPSE_LIFE; corpse.name = ch.name;
  const keep = [];
  for (const it of ch.pack.items) (SF.ITEMS[it.id].trade ? corpse.items : keep).push(it);
  for (const s of Object.keys(ch.equip)) { const it = ch.equip[s]; if (!it) continue; if (SF.ITEMS[it.id].trade) { corpse.items.push(it); ch.equip[s] = null; } }
  ch.pack.items = keep; ch.pack.ver++;
  if (!keep.some(i => i.id === 'garment') && !(ch.equip.armor && ch.equip.armor.id === 'garment')) { if (!ch.equip.armor) ch.equip.armor = SF.newItem('garment', 1); else keep.push(SF.newItem('garment', 1)); }
  if (!keep.some(i => i.id === 'journal')) keep.push(SF.newItem('journal', 1));
  return corpse;
};
SF.lootStatus = (corpse, actorId, now) => {
  if (now - corpse.diedAt >= SF.LOOT_RIGHTS) return { lawful: true, label: 'open to all' };
  if (corpse.owner === actorId) return { lawful: true, label: 'your body' };
  return { lawful: false, label: 'criminal to loot for ' + Math.ceil(SF.LOOT_RIGHTS - (now - corpse.diedAt)) + ' s' };
};
SF.unitsOf = conts => { const m = {}; for (const c of conts) for (const it of (c.items || [])) m[it.id] = (m[it.id] || 0) + it.qty; return m; };

/* ---------------- recipes (§9) ---------------- */
// out, qty, skill, min (hard threshold), diff, station, tool, inputs
SF.RECIPES = [
  { id: 'ironbar', out: 'ironbar', qty: 1, skill: 'blacksmithy', min: 0, diff: 15, station: 'forge', inputs: { ore: 3 } },
  { id: 'ironshard', out: 'ironshard', qty: 6, skill: 'blacksmithy', min: 0, diff: 10, station: 'anvil', tool: 'tongs', inputs: { ironbar: 1 } },
  { id: 'dagger', out: 'dagger', qty: 1, skill: 'blacksmithy', min: 10, diff: 25, station: 'anvil', tool: 'tongs', inputs: { ironbar: 1, strap: 1 } },
  { id: 'sword', out: 'sword', qty: 1, skill: 'blacksmithy', min: 20, diff: 35, station: 'anvil', tool: 'tongs', inputs: { ironbar: 3, strap: 1 } },
  { id: 'strap', out: 'strap', qty: 2, skill: 'tailoring', min: 0, diff: 10, station: 'bench', tool: 'sewkit', inputs: { hide: 1 } },
  { id: 'bandage', out: 'bandage', qty: 5, skill: 'tailoring', min: 5, diff: 15, station: 'bench', tool: 'sewkit', inputs: { cloth: 2 } },
  { id: 'leather', out: 'leather', qty: 1, skill: 'tailoring', min: 30, diff: 45, station: 'bench', tool: 'sewkit', inputs: { hide: 6, sinew: 2 } },
  { id: 'shortbow', out: 'shortbow', qty: 1, skill: 'bowcraft', min: 15, diff: 30, station: 'bench', tool: 'knife', inputs: { pine: 4, sinew: 1 } },
  { id: 'buckler', out: 'buckler', qty: 1, skill: 'carpentry', min: 20, diff: 35, station: 'bench', tool: 'knife', inputs: { pine: 3, strap: 1 } },
  { id: 'arrows', out: 'arrow', qty: 20, skill: 'bowcraft', min: 10, diff: 20, station: 'bench', tool: 'knife', inputs: { pine: 1, ironshard: 1 } },
  { id: 'draught', out: 'draught', qty: 1, skill: 'alchemy', min: 25, diff: 40, station: 'still', inputs: { shelldust: 1, marshroot: 1, vial: 1 } },
  { id: 'antidote', out: 'antidote', qty: 1, skill: 'alchemy', min: 15, diff: 30, station: 'still', inputs: { marshroot: 2, vial: 1 } },
  { id: 'cinder', out: 'cinder', qty: 1, skill: 'alchemy', min: 40, diff: 55, station: 'still', inputs: { reedash: 2, lanternoil: 1, vial: 1 } },
  { id: 'cookedmeat', out: 'cookedmeat', qty: 1, skill: 'cooking', min: 0, diff: 15, station: 'fire', inputs: { meat: 1 } },
  { id: 'cookedfish', out: 'cookedfish', qty: 1, skill: 'cooking', min: 0, diff: 20, station: 'fire', inputs: { fish: 1 } },
  { id: 'lockpick', out: 'lockpick', qty: 5, skill: 'tinkering', min: 0, diff: 15, station: 'anvil', tool: 'tongs', inputs: { ironshard: 2 } },
  { id: 'trapkit', out: 'trapkit', qty: 1, skill: 'tinkering', min: 0, diff: 25, station: 'bench', tool: 'knife', inputs: { ironshard: 3, sinew: 1 } },
  { id: 'repairkit', out: 'repairkit', qty: 1, skill: 'tinkering', min: 20, diff: 35, station: 'bench', tool: 'knife', inputs: { ironbar: 1, strap: 1, pine: 1 } },
  { id: 'venom', out: 'venom', qty: 1, skill: 'alchemy', min: 0, diff: 25, station: 'still', inputs: { marshroot: 1, blacksalt: 1, vial: 1 } },
  { id: 'silkband', out: 'bandage', qty: 8, skill: 'tailoring', min: 25, diff: 40, station: 'bench', tool: 'sewkit', inputs: { silk: 3 } }];
SF.RECIPE = {}; for (const r of SF.RECIPES) SF.RECIPE[r.id] = r;
SF.CRAFT_TIME = 1.5; SF.CRAFT_FAIL_LOSS = .25;
SF.craftChance = (skill, r) => clamp(.10, .98, .55 + (skill - r.diff) / 80);
/* craft: validates and commits inputs + output together. Returns {ok, success, reason}. */
SF.craft = (ch, r, rng, cap) => {
  const sk = SF.sv(ch, r.skill);
  if (sk < r.min) return { ok: false, reason: `needs ${SF.SKILL[r.skill].n} ${r.min}` };
  for (const k in r.inputs) if (SF.count(ch.pack, k) < r.inputs[k]) return { ok: false, reason: 'missing ' + SF.ITEMS[k].n.toLowerCase() };
  const success = (rng || Math.random)() < SF.craftChance(sk, r);
  if (!success) { for (const k in r.inputs) SF.removeQty(ch.pack, k, Math.ceil(r.inputs[k] * SF.CRAFT_FAIL_LOSS)); return { ok: true, success: false }; }
  const snapshot = ch.pack.items.map(it => Object.assign({}, it));
  for (const k in r.inputs) SF.removeQty(ch.pack, k, r.inputs[k]);
  const add = SF.addItem(ch.pack, SF.newItem(r.out, r.qty, SF.ITEMS[r.out].stack ? null : { maker: ch.name, cond: 100 }), cap);
  if (!add.ok) { ch.pack.items = snapshot; ch.pack.ver++; return { ok: false, reason: add.reason }; }   // roll back atomically
  return { ok: true, success: true };
};


/* ---------------- materials (crafting guide §2) ---------------- */
// [id, display, mine & smelt gate, smith gate, colour cue, durability multiplier, carried mass multiplier]
SF.METALS = [
  ['iron', 'Iron', 0, 0, '#8e8f8a', 1.00, 1.00], ['dull_copper', 'Dull Copper', 65, 40, '#8a6646', 1.15, 1.00], ['shadow_iron', 'Shadow Iron', 70, 45, '#45454c', 1.25, 1.08],
  ['copper', 'Copper', 75, 50, '#c0603e', 1.10, .90], ['bronze', 'Bronze', 80, 60, '#c8963e', 1.30, 1.05], ['golden', 'Golden', 85, 65, '#f2cc3a', 1.05, .80],
  ['agapite', 'Agapite', 90, 75, '#d09090', 1.35, 1.00], ['verite', 'Verite', 95, 85, '#4aac62', 1.20, .82], ['valorite', 'Valorite', 99, 95, '#5a80d8', 1.45, .95],
  ['mithril', 'Mithril', 100, 98, '#c4d6ee', 1.30, .45]];   // v0.25: the lightest craftable metal (equipment spec §8)
SF.METAL = {}; for (const [id, n, mine, smith, col, dur, mass] of SF.METALS) SF.METAL[id] = { id, n, mine, smith, col, dur, mass, kind: 'metal' };
// [id, display, fell & mill gate, finished-work gate, colour cue, durability multiplier, finished mass multiplier]
SF.WOODS = [
  ['pine', 'Common Wood (Pine)', 0, 0, '#e2c486', 1.00, 1.00], ['oak', 'Oak', 65, 65, '#8c5c32', 1.25, 1.08], ['ash', 'Ash', 80, 75, '#bcb69c', 1.10, .88],
  ['yew', 'Yew', 95, 85, '#9c4c2c', 1.30, .98], ['heartwood', 'Heartwood', 100, 95, '#8c5cbc', 1.45, 1.08], ['bloodwood', 'Bloodwood', 100, 95, '#7c2024', 1.35, .95],
  ['frostwood', 'Frostwood', 100, 95, '#9cd2f2', 1.15, .78]];
SF.WOOD = {}; for (const [id, n, fell, work, col, dur, mass] of SF.WOODS) SF.WOOD[id] = { id, n, short: id === 'pine' ? 'Pine' : n, fell, work, col, dur, mass, kind: 'wood' };
SF.MAT = Object.assign({}, SF.METAL, SF.WOOD);
SF.oreId = m => m === 'iron' ? 'ore' : 'ore_' + m;
SF.ingotId = m => m === 'iron' ? 'ironbar' : 'ingot_' + m;
SF.logId = w => w === 'pine' ? 'pine' : 'log_' + w;
// ordinary forms keep their IDs; every coloured form gets its own ID so SF.count(pack, 'ironbar') can never consume Valorite
Object.assign(SF.ITEMS.ore, { mat: 'iron' }); Object.assign(SF.ITEMS.ironbar, { mat: 'iron' }); Object.assign(SF.ITEMS.ironshard, { mat: 'iron' }); Object.assign(SF.ITEMS.pine, { mat: 'pine' });
for (const M of SF.METALS.slice(1).map(a => SF.METAL[a[0]])) {
  SF.ITEMS[SF.oreId(M.id)] = { id: SF.oreId(M.id), n: M.n + ' ore', kg: 1.2, stack: 1, cat: 'ore', mat: M.id, trade: true };
  SF.ITEMS[SF.ingotId(M.id)] = { id: SF.ingotId(M.id), n: M.n + ' ingot', kg: .8, stack: 1, cat: 'metal', mat: M.id, trade: true };
  SF.PRICES[SF.oreId(M.id)] = SF.PRICES.ore; SF.PRICES[SF.ingotId(M.id)] = SF.PRICES.ironbar;    // NPCs ignore rare-material premiums
}
for (const Wd of SF.WOODS.slice(1).map(a => SF.WOOD[a[0]])) { SF.ITEMS[SF.logId(Wd.id)] = { id: SF.logId(Wd.id), n: Wd.n + ' log', kg: 1.5, stack: 1, cat: 'timber', mat: Wd.id, trade: true }; SF.PRICES[SF.logId(Wd.id)] = SF.PRICES.pine; }
// fittings: one item ID, the metal is carried on the stack (matItem)
Object.assign(SF.ITEMS, {
  rivet: { id: 'rivet', n: 'Rivet', base: 'rivet', kg: .1, stack: 1, cat: 'fitting', matItem: 'metal', trade: true },
  nail:  { id: 'nail', n: 'Nail', base: 'nail', kg: .06, stack: 1, cat: 'fitting', matItem: 'metal', trade: true },
  hinge: { id: 'hinge', n: 'Hinge', base: 'hinge', kg: .3, stack: 1, cat: 'fitting', matItem: 'metal', trade: true },
  clasp: { id: 'clasp', n: 'Clasp', base: 'clasp', kg: .1, stack: 1, cat: 'fitting', matItem: 'metal', trade: true },
  buckle: { id: 'buckle', n: 'Buckle', base: 'buckle', kg: .15, stack: 1, cat: 'fitting', matItem: 'metal', trade: true } });
Object.assign(SF.PRICES, { rivet: 1, nail: 1, hinge: 4, clasp: 3, buckle: 4 });
// metal-primary equipment: a neutral base name; legacy pieces with no recorded metal are iron
for (const [id, base] of [['dagger', 'dagger'], ['sword', 'longsword'], ['hammer', 'war hammer'], ['glaive', 'glaive'], ['battleaxe', 'battle axe'], ['mace', 'mace'], ['waraxe', 'war axe'], ['kryss', 'kryss'], ['spear', 'spear'], ['chain', 'chain armor'], ['plate', 'plate armor']]) Object.assign(SF.ITEMS[id], { base, prim: 'metal' });
for (const id of SF.WEAPON_NEW) { const w = SF.WEAPONS[id]; if (w.mat === 'metal') Object.assign(SF.ITEMS[id], { base: w.n.toLowerCase().replace(/^executioner's/, "executioner's"), prim: 'metal' }); else SF.ITEMS[id].prim = 'wood'; }
// the bow and both crossbows are wood-primary recipes (any wood), so the item says so too: the GM menu and tools can then offer woods
for (const id of ['shortbow', 'crossbow', 'heavycrossbow']) SF.ITEMS[id].prim = 'wood';
SF.matOf = it => { if (!it) return null; const d = SF.ITEMS[it.id]; return it.material || d.mat || (d.prim === 'metal' || d.matItem === 'metal' ? 'iron' : null); };   // matItem: rivets and the like lying in a cache or a purse carry no metal, and no recipe took them
SF.matName = m => SF.METAL[m] ? SF.METAL[m].n : SF.WOOD[m] ? SF.WOOD[m].short : '';
SF.itemName = it => { const d = SF.ITEMS[it.id]; if (it.id === 'bank_note') return 'Bank note · ' + SF.goldText(SF.noteValue(it)) + ' gold'; if (!d.base) return SF.WORK_TOOLS[it.id] && it.material && SF.MAT[it.material] && it.material !== 'iron' && it.material !== 'pine' ? SF.matName(it.material) + ' ' + d.n.toLowerCase() : d.n; const m = SF.matOf(it); const s = (m ? SF.matName(m) + ' ' : '') + d.base; return s[0].toUpperCase() + s.slice(1); };
/* ---------------- bank notes (UOR-1a, docs/design/BANK_NOTES_AND_RUNE_TOMES.md) ----------------
   A banker writes a note for MIN to MAX gold out of the bank; the note is a plain, tradeable item that names its value. Any banker
   cashes it back into the bank. Writing takes the gold out of existence and cashing puts the same amount back (online each is
   journaled: note_write a sink, note_cash a source), so no gold is ever made: the notes held are exactly what was written and not
   yet cashed. A note never stacks and no merchant buys it (nosell). */
SF.ITEMS.bank_note = { id: 'bank_note', n: 'Bank note', kg: .01, cat: 'coin', trade: true, nosell: true };
SF.NOTE = { MIN: 100, MAX: 1000000 };   // MIN 100 (was 1,000): the starter lesson A Note for the Road asks a new character for a note on a small sum
SF.goldText = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
SF.noteValue = it => it && it.id === 'bank_note' && Number.isSafeInteger(it.value) && it.value >= SF.NOTE.MIN && it.value <= SF.NOTE.MAX ? it.value : 0;
/* write a note for amount out of the bank into the pack (cap: the pack's carrying limits) */
SF.writeNote = (bank, pack, amount, cap) => {
  if (!Number.isSafeInteger(amount) || amount < SF.NOTE.MIN || amount > SF.NOTE.MAX) return { ok: false, reason: 'A note is written for ' + SF.goldText(SF.NOTE.MIN) + ' to ' + SF.goldText(SF.NOTE.MAX) + ' gold.' };
  const have = SF.count(bank, 'gold'); if (have < amount) return { ok: false, reason: 'Your bank holds only ' + SF.goldText(have) + ' gold.' };
  const note = SF.newItem('bank_note', 1, { value: amount }), r = SF.addItem(pack, note, cap); if (!r.ok) return { ok: false, reason: 'Your pack has no room for the note (' + r.reason + ').' };
  SF.removeQty(bank, 'gold', amount); return { ok: true, note, gold: amount };
};
/* cash note it (in the container from: the pack or the bank) into the bank */
SF.cashNote = (from, it, bank) => {
  const v = SF.noteValue(it); if (!v) return { ok: false, reason: 'That is not a note the bank will honour.' };
  const i = from.items.indexOf(it); if (i < 0) return { ok: false, reason: 'That note is not with you.' };
  from.items.splice(i, 1); from.ver++; SF.addItem(bank, SF.newItem('gold', v)); return { ok: true, gold: v };
};
SF.countMat = (c, id, mat) => c.items.reduce((a, it) => a + (it.id === id && (!mat || SF.matOf(it) === mat) ? it.qty : 0), 0);
SF.removeMat = (c, id, mat, qty) => {
  if (SF.countMat(c, id, mat) < qty) return false;
  for (let i = c.items.length - 1; i >= 0 && qty > 0; i--) { const it = c.items[i]; if (it.id !== id || (mat && SF.matOf(it) !== mat)) continue; const t = Math.min(qty, it.qty); it.qty -= t; qty -= t; if (it.qty <= 0) c.items.splice(i, 1); }
  c.ver++; return true;
};
SF.canStack = (a, b) => SF.ITEMS[a.id].stack && a.id === b.id && (a.q || 0) === (b.q || 0) && (a.maker || null) === (b.maker || null) && (SF.ITEMS[a.id].matItem ? SF.matOf(a) === SF.matOf(b) : (a.material || null) === (b.material || null)) && (a.poison || 0) === (b.poison || 0)
  && (a.quality || 'normal') === (b.quality || 'normal');   // CRAFT-03: normal and exceptional never merge; marked stacks merge only with the same maker   // poisoned food stays apart (Poisoning)
SF.itemKg = it => SF.ITEMS[it.id].kg * (it.kgMul || 1) * (it.qty === undefined ? 1 : it.qty);

/* ---------------- condition and repair (crafting guide §4.6, §5) ---------------- */
SF.condFactor = (c, mx) => c === undefined ? 1 : c <= 0 ? 0 : c < .2 * (mx || 100) ? .85 : 1;
SF.origMax = it => it.omax || 100;
SF.repairPlan = it => {
  const om = SF.origMax(it), mx = it.maxc === undefined ? 100 : it.maxc, cond = it.cond === undefined ? mx : it.cond;
  const nm = mx - Math.ceil(.03 * om), floor = Math.ceil(.4 * om);
  if (cond >= mx) return { ok: false, nm, reason: 'already at full condition' };
  if (nm < floor) return { ok: false, nm, reason: `too worn to repair: the next maximum (${nm}) would be under ${floor}. Replace it.` };
  return { ok: true, nm };
};
/* each repair may cost maximum durability: the risk falls with the repairer's skill (configurable). Without a skill the loss is certain (legacy). */
SF.REPAIR = { base: 1.2, perSkill: .01, minRisk: .2 };
SF.repairRisk = skill => skill === undefined ? 1 : clamp(SF.REPAIR.minRisk, 1, SF.REPAIR.base - SF.REPAIR.perSkill * skill);
SF.repair = (it, opt) => { opt = opt || {}; const p = SF.repairPlan(it); if (!p.ok) return { ok: false, reason: p.reason };
  const mx = it.maxc === undefined ? 100 : it.maxc, lose = (opt.rng || Math.random)() < SF.repairRisk(opt.skill); const nm = lose ? p.nm : mx;
  it.maxc = nm; it.cond = nm; return { ok: true, maxc: nm, lost: lose ? mx - nm : 0 }; };

/* ---------------- work tools: 100 uses, one per resolved attempt that needs the tool ---------------- */
SF.WORK_TOOLS = { hatchet: 1, pickaxe: 1, rod: 1, tongs: 1, sewkit: 1, knife: 1 };
SF.TOOL_USES = 100;
/* CRAFT-04 (docs/design/CRAFTING_TOOL_SYSTEM.md): each work tool's head (or shaft) is of one material; the material and the quality
   multiply its maximum uses (`maxu`) and nothing else: never yield, rare-ore chance, crafting success or exceptional chance.
   kind: what the tool is made of (null: a fixed tool). Absent material reads as iron / pine. */
SF.TOOL_DEF = { pickaxe: { base: 100, kind: 'metal' }, hatchet: { base: 100, kind: 'metal' }, tongs: { base: 100, kind: 'metal' },
  knife: { base: 100, kind: 'metal' }, sewkit: { base: 100, kind: null }, rod: { base: 100, kind: 'wood' } };
SF.TOOL_MAT_MUL = { iron: 1, dull_copper: 1.10, shadow_iron: 1.25, copper: 1.15, bronze: 1.35, golden: 1, agapite: 1.50, verite: 1.70, valorite: 2, mithril: 2.25,
  pine: 1, oak: 1.15, ash: 1.20, yew: 1.30, heartwood: 1.60, bloodwood: 1.50, frostwood: 1.40 };
SF.TOOL_Q_MUL = { normal: 1, exceptional: 1.5, low: .75 };
SF.TOOL_LEGACY_FINE = 300;   // a work-order "fine" tool from before CRAFT-04 (uses 300, no maxu)
SF.toolMaxFor = (id, mat, quality) => { const T = SF.TOOL_DEF[id]; return Math.round((T ? T.base : SF.TOOL_USES) * (SF.TOOL_MAT_MUL[mat] || 1) * (SF.TOOL_Q_MUL[quality] || 1)); };
/* maximum uses of one tool: its own maxu; an old tool without one reads 300 if fine, else 100, and never under what it has left
   (so no load, trade, bank move or migration ever raises `uses`: a worn tool stays worn) */
SF.toolMaxUses = it => it.maxu || Math.max(it.fine ? SF.TOOL_LEGACY_FINE : SF.TOOL_USES, it.uses || 0);
SF.toolUses = it => it.uses === undefined ? SF.toolMaxUses(it) : it.uses;
/* what a shopkeeper pays for one of an item (the one figure both the Sell tab shows and the sale pays): `rate` of its price (40% unless the keeper pays more, src/mynoc-people.js mypSellRate),
   a worn work tool in proportion to the uses it has left, never under 1 gold */
/* CRAFT-16a: a shop pays from the old hand price (SF.BASE_PRICES, src/pricing.js), never from a derived reference price */
SF.basePrice = id => (SF.BASE_PRICES && SF.BASE_PRICES[id] !== undefined ? SF.BASE_PRICES[id] : SF.PRICES[id]);
SF.sellPrice = (it, rate = .4) => Math.max(1, Math.floor((SF.basePrice(it.id) || 1) * rate * (SF.WORK_TOOLS[it.id] && !SF.ITEMS[it.id].stack ? Math.min(1, SF.toolUses(it) / SF.toolMaxUses(it)) : 1)));
SF.findTool = (c, id) => c.items.find(it => it.id === id && SF.toolUses(it) > 0) || null;
SF.spendTool = (c, it) => { if (!it) return false; it.uses = SF.toolUses(it) - 1; if (it.uses <= 0) { const i = c.items.indexOf(it); if (i >= 0) c.items.splice(i, 1); c.ver++; return true; } return false; };

/* ---------------- resource nodes (crafting guide §3) ---------------- */
// region tables G0..G3 follow the existing node grades (minimum 0/30/55/80, difficulty 15/45/70/85)
SF.REGIONS = [
  { stock: 8,  refill: 120, ore: { iron: 100 }, wood: { pine: 100 } },
  { stock: 10, refill: 300, ore: { iron: 52, dull_copper: 22, shadow_iron: 14, copper: 12 }, wood: { pine: 70, oak: 30 } },
  { stock: 12, refill: 480, ore: { iron: 24, dull_copper: 12, shadow_iron: 12, copper: 18, bronze: 16, golden: 10, agapite: 8 }, wood: { pine: 30, oak: 30, ash: 25, yew: 15 } },
  { stock: 16, refill: 720, ore: { iron: 10, copper: 10, bronze: 14, golden: 16, agapite: 22, verite: 20, valorite: 8, mithril: 3 }, wood: { pine: 8, oak: 8, ash: 14, yew: 22, heartwood: 16, bloodwood: 16, frostwood: 16 } }];
SF.rollTable = (tab, rng) => { const ks = Object.keys(tab), tot = ks.reduce((a, k) => a + tab[k], 0); let r = rng() * tot; for (const k of ks) { r -= tab[k]; if (r < 0) return k; } return ks[ks.length - 1]; };
SF.matGate = (m, use) => use === 'mine' ? SF.METAL[m].mine : use === 'smith' ? SF.METAL[m].smith : use === 'fell' ? SF.WOOD[m].fell : SF.WOOD[m].work;
SF.commonOf = skill => skill === 'mining' ? 'iron' : 'pine';
SF.gateFor = (skill, m) => skill === 'mining' ? SF.METAL[m].mine : SF.WOOD[m].fell;
/* which material a successful stroke yields: the node's specialty only at or above its gate, and then 50% */
SF.strokeMaterial = (skill, spec, sk, rng) => { const com = SF.commonOf(skill); if (!spec || spec === com || sk < SF.gateFor(skill, spec)) return com; return rng() < .5 ? spec : com; };
SF.STROKE_YIELD = { mining: 3, lumberjacking: 2 };
/* ground banks (owner, 2026-12-18, "we should make 8x8", docs/design/GROUND_BANKS.md): as in the old game, the land is cut into
   SF.BANK.size-metre squares and each square holds one shared bank per kind (ore, wood, fish). Every rock face, tree or stretch of water
   in a square draws on that one bank as well as on its own stock, so standing in one spot (or a macro) drains the square and has to
   move on at least SF.BANK.size metres; a player who walks from one stand of trees to the next barely notices. The bank's size is
   rolled when it is first worked (mining and wood: a multiple of the node's own stock, so richer ground has deeper banks; fish: a flat
   range), and the whole square comes back full a while after its first take of the cycle (one timer from the first stroke, as in the
   old game), with a fresh roll: for ore and wood SF.BANK[kind].wait times the node's own refill (SF.REGIONS, so 4-8 min on starter
   ground and longer on rich ground), for fish SF.BANK.fishing.refill seconds. Forage and townsfolk's work draw on no bank. Pure: the caller gives time and dice. */
SF.BANK = {
  size: 8,
  mining: { mult: [2.5, 4.25], wait: [2, 4] },
  lumberjacking: { mult: [2.5, 5.5], wait: [2.5, 4.5] },
  fishing: { n: [8, 16], refill: [600, 1200] },
};
/* Reagents from every quest for whoever has Magery (owner, 2026-12-31: "mor reagents for all quests if u have magery"): a finished quest pays
   these on top of its reward, once, as every quest pays once. The game and the server both ask here. list: the quest's own goods; what is
   already among them is added up, and each such line carries its words in n. */
SF.QUEST_REAG = { min: 30, give: [['black_pearl', 10, 'black pearls'], ['nightshade', 10, 'nightshade']] };
/* and a little more coin from a mage's first errands (2027-01-02): reagents used to run out for good about minute 47. gold: the quest's own pay; quests:
   the character's quest states; auto(id): an opening errand nobody gives (the market rats): those pay as before and are not counted */
SF.QUEST_MAGE_GOLD = { min: 30, first: 10, add: 100 };
SF.questGold = (ch, gold, quests, id, auto) => {
  const Q = SF.QUEST_MAGE_GOLD; if (auto(id) || !(SF.SK.value(ch, 'magery') >= Q.min)) return gold;
  let n = 0; for (const k in quests || {}) if (k !== id && quests[k] && quests[k].s === 'done' && !auto(k)) n++;
  return gold + (n < Q.first ? Q.add : 0);
};
SF.questGoods = (ch, list) => {
  const L = (list || []).map(i => Object.assign({}, i)), Q = SF.QUEST_REAG; if (!(SF.SK.value(ch, 'magery') >= Q.min)) return L;
  for (const [id, n, name] of Q.give) { const o = L.find(i => i.id === id), q = n + (o ? o.qty || 1 : 0); if (o) { o.qty = q; o.n = `${q} ${name}`; } else L.push({ id, qty: q, n: `${q} ${name}` }); }
  return L;
};
SF.BANK_KINDS = { mining: 1, lumberjacking: 2, fishing: 3 };
SF.bankKey = (skill, x, y) => { const k = SF.BANK_KINDS[skill]; if (!k) return -1; const S = SF.BANK.size; return ((Math.floor(y / S) * 65536) + Math.floor(x / S)) * 4 + k; };
/* a fresh bank: stock is the node's own full stock (mining, wood), ignored for fish */
SF.bankNew = (skill, stock, rng) => {
  const c = SF.BANK[skill]; let n;
  if (c.n) n = c.n[0] + Math.floor(rng() * (c.n[1] - c.n[0] + 1));
  else n = Math.max(1, Math.round(stock * (c.mult[0] + rng() * (c.mult[1] - c.mult[0]))));
  return { n, max: n, t: 0 };
};
/* the bank as it stands now: back to full (null: make a fresh one) once its timer has run out */
SF.bankLive = (b, now) => (b && b.t && now >= b.t ? null : b);
/* seconds until a square that is first worked now comes back full; node: the node's own refill time (ore and wood) */
SF.bankRefill = (skill, rng, node) => { const c = SF.BANK[skill], r = c.refill || c.wait.map(w => w * node); return r[0] + rng() * (r[1] - r[0]); };
/* one take from the bank; the first take from a full bank starts its timer (refill: seconds) */
SF.bankTake = (b, now, refill) => { if (!b || b.n <= 0) return false; if (!b.t) b.t = now + refill; b.n--; return true; };
SF.bankDry = (skill, mins) => ({
  mining: 'The rock around here is worked out for now',
  lumberjacking: 'The trees around here are cut out for now',
  fishing: 'The fish have moved off from these waters for now',
}[skill] + (mins > 0 ? `: try ${SF.BANK.size} or more paces off, or come back in about ${mins} min.` : `: try ${SF.BANK.size} or more paces off.`));
/* things on the ground (owner, 2026-12-19, "w UO mozna bylo wszystko wszedzie klasc i zostawalo"; docs/design/GROUND_ITEMS.md): as in the
   old game, whatever you put down lies on the ground by itself, as the thing it is, drawn with its backpack picture, until someone picks it
   up or it decays. Each drop is its own ground item (never folded into a heap with the drops beside it), set down round your feet in a
   small spiral so several drops lie side by side; a click beside it picks it up. It lies SF.GROUND.life seconds (the old game's hour,
   RunUO Item.DecayTime), wherever it is: in a house too, unless it is locked down there (house storage keeps it for good). Pure. */
SF.GROUND = {
  life: 3600,
  ring: .9,   // the farthest from the dropper's feet a drop is set down (m)
  /* where the n-th thing already lying at your feet puts the next one: [dx, dy] on a golden-angle spiral, n 0 at your feet */
  spot: n => { if (!(n > 0)) return [0, 0]; const r = Math.min(SF.GROUND.ring, .32 * Math.sqrt(n)), a = n * 2.39996; return [Math.round(Math.cos(a) * r * 1000) / 1000, Math.round(Math.sin(a) * r * 1000) / 1000]; },
  /* where a drop goes: the n-th spiral spot round (x, y) that stand(x, y) says is open ground, trying the next few when one is in a wall;
     at the feet when none is */
  place: (x, y, n, stand) => { for (let k = n; k < n + 12; k++) { const [dx, dy] = SF.GROUND.spot(k); if (k > 0 && stand(x + dx, y + dy)) return [x + dx, y + dy]; if (k === 0) return [x, y]; } return [x, y]; },
  /* the one thing a ground pile holds, or null (a heap of several is drawn as a heap) */
  one: items => (Array.isArray(items) && items.length === 1 && items[0] && SF.ITEMS[items[0].id] ? items[0] : null),
  /* what a single thing on the ground is called: "a Fruit basket", "12 Arrows" */
  name: it => { const d = SF.ITEMS[it.id]; if (!d) return 'something'; const q = it.qty | 0; return q > 1 ? q.toLocaleString('en-GB') + ' ' + d.n : d.n; },
};
/* dungeon ore (v0.83): a dungeon level can roll its rock faces from its own table instead of its grade's region table. Hollowdeep, the
   mining dungeon, sits above the surface tiers and gets better the deeper you go: level 1 is richer than G2, level 2 matches G3 (the Bell's
   seams), level 3 is the best ore in Anniabreen. Valorite stays rare: it is one specialty roll in five even at the bottom, a stroke gives it
   half the time, and only at Mining 99. The mining gates (SF.METAL[m].mine) still apply everywhere. */
SF.DUNGEON_ORE = {
  hd1: { stock: 18, ore: { iron: 14, dull_copper: 10, shadow_iron: 12, copper: 18, bronze: 18, golden: 14, agapite: 10, verite: 4 } },
  hd2: { stock: 20, ore: { iron: 8, copper: 8, bronze: 14, golden: 18, agapite: 22, verite: 20, valorite: 8, mithril: 2 } },
  hd3: { stock: 24, ore: { iron: 4, bronze: 8, golden: 14, agapite: 22, verite: 28, valorite: 18, mithril: 6 } },
  /* Liar's Keep (tier 2): between the surface tiers and Hollowdeep. Level 1 beats G1, level 2 is about G2, level 3 stays under Hollowdeep's
     first level; no valorite anywhere (src/liarskeep.js) */
  lk1: { stock: 12, ore: { iron: 40, dull_copper: 24, shadow_iron: 18, copper: 14, bronze: 4 } },
  lk2: { stock: 14, ore: { iron: 20, dull_copper: 12, shadow_iron: 14, copper: 20, bronze: 18, golden: 10, agapite: 6 } },
  lk3: { stock: 16, ore: { iron: 16, dull_copper: 10, shadow_iron: 12, copper: 18, bronze: 20, golden: 14, agapite: 8, verite: 2 } },
  /* Gilt Maw (tier 4): the golden dungeon. Golden and agapite rise with depth, verite is a fair find below, valorite stays a rare roll
     and there is no mithril; level 1 sits above Hollowdeep's first level, the deep levels under Hollowdeep's (the mining dungeon) */
  gm1: { stock: 16, ore: { iron: 8, dull_copper: 6, shadow_iron: 12, copper: 18, bronze: 22, golden: 20, agapite: 10, verite: 4 } },
  gm2: { stock: 18, ore: { iron: 4, copper: 10, bronze: 18, golden: 30, agapite: 24, verite: 12, valorite: 2 } },
  gm3: { stock: 20, ore: { bronze: 10, golden: 32, agapite: 32, verite: 22, valorite: 4 } },
  /* Sorrowstone (tier 5): above Gilt Maw on every level, golden, agapite and verite rising with depth; valorite a rare roll (6 at most)
     and no mithril. Its last level stays under Hollowdeep's deepest, which is still the best seam in Anniabreen (the mining dungeon). */
  sr1: { stock: 18, ore: { iron: 6, shadow_iron: 8, copper: 20, bronze: 26, golden: 24, agapite: 12, verite: 4 } },
  sr2: { stock: 20, ore: { copper: 10, bronze: 22, golden: 30, agapite: 24, verite: 12, valorite: 2 } },
  sr3: { stock: 22, ore: { bronze: 14, golden: 28, agapite: 30, verite: 24, valorite: 4 } },
  sr4: { stock: 24, ore: { bronze: 6, golden: 22, agapite: 34, verite: 32, valorite: 6 } },
  /* Wyrmhold (tier 6): above Sorrowstone on every level; agapite and verite the main finds, and its last level, the Red Altar, has the
     best valorite chance in Anniabreen (one specialty roll in five, still only at Mining 99 and half the strokes). No mithril: that stays
     Hollowdeep's, which remains the mining dungeon. */
  wh1: { stock: 20, ore: { copper: 8, bronze: 22, golden: 30, agapite: 24, verite: 12, valorite: 4 } },
  wh2: { stock: 22, ore: { bronze: 12, golden: 28, agapite: 32, verite: 22, valorite: 6 } },
  wh3: { stock: 24, ore: { bronze: 4, golden: 20, agapite: 34, verite: 30, valorite: 12 } },
  wh4: { stock: 26, ore: { golden: 12, agapite: 28, verite: 38, valorite: 22 } } };
/* the mean metal rank (0 iron … 9 mithril) a table rolls: the "better ore deeper" check in tests/rules.test.js */
SF.oreRank = tab => { const ids = SF.METALS.map(m => m[0]); let s = 0, n = 0; for (const k in tab) { s += ids.indexOf(k) * tab[k]; n += tab[k]; } return n ? s / n : 0; };
SF.stockLabel = (n, max) => n <= 0 ? 'Exhausted' : n >= max ? 'Fresh' : n > max / 3 ? 'Worked' : 'Nearly empty';

/* ---------------- craft resolution (crafting guide §4) ---------------- */
SF.workGate = (r, m) => { if (!m) return 0; if (r.prim === 'metal') return SF.METAL[m].smith; if (r.prim === 'wood') return SF.WOOD[m].work; return 0; };
SF.recipeLines = r => r.lines || Object.entries(r.inputs).map(([item, qty]) => ({ item, qty }));
SF.lineItem = (ln, m) => ln.form === 'ingot' ? { id: SF.ingotId(m), mat: null } : ln.form === 'ore' ? { id: SF.oreId(m), mat: null } : ln.match ? { id: ln.item, mat: m } : { id: ln.item, mat: null };
SF.recipeMat = (r, m) => r.prim ? (m || r.defMat) : (r.fixedMat || null);
SF.QUALITY_CATS = { weapon: 1, shield: 1, armor: 1 };
/* CRAFT-03 universal quality (docs/design/CRAFTING_QUALITY_ARCHITECTURE.md). Every crafted product has a quality profile that says
   whether it can come out exceptional, the highest exceptional chance (cap on the unchanged skill formula) and the only things that
   change. SF.QUALITY_CATS stays: it names the wearables whose quality is stored on every piece (durability, protection, damage).
   The profile comes from the item category, SF.QPROFILE_ITEM, or SF.ITEMS[id].qp. Absent quality on an item reads as normal. */
SF.QPROFILE = {
  gear: { cap: .45, mark: true, value: 1.5 },                 // weapon, shield, armour: as before (EQ.QUALITY, SF.QUALITY_PCT)
  garment: { cap: .45, mark: true, value: 1.5 },              // clothes, jewellery: durability ×1.10 (EQ.QUALITY)
  tool: { cap: .45, mark: true, value: 1.5, uses: 1.5 },      // work tools with uses: maximum uses ×1.5; other tool numbers wait for CRAFT-04
  consumable_heal: { cap: .30, mark: false, value: 1.5 },     // CRAFT-09 PvP review: heal, refresh and mana potions +5 % (SF.ALCH.EXC); cures, elixirs, night sight, bandages prestige only
  consumable_combat: { cap: .30, mark: true, value: 1.5 },    // prestige only at launch: no stronger poison, no harder arrows
  consumable_food: { cap: .45, mark: false, value: 1.5, fed: 1.25 },   // the well-fed spell lasts ×1.25 (out of combat regen only)
  scroll: { cap: .30, mark: true, value: 1.5 },               // prestige only: Magery's rules do not read it
  placeable: { cap: .45, mark: true, value: 1.5 },            // furniture, stations, containers: prestige and mark
  commodity: { cap: .15, mark: false, value: 1 },             // ingots, straps, fittings: prestige only, never changes a product made from it
  none: { cap: 0, mark: false, value: 1 },                    // raw resources, deeds, rares, keys, quest items
  legacy: { cap: 0, mark: false, value: 1 } };                // the old one-piece suits: as they are
SF.QPROFILE_CAT = { weapon: 'gear', shield: 'gear', armor: 'gear', clothing: 'garment', jewelry: 'garment', tool: 'tool', medic: 'consumable_heal',
  potion: 'consumable_heal', ammo: 'consumable_combat', food: 'consumable_food', scroll: 'scroll', magic: 'scroll', furniture: 'placeable',
  metal: 'commodity', fitting: 'commodity' };
SF.QPROFILE_ITEM = { cinder: 'consumable_combat', venom: 'consumable_combat', poison_lesser: 'consumable_combat', poison_greater: 'consumable_combat',
  poison_deadly: 'consumable_combat', strap: 'commodity' };
SF.qualityOf = id => { const d = SF.ITEMS[id]; if (!d) return 'none'; if (d.qp && SF.QPROFILE[d.qp]) return d.qp; if (d.legacy) return 'legacy'; return SF.QPROFILE_ITEM[id] || SF.QPROFILE_CAT[d.cat] || 'none'; };
SF.QUALITY_SET = { normal: 1, exceptional: 1, low: 1 };
SF.FED_FOR = 300;   // seconds of well-fed regen from one meal
SF.fedFor = it => Math.round(SF.FED_FOR * (it && it.quality === 'exceptional' ? (SF.QPROFILE[SF.qualityOf(it.id)].fed || 1) : 1));
SF.craftTime = r => r.time || ({ weapon: 2, shield: 2, armor: 3 }[SF.ITEMS[r.out].cat] || SF.CRAFT_TIME);
/* plan: everything the preview shows, computed without touching the pack */
SF.craftPlan = (ch, pack, r, mat, sec) => {
  const sk = SF.sv(ch, r.skill), m = SF.recipeMat(r, mat), s2 = r.sec ? (sec || r.defSec) : null, gate = SF.workGate(r, m), effMin = Math.max(r.min, gate);
  const diff = r.diff !== undefined ? (!r.prim || m === r.defMat ? r.diff : Math.max(r.diff, Math.min(100, gate + 15))) : Math.min(100, effMin + 15);
  const chance = clamp(.10, .98, .55 + (sk - diff) / 80);
  const qp = SF.qualityOf(r.out), QP = SF.QPROFILE[qp], quality = QP.cap > 0, worn = !!SF.QUALITY_CATS[SF.ITEMS[r.out].cat];
  const exc = quality ? clamp(0, QP.cap, (sk - effMin - 10) / 100 + (sk >= 100 ? .20 : 0)) : 0;
  const lines = SF.recipeLines(r).map(ln => { const li = SF.lineItem(ln, m, s2); const have = li.mat ? SF.countMat(pack, li.id, li.mat) : SF.count(pack, li.id); return { id: li.id, mat: li.mat, qty: ln.qty, have, fail: Math.ceil(ln.qty * SF.CRAFT_FAIL_LOSS) }; });
  const missing = lines.filter(l => l.have < l.qty);
  let reason = '';
  if (sk < effMin) reason = gate > r.min ? `${SF.matName(m)} needs ${SF.SKILL[r.skill].n} ${gate}` : `needs ${SF.SKILL[r.skill].n} ${r.min}`;
  else if (missing.length) reason = 'missing ' + missing.map(l => (l.qty - l.have) + ' ' + SF.ITEMS[l.id].n.toLowerCase()).join(', ');
  return { r, mat: m, sec: s2, sk, gate, effMin, diff, chance, quality, qp, worn, exc, perExc: chance * exc, lines, missing, ok: !reason, reason };
};
SF.removeLine = (c, l, n) => l.mat ? SF.removeMat(c, l.id, l.mat, n) : SF.removeQty(c, l.id, n);
SF.ingotBasis = plan => plan.lines.filter(l => SF.ITEMS[l.id].cat === 'metal' && SF.ITEMS[l.id].mat && l.id !== 'ironshard').reduce((a, l) => a + l.qty, 0);
/* outputs of one success; sim=true builds throw-away copies for the capacity check */
SF.craftOutputs = (ch, plan, exceptional, opt, sim) => {
  opt = opt || {}; const r = plan.r, d = SF.ITEMS[r.out], m = plan.mat;
  const mk = (id, qty, extra) => sim ? Object.assign({ uid: 0, id, qty }, extra || {}) : SF.newItem(id, qty, extra);
  const QP = SF.QPROFILE[plan.qp || SF.qualityOf(r.out)] || SF.QPROFILE.none, marked = exceptional && opt.mark && plan.sk >= 100 && QP.mark;
  if (d.stack) {   // CRAFT-03: a stack records no creator; exceptional (and a maker's mark) keep it apart from other stacks (SF.canStack)
    const x = {}; if (d.matItem && m) x.material = m; if (exceptional) x.quality = 'exceptional'; if (marked) x.maker = ch.name;
    return [mk(r.out, r.qty, Object.keys(x).length ? x : null)];
  }
  if (!SF.QUALITY_CATS[d.cat]) {   // tools, furniture, books: creator, quality, mark; work tools: uses
    if (!plan.quality) return [mk(r.out, r.qty, null)];
    const x = { creatorId: ch.id || ch.pid || ch.name, creatorName: ch.name, origin: 'crafted' };
    if (exceptional) x.quality = 'exceptional'; if (marked) x.maker = ch.name;
    if (d.furn && r.prim === 'wood' && m) x.material = m;   // CRAFT-07: a piece of furniture keeps the wood it was made of
    if (SF.WORK_TOOLS && SF.WORK_TOOLS[r.out]) {   // CRAFT-04: material head, uses from material × quality, weight from the material
      const T = SF.TOOL_DEF[r.out]; if (T && T.kind && m) { x.material = m; const M = SF.MAT[m]; if (M && M.mass !== 1) x.kgMul = M.mass; }
      x.maxu = SF.toolMaxFor(r.out, x.material, exceptional ? 'exceptional' : 'normal'); x.uses = x.maxu; }
    return [mk(r.out, r.qty, x)];
  }
  const M = SF.MAT[m]; const om = roundHalfUp(100 * (M ? M.dur : 1) * (exceptional ? 1.10 : 1));
  const extra = { quality: exceptional ? 'exceptional' : 'normal', creatorId: ch.id || ch.pid || ch.name, creatorName: ch.name, origin: 'crafted', omax: om, maxc: om, cond: om };
  if (m) extra.material = m;
  if (M && M.mass !== 1) extra.kgMul = M.mass;
  if (marked) extra.maker = ch.name;
  if (M && M.kind === 'metal') { const b = SF.ingotBasis(plan); if (b) extra.salvage = { metal: m, num: b, den: 1 }; }
  return [mk(r.out, r.qty, extra)];
};
/* one attempt. Precondition failures cost nothing; a failed roll loses ceil(25%) of each line; success debits and credits together. */
SF.craftAttempt = (ch, pack, plan, rng, cap, opt) => {
  if (!plan.ok) return { ok: false, reason: plan.reason, free: true };
  const sim = { items: pack.items.map(i => Object.assign({}, i)), ver: 0 };
  for (const l of plan.lines) SF.removeLine(sim, l, l.qty);
  for (const o of SF.craftOutputs(ch, plan, false, opt, true)) { const a = SF.addItem(sim, o, cap); if (!a.ok) return { ok: false, reason: a.reason, free: true }; }
  rng = rng || Math.random;
  if (rng() >= plan.chance) { const lost = plan.lines.map(l => ({ id: l.id, mat: l.mat, n: l.fail })); for (const l of plan.lines) SF.removeLine(pack, l, l.fail); return { ok: true, success: false, lost }; }
  const exceptional = plan.quality && (plan.worn || plan.exc > 0) ? rng() < plan.exc : false;   // CRAFT-03: new profiles roll only when they can win
  for (const l of plan.lines) SF.removeLine(pack, l, l.qty);
  const items = SF.craftOutputs(ch, plan, exceptional, opt, false); for (const o of items) SF.addItem(pack, o, null);
  return { ok: true, success: true, exceptional, items };
};
/* compatibility wrapper for the old call shape */
SF.craft = (ch, r, rng, cap, mat, sec) => { const p = SF.craftPlan(ch, ch.pack, r, mat, sec); const res = SF.craftAttempt(ch, ch.pack, p, rng, cap, {}); return res.ok ? res : { ok: false, reason: res.reason }; };

/* recipe registry: shape the existing smith rows, add fittings and coloured smelting, then rebuild the index */
Object.assign(SF.RECIPE.ironbar, { cat: 'Smelt', name: 'Smelt iron bar' });
Object.assign(SF.RECIPE.ironshard, { cat: 'Fittings', name: 'Cut iron shards', fixedMat: 'iron' });
for (const [id, n, nm] of [['dagger', 1, 'Dagger'], ['sword', 3, 'Longsword']]) { const r = SF.RECIPE[id]; Object.assign(r, { name: nm, prim: 'metal', defMat: 'iron', cat: 'Weapons', lines: [{ form: 'ingot', qty: n }, { item: 'strap', qty: 1 }] }); delete r.inputs; }
SF.RECIPES.push(
  { id: 'rivets', name: 'Mooring rivets', out: 'rivet', qty: 8, skill: 'blacksmithy', min: 0, station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', cat: 'Fittings', lines: [{ form: 'ingot', qty: 1 }] },
  { id: 'nails', name: 'Nail strip', out: 'nail', qty: 12, skill: 'blacksmithy', min: 0, station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', cat: 'Fittings', lines: [{ form: 'ingot', qty: 1 }] },
  { id: 'clasps', name: 'Clasps', out: 'clasp', qty: 4, skill: 'blacksmithy', min: 50, diff: 70, station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', cat: 'Fittings', lines: [{ form: 'ingot', qty: 1 }] },
  { id: 'buckles', name: 'Buckles', out: 'buckle', qty: 4, skill: 'blacksmithy', min: 65, diff: 85, station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', cat: 'Fittings', lines: [{ form: 'ingot', qty: 1 }] },
  { id: 'hinges', name: 'Hinge pair', out: 'hinge', qty: 2, skill: 'blacksmithy', min: 10, station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', cat: 'Fittings', lines: [{ form: 'ingot', qty: 1 }, { item: 'rivet', qty: 4, match: true }] });
for (const M of SF.METALS.slice(1).map(a => SF.METAL[a[0]])) SF.RECIPES.push({ id: 'smelt_' + M.id, name: 'Smelt ' + M.n.toLowerCase(), out: SF.ingotId(M.id), qty: 1, skill: 'mining', min: M.mine, diff: M.mine, station: 'forge', fixedMat: M.id, cat: 'Smelt', inputs: { [SF.oreId(M.id)]: 3 } });
SF.reindexRecipes = () => { for (const k in SF.RECIPE) delete SF.RECIPE[k]; for (const r of SF.RECIPES) SF.RECIPE[r.id] = r; };
SF.reindexRecipes();
/* V1.1: each of the 33 new weapons can be made. Existing weapons keep their recipes; the seven that were shop and loot only since v0.30 (battle axe, glaive, kryss, spear, mace,
   war axe, war hammer) were given recipes by CRAFT-05a. Metal weapons at the anvil (Blacksmithy, any metal),
   staves and clubs at the bench (Carpentry, any wood), bows and crossbows by Bowcraft. The minimum skill follows the STR requirement;
   inputs follow the weight. The bow, crossbows and crook keep their recipes in src/skills.js. Shardfall choice, tuned by tests. */
SF.WEAPON_RECIPE_ELSEWHERE = ['shortbow', 'crossbow', 'heavycrossbow', 'crook'];
/* CRAFT-05a: the seven shop and loot weapons get recipes too (every ordinary tool and weapon has a player route, master plan principle 6) */
SF.WEAPON_LEGACY_SHOP = ['battleaxe', 'glaive', 'kryss', 'spear', 'mace', 'waraxe', 'hammer'];
for (const id of SF.WEAPON_NEW.concat(SF.WEAPON_LEGACY_SHOP)) {
  const w = SF.WEAPONS[id]; if (SF.RECIPE[id] || SF.WEAPON_RECIPE_ELSEWHERE.includes(id) || !SF.ITEMS[id]) continue;
  const kg = SF.ITEMS[id].kg, min = Math.max(0, Math.min(90, Math.round(w.str * 1.1 - 15))), base = { id, name: w.n, out: id, qty: 1, min, diff: Math.min(100, min + 15), cat: 'Weapons', gen: SF.WEAPON_LEGACY_SHOP.includes(id) ? 'craft05a' : 'v1.1' };
  if (w.ammo) SF.RECIPES.push(Object.assign(base, { skill: 'bowcraft', station: 'bench', tool: 'knife', prim: 'wood', defMat: 'pine', lines: [{ form: 'log', qty: Math.max(4, Math.round(kg * 2)) }, { item: 'sinew', qty: 2 }] }));
  else if (w.mat === 'wood') SF.RECIPES.push(Object.assign(base, { skill: 'carpentry', station: 'bench', tool: 'knife', prim: 'wood', defMat: 'pine', lines: [{ form: 'log', qty: Math.max(2, Math.round(kg * 1.5)) }] }));
  else SF.RECIPES.push(Object.assign(base, { skill: 'blacksmithy', station: 'anvil', tool: 'tongs', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: Math.max(1, Math.round(kg * 1.2)) }, { item: 'strap', qty: 1 }] }));
}
SF.reindexRecipes();

/* ---------------- gathering (§5 table) ---------------- */
SF.NODE_TIER_DIFF = [15, 45, 70, 85];
SF.NODE_TIER_MIN = [0, 30, 55, 80];
SF.GATHER_TIME = { lumberjacking: 2, mining: 2, forage: 1.4, carve: 1.4, fishing: 2.5 };   // forage and carve are activities, not skills (T2A had neither skill)
SF.GATHER_RANGE = { lumberjacking: 2, mining: 2, forage: 2, carve: 2, fishing: 8 };

/* ---------------- M3 rules: theft, locks, traps, pets, bard, condition ---------------- */
// §3 pickpocketing
SF.pickChance = (skill, kg) => clamp(.10, .85, .45 + .006 * (skill - 45) - .05 * kg);
SF.pickMaxKg = skill => .10 + .009 * skill;
SF.PICK_RANGE = 1.5; SF.PICK_TIME = 1.4; SF.PICK_COOLDOWN = 20; SF.PICK_MAX_UNITS = 10;
// §5 supporting defaults
SF.CHEST_DIFF = [25, 55, 80]; SF.LOCK_TIME = 2;
SF.TRAP = { place: 1.5, arm: 1, life: 180, dmg: 6, slow: .25, slowFor: 2, max: 2, spacing: 4 };
/* anger: a beast you (or your pet) struck in the last `anger` seconds is too angry to tame; so is one a failed attempt turned on you, for
   `spurned` seconds. One that only goes for you on sight can be tamed while it does (docs/design/TAMING_PACE.md) */
SF.TAME = { time: 4, range: 3, slots: 2, anger: 10, spurned: 20 };
SF.VET = { range: 1.5, time: 3, heal: v => 10 + .35 * v };
SF.weaponOf = it => SF.WEAPONS[it && SF.ITEMS[it.id] && SF.ITEMS[it.id].wpn] || null;
/* the damage an item's swing carries before the wielder's skills: base range, plus quality (Poor -4, Exceptional +4) and the metal bonus.
   One helper for the tooltip, the comparison and the tests; the swing itself adds the same terms through SF.rawDamage. */
/* quality, material and magic are shares of the roll (v2): quality, metal, magic and add are those shares (0.1 = +10 %) */
SF.itemDamage = (it, o) => { const w = SF.weaponOf(it); if (!w) return null; const q = SF.QUALITY_PCT[it.quality] || 0, m = SF.matOf(it), mb = (m && SF.MAT_DMG[m]) || 0;
  const mg = !(o && o.hideMagic) && it.magic && it.magic.k === 'dmg' ? SF.MAGIC_DMG[it.magic.l] || 0 : 0, add = q + mb + mg, wear = SF.wearFactor(it.cond, it.maxc);   // wear scales the final blow, exactly as in SF.rawDamage
  const lo = Math.max(0, Math.round(w.dmg[0] * (1 + add) * 10) / 10), hi = Math.max(0, Math.round(w.dmg[1] * (1 + add) * 10) / 10);
  return { base: [w.dmg[0], w.dmg[1]], quality: q, metal: mb, metalName: m, magic: mg, wear, add, range: [lo, hi], worn: [lo * wear, hi * wear], avg: (lo + hi) / 2 * wear }; };
SF.weaponSkillName = it => { const w = SF.weaponOf(it); return w ? SF.SKILL[w.skill].n : ''; };
SF.BARD = { prep: 1.25, cd: 8, shared: 2, range: 8, lullaby: 5, provoke: 8 };   // legacy numbers; Discordance is SF.SK.BARD.discordFor / discordPct (SBX-15)
SF.SEARCH = { wind: .8, cd: 5, radius: s => 4 + 4 * s / 100 };
SF.SHADOW_STEPS = s => 2 + Math.floor(s / 20);
SF.APPRAISE_TIME = .75;
SF.venomTier = s => s >= 80 ? 3 : s >= 55 ? 2 : s >= 30 ? 1 : 0;
SF.VENOM_CHARGES = 5;
// §9 condition and repair: each repair restores to max minus 3% of the original maximum; below 40% replace
SF.WEARABLE = id => ['weapon', 'shield', 'armor'].includes(SF.ITEMS[id].cat) && SF.ITEMS[id].trade;
SF.repairSkill = id => { const d = SF.ITEMS[id], w = d.wpn && SF.WEAPONS[d.wpn]; if (w && w.ammo) return 'bowcraft'; if (w && w.mat === 'wood') return 'carpentry'; if (id === 'buckler') return 'carpentry'; if (d.armor === 'cloth' || d.armor === 'leather') return 'tailoring'; return 'blacksmithy'; };

if (typeof module !== 'undefined' && module.exports) module.exports = SF; else root.SF = SF;
})(typeof globalThis !== 'undefined' ? globalThis : this);

</script>
