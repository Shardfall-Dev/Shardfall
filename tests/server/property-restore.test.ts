/* PL-02-04 — the property restore drill (docs/server/BACKUPS.md, docs/launch/RELEASE_GATES.md "Backups"): player property is
   irreplaceable, and a backup that has not been restored does not count. Over the real server, the real backup tool and
   PostgreSQL:
     · a realm is filled the way players fill it: gold and goods in backpacks and banks (GM grants, journalled), a weapon wielded,
       trained skills and stats, tamed pets (one bonded, one pack beast with cargo), a house with locked-down goods and a secure
       container with goods inside, a hired vendor with goods on sale, gold taken from a sale and another player's purchase;
     · `backup` (server/src/ops/backup.ts, the same code as `npm run db:backup`) takes it while the server runs; `restore` puts it
       into an EMPTY database; every character's property, every house, every vendor and the economy audit read back from the
       restored database are identical to what the source held, field for field;
     · a fresh server boots on the restored database: the characters come back with their items and pets, the house stands with
       its storage, the vendor with its goods and takings, a sale still works on it, and the supply audit balances to the coin.
   Any drift fails with the field that moved. The timings (backup, restore, boot) are written to PROPERTY_DRILL_REPORT when it is
   set, toward the recovery-time numbers in docs/server/BACKUPS.md. The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import crypto = require('node:crypto');
import pg = require('pg');
import H = require('../../shared/housing');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask } from '../../server/src/world/housing';
import { auditSupply } from '../../server/src/world/ledger';
import { backup, verify, restore, status, type Target } from '../../server/src/ops/backup';
import { hashGmPassword } from '../../server/src/gm/password';
import { startServer, creation, WsClient, Client, ADMIN_DB, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const MASK = loadHousingMask(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GM_PW = 'test-only-gm-password';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-property-'));
const made: string[] = [], open: TestServer[] = [];
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  await srv?.close();
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect();
  for (const n of made) await a.query(`drop database if exists ${n} with (force)`);
  await a.end(); fs.rmSync(tmp, { recursive: true, force: true });
});

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function emptyDb(): Promise<Target> {
  const n = 'sf_restore_' + crypto.randomBytes(5).toString('hex'); made.push(n);
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`create database ${n}`); await a.end();
  return { url: ADMIN_DB.replace(/\/[^/]*$/, '/' + n), ssl: false };
}
/* a signed-in player: the same subject signs in on the restored server (a restored account is found by its subject) */
interface P { subject: string; c: Client; ch: any; acc: string }
async function signIn(s: TestServer, subject: string) {
  const sess = await s.app.sessions.create({ user: { id: subject }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(s.base); c.cookies.set('sf_session', sess.token); c.csrf = sess.csrf; return c;
}
async function player(s: TestServer, tag: string, at: { x: number; y: number }, o: object = {}): Promise<P> {
  const subject = 'drill-' + crypto.randomUUID(), c = await signIn(s, subject);
  const r = await c.post(RT, creation(uniq(tag), o)); assert.equal(r.status, 201, r.text); const ch = r.json.character;
  await s.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  const acc = (await s.db.query('select account_id from game.characters where id = $1', [ch.id])).rows[0].account_id as string;
  return { subject, c, ch, acc };
}
async function join(s: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(s, c); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id });
  const welcome = await w!.wait(m => m.type === 'welcome', 8000); return { w: w!, welcome };
}
/* value commands, answered after commit (or refused) */
async function valueCmd(w: WsClient, type: string, p: any): Promise<string> {
  await sleep(H.OP_PACE_MS + 30);
  const id = w.send(type, p);
  const m = await w.wait(x => x.id === id && (x.type === 'error' || x.type === 'combat' && (x.p.k === 'saved' || x.p.k === 'refused' || x.p.k === 'unsaved')), 15000);
  return m.type === 'error' ? 'error ' + JSON.stringify(m.p) : m.p.k === 'saved' ? 'saved' : String(m.p.reason || m.p.k);
}
async function itemCmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(250); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
/* open wild land for a cottage, away from the town */
function landSpot() {
  for (let y = 860; y < MASK.H - 30; y += 13) for (let x = 960; x < MASK.W - 30; x += 17)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok && COL.canStand(T.world, x + 2.5, y + 2.5) && COL.canStand(T.world, x + 1.5, y + 4.5)) return { x, y };
  throw new Error('no land');
}

/* Everything a player owns, as the database holds it, in a stable order. Timestamps that only say when a row was last written
   are left out; everything that is property (what, how many, where it is kept, its properties) is in. */
async function property(db: pg.Pool | pg.Client) {
  const chars = (await db.query(`select id, account_id, name, str, dex, int, stat_locks, skills, skill_pool, hp, stam, mana, pets, deleted_at
    from game.characters where realm_id = $1 order by id`, [REALM])).rows;
  const items = (await db.query(`select i.id, i.character_id, i.container, i.slot, i.position, i.item_def, i.qty, i.props, i.state_version
    from game.items i join game.characters c on c.id = i.character_id where c.realm_id = $1 order by i.id`, [REALM])).rows;
  const houses = (await db.query(`select id, account_id, owner_id, plan, x, y, side, name, lists, upkeep, flags, rev from game.houses where realm_id = $1 order by id`, [REALM])).rows;
  const store = (await db.query(`select hi.id, hi.house_id, hi.item_def, hi.qty, hi.props, hi.state, hi.container, hi.access
    from game.house_items hi join game.houses h on h.id = hi.house_id where h.realm_id = $1 order by hi.id`, [REALM])).rows;
  const world = (await db.query(`select key, version, data from game.world_state where realm_id = $1 and key in ('vendors', 'ground', 'contracts') order by key`, [REALM])).rows;
  const accounts = (await db.query(`select id, auth_subject from game.accounts order by id`)).rows;
  return { chars, items, houses, store, world, accounts };
}
/* the first field that differs, by name, so a drift names itself */
function sameProperty(want: any, got: any, where: string) {
  for (const k of Object.keys(want)) {
    assert.equal(got[k].length, want[k].length, `${where}: ${k} rows ${want[k].length} → ${got[k].length}`);
    want[k].forEach((row: any, i: number) => assert.deepEqual(got[k][i], row, `${where}: ${k} row ${row.id ?? row.key} changed`));
  }
}
const goldOf = (db: pg.Pool, id: string, container?: string) => db.query(`select coalesce(sum(qty), 0)::bigint as g from game.items where character_id = $1 and item_def = 'gold'` + (container ? ` and container = '${container}'` : ''), [id]).then(r => Number(r.rows[0].g));
const auditView = (a: any) => ({ drift: a.drift, supply: a.supply, exists: a.exists, holdersOff: a.holdersOffCount, sources: a.sources, sinks: a.sinks });

let O: P, B: P, houseId = '', vendorId = '', stockedSid = '', boughtSid = '', dir = '';
let want: Awaited<ReturnType<typeof property>>, auditWant: any;
const times: Record<string, number> = {};

test('a realm full of player property: gold, banks, gear, skills, pets, a house with storage, a vendor with goods; the audit balances', async () => {
  const land = landSpot(), W = srv.app.world;
  const door = H.outside(H.doorOf('cottage_timber', land.x, land.y, 'S')!), yard = { x: door.x, y: door.y + 1.5 };   // outside the door: pets never stand in a house
  O = await player(srv, 'Owner', yard);
  B = await player(srv, 'Buyer', { x: land.x + 1.5, y: land.y + 4.5 }, { skills: [['archery', 50], ['tactics', 30], ['healing', 20]] });
  const G = await player(srv, 'Warden', { x: land.x + 6, y: land.y + 8 });
  srv.app.cfg.gm.roles.set(G.acc, 'admin');
  assert.equal((await G.c.post('/api/gm/login', { password: GM_PW })).status, 200, 'GM login');

  /* gold and goods from nothing go through the GM's audited, journalled grant: the economy audit sees every coin */
  const grant = async (p: P, itemDef: string, qty: number, container: 'pack' | 'bank') => {
    const r = await G.c.post('/api/gm/grant', { characterId: p.ch.id, itemDef, qty, container, requestId: crypto.randomUUID(), reason: 'restore drill seed' });
    assert.equal(r.status, 200, r.text);
  };
  await grant(O, 'gold', 1250, 'pack'); await grant(O, 'gold', 4321, 'bank'); await grant(O, 'katana', 1, 'pack'); await grant(O, 'katana', 1, 'bank');
  await grant(O, 'bandage', 37, 'bank'); await grant(B, 'gold', 900, 'pack'); await grant(B, 'gold', 2500, 'bank');

  /* trained skills and stats (not currency: written as training would leave them) */
  await srv.db.query(`update game.characters set skills = skills || $2::jsonb, str = 71, dex = 44, int = 35 where id = $1`,
    [O.ch.id, JSON.stringify({ animaltaming: 734, animallore: 612, blacksmithy: 905, swordsmanship: 880 })]);
  /* tamed pets, as the character row keeps them: a bonded hound and a pack horse carrying cargo */
  const pets = [
    { id: 'pet-hound-' + crypto.randomBytes(3).toString('hex'), type: 'hound', hp: 20, order: 'follow', x: yard.x - .8, y: yard.y + .8, loyal: 7, fedAgo: 60, bond: 999999, bd: 1 },
    { id: 'pet-pack-' + crypto.randomBytes(3).toString('hex'), type: 'pack_horse', hp: 30, order: 'stay', x: yard.x + 1, y: yard.y + .6, loyal: 6, pack: [SF.newItem('bandage', 25)] },
  ];
  await srv.db.query(`update game.characters set pets = $2::jsonb where id = $1`, [O.ch.id, JSON.stringify(pets)]);

  /* the owner's cottage, as housing writes it, its doors open (a shop) */
  houseId = crypto.randomUUID();
  await srv.db.query(`insert into game.houses (id, realm_id, account_id, owner_id, plan, x, y, side, name, lists, upkeep, flags) values ($1, $2, $3, $4, 'cottage_timber', $5, $6, 'S', 'Drill Hall', '{}'::jsonb, $7::jsonb, '{"open": true}'::jsonb)`,
    [houseId, REALM, O.acc, O.ch.id, land.x, land.y, JSON.stringify(H.fresh('cottage_timber', Math.floor(Date.now() / 1000)))]);
  await W.loadHouses(REALM);

  const { w: wo, welcome } = await join(srv, O.c, O.ch.id), { w: wb } = await join(srv, B.c, B.ch.id);
  assert.equal(welcome.p.character.pets.length, 2, 'both pets came with their owner');
  assert.equal(W.livePets(W.actors.get(O.ch.id)!).length, 2, 'and into the world beside them');
  const lo = W.actors.get(O.ch.id)!, lb = W.actors.get(B.ch.id)!;
  /* goods a player would have made or bought (no gold: the audit counts gold) */
  const add = (a: any, id: string, qty = 1) => { const it = SF.newItem(id, qty); SF.addItem(a.ch.pack, it); return it; };
  const contract = add(lo, H.VENDOR.CONTRACT), dagger = add(lo, 'dagger'), cleaver = add(lo, 'cleaver'), shelfDagger = add(lo, 'dagger'), box = add(lo, 'lockbox'); add(lo, 'bandage', 12);   // joins the starter bandages
  W.inventoryChanged(lo, true); await sleep(400); await settle(srv);
  const bd = (lo.ch.pack.items as any[]).find(i => i.id === 'bandage'); assert.ok(bd && bd.sid && bd.qty >= 12, 'a stack of bandages');

  /* a weapon wielded: the granted katana from the backpack */
  const inv = (lo.ch.pack.items as any[]).find(i => i.id === 'katana'); assert.ok(inv, 'the granted katana is in the pack');
  assert.equal(await itemCmd(wo, { op: 'unequip', slot: 'weapon' }), null);
  assert.equal(await itemCmd(wo, { op: 'equip', item: inv.sid }), null); await sleep(300); await settle(srv);
  assert.equal((await srv.db.query(`select container, slot from game.items where id = $1`, [inv.sid])).rows[0].slot, 'weapon', 'the katana is wielded');

  /* the house: a lock down, a secure container with goods inside */
  lo.s.x = land.x + 2.5; lo.s.y = land.y + 3; (W as any).place(lo);
  assert.equal(await valueCmd(wo, 'house', { op: 'down', id: houseId, item: shelfDagger.sid }), 'saved');
  assert.equal(await valueCmd(wo, 'house', { op: 'secure', id: houseId, item: box.sid, access: 'friend' }), 'saved');
  assert.equal(await valueCmd(wo, 'house', { op: 'put', id: houseId, box: box.sid, item: bd.sid }), 'saved');

  /* the vendor: hired, stocked with two goods, one bought by another player */
  assert.equal(await valueCmd(wo, 'vendor', { op: 'place', item: contract.sid, x: land.x + 2.5, y: land.y + 3.5 }), 'saved');
  const v = W.vendorsOf(REALM).live()[0]; assert.ok(v, 'the vendor stands'); vendorId = v.id;
  assert.equal(await valueCmd(wo, 'vendor', { op: 'stock', at: v.keeper.nid, item: dagger.sid, price: 40, desc: 'keen' }), 'saved');
  assert.equal(await valueCmd(wo, 'vendor', { op: 'stock', at: v.keeper.nid, item: cleaver.sid, price: 75, desc: 'heavy' }), 'saved');
  stockedSid = cleaver.sid; boughtSid = dagger.sid;
  lb.s.x = land.x + 1.5; lb.s.y = land.y + 4.5;
  assert.equal(await valueCmd(wb, 'vendor', { op: 'buy', at: v.keeper.nid, item: dagger.sid, price: 40 }), 'saved');
  assert.equal(v.gold, 40, 'the vendor holds the takings');

  /* the owner steps out into the yard where the pets wait */
  lo.s.x = yard.x; lo.s.y = yard.y; (W as any).place(lo); await sleep(200);
  assert.equal(W.livePets(lo).length, 2, 'both pets in the world: ' + JSON.stringify(lo.pets));
  /* everyone leaves; the world's own save writes the living rows */
  await settle(srv); wo.close(); wb.close(); await sleep(400); await settle(srv); await srv.app.living!.save(); await settle(srv);

  want = await property(srv.db);
  const ownerItems = want.items.filter((i: any) => i.character_id === O.ch.id);
  assert.ok(ownerItems.some((i: any) => i.container === 'bank' && i.item_def === 'katana'), 'a katana in the bank');
  assert.ok(ownerItems.some((i: any) => i.container === 'equip' && i.slot === 'weapon' && i.item_def === 'katana'), 'a katana wielded');
  assert.equal(await goldOf(srv.db, O.ch.id, 'bank'), 4321); assert.equal(await goldOf(srv.db, B.ch.id, 'bank'), 2500);
  assert.equal(want.store.length, 3, 'a lock down, a secure container and what is in it');
  const ownerRow = want.chars.find((c: any) => c.id === O.ch.id);
  assert.equal(ownerRow.pets.length, 2, 'both pets written back with the character');
  assert.ok(ownerRow.pets.some((r: any) => r.bd === 1), 'the bond is kept'); assert.ok(ownerRow.pets.some((r: any) => (r.pack || []).length === 1), 'the cargo is kept');
  const vrow = want.world.find((r: any) => r.key === 'vendors')!.data.v; assert.equal(vrow.length, 1); assert.equal(vrow[0].g, 40); assert.deepEqual(vrow[0].it.map((g: any) => g.s), [cleaver.sid]);
  auditWant = await auditSupply(srv.app.db, REALM);
  assert.equal(auditWant.drift, 0, 'the journal explains every coin: ' + JSON.stringify(auditWant.holdersOff));
  assert.equal(auditWant.holdersOffCount, 0, JSON.stringify(auditWant.holdersOff));
  assert.ok(auditWant.sources.gm_grant >= 1250 + 4321 + 900 + 2500, 'the grants are journalled');
});

test('backup while the server runs, restore into an empty database: every character, house, vendor and the audit identical', async () => {
  let t = Date.now();
  const b = await backup({ url: srv.dbUrl, ssl: false }, tmp); times.backupMs = Date.now() - t; dir = b.dir;
  times.dumpBytes = b.manifest.bytes;
  t = Date.now(); await verify(dir); times.verifyMs = Date.now() - t;
  const realm = b.manifest.fingerprint.realms[REALM];
  assert.equal(realm.drift, 0, 'balanced in the snapshot'); assert.equal(realm.holdersOff, 0);
  assert.equal(realm.characters, want.chars.length); assert.equal(realm.items, want.items.length);

  const dst = await emptyDb();
  t = Date.now(); const r = await restore(dir, dst); times.restoreMs = Date.now() - t;
  assert.deepEqual(r.diffs, [], 'the restored data matches the manifest, every table and sequence');
  const c = new pg.Client({ connectionString: dst.url }); await c.connect();
  try { sameProperty(want, await property(c), 'restored database'); } finally { await c.end(); }
  const st = await status(dst); assert.equal(st.realms[REALM].drift, 0);
  const a = await (async () => { const p = new pg.Pool({ connectionString: dst.url }); try { return await auditSupply(p as any, REALM); } finally { await p.end(); } })();
  assert.deepEqual(auditView(a), auditView(auditWant), 'the restored economy is the source\'s, coin for coin');
});

test('a server boots on the restored database: characters, pets, the house and the vendor come back; a sale still works; the audit balances', async () => {
  const dst = await emptyDb(); assert.deepEqual((await restore(dir, dst)).diffs, []);
  let t = Date.now(); const s2 = await startServer({}, { dbUrl: dst.url, keep: true }); open.push(s2); times.bootMs = Date.now() - t;
  const W = s2.app.world;
  /* the living rows as the restored database holds them, before anyone comes in */
  const h = W.housesOf(REALM).get(houseId); assert.ok(h, 'the house stands'); assert.equal(h!.store.size, 3, 'with its storage');
  const v = W.vendorsOf(REALM).live().find((x: any) => x.id === vendorId); assert.ok(v, 'the vendor stands');
  assert.equal(v!.gold, 40, 'with its takings'); assert.deepEqual(v!.goods.map((g: any) => g.it.sid), [stockedSid], 'with the goods on sale');

  /* the owner and the buyer sign in again (the same subject) and come back with everything */
  const co = await signIn(s2, O.subject), cb = await signIn(s2, B.subject);
  t = Date.now(); const { w: wo, welcome } = await join(s2, co, O.ch.id); times.firstJoinMs = Date.now() - t;
  const { w: wb } = await join(s2, cb, B.ch.id);
  const mine = want.items.filter((i: any) => i.character_id === O.ch.id).map((i: any) => i.id).sort();
  assert.deepEqual((welcome.p.character.items as any[]).map(i => i.id).sort(), mine, 'every item back on the owner');
  const petIds = want.chars.find((c: any) => c.id === O.ch.id).pets.map((r: any) => r.id).sort();
  assert.deepEqual((welcome.p.character.pets as any[]).map(r => r.id).sort(), petIds, 'both pets back');
  await sleep(300); const ao = W.actors.get(O.ch.id)!;
  assert.equal(W.livePets(ao).length, 2, 'and in the world beside their owner: ' + JSON.stringify(ao.pets));

  /* the restored vendor still trades: the buyer takes the cleaver, the gold moves once */
  const lb = W.actors.get(B.ch.id)!; lb.s.x = v!.keeper.s.x - .8; lb.s.y = v!.keeper.s.y + .8; (W as any).place(lb);
  const g0 = await goldOf(s2.db, B.ch.id);
  assert.equal(await valueCmd(wb, 'vendor', { op: 'buy', at: v!.keeper.nid, item: stockedSid, price: 75 }), 'saved');
  assert.equal(await goldOf(s2.db, B.ch.id), g0 - 75);
  assert.equal((await s2.db.query('select character_id from game.items where id = $1', [stockedSid])).rows[0].character_id, B.ch.id, 'the buyer holds the very cleaver');
  assert.equal((await s2.db.query('select count(*)::int as n from game.items where id = $1', [boughtSid])).rows[0].n, 1, 'the dagger bought before the backup is still one item');

  await settle(s2); wo.close(); wb.close(); await sleep(400); await settle(s2); await s2.app.living!.save(); await settle(s2);
  /* after a visit, a sale and a world save: the property that was not traded is unchanged */
  const got = await property(s2.db);
  const untouched = (x: any[]) => x.filter((i: any) => i.id !== stockedSid && !(i.item_def === 'gold' && i.character_id === B.ch.id));
  assert.deepEqual(untouched(got.items).map((i: any) => [i.id, i.character_id, i.container, i.slot, i.item_def, i.qty]),
    untouched(want.items).map((i: any) => [i.id, i.character_id, i.container, i.slot, i.item_def, i.qty]), 'every other item where it was');
  assert.deepEqual(got.store, want.store, 'the house storage');
  const a = await auditSupply(s2.app.db, REALM);
  assert.equal(a.drift, 0, JSON.stringify(a.holdersOff)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  assert.equal(a.exists, auditWant.exists, 'a sale moves gold, it never makes or loses any');

  times.characters = want.chars.length; times.items = want.items.length;
  const report = process.env.PROPERTY_DRILL_REPORT;
  if (report) fs.writeFileSync(report, JSON.stringify({ at: new Date().toISOString(), ...times }, null, 2) + '\n');
  console.log('# property drill timings ' + JSON.stringify(times));
});

test('the comparison fails loudly: one coin, one pet\'s loyalty or one stored good changed after a restore is caught by name', async () => {
  const cases: [string, string, RegExp][] = [
    ['gold', `update game.items set qty = qty + 1 where id = (select id from game.items where item_def = 'gold' and container = 'bank' order by id limit 1)`, /items row .* changed/],
    ['pet', `update game.characters set pets = jsonb_set(pets, '{0,loyal}', '1') where jsonb_array_length(pets) > 0`, /chars row .* changed/],
    ['house good', `delete from game.house_items where container is not null`, /store rows 3 → 2/],
    ['vendor good', `update game.world_state set data = jsonb_set(data, '{v,0,g}', '41') where key = 'vendors'`, /world row vendors changed/],
  ];
  for (const [what, sql, why] of cases) {
    const dst = await emptyDb(); assert.deepEqual((await restore(dir, dst)).diffs, []);
    const c = new pg.Client({ connectionString: dst.url }); await c.connect();
    try { await c.query(sql); const got = await property(c); assert.throws(() => sameProperty(want, got, 'tampered'), why, what + ' drift caught'); }
    finally { await c.end(); }
  }
});
