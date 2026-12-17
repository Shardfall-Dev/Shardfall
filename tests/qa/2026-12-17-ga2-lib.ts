/* Gameplay audit II, item 6 (extend testing): the shared harness of the 200-actor campaigns tests/qa/2026-12-17-ga2-*.test.ts.
   Native runner: node --import tsx --test tests/qa/2026-12-17-ga2-<name>.test.ts (one file at a time: each loads the world).
   What it gives a campaign:
     - world(): a World over the exported terrain, population, economy and resources, with a Ledger (the economy journal) and a sink;
     - timing(): per-tick wall time of World.step and, inside each tick, the time of every system that runs through World.guard
       (the same wrapper the scratch profiler of PR #639 used), so a slow tick names the system that spent it;
     - census(): every item and gold piece the world holds (characters incl. nested containers, remains and piles, ships' holds,
       houses' lock downs and secures, vendors' goods and purses) for conservation checks;
     - journal(): every journal row recorded (character rows and ground/system rows), and the two conservation laws the journal
       promises (server/src/world/ledger.ts): per holder, the sum of `moves` is the change of its gold; over the realm, the sum
       of `gold` (sources minus sinks) is the change of the gold that exists. Items: a row's item without `from` is made, without
       `to` is destroyed; the change of every item id's units over all holders must equal made minus destroyed.
   Nothing here changes a rule of the game. Measured numbers only: every campaign prints one JSON line of what it saw. */
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadEconomy } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import { Ledger, type Entry } from '../../server/src/world/ledger';
import { stamp, allItems } from '../../server/src/world/items';
import { World, type Actor } from '../../server/src/world/world';

export const ROOT = path.join(__dirname, '..', '..');
export const T = loadTerrain(ROOT);
export const DATA = loadPopulation(ROOT, T);
export const SIM = adapter.loadSim();
export const ECO = loadEconomy(ROOT, T.hash);
export const RES = loadResources(ROOT, T.hash);
export const R = adapter.load();
export const SF = R.SF;
export const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
export { COL, MV, World, Ledger, stamp, allItems, CLOCK_EPOCH_MS };
export type { Actor, Entry };

let idn = 0;
export const uid = (pre = '8000') => '00000000-0000-4000-' + pre + '-' + String(++idn).padStart(12, '0');

/* a character as the gateway builds one (validateCreation, buildCharacter, rows), then the campaign's skills */
export function character(name: string, skills: [string, number][], stats = { str: 45, dex: 25, int: 10 }, town = 'quay') {
  const v = R.validateCreation({ name: 'Tess', look: SF.CREATION.defaultLook('male'), str: stats.str, dex: stats.dex, int: stats.int, skills, town });
  assert.ok(v.ok, JSON.stringify(v));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: uid() }, i)));
  return ch;
}
export function setSkill(ch: any, k: string, v: number) { ch.skills[k] = Object.assign(ch.skills[k] || { lock: 'up' }, { v: Math.round(v * 10) }); }
/* an item given as test setup (a purse, reagents, a deed): stamped with a fresh id, said where it is used */
export function give(ch: any, id: string, qty = 1, props?: any) { const it = SF.newItem(id, qty, props); it.sid = uid('a000'); SF.addItem(ch.pack, it); return it; }

export function world(o: { clock?: () => number; spawners?: boolean; seed?: number; realm?: string } = {}) {
  const data = o.spawners === false ? Object.assign({}, DATA, { spawners: [] }) : DATA;
  const w = new World(T, { creatures: { data, sim: SIM, clock: worldClock(SIM, o.clock || (() => NOON)), seed: o.seed ?? 5 }, combat: { SF, seed: (o.seed ?? 5) + 4 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = [];
  const keep = new Set(['combat', 'gather', 'counter', 'craft']);
  w.setSink((a, t, p) => { if (keep.has(t)) out.push([a, t, p]); });
  const L = new Ledger(); w.ledger = L; w.onError = () => {}; w.onInventory = () => {};
  return { w, out, L };
}

let seqN = 0;
export function join(w: World, name: string, x: number, y: number, ch: any, extra: any = {}, realm = 'realm') {
  const id = extra.id || uid('9000');
  stamp(SF, allItems(ch));
  const a = w.add(Object.assign({ characterId: id, accountId: 'acc-' + id, realmId: realm, info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} },
    position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }, extra)).actor;
  a.s.x = x; a.s.y = y; (w as any).place(a); a.viewing = true; if ((w as any).setHouseAway) w.setHouseAway(id, 0);
  return a;
}
export const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
export const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
export const secs = (w: World, s: number) => steps(w, Math.round(s / MV.STEP));
export const goldOf = (a: Actor) => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
/* the character can still walk: some direction of real input moves it */
export function canWalk(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let i = 0; i < 10; i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length + (seqN++ * 0), x: dx, y: dy, w: 1, r: false } as any]); w.step(); }
    if (Math.hypot(a.s.x - x0, a.s.y - y0) > .25) return true;
  }
  return false;
}

/* ---------- timing: per tick and per system (World.guard), as PR #639's scratch profiler ---------- */
export interface Tick { ms: number; sys: Record<string, number> }
export function timing(w: World) {
  const ticks: Tick[] = []; let cur: Record<string, number> | null = null; let on = true;
  const guard = w.guard.bind(w), step = w.step.bind(w);
  (w as any).guard = (where: string, fn: () => void, undo?: () => void) => { const t = performance.now(); try { guard(where, fn, undo); } finally { if (cur) cur[where] = (cur[where] || 0) + performance.now() - t; } };
  (w as any).step = () => { if (!on) return step(); const mine: Record<string, number> = {}; cur = mine; const t = performance.now(); try { step(); } finally { ticks.push({ ms: performance.now() - t, sys: mine }); cur = null; } };
  return {
    ticks, pause() { on = false; }, resume() { on = true; }, reset() { ticks.length = 0; },
    summary(top = 3) {
      const ms = ticks.map(t => t.ms).sort((a, b) => a - b), q = (p: number) => ms.length ? r2(ms[Math.min(ms.length - 1, Math.floor(p * ms.length))]) : 0;
      const tot: Record<string, number> = {}; for (const t of ticks) for (const k in t.sys) tot[k] = (tot[k] || 0) + t.sys[k];
      const worst = ticks.map((t, i) => ({ i, ms: r2(t.ms), top: Object.entries(t.sys).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => k + ' ' + r2(v)) })).sort((a, b) => b.ms - a.ms).slice(0, 3);
      return { ticks: ms.length, avg: ms.length ? r2(ms.reduce((s, x) => s + x, 0) / ms.length) : 0, p50: q(.5), p95: q(.95), p99: q(.99), max: ms.length ? r2(ms[ms.length - 1]) : 0,
        over50: ms.filter(x => x > 50).length, systemsAvg: Object.fromEntries(Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => [k, r2(v / Math.max(1, ms.length))])), worst };
    },
  };
}
export const r2 = (x: number) => Math.round(x * 100) / 100;
/* the wall time of the World's commands (the gateway's value commands run between ticks): per command name, count, avg, p99, max */
export function commandTiming(w: World, names: string[]) {
  const t: Record<string, number[]> = {};
  for (const n of names) { const f = (w as any)[n].bind(w); t[n] = []; (w as any)[n] = (...args: any[]) => { const t0 = performance.now(); try { return f(...args); } finally { t[n].push(performance.now() - t0); } }; }
  return () => Object.fromEntries(Object.entries(t).filter(([, v]) => v.length).map(([k, v]) => { const s = v.slice().sort((a, b) => a - b); return [k, { n: s.length, avg: r2(s.reduce((a, b) => a + b, 0) / s.length), p99: r2(s[Math.min(s.length - 1, Math.floor(.99 * s.length))]), max: r2(s[s.length - 1]) }]; }));
}

/* ---------- census: every item and gold piece the world holds ---------- */
function* deep(items: any[]): Generator<any> { for (const it of items || []) { if (!it) continue; yield it; if (Array.isArray(it.items)) yield* deep(it.items); if (it.cont && Array.isArray(it.cont.items)) yield* deep(it.cont.items); } }
export interface Census { units: Record<string, number>; gold: Record<string, number>; supply: number; sids: number; sidSet: Set<string>; dupes: string[]; bad: string[] }
export function census(w: World, extraHolders: [string, any[]][] = []): Census {
  const units: Record<string, number> = {}, gold: Record<string, number> = {}, seen = new Set<string>(), dupes: string[] = [], bad: string[] = [];
  const hold = (who: string, items: any[]) => {
    for (const it of deep(items)) {
      units[it.id] = (units[it.id] || 0) + (it.qty || 0);
      if (it.id === 'gold') gold[who] = (gold[who] || 0) + it.qty;
      if (typeof it.sid === 'string') { if (seen.has(it.sid)) dupes.push(it.sid + ' ' + it.id + ' @' + who); seen.add(it.sid); }
      if (!SF.itemShapeOk(it)) bad.push(it.id + ' @' + who);
    }
  };
  for (const a of w.actors.values()) if (a.ch) hold(a.characterId, allItems(a.ch));
  for (const r of w.remains.values()) hold('ground', r.cont.items);
  for (const m of (w as any).houses.values()) for (const h of m.values()) { const its: any[] = []; for (const e of h.store.values()) its.push(e.it); hold('house:' + h.id, its); if (h.up && h.up.purse) { gold['house:' + h.id] = (gold['house:' + h.id] || 0) + h.up.purse; units.gold = (units.gold || 0) + h.up.purse; } }
  for (const B of (w as any).vendorBooks.values()) for (const v of B.byId.values()) { if (v.gone) continue; hold('vendor:' + v.id, v.goods.map((g: any) => g.it)); if (v.gold) { gold['vendor:' + v.id] = (gold['vendor:' + v.id] || 0) + v.gold; units.gold = (units.gold || 0) + v.gold; } }
  for (const [k, its] of extraHolders) hold(k, its);
  const supply = Object.values(gold).reduce((s, x) => s + x, 0);
  return { units, gold, supply, sids: seen.size, sidSet: seen, dupes, bad };
}

/* ---------- the journal ---------- */
export function journal(L: Ledger): Entry[] {
  const out: Entry[] = []; for (const l of (L as any).chars.values()) out.push(...l); for (const l of (L as any).grounds.values()) out.push(...l);
  return out;
}
/* the item ids the journal says were made (no `from`) and destroyed (no `to`) */
export function journalItems(es: Entry[]) {
  const d: Record<string, number> = {};
  for (const e of es) for (const m of e.items || []) { if (!m.from && m.to) d[m.def] = (d[m.def] || 0) + m.qty; else if (m.from && !m.to) d[m.def] = (d[m.def] || 0) - m.qty; }
  return d;
}
export function diff(a: Record<string, number>, b: Record<string, number>) { const d: Record<string, number> = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = (b[k] || 0) - (a[k] || 0); if (x) d[k] = x; } return d; }
/* the three laws, checked: per-holder gold = its moves; realm gold change = sources − sinks; item change = made − destroyed */
/* a house or a vendor is a journal holder that turns some items into itself: a deed or a contract moved into it is the house or the
   vendor (not an item it holds), and the keys it hands out come from it. absorbed: items moved into such a holder that no longer
   exist as items; issued: items moved out of one that never went in */
export function holderConversions(es: Entry[], after: Census, also: Set<string> = new Set()) {
  const inside = new Map<string, { def: string; qty: number }>(), issued: Record<string, number> = {}, absorbed: Record<string, number> = {};
  const held = (k?: string) => !!k && (k.startsWith('house:') || k.startsWith('vendor:') || also.has(k));   // also: ships (a deed placed is her remains' id)
  for (const e of es) for (const m of e.items || []) { if (!m.sid) continue;
    if (held(m.to) && !held(m.from)) inside.set(m.sid, { def: m.def, qty: m.qty });
    else if (held(m.from) && !held(m.to)) { if (inside.has(m.sid)) inside.delete(m.sid); else issued[m.def] = (issued[m.def] || 0) + m.qty; } }
  for (const [sid, v] of inside) if (!after.sidSet.has(sid)) absorbed[v.def] = (absorbed[v.def] || 0) + v.qty;
  return { issued, absorbed };
}
export function conservation(before: Census, after: Census, es: Entry[], holders: string[], conversions: boolean | Set<string> = false) {
  const moves: Record<string, number> = {}; let net = 0;
  for (const e of es) { net += e.gold || 0; for (const k in e.moves) moves[k] = (moves[k] || 0) + e.moves[k]; }
  const goldMismatch: Record<string, [number, number]> = {};
  for (const h of holders) { const d = (after.gold[h] || 0) - (before.gold[h] || 0); if (d !== (moves[h] || 0)) goldMismatch[h] = [d, moves[h] || 0]; }
  const unitDelta = diff(before.units, after.units), made = journalItems(es);
  if (conversions) { const cv = holderConversions(es, after, conversions instanceof Set ? conversions : undefined); for (const k in cv.issued) made[k] = (made[k] || 0) + cv.issued[k]; for (const k in cv.absorbed) made[k] = (made[k] || 0) - cv.absorbed[k]; }
  const itemMismatch: Record<string, [number, number]> = {};
  for (const k of new Set([...Object.keys(unitDelta), ...Object.keys(made)])) if (k !== 'gold' && (unitDelta[k] || 0) !== (made[k] || 0)) itemMismatch[k] = [unitDelta[k] || 0, made[k] || 0];   // gold is checked by moves, not as items
  return { supplyDelta: after.supply - before.supply, journalNet: net, goldMismatch, itemMismatch, rows: es.length };
}
export function ops(es: Entry[]) { const m: Record<string, number> = {}; for (const e of es) m[e.op] = (m[e.op] || 0) + 1; return m; }

/* ---------- places ---------- */
/* open ground away from shrines, towns' protection and dungeon pockets: n spots, each with an r-tile clear square */
export function openSpots(w: World, n: number, o: { r?: number; step?: number; from?: { x: number; y: number }; to?: { x: number; y: number }; pred?: (x: number, y: number) => boolean } = {}) {
  const pop = w.population('realm', false)!, r = o.r ?? 2, st = o.step ?? 20, from = o.from || { x: 700, y: 400 }, to = o.to || { x: 2500, y: 1400 }, out: { x: number; y: number }[] = [];
  const ok = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !pop.prot(x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
  for (let y = from.y; y < to.y && out.length < n; y += st) for (let x = from.x; x < to.x && out.length < n; x += st) {
    if (RES.pockets.some((L: any) => x >= L[0] - 4 && x < L[0] + L[2] + 4 && y >= L[1] - 4 && y < L[1] + L[2] + 4)) continue;
    let good = true; for (let dy = -r; dy <= r && good; dy++) for (let dx = -r; dx <= r && good; dx++) good = ok(x + dx + .5, y + dy + .5);
    if (good && (!o.pred || o.pred(x + .5, y + .5))) out.push({ x: x + .5, y: y + .5 });
  }
  return out;
}
export const keeper = (w: World, re: RegExp) => [...w.keepers.values()].find(k => re.test(k.post.name))!;
export function beside(w: World, k: { s: { x: number; y: number } }, i = 0) { return COL.nearestStand(T.world, k.s.x + (i % 5) * .25 - .5, k.s.y + 1.2 + Math.floor(i / 5) * .25, 6)!; }
export const spawner = (type: string) => DATA.spawners.find((s: any) => s.type === type && !/^(sm|fx|mimic|pet|tut):/.test(s.key))!;
