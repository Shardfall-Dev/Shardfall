/* Server Items v1 over the real gateway and database: the live inventory after the welcome, equip / unequip / drop / take
   saved to game.items at once, a pile seen by another character, ownership, and forged item messages refused. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';

let srv: TestServer;
before(async () => { srv = await startServer({}); });
after(async () => { await srv?.close(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(RT, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }
const rows = async (id: string) => (await srv.db.query('select id, container, slot, item_def, qty from game.items where character_id = $1 order by id', [id])).rows;
/* MP-03-03: a viewer is told only that remains hold something; it opens them beside them to learn what */
async function look(w: WsClient, nid: number) { w.send('item', { op: 'open', from: nid }); return (await w.wait(m => m.type === 'remains' && m.p.nid === nid && m.p.open, 5000)).p.items as any[]; }
async function cmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(150); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }

test('the live inventory follows the welcome; unequip and equip are saved to the database at once', async () => {
  const a = await player('Keeper'); const { w, welcome } = await join(a);
  assert.equal(welcome.p.authoritative.items, true);
  const inv = await w.wait(m => m.type === 'inv'); assert.ok(Array.isArray(inv.p.pack) && typeof inv.p.equip === 'object');
  const weapon = inv.p.equip.weapon; assert.ok(weapon && weapon.id, 'the starter kit is armed');
  assert.equal(await cmd(w, { op: 'unequip', slot: 'weapon' }), null);
  const inv2 = await w.wait(m => m.type === 'inv' && m.p.equip.weapon === null); assert.ok(inv2.p.pack.some((i: any) => i.id === weapon.id));
  await sleep(300); let r = (await rows(a.ch.id)).find((x: any) => x.id === weapon.id); assert.equal(r.container, 'pack'); assert.equal(r.slot, null);
  assert.equal(await cmd(w, { op: 'equip', item: weapon.id }), null); await sleep(300);
  r = (await rows(a.ch.id)).find((x: any) => x.id === weapon.id); assert.equal(r.container, 'equip'); assert.equal(r.slot, 'weapon');
  w.close();
});

test('drop and take: a pile another character sees; the items move in the database, never duplicated', async () => {
  const a = await player('Dropper'); const b = await player('Finder');
  await srv.db.query(`update game.characters set position = $2 where id = any($1)`, [[a.ch.id, b.ch.id], JSON.stringify({ map: 'anniabreen', town: 'quay', x: 92.5, y: 304.5 })]);
  const A = await join(a); const B = await join(b);
  const inv = await A.w.wait(m => m.type === 'inv'); const thing = inv.p.pack.find((i: any) => i.itemDef === 'bandage') || inv.p.pack[0];
  const before = await rows(a.ch.id); const total = before.length;
  const unitsOf = async (def: string) => Number((await srv.db.query('select coalesce(sum(qty), 0) as n from game.items where character_id = any($1) and item_def = $2', [[a.ch.id, b.ch.id], def])).rows[0].n);
  const units0 = await unitsOf(thing.itemDef);
  assert.equal(await cmd(A.w, { op: 'drop', item: thing.id }), null);
  const seen = await B.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains', 5000);
  assert.equal(seen.p.full, true); assert.equal(seen.p.items, undefined, 'the announcement never lists the contents (MP-03-03)');
  assert.ok((await look(B.w, seen.p.nid)).some((i: any) => i.id === thing.id), 'opened beside it, the finder sees the item');
  await sleep(300); assert.equal((await rows(a.ch.id)).length, total - 1, 'gone from the dropper');
  assert.equal(await cmd(B.w, { op: 'take', from: seen.p.nid, item: thing.id }), null, 'the finder stands on the same spot');
  await sleep(400);
  assert.equal(await unitsOf(thing.itemDef), units0, 'every unit is in the database once: none lost, none duplicated');
  const all = (await srv.db.query('select character_id from game.items where id = $1', [thing.id])).rows;
  assert.ok(all.length <= 1 && (all.length === 0 || all[0].character_id === b.ch.id), 'the dropped stack is the finder\'s, or merged into the finder\'s own stack');
  assert.match(await cmd(A.w, { op: 'take', from: seen.p.nid, item: thing.id }) || '', /gone/, 'it cannot be taken twice');
  A.w.close(); B.w.close(); await sleep(200);
});

test('forged item messages are refused: unknown ids, other people\'s items, bad shapes', async () => {
  const a = await player('Forger'); const b = await player('Victim'); const { w } = await join(a);
  const bItems = await rows(b.ch.id);
  assert.match(await cmd(w, { op: 'equip', item: bItems[0].id }) || '', /gone/, 'someone else\'s item is not yours');
  assert.match(await cmd(w, { op: 'drop', item: crypto.randomUUID() }) || '', /gone/);
  assert.match(await cmd(w, { op: 'takeall', from: 999999 }) || '', /gone/);
  for (const p of [{ op: 'give', item: bItems[0].id }, { op: 'equip', item: 'sword' }, { op: 'drop', item: bItems[0].id, qty: -1 }, { op: 'equip', item: bItems[0].id, owner: a.ch.id }]) {
    const id = w.send('item', p); const e = await w.wait(m => m.type === 'error' && m.id === id); assert.equal(e.p.code, 'bad_payload', JSON.stringify(p));
  }
  assert.deepEqual(await rows(b.ch.id), bItems, 'the victim\'s items are untouched');
  w.close();
});

/* SF-QA-014: two characters split one dropped stack. Each must end with its own rows: no shared id, no ownership taken over
   by the later save, every unit in the database once, and the same after both reconnect (in either order). */
test('SF-QA-014: a stack split between two finders keeps unique ids and both owners in the database, across reconnects', async () => {
  const a = await player('Splitter'); const b = await player('Sharer');
  await srv.db.query(`update game.characters set position = $2 where id = any($1)`, [[a.ch.id, b.ch.id], JSON.stringify({ map: 'anniabreen', town: 'quay', x: 92.5, y: 304.5 })]);
  // a stack of 3 or more from the dropper's kit; the finder holds none of that item, so nothing merges and hides the split
  const stackRow = (await srv.db.query('select id, item_def from game.items where character_id = $1 and container = $2 and qty >= 3 order by qty desc limit 1', [a.ch.id, 'pack'])).rows[0];
  assert.ok(stackRow, 'a stack of 3 or more in the starter kit'); const def = stackRow.item_def;
  await srv.db.query('delete from game.items where character_id = $1 and item_def = $2', [b.ch.id, def]);
  const A = await join(a); const B = await join(b);
  const invA = await A.w.wait(m => m.type === 'inv'); await B.w.wait(m => m.type === 'inv');
  const stack = invA.p.pack.find((i: any) => i.id === stackRow.id); assert.ok(stack);
  const unitsOf = async () => Number((await srv.db.query('select coalesce(sum(qty), 0) as n from game.items where character_id = any($1) and item_def = $2', [[a.ch.id, b.ch.id], def])).rows[0].n);
  const heldA = invA.p.pack.filter((i: any) => i.itemDef === def).reduce((s: number, i: any) => s + i.qty, 0);
  assert.equal(await unitsOf(), heldA);
  assert.equal(await cmd(A.w, { op: 'drop', item: stack.id }), null);
  const pile = await B.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains', 5000);
  assert.ok((await look(B.w, pile.p.nid)).some((i: any) => i.id === stack.id));
  const part = 1;
  assert.equal(await cmd(B.w, { op: 'take', from: pile.p.nid, item: stack.id, qty: part }), null, 'the finder takes part of it');
  assert.equal(await cmd(A.w, { op: 'take', from: pile.p.nid, item: stack.id }), null, 'the dropper takes the rest back');
  await sleep(500);
  const all = (await srv.db.query('select id, character_id, qty from game.items where character_id = any($1) and item_def = $2', [[a.ch.id, b.ch.id], def])).rows;
  const bRows = all.filter((r: any) => r.character_id === b.ch.id);
  assert.equal(bRows.reduce((s: number, r: any) => s + r.qty, 0), part, 'the finder owns the part it took, in the database');
  assert.ok(!bRows.some((r: any) => r.id === stack.id), 'the part has its own id, not the dropped stack\'s');
  assert.equal(await unitsOf(), heldA, 'every unit is in the database once: none lost, none duplicated');
  // reconnect both, in both orders: each sees exactly its own units
  A.w.close(); B.w.close(); await sleep(400);
  for (const order of [[a, b], [b, a]]) {
    const ws: WsClient[] = [];
    for (const p of order) { const J = await join(p); ws.push(J.w); }
    const [i1, i2] = await Promise.all(ws.map(w => w.wait(m => m.type === 'inv')));
    const byChar = new Map([[order[0].ch.id, i1], [order[1].ch.id, i2]]);
    const n = (inv: any) => inv.p.pack.filter((i: any) => i.itemDef === def).reduce((s: number, i: any) => s + i.qty, 0);
    assert.equal(n(byChar.get(a.ch.id)), heldA - part, 'the dropper has the rest after reconnecting');
    assert.equal(n(byChar.get(b.ch.id)), part, 'the finder has its part after reconnecting');
    const ids = [...i1.p.pack, ...i2.p.pack, ...Object.values(i1.p.equip), ...Object.values(i2.p.equip)].filter(Boolean).map((i: any) => i.id);
    assert.equal(new Set(ids).size, ids.length, 'no id is shown to both characters');
    for (const w of ws) w.close(); await sleep(400);
  }
});
