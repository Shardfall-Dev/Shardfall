/* The server side of tests/e2e/badline.py: the real server on a fresh database, one character for the browser, a second player who is
   a plain WebSocket client on a clean line, and a few test controls on a second port (127.0.0.1 only). Test tool, never deployed.
   usage: node --import tsx tests/e2e/badline_server.ts <port the page's proxy listens on> <control port> */
import crypto = require('node:crypto');
import http = require('node:http');
import path = require('node:path');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { startServer, creation, WsClient, Client } from '../server/helpers';

const [PROXY, CTL] = process.argv.slice(2).map(Number), ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash);
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const DEFS: [string, number][] = [['gold', 500], ['dagger', 1], ['bandage', 20]];

(async () => {
  const srv = await startServer({ PUBLIC_URL: `http://localhost:${PROXY}` });
  srv.origin = `http://localhost:${PROXY}`;
  const W = srv.app.world as any;
  async function player(tag: string, at: { x: number; y: number }) {
    const s = await srv.app.sessions.create({ user: { id: 'bl-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 36000 } as any);
    const c = new Client(srv.base, srv.origin); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
    const made = await c.post('/api/realms/anniabreen/characters', creation(uniq(tag), { str: 40, dex: 20, int: 20, skills: [['swordsmanship', 40], ['tactics', 20], ['magery', 40]] }));
    if (made.status !== 201) throw new Error('character: ' + made.text);
    const ch = made.json.character; let i = 60;
    for (const [d, q] of DEFS) await srv.db.query("insert into game.items (character_id, container, position, item_def, qty) values ($1, 'pack', $2, $3, $4)", [ch.id, i++, d, q]);
    await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
    return { c, id: ch.id as string, name: ch.name as string, token: s.token };
  }
  const post = ECO.posts.find(o => o.name === 'Gus, provisioner')!, shop = COL.nearestStand(T.world, post.x, post.y + 1.2, 6)!;
  /* open ground near the shop: nothing in the way for 8 m, so a stop or a jump there is the line's doing */
  let field: { x: number; y: number } | null = null;
  for (let r = 10; r < 260 && !field; r += 4) for (let k = 0; k < 40 && !field; k++) {
    const x = Math.round(shop.x + Math.cos(k / 40 * 6.283) * r), y = Math.round(shop.y + Math.sin(k / 40 * 6.283) * r); let ok = true;
    for (let dx = -8; dx <= 8 && ok; dx += .5) for (let dy = -8; dy <= 8 && ok; dy += .5) if (Math.hypot(dx, dy) <= 8 && (!COL.canStand(T.world, x + dx, y + dy) || COL.tileAt(T.world, Math.floor(x + dx), Math.floor(y + dy)) === 9)) ok = false;
    if (ok) field = { x, y };
  }
  if (!field) throw new Error('no open ground');
  const A = await player('Wend', field), B = await player('Mate', field);
  const o = new Client(srv.base, srv.origin); o.cookies = B.c.cookies;
  const { w } = await WsClient.open(srv, o); w!.send('hello', { characterId: B.id }); await w!.wait(m => m.type === 'welcome', 15000);
  const act = (id: string) => W.actors.get(id), put = (a: any, x: number, y: number) => { a.s.x = x; a.s.y = y; a.dirty = true; a.changed = true; W.place(a); };
  /* the mate walks a steady square beside the field on a clean line: what the page draws of it shows the state stream alone */
  let seq = 0, step = 0, pace = false;
  setInterval(() => { if (!pace) return; const k = Math.floor(step++ / 24) % 4, d = [[1, 0], [0, 1], [-1, 0], [0, -1]][k]; w!.send('move', { inputs: [{ s: seq++, x: d[0], y: d[1], w: 1, r: false }] }); if (w!.msgs.length > 2000) w!.msgs.splice(0, 1900); }, 50);
  const ops: Record<string, (q: any) => any> = {
    field: () => { const a = act(A.id), b = act(B.id); if (a) { put(a, field!.x, field!.y); a.hp = 999; } put(b, field!.x + 1, field!.y + 1); pace = true; },
    calm: () => { for (const c of W.populations.get('anniabreen').creatures) if (Math.hypot(c.s.x - field!.x, c.s.y - field!.y) < 45) { c.s.x = c.home ? c.home.x : c.s.x; put(c, field!.x + 60, field!.y); } },
    shop: () => { pace = false; put(act(A.id), shop.x, shop.y); put(act(B.id), shop.x + .7, shop.y); w!.send('move', { inputs: [{ s: seq++, x: 0, y: 1, w: .3, r: false }] }); },
    beast: () => { const c = [...W.populations.get('anniabreen').creatures].find((c: any) => !c.dead && !c.hidden && !c.pet && !c.d.boss && c.type !== undefined)! as any, a = act(A.id); put(c, a.s.x + 1.2, a.s.y); c.rootUntil = 1e12; return { nid: c.nid, type: c.type }; },
    info: () => { const a = act(A.id); return a ? { x: a.s.x, y: a.s.y, armed: a.armed, queue: a.inputs.length, acked: a.acked, viewing: a.viewing, dropped: W.stats.inputsDropped, applied: W.stats.inputsApplied, hp: a.hp } : null; },
    quit: () => { setTimeout(() => srv.close().finally(() => process.exit(0)), 50); },
  };
  http.createServer((q, r) => { const u = new URL(q.url!, 'http://x'), f = ops[u.pathname.slice(1)]; let out: any; try { out = f ? f(Object.fromEntries(u.searchParams)) : { error: 'no such control' }; } catch (e) { out = { error: String((e as Error).stack) }; } r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(out ?? {})); }).listen(CTL, '127.0.0.1');
  console.log('READY ' + JSON.stringify({ port: +new URL(srv.base).port, token: A.token, id: A.id, name: A.name, mate: B.name, field, shop }));
})().catch(e => { console.error(e); process.exit(1); });
