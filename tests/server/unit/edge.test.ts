/* The connection edge (server/src/realtime/edge.ts, PROTOTYPE, docs/server/SCALE_500.md): a socket handed to an edge process
   behaves, for the gateway and for the player, as the one it replaces. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import { EdgeLinks, EdgeSocket } from '../../../server/src/realtime/edge';

const log = { info() {}, warn() {}, error() {} };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await wait(5); } };

async function rig(count = 1) {
  const links = new EdgeLinks(count, log, 65536);
  const wss = new WebSocketServer({ noServer: true }); const server = http.createServer();
  const served: any[] = [];
  server.on('upgrade', (req, sock, head) => wss.handleUpgrade(req, sock, head, ws => { const s = links.adopt(ws) as any; s.send('first'); served.push(s); }));   // 'first' is said before the edge has the socket
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok));
  const port = (server.address() as any).port;
  const client = async () => { const c = new WebSocket('ws://127.0.0.1:' + port); const got: string[] = []; c.on('message', d => got.push(d.toString())); await new Promise((ok, no) => { c.on('open', ok); c.on('error', no); }); return { c, got }; };
  return { links, served, client, wss, close: async () => { links.stop(); server.close(); await wait(50); } };
}

test('edge: a handed-over socket carries messages both ways, in order', async () => {
  const r = await rig(); const { c, got } = await r.client();
  await until(() => r.served.length === 1); const s = r.served[0]; assert.ok(s instanceof EdgeSocket); assert.equal(s.readyState, 1);
  assert.equal(r.wss.clients.size, 0);   // the ws object of this process is over; the connection is not
  const heard: string[] = []; s.on('message', (d: Buffer, bin: boolean) => { assert.equal(bin, false); heard.push(d.toString()); });
  for (let i = 0; i < 300; i++) s.send('m' + i); s.send('Zażółć gęślą jaźń ✓'); r.links.flush();
  c.send('hello'); c.send(JSON.stringify({ type: 'move', p: 'ż' }));
  await until(() => got.length === 302 && heard.length === 2);
  assert.equal(got[0], 'first'); for (let i = 0; i < 300; i++) assert.equal(got[i + 1], 'm' + i); assert.equal(got[301], 'Zażółć gęślą jaźń ✓');
  assert.deepEqual(heard, ['hello', JSON.stringify({ type: 'move', p: 'ż' })]);
  let pong = 0; s.on('pong', () => pong++); s.ping(); await until(() => pong === 1);
  c.close(); await r.close();
});

test('edge: closes are told both ways with their codes', async () => {
  const r = await rig(); const a = await r.client(), b = await r.client();
  await until(() => r.served.length === 2); const [sa, sb] = r.served;
  let aCode = 0, bCode = 0, cCode = 0, cWhy = '';
  sa.on('close', (code: number) => { aCode = code; }); a.c.close(4001, 'bye');
  b.c.on('close', (code, why) => { cCode = code; cWhy = why.toString(); }); sb.on('close', (code: number) => { bCode = code; });
  sb.send('last'); sb.close(4003, 'too many'); assert.equal(sb.readyState, 2); sb.send('never');
  await until(() => aCode === 4001 && cCode === 4003 && bCode === 4003);
  assert.equal(cWhy, 'too many'); assert.deepEqual(b.got, ['first', 'last']); assert.equal(sa.readyState, 3); assert.equal(sb.readyState, 3);
  await r.close();
});

test('edge: a lost edge closes its players, new ones stay on the thread, and a new edge takes over', async () => {
  const r = await rig(); const a = await r.client();
  await until(() => r.served.length === 1); const sa = r.served[0]; let code = 0, gone = 0; sa.on('close', (c: number) => { code = c; }); a.c.on('close', () => gone++);
  await until(() => a.got.length === 1);
  process.kill(((r.links as any).links[0].child.pid) as number, 'SIGKILL');
  await until(() => code === 1006 && gone === 1);
  const b = await r.client(); await until(() => r.served.length === 2);
  assert.ok(!(r.served[1] instanceof EdgeSocket)); await until(() => b.got.length === 1);   // no edge: the plain socket, as today
  await wait(1200);
  const c = await r.client(); await until(() => r.served.length === 3);
  assert.ok(r.served[2] instanceof EdgeSocket); await until(() => c.got.length === 1);
  b.c.close(); c.c.close(); await r.close();
});

test('edge: stopping says goodbye to the players and ends the process', async () => {
  const r = await rig(2); const a = await r.client(), b = await r.client();
  await until(() => r.served.length === 2); assert.deepEqual(r.links.stats().map(x => x!.players), [1, 1]);
  await until(() => a.got.length === 1 && b.got.length === 1);
  let closed = 0; a.c.on('close', () => closed++); b.c.on('close', () => closed++);
  const pids = (r.links as any).links.map((l: any) => l.child.pid as number);
  r.served[0].send('kicked'); r.served[0].close(1001, 'server restart'); await r.close();
  await until(() => closed === 2); assert.deepEqual(a.got, ['first', 'kicked']);
  await until(() => pids.every((p: number) => { try { process.kill(p, 0); return false; } catch { return true; } }));
});
