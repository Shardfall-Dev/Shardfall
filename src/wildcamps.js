/* ---------- random camps in the wilds, online (server/src/world/wildcamps.ts, docs/design/RANDOM_CAMPS.md) ----------
   The server tells a character near a camp what stands there: { k: 'wildcamp', id, ph: 'stands' | 'cold' | 'gone', p: [[sprite, x, y], …] }.
   The props are pictures only (no collider: the server's collision never knew them). They come from the camp kit (cp_*) and the town
   kit (td_*, bones_*); while a camp sprite is not in this build the nearest older prop stands in for it, and one without any is left out. */
const WCAMP = { by: new Map(),
  old: { cp_tent_x: ['lm', 'tent'], cp_tent_y: ['lm', 'tent'], cp_leanto_x: ['lm', 'tent'], cp_leanto_y: ['lm', 'tent'], cp_tent_hide: ['lm', 'tent', 'orc'], cp_hut_reed: ['lm', 'hut'],
    cp_fire: ['lm', 'campfire'], cp_totem: ['lm', 'totem'], cp_lookout: ['kit', 'td_torch_post'], cp_dryrack: ['kit', 'td_hide_rack'], cp_logseat: ['kit', 'bench_oak'], cp_crate_broken: ['kit', 'td_rubbish'] } };
function wildCampPiece(id, x, y) {
  if (ENV_SPR[id]) return place(id, x, y);
  const o = Object.prototype.hasOwnProperty.call(WCAMP.old, id) ? WCAMP.old[id] : null; if (!o) return null;
  if (o[0] === 'kit') return ENV_SPR[o[1]] ? place(o[1], x, y) : null;
  if (!FLMD[o[1]]) return null; const p = place('__lm', x, y); p.draw = FLMD[o[1]]; p.lm = o[1]; if (o[2]) p.tint = o[2]; return p;
}
function wildCampGone(id) {
  const c = WCAMP.by.get(id); if (!c) return; WCAMP.by.delete(id);
  for (const [k, p] of c.pieces) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
  if (c.light) { const i = LIGHTS.indexOf(c.light); if (i >= 0) LIGHTS.splice(i, 1); }
}
function wildCampReset() { for (const id of [...WCAMP.by.keys()]) wildCampGone(id); }   // a new session: the server tells again what is near
function wildCampEvent(p) {
  if (typeof p.id !== 'string') return; const had = WCAMP.by.get(p.id); wildCampGone(p.id); if (had && had.light && p.ph !== 'stands') WFX.camp(had.light, had.pieces.map(q => [q[1].x, q[1].y]));   // it falls while you watch
  if ((p.ph !== 'stands' && p.ph !== 'cold') || !Array.isArray(p.p)) return;
  const c = { pieces: [], light: null }; WCAMP.by.set(p.id, c);
  for (const r of p.p.slice(0, 24)) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || !/^(cp|td|bones)_[a-z0-9_]+$/.test(r[0]) || !Number.isFinite(r[1]) || !Number.isFinite(r[2]) || r[1] < 0 || r[2] < 0 || r[1] >= W || r[2] >= H) continue;
    const q = wildCampPiece(r[0], r[1], r[2]); if (!q) continue; c.pieces.push([Math.floor(r[2]) * W + Math.floor(r[1]), q]);
    if (r[0] === 'cp_fire') LIGHTS.push(c.light = { x: r[1], y: r[2], r: 6, kind: 'fire' });
  }
}
