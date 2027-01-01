/* Server Items v1 — the items of the online world are the server's.
   Every character's backpack, worn equipment and bank live on the server (from game.items), and every change goes through the
   game's own validated item commands (src/equipment.js SF.EQ: equipItem, unequipItem, dropItem, pickupItem, splitStack,
   mergeStacks; src/rules.js SF.transfer with the carrying-capacity check). The client only names what it wants by the item's
   server id (a UUID) and the server answers with the new inventory.
   Remains are world bodies like creatures (they share the interest grid):
     · a creature's remains hold its species' loot, rolled by the server (game.js killMon / lootItem: each loot entry's range,
       gear made with a wear state, a purse of gold), for 4 minutes (bosses 10);
     · a character who dies away from protected ground leaves a body with its tradeable belongings (SF.deathTransaction: the
       garment and the journal stay), for 12 minutes; online only its owner may take from it (there is no criminal system
       online yet, so looting someone else's body is not possible rather than a crime);
     · dropped items make a pile at the character's feet (game.js dropPile: one pile per spot), for 10 minutes.
   Since MP-02-02 (Server Living World step 3, server/src/world/ground.ts) the ground is the world's own state: remains, piles
   and bodies come back after a restart with the same ids and items, and whatever passes between a character and the ground
   is written in one transaction with that character's items. Everything a character holds is saved at once after every
   change (server/src/characters/service.ts saveInventory). */
import crypto = require('node:crypto');
import { duplicateId } from './integrity';
import type { ShipState } from './ships';
import WP = require('../../../shared/wildplaces');   // each region's goods
import GH = require('../../../shared/greenhand');   // what a new player's kill carries more (PURSE)
import HS = require('../../../shared/housing');   // QA-1812: a fallen house's ruins are named HS.RUINS_PREFIX + its name

export const ITEMS = { reach: 2.2, openReach: 3, corpseLife: 240, bossCorpseLife: 600,
  pileLife: 3600,       // a thing put down lies an hour, as in the old game (src/rules.js SF.GROUND.life; was 600 before ground items)
  pileJoin: 1, maxStack: 1_000_000_000,
  maxPileItems: 4000,   // dropped stacks a realm's ground holds at most (a bound on the saved row, not a game rule)
  pileCap: 200,         // stacks in one pile; a further drop on that spot starts a new pile (MP-02-02: every pile restores whole)
  dropsPerLife: 400 };  // drops one character may make within a pile's life (MP-02-03): no single player can hold maxPileItems
/* QA-1812-01..03 (QA PR #709): what kind of pile a ground pile is. Only 'drop' piles (a character's dropped items, or what did not
   fit in the pack, game.js dropPile's 'dropped items') take further drops; every special pile keeps its own items, lifetime and
   rights: a fallen house's ruins (an hour), Tobin's abandoned cargo (he takes back only his own goods), a raider's stolen goods,
   a pack animal's pack, a GM event chest, a fixture's overflow. 'other': a pile of no known kind (never joined). Saved with the
   ground row (pk); an older row without it is classified by its name (pileKindOf). */
export type PileKind = 'drop' | 'ruins' | 'cargo' | 'stolen' | 'pack' | 'gm' | 'fixture' | 'rare' | 'cache' | 'other';
export const PILE_KINDS: readonly PileKind[] = ['drop', 'ruins', 'cargo', 'stolen', 'pack', 'gm', 'fixture', 'rare', 'cache', 'other'];   // rare: a rare spot's find (rarespots.ts); cache: a wild place's (wildplaces.ts)
/* QA-1812: the kind of a pile that was not given one (a ground row saved before kinds were, or a caller that names none), from
   the name it was given (world.ts addRemains callers) */
export function pileKindOf(name: string): PileKind {
  if (name === 'dropped items') return 'drop';
  if (name.startsWith(HS.RUINS_PREFIX)) return 'ruins';
  if (name === "Tobin's cargo") return 'cargo';
  if (name === 'stolen goods') return 'stolen';
  if (name === 'pile') return 'fixture';
  if (name.endsWith('’s pack')) return 'pack';
  if (name === 'rare find') return 'rare';
  return 'other';   // a GM event chest's name is the GM's own: an old one is never joined, and lies at most a pile's life
}

export interface Fig { b?: string; ap?: unknown; eq?: unknown }
export const FIG_MAX = 3000;   // a stored figure is a plain object of at most this many JSON characters
export function cleanFig(f: any): Fig | undefined { if (!f || typeof f !== 'object' || Array.isArray(f)) return undefined; let s = ''; try { s = JSON.stringify(f); } catch { return undefined; } if (s.length > FIG_MAX) return undefined; return JSON.parse(s); }

export interface Remains {
  kind: 'remains'; nid: number; realmId: string; s: { x: number; y: number; sect: number }; speed: number; changed: boolean; cell: number; slot: number;
  cont: { cid: string; kind: string; items: any[]; ver: number }; name: string; mon: string | null; owner: string | null; ownerName: string | null;
  expires: number; pile: boolean; killer: string | null;
  coat?: number; hue?: string;   // a creature's body lies in the coat it lived in (shared/rarehues.js); not saved
  /* a person's body: how they looked when they fell (body, appearance, worn items: the public face the live player sends), so the body is drawn as them */
  fig?: Fig;
  /* QA-1812: a pile's kind (PileKind), absent on anything that is not a pile */
  pk?: PileKind;
  /* MP-02-02: the stable id ('corpse:12', 'pile:40', LIVING_WORLD rule 8), and the world-clock second it decays at, worked
     out once for the tick time in untilOf so an unchanged remains is saved as the same row every time */
  id: string; until: number; untilOf: number;
  /* MP-05-09b: the tile key ('x,y') of the chest whose loot this is (an open chest), absent for anything else */
  chest?: string;
  /* MP-03-03: who may see the contents. actor.enter and later updates tell everyone in view only whether something lies in it
     (full); the items go to the characters in watch, who opened it (item op 'open') or took from it within openReach.
     Never saved: after a restart a looter opens it again. fullSent: the last 'full' everyone in view was told. */
  watch: Set<string>; fullSent: boolean;
  /* ground items: the lone thing everyone in view was last told this pile holds ('id:qty', '' for none; world.ts groundOne) */
  oneSent?: string; letterSent?: boolean;   // letterSent: the killer was told their errand's thing lies here (world.ts letterOn)
  /* MP-05-04b: a creature's remains already carved (game.js c.skinned): saved with the ground (row sk) */
  carved?: boolean;
  /* the ids on an NPC's body that it held for others and never owned (npchold.ts): saved with the ground (row kp) */
  kept?: string[];
  /* what a character's body wore when it fell, slot to item id (sid): its owner puts it back on as it takes it (world.ts 'take').
     Never changed after the death; saved with the ground (row wr) */
  worn?: Record<string, string>;
  /* the Greenhand loot rules (shared/greenhand.js lootRefusal): the character whose kill it is (kc), whether they were a Greenhand
     then (kg), and the world second it fell (at). Not saved: after a restart the kill is anyone's, as the wild's */
  kc?: string; kg?: boolean; at?: number;
  /* PvP (docs/design/PVP_LAW.md): a character's body carries its owner's notoriety at death; with `at` it says whether taking from
     it is a crime (SF.lootStatus). Not saved: after a restart a body is open to all, as one past its loot-rights window */
  noto?: 'innocent' | 'criminal' | 'murderer';
  /* MP-05-08d: the world second it fell (Forensic Evaluation). Not saved: remains back from a restart say 'dead for some time' */
  died?: number;
  /* UOR-6 step 2 (ships.ts): a player ship. The remains are the ship (its stable id 'ship:N', its hold the items) and never decay
     by the clock (expires Infinity): only neglect sinks her (World.shipWear). s.sect is her facing (0..3) */
  ship?: ShipState;
}

/* the public face of an item: its server id, definition, quantity and its other fields (condition, material, quality, magic …) */
const DENY = new Set(['uid', 'sid', 'id', 'qty']);
export function publicItem(it: any) { const props: Record<string, unknown> = {}; for (const k of Object.keys(it)) if (!DENY.has(k)) props[k] = it[k]; return { id: it.sid as string, itemDef: it.id as string, qty: it.qty as number, props }; }
/* what a player is shown of an item. Poison on food is learned only by Taste Identification (it.tasted) or by eating it, never from the
   item list; the one who coated it (it.coatBy, a character id) knows. coatBy itself is never shown. publicItem stays the full record
   (saving, trade fingerprints, GM views); every message to a player goes through shownItem / shownProps. */
export function shownProps(SF: any, def: string, props: Record<string, unknown> | null | undefined, viewer?: string | null) {
  if (!props || !('poison' in props || 'coatBy' in props)) return props || {};
  const o: Record<string, unknown> = Object.assign({}, props); const by = o.coatBy; delete o.coatBy;
  const d = SF && Object.hasOwn(SF.ITEMS, def) ? SF.ITEMS[def] : null;
  if (o.poison && (!d || d.use === 'eat') && !(o.tasted || (viewer && by === viewer))) delete o.poison;
  return o;
}
export function shownItem(SF: any, it: any, viewer?: string | null) { const p = publicItem(it); p.props = shownProps(SF, p.itemDef, p.props, viewer); return p; }
export function inventoryOf(ch: any, SF?: any, viewer?: string | null) {
  const show = (it: any) => SF ? shownItem(SF, it, viewer) : publicItem(it);
  const equip: Record<string, any> = {}; for (const s of Object.keys(ch.equip || {})) equip[s] = ch.equip[s] ? show(ch.equip[s]) : null;
  return { pack: ch.pack.items.map(show), equip, bank: ch.bank.items.length };
}
/* worn pieces as the appearance code wants them (gateway wornOf, for other players' look) */
export function wornOf(ch: any) { const o: Record<string, any> = {}; for (const s of Object.keys(ch.equip || {})) { const it = ch.equip[s]; if (it) o[s] = Object.assign(publicItem(it).props, { id: it.id }); } return o; }

/* every item of a character, with where it is (for saving) */
export function rowsOf(ch: any) {
  const out: { id: string; container: 'pack' | 'bank' | 'equip'; slot: string | null; position: number; item_def: string; qty: number; props: Record<string, unknown> }[] = [];
  ch.pack.items.forEach((it: any, i: number) => out.push({ id: it.sid, container: 'pack', slot: null, position: i, item_def: it.id, qty: it.qty, props: publicItem(it).props }));
  ch.bank.items.forEach((it: any, i: number) => out.push({ id: it.sid, container: 'bank', slot: null, position: i, item_def: it.id, qty: it.qty, props: publicItem(it).props }));
  for (const s of Object.keys(ch.equip || {})) { const it = ch.equip[s]; if (it) out.push({ id: it.sid, container: 'equip', slot: s, position: 0, item_def: it.id, qty: it.qty, props: publicItem(it).props }); }
  return out;
}

/* identity: the rules number items by a session uid (SF.newItem); the server adds a persistent sid (UUID), one per item in the
   whole world (SF-QA-014). A split (SF.transfer, EQ.splitStack, EQ.dropItem) or a new item (death garment, loot) has no sid yet,
   so after every change each item gets a uid if it has none, and any item without a sid, or whose sid is already taken (in this
   list or in 'seen', e.g. what stays on the ground after a take), gets a fresh one. The remainder of a split keeps its ids.
   MP-02-05: no rule path copies a sid (a split never carries one), so a sid already taken is a defect: it is still reissued,
   but counted and logged (integrity.ts), never quietly. */
export function stamp(SF: any, items: Iterable<any>, seen = new Set<string>()) {
  for (const it of items) {
    if (!Number.isSafeInteger(it.uid) || it.uid <= 0) it.uid = SF.newItem('gold', 1).uid;
    if (typeof it.sid === 'string' && seen.has(it.sid)) duplicateId(it.sid, String(it.id));
    if (typeof it.sid !== 'string' || seen.has(it.sid)) it.sid = crypto.randomUUID();
    seen.add(it.sid);
  }
  return seen;
}
export function allItems(ch: any) { const a: any[] = [...ch.pack.items, ...ch.bank.items]; for (const s of Object.keys(ch.equip || {})) if (ch.equip[s]) a.push(ch.equip[s]); return a; }
export const findSid = (items: any[], sid: string) => items.find(it => it.sid === sid) || null;

/* a creature's loot (game.js killMon + lootItem): each entry of its loot table in its range, gear with a wear state, its purse */
export function lootItem(SF: any, id: string, q: number, pct: number) {
  if (SF.EQ.isGear(id)) { const it = SF.EQ.make(id, { origin: 'loot' }); if (it.omax) it.cond = Math.max(1, Math.round(it.omax * pct / 100)); return it; }
  return SF.newItem(id, q, SF.WEARABLE(id) ? { cond: pct, maxc: 100 } : null);
}
/* pack (MP-05-08b, theft.ts): a creature whose pack was rolled (snooped or robbed) leaves what is left in it instead of its loot table
   and purse (game.js killMon: m.pack2); its rare drops are rolled as ever */
/* who a rare find would go to (src/furniture.js SF.RARES.DROPS): '' for a guard's, an outlaw's or a beast's kill */
export type RareWho = 'player' | 'greenhand' | '';
/* o (SBX-9): the creature's id and whether Hearthwake runs, for the rare decorations (src/furniture.js SF.RARES.kill); find comes back as
   the rare this kill gave, if it gave one (a robbed pack's own rares are not it) */
export function rollLoot(SF: any, d: { loot?: Record<string, number[]>; purse?: number[]; boss?: boolean; diff?: number; rare?: [string, number][]; kit?: number }, rng: () => number, pack?: any[], o?: { type?: string; winter?: boolean; who?: RareWho; x?: number; y?: number; dry?: { high: boolean; half: boolean }; find?: any }) {
  const items: any[] = pack ? pack.slice() : [], rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const lootItem_ = (id: string, q: number, pct: number) => lootItem(SF, id, q, pct);
  if (!pack) for (const k of Object.keys(d.loot || {})) { if (!SF.ITEMS[k]) continue; const [a, b] = d.loot![k]; const q = rnd(a, b); if (q > 0) items.push(lootItem_(k, q, 100)); }
  /* rare drops (game.js killMon + magicLoot, MP-05-09): each by its chance, worn 60-100 %; a boss's always carries a hidden magic
     property up to level 5, another creature's one time in three up to level 3, named by Item Identification */
  for (const [k, ch] of d.rare || []) {
    if (!SF.ITEMS[k] || !(rng() < ch)) continue; const it = lootItem_(k, 1, rnd(60, 100));
    if (rng() < (d.boss ? 1 : .35)) SF.MAGIC_LOOT.enchant(it, d.boss ? 5 : 3, rng);   // UOR-7: properties, durability, slayers, charges (src/equipment.js)
    items.push(it);
  }
  { const k = SF.STARTER_KIT.roll(d, rng); if (k) items.push(lootItem_(k.id, 1, k.pct)); }   // a footpad's worn leather (game.js killMon, SF.STARTER_KIT in src/equipment.js)
  { const xi = SF.MAGIC_LOOT.tierDrop(d, rng); if (xi) items.push(xi); }   // UOR-7 (game.js killMon): one more magic item now and then, by the creature's tier
  if (o && SF.RARES) { const ri = SF.RARES.kill(o.type || '', d, rng, !!o.winter, { who: o.who || '', x: o.x, y: o.y, dry: o.dry }); if (ri) { o.find = ri; items.push(ri); } }   // SBX-9 (game.js killMon): now and then a rare decoration
  if (d.purse && !pack) { const q = rnd(d.purse[0], d.purse[1]); if (q > 0) items.push(SF.newItem('gold', q)); }
  if (o && o.who === 'greenhand') { const q = GH.purse(d, rng); if (q > 0) { const g = items.find(i => i.id === 'gold'); if (g) g.qty += q; else items.push(SF.newItem('gold', q)); } }   // in its own coins, one heap on the body: a new player's kill carries a little more (game.js killMon; shared/greenhand.js PURSE)
  if (o && o.who && SF.RARES) { const g = WP.spoils(o.who, SF.RARES.DROPS.place(o.x, o.y).region, d, rng); if (g && SF.ITEMS[g[0]]) items.push(WP.make(SF, g[0], g[1])); }   // what this region is known for, now and then (game.js killMon; shared/wildplaces.js GOODS)
  return items;
}

/* wear (game.js wear): a wearable item loses condition; at 0 it is broken (a broken weapon fights as fists, broken armour protects nothing) */
export function wear(SF: any, it: any, amt: number): { worn: boolean; broke: boolean } {
  if (!it || !SF.WEARABLE(it.id) || it.rhue || !(amt > 0)) return { worn: false, broke: false };
  if (it.cond === undefined) { it.cond = 100; it.maxc = 100; }
  const before = it.cond; it.cond = Math.max(0, it.cond - amt);
  return { worn: it.cond !== before, broke: before > 0 && it.cond <= 0 };
}
