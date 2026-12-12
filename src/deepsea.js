/* ---------- deep-sea fishing (UOR-6d, docs/design/WEATHER_AND_DEEP_SEA.md) ----------
   The offline game's side of shared/deepsea.js (SF_DEEPSEA); online the server decides every cast (server/src/world/gather.ts,
   world.ts deepCatch) and this file only tells the player (dsOnlineNews).
     · A cast into deep water (no land within 4 tiles) is Deep-sea fishing: the third grade's difficulty, its own catch (game.js
       finishGather → dsCatch): deep-sea fish, the crownscale, bottled letters, and from Fishing 50 the serpent that takes the line.
     · A bottled letter (sosnote) names a wreck; Read pins it on your map. Fish deep water within 6 tiles of it and the wreck's chest
       may come up: a locked treasure chest of the letter's level on the ground beside you (the treasure map system's chest: its
       trap, its loot, kept through a reload by treasureSave), and from level 3 a serpent rises with it. The letter is spent.
     · A storm where you fish (src/weather.js) makes the serpent twice as likely and washes up more letters. */
const dsDeep = (x, y) => !levelAt(Math.floor(x), Math.floor(y)) && SF_DEEPSEA.deep(tAt, T.WA, x, y);
const dsInPocket = (x, y) => SF_DEEPSEA.nearPocket(LEVELS.map(L => [L.x0, L.y0, LV]), x, y);
/* where a new letter's wreck lies (deep water within reach of ground an angler may stand on, outside town ground and the pockets' sea) */
const dsSpot = seed => SF_DEEPSEA.wreckSpot(seed, { W, H, tileAt: tAt, water: T.WA, stand: (x, y) => navStatic(x, y) && !protAt(x + .5, y + .5), bad: dsInPocket });
/* a land tile beside the angler where a chest or a serpent can come ashore (not a stair, a chest or water), nearest first */
function dsShore(r0, r1) {
  const px = Math.floor(P.x), py = Math.floor(P.y);
  for (let r = r0; r <= r1; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = px + dx, y = py + dy, t = tAt(x, y);
    if (t === T.WA || t === T.SD || t === T.SU || t === T.CH || CHESTS.has(y * W + x) || !navStatic(x, y)) continue; return { x, y };
  }
  return null;
}
/* game.js finishGather: a good cast into deep water */
function dsCatch(n) {
  const s = sv('fishing'), w = typeof wxAt === 'function' ? wxAt(P.x, P.y) : null, town = protAt(P.x, P.y), letter = SF_DEEPSEA.letterIn(P.pack.items, n.x, n.y);
  const c = SF_DEEPSEA.roll(R, { skill: s, storm: SF_WEATHER.stormy(w), town, near: !!letter });
  if (c.k === 'wreck') { if (dsWreck(letter)) return; c.k = 'fish'; c.id = SF_DEEPSEA.fishOf(s, R); }
  if (c.k === 'serpent') { dsSerpent(); return; }
  if (c.k === 'bottle') { const f = SF_DEEPSEA.newLetter(c.level, R, dsSpot); if (f) { give('sosnote', 1, f); log(SF_DEEPSEA.LINES.bottle + ' Read it in your backpack.', '#ffe08a'); snd('fish.catch', { key: 'P' }); return; } c.k = 'fish'; c.id = SF_DEEPSEA.fishOf(s, R); }
  give(c.id, 1); simEmit('ResourceGathered', { actor: aidOf(P), skill: 'fishing', item: c.id, qty: 1, x: n.x, y: n.y });
  log(c.k === 'rare' ? SF_DEEPSEA.LINES.rare : SF_DEEPSEA.LINES.fish(SF.ITEMS[c.id].n.toLowerCase()) + ' (deep water)', c.k === 'rare' ? '#ffe08a' : undefined);
  questEvent({ type: 'harvest', skill: 'fishing', mat: null, qty: 1 }); snd('fish.catch', { key: 'P' });
}
/* the serpent takes the line: it comes ashore beside the angler and goes for them (never on town ground) */
function dsSerpent() {
  if (protAt(P.x, P.y)) return log(SF_DEEPSEA.LINES.serpentTown, '#a8c4e0');
  const at = dsShore(1, 4); if (!at) return log(SF_DEEPSEA.LINES.serpentTown, '#a8c4e0');
  const m = spawnMon(SF_DEEPSEA.SERPENT.type, at.x + .5 - P.x, at.y + .5 - P.y); if (!m) return;
  m.target = P; m.state = 'chase'; m.seaborn = true; log(SF_DEEPSEA.LINES.serpent, '#ff8a6a'); sndAt('gather.mine', { x: at.x + .5, y: at.y + .5 });
}
/* the wreck's chest comes ashore: a dug-treasure chest of the letter's level beside the angler; the letter is spent */
function dsWreck(letter) {
  const at = dsShore(0, 2); if (!at) { log(SF_DEEPSEA.LINES.wreckLost, '#ffb070'); return true; }
  const lvl = SF_DEEPSEA.levelOf(letter), i = P.pack.items.indexOf(letter); if (i < 0) return false;
  if (letter.qty > 1) letter.qty--; else P.pack.items.splice(i, 1); P.pack.ver++;
  if (P.cx && P.cx.pins) P.cx.pins = P.cx.pins.filter(p => p.k !== 'sos:' + letter.seed);
  const under = tAt(at.x, at.y); tSet(at.x, at.y, T.CH);
  CHESTS.set(at.y * W + at.x, { x: at.x, y: at.y, tier: lvl >= 3 ? 2 : 1, open: false, refill: 0, treasure: lvl, under, trap: TMAP_TRAP[lvl], trapSeen: false });
  log(SF_DEEPSEA.LINES.wreck, '#ffe08a'); snd('fish.catch', { key: 'P' });
  if (lvl >= 3 && !protAt(P.x, P.y)) dsSerpent();
  return true;
}
/* Read: what the letter says, and its wreck pinned on the map (the same online: the spot is on the item) */
function dsRead(it) {
  if (!it || it.id !== 'sosnote') return;
  if (!Number.isInteger(it.tx)) return log('The ink has run. Nothing can be read.', '#a8a8a8');
  log('The letter reads: “' + SF_DEEPSEA.letterText(it) + '”', '#e8d8b0');
  P.cx = P.cx || {}; P.cx.pins = P.cx.pins || []; const k = 'sos:' + it.seed;
  if (!P.cx.pins.some(p => p.k === k)) P.cx.pins.push({ k, n: `Wreck (level ${SF_DEEPSEA.levelOf(it)})`, x: it.tx, y: it.ty });
  log(`The wreck is pinned on your map. Fish the deep water within ${SF_DEEPSEA.WRECK_R} paces of it.`, '#ffe08a');
}
ACT.dsread = d => { const it = P.pack.items.find(i => i.uid === +d.u); dsRead(it); };
/* online: the server's word on a deep cast (gather { k: 'stroke', deep: { k, id?, level? } }) */
function dsOnlineNews(p) {
  const d = p.deep, L = SF_DEEPSEA.LINES;
  if (d.k === 'bottle') log(L.bottle + ' Read it in your backpack.', '#ffe08a');
  else if (d.k === 'rare') log(L.rare, '#ffe08a');
  else if (d.k === 'serpent') log(L.serpent, '#ff8a6a');
  else if (d.k === 'calm') log(L.serpentTown, '#a8c4e0');
  else if (d.k === 'wreck') { log(L.wreck, '#ffe08a'); if (d.seed !== undefined && P.cx && P.cx.pins) P.cx.pins = P.cx.pins.filter(q => q.k !== 'sos:' + d.seed); }
  else if (d.k === 'lost') log(L.wreckLost, '#ffb070');
  else log(L.fish(SF.ITEMS[d.id] ? SF.ITEMS[d.id].n.toLowerCase() : 'fish') + ' (deep water)');
  if (d.k !== 'serpent' && d.k !== 'calm' && d.k !== 'lost') try { snd('fish.catch', { key: 'P' }); } catch (e) { }
}
window.__DS = { dsDeep, dsSpot, dsCatch, dsShore, dsRead, dsWreck, dsSerpent };
