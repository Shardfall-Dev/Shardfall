import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { GroundRow } from '../../server/src/world/ground';
import { startServer, Client, creation, WsClient, type TestServer } from './helpers';

const realm = 'anniabreen';
const definition = 'rare_fruit_basket';
// Static survey coordinates from the cart-road detour QA. These are sample sites only.
const sites = [{ x: 1575.5, y: 619.5 }, { x: 1746.5, y: 659.5 }];

async function join(s: TestServer, name: string, at: { x: number; y: number }) {
  const session = await s.app.sessions.create({
    user: { id: randomUUID() }, access_token: 'x', refresh_token: 'x',
    expires_at: Math.floor(Date.now() / 1000) + 3600
  } as any);
  const c = new Client(s.base);
  c.cookies.set('sf_session', session.token);
  c.csrf = session.csrf;
  const id = (await s.app.chars.create(session.accountId, realm, creation(name), null)).character.id;
  await s.db.query('update game.characters set position = $2 where id = $1', [id, { map: realm, town: 'quay', ...at }]);
  const { w } = await WsClient.open(s, c);
  assert.ok(w);
  w.send('hello', { characterId: id });
  await w.wait(m => m.type === 'welcome');
  return { id, w };
}

async function ground(s: TestServer): Promise<GroundRow[]> {
  const rows = await s.db.query("select data from game.world_state where realm_id = $1 and key = 'ground'", [realm]);
  return rows.rows[0]?.data.rows ?? [];
}

async function checkHolder(s: TestServer, sid: string, owner: string) {
  const items = await s.db.query('select character_id, item_def, qty from game.items where id = $1', [sid]);
  assert.deepEqual(items.rows, [{ character_id: owner, item_def: definition, qty: 1 }]);
  assert.ok(!(await ground(s)).some(row => row.it.some(item => item[0] === sid)));
  const journal = await s.db.query(`select op, actor from game.econ_journal
    where realm_id = $1 and items @> jsonb_build_array(jsonb_build_object('sid', $2::text))`, [realm, sid]);
  assert.deepEqual(journal.rows, [{ op: 'item.takeall', actor: owner }]);
}

test('one staged detour pickup has one winner, at either site and across restart', async t => {
  const s = await startServer();
  t.after(() => s.close());
  const world = s.app.world;
  world.rareSpotsOn = false;
  const wins: { sid: string; owner: string }[] = [];
  for (const [i, at] of sites.entries()) {
    const other = sites[1 - i];
    const basket = (world as any).SF.newItem(definition, 1);
    const pile = (world as any).addRemains(realm, { ...at, name: 'Detour find', items: [basket], sect: 0,
      life: 3600, pile: true, pk: 'rare' });
    await s.app.living!.save();
    const before = await ground(s);
    assert.deepEqual(before.filter(r => r.it.some(it => it[1] === definition)).map(r => [r.x, r.y]), [[at.x, at.y]]);
    assert.ok(!before.some(r => r.x === other.x && r.y === other.y && r.it.some(it => it[1] === definition)));
    assert.equal(before.find(r => r.id === pile.id)?.it[0][0], basket.sid);

    const players = await Promise.all((i === 0 ? ['Alda', 'Bryn'] : ['Cora', 'Dain']).map(name => join(s, name, at)));
    for (const { w } of players) {
      const shown = await w.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains' && m.p.nid === pile.nid);
      assert.deepEqual(shown.p.one, [definition, 1]);
    }
    const ids = players.map(({ w }) => w.send('item', { op: 'takeall', from: pile.nid }));
    const outcomes = await Promise.all(players.map(({ w }, j) =>
      w.wait(m => m.id === ids[j] && m.type === 'combat' && ['saved', 'refused'].includes(m.p.k), 15000)));
    assert.deepEqual(outcomes.map(m => m.p.k).sort(), ['refused', 'saved']);
    const winner = players[outcomes.findIndex(m => m.p.k === 'saved')];
    await checkHolder(s, basket.sid, winner.id);
    wins.push({ sid: basket.sid, owner: winner.id });
    for (const { w } of players) w.close();
  }

  world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced();
  const restarted = await startServer({}, { dbUrl: s.dbUrl, keep: true });
  try {
    for (const { sid, owner } of wins) await checkHolder(restarted, sid, owner);
    const copies = await restarted.db.query('select id from game.items where item_def = $1', [definition]);
    assert.deepEqual(copies.rows.map(row => row.id).sort(), wins.map(win => win.sid).sort());
    assert.ok(![...restarted.app.world.remains.values()].some(pile => pile.cont.items.some((it: any) => wins.some(w => w.sid === it.sid))));
  } finally { await restarted.close(); }
});
