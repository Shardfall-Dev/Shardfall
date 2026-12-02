/* SF-QA-004: one character per WebSocket connection, even when hello messages race.
   Before the fix, hello() checked c.characterId and only then awaited the character snapshot, so two hellos sent back to back on
   one socket both passed the check: two characters were attached to one connection (two presence entries, two world actors),
   or the second took over the first and closed its own socket. Closing the socket then cleaned up only the last character; the
   other stayed present, pointing at the dead connection.
   These tests run the real server, the real WebSocket and the local PostgreSQL. The snapshot can be held back per character
   (gate) to force each order of resolution. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import P = require('../../shared/protocol');

let srv: TestServer;
const R1 = 'anniabreen', R2 = 'qa004vale';
before(async () => {
  srv = await startServer();
  await srv.db.query(`insert into game.realms (id, name, status) values ($1, 'QA vale', 'open') on conflict do nothing`, [R2]);
});
after(async () => { await srv?.close(); });

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function newChar(c: Client, realm: string, tag: string) {
  const r = await c.post(`/api/realms/${realm}/characters`, creation(uniq(tag)));
  assert.equal(r.status, 201, 'character created: ' + r.text); return r.json.character;
}
async function account() { return (await signUp(srv)).c; }
async function socket(c: Client) { const { w } = await WsClient.open(srv, c); assert.ok(w, 'upgrade accepted'); return w!; }

const gw = () => srv.app.gateway as any;
/* what the server holds for one account: presence entries and world actors */
function held(accountId: string) {
  const entries = [...gw().presence.values()].filter((e: any) => e.accountId === accountId);
  const actors = [...srv.app.world.actors.values()].filter((a: any) => a.accountId === accountId);
  return { entries, actors };
}
async function accountOf(c: Client, chId: string) { return (await srv.db.query('select account_id from game.characters where id = $1', [chId])).rows[0].account_id as string; }

/* hold the character snapshot of chosen characters until released (the database read itself still runs) */
function gate(ids: string[]) {
  const chars = srv.app.chars as any; const orig = chars.snapshot;
  const open = new Map<string, () => void>(); const held = new Map<string, Promise<void>>(); const reached = new Map<string, () => void>(); const arrived = new Map<string, Promise<void>>();
  for (const id of ids) { held.set(id, new Promise<void>(r => open.set(id, r))); arrived.set(id, new Promise<void>(r => reached.set(id, r))); }
  chars.snapshot = async function (accountId: string, id: string) {
    const ch = await orig.call(chars, accountId, id);
    if (held.has(id)) { reached.get(id)!(); await held.get(id); }
    return ch;
  };
  return { release: (id: string) => open.get(id)!(), arrived: (id: string) => arrived.get(id)!, restore: () => { chars.snapshot = orig; } };
}
const welcomes = (w: WsClient) => w.msgs.filter(m => m.type === 'welcome');
const errors = (w: WsClient, code: string) => w.msgs.filter(m => m.type === 'error' && m.p.code === code);

/* after the socket closes, no presence entry may still point at it, and at most one character is left in grace */
async function closeAndCheck(w: WsClient, accountId: string) {
  const conn = [...gw().conns].find((c: any) => c.accountId === accountId);
  w.close(); await w.waitClose(); await sleep(200);
  const { entries } = held(accountId);
  assert.ok(entries.length <= 1, 'at most one character of this connection stays (in reconnect grace); got ' + entries.length);
  for (const e of entries) assert.notEqual(e.conn, conn, 'no presence entry still points at the closed connection');
  for (const e of entries) assert.equal(e.conn, null);
}

test('two hellos sent back to back on one socket attach exactly one character (same realm, no gate)', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Race'), b = await newChar(c, R1, 'Rival'); const acc = await accountOf(c, a.id);
  const w = await socket(c);
  w.send('hello', { characterId: a.id }); w.send('hello', { characterId: b.id });
  await w.wait(m => m.type === 'welcome'); await sleep(300);
  assert.equal(w.closed, null, 'the connection is not closed by its own second hello');
  assert.equal(welcomes(w).length, 1, 'one welcome'); assert.equal(errors(w, 'already_joined').length, 1, 'the second hello is refused');
  const { entries, actors } = held(acc);
  assert.equal(entries.length, 1, 'one presence entry'); assert.equal(actors.length, 1, 'one world actor');
  assert.equal(entries[0].characterId, welcomes(w)[0].p.character.id);
  await closeAndCheck(w, acc);
});

for (const order of [['A', 'B'], ['B', 'A']] as const) for (const realms of ['same', 'different'] as const) {
  test(`deferred snapshots resolved ${order.join(' then ')}, ${realms} realm: the first hello wins, the other is refused`, async () => {
    const c = await account(); const a = await newChar(c, R1, 'Alpha'), b = await newChar(c, realms === 'same' ? R1 : R2, 'Beta'); const acc = await accountOf(c, a.id);
    const ids: Record<string, string> = { A: a.id, B: b.id };
    const g = gate([a.id, b.id]);
    try {
      const w = await socket(c);
      w.send('hello', { characterId: a.id }); w.send('hello', { characterId: b.id });
      await g.arrived(a.id);
      await Promise.race([g.arrived(b.id), sleep(500)]);     // fixed: B is refused before it reads anything
      g.release(ids[order[0]]); await sleep(150); g.release(ids[order[1]]); await sleep(400);
      assert.equal(w.closed, null, 'the connection stays open');
      assert.equal(welcomes(w).length, 1, 'one welcome'); assert.equal(welcomes(w)[0].p.character.id, a.id, 'the first hello is the one that joins');
      assert.equal(errors(w, 'already_joined').length, 1, 'the second hello is refused');
      const { entries, actors } = held(acc);
      assert.deepEqual(entries.map((e: any) => e.characterId), [a.id], 'one presence entry, for A');
      assert.deepEqual(actors.map((x: any) => x.characterId), [a.id], 'one world actor, for A');
      await closeAndCheck(w, acc);
    } finally { g.restore(); }
  });
}

test('a valid and an invalid hello together: the invalid one changes nothing', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Good'); const acc = await accountOf(c, a.id);
  const other = await account(); const foreign = await newChar(other, R1, 'Theirs');
  const w = await socket(c);
  w.send('hello', { characterId: a.id }); w.send('hello', { characterId: foreign.id });
  await w.wait(m => m.type === 'welcome'); await sleep(300);
  assert.equal(w.closed, null); assert.equal(welcomes(w).length, 1); assert.equal(errors(w, 'already_joined').length, 1);
  assert.equal(held(acc).entries.length, 1); assert.equal(held(acc).actors.length, 1);
  assert.equal(held(await accountOf(other, foreign.id)).entries.length, 0, 'the foreign character is not attached');
  await closeAndCheck(w, acc);

  // invalid first: the connection closes (4003) and nothing is attached, whatever the valid one would have done
  const b = await newChar(c, R1, 'Later'); const w2 = await socket(c);
  w2.send('hello', { characterId: foreign.id }); w2.send('hello', { characterId: b.id });
  assert.equal((await w2.waitClose()).code, P.CLOSE.FORBIDDEN); await sleep(300);
  assert.equal(welcomes(w2).length, 0);
  assert.equal(held(acc).entries.filter((e: any) => e.characterId === b.id).length, 0, 'the valid one did not attach to the closed socket');
  assert.equal(held(acc).actors.filter((x: any) => x.characterId === b.id).length, 0);
});

test('the same hello twice: one welcome, one refusal, one attachment', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Echo'); const acc = await accountOf(c, a.id);
  const w = await socket(c);
  w.send('hello', { characterId: a.id }); w.send('hello', { characterId: a.id });
  await w.wait(m => m.type === 'welcome'); await sleep(300);
  assert.equal(welcomes(w).length, 1); assert.equal(errors(w, 'already_joined').length, 1);
  assert.equal(held(acc).entries.length, 1); assert.equal(held(acc).actors.length, 1);
  await closeAndCheck(w, acc);
});

test('the socket closes while the hello is still loading: nothing is attached', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Gone'); const acc = await accountOf(c, a.id);
  const g = gate([a.id]);
  try {
    const w = await socket(c); w.send('hello', { characterId: a.id }); await g.arrived(a.id);
    w.close(); await w.waitClose(); await sleep(100);
    g.release(a.id); await sleep(300);
    const { entries, actors } = held(acc);
    assert.equal(entries.length, 0, 'no presence entry'); assert.equal(actors.length, 0, 'no world actor');
  } finally { g.restore(); }
});

test('the character is deleted while the hello is still loading: the connection ends and nothing is attached', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Doomed'); const acc = await accountOf(c, a.id);
  const g = gate([a.id]);
  try {
    const w = await socket(c); w.send('hello', { characterId: a.id }); await g.arrived(a.id);
    const del = await c.post(`/api/characters/${a.id}/delete`, { confirmName: a.name }); assert.equal(del.status, 200, 'deleted: ' + del.text);
    g.release(a.id);
    assert.equal((await w.waitClose()).code, P.CLOSE.SESSION_ENDED); await sleep(200);
    assert.equal(welcomes(w).length, 0, 'no welcome for a deleted character');
    assert.equal(held(acc).entries.length, 0); assert.equal(held(acc).actors.length, 0);
  } finally { g.restore(); }
});

test('after a race, a clean reconnect resumes and a takeover still works', async () => {
  const c = await account(); const a = await newChar(c, R1, 'Again'), b = await newChar(c, R1, 'Spare'); const acc = await accountOf(c, a.id);
  const w = await socket(c); w.send('hello', { characterId: a.id }); w.send('hello', { characterId: b.id });
  await w.wait(m => m.type === 'welcome'); await sleep(200);
  w.ws.terminate(); await w.waitClose(); await sleep(300);
  const w2 = await socket(c); w2.send('hello', { characterId: a.id }); const wel = await w2.wait(m => m.type === 'welcome');
  assert.equal(wel.p.resumed, true, 'reconnect within grace resumes');
  assert.equal(held(acc).entries.length, 1); assert.equal(held(acc).actors.length, 1);
  const w3 = await socket(c); w3.send('hello', { characterId: a.id }); await w3.wait(m => m.type === 'welcome');
  assert.equal((await w2.wait(m => m.type === 'kicked')).p.reason, 'taken_over');
  await w2.waitClose(); await sleep(150);
  assert.equal(held(acc).entries.length, 1); assert.equal(held(acc).entries[0].conn, [...gw().conns].find((x: any) => x.accountId === acc && !x.closed));
  assert.equal(held(acc).actors.length, 1);
  await closeAndCheck(w3, acc);
});
