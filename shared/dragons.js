/* Dragons (SF_DRAGONS, owner Asmax 2026-12-23: "Do dragons but we do them prelaunch"; design docs/design/DRAGONS.md).
   Three breeds, each round lairs of its own in the far wilds: the moor drake (one strong player's fight, no breath), the cinder
   dragon (fire, three or four players) and the rime dragon (frost, four or five players). One table and one set of pure rules for the game
   (src/dragons.js, src/ecology.js) and the server (server/src/world/creatures.ts, world.ts). Pure: no DOM, no network, no clock or
   dice of its own.
   The switch: the species always exist, so a tame dragon is never lost from a save; only the wild ones' spawners are switched. They are OFF
   until the real art is in: DRAGONS=on on the server, ?dragons=on in the offline game.
   Taming minimums (official uo.com), diets and control slots are in src/skills.js (SK.TAME_MIN, SK.DIET, SK.PET_SLOTS), where every
   other animal's are; tests/server/unit/dragons.test.ts keeps the two in step. */
(function (root, factory) {
  const D = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.SF_DRAGONS = D;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* mon: the creature's numbers as MON has them (dmg is what lands before armour: the creature-damage doubling is already in it) ·
     eco: its nature (src/ecology.js ECO) · bite: how often a failed taming angers it · tint: the paint its body wears
     mon.tamed: what a tame one fights with instead (SK.petBase): it bites softer than a wild one, so that fully trained it stays inside
     the pet balance (docs/combat/PET_BALANCE.md). Breath counts inside those limits.
     mon.breath: dmg is the roll at full health; a character takes half of it (as of every creature's spell), a quarter when resisted. */
  const WILD = { f: 'dragons', hours: 'always', temper: 'territorial', social: 'solo', grp: [1, 1], cour: 1, agg: .8, int: .8, nv: 1, call: 0, flee: 0, sated: 900 };
  const BREEDS = {
    moor_drake: {
      tint: '#5d6b34', bite: .6,
      mon: { n: 'moor drake', size: 1.7, hp: 320, speed: 4.2, aggro: 9, leash: 20, reach: 1.6, atk: 82, def: 74, dmg: [38, 52], tele: .7, rec: 1.3, armor: 38, diff: 84, resist: 70,
        loot: { gold: [90, 180] }, skin: { hide_horned: [4, 6], meat: [4, 6], bone: [1, 2] },
        tamed: { hp: 250, dmg: [31, 42], atk: 74, def: 66, rec: 1.4 } },
      eco: Object.assign({}, WILD, { hear: 9, terr: 12, pur: 24, resp: 4050 }),
    },
    cinder_dragon: {
      tint: '#7a1f16', bite: .7, flies: true,
      mon: { n: 'cinder dragon', size: 2.5, hp: 700, speed: 4.4, aggro: 11, leash: 22, reach: 2.4, atk: 92, def: 84, dmg: [56, 76], tele: .9, rec: 1.5, armor: 60, diff: 96, resist: 88,
        breath: { dmg: [72, 88], el: 'fire' }, loot: { gold: [400, 700] }, skin: { dragonscale: [6, 9], hide_dragon: [2, 3], meat: [8, 12], bone: [2, 4] },
        tamed: { hp: 350, dmg: [32, 44], atk: 78, def: 68, rec: 1.8, breath: { dmg: [34, 42], el: 'fire' } } },
      eco: Object.assign({}, WILD, { hear: 11, terr: 9, pur: 26, resp: 4050 }),
    },
    rime_dragon: {
      tint: '#b9cfdc', bite: .7, flies: true,
      mon: { n: 'rime dragon', size: 2.6, hp: 760, speed: 4.3, aggro: 11, leash: 22, reach: 2.4, atk: 94, def: 86, dmg: [60, 82], tele: .95, rec: 1.5, armor: 62, diff: 98, resist: 92,
        breath: { dmg: [72, 88], el: 'frost' }, loot: { gold: [400, 700] }, skin: { dragonscale: [6, 9], hide_dragon: [2, 3], meat: [8, 12], bone: [2, 4] },
        tamed: { hp: 370, dmg: [32, 44], atk: 78, def: 69, rec: 1.8, breath: { dmg: [34, 42], el: 'frost' } } },
      eco: Object.assign({}, WILD, { hear: 11, terr: 9, pur: 26, resp: 4050 }),
    },
  };
  const types = () => Object.keys(BREEDS);
  const is = type => Object.prototype.hasOwnProperty.call(BREEDS, type);

  /* the lairs: free ground in the far wilds, clear of roads, towns, starter grounds, named camps and altars (checked by
     tests/server/unit/dragons.test.ts against the exported world) */
  const LAIRS = [
    ['moor_drake', 884, 1448], ['moor_drake', 856, 1400], ['moor_drake', 836, 1364], ['moor_drake', 996, 1428], ['moor_drake', 1036, 1380], ['moor_drake', 1020, 1336],
    ['cinder_dragon', 1995, 1256], ['cinder_dragon', 2027, 1148], ['cinder_dragon', 2111, 1236],
    ['rime_dragon', 1850, 250], ['rime_dragon', 1938, 298],
  ].map(([type, x, y], i) => ({ key: 'drg:' + i, type, x: x + .5, y: y + .5 }));
  const LAIR = { r: 4, back: [2700, 5400], keep: 14 };   // how far from the lair's middle it comes into the world; seconds until the next one, different each time; no house within keep m
  const spawners = () => LAIRS.map(l => ({ key: l.key, type: l.type, x: l.x, y: l.y, r: LAIR.r, max: 1, back: LAIR.back.slice() }));
  const lairNear = (x, y, r) => LAIRS.some(l => Math.hypot(l.x - x, l.y - y) < r);

  /* ---------- breath: a cone, shown for tele seconds before it comes; where it points is fixed when it starts ---------- */
  const BREATH = { len: 8, half: .42, tele: 1, every: 10, first: 3, circle: 6, floor: .1 };   // m, radians either side, s; first: never this soon into a fight; circle: what Resisting Spells rolls against
  const inCone = (ox, oy, dx, dy, x, y) => {
    const vx = x - ox, vy = y - oy, l = Math.hypot(vx, vy); if (l > BREATH.len) return false; if (l < .3) return true;
    const a = Math.hypot(dx, dy) || 1; return (vx * dx + vy * dy) / (l * a) >= Math.cos(BREATH.half);
  };
  /* its strength falls with its health, never below a tenth */
  const breathDmg = (dmg, hp, max) => { const k = Math.max(BREATH.floor, Math.min(1, hp / Math.max(1, max))); return [Math.max(1, Math.round(dmg[0] * k)), Math.max(1, Math.round(dmg[1] * k))]; };

  /* ---------- flight, for show: a wild adult circles over its lair while nobody is about ---------- */
  const FLIGHT = { near: 16, landing: 2, quiet: 60, r: 7, h: 9, turn: 14 };   // m at which it comes down (beyond every weapon and spell, near enough to be seen in the air first), s it takes, s of peace before it goes up again; the circle's radius (m), height (m) and seconds a turn
  /* where it is drawn: t seconds since any fixed moment, k how far up it is (0 on the ground, 1 circling). dx, dy, h in metres; fx, fy the way it faces */
  const circle = (t, k) => { const a = t / FLIGHT.turn * Math.PI * 2, r = FLIGHT.r * k; return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, h: FLIGHT.h * k, fx: -Math.sin(a), fy: Math.cos(a) }; };

  return { BREEDS, LAIRS, LAIR, BREATH, FLIGHT, types, is, spawners, lairNear, inCone, breathDmg, circle };
});
