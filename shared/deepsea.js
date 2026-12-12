/* Shardfall deep-sea fishing (SF_DEEPSEA, UOR-6d): deep water, its fish, bottled letters that point to a wreck, sunken chests and
   the serpent that sometimes takes the line. One pure file shared by the game (build.sh puts it into the page) and the server (the
   authority online: server/src/world/gather.ts). No DOM, no clock or dice of its own; the caller gives tiles, time and a stream.
   Era: fishing from a boat in deep water surfaced sea serpents and messages in bottles that led to sunken treasure. Ours keeps that
   loop under our own names (docs/design/WEATHER_AND_DEEP_SEA.md):
     · Deep water is a water tile with no land within DEEP_R tiles (a 9 × 9 square of open sea). It is fished like any water (a rod,
       8 m of reach, Fishing checked) but at the third grade's difficulty, so it teaches higher Fishing. Player ships (UOR-6) carry an
       angler over it; until then the headlands, pier ends and ferries reach it.
     · A good cast in deep water lands a deep-sea fish (FISH, by weight; better anglers pull up the eel and the silverjack more often),
       now and then a crownscale (RARE, Fishing 70+), a bottled letter (BOTTLE, Fishing 40+; more in a storm) or, from Fishing 50 and
       outside town ground, a serpent that takes the line and comes ashore after the angler (SERPENT; twice as likely in a storm).
     · A bottled letter (item 'sosnote' { level, seed, tx, ty }) names a wreck in deep water within reach of a shore (wreckSpot, from
       the letter's own seed). Reading it pins the spot. Fishing deep water within WRECK_R tiles of it may haul up the wreck's chest
       (WRECK chance per good cast): a locked treasure chest of the letter's level comes ashore at the angler's feet (the treasure map
       system's chest: its trap, its loot, a level-3+ wreck brings its serpent), and the letter is spent.
   The letter's level follows the angler's Fishing (letterLevel), as the era's did. */
(function (root, factory) {
  const D = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.SF_DEEPSEA = D;
})(this, function () {
  'use strict';
  const VERSION = '1';
  const DEEP_R = 4;             // no land within 4 tiles
  const TIER = 2;               // deep casts use SF.NODE_TIER_DIFF[2]
  const WRECK_R = 6;            // a letter's wreck is fished within 6 tiles of its spot
  const SHORE_R = 7;            // a wreck lies within 7 tiles of ground an angler can stand on (the rod reaches 8)
  const SERPENT = { chance: .02, storm: 2, min: 50, type: 'giant_serpent' };
  const BOTTLE = { chance: .02, storm: .01, min: 40 };
  const RARE = { chance: .01, min: 70, id: 'crownscale' };
  const WRECK = { base: .2, perSkill: .002 };   // 20 % + 0.2 % per point of Fishing, per good cast near the spot
  const FISH = [['seacod', 50, 0], ['silverjack', 30, 40], ['blackeel', 20, 60]];   // id, weight, Fishing from which it bites at full weight
  const GUARDS = ['giant_serpent'];             // what may rise with a wreck (level 3 and up) or take a line (spawners tm:<type> online)
  const ITEMS = ['seacod', 'silverjack', 'blackeel', 'crownscale', 'sosnote'];
  const KEEP_OUT = [[2100 - 14, 12 - 14, 2600 + 14, 120 + 14]];   // src/storeys.js STOREY_SEA (the upper floors' pockets) and a margin: no wreck there
  const POCKET_MARGIN = 14;                                         // nor within 14 tiles of a dungeon level's box
  /* is tile x, y in or beside a sealed pocket (pockets: [x0, y0, size][], the dungeon levels) */
  function nearPocket(pockets, x, y) {
    for (const k of KEEP_OUT) if (x >= k[0] && y >= k[1] && x <= k[2] && y <= k[3]) return true;
    for (const p of pockets || []) if (x >= p[0] - POCKET_MARGIN && y >= p[1] - POCKET_MARGIN && x < p[0] + p[2] + POCKET_MARGIN && y < p[1] + p[2] + POCKET_MARGIN) return true;
    return false;
  }

  /* deep(tileAt, water, x, y): is tile x, y deep water */
  function deep(tileAt, water, x, y) {
    x = Math.floor(x); y = Math.floor(y);
    for (let dy = -DEEP_R; dy <= DEEP_R; dy++) for (let dx = -DEEP_R; dx <= DEEP_R; dx++) if (tileAt(x + dx, y + dy) !== water) return false;
    return true;
  }
  /* the letter's level from the angler's Fishing (1-4; 5 only to a grandmaster, half the time) */
  function letterLevel(skill, rng) {
    let l = 1 + (skill >= 60 ? 1 : 0) + (skill >= 75 ? 1 : 0) + (skill >= 90 ? 1 : 0);
    if (skill >= 99.9 && rng() < .5) l = 5;
    return l;
  }
  /* which deep-sea fish: better anglers find the eel and the silverjack more often */
  function fishOf(skill, rng) {
    const w = FISH.map(([id, wt, from]) => [id, skill >= from ? wt : wt * .25]), tot = w.reduce((a, b) => a + b[1], 0);
    let r = rng() * tot; for (const [id, wt] of w) { r -= wt; if (r < 0) return id; }
    return FISH[0][0];
  }
  /* roll(rng, o) after a good cast in deep water. o: { skill, storm (bool), town (the angler stands on protected ground), near (a
     readable letter whose wreck lies within WRECK_R of the cast) }
     → { k: 'wreck' } | { k: 'serpent', type } | { k: 'bottle', level } | { k: 'rare', id } | { k: 'fish', id } */
  function roll(rng, o) {
    const s = +o.skill || 0, storm = !!o.storm;
    if (o.near && rng() < WRECK.base + WRECK.perSkill * s) return { k: 'wreck' };
    if (s >= SERPENT.min && !o.town && rng() < SERPENT.chance * (storm ? SERPENT.storm : 1)) return { k: 'serpent', type: SERPENT.type };
    if (s >= BOTTLE.min && rng() < BOTTLE.chance + (storm ? BOTTLE.storm : 0)) return { k: 'bottle', level: letterLevel(s, rng) };
    if (s >= RARE.min && rng() < RARE.chance) return { k: 'rare', id: RARE.id };
    return { k: 'fish', id: fishOf(s, rng) };
  }
  /* mulberry32: a letter's own stream, so its wreck is decided by its seed (the same as treasure maps) */
  function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* wreckSpot(seed, w): where a letter's wreck lies. w: { W, H, tileAt, water, stand(x, y) (an angler may stand on this tile, not
     town ground), bad(x, y) (a sealed pocket: dungeon level, upper floors) }. Deep water with standable shore within SHORE_R, so it
     can be fished from land as well as from a ship. Null when none is found in the tries (the caller rolls a new seed). */
  function wreckSpot(seed, w) {
    const rng = mulberry(seed);
    for (let k = 0; k < 6000; k++) {
      const x = Math.floor(rng() * w.W), y = Math.floor(rng() * w.H);
      if (w.tileAt(x, y) !== w.water || (w.bad && w.bad(x, y)) || !deep(w.tileAt, w.water, x, y)) continue;
      if (shoreNear(w, x, y)) return { x, y };
    }
    return null;
  }
  function shoreNear(w, x, y) {
    for (let r = DEEP_R + 1; r <= SHORE_R; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || Math.hypot(dx, dy) > SHORE_R + .5) continue;
      const tx = x + dx, ty = y + dy; if (w.tileAt(tx, ty) !== w.water && w.stand(tx, ty) && !(w.bad && w.bad(tx, ty))) return true;
    }
    return false;
  }
  /* a new letter's fields (the caller makes the item: SF.newItem('sosnote', 1, fields)) */
  function newLetter(level, rng, spot) {
    for (let k = 0; k < 4; k++) { const seed = Math.floor(rng() * 1e9), at = spot(seed); if (at) return { level, seed, tx: at.x, ty: at.y }; }
    return null;
  }
  /* is item it a letter whose wreck lies within WRECK_R of the cast tile x, y */
  const letterNear = (it, x, y) => !!it && it.id === 'sosnote' && Number.isInteger(it.tx) && Number.isInteger(it.ty) && Math.hypot(it.tx - x, it.ty - y) <= WRECK_R;
  const letterIn = (items, x, y) => (items || []).find(it => letterNear(it, x, y)) || null;
  const levelOf = it => (it && Number.isInteger(it.level) && it.level >= 1 && it.level <= 5 ? it.level : 1);
  /* what a letter says when read (the same words offline and online) */
  function letterText(it) {
    const lines = ['…the hold is breached and she is going down. Whoever finds this, we lie in deep water at', 'To any who read this: our ship struck in the dark and sank. Her chest lies in deep water at',
      'Mother, if this reaches you, the storm took us. The strongbox went down with her at', 'Last words of the crew: we could not save the cargo. It lies beneath the waves at'];
    return `${lines[(it.seed >>> 0) % lines.length]} ${it.tx}, ${it.ty}.`;
  }
  const LINES = {
    deep: 'You cast into deep water.',
    fish: n => `You land a ${n}.`,
    rare: 'A huge crownscale fights the line and you land it! Fishmongers pay well for a fish like that.',
    bottle: 'You pull up a bottle with a letter inside.',
    serpent: 'Something huge takes the line and drags it under. A serpent rises from the deep!',
    serpentTown: 'A long shape passes under your line and is gone.',
    wreck: 'The line snags on something heavy. You haul a barnacled chest up from the wreck!',
    wreckLost: 'You feel the wreck\'s chest on the line, but there is no ground beside you to haul it onto.'
  };
  return { VERSION, DEEP_R, TIER, WRECK_R, SHORE_R, SERPENT, BOTTLE, RARE, WRECK, FISH, GUARDS, ITEMS, KEEP_OUT, POCKET_MARGIN, nearPocket, deep, letterLevel, fishOf, roll, mulberry, wreckSpot, newLetter, letterNear, letterIn, levelOf, letterText, LINES };
});
