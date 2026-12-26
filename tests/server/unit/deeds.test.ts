/* Deeds (docs/design/DEEDS.md): the list against the world it names, the counting and the titles (src/deeds.js), and who is credited
   online (server/src/world/deeds.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import WPL = require('../../../shared/wildplaces');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF, CR = SF.CREATION, D = SF.DEEDS;
const plain = (o: unknown) => JSON.parse(JSON.stringify(o));   // out of the rules' own context

test('the list names what is in the world, and says no place of a named foe', () => {
  assert.deepEqual(Object.keys(D.FOES).sort(), Object.keys((WPL as any).FOES).sort());
  for (const k of [...Object.keys(D.LORDS), ...Object.keys(D.CHAMPIONS), ...Object.keys(D.FOES)]) assert.ok((DATA as any).species[k], k + ' lives in the world');
  assert.deepEqual(Object.keys(D.CHAMPIONS).sort(), Object.keys((DATA as any).species).filter(k => k.startsWith('altar_')).sort());
  const ids = new Set(), titles = new Set();
  for (const d of D.LIST) {
    assert.ok(!ids.has(d.id), d.id); ids.add(d.id); assert.ok(D.GROUPS.some((g: string[]) => g[0] === d.group)); assert.ok(d.need >= 1 && d.how && d.n);
    if (d.title) { assert.ok(!titles.has(d.title) && d.title.length <= 24, d.title); titles.add(d.title); }
    if (Array.isArray(d.src)) assert.ok(d.need <= d.src.length, d.id + ' can be finished');
  }
  assert.ok(!ids.has(D.BETA) && !ids.has(D.NONE) && !titles.has('Beta Veteran'));
});

test('counts stop at the top, a deed is done once, and a damaged state is cleaned', () => {
  const st = D.fresh(); let got: string[] = [];
  for (let i = 0; i < 130; i++) got = got.concat(D.note(st, { type: 'slain', mon: 'skeleton', undead: true }, 1000 + i).got);
  assert.deepEqual(got, ['slay1', 'slay100', 'dead100']); assert.equal(st.m.undead, 100); assert.equal(st.m.slain, 130); assert.equal(st.d.slay100, 1099);
  assert.deepEqual(plain(D.note(st, { type: 'smelt', qty: 3 }, 1)), { moved: false, got: [] });
  assert.deepEqual(plain(D.note(st, { type: 'harvest', skill: 'mining', qty: 9e9 }, 1).got), ['ore500']); assert.equal(st.m.ore, 500);
  assert.deepEqual(plain(D.clean({ m: { slain: 1e9, ore: -4, nope: 3, fish: '7' }, d: { slay1: 5, liar: 'x', __proto__: 1 }, w: 'liar', x: 1 })), { m: { slain: 1000 }, d: { slay1: 5 } });
  for (const v of [null, 3, 'x', [], { m: 1, d: null }]) assert.deepEqual(plain(D.clean(v)), { m: {}, d: {} });
  const full = D.fresh(); for (const k in D.TOP) full.m[k] = D.TOP[k]; for (const d of D.LIST) full.d[d.id] = 1798000000;
  assert.ok(JSON.stringify(full).length < 4000, 'a character who has done everything fits the column with room to spare'); assert.deepEqual(plain(D.clean(full)), plain(full));
});

test('six lords, each their own deed and all of them one more', () => {
  const st = D.fresh(), got: string[] = []; for (const k of Object.keys(D.LORDS)) for (let i = 0; i < 2; i++) got.push(...D.note(st, { type: 'slain', mon: k }, 9).got);
  assert.deepEqual(got, ['slay1', 'bell', 'liar', 'hollow', 'gilt', 'sorrow', 'tithe', 'deep6']);
});

test('titles: only an earned one, before the craft title; the beta title stands until another is chosen', () => {
  const ch: any = { skills: { fencing: { v: 850 } }, honour: 'beta', deeds: D.fresh() }, craft = CR.craftTitle(ch);
  assert.equal(CR.title(ch), 'Beta Veteran, ' + craft);
  assert.match(D.wear(ch.deeds, 'liar', 'Beta Veteran'), /not earned/); assert.match(D.wear(ch.deeds, 'slay1', null), /not earned/); assert.match(D.wear(ch.deeds, 'toString', null), /not earned/);
  D.note(ch.deeds, { type: 'shared', mon: 'false_king' }, 9); assert.equal(CR.title(ch), 'Beta Veteran, ' + craft, 'never put on unasked');
  assert.equal(D.wear(ch.deeds, 'liar', 'Beta Veteran'), null); assert.equal(CR.title(ch), 'Crowncracker, ' + craft);
  assert.equal(D.wear(ch.deeds, 'none', null), null); assert.equal(CR.title(ch), craft);
  assert.match(D.wear(ch.deeds, 'beta', null), /not earned/); assert.equal(D.wear(ch.deeds, 'beta', 'Beta Veteran'), null); assert.equal(CR.title(ch), 'Beta Veteran, ' + craft);
  assert.equal(CR.title({ skills: ch.skills, cx: { deeds: { m: {}, d: { liar: 4 }, w: 'liar' } } }), 'Crowncracker, ' + craft, 'the offline page keeps it in cx');
});

test('what a character already shows', () => {
  const f = D.facts({ a: { v: 1000 }, b: { v: 1000 }, c: { v: 1000 }, d: { v: 650 } }, { COURT: { s: 'done' }, BW1: { s: 'done' }, BW2: { s: 'active' }, WL6T: { s: 'done' } }, { house: true });
  assert.deepEqual(plain(f), { s600: 4, s800: 3, s1000: 3, work: 2, ledger: 1, court: 1, house: 1, guild: 0 });
  const st = D.fresh(); assert.deepEqual(plain(D.sync(st, f, 1)), ['court', 'home', 'skill60', 'skill80', 'skill100', 'gm3', 'ledger']); assert.deepEqual(plain(D.sync(st, f, 1)), []);
  assert.equal(D.near(st, f, 3, true).length, 3);
});

test('protocol: view takes nothing, wear one short id', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'deed', p })).ok;
  assert.ok(ok({ op: 'view' })); assert.ok(ok({ op: 'wear', title: 'liar' }));
  for (const p of [{}, { op: 'view', title: 'liar' }, { op: 'wear' }, { op: 'wear', title: '' }, { op: 'wear', title: 5 }, { op: 'wear', title: 'x'.repeat(21) }, { op: 'done', id: 'liar' }, { op: 'wear', title: 'liar', n: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

/* ---------- online ---------- */
let n = 0;
function hero() {
  const v = R.validateCreation({ name: 'Edda', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } }), out: [Actor, string, any][] = [];
  w.setSink((a, t, p) => out.push([a, t, plain(p)])); w.openRealm('realm', false); return { w: w as any, out, p: (w as any).populations.get('realm') };
}
const at = COL.nearestStand(T.world, 470, 290, 12)!;
function join(w: any, id: string, dx = 0) {
  const q = COL.nearestStand(T.world, at.x + dx, at.y, 6)!, ch = hero(); ch.quests = {}; ch.deeds = D.clean({});
  const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: CR.title(ch), town: 'quay', equip: {} }, position: { x: q.x, y: q.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, hp: SF.maxHp(ch), mana: 10 }).actor;
  a.s.x = q.x; a.s.y = q.y; a.viewing = true; w.welcomeDeeds(id); return a;
}
function beast(p: any, type: string, a: any) { const c = p.practiceAt(p.spawners.find((v: any) => v.key.startsWith('tut:')).key.slice(4), a.s.x + 1, a.s.y, { owner: '', hp: 5, soft: [1, 1], name: 'x' }); assert.ok(c); c.practice = undefined; c.type = type; c.d = (DATA as any).species[type]; c.hp = 5; return c; }
const told = (out: any[], a: any) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'deeds').map(m => m[2]);

test('a lord counts for everyone who fought it and their party beside them; an ordinary creature for whoever brought it down', () => {
  const { w, out, p } = world(), a = join(w, 'Ana'), b = join(w, 'Bea', 2), c = join(w, 'Cid', 4), far = join(w, 'Far', 1), idle = join(w, 'Ida', 3);
  far.s.x += 200; const party = { id: 1, realmId: 'realm', leader: 'Bea', members: [{ id: 'Bea' }, { id: 'Cid' }, { id: 'Far' }] }; for (const m of party.members) w.partyBy.set(m.id, party);
  let m = beast(p, 'hare', a); p.hurt(m, 1, b); assert.ok(p.hurt(m, 50, a)); assert.equal(a.ch.deeds.m.slain, 1); assert.equal(b.ch.deeds.m.slain, undefined);
  assert.deepEqual(told(out, a).pop().got, ['slay1']);
  m = beast(p, 'false_king', a); p.hurt(m, 1, b); assert.ok(p.hurt(m, 50, a));
  assert.ok(a.ch.deeds.d.liar && b.ch.deeds.d.liar, 'both who struck it'); assert.ok(c.ch.deeds.d.liar, 'and the party member beside them'); assert.equal(b.ch.deeds.m.slain, undefined, 'one kill is one kill');
  assert.equal(far.ch.deeds.d.liar, undefined, 'a party member elsewhere has not done it'); assert.equal(idle.ch.deeds.d.liar, undefined, 'nor a bystander');
  assert.ok(a.dirty && c.dirty, 'saved with the next progress');
  /* the town guard's last blow does not rob whoever fought it */
  m = beast(p, 'np_brask', a); p.hurt(m, 1, b); assert.ok(p.hurt(m, 50, { nid: 999999, s: a.s, speed: 0, ghost: false })); assert.ok(b.ch.deeds.d.named1); assert.equal(a.ch.deeds.d.named1, undefined);
  /* a drill's creature and a Game Master event's count for nobody */
  m = beast(p, 'false_king', idle); m.practice = { key: 'x', owner: 'Ida' }; p.hurt(m, 50, idle); m = beast(p, 'false_king', idle); m.d = Object.assign({}, m.d, { gmEv: 7 }); p.hurt(m, 50, idle);
  assert.deepEqual(plain(idle.ch.deeds), { m: {}, d: {} });
});

test('the title worn is seen by others, refused when not earned, and hidden under a borrowed name', () => {
  const { w, out } = world(), a = join(w, 'Ana'), b = join(w, 'Bea', 2), craft = CR.craftTitle(a.ch); w.step(); w.step();
  assert.match(w.deed('Ana', { op: 'wear', title: 'liar' }), /not earned/); assert.equal(w.deed('Nobody', { op: 'view' }), 'Deeds are not kept here.');
  a.ch.deeds.m['b:false_king'] = 1; a.ch.deeds.d.liar = 9; out.length = 0;
  assert.equal(w.deed('Ana', { op: 'wear', title: 'liar' }), null); w.step(); w.step();
  assert.equal(w.playerPayload(a).title, 'Crowncracker, ' + craft); assert.equal(told(out, a).pop().st.w, 'liar');
  assert.ok(out.some(m => m[0] === b && m[1] === 'combat' && m[2].k === 'look' && m[2].t === a.nid && m[2].title === 'Crowncracker, ' + craft), 'told to whoever is in view');
  a.mg.disguise = { name: 'Someone Else', until: w.now + 60 }; assert.equal(w.playerPayload(a).title, craft, 'the title would give the wearer away'); a.mg.disguise = undefined;
  assert.equal(told(out, b).length, 0, 'nobody is told of another\'s deeds');
});

test('entering: what was done before deeds were kept is given once, quietly; later finds are announced', () => {
  const { w, out } = world(), a = join(w, 'Ana'); assert.deepEqual(plain(a.ch.deeds), { m: {}, d: {} });
  const v = join(w, 'Vet', 2); v.ch.deeds = D.clean({}); v.ch.skills.swordsmanship.v = 820; v.ch.quests = { COURT: { s: 'done', p: [1] } }; out.length = 0;
  w.welcomeDeeds('Vet'); let t = told(out, v); assert.equal(t.length, 1); assert.equal(t[0].old, 3); assert.equal(t[0].got, undefined); assert.equal(v.ch.deeds.d.skill80, 1);
  w.welcomeDeeds('Vet'); t = told(out, v); assert.equal(t[1].old, undefined, 'a reconnect says nothing');
  a.ch.skills.swordsmanship.v = 600; out.length = 0; for (let i = 0; i < 101; i++) w.step();
  t = told(out, a); assert.equal(t.length, 1); assert.deepEqual(t[0].got, ['skill60']); assert.ok(a.ch.deeds.d.skill60 > 1); assert.match(a.info.title, /^Journeyman/);
});
