/* Rare drops, stage 1 (docs/design/RARE_DROPS_PLAN.md): the shared tiered roll SF.RARES.DROPS (src/furniture.js), on since 2026-12-23. Off, every
   rare rolls exactly as it did, dice for dice; on, one source gives at most one find, at the tables' own odds, only to a player. The
   supply gate (tools/economy/rares_supply.js) runs here too, so CI holds it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import { rollLoot } from '../../../server/src/world/items';
import { chestLoot } from '../../../server/src/world/chests';
import { treasureLoot } from '../../../server/src/world/treasure';
const gate = require('../../../tools/economy/rares_supply.js');
const pop = require('../../../server/data/population.json');

const SF = adapter.load().SF, RA = SF.RARES, D = RA.DROPS;
function seeded(s: number) { let n = 0; const f = () => { n++; s = (s * 16807) % 2147483647; return s / 2147483647; }; return Object.assign(f, { drawn: () => n }); }
const fixed = (...v: number[]) => { let i = 0; return () => { assert.ok(i < v.length, 'no more dice than expected'); return v[i++]; }; };
/* run with the roll on, or with a table changed, and put everything back */
function having(o: Record<string, unknown>, f: () => void) { const was = Object.fromEntries(Object.keys(o).map(k => [k, D[k]])); Object.assign(D, o); try { f(); } finally { Object.assign(D, was); } }
const plain = (v: any) => JSON.parse(JSON.stringify(v));   // the rules live in their own vm context, with their own Array and Object
const world = require('../../../server/data/world.json'), resources = require('../../../server/data/resources.json');
const DEN = RA.DUNGEON as string[], ANY = D.ANY as string[], OGRE = { diff: 93, f: 'giants' }, WOLF = { diff: 48, f: 'predators' }, HART = { diff: 43, f: 'wildlife' };

test('the roll ships switched on (Asmax, 2026-12-23), and off it decides nothing', () => {
  assert.equal(D.ON, true);
  having({ ON: false }, () => assert.equal(D.offer('kill', { who: 'player', d: OGRE }, fixed()), null, 'no offer to save, no dice drawn'));
});

test('off: kills, chests and hoards roll the live chances, dice for dice, whoever asks', () => having({ ON: false }, () => {
  /* the rolls as they were before this change, written out */
  const C = RA.CH, pick = (l: string[], r: () => number) => l[Math.min(l.length - 1, Math.floor(r() * l.length))];
  const kill = (type: string, d: any, r: () => number, winter: boolean) => {
    let out: string | null = null;
    if (d.boss) { if (r() < C.boss) out = pick(RA.POOL[RA.BOSS[type]] || DEN, r); } else if ((d.diff || 0) >= C.strongDiff && r() < C.strong) out = pick(DEN, r);
    if (!out && winter && (d.diff || 0) >= C.winterDiff && r() < C.winter) out = pick(RA.POOL.winter, r);
    return out;
  };
  const kinds: [string, any][] = [['false_king', { boss: 1, diff: 92 }], ['altar_grudmaw', { boss: 1, diff: 93 }], ['ogre', OGRE], ['wolf', WOLF], ['rat', { diff: 15 }]];
  let found = 0;
  for (const [type, d] of kinds) for (const winter of [false, true]) for (const who of ['player', 'greenhand', '', undefined]) {
    const a = seeded(11), b = seeded(11);
    for (let i = 0; i < 4000; i++) { const x = RA.kill(type, d, a, winter, who === undefined ? undefined : { who }), y = kill(type, d, b, winter); assert.equal(x ? x.id : null, y); if (y) found++; }
    assert.equal(a.drawn(), b.drawn(), type + ': the same number of dice');
  }
  assert.ok(found > 1000);
  const a = seeded(5), b = seeded(5);
  for (let i = 0; i < 20000; i++) {
    const t = i % 3, l = i % 6, c = RA.chest(t, a, 'player'), h = RA.treasure(l, a, 'player', true);
    assert.equal(c ? c.id : null, t >= 2 && b() < C.chest ? pick(DEN, b) : null);
    assert.equal(h ? h.id : null, C.tmap[l] > 0 && b() < C.tmap[l] ? pick(DEN, b) : null);
  }
  assert.equal(a.drawn(), b.drawn());
}));

test('on: one source gives at most one find, at the odds the tables say', () => having({ ON: true }, () => {
  /* raise the chances so that a short run can tell them apart */
  having({ BANDS: [[Infinity, [.2, .1, .05]]], DEPTH: { deep: [.2, .1, .05] } }, () => {
    const ctx = { who: 'player', type: 'ogre', d: OGRE, x: 2560, y: 1460, winter: true }, odds = D.odds('kill', ctx), got: Record<string, number> = {}, N = 200000, rng = seeded(21);
    for (let i = 0; i < N; i++) { const o = D.offer('kill', ctx, rng); if (o.id) { got[o.id] = (got[o.id] || 0) + 1; assert.equal(o.g, D.grade(o.id)); } }
    assert.deepEqual(Object.keys(got).sort(), Object.keys(odds).sort());
    for (const id of Object.keys(odds)) { const p = odds[id], sd = Math.sqrt(N * p * (1 - p)); assert.ok(Math.abs(got[id] - N * p) < 5 * sd, `${id}: ${got[id]} against ${Math.round(N * p)}`); }
    const maw = D.DENS.maw.filter((id: string) => D.grade(id) === 3).length; assert.ok(Math.abs(odds.rare_wyrm_eggs - .65 * .05 / maw) < 1e-9, 'the Maw\'s ultra comes from the Maw\'s own step, once the first has missed');
  });
  const first = (u: number, who = 'player', dry?: any) => D.offer('kill', { who, type: 'ogre', d: OGRE, dry }, () => u).g;
  assert.deepEqual([1 / 15000 - 1e-9, 1 / 15000 + 1e-9, 1 / 15000 + 1 / 1000 + 1e-9].map(u => first(u)), [3, 2, 1], 'ultra first, then very rare, then rare, on one draw');
}));

test('on: a tier with nothing in it gives the tier below, and an empty pool nothing at all', () => having({ ON: true }, () => {
  having({ ANY: D.ANY.filter((id: string) => D.grade(id) < 3) }, () => assert.equal(D.offer('kill', { who: 'player', type: 'ogre', d: OGRE }, () => 0).g, 2, 'no ultra in the pool'));
  assert.deepEqual(plain(D.ANY.filter((id: string) => D.grade(id) === 3)).sort(), ['cape~farshore', 'cape~lamplighter', 'cape~snowfall', 'cape~starfall'], 'a dungeon\'s own ultra is its own');
  assert.deepEqual(plain(D.offer('kill', { who: 'player', type: 'great_hart', d: HART }, fixed())), { v: 1, src: 'kill', id: null, g: 0 }, 'wild beasts have no pool yet, and are too weak for a dungeon\'s');
  assert.equal(D.offer('camp', { who: 'player' }, fixed()).id, null, 'a camp has no chance until the owner sets one');
  having({ FAMILY: { predators: ['rare_wyrm_eggs'] } }, () => {
    assert.equal(D.offer('kill', { who: 'player', d: WOLF }, () => 1 / 300).id, null, 'a plain rare is never swapped for something rarer');
    assert.equal(D.offer('kill', { who: 'player', d: WOLF }, () => 0).id, 'rare_wyrm_eggs');
    assert.equal(D.offer('kill', { who: 'player', family: 'predators', d: { diff: 48 } }, () => 0).id, 'rare_wyrm_eggs', 'the game names the family beside the creature');
  });
}));

test('on: only a player\'s kill finds anything; a Greenhand and a dried spawner find plain rares only', () => having({ ON: true }, () => {
  for (const who of ['', undefined, 'guard']) assert.deepEqual(plain(D.steps('kill', { who, type: 'ogre', d: OGRE })), []);
  assert.deepEqual(plain(D.steps('kill', { who: 'player', d: { ...OGRE, gmEv: 'e1' } })), [], 'nor a Game Master\'s creature');
  const ch = (c: any) => D.steps('kill', { type: 'ogre', d: OGRE, ...c })[0].ch, [r, v, u] = D.BANDS[3][1];
  assert.deepEqual([...ch({ who: 'player' })], [r, v, u]); assert.deepEqual([...ch({ who: 'greenhand' })], [r, 0, 0]);
  assert.equal(D.dried(1, 100), null, 'a plain rare dries nothing');
  const rec = D.dried(2, 100), at = (t: number) => [...ch({ who: 'player', dry: D.dryOf(rec, t) })];
  assert.deepEqual([at(101), at(100 + D.DRY.half), at(100 + D.DRY.high)], [[r / 2, 0, 0], [r, 0, 0], [r, v, u]]);
}));

test('on: an offer is decided once, survives being saved, and makes one known rare', () => having({ ON: true }, () => {
  const o = D.offer('chest', { who: 'player', tier: 2 }, () => .01), back = JSON.parse(JSON.stringify(o));
  assert.deepEqual(back, { v: 1, src: 'chest', id: DEN[0], g: 1 });
  assert.equal(D.take(back).id, DEN[0]);
  for (const bad of [null, {}, { v: 1, id: null }, { v: 1, id: 'gold' }, { v: 1, id: 'chain_tunic' }, { v: 1, id: 'constructor' }, { v: 2, id: DEN[0] }]) assert.equal(D.take(bad), null, JSON.stringify(bad));
}));

test('on: the server\'s loot goes through it: whose kill counts, and a hoard holds one rare at most', () => having({ ON: true, BOSS: [1, 0, 0], CHEST: [[0, 0, 0], [1, 0, 0], [1, 0, 0]], TMAP: Array(6).fill([1, 0, 0]) }, () => {
  const boss = { loot: {}, boss: true, diff: 95 } as any, n = (l: any[]) => l.filter(it => RA.is(it)).length, rng = seeded(4);
  assert.equal(n(rollLoot(SF, boss, rng, undefined, { type: 'bellkeeper', who: 'player' })), 1);
  assert.equal(n(rollLoot(SF, boss, rng, undefined, { type: 'bellkeeper' })), 0, 'a guard\'s or a beast\'s kill');
  assert.equal(n(chestLoot(SF, 1, rng)), 1);
  for (let l = 1; l <= 5; l++) assert.equal(n(treasureLoot(SF, l, rng, () => null)), 1, 'level ' + l);
}));

test('the supply gate passes as shipped, and catches what it is there to catch', () => {
  const ok = gate.check(SF, pop); assert.deepEqual(ok.faults, []);
  assert.deepEqual(plain(ok.blockers), [], 'nothing in the tables stands in the way of switching on');
  const faults = (o: any) => { let f: string[] = []; having(o, () => { f = gate.check(SF, pop).faults; }); return f.join('\n'); };
  assert.match(faults({ FAMILY: { orcs: ['gold'] } }), /gold: a keeper would pay/);
  assert.match(faults({ REGIONS: { mynoc: ['chain_tunic'] } }), /chain_tunic: is gear/);
  assert.match(faults({ CAMPS: ['no_such_thing'] }), /no such item/);
  assert.match(faults({ BANDS: D.BANDS.map((b: any) => [b[0], b[1].map((c: number) => c * 3)]) }), /Rare: .* outside/);
});

test('stage 3\'s finds: furniture with art and one place each, and nothing hands one out while the roll is off', () => {
  assert.equal(RA.MORE.length, 70); const seen = new Set<string>();
  for (const [id, n, , g, where] of RA.MORE) {
    const d = SF.ITEMS[id], [kind, k] = where.split(':'), pool = ({ den: D.DENS, fam: D.FAMILY, reg: D.REGIONS, nam: D.NAMED } as any)[kind][k];
    assert.ok(d && d.furn && d.rare && d.nosell && d.trade && SF.PRICES[id] === 0 && !SF.RECIPE[id], id); assert.ok(SF.FURN.art(id, 0), id + ' has art');
    assert.ok(pool.includes(id) && D.grade(id) === g, id); assert.ok(!seen.has(n), n + ' is one thing'); seen.add(n);
    assert.ok(!DEN.includes(id) && !Object.values(RA.POOL).some((l: any) => l.includes(id)), id + ' is in no live pool');
  }
  assert.deepEqual([ANY.filter(id => !id.includes('~') && id !== SF.BLESS.DEED).length, D.grade('rare_wyrm_eggs'), ANY.includes('rare_wyrm_eggs')], [DEN.length + RA.MORE.filter((r: any) => r[4].startsWith('den:') && r[3] < 3).length, 3, false]);
  assert.deepEqual(Object.keys(D.FAMILY).filter(f => !Object.values(pop.species).some((s: any) => s.f === f)), [], 'every family is one the world has');
});

test('where a kill was: the dungeon levels and shrines are the world\'s own', () => {
  const src: Record<string, string> = { bell: 'bell', hd: 'deep', lk: 'keep', gm: 'maw', sr: 'crypt', wh: 'wyrm' }, levels = resources.pockets as [number, number, number, string][];
  assert.equal(D.LEVELS.length, levels.length);
  for (const [x, y, size, zone] of levels) {
    const [, dg, no] = /^([a-z]+)(\d)$/.exec(zone)!, last = Math.max(...levels.filter(l => l[3].startsWith(dg)).map(l => +l[3].slice(dg.length)));
    assert.equal(size, D.LEVEL);
    for (const o of [0, size - .01]) assert.deepEqual(plain(D.place(x + o, y + o)), { dungeon: src[dg], depth: +no === 1 ? 'first' : +no === last ? 'deep' : 'mid' }, zone);
  }
  assert.deepEqual(plain(D.SHRINES), world.shrines.map((s: any) => [s.id, s.x, s.y]));
  for (const [id, x, y] of D.SHRINES) { assert.deepEqual(plain(D.place(x, y)), { region: id }); assert.ok(D.REGIONS[id].length, id + ' has finds of its own'); }
  assert.deepEqual(plain(D.place(undefined, 5)), {}, 'nowhere given: no dungeon\'s and no region\'s find');
  having({ ON: true }, () => assert.equal(D.offer('kill', { who: 'player', type: 'great_hart', d: HART, x: 1390, y: 400 }, () => 1 / 900).id, 'rare_canary_cage', 'a hart by Mynoc'));
});
