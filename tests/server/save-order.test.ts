/* Save ordering and durable progression (SF-QA-018, SF-QA-023) over the real gateway and PostgreSQL.
   018: a character that leaves the world (switching to another character of the account, grace running out, a kick) is saved
   through the write queue; a hello for that character must not read the database before that save is in, and a save that
   failed must be retried even though the character is no longer in the world (also at shutdown).
   023: a paid lesson's gold (game.items) and skill (game.characters.skills) are written in one transaction, so a crash or a
   failed write never keeps the payment without the lesson or the reverse, and retrying charges once.
   Delays are a real table lock held by another connection; failures are a real trigger raising inside the server's write. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
let srv: TestServer;
before(async () => {
  srv = await startServer({}, { keep: true });
  await srv.db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await srv.db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await srv.db.query(`create or replace function public.sf_fail_chars() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'characters' and id = new.id) then raise exception 'injected characters write failure'; end if; return new; end $$`);
  await srv.db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
  await srv.db.query(`create trigger sf_fail_chars before update on game.characters for each row execute function public.sf_fail_chars()`);
});
after(async () => {
  if (!srv) return; await srv.close();
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${srv.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end();
});

const RT = '/api/realms/anniabreen/characters';
const GUS = 'Gus, provisioner';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function makeChar(c: Client, tag: string) {
  const ch = (await c.post(RT, creation(uniq(tag)))).json.character; const s = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: s.x, y: s.y })]);
  return ch;
}
async function join(c: Client, id: string) { const { w } = await WsClient.open(srv, c); assert.ok(w); w!.send('hello', { characterId: id }); return w!; }
const welcomed = (w: WsClient) => w.wait(m => m.type === 'welcome', 8000);
const units = async (id: string, def: string) => Number((await srv.db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = 'pack'`, [id, def])).rows[0].n);
const skillDb = async (id: string, k: string) => { const s = (await srv.db.query('select skills from game.characters where id = $1', [id])).rows[0].skills; return s[k] ? s[k].v : 0; };
const live = (w: WsClient, def: string) => { const inv = [...w.msgs].reverse().find(m => m.type === 'inv'); return inv ? inv.p.pack.filter((i: any) => i.itemDef === def).reduce((n: number, i: any) => n + i.qty, 0) : -1; };
async function cmd(w: WsClient, p: any) { const id = w.send('counter', p); await sleep(250); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
const gusIn = (w: WsClient) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === GUS, 5000);
const failWrites = (tbl: 'items' | 'characters', id: string) => srv.db.query('insert into public.sf_fail (tbl, id) values ($1, $2)', [tbl, id]);
const healWrites = () => srv.db.query('delete from public.sf_fail');
/* hold an EXCLUSIVE lock on game.items from another connection: reads go on, every item write waits (a slow database) */
async function slowItems() {
  const c = new pg.Client({ connectionString: srv.dbUrl }); await c.connect(); await c.query('begin'); await c.query('lock table game.items in exclusive mode');
  return async () => { await c.query('commit'); await c.end(); };
}

test('SF-QA-018: switching A to B to A while A’s save is still waiting never brings A back from older rows', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Ann'), B = await makeChar(u.c, 'Bea');
  let wa = await join(u.c, A.id); await welcomed(wa); const gus = await gusIn(wa);
  const g0 = await units(A.id, 'gold'), b0 = await units(A.id, 'bandage');
  const release = await slowItems();
  assert.equal(await cmd(wa, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 5 }), null);   // live: +5; the write waits on the lock
  const wb = await join(u.c, B.id); await welcomed(wb);                                            // A leaves the world (another character)
  await wa.waitClose();
  wa = await join(u.c, A.id);                                                                     // straight back to A
  await sleep(600); await release();
  const welcome = await welcomed(wa);
  const snap = welcome.p.character.items.filter((i: any) => i.itemDef === 'bandage').reduce((n: number, i: any) => n + i.qty, 0);
  assert.equal(snap, b0 + 5, 'A’s welcome is read after A’s save, not from the rows before it');
  await wa.wait(m => m.type === 'inv'); assert.equal(live(wa, 'bandage'), b0 + 5, 'the new A starts with the bandages it bought');
  const g2 = await gusIn(wa); assert.equal(await cmd(wa, { op: 'buy', at: g2.p.nid, itemDef: 'bandage', qty: 1 }), null); await sleep(300);
  assert.equal(await units(A.id, 'bandage'), b0 + 6, 'nothing rolled back: 5 + 1 bandages');
  assert.equal(await units(A.id, 'gold'), g0 - SF.PRICES.bandage * 6, 'and exactly 6 were paid for');
  wa.close(); wb.close(); await sleep(300);
});

test('SF-QA-018: when the reconnect grace runs out during a slow save, the next hello waits for that save', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Gra');
  let wa = await join(u.c, A.id); await welcomed(wa); const gus = await gusIn(wa);
  const b0 = await units(A.id, 'bandage');
  const release = await slowItems();
  assert.equal(await cmd(wa, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 }), null);
  wa.close(); await sleep(10_600);                                                                // grace over: A leaves the world, its save queued
  wa = await join(u.c, A.id); await sleep(400); await release();
  const welcome = await welcomed(wa);
  assert.equal(welcome.p.character.items.filter((i: any) => i.itemDef === 'bandage').reduce((n: number, i: any) => n + i.qty, 0), b0 + 3);
  wa.close(); await sleep(300); srv.app.gateway.gmKick(A.id); await sleep(400);
  assert.equal(await units(A.id, 'bandage'), b0 + 3, 'no rollback after the new actor is saved');
});

test('SF-QA-018: a failed save of a character that already left is retried; a hello in between is refused, never served stale rows', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Fay');
  let wa = await join(u.c, A.id); await welcomed(wa); const gus = await gusIn(wa);
  const g0 = await units(A.id, 'gold'), b0 = await units(A.id, 'bandage');
  await failWrites('items', A.id);
  assert.equal(await cmd(wa, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 4 }), null); await sleep(300);
  assert.equal(await units(A.id, 'bandage'), b0, 'the injected failure kept the write out');
  srv.app.gateway.gmKick(A.id); await sleep(400);                                                  // A leaves the world; its save fails again
  wa = await join(u.c, A.id);
  const refused = await wa.wait(m => m.type === 'welcome' || m.type === 'error', 5000);
  assert.equal(refused.type, 'error', 'no welcome built from rows older than A’s last state'); assert.equal(refused.p.code, 'try_later');
  wa.close(); await sleep(200);
  await healWrites();
  wa = await join(u.c, A.id); const welcome = await welcomed(wa);                                // the hello retries A’s save first
  assert.equal(welcome.p.character.items.filter((i: any) => i.itemDef === 'bandage').reduce((n: number, i: any) => n + i.qty, 0), b0 + 4);
  assert.equal(await units(A.id, 'bandage'), b0 + 4); assert.equal(await units(A.id, 'gold'), g0 - SF.PRICES.bandage * 4);
  wa.close(); await sleep(300);
});

test('SF-QA-018: a failed save of a character that left is written at shutdown (restart keeps it)', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Res');
  const wa = await join(u.c, A.id); await welcomed(wa); const gus = await gusIn(wa);
  const b0 = await units(A.id, 'bandage');
  await failWrites('items', A.id);
  assert.equal(await cmd(wa, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 }), null);
  srv.app.gateway.gmKick(A.id); await sleep(400);
  assert.equal(await units(A.id, 'bandage'), b0);
  await healWrites();
  await srv.app.close();                                                                          // restart: shutdown saves what is still unsaved
  const next = await startServer({}, { dbUrl: srv.dbUrl, keep: true });
  srv = next;
  assert.equal(await units(A.id, 'bandage'), b0 + 2, 'the bandages survived the restart');
});

test('SF-QA-023: a paid lesson’s gold and skill reach the database together, and a failed write keeps neither', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Les');
  await srv.db.query(`update game.items set qty = 1000 where character_id = $1 and item_def = 'gold' and container = 'pack'`, [A.id]);
  let wa = await join(u.c, A.id); await welcomed(wa); const gus = await gusIn(wa);
  const g0 = await units(A.id, 'gold'), c0 = await skillDb(A.id, 'cooking'), m0 = await skillDb(A.id, 'camping');
  assert.ok(g0 >= 1000);
  const lesson = async (k: string) => { assert.equal(await cmd(wa, { op: 'train', at: gus.p.nid, skill: k }), null); await sleep(300);
    const g = [...wa.msgs].reverse().find(m => m.type === 'gain' && m.p.skill === k); assert.ok(g, 'the lesson in ' + k + ' was given'); return { price: g.p.lesson.price, to: g.p.value }; };
  // boundary 1: the lesson is written at once, gold and skill in the same transaction (no 30 s gap where only the gold is in)
  const l1 = await lesson('cooking'); assert.ok(l1.price > 0 && l1.to > c0);
  assert.equal(await units(A.id, 'gold'), g0 - l1.price, 'the payment is saved'); assert.equal(await skillDb(A.id, 'cooking'), l1.to, 'and so is the lesson, at the same time');
  // boundary 2: the characters write fails, so the items write of the same lesson is rolled back with it
  await failWrites('characters', A.id);
  const l2 = await lesson('camping'); assert.ok(l2.price > 0 && l2.to > m0);
  assert.equal(await units(A.id, 'gold'), g0 - l1.price, 'a failed lesson write keeps the gold'); assert.equal(await skillDb(A.id, 'camping'), m0, 'and the old skill');
  await healWrites();
  // boundary 3: the items write fails on the way out, so the skill is not written either
  await failWrites('items', A.id);
  srv.app.gateway.gmKick(A.id); await sleep(400);
  assert.equal(await units(A.id, 'gold'), g0 - l1.price); assert.equal(await skillDb(A.id, 'camping'), m0);
  await healWrites();
  wa = await join(u.c, A.id); await welcomed(wa);                                                // the retry writes both, once
  assert.equal(await units(A.id, 'gold'), g0 - l1.price - l2.price, 'paid once for the second lesson'); assert.equal(await skillDb(A.id, 'camping'), l2.to);
  srv.app.gateway.gmKick(A.id); await sleep(400);                                                 // saving again changes nothing
  assert.equal(await units(A.id, 'gold'), g0 - l1.price - l2.price); assert.equal(await skillDb(A.id, 'camping'), l2.to); assert.equal(await skillDb(A.id, 'cooking'), l1.to);
  wa.close(); await sleep(200);
});
