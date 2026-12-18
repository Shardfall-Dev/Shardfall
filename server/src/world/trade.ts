/* MP-06-02 — secure two-party trade online (docs/server/TRADE.md).
   Two characters standing together open a trade window; each puts backpack items (whole or part of a stack) and gold on their
   side, and the trade happens only when both have accepted the same revision of both offers.
     · Offers are references, not moves: nothing leaves anyone's backpack until the trade completes, so a crash, a
       disconnect or a cancel can never lose or copy anything. What is offered is checked again after every change to either
       backpack (an offered item sold, dropped, worn or used up leaves the offer, the gold offered is cut to what is there).
     · Every change to either side (an item added or taken off, the gold, an item that left the backpack) is a new revision
       (rev) and takes both acceptances back. accept names the revision the player saw: a change that crossed it on the wire
       is refused ("the offer changed"), so nobody can swap an offer under someone's finger.
     · When the second acceptance arrives, the world moves both offers in one step with the game's own conserving transfer
       (SF.transfer, the receiver's carrying capacity checked) and, if anything is refused, puts both characters back as they
       were and takes the acceptances back. Both characters' items and one journal row (op 'trade', the gold each gained or
       lost, every item with from and to) are then written in ONE database transaction (Characters.saveTrade); until that
       commits, every write of either character carries both (Gateway links), so the database never holds one side of it.
     · A trade ends (cancelled, nothing moves) when either side cancels, dies, leaves the world or loses the connection,
       walks out of reach, or after TRADE.idle seconds without a change.
   Pure: no I/O, no timers; World (world.ts) applies it. */
import { publicItem, shownItem } from './items';

export const TRADE = {
  reach: 3,          // metres between the two traders to open and to complete (the server allows a little more while open)
  keep: 4,           // metres apart at which an open trade is cancelled
  maxItems: 12,      // entries on one side
  idle: 300,         // seconds without a change before an open trade is closed
  openCd: 2,         // seconds between one character's trade openings (no window spam)
  settle: 1.5,       // seconds after any change before an acceptance counts (a swap just before the other's click is seen first)
  snub: 30,          // seconds a character who cancelled a trade someone opened on it is not opened on again by that someone
  ops: ['open', 'add', 'remove', 'gold', 'accept', 'unaccept', 'cancel', 'pet', 'unpet', 'house', 'unhouse'] as const,
  /* UOR-3g (pets): a pet offered through the window, as in the era's secure pet trading (Feb 2000): the owner's side shows a
     deed for the pet, and the pet changes master when both accept. */
  petReach: 8,       // metres between a pet and its owner to offer it and when the trade completes
  petLoyal: 4,       // the lowest loyalty (SK.LOYALTY: 'somewhat content') at which a pet will go to a new master (the era's loyalty check)
};

export interface Offer { sid: string; qty: number; fp: string }   // fp: what the item was when offered (its kind and fields)
export interface PetOffer { nid: number; row: string; type: string }   // UOR-3g: a live pet of the giver's, by its actor nid and saved row id
/* MP-08h-06 (UOR-3g, houses): the owner's standing house, furnished, as a title deed on its side, by its id; fp: what the other side
   was shown (its name, plan, condition, purse and contents), so a change to the house while it is offered is a new revision */
export interface HouseOffer { id: string; fp: string; at?: number }   // at: when offered (the receiver's houses elsewhere are read again after it)
export interface Side { id: string; items: Offer[]; gold: number; ok: boolean; pets?: PetOffer[]; house?: HouseOffer | null }
export interface Trade { id: number; realmId: string; a: Side; b: Side; rev: number; at: number }

export const sideOf = (t: Trade, characterId: string) => t.a.id === characterId ? t.a : t.b.id === characterId ? t.b : null;
export const otherOf = (t: Trade, characterId: string) => t.a.id === characterId ? t.b : t.a;
export const packGold = (SF: any, ch: any) => SF.count(ch.pack, 'gold');
/* an item's fingerprint: its kind and every field the windows show (wear, uses, a dug map, poisoned food…). An offered item that
   changes in place is a new revision, like one that left (security review of MP-06-02) */
export const fingerprint = (it: any) => JSON.stringify([it.id, publicItem(it).props]);

/* a backpack item that may be offered (by its server id): tradeable, sound, not gold (gold goes by amount) */
export function offerable(SF: any, ch: any, sid: string): { it?: any; why?: string } {
  const it = ch.pack.items.find((i: any) => i.sid === sid);
  if (!it) return { why: 'That item is not in your backpack.' };
  const d = SF.ITEMS[it.id];
  if (!d || !SF.itemShapeOk(it)) return { why: 'That item is damaged.' };
  if (it.id === 'gold') return { why: 'Offer gold as an amount.' };
  if (!d.trade) return { why: 'That cannot be traded.' };
  return { it };
}

/* the offer as the two windows show it: each item as it is in the giver's backpack (its name, quality, maker, wear…), with the
   quantity offered */
export function offerView(SF: any, ch: any, s: Side) {
  const items = s.items.map(o => { const it = ch.pack.items.find((i: any) => i.sid === o.sid); return it ? Object.assign(shownItem(SF, it), { qty: o.qty }) : null; }).filter(Boolean);
  return { items, gold: s.gold, ok: s.ok };
}

/* after a change to the giver's backpack: what is no longer there leaves the offer, a quantity or the gold above what is there
   comes down. true when the offer changed. */
export function recheck(SF: any, ch: any, s: Side): boolean {
  let changed = false;
  for (let i = s.items.length - 1; i >= 0; i--) {
    const o = s.items[i], r = offerable(SF, ch, o.sid);
    if (!r.it) { s.items.splice(i, 1); changed = true; continue; }
    if (o.qty > r.it.qty) { o.qty = r.it.qty; changed = true; }
    const fp = fingerprint(r.it); if (fp !== o.fp) { o.fp = fp; changed = true; }
  }
  const g = packGold(SF, ch); if (s.gold > g) { s.gold = g; changed = true; }
  return changed;
}

/* the two halves of completing a trade: first each offer leaves its giver's backpack into a holding box (no capacity: it is
   only weight leaving), then each box empties into the receiver's backpack with the receiver's carrying capacity, so what a
   character gives away makes room for what it gets. Both through the game's conserving transfer (SF.transfer). On a refusal
   the caller puts both characters back as they were (the boxes are only ever in this one step). */
export function takeOut(SF: any, from: any, s: Side): { ok: true; box: { items: any[]; ver: number } } | { ok: false; why: string } {
  const box = { items: [] as any[], ver: 0 };
  for (const o of s.items) {
    const r0 = offerable(SF, from, o.sid); if (!r0.it || o.qty > r0.it.qty) return { ok: false, why: 'Something offered is no longer there.' };
    const r = SF.transfer(from.pack, box, r0.it.uid, o.qty);
    if (!r.ok) return { ok: false, why: String(r.reason || 'not possible') };
  }
  if (s.gold > packGold(SF, from)) return { ok: false, why: 'The gold offered is no longer there.' };
  let left = s.gold;
  for (const it of from.pack.items.filter((i: any) => i.id === 'gold')) {
    if (left <= 0) break;
    const q = Math.min(left, it.qty), r = SF.transfer(from.pack, box, it.uid, q);
    if (!r.ok) return { ok: false, why: String(r.reason || 'not possible') };
    left -= q;
  }
  return { ok: true, box };
}
export function putIn(SF: any, box: { items: any[]; ver: number }, to: any, fromId: string, toId: string): { ok: true; moved: { sid?: string; def: string; qty: number; from: string; to: string }[] } | { ok: false; why: string } {
  const moved: { sid?: string; def: string; qty: number; from: string; to: string }[] = [];
  const cap = SF.EQ.capFor(to);
  for (const it of box.items.slice()) {
    const sid = typeof it.sid === 'string' ? it.sid : undefined, def = it.id, qty = it.qty;
    const r = SF.transfer(box, to.pack, it.uid, qty, { cap });
    if (!r.ok) return { ok: false, why: String(r.reason || 'not possible') };
    moved.push(Object.assign(sid ? { sid } : {}, { def, qty, from: fromId, to: toId }));
  }
  return { ok: true, moved };
}

/* ---------- UOR-3g: pets through the trade window (docs/server/TRADE.md "Pets") ----------
   What the world knows of a pet when it is offered or the trade completes; the refusal in the order the player meets it, or null. */
export interface PetFacts { found: boolean; mine: boolean; summon: boolean; dead: boolean; ridden?: boolean; sameRealm: boolean; dist: number; loyal: number; packed: boolean }
export const PET_TRADE_LINES = {
  notMine: 'Choose one of your own pets.',
  summon: 'A summoned creature cannot change master.',
  dead: 'That pet is gone.',
  far: `Bring your pet within ${TRADE.petReach} m to trade it.`,
  unhappy: 'Your pet is too unhappy to go to a new master. Feed it first.',
  packed: 'Unload your pack animal before you trade it.',
  many: (n: number) => `At most ${n} pets on one side.`,
  full: (name: string) => `${name} cannot keep that many pets.`,
  already: 'That pet is already offered.',
  notOffered: 'That pet is not on your side.',
};
export function petOfferRefusal(f: PetFacts): string | null {
  if (!f.found || !f.mine) return PET_TRADE_LINES.notMine;
  if (f.summon) return PET_TRADE_LINES.summon;
  if (f.dead) return PET_TRADE_LINES.dead;
  if (f.ridden) return PET_TRADE_LINES.notMine;
  if (!f.sameRealm || f.dist > TRADE.petReach) return PET_TRADE_LINES.far;
  if (f.loyal < TRADE.petLoyal) return PET_TRADE_LINES.unhappy;
  if (f.packed) return PET_TRADE_LINES.packed;
  return null;
}
/* the followers each trader keeps after the trade: its own, less what it gives, plus what it gets (stabled pets do not count) */
export function petsAfter(have: number, gives: number, gets: number) { return have - gives + gets; }

/* ---------- MP-08h-06 (UOR-3g): a house through the trade window (docs/server/TRADE.md "Houses") ----------
   The era's sale through trade: the owner puts a title deed for the standing house on its side; when both accept, the house
   changes owner with everything in it (lock downs, secure containers and what they hold, the upkeep purse and its clocks), in the
   same one write as the items and gold. The new owner gets new locks and two keys; the friend, co-owner and ban lists are cleared. */
export const HOUSE_TRADE_LINES = {
  notMine: 'Only the owner can sell or give the house.',
  gone: 'That house is gone.',
  already: 'The title deed is already on your side.',
  notOffered: 'No house is on your side.',
  offerLive: 'You have offered this house to someone at its sign. Wait for their answer first.',
  both: 'Only one house can change hands in a trade.',
};
/* what the other trader is shown of an offered house; its JSON is the offer's fingerprint */
export interface HouseTradeView { id: string; name: string; plan: string; x: number; y: number; cond: string; things: number; purse: number; fee: number; weeks: number }
export const houseFingerprint = (v: HouseTradeView, contents: string) => JSON.stringify([v, contents]);
