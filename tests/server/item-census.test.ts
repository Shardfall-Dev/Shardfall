import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path = require('node:path');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { itemCensus } from '../../tools/qa/item_census';
import { startServer, creation, Client, WsClient, sleep, type TestServer } from './helpers';

const realm = 'anniabreen';
test('census distinguishes saved copies, anonymous goods and unreadable stores without repairing them', async t => {
  const s = await startServer(); t.after(() => s.close());
  s.app.world.stop(); s.app.living!.stop();
  const put = (key: string, data: unknown, version = 1) => s.db.query(`insert into game.world_state(realm_id,key,version,data)
    values ($1,$2,$3,$4) on conflict (realm_id,key) do update set version = excluded.version, data = excluded.data`, [realm, key, version, data]);
  const sid = randomUUID(), good = { s: sid, d: 'dagger', n: 1 };
  await put('ground', { rows: [{ id: 'ship:1', k: 's', it: [[sid, 'dagger', 1], [randomUUID(), 'lockbox', 1, { items: [{ sid, id: 'dagger', qty: 1 }] }]] }] });
  await put('contracts', { r: [{ id: 'order', k: 'c', it: 'dagger' }, { id: 'parcel', k: 'o', it: [good] }] });
  await put('vendors', { v: [{ id: 'stall', it: [good] }] });
  await put('raids', { carry: [{ id: 'raider', items: [{ sid, id: 'dagger', qty: 1 }] }] });
  await put('merchant', { cargo: [{ id: 'gold', qty: 5 }] });
  await put('adventurers', { list: [{ id: 'scout', pack: [], kit: [{ id: 'dagger' }] }] });
  const a = await itemCensus(s.db, realm, sid);
  assert.deepEqual(a.invalid, []); assert.deepEqual(a.absent, []);
  assert.equal(a.duplicates.size, 1); assert.equal(a.duplicates.get(sid)?.length, 5);
  assert.equal(a.untracked.length, 2);
  assert.deepEqual(await itemCensus(s.db, realm, sid), a);
  await put('ground.rejected', { rows: [] });
  await put('vendors', {}, 2); await put('contracts', { r: null });
  await put('ground', { rows: [{ id: 'pile:2', k: 'p', it: [['bad', 'gold', -1]] }] });
  const b = await itemCensus(s.db, realm);
  assert.deepEqual(b.rejected, ['ground.rejected']);
  assert.deepEqual(b.invalid.sort(), ['contracts expected list', 'ground/pile:2 bad UUID', 'ground/pile:2 bad quantity', 'vendors unsupported version']);
  await assert.rejects(itemCensus(s.db, 'missing'), /Unknown realm/);
});

async function player(s: TestServer, name: string, at: { x: number; y: number }) {
  const session = await s.app.sessions.create({ user: { id: randomUUID() }, access_token: 'x', refresh_token: 'x',
    expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(s.base); c.cookies.set('sf_session', session.token); c.csrf = session.csrf;
  const id = (await s.app.chars.create(session.accountId, realm, creation(name), null)).character.id;
  await s.db.query('update game.characters set position = $2 where id = $1', [id, { map: realm, town: 'quay', x: at.x, y: at.y }]);
  const { w } = await WsClient.open(s, c); assert.ok(w);
  w.send('hello', { characterId: id }); await w.wait(m => m.type === 'welcome');
  const a = s.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' };
  return { w, a, id };
}

test('one marked exceptional dagger through trade, full-loot death, recovery and restart', async t => {
  const s = await startServer(); t.after(() => s.close());
  const world = loadTerrain(path.join(__dirname, '../..')).world, W = s.app.world as any;
  const stations: [string, number, number][] = W.res.stations;
  const [, x, y] = stations.filter(r => r[0] === 'anvil').sort((a, b) => Math.hypot(a[1] - 80, a[2] - 272) - Math.hypot(b[1] - 80, b[2] - 272))[0];
  const at = [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]
    .map(([dx, dy]) => ({ x: x + .5 + dx, y: y + .5 + dy })).find(p => COL.canStand(world, p.x, p.y))!;
  const smith = await player(s, 'Corin', at), buyer = await player(s, 'Taryn', at);
  const ch = smith.a.ch, w = smith.w;
  ch.skills.blacksmithy = { v: 1000, lock: 'up' };
  ch.pack.items = ch.pack.items.filter((it: any) => !['tongs', 'ironbar', 'strap'].includes(it.id));
  ch.pack.items.push(W.SF.newItem('tongs', 1), W.SF.newItem('ironbar', 10), W.SF.newItem('strap', 4));
  W.inventoryChanged(smith.a, true); await (s.app.gateway as any).itemQueue;
  W.crng = () => .001;
  const saved = (what: string) => w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === what, 15000);
  w.send('craft', { op: 'make', rid: 'dagger', n: 1, mat: 'iron', mark: true }); await saved('craft');
  const sid = ch.pack.items.find((i: any) => i.id === 'dagger' && i.maker).sid;
  const initial = await itemCensus(s.db, realm, sid);
  const original = initial.places.get(sid)![0];
  assert.equal(original.props.quality, 'exceptional'); assert.ok(original.props.maker);
  const check = async (server: TestServer, holder: string) => {
    const report = await itemCensus(server.db, realm, sid);
    assert.deepEqual(report.invalid, []);
    assert.deepEqual(report.places.get(sid), [{ ...original, holder }]);
    return report;
  };
  const pack = (id: string) => 'character/' + id + '/pack';
  await check(s, pack(smith.id));
  w.send('trade', { op: 'open', nid: buyer.a.nid });
  const id = (await w.wait(m => m.type === 'trade' && m.p.k === 'open')).p.id;
  w.send('trade', { op: 'add', id, item: sid, qty: 1 }); buyer.w.send('trade', { op: 'gold', id, gold: 1 });
  await w.wait(m => m.type === 'trade' && m.p.k === 'state' && m.p.rev === 3);
  await sleep(1800); // TRADE.settle after both changes
  const rev = [...w.msgs].reverse().find(m => m.type === 'trade')!.p.rev;
  for (const p of [smith, buyer]) p.w.send('trade', { op: 'accept', id, rev });
  await saved('trade'); await check(s, pack(buyer.id));

  const pop = s.app.world.populations.get(realm)!;
  for (let r = 4; r < 200; r += 2) {
    const q = COL.nearestStand(world, at.x + r, at.y, 3);
    if (q && !pop.prot(q.x, q.y) && COL.canStand(world, q.x + .8, q.y)) {
      Object.assign(buyer.a.s, { x: q.x, y: q.y }); Object.assign(smith.a.s, { x: q.x + .8, y: q.y }); break;
    }
  }
  buyer.a.hp = 2; assert.equal(W.target(smith.id, buyer.a.nid), null);
  for (let i = 0; i < 200 && !buyer.a.ghost; i++) await sleep(100);
  assert.ok(buyer.a.ghost); W.target(smith.id, null);
  const body = [...s.app.world.remains.values()].find(r => r.owner === buyer.id)!;
  for (let i = 0; i < 100 && W.settling.has(sid); i++) await sleep(50);
  await check(s, 'ground/' + body.id);
  await w.wait(m => m.type === 'actor.enter' && m.p.nid === body.nid);
  w.send('item', { op: 'take', from: body.nid, item: sid });
  for (let i = 0; i < 100 && !ch.pack.items.some((it: any) => it.sid === sid); i++) await sleep(50);
  await (s.app.gateway as any).itemQueue;
  await check(s, pack(smith.id));
  W.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); w.close(); buyer.w.close();
  const b = await startServer({}, { dbUrl: s.dbUrl, keep: true });
  try { assert.ok((await check(b, pack(smith.id))).history.length); } finally { await b.close(); }
});
