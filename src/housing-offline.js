/* ---------- MP-08h-08: player houses in the offline game (docs/design/HOUSING.md section 9.2) ----------
   The single-player game gets houses on the same rules as the realm (shared/housing.js, SF_HOUSING) and the same building, survey
   ghost and bar (src/housing-ui.js). What differs offline, and why:
     · Oswin Marl, Mynoc's master builder (Beam & Measure), sells the deeds and the surveyor's rod at his own window (online the
       server's counter does); he buys an unplaced deed back for SF_HOUSING.buyBack(plan) (BUYBACK_RATE of its price). Gold comes from the pack, then the bank.
     · The ground is judged here: the housing mask is the one tools/export-world.py exports for the server (src/online.js
       onHousingSource), made once the first time a deed or the rod is unrolled (about two seconds) and kept for the session; other
       houses and anyone standing there are checked live, as the server does. You (and your pets and companion) are moved out of the
       way to the door when the house goes up.
     · One house per save (the era's one per account). You are its only owner: its door opens for you without a key, and nobody
       else's ever (townsfolk never open a house door, src/living.js; creatures are walled out). No keys, lists or rekeying offline.
     · SBX-2: a rune tome locked down here is a rune library: standing by it you Recall or Gate to its places and spend or bind its
       charges without carrying it (src/magic.js libTomes). Public houses are a realm matter: offline nobody else comes in.
     · Lock downs: what you set down inside stays there across saves (drawn where it was set) up to the plan's lock downs; goods only
       (gold and bank notes belong in the bank). Release takes it back to the pack.
     · Upkeep and the visit clock run on play time (GT, saved with the game), never on the wall clock, so a player who leaves for a
       month does not come back to a ruin: a week of upkeep falls due after a week of play. Paid from the house's purse (prepaid at
       the sign, up to HOUSE.prepayWeeks weeks), then the bank; four unpaid weeks or 90 days of play with no visit and the house falls:
       what it held lies at its door in the ruins for anyone. Coming within 12 m of it is a visit.
     · Taking the house down (the sign) gives the deed back, the purse and everything locked down to the pack (anything that does not
       fit is left in a pile at the door).
   Saved in the save's `houses` (save format 11: src/game.js migrateV11 adds an empty list and keeps the old save as .prev10).
   Offline houses never go online (offline saves are never authoritative online).
   Hooks in other files (each one line): game.js useDoor (hoDoorRefused), worldTick (hoTick), drawOverlay (hoFrame), saveData (hoSave,
   hoScan), boot (hoLoad); housing-ui.js hsBagBtn / hsStart / hsTick / hsPlace (offline branches), hsBuild (keep the door);
   mynoc-people.js mypTalk (hoArchitect); living.js nearDoorTo (house doors are never opened by townsfolk). */
var HO = { list: [], mask: null, maskAt: 0, tickAt: 0, warned: {} };   // var: game.js reaches these hooks before this file runs
const HOX = SF_HOUSING, HO_VISIT = 12, HO_TICK = 30, HO_RUIN_S = 2 * 3600;

/* ---- the ground ---- */
function hoMask() {
  if (HO.mask) return HO.mask;
  const s = atob(onHousingSource().mask), m = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) m[i] = s.charCodeAt(i);
  return HO.mask = m;
}
const hoRects = h => HOX.rects(h.plan, h.x, h.y, h.side);
function hoWorld() {
  return { W, H, mask: hoMask(), houses: HO.list,
    occupied: (x0, y0, x1, y1) => ents.some(e => !e.gone && e !== P && (e.kind === 'mon' || e.kind === 'npc' || (e.kind === 'corpse' && !e.ship)) && e.x >= x0 && e.x < x1 && e.y >= y0 && e.y < y1)
      || [...CHESTS.values()].some(c => c.treasure && c.x + 1 > x0 && c.x < x1 && c.y + 1 > y0 && c.y < y1) };   // QA-026 (#506): a dug treasure chest is in the way
}
/* the whole check, as the server makes it: who may place (skipped for the rod, which only reads the land), then the ground */
function hoCheck(plan, x, y, side, rod) {
  const rs = HOX.rects(plan, x, y, side); let d = Infinity;
  for (const r of rs) d = Math.min(d, Math.hypot(Math.max(r[0] - P.x, 0, P.x - r[2]), Math.max(r[1] - P.y, 0, P.y - r[3])));
  const noto = typeof notoOf === 'function' ? notoOf(P) : null;
  const why = rod ? null : HOX.placeRefusal({ dead: !!(P.ghost || P.dead), housesOfAccount: HO.list.length, criminal: noto === 'criminal', murderer: noto === 'murderer', warAgo: P.war ? 0 : undefined, dist: d });
  if (why) return { ok: false, msg: why, tiles: [] };
  const a = HOX.canPlace(hoWorld(), plan, x, y, side);
  return a.ok ? { ok: true, msg: rod ? 'A house could stand here.' : 'The land is good. Place (Enter) builds.', tiles: [] } : { ok: false, msg: a.text, tiles: a.tiles };
}
/* housing-ui.js hsTick offline: answer the survey here (the first time after the mask is made, a frame later) */
function hoSurvey(s) {
  if (!HO.mask) { if (!HO.maskAt) { HO.maskAt = 1; log('You unroll the plans and study the lie of the land…', '#e8d8b0'); setTimeout(() => { try { hoMask(); } catch (e) { console.error(e); } HO.maskAt = 0; }, 60); } return false; }
  const a = hoCheck(HSU.plan, s.x, s.y, HSU.side, HSU.rod);
  HSU.ans = { key: hsKey(HSU.plan, s.x, s.y, HSU.side), ok: a.ok, msg: a.msg, tiles: a.tiles }; hsBarRender(); return true;
}

/* ---- raising and taking down ---- */
/* what leaves the house by its door: no height and no mirroring in a pack or a ruin (SBX-1c, as the server's) */
const hoOut = h => h.things.map(t => SF.FURN ? SF.FURN.unplace(t.it) : t.it);
const hoById = id => HO.list.find(h => h.id === id) || null;
const hoOf = d => d && d.house ? hoById(d.house) : null;
function hoRaise(h) {
  const rec = hsBuild({ id: h.id, plan: h.plan, x: h.x, y: h.y, side: h.side, name: h.name, owner: P.name, look: h.look || undefined }, true); if (!rec) return false;
  h.rec = rec; const d = rec.door; if (d) { d.house = h.id; setDoor(d, !!h.door); }
  hoFurn(h);   // SBX-1a: its furniture stands where it was set
  return true;
}
function hoRaze(h) {
  const rec = h.rec; if (!rec) return; const d = rec.door;
  if (d) { const i = DOORS.indexOf(d); if (i >= 0) DOORS.splice(i, 1); for (const [k, a] of DOORK) { const j = a.indexOf(d); if (j >= 0) { a.splice(j, 1); if (!a.length) DOORK.delete(k); } } if (P.cx && P.cx.doors) delete P.cx.doors[d.key]; for (const o of DOORS) delete o._i; }
  hsUnbuild(rec); h.rec = null; if (typeof fnClear === 'function') fnClear('off:' + h.id);
}
/* SBX-1a: the house's locked-down furniture drawn as the pieces themselves (src/furniture-ui.js) */
function hoFurn(h) { if (typeof fnShow === 'function') fnShow('off:' + h.id, h.things, true); }   // SBX-1b: true, your own stations work for you
/* whoever stands on the footprint or against its walls steps out to the door */
function hoClear(h) {
  const rs = hoRects(h), q = HOX.outside(HOX.doorOf(h.plan, h.x, h.y, h.side)), M = HOX.MARGIN;
  const near = e => rs.some(r => e.x > r[0] - .6 && e.x < r[2] + .6 && e.y > r[1] - .6 && e.y < r[3] + .6);
  for (const e of ents) if ((e === P || e.kind === 'pet' || e.kind === 'ally' || e.ally) && !e.gone && near(e)) {
    let at = null; for (let r = 0; r <= M + 3 && !at; r += .5) for (let a = 0; a < 12 && !at; a++) { const x = q.x + Math.cos(a / 6 * Math.PI) * r, y = q.y + Math.sin(a / 6 * Math.PI) * r; if (!HOX.inside(rs, Math.floor(x), Math.floor(y)) && canStand(e, x, y)) at = { x, y }; }
    if (at) { e.x = at.x; e.y = at.y; if (e._px !== undefined) { e._px = e.x; e._py = e.y; } if (e.nav) e.nav = null; }
  }
}

/* ---- placing from a deed (housing-ui.js hsPlace offline) ---- */
function hoPlace() {
  const it = HSU.deed; if (!it || !P.pack.items.includes(it)) { log('The deed is no longer in your backpack.', '#ffb070'); return hsStop(); }
  const plan = HOX.planOfDeed(it.id); if (!plan) return hsStop();
  if (!HO.mask) hoMask();   // Place pressed before the survey had read the land: read it now
  const s = hsSpot(); if (!s) return; const a = hoCheck(plan, s.x, s.y, HSU.side, false);
  if (!a.ok) { HSU.ans = { key: hsKey(plan, s.x, s.y, HSU.side), ok: false, msg: a.msg, tiles: a.tiles }; log(a.msg, '#ffb070'); return hsBarRender(); }
  const p = HOX.plan(plan), h = { id: 'h' + Date.now().toString(36) + Math.floor(R() * 1e6).toString(36), plan, x: s.x, y: s.y, side: HSU.side,
    name: HOX.defaultName(P.name, plan), door: 0, up: HOX.fresh(plan, GT), things: [] };
  if (!hoRaise(h)) { log('The house could not be built there.', '#ffb070'); return; }
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++;
  HO.list.push(h); hoClear(h); hsStop(); WFX.built(hoRects(h));
  log(`${h.name} stands. Its door opens for you alone; the sign by the door keeps its upkeep and what you lock down inside. A week's upkeep is ${p.upkeep.toLocaleString('en-GB')} gold, due after each week of play.`, '#7ee08a');
  try { snd('door.wood.close', { key: 'P' }); } catch (e) { }
  save();
}

/* ---- the door (game.js useDoor): yours opens for you; a house door has no other key offline ---- */
function hoDoorRefused(d) { const h = hoOf(d); if (!h) return null; if (P.ghost) return 'You cannot do that as a ghost.'; return null; }

/* ---- each half minute of play (game.js worldTick): visits, the weekly upkeep, the fall ---- */
function hoTick() {
  if (!HO.list.length || (typeof ONW !== 'undefined' && ONW) || !P || GT < HO.tickAt) return; HO.tickAt = GT + HO_TICK;
  for (const h of HO.list.slice()) {
    const rs = hoRects(h), d = rs.reduce((m, r) => Math.min(m, Math.hypot(Math.max(r[0] - P.x, 0, P.x - r[2]), Math.max(r[1] - P.y, 0, P.y - r[3]))), Infinity);
    if (d <= HO_VISIT && !P.ghost) HOX.visit(h.up, GT);
    const was = h.up.unpaid || 0, r = HOX.pass(h.up, GT, () => SF.count(P.bank, 'gold'), n => { SF.removeQty(P.bank, 'gold', n); });
    for (const g of r.paid) log(`A week's upkeep for ${h.name}: ${g.toLocaleString('en-GB')} gold.`, '#e8d8b0');
    if (r.fell) { hoFall(h, r.fell); continue; }
    if (r.unpaid > was) log(HOX.warning(h.up, GT) || `${h.name} owes upkeep.`, '#ffb070');
  }
}
function hoFall(h, why) {
  const items = hoOut(h), q = HOX.outside(HOX.doorOf(h.plan, h.x, h.y, h.side));
  hoRaze(h); HO.list.splice(HO.list.indexOf(h), 1);
  if (items.length) { const cont = SF.newContainer('pile'); cont.items = items; addEnt({ kind: 'corpse', pile: true, name: 'ruins of ' + h.name, x: q.x, y: q.y, cont, expires: GT + HO_RUIN_S }); }
  log(why === 'visit' ? `${h.name} stood empty too long and has fallen. What it held lies in the ruins for anyone.` : `${h.name} has fallen for want of upkeep. What it held lies in the ruins for anyone.`, '#ff6a5a');
  save();
}

/* ---- the sign ---- */
const hoInside = (h, x, y) => HOX.inside(hoRects(h), Math.floor(x), Math.floor(y));
function hoSignNear() {
  for (const h of HO.list) { if (hoInside(h, P.x, P.y)) return h; const q = HOX.outside(HOX.doorOf(h.plan, h.x, h.y, h.side)); if (Math.hypot(q.x - P.x, q.y - P.y) <= HOX.SIGN_REACH + .3) return h; }
  return null;
}
/* each frame (game.js drawOverlay): the House sign button, and the lock downs of the house you stand in */
function hoFrame(g, S) {
  if (typeof ONW !== 'undefined' && ONW) return;
  let el = $('#hosign'); const h = P && !P.ghost && !HSU.on && PANEL !== 'hosign' && PANEL !== 'hostore' ? hoSignNear() : null;
  if (!h) { if (el && !el.hidden) el.hidden = true; }
  else {
    if (!el) { el = document.createElement('button'); el.id = 'hosign'; el.type = 'button'; el.className = 'ccb sm'; document.body.appendChild(el); el.addEventListener('click', e => { e.preventDefault(); if (el.dataset.id) { HO.signFor = el.dataset.id; HO.arm = ''; HLU.on = null; uiOpen('hosign'); } }); }
    if (el.dataset.id !== h.id || el.dataset.n !== h.name) { el.dataset.id = h.id; el.dataset.n = h.name; el.textContent = 'House sign: ' + h.name; el.setAttribute('aria-label', 'Read the sign of ' + h.name); }
    if (el.hidden) el.hidden = false;
  }
  /* SBX-1c: every lock down stands in the world as itself, at its height and in the right order (src/furniture-ui.js fnShow) */
}
const hoCur = () => { const h = hoById(HO.signFor); return h && (hoInside(h, P.x, P.y) || hoSignNear() === h) ? h : null; };
const gb = n => Math.floor(n || 0).toLocaleString('en-GB');
function hoSignPanel() {
  const h = hoCur(); if (!h) return null; if (HLU.on === h.id) return ['House looks', hlPanel(h.plan, h.look, 'hllookback', hlDraft(h))];
  const p = HOX.plan(h.plan), c = HOX.condition(h.up, GT), u = h.up, wk = p.upkeep;
  const due = Math.max(0, Math.ceil((u.due - GT) / 3600)), cover = Math.floor((u.purse || 0) / wk), pack = SF.count(P.pack, 'gold'), room = HOX.prepayRoom(u);
  let s = `<div class="row"><span class="nm"><b>${esc(h.name)}</b><br><span class="note">${esc(p.n)} of ${esc(P.name)} · ${esc(c.n)}</span></span></div>`;
  s += `<div class="row"><input id="honame" maxlength="${HOX.NAME_MAX}" value="${esc(h.name)}" aria-label="House name" style="flex:1;min-width:0;background:#140d08;border:1px solid #6f5631;color:#efe2c4;border-radius:5px;font:inherit;padding:5px">${btn('honame', 'Rename')}</div>`;
  s += `<div class="acts">${btn('hostore', 'Storage (' + h.things.length + '/' + p.lockdowns + ')')}${btn('hllookopen', 'House looks…')}</div>`;
  s += '<div class="sec">Upkeep</div>';
  s += `<div class="row"><span class="nm">Weekly fee</span><span class="v">${gb(wk)} gold</span></div>`;
  s += `<div class="row"><span class="nm">Upkeep purse</span><span class="v">${gb(u.purse)} gold (${cover} week${cover === 1 ? '' : 's'})</span></div>`;
  s += `<p class="note">The next week falls due in ${due} hour${due === 1 ? '' : 's'} of play, paid from the purse, then your bank (${gb(SF.count(P.bank, 'gold'))} gold there).</p>`;
  if (c.unpaid) s += `<p class="note" style="color:#ffb070" role="alert">${c.unpaid} week${c.unpaid === 1 ? '' : 's'} unpaid: ${gb(c.owed)} gold.${c.days !== null ? ' It falls in ' + c.days + ' days of play.' : ''}</p><div class="acts">${btn('hopay', 'Pay ' + gb(c.owed) + ' gold from your pack')}</div>`;
  if (room > 0 && pack > 0) s += `<div class="acts">${btn('hoprepay', 'Fill the purse (' + gb(Math.min(room, pack)) + ' gold)')}</div>`;
  s += `<p class="note">The purse takes up to ${HOX.prepayWeeks} weeks ahead, from your backpack. A house falls after ${HOX.unpaidFall} unpaid weeks, or ${HOX.visitFall} days of play without a visit; what it held then lies in its ruins for anyone. The clocks run only while you play.</p>`;
  s += '<div class="sec">Take it down</div>';
  s += `<div class="acts">${btn('hodemolish', HO.arm === 'down' ? 'Yes: take the house down' : 'Take the house down…', {}, HO.arm === 'down' ? 'ac' : '')}</div>`;
  s += '<p class="note">You get the deed back, with the purse and everything locked down (what does not fit in your pack is left at the door).</p>';
  return ['House sign', s];
}
/* a new look: the house is raised again where it stands, its door as it was and what it holds untouched (src/houselooks.js) */
function hoLook(h, look) {   // one deed from the backpack for every new choice, all or nothing (as the server does)
  if (HOX.lookKey(look) === HOX.lookKey(h.look)) return true;
  const was = h.look, need = HOX.lookDeeds(h.plan, was, look), used = need.map(id => P.pack.items.find(i => i.id === id)), miss = need.filter((_, n) => !used[n]);
  if (miss.length) { log(`You need ${miss.map(id => SF.ITEMS[id].n).join(', ')} in your backpack. Crafters make them.`, '#ffb070'); return false; }
  h.door = h.rec && h.rec.door && h.rec.door.open ? 1 : 0; hoRaze(h); if (look) h.look = look; else delete h.look;
  if (!hoRaise(h)) { if (was) h.look = was; else delete h.look; hoRaise(h); return false; }
  if (used.length) { P.pack.items = P.pack.items.filter(i => !used.includes(i)); P.pack.ver++; }
  log(used.length ? `The deed${used.length > 1 ? 's are' : ' is'} used up. The house has its new look.` : 'The house has its new look.', '#7ee08a'); save(); return true;
}
/* what may go into a house: the realm's rule (goods only, tradeable, empty), and not something you wear */
function hoStoreRefusal(it) {
  const why = HOX.storeItemRefusal(it, it && SF.ITEMS[it.id]); if (why) return why;   // the realm's rule (MP-08h-04)
  if (Object.values(P.equip || {}).includes(it)) return 'Take it off first.';
  return null;
}
function hoStorePanel() {
  const h = hoCur(); if (!h) return null; const p = HOX.plan(h.plan), inside = hoInside(h, P.x, P.y), c = HOX.condition(h.up, GT);
  let s = `<p class="note">Lock downs ${h.things.length}/${p.lockdowns}. A lock down stays where you stood when you set it down; it can then be moved, raised, lowered and turned (or use Decorate in the house).${c.noNewLockdowns ? ' The house owes three weeks of upkeep: nothing more can be locked down until it is paid.' : ''}</p>`;
  if (!inside) s += '<p class="note">Step inside to set things down or take them up.</p>';
  if (inside && typeof libTomes === 'function') for (const t of libTomes()) s += `<div class="sec">Rune library <span class="note">${SF.MAGERY.tomeRunes(t).length} place${SF.MAGERY.tomeRunes(t).length === 1 ? '' : 's'} · ${SF.MAGERY.chargesText(t)}</span></div><div class="acts">${btn('mtome', 'Open', { u: t.uid }, 'ac')}</div>`;   // SBX-2: a locked-down rune tome within reach
  s += h.things.map((t, i) => `<div class="row">${rowIcon(t.it)}<span class="nm">${esc(iname(t.it))}</span>${inside ? btn('horelease', 'Release', { i }) : ''}</div>` + (inside && SF.FURN && typeof fnArrangeBtns === 'function' ? `<div class="acts">${fnArrangeBtns(t.it, 'hoarrange', { i })}</div>` : '')).join('') || '<p class="note">Nothing is locked down yet.</p>';
  if (inside && !c.noNewLockdowns && h.things.length < p.lockdowns) {
    const goods = P.pack.items.filter(it => it && !hoStoreRefusal(it));
    s += '<div class="sec">From your backpack</div>' + (goods.map(it => `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${btn('hodown', 'Lock down', { u: it.uid })}</div>`).join('') || '<p class="note">Nothing in your backpack can be locked down.</p>');
  }
  s += `<div class="acts">${btn('hosignback', 'Back to the sign')}</div>`;
  return ['House storage', s];
}
function hoRename() { const h = hoCur(), el = $('#honame'); if (!h || !el) return; h.name = HOX.cleanName(el.value, h.name); log(`The sign now reads ${h.name}.`, '#7ee08a'); save(); renderPanel(true); }
function hoPay() { const h = hoCur(); if (!h) return; const g = HOX.payArrears(h.up, SF.count(P.pack, 'gold')); if (!g) return log('You do not carry enough gold for every unpaid week.', '#ffb070'); SF.removeQty(P.pack, 'gold', g); log(`You pay ${gb(g)} gold of upkeep. ${h.name} is well kept again.`, '#7ee08a'); snd('loot.coin'); save(); renderPanel(true); }
function hoPrepay() { const h = hoCur(); if (!h) return; const g = Math.min(HOX.prepayRoom(h.up), SF.count(P.pack, 'gold')); if (!(g > 0)) return; SF.removeQty(P.pack, 'gold', g); h.up.purse = (h.up.purse || 0) + g; log(`You put ${gb(g)} gold in the upkeep purse.`, '#7ee08a'); snd('loot.coin'); save(); renderPanel(true); }
function hoDown(u) {
  const h = hoCur(); if (!h || !hoInside(h, P.x, P.y)) return; const p = HOX.plan(h.plan), it = P.pack.items.find(i => i.uid === +u); if (!it) return;
  if (HOX.condition(h.up, GT).noNewLockdowns) return log('The house owes three weeks of upkeep: nothing more can be locked down until it is paid.', '#ffb070');
  if (h.things.length >= p.lockdowns) return log(`This house holds ${p.lockdowns} lock downs.`, '#ffb070');
  const why = hoStoreRefusal(it); if (why) return log(why, '#ffb070');
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++; h.things.push({ it, x: Math.round(P.x * 100) / 100, y: Math.round(P.y * 100) / 100 });
  log(`You lock down ${iname(it)}.`, '#e8d8b0'); hoFurn(h); save(); renderPanel(true);
}
function hoRelease(i) {
  const h = hoCur(); if (!h || !hoInside(h, P.x, P.y)) return; const t = h.things[+i]; if (!t) return;
  const kept = { fr: t.it.fr, fz: t.it.fz }; if (SF.FURN) SF.FURN.unplace(t.it);   // SBX-1c: no height in a pack
  const r = SF.addItem(P.pack, t.it, cap()); if (!r.ok) { for (const k of ['fr', 'fz']) if (kept[k] !== undefined) t.it[k] = kept[k]; return log('Your pack is full: ' + r.reason + '.', '#ffb070'); }
  h.things.splice(+i, 1); log(`You take up ${iname(t.it)}.`, '#e8d8b0'); hoFurn(h); save(); renderPanel(true);
}
/* SBX-1a: turn a locked-down piece one facing on, or nudge it a quarter pace (k: 'turn' or a SF.FURN.DIRS key), the realm's rules.
   SBX-1c: any lock down; fine: the decorator's small steps; k 'up' / 'down' raises or lowers it (SF.FURN.Z). quiet (the decorator,
   src/decorate-ui.js): the refusal is returned rather than logged, and the save waits for a pause in the clicking. */
let hoSaveT = 0;
function hoArrange(i, k, fine, quiet) {
  const h = hoCur() || HO.list.find(o => hoInside(o, P.x, P.y)), F = SF.FURN; if (!h || !F) return 'You are not in your house.'; const t = h.things[+i]; if (!t) return 'That is not locked down here.';
  const no = m => { if (!quiet) log(m, '#ffb070'); return m; };
  const why = F.arrangeRefusal({ role: 'owner', inside: hoInside(h, P.x, P.y), near: Math.hypot(t.x - P.x, t.y - P.y) <= HOX.STORE.REACH, it: t.it }); if (why) return no(why);
  if (k === 'turn') { const fr = F.turned(t.it); if (fr === F.facing(t.it)) return no('It looks the same from every side.'); if (fr) t.it.fr = fr; else delete t.it.fr; }
  else if (k === 'up' || k === 'down') { const z = F.lifted(F.height(t.it), k, fine); if (z === null) return no(k === 'up' ? 'It will go no higher.' : 'It is on the floor.'); F.setHeight(t.it, z); }
  else { const to = F.nudged((tx, ty) => HOX.inside(hoRects(h), tx, ty), t.x, t.y, k, fine); if (!to) return no('It will not go any further that way.'); t.x = to.x; t.y = to.y; }
  hoFurn(h);
  if (quiet) { clearTimeout(hoSaveT); hoSaveT = setTimeout(() => { try { save(); } catch (e) { console.error(e); } }, 1500); } else { save(); renderPanel(true); }
  return null;
}
function hoDemolish() {
  const h = hoCur(); if (!h) return; if (HO.arm !== 'down') { HO.arm = 'down'; return renderPanel(true); } HO.arm = '';
  const q = HOX.outside(HOX.doorOf(h.plan, h.x, h.y, h.side)), left = [];
  hoRaze(h); HO.list.splice(HO.list.indexOf(h), 1);
  for (const it of [SF.newItem(HOX.deedId(h.plan), 1)].concat(h.up.purse > 0 ? [SF.newItem('gold', Math.floor(h.up.purse))] : [], hoOut(h))) { const r = SF.addItem(P.pack, it, cap()); if (!r.ok) left.push(it); }
  if (left.length) { const cont = SF.newContainer('pile'); cont.items = left; addEnt({ kind: 'corpse', pile: true, name: 'dropped items', x: q.x, y: q.y, cont, expires: GT + HO_RUIN_S }); }
  closePanel(); log(`You take ${h.name} down. The deed is back in your backpack${left.length ? '; what did not fit lies at the door' : ''}.`, '#e8d8b0'); save();
}

/* ---- Oswin Marl, master builder (mynoc-people.js mypTalk), offline ---- */
function hoArchitect(n) { if (typeof ONW !== 'undefined' && ONW) return false; if (P.ghost) return false; P.talkTo = n; uiOpen('hoarch'); return true; }
const hoPlans = () => Object.keys(HOX.PLANS).filter(k => !HOX.PLANS[k].later);
function hoArchPanel() {
  const n = P.talkTo; if (!npcAvail(n) || n.role !== 'architect' || dist(n, P) > 4) return null;
  let s = `<p class="note">“Open ground out in the wilds, friend: away from the towns, the roads, the camps and anything people gather. Unroll the deed where you mean to build and the plans will tell you if the land will take it. One house to a name, and a house wants its upkeep.”</p><div class="note">${gb(SF.count(P.pack, 'gold'))} gold in your pack · ${gb(SF.count(P.bank, 'gold'))} in the bank${HO.list.length ? ' · you own ' + esc(HO.list[0].name) : ''}</div>`;
  for (const k of hoPlans()) { const p = HOX.PLANS[k], f = p.foot.S; const w = Math.max(...f.map(r => r[0] + r[2])), d = Math.max(...f.map(r => r[1] + r[3]));
    s += `<div class="row"><span class="nm">${esc(p.n)} deed<br><span class="note">${w} × ${d} paces · ${p.lockdowns} lock downs · upkeep ${gb(p.upkeep)} a week</span></span><span class="v">${gb(p.price)} g</span>${btn('hobuy', 'Buy', { k })}</div>`; }
  s += `<div class="row"><span class="nm">Surveyor's rod<br><span class="note">shows where any house may stand</span></span><span class="v">${HOX.SURVEY_PRICE} g</span>${btn('hobuy', 'Buy', { k: 'rod' })}</div>`;
  const deeds = P.pack.items.filter(it => HOX.planOfDeed(it.id));
  if (deeds.length) s += `<p class="note">Deeds you carry (bought back for ${Math.round(HOX.BUYBACK_RATE * 100)} %):</p>` + deeds.map(it => `<div class="row"><span class="nm">${esc(SF.itemName(it))}</span><span class="v">${gb(HOX.buyBack(HOX.planOfDeed(it.id)))} g</span>${btn('hosell', 'Sell', { u: it.uid })}</div>`).join('');
  return ['Beam & Measure', s];
}
function hoPayGold(price) { const a = SF.count(P.pack, 'gold'), b = SF.count(P.bank, 'gold'); if (a + b < price) return false; const x = Math.min(a, price); if (x) SF.removeQty(P.pack, 'gold', x); if (price - x) SF.removeQty(P.bank, 'gold', price - x); return true; }
function hoBuy(k) {
  const n = P.talkTo; if (!npcAvail(n) || n.role !== 'architect' || dist(n, P) > 4) return;
  const rod = k === 'rod', p = rod ? null : HOX.plan(k); if (!rod && (!p || p.later)) return;
  const id = rod ? HOX.SURVEY_ROD : HOX.deedId(k), price = rod ? HOX.SURVEY_PRICE : p.price;
  /* QA v0.311 P2 (as the server's buyDeed): the backpack must carry the deed once the coins paid from it are gone; checked first */
  const fp = Math.min(SF.count(P.pack, 'gold'), price), room = SF.EQ.capFor(P).kg - (SF.containerKg(P.pack) - fp * SF.ITEMS.gold.kg);
  if (SF.ITEMS[id].kg > room + 1e-9 && SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold') >= price) return log('Too heavy to carry.', '#ffb070');
  if (!hoPayGold(price)) return log(`${rod ? 'The rod' : 'That deed'} costs ${gb(price)} gold (pack and bank together).`, '#ffb070');
  SF.addItem(P.pack, SF.newItem(id, 1));
  say(n, rod ? 'Plant it and look: green, the land will take a house; red, it will not.' : 'Build it square and keep it in repair.'); log(`You buy ${rod ? "a surveyor's rod" : 'a ' + p.n.toLowerCase() + ' deed'} for ${gb(price)} gold.`, '#ffe08a'); snd('loot.coin'); save(); renderPanel(true);
}
function hoSell(u) {
  const n = P.talkTo, it = P.pack.items.find(i => i.uid === +u), k = it && HOX.planOfDeed(it.id); if (!k || !npcAvail(n) || n.role !== 'architect' || dist(n, P) > 4) return;
  /* the server's number (SF_HOUSING.buyBack, economy.ts deedBack): 70 % of the plan's price, outside the keeper's purse and the market.
     Never a deed for less than its worth: anything but a whole positive sum refuses the sale and keeps the deed (bug 2026-12-14: 1 gold) */
  const g = HOX.buyBack(k); if (!Number.isSafeInteger(g) || g <= 0) return log('Oswin cannot price that deed. Keep it.', '#ffb070');
  const heavy = SF.EQ.payRefused(P, it, 1, g); if (heavy) return log(heavy, '#ffb070');   // QA 12-17 F3 ('refuse' policy only)
  P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++; const paid = SF.EQ.payGold(P, g);   // never past the carrying limit: the overflow goes to the bank
  log(`Oswin buys the deed back for ${gb(g)} gold.`, '#ffe08a'); if (paid.bank) log(SF.EQ.payNote(paid), '#ffe08a'); snd('loot.coin'); save(); renderPanel(true);
}

/* ---- the save (format 11: `houses`) ---- */
function hoSave() { return HO.list.map(h => ({ id: h.id, plan: h.plan, x: h.x, y: h.y, side: h.side, name: h.name, door: h.rec && h.rec.door && h.rec.door.open ? 1 : 0, up: Object.assign({}, h.up), things: h.things.map(t => ({ x: t.x, y: t.y, it: t.it })), ...(h.look ? { look: h.look } : {}) })); }
function hoScan(scan) { for (const h of HO.list) for (const t of h.things) scan(t.it); }
function hoLoad(rows) {
  for (const h of HO.list.slice()) hoRaze(h); HO.list = []; HO.tickAt = 0;
  for (const v of Array.isArray(rows) ? rows : []) {
    if (!v || typeof v.id !== 'string' || !HOX.plan(v.plan) || HOX.plan(v.plan).later || !HOX.SIDES.includes(v.side) || !Number.isInteger(v.x) || !Number.isInteger(v.y) || HO.list.length >= HOX.MAX_PER_ACCOUNT) continue;
    const up = Object.assign(HOX.fresh(v.plan, GT), v.up && typeof v.up === 'object' ? v.up : {}); for (const k of ['placed', 'at', 'due', 'unpaid', 'purse', 'visited']) if (!Number.isFinite(up[k])) up[k] = HOX.fresh(v.plan, GT)[k]; if (up.retry !== null && !Number.isFinite(up.retry)) up.retry = null;
    const things = (Array.isArray(v.things) ? v.things : []).filter(t => t && t.it && SF.ITEMS[t.it.id] && Number.isFinite(t.x) && Number.isFinite(t.y));
    const h = { id: v.id, plan: v.plan, x: v.x, y: v.y, side: v.side, name: HOX.cleanName(v.name, 'A house'), door: v.door ? 1 : 0, up, things }, look = HOX.cleanLook(v.plan, v.look); if (look) h.look = look;   // look: additive (src/houselooks.js); a save from before looks has none
    if (hoRaise(h)) HO.list.push(h);
    else if (things.length) { const q = HOX.outside(HOX.doorOf(h.plan, h.x, h.y, h.side)), cont = SF.newContainer('pile'); cont.items = hoOut(h); addEnt({ kind: 'corpse', pile: true, name: 'dropped items', x: q.x, y: q.y, cont, expires: GT + HO_RUIN_S }); }   // never lose what it held
  }
}

Object.assign(PANELS, { hoarch: hoArchPanel, hosign: hoSignPanel, hostore: hoStorePanel });
Object.assign(ACT, { hobuy: d => hoBuy(d.k), hosell: d => hoSell(d.u), honame: hoRename, hopay: hoPay, hoprepay: hoPrepay, hodemolish: hoDemolish,
  hostore: () => { HO.arm = ''; uiOpen('hostore'); }, hosignback: () => uiOpen('hosign'), hodown: d => hoDown(d.u), horelease: d => hoRelease(d.i), hoarrange: d => hoArrange(d.i, d.k) });
if (window.__SF) Object.assign(window.__SF, { HO, hoMask, hoCheck, hoPlace, hoRaise, hoRaze, hoTick, hoFall, hoSave, hoLoad, hoSignNear, hoSignPanel, hoStorePanel, hoArchPanel, hoLook, hoBuy, hoSell, hoDown, hoRelease, hoArrange, hoFurn, hoDemolish, hoPay, hoPrepay, LIB, libTomes, tomeOf, isLib, PANELS });   // SBX-2: the rune libraries (src/magic.js)
