/* Shardfall law (SF_LAW): notoriety, aggression, criminal flags and murder counts, as in the old days of the classic shard
   (owner decision 2026-12-06, docs/design/PVP_LAW.md). One pure file (no DOM, no network, no clock of its own) shared by the
   game (build.sh puts it into the page before src/world.js, whose SIM.newLaw is this newLaw) and the server.
   Pure and deterministic: actors are ids, time is seconds on the caller's clock. Offline that clock only runs while the game runs;
   online each character's counts and flag are carried as "seconds left" while it is out of the world (actorState / adopt), so
   offline and online alike they decay with time played, as the classic counts did.
   · Notoriety: innocent (blue), criminal (grey, a timed flag), murderer (red: `red` or more long-term counts). Wildlife and
     monsters have no notoriety at all; the game never asks for one.
   · Aggression records { attacker, victim, owner, victimOwner, t, region, lawful, selfDefence, expires }. Attacking an innocent is
     lawful only with a right over them: they attacked you (or your pet / summon) first and that record has not expired.
     Attacking a criminal or a murderer is always lawful. A pet's or summon's attack is the owner's responsibility.
   · An unlawful attack, a theft, looting an innocent's body or another crime sets the criminal flag on the responsible actor
     for `criminal` seconds (two minutes).
   · A murder (an innocent killed by someone with no right over them) adds one count to the killer, once per victim death
     (the caller names the death with a key). Each count stays short-term for `shortDecay` (8 h) and long-term for `longDecay`
     (40 h); five long-term counts make a murderer.
   · A murderer who dies with `red` or more short-term counts loses part of its skills and stats when it is restored to life
     (statLoss / applyStatLoss): the classic penalty, 10 % at five short-term counts up to 20 %. */
(function (root, factory) {
  const L = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.SF_LAW = L;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LAW = { VERSION: '1.0.0' };
  LAW.DEFAULTS = { criminal: 120, aggression: 120, shortDecay: 8 * 3600, longDecay: 40 * 3600, red: 5, maxRecords: 96, maxDeaths: 256 };
  LAW.NOTORIETY = { innocent: 'blue', criminal: 'grey', murderer: 'red', ally: 'green', enemy: 'orange' };
  LAW.COLOR = { innocent: '#5aa8ff', criminal: '#b8b8b8', murderer: '#ff5a48' };
  LAW.SHORT = { innocent: 'i', criminal: 'c', murderer: 'm' };   // the one-letter form the server sends on a public face
  LAW.LONG = { i: 'innocent', c: 'criminal', m: 'murderer' };
  LAW.MAX_COUNTS = 64;

  LAW.newLaw = (saved, cfg) => {
    const C = Object.assign({}, LAW.DEFAULTS, cfg || {}); saved = saved || {};
    let recs = (saved.recs || []).map(r => Object.assign({}, r)); const flags = Object.assign({}, saved.flags || {}), counts = {}, deaths = (saved.deaths || []).slice(-C.maxDeaths);
    for (const k in saved.counts || {}) counts[k] = saved.counts[k].filter(Number.isFinite).slice(-LAW.MAX_COUNTS);
    const stats = Object.assign({ aggressions: 0, unlawful: 0, crimes: 0, murders: 0, reports: 0 }, saved.stats || {});
    const fin = v => Number.isFinite(v) ? v : 0;
    const L = {
      cfg: C, stats,
      flagged: (id, t) => fin(flags[id]) > t,
      flagLeft: (id, t) => Math.max(0, fin(flags[id]) - t),
      counts(id, t) { const c = counts[id] || []; return { short: c.filter(x => t - x < C.shortDecay).length, long: c.filter(x => t - x < C.longDecay).length }; },
      notoriety(id, t) { if (L.counts(id, t).long >= C.red) return 'murderer'; return L.flagged(id, t) ? 'criminal' : 'innocent'; },
      /* does `a` have a right over `v` right now? (v attacked a, or a's pet or summon, and that record has not expired). A record of v
         fighting back in self-defence gives the aggressor no right (v0.36): an innocent who defends itself stays protected. */
      rights(a, v, t) { return recs.some(r => !r.selfDefence && (r.attacker === v || r.owner === v) && (r.victim === a || r.victimOwner === a) && t < r.expires); },
      /* MP-08c (owner 2026-12-11): members of two guilds at war may fight anywhere without a crime. atWar(a, v) is set by the
         server's realm law (server/src/world/guilds.ts); the offline game has no guilds and leaves it null. */
      atWar: null,
      lawfulAttack(a, v, t, owner) { const who = owner || a; return L.notoriety(v, t) !== 'innocent' || L.rights(who, v, t) || (!!owner && L.rights(a, v, t)) || (typeof L.atWar === 'function' && !!L.atWar(who, v)); },
      /* record an attack; o: { owner, victimOwner, region, human } — human:false (a creature) is never a crime. Returns { rec, crime, fresh }. */
      aggress(a, v, t, o) {
        o = o || {}; if (!a || !v || a === v) return null; const owner = o.owner && o.owner !== a ? o.owner : null, who = owner || a;
        const lawful = o.human === false || L.lawfulAttack(a, v, t, owner), selfDefence = o.human !== false && L.rights(who, v, t);
        let rec = recs.find(r => r.attacker === a && r.victim === v && t < r.expires), fresh = !rec;
        if (rec) { rec.expires = t + C.aggression; rec.t = t; if (!lawful && rec.lawful) { rec.lawful = false; fresh = true; } }
        else { rec = { attacker: a, victim: v, owner, victimOwner: o.victimOwner || null, t, region: o.region || null, lawful, selfDefence, expires: t + C.aggression }; recs.push(rec); if (recs.length > C.maxRecords) { recs = recs.filter(r => t < r.expires); if (recs.length > C.maxRecords) recs.shift(); } }   // GA2-W1: over the cap, the expired go first; a live record is dropped only when every one is live
        stats.aggressions += fresh ? 1 : 0;
        if (!lawful) { if (fresh) stats.unlawful++; flags[who] = Math.max(fin(flags[who]), t + C.criminal); }
        return { rec, crime: !lawful, fresh };
      },
      crime(id, t, what) { if (!id) return false; flags[id] = Math.max(fin(flags[id]), t + C.criminal); stats.crimes++; return true; },
      /* would killing `v` be a murder by `k` (or k's owner) right now? */
      isMurder(k, v, t, owner) { return !!k && !!v && k !== v && !L.lawfulAttack(k, v, t, owner); },
      /* count a murder once per victim death (key). Returns { counted, short, long, red } — red: this count made them a murderer. */
      murder(k, v, t, key, owner) {
        if (!key || deaths.includes(key)) return { counted: false, dup: true };
        if (!L.isMurder(k, v, t, owner)) { deaths.push(key); if (deaths.length > C.maxDeaths) deaths.shift(); return { counted: false }; }
        return L.count(owner || k, t, key);
      },
      /* add one count for a death already judged a murder (a report); once per key */
      count(who, t, key) {
        if (!who || !key || deaths.includes(key)) return { counted: false, dup: true }; deaths.push(key); if (deaths.length > C.maxDeaths) deaths.shift();
        const was = L.notoriety(who, t); (counts[who] = counts[who] || []).push(t); if (counts[who].length > LAW.MAX_COUNTS) counts[who].shift(); stats.murders++;
        return Object.assign({ counted: true, red: was !== 'murderer' && L.notoriety(who, t) === 'murderer' }, L.counts(who, t));
      },
      reported() { stats.reports++; },
      records: id => recs.filter(r => !id || r.attacker === id || r.victim === id || r.owner === id).map(r => Object.assign({}, r)),
      /* drop what has expired; counts older than the long-term decay are gone for good */
      prune(t) { recs = recs.filter(r => t < r.expires); for (const k in flags) if (!(flags[k] > t)) delete flags[k]; for (const k in counts) { counts[k] = counts[k].filter(x => t - x < C.longDecay); if (!counts[k].length) delete counts[k]; } },
      clear(id) { delete flags[id]; delete counts[id]; recs = recs.filter(r => r.attacker !== id && r.victim !== id); },
      /* one actor's flag and counts as seconds: { flag: seconds left, counts: [seconds since each count] } (the online character row) */
      actorState(id, t) { const c = (counts[id] || []).filter(x => t - x < C.longDecay).map(x => Math.max(0, Math.round(t - x))); const f = Math.round(L.flagLeft(id, t)); return { flag: f, counts: c }; },
      /* take an actor's saved state back onto this clock (its counts aged only by the seconds it was here); replaces what was held */
      adopt(id, t, s) { const v = LAW.cleanState(s); delete flags[id]; delete counts[id]; if (v.flag > 0) flags[id] = t + v.flag; if (v.counts.length) counts[id] = v.counts.map(a => t - a); },
      /* the actor left this clock: its flag and counts go (its records stay until they expire) */
      forget(id) { delete flags[id]; delete counts[id]; },
      save(t) { if (Number.isFinite(t)) L.prune(t); return { v: 1, recs: recs.map(r => Object.assign({}, r)), flags: Object.assign({}, flags), counts: JSON.parse(JSON.stringify(counts)), deaths: deaths.slice(), stats: Object.assign({}, stats) }; } };
    return L;
  };

  /* a stored actor state made safe: anything unreadable is clean (never invents a count, never more than MAX_COUNTS) */
  LAW.cleanState = s => {
    const o = s && typeof s === 'object' ? s : {}, D = LAW.DEFAULTS;
    const flag = Number.isFinite(o.flag) ? Math.max(0, Math.min(D.criminal, Math.round(o.flag))) : 0;
    const counts = (Array.isArray(o.counts) ? o.counts : []).filter(x => Number.isFinite(x) && x >= 0 && x < D.longDecay).map(x => Math.round(x)).slice(-LAW.MAX_COUNTS);
    return { flag, counts };
  };

  /* the classic murderer's penalty on being restored to life: none under `red` short-term counts, else a share of every skill and
     stat: 10 % at five counts, 2.5 % more for each count above, at most 20 % */
  LAW.statLoss = shortCounts => shortCounts >= LAW.DEFAULTS.red ? Math.min(200, 100 + 25 * (shortCounts - LAW.DEFAULTS.red)) / 1000 : 0;
  LAW.STAT_FLOOR = 10;   // no stat falls below the lowest a new character may choose
  /* apply the penalty to a character { str, dex, int, skills: { key: { v } } } (skill values in tenths). Mutates; returns what was lost. */
  LAW.applyStatLoss = (ch, frac) => {
    const out = { frac: frac || 0, stats: {}, skills: 0 }; if (!ch || !(frac > 0)) return out;
    for (const k of ['str', 'dex', 'int']) { const v = ch[k]; if (!Number.isFinite(v) || v <= LAW.STAT_FLOOR) continue; const n = Math.max(LAW.STAT_FLOOR, Math.floor(v * (1 - frac))); if (n < v) { out.stats[k] = v - n; ch[k] = n; } }
    for (const k in ch.skills || {}) { const s = ch.skills[k]; if (!s || !Number.isFinite(s.v) || s.v <= 0) continue; const n = Math.floor(s.v * (1 - frac)); if (n < s.v) { out.skills += s.v - n; s.v = n; } }
    return out;
  };

  /* what a victim may report: the characters who harmed it in the last `aggression` seconds and had no right to, once each */
  LAW.reportable = (L, victim, harmers, t) => (harmers || []).filter((h, i, a) => h && h !== victim && a.indexOf(h) === i && L.isMurder(h, victim, t));

  LAW.LINES = {
    criminal: n => `You attack ${n}, an innocent. You are a criminal for two minutes.`,
    /* the PvP law, part 3c: pets and summons (a pet's harm is its owner's; an attack on a pet is an attack on its owner) */
    criminalPet: (n, p) => `You attack ${n}'s ${p}, and ${n} is an innocent. You are a criminal for two minutes.`,
    criminalBy: (p, n) => `Your ${p} attacks ${n}, an innocent. You are a criminal for two minutes.`,
    confirmPet: (n, p) => `${n}'s ${p} belongs to an innocent: attacking it is a crime. Press Attack again to do it.`,
    looted: n => `You loot ${n}'s body. You are a criminal for two minutes.`,
    renewed: 'Your criminal flag is renewed.',
    pardoned: 'You are no longer a criminal.',
    red: 'You are now known as a murderer. Guards attack you on sight and townsfolk will not deal with you.',
    faded: 'Your long-term murder counts have faded: you are no longer a murderer.',
    reported: (n, s, l) => `${n} reports you for murder. Murder counts: ${s} short-term, ${l} long-term.`,
    report: n => `You report ${n} for murder.`,
    confirm: n => `Attacking ${n} is a crime: you will be a criminal and the guards will come. Press Attack again to do it.`,
    confirmSpell: (n, sp) => `Casting ${sp} at ${n} is a crime: you will be a criminal and the guards will come. Cast again to do it.`,
    loss: p => `Your sins weigh on you: you lose ${Math.round(p * 100)}% of your skills and strength as you return to life.`,
    /* the town watch and the counters (src/law.js lawCallOut / lawRefuses; server/src/world/world.ts cry, counterOp) */
    noGuards: 'There are no guards here to hear you.',
    noCriminal: 'There is no criminal in sight for the guards to take.',
    watchComes: 'The watch hears you and comes.',
    noReach: 'No guard can reach you from here.',
    vendor: 'I will not deal with a murderer!'
  };
  return LAW;
});
