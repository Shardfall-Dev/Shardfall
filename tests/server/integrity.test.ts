/* MP-02-05 over the real gateway and database: item integrity on load (server/src/world/integrity.ts,
   docs/server/ITEM_INTEGRITY.md).
     · a stored row that no longer fits the rules (a qty-3 dagger, a sword worn on the neck, gold "worn" as a bracelet, an item
       id the rules do not know) is moved to game.item_quarantine with its reason when the character enters play, is not in
       what the player is sent, and is never saved again by the character's later writes;
     · gold set aside is a sink in the economy journal, so the supply audit still balances;
     · a load while the character is in the world sets nothing aside (the world holds its items and writes them whole);
     · a GM reads the quarantine at GET /api/gm/quarantine; a player cannot. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, creation, WsClient, Client, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';
import { auditSupply, insertEntries, Ledger } from '../../server/src/world/ledger';
import { INTEGRITY } from '../../server/src/world/integrity';

const RT = '/api/realms/anniabreen/characters', REALM = 'anniabreen';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword('test-only-gm-password', { logN: 14 }) }); });
after(async () => { await srv?.close(); });
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'int-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  return { c, s, ch: made.json.character };
}
async function join(c: Client, id: string) { const { w } = await WsClient.open(srv, c); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); const m = await w!.wait(x => x.type === 'welcome', 8000); return { w: w!, welcome: m }; }
const settle = () => (srv.app.gateway as any).itemQueue as Promise<void>;
const put = (id: string, container: string, slot: string | null, def: string, qty: number) =>
  srv.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty) values ($1, $2, $3, 90, $4, $5) returning id`, [id, container, slot, def, qty]).then(r => r.rows[0].id as string);

test('bad stored rows are quarantined at load, never sent, never saved again; gold set aside is a journalled sink', async () => {
  const p = await player('Crook');
  const ids = {
    dagger: await put(p.ch.id, 'pack', null, 'dagger', 3),
    neck: await put(p.ch.id, 'equip', 'necklace', 'sword', 1),
    gold: await put(p.ch.id, 'equip', 'bracelet', 'gold', 50),
    gone: await put(p.ch.id, 'bank', null, 'no_such_item_x', 1),
  };
  /* the 50 gold arrived outside the game: book it as a reconcile source so the audit starts balanced */
  await insertEntries(srv.db as any, [new Ledger().entry({ realm: REALM, op: 'reconcile', actor: p.ch.id, category: 'reconcile', gold: 50, moves: { [p.ch.id]: 50 } })]);
  const before = INTEGRITY.quarantined;
  const { w, welcome } = await join(p.c, p.ch.id);
  const sent = (welcome.p.character.items as any[]).map(i => i.id);
  for (const k of Object.keys(ids)) assert.equal(sent.includes((ids as any)[k]), false, k + ' is not sent');
  const q = (await srv.db.query(`select item_id, reason, qty, item_def, character_id, realm_id from game.item_quarantine where character_id = $1 order by id`, [p.ch.id])).rows;
  const why = Object.fromEntries(q.map((r: any) => [r.item_id, r.reason]));
  assert.equal(why[ids.dagger], 'stacked non-stackable'); assert.equal(why[ids.neck], 'wrong slot'); assert.equal(why[ids.gold], 'wrong slot'); assert.equal(why[ids.gone], 'unknown item');
  assert.equal(q.length, 4); assert.equal(q[0].realm_id, REALM);
  assert.equal(INTEGRITY.quarantined - before, 4, 'counted');
  const left = (await srv.db.query(`select id from game.items where id = any($1::uuid[])`, [Object.values(ids)])).rowCount; assert.equal(left, 0, 'moved out of game.items');
  const j = (await srv.db.query(`select * from game.econ_journal where actor = $1 and op = 'quarantine'`, [p.ch.id])).rows;
  assert.equal(j.length, 1); assert.equal(Number(j[0].gold), -50); assert.equal(j[0].category, 'quarantine'); assert.equal(j[0].items.length, 4);
  /* the character's later writes never bring them back */
  const purse = (welcome.p.character.items as any[]).find(i => i.itemDef === 'gold' && i.container === 'pack'); assert.ok(purse, 'a starter purse');
  w.send('item', { op: 'drop', item: purse.id, qty: 1 });   // an item write of the whole character
  await new Promise(r => setTimeout(r, 300)); await settle(); await srv.app.living!.save(); await settle();
  assert.equal((await srv.db.query(`select id from game.items where id = any($1::uuid[])`, [Object.values(ids)])).rowCount, 0, 'not saved again');
  const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a));
  w.close();
});

test('a load while the character is in the world sets nothing aside', async () => {
  const p = await player('Stay');
  const { w } = await join(p.c, p.ch.id);
  const bad = await put(p.ch.id, 'pack', null, 'dagger', 2);
  const second = new Client(srv.base); second.cookies = p.c.cookies; second.csrf = p.c.csrf;
  await join(second, p.ch.id);   // takes the character over: it is in the world, so this load reads, it does not quarantine
  assert.equal((await srv.db.query(`select 1 from game.item_quarantine where item_id = $1`, [bad])).rowCount, 0);
  w.close();
});

test('GM reads the quarantine; a player cannot', async () => {
  const gm = await player('Warden'), p = await player('Plain');
  assert.equal((await p.c.get('/api/gm/quarantine')).status, 403);
  await srv.app.sessions.setGm(gm.s.sessionId, true);
  const r = await gm.c.get('/api/gm/quarantine?limit=50'); assert.equal(r.status, 200, r.text);
  assert.ok(r.json.total >= 4); assert.ok(r.json.items.some((x: any) => x.reason === 'stacked non-stackable' && x.itemDef === 'dagger' && x.characterName));
  assert.ok((await srv.db.query(`select 1 from game.audit_events where kind = 'gm.quarantine_read'`)).rowCount);
});
