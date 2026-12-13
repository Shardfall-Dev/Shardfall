/* ---------------- Furniture in houses (SBX-1a; rules in src/furniture.js SF.FURN, design docs/design/FURNITURE.md) ----------------
   A locked-down piece of furniture is drawn as the piece itself, standing in the world among everything else (a placed piece in
   PIECES, sorted by depth like the town's own props), not as a floating icon. fnShow(key, list) replaces what one house shows:
   key is 'on:<house id>' online (src/housing-ui.js, from the server's things) or 'off:<house id>' offline (src/housing-offline.js);
   list is [{ d: item id, x, y, r: facing }]. Anything in the list that is not furniture is left to the house's icon drawing.
   A facing that is a mirrored painting gets its own entry in ENV_SPR (flag [7], drawn by envDrawFlip), and a painting whose kit
   anchor is not at the piece's middle (the red rug) gets one with the anchor moved; both are made once, on first use. Furniture
   does not block walking (as the town's barrels and benches do not): a house is never closed off by its own fittings. */
const FN_SHOWN = new Map();   // key → [[tile key, piece]]
/* the ENV_SPR id that draws one facing of a piece (made on first use), or null when the art is not in this build */
function fnSprite(id, fr) {
  const F = SF.FURN, a = F && F.art(id, fr); if (!a || typeof ENV_SPR === 'undefined' || !ENV_SPR[a[0]]) return null;
  const p = F.BY[id], an = p.anchor, sid = a[1] || an ? 'fn~' + a[0] + (a[1] ? '~m' : '') + (an ? '~a' : '') : a[0];
  if (!ENV_SPR[sid]) { const s = ENV_SPR[a[0]], px = an ? an[0] : s[5], py = an ? an[1] : s[6]; ENV_SPR[sid] = [s[0], s[1], s[2], s[3], s[4], a[1] ? s[3] - px : px, py].concat(a[1] ? [1] : []); }
  return sid;
}
function fnClear(key) {
  const old = FN_SHOWN.get(key); if (!old) return; FN_SHOWN.delete(key);
  for (const [k, pc] of old) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(pc); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
}
function fnShow(key, list) {
  fnClear(key); const F = SF.FURN; if (!F || !Array.isArray(list) || !list.length) return 0; const mine = [];
  for (const o of list) {
    const id = o && (o.d || (o.it && o.it.id)); if (!id || !F.BY[id]) continue; const x = +o.x, y = +o.y; if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const fr = o.it ? F.facing(o.it) : (Number.isSafeInteger(o.r) ? o.r : 0), sid = fnSprite(id, fr); if (!sid) continue;
    const pc = place(sid, x, y, { d: F.BY[id].flat ? x + y - 1.5 : x + y }); pc.furn = id;   // a rug lies under the feet of whatever stands on it
    mine.push([Math.floor(y) * W + Math.floor(x), pc]);
  }
  if (mine.length) FN_SHOWN.set(key, mine); return mine.length;
}
/* the storage window's arrange buttons for one locked-down piece: Turn (when it has more than one facing) and the four nudges.
   act: the panel action's name; data: what identifies the piece to it. The arrows are named by where the piece goes on screen. */
function fnArrangeBtns(it, act, data) {
  const F = SF.FURN, p = F && it && F.BY[it.id]; if (!p) return '';
  const b = (k, lbl, aria) => `<button type="button" class="btn sm" data-a="${act}" data-k="${k}" ${Object.entries(data).map(([n, v]) => `data-${n}="${esc(String(v))}"`).join(' ')} aria-label="${aria}">${lbl}</button>`;
  return (p.facings.length > 1 ? b('turn', 'Turn', 'Turn it') : '') + b('xm', '↖', 'Move it up and left') + b('ym', '↗', 'Move it up and right') + b('yp', '↙', 'Move it down and left') + b('xp', '↘', 'Move it down and right');
}
if (window.__SF) Object.assign(window.__SF, { FN_SHOWN, fnShow, fnClear, fnSprite, fnArrangeBtns, ENV_SPR });
