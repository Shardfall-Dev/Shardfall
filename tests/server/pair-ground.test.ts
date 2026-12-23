/* MP-06-02 / MP-02-03: two traders, each with a loaded pack horse, over the real gateway and PostgreSQL. A trade completes while
   the database refuses its write; both let their pack horses go; the database recovers and the trade's one write commits; the
   process stops there (as near to kill -9 as one process can) and a new one starts on the same database. Every stack is then in
   exactly one place. Failures are a real trigger raising inside the server's write (as in trade.test.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const RT = '/api/realms/anniabreen/characters', REALM = 'anniabreen';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'pg-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  return { c, ch: made.json.character };
}
async function join(srv: TestServer, p: { c: Client; ch: any }) {
  const o = new Client(srv.base); o.cookies = p.c.cookies; o.csrf = p.c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome', 15000);
  srv.app.world.actors.get(p.ch.id)!.gh = { s: 0, end: 'veteran' } as any; return w!;
}
/* where every unit of an item is in the database: characters' items, the ground row, pack animals' packs */
async function where(db: pg.Pool, def: string) {
  const out: string[] = []; let n = 0;
  for (const r of (await db.query(`select character_id::text c, container, qty from game.items where item_def = $1`, [def])).rows) { out.push(`items:${r.c.slice(0, 4)}:${r.container}:${r.qty}`); n += Number(r.qty); }
  const g = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0];
  for (const row of g ? g.data.rows : []) for (const it of row.it) if (it[1] === def) { out.push(`ground:${row.id}:${it[2]}`); n += it[2]; }
  for (const r of (await db.query(`select id::text, pets from game.characters`)).rows) for (const p of r.pets || []) for (const it of p.pack || []) if (it.id === def) { out.push(`pack animal:${r.id.slice(0, 4)}:${it.qty}`); n += it.qty; }
  return { n, out };
}
const released = async (w: WsClient, nid: number) => { const from = w.msgs.length; w.send('pet', { op: 'release', nid }); await sleep(300); return w.msgs.slice(from).some(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === 'released'); };

for (const first of ['a', 'b'] as const) test(`two traders and their pack horses: every stack is in one place after a restart (${first}'s write first)`, async () => {
  let srv = await startServer({}, { keep: true }); const dbUrl = srv.dbUrl;
  try {
    await srv.db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
    await srv.db.query(`create or replace function public.sf_fail_chars() returns trigger language plpgsql as $$ begin
        if exists (select 1 from public.sf_fail where tbl = 'characters' and id = new.id) then raise exception 'injected characters write failure'; end if; return new; end $$`);
    await srv.db.query(`create trigger sf_fail_chars before update on game.characters for each row execute function public.sf_fail_chars()`);
    const A = await player(srv, 'Alda'), B = await player(srv, 'Bran'); const world: any = srv.app.world, SF = world.SF, gw: any = srv.app.gateway;
    const pos = (await srv.db.query('select position from game.characters where id = $1', [B.ch.id])).rows[0].position;
    const spot = COL.nearestStand(world.terrain.world, pos.x + 1, pos.y, 3)!;
    const horse = (def: string, q: number, dx: number) => [{ id: 'pet-pack-' + crypto.randomBytes(3).toString('hex'), type: 'pack_horse', hp: 30, order: 'stay', x: spot.x + dx, y: spot.y + .6, loyal: 6, pack: [SF.newItem(def, q)] }];
    await srv.db.query(`update game.characters set pets = $2::jsonb, position = $3 where id = $1`, [A.ch.id, JSON.stringify(horse('ingot_verite', 7, .5)), JSON.stringify({ map: 'anniabreen', town: 'quay', x: spot.x, y: spot.y })]);
    await srv.db.query(`update game.characters set pets = $2::jsonb where id = $1`, [B.ch.id, JSON.stringify(horse('ingot_agapite', 5, -.5))]);
    const wA = await join(srv, A), wB = await join(srv, B); const a = world.actors.get(A.ch.id), b = world.actors.get(B.ch.id);
    const hA = world.livePets(a)[0], hB = world.livePets(b)[0]; assert.ok(hA && hB, 'both pack horses are in the world');
    await sleep(1200);
    /* a small trade (one bandage) while A's row cannot be written: the trade's one write stays owed */
    await srv.db.query(`insert into public.sf_fail values ('characters',$1)`, [A.ch.id]);
    assert.equal(world.trade(A.ch.id, { op: 'open', nid: b.nid }), null); const t = world.tradeBy.get(A.ch.id);
    assert.equal(world.trade(A.ch.id, { op: 'add', id: t.id, item: a.ch.pack.items.find((i: any) => i.id === 'bandage').sid, qty: 1 }), null);
    t.at = world.now - 60; assert.equal(world.trade(A.ch.id, { op: 'accept', id: t.id, rev: t.rev }), null); assert.equal(world.trade(B.ch.id, { op: 'accept', id: t.id, rev: t.rev }), null);
    await sleep(500); assert.ok(gw.links.has(A.ch.id) && gw.links.has(B.ch.id), 'the trade is owed');
    /* the stop: the instant the trade's write commits, nothing more reaches the database */
    const chars: any = gw.chars, st = chars.saveTrade.bind(chars); let stopped = false;
    chars.saveTrade = async (...args: any[]) => { const r = await st(...args); if (!stopped) { stopped = true; await srv.db.query(`insert into public.sf_fail values ('characters',$1),('characters',$2)`, [A.ch.id, B.ch.id]); crash(srv); } return r; };
    assert.ok(await released(wA, hA.nid), 'A lets the horse go'); assert.ok(await released(wB, hB.nid), 'B lets the horse go');
    assert.equal((await where(srv.db, 'ingot_verite')).n, 7); assert.equal((await where(srv.db, 'ingot_agapite')).n, 5);
    await srv.db.query('delete from public.sf_fail');
    void gw.saveItems(first === 'a' ? a : b);
    for (let i = 0; i < 80 && !stopped; i++) await sleep(250);
    assert.ok(stopped, 'the trade was written');
    await sleep(800); await srv.close().catch(() => {});
    { const c = new pg.Client({ connectionString: dbUrl }); await c.connect(); await c.query('delete from public.sf_fail'); await c.end(); }
    srv = await startServer({}, { dbUrl, keep: true }); await sleep(300);
    const v = await where(srv.db, 'ingot_verite'), g = await where(srv.db, 'ingot_agapite');
    assert.equal(v.n, 7, 'A\'s ingots: ' + JSON.stringify(v.out)); assert.equal(v.out.length, 1);
    assert.equal(g.n, 5, 'B\'s ingots: ' + JSON.stringify(g.out)); assert.equal(g.out.length, 1);
  } finally {
    await srv.close().catch(() => {});
    const ad = new pg.Client({ connectionString: ADMIN_DB }); await ad.connect(); await ad.query(`drop database if exists ${dbUrl.replace(/^.*\//, '')} with (force)`); await ad.end();
  }
});
