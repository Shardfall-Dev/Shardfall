/* "In Mynoc, by Ansel, armourer": a place in the world in words the owner knows from playing (the live page, ops/live-page.ts).
   Towns, their keepers, shrines, dungeon levels and upper floors; anywhere else the distance and direction to the nearest shrine. */
import { townAt, type WatchData } from '../world/watch';

export interface PlaceData {
  watch: WatchData | null; pockets: [number, number, number, string][];
  posts: { name: string; x: number; y: number }[]; shrines: { id: string; x: number; y: number }[]; storeys: { foot: [number, number]; box: [number, number, number, number] }[];
}
const TOWNS: Record<string, string> = { abeerdoom: 'Abeerdoom', quay: 'the Quay', mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen', camp: 'the Ashfen camp', southwatch: 'Southwatch' };
const DUNGEONS: Record<string, string> = { bell: 'the Sunken Bell', hd: 'Hollowdeep', lk: "Liar's Keep", gm: 'the Gilt Maw', sr: 'Sorrowstone', wh: 'Wyrmhold' };
const NEAR_KEEPER = 14, AT_SHRINE = 60;
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];   // north is -y

const nearest = <T extends { x: number; y: number }>(list: T[], x: number, y: number) => {
  let best: T | null = null, d = Infinity; for (const p of list) { const n = Math.hypot(p.x - x, p.y - y); if (n < d) { d = n; best = p; } } return { p: best, d };
};
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export function placeName(g: PlaceData, x: number, y: number): string {
  for (const s of g.storeys) { const [x0, y0, x1, y1] = s.box; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return placeName({ ...g, storeys: [] }, s.foot[0], s.foot[1]) + ', upstairs'; }
  for (const [px, py, size, id] of g.pockets) if (x >= px && x < px + size && y >= py && y < py + size) {
    const m = /^([a-z]+)(\d+)$/.exec(id); return m && DUNGEONS[m[1]] ? `${capital(DUNGEONS[m[1]])}, level ${m[2]}` : 'A dungeon';
  }
  const keeper = nearest(g.posts, x, y), by = keeper.p && keeper.d <= NEAR_KEEPER ? `, by ${keeper.p.name}` : '', s = nearest(g.shrines, x, y);
  const town = (g.watch && townAt(g.watch, x, y)) || (s.p && s.d <= AT_SHRINE ? s.p.id : null); if (town) return capital(TOWNS[town] || town) + by;
  if (!s.p) return 'Somewhere in the wild';
  return `${Math.round(s.d / 10) * 10} m ${WAYS[(Math.round(Math.atan2(y - s.p.y, x - s.p.x) / (Math.PI / 4)) + 8) % 8]} of ${TOWNS[s.p.id] || s.p.id}${by}`;
}
