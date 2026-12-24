/* Shardfall banner war (SF_BANNER): the two sworn sides, the Crown's Oath and the Scarlet Pact (docs/design/BANNER_WAR.md, UOR-8,
   row BW-01). One pure file (no DOM, no network, no clock of its own), shared like shared/law.js: the server's realm registry
   (server/src/world/banner.ts) asks it every rule; the page may use its names and tags. Times are epoch milliseconds given by the
   caller. Numbers are the classic ones from the faction publish (uo.com, Publish 8, 5 December 2000) unless the design says ours.
   · Sides: 'oath' and 'pact'. Two sworn characters of different sides are enemies (also in the 7-day resign window).
   · Swearing: one sworn character per account, never a Greenhand, the Oath refuses a murderer who comes alone, a 7-day wait after
     leaving before swearing again, and the balance rule (once 30 are sworn, no side may grow past 1.5 times the other).
   · Kill points: 10 % of the victim's points to the killer (at least 1 from 1 to 19), a deficit of 1 per death at 0 points (at most 6:
     a victim in deficit gives 1, one at the cap gives nothing), 1 % a day atrophy above 10, a daily gift of 5 that arrives as 4.
   · Ranks 1-10 by place in the side's list (classic percentile bands; 40-49 % is rank 3), titles per side, sworn-gear caps by rank.
   · War-weary: one third of every skill for 20 minutes after falling to an enemy. */
(function (root, factory) {
  const B = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = B; else root.SF_BANNER = B;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const B = { VERSION: '1.0.0' };
  const DAY = 24 * 3600 * 1000, HOUR = 3600 * 1000, MIN = 60 * 1000;
  B.SIDES = ['oath', 'pact'];
  B.SIDE = {
    oath: { id: 'oath', name: "Crown's Oath", short: 'o', tag: 'Oath', patron: 'Lord Scottish', stronghold: 'Oathwatch', colors: ['#2a4fa8', '#d8b03a'], takesReds: 'guild' },
    pact: { id: 'pact', name: 'Scarlet Pact', short: 'p', tag: 'Pact', patron: 'Vharra the Red', stronghold: 'Scarlet Spire', colors: ['#b01e24', '#141010'], takesReds: 'always' } };
  B.LONG = { o: 'oath', p: 'pact' };
  /* every timer and number in one place (design §15: each is one constant the owner may change) */
  B.CFG = {
    resignMs: 7 * DAY,          // a resigning character stays sworn this long
    rejoinMs: 7 * DAY,          // and may not swear again for this long after it left (ours)
    balanceFrom: 30,            // the balance rule applies once this many are sworn in all
    balanceRatio: 1.5,          // no side may grow past this times the other
    killShare: 0.10, killMinFrom: 1, killMinTo: 19,
    deficitCap: 6,
    atrophyAbove: 10, atrophyPerDay: 0.01,
    giftMin: 10, giftOut: 5, giftIn: 4, giftEveryMs: DAY,
    marksPerKp: 40,
    wearyMs: 20 * MIN, wearyFrac: 1 / 3,
    repeatMs: 3 * HOUR, repeatList: 5,    // a victim gives points to the same killer's account at most once in 3 h
    addressMs: 24 * HOUR,                  // kills between two characters seen on one address within a day give nothing
    realFightMs: 2 * MIN, realFightShare: 0.5, freshMs: 2 * MIN,
    carryMs: HOUR, turnMs: 24 * HOUR, graceMs: 15 * MIN, heldMs: 3 * 24 * HOUR,   // standards (BW-06)
    stealSkill: 800,            // Stealing 80.0, in tenths
    captureMarks: 10000,
    /* BW-07, offices (§8) */
    termMs: 7 * DAY,            // a commander's term: the next election opens so that its result falls a week after the last
    standMs: DAY, voteMs: DAY,  // candidates stand for a day, then the vote runs a day
    retryMs: DAY,               // an election nobody stood in is tried again a day later
    maxCands: 10, voteRank: 6, openVoteBelow: 3, voteAgeMs: 3 * DAY,   // under the open rule a member must have been sworn 3 days (security review H1)
    hireEveryMs: HOUR,          // one change of a town's guards an hour (review M3)   // rank 6 and up stand and vote; while fewer than 3 of a side are rank 6+, every sworn member may (ours: an alpha side has no ranks yet)
    titheStep: 10, titheEveryMs: DAY,
    proclaimEveryMs: HOUR, proclaimMax: 120,
    guardHire: 1000, guardUpkeep: 250, guardMax: 4, guardRange: 12,   // marks from the treasury; per town; metres round the standard the side's guards keep (ours, §8)
    guardHp: 250, guardRegen: 1,   // a hired guard can be slain by the side's enemies (as the classic sides' guards): its hit points, and per second healed when not fighting
    taxSteps: [-25, 0, 25, 50], taxEveryMs: 12 * HOUR,
    /* BW-08, sworn gear (§9) */
    swornMs: 21 * DAY,
    gearCost: { metal: 1000, leather: 750, cloth: 200 },
    healerReach: 3 };
  B.TOWNS = ['mynoc', 'vespar', 'skara', 'moonglen'];   // the towns with a standard (never Abeerdoom, never the old starter island)

  B.isSide = s => s === 'oath' || s === 'pact';
  B.other = s => s === 'oath' ? 'pact' : s === 'pact' ? 'oath' : null;
  /* two sides (or null for the unsworn): enemies when both are sworn and differ */
  B.enemies = (a, b) => B.isSide(a) && B.isSide(b) && a !== b;
  B.allied = (a, b) => B.isSide(a) && a === b;
  /* a member record's side right now: sworn from its oath until resignAt + resignMs */
  B.sideNow = (m, now) => !m || !B.isSide(m.side) ? null : (Number.isFinite(m.resignAt) && now >= m.resignAt + B.CFG.resignMs) ? null : m.side;
  B.resigning = (m, now) => !!m && Number.isFinite(m.resignAt) && now < m.resignAt + B.CFG.resignMs;
  B.resignLeft = (m, now) => !m || !Number.isFinite(m.resignAt) ? 0 : Math.max(0, m.resignAt + B.CFG.resignMs - now);
  B.rejoinLeft = (leftAt, now) => Number.isFinite(leftAt) ? Math.max(0, leftAt + B.CFG.rejoinMs - now) : 0;
  B.days = ms => Math.max(1, Math.ceil(ms / DAY));

  /* the balance rule: may `side` take `adding` more when the sides count `counts` = { oath, pact }? */
  B.balanceRefusal = (counts, side, adding) => {
    if (!B.isSide(side)) return 'Choose a side.';
    const n = Math.max(1, adding | 0), c = { oath: Math.max(0, counts && counts.oath | 0), pact: Math.max(0, counts && counts.pact | 0) };
    const after = c[side] + n, them = c[B.other(side)];
    if (after + them < B.CFG.balanceFrom) return null;
    return after > B.CFG.balanceRatio * Math.max(1, them) ? `The ${B.SIDE[side].name} has too many sworn for now. The ${B.SIDE[B.other(side)].name} is open.` : null;
  };
  /* who may swear: o = { side, greenhand, murderer, viaGuild, accountSworn (another character of the account is sworn), sworn
     (this character's own side or null), rejoinLeft (ms), ghost }. Returns the reason, or null. */
  B.swearRefusal = o => {
    o = o || {};
    if (!B.isSide(o.side)) return 'Choose a side.';
    if (o.ghost) return 'The dead swear no oaths.';
    if (o.greenhand) return 'A Greenhand cannot swear to a side. Say "I WANT TO REVOKE MY GREENHAND STATUS" twice to give it up first.';
    if (o.sworn) return o.sworn === o.side ? `You are already sworn to the ${B.SIDE[o.side].name}.` : `You are sworn to the ${B.SIDE[o.sworn].name}.`;
    if (o.accountSworn) return 'Another character of your account is already sworn to a side. Only one may be.';
    if (o.rejoinLeft > 0) return `You left a side not long ago. You may swear again in ${B.days(o.rejoinLeft)} day${B.days(o.rejoinLeft) === 1 ? '' : 's'}.`;
    if (o.murderer && o.side === 'oath' && !o.viaGuild) return "The Crown's Oath takes no murderer who comes alone.";
    return null;
  };

  /* ---- kill points ---- */
  /* the killer's gain and the victim's new standing: victim { kp, deficit } */
  B.killGain = (victim) => {
    const kp = Math.max(0, Math.floor(victim && victim.kp || 0)), def = Math.max(0, Math.min(B.CFG.deficitCap, Math.floor(victim && victim.deficit || 0)));
    if (kp > 0) { let g = Math.floor(kp * B.CFG.killShare); if (g < 1 && kp >= B.CFG.killMinFrom) g = 1; g = Math.min(g, kp); return { gain: g, kp: kp - g, deficit: 0, marks: g * B.CFG.marksPerKp }; }
    if (def >= B.CFG.deficitCap) return { gain: 0, kp: 0, deficit: def, marks: 0 };
    return { gain: def > 0 ? 1 : 0, kp: 0, deficit: def + 1, marks: 0 };   // a victim in deficit gives 1 point and no marks; a fresh one at 0 gives nothing
  };
  /* points left after `days` of atrophy (1 % a day above 10, at least 1 a day, never below 10) */
  B.atrophy = (kp, days) => {
    let k = Math.max(0, Math.floor(kp || 0)); const d = Math.max(0, Math.floor(days || 0));
    for (let i = 0; i < d && k > B.CFG.atrophyAbove; i++) k = Math.max(B.CFG.atrophyAbove, k - Math.max(1, Math.floor(k * B.CFG.atrophyPerDay)));
    return k;
  };
  /* the daily gift of points to a member of one's side */
  B.giftRefusal = (giver, now, sameSide) => {
    if (!sameSide) return 'Points go only to a member of your own side.';
    if (!giver || (giver.kp | 0) < B.CFG.giftMin) return `You need at least ${B.CFG.giftMin} kill points to give.`;
    if (Number.isFinite(giver.giftAt) && now - giver.giftAt < B.CFG.giftEveryMs) return 'You have given points today already.';
    return null;
  };

  /* ---- ranks and titles ---- */
  /* rank 1-10 for place p (0 = best) among n members, by the share of the side at or above it (classic bands: 10 the top 1 %, 9 to the
     top 5 %, 7-8 to the top 20 %, 4-6 to the top 50 %, 1-3 the rest; the classic page leaves 40-49 % unstated, so it is rank 3 here) */
  B.rankAt = (p, n) => {
    if (!(n > 0) || !(p >= 0)) return 1;
    const s = 100 * (Math.floor(p) + 1) / n;
    return s <= 1 ? 10 : s <= 5 ? 9 : s <= 13 ? 8 : s <= 20 ? 7 : s <= 30 ? 6 : s <= 40 ? 5 : s <= 50 ? 4 : s <= 70 ? 3 : s <= 85 ? 2 : 1;
  };
  /* ranks for a side's members [{ id, kp }]: by points, ties by who swore first (at) then id. Members with 0 points are rank 1. */
  B.ranks = list => {
    const xs = (list || []).filter(m => m && m.id).slice().sort((a, b) => (b.kp | 0) - (a.kp | 0) || (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1));
    const out = {}; xs.forEach((m, i) => { out[m.id] = (m.kp | 0) > 0 ? B.rankAt(i, xs.length) : 1; }); return out;
  };
  B.TITLES = {
    oath: ['Oathsworn', 'Shieldbearer', 'Man-at-Arms', 'Sergeant', 'Banneret', 'Knight of the Oath', 'Knight-Captain', 'Marshal', 'Lord Marshal', 'Champion of the Crown'],
    pact: ['Bloodsworn', 'Cutthroat', 'Reaver', 'Blade of the Pact', 'Scarlet Hand', 'Bloodcaller', 'Pactmaster', 'Crimson Lord', 'Scarlet Hierarch', "Vharra's Chosen"] };
  B.title = (side, rank, female) => {
    const l = B.TITLES[side]; if (!l) return ''; const t = l[Math.max(1, Math.min(10, rank | 0 || 1)) - 1];
    return female && t === 'Man-at-Arms' ? 'Woman-at-Arms' : t;
  };
  /* how many sworn pieces may be worn (BW-08) */
  B.gearCap = (rank, commander) => commander ? 9 : rank >= 10 ? 8 : rank >= 9 ? 7 : rank >= 7 ? 6 : rank >= 4 ? 5 : 4;

  /* ---- the anti-farm rules (§11) ---- */
  /* does this kill count? k = { sameAddress, recent: [{ acc, at }] (the victim's last givers), killerAcc, killerShare (0-1 of the
     victim's damage in the last 2 min from the killer's side), victimIn (ms the victim was in the world) }, now */
  B.killCounts = (k, now) => {
    k = k || {};
    if (k.sameAddress) return 'address';
    if ((k.recent || []).some(r => r && r.acc === k.killerAcc && now - r.at < B.CFG.repeatMs)) return 'repeat';
    if (!(k.killerShare >= B.CFG.realFightShare)) return 'share';
    if (!(k.victimIn >= B.CFG.freshMs)) return 'fresh';
    return null;
  };
  /* the victim's list of recent givers, with this one added (at most repeatList, newest last) */
  B.noteGiver = (recent, acc, now) => (recent || []).filter(r => r && r.acc !== acc && now - r.at < B.CFG.repeatMs).concat([{ acc, at: now }]).slice(-B.CFG.repeatList);

  /* ---- war-weary (§10) ---- */
  B.wearyUntil = now => now + B.CFG.wearyMs;
  B.weary = (until, now) => Number.isFinite(until) && now < until;
  /* a skill value (tenths) as a war-weary character uses it */
  B.wearySkill = v => Math.floor((v || 0) * (1 - B.CFG.wearyFrac));

  /* the penalty on the character's own skills (BW-04, server): each skill above 0 drops to two thirds and remembers its full value in
     the skill's own record ({ v, wf, wu }: full value, war-weary until, epoch ms), so it is saved with the skills in one write and a
     restart never loses or doubles it. A second fall while war-weary only moves the end. Returns the changed skills [{ skill, value }]. */
  B.wearyApply = (ch, until) => {
    const out = []; if (!ch || !ch.skills || !Number.isFinite(until)) return out;
    const on = B.wearyUntilOf(ch) > 0;
    for (const k in ch.skills) { const s = ch.skills[k]; if (!s || !Number.isFinite(s.v)) continue;
      if (on) { if (Number.isFinite(s.wf)) s.wu = Math.max(s.wu || 0, until); continue; }
      const n = B.wearySkill(Math.max(0, s.v)); s.wf = Math.max(0, s.v); s.wu = until; if (n !== s.v) { s.v = n; out.push({ skill: k, value: n }); } }
    return out;
  };
  /* when the character is war-weary until (0: it is not) */
  B.wearyUntilOf = ch => { let u = 0; if (ch && ch.skills) for (const k in ch.skills) { const s = ch.skills[k]; if (s && Number.isFinite(s.wf) && Number.isFinite(s.wu)) u = Math.max(u, s.wu); } return u; };
  /* the skills come back once the time is over: each to its full value (a skill raised past it keeps the higher), never pushing the
     total past `cap`: anything over the cap comes off the skills that grew past their full value while weary (what was learned with
     the room the penalty freed is paid back), never off a skill's own full value. A full value is never above `max` (one skill's
     ceiling). Idempotent. Returns the changed skills. `now` before the end: nothing changes. */
  B.wearyRestore = (ch, now, cap, max) => {
    const out = [], u = B.wearyUntilOf(ch); if (!u || now < u) return out;
    const top = Number.isFinite(max) ? max : Infinity, next = {}; let total = 0;
    const keys = Object.keys(ch.skills).sort();
    for (const k of keys) { const s = ch.skills[k]; if (!s || !Number.isFinite(s.v)) continue; const wf = Number.isFinite(s.wf) ? Math.max(0, Math.min(top, s.wf)) : 0;
      next[k] = { wf, v: Math.max(s.v, wf) }; total += next[k].v; }
    let over = Number.isFinite(cap) ? Math.max(0, total - cap) : 0;
    for (const k of keys) { if (!over) break; const n = next[k]; if (!n) continue; const cut = Math.min(over, Math.max(0, n.v - n.wf)); n.v -= cut; over -= cut; }
    for (const k of keys) { const s = ch.skills[k]; if (!s) continue; const n = next[k]; delete s.wf; delete s.wu; if (n && n.v !== s.v) { s.v = n.v; out.push({ skill: k, value: s.v }); } }
    return out;
  };
  /* the murderer's restoration penalty while war-weary: the full values shrink too, so it still holds once the weariness is over */
  B.wearyScale = (ch, frac) => { if (!ch || !ch.skills || !(frac > 0)) return; for (const k in ch.skills) { const s = ch.skills[k]; if (s && Number.isFinite(s.wf)) s.wf = Math.floor(s.wf * (1 - frac)); } };

  /* the real-fight share (§11): of the damage the victim took in the last realFightMs, the part dealt by characters of `side`.
     log [{ id (a character id, or '' for a creature, a trap, poison), n, t }], sideOf(id) → the dealer's side now. 0 with no log. */
  B.fightShare = (log, side, sideOf, now, victimSide) => {
    let all = 0, ours = 0;
    for (const e of log || []) { if (!e || !(e.n > 0) || now - e.t > B.CFG.realFightMs) continue; const s = e.id ? sideOf(e.id) : null;
      if (victimSide && s === victimSide) continue;   // the victim's own side's harm (a friend's blows to spoil the share) does not count either way
      all += e.n; if (s === side) ours += e.n; }
    return all > 0 ? ours / all : 0;
  };
  /* the one who answers for a kill when no character struck the last blow: the enemy of `victimSide` who dealt the most damage in
     the last realFightMs (ties: the latest), or null */
  B.topEnemy = (log, victimSide, sideOf, now) => {
    const by = new Map(); let best = null, top = 0;
    for (const e of log || []) { if (!e || !e.id || !(e.n > 0) || now - e.t > B.CFG.realFightMs || !B.enemies(victimSide, sideOf(e.id))) continue; by.set(e.id, (by.get(e.id) || 0) + e.n); }
    for (const [id, n] of by) if (n >= top) { top = n; best = id; }
    return best;
  };

  /* ---- town standards (§7, BW-06) ----
     A standard: { town, holder (the side that holds the town, or null), heldUntil (no theft before), state: 'home' (on its pedestal)
     | 'carried' | 'ground' (dropped by a carrier who died) | 'plinth' (on a side's plinth, turning or turned), carrier, side (the
     carrier's), carryUntil, from ('home' or a side: where it goes back if the carry fails), plinth (the side whose plinth it is on or
     came from), turnMs (time turned so far), turnAt (when the present turning began, or null), turned (done: ready to be carried
     home by the plinth's side), graceUntil / graceMs (§7.5: the count kept for 15 minutes after it left a plinth) }.
     These answer who may do what; the server's registry changes the record. */
  B.newStandard = town => ({ town, holder: null, heldUntil: 0, state: 'home', carrier: null, side: null, carryUntil: 0, from: 'home', plinth: null, turnMs: 0, turnAt: null, turned: false, graceUntil: 0, graceMs: 0 });
  /* how long it has turned (ms), counting the present turning */
  B.turnedFor = (s, now) => Math.max(0, (s.turnMs || 0) + (s.state === 'plinth' && Number.isFinite(s.turnAt) ? now - s.turnAt : 0));
  B.turnLeft = (s, now) => s.turned ? 0 : Math.max(0, B.CFG.turnMs - B.turnedFor(s, now));
  /* may a character of `side` steal (or, for its own turned standard, take) the standard where it stands? null, or the reason */
  B.stealRefusal = (s, side, now, skill) => {
    if (!s) return 'There is no standard here.';
    if (!B.isSide(side)) return 'Only the sworn may take a town\'s standard.';
    if (s.state === 'home') {
      if (s.holder === side) return 'Your side holds this town: its standard stays.';
      if (s.heldUntil > now) return `This town was taken lately. Its standard is guarded for ${B.hours(s.heldUntil - now)} more.`;
    } else if (s.state === 'plinth') {
      if (s.plinth === side) return s.turned ? null : 'The standard turns on your own plinth. Leave it.';
    } else return s.state === 'ground' ? null : 'Someone carries that standard.';
    if ((skill | 0) < B.CFG.stealSkill) return `Taking a town's standard needs ${B.CFG.stealSkill / 10} Stealing.`;
    return null;
  };
  /* does taking it need the Stealing check? (picking it up from the ground, or one's own turned standard from one's plinth, does not) */
  B.stealNeedsSkill = (s, side) => !(s.state === 'ground' || (s.state === 'plinth' && s.plinth === side && s.turned));
  /* may the carrier set it down here? where: { plinth: side } or { pedestal: town }. null, or the reason */
  B.placeRefusal = (s, side, where) => {
    if (!s || s.state !== 'carried') return 'You carry no standard.';
    if (where.plinth) {
      if (where.plinth !== side) return 'That is the plinth of the other side.';
      if (s.holder === side) return 'Your side holds this town: take its standard home to its pedestal.';
      if (s.turned && s.plinth === side) return 'This standard has turned already: carry it home to its town.';
      return null;
    }
    if (where.pedestal !== s.town) return 'This standard belongs to another town.';
    if (s.holder === side) return null;   // a rescue: it goes home, the town still yours
    if (s.turned && s.plinth === side) return null;   // the capture
    return 'Turn the standard on your side\'s plinth first.';
  };
  /* ---- BW-07: offices (§8) ---- */
  /* may a member of this rank stand and vote, when `high` of its side are rank 6 or above? */
  B.mayVote = (rank, high) => (rank | 0) >= B.CFG.voteRank || (high | 0) < B.CFG.openVoteBelow;
  /* who wins: cands [{ id }] in the order they stood, votes { voter: cand } (only the votes that still count), kpOf(id). Most votes;
     ties (and an election nobody voted in) by kill points, then by who stood first. null with no candidate. */
  B.tally = (cands, votes, kpOf) => {
    const n = {}; for (const c of cands || []) n[c.id] = 0;
    for (const v in votes || {}) { const c = votes[v]; if (Object.prototype.hasOwnProperty.call(n, c)) n[c]++; }
    let best = null; for (const c of cands || []) { if (!best) { best = c; continue; }
      const d = n[c.id] - n[best.id] || ((kpOf && kpOf(c.id)) || 0) - ((kpOf && kpOf(best.id)) || 0); if (d > 0) best = c; }
    return best ? { id: best.id, votes: n[best.id] } : null;
  };
  B.titheRefusal = (pct, lastAt, now) => {
    if (!Number.isSafeInteger(pct) || pct < 0 || pct > 100 || pct % B.CFG.titheStep) return `The tithe is 0 to 100 in steps of ${B.CFG.titheStep}.`;
    if (Number.isFinite(lastAt) && now - lastAt < B.CFG.titheEveryMs) return 'The tithe was set today already.';
    return null;
  };
  /* marks earned, split between the member and the side's treasury */
  B.titheSplit = (marks, pct) => { const m = Math.max(0, Math.floor(marks || 0)), t = Math.floor(m * Math.max(0, Math.min(100, pct | 0)) / 100); return { keep: m - t, tithe: t }; };
  B.taxRefusal = (pct, lastAt, now) => {
    if (!B.CFG.taxSteps.includes(pct)) return 'The tax is one of ' + B.CFG.taxSteps.map(t => (t > 0 ? '+' : '') + t + ' %').join(', ') + '.';
    if (Number.isFinite(lastAt) && now - lastAt < B.CFG.taxEveryMs) return `The tax may change once every ${B.CFG.taxEveryMs / HOUR} hours.`;
    return null;
  };
  /* the gold a tax adds to a price (negative: the discount); the shop's own price is unchanged */
  B.taxOn = (price, pct) => { const p = Math.max(0, Math.floor(price || 0)); return pct > 0 ? Math.floor(p * pct / 100) : pct < 0 ? -Math.floor(p * -pct / 100) : 0; };
  /* a proclamation: one line, cleaned (no control or bidirectional characters), cut to proclaimMax whole characters */
  B.cleanLine = t => Array.from(String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\ud800-\udfff]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, B.CFG.proclaimMax).join('').trimEnd();

  /* ---- BW-08: sworn gear (§9) ----
     A sworn piece carries it.sworn = { side, by (the character it was sworn for), until (epoch ms) } and the side's colour as its dye.
     While the oath holds it is kept at death by its owner while that owner is sworn to its side, cannot be stolen, and only the
     side's members may put it on, at most gearCap pieces at once. After `until` it is ordinary again. */
  B.gearKind = d => !d || !d.slot || !d.trade || d.id === 'garment' ? null : d.cat === 'weapon' || d.prim === 'metal' ? 'metal'
    : d.cat === 'armor' ? 'leather' : d.fam === 'cloth' || d.fixedMat === 'cloth' ? 'cloth' : null;
  B.gearCostOf = d => { const k = B.gearKind(d); return k ? B.CFG.gearCost[k] : 0; };
  B.swornOf = (it, now) => { const s = it && it.sworn; return s && typeof s === 'object' && B.isSide(s.side) && Number.isFinite(s.until) && now < s.until ? s : null; };
  /* kept at death: the owner's own piece while the owner is sworn to its side */
  B.swornKept = (it, id, side, now) => { const s = B.swornOf(it, now); return !!s && s.by === id && s.side === side; };
  /* may this piece be put on? side: the wearer's side now; worn: sworn pieces it wears already; cap: B.gearCap */
  B.swornWearRefusal = (it, side, now, worn, cap) => {
    const s = B.swornOf(it, now); if (!s) return null;
    if (s.side !== side) return `Only the sworn of the ${B.SIDE[s.side].name} may wear that.`;
    if ((worn | 0) >= cap) return `Your rank lets you wear ${cap} sworn pieces at once.`;
    return null;
  };
  /* BW-08b, side traps (§9): set by a sworn tinker for war marks and iron, at most 15 a side; they hurt only the side's enemies.
     where: 'town' in a town the side holds (within trapTownR of its standard), 'fort' in the side's own stronghold (within trapFortR
     of its banner stone), 'any' either. Costs, damage and the potions used are ours (the classic table's numbers are not on uo.com). */
  B.TRAPS = {
    saw: { n: 'saw trap', where: 'town', marks: 1000, iron: 10, dmg: [20, 35], r: .9 },
    spike: { n: 'spike trap', where: 'town', marks: 750, iron: 8, dmg: [15, 25], r: .9 },
    gas: { n: 'gas trap', where: 'fort', marks: 1000, iron: 2, item: 'poison_greater', poison: 2, r: 2 },
    explosion: { n: 'explosion trap', where: 'any', marks: 1500, iron: 4, item: 'cinder', dmg: [25, 40], r: 2.5 },
  };
  Object.assign(B.CFG, { trapMax: 15, trapSkill: 90, trapRemoveSkill: 80, trapTownR: 24, trapFortR: 20, trapSpacing: 3, trapSpotPerDH: 25, trapReach: 1.5 });
  B.isTrapKind = k => Object.prototype.hasOwnProperty.call(B.TRAPS, k);
  /* where a trap may stand: at: 'town' | 'fort' | null (what the place is for the side); why not, or null */
  B.trapPlaceRefusal = (kind, at, count, tinkering) => {
    const T = B.TRAPS[kind]; if (!T) return 'There is no such trap.';
    if (tinkering < B.CFG.trapSkill) return `Setting a trap needs Tinkering ${B.CFG.trapSkill}.`;
    if (count >= B.CFG.trapMax) return `Your side has ${B.CFG.trapMax} traps set already.`;
    if (!at) return 'Set traps in a town your side holds, near its standard, or in your stronghold.';
    if (T.where !== 'any' && T.where !== at) return T.where === 'town' ? `A ${T.n} is set in a town your side holds.` : `A ${T.n} is set in your stronghold.`;
    return null;
  };
  /* how far away an enemy sees one: Detecting Hidden / trapSpotPerDH metres (100 sees 4 m), 0 below 50 */
  B.trapSpotRange = dh => dh >= 50 ? dh / B.CFG.trapSpotPerDH : 0;
  /* an enemy's Remove Trap: the chance to disarm (below the minimum: none) */
  B.trapRemoveChance = v => v < B.CFG.trapRemoveSkill ? 0 : Math.min(.95, .5 + (v - B.CFG.trapRemoveSkill) / 40);
  B.trapDamage = (kind, rng) => { const d = B.TRAPS[kind] && B.TRAPS[kind].dmg; return d ? d[0] + Math.floor(rng() * (d[1] - d[0] + 1)) : 0; };
  B.hours = ms => { const h = Math.max(1, Math.ceil(ms / HOUR)); return h + (h === 1 ? ' hour' : ' hours'); };
  B.TOWN_NAME = { mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen' };

  B.LINES = {
    kill: (n, g, m) => `You take ${g} kill point${g === 1 ? '' : 's'} from ${n}${m ? ` and earn ${m} war marks` : ''}.`,
    killed: (n, g) => g ? `${n} takes ${g} kill point${g === 1 ? '' : 's'} from you.` : `${n} has slain you.`,
    noPoints: { address: 'That kill gives no points.', repeat: 'That kill gives no points.', share: 'That kill gives no points.', fresh: 'That kill gives no points.' },   // one line for all: never a hint that two players share a home
    given: (n, g) => `You give ${g} of your kill points to ${n}.`, gotGift: (n, g) => `${n} gives you ${g} kill points.`,
    stolen: (t, n, s) => `${n} of the ${B.SIDE[s].name} has taken the standard of ${t}!`,
    toward: (t, s) => `The standard of ${t} is carried toward ${B.SIDE[s].stronghold}.`,
    fell: t => `The standard of ${t} has fallen to the ground.`,
    picked: (t, n) => `${n} takes up the standard of ${t}.`,
    plinth: (t, s) => `The standard of ${t} is set on the plinth of ${B.SIDE[s].stronghold}. It turns for a day.`,
    turned: (t, s) => `The standard of ${t} has turned at ${B.SIDE[s].stronghold}. Carry it home to ${t} to hold the town.`,
    rescued: t => `The standard of ${t} is home again.`,
    returned: t => `The standard of ${t} is back where it was.`,
    captured: (t, s) => `The ${B.SIDE[s].name} holds ${t}!`,
    carryOnly: 'You carry a town\'s standard: you cannot do that.',
    footMounted: 'Dismount first: a town\'s standard is carried on foot.',   // QA-020 (§7.2: no beast, no ship)
    footAboard: 'Step ashore first: a town\'s standard is carried on foot.',

    sworn: s => `You swear yourself to the ${B.SIDE[s].name}. Its enemies may fight you anywhere, and you them, without crime.`,
    guildSworn: (g, s) => `${g} swears itself to the ${B.SIDE[s].name}.`,
    joinedSide: s => `As a member of your guild you are sworn to the ${B.SIDE[s].name}.`,
    resign: (s, d) => `You resign from the ${B.SIDE[s].name}. You stay sworn, and an enemy, for ${d} more days.`,
    guildResign: (g, s, d) => `${g} resigns from the ${B.SIDE[s].name}. Its members stay sworn for ${d} more days.`,
    left: s => `You are no longer sworn to the ${B.SIDE[s].name}.`,
    dropped: (n, why) => `${n} cannot follow the guild to a side (${why}) and is removed from the guild.`,
    weary: 'You are war-weary: your skills are dulled for twenty minutes.',
    wearyEnd: 'You are no longer war-weary: your skills come back to you.',
    /* BW-07 */
    stood: s => `You stand for commander of the ${B.SIDE[s].name}.`,
    voted: n => `You give your vote to ${n}.`,
    electOpen: s => `The ${B.SIDE[s].name} chooses a commander: those of rank ${B.CFG.voteRank} and up may stand at the banner stone for a day.`,
    voteOpen: s => `The vote for commander of the ${B.SIDE[s].name} is open for a day.`,
    elected: (s, n) => `${n} is commander of the ${B.SIDE[s].name}.`,
    noCands: s => `Nobody stood for commander of the ${B.SIDE[s].name}. The stone will ask again tomorrow.`,
    appointed: (o, t) => `You are ${o} of ${t}.`,
    tithe: p => `The tithe is now ${p} % of the war marks the side earns.`,
    tax: (t, p) => `The tax in ${t} is now ${p > 0 ? '+' : ''}${p} %.`,
    hired: (t, n) => `${n} guard${n === 1 ? '' : 's'} of your side now keep the standard of ${t}.`,
    unpaid: (t, n) => `The treasury could not pay the guards of ${t}: ${n} went home.`,
    guardSlain: (t, n) => `A guard of your side fell at the standard of ${t}. ${n ? n + ' still keep' + (n === 1 ? 's' : '') + ' it' : 'None keep it now'}: the sheriff may hire another.`,
    /* BW-08 */
    swornGear: (n, s, c) => `The ${n} is sworn to the ${B.SIDE[s].name} for 21 days (${c} war marks).`,
    restored: s => `The healer of the ${B.SIDE[s].name} restores you.`,
    /* BW-08b */
    trapSet: (n, c) => `You set a ${n} (${c} war marks). It harms only your side's enemies.`,
    trapGone: n => `The ${n} is gone.`, trapDisarmed: n => `You disarm the ${n}.`, trapSprung: n => `You set off a ${n}!`,
    trapSpent: (n, t) => `A ${n} of your side was sprung${t ? ' at ' + t : ''}.` };
  return B;
});
