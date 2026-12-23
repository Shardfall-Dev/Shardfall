/* Text through the real server and database: refused or cleaned at the door, stored as whole characters whatever the world holds
   in memory, and saves that go on (shared/protocol.js goodText, server/src/db/json.ts, server/src/world/living.ts). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, sleep, type TestServer } from './helpers';

let srv: TestServer;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters', SMILE = '😀', HALF = SMILE[0];
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string, book = false) {
  const u = await signUp(srv), ch = (await u.c.post(R, creation(uniq(tag)))).json.character; let item = '';
  if (book) item = (await srv.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1,'pack',null,0,'book',1,'{}') returning id`, [ch.id])).rows[0].id;
  const { w } = await WsClient.open(srv, u.c); w!.send('hello', { characterId: ch.id }); await w!.wait(m => m.type === 'welcome', 15000);
  srv.app.world.actors.get(ch.id)!.gh = { s: 0, end: 'veteran' } as any;
  return { ch, item, w: w! };
}
const ask = async (w: WsClient, type: string, p: object) => { const id = w.send(type, p) as any; return w.wait((m: any) => m.id === id, 8000); };
const act = (id: string) => srv.app.world.actors.get(id)!;
const pages = async (item: string) => (await srv.db.query('select props from game.items where id = $1', [item])).rows[0]?.props.pages;

test('a book keeps what was written; a message that is not whole characters changes nothing', async () => {
  const a = await player('Scribe', true);
  assert.equal((await ask(a.w, 'item', { op: 'bookwrite', item: a.item, page: 0, text: 'Well met ' + SMILE })).p.k, 'saved');
  assert.deepEqual(await pages(a.item), ['Well met ' + SMILE]);
  const r = await ask(a.w, 'item', { op: 'bookwrite', item: a.item, page: 0, text: 'x' + HALF }); assert.equal(r.type, 'error'); assert.equal(r.p.code, 'bad_payload');
  assert.equal((await ask(a.w, 'item', { op: 'booktitle', item: a.item, text: 'My travels' })).p.k, 'saved', 'the next command is taken');
  assert.deepEqual(await pages(a.item), ['Well met ' + SMILE]); a.w.close();
});

test('items are stored with the text they hold, then looted as usual', async () => {
  const v = await player('Owner', true), k = await player('Looter'), W = srv.app.world as any, va = act(v.ch.id) as any, ka = act(k.ch.id) as any;
  const book = va.ch.pack.items.find((i: any) => i.sid === v.item || i.id === 'book'); book.pages = ['x' + HALF]; va.ch.pack.ver++;
  assert.equal(await (srv.app.gateway as any).saveItems(va), true); assert.deepEqual(await pages(v.item), ['x']);
  const pop = W.populations.get(va.realmId), prot = pop.prot; pop.prot = () => false; W.die(va, ka.info.name, ka); pop.prot = prot;
  await sleep(600); const body = [...W.remains.values()].find((x: any) => x.owner === v.ch.id) as any; assert.ok(body.cont.items.length > 3);
  assert.equal((await ask(k.w, 'item', { op: 'takeall', from: body.nid })).p.k, 'saved'); assert.equal(body.cont.items.length, 0);
  assert.equal((await srv.db.query('select character_id from game.items where id = $1', [v.item])).rows[0].character_id, k.ch.id);
  assert.equal(srv.app.gateway.degraded().degraded, false); v.w.close(); k.w.close();
});

test('the realm is stored with the text its notices hold', async () => {
  const living = srv.app.living!, W = srv.app.world as any; await living.save(); const e0 = living.stats.saveErrors, s0 = living.stats.saves;
  W.boardsOf('anniabreen').posts.push({ id: 999, town: 'quay', at: W.wall(), exp: W.wall() + 9e6, title: 'Hi' + HALF, body: 'x', by: 'Someone', who: crypto.randomUUID(), acct: crypto.randomUUID() });
  await living.save(); assert.equal(living.stats.saveErrors, e0); assert.equal(living.stats.saves, s0 + 1);
  assert.match(JSON.stringify((await srv.db.query("select data from game.world_state where key = 'boards'")).rows[0].data), /"Hi"/);
  W.boardsOf('anniabreen').posts.length = 0;
});

test('a row the database refuses holds back only itself', async () => {
  const living = srv.app.living!; await living.save();
  const sys = (living as any).realms.get('anniabreen').systems.find((s: any) => s.key === 'boards'), snap = sys.snapshot;
  await srv.db.query("alter table game.world_state add constraint test_boards check (key <> 'boards' or not data ? 'odd')");
  const at = async () => Object.fromEntries((await srv.db.query('select key, saved_at from game.world_state')).rows.map((r: any) => [r.key, +r.saved_at])), was = await at();
  try {
    sys.snapshot = () => ({ odd: 1 }); await sleep(30); srv.app.world.setDice(12345); await living.save();
    const now = await at(); assert.equal(now.boards, was.boards); assert.ok(now.core > was.core, 'the realm went on being saved');
  } finally { sys.snapshot = snap; await srv.db.query('alter table game.world_state drop constraint test_boards'); }
  const s0 = living.stats.saves; await living.save(); assert.equal(living.stats.saves, s0 + 1);
});

test('a report carries what was heard', async () => {
  const b = await player('Speaker'), r = await player('Reporter'); await sleep(200);
  b.w.send('say', { t: 'you there ' + SMILE }); await sleep(300);
  const heard = (srv.app.gateway as any).presence.get(r.ch.id).heard; heard.push({ at: Date.now(), id: b.ch.id, name: b.ch.name, t: 'cut ' + HALF });
  assert.equal((await ask(r.w, 'help', { op: 'page', cat: 'harass', text: 'they were rude to me', about: b.ch.id })).p.k, 'help');
  const ctx = JSON.stringify((await srv.db.query('select context from game.help_pages where character_id = $1', [r.ch.id])).rows[0].context);
  assert.ok(ctx.includes('you there ' + SMILE), ctx); assert.ok(ctx.includes('cut '), ctx); b.w.close(); r.w.close();
});

test('/api/ready says when saving is behind, for the world and for a character, and when it is well again; both endpoints stay 200', async () => {
  const a = await player('Waiter'), living = srv.app.living!, g = srv.app.gateway as any, chars = srv.app.chars as any;
  const read = async () => { const [r, h] = await Promise.all(['/api/ready', '/api/health'].map(p => fetch(srv.base + p))); assert.equal(r.status, 200); assert.equal(h.status, 200); return (await r.json() as any).saving; };
  await living.save(); assert.equal((await read()).behind, false);
  const inv = chars.saveInventory; chars.saveInventory = async () => { throw new Error('refused'); };
  try {
    assert.equal(await g.saveItems(act(a.ch.id)), false); let s = await read(); assert.equal(s.behind, false, 'a moment is not an alarm');
    g.failingSince.set('items ' + a.ch.id, Date.now() - 121_000); s = await read(); assert.equal(s.behind, true); assert.ok(s.oldestMs > 120_000);
  } finally { chars.saveInventory = inv; }
  assert.equal(await g.saveItems(act(a.ch.id)), true); let s = await read(); assert.equal(s.behind, false); assert.equal(s.oldestMs, 0);
  const store = (living as any).store, save = store.save; store.save = async () => { throw new Error('refused'); };
  try { await living.save(); await living.save(); s = await read(); assert.equal(s.behind, true); assert.equal(s.degraded, true); assert.equal(s.world.notWhole, 2); } finally { store.save = save; }
  await living.save(); s = await read(); assert.equal(s.behind, false); assert.equal(s.degraded, false); a.w.close();
});
