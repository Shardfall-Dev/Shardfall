/* Gameplay audit II, item 6: advanced dungeon groups at 200 actors. 40 parties of five (four warriors in plate and one healer
   mage) form by invitation (w.party), switch "let my party loot me" on, and delve the tier 3, 4 and 5 dungeons at the same time:
   Hollowdeep (hd1-hd3), Gilt Maw (gm1-gm3) and Sorrowstone (sr1-sr4). On each level every party fights one of its creatures
   (war stance and a target, w.setWar / w.target) while its healer casts Greater Mend on the most hurt member (w.cast prep /
   release, real reagents and dice); the killer loots the body (w.item takeall); a member who falls is looted by a party member
   (party loot: no crime) and the stairs are taken by real movement input. At the bottom the parties raid the boss three at a time.
   Checked: every gold piece and item against the journal, unique ids, no World error, the law (party loot made nobody grey),
   and the tick time of 200 actors fighting in three dungeons at once.
   Test setup, said here: the characters are veterans with set skills and plate; walking across a level to its creatures is not
   simulated (the movement suites own pathing): a party is set down beside its next creature and again if it wanders off. The
   parties raid each boss three at a time; after each raid the boss is fresh again (the dungeon's own first, then one spawned
   from the boss's own spawner, as its respawn would). A party wiped out ends its delve there (counted). */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, T, RES, DATA, COL, MV, world, join, character, setSkill, give, timing, census, journal, conservation, ops, steps, secs, moveTo, canWalk, type Actor } from './2026-12-17-ga2-lib';

const W = T.world;
const pocketOf = (x: number, y: number) => RES.pockets.find((L: any) => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]);
const where = (a: { s: { x: number; y: number } }) => { const L = pocketOf(a.s.x, a.s.y); return L ? L[3] : 'surface'; };
const stairFrom = (from: string, to: string) => W.stairs.find((s: any) => !s[4] && (pocketOf(s[0] + .5, s[1] + .5)?.[3] ?? 'surface') === from && (pocketOf(s[2], s[3])?.[3] ?? 'surface') === to)!;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
function approach(st: any, ch: any) {
  const ctx = MV.ctxFor(SF, ch);
  for (const k of [1.1, 1.6, 2.2]) for (const [dx, dy] of DIRS) {
    const x = st[0] + .5 + dx * k, y = st[1] + .5 + dy * k; if (!COL.canStand(W, x, y) || COL.stairAt(W, x, y)) continue;
    const s = { x, y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 } as MV.MoveState; let r = null; for (let i = 0; i < 40 && !r; i++) r = MV.step(W, s, { x: -dx, y: -dy, want: 1 }, ctx, COL).stair;
    if (r && r[2] === st[2] && r[3] === st[3]) return { x, y, d: { x: -dx, y: -dy } };
  }
  throw new Error('no approach to stair ' + st);
}
const DUNGEONS = [{ id: 'hd', levels: ['hd1', 'hd2', 'hd3'], boss: 'hollow_mother', tier: 3 }, { id: 'gm', levels: ['gm1', 'gm2', 'gm3'], boss: 'gilded_wyrm', tier: 4 }, { id: 'sr', levels: ['sr1', 'sr2', 'sr3', 'sr4'], boss: 'sorrow_lich', tier: 5 }];
const PLATE: [string, string][] = [['chest', 'plate_chest'], ['arms', 'plate_arms'], ['hands', 'plate_gauntlets'], ['legs', 'plate_leggings'], ['head', 'plate_helm'], ['neck', 'plate_gorget']];
function warrior(name: string) {
  const ch = character(name, [['swordsmanship', 50], ['tactics', 30], ['healing', 20]]);
  for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling', 'parrying', 'healing']) setSkill(ch, k, 100);
  ch.str = 100; ch.dex = 75; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 }); ch.equip.shield = SF.newItem('heater_shield', 1, { cond: 100, maxc: 100 });
  for (const [slot, id] of PLATE) ch.equip[slot] = SF.newItem(id, 1, { cond: 100, maxc: 100 });
  give(ch, 'gold', 100); return ch;
}
function healer(name: string) {
  const ch = character(name, [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], { str: 25, dex: 15, int: 40 });
  for (const k of ['magery', 'evaluatingintelligence', 'meditation']) setSkill(ch, k, 100);
  ch.int = 100; ch.str = 60; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  const book = ch.pack.items.find((i: any) => i.id === 'spellbook'); book.spells = ['magery.04', 'magery.29'];
  for (const r of ['garlic', 'ginseng', 'mandrake_root', 'spider_silk']) give(ch, r, 60);
  give(ch, 'gold', 100); return ch;
}

test('dungeon groups: 40 parties of five delve tiers 3-5 at once to the bosses; party loot; everything conserved', () => {
  const { w, L } = world(); const pop = w.population('realm')!;
  const parties: { d: typeof DUNGEONS[0]; m: Actor[]; h: Actor; out: boolean; levels: string[]; kills: number; bossDead: boolean; bossHp: number }[] = [];
  let pi = 0;
  for (const d of DUNGEONS) for (let k = 0; k < (d.id === 'hd' ? 14 : 13); k++, pi++) {
    const st = stairFrom('surface', d.levels[0]); const ap = approach(st, warrior('x'));
    const m: Actor[] = []; for (let i = 0; i < 4; i++) m.push(join(w, `W${pi}-${i}`, ap.x, ap.y, warrior(`W${pi}-${i}`), { greenhand: GH.veteran() }));
    const h = join(w, `H${pi}`, ap.x, ap.y, healer(`H${pi}`), { greenhand: GH.veteran() }); m.push(h);
    parties.push({ d, m, h, out: false, levels: [], kills: 0, bossDead: false, bossHp: 0 });
  }
  const all = parties.flatMap(p => p.m), ids = all.map(a => a.characterId);
  assert.equal(all.length, 200);
  /* the parties form by invitation (once they see each other); each member lets the party loot them */
  steps(w, 2); let formed = 0;
  for (const p of parties) { const lead = p.m[0]; for (const o of p.m.slice(1)) { (w as any).tick += Math.round(3 / MV.STEP); assert.equal(w.party(lead.characterId, { op: 'invite', nid: o.nid }), null); assert.equal(w.party(o.characterId, { op: 'accept' }), null); }
    for (const a of p.m) assert.equal(w.party(a.characterId, { op: 'loot', on: true }), null);
    if (w.partyOf(lead.characterId)?.members.length === 5) formed++; }
  w.step();
  const c0 = census(w); const tm = timing(w);
  const tally = { heals: 0, healPreps: 0, stairs: 0, levelFights: 0, levelKills: 0, bodiesLooted: 0, lootRefused: {} as Record<string, number>, memberDeaths: 0, memberBodiesLooted: 0, wiped: 0, bossKills: 0, bossLooted: 0, bossBodyMatches: 0, setDown: 0, defended: 0 };
  const alive = (p: typeof parties[0]) => p.m.filter(a => !a.ghost);
  const healerAct = (p: typeof parties[0]) => {
    const h = p.h, g = h.mg as any; if (h.ghost) return;
    const hurt = alive(p).sort((x, y) => x.hp / SF.maxHp(x.ch) - y.hp / SF.maxHp(y.ch))[0];
    if (g.held) { if (hurt) { if (w.cast(h.characterId, { op: 'release', nid: hurt.nid }) === null) tally.heals++; else w.cast(h.characterId, { op: 'cancel' }); } return; }
    if (g.prep || g.med || w.now < g.readyAt) return;
    if (hurt && hurt.hp < SF.maxHp(hurt.ch) * .75 && h.mana >= 11) { if (w.cast(h.characterId, { op: 'prep', spell: 'magery.29' }) === null) tally.healPreps++; }
    else if (h.mana < 11 && !g.med) w.cast(h.characterId, { op: 'meditate' });
  };
  /* every party not in a fight of its own defends itself: its warriors strike the nearest creature that is within 5 m (a player
     waiting in a hall does not stand still while it is bitten), and its healer heals */
  const defendAll = (busy: Map<typeof parties[0], any>) => {
    for (const p of parties) { if (busy.has(p) || !alive(p).length) continue; healerAct(p);
      const near = (a: Actor) => { let best: any = null, d = 5; for (const c of pop.creatures) { if (c.dead || c.pet || c.summon) continue; const e = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y); if (e < d && where(c) === where(a)) { d = e; best = c; } } return best; };
      for (const a of p.m.slice(0, 4)) { if (a.ghost) continue; const cur = a.armed ? (w as any).byNid.get(a.armed) : null; if (cur && !cur.dead) continue; const c = near(a); if (c) { w.setWar(a.characterId, true); if (w.target(a.characterId, c.nid) === null) tally.defended++; } } }
  };
  /* a party fights one creature until it (or the party) falls; all parties at once */
  const fightAll = (targets: Map<typeof parties[0], any>, maxS: number) => {
    for (const [p, c] of targets) { const spot = COL.nearestStand(W, c.s.x + 1.1, c.s.y, 4); if (!spot) continue; p.m.forEach((a, i) => { if (a.ghost) return; const s = (i < 4 ? COL.nearestStand(W, spot.x + i * .4, spot.y, 3) : COL.nearestStand(W, spot.x + 2.5, spot.y + .5, 4)) || spot; moveTo(w, a, s.x, s.y); });
      for (const a of p.m.slice(0, 4)) if (!a.ghost) { w.setWar(a.characterId, true); w.target(a.characterId, c.nid); } }
    const n = Math.round(maxS / MV.STEP);
    for (let t = 0; t < n; t++) {
      let busy = 0;
      for (const [p, c] of targets) { if (c.dead || !alive(p).length) continue; busy++; healerAct(p);
        if (t % 40 === 39) { const far = p.m.slice(0, 4).filter(a => !a.ghost && Math.hypot(a.s.x - c.s.x, a.s.y - c.s.y) > 2.5); if (far.length) { const sp = COL.nearestStand(W, c.s.x + 1.1, c.s.y, 4); if (sp) { tally.setDown++; far.forEach((a, i) => { const s = COL.nearestStand(W, sp.x + i * .4, sp.y, 3) || sp; moveTo(w, a, s.x, s.y); w.target(a.characterId, c.nid); }); } } } }
      if (!busy) break; if (t % 20 === 0) defendAll(targets); w.step();
    }
    for (const p of targets.keys()) for (const a of p.m) if (!a.ghost) w.setWar(a.characterId, false);
  };
  /* a member who fell: a party member takes everything from the body (party loot, no crime); the dead stay ghosts until the end */
  const lootFallen = (p: typeof parties[0]) => {
    for (const v of p.m) { if (!v.ghost || (v as any).ga2Looted) continue; (v as any).ga2Looted = true; tally.memberDeaths++;
      const body = [...w.remains.values()].find(r => r.owner === v.characterId); const k = alive(p)[0]; if (!body || !k) continue;
      const sp = COL.nearestStand(W, body.s.x + .4, body.s.y, 3); if (sp) moveTo(w, k, sp.x, sp.y);
      if (w.item(k.characterId, { op: 'takeall', from: body.nid }) === null) tally.memberBodiesLooted++; else tally.lootRefused.member = (tally.lootRefused.member || 0) + 1; }
  };
  const lootKill = (p: typeof parties[0], c: any, boss = false) => {
    const r = [...w.remains.values()].find(x => x.mon === c.type && Math.hypot(x.s.x - c.s.x, x.s.y - c.s.y) < 3 && x.cont.items.length && !(x as any).ga2); if (!r) return;
    (r as any).ga2 = true; const k = p.m.find(a => a.characterId === r.kc && !a.ghost) || alive(p)[0]; if (!k) return;
    const sp = COL.nearestStand(W, r.s.x + .4, r.s.y, 3); if (sp) moveTo(w, k, sp.x, sp.y);
    const before = new Map<string, number>(); for (const it of r.cont.items) before.set(it.id, (before.get(it.id) || 0) + it.qty);
    const had = new Map<string, number>(); for (const [id] of before) had.set(id, SF.count(k.ch.pack, id));
    const why = w.item(k.characterId, { op: 'takeall', from: r.nid });
    if (why) { tally.lootRefused[why] = (tally.lootRefused[why] || 0) + 1; return; }
    tally.bodiesLooted++; if (boss) { tally.bossLooted++; if ([...before].every(([id, q]) => SF.count(k.ch.pack, id) - had.get(id)! === q)) tally.bossBodyMatches++; }
  };
  /* down the stairs (real input) and fight on every level */
  const takeStair = (p: typeof parties[0], from: string, to: string) => {
    const st = stairFrom(from, to); const ap = approach(st, p.m[0].ch); const live = alive(p); const t0 = w.stats.stairs;
    live.forEach(a => moveTo(w, a, ap.x, ap.y));
    for (let k = 0; k < 60 && live.some(a => where(a) !== to); k++) { for (const a of live) if (where(a) !== to) w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: ap.d.x, y: ap.d.y, w: 1, r: false } as any]); w.step(); }
    tally.stairs += w.stats.stairs - t0; return live.every(a => where(a) === to);
  };
  let levelBlocked = 0;
  const depth = Math.max(...DUNGEONS.map(d => d.levels.length)) - 1;
  for (let lv = 0; lv < depth; lv++) {
    const targets = new Map<typeof parties[0], any>(); const used = new Map<string, number>();
    for (const p of parties) {
      if (p.out || lv >= p.d.levels.length - 1) continue;   // the boss hall is taken by raids, below
      const from = lv ? p.d.levels[lv - 1] : 'surface', to = p.d.levels[lv];
      if (!alive(p).length) { p.out = true; continue; }
      if (!takeStair(p, from, to)) { levelBlocked++; p.out = true; continue; }
      p.levels.push(to);

      const cs = [...pop.creatures].filter(c => !c.dead && !c.d.boss && !c.pet && c.type !== 'mimic' && where(c) === to); if (!cs.length) continue;
      const i = used.get(to) || 0; used.set(to, i + 1); targets.set(p, cs[i % cs.length]);
    }
    tally.levelFights += targets.size; fightAll(targets, 90);
    for (const [p, c] of targets) { if (c.dead) { tally.levelKills++; p.kills++; lootKill(p, c); } lootFallen(p); if (!alive(p).length) { p.out = true; tally.wiped++; } }
  }
  /* the bosses: in each dungeon the parties waiting in the hall above go down three at a time (a raid of fifteen) against the
     boss; the three dungeons fight at once. After a wave the boss is fresh again (the real one first, then one from its spawner) */
  const bosses = new Map<typeof parties[0], any>(); let waves = 0, raidKills = 0, raidWipes = 0;
  const queue = new Map<string, typeof parties>(); for (const p of parties) if (!p.out && p.levels.at(-1) === p.d.levels.at(-2)) { const q = queue.get(p.d.id) || []; q.push(p); queue.set(p.d.id, q); }
  while ([...queue.values()].some(q => q.length)) {
    waves++; const fights = new Map<typeof parties[0], any>();
    for (const d of DUNGEONS) {
      const q = queue.get(d.id) || []; const raid = q.splice(0, 3); if (!raid.length) continue;
      let b: any = [...pop.creatures].find(c => c.type === d.boss && !c.dead);
      if (!b) { const sp = DATA.spawners.find((x: any) => x.type === d.boss)!; for (let r = 0; r < 12 && !b; r++) b = pop.spawnAt(sp.key, sp.x + (r % 5) - 2, sp.y + Math.floor(r / 5) - 1); }
      if (!b) continue;
      for (const p of raid) { if (!takeStair(p, p.d.levels.at(-2)!, p.d.levels.at(-1)!)) { levelBlocked++; continue; } p.levels.push(p.d.levels.at(-1)!); fights.set(p, b); bosses.set(p, b); p.bossHp = b.max; }
    }
    fightAll(fights, 150);
    const seen = new Set<any>();
    for (const [p, b] of fights) { if (b.dead) { p.bossDead = true; if (!seen.has(b)) { seen.add(b); tally.bossKills++; raidKills++; lootKill(p, b, true); } } lootFallen(p); }
    for (const b of new Set(fights.values())) if (!b.dead && [...fights].filter(([, x]) => x === b).every(([p]) => !alive(p).length)) raidWipes++;
  }
  tm.pause(); const fight = tm.summary();
  /* the end: the fallen are restored at their shrine, the living climb no further (the walk out is the journeys' test) */
  secs(w, 15); const ghosts = all.filter(a => a.ghost); for (const p of parties) lootFallen(p); let restored = 0; const resWhy: Record<string, number> = {}; for (let k = 0; k < 2; k++) { for (const a of ghosts) { if (!a.ghost) continue; const r = w.resurrect(a.characterId, 'bound'); if (r === null) restored++; else if (k) resWhy[r] = (resWhy[r] || 0) + 1; } secs(w, 15); }   // one that died during the wait is restored after its own wait
  const grey = all.filter(a => w.lawOf('realm').notoriety(a.characterId, w.now) !== 'innocent').length;
  const walkers = all.filter(a => !a.ghost).slice(0, 25).filter(a => canWalk(w, a)).length;
  const c1 = census(w), es = journal(L), cons = conservation(c0, c1, es, ids.concat(['ground']));
  const byTier: Record<string, { parties: number; reachedBoss: number; bossKills: number; wiped: number; deaths: number }> = {};
  for (const p of parties) { const t = byTier['tier' + p.d.tier] ||= { parties: 0, reachedBoss: 0, bossKills: 0, wiped: 0, deaths: 0 }; t.parties++; if (bosses.has(p)) t.reachedBoss++; if (p.bossDead) t.bossKills++; if (!alive(p).length || p.out && !bosses.has(p)) t.wiped++; t.deaths += p.m.filter(a => (a as any).ga2Looted).length; }
  const report = { actors: all.length, parties: parties.length, formed, byTier, ...tally, waves, raidKills, raidWipes, levelBlocked, ghostsRestored: restored, resurrectRefused: resWhy, ghosts: ghosts.length, deathRows: es.filter(e => e.op === 'death').length, deathRowsNotOurs: es.filter(e => e.op === 'death' && !ids.includes(e.actor!)).map(e => e.actor), notInnocentAfter: grey, walkersOf25: walkers,
    journalOps: ops(es), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length, worldErrors: w.stats.errors, undoFailed: w.stats.undoFailed, tick: fight };
  console.log('GA2_DUNGEONS ' + JSON.stringify(report));
  assert.equal(formed, 40, 'every party formed');
  assert.equal(w.stats.errors, 0, 'no World error'); assert.equal(c1.dupes.length, 0); assert.equal(c1.bad.length, 0);
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold change is its journal moves'); assert.equal(cons.supplyDelta, cons.journalNet);
  const deathRows = es.filter(e => e.op === 'death').length;
  assert.deepEqual(cons.itemMismatch, deathRows ? { garment: [deathRows, 0] } : {}, 'items changed by the journal (a respawn tunic per death aside)');
  assert.equal(grey, 0, 'party loot of a fallen member is no crime');
  assert.equal(restored, ghosts.length); assert.equal(tally.bossLooted, tally.bossBodyMatches, 'a boss body\'s goods arrived exactly');
  assert.equal(walkers, Math.min(25, all.filter(a => !a.ghost).length), 'nobody stuck');
});
