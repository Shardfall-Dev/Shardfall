/* ================= BESTIARY 2.0, BATCH 1: fourteen classic creatures on existing art (docs/bestiary/BESTIARY_V2_AUDIT.md) =================
   Each creature is a variant of a Shardfall creature that already plays well (same rig, same animation timing) and differs
   in colour, size and numbers. The numbers are not invented: every variant is derived from its base Shardfall creature by the
   ratio between the two UO reference values, so Shardfall's own balance stays in charge and the UO references only say
   "how much stronger or weaker than its base".
     B2_REF  reference values, copied from docs/bestiary/catalogue.json (tests/bestiary2.test.js fails if they drift):
             official uo.com values where the tameable table has them (hits, damage, taming), otherwise community (ServUO).
     B2      the Shardfall side: base creature, look, habitat, behaviour, and the explicit Shardfall adjustments.
   Derivation (b2Derive): hp ×hits ratio · damage ×damage ratio · attack/defence/difficulty + melee-skill difference (±30) ·
   natural armour ×physical-resist ratio (0.5–2) · gold ×fame ratio (0.5–4) · hides and meat ×their UO ratios · taming
   minimum: the official first-owner value, else community. Casters cast through the existing creature-spell path (ranged2,
   the Lich Lord's bolt) at a circle chosen from their Magery; spell damage follows the circle on the scale the wisp
   (circle 4) and the Lich Lord (circle 6) already use. Everything the derivation cannot say is marked `sf` (Shardfall tuning). */
const B2_REF = {   // mids of the reference ranges: hits, melee damage, melee skill (Wrestling or Swords), Magic Resist, Magery, physical resist (AOS, used only as a ratio), fame, hides, meat, taming (1st owner)
  hind: { hits: 22, dmg: 4, melee: 26, mr: 15, mag: 0, phys: 10, fame: 300, hides: 8, meat: 5, tame: 23.1, src: 'official+community' },
  great_hart: { hits: 34, dmg: 7, melee: 38.65, mr: 35.65, mag: 0, phys: 22.5, fame: 300, hides: 15, meat: 6, tame: 59.1, src: 'official+community' },
  brown_bear: { hits: 53, dmg: 9, melee: 50.05, mr: 30.05, mag: 0, phys: 25, fame: 450, hides: 12, meat: 1, tame: 41.1, src: 'official+community' },
  black_bear: { hits: 53, dmg: 7, melee: 50.05, mr: 30.05, mag: 0, phys: 22.5, fame: 450, hides: 12, meat: 1, tame: 35.1, src: 'official+community' },
  grizzly_bear: { hits: 84.5, dmg: 10.5, melee: 57.55, mr: 32.55, mag: 0, phys: 30, fame: 1000, hides: 16, meat: 2, tame: 59.1, src: 'official+community' },
  dire_wolf: { hits: 65, dmg: 14, melee: 70.05, mr: 66.3, mag: 0, phys: 22.5, fame: 2500, hides: 7, meat: 1, tame: 83.1, src: 'official+community' },
  timber_wolf: { hits: 41, dmg: 7, melee: 50.05, mr: 36.3, mag: 0, phys: 17.5, fame: 450, hides: 5, meat: 1, tame: 23.1, src: 'official+community' },
  grey_wolf: { hits: 41, dmg: 5, melee: 52.55, mr: 27.55, mag: 0, phys: 17.5, fame: 450, hides: 6, meat: 1, tame: 53.1, src: 'official+community' },
  giant_spider: { hits: 53, dmg: 9, melee: 57.55, mr: 32.55, mag: 0, phys: 17.5, fame: 600, tame: 59.1, src: 'official+community' },
  dread_spider: { hits: 125, dmg: 16.5, melee: 67.55, mr: 52.55, mag: 72.55, phys: 45, fame: 5000, tame: 95.1, src: 'official+community' },
  orc: { hits: 65, dmg: 6, melee: 60.05, mr: 62.55, mag: 0, phys: 27.5, fame: 1500, meat: 1, src: 'community' },
  orcish_mage: { hits: 80, dmg: 9, melee: 45.05, mr: 67.55, mag: 66.3, phys: 30, fame: 3000, meat: 1, src: 'community' },
  orcish_lord: { hits: 109, dmg: 9, melee: 72.55, mr: 77.55, mag: 0, phys: 30, fame: 2500, meat: 1, src: 'community' },
  orc_captain: { hits: 77, dmg: 10, melee: 82.55, mr: 77.55, mag: 0, phys: 32.5, fame: 2500, meat: 1, src: 'community' },
  skeleton: { hits: 41, dmg: 5, melee: 50.05, mr: 52.55, mag: 0, phys: 17.5, fame: 450, src: 'community' },
  skeletal_knight: { hits: 134, dmg: 13, melee: 90.05, mr: 72.55, mag: 0, phys: 40, fame: 3000, src: 'community' },
  skeletal_mage: { hits: 53, dmg: 5, melee: 50.05, mr: 62.55, mag: 65.05, phys: 37.5, fame: 3000, src: 'community' },
  harpy: { hits: 65, dmg: 6, melee: 75.05, mr: 57.55, mag: 0, phys: 27.5, fame: 2500, meat: 4, src: 'community' },
  stone_harpy: { hits: 185, dmg: 12, melee: 85.05, mr: 57.55, mag: 0, phys: 50, fame: 4500, meat: 1, src: 'community' },
  gargoyle: { hits: 96.5, dmg: 10.5, melee: 60.05, mr: 77.55, mag: 77.55, phys: 32.5, fame: 3500, meat: 1, src: 'community' },
  stone_gargoyle: { hits: 156.5, dmg: 14, melee: 80.05, mr: 92.55, mag: 0, phys: 50, fame: 4000, src: 'community' },
  lich_lord: { hits: 276.5, dmg: 12, melee: 70.05, mr: 175.25, mag: 95.05, phys: 45, fame: 18000, src: 'community' },
  lich: { hits: 111.5, dmg: 25, melee: 0, mr: 90.05, mag: 75.05, phys: 50, fame: 8000, src: 'community' },
  troll: { hits: 114.5, dmg: 11, melee: 60.05, mr: 52.55, mag: 0, phys: 40, fame: 3500, meat: 2, src: 'community' },
  ettin: { hits: 90.5, dmg: 12, melee: 55.05, mr: 47.55, mag: 0, phys: 37.5, fame: 3000, meat: 4, src: 'community' },
  zombie: { hits: 35, dmg: 5, melee: 42.55, mr: 27.55, mag: 0, phys: 17.5, fame: 600, src: 'community' },
  ghoul: { hits: 53, dmg: 8, melee: 50.05, mr: 52.55, mag: 0, phys: 27.5, fame: 2500, src: 'community' },
  mummy: { hits: 215, dmg: 18, melee: 42.55, mr: 27.55, mag: 0, phys: 50, fame: 4000, src: 'community' },
  wraith: { hits: 53, dmg: 9, melee: 50.05, mr: 62.55, mag: 62.55, phys: 27.5, fame: 4000, src: 'community' },
  ratman: { hits: 65, dmg: 4.5, melee: 62.55, mr: 47.55, mag: 0, phys: 27.5, fame: 1500, hides: 8, src: 'community' },
  ogre: { hits: 108.5, dmg: 10, melee: 75.05, mr: 62.55, mag: 0, phys: 32.5, fame: 3000, meat: 2, src: 'community' },
  cyclops: { hits: 216.5, dmg: 15, melee: 85.05, mr: 82.65, mag: 0, phys: 47.5, fame: 4500, meat: 4, src: 'community' },
  headless_one: { hits: 23, dmg: 7.5, melee: 32.55, mr: 17.55, mag: 0, phys: 17.5, fame: 450, meat: 1, src: 'community' },
  cougar: { hits: 41, dmg: 7, melee: 52.55, mr: 22.55, mag: 0, phys: 22.5, fame: 450, hides: 10, meat: 1, tame: 41.1, src: 'official+community' },
  horse: { hits: 36.5, dmg: 3.5, melee: 36.65, mr: 27.55, mag: 0, phys: 17.5, fame: 300, hides: 10, meat: 3, tame: 29.1, src: 'official+community' },
  cow: { hits: 18, dmg: 2.5, melee: 5.5, mr: 5.5, mag: 0, phys: 10, fame: 300, hides: 12, meat: 8, tame: 11.1, src: 'official+community' },
  sheep: { hits: 12, dmg: 1.5, melee: 5, mr: 5, mag: 0, phys: 7.5, fame: 300, meat: 3, tame: 11.1, src: 'official+community' },
  alligator: { hits: 53, dmg: 10, melee: 50.05, mr: 32.55, mag: 0, phys: 30, fame: 600, hides: 12, meat: 1, tame: 47.1, src: 'official+community' },
  giant_serpent: { hits: 120.5, dmg: 12, melee: 70.05, mr: 32.55, mag: 0, phys: 32.5, fame: 2500, hides: 15, meat: 4, src: 'community' },
  daemon: { hits: 294.5, dmg: 10.5, melee: 70.05, mr: 90.05, mag: 75.05, phys: 52.5, fame: 15000, meat: 1, src: 'community' } };
/* the Shardfall side. base: the Shardfall creature it is derived from · ref / baseRef: catalogue ids · art: whose sprite it uses
   · tint [r, g, b] multipliers and lift for sheet art, or col for procedural art · artScale · eco: overrides on the base profile
   · cast: spell circle · sf: Shardfall adjustments, each with its reason */
const B2 = {
  great_hart:     { base: 'deer', paint: '#6e4a2c', baseRef: 'hind', n: 'great hart', col: '#6a4428', artScale: 1.15, size: 1.2, eco: { grp: [1, 2] } },
  black_bear:     { base: 'bear', paint: '#2e2a28', baseRef: 'brown_bear', n: 'black bear', col: '#2c2622', artScale: .95, size: 1.35, eco: { temper: 'passive' }, why: 'UO black bears only fight back (community FightMode.Aggressor)' },
  grizzly_bear:   { base: 'bear', paint: '#8a6a48', baseRef: 'brown_bear', n: 'grizzly bear', col: '#6e5640', artScale: 1.2, size: 1.6, eco: { terr: 34, resp: 420 } },
  timber_wolf:    { base: 'dire_wolf', paint: '#6b5a45', baseRef: 'dire_wolf', n: 'timber wolf', tint: [1.08, .92, .78, 6], artScale: .86, size: .95, eco: { temper: 'passive', prey: ['hare', 'deer'], grp: [2, 3], resp: 120 }, why: 'UO timber wolves only fight back (community FightMode.Aggressor); they still hunt' },
  grey_wolf:      { base: 'dire_wolf', baseRef: 'dire_wolf', n: 'grey wolf', tint: [.95, .97, 1.02, 14], artScale: .9, size: 1, eco: { temper: 'passive', prey: ['hare', 'deer'], grp: [2, 3], resp: 120 }, why: 'UO grey wolves only fight back (community FightMode.Aggressor); they still hunt' },
  dread_spider:   { base: 'giant_spider', paint: '#6a4a86', baseRef: 'giant_spider', n: 'dread spider', tint: [.82, .62, 1.05, -6], artScale: 1.12, size: 1.3, cast: 5, poison: [4, .4], eco: { grp: [1, 1], resp: 420 }, why: 'Lethal poison (UO) is capped at Deadly, Shardfall\'s top tier' },
  orcish_mage:    { base: 'orc', paint: '#6f7a8c', n: 'orcish mage', tint: [.86, .9, 1.12, 0], artScale: .98, cast: 4, eco: { grp: [1, 1] }, loot: { black_pearl: [0, 3], nightshade: [0, 3], ginseng: [0, 2] } },
  orcish_lord:    { base: 'orc', paint: '#8e9189', n: 'orcish lord', tint: [.78, .8, .74, -10], artScale: 1.1, size: 1.12, eco: { grp: [1, 1], call: 20 } },
  orc_captain:    { base: 'orc', paint: '#9a5a3c', n: 'orc captain', tint: [1.12, .84, .78, 0], artScale: 1.05, size: 1.08, eco: { grp: [1, 1], call: 20 }, rare: [['waraxe', .08]] },
  skeletal_knight:{ base: 'skeleton', paint: '#4a4440', n: 'skeletal knight', tint: [.8, .84, .95, -6, .5], armored: 1, eco: { grp: [1, 1], resp: 240 } },
  skeletal_mage:  { base: 'skeleton', paint: '#7d6f96', n: 'skeletal mage', tint: [.86, .78, 1.1, 0], cast: 4, eco: { grp: [1, 1], resp: 240 }, loot: { garlic: [0, 3], black_pearl: [0, 2] } },
  stone_harpy:    { base: 'harpy', paint: '#8b8d92', n: 'stone harpy', tint: [.9, .92, .94, 10, .2], artScale: 1.08, size: 1.1, armored: 1, eco: { grp: [1, 1], resp: 300 } },
  stone_gargoyle: { base: 'gargoyle', n: 'stone gargoyle', tint: [.86, .88, .9, 14, .15], paint: '#8d9096', artScale: 1.1, size: 1.25, armored: 1, eco: { resp: 420 } },
  lich:           { base: 'lich_lord', paint: '#2d4a3a', n: 'lich', tint: [.8, .95, .88, -8], artScale: .88, size: 1.15, cast: 5, eco: { resp: 600 }, notBoss: 1, adjust: { dmgK: .7 }, set: { atk: 55, dmg: [11, 17], tele: 1.0, rec: 1.7 }, why: 'set: a plain lich keeps the pace and melee it had before the Lich Lord was retuned to boss damage, so the boss tuning does not make every cemetery lich deadlier. ' + 'the base is the named boss: a plain lich is not a boss and drops no boss loot. sf: its UO melee (24-26) is twice the Lich Lord\'s; Shardfall keeps a lich\'s danger in its spells and holds its melee below the boss\'s (×0.7)' },
  /* Ludo creatures with a sheet of their own (bestiary pack v1.3.0): own: 1 = they draw their own art, in the pack's colour variants. Stats come from the nearest Shardfall creature of the same kind by the UO reference ratio; `set` and `adjust` are the explicit Shardfall adjustments. */
  zombie:         { own: 1, base: 'skeleton', n: 'zombie', size: 1, set: { speed: 2.4, h: 84 }, eco: { f: 'undead', hab: ['graveyard', 'ruins'], hours: 'night', temper: 'hostile', grp: [1, 2], resp: 120, sndNote: 'skeleton takes as a stand-in (no zombie take yet)' }, why: 'UO zombies are slow; Shardfall walks them at 2.4' },
  ghoul:          { base: 'zombie', paint: '#6e7a5c', n: 'ghoul', set: { speed: 3.3 }, eco: { grp: [1, 1], resp: 150 }, why: 'v0.92 town cemeteries: derived from the zombie by the UO ratio; quicker than a zombie (3.3). Art: the zombie sheet in a grey-green paint (a colour variant, no new model)' },
  mummy:          { own: 1, base: 'troll', baseRef: 'troll', n: 'mummy', size: 1.1, set: { speed: 2.6, h: 90 }, adjust: { hpK: 1.3, dmgK: 1.2 }, eco: { f: 'undead', hab: ['crypt', 'dungeon'], hours: 'always', temper: 'hostile', terr: 16, social: 'solo', grp: [1, 1], resp: 420, sndNote: 'skeleton takes as a stand-in (no mummy take yet)' }, why: 'the UO ratio against the troll would give 1.9x hit points and 1.6x damage; capped at 1.3x and 1.2x so a mummy stays below the Lich Lord (520 hit points) and the Bellkeeper' },
  wraith:         { own: 1, base: 'skeleton', n: 'wraith', size: 1, cast: 4, set: { speed: 3.6, h: 92 }, eco: { f: 'undead', hab: ['graveyard', 'crypt'], hours: 'night', temper: 'hostile', int: .5, grp: [1, 1], resp: 300, sndNote: 'skeleton takes as a stand-in (no wraith take yet)' }, why: 'UO wraiths are Magery casters' },
  headless_one:   { own: 1, base: 'skeleton', n: 'headless one', size: .95, set: { speed: 3.4, h: 78 }, eco: { f: 'undead', hab: ['swamp', 'dungeon'], hours: 'always', temper: 'hostile', grp: [1, 2], resp: 120, sndNote: 'skeleton takes as a stand-in (no take yet)' } },
  ratman:         { own: 1, base: 'orc', n: 'ratman', size: 1, set: { h: 78 }, skin: { hide_spined: [1, 2] }, eco: { f: 'vermin', hab: ['swamp', 'ruins'], hours: 'always', temper: 'hostile', grp: [2, 3], social: 'pack', call: 14, resp: 150, prey: ['hare'], sortie: undefined }, loot: { gold: [4, 14] } },
  ogre:           { own: 1, base: 'troll', baseRef: 'troll', n: 'ogre', size: 1.8, artScale: 1.4, set: { h: 137 }, eco: { f: 'giants', hab: ['forest', 'mountain pass'], hours: 'always', temper: 'territorial', grp: [1, 1], resp: 330 } },
  cyclops:        { own: 1, base: 'ettin', baseRef: 'ettin', n: 'cyclops', size: 2.4, artScale: 1.85, set: { h: 207 }, adjust: { hpK: 1.8 }, eco: { f: 'giants', hab: ['mountain pass'], hours: 'always', temper: 'territorial', grp: [1, 1], resp: 600 }, why: 'the UO ratio against the ettin would give 2.4x hit points (455); capped at 1.8x so it stays under the Lich Lord (520) and the Bellkeeper (450)' },
  cougar:         { own: 1, base: 'dire_wolf', baseRef: 'dire_wolf', n: 'cougar', size: .95, set: { h: 54 }, eco: { f: 'predators', hab: ['forest', 'mountain'], hours: 'dusk', temper: 'hostile', prey: ['deer', 'hare', 'boar'], social: 'solo', grp: [1, 1], call: 0, resp: 240 } },
  horse:          { own: 1, base: 'deer', baseRef: 'hind', n: 'horse', size: 1.5, artScale: 1, set: { h: 124 }, eco: { f: 'wildlife', hab: ['plains'], hours: 'day', temper: 'passive', grp: [2, 3], social: 'herd', resp: 180 }, why: 'wild and tameable; a bought riding horse is ridden through the mounts system (src/mounts.js)' },
  cow:            { own: 1, base: 'deer', baseRef: 'hind', n: 'cow', size: 1.35, artScale: 1.15, set: { h: 68, speed: 2.6 }, eco: { f: 'wildlife', hab: ['plains'], hours: 'day', temper: 'passive', grp: [1, 2], social: 'herd', resp: 180 } },
  sheep:          { own: 1, base: 'deer', baseRef: 'hind', n: 'sheep', size: .9, set: { h: 44, speed: 2.8 }, skin: { wool: [2, 3] }, eco: { f: 'wildlife', hab: ['plains'], hours: 'day', temper: 'passive', grp: [2, 3], social: 'herd', resp: 150 } },
  /* Gilt Maw (vNEXT): the two own-sheet reptiles of pack v1.3.0 get their stat lines (they were art only; the wilds already list them for the swamps) */
  alligator:      { own: 1, base: 'bear', baseRef: 'brown_bear', n: 'alligator', size: 1.25, set: { h: 46, speed: 3.0 }, skin: { hide_spined: [1, 2] }, eco: { f: 'predators', hab: ['swamp', 'dungeon'], hours: 'always', temper: 'territorial', prey: ['hare', 'deer'], social: 'solo', grp: [1, 1], resp: 240 }, why: 'UO alligators are slow on land; Shardfall walks them at 3.0' },
  giant_serpent:  { own: 1, base: 'troll', baseRef: 'troll', n: 'giant serpent', size: 1.4, artScale: 1.1, set: { h: 64, speed: 3.4 }, poison: [3, .35], skin: { hide_spined: [1, 3] }, eco: { f: 'predators', hab: ['swamp', 'dungeon'], hours: 'always', temper: 'hostile', prey: ['hare', 'deer'], social: 'solo', grp: [1, 1], call: 0, resp: 300 }, why: 'UO giant serpents poison on the bite (Poisoning 70-100): Greater, about one bite in three' },
  /* Wyrmhold (vNEXT): the pack's own daemon sheet gets its stat line (it was art only); the Tithe's daemons and the Archdaemon come from it */
  daemon:         { own: 1, base: 'gargoyle', n: 'daemon', size: 1.7, artScale: 1.3, set: { h: 130, speed: 3.6, diff: 92 }, cast: 6, adjust: { dmgK: 1.6 }, eco: { f: 'daemons', hab: ['dungeon'], hours: 'always', temper: 'hostile', agg: 1, cour: 1, int: .7, social: 'solo', grp: [1, 1], call: 10, flee: 0, resp: 600, sndNote: 'gargoyle takes as a stand-in (no daemon take yet)' }, why: 'UO daemons are Magery casters (Magery 70-80): circle 6. adjust dmgK 1.6: the UO ratio against the gargoyle gives the daemon no more melee than a gargoyle; Shardfall gives it claws that match its size. set diff 92: the derivation rates it 82, under the stone gargoyle (92) it outclasses; a circle 6 caster with 336 hp sits with the grave knight (94)' } };
const B2_CAST = { 4: [9, 13], 5: [11, 16], 6: [13, 19] };   // spell damage by circle, before the creature-damage doubling (the wisp is 4, the Lich Lord's bolt 6)
const B2_LOG = [];   // what the derivation did, for the audit doc and tests (window.__SF.B2_LOG)
const b2r = (a, b) => (b ? a / b : 1);
function b2Derive(id) {
  const v = B2[id], b = MON[v.base], R1 = B2_REF[v.ref || id], R0 = B2_REF[v.baseRef || v.base]; if (!b || !R1 || !R0) throw new Error('bestiary2: missing base or reference for ' + id);
  const hpK = Math.min(b2r(R1.hits, R0.hits), (v.adjust && v.adjust.hpK) || 99), dK = (v.adjust && v.adjust.dmgK) || b2r(R1.dmg, R0.dmg), dSk = cl((R1.melee || 0) - (R0.melee || 0), -30, 30), arK = cl(b2r(R1.phys, R0.phys), .5, 2), fK = cl(b2r(R1.fame, R0.fame), .5, 4);
  const pre = b._x2 ? b.dmg.map(x => x / 2) : b.dmg;   // derive from the undoubled base so the doubling applies exactly once
  const d = Object.assign({}, b, { n: v.n, art: v.own ? id : b.art || v.base, hp: Math.max(4, Math.round(b.hp * hpK)), dmg: pre.map(x => Math.max(1, Math.round(x * dK))),
    atk: cl(Math.round(b.atk + dSk), 10, 99), def: cl(Math.round(b.def + dSk), 10, 99), diff: cl(Math.round(b.diff + dSk), 10, 99), armor: Math.round(b.armor * arK),
    size: v.size || b.size, artScale: (v.own ? 1 : b.artScale || 1) * (v.artScale || 1), b2: { base: v.base, ref: v.ref || id, baseRef: v.baseRef || v.base, src: R1.src } });
  delete d._x2; delete d._t2a; delete d.tame;
  if (v.col) d.col = v.col; else delete d.col;
  if (v.tint) d.tint = v.tint;
  if (v.paint) d.paint = v.paint;
  if (b.loot) { d.loot = {}; for (const k in b.loot) d.loot[k] = k === 'gold' ? b.loot[k].map(x => Math.round(x * fK)) : b.loot[k].slice(); }
  if (v.loot) Object.assign(d.loot, v.loot);
  if (b.skin) { d.skin = {}; for (const k in b.skin) { const K = k.startsWith('hide') && R1.hides && R0.hides ? cl(R1.hides / R0.hides, .5, 2) : k === 'meat' && R1.meat && R0.meat ? cl(R1.meat / R0.meat, .5, 2) : 1; d.skin[k] = b.skin[k].map(x => Math.max(1, Math.round(x * K))); } }
  if (v.rare) d.rare = v.rare;
  if (v.skin) d.skin = Object.assign({}, d.skin || {}, v.skin);
  if (v.set) Object.assign(d, v.set);   // explicit Shardfall adjustments (speed, sprite height), each with its `why`
  if (v.poison) d.poison = v.poison;
  if (v.notBoss) { delete d.boss; delete d.fallLine; delete d.rare; d.loot = { gold: d.loot.gold, bone: [2, 4], blacksalt: [0, 2] }; }
  delete d.ranged2; delete d.magic;   // a base's own ranged attack (the Lich Lord's bolt) is not inherited; casters get their circle's spell
  if (v.cast) { d.ranged2 = { dmg: B2_CAST[v.cast].slice(), range: 9, tele: 1.0, magic: v.cast }; d.boltCol = '#b48cff'; }
  if (d.resist === undefined && R1.mr) d.resist = cl(Math.round((b.resist !== undefined ? b.resist : cl(b.diff - 15, 0, 100)) + (R1.mr - R0.mr) / 2), 0, 100);
  d.dmg = d.dmg.map(x => x * 2); if (d.ranged2) d.ranged2.dmg = d.ranged2.dmg.map(x => x * 2); d._x2 = 1;   // the creature-damage doubling every MON entry gets (docs/combat/STATUS.md)
  B2_LOG.push({ id, base: v.base, hpK: +hpK.toFixed(3), dmgK: +dK.toFixed(3), skill: +dSk.toFixed(2), armorK: +arK.toFixed(3), goldK: +fK.toFixed(3), hp: d.hp, dmg: d.dmg, atk: d.atk, armor: d.armor });
  return d;
}
const B2_SITES = {   // camp and dungeon additions: site id → [type, max, pack]
  kragmaw: [['orcish_mage', 2, 1], ['orcish_lord', 1, 1], ['orc_captain', 1, 1]],
  barrows: [['skeletal_knight', 1, 1], ['skeletal_mage', 2, 1], ['zombie', 2, 1], ['wraith', 1, 1]],
  harpyroost: [['stone_harpy', 1, 1]],
  wyrmhold: [['stone_gargoyle', 1, 1], ['cyclops', 1, 1]],
  silkwood: [['dread_spider', 1, 1]],
  trollgate: [['ogre', 1, 1]],
  hollowdeep: [['headless_one', 2, 2]],
  liarskeep: [['mummy', 1, 1]],
  sorrowstone: [['lich', 1, 1], ['skeletal_mage', 2, 1], ['skeleton', 2, 2], ['mummy', 1, 1], ['zombie', 2, 2], ['wraith', 1, 1]] };
const B2_WILD = {   // wild cells only (no town ground, not the starter slice): biome → [type, max, pack, every Nth cell, offset]
  forest: [['great_hart', 2, 2, 1, 0], ['black_bear', 1, 1, 2, 1], ['timber_wolf', 3, 3, 2, 0], ['cougar', 1, 1, 3, 2]],
  mountain: [['grizzly_bear', 1, 1, 4, 1], ['grey_wolf', 2, 2, 4, 2], ['cougar', 1, 1, 5, 0], ['ogre', 1, 1, 5, 2]],
  plains: [['grey_wolf', 2, 2, 7, 3], ['horse', 2, 2, 8, 1], ['cow', 2, 2, 9, 4], ['sheep', 3, 3, 8, 2]],
  swamp: [['ratman', 3, 3, 2, 0], ['headless_one', 1, 1, 3, 1]] };
function b2Species() {
  if (MON.bellkeeper && !MON.bellkeeper.artScale) MON.bellkeeper.artScale = 1.2;   // the Bellkeeper's own sheet (v1.3.0) is rendered 2.3 m tall (92 px): drawn 1.2x it fills its 2.8 m / h 120 body (the MON stat line stays untouched)
  if (MON.great_hart) return;
  for (const id in B2) MON[id] = b2Derive(id);
  for (const id in B2) {
    const v = B2[id], base = v.base;
    ECO[id] = Object.assign({}, ecoP(base), v.eco || {}, { art: v.own ? 'Ludo model, own sheet (bestiary v1.3.0); stats derived from ' + base : 'variant of ' + base + (B2[id].tint ? ' (recoloured sheet)' : B2[id].col ? ' (procedural, recoloured)' : '') });
    if (ECO[id].boss) delete ECO[id].boss;
    if (SPECIES_CLASS[base]) SPECIES_CLASS[id] = SPECIES_CLASS[base];
    if (CRE[base]) CRE[id] = CRE[base];
    if (v.armored || ARMORED[base]) ARMORED[id] = 1;
    const R1 = B2_REF[id];
    if (SKD.TAME_MIN[base] !== undefined && R1 && R1.tame !== undefined) { SKD.TAME_MIN[id] = R1.tame; if (SKD.DIET[base]) SKD.DIET[id] = SKD.DIET[base]; }
  }
  b2Art();
}
/* art: a recoloured copy of the base sheet, made once when the base sheet has decoded; procedural art just reads the variant's colour */
function b2TintSheet(im, t) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const D = g.getImageData(0, 0, c.width, c.height), p = D.data, lift = t[3] || 0;
  const sat = t[4] === undefined ? 1 : t[4];   // t = [r, g, b multipliers, lift, saturation]
  for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const L = .3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2];
    for (let c = 0; c < 3; c++) p[i + c] = cl((L + (p[i + c] - L) * sat) * t[c] + lift, 0, 255); }
  g.putImageData(D, 0, 0); return c;
}
let b2ArtTimer = 0;
/* Art, once the base sheet is known. A base with a colour mask (every Ludo creature, bestiary v1.2.0 on) is shared: the variant gets the base's
   layout, sheet rows and mask through BALIAS and is painted with its own `paint` colour, the way the pack's own colour variants are. A base
   without a mask (the older v1 sheets) gets a recoloured copy of its sheet, made once when the base has decoded. Procedural art just reads the colour. */
function b2Art() {
  let pending = 0;
  for (const id in B2) {
    const d = MON[id]; if (!d || d.art === id) continue; const a = d.art;   // own-art creatures need nothing here: the pack registers their sheet
    try {
      if (BESTIARY.src[a] && BESTIARY.mask && BESTIARY.mask[a] && BMOB[a]) {
        if (!BALIAS[id]) { BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: d.n, variants: d.paint ? [{ id: 'natural' }, { id, primary: d.paint }] : undefined }); d.bsVari = d.paint ? 1 : 0; }
      } else if (d.tint && BESTIARY.src[a]) {
        if (!BSI[id]) { if (BSI[a]) { BSI[id] = b2TintSheet(BSI[a], d.tint); BSR[id] = bsRows(BSI[id]); } else pending++; } }
      else if (d.tint && MON_SHEETS[a]) { if (!MON_SHEETS[id]) MON_SHEETS[id] = MON_SHEETS[a]; if (!MSI[id]) { if (MSI[a]) MSI[id] = b2TintSheet(MSI[a], d.tint); else pending++; } }
    } catch (err) { console.warn('bestiary2: could not recolour', id, err); }
  }
  if (pending && !b2ArtTimer) b2ArtTimer = setInterval(() => { b2ArtTimer && clearInterval(b2ArtTimer); b2ArtTimer = 0; b2Art(); }, 400);
}
/* populations: camps and dungeon mouths get their new members; wild cells get the new wildlife from a stream of their own,
   so the existing population (stream 'population') is unchanged */
function b2Populate() {
  const rng = SIM.stream(2026, 'bestiary2');
  for (const s of FRONT.sites) {
    const add = B2_SITES[s.id]; if (!add) continue;
    const camp = ECOS.camps.get(s.id), region = camp ? 'camp:' + s.id : 'dungeon:' + s.id, graves = s.camp === 'graves';
    if (!camp && !ECOS.regions.has(region)) ECOS.regions.set(region, { id: region, kind: 'dungeon mouth', name: s.n, x: s.x, y: s.y });
    for (const [type, max, pack] of add) {
      if (!MON[type]) continue;
      const sp = { type, x: s.x + .5, y: s.y + .5, r: s.k === 'dungeon' ? 7 : 12, max, pack, n: 0, next: 0, site: s.id, region, b2: 1 };
      if (camp) { sp.camp = camp; camp.cap += max + (graves ? Math.ceil(max / 2) : 0); }
      if (graves) sp.nightMax = max + Math.ceil(max / 2);
      SPAWNS.push(sp);
    }
  }
  const C = ECO_CELL, el = {};
  for (const r of ECOS.regions.values()) {   // eligible wild cells by biome: not the starter slice, not next to town ground
    if (!r.id.startsWith('wild:') || !B2_WILD[r.kind]) continue;
    const [cx, cy] = r.id.slice(5).split(',').map(Number); if (cx * C < SW && cy * C < SW) continue;
    if (!ecoFarFromProt(r.x, r.y, ECO_EDGE_GAP * 1.5)) continue;
    (el[r.kind] = el[r.kind] || []).push(r);
  }
  for (const kind in el) {
    const E = el[kind].sort((a, b) => a.id < b.id ? -1 : 1);
    for (const [type, max, pack, every, off] of B2_WILD[kind]) {
      if (!MON[type]) continue; let picked = E.filter((r, i) => (i + off) % every === 0); if (!picked.length) picked = [E[off % E.length]];   // every species gets at least one home
      for (const r of picked) { const a = rng() * 6.283, k = 20 + rng() * 25;
        SPAWNS.push({ type, x: r.x + Math.cos(a) * k, y: r.y + Math.sin(a) * k, r: 30, max, pack, n: 0, next: 0, region: r.id, eco: 1, biome: kind, b2: 1 }); }
    }
  }
}
