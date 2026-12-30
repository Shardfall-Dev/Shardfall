/* MP-08b, parties online (server/src/world/party.ts, World.party; docs/server/SOCIAL.md "Parties"): invite, accept, decline,
   leave, remove, the leader passing on, at most P.PARTY_MAX, members' health and place every 2 s, an ignored player's invitation
   going nowhere, leaving the world leaving the party, and "let my party loot me" lifting the looting crime between members. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { PARTY, LINES } from '../../../server/src/world/party';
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

const of = (out: [Actor, string, any][], a: Actor, k: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === k).map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor) => { const l = of(out, a, 'party'); return l[l.length - 1]; };
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
function form(w: World, lead: Actor, ...others: Actor[]) {
  for (const o of others) { skip(w, 3); assert.equal(w.party(lead.characterId, { op: 'invite', nid: o.nid }), null); assert.equal(w.party(o.characterId, { op: 'accept' }), null); }
  return w.partyOf(lead.characterId)!;
}

test('protocol: party { op } invite needs nid, remove needs a character id, loot needs on; the rest take nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'party', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'invite', nid: 3 }, { op: 'accept' }, { op: 'decline' }, { op: 'leave' }, { op: 'remove', id }, { op: 'loot', on: true }, { op: 'loot', on: false }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'invite' }, { op: 'invite', nid: 0 }, { op: 'invite', id }, { op: 'accept', nid: 3 }, { op: 'remove', id: 'bob' }, { op: 'loot' }, { op: 'loot', on: 1 }, { op: 'chat' }, { op: 'leave', x: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
  assert.ok(P.CLIENT.includes('party')); assert.equal(P.PARTY_MAX, 10);
});

test('an invitation accepted forms a party; both hear it; health and place follow every 2 s', () => {
  const { w, out, a, b } = setup();
  assert.equal(w.party(a.characterId, { op: 'invite', nid: b.nid }), null);
  const inv = of(out, b, 'pinvite')[0]; assert.ok(inv, 'the invited one is asked'); assert.equal(inv.from, a.nid); assert.equal(inv.name, 'Ann');
  assert.equal(w.partyOf(a.characterId), undefined, 'no party until someone accepts');
  assert.equal(w.party(b.characterId, { op: 'accept' }), null);
  const pt = w.partyOf(a.characterId)!; assert.ok(pt); assert.equal(w.partyOf(b.characterId), pt); assert.equal(pt.leader, a.characterId);
  for (const x of [a, b]) { const v = last(out, x); assert.equal(v.id, pt.id); assert.deepEqual(v.members.map((m: any) => m.name), ['Ann', 'Bo']); }
  out.length = 0; b.hp = Math.round(b.hp / 2); for (let i = 0; i < 45; i++) w.step();
  const st = of(out, a, 'pstat'); assert.ok(st.length, 'status reaches the members'); const row = st[st.length - 1].m.find((r: number[]) => r[0] === b.nid);
  assert.ok(row && row[1] > 0 && row[1] < 100 && Math.abs(row[2] - b.s.x) < .2 && row[4] === 0, JSON.stringify(row));
  assert.ok(!st[st.length - 1].m.some((r: number[]) => r[0] === a.nid), 'never yourself');
});

test('refusals: only the leader invites, nobody already in a party, nobody out of view, an answer only to an invitation', () => {
  const { w, a, b, o } = setup(); const c = join(w, 'Cy', o.x + 2, o.y); w.step();
  assert.equal(w.party(b.characterId, { op: 'accept' }), 'Nobody is inviting you to a party.');
  form(w, a, b);
  skip(w, 3); assert.equal(w.party(b.characterId, { op: 'invite', nid: c.nid }), 'Only the leader of your party can invite.');
  assert.equal(w.party(c.characterId, { op: 'invite', nid: b.nid }), 'They are already in a party.');
  assert.equal(w.party(a.characterId, { op: 'invite', nid: b.nid }), 'They are already in your party.');
  assert.equal(w.party(a.characterId, { op: 'invite', nid: a.nid }), 'Choose another player to invite.');
  const far = join(w, 'Dee', o.x + 200, o.y); w.step();
  assert.equal(w.party(a.characterId, { op: 'invite', nid: far.nid }), 'Choose another player to invite.');
  assert.equal(w.party(a.characterId, { op: 'invite', nid: c.nid }), null);
  assert.equal(w.party(a.characterId, { op: 'invite', nid: c.nid }), 'Wait a moment before you invite again.');
  skip(w, 31); w.step(); for (let i = 0; i < 41; i++) w.step();
  assert.equal(w.party(c.characterId, { op: 'accept' }), 'Nobody is inviting you to a party.', 'an invitation stands 30 s');
});

test('a party holds at most P.PARTY_MAX', () => {
  const { w, a, o } = setup(); const all: Actor[] = [];
  for (let i = 0; i < P.PARTY_MAX; i++) all.push(join(w, 'P' + i, o.x + (i % 3), o.y + 1 + Math.floor(i / 3) * .5)); w.step();
  form(w, a, ...all.slice(0, P.PARTY_MAX - 1)); assert.equal(w.partyOf(a.characterId)!.members.length, P.PARTY_MAX);
  skip(w, 3); assert.equal(w.party(a.characterId, { op: 'invite', nid: all[P.PARTY_MAX - 1].nid }), `Your party is full (${P.PARTY_MAX}).`);
});

test('decline tells the leader; an ignored player\'s invitation goes nowhere and nobody is told', () => {
  const { w, out, a, b } = setup();
  assert.equal(w.party(a.characterId, { op: 'invite', nid: b.nid }), null); assert.equal(w.party(b.characterId, { op: 'decline' }), null);
  assert.match(last(out, a).msg, /Bo declines/); assert.equal(w.partyOf(a.characterId), undefined);
  b.ignores = [{ id: a.characterId, name: 'Ann' }]; out.length = 0; skip(w, 3);
  assert.equal(w.party(a.characterId, { op: 'invite', nid: b.nid }), null, 'the leader sees nothing unusual');
  assert.equal(of(out, b, 'pinvite').length, 0); assert.equal(w.party(b.characterId, { op: 'accept' }), 'Nobody is inviting you to a party.');
});

test('leave, remove, the leader passing on; a party of one ends; leaving the world leaves the party', () => {
  const { w, out, a, b, o } = setup(); const c = join(w, 'Cy', o.x + 2, o.y), d = join(w, 'Dee', o.x + 2, o.y + 1); w.step();
  const pt = form(w, a, b, c, d);
  assert.equal(w.party(b.characterId, { op: 'remove', id: c.characterId }), 'Only the leader can remove a member.');
  assert.equal(w.party(a.characterId, { op: 'remove', id: d.characterId }), null); assert.equal(w.partyOf(d.characterId), undefined);
  assert.deepEqual(last(out, d).members, []); assert.match(last(out, b).msg, /Dee is removed/);
  assert.equal(w.party(a.characterId, { op: 'leave' }), null); assert.equal(pt.leader, b.characterId, 'the next member leads');
  assert.match(last(out, c).msg, /Bo now leads/);
  w.remove(c.characterId); assert.equal(w.partyOf(b.characterId), undefined, 'two became one: the party ends');
  assert.match(last(out, b).msg, /disbanded/); assert.equal(w.parties.size, 0);
});

test('"let my party loot me": a member takes from your fresh body without a crime; without it, it is a crime as before', () => {
  for (const allow of [true, false]) {
    const { w, out, a, b } = setup(); form(w, a, b);
    if (allow) { assert.equal(w.party(b.characterId, { op: 'loot', on: true }), null); assert.equal(last(out, a).members.find((m: any) => m.name === 'Bo').loot, true); }
    b.ch.pack.items.push(SF.newItem('gold', 50)); w.inventoryChanged(b, false);
    b.hp = 1; (w as any).damagePlayer(b, 5, 'a fall'); assert.ok(b.ghost); w.step();
    const body = [...w.remains.values()].find(r => r.owner === b.characterId); assert.ok(body, 'a body on open ground');
    a.s.x = body!.s.x; a.s.y = body!.s.y; w.step();
    const it = body!.cont.items.find((i: any) => i.id === 'gold'); assert.ok(it);
    assert.equal(w.item(a.characterId, { op: 'take', from: body!.nid, item: it.sid }), null); w.step();
    assert.equal(a.noto || 'innocent', allow ? 'innocent' : 'criminal');
  }
});
test('a page that has just connected is told the party it is still in, or that it has none', () => {
  const { w, out, a, b } = setup(); form(w, a, b); out.length = 0;
  w.sendParty(b.characterId); assert.deepEqual(last(out, b).members.map((m: any) => m.name).sort(), ['Ann', 'Bo']); assert.equal(last(out, a), undefined, 'only the one who came back is told');
  assert.equal(w.party(a.characterId, { op: 'leave' }), null); out.length = 0;
  w.sendParty(b.characterId); assert.ok(last(out, b)); assert.equal((last(out, b).members || []).length, 0, 'the party ended while the line was down');
});
test('the owner is told where their body lies, nobody else is, and it is gone once emptied', () => {
  const { w, out, a, b } = setup(), bodies = (x: Actor) => { const l = of(out, x, 'bodies'); return l.length ? l[l.length - 1].l : null; };
  w.sendBodies(b.characterId); assert.deepEqual(bodies(b), []);
  b.ch.pack.items.push(SF.newItem('gold', 50)); w.inventoryChanged(b, false);
  b.hp = 1; (w as any).damagePlayer(b, 5, 'a fall'); w.step(); w.sendBodies(b.characterId); w.sendBodies(a.characterId);
  const body = [...w.remains.values()].find(r => r.owner === b.characterId)!, [x, y, secs] = bodies(b)[0];
  assert.ok(Math.abs(x - body.s.x) < 0.1 && Math.abs(y - body.s.y) < 0.1 && secs > 60, 'the place and the time left'); assert.deepEqual(bodies(a), [], 'another player learns nothing');
  body.cont.items.length = 0; w.sendBodies(b.characterId); assert.deepEqual(bodies(b), [], 'nothing left to fetch');
});

/* 2026-12-30 (playtest docs/qa/2026-12-29-phone-pad-party.md): a Greenhand's body leaves the world 10 s after its line drops, and a reload
   longer than that ended the party. The place is kept PARTY.keepFor seconds from the drop. The gateway's order is played: detach, then
   remove, then a new add of the same character. */
const drop = (w: World, a: Actor, after: number) => { w.detach(a.characterId); skip(w, after); w.remove(a.characterId); };
const settle = (w: World) => { for (let i = 0; i < PARTY.statusEvery + 1; i++) w.step(); };
test('a lost line keeps the place in a party: the others are told, the leader still leads, and the one who returns is in it', () => {
  const { w, out, a, b, o } = setup(); const pt = form(w, a, b), id = a.characterId;
  assert.equal(w.party(id, { op: 'loot', on: true }), null); out.length = 0;
  drop(w, a, 10);
  assert.equal(w.partyOf(b.characterId), pt); assert.equal(w.partyOf(id), pt); assert.equal(pt.leader, id);
  const v = last(out, b), m = v.members.find((x: any) => x.id === id);
  assert.equal(v.msg, LINES.lost('Ann')); assert.equal(m.name, 'Ann'); assert.equal(m.nid, 0); assert.equal(m.away, true);
  assert.equal(w.partyLoot(id, b.characterId), false, 'no party looting of someone who is not in the world');
  settle(w); assert.equal(w.partyOf(id), pt, 'the party step leaves it alone');
  skip(w, 240); out.length = 0;
  const back = join(w, 'Ann', o.x, o.y, person(true), { id });
  assert.equal(last(out, b).msg, LINES.back('Ann')); const n = last(out, b).members.find((x: any) => x.id === id); assert.equal(n.nid, back.nid); assert.equal(n.away, undefined);
  w.sendParty(id); assert.equal(last(out, back).members.length, 2); assert.equal(last(out, back).leader, id);
  assert.equal(w.partyLoot(id, b.characterId), true, 'the loot switch is as it was left');
  skip(w, 400); settle(w); assert.equal(w.partyOf(id), pt, 'the old deadline is forgotten');
});
test('the kept place runs out five minutes after the line dropped, and an ended party is not waiting for anyone', () => {
  { const { w, out, a, b } = setup(); form(w, a, b); drop(w, b, 10); skip(w, PARTY.keepFor - 20); settle(w); assert.ok(w.partyOf(b.characterId));
    skip(w, 20); settle(w); assert.equal(w.partyOf(b.characterId), undefined); assert.equal(w.partyOf(a.characterId), undefined); assert.equal(w.parties.size, 0);
    assert.match(last(out, a).msg, /Bo leaves the party\..*disbanded/); }
  { const { w, a, b } = setup(); form(w, a, b); drop(w, a, 10); drop(w, b, 10); skip(w, PARTY.keepFor); settle(w); assert.equal(w.parties.size, 0, 'a party whose members are all gone does not stay'); }
  { const { w, a, b, o } = setup(); form(w, a, b); drop(w, b, 10); assert.equal(w.party(a.characterId, { op: 'remove', id: b.characterId }), null);
    const n = join(w, 'Bo', o.x + 1, o.y, person(), { id: b.characterId }); assert.equal(w.partyOf(n.characterId), undefined, 'a leader may remove the missing'); }
});
test('no place is kept for a body that stood its five minutes, nor for one who leaves on purpose after coming back', () => {
  { const { w, a, b } = setup(); form(w, a, b); drop(w, b, PARTY.keepFor - 1); assert.equal(w.partyOf(a.characterId), undefined); }
  { const { w, a, b, o } = setup(); form(w, a, b); w.detach(b.characterId); skip(w, 3); join(w, 'Bo', o.x + 1, o.y, person(), { id: b.characterId });   // back within the grace
    w.remove(b.characterId); assert.equal(w.partyOf(a.characterId), undefined, 'left on purpose: gone at once'); }
});
