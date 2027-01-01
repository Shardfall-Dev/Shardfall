/* SBX-6 disguise kits (docs/design/DISGUISE_KITS.md, src/disguise.js SF.DISGUISE, World.disguiseOp / kitSlip): a tailor's kit puts
   on a borrowed name and face; notoriety, counts and the character's own records stay; it slips on attacking a person, a guard's
   blow, a standard, death and when its time is up; refused to ghosts, Greenhands, criminals and fighters. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';
import { castDisguise, type Guise } from '../../../server/src/world/guise';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, K = SF.DISGUISE;
let n = 0;
const uuid = (k: number) => '00000000-0000-4000-8000-' + String(k).padStart(12, '0');
function person(strong = false) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: uuid(++n) }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const ledger = new Ledger(); w.ledger = ledger; w.onError = () => {};
  return { w, out, ledger };
}
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && !pop.prot(x, y) && !pop.prot(x + 2, y)) return { x, y };
  throw new Error('no spot');
}
let uid = 0;
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
const LOOK = { body: 'male', skinTone: 'light', hairStyle: 'short', hairColor: 'darkbrown', facialHairStyle: 'none', facialHairColor: 'darkbrown', clothingColor: 'oatmeal', cloak: 'teal' };
function join(w: World, name: string, x: number, y: number, ch = person(), extra: any = {}) {
  const id = extra.id || cid();
  return w.add(Object.assign({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: Object.assign({}, LOOK), title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }, extra)).actor;
}
function giveKit(a: Actor, uses?: number) { const k = SF.newItem('disguise_kit', 1); k.sid = uuid(++n); if (uses !== undefined) k.uses = uses; a.ch.pack.items.push(k); return k; }
const said = (out: [Actor, string, any][], a: Actor, ph?: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'disguise' && (!ph || m[2].ph === ph)).map(m => m[2]);
const lookTo = (out: [Actor, string, any][], to: Actor, of: Actor) => out.filter(m => m[0] === to && m[1] === 'combat' && m[2].k === 'look' && m[2].t === of.nid).map(m => m[2]);
function fightTo(w: World, until: () => boolean, max = 4000) { for (let i = 0; i < max && !until(); i++) w.step(); }
const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'item', p })).ok;

test('rules: a tailor\'s kit with five uses, ordinary names never your own, a changed face, the last use spends it', () => {
  assert.equal(SF.ITEMS.disguise_kit.n, 'Disguise kit'); assert.equal(SF.PRICES.disguise_kit, K.PRICE); assert.ok(SF.ITEMS.disguise_kit.trade);
  const pack = SF.newContainer('pack'), kit = SF.newItem('disguise_kit', 1); pack.items.push(kit);
  assert.equal(K.uses(kit), K.USES); assert.equal(SF.itemName(kit), 'Disguise kit (5 uses)');
  const c = { real: 'Alwen Fernley', look: LOOK, taken: null };
  let seq = 0; const rng = () => [0, 0, .5, .5, .3, .7, .1, .9][seq++ % 8];
  const r = K.wear(pack, kit, c, rng); assert.ok(r.ok, r.reason);
  assert.notEqual(r.name, 'Alwen Fernley', 'never the real name (the first roll was it)'); assert.ok(K.isKitName(r.name));
  assert.notEqual(r.look.hairColor, LOOK.hairColor, 'another hair colour'); assert.equal(r.look.body, 'male'); assert.equal(r.look.skinTone, 'light'); assert.equal(r.look.clothingColor, 'oatmeal');
  assert.deepEqual(CR.normalizeLook(r.look), r.look, 'a valid look');
  assert.equal(r.left, 4); assert.equal(kit.uses, 4); assert.equal(SF.itemName(kit), 'Disguise kit (4 uses)');
  { const q = [.999, .999, 0, 0]; let i = 0; assert.equal(K.pickName(() => q[i++ % 4], 'x', (nm: string) => nm === 'Gunnor Saltmere'), 'Alwen Fernley', 'never a name the world has'); }
  assert.equal(K.pickName(Math.random, 'x', () => true), null, 'no free name: refused, nothing spent');
  { const q = [.999, .999, 0, 0]; let i = 0; assert.equal(K.pickName(() => q[i++ % 4], 'x', null, ['Gunnor Saltmere']), 'Alwen Fernley', 'never the name borrowed last time'); }
  { const g: any = {}; for (let i = 0; i < 20; i++) K.state({ name: 'N' + i, dur: 1, look: null }, 0, g); assert.equal(g.worn.length, K.LAST_WORN); assert.equal(g.worn.at(-1), 'N19', 'the last few names are kept'); }
  kit.uses = 1; const last = K.wear(pack, kit, c, Math.random); assert.ok(last.ok); assert.equal(last.gone, true); assert.equal(pack.items.length, 0, 'the last use spends the kit');
  assert.match(K.wear(pack, kit, c, Math.random).reason, /not in your pack/);
  const st = K.state(r, 100); assert.equal(st.until, 100 + K.DUR); assert.equal(st.kit, 1); assert.ok(K.worn({ disguise: st })); assert.ok(!K.worn({ disguise: { name: 'Grey wanderer', until: 9 } }), 'the spell is no kit');
  assert.equal(K.shownLook({ disguise: st }, LOOK), r.look); assert.equal(K.shownLook({}, LOOK), LOOK);
  for (const [k, re] of [['ghost', /Ghosts/], ['greenhand', /Greenhand/], ['bearer', /standard/], ['form', /shape/], ['fighting', /fight/]] as const) assert.match(K.refusal({ [k]: true }), re, k);
  assert.match(K.refusal({ noto: 'criminal' }), /criminal/); assert.equal(K.refusal({ noto: 'murderer' }), null, 'a murderer may (the red shows through)');
  for (const bad of [{ id: 'disguise_kit', uses: -1 }, { id: 'disguise_kit', uses: 'x' }, { id: 'disguise_kit', uses: 1.5 }, { id: 'shirt' }]) assert.equal(K.uses(bad), 0, JSON.stringify(bad));
  assert.equal(K.uses({ id: 'disguise_kit', uses: 99 }), K.USES, 'never more than a new kit');
});

test('protocol: item disguise takes the kit, undisguise nothing', () => {
  assert.ok(ok({ op: 'disguise', item: uuid(1) })); assert.ok(ok({ op: 'undisguise' }));
  for (const p of [{ op: 'disguise' }, { op: 'disguise', item: 'kit' }, { op: 'disguise', item: uuid(1), into: uuid(2) }, { op: 'undisguise', item: uuid(1) }, { op: 'disguise', item: uuid(1), text: 'Lord Scottish' }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('online: a disguise shows another name and face to everyone in view; the character, its notoriety and its records stay its own', () => {
  const { w, out, ledger } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y), b = join(w, 'Bo', o.x + 1, o.y); w.step();
  const kit = giveKit(a); out.length = 0;
  assert.equal(w.item(a.characterId, { op: 'disguise', item: kit.sid }), null);
  const g = a.mg as Guise, nm = g.disguise!.name; assert.ok(K.isKitName(nm)); assert.equal(g.disguise!.kit, 1); assert.equal(g.disguise!.until - w.now, K.DUR);
  assert.equal(kit.uses, 4); assert.match(said(out, a, 'on')[0].msg, new RegExp(nm));
  const seen = lookTo(out, b, a)[0]; assert.equal(seen.name, nm); assert.notEqual(seen.look.hairColor, LOOK.hairColor, 'the other sees the changed face');
  const pl: any = w.playerPayload(a); assert.equal(pl.name, nm); assert.deepEqual(pl.appearance, g.disguise!.look); assert.equal(pl.characterId, a.characterId);
  assert.equal(pl.ga, undefined); assert.equal(pl.g, undefined);
  assert.equal(a.info.name, 'Ann'); assert.deepEqual(a.info.appearance, LOOK, 'the character keeps its own name and look');
  assert.equal(ledger.takeCharacter(a.characterId).length, 0, 'a use that leaves the kit moves nothing');
  /* taking it off */
  out.length = 0; assert.equal(w.item(a.characterId, { op: 'undisguise' }), null); assert.equal(g.disguise, undefined);
  assert.equal(lookTo(out, b, a)[0].name, 'Ann'); assert.deepEqual(lookTo(out, b, a)[0].look, LOOK);
  assert.match(String(w.item(a.characterId, { op: 'undisguise' })), /not wearing/);
  /* the last use spends the kit and is journaled (no gold) */
  kit.uses = 1; assert.equal(w.item(a.characterId, { op: 'disguise', item: kit.sid }), null);
  assert.ok(!a.ch.pack.items.includes(kit)); const [e] = ledger.takeCharacter(a.characterId); assert.equal(e.op, 'item.disguise'); assert.equal(e.gold, 0);
  assert.deepEqual(e.items, [{ sid: kit.sid, def: 'disguise_kit', qty: 1, from: a.characterId }]);
  /* the spell takes its place; then time runs out */
  castDisguise(SF, g, 50, w.now, () => 0); assert.ok(!K.worn(g), 'Veiled Identity replaces the kit face');
  const k2 = giveKit(a); assert.equal(w.item(a.characterId, { op: 'disguise', item: k2.sid }), null); out.length = 0;
  g.disguise!.until = w.now + MV.STEP; w.step(); w.step(); assert.equal(g.disguise, undefined); assert.equal(lookTo(out, b, a)[0].name, 'Ann');
});

test('online: refused to a criminal, a Greenhand, a ghost and in a fight; a murderer\'s red shows through', () => {
  const { w } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y), gh = join(w, 'Gwen', o.x + 2, o.y, person(), { greenhand: GH.fresh() }); w.step();
  const k = giveKit(a), kg = giveKit(gh);
  assert.match(String(w.item(gh.characterId, { op: 'disguise', item: kg.sid })), /Greenhand/); assert.equal(kg.uses, undefined, 'nothing spent');
  a.lastCombat = w.now; assert.match(String(w.item(a.characterId, { op: 'disguise', item: k.sid })), /fight/);
  a.lastCombat = w.now - K.FIGHT_S - 1;
  a.noto = 'criminal'; (w as any).notoOf = () => 'criminal'; assert.match(String(w.item(a.characterId, { op: 'disguise', item: k.sid })), /criminal/);
  (w as any).notoOf = () => 'murderer'; a.noto = 'murderer'; assert.equal(w.item(a.characterId, { op: 'disguise', item: k.sid }), null);
  assert.equal((w.playerPayload(a) as any).noto, 'm', 'the red shows through the disguise');
  assert.equal(w.item(a.characterId, { op: 'disguise', item: uuid(999999) }), 'Your disguise kit is not in your pack.');
});

test('online: the disguise slips as you strike a person, and the victim learns your own name', () => {
  const { w, out } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y, person(true)), b = join(w, 'Bo', o.x + 1, o.y); w.step();
  const kit = giveKit(a); assert.equal(w.item(a.characterId, { op: 'disguise', item: kit.sid }), null); out.length = 0;
  assert.equal(w.target(a.characterId, b.nid), null);
  fightTo(w, () => said(out, a, 'attack').length > 0, 300);
  assert.equal((a.mg as Guise).disguise, undefined); assert.match(said(out, a, 'attack')[0].msg, /slips/);
  const told = out.filter(m => m[0] === b && m[2] && m[2].k === 'law' && m[2].ph === 'attacked').map(m => m[2].msg);
  assert.ok(told.length && /^Ann /.test(told[0]), 'the victim is told the real name: ' + told[0]);
  assert.equal(a.noto, 'criminal', 'the crime is the character\'s own');
});

test('online: taking up a standard strips a kit disguise', () => {
  const { w, out } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y); w.step();
  const kit = giveKit(a); assert.equal(w.item(a.characterId, { op: 'disguise', item: kit.sid }), null); out.length = 0;
  (w as any).stdBare(a); assert.equal((a.mg as Guise).disguise, undefined); assert.match(said(out, a, 'standard')[0].msg, /standard/);
});

test('review fixes: kit names are kept from new characters, a kit sells by its uses, a flagged red and a hidden one are refused', () => {
  assert.match(String(CR.checkName('Alwen Fernley')), /kept for disguises/); assert.match(String(CR.checkName('alwen  fernley')), /kept/);
  assert.equal(CR.checkName('Alwen Smith'), null, 'a first name alone is free');
  const v = R.validateCreation({ name: 'Gunnor Saltmere', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); assert.equal(v.ok, false);
  const full = SF.newItem('disguise_kit', 1), one = SF.newItem('disguise_kit', 1); one.uses = 1;
  assert.equal(SF.sellPrice(full), Math.floor(K.PRICE * .4)); assert.equal(SF.sellPrice(one), Math.floor(Math.floor(K.PRICE * .4) / K.USES));
  assert.match(K.refusal({ hidden: true }), /hidden/);
  const { w } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y); w.step(); const k = giveKit(a);
  a.noto = 'murderer'; (w as any).notoOf = () => 'murderer'; const L = w.lawOf('realm'); const fl = L.flagged; (L as any).flagged = () => true;
  assert.match(String(w.item(a.characterId, { op: 'disguise', item: k.sid })), /criminal/, 'a red with a live criminal flag'); (L as any).flagged = fl;
  a.hidden = true as any; assert.match(String(w.item(a.characterId, { op: 'disguise', item: k.sid })), /hidden/); a.hidden = false as any;
});

test('review fixes: the name comes from its own stream, and a real character entering with that name strips it', () => {
  const { w, out } = world(), o = spot(w), a = join(w, 'Ann', o.x, o.y); w.step(); const k = giveKit(a);
  const before = w.dice(); assert.notEqual(before, null);
  assert.equal(w.item(a.characterId, { op: 'disguise', item: k.sid }), null);
  assert.equal(w.dice(), before, 'a disguise draws nothing from the combat stream');
  const nm = (a.mg as Guise).disguise!.name; out.length = 0;
  join(w, nm, o.x + 2, o.y); assert.equal((a.mg as Guise).disguise, undefined, 'never two faces with one name'); assert.ok(said(out, a, 'off').length);
});

test('tending a disguised patient names the borrowed face, never the real one', () => {
  const { w, out } = world(), o = spot(w), a = join(w, 'Healwyn', o.x, o.y), b = join(w, 'Secretia', o.x + 1, o.y); w.step();
  (b.mg as Guise).disguise = { name: 'Oswin Pike', until: 1e9 }; b.hp = 20; a.ch.pack.items.push(Object.assign(SF.newItem('bandage', 5), { sid: uuid(++n) }));
  const it = a.ch.pack.items.find((i: any) => i.id === 'bandage'); assert.equal(w.item(a.characterId, { op: 'use', item: it.sid, on: b.nid }), null);
  fightTo(w, () => out.some(m => m[0] === a && m[2].id === 'bandage' && m[2].ph === 'done')); const lines = out.filter(m => m[0] === a && m[2].id === 'bandage' && m[2].msg).map(m => m[2].msg);
  assert.ok(lines.length >= 2 && lines.some(l => l.includes('Oswin Pike')), lines.join()); assert.ok(!lines.some(l => l.includes('Secretia')), lines.join());
});
