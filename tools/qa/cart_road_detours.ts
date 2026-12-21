/* Static survey for the crafting-first exploration pilot. No world state is written. */
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadTownsfolk } from '../../server/src/world/townsfolk';
import { housingReasonAt, loadHousingMask } from '../../server/src/world/housing';

type Point = [number, number];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const center = (a: Point): Point => [Math.floor(a[0]) + .5, Math.floor(a[1]) + .5];

export function roadDistance(p: Point, road: Point[]) {
  let nearest = Infinity;
  for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return nearest;
}

export function surveyDetours(root: string) {
  const terrain = loadTerrain(root);
  const road = loadTownsfolk(root, terrain.hash).trader!.roads['mynoc>vespar'];
  const map = COL.view(terrain.world);
  map.doors.forEach((_, i) => COL.setDoor(map, i, false));
  const mask = loadHousingMask(root, terrain.hash);
  const sim = adapter.loadSim(), SF = adapter.load().SF;
  const walkSpeed = SF.WALK * MV.MOVE_SCALE;
  const open = ([x, y]: Point) => x >= 0 && y >= 0 && x < map.W && y < map.H
    && COL.canStand(map, x, y) && !COL.stairAt(map, x, y);
  const clear = (a: Point, b: Point) => {
    const steps = Math.max(1, Math.ceil(distance(a, b) * 8));
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      if (!open([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return false;
    }
    return true;
  };

  function search(from: Point, to: Point, pass: (p: Point) => boolean): Point[] | null {
    const s = sim.newSearch({
      sx: Math.floor(from[0]), sy: Math.floor(from[1]), gx: Math.floor(to[0]), gy: Math.floor(to[1]),
      passable: (x, y) => pass([x + .5, y + .5]),
      canStep: (x, y, nx, ny) => clear([x + .5, y + .5], [nx + .5, ny + .5]),
      bounds: [Math.min(from[0], to[0]) - 70, Math.min(from[1], to[1]) - 70,
        Math.max(from[0], to[0]) + 70, Math.max(from[1], to[1]) + 70].map(Math.floor),
      maxNodes: 10_000
    });
    while (s.status === 'running') s.step(512);
    if (!s.path?.length) return null;
    return s.path.map(([x, y]) => [x + .5, y + .5]);
  }

  const probes = [
    { name: 'western approach', start: 2, end: 3, side: 1 },
    { name: 'eastern approach', start: 3, end: 4, side: -1 }
  ];
  const results = probes.map(({ name, start, end, side }) => {
    const entry = center(road[start]), exit = center(road[end]), direct = distance(entry, exit);
    const dx = (exit[0] - entry[0]) / direct, dy = (exit[1] - entry[1]) / direct;
    const offRoad = (p: Point) => open(p) &&
      (distance(p, entry) <= 8 || distance(p, exit) <= 8 || roadDistance(p, road) >= 5);
    for (const fraction of [.5, .4, .6]) {
      for (const offset of [28, 38, 48, 58]) {
        const site = center([entry[0] + dx * direct * fraction - dy * side * offset,
          entry[1] + dy * direct * fraction + dx * side * offset]);
        if (roadDistance(site, road) < 20) continue;
        const footprint = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [site[0] + x, site[1] + y] as Point));
        if (!footprint.every(p => open(p) && housingReasonAt(mask, Math.floor(p[0]), Math.floor(p[1])) === 'ok')) continue;
        const approach = search(entry, site, offRoad);
        if (!approach) continue;
        const taken = new Set(approach.filter(p => distance(p, site) > 3).map(p => p.join(',')));
        const onward = search(site, exit, p => offRoad(p) && !taken.has(p.join(',')));
        if (!onward) continue;
        const route = [...approach, ...onward.slice(1)];
        if (!route.every((p, i) => !i || clear(route[i - 1], p))) continue;
        const length = route.reduce((n, p, i) => i ? n + distance(p, route[i - 1]) : n, 0);
        return { name, entry, site, exit, roadOffsetM: Math.round(roadDistance(site, road)), route,
          routeM: Math.round(length), directM: Math.round(direct), estimatedExtraWalkS: Math.round((length - direct) / walkSpeed) };
      }
    }
    return { name, entry, exit, reason: 'No eligible site and connected return route in the sample' };
  });
  return { build: terrain.build, world: terrain.hash, results };
}

if (require.main === module) {
  process.stdout.write(JSON.stringify(surveyDetours(path.join(__dirname, '../..')), null, 2) + '\n');
}
