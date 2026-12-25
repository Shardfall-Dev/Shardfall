/* ================= Leads: what to do next, and where (docs/server/QUESTS.md "Leads") =================
   Played as a stranger (2026-12-25), minutes 10 to 60 kept running dry: work handed in left the errand line empty, a hunt's arrow pointed
   back at the man who gave it, and nothing in the game said who teaches a skill. Four small helpers, all hints: nothing is ever accepted
   for you, nothing is saved, and "Stop tracking" ends the suggestions until you track something yourself.
   - gqLead(done): a Greenhand who hands work in is pointed at one more giver
   - haunt(types, n): where such creatures live, for a hunt's arrow
   - grounds(skill, n): the nearest wood, water or vein, for a gatherer's arrow
   - workplace(kinds, giver, n), crossing(giver, only), delve(types, x, y), lacking(id, n): a forge or fire, a moongate or ferry, the way
     down a dungeon, and whether a thing asked for is still to be found (played for a full hour, 2026-12-25)
   - teachMap() / teachObjective(): who teaches a skill, and the way there from the Skills window */
const LEAD = { off: false, hurt: false };
/* the work that follows a skill, in order; then what is good for anybody, the nearest first. Tactics points at nothing here that kills a beginner */
const LEAD_FIGHT = ['BW1', 'CG1', 'FT1', 'BN2', 'DB1'], LEAD_MINE = ['FI1', 'ED1', 'RP1'], LEAD_WOOD = ['TJ1', 'CR1'], LEAD_FISH = ['FS1', 'CK1'], LEAD_BEAST = ['TM1', 'ST1'], LEAD_MAGIC = ['MG1', 'VY1'], LEAD_HEAL = ['BD1', 'LS1'];
const LEAD_BY = { swordsmanship: LEAD_FIGHT, macefighting: LEAD_FIGHT, fencing: LEAD_FIGHT, archery: ['FT1', 'DB1'], tactics: LEAD_FIGHT, wrestling: ['FT1'], mining: LEAD_MINE, blacksmithy: ['ED1', 'RP1', 'FI1'], tinkering: ['FI1', 'RP1'],
  lumberjacking: LEAD_WOOD, carpentry: LEAD_WOOD, bowcraft: LEAD_WOOD, fishing: LEAD_FISH, cooking: LEAD_FISH, animaltaming: LEAD_BEAST, animallore: LEAD_BEAST, veterinary: LEAD_BEAST, magery: LEAD_MAGIC, healing: LEAD_HEAL, hiding: ['HD1'], camping: ['CF1'] };
const LEAD_ANY = ['BK1', 'FP1', 'BD1', 'RP1', 'WM1', 'TJ1', 'FS1', 'CF1', 'TM1', 'VY1', 'NB1'];
/* worth the walk to another town: a fighter had nothing between the footpads and the Sunken Bell */
const LEAD_AFAR = new Set(['BN2']);
/* one more line with some work: a thing the giver has that nothing pointed at */
const LEAD_TIP = { ED1: 'Tobias keeps bigger jobs too: open his Orders for a batch of work at one price.' };
/* work that is mostly a fight, begun below the Tactics it is made for: nobody is stopped, but the giver says so and no lead points at it */
const gqTooHard = id => !!(GQD[id] && GQD[id].fit > sv('tactics'));
const gqHardText = d => `Hard fighting: made for Tactics ${d.fit} or more, or for company. You have ${sv('tactics').toFixed(1)}; it will wait for you.`;
function gqOpen(id) { const d = GQD[id]; return !!d && !d.auto && gq(id).s === 'none' && !(d.after && gq(d.after).s !== 'done') && !gqShut(id) && !gqOnlineOnly(id) && !gqSeasonOff(id) && !gqTooHard(id) && (d.min || 0) <= sv(d.skill); }
function gqNextLead(done) {
  const from = GQD[done], near = id => { const n = gqOpen(id) && (GQD[id].town === from.town || LEAD_AFAR.has(id)) ? jrGiver(GQD[id]) : null; return n ? jrFar(n.x, n.y).m : Infinity; }, ok = id => near(id) < Infinity;
  const mine = Object.keys(LEAD_BY).filter(k => P.skills[k] && P.skills[k].v > 0).sort((a, b) => P.skills[b].v - P.skills[a].v).flatMap(k => LEAD_BY[k]);
  return Object.keys(GQD).find(id => GQD[id].after === done && ok(id)) || (P.cx.recs || []).map(r => r.q).find(ok) || mine.find(ok) || LEAD_ANY.filter(ok).sort((a, b) => near(a) - near(b))[0] || null;
}
function gqLead(done) {
  if (!GQD[done] || GQD[done].auto) return; if (LEAD_TIP[done]) log(LEAD_TIP[done], '#ffe08a');
  if (LEAD.off || P.cx.recHide || P.cx.track || !ghActive() || abObjective()) return;
  const held = Object.keys(gqAll()).filter(id => GQD[id] && gq(id).s === 'active' && !gqTooHard(id)).sort((a, b) => (gq(b).at || 0) - (gq(a).at || 0))[0], id = held || gqNextLead(done); if (!id) return;
  P.cx.track = id; if (held) return logKeep(`Still in hand: ${GQD[id].n}. The arrow shows the way.`, '#ffe08a', 20);
  const n = jrGiver(GQD[id]); logKeep(`${n.name.split(',')[0]} has ${dist(n, P) < 5 ? 'more work' : 'work too'}: ${GQD[id].n}. ${dist(n, P) < 5 ? 'Ask, ' : 'Follow the arrow, '}or go your own way.`, '#ffe08a', 20);
}
/* ---------- where a hunt goes ----------
   One such creature in sight, else the nearest place they live above ground. A place you stand in with none about counts as looked at for
   three minutes, so the arrow moves on to the next. Read every frame, so it thinks once a second. */
const HAUNT = {};
function haunt(types, n) {
  const key = types.join(), h = HAUNT[key] || (HAUNT[key] = { t: -9, at: undefined, seen: new Map() }); if (GT - h.t < 1 && GT >= h.t) return h.at; h.t = GT;
  let best = null, bd = 30; for (const e of ents) if (e.kind === 'mon' && types.includes(e.type) && !e.gone && !e.dead && !e.owner && !e.quest && Math.hypot(e.x - P.x, e.y - P.y) < bd) { bd = Math.hypot(e.x - P.x, e.y - P.y); best = e; }
  if (best) return h.at = { x: best.x - .5, y: best.y - .5, name: best.name || n };
  const me = surfaceOf(P.x, P.y); bd = Infinity;
  for (const s of SPAWNS) { if (!types.includes(s.type) || !(s.max > 0) || GT - (h.seen.has(s) ? h.seen.get(s) : -999) < 180 || surfaceOf(s.x, s.y).stair) continue; const d = Math.hypot(s.x - me.x, s.y - me.y); if (d < 12 && !me.stair) { h.seen.set(s, GT); continue; } if (d < bd) { bd = d; best = s; } }
  return h.at = best ? { x: best.x - .5, y: best.y - .5, name: n } : undefined;
}
const TITHE = ['tithe_acolyte', 'tithe_flayer', 'tithe_priest', 'archdaemon'];   // Wyrmhold's cult, the weakest first
/* ---------- where a dungeon's work is ----------
   types: what the work wants dead; (x, y): the dungeon's stair down, out in the open. Outside, that stair. Inside, one such creature in sight,
   else where they live on this level, else the stair toward the level they live on; the arrow used to say "the way out" all the way down.
   In another dungeon it is that stair again, so the arrow leads out first. */
const DELVE = {};
function delve(types, x, y) {
  const door = STAIRS.find(s => Math.hypot(s.x + .5 - x, s.y + .5 - y) < 4), out = door ? { x: door.x, y: door.y, name: 'The stair down' } : { x, y }, L = levelOf(P.x, P.y);
  if (!L || !door || (levelOf(door.to.x, door.to.y) || {}).dg !== L.dg) return out;
  const key = types.join(), h = DELVE[key] || (DELVE[key] = { t: -9, at: out, L: null }); if (h.L === L && GT - h.t < 1 && GT >= h.t) return h.at; h.t = GT; h.L = L;
  const to = (o, n) => ({ x: o.x - .5, y: o.y - .5, name: n }), near = list => list.sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
  const e = near(ents.filter(e => e.kind === 'mon' && types.includes(e.type) && !e.gone && !e.dead && !e.owner && levelOf(e.x, e.y) === L && Math.hypot(e.x - P.x, e.y - P.y) < 30)); if (e) return h.at = to(e, e.name);
  const homes = SPAWNS.filter(s => types.includes(s.type) && (levelOf(s.x, s.y) || {}).dg === L.dg), here = near(homes.filter(s => levelOf(s.x, s.y) === L)); if (here) return h.at = to(here, cap1(MON[here.type].n));
  const want = new Set(homes.map(s => levelOf(s.x, s.y))), seen = new Set([L]), open = [[L, null]];   // the fewest stairs first
  while (open.length) { const [l, first] = open.shift(); if (want.has(l)) return h.at = { x: first.x, y: first.y, name: levelDepth(l) > levelDepth(L) ? 'The stair down' : 'The stair up' };
    for (const s of STAIRS) { const b = levelOf(s.x + .5, s.y + .5) === l && levelOf(s.to.x, s.to.y); if (b && !seen.has(b)) { seen.add(b); open.push([b, first || s]); } } }
  return h.at = out;
}
const levelDepth = l => LEVELS.filter(o => o.dg === l.dg && o.id <= l.id).length;
/* ---------- where work is done ----------
   workplace: the nearest forge, fire, bench or still above ground, near you or else near the giver. crossing: the nearest moongate or ferry
   crew (only: 'ferry' for the ferry alone). Neither across water from where you stand. Read every frame, so they look once a second. */
const PLACES = {};
function placeOf(key, look) { const c = PLACES[key] || (PLACES[key] = { t: -9, at: undefined }); if (GT - c.t < 1 && GT >= c.t) return c.at; c.t = GT; return c.at = look(); }
function placeNear(list, o, far = Infinity) {
  if (!SHRINE_ISLES) nearestRes(); let b = null, bd = far;
  for (const s of list) { const d = Math.hypot(s.x - o.x, s.y - o.y); if (d < bd && SF_GREENHAND.sameSide(SHRINE_ISLES, o.x, o.y, s.x, s.y)) { bd = d; b = s; } }
  return b && { x: b.x - .5, y: b.y - .5, name: b.name };
}
function workplace(kinds, giver, n) {
  const at = placeOf(kinds.join() + giver.id, () => { const g = gqNpc(giver), all = STATIONS.filter(s => kinds.includes(s.k) && !s.home && !s.camp && !surfaceOf(s.x, s.y).stair).map(s => ({ x: s.x + .5, y: s.y + .5, name: n })); return placeNear(all, surfaceOf(P.x, P.y), 60) || (g && placeNear(all, g, 200)); });
  return at || gqNpc(giver);
}
function crossing(giver, only) {
  const at = placeOf('cross' + (only || ''), () => { const all = only ? [] : ANN.gates.map(g => ({ x: g.x, y: g.y, name: 'Moongate' }));
    for (const r of ANN.routes) if (!only || r.kind === only) for (const e of [r.a, r.b]) if (e) all.push({ x: e.x, y: e.y, name: r.kind === 'ferry' ? 'The ferry' : 'The boat' });
    return placeNear(all, surfaceOf(P.x, P.y)); });
  return at || gqNpc(giver);
}
/* work for outside the walls: in a town, the nearest trees out there; once you are out, no arrow, since anywhere will do */
const openCountry = giver => !protAt(P.x, P.y) ? undefined : grounds('lumberjacking', 'Outside the walls') || gqNpc(giver);
/* work that says "bring me": true while your pack holds fewer than asked, so the arrow goes where they come from first */
const lacking = (id, n) => SF.count(P.pack, id) < n;
/* ---------- where gathering goes ---------- the nearest tree or vein you may work, or water with a bank to stand on */
const GROUNDS = {};
function grounds(skill, n, far = 170) {
  const h = GROUNDS[skill] || (GROUNDS[skill] = { t: -99, at: undefined }); if (GT >= h.t && GT - h.t < (h.at ? 4 : 15)) return h.at; h.t = GT; h.at = undefined;
  const o = surfaceOf(P.x, P.y), cx = Math.floor(o.x), cy = Math.floor(o.y), stand = { kind: 'npc' };
  const fits = (x, y) => { const q = nodeAt(x, y); if (skill === 'fishing' ? tAt(x, y) !== T.WA : !q || q.skill !== skill || (sv(skill) < SF.NODE_TIER_MIN[nodeTier(x, y)] || (RES.get(y * W + x) || { n: 1 }).n <= 0)) return false; return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => canStand(stand, x + a + .5, y + b + .5)); };
  for (let r = 1; r <= far; r++) { let best = null, bd = Infinity; const see = (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < bd && fits(x, y)) { bd = d; best = { x, y, name: n }; } };
    for (let k = -r; k <= r; k++) { see(cx + k, cy - r); see(cx + k, cy + r); if (k > -r && k < r) { see(cx - r, cy + k); see(cx + r, cy + k); } }
    if (best) return h.at = best; }
}
/* ---------- who teaches what ----------
   Everyone who gives lessons (SF.SK.TRAINERS), bar outlaws and the watch: online the posts named in the welcome, offline the people
   themselves. The nearest one for each skill. */
let TEACH = null;   // { k, who, tr }: the teacher you asked the way to, on this page only
const teachPeople = () => (typeof ONW !== 'undefined' && ONW ? ONW.teachers || [] : ents.filter(e => e.kind === 'npc' && !e.gone && !e.adv)).filter(n => SF.SK.TRAINERS[n.role] && n.role !== 'outlaw' && n.role !== 'guard');
function teachMap() {
  const m = {}, me = surfaceOf(P.x, P.y); for (const n of teachPeople()) { const o = surfaceOf(n.x, n.y), d = Math.hypot(o.x - me.x, o.y - me.y); for (const k of SF.SK.TRAINERS[n.role]) if (!m[k] || d < m[k].d) m[k] = { n, d }; }
  return m;
}
const teachable = k => { const s = P.skills[k]; return !!(s && SF.SKILL[k].live && s.lock === 'raise' && s.v < SF.SK.TRAIN_CAP && SF.SK.meetsReq(P, k)); };
function teachLine(k, m) { const t = teachable(k) && m[k]; return t ? `<br>${btn('skteach', `Taught by ${esc(t.n.name.split(',')[0])} · ${jrFar(t.n.x, t.n.y).t}`, { k }, 'skt')}` : ''; }
function teachGo(k) { const t = teachMap()[k]; if (!t) return; TEACH = { k, who: t.n, tr: P.cx.track }; closePanel(); log(`${t.n.name.split(',')[0]} teaches ${SF.SKILL[k].n}. Follow the arrow.`, '#ffe08a'); refreshHud(); }
function teachObjective() {
  if (!TEACH) return null; const w = TEACH.who, met = P.talkTo && PANEL && P.talkTo.name === w.name && dist(P.talkTo, P) < 4;
  if (met || (P.cx.track && P.cx.track !== TEACH.tr)) { TEACH = null; return null; }   // you are with them, or took up other work
  const e = w.kind ? w : ents.find(n => n.kind === 'npc' && n.name === w.name) || { role: w.role, name: w.name, town: w.town, x: w.x - .5, y: w.y - .5, far: true };
  return { t: `Learn ${SF.SKILL[TEACH.k].n}: speak to ${w.name.split(',')[0]}`, at: e, teach: true };
}
/* the person the errand line names, when they are within a talk's reach and nobody in reach is your own choice: Interact beside Hale used to
   get the watch, and beside Tobias his forge. Once you have dealt with them a nearer station has its turn (stationFirst) */
function errandPerson() {
  if (P.ghost) return null; const o = questObjective(), n = o && o.at, sel = P.sel; if (!n || n.kind !== 'npc' || n.gone || n.downed || dist(n, P) > 2.5 || !/^(Speak|Return|Give|Learn|Visit|Ask|Present|Bring)/.test(o.t)) return null;
  return (sel && sel !== n && (sel.kind === 'npc' || sel.kind === 'corpse') && dist(sel, P) <= 2.5) || stationFirst(n) ? null : n;
}
/* badly hurt for the first time: which button helps. Once a session, only while a Greenhand */
function leadHurt() {
  if (LEAD.hurt || P.ghost || !(P.hp > 0) || P.hp > SF.maxHp(P) * .45 || !ghActive() || !SF.count(P.pack, 'bandage')) return; LEAD.hurt = true;
  const k = typeof kbKeyOf === 'function' ? kbKeyOf('act:firstaid', 'f') : 'f';
  logKeep(phoneUI() || !k ? 'You are badly hurt. Tap Bandage on the bar, or run: most beasts give up.' : `You are badly hurt. Press ${typeof kbLabel === 'function' ? kbLabel(k) : k.toUpperCase()} to bandage yourself, or run: most beasts give up.`, '#ffb070', 12);
}
