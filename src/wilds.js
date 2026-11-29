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
}
