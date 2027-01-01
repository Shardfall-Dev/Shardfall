/* ================= PLAYER SHIPS (UOR-6, step 1: offline) =================
   The rules are shared/ships.js (SF_SHIPS); this file is the offline game's side: the deeds Bram Keelson sells at Kingsway
   Shipwrights in Abeerdoom, placing a ship from its deed on open water beside a pier or the shore, the tillerman who obeys the
   key holder's orders said aloud (or tapped on the helm bar), the two planks (board, leave, lock with the key), the hold, the
   ship carrying everyone aboard, wear and sinking, dry-docking back into a deed, and the ships in the save (P.cx.ships).
   Design: docs/design/SHIPS.md. Online (step 2, docs/server/SHIPS.md) the server owns every ship: the same panels, helm bar and
   drawing run on the server's ships (SHIPV.list mirrors the ships in view, each a remains with `ship`), and every button becomes
   a ship, item or counter command (the "online" section at the end of this file).
   Hooks in other files (each one line): game.js canStand (shipStand), render (shipsDraw), worldTick (shipsTick), interact
   (shipInteract), tapWorld (shipTap), chatSay (shipHeard), item actions (shipItemActions), saveData (shipsSave, shipsScan),
   boot (shipsLoad); abeerdoom.js abTalk (shipwrightTalk). */
var SHIPV = { list: [], sea: null, open: null, bar: '', barAt: 0, wearAt: 0 };   // var: game.js reaches these hooks before this file runs
const SHX = SF_SHIPS;
for (const d of SHX.ITEMS()) { SF.ITEMS[d.id] = { id: d.id, n: d.n, kg: d.kg, cat: 'deed', trade: true, nosell: true, shipKind: d.shipKind }; SF.PRICES[d.id] = d.price; }   // a deed is sold back only to a shipwright

/* the sea the game's ships sail: deep water inside the map, never near the sealed pockets (dungeon levels, upper storeys) */
function shipSea() {
  if (SHIPV.sea) return SHIPV.sea;
  const pockets = LEVELS.map(L => [L.x0, L.y0, L.x0 + LV, L.y0 + LV]); if (typeof STOREY_SEA !== 'undefined') pockets.push([STOREY_SEA.x0, STOREY_SEA.y0, STOREY_SEA.x1, STOREY_SEA.y1]);
  const open = SHX.openSea(W, H, (x, y) => tAt(x, y) === T.WA && !VOID[y * W + x]);   // sea and harbour water only, never a moat or a town river
  return SHIPV.sea = { W, H, water: (x, y) => open[y * W + x] === 1, pockets };
}
const shipById = id => SHIPV.list.find(s => s.id === id) || null;
const shipOf = e => e && e.ship ? shipById(e.ship) : null;
const shipKey = (s, who) => { const items = ((who || P).pack || { items: [] }).items; if (!s) return false;
  if (s.online) return !!s.keyTag && items.some(i => i && i.id === SF_LOCKS.KEY && i.keyId && SHX.keyTag(i.keyId) === s.keyTag);   // online the server shows only a tag of her key id
  return !!(s.keyId && SF_LOCKS.keyIn(items, { keyId: s.keyId })); };
const shipLand = (x, y) => canStand({ kind: 'pc' }, x, y);   // standable ground for someone not aboard
const shipRect = s => SHX.rect(s.kind, s.x, s.y, s.f);
const shipCond = s => s.online ? String(s.cond || '') : SHX.condition(s, GT);   // online the server says how worn she is
const shipNearPlank = (s, x, y) => { let best = null; for (let i = 0; i < 2; i++) { const p = SHX.plankAt(s, i), d = Math.hypot(p[0] - x, p[1] - y); if (!best || d < best.d) best = { i, x: p[0], y: p[1], d }; } return best; };

/* canStand (game.js): null when no ship is involved; a deck is ground only for those aboard, a hull is solid to everyone else,
   and someone aboard cannot walk off the rails (the plank is the way off) */
function shipStand(e, x, y) {
  if (ONW) return null;
  for (const s of SHIPV.list) if (SHX.inRect(shipRect(s), x, y)) return e.ship === s.id ? SHX.deckOk(s, x, y) : false;
  return e.ship ? false : null;
}

/* ---- the shipwright ---- */
function shipwrightTalk(n) {
  if (ONW) { say(n, 'Step up to my counter, friend: deeds for sloops and caravels.'); return true; }   // online the counter is the server's (owOpenCounter)
  P.talkTo = n; uiOpen('shipwright'); return true;
}
function shipwrightPanel() {
  if (ONW) return shipOnWrightPanel();
  const n = P.talkTo; if (!npcAvail(n) || dist(n, P) > 4) return null;
  const gold = SF.count(P.pack, 'gold'), bank = SF.count(P.bank, 'gold');
  let h = `<p class="note">“A hull of Kingswood oak, pitched in Vespar. Place her from the deed on open water beside a pier or the shore. You get two keys: one in your pack, one at the bank. Use her or lose her: a ship left idle ${SHX.DECAY_DAYS} days sinks.”</p><div class="note">${gold} gold in your pack · ${bank} in the bank</div>`;
  for (const [id, k] of Object.entries(SHX.KINDS)) h += `<div class="row"><span class="nm">${esc(k.n)} deed<br><span class="note">${k.L} × ${k.B} paces · hold ${k.hold.slots} stacks, ${k.hold.kg * SF.WU} wt</span></span><span class="v">${k.price} g</span>${btn('shipbuy', 'Buy', { k: id })}</div>`;
  const deeds = P.pack.items.filter(it => SHX.kindOfDeed(it.id));
  if (deeds.length) h += '<p class="note">Deeds you carry (bought back for ' + Math.round(SHX.BUY_BACK * 100) + ' %):</p>' + deeds.map(it => { const k = SHX.kind(SHX.kindOfDeed(it.id)); return `<div class="row"><span class="nm">${esc(SF.itemName(it))}</span><span class="v">${Math.floor(k.price * SHX.BUY_BACK)} g</span>${btn('shipsell', 'Sell', { u: it.uid })}</div>`; }).join('');
  return ['Kingsway Shipwrights', h];
}
/* pay from the pack first, then the bank; both or neither */
function shipPay(price) {
  const inPack = SF.count(P.pack, 'gold'), inBank = SF.count(P.bank, 'gold'); if (inPack + inBank < price) return false;
  const a = Math.min(inPack, price); SF.removeQty(P.pack, 'gold', a); if (price - a) SF.removeQty(P.bank, 'gold', price - a); return true;
}
function shipBuy(id) {
  if (ONW) { if (SHX.kind(id)) owCounterAct('buy', { id: SHX.deedId(id) }); return; }
  const n = P.talkTo, k = SHX.kind(id); if (!k || !npcAvail(n) || dist(n, P) > 4 || n.role !== 'shipwright') return;
  if (!shipPay(k.price)) return log(`A ${k.n.toLowerCase()} deed costs ${k.price} gold (pack and bank together).`, '#ffb070');
  const deed = SF.newItem(SHX.deedId(id), 1); SF.addItem(P.pack, deed);   // one stone: always taken (the coins it cost weighed more)
  say(n, 'May she sail true. Mind the shoals.'); log(`You buy a ${k.n.toLowerCase()} deed for ${k.price} gold.`, '#ffe08a'); snd('loot.coin'); save(); renderPanel();
}
function shipSell(u) {
  if (ONW) return owCounterAct('sell', { u });
  const n = P.talkTo, it = findU(P.pack, u), kid = it && SHX.kindOfDeed(it.id); if (!kid || !npcAvail(n) || dist(n, P) > 4 || n.role !== 'shipwright') return;
  const g = Math.floor(SHX.kind(kid).price * SHX.BUY_BACK), heavy = SF.EQ.payRefused(P, it, 1, g); if (heavy) return log(heavy, '#ffb070');   /* QA 12-17 F3 ('refuse' policy only) */
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++; const paid = SF.EQ.payGold(P, g);   /* never past the carrying limit: the overflow goes to the bank */
  log(`Bram buys the deed back for ${g} gold.`, '#ffe08a'); if (paid.bank) log(SF.EQ.payNote(paid), '#ffe08a'); snd('loot.coin'); save(); renderPanel();
}

/* ---- placing a ship from its deed ---- */
function shipItemActions(it) { return SHX.kindOfDeed(it.id) ? btn('ship', 'Place', { c: 'place', u: it.uid }) : ''; }
function shipAim(u) {
  const it = findU(P.pack, u); if (!it || !SHX.kindOfDeed(it.id)) return;
  if (P.dead || P.ghost) return log('The dead cannot launch a ship.', '#ffb070');
  if (P.ship) return log('Go ashore to launch a ship.', '#ffb070');
  if (!ONW && SHIPV.list.filter(s => s.owner === P.charId).length >= SHX.MAX_SHIPS) return log('You already own a ship. Dry-dock her before you launch another.', '#ffb070');
  closePanel(); if (typeof closeCharacter === 'function') try { closeCharacter(); } catch (e) { }
  AIM = { kind: 'ship', r: 1.6, range: SHX.PLACE_REACH, ok: true, pt: null, fn: pt => { AIM = null; shipPlace(u, pt); } };
  log('Tap open water beside the pier or shore where she should lie (Escape cancels).', '#9fd0ff');
}
function shipPlace(u, pt) {
  if (ONW) return shipOnPlace(u, pt);
  const it = findU(P.pack, u), kid = it && SHX.kindOfDeed(it.id); if (!kid || ONW || P.ship || P.dead || P.ghost) return;
  if (SHIPV.list.filter(s => s.owner === P.charId).length >= SHX.MAX_SHIPS) return log('You already own a ship.', '#ffb070');
  const r = SHX.place(shipSea(), kid, pt.x, pt.y, P, shipLand, SHIPV.list); if (!r.ok) return log(r.reason, '#ffb070');
  const k = SHX.kind(kid), keyId = SF_LOCKS.newKeyId(R), lbl = k.n.toLowerCase();
  const s = { id: 's' + Date.now().toString(36) + Math.floor(R() * 1e6).toString(36), kind: kid, x: r.x, y: r.y, f: r.f, anchor: true, planks: [false, false], locked: true, keyId,
    name: (P.name + '\'s ' + lbl).slice(0, 40), owner: P.charId || null, used: GT, hold: SF.newContainer('hold'), cmd: null };
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++;
  SF.addItem(P.pack, SF.newItem(SF_LOCKS.KEY, 1, SF_LOCKS.keyFields({ keyId }, lbl))); SF.addItem(P.bank, SF.newItem(SF_LOCKS.KEY, 1, SF_LOCKS.keyFields({ keyId }, lbl)));
  SHIPV.list.push(s); tillerSay(s, 'Ready when you are, captain.');
  log(`${s.name} rides at anchor, facing ${SHX.FACE_N[s.f]}. One key is in your pack and one at the bank. Interact by her plank to board.`, '#ffe08a'); snd('ui.page'); save();
}

/* ---- boarding and leaving ---- */
function shipNear(reach) {   // the ship whose plank is nearest to you, within reach (aboard: your own ship)
  const mine = shipOf(P); if (mine) return mine; let best = null, bd = reach;
  for (const s of SHIPV.list) { const p = shipNearPlank(s, P.x, P.y); if (p.d <= bd) { bd = p.d; best = s; } } return best;
}
/* open the nearest plank if it may be opened by you (unlocked, or you hold the key, which unlocks the ship); '' or the reason */
function shipOpenPlank(s, i) {
  if (s.planks[i]) return '';
  if (s.locked && !shipKey(s)) return 'The plank is locked.';
  if (s.locked) s.locked = false; s.planks[i] = true; sndAt('door.wood.open', { x: s.x, y: s.y }); return '';
}
function shipBoard(s) {
  if (P.mount) return log(SF.SK.RIDE_LINES.board, '#ffb070');   // UOR-5c: never ride onto a deck (the server refuses it too)
  if (ONW) return shipOnSend('board', s);
  if (!s || P.ship || P.dead) return; const p = shipNearPlank(s, P.x, P.y); if (p.d > SHX.BOARD_REACH) return log('Walk up to her plank.', '#ffb070');
  const why = shipOpenPlank(s, p.i); if (why) return log(why, '#ffb070');
  const followers = typeof stairFollowers === 'function' && !P.ghost ? stairFollowers() : [], taken = [];
  const at = SHX.boardSpot(s, P.x, P.y, taken); if (!at) return log('There is no room on deck.', '#ffb070');
  shipPut(P, s, at); taken.push(at);
  for (const pet of followers) { const q = SHX.boardSpot(s, P.x, P.y, taken); if (!q) break; shipPut(pet, s, q); taken.push(q); }
  P.task = null; P.nav = null; if (shipKey(s)) s.used = GT;
  log(`You board ${s.name}.` + (shipKey(s) ? ' Say Forward, Turn left, Stop or Drop anchor, or use the helm bar.' : ''), '#9fd0ff'); save();
}
function shipPut(e, s, at) { e.x = at[0]; e.y = at[1]; if (e._px !== undefined) { e._px = e.x; e._py = e.y; } if (s) e.ship = s.id; else delete e.ship; if (e.nav) e.nav = null; }
function shipLeave(s) {
  if (ONW) return shipOnSend('leave', s || shipOf(P));
  s = s || shipOf(P); if (!s || P.ship !== s.id) return; const p = shipNearPlank(s, P.x, P.y); if (p.d > SHX.BOARD_REACH) return log('Walk to a plank to go ashore.', '#ffb070');
  const land = SHX.landNear(p.x, p.y, SHX.LAND_REACH, shipLand); if (!land) return log('There is no land near enough to step onto.', '#ffb070');
  shipOpenPlank(s, p.i);   // nobody is shut in: a locked plank lets you off without her key and closes again behind you
  const pets = ents.filter(e => e.kind === 'pet' && !e.gone && e.ship === s.id && !SF_PETORDERS.holds(e.order));
  shipPut(P, null, land); P.task = null;
  pets.forEach((e, n) => { const q = SHX.landNear(land[0], land[1], 2.5, shipLand) || land; shipPut(e, null, n ? q : land); });
  log('You step ashore.', '#9fd0ff'); save();
}
/* Rune Recall on a ship's key (the server: World.shipRecall): the keys in your pack that a ship was sold with */
const shipKeysHeld = () => P.pack.items.filter(it => it.id === SF_LOCKS.KEY && Object.values(SHX.KINDS).some(k => k.n.toLowerCase() === it.lbl));
function shipRecall(it) {   // offline: true when it took you aboard
  const s = SHIPV.list.find(o => SF_LOCKS.fits(it, o)); if (!s) { log('That key fits no ship at sea.', '#ffb070'); return false; }
  if (P.ship === s.id) { log('You are already aboard.', '#ffb070'); return false; }
  if (P.mount) { log(SF.SK.RIDE_LINES.board, '#ffb070'); return false; }
  const why = travelCheck(null); if (why) { log(why, '#ffb070'); return false; }
  const at = SHX.boardSpot(s, s.x, s.y); if (!at) { log('There is no room on deck.', '#ffb070'); return false; }
  const followers = typeof stairFollowers === 'function' ? stairFollowers() : [], taken = [at];
  FX.push({ k: 'ring', x: P.x, y: P.y, c: '#ffe08a', t0: GT, dur: .8 }); shipPut(P, s, at);
  for (const pet of followers) { const q = SHX.boardSpot(s, at[0], at[1], taken); if (!q) break; shipPut(pet, s, q); taken.push(q); }
  FX.push({ k: 'ring', x: P.x, y: P.y, c: '#ffe08a', t0: GT, dur: .8 }); P.task = null; P.armed = false; P.sel = null; s.used = GT;
  log(`The key pulls you aboard ${s.name}.`, '#ffe08a'); save(); return true;
}
function shipLockToggle(s) {
  if (ONW) return shipOnSend('lock', s);
  if (!s || !shipKey(s)) return log('You need her key.', '#ffb070'); const near = P.ship === s.id || shipNearPlank(s, P.x, P.y).d <= SHX.BOARD_REACH; if (!near) return;
  if (s.locked) { s.locked = false; log('You unlock her planks.', '#9fd0ff'); } else { s.locked = true; s.planks = [false, false]; log('You close and lock her planks.', '#9fd0ff'); }
  s.used = GT; sndAt('lock.pick', { x: s.x, y: s.y }); save();
}
function shipPlankToggle(s) {
  if (ONW) return shipOnSend('plank', s);
  if (!s) return; const p = shipNearPlank(s, P.x, P.y); if (p.d > SHX.BOARD_REACH) return log('Walk up to a plank.', '#ffb070');
  if (s.planks[p.i]) { s.planks[p.i] = false; sndAt('door.wood.close', { x: p.x, y: p.y }); } else { const why = shipOpenPlank(s, p.i); if (why) return log(why, '#ffb070'); } save();
}

/* ---- the tillerman ---- */
function tillerSay(s, t) { if (!t) return; s.say = { t, until: GT + 3.5 }; log(`Tillerman: ${t}`, '#c8e0ff'); }
/* an order said aloud by you (chatSay, offline) or tapped on the helm bar: the tillerman of the ship you stand on obeys its key holder */
function shipHeard(t) {
  if (ONW) return false;   // online the server hears it (gateway say: the tillerman of the ship you stand on)
  const o = SHX.parse(t); if (!o) return false; const s = shipOf(P); if (!s || P.dead) return false;
  if (!shipKey(s)) { tillerSay(s, SHX.LINES.notCaptain); return true; }
  s.used = GT; const r = SHX.order(s, o, shipSea(), SHIPV.list);
  if (r.turn) for (const e of ents) if (!e.gone && e.ship === s.id) { const q = r.turn(e.x, e.y), dx = q[0] - e.x, dy = q[1] - e.y; shipPut(e, s, q); if (e === P) for (const j of [P.task, P.prep]) if (j && j.x0 !== undefined) { j.x0 += dx; j.y0 += dy; } }   // turned with her, not walked: work and a spell go on
  tillerSay(s, r.line); return true;
}
const SHIP_SAY = { fwd: 'Forward', back: 'Back', left: 'Left', right: 'Right', fl: 'Forward left', fr: 'Forward right', tl: 'Turn left', tr: 'Turn right', about: 'Come about', stop: 'Stop', one: 'Forward one' };
function shipCmd(d) {
  const c = d.c;
  if (c === 'place') return shipAim(+d.u);
  const s = c === 'board' ? shipNear(SHX.BOARD_REACH) : shipOf(P) || shipNear(SHX.BOARD_REACH); if (!s) return log('There is no ship within reach.', '#ffb070');
  if (c === 'board') return shipBoard(s);
  if (c === 'leave') return shipLeave(s);
  if (c === 'plank') return shipPlankToggle(s);
  if (c === 'lock') return shipLockToggle(s);
  if (c === 'hold') return shipHoldOpen(s);
  if (c === 'dock') return shipDryDock(s);
  const words = c === 'anchor' ? (s.anchor ? 'Raise anchor' : 'Drop anchor') : SHIP_SAY[c]; if (!words) return;
  if (ONW) return shipOnOrder(s, words);
  say(P, words, 2, true); shipHeard(words);
}

/* ---- the hold: opened on deck by the hatch; anyone aboard may take from it (full loot) ---- */
function shipHoldOpen(s) {
  if (ONW) { if (!s || P.ship !== s.id || P.ghost) return log('The hold is opened from her deck.', '#ffb070'); SHIPV.opening = s.nid; owSend('item', { op: 'open', from: s.nid }); return; }
  if (!s || P.ship !== s.id || P.ghost) return log('The hold is opened from her deck.', '#ffb070');
  const h = SHX.holdAt(s); if (Math.hypot(h[0] - P.x, h[1] - P.y) > SHX.HOLD_REACH) return log('Walk to the hatch, forward of the mast.', '#ffb070');
  SHIPV.open = s.id; if (shipKey(s)) s.used = GT; uiOpen('shiphold'); sndAt('loot.rummage', { x: h[0], y: h[1] });
}
function shipHoldOk() { const s = shipById(SHIPV.open); if (!s || P.ship !== s.id || P.ghost) return null; const h = SHX.holdAt(s); return Math.hypot(h[0] - P.x, h[1] - P.y) <= SHX.HOLD_REACH + .8 ? s : null; }
function shipHoldPanel() {
  const s = shipHoldOk(); if (!s) return null; const k = SHX.kind(s.kind), c = s.hold;
  if (ONW && !s.holdSeen) return [s.name + ' · hold', '<p class="note">Opening the hold…</p>'];
  /* QA v0.311: the hold in the same weight units as the backpack (stones × SF.WU), and Take / Stow a part (what fits, by default) as
     well as the whole stack, so a merged cargo comes ashore in legal trips and the ship can be dry-docked (old saves too) */
  const wt = v => (v * SF.WU).toFixed(1), hc = k.hold;
  let h = `<div class="note">${c.items.length} of ${hc.slots} stacks · ${wt(SF.containerKg(c))} of ${wt(hc.kg)} wt · you carry ${typeof carriedText === 'function' ? carriedText() : ''}</div>`;
  const row = (it, act, verb, fit, label) => `<div class="row"><span class="nm">${esc(SF.itemName(it))}${it.qty > 1 ? ' ×' + it.qty : ''}</span><span class="v">${wt(SF.itemKg(it))} wt</span>${partField(act, it, fit, label) ? partField(act, it, fit, label) + btn(act, verb, { u: it.uid, part: 1 }) + btn(act, verb + ' all', { u: it.uid }) : btn(act, verb, { u: it.uid })}</div>`;
  h += c.items.length ? c.items.map(it => row(it, 'shiptake', 'Take', SF.fitQty(P.pack, it, SF.EQ.capFor(P)), 'How many to take')).join('') : '<p class="note">The hold is empty.</p>';
  const mine = P.pack.items.filter(it => (it.id !== 'gold' || it.qty > 0) && (SF.ITEMS[it.id] || {}).trade !== false);   // what cannot leave you (the skill journal) has no Stow
  h += '<p class="note">Stow from your pack:</p>' + mine.map(it => row(it, 'shipstow', 'Stow', SF.fitQty(c, it, hc), 'How many to stow')).join('');
  return [s.name + ' · hold', h];
}
function shipTake(u, d) { const s = shipHoldOk(); if (!s) return renderPanel(); const it = s.hold.items.find(i => i.uid === +u); if (!it) { log('That is gone.', '#ffb070'); return renderPanel(); }
  const q = partQty('shiptake', it, d); if (q === null) return renderPanel();
  if (ONW) { if (it.sid) owSend('item', Object.assign({ op: 'take', from: s.nid, item: it.sid }, q === undefined ? {} : { qty: q })); return; }
  const r = SF.EQ.pickupItem(P, s.hold, { uid: +u, qty: q }); if (!r.ok) log(cap1(r.reason) + '.', '#ffb070'); renderPanel(); save(); }
function shipStow(u, d) { const s = shipHoldOk(); if (!s) return renderPanel(); const it = findU(P.pack, u); if (!it) return; if (Object.values(P.equip || {}).includes(it)) return;
  { const no = SF.keepRefusal(it); if (no) return log(no, '#ffb070'); }
  const q = partQty('shipstow', it, d); if (q === null) return renderPanel();
  if (ONW) { if (it.sid) owSend('item', Object.assign({ op: 'stow', item: it.sid, from: s.nid }, q === undefined ? {} : { qty: q })); try { sndAt('loot.rummage', P); } catch (e) { } return; }
  const r = SF.transfer(P.pack, s.hold, +u, q, { cap: SHX.kind(s.kind).hold }); if (!r.ok) log(r.reason === 'too heavy to carry' ? 'The hold cannot take that much weight.' : cap1(r.reason) + '.', '#ffb070'); renderPanel(); save(); }

/* ---- dry dock: the key holder turns an empty, anchored ship back into its deed from beside a pier or the shore ---- */
function shipDryDock(s) {
  if (ONW) return shipOnSend('dock', s);
  if (!s || !shipKey(s)) return log('You need her key.', '#ffb070');
  if (s.hold.items.length) return log('Empty the hold first.', '#ffb070');
  if (ents.some(e => !e.gone && e.ship === s.id && e !== P && e.kind !== 'pet')) return log('Everyone must be ashore first.', '#ffb070');
  const p = shipNearPlank(s, P.x, P.y), land = P.ship ? SHX.landNear(p.x, p.y, SHX.LAND_REACH, shipLand) : null;
  if (p.d > SHX.BOARD_REACH || (P.ship && !land)) return log('Bring her alongside a pier or the shore and stand by a plank.', '#ffb070');
  for (const e of ents) if (!e.gone && e.ship === s.id) shipPut(e, null, e === P ? land : SHX.landNear(land[0], land[1], 2.5, shipLand) || land);
  SHIPV.list.splice(SHIPV.list.indexOf(s), 1);
  for (const c of [P.pack, P.bank]) { const ks = c.items.filter(it => it.id === SF_LOCKS.KEY && it.keyId === s.keyId); for (const it of ks) c.items.splice(c.items.indexOf(it), 1); if (ks.length) c.ver++; }
  SF.addItem(P.pack, SF.newItem(SHX.deedId(s.kind), 1));
  log(`${s.name} is hauled out. Her deed is in your pack; her keys are no use now.`, '#ffe08a'); snd('ui.page'); save();
}

/* ---- interact / tap ---- */
/* you have chosen water to fish in: Interact fishes there, and does not open the hold under your feet */
function shipFishing() { const n = P.sel; return !!(n && n.kind === 'node' && n.skill === 'fishing' && Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) <= 8); }
function shipInteract() {
  if (!SHIPV.list.length) return false;
  const s = shipOf(P);
  /* 2026-12-27: a body with something in it lies beside you on the deck: it first (interact opens it). Her hatch and planks are within
     reach from everywhere on a sloop, so E never reached a body there. The helm bar has Hold and Go ashore meanwhile */
  if (s && !P.ghost && ents.some(e => !e.gone && e.kind === 'corpse' && dist(e, P) <= 2 && (e === P.sel || e.full || (e.cont && e.cont.items && e.cont.items.length)))) return false;
  if (s) { const h = SHX.holdAt(s); if (!P.ghost && Math.hypot(h[0] - P.x, h[1] - P.y) <= SHX.HOLD_REACH) { shipHoldOpen(s); return true; }
    if (shipNearPlank(s, P.x, P.y).d <= SHX.BOARD_REACH) { shipLeave(s); return true; }
    log(shipKey(s) ? 'Say an order to the tillerman (Forward, Turn left, Stop, Drop anchor) or use the helm bar.' : 'Walk to a plank to go ashore, or to the hatch to open the hold.', '#9fd0ff'); return true; }
  const n = shipNear(SHX.BOARD_REACH); if (n && !(P.sel && P.sel.kind === 'npc' && dist(P.sel, P) <= 2.5)) { shipBoard(n); return true; }
  return false;
}
function shipTap(w) {
  for (const s of SHIPV.list) if (SHX.inRect(shipRect(s), w.x, w.y)) {
    const d = Math.hypot(s.x - P.x, s.y - P.y); if (P.ship === s.id || shipNearPlank(s, P.x, P.y).d <= SHX.BOARD_REACH) { shipInteract(); return true; }
    log(`${s.name} · ${shipCond(s)}${d > 12 ? '' : ' · walk to her plank to board'}`, '#c8e0ff'); return true; }
  return false;
}

/* ---- the world step: sail, carry everyone aboard, wear and sinking ---- */
function shipsTick(dt) {
  if (!SHIPV.list.length) { shipBar(null); return; }
  if (ONW) { shipBar(shipOf(P) || shipNear(SHX.BOARD_REACH)); return; }   // online the server sails them (moves) and wears them
  const sea = shipSea();
  for (const s of SHIPV.list.slice()) {
    const r = shipRect(s);
    for (const e of ents) { if (e.gone) continue; if (e.ship === s.id) { if (!SHX.inRect(r, e.x, e.y, .6)) delete e.ship; } else if (!e.ship && (e === P || e.kind === 'pet' || e.kind === 'corpse') && SHX.inRect(r, e.x, e.y)) e.ship = s.id; }   // a spell or a shrine took someone off; a body falls on deck
    const m = SHX.step(s, dt, sea, SHIPV.list);
    if (m.dx || m.dy) for (const e of ents) if (!e.gone && e.ship === s.id) { e.x += m.dx; e.y += m.dy; if (e._px !== undefined) { e._px += m.dx; e._py += m.dy; } e.swayX = (e.swayX || 0) + m.dx; e.swayY = (e.swayY || 0) + m.dy; if (e === P) for (const j of [P.task, P.prep]) if (j && j.x0 !== undefined) { j.x0 += m.dx; j.y0 += m.dy; } }   // carried, not walked: work, a spell and an arrow go on
    if (m.stop === 'blocked') tillerSay(s, SHX.LINES.blocked); else if (m.stop === 'arrived') tillerSay(s, SHX.LINES.arrived);
  }
  if (GT > SHIPV.wearAt) { SHIPV.wearAt = GT + 5; for (const s of SHIPV.list.slice()) if (SHX.sinks(s, GT)) shipSink(s); }
  shipBar(shipOf(P) || shipNear(SHX.BOARD_REACH));
}
/* standable ground beside the shrine nearest (x, y) (SHRINES, src/game.js) */
function shipShrineLand(x, y) {
  let best = null, bd = Infinity; for (const h of SHRINES) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
  return best ? SHX.landNear(best.x + .5, best.y + .5, 8, shipLand) : null;
}
function shipSink(s) {
  /* QA-009: everyone aboard goes ashore however far out she lies: the nearest land within 40, else beside the nearest shrine */
  const land = SHX.landNear(s.x, s.y, 40, shipLand) || shipShrineLand(s.x, s.y);
  for (const e of ents) if (!e.gone && e.ship === s.id) { if (!land) { delete e.ship; continue; } shipPut(e, null, e === P ? land : SHX.landNear(land[0], land[1], 2.5, shipLand) || land); }
  SHIPV.list.splice(SHIPV.list.indexOf(s), 1);
  log(`${s.name} has sunk from neglect, and her hold with her.`, '#ff6a5a'); save();
}

/* ---- the helm bar: a strip of carved buttons above the action bar (src/head.html #shipbar), only while you stand on a ship or by a plank. It never
   covers the HUD and takes no keys, so WASD and the stick keep working ---- */
function shipBar(s) {
  if (typeof document === 'undefined') return; let el = document.getElementById('shipbar');
  const aboard = s && P.ship === s.id, cap = s && shipKey(s), key = !s ? 'none' : [s.id, aboard ? 1 : 0, cap ? 1 : 0, s.anchor ? 1 : 0, s.locked ? 1 : 0, P.ghost ? 1 : 0, shipCond(s)].join(':');
  if (key === SHIPV.bar) return; SHIPV.bar = key;   // '' asks for a redraw; 'none' is a bar put away (once they were the same, a ship out of sight left her bar up)
  if (!s) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'shipbar'; el.className = 'panel'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Ship');
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:9;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;padding:5px 7px;max-width:min(470px,calc(100vw - 420px));min-width:220px';
    document.body.appendChild(el); }
  const b = (c, l, t) => `<button class="round" data-a="ship" data-c="${c}" title="${t || l}" aria-label="${t || l}" style="width:auto;min-width:40px;height:40px;padding:2px 9px;font-size:12px">${l}</button>`;
  let h = `<span class="note" style="width:100%;text-align:center;font-size:11.5px;color:#e6cf98">${esc(s.name)} · ${esc(shipCond(s))}</span>`;
  if (!aboard) h += b('board', 'Board') + b('plank', 'Plank', 'Open or close the nearest plank') + (cap ? b('lock', s.locked ? 'Unlock' : 'Lock') + b('dock', 'Dry-dock', 'Haul her out into a deed') : '');
  else { if (cap && !P.ghost) h += b('tl', '⟲', 'Turn left') + b('fwd', '▲', 'Forward') + b('tr', '⟳', 'Turn right') + b('left', '◀', 'Left') + b('stop', '■', 'Stop') + b('right', '▶', 'Right') + b('back', '▼', 'Back') + b('anchor', s.anchor ? 'Raise anchor' : 'Drop anchor') + b('lock', s.locked ? 'Unlock' : 'Lock');
    h += (P.ghost ? '' : b('hold', 'Hold')) + b('leave', 'Go ashore') + b('plank', 'Plank'); }
  el.innerHTML = h; el.hidden = false;
}

/* ---- drawing: the hull and deck lie on the water under everyone aboard; the mast, sail and tillerman stand up among them ---- */
/* the Ludo ship sprites (src/ships-art.js, tools/ships): hull and deck in one image under everyone aboard, mast and sail in another over
   them, one pair per facing, each placed by its offset from the ship's centre. Until an image has loaded (or without SHIP_ART) the
   hull is drawn from polygons as before. */
const SHIP_IMG = {};
function shipImg(kind, f, layer) {
  const e = typeof SHIP_ART !== 'undefined' && SHIP_ART[kind] && SHIP_ART[kind][((f % 4) + 4) % 4], v = e && e[layer]; if (!v) return null;
  const key = kind + f + layer; let im = SHIP_IMG[key]; if (!im) { im = SHIP_IMG[key] = SF_ART.img(v[0]); }
  return im.complete && im.naturalWidth ? { im, dx: v[1], dy: v[2], w: v[3], h: v[4] } : null;
}
/* a moored ship as scenery (the royal packet at the Abeerdoom pier, the Vespar and Moonglen boats; src/anniabreen.js `boat`): the same Ludo
   hull and rig as a player's ship, drawn at (X, Y). f 1 lies along world x, f 2 along world y. False until both images have loaded. */
function shipDrawMoored(g, kind, f, X, Y) {
  const h = shipImg(kind, f, 'hull'), r = h && shipImg(kind, f, 'rig'); if (!r) return false;
  const art = SHIP_ART[kind][((f % 4) + 4) % 4];
  hbrShadow(g, art, X, Y); g.drawImage(h.im, X + h.dx, Y + h.dy, h.w, h.h); hbrFoam(g, art, X, Y, 0); g.drawImage(r.im, X + r.dx, Y + r.dy, r.w, r.h); hbrPennant(g, art, X, Y, '#a8322a'); return true;
}
/* start decoding every ship image as the game loads (about 1 MB of PNG), so a ship bought or met later is drawn whole on its first frame: a
   capture that steps the clock by hand, or a slow phone, no longer catches the plank stand-in while the art is still decoding. */
if (typeof SHIP_ART !== 'undefined' && typeof Image !== 'undefined') SF_ART.whenQuiet(() => { for (const k in SHIP_ART) for (const f in SHIP_ART[k]) for (const l of ['hull', 'rig']) shipImg(k, +f, l); });
function shipsDraw(g, vis, camX, camY, vw, vh) {
  if (!SHIPV.list.length) return;
  for (const s of SHIPV.list) {
    const X = SX(s.x, s.y), Y = SY(s.x, s.y); if (X < camX - 400 || X > camX + vw + 400 || Y < camY - 300 || Y > camY + vh + 300) continue;
    const k = SHX.kind(s.kind), h = k.L / 2, bb = k.B / 2, pt = (a, b, lift) => { const w = SHX.toWorld(s, a, b); return [SX(w[0], w[1]), SY(w[0], w[1]) - (lift || 0)]; };
    const poly = (pts, fill, dy) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([a, b], i) => { const [x, y] = pt(a, b); i ? g.lineTo(x, y + (dy || 0)) : g.moveTo(x, y + (dy || 0)); }); g.closePath(); g.fill(); };
    const hullImg = shipImg(s.kind, s.f, 'hull'), rigImg = hullImg && shipImg(s.kind, s.f, 'rig'), P2 = SHX.parts(k);
    if (!(hullImg && rigImg) && typeof SHIP_ART !== 'undefined' && SHIP_ART[s.kind]) continue;   // art present but still decoding: draw nothing for a frame rather than the plank stand-in
    const art = hullImg && SHIP_ART[s.kind][((s.f % 4) + 4) % 4], way = art ? hbrWake(g, s, art) : 0;
    if (hullImg) {
      hbrShadow(g, art, X, Y);
      g.drawImage(hullImg.im, X + hullImg.dx, Y + hullImg.dy, hullImg.w, hullImg.h);
      hbrFoam(g, art, X, Y, way); hbrBowCurls(g, s, art, X, Y, way);
      poly([[P2.hold[0], P2.hold[1]], [P2.hold[2], P2.hold[1]], [P2.hold[2], P2.hold[3]], [P2.hold[0], P2.hold[3]]], 'rgba(40,24,10,.55)'); // the hatch, so the deck shows where the hold opens
    } else {
      const hull = [[-h, -bb], [h - 1.4, -bb], [h + .55, 0], [h - 1.4, bb], [-h, bb]];
      poly(hull, 'rgba(10,20,40,.35)', 16); poly(hull, '#3a2312', 11); poly(hull, '#5c3a1c', 4);
      const ins = hull.map(([a, b]) => [a * (h - .2) / h, b * (bb - .2) / bb]); poly(ins, '#9a6c3e', 0);
      g.strokeStyle = 'rgba(70,44,22,.7)'; g.lineWidth = 1; for (const b of [-.9, -.45, 0, .45, .9]) { const p0 = pt(-h + .2, b), p1 = pt(h - 1.5, b); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); }
      poly([[P2.hold[0], P2.hold[1]], [P2.hold[2], P2.hold[1]], [P2.hold[2], P2.hold[3]], [P2.hold[0], P2.hold[3]]], '#4e321a', 0);
      g.strokeStyle = '#2e1c0e'; { const c0 = pt(P2.hold[0], P2.hold[1]), c1 = pt(P2.hold[2], P2.hold[3]); g.beginPath(); g.moveTo(c0[0], c0[1]); g.lineTo(c1[0], c1[1]); g.stroke(); }
    }
    P2.planks.forEach(([a, b], i) => { const sg = Math.sign(b); if (s.planks[i]) poly([[a - .45, b], [a + .45, b], [a + .45, b + sg * 1.15], [a - .45, b + sg * 1.15]], '#7c5630', -1);
      else if (!hullImg) poly([[a - .45, b - sg * .08], [a + .45, b - sg * .08], [a + .45, b + sg * .12], [a - .45, b + sg * .12]], s.locked ? '#2a1a0c' : '#6e4a26', 0); });
    if (rigImg) vis.push({ d: s.x + s.y + .05, p: { draw: () => { const aboard = P && P.ship === s.id; if (aboard) g.globalAlpha = .55; g.drawImage(rigImg.im, X + rigImg.dx, Y + rigImg.dy, rigImg.w, rigImg.h); hbrSternLamp(g, art, X, Y); hbrPennant(g, art, X, Y, '#a8322a'); g.globalAlpha = 1; } } });   // sail see-through while you stand under it
    else vis.push({ d: s.x + s.y + .05, p: { draw: () => shipMast(g, s, k, pt) } });
    const ta = SHX.tillerAt(s); vis.push({ d: ta[0] + ta[1], p: { draw: () => shipTiller(g, s, ta) } });
  }
}
function shipMast(g, s, k, pt) {
  const X = SX(s.x, s.y), Y = SY(s.x, s.y), up = s.anchor ? 70 : 104;
  g.fillStyle = '#3a2412'; g.fillRect(X - 2, Y - up - 8, 4, up + 8);
  const sw = k.B / 2 + .3, full = !s.anchor;
  const yA = pt(0, -sw, up - 6), yB = pt(0, sw, up - 6), lA = pt(full ? .5 : 0, -sw * .92, full ? 30 : up - 16), lB = pt(full ? .5 : 0, sw * .92, full ? 30 : up - 16);
  g.fillStyle = full ? '#e8e0cc' : '#cfc4a8'; g.beginPath(); g.moveTo(yA[0], yA[1]); g.lineTo(yB[0], yB[1]); g.lineTo(lB[0], lB[1]); g.lineTo(lA[0], lA[1]); g.closePath(); g.fill();
  g.strokeStyle = '#5a3a1e'; g.lineWidth = 2; g.beginPath(); g.moveTo(yA[0], yA[1]); g.lineTo(yB[0], yB[1]); g.stroke(); g.lineWidth = 1;
  g.fillStyle = '#2f5a8a'; g.fillRect(X + 2, Y - up - 8, 11, 6);
}
/* the tillerman is a real sailor: an NPC figure drawn by the townsfolk renderer (src/npc3d.js, the wardrobe's 'sailor' look: shirt, vest, headscarf,
   boots), standing at the helm and facing the way the ship's bow points. One pseudo-actor per ship, never in `ents`. */
function shipCrew(s, ta) {
  let e = s._crew; if (!e) e = s._crew = { kind: 'npc', role: 'sailor', actorId: 'tiller:' + s.id, name: 'Tillerman', id: 6e6 + (s.nid || 0) + Math.floor(R() * 1e5), x: 0, y: 0, speed: 0, sect: 0, life: null, tillerman: true };
  e.x = ta[0]; e.y = ta[1]; e.home = { x: ta[0], y: ta[1] };
  const d = SHX.bow(s.f); e.sect = undefined; updateFacing(e, d[0] * 2, d[1] * 2); if (e.sect === undefined) e.sect = 0; return e;
}
function shipTiller(g, s, ta) {
  const X = SX(ta[0], ta[1]), Y = SY(ta[0], ta[1]);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(X, Y, 9, 4, 0, 0, 7); g.fill();
  if (typeof drawNpc3D === 'function') drawNpc3D(g, shipCrew(s, ta), X, Y);   // no sprite yet (still loading): nobody drawn, never a code-drawn figure
  if (s.say && s.say.until > GT) { g.save(); g.font = '600 11px sans-serif'; g.textAlign = 'center'; const w = g.measureText(s.say.t).width + 10; g.fillStyle = 'rgba(16,20,30,.78)'; g.fillRect(X - w / 2, Y - 100, w, 16); g.fillStyle = '#e8f0ff'; g.fillText(s.say.t, X, Y - 88); g.restore(); }
}

/* ---- the save: P.cx.ships, beside the dug treasure chests (no save format change: an older build ignores the key) ---- */
function shipsSave() { return SHIPV.list.map(s => ({ id: s.id, kind: s.kind, x: Math.round(s.x * 1000) / 1000, y: Math.round(s.y * 1000) / 1000, f: s.f, anchor: s.anchor, planks: s.planks.slice(), locked: s.locked, keyId: s.keyId, name: s.name, owner: s.owner, used: s.used, hold: s.hold.items })); }
function shipsScan(scan) { for (const s of SHIPV.list) s.hold.items.forEach(scan); }
function shipsLoad(rows) {
  SHIPV.list = []; SHIPV.bar = ''; SHIPV.open = null; if (!Array.isArray(rows)) return;
  const sea = shipSea();
  for (const row of rows) { const c = SHX.clean(row); if (!c || shipById(c.id)) continue;
    if (SHX.clearRefusal(sea, c.kind, c.x, c.y, c.f, SHIPV.list)) { console.warn('ship dropped on load: it no longer fits the sea', c.id); continue; }
    const hold = SF.newContainer('hold'); hold.items = c.hold.filter(it => SF.itemShapeOk(it));
    SHIPV.list.push(Object.assign(c, { hold, cmd: null })); }
  for (const s of SHIPV.list) if (SHX.inRect(shipRect(s), P.x, P.y)) { P.ship = s.id; if (!SHX.deckOk(s, P.x, P.y)) { const q = SHX.boardSpot(s, P.x, P.y); if (q) shipPut(P, s, q); } }
}

/* ---- panels and buttons ---- */
function shipsUi() {
  Object.assign(PANELS, { shipwright: shipwrightPanel, shiphold: shipHoldPanel });
  Object.assign(ACT, { ship: d => shipCmd(d), shipbuy: d => shipBuy(d.k), shipsell: d => shipSell(+d.u), shiptake: d => shipTake(d.u, d), shipstow: d => shipStow(d.u, d) });
}
shipsUi();
if (typeof window !== 'undefined') window.__SHIPS = { V: SHIPV, S: SHX, place: (u, pt) => shipPlace(u, pt), heard: t => shipHeard(t), board: s => shipBoard(s), leave: s => shipLeave(s), cmd: c => shipCmd({ c }), tick: dt => shipsTick(dt), sea: () => shipSea(), dock: s => shipDryDock(s) };   // test hook

/* ================= online (UOR-6 step 2, docs/server/SHIPS.md) =================
   The server owns every ship. Each ship in view arrives as remains with `ship` (actor.enter), moves with the state's moves (sect:
   her facing), and changes with combat { k: 'ship', nid, ... } (anchor, planks, lock, the tillerman's line); SHIPV.list mirrors
   them so the drawing, the helm bar and the panels above work unchanged. You are aboard while the server says so (state you.sh):
   the prediction then walks on her deck only (shipWalkWorld, SF_COLLISION.aboard), as the server does. Hooks in src/online.js
   (each one line): owRemainsEnter, owRemainsItems, actor.leave, owInterp, owCombat, owCounter, the state and welcome (shipOnSelf),
   onlineStep (shipsTick and the prediction's world), owInteract, owTap (the placing aim and a tap on a deck). */
function shipOnEnter(p, now) {
  const v = p.ship, W = ONW; if (!v || !SHX.kind(v.kind)) return;
  const old = SHIPV.list.findIndex(o => o.nid === p.nid); if (old >= 0) SHIPV.list.splice(old, 1);
  const s = { id: 'n' + p.nid, nid: p.nid, online: true, kind: v.kind, x: p.x, y: p.y, f: p.sect | 0, anchor: !!v.anchor, planks: Array.isArray(v.planks) ? v.planks.map(Boolean) : [false, false], locked: !!v.locked,
    keyId: null, keyTag: typeof v.kt === 'string' ? v.kt : null, name: String(v.name || 'a ship'), owner: v.owner || null, cond: v.cond || '', cmd: v.cmd || null, hold: SF.newContainer('hold'), holdSeen: false, full: !!p.full, used: 0, say: v.say ? { t: v.say, until: GT + 3.5 } : null };
  SHIPV.list.push(s); SHIPV.bar = '';
  W.remotes.set(p.nid, { kind: 'ship', online: true, nid: p.nid, id: 7e6 + p.nid, x: p.x, y: p.y, sect: p.sect | 0, speed: 0, buf: [[now, p.x, p.y, p.sect | 0, 0]], s, gone: false });
}
function shipOnLeave(e) {
  const i = SHIPV.list.indexOf(e.s); if (i >= 0) SHIPV.list.splice(i, 1); SHIPV.bar = '';
  if (SHIPV.open === e.s.id) { SHIPV.open = null; if (PANEL === 'shiphold') closePanel(); }
}
/* her place: the newest the server sent, never drawn in the past like other remotes (those aboard ride with her, see owInterp) */
function shipOnSync(e) { const b = e.buf, l = b[b.length - 1]; if (b.length > 1) e.buf = [l]; e.x = l[1]; e.y = l[2]; e.s.x = l[1]; e.s.y = l[2]; e.s.f = l[3] | 0; }
const shipOnDeck = (x, y) => SHIPV.list.some(s => SHX.inRect(shipRect(s), x, y, .6));
/* the server's word on you: aboard which ship (its nid), or ashore */
function shipOnSelf(sh) { const id = sh ? 'n' + sh : undefined; if (P.ship !== id) { if (id) P.ship = id; else delete P.ship; SHIPV.bar = ''; } }
/* the prediction's world: aboard, only her deck is ground (the server walks you the same way, World.walkWorld) */
function shipWalkWorld(w) { const s = P && P.ship ? shipById(P.ship) : null; return s ? SF_COLLISION.aboard(w, (x, y) => SHX.deckOk(s, x, y)) : w; }
function shipOnNews(p) {
  const e = typeof p.nid === 'number' ? ONW.remotes.get(p.nid) : null, s = e && e.kind === 'ship' ? e.s : null;
  if (p.ph === 'note' || p.ph === 'board' || p.ph === 'leave' || p.ph === 'placed' || p.ph === 'docked') { if (p.msg) log(p.msg, p.ph === 'note' ? '#ffb070' : '#9fd0ff'); if (p.ph === 'placed' || p.ph === 'docked') try { snd('ui.page'); } catch (x) { } return; }
  if (p.ph === 'sunk') { if (p.msg) log(p.msg, '#ff6a5a'); return; }
  if (!s) { if (p.msg) log(p.msg, '#9fd0ff'); return; }
  const was = s.planks.join() + s.locked;
  if (typeof p.anchor === 'boolean') s.anchor = p.anchor; if (Array.isArray(p.planks)) s.planks = p.planks.map(Boolean); if (typeof p.locked === 'boolean') s.locked = p.locked;
  if (typeof p.name === 'string') s.name = p.name; if (typeof p.cond === 'string') s.cond = p.cond; s.cmd = p.cmd || null;
  if (was !== s.planks.join() + s.locked) try { sndAt(s.locked ? 'lock.pick' : 'door.wood.open', { x: s.x, y: s.y }); } catch (x) { }
  if (p.say && !(s.say && s.say.t === p.say && s.say.until > GT)) { s.say = { t: p.say, until: GT + 3.5 }; if (P.ship === s.id) log('Tillerman: ' + p.say, '#c8e0ff'); }
  if (p.msg) log(p.msg, '#9fd0ff'); SHIPV.bar = '';
}
/* the hold's contents (remains { nid, items, open }): to those by her hatch only */
function shipOnHold(e, p) {
  const s = e.s; if (p.full !== undefined) s.full = !!p.full;
  if (Array.isArray(p.items)) { s.hold.items = p.items.map(owItem); s.holdSeen = true; } else if (!s.full) s.hold.items = [];
  s.hold.ver = (s.hold.ver || 0) + 1;
  if (p.open && SHIPV.opening === s.nid) { SHIPV.opening = 0; SHIPV.open = s.id; uiOpen('shiphold'); try { sndAt('loot.rummage', P); } catch (x) { } return; }
  if (PANEL === 'shiphold' && SHIPV.open === s.id) renderPanel();
}
function shipOnSend(op, s) {
  if (!s) return log('There is no ship within reach.', '#ffb070'); if (op === 'board' && P.ship) return;
  owSend('ship', { op, nid: s.nid });
}
/* an order: said aloud, so those near hear it and the server's tillerman obeys (gateway say); the ship op if speech is not online */
function shipOnOrder(s, words) { if (!(typeof CHAT !== 'undefined' && CHAT.net && CHAT.net(words))) owSend('ship', { op: 'order', nid: s.nid, text: words }); }
function shipOnPlace(u, pt) {
  const it = findU(P.pack, u), kid = it && SHX.kindOfDeed(it.id); if (!kid || !it.sid || P.ship || P.dead || P.ghost) return;
  const r = SHX.place(shipSea(), kid, pt.x, pt.y, P, shipLand, SHIPV.list); if (!r.ok) return log(r.reason, '#ffb070');   // the same rules the server applies: a quick word, no round trip
  owSend('ship', { op: 'place', item: it.sid, x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 });
}
/* Bram Keelson's counter online: what the server showed (counter { kind: 'ship', kinds, gold, bank, buyBack, decayDays }) */
function shipOnWrightPanel() {
  const c = ONW && ONW.counter, n = P.talkTo, v = c && c.kind === 'ship' && c.ship; if (!v || !n || n.nid !== c.nid) return null;
  let h = `<p class="note">“A hull of Kingswood oak, pitched in Vespar. Place her from the deed on open water beside a pier or the shore. You get two keys: one in your pack, one at the bank. Use her or lose her: a ship left idle ${v.decayDays} days sinks.”</p><div class="note">${v.gold} gold in your pack · ${v.bank} in the bank</div>`;
  for (const k of v.kinds || []) { const kid = SHX.kindOfDeed(k.itemDef); if (!kid) continue; h += `<div class="row"><span class="nm">${esc(k.n)} deed<br><span class="note">${k.L} × ${k.B} paces · hold ${k.hold.slots} stacks, ${k.hold.kg * SF.WU} wt</span></span><span class="v">${k.price} g</span>${btn('shipbuy', 'Buy', { k: kid })}</div>`; }
  const deeds = P.pack.items.filter(it => SHX.kindOfDeed(it.id));
  if (deeds.length) h += '<p class="note">Deeds you carry (bought back for ' + Math.round(v.buyBack * 100) + ' %):</p>' + deeds.map(it => { const k = SHX.kind(SHX.kindOfDeed(it.id)); return `<div class="row"><span class="nm">${esc(SF.itemName(it))}</span><span class="v">${Math.floor(k.price * v.buyBack)} g</span>${btn('shipsell', 'Sell', { u: it.uid })}</div>`; }).join('');
  return ['Kingsway Shipwrights', h];
}
