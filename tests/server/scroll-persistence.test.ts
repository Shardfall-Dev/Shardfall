/* QA #492 (found in campaign D): spell scrolls are item kinds named scroll.NN (SF.ITEMS), and game.items.item_def only allowed
   ^[a-z0-9_]{1,40}$, so a character holding one could never be saved: "saving items failed", retried for ever, and everything else
   in that write (a purchase, a pickup, gold) stayed unsaved. Every registered item kind must be storable. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import adapter = require('../../shared/game-rules-adapter');
import P = require('../../shared/protocol');
import { ADMIN_DB, startServer, creation, Client, WsClient, sleep, type TestServer } from './helpers';

const RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});

test('every registered item kind passes the database\'s item_def check', async () => {
  const SF = adapter.load().SF; const srv = await startServer(); open.push(srv); dbName = srv.dbUrl.replace(/^.*\//, '');
  const ids = Object.keys(SF.ITEMS); assert.ok(ids.length > 300, 'the real registry: ' + ids.length);
  const def = (await srv.db.query(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 'items_item_def_check'`)).rows[0].d as string;
  const re = /'(\^[^']+\$)'/.exec(def); assert.ok(re, 'the check is a regular expression: ' + def);
  const bad = (await srv.db.query('select u.id from unnest($1::text[]) u(id) where not (u.id ~ $2)', [ids, re![1]])).rows.map(x => x.id);
  assert.deepEqual(bad, [], 'item kinds the database refuses: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ' … ' + bad.length : ''));
  const hdef = (await srv.db.query(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 'house_items_item_def_check'`)).rows[0].d as string;
  const hre = /'(\^[^']+\$)'/.exec(hdef); assert.ok(hre, hdef);
  const hbad = (await srv.db.query('select u.id from unnest($1::text[]) u(id) where not (u.id ~ $2)', [ids, hre![1]])).rows.map(x => x.id);
  assert.deepEqual(hbad, [], 'item kinds a house may not hold: ' + hbad.slice(0, 5).join(', '));
});

test('a character holding a spell scroll is saved: the row is in game.items', async () => {
  const srv = await startServer(); open.push(srv); const W = srv.app.world as any, SF = W.SF;
  const s = await srv.app.sessions.create({ user: { id: 'sp-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation('Scrolly' + crypto.randomBytes(2).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d])));
  assert.equal(made.status, 201, made.text); const id = made.json.character.id as string;
  const { w } = await WsClient.open(srv, c); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = W.actors.get(id)!; const it = SF.newItem('scroll.01', 2, null); a.ch.pack.items.push(it); W.inventoryChanged(a, true);
  for (let i = 0; i < 40; i++) { await (srv.app.gateway as any).itemQueue; await sleep(100); if ((await srv.db.query(`select 1 from game.items where character_id = $1 and item_def = 'scroll.01'`, [id])).rowCount) break; }
  assert.equal((await srv.db.query(`select coalesce(sum(qty),0)::int n from game.items where character_id = $1 and item_def = 'scroll.01'`, [id])).rows[0].n, 2, 'the scrolls are saved');
  w!.close();
});

test('the protocol lets a shop trade in every item kind, scrolls included', () => {
  const SF = adapter.load().SF; const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p })).ok;
  const bad = Object.keys(SF.PRICES).filter(id => !ok({ op: 'buy', at: 1, itemDef: id }));
  assert.deepEqual(bad, [], 'priced item kinds the protocol refuses to buy: ' + bad.slice(0, 5).join(', '));
  assert.equal(ok({ op: 'buy', at: 1, itemDef: 'scroll.01' }), true); assert.equal(ok({ op: 'buy', at: 1, itemDef: 'scroll/01' }), false); assert.equal(ok({ op: 'buy', at: 1, itemDef: '../x' }), false);
});
