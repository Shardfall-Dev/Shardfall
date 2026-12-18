/* QA #709 (Priority 3): the copy a value command keeps for its undo (World.snapshotFor).
   Every item, counter, gather and craft command copies the whole character first (pack, bank, equipment, skills), so that a
   rules bug half-way through can be put back (MP-01-04). structuredClone did that through V8's serializer: about 50-130 us for a
   character with a used bank, a large part of a gather or craft stroke. A character is a JSON tree by contract (it is saved
   as jsonb and loaded from it: no Maps, Dates, class instances, shared or circular references), so a plain recursive copy
   gives the same result about 2.5-3x faster.
   Anything that is not that tree is never copied wrongly: a value that is not a plain object or array (a Map, a Date, a typed
   array, a class instance) is handed to structuredClone, and a tree deeper than DEPTH (a cycle, or a shape no character
   has) makes the whole copy fall back to structuredClone. Shared references inside one tree would come out as two copies;
   the jsonb round trip already does the same to them, so a character can never depend on one. */
const DEPTH = 64;
const DEEP: unique symbol = Symbol('treeClone: too deep');

function copy(x: any, d: number): any {
  if (x === null || typeof x !== 'object') return x;
  if (d > DEPTH) throw DEEP;
  if (Array.isArray(x)) {
    const out = new Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = copy(x[i], d + 1);
    return out;
  }
  /* a plain object's prototype is an Object.prototype, whose own prototype is null. "an": the shared rules (src/*.js) run in
     their own context, so their items come from another realm's Object (x.constructor !== Object for them) */
  const p = Object.getPrototypeOf(x);
  if (p !== null && Object.getPrototypeOf(p) !== null) return structuredClone(x);
  const out: any = {}, ks = Object.keys(x);
  for (let i = 0; i < ks.length; i++) out[ks[i]] = copy(x[ks[i]], d + 1);
  return out;
}

/** A deep copy of a JSON-shaped value, equal to structuredClone(v) for it; anything else falls back to structuredClone. */
export function treeClone<T>(v: T): T {
  try { return copy(v, 0); }
  catch (e) { if (e === DEEP) return structuredClone(v); throw e; }
}
