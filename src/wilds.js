/* ================= THE LIVING WILDS (v0.94): every wilderness cell gets its share of life =================
   The phase 3 populations (src/ecology.js ecoGenerate), Bestiary 2.0 (b2Populate) and the Crownlands (abEcoGenerate) left the
   land between towns thin: about 10–15 creatures in a 150 m cell, under one per screen, and almost nothing hostile once the
   town-edge pests were behind you. This pass runs after them, on its own seeded stream, so no older spawner moves (saved
   creatures keep their spawner keys) and the map itself is unchanged. Existing creatures only.

   For every wild region (wild:cx,cy and wild:crown…; never the Saltmarsh starter slice, never town ground):
     · more wildlife for its biome, spread over several homes in the cell;
     · hostile groups that grow with the distance to the nearest town shrine, UO-style: pests and small hunters near town (near
       < 200 m), wolves, orcs, lizardfolk, harpies and bandits further out (mid < 420 m), trolls, ettins, ogres and bigger war
       bands deep in the wilds (far);
     · the wandering dead: away from town, a few skeletons, zombies and wraiths rise in the open at night and sink at dawn
       (day cap 0, night cap > 0, the graveyard rule in ecoSinkTick);
     · bandits by the roads in the mid and far wilds, the classic highwaymen (hostile humans, faction criminals);
     · wild camps: one cell in three out in the far wilds (one in five in the mid) holds a war band that stays together —
       an orc camp in the woods, a bandit camp on the plains, a lizardfolk camp in the swamp, an ogre or harpy roost in the hills,
       with its captain or lord.
   Every spawner is an ordinary eco spawner (respawn by the species' `resp`, out of the player's sight), so the tiers, the save,
   the server export and the developer panel see them like any other. `?wilds=off` leaves the pass out (for comparison). */
const WILDS = { on: !/[?&#]wilds=off\b/.test(location.search + location.hash), added: 0, camps: [], cells: 0 };
const WILDS_NEAR = 200, WILDS_MID = 420;   // metres from the nearest town shrine
const WILDS_MIX = {   // [type, max, pack]; a type the game does not have (yet) is skipped
  forest:   { life: [['deer', 3, 3], ['hare', 2, 1], ['great_hart', 2, 2], ['boar', 2, 1]],
              near: [['hound', 2, 2], ['timber_wolf', 2, 2]],
              mid:  [['dire_wolf', 3, 3], ['orc', 2, 2], ['giant_spider', 2, 1], ['black_bear', 1, 1]],
              far:  [['troll', 1, 1], ['ettin', 1, 1], ['orc', 3, 3], ['dread_spider', 1, 1], ['cougar', 1, 1]],
              camp: [['orc', 4, 2], ['orc_captain', 1, 1], ['orcish_mage', 1, 1]] },
  plains:   { life: [['hare', 3, 1], ['deer', 3, 3], ['sheep', 3, 3], ['horse', 2, 2], ['cow', 2, 2]],
              near: [['hound', 2, 2], ['rat', 2, 2]],
              mid:  [['grey_wolf', 3, 3], ['bandit', 2, 2], ['hound', 3, 3]],
              far:  [['orc', 3, 3], ['ogre', 1, 1], ['grey_wolf', 3, 3]],
              camp: [['bandit', 4, 2], ['smuggler', 2, 1]] },
  swamp:    { life: [['hare', 2, 1], ['snapper', 2, 1]],
              near: [['spider', 2, 1], ['snapper', 1, 1]],
              mid:  [['lizardman', 2, 2], ['ratman', 3, 3], ['slime', 2, 1], ['alligator', 1, 1]],
              far:  [['lizardman', 3, 3], ['headless_one', 2, 1], ['giant_serpent', 1, 1], ['slime', 2, 1]],
              camp: [['lizardman', 4, 2], ['ratman', 2, 2]] },
  mountain: { life: [['hare', 2, 1], ['deer', 2, 2]],
              near: [['hound', 2, 2], ['grey_wolf', 2, 2]],
              mid:  [['harpy', 2, 2], ['grizzly_bear', 1, 1], ['dire_wolf', 2, 2], ['ogre', 1, 1]],
              far:  [['troll', 1, 1], ['ettin', 1, 1], ['harpy', 3, 3], ['earth_elemental', 1, 1], ['stone_harpy', 1, 1]],
              camp: [['ogre', 2, 1], ['harpy', 3, 3], ['cyclops', 1, 1]] } };
const WILDS_DEAD = { mid: [['skeleton', 2, 1], ['zombie', 2, 1]], far: [['skeleton', 2, 2], ['zombie', 2, 1], ['wraith', 1, 1], ['skeletal_knight', 1, 1]] };
function wildsTowns() { return SHRINES.filter(s => s.id !== 'camp'); }   // the Ashfen outlaw camp is no town
function wildsGenerate() {
  if (!WILDS.on) return; const rng = SIM.stream(2093, 'wilds'), C = ECO_CELL, towns = wildsTowns();
  const pick = a => a[Math.floor(rng() * a.length)];
  const regs = [...ECOS.regions.values()].filter(r => r.id.startsWith('wild:') && WILDS_MIX[r.kind]).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const r of regs) {
    const cx = Math.floor(r.x / C), cy = Math.floor(r.y / C), x0 = cx * C, y0 = cy * C; if (x0 < SW && y0 < SW) continue;   // the starter slice keeps its tutorial balance
    const open = [], road = [];
    for (let y = y0 + 2; y < Math.min(H - 1, y0 + C); y += 4) for (let x = x0 + 2; x < Math.min(W - 1, x0 + C); x += 4) {
      if (levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) continue; const t = tAt(x, y); if (t !== T.G && t !== T.DI && t !== T.RD) continue;
      const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) continue;
      if (t === T.RD) { if (tAt(x + 2, y) === T.G) road.push([x + 2, y]); else if (tAt(x, y + 2) === T.G) road.push([x, y + 2]); continue; }
      if (canStand({ kind: 'mon' }, x + .5, y + .5)) open.push([x, y]);
    }
    if (open.length < 6) continue; WILDS.cells++;
    let d = 1e9; for (const s of towns) d = Math.min(d, Math.hypot(r.x - s.x, r.y - s.y));
    const band = d < WILDS_NEAR ? 'near' : d < WILDS_MID ? 'mid' : 'far', M = WILDS_MIX[r.kind], h = (cx * 31 + cy * 17) >>> 0;
    const spot = (hostile, from) => { from = from || open; for (let k = 0; k < 10; k++) { const p = pick(from); if (!hostile || ecoFarFromProt(p[0], p[1], ECO_EDGE_GAP)) return p; } return null; };
    const add = (type, max, pack, at, extra) => { if (!MON[type] || !at) return null; const s = Object.assign({ type, x: at[0] + .5, y: at[1] + .5, r: 22, max, pack, n: 0, next: 0, region: r.id, eco: 1, biome: r.kind, wilds: band }, extra || {}); SPAWNS.push(s); WILDS.added++; return s; };
    for (const [type, max, pack] of M.life) add(type, max, pack, spot(ecoP(type).temper !== 'timid'));   // more wildlife, another home for each
    for (const [type, max, pack] of M[band]) add(type, max, pack, spot(true));
    if (band !== 'near') for (const [type, max, pack] of WILDS_DEAD[band]) if (rng() < .5) add(type, 0, pack, spot(true), { nightMax: max });   // the wandering dead: out at night only
    if (band !== 'near' && road.length) add('bandit', 2, 2, spot(true, road), { roadside: 1 });   // highwaymen by the road
    if (band !== 'near' && h % (band === 'far' ? 3 : 5) === 1) {   // a wild camp: one point, a tight ring, its leader with it
      const at = spot(true); if (!at) continue; const camp = { id: 'wildcamp:' + cx + ',' + cy, kind: r.kind, band, x: at[0] + .5, y: at[1] + .5, types: [] };
      for (const [type, max, pack] of M.camp) if (add(type, max, pack, at, { r: 7, wildCamp: camp.id })) camp.types.push(type);
      if (camp.types.length) WILDS.camps.push(camp);
    }
  }
  wildsStarter();
}

/* ================= STARTER GROUNDS (owner, 2026-12-03): the fields outside the capital's gates are for new characters =================
   Abeerdoom is every new character's start, and the PR #197 playthrough found a fresh swordsman losing 13 of 14 first fights outside
   both gates (marsh hound packs and bandit pairs; a lone hound still wins 5 fights in 8). UO-style, the land around the capital is
   for learning: rabbits, rats and deer by the gates, the real danger further out.
     · within WILDS_STARTER.safe of a gate only starter-fair creatures live (timid or passive wildlife and the rat). Every other
       eco spawner there (hounds, bandits and their camps, boars, the wandering dead) moves straight out along its bearing from the
       nearest gate to just past the ring: the old spawner keeps its key with a cap of 0 (no older spawner moves; its saved
       creatures are dropped on load and the new post refills), the new post is an ordinary wilds spawner. The cemetery is not touched.
     · between safe and soft, packs come one at a time (a lone hound or bandit, not three), at most two to a post.
     · by every gate, critter posts: hares, rats and deer, so the first fights are a few steps out of town.
   Own seeded stream after the wilds pass, so nothing else moves. Part of the wilds pass (`?wilds=off` leaves it out). */
const WILDS_STARTER = { town: 'abeerdoom', safe: 230, soft: 350,   // metres from the nearest gate; a spawner's creatures roam ~25 m round it, so the first 200 m stay clear
  fair: ['hare', 'deer', 'great_hart', 'sheep', 'cow', 'horse', 'rat', 'grey_wolf', 'timber_wolf'],
  critters: [['hare', 3, 1, 22, 60], ['hare', 3, 1, 45, 110], ['rat', 3, 1, 30, 70], ['rat', 3, 1, 60, 120], ['deer', 3, 2, 50, 130], ['hare', 2, 1, 90, 170]],   // [type, max, pack, min, max metres from the gate]
  moved: 0, singled: 0, critterPosts: 0 };
function wildsStarterGates() { return typeof AB_PLAN !== 'undefined' && AB.mask ? ['gate_east', 'gate_west', 'gate_north'].map(k => AB_PLAN.anchors[k]) : []; }
function wildsStarter() {
  const G = wildsStarterGates(), S = WILDS_STARTER; WILDS.starter = S; if (!G.length) return; const rng = SIM.stream(2094, 'starter'), C = ECO_CELL, fair = new Set(S.fair);
  const near = (x, y) => { let best = null, d = 1e9; for (const g of G) { const q = Math.hypot(x - g[0], y - g[1]); if (q < d) { d = q; best = g; } } return { g: best, d }; };
  const ground = (x, y, gap) => { x = Math.floor(x); y = Math.floor(y); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false;
    if (levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false; const t = tAt(x, y); if (t !== T.G && t !== T.DI) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) return false;
    return canStand({ kind: 'mon' }, x + .5, y + .5) && ecoFarFromProt(x, y, gap); };
  const regionAt = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); return ECOS.regions.get('wild:crown' + cx + ',' + cy) || ECOS.regions.get('wild:' + cx + ',' + cy); };
  const out = (g, x, y) => {   // a post past the safe ring on the same bearing (a few tries to each side)
    const a0 = Math.atan2(y - g[1], x - g[0]), r0 = S.safe + 12 + Math.floor(rng() * 70);   // spread over a band, not a wall at the ring
    for (const da of [0, .15, -.15, .3, -.3, .5, -.5]) for (let k = 0; k < 20; k++) { const r = S.safe + 12 + (r0 - S.safe - 12 + k * 6) % 110; const px = g[0] + Math.cos(a0 + da) * r, py = g[1] + Math.sin(a0 + da) * r;
      if (near(px, py).d > S.safe + 8 && ground(px, py, ECO_EDGE_GAP)) return [Math.floor(px) + .5, Math.floor(py) + .5]; }
    return null; };
  const camps = new Map(), base = SPAWNS.length;
  for (let i = 0; i < base; i++) { const s = SPAWNS[i];
    if (!(s.eco || s.wilds) || s.camp || s.cem || levelAt(Math.floor(s.x), Math.floor(s.y)) || (s.region && !s.region.startsWith('wild:'))) continue;
    const { g, d } = near(s.x, s.y); if (d >= S.soft || fair.has(s.type)) continue;
    const pr = ecoP(s.type); if (pr.temper === 'timid' || pr.temper === 'passive') continue;
    if (d >= S.safe) { if ((s.pack || 1) > 1) { s.pack = 1; s.max = Math.min(s.max, 2); if (s.nightMax) s.nightMax = Math.min(s.nightMax, 2); S.singled++; } continue; }
    let at = s.wildCamp ? camps.get(s.wildCamp) : undefined; if (at === undefined) { at = out(g, s.x, s.y); if (s.wildCamp) camps.set(s.wildCamp, at); }
    const cap = { max: s.max, night: s.nightMax || 0 }; s.max = 0; if (s.nightMax) s.nightMax = 0; s.starterMoved = 1;
    if (!at) continue; const reg = regionAt(at[0], at[1]) || { id: s.region, kind: s.biome };
    const n = Object.assign({}, s, { x: at[0], y: at[1], max: Math.min(cap.max, 2), pack: 1, n: 0, next: 0, region: reg.id, wilds: s.wilds || 'mid', starterMoved: 0, movedFrom: s.key || (s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y)) });
    if (cap.night) n.nightMax = Math.min(cap.night, 2); delete n.key; SPAWNS.push(n); WILDS.added++; S.moved++;
  }
  for (const c of WILDS.camps) { const at = camps.get(c.id); if (at) { c.x = at[0]; c.y = at[1]; c.moved = 1; } }
  for (const g of G) for (const [type, max, pack, r0, r1] of S.critters) { if (!MON[type]) continue;
    for (let k = 0; k < 40; k++) { const a = rng() * 6.283, r = r0 + rng() * (r1 - r0), x = g[0] + Math.cos(a) * r, y = g[1] + Math.sin(a) * r;
      if (near(x, y).d < r0 - 2 || !ground(x, y, type === 'rat' ? 14 : 6)) continue; const reg = regionAt(x, y); if (!reg) continue;
      SPAWNS.push({ type, x: Math.floor(x) + .5, y: Math.floor(y) + .5, r: 14, max, pack, n: 0, next: 0, region: reg.id, eco: 1, biome: reg.kind, wilds: 'near', starter: 1 }); WILDS.added++; S.critterPosts++; break; }
  }
}
