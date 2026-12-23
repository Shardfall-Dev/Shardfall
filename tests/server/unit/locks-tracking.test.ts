/* UOR-1e, Tracking and lockboxes / keys online (server/src/world/tracking.ts, server/src/world/locks.ts, shared/locks.js; World.track /
   trackStep / lockCmd / boxStep), as src/game.js track / trackStart / trackFollow / trackUpdate, itemSkill lockup / unlock / arm,
   lockUse / untrapUse and TASKS.lock / TASKS.disarm. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import LOCKS = require('../../../shared/locks');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { stamp, allItems } from '../../../server/src/world/items';
import { attempt, planFor } from '../../../server/src/world/craft';
import { TRACK, creatureKind } from '../../../server/src/world/tracking';
import { springDamage } from '../../../server/src/world/locks';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function scholar() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 35, dex: 30, int: 15, skills: [['tracking', 40], ['lockpicking', 30], ['tinkering', 30]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(folk = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 }, ...(folk ? { townsfolk: FD } : {}) });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = scholar()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const lores = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'lore').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
function give(a: Actor, id: string, extra: object = {}) { const it = Object.assign(SF.newItem(id, 1), extra); SF.addItem(a.ch.pack, it); stamp(SF, allItems(a.ch)); return it; }
function scene(folk = false) {
  const { w, out } = world(folk); const o = openPatch(5); pop(w).clear();
  const a = join(w, 'Ilse', o.x + .5, o.y + .5); w.step();
  return { w, out, a, o };
}

const tracks = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'track').map(m => m[2]);
const lockMsgs = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'lock').map(m => m[2]);
const sure = (w: World) => { (w as any).crng = () => .01; };

test('protocol: track { op, kind | nid } and lock { op, item }', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  for (const kind of ['animals', 'monsters', 'people']) assert.ok(ok('track', { op: 'look', kind }), kind);
  assert.ok(ok('track', { op: 'follow', nid: 4 })); assert.ok(ok('track', { op: 'stop' }));
  for (const p of [{}, { op: 'look' }, { op: 'look', kind: 'ghosts' }, { op: 'follow' }, { op: 'follow', nid: 0 }, { op: 'stop', nid: 2 }, { op: 'look', kind: 'animals', nid: 3 }]) assert.equal(ok('track', p), false, JSON.stringify(p));
  const id = '00000000-0000-4000-8000-000000000001';
  for (const op of ['lock', 'unlock', 'pick', 'arm', 'untrap']) assert.ok(ok('lock', { op, item: id }), op);
  assert.ok(ok('lock', { op: 'stop' }));
  for (const p of [{ op: 'pick' }, { op: 'open', item: id }, { op: 'pick', item: 'x' }, { op: 'stop', item: id }]) assert.equal(ok('lock', p), false, JSON.stringify(p));
});

test('shared/locks.js: keys fit only their own lock; a keyless lock locks freely; house locks refuse picks', () => {
  let i = 0; const rng = () => (i++ * .137) % 1;
  const box: any = {}, kf = LOCKS.fit(box, 63.4, rng, 'lockbox');
  assert.equal(box.locked, true); assert.equal(box.lockLvl, 63); assert.ok(LOCKS.validKeyId(box.keyId)); assert.deepEqual(kf, { keyId: box.keyId, lbl: 'lockbox' });
  const key = { id: 'key', ...kf }, other = { id: 'key', keyId: LOCKS.newKeyId(() => .5), lbl: 'lockbox' };
  assert.ok(LOCKS.fits(key, box)); assert.equal(LOCKS.fits(other, box), false); assert.equal(LOCKS.fits({ id: 'lockpick', keyId: box.keyId }, box), false);
  assert.equal(LOCKS.unlockRefusal(box, [other]), 'You have no key that fits this lock.'); assert.equal(LOCKS.unlockRefusal(box, [key]), null);
  LOCKS.unlock(box); assert.equal(LOCKS.lockRefusal(box, []), 'You need its key to lock it.'); assert.equal(LOCKS.lockRefusal(box, [key]), null);
  const old: any = { locked: false }; assert.equal(LOCKS.lockRefusal(old, []), null); LOCKS.lock(old); assert.equal(old.lockLvl, 20);
  assert.equal(LOCKS.unlockRefusal(old, [key]), 'You have no key that fits this lock.');
  assert.equal(LOCKS.pickRefusal({ locked: true, nopick: true }), 'This lock cannot be picked.');
  LOCKS.picked(old, 'Bo', 12); assert.deepEqual([old.locked, old.picked], [false, { by: 'Bo', at: 12 }]);
  assert.equal(LOCKS.breaks(.29), true); assert.equal(LOCKS.breaks(.3), false);
  assert.equal(SF.itemName({ id: 'key', lbl: 'lockbox' }), 'Lockbox key'); assert.equal(SF.itemName({ id: 'key' }), 'Key');
  assert.ok(!SF.canStack(key, other));
});

test('a crafted lockbox comes with its own key, journaled with the box', () => {
  const ch = scholar(); ch.skills.tinkering = { v: 1000, lock: 'up' };
  for (const [id, q] of [['ironbar', 4], ['pine', 4], ['tongs', 1]] as [string, number][]) SF.addItem(ch.pack, SF.newItem(id, q));
  const p = planFor(SF, ch, { op: 'make', rid: 'lockbox' }); assert.equal(typeof p, 'object', String(p));
  const o = attempt(SF, ch, p as any, () => .01, 0, false); assert.ok(o.ok && o.success, o.why);
  const [box, key] = o.items!; assert.equal(box.id, 'lockbox'); assert.equal(key.id, 'key');
  assert.equal(box.locked, true); assert.equal(box.lockLvl, 100); assert.ok(LOCKS.fits(key, box)); assert.equal(key.lbl, 'lockbox');
  assert.ok(ch.pack.items.includes(key));
});

test('lockbox online: unlock with its key, lock again, pick with a lockpick (Forensic mark), stale and moving picks change nothing', () => {
  const { w, out, a } = scene(); sure(w); SF.removeQty(a.ch.pack, 'lockpick', SF.count(a.ch.pack, 'lockpick'));
  const box = give(a, 'lockbox'), kf = LOCKS.fit(box, 20, () => .3, 'lockbox'); const key = give(a, 'key', kf);
  assert.equal(w.lockCmd('Ilse', { op: 'pick', item: box.sid }), 'You need lockpicks.');
  assert.equal(w.lockCmd('Ilse', { op: 'unlock', item: box.sid }), null); assert.equal(box.locked, false);
  assert.equal(lockMsgs(out, a).pop().msg, LOCKS.LINES.unlocked);
  assert.equal(w.lockCmd('Ilse', { op: 'unlock', item: box.sid }), 'That is not locked.');
  assert.equal(w.lockCmd('Ilse', { op: 'pick', item: box.sid }), 'That box is not locked. Lock it first.');
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(key), 1);
  assert.equal(w.lockCmd('Ilse', { op: 'lock', item: box.sid }), 'You need its key to lock it.');
  SF.addItem(a.ch.pack, key); assert.equal(w.lockCmd('Ilse', { op: 'lock', item: box.sid }), null); assert.equal(box.locked, true);
  assert.equal(w.lockCmd('Ilse', { op: 'lock', item: key.sid }), 'That is not a lockbox.');
  give(a, 'lockpick'); setSkill(a, 'lockpicking', 100);
  assert.equal(w.lockCmd('Ilse', { op: 'pick', item: box.sid }), null);
  assert.equal(lockMsgs(out, a).pop().ph, 'begin');
  assert.equal(w.lockCmd('Ilse', { op: 'pick', item: box.sid }), null, 'the same pick again is no error');
  ticks(w, SF.LOCK_TIME + .2);
  const m = lockMsgs(out, a).pop(); assert.deepEqual([m.op, m.ok, m.msg], ['pick', true, LOCKS.LINES.yield]);
  assert.equal(box.locked, false); assert.equal(box.picked.by, 'Ilse');
  // moving ends a pick
  w.lockCmd('Ilse', { op: 'lock', item: box.sid }); w.lockCmd('Ilse', { op: 'pick', item: box.sid }); a.s.x += 1; ticks(w, .2);
  assert.deepEqual([lockMsgs(out, a).pop().ph, box.locked], ['stop', true]);
  // a stale completion: the key opened it meanwhile
  w.lockCmd('Ilse', { op: 'pick', item: box.sid }); w.lockCmd('Ilse', { op: 'unlock', item: box.sid }); ticks(w, SF.LOCK_TIME + .2);
  const st = lockMsgs(out, a).pop(); assert.deepEqual([st.ph, st.msg], ['stop', 'That box is not locked. Lock it first.']);
});

test('lockbox online: a failed pick breaks the lockpick three times in ten (journaled); a ghost cannot', () => {
  const { w, out, a } = scene();
  SF.removeQty(a.ch.pack, 'lockpick', SF.count(a.ch.pack, 'lockpick'));
  const box = give(a, 'lockbox', { locked: true, lockLvl: 100 }); give(a, 'lockpick'); setSkill(a, 'lockpicking', 0);
  (w as any).crng = () => .2;
  w.lockCmd('Ilse', { op: 'pick', item: box.sid }); ticks(w, SF.LOCK_TIME + .2);
  assert.equal(lockMsgs(out, a).pop().msg, LOCKS.LINES.broke); assert.equal(SF.count(a.ch.pack, 'lockpick'), 0); assert.equal(box.locked, true);
  a.ghost = true; assert.equal(w.lockCmd('Ilse', { op: 'pick', item: box.sid }), 'Ghosts cannot handle items.');
});

test('practice box online: arm, then Remove Trap needs 50 real skills, 10 s apart; a failure may spring it on the fingers', () => {
  const { w, out, a } = scene();
  const tb = give(a, 'trapbox', { power: 40 });
  assert.equal(w.lockCmd('Ilse', { op: 'untrap', item: tb.sid }), 'Remove Trap needs 50 real Lockpicking and 50 real Detecting Hidden.');
  setSkill(a, 'lockpicking', 60); setSkill(a, 'detectinghidden', 60);
  assert.equal(w.lockCmd('Ilse', { op: 'untrap', item: tb.sid }), 'That box is not armed. Arm it first.');
  assert.equal(w.lockCmd('Ilse', { op: 'arm', item: tb.sid }), null); assert.equal(tb.armed, true); assert.match(lockMsgs(out, a).pop().msg, /power 40/);
  assert.equal(w.lockCmd('Ilse', { op: 'lock', item: tb.sid }), 'That is not a lockbox.');
  setSkill(a, 'removetrap', 0); (w as any).crng = () => .1;
  const hp0 = a.hp;
  assert.equal(w.lockCmd('Ilse', { op: 'untrap', item: tb.sid }), null); ticks(w, 2.2);
  const m = lockMsgs(out, a).pop(); assert.deepEqual([m.ok, m.sprung, tb.armed], [false, true, false]);
  assert.equal(springDamage(tb), 4); assert.equal(a.hp, hp0 - 4);
  w.lockCmd('Ilse', { op: 'arm', item: tb.sid });
  assert.match(w.lockCmd('Ilse', { op: 'untrap', item: tb.sid })!, /^Remove Trap is not ready/);
  ticks(w, 10); setSkill(a, 'removetrap', 100); (w as any).crng = () => .01;
  assert.equal(w.lockCmd('Ilse', { op: 'untrap', item: tb.sid }), null); ticks(w, 2.2);
  assert.deepEqual([lockMsgs(out, a).pop().msg, tb.armed], ['You disarm the practice box.', false]);
});

test('Tracking: a check, then the nearest of a kind in range (never the hidden); 10 s apart', () => {
  const { w, out, a, o } = scene(); sure(w); setSkill(a, 'tracking', 100);
  const boar = pop(w).spawnAt(keyOf('boar'), o.x + 2.5, o.y + 2.5)!;
  assert.equal(creatureKind(boar), 'animals'); assert.equal(creatureKind({ type: 'orc', d: {} }), 'people'); assert.equal(creatureKind({ type: 'skeleton', d: {} }), 'monsters');
  assert.equal(creatureKind({ type: 'boar', d: { cls: 'animal' }, pet: {} }), null); assert.equal(creatureKind({ type: 'boar', d: { cls: 'animal' }, dead: true }), null);
  assert.equal(w.track('Ilse', { op: 'look', kind: 'animals' }), null);
  const l = tracks(out, a).pop(); assert.equal(l.ph, 'list'); assert.deepEqual(l.list.map((s: any) => s.nid), [boar.nid]); assert.equal(l.list[0].name, boar.d.n);
  assert.match(w.track('Ilse', { op: 'look', kind: 'people' })!, /^You must wait to track again/);
  ticks(w, TRACK.cd + .1); (boar as any).hidden = true;
  assert.equal(w.track('Ilse', { op: 'look', kind: 'animals' }), null); assert.ok(!tracks(out, a).pop().list.some((s: any) => s.nid === boar.nid), 'a hidden creature leaves no trail');
  (boar as any).hidden = false; ticks(w, TRACK.cd + .1);
  const b = join(w, 'Bo', o.x + 1.5, o.y + 1.5); w.step();
  const orc = pop(w).spawnAt(keyOf('orc'), o.x + 4.5, o.y + .5)!;
  assert.equal(w.track('Ilse', { op: 'look', kind: 'people' }), null); assert.deepEqual(tracks(out, a).pop().list.map((s: any) => s.nid).slice(0, 2), [b.nid, orc.nid]);
  pop(w).banish(orc); pop(w).clear(); ticks(w, TRACK.cd + .1); (w as any).crng = () => .99; setSkill(a, 'tracking', 0);
  assert.equal(w.track('Ilse', { op: 'look', kind: 'monsters' }), null); const f = tracks(out, a).pop(); assert.deepEqual([f.ok, f.msg], [false, 'You see no evidence of those in the area.']);
  assert.equal(w.track('Ilse', { op: 'look', kind: 'ghosts' }), 'Choose animals, monsters or people.');
});

test('Tracking: follow one of the last list; once a second the trail; it goes cold out of range, and only listed ones can be followed', () => {
  const { w, out, a, o } = scene(); sure(w); setSkill(a, 'tracking', 50);
  const boar = pop(w).spawnAt(keyOf('boar'), o.x + 3.5, o.y + .5)!;
  assert.equal(w.track('Ilse', { op: 'follow', nid: boar.nid }), 'Look for tracks first, then choose whose trail to follow.');
  w.track('Ilse', { op: 'look', kind: 'animals' });
  assert.equal(w.track('Ilse', { op: 'follow', nid: boar.nid }), null);
  const t0 = tracks(out, a).pop(); assert.deepEqual([t0.ph, t0.nid, t0.msg], ['trail', boar.nid, 'You find the trail of ' + boar.d.n + '.']);
  ticks(w, 1.1); const t1 = tracks(out, a).pop(); assert.equal(t1.ph, 'trail'); assert.ok(Math.abs(t1.x - boar.s.x) < 1);
  pop(w).banish(boar); ticks(w, 1.1);
  const c = tracks(out, a).pop(); assert.deepEqual([c.ph, c.msg], ['cold', 'The trail goes cold.']);
  w.track('Ilse', { op: 'stop' });
});

test('Tracking skill extends discovery range and hiding ends an active private trail', () => {
  const { w, a, o, out } = scene();
  const novice = join(w, 'Novice', a.s.x, a.s.y);
  const targetAt = COL.nearestStand(T.world, o.x + 36.5, o.y + .5, 4);
  assert.ok(targetAt);
  const target = join(w, 'Traveler', targetAt.x, targetAt.y);
  w.step();
  sure(w);
  setSkill(a, 'tracking', 100);
  setSkill(novice, 'tracking', 0);
  const distance = Math.hypot(target.s.x - a.s.x, target.s.y - a.s.y);
  assert.ok(distance > SF.SK.trackRange(0) && distance < SF.SK.trackRange(100));

  assert.equal(w.track(novice.characterId, { op: 'look', kind: 'people' }), null);
  const noviceList = tracks(out, novice).pop();
  assert.equal(noviceList.ok, true, 'the novice succeeds at the skill roll');
  assert.ok(!noviceList.list.some((entry: any) => entry.nid === target.nid));
  assert.equal(w.track(a.characterId, { op: 'look', kind: 'people' }), null);
  assert.ok(tracks(out, a).pop().list.some((entry: any) => entry.nid === target.nid));

  const start = out.length;
  assert.equal(w.track(a.characterId, { op: 'follow', nid: target.nid }), null);
  assert.equal(tracks(out, a).pop().ph, 'trail');
  assert.match(w.track(novice.characterId, { op: 'follow', nid: target.nid })!, /^Look for tracks first/);
  assert.deepEqual(tracks(out.slice(start), novice), []);
  assert.deepEqual(tracks(out.slice(start), target), []);

  target.hidden = true;
  const hiddenAt = out.length;
  ticks(w, 2.2);
  assert.deepEqual(tracks(out.slice(hiddenAt), a), [
    { k: 'track', ph: 'cold', nid: target.nid, msg: 'The trail goes cold.' }
  ]);
  assert.equal(w.track(a.characterId, { op: 'follow', nid: target.nid }), 'That trail is no longer there to follow.');
});
