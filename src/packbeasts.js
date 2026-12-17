/* Pack animals (UOR-5b, docs/design/STABLES.md), offline. The rules are src/skills.js SK.PACK_BEASTS (shared with the server):
     · any stablemaster sells a pack horse and a pack mule (gold from the backpack), tame and following, if you have a follower place;
     · tap your pack animal, Pack: its own pack opens; load from your backpack and take back within SK.PACK_REACH. It carries
       SK.packKg(type) kg;
     · a pack animal that dies, goes wild or is dismissed drops its pack on the ground where it stood (a pile anyone may take from:
       full loot); a loaded one is not stabled;
     · the pack is saved with the pet (save pets[].pack), so it comes back with it.
   Art: the horse's own sheet (bestiary v1.3.0), drawn through BALIAS; the mule smaller and in a dun coat where the sheet has a
   colour mask. No new art. */
const PACK_ART = { pack_horse: { scale: 1.05, paint: '#5a4330' }, pack_mule: { scale: .85, paint: '#8a7a66' } };
/* the two species, made from the horse once the bestiary has added it (called after b2Species in ecology.js) */
function packSpecies() {
  const h = MON.horse; if (!h || MON.pack_horse) return;
  for (const id in SF.SK.PACK_BEASTS) {
    const B = SF.SK.PACK_BEASTS[id], A = PACK_ART[id];
    MON[id] = Object.assign({}, h, { n: B.n, hp: Math.round(h.hp * (id === 'pack_horse' ? 1.2 : 1)), size: (h.size || 1) * A.scale, artScale: (h.artScale || 1) * A.scale, h: Math.round((h.h || 100) * A.scale), pack: { wt: B.wt }, art: 'horse' });
    delete MON[id].loot;
    if (ECO.horse) ECO[id] = Object.assign({}, ECO.horse, { art: 'the horse sheet (bestiary v1.3.0); bought tame from a stablemaster, never wild' });
    if (SPECIES_CLASS.horse) SPECIES_CLASS[id] = SPECIES_CLASS.horse;
    if (CRE.horse) CRE[id] = CRE.horse;
  }
  packArt();
}
function packArt() {
  for (const id in PACK_ART) {
    if (BALIAS[id]) continue; BALIAS[id] = 'horse';
    const vs = BESTIARY.mask && BESTIARY.mask.horse && BMOB.horse ? [{ id: 'natural' }, { id, primary: PACK_ART[id].paint }] : undefined;
    if (BMOB.horse) BMOB[id] = Object.assign({}, BMOB.horse, { id, name: MON[id].n, variants: vs }); MON[id].bsVari = vs ? 1 : 0;
  }
}
const isPackBeast = e => !!(e && e.type && MON[e.type] && MON[e.type].pack);
const packOf = e => e.cont || (e.cont = e.online ? { kind: 'beast', items: [] } : SF.newContainer('beast', aidOf(e)));
const packCap = e => ({ slots: Infinity, kg: SF.SK.packKg(e.type) });
/* the stablemaster's animals for sale (below the stable in his panel) */
function packBuyBlock(n) {
  if (!isStablemaster(n)) return '';
  const on = typeof ONW !== 'undefined' && ONW; if (on && !(ONW.counter && ONW.counter.stable && ONW.counter.stable.sells && ONW.counter.stable.sells.length)) return '';
  let h = '<div class="sec">Pack animals</div><p class="note">Tame and ready: it follows you and carries a pack of its own. Tap it and press Pack to load or unload. If it dies, its pack lies where it fell for anyone to take.</p>';
  for (const id in SF.SK.PACK_BEASTS) { const B = SF.SK.PACK_BEASTS[id]; h += `<div class="row"><span class="nm">${esc(cap1(B.n))} <span class="note">carries ${B.wt} wt</span></span>${btn('packbuy', 'Buy · ' + B.price + ' g', { t: id }, 'ac')}</div>`; }
  const sells = on ? ONW.counter.stable.sells.map(o => o.t) : Object.keys(SF.SK.MOUNTS || {});   // UOR-5c: the riding horse (src/mounts.js)
  const rides = Object.keys(SF.SK.MOUNTS || {}).filter(id => sells.includes(id) && MON[id]);
  if (rides.length) { h += '<div class="sec">Riding horses</div><p class="note">Tame and saddled. Tap it and press Ride (R): a mounted walk is a run, and a gallop is faster still. A heavy blow may throw you.</p>';
    for (const id of rides) { const B = SF.SK.MOUNTS[id]; h += `<div class="row"><span class="nm">${esc(cap1(B.n))}</span>${btn('packbuy', 'Buy · ' + B.price + ' g', { t: id }, 'ac')}</div>`; } }
  return h;
}
function packBuy(d) {   // offline (online: src/online.js owCounterAct 'packbuy')
  const n = stableHere(); if (!n) return; if (SF.SK.MOUNTS && SF.SK.MOUNTS[d.t]) return rideBuy(n, d.t);   // UOR-5c: a riding horse (src/mounts.js)
  const B = SF.SK.PACK_BEASTS[d.t];
  const why = SF.SK.packBuyRefusal({ type: d.t, pets: petCount(), gold: SF.count(P.pack, 'gold') });
  if (why) { say(n, why); log(why, '#ffb070'); return; }
  SF.removeQty(P.pack, 'gold', B.price);
  const md = MON[d.t], at = petFreeSpot(P.x + .8, P.y + .8, d.t) || { x: P.x, y: P.y };
  const pet = addEnt({ kind: 'pet', type: d.t, name: 'your ' + B.n, x: at.x, y: at.y, hp: md.hp, max: md.hp, state: '', home: { x: at.x, y: at.y }, sect: 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: SF.SK.LOYALTY.max, fedAt: GT, owner: P.charId || null });
  packOf(pet); const line = SF.SK.STABLE_LINES.sold(B.n); say(n, line); log(line, '#e8d8b0');
  try { snd('loot.coin'); } catch (x) { } simEmit('ItemTransferred', { actor: aidOf(P), what: d.t, gold: B.price, from: aidOf(n) });
  save(); renderPanel();
}
/* a claimed pack animal comes out of the stable with an empty pack (src/stables.js; a loaded one never goes in) */
function stableBeastOut(pet) { if (isPackBeast(pet)) packOf(pet); }
/* its pack falls where it stands: a pile anyone may take from (full loot) */
function packDrop(e, why) {
  if (!e || !e.cont || !e.cont.items.length) { if (e) e.cont = null; return null; }
  const cont = SF.newContainer('pile'); cont.items = e.cont.items; e.cont = null;
  const c = addEnt({ kind: 'corpse', pile: true, name: (MON[e.type] ? MON[e.type].n : 'pack animal') + '’s pack', x: e.x, y: e.y, cont, expires: GT + 600 });
  if (why) log(why, '#ffb070');
  return c;
}
/* ---- the pack window ---- */
let PACKUI = null;
function packOpen() {
  const e = P.sel; if (!e || e.kind !== 'pet' || e.gone || !isPackBeast(e) || (e.owner && P.charId && e.owner !== P.charId)) return log('Tap one of your pack animals first.', '#ffb070');
  if (!inReach(e, SF.SK.PACK_REACH)) return; PACKUI = e; packOf(e); openPanel('beastpack');
}
function packPanel() {
  const e = PACKUI; if (!e || e.gone || e.kind !== 'pet') { PACKUI = null; return null; }
  const c = packOf(e), kg = SF.containerKg(c), cap = SF.SK.packKg(e.type), far = dist(e, P) > SF.SK.PACK_REACH + .3, wt = v => (v * SF.WU).toFixed(1);
  let h = `<div class="note">${wt(kg)} of ${wt(cap)} wt · you carry ${carriedText()}</div>`;
  if (far) h += '<p class="note" style="color:#ffb070">Out of reach: move within ' + SF.SK.PACK_REACH + ' m.</p>';
  /* QA v0.311 P1: Take / Load a part (what fits, by default) as well as the whole stack, so a merged load comes off in trips */
  const row = (it, act, verb, fit, label) => `<div class="row">${rowIcon(it)}<span class="nm">${esc(SF.itemName(it))}${it.qty > 1 ? ' ×' + it.qty : ''}</span><span class="v">${wt(SF.itemKg(it))} wt</span>${far ? '' : (partField(act, it, fit, label) ? partField(act, it, fit, label) + btn(act, verb, { u: it.uid, part: 1 }) + btn(act, verb + ' all', { u: it.uid }) : btn(act, verb, { u: it.uid }))}</div>`;
  h += '<div class="sec">In its pack</div>' + (c.items.map(it => row(it, 'beasttake', 'Take', SF.fitQty(P.pack, it, SF.EQ.capFor(P)), 'How many to take')).join('') || '<p class="note">Empty.</p>');
  const mine = P.pack.items.filter(it => !SF.SK.packLoadRefusal(it, null));
  h += '<div class="sec">Your backpack</div>' + (mine.map(it => row(it, 'beastput', 'Load', SF.fitQty(c, it, packCap(e)), 'How many to load')).join('') || '<p class="note">Nothing to load.</p>');
  return [cap1(e.name) + '’s pack', h];
}
function packMove(d, load) {
  const e = PACKUI; if (!e || e.gone || !isPackBeast(e)) { closePanel(); return; }
  if (!inReach(e, SF.SK.PACK_REACH + .3)) return renderPanel();
  const c = packOf(e), u = +d.u, it = (load ? P.pack : c).items.find(i => i.uid === u); if (!it) { log('That item is gone.', '#ffb070'); return renderPanel(); }
  const q = partQty(load ? 'beastput' : 'beasttake', it, d); if (q === null) return renderPanel();
  if (load) { const no = SF.SK.packLoadRefusal(it, c.items); if (no) { log(no, '#ffb070'); return renderPanel(); } }
  const r = load ? SF.transfer(P.pack, c, u, q, { cap: packCap(e) }) : SF.transfer(c, P.pack, u, q, { cap: cap() });
  if (!r.ok) log(cap1(load ? r.reason.replace('to carry', 'for it to carry') : r.reason) + '.', '#ffb070'); else { try { snd('ui.page'); } catch (x) { } save(); }
  renderPanel();
}
Object.assign(PANELS, { beastpack: packPanel });
Object.assign(ACT, { packbuy: packBuy, beastopen: packOpen, beasttake: d => packMove(d, false), beastput: d => packMove(d, true) });
Object.assign(window.__SF, { PACK_ART, packSpecies, packDrop, packOpen, packBuy, packMove, isPackBeast });
