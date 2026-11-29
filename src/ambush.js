/* ================= MERCHANT AMBUSHES (Living World phase 7, step 1, v0.46; master spec §22 "caravan attack", §29 G) =================
   The first emergent encounter, built only from actors that already live in the world:
     · Brigand's Rest (src/frontier.js) is a bandit camp in the rocks above the Mynoc–Vespar cart road. Its bandits do not send
       scouts; when the travelling merchant sets out with a full cart, the camp may send a raiding party (2–3 healthy members) down
       to the road ahead of him. Raids are at least AMB.cfg.gap apart, and never from a cleared camp (SIM.raidReady).
     · The party walks to the ambush point (the point of the merchant's road nearest the camp that lies outside both towns'
       jurisdiction, SIM.ambushSpot), hides, and waits. When Tobin comes into sight they rise and go for him (and his cart).
     · Tobin runs (a merchant prefers escape to combat) and cries for help. Badly hurt with raiders on him, he abandons the cart
       to save his life: the cargo, real items, lies on the road. The raiders pick it up (or rob his body if he falls) and carry it
       back to the camp. What they carry is saved with them and lies in their remains if they are killed.
     · Hale, his caravan guard (a guard whose jurisdiction travels with the cart, AMB.cfg.escortR), walks beside him on every
       leg and fights anyone who attacks him. Tobin waits for Hale before setting out (at most escortWait), and goes without him
       when Hale is dead. Hale dies and comes back like any guard (src/npcdeath.js).
     · Adventurers close enough hear the cry and make the road their hunting ground; the player may join, ignore it or pick over
       the aftermath. Once the raiders are gone, Tobin goes back for whatever of his goods still lies on the road.
     · The party calls it off when Tobin gets away, when too many of them are down, when they have the goods, or when he never
       comes (SIM.raidWithdraw). Raiders on the move are always simulated (src/tiers.js busy), so a raid far from the player plays
       out exactly as it would beside him: no fight is faked or resolved by dice.
   Saved (the life block's `amb`, additive): when the next raid may come, the counters, the party (a raid in progress is called
   off by a reload: the members go home) and every item a raider carries (with its real uid). ?amb=off leaves out raids and escort. */

const AMB = { on: !/[?&#]amb=off\b/.test(location.search + location.hash), cfg: SIM.AMB_CFG, raid: null, at: null, n: 0, road: null, spot: null, checkAt: 0, loadDropped: null,
  stats: { raids: 0, strikes: 0, drops: 0, robbed: 0, value: 0, escaped: 0, lost: 0, recovered: 0, called: 0, kills: 0, fruitless: 0 } };
const AMB_CAMP = 'brigands';
const ambCamp = () => (typeof ECOS !== 'undefined' && ECOS.camps.get(AMB_CAMP)) || null;
const ambEscort = () => LIFE.escort || null;
const ambCargoValue = c => (c || []).reduce((a, it) => a + (SF.PRICES[it.id] || 0) * (it.qty || 1), 0);
const ambLive = m => !!m && !m.gone && !m.dead && m.hp > 0;
const ambNear = (p, r) => P && p && Math.hypot(p.x - P.x, p.y - P.y) < (r || 26);

/* ---------- the escort: Hale walks beside the merchant ---------- */
function ambPopulate(npc) {
  LIFE.escort = null; if (!AMB.on || !LIFE.trader) return;
  const t = LIFE.trader, p = lifeSpot({ id: 78 }, { x: t.x, y: t.y }, 2.5) || { x: t.x + 1, y: t.y }, e = npc('guard', 'Hale, caravan guard', p.x, p.y); e.town = 'mynoc';
  e.life = { prof: 'guard', escort: true, town: 'mynoc', post: { x: p.x, y: p.y }, watch: false, wp: 0, needs: SIM.newNeeds(), mem: SIM.newMemory(8), mind: {}, goal: null, thinkAt: 0 };
  e.home = { x: p.x, y: p.y }; LIFE.escort = e; LIFE.npcs.push(e);
}
/* where the escort stands by the merchant (a step behind him) */
function ambBeside(e, t) {
  const L = t.life, g = L && L.phase === 'travel' && L.goal ? L.goal : null; let dx = 1.4, dy = .8;
  if (g) { const l = Math.hypot(g.x - t.x, g.y - t.y) || 1; dx = -(g.x - t.x) / l * 1.6 + (g.y - t.y) / l * .9; dy = -(g.y - t.y) / l * 1.6 - (g.x - t.x) / l * .9; }
  for (const k of [1, .6, -1]) { const x = t.x + dx * k, y = t.y + dy * k; if (canStand(e, x, y)) return { x, y }; }
  return { x: t.x, y: t.y };
}
function ambEscortPlace(e) { const t = LIFE.trader; if (!t || t.npcDead) return; const p = ambBeside(e, t); lifeTeleport(e, p); e.life.post = { x: t.x, y: t.y }; }
function escortThink(e) {
  const L = e.life, t = LIFE.trader;
  if (!t || t.npcDead || t.gone) {   // the merchant is dead: wait where he will come back (his market), as a guard does
    const G = lifeTownGeo('mynoc'), p = L.post || G.market; L.mind.why = 'waiting for Tobin to come back'; if (Math.hypot(p.x - e.x, p.y - e.y) > 2.5) { if (!e.nav || e.nav.state !== 'moving') { L.goal = { act: 'escort', x: p.x, y: p.y }; lifeGo(e, L.goal, { maxNodes: 400000, speed: SF.WALK * .7 }); } } else L.doing = 'watch'; return; }
  const T = t.life, d = dist(e, t);
  if (T.phase === 'selling') {
    L.post = { x: t.x, y: t.y }; L.mind.why = 'standing guard over Tobin at ' + (T.town === 'mynoc' ? 'Mynoc' : 'Vespar') + ' market';
    if (d > 45 && !npcdSeen(e) && !npcdSeen(t)) { e.nav = null; L.goal = null; ambEscortPlace(e); return; }   // back from the dead at the other market: nobody sees him cross the country
    if (d > 3.5) { if (!e.nav || e.nav.state !== 'moving' || !L.goal || Math.hypot(L.goal.x - t.x, L.goal.y - t.y) > 4) { const p = ambBeside(e, t); L.goal = { act: 'escort', x: p.x, y: p.y }; lifeGo(e, L.goal, d > 60 ? { maxNodes: 400000, speed: SF.WALK * .8, direct: false } : { speed: SF.WALK * .7 }); } return; }
    e.nav = null; L.goal = null; L.doing = 'watch'; faceToward(e, t.x + 3, t.y + 1); return; }
  // on the road: keep a step behind him, faster when he has got ahead (close by, ambEscortStep walks him straight there every step)
  L.mind.why = 'escorting Tobin to ' + (T.dest === 'vespar' ? 'Vespar' : 'Mynoc'); L.doing = 'walk'; L.hurry = d > 6;
  if (d < 16 && los(e, t)) { e.nav = null; L.goal = null; return; }
  if (d > 2.4) { const p = ambBeside(e, t); if (!e.nav || e.nav.state !== 'moving' || !L.goal || Math.hypot(L.goal.x - p.x, L.goal.y - p.y) > 2.5) { L.goal = { act: 'escort', x: p.x, y: p.y }; lifeGo(e, L.goal, d > 60 ? { maxNodes: 400000, speed: SF.WALK * .85, direct: false } : { speed: SF.WALK * (d > 8 ? .85 : .66), maxNodes: 60000 }); } }
  else { e.nav = null; L.goal = null; }
}
/* each step on the road (lifeTick asks this; true: the step is spoken for): within sight of the merchant, walk straight to the spot
   beside him, a little faster than he walks when behind, so the escort never lags on a re-planned path */
function ambEscortStep(e, dt) {
  const t = LIFE.trader; if (!t || t.npcDead || t.gone || !t.life || t.life.phase !== 'travel' || e.foe) return false;
  const d = dist(e, t); if (d >= 16 || !los(e, t)) return false;
  const p = ambBeside(e, t), dx = p.x - e.x, dy = p.y - e.y, l = Math.hypot(dx, dy); if (l < .3) { e.speed = 0; faceToward(e, t.x + (t.x - e.x), t.y + (t.y - e.y)); return true; }
  const v = SF.WALK * (l > 4 ? 1 : l > 1.5 ? .85 : .6), s = Math.min(l, v * MOVE_SCALE * dt), mv = moveBy(e, dx / l * s, dy / l * s); if (mv < s * .3) moveBy(e, -dy / l * s, dx / l * s);
  e.speed = mv / Math.max(dt, 1e-6); updateFacing(e, dx, dy); lifeSeparate(e); return true;
}
/* the merchant waits for his escort before a leg (true: keep waiting) */
function ambWaitEscort(t) {
  const L = t.life, es = ambEscort(); if (!es || es.npcDead || es.gone || !npcUp(es)) { L.waitFrom = null; return false; }
  if (dist(es, t) < 10) { L.waitFrom = null; return false; }
  if (L.waitFrom === null || L.waitFrom === undefined) L.waitFrom = GT;
  if (GT - L.waitFrom > AMB.cfg.escortWait) { L.waitFrom = null; return false; }
  L.mind.why = 'waiting for Hale before the road'; return true;
}
/* the escort's jurisdiction travels with the cart (src/npcfight.js npcInJurisdiction asks this) */
function ambEscortReach(g, c, slack) { const t = LIFE.trader, o = t && !t.npcDead && !t.gone ? t : g; return Math.hypot(c.x - o.x, c.y - o.y) < AMB.cfg.escortR + (slack || 0); }

/* ---------- the road and the ambush point ---------- */
function ambRoad() {
  if (AMB.road) return AMB.road; const A = LIFE.towns.mynoc.market, B = LIFE.towns.vespar.market, pts = [[A.x, A.y]];
  const add = (x, y) => { const [px, py] = pts[pts.length - 1], k = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 4)); for (let i = 1; i <= k; i++) pts.push([px + (x - px) * i / k, py + (y - py) * i / k]); };
  const cart = ANN.roads && ANN.roads.cart;   // the cart road itself, as laid out by the map (no travel graph to build for it)
  if (cart && cart.length > 1) { const seq = Math.hypot(cart[0][0] - A.x, cart[0][1] - A.y) <= Math.hypot(cart[cart.length - 1][0] - A.x, cart[cart.length - 1][1] - A.y) ? cart : cart.slice().reverse(); for (const [x, y] of seq) add(x, y); }
  else { const G = navGraph(), a = G.nearest(A.x, A.y), b = G.nearest(B.x, B.y), r = a && b && G.route(a.id, b.id); if (r) for (const l of r.legs) if (l.kind !== 'travel') { const n = G.node(l.to); add(n.x, n.y); } }
  add(B.x, B.y); return AMB.road = pts;
}
function ambSpot() {
  if (AMB.spot) return AMB.spot; const c = ambCamp(); if (!c) return null;
  const towns = Object.values(LIFE.towns).map(G => G.center).concat(ANN.towns.map(t => ({ x: t.x, y: t.y })));
  const s = SIM.ambushSpot(ambRoad(), c, towns, AMB.cfg); if (!s) return null; const sp = navSnap(Math.floor(s.x), Math.floor(s.y), 4);
  return AMB.spot = { x: sp[0] + .5, y: sp[1] + .5, i: s.i };
}

/* ---------- planning: the merchant sets out (traderThink calls this) ---------- */
function ambOnDepart(t) {
  if (!AMB.on || AMB.raid) return; const c = ambCamp(); if (!c) return; if (AMB.at === null) ambSchedule(true);
  const mem = ents.filter(m => m.kind === 'mon' && m.sp && m.sp.camp === c && ambLive(m) && m.state === 'idle' && !m.target && !m.sortie && !m.raid && !(m.pacified > GT) && m.hp >= m.max * .9 && Math.hypot(m.x - c.x, m.y - c.y) < 30);
  const es = ambEscort(), go = SIM.raidReady({ now: GT, at: AMB.at, members: mem.length, cargo: ambCargoValue(t.life.cargo), leaving: true, escortNear: !!es && npcUp(es) && dist(es, t) < 12, cleared: !!c.cleared }, AMB.cfg);
  AMB.lastWhy = go.why; if (!go.go) return;
  ambStart(c, mem.slice(0, AMB.cfg.size), go.why);
}
function ambSchedule(first) { const g = first ? AMB.cfg.first : AMB.cfg.gap; AMB.at = GT + g[0] + R() * (g[1] - g[0]); }
function ambStart(c, mem, why) {
  const spot = ambSpot(); if (!spot || !mem.length) return null;
  const Rd = { id: ++AMB.n, phase: 'out', spot, members: mem.slice(), start: mem.length, t0: GT, phaseAt: GT, camp: c, loot: null, why: [why] };
  mem.forEach((m, i) => { m.raid = Rd; m.raidHome = { x: m.home.x, y: m.home.y }; m.raidAt = { x: spot.x + ((i % 3) - 1) * 1.7, y: spot.y + (i % 2 ? -1.2 : 1) * (1 + (i >> 1)) };
    if (!canStand(m, m.raidAt.x, m.raidAt.y)) m.raidAt = { x: spot.x, y: spot.y }; m.home = { x: m.raidAt.x, y: m.raidAt.y }; m.hidden = false; m.nav = null; m.anchor = null; m.leader = null; });
  AMB.raid = Rd; c.sortie = mem[0]; AMB.stats.raids++; ambSchedule(false);
  simEmit('CombatStarted', { actor: aidOf(mem[0]), target: aidOf(LIFE.trader), x: mem[0].x, y: mem[0].y, detail: { why: 'raid: ' + why, party: mem.map(aidOf) } });
  return Rd;
}
function ambPhase(Rd, ph, why) { if (Rd.phase === ph) return; Rd.phase = ph; Rd.phaseAt = GT; if (why) Rd.why.unshift(why); if (Rd.why.length > 6) Rd.why.length = 6; }

/* ---------- each raider, while idle (src/ecology.js ecoIdle asks this): walk out, plunder, walk home ---------- */
function ambRaidStep(m, dt, step) {
  const Rd = m.raid, d = MON[m.type];
  if (Rd.phase === 'wait') { if (Math.hypot(m.raidAt.x - m.x, m.raidAt.y - m.y) > 2.5) return ambWalk(m, dt, m.raidAt, 'raid'); m.hidden = true; m.act = 'lying in wait'; return; }
  if (Rd.phase === 'out' || Rd.phase === 'strike') { m.act = Rd.phase === 'out' ? 'raid (out)' : 'raid'; if (Math.hypot(m.raidAt.x - m.x, m.raidAt.y - m.y) > 1.6) return ambWalk(m, dt, m.raidAt, 'raid'); m.nav = null; return; }
  if (Rd.phase === 'plunder') { const c = Rd.loot; m.act = 'plundering';
    if (!c || c.gone || m.raidTook) { m.act = 'guarding the haul'; return; }
    if (dist(m, c) > 1.3) { if (dist(m, c) > 3) return ambWalk(m, dt, c, 'loot'); step(c.x, c.y, d.speed * .6); return; }
    return ambTake(m, c); }
  if (Rd.phase === 'home') { m.act = 'raid (home)'; if (Math.hypot(m.raidHome.x - m.x, m.raidHome.y - m.y) > 3) return ambWalk(m, dt, m.raidHome, 'home'); ambDone(m); }
}
function ambWalk(m, dt, g, name) {
  const n = m.nav, d = MON[m.type];
  if (!n || n.goal.name !== name || Math.hypot(n.goal.x - g.x, n.goal.y - g.y) > 2 || (n.state === 'failed' && GT > (m.navRetry || 0)) || n.state === 'done') {
    if (n && n.state === 'failed' && GT <= (m.navRetry || 0)) return; m.navRetry = GT + 3;
    navTo(m, g.x, g.y, { direct: true, doors: false, avoidProt: true, speed: d.speed * (name === 'home' ? .55 : .75), name, maxNodes: 80000 }); }
  if (m.nav && m.nav.state === 'moving') navStep(m, dt);
}
/* a raider takes its share of what lies on the road (or on Tobin's body) */
function ambTake(m, c) {
  const Rd = m.raid, left = Rd.members.filter(o => ambLive(o) && !o.raidTook).length, items = c.cont.items, n = Math.ceil(items.length / Math.max(1, left));
  const mine = SIM.shareLoot(items, Math.max(1, left), it => SF.PRICES[it.id] || (it.id === 'gold' ? 1 : 0))[0].slice(0, Math.max(n, 0));
  const pk = npcPack(m); for (const it of mine) { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); pk.items.push(it); } pk.ver = (pk.ver || 0) + 1; if (c.cont.ver !== undefined) c.cont.ver++;
  m.raidTook = true; m.carryN = (m.carryN || 0) + mine.length; AMB.stats.robbed += mine.length; const v = ambCargoValue(mine.filter(it => it.id !== 'gold')) + mine.filter(it => it.id === 'gold').reduce((a, it) => a + it.qty, 0); AMB.stats.value += v;
  if (mine.length) simEmit('ItemTransferred', { actor: aidOf(m), x: m.x, y: m.y, detail: { what: c.npcBody ? 'robbed the body' : 'took the cargo', items: mine.length, value: v } });
  if (mine.length && ambNear(m)) say(m, pick(['Grab it and go!', 'That is ours now.', 'Load up, quick!']));
}
function ambDone(m) { const Rd = m.raid; m.raid = null; m.raidTook = false; m.home = { x: m.raidHome.x, y: m.raidHome.y }; m.nav = null; m.hidden = false; m.state = 'idle'; m.anchor = null; if (Rd) Rd.members = Rd.members.filter(o => o !== m); }

/* ---------- a raider's decisions (src/ecology.js ecoThink asks this): striking, it goes for the merchant ---------- */
function ambThinkOpts(m, opts) {
  const Rd = m.raid, t = LIFE.trader; if (!Rd || Rd.phase !== 'strike' || !t || !ecoTargetable(m, t) || dist(m, t) > 30) return;
  opts.push({ act: 'attack:' + aidOf(t), c: t, kind: 'attack', score: m.target && m.target !== t && m.target.target === m && dist(m, m.target) < 3 ? .6 : 1.1, why: 'raiding the merchant' });   // one already locked in a fight with the escort keeps at it
}

/* ---------- the merchant is struck (damageNpc calls this before his health is checked) ---------- */
function ambMerchantHit(e, amt, src) {
  const Rd = AMB.raid, L = e.life; if (!Rd || !src || src.raid !== Rd || !L) return;
  if (!Rd.cried) { Rd.cried = true; ambCallHelp(e, src); }
  const raiders = Rd.members.filter(o => ambLive(o) && o.target === e).length;
  if (!SIM.cargoDrop((e.hp - amt) / Math.max(1, e.max), ambCargoValue(L.cargo), raiders, AMB.cfg) || e.hp - amt <= 0) return;
  const cont = SF.newContainer('pile'); cont.items = L.cargo; L.cargo = []; cont.owner = e.actorId;
  const pile = addEnt({ kind: 'corpse', pile: true, cargo: e.actorId, name: "Tobin's cargo", x: e.x, y: e.y, cont, expires: GT + 900 });
  Rd.loot = pile; L.lost = { pile, back: L.goal ? { x: L.goal.x, y: L.goal.y } : null }; AMB.stats.drops++;
  simEmit('ItemTransferred', { actor: aidOf(e), x: e.x, y: e.y, detail: { what: 'abandoned the cargo', items: cont.items.length, value: ambCargoValue(cont.items) } });
  say(e, pick(['Take it! Take the goods!', 'Take the cart, just let me go!', 'It is yours, all of it!'])); if (ambNear(e, 30)) log('Tobin abandons his cargo on the road and runs.', '#ff8a6a');
}
/* the cry reaches adventurers close enough: they make the road their hunting ground (their own decisions do the rest) */
function ambCallHelp(victim, foe) {
  let n = 0; for (const a of ADV.list) { const A = a.adv; if (!A || A.crim || a.ghost || a.gone || A.mode === 'town' || A.mode === 'flee' || A.mode === 'reclaim' || a.hp < a.max * .6) continue;
    if (dist(a, victim) > AMB.cfg.help) continue; A.ground = { x: victim.x, y: victim.y }; A.groundAt = GT; if (A.mode !== 'fight') { a.nav = null; advSet(a, 'hunt', ['heard a cry for help on the road']); } n++; }
  if (n) AMB.stats.called += n;
}

/* ---------- the raid, as a whole (every half second) ---------- */
function ambTick() {
  if (!AMB.on || GT < AMB.checkAt) return; AMB.checkAt = GT + .5; if (AMB.at === null && ambCamp()) ambSchedule(true);
  const Rd = AMB.raid; if (!Rd) return;
  const before = Rd.members.length; Rd.members = Rd.members.filter(m => { if (ambLive(m) && m.raid === Rd && m.kind === 'mon') return true; if (m.dead || m.gone) AMB.stats.lost++; else if (m.raid === Rd) m.raid = null; return false; });   // a raider tamed or turned leaves the party
  if (!Rd.members.length) return ambEnd(Rd, before ? 'all fallen' : 'all home');
  if (Rd.phase !== 'wait') for (const m of Rd.members) if (m.hidden) m.hidden = false;   // only lying in wait hides: a raider that walked back to its post after a fight (the post is its home for the raid) would otherwise hide there and never plunder
  const t = LIFE.trader, alive = Rd.members.length, fit = Rd.members.filter(m => m.hp >= m.max * AMB.cfg.hurt).length, sp = Rd.spot;
  const tUp = !!t && !t.npcDead && !t.gone, tDist = tUp ? Math.hypot(t.x - sp.x, t.y - sp.y) : Infinity;
  if (Rd.phase === 'home') { for (const m of Rd.members.slice()) if (Math.hypot(m.raidHome.x - m.x, m.raidHome.y - m.y) < 4 && (m.state === 'idle' || m.state === 'return')) ambDone(m); if (!Rd.members.length) ambEnd(Rd, 'all home'); return; }
  if (Rd.phase === 'out') {
    if (Rd.members.every(m => Math.hypot(m.raidAt.x - m.x, m.raidAt.y - m.y) < 2.5) || GT - Rd.phaseAt > 120) { ambPhase(Rd, 'wait', 'in position'); for (const m of Rd.members) if (Math.hypot(m.raidAt.x - m.x, m.raidAt.y - m.y) < 2.5) { m.hidden = true; m.act = 'lying in wait'; } }   // v0.47.2: those in place hide now, not on their next idle turn (tier B steps one in four: a raider could be seen standing at the spot)
    else if (tUp && t.life.phase === 'travel' && tDist < AMB.cfg.sight && fit * 2 >= Rd.start) ambStrike(Rd, t);   // he got there first: go for him anyway
    return; }
  if (Rd.phase === 'wait') {
    if (tUp && t.life.phase === 'travel' && (tDist < AMB.cfg.sight || Rd.members.some(m => Math.hypot(t.x - m.x, t.y - m.y) < AMB.cfg.sight)) && Rd.members.some(m => los(m, t))) return ambStrike(Rd, t);   // v0.61.1: in sight of the spot or of any raider lying in wait (his path can pass a few metres off the spot)
    const why = SIM.raidWithdraw({ phase: 'wait', start: Rd.start, alive, fit, waited: GT - Rd.phaseAt }, AMB.cfg); if (why) { AMB.stats.fruitless++; ambHome(Rd, why); } return; }
  if (Rd.phase === 'strike' && !Rd.loot && t && t.npcDead) { const body = ents.find(c => c.kind === 'corpse' && c.npcBody === t.actorId && !c.gone && c.cont && c.cont.items.length && Math.hypot(c.x - sp.x, c.y - sp.y) < AMB.cfg.reach + 10); if (body) { Rd.loot = body; AMB.stats.kills++; } }
  const plunder = Rd.loot && !Rd.loot.gone ? Rd.loot.cont.items.length : 0, carrying = Rd.members.some(m => m.raidTook && m.carryN > 0);
  const takers = Rd.members.filter(m => !m.raidTook).length;
  const why = SIM.raidWithdraw({ phase: Rd.phase, start: Rd.start, alive, fit, merchantDist: tDist, merchantSafe: tUp && protAt(t.x, t.y), plunder: takers ? plunder : 0, carrying }, AMB.cfg);
  if (why) { if (why === 'he got away') AMB.stats.escaped++; return ambHome(Rd, why); }
  if (Rd.phase === 'strike' && plunder > 0) { ambPhase(Rd, 'plunder', Rd.loot.npcBody ? 'Tobin is dead: rob the body' : 'the cart is ours'); for (const m of Rd.members) if (m.target === t) { m.target = null; m.state = 'idle'; m.nav = null; if (m.mind) m.mind.act = null; } }
}
function ambStrike(Rd, t) {
  ambPhase(Rd, 'strike', 'Tobin in sight'); AMB.stats.strikes++; if (t.life) { t.life.shock = GT + AMB.cfg.shock; SIM.frighten(t.life.needs, 1); }
  for (const m of Rd.members) { m.hidden = false; m.nav = null; if (m.state === 'idle' || m.state === 'return') { m.target = t; m.chaseKind = 'attack'; m.state = 'chase'; m.anchor = { x: m.x, y: m.y }; if (m.mind) { m.mind.act = 'attack:' + aidOf(t); m.mind.at = GT; m.mind.why = 'raiding the merchant'; } } }
  const lead = Rd.members[0]; say(lead, pick(['Your cargo or your life!', 'Hold it right there, merchant!', 'Now! Take the cart!'])); simEmit('CombatStarted', { actor: aidOf(lead), target: aidOf(t), x: lead.x, y: lead.y, detail: { why: 'ambush' } });
  if (ambNear(t, 40)) log('Bandits burst from cover on the cart road and fall on Tobin!', '#ff8a6a');
}
function ambHome(Rd, why) {
  ambPhase(Rd, 'home', why);
  for (const m of Rd.members) { m.home = { x: m.raidHome.x, y: m.raidHome.y }; m.hidden = false; m.nav = null; if (m.target === LIFE.trader) { m.target = null; m.state = 'return'; } }
}
function ambEnd(Rd, why) {
  if (AMB.raid !== Rd) return; Rd.why.unshift(why); AMB.last = { id: Rd.id, why: Rd.why.slice(0, 4), at: GT }; AMB.raid = null; if (Rd.camp) Rd.camp.sortie = null;
  for (const m of Rd.members) if (m.raid === Rd) ambDone(m);
  simEmit('CombatEnded', { actor: null, x: Rd.spot.x, y: Rd.spot.y, detail: { outcome: 'raid over', why } });
}

/* ---------- the merchant goes back for his goods once the raiders are gone (traderThink calls this on the road; true: busy) ---------- */
function ambTraderDetour(t) {
  const L = t.life, lost = L.lost; if (!lost) return false; const c = lost.pile;
  const giveUp = () => { L.lost = null; if (lost.back) L.goal = Object.assign(L.goal || { act: 'travel' }, lost.back); lifeGo(t, L.goal, { maxNodes: 400000, speed: SF.WALK * .6 }); return false; };
  if (!c || c.gone || !c.cont.items.length || dist(t, c) > AMB.cfg.recover) return giveUp();
  const danger = ents.some(m => m.kind === 'mon' && ambLive(m) && (m.raid || m.type === 'bandit') && !m.hidden && dist(m, c) < 14);
  if (danger) return false;
  L.mind.why = 'going back for his goods'; L.hurry = false;
  if (dist(t, c) > 1.3) { if (!t.nav || t.nav.state !== 'moving' || t.nav.goal.name !== 'goods') navTo(t, c.x, c.y, { direct: true, doors: true, speed: SF.WALK * .6, name: 'goods', maxNodes: 60000 }); return true; }
  const n = c.cont.items.length; L.cargo = (L.cargo || []).concat(c.cont.items.splice(0)); rmEnt(c); AMB.stats.recovered += n;
  simEmit('ItemTransferred', { actor: aidOf(t), x: t.x, y: t.y, detail: { what: 'recovered the cargo', items: n } }); say(t, pick(['Still here, thank the gods.', 'Not all lost, then.', 'Back on the cart with you.']));
  return giveUp();
}

/* ---------- save (the life block's `amb`, additive) ---------- */
function ambSave() {
  const Rd = AMB.raid, carry = [];
  for (const m of ents) if (m.kind === 'mon' && ambLive(m) && m.actorId && m.carryN > 0 && m.pack2) carry.push({ id: m.actorId, items: m.pack2.items });
  return { v: SIM.AMB_VERSION, in: AMB.at === null ? null : Math.max(0, Math.round(AMB.at - GT)), stats: AMB.stats, raid: Rd ? { phase: Rd.phase, members: Rd.members.filter(ambLive).map(m => ({ id: m.actorId, hx: m.raidHome.x, hy: m.raidHome.y })) } : null, carry };
}
function ambLoad(s) {
  AMB.raid = null; AMB.at = null; AMB.loadDropped = null; for (const k in AMB.stats) AMB.stats[k] = 0; if (!AMB.on || !s) return;
  const byId = id => ents.find(m => m.kind === 'mon' && m.actorId === id && ambLive(m)) || null;
  const res = SIM.ambushRows(s, { validMember: id => !!byId(id), validItem: it => !!SF.ITEMS[it.id] && it.qty > 0 && Number.isFinite(it.uid) && it.uid > 0 });
  if (res.inSec !== null) AMB.at = GT + res.inSec; Object.assign(AMB.stats, res.stats); AMB.loadDropped = Object.keys(res.dropped).length ? res.dropped : null;
  for (const c of res.carry) {
    if (c.id) { const m = byId(c.id); m.pack2 = SF.newContainer('pack', m.actorId); m.pack2.items = c.items; m.purse = 0; m.carryN = c.items.length; continue; }
    const k = ambCamp(); if (!k || !c.items.length) continue; const cont = SF.newContainer('pile'); cont.items = c.items;   // the carrier is gone: the goods are left at the camp
    addEnt({ kind: 'corpse', pile: true, name: 'stolen goods', x: k.x + 1.5, y: k.y + 1.5, cont, expires: GT + 900 }); }
  if (res.members.length) {   // a raid in progress is called off by a reload: the party walks home with whatever it has
    const c = ambCamp(), Rd = { id: ++AMB.n, phase: 'home', spot: ambSpot() || { x: 0, y: 0 }, members: [], start: res.members.length, t0: GT, phaseAt: GT, camp: c, loot: null, why: ['called off by a reload'] };
    for (const r of res.members) { const m = byId(r.id); m.raid = Rd; m.raidHome = { x: r.hx, y: r.hy }; m.home = { x: r.hx, y: r.hy }; m.raidAt = { x: m.x, y: m.y }; m.raidTook = m.carryN > 0; m.hidden = false; m.leader = null; Rd.members.push(m); }
    AMB.raid = Rd; if (c) c.sortie = Rd.members[0]; }
}
/* item uids the save must count: what the raiders carry (src/townlife.js lifeScanItems) */
function ambScanItems(scan) { for (const m of ents) if (m.kind === 'mon' && m.carryN > 0 && m.pack2) m.pack2.items.forEach(scan); }

/* ---------- developer panel ---------- */
function ambDev() {
  const S = AMB.stats, Rd = AMB.raid, es = ambEscort(), t = LIFE.trader;
  return `ambushes: ${!AMB.on ? 'off (?amb=off)' : Rd ? 'raid #' + Rd.id + ' ' + Rd.phase + ' · ' + Rd.members.length + '/' + Rd.start + ' (' + Rd.why[0] + ')' : 'no raid · next in ' + (AMB.at === null ? '—' : Math.max(0, Math.round(AMB.at - GT)) + ' s') + (AMB.lastWhy ? ' · last check: ' + AMB.lastWhy : '')}<br>
  raids ${S.raids}, strikes ${S.strikes}, carts dropped ${S.drops}, Tobin killed ${S.kills}, escaped ${S.escaped}, fruitless ${S.fruitless}, items taken ${S.robbed} (${S.value} g), recovered ${S.recovered}, raiders lost ${S.lost}, adventurers called ${S.called} · escort: ${es ? (es.npcDead ? 'dead' : Math.round(dist(es, t)) + ' m from Tobin' + (es.foe ? ', fighting' : '')) : '—'}`;
}
