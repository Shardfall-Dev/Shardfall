/* Pets that grow, online (src/skills.js SK.PET_GROW, docs/design/PET_TRAINING.md), over the real gateway, the real world and
   PostgreSQL, through a server restart: a tamer's boar fights a deer, learns, Animal Lore tells of it, what it learned is written to
   game.characters.pets with the character and comes back after a restart, health included. The sign-in service is not needed: a
   session is made directly (Sessions.create), as the server itself does after a sign-in. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { cookieNames } from '../../server/src/auth/guard';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const SF = adapter.load().SF; const B = SF.SK.BOND;
let srv: TestServer;
before(async () => { srv = await startServer({}, { keep: true }); });
after(async () => { if (!srv) return; await srv.close(); const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${srv.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function fakePlayer(tag: string) {
  const sub = 'grow-' + crypto.randomBytes(6).toString('hex');
  const s = await srv.app.sessions.create({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: sub, email: sub + '@shardfall.test', app_metadata: { provider: 'email' }, user_metadata: {} } } as any);
  const c = new Client(srv.base); c.cookies.set(cookieNames(srv.app.cfg).session, s.token); c.csrf = s.csrf;
  const r = await c.post(RT, creation(uniq(tag))); assert.equal(r.status, 201, r.text.slice(0, 200));
  return { c, ch: r.json.character, token: s.token, csrf: s.csrf, sub };
}
async function enter(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w, 'socket'); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }
const petRows = async (id: string) => (await srv.db.query('select pets from game.characters where id = $1', [id])).rows[0].pets as any[];
const count = async (id: string, def: string) => Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const slots = (rows: any[]) => SF.SK.slotsOf(rows.map(r => r.type));
const news = (w: WsClient, ph: string, from = 0) => w.msgs.slice(from).find(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === ph);


test('a boar learns from a fight online; Animal Lore tells of it; it is saved and comes back grown after a restart', async () => {
  const p = await fakePlayer('Growa'); await sleep(50);
  const first = await enter(p); first.w.close(); await sleep(300);
  let world = srv.app.world; let pop = world.populations.get(p.ch.realmId)!; const seedC = [...pop.creatures].find(x => !x.pet && x.type === 'rat')!; assert.ok(seedC);
  const sp = COL.nearestStand(T.world, seedC.s.x + 1.2, seedC.s.y, 2)!;
  let S = await enter(p); const a = world.actors.get(p.ch.id)!; assert.ok(a);
  for (const k of ['animaltaming', 'animallore', 'veterinary']) a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: 1000 });
  a.s.x = sp.x; a.s.y = sp.y; a.changed = true; (world as any).place(a); await sleep(600);
  const spawnNear = (type: string, dx: number) => { const s = (srv.app.world as any).creatureOpts.data.spawners.find((o: any) => o.type === type && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(o.key)); let c: any = null; for (const [ox, oy] of [[dx, 0], [dx, .8], [dx, -.8], [dx * .7, 1.2], [dx * .7, -1.2], [dx * 1.4, 0]]) { c = pop.spawnAt(s.key, a.s.x + ox, a.s.y + oy); if (c) break; } assert.ok(c, type + ' placed'); c!.held = pop.now + 120; return c!; };
  let boar: any = null;
  for (let tries = 0; tries < 6 && !boar; tries++) {
    const c = spawnNear('boar', 1.3); await S.w.wait(m => m.type === 'actor.enter' && m.p.nid === c.nid, 5000); const i0 = S.w.msgs.length; (world as any).tameCd.delete(p.ch.id);
    S.w.send('pet', { op: 'tame', nid: c.nid });
    const r = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && ['tamed', 'failed', 'stop'].includes(m.p.ph) && S.w.msgs.indexOf(m) >= i0, 9000);
    if (r.p.ph === 'tamed') boar = c; else { pop.banish(c); await sleep(200); }
  }
  assert.ok(boar && boar.pet, 'a boar tamed');
  /* a deer to fight: worthy (difficulty 30 against the boar's 40), too tough to fall; every roll goes the pet's way */
  const deer = spawnNear('deer', 2.2); deer.max = 5000; deer.hp = 5000; await S.w.wait(m => m.type === 'actor.enter' && m.p.nid === deer.nid, 5000);
  (world as any).crng = () => .001; const i1 = S.w.msgs.length;
  S.w.send('pet', { op: 'attack', at: deer.nid });
  const grew = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === 'grew' && S.w.msgs.indexOf(m) >= i1, 15_000);
  assert.equal(grew.p.t, boar.nid); assert.match(grew.p.msg, /^Your .*boar grows more skilled at (fighting|defence|tactics|toughness)\.$/);
  pop.banish(deer); (world as any).crng = () => .5; boar.hp = boar.max; S.w.send('pet', { op: 'follow' }); await sleep(300);
  const gr = JSON.parse(JSON.stringify(boar.pet.gr)); assert.ok(Object.values(gr).some((v: any) => v > 0), 'it learned: ' + JSON.stringify(gr));
  /* Animal Lore over the wire tells of it */
  boar.s.x = a.s.x + 1; boar.s.y = a.s.y; await sleep(200); const i2 = S.w.msgs.length;
  S.w.send('pet', { op: 'lore', nid: boar.nid });
  const lore = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === 'lore' && S.w.msgs.indexOf(m) >= i2, 5000);
  assert.equal(lore.p.ok, true); assert.match(lore.p.grow, /fighting \+\d+\.\d, defence \+\d+\.\d, tactics \+\d+\.\d%, toughness \+\d+ \(\d+% of what it can learn; it learns no further than half until it bonds\)/);
  /* leave: written with the character */
  boar.pet.gr = Object.assign({}, boar.pet.gr, { h: 4 }); boar.max = boar.d.hp + 4; boar.hp = boar.max; const want = JSON.parse(JSON.stringify(boar.pet.gr));
  assert.ok(!boar.dead && world.livePets(a).length === 1, 'the boar is alive and with its owner');
  await p.c.post('/api/auth/logout'); await S.w.waitClose(); await sleep(800);
  let rows = await petRows(p.ch.id); assert.equal(rows.length, 1); assert.deepEqual(rows[0].gr, want, 'saved on its row'); assert.equal(rows[0].hp, boar.d.hp + 4, 'with the health it has grown');
  /* restart the server on the same database: it comes back grown */
  const dbUrl = srv.dbUrl; await srv.close(); srv = await startServer({}, { dbUrl, keep: true });
  const s2 = await srv.app.sessions.create({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: p.sub, email: p.sub + '@shardfall.test', app_metadata: { provider: 'email' }, user_metadata: {} } } as any);   // signed out above: a new session
  const c2 = new Client(srv.base); c2.cookies.set(cookieNames(srv.app.cfg).session, s2.token); c2.csrf = s2.csrf;
  S = await enter({ c: c2, ch: p.ch }); world = srv.app.world; const a2 = world.actors.get(p.ch.id)!; pop = world.populations.get(p.ch.realmId)!;
  const back = world.livePets(a2); assert.equal(back.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(back[0].pet!.gr)), want);
  assert.equal(back[0].max, back[0].d.hp + 4); assert.equal(back[0].hp, back[0].max);
  assert.ok((world as any).dv(back[0]).atk >= back[0].d.atk!, 'its blows are those of the grown boar');
  await c2.post('/api/auth/logout'); await S.w.waitClose(); await sleep(800); rows = await petRows(p.ch.id); assert.deepEqual(rows[0].gr, want, 'and still on its row');
});
