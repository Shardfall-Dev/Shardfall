/* UOR-9b notice boards and UOR-1d escort journeys (docs/design/BOARDS_AND_ESCORTS.md), in the shared rules and online. Boards: text
   cleaned like a book's page, limits per account and per board, notices lapse after 7 days, authors and Game Masters take them
   down, a restart keeps them. Escorts: offers are the same for everyone, a traveller follows the character's trail, one journey at
   a time, the fee is paid once at the destination's bank and journaled as a source, nerve shrinks it, leaving the world ends it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { inPocket } from '../../../server/src/world/travel';
import { World, type Actor } from '../../../server/src/world/world';
import { boardsSystem } from '../../../server/src/world/boards';
import { escortsSystem } from '../../../server/src/world/escort';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const B = SF.BOARD, E = SF.ESCORT;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const DAY = 86400000;

function hero() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const ledger = new Ledger(() => NOON); w.ledger = ledger; w.placeKeepers('realm');
  let clock = Date.UTC(2026, 11, 12, 12, 0, 0); w.wall = () => clock;
  return { w, out, ledger, advance: (ms: number) => { clock += ms; }, clock: () => clock };
}
const join = (w: World, name: string, x: number, y: number, acct = 'acc-' + name) => { const ch = hero(); const a = w.add({ characterId: name, accountId: acct, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor; a.s.x = x; a.s.y = y; a.viewing = true; return a; };
const bankIn = (town: string | null, name?: RegExp) => ECO.posts.find(p => p.kind === 'bank' && p.role === 'banker' && p.town === town && (!name || name.test(p.name)))!;
function atBank(w: World, name: string, post: { key: string }, acct?: string) {
  const k = [...w.keepers.values()].find(x => x.post.key === post.key)!; const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  return { a: join(w, name, p.x, p.y, acct), k };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok && stand(x, y)) return { x, y }; }
  throw new Error('no open patch');
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const last = (out: [Actor, string, any][], who: string, k: string) => { for (let i = out.length - 1; i >= 0; i--) if (out[i][0].characterId === who && out[i][1] === 'combat' && out[i][2].k === k) return out[i][2]; return null; };
const env = (type: string, p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type, p });
const okMsg = (type: string, p: object) => P.parseClient(env(type, p)).ok;

test('rules: a notice is cleaned, limited per account and per board, lapses after a week, and only its author or a GM takes it down', () => {
  const st = B.create(), now = 1_000_000_000_000;
  const mk = (o: object) => B.post(st, Object.assign({ town: 'mynoc', title: 'Ore wanted', body: 'Paying well for iron.', by: 'Ilse', who: 'acc1', now }, o));
  assert.match(mk({ title: '  ‮  ' }).reason, /title/); assert.match(mk({ body: '\u0007' }).reason, /few words/); assert.match(mk({ town: 'nowhere' }).reason, /no board/);
  const p = mk({ title: 'The  Long\nWinter‏ ' + 'z'.repeat(80), body: Array.from({ length: 20 }, (_, i) => 'line' + i).join('\n') + 'y'.repeat(900) }); assert.ok(p.ok);
  assert.ok(Array.from(p.post.title).length <= B.TITLE && /^The Long Winter/.test(p.post.title) && !/‏/.test(p.post.title)); assert.ok(p.post.body.split('\n').length <= B.LINES && Array.from(p.post.body).length <= B.BODY);
  assert.equal(p.post.exp - p.post.at, 7 * DAY);
  assert.match(mk({ now: now + 1000 }).reason, /minute/, 'one a minute');
  assert.ok(mk({ now: now + 61000, title: 'Two' }).ok); assert.ok(mk({ now: now + 122000, title: 'Three' }).ok);
  assert.match(mk({ now: now + 183000, title: 'Four' }).reason, /3 notices/, 'three per account per board');
  assert.ok(mk({ now: now + 183000, who: 'acc2', by: 'Bea', title: 'Other author' }).ok); assert.ok(mk({ now: now + 183000, town: 'vespar', title: 'Other board' }).ok, 'the limit is per board');
  for (let i = 0; i < B.CAP; i++) B.post(st, { town: 'skara', title: 't' + i, body: 'b', by: 'N', who: 'w' + i, now: now + 200000 + i * 70000 });
  assert.match(B.post(st, { town: 'skara', title: 'x', body: 'b', by: 'N', who: 'late', now: now + 1e7 }).reason, /full/);
  const v = B.view(st, 'mynoc', now + 183000, 'acc1'); assert.equal(v.length, 4); assert.equal(v.map((x: any) => x.title.slice(0, 3)).join(), 'Oth,Thr,Two,The', 'newest first'); assert.ok(v.find((x: any) => x.title === 'Two').mine && !v.find((x: any) => x.title === 'Other author').mine);
  assert.ok(!JSON.stringify(v).includes('acc1'), 'a reader never sees an account');
  assert.match(B.remove(st, p.post.id, 'acc2', false).reason, /not your/); assert.ok(B.remove(st, p.post.id, 'acc1', false).ok); assert.match(B.remove(st, p.post.id, 'acc1', false).reason, /gone/);
  const other = st.posts.find((x: any) => x.who === 'acc2'); assert.ok(B.remove(st, other.id, '', true).ok, 'a GM takes any down');
  assert.equal(B.view(st, 'mynoc', now + 8 * DAY, 'acc1').length, 0, 'a week later nothing is left'); assert.ok(B.sweep(st, now + 8 * DAY) > 0);
  /* a damaged saved row is read safely and cut to what is valid */
  const l = B.load({ seq: 'x', posts: [null, { id: 1, town: 'mynoc', at: 1, exp: 9e15, title: 'ok', body: 'b', by: 'A', who: 'w' }, { id: 2, town: 'nope', at: 1, exp: 2, title: 't', body: 'b', by: 'A', who: 'w' }, { id: 3, town: 'mynoc', at: 1, exp: 2, title: '', body: 'b', by: 'A', who: 'w' }] });
  assert.equal(l.posts.length, 1); assert.equal(l.posts[0].exp, 1 + 7 * DAY, 'an expiry past a week is cut'); assert.equal(B.load(B.pack(st)).posts.length, st.posts.length);
});

test('rules: the offers of a town are the same for everyone, turn every quarter hour, pay by distance and kind, and cost nerve when scared', () => {
  const now = Date.UTC(2026, 11, 12, 12, 0, 0);
  for (const t of E.IDS) { const o = E.offers(t, now); assert.ok(o.length >= 1 && o.length <= E.OFFERS); assert.equal(JSON.stringify(o), JSON.stringify(E.offers(t, now + 5000)), 'same within the slot'); for (const x of o) { assert.notEqual(x.to, t); assert.ok(E.TOWNS[x.to]); assert.ok(x.pay >= 20 && x.pay <= 250, x.pay + ''); assert.equal(x.pay % 5, 0); assert.equal(JSON.stringify(E.offer(x.id, now)), JSON.stringify(x)); assert.equal(E.offer(x.id, now + E.SLOT_MS), null, 'gone when the slot turns'); } }
  assert.equal(E.offers('quay', now).length, 0); assert.equal(E.offer('abeerdoom.1.9', now), null); assert.equal(E.offer('../../x', now), null);
  assert.notEqual(JSON.stringify(E.offers('mynoc', now)), JSON.stringify(E.offers('mynoc', now + E.SLOT_MS)));
  assert.ok(E.pay('noble', 'abeerdoom', 'vespar') > E.pay('pilgrim', 'abeerdoom', 'vespar')); assert.ok(E.pay('merchant', 'abeerdoom', 'vespar') > E.pay('merchant', 'abeerdoom', 'mynoc'));
  const o = E.offers('vespar', now)[0], st = E.start(o, now);
  assert.match(E.takeRefusal(st, now, 'vespar', o.id, 0), /already escorting/); assert.match(E.takeRefusal(null, now, 'vespar', o.id, now + 120000), /Try again in 2 minutes/); assert.match(E.takeRefusal(null, now, 'mynoc', o.id, 0), /another escort/); assert.equal(E.takeRefusal(null, now, 'vespar', o.id, 0), null);
  assert.match(E.claimRefusal(null, now, 'mynoc', true), /not escorting/); assert.match(E.claimRefusal(st, now, o.from, true), /wants/); assert.match(E.claimRefusal(st, now, o.to, false), /not with you/); assert.match(E.claimRefusal(st, st.deadline + 1, o.to, true), /gave up/); assert.equal(E.claimRefusal(st, now, o.to, true), null);
  assert.equal(E.tick(st, now + 1000, false, 0).end, null); assert.equal(E.tick(st, now + 1000, false, E.LOST_S).end, 'lost'); assert.equal(E.tick(st, st.deadline + 1, false, 0).end, 'late');
  assert.equal(E.tick(st, now + 1000, true, 0).line, 'Something is watching us…'); assert.equal(E.tick(st, now + 2000, true, 0).end, null, 'one fright per 12 s'); assert.equal(st.nerve, 2);
  assert.equal(E.tick(st, now + 20000, true, 0).line, 'We must get out of here!'); assert.equal(E.tick(st, now + 40000, true, 0).end, 'nerve');
  const fresh = E.start(o, now); assert.equal(E.fee(fresh), o.pay); fresh.nerve = 1; assert.equal(E.fee(fresh), Math.max(5, Math.round(o.pay * .6 / 5) * 5));
});

test('protocol: the board message and the escort counter op are checked', () => {
  assert.ok(okMsg('board', { op: 'read', at: 3 })); assert.ok(!okMsg('board', { op: 'read' })); assert.ok(!okMsg('board', { op: 'read', at: 3, title: 'x' }));
  assert.ok(okMsg('board', { op: 'post', at: 3, title: 'Ore', text: 'wanted' })); assert.ok(!okMsg('board', { op: 'post', at: 3, title: 'Ore' })); assert.ok(!okMsg('board', { op: 'post', at: 3, title: 'x'.repeat(201), text: 'y' })); assert.ok(!okMsg('board', { op: 'post', at: 3, title: 'a', text: 'y'.repeat(1001) }));
  assert.ok(okMsg('board', { op: 'remove', at: 3, id: 7 })); assert.ok(!okMsg('board', { op: 'remove', at: 3, id: 0 })); assert.ok(!okMsg('board', { op: 'nope', at: 3 }));
  assert.ok(okMsg('counter', { op: 'escort', at: 3, act: 'take', offer: 'mynoc.1234.1' })); assert.ok(!okMsg('counter', { op: 'escort', at: 3, act: 'take' })); assert.ok(!okMsg('counter', { op: 'escort', at: 3, act: 'take', offer: 'Mynoc;DROP' }));
  assert.ok(okMsg('counter', { op: 'escort', at: 3, act: 'claim' })); assert.ok(okMsg('counter', { op: 'escort', at: 3, act: 'drop' })); assert.ok(!okMsg('counter', { op: 'escort', at: 3, act: 'claim', offer: 'mynoc.1.1' })); assert.ok(!okMsg('counter', { op: 'escort', at: 3, act: 'claim', qty: 5 })); assert.ok(!okMsg('counter', { op: 'escort', at: 3, act: 'fly' }));
  assert.ok(!okMsg('counter', { op: 'open', at: 3, offer: 'mynoc.1.1' }));
});

test('online boards: read, pin, per-account limit, take down only your own, a stranger far from the bank cannot, and a restart keeps them', () => {
  const { w, out, advance } = world(); const mynoc = bankIn('mynoc')!;
  const { a, k } = atBank(w, 'Ann', mynoc, 'acc-ann'); const b = atBank(w, 'Bob', mynoc, 'acc-bob').a;
  assert.equal(w.board('Ann', { op: 'read', at: k.nid }), null); const r0 = last(out, 'Ann', 'board'); assert.equal(r0.town, 'mynoc'); assert.equal(r0.posts.length, 0); assert.equal(r0.trips.length >= 1, true);
  assert.equal(w.board('Ann', { op: 'post', at: k.nid, title: 'Ore  wanted', text: 'Iron,\u0007 plenty of it.' }), null);
  const v = last(out, 'Ann', 'board'); assert.equal(v.posts.length, 1); assert.equal(v.posts[0].title, 'Ore wanted'); assert.equal(v.posts[0].mine, true); assert.equal(v.posts[0].by, 'Ann'); assert.match(v.msg, /pinned/);
  assert.ok(!JSON.stringify(v).includes('acc-ann'), 'no account on the wire');
  assert.match(w.board('Ann', { op: 'post', at: k.nid, title: 'again', text: 'too soon' })!, /minute/);
  w.board('Bob', { op: 'read', at: k.nid }); const bv = last(out, 'Bob', 'board'); assert.equal(bv.posts.length, 1); assert.equal(bv.posts[0].mine, false);
  assert.match(w.board('Bob', { op: 'remove', at: k.nid, id: bv.posts[0].id })!, /not your/);
  for (const t of ['Two', 'Three']) { advance(61000); assert.equal(w.board('Ann', { op: 'post', at: k.nid, title: t, text: 'x' }), null); }
  advance(61000); assert.match(w.board('Ann', { op: 'post', at: k.nid, title: 'Four', text: 'x' })!, /3 notices/);
  a.s.x += 30; assert.match(w.board('Ann', { op: 'read', at: k.nid })!, /no longer at the counter/); a.s.x -= 30;
  assert.match(w.board('Ann', { op: 'read', at: 999999 })!, /no one/); const camp = ECO.posts.find(p => p.role === 'campbank')!; const cb = atBank(w, 'Cam', camp).a; assert.match(w.board('Cam', { op: 'read', at: [...w.keepers.values()].find(x => x.post.key === camp.key)!.nid })!, /no notice board/); void cb;
  a.ghost = true; assert.match(w.board('Ann', { op: 'read', at: k.nid })!, /cannot see you/); a.ghost = false;
  assert.equal(w.board('Ann', { op: 'remove', at: k.nid, id: v.posts[0].id }), null); assert.equal(last(out, 'Ann', 'board').posts.length, 2); void b;
  /* the board is a living system: saved, restored, and a lapsed notice is swept at restore */
  const sys = boardsSystem(() => w.rules, () => w.boardsOf('realm'), undefined, w.wall); const snap = JSON.parse(JSON.stringify(sys.snapshot()));
  const w2 = world().w; w2.wall = w.wall; const sys2 = boardsSystem(() => w2.rules, () => w2.boardsOf('realm'), undefined, w2.wall); sys2.restore({ version: 1, data: snap }, 0);
  assert.equal(w2.boardsOf('realm').posts.length, 2); assert.ok(!JSON.stringify(snap).includes('"acc-bob"'));
  assert.equal(w2.gmNotices('realm').length, 2); assert.equal(w2.gmNotices('realm')[0].account, 'acc-ann');
  const gone = w.gmNoticeRemove('realm', w.gmNotices('realm')[0].id); assert.ok(gone); assert.equal(w.gmNotices('realm').length, 1); assert.equal(w.gmNoticeRemove('realm', 99999), null);
  assert.throws(() => sys2.restore({ version: 9, data: {} }, 0), /unknown version/);
});

test('online escort: a traveller follows the trail, one journey at a time, the fee is paid once at the destination bank and journaled, nerve shrinks it', () => {
  const { w, out, ledger, advance, clock } = world(); const from = bankIn('vespar')!; const { a, k } = atBank(w, 'Ann', from, 'acc-ann');
  const obs = join(w, 'Obs', a.s.x + 2, a.s.y + 2);
  w.board('Ann', { op: 'read', at: k.nid }); const trips = last(out, 'Ann', 'board').trips; assert.ok(trips.length >= 1); const t0 = trips[0];
  assert.match(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: 'skara.1.0' })!, /another escort/, 'an offer that is not on today\'s board'); assert.match(w.counter('Ann', { op: 'escort', at: k.nid, act: 'claim' })!, /not escorting/);
  assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: t0.id }), null); const bv = last(out, 'Ann', 'board'); assert.equal(bv.esc.name, t0.name); assert.equal(bv.esc.to, t0.to); assert.equal(bv.esc.nerve, 3);
  assert.match(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: (trips[1] || t0).id })!, /already escorting/);
  assert.match(w.counter('Ann', { op: 'escort', at: k.nid, act: 'claim' })!, /wants/, 'not paid at the wrong town');
  const j = w.escorts.journeys.get('Ann')!; assert.ok(j && j.f.kind === 'folk' && /^esc:/.test(j.f.d.id)); steps(w, 3);
  assert.ok(out.some(([v, t, p]) => v.characterId === 'Obs' && t === 'actor.enter' && p.kind === 'folk' && /^esc:/.test(p.id)), 'a bystander sees the traveller arrive');
  /* it walks the trail: Ann walks 25 m across open ground, the traveller ends up within a few metres of her */
  const patch = openPatch(30); a.s.x = patch.x - 25; a.s.y = patch.y; j.f.s.x = a.s.x + 1.2; j.f.s.y = a.s.y; j.trail.length = 0; j.last = [a.s.x, a.s.y];
  const x0 = a.s.x; for (let i = 0; i < 300 && a.s.x < x0 + 25; i++) { a.s.x += .15; steps(w, 1); }
  const d = Math.hypot(j.f.s.x - a.s.x, j.f.s.y - a.s.y); assert.ok(d < 6, 'followed, ' + d.toFixed(1) + ' m behind'); assert.ok(j.f.s.x > x0 + 10, 'it walked, not stood');
  /* nerve: a hostile creature next to it costs a point (once per 12 s); the fee shrinks */
  const pop = w.population('realm')!; const wolf = [...pop.creatures].find(c => !c.dead && (c.d.temper === 'hostile')); assert.ok(wolf);
  wolf!.s.x = j.f.s.x + 2; wolf!.s.y = j.f.s.y; (w as any).place(wolf); steps(w, 20); assert.equal(j.st.nerve, 2); assert.ok(last(out, 'Ann', 'escort')?.ph === 'nerve'); steps(w, 20); assert.equal(j.st.nerve, 2, 'not again at once');
  wolf!.s.x = 0; wolf!.s.y = 0; (w as any).place(wolf);
  /* at the destination bank with the traveller beside: paid once, journaled as a source, the traveller leaves the grid */
  const dest = bankIn(t0.to, /./); const dk = [...w.keepers.values()].find(x => x.post.key === dest.key)!; const p2 = COL.nearestStand(T.world, dk.s.x, dk.s.y + 1.2, 6)!;
  a.s.x = p2.x; a.s.y = p2.y; j.f.s.x = p2.x + 3; j.f.s.y = p2.y; w.escorts.journeys.get('Ann')!.st.deadline = clock() + 60000; const g0 = goldOf(SF, a.ch), fee = E.fee(j.st);
  j.f.s.x = p2.x + 30; assert.match(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'claim' })!, /not with you/); j.f.s.x = p2.x + 3;
  ledger.takeCharacter('Ann'); assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'claim' }), null);
  assert.equal(goldOf(SF, a.ch) - g0, fee); const [row] = ledger.takeCharacter('Ann'); assert.equal(row.category, 'escort'); assert.equal(row.gold, fee); assert.equal(row.op, 'counter.escort');
  assert.equal(w.escorts.journeys.size, 0); assert.match(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'claim' })!, /not escorting/, 'paid once'); assert.ok(out.some(([v, t, pp]) => v.characterId === 'Obs' && t === 'actor.leave'), 'the traveller leaves the grid');
  const again = E.offers(t0.to, clock())[0]; const bw = w.counter('Ann', { op: 'escort', at: dk.nid, act: 'take', offer: again.id }); assert.match(bw!, /Try again in/, 'a rest after a journey'); advance(E.COOL_MS + 1000);
  assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'take', offer: E.offers(t0.to, clock())[0].id }), null);
  /* dropping, dying and leaving end it; a journey is never saved */
  assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'drop' }), null); assert.equal(w.escorts.journeys.size, 0);
  advance(E.COOL_MS); assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'take', offer: E.offers(t0.to, clock())[0].id }), null); const nid = w.escorts.journeys.get('Ann')!.f.nid;
  a.ghost = true; steps(w, 20); assert.equal(w.escorts.journeys.size, 0, 'a fall ends the journey'); assert.ok(nid > 0); a.ghost = false;
  advance(E.COOL_MS); assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'take', offer: E.offers(t0.to, clock())[0].id }), null); w.remove('Ann'); assert.equal(w.escorts.journeys.size, 0, 'leaving the world ends it'); void obs;
});

test('online escort: a traveller left far behind turns back, a late one gives up, and a traveller who loses all nerve bolts', () => {
  const { w, out, advance, clock } = world(); const from = bankIn('abeerdoom', /West Bank banker/)!; const { a, k } = atBank(w, 'Ann', from);
  const take = () => { const o = E.offers('abeerdoom', clock())[0]; assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: o.id }), null); return w.escorts.journeys.get('Ann')!; };
  let j = take(); a.s.x += 400; steps(w, 20 * (E.LOST_S + 2)); assert.equal(w.escorts.journeys.size, 0); assert.match(last(out, 'Ann', 'escort').msg, /lost sight of you/); a.s.x -= 400;
  advance(E.COOL_MS); j = take(); advance(j.st.deadline - clock() + 1000); steps(w, 20); assert.equal(w.escorts.journeys.size, 0); assert.match(last(out, 'Ann', 'escort').msg, /gone off on their own/);
  advance(E.COOL_MS); j = take(); const wolf = [...w.population('realm')!.creatures].find(c => !c.dead && c.d.temper === 'hostile')!;
  for (let i = 0; i < 4 && w.escorts.journeys.size; i++) { wolf.s.x = j.f.s.x + 1.5; wolf.s.y = j.f.s.y; (w as any).place(wolf); steps(w, 20); advance(13000); }
  assert.equal(w.escorts.journeys.size, 0); assert.match(last(out, 'Ann', 'escort').msg, /lost their nerve/);
});

test('rules: the isles take travellers, a blow hurts and a death rests no time, and a parked journey comes back only within ten minutes with its time not running', () => {
  const now = Date.UTC(2026, 11, 12, 12, 0, 0);
  assert.equal(E.TOWNS.skara.n, 'Brackenwold'); assert.ok(E.TOWNS.skara.isle && E.TOWNS.moonglen.isle && !E.TOWNS.vespar.isle);
  const dests = new Set<string>(); for (let k = 0; k < 80; k++) for (const t of E.IDS) for (const o of E.offers(t, now + k * E.SLOT_MS)) { assert.notEqual(o.to, t); dests.add(o.to); assert.ok(o.pay >= 20 && o.secs > 120); }
  assert.deepEqual([...dests].sort(), [...E.IDS].sort(), 'every town, the isles too, is asked for');
  const o = E.offers('mynoc', now)[0], st = E.start(o, now); assert.equal(st.hp, E.HP[o.kind]); assert.equal(st.max, st.hp);
  assert.equal(E.hurt(st, 5).end, null); assert.equal(st.hp, st.max - 5); assert.equal(E.hurt(st, 999).end, 'slain'); assert.equal(st.hp, 0); assert.match(E.END.slain, /cut down/);
  assert.equal(E.rest('slain'), 0); assert.equal(E.rest('dropped'), 0); assert.equal(E.rest('claimed'), E.COOL_MS); assert.equal(E.rest('lost'), E.COOL_MS / 2);
  const s2 = E.start(o, now); s2.nerve = 2; const row = JSON.parse(JSON.stringify(E.park(s2, now))), r = E.resume(row, now + 120000);
  assert.ok(r && r !== row.st); assert.equal(r.deadline, s2.deadline + 120000, 'the time away does not count'); assert.equal(r.nerve, 2); assert.equal(r.hp, s2.hp);
  assert.equal(E.resume(row, now + E.GRACE_MS + 1000), null, 'too long away'); assert.equal(E.resume({ st: s2, at: now + 3600000 }, now), null, 'parked in the future');
  for (const bad of [{ kind: 'wizard' }, { to: 'nowhere' }, { nerve: 0 }, { nerve: 9 }, { hp: 0 }, { hp: 999, max: 999 }, { name: 'x'.repeat(61) }, { deadline: NaN }, { pay: 99999 }, { name: 7 }]) assert.equal(E.resume({ st: Object.assign({}, s2, bad), at: now }, now), null, JSON.stringify(bad));
  assert.equal(E.resume(null, now), null); assert.equal(E.resume({ st: s2, at: now - E.GRACE_MS + 1000 }, now + 0)?.deadline, s2.deadline + E.GRACE_MS - 1000);
});

test('online escort: a hostile creature goes for the traveller, their health runs out and the escort fails with no rest to wait; a boat carries them along', () => {
  const { w, out, clock } = world(); const from = bankIn('abeerdoom', /West Bank banker/)!; const { a, k } = atBank(w, 'Ann', from);
  const o = E.offers('abeerdoom', clock())[0]; assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: o.id }), null); const j = w.escorts.journeys.get('Ann')!;
  assert.equal(j.st.hp, E.HP[o.kind]); assert.equal(w.escorts.byNid.get(j.f.nid), j);
  const patch = openPatch(30); a.s.x = patch.x; a.s.y = patch.y; (w as any).place(a); j.f.s.x = a.s.x + 1.2; j.f.s.y = a.s.y; (w as any).place(j.f); j.trail.length = 0; j.last = [a.s.x, a.s.y];
  /* a boat or a ferry: the traveller is set down beside the character, far from where they were */
  a.s.x += 300; (w as any).escortCarry(a); assert.ok(Math.hypot(j.f.s.x - a.s.x, j.f.s.y - a.s.y) < 3, 'sailed along'); assert.equal(j.trail.length, 0); assert.equal(j.carried, true, 'the page is told even though the traveller now stands still'); a.s.x -= 300; a.s.x = patch.x; (w as any).escortCarry(a);
  const wolf = [...w.population('realm')!.creatures].find(c => !c.dead && c.d.temper === 'hostile' && !c.d.ranged && (c.d.dmg || [0, 0])[1] >= 4)!; assert.ok(wolf);
  wolf.s.x = j.f.s.x + 2.2; wolf.s.y = j.f.s.y; (w as any).place(wolf); wolf.state = 'idle'; wolf.target = 0; wolf.home = { x: wolf.s.x, y: wolf.s.y }; wolf.anchor = undefined as any;   // it is on its own ground
  let hurt = false; for (let i = 0; i < 20 * 90 && w.escorts.journeys.size; i++) { steps(w, 1); if (j.st.hp < E.HP[o.kind]) hurt = true; }
  assert.ok(hurt, 'a creature that comes upon a traveller goes for them, and its blow hurts'); assert.equal(w.escorts.journeys.size, 0, 'cut down'); assert.match(last(out, 'Ann', 'escort').msg, /cut down on the road/);
  assert.equal(w.escorts.rest.has('Ann'), false, 'no rest after a death'); assert.equal(w.escorts.byNid.size, 0);
  wolf.s.x = 0; wolf.s.y = 0; (w as any).place(wolf); wolf.target = 0; wolf.state = 'return';
  const bp = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; a.s.x = bp.x; a.s.y = bp.y; (w as any).place(a);
  assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: o.id }), null, 'another may be taken at once');
});

test('online escort: a journey set down when the character leaves comes back within ten minutes (the same world or after a restart), its time not running; later it does not', () => {
  const A = world(), w = A.w; const from = bankIn('abeerdoom', /West Bank banker/)!; const { k } = atBank(w, 'Ann', from);
  const o = E.offers('abeerdoom', A.clock())[0]; assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: o.id }), null);
  const j = w.escorts.journeys.get('Ann')!; j.st.nerve = 2; j.st.hp = 11; const dl = j.st.deadline;
  const sys = escortsSystem(() => w.rules, () => w.escorts, () => w.escortRows('realm'), 'realm', () => A.clock());
  const live = JSON.parse(JSON.stringify(sys.snapshot())); assert.equal(live.rows.length, 1, 'a journey on now is in the row'); assert.equal(live.rows[0].c, 'Ann');
  w.remove('Ann'); assert.equal(w.escorts.journeys.size, 0); assert.ok(w.escorts.parked.has('Ann')); const snap = JSON.parse(JSON.stringify(sys.snapshot())); assert.equal(snap.rows.length, 1, 'parked: in the row');
  A.advance(120000); const back = atBank(w, 'Ann', from).a; const j2 = w.escorts.journeys.get('Ann')!; assert.ok(j2 && back); assert.equal(j2.st.hp, 11); assert.equal(j2.st.nerve, 2); assert.equal(j2.st.deadline, dl + 120000);
  assert.equal(w.escorts.parked.has('Ann'), false); assert.match(last(A.out, 'Ann', 'escort').msg, /is waiting for you/);
  /* a restart: a new world reads the row; the character comes in two minutes later */
  const B2 = world(), w2 = B2.w, sys2 = escortsSystem(() => w2.rules, () => w2.escorts, () => w2.escortRows('realm'), 'realm', () => B2.clock()); B2.advance(90000);
  sys2.restore({ version: 1, data: snap }, 0); assert.ok(w2.escorts.parked.has('Ann')); atBank(w2, 'Ann', from); const j3 = w2.escorts.journeys.get('Ann'); assert.ok(j3, 'back after a restart'); assert.equal(j3!.st.name, j.st.name); assert.equal(j3!.st.hp, 11);
  /* too late: the row is dropped, nothing comes back; a bad row is dropped too */
  const C = world(), w3 = C.w, sys3 = escortsSystem(() => w3.rules, () => w3.escorts, () => w3.escortRows('realm'), 'realm', () => C.clock()); C.advance(E.GRACE_MS + 120000);
  sys3.restore({ version: 1, data: snap }, 0); assert.equal(w3.escorts.parked.size, 0); atBank(w3, 'Ann', from); assert.equal(w3.escorts.journeys.size, 0);
  sys3.restore({ version: 1, data: { rows: [{ c: 'Bob', st: { kind: 'x' }, at: 0 }, 7, null] } }, 0); assert.equal(w3.escorts.parked.size, 0); assert.throws(() => sys3.restore({ version: 2, data: {} }, 0), /unknown version/);
  assert.deepEqual(sys3.snapshot(), { rows: [] });
});

test('online escort fee at the carrying limit (QA 12-17 F3): the claim is never blocked by weight, every coin arrives, the pack stays within the limit and the overflow is in the bank', () => {
  const { w, out, ledger, clock } = world(); const from = bankIn('vespar')!; const { a, k } = atBank(w, 'Ann', from, 'acc-ann');
  a.ch.str = 50; for (const s in a.ch.equip) a.ch.equip[s] = null;
  w.board('Ann', { op: 'read', at: k.nid }); const t0 = last(out, 'Ann', 'board').trips[0]; assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: t0.id }), null);
  const j = w.escorts.journeys.get('Ann')!, dest = bankIn(t0.to, /./), dk = [...w.keepers.values()].find(x => x.post.key === dest.key)!, p2 = COL.nearestStand(T.world, dk.s.x, dk.s.y + 1.2, 6)!;
  a.s.x = p2.x; a.s.y = p2.y; j.f.s.x = p2.x + 3; j.f.s.y = p2.y; j.st.deadline = clock() + 60000;
  const EQ = SF.EQ, room = () => EQ.capFor(a.ch).kg - SF.containerKg(a.ch.pack); SF.addItem(a.ch.pack, SF.newItem('gold', EQ.goldRoom(a.ch), null)); assert.ok(room() >= -1e-9 && room() < SF.ITEMS.gold.kg);
  const g0 = goldOf(SF, a.ch), fee = E.fee(j.st); ledger.takeCharacter('Ann');
  assert.equal(w.counter('Ann', { op: 'escort', at: dk.nid, act: 'claim' }), null);
  assert.equal(goldOf(SF, a.ch) - g0, fee, 'the whole fee'); assert.ok(room() >= -1e-9, 'never past the limit: ' + room()); assert.ok(SF.count(a.ch.bank, 'gold') > 0, 'the overflow is in the bank');
  assert.match(last(out, 'Ann', 'escort')?.msg || out.filter(m => m[0] === a && m[1] === 'combat').map(m => m[2].msg).join(' '), /counts out/);
});

test('online escort: a traveller takes a stair with their character, up a house and back, instead of being lost after twelve seconds (2026-12-27)', () => {
  const { w, clock } = world(); const { a, k } = atBank(w, 'Ann', bankIn('abeerdoom', /West Bank banker/)!);
  const o = E.offers('abeerdoom', clock())[0]; assert.equal(w.counter('Ann', { op: 'escort', at: k.nid, act: 'take', offer: o.id }), null); const j = w.escorts.journeys.get('Ann')!;
  const up = T.world.stairs.find((s: any) => s[4])!, near = () => Math.hypot(j.f.s.x - a.s.x, j.f.s.y - a.s.y);
  /* the step itself is shared/movement.js; here the character stands where the stair set them down */
  const p = COL.nearestStand(T.world, up[0] + .5, up[1] + .5, 6)!; j.f.s.x = p.x; j.f.s.y = p.y; (w as any).place(j.f);
  a.s.x = up[2]; a.s.y = up[3]; (w as any).place(a); (w as any).tookStair(a, up);
  assert.ok(near() < 3, 'up the stair beside them'); steps(w, 20 * (E.LOST_S + 2)); assert.equal(w.escorts.journeys.size, 1, 'still together'); assert.ok(near() < 6);
  /* one who was far away when the stair was taken stays behind, as a pet does */
  j.f.s.x = up[0] + 200; const x = j.f.s.x; (w as any).tookStair(a, up); assert.equal(j.f.s.x, x);
});
