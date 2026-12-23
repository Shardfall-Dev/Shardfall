/* PL-07-01 — the economy journal's items in short (docs/server/ECONOMY_LEDGER.md "Short items", migration
   20261223050000_econ_short_items.sql). An item used to be stored as an object that repeats its keys and, for every item, the 36
   letters of the character that the row's actor column already names: about half of the journal. It is now one text,
     def|qty|sid|from|to|into      lockbox|1|~UtKq2IrWQwGbrGeZ9VTTBg|@|
   where '@' is the row's actor, '~' and 22 characters is a UUID (base64url; also after a holder's prefix, 'house:~…'), and an empty
   place is a field the item does not have; empty places at the end are left out.
   Nothing is lost: an item is only written short when reading it back gives exactly the same item; any other keeps the object. Both
   forms may stand in one row, and rows written before are never touched. In SQL read game.econ_log (items always long) and trace
   one item with game.econ_trace(id). Pure. */
import type { ItemMove } from './ledger';

export type StoredItem = string | ItemMove;
const UUID = /^([0-9a-z]*:)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/, SHORT = /^([0-9a-z]*:)?~([A-Za-z0-9_-]{22})$/;
const FIELDS = ['sid', 'from', 'to', 'into'] as const;

const short = (v: string | undefined, actor: string | null) => {
  if (v === undefined) return ''; if (actor && v === actor) return '@';
  const m = UUID.exec(v); return m ? (m[1] || '') + '~' + Buffer.from(m[2].replace(/-/g, ''), 'hex').toString('base64url') : v;
};
const long = (v: string | undefined, actor: string | null): string | undefined => {
  if (!v) return undefined; if (v === '@') return actor ?? undefined;
  const m = SHORT.exec(v); if (!m) return v;
  const h = Buffer.from(m[2], 'base64url').toString('hex'); return (m[1] || '') + [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
};
const same = (a: any, b: any) => { const k = Object.keys(a).filter(x => a[x] !== undefined); return k.length === Object.keys(b).length && k.every(x => a[x] === b[x]); };

export function unpackItem(i: StoredItem, actor: string | null): ItemMove {
  if (typeof i !== 'string') return i;
  const p = i.split('|'), o: ItemMove = { def: p[0], qty: Number(p[1]) };
  FIELDS.forEach((f, n) => { const v = long(p[n + 2], actor); if (v !== undefined) o[f] = v; });
  return o;
}
export function packItem(i: ItemMove, actor: string | null): StoredItem {
  if (!Number.isSafeInteger(i.qty) || Object.is(i.qty, -0) || typeof i.def !== 'string' || !i.def || FIELDS.some(f => i[f] !== undefined && typeof i[f] !== 'string')) return i;
  const parts = [i.def, String(i.qty), ...FIELDS.map(f => short(i[f], actor))];
  if (parts.some(p => p.includes('|') || p.includes('\0'))) return i;
  while (parts.length > 2 && !parts[parts.length - 1]) parts.pop();
  const s = parts.join('|'); return same(i, unpackItem(s, actor)) ? s : i;
}
export const packItems = (items: ItemMove[], actor: string | null): StoredItem[] => items.map(i => packItem(i, actor));
export const unpackItems = (items: StoredItem[], actor: string | null): ItemMove[] => items.map(i => unpackItem(i, actor));
