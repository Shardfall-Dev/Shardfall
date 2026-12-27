/* Mounts (UOR-5c, docs/design/MOUNTS.md): riding a horse, offline and the page's half online. The rules are src/skills.js SK.RIDE,
   SK.rideRefusal, SK.rideThrown and SK.MOUNTS (shared with the server, server/src/world/world.ts rideOp):
     · tap a tamed horse of yours within SK.RIDE.reach and press Ride (or press R near it): you mount it. While you ride, the horse
       is out of the world and travels with you (stairs, recall, gates); it still takes a follower place (petCount);
     · a mounted walk is a foot run and a gallop is faster still for half the stamina (game.js playerMove; online shared/movement.js
       ctxFor with the same numbers); the lance's mounted charge applies (src/procs.js innateMul);
     · R, the Dismount button or tapping Ride again gets you down; a heavy blow may throw you (SK.rideThrown); you dismount when you
       die (the horse waits beside your body, told to stay); you never ride onto a ship;
     · every stablemaster sells a riding horse, tame, for SK.MOUNTS.horse.price gold from the backpack (src/packbeasts.js packBuyBlock).
   Offline the horse you ride is saved on the character (char.mount: { id, type, name, hp, loyal, fedAgo, slots }); it keeps its
   actor id while you ride (released, then claimed again when it steps back into the world, as the stables do). Online the server
   keeps the row (rd: 1 in game.characters.pets) and sends rd (its kind) on the rider: P.mount / e.mount = { type }.
   Art: a stand-in until the riding renders (UOR-5d, the owner's PC): the horse's own bestiary sheet under the rider, the rider's
   upper body drawn on its back (rideSeat). No new art, no Ludo. */
const RIDE_ART = { seat: 38, hip: 30, back: 4, over: { horse: 'horse_over' } };   // the stand-in seat (no Ride sheets): the saddle's height above the horse's feet, the rider's hip above its own feet, how far the rider sits back; over: the horse's second sheet, drawn over the rider   // sit: the seated rider's feet above the horse's feet; horse, rider: scales (the horse sheet is a 1.15 m pony beside a 1.8 m rider)   // px at 1x: the saddle's height above the horse's feet, the rider's hip above its own feet, how far the rider sits back
const rideTypeOf = e => { const m = e && (e === P ? P.mount : e.mount); if (!m || e.ghost || e.form) return null; const t = typeof m === 'string' ? m : m.type; return MON[t] ? t : null; };
const isRideable = e => !!(e && e.kind === 'pet' && e.type && SF.SK.rideable(e.type));
/* the saved row read back (offline): a known kind that can be ridden, whole numbers; anything else is dropped */
function rideLoad() {
  const m = P.mount; if (!m) { P.mount = null; return; }
  if (typeof m !== 'object' || !MON[m.type] || !SF.SK.rideable(m.type)) { P.mount = null; return; }
  const d = MON[m.type], gr = SF.SK.growClean(m.gr, SF.SK.petBase(d, m.q)); P.mount = { id: typeof m.id === 'string' ? m.id : null, type: m.type, name: typeof m.name === 'string' ? m.name.slice(0, 60) : 'your ' + d.n, hp: Math.max(1, Math.min(SF.SK.petMaxHp(d, m.q, gr), Math.ceil(+m.hp || d.hp))), loyal: Number.isFinite(m.loyal) ? m.loyal : SF.SK.LOYALTY.max, fedAgo: Number.isFinite(m.fedAgo) ? Math.max(0, m.fedAgo) : 0, ...rareHue(m), slots: m.slots || 1, ...(m.bd === 1 ? { bd: 1 } : +m.bond > 0 ? { bond: Math.min(+m.bond, SF.SK.BOND.secs) } : {}), ...(Number.isSafeInteger(m.vari) && m.vari >= 0 ? { vari: m.vari } : {}), ...(gr ? { gr } : {}) };   // gr: what it has learned (SK.PET_GROW)
  if (P.ghost) rideDown('quiet', { stay: true });   // a ghost saved in the saddle (older builds never did this): the horse waits beside it
}
/* the horse for a Ride press: the one you tapped, else the nearest of yours in reach */
function rideTarget() {
  const s = P.sel; if (isRideable(s) && !s.gone && (!s.owner || !P.charId || s.owner === P.charId) && !s.foreign) return s;
  let best = null, bd = 1e9; for (const e of ents) if (isRideable(e) && !e.gone && !e.foreign && !e.summon && (!e.owner || !P.charId || e.owner === P.charId)) { const d = dist(e, P); if (d < bd) { bd = d; best = e; } }
  return best;
}
/* someone else's horse under a Ride press or a double-click: say whose it is (it used to say nothing, or that you have no horse).
   Online another player's pet is a creature with an owner (ownedBy). In war mode the double-click stays an attack (src/dblclick.js). */
const rideTheirs = e => !!e && !e.gone && !e.summon && !!SF.SK.rideable(e.type) && typeof owTheirPet === 'function' && owTheirPet(e);
function rideNotYours(e) { const o = owOwnerOf(e); log(SF.SK.RIDE_LINES.theirs(o && o.name), '#ffb070'); }
function rideToggle() { if (P.mount) return rideDismount(); if (rideTheirs(P.sel)) return rideNotYours(P.sel); const t = rideTarget(); if (!t) return log('You have no horse here. Every stablemaster sells a riding horse.', '#ffb070'); rideMount(t); }
/* 2026-12-19 (owner: "we need dbl click to mount like in UO"): a double-click (two taps within 0.7 s) on your own horse mounts it, by
   the Ride key's rules (rideMount: yours, in reach, not aboard a ship, alive); true when the double-click was taken. Anything else
   (someone else's horse, a creature, a person) keeps its double-click: a paper doll, an attack in war mode. */
function rideDbl(e) {
  if (!P.war && !P.mount && !P.ghost && rideTheirs(e)) { rideNotYours(e); return true; }
  if (!isRideable(e) || e.gone || e.foreign || e.summon || P.mount || (e.owner && P.charId && e.owner !== P.charId)) return false;
  rideMount(e); return true;
}
function rideMount(e) {
  e = e || rideTarget();
  const why = SF.SK.rideRefusal({ ghost: !!P.ghost, mounted: !!P.mount, pet: !!e && e.kind === 'pet' && !e.foreign, type: e && e.type, dead: !!e && (e.dead || e.hp <= 0), ship: !!P.ship, far: !!e && dist(e, P) > SF.SK.RIDE.reach });
  if (why) return log(why, '#ffb070');
  if (typeof ONW !== 'undefined' && ONW) { if (!ONW.pets) return log('Riding is not open on this server.', '#ffb070'); owSend('pet', { op: 'ride', nid: e.nid }); return; }
  P.mount = { id: aidOf(e), type: e.type, name: e.name, hp: Math.max(1, Math.ceil(e.hp)), loyal: e.loyal, fedAgo: Math.max(0, GT - (e.fedAt || GT)), slots: e.slots || 1, vari: bsVariantOf(e), ...rareHue(e), ...(e.bonded ? { bd: 1 } : { bond: Math.min(SF.SK.BOND.secs, Math.max(0, Math.round(GT - (e.bondAt ?? GT)))) }), ...(e.gr ? { gr: e.gr } : {}) };   // SBX-14: the bond rides along (and SK.PET_GROW, what it has learned)   // vari: its coat, drawn the same under you
  if (P.sel === e) P.sel = null; rmEnt(e); if (WS && e.actorId) WS.ids.release(e.actorId);   // its id comes back with it (src/stables.js does the same)
  const line = SF.SK.RIDE_LINES.up(MON[e.type].n); log(line, '#e8d8b0'); try { snd('ui.open'); } catch (x) { }
  simEmit('PetRidden', { actor: aidOf(P), pet: P.mount.id, type: e.type }); questEvent({ type: 'ride', op: 'up' });   // batch 6: Saddle Up
  rideHud(); save(); renderPanel();
}
function rideDismount() { if (!P.mount) return; if (typeof ONW !== 'undefined' && ONW) { owSend('pet', { op: 'dismount' }); return; } rideDown(SF.SK.RIDE_LINES.down); }
/* offline: the horse steps back into the world beside you (stay: told to stay, as after a fall or a death) */
function rideDown(line, o) {
  const m = P.mount; if (!m) return null; o = o || {}; P.mount = null;
  const d = MON[m.type], at = petFreeSpot(P.x + .8, P.y + .8, m.type) || { x: P.x, y: P.y };
  const e = d ? addEnt({ kind: 'pet', type: m.type, ...rareHue(m), name: m.name, x: at.x, y: at.y, hp: Math.min(m.hp, SF.SK.petMaxHp(d, m.q, m.gr)), max: SF.SK.petMaxHp(d, m.q, m.gr), ...(m.gr ? { gr: m.gr } : {}), state: '', home: { x: at.x, y: at.y }, sect: P.sect || 0, ward: 0, order: o.stay ? 'stay' : 'follow', slots: m.slots || 1, target: null, loyal: m.loyal, fedAt: GT - (m.fedAgo || 0), bondAt: GT - (m.bond || 0), bonded: m.bd === 1, savedAid: m.id, owner: P.charId || null, ...(m.vari !== undefined ? { vari: m.vari } : {}) }) : null;
  if (line && line !== 'quiet') log(line, o.stay ? '#ffb070' : '#e8d8b0');
  simEmit('PetDismounted', { actor: aidOf(P), pet: m.id, why: o.why || 'down' }); rideHud(); save();
  return e;
}
/* damagePlayer: a heavy blow may throw you (offline; the server rolls its own) */
function rideHit(amt) { if (!P.mount || P.ghost || !(amt > 0)) return; if (SF.SK.rideThrown(amt, SF.maxHp(P), R())) rideDown(SF.SK.RIDE_LINES.thrown, { stay: true, why: 'thrown' }); }
/* playerDies: the horse waits by the body */
function rideDied() { if (P.mount) rideDown(SF.SK.RIDE_LINES.died, { stay: true, why: 'died' }); }
/* the Dismount button (shown only while riding) */
function rideHud() { const b = typeof $ === 'function' && $('#b-ride'); if (b) b.hidden = !(P && P.mount && !P.ghost); }
/* online: the server's answer (combat { k: 'ride' }): rd is the kind you ride, or none */
function owRideNews(p, t) {
  if (t === P || p.t === (ONW && ONW.nid)) { const was = !!P.mount; P.mount = p.rd && MON[p.rd] ? { type: p.rd, ...(SF_RAREHUES.ok(p.rd, p.rh) ? { hue: p.rh } : {}), ...(SF_RAREHUES.coatOk(p.rc) ? { coat: p.rc } : {}) } : null; ONW.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: P.ghost });
    if (p.own && p.msg) { log(p.msg, p.why === 'thrown' || p.why === 'died' ? '#ffb070' : '#e8d8b0'); if (was !== !!P.mount) try { snd('ui.open'); } catch (x) { } }   // the rider's own answer carries the line; the view's copy only the state
    rideHud(); return; }
  if (t && t.kind === 'remote') { t.mount = p.rd && MON[p.rd] ? p.rd : null; t.mountHue = t.mount && SF_RAREHUES.ok(t.mount, p.rh) ? p.rh : undefined; t.mountCoat = SF_RAREHUES.coatOk(p.rc) ? p.rc : undefined; }
}
/* ---- drawing (game.js drawEnt0): the horse under the rider, then the rider's upper body in the saddle ---- */
function rideSeat(g, e, type, x, y) {
  const h = e._rideH || (e._rideH = { type, id: (e.id || 0) + 7, x: 0, y: 0, sect: 0, speed: 0 });
  const coat = e === P ? P.mount && P.mount.coat : e.mountCoat; if (h.type !== type || h.coat !== coat) { h.type = type; h.coat = coat; delete h.vari; }   // the coat of the horse you mounted, not one from the rider's own id
  const mv = e === P && P.mount && P.mount.vari; if (coat === undefined && Number.isSafeInteger(mv)) h.vari = mv;   // a rider saved before coats were kept
  h.hue = (e === P ? P.mount && P.mount.hue : e.mountHue) || undefined;   // owner 12-19: a rare coat (online: the rider's rh)
  h.x = e.x; h.y = e.y; h.sect = e.sect || 0; h.speed = Math.max(e.speed || 0, e === P && P.sprinting ? 2 : 0);
  h.run = e === P ? !!P.sprinting : (e.speed || 0) > 4.5;   // the gallop sheets (horse and rider) when the rider runs
  if (!(BSL[type] || bsLoad(type), BSI[type])) return null;
  const over = RIDE_ART.over[type]; if (over && !BSL[over]) bsLoad(over);
  if (!drawBestiary(g, h, x, y)) return null;
  const sv = { speed: e.speed, sprinting: e.sprinting, h, x, y, over };
  if (typeof HERO3D !== 'undefined' && HERO3D.clips && HERO3D.clips.Ride) {   // the rider sheets: a Blender riding seat on the horse's own scale (same camera, same ground point), no clipping
    const p = h.pose, clip = p && p.ph === 'run' && HERO3D.clips.RideRun ? ['RideRun', p.step] : ['Ride', p && p.ph === 'walk' ? p.step : 0];   // the rider's frame is the horse's frame of the same cycle
    sv.ride = true; sv.clipAt = e.clipAt; e._rideOn = clip; if (e === P) e.clipAt = clip;
    g.save(); e.speed = 0; e.sprinting = false; return sv;
  }
  const s = (MON[type].artScale || 1) / 1.3, seat = RIDE_ART.seat * s, lift = seat - RIDE_ART.hip;
  const bx = [0, .7, 1, .7, 0, -.7, -1, -.7][e.sect || 0] * RIDE_ART.back;   // a little toward the horse's tail, by its facing (atlas order S, SW, W, NW, N, NE, E, SE)
  g.save(); g.beginPath(); g.rect(x - 200, y - 400, 400, 400 - seat + 3); g.clip(); g.translate(bx, -lift);
  e.speed = 0; e.sprinting = false; return sv;
}
function rideSeatEnd(g, e, sv) {
  g.restore(); e.speed = sv.speed; e.sprinting = sv.sprinting;
  if (sv.ride) { e._rideOn = false; if (e === P) e.clipAt = sv.clipAt; }
  const o = sv.over, p = sv.h.pose;   // the horse's own parts that are in front of the rider (the far leg is behind its body): the second sheet, same cell, drawn over him
  if (o && p && BSI[o] && BSR[o]) { const F = BESTIARY.frame; g.imageSmoothingEnabled = false; bsBlit(g, o, bsVariantOf(sv.h), p.row, p.col, Math.round(sv.x - F.pivot[0]), Math.round(sv.y - F.pivot[1]), F.width, F.height); }
}
/* the stablemaster's riding horse, offline (online: src/online.js owCounterAct 'packbuy', the counter's 'beast') */
function rideBuy(n, t) {
  const B = SF.SK.MOUNTS[t]; const why = SF.SK.packBuyRefusal({ type: t, pets: petCount(), gold: SF.count(P.pack, 'gold') });
  if (why) { say(n, why); log(why, '#ffb070'); return; }
  SF.removeQty(P.pack, 'gold', B.price);
  const md = MON[t], at = petFreeSpot(P.x + .8, P.y + .8, t) || { x: P.x, y: P.y };
  addEnt({ kind: 'pet', type: t, name: 'your ' + md.n, x: at.x, y: at.y, hp: md.hp, max: md.hp, state: '', home: { x: at.x, y: at.y }, sect: 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: SF.SK.LOYALTY.max, fedAt: GT, owner: P.charId || null });
  const line = SF.SK.RIDE_LINES.sold; say(n, line); log(line, '#e8d8b0');
  try { snd('loot.coin'); } catch (x) { } simEmit('ItemTransferred', { actor: aidOf(P), what: t, gold: B.price, from: aidOf(n) });
  save(); renderPanel();
}
Object.assign(ACT, { ride: () => rideToggle(), dismount: () => rideDismount() });
Object.assign(window.__SF, { RIDE_ART, petCount, rideTypeOf, rideDbl, rideMount, rideDismount, rideToggle, rideDown, rideHit, rideDied, rideLoad, rideBuy, owRideNews });
