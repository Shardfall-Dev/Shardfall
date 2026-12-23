/* Living wilderness stage 1: a stale inventory snapshot must not take another character's item.
   Use actual item rows and the same fenced write boundaries as the gateway. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { ItemRow } from '../../server/src/characters/service';
import { Ledger } from '../../server/src/world/ledger';
import { startServer, creation, type TestServer } from './helpers';

const realm = 'anniabreen';
async function character(s: TestServer, name: string): Promise<string> {
  const session = await s.app.sessions.create({ user: { id: randomUUID() }, access_token: 'x', refresh_token: 'x',
    expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  return (await s.app.chars.create(session.accountId, realm, creation(name), null)).character.id;
}

test('item custody: only a joint write moves a held UUID, with one destination and one journal entry', async t => {
  const s = await startServer(); t.after(() => s.close());
  const chars = s.app.chars, fence = { realmId: realm, epoch: s.app.living!.info().realm.find(r => r.id === realm)!.epoch };
  const rows = async (id: string) => (await s.db.query<ItemRow>(
    'select id, container, slot, position, item_def, qty, props from game.items where character_id = $1 order by id', [id])).rows;
  const a = await character(s, 'Corin'), b = await character(s, 'Taryn'), c = await character(s, 'Rowan');
  const left = await rows(a), right = await rows(b), other = await rows(c);
  const piece = left.find(i => i.container === 'pack' && i.item_def !== 'gold')!;
  assert.ok(piece);
  const entry = new Ledger().entry({ realm, op: 'trade', actor: a,
    items: [{ sid: piece.id, def: piece.item_def, qty: piece.qty, from: a, to: b }] });
  const receipts = async () => (await s.db.query('select 1 from game.econ_journal where tx_id = $1', [entry.tx])).rowCount;
  const side = (id: string, rows: ItemRow[]) => ({ id, rows, progress: undefined });
  const received = side(b, [...right, piece]), sent = side(a, left.filter(i => i.id !== piece.id));
  const collision = { code: '23505', constraint: 'items_pkey', message: new RegExp(`^item custody conflict: .*${piece.id}`) };

  await assert.rejects(chars.saveInventory(b, received.rows, undefined, fence, undefined, [entry]), collision);
  await assert.rejects(chars.saveTrade([received, side(c, other)], fence, undefined, [entry]), collision);
  await assert.rejects(chars.saveTrade([side(a, left), received], fence, undefined, [entry]), collision);
  assert.deepEqual(await rows(a), left); assert.deepEqual(await rows(b), right); assert.deepEqual(await rows(c), other);
  assert.equal(await receipts(), 0, 'a failed transfer rolled back its journal too');

  // Receiving side first, then the same snapshot retried in reverse order after a lost reply.
  await chars.saveTrade([received, sent], fence, undefined, [entry]);
  await chars.saveTrade([sent, received], fence, undefined, [entry]);
  assert.equal(await receipts(), 1);
  await assert.rejects(chars.saveInventory(a, left, undefined, fence), collision);
  assert.deepEqual(await rows(a), sent.rows);
  assert.deepEqual((await rows(b)).filter(i => i.id === piece.id), [piece]);
});

test('two saves claiming a fresh UUID concurrently leave exactly one holder and one receipt', async t => {
  const s = await startServer(); t.after(() => s.close());
  const fence = { realmId: realm, epoch: s.app.living!.info().realm.find(r => r.id === realm)!.epoch };
  const ids = [await character(s, 'Edric'), await character(s, 'Alden')];
  const sid = randomUUID();
  const claims = await Promise.all(ids.map(async id => {
    const rows = (await s.db.query<ItemRow>('select id, container, slot, position, item_def, qty, props from game.items where character_id = $1', [id])).rows;
    rows.push({ id: sid, container: 'pack', slot: null, position: rows.length, item_def: 'bandage', qty: 1, props: {} });
    const entry = new Ledger().entry({ realm, op: 'item.take', actor: id, items: [{ sid, def: 'bandage', qty: 1, to: id }] });
    return { id, rows, entry };
  }));
  const results = await Promise.allSettled(claims.map(x => s.app.chars.saveInventory(x.id, x.rows, undefined, fence, undefined, [x.entry])));
  const won = results.findIndex(r => r.status === 'fulfilled');
  assert.ok(won >= 0);
  const lost = results[1 - won];
  assert.ok(lost.status === 'rejected' && lost.reason.constraint === 'items_pkey');
  assert.deepEqual((await s.db.query('select character_id from game.items where id = $1', [sid])).rows, [{ character_id: ids[won] }]);
  assert.deepEqual((await s.db.query('select tx_id from game.econ_journal where tx_id = any($1::uuid[])', [claims.map(x => x.entry.tx)])).rows,
    [{ tx_id: claims[won].entry.tx }]);
});
