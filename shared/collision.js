/* Shardfall world collision — the walkable-ground rules of src/game.js canStand / moveBy as a pure module, so the game server
   and the online client (prediction) move characters by exactly the same rules. UMD: CommonJS in node, SF_COLLISION in the
   browser (build.sh puts it into the game). No DOM, no timers, no randomness.
   The world it works on is the game's own: the server loads it from server/data/world-*.bin, which tools/export-world.py
   exports from the built game; the online client builds it from the live map. tools/export-world.py also checks, on many
   thousands of points, that canStand here answers exactly as the game's canStand does (with every door open).
   Rules (game.js v0.36, players): a 0.26-tile body; blocked by wall / prop rectangles (ECOL) the body overlaps; by a blocking
   tile (BLK) under any body corner unless the tile is "soft" (trees, rock faces, reeds: only their trunk or boulder blocks);
   and by a soft tile's trunk square (half-size SOFT[t]) within reach. Doors are open and magic fields absent in a fresh world.
   Stairs (MP-05-01): the world also carries the game's stair links (src/game.js STAIRS: dungeon stairs between the surface and
   the LEVELS pockets, and house stairs to the upper floors of src/storeys.js), [x, y, toX, toY, kind] with kind 0 a dungeon
   stair and 1 a house stair. They are part of the world's hash, so a client and a server that disagree on a stair never meet.
   Doors (MP-05-01b): the world also carries every kit doorway of the game (src/game.js DOORS, in that order) as
   [x, y, axis, x0, y0, x1, y1]: the tile edge it stands on, 0 for a door in an X wall and 1 in a Z wall, and the collider its
   closed leaf adds (game.js regDoor). Their places are part of the hash; whether each is open is not: that is live state
   (world.shut, one byte per door, 1 = closed), set by setDoor. A fresh world has every door open, as the game starts. A closed
   door blocks canStand exactly as game.js colBlocked does, for characters and creatures alike.
   Fields (MP-05-06b): the solid magic fields standing in a realm (Wall of Stone, Wall of Aether) are live state too (world.fld:
   tile key → 1 blocks walking, 2 blocks walking and sight), set by setFields; as game.js canStand (fieldBlocks), a body is
   refused when its centre's tile holds one. Never in the hash.
   Wades (MP-05-09g): ground that slows whoever walks through it (Wyrmhold's blood channels, src/wyrmhold.js WHS.channels) as
   half-open boxes [x0, y0, x1, y1], set by setWades from server/data/resources.json `wades`; shared/movement.js reads wadeAt.
   They never block anything and are not in the hash.
   Houses (MP-08h-02, docs/design/HOUSING.md): the player houses standing in a realm are live state too (world.hcol: tile key → the
   wall rectangles touching it, as ecol; world.hin: tile key → 1 on every floor tile), set by setHouses from shared/housing.js walls.
   Their walls block canStand as the town kit's do; the floor keeps out the wild (houseAt, for creatures). Never in the hash.
   Ships (UOR-6 step 2, docs/design/SHIPS.md §6): a ship's deck is ground only for those aboard. aboard(world, deck) is a view of
   the world for one body standing on a ship: deck(x, y) (shared/ships.js deckOk on that ship, as it lies now) is the whole of
   where it may stand, so it walks the deck and never steps off the rails (the plank is the way off). Everyone else is never
   aboard: a hull lies only on deep water, which no one else may stand on anyway. Live state, never in the hash. */
(function (root, factory) {
  const C = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.SF_COLLISION = C;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const C = {};
  C.FORMAT = 1;
  C.BODY = 0.26;     // the game's player radius (canStand)
  C.WATER = 2;       // T.WA: outside the map is water (tAt)

  /* makeWorld({ W, H, tiles, blk, soft, rects, stairs, doors }) → a world. rects: [[x0, y0, x1, y1], …] bucketed per tile exactly as addCol does;
     stairs: [[x, y, toX, toY, kind], …], the first link on a tile wins (game.js STAIRS.find) */
  C.makeWorld = function (o) {
    if (!(o.tiles instanceof Uint8Array) || o.tiles.length !== o.W * o.H) throw new Error('tiles must be a Uint8Array of W×H');
    const blk = new Uint8Array(64), soft = new Float32Array(64);
    for (let i = 0; i < 64; i++) { blk[i] = o.blk[i] ? 1 : 0; soft[i] = o.soft[i] || 0; }
    const ecol = new Map(), W = o.W;
    for (const r of o.rects) {
      for (let y = Math.floor(r[1] - .5); y <= Math.floor(r[3] + .5); y++) for (let x = Math.floor(r[0] - .5); x <= Math.floor(r[2] + .5); x++) {
        const k = y * W + x; let a = ecol.get(k); if (!a) ecol.set(k, a = []); a.push(r);
      }
    }
    const stairs = [], stairK = new Map();
    for (const a of o.stairs || []) {
      const r = [a[0], a[1], a[2], a[3], a[4] ? 1 : 0];
      if (![0, 1, 2, 3].every(j => Number.isFinite(r[j])) || !Number.isInteger(r[0]) || !Number.isInteger(r[1])) throw new Error('a stair must be [x, y, toX, toY, kind] with a whole tile x, y');
      const k = r[1] * W + r[0]; if (stairK.has(k)) continue;
      stairs.push(r); stairK.set(k, r);
    }
    const doors = [], doorK = new Map();
    for (const a of o.doors || []) {
      const d = [a[0], a[1], a[2] ? 1 : 0, a[3], a[4], a[5], a[6]];
      if (![0, 1, 3, 4, 5, 6].every(j => Number.isFinite(d[j])) || !(d[5] > d[3] && d[6] > d[4])) throw new Error('a door must be [x, y, axis, x0, y0, x1, y1] with a collider');
      const i = doors.length; doors.push(d);
      for (let y = Math.floor(d[4] - .5); y <= Math.floor(d[6] + .5); y++) for (let x = Math.floor(d[3] - .5); x <= Math.floor(d[5] + .5); x++) {
        const k = y * W + x; let l = doorK.get(k); if (!l) doorK.set(k, l = []); l.push(i);
      }
    }
    const sight = [], scol = new Map(), smask = new Uint8Array(o.sight && o.sight.length ? W * o.H : 0);   // O-01 (PL-05, 2026-12-17): the town kit's walls and corners stop sight as they stop walking
    for (const i of o.sight || []) { const r = o.rects[i]; if (!Number.isInteger(i) || !r) continue; sight.push(i); C.bucket(scol, W, r, smask); }
    return { W: o.W, H: o.H, tiles: o.tiles, blk, soft, rects: o.rects, ecol, stairs, stairK, doors, doorK, shut: new Uint8Array(doors.length), nShut: 0, doorBox: [], over: new Map(), sight, scol, smask, meta: o.meta || {} };
  };
  /* bucket(map, W, rect) — a rectangle into every tile key it may touch, with half a tile to spare (addCol's buckets) */
  C.bucket = function (m, W, r, mask) {
    for (let y = Math.floor(r[1] - .5); y <= Math.floor(r[3] + .5); y++) for (let x = Math.floor(r[0] - .5); x <= Math.floor(r[2] + .5); x++) { const k = y * W + x; let a = m.get(k); if (!a) m.set(k, a = []); a.push(r); if (mask && k >= 0 && k < mask.length) mask[k] = 1; }
  };
  /* SIGHT_WALL(id) — O-01: is a placed piece of this id a sight wall? Every kit wall (doorframes and windows too) and corner post;
     never a fence, a railing, a gate, a prop or a tree. The game (src/game.js place) and the export use this one rule. */
  C.SIGHT_WALL = id => /^(wall|corner)_/.test(String(id || ''));
  /* segBox(ax, ay, bx, by, r) — does the segment a→b meet the box r [x0, y0, x1, y1]? (a slab test) */
  C.segBox = function (ax, ay, bx, by, r) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
    for (const [p0, dd, lo, hi] of [[ax, dx, r[0], r[2]], [ay, dy, r[1], r[3]]]) {
      if (Math.abs(dd) < 1e-12) { if (p0 < lo || p0 > hi) return false; continue; }
      let u0 = (lo - p0) / dd, u1 = (hi - p0) / dd; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
      t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) return false;
    }
    return true;
  };
  /* sightCut(W, scol, shutAt, ax, ay, bx, by) — O-01: does the line a→b pass through a sight wall (scol: tile key → wall boxes,
     bucketed by bucket) or a shut door (shutAt(k): the closed leaves' boxes on tile k, or null)? The tiles along the line are
     visited every half tile (the buckets spare half a tile, so no wall the line crosses is missed) and each box met is tested
     exactly against the segment. One function for the game (src/game.js los) and the server (sightWall), so both see alike. */
  C.sightCut = function (W, scol, shutAt, ax, ay, bx, by, mask) {
    const anyWall = scol && scol.size; if (!anyWall && !shutAt) return false;
    const dx = bx - ax, dy = by - ay, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .5)); let seen = null, last = -1;
    for (let i = 0; i <= n; i++) {
      const k = Math.floor(ay + dy * i / n) * W + Math.floor(ax + dx * i / n); if (k === last) continue; last = k;
      if (mask && !shutAt && !mask[k]) continue;   // mask: one byte per tile, 1 where a wall is bucketed (the wild costs one array read a step)
      const a = anyWall ? scol.get(k) : null, d = shutAt ? shutAt(k) : null; if (!a && !d) continue;
      for (const l of [a, d]) if (l) for (const r of l) { if (seen && seen.has(r)) continue; (seen || (seen = new Set())).add(r); if (C.segBox(ax, ay, bx, by, r)) return true; }
    }
    return false;
  };
  /* sightWall(world, ax, ay, bx, by) — sightCut on an exported world: its town walls and the realm's shut doors */
  C.sightWall = function (w, ax, ay, bx, by) {
    const anyShut = (w.nShut || 0) > 0 && !!w.doorK;   // setDoor keeps the count, so an all-open realm pays nothing for doors
    return C.sightCut(w.W, w.scol, anyShut ? k => { const l = w.doorK.get(k); if (!l) return null; let o = null; for (const i of l) if (w.shut[i]) (o || (o = [])).push(w.doorBox[i] || (w.doorBox[i] = w.doors[i].slice(3, 7))); return o; } : null, ax, ay, bx, by, w.smask && w.smask.length ? w.smask : null);
  };
  /* view(world) — the same ground with its own door state (all open): one per realm on the server, so a door shut in one realm
     is open in another. Everything but shut is shared. */
  C.view = function (w) { return Object.assign({}, w, { shut: new Uint8Array(w.doors ? w.doors.length : 0), nShut: 0, over: new Map(), fld: new Map(), hcol: new Map(), hin: new Map() }); };
  /* setHouses(world, list) — MP-08h-02: the houses standing now, [{ walls: [[x0, y0, x1, y1], …], floor: [[x0, y0, x1, y1], …] }, …]
     (shared/housing.js walls and rects); replaces the last list. houseAt(world, x, y): does (x, y) stand on a house's floor? */
  C.setHouses = function (w, list) {
    const hcol = new Map(), hin = new Map(), W = w.W;
    for (const h of list || []) {
      for (const r of h.walls || []) { if (!Array.isArray(r) || r.length < 4 || !r.slice(0, 4).every(Number.isFinite)) continue;
        for (let y = Math.floor(r[1] - .5); y <= Math.floor(r[3] + .5); y++) for (let x = Math.floor(r[0] - .5); x <= Math.floor(r[2] + .5); x++) { const k = y * W + x; let a = hcol.get(k); if (!a) hcol.set(k, a = []); a.push(r); } }
      for (const r of h.floor || []) { if (!Array.isArray(r) || r.length < 4) continue; for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) hin.set(y * W + x, 1); }
    }
    w.hcol = hcol; w.hin = hin; return hin.size;
  };
  /* houseLeaf(world, rect, shut) — MP-08h-03: one house door's leaf in or out of the realm's house walls, without rebuilding every
     house (a door toggle stays cheap however many houses stand). The leaf is matched by its corners. */
  C.houseLeaf = function (w, r, shut) {
    if (!w.hcol || !Array.isArray(r) || r.length < 4) return;
    const same = q => q[0] === r[0] && q[1] === r[1] && q[2] === r[2] && q[3] === r[3];
    for (let y = Math.floor(r[1] - .5); y <= Math.floor(r[3] + .5); y++) for (let x = Math.floor(r[0] - .5); x <= Math.floor(r[2] + .5); x++) {
      const k = y * w.W + x; let a = w.hcol.get(k);
      if (shut) { if (!a) w.hcol.set(k, a = []); if (!a.some(same)) a.push(r.slice(0, 4)); }
      else if (a) { const b = a.filter(q => !same(q)); if (b.length) w.hcol.set(k, b); else w.hcol.delete(k); }
    }
  };
  C.houseAt = (w, x, y) => !!(w.hin && w.hin.size && w.hin.get(Math.floor(y) * w.W + Math.floor(x)));
  /* houseSight(world, ax, ay, bx, by) — does the line from a to b pass through a house wall? (sight stops at the walls as walking
     does; the open doorway lets it through). The walls met along the line are tested exactly against the segment. */
  C.houseSight = function (w, ax, ay, bx, by) {
    if (!w.hcol || !w.hcol.size) return false;
    const d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / .5)), seen = new Set(), dx = bx - ax, dy = by - ay;
    for (let i = 0; i <= n; i++) {
      const a = w.hcol.get(Math.floor(ay + dy * i / n) * w.W + Math.floor(ax + dx * i / n)); if (!a) continue;
      for (const r of a) { if (seen.has(r)) continue; seen.add(r); if (C.segBox(ax, ay, bx, by, r)) return true; }   // slab test of the segment against the wall's box
    }
    return false;
  };
  /* setFields(world, list) — MP-05-06b: the solid field segments standing now, [[x, y, sight], …] (sight 1: it blocks sight too,
     Wall of Stone); replaces the last list. fieldAt(world, x, y): 0 none, 1 blocks walking, 2 walking and sight. */
  C.setFields = function (w, list) {
    const m = new Map(); for (const f of list || []) { if (!Array.isArray(f) || !Number.isInteger(f[0]) || !Number.isInteger(f[1])) continue; const k = f[1] * w.W + f[0]; m.set(k, Math.max(m.get(k) || 0, f[2] ? 2 : 1)); }
    w.fld = m; return m.size;
  };
  /* aboard(world, deck) — UOR-6: the same world for one body aboard a ship: deck(x, y) → may it stand there (the ship's deck as it
     lies now). A light view (the world's own fields are read through it); made fresh for each step. */
  C.aboard = function (w, deck) { const v = Object.create(w); v.deck = deck; return v; };
  /* setWades(world, list) — MP-05-09g: the boxes [[x0, y0, x1, y1], …] that slow a wader; replaces the last list. Set on the
     ground before realm views are made (view shares it). wadeAt(world, x, y): does (x, y) stand in one? */
  C.setWades = function (w, list) {
    const out = []; for (const r of list || []) { if (!Array.isArray(r) || r.length < 4) continue; const b = r.slice(0, 4).map(Number); if (b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1]) out.push(b); }
    w.wade = out; return out.length;
  };
  C.wadeAt = function (w, x, y) { const l = w.wade; if (!l || !l.length) return false; for (const r of l) if (x >= r[0] && x < r[2] && y >= r[1] && y < r[3]) return true; return false; };
  C.fieldAt = (w, x, y) => w.fld && w.fld.size ? w.fld.get(Math.floor(y) * w.W + Math.floor(x)) || 0 : 0;
  /* setTile(world, x, y, t) — MP-05-09b: this world (a realm's view, or the client's prediction) stands on tile t at (x, y) in
     place of the ground's own: a sprung mimic leaves floor where its chest stood, a lever opens a false wall. t null puts the
     ground's own tile back. The ground itself (tiles) and its hash never change. */
  C.setTile = function (w, x, y, t) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= w.W || y >= w.H) return false;
    if (!w.over) w.over = new Map(); const k = y * w.W + x;
    if (t === null || t === undefined || t === w.tiles[k]) w.over.delete(k); else w.over.set(k, t); return true;
  };
  /* setDoor(world, i, open) — open or close door i; false if there is no such door */
  C.setDoor = function (w, i, open) { if (!w.doors || !Number.isInteger(i) || i < 0 || i >= w.doors.length) return false; const v = open ? 0 : 1; if (w.shut[i] !== v) w.nShut = (w.nShut || 0) + (v ? 1 : -1); w.shut[i] = v; return true; };
  C.doorOpen = (w, i) => !w.shut[i];
  /* doorMid(door) — the middle of the doorway (game.js doorMid): an X-wall door spans x..x+1 on its edge y, a Z-wall door y..y+1 on x */
  C.doorMid = d => d[2] ? [d[0], d[1] + .5] : [d[0] + .5, d[1]];
  /* inDoor(door, x, y, r) — does a body of radius r at (x, y) stand in the door's closed leaf? (game.js useDoor's check) */
  C.inDoor = (d, x, y, r) => x + r > d[3] && x - r < d[5] && y + r > d[4] && y - r < d[6];
  /* surface(stairs, boxes, x, y) — where a place in a sealed pocket (a dungeon level, an upper floor) lies in the world above: { x, y } of the
     stair's foot outside, and stair [x, y], the first stair to take from here; (x, y) itself and no stair when it is above ground. The
     pockets stand in empty sea, so a distance measured from inside one means nothing. stairs: [[x, y, toX, toY], …]; boxes: [[x0, y0, x1, y1], …].
     The fewest stairs win, then the nearest first stair. to { x, y } (optional): where you are bound; of several ways out the one that comes
     up nearest there wins (the Sunken Bell has one at Abeerdoom's harbour and one 900 m off, by Saltmarsh Quay). */
  C.surface = function (stairs, boxes, x, y, to) {
    const at = (px, py) => boxes.findIndex(b => px >= b[0] && px < b[2] && py >= b[1] && py < b[3]), here = at(x, y);
    if (here < 0) return { x, y, stair: null };
    const by = (px, py) => (p, q) => Math.hypot(p[0] + .5 - px, p[1] + .5 - py) - Math.hypot(q[0] + .5 - px, q[1] + .5 - py);
    const seen = new Set(), open = [[here, x, y, null]]; let best = null, bd = Infinity;
    while (open.length) { const [b, px, py, first] = open.shift(), on = stairs.filter(s => !seen.has(s) && at(s[0] + .5, s[1] + .5) === b).sort(by(px, py)), ups = on.filter(s => at(s[2], s[3]) < 0);
      for (const up of ups) { const o = { x: up[2], y: up[3], stair: first || [up[0], up[1]] }; if (!to) return o; const d = Math.hypot(up[2] - to.x, up[3] - to.y); if (d < bd) { bd = d; best = o; } }
      for (const s of on) { seen.add(s); if (at(s[2], s[3]) >= 0) open.push([at(s[2], s[3]), s[2], s[3], first || [s[0], s[1]]]); } }
    return best || { x, y, stair: null };
  };
  /* stairAt(world, x, y) — the stair link on the tile under (x, y), or null */
  C.stairAt = function (w, x, y) { return w.stairK && w.stairK.size ? w.stairK.get(Math.floor(y) * w.W + Math.floor(x)) || null : null; };

  C.tileAt = (w, x, y) => { if (x < 0 || y < 0 || x >= w.W || y >= w.H) return C.WATER; const k = y * w.W + x; if (w.over && w.over.size) { const t = w.over.get(k); if (t !== undefined) return t; } return w.tiles[k]; };

  /* tick cost (200 players): canStand is the server's most called function (every creature, walker and path search step), so the
     centre's tile key is worked out once and the tile reads skip the override map when it is empty. Same answers as before. */
  function tileIn(tiles, over, W, H, x, y) { if (x < 0 || y < 0 || x >= W || y >= H) return C.WATER; const k = y * W + x; if (over) { const t = over.get(k); if (t !== undefined) return t; } return tiles[k]; }   // C.tileAt, the override map looked up once per canStand
  function colBlocked(w, x, y, r, k) {
    const a = w.ecol.get(k);
    if (a) for (const c of a) if (x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return true;
    const ds = w.doorK && w.doorK.get(k);
    if (ds) for (const i of ds) { const d = w.doors[i]; if (w.shut[i] && x + r > d[3] && x - r < d[5] && y + r > d[4] && y - r < d[6]) return true; }
    const hs = w.hcol && w.hcol.size && w.hcol.get(k);   // MP-08h-02: a player house's walls
    if (hs) for (const c of hs) if (x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return true;
    return false;
  }
  /* canStand(world, x, y) — may a player's body stand here? (game.js canStand for kind 'player': closed doors block, no fields) */
  C.canStand = function (w, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (w.deck) return !!w.deck(x, y);   // UOR-6: aboard a ship, its deck is all the ground there is
    const r = C.BODY, fx = Math.floor(x), fy = Math.floor(y), W = w.W; if (colBlocked(w, x, y, r, fy * W + fx)) return false;
    if (w.fld && w.fld.size && w.fld.has(fy * W + fx)) return false;   // a solid field on the centre's tile (game.js fieldBlocks)
    const H = w.H, tiles = w.tiles, blk = w.blk, soft = w.soft, over = w.over && w.over.size ? w.over : null;
    for (let i = 0; i < 4; i++) { const ox = i & 1 ? r : -r, oy = i & 2 ? r : -r; const t = tileIn(tiles, over, W, H, Math.floor(x + ox), Math.floor(y + oy)); if (blk[t] && !soft[t]) return false; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const h = soft[tileIn(tiles, over, W, H, fx + dx, fy + dy)]; if (h && Math.abs(x - fx - dx - .5) < h + r && Math.abs(y - fy - dy - .5) < h + r) return false; }
    return true;
  };
  /* moveBy(world, pos, dx, dy) — the game's axis-separated slide: x first, then y. Mutates pos {x, y}; returns the distance moved. */
  C.moveBy = function (w, pos, dx, dy) {
    let moved = 0;
    if (dx && C.canStand(w, pos.x + dx, pos.y)) { pos.x += dx; moved += Math.abs(dx); }
    if (dy && C.canStand(w, pos.x, pos.y + dy)) { pos.y += dy; moved += Math.abs(dy); }
    return moved;
  };
  /* nearestStand(world, x, y) — the closest standable point on a spiral (the game's own recovery search on load) */
  C.nearestStand = function (w, x, y, maxR) {
    if (C.canStand(w, x, y)) return { x, y };
    for (let r = 1; r <= (maxR || 12); r++) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 8 * Math.PI) * r, py = y + Math.sin(a / 8 * Math.PI) * r; if (C.canStand(w, px, py)) return { x: px, y: py }; }
    return null;
  };

  /* hash(world) — FNV-1a 32 over the tiles, the soft/blocking tables, the rectangles, the stairs and the door places (not whether
     they are open): the client and server compare it */
  C.hash = function (w) { const s = C.hashSteps(w); let r; do r = s.next(); while (!r.done); return r.value; };
  C.hashSteps = function* (w) {   // the same, with rests: the game's page works it out while the player is still at the character list
    let h = 0x811c9dc5 >>> 0;
    const mix = b => { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; };
    mix(w.W & 255); mix(w.W >>> 8); mix(w.H & 255); mix(w.H >>> 8);
    for (let i = 0; i < w.tiles.length;) { for (const n = Math.min(w.tiles.length, i + 524288); i < n; i++) { h ^= w.tiles[i]; h = Math.imul(h, 0x01000193) >>> 0; } yield; }
    for (let i = 0; i < 64; i++) { mix(w.blk[i]); mix(Math.round(w.soft[i] * 1000) & 255); }
    const f = new Float64Array(1), b = new Uint8Array(f.buffer);
    let c = 0; for (const r of w.rects) { if (++c % 8192 === 0) yield; for (let j = 0; j < 4; j++) { f[0] = r[j]; for (let k = 0; k < 8; k++) mix(b[k]); } }
    for (const r of w.stairs || []) for (let j = 0; j < 5; j++) { f[0] = r[j]; for (let k = 0; k < 8; k++) mix(b[k]); }
    for (const r of w.doors || []) for (let j = 0; j < 7; j++) { f[0] = r[j]; for (let k = 0; k < 8; k++) mix(b[k]); }
    if (w.sight && w.sight.length) { mix(83); for (const i of w.sight) { mix(i & 255); mix((i >>> 8) & 255); mix((i >>> 16) & 255); } }   // O-01: which colliders are sight walls (a world without any hashes as before)
    return ('0000000' + h.toString(16)).slice(-8);
  };

  /* binary format (before compression): "SFW1" | u32 header length | header JSON | tiles W×H | f64 rects ×4.
     header: { format, W, H, blk[64], soft[64], rects: count, stairs, doors, sight (O-01: indices of the rects that are sight walls), meta } */
  C.encode = function (w) {
    const header = JSON.stringify({ format: C.FORMAT, W: w.W, H: w.H, blk: Array.from(w.blk), soft: Array.from(w.soft, v => Math.round(v * 1e6) / 1e6), rects: w.rects.length, stairs: w.stairs || [], doors: w.doors || [], sight: w.sight || [], meta: w.meta || {} });
    const hb = new TextEncoder().encode(header);
    const out = new Uint8Array(8 + hb.length + w.tiles.length + w.rects.length * 32);
    out.set([83, 70, 87, 49]); new DataView(out.buffer).setUint32(4, hb.length, true); out.set(hb, 8); out.set(w.tiles, 8 + hb.length);
    const rv = new DataView(out.buffer, 8 + hb.length + w.tiles.length);
    w.rects.forEach((r, i) => { for (let j = 0; j < 4; j++) rv.setFloat64((i * 4 + j) * 8, r[j], true); });
    return out;
  };
  C.decode = function (buf) {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u[0] !== 83 || u[1] !== 70 || u[2] !== 87 || u[3] !== 49) throw new Error('not an Anniabreen world file');
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength); const hl = dv.getUint32(4, true);
    const h = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + hl)));
    if (h.format !== C.FORMAT) throw new Error('world file format ' + h.format + ' is not supported');
    const tiles = new Uint8Array(u.subarray(8 + hl, 8 + hl + h.W * h.H));
    const rects = []; const ro = 8 + hl + h.W * h.H;
    for (let i = 0; i < h.rects; i++) { const r = []; for (let j = 0; j < 4; j++) r.push(dv.getFloat64(ro + (i * 4 + j) * 8, true)); rects.push(r); }
    return C.makeWorld({ W: h.W, H: h.H, tiles, blk: h.blk, soft: h.soft, rects, stairs: h.stairs || [], doors: h.doors || [], sight: h.sight || [], meta: h.meta });
  };
  return C;
});
