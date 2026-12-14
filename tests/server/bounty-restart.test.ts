/* QA-016 / QA-017 (issue #492) — a bounty earned and collected through crashes, on the real server and PostgreSQL.
     · a murderer with a bounty on its head is slain away from protected ground; the target's death write commits; then kill -9
       before any world save (the living rows are saved every 60 s): after the restart the target is a ghost AND the reward waits for
       the killer as a parcel in the 'contracts' row (before the fix the row still held the open contract: the bounty was lost while
       the death stood);
     · the target's death write fails (an injected trigger) and a world save runs, then kill -9: neither the death nor the bounty is
       in the database (before the fix the world save carried the paid bounty for a death the database never held);
     · the killer collects the parcel, then kill -9: the gold is with the killer once and the row holds nothing; collecting again
       finds nothing.
   A crash is the in-process stand-in for kill -9 (tests/server/kill-loot.test.ts). Murderer status is forced through the world's
   notoOf (as tests/server/unit/contracts.test.ts does): five murder counts are not what this test is about. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = async (s: TestServer) => { await ((s.app.gateway as any).itemQueue as Promise<void>); await sleep(50); await ((s.app.gateway as any).itemQueue as Promise<void>); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'bty-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const name = uniq(tag); const made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch, name: ch.name as string };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = srv.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' };   // no Greenhand: full loot, a death away from protected ground drops the belongings
  return w!;
}
/* a contract value command, answered 'saved' after commit (or refused) */
async function ccmd(w: WsClient, p: any): Promise<string> {
  await sleep(450);   // the gateway paces contract commands
  const id = w.send('contract', p);
  const m = await w.wait(x => x.id === id && x.type === 'combat' && (x.p.k === 'saved' || x.p.k === 'refused' || x.p.k === 'unsaved'), 15000);
  return m.p.k === 'saved' ? 'saved' : String(m.p.reason || m.p.k);
}
async function rows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'contracts'`, [REALM])).rows[0]; return r ? r.data.r : []; }
const ghost = async (db: pg.Pool, id: string) => (await db.query('select ghost from game.characters where id = $1', [id])).rows[0].ghost as boolean;
async function gold(db: pg.Pool, id: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = 'gold'`, [id])).rows[0].n); }
const odile = ECO.posts.find(p => p.name.startsWith('Odile'))!; const atBank = COL.nearestStand(T.world, odile.x, odile.y + 1.2, 6)!;
function wildSpot(s: TestServer, from: { x: number; y: number }) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y) && COL.nearestStand(T.world, q.x + .9, q.y, .3)) return q;
  }
  throw new Error('no open ground near ' + JSON.stringify(from));
}
/* the poster's savings, put in the bank before it joins (the test's starting money) */
const bankGold = (db: pg.Pool, id: string, n: number) => db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'bank', null, 0, 'gold', $2, '{}')`, [id, n]);
const red = new Set<string>();
const forceRed = (s: TestServer) => { const W = s.app.world as any, real = W.notoOf.bind(W); W.notoOf = (x: any) => red.has(x.characterId) ? 'murderer' : real(x); };
async function failItems(db: pg.Pool, who: string | null) {
  await db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await db.query(`drop trigger if exists sf_fail_items on game.items`);
  await db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
  await db.query(`delete from public.sf_fail`); if (who) await db.query(`insert into public.sf_fail values ('items', $1)`, [who]);
}

test('QA-016: a bounty earned by a kill, then kill -9 before any world save: the death and the parcel are both in the database; collected once', async () => {
  const a = await boot(); forceRed(a);
  const P = await player(a, 'Post', atBank); await bankGold(a.db, P.ch.id, 2000); const wP = await join(a, P.c, P.ch.id);
  const spot = wildSpot(a, atBank), next = COL.nearestStand(T.world, spot.x + .9, spot.y, .3)!;
  const V = await player(a, 'Vic', spot), K = await player(a, 'Kil', next);
  const wV = await join(a, V.c, V.ch.id), wK = await join(a, K.c, K.ch.id); await wV.wait(m => m.type === 'inv');
  const W = a.app.world as any, bank = [...W.keepers.values()].find((k: any) => k.post.key === odile.key);
  assert.ok(bank, 'Odile keeps the bank');
  red.add(V.ch.id);
  assert.equal(await ccmd(wP, { op: 'post', at: bank.nid, kind: 'bounty', reward: 500, target: V.name }), 'saved');
  const posted = await rows(a.db); assert.equal(posted.length, 1); assert.equal(posted[0].k, 'c'); const cid = posted[0].id;
  const k0 = await gold(a.db, K.ch.id);

  /* the kill: the real death path (the bounty is earned in die()) */
  const va = W.actors.get(V.ch.id), kb = W.actors.get(K.ch.id); W.die(va, kb.info.name, kb); assert.ok(va.ghost);
  await settle(a);
  crash(a); for (const w of [wP, wV, wK]) w.close();   // no world save ran: the 60 s saver never came round

  const b = await boot(a.dbUrl); forceRed(b);
  assert.equal(await ghost(b.db, V.ch.id), true, 'the death is in the database');
  const r = await rows(b.db);
  assert.equal(r.filter(x => x.k === 'c' && x.id === cid).length, 0, 'the bounty is no longer open: ' + JSON.stringify(r));
  const won = r.filter(x => x.k === 'o' && x.o === K.ch.id && x.y === 'bounty'); assert.equal(won.length, 1, 'the reward waits for the killer'); assert.equal(won[0].g, 500);

  /* the killer collects at a bank; kill -9 after the answer: the gold is the killer's once, the row empty */
  await b.db.query('update game.characters set position = $2 where id = $1', [K.ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: atBank.x, y: atBank.y })]);
  const wK2 = await join(b, K.c, K.ch.id); const bank2 = [...(b.app.world as any).keepers.values()].find((k: any) => k.post.key === odile.key);
  assert.equal(await ccmd(wK2, { op: 'collect', at: bank2.nid }), 'saved');
  await settle(b); crash(b); wK2.close();
  const c = await boot(a.dbUrl);
  assert.equal(await gold(c.db, K.ch.id), k0 + 500, 'the bounty paid once');
  assert.equal((await rows(c.db)).filter(x => x.k === 'o' && x.o === K.ch.id).length, 0, 'nothing left to collect');
  const wK3 = await join(c, K.c, K.ch.id); const bank3 = [...(c.app.world as any).keepers.values()].find((k: any) => k.post.key === odile.key);
  assert.match(await ccmd(wK3, { op: 'collect', at: bank3.nid }), /keeps nothing/);
  wK3.close(); await sleep(100); crash(c);
});

test('QA-016: the target\'s death write fails and a world save runs, then kill -9: neither the death nor the bounty is in the database', async () => {
  const a = await boot(); forceRed(a);
  const P = await player(a, 'Post', atBank); await bankGold(a.db, P.ch.id, 2000); const wP = await join(a, P.c, P.ch.id);
  const spot = wildSpot(a, atBank), next = COL.nearestStand(T.world, spot.x + .9, spot.y, .3)!;
  const V = await player(a, 'Vic', spot), K = await player(a, 'Kil', next);
  const wV = await join(a, V.c, V.ch.id), wK = await join(a, K.c, K.ch.id); await wV.wait(m => m.type === 'inv');
  const W = a.app.world as any, bank = [...W.keepers.values()].find((k: any) => k.post.key === odile.key);
  red.add(V.ch.id);
  assert.equal(await ccmd(wP, { op: 'post', at: bank.nid, kind: 'bounty', reward: 300, target: V.name }), 'saved');
  const cid = (await rows(a.db))[0].id;
  await failItems(a.db, V.ch.id);
  const va = W.actors.get(V.ch.id), kb = W.actors.get(K.ch.id); W.die(va, kb.info.name, kb); assert.ok(va.ghost);
  await settle(a);
  await a.app.living!.save();   // the world's own save, while the death is not written
  crash(a); for (const w of [wP, wV, wK]) w.close();
  await failItems(a.db, null);
  const b = await boot(a.dbUrl);
  assert.equal(await ghost(b.db, V.ch.id), false, 'the death was never written');
  const r = await rows(b.db);
  assert.equal(r.filter(x => x.k === 'c' && x.id === cid).length, 1, 'the bounty is still open: ' + JSON.stringify(r));
  assert.equal(r.filter(x => x.k === 'o').length, 0, 'and nothing was paid for a death the database never held');
  crash(b);
});
