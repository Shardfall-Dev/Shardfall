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
function* wildsGenerate() {   // in steps (genWorldSteps, src/game.js)
  if (!WILDS.on) return; const rng = SIM.stream(2093, 'wilds'), C = ECO_CELL, towns = wildsTowns();
  const pick = a => a[Math.floor(rng() * a.length)];
  const regs = [...ECOS.regions.values()].filter(r => r.id.startsWith('wild:') && WILDS_MIX[r.kind]).sort((a, b) => a.id < b.id ? -1 : 1);
  let n = 0; for (const r of regs) {
    if (++n % 6 === 0) yield; const cx = Math.floor(r.x / C), cy = Math.floor(r.y / C), x0 = cx * C, y0 = cy * C; if (x0 < SW && y0 < SW) continue;   // the starter slice keeps its tutorial balance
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
  yield; wildsStarter();
  yield; wildsBalance();
  yield;   wildsBand();
  wildsFirst();
  wildsOldWorkings();
  wildsHerds();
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
     · by every gate, critter posts: hares, rats and deer, so the first fights are a few steps out of town;
     · since 2026-12-25 a few footpads too (wildsFirst below): a fresh fighter beats one every time, so they count as starter-fair.
   Own seeded stream after the wilds pass, so nothing else moves. Part of the wilds pass (`?wilds=off` leaves it out). */
const WILDS_STARTER = { town: 'abeerdoom', safe: 230, soft: 350,   // metres from the nearest gate; a spawner's creatures roam ~25 m round it, so the first 200 m stay clear
  fair: ['hare', 'deer', 'great_hart', 'sheep', 'cow', 'horse', 'rat', 'grey_wolf', 'timber_wolf', 'footpad'],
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

/* ================= SPREAD AND RAMP (2026-12-12, "is the world nicely spread?") =================
   A survey of every overland spawner (the map and table in /mnt/project-files/spawn-map/) found three things the passes above
   leave behind, because they pick a cell's danger band from the 150 m cell's centre and the shrine, not from where a post stands:
     · strong beasts at the town wall: Mynoc's eastern ogre camp (two ogres and a cyclops) stood 20 m from its town ground, grizzlies
       and another ogre within 120 m. UO-style, the land just outside a town is for pests and small hunters;
     · empty stretches: wild land more than ~90 m from any hostile post (most of it on Abeerdoom's island past the starter grounds,
       and round Brackenwold, Moonglen and Mynoc);
     · no ramp: the mean difficulty of the hostile posts was ~58 from the wall out to 400 m and more.
   This pass runs after the starter grounds, on its own seeded stream, so no older spawner moves (the same rule as the starter
   grounds: a post that moves keeps its key at cap 0, its saved creatures are dropped on load, and a new post takes its place):
     · gentle ring: within WILDS_SPREAD.gentle m of town ground no post stronger than WILDS_SPREAD.gentleDiff (cemeteries and named
       camps keep their places: the dead by every town are an owner rule, and a named camp is a place). Such a post, or a whole wild
       camp, moves out along its bearing from the town to WILDS_SPREAD.moveTo m or more;
     · camp ground: a wild post (not the camp's own) within WILDS_SPREAD.campClear m of a named camp or dungeon mouth moves out the
       same way, away from the camp: the survey found grizzlies and bandits 11 m from Wyrmhold's mouth and an ettin, an earth
       elemental and bandits on Kragmaw's road, fighting the camp all day;
     · fill: the wild land furthest from any hostile post gets a new small group, one at a time, until nowhere is further than
       WILDS_SPREAD.gap m: the biome's near list within WILDS_SPREAD.gentle m of town ground, its mid list further out. The Quay slice
       keeps its tutorial balance and Abeerdoom's starter rules hold (nothing inside its safe ring, singles to its soft ring);
     · deep wilds: a wild cell whose centre lies WILDS_SPREAD.deep m or more from town ground and has no strong post (diff > 65)
       gets one, a single from the biome's far list, so the far wilds are where the trolls, ettins and ogres live.
   Existing creatures and lists only (WILDS_MIX). `?wilds=off` leaves it out with the rest of the wilds. */
const WILDS_SPREAD = { gentle: 130, critter: 20, campClear: 42, gentleDiff: 65, moveTo: 200, gap: 85, deep: 260, maxFill: 160, moved: 0, cleared: 0, filled: 0, deepAdded: 0 };
function wildsTownDist() {   // metres to the nearest town ground on an 8 m grid (two-pass chamfer); towns without town ground (Southwatch) count from 50 m round the shrine
  const G = 8, gw = Math.ceil(W / G), gh = Math.ceil(H / G), D = new Float32Array(gw * gh).fill(1e9);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const X = x * G + 4, Y = y * G + 4; if (X < W && Y < H && PROT[Y * W + X] === 1 && !(X < SW && Y < SW && Math.hypot(X - 472, Y - 290) < 80)) D[y * gw + x] = 0; }
  for (const s of wildsTowns()) { let any = false; for (let a = 0; a < 16 && !any; a++) for (const r of [10, 30, 50]) if (protAt(s.x + Math.cos(a / 16 * 6.283) * r, s.y + Math.sin(a / 16 * 6.283) * r)) { any = true; break; }
    if (!any) for (let y = Math.max(0, Math.floor((s.y - 50) / G)); y <= Math.min(gh - 1, Math.ceil((s.y + 50) / G)); y++) for (let x = Math.max(0, Math.floor((s.x - 50) / G)); x <= Math.min(gw - 1, Math.ceil((s.x + 50) / G)); x++) if (Math.hypot(x * G + 4 - s.x, y * G + 4 - s.y) <= 50) D[y * gw + x] = 0; }
  const a = G, b = G * Math.SQRT2;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; let v = D[i];
    if (x > 0) v = Math.min(v, D[i - 1] + a); if (y > 0) { v = Math.min(v, D[i - gw] + a); if (x > 0) v = Math.min(v, D[i - gw - 1] + b); if (x < gw - 1) v = Math.min(v, D[i - gw + 1] + b); } D[i] = v; }
  for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) { const i = y * gw + x; let v = D[i];
    if (x < gw - 1) v = Math.min(v, D[i + 1] + a); if (y < gh - 1) { v = Math.min(v, D[i + gw] + a); if (x < gw - 1) v = Math.min(v, D[i + gw + 1] + b); if (x > 0) v = Math.min(v, D[i + gw - 1] + b); } D[i] = v; }
  return (x, y) => { const gx = Math.min(gw - 1, Math.max(0, Math.floor(x / G))), gy = Math.min(gh - 1, Math.max(0, Math.floor(y / G))); return D[gy * gw + gx]; };
}
function wildsBalance() {
  const t0 = performance.now(), S = WILDS_SPREAD, rng = SIM.stream(2095, 'spread'), C = ECO_CELL, towns = wildsTowns(), td = wildsTownDist(); WILDS.spread = S; S.td = td;
  const ST = WILDS.starter, gates = wildsStarterGates(), gateD = (x, y) => gates.length ? Math.min(...gates.map(g => Math.hypot(x - g[0], y - g[1]))) : 1e9;
  const diffOf = t => (MON[t] && MON[t].diff) || 0, hostile = t => { const p = ecoP(t); return p.temper !== 'timid' && p.temper !== 'passive'; };
  const on = s => s.max > 0 || (s.nightMax || 0) > 0;
  const regionAt = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); return ECOS.regions.get('wild:crown' + cx + ',' + cy) || ECOS.regions.get('wild:' + cx + ',' + cy); };
  const ground = (x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || (x < SW && y < SW)) return false;
    if (levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false; const t = tAt(x, y); if (t !== T.G && t !== T.DI) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) return false;
    return canStand({ kind: 'mon' }, x + .5, y + .5) && ecoFarFromProt(x, y, ECO_EDGE_GAP); };
  const nearTown = (x, y) => { let best = towns[0], d = 1e9; for (const s of towns) { const q = Math.hypot(x - s.x, y - s.y); if (q < d) { d = q; best = s; } } return best; };
  const named = [...ECOS.camps.values()].filter(c => Number.isFinite(c.x) && Number.isFinite(c.y)), campNear = (x, y) => named.find(c => Math.hypot(x - c.x, y - c.y) < S.campClear);
  const out = (x, y, from, strong) => {   // a spot on the same bearing from the town (WILDS_SPREAD.moveTo m or more from town ground) or from the named camp (clear of every camp)
    const t = from || nearTown(x, y), a0 = Math.atan2(y - t.y, x - t.x), r0 = Math.hypot(x - t.x, y - t.y);
    for (const da of [0, .12, -.12, .25, -.25, .4, -.4, .6, -.6, .9, -.9]) for (let r = r0; r < r0 + 320; r += 6) { const px = t.x + Math.cos(a0 + da) * r, py = t.y + Math.sin(a0 + da) * r;
      if (from ? Math.hypot(px - t.x, py - t.y) < S.campClear + 15 + rng() * 25 || (strong && td(px, py) < S.gentle) : td(px, py) < S.moveTo + rng() * 40) continue;
      if (!campNear(px, py) && gateD(px, py) >= (ST ? ST.soft : 0) && ground(px, py) && regionAt(px, py)) return [Math.floor(px) + .5, Math.floor(py) + .5]; }
    return null; };
  const base = SPAWNS.length, camps = new Map();
  // 1. the gentle ring, and the named camps' own ground (a stray post on top of a camp fights it all day: an ettin and bandits 30 m from Kragmaw)
  for (let i = 0; i < base; i++) { const s = SPAWNS[i];
    if (!on(s) || s.camp || s.cem || s.quest || s.boss || !s.region || !s.region.startsWith('wild:') || levelAt(Math.floor(s.x), Math.floor(s.y))) continue;
    if (!hostile(s.type) || diffOf(s.type) <= S.critter) continue; const strong = diffOf(s.type) > S.gentleDiff, wall = strong && td(s.x, s.y) < S.gentle, crowd = campNear(s.x, s.y);
    if (!wall && !crowd) continue;
    let at = s.wildCamp ? camps.get(s.wildCamp) : undefined; if (at === undefined) { at = wall ? out(s.x, s.y, null, strong) : out(s.x, s.y, crowd, strong); if (s.wildCamp) camps.set(s.wildCamp, at); }
    if (wall) S.moved++; else S.cleared++;
    const cap = { max: s.max, night: s.nightMax || 0 }; s.max = 0; if (s.nightMax) s.nightMax = 0; s.ringMoved = 1;
    if (!at) continue; const reg = regionAt(at[0], at[1]);
    const n = Object.assign({}, s, { x: at[0], y: at[1], max: cap.max, n: 0, next: 0, region: reg.id, biome: reg.kind, wilds: s.wilds || 'mid', ringMoved: 0, ringFrom: s.key || (s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y)) });
    if (cap.night) n.nightMax = cap.night; delete n.key; SPAWNS.push(n); WILDS.added++;
  }
  for (const c of WILDS.camps) { const at = camps.get(c.id); if (at) { c.x = at[0]; c.y = at[1]; c.moved = 1; } }
  // 2. fill the empty stretches: candidates every 6 m, their distance to the nearest hostile post that is out by day
  const fighter = t => hostile(t) && diffOf(t) > S.critter;   // a rat is a pest, not a fight: it does not count as cover
  const posts = SPAWNS.filter(s => s.max > 0 && fighter(s.type) && !levelAt(Math.floor(s.x), Math.floor(s.y)));
  const B = 50, bw = Math.ceil(W / B), bk = new Map();   // posts by 50 m bucket: only the gap past S.gap matters, so a search two buckets out is enough
  for (const p of posts) { const k = Math.floor(p.y / B) * bw + Math.floor(p.x / B); if (!bk.has(k)) bk.set(k, []); bk.get(k).push(p); }
  const g8 = 8, cw8 = Math.ceil(W / g8), cov = new Uint8Array(cw8 * Math.ceil(H / g8)), rr = Math.floor(S.gap / g8) - 1;   // cells surely within S.gap of a post
  for (const p of posts) { const px = Math.floor(p.x / g8), py = Math.floor(p.y / g8);
    for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) if (i * i + j * j <= rr * rr && px + i >= 0 && py + j >= 0 && px + i < cw8) cov[(py + j) * cw8 + px + i] = 1; }
  const cand = []; for (let y = 4; y < H - 4; y += g8) for (let x = 4; x < W - 4; x += g8) {
    if (cov[Math.floor(y / g8) * cw8 + Math.floor(x / g8)] || (x < SW && y < SW) || protAt(x, y)) continue; const t = tAt(x, y); if (t !== T.G && t !== T.DI) continue;
    let d = 2 * B; const bx = Math.floor(x / B), by = Math.floor(y / B);
    for (let j = by - 2; j <= by + 2; j++) for (let i = bx - 2; i <= bx + 2; i++) { const l = bk.get(j * bw + i); if (l) for (const p of l) d = Math.min(d, Math.hypot(p.x - x, p.y - y)); }
    if (d <= S.gap) continue;   // covered already, and cover only grows: never a choice
    if (gateD(x, y) < (ST ? ST.safe : 0)) continue; const reg = regionAt(x, y); if (!reg || !ground(x, y)) continue;
    cand.push({ x, y, d, reg });
  }
  for (let k = 0; k < S.maxFill; k++) {
    let best = null; for (const c of cand) if (!best || c.d > best.d) best = c; if (!best || best.d <= S.gap) break;
    const kind = WILDS_MIX[best.reg.kind] ? best.reg.kind : 'plains', M = WILDS_MIX[kind], e = td(best.x, best.y), list = (e < S.gentle ? M.near : M.mid).filter(r => MON[r[0]] && fighter(r[0]) && (e >= S.gentle || diffOf(r[0]) <= S.gentleDiff));
    const [type, max0, pack0] = list[Math.floor(rng() * list.length)], soft = gateD(best.x, best.y) < (ST ? ST.soft : 0);
    const sp = { type, x: best.x + .5, y: best.y + .5, r: 22, max: Math.min(max0, 2), pack: soft ? 1 : Math.min(pack0, 2), n: 0, next: 0, region: best.reg.id, eco: 1, biome: kind, wilds: e < S.gentle ? 'near' : 'mid', spread: 1 };
    SPAWNS.push(sp); WILDS.added++; S.filled++;
    for (const c of cand) { const q = Math.hypot(c.x - sp.x, c.y - sp.y); if (q < c.d) c.d = q; }
  }
  // 3. the deep wilds: a strong single in every far cell that has none
  const strong = new Set(SPAWNS.filter(s => on(s) && hostile(s.type) && diffOf(s.type) > S.gentleDiff && s.region).map(s => s.region));
  const regs = [...ECOS.regions.values()].filter(r => r.id.startsWith('wild:') && !(r.x < SW && r.y < SW)).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const r of regs) { if (strong.has(r.id) || td(r.x, r.y) < S.deep) continue; const kind = WILDS_MIX[r.kind] ? r.kind : 'plains';
    const x0 = Math.floor(r.x / C) * C, y0 = Math.floor(r.y / C) * C; let at = null;
    for (let k = 0; k < 60 && !at; k++) { const x = x0 + 4 + Math.floor(rng() * (C - 8)), y = y0 + 4 + Math.floor(rng() * (C - 8)); if (td(x, y) >= S.deep && ground(x, y)) at = [x, y]; }
    if (!at) continue; const list = WILDS_MIX[kind].far.filter(q => MON[q[0]] && diffOf(q[0]) > S.gentleDiff); if (!list.length) continue;
    const type = list[Math.floor(rng() * list.length)][0];
    SPAWNS.push({ type, x: at[0] + .5, y: at[1] + .5, r: 22, max: 1, pack: 1, n: 0, next: 0, region: r.id, eco: 1, biome: kind, wilds: 'far', spread: 1 }); WILDS.added++; S.deepAdded++;
  }
  S.ms = Math.round(performance.now() - t0);
}

/* ================= THE OUTER FIELDS (owner, 2026-12-13: "yes" to starter armour drops and mid-level creatures 200–350 m round Abeerdoom) =================
   Past the starter grounds the step was too steep: rats and hares by the gates, then straight to marsh hounds and road bandits
   (difficulty 15 to 55–60). The ring between the starter grounds' safe and soft distances (WILDS_STARTER: 230 and 350 m from a
   gate; a post's creatures roam ~25 m, so the first ~210 m stay quiet) becomes the bridge, UO-style:
     · inner fields (safe to WILDS_BAND.bridge m): only bridge creatures, difficulty WILDS_BAND.lo to WILDS_BAND.hi (reed boars,
       cougars, bog slimes, mud snappers by biome) and footpads (src/frontier.js: the bandit's weaker cousin, difficulty 38). Any
       stronger post there (a hound, a bandit, the wandering dead) moves out along its bearing to the outer fields: the old
       spawner keeps its key at cap 0 (its saved creatures are dropped on load and the new post refills), the same rule as the
       starter grounds, so no older spawner moves and old saves load. They spread over the outer fields and up to WILDS_BAND.past m
       beyond, one at a time, so the outer fields do not crowd;
     · outer fields (bridge to soft): the bridge creatures and the singles that were there (hounds, bandits) side by side;
     · footpad camps: WILDS_BAND.camps small camps round each gate (two footpads, one at a time), and lone footpads by the roads;
     · fill: the band land furthest from any bridge post gets one (a footpad one time in three, else the biome's bridge beast)
       until nowhere in the band is further than WILDS_BAND.gap m from one.
   Footpads carry starter armour: one piece of worn plain leather (now and then studded) one time in three (SF.STARTER_KIT in
   src/equipment.js; the server rolls the same table, server/src/world/items.ts). Existing creatures plus the footpad, which wears
   the wardrobe (no new art). Own seeded stream after the spread pass, so nothing else moves. `?wilds=off` leaves it out. */
const WILDS_BAND = { bridge: 285, past: 50, lo: 25, hi: 50, gap: 55, camps: 2, maxFill: 60, roadside: 2,
  beasts: { plains: [['boar', 2, 1], ['cougar', 1, 1]], forest: [['boar', 2, 1], ['cougar', 1, 1]], swamp: [['slime', 2, 1], ['snapper', 1, 1]], mountain: [['cougar', 1, 1], ['boar', 2, 1]] },
  moved: 0, camped: 0, road: 0, filled: 0 };
function wildsBand() {
  const ST = WILDS.starter, G = wildsStarterGates(), B = WILDS_BAND; WILDS.band = B; if (!ST || !G.length) return;
  const t0 = performance.now(), rng = SIM.stream(2096, 'band'), C = ECO_CELL, diffOf = t => (MON[t] && MON[t].diff) || 0;
  const hostile = t => { const p = ecoP(t); return p.temper !== 'timid' && p.temper !== 'passive'; }, on = s => s.max > 0 || (s.nightMax || 0) > 0;
  const gd = (x, y) => { let d = 1e9, g0 = G[0]; for (const g of G) { const q = Math.hypot(x - g[0], y - g[1]); if (q < d) { d = q; g0 = g; } } return { d, g: g0 }; };
  const regionAt = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); return ECOS.regions.get('wild:crown' + cx + ',' + cy) || ECOS.regions.get('wild:' + cx + ',' + cy); };
  const named = [...ECOS.camps.values()].filter(c => Number.isFinite(c.x) && Number.isFinite(c.y)), campNear = (x, y) => named.some(c => Math.hypot(x - c.x, y - c.y) < 42);
  const ground = (x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || (x < SW && y < SW)) return false;
    if (levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false; const t = tAt(x, y); if (t !== T.G && t !== T.DI) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) return false;
    return canStand({ kind: 'mon' }, x + .5, y + .5) && ecoFarFromProt(x, y, ECO_EDGE_GAP) && !campNear(x, y); };
  const inBand = (x, y, a, b) => { const d = gd(x, y).d; return d >= a && d <= b; };
  const kindAt = reg => B.beasts[reg && reg.kind] ? reg.kind : 'plains';
  const add = (type, max, pack, x, y, extra) => { const reg = regionAt(x, y); if (!reg || !MON[type]) return null;
    const sp = Object.assign({ type, x: Math.floor(x) + .5, y: Math.floor(y) + .5, r: 18, max, pack, n: 0, next: 0, region: reg.id, eco: 1, biome: reg.kind, wilds: 'near', band: 1 }, extra || {}); SPAWNS.push(sp); WILDS.added++; return sp; };
  // 1. the inner fields hold only bridge creatures: a stronger post there moves out to the outer fields (a wild camp as one)
  const out = (x, y) => { const { g } = gd(x, y), a0 = Math.atan2(y - g[1], x - g[0]);
    for (const da of [0, .15, -.15, .3, -.3, .5, -.5, .8, -.8]) for (let k = 0; k < 14; k++) { const r = B.bridge + 6 + ((Math.floor(rng() * 90) + k * 7) % (ST.soft + B.past - B.bridge - 10));
      const px = g[0] + Math.cos(a0 + da) * r, py = g[1] + Math.sin(a0 + da) * r; if (inBand(px, py, B.bridge + 4, ST.soft + B.past) && ground(px, py) && regionAt(px, py)) return [Math.floor(px) + .5, Math.floor(py) + .5]; }
    for (let k = 0; k < 600; k++) { const h = k < 300 ? g : G[k % G.length], a = rng() * 6.283, r = B.bridge + 6 + rng() * (ST.soft + B.past - B.bridge - 6), px = h[0] + Math.cos(a) * r, py = h[1] + Math.sin(a) * r;   // no room on its bearing (the sea): anywhere round the same gate, then round any gate
      if (inBand(px, py, B.bridge + 4, ST.soft + B.past) && ground(px, py) && regionAt(px, py)) return [Math.floor(px) + .5, Math.floor(py) + .5]; }
    return null; };
  const base = SPAWNS.length, camps = new Map();
  for (let i = 0; i < base; i++) { const s = SPAWNS[i];
    if (!on(s) || s.camp || s.cem || s.quest || s.boss || !s.region || !s.region.startsWith('wild:') || levelAt(Math.floor(s.x), Math.floor(s.y))) continue;
    if (!hostile(s.type) || diffOf(s.type) <= B.hi || !inBand(s.x, s.y, ST.safe - 30, B.bridge)) continue;
    let at = s.wildCamp ? camps.get(s.wildCamp) : undefined; if (at === undefined) { at = out(s.x, s.y); if (s.wildCamp) camps.set(s.wildCamp, at); }
    const cap = { max: s.max, night: s.nightMax || 0 }; s.max = 0; if (s.nightMax) s.nightMax = 0; s.bandMoved = 1; B.moved++;
    if (!at) continue; const reg = regionAt(at[0], at[1]);
    const n = Object.assign({}, s, { x: at[0], y: at[1], max: Math.min(cap.max, 2), pack: 1, n: 0, next: 0, region: reg.id, biome: reg.kind, wilds: s.wilds || 'mid', bandMoved: 0, bandFrom: s.key || (s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y)) });
    if (cap.night) n.nightMax = Math.min(cap.night, 2); delete n.key; delete n.movedFrom; delete n.ringFrom; SPAWNS.push(n); WILDS.added++;   // its history is the old post's (bandFrom names it)
  }
  for (const c of WILDS.camps) { const at = camps.get(c.id); if (at) { c.x = at[0]; c.y = at[1]; c.moved = 1; } }
  // 2. footpad camps round each gate, spread round the compass, and lone footpads by the roads
  B.campList = [];
  for (let gi = 0; gi < G.length; gi++) { const g = G[gi]; let made = 0;
    for (let k = 0; k < 400 && made < B.camps; k++) { const a = rng() * 6.283, r = ST.safe + 15 + rng() * (ST.soft - ST.safe - 35), x = g[0] + Math.cos(a) * r, y = g[1] + Math.sin(a) * r;
      if (!inBand(x, y, ST.safe + 10, ST.soft - 15) || !ground(x, y) || B.campList.some(c => Math.hypot(c.x - x, c.y - y) < 120)) continue;
      const id = 'footpads:' + gi + ':' + made, sp = add('footpad', 2, 1, x, y, { r: 8, bandCamp: id }); if (!sp) continue;
      B.campList.push({ id, x: sp.x, y: sp.y, gate: gi }); made++; B.camped++; } }
  for (let gi = 0; gi < G.length; gi++) { const g = G[gi]; let made = 0;
    for (let k = 0; k < 600 && made < B.roadside; k++) { const a = rng() * 6.283, r = ST.safe + 10 + rng() * (ST.soft - ST.safe - 20), x = Math.floor(g[0] + Math.cos(a) * r), y = Math.floor(g[1] + Math.sin(a) * r);
      if (!inBand(x, y, ST.safe + 5, ST.soft - 5)) continue; let rd = null; for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (tAt(x - dx, y - dy) === T.RD && ground(x, y)) { rd = 1; break; }
      if (!rd || SPAWNS.some(s => s.band && s.type === 'footpad' && Math.hypot(s.x - x, s.y - y) < 60)) continue;
      if (add('footpad', 1, 1, x, y, { roadside: 1 })) { made++; B.road++; } } }
  // 3. fill the band: the land furthest from any bridge post gets one, until nowhere is further than WILDS_BAND.gap m
  const bridgeOf = s => on(s) && s.max > 0 && hostile(s.type) && diffOf(s.type) >= B.lo && diffOf(s.type) <= B.hi && !levelAt(Math.floor(s.x), Math.floor(s.y));
  const posts = SPAWNS.filter(s => bridgeOf(s) && inBand(s.x, s.y, ST.safe - 60, ST.soft + 60)), cand = [];
  for (let y = 3; y < H - 3; y += 6) for (let x = 3; x < W - 3; x += 6) { if (!inBand(x, y, ST.safe + 5, ST.soft - 5) || !ground(x, y) || !regionAt(x, y)) continue;
    let d = 1e9; for (const p of posts) d = Math.min(d, Math.hypot(p.x - x, p.y - y)); cand.push({ x, y, d }); }
  for (let k = 0; k < B.maxFill; k++) { let best = null; for (const c of cand) if (!best || c.d > best.d) best = c; if (!best || best.d <= B.gap) break;
    const reg = regionAt(best.x, best.y), list = B.beasts[kindAt(reg)], inner = gd(best.x, best.y).d < B.bridge;
    const [type, max, pack] = rng() < (inner ? .4 : .3) ? ['footpad', 1, 1] : list[Math.floor(rng() * list.length)];
    const sp = add(type, max, pack, best.x, best.y); if (!sp) { best.d = 0; continue; } B.filled++;
    for (const c of cand) { const q = Math.hypot(c.x - sp.x, c.y - sp.y); if (q < c.d) c.d = q; } }
  B.ms = Math.round(performance.now() - t0);
}

/* ================= THE FIRST FOOTPADS (2026-12-25: the first fights were too far and too slow) =================
   From the gates the nearest footpad stood 237 m out, most of a minute's run past the hares, and it was the first foe worth fighting.
   So each gate gets WILDS_FIRST.posts posts of footpads WILDS_FIRST.min to WILDS_FIRST.max m out, one man at a time and two at most.
   They keep WILDS_FIRST.road m off every road, so nobody meets one by walking the road out of town, and clear of the cemetery; dry
   land runs straight from the gate to each. A Greenhand is left alone until they strike first (src/greenhand.js). Own seeded stream
   after the outer fields, so nothing else moves. `?wilds=off` leaves it out. */
const WILDS_FIRST = { posts: 2, min: 70, max: 135, road: 14, cem: 50, apart: 60, placed: 0 };
function wildsFirst() {
  const F = WILDS_FIRST, G = wildsStarterGates(), C = ECO_CELL; WILDS.first = F; if (!G.length || !MON.footpad) return;
  const rng = SIM.stream(2097, 'first'), dead = SPAWNS.filter(s => s.cem), mine = [];
  const near = (x, y) => Math.min(...G.map(g => Math.hypot(x - g[0], y - g[1])));
  const roadBy = (x, y) => { for (let b = -F.road; b <= F.road; b++) for (let a = -F.road; a <= F.road; a++) if (a * a + b * b <= F.road * F.road && tAt(x + a, y + b) === T.RD) return true; return false; };
  const dry = (g, x, y) => { const n = Math.ceil(Math.hypot(x - g[0], y - g[1])); for (let i = 1; i < n; i++) { const t = tAt(Math.floor(g[0] + (x - g[0]) * i / n), Math.floor(g[1] + (y - g[1]) * i / n)); if (t === T.WA || t === T.CL) return false; } return true; };
  const regionAt = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); return ECOS.regions.get('wild:crown' + cx + ',' + cy) || ECOS.regions.get('wild:' + cx + ',' + cy); };
  const ground = (x, y) => { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false; const t = tAt(x, y); if (t !== T.G && t !== T.DI) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) return false; return canStand({ kind: 'mon' }, x + .5, y + .5) && ecoFarFromProt(x, y, ECO_EDGE_GAP); };
  for (const g of G) for (let k = 0, made = 0; k < 600 && made < F.posts; k++) {
    const a = rng() * 6.283, r = F.min + rng() * (F.max - F.min), x = Math.floor(g[0] + Math.cos(a) * r), y = Math.floor(g[1] + Math.sin(a) * r);
    if (near(x, y) < F.min || !ground(x, y) || dead.some(s => Math.hypot(s.x - x, s.y - y) < F.cem) || mine.some(s => Math.hypot(s.x - x, s.y - y) < F.apart) || roadBy(x, y) || !dry(g, x, y)) continue;
    const reg = regionAt(x, y); if (!reg) continue;
    const s = { type: 'footpad', x: x + .5, y: y + .5, r: 8, max: 2, pack: 1, n: 0, next: 0, region: reg.id, eco: 1, biome: reg.kind, wilds: 'near', first: 1 }; SPAWNS.push(s); mine.push(s); made++; WILDS.added++; F.placed++; }
}

/* ================= THE OLD WORKINGS (2026-12-26): Tollin's ratmen (quest MY2) were nowhere near Mynoc =================
   He sends you after ratmen "in the old workings", but the nearest above ground lived 900 m off in Mirefen. Two posts of ratmen now keep the
   ground outside the King's Mine, one at a time each, nobody nearer than OLD_WORKINGS.min m to its mouth or OLD_WORKINGS.road m to a road.
   Own seeded stream, last of all, so nothing else moves. `?wilds=off` leaves it out. */
const OLD_WORKINGS = { posts: 2, min: 45, max: 190, road: 12, apart: 30, placed: [] };
function wildsOldWorkings() {
  const O = OLD_WORKINGS, m = ANN.mine, C = ECO_CELL; WILDS.workings = O; O.placed.length = 0; if (!m || !MON.ratman) return;
  const cx = (m.x0 + m.x1) / 2, cy = m.front, rng = SIM.stream(2098, 'workings');
  const roadBy = (x, y) => { for (let b = -O.road; b <= O.road; b += 2) for (let a = -O.road; a <= O.road; a += 2) if (tAt(x + a, y + b) === T.RD || tAt(x + a, y + b) === T.SBR) return true; return false; };
  const regionAt = (x, y) => { const rx = Math.floor(x / C), ry = Math.floor(y / C); return ECOS.regions.get('wild:crown' + rx + ',' + ry) || ECOS.regions.get('wild:' + rx + ',' + ry); };
  const spots = []; for (let k = 0; k < 4000; k++) { const a = rng() * 6.283, r = O.min + rng() * (O.max - O.min), x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || levelAt(x, y) || VOID[y * W + x] || protAt(x, y) || zoneAt(x, y) === 'camp') continue; const t = tAt(x, y); if (t !== T.G && t !== T.DI) continue;
    if (!canStand({ kind: 'mon' }, x + .5, y + .5) || !ecoFarFromProt(x, y, ECO_EDGE_GAP) || roadBy(x, y) || !regionAt(x, y)) continue; spots.push([x, y, r]); }
  spots.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of spots) { if (O.placed.length >= O.posts) break; if (O.placed.some(s => Math.hypot(s.x - x, s.y - y) < O.apart)) continue; const reg = regionAt(x, y);
    const s = { type: 'ratman', x: x + .5, y: y + .5, r: 8, max: 2, pack: 1, n: 0, next: 0, region: reg.id, eco: 1, biome: reg.kind, wilds: 'near', workings: 1 }; SPAWNS.push(s); O.placed.push(s); WILDS.added++; }
}

/* ================= THE TAMERS' HERDS (2026-12-27, docs/design/TAMING_PACE.md): animals worth taming near every town =================
   A tamer spent more time looking for the next animal than taming: by Abeerdoom's West Gate lived about four horses, most of the grey
   wolves, great harts and bears were far off, and timber wolves and black bears were three to five in the whole world. So round every
   town (round each of Abeerdoom's gates) stand herds of the quiet kinds that teach from about 23 to 84 Animal Taming, HERDS.min to
   HERDS.max m out. Only kinds that never start a fight; the strong pets (dire wolves, grizzlies, snappers) stay where they were, out in
   the wilds. Black bears keep outside the starter grounds. The Quay slice keeps its tutorial balance. Own seeded stream, last of all, so
   nothing else moves. `?wilds=off` leaves it out. */
const HERDS = { min: 60, max: 260, apart: 32, road: 6, placed: 0, short: 0,
  gate: [['horse', 3, 3], ['horse', 3, 3], ['timber_wolf', 3, 3], ['black_bear', 2, 1], ['grey_wolf', 3, 3], ['great_hart', 3, 3]],
  town: [['horse', 3, 3], ['horse', 3, 3], ['timber_wolf', 3, 3], ['black_bear', 2, 1], ['grey_wolf', 3, 3], ['grey_wolf', 3, 3], ['great_hart', 3, 3], ['great_hart', 3, 3]],
  land: { horse: 'plains', timber_wolf: 'forest', black_bear: 'forest', great_hart: 'forest' } };   // the ground each kind likes, where there is some
function wildsHerds() {
  const t0 = performance.now(), S = HERDS, C = ECO_CELL, rng = SIM.stream(2099, 'herds'), gates = wildsStarterGates(), mine = []; WILDS.herds = S; S.placed = S.short = 0;
  const gateD = (x, y) => gates.length ? Math.min(...gates.map(g => Math.hypot(x - g[0], y - g[1]))) : 1e9;
  const regionAt = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); return ECOS.regions.get('wild:crown' + cx + ',' + cy) || ECOS.regions.get('wild:' + cx + ',' + cy); };
  const roadBy = (x, y) => { for (let b = -S.road; b <= S.road; b += 2) for (let a = -S.road; a <= S.road; a += 2) if (tAt(x + a, y + b) === T.RD || tAt(x + a, y + b) === T.SBR) return true; return false; };
  const ground = (x, y) => { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || (x < SW && y < SW) || levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false; const t = tAt(x, y); if (t !== T.G && t !== T.DI) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'causeway' || z === 'abgrave')) return false; return canStand({ kind: 'mon' }, x + .5, y + .5) && ecoFarFromProt(x, y, ECO_EDGE_GAP) && !roadBy(x, y); };
  const walk = g => {   // where the townsman's own feet take him from here, on a 4 m grid out to HERDS.max m (over bridges, never over water)
    const Q = 4, R = Math.ceil(S.max / Q) + 2, N = 2 * R + 1, seen = new Uint8Array(N * N), q = [R * N + R]; seen[q[0]] = 1;
    const free = (a, b) => { const x = g[0] + (a - R) * Q, y = g[1] + (b - R) * Q; for (const [u, v] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) if (x + u > 1 && y + v > 1 && x + u < W - 1 && y + v < H - 1 && canStand({ kind: 'npc' }, x + u, y + v)) return true; return false; };
    for (let h = 0; h < q.length; h++) { const a = q[h] % N, b = (q[h] / N) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = a + u, B = b + v; if (A < 0 || B < 0 || A >= N || B >= N || seen[B * N + A]) continue; seen[B * N + A] = 1; if (free(A, B)) q.push(B * N + A); else seen[B * N + A] = 2; } }
    return (x, y) => seen[(Math.round((y - g[1]) / Q) + R) * N + Math.round((x - g[0]) / Q) + R] === 1; };
  const camps = [...ECOS.camps.values()].filter(c => Number.isFinite(c.x) && Number.isFinite(c.y)), dead = SPAWNS.filter(s => s.cem);
  const homes = gates.map(g => ({ at: g, list: S.gate })).concat(wildsTowns().filter(s => s.id !== WILDS_STARTER.town && !(s.x < SW && s.y < SW)).map(s => ({ at: [s.x, s.y], list: S.town })));
  for (const { at, list } of homes) { const near = walk(at); for (const [type, max, pack] of list) { if (!MON[type]) continue; let spare = null, spot = null;
    for (let k = 0; k < 500 && !spot; k++) { const a = rng() * 6.283, r = S.min + rng() * (S.max - S.min), x = Math.floor(at[0] + Math.cos(a) * r), y = Math.floor(at[1] + Math.sin(a) * r);
      if (!ground(x, y) || (gates.length && !WILDS_STARTER.fair.includes(type) && gateD(x, y) < WILDS_STARTER.safe) || !near(x, y)) continue; const reg = regionAt(x, y); if (!reg) continue;
      if (mine.some(s => Math.hypot(s.x - x, s.y - y) < S.apart) || dead.some(s => Math.hypot(s.x - x, s.y - y) < 40) || camps.some(c => Math.hypot(c.x - x, c.y - y) < WILDS_SPREAD.campClear)) continue;
      if (!S.land[type] || reg.kind === S.land[type] || k > 250) spot = [x, y, reg]; else if (!spare) spare = [x, y, reg]; }
    spot = spot || spare; if (!spot) { S.short++; continue; }
    const [x, y, reg] = spot, s = { type, x: x + .5, y: y + .5, r: 12, max, pack, n: 0, next: 0, region: reg.id, eco: 1, biome: reg.kind, wilds: 'near', herd: 1 }; SPAWNS.push(s); mine.push(s); WILDS.added++; S.placed++; } }
  S.ms = Math.round(performance.now() - t0);
}
