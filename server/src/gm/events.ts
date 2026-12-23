/* SBX-8 — Game Master live events online (docs/server/GAME_MASTER.md "Live events", docs/design/SANDBOX_AUDIT_2.md SBX-8).
   A GM with the 'event' permission (a moderator or an admin, gm/roles.ts) runs a live event in a realm:
     · start / stop: an event has a name and a realm; everything below belongs to one event, and stopping it takes it all away
       (its creatures, heralds and decor; an event chest stays on the ground and decays like any pile);
     · spawn / despawn a named group: up to GM_EVENT.groupMax creatures of ONE existing species (never a new creature), with an
       optional name of its own, round a point; they act like the wild, are never saved and, by default, drop nothing;
     · heralds: a crier who stands where it is put and says the GM's line overhead (classic speech only), once or every N seconds;
     · temporary decor: props from the town kit (GM_DECOR), drawn by every client in the realm, never saved, never colliders;
     · unseen: the GM's own character hidden from players and creatures until it acts (a blow, a spell, a skill) or shows itself.
   What has value needs an admin (the 'compensate' permission) and a fresh GM sign-in, as compensations do (gm/commands.ts):
     · an event chest: new items from nothing in a pile on the ground; its journal row (op gm.chest, category gm_event, a source)
       names the GM, the role, the reason and the event, keeps the request id (gm:<uuid>), and is written with the realm's ground row
       that first holds the items;
     · a spawned group that drops its loot: every body's loot row is category gm_event with the event and the GM in its detail;
     · a reward to one character: /api/gm/grant with `event` (gm/commands.ts), its row naming the event.
   Every request is written to game.audit_events (gm.event.*), allowed or refused. This module is pure: limits, schemas, the
   decor list and the chest's items. */
import crypto = require('node:crypto');
import { GM_LIMITS } from './commands';
import { LEDGER } from '../world/ledger';

export const GM_EVENT = {
  liveMax: 3,          // events running at once in one realm
  nameMin: 3, nameMax: 48,
  groupMax: 20,        // creatures in one spawned group
  creaturesMax: 60,    // creatures of one event alive at once
  groupsMax: 30,       // groups one event may have spawned (alive or not)
  heraldsMax: 6, decorMax: 40, chestsMax: 10,
  chestLines: 12,      // kinds of item in one chest
  chestLife: 3600,     // seconds an event chest lies before it decays (a pile's own life is 600)
  lineMax: 160, everyMin: 20, everyMax: 900,
  spread: 4,           // metres round the point a group stands in
};
/* props from the town kit (src/envkit-art-town.js ENV_SPR td_*): what an event may set out. Never colliders, never saved. */
export const GM_DECOR: readonly string[] = ['td_banner_blue', 'td_banner_red', 'td_brazier', 'td_torch_post', 'td_lantern', 'td_lantern_double',
  'td_candelabra', 'td_bench_wood', 'td_bench_stone', 'td_barrels', 'td_crates', 'td_sacks', 'td_hay_bales', 'td_cask_rack', 'td_firewood',
  'td_stall_bread', 'td_stall_cloth', 'td_stall_produce', 'td_stall_pottery', 'td_flower_cart', 'td_flowerpots', 'td_instruments',
  'td_notice_board', 'td_signpost', 'td_statue_knight', 'td_tree_small', 'td_handcart', 'td_weapon_rack', 'td_stocks'];

const uuid = { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' } as const;
const evId = { type: 'string', pattern: '^ev[0-9a-f]{8}$' } as const;
const coord = { type: 'number', minimum: 0, maximum: 100000 } as const;
const name = { type: 'string', minLength: 1, maxLength: GM_EVENT.nameMax } as const;
const reason = { type: 'string', minLength: GM_LIMITS.reasonMin, maxLength: GM_LIMITS.reasonMax } as const;
const realm = { type: 'string', pattern: '^[a-z][a-z0-9_-]{0,31}$' } as const;
/* a point: x and y together, or neither (then where the GM's own character stands) */
const point = { x: coord, y: coord } as const;
const both = { dependencies: { x: ['y'], y: ['x'] } } as const;

export const START_SCHEMA = { type: 'object', additionalProperties: false, required: ['name'], properties: { name, realm } } as const;
export const STOP_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId'], properties: { eventId: evId } } as const;
export const SPAWN_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'type', 'count'], ...both,
  properties: { eventId: evId, type: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,63}$' }, count: { type: 'integer', minimum: 1, maximum: GM_EVENT.groupMax }, name, ...point,
    loot: { type: 'string', enum: ['none', 'normal'] }, reason, hue: { type: 'string', pattern: '^[a-z]{1,16}$' } } } as const;   // hue: owner 12-19, a rare coat (shared/rarehues.js)
export const DESPAWN_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'group'], properties: { eventId: evId, group: { type: 'string', pattern: '^g[0-9]{1,3}$' } } } as const;
export const HERALD_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'line'], ...both,
  properties: { eventId: evId, herald: { type: 'string', pattern: '^h[0-9]{1,3}$' }, name, line: { type: 'string', minLength: 1, maxLength: GM_EVENT.lineMax },
    every: { type: 'integer', minimum: 0, maximum: GM_EVENT.everyMax }, ...point } } as const;
export const HERALD_GONE_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'herald'], properties: { eventId: evId, herald: { type: 'string', pattern: '^h[0-9]{1,3}$' } } } as const;
export const DECOR_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'kind'], ...both,
  properties: { eventId: evId, kind: { type: 'string', enum: [...GM_DECOR] }, ...point } } as const;
export const DECOR_GONE_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'decor'], properties: { eventId: evId, decor: { type: 'string', pattern: '^d[0-9]{1,3}$' } } } as const;
export const HIDE_SCHEMA = { type: 'object', additionalProperties: false, required: ['on'], properties: { on: { type: 'boolean' } } } as const;
export const CHEST_SCHEMA = { type: 'object', additionalProperties: false, required: ['eventId', 'requestId', 'reason', 'items'], ...both,
  properties: { eventId: evId, requestId: uuid, reason, name, ...point,
    items: { type: 'array', minItems: 1, maxItems: GM_EVENT.chestLines, items: { type: 'object', additionalProperties: false, required: ['itemDef', 'qty'],
      properties: { itemDef: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,63}$' }, qty: { type: 'integer', minimum: 1, maximum: GM_LIMITS.goldMax } } } } } } as const;

export interface ChestCmd { eventId: string; requestId: string; reason: string; name?: string; x?: number; y?: number; items: { itemDef: string; qty: number }[] }

export const newEventId = () => 'ev' + crypto.randomBytes(4).toString('hex');
/* a name or a line as it is kept and shown: control characters out, spaces collapsed, cut to its limit */
export function cleanLine(s: unknown, max: number): string {
  return typeof s === 'string' ? Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff\ud800-\udfff]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trimEnd() : '';
}
/* a name (an event, a group, a herald, a chest): letters, digits, spaces and ' - . , ! only (security review: no brackets, quotes or
   symbols to dress it up as a player's or a keeper's name) */
export const cleanName = (s: unknown, max: number) => cleanLine(s, max).replace(/[^\p{L}\p{N} '\-.,!]/gu, '').replace(/\s+/g, ' ').trim();
/* what a chest command does (not its reason): its request id used again for anything else is refused */
export function chestFingerprint(cmd: ChestCmd): string {
  const pts = cmd.x === undefined ? null : [cmd.x, cmd.y];
  return crypto.createHash('sha256').update(JSON.stringify(['chest', cmd.eventId, cmd.items.map(i => [i.itemDef, i.qty]), pts, cmd.name ?? null])).digest('hex').slice(0, 32);
}
/* the items of an event chest, made by the game's own rules with the compensations' limits (gm/commands.ts applyGrant): a
   string is the refusal. The same kind twice in one chest is refused (one line per kind keeps the journal row readable). */
export function chestItems(SF: any, lines: { itemDef: string; qty: number }[]): any[] | string {
  if (!Array.isArray(lines) || !lines.length || lines.length > GM_EVENT.chestLines) return `One to ${GM_EVENT.chestLines} kinds of item.`;
  const seen = new Set<string>(), made: any[] = [];
  for (const l of lines) {
    const d = Object.prototype.hasOwnProperty.call(SF.ITEMS, l.itemDef) ? SF.ITEMS[l.itemDef] : null;
    if (!d) return `No item is called ${String(l.itemDef).slice(0, 64)}.`;
    if (seen.has(l.itemDef)) return 'Put each kind of item in once.'; seen.add(l.itemDef);
    const q = l.qty, gold = l.itemDef === 'gold';
    if (!Number.isSafeInteger(q) || q < 1) return 'Quantities are whole numbers of 1 or more.';
    const cap = gold ? GM_LIMITS.goldMax : d.stack ? GM_LIMITS.stackMax : GM_LIMITS.unitsMax;
    if (q > cap) return `At most ${cap} ${gold ? 'gold' : d.stack ? 'of a stack' : 'pieces of ' + l.itemDef} in one chest.`;
    if (d.stack) made.push(SF.newItem(l.itemDef, q));
    else for (let i = 0; i < q; i++) made.push(SF.EQ.isGear(l.itemDef) || SF.WEARABLE(l.itemDef) ? SF.EQ.make(l.itemDef, { origin: 'gm' }) : SF.newItem(l.itemDef, 1));
  }
  if (made.length > LEDGER.maxItems) return `At most ${LEDGER.maxItems} pieces in one chest (the journal row lists every one).`;   // security review M1
  for (const it of made) if (!SF.itemShapeOk(it)) return 'That item cannot be made.';
  return made;
}
/* spots for n creatures round (x, y): a ring per eight, each tested by `ok`; the point itself when nothing else stands */
export function groupSpots(x: number, y: number, n: number, ok: (x: number, y: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  if (ok(x, y)) out.push([x, y]);
  for (let ring = 1; ring <= 6 && out.length < n; ring++) {
    const r = Math.min(GM_EVENT.spread, ring * .9), k = 6 * ring;
    for (let i = 0; i < k && out.length < n; i++) { const a = i / k * Math.PI * 2 + ring * .37, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (ok(px, py)) out.push([px, py]); }
  }
  return out;
}
