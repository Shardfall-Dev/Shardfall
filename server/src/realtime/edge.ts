/* The connection edge: players' sockets held by helper processes (docs/server/SCALE_500.md, step 1). PROTOTYPE, off unless
   WS_EDGE_PROCS is 1 or more.

   Today the world's own thread reads and writes every player's socket: one system call per player per tick, and on a hosted machine
   every packet costs the thread again. With the edge on, a connection is opened exactly as before (origin, session, admission, the
   waiting line: all in this process, unchanged), and then its socket is handed to an edge process. The world keeps an EdgeSocket in
   its place: the few calls the gateway makes on a socket (send, close, terminate, ping, the message/close/pong events). What the
   world sends to all of an edge's players in a tick leaves in ONE write to that edge, and what they send arrives in one read.

   The edge holds no game state and takes no decision: it frames, relays and reports. Every rule (rate limits, slow consumers,
   sessions) stays here. One world process per realm still simulates and saves (docs/server/LIVING_WORLD.md): an edge that dies
   costs its players a reconnect, nothing else, and while there is no edge a new connection stays on this thread, as today.

   Records on the pipe, both ways: id u32 LE, type u8, length u32 LE, then the payload. */
import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import type { Socket } from 'node:net';
import path from 'node:path';

export const EDGE = {
  HEAD: 9,
  TEXT: 1, CLOSE: 2, TERMINATE: 3, PING: 4,   // world to edge
  BINARY: 5, PONG: 6, CLOSED: 7, BUFFERED: 8, READY: 9,   // edge to world (TEXT too)
  batch: 1 << 18,   // the batch buffer's first size
  maxRecord: 4 << 20,   // a record longer than this is a broken pipe, not a message
  maxPipe: 64 << 20,   // bytes waiting for an edge that has stopped reading: it is replaced
  respawnMs: 1000,
};

type Log = { info(...a: unknown[]): void; warn(...a: unknown[]): void; error(...a: unknown[]): void };

/* what the gateway holds in place of a player's WebSocket */
export class EdgeSocket extends EventEmitter {
  readonly edge = true;
  readyState = 1;   // the socket was open when it was handed over
  bufferedAmount = 0;   // as the edge last reported it
  private wait: [number, string | null, number][] | null = [];   // until the edge says it has the socket
  constructor(readonly id: number, private link: EdgeLink) { super(); }
  send(text: string) { if (this.readyState === 1) this.put(EDGE.TEXT, text, 0); }
  ping() { if (this.readyState === 1) this.put(EDGE.PING, null, 0); }
  close(code = 1000, reason = '') { if (this.readyState !== 1) return; this.readyState = 2; this.put(EDGE.CLOSE, reason, code); }
  terminate() { if (this.readyState === 3) return; this.readyState = 2; this.put(EDGE.TERMINATE, null, 0); }
  private put(type: number, text: string | null, code: number) { if (this.wait) this.wait.push([type, text, code]); else this.link.put(this.id, type, text, code); }
  /** the edge has the socket: what was said meanwhile goes now, in order */
  ready() { const w = this.wait; if (!w) return; this.wait = null; for (const [t, s, c] of w) this.link.put(this.id, t, s, c); }
  ended(code: number) { if (this.readyState === 3) return; this.readyState = 3; this.wait = null; this.emit('close', code, Buffer.alloc(0)); }
}

/* one edge process and the pipe to it */
export class EdgeLink {
  dead = false;
  readonly socks = new Map<number, EdgeSocket>();
  private child: ChildProcess; private pipe: Socket;
  private buf = Buffer.allocUnsafeSlow(EDGE.batch); private n = 0; private due = false;
  private rest: Buffer | null = null;
  stats = { writes: 0, bytesOut: 0, reads: 0, bytesIn: 0, adopted: 0 };
  constructor(private log: Log, private onDead: (l: EdgeLink) => void) {
    const file = path.join(__dirname, 'edge-child' + path.extname(__filename));
    this.child = spawn(process.execPath, [...process.execArgv, file], { stdio: ['ignore', 'inherit', 'inherit', 'ipc', 'pipe'] });
    this.pipe = this.child.stdio[4] as unknown as Socket;
    this.pipe.on('data', (b: Buffer) => this.onData(b));
    this.pipe.on('error', (e: Error) => this.fail('pipe: ' + e.message));
    this.child.on('error', (e: Error) => this.fail('process: ' + e.message));
    this.child.on('exit', (code, sig) => this.fail('exit ' + (sig || code)));
  }
  /** a record for the edge; it leaves with the tick's flush, or at the end of this turn of the event loop */
  put(id: number, type: number, text: string | null, code: number) {
    if (this.dead) return;
    const need = EDGE.HEAD + 2 + (text ? text.length * 3 : 0);
    if (this.n + need > this.buf.length) { const b = Buffer.allocUnsafeSlow(Math.max(this.buf.length * 2, this.n + need)); this.buf.copy(b, 0, 0, this.n); this.buf = b; }
    const b = this.buf, at = this.n; let o = at + EDGE.HEAD;
    if (type === EDGE.CLOSE) { b.writeUInt16LE(code, o); o += 2; }
    if (text) o += b.write(text, o, 'utf8');
    b.writeUInt32LE(id, at); b[at + 4] = type; b.writeUInt32LE(o - at - EDGE.HEAD, at + 5);
    this.n = o;
    if (!this.due) { this.due = true; setImmediate(() => { this.due = false; this.flush(); }); }
  }
  /** everything queued, in one write */
  flush() {
    const n = this.n; if (!n) return; this.n = 0; if (this.dead) return;
    this.pipe.write(this.buf.subarray(0, n)); this.stats.writes++; this.stats.bytesOut += n;
    if (this.pipe.writableLength !== 0) {   // not taken whole by the system: those bytes are the stream's until they are, so the next batch has a buffer of its own
      this.buf = Buffer.allocUnsafeSlow(this.buf.length);
      if (this.pipe.writableLength > EDGE.maxPipe) this.fail('the edge has stopped reading');
    }
  }
  /** hand an open server-side WebSocket (ws) to the edge. null: it stays where it is */
  adopt(ws: any, id: number, maxPayload: number): EdgeSocket | null {
    const raw = ws && ws._socket;
    if (this.dead || !raw || !raw._handle || ws.readyState !== 1 || ws.extensions !== '' || raw.writableLength !== 0 || !this.child.connected) return null;
    /* nothing more is read here: the frames the player sends from now on wait in the system for the edge */
    raw.pause(); if (typeof raw._handle.readStop === 'function') raw._handle.readStop();
    const early: Buffer | null = raw.readableLength ? raw.read() : null;   // bytes that came with the upgrade
    for (const ev of ['data', 'end', 'close', 'error']) raw.removeAllListeners(ev);
    if (ws._receiver) ws._receiver.removeAllListeners();
    ws._socket = null; ws.emitClose();   // the ws object in this process is over (its server forgets it); the connection is not
    const s = new EdgeSocket(id, this); this.socks.set(id, s); this.stats.adopted++;
    this.child.send({ t: 'open', id, maxPayload, head: early ? early.toString('base64') : '' }, raw, err => { if (err && this.socks.delete(id)) s.ended(1011); });
    return s;
  }
  private onData(chunk: Buffer) {
    this.stats.reads++; this.stats.bytesIn += chunk.length;
    const b = this.rest ? Buffer.concat([this.rest, chunk]) : chunk; this.rest = null; let o = 0;
    while (b.length - o >= EDGE.HEAD) {
      const len = b.readUInt32LE(o + 5); if (len > EDGE.maxRecord) return this.fail('bad record');
      if (b.length - o - EDGE.HEAD < len) break;
      const id = b.readUInt32LE(o), type = b[o + 4], p = b.subarray(o + EDGE.HEAD, o + EDGE.HEAD + len); o += EDGE.HEAD + len;
      const s = this.socks.get(id); if (!s) continue;
      if (type === EDGE.TEXT) s.emit('message', p, false);
      else if (type === EDGE.PONG) s.emit('pong');
      else if (type === EDGE.BUFFERED) s.bufferedAmount = p.readUInt32LE(0);
      else if (type === EDGE.READY) s.ready();
      else if (type === EDGE.CLOSED) { this.socks.delete(id); s.ended(p.readUInt16LE(0)); }
      else if (type === EDGE.BINARY) s.emit('message', p, true);
    }
    if (o < b.length) this.rest = b.subarray(o);
  }
  private fail(why: string) {
    if (this.dead) return; this.dead = true;
    this.log.error({ why, players: this.socks.size }, 'connection edge lost: its players reconnect');
    try { this.child.kill('SIGKILL'); } catch { /* gone */ }
    const all = [...this.socks.values()]; this.socks.clear();
    for (const s of all) s.ended(1006);
    this.onDead(this);
  }
  /** the server is stopping: what is queued goes, then the edge closes what is left and ends */
  stop() { if (this.dead) return; this.flush(); this.dead = true; try { this.pipe.end(); } catch { /* */ } try { if (this.child.connected) this.child.disconnect(); } catch { /* */ } this.child.removeAllListeners('exit'); }
}

/* the edges of this process */
export class EdgeLinks {
  private links: (EdgeLink | null)[] = []; private next = 0; private nextId = 0; private stopped = false;
  constructor(private count: number, private log: Log, private maxPayload: number) { for (let i = 0; i < count; i++) this.start(i); }
  private start(i: number) {
    if (this.stopped) return;
    this.links[i] = new EdgeLink(this.log, l => { if (this.links[i] === l) { this.links[i] = null; setTimeout(() => this.start(i), EDGE.respawnMs).unref(); } });
  }
  /** the socket to use from now on: an EdgeSocket, or the one given when no edge can take it */
  adopt<T>(ws: T): T {
    for (let k = 0; k < this.count; k++) {
      const l = this.links[(this.next + k) % this.count]; if (!l || l.dead) continue;
      const s = l.adopt(ws, ++this.nextId, this.maxPayload);
      if (s) { this.next = (this.next + k + 1) % this.count; return s as unknown as T; }
      return ws;
    }
    return ws;
  }
  flush() { for (const l of this.links) if (l) l.flush(); }
  stats() { return this.links.map(l => l ? { players: l.socks.size, ...l.stats } : null); }
  stop() { this.stopped = true; for (const l of this.links) if (l) l.stop(); }
}
