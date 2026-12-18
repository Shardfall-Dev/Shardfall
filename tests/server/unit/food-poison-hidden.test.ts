/* Poison on food is learned by Taste Identification or by eating it, never from the item list (server/src/world/items.ts shownProps):
   the holder of a coated, untasted piece is not told; the one who coated it is; a taste tells; coatBy itself is never sent. The saved
   record (rowsOf) keeps everything. The offline game is unchanged. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { inventoryOf, rowsOf, shownItem, shownProps } from '../../../server/src/world/items';
import { coat } from '../../../server/src/world/venom';
import { offerView } from '../../../server/src/world/trade';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function fighter() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['poisoning', 50], ['tasteidentification', 30], ['healing', 20]], town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch() { for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) if (stand(x, y) && stand(x + 2, y) && stand(x, y + 2)) return { x, y }; throw new Error('no open patch'); }
function join(w: World, name: string) {
  const o = openPatch(), ch = fighter();
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: o, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}

test('shownProps: food poison is hidden until tasted or coated by the viewer; coatBy never shows; weapons and potions unchanged', () => {
  assert.deepEqual(shownProps(SF, 'cookedmeat', { poison: 2 }), {});
  assert.deepEqual(shownProps(SF, 'cookedmeat', { poison: 2, coatBy: 'Ann' }, 'Bob'), {});
  assert.deepEqual(shownProps(SF, 'cookedmeat', { poison: 2, coatBy: 'Ann' }, 'Ann'), { poison: 2 });
  assert.deepEqual(shownProps(SF, 'cookedmeat', { poison: 2, tasted: true }, 'Bob'), { poison: 2, tasted: true });
  assert.deepEqual(shownProps(SF, 'cookedmeat', { tasted: true }), { tasted: true });
  const props = { poison: 2, coatBy: 'Ann' }; shownProps(SF, 'cookedmeat', props); assert.deepEqual(props, { poison: 2, coatBy: 'Ann' }, 'the item itself is not changed');
  assert.deepEqual(shownProps(SF, 'constructor', { poison: 1 }), {}, 'an unknown definition shows no poison either');
});

test('the inventory a holder is sent hides an untasted coating; the save keeps it; a taste reveals it', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const b = join(w, 'Bob');
  const meat = Object.assign(SF.newItem('cookedmeat', 1), { poison: 3, coatBy: 'Ann' }); b.ch.pack.items.push(meat); w.inventoryChanged(b, false);
  w.sendInventory('Bob'); const inv = [...out].reverse().find(m => m[0] === b && m[1] === 'inv')![2];
  assert.ok(typeof meat.sid === 'string', 'stamped'); const sent = inv.pack.find((i: any) => i.id === meat.sid);
  assert.ok(sent && !('poison' in sent.props) && !('coatBy' in sent.props), 'Bob is not told: ' + JSON.stringify(sent));
  assert.equal(JSON.stringify(inv).includes('coatBy'), false);
  const row = rowsOf(b.ch).find(r => r.id === meat.sid)!; assert.equal(row.props.poison, 3, 'the saved row keeps the poison'); assert.equal(row.props.coatBy, 'Ann');
  assert.equal(inventoryOf(b.ch, SF, 'Ann').pack.find((i: any) => i.id === meat.sid)!.props.poison, 3, 'the one who coated it knows');
  meat.tasted = true; assert.equal(shownItem(SF, meat, 'Bob').props.poison, 3, 'tasted: shown');
});

test('coating food marks who did it and forgets an earlier taste; a trade offer shows the other side no coating', () => {
  const ch = fighter(); const meat = Object.assign(SF.newItem('cookedmeat', 3), { sid: '00000000-0000-4000-8000-0000000000aa', tasted: true }); ch.pack.items.push(meat);
  const potId = Object.keys(SF.ITEMS).find(k => SF.ITEMS[k].poisonLvl === 1)!; const pot = Object.assign(SF.newItem(potId, 1), { sid: '00000000-0000-4000-8000-0000000000bb' }); ch.pack.items.push(pot);
  ch.skills.poisoning.v = 1000;
  const t = { pot: pot.sid, into: meat.sid, weapon: null, lvl: 1, realm: 'realm', t0: 0, t1: 0, x0: 0, y0: 0 };
  const o = coat(SF, ch, t, pot, meat, () => 0, 0, (it: any) => { ch.pack.items.splice(ch.pack.items.indexOf(it), 1); }, () => {}, 'Ann');
  assert.ok(o.ok && o.success, JSON.stringify(o));
  const coated = ch.pack.items.find((i: any) => i.id === 'cookedmeat' && i.poison)!;
  assert.equal(coated.coatBy, 'Ann'); assert.equal(coated.tasted, undefined, 'the split piece does not carry the earlier taste');
  assert.equal(meat.tasted, true, 'the clean rest keeps its taste');
  coated.sid = '00000000-0000-4000-8000-0000000000cc';
  const v = offerView(SF, ch, { items: [{ sid: coated.sid, qty: 1 }], gold: 0, ok: false } as any);
  assert.ok(v.items.length === 1 && !('poison' in (v.items[0] as any).props) && !('coatBy' in (v.items[0] as any).props), JSON.stringify(v));
});
