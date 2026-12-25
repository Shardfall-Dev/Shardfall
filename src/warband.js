/* ---------- the warband, online (server/src/world/warband.ts, docs/design/WARBAND.md) ----------
   The server says where the band is and how it fares: combat { k: 'warband', ph, path, at, fallen, need, chief, left, msg? } to the whole
   realm; the numbers, roads and words are shared (shared/warband.js, SF_WARBAND). Here: the three chiefs (existing creatures scaled and
   painted, as the altars' bosses), the lines in the log, the mark and the road ahead on the world map, the mark on the minimap. The
   banner and fires where it camps come as a random camp's do (src/wildcamps.js). The offline game has no warband. */
const WBS = SF_WARBAND, WBN = { net: null };

function wbSpecies() {
  for (const id in WBS.CHIEFS) {
    const B = WBS.CHIEFS[id], base = MON[B.base]; if (MON[id] || !base) continue; const k = B.mon.size / base.size;
    MON[id] = Object.assign({}, base, B.mon, { h: Math.round(base.h * k), artScale: (base.artScale || 1) * k }); delete MON[id].b2; delete MON[id].tame; delete MON[id].rare;
    ECO[id] = Object.assign({}, ecoP(B.base), { grp: [1, 1], resp: 0, agg: 1, hab: [], art: B.base + ' sheet, scaled and painted ' + B.tint + ' (a warband\'s chief)', boss: true });
    if (SPECIES_CLASS[B.base]) SPECIES_CLASS[id] = SPECIES_CLASS[B.base];
    if (CRE[B.base]) CRE[id] = CRE[B.base];
    if (SF.SK && SF.SK.CREATURE_DIFF) SF.SK.CREATURE_DIFF[id] = B.mon.diff;
    const a = BALIAS[B.base] || B.base; if (BALIAS[id] || !(BESTIARY.src[a] && BMOB[a])) continue; const mask = !!(BESTIARY.mask && BESTIARY.mask[a]);
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: mask ? [{ id: 'natural' }, { id, primary: B.tint }] : undefined }); MON[id].bsVari = mask ? 1 : 0;
  }
}

function wbReset() { WBN.net = null; }
const WBN_COL = { muster: '#ffb070', march: '#ff8a6a', stand: '#ff8a6a', won: '#ffe08a', left: '#c8b0a0', share: '#ffe08a' };
function wbOnNews(p) {
  if (typeof p.msg === 'string' && p.msg) log(p.msg, WBN_COL[p.ph] || '#ffb070');
  if (p.ph === 'share') { if (typeof p.msg === 'string') try { snd('loot.coin'); } catch (e) { } return; }
  if (!WBS.viewOk(p)) return;
  if (p.msg) try { snd('combat.warn'); } catch (e) { }
  WBN.net = p.ph === 'won' || p.ph === 'left' ? null : { ph: p.ph, path: WBS.pathById(p.path), d: p.at, fallen: p.fallen, need: p.need, chief: p.chief, left: p.left, at: GT };
}
/* the band as last told; nothing once the server has been silent about it for four of its notes */
function wbNow() { const b = WBN.net; return b && GT - b.at < WBS.CFG.farEvery * 4 ? b : null; }
function wbWord(b) {
  if (b.chief !== null) return `its chief is out, ${Math.max(1, Math.round(b.chief * 100))}% left`;
  if (b.fallen) return `${b.fallen} of ${b.need} down`;
  const m = Math.max(1, Math.ceil((b.left - (GT - b.at)) / 60)); return b.ph === 'muster' ? `mustering, marches in ${m} min` : b.ph === 'march' ? `on the march, ${m} min from ${WBS.townName(b.path.town)}` : `camped before ${WBS.townName(b.path.town)}`;
}
const wbName = b => WBS.cap(WBS.BANDS[b.path.band].n);
function wbPennant(g, x, y, k, w) {   // a red swallow-tailed pennant on a pole, its foot at x, y
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = WM_HALO; g.lineWidth = 3.4 * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - k * 2.6); g.stroke(); g.strokeStyle = WM_INK; g.lineWidth = 1.4 * w; g.stroke();
  g.fillStyle = '#a3241a'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y - k * 2.6); g.lineTo(x + k * 1.7, y - k * 2.2); g.lineTo(x + k * 1.1, y - k * 1.7); g.lineTo(x + k * 1.7, y - k * 1.2); g.lineTo(x, y - k * 1.2); g.closePath(); g.fill(); g.stroke();
}
/* the world map (src/worldmap.js wmLive): the road still ahead of it, a pennant where it is, its name and how it fares; off the sheet,
   its name at the edge it lies beyond */
function wbMap(g, D, cw, ch) {
  const b = wbNow(); if (!b) return; const [bx, by] = WBS.at(b.path, b.d), [x, y] = mapPt(bx, by), k = 9 * D;
  if (b.ph !== 'stand') { let L = 0; g.strokeStyle = 'rgba(122,26,18,.85)'; g.lineWidth = 2.4 * D; g.setLineDash([2 * D, 6 * D]); g.beginPath(); g.moveTo(x, y);
    b.path.pts.forEach((p, i) => { if (i) L += Math.hypot(p[0] - b.path.pts[i - 1][0], p[1] - b.path.pts[i - 1][1]); if (L > b.d) g.lineTo(...mapPt(p[0], p[1])); }); g.stroke(); g.setLineDash([]); }
  const you = wmYou(), name = wbName(b), m = you.x === undefined ? null : Math.round(Math.hypot(bx - you.x, by - you.y));
  if (x < 20 * D || y < 30 * D || x > cw - 20 * D || y > ch - 20 * D) {
    const px = Math.max(130 * D, Math.min(cw - 130 * D, x)), py = Math.max(74 * D, Math.min(ch - 40 * D, y)); wbPennant(g, px, py - 12 * D, k * .8, 1.4 * D); wmTag(g, name + (m === null ? '' : ` · ${m} m ${WM_DIR2[wmDir(bx - you.x, by - you.y)]}`), px, py, 12 * D, WM_RED, D); return; }
  if (WM.sel && WM.sel.n === name) WM.sel = null;   // tapped in the Nearby list: its own label says more
  const pulse = (GT * .7) % 1; g.strokeStyle = WM_RED; g.lineWidth = 2 * D; g.globalAlpha = 1 - pulse; g.beginPath(); g.arc(x, y, (6 + pulse * 18) * D, 0, 7); g.stroke(); g.globalAlpha = 1;
  wbPennant(g, x, y, k, 1.4 * D); wmTag(g, `${name} · ${wbWord(b)}`, x, y + 15 * D, 12 * D, WM_RED, D);
}
/* its row in the map's Nearby list, at any distance: a tap turns the sheet to it */
function wbNear(px, py) { const b = wbNow(); if (!b) return null; const [x, y] = WBS.at(b.path, b.d); return { kind: 'warband', n: wbName(b), x, y, d: Math.hypot(x - px, y - py), sub: 'raiders, against ' + WBS.townName(b.path.town) }; }
/* the minimap (game.js drawMini, the context centred on you and in tiles): a red mark, kept on the rim while it is off it but within a walk */
function wbMini(g, VP) {
  const b = wbNow(); if (!b) return; const [bx, by] = WBS.at(b.path, b.d); let dx = bx - VP.x, dy = by - VP.y; const d = Math.hypot(dx, dy); if (d > 350) return;
  if (d > 37) { dx *= 37 / d; dy *= 37 / d; } g.fillStyle = '#d0301c'; g.strokeStyle = '#1a0806'; g.lineWidth = .7; g.beginPath(); g.arc(dx, dy, 2.6, 0, 7); g.fill(); g.stroke();
}
Object.assign(window.__SF, { WBS, WBN, wbSpecies, wbOnNews, wbNow, wbWord });   // for the browser suites
