/* CRAFT-16a player economy (docs/design/PLAYER_ECONOMY_ARCHITECTURE.md, owner calls 2026-12-16, src/pricing.js): reference prices
   from recipe inputs with the hand price as the floor, a buy-back cap under every crafted good's GM input cost, Poor shop-made goods,
   player-only plate and great weapons, and items players already own left as they are. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { loadEconomy, buy, sellPrice } from '../../../server/src/world/economy';

const R = adapter.load(); const SF = R.SF;
const ECO = loadEconomy(path.join(__dirname, '..', '..', '..'));
const shop = (role: string) => ECO.posts.find(p => p.kind === 'shop' && p.role === role)!;
const buyer = (gold = 50000) => { const ch: any = { name: 'Buyer', str: 100, dex: 50, int: 50, skills: SF.newSkills(), equip: {}, pack: { items: [], ver: 0 } }; for (const s of SF.EQ.SLOT_IDS) ch.equip[s] = null; SF.addItem(ch.pack, SF.newItem('gold', gold)); return ch; };

test('reference prices: never under the hand price, at or above the GM input cost of every crafted good, and the same twice', () => {
  let raised = 0;
  for (const id of Object.keys(SF.REF_COST)) {
    assert.ok(SF.PRICES[id] >= SF.BASE_PRICES[id], id + ' never cheaper than its hand price');
    assert.ok(SF.PRICES[id] >= SF.REF_COST[id].gm, id + ' listed at or above its input cost at GM');
    if (SF.PRICES[id] > SF.BASE_PRICES[id]) raised++;
  }
  assert.ok(raised > 50, 'the armour that cost more than its list is raised: ' + raised);
  assert.equal(SF.PRICES.plate_chest, Math.round(SF.REF_COST.plate_chest.ref * SF.REF.markup));
  assert.ok(SF.PRICES.plate_chest > 4 * SF.BASE_PRICES.plate_chest);
  const before = JSON.stringify(SF.PRICES); SF.applyRefPrices(); assert.equal(JSON.stringify(SF.PRICES), before, 'idempotent');
  for (const id of Object.keys(ECO.prices)) assert.equal(ECO.prices[id], SF.PRICES[id], 'the exported list is the rules\' ' + id);
});

test('buy-back: from the hand price, never over 70 % of a crafted good\'s GM input cost, after any curve; magic loot outside the cap', () => {
  for (const id of Object.keys(SF.BUYBACK_CAP)) {
    const d = SF.ITEMS[id]; if (!d.trade || d.nosell) continue;
    const it = SF.EQ.isGear(id) || (SF.WEARABLE(id) && !d.stack) ? SF.EQ.make(id, { origin: 'crafted', quality: 'exceptional', material: d.prim === 'metal' ? 'valorite' : undefined }) : SF.newItem(id, 1, null);
    const p = sellPrice(SF, ECO, it, 1.5, 1.25);
    if (SF.BUYBACK_CAP[id] === 0) { assert.equal(p, null, id + ' is not bought'); continue; }
    assert.ok(p! <= SF.BUYBACK_CAP[id], id + ' capped: ' + p);
    assert.ok(p! <= SF.REF_COST[id].gm || (p === 1 && SF.REF_COST[id].gm >= SF.REF.coinFloor), id + ' pays no more than it costs at GM');
  }
  assert.equal(SF.sellPrice({ id: 'plate_chest', qty: 1 }), Math.floor(SF.BASE_PRICES.plate_chest * .4), 'loot plate sells as it did');
  assert.ok(SF.sellPrice({ id: 'scroll.40', qty: 1 }) < Math.floor(SF.BASE_PRICES['scroll.40'] * .4), 'a high-circle scroll no longer pays over its cost');
  const magic = Object.assign(SF.EQ.make('broadsword', { origin: 'loot' }), { magic: { k: 'dmg', l: 5, a: 5, d: 5 } });
  assert.ok(SF.sellPrice(magic) > SF.BUYBACK_CAP.broadsword, 'identified magic keeps its premium');
  assert.deepEqual(['arrow', 'bolt'].map(id => SF.npcBuys(id)), [false, false]);
});

test('shops: what they sell is Poor and shop-made; plate and great weapons are player-made only; the server refuses them too', () => {
  for (const role of Object.keys(ECO.shops)) for (const id of ECO.shops[role]) assert.ok(!SF.npcPlayerOnly(id), role + ' sells ' + id);
  for (const id of ['plate_chest', 'plate_helm', 'chain_tunic', 'closed_helm', 'glaive', 'battleaxe', 'bardiche', 'hammer']) assert.ok(SF.npcPlayerOnly(id), id);
  for (const id of ['chain_coif', 'bascinet', 'ringmail_tunic', 'studded_tunic', 'kite_shield', 'sword', 'spear', 'kryss', 'pickaxe', 'hatchet']) assert.ok(!SF.npcPlayerOnly(id), id);
  const ch = buyer();
  assert.match((buy(SF, { ...ECO, shops: { ...ECO.shops, smith: ECO.shops.smith.concat(['plate_chest']) } }, ch, shop('smith'), 'plate_chest', 1) as { reason: string }).reason, /not for sale/);
  assert.equal(buy(SF, ECO, ch, shop('smith'), 'ringmail_tunic', 1).ok, true);
  assert.equal(buy(SF, ECO, ch, shop('provisioner'), 'pickaxe', 1).ok, true);
  assert.equal(buy(SF, ECO, ch, shop('provisioner'), 'bandage', 5).ok, true);
  const mail = ch.pack.items.find((i: any) => i.id === 'ringmail_tunic'), pick = ch.pack.items.find((i: any) => i.id === 'pickaxe'), band = ch.pack.items.find((i: any) => i.id === 'bandage');
  assert.deepEqual([mail.quality, mail.origin, mail.material], ['low', 'npc', 'iron']);
  assert.equal(mail.omax, SF.EQ.maxDur('ringmail_tunic', 'iron', 'low'));
  assert.deepEqual([pick.quality, pick.origin, pick.material, pick.maxu, SF.toolUses(pick)], ['low', 'npc', 'iron', 75, 75]);
  assert.equal(band.quality, undefined, 'a stack is not graded');
  assert.equal(SF.EQ.fullName(mail), 'Poor ' + SF.itemName(mail));
  /* and the database takes them back (the stored-item check) */
  for (const it of [mail, pick]) { const { uid, id, qty, ...props } = it; void uid; assert.equal(R.checkStoredItem({ item_def: id, qty, container: 'pack', slot: null, props }), null, id); }
});

test('grandfathering: an item bought before CRAFT-16a keeps its quality, uses and buy-back', () => {
  const oldPick = { id: 'pickaxe', qty: 1, cond: 100 }, oldPlate = SF.EQ.make('plate_chest', { origin: 'npc' });
  assert.equal(SF.toolUses(oldPick), SF.TOOL_USES); assert.equal(oldPlate.quality, 'normal');
  assert.equal(R.checkStoredItem({ item_def: 'pickaxe', qty: 1, container: 'pack', slot: null, props: { cond: 100 } }), null);
  assert.equal(SF.sellPrice(oldPick), Math.floor(SF.BASE_PRICES.pickaxe * .4));
});
