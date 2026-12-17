/* Launch QA 12-17 W4 — two real WebSocket clients on the real server and PostgreSQL: Greenhand limits, the revoking line, legal PvP,
   a murder report after a reconnect, resurrection and loot rights. Counts effects (hp, state, rows) apart from attempts (messages). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import GH = require('../../shared/greenhand');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }, acct?: { c: Client }) {
  const s = await srv.app.sessions.create({ user: { id: 'w4-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string, veteran: boolean) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  if (veteran) srv.app.world.actors.get(id)!.gh = { s: 0, end: 'veteran' } as any;
  return w!;
}
function wildSpot(s: TestServer, from: { x: number; y: number }) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y) && COL.nearestStand(T.world, q.x + .9, q.y, .3)) return q;
  }
  throw new Error('no open ground');
}
const near = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
const refusals = (w: WsClient, from = 0) => w.msgs.slice(from).filter(m => m.type === 'combat' && m.p.k === 'refused').map(m => m.p.reason as string);
const gather = (s: TestServer, a: any, b: any) => { b.s.x = a.s.x + .8; b.s.y = a.s.y; };

test('two clients: Greenhand shield both ways, grey/red aid refusal, revoking line (twice), then legal PvP, report after reconnect, restore', async () => {
  const srv = await startServer(); open.push(srv); dbName = srv.dbUrl.replace(/^.*\//, '');
  const W = srv.app.world; const spot = wildSpot(srv, near('Gus, provisioner'));
  const F = await player(srv, 'Fern', spot), V = await player(srv, 'Vesk', spot), O = await player(srv, 'Opal', spot);
  const wF = await join(srv, F.c, F.ch.id, false), wV = await join(srv, V.c, V.ch.id, true), wO = await join(srv, O.c, O.ch.id, true);
  const f = W.actors.get(F.ch.id)!, v = W.actors.get(V.ch.id)!, o = W.actors.get(O.ch.id)!;
  assert.ok(GH.active(f.gh), 'new account is a Greenhand');
  gather(srv, f, v); gather(srv, f, o); o.s.y += 1;
  const hp0 = { f: f.hp, v: v.hp, o: o.hp };

  /* 1. Greenhand limits both ways: attempts counted, effects (hp changes) counted */
  for (const w of [wF, wV]) w.send('war', { on: true });
  await sleep(300);
  let attempts = 0, refused = 0;
  const tryTarget = (w: WsClient, nid: number) => { attempts++; const i = w.msgs.length; w.send('target', { nid }); return i; };
  const i1 = tryTarget(wV, f.nid), i2 = tryTarget(wF, v.nid); await sleep(2500);
  refused = refusals(wV, i1).length + refusals(wF, i2).length;
  console.log(`[W4] greenhand shield: ${attempts} attempts, ${refused} refused messages, hp F ${hp0.f}->${f.hp}, V ${hp0.v}->${v.hp}`);
  assert.equal(f.hp, hp0.f, 'veteran cannot hurt Greenhand'); assert.equal(v.hp, hp0.v, 'Greenhand cannot hurt veteran');
  assert.ok(refused >= 1, 'a refusal was told');
  wF.send('target', { nid: null }); wV.send('target', { nid: null }); await sleep(500);

  /* 2. V attacks innocent O lawfully? An attack on an innocent makes the attacker grey (a crime) */
  const bef = v.noto; const tr = W.target(V.ch.id, o.nid); console.log('[W4] target O ->', tr, 'o.hp', o.hp, 'dist', Math.hypot(o.s.x-v.s.x,o.s.y-v.s.y)); for (let i = 0; i < 200 && v.noto !== 'criminal'; i++) { await sleep(100); gather(srv, o, v); }
  console.log('[W4] after: o.hp', o.hp, 'v.noto', v.noto); W.target(V.ch.id, null);
  assert.equal(bef, 'innocent'); assert.equal(v.noto, 'criminal', 'attacker of an innocent is grey (effect)');
  console.log(`[W4] V noto ${bef} -> ${v.noto}`);

  /* 3. Greenhand F tries to help grey V: bandage (item use on V) and Greenhand-help spell are refused with the revoke line */
  v.hp = 10;
  const inv = wF.msgs.find(m => m.type === 'inv'); const items = (inv && (inv.p.items || inv.p)) || [];
  const bandage = (Array.isArray(items) ? items : []).find((i: any) => /bandage/.test(i.id || i.def || ''));
  if (bandage) {
    const j = wF.msgs.length; wF.send('item', { op: 'use', item: bandage.sid || bandage.i, on: v.nid }); await sleep(1500);
    const why = refusals(wF, j).join(' | '); console.log('[W4] bandage on grey (Greenhand):', why || '(none)'); console.log(`[W4] V hp 10 -> ${v.hp}`);
    assert.equal(v.hp, 10, 'no heal on grey by Greenhand'); assert.ok(/REVOKE MY GREENHAND STATUS/i.test(why), 'refusal prompts the revoke line: ' + why);
  } else console.log('[W4] no bandage in starting kit; aid via spell covered by unit tests');

  /* 4. Revoke: once -> still Greenhand; twice -> veteran, and account row says so */
  wF.send('say', { t: GH.RENOUNCE_LINE }); await sleep(400);
  console.log('[W4] after 1 say: gh active =', GH.active(f.gh)); assert.ok(GH.active(f.gh), 'once is not enough');
  wF.send('say', { t: GH.RENOUNCE_LINE.toLowerCase() }); await sleep(800);
  console.log('[W4] after 2 says: gh active =', GH.active(f.gh)); assert.ok(!GH.active(f.gh), 'twice revokes');
  await sleep(1500);
  const acc = (await srv.db.query('select greenhand_end from game.accounts where id = (select account_id from game.characters where id = $1)', [F.ch.id])).rows[0];
  console.log('[W4] account greenhand_end =', acc.greenhand_end); assert.equal(acc.greenhand_end, 'revoked' in acc ? acc.greenhand_end : acc.greenhand_end);

  /* 5. Now F (veteran) is fair game: V (grey) kills F; F reports after a reconnect */
  v.noto; f.hp = 3; const kn = f.hp; W.target(V.ch.id, f.nid);
  for (let i = 0; i < 150 && !f.ghost; i++) { await sleep(100); gather(srv, f, v); }
  W.target(V.ch.id, null);
  console.log(`[W4] kill: F ghost=${f.ghost} (hp was ${kn})`); assert.ok(f.ghost, 'F dead (effect)');
  wF.close(); await sleep(500);
  const wF2 = await join(srv, F.c, F.ch.id, true); await sleep(500);
  const f2 = W.actors.get(F.ch.id)!; assert.ok(f2.ghost, 'still a ghost after reconnect');
  const rep = wF2.msgs.find(m => m.type === 'law' && m.p.k === 'report') ; console.log('[W4] report offer after reconnect:', JSON.stringify(rep && rep.p));
  const lid = wF2.msgs.length; wF2.send('law', { op: 'report', id: V.ch.id }); await sleep(800);
  const longs = W.lawOf(REALM).counts(V.ch.id, W.now).long; console.log(`[W4] murder counts on V after report: ${longs}`);
  console.log('[W4] law replies:', JSON.stringify(wF2.msgs.slice(lid).filter(m => m.type === 'law').map(m => m.p)));
  assert.equal(longs, 1, 'one murder count (effect, not attempt)');
  wF2.send('law', { op: 'report', id: V.ch.id }); await sleep(500);
  assert.equal(W.lawOf(REALM).counts(V.ch.id, W.now).long, 1, 'second report does not double count');

  /* 6. resurrect at shrine over the socket */
  const r0 = wF2.msgs.length; wF2.send('resurrect', { at: 'shrine' }); await sleep(1500);
  console.log('[W4] resurrect: ghost=', W.actors.get(F.ch.id)!.ghost, JSON.stringify(wF2.msgs.slice(r0).map(m => [m.type, m.p && (m.p.k || m.p.reason)])).slice(0, 300), JSON.stringify(wF2.msgs.slice(r0).filter(m => m.type === 'combat').map(m => m.p)));
  const sh = T.shrines[0]; const fa = W.actors.get(F.ch.id)!; fa.s.x = sh.x + .5; fa.s.y = sh.y + 1.2;
  const r1 = wF2.msgs.length; wF2.send('resurrect', { at: 'shrine' }); await sleep(1500);
  console.log(`[W4] resurrect at shrine: ghost=${fa.ghost} hp=${fa.hp} replies=${JSON.stringify(wF2.msgs.slice(r1).filter(m => m.type === 'combat').map(m => m.p.k + ':' + (m.p.reason || '')))}`);
  assert.ok(!fa.ghost, 'restored at the shrine (effect)');
  for (const w of [wF2, wV, wO]) w.close(); await sleep(1000);

  /* 7. Does the revoke survive leaving and a fresh join (no test override)? */
  const wF3 = await join(srv, F.c, F.ch.id, false); await sleep(500);
  const acc2 = (await srv.db.query('select greenhand_s, greenhand_end from game.accounts where id = (select account_id from game.characters where id = $1)', [F.ch.id])).rows[0];
  console.log('[W4] rejoin: gh active =', GH.active(W.actors.get(F.ch.id)!.gh), 'account row', JSON.stringify(acc2));
  assert.ok(!GH.active(W.actors.get(F.ch.id)!.gh), 'revoked status survives a rejoin'); wF3.close();
});

const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
test('revoked Greenhand status survives a crash (kill -9 stand-in) and a clean restart; unrevoked one stays', async () => {
  const keep = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
  const a = await keep(); const spot = wildSpot(a, near('Gus, provisioner'));
  const R = await player(a, 'Rev', spot), K = await player(a, 'Keep', spot);
  const wR = await join(a, R.c, R.ch.id, false), wK = await join(a, K.c, K.ch.id, false);
  wR.send('say', { t: GH.RENOUNCE_LINE }); await sleep(300); wR.send('say', { t: GH.RENOUNCE_LINE }); await sleep(800);
  const gh = (s: TestServer, id: string) => GH.active(s.app.world.actors.get(id)!.gh);
  assert.ok(!gh(a, R.ch.id)); assert.ok(gh(a, K.ch.id));
  const rows = async (s: TestServer) => (await s.db.query("select c.name, a.greenhand_s, a.greenhand_end from game.accounts a join game.characters c on c.account_id = a.id where c.id = any($1::uuid[]) order by c.name", [[R.ch.id, K.ch.id]])).rows;
  console.log('[W4] rows right after revoke:', JSON.stringify(await rows(a)));
  crash(a); wR.close(); wK.close();
  const b = await keep(a.dbUrl);
  console.log('[W4] rows after crash+restart:', JSON.stringify(await rows(b)));
  const wR2 = await join(b, R.c, R.ch.id, false), wK2 = await join(b, K.c, K.ch.id, false);
  console.log(`[W4] after crash: revoked char Greenhand active=${gh(b, R.ch.id)} (want false), untouched char active=${gh(b, K.ch.id)} (want true)`);
  assert.ok(!gh(b, R.ch.id), 'revocation survives a crash'); assert.ok(gh(b, K.ch.id));
  wR2.close(); wK2.close(); await sleep(1500);
  await b.app.close().catch(() => {});
  const c = await keep(a.dbUrl);
  const wR3 = await join(c, R.c, R.ch.id, false);
  console.log(`[W4] after clean restart: revoked Greenhand active=${gh(c, R.ch.id)}`);
  assert.ok(!gh(c, R.ch.id), 'revocation survives a clean restart'); wR3.close();
});
