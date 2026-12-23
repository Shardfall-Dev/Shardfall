/* MP-05-09f — treasure maps online (docs/server/DUNGEON_DEVICES.md "Treasure maps"). The rules are the offline game's
   (src/game.js newTreasureMap / ITEM_SKILL.decode / digUse / TASKS.dig → treasureUp / treasureLoot, killMon and chestLoot's map
   drops, src/skills.js SK.TMAP_*); this file holds the pure parts, World (world.ts) applies them.
     · Where maps come from: a creature of difficulty 75 or more leaves one in its remains 15 times in 100 (level 1-3), a boss
       always (level 4 or 5); a third-tier chest holds one 20 times in 100 (level 1-2); a dug treasure chest 30 times in 100 (one
       level up, at most 5). A map is an item 'tmap' { level, seed, tx, ty }: the spot is picked by the server when the map is made,
       from the map's own seed (open ground a character may stand on, not protected town ground, not a stair, not inside a dungeon
       level), and kept on the item like any other property.
     · Decoding: item { op: 'decode', item } with a mapmaker's pen in the backpack and Cartography at least the level's floor
       (SK.tmapWindow: -3 / 41 / 51 / 61 / 70, a 60-point window). Cartography is checked and learned; a success marks the map
       decoded and the page pins the spot. A failure leaves the map as it was.
     · Digging: item { op: 'dig', item? } within DIG.reach (3 m) of a decoded map's spot, with a pickaxe in the backpack or in hand,
       DIG.time (3 s) standing still. Then the map is dug (saved with it), a locked chest stands on the spot (tier 2 from level 3, its
       trap TRAP[level]) and its guardians rise (SK.TMAP_GUARDS: from skeletons to an earth elemental) and go for the digger. The chest
       is picked, trapped, searched and disarmed as any other chest (chests.ts); its loot is treasureLoot. When its loot decays the
       chest is gone for good, as offline.
     · Where a map may point and a chest may stand (QA-025/026, #506): spotFault. A map is never made pointing nowhere (mapSpot scans
       when its tries fail, and gives no map when the world has no spot); a dug chest restored where the ground no longer keeps the
       rules moves to the nearest spot that does (chestFault, nearestSpot), never deleted; a map whose spot a house now covers points at the
       nearest open spot when its owner comes to dig; a house is not placed over a dug chest.
     · A dug chest is the realm's: kept through a restart by the 'treasure' world system (this file, treasureSystem), written in
       the same transaction as the dug map (QA-024: every write that carries the ground carries this row). An opened one comes back only together with its open loot (ground.ts
       kind 'h'); if that loot did not come back, the chest does not either (it would be a second roll of the same treasure).
   Pure apart from the state it is given: no I/O, no timers; the caller owns time and randomness. */
import COL = require('../../../shared/collision');
import { inPocket, type Pocket } from './travel';
import { chestLoot } from './chests';
import type { RareWho } from './items';
import type { WorldSystem } from './living';

export const DIG = { time: 3, reach: 3 };   // game.js digUse / TASKS.dig (standing still: chests.ts CHEST.still, the same as a lock)
export const TRAP = [0, 30, 45, 60, 75, 90];   // game.js TMAP_TRAP: a dug chest's trap by map level
export const DROP = { strong: .15, again: .3, diff: 75 };   // game.js killMon / treasureLoot (a chest's 20 in 100 is chests.ts chestLoot)
export const tmapSpawner = (type: string) => `tm:${type}`;   // the guardians' spawners (never fill by themselves, like a mimic's)
/* QA-025 (#506): a spot's ground must join at least this many walkable tiles (4 neighbours, tile centres). The real world's sealed
   cliff plateaus and islets are at most 318 tiles, its smallest town ground 8,518 (tools/qa/treasure_sweep.ts); before this rule
   about 1 map in 1,000 pointed at a plateau nobody can walk to. */
export const ROOM = 1000;

/* game.js mulberry: a map's own stream, so its spot is decided by its seed */
export function mulberry(s: number) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* whether the walkable ground at (x, y) joins at least ROOM tiles. The ground is the world's own (no houses, doors open), so the
   answer never changes for a world: kept per world's tiles, every tile a flood touched marked with it. */
const ROOMY = new WeakMap<object, Uint8Array>();   // 0 unknown, 1 roomy, 2 sealed
export function roomy(w: COL.World, x: number, y: number): boolean {
  let m = ROOMY.get(w.tiles); if (!m) ROOMY.set(w.tiles, m = new Uint8Array(w.W * w.H));
  const k0 = y * w.W + x; if (m[k0]) return m[k0] === 1;
  if (!COL.canStand(w, x + .5, y + .5)) return false;
  const seen = new Set<number>([k0]), q = [k0];
  while (q.length && seen.size < ROOM) {
    const k = q.pop()!, cx = k % w.W, cy = (k - cx) / w.W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, nk = ny * w.W + nx;
      if (nx < 0 || ny < 0 || nx >= w.W || ny >= w.H || seen.has(nk) || !COL.canStand(w, nx + .5, ny + .5)) continue;
      if (m[nk] === 1) { for (const j of seen) m[j] = 1; return true; }   // joins ground already known to be roomy
      seen.add(nk); q.push(nk);
    }
  }
  const v = seen.size >= ROOM ? 1 : 2; for (const j of seen) m[j] = v; return v === 1;
}
/* why (x, y) is no place for a map's spot or a dug chest, '' when it is: on the map, ground a character may stand on (w: the realm's
   view, so a house's walls count), not a stair, not inside a dungeon level, not protected town ground, not in a doorway, not on a house's floor (live),
   and ground that joins the walkable world (base: the world's own ground, for roomy) */
export function spotFault(w: COL.World, pockets: Pocket[], prot: (x: number, y: number) => boolean, x: number, y: number, base: COL.World = w): string {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= w.W || y >= w.H) return 'edge';
  if (!COL.canStand(w, x + .5, y + .5)) return 'stand';
  if (COL.stairAt(w, x + .5, y + .5)) return 'stair';
  if (inPocket(pockets, x, y)) return 'pocket';
  if (prot(x + .5, y + .5)) return 'prot';
  if (w.doorK && w.doorK.has(y * w.W + x)) return 'door';
  if (w.hin && w.hin.size && COL.houseAt(w, x + .5, y + .5)) return 'house';
  if (!roomy(base, x, y)) return 'sealed';
  return '';
}

/* QA-026: why a chest already standing at (x, y) cannot stay there ('' when it can): off the map, on ground no one may stand on (the
   world changed under it: water, a wall), on a stair or in a doorway (it would block the way). Town ground, a dungeon level, a small
   patch of ground do not move a chest: a wreck's chest is hauled ashore beside its angler wherever that is, docks and islets too. */
export function chestFault(w: COL.World, x: number, y: number): string {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= w.W || y >= w.H) return 'edge';
  if (!COL.canStand(w, x + .5, y + .5)) return 'stand';
  if (COL.stairAt(w, x + .5, y + .5)) return 'stair';
  if (w.doorK && w.doorK.has(y * w.W + x)) return 'door';
  return '';
}
/* game.js newTreasureMap: open, walkable wilderness away from towns, outside the dungeon levels. 400 tries from the map's own
   stream; when they all fail (sparse land: QA-025 found it never happens on the real world in 500,000 maps, but a smaller or changed
   world could), every tile is scanned in order from a start the same stream picks, so a spot is found whenever one exists. null
   when none does: no map is made rather than one that points nowhere. */
export function mapSpot(seed: number, w: COL.World, pockets: Pocket[], prot: (x: number, y: number) => boolean, base: COL.World = w): { x: number; y: number } | null {
  const rng = mulberry(seed);
  for (let k = 0; k < 400; k++) {
    const x = Math.floor(rng() * w.W), y = Math.floor(rng() * w.H);
    if (!spotFault(w, pockets, prot, x, y, base)) return { x, y };
  }
  const N = w.W * w.H, start = Math.floor(rng() * N);
  for (let i = 0; i < N; i++) { const k = (start + i) % N, x = k % w.W, y = (k - x) / w.W; if (!spotFault(w, pockets, prot, x, y, base)) return { x, y }; }
  return null;
}
/* QA-026: the nearest spot to (x, y) that keeps the rules, ring by ring (square rings, then the closest on a ring), up to maxR */
export function nearestSpot(w: COL.World, pockets: Pocket[], prot: (x: number, y: number) => boolean, x: number, y: number, maxR = 40, base: COL.World = w): { x: number; y: number } | null {
  for (let r = 0; r <= maxR; r++) {
    let best: { x: number; y: number } | null = null, bd = Infinity;
    for (let ty = y - r; ty <= y + r; ty++) for (let tx = x - r; tx <= x + r; tx++) {
      if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) !== r) continue;
      const d = Math.hypot(tx - x, ty - y); if (d >= bd || spotFault(w, pockets, prot, tx, ty, base)) continue;
      best = { x: tx, y: ty }; bd = d;
    }
    if (best) return best;
  }
  return null;
}
export type MapMaker = (lvl: number) => any;
/* a new map of a level, its spot found by spot(seed); null when the world has no spot for it (QA-025: no map rather than a bad one) */
export function newMap(SF: any, lvl: number, rng: () => number, spot: (seed: number) => { x: number; y: number } | null): any {
  const seed = Math.floor(rng() * 1e9), at = spot(seed);
  return at ? SF.newItem('tmap', 1, { level: lvl, seed, tx: at.x, ty: at.y }) : null;
}
/* game.js killMon: the level of the map a dead creature leaves, 0 for none (a boss always: 4 or 5; one of difficulty 75 up 15 in 100: 1-3) */
export function creatureMap(d: { boss?: boolean; diff?: number }, rng: () => number): number {
  if (!(d.boss || (d.diff || 0) >= DROP.diff)) return 0;
  if (!(rng() < (d.boss ? 1 : DROP.strong))) return 0;
  return d.boss ? 4 + (rng() < .5 ? 1 : 0) : 1 + Math.floor(rng() * 3);
}

/* item { op: 'decode' } (game.js ITEM_SKILL.decode): why not, or null */
export function decodeRefusal(SF: any, ch: any, it: any): string | null {
  if (!it || it.id !== 'tmap') return 'Choose a treasure map in your backpack.';
  if (it.decoded) return `The map shows a spot near ${it.tx}, ${it.ty}. It is pinned on your map.`;
  if (!SF.count(ch.pack, 'mappen')) return 'You need a mapmaker\'s pen to decode a map.';
  const lvl = levelOf(it), w = SF.SK.tmapWindow(lvl);
  if (SF.SK.value(ch, 'cartography') < w[0]) return `You cannot make anything of this level ${lvl} map yet.`;
  return null;
}
export const levelOf = (it: any) => (Number.isInteger(it && it.level) && it.level >= 1 && it.level <= 5 ? it.level : 1);
export const validSpot = (it: any, W: number, H: number) => Number.isInteger(it.tx) && Number.isInteger(it.ty) && it.tx >= 0 && it.ty >= 0 && it.tx < W && it.ty < H;
const hasPickaxe = (ch: any) => !!ch.pack.items.some((i: any) => i.id === 'pickaxe') || !!(ch.equip && ch.equip.weapon && ch.equip.weapon.id === 'pickaxe');
/* item { op: 'dig' } (game.js digUse): the decoded, undug map whose spot is within reach (the one named, else the first), or why not */
export function digMap(ch: any, sid: string | undefined, x: number, y: number): { it: any } | { why: string } {
  const near = (i: any) => i.id === 'tmap' && i.decoded && !i.dug && Number.isFinite(i.tx) && Math.hypot(i.tx + .5 - x, i.ty + .5 - y) <= DIG.reach;
  const it = sid ? ch.pack.items.find((i: any) => i.sid === sid && near(i)) : ch.pack.items.find(near);
  if (!it) return { why: 'You are not near the spot on any decoded map.' };
  if (!hasPickaxe(ch)) return { why: 'You need a pickaxe to dig.' };
  return { it };
}
/* the same at the end of the work: the map still in the pack, still decoded and undug, the digger still near its spot, a pickaxe */
export function digStill(ch: any, sid: string, x: number, y: number): { it: any } | { why: string } {
  const it = ch.pack.items.find((i: any) => i.sid === sid);
  if (!it || it.id !== 'tmap' || !it.decoded || it.dug) return { why: 'That map is no longer in your backpack.' };
  if (Math.hypot(it.tx + .5 - x, it.ty + .5 - y) > DIG.reach + .5) return { why: 'You moved away from the spot.' };
  if (!hasPickaxe(ch)) return { why: 'You no longer have a pickaxe.' };
  return { it };
}
/* game.js treasureUp: the chest's tier by level */
export const chestTier = (lvl: number) => (lvl >= 3 ? 2 : 1);

/* game.js treasureLoot: the tier's chest loot (its own map roll too), the level's gold, a piece of good gear per level (worn 70-100,
   a hidden magic property 8 times in 10, up to the map's level), and 30 in 100 a map one level up */
export function treasureLoot(SF: any, lvl: number, rng: () => number, map: MapMaker, who: RareWho = 'player'): any[] {
  const items = chestLoot(SF, chestTier(lvl), rng, map, who), rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1)), pick = <T>(l: T[]) => l[Math.floor(rng() * l.length)];
  const g = SF.SK.TMAP_GOLD[lvl]; items.push(SF.newItem('gold', rnd(g[0], g[1])));
  const pool = ['kryss', 'battleaxe', 'spear', 'mace', 'waraxe', 'chain_tunic', 'plate_arms', 'kite_shield', 'closed_helm'].concat(SF.WEAPON_NEW || []).filter((id: string) => SF.ITEMS[id]);
  for (let i = 0; i < lvl; i++) {
    const id = pick(pool), pct = rnd(70, 100);
    let it: any;
    if (SF.EQ.isGear(id)) { it = SF.EQ.make(id, { origin: 'loot' }); if (it.omax) it.cond = Math.max(1, Math.round(it.omax * pct / 100)); }
    else it = SF.newItem(id, 1, SF.WEARABLE(id) ? { cond: pct, maxc: 100 } : null);
    if (rng() < .8) SF.MAGIC_LOOT.enchant(it, lvl, rng);   // UOR-7
    items.push(it);
  }
  { const xi = SF.MAGIC_LOOT.treasureExtra(lvl, rng); if (xi) items.push(xi); }   // UOR-7 (game.js treasureLoot)
  if (rng() < DROP.again) { const m = map(Math.min(5, lvl + 1)); if (m) items.push(m); }
  if (SF.RARES) { const ri = SF.RARES.treasure(lvl, rng, who, items.some(SF.RARES.is)); if (ri) items.push(ri); }   // SBX-9 (game.js treasureLoot): a rare decoration in the hoard
  return items;
}

/* the dug chests of a realm through a restart: [x, y, level, trap, opened] */
export type TreasureRow = [number, number, number, number, number];
export interface TreasureHost {
  treasureRows(realmId: string): TreasureRow[];
  restoreTreasure(realmId: string, rows: TreasureRow[]): { restored: number; dropped: number; moved: number };
}
export function treasureSystem(world: TreasureHost, realmId: string, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'treasure', version: 1,
    restore(saved) {
      if (!saved) return;
      if (saved.version !== 1 || !saved.data || !Array.isArray(saved.data.rows)) throw new Error('treasure row: not a list of dug chests');
      const r = world.restoreTreasure(realmId, saved.data.rows);
      if (r.restored || r.dropped) note('dug treasure chests restored', { realm: realmId, restored: r.restored, dropped: r.dropped, moved: r.moved });
    },
    snapshot: () => ({ rows: world.treasureRows(realmId) }) };
}
