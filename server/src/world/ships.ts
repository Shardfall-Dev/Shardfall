/* UOR-6 step 2: player ships online (docs/design/SHIPS.md §6, docs/server/SHIPS.md). The rules are shared/ships.js (SF_SHIPS),
   the same module the offline game sails by; this file holds the server's own small pieces, and World (world.ts, "ships") applies
   them.
   How a ship lives on the server:
     · A ship is ground (MP-02-02): a Remains body with a `ship` state, kept in the realm's 'ground' row with its hold as the
       remains' items (ground.ts, row kind 's'). So everything the ground already guarantees holds for a hold and for the ship
       itself: what passes between a character and a ship (placing her from the deed, stowing, taking, dry-docking her back into
       a deed) is written in ONE transaction with that character's items (rule 7, Living.capture), and what is in transit
       (World.settling / World.taken) is shown only in its own character's snapshot until that write commits. A ship being placed
       is in transit the same way (its deed is still in the placer's saved pack), and one being docked stays in everyone else's
       snapshot until the docker's write (with the deed) commits: never both, never neither.
     · The server owns where she is: she sails in World.step (the 'ships' tick, under World.guard) by the shared rules, and carries
       everyone aboard (characters, pets, a body or a pile on deck) by her own delta after their own steps. A character aboard
       walks a world whose only ground is her deck (shared/collision.js aboard), on the server and in the client's prediction.
     · Her facing travels as the body's sect (0..3) in the move rows; the rest (kind, anchor, planks, lock, name, condition, the
       tillerman's words) in actor.enter (remains with `ship`) and combat { k: 'ship' } to everyone in view.
   Pure: no I/O, no timers. */
import SHX = require('../../../shared/ships');
import COL = require('../../../shared/collision');
import type { Pocket } from './travel';

export const SHIPS = {
  opPaceMs: 250,         // one ship command per character this often (docs/design/SHIPS.md §6.2)
  wearEveryTicks: 100,   // wear and sinking are looked at every 5 s
  carryPad: .6,          // someone counts as aboard while within this of the hull (a spell or a shrine took them off past it)
  landReach: 40,         // a ship that sinks or is gone puts those aboard on land within this, else at their town
  crashReach: 300,       // after a crash the crew goes back aboard a ship within this: more than she sails between two ground saves
  bodyReach: 8,          // a ship carries bodies and piles lying within her hull (and pets standing there)
  shipwrightReach: 4,    // the counter's reach (economy.json reach)
  maxPerRealm: 2000,     // ships a realm's ground row holds at most (a bound on the saved row, not a game rule)
  holdBytes: 48_000,     // a hold's saved contents at most (JSON bytes): books written full can be large; the ground row is one row
  realmHoldBytes: 600_000,   // every hold of a realm together at most, so holds can never push the ground row past its limit (security review)
  itemBytes: 16_000,     // one stowed item at most
  sayS: 3.5,             // the tillerman's words stay over his head this long
};
/* the upper-storey sea (src/storeys.js STOREY_SEA): kept clear of ships like every dungeon pocket */
export const STOREY_SEA = { x0: 2100, y0: 12, x1: 2600, y1: 120 };
/* the shipwright's counter online: Bram Keelson at Kingsway Shipwrights (src/abeerdoom.js), where the offline game stands him */
export const SHIPWRIGHT = { key: 'shipwright|Bram Keelson, shipwright', role: 'shipwright', kind: 'ship' as const, name: 'Bram Keelson, shipwright', x: 352, y: 1099, town: 'abeerdoom' };

/* a ship's state on the server (Remains.ship). x, y, f are the rules' (the body's s.x, s.y and s.sect follow them) */
export interface ShipState {
  id: string; kind: string; x: number; y: number; f: number; anchor: boolean; cmd: string | null; left?: number;
  planks: [boolean, boolean]; locked: boolean; keyId: string; name: string; owner: string | null; ownerName: string;
  used: number;            // World.now (seconds) when the key holder last used her; saved as an age, so downtime never counts
  say?: { t: string; until: number };
}
export const LINES = {
  noShip: 'There is no ship within reach.', plank: 'Walk up to her plank.', plankShore: 'Walk to a plank to go ashore.',
  locked: 'The plank is locked.', noRoom: 'There is no room on deck.', noLand: 'There is no land near enough to step onto.',
  needKey: 'You need her key.', ghost: 'The dead cannot do that.', aboard: 'Go ashore first.', notAboard: 'You are not aboard.',
  holdFrom: 'The hold is opened from her deck.', hatch: 'Walk to the hatch, forward of the mast.', holdFull: 'The hold is full.', holdBulk: 'The hold has no room for so much writing.', seaFull: 'The holds at sea are full; there is no room for that.', holdHeavy: 'The hold cannot take that much weight.',
  emptyHold: 'Empty the hold first.', crew: 'Everyone must be ashore first.', deckClear: 'Clear her deck first.', alongside: 'Bring her alongside a pier or the shore and stand by a plank.',
  settling: 'Something is still being saved. Try again in a moment.', own: 'You already own a ship. Dry-dock her before you launch another.',
  tooFast: 'You are doing that too quickly.', greenhand: 'As a Greenhand you may not take from another player\'s hold.', placeGhost: 'The dead cannot launch a ship.',
  sunk: (n: string) => `${n} has sunk from neglect, and her hold with her.`, docked: (n: string) => `${n} is hauled out. Her deed is in your pack; her keys are no use now.`,
  placed: (n: string, f: string) => `${n} rides at anchor, facing ${f}. One key is in your pack and one at the bank. Use her plank to board.`,
  boarded: (n: string, cap: boolean) => `You board ${n}.` + (cap ? ' Say Forward, Turn left, Stop or Drop anchor, or use the helm bar.' : ''),
};

/* the sea a realm's ships sail: deep water inside the map, clear of every sealed pocket (dungeon levels, the upper storeys) */
export function seaOf(w: COL.World, pockets: Pocket[]): SHX.Sea {
  const P: number[][] = pockets.map(L => [L[0], L[1], L[0] + L[2], L[1] + L[2]]);
  P.push([STOREY_SEA.x0, STOREY_SEA.y0, STOREY_SEA.x1, STOREY_SEA.y1]);
  const open: Uint8Array = SHX.openSea(w.W, w.H, (x: number, y: number) => w.tiles[y * w.W + x] === COL.WATER);   // sea and harbour water only (shared/ships.js openSea)
  return { W: w.W, H: w.H, water: (x, y) => open[y * w.W + x] === 1, pockets: P };
}
/* the face a ship shows everyone in view (with actor.enter, and combat { k: 'ship' } when it changes); kt: a short tag of her key id (shared/ships.js
   keyTag), only so a page can tell that its own key fits and show the helm; the key id itself is never sent */
export function shipView(s: ShipState, now: number) {
  return { kind: s.kind, f: s.f, anchor: s.anchor, planks: s.planks.slice(), locked: s.locked, name: s.name, owner: s.owner, kt: SHX.keyTag(s.keyId), cond: SHX.condition(s, now),
    ...(s.cmd ? { cmd: s.cmd } : {}), ...(s.say && s.say.until > now ? { say: s.say.t } : {}) };
}
/* the saved part of a ship (ground row 'sh'); age: seconds unused when saved */
export interface ShipRow { k: string; f: number; an: 0 | 1; pl: [0 | 1, 0 | 1]; lk: 0 | 1; key: string; nm: string; ow: string | null; on: string; age: number }
export function shipRow(s: ShipState, now: number): ShipRow {
  return { k: s.kind, f: s.f, an: s.anchor ? 1 : 0, pl: [s.planks[0] ? 1 : 0, s.planks[1] ? 1 : 0], lk: s.locked ? 1 : 0, key: s.keyId, nm: s.name, ow: s.owner, on: s.ownerName, age: Math.max(0, Math.round(now - s.used)) };
}
const KEY_RE = /^k[0-9a-z]{10}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* a saved row back into a ship's state, or why not (the caller drops the row and counts it) */
export function shipFromRow(id: string, x: number, y: number, sh: any, now: number): { ship: ShipState | null; why?: string } {
  if (!sh || typeof sh !== 'object') return { ship: null, why: 'no ship' };
  if (!SHX.kind(sh.k)) return { ship: null, why: 'unknown ship kind' };
  if (!Number.isInteger(sh.f) || sh.f < 0 || sh.f > 3) return { ship: null, why: 'bad facing' };
  if (typeof sh.key !== 'string' || !KEY_RE.test(sh.key)) return { ship: null, why: 'bad key' };
  if (sh.ow !== null && !(typeof sh.ow === 'string' && UUID.test(sh.ow) || typeof sh.ow === 'string' && /^[\w-]{1,64}$/.test(sh.ow))) return { ship: null, why: 'bad owner' };
  const age = Number.isFinite(sh.age) && sh.age >= 0 ? Math.min(sh.age, SHX.DAY * SHX.DECAY_DAYS) : 0;
  const pl = Array.isArray(sh.pl) ? sh.pl : [];
  return { ship: { id, kind: sh.k, x, y, f: sh.f, anchor: sh.an !== 0, cmd: null, planks: [pl[0] === 1, pl[1] === 1], locked: sh.lk === 1, keyId: sh.key,
    name: typeof sh.nm === 'string' && sh.nm.length ? sh.nm.slice(0, 40) : SHX.kind(sh.k)!.n, owner: sh.ow ?? null, ownerName: typeof sh.on === 'string' ? sh.on.slice(0, 64) : 'Someone', used: now - age } };
}
/* does this pack hold the key to this ship? */
export const holdsKey = (items: any[] | null | undefined, s: ShipState) => !!(items || []).find(i => i && i.id === 'key' && i.keyId === s.keyId);
/* the plank nearest to (x, y) */
export function nearPlank(s: ShipState, x: number, y: number) { let best = { i: 0, x: 0, y: 0, d: Infinity }; for (let i = 0; i < 2; i++) { const p = SHX.plankAt(s, i), d = Math.hypot(p[0] - x, p[1] - y); if (d < best.d) best = { i, x: p[0], y: p[1], d }; } return best; }
