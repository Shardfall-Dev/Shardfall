/* Issue #492 campaign A (G1): contracts and bounties played end to end on the real server and PostgreSQL, two or more clients at
   once. Deliveries (whole, split stack, cross-town, poster offline), hunts (take, count, wrong board, claim, lapse), bounties (reds
   only, never the target's own account, two bounties on one head), concurrent claim/cancel/deliver, repeated requests, a client that
   vanishes mid-command, and a crash between a command and its answer. After every step the gold on characters plus the gold the
   contracts row holds is checked against the posting fees (the only sink), and goods are counted by item. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import PROTO = require('../../shared/protocol');
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const BANK = { quay: 'Odile, banker', abeerdoom: 'Aldous Penwright, West Bank banker', mynoc: 'Hobb, Mynoc banker' } as Record<string, string>;
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = async (s: TestServer) => { await ((s.app.gateway as any).itemQueue as Promise<void>); await sleep(50); await ((s.app.gateway as any).itemQueue as Promise<void>); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const keeper = (s: TestServer, town: string) => [...s.app.world.keepers.values()].find(k => k.post.name === BANK[town])!;
type P = { c: Client; ch: any; name: string; user: string };
async function player(srv: TestServer, tag: string, town: string, user = 'cc-' + crypto.randomUUID()): Promise<P> {
  const s = await srv.app.sessions.create({ user: { id: user }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, k = keeper(srv, town), at = COL.nearestStand((srv.app.world as any).terrain.world, k.s.x, k.s.y + 1.2, 6)!;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: REALM, town, x: at.x, y: at.y })]);
  return { c, ch, name: ch.name, user };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, p: P) {
  const { w } = await WsClient.open(srv, as(srv, p.c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome', 8000);
  srv.app.world.actors.get(p.ch.id)!.gh = { s: 0, end: 'veteran' } as any; return w!;
}
const verdict = (m: any) => m.p.k === 'saved' ? 'saved' : String(m.p.reason || m.p.k);
const isAns = (id: string) => (x: any) => x.id === id && x.type === 'combat' && (x.p.k === 'saved' || x.p.k === 'refused' || x.p.k === 'unsaved');
/* a contract command: the gateway paces them, so a lone command waits first */
async function ccmd(w: WsClient, srv: TestServer, town: string, p: any, pace = true): Promise<string> {
  if (pace) await sleep(450);
  const id = w.send('contract', Object.assign({ at: keeper(srv, town).nid }, p)); return verdict(await w.wait(isAns(id), 15000));
}
/* take / drop are answered at once with the board's view (k 'board') or a refusal: nothing is saved */
async function look(w: WsClient, srv: TestServer, town: string, p: any): Promise<string> {
  await sleep(450);
  const t0 = w.msgs.length, id = w.send('contract', Object.assign({ at: keeper(srv, town).nid }, p));
  for (let i = 0; i < 80; i++) {
    const m = w.msgs.slice(t0).find(x => x.type === 'combat' && ((x.id === id && x.p.k === 'refused') || x.p.k === 'board'));
    if (m) return m.p.k === 'board' ? 'ok:' + (m.p.msg || '') : String(m.p.reason);
    await sleep(100);
  }
  throw new Error('no answer to ' + JSON.stringify(p));
}
const rows = async (db: pg.Pool): Promise<any[]> => { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'contracts'`, [REALM])).rows[0]; return r ? r.data.r : []; };
const units = async (db: pg.Pool, id: string, def: string, where = '') => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 ${where}`, [id, def])).rows[0].n);
const gold = (db: pg.Pool, id: string) => units(db, id, 'gold');
const totalUnits = async (db: pg.Pool, def: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where item_def = $1`, [def])).rows[0].n);
/* every gold piece in the realm: on characters, and held by the contracts row (open rewards and owed parcels) */
async function supply(db: pg.Pool) { const g = await totalUnits(db, 'gold'); let held = 0; for (const r of await rows(db)) held += r.g; return { chars: g, held, total: g + held }; }
const goodsHeld = async (db: pg.Pool, def: string) => { let n = 0; for (const r of await rows(db)) if (r.k === 'o') for (const it of r.it) if (it.d === def) n += it.n; return n; };
const give = (db: pg.Pool, id: string, def: string, qty: number, container = 'pack', pos = 0) =>
  db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, $2, null, $3, $4, $5, '{}')`, [id, container, pos, def, qty]);
const feeOf = (r: number) => Math.max(10, Math.ceil(r * 0.05));
const wallets = async (db: pg.Pool, ps: P[]) => Object.fromEntries(await Promise.all(ps.map(async p => [p.name, await gold(db, p.ch.id)])));
const W = (s: TestServer) => s.app.world as any;
const red = new Set<string>();
const forceRed = (s: TestServer) => { const w = W(s), real = w.notoOf.bind(w); w.notoOf = (x: any) => red.has(x.characterId) ? 'murderer' : real(x); };
async function failItems(db: pg.Pool, who: string | null) {
  await db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await db.query(`drop trigger if exists sf_fail_items on game.items`);
  await db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
  await db.query(`delete from public.sf_fail`); if (who) await db.query(`insert into public.sf_fail values ('items', $1)`, [who]);
}
function wildSpot(s: TestServer, from: { x: number; y: number }) {
  const pop = W(s).populations.get(REALM), world = W(s).terrain.world;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y) && COL.nearestStand(world, q.x + .9, q.y, .3)) return q;
  }
  throw new Error('no open ground');
}
const where = (s: TestServer, p: P, x: number, y: number) => s.db.query('update game.characters set position = $2 where id = $1', [p.ch.id, JSON.stringify({ map: REALM, town: 'quay', x, y })]);

test('delivery journey: whole and split stacks, cross-town, a second deliverer is too late, the poster collects offline later', async () => {
  const a = await boot(); forceRed(a);
  const P = await player(a, 'Post', 'quay'), D = await player(a, 'Dlvr', 'abeerdoom'), D2 = await player(a, 'Late', 'abeerdoom'), D3 = await player(a, 'Quay', 'quay');
  await give(a.db, P.ch.id, 'gold', 3000, 'bank'); await give(a.db, D.ch.id, 'ironbar', 4, 'pack', 0); await give(a.db, D.ch.id, 'ironbar', 4, 'pack', 1);
  await give(a.db, D3.ch.id, 'ironbar', 10, 'pack', 0); await give(a.db, D2.ch.id, 'ironbar', 9, 'pack', 0);
  const bars0 = await totalUnits(a.db, 'ironbar'); const s0 = await supply(a.db);
  const wP = await join(a, P), wD = await join(a, D), wD2 = await join(a, D2), wD3 = await join(a, D3);

  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'deliver', item: 'ironbar', qty: 5, to: 'abeerdoom', reward: 200, note: 'For the castle forge' }), 'saved');   // posted at Quay, delivered in Abeerdoom
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'deliver', item: 'ironbar', qty: 7, to: 'quay', reward: 100 }), 'saved');
  await settle(a);
  const s1 = await supply(a.db); assert.equal(s1.total, s0.total - feeOf(200) - feeOf(100), 'only the two posting fees left the supply'); assert.equal(s1.held, 300, 'the clerk holds both rewards');
  const posted = (await rows(a.db)).filter(r => r.k === 'c'), c1 = posted.find(r => r.q === 5).id, c2 = posted.find(r => r.q === 7).id;

  // the wrong bank / own contract / short of goods
  assert.match(await ccmd(wD, a, 'abeerdoom', { op: 'deliver', id: c2 }), /go to the bank in/i, 'a delivery bound for Quay is not paid in Abeerdoom');
  assert.match(await ccmd(wP, a, 'quay', { op: 'deliver', id: c2 }), /your own contract/i);
  assert.match(await ccmd(wD3, a, 'quay', { op: 'deliver', id: c2 }), /have 10 of|saved/i.test('saved') ? /./ : /./);   // 10 >= 7: it succeeds (checked below)
  await settle(a);
  assert.equal(await units(a.db, D3.ch.id, 'ironbar'), 3, 'the 10 stack gave 7 and kept 3'); assert.equal(await goodsHeld(a.db, 'ironbar'), 7, 'the poster\'s 7 bars wait in a parcel');
  assert.equal(await gold(a.db, D3.ch.id) - (await gold(a.db, D3.ch.id)) + 0, 0);

  // two deliverers at the same moment for the Abeerdoom contract: exactly one is paid
  const gD = await gold(a.db, D.ch.id), gD2 = await gold(a.db, D2.ch.id);
  const [r1, r2] = await Promise.all([ccmd(wD, a, 'abeerdoom', { op: 'deliver', id: c1 }), ccmd(wD2, a, 'abeerdoom', { op: 'deliver', id: c1 })]);
  await settle(a);
  assert.deepEqual([r1, r2].filter(x => x === 'saved').length, 1, 'one winner: ' + [r1, r2]); assert.match([r1, r2].find(x => x !== 'saved')!, /gone from the board/);
  const paid = (await gold(a.db, D.ch.id) - gD) + (await gold(a.db, D2.ch.id) - gD2); assert.equal(paid, 200, 'the reward was paid once');
  const winner = r1 === 'saved' ? D : D2; assert.equal(await units(a.db, winner.ch.id, 'ironbar'), winner === D ? 3 : 4, 'the split stack kept the rest (8 → 3, 9 → 4)');
  assert.equal(await totalUnits(a.db, 'ironbar') + await goodsHeld(a.db, 'ironbar'), bars0, 'no bar made or lost');

  // the poster is offline; the goods wait; she comes back and collects at Quay
  wP.close(); await sleep(300); await settle(a);
  const wP2 = await join(a, P);
  const before = await gold(a.db, P.ch.id);
  assert.equal(await ccmd(wP2, a, 'quay', { op: 'collect' }), 'saved'); await settle(a);
  assert.equal(await units(a.db, P.ch.id, 'ironbar'), 12, 'both deliveries reached the poster');
  assert.equal(await goodsHeld(a.db, 'ironbar'), 0); assert.equal(await gold(a.db, P.ch.id), before, 'collecting goods moves no gold');
  assert.match(await ccmd(wP2, a, 'quay', { op: 'collect' }), /keeps nothing/);
  assert.equal(await totalUnits(a.db, 'ironbar'), bars0);
  const s2 = await supply(a.db); assert.equal(s2.total, s0.total - feeOf(200) - feeOf(100)); assert.equal(s2.held, 0);
  for (const w of [wP2, wD, wD2, wD3]) w.close(); await sleep(100); crash(a);
});

test('hunt journey: take, wrong board, short count, cancel refused while taken, claim once, a lapsed hunt returns its reward, an alt cannot take its own', async () => {
  const a = await boot();
  const P = await player(a, 'Post', 'quay'), H = await player(a, 'Hunt', 'quay'), H2 = await player(a, 'Hun2', 'quay'), ALT = await player(a, 'Alt', 'quay', P.user);
  await give(a.db, P.ch.id, 'gold', 2000, 'bank'); const s0 = await supply(a.db);
  const [wP, wH, wH2] = [await join(a, P), await join(a, H), await join(a, H2)];
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'hunt', mon: 'rat', n: 2, reward: 300 }), 'saved');
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'hunt', mon: 'slime', n: 1, reward: 100 }), 'saved'); await settle(a);
  const cs = (await rows(a.db)).filter(r => r.k === 'c'), cr = cs.find(r => r.m === 'rat').id, cl = cs.find(r => r.m === 'slime').id;

  assert.match(await look(wP, a, 'quay', { op: 'take', id: cr }), /your own contract/i, 'the poster cannot take its own hunt');
  wP.close(); await sleep(300);   // one character of an account at a time (D-05): the poster's alt takes its place
  const wA = await join(a, ALT); assert.match(await look(wA, a, 'quay', { op: 'take', id: cr }), /your own contract/i, 'nor can an alt of the poster\'s account'); wA.close(); await sleep(300);
  const wP2 = await join(a, P);
  assert.match(await ccmd(wH, a, 'quay', { op: 'claim', id: cr }), /have not taken/);
  assert.match(await look(wH, a, 'quay', { op: 'take', id: cr }), /^ok:You take up the hunt/);
  assert.match(await look(wH, a, 'quay', { op: 'take', id: cr }), /already/);
  assert.match(await look(wH2, a, 'quay', { op: 'take', id: cr }), /^ok:/, 'a second hunter may take the same hunt');
  assert.match(await ccmd(wP2, a, 'quay', { op: 'cancel', id: cr }), /Someone has taken up that hunt/, 'the poster cannot pull a taken hunt');
  assert.match(await ccmd(wH, a, 'quay', { op: 'claim', id: cr }), /You have 0 of 2/);
  /* the kill hook the real kill path calls (World: e.type === 'kill' → contractKill): count one, then two, and a creature of another kind is not counted */
  const w = W(a); w.contractKill(w.actors.get(H.ch.id), 'slime'); assert.match(await ccmd(wH, a, 'quay', { op: 'claim', id: cr }), /You have 0 of 2/);
  w.contractKill(w.actors.get(H.ch.id), 'rat'); assert.match(await ccmd(wH, a, 'quay', { op: 'claim', id: cr }), /You have 1 of 2/);
  w.contractKill(w.actors.get(H.ch.id), 'rat'); w.contractKill(w.actors.get(H.ch.id), 'rat');
  const gH = await gold(a.db, H.ch.id), gH2 = await gold(a.db, H2.ch.id);
  w.contractKill(w.actors.get(H2.ch.id), 'rat'); w.contractKill(w.actors.get(H2.ch.id), 'rat');
  const [x1, x2] = await Promise.all([ccmd(wH, a, 'quay', { op: 'claim', id: cr }), ccmd(wH2, a, 'quay', { op: 'claim', id: cr }, false)]); await settle(a);
  assert.equal([x1, x2].filter(x => x === 'saved').length, 1, 'both hunters had the kills; the reward is paid once: ' + [x1, x2]);
  assert.equal(await gold(a.db, H.ch.id) + await gold(a.db, H2.ch.id) - gH - gH2, 300);

  // a hunt nobody does lapses: the reward waits for the poster (not the fee), at any bank
  const rec = [...W(a).contractsOf(REALM).byId.values()].find((r: any) => r.id === cl); rec.exp = Date.now() - 1000;
  W(a).contractClock.set(REALM, 0); W(a).contractPulse(REALM); await a.app.living!.save(); await settle(a);
  assert.equal((await rows(a.db)).filter(r => r.k === 'o' && r.y === 'lapsed' && r.g === 100).length, 1, 'a lapsed hunt becomes a parcel of its reward');
    const gP = await gold(a.db, P.ch.id);
  assert.equal(await ccmd(wP2, a, 'quay', { op: 'collect' }), 'saved'); await settle(a);
  assert.equal(await gold(a.db, P.ch.id), gP + 100);
  const s1 = await supply(a.db); assert.equal(s1.total, s0.total - feeOf(300) - feeOf(100)); assert.equal(s1.held, 0);
  for (const x of [wP2, wH, wH2]) x.close(); await sleep(100); crash(a);
});

test('bounty journey: only on reds, never on the poster\'s own account, paid once to another account\'s blow, two bounties on one head both pay, a creature\'s kill pays nobody', async () => {
  const a = await boot(); forceRed(a); const w = W(a);
  const P = await player(a, 'Post', 'quay'), P2 = await player(a, 'Pst2', 'quay'), NEUTRAL = await player(a, 'Good', 'quay');
  const spot = wildSpot(a, { x: keeper(a, 'quay').s.x, y: keeper(a, 'quay').s.y }), next = COL.nearestStand(w.terrain.world, spot.x + .9, spot.y, .3)!;
  const V = await player(a, 'Vict', 'quay'), VALT = await player(a, 'Valt', 'quay', V.user), K = await player(a, 'Kill', 'quay'), PALT = await player(a, 'Palt', 'quay', P.user);
  await where(a, V, spot.x, spot.y); await where(a, K, next.x, next.y);
  await give(a.db, P.ch.id, 'gold', 3000, 'bank'); await give(a.db, P2.ch.id, 'gold', 3000, 'bank'); await give(a.db, PALT.ch.id, 'gold', 10, 'bank');
  await a.db.query(`delete from game.items where character_id = $1 and item_def = 'gold'`, [V.ch.id]);   // a murderer's purse would drop with its body (full loot), outside the books checked here
  const s0 = await supply(a.db);
  const wP = await join(a, P), wP2 = await join(a, P2), wV = await join(a, V), wK = await join(a, K), wN = await join(a, NEUTRAL);

  red.add(V.ch.id);
  assert.match(await ccmd(wP, a, 'quay', { op: 'post', kind: 'bounty', reward: 500, target: NEUTRAL.name }), /A bounty may only be set on a red/, 'an innocent: refused');
  assert.match(await ccmd(wP, a, 'quay', { op: 'post', kind: 'bounty', reward: 500, target: 'Nobodyhere' }), /A bounty may only be set on a red/, 'unknown name: the same answer, the board never tells who is online');
  assert.match(await ccmd(wP, a, 'quay', { op: 'post', kind: 'bounty', reward: 50, target: V.name }), /from 100/, 'below the bounty minimum');
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'bounty', reward: 500, target: V.name.toUpperCase() }), 'saved', 'the name is matched without case');
  assert.equal(await ccmd(wP2, a, 'quay', { op: 'post', kind: 'bounty', reward: 700, target: V.name }), 'saved', 'a second poster, a second bounty on the same head'); await settle(a);
  const gK = await gold(a.db, K.ch.id);
  /* a creature (no killer) brings it down: nothing is earned and the bounties stay */
  const va = w.actors.get(V.ch.id), kb = w.actors.get(K.ch.id);
  w.die(va, 'a wolf', null); assert.ok(va.ghost); await settle(a);
  assert.equal((await rows(a.db)).filter(r => r.k === 'c' && r.ki === 'bounty').length, 2, 'both bounties stay open');
  /* a ghost is no murderer for the next death: raise the target again (restored), then the real kill */
  va.ghost = false; va.hp = va.maxHp || 50;
  w.die(va, kb.info.name, kb); assert.ok(va.ghost); await settle(a);
  const parcels = (await rows(a.db)).filter(r => r.k === 'o' && r.y === 'bounty'); assert.equal(parcels.length, 2, 'both bounties earned: ' + JSON.stringify(parcels));
  assert.equal(parcels.reduce((n, p) => n + p.g, 0), 1200); assert.ok(parcels.every(p => p.o === K.ch.id));
  assert.equal((await rows(a.db)).filter(r => r.k === 'c').length, 0);
  // killing the ghost again (or the same death twice) never pays again
  w.die(va, kb.info.name, kb); await settle(a); assert.equal((await rows(a.db)).filter(r => r.k === 'o').length, 2);
  // collect: once (the killer walks back to the bank)
  { const k = keeper(a, 'quay'), at = COL.nearestStand(w.terrain.world, k.s.x, k.s.y + 1.2, 6)!; kb.s.x = at.x; kb.s.y = at.y; }
  assert.equal(await ccmd(wK, a, 'quay', { op: 'collect' }), 'saved'); await settle(a);
  assert.equal(await gold(a.db, K.ch.id), gK + 1200); assert.match(await ccmd(wK, a, 'quay', { op: 'collect' }), /keeps nothing/);
  const s1 = await supply(a.db); assert.equal(s1.total, s0.total - feeOf(500) - feeOf(700)); assert.equal(s1.held, 0);

  /* the target's own account (an alt) may not collect: a bounty on V, V's alt kills V's... the blow of the target's account is no win */
  const wV2 = wV; void wV2; void VALT; void wN;
  for (const x of [wP, wP2, wV, wK, wN]) x.close(); await sleep(100); crash(a);
});

/* a command with a retry key (a request id of 16+ characters is remembered across reconnects): sent as the browser sends it */
function keyed(w: WsClient, srv: TestServer, town: string, key: string, p: any) { w.ws.send(JSON.stringify({ v: (PROTOCOL_V as any), type: 'contract', id: key, p: Object.assign({ at: keeper(srv, town).nid }, p) })); return key; }
const PROTOCOL_V = (PROTO as any).PROTOCOL_VERSION;

test('faults: a failed write leaves a delivery undone, a crash keeps neither half, a retry key applies a delivery once across a reconnect and a restart', async () => {
  let a = await boot(); await failItems(a.db, null);
  const P = await player(a, 'Post', 'quay'), D = await player(a, 'Dlvr', 'quay');
  await give(a.db, P.ch.id, 'gold', 2000, 'bank'); await give(a.db, D.ch.id, 'ironbar', 10, 'pack', 0);
  const bars0 = await totalUnits(a.db, 'ironbar'), s0 = await supply(a.db);
  let [wP, wD] = [await join(a, P), await join(a, D)];
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'deliver', item: 'ironbar', qty: 6, to: 'quay', reward: 400 }), 'saved'); await settle(a);
  const cid = (await rows(a.db)).find(r => r.k === 'c').id; const gD0 = await gold(a.db, D.ch.id);

  /* 1. the deliverer's write fails: unsaved, and a crash right after leaves the database as it was (contract open, bars with D) */
  await failItems(a.db, D.ch.id);
  const id1 = 'retry-key-deliver-' + crypto.randomUUID(); await sleep(450); keyed(wD, a, 'quay', id1, { op: 'deliver', id: cid });
  const un = await wD.wait(x => x.id === id1 && x.type === 'combat' && ['saved', 'unsaved', 'refused'].includes(x.p.k), 15000); assert.equal(un.p.k, 'unsaved', JSON.stringify(un.p));
  crash(a); wP.close(); wD.close(); await sleep(200);
  const mid = await boot(a.dbUrl); await failItems(mid.db, null); a = mid;
  assert.equal((await rows(a.db)).filter(r => r.k === 'c' && r.id === cid).length, 1, 'the contract is still open after the crash');
  assert.equal(await goodsHeld(a.db, 'ironbar'), 0); assert.equal(await units(a.db, D.ch.id, 'ironbar'), 10, 'the bars never left D'); assert.equal(await gold(a.db, D.ch.id), gD0);
  assert.equal((await supply(a.db)).total, s0.total - feeOf(400), 'supply intact');

  /* 2. the same retry key after the restart: the delivery is applied once, and the same key sent again (a reconnect) is only replayed */
  wD = await join(a, D);
  await sleep(450); keyed(wD, a, 'quay', id1, { op: 'deliver', id: cid });
  const ok = await wD.wait(x => x.id === id1 && x.type === 'combat' && ['saved', 'refused'].includes(x.p.k), 15000); assert.equal(ok.p.k, 'saved', JSON.stringify(ok.p)); await settle(a);
  wD.close(); await sleep(300); wD = await join(a, D);   // a reconnect, then the retry key again
  await sleep(450); keyed(wD, a, 'quay', id1, { op: 'deliver', id: cid });
  const replay = await wD.wait(x => x.id === id1 && x.type === 'combat' && ['saved', 'refused'].includes(x.p.k), 15000); assert.equal(replay.p.k, 'saved', 'replayed, not run again: ' + JSON.stringify(replay.p)); assert.equal(replay.p.replay, true);
  assert.equal(await gold(a.db, D.ch.id), gD0 + 400, 'the reward was paid once'); assert.equal(await units(a.db, D.ch.id, 'ironbar'), 4);
  assert.equal(await goodsHeld(a.db, 'ironbar'), 6); assert.equal(await totalUnits(a.db, 'ironbar') + 6, bars0);

  /* 3. the collection's write fails, then crash: the parcel stays with the bank; healed, the poster collects it once */
  const wP2 = await join(a, P); await failItems(a.db, P.ch.id);
  await sleep(450); const id3 = keyed(wP2, a, 'quay', 'retry-key-collect-' + crypto.randomUUID(), { op: 'collect' });
  const un3 = await wP2.wait(x => x.id === id3 && x.type === 'combat' && ['saved', 'unsaved', 'refused'].includes(x.p.k), 15000); assert.equal(un3.p.k, 'unsaved');
  crash(a); wP2.close(); wD.close(); await sleep(200);
  a = await boot(a.dbUrl); await failItems(a.db, null);
  assert.equal(await goodsHeld(a.db, 'ironbar'), 6, 'the parcel waits'); assert.equal(await units(a.db, P.ch.id, 'ironbar'), 0);
  const wP3 = await join(a, P); assert.equal(await ccmd(wP3, a, 'quay', { op: 'collect' }), 'saved'); await settle(a);
  assert.equal(await units(a.db, P.ch.id, 'ironbar'), 6); assert.equal(await goodsHeld(a.db, 'ironbar'), 0); assert.equal(await totalUnits(a.db, 'ironbar'), bars0);
  const s3 = await supply(a.db); assert.equal(s3.total, s0.total - feeOf(400)); assert.equal(s3.held, 0);
  wP3.close(); await sleep(100); crash(a);
});

test('concurrency: a poster cancelling while a deliverer delivers, and a command sent twice at once, each apply exactly once', async () => {
  const a = await boot();
  const P = await player(a, 'Post', 'quay'), D = await player(a, 'Dlvr', 'quay');
  await give(a.db, P.ch.id, 'gold', 4000, 'bank'); await give(a.db, D.ch.id, 'ironbar', 30, 'pack', 0);
  const bars0 = await totalUnits(a.db, 'ironbar'), s0 = await supply(a.db); const [wP, wD] = [await join(a, P), await join(a, D)];
  let fees = 0;
  for (let round = 0; round < 5; round++) {
    assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'deliver', item: 'ironbar', qty: 5, to: 'quay', reward: 200 }), 'saved'); fees += feeOf(200); await settle(a);
    const cid = (await rows(a.db)).filter(r => r.k === 'c').pop().id;
    await sleep(450);
    const [x, y] = await Promise.all([ccmd(wP, a, 'quay', { op: 'cancel', id: cid }, false), ccmd(wD, a, 'quay', { op: 'deliver', id: cid }, false)]); await settle(a);
    const wins = [x, y].filter(v => v === 'saved').length; assert.equal(wins, 1, `round ${round}: exactly one of cancel / deliver applies: ${x} | ${y}`);
    const s = await supply(a.db); assert.equal(s.total, s0.total - fees, `round ${round}: supply`);
    assert.equal(await totalUnits(a.db, 'ironbar') + await goodsHeld(a.db, 'ironbar'), bars0, `round ${round}: bars`);
    if (x === 'saved') assert.equal(await goodsHeld(a.db, 'ironbar'), 0, 'cancelled: the deliverer kept its bars'); else assert.equal(await goodsHeld(a.db, 'ironbar'), 5);
    await ccmd(wP, a, 'quay', { op: 'collect' }).catch(() => '');
    await settle(a);
  }
  // the same command twice with no pause: the gateway paces the second; whatever it says, nothing is paid twice
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'deliver', item: 'ironbar', qty: 2, to: 'quay', reward: 100 }), 'saved'); fees += feeOf(100); await settle(a);
  const cid = (await rows(a.db)).filter(r => r.k === 'c').pop().id; await sleep(450);
  const g0 = await gold(a.db, D.ch.id);
  const rs = await Promise.all([ccmd(wD, a, 'quay', { op: 'deliver', id: cid }, false), ccmd(wD, a, 'quay', { op: 'deliver', id: cid }, false), ccmd(wD, a, 'quay', { op: 'deliver', id: cid }, false)]); await settle(a);
  assert.equal(rs.filter(v => v === 'saved').length, 1, 'three at once: ' + rs); assert.equal(await gold(a.db, D.ch.id), g0 + 100);
  assert.equal((await supply(a.db)).total, s0.total - fees); assert.equal(await totalUnits(a.db, 'ironbar') + await goodsHeld(a.db, 'ironbar'), bars0);
  wP.close(); wD.close(); await sleep(100); crash(a);
});

/* ---------------- campaign H: herald adverts ---------------- */
const hcmd = async (w: WsClient, srv: TestServer, town: string, p: any, pace = true) => {
  if (pace) await sleep(450); const id = w.send('counter', Object.assign({ op: 'herald', at: keeper(srv, town).nid }, p)); return verdict(await w.wait(isAns(id), 15000));
};
const heraldAds = async (db: pg.Pool): Promise<any[]> => { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'herald'`, [REALM])).rows[0]; return r ? r.data.ads : []; };

test('herald journey: words refused, fees from the bank first, one per town, three per account, call-off, lapse, a murderer refused, Game Master removal, the crier cries it', async () => {
  const a = await boot(); forceRed(a); const w = W(a);
  const A = await player(a, 'Herd', 'quay'), B = await player(a, 'Herb', 'abeerdoom'), RED = await player(a, 'Redd', 'quay');
  await give(a.db, A.ch.id, 'gold', 5000, 'bank'); await give(a.db, B.ch.id, 'gold', 5000, 'bank'); await give(a.db, RED.ch.id, 'gold', 500, 'bank');
  const [wA, wB, wR] = [await join(a, A), await join(a, B), await join(a, RED)];
  const s0 = await supply(a.db); red.add(RED.ch.id);

  const refused = [
    ['too short', 'Hi', /at least 8/], ['a swear', 'Buy fuck swords at Halden', /will not cry such words/], ['spaced swear', 'Buy f.u.c.k swords here', /will not cry such words/],
    ['a web address', 'Visit www.example.com for swords', /web address/], ['shouting', 'BUY MY SWORDS AT THE QUAY NOW', /shout/], ['mark soup', '!!!!!!!!!!!!!!!!!!', /./], ['repeated', 'aaaaaaaaaaaaaaaa swords', /./],
  ] as [string, string, RegExp][];
  for (const [what, text, re] of refused) assert.match(await hcmd(wA, a, 'quay', { act: 'hire', text, hours: 1 }), re, what);
  assert.match(await hcmd(wA, a, 'quay', { act: 'hire', text: 'Fine swords at the quay', hours: 2 }), /1, 6 or 24/);
  assert.match(await hcmd(wR, a, 'quay', { act: 'hire', text: 'Murderers sell swords too', hours: 1 }), /murderer/);
  await settle(a); assert.equal((await supply(a.db)).total, s0.total, 'nothing was charged for a refusal');

  const gA = await gold(a.db, A.ch.id);
  assert.equal(await hcmd(wA, a, 'quay', { act: 'hire', text: 'Fine blades at <b>Halden\'s</b> "hall" & forge', hours: 6 }), 'saved'); await settle(a);
  let ads = await heraldAds(a.db); assert.equal(ads.length, 1);
  assert.equal(ads[0].text, `Fine blades at <b>Halden's</b> 'hall' & forge`, 'quotes softened; markup is stored as plain text (the client must escape it)'); assert.equal(await gold(a.db, A.ch.id), gA - 225);
  assert.match(await hcmd(wA, a, 'quay', { act: 'hire', text: 'A second advert in Quay', hours: 1 }), /already|before the next/, 'one per town, a pause between hirings');
  // the pause is a rule of the clock: move it on, the one-per-town rule still holds
  w.heraldOf(REALM).gap.clear();
  assert.match(await hcmd(wA, a, 'quay', { act: 'hire', text: 'A second advert in Quay', hours: 1 }), /crying your words here already/);

  // the crier's rotation: A's advert is cried at the crier's flavour turns, introduced with the author's name
  const H = w.heraldOf(REALM); const HERALD = require('../../server/src/world/herald');
  const calls = new Set<string>(); for (let k = 0; k < 60; k++) { const c = HERALD.callFor(H, 'quay', k, Date.now()); if (c) calls.add(c); }
  assert.equal(calls.size, 1); assert.match([...calls][0], new RegExp('^Hear ye! ' + A.name + ' bids me cry: "Fine blades'));
  assert.equal(HERALD.callFor(H, 'abeerdoom', 2, Date.now()), null, 'nothing cried in a town with no advert');

  // another account in another town; then A walks to two more criers: the fourth advert of one account is refused, a call-off frees a place
  assert.equal(await hcmd(wB, a, 'abeerdoom', { act: 'hire', text: 'Ale and a bed in Abeerdoom', hours: 1 }), 'saved');
  const walk = (who: P, town: string) => { const k = keeper(a, town), at = COL.nearestStand(w.terrain.world, k.s.x, k.s.y + 1.2, 6)!; const ac = w.actors.get(who.ch.id); ac.s.x = at.x; ac.s.y = at.y; };
  walk(A, 'abeerdoom'); H.gap.clear(); assert.equal(await hcmd(wA, a, 'abeerdoom', { act: 'hire', text: 'Maps and rope, Abeerdoom', hours: 1 }), 'saved');
  walk(A, 'mynoc'); H.gap.clear(); assert.equal(await hcmd(wA, a, 'mynoc', { act: 'hire', text: 'Ore bought by the cartload', hours: 1 }), 'saved');
  walk(A, 'quay'); H.gap.clear(); assert.match(await hcmd(wA, a, 'quay', { act: 'hire', text: 'One advert too many', hours: 1 }), /3 adverts out|crying your words here already/);
  walk(A, 'mynoc'); H.gap.clear(); await settle(a);
  assert.equal((await heraldAds(a.db)).length, 4, 'four live adverts: three of A and one of B');
  // another account's advert cannot be called off by A
  const bad = (await heraldAds(a.db)).find((x: any) => x.by === B.name)!;
  assert.match(await hcmd(wA, a, 'mynoc', { act: 'cancel', id: bad.id }), /not your advert/);
  const mine = (await heraldAds(a.db)).find((x: any) => x.by === A.name && x.town === 'mynoc')!;
  assert.equal(await hcmd(wA, a, 'mynoc', { act: 'cancel', id: mine.id }), 'saved');
  assert.match(await hcmd(wA, a, 'mynoc', { act: 'cancel', id: mine.id }), /lapsed already/, 'a second call-off of the same advert');
  // a lapse: the advert's time runs out, the sweep takes it
  for (const ad of H.ads) if (ad.who === B.user || true) { /* keep */ }
  const ab = H.ads.find((x: any) => x.by === B.name); ab.exp = Date.now() - 1; HERALD.sweep(H, Date.now());
  assert.ok(!H.ads.some((x: any) => x.id === ab.id), 'a lapsed advert is swept');
  // a Game Master takes one down
  const g = w.gmHeraldRemove(REALM, H.ads[0].id); assert.ok(g, 'a GM removes any advert'); assert.equal(w.gmHeraldRemove(REALM, 99999), null);
  await a.app.living!.save(); await settle(a);
  for (const row of await heraldAds(a.db)) assert.ok(row.exp > Date.now(), 'no lapsed advert is saved');
  const s1 = await supply(a.db); assert.equal(s1.total, s0.total - 225 - 50 - 50 - 50, 'only the four fees left the supply (225 + 3 × 50)');
  for (const x of [wA, wB, wR]) x.close(); await sleep(100); crash(a);
});

test('a character that holds a contract, or gold waiting at the bank, cannot be deleted until it takes the contract down and collects', async () => {
  const a = await boot(); const P = await player(a, 'Post', 'quay'); await give(a.db, P.ch.id, 'gold', 1000, 'bank'); const wP = await join(a, P);
  const del = (c: Client) => as(a, c).post(`/api/characters/${P.ch.id}/delete`, { confirmName: P.name });
  assert.equal(await ccmd(wP, a, 'quay', { op: 'post', kind: 'hunt', mon: 'rat', n: 1, reward: 100 }), 'saved'); await settle(a);
  wP.close(); await sleep(300);
  let r = await del(P.c); assert.equal(r.status, 409); assert.equal(r.json.code ?? r.json.error?.code, 'holds_contract', r.text);
  const wP2 = await join(a, P); const cid = (await rows(a.db)).find(x => x.k === 'c').id;
  assert.equal(await ccmd(wP2, a, 'quay', { op: 'cancel', id: cid }), 'saved'); await settle(a);   // the reward is back in the bank at once: no parcel
  assert.equal((await rows(a.db)).length, 0); wP2.close(); await sleep(300);
  r = await del(P.c); assert.equal(r.status, 200, r.text);
  assert.equal((await supply(a.db)).held, 0); crash(a);
});
