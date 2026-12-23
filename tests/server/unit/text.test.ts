/* Text players write is made of whole characters, wherever it is typed, sent or stored (shared/protocol.js goodText, cleanJson;
   the cleaners of notices, books, adverts, speech, guilds, proclamations and pages), and a realm's save goes in by parts when
   the database refuses one row (server/src/world/living.ts saveApart). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import P = require('../../../shared/protocol');
import CHAT = require('../../../shared/chat');
import BN = require('../../../shared/banner');
import adapter = require('../../../shared/game-rules-adapter');
import { dbJson } from '../../../server/src/db/json';
import { clean as heraldClean } from '../../../server/src/world/herald';
import { cleanTitle, cleanCharter, cleanName, cleanAbbr } from '../../../server/src/world/guilds';
import { cleanText } from '../../../server/src/world/help';
import { cleanLine as gmLine } from '../../../server/src/gm/events';
import { loadTerrain } from '../../../server/src/world/terrain';
import { World } from '../../../server/src/world/world';
import { Living, OWN_ROW, type WorldSystem } from '../../../server/src/world/living';
import { MemoryWorldStore, type SaveRow } from '../../../server/src/world/store';
import { journalName, type Entry } from '../../../server/src/world/ledger';

const SF = adapter.load().SF, SMILE = '😀', HALVES = [SMILE[0], SMILE[1]];
const env = (type: string, p: object, o: object = {}) => JSON.stringify(Object.assign({ v: P.PROTOCOL_VERSION, type, p }, o));

test('a message is read only if all its text is whole characters', () => {
  assert.equal(P.parseClient(env('say', { t: 'well met ' + SMILE })).ok, true);
  assert.equal(P.parseClient(env('say', { t: 'well met ' + SMILE }).replace(SMILE, '\\ud83d\\ude00')).ok, true, 'an escaped pair is a whole character');
  assert.equal(P.parseClient(env('say', { t: 'a backslash: \\ud83d' })).ok, true, 'typed as plain letters');
  const id = '00000000-0000-4000-8000-000000000000';
  for (const h of HALVES) for (const [type, p] of [['say', { t: 'a' + h }], ['board', { op: 'post', at: 1, title: 'a' + h, text: 'b' }], ['board', { op: 'post', at: 1, title: 'a', text: 'b' + h }],
    ['item', { op: 'bookwrite', item: id, page: 0, text: h }], ['item', { op: 'booktitle', item: id, text: h }], ['guild', { op: 'charter', text: h }], ['guild', { op: 'title', id, title: h }],
    ['banner', { op: 'proclaim', text: h }], ['help', { op: 'page', cat: 'bug', text: 'something ' + h }], ['counter', { op: 'herald', at: 1, act: 'hire', text: h, hours: 1 }], ['resync', { ['k' + h]: 1 }]] as [string, object][]) {
    const r: any = P.parseClient(env(type, p, { id: 'q1' }));
    assert.equal(r.ok, false, type); assert.equal(r.code, 'bad_payload'); assert.equal(r.message, 'text must be whole characters', type); assert.equal(r.id, 'q1');
  }
  assert.equal(P.parseClient(env('say', { t: 'a\u0000b' })).ok, true, 'a NUL is left to the cleaners');
  assert.equal((P.parseClient(env('say', { t: 'hi' }, { id: HALVES[0] })) as any).ok, false);
  const deep = '['.repeat(7000) + '"\\ud83d"' + ']'.repeat(7000);
  assert.equal(P.parseClient('{"v":' + P.PROTOCOL_VERSION + ',"type":"say","p":{"t":' + deep + '}}').ok, false, 'however deep, never thrown');
});

test('what the page sends and the server stores: a cut emoji goes, everything else stays as written', () => {
  const v = { t: 'cut ' + SMILE[0], u: 'whole ' + SMILE, s: 'a \\ud83d typed, a "quote", a tab\t and a line\n', n: 'x\u0000y', list: [SMILE[1] + 'z'] };
  const want = { t: 'cut ', u: 'whole ' + SMILE, s: v.s, n: 'xy', list: ['z'] };
  assert.deepEqual(JSON.parse(dbJson(v)), want); assert.equal(P.goodText(JSON.parse(dbJson(v))), true); assert.equal(P.goodText(v), false);
  const whole = { t: 'żółć ' + SMILE + ' \\u0041 \u001f', n: 1, d: null }; assert.equal(dbJson(whole), JSON.stringify(whole), 'whole text is stored as it was');
  assert.equal(P.parseClient(P.cleanJson(env('say', { t: ('a'.repeat(99) + SMILE).slice(0, 100) }))).ok, true, 'a line the page cut inside an emoji is still sent');
});

test('every cleaner keeps whole characters, cuts between them, and leaves whole text alone', () => {
  const fields: [string, (s: string) => string][] = [['speech', s => CHAT.clean(s)], ['advert', heraldClean], ['guild title', cleanTitle], ['guild charter', cleanCharter], ['proclamation', s => BN.cleanLine(s)],
    ['page', s => cleanText(s, 400)], ['event line', s => gmLine(s, 120)], ['book page', s => SF.BOOK.clean(s, SF.BOOK.PAGE_CHARS)], ['book title', s => SF.BOOK.clean(s, SF.BOOK.TITLE, 1)]];
  for (const [n, clean] of fields) {
    for (const h of HALVES) assert.equal(P.goodText(clean('abc ' + h + ' def')), true, n);
    for (let i = 0; i < 420; i++) { const out = clean('a'.repeat(i) + SMILE.repeat(3)); assert.equal(P.goodText(out), true, n + ' cut at ' + i); }
    for (const s of ['Zażółć gęślą jaźń', 'Well met ' + SMILE, 'It\'s 5 o\'clock, sir.']) assert.equal(clean(s), s, n);
  }
  for (const h of HALVES) { assert.ok('why' in cleanName('Ab' + h) || P.goodText((cleanName('Ab' + h) as any).ok)); assert.ok('why' in cleanAbbr('A' + h) || P.goodText((cleanAbbr('A' + h) as any).ok)); }
});

/* a store that refuses any write holding one of these rows, as the database would */
class Picky extends MemoryWorldStore {
  refuse = new Set<string>(); code = '22P02'; calls: string[][] = []; seen: Entry[][] = [];
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number, journal: Entry[] = [], moment = true) {
    this.calls.push(rows.map(r => r.key)); this.seen.push(journal);
    if (rows.some(r => this.refuse.has(r.key))) throw Object.assign(new Error('refused'), { code: this.code });
    return super.save(realmId, epoch, rows, at, journal, moment);
  }
}
const T = loadTerrain(path.join(__dirname, '..', '..', '..'));
async function realm() {
  const clock = { ms: 1000 }, store = new Picky(), n: Record<string, number> = {}, w = new World(T, {}), logs: any[] = [];
  const sys = (key: string): WorldSystem => ({ key, version: 1, restore() {}, snapshot: () => ({ n: n[key] ?? 0 }) });
  const living = new Living(w, store, { now: () => clock.ms, log: (level, msg, extra) => logs.push([level, msg, extra]) });
  await living.boot(['r'], () => ['core', 'population', 'ground', 'market', 'boards', 'guilds', 'vendors'].map(sys));
  const saved = () => Object.fromEntries([...(store.rows.get('r') || new Map()).values()].map((r: any) => [r.key, r.data.n]));
  const bump = () => { for (const k of ['core', 'population', 'ground', 'market', 'boards', 'guilds', 'vendors']) n[k] = (n[k] ?? 0) + 1; };
  return { store, living, saved, bump, logs, clock };
}

test('a row the database refuses holds back only itself; goods and creatures stay together; it goes in once it can', async () => {
  const { store, living, saved, bump, logs, clock } = await realm(); bump(); await living.save();
  assert.deepEqual(store.calls, [['core', 'population', 'ground', 'market', 'boards', 'guilds', 'vendors']], 'one write when nothing is wrong');
  store.refuse.add('boards'); bump(); clock.ms = 2000; await living.save(); assert.equal(store.owners.get('r')!.savedAt, 2000);
  assert.deepEqual(saved(), { core: 2, population: 2, ground: 2, market: 2, boards: 1, guilds: 2, vendors: 2 });
  assert.deepEqual(store.calls[2], ['core'], 'the id counter first'); assert.equal(living.stats.saveErrors, 1); assert.equal(living.stats.saves, 1, 'not a full save');
  assert.ok(logs.some(l => l[0] === 'error' && l[2]?.systems?.join() === 'boards'), 'named in the log');
  store.refuse.clear(); await living.save(); assert.equal(saved().boards, 2, 'the held row went out with the next save');
  store.refuse.add('market'); bump(); clock.ms = 3000; await living.save(); assert.equal(store.owners.get('r')!.savedAt, 2000, 'the creatures still have the time since then to catch up on');
  assert.deepEqual(saved(), { core: 3, population: 2, ground: 2, market: 2, boards: 3, guilds: 3, vendors: 3 }, 'goods never come apart');
  store.refuse.clear(); await living.save(); assert.deepEqual(saved(), { core: 3, population: 3, ground: 3, market: 3, boards: 3, guilds: 3, vendors: 3 });
  store.refuse.add('core'); bump(); await living.save(); assert.equal(saved().population, 3, 'nothing goes in ahead of the id counter'); assert.equal(saved().boards, 3);
});

test('a database that does not answer is not asked again row by row', async () => {
  const { store, living, bump, saved } = await realm(); store.code = '57P01'; store.refuse.add('core'); bump(); await living.save();
  assert.equal(store.calls.length, 1); store.refuse.clear(); await living.save(); assert.equal(saved().guilds, 1);
  for (const k of ['core', 'population', 'ground', 'treasure', 'purses', 'market', 'merchant', 'raids', 'adventurers', 'resources']) assert.equal(OWN_ROW.has(k), false, k);
});

test('the journal rows of a refused part wait with it, and go in with it', async () => {
  const { store, living, bump } = await realm(); const put: [string, Entry[]][] = [], held = new Map<string, Entry[]>([['ground', [{ tx: 'g1' } as any]], ['vendors', [{ tx: 'v1' } as any]]]); let written = 0;
  const take = (k: string) => { const l = held.get(k) || []; held.delete(k); return l; };
  living.ledger = { takeGround: () => take('ground'), takeSys: (_r: string, k: string) => take(k), putBackGround: (_r: string, l: Entry[]) => { if (l.length) { put.push(['ground', l]); held.set('ground', l); } }, putBackSys: (_r: string, k: string, l: Entry[]) => { if (l.length) { put.push([k, l]); held.set(k, l); } }, written: (n: number) => { written += n; } } as any;
  store.refuse.add('ground'); bump(); await living.save();
  assert.deepEqual(put.map(x => x[0]), ['ground']); assert.deepEqual(store.journal.map(e => e.tx), ['v1']); assert.equal(written, 1);
  store.refuse.clear(); await living.save(); assert.deepEqual(store.journal.map(e => e.tx), ['v1', 'g1']); assert.equal(written, 2);
});

test('journal names are the ones the table takes', () => {
  const op = /^[a-z][a-z0-9_.]{0,39}$/;   // supabase/migrations/20261204190000_econ_journal.sql
  for (const [a, b] of [['item.drop', 'item.drop'], ['banner.trapGone', 'banner.trap_gone'], ['House Fall!', 'house__fall_'], ['', 'other'], ['x'.repeat(60), 'x'.repeat(40)]]) { assert.equal(journalName(a, 40), b); assert.match(journalName(a, 40), op); }
});

test('saving is behind after two saves in a row that were not whole, or too long without one, and well again after a whole one', async () => {
  const { store, living, bump, clock } = await realm(); bump(); await living.save(); assert.deepEqual(living.behind(), { sinceWholeMs: 0, notWhole: 0, late: [], behind: false });
  store.refuse.add('boards'); bump(); clock.ms += 60_000; await living.save();
  assert.deepEqual(living.behind(), { sinceWholeMs: 60_000, notWhole: 1, late: ['boards'], behind: false }, 'once is not an alarm');
  clock.ms += 60_000; await living.save(); assert.equal(living.behind().behind, true, 'nothing else changed: the one row is still out');
  store.refuse.clear(); await living.save(); assert.deepEqual(living.behind(), { sinceWholeMs: 0, notWhole: 0, late: [], behind: false });
  store.failSave = true; await living.save(); await living.save(); assert.equal(living.behind().behind, true, 'a database that is away, with nothing to write'); store.failSave = false; await living.save(); assert.equal(living.behind().behind, false);
  living.start(1e9); clock.ms += 200_000; assert.equal(living.behind().behind, true, 'a save that never ends'); living.stop();
});
