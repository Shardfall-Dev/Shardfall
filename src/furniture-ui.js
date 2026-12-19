/* ---------------- Furniture in houses (SBX-1a; rules in src/furniture.js SF.FURN, design docs/design/FURNITURE.md) ----------------
   A locked-down piece of furniture is drawn as the piece itself, standing in the world among everything else (a placed piece in
   PIECES, sorted by depth like the town's own props), not as a floating icon. fnShow(key, list) replaces what one house shows:
   key is 'on:<house id>' online (src/housing-ui.js, from the server's things) or 'off:<house id>' offline (src/housing-offline.js);
   list is [{ d: item id, x, y, r: facing }]. Anything in the list that is not furniture is left to the house's icon drawing.
   A facing that is a mirrored painting gets its own entry in ENV_SPR (flag [7], drawn by envDrawFlip), and a painting whose kit
   anchor is not at the piece's middle (the red rug) gets one with the anchor moved; both are made once, on first use. Furniture
   does not block walking (as the town's barrels and benches do not): a house is never closed off by its own fittings. */
const FN_SHOWN = new Map();   // key → [[tile key, piece]]
/* SBX-1b: home crafting stations. A locked-down station piece (SF.FURN.stationOf) is also an entry in STATIONS, { k, x, y, home: key,
   w }, at the tile whose middle is the piece's spot, so the game's own station code (nearestStation, craftStation, anvilHasForge, the
   interact key) finds it. w: whoever plays may work there (offline: always, it is your house; online: the server's things w, the
   owner, co-owners and friends). A home station works only while you stand inside that house (never through a wall): fnStationOk. */
const FN_ST = new Map();   // key → [station entries]
const FN_HOME_N = { forge: 'Your forge and anvil', anvil: 'Your forge and anvil', bench: 'Your workbench', still: 'Your alchemy table', fire: 'Your hearth', spin: 'Your spinning wheel', loom: 'Your loom' };
/* the footprint of the house a key names ('off:<id>' offline, 'on:<id>' online), or null */
function fnHouseRects(key) {
  const i = key.indexOf(':'), m = key.slice(0, i), id = key.slice(i + 1);
  const h = m === 'off' ? (typeof hoById === 'function' ? hoById(id) : null) : (typeof HSU !== 'undefined' && HSU.houses.get(id) ? HSU.houses.get(id).v : null);
  return h ? SF_HOUSING.rects(h.plan, h.x, h.y, h.side) : null;
}
const fnInside = s => { const rs = fnHouseRects(s.home); return !!rs && SF_HOUSING.inside(rs, Math.floor(P.x), Math.floor(P.y)); };
function fnStationOk(s) { return !!s.w && fnInside(s); }
/* a station of someone else's house in reach (kinds: which; default any): says why it will not serve you. quiet: only return the words */
function fnStationRefused(kinds, quiet) {
  for (const l of FN_ST.values()) for (const s of l) if (!s.w && (!kinds || kinds.includes(s.k)) && Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) <= 2.2 && fnInside(s)) {
    const why = SF.FURN.STATION_NO; if (!quiet) log(why, '#ffb070'); return why;
  }
  return null;
}
function fnStationsClear(key) { const l = FN_ST.get(key); if (!l) return; FN_ST.delete(key); for (const s of l) { const i = STATIONS.indexOf(s); if (i >= 0) STATIONS.splice(i, 1); } }
/* the keepers sell the stations (SF.FURN.SHOPS); online the server's economy.json shops are exported from these (tools/export-world.py) */
if (SF.FURN && SF.FURN.SHOPS && typeof SHOPS !== 'undefined') for (const [role, ids] of Object.entries(SF.FURN.SHOPS)) if (SHOPS[role]) for (const id of ids) if (!SHOPS[role].includes(id)) SHOPS[role].push(id);
/* the ENV_SPR id that draws one facing of a piece (made on first use), or null when the art is not in this build */
function fnSprite(id, fr, mat) {
  const F = SF.FURN, wa = F && typeof ENV_SPR !== 'undefined' ? F.woodArt(id, mat || (F.PINEDEF.has(id) ? 'pine' : null), fr) : null;   // CRAFT-07: the piece in its own wood, once rendered
  const a = wa && ENV_SPR[wa[0]] ? wa : F && F.art(id, fr); if (!a || typeof ENV_SPR === 'undefined' || !ENV_SPR[a[0]]) return null;
  const p = F.BY[id], an = wa && ENV_SPR[wa[0]] ? null : p.anchor, sid = a[1] || an ? 'fn~' + a[0] + (a[1] ? '~m' : '') + (an ? '~a' : '') : a[0];
  if (!ENV_SPR[sid]) { const s = ENV_SPR[a[0]], px = an ? an[0] : s[5], py = an ? an[1] : s[6]; ENV_SPR[sid] = [s[0], s[1], s[2], s[3], s[4], a[1] ? s[3] - px : px, py].concat(a[1] ? [1] : []); }
  return sid;
}
function fnClear(key) {
  fnStationsClear(key);
  const old = FN_SHOWN.get(key); if (!old) return; FN_SHOWN.delete(key);
  for (const [k, pc] of old) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(pc); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
}
/* SBX-1c (the house decorator): every lock down stands in the world, not only furniture. Anything that is not a piece of furniture is drawn as
   its backpack picture (BAG_ICONS, as a thing on the ground is), mirrored when turned (SF.FURN.facing), and everything stands at its height
   (SF.FURN.height: things r and z online, the item's fr and fz offline). Draw order: a piece is sorted by its spot (x + y) like any prop;
   a raised piece rests on what stands under it (anything lower within FN_REST along both axes) and is drawn just after it, so a candle on a
   table is never hidden by the table's own top, even when it is nudged towards the back edge. FN_SEL: the decorator's chosen lock down
   (src/decorate-ui.js), marked where it stands. */
const FN_REST = .7, FN_ICON = 26, FN_ICON_BIG = 32;
var FN_SEL = null;   // { key, d, x, y } (var: the decorator sets it)
let fnIcons = null;
const fnSelIs = (key, d, x, y) => !!FN_SEL && FN_SEL.key === key && FN_SEL.d === d && Math.abs(FN_SEL.x - x) < .006 && Math.abs(FN_SEL.y - y) < .006;
/* the gold marker under the chosen lock down: a ring on the floor and, when it is raised, a thread up to it */
function fnMark(g, p) {
  if (!fnSelIs(p.home, p.item, p.x, p.y)) return; const X = SX(p.x, p.y), Y = SY(p.x, p.y), t = (Math.sin(performance.now() / 180) + 1) / 2;
  g.save(); g.strokeStyle = `rgba(240,201,74,${.55 + .4 * t})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(X, Y, 13, 6, 0, 0, 7); g.stroke();
  if (p.h > 0) { g.setLineDash([2, 3]); g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - p.h * HPX); g.stroke(); }
  g.restore();
}
function fnDrawIcon(g, p) {
  if (typeof BAG_ICONS === 'undefined') return; const d = SF.ITEMS[p.item], r = BAG_ICONS.rect[p.item] || (d && d.icon && BAG_ICONS.rect[d.icon]); if (!r) return;
  if (!fnIcons) { fnIcons = new Image(); fnIcons.src = BAG_ICONS.src; } if (!fnIcons.complete || !fnIcons.naturalWidth) return;
  const z = d && (d.rare || d.furn) ? FN_ICON_BIG : FN_ICON, X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y) - p.h * HPX);
  if (!p.h) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(X, Y + 1, z * .4, z * .15, 0, 0, 7); g.fill(); }
  if (p.flip) { g.save(); g.translate(X, 0); g.scale(-1, 1); g.drawImage(fnIcons, r[0], r[1], r[2], r[3], Math.round(-z / 2), Math.round(Y - z * .82), z, z); g.restore(); }
  else g.drawImage(fnIcons, r[0], r[1], r[2], r[3], Math.round(X - z / 2), Math.round(Y - z * .82), z, z);
  if (p.box) { g.strokeStyle = 'rgba(240,201,74,.7)'; g.lineWidth = 1; g.strokeRect(Math.round(X - z / 2) - .5, Math.round(Y - z * .82) - .5, z + 1, z + 1); }   // a secure container
}
function fnDrawSprite(g, p) { envDraw(g, p.id, p.x, p.y, p.h); }
function fnDraw(g, p) { fnMark(g, p); if (p.icon) fnDrawIcon(g, p); else fnDrawSprite(g, p); }
/* the sort depth of each shown thing: [{ x, y, z, d0 }] in, d set on each (pure, for tests) */
function fnDepths(list) {
  const by = list.slice().sort((a, b) => a.z - b.z || a.d0 - b.d0);
  for (const o of by) { o.d = o.d0 + o.z * .001; if (!(o.z > 0)) continue;
    for (const u of by) { if (u === o) break; if (u.z < o.z - .005 && Math.abs(u.x - o.x) <= FN_REST && Math.abs(u.y - o.y) <= FN_REST && u.d + .002 > o.d) o.d = u.d + .002; } }
  return list;
}
function fnShow(key, list, w) {
  fnClear(key); const F = SF.FURN; if (!F || !Array.isArray(list) || !list.length) return 0; const mine = [], st = [], rows = [];
  for (const o of list) {
    const it = o && o.it, id = o && (o.d || (it && it.id)); if (!id || !SF.ITEMS[id]) continue; const x = +o.x, y = +o.y; if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const furn = !!F.BY[id], z = it ? F.height(it) : F.height({ fz: +o.z }), fr = it ? F.facing(it) : (Number.isSafeInteger(o.r) && o.r >= 0 ? o.r : 0);
    if (furn && F.stationOf(id) && !o.s) { const s = { k: F.stationOf(id), x: x - .5, y: y - .5, home: key, w: !!w, furn: id }; st.push(s); STATIONS.push(s); }   // SBX-1b
    const sid = furn ? fnSprite(id, fr, it ? F.woodOf(it) : (typeof o.m === 'string' ? o.m : null)) : null;
    rows.push({ x, y, z, d0: furn && F.BY[id].flat && !z ? x + y - 1.5 : x + y, sid, id, flip: furn ? !!(F.art(id, fr) || [0, 0])[1] : fr % 2 === 1, box: !!o.s || o.st === 'secure' });   // a piece whose painting is not in this build stands as its picture   // a rug lies under the feet of whatever stands on it
  }
  fnDepths(rows);
  for (const r of rows) {
    const pc = place(r.sid || ('fni~' + r.id), r.x, r.y, { d: r.d, h: r.z }); pc.item = r.id; pc.home = key; pc.draw = fnDraw;
    if (r.sid) pc.furn = r.id; else { pc.icon = true; pc.flip = r.flip; pc.box = r.box; }
    mine.push([Math.floor(r.y) * W + Math.floor(r.x), pc]);
  }
  if (st.length) FN_ST.set(key, st);
  if (mine.length) FN_SHOWN.set(key, mine); return mine.length;
}
/* the storage window's arrange buttons for one lock down: Turn (when it has more than one facing), the four nudges, Raise and Lower
   (SBX-1c: any lock down; the house toolbar, src/decorate-ui.js, does the same with fine steps). act: the panel action's name; data:
   what identifies the piece to it. The arrows are named by where the piece goes on screen. */
function fnArrangeBtns(it, act, data) {
  const F = SF.FURN; if (!F || !it || !SF.ITEMS[it.id]) return '';
  const b = (k, lbl, aria) => `<button type="button" class="btn sm" data-a="${act}" data-k="${k}" ${Object.entries(data).map(([n, v]) => `data-${n}="${esc(String(v))}"`).join(' ')} aria-label="${aria}">${lbl}</button>`;
  return (F.facingsOf(it) > 1 ? b('turn', 'Turn', 'Turn it') : '') + b('xm', '↖', 'Move it up and left') + b('ym', '↗', 'Move it up and right') + b('yp', '↙', 'Move it down and left') + b('xp', '↘', 'Move it down and right') + b('up', 'Raise', 'Raise it') + b('down', 'Lower', 'Lower it');
}
if (window.__SF) Object.defineProperty(window.__SF, 'FN_SEL', { get: () => FN_SEL, configurable: true }); if (window.__SF) Object.assign(window.__SF, { FN_SHOWN, FN_ST, fnDepths, fnStationOk, fnStationRefused, nearestStation, craftStation, fnShow, fnClear, fnSprite, fnArrangeBtns, ENV_SPR });
/* ---------------- rare spots offline (owner 2026-12-19; rules src/furniture.js SF.RARES.SPOTS, server server/src/world/rarespots.ts) ----------------
   Each spot puts its find down as a ground item (a pile named SF.RARES.SPAWN.name holding one thing: drawn as its backpack picture,
   picked up with a click, saved with the other piles as rk). The waits run on the wall clock, as the old game's daily rares did, and are
   saved (rareSpots: { spot id: [second it is due, 1 while its find lies there] }); a new game gives every spot a first wait. Online the
   server runs them (this stays idle). */
const RS = { at: {}, lying: {}, next: 0 };
const rsNow = () => Math.floor(Date.now() / 1000);
const rsRng = () => (typeof R === 'function' ? R() : Math.random());
const rsFind = s => ents.find(e => e.kind === 'corpse' && e.pile && !e.gone && e.name === SF.RARES.SPAWN.name && e.cont && e.cont.items.length && e.expires > GT && Math.abs(e.x - s[1]) < .01 && Math.abs(e.y - s[2]) < .01) || null;
function rsTick() {
  if ((typeof ONW !== 'undefined' && ONW) || !P || GT < RS.next) return; RS.next = GT + SF.RARES.SPAWN.every;
  const RA = SF.RARES, now = rsNow();
  for (const s of RA.SPOTS) {
    const id = s[0];
    if (rsFind(s)) { RS.lying[id] = 1; continue; }
    if (RS.lying[id]) { RS.lying[id] = 0; RS.at[id] = now + RA.spotWait(false, rsRng); continue; }   // taken, or crumbled: the next one is days off
    if (!Number.isFinite(RS.at[id])) { RS.at[id] = now + RA.spotWait(true, rsRng); continue; }
    if (now < RS.at[id]) continue;
    const cont = SF.newContainer('pile'); cont.items.push(RA.spotItem(s, rsRng));
    addEnt({ kind: 'corpse', pile: true, name: RA.SPAWN.name, x: s[1], y: s[2], cont, expires: GT + RA.SPAWN.life }); RS.lying[id] = 1;
  }
}
function rsSave() { const o = {}; for (const s of SF.RARES.SPOTS) if (Number.isFinite(RS.at[s[0]]) || RS.lying[s[0]]) o[s[0]] = [RS.at[s[0]] || 0, RS.lying[s[0]] ? 1 : 0]; return o; }
function rsLoad(o) {
  RS.at = {}; RS.lying = {}; RS.next = 0; if (!o || typeof o !== 'object' || Array.isArray(o)) return;
  for (const s of SF.RARES.SPOTS) { const v = o[s[0]]; if (!Array.isArray(v) || !Number.isFinite(v[0])) continue; RS.at[s[0]] = v[0]; if (v[1] === 1) RS.lying[s[0]] = 1; }
}
if (typeof window !== 'undefined' && window.__SF) Object.assign(window.__SF, { RS, rsTick, groundOne });   // tests: rare spots and ground items (tests/world-smoke/ground_items.py)
