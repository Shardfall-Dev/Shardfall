/* SBX-7 herald adverts (server/src/world/herald.ts, docs/design/HERALD_ADVERTS.md): the rules (words cleaned and refused, fees, limits,
   pace, lapse, saved rows read safely), the counter online (the fee is a journaled sink, bank gold first, every refusal leaves the
   gold alone, a restart keeps the advert), the crier crying it in his flavour turn, the protocol, and the Game Master's removal. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import crypto = require('node:crypto');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import * as H from '../../../server/src/world/herald';
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const TOWNS = ['mynoc', 'vespar', 'abeerdoom'];
const NOW = 1_800_000_000_000, HOUR = 3_600_000;

test('words: cleaned, cut, and refused when they swear, shout, carry a web address or say nothing', () => {
  assert.equal(H.clean('  Fine\n blades‮ at   “Halden’s” hall  '), "Fine blades at 'Halden’s' hall");
  assert.ok(Array.from(H.clean('x'.repeat(500))).length <= H.HERALD.textMax); assert.equal(H.clean(7), '');
  for (const ok of ["Fine blades at Halden's hall, north of Mynoc", 'Cockatrice feathers bought here, Scunthorpe road', 'Fresh bread at the tavern, ale to wash it down', 'Recruiting for the Silver Oak guild, all welcome'])
    assert.equal(H.wordsRefusal(H.clean(ok)), null, ok);
  for (const bad of ['go fuck yourselves all of you', 'f u c k this town and all in it', 'what a sh1t town this is', 'Buy at www.shop.com now friends', 'visit my site shop.gg for blades',
    'BUY MY SWORDS NOW EVERYONE COME HERE', 'aaaaaaaaaaaaaaaaaaaaaa', 'hi', '!!!!????....,,,,;;;;', 'rape and pillage for all comers'])
    assert.ok(H.wordsRefusal(H.clean(bad)), bad);
});

test('hiring: fees by length, one advert per account per town, three live, six a town, a pause, and a call-off; adverts lapse', () => {
  const b = H.create(), mk = (o: object) => H.hireCheck(b, Object.assign({ town: 'mynoc', towns: TOWNS, who: 'a1', by: 'Ilse', text: "Fine blades at Halden's hall", hours: 1, now: NOW }, o));
  assert.equal(H.fee(1), 50); assert.equal(H.fee(6), 225); assert.equal(H.fee(24), 700); assert.equal(H.fee(2), null);
  assert.match((mk({ hours: 2 }) as any).reason, /1, 6 or 24/); assert.match((mk({ town: 'quay' }) as any).reason, /No crier/); assert.match((mk({ text: 'rude' }) as any).reason, /at least/);
  const r = mk({}); assert.ok(r.ok && r.fee === 50); const ad = H.hire(b, { town: 'mynoc', who: 'a1', by: 'Ilse', text: (r as any).text, hours: 1, now: NOW });
  assert.equal(ad.exp - ad.at, HOUR); assert.match((mk({ now: NOW + 1000 }) as any).reason, /already/, 'one per town');
  assert.match((mk({ town: 'vespar', now: NOW + 1000 }) as any).reason, /min before/, 'a pause between hirings');
  const t1 = NOW + H.HERALD.gapMs + 1; H.hire(b, { town: 'vespar', who: 'a1', by: 'Ilse', text: 'Bread and ale at the river inn', hours: 6, now: t1 });
  const t2 = t1 + H.HERALD.gapMs + 1; H.hire(b, { town: 'abeerdoom', who: 'a1', by: 'Ilse', text: 'Rooms to let near the castle gate', hours: 24, now: t2 });
  assert.match((mk({ town: 'mynoc', now: t2 + H.HERALD.gapMs + 1 }) as any).reason, /already|3 adverts/); assert.equal(H.mine(b, 'a1', t2).length, 3);
  assert.ok(!JSON.stringify(H.mine(b, 'a1', t2)).includes('a1"'), 'no account in what the author sees');
  for (let i = 0; i < H.HERALD.perTown; i++) H.hire(b, { town: 'mynoc', who: 'w' + i, by: 'N' + i, text: 'Something for sale number ' + i, hours: 1, now: NOW + 5000 + i });
  assert.match((H.hireCheck(b, { town: 'mynoc', towns: TOWNS, who: 'late', by: 'L', text: 'Something for sale again', hours: 1, now: NOW + 9e5 }) as any).reason, /all the adverts/, 'a town holds six');
  assert.match((H.cancel(b, ad.id, 'a2', false) as any).reason, /not your/); assert.ok(H.cancel(b, ad.id, 'a1', false).ok); assert.match((H.cancel(b, ad.id, 'a1', false) as any).reason, /lapsed/);
  assert.ok(H.cancel(b, b.ads[0].id, '', true).ok, 'a GM takes any down');
  assert.ok(H.sweep(b, NOW + 30 * HOUR) > 0); assert.equal(b.ads.length, 0, 'a day later none is left');
});

test('the crier cries a paid advert on his flavour turns, in turn, introduced with the hirer\'s name; none, his usual call', () => {
  const b = H.create(); assert.equal(H.callFor(b, 'mynoc', 5, NOW), null);
  const a1 = H.hire(b, { town: 'mynoc', who: 'a1', by: 'Ilse', text: "Fine blades at Halden's hall", hours: 1, now: NOW }), a2 = H.hire(b, { town: 'mynoc', who: 'a2', by: 'Bea', text: 'Fresh bread, hot from the oven', hours: 6, now: NOW + 1 });
  H.hire(b, { town: 'vespar', who: 'a3', by: 'Cy', text: 'Boats for hire at the long pier', hours: 1, now: NOW + 2 });
  const seq = [0, 1, 2, 3, 4, 5, 8, 11, 14, 17].map(k => H.callFor(b, 'mynoc', k, NOW + 10));
  assert.deepEqual(seq.map(x => x === null), [true, true, true, true, true, false, true, false, true, false], 'every second flavour turn');
  assert.equal(seq[5], H.callOf(a1)); assert.equal(seq[7], H.callOf(a2)); assert.equal(seq[9], H.callOf(a1), 'in turn');
  assert.match(seq[5]!, /^Hear ye! Ilse bids me cry: "Fine blades/); assert.equal(H.callFor(b, 'mynoc', 5, NOW + 2 * HOUR), H.callOf(a2) === seq[5] ? null : H.callFor(b, 'mynoc', 5, NOW + 2 * HOUR));
  assert.ok(!/Fine blades/.test(H.callFor(b, 'vespar', 5, NOW + 10)!), 'a town cries only its own adverts');
  assert.equal(H.callFor(b, 'mynoc', 5, NOW + 7 * HOUR), null, 'lapsed adverts are not cried');
});

test('saved rows are read safely: bad rows dropped, text re-checked, expiry capped, lapsed swept, and the pack round-trips', () => {
  const b = H.create(); H.hire(b, { town: 'mynoc', who: 'a1', by: 'Ilse', text: "Fine blades at Halden's hall", hours: 6, now: NOW });
  const back = H.load(JSON.parse(JSON.stringify(H.pack(b))), TOWNS, NOW + 1000); assert.equal(back.ads.length, 1); assert.equal(back.seq, 1);
  const l = H.load({ seq: 'x', ads: [null, { id: 1, town: 'mynoc', at: NOW, exp: 9e15, text: 'A plain honest advert here', by: 'A', who: 'w', hours: 1 }, { id: 2, town: 'nope', at: NOW, exp: NOW + 5, text: 'A plain honest advert here', by: 'A', who: 'w', hours: 1 },
    { id: 3, town: 'mynoc', at: NOW, exp: NOW + HOUR, text: 'fuck all of you in town', by: 'A', who: 'w', hours: 1 }, { id: 1, town: 'mynoc', at: NOW, exp: NOW + HOUR, text: 'A duplicate id advert here', by: 'A', who: 'w', hours: 1 },
    { id: 4, town: 'mynoc', at: NOW, exp: NOW + HOUR, text: 'An advert with a strange fee', by: 'A', who: 'w', hours: 3 }, { id: 5, town: 'mynoc', at: NOW - 5 * HOUR, exp: NOW - 4 * HOUR, text: 'An advert that has long lapsed', by: 'A', who: 'w', hours: 1 }] }, TOWNS, NOW);
  assert.equal(l.ads.length, 1); assert.equal(l.ads[0].exp, NOW + HOUR, 'an expiry past its length is cut'); assert.equal(H.load('junk', TOWNS, NOW).ads.length, 0);
});

test('protocol: the herald counter op is checked', () => {
  const ok = (p: object) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p })).ok;
  assert.ok(ok({ op: 'herald', at: 3, act: 'hire', text: 'Fine blades at my hall', hours: 6 })); assert.ok(ok({ op: 'herald', at: 3, act: 'cancel', id: 4 }));
  assert.ok(!ok({ op: 'herald', at: 3, act: 'hire', text: 'x', hours: 0 })); assert.ok(!ok({ op: 'herald', at: 3, act: 'hire', hours: 1 })); assert.ok(!ok({ op: 'herald', at: 3, act: 'hire', text: 'y'.repeat(301), hours: 1 }));
  assert.ok(!ok({ op: 'herald', at: 3, act: 'cancel' })); assert.ok(!ok({ op: 'herald', at: 3, act: 'cancel', id: 4, text: 'x' })); assert.ok(!ok({ op: 'herald', at: 3, act: 'hire', text: 'abcdefgh', hours: 1, qty: 2 }));
  assert.ok(!ok({ op: 'buy', at: 3, itemDef: 'dagger', text: 'abcdefgh' }), 'text is for herald only'); assert.ok(!ok({ op: 'open', at: 3, id: 2 }));
});

/* ---------- online ---------- */
function hero() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const ledger = new Ledger(() => NOON); w.ledger = ledger; w.placeKeepers('realm'); w.openRealm('realm'); return { w, out, ledger };
}
const join = (w: World, name: string, x: number, y: number, acct: string) => { const ch = hero(); const a = w.add({ characterId: name, accountId: acct, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor; a.s.x = x; a.s.y = y; a.viewing = true; return a; };
const bankIn = (town: string) => ECO.posts.find(p => p.kind === 'bank' && p.role === 'banker' && p.town === town)!;
function atBank(w: World, name: string, town: string, acct: string) {
  const post = bankIn(town), k = [...w.keepers.values()].find(x => x.post.key === post.key)!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  return { a: join(w, name, p.x, p.y, acct), k };
}
const last = (out: [Actor, string, any][], who: string, k: string) => { for (let i = out.length - 1; i >= 0; i--) if (out[i][0].characterId === who && out[i][1] === 'counter') return out[i][2]; return null; };
const gold = (a: Actor) => ({ pack: SF.count(a.ch.pack, 'gold'), bank: SF.count(a.ch.bank, 'gold') });
const give = (a: Actor, pack: number, bank: number) => { for (const [bag, n] of [[a.ch.pack, pack], [a.ch.bank, bank]] as const) { SF.removeQty(bag, 'gold', SF.count(bag, 'gold')); if (n) bag.items.push(SF.newItem('gold', n)); } };

test('online: the bank carries the herald view; hiring takes the fee (bank first), journals a sink, refuses rudeness and murderers; call-off is free', () => {
  const { w, out, ledger } = world(); const { a, k } = atBank(w, 'Ann', 'mynoc', 'acc-ann'); give(a, 100, 30);
  assert.equal(w.counter('Ann', { op: 'open', at: k.nid }), null); const v0 = last(out, 'Ann', 'counter'); assert.ok(v0.herald, 'a herald view at a bank with a crier'); assert.equal(v0.herald.town, 'mynoc'); assert.equal(v0.herald.fees[6], 225); assert.deepEqual(v0.herald.mine, []);
  assert.match(w.counter('Ann', { op: 'herald', at: k.nid, act: 'hire', text: 'fuck this town and its people', hours: 1 })!, /will not cry/); assert.deepEqual(gold(a), { pack: 100, bank: 30 }, 'a refusal leaves the gold');
  assert.match(w.counter('Ann', { op: 'herald', at: k.nid, act: 'hire', text: "Fine blades at Halden's hall", hours: 6 })!, /225 gold/); assert.deepEqual(gold(a), { pack: 100, bank: 30 });
  ledger.takeCharacter('Ann'); assert.equal(w.counter('Ann', { op: 'herald', at: k.nid, act: 'hire', text: "Fine  blades at “Halden's” hall", hours: 1 }), null);
  assert.deepEqual(gold(a), { pack: 80, bank: 0 }, 'bank gold first (30), then the pack (20)');
  const rows = ledger.takeCharacter('Ann'), row = rows.find(r => r.op === 'counter.herald')!; assert.ok(row, 'a journal row'); assert.equal(row.category, 'herald'); assert.equal(row.gold, -50);
  const v1 = last(out, 'Ann', 'counter'); assert.equal(v1.herald.mine.length, 1); assert.equal(v1.herald.mine[0].text, "Fine blades at 'Halden's' hall"); assert.equal(v1.herald.here, 1); assert.match(v1.say, /^"Paid,/); assert.ok(!JSON.stringify(v1).includes('acc-ann'));
  assert.match(w.counter('Ann', { op: 'herald', at: k.nid, act: 'hire', text: 'Another advert in the same town', hours: 1 })!, /already/);
  const b = atBank(w, 'Bob', 'mynoc', 'acc-bob'); give(b.a, 500, 0); (b.a as any).noto = 'murderer'; (w as any).notoOf = () => 'murderer';
  assert.match(w.counter('Bob', { op: 'herald', at: b.k.nid, act: 'hire', text: 'A murderer buys an advert here', hours: 1 })!, /murderer/); delete (w as any).notoOf; assert.deepEqual(gold(b.a), { pack: 500, bank: 0 });
  assert.match(w.counter('Bob', { op: 'herald', at: b.k.nid, act: 'cancel', id: w.gmHeralds('realm')[0].id })!, /not your/, 'only the author calls it off');
  assert.equal(w.counter('Ann', { op: 'herald', at: k.nid, act: 'cancel', id: w.gmHeralds('realm')[0].id }), null); assert.equal(w.gmHeralds('realm').length, 0); assert.deepEqual(gold(a), { pack: 80, bank: 0 }, 'no refund');
  const far = join(w, 'Far', 900, 900, 'acc-far'); give(far, 500, 0); assert.match(w.counter('Far', { op: 'herald', at: k.nid, act: 'hire', text: 'Hiring from far away here', hours: 1 })!, /no longer at the counter/);
});

test('online: the crier cries the advert, a restart keeps it, and a GM sees the author and takes it down', () => {
  const { w, out } = world(); const { a, k } = atBank(w, 'Ann', 'mynoc', 'acc-ann'); give(a, 800, 0);
  assert.equal(w.counter('Ann', { op: 'herald', at: k.nid, act: 'hire', text: "Fine blades at Halden's hall", hours: 24 }), null);
  const rl = w.folk.get('realm')!.roadlife!; assert.equal(rl.advert!('mynoc', 5, Date.now()), 'Hear ye! Ann bids me cry: "Fine blades at Halden\'s hall"'); assert.equal(rl.advert!('mynoc', 4, Date.now()), null); assert.equal(rl.advert!('vespar', 5, Date.now()), null);
  const sys = H.heraldSystem(() => w.heraldOf('realm'), () => ['mynoc'] as readonly string[]);
  assert.ok(w.heraldDue('Ann'), 'QA-018: the payer\'s write carries the advert'); assert.equal((sys.snapshot() as any).ads.length, 0, 'a world save leaves the unpaid-for advert out');
  assert.equal((sys.snapshot({ writer: 'Ann' } as any) as any).ads.length, 1, 'the payer\'s own write carries it'); w.heraldSaved('Ann'); assert.ok(!w.heraldDue('Ann'));
  const saved = JSON.parse(JSON.stringify({ version: 1, data: sys.snapshot() }));
  const w2 = world().w; H.heraldSystem(() => w2.heraldOf('realm'), () => ['mynoc'] as readonly string[]).restore!(saved, undefined as any); assert.equal(w2.gmHeralds('realm').length, 1, 'a restart keeps it');
  const g = w.gmHeralds('realm'); assert.equal(g.length, 1); assert.equal(g[0].account, 'acc-ann'); assert.equal(g[0].by, 'Ann');
  assert.equal(w.gmHeraldRemove('realm', 99), null); assert.equal(w.gmHeraldRemove('realm', g[0].id)!.by, 'Ann'); assert.equal(rl.advert!('mynoc', 5, Date.now()), null, 'taken down: not cried');
  void out; void goldOf;
});

test('QA-018: a pending advert is saved only with its payer\'s write; the pause is saved and restored (a call-off too, and rows from before)', () => {
  const b = H.create(); const ad = H.hire(b, { town: 'mynoc', who: 'acc1', by: 'Ilse', text: "Fine blades at Halden's hall", hours: 1, now: NOW, pending: 'ch1' });
  assert.ok(H.pendingFor(b, 'ch1')); assert.ok(!H.pendingFor(b, 'ch2'));
  assert.equal(H.pack(b, undefined, NOW).ads.length, 0, 'a world save: not yet'); assert.equal(H.pack(b, 'ch2', NOW).ads.length, 0, 'another character\'s write: not either');
  const mine = JSON.parse(JSON.stringify(H.pack(b, 'ch1', NOW))); assert.equal(mine.ads.length, 1); assert.ok(!('pending' in mine.ads[0]), 'a saved advert is never pending');
  assert.equal(H.settled(b, 'ch1'), 1); assert.equal(H.pack(b, undefined, NOW).ads.length, 1, 'settled: every save carries it');
  // a call-off, then a restart within the pause: still paused
  H.cancel(b, ad.id, 'acc1', false); const row = JSON.parse(JSON.stringify(H.pack(b, undefined, NOW + 60_000)));
  assert.deepEqual(row.gap, [['acc1', NOW]]); assert.equal(row.ads.length, 0);
  const back = H.load(row, TOWNS, NOW + 60_000), o = { town: 'vespar', towns: TOWNS, who: 'acc1', by: 'Ilse', text: 'Honest leather sold at the quay', hours: 1 };
  assert.match((H.hireCheck(back, Object.assign({ now: NOW + 60_000 }, o)) as any).reason, /min before the next advert/);
  assert.ok(H.hireCheck(back, Object.assign({ now: NOW + H.HERALD.gapMs }, o)).ok, 'and lifted when it has run');
  assert.equal(H.pack(back, undefined, NOW + H.HERALD.gapMs).gap.length, 0, 'a pause that has run is not saved');
  // a row from before QA-018 (no gap): the pause is at least each author's last advert still saved
  const old = H.load({ seq: 1, ads: [{ id: 1, town: 'mynoc', at: NOW, exp: NOW + HOUR, text: 'A plain honest advert here', by: 'A', who: 'acc2', hours: 1 }] }, TOWNS, NOW + 1000);
  assert.match((H.hireCheck(old, { town: 'vespar', towns: TOWNS, who: 'acc2', by: 'A', text: 'Another plain honest advert', hours: 1, now: NOW + 1000 }) as any).reason, /min before/);
  // bad pause entries are dropped
  assert.equal(H.load({ seq: 0, ads: [], gap: [null, ['x'], [7, NOW], ['ok', 'soon'], ['far', NOW + 9e9], ['ok2', NOW]] }, TOWNS, NOW + 1).gap.size, 1);
});

test('QA-018: adverts over the caps in a saved row were paid for: kept until they lapse, and the caps refuse any more', () => {
  const ads = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, town: 'mynoc', at: NOW - HOUR, exp: NOW + HOUR, text: 'A plain honest advert number ' + 'abcdefgh'[i], by: 'A', who: i < 5 ? 'acc1' : 'acc' + i, hours: 6 }));
  const b = H.load({ seq: 8, ads }, TOWNS, NOW); assert.equal(b.ads.length, 8, 'none silently dropped (six a town, three and one a town an account, were all exceeded)');
  for (const who of ['acc1', 'acc9']) assert.ok(!H.hireCheck(b, { town: 'mynoc', towns: TOWNS, who, by: 'A', text: 'Yet another honest advert', hours: 1, now: NOW }).ok, who);
  assert.match((H.hireCheck(b, { town: 'vespar', towns: TOWNS, who: 'acc1', by: 'A', text: 'Yet another honest advert', hours: 1, now: NOW }) as any).reason, /3 adverts out/);
  assert.equal(H.sweep(b, NOW + HOUR), 8, 'and they lapse as any other');
});
