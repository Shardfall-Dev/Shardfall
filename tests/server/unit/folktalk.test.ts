/* 2026-12-23, the day's talk and the rain (shared/folktalk.js, server/src/world/townsfolk.ts, docs/design/TOWN_DAYS.md): what
   townsfolk say fits the hour, the sky and the town's news; a neighbour answers a remark; someone in the street has a word for a
   character who comes close; and a stroll in the rain is spent under a roof. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import FT = require('../../../shared/folktalk');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, FOLK, type Folk } from '../../../server/src/world/townsfolk';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const SF = adapter.load().SF;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.setSink(() => {});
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

test('rain: a stroll is spent under a roof, at the inn of the evening or at home, and taken up again when it clears', () => {
  const walkers = FD.people.filter(d => d.blocks.some(b => FT.RAIN_OUT[b[2]]));
  assert.ok(walkers.length >= 30, 'people with a stroll in their day: ' + walkers.length);
  const mid = (b: [number, number, string, number[][]]) => (b[0] + (((b[1] - b[0]) % 24 + 24) % 24) / 2) % 24;
  const hour = mid(walkers[0].blocks.find(b => FT.RAIN_OUT[b[2]])!);
  const { w } = world(hour), F = folkOf(w); steps(w, 25);
  const out = (F.list as Folk[]).filter(f => f.bi >= 0 && FT.RAIN_OUT[f.d.blocks[f.bi][2]]);
  assert.ok(out.length >= 10, 'out strolling at ' + hour + ': ' + out.length);
  for (const f of out) assert.ok(f.rainB >= 0 && !f.wet, f.d.id + ' has a roof to go to');
  let asked = 0; F.host.sky = () => { asked++; return 'rain'; };
  steps(w, 20 * (FOLK.skyEvery + 3));
  for (const f of out) {
    assert.equal(f.bi, f.rainB, f.d.id + ' left the street'); assert.ok(f.wet);
    assert.ok(['social', 'eat', 'home'].includes(f.act), f.d.id + ' is at ' + f.act);
    if (f.act !== 'home') assert.ok(F.roofed(f.d.town, f.d.blocks[f.rainB][3][0]), f.d.id + ' is under a roof');
  }
  assert.ok(F.stats.rained >= out.length); assert.ok(asked >= 1 && asked <= 6 * 3, 'the sky is asked per town every ten seconds, not per person: ' + asked);
  /* nobody who works, sleeps or keeps another block moved */
  for (const f of F.list as Folk[]) if (!out.includes(f)) assert.ok(!f.wet, f.d.id);
  F.host.sky = () => '';
  steps(w, 20 * (FOLK.skyEvery + 3));
  for (const f of out) { assert.ok(!f.wet && FT.RAIN_OUT[f.act], f.d.id + ' is out again (' + f.act + ')'); }
});

test('a remark is answered by the neighbour three seconds later; someone in the street greets a character who comes close', () => {
  const { w } = world(19), F = folkOf(w); steps(w, 25);
  const [a, b] = (F.list as Folk[]).filter(f => f.d.town === 'abeerdoom');
  for (const f of [a, b]) { f.goal = null; f.act = f.doing = 'social'; f.seated = false; f.reply = ''; }
  b.s.x = a.s.x + 1; b.s.y = a.s.y;
  F.host.hears = () => true;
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
