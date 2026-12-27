/* How hard the dungeon quests are for whoever they are offered to (docs/design/QUEST_DIFFICULTY.md). Swordsmen of the Tactics a quest is made for walk
   from the dungeon's stair to what the quest asks for, in the real server world: its creatures at full strength, its stairs, its rules. They walk with
   real movement input, fight what comes for them, bandage at 85 %, back off below half health and rest between fights. A careful but plain
   player: no potions but antidotes when some are given, no magic, no pets, no luring one at a time. Counts who finished and who died; tunes nothing.
   usage: node --import tsx tools/combat/quest_walk.ts <quest> <shop|made|plate> [runs] [1: tell the story] [Tactics above what the quest names] [company 1-3] [antidotes carried]
     shop: what the shops sell (Poor studded leather, bascinet, metal shield) · made: a smith's iron chain · plate: a smith's iron plate */
import path = require('node:path');
import COL = require('../../shared/collision'); import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadResources } from '../../server/src/world/gather';
import { Ledger } from '../../server/src/world/ledger'; import { World } from '../../server/src/world/world';
const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), W = T.world as any, DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), RES = loadResources(ROOT, T.hash) as any, R = adapter.load(), SF = R.SF;
let n = 0, uid = 0;
const PK = (x: number, y: number) => RES.pockets.find((L: any) => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2])?.[3] ?? 'surface';
const SHOP = { weapon: 'broadsword', body: ['studded_tunic', 'studded_leggings', 'studded_sleeves', 'studded_gloves', 'studded_gorget', 'bascinet', 'metal_shield'] };
const MADE = { weapon: 'broadsword', body: ['chain_tunic', 'chain_leggings', 'studded_sleeves', 'studded_gloves', 'studded_gorget', 'bascinet', 'kite_shield'] };
const PLATE = { weapon: 'broadsword', body: ['plate_chest', 'plate_leggings', 'plate_arms', 'plate_gauntlets', 'plate_gorget', 'plate_helm', 'kite_shield'] };
function person(t: number, kit: string) {
  const v = R.validateCreation({ name: 'Tess', look: SF.CREATION.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value); const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  const S: any = { swordsmanship: Math.max(50, t), tactics: t, anatomy: t * .7, healing: Math.max(40, t * .9), parrying: t * .8 }; for (const k in S) ch.skills[k].v = Math.round(S[k] * 10);
  ch.str = Math.min(100, Math.round(45 + t * .5)); ch.dex = Math.min(80, Math.round(25 + t * .4));
  ch.equip = {}; const G = kit === 'shop' ? SHOP : kit === 'made' ? MADE : PLATE; let cost = 0;
  const mk = (id: string) => { cost += SF.basePrice(id) || 0; const it = kit === 'shop' ? SF.shopItem(id, 1) : SF.newItem(id, 1, { cond: 100 }); it.sid = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0'); return it; };
  ch.equip.weapon = mk(G.weapon); for (const id of G.body) { const sl = SF.EQ.slotOf ? SF.EQ.slotOf(id) : SF.ITEMS[id].slot; ch.equip[sl || SF.ITEMS[id].slot] = mk(id); }
  return { ch, cost };
}
function wayTo(x0: number, y0: number, x1: number, y1: number, goalR = 0): number[][] | null {   // A* over tiles, 8 ways, stairs only as the goal
  const X0 = Math.floor(x0), Y0 = Math.floor(y0), X1 = Math.floor(x1), Y1 = Math.floor(y1), K = (x: number, y: number) => y * W.W + x, h = (x: number, y: number) => { const a = Math.abs(x - X1), b = Math.abs(y - Y1); return Math.max(a, b) + .41 * Math.min(a, b); };
  const open: any[] = [], g = new Map<number, number>(), from = new Map<number, number>(); const push = (f: number, k: number) => { let i = open.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const r = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[i][0] <= open[c][0]) break; [open[c], open[i]] = [open[i], open[c]]; i = c; } } return r; };
  const okC = new Map<number, boolean>(), ok = (x: number, y: number) => { const k = K(x, y); let v = okC.get(k); if (v === undefined) okC.set(k, v = (x === X1 && y === Y1) || COL.canStand(W, x + .5, y + .5) && !COL.stairAt(W, x + .5, y + .5)); return v; };
  g.set(K(X0, Y0), 0); push(h(X0, Y0), K(X0, Y0)); const done = new Set<number>();
  while (open.length && done.size < 60000) { const [, k] = pop(); if (done.has(k)) continue; done.add(k); const x = k % W.W, y = (k - x) / W.W; if (Math.hypot(x - X1, y - Y1) <= goalR) { const out = []; let q: number | undefined = k; while (q !== undefined) { const a = q % W.W; out.push([a + .5, (q - a) / W.W + .5]); q = from.get(q); } return out.reverse(); }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { if (!dx && !dy || !ok(x + dx, y + dy) || dx && dy && (!ok(x + dx, y) || !ok(x, y + dy))) continue; const q = K(x + dx, y + dy), c = g.get(k)! + (dx && dy ? 1.41 : 1); if (c < (g.get(q) ?? 1e9)) { g.set(q, c); from.set(q, k); push(c + h(x + dx, y + dy), q); } } }
  return null;
}
const stairs = () => W.stairs.filter((s: any) => !s[4]);
function nextStair(from: string, to: Set<string>) { const seen = new Set([from]), q: any[] = [[from, null]]; while (q.length) { const [p, f] = q.shift(); if (to.has(p)) return f; for (const s of stairs()) if (PK(s[0] + .5, s[1] + .5) === p) { const b = PK(s[2], s[3]); if (!seen.has(b)) { seen.add(b); q.push([b, f || s]); } } } return null; }
let seq = 0;

export function run(o: any) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: o.seed }, combat: { SF, seed: o.seed + 100 }, resources: RES } as any) as any;
  w.setSink(() => {}); w.ledger = new Ledger(); w.onError = (e: any) => { console.log('ERR', e); }; const N = o.party || 1;
  let got = 0, t = 0, deepest = 'surface', noWay = 0, killer = '', cost0 = 0; const kills: any = {}, foes = new Map<number, any>(), told = new Set<number>(), types = Object.keys(o.types);
  const M: any[] = []; const a0 = COL.nearestStand(W, o.door[0] + 2, o.door[1] + 2, 8)!;
  for (let i = 0; i < N; i++) { const { ch, cost } = person(o.t, o.kit); cost0 = cost; const id = '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
    for (const it of ch.pack.items.filter((i: any) => i.id === 'bandage')) ch.pack.items.splice(ch.pack.items.indexOf(it), 1); const bd = SF.newItem('bandage', o.bands ?? 60); if (!SF.addItem(ch.pack, bd)) ch.pack.items.push(bd); if (o.cure) ch.pack.items.push(SF.newItem('antidote', o.cure)); for (const it of ch.pack.items) if (!it.sid) it.sid = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
    const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', greenhand: null, info: { characterId: id, name: 'Tess' + i, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: a0, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
    a.s.x = a0.x + i * .4; a.s.y = a0.y; a.viewing = true; M.push({ id, a, ch, wp: [], wi: 0, planAt: -9, goalK: '', fl: 0, stuck: 0, lx: a.s.x, ly: a.s.y, sip: -9, rest: false, fleeN: 0, bl: o.bands ?? 60, i }); }
  if (N > 1) for (const m of M.slice(1)) { w.party(M[0].id, { op: 'invite', nid: m.a.nid }); w.party(m.id, { op: 'accept' }); for (let k = 0; k < 90; k++) w.step(); }
  w.step(); const pop = w.population('realm');
  const say = (m: any, ...x: any[]) => o.log && console.log('  ', t.toFixed(0) + 's', '#' + m.i, PK(m.a.s.x, m.a.s.y), `hp ${m.a.hp | 0}/${SF.maxHp(m.ch)}`, ...x);
  const go = (m: any, x: number, y: number, r: number, run = true) => { const a = m.a, k = [x | 0, y | 0, r].join(); if (k !== m.goalK || t - m.planAt > 3 && m.stuck > 8) { m.goalK = k; m.planAt = t; m.wp = wayTo(a.s.x, a.s.y, x, y, r) || []; m.wi = 1; m.stuck = 0; if (!m.wp.length) noWay++; }
    while (m.wi < m.wp.length - 1 && Math.hypot(m.wp[m.wi][0] - a.s.x, m.wp[m.wi][1] - a.s.y) < .35) m.wi++; const q = m.wp[Math.min(m.wi, m.wp.length - 1)]; if (!q) return [0, 0, false]; const dx = q[0] - a.s.x, dy = q[1] - a.s.y, l = Math.hypot(dx, dy); return l < .1 ? [0, 0, false] : [dx / l, dy / l, run && a.s.stam > 25]; };
  const stair = (m: any, st: any) => { let mv = go(m, st[0] + .5, st[1] + .5, 0); if (m.wi >= m.wp.length - 1) { const q = [st[0] + .5 - m.a.s.x, st[1] + .5 - m.a.s.y], l = Math.hypot(q[0], q[1]) || 1; mv = [q[0] / l, q[1] / l, false]; } return mv; };
  const END = (o.maxMin || 30) * 60; let deaths = 0;
  while (t < END && got < o.need) {
    const live = M.filter(m => !m.a.ghost); if (!live.length) break;
    for (const [k, c] of foes) if (c.dead || c.hp <= 0) { foes.delete(k); kills[c.type] = (kills[c.type] || 0) + 1; got += o.types[c.type] || 0; say(live[0], 'killed', c.type, got + '/' + o.need); }
    const lead = live[0], nids = new Set(live.map(m => m.a.nid)), resting = live.some(m => m.rest), pkL = PK(lead.a.s.x, lead.a.s.y);
    for (const m of live) { const a = m.a, ch = m.ch, id = m.id, pk = PK(a.s.x, a.s.y), max = SF.maxHp(ch); m.pk = pk; m.bl = SF.count(ch.pack, 'bandage');
      let mv: any[] = [0, 0, false], thr: any = null, td = 1e9, nthr = 0;
      for (const c of pop.creatures.values()) { if (c.dead || c.hp <= 0 || Math.abs(c.s.x - a.s.x) > 14 || Math.abs(c.s.y - a.s.y) > 14) continue; const d = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y); if (nids.has(c.target) || foes.has(c.nid) && d < 10) { nthr++; const v = d + (N > 1 && M[0].a.armed === c.nid ? -6 : 0); if (v < td) { td = v; thr = c; } } }
      if (thr) td = Math.hypot(thr.s.x - a.s.x, thr.s.y - a.s.y);
      const f = a.hp / max, U = w.uses.get(id), busy = U && U.band;
      if (f < (thr ? .85 : .99) && !busy && t - m.sip > .5) { m.sip = t; const b = ch.pack.items.find((i: any) => i.id === 'bandage'); if (b) w.item(id, { op: 'use', item: b.sid }); }
      if (U && U.poison && !(t < m.cureAt)) { const v = ch.pack.items.find((i: any) => i.id === 'antidote'); if (v) { w.item(id, { op: 'use', item: v.sid }); m.cureAt = t + 10; } }
      if (m.fl > t && f > .85) m.fl = 0; if (thr && f < .5 && m.fl < t && m.fleeN < 40) { m.fl = t + 25; m.fleeN++; say(m, 'flees from', thr.type, 'x' + nthr); }
      if (m.fl > t && thr) { const back = pk === 'surface' ? null : nextStair(pk, new Set(['surface'])); if (a.war) w.setWar(id, false); if (back) mv = go(m, back[0] + .5, back[1] + .5, 0); }
      else if (thr) { m.rest = f < .9; if (a.armed !== thr.nid) { w.setWar(id, true); w.target(id, thr.nid); if (!foes.has(thr.nid)) { foes.set(thr.nid, thr); if (!told.has(thr.nid)) say(m, 'fights', thr.type, 'hp', thr.hp); told.add(thr.nid); killer = thr.type; } }
        if (td > 1.35) { if (td < 3 && m.stuck <= 1) mv = [(thr.s.x - a.s.x) / td, (thr.s.y - a.s.y) / td, false]; else mv = go(m, thr.s.x, thr.s.y, 1, true); } }
      else if (m.rest || f < .7) m.rest = f < .97;
      else if (m !== lead) { if (pk !== pkL) { const st = pk === 'surface' ? stairs().filter((s: any) => Math.hypot(s[0] + .5 - o.door[0], s[1] + .5 - o.door[1]) < 4)[0] : nextStair(pk, new Set([pkL])); if (st) mv = stair(m, st); } else if (Math.hypot(lead.a.s.x - a.s.x, lead.a.s.y - a.s.y) > 2) mv = go(m, lead.a.s.x, lead.a.s.y, 1); }
      else if (resting || live.some(q => PK(q.a.s.x, q.a.s.y) === pk && Math.hypot(q.a.s.x - a.s.x, q.a.s.y - a.s.y) > 7) || live.some(q => q.pk && PK(q.a.s.x, q.a.s.y) !== pk)) { }
      else { const want = new Set<string>(); let best: any = null, bd = 1e9; for (const c of pop.creatures.values()) { if (c.dead || !(c.type in o.types)) continue; const p = PK(c.s.x, c.s.y); if (p === 'surface') continue; want.add(p); if (p === pk) { const d = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y); if (d < bd) { bd = d; best = c; } } }
        if (best) { if (bd < 3) foes.set(best.nid, best); else mv = go(m, best.s.x, best.s.y, 1); }
        else { const st = pk === 'surface' ? stairs().filter((s: any) => Math.hypot(s[0] + .5 - o.door[0], s[1] + .5 - o.door[1]) < 4)[0] : nextStair(pk, want); if (!st) break; mv = stair(m, st); } }
      m.mv = mv; }
    for (let i = 0; i < 4; i++) { for (const m of live) if (m.mv && (m.mv[0] || m.mv[1])) w.input(m.id, [{ s: ++seq, x: m.mv[0], y: m.mv[1], w: 1, r: m.mv[2] }]); w.step(); t += MV.STEP; }
    for (const m of live) { const p2 = PK(m.a.s.x, m.a.s.y); if (p2 !== m.pk) { m.goalK = ''; m.wp = []; if (p2 > deepest || deepest === 'surface') deepest = p2; say(m, 'now in', p2); } if (m.mv && (m.mv[0] || m.mv[1])) { if (Math.hypot(m.a.s.x - m.lx, m.a.s.y - m.ly) < .05) m.stuck++; else m.stuck = 0; } m.lx = m.a.s.x; m.ly = m.a.s.y; if (m.a.ghost) { deaths++; say(m, 'DIES to', killer); } }
  }
  return { ok: got >= o.need, dead: M.every(m => m.a.ghost), deaths, by: deaths ? killer : '', min: +(t / 60).toFixed(1), got, kills, bandUsed: (o.bands ?? 60) * N - M.reduce((x, m) => x + m.bl, 0), deepest, noWay, cost: cost0 | 0 };
}
const Q: any = {
  DB1: { t: 40, types: { sentinel: 1, captain: 2 }, need: 2, door: [244.5, 1165] }, WL1: { t: 40, types: { sentinel: 1, captain: 2, bellkeeper: 3 }, need: 3, door: [244.5, 1165] },
  WL2: { t: 45, types: { mummy: 1, false_king: 3 }, need: 3, door: [2348.5, 597.5] }, WL3: { t: 55, types: { earth_elemental: 1, hollow_mother: 3 }, need: 3, door: [1699.5, 260.5] },
  WL4: { t: 65, types: { giant_serpent: 1, gilded_wyrm: 2 }, need: 2, door: [1923.5, 606.5] }, WL5: { t: 70, types: { pale_wraith: 1, grave_knight: 2, sorrow_lich: 2 }, need: 2, door: [842.5, 1428.5] },
  WL6K: { t: 80, types: { tithe_acolyte: 1, tithe_flayer: 1, tithe_priest: 2, tithe_high_priest: 4, archdaemon: 5 }, need: 5, door: [1985.5, 1206.5] }, WL6T: { t: 80, types: { tithe_acolyte: 1, tithe_flayer: 1, tithe_priest: 1, tithe_high_priest: 1, archdaemon: 1 }, need: 2, door: [1985.5, 1206.5] } };
const [q, kit = 'plate', seeds, log, dt, pty, cure] = process.argv.slice(2); const N = +(seeds || 1);
if (!Q[q]) { console.log('quests: ' + Object.keys(Q).join(' ')); process.exit(2); }
let won = 0, died = 0; for (let s = 1; s <= N; s++) { const r = run({ ...Q[q], t: Q[q].t + +(dt || 0), kit, seed: s, party: +(pty || 1), cure: +(cure || 0), log: log === '1' }); won += +r.ok; died += r.deaths; console.log(`${q} Tactics ${Q[q].t + +(dt || 0)} ${kit} company ${pty || 1} run ${s}: ${JSON.stringify(r)}`); }
console.log(`${won} of ${N} finished, ${died} deaths`);
