/* MP-02-05 — item integrity (docs/server/ITEM_INTEGRITY.md, risk R-13).
   Two things are counted and reported here, never fixed quietly:
     · a stored item row that no longer fits the rules (the shared adapter's checkStoredItem: an unknown item id, a stacked
       non-stackable, an equipment row in a slot that does not exist or that the item does not go in) is moved, when its
       character enters play from the database, out of game.items into game.item_quarantine with its reason (Characters.
       snapshot with quarantine), so it is never played and never saved again; a GM reads them at GET /api/gm/quarantine;
     · a persistent item id (sid) met twice in one list (items.ts stamp) is reissued, as before, so two items never share an
       id, and every such reissue is counted and logged: no rule path makes one (a split carries no sid), so each is a defect.
   The counts are in GET /api/metrics under `integrity`. Pure counters; no timers, no database. */

export interface IntegrityStats { quarantined: number; byReason: Record<string, number>; dupIds: number }
export const INTEGRITY: IntegrityStats = { quarantined: 0, byReason: {}, dupIds: 0 };

/* where reports go (the server's structured log when the app sets it; stderr otherwise) */
let sink: (msg: string, fields: Record<string, unknown>) => void = (msg, fields) => console.warn(JSON.stringify(Object.assign({ level: 'warn', msg }, fields)));
export function setIntegrityLog(fn: (msg: string, fields: Record<string, unknown>) => void) { sink = fn; }

export function quarantined(characterId: string, rows: { id: string; item_def: string; qty: number; container: string; slot: string | null; reason: string }[]) {
  if (!rows.length) return;
  INTEGRITY.quarantined += rows.length;
  for (const r of rows) { const k = Object.keys(INTEGRITY.byReason).length >= 32 && !(r.reason in INTEGRITY.byReason) ? 'other' : r.reason; INTEGRITY.byReason[k] = (INTEGRITY.byReason[k] || 0) + 1; }
  try { sink('stored items quarantined', { character: characterId, items: rows.map(r => ({ id: r.id, def: r.item_def, qty: r.qty, container: r.container, slot: r.slot, reason: r.reason })) }); } catch { /* a report never breaks a load */ }
}
export function duplicateId(sid: string, def: string) {
  INTEGRITY.dupIds++;
  try { sink('duplicate item id reissued', { sid, def }); } catch { /* never breaks the tick */ }
}
/* aggregates only (GET /api/metrics may be public): which items and characters is in the log and the GM report */
export const integrityInfo = () => ({ quarantined: INTEGRITY.quarantined, byReason: { ...INTEGRITY.byReason }, dupIds: INTEGRITY.dupIds });
