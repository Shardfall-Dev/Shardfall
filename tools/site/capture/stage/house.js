/* Page expression (shoot.js "postFile"): raise a furnished player house offline, the way tests/housing-smoke/furniture.py does,
   by the game's own housing code (deed -> survey -> hoPlace -> lock down pieces through hoDown). Returns the placed house. */
(() => {
  const S = __SF, SF = S.SF, HS = SF_HOUSING, P = S.P, PLAN = 'cottage_stone';
  S.ents.filter(e => !e.gone && e !== P && e.role !== 'architect').slice();
  window.__CLR = (x, y) => { for (const e of S.ents.filter(e => !e.gone && e !== P && (e.kind === 'mon' || e.kind === 'npc') && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };
  const m = S.hoMask(), w = { W: S.GW, H: S.GH, mask: m, houses: [] }, cx = Math.round(P.x), cy = Math.round(P.y);
  const p = HS.plan(PLAN), fw = 5, fd = 6;
  let spot = null;
  for (let r = 20; r < 600 && !spot; r += 3) for (let a = 0; a < 32 && !spot; a++) {
    const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r);
    if (!HS.canPlace(w, PLAN, x, y, 'S').ok) continue;
    const sx = x + 2.5, sy = y + 9; if (!S.canStand(P, sx, sy) || !S.canStand(P, x + 2.5, y + 2.5)) continue; spot = { x, y, sx, sy };
  }
  if (!spot) return { error: 'no land' };
  SF.addItem(P.pack, SF.newItem('deed_' + PLAN, 1)); P.x = spot.sx; P.y = spot.sy;
  const it = P.pack.items.find(i => i.id === 'deed_' + PLAN); S.ACT.hsuse({ u: it.uid }); S.HSU.pin = { x: spot.x + 2.5, y: spot.y + 3 }; S.HSU.side = 'S';
  S.render(); S.render(); __CLR(spot.x + 2.5, spot.y + 3); S.hoPlace();
  const h = S.HO.list[0]; if (!h) return { error: 'not placed' };
  S.HO.signFor = h.id;
  for (const [id, dx, dy, turns] of window.__HOUSE_PIECES || []) {
    P.x = h.x + dx; P.y = h.y + dy; const f = SF.newItem(id, 1); SF.addItem(P.pack, f); S.hoDown(f.uid); for (let k = 0; k < turns; k++) S.hoArrange(h.things.length - 1, 'turn');
  }
  S.closePanel(); return { plan: PLAN, x: h.x, y: h.y, things: h.things.length };
})()
