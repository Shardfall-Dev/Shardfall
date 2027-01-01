/* Several players at once on the real server and PostgreSQL (bug hunt 2027-01-01): what each page knows of the others, and what becomes
   of a party, a trade and work under way when one of them loses the line or comes in on another device.
     · a party whose leader leaves while another member's place is only kept is led by somebody who is there, and a kept place ends with
       its character;
     · a character taken over by another connection (a second device, a reload) is as after a dropped line;
     · a page standing just beyond the view of someone it still draws hears of their death, clothes, name and empty body;
     · the guild tag goes with the face;
     · the owner hears that a pet healed by itself, and that its fight is over;
     · an animal two people are taming stands still until both are done. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const T = loadTerrain(path.join(__dirname, '..', '..')), REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
let srv: TestServer, W: any, at: { x: number; y: number };
interface P { c: Client; id: string; name: string; w: WsClient }
before(async () => { srv = await startServer(); W = srv.app.world; at = { x: 0, y: 0 }; const z = await player('Zed'); z.w.close();   // the realm is made when somebody is in it
  const s = W.actors.get(z.id).s, pop = W.populations.get(REALM), clear = (x: number, y: number) => { for (let dx = -3; dx <= 45; dx += 1.5) for (let dy = -3; dy <= 3; dy++) if (!COL.canStand(T.world, x + dx, y + dy) || pop.prot(x + dx, y + dy)) return false; return true; };
  for (let r = 10; r < 900; r += 6) for (let k = 0; k < 40; k++) { const t = k / 20 * Math.PI, x = s.x + Math.cos(t) * r, y = s.y + Math.sin(t) * r; if (clear(x, y)) { at = { x, y }; return; } }
  throw new Error('no open strip'); });
after(async () => { await srv?.close(); });
const as = (c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function enter(c: Client, id: string) { const { w } = await WsClient.open(srv, as(c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
async function player(tag: string, dx = 0, pets: object[] = []): Promise<P> {
  const s = await srv.app.sessions.create({ user: { id: 'sev-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const name = tag + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]), made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text); const id = made.json.character.id as string;
  await srv.db.query(`update game.accounts set greenhand_end = 'veteran' where id = (select account_id from game.characters where id = $1)`, [id]);
  await srv.db.query('update game.characters set pets = $2' + (at.x ? ', position = $3' : '') + ' where id = $1', [id, JSON.stringify(pets), ...(at.x ? [JSON.stringify({ map: REALM, town: 'quay', x: at.x + dx, y: at.y })] : [])]);
  return { c, id, name, w: await enter(c, id) };
}
const A = (p: P) => W.actors.get(p.id);
const heard = (p: P, from: number, pred: (x: any) => boolean) => p.w.msgs.slice(from).filter(m => m.type === 'combat' && pred(m.p)).map(m => m.p);
const until = async (f: () => unknown, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) return false; await sleep(25); } return true; };
const gone = (...l: P[]) => { for (const p of l) { p.w.close(); (srv.app.gateway as any).closeCharacter?.(p.id); } };
async function party(lead: P, ...l: P[]) { for (const p of l) { W.partyCds.delete(lead.id); assert.equal(W.party(lead.id, { op: 'invite', nid: A(p).nid }), null); assert.equal(W.party(p.id, { op: 'accept' }), null); } return W.partyOf(lead.id); }

test('a leader leaves while another place is only kept: someone who is there leads, and a kept place ends with its character', async () => {
  const a = await player('Ana'), b = await player('Bob', .6), c = await player('Cid', 1.2), d = await player('Dan', 1.8); assert.ok(await until(() => [b, c, d].every(p => A(a).known.has(A(p)))));
  const pt = await party(a, b, c, d); b.w.close(); assert.ok(await until(() => !A(b).viewing)); (srv.app.gateway as any).closeCharacter(b.id);
  assert.ok(pt.members.find((m: any) => m.id === b.id).away, 'the place is kept'); const n = c.w.msgs.length;
  assert.equal(W.party(a.id, { op: 'leave' }), null); assert.equal(pt.leader, c.id, 'not the one who is away');
  assert.ok(await until(() => heard(c, n, p => p.k === 'party' && p.leader === c.id && /now leads/.test(p.msg || '')).length));
  await srv.app.gateway.itemQueue; let r = await as(b.c).post(`/api/characters/${b.id}/delete`, { confirmName: b.name }); for (let i = 0; i < 20 && r.status !== 200; i++) { await sleep(100); r = await as(b.c).post(`/api/characters/${b.id}/delete`, { confirmName: b.name }); } assert.equal(r.status, 200, r.text);
  assert.deepEqual(pt.members.map((m: any) => m.id), [c.id, d.id], 'the deleted character holds no place'); gone(a, c, d);
});

test('another device takes the character over: the same ends as with a dropped line', async () => {
  const a = await player('Eve'), b = await player('Fay', .6); await until(() => A(a).known.has(A(b)) && A(b).known.has(A(a)));
  assert.equal(W.trade(a.id, { op: 'open', nid: A(b).nid }), null); const t = W.tradeBy.get(a.id), gold = A(a).ch.pack.items.find((i: any) => i.id === 'gold').qty;
  assert.equal(W.trade(a.id, { op: 'gold', id: t.id, gold: 50 }), null); await sleep(1700); assert.equal(W.trade(a.id, { op: 'accept', id: t.id, rev: t.rev }), null);
  A(a).craft = { stale: true } as any; const n = b.w.msgs.length, w2 = await enter(a.c, a.id); assert.ok(a.w.closed || await until(() => a.w.closed));
  assert.equal(W.tradeBy.get(a.id), undefined); assert.equal(W.tradeBy.get(b.id), undefined); assert.equal(A(a).craft, null);
  assert.ok(await until(() => b.w.msgs.slice(n).some(m => m.type === 'trade' && m.p.k === 'closed')), 'the other is told');
  assert.equal(A(a).ch.pack.items.find((i: any) => i.id === 'gold').qty, gold);
  w2.close(); gone(a, b);
});

test('a page just beyond the view still hears what becomes of someone it draws', async () => {
  const a = await player('Gus'), b = await player('Hal', 38); assert.ok(await until(() => A(b).known.has(A(a))));
  A(b).s.x = at.x + 42; W.place(A(b)); await sleep(200); assert.ok(A(b).known.has(A(a)), 'kept to 44 m'); const nid = A(a).nid, n = b.w.msgs.length;
  W.item(a.id, { op: 'unequip', slot: 'feet' }); assert.ok(await until(() => heard(b, n, p => p.k === 'look' && p.t === nid && p.equip).length), 'the clothes');
  W.damagePlayer(A(a), 9999, 'the test'); assert.ok(await until(() => heard(b, n, p => p.k === 'death' && p.t === nid).length), 'the death');
  const r = [...W.remains.values()].find((o: any) => o.owner === a.id) as any; assert.ok(r); A(b).s.x = at.x + 39; W.place(A(b)); assert.ok(await until(() => A(b).known.has(r))); A(b).s.x = at.x + 42; W.place(A(b)); await sleep(100);
  r.cont.items.length = 0; W.remainsChanged(r); assert.ok(await until(() => b.w.msgs.slice(n).some(m => m.type === 'remains' && m.p.nid === r.nid && m.p.full === false)), 'the empty body'); gone(a, b);
});

test('the guild tag goes with the face', async () => {
  const a = await player('Ida'), b = await player('Jon', .6), G = W.guildsOf(REALM); await until(() => A(b).known.has(A(a)));
  const g = G.found({ id: a.id, name: a.name }, 'Iron Oak', 'OAK', Date.now()); G.settled(a.id); W.guildRetag(a.id); const nid = A(a).nid, tags = (n: number) => heard(b, n, p => p.k === 'gtag' && p.t === nid);
  assert.ok(await until(() => tags(0).some(p => p.g === g.id))); let n = b.w.msgs.length;
  A(a).ch.pack.items.push(W.SF.newItem('disguise_kit', 1)); W.inventoryChanged(A(a), true); await srv.app.gateway.itemQueue; const kit = A(a).ch.pack.items.find((i: any) => i.id === 'disguise_kit');
  assert.equal(W.item(a.id, { op: 'disguise', item: kit.sid }), null); assert.ok(await until(() => tags(n).length)); assert.equal(tags(n).at(-1).g, undefined, 'changed with the look');
  await srv.app.gateway.itemQueue; n = b.w.msgs.length; assert.equal(W.item(a.id, { op: 'undisguise' }), null); assert.ok(await until(() => tags(n).some(p => p.g === g.id))); gone(a, b);
});

test('the owner hears that a pet healed by itself and that its fight is over', async () => {
  const a = await player('Kim', 0, [{ id: 'kimhorse', type: 'horse', hp: 20, order: 'follow', x: -1, y: -1, loyal: 10 }]); const pet = () => [...W.petLive.values()].find((c: any) => c.pet.owner === a.id) as any;
  assert.ok(await until(pet)); const c = pet(); assert.ok(await until(() => A(a).known.has(c))); const told = () => heard(a, 0, p => p.k === 'pet' && p.ph === 'now').flatMap(p => p.l).filter(r => r[0] === c.nid).at(-1);
  c.hp = 31; c.pet.order = 'guard'; assert.ok(await until(() => told() && told()[1] >= 31 && told()[2] === 'guard')); c.pet.order = 'follow'; assert.ok(await until(() => told()[2] === 'follow'));
  const n = a.w.msgs.length; c.hp = c.max; await sleep(2600); assert.ok(heard(a, n, p => p.k === 'pet' && p.ph === 'now').length <= 2, 'said when it changes, not every second'); gone(a);
});

test('an animal two people are taming stands still until both are done', async () => {
  const a = await player('Lea'), b = await player('Max', .6), pop = W.populations.get(REALM); const c = [...pop.creatures].find((x: any) => !x.pet && !x.dead && (x.type === 'hare' || x.type === 'deer')) as any; assert.ok(c);
  c.s.x = at.x + .3; c.s.y = at.y + 1; c.hidden = false; c.state = 'idle'; W.place(c); for (const p of [a, b]) A(p).ch.skills.animaltaming.v = 1000;
  assert.equal(W.pet(a.id, { op: 'tame', nid: c.nid }), null); assert.equal(W.pet(b.id, { op: 'tame', nid: c.nid }), null); const held = c.held; assert.ok(held > pop.now);
  A(a).s.x += 1; W.tameStep(A(a)); assert.equal(W.tames.has(a.id), false, 'the first walked off'); assert.equal(c.held, held, 'still under the second hand');
  A(b).s.x += 1; W.tameStep(A(b)); assert.equal(c.held, 0, 'free now'); gone(a, b);
});
