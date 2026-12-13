/* ================= SIMULATION TIERS (Living World phase 6, v0.34; master spec §25) =================
   Replaces the phase 3 stopgap (idle creatures beyond 80 m thought at a quarter rate) with the spec's three tiers. The pure
   rules are in src/world.js (SIM.tierOf, SIM.tierRadii, SIM.tierDue); this file decides each actor's tier every step, just
   before its controller runs (the dispatch in update(), src/game.js), and hands the controller the time it should simulate:
     · A (local, within the screen plus a margin, never less than 40 m): every step, as before.
     · B (regional, out to 120 m or A + 60 m): one step in four, staggered by id, with the skipped time handed over. Off screen,
       so the coarser movement is never seen.
     · C (distant): not stepped. A creature holds where it is (its spawner, camp and region bookkeeping carry on, and it is
       saved like any other). A townsperson's day goes on abstractly: when it comes back into range its needs catch up on the
       hours it missed and it stands where its schedule has taken it (lifeResume, the same rule as after a load), unless that
       spot is near the player, in which case it walks there.
   Always tier A, whatever the distance: the player, pets, summons and the hireling (they follow the player), quest creatures,
   developer travellers, and anyone busy: a creature that is fighting, chasing, fleeing, hurt, poisoned, on a camp sortie or
   following one, on a raid (v0.46); an NPC that is knocked down, fighting, hurt or poisoned. So a fight never runs at a reduced rate.
   Never below B: the guards (they must answer a fight in their town) and the travelling merchant (his journey is the content).
   An actor's id, state and position never change on a tier change except by that schedule rule, so nothing is duplicated:
   the tests move the player across the world and check the registry, the spawner counts and the actor list.
   Disable with ?tiers=off (every actor at full detail, for comparison; creatures off screen still keep the AI pace, MON_PACE in
   src/game.js; add ?pace=off for every actor every step). */
const TIER = { on: !/[?&#]tiers=off\b/.test(location.search + location.hash), radii: { a: SIM.TIER.A, b: SIM.TIER.B }, view: 0,
  counts: { A: 0, B: 0, C: 0, busy: 0 }, last: { A: 0, B: 0, C: 0, busy: 0 }, seen: -1, woke: 0, placed: 0, walked: 0 };
const TIER_FIXED = { player: 1, pet: 1, summon: 1, hireling: 1 };
/* dozing (weak-device pass, docs/qa/CLIENT_SIM_PASS.md): a tier C actor costs nothing to simulate, but deciding that it is still
   tier C (simAdopt, tierBusy, the distance, the counts) ran for each of ~3,300 of them every step and was most of the offline
   step. A calm tier C actor well beyond radius B (by `slack` metres) now dozes: the update loop skips it until something that
   could change its tier changes. Every second step (staggered by id) it is asked tierBusy, the same question tierStep asks, so
   an attack, a call for help, a hurt or poison wakes it at most one step (50 ms) later than before; and the whole world wakes
   for a full check (a new `ep`) when the player has moved `slack` metres from where the last full check was made (walking, a
   teleport, stairs, a gate), when the tier radii change (screen size), and when the spatial index is rebuilt. A dozing actor
   does not move, so its position is not copied for interpolation (simStep) nor re-filed in the spatial index (ecoGridSync).
   ?doze=off checks every actor every step, as before. */
const TIER_DOZE = { on: !/[?&#]doze=off\b/.test(location.search + location.hash), ep: 0, slack: 8, px: NaN, py: NaN, ra: 0, rb: 0, sweeps: 0, skipped: 0 };
/* once a step, before the actors run: the counts start afresh, radius A is measured, and the doze epoch moves on when it must */
function tierBegin() {
  if (TIER.seen !== ECOS.stepN) { TIER.seen = ECOS.stepN; TIER.last = TIER.counts; TIER.counts = { A: 0, B: 0, C: 0, busy: 0 }; if (ECOS.stepN % 20 === 1 || !TIER.view) tierMeasure(); }
  const D = TIER_DOZE; if (!TIER.on || !D.on || !P) { D.ep++; return -1; }
  const R = TIER.radii, dx = P.x - D.px, dy = P.y - D.py;
  if (!(dx * dx + dy * dy <= D.slack * D.slack) || R.a !== D.ra || R.b !== D.rb) { D.ep++; D.px = P.x; D.py = P.y; D.ra = R.a; D.rb = R.b; D.sweeps++; }
  return D.ep;
}
/* the update loop's check for a dozing actor: true skips it this step (it stays tier C); false sends it through tierStep */
function tierDozes(e) {
  if (((ECOS.stepN + (e.id | 0)) & 1) === 0 && (e.dev || e.quest || tierBusy(e))) { e._dz = -1; return false; }
  TIER.counts.C++; TIER_DOZE.skipped++; return true;
}
/* radius A follows the camera: the farthest visible corner (with the same margins the renderer culls by) plus SIM.TIER.margin */
function tierMeasure() {
  if (typeof cv === 'undefined' || !cv.width) return;
  const vw = cv.width / DP, vh = cv.height / DP; TIER.view = SIM.viewRadius(vw / 2 + 100, vh / 2 + 120, HW, HH); TIER.radii = SIM.tierRadii(TIER.view);
}
function tierBusy(e) {
  if (e.kind === 'mon') return e.state !== 'idle' || !!e.target || !!e.sortie || !!e.raid || !!(e.leader && e.leader.sortie) || e.hp < e.max || !!e.poison;
  if (e.kind === 'npc') return !!e.downed || !!e.foe || GT - (e.lastCombat ?? -99) < 6 || !!e.poison || (e.max > 0 && e.hp < e.max);
  return false;
}
/* the time the actor's controller should simulate this step: dt (A), the gathered time on its B turn, or 0 */
function tierStep(e, dt) {
  if (TIER.seen !== ECOS.stepN) tierBegin();
  if (!TIER.on || !P || e === P) return dt;
  let t, d = 0;
  if (TIER_FIXED[e.archetype] || e.dev || e.quest) t = 'A';
  else if (tierBusy(e)) { t = 'A'; TIER.counts.busy++; }
  else {
    d = Math.hypot(e.x - P.x, e.y - P.y); t = SIM.tierOf(d, e.tier, TIER.radii);
    if (t === 'C' && (e.archetype === 'guard' || e.archetype === 'adventurer' || (typeof LIFE !== 'undefined' && LIFE.trader === e))) t = 'B';
  }
  const prev = e.tier; e.tier = t; TIER.counts[t]++;
  if (prev === 'C' && t !== 'C') { e._px = e.x; e._py = e.y; tierWake(e); }   // a dozer's interpolation start was not kept up
  if (t === 'C') { if (prev !== 'C') e.tierAt = GT; e._acc = 0;
    if (TIER_DOZE.on && d > TIER.radii.b + TIER_DOZE.slack) { e._dz = TIER_DOZE.ep; } return 0; }
  if (t === 'A') { const a = (e._acc || 0) + dt; e._acc = 0; return a; }
  e._acc = (e._acc || 0) + dt; if (!SIM.tierDue('B', ECOS.stepN, e.id)) return 0;
  const a = Math.min(e._acc, .5); e._acc = 0; return a;   // a long gap (just left A or C) is not replayed as one big step
}
/* back from tier C. Creatures simply carry on. A townsperson catches up on its day. */
function tierWake(e) {
  TIER.woke++; const L = e.life; if (!L || e.dev || L.prof === 'trader' || typeof lifeResume !== 'function') return;
  const away = Math.max(0, GT - (e.tierAt ?? GT)); if (away > 0 && WS) L.needs = SIM.needsTick(L.needs, away / WS.clock.secondsPerHour(), L.doing);
  const x = e.x, y = e.y; lifeResume(e);
  if (Math.hypot(e.x - P.x, e.y - P.y) <= TIER.radii.a + SIM.TIER.hyst) { e.x = x; e.y = y; e._px = x; e._py = y; L.goal = null; L.thinkAt = 0; e.nav = null; TIER.walked++; }   // never appear in view: walk there instead
  else if (e.x !== x || e.y !== y) TIER.placed++;
}
function tierInspect(e) { return e && e !== P ? { tier: e.tier || '—', tierWhy: TIER_FIXED[e.archetype] || e.dev || e.quest ? 'always local' : tierBusy(e) ? 'busy: local' : 'distance ' + (P ? Math.hypot(e.x - P.x, e.y - P.y).toFixed(0) : '?') + ' m' } : {}; }

/* ================= Phase 6 step 2 (v0.43): creature remains through a reload =================
   Remains keep their loot, their carving state and their time left through a save and reload, so a reload neither rolls the loot
   again nor empties a body you were about to loot (§20). Saved as validated rows in the save's `remains` (additive; SIM.remainsRows:
   one row per key, known species and items only, never an expired body, at most REMAINS_MAX). Item uids are counted by the save. */
const REMAINS_MAX = 400;
const REMAINS = { restored: 0, dropped: {} };
function remainsOf() { return ents.filter(c => c.kind === 'corpse' && c.mon && !c.gone && c.cont && c.expires > GT); }
function remainsSave() {
  return remainsOf().slice(-REMAINS_MAX).map(c => ({ key: c.rkey || (c.rkey = 'r' + c.id + '@' + Math.round(c.t0 ?? GT)), type: c.mon, name: c.name, x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10,
    left: Math.round((c.expires - GT) * 10) / 10, items: c.cont.items, skinned: !!c.skinned, killer: c.killer || null, killKind: c.killKind || null, advKill: c.advKill || null, sect: c.sect || 0, gear: c.gear || null }));
}
function remainsLoad(rows) {
  REMAINS.restored = 0; REMAINS.dropped = {}; if (!rows) return;
  const res = SIM.remainsRows(rows, { validType: t => !!MON[t], validItem: it => !!SF.ITEMS[it.id] && it.qty > 0 && Number.isFinite(it.uid), max: REMAINS_MAX });
  for (const r of res.rows) { const cont = SF.newContainer('corpse'); cont.items = r.items;
    addEnt({ kind: 'corpse', mon: r.type, rkey: r.key, sect: r.sect || 0, t0: GT - 9, killer: r.killer, killKind: r.killKind, name: typeof r.name === 'string' ? r.name : MON[r.type].n + ' remains', x: r.x, y: r.y, cont, expires: GT + r.left,
      skinned: r.skinned || !MON[r.type].skin, gear: r.gear || null, advKill: r.advKill || undefined, advDone: undefined }); REMAINS.restored++; }
  REMAINS.dropped = res.dropped;
}
function remainsScan(scan) { for (const c of remainsOf()) c.cont.items.forEach(scan); }
