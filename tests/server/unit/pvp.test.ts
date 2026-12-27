/* The PvP law online (docs/design/PVP_LAW.md, server/src/world/law.ts, shared/law.js): characters fight characters, criminals,
   murder reports and counts, full loot with the loot-rights crime, the murderer's penalty, the law row through a logout. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import GH = require('../../../shared/greenhand');
import LAWC = require('../../../shared/law');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function person(strong = false) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  return { w, out };
}
/* open ground, not protected (a death there leaves a body) */
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && !pop.prot(x, y) && !pop.prot(x + 2, y)) return { x, y };
  throw new Error('no spot');
}
let uid = 0;
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number, ch = person(), extra: any = {}) {
  const id = extra.id || cid();
  return w.add(Object.assign({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }, extra)).actor;
}
function setup() {
  const env = world(), o = spot(env.w), a = join(env.w, 'Ann', o.x, o.y, person(true)), b = join(env.w, 'Bo', o.x + 1, o.y);
  env.w.step();
  return Object.assign(env, { a, b, o });
}
const law = (out: [Actor, string, any][], a: Actor, ph?: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && (!ph || m[2].ph === ph)).map(m => m[2]);
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
function fightTo(w: World, until: () => boolean, max = 4000) { for (let i = 0; i < max && !until(); i++) w.step(); }

test('protocol: law { op: report, id } is a client message; anything else is refused', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'law', p }));
  assert.ok(ok({ op: 'report', id: '11111111-1111-4111-8111-111111111111' }).ok);
  for (const p of [{ op: 'report' }, { op: 'pardon', id: '11111111-1111-4111-8111-111111111111' }, { op: 'report', id: 'bob' }, { op: 'report', id: '11111111-1111-4111-8111-111111111111', x: 1 }]) assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('attacking an innocent makes you a criminal; the victim is told and may fight back lawfully', () => {
  const { w, out, a, b } = setup();
  assert.equal(w.target(a.characterId, b.nid), null, 'another character can be chosen');
  fightTo(w, () => law(out, a, 'crime').length > 0, 200);
  assert.equal(a.noto, 'criminal', 'grey after the first swing');
  assert.ok(law(out, b, 'attacked').length, 'the victim hears who attacks it');
  assert.match(law(out, a, 'crime')[0].msg, /criminal for two minutes/);
  assert.equal(w.playerPayload(a).noto, 'c', 'the public face carries the grey');
  assert.equal(w.selfPayload(a).noto, 'c'); assert.ok((w.selfPayload(a) as any).cl > 100, 'and the seconds left');
  w.target(a.characterId, null);
  assert.equal(w.target(b.characterId, a.nid), null); fightTo(w, () => out.some(m => m[2] && m[2].k && ['hit', 'miss', 'parry'].includes(m[2].k) && m[2].a === b.nid), 200);
  w.step(); assert.equal(b.noto || 'innocent', 'innocent', 'fighting back (or fighting a criminal) is lawful');
});

test('a Greenhand neither harms another character nor can be harmed', () => {
  const env = world(), o = spot(env.w), a = join(env.w, 'Ann', o.x, o.y), b = join(env.w, 'Bo', o.x + 1, o.y, person(), { greenhand: GH.fresh() });
  env.w.step();
  assert.match(String(env.w.target(a.characterId, b.nid)), /Greenhand/);
  assert.match(String(env.w.target(b.characterId, a.nid)), /Greenhand/);
});

test('a murdered character reports its killer; five reports make a red, the penalty comes on being restored', () => {
  const { w, out, a, b } = setup();
  for (let k = 1; k <= 5; k++) {
    if (b.ghost) { skip(w, 15); assert.equal(w.resurrect(b.characterId, 'bound'), null); }
    skip(w, 130);   // Ann's criminal flag and the old aggression records run out: each fight is an innocent killing an innocent
    b.hp = 2; b.s.x = a.s.x + 1; b.s.y = a.s.y; w.step();
    assert.equal(w.target(a.characterId, b.nid), null);
    fightTo(w, () => b.ghost);
    assert.ok(b.ghost, 'killed ' + k);
    const rep = law(out, b, 'report').pop(); assert.ok(rep, 'the ghost may report'); assert.deepEqual(rep.list.map((o: any) => o.id), [a.characterId]);
    assert.equal(w.report(b.characterId, a.characterId), null);
    assert.match(String(w.report(b.characterId, a.characterId)), /no murder/, 'once per death');
    const c = w.lawOf('realm').counts(a.characterId, w.now); assert.equal(c.long, k, 'count ' + k);
    w.target(a.characterId, null); w.step();
  }
  assert.equal(a.noto, 'murderer', 'red at five long-term counts');
  assert.ok(law(out, a, 'red').length, 'told'); assert.equal(w.playerPayload(a).noto, 'm');
  /* Ann (red, five short-term counts) dies and is restored: the classic penalty */
  const str0 = a.ch.str, sw0 = a.ch.skills.swordsmanship.v;
  a.hp = 1; (w as any).damagePlayer(a, 5, 'a fall'); assert.ok(a.ghost);
  skip(w, 20); assert.equal(w.resurrect(a.characterId, 'bound'), null);
  assert.ok(a.ch.skills.swordsmanship.v < sw0 && a.ch.str < str0, 'skills and stats lost');
  assert.equal(a.ch.skills.swordsmanship.v, Math.floor(sw0 * (1 - LAWC.statLoss(5))));
  assert.ok(law(out, a, 'loss').length);
});

test('killing a criminal is no murder: nothing to report', () => {
  const { w, out, a, b } = setup();
  w.lawOf('realm').crime(b.characterId, w.now, 'theft'); w.step(); b.hp = 2;
  w.target(a.characterId, b.nid); fightTo(w, () => b.ghost); assert.ok(b.ghost);
  assert.equal(law(out, b, 'report').length, 0); assert.equal(a.noto || 'innocent', 'innocent');
});

test('full loot: anyone may take from a body; an innocent\'s in its first 90 s is a crime', () => {
  const { w, out, a, b } = setup();
  b.ch.pack.items.push(SF.newItem('gold', 50)); w.inventoryChanged(b, false);
  b.hp = 2; w.target(a.characterId, b.nid); fightTo(w, () => b.ghost); w.target(a.characterId, null);
  const body = [...w.remains.values()].find(r => r.owner === b.characterId); assert.ok(body, 'a body on open ground');
  const c = join(w, 'Cy', body!.s.x, body!.s.y); w.step();
  assert.equal(w.openRemains(c.characterId, body!.nid), null, 'another may look inside');
  const it = body!.cont.items.find((i: any) => i.id === 'gold'); assert.ok(it);
  assert.equal(w.item(c.characterId, { op: 'take', from: body!.nid, item: it.sid }), null, 'and take');
  w.step(); assert.equal(c.noto, 'criminal', 'looting an innocent\'s fresh body is a crime');
  assert.ok(law(out, c, 'crime').length && law(out, b, 'looted').length);
});

test('the law row goes out with the character and comes back with it; counts age only while in the world', () => {
  const { w, a } = setup();
  const L = w.lawOf('realm'); for (let i = 0; i < 5; i++) L.count(a.characterId, w.now, 'k' + i); L.crime(a.characterId, w.now);
  for (let i = 0; i < 10; i++) w.step(); assert.equal(a.noto, 'murderer');
  w.remove(a.characterId); const row = w.lawRow(a);
  assert.equal(row.counts.length, 5); assert.ok(row.flag > 100);
  assert.equal(L.notoriety(a.characterId, w.now), 'innocent', 'gone from the realm\'s law while away');
  skip(w, 10 * 3600);   // ten hours pass with the character away: nothing decays
  const back = join(w, 'Ann', a.s.x, a.s.y, a.ch, { id: a.characterId, law: JSON.parse(JSON.stringify(row)) });
  assert.equal(back.noto, 'murderer', 'red again'); assert.equal(L.counts(a.characterId, w.now).short, 5, 'short-term counts kept');
  assert.deepEqual(LAWC.cleanState({ flag: 'x', counts: [1, -2, 'a', 1e9] }), { flag: 0, counts: [1] }, 'a damaged row is cleaned');
});

test('an arrow in flight strikes with the bow that loosed it, whatever the archer takes in hand meanwhile', () => {
  const { w, out, a, b, o } = setup(); const bow = SF.newItem('shortbow', 1), sword = a.ch.equip.weapon; a.ch.skills.archery.v = 1000;
  const x = [6, 5, 4, 3, 2].map(d => o.x + d).find(px => COL.canStand(T.world, px, o.y) && w.population('realm')!.los(o.x, o.y, px, o.y))!; assert.ok(x); b.s.x = x; b.s.y = o.y;
  SF.addItem(a.ch.pack, SF.newItem('arrow', 60)); const sc = JSON.stringify(sword), bc = JSON.stringify(bow); let hits = 0;
  for (let i = 0; i < 12; i++) {
    a.ch.equip.weapon = bow; a.s.x = o.x; a.s.y = o.y; b.s.x = x; b.s.y = o.y; b.hp = 90; out.length = 0; w.setWar(a.characterId, true); w.target(a.characterId, b.nid);
    fightTo(w, () => out.some(m => m[2] && m[2].k === 'shot'), 400); assert.ok(out.some(m => m[2] && m[2].k === 'shot'), 'loosed');
    a.ch.equip.weapon = sword; w.target(a.characterId, null); fightTo(w, () => out.some(m => m[2] && ['hit', 'miss', 'parry'].includes(m[2].k)), 60); if (out.some(m => m[2] && m[2].k === 'hit')) hits++;
  }
  assert.ok(hits > 3, hits + ' hits'); assert.equal(JSON.stringify(sword), sc, 'the sword struck nothing'); assert.notEqual(JSON.stringify(bow), bc, 'the bow wears');
});

test('a weapon taken up during recovery starts its own timer over; a ready swing carries over once the new weapon’s own delay has passed', () => {
  const { w, a } = setup(); const spear = SF.newItem('halberd', 1), dagger = SF.newItem('dagger', 1), sw = (a as any).sw; a.s.stam = a.ctx.stamMax;
  a.ch.equip.weapon = spear; w.step(); SF.swingSpend(sw, w.now); for (let i = 0; i < 10; i++) w.step(); assert.equal(sw.ready, false);
  a.ch.equip.weapon = dagger; w.step(); assert.equal(sw.ready, false); assert.equal(sw.t, w.now, 'the dagger waits its own full delay');
  fightTo(w, () => sw.ready, 200); assert.ok(sw.ready); a.ch.equip.weapon = spear; w.step(); assert.equal(sw.ready, false, 'not the slow one yet (owner, 2026-12-27)');
  fightTo(w, () => sw.ready, 200); assert.ok(sw.ready); a.ch.equip.weapon = dagger; w.step(); assert.ok(sw.ready); a.ch.equip.weapon = spear; w.step(); assert.ok(sw.ready, 'ready stays ready');
});
