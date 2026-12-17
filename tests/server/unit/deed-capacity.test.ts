/* QA v0.311 P2 (docs/qa/2026-12-15-v0311, architect.cjs): the architect's deed purchase checks the backpack as it will be once the
   coins paid from it are gone, and refuses before anything changes; the buy-back keeps its 70 % but puts the coins a character cannot
   carry into the bank instead of leaving them Immobile (call taken for the owner, flagged in the PR). */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import HS = require('../../../shared/housing');
import { buyDeed, sell, deedPayPack } from '../../../server/src/world/economy';

const SF = adapter.load().SF, post: any = { kind: 'shop', role: 'architect', name: 'Oswin Marl' };
const who = (str: number) => ({ str, dex: 20, int: 10, pack: SF.newContainer('pack'), bank: SF.newContainer('bank'), equip: {} });
const put = (c: any, id: string, n: number) => SF.addItem(c, SF.newItem(id, n));
const gold = (c: any) => SF.count(c, 'gold');
const snap = (ch: any) => JSON.stringify([ch.pack.items.map((i: any) => [i.id, i.qty]), ch.bank.items.map((i: any) => [i.id, i.qty])]);
const enc = (ch: any) => SF.EQ.encumbrance(ch);

test('paid from the backpack: 79,000 carried at STR 45 (197.5 of 197.5 wt) buys a 30,000 cottage and is lighter after', () => {
  const ch = who(45); put(ch.pack, 'gold', 79000); assert.equal(enc(ch).wt, 197.5); assert.equal(enc(ch).cap, 197.5);
  const r = buyDeed(SF, ch, post, 'deed_cottage_timber', 1);
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.gold, -30000);
  assert.equal(gold(ch.pack), 49000); assert.equal(SF.count(ch.pack, 'deed_cottage_timber'), 1);
  assert.ok(Math.abs(enc(ch).wt - 122.75) < 1e-9, 'the playtest\'s projected 122.75 wt: ' + enc(ch).wt); assert.equal(enc(ch).n, 'Unburdened');
});

test('bank-only and mixed payment; a refusal for weight or for gold changes nothing', () => {
  // mixed: 10,000 in the pack, the rest from the bank
  let ch = who(45); put(ch.pack, 'gold', 10000); put(ch.bank, 'gold', 30000);
  let r = buyDeed(SF, ch, post, 'deed_cottage_timber', 1); assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(gold(ch.pack), 0); assert.equal(gold(ch.bank), 10000); assert.equal(SF.count(ch.pack, 'deed_cottage_timber'), 1);
  // bank-only, the backpack already full to the last unit: the deed cannot be carried, so nothing is charged
  ch = who(45); const cap = SF.EQ.capFor(ch).kg; put(ch.pack, 'ironbar', Math.floor(cap / SF.ITEMS.ironbar.kg)); put(ch.pack, 'arrow', Math.floor((cap - SF.containerKg(ch.pack) + 1e-9) / SF.ITEMS.arrow.kg)); put(ch.bank, 'gold', 40000);
  const room = cap - SF.containerKg(ch.pack); assert.ok(room < SF.ITEMS.deed_cottage_timber.kg, 'no room for a deed: ' + room);
  const s0 = snap(ch); r = buyDeed(SF, ch, post, 'deed_cottage_timber', 1);
  assert.equal(r.ok, false); assert.match(String(r.reason), /heavy/); assert.equal(snap(ch), s0, 'refused before anything changed');
  // bank-only with room: charged from the bank
  ch = who(45); put(ch.bank, 'gold', 40000); r = buyDeed(SF, ch, post, 'deed_cottage_timber', 1); assert.equal(r.ok, true); assert.equal(gold(ch.bank), 10000);
  // not enough gold: nothing changes
  ch = who(45); put(ch.pack, 'gold', 1000); put(ch.bank, 'gold', 1000); const s1 = snap(ch);
  r = buyDeed(SF, ch, post, 'deed_cottage_timber', 1); assert.equal(r.ok, false); assert.match(String(r.reason), /Not enough gold/); assert.equal(snap(ch), s1);
});

test('the buy-back keeps 70 % for every plan (granite hall 58,800) and never leaves the seller Immobile: what cannot be carried is banked', () => {
  const pairs: [string, number, number][] = [];
  for (const k of Object.keys(HS.PLANS).filter(k => !HS.PLANS[k].later)) {
    const ch = who(45); put(ch.bank, 'gold', 600000);
    const before = gold(ch.pack) + gold(ch.bank); assert.equal(buyDeed(SF, ch, post, HS.deedId(k), 1).ok, true, k);
    const paid = before - gold(ch.pack) - gold(ch.bank), deed = ch.pack.items.find((i: any) => i.id === HS.deedId(k));
    const base = gold(ch.pack) + gold(ch.bank), r = sell(SF, {} as any, ch, post, deed, 1);
    assert.equal(r.ok, true, k); const back = gold(ch.pack) + gold(ch.bank) - base;
    assert.equal(back, Math.floor(paid * 70 / 100), k + ': 70 %'); assert.equal(SF.count(ch.pack, HS.deedId(k)), 0, k + ': the deed is gone');
    assert.ok(enc(ch).stage <= 1, k + ': not Overloaded or Immobile after the sale (' + enc(ch).n + ')');
    pairs.push([k, paid, back]);
  }
  assert.deepEqual(pairs.find(p => p[0] === 'hall_granite'), ['hall_granite', 84000, 58800]);
  // the playtest's case: STR 40, 140,000 banked, buy and sell the corner longhouse at once
  const ch = who(40); put(ch.bank, 'gold', 140000);
  assert.equal(buyDeed(SF, ch, post, 'deed_longhouse_l', 1).ok, true);
  const r = sell(SF, {} as any, ch, post, ch.pack.items.find((i: any) => i.id === 'deed_longhouse_l'), 1);
  assert.equal(r.ok, true); assert.equal(r.gold, 98000); assert.equal(gold(ch.pack) + gold(ch.bank), 98000, 'the whole 98,000 paid');
  assert.ok(gold(ch.bank) > 0 && gold(ch.pack) > 0, 'part carried, the rest banked: ' + gold(ch.pack) + ' / ' + gold(ch.bank));
  assert.ok(enc(ch).wt <= enc(ch).cap + 1e-9, 'within the carrying limit: ' + enc(ch).wt + ' of ' + enc(ch).cap); assert.match(String(r.note), /bank/);
  // deedPayPack: all of it when it fits, none when already full
  const light = who(45); assert.equal(deedPayPack(SF, light, 1000), 1000);
  const full = who(45); put(full.pack, 'gold', 79000); assert.equal(deedPayPack(SF, full, 1000), 0);
});
