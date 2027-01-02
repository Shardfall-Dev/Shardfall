/* ================= Leads: what to do next, and where (docs/server/QUESTS.md "Leads") =================
   Played as a stranger (2026-12-25), minutes 10 to 60 kept running dry: work handed in left the errand line empty, a hunt's arrow pointed
   back at the man who gave it, and nothing in the game said who teaches a skill. Four small helpers, all hints: nothing is ever accepted
   for you, nothing is saved, and "Stop tracking" ends the suggestions until you track something yourself.
   - gqLead(done): a Greenhand who hands work in is pointed at one more giver
   - gqChoices(), leadCard(): from the third piece of work on, up to three ways to go on, in the giver's window and the journal (2026-12-26)
   - leadOnWay(): work done out there and more in hand close by: that first, then back to pay for both (2026-12-30)
   - workHtml(n, ids): a giver with much to offer names a few things first, the rest on asking (2026-12-30)
   - giverWay(at), placeWay(at): the moongate, boat or ferry, for a person or a place over the water or far off
   - patch(item, n): the nearest ground a reagent grows on
   - haunt(types, n): where such creatures live, for a hunt's arrow
   - grounds(skill, n): the nearest wood, water or vein, for a gatherer's arrow
   - workplace(kinds, giver, n), crossing(giver, only), delve(types, x, y), lacking(id, n): a forge or fire, a moongate or ferry, the way
     down a dungeon, and whether a thing asked for is still to be found (played for a full hour, 2026-12-25)
   - wayRound(x, y, n), arrowWay(o): the next gate or corner on the way there when a wall, moat or fence stands between (2026-12-29)
   - teachMap() / teachObjective(): who teaches a skill, and the way there from the Skills window */
const LEAD = { off: false, hurt: false, last: null, way: {}, all: null };
/* the work that follows a skill, in order; then what is good for anybody, the nearest first. Tactics points at nothing here that kills a beginner */
const LEAD_FIGHT = ['BW1', 'CG1', 'FT1'], LEAD_MINE = ['FI1', 'ED1', 'RP1'], LEAD_WOOD = ['TJ1', 'CR1'], LEAD_FISH = ['FS1', 'CK1'], LEAD_BEAST = ['TM1', 'ST1'], LEAD_MAGIC = ['MG1', 'VY1'], LEAD_HEAL = ['BD1', 'LS1'];
const LEAD_BY = { swordsmanship: LEAD_FIGHT, macefighting: LEAD_FIGHT, fencing: LEAD_FIGHT, archery: ['WM1', 'FT1'], tactics: ['FT1'], wrestling: ['FT1'], mining: LEAD_MINE, blacksmithy: ['ED1', 'RP1', 'FI1'], tinkering: ['FI1', 'RP1'],
  lumberjacking: LEAD_WOOD, carpentry: LEAD_WOOD, bowcraft: LEAD_WOOD, fishing: LEAD_FISH, cooking: LEAD_FISH, animaltaming: LEAD_BEAST, animallore: LEAD_BEAST, veterinary: LEAD_BEAST, magery: LEAD_MAGIC, healing: LEAD_HEAL, hiding: ['HD1'], camping: ['CF1'] };
const LEAD_ANY = ['BK1', 'FP1', 'BD1', 'RP1', 'TJ1', 'FS1', 'CF1', 'TM1', 'VY1'];
/* Bigger work for a trade, most of it in other towns: what comes once the city's lessons in that trade are done. Before 2026-12-26 a mage's or a
   tamer's fourth errand was the banker's counter, and a fighter back from the wolves was told nothing at all */
const BIG_FIGHT = ['BN2', 'MY2', 'VS3', 'DB1'], BIG_BEAST = ['TM2', 'RD1'], BIG_WOOD = ['HS1', 'BR1'];
const LEAD_BIG = { swordsmanship: BIG_FIGHT, macefighting: BIG_FIGHT, fencing: BIG_FIGHT, archery: BIG_FIGHT, tactics: BIG_FIGHT, wrestling: BIG_FIGHT, mining: ['MY1'], blacksmithy: ['MY1'], tinkering: ['MY1'], lumberjacking: BIG_WOOD, carpentry: BIG_WOOD, bowcraft: ['BR1', 'HS1'],
  fishing: ['MO3'], cooking: ['MY3', 'MO3'], animaltaming: BIG_BEAST, animallore: BIG_BEAST, veterinary: BIG_BEAST, magery: ['ML1'], healing: ['BN3'], alchemy: ['BN3'], hiding: ['MO2'], stealth: ['MO2'], tailoring: ['VS2'], cartography: ['MO1'], tracking: ['BN4'], musicianship: ['BN4', 'VS1'] };
/* a reason to see the realm, whatever your trade; and the counters' lessons, which wait until there is nothing better */
const LEAD_WIDE = ['BN4', 'BN1', 'VS1', 'MO3'], LEAD_LATE = ['NT1', 'NB1', 'GD1', 'ES1', 'VD1', 'HL1', 'WM1', 'LS1'];
/* work that waits for another player (company, a hired vendor): on offer and in the journal, but no arrow sends a newcomer to it, and while it is
   in hand the next lead still comes. With several things in hand "Still in hand: Shoulder to Shoulder" led back to Hale, who had nothing to say */
const LEAD_COMPANY = ['PT1', 'VD1'];
/* what is in it for you, in a few words */
const LEAD_WHY = { LT1: 'A thief, a king’s letter, and your choice what to do with it', FT1: 'Your first fight outside the walls, and worn leather to win', BN2: 'Wolves on the forest road: a real hunt', MY2: 'Ratmen in the old mine', VS3: 'The drowned dead of Vespar', DB1: 'Your first dungeon: the Sunken Bell', MY1: 'Dig and smelt for the rail-gang, for double pay', TM2: 'Win a horse of your own',
  RD1: 'Learn to ride', HS1: 'Find the ground for a house of your own', BR1: 'Arrows for the rangers, and some to keep', ML1: 'See the college of mages', BN3: 'Learn to brew a healing draught', MO2: 'Harpies: fight them, or slip past unseen', MO3: 'Feed a college', MY3: 'Feed forty miners', VS2: 'Sew for the infirmary',
  MO1: 'Chart a tide that lies', BN4: 'Follow a stolen mule through three towns', BN1: 'Cross the strait and mend a secret', VS1: 'Sail to the college isle', VY1: 'See the moongates: any town in one step', TM1: 'Win your first animal', CF1: 'Learn to camp in the wild', ST1: 'A bed for your animal', ED1: 'Forge your first blade', RP1: 'Learn to mend your gear' };
/* one more line with some work: a thing the giver has that nothing pointed at */
const LEAD_TIP = { ED1: 'Tobias keeps bigger jobs too: open his Orders for a batch of work at one price.' };
/* work that is mostly a fight, begun below the Tactics it is made for: nobody is stopped, but the giver says so and no lead points at it */
const gqTooHard = id => !!(GQD[id] && GQD[id].fit > sv('tactics'));
/* band: made for company at any skill; arms: a dungeon fight with a bar of its own. The numbers are measured: docs/design/QUEST_DIFFICULTY.md */
const gqHardText = d => d.band ? 'Hard fighting: made for company of three or more, whatever your Tactics.' : `Hard fighting: made for Tactics ${d.fit} or more, or for company. You have ${sv('tactics').toFixed(1)}; it will wait for you.`;
const gqWarnText = id => { const d = GQD[id]; return d && (d.fit || d.arms) ? (gqTooHard(id) || d.band ? gqHardText(d) + ' ' : '') + 'Go in armour a smith has made: what the shops sell will not hold down there.' : ''; };
function gqOpen(id) { const d = GQD[id]; return !!d && !d.auto && gq(id).s === 'none' && !(d.after && gq(d.after).s !== 'done') && !gqShut(id) && !gqOnlineOnly(id) && !gqSeasonOff(id) && !gqTooHard(id) && (d.min || 0) <= sv(d.skill); }
const leadSkills = () => Object.keys(P.skills).filter(k => P.skills[k] && P.skills[k].v > 0).sort((a, b) => P.skills[b].v - P.skills[a].v);
const leadWho = id => gqOpen(id) ? jrGiver(GQD[id]) : null, leadFar = id => { const n = leadWho(id); return n ? jrFar(n.x, n.y).m : Infinity; };
const leadBig = () => { const sk = leadSkills(); return sk.flatMap(k => LEAD_BIG[k] || []).find(leadWho); };
const leadNear = L => L.filter(leadWho).sort((a, b) => leadFar(a) - leadFar(b))[0];
/* the best next piece of work: the follow-up, what else is asked in the town you came to, your trade's work (the city's, then
   the bigger; the best skill first), then what is good for anybody. Never the drill of a weapon you do not use: an archer was sent to Hale's rats with a borrowed sword */
function gqNextLead(done) {
  const from = GQD[done] ? GQD[done].town : 'abeerdoom', here = id => (GQD[id].town === from || GQD[id].town === 'abeerdoom') && leadWho(id), local = from !== 'abeerdoom' && leadNear(Object.keys(GQD).filter(id => GQD[id].town === from && !LEAD_LATE.includes(id)));
  return Object.keys(GQD).find(id => GQD[id].after === done && !LEAD_LATE.includes(id) && leadWho(id)) || (P.cx.recs || []).map(r => r.q).find(id => GQD[id] && here(id)) || local || leadSkills().flatMap(k => (LEAD_BY[k] || []).filter(here).concat(LEAD_BIG[k] || [])).find(leadWho)
    || leadNear(LEAD_ANY) || leadNear(LEAD_LATE.filter(id => !LEAD_COMPANY.includes(id))) || LEAD_WIDE.find(leadWho) || null;
}
/* what is in hand: ready to hand in first, then the newest */
const leadHeld = () => Object.keys(gqAll()).filter(id => GQD[id] && gq(id).s === 'active' && (gqReady(id) || !gqTooHard(id) && !LEAD_COMPANY.includes(id))).sort((a, b) => gqReady(b) - gqReady(a) || (gq(b).at || 0) - (gq(a).at || 0));
const leadTown = id => SF.BOARD.NAMES[GQD[id].town] || (GQD[id].town === 'skaraland' ? 'the Brackenwold ferry' : '');
function gqLead(done) {
  if (!GQD[done] || GQD[done].auto) return; LEAD.last = done; if (LEAD_TIP[done]) log(LEAD_TIP[done], '#ffe08a');
  if (LEAD.off || P.cx.recHide || P.cx.track || !ghActive() || abObjective()) return;
  const held = leadHeld()[0], id = held || gqNextLead(done); if (!id) return;
  P.cx.track = id; if (held) return logKeep(`${gqReady(id) ? 'Ready to hand in' : 'Still in hand'}: ${GQD[id].n}. The arrow shows the way.`, '#ffe08a', 20);
  const n = jrGiver(GQD[id]), who = n.name.split(',')[0], near = dist(n, P) < 5, why = LEAD_WHY[id];
  if (GQD[id].town !== 'abeerdoom' && GQD[id].town !== GQD[done].town) return logKeep(`Further off now: ${why ? why + '. ' : ''}${who}${leadTown(id) ? (GQD[id].town === 'skaraland' ? ' at ' : ' in ') + leadTown(id) : ''} pays ${gqPrize(GQD[id]).gold} gold. ${giverWay(n) ? (giverWay(n).n.startsWith('Moongate') ? 'The arrow leads to the moongate' : 'The arrow leads to the boat') : 'Follow the arrow'}, or go your own way.`, '#ffe08a', 25);
  logKeep(`${who} has ${near ? 'more work' : 'work too'}: ${GQD[id].n}. ${near ? 'Ask, ' : 'Follow the arrow, '}or go your own way.`, '#ffe08a', 20);
}
/* The arrow of finished work points home. With other work in hand a short way off it goes there first: a recruit with the thief behind them walked
   181 m back to Hale and the same road out again for the skeleton, 73 m from where the thief fell: 804 m for both, now 477. Asked once, as a piece of work becomes ready */
const WAY_NEAR = 110;
function leadOnWay() {
  const id = P.cx.track; if (!id || !GQD[id] || !gqReady(id)) { if (id) delete LEAD.way[id]; return; } if (LEAD.way[id]) return; LEAD.way[id] = 1;
  if (LEAD.off || P.cx.recHide || P.ghost || !ghActive() || TEACH) return; const g = jrGiver(GQD[id]), home = g ? dist(g, P) : 0; if (home < 30) return; let best = null, bd = Math.min(WAY_NEAR, home * 1.3);   // straight lines: Hale is 56 m from the thief over the castle wall and 181 m by the gate
  for (const k of leadHeld()) { if (k === id || gqReady(k)) continue; const s = GQD[k].steps[gqStep(k)], a = s && s.at(); if (!a || !Number.isFinite(a.x) || levelAt(Math.floor(a.x), Math.floor(a.y)) !== levelAt(Math.floor(P.x), Math.floor(P.y))) continue; const d = dist(a, P); if (d < bd) { bd = d; best = k; } }
  if (!best) return; P.cx.track = best; logKeep(`${GQD[id].n} is ready to hand in, and ${GQD[best].n} is only ${Math.round(bd)} m from here. The arrow goes there first; the pay will wait.`, '#ffe08a', 20); refreshHud();
}
/* ---------- where next ----------
   The arrow shows one way on. From the third piece of work the giver's window, and the journal while nothing is tracked, name up to three:
   what the arrow shows (or is still in hand), the bigger work of your trade, and something close by or something quite different */
function gqChoices() {
  const out = [], add = id => { if (id && GQD[id] && !out.includes(id) && out.length < 3) out.push(id); }, t = P.cx.track;
  if (t && GQD[t] && gq(t).s !== 'done') add(t); add(leadHeld()[0]); add(gqNextLead(LEAD.last)); add(leadBig());
  add(leadNear(LEAD_ANY.filter(id => !out.includes(id)))); for (const id of LEAD_WIDE) if (leadWho(id)) add(id);
  return out;
}
const leadOpen = () => !P.cx.recHide && ghActive() && !abObjective() && Object.keys(gqAll()).filter(id => GQD[id] && id !== 'RM2' && gq(id).s === 'done').length >= 3;
/* the work just handed in stands first in its giver's window, with the card under it: at the foot of a long list nobody saw it */
const leadTop = id => LEAD.last === id && leadOpen(), leadFirst = ids => ids.some(leadTop) ? [...ids.filter(leadTop), ...ids.filter(id => !leadTop(id))] : ids;
/* ---------- a few things at a time ----------
   Sergeant Hale had up to six pieces of work on one page, one of them for two people, and newcomers left with several open. A giver's Work page shows
   what is in hand, then at most three things in hand and on offer together (always one offer); one press shows all the rest. It is only the page: nothing
   is locked, no order is asked for, and Accept works as before. Work that needs company waits until somebody is about */
const WORK_FEW = 3, WORK_COMPANY = ['PT1'], COMPANY_NEAR = 40;
const companyNear = (W = ONW) => !!W && (!!(W.party && W.party.members && W.party.members.length) || [...W.remotes.values()].some(e => e.kind === 'remote' && !e.gone && !e.ghost && dist(e, P) <= COMPANY_NEAR));
const workWaits = id => WORK_COMPANY.includes(id) && gq(id).s === 'none' && !companyNear();
const workOffer = id => gq(id).s === 'none' && !(GQD[id].after && gq(GQD[id].after).s !== 'done') && !gqShut(id);
/* what suits you first: what the arrow leads to, what you were sent for, the letter, your trade's work; what you cannot take yet comes last */
function workRank(id) {
  if (!gqOpen(id)) return 9; if (P.cx.track === id) return 0; if ((P.cx.recs || []).some(r => r.q === id)) return 1; if (id === 'LT1') return 2; if (WORK_COMPANY.includes(id)) return 3;
  return leadSkills().some(k => (LEAD_BY[k] || []).includes(id) || (LEAD_BIG[k] || []).includes(id)) ? 4 : LEAD_LATE.includes(id) ? 6 : 5;
}
function workHtml(n, ids) {
  const L = leadFirst(ids), offers = L.filter(id => workOffer(id) && !leadTop(id)), waits = offers.filter(workWaits), open = offers.filter(id => !waits.includes(id));
  const held = L.filter(id => gq(id).s === 'active' || leadTop(id) || (gq(id).s === 'done' && gqOwed(id))), rest = L.filter(id => !offers.includes(id) && !held.includes(id));
  if (offers.length <= WORK_FEW && !waits.length) return L.map(gqBlock).join('');
  const all = LEAD.all === n.name, room = Math.max(1, WORK_FEW - held.filter(id => gq(id).s === 'active').length), pick = open.map((id, i) => [workRank(id), i, id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(r => r[2]);
  const shown = all ? pick : pick.slice(0, room), more = pick.length - shown.length + (all ? 0 : waits.length);
  const wait = id => gqOnlineOnly(id) ? gqBlock(id) : `<div class="sec">${esc(GQD[id].n)}</div><p class="note">This takes two. Ask again when another adventurer is near, or when you are in a party.</p>`;
  return held.concat(shown).map(gqBlock).join('') + (more ? `<div class="row">${btn('gqmoreall', `Ask what else there is (${more} more)`, {})}</div>` : '') + (all ? waits.map(wait).join('') : '') + rest.map(gqBlock).join('');
}
function leadCard(other) {   // other: under the card of what is tracked, the ways that are not it (they showed only with nothing tracked, NPE-09)
  const L = leadOpen() ? gqChoices().filter(id => !other || id !== P.cx.track) : []; if (!L.length) return '';
  return `<div class="sec">${other ? 'Or go another way' : 'Where next?'}</div>` + L.map(id => { const d = GQD[id], held = gq(id).s === 'active', n = jrGiver(d), f = n && jrFar(n.x, n.y), near = f && f.m <= 2;
    const where = held ? 'In hand' : n ? `${esc(n.name.split(',')[0])}${d.town !== 'abeerdoom' && leadTown(id) ? ', ' + esc(leadTown(id)) : ''} · ${near ? 'right here' : giverWay(n) ? (giverWay(n).n.startsWith('Moongate') ? 'by moongate' : 'by boat') : f.t}` : '';
    return `<div class="row"><span class="nm"><b>${esc(d.n)}</b><br><small>${LEAD_WHY[id] ? esc(LEAD_WHY[id]) + '. ' : ''}${where} · ${esc(gqRewardText(d))}</small></span>${near && !held ? '' : btn('gqgo', P.cx.track === id ? 'Go' : 'Go here', { q: id }, P.cx.track === id ? 'ac' : '')}</div>`; }).join('');
}
function leadGo(id) { if (!GQD[id] || gq(id).s === 'done') return; P.cx.track = id; LEAD.off = false; TEACH = null; closePanel(); const o = questObjective(); if (o) log(`${o.t}. Follow the arrow.`, '#ffe08a'); refreshHud(); }
/* the way there: somebody or some place over the water or a long walk off. The moongate, boat or ferry nearest you, when one that lands near
   them saves much of the road. The arrow used to point straight over the sea, and it sent a traveller standing at the Brackenwold ferry to a
   moongate in Abeerdoom. Read every frame, so it thinks once a second */
const CREW = { ferry: 'ferry', moon: 'boat', packet: 'packet', royal: 'royalboat' };   // whose hand each route is in (src/online.js ON_BOAT_ROUTE)
function wayHops() {
  const out = [], crew = [...(typeof ONW !== 'undefined' && ONW ? ONW.givers : []), ...ents.filter(e => e.kind === 'npc' && !e.gone)];
  for (const a of ANN.gates) for (const b of ANN.gates) if (a !== b) out.push({ a, b, to: b, n: 'Moongate to ' + b.n });
  for (const r of ANN.routes) for (const [a, b] of [[r.a, r.b], [r.b, r.a]]) {
    const who = crew.find(c => c.role === CREW[r.id] && Math.hypot(c.x - a.x, c.y - a.y) < 25), at = who || a;
    out.push({ a: { x: at.x, y: at.y }, b, to: b, n: `${who ? who.name.split(',')[0] + ', ' : ''}${r.kind} to ${b.n}` }); }
  return out;
}
function giverWay(n) {
  if (!n || P.ghost || !Number.isFinite(n.x)) return null;
  const at = placeOf('way' + n.name + (n.role ? '' : Math.round(n.x / 8) + ',' + Math.round(n.y / 8)), () => { if (!SHRINE_ISLES) nearestRes(); const t = surfaceOf(n.x, n.y), o = surfaceOf(P.x, P.y, t), same = (a, b) => SF_GREENHAND.sameSide(SHRINE_ISLES, a.x, a.y, b.x, b.y), far = (a, b) => same(a, b) ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity, walk = far(o, t); let best = null, bd = walk * .6;
    for (const h of wayHops()) { const d = far(o, h.a) + far(h.b, t) + 20; if (d < bd) { bd = d; best = { x: h.a.x, y: h.a.y, n: h.n }; } }
    return best; });
  return at || null;
}
/* the same for a place the work sends you to: only when it is a real journey, so a wood or a shore close by keeps its plain arrow.
   led: escortBank has chosen the way already, since no moongate carries a traveller in your care */
function placeWay(at) {
  if (!at || at.led || at.kind === 'mon' || !Number.isFinite(at.x)) return null; const t = surfaceOf(at.x, at.y), o = surfaceOf(P.x, P.y, t), d = Math.hypot(o.x - t.x, o.y - t.y); if (d < 12) return null;
  if (!SHRINE_ISLES) nearestRes(); return d > 250 || (tAt(Math.floor(t.x), Math.floor(t.y)) !== T.WA && !SF_GREENHAND.sameSide(SHRINE_ISLES, o.x, o.y, t.x, t.y)) ? giverWay(at) : null;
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
  const key = types.join(), h = DELVE[key] || (DELVE[key] = { t: -9, at: out, L: null, seen: new Map() }); if (h.L === L && GT - h.t < 1 && GT >= h.t) return h.at; h.t = GT; h.L = L;
  const to = (o, n) => ({ x: o.x - .5, y: o.y - .5, name: n }), near = list => list.sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
  const e = near(ents.filter(e => e.kind === 'mon' && types.includes(e.type) && !e.gone && !e.dead && !e.owner && levelOf(e.x, e.y) === L && Math.hypot(e.x - P.x, e.y - P.y) < 30)); if (e) return h.at = to(e, e.name);
  /* a room you stand in with none about counts as looked at for three minutes, as on a hunt above ground: the arrow used to stay on the room you had just emptied */
  const all = SPAWNS.filter(s => types.includes(s.type) && (levelOf(s.x, s.y) || {}).dg === L.dg); for (const s of all) if (levelOf(s.x, s.y) === L && Math.hypot(s.x - P.x, s.y - P.y) < 8) h.seen.set(s, GT);
  const left = all.filter(s => !(GT - (h.seen.has(s) ? h.seen.get(s) : -999) < 180)), homes = left.length ? left : all, here = near(homes.filter(s => levelOf(s.x, s.y) === L)); if (here) return h.at = to(here, cap1(MON[here.type].n));
  const want = new Set(homes.map(s => levelOf(s.x, s.y))), seen = new Set([L]), open = [[L, null]];   // the fewest stairs first
  while (open.length) { const [l, first] = open.shift(); if (want.has(l)) return h.at = { x: first.x, y: first.y, name: levelDepth(l) > levelDepth(L) ? 'The stair down' : 'The stair up' };
    for (const s of STAIRS) { const b = levelOf(s.x + .5, s.y + .5) === l && levelOf(s.to.x, s.to.y); if (b && !seen.has(b)) { seen.add(b); open.push([b, first || s]); } } }
  return h.at = out;
}
const levelDepth = l => LEVELS.filter(o => o.dg === l.dg && o.id <= l.id).length;
/* ---------- where work is done ----------
   workplace: the nearest forge, fire, bench or still above ground, near you, else near the giver, else in Abeerdoom (Vespar and Brackenwold
   have no bench and no still: the arrow led back to the giver, who could not help). crossing: the nearest moongate or ferry
   crew (only: 'ferry' for the ferry alone). Neither across water from where you stand. Read every frame, so they look once a second. */
const PLACES = {};
function placeOf(key, look) { const c = PLACES[key] || (PLACES[key] = { t: -9, at: undefined }); if (GT - c.t < 1 && GT >= c.t) return c.at; c.t = GT; return c.at = look(); }
function placeNear(list, o, far = Infinity) {
  if (!SHRINE_ISLES) nearestRes(); let b = null, bd = far;
  for (const s of list) { const d = Math.hypot(s.x - o.x, s.y - o.y); if (d < bd && SF_GREENHAND.sameSide(SHRINE_ISLES, o.x, o.y, s.x, s.y)) { bd = d; b = s; } }
  return b && { x: b.x - .5, y: b.y - .5, name: b.name };
}
function workplace(kinds, giver, n) {
  const at = placeOf(kinds.join() + giver.id, () => { const g = gqNpc(giver), all = STATIONS.filter(s => kinds.includes(s.k) && !s.home && !s.camp && !surfaceOf(s.x, s.y).stair).map(s => ({ x: s.x + .5, y: s.y + .5, name: n })); return placeNear(all, surfaceOf(P.x, P.y), 60) || (g && placeNear(all, g, 200)) || (kinds[0] !== 'fire' && placeNear(all, ANN.gates.find(m => m.id === 'abeerdoom') || surfaceOf(P.x, P.y))); });   // a fire you light yourself
  return at || gqNpc(giver);
}
function crossing(giver, only) {
  const at = placeOf('cross' + (only || ''), () => { const all = only ? [] : ANN.gates.map(g => ({ x: g.x, y: g.y, name: 'Moongate' }));
    for (const r of ANN.routes) if (!only || r.kind === only) for (const e of [r.a, r.b]) if (e) all.push({ x: e.x, y: e.y, name: r.kind === 'ferry' ? 'The ferry' : 'The boat' });
    return placeNear(all, surfaceOf(P.x, P.y)); });
  return at || gqNpc(giver);
}
/* the nearest ground off town land. grounds() only knows trees you may fell, and round Moonglen a beginner may fell none */
function openGround(n) {
  return placeOf('open', () => { const o = surfaceOf(P.x, P.y), cx = Math.floor(o.x), cy = Math.floor(o.y), fits = (x, y) => tAt(x, y) === T.G && !protAt(x, y) && canStand(P, x + .5, y + .5);
    for (let r = 2; r <= 240; r += 2) { let b = null, bd = Infinity; for (let k = -r; k <= r; k += 2) for (const [x, y] of [[cx + k, cy - r], [cx + k, cy + r], [cx - r, cy + k], [cx + r, cy + k]]) { const d = Math.hypot(x - cx, y - cy); if (d < bd && fits(x, y)) { bd = d; b = { x, y, name: n }; } } if (b) return b; } });
}
/* the bank a traveller in your care asked for (src/boards-ui.js; online the server says which town, BDS.to). A moongate does not carry them, so over
   the water it is the ferry or the boat that saves most of the road */
function escortBank(giver) {
  const to = SF.ESCORT.TOWNS[BDS.esc ? BDS.esc.st.to : BDS.to]; if (!to) return gqNpc(giver);
  return placeOf('escort' + to.n, () => {
    if (!SHRINE_ISLES) nearestRes(); const o = surfaceOf(P.x, P.y), far = (a, b) => SF_GREENHAND.sameSide(SHRINE_ISLES, a.x, a.y, b.x, b.y) ? Math.hypot(a.x - b.x, a.y - b.y) : 5000;   // 5000: another crossing still to come
    if (far(o, to) < 5000) return { x: to.x - .5, y: to.y - .5, name: 'The bank in ' + to.n, led: true };
    let best = null, bd = Infinity; for (const r of ANN.routes) for (const [a, b] of [[r.a, r.b], [r.b, r.a]]) { const w = far(o, a); if (w >= 5000) continue; const d = w + far(b, to); if (d < bd) { bd = d; best = { x: a.x, y: a.y, name: (r.kind === 'ferry' ? 'The ferry to ' : 'The boat to ') + b.n, led: true }; } }
    return best; }) || gqNpc(giver);
}
/* work for outside the walls: in a town, the nearest trees out there; once you are out, no arrow, since anywhere will do */
const openCountry = giver => !protAt(P.x, P.y) ? undefined : grounds('lumberjacking', 'Outside the walls') || openGround('Outside the walls') || gqNpc(giver);
/* a player's hired vendor in sight; none: no arrow, since nobody but the criers knows where players keep shop (it led back to Hal, who had nothing to say) */
const hiredVendor = () => [...ents].filter(e => e.kind === 'npc' && e.counter === 'vendor' && !e.gone).sort((a, b) => dist(a, P) - dist(b, P))[0];
/* work that says "bring me": true while your pack holds fewer than asked, so the arrow goes where they come from first */
const lacking = (id, n) => SF.count(P.pack, id) < n;
/* ---------- where gathering goes ---------- the nearest tree or vein you may work, or water with a bank to stand on */
const GROUNDS = {};
function grounds(skill, n, far = 240) {   // 240: from the middle of Abeerdoom the nearest trees are 175 tiles off, and at 170 the arrow turned back to the giver
  const h = GROUNDS[skill] || (GROUNDS[skill] = { t: -99, at: undefined }); const hd = h.at ? Math.hypot(h.at.x - P.x, h.at.y - P.y) : 0; if (GT >= h.t && GT - h.t < (hd < 60 ? 4 : 15) && hd < far * 1.5 && Math.hypot(h.px - P.x, h.py - P.y) < 60) return h.at; h.t = GT; h.px = P.x; h.py = P.y; h.at = undefined;   // px, py: where you stood; through a moongate the old answer is worth nothing
  const o = surfaceOf(P.x, P.y), cx = Math.floor(o.x), cy = Math.floor(o.y), stand = { kind: 'npc' };
  const fits = (x, y) => { const q = nodeAt(x, y); if (skill === 'fishing' ? tAt(x, y) !== T.WA : !q || q.skill !== skill || (sv(skill) < SF.NODE_TIER_MIN[nodeTier(x, y)] || (RES.get(y * W + x) || { n: 1 }).n <= 0)) return false; return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => canStand(stand, x + a + .5, y + b + .5)); };
  for (let r = 1; r <= far; r++) { let best = null, bd = Infinity; const see = (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < bd && fits(x, y)) { bd = d; best = { x, y, name: n }; } };
    for (let k = -r; k <= r; k++) { see(cx + k, cy - r); see(cx + k, cy + r); if (k > -r && k < r) { see(cx - r, cy + k); see(cx + r, cy + k); } }
    if (best) return h.at = best; }
}
/* the nearest patch that gives a reagent (marshroot grows by Moonglen and by the capital, nowhere else), on your side of the water or else anywhere */
const PATCHES = {};
function patch(item, n) {
  return placeOf('patch' + item, () => { if (!PATCHES[item]) { const L = PATCHES[item] = [], stand = { kind: 'npc' }; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const t = tAt(x, y); if (NODE[t] === 'forage' && NODE_OUT[t] === item && !surfaceOf(x, y).stair && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => canStand(stand, x + a + .5, y + b + .5))) L.push({ x: x + .5, y: y + .5, name: n }); } }
    const o = surfaceOf(P.x, P.y), full = PATCHES[item].filter(q => (RES.get(Math.floor(q.y) * W + Math.floor(q.x)) || { n: 1 }).n > 0); let b = null, bd = Infinity; for (const q of full) { const d = Math.hypot(q.x - o.x, q.y - o.y); if (d < bd) { bd = d; b = q; } }
    return placeNear(full, o) || (b && { x: b.x - .5, y: b.y - .5, name: b.name }) || undefined; });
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
  return (sel && sel !== n && (sel.kind === 'npc' || sel.kind === 'corpse') && dist(sel, P) <= 2.5) || (!/^(Return|Give)/.test(o.t) && stationFirst(n)) ? null : n;   // the work is done and they wait for it: beside Tobias the forge opened at every press, and the dagger could not be handed in
}
/* the errand's next step is worked at the station you stand beside: it comes before the keeper you have already dealt with, however near they
   are. Straight after Tobias's errand was taken, E at his anvil opened his shop, since he stood nearer than the anvil */
function errandStation() {
  const o = P.ghost ? null : questObjective(), a = o && !o.way && o.at; if (!a || a.kind === 'npc' || a.role || !Number.isFinite(a.x)) return false;
  const s = nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']); return !!s && Math.hypot(a.x - s.x, a.y - s.y) <= 1.6;
}
/* the vein, tree or patch the errand's arrow points at, once you stand beside it. Interact takes that one and not whatever is nearest: by
   Moonglen's fields it cut flax while the work asked for the marshroot beside it. errandHere: and it comes before a keeper you have already
   dealt with, whose window opened again at every stroke beside Dena's marked vein */
function errandNode() {
  const o = P.ghost ? null : questObjective(), a = o && !o.way && o.at; if (!a || a.kind || a.role || !Number.isFinite(a.x) || Math.hypot(a.x + .5 - P.x, a.y + .5 - P.y) > 2) return null;
  const n = nodeAt(Math.floor(a.x), Math.floor(a.y)); return n && n.skill !== 'fishing' ? n : null;
}
const errandHere = n => !!n && SERVED === n && (!!errandNode() || errandStation());
/* badly hurt for the first time: which button helps. Once a session, only while a Greenhand */
function leadHurt() {
  if (LEAD.hurt || P.ghost || !(P.hp > 0) || P.hp > SF.maxHp(P) * .45 || !ghActive() || !SF.count(P.pack, 'bandage')) return; LEAD.hurt = true;
  const k = tipBtn('act:firstaid', 'f');   // on a controller its button, not the F of a keyboard nobody has in hand
  logKeep(tipTouch() ? 'You are badly hurt. Tap Bandage on the bar, or run: most beasts give up.' : `You are badly hurt. ${k ? `Press ${k} to bandage yourself` : tipNone('act:firstaid', 'Bandage').replace(/\.$/, '')}, or run: most beasts give up.`, '#ffb070', 12);
}
/* ---------- round what stands between ----------
   The arrow pointed straight at its goal: from the barracks through the castle's wall and moat, by the cemetery through its fence (QA-02, QA-05,
   2026-12-29). Now it asks the townsfolk's own path search which way a body can walk and points at the next gate on that way, or at the next
   corner when even the gate is round something. A pointer only: nobody is moved, no line is drawn on the ground, nothing is saved, and where the
   straight line is walkable, or the goal is over WAYR.MAX metres off, it stays the plain arrow it was. The search runs in slices of WAYR.MS a frame. */
const WAYR = { MS: 2.5, MAX: 300, gx: 0, gy: 0, path: null, len: null, gates: [], i: 0, job: null, epoch: -1, next: -9, t: -9, out: null, searches: 0 };
/* the ways in and out that have a name: [x, y, name, name in a sentence] */
const WAY_GATES = () => WAYR.named || (WAYR.named = (() => { const A = AB_PLAN.anchors; return [[A.gatehouse[0] + 1, A.gatehouse[1], 'Castle gate', 'the castle gate'], [A.drawbridge[0] + 3.5, A.drawbridge[1], 'Royal drawbridge', 'the drawbridge'],
  [...A.gate_north, 'North Gate', 'the North Gate'], [...A.gate_east, 'East Gate', 'the East Gate'], [...A.gate_west, 'West Gate', 'the West Gate'], [AB_PLAN.grave[2] - 3.5, AB_CEM.gate[0] + 1, 'Cemetery gate', 'the cemetery gate']]; })());
function wayRound(gx, gy, name) {
  const w = WAYR, d0 = Math.hypot(gx - P.x, gy - P.y); if (P.ghost || !(d0 > 4) || d0 > w.MAX || navLevel(P.x, P.y) !== navLevel(gx, gy)) return null;
  const off = Math.hypot(gx - w.gx, gy - w.gy); if (off > 3) { if (off > 12) { w.path = null; w.out = null; w.next = -9; } w.gx = gx; w.gy = gy; w.job = null; w.stale = true; }   // someone walking keeps the old way until the new one is found
  if (w.job) { const end = performance.now() + w.MS; let st; do st = w.job.step(400); while (st === 'running' && performance.now() < end); if (st === 'running') return w.path ? w.out : null; wayFound(w, w.job); w.job = null; w.t = -9; }
  if (GT - w.t < .25 && GT >= w.t) return w.out; w.t = GT; w.out = null;
  if (segFree(P.x, P.y, gx, gy, true)) return null;   // nothing in between
  const ask = () => { if (GT < w.next && GT > w.next - 60) return; w.next = GT + 2; w.stale = false; w.epoch = NAV.epoch; w.searches++; const [sx, sy] = navSnap(Math.floor(P.x), Math.floor(P.y)), [tx, ty] = navSnap(Math.floor(gx), Math.floor(gy)), pad = 110, o = { doors: true };
    w.job = SIM.newSearch({ sx, sy, gx: tx, gy: ty, passable: navPass(o), canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 150000, goalR: 1.5, bounds: [Math.max(0, Math.min(sx, tx) - pad), Math.max(0, Math.min(sy, ty) - pad), Math.min(W - 1, Math.max(sx, tx) + pad), Math.min(H - 1, Math.max(sy, ty) + pad)] }); };
  if (!w.path) { ask(); return null; }
  /* where you are on it: the nearest step from a little behind the last one on; off it, a new way is looked for and the old one still serves */
  const T = w.path, at = j => [T[j][0] + .5, T[j][1] + .5], dist2 = j => Math.hypot(T[j][0] + .5 - P.x, T[j][1] + .5 - P.y); let i = w.i, bd = Infinity;
  for (let j = Math.max(0, w.i - 20); j < Math.min(T.length, w.i + 60); j++) { const d = dist2(j); if (d < bd) { bd = d; i = j; } }
  if (bd > 9) { ask(); if (bd > 25) { w.path = null; return null; } } else if (w.stale) ask();
  w.i = i; const end = T.length - 1, gate = w.gates.find(q => q.j > i && Math.hypot(q.x - P.x, q.y - P.y) > 1.5);
  const to = gate || { x: gx, y: gy, j: end, say: name };   // only ever a point in plain sight: a gate named through a wall swung the arrow to and fro at every doorway
  if (gate && wayFree(to.x, to.y)) return w.out = { x: gate.x, y: gate.y, n: gate.n };
  let k = i, miss = 0; for (let j = i + 1; j <= to.j && miss < 4 && w.len[j] - w.len[i] < 70; j += 2) { const [x, y] = at(j); if (wayFree(x, y)) { k = j; miss = 0; } else miss++; }
  while (k < to.j && dist2(k) < 1.8) k++;   // at the corner itself: a step or two on round it
  const [x, y] = at(k); return w.out = { x, y, n: gate && Math.hypot(x - gate.x, y - gate.y) < 5 ? gate.n : 'This way' + (to.say ? ' to ' + to.say : '') };
}
/* can you walk straight there? Walls and water all the way, tree trunks only for the first stretch: further off you see them coming */
function wayFree(x, y) {
  const d = Math.hypot(x - P.x, y - P.y), n = Math.ceil(Math.min(d, 20) * 3); for (let i = 1; i < n; i++) if (navTrunk(P.x + (x - P.x) * i / 3 / d, P.y + (y - P.y) * i / 3 / d)) return false;
  return segFree(P.x, P.y, x, y, true);
}
function wayFound(w, s) {
  if (s.status !== 'found' || s.path.length < 2) { w.path = null; w.next = GT + 15; return; }   // no way on foot: the plain arrow, and another look later
  const T = w.path = s.path, L = w.len = [0]; w.i = 0; for (let j = 1; j < T.length; j++) L.push(L[j - 1] + Math.hypot(T[j][0] - T[j - 1][0], T[j][1] - T[j - 1][1]));
  w.gates = []; for (const [x, y, n, say] of WAY_GATES()) { let b = -1, bd = 3; for (let j = 0; j < T.length; j++) { const d = Math.hypot(T[j][0] + .5 - x, T[j][1] + .5 - y); if (d < bd) { bd = d; b = j; } } if (b >= 0) w.gates.push({ j: b, x, y, n, say }); }
  w.gates.sort((a, b) => a.j - b.j);
}
/* what the golden arrow points at before the goal itself, or null: the way the objective names (a moongate, a boat), the door of the building
   you or the goal are in (arrowVia), and round whatever stands before that. The court's way (abCourtWay) is made by hand and stays as it is */
function arrowWay(o) {
  if (!o || !o.at && !o.way) return null; const k = o.at && !o.at.kind ? .5 : 0;
  if (o.way) return o.lead ? o.way : wayRound(o.way.x, o.way.y, '') || o.way;
  if (!Number.isFinite(o.at.x)) return null;
  const gx = o.at.x + k, gy = o.at.y + k, name = o.at.kind === 'mon' ? '' : (o.at.name || '').split(',')[0], via = arrowVia(gx, gy);
  if (via && !via.out && via.n === 'The door' && name && Math.hypot(via.x - P.x, via.y - P.y) > 12) via.n = name;   // from afar it is who or what you go to: "The door · 937 m" said nothing
  return via ? (via.near ? via : wayRound(via.x, via.y, name) || via) : wayRound(gx, gy, name);
}
