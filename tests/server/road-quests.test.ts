/* Road quests, batch 7 (game.js GQD BN1 .. DW1) from start to finish on the real server: accepted at the giver's counter over the
   WebSocket, every step done with the server's own commands (talk at a counter, a weapon kill, the ferry, a still, the mapmaker's
   pen, a fishing cast, a campfire, hiding, a bandage, a notice, an escort, a bank deposit), claimed at the giver, paid, and saved
   as done. The test moves the character and lends the stock a quest asks to be brought; it never reports a step itself. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import { startServer, signUp, creation, WsClient, answered, sleep, type TestServer } from './helpers';
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
const REALM = 'anniabreen';
let srv: TestServer, W: any, SF: any, w: WsClient, a: any, id = '';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const SKILLS = ['swordsmanship', 'tactics', 'anatomy', 'healing', 'alchemy', 'cartography', 'fishing', 'camping', 'hiding', 'tracking'];

before(async () => {
  srv = await startServer({});
  const u = await signUp(srv);
  const ch = (await u.c.post('/api/realms/' + REALM + '/characters', creation(uniq('Road')))).json.character; id = ch.id;
  const skills = Object.fromEntries(SKILLS.map(k => [k, { v: 1000, lock: 'locked' }]));
  await srv.db.query('update game.characters set skills = skills || $2::jsonb where id = $1', [id, JSON.stringify(skills)]);
  const s = await WsClient.open(srv, u.c); w = s.w!; w.send('hello', { characterId: id }); await w.wait(m => m.type === 'welcome', 8000);
  W = srv.app.world; SF = W.SF; a = W.actors.get(id); a.gh = { s: 0, end: 'veteran' };
});
after(async () => { w?.close(); await srv?.close(); });

const go = (x: number, y: number) => { a.s.x = x; a.s.y = y; };
const heal = () => { a.hp = SF.maxHp(a.ch); };
const step = (q: string, i: number): number => ((a.ch.quests?.[q]?.p) || [])[i] ?? 0;
const state = (q: string) => a.ch.quests?.[q]?.s;
const count = (def: string): number => SF.count(a.ch.pack, def);
const give = (def: string, n = 1) => { const r = SF.addItem(a.ch.pack, SF.newItem(def, n)); assert.ok(r.ok, def + ': ' + r.reason); if (!SF.ITEMS[def].stack) for (let i = 1; i < n; i++) SF.addItem(a.ch.pack, SF.newItem(def, 1)); W.inventoryChanged(a, true); };
async function until(what: string, f: () => boolean, ms = 30_000, tick?: () => void) {
  const end = Date.now() + ms; while (!f()) { if (Date.now() > end) assert.fail('timed out: ' + what); tick?.(); await sleep(50); }
}
/* a keeper by the start of its name (and town when two share one), standing beside it */
function keeper(name: string) {
  const k: any = [...W.keepers.values()].find((o: any) => o.realmId === REALM && o.post.name.startsWith(name)); assert.ok(k, 'keeper ' + name); return k;
}
function beside(name: string) { const k = keeper(name); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 4)!; go(p.x, p.y); heal(); return k; }
async function ask(p: object) { const why = await answered(w, 'counter', p); assert.equal(why, null, JSON.stringify(p)); }
async function talk(name: string) { const k = beside(name); await ask({ op: 'open', at: k.nid }); }
async function accept(q: string, giver: string) {
  const k = beside(giver); await ask({ op: 'quest', at: k.nid, quest: q, act: 'accept' });
  await until(q + ' accepted', () => state(q) === 'active');
}
async function claim(q: string, giver: string) {
  const gold0 = count('gold'), k = beside(giver); await ask({ op: 'quest', at: k.nid, quest: q, act: 'claim' });
  await until(q + ' done', () => state(q) === 'done');
  const def = W.quests.byId.get(q); assert.equal(count('gold') - gold0, def.reward.gold, q + ' pays its gold');
  const row = (await srv.db.query('select quests from game.characters where id = $1', [id])).rows[0].quests; assert.equal(row[q].s, 'done', q + ' is saved as done');
  const again = await answered(w, 'counter', { op: 'quest', at: k.nid, quest: q, act: 'claim' }); assert.match(String(again), /done and paid/);
}
/* open ground well outside the guards, for the fights and the campfire */
function wild(from: { x: number; y: number }) {
  const pop = W.populations.get(REALM);
  for (let r = 2; r < 250; r += 3) for (let i = 0; i < 24; i++) {
    const t = i / 24 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(t) * r, from.y + Math.sin(t) * r, 1);
    if (q && !pop.prot(q.x, q.y) && COL.canStand(T.world, q.x + 1, q.y)) return q;
  }
  throw new Error('no open ground');
}
/* n creatures of a kind put down by this character's own blade: each set beside it with a little life left. One that the wild
   takes first (a predator, a guard) is not a kill of the character's and is tried again */
async function kill(type: string, n = 1) {
  if (!a.ch.equip.weapon) give('sword');
  for (let done = 0, tries = 0; done < n; tries++) {
    assert.ok(tries < n + 8, 'kills of ' + type);
    const s = wild({ x: 600 + tries * 40, y: 700 }); go(s.x, s.y); heal();
    const c = W.population(REALM).gmAt(type, s.x + 1, s.y, { ev: 'test', name: '', loot: false, gm: 'test' }); assert.ok(c, 'spawn ' + type); c.hp = 1; c.ward = 0;
    assert.equal(W.target(id, c.nid), null);
    await until('kill ' + type, () => c.dead, 60_000, () => { heal(); c.ward = 0; if (c.hp > 1) c.hp = 1; if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > 1.2) go(c.s.x - 1, c.s.y); if (a.armed !== c.nid && !c.dead) W.target(id, c.nid); });
    await sleep(100); if (w.msgs.some(m => m.type === 'combat' && m.p.k === 'death' && m.p.t === c.nid && m.p.by === a.nid)) done++;
  }
}
/* craft once at a station of the recipe's kind, with its inputs and tool */
async function make(rid: string, out: string, qty: number) {
  const r = SF.RECIPE[rid]; assert.ok(r, rid);
  W.setWar(id, false); a.lastCombat = -99;
  if (r.station && r.station !== 'any') {
    const st = W.stationsOf(REALM).find((s: any) => s[0] === r.station); assert.ok(st, 'a ' + r.station);
    const p = COL.nearestStand(T.world, st[1] + .5, st[2] + 1.5, 3)!; go(p.x, p.y);
  }
  if (r.tool && !count(r.tool)) give(r.tool);
  const have = count(out);
  await until(rid, () => count(out) >= have + qty, 120_000, () => {
    heal(); if (a.craft) return;
    for (const [d, n] of Object.entries(r.inputs as Record<string, number>)) if (count(d) < n) give(d, n);
    const why = W.craft(id, { op: 'make', rid, n: 1 }); if (why && !/quickly/.test(why)) assert.fail(rid + ': ' + why);
  });
}

test('BN1 The Rope Across the Strait: the ferry, Dorn, sinew', async () => {
  await accept('BN1', 'Maeve'); assert.ok(count('knife') >= 1, 'the knife is lent');
  const tam = beside('Tam'); give('gold', 100); assert.equal(W.voyage(id, { at: tam.nid }), null);
  await until('ferry', () => step('BN1', 0) >= 1);
  await talk('Dorn'); give('sinew', 4); await claim('BN1', 'Maeve'); assert.equal(count('sinew'), 0, 'handed over');
});
test('BN2 Wolves Past the Fields: three wolves', async () => {
  await accept('BN2', 'Ranger-captain Hale'); await kill('grey_wolf', 2); assert.equal(step('BN2', 0), 2); await kill('timber_wolf'); await claim('BN2', 'Ranger-captain Hale');
});
test('BN3 Rowan’s Winter Shelf: Moira, two draughts brewed and handed over', async () => {
  await accept('BN3', 'Old Rowan'); await talk('Sister Moira'); await make('draught_lesser', 'draught_lesser', 2); await claim('BN3', 'Old Rowan');
});
test('BN4 The Mule Called Turnip: two talks in two towns', async () => {
  await accept('BN4', 'Dorn'); await talk('Old Cray'); await talk('Bess Kettleby'); await claim('BN4', 'Dorn');
});
test('MO1 The Tide That Keeps Its Own Time: a map, a camp, Venn', async () => {
  await accept('MO1', 'Astronomer Iska'); await make('map_local', 'map_local', 1); await until('map counted', () => step('MO1', 0) >= 1);
  give('bedroll'); give('kindling', 5); const s = wild({ x: 2250, y: 800 }); go(s.x, s.y); W.campWet = () => false;
  await until('fire', () => W.firesOf(REALM).some((f: any) => f.by === id), 60_000, () => { if (!count('kindling')) give('kindling', 3); if (!a.task) W.gather(id, { op: 'camp' }); });
  const fire = W.firesOf(REALM).find((f: any) => f.by === id); fire.secureAt = W.now; assert.equal(W.gather(id, { op: 'camp' }), null); assert.ok(step('MO1', 1) >= 1, 'camp made');
  await talk('Archivist Venn'); await claim('MO1', 'Astronomer Iska');
});
test('MO2 Wings Over the Marsh Path: harpies or hiding, marshroot', async () => {
  await accept('MO2', 'Nettle'); await kill('harpy'); await kill('stone_harpy');
  const s = wild({ x: 2250, y: 900 }); go(s.x, s.y); W.setWar(id, false); a.lastCombat = -99;
  await until('hide', () => step('MO2', 0) >= 3, 90_000, () => { heal(); if (a.hidden) { a.hidden = false; } W.hide(id, 'hide'); });
  give('marshroot', 4); await claim('MO2', 'Nettle');
});
test('MO3 Fish Night at the College: four fish landed, four cooked', async () => {
  await accept('MO3', 'Pell'); assert.ok(count('rod') >= 1, 'the rod is lent');
  const k = keeper('Pell'); let spot: any = null;
  for (let r = 3; r < 200 && !spot; r++) for (let dx = -r; dx <= r && !spot; dx++) for (const dy of [-r, r]) {
    const x = Math.floor(k.s.x) + dx, y = Math.floor(k.s.y) + dy, sp = W.spot(x, y); if (!sp || sp.skill !== 'fishing') continue;
    const p = COL.nearestStand(T.world, x + .5, y + .5, 2); if (p && Math.hypot(p.x - x - .5, p.y - y - .5) <= 2.5) { spot = { x, y, p }; break; }
  }
  assert.ok(spot, 'water near the college'); go(spot.p.x, spot.p.y); W.setWar(id, false);
  let cast = 0;
  await until('four fish', () => step('MO3', 0) >= 4, 180_000, () => { heal(); if (!a.task && Date.now() > cast) { cast = Date.now() + 300; W.gather(id, { op: 'start', x: spot.x, y: spot.y }); } });
  give('cookedfish', 4); await claim('MO3', 'Pell');
});
test('VS4 Nobody Walks Alone: a notice, an escort taken and brought in', async () => {
  await accept('VS4', 'Adda');
  const q = beside('Quill'); assert.equal(W.board(id, { op: 'post', at: q.nid, title: 'Escort wanted', text: 'Walking out of Vespar at dusk.' }), null); assert.equal(step('VS4', 0), 1);
  const E = SF.ESCORT, offer = E.offers('vespar', W.wall())[0]; assert.ok(offer, 'a traveller asks');
  await ask({ op: 'escort', at: q.nid, act: 'take', offer: offer.id }); await until('taken', () => step('VS4', 1) >= 1);
  const j = W.escorts.journeys.get(id); const bank: any = [...W.keepers.values()].find((k: any) => k.realmId === REALM && k.post.kind === 'bank' && SF.BOARD.townOf(k.post) === offer.to); assert.ok(bank, 'a bank in ' + offer.to);
  const p = COL.nearestStand(T.world, bank.s.x, bank.s.y + 1.2, 4)!; go(p.x, p.y); j.f.s.x = p.x + .5; j.f.s.y = p.y;
  await ask({ op: 'escort', at: bank.nid, act: 'claim' }); await until('brought in', () => step('VS4', 2) >= 1); await claim('VS4', 'Adda');
});
test('DB1 The Bell Under the Boats: two bell sentinels', async () => { await accept('DB1', 'Salt Hanna'); await kill('sentinel', 2); await claim('DB1', 'Salt Hanna'); });
test('DL1 Mind the Mirrors: three mummies, then Iska', async () => { await accept('DL1', 'Archivist Venn'); await kill('mummy', 3); await talk('Astronomer Iska'); await claim('DL1', 'Archivist Venn'); });
test('DH1 The Lantern That Came Back: two earth elementals, then Tollin', async () => { await accept('DH1', 'Sister Ewe'); await kill('earth_elemental', 2); await talk('Tollin'); await claim('DH1', 'Sister Ewe'); });
test('DG1 Count What You Take: an alligator, a serpent twice over, a deposit', async () => {
  await accept('DG1', 'Quill'); await kill('alligator', 2); await kill('giant_serpent'); assert.equal(step('DG1', 0), 4);
  give('gold', 10); const k = beside('Quill'); await ask({ op: 'depositgold', at: k.nid }); await claim('DG1', 'Quill');
});
test('DS1 Names in the Keeper’s Book: a wraith and a grave knight, then Cael', async () => {
  await accept('DS1', 'Sister Ilse'); await kill('pale_wraith'); await kill('grave_knight'); await talk('Brother Cael'); await claim('DS1', 'Sister Ilse');
});
test('DW1 Those Who Asked for Bread: three of the Tithe, three wounds bound', async () => {
  await accept('DW1', 'Sister Moira'); const tithe = Object.keys(W.population(REALM).data.species).filter(k => k.startsWith('tithe_')); assert.ok(tithe.length, 'the Tithe is exported');
  await kill(tithe[0], 2); await kill(tithe[tithe.length - 1]);
  W.setWar(id, false); beside('Sister Moira'); give('bandage', 20);
  let sent = 0;
  await until('three wounds', () => step('DW1', 1) >= 3, 180_000, () => {
    if (step('DW1', 1) >= 3) return; const b = a.ch.pack.items.find((i: any) => i.id === 'bandage'); if (!b) return give('bandage', 10);
    if (!W.uses.get(id)?.band && Date.now() > sent) { sent = Date.now() + 500; a.hp = SF.maxHp(a.ch) - 25; w.send('item', { op: 'use', item: b.sid }); }
  });
  await claim('DW1', 'Sister Moira');
});

test('company formed and a traveller taken before the work was asked for still count', async () => {
  delete a.ch.quests?.VS4;
  W.partyBy.set(id, { id: -1, realmId: REALM, leader: id, members: [{ id, loot: false }, { id: 'a friend', loot: false }] });
  const J = W.escorts.journeys, has = J.has; J.has = (k: string) => k === id || has.call(J, k);   // a journey in hand, without walking one
  try {
    await accept('VS4', 'Adda');
    assert.equal(step('VS4', 0), 1, 'the party you are already in');
    assert.equal(step('VS4', 1), 1, 'the traveller already with you');
    assert.equal(step('VS4', 2), 0);
  } finally { W.partyBy.delete(id); J.has = has; }
});
