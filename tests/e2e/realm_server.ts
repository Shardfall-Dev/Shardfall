/* The server side of tests/e2e/house_flow.py and tests/e2e/war_flow.py: the real server and database, characters made for the test's
   browsers, and a second port (127.0.0.1 only) on which the test sets its scenes. Killing this process and starting it again with the
   same database name is a server crash and restart. Test tool, never deployed.
   usage: node --import tsx tests/e2e/realm_server.ts <port> <control port> [database url to start again on] */
import crypto = require('node:crypto');
import http = require('node:http');
import path = require('node:path');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask } from '../../server/src/world/housing';
import { startServer, creation, Client, LOOK } from '../server/helpers';

const [PORT, CTL] = process.argv.slice(2, 4).map(Number), again = process.argv[4], ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT), M = loadHousingMask(ROOT, T.hash);
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);

(async () => {
  const origin = `http://localhost:${PORT}`;
  const srv = await startServer({ PORT: String(PORT), PUBLIC_URL: origin, SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), LOGOUT_LINGER_SECONDS: process.env.LINGER || '300' }, { dbUrl: again, keep: true });
  const W = srv.app.world as any, act = (id: string) => W.actors.get(id);
  /* a new account with no character yet: the test makes one in the creator, as a player does */
  async function account() {
    const s = await srv.app.sessions.create({ user: { id: 'rs-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 36000 } as any);
    return { token: s.token };
  }
  /* a new account's character: { tag, x, y, look: {…}, skills: { name: tenths }, stats: [str, dex, int], items: [[def, qty], …], bank: gold } */
  async function player(o: any) {
    const s = await srv.app.sessions.create({ user: { id: 'rs-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 36000 } as any);
    const c = new Client(origin); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
    const made = await c.post('/api/realms/anniabreen/characters', creation(uniq(o.tag), { look: Object.assign({}, LOOK, o.look) }));
    if (made.status !== 201) throw new Error('character: ' + made.text);
    const ch = made.json.character; let i = 60;
    for (const [d, q] of o.items || []) await srv.db.query("insert into game.items (character_id, container, position, item_def, qty) values ($1, 'pack', $2, $3, $4)", [ch.id, i++, d, q]);
    if (o.bank) await srv.db.query("insert into game.items (character_id, container, position, item_def, qty) values ($1, 'bank', 0, 'gold', $2)", [ch.id, o.bank]);
    for (const k in o.skills || {}) await srv.db.query('update game.characters set skills = jsonb_set(skills, $2, $3) where id = $1', [ch.id, [k], JSON.stringify({ v: o.skills[k], lock: 'raise' })]);
    if (o.stats) await srv.db.query('update game.characters set str = $2, dex = $3, "int" = $4 where id = $1', [ch.id, ...o.stats]);
    await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: o.x, y: o.y })]);
    if (!o.greenhand) await srv.db.query("update game.accounts set greenhand_end = 'veteran' where id = (select account_id from game.characters where id = $1)", [ch.id]);
    return { id: ch.id, name: ch.name, token: s.token };
  }
  /* open land for a plan with the door to the south and room to stand before it */
  function site(plan: string) {
    for (let y = 820; y < M.H - 30; y += 9) for (let x = 920; x < M.W - 30; x += 11) {
      if (!H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, plan, x, y, 'S').ok) continue;
      const q = H.outside(H.doorOf(plan, x, y, 'S')!); let ok = true;
      for (let dx = -5; dx <= 5 && ok; dx++) for (let dy = 0; dy <= 7 && ok; dy++) ok = COL.canStand(T.world, q.x + dx, q.y + dy);
      if (ok) return { x, y, door: q };
    }
    throw new Error('no open land');
  }
  const put = (id: string, x: number, y: number) => { const a = act(id); a.s.x = x; a.s.y = y; a.inputs = []; a.dirty = a.changed = true; W.place(a); };
  if (!process.env.LIVE)   // tools/qa/first_adventure.py --online plays in a living one
  /* a quiet world: creatures, townsfolk and raids keep still (a road bandit once killed the actors before the scene began) */
  if (!process.env.LIVE) {   // LIVE=1: the world as it is (tools/qa/first_adventure.py --online)
    for (const m of [W.populations, W.folk]) for (const p of m.values()) p.step = () => {};
    for (const r of W.raids.values()) r.tick = () => {};
  }
  const AsyncFn = Object.getPrototypeOf(async () => {}).constructor;
  http.createServer((q, r) => {
    let body = ''; q.on('data', d => body += d); q.on('end', async () => {
      let out: any; try { out = { ok: await new AsyncFn('S', 'W', 'act', 'put', 'player', 'account', 'site', 'H', 'COL', 'T', 'q', body)(srv, W, act, put, player, account, site, H, COL, T, (s: string, a?: any[]) => srv.db.query(s, a).then(x => x.rows)) }; }
      catch (e) { out = { error: String((e as Error).stack) }; }
      r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(out));
    });
  }).listen(CTL, '127.0.0.1');
  console.log('READY ' + JSON.stringify({ db: srv.dbUrl }));
})().catch(e => { console.error(e); process.exit(1); });
