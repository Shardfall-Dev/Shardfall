/* The Stolen Letter (LT1) with several players at once, over real WebSockets and a real database (QA v0.356,
   docs/audits/2026-12-27-v0356-gameplay-edge-cases.md): four characters fight their thieves outside the North Gate at the same time, each end the
   errand its own way, and on the way meet a full pack, the bank, a death, a dropped line and a restart of the server.
   The test walks the characters (sets where they stand) and keeps them alive; every blow, take, deposit and ending is the
   server's own command. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import { startServer, creation, Client, WsClient, answered, sleep, ADMIN_DB, type TestServer } from './helpers';
import { loadTerrain } from '../../server/src/world/terrain';
import COL = require('../../shared/collision');

const T = loadTerrain(path.join(__dirname, '..', '..')), REALM = 'anniabreen', RT = '/api/realms/' + REALM + '/characters', HALE = 'Sergeant-at-arms Roderic Hale';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
type P = { name: string; c: Client; id: string; w: WsClient };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function join(srv: TestServer, c: Client, id: string) {
  const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); const hi = await w!.wait(m => m.type === 'welcome', 10_000); return { w: w!, hi };
}
async function player(srv: TestServer, tag: string): Promise<P> {
  const s = await srv.app.sessions.create({ user: { id: 'sl-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text); const id = made.json.character.id;
  await srv.db.query('update game.characters set quests = $2 where id = $1', [id, JSON.stringify({ RM1: { s: 'done', p: [1, 1, 1] }, RM2: { s: 'done', p: [1, 1] } })]);
  return { name: tag, c, id, w: (await join(srv, c, id)).w };
}
const until = async (what: string, f: () => boolean, tick?: () => void, ms = 60_000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) assert.fail('timed out: ' + what); tick?.(); await sleep(50); } };
const settle = async (s: TestServer) => { for (let i = 0; i < 3; i++) await (s.app.gateway as any).itemQueue; };

function tools(srv: TestServer) {
  const W: any = srv.app.world, SF = W.SF, spot = W.populations.get(REALM).B?.D?.practice?.find((x: any) => x.key === 'letter') || W.quests.D.practice.find((x: any) => x.key === 'letter');
  const act = (p: P) => W.actors.get(p.id), go = (p: P, x: number, y: number) => { const q = COL.nearestStand(T.world, x, y, 6)!, a = act(p); a.s.x = q.x; a.s.y = q.y; a.hp = SF.maxHp(a.ch); };
  const keeper = (n: string) => { const k: any = [...W.keepers.values()].find((o: any) => o.realmId === REALM && o.post.name.startsWith(n)); assert.ok(k, n); return k; };
  const at = (p: P, n: string) => { const k = keeper(n); go(p, k.s.x, k.s.y + 1.2); return k; };
  const quest = (p: P, n: string, what: string) => answered(p.w, 'counter', { op: 'quest', at: at(p, n).nid, quest: 'LT1', act: what });
  const keep = (p: P) => answered(p.w, 'counter', { op: 'quest', at: act(p).nid, quest: 'LT1', act: 'keep' });
  const n = (p: P, id: string) => SF.count(act(p).ch.pack, id), q = (p: P) => act(p).ch.quests.LT1 || {};
  const thief = (p: P) => [...W.populations.get(REALM).creatures].find((c: any) => c.practice && c.practice.key === 'letter' && c.practice.owner === p.id && !c.dead) as any;
  const body = (p: P) => [...W.remains.values()].filter((r: any) => r.kc === p.id && r.name === 'letter thief remains').pop() as any;
  /* p strikes the thief down with its own swings */
  const fell = async (p: P) => {
    await until('the thief for ' + p.name, () => !!thief(p), () => go(p, spot.x + 2, spot.y + 2), 120_000); const c = thief(p);
    p.w.send('war', { on: true }); await until(p.name + ' in the stance', () => act(p).war);
    p.w.send('target', { nid: c.nid });
    await until(p.name + ' puts the thief down', () => c.dead, () => { const a = act(p); a.hp = SF.maxHp(a.ch); if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > 1.1) go(p, c.s.x + .8, c.s.y); if (!a.armed && !c.dead) W.target(p.id, c.nid); }, 120_000);
    await until('his body', () => !!body(p)); return body(p);
  };
  const loot = (p: P, r: any) => { go(p, r.s.x, r.s.y + .6); return answered(p.w, 'item', { op: 'takeall', from: r.nid }); };
  return { W, SF, spot, act, go, keeper, at, quest, keep, n, q, thief, body, fell, loot };
}
const letters = async (srv: TestServer, p: P) => (await srv.db.query(`select container, id::text from game.items where character_id = $1 and item_def = 'royal_letter'`, [p.id])).rows as { container: string; id: string }[];
const saved = async (srv: TestServer, p: P) => (await srv.db.query('select quests from game.characters where id = $1', [p.id])).rows[0].quests.LT1;

test('four at once: returned, sold, kept and carried through a full pack, the bank, death, a dropped line and a restart; each ends once, and a second letter in store is set aside', async () => {
  const srv = await boot(), X = tools(srv), { W, SF } = X;
  const [ann, bea, cid, dan] = await Promise.all(['Ann', 'Bea', 'Cid', 'Dan'].map(n => player(srv, n))), all = [ann, bea, cid, dan];
  for (const p of all) assert.equal(await X.quest(p, HALE, 'accept'), null, p.name + ' takes the errand');
  /* a thief for each of them, all in one place and all put down at the same time; only the one whose he was is told where the letter lies */
  const bodies = new Map<P, any>(await Promise.all(all.map(async p => [p, await X.fell(p)] as [P, any]))); await sleep(400);
  assert.equal(new Set([...bodies.values()].map(r => r.nid)).size, 4, 'four bodies');
  for (const p of all) {
    const r = bodies.get(p); assert.equal(X.q(p).p[0], 1); assert.ok(r.cont.items.some((i: any) => i.id === 'royal_letter'), p.name + "'s letter lies there");
    for (const o of all) { const told = o.w.msgs.filter(m => (m.type === 'actor.enter' || m.type === 'remains') && m.p.nid === r.nid && m.p.letter); assert.equal(told.length > 0, o === p, `${o.name} told of ${p.name}'s body`); }
  }
  /* they all reach for their bodies together */
  assert.deepEqual(await Promise.all([ann, bea, cid].map(p => X.loot(p, bodies.get(p)))), [null, null, null]);
  for (const p of [ann, bea, cid]) assert.equal(X.n(p, 'royal_letter'), 1, p.name);

  /* Dan's pack is full: the letter stays on the body until there is room */
  const d = X.act(dan), junk = SF.newItem('ore', 1), cap = SF.EQ.capFor(d.ch);
  while (SF.addItem(d.ch.pack, SF.newItem(junk.id, 50), cap).ok); while (SF.addItem(d.ch.pack, SF.newItem(junk.id, 1), cap).ok); W.inventoryChanged(d, true);
  const full = await X.loot(dan, bodies.get(dan)); assert.ok(full, 'a full pack takes nothing'); 
  if (!X.n(dan, 'royal_letter')) { assert.ok(bodies.get(dan).cont.items.some((i: any) => i.id === 'royal_letter')); d.ch.pack.items = d.ch.pack.items.filter((i: any) => i.id !== junk.id); W.inventoryChanged(d, true); await settle(srv); const again = await X.loot(dan, bodies.get(dan)); assert.equal(X.n(dan, 'royal_letter'), 1, String(again)); }

  /* the three endings at the same time, each asked twice */
  const g0 = new Map(all.map(p => [p, X.n(p, 'gold')]));
  const hale = X.at(ann, HALE), nell = X.at(bea, 'Nell Cutter'), twice = (p: P, m: object) => Promise.all([answered(p.w, 'counter', m), answered(p.w, 'counter', m)]);
  const ends = await Promise.all([twice(ann, { op: 'quest', at: hale.nid, quest: 'LT1', act: 'claim' }), twice(bea, { op: 'quest', at: nell.nid, quest: 'LT1', act: 'sell' }), twice(cid, { op: 'quest', at: X.act(cid).nid, quest: 'LT1', act: 'keep' })]);
  for (const e of ends) assert.equal(e.filter(x => x === null).length, 1, 'once: ' + JSON.stringify(ends));
  assert.deepEqual([ann, bea, cid].map(p => X.n(p, 'gold') - g0.get(p)!), [35, 50, 0]); assert.equal(X.n(cid, 'royal_letter_open'), 1);
  for (const p of [ann, bea, cid]) { assert.equal(X.n(p, 'royal_letter'), 0); assert.equal(X.q(p).s, 'done'); assert.ok(await X.quest(p, HALE, 'more'), p.name + ' gets no other'); assert.ok(await X.quest(p, 'Nell Cutter', 'sell')); assert.ok(await X.keep(p)); }
  await settle(srv); assert.deepEqual([(await saved(srv, ann)).end, (await saved(srv, bea)).end, (await saved(srv, cid)).end], [undefined, 'sell', 'keep']);

  /* Dan tries the bank, then dies, then his line drops */
  const bank = X.at(dan, 'Aldous Penwright'), L = () => X.act(dan).ch.pack.items.find((i: any) => i.id === 'royal_letter');
  assert.match(String(await answered(dan.w, 'counter', { op: 'deposit', at: bank.nid, item: L().sid })), /stays with you/); assert.match(String(await X.quest(dan, HALE, 'more')), /nothing more/);
  X.act(dan).gh = { s: 0, end: 'veteran' }; X.go(dan, X.spot.x, X.spot.y); W.die(X.act(dan), 'a wolf'); assert.ok(X.act(dan).ghost); assert.equal(X.n(dan, 'royal_letter'), 1, 'the dead keep it'); await settle(srv);
  dan.w.close(); await sleep(300); const back = await join(srv, dan.c, dan.id); dan.w = back.w; assert.ok(X.act(dan).ghost, 'still a ghost after the line dropped'); assert.equal(X.n(dan, 'royal_letter'), 1);
  assert.equal(back.hi.p.character.items.filter((i: any) => i.itemDef === 'royal_letter').length, 1, 'and the page is told of it');
  assert.ok(await X.keep(dan), 'a ghost breaks no seal');

  /* the server restarts; while it is down the store holds what v0.356 could make: a banked letter besides the one in the pack, and one with a character whose errand is over */
  await settle(srv); for (const p of all) p.w.close(); await srv.app.living?.save?.(); await settle(srv); await srv.close(); open.splice(open.indexOf(srv), 1);
  const two = await boot(srv.dbUrl), Y = tools(two), put = (p: P) => two.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'bank', null, 90, 'royal_letter', 1, '{}')`, [p.id]);
  assert.equal((await letters(two, dan)).length, 1); await two.db.query('update game.characters set ghost = false where id = $1', [dan.id]); await put(dan); await put(bea);
  for (const p of all) p.w = (await join(two, p.c, p.id)).w;
  const left = await letters(two, dan); assert.deepEqual(left.map(r => r.container), ['pack'], 'the one in the pack stays'); assert.deepEqual(await letters(two, bea), []);
  const aside = (await two.db.query(`select character_id::text as c, reason from game.item_quarantine where item_def = 'royal_letter'`)).rows; assert.deepEqual(aside.map((r: any) => r.c).sort(), [bea.id, dan.id].sort()); for (const r of aside) assert.equal(r.reason, 'spare_quest_item');
  for (const p of [ann, bea, cid]) { assert.equal(Y.q(p).s, 'done'); assert.ok(await Y.quest(p, HALE, 'claim')); assert.ok(await Y.quest(p, HALE, 'accept')); }
  const g = Y.n(dan, 'gold'); assert.equal(await Y.quest(dan, HALE, 'claim'), null, 'Dan hands it over after all that'); assert.equal(Y.n(dan, 'gold') - g, 35); await settle(two);
  assert.deepEqual(await letters(two, dan), []); assert.equal((await saved(two, dan)).s, 'done');
  for (const p of all) p.w.close();
});
