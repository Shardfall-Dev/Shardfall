/* Stables (UOR-5a, docs/design/STABLES.md): the classic animal trainer, offline. The rules are src/skills.js SK.STABLE (shared with
   the server, server/src/world/stables.ts):
     · every town's stablemaster keeps your tamed pets: Rolf Tanager at the King's Mews (Abeerdoom), Wat at the Bridle Yard (Mynoc),
       Dorn by the Skara stable, and two new ones added here at the end of the world's population so no older actor id moves:
       Bree Holloway in Vespar and Wystan Selwyn in Moonglen;
     · talk to one: the lesson panel (they teach Taming, Lore, Veterinary and Herding) carries the stable below the lessons. A pet of
       yours within SK.STABLE.reach of you goes in for SK.STABLE.fee gold (bank first, then backpack), up to SK.stableMaxOf(you);
     · any stablemaster gives any of your pets back (stables share one ledger); a pet kept past its paid week owes SK.stableDue, it
       needs a free follower slot (SK.PET_LIMIT) and comes out fed, beside you, following;
     · stabled pets are saved with the character (char.stabled: { id, type, name, hp, since, slots }); since is real time (Date.now),
       so a week in the stable is a real week whether or not you play. */
const STABLE_NEW = [   // [name, town, local x, local y]: Anniabreen's local frame (annWarp), snapped to the nearest standing spot
  ['Bree Holloway, stablemistress', 'vespar', 928.5, 538.4],
  ['Wystan Selwyn, stablemaster', 'moonglen', 1284.5, 697.4],
];
function stablePopulate(npc) {
  if (typeof annWarp !== 'function') return;
  for (const [name, town, lx, ly] of STABLE_NEW) {
    const [gx, gy] = annWarp(lx, ly), p = stableSpot(gx, gy); if (!p) continue;
    const e = npc('stable', name, p.x, p.y); e.town = town;
  }
}
function stableSpot(ox, oy) {   // nearest tile a townsperson can stand on, deterministic ring search
  for (let r = 0; r <= 6; r += .5) for (let k = 0, n = r ? Math.round(r * 8) : 1; k < n; k++) {
    const a = k / n * Math.PI * 2, x = Math.floor(ox + Math.cos(a) * r) + .5, y = Math.floor(oy + Math.sin(a) * r) + .5;
    if (x >= 0 && y >= 0 && x < W && y < H && canStand({ kind: 'npc' }, x, y)) return { x, y };
  }
  return null;
}
const isStablemaster = n => !!n && trainerRole(n) === 'stable';
/* the saved rows, cleaned: known kinds that can be tamed, at most the hard cap */
function stableRows() {
  const out = [], seen = new Set();
  for (const r of Array.isArray(P.stabled) ? P.stabled : []) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || seen.has(r.id) || !MON[r.type] || tameMin(r.type) === null) continue;
    seen.add(r.id); out.push({ id: r.id, type: r.type, name: typeof r.name === 'string' ? r.name.slice(0, 60) : 'your ' + MON[r.type].n, hp: Math.max(1, Math.min(SF.SK.petMaxHp(MON[r.type], r.q, r.gr), Math.ceil(+r.hp || MON[r.type].hp))), since: Number.isFinite(r.since) ? r.since : Date.now(), slots: r.slots || 1, ...rareHue(r), ...(r.bd === 1 ? { bd: 1 } : +r.bond > 0 ? { bond: +r.bond } : {}), ...(r.gr ? { gr: r.gr } : {}) });   // owner 12-19: its rare coat; SBX-14 bond and what it learned were dropped here before
    if (out.length >= SF.SK.STABLE.cap) break;
  }
  return (P.stabled = out);
}
const stableDays = since => Math.max(0, Math.floor((Date.now() - since) / SF.SK.STABLE.DAY));
/* the stable's part of a stablemaster's panel (game.js trainerPanel), offline from the save, online from the counter view */
function stableBlock(n) {
  if (!isStablemaster(n)) return '';
  const S = SF.SK.STABLE, on = typeof ONW !== 'undefined' && ONW, v = on ? (ONW.counter && ONW.counter.stable) : null;
  if (on && !v) return '';
  const max = on ? v.max : SF.SK.stableMaxOf(P), rows = on ? v.rows : stableRows().map(r => ({ id: r.id, type: r.type, name: r.name, days: stableDays(r.since), due: SF.SK.stableDue(r.since, Date.now(), r.type) }));
  const live = on ? v.pets : tamedPets().map(p => ({ p: aidOf(p), name: p.name, type: p.type, far: dist(p, P) > S.reach, loaded: !!(p.cont && p.cont.items.length) }));
  let h = `<div class="sec">Stables <span class="note">${rows.length} of ${max} kept</span></div><p class="note">${S.fee} gold keeps a pet for a real week; after that ${S.dayFee} gold a day (at most ${S.maxDue}) when you claim it. Fees come from your bank, then your backpack. Any stable gives your pets back.</p>`;
  for (const p of live) h += `<div class="row"><span class="nm">${esc(cap1(p.name))}${p.far ? ' <span class="note">too far</span>' : p.loaded ? ' <span class="note">unload it first</span>' : ''}</span>${btn('stablein', 'Stable · ' + SF.SK.stableFee(p.type) + ' g', { p: p.p }, p.far || p.loaded || rows.length >= max ? '' : 'ac')}</div>`;
  if (!live.length) h += '<p class="note">You have no tamed pets with you.</p>';
  for (const r of rows) h += `<div class="row"><span class="nm">${esc(cap1(r.name))} <span class="note">${r.days} day${r.days === 1 ? '' : 's'}${r.due ? ' · owes ' + r.due + ' g' : ''}</span></span>${btn('stableout', r.due ? 'Claim · ' + r.due + ' g' : 'Claim', { id: r.id }, 'ac')}${btn('stabledeed', 'Deed', { id: r.id })}</div>`;
  { const deeds = P.pack.items.filter(it => it.id === 'pet_deed');   // owner 12-19: pet deeds (src/skills.js SK.PET_DEED_LINES)
    if (rows.length || deeds.length) h += '<p class="note">A <b>Deed</b> turns a stabled pet into a pet deed you can trade, sell or give; whoever brings the deed to any stable claims the animal (it bonds again with its new owner).</p>';
    for (const it of deeds) h += `<div class="row">${typeof rowIcon === 'function' ? rowIcon(it) : ''}<span class="nm">${esc(SF.itemName(it))}</span>${btn('stabledeedout', 'Claim from deed', { u: it.uid }, 'ac')}</div>`; }
  return h + (typeof packBuyBlock === 'function' ? packBuyBlock(n) : '');   // UOR-5b: the animals for sale
}
function stableHere() {
  const n = P.talkTo; if (!n || P.ghost || !isStablemaster(n) || !npcAvail(n) || dist(n, P) > 4) { log('You are no longer at the stable.', '#ffb070'); return null; }
  return n;
}
function stableIn(d) {
  const n = stableHere(); if (!n) return; const S = SF.SK.STABLE, rows = stableRows();
  const p = ents.find(e => e.kind === 'pet' && !e.gone && e.type && aidOf(e) === d.p);
  const why = SF.SK.stableRefusal({ type: p && p.type, pet: !!p, summon: !!(p && p.summon), dead: !!(p && (p.dead || p.hp <= 0)), far: !!p && dist(p, P) > S.reach, loaded: !!(p && p.cont && p.cont.items.length), stabled: rows.length, max: SF.SK.stableMaxOf(P), funds: SF.SK.stableFunds(P) });
  if (why) { say(n, why); log(why, '#ffb070'); return renderPanel(); }
  const fee = SF.SK.stableFee(p.type); SF.SK.stablePay(P, fee);
  rows.push({ id: aidOf(p), type: p.type, ...rareHue(p), name: p.name, hp: Math.max(1, Math.ceil(p.hp)), since: Date.now(), slots: p.slots || 1, ...(p.bonded ? { bd: 1 } : { bond: Math.min(SF.SK.BOND.secs, Math.max(0, Math.round(GT - (p.bondAt ?? GT)))) }), ...(p.gr ? { gr: p.gr } : {}) });   // SBX-14: the bond goes with it (and SK.PET_GROW, what it has learned)
  questEvent({ type: 'stable', op: 'in' });   // Stage 7: A Stall for a Friend
  if (P.sel === p) P.sel = null; rmEnt(p); if (WS && p.actorId) WS.ids.release(p.actorId);   // free its id so it comes back under it (ids are never handed out twice: seq only climbs)
  const line = SF.SK.STABLE_LINES.inn(p.name.replace(/^your /, '')); say(n, line); log(line, '#e8d8b0');
  try { snd('loot.coin'); } catch (x) { } simEmit('PetStabled', { actor: aidOf(P), pet: rows[rows.length - 1].id, type: p.type, fee, at: aidOf(n) });
  save(); renderPanel();
}
function stableOut(d) {
  const n = stableHere(); if (!n) return; const rows = stableRows(), i = rows.findIndex(r => r.id === d.id);
  if (i < 0) { say(n, SF.SK.STABLE_LINES.none); return renderPanel(); }
  const r = rows[i], md = MON[r.type];
  if (SF.SK.slotRefusal(petCount(), r.type)) { say(n, SF.SK.STABLE_LINES.full); log(SF.SK.STABLE_LINES.full, '#ffb070'); return; }
  const due = SF.SK.stableDue(r.since, Date.now(), r.type);
  if (!SF.SK.stablePay(P, due).ok) { const l = SF.SK.STABLE_LINES.owe(due); say(n, l); log(l, '#ffb070'); return; }
  const at = petFreeSpot(P.x + .8, P.y + .8, r.type) || { x: P.x, y: P.y };
  rows.splice(i, 1); questEvent({ type: 'stable', op: 'out' });
  const gr = SF.SK.growClean(r.gr, SF.SK.petBase(md, r.q)), mx = SF.SK.petMaxHp(md, r.q, gr);   // what it has learned (SK.PET_GROW), on its grade (SK.PET_QUALITY)
  const pet = addEnt({ kind: 'pet', type: r.type, ...rareHue(r), name: r.name, x: at.x, y: at.y, hp: Math.min(r.hp, mx), max: mx, ...(gr ? { gr } : {}), state: '', home: { x: at.x, y: at.y }, sect: 0, ward: 0, order: 'follow', slots: r.slots || 1, target: null, loyal: SF.SK.LOYALTY.max, fedAt: GT, bondAt: GT - (+r.bond > 0 ? Math.min(+r.bond, SF.SK.BOND.secs) : 0), bonded: r.bd === 1, savedAid: r.id, owner: P.charId || null });
  if (typeof stableBeastOut === 'function') stableBeastOut(pet, r);   // a pack animal's pack (src/packbeasts.js)
  const line = SF.SK.STABLE_LINES.out(r.name.replace(/^your /, '')); say(n, line); log(line + (due ? ` (${due} gold for its keep)` : ''), '#e8d8b0');
  try { snd(due ? 'loot.coin' : 'ui.open'); } catch (x) { } simEmit('PetClaimed', { actor: aidOf(P), pet: r.id, type: r.type, fee: due, at: aidOf(n) });
  save(); renderPanel();
}
/* owner 12-19: a pet deed (src/skills.js SK.petDeedItem; online World.stableCounter 'petdeed' / 'petclaim') */
function stableDeed(d) {
  const n = stableHere(); if (!n) return; const rows = stableRows(), i = rows.findIndex(r => r.id === d.id), DL = SF.SK.PET_DEED_LINES;
  if (i < 0) { say(n, DL.none); return renderPanel(); }
  const r = rows[i], due = SF.SK.stableDue(r.since, Date.now(), r.type), it = SF.SK.petDeedItem(r, SF_RAREHUES.name(SF_RAREHUES.clean(r.type, r.hue), MON[r.type].n)), cap = SF.EQ.capFor(P);
  if (P.pack.items.length >= cap.slots || SF.containerKg(P.pack) + SF.itemKg(it) > cap.kg + 1e-9) { say(n, DL.room); log(DL.room, '#ffb070'); return; }
  if (!SF.SK.stablePay(P, due).ok) { const l = SF.SK.STABLE_LINES.owe(due); say(n, l); log(l, '#ffb070'); return; }
  SF.addItem(P.pack, it, cap); rows.splice(i, 1);
  const line = DL.made(it.pet.n); say(n, line); log(line + (due ? ` (${due} gold for its keep)` : ''), '#e8d8b0');
  try { snd('ui.open'); } catch (x) { } simEmit('PetDeeded', { actor: aidOf(P), pet: r.id, type: r.type, fee: due, at: aidOf(n) });
  save(); renderPanel();
}
function stableDeedOut(d) {
  const n = stableHere(); if (!n) return; const DL = SF.SK.PET_DEED_LINES, it = P.pack.items.find(o => o.uid === d.u && o.id === 'pet_deed');
  const r = it ? SF.SK.petDeedPet(it, t => !!MON[t] && tameMin(t) !== null) : null; if (!r) { say(n, DL.bad); log(DL.bad, '#ffb070'); return; }
  if (SF.SK.slotRefusal(petCount(), r.type)) { say(n, SF.SK.STABLE_LINES.full); log(SF.SK.STABLE_LINES.full, '#ffb070'); return; }
  const md = MON[r.type], gr = SF.SK.growClean(r.gr, SF.SK.petBase(md, r.q)), mx = SF.SK.petMaxHp(md, r.q, gr), at = petFreeSpot(P.x + .8, P.y + .8, r.type) || { x: P.x, y: P.y };
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++;
  const pet = addEnt({ kind: 'pet', type: r.type, ...rareHue(r), name: petNameOf(r.type, r.hue), x: at.x, y: at.y, hp: Math.min(r.hp, mx), max: mx, ...(gr ? { gr } : {}), state: '', home: { x: at.x, y: at.y }, sect: 0, ward: 0, order: 'follow', slots: SF.SK.petSlots ? SF.SK.petSlots(r.type) : 1, target: null, loyal: SF.SK.LOYALTY.max, fedAt: GT, bondAt: GT, bonded: false, owner: P.charId || null });
  if (typeof stableBeastOut === 'function') stableBeastOut(pet, r);
  const line = DL.out(r.n); say(n, line); log(line, '#e8d8b0');
  try { snd('ui.open'); } catch (x) { } simEmit('PetClaimed', { actor: aidOf(P), pet: aidOf(pet), type: r.type, fee: 0, at: aidOf(n), deed: 1 });
  save(); renderPanel();
}
Object.assign(ACT, { stablein: stableIn, stableout: stableOut, stabledeed: stableDeed, stabledeedout: stableDeedOut });
Object.assign(window.__SF, { STABLE_NEW, stableRows, stableIn, stableOut, stableDeed, stableDeedOut, stableBlock, stableDev: { addEnt, aidOf, ACT, MON, openPanel, tamedPets } });
