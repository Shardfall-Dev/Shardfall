/* Shardfall player ships (SF_SHIPS): the pure rules of docs/design/SHIPS.md (UOR-6, step 1). One file with no DOM, no network,
   no clock and no dice of its own, shared by the game (build.sh puts it into the page), the offline game, the tests and, in
   step 2, the server (the authority online). Every number is a constant here (SHIP.*): tune it here and nowhere else.
   What is in it:
     · the kinds (deeds): small sloop and medium caravel, their hull size, hold, speed and price;
     · geometry: a ship is a rectangle on the sea, centre (x, y) and a facing (0 north, 1 east, 2 south, 3 west of the map),
       length along the bow, beam across; local (a along the bow, b to starboard) ⇄ world; the deck, the planks, the hold,
       the mast and the tillerman's post, and where a body may stand on deck;
     · the sea: which tiles a hull may cover (deep water only, inside the map, clear of the sealed pockets), other ships;
     · placement (on open water beside land you can board from, within reach of the placer), turning and moving one step;
     · orders said aloud to the tillerman (forward, back, left, right, the diagonals, "one" steps, stop, turn left and right,
       come about, raise and drop the anchor) and his answers;
     · wear: the ship's condition from how long its owner has not used it, and when it sinks.
   Times are seconds: of realm time online (the living world's clock, downtime never counts) and of play time offline. */
(function (root, factory) {
  const S = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else root.SF_SHIPS = S;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const S = { VERSION: '1.0.0' };

  /* ---- numbers ---- */
  S.PLACE_REACH = 10;      // the placer stands within this of the ship's centre
  S.BOARD_REACH = 3;       // a plank is used from within this (on land or on deck)
  S.LAND_REACH = 3.5;      // leaving by a plank puts you on standable ground within this of it
  S.HELM_REACH = 3;        // the tillerman hears an order from anyone aboard (the key holder) within this of the deck
  S.HOLD_REACH = 2.2;      // the hold is opened from within this of its hatch (aboard)
  S.NAV_R = 6;             // open water: within NAV_R tiles of water at least NAV_R from any land. Moats, town rivers and narrow creeks
                           // (under about 12 tiles across) are left to boats and ferries; harbours, piers and coasts on the open sea stay
  S.POCKET_GAP = 14;       // tiles kept clear round every sealed pocket (dungeon levels, upper storeys): a ship never sails there
  S.BODY = 0.26;           // a body's radius (shared/collision.js BODY)
  S.SIDE_SPEED = 0.6;      // backing and sliding sideways go at this share of full speed
  S.DAY = 86400;
  S.DECAY_DAYS = 9;        // days unused by its owner before a ship sinks (old-school: "in danger of sinking" near the end)
  S.STAGES = [             // [days unused up to, words shown]
    [1, 'like new'], [3, 'slightly worn'], [5, 'somewhat worn'], [7, 'fairly worn'], [8, 'greatly worn'], [Infinity, 'in danger of sinking']];
  S.KEYS_AT_PLACING = 2;   // one in the pack, one in the bank
  S.MAX_SHIPS = 1;         // ships a character may own at once (one, like a house; more is the owner's call)
  S.BUY_BACK = 0.7;        // the shipwright buys an unplaced deed back for this share

  /* the kinds. L along the bow, B across (odd, so the centre line is a tile's middle); hold: SF.addItem cap; speed: tiles a
     second at full sail (a walk is about 2.7); price: gold at the shipwright */
  S.KINDS = {
    sloop:   { n: 'Small sloop', L: 7, B: 3, hold: { slots: 60, kg: 600 }, speed: 2.6, price: 7500 },
    caravel: { n: 'Caravel', L: 9, B: 3, hold: { slots: 100, kg: 1000 }, speed: 2.6, price: 9500 }
  };
  S.kind = id => Object.prototype.hasOwnProperty.call(S.KINDS, id) ? S.KINDS[id] : null;
  S.deedId = id => 'shipdeed_' + id;
  S.kindOfDeed = itemId => { const m = /^shipdeed_([a-z]+)$/.exec(String(itemId || '')); return m && S.kind(m[1]) ? m[1] : null; };
  /* a short public tag of a key id (32-bit FNV-1a, base 36): a page compares it with its own keys' tags to know it holds the key;
     it cannot be turned back into the key id, and a key id is worth nothing without a key item anyway (online the server makes keys) */
  S.keyTag = keyId => { let h = 0x811c9dc5; const t = String(keyId || ''); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  S.ITEMS = () => Object.keys(S.KINDS).map(k => ({ id: S.deedId(k), n: S.KINDS[k].n + ' deed', kg: 1, cat: 'deed', price: S.KINDS[k].price, shipKind: k }));

  /* ---- geometry ---- */
  S.DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];        // facing 0..3: the bow's direction in world tiles
  S.FACE_N = ['north', 'east', 'south', 'west'];
  const mod4 = f => ((f % 4) + 4) % 4;
  S.bow = f => S.DIRS[mod4(f)];
  S.star = f => { const d = S.DIRS[mod4(f)]; return [-d[1], d[0]]; };     // starboard (the right hand facing the bow)
  S.toLocal = (s, x, y) => { const d = S.bow(s.f), r = S.star(s.f), dx = x - s.x, dy = y - s.y; return [dx * d[0] + dy * d[1], dx * r[0] + dy * r[1]]; };
  S.toWorld = (s, a, b) => { const d = S.bow(s.f), r = S.star(s.f); return [s.x + a * d[0] + b * r[0], s.y + a * d[1] + b * r[1]]; };
  /* the hull's world rectangle [x0, y0, x1, y1] at centre (x, y), facing f */
  S.rect = (kind, x, y, f) => { const k = typeof kind === 'string' ? S.kind(kind) : kind; const hx = (mod4(f) % 2 ? k.L : k.B) / 2, hy = (mod4(f) % 2 ? k.B : k.L) / 2; return [x - hx, y - hy, x + hx, y + hy]; };
  S.inRect = (r, x, y, pad) => { pad = pad || 0; return x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad; };
  S.overlap = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  /* the deck's furniture in local coordinates (a along the bow from the centre, b to starboard): where a body cannot stand */
  S.parts = kind => { const k = typeof kind === 'string' ? S.kind(kind) : kind, h = k.L / 2;
    const fore = k.L >= 9 ? [1.9, -0.3, 2.5, 0.3] : null;     // the caravel's second mast, forward of the main one (measured on her sprite: about 2.2 tiles ahead of the centre); the sloop has one mast
    return {
      mast: [-0.3, -0.3, 0.3, 0.3],                          // [a0, b0, a1, b1]
      fore,                                                  // the foremast, or null on a one-masted hull
      hold: [h - 2.1, -0.75, h - 0.6, 0.75],                  // the hatch, forward
      tiller: [-h, -0.5, -h + 0.9, 0.5],                      // the tillerman's post, aft
      planks: [[0, -k.B / 2], [0, k.B / 2]]                   // port (0) and starboard (1), mid-ships on each side
    }; };
  S.plankAt = (s, i) => { const p = S.parts(s.kind).planks[i]; return S.toWorld(s, p[0], p[1]); };
  S.holdAt = s => { const h = S.parts(s.kind).hold; return S.toWorld(s, (h[0] + h[2]) / 2, 0); };
  S.tillerAt = s => { const t = S.parts(s.kind).tiller; return S.toWorld(s, (t[0] + t[2]) / 2, 0); };
  /* can a body stand at world (x, y) on this ship's deck? (inside the rails, clear of the mast (and the caravel's foremast), hatch and tillerman) */
  S.deckOk = (s, x, y, r) => {
    r = r === undefined ? S.BODY : r; const k = S.kind(s.kind); if (!k) return false; const [a, b] = S.toLocal(s, x, y);
    if (Math.abs(a) > k.L / 2 - r || Math.abs(b) > k.B / 2 - r) return false;
    const P = S.parts(k), hit = q => a + r > q[0] && a - r < q[2] && b + r > q[1] && b - r < q[3];
    return !(hit(P.mast) || (P.fore && hit(P.fore)) || hit(P.hold) || hit(P.tiller));
  };
  S.onDeck = (s, x, y) => S.inRect(S.rect(s.kind, s.x, s.y, s.f), x, y);

  /* ---- the sea ----
     sea: { W, H, water(tx, ty) → deep water a hull may cover, pockets: [[x0, y0, x1, y1], …] sealed areas (exclusive ends) }.
     The game passes its own tile test; the server (step 2) the exported world's. */
  /* openSea(W, H, water) → Uint8Array, 1 where a ship may lie: water(tx, ty) tiles of a body wide enough to sail (owner decision
     2026-12-12 via the coordinator: ships launch and sail in sea and harbour water only, never the castle moat or a town river).
     Two chessboard distance passes: d = tiles to the nearest non-water; c = tiles to the nearest "core" (d >= NAV_R); open = c <= NAV_R.
     A core is NAV_R from land, so the reach of a core never crosses land into a moat behind a wall. Game and server call the same. */
  S.openSea = (W, H, water, R) => {
    R = R || S.NAV_R; const N = W * H, d = new Int32Array(N), BIG = 1 << 20;
    const pass = (a, seed) => {
      for (let i = 0; i < N; i++) a[i] = seed(i);
      for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) { let m = a[i]; if (!m) continue;
        if (x > 0 && a[i - 1] + 1 < m) m = a[i - 1] + 1;
        if (y > 0) { const j = i - W; if (a[j] + 1 < m) m = a[j] + 1; if (x > 0 && a[j - 1] + 1 < m) m = a[j - 1] + 1; if (x < W - 1 && a[j + 1] + 1 < m) m = a[j + 1] + 1; }
        a[i] = m; }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) { let m = a[i]; if (!m) continue;
        if (x < W - 1 && a[i + 1] + 1 < m) m = a[i + 1] + 1;
        if (y < H - 1) { const j = i + W; if (a[j] + 1 < m) m = a[j] + 1; if (x < W - 1 && a[j + 1] + 1 < m) m = a[j + 1] + 1; if (x > 0 && a[j - 1] + 1 < m) m = a[j - 1] + 1; }
        a[i] = m; }
    };
    const wet = new Uint8Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) wet[y * W + x] = water(x, y) ? 1 : 0;
    pass(d, i => wet[i] ? BIG : 0);   // the map's edge is not land: the outer seas stay open
    const c = new Int32Array(N); pass(c, i => wet[i] && d[i] >= R ? 0 : BIG);
    const out = new Uint8Array(N); for (let i = 0; i < N; i++) out[i] = wet[i] && c[i] <= R ? 1 : 0;
    return out;
  };
  S.tileOk = (sea, tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= sea.W || ty >= sea.H) return false;
    for (const p of sea.pockets || []) if (tx >= p[0] - S.POCKET_GAP && tx < p[2] + S.POCKET_GAP && ty >= p[1] - S.POCKET_GAP && ty < p[3] + S.POCKET_GAP) return false;
    return !!sea.water(tx, ty);
  };
  /* why a hull of this kind cannot lie at (x, y) facing f, or null. others: the other ships ({ id, kind, x, y, f }) */
  S.clearRefusal = (sea, kind, x, y, f, others, selfId) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 'nowhere';
    const r = S.rect(kind, x, y, f), e = 0.02;
    for (let ty = Math.floor(r[1] + e); ty <= Math.floor(r[3] - e); ty++) for (let tx = Math.floor(r[0] + e); tx <= Math.floor(r[2] - e); tx++) if (!S.tileOk(sea, tx, ty)) return 'land';
    for (const o of others || []) if (o && o.id !== selfId && S.overlap(r, S.rect(o.kind, o.x, o.y, o.f))) return 'ship';
    return null;
  };

  /* ---- placement ----
     The deed is used from land (or a pier) within PLACE_REACH of the centre; the hull lies whole on deep water, clear of other
     ships, with a plank on the placer's side and standable ground within BOARD_REACH of that plank (so it can be boarded from
     where it lies). The facing is chosen so the side faces the placer: the bow runs along the shore. stand(x, y) → a body can
     stand there on land. Returns { ok, f, reason }. */
  S.place = (sea, kind, x, y, from, stand, others) => {
    const k = S.kind(kind); if (!k) return { ok: false, reason: 'That is not a ship deed.' };
    x = Math.floor(x) + 0.5; y = Math.floor(y) + 0.5;
    if (!from || Math.hypot(x - from.x, y - from.y) > S.PLACE_REACH) return { ok: false, reason: 'That is too far away. Stand on the shore within ' + S.PLACE_REACH + ' paces of the spot.' };
    const dx = from.x - x, dy = from.y - y, order = Math.abs(dx) > Math.abs(dy) ? [0, 2, 1, 3] : [1, 3, 0, 2];   // side towards the placer first
    let why = 'land';
    for (const f of order) {
      const w = S.clearRefusal(sea, k, x, y, f, others); if (w) { why = w === 'ship' ? 'ship' : why; continue; }
      const s = { kind, x, y, f };
      for (let i = 0; i < 2; i++) { const p = S.plankAt(s, i); if (S.landNear(p[0], p[1], S.BOARD_REACH, stand)) return { ok: true, f, x, y }; }
      why = 'noland';
    }
    return { ok: false, reason: why === 'ship' ? 'Another ship lies there.' : why === 'noland' ? 'Place it beside a pier or the shore, so it can be boarded.' : 'A ship needs open, deep water there, clear of land and sealed places.' };
  };
  /* the nearest standable point within reach of (x, y): rings of 16 points, nearest first; null if none */
  S.landNear = (x, y, reach, stand) => {
    for (let r = 0.75; r <= reach + 1e-9; r += 0.5) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (stand(px, py)) return [px, py]; }
    return null;
  };
  /* a free spot on deck for someone boarding from (fx, fy): next to the nearest plank, then anywhere amidships */
  S.boardSpot = (s, fx, fy, taken) => {
    const k = S.kind(s.kind), pl = [0, 1].map(i => S.parts(k).planks[i]).sort((p, q) => { const a = S.toWorld(s, p[0], p[1]), b = S.toWorld(s, q[0], q[1]); return Math.hypot(a[0] - fx, a[1] - fy) - Math.hypot(b[0] - fx, b[1] - fy); });
    const cand = [];
    for (const p of pl) { const sb = Math.sign(p[1]); for (const a of [0.8, -0.8, 1.6, -1.6, 0.8 * 3, -0.8 * 3]) cand.push([a, sb * 0.7]); for (const a of [0.8, -0.8, 1.6, -1.6]) cand.push([a, 0]); }
    for (const [a, b] of cand) { const [x, y] = S.toWorld(s, a, b); if (S.deckOk(s, x, y) && !(taken || []).some(t => Math.hypot(t[0] - x, t[1] - y) < 0.55)) return [x, y]; }
    for (const [a, b] of cand) { const [x, y] = S.toWorld(s, a, b); if (S.deckOk(s, x, y)) return [x, y]; }
    return null;
  };

  /* ---- sailing ----
     a ship's live state: { id, kind, x, y, f, anchor (true: down), cmd: null or an order's move ('fwd', 'back', 'left', 'right',
     'fl', 'fr', 'bl', 'br'), left: tiles still to go for a "one" order (undefined: until stopped) } */
  S.MOVES = { fwd: [1, 0], back: [-1, 0], left: [0, -1], right: [0, 1], fl: [1, -1], fr: [1, 1], bl: [-1, -1], br: [-1, 1] };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);   // never an inherited name (QA-008: "constructor")
  S.move = c => own(S.MOVES, c) ? S.MOVES[c] : null;
  S.SWEEP = 0.5;           // the longest stretch of one step checked as a whole: a long step (a slow frame offline) is checked along its way
  /* one step of dt seconds: { dx, dy, stop: null | 'blocked' | 'arrived' }; the ship's x, y change only when the new place is clear.
     dx, dy are always where she ended minus where she began (QA-001: the snap after a "one" order is part of her move, so whoever
     is carried by them stays on the same spot of her deck) */
  S.step = (s, dt, sea, others) => {
    const m = S.move(s.cmd); if (s.anchor || !m) return { dx: 0, dy: 0, stop: null };
    const k = S.kind(s.kind), len = Math.hypot(m[0], m[1]), sp = k.speed * (s.cmd === 'fwd' ? 1 : S.SIDE_SPEED);
    let dist = sp * dt; if (s.left !== undefined) dist = Math.min(dist, s.left);
    const d = S.bow(s.f), r = S.star(s.f), ux = (m[0] * d[0] + m[1] * r[0]) / len, uy = (m[0] * d[1] + m[1] * r[1]) / len;
    const x0 = s.x, y0 = s.y, n = Math.max(1, Math.ceil(dist / S.SWEEP));
    for (let i = 1; i <= n; i++) if (S.clearRefusal(sea, s.kind, x0 + ux * dist * i / n, y0 + uy * dist * i / n, s.f, others, s.id)) { s.cmd = null; delete s.left; return { dx: 0, dy: 0, stop: 'blocked' }; }
    s.x = x0 + ux * dist; s.y = y0 + uy * dist;
    if (s.left !== undefined) { s.left -= dist; if (s.left <= 1e-6) { s.cmd = null; delete s.left; S.snap(s, sea, others); return { dx: s.x - x0, dy: s.y - y0, stop: 'arrived' }; } }
    return { dx: s.x - x0, dy: s.y - y0, stop: null };
  };
  /* to the nearest tile middle (after a "one" order, and before turning) when that place is clear */
  S.snap = (s, sea, others) => { const x = Math.floor(s.x) + 0.5, y = Math.floor(s.y) + 0.5; if (!sea || !S.clearRefusal(sea, s.kind, x, y, s.f, others, s.id)) { s.x = x; s.y = y; } };
  /* turning by q quarter turns (1 right, -1 left, 2 about) round the centre: null when blocked, else the function that carries a
     point aboard to its new place (the ship's x, y, f are changed) */
  S.turn = (s, q, sea, others) => {
    const f2 = mod4(s.f + q); if (S.clearRefusal(sea, s.kind, s.x, s.y, f2, others, s.id)) return null;
    const old = { kind: s.kind, x: s.x, y: s.y, f: s.f }; s.f = f2;
    return (x, y) => { const [a, b] = S.toLocal(old, x, y); return S.toWorld(s, a, b); };
  };

  /* ---- orders said aloud (old-school: the tillerman obeys whoever holds the key and stands aboard) ----
     parse(text) → { op, move?, one?, q? } or null. op: 'move', 'stop', 'turn', 'anchor' (down: true/false) */
  const ONE = /\s+one$/;
  const MOVE_WORDS = { forward: 'fwd', ahead: 'fwd', 'full ahead': 'fwd', 'go forward': 'fwd', back: 'back', backward: 'back', backwards: 'back', astern: 'back', 'go back': 'back',
    left: 'left', right: 'right', 'forward left': 'fl', 'forward right': 'fr', 'back left': 'bl', 'back right': 'br' };
  S.parse = text => {
    let t = String(text || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!t || t.length > 40) return null;
    t = t.replace(/^(tillerman|helmsman|helm)\s+/, '');
    if (['stop', 'halt', 'furl sail', 'all stop', 'hold'].includes(t)) return { op: 'stop' };
    if (['turn left', 'turn port', 'port'].includes(t)) return { op: 'turn', q: -1 };
    if (['turn right', 'turn starboard', 'starboard'].includes(t)) return { op: 'turn', q: 1 };
    if (['come about', 'turn around', 'about'].includes(t)) return { op: 'turn', q: 2 };
    if (['drop anchor', 'lower anchor', 'anchor'].includes(t)) return { op: 'anchor', down: true };
    if (['raise anchor', 'weigh anchor', 'lift anchor'].includes(t)) return { op: 'anchor', down: false };
    const one = ONE.test(t), base = t.replace(ONE, '').replace(/^one\s+/, ''), mv = own(MOVE_WORDS, base) ? MOVE_WORDS[base] : null;
    if (mv) return { op: 'move', move: mv, one: one || /^one\s+/.test(t) };
    return null;
  };
  S.LINES = {
    aye: 'Aye, captain.', stop: 'Aye, captain, we have stopped.', blocked: 'Hard aground, captain! We cannot go that way.', arrived: 'Aye, captain, we are there.',
    anchorDown: 'The anchor is down, captain.', anchorDropped: 'Anchor\'s down, captain.', anchorRaised: 'Anchor\'s up, captain.', anchorUp: 'The anchor is already up, captain.', anchorAlready: 'The anchor is already down, captain.',
    cantTurn: 'There is no room to turn here, captain.', notCaptain: 'I take my orders from the captain.', decay: 'This ship is {c}.'
  };
  /* what an order does to a ship: { line, turn? } (the caller carries the people aboard when turn is set) */
  S.order = (s, o, sea, others) => {
    if (o.op === 'anchor') { if (o.down) { if (s.anchor) return { line: S.LINES.anchorAlready }; s.anchor = true; s.cmd = null; delete s.left; return { line: S.LINES.anchorDropped }; }
      if (!s.anchor) return { line: S.LINES.anchorUp }; s.anchor = false; return { line: S.LINES.anchorRaised }; }
    if (o.op === 'stop') { s.cmd = null; delete s.left; return { line: S.LINES.stop }; }
    if (s.anchor) return { line: S.LINES.anchorDown };
    if (o.op === 'turn') { const was = { x: s.x, y: s.y }; S.snap(s, sea, others); const fn = S.turn(s, o.q, sea, others); if (!fn) { s.x = was.x; s.y = was.y; return { line: S.LINES.cantTurn }; }
      s.cmd = null; delete s.left; const dx = s.x - was.x, dy = s.y - was.y; return { line: S.LINES.aye, turn: (x, y) => fn(x + dx, y + dy) }; }
    if (o.op === 'move' && S.move(o.move)) { s.cmd = o.move; if (o.one) s.left = 1; else delete s.left; return { line: S.LINES.aye }; }
    return { line: null };
  };

  /* ---- wear ---- days(s, now): whole and part days since the owner last used it; condition words; sunk? */
  S.days = (s, now) => Math.max(0, (now - (Number.isFinite(s.used) ? s.used : now)) / S.DAY);
  S.condition = (s, now) => { const d = S.days(s, now); for (const [lim, w] of S.STAGES) if (d < lim) return w; return S.STAGES[S.STAGES.length - 1][1]; };
  S.sinks = (s, now) => S.days(s, now) >= S.DECAY_DAYS;

  /* ---- the saved shape: a clean copy of what may be stored, or null when the row is unusable ---- */
  S.clean = o => {
    if (!o || typeof o !== 'object') return null; const k = S.kind(o.kind); if (!k) return null;
    if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isInteger(o.f) || o.f < 0 || o.f > 3) return null;
    if (typeof o.id !== 'string' || !/^[a-z0-9_-]{1,32}$/i.test(o.id)) return null;
    return { id: o.id, kind: o.kind, x: o.x, y: o.y, f: o.f, anchor: o.anchor !== false, planks: [!!(o.planks && o.planks[0]), !!(o.planks && o.planks[1])], locked: !!o.locked,
      keyId: typeof o.keyId === 'string' ? o.keyId : null, name: String(o.name || k.n).slice(0, 40), owner: typeof o.owner === 'string' ? o.owner : null,
      used: Number.isFinite(o.used) ? o.used : 0, hold: Array.isArray(o.hold) ? o.hold : [] };
  };
  return S;
});
