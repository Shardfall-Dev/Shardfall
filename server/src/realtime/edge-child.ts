/* The connection edge's process (edge.ts): it holds players' sockets for the world process, which started it. It frames and
   relays; it has no game state and decides nothing. The world's records arrive on fd 4, the sockets on the IPC channel. */
import net from 'node:net';
import WebSocket from 'ws';

const HEAD = 9, TEXT = 1, CLOSE = 2, TERMINATE = 3, PING = 4, BINARY = 5, PONG = 6, CLOSED = 7, BUFFERED = 8, READY = 9;
const MAX_RECORD = 4 << 20, HARD_BUFFERED = 4 << 20;   // a socket this far behind is cut even if the world has not said so

const pipe = new net.Socket({ fd: 4, readable: true, writable: true });
const conns = new Map<number, any>();
let out = Buffer.allocUnsafeSlow(1 << 16), n = 0, due = false, rest: Buffer | null = null, ending = false;

function rec(id: number, type: number, p: Buffer | null) {
  const len = p ? p.length : 0;
  if (n + HEAD + len > out.length) { const b = Buffer.allocUnsafeSlow(Math.max(out.length * 2, n + HEAD + len)); out.copy(b, 0, 0, n); out = b; }
  out.writeUInt32LE(id, n); out[n + 4] = type; out.writeUInt32LE(len, n + 5); if (p) p.copy(out, n + HEAD);
  n += HEAD + len;
  if (!due) { due = true; setImmediate(flush); }
}
function flush() {
  due = false; if (!n || pipe.destroyed) { n = 0; return; }
  pipe.write(out.subarray(0, n)); n = 0;
  if (pipe.writableLength !== 0) out = Buffer.allocUnsafeSlow(out.length);
}
const u16 = (v: number) => { const b = Buffer.allocUnsafe(2); b.writeUInt16LE(v & 0xffff, 0); return b; };
const u32 = (v: number) => { const b = Buffer.allocUnsafe(4); b.writeUInt32LE(v >>> 0, 0); return b; };

process.on('message', (m: any, sock: any) => {
  if (!m || m.t !== 'open') return;
  if (!sock) { rec(m.id, CLOSED, u16(1006)); return; }   // it closed on the way
  const ws: any = new (WebSocket as any)(null, undefined, { autoPong: true, closeTimeout: 30000 });
  ws.sfId = m.id; ws.sfTold = 0; ws.sfCork = 0;
  ws.on('message', (data: Buffer, bin: boolean) => rec(m.id, bin ? BINARY : TEXT, data));
  ws.on('pong', () => rec(m.id, PONG, null));
  ws.on('close', (code: number) => { conns.delete(m.id); rec(m.id, CLOSED, u16(code || 1006)); if (ending && !conns.size) process.exit(0); });
  ws.on('error', () => { /* the close follows */ });
  conns.set(m.id, ws);
  ws.setSocket(sock, m.head ? Buffer.from(m.head, 'base64') : Buffer.alloc(0), { maxPayload: m.maxPayload, allowSynchronousEvents: true });
  rec(m.id, READY, null);
});

let gen = 0;
pipe.on('data', (chunk: Buffer) => {
  const b = rest ? Buffer.concat([rest, chunk]) : chunk; rest = null; let o = 0; gen++;
  const corked: any[] = [];
  while (b.length - o >= HEAD) {
    const len = b.readUInt32LE(o + 5); if (len > MAX_RECORD) return end(1011);
    if (b.length - o - HEAD < len) break;
    const id = b.readUInt32LE(o), type = b[o + 4], p = b.subarray(o + HEAD, o + HEAD + len); o += HEAD + len;
    const ws = conns.get(id); if (!ws) continue;
    try {
      if (type === TEXT) {
        if (ws.readyState !== 1) continue;
        const raw = ws._socket; if (raw && ws.sfCork !== gen) { ws.sfCork = gen; raw.cork(); corked.push(raw); }   // a batch's frames to one player leave in one write
        ws.send(p, { binary: false });
      } else if (type === CLOSE) ws.close(p.readUInt16LE(0), p.subarray(2));
      else if (type === TERMINATE) ws.terminate();
      else if (type === PING) { if (ws.readyState === 1) ws.ping(); }
    } catch { try { ws.terminate(); } catch { /* */ } }
  }
  for (const raw of corked) raw.uncork();
  if (o < b.length) rest = b.subarray(o);
});

/* how far behind each player's socket is: the world closes a slow consumer by its own rule (gateway.ts MAX_BUFFERED) */
setInterval(() => {
  for (const ws of conns.values()) {
    const amt = ws.readyState === 1 ? ws.bufferedAmount : 0;
    if (amt > HARD_BUFFERED) { ws.terminate(); continue; }
    if (amt !== ws.sfTold && (amt > 16384 || ws.sfTold)) { ws.sfTold = amt > 16384 ? amt : 0; rec(ws.sfId, BUFFERED, u32(ws.sfTold)); }
  }
}, 100).unref();

/* the world is gone or stopping: say goodbye and end */
function end(code: number) {
  if (ending) return; ending = true;
  for (const ws of conns.values()) { try { if (ws.readyState === 1) ws.close(code, 'server restart'); } catch { /* */ } }
  if (!conns.size) process.exit(0);
  setTimeout(() => process.exit(0), 3000);
}
pipe.on('end', () => end(1001));
pipe.on('error', () => end(1001));
pipe.on('close', () => end(1001));
process.on('disconnect', () => { setTimeout(() => end(1001), 200); });   // the pipe's last records first
process.on('SIGTERM', () => end(1001));
