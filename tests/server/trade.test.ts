/* MP-06-02: secure two-party trade over the real gateway and PostgreSQL.
     · a completed trade is confirmed to both traders (combat { k: 'saved', what: 'trade' }) once ONE transaction holds both
       characters' items and the journal row; the money supply audit agrees;
     · a write that fails for either trader fails for both: the database never holds one side of a trade. Both are told
       'unsaved'; their drops and takes wait; the retry carries both again and both get the late 'saved'.
   Failures are a real trigger raising inside the server's write (as in ack-commit.test.ts). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { auditSupply } from '../../server/src/world/ledger';
import { startServer, creation, WsClient, Client, sleep, type TestServer, offerSettled } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
let srv: TestServer;
before(async () => {
  srv = await startServer();
  await srv.db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await srv.db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await srv.db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
});
after(async () => { if (srv) await srv.close(); });

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spot = () => { const p = ECO.posts.find(o => o.name === GUS)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(tag: string, dx = 0) {
  const s = await srv.app.sessions.create({ user: { id: 'trade-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spot(), x = COL.canStand(T.world, at.x + dx, at.y) ? at.x + dx : at.x;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x, y: at.y })]);
  const { w } = await WsClient.open(srv, c); assert.ok(w, 'upgrade');
  w!.send('hello', { characterId: ch.id }); const wel = await w!.wait(m => m.type === 'welcome', 8000);
  assert.equal(wel.p.authoritative.trade, true);
  return { c, ch, w: w!, nid: wel.p.you.nid as number };
}
const units = async (id: string, def: string) => Number((await srv.db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const tradeMsg = (w: WsClient, k: string, after = 0) => w.wait(m => m.type === 'trade' && m.p.k === k && w.msgs.indexOf(m) >= after, 8000);
const lastTrade = (w: WsClient) => [...w.msgs].reverse().find(m => m.type === 'trade')!.p;
const combat = (w: WsClient, k: string, what: string, after = 0) => w.wait(m => m.type === 'combat' && m.p.k === k && m.p.what === what && w.msgs.indexOf(m) >= after, 15000);
const live = (id: string) => srv.app.world.actors.get(id)!;
const settle = () => (srv.app.gateway as any).itemQueue as Promise<void>;
/* both online beside each other; A opens, A offers gold and bandages, B offers gold; both accept the last revision */
async function trade(a: Awaited<ReturnType<typeof player>>, b: Awaited<ReturnType<typeof player>>, ga: number, bandA: number, gb: number) {
  await b.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'player' && m.p.nid === a.nid, 8000);
  await a.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'player' && m.p.nid === b.nid, 8000);
  const m0 = a.w.msgs.length; a.w.send('trade', { op: 'open', nid: b.nid });
  const id = (await tradeMsg(a.w, 'open', m0)).p.id; await tradeMsg(b.w, 'open');
  const band = live(a.ch.id).ch.pack.items.find((i: any) => i.id === 'bandage');
  a.w.send('trade', { op: 'gold', id, gold: ga }); if (bandA) a.w.send('trade', { op: 'add', id, item: band.sid, qty: bandA }); b.w.send('trade', { op: 'gold', id, gold: gb });
  /* an acceptance counts only 1.5 s after the last change (TRADE.settle), by the server's clock: every change is in, then that much of it has passed */
  const rev = await offerSettled(srv, a.w, b.w, id, t => t.a.gold === ga && t.b.gold === gb && t.a.items.length === (bandA ? 1 : 0)); assert.equal(lastTrade(a.w).rev, rev); assert.equal(lastTrade(b.w).rev, rev);
  const ma = a.w.msgs.length, mb = b.w.msgs.length;
  a.w.send('trade', { op: 'accept', id, rev }); await b.w.wait(m => m.type === 'trade' && m.p.k === 'state' && m.p.theirs.ok === true && b.w.msgs.indexOf(m) >= mb, 8000); b.w.send('trade', { op: 'accept', id, rev });
  await tradeMsg(a.w, 'done', ma); await tradeMsg(b.w, 'done', mb);
  return { ma, mb };
}

test('a completed trade is one transaction: both characters, one journal row, confirmed to both after commit; the supply audit agrees', async () => {
  const a = await player('Ana'), b = await player('Bel', 1);
  const ga0 = await units(a.ch.id, 'gold'), gb0 = await units(b.ch.id, 'gold'), ba0 = await units(a.ch.id, 'bandage'), bb0 = await units(b.ch.id, 'bandage');
  assert.ok(ga0 >= 20 && gb0 >= 5 && ba0 >= 2, `starter purses ${ga0} ${gb0} ${ba0}`);
  const { ma, mb } = await trade(a, b, 20, 2, 5);
  await combat(a.w, 'saved', 'trade', ma); await combat(b.w, 'saved', 'trade', mb);
  assert.equal(await units(a.ch.id, 'gold'), ga0 - 20 + 5); assert.equal(await units(b.ch.id, 'gold'), gb0 + 20 - 5);
  assert.equal(await units(a.ch.id, 'bandage'), ba0 - 2); assert.equal(await units(b.ch.id, 'bandage'), bb0 + 2);
  const j = (await srv.db.query(`select op, actor, gold, moves, items from game.econ_log where op = 'trade' and actor = $1`, [a.ch.id])).rows;
  assert.equal(j.length, 1); assert.equal(Number(j[0].gold), 0); assert.deepEqual(j[0].moves, { [a.ch.id]: -15, [b.ch.id]: 15 });
  assert.ok(j[0].items.some((m: any) => m.def === 'bandage' && m.qty === 2 && m.from === a.ch.id && m.to === b.ch.id));
  /* no id in two places */
  const dup = (await srv.db.query(`select id from game.items where character_id = any($1::uuid[]) group by id having count(*) > 1`, [[a.ch.id, b.ch.id]])).rowCount; assert.equal(dup, 0);
  const audit = await auditSupply(srv.app.db, REALM); assert.equal(audit.holdersOffCount, 0, JSON.stringify(audit.holdersOff));
  a.w.close(); b.w.close(); await sleep(200);
});

test('a write that fails for one trader fails for both: the database never holds one side; both are told, then saved late', async () => {
  const a = await player('Cid'), b = await player('Dov', 1);
  const ga0 = await units(a.ch.id, 'gold'), gb0 = await units(b.ch.id, 'gold');
  await srv.db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [b.ch.id]);   // only Dov's rows fail; the pair write takes Cid down with it
  const { ma, mb } = await trade(a, b, 12, 0, 3);
  await combat(a.w, 'unsaved', 'trade', ma); await combat(b.w, 'unsaved', 'trade', mb);
  assert.equal(await units(a.ch.id, 'gold'), ga0, 'Cid unchanged in the database'); assert.equal(await units(b.ch.id, 'gold'), gb0, 'Dov unchanged in the database');
  assert.equal(SF.count(live(a.ch.id).ch.pack, 'gold'), ga0 - 12 + 3, 'memory holds the trade');
  /* a drop waits until the trade is in (the ground never goes with one side of a trade) */
  const gold = live(a.ch.id).ch.pack.items.find((i: any) => i.id === 'gold');
  const d0 = a.w.msgs.length; a.w.send('item', { op: 'drop', item: gold.sid, qty: 1 });
  const r = await a.w.wait(m => m.type === 'combat' && m.p.k === 'refused' && a.w.msgs.indexOf(m) >= d0, 5000); assert.match(r.p.reason, /trade is still being saved|still saving/);
  await srv.db.query('delete from public.sf_fail');
  await combat(a.w, 'saved', 'trade', ma); await combat(b.w, 'saved', 'trade', mb);
  await settle();
  assert.equal(await units(a.ch.id, 'gold'), ga0 - 12 + 3); assert.equal(await units(b.ch.id, 'gold'), gb0 + 12 - 3);
  const j = (await srv.db.query(`select count(*)::int as n from game.econ_journal where op = 'trade' and actor = $1`, [a.ch.id])).rows[0].n; assert.equal(j, 1, 'one journal row, written with the retry');
  const audit = await auditSupply(srv.app.db, REALM); assert.equal(audit.holdersOffCount, 0, JSON.stringify(audit.holdersOff));
  a.w.close(); b.w.close(); await sleep(200);
});

/* MP-08b, parties (docs/server/SOCIAL.md "Parties"), over the real gateway: an invitation, accepted; both hear the party and the
   other's health every 2 s; a member cannot invite; leaving ends a party of two */
test('party: an invitation over the socket, accepted; both hear the party and each other\'s health; leaving ends it', async () => {
  const a = await player('Lead'), b = await player('Follow', 1);
  assert.equal((await a.w.wait(m => m.type === 'welcome')).p.authoritative.party, true);
  await b.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'player' && m.p.nid === a.nid, 8000);
  await a.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'player' && m.p.nid === b.nid, 8000);
  a.w.send('party', { op: 'invite', nid: b.nid });
  const inv = await b.w.wait(m => m.type === 'combat' && m.p.k === 'pinvite', 8000); assert.equal(inv.p.from, a.nid);
  b.w.send('party', { op: 'accept' });
  for (const w of [a.w, b.w]) { const v = await w.wait(m => m.type === 'combat' && m.p.k === 'party' && m.p.members.length === 2, 8000); assert.equal(v.p.leader, a.ch.id); }
  const st = await a.w.wait(m => m.type === 'combat' && m.p.k === 'pstat' && m.p.m.length === 1, 8000); assert.equal(st.p.m[0][0], b.nid);
  const r = b.w.send('party', { op: 'invite', nid: a.nid }); assert.equal((await b.w.wait(m => m.type === 'combat' && m.p.k === 'refused' && m.id === r, 8000)).p.what, 'party');
  b.w.send('party', { op: 'leave' });
  await a.w.wait(m => m.type === 'combat' && m.p.k === 'party' && m.p.members.length === 0 && /disbanded/.test(m.p.msg || ''), 8000);
  a.w.close(); b.w.close();
});
