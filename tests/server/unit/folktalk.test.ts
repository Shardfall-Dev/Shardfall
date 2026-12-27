/* 2026-12-23, the day's talk and the rain (shared/folktalk.js, server/src/world/townsfolk.ts, docs/design/TOWN_DAYS.md): what
   townsfolk say fits the hour, the sky and the town's news; a neighbour answers a remark; someone in the street has a word for a
   character who comes close; and a stroll in the rain is spent under a roof. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import COL = require('../../../shared/collision');
import FT = require('../../../shared/folktalk');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, checkTownsfolk, FOLK, type Folk } from '../../../server/src/world/townsfolk';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const SF = adapter.load().SF;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.setSink(() => {}); w.placeFolk('realm');   // a realm's townsfolk are there from its first use
  return { w, c };
}
const folkOf = (w: World) => w.folk.get('realm')! as any;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const ctx = (o: Partial<FT.TalkCtx>): FT.TalkCtx => Object.assign({ act: 'social', hour: 19, sky: '', town: 'abeerdoom', news: '', roof: true }, o) as FT.TalkCtx;

test('the lines: short enough to read overhead, the game\'s own names only, the same words for the same context and number', () => {
  const all = FT.all(); assert.ok(all.length > 120, 'lines ' + all.length);
  for (const l of all) { assert.ok(l.length > 0 && l.length <= 64, l); assert.ok(!/Britannia|Britain\b|Minoc|Vesper|Trinsic|Moonglow|Yew\b|Skara Brae|Lord British|Blackthorn|Buccaneer/i.test(l), l); }
  for (let n = 0; n < 200; n++) {
    const c = ctx({ act: n % 2 ? 'social' : 'eat', hour: n % 24, sky: (['', 'rain', 'storm', 'fog', 'snow'] as FT.Sky[])[n % 5], news: (['', 'beast', 'crime'] as FT.News[])[n % 3] });
    assert.equal(FT.line(c, n), FT.line(c, n)); assert.deepEqual(FT.exchange(c, n), FT.exchange(c, n)); assert.ok(FT.greet(c, n).length > 0);
    const p = FT.exchange(c, n); if (p) assert.ok(p.length === 2 && p[0] && p[1]);
  }
  assert.equal(FT.exchange(ctx({ act: 'stroll' }), 3), null, 'only a meal or a gathering has an answer');
  assert.equal(FT.sky({ kind: 'rain', i: .2 }), ''); assert.equal(FT.sky({ kind: 'rain', i: .5 }), 'rain'); assert.equal(FT.sky({ kind: 'cloud', i: 1 }), ''); assert.equal(FT.sky(null), '');
  assert.ok(FT.wet('storm') && !FT.wet('fog'));
  /* the sky and the news get their share of what is said */
  let sky = 0, news = 0; const skyLines = new Set<string>(), seen = new Set<string>();
  for (let n = 0; n < 400; n++) { const l = FT.line(ctx({ sky: 'rain', news: 'beast' }), n); seen.add(l); if (/roof|out in that|come down/.test(l)) sky++; if (/guards|size of it|last house|houses/.test(l)) news++; if (l) skyLines.add(l); }
  assert.ok(sky > 40 && news > 60, sky + ' rain lines, ' + news + ' news lines of 400'); assert.ok(seen.has(''), 'the old lines keep their share');
});

test('the rain clock: they leave one by one, sit out a lull, and come out once it has been dry a while', () => {
  const t = { rainFrom: 0, rainTo: -Infinity };
  FT.rainStep(t, 'fog', 100); assert.ok(!FT.inRain(t, 100, 0), 'fog drives nobody indoors');
  FT.rainStep(t, 'rain', 100); assert.ok(FT.inRain(t, 100, 0) && !FT.inRain(t, 100, 7) && FT.inRain(t, 107, 7) && FT.inRain(t, 100 + FT.SCATTER_S, -4));
  FT.rainStep(t, 'storm', 150); assert.equal(t.rainFrom, 100, 'the same rain');
  assert.ok(FT.inRain(t, 150 + FT.DRY_S - 1, 3) && !FT.inRain(t, 150 + FT.DRY_S, 3));
  FT.rainStep(t, 'rain', 400); assert.equal(t.rainFrom, 400, 'a new one');
  const town = {}, heard: string[] = []; for (let n = 0; n < 60; n++) heard.push(FT.fresh(town, k => FT.line(ctx({ hour: 20 }), k), 3));
  assert.ok(heard.every((l, i) => !l || l !== heard[i - 1]), 'the same words are not said twice running');
  for (const l of FT.all()) assert.ok(FT.sayFor(l) >= 3 && FT.sayFor(l) <= 6);
});

test('the export: whoever strolls, eats or meets in the open has a roof to go to; no work is left for the rain', () => {
  for (const d of FD.people) {
    const open = (d.out || []).filter(i => FT.RAIN_OUT[d.blocks[i][2]]);
    if (open.length) { assert.ok(d.rain, d.id + ' has nowhere to go'); assert.ok(d.rain!.act === 'home' || d.rain!.spots.length >= 3, d.id + ' moves about indoors'); for (const [x, y] of d.rain!.spots) assert.ok(COL.canStand(T.world, x, y), d.id + ' under a roof at ' + x + ',' + y); }
    for (const b of d.blocks) if (b[2] === 'wander' || b[2] === 'stroll') assert.ok(open.includes(d.blocks.indexOf(b)), d.id + ' strolls in the open');
  }
  assert.deepEqual(Object.keys(FT.RAIN_OUT).sort(), ['eat', 'social', 'stroll', 'wander'], 'nothing that must be done');
  const bad = (f: (p: any) => void) => { const m = JSON.parse(JSON.stringify({ format: 1, world: FD.world, people: [FD.people.find(p => p.rain)] })); f(m.people[0]); return () => checkTownsfolk(m); };
  assert.throws(bad(p => { p.rain.spots = []; }), /rain/); assert.throws(bad(p => { p.out = [99]; }), /in the open/);
});

test('rain: whoever is out in the open walks in under a roof, everyone else stays, and they come out when it has been dry a while', () => {
  const { w } = world(15), F = folkOf(w); steps(w, 25);
  const open = (f: Folk) => f.bi >= 0 && f.bi < f.d.blocks.length && FT.RAIN_OUT[f.d.blocks[f.bi][2]] && !!f.d.out && f.d.out.includes(f.bi);
  const out = (F.list as Folk[]).filter(open), rest = (F.list as Folk[]).filter(f => !open(f)).map(f => [f, f.bi] as const);
  assert.ok(out.length >= 25, 'out strolling: ' + out.length);
  F.host.seen = () => true;   // watched, so they walk it
  let asked = 0; F.host.sky = () => { asked++; return 'rain'; };
  steps(w, 20 * (FOLK.skyEvery + FT.SCATTER_S + 4));
  for (const f of out) { assert.ok(f.wet && f.bi === f.rainB, f.d.id + ' left the street'); assert.equal(f.act, f.d.rain!.act); }
  assert.ok(asked >= 1 && asked <= 6 * 4, 'the sky is asked per town every ten seconds, not per person: ' + asked);
  steps(w, 20 * 150);
  const inside = out.filter(f => !f.goal && (f.seated || f.d.rain!.spots.some(([x, y]) => Math.hypot(x - f.s.x, y - f.s.y) <= FOLK.closeEnough)));
  const late = out.filter(f => !inside.includes(f)).map(f => f.d.id + ' ' + f.doing + ' ' + Math.round(Math.hypot(f.d.rain!.spots[0][0] - f.s.x, f.d.rain!.spots[0][1] - f.s.y)) + ' m');
  assert.ok(inside.length >= out.length * .6, inside.length + ' of ' + out.length + ' under a roof after three minutes; not yet: ' + late.join(', '));
  assert.equal(F.stats.gaveUp, 0, 'nobody lost the way');
  for (const [f, bi] of rest) if (!open(f) && f.bi !== f.rainB) assert.ok(!f.wet, f.d.id); else assert.equal(f.bi, f.rainB, f.d.id + ' only moved from a block in the open (' + bi + ')');
  F.host.sky = () => ''; F.host.seen = () => false;
  steps(w, 20 * 30); assert.ok(out.every(f => f.wet), 'not out again at the first dry minute');
  steps(w, 20 * (FT.DRY_S + FOLK.skyEvery));
  for (const f of out) assert.ok(!f.wet && f.bi < f.d.blocks.length, f.d.id + ' is out again (' + f.act + ')');
});

test('a remark is answered by the neighbour three seconds later; someone in the street greets a character who comes close', () => {
  const { w } = world(19), F = folkOf(w); steps(w, 25);
  const [a, b] = (F.list as Folk[]).filter(f => f.d.town === 'abeerdoom');
  for (const f of [a, b]) { f.goal = null; f.act = f.doing = 'social'; f.seated = false; f.reply = ''; }
  b.s.x = a.s.x + 1; b.s.y = a.s.y;
  F.host.hears = () => true; F.host.sky = () => '';
  const said: string[] = []; const told = F.host.told; F.host.told = (f: Folk, say?: string) => { if (say) said.push(f.d.id + ': ' + say); told(f, say); };
  let n = 0; for (; n < 60 && !b.reply; n++) { a.chatAt = 0; F.chatter(a, 1000 + n); }
  assert.ok(b.reply, 'a remark that has an answer within 60 tries'); assert.ok(F.stats.exchanges === 1);
  assert.ok(b.replyAt === 1000 + n - 1 + FOLK.replyS && b.chatAt >= b.replyAt, 'the neighbour says nothing else first');
  const answer = b.reply, before = said.length;
  a.chatAt = Infinity; b.replyAt = w.now + 1; steps(w, 45);
  assert.equal(b.reply, ''); assert.ok(said.slice(before).includes(b.d.id + ': ' + answer), 'the answer was said: ' + answer);
  /* a greeting, then quiet for a while; nobody close: look again soon, say nothing */
  const c = (F.list as Folk[]).find(f => f !== a && f !== b && f.d.town === 'abeerdoom')!; c.goal = null; c.act = c.doing = 'stroll'; c.reply = ''; c.chatAt = 0;
  const g0 = F.stats.greets, s0 = said.length; F.chatter(c, 5000);
  assert.equal(F.stats.greets, g0 + 1); assert.equal(said.length, s0 + 1); assert.ok(c.chatAt >= 5000 + FOLK.greetEvery[0]);
  F.chatter(c, 5001); assert.equal(said.length, s0 + 1, 'not again at once');
  F.host.hears = () => false; c.chatAt = 0; F.chatter(c, 9000); assert.equal(said.length, s0 + 1); assert.ok(c.chatAt > 9000 && c.chatAt <= 9000 + FOLK.greetLook[0] + FOLK.greetLook[1]);
});

test('a fright and a crime are the town\'s news for a while, then forgotten', () => {
  const { w } = world(19), F = folkOf(w); steps(w, 2);
  F.news('mynoc', 'beast'); const f = (F.list as Folk[]).find(x => x.d.town === 'mynoc')!;
  assert.equal(F.ctx(f, w.now).news, 'beast'); assert.equal(F.ctx((F.list as Folk[]).find(x => x.d.town === 'abeerdoom')!, w.now).news, '');
  assert.equal(F.ctx(f, w.now + FT.NEWS_S + 1).news, '');
});

test('nobody in hiding is given away by a greeting, and a longer evening leaves the inns busy at nine', () => {
  const { w } = world(20.9), F = folkOf(w); steps(w, 25);
  const asks: boolean[] = []; F.host.hears = (_r: string, _x: number, _y: number, _d: number, seen?: boolean) => { asks.push(!!seen); return false; };
  const c = (F.list as Folk[])[0]; c.goal = null; c.act = c.doing = 'stroll'; c.reply = ''; c.chatAt = 0; F.chatter(c, 100);
  assert.deepEqual(asks, [true], 'a greeting looks only for characters who can be seen');
  const at = (F.list as Folk[]).filter(f => f.act === 'social').length;
  assert.ok(at >= 35, at + ' at the inns just before nine');
});

test('Mynoc has no harbour, and nobody there talks of the quay or the boats', () => {
  const said = (town: string) => { const o = new Set<string>(); for (const sky of ['', 'fog'] as const) for (const act of ['stroll', 'eat']) for (const roof of [true, false]) for (let n = 0; n < 900; n++) { const c = { act, hour: 15, sky, town, news: '', roof } as FT.TalkCtx; o.add(FT.line(c, n)); o.add(FT.greet(c, n)); } return [...o].join(' '); };
  assert.match(said('vespar'), /Mind the edge of the quay/); assert.match(said('vespar'), /The light is lovely on the river/);
  assert.doesNotMatch(said('mynoc'), /quay|boats|river/); assert.match(said('mynoc'), /Can hardly see my own door/);
});
