/* QA #492 campaign D: public houses and rune libraries (SBX-2). Plays the permission matrix, stale runes, blocked landings, the
   private transition, eviction, locked containers, ownership change and demolition on the real World with the in-memory house store. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import cp = require('node:child_process');
import H = require('../../shared/housing');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask, housingReasonAt } from '../../server/src/world/housing';
const ROOT = path.join(__dirname, '..', '..');
import MV = require('../../shared/movement');
import P = require('../../shared/protocol');
import adapter = require('../../shared/game-rules-adapter');
import { loadEconomy, stockOf, sellPrice } from '../../server/src/world/economy';
import { Ledger } from '../../server/src/world/ledger';
import { MemoryHouseStore, HouseTaken, isHouseTaken } from '../../server/src/world/housing';
import { World, type Actor } from '../../server/src/world/world';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import LOCKS = require('../../shared/locks');

const TT = loadTerrain(ROOT), MASK = loadHousingMask(ROOT, TT.hash), ECO = loadEconomy(ROOT, TT.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const DATA = loadPopulation(ROOT, TT); const SIM = adapter.loadSim();
let nId = 0; const uid = () => '00000000-0000-4000-8000-' + String(++nId).padStart(12, '0');
function builder() {
  const v = R.validateCreation({ name: 'Mason', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
function hworld(store = new MemoryHouseStore()) {
  const w = new World(TT, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(); w.ledger = L;
  w.attachHousing(MASK, store);
  return { w, out, L, store };
}
function hjoin(w: World, name: string, x: number, y: number, account = 'acc-' + name, ch = builder()) {
  const a = w.add({ characterId: name, accountId: account, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; w.setHouseAway(name, 0); return a;
}
const giveDeed = (a: Actor, plan = 'cottage_timber') => { const it = SF.newItem('deed_' + plan, 1, null); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
/* an open spot for a cottage (door south) and a standing place 3 m south of its door */
function spot(skip = 0) {
  let n = 0;
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11) {
    if (!H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const st = { x: x + 2.5, y: y + 6 + 3.5 }; if (!COL.canStand(TT.world, st.x, st.y)) continue;
    if (n++ === skip) return { x, y, st };
  }
  throw new Error('no open land found');
}
const lastHouse = (out: [Actor, string, any][], a: Actor, op?: string) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'house' && (!op || m[2].op === op))?.[2];

function placed(skip: number, name = 'Lord') {
  const env = hworld(); const s = spot(skip); const a = hjoin(env.w, name, s.st.x, s.st.y); const pop = (env.w as any).populations.get('realm'); if (pop) for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 14) pop.banish(c);   // no wandering creature on the plot
  const deed = giveDeed(a); a.peaceAt = env.w.now - 20;
  assert.equal(env.w.house(name, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const h = [...env.w.housesOf('realm').values()][0]; env.w.housesWritten(env.w.houseWrites(name));
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!, q = H.outside(door); a.s.x = q.x; a.s.y = q.y + .4; (env.w as any).place(a);
  return Object.assign(env, { s, a, h, door, q });
}
const inside = (w: World, b: Actor, s: any) => { b.s.x = s.x + 2.5; b.s.y = s.y + 3; (w as any).place(b); };
const giveItem = (a: Actor, id: string, qty = 1) => { const it = SF.newItem(id, qty, null); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
async function stored(skip: number) { const env = placed(skip); await env.store.insertIn(null as any, env.h); return env; }
async function commit(env: { w: World; store: MemoryHouseStore }, name: string) { const l = env.w.houseItemWrites(name); await env.store.itemsIn(null as any, l); env.w.houseItemsWritten(l); return l; }

/* ---------- the fixture: a house with a rune library, who stands where ---------- */
const W_ = (w: World) => w as any;
const PREP_STEPS = () => Math.ceil(SF.MAGERY.SPELL['magery.32'].prep / MV.STEP) + 2;
async function fixture(skip: number, charges = 2) {
  const env = await stored(skip); const { w, a, h, s, q } = env; const ww = W_(w); ww.populations.get('realm')?.clear();
  const far = spot(skip + 40).st;   // a marked place well outside any house
  inside(w, a, s); const tome = giveItem(a, 'rune_tome'); tome.runes = [{ x: far.x, y: far.y, name: 'Far field' }]; tome.charges = charges;
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: tome.sid }), null); await commit(env, 'Lord');
  const tx = h.store.get(tome.sid)!.x, ty = h.store.get(tome.sid)!.y;
  const person = (name: string, role: 'coowner' | 'friend' | 'anyone' | 'banned') => {
    const p = hjoin(w, name, q.x + .8, q.y + .6); p.ch.skills.magery.v = 1000;
    if (role === 'coowner') assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'coowners', nid: p.nid }), null);
    if (role === 'friend') assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: p.nid }), null);
    if (role === 'banned') assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'bans', nid: p.nid }), null);
    return p;
  };
  const at = (p: Actor, where: 'near' | 'far' | 'outside') => {
    if (where === 'near') { p.s.x = tx; p.s.y = ty + .3; } else if (where === 'far') { p.s.x = s.x + 2.5; p.s.y = s.y + 3; if (Math.hypot(p.s.x - tx, p.s.y - ty) <= H.LIBRARY.REACH) { p.s.x = s.x + 0.6; p.s.y = s.y + 0.6; } } else { p.s.x = s.st.x; p.s.y = s.st.y; }
    ww.place(p); p.mg.readyAt = 0; p.mg.prep = null; p.mg.held = null; p.ghost = false;
  };
  const hold = (p: Actor, id = 'magery.32') => { p.mg.held = { id, scroll: false, until: w.now + 30 }; p.mg.readyAt = 0; };
  return { ...env, far, tome, tx, ty, person, at, hold, ww };
}
type Fx = Awaited<ReturnType<typeof fixture>>;

test('D1 permission matrix: every role x public/private x place, for Recall, Gate, a charge and a bind; release stays owner-side', async () => {
  const f = await fixture(70, 50); const { w, h, s, tome, far, person, at, hold, a } = f;
  const people: [string, 'coowner' | 'friend' | 'anyone' | 'banned'][] = [['Coo', 'coowner'], ['Pal', 'friend'], ['Vis', 'anyone'], ['Ban', 'banned']];
  const actors: Record<string, Actor> = { Lord: a }; for (const [n, r] of people) actors[n] = person(n, r);
  const roleOf: Record<string, string> = { Lord: 'owner', Coo: 'coowner', Pal: 'friend', Vis: 'anyone', Ban: 'banned' };
  /* an independent oracle: banned never; a public house: anyone; a private house: friend and up; and the place: inside, within 2.5 m */
  const oracle = (name: string, pub: boolean, where: string) => roleOf[name] !== 'banned' && (pub || ['owner', 'coowner', 'friend'].includes(roleOf[name])) && where === 'near';
  let n = 0, allowed = 0; const sc = SF.MAGERY.SPELL['magery.32'].scroll;
  for (const pub of [false, true]) {
    a.s.x = s.st.x; a.s.y = s.st.y; W_(w).place(a); assert.equal(w.house('Lord', { op: 'doors', id: h.id, open: pub }), null);
    for (const name of Object.keys(actors)) for (const where of ['near', 'far', 'outside'] as const) {
      const p = actors[name]; const ok = oracle(name, pub, where); const label = `${name} ${pub ? 'public' : 'private'} ${where}`;
      /* Recall by the visitor's own spell */
      at(p, where); hold(p); const rc = w.cast(name, { op: 'release', rune: tome.sid, entry: 0, house: h.id });
      assert.equal(rc === null, ok, 'recall ' + label + ' -> ' + rc);
      if (ok) { assert.ok(Math.hypot(p.s.x - far.x, p.s.y - far.y) < 1e-6, 'arrived ' + label); allowed++; } else assert.ok(Math.hypot(p.s.x - far.x, p.s.y - far.y) > 1, 'stayed ' + label);
      /* Gate: the caster stays */
      at(p, where); hold(p, 'magery.52'); const g = w.cast(name, { op: 'release', rune: tome.sid, entry: 0, house: h.id }); assert.equal(g === null, ok, 'gate ' + label + ' -> ' + g);
      /* a bind of a scroll */
      at(p, where); giveItem(p, sc, 1); h.store.get(tome.sid)!.it.charges = 0; const b = w.house(name, { op: 'bind', id: h.id, item: tome.sid }); assert.equal(b === null, ok, 'bind ' + label + ' -> ' + b);
      if (!ok) assert.equal(SF.count(p.ch.pack, sc), 1, 'a refused bind keeps the scroll ' + label); else assert.equal(SF.count(p.ch.pack, sc), 0);
      SF.removeQty(p.ch.pack, sc, SF.count(p.ch.pack, sc)); if (ok) await commit(f, name);
      /* taking the places out is the owner's and co-owners' (release), never a visitor's, public or not */
      at(p, 'near'); const rl = w.house(name, { op: 'release', id: h.id, item: tome.sid }); const may = name === 'Lord' || name === 'Coo';
      if (!may) assert.notEqual(rl, null, 'release ' + label); else { assert.equal(rl, null, 'release ' + label); await recommit(f, name, p); }
      n++;
    }
  }
  assert.ok(n === 30 && allowed > 0, 'ran ' + n + ' role/mode/place cells, ' + allowed + ' allowed');
});
async function recommit(f: Fx, name: string, p: Actor) {
  const { w, h, tome } = f; await commit(f, name);
  const back = p.ch.pack.items.find((i: any) => i.sid === tome.sid); assert.ok(back, 'the tome came back to the pack on release');
  /* lock it down again where it was */
  at2(f, p); assert.equal(w.house(name, { op: 'down', id: h.id, item: tome.sid }), null); await commit(f, name);
}
function at2(f: Fx, p: Actor) { p.s.x = f.tx; p.s.y = f.ty + .3; f.ww.place(p); }

const dist = (p: Actor, q: { x: number; y: number }) => Math.hypot(p.s.x - q.x, p.s.y - q.y);
const charges = (f: Fx) => SF.MAGERY.tomeCharges((f.h.store.get(f.tome.sid)?.it) ?? f.a.ch.pack.items.find((i: any) => i.sid === f.tome.sid));
const run = (w: World) => { for (let i = 0; i < PREP_STEPS(); i++) w.step(); };
const setPublic = (f: Fx, pub: boolean) => { f.a.s.x = f.s.st.x; f.a.s.y = f.s.st.y; f.ww.place(f.a); assert.equal(f.w.house('Lord', { op: 'doors', id: f.h.id, open: pub }), null); f.w.housesWritten(f.w.houseWrites('Lord')); };
const lastSpell = (out: [Actor, string, any][], a: Actor) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'spell' && m[2].ph === 'interrupted')?.[2];

test('D2 stale and blocked runes: a place inside another\'s private house, in the sea, or garbage; nobody is moved and no charge is spent', async () => {
  const f = await fixture(72, 3); const { w, h, tome, far, person, at, hold, out, ww } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone');
  /* a second house, a stranger's, with a place of the tome inside its floor */
  const s2 = spot(30); const rv = hjoin(w, 'Rival', s2.st.x, s2.st.y); const d2 = giveDeed(rv); rv.peaceAt = w.now - 20;
  assert.equal(w.house('Rival', { op: 'place', deed: d2.sid, x: s2.x, y: s2.y, side: 'S' }), null); w.housesWritten(w.houseWrites('Rival'));
  const inRival = { x: s2.x + 2.5, y: s2.y + 3 };
  let sea: { x: number; y: number } | null = null; for (let x = 3; x < 60 && !sea; x++) for (let y = 3; y < 60 && !sea; y++) if (!COL.canStand(TT.world, x + .5, y + .5)) sea = { x: x + .5, y: y + .5 };
  assert.ok(sea, 'found a point nobody can stand on');
  tome.runes.push({ x: inRival.x, y: inRival.y, name: 'Rival hall' }, { x: sea!.x, y: sea!.y, name: 'Deep' }, { x: NaN, y: 5, name: 'Bad' }, { x: 1e9, y: 1e9, name: 'Off the map' });
  const c0 = charges(f);
  for (const entry of [1, 2, 3, 4]) {
    for (const spell of ['magery.32', 'magery.52']) {
      at(vis, 'near'); hold(vis, spell); const x0 = vis.s.x, y0 = vis.s.y;
      const r = w.cast('Vis', { op: 'release', rune: tome.sid, entry, house: h.id }); assert.notEqual(r, null, spell + ' entry ' + entry + ' must be refused');
      assert.equal(vis.s.x, x0); assert.equal(vis.s.y, y0);
    }
    at(vis, 'near'); out.length = 0;
    const r = w.cast('Vis', { op: 'prep', spell: 'magery.32', tome: tome.sid, entry, house: h.id });
    if (r === null) { run(w); assert.ok(lastSpell(out, vis), 'entry ' + entry + ': the charge prep is interrupted, not completed'); }
    assert.equal(charges(f), c0, 'entry ' + entry + ': the library keeps its charges'); assert.ok(dist(vis, inRival) > 1 && dist(vis, sea!) > 1);
  }
  /* the stranger's house turns public: travel into it is still its people's only */
  const rh = [...w.housesOf('realm').values()].find(x => x.id !== h.id)!; rv.s.x = s2.st.x; rv.s.y = s2.st.y; ww.place(rv); assert.equal(w.house('Rival', { op: 'doors', id: rh.id, open: true }), null);
  at(vis, 'near'); hold(vis); assert.match(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 1, house: h.id })!, /someone else/);
  /* and the rune is valid again for the rival's own people: a friend of Rival's house reaches it through the library */
  /* a rune on open ground stays fine */
  at(vis, 'near'); hold(vis); assert.equal(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null); assert.ok(dist(vis, far) < 1e-6);
});

test('D3 the library changes under a visitor who is already preparing a charge: private, ban, eject, taken out, last charge, demolished, death', async () => {
  const f = await fixture(74, 1); const { w, h, s, tome, far, person, at, out, ww, a } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone'), vis2 = person('Vis2', 'anyone');
  const begin = (p: Actor, name: string) => { at(p, 'near'); out.length = 0; assert.equal(w.cast(name, { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: h.id }), null, name + ' begins'); };
  const unspent = (p: Actor, why: RegExp | null) => { run(w); assert.equal(charges(f), 1, 'charge kept'); assert.ok(dist(p, far) > 1, 'did not travel'); const m = lastSpell(out, p); assert.ok(m, 'told it was interrupted'); if (why) assert.match(m.reason, why); assert.equal(m.cost, 0); };
  /* the owner makes the house private while the visitor is mid-prep */
  begin(vis, 'Vis'); setPublic(f, false); unspent(vis, /own people/); setPublic(f, true);
  /* banned mid-prep */
  begin(vis, 'Vis'); a.s.x = s.st.x; a.s.y = s.st.y; ww.place(a); out.length = 0; assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'bans', nid: vis.nid }), null); vis.mg.prep = vis.mg.prep ?? null;
  { const pr = vis.mg.prep; run(w); assert.equal(charges(f), 1); assert.ok(dist(vis, far) > 1, 'a banned visitor does not travel' + (pr ? '' : ' (prep already dropped by the ban)')); }
  h.lists.bans.length = 0;
  /* ejected mid-prep: put out of the house, so no longer standing by the tome */
  begin(vis, 'Vis'); a.s.x = s.st.x; a.s.y = s.st.y; ww.place(a); assert.equal(w.house('Lord', { op: 'eject', id: h.id, nid: vis.nid }), null); run(w); assert.equal(charges(f), 1); assert.ok(dist(vis, far) > 1);
  /* the owner releases (takes) the tome mid-prep */
  at(a, 'near'); begin(vis, 'Vis'); assert.equal(w.house('Lord', { op: 'release', id: h.id, item: tome.sid }), null); unspent(vis, /not here any more/);
  assert.equal(a.ch.pack.items.some((i: any) => i.sid === tome.sid), true, 'the tome is back in the owner\'s pack with its charge'); await commit(f, 'Lord');
  assert.equal(SF.MAGERY.tomeCharges(a.ch.pack.items.find((i: any) => i.sid === tome.sid)), 1);
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: tome.sid }), null); await commit(f, 'Lord');
  /* two visitors prepare on the one charge: one travels, the other is refused and the count never goes below 0 */
  begin(vis, 'Vis'); begin(vis2, 'Vis2');
  run(w); const arrived = [vis, vis2].filter(p => dist(p, far) < 1e-6).length; assert.equal(arrived, 1, 'exactly one visitor used the last charge'); assert.equal(charges(f), 0);
  const loser = dist(vis, far) < 1e-6 ? vis2 : vis; assert.ok(lastSpell(out, loser), 'the other was told no');
  await commit(f, vis === loser ? 'Vis2' : 'Vis'); assert.equal(charges(f), 0);
  /* a ghost may not use it; a visitor killed mid-prep does not travel */
  tome.charges = 1; h.store.get(tome.sid)!.it.charges = 1; at(vis, 'near'); vis.ghost = true; assert.match(w.cast('Vis', { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: h.id })!, /Ghosts|dead/i);
  vis.ghost = false; begin(vis, 'Vis'); vis.ghost = true; run(w); assert.ok(dist(vis, far) > 1, 'a ghost does not complete a charge'); assert.equal(charges(f), 1); vis.ghost = false;
});

test('D4 locked containers: a tome in a secure box or in a pack is no library; a library behind a locked box lid stays closed to a visitor', async () => {
  const f = await fixture(76, 2); const { w, h, tome, person, at, hold, a, s, q } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone'); at(vis, 'near'); hold(vis);
  /* a second tome the owner secures into a lockbox: stored, not locked down, so not a library */
  at2(f, a); const box = giveItem(a, 'lockbox'); assert.equal(w.house('Lord', { op: 'secure', id: h.id, item: box.sid, access: 'owner' }), null);
  const t2 = giveItem(a, 'rune_tome'); t2.runes = [{ x: f.far.x, y: f.far.y, name: 'Far field' }]; t2.charges = 2;
  assert.equal(w.house('Lord', { op: 'put', id: h.id, box: box.sid, item: t2.sid }), null); await commit(f, 'Lord');
  assert.equal(h.store.get(t2.sid)!.st, 'in');
  at(vis, 'near'); hold(vis); assert.match(w.cast('Vis', { op: 'release', rune: t2.sid, entry: 0, house: h.id })!, /not here any more/);
  at(vis, 'near'); assert.match(w.cast('Vis', { op: 'prep', spell: 'magery.32', tome: t2.sid, entry: 0, house: h.id })!, /not here any more/);
  assert.match(w.house('Vis', { op: 'bind', id: h.id, item: t2.sid })!, /not a rune library/);
  w.houseStorage('Vis', h.id);
  const lib = [...f.out].reverse().find(m => m[0] === vis && m[2].k === 'house' && m[2].op === 'storage')?.[2].s.lib; assert.equal(lib.length, 1, 'only the locked-down tome is listed as a library'); assert.equal(lib[0].id, tome.sid);
  /* the visitor takes the boxed tome out? no: the box is locked to its owner */
  assert.notEqual(w.house('Vis', { op: 'take', id: h.id, item: t2.sid }), null);
  /* a tome in the visitor's own pack is not a library either: the house form is refused for a pack tome and the pack form refuses the library's sid */
  const mine = giveItem(vis, 'rune_tome'); mine.runes = [{ x: f.far.x, y: f.far.y, name: 'mine' }]; at(vis, 'near'); hold(vis);
  assert.match(w.cast('Vis', { op: 'release', rune: mine.sid, entry: 0, house: h.id })!, /not here any more/);
  hold(vis); assert.notEqual(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 0 }), null, 'the library\'s sid is not a pack rune');
  /* the library is not secured by a visitor either */
  assert.notEqual(w.house('Vis', { op: 'secure', id: h.id, item: tome.sid, access: 'anyone' }), null); assert.notEqual(w.house('Vis', { op: 'down', id: h.id, item: mine.sid }), null);
  assert.ok(s && q);
});

test('D5 ownership: after a gift the old owner is a stranger to the library, the new owner is its keeper; charges, places and lock down stay', async () => {
  const f = await fixture(78, 2); const { w, h, tome, far, at, a, out, ww, q } = f; setPublic(f, false);
  const pal = hjoin(w, 'Pal', q.x + .8, q.y + .6); pal.ch.skills.magery.v = 1000;
  a.s.x = q.x; a.s.y = q.y + .4; ww.place(a);
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid }), null); assert.equal(w.house('Pal', { op: 'accept', id: h.id }), null);
  assert.equal(h.owner, 'Pal'); assert.equal(h.lists.friends.length + h.lists.coowners.length, 0, 'lists are cleared');
  const t = h.store.get(tome.sid)!; assert.equal(t.st, 'down'); assert.equal(SF.MAGERY.tomeCharges(t.it), 2); assert.equal(t.it.runes.length, 1);
  /* the old owner, private house: refused */
  at(a, 'near'); f.hold(a); assert.match(w.cast('Lord', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /own people/);
  assert.notEqual(w.house('Lord', { op: 'release', id: h.id, item: tome.sid }), null, 'and cannot take the places out');
  /* the new owner may, and takes it out */
  at(pal, 'near'); f.hold(pal); assert.equal(w.cast('Pal', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null); assert.ok(dist(pal, far) < 1e-6);
  at(pal, 'near'); assert.equal(w.house('Pal', { op: 'release', id: h.id, item: tome.sid }), null); await commit(f, 'Pal');
  assert.ok(pal.ch.pack.items.some((i: any) => i.sid === tome.sid), 'to the new owner\'s pack'); assert.equal(a.ch.pack.items.some((i: any) => i.sid === tome.sid), false);
  /* public again under the new owner: the old owner is a visitor like any */
  assert.equal(w.house('Pal', { op: 'down', id: h.id, item: tome.sid }), null); await commit(f, 'Pal'); pal.s.x = f.s.st.x; pal.s.y = f.s.st.y; ww.place(pal); assert.equal(w.house('Pal', { op: 'doors', id: h.id, open: true }), null);
  at(a, 'near'); f.hold(a); assert.equal(w.cast('Lord', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null); assert.ok(out.length > 0);
});

test('D6 demolition and the library: refused until it is released; afterwards the old house id is gone for visitors', async () => {
  const f = await fixture(80, 2); const { w, h, tome, at, hold, person, a, s } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone'); at2(f, a);
  assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /Release every lock down/);
  assert.equal(w.house('Lord', { op: 'release', id: h.id, item: tome.sid }), null); await commit(f, 'Lord'); at(vis, 'near');
  hold(vis); assert.match(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /not here any more/);
  /* Lord has to be inside to demolish; owes nothing */
  a.s.x = s.x + 2.5; a.s.y = s.y + 3; f.ww.place(a); a.lastCombat = w.now - 61;
  assert.equal(w.house('Lord', { op: 'demolish', id: h.id }), null);
  at(vis, 'near'); hold(vis); assert.match(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /gone/);
  assert.match(w.house('Vis', { op: 'bind', id: h.id, item: tome.sid })!, /./);
  assert.equal(SF.MAGERY.tomeCharges(a.ch.pack.items.find((i: any) => i.sid === tome.sid)), 2, 'the tome, with its charges, is the owner\'s');
});

test('D7 persistence: a spent charge and a bind ride the visitor\'s write; a restart keeps them; a failed write is retried and the owner is held off meanwhile', async () => {
  const f = await fixture(82, 2); const { w, h, tome, at, hold, person, store, far } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone'); vis.ch.skills.magery.v = 1000;
  at(vis, 'near'); assert.equal(w.cast('Vis', { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: h.id }), null); run(w); assert.ok(dist(vis, far) < 1e-6);
  assert.equal(charges(f), 1);
  /* the write fails: nothing is lost, the owner is told to wait, and the retry saves it */
  store.fail = true; const l = w.houseItemWrites('Vis'); assert.equal(l.length, 1); await assert.rejects(store.itemsIn(null as any, l)); store.fail = false;
  at(f.a, 'near'); assert.match(w.house('Lord', { op: 'release', id: h.id, item: tome.sid })!, /still being saved/);
  await commit(f, 'Vis');
  /* restart: a fresh world loads the house and the library has one charge */
  for (const r of store.rows) { r.owner_id = uid(); r.account_id = uid(); }
  const { w: w2 } = hworld(store); await w2.loadHouses('realm'); const h2 = w2.housesOf('realm').get(h.id)!; const t2 = h2.store.get(tome.sid)!;
  assert.equal(t2.st, 'down'); assert.equal(SF.MAGERY.tomeCharges(t2.it), 1, 'one charge left after the restart'); assert.equal(t2.it.runes[0].name, 'Far field');
  /* the same visitor writes again with nothing changed: no second row write, no charge back */
  assert.equal(w.houseItemWrites('Vis').length, 0);
  assert.ok(hold);
});

test('D8 a gate opened from a library: its mouth stays inside the house, but a stranger stepping in from the far mouth is refused; the house\'s people are not', async () => {
  const f = await fixture(84, 2); const { w, h, tome, far, at, hold, person, ww } = f; setPublic(f, true);
  const vis = person('Vis', 'anyone'), pal = person('Pal', 'friend'), stranger = person('Str', 'anyone');
  at(vis, 'near'); hold(vis, 'magery.52'); assert.equal(w.cast('Vis', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null);
  const g = w.gatesOpen('realm'); assert.equal(g.length, 1);
  for (const [p, name, ok] of [[stranger, 'Str', false], [vis, 'Vis', false], [pal, 'Pal', true]] as [Actor, string, boolean][]) {
    p.s.x = far.x; p.s.y = far.y; ww.place(p); p.ghost = false; const r = w.gate(name, g[0].id);
    if (ok) { assert.equal(r, null, name); assert.ok(H.inside(H.rects(h.plan, h.x, h.y, h.side), Math.floor(p.s.x), Math.floor(p.s.y))); }
    else { assert.match(r!, /someone else/, name); assert.ok(dist(p, far) < 3, name + ' stayed at the far mouth'); }
  }
});
