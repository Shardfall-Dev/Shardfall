/* ================= NPC HEALING AND RECOVERY (Living World phase 7, step 3, v0.85; master spec §18, §29 G) =================
   Until now a hurt townsperson simply ticked back up wherever they stood, and nobody looked after anybody. Now:
     · Rest heals, work heals slowly (SIM.recoverRate): asleep, at home, at the inn or being treated a person recovers about four
       times as fast as at work, and on the road slower still. The adventurers already rested like this (src/adventurers.js).
     · Seeing the healer (SIM.needsCare): a townsperson or a guard below half health, or poisoned, leaves the day's routine as soon
       as no creature is in sight and walks to the town's healer (Brother Lune, Old Rowan, Sister Moira, Mynoc's Quiet Ward),
       or home to bed in a town without one, and stays until nine tenths. The guards of the four towns do the same between fights.
     · Medics treat people (SIM.tendPick): the town healers at their posts (First Aid at 80/80, the bandages are their trade), Hale
       the caravan guard (he patches up Tobin and himself after a raid), and the healer adventurer, who in town walks over to anyone
       hurt nearby. One bandage every few seconds on the player's First Aid rules (SF.firstAidResolve): poison is cured first.
     · Never during a fight: nobody treats or is treated while blows are being exchanged (lastCombat within 6 s).
   Its dice are its own seeded stream (SIM.stream(seed, 'recovery')), so it shifts no other system's random numbers. Nothing is saved:
   health already is. ?rec=off restores the old flat regeneration and leaves everyone to it. */

const REC = { on: !/[?&#]rec=off\b/.test(location.search + location.hash), cfg: SIM.REC_CFG, at: 0, healers: null,
  stats: { treated: 0, cured: 0, failed: 0, hp: 0, seekers: 0, visits: 0, recovered: 0, byHale: 0, byAdv: 0, byHealer: 0 } };
const recR = () => (REC.rng || (REC.rng = SIM.stream(WS ? WS.seed : 1, 'recovery')))();
const recFight = e => GT - (e.lastCombat ?? -99) < 6 || !!e.foe;
const recLive = e => !!e && !e.gone && !e.npcDead && !e.ghost && !e.downed && e.max > 0 && e.hp > 0;

/* ---------- the town healers (found once: an NPC with the healer role within 90 m of a town's centre) ---------- */
function recHealers() {
  if (REC.healers) return REC.healers; REC.healers = {};
  for (const t in LIFE_TOWNS) { const G = lifeTownGeo(t); if (!G) continue; let best = null, bd = 90;
    for (const h of ents) { if (h.kind !== 'npc' || h.role !== 'healer' || h.gone) continue; const d = Math.hypot(h.x - G.center.x, h.y - G.center.y); if (d < bd) { bd = d; best = h; } }
    if (best) REC.healers[t] = best; }
  return REC.healers;
}
const recHealerOf = town => { const h = recHealers()[town]; return h && !h.gone && !h.npcDead ? h : null; };

/* ---------- how fast a person heals out of combat (src/npcfight.js npcCombatTick asks; the old flat rate with ?rec=off) ---------- */
function recRegen(e) {
  if (!REC.on) return e.max * .004;
  const L = e.life, home = L && L.home && Math.hypot(L.home.x - e.x, L.home.y - e.y) < 3;
  const rest = !!L && (L.doing === 'sleep' || L.doing === 'heal' || L.doing === 'eat' || home || (L.seek && L.seek.at && GT - L.seek.at < 8));
  const road = !!L && (L.prof === 'trader' ? L.phase === 'travel' : !!L.escort && LIFE.trader && LIFE.trader.life && LIFE.trader.life.phase === 'travel');
  return e.max * SIM.recoverRate({ rest, road, fight: false, poisoned: !!e.poison }, REC.cfg);
}

/* ---------- a person seeks care (lifeThink and guardThink ask first; true: this thought is spoken for) ---------- */
function recSeek(e) {
  if (!REC.on) return false; const L = e.life; if (!L || L.escort || L.prof === 'trader' || e.dev) return false;
  const need = recLive(e) && !recFight(e) ? SIM.needsCare({ hp: e.hp, max: e.max, poisoned: !!e.poison, seeking: !!L.seek }, REC.cfg) : null;
  if (!need) { if (L.seek) { L.seek = null; REC.stats.recovered++; if (L.goal && L.goal.act === 'heal') { L.goal = null; L.mind.act = null; } L.doing = 'idle'; } return false; }
  if (lifeDanger(e, 12)) return false;   // a creature in sight: shelter first (the routine's own danger response)
  const h = recHealerOf(L.town);
  if (!L.seek) { L.seek = { since: GT, to: h ? h.actorId : 'home' }; REC.stats.seekers++; if (P && dist(e, P) < 16) say(e, h ? pick(['I need a healer.', 'Off to see ' + h.name.split(',')[0] + '.', 'That needs seeing to.']) : pick(['I need to lie down.', 'Home to rest, I think.'])); }
  const spot = h ? lifeSpot(e, { x: h.x, y: h.y }, 1.8, e.id) : L.home;
  if (!L.goal || L.goal.act !== 'heal') { L.goal = { act: 'heal', place: h ? 'healer' : 'home', x: spot.x, y: spot.y, key: 'heal@' + (h ? 'healer' : 'home'), near: h || null }; L.doing = 'walk'; L.mind.act = L.goal.key; L.mind.at = GT; L.mind.why = (need === 'cure' ? 'poisoned' : 'hurt (' + Math.round(e.hp / e.max * 100) + '%)') + ': ' + (h ? 'to the healer' : 'home to rest'); lifeGo(e, L.goal); }
  else if (Math.hypot(L.goal.x - e.x, L.goal.y - e.y) < 2.6) { if (L.doing !== 'heal') { L.doing = 'heal'; REC.stats.visits++; L.seek.at = GT; } }
  else if (!e.nav || e.nav.state === 'done' || e.nav.state === 'failed') lifeGo(e, L.goal);
  return true;
}
/* guards: the same, between fights and never at night on watch duty far from the healer */
function recGuardSeek(e) { return !e.life.escort && recSeek(e); }

/* ---------- medics ---------- */
/* who may treat whom: { e, heal, ana, range, walk, bandages(): count or Infinity, use(), why } */
function recMedics() {
  const out = [], H = recHealers();
  for (const t in H) { const h = H[t]; if (h && !h.gone && !h.npcDead) out.push({ e: h, heal: REC.cfg.healerSkill, ana: REC.cfg.healerSkill, range: REC.cfg.tendRange + 1, walk: false, inf: true, by: 'byHealer' }); }
  const hale = typeof AMB !== 'undefined' && LIFE.escort; if (hale && recLive(hale)) out.push({ e: hale, heal: 60, ana: 60, range: REC.cfg.tendRange, walk: false, inf: true, self: true, by: 'byHale' });
  if (typeof ADV !== 'undefined') for (const a of ADV.list) if (a.adv && a.adv.style === 'healer' && recLive(a) && !a.adv.crim && (a.adv.mode === 'town' || a.adv.mode === 'exp')) out.push({ e: a, heal: skOf(a, 'healing'), ana: skOf(a, 'anatomy'), range: REC.cfg.tendRange, walk: a.adv.mode === 'town', inf: false, by: 'byAdv' });
  return out;
}
/* the people a medic could treat: townsfolk, guards, the merchant and escort, adventurers (lawful), and the medic itself if it may */
function recPatients(m) {
  const me = m.e, out = [], look = m.walk ? REC.cfg.look : m.range + 1;
  ECOS.grid.query(me.x, me.y, look, o => {
    if (o.kind !== 'npc' || o.gone || o.dev || (o === me && !m.self) || !recLive(o)) return; if (o.adv && o.adv.crim) return;   // outlaws get no care
    if (!o.life && !o.adv && o !== LIFE.trader) return; if (o.hp >= o.max && !o.poison) return;
    out.push({ id: o.actorId || o.id, ent: o, hp: o.hp, max: o.max, d: o === me ? 0 : dist(o, me), poisoned: !!o.poison, fight: recFight(o) }); });
  return out;
}
function recTend(m, c) {
  const me = m.e, o = c.ent; if (!m.inf && advCount(me, 'bandage') <= 0) return false;
  if (!m.inf) SF.removeQty(me.pack, 'bandage', 1);
  const kind = o.poison ? 'cure' : 'heal', r = SF.firstAidResolve({ kind, heal: m.heal, ana: m.ana, slips: 0, missing: o.max - o.hp }, recR);
  me.recAt = GT + REC.cfg.tendGap; faceToward(me, o.x, o.y); if (o !== me) faceToward(o, me.x, me.y);
  if (!r.success) { REC.stats.failed++; if (P && dist(me, P) < 18) floater(o.x, o.y, 'no effect', '#c8c8c8'); return true; }
  REC.stats.treated++; REC.stats[m.by]++;
  if (kind === 'cure') { o.poison = null; REC.stats.cured++; if (P && dist(me, P) < 18) floater(o.x, o.y, 'cured', '#7ee08a'); }
  else { const b = o.hp; o.hp = Math.min(o.max, o.hp + r.amount); REC.stats.hp += o.hp - b; if (P && dist(me, P) < 18) floater(o.x, o.y, '+' + Math.round(o.hp - b), '#7ee08a'); }
  if (P && dist(me, P) < 16 && GT > (me.recSayAt || 0)) { me.recSayAt = GT + 14; say(me, o === me ? pick(['Just a scratch.', 'Hold still, hands…']) : pick(['Hold still.', 'This will sting.', 'There. Rest a while.', 'Keep that clean.'])); }
  sndAt('item.bandage', o, { gain: .4 });
  simEmit('ActorHealed', { actor: aidOf(o), source: aidOf(me), amount: Math.round(r.amount || 0), x: o.x, y: o.y, detail: { how: kind === 'cure' ? 'cured by a medic' : 'bandaged by a medic' } });
  return true;
}
/* once a second: every medic that is free and not fighting treats the most urgent person in reach */
function recTick() {
  if (!REC.on || GT < REC.at) return; REC.at = GT + 1;
  for (const m of recMedics()) {
    const me = m.e; if (GT < (me.recAt || 0) || recFight(me) || (me.adv && (me.adv.prep || me.adv.tend))) continue;
    const c = SIM.tendPick(recPatients(m), m.walk ? REC.cfg.look : m.range, REC.cfg); me.recPatient = c ? c.ent : null; if (!c) continue;
    if (c.d <= m.range) recTend(m, c);
  }
}
/* the healer adventurer walks over to its patient in town (src/adventurers.js advTick asks; true: this step is spoken for) */
function recAdvStep(e, dt) {
  if (!REC.on || e.adv.style !== 'healer' || e.adv.mode !== 'town') return false; const o = e.recPatient;
  if (!o || !recLive(o) || o.hp >= o.max * REC.cfg.tendAt && !o.poison || recFight(e)) { e.recPatient = null; return false; }
  const d = dist(e, o); if (d <= REC.cfg.tendRange * .8 || d > REC.cfg.look + 4) { e.speed = 0; return d <= REC.cfg.tendRange * .8; }
  if (los(e, o)) { e.nav = null; allyStep(e, o.x, o.y, dt); } else { if (!e.nav || e.nav.state !== 'moving') advGo(e, o.x, o.y, 'to a patient'); if (e.nav && e.nav.state === 'moving') navStep(e, dt); }
  e.adv.spot = null; return true;
}

function recInspect(e) { const L = e && e.life; return L && L.seek ? { care: 'seeking care since ' + Math.round(GT - L.seek.since) + ' s (' + L.seek.to + ')' } : e && e.recPatient ? { care: 'treating ' + e.recPatient.name } : {}; }
function recDev() { if (!REC.on) return 'recovery: off'; const S = REC.stats, seeking = LIFE.npcs.filter(e => e.life && e.life.seek && !e.gone).length;
  return `recovery: treated ${S.treated} (+${Math.round(S.hp)} hp, ${S.cured} cured, ${S.failed} failed; healers ${S.byHealer}, Hale ${S.byHale}, adventurer ${S.byAdv}) · seeking care now ${seeking}, visits ${S.visits}, recovered ${S.recovered} · healers in ${Object.keys(recHealers()).join('/') || '—'}`; }
