/* PL-05-02 adversarial security audit (docs/security/PL05_AUDIT_2026-12-17.md): regression tests for the confirmed findings,
   over the real server and database. Each test names its finding (F-xx in the audit). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, untilDeletable, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';

const GM_PW = 'test-only-gm-password';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 15 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }
const accountOf = async (id: string) => (await srv.db.query('select account_id from game.characters where id = $1', [id])).rows[0].account_id as string;

test('F-01: a character in the world, or still being saved, is not deleted; deleting it no longer pulls the body out of a fight', async () => {
  const a = await player('Fighter'), o = await player('Witness');
  const O = await join(o); const A = await join(a);
  const del = await a.c.post(`/api/characters/${a.ch.id}/delete`, { confirmName: a.ch.name });
  assert.equal(del.status, 409, del.text); assert.equal(del.json.error.code, 'in_world');
  assert.ok(srv.app.world.actors.has(a.ch.id), 'the body is still in the world'); assert.equal(A.closed, null, 'and still playing');
  assert.equal((await a.c.post(`/api/characters/${a.ch.id}/restore`)).status, 404, 'nothing to restore');
  A.close(); await untilDeletable(srv, a.ch.id);
  assert.equal((await a.c.post(`/api/characters/${a.ch.id}/delete`, { confirmName: a.ch.name })).status, 200, 'after it has left');
  O.close();
});

test('F-02: an item write that waited on a delete is refused whole: items and progress never come apart', async () => {
  const a = await player('Racer'); const id = a.ch.id;
  const before = (await srv.db.query('select id, item_def, qty from game.items where character_id = $1 order by id', [id])).rows;
  const snap = await srv.app.chars.snapshot(await accountOf(id), id); assert.ok(snap);
  // the delete holds the character's row lock (as chars.remove does) while a write for the character arrives
  const del = await srv.db.connect();
  try {
    await del.query('begin'); await del.query('update game.characters set deleted_at = now(), purge_after = now() + interval \'7 days\' where id = $1', [id]);
    const extra = { id: crypto.randomUUID(), container: 'pack', slot: null, position: null, item_def: 'gold', qty: 5000, props: {} };
    const rows = before.map((r: any) => ({ id: r.id, container: 'pack', slot: null, position: null, item_def: r.item_def, qty: r.qty, props: {} })).concat([extra as any]);
    const write = srv.app.chars.saveInventory(id, rows as any, { hp: 1, mana: 1, ghost: false, skills: {}, str: 10, dex: 10, int: 10, quests: { claimed: ['x'] } } as any, null);
    const settled = write.then(() => 'saved', (e: Error) => 'refused: ' + e.message);
    await sleep(300); await del.query('commit');
    assert.match(await settled, /^refused: .*deleted/);
  } finally { del.release(); }
  const after = (await srv.db.query('select id, item_def, qty from game.items where character_id = $1 order by id', [id])).rows;
  assert.deepEqual(after, before, 'not one item written');
  assert.equal((await srv.db.query('select quests from game.characters where id = $1', [id])).rows[0].quests.claimed, undefined);
});

test('F-03: a murder reported after the killer left the world still counts, once, and comes back with the killer', async () => {
  const v = await player('Victim'), k = await player('Killer');
  const V = await join(v); const W = srv.app.world, va = W.actors.get(v.ch.id)!;
  // the killer is not in the world (left from its secure camp right after the kill); the victim's ghost holds the report
  const key = v.ch.id + '@' + Math.round(W.now * 100);
  (va as any).report = { key, at: W.now, list: [{ id: k.ch.id, name: k.ch.name }] };
  V.send('law', { op: 'report', id: k.ch.id });
  const m = await V.wait(x => x.type === 'combat' && x.p.k === 'law' && x.p.ph === 'reported'); assert.ok(m);
  const counts = async () => (await srv.db.query('select law from game.characters where id = $1', [k.ch.id])).rows[0].law.counts || [];
  const end = Date.now() + 5000; while ((await counts()).length < 1 && Date.now() < end) await sleep(100);
  assert.equal((await counts()).length, 1, 'one count on the killer\'s row');
  // the same death cannot be reported twice
  (va as any).report = { key, at: W.now, list: [{ id: k.ch.id, name: k.ch.name }] };
  V.send('law', { op: 'report', id: k.ch.id }); await V.wait(x => x.type === 'combat' && x.p.k === 'law' && x.p.ph === 'reported'); await sleep(500);
  assert.equal((await counts()).length, 1, 'counted once per death');
  const K = await join(k);
  assert.equal(W.lawOf('anniabreen').counts(k.ch.id, W.now).long, 1, 'the killer carries it in the world');
  K.close(); V.close();
});

test('F-04: the GM password hash runs only for allow-listed accounts, one at a time', async () => {
  const gm = await player('Warden'), other = await player('Pretender');
  const cfg: any = srv.app.cfg; const was = cfg.gm.accounts; cfg.gm.accounts = new Set([await accountOf(gm.ch.id)]);
  try {
    const slow = gm.c.post('/api/gm/login', { password: 'wrong-guess' });   // a hash under way
    await sleep(5);
    const out = await other.c.post('/api/gm/login', { password: GM_PW });
    assert.equal(out.status, 403, out.text); assert.equal(out.json.error.code, 'gm_denied', 'refused without waiting for (or queueing behind) a hash');
    const busy = await gm.c.post('/api/gm/login', { password: GM_PW });
    assert.equal(busy.status, 429, busy.text); assert.equal(busy.json.error.code, 'gm_busy');
    assert.equal((await slow).status, 403);
    assert.equal((await gm.c.post('/api/gm/login', { password: GM_PW })).status, 200, 'then the right password works');
  } finally { cfg.gm.accounts = was; }
});

test('F-05: /api/ready shares one database probe however often it is asked', async () => {
  const db: any = srv.app.db, q = db.query.bind(db); let probes = 0;
  db.query = (...args: any[]) => { if (typeof args[0] === 'string' && args[0].startsWith('select 1 from game.realms')) probes++; return q(...args); };
  try {
    await sleep(5100);   // past the last probe's life
    const rs = await Promise.all(Array.from({ length: 40 }, () => fetch(srv.base + '/api/ready')));
    assert.ok(rs.every(r => r.status === 200 || r.status === 503));
    assert.ok(probes <= 1, 'probes: ' + probes);
  } finally { db.query = q; }
});

test('F-06: names that pass for staff or the king, or mix scripts, are refused at creation', async () => {
  const u = await signUp(srv);
  for (const name of ['Game Master', 'GM Halden', 'Lord Scottish', 'Admin', '\u0410smax']) {
    const r = await u.c.post(R, creation(name)); assert.equal(r.status, 400, name + ': ' + r.text); assert.equal(r.json.error.code, 'invalid_character');
  }
  assert.equal((await u.c.post(R, creation(uniq('Halden')))).status, 201);
});

test('F-07: character creation is limited per address, not per made-up cookie (runs last: it spends this address\'s budget)', async () => {
  let limited = 0;
  for (let i = 0; i < 70; i++) {
    const r = await fetch(srv.base + R, { method: 'POST', headers: { 'content-type': 'application/json', origin: srv.origin, 'x-shardfall': '1', cookie: 'sf_session=' + crypto.randomBytes(20).toString('hex') }, body: JSON.stringify(creation('Nobody')) });
    if (r.status === 429) limited++;
  }
  assert.ok(limited > 0, 'a fresh cookie each time does not buy a fresh budget');
});
