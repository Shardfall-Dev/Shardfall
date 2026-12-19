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
function fnShow(key, list, w) {
  fnClear(key); const F = SF.FURN; if (!F || !Array.isArray(list) || !list.length) return 0; const mine = [], st = [];
  for (const o of list) {
    const id = o && (o.d || (o.it && o.it.id)); if (!id || !F.BY[id]) continue; const x = +o.x, y = +o.y; if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (F.stationOf(id)) { const s = { k: F.stationOf(id), x: x - .5, y: y - .5, home: key, w: !!w, furn: id }; st.push(s); STATIONS.push(s); }   // SBX-1b
    const fr = o.it ? F.facing(o.it) : (Number.isSafeInteger(o.r) ? o.r : 0), sid = fnSprite(id, fr, o.it ? F.woodOf(o.it) : (typeof o.m === 'string' ? o.m : null)); if (!sid) continue;
    const pc = place(sid, x, y, { d: F.BY[id].flat ? x + y - 1.5 : x + y }); pc.furn = id;   // a rug lies under the feet of whatever stands on it
    mine.push([Math.floor(y) * W + Math.floor(x), pc]);
  }
  if (st.length) FN_ST.set(key, st);
  if (mine.length) FN_SHOWN.set(key, mine); return mine.length;
}
/* the storage window's arrange buttons for one locked-down piece: Turn (when it has more than one facing) and the four nudges.
   act: the panel action's name; data: what identifies the piece to it. The arrows are named by where the piece goes on screen. */
function fnArrangeBtns(it, act, data) {
  const F = SF.FURN, p = F && it && F.BY[it.id]; if (!p) return '';
  const b = (k, lbl, aria) => `<button type="button" class="btn sm" data-a="${act}" data-k="${k}" ${Object.entries(data).map(([n, v]) => `data-${n}="${esc(String(v))}"`).join(' ')} aria-label="${aria}">${lbl}</button>`;
  return (p.facings.length > 1 ? b('turn', 'Turn', 'Turn it') : '') + b('xm', '↖', 'Move it up and left') + b('ym', '↗', 'Move it up and right') + b('yp', '↙', 'Move it down and left') + b('xp', '↘', 'Move it down and right');
}
if (window.__SF) Object.assign(window.__SF, { FN_SHOWN, FN_ST, fnStationOk, fnStationRefused, nearestStation, craftStation, fnShow, fnClear, fnSprite, fnArrangeBtns, ENV_SPR });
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
