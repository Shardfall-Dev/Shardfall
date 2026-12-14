/* Shardfall weather (SF_WEATHER, UOR-9a): rain, storms with thunder and lightning, fog, and now and then snow in the cold north.
   One pure file shared by the game (build.sh puts it into the page) and the server (the authority online, which uses it for the few
   rules weather touches). No DOM, no clock or dice of its own: the caller gives the time and the place.
   Design (docs/design/WEATHER_AND_DEEP_SEA.md):
     · Weather is regional and seeded. The world is cut into CELL-tile cells (the cut is warped a little so borders are not straight
       lines); each cell draws its kind for each front (FRONT_MS of real time) from a hash of the cell and the front's number, weighted
       by the cell's climate. The same time and place give the same weather on every page and on the server, so everyone online sees
       the same sky without the server sending it (it sends its wall clock in the welcome, so a page with a wrong clock still agrees).
     · Climates: the cold north (snow there now and then, outside the Hearthwake window's town snow too), the Saltmarsh (fog), the
       warm south (drier), the temperate middle.
     · A front fades in and out over FADE_MS unless the next or previous front is the same kind, so nothing pops.
     · Storms throw lightning: per cell, per LIGHTNING_MS slot, a strike or none from the same hash, so everyone in a storm sees the same
       flash at the same moment and hears its thunder after it.
     · Dungeon levels and upper floors (sealed pockets) have no weather: the caller does not ask there.
   Rules weather touches (small on purpose, owner: atmosphere first, no harsh penalties): a storm raises the deep-sea serpent chance
   and washes up more bottled letters (shared/deepsea.js), and rain puts out campfires (SBX-13, below). Nothing else changes: no
   damage, no slowing, no sight limit. */
(function (root, factory) {
  const W = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = W; else root.SF_WEATHER = W;
})(this, function () {
  'use strict';
  const VERSION = '1';
  const FRONT_MS = 15 * 60 * 1000;      // a front lasts a quarter of an hour of real time
  const FADE_MS = 90 * 1000;            // and fades in and out over a minute and a half
  const LIGHTNING_MS = 12 * 1000;       // one possible strike per cell in every twelve seconds of a storm
  const CELL = 240;                     // tiles per weather cell
  const KINDS = ['clear', 'cloud', 'rain', 'storm', 'fog', 'snow'];
  /* weights per climate, in KINDS order */
  const CLIMATE = {
    temperate: [42, 22, 20, 6, 10, 0],
    north:     [34, 22, 10, 6, 8, 20],
    marsh:     [30, 18, 20, 6, 26, 0],
    south:     [58, 20, 12, 5, 5, 0]
  };
  const SALT = 0x5ea7e3;

  /* a 32-bit integer hash of three integers, as a number in [0, 1) */
  function hash3(a, b, c) {
    let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1) ^ SALT) | 0;
    h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  /* which climate a tile lies in (y grows southwards on the world grid; the Saltmarsh is the slice at the origin) */
  function climateAt(x, y) {
    if (y < 330) return 'north';
    if (x < 600 && y < 600) return 'marsh';
    if (y > 1100) return 'south';
    return 'temperate';
  }
  /* the cell a tile belongs to (the cut is warped by a few tens of tiles so borders wander) */
  function cellOf(x, y) {
    const wx = x + 36 * Math.sin(y / 83), wy = y + 36 * Math.sin(x / 97);
    return [Math.floor(wx / CELL), Math.floor(wy / CELL)];
  }
  function kindOf(cx, cy, n, climate) {
    const w = CLIMATE[climate] || CLIMATE.temperate, tot = w.reduce((a, b) => a + b, 0);
    let r = hash3(cx, cy, n) * tot;
    for (let i = 0; i < KINDS.length; i++) { r -= w[i]; if (r < 0) return KINDS[i]; }
    return 'clear';
  }
  /* at(ms, x, y): the weather at real time ms (Date.now() on the page, corrected by the server's clock online) and tile x, y.
     → { kind, i (0..1 how strong, fades included), wind (-1..1, the slant of rain and snow), climate, front, cell: [cx, cy], next } */
  function at(ms, x, y) {
    const climate = climateAt(x, y), c = cellOf(x, y), n = Math.floor(ms / FRONT_MS), t = ms - n * FRONT_MS;
    const kind = kindOf(c[0], c[1], n, climate), prev = kindOf(c[0], c[1], n - 1, climate), next = kindOf(c[0], c[1], n + 1, climate);
    let i = kind === 'clear' ? 0 : .45 + .55 * hash3(c[0] + 7, c[1] - 3, n);
    if (kind !== prev && t < FADE_MS) i *= t / FADE_MS;
    if (kind !== next && t > FRONT_MS - FADE_MS) i *= (FRONT_MS - t) / FADE_MS;
    const wind = (hash3(c[0] - 11, c[1] + 5, n) * 2 - 1) * (kind === 'storm' ? 1 : .5);
    return { kind, i: Math.max(0, Math.min(1, i)), wind, climate, front: n, cell: c, next };
  }
  /* the most recent lightning strike over tile x, y: how many ms ago (0 ≤ age < 2 slots), or -1 for none. Only in a storm. */
  function lightning(ms, x, y) {
    const w = at(ms, x, y); if (w.kind !== 'storm' || w.i < .2) return -1;
    const c = w.cell, s = Math.floor(ms / LIGHTNING_MS);
    for (const k of [s, s - 1]) {
      if (hash3(c[0] * 31 + k, c[1] * 17, 991) >= .3 + .4 * w.i) continue;
      const when = k * LIGHTNING_MS + Math.floor(hash3(c[0], c[1] + k, 4242) * LIGHTNING_MS);
      if (when <= ms) return ms - when;
    }
    return -1;
  }
  /* the rules weather touches (shared/deepsea.js asks these) */
  const stormy = w => !!w && w.kind === 'storm' && w.i >= .3;
  const wet = w => !!w && (w.kind === 'rain' || w.kind === 'storm') && w.i >= .3;
  /* SBX-13, rain on campfires (the same rule offline, src/game.js campTick / lightKindling, and online, server World.campStep /
     lightKindling): kindling will not catch on a tile where it is wet (rain or a storm, wet() above), and a burning campfire that
     the rain reaches goes out after DOUSE_S seconds of it (a passing shower that fades within that time spares it). Fog, cloud and
     snow do nothing to a fire. Sealed pockets (dungeon levels, upper floors) have no weather: the caller does not ask there. */
  const DOUSE_S = 20;
  const TOO_WET = 'The rain soaks your kindling: it will not catch. Wait for the rain to pass.';
  const DOUSED = 'The rain puts out your campfire.';
  /* one step of a fire's rain clock: wetSince is when the rain first reached it (or null), now the time in seconds.
     → { wetSince, out } with out true once the fire has stood DOUSE_S seconds in the rain */
  function douseStep(w, wetSince, now) {
    if (!wet(w)) return { wetSince: null, out: false };
    const since = wetSince == null ? now : wetSince;
    return { wetSince: since, out: now - since >= DOUSE_S };
  }
  /* what a person standing in it would call it */
  function describe(w) {
    if (!w || w.kind === 'clear' || w.i < .15) return 'Clear skies';
    const strong = w.i > .75;
    return { cloud: strong ? 'Overcast' : 'Cloudy', rain: strong ? 'Heavy rain' : 'Light rain', storm: 'Storm', fog: strong ? 'Thick fog' : 'Mist', snow: strong ? 'Snowfall' : 'Light snow' }[w.kind] || 'Clear skies';
  }
  /* a check for tests and the GM: the share of each kind over many fronts in one cell of a climate */
  function census(climate, fronts) {
    const out = {}; for (const k of KINDS) out[k] = 0;
    for (let n = 0; n < fronts; n++) out[kindOf(3, 2, n, climate)]++;
    return out;
  }
  return { VERSION, FRONT_MS, FADE_MS, LIGHTNING_MS, CELL, KINDS, CLIMATE, hash3, climateAt, cellOf, at, lightning, stormy, wet, describe, census, DOUSE_S, TOO_WET, DOUSED, douseStep };
});
