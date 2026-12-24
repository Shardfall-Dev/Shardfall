/* The warband (SF_WARBAND, docs/design/WARBAND.md): one realm event that repeats by itself. A band of raiders musters in the wild, is
   cried in every town and drawn on everyone's map, marches on a town, camps before its fields, and is broken by whoever turns up. This
   file is pure (no DOM, no network, no clock of its own): the numbers, the bands, their roads, the words. The server runs the event
   (server/src/world/warband.ts); the game draws it (src/warband.js). Online only. */
(function (root, factory) {
  const A = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else root.SF_WARBAND = A;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const WB = { VERSION: '1.0.0' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  WB.CFG = {
    first: [900, 1200],      // seconds to the first muster of a realm that never had one
    gap: [6000, 8400],       // seconds from the end of one to the next (1 h 40 to 2 h 20)
    minPlayers: 2,           // a muster that is due waits until this many living characters are in the realm
    muster: 600, stand: 900, // seconds it gathers, and seconds it camps before the town
    pace: 1,                 // metres a second on the march
    fought: 20,              // seconds after the last blow during which it halts to fight
    over: 420,               // the longest it stays past its time while it is being fought
    near: 56, fold: 75, foldAfter: 6,   // the raiders stand there while someone is this near, and are only a number once nobody is within `fold` for foldAfter s
    ring: [3, 13], back: [24, 34],      // where they stand round their banner; how far off fresh ones come up from behind
    active: 150,             // seconds a character counts as one of the fighters after a blow
    alive: [4, 1.1, 44],     // raiders on the field: base, for each fighter, at most
    ranks: [6, 4, 150],      // raiders to break before the chief comes out: base, for each fighter, at most
    chief: [500, 350, 18000],   // the chief's health: for one, for each more, at most
    weak: .55, strong: .9,    // mean might of the fighters (WB.might) at which the band is at its easiest, and at its full strength
    ease: { hp: .45, dmg: .4, atk: 20, def: 20, chief: .35, ranks: .7, guard: .3 },   // at its easiest: this share of the health, harm and chief's health; this much less skill
    share: 80,               // what a character must have done (harm dealt, blows taken, wounds closed) for a share of the hoard
    taken: .5,               // a blow taken counts half
    owedFor: 7 * 86400,      // seconds a share waits for its owner to come back
    keep: 400,               // fighters remembered, at most
    farEvery: 15, nearEvery: 3, tellR: 90   // seconds between two notes of where it is: to the realm, to those near it
  };

  /* The chiefs: an existing creature scaled, tinted and given the boss flag, as the altars' bosses. mon is laid over a copy of the base
     (server: creatures.ts loadPopulation; game: src/warband.js). hp here is what one fighter meets; WB.chiefHp says what it has. */
  WB.CHIEFS = {
    wb_ghrusk: { base: 'orcish_lord', tint: '#7a2a1c', mon: { n: 'Ghrusk Cinderjaw', size: 1.5, hp: 500, atk: 84, def: 74, dmg: [34, 48], reach: 1.9, speed: 3.7, aggro: 12, leash: 30, armor: 34, diff: 90, boss: true, aoe: 2.2, loot: {}, _x2: 1 } },
    wb_gorrel: { base: 'ettin', tint: '#4a4640', mon: { n: 'Gorrel Twicecrowned', size: 2.5, hp: 500, atk: 84, def: 74, dmg: [38, 52], reach: 2.2, speed: 3.3, aggro: 12, leash: 30, armor: 36, diff: 92, boss: true, aoe: 2.4, loot: {}, _x2: 1 } },
    wb_issrik: { base: 'lizardman', tint: '#8a6a1e', mon: { n: 'Issrik Mudcrown', size: 1.6, hp: 500, atk: 84, def: 76, dmg: [32, 46], reach: 2, speed: 3.9, aggro: 12, leash: 30, armor: 32, diff: 90, boss: true, poison: [3, .3], loot: {}, _x2: 1 } } };

  /* The bands. ranks: [existing creature, weight]; tough: how many of these make one of the numbers above. hoard: one fighter's share,
     in the shape of a creature's loot table: the ores and the rare finds of the altar chiefs (shared/altars.js), at about a fifth of
     their chance, since everyone who fought rolls. */
  WB.BANDS = {
    orcs: { n: 'the Kragmaw host', from: 'the hills of the Reach', chief: 'wb_ghrusk', tough: 1, ranks: [['orc', 7], ['orcish_mage', 1], ['orc_captain', 1]],
      hoard: { loot: { gold: [160, 240], ore_golden: [0, 2], bandage: [2, 6] }, rare: [['ring', .08], ['bracelet', .07], ['battleaxe', .06], ['ore_valorite', .01]], diff: 83 } },
    giants: { n: 'the Trollgate hungerers', pl: true, from: 'the high cairns', chief: 'wb_gorrel', tough: .5, ranks: [['ogre', 2], ['troll', 3], ['ettin', 1]],
      hoard: { loot: { gold: [160, 240], ore_agapite: [0, 2], hide_horned: [0, 2] }, rare: [['necklace', .08], ['ring', .07], ['plate_helm', .05], ['ore_valorite', .01]], diff: 83 } },
    lizards: { n: 'the Scalemire spears', pl: true, from: 'the drowned marsh', chief: 'wb_issrik', tough: 1, ranks: [['lizardman', 1]],
      hoard: { loot: { gold: [160, 240], marshroot: [1, 3], hide_spined: [0, 2] }, rare: [['bracelet', .08], ['ring', .07], ['spear', .06], ['ore_valorite', .01]], diff: 83 } } };

  /* The warpaths: from open ground in the wild to a camp before a town's fields, every leg walkable, never on protected ground, never
     within 350 m of Abeerdoom (tests/server/unit/warband.test.ts walks them). town: a shrine town's id (shared/roadlife.js). */
  WB.PATHS = [
    { id: 'kragmaw-southwatch', band: 'orcs', town: 'southwatch', pts: [[1712.5,1319.5],[1676.5,1313.5],[1663.5,1306.5],[1629.5,1307.5],[1621.5,1308.5],[1597.5,1296.5],[1558.5,1279.5],[1526.5,1259.5],[1481.5,1255.5],[1436.5,1232.5],[1391.5,1230.5],[1380.5,1225.5],[1369.5,1219.5],[1360.5,1219.5]] },
    { id: 'trollgate-mynoc', band: 'giants', town: 'mynoc', pts: [[1139.5,305.5],[1184.5,316.5],[1218.5,329.5],[1263.5,342.5],[1284.5,352.5]] },
    { id: 'kragmaw-vespar', band: 'orcs', town: 'vespar', pts: [[1432.5,964.5],[1477.5,964.5],[1522.5,964.5],[1567.5,961.5],[1583.5,952.5],[1628.5,950.5],[1673.5,950.5],[1717.5,936.5],[1762.5,906.5],[1799.5,882.5]] },
    { id: 'scalemire-southwatch', band: 'lizards', town: 'southwatch', pts: [[961.5,1295.5],[978.5,1290.5],[1007.5,1291.5],[1039.5,1278.5],[1084.5,1263.5],[1123.5,1259.5],[1165.5,1249.5],[1182.5,1246.5],[1217.5,1249.5],[1246.5,1239.5]] },
    { id: 'cairns-brackenwold', band: 'giants', town: 'skara', pts: [[1242.5,1007.5],[1234.5,986.5],[1190.5,941.5],[1154.5,904.5],[1109.5,871.5],[1077.5,858.5],[1033.5,850.5],[993.5,820.5]] }];
  WB.pathById = id => WB.PATHS.find(p => p.id === id) || null;
  const TOWNS = { mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', southwatch: 'Southwatch' };
  WB.townName = id => TOWNS[id] || 'the towns';
  WB.pathLen = p => { let L = 0; for (let i = 1; i < p.pts.length; i++) L += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]); return L; };
  /* the point `d` metres along the path */
  WB.at = (p, d) => {
    for (let i = 1; i < p.pts.length; i++) { const [ax, ay] = p.pts[i - 1], [bx, by] = p.pts[i], l = Math.hypot(bx - ax, by - ay); if (d <= l) { const k = l ? Math.max(0, d) / l : 0; return [ax + (bx - ax) * k, ay + (by - ay) * k]; } d -= l; }
    return p.pts[p.pts.length - 1].slice();
  };
  /* every species the event brings into the world: a spawner that never fills by itself for each */
  WB.types = () => { const s = new Set(); for (const b of Object.values(WB.BANDS)) { for (const [t] of b.ranks) s.add(t); s.add(b.chief); } return [...s]; };

  /* ---------- how strong it is for f fighters ---------- */
  const scaled = (r, f, tough) => Math.max(3, Math.round(clamp(r[0] + r[1] * Math.max(1, f), 0, r[2]) * tough));
  WB.aliveFor = (band, f) => scaled(WB.CFG.alive, f, band.tough);
  WB.ranksFor = (band, f, lvl = 1) => Math.max(3, Math.round(scaled(WB.CFG.ranks, f, band.tough) * (WB.CFG.ease.ranks + (1 - WB.CFG.ease.ranks) * lvl)));
  /* those who stay round the chief once the ranks are broken */
  WB.guardFor = (band, f, lvl = 1) => Math.ceil(WB.aliveFor(band, f) * .4 * (WB.CFG.ease.guard + (1 - WB.CFG.ease.guard) * lvl));
  WB.chiefHp = (f, lvl = 1) => Math.round(Math.min(WB.CFG.chief[2], WB.CFG.chief[0] + WB.CFG.chief[1] * (Math.max(1, f) - 1)) * (WB.CFG.ease.chief + (1 - WB.CFG.ease.chief) * lvl));
  WB.shareFor = lvl => WB.CFG.share * (WB.CFG.ease.hp + (1 - WB.CFG.ease.hp) * lvl);
  /* how strong a character is, 0 to 1: its best fighting craft, what goes with it, and its health. A new character after its first hours
     is about .55, a grandmaster 1. skill: name -> 0 to 100 */
  WB.might = (skill, maxHp) => { const best = l => Math.max(...l.map(k => skill(k) || 0)); return clamp((best(WB.CRAFTS) * .5 + best(WB.AIDS) * .3) / 100 + clamp((maxHp - 50) / 50, 0, 1) * .2, 0, 1); };
  WB.CRAFTS = ['swordsmanship', 'macefighting', 'fencing', 'archery', 'wrestling', 'magery', 'animaltaming', 'musicianship'];
  WB.AIDS = ['tactics', 'evaluatingintelligence', 'animallore', 'provocation', 'enticement', 'peacemaking'];
  /* the band's own strength, 0 to 1 in tenths, from the mean might of those who fight it: 1 is the creatures as they are in the wild */
  WB.levelFor = might => Math.round(clamp((might - WB.CFG.weak) / (WB.CFG.strong - WB.CFG.weak), 0, 1) * 10) / 10;
  /* a creature's numbers at that strength; the kind itself is not touched */
  WB.eased = (d, lvl) => {
    if (lvl >= 1) return d; const E = WB.CFG.ease, k = r => r + (1 - r) * lvl, less = n => Math.round(n * (1 - lvl)), o = Object.assign({}, d, { hp: Math.max(1, Math.round(d.hp * k(E.hp))), atk: (d.atk || 40) - less(E.atk), def: (d.def || 40) - less(E.def), dmg: d.dmg.map(v => Math.max(1, Math.round(v * k(E.dmg)))) });
    if (d.armor) o.armor = Math.round(d.armor * k(E.hp)); return o;
  };
  WB.pick = (band, u) => { let n = 0; for (const r of band.ranks) n += r[1]; let v = u * n; for (const [t, w] of band.ranks) { v -= w; if (v < 0) return t; } return band.ranks[0][0]; };
  /* where the i-th raider stands round the banner: a loose spiral, so a small band stands close and a large one wide */
  WB.post = i => { const [a, b] = WB.CFG.ring, r = a + (b - a) * Math.sqrt((i + .5) / WB.CFG.alive[2]), t = i * 2.39996; return [Math.cos(t) * r, Math.sin(t) * r]; };
  /* mulberry32: a share rolls the same whenever it is paid */
  WB.dice = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- the words ---------- */
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  WB.cap = cap;
  const v = (b, one, many) => b.pl ? many : one;   // "the Kragmaw host is", "the Scalemire spears are" (WB.BANDS pl)
  WB.LINES = {
    muster: (b, t) => `${cap(b.n)} ${v(b, 'is', 'are')} mustering in the wilds and ${v(b, 'means', 'mean')} to march on ${t}! It is marked on your map. Gather who you can.`,
    march: (b, t) => `${cap(b.n)} ${v(b, 'is', 'are')} on the march towards ${t}!`,
    stand: (b, t) => `${cap(b.n)} ${v(b, 'has', 'have')} camped before ${t}. ${v(b, 'It', 'They')} will not stay long.`,
    half: b => `Half of ${b.n} ${v(b, 'is', 'are')} down.`,
    chief: (b, c) => `The ranks are broken! ${c} comes out to fight. Bring the chief down!`,
    won: (b, c) => `${c} has fallen and ${b.n} ${v(b, 'is', 'are')} broken! The hoard is shared among all who fought.`,
    left: (b, t) => `${cap(b.n)} ${v(b, 'has', 'have')} had enough of waiting and ${v(b, 'goes', 'go')} home from ${t}, unbeaten.`,
    share: (b, what) => `Your share of the hoard of ${b.n} is in your bank: ${what}.`,
    small: b => `You did too little against ${b.n} for a share of the hoard.` };
  /* a crier's call while it is abroad (server world.ts advert), k: the call's number */
  WB.cry = (path, ph, k) => {
    const b = WB.BANDS[path.band], t = WB.townName(path.town);
    if (ph === 'muster') return [`To arms! ${cap(b.n)} ${v(b, 'musters', 'muster')} out of ${b.from} against ${t}!`, `Every blade is wanted! ${cap(b.n)} ${v(b, 'means', 'mean')} to march on ${t}!`][k & 1];
    if (ph === 'march') return `To arms! ${cap(b.n)} ${v(b, 'marches', 'march')} on ${t}! Break ${v(b, 'it', 'them')} on the road!`;
    if (ph === 'stand') return `${cap(b.n)} ${v(b, 'is', 'are')} camped before ${t}! Who will drive ${v(b, 'it', 'them')} off?`;
    return null;
  };
  WB.PHASES = ['muster', 'march', 'stand', 'won', 'left'];
  /* what the server tells the game: { k: 'warband', ph, path, at, fallen, need, chief, left, msg? }. chief: null while the ranks hold, else its health left, 0 to 1 */
  WB.viewOk = v => !!v && WB.PHASES.includes(v.ph) && !!WB.pathById(v.path) && [v.at, v.fallen, v.need, v.left].every(Number.isFinite) && (v.chief === null || Number.isFinite(v.chief));
  return WB;
});
