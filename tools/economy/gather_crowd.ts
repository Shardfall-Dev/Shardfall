/* A crowd of gatherers for an hour (docs/server/GATHERING.md "Busy ground"): does busy ground stay gatherable, and does it stay
   inside the economy's bounds?   node --import tsx tools/economy/gather_crowd.ts [--heads 100] [--minutes 60] [--seed 1] [--json]
   (exit 1 if a check fails)
   Uses the server's own nodes (server/src/world/gather.ts Nodes: stock, generations, refills, the busy-ground speed-up of
   server/src/world/regrowth.ts) on the real resource layer (server/data/resources.*). Each gatherer keeps to its home ground, as a
   player or a load bot does: the nodes of its kind and grade within its ground's range of home (45 m; the Quay's 140 m, as the load bots). It walks (SF run pace) to the nearest one
   with stock, works it stroke by stroke (SF.GATHER_TIME plus the pause; HIT of the strokes yield, as shop_purses.py counts) until it
   is spent, then moves on; when every node near is spent it waits by the last one (still counted as working there) and looks again.
   Three grounds, as at launch: the Quay training faces (few faces, the load bots' ground), the King's Mine mountainside by
   Abeerdoom (many) and the woods west of Abeerdoom. The crowd splits between them; one lone gatherer on each is the yardstick.
   Checks:
     1. gatherable: in the last quarter hour every ground still yields at least KEEP of the lone gatherer's rate a head;
     2. no gatherer beats one alone (the rate tools/economy/shop_purses.py and the economy sim count for every miner): a head's
        rate over the hour stays under the lone rate (plus 5 % for dice);
     3. the ground never gives more than CROWD.max times its own supply (regrowth.ts) in the last quarter.
   Ground banks (SF.BANK, docs/design/GROUND_BANKS.md): every yielding stroke also takes from the 8 m square's shared bank, and a
   gatherer passes over nodes in a dry square as over spent ones. --no-banks plays the hour without them (what v0.324 did).
   The same seed gives the same numbers. --before plays the same hour with the speed-up off (what v0.321 did). */
import path = require('node:path');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadResources, Nodes, type Spot, type ResourceData } from '../../server/src/world/gather';
import { CROWD } from '../../server/src/world/regrowth';

const ROOT = path.join(__dirname, '..', '..');
export const HIT = .7, KEEP = .5, PAUSE = .15;
export interface Ground { name: string; skill: 'mining' | 'lumberjacking'; x: number; y: number; maxTier: number; range: number }
export const GROUNDS: Ground[] = [
  { name: 'Quay faces', skill: 'mining', x: 92, y: 300, maxTier: 1, range: 140 },   // the load bots' mining ground (tests/server/load/population.ts faces: within 140 m),
  { name: "King's Mine", skill: 'mining', x: 600, y: 815, maxTier: 1, range: 45 },
  { name: 'Abeerdoom west woods', skill: 'lumberjacking', x: 230, y: 940, maxTier: 1, range: 45 },
];
const mulberry = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

let cache: { R: ResourceData; SF: any; tileAt: (x: number, y: number) => number } | null = null;
function setup() {
  if (cache) return cache;
  const T = loadTerrain(ROOT), R = loadResources(ROOT, T.hash), SF = adapter.load().SF;
  return cache = { R, SF, tileAt: () => 0 };
}
/* the nodes of a ground: its kind, at or under its grade, within RANGE of home, nearest first */
function nodesOf(R: ResourceData, g: Ground): Spot[] {
  const out: Spot[] = [], k = g.skill === 'mining' ? 1 : 2;
  const RANGE = g.range;
  for (let y = Math.floor(g.y - RANGE); y <= g.y + RANGE; y++) for (let x = Math.floor(g.x - RANGE); x <= g.x + RANGE; x++) {
    if (x < 0 || y < 0 || x >= R.W || y >= R.H) continue; const b = R.layer[y * R.W + x], tier = (b >> 2) & 3;
    if ((b & 3) !== k || tier > g.maxTier || Math.hypot(x + .5 - g.x, y + .5 - g.y) > RANGE) continue;
    out.push({ skill: g.skill, tier, x, y, tile: 0 });
  }
  return out.sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y));
}
/* what a ground's nodes give by themselves, yielding strokes a second (regrowth.ts supply, over the ground's own nodes) */
function supplyOf(SF: any, list: Spot[]) { return list.reduce((a, s) => a + SF.REGIONS[s.tier].stock / SF.REGIONS[s.tier].refill, 0); }

interface Head { id: string; g: number; x: number; y: number; node: Spot | null; busy: number; yields: number; q: number[] }
export interface GroundReport { name: string; heads: number; nodes: number; supply: number; lonePerMin: number; perMinByQuarter: number[]; perMinHour: number; strokesLastQuarter: number; supplyCapLastQuarter: number }
export interface Report { heads: number; minutes: number; seed: number; before: boolean; grounds: GroundReport[]; fails: string[] }

/* one run: `heads` gatherers split over the grounds (heads per ground in `split`, else even), for `minutes` */
export function play(o: { heads: number; minutes: number; seed: number; before?: boolean; noBanks?: boolean; split?: number[]; grounds?: Ground[] }): { perHead: number[][]; strokesQ: number[][] } {
  const { R, SF } = setup(), grounds = o.grounds || GROUNDS, rng = mulberry(o.seed * 7919 + 1), nodes = new Nodes(R, SF);
  const max0 = CROWD.max; if (o.before) CROWD.max = 1;
  try {
    const lists = grounds.map(g => nodesOf(R, g)), run = SF.WALK, Q = o.minutes * 60 / 4;
    const split = o.split || grounds.map((_, i) => Math.floor(o.heads / grounds.length) + (i < o.heads % grounds.length ? 1 : 0));
    const heads: Head[] = []; split.forEach((n, gi) => { for (let i = 0; i < n; i++) { const g = grounds[gi], a = rng() * Math.PI * 2, r = rng() * 8; heads.push({ id: `g${gi}-${i}`, g: gi, x: g.x + Math.cos(a) * r, y: g.y + Math.sin(a) * r, node: null, busy: rng() * 3, yields: 0, q: [0, 0, 0, 0] }); } });
    const strokesQ = grounds.map(() => [0, 0, 0, 0]);
    const DT = .25, end = o.minutes * 60;
    for (let now = 0; now < end; now += DT) {
      const qi = Math.min(3, Math.floor(now / Q));
      for (const h of heads) {
        if (now < h.busy) continue;
        const g = grounds[h.g], list = lists[h.g];
        let st = h.node ? nodes.peek(h.node.x, h.node.y) : null;
        const dry = (s: Spot) => { if (o.noBanks) return false; const b = nodes.peekBank(s, now); return !!b && b.n <= 0; };
        if (!h.node || (st && st.n <= 0 && now <= st.t) || dry(h.node)) {   // pick the nearest node with stock (a spent one shows its mark)
          if (h.node) nodes.crowd.worked(h.id, h.node, now);   // standing at a spent node: still working this ground
          let best: Spot | null = null, bd = Infinity;
          for (const s of list) { const o2 = nodes.peek(s.x, s.y); if ((o2 && o2.n <= 0 && now <= o2.t) || dry(s)) continue; const d = Math.hypot(s.x + .5 - h.x, s.y + .5 - h.y); if (d < bd) { bd = d; best = s; } }
          if (!best) { h.busy = now + 15; continue; }   // all spent: wait and look again (as the load bots)
          h.node = best; h.busy = now + Math.max(0, bd - 1.5) / run; h.x = best.x + .5; h.y = best.y + 1.5; continue;
        }
        const s = h.node; nodes.crowd.worked(h.id, s, now);
        const node = nodes.stock(s, now, rng);
        h.busy = now + SF.GATHER_TIME[s.skill] + PAUSE;
        if (node.n <= 0) continue;
        const bank = o.noBanks ? null : nodes.bank(s, now, rng); if (bank && bank.n <= 0) continue;
        if (rng() < HIT) { node.n--; h.yields++; h.q[qi]++; strokesQ[h.g][qi]++; if (node.n <= 0) node.t = now + nodes.refillNow(s, now); if (bank) SF.bankTake(bank, now, bank.t ? 0 : nodes.bankRefillNow(s, now, rng)); }
      }
      if (Math.abs(now % 5) < DT / 2) nodes.refilled(now);
    }
    const perHead = grounds.map((_, gi) => { const hs = heads.filter(h => h.g === gi); return [0, 1, 2, 3].map(q => hs.length ? hs.reduce((a, h) => a + h.q[q], 0) / hs.length / (Q / 60) : 0); });
    return { perHead, strokesQ };
  } finally { CROWD.max = max0; }
}

export function report(o: { heads: number; minutes: number; seed: number; before?: boolean; noBanks?: boolean }): Report {
  const { R, SF } = setup(), Q = o.minutes * 60 / 4, fails: string[] = [];
  const crowdRun = play(o);
  const grounds = GROUNDS.map((g, gi) => {
    const lone = play({ heads: 1, minutes: o.minutes, seed: o.seed, split: GROUNDS.map((_, i) => i === gi ? 1 : 0), before: o.before, noBanks: o.noBanks }).perHead[gi];
    const lonePerMin = lone.reduce((a, b) => a + b, 0) / 4, q = crowdRun.perHead[gi], heads = Math.floor(o.heads / GROUNDS.length) + (gi < o.heads % GROUNDS.length ? 1 : 0);
    const supply = supplyOf(SF, nodesOf(R, g));
    const perMinHour = q.reduce((a, b) => a + b, 0) / 4, cap = supply * CROWD.max * Q;
    const r: GroundReport = { name: g.name, heads, nodes: nodesOf(R, g).length, supply: +supply.toFixed(3), lonePerMin: +lonePerMin.toFixed(2), perMinByQuarter: q.map(v => +v.toFixed(2)), perMinHour: +perMinHour.toFixed(2), strokesLastQuarter: crowdRun.strokesQ[gi][3], supplyCapLastQuarter: Math.round(cap) };
    if (!o.before) {
      if (q[3] < KEEP * lonePerMin) fails.push(`${g.name}: ${q[3].toFixed(2)} yielding strokes a minute a head in the last quarter, under ${KEEP} × the lone ${lonePerMin.toFixed(2)}`);
      if (perMinHour > lonePerMin * 1.05) fails.push(`${g.name}: a head yields ${perMinHour.toFixed(2)} a minute, more than one gatherer alone (${lonePerMin.toFixed(2)})`);
      if (r.strokesLastQuarter > cap) fails.push(`${g.name}: ${r.strokesLastQuarter} yields in the last quarter, over ${CROWD.max} × the ground's own supply (${Math.round(cap)})`);
    }
    return r;
  });
  return { heads: o.heads, minutes: o.minutes, seed: o.seed, before: !!o.before, grounds, fails };
}

if (require.main === module) {
  const a = process.argv.slice(2), arg = (k: string, d: number) => { const i = a.indexOf('--' + k); return i >= 0 ? +a[i + 1] : d; };
  const o = { heads: arg('heads', 100), minutes: arg('minutes', 60), seed: arg('seed', 1), noBanks: a.includes('--no-banks') };
  const show = (r: Report) => {
    if (a.includes('--json')) { console.log(JSON.stringify(r, null, 1)); return; }
    console.log(`${r.before ? 'BEFORE (no speed-up)' : 'busy ground'}: ${r.heads} gatherers, ${r.minutes} min, seed ${r.seed}`);
    for (const g of r.grounds) console.log(`  ${g.name.padEnd(22)} ${String(g.heads).padStart(3)} heads, ${String(g.nodes).padStart(4)} nodes, supply ${g.supply}/s; lone ${g.lonePerMin}/min; a head by quarter ${g.perMinByQuarter.join(' / ')} (hour ${g.perMinHour}); last quarter ${g.strokesLastQuarter} ≤ cap ${g.supplyCapLastQuarter}`);
  };
  if (a.includes('--before')) show(report({ ...o, before: true }));
  const r = report(o); show(r);
  if (r.fails.length) { for (const f of r.fails) console.log('FAIL ' + f); process.exit(1); }
  console.log('ALL PASS');
}
