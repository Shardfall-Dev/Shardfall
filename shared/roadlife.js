/* Shardfall Living World part 2 (SF_ROADLIFE): random encounters on the roads and in the wilds, travelling bards and town criers.
   Design: docs/design/LIVING_WORLD_2.md. One pure file (no DOM, no network, no clock of its own) shared by the game (build.sh puts it
   into the page; src/roadlife.js runs it offline) and the server (server/src/world/roadlife.ts runs it online), so both sides make the
   same choices from the same inputs:
     · bards: where a bard is follows from the world clock alone (absolute game hours, day × 24 + hour). Each bard keeps a circuit of
       venues (an inn's hall or a market); at each one it plays for a few game hours, then walks the road to the next in a fixed number
       of game hours. The roads themselves (polylines of standable ground) are the game's, searched once by the game and exported for
       the server (server/data/townsfolk.json roadlife), so a bard is at the same venue or the same point of the same road in both;
     · criers: one in each town, at its market. Every CRY.every seconds, with someone in earshot, a call: the hour, the latest news
       of the realm (a raid on the merchant, a camp cleared, a boss slain, a guild war, a murder, wild beasts or brigands on a road),
       a ship expected in a port town (a fixed timetable of the clock), or a line of the town's own;
     · encounters: the wild land is cut into ENC.cell-metre cells, each with a code (danger band by distance from the nearest town
       shrine, the land's kind, and whether it lies in Abeerdoom's starter grounds) worked out by the game and exported. For every
       ENC.slot seconds of the world clock a cell with a character in it rolls once (encRoll, a hash, no dice stream): nothing, or one
       encounter, people (pilgrims, a pedlar, a lost traveller), a herd, a pack of beasts or brigands, by the band and the land. The
       starter grounds only ever roll the peaceful kinds and single starter-fair beasts (owner rule 2026-12-03).
   Our own names throughout (UO in spirit, never its names). */
(function (root, factory) {
  const R = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.SF_ROADLIFE = R;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const RL = { VERSION: '1.0.0' };
  /* FNV-1a 32-bit, the same everywhere (as SF.WARDROBE.hash32) */
  const hash = s => { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  const unit = s => hash(s) / 4294967296;
  RL.hash = hash; RL.unit = unit;
  const pickOf = (list, s) => list[hash(s) % list.length];
  RL.pickOf = pickOf;
  /* absolute game hours: the world clock's day (1-based, SIM clock dayAt) and hour */
  RL.absHours = (day, hour) => (Math.max(1, day) - 1) * 24 + hour;

  /* ---------------- travelling bards ---------------- */
  /* a venue is 'town:inn' (the hall of the town: its inn, or its hall), 'town:market', or 'town:<building role>' (one inn of a big town). stops: [venue, game hours played there,
     game hours on the road to the next]. A circuit loops. The game works out each venue's spot and each road. */
  RL.BARDS = [
    { id: 'merrow', name: 'Merrow Quill, bard', look: 'musician', stops: [['abeerdoom:market', 1.5, .05], ['abeerdoom:ab_kingsrest_inn', 2.5, .1], ['abeerdoom:ab_gull_inn', 2, .1]],
      songs: ['The Ballad of the Crown and Stag', 'Lord Scottish and the Long Winter', 'The Miller of the Exchange Bridge', 'Two Ravens on the Castle Wall'] },
    { id: 'elsbet', name: 'Elsbet Larkin, bard', look: 'musician', stops: [['mynoc:inn', 2.5, .05], ['mynoc:market', 1.5, 1], ['vespar:market', 1.5, .06], ['vespar:inn', 2.5, 1.05]],
      songs: ['The Ore Carter\'s Lament', 'Down the Cart Road', 'Twelve Picks and a Lantern', 'The River Bridge at Dawn'] },
    { id: 'tamsin', name: 'Sabeth Reedpipe, bard', look: 'musician', stops: [['moonglen:market', 2, .09], ['moonglen:inn', 3, .09]],
      songs: ['The Crescent Over the Water', 'A Lantern for the Tower', 'The Scholar Who Married the Sea'] },
    { id: 'odo', name: 'Quentin Fennick, bard', look: 'musician', stops: [['southwatch:market', 2.5, 1.45], ['vespar:vespar_fishhall', 2, 1.45]],
      songs: ['The Watch on the Southern Road', 'Barley in the Rain', 'The Heath at Midnight'] },
    { id: 'wynn', name: 'Wynn Harrowgate, bard', look: 'musician', stops: [['skara:market', 2, .05], ['skara:inn', 3, .05]],
      songs: ['The Oak and the Arrow', 'The Ferryman\'s Daughter', 'Bowstrings and Barley'] }];
  RL.BARD_PACE = .55;          // nominal walking pace as a share of SF.WALK (the townsfolk's); a road's hours are fixed, so the true pace is length / time
  RL.BARD_LINES = ['♪ {song} ♪', '♪ {song}, a song for the road! ♪', 'A coin for the bard? Thank you kindly.', 'Gather round, gather round!', '♪ …and the night came down on {town}… ♪', 'Another? Very well!'];
  RL.BARD_ROAD = ['On to {next}. They pay better there.', 'The road is long, the song is longer.', 'Hum along if you know it, friend.', '♪ Walking, walking, down the cart road… ♪'];
  RL.BARD_EVERY = 18;          // seconds between two lines while playing, with someone in earshot
  RL.cycleOf = b => b.stops.reduce((a, s) => a + s[1] + s[2], 0);
  /* where a bard is at absolute game hour h: playing at stop i, or on the road from stop i to the next, f of the way along */
  RL.bardAt = (b, h) => {
    const C = RL.cycleOf(b); let t = ((h % C) + C) % C;
    for (let i = 0; i < b.stops.length; i++) {
      const s = b.stops[i];
      if (t < s[1]) return { i, phase: 'play', venue: s[0], f: 0, left: s[1] - t };
      t -= s[1];
      if (t < s[2]) return { i, phase: 'road', venue: s[0], next: b.stops[(i + 1) % b.stops.length][0], f: t / s[2], left: s[2] - t };
      t -= s[2];
    }
    return { i: 0, phase: 'play', venue: b.stops[0][0], f: 0, left: b.stops[0][1] };
  };
  RL.roadKey = (b, i) => b.id + ':' + i;   // the road from stop i to stop i + 1
  /* a point f of the way along a polyline [[x, y], …], and the direction it faces there */
  RL.along = (road, f) => {
    if (!road || !road.length) return null; if (road.length === 1) return { x: road[0][0], y: road[0][1], dx: 0, dy: 1, len: 0 };
    let L = 0; for (let i = 1; i < road.length; i++) L += Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    let want = Math.max(0, Math.min(1, f)) * L;
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1], c = road[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (want <= l || i === road.length - 1) { const k = l > 0 ? Math.min(1, want / l) : 0; return { x: a[0] + (c[0] - a[0]) * k, y: a[1] + (c[1] - a[1]) * k, dx: c[0] - a[0], dy: c[1] - a[1], len: L }; }
      want -= l;
    }
    return null;
  };
  RL.lengthOf = road => { let L = 0; for (let i = 1; i < (road || []).length; i++) L += Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]); return L; };
  RL.townOfVenue = v => String(v).split(':')[0];
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] !== undefined ? o[k] : '');
  RL.fill = fill;
  /* the line a bard says at world second `sec` (one every BARD_EVERY s), playing or on the road */
  RL.bardLine = (b, at, sec, townName) => {
    const k = Math.floor(sec / RL.BARD_EVERY), song = pickOf(b.songs, b.id + ':' + Math.floor(sec / 240));
    const o = { song, town: townName(RL.townOfVenue(at.venue)), next: at.next ? townName(RL.townOfVenue(at.next)) : '' };
    const near = at.phase === 'road' && (at.f > .8 || RL.townOfVenue(at.next) === RL.townOfVenue(at.venue));   // coming in (or only crossing the town): not "On to Abeerdoom" in Abeerdoom's square
    return fill(pickOf(at.phase === 'play' ? RL.BARD_LINES : near ? RL.BARD_ROAD.slice(1) : RL.BARD_ROAD, b.id + ':' + k), o);
  };

  /* ---------------- town criers ---------------- */
  RL.CRIERS = { abeerdoom: 'Rowan Holloway, town crier', mynoc: 'Gilda Stonecall, town crier', vespar: 'Piers Ashby, town crier', skara: 'Wenna Thatcher, town crier',
    moonglen: 'Halden Vane, town crier', quay: 'Hob Saltry, town crier', southwatch: 'Teodric Dale, town crier' };
  RL.CRY = { every: 40, hear: 18, newsHours: 6, keep: 24 };   // seconds between calls; earshot; news is called for this many game hours; at most this many kept
  const HOURS = ['Midnight', 'One o\'clock', 'Two o\'clock', 'Three o\'clock', 'Four o\'clock', 'Five o\'clock', 'Six o\'clock', 'Seven o\'clock', 'Eight o\'clock', 'Nine o\'clock', 'Ten o\'clock', 'Eleven o\'clock',
    'Noon', 'One o\'clock', 'Two o\'clock', 'Three o\'clock', 'Four o\'clock', 'Five o\'clock', 'Six o\'clock', 'Seven o\'clock', 'Eight o\'clock', 'Nine o\'clock', 'Ten o\'clock', 'Eleven o\'clock'];
  /* the nearest hour: at two minutes to nine the call is nine, not eight (the clock on the map is in sight) */
  RL.hourCall = (hour, townName) => {
    const h = Math.floor((((hour + .5) % 24) + 24) % 24), night = h < 5 || h >= 21;
    return 'Oyez! ' + HOURS[h] + (night ? ', and the watch is set in ' + townName + '!' : h === 12 ? ' in ' + townName + ', and all\'s well!' : h < 7 ? ', and dawn over ' + townName + '!' : ', and all\'s well in ' + townName + '!');
  };
  RL.FLAVOUR = {
    abeerdoom: ['By order of Lord Scottish, the gates close at dusk!', 'The King\'s Mine seeks strong backs. Ask at the mine yard!', 'Mind your purses on the Exchange Bridge!', 'The Royal Docks take cargo for Vespar!'],
    mynoc: ['The forge yard buys ore by the load!', 'The shift changes at two. Make way for the miners!', 'Fresh bread at the tavern, and ale to wash it down!'],
    vespar: ['The river bridge is open to carts!', 'Boats for Moonglen and the Quay leave from the docks!', 'The market is open till dusk!'],
    skara: ['The ferry runs while the light holds!', 'Bowyers wanted! Good yew comes in from the woods!', 'Mind the wolves past the fields!'],
    moonglen: ['The tower library is open to scholars!', 'Reagents fresh from the marsh!', 'Mind the tide on the causeway!'],
    quay: ['The Quay forge takes apprentices!', 'Boats for Vespar from the long pier!', 'Bind at the shrine before you sail!'],
    southwatch: ['The watch needs riders for the southern road!', 'Water and bread for travellers at the gate!', 'Beasts on the heath! Travel in company!'] };
  RL.UNWALLED = { southwatch: 1 };   // no inn, and no watch to keep the peace: its crier promises neither
  RL.FLAVOUR_INN = ['Keep your blades sheathed in town, by order of the watch!', 'Rooms to let at the inn, clean straw, no fleas!'];
  RL.FLAVOUR_ANY = ['Hear ye, hear ye!', 'Lost: one grey mule, answers to Turnip. Reward at the market!'];
  /* ships expected in the ports, on a timetable of the clock: [town, ship, from, hour of arrival] */
  RL.SHIPS = [['abeerdoom', 'the Gilded Heron', 'Vespar', 10], ['abeerdoom', 'the Saltwind', 'the Quay', 16], ['vespar', 'the Moon Barge', 'Moonglen', 9],
    ['vespar', 'the Gilded Heron', 'Abeerdoom', 15], ['quay', 'the Saltwind', 'Abeerdoom', 11], ['moonglen', 'the Moon Barge', 'Vespar', 14]];
  const capAll = s => s.replace(/(^|[!?.] )([a-z])/g, (_, a, b) => a + b.toUpperCase());   // "the Saltwind" and "the Slate Warden" open a sentence with a capital
  RL.shipLine = (town, hour) => {
    const h = ((hour % 24) + 24) % 24;
    for (const [t, ship, from, at] of RL.SHIPS) if (t === town && h >= at - 2 && h < at + 1) return capAll(h < at ? `A sail on the water! ${ship} from ${from} is sighted, due at the docks by ${HOURS[at].toLowerCase()}!` : `${ship} is in from ${from}! Goods on the quay!`);
    return null;
  };
  /* news of the realm: { k, t (absolute game hours), …detail } → what a crier calls. Kinds:
     raid {road}, camp {camp}, boss {boss, place}, war {a, b}, murder {victim}, enc {what, near}, expedition {party, place}, house {name, near, lib} (SBX-2) */
  RL.newsLine = (n, townName) => { const s = newsText(n, townName); return s && capAll(s); };
  const newsText = (n, townName) => {
    switch (n.k) {
      case 'raid': return `Hear ye! Brigands fell upon the merchant's cart on the ${n.road || 'cart road'}! Travel armed!`;
      case 'camp': return `Hear ye! ${n.camp || 'A camp of brigands'} has been cleared by brave hands! The roads are safer for it!`;
      case 'boss': return `Hear ye! ${n.boss || 'A terrible beast'} has fallen${n.place ? ' in ' + n.place : ''}! Glory to the slayers!`;
      case 'war': return `Hear ye! The guild ${n.a} has declared war on ${n.b}! Keep clear of their quarrel!`;
      case 'murder': return `Murder! ${n.victim || 'An innocent soul'} was slain${n.near ? ' near ' + townName(n.near) : ''}! The guards seek the killer!`;
      case 'enc': return `Travellers report ${n.what} on the road${n.near ? ' near ' + townName(n.near) : ''}! Go in company!`;
      case 'expedition': return `Hear ye! ${n.party || 'A band of adventurers'} is back from ${n.place || 'the deeps'} with tales to tell!`;
      case 'house': return `Hear ye! ${n.name || 'A house'}${n.near ? ' near ' + townName(n.near) : ''} stands open to all${n.lib ? ', with a rune library for travellers' : ''}! Visitors welcome!`;   // SBX-2: a public house
    }
    return null;
  };
  RL.newsOk = n => !!n && typeof n === 'object' && typeof n.k === 'string' && Number.isFinite(n.t) && RL.newsLine(n, x => x) !== null;
  /* keep the newest CRY.keep items */
  RL.addNews = (list, n) => {
    if (!RL.newsOk(n)) return list; const line = RL.newsLine(n, x => x);
    if (list.some(o => n.t - o.t < 1 && RL.newsLine(o, x => x) === line)) return list;   // the same news within the game hour is told once
    list.push(n); while (list.length > RL.CRY.keep) list.shift(); return list;
  };
  /* the call at world second `sec`: k = the call's number. A third are the hour, a third the news (the k-th most recent that is fresh, in
     turn), a third a ship due in port or a line of the town's own; with no fresh news, its turn goes to a ship or a line */
  RL.crierLine = (town, townName, hour, absH, sec, news) => {
    const k = Math.floor(sec / RL.CRY.every), name = townName(town), turn = k % 3;
    if (turn === 0) return RL.hourCall(hour, name);
    const fresh = (news || []).filter(n => absH - n.t <= RL.CRY.newsHours && absH >= n.t - .01);
    if (turn === 1 && fresh.length) { const n = fresh[fresh.length - 1 - (Math.floor(k / 3) % fresh.length)]; return RL.newsLine(n, townName); }
    const ship = RL.shipLine(town, hour); if (ship && k % 2 === 0) return ship;
    return pickOf((RL.FLAVOUR[town] || []).concat(RL.FLAVOUR_ANY, RL.UNWALLED[town] ? [] : RL.FLAVOUR_INN), town + ':' + k);
  };

  /* ---------------- encounters ---------------- */
  RL.ENC = { cell: 48, slot: 150, life: 240, near: 200, mid: 420, starter: 350, peopleR: [20, 26], beastR: [22, 30],
    chance: [0, .38, .46, .52],   // by band
    hear: 12, every: 22 };          // people's lines: in earshot, at most this often
  RL.KINDS = ['forest', 'plains', 'swamp', 'mountain'];
  /* a cell's code: 0 nothing (town ground, water, a dungeon or other sealed pocket), else band (1 near, 2 mid, 3 far) + 4 × kind + 16 × starter */
  RL.code = (band, kind, starter) => band ? band + 4 * Math.max(0, RL.KINDS.indexOf(kind)) + (starter ? 16 : 0) : 0;
  RL.decode = c => c ? { band: c & 3, kind: RL.KINDS[(c >> 2) & 3], starter: !!(c & 16) } : null;
  RL.bandOf = d => d < RL.ENC.near ? 1 : d < RL.ENC.mid ? 2 : 3;
  /* the beasts by land and band: [type, min, max] */
  RL.PACKS = {
    forest: [[['timber_wolf', 2, 3]], [['dire_wolf', 2, 3], ['black_bear', 1, 1]], [['troll', 1, 2], ['orc', 3, 4], ['dread_spider', 1, 1]]],
    plains: [[['grey_wolf', 2, 3], ['hound', 2, 3]], [['grey_wolf', 3, 4], ['hound', 3, 4]], [['ogre', 1, 1], ['orc', 3, 4], ['grey_wolf', 4, 5]]],
    swamp: [[['spider', 1, 2]], [['ratman', 2, 3], ['lizardman', 2, 3]], [['lizardman', 3, 4], ['giant_serpent', 1, 1]]],
    mountain: [[['grey_wolf', 2, 3]], [['harpy', 2, 3], ['dire_wolf', 2, 3]], [['troll', 1, 2], ['harpy', 3, 4], ['ettin', 1, 1]]] };
  RL.HERDS = { forest: [['deer', 3, 5], ['great_hart', 2, 3], ['boar', 2, 3]], plains: [['deer', 3, 5], ['horse', 2, 4], ['sheep', 3, 5]], swamp: [['hare', 2, 4]], mountain: [['deer', 2, 4], ['hare', 2, 3]] };
  RL.STARTER_FAIR = ['grey_wolf', 'timber_wolf'];   // the only beasts in the starter grounds, one at a time (WILDS_STARTER.fair)
  RL.BANDITS = [['bandit', 2, 2], ['bandit', 2, 3], ['bandit', 3, 4]];   // by band
  /* weights by band [near, mid, far] */
  RL.WEIGHTS = { pilgrims: [3, 2, 1], pedlar: [3, 2, 1], lost: [2, 1, 1], herd: [3, 2, 1], pack: [2, 3, 4], bandits: [0, 3, 3] };
  RL.PEACEFUL = { pilgrims: 1, pedlar: 1, lost: 1, herd: 1 };
  /* every creature type an encounter can bring (the server's enc:<type> spawners) */
  RL.encTypes = () => { const s = new Set(); for (const k in RL.PACKS) for (const b of RL.PACKS[k]) for (const r of b) s.add(r[0]); for (const k in RL.HERDS) for (const r of RL.HERDS[k]) s.add(r[0]); for (const r of RL.BANDITS) s.add(r[0]); return [...s].sort(); };
  RL.PEOPLE = {
    pilgrims: { role: 'pilgrim', n: [2, 3], names: ['Brother Anselm', 'Sister Ottilie', 'Brother Cael', 'Sister Wenna', 'Brother Tobiah', 'Sister Maelis', 'Brother Hew'], tag: 'pilgrim',
      lines: ['Blessings on the road, friend.', 'We walk to the shrine at {town}.', 'Seven shrines, seven summers. This is our fourth.', 'Light keep you, traveller.'] },
    pedlar: { role: 'pedlar', n: [1, 1], names: ['Jory Tinwhistle', 'Marta Pinsworth', 'Old Abner Sack', 'Fenwick Lacey'], tag: 'pedlar',
      lines: ['Pins, ribbons, pots and news! The news is free.', 'Bound for {town}. Best market this side of the river.', '{rumour}', 'Buy nothing, then. But hear this: {rumour}'] },
    lost: { role: 'traveller', n: [1, 1], names: ['Corbin Hale-of-nowhere', 'Ysa the cooper', 'Dunstan Moor', 'Petra Quillon'], tag: 'traveller',
      lines: ['Pardon! Is this the way to {town}? I\'ve walked in circles for hours.', 'These trees all look the same…', 'Ah, {town} is that way? Bless you!', 'If I see that crossroads one more time…'] } };
  RL.BANDIT_LINES = ['Your purse or your life!', 'Stand and deliver!', 'Nice boots. Hand them over.', 'Ambush! Take them!'];
  const span = (min, max, s) => min + hash(s) % (max - min + 1);
  /* the roll of cell (cx, cy) in slot (world seconds / ENC.slot): null, or { kind, people?: { role, names[], tag }, beasts?: [[type, n]], ang, seed } */
  RL.encRoll = (code, cx, cy, slot) => {
    const c = RL.decode(code); if (!c) return null;
    const seed = 'enc:' + cx + ',' + cy + ':' + slot;
    if (unit(seed + ':go') >= RL.ENC.chance[c.band]) return null;
    const bi = c.band - 1, kinds = Object.keys(RL.WEIGHTS).filter(k => !c.starter || RL.PEACEFUL[k] || k === 'pack');
    const tot = kinds.reduce((a, k) => a + RL.WEIGHTS[k][bi], 0); if (!tot) return null;
    let r = unit(seed + ':kind') * tot, kind = kinds[kinds.length - 1];
    for (const k of kinds) { r -= RL.WEIGHTS[k][bi]; if (r < 0) { kind = k; break; } }
    const ang = unit(seed + ':ang') * Math.PI * 2, out = { kind, ang, seed };
    if (RL.PEOPLE[kind]) {
      const P = RL.PEOPLE[kind], n = span(P.n[0], P.n[1], seed + ':n'), names = [], first = hash(seed + ':nm');
      for (let i = 0; i < n; i++) names.push(P.names[(first + i) % P.names.length]);
      out.people = { role: P.role, names, tag: P.tag };
    } else if (kind === 'herd') { const h = pickOf(RL.HERDS[c.kind], seed + ':h'); out.beasts = [[h[0], span(h[1], h[2], seed + ':hn')]]; }
    else if (kind === 'pack') {
      if (c.starter) out.beasts = [[pickOf(RL.STARTER_FAIR, seed + ':sf'), 1]];
      else { const p = pickOf(RL.PACKS[c.kind][bi], seed + ':p'); out.beasts = [[p[0], span(p[1], p[2], seed + ':pn')]]; }
    } else if (kind === 'bandits') { const b = RL.BANDITS[bi]; out.beasts = [[b[0], span(b[1], b[2], seed + ':bn')]]; }
    return out;
  };
  /* the cell of a point, and its code from the exported grid { w, h, cell, codes } */
  RL.cellOf = (x, y) => [Math.floor(x / RL.ENC.cell), Math.floor(y / RL.ENC.cell)];
  RL.codeAt = (grid, cx, cy) => grid && cx >= 0 && cy >= 0 && cx < grid.w && cy < grid.h ? grid.codes[cy * grid.w + cx] | 0 : 0;
  /* what the encounter is called in the news (beasts and brigands only) */
  RL.plural = w => /man$/.test(w) ? w.replace(/man$/, 'men') : /f$/.test(w) ? w.replace(/f$/, 'ves') : /[^aeiou]y$/.test(w) ? w.replace(/y$/, 'ies') : /(s|x|ch|sh)$/.test(w) ? w + 'es' : w + 's';
  RL.encNews = (e, names) => { if (e.kind === 'bandits') return 'brigands'; if (e.kind !== 'pack' || !e.beasts) return null; const [type, n] = e.beasts[0], w = String(names[type] || type.replace(/_/g, ' ')).toLowerCase();
    return n > 1 ? (n > 2 ? 'a pack of ' : 'a pair of ') + RL.plural(w) : 'a lone ' + w; };
  /* a person's line: n-th line of their kind, filled */
  RL.personLine = (tag, k, seed, o) => { const P = RL.PEOPLE[tag === 'traveller' ? 'lost' : tag === 'pilgrim' ? 'pilgrims' : 'pedlar']; return fill(pickOf(P.lines, seed + ':' + k), o); };
  /* a walker's step towards (gx, gy): straight on if it can stand there, else 45° either side, else 90°; null if boxed in */
  RL.stepToward = (canStand, x, y, gx, gy, s) => {
    const dx = gx - x, dy = gy - y, l = Math.hypot(dx, dy); if (l < 1e-6) return null; const k = Math.min(s, l) / l;
    for (const a of [0, .785, -.785, 1.571, -1.571]) { const c = Math.cos(a), sn = Math.sin(a), nx = x + (dx * c - dy * sn) * k, ny = y + (dx * sn + dy * c) * k; if (canStand(nx, ny)) return [nx, ny]; }
    return null;
  };
  /* the lands a passer-by can walk (2026-12-14): pilgrims who came in on the mainland north of Brackenwold were sent to its shrine,
     the nearest by the crow's flight, on an island across the strait, and never found a way (offline the travel graph even took
     them in at the island's moongate). RL.lands floods the walkable tiles from each town's shrine, a slice at a time (step(budget):
     at most budget tiles, true once done), and labels each tile with the land it is on (0: no town's land, or not known yet); towns
     on one land share a label. pass(x, y): a tile one can stand on (offline navStatic, online the townsfolk's Ground). */
  RL.LANDS_STEP = 8000;   // tiles a tick online (Ground.passable is cached and cheap); the game takes 2,000 a step (src/roadlife.js RL_LANDS_STEP_GAME)
  RL.lands = (W, H, pass, seeds) => {
    const lab = new Uint8Array(W * H), Q = new Int32Array(1 << 18), M = Q.length - 1; let si = 0, id = 0, h = 0, t = 0;
    const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : lab[y * W + x];
    const L = { done: false, ids: {}, of: (x, y) => {   // the land under (x, y), or of the nearest labelled tile within 2 (a body on the shore's edge, its tile's centre in the water)
        x = Math.floor(x); y = Math.floor(y); let v = at(x, y); if (v) return v;
        for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && (v = at(x + dx, y + dy))) return v;
        return 0; },
      step(budget) {
        while (!L.done && budget > 0) {
          if (h === t) {   // the next town's land (or the land it shares with an earlier one)
            if (si >= seeds.length) { L.done = true; break; }
            const [tid, sx, sy] = seeds[si++], x = Math.floor(sx), y = Math.floor(sy), k = y * W + x;
            if (x < 0 || y < 0 || x >= W || y >= H) continue;
            if (lab[k]) { L.ids[tid] = lab[k]; continue; }
            if (!pass(x, y) || id >= 255) continue;
            lab[k] = ++id; L.ids[tid] = id; Q[t++ & M] = k; continue;
          }
          const k = Q[h++ & M], x = k % W, y = (k - x) / W, v = lab[k]; budget--;
          if (x > 0 && !lab[k - 1] && pass(x - 1, y)) { lab[k - 1] = v; Q[t++ & M] = k - 1; }
          if (x < W - 1 && !lab[k + 1] && pass(x + 1, y)) { lab[k + 1] = v; Q[t++ & M] = k + 1; }
          if (y > 0 && !lab[k - W] && pass(x, y - 1)) { lab[k - W] = v; Q[t++ & M] = k - W; }
          if (y < H - 1 && !lab[k + W] && pass(x, y + 1)) { lab[k + W] = v; Q[t++ & M] = k + W; }
        }
        return L.done;
      } };
    return L;
  };
  /* the nearest town of list ([id, x, y]) a walker at (x, y) can walk to: on its own land once the lands are known; the nearest by
     the crow's flight while they are not, or where the walker stands on no town's land at all */
  RL.nearestOnLand = (list, x, y, lands) => {
    const here = lands && lands.done ? lands.of(x, y) : 0; let best = null, bd = Infinity, any = null, ad = Infinity;
    for (const T of list) { const d = Math.hypot(x - T[1], y - T[2]); if (d < ad) { ad = d; any = T; } if (here && lands.ids[T[0]] === here && d < bd) { bd = d; best = T; } }
    return best || any;
  };
  return RL;
});
