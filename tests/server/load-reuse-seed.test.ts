/* PL-04 24 h staging soak, segment 3 (12-18): the database audit failed on spyglasses ("start 33, now 30, held 27, journal −3").
   Nothing in the game lost them. The runner reuses the bot characters of the previous run (hosted target, reuse) and tops their packs
   up to the stake straight in the database before they log in (Population.make). Segment 3 started 3 min 40 s after segment 2's
   closing reload, while those characters still lingered in the world (D-05, 5 minutes): the server holds a character in memory while
   it is in the world and rewrites its items from memory (Characters.writeItems), so the spyglasses written under it were never in the
   game, yet the audit counted them as seeded. Segments 1 and 2 began more than 5 minutes after the run before, and balanced.
   This plays the same thing on a local server with a 12 s linger: a reused character, left lingering by the closing reload, is
   topped up by the next run. The population must wait until the realm's characters have left before it writes any stake. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, sleep } from './helpers';
import { Population, ROLES, MIX, type Target } from './load/population';
import { auditStart, auditEnd } from './load/gameplay';

const LINGER = 12;

test('a reused bot still lingering from the last run: its stake is written only once it has left the world, and the goods audit balances', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10', LOGOUT_LINGER_SECONDS: String(LINGER) });
  const sessions = srv.app.sessions, subjects = new Map<number, string>();
  /* as soak.ts's hosted target: one stable account per bot index (so its character is played again), the characters found by account */
  const target: Target = { base: srv.base, db: srv.db, reuse: true,
    async newSession(i: number) {
      if (!subjects.has(i)) subjects.set(i, 'loadbot:reuse:' + crypto.randomUUID());
      const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: subjects.get(i)!, email: `reuse${i}.${subjects.get(i)!.slice(-6)}@load.test`, app_metadata: { provider: 'email' } } } as any);
      return { token: s.token, csrf: s.csrf, accountId: s.accountId };
    },
    inWorld: async () => srv.app.gateway.stats().inWorld,   // the hosted target reads it from /api/metrics (realtime.inWorld)
    lingerSeconds: LINGER + 5 };
  const mix = Object.fromEntries(ROLES.map(r => [r, 0])) as typeof MIX; mix.hunter = 1;
  const tools = { hunter: [['spyglass', 1], ['gold', 300]] as [string, number][] };
  const ids = () => run1.characterIds();
  const out = async () => { const end = Date.now() + (LINGER + 10) * 1000; while (ids().some(id => srv.app.gateway.deleteRefusal(id))) { if (Date.now() > end) throw new Error('still in the world'); await sleep(100); } };
  const run1 = new Population(target, { seed: 11, mix, tools });
  let run2: Population | null = null;
  try {
    /* run 1: two fresh characters, staked; they leave (new accounts are Greenhands, who leave at once) */
    await run1.grow(2, 2); assert.equal(run1.connected(), 2);
    await run1.stop(); await out();
    /* between the runs the bots are veterans (as the staging bots are after their first 5 hours) and gave their spyglasses and some gold
       away (as a trade bot does): the next run tops them up again */
    await srv.db.query(`update game.accounts set greenhand_end = 'veteran' where id in (select account_id from game.characters where id = any($1::uuid[]))`, [ids()]);
    await srv.db.query(`delete from game.items where character_id = any($1::uuid[]) and item_def = 'spyglass'`, [ids()]);
    await srv.db.query(`update game.items set qty = 100 where character_id = any($1::uuid[]) and item_def = 'gold'`, [ids()]);
    /* run 1 ends as a soak ends: the closing reload logs each bot in and out, and now they linger */
    const reload = await run1.reload(); assert.equal(reload.ok, 2);
    assert.ok(ids().every(id => srv.app.gateway.deleteRefusal(id) === 'in_world'), 'both characters linger after the closing reload');
    /* run 2 starts at once, as segment 3 did (3 min 40 s into a 5 minute linger) */
    const a0 = await auditStart(srv.db, 'anniabreen');
    run2 = new Population(target, { seed: 11, mix, tools });
    await run2.grow(2, 2); assert.equal(run2.connected(), 2);
    assert.deepEqual(run2.characterIds().sort(), ids().sort(), 'run 2 plays the same characters again');
    assert.equal(run2.t.seeded.spyglass, 2, 'one spyglass topped up for each bot'); assert.equal(run2.t.seeded.gold, 400, '200 gold for each');
    assert.deepEqual(run2.t.errors, {}, 'no bot came back into a body the server still held: ' + JSON.stringify(run2.t.errors));
    for (const b of run2.bots) { const t0 = Date.now(); while (!b.invAt && Date.now() - t0 < 8000) await sleep(50); }   // the inventory follows the welcome
    for (const b of run2.bots) assert.ok(b.count('spyglass') >= 1, `the topped-up spyglass is in the pack the server holds (inventory ${b.invAt ? 'came' : 'never came'}: ${JSON.stringify(b.pack.map((it: any) => it.itemDef))})`);
    await sleep(3000);
    await run2.stop(); await out();
    const a = await auditEnd(srv.db, 'anniabreen', a0, { bots: run2.characterIds(), seededGoods: { spyglass: run2.t.seeded.spyglass || 0 } });
    assert.deepEqual(a.fails, [], 'the audit balances: ' + JSON.stringify(a.fails));
    assert.equal(a.goods.spyglass, a.goodsExpected.spyglass);
  } finally { if (run2) await run2.stop(); await run1.stop(); await srv.close(); }
});
