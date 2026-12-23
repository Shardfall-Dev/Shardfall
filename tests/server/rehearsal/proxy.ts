/* A TCP proxy between the game server and PostgreSQL, so a rehearsal can take the database away the ways a hosted one goes:
     pass     bytes flow (delayMs: each chunk towards the database waits this long, a database far away or overloaded);
     refuse   connections are reset and new ones closed at once (the database process is down, its host is up);
     silent   nothing is closed and nothing arrives: packets lost on the way, a host that vanished, a failover to a new address.
              A connection caught in it never comes back by itself, even once the proxy passes again. */
import net = require('node:net');

export type Mode = 'pass' | 'refuse' | 'silent';
export class DbProxy {
  mode: Mode = 'pass'; delayMs = 0; port = 0; opened = 0; private pairs = new Set<{ a: net.Socket; b: net.Socket | null; dead: boolean }>(); private srv: net.Server;
  constructor(private to: { host: string; port: number }) { this.srv = net.createServer(a => this.accept(a)); }
  listen(): Promise<number> { return new Promise(res => this.srv.listen(0, '127.0.0.1', () => { this.port = (this.srv.address() as net.AddressInfo).port; res(this.port); })); }
  private accept(a: net.Socket) {
    this.opened++; a.on('error', () => {}); a.setNoDelay(true);
    if (this.mode === 'refuse') { a.destroy(); return; }
    const p = { a, b: null as net.Socket | null, dead: this.mode === 'silent' }; this.pairs.add(p); a.on('close', () => { p.b?.destroy(); this.pairs.delete(p); });
    if (p.dead) { a.resume(); return; }
    const b = p.b = net.connect(this.to.port, this.to.host); b.setNoDelay(true); b.on('error', () => {}); b.on('close', () => { if (!p.dead) a.destroy(); });
    let last = 0;   // delayed chunks keep their order
    a.on('data', d => { if (p.dead) return; if (!this.delayMs) { if (Date.now() >= last) { b.write(d); return; } } last = Math.max(last, Date.now() + this.delayMs); setTimeout(() => { if (!p.dead) b.write(d); }, last - Date.now()); });
    b.on('data', d => { if (!p.dead) a.write(d); });
  }
  set(mode: Mode) {
    this.mode = mode;
    if (mode === 'refuse') for (const p of [...this.pairs]) { p.a.destroy(); p.b?.destroy(); }
    if (mode === 'silent') for (const p of this.pairs) { p.dead = true; p.b?.destroy(); }   // the database side notices; the server's side hears nothing
  }
  close() { for (const p of [...this.pairs]) { p.a.destroy(); p.b?.destroy(); } this.srv.close(); }
}
