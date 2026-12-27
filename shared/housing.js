/* Shardfall player housing (SF_HOUSING): the pure rules of docs/design/HOUSING.md (UOR-3a, row MP-08h-01). One file with no DOM,
   no network and no clock of its own, shared by the game (build.sh puts it into the page), the server (the authority), the
   client's placement preview, the offline game and the tests. Every number of the design is a constant here (HOUSE.*): tune it
   here and nowhere else.
   What is in it:
     · the plans (deeds): footprints in both orientations, kit material, lock downs, secures, price, weekly upkeep;
     · placement: canPlace(world, plan, x, y, side) against the exported housing mask (fixed rules, one byte per tile: why a
       house may not stand there) plus the live rules (other houses, anyone standing there); maskFrom builds that mask from a
       world description (the game does it for tools/export-world.py), packMask / unpackMask carry it in resources.json;
     · roles: owner, co-owner, friend, anyone, banned, and what each may do; secure access levels; list caps;
     · upkeep and decay: the weekly fee (upkeep purse first, then the owner's bank, all or nothing), prepaying up to 8 weeks,
       unpaid stages, the visit clock, the sign's condition (the worse of the two) and the fall.
   Times are seconds of realm time (online: the living world's clock, downtime never counts) or of play time (offline). */
(function (root, factory) {
  const H = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
  else { root.SF_HOUSING = H; if (root.SF && typeof root.SF.addDeeds === 'function') root.SF.addDeeds(H); }   // MP-08h-02: the deeds and the surveyor's rod become items of the game (src/rules.js SF.addDeeds)
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const H = { VERSION: '1.0.0' };

  /* ---- numbers (section 4, 5, 7 of the design) ---- */
  H.MARGIN = 2;            // open tiles round a footprint
  H.TOWN_GAP = 25;         // metres from any town's guarded ground
  H.NEAR_GAP = 12;         // metres from a spawner's home, camp, dungeon mouth or stair, shrine, resource node, station, road, post, cemetery
  H.GROVE = 12;           // trees within 3 m (a 7 × 7 square) that make a grove: a resource node; a lone tree only blocks its own tile
  H.HOUSE_GAP = 12;        // metres between two houses (footprints)
  H.PLACE_REACH = 12;      // the placer stands within this of the spot
  H.SIGN_REACH = 3;        // the sign's ops: within this of the sign, or inside
  H.PEACE_S = 10;          // out of war mode this long before placing
  H.OP_PACE_MS = 250;      // one house op per connection per this
  H.MAX_PER_ACCOUNT = 1;   // owner, 2026-12-11 (H-2)
  H.CAPS = { coowners: 10, friends: 50, bans: 50 };
  H.KEYS_AT_PLACING = 2;   // one in the pack, one in the bank
  H.REKEY_FEE = 500;
  H.looseCap = 125;        // loose stacks inside one house
  H.RUINS_LIFE_S = 3600;   // how long a fallen house's ruins lie before they crumble (owner call 2026-12-13: 1 hour; the owner is usually away when it falls)
  H.RUINS_PREFIX = 'ruins of ';
  H.DAY = 86400; H.WEEK = 7 * H.DAY;
  H.upkeepRate = 0.04;     // of the deed price, a week (owner, 2026-12-11: "need maintenance fee")
  H.prepayWeeks = 8;
  H.unpaidFall = 4;        // weeks unpaid: the house falls (owner, 2026-12-11: "longer time to collapse")
  H.visitFall = 90;        // days with no visit by the owner or a co-owner: the house falls even if paid
  H.retryEvery = H.DAY;    // an unpaid week is tried again once a realm day
  H.decayOn = true;        // a GM may freeze upkeep and decay realm-wide (closed tests)
  H.SURVEY_ROD = 'survey_rod';   // MP-08h-02: the architect's cheap tool that previews any plan anywhere, with no deed
  H.SURVEY_PRICE = 60;
  H.WALL = 0.25;           // a house wall's thickness for collision (shared/collision.js setHouses): on the footprint's edges, the doorway open
  H.NAME_MAX = 32;         // a house's name on its sign (MP-08h-03 lets the owner rename it)
  /* MP-08h-03: doors, keys and the sign */
  H.DOOR_REACH = 2.6;      // a house door is used from within this of its middle (as the world's doors, server world.ts DOOR_REACH)
  H.DOOR_OPEN_S = 20;      // an opened house door swings shut by itself after this (unless someone stands in it)
  H.KEY_LBL_MAX = 40;      // a house key's label: the house's name
  H.LIST_NAME_MAX = 24;    // a name kept beside an id on a list (shown on the sign; the id is what counts)

  /* ---- plans (section 3). foot: per door side, the floor rectangles [dx, dy, w, d] from the house's corner (x, y), as the
     town kit builds them (src/game.js kitBuilding: cells [x, x + w) × [y, y + d), d even; turned (door E or W) kitBuildingZ: w even
     and d at least 1.6 w, CLAUDE.md; an L shape kitBuildingL: main block then wing). later: not placeable yet (needs two storeys
     or new art, MP-08h-11 / -12). ---- */
  const rect = (w, d) => [[0, 0, w, d]];
  const sides = (front, turned) => ({ S: front, N: front, E: turned, W: turned });
  H.PLANS = {
    cottage_timber:    { n: 'Timber cottage', mat: 'timber', foot: sides(rect(5, 6), rect(4, 7)), lockdowns: 40, secures: 1, price: 30000, upkeep: 1200 },
    cottage_stone:     { n: 'Fieldstone cottage', mat: 'stone', foot: sides(rect(5, 6), rect(4, 7)), lockdowns: 50, secures: 1, price: 36000, upkeep: 1400 },
    cottage_whitewash: { n: 'Whitewashed cottage', mat: 'whitewash', foot: sides(rect(5, 6), rect(4, 7)), lockdowns: 50, secures: 1, price: 36000, upkeep: 1400 },
    hall_timber:       { n: 'Timber hall', mat: 'darktimber', foot: sides(rect(7, 8), rect(6, 10)), lockdowns: 90, secures: 2, price: 72000, upkeep: 2900 },
    hall_granite:      { n: 'Granite hall', mat: 'granite', foot: sides(rect(7, 8), rect(6, 10)), lockdowns: 110, secures: 2, price: 84000, upkeep: 3400 },
    // the corner house: main block and a wing (wing on the south side of a front-door house, on the east of a turned one)
    longhouse_l:       { n: 'Corner house', mat: 'granite', l: true, foot: sides([[0, 0, 9, 4], [0, 4, 4, 5]], [[0, 0, 4, 9], [4, 0, 5, 4]]), lockdowns: 160, secures: 3, price: 140000, upkeep: 5600 },
    tower_stone:       { n: 'Stone tower', mat: 'granite', later: true, foot: sides(rect(7, 7), rect(7, 7)), lockdowns: 220, secures: 4, price: 260000, upkeep: 10000 },
    keep_stone:        { n: 'Small keep', mat: 'granite', later: true, foot: sides(rect(13, 13), rect(13, 13)), lockdowns: 450, secures: 8, price: 600000, upkeep: 22000 },
    castle_stone:      { n: 'Castle', mat: 'granite', later: true, foot: sides(rect(25, 25), rect(25, 25)), lockdowns: 900, secures: 15, price: 1200000, upkeep: 40000 }
  };
  H.SIDES = ['S', 'E', 'N', 'W'];
  H.plan = id => Object.prototype.hasOwnProperty.call(H.PLANS, id) ? H.PLANS[id] : null;
  H.deedId = id => 'deed_' + id;
  H.planOfDeed = itemId => { const m = /^deed_([a-z_]+)$/.exec(String(itemId || '')); return m && H.plan(m[1]) ? m[1] : null; };
  /* the plan's floor rectangles in world tiles, [x0, y0, x1, y1] with x1, y1 exclusive */
  H.rects = (plan, x, y, side) => {
    const p = typeof plan === 'string' ? H.plan(plan) : plan; if (!p || !p.foot[side]) return [];
    return p.foot[side].map(([dx, dy, w, d]) => [x + dx, y + dy, x + dx + w, y + dy + d]);
  };
  /* the bounding box of a footprint [x0, y0, x1, y1] (exclusive) */
  H.bounds = rs => rs.reduce((b, r) => [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  H.inside = (rs, x, y) => rs.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]);
  /* the gap in metres between two sets of rectangles (0 when they touch or overlap) */
  H.gap = (a, b) => { let best = Infinity;
    for (const r of a) for (const s of b) { const dx = Math.max(0, s[0] - r[2], r[0] - s[2]), dy = Math.max(0, s[1] - r[3], r[1] - s[3]); best = Math.min(best, Math.hypot(dx, dy)); }
    return best; };

  /* ---- walls and the door (MP-08h-02): what the town kit builds (src/game.js kitBuilding / kitBuildingZ / kitBuildingL), as the
     server's collision and the client's prediction need it. The door is on the main block (the plan's first rectangle), in the
     middle of its door-side wall as the kit puts it (x + (w >> 1) on a south or north wall, y + (d >> 1) on an east or west one):
     { x, y, axis, side } with axis 'x' for a door in a wall along X (south, north) and 'z' along Y (east, west), x, y the tile edge
     it stands on. ---- */
  H.doorOf = (plan, x, y, side) => {
    const p = typeof plan === 'string' ? H.plan(plan) : plan; if (!p || !p.foot[side]) return null;
    const [dx, dy, w, d] = p.foot[side][0], X = x + dx, Y = y + dy;
    if (side === 'S') return { x: X + (w >> 1), y: Y + d, axis: 'x', side };
    if (side === 'N') return { x: X + (w >> 1), y: Y, axis: 'x', side };
    if (side === 'E') return { x: X + w, y: Y + (d >> 1), axis: 'z', side };
    return { x: X, y: Y + (d >> 1), axis: 'z', side };
  };
  /* the point just outside the door (where a placer standing on the footprint is moved, and where the sign hangs) */
  H.outside = door => door.axis === 'x' ? { x: door.x + .5, y: door.side === 'S' ? door.y + .8 : door.y - .8 } : { x: door.side === 'E' ? door.x + .8 : door.x - .8, y: door.y + .5 };
  /* MP-08h-03: the shut door's leaf, a collision rectangle across the doorway (H.WALL thick, as the walls) */
  H.doorLeaf = door => { const t = H.WALL / 2; return door.axis === 'x' ? [door.x - t, door.y - t, door.x + 1 + t, door.y + t] : [door.x - t, door.y - t, door.x + t, door.y + 1 + t]; };
  /* is (px, py) within reach of the door's middle? */
  H.doorMid = door => door.axis === 'x' ? [door.x + .5, door.y] : [door.x, door.y + .5];
  H.nearDoor = (door, px, py, r) => { const m = H.doorMid(door); return Math.hypot(m[0] - px, m[1] - py) <= (r || H.DOOR_REACH); };
  /* does a body of radius r at (px, py) stand in the doorway (a door never shuts on anyone) */
  H.inDoorway = (door, px, py, r) => { const c = H.doorLeaf(door), rr = r === undefined ? .3 : r; return px + rr > c[0] && px - rr < c[2] && py + rr > c[1] && py - rr < c[3]; };
  /* the walls as collision rectangles [x0, y0, x1, y1]: every tile edge between the footprint and the outside, merged into runs,
     H.WALL thick, with the door's edge left open; shut (MP-08h-03) adds the door's leaf across it */
  H.walls = (plan, x, y, side, shut) => {
    const rs = H.rects(plan, x, y, side); if (!rs.length) return [];
    const door = H.doorOf(plan, x, y, side), t = H.WALL / 2, inn = (tx, ty) => H.inside(rs, tx, ty), b = H.bounds(rs), out = [];
    const isDoor = (axis, ex, ey) => door && door.axis === axis && door.x === ex && door.y === ey;
    // edges along X (between rows ey - 1 and ey), runs over x
    for (let ey = b[1]; ey <= b[3]; ey++) { let run = null;
      for (let ex = b[0]; ex <= b[2]; ex++) {
        const wall = ex < b[2] && inn(ex, ey - 1) !== inn(ex, ey) && !isDoor('x', ex, ey);
        if (wall) { if (!run) run = [ex, ex + 1]; else run[1] = ex + 1; }
        else if (run) { out.push([run[0] - t, ey - t, run[1] + t, ey + t]); run = null; }
      } }
    // edges along Y (between columns ex - 1 and ex), runs over y
    for (let ex = b[0]; ex <= b[2]; ex++) { let run = null;
      for (let ey = b[1]; ey <= b[3]; ey++) {
        const wall = ey < b[3] && inn(ex - 1, ey) !== inn(ex, ey) && !isDoor('z', ex, ey);
        if (wall) { if (!run) run = [ey, ey + 1]; else run[1] = ey + 1; }
        else if (run) { out.push([ex - t, run[0] - t, ex + t, run[1] + t]); run = null; }
      } }
    if (shut && door) out.push(H.doorLeaf(door));
    return out;
  };
  /* ---- looks (docs/design/HOUSE_LOOKS.md): what an owner may choose for a house of the same plan. Pictures only: the footprint,
     walls, door, deed price, upkeep and every placement rule stay the plan's. A look is a small object { roof, garden, windows, floor,
     hearth, wash } of the keys below; the first key of each list is how the house is built with no choice made, and is never stored,
     so a house from before looks (no `look` in its flags) reads as all defaults. only: the kit materials a choice exists for. ---- */
  H.LOOK = {
    roof:    { n: 'Roof', opts: { own: 'As built', russet: 'Russet tile', moss: 'Moss green', heather: 'Heather blue', straw: 'Golden straw', char: 'Charcoal' } },
    wash:    { n: 'Limewash', only: ['whitewash'], opts: { own: 'White', cream: 'Cream', rose: 'Rose', sky: 'Pale blue', sage: 'Sage' } },
    garden:  { n: 'Garden', opts: { step: 'Doorstep', cottage: 'Cottage garden', kitchen: 'Kitchen garden', orchard: 'Blossom trees', hedge: 'Clipped hedges', none: 'Bare ground' } },
    windows: { n: 'Windows', opts: { own: 'Lit in the evening', late: 'Lit all night', dark: 'Always dark' } },
    floor:   { n: 'Floor', opts: { own: 'As built', timber: 'Timber boards', flag: 'Flagstones', earth: 'Packed earth' } },
    hearth:  { n: 'Fireplace', opts: { no: 'None', yes: 'A fireplace on the back wall' } }
  };
  H.LOOK_KEYS = Object.keys(H.LOOK);
  /* the choices a plan offers: [key, ...] (limewash only on limewashed walls) */
  H.lookKeys = planId => { const p = H.plan(planId); return p ? H.LOOK_KEYS.filter(k => !H.LOOK[k].only || H.LOOK[k].only.includes(p.mat)) : []; };
  /* a look as it is kept and sent: only known keys this plan offers, only known choices, never a default; null when nothing is left */
  H.cleanLook = (planId, raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null; let out = null;
    for (const k of H.lookKeys(planId)) { const v = raw[k], o = H.LOOK[k].opts;
      if (typeof v === 'string' && Object.prototype.hasOwnProperty.call(o, v) && v !== Object.keys(o)[0]) (out = out || {})[k] = v; }
    return out;
  };
  /* one choice of a look (the default when none was made) */
  H.lookOf = (look, k) => { const o = H.LOOK[k] && H.LOOK[k].opts; if (!o) return null; const v = look && look[k]; return typeof v === 'string' && Object.prototype.hasOwnProperty.call(o, v) ? v : Object.keys(o)[0]; };
  /* owner, 2026-12-24: a new look takes deeds that crafters make (src/lookdeeds.js), one for every choice that is new. A choice not named
     here takes none: as built, bare ground, dark windows. plain ones first, the fine ones are a master's work */
  H.LOOK_DEEDS = {
    roof: { russet: 'look_roof', straw: 'look_roof', char: 'look_roof', moss: 'look_roof_fine', heather: 'look_roof_fine' },
    wash: { cream: 'look_wash', sage: 'look_wash', rose: 'look_wash_fine', sky: 'look_wash_fine' },
    garden: { cottage: 'look_garden', kitchen: 'look_garden', orchard: 'look_garden_fine', hedge: 'look_garden_fine' },
    windows: { late: 'look_lamps' }, floor: { timber: 'look_floor', earth: 'look_floor', flag: 'look_floor_fine' }, hearth: { yes: 'look_hearth' }
  };
  H.lookDeed = (k, c) => H.LOOK_DEEDS[k] && Object.prototype.hasOwnProperty.call(H.LOOK_DEEDS[k], c) ? H.LOOK_DEEDS[k][c] : null;
  /* the deeds (item ids, at most one of each) that turn the look `was` into `look` on this plan */
  H.lookDeeds = (planId, was, look) => H.lookKeys(planId).filter(k => H.lookOf(look, k) !== H.lookOf(was, k)).map(k => H.lookDeed(k, H.lookOf(look, k))).filter(Boolean);
  H.lookKey = look => look ? H.LOOK_KEYS.map(k => look[k] || '').join('|') : '';   // for comparing two looks
  /* what the server tells everyone of a house (the welcome, combat { k: 'house' }): no owner id, no account, no lists */
  H.view = (h, now) => ({ id: h.id, plan: h.plan, x: h.x, y: h.y, side: h.side, name: h.name, owner: h.ownerName, cond: h.up ? H.condition(h.up, now).n : H.FEE_STAGES[0].n, door: h.doorOpen ? 1 : 0, ...(h.flags && h.flags.open ? { pub: 1 } : {}), ...(h.flags && h.flags.look ? { look: h.flags.look } : {}) });   // look: the owner's choices (H.LOOK), only when one was made   // SBX-2: pub, a public house (doors open to all)   // door (MP-08h-03): 1 while the door stands open
  /* a house's name on its sign: printable, at most NAME_MAX, never empty (the plan's name with the owner's) */
  /* PL-05-02: the same characters go as from a vendor's text (lone surrogates, control, bidi and zero-width marks), so a sign cannot
     be spoofed with a right-to-left override or hidden characters */
  H.cleanName = (s, fallback) => { const t = Array.from(String(s == null ? '' : s).replace(/[\uD800-\uDFFF]/gu, '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f<>\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g, '').replace(/\s+/g, ' ').trim()).slice(0, H.NAME_MAX).join('').trim(); return t || String(fallback || 'A house').slice(0, H.NAME_MAX); };
  /* a house's default name ("Halden's timber cottage", what placing gives it); one too long for the sign keeps the plan's last word
     only ("Wilhelminabeth's cottage"), never a word cut in half */
  const fullName = (ownerName, p) => String(ownerName || '') + '\'s ' + p.n.toLowerCase();
  H.defaultName = (ownerName, planId) => { const p = H.plan(planId); if (!p) return null; const full = fullName(ownerName, p);
    return H.cleanName(Array.from(full).length <= H.NAME_MAX ? full : String(ownerName || '') + '\'s ' + p.n.toLowerCase().split(' ').pop(), p.n); };
  /* owner call 2026-12-13 (playtest): when a house changes hands, a default name follows the new owner; a name someone chose stays */
  H.nameAfter = (name, oldOwner, newOwner, planId) => { const p = H.plan(planId);   // the second test: a sign placed while long names were cut at NAME_MAX
    return p && (name === H.defaultName(oldOwner, planId) || name === H.cleanName(fullName(oldOwner, p), p.n)) ? H.defaultName(newOwner, planId) : name; };

  /* ---- the housing mask (section 4.1): one byte per tile, 0 where a footprint tile (or its margin) may stand, else the first
     fixed reason it may not. Exported by tools/export-world.py into resources.json `housing`. ---- */
  H.R = { ok: 0, water: 1, ground: 2, road: 3, town: 4, starter: 5, pocket: 6, island: 7, spawn: 8, node: 9, site: 10, edge: 11 };
  const RNAME = Object.keys(H.R).reduce((o, k) => { o[H.R[k]] = k; return o; }, []);
  H.reasonName = code => RNAME[code] || 'ground';
  H.TEXT = {
    water: 'A house needs dry ground, not water.',
    ground: 'A house needs open ground: no trees, rocks, walls, floors or fields.',
    road: 'Too close to a road: houses never block the roads.',
    town: 'Too close to a town: its guarded ground and edges stay open.',
    starter: 'This is the new players\' hunting ground near Abeerdoom: no houses here.',
    pocket: 'No house may stand here.',
    island: 'No houses on the old Saltmarsh island.',
    spawn: 'Too close to the wild creatures\' haunt or a camp.',
    node: 'Too close to ore, trees or other things people gather.',
    site: 'Too close to a shrine, a dungeon, a cemetery, a workplace or a post.',
    edge: 'Too close to the edge of the world.',
    house: 'Too close to another house.',
    occupied: 'Someone or something is standing there.',
    later: 'This kind of house cannot be built yet.',
    plan: 'There is no such house.',
    side: 'A door cannot face that way.'
  };
  /* Euclidean distance test on a grid: a Uint8Array with 1 on every tile within r metres (centre to centre) of a source tile.
     Separable squared distance transform (Felzenszwalb and Huttenlocher), exact; about a second for the whole world. */
  H.near = (W, Hh, src, r) => {
    const INF = 1e12, d = new Float64Array(W * Hh), out = new Uint8Array(W * Hh), n = Math.max(W, Hh);
    const f = new Float64Array(n), g = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = len => {   // the lower envelope of parabolas: f[0..len) → g[0..len)
      let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
      for (let q = 1; q < len; q++) {
        let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
      }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; g[q] = (q - p) * (q - p) + f[p]; }
    };
    for (let x = 0; x < W; x++) { for (let y = 0; y < Hh; y++) f[y] = src[y * W + x] ? 0 : INF; pass(Hh); for (let y = 0; y < Hh; y++) d[y * W + x] = g[y]; }
    const r2 = r * r;
    for (let y = 0; y < Hh; y++) { for (let x = 0; x < W; x++) f[x] = d[y * W + x]; pass(W); for (let x = 0; x < W; x++) if (g[x] < r2) out[y * W + x] = 1; }
    return out;
  };
  /* the mask from a world description:
       o.W, o.H        the world's size in tiles
       o.base          Uint8Array, one reason per tile for the tile itself (0: open ground; else water, ground, pocket, island …)
       o.town          Uint8Array, 1 on guarded ground (kept 0 if absent): no house within TOWN_GAP of it
       o.starter       [{ x, y, r }]: circles that stay free (the new players' grounds)
       o.near          { road, spawn, node, site }: each a Uint8Array with 1 on the source tiles, or a list of [x, y] points;
                        no house within NEAR_GAP of any of them
     Order of reasons (the first that holds is kept): the tile itself, then town, starter, road, spawn, node, site, then the edge. */
  H.maskFrom = o => {
    const W = o.W, Hh = o.H, N = W * Hh, m = Uint8Array.from(o.base);
    const grid = s => { if (!s) return null; if (s instanceof Uint8Array) return s; const g = new Uint8Array(N);
      for (const p of s) { const x = Math.floor(p[0]), y = Math.floor(p[1]); if (x >= 0 && y >= 0 && x < W && y < Hh) g[y * W + x] = 1; } return g; };
    const mark = (src, r, code) => { const g = grid(src); if (!g) return; const nr = H.near(W, Hh, g, r); for (let i = 0; i < N; i++) if (!m[i] && nr[i]) m[i] = code; };
    if (o.town) { mark(o.town, H.TOWN_GAP, H.R.town); for (let i = 0; i < N; i++) if (o.town[i] && (!m[i] || m[i] === H.R.town)) m[i] = H.R.town; }
    for (const c of o.starter || []) { const x0 = Math.max(0, Math.floor(c.x - c.r)), x1 = Math.min(W - 1, Math.ceil(c.x + c.r)), y0 = Math.max(0, Math.floor(c.y - c.r)), y1 = Math.min(Hh - 1, Math.ceil(c.y + c.r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!m[i] && Math.hypot(x + .5 - c.x, y + .5 - c.y) < c.r) m[i] = H.R.starter; } }
    const nb = o.near || {};
    for (const k of ['road', 'spawn', 'node', 'site']) mark(nb[k], H.NEAR_GAP, H.R[k]);
    const e = H.MARGIN + 1; for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if ((x < e || y < e || x >= W - e || y >= Hh - e) && !m[y * W + x]) m[y * W + x] = H.R.edge;
    return m;
  };
  /* run-length packing for resources.json: (value, run length) pairs as unsigned LEB128, then base64 */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64enc = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 3) { const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2], n = (a << 16) | ((b || 0) << 8) | (c || 0);
    s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < bytes.length ? B64[n >> 6 & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '='); } return s; };
  const b64dec = s => { s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); const out = new Uint8Array(Math.floor(s.length * 3 / 4)); let o = 0, buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) { buf = (buf << 6) | B64.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; out[o++] = (buf >> bits) & 255; } } return out.subarray(0, o); };
  H.packMask = m => {
    const bytes = []; const put = n => { do { let b = n & 127; n = Math.floor(n / 128); if (n) b |= 128; bytes.push(b); } while (n); };
    for (let i = 0; i < m.length;) { const v = m[i]; let j = i + 1; while (j < m.length && m[j] === v) j++; put(v); put(j - i); i = j; }
    return b64enc(bytes);
  };
  H.unpackMask = (s, N) => {
    const bytes = b64dec(s), m = new Uint8Array(N); let p = 0, i = 0;
    const get = () => { let n = 0, mul = 1, b; do { if (p >= bytes.length) throw new Error('housing mask is cut short'); b = bytes[p++]; n += (b & 127) * mul; mul *= 128; } while (b & 128); return n; };
    while (i < N && p < bytes.length) { const v = get(), len = get(); if (i + len > N) throw new Error('housing mask runs past the world'); if (v) m.fill(v, i, i + len); i += len; }
    if (i !== N) throw new Error('housing mask does not cover the world');
    return m;
  };

  /* ---- placement (section 4). world: { W, H, mask (Uint8Array from unpackMask), houses: [{ id, plan, x, y, side }],
     occupied(x0, y0, x1, y1) → true when a character, creature, pet, pile or body stands in that box (optional) }.
     Returns { ok: true, rects } or { ok: false, reason, text, tiles: [[x, y], …] } (tiles for the preview to paint red, at most 400). ---- */
  H.canPlace = (world, planId, x, y, side) => {
    const no = (reason, tiles) => ({ ok: false, reason, text: H.TEXT[reason] || H.TEXT.ground, tiles: tiles || [] });
    const p = H.plan(planId); if (!p) return no('plan');
    if (p.later) return no('later');
    if (!H.SIDES.includes(side)) return no('side');
    if (!Number.isInteger(x) || !Number.isInteger(y)) return no('edge');
    const rs = H.rects(p, x, y, side), M = H.MARGIN, W = world.W, Hh = world.H, mask = world.mask;
    let first = 0; const bad = [];
    for (const r of rs) for (let ty = r[1] - M; ty < r[3] + M; ty++) for (let tx = r[0] - M; tx < r[2] + M; tx++) {
      const code = tx < 0 || ty < 0 || tx >= W || ty >= Hh ? H.R.edge : mask[ty * W + tx];
      if (code) { if (!first || code < first) first = code; if (bad.length < 400 && !bad.some(t => t[0] === tx && t[1] === ty)) bad.push([tx, ty]); }
    }
    if (first) return no(H.reasonName(first), bad);
    for (const h of world.houses || []) { const hr = H.rects(h.plan, h.x, h.y, h.side); if (H.gap(rs, hr) < H.HOUSE_GAP) return no('house', rs.flatMap(r => [[r[0], r[1]], [r[2] - 1, r[3] - 1]])); }
    if (world.occupied) for (const r of rs) if (world.occupied(r[0] - M, r[1] - M, r[2] + M, r[3] + M)) return no('occupied');
    return { ok: true, rects: rs };
  };
  /* who may place at all (before the ground is looked at): the account's limit, alive, peace, distance, standing in the law */
  H.placeRefusal = o => {
    if (!o) return 'You cannot place a house now.';
    if (o.dead) return 'The dead cannot build.';
    if ((o.housesOfAccount || 0) >= H.MAX_PER_ACCOUNT) return 'Your account already owns a house.';
    if (o.criminal || o.murderer) return 'No architect\'s deed will take for one hunted by the law.';
    if (o.warAgo !== undefined && o.warAgo !== null && o.warAgo < H.PEACE_S) return 'Put away your weapons a moment before you build.';
    if (o.dist !== undefined && !(o.dist <= H.PLACE_REACH)) return 'Stand closer to where the house should go.';
    return null;   // a Greenhand may place (the era let new players own houses)
  };

  /* ---- MP-08h-06: demolish, transfer, buy-back (section 8) ---- */
  H.DEMOLISH_PEACE_S = 60;   // out of combat this long before a house folds back into its deed
  H.TRANSFER = { REACH: 3, OFFER_S: 30 };   // the new owner stands within REACH m of the owner and accepts within OFFER_S
  H.BUYBACK_RATE = 0.7;      // the architect buys a deed back at 70 % of its plan's price; the other 30 % stays a sink
  /* the part of the running week a house has lived when it is taken down (security review M1: demolishing just before a week falls due
     and placing again must not skip the fee): the fee times the share of the week since the last one was due, rounded up */
  H.weekSoFar = (u, now) => { const fee = H.upkeep(u.plan), start = u.due - H.WEEK; return fee > 0 ? Math.min(fee, Math.max(0, Math.ceil(fee * (now - start) / H.WEEK))) : 0; };
  /* the gold the architect pays for a plan's deed, offline (src/housing-offline.js hoSell) and online (server economy.ts deedBack) alike.
     The rate is taken as whole percent so the sum is exact (84,000 × 0.7 is 58,799.99… in floating point; 84,000 × 70 / 100 is 58,800).
     This is a function: bug 2026-12-14, the offline counter multiplied a price by it (an older number H.buyBack = 0.7 was replaced by
     it), got NaN and paid 1 gold for every deed. */
  H.buyBack = planId => { const p = H.plan(planId); return p && !p.later ? Math.floor(p.price * Math.round(H.BUYBACK_RATE * 100) / 100) : null; };
  /* what stops a house changing hands or folding up now (shared by demolish and transfer). o: { pending, busy (a write still
     owes the house: an edit, contents, a purse row), stored (lock downs and secures), vendors, unpaid (weeks), debt } */
  const handsRefusal = o => {
    if (o.pending || o.busy) return 'The house is still being saved. Try again in a moment.';
    if (o.unpaid > 0) return 'The house owes upkeep. Pay it at the sign first.';
    if (o.debt > 0) return 'The house\'s upkeep is still being settled with your bank. Try again in a moment.';
    if (o.vendors > 0) return 'Dismiss the vendors in the house first.';
    return null;
  };
  /* o: { role, dead, inside, combatAgo (s), stored, ...handsRefusal's } */
  H.demolishRefusal = o => {
    if (!o) return 'You cannot do that now.';
    if (!H.may(o.role, 'demolish')) return 'Only the owner may turn the house back into its deed.';
    if (o.dead) return 'The dead cannot do that.';
    if (!o.inside) return 'Stand inside the house to take it down.';
    if (o.combatAgo !== undefined && o.combatAgo < H.DEMOLISH_PEACE_S) return 'You have been fighting. Wait a minute before you take the house down.';
    if (o.stored > 0) return 'Release every lock down and secure container first (' + o.stored + ' left).';
    if (o.held) return 'Something in the house is being looked into by a Game Master. It cannot be taken down yet.';
    return handsRefusal(o);
  };
  /* o: { role, dead, target (null: nobody chosen), self, targetDead, dist, targetHouses (houses of the target's account, this one
     not counted), targetKnown (their account's houses have been looked up), ...handsRefusal's } */
  H.transferRefusal = o => {
    if (!o) return 'You cannot do that now.';
    if (!H.may(o.role, 'transfer')) return 'Only the owner may give the house away.';
    if (o.dead) return 'The dead cannot do that.';
    if (!o.target) return 'Choose someone standing by you.';
    if (o.self) return 'The house is already yours.';
    if (o.targetDead) return 'The dead cannot take a house.';
    if (!(o.dist <= H.TRANSFER.REACH)) return 'They must stand within ' + H.TRANSFER.REACH + ' m of you.';
    if (!o.targetKnown) return 'They cannot take a house just now. Try again in a moment.';
    if ((o.targetHouses || 0) >= H.MAX_PER_ACCOUNT) return 'They cannot take a house now.';   // review L2: never says whether their account owns one
    return handsRefusal(o);
  };

  /* ---- roles (section 5). house: { owner, account, coowners: [], friends: [], bans: [], open (doors open to all) };
     who: { id, account }. Lists hold character ids, never names. ---- */
  H.ROLES = ['owner', 'coowner', 'friend', 'anyone', 'banned'];
  H.roleOf = (house, who) => {
    if (!house || !who || !who.id) return 'anyone';
    if (who.id === house.owner) return 'owner';
    if ((house.coowners || []).includes(who.id)) return 'coowner';
    if ((house.bans || []).includes(who.id)) return 'banned';
    if ((house.friends || []).includes(who.id)) return 'friend';
    if (who.account && who.account === house.account) return 'friend';   // the owner's own other characters
    return 'anyone';
  };
  /* what each role may do: one row per act, the lowest role that may (owner > coowner > friend > anyone) */
  const RANK = { owner: 3, coowner: 2, friend: 1, anyone: 0, banned: -1 };
  H.ACTS = {
    enter: 'anyone',      // through an open door; a banned character never
    take: 'anyone',       // loose items (not a crime)
    door: 'friend',       // open a locked house door
    logout: 'friend',     // the house as a safe rest (D-05)
    travel: 'friend',     // Blink Step / Rune Recall / Rune Gate / a pet or summon ending inside; Mark Rune inside
    friends: 'coowner',   // add and remove friends
    ban: 'coowner', unban: 'coowner', eject: 'coowner',
    down: 'coowner', release: 'coowner', secure: 'coowner', access: 'coowner',
    prepay: 'coowner',
    refresh: 'coowner',   // a visit keeps the house (friends do not)
    coowners: 'owner', name: 'owner', rekey: 'owner', doors: 'owner', demolish: 'owner', transfer: 'owner', look: 'owner'
  };
  H.may = (role, act) => role !== 'banned' && H.ACTS[act] !== undefined && RANK[role] >= RANK[H.ACTS[act]];
  /* a secure container's access level: 'owner' | 'coowner' | 'friend' | 'anyone' */
  H.ACCESS = ['owner', 'coowner', 'friend', 'anyone'];
  H.secureOpen = (role, access) => role !== 'banned' && H.ACCESS.includes(access) && RANK[role] >= RANK[access];
  /* adding to a list: null when it may, else why not. list: 'coowners' | 'friends' | 'bans' */
  H.listRefusal = (house, list, by, target) => {
    if (!Object.prototype.hasOwnProperty.call(H.CAPS, list)) return 'There is no such list.';
    const role = H.roleOf(house, by), act = list === 'coowners' ? 'coowners' : list === 'friends' ? 'friends' : 'ban';
    if (!H.may(role, act)) return 'Only the owner' + (act === 'coowners' ? '' : ' or a co-owner') + ' may do that.';
    if (!target || !target.id) return 'Choose someone in view.';
    if (target.id === house.owner) return 'The owner is always the owner.';
    if (list === 'bans' && H.roleOf(house, target) === 'coowner') return 'A co-owner cannot be banned; the owner must take them off first.';
    if (list !== 'coowners' && H.roleOf(house, target) === 'coowner') return 'They are a co-owner already.';   // one list each
    if ((house[list] || []).includes(target.id)) return 'They are already on that list.';
    if ((house[list] || []).length >= H.CAPS[list]) return 'That list is full (' + H.CAPS[list] + ').';
    return null;
  };

  /* ---- MP-08h-03: doors, keys, bans (section 5.2). A house door is shut and locked by default; the lock is shared/locks.js's
     model ({ locked, keyId, nopick: true }: no pick and no Open Seal opens it). o: { role, inside (the opener stands on the
     floor), open (the owner set "doors open to all"), hasKey (a key of this house in the backpack) } ---- */
  H.lockOf = house => ({ locked: !(house.flags && house.flags.open), keyId: house.flags && house.flags.keyId, nopick: true });
  H.doorRefusal = o => {
    if (!o || o.role === 'banned') return 'You are banned from this house.';
    if (o.inside) return null;   // anyone inside may let themselves out (nobody is shut in)
    if (o.open) return null;     // doors open to all
    if (H.may(o.role, 'door')) return null;
    if (o.hasKey) return null;   // a key of this house, however it came to the pack (stolen keys open doors: old-school)
    return 'This door is locked.';
  };
  /* who an eject or a ban may reach: never the owner or a co-owner, and a co-owner never another co-owner */
  H.ejectRefusal = (house, by, target) => {
    const rb = H.roleOf(house, by), rt = H.roleOf(house, target);
    if (!H.may(rb, 'eject')) return 'Only the owner or a co-owner may do that.';
    if (rt === 'owner' || rt === 'coowner') return 'The owner and co-owners cannot be put out.';
    return null;
  };
  /* taking someone off a list: the owner, a co-owner for friends and bans, and anyone for themselves (leaving a list) */
  H.unlistRefusal = (house, list, by, targetId) => {
    if (!Object.prototype.hasOwnProperty.call(H.CAPS, list)) return 'There is no such list.';
    if (!(house[list] || []).includes(targetId)) return 'They are not on that list.';
    if (targetId === by.id && list !== 'bans') return null;   // leaving
    const role = H.roleOf(house, by);
    if (list === 'coowners' ? role !== 'owner' : !H.may(role, list === 'friends' ? 'friends' : 'unban')) return 'Only the owner' + (list === 'coowners' ? '' : ' or a co-owner') + ' may do that.';
    return null;
  };
  /* the name kept beside an id on a list (the sign shows it; renames change nothing that counts) */
  H.listName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, H.LIST_NAME_MAX) || 'Someone';

  /* ---- upkeep and decay (section 7). h: { plan, placed, due (when the next week falls due), unpaid (weeks), retry (when an
     unpaid week is tried again), purse (gold prepaid), visited (the last visit by the owner or a co-owner), at (the last pass) }. ---- */
  H.upkeep = planId => { const p = H.plan(planId); return p ? p.upkeep : 0; };
  H.fresh = (planId, now) => ({ plan: planId, placed: now, at: now, due: now + H.WEEK, unpaid: 0, retry: null, purse: 0, visited: now });
  /* all or nothing: purse first, then the bank. Returns { purse, bank } taken, or null when both together hold less than fee */
  H.charge = (fee, purse, bank) => {
    purse = Math.max(0, Math.floor(purse || 0)); bank = Math.max(0, Math.floor(bank || 0));
    if (!(fee > 0)) return { purse: 0, bank: 0 };
    if (purse + bank < fee) return null;
    const fp = Math.min(purse, fee); return { purse: fp, bank: fee - fp };
  };
  /* how much more gold the purse takes before it holds prepayWeeks weeks */
  H.prepayRoom = h => Math.max(0, H.prepayWeeks * H.upkeep(h.plan) - Math.max(0, h.purse || 0));
  /* the hourly pass, pure: bring h up to now. bank() → gold in the owner's bank now; takeBank(n) takes n from it.
     Each week that falls due is paid at once if it can be (purse, then bank); otherwise it is unpaid and tried again once a realm
     day, oldest first, all or nothing per week. Returns { paid: [gold, …] (one per week paid now), unpaid, fell: null | 'unpaid' | 'visit' }.
     Frozen (decayOn false): nothing is due and the clocks move on with now (no arrears build up). */
  H.pass = (h, now, bank, takeBank) => {
    const fee = H.upkeep(h.plan), out = { paid: [], unpaid: h.unpaid || 0, fell: null };
    const at = Number.isFinite(h.at) ? h.at : now; h.at = Math.max(at, now);
    if (!H.decayOn) { const dt = Math.max(0, now - at); h.due += dt; h.visited += dt; if (h.retry !== null) h.retry += dt; return out; }   // frozen: both clocks stand still
    const pay = () => { const c = H.charge(fee, h.purse, bank ? bank() : 0); if (!c) return false; h.purse -= c.purse; if (c.bank && takeBank) takeBank(c.bank); out.paid.push(fee); return true; };
    // arrears first, at most once a day
    if (h.unpaid > 0 && h.retry !== null && now >= h.retry) { while (h.unpaid > 0 && pay()) h.unpaid--; h.retry = h.unpaid ? now + H.retryEvery : null; }
    let guard = 0;
    while (now >= h.due && guard++ < 10000) {
      if (!h.unpaid && pay()) { h.due += H.WEEK; continue; }
      h.unpaid++; h.due += H.WEEK; if (h.retry === null) h.retry = now + H.retryEvery;
    }
    out.unpaid = h.unpaid;
    if (h.unpaid >= H.unpaidFall) out.fell = 'unpaid';
    else if (now - h.visited >= H.visitFall * H.DAY) out.fell = 'visit';
    return out;
  };
  /* paying at the sign clears every unpaid week at once (from the pack's gold, given), or nothing. Returns the gold taken. */
  H.payArrears = (h, gold) => { const owed = (h.unpaid || 0) * H.upkeep(h.plan); if (!owed || gold < owed) return 0; h.unpaid = 0; h.retry = null; return owed; };
  /* the owner or a co-owner came by */
  H.visit = (h, now) => { if (now > h.visited) h.visited = now; };

  H.FEE_STAGES = [   // by unpaid weeks
    { id: 'kept', n: 'Well kept' }, { id: 'overdue', n: 'Upkeep overdue' }, { id: 'behind', n: 'Falling behind' }, { id: 'neglected', n: 'Neglected' }, { id: 'fall', n: 'Fallen' }];
  H.VISIT_STAGES = [   // [from day, id, sign]
    [0, 'fresh', null], [30, 'quiet', 'Quiet'], [60, 'abandoned', 'Looks abandoned'], [80, 'close', 'Close to falling'], [90, 'fall', 'Fallen']];
  H.feeStage = unpaid => H.FEE_STAGES[Math.max(0, Math.min(H.unpaidFall, Math.floor(unpaid || 0)))];
  H.visitStage = days => { let s = H.VISIT_STAGES[0]; for (const v of H.VISIT_STAGES) if (days >= v[0]) s = v; return { id: s[1], n: s[2] }; };
  /* the sign: the worse of the two clocks, with the days left before the fall (by either clock) */
  H.condition = (h, now) => {
    const fee = H.feeStage(h.unpaid), vd = (now - h.visited) / H.DAY, vis = H.visitStage(vd);
    const feeLeft = h.unpaid ? Math.max(0, (h.due + (H.unpaidFall - h.unpaid - 1) * H.WEEK - now) / H.DAY) : Infinity;
    const visitLeft = Math.max(0, H.visitFall - vd), left = Math.min(feeLeft, visitLeft);
    const feeRank = H.FEE_STAGES.indexOf(fee), visRank = H.VISIT_STAGES.findIndex(v => v[1] === vis.id);
    const byFee = feeRank > 0 && (feeRank >= visRank || fee.id === 'fall');
    const id = byFee ? fee.id : visRank > 0 ? vis.id : 'kept', n = byFee ? fee.n : visRank > 0 ? vis.n : H.FEE_STAGES[0].n;
    return { id, n, unpaid: h.unpaid || 0, owed: (h.unpaid || 0) * H.upkeep(h.plan), days: Number.isFinite(left) ? Math.ceil(left) : null,
      noNewLockdowns: (h.unpaid || 0) >= 3, warn: id !== 'kept' && id !== 'fresh' };
  };
  /* the login warning to the owner and co-owners (null when there is nothing to say) */
  H.warning = (h, now, near) => {
    const c = H.condition(h, now); if (!c.warn) return null; const p = H.plan(h.plan), name = (p ? p.n : 'house').toLowerCase(), where = near ? ' ' + near : '';
    const days = c.days === null ? '' : c.days <= 1 ? ' It falls within a day.' : ' It falls in ' + c.days + ' days.';
    if (c.unpaid) return 'Your ' + name + where + ' owes ' + c.unpaid + ' week' + (c.unpaid > 1 ? 's' : '') + ' of upkeep (' + c.owed.toLocaleString('en-GB') + ' gold).' + days;
    return 'Your ' + name + where + ' has not seen its owner in ' + Math.floor((now - h.visited) / H.DAY) + ' days.' + days;
  };

  /* ---- MP-08h-04: contents (section 6). A house holds lock downs (an item fixed where it was set down: nobody picks it up, moves
     it or steals it; the owner or a co-owner releases it into their backpack) and secure containers (a container locked down with an
     access level; what is put in it is opened, put and taken only by those the level lets in, checked by the server every time). A
     secure container counts against the plan's secures, not its lock downs; its contents count against its own STORE.BOX. Nothing in a
     house is in anyone's save: the house keeps it (game.house_items). ---- */
  H.STORE = {
    BOX: 125,                  // stacks one secure container holds
    REACH: 2.5,                // metres from a lock down or a secure container to release, open, put or take
    BOXES: ['lockbox'],        // the containers that may be secured (more with the house fittings, MP-08h-10)
    ACCESS: 'coowner'          // a new secure container's access level
  };
  H.isBox = it => !!it && H.STORE.BOXES.includes(it.id);
  /* how many lock downs and secures a house's contents use. list: [{ st: 'down' | 'secure' | 'in' }] */
  H.storeUsed = list => { let down = 0, secure = 0; for (const t of list || []) { if (!t) continue; if (t.st === 'down') down++; else if (t.st === 'secure') secure++; } return { down, secure }; };
  /* whether an item (as the game holds it, and its definition) may go into a house at all: goods only (gold and bank notes belong in
     the bank: the supply audit counts coin with characters, vendors and banks), tradeable (a co-owner can take it back out), empty */
  H.storeItemRefusal = (it, def) => {
    if (!it || !def) return 'That cannot be stored.';
    if (it.id === 'gold' || it.id === 'bank_note' || def.cat === 'coin') return 'Gold belongs in the bank.';
    if (!def.trade) return 'That cannot be left in a house.';
    if (Array.isArray(it.items) && it.items.length) return 'Empty it first.';
    return null;
  };
  /* locking down (secure: as a secure container). o: { role, inside (standing on the floor), dead, pending (the house is not saved
     yet), neglected (H.condition noNewLockdowns), used (H.storeUsed), plan (id), it, def, secure } */
  H.downRefusal = o => {
    if (!o) return 'You cannot do that here.';
    if (o.dead) return 'The dead cannot do that.';
    if (!H.may(o.role, o.secure ? 'secure' : 'down')) return 'Only the owner or a co-owner may ' + (o.secure ? 'secure containers' : 'lock things down') + ' here.';
    if (o.pending) return 'The house is still being saved. Try again in a moment.';
    if (!o.inside) return 'Step inside the house first.';
    if (o.neglected) return 'The house owes three weeks of upkeep: nothing more can be locked down until it is paid.';
    const p = H.plan(o.plan), u = o.used || { down: 0, secure: 0 }; if (!p) return 'This house has no plan.';
    const why = H.storeItemRefusal(o.it, o.def); if (why) return why;
    if (o.secure) {
      if (!H.isBox(o.it)) return 'Only a container can be secured (a tinker\'s lockbox).';
      if (u.secure >= p.secures) return 'This house holds ' + p.secures + ' secure container' + (p.secures === 1 ? '' : 's') + '.';
    } else if (u.down >= p.lockdowns) return 'This house holds ' + p.lockdowns + ' lock downs.';
    return null;
  };
  /* putting into a secure container: o: { role, access, inside, n (stacks in it), it, def, dead } */
  H.putRefusal = o => {
    if (!o) return 'You cannot do that here.';
    if (o.dead) return 'The dead cannot do that.';
    if (!H.secureOpen(o.role, o.access)) return 'That container is locked to you.';
    if (!o.inside) return 'Step inside the house first.';
    const why = H.storeItemRefusal(o.it, o.def); if (why) return why;
    if (H.isBox(o.it)) return 'A container does not go inside another.';
    if ((o.n || 0) >= H.STORE.BOX) return 'It is full (' + H.STORE.BOX + ').';
    return null;
  };
  H.ACCESS_N = { owner: 'the owner', coowner: 'co-owners', friend: 'friends', anyone: 'anyone' };

  /* ---- SBX-2: public houses and rune libraries (docs/design/HOUSING.md section 5.4). A public house is the owner's "doors open to
     all" (flags.open): its sign says so and anyone may walk in; the ban list still holds. A rune library is a rune tome locked down in
     a house: whoever may use it, standing within LIBRARY.REACH of it, may Recall or Gate to its places with their own spell or on one of
     its charges, and may bind their own Recall scrolls into it as charges (a gift to the house). Its places are put in and taken out
     only by releasing it first (the owner or a co-owner). Travel INTO a house is unchanged (section 5.3): a library sends you out. ---- */
  H.LIBRARY = { REACH: 2.5, TOME: 'rune_tome' };
  H.isLibrary = it => !!it && it.id === H.LIBRARY.TOME;
  /* may this character use a house's rune library? o: { role, open (a public house), inside (standing on its floor), near (within
     LIBRARY.REACH of the tome), dead } */
  H.libraryRefusal = o => {
    if (!o || o.role === 'banned') return 'You are banned from this house.';
    if (o.dead) return 'The dead cannot do that.';
    if (!o.open && !H.may(o.role, 'door')) return 'This rune library is for the house\'s own people.';
    if (!o.inside || !o.near) return 'Walk up to the rune tome.';
    return null;
  };
  /* what the sign and the crier call a house: public when its doors are open to all */
  H.isPublic = h => !!(h && h.flags && h.flags.open);

  /* ---- player vendors (UOR-4a, docs/design/VENDORS.md): a hireling in its owner's house that sells the owner's goods while the
     owner is away. Bought as a contract from an architect; placed inside a house its owner or a co-owner holds; stocked by the one
     who placed it (an item from the backpack, a price and a short description each); anyone who may enter the house buys at the
     price shown; the vendor keeps what it takes and draws its wage from that gold once a realm day; when it cannot be paid it quits
     and keeps the goods for its owner, who dismisses it to take everything back. ---- */
  H.VENDOR = {
    CONTRACT: 'vendor_contract',   // the item that becomes a vendor
    PRICE: 1250,                   // the architect's price for a contract (a sink, journal category 'housing')
    WAGE_BASE: 20,                 // gold a realm day, plus
    WAGE_PER: 500,                 //   1 gold a day for every this many gold of goods on show (a full stall costs more to keep)
    DAY: 86400,                    // a wage day in seconds of realm time (downtime never counts)
    GOODS: 60,                     // stacks one vendor shows
    PRICE_MAX: 10000000,           // the highest price a good may carry
    DESC_MAX: 60,                  // a good's description
    NAME_MAX: 24,                  // the vendor's name
    REACH: 3,                      // metres within which one deals with a vendor
    PLACE_REACH: 4,                // the placer stands within this of the spot
    WALL_GAP: 0.6,                 // a vendor stands at least this far inside the walls
    SPACING: 1,                    // metres between two vendors
    PER_PLAN: { cottage_timber: 1, cottage_stone: 1, cottage_whitewash: 1, hall_timber: 2, hall_granite: 2, longhouse_l: 2, tower_stone: 3, keep_stone: 5, castle_stone: 10 },
    NAMES: ['Wenna', 'Cadoc', 'Hesketh', 'Brannoc', 'Ysolde', 'Tamsin', 'Gerent', 'Merryn', 'Jory', 'Lowen', 'Elowen', 'Piran', 'Morwen', 'Kerra', 'Treve', 'Senara', 'Austell', 'Demelza', 'Colan', 'Ia'],
    TITLE: 'hired vendor'
  };
  /* how many vendors a house of this plan holds */
  H.vendorsFor = planId => { const p = H.plan(planId); if (!p) return 0; const n = H.VENDOR.PER_PLAN[planId]; return Number.isSafeInteger(n) ? n : 1; };
  /* the wage for one realm day, from the goods on show ([{ price }]) */
  H.vendorWage = goods => { let t = 0; for (const g of goods || []) if (g && Number.isSafeInteger(g.price) && g.price > 0) t += g.price; return H.VENDOR.WAGE_BASE + Math.floor(t / H.VENDOR.WAGE_PER); };
  /* whole days the vendor's gold pays for at that wage */
  H.vendorDays = (gold, goods) => { const w = H.vendorWage(goods); return w > 0 ? Math.floor(Math.max(0, gold || 0) / w) : 0; };
  H.vendorPriceOk = n => Number.isSafeInteger(n) && n >= 1 && n <= H.VENDOR.PRICE_MAX;
  /* text a player writes: lone surrogate halves (which PostgreSQL's jsonb refuses), control, bidi and zero-width characters go;
     the cut counts code points, so it never splits a character in two */
  const LONE = /[\uD800-\uDFFF]/gu;
  const clean = (s, max) => Array.from(String(s == null ? '' : s).replace(LONE, '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f<>\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g, '').replace(/\s+/g, ' ').trim())
    .slice(0, max).join('').trim();
  H.vendorDesc = s => clean(s, H.VENDOR.DESC_MAX);
  /* a vendor's name: letters, spaces, apostrophes and hyphens only (no commas, so it cannot pass for another's name and title),
     and none of the words that would make it read as a guard, a keeper or a Game Master */
  H.VENDOR.RESERVED = /\b(gm|game ?master|admin|guard|guards|architect|banker|king|lord|lady|scottish|seer|counselor|staff|vendor)\b/i;
  H.vendorName = (s, fallback) => {
    const n = clean(s, H.VENDOR.NAME_MAX);
    if (n && /^\p{L}[\p{L}\p{M}' -]*$/u.test(n) && !H.VENDOR.RESERVED.test(n)) return n;
    return String(fallback || H.VENDOR.NAMES[0]).slice(0, H.VENDOR.NAME_MAX);
  };
  /* is this text well formed (no lone surrogate halves)? the protocol refuses text that is not */
  H.wellFormed = s => typeof s === 'string' && !new RegExp(LONE.source, 'u').test(s);
  /* a first name for a new vendor, steady for its id */
  H.vendorFirstName = id => { let h = 0; const s = String(id || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return H.VENDOR.NAMES[h % H.VENDOR.NAMES.length]; };
  /* whether an item (as the game holds it: { id, qty, items? }, and its definition) may be put up for sale: tradeable, not coin
     (gold is the price; a bank note keeps its own count in the supply audit), not a container with anything in it */
  H.vendorGoodRefusal = (it, def) => {
    if (!it || !def) return 'That cannot be sold.';
    if (it.id === 'gold' || it.id === 'bank_note' || def.cat === 'coin') return 'A vendor sells goods, not coin.';
    if (!def.trade) return 'That cannot be traded.';
    if (Array.isArray(it.items) && it.items.length) return 'Empty it first.';
    return null;
  };
  /* placing: o = { role (the placer's in that house), inside (the spot is on the floor, clear of the walls), dist (placer to spot),
     here (vendors already in that house), cap (H.vendorsFor), near (another vendor within SPACING), dead, pending (the house is not
     saved yet) }. null when it may. */
  H.vendorPlaceRefusal = o => {
    if (!o) return 'You cannot place a vendor here.';
    if (o.dead) return 'The dead cannot hire.';
    if (o.role !== 'owner' && o.role !== 'coowner') return 'A vendor may only be placed in a house you own or co-own.';
    if (o.pending) return 'Your house is still being saved. Try again in a moment.';
    if (!o.inside) return 'Place the vendor on the floor inside, clear of the walls.';
    if (o.dist !== undefined && !(o.dist <= H.VENDOR.PLACE_REACH)) return 'Stand closer to where the vendor should stand.';
    if (o.near) return 'Another vendor already stands there.';
    if ((o.here || 0) >= (o.cap || 0)) return 'This house has room for ' + (o.cap || 0) + ' vendor' + (o.cap === 1 ? '' : 's') + '.';
    return null;
  };
  /* a spot inside a house's floor and at least WALL_GAP from every edge of it */
  H.vendorSpotOk = (rs, x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !H.inside(rs, Math.floor(x), Math.floor(y))) return false;
    const g = H.VENDOR.WALL_GAP; for (const [dx, dy] of [[-g, 0], [g, 0], [0, -g], [0, g], [-g, -g], [g, g], [-g, g], [g, -g]]) if (!H.inside(rs, Math.floor(x + dx), Math.floor(y + dy))) return false;
    return true;
  };
  return H;
});
