/* ================= NPC DUNGEON EXPEDITIONS (Living World phase 7, step 5, v0.92; master spec §17, §22 "dungeon expedition") =================
   "Two NPC adventurers purchase supplies. They travel to a dungeon. They enter, fight and collect loot. One becomes injured. They
   retreat towards town." Now they do, with the adventurers' own rules (src/adventurers.js) and the pure decisions in src/world.js
   (SIM.expReady, expDepth, expNext):
     · Forming a party: now and then two lawful adventurers resting in the same town, both fit and both strong enough for the first
       level, set out together (a leader and a partner). They buy extra bandages, draughts, arrows or reagents at today's prices.
     · The journey: the travel graph takes them there by road, boat and stairs; the partner keeps close behind the leader.
     · Inside: the leader walks from creature to creature on the level; both fight what they meet (each picks its own target and
       helps the other) and loot their own kills. They go a level deeper while both are well and the level has been worked, as deep
       as the weaker of them can take.
     · Retreat (SIM.expNext): one of them badly hurt with no draught left, supplies low, a full haul, enough kills, the time up, or one
       of them dead. Both walk back to town, where the expedition ends and the usual selling, banking and resting take over.
     · Bounded (§17): one party per dungeon at a time; the dungeon then rests (EXP_CFG.rest seconds) before the next; at most
       EXP_CFG.kills kills per trip; never the boss, never a chest (those are yours), never a creature within 50 m of you.
   The generic hook: any dungeon can join with expRegister({ id, n, levels: [{ power, entry: { x, y }, has(x, y) }], open() }).
   The Sunken Bell (three levels) registers itself; Hollowdeep and the other dungeon mouths add theirs when they are built.
   Saved: each dungeon's rest timer and counters (the save's life.exp, additive). A party in progress is not saved: a reload sends
   them home, like a patrol. ?exp=off leaves expeditions out. */

const EXP = { on: !/[?&#]exp=off\b/.test(location.search + location.hash), cfg: SIM.EXP_CFG, dungeons: new Map(), at: 0, parties: [],
  stats: { formed: 0, entered: 0, deeper: 0, retreats: {}, home: 0, kills: 0, deaths: 0, refused: {} } };
const expLevelOf = (D, x, y) => { for (let i = 0; i < D.levels.length; i++) if (D.levels[i].has(x, y)) return i + 1; return 0; };

/* ---------- the registry (the hook for any dungeon) ---------- */
function expRegister(def) {
  if (!def || !def.id || !Array.isArray(def.levels) || !def.levels.length) return false;
  const old = EXP.dungeons.get(def.id) || {};
  EXP.dungeons.set(def.id, { id: def.id, n: def.n || def.id, levels: def.levels.map((L, i) => ({ power: Number.isFinite(L.power) ? L.power : EXP.cfg.power[Math.min(i, EXP.cfg.power.length - 1)], entry: L.entry, has: L.has })),
    open: typeof def.open === 'function' ? def.open : () => true, party: null, restUntil: old.restUntil || 0, trips: old.trips || 0, kills: old.kills || 0 });
  return true;
}
/* the Sunken Bell: its three levels and where each one's way down lands (from the stairs the world builder laid) */
function expRegisterBell() {
  if (typeof LEVELS === 'undefined' || !STAIRS.length) return;
  const lv = (x, y) => levelAt(Math.floor(x), Math.floor(y)), levels = [];
  for (const L of LEVELS) { if (L.dg && L.dg !== 'bell') continue;   // v0.93: LEVELS also holds Hollowdeep's levels (src/hollowdeep.js); the Bell is levels 1-3
    const from = L.id === 1 ? 0 : L.id - 1, s = STAIRS.find(o => lv(o.to.x, o.to.y) === L.id && lv(o.x + .5, o.y + .5) === from); if (!s) return;
    levels.push({ entry: { x: s.to.x, y: s.to.y + .4 }, has: (x, y) => lv(x, y) === L.id }); }
  expRegister({ id: 'bell', n: 'the Sunken Bell', levels });
}

/* ---------- forming a party (every 30 s, at most one new party per call) ---------- */
function expTick() {
  if (!EXP.on || typeof ADV === 'undefined' || !ADV.on || GT < EXP.at) return; EXP.at = GT + 30;
  if (!EXP.dungeons.size) expRegisterBell();
  for (const D of EXP.dungeons.values()) if (D.party && !expPartyLive(D.party)) expEnd(D.party, 'the party broke up');
    else if (D.party && GT - D.party.t0 > EXP.cfg.time + EXP.cfg.overrun) expEnd(D.party, 'took too long: each finds the way home');
    else if (D.party && expStalled(D.party)) expEnd(D.party, 'stuck on the way: each finds the way home');   // v0.92: nobody has moved for two minutes outside a fight (seen in the soak: a leader waiting at the door with no path); the adventurers' own stuck recovery takes over   // a party that cannot get home in time never holds the dungeon (the usual journey home and its fallbacks take over)
  for (const D of EXP.dungeons.values()) {
    if (D.party || GT < D.restUntil || !D.open() || GT < (D.tryAt || 0)) continue; D.tryAt = GT + EXP.cfg.every * (.5 + expR());
    if (expR() > EXP.cfg.chance) continue;
    const pool = ADV.list.filter(e => e.adv && !e.adv.exp && !e.adv.crim && !e.ghost && npcUp(e) && e.adv.mode === 'town' && !advBodyOf(e));
    let best = null;
    for (const a of pool) for (const b of pool) { if (a === b || a.adv.town !== b.adv.town || a.id > b.id) continue;
      const m = o => ({ power: advPower(o), hpF: o.hp / o.max, inTown: advInTown(o), ghost: o.ghost, crim: !!o.adv.crim, mode: o.adv.mode });
      const r = SIM.expReady({ a: m(a), b: m(b), dungeon: { levels: D.levels, busy: !!D.party, restUntil: D.restUntil }, now: GT }, EXP.cfg);
      if (!r.ok) { EXP.stats.refused[r.why] = (EXP.stats.refused[r.why] || 0) + 1; continue; }
      const sc = r.deep + (advPower(a) + advPower(b)) / 200; if (!best || sc > best.sc) best = { a, b, deep: r.deep, sc }; }
    if (best) { expStart(D, best.a, best.b, best.deep); return; }
  }
}
function expStart(D, a, b, deep) {
  const lead = advPower(a) >= advPower(b) ? a : b, mate = lead === a ? b : a;
  const party = { D, lead, mate, deep, level: 0, phase: 'shop', t0: GT, levelT0: GT, kills: 0, haul0: advLootValue(lead) + advLootValue(mate), why: 'buying supplies', goal: null };
  for (const e of [lead, mate]) { e.adv.exp = { party, role: e === lead ? 'lead' : 'mate', mate: (e === lead ? mate : lead).actorId, kills0: e.adv.rec.kills }; e.adv.thinkAt = 0; e.nav = null; advSet(e, 'exp', ['setting out for ' + D.n + ' with ' + advFirst(e === lead ? mate : lead)]); }
  D.party = party; EXP.parties.push(party); EXP.stats.formed++;
  simEmit('ExpeditionStarted', { actor: aidOf(lead), x: lead.x, y: lead.y, detail: { dungeon: D.id, with: aidOf(mate), deep } });
  advSay(lead, ['To ' + D.n + '! Bring bandages.', advFirst(mate) + ', you and I. ' + D.n + '.', 'Gold in the deep places, they say.']);
}
const expPartyLive = p => !!p && EXP.parties.includes(p) && [p.lead, p.mate].some(e => e && !e.gone && e.adv && e.adv.exp && e.adv.exp.party === p);
/* the expedition is over (home, or broken up): both go back to their normal lives; the dungeon rests */
/* nobody in the party has moved 4 m in 120 s, and nobody is fighting */
function expStalled(p) {
  const ms = [p.lead, p.mate].filter(m => m && !m.ghost && !m.gone && m.adv); if (!ms.length) return false;
  if (ms.some(m => m.adv.mode === 'fight' || recFight(m))) { p.stall = null; return false; }
  const at = ms.map(m => ({ x: m.x, y: m.y }));
  if (!p.stall || at.some((q, i) => !p.stall.at[i] || Math.hypot(q.x - p.stall.at[i].x, q.y - p.stall.at[i].y) > 4)) { p.stall = { t: GT, at }; return false; }
  return GT - p.stall.t > 120;
}
function expEnd(p, why) {
  const D = p.D; for (const e of [p.lead, p.mate]) if (e && e.adv && e.adv.exp && e.adv.exp.party === p) { e.adv.exp = null; if (e.adv.mode === 'exp') { e.nav = null; e.adv.thinkAt = 0; advSet(e, advInTown(e) ? 'town' : 'return', [why]); } }
  const i = EXP.parties.indexOf(p); if (i >= 0) EXP.parties.splice(i, 1); if (D.party === p) { D.party = null; D.restUntil = GT + EXP.cfg.rest; D.trips++; D.kills += p.kills; }
  simEmit('ExpeditionEnded', { actor: aidOf(p.lead), x: p.lead.x, y: p.lead.y, detail: { dungeon: D.id, why, kills: p.kills, level: p.level } });
}
const expR = () => (EXP.rng || (EXP.rng = SIM.stream(WS ? WS.seed : 1, 'expeditions')))();

/* ---------- the extra shopping before setting out (src/adventurers.js advShop asks) ---------- */
function expShopCfg(e) { const x = e.adv && e.adv.exp; if (!x || x.party.phase !== 'shop') return null; return Object.assign({}, ADV.cfg, { stock: Object.assign({}, ADV.cfg.stock, EXP.cfg.extra) }); }

/* ---------- thinking (src/adventurers.js advThink hands over when it is not fighting or running) ---------- */
function expThink(e, d) {
  const x = e.adv.exp; if (!x) return false; const p = x.party;
  if (!expPartyLive(p)) { e.adv.exp = null; return false; }
  if (d.act === 'fight') { if (x.role === 'lead' && p.phase === 'in') expLeadThink(p, d); return false; }   // the fight comes first, wherever they are (but a trip's limits still count: a room that keeps filling never holds them)
  if (d.act === 'flee' && p.phase !== 'in') { if (x.role === 'lead' && p.phase === 'travel') { p.phase = 'home'; p.why = 'retreating: hurt on the road'; } return false; }   // outside the dungeon a flight is the usual run for town
  if (x.role === 'lead') expLeadThink(p, d);
  if (e.adv.mode !== 'exp') { e.nav = null; advSet(e, 'exp', [p.why]); } else e.adv.why = [p.why];
  return true;
}
function expMember(o) { return { hpF: o.ghost ? 0 : o.hp / o.max, bandages: advCount(o, 'bandage'), draughts: advCount(o, 'draught'), reagents: advRegMin(o), caster: advCaster(o), archer: o.adv.style === 'archer', arrows: advCount(o, 'arrow'), ghost: !!o.ghost }; }
function expLeadThink(p, d) {
  const D = p.D, L = p.lead;
  if (p.phase === 'shop') { if (GT - p.t0 > 12) { p.phase = 'travel'; p.why = 'travelling to ' + D.n; } return; }
  if (p.phase === 'travel') { const lv = expLevelOf(D, L.x, L.y); if (lv) { p.phase = 'in'; p.level = lv; p.levelT0 = GT; p.why = 'exploring level ' + lv; EXP.stats.entered++; advSay(L, ['Torches up.', 'Stay close.', 'Quietly now.']); } return; }
  if (p.phase === 'home') { if (advInTown(L)) { EXP.stats.home++; advSay(L, ['Home, and richer for it.', 'Never again. Until next week.', 'Drinks are on me.']); expEnd(p, 'back from ' + D.n); } return; }
  // inside
  const lv = expLevelOf(D, L.x, L.y); if (lv && lv !== p.level) { p.level = lv; p.levelT0 = GT; } if (lv && lv >= (p.want || 1)) p.want = 0;
  p.kills = [p.lead, p.mate].reduce((a, o) => a + Math.max(0, o.adv.rec.kills - (o.adv.exp ? o.adv.exp.kills0 : o.adv.rec.kills)), 0);
  const going = !!(p.want && lv && lv < p.want);   // on the way down: only a reason to turn back counts until there
  if (p.levelKills0 === undefined || p.levelAt !== p.level) { p.levelAt = p.level; p.levelKills0 = p.kills; }
  const prey = expPrey(p), s = { members: [p.lead, p.mate].map(expMember), level: p.level, deep: p.deep, kills: p.kills, levelKills: p.kills - p.levelKills0, haul: advLootValue(p.lead) + advLootValue(p.mate) - p.haul0, t: GT - p.t0, levelT: GT - p.levelT0, cleared: !prey };
  let n = SIM.expNext(s, EXP.cfg); if (d.act === 'flee' || d.act === 'town' || d.act === 'return') n = { act: 'retreat', why: d.act === 'flee' ? 'too hurt to go on' : (d.why && d.why[0]) || 'time to go home' };
  if (going && n.act !== 'retreat') { p.why = 'going down to level ' + p.want; return; }
  if (n.act === 'retreat') { p.phase = 'home'; p.why = 'retreating: ' + n.why; p.goal = null; for (const o of [p.lead, p.mate]) o.nav = null; EXP.stats.retreats[n.why] = (EXP.stats.retreats[n.why] || 0) + 1; advSay(L, ['Back to town, now!', 'Fall back to the stairs!', 'That is enough for one day.'], 4); return; }
  if (n.act === 'deeper') { p.want = Math.min(p.deep, p.level + 1); p.goal = null; L.nav = null; p.why = 'going down to level ' + p.want; EXP.stats.deeper++; return; }
  p.goal = prey; p.why = prey ? 'hunting a ' + prey.name + ' on level ' + p.level : 'exploring level ' + p.level;
}
/* the next creature to go after on the party's level: alive, not a boss, within the weaker one's means, not near you */
function expPrey(p) {
  const D = p.D, cap = Math.min(advPower(p.lead), advPower(p.mate)) + 5, L = p.lead; let best = null, bd = 1e9;
  for (const m of ents) { if (m.kind !== 'mon' || !alive(m) || m.quest || m.dev) continue; const d = MON[m.type]; if (!d || d.boss || m.boss || (m.sp && m.sp.boss)) continue;
    if (expLevelOf(D, m.x, m.y) !== p.level || (d.diff || 30) > cap) continue; if (P && !P.ghost && Math.hypot(m.x - P.x, m.y - P.y) < 50) continue;
    const dd = Math.hypot(m.x - L.x, m.y - L.y); if (dd < bd) { bd = dd; best = m; } }
  return best;
}

/* ---------- moving (src/adventurers.js advTick asks each step; true: this step is spoken for) ---------- */
function expStep(e, dt) {
  const A = e.adv, x = A.exp; if (!EXP.on || !x || A.mode !== 'exp') return false; const p = x.party;
  if (!expPartyLive(p)) { A.exp = null; return false; }
  if (x.role === 'lead' && expWaitMate(e, p)) { e.speed = 0; return true; }   // the leader lets its partner catch up on the way
  if (e.nav && e.nav.state === 'moving') { navStep(e, dt); return true; }
  if (e.nav && e.nav.state === 'failed') { e.nav = null; A.retryAt = GT + 2; A.failN++; if (A.failN > 8) { A.failN = 0; if (x.role === 'lead' && p.phase !== 'home') { p.phase = 'home'; p.why = 'retreating: lost the way'; } } }
  if (GT < (A.retryAt || 0)) { e.speed = 0; return true; }
  const D = p.D;
  if (x.role === 'mate') return expFollow(e, p, dt);
  if (p.phase === 'shop') { e.speed = 0; return false; }   // let advTown do the shopping
  if (p.phase === 'travel') { const t = D.levels[0].entry; if (!e.nav || e.nav.state === 'done') { if (Math.hypot(t.x - e.x, t.y - e.y) < 3) { e.speed = 0; A.thinkAt = 0; return true; } navTo(e, t.x, t.y, Object.assign({}, ADV_NAV, { direct: false, speed: SF.WALK * .6, name: 'to ' + D.n })); } return true; }
  if (p.phase === 'home') { const G = advTownGeo(e); if (advInTown(e)) { A.thinkAt = 0; e.speed = 0; return true; } if (!e.nav || e.nav.state === 'done') navTo(e, G.center.x, G.center.y + 2, Object.assign({}, ADV_NAV, { direct: false, speed: SF.WALK * .7, name: 'home from ' + D.n })); return true; }
  // inside: down to the next level, or after the next creature (advThink turns it into a fight once in sight)
  const lv = expLevelOf(D, e.x, e.y);
  if (lv && p.want && lv < p.want) { const t = D.levels[p.want - 1].entry; if (!e.nav || e.nav.state === 'done') navTo(e, t.x, t.y, Object.assign({}, ADV_NAV, { direct: false, speed: SF.WALK * .6, name: 'down to level ' + p.want })); return true; }
  if (!lv) { const t = D.levels[Math.max(0, (p.want || p.level || 1) - 1)].entry; if (!e.nav || e.nav.state === 'done') navTo(e, t.x, t.y, Object.assign({}, ADV_NAV, { direct: false, speed: SF.WALK * .6, name: 'back into ' + D.n })); return true; }   // pushed out of the dungeon (up the stairs in a fight): back in
  const mate = advById(x.mate); if (mate && !mate.ghost && dist(mate, e) > 12 && !(mate.adv.mode === 'fight')) { e.speed = 0; e.nav = null; return true; }   // wait for the partner to catch up
  const g = p.goal; if (!g || !alive(g)) { e.speed = 0; A.thinkAt = Math.min(A.thinkAt, GT + .3); return true; }
  if (dist(e, g) > 5 && (!e.nav || e.nav.state === 'done' || Math.hypot(e.nav.goal.x - g.x, e.nav.goal.y - g.y) > 6)) navTo(e, g.x, g.y, Object.assign({}, ADV_NAV, { speed: SF.WALK * .55, name: 'after a ' + g.name }));
  else e.speed = 0;
  return true;
}
/* on the road there and back, the leader waits (up to 25 s at a time) for a partner that has fallen behind or not yet come up the stairs */
function expWaitMate(e, p) {
  if (p.phase !== 'travel' && p.phase !== 'home') return false; const m = p.mate; if (!m || m.ghost || m.gone || !m.adv || !m.adv.exp || GT < (p.noWait || 0)) return false;
  const far = dist(m, e) > 18 || levelAt(Math.floor(m.x), Math.floor(m.y)) !== levelAt(Math.floor(e.x), Math.floor(e.y)); if (!far) { p.waitAt = 0; return false; }
  if (!p.waitAt) p.waitAt = GT; if (GT - p.waitAt < 25) return true; p.waitAt = 0; p.noWait = GT + 30; return false;
}
/* the partner keeps close behind the leader (and helps in its fights: advThink picks the leader's attackers as its own foes) */
function expFollow(e, p, dt) {
  const L = p.lead; if (!L || L.ghost || L.gone) { e.speed = 0; return false; }
  if (p.phase === 'shop' && L.adv.mode !== 'fight') { e.speed = 0; return false; }   // let advTown do its shopping too
  const d = dist(e, L), same = levelAt(Math.floor(e.x), Math.floor(e.y)) === levelAt(Math.floor(L.x), Math.floor(L.y));
  if (d <= EXP.cfg.follow && same) { e.nav = null; e.speed = 0; return true; }
  if (same && d < 10 && los(e, L)) { e.nav = null; allyStep(e, L.x, L.y, dt); return true; }
  if (!e.nav || e.nav.state === 'done' || Math.hypot(e.nav.goal.x - L.x, e.nav.goal.y - L.y) > 8) navTo(e, L.x, L.y, Object.assign({}, ADV_NAV, { direct: same && d < 60, speed: SF.WALK * (d > 8 ? .75 : .6), name: 'after ' + advFirst(L) }));
  return true;
}
/* an adventurer on an expedition died: the other turns for home (expLeadThink sees the ghost through SIM.expNext) */
function expDied(e) { const x = e.adv && e.adv.exp; if (!x) return; EXP.stats.deaths++; const p = x.party; e.adv.exp = null; if (p.lead === e) { const m = p.mate; if (m && m.adv && m.adv.exp && m.adv.exp.party === p) { m.adv.exp.role = 'lead'; p.lead = m; p.mate = e; } } if (p.phase !== 'home') { p.phase = 'home'; p.why = 'retreating: one of us fell'; EXP.stats.retreats['one of us fell'] = (EXP.stats.retreats['one of us fell'] || 0) + 1; } }

/* is anyone on an expedition within r of (x, y)? (src/ecology.js ecoSpot: no creature appears beside them, as none appears beside you) */
function expNearParty(x, y, r) { for (const p of EXP.parties) for (const o of [p.lead, p.mate]) if (o && !o.ghost && Math.abs(o.x - x) < r && Math.abs(o.y - y) < r && Math.hypot(o.x - x, o.y - y) < r) return true; return false; }

/* ---------- save: the dungeons' rest timers and counters ---------- */
function expSave() { const o = {}; for (const D of EXP.dungeons.values()) o[D.id] = { restUntil: D.restUntil, trips: D.trips, kills: D.kills }; return SIM.expRows(o); }
function expLoad(rows) { EXP.parties.length = 0; for (const D of EXP.dungeons.values()) { D.party = null; D.restUntil = 0; } EXP.saved = {}; if (!Array.isArray(rows)) return;
  if (!EXP.dungeons.size) expRegisterBell(); for (const r of rows) { if (!r || typeof r.k !== 'string') continue; const D = EXP.dungeons.get(r.k); const v = { restUntil: Number.isFinite(r.restUntil) ? r.restUntil : 0, trips: r.trips | 0, kills: r.kills | 0 }; if (D) Object.assign(D, v); EXP.saved[r.k] = v; } }

function expInspect(e) { const x = e && e.adv && e.adv.exp; return x ? { expedition: x.role + ' · ' + x.party.D.n + ' · ' + x.party.phase + ' · ' + x.party.why } : {}; }
function expDev() {
  if (!EXP.on) return 'expeditions: off (?exp=off)'; const S = EXP.stats;
  const now = EXP.parties.map(p => advFirst(p.lead) + ' & ' + advFirst(p.mate) + ' → ' + p.D.n + ' (' + p.phase + (p.level ? ', level ' + p.level + '/' + p.deep : '') + ', ' + p.kills + ' kills)').join(' · ') || 'none out';
  return `expeditions: ${now} · dungeons ${[...EXP.dungeons.values()].map(D => D.n + (D.party ? ' (busy)' : GT < D.restUntil ? ' (resting ' + Math.round(D.restUntil - GT) + ' s)' : '') + ' trips ' + D.trips).join(', ') || '—'} · formed ${S.formed}, entered ${S.entered}, went deeper ${S.deeper}, home ${S.home}, fell ${S.deaths}; retreats: ${Object.entries(S.retreats).map(([k, v]) => v + ' ' + k).join(', ') || '—'}`;
}
