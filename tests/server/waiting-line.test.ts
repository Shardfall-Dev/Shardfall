/* The waiting line of a full realm on the real server, with bots on a small limit (docs/server/WAITING_LINE.md). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import WebSocket = require('ws');
import { startServer, signUp, creation, sleep, currentRelease, type TestServer, Client } from './helpers';
import P = require('../../shared/protocol');

const open: TestServer[] = [];
after(async () => { for (const s of open) await s.close(); });
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);

/* a player as the page plays it: refused, it takes a place, asks as often as it is told (here: faster) and connects at its turn */
class Bot {
  ws: WebSocket | null = null; ticket = ''; turn: any = null; code = 0; reason = '';
  constructor(public srv: TestServer, public c: Client, public id: string, public ip: string) {}
  post(path: string, body: object = {}, o: any = {}) { return this.c.post(path, body, { ...o, headers: { 'x-forwarded-for': this.ip, ...(o.headers || {}) } }); }
  /* true: in the world; false: refused */
  async enter(): Promise<boolean> {
    const ws = new WebSocket(this.srv.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: this.srv.origin, cookie: this.c.cookieHeader(), 'x-forwarded-for': this.ip } }); ws.on('error', () => {});
    return new Promise(res => {
      ws.on('open', () => ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: this.id, release: currentRelease() } })));
      ws.on('message', (d: any) => { if (JSON.parse(String(d)).type === 'welcome') { this.ws = ws; res(true); } });
      ws.on('close', (code: number, r: Buffer) => { this.code = code; this.reason = String(r); if (this.ws === ws) this.ws = null; res(false); });
    });
  }
  async join() { const r = await this.post('/api/line/join'); this.turn = r.json; if (r.json && r.json.ticket) this.ticket = r.json.ticket; return r; }
  async ask() { const r = await this.post('/api/line/poll', { ticket: this.ticket }); this.turn = r.json; return r; }
  async quit() { const ws = this.ws!; const p = new Promise(r => ws.on('close', r)); ws.close(1000, 'leave'); await p; await sleep(20); }
}
async function bots(srv: TestServer, n: number, tag: string, ip = (i: number) => `192.0.2.${i + 1}`) {
  const out: Bot[] = []; for (let i = 0; i < n; i += 8) out.push(...await Promise.all(Array.from({ length: Math.min(8, n - i) }, async (_, j) => {
    const u = await signUp(srv); const ch = (await u.c.post('/api/realms/anniabreen/characters', creation(uniq(tag)))).json.character; return new Bot(srv, u.c, ch.id, ip(i + j)); })));
  return out;
}
const full = (b: Bot) => b.code === P.CLOSE.TRY_LATER && b.reason === 'server full';

test('24 players for 6 places: everyone gets in by itself, in the order they came; returning players and Game Masters keep theirs', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_CONNECTIONS: '8', WS_RESERVED_PLACES: '2', WS_RESERVED_GM: '1' }); open.push(srv);
  const all = await bots(srv, 26, 'Ln'), late = all.pop()!, gm = all.pop()!, stat = () => (srv.app.gateway.stats() as any).line, now = () => [...(srv.app.gateway as any).conns].filter((o: any) => o.socket.readyState === 1).length;
  const inside = all.slice(0, 6), wait = all.slice(6);
  for (const b of inside) assert.ok(await b.enter());
  for (const [i, b] of wait.entries()) { assert.equal(await b.enter(), false); assert.ok(full(b)); await b.join(); assert.equal(b.turn.state, 'wait'); assert.equal(b.turn.place, i + 1); assert.ok(b.turn.every >= 4000); }
  assert.equal(stat().waiting, 18);
  /* a second page of the same account has the same place */
  const t = wait[3].ticket; await wait[3].join(); assert.equal(wait[3].ticket, t); assert.equal(wait[3].turn.place, 4);
  /* a player who drops comes back over the line, on the reserved place, though somebody of the line has already taken the free one */
  inside[0].ws!.terminate(); await sleep(100); for (const b of wait) await b.ask(); assert.equal(wait[0].turn.state, 'go'); assert.equal(wait[1].turn.place, 2);
  assert.ok(await wait[0].enter()); const j = await inside[0].join(); assert.equal(j.json.state, 'come'); assert.ok(await inside[0].enter()); assert.equal(now(), 7);
  /* a Game Master is not in the line either */
  const G = (srv.app.gateway as any).cfg.gm; G.hash = {}; G.accounts = new Set([(await srv.db.query('select account_id from game.characters where id = $1', [gm.id])).rows[0].account_id]);
  await gm.join(); assert.equal(gm.turn.state, 'come'); assert.ok(await gm.enter()); assert.equal(now(), 8); await gm.quit();
  /* one place frees: nobody but the first gets it, not a newcomer, not one from the middle who does not ask first */
  await inside[1].quit(); await inside[0].quit(); assert.equal(now(), 5);
  assert.equal(await late.enter(), false); assert.ok(full(late), 'a newcomer'); assert.equal(await wait[5].enter(), false); assert.ok(full(wait[5]), 'one from the middle');
  /* the page of the third drops, and is reloaded later: the same place */
  wait[2].ticket = '';
  const playing = [wait[0], ...inside.slice(2)], order: Bot[] = [];
  for (let step = 0; step < 40 && order.length < 17; step++) {
    for (const b of wait.slice(1).filter(x => !order.includes(x)).sort(() => Math.random() - .5)) {
      if (b === wait[2] && !b.ticket) { if (step < 1) continue; await b.join(); assert.equal(b.turn.state === 'go' || b.turn.place <= 2, true); } else await b.ask();
      if (b.turn.state === 'go') { assert.ok(await b.enter(), 'its turn: let in'); order.push(b); playing.push(b); }
      assert.ok(now() <= 6, 'never more than the ordinary places');
    }
    if (playing.length > 5) await playing.shift()!.quit();
  }
  assert.deepEqual(order.map(b => wait.indexOf(b)), wait.slice(1).map((_, i) => i + 1), 'in order');
  assert.equal(stat().waiting, 0); assert.equal(stat().entered, 18); assert.equal(stat().wasted, 0);
});

test('not a way in: sign-in, origin and token are needed, one address holds only so many places, a ticket opens nothing for another', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_CONNECTIONS: '1', WS_RESERVED_PLACES: '0', WS_MAX_PER_IP: '3' }); open.push(srv);
  const [a, b, c, d, e] = await bots(srv, 5, 'Lx', i => i === 0 ? '198.51.100.9' : '203.0.113.7');
  assert.ok(await a.enter());
  assert.equal((await new Client(srv.base).post('/api/line/join')).status, 401);
  assert.equal((await b.post('/api/line/join', {}, { origin: 'https://evil.example' })).status, 403); assert.equal((await b.post('/api/line/join', {}, { csrf: false })).status, 403);
  await b.join(); await c.join(); await d.join(); assert.deepEqual([b, c, d].map(x => x.turn.place), [1, 2, 3]);
  await e.join(); assert.equal(e.turn.state, 'address', 'the fourth of one address'); e.ip = '203.0.113.8'; await e.join(); assert.equal(e.turn.place, 4);
  assert.equal((await a.join()).json.state, 'playing', 'an account that is playing waits for nothing');
  assert.equal((await b.post('/api/line/poll', { ticket: b.ticket }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await b.post('/api/line/poll', { ticket: 'x' })).status, 404); assert.equal((await b.post('/api/line/poll', {})).status, 400); assert.equal((await b.post('/api/line/poll', { ticket: b.ticket, place: 1 })).status, 400);
  await a.quit(); srv.app.gateway.gmKick(a.id);
  /* the fifth holds the first one's ticket: the place it opens is still the first account's */
  e.ticket = b.ticket; await e.ask(); assert.equal(e.turn.state, 'go'); assert.equal(await e.enter(), false); assert.ok(full(e)); assert.ok(await b.enter());
  /* signed out: out of the line */
  await c.post('/api/auth/logout'); assert.equal((await c.ask()).status, 404); await d.ask(); assert.equal(d.turn.place, 1);
  await d.post('/api/line/leave', { ticket: d.ticket }); assert.equal((await d.ask()).status, 404);
});
