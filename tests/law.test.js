// usage: node tests/law.test.js — the law's pure core shared by the game and the server (shared/law.js, docs/design/PVP_LAW.md):
// notoriety, the aggressor rule, murder counts as seconds of play through a logout, the murderer's penalty, reportable murderers.
const L0 = require('../shared/law.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };

eq([L0.DEFAULTS.criminal, L0.DEFAULTS.shortDecay, L0.DEFAULTS.longDecay, L0.DEFAULTS.red], [120, 8 * 3600, 40 * 3600, 5], 'the classic numbers: 2 min grey, 8 h / 40 h counts, red at five');
const L = L0.newLaw();
eq(L.aggress('ann', 'bo', 0).crime, true, 'attacking an innocent is a crime'); eq(L.notoriety('ann', 1), 'criminal', 'grey');
eq(L.aggress('bo', 'ann', 1).crime, false, 'fighting back is lawful'); eq(L.notoriety('bo', 2), 'innocent', 'the defender stays blue');
eq(L0.reportable(L, 'bo', ['ann', 'ann', 'cy', 'bo'], 3), ['ann', 'cy'], 'the reportable: each harmer once, never yourself, only those without a right');
eq(L0.reportable(L, 'ann', ['bo'], 3), [], 'killing your aggressor (or a grey) is no murder');
for (let i = 0; i < 5; i++) L.count('ann', 10 + i, 'k' + i);
eq(L.notoriety('ann', 20), 'murderer', 'five counts: red');
const st = L.actorState('ann', 1000); eq(st.counts.length, 5, 'counts leave as seconds since each'); eq(st.counts[0], 990, 'aged by the clock');
const L2 = L0.newLaw(); L2.adopt('ann', 5e6, st); eq(L2.counts('ann', 5e6), { short: 5, long: 5 }, 'adopted on another clock: nothing decayed while away');
eq(L2.counts('ann', 5e6 + 8 * 3600), { short: 0, long: 5 }, 'short-term counts fade after 8 h in the world'); eq(L2.notoriety('ann', 5e6 + 40 * 3600), 'innocent', 'long-term after 40 h');
L2.forget('ann'); eq(L2.notoriety('ann', 5e6), 'innocent', 'forget: gone from this clock');
eq(L0.cleanState({ flag: 900, counts: [5, -1, 'x', 40 * 3600, 7] }), { flag: 120, counts: [5, 7] }, 'a stored state is cleaned');
eq(L0.cleanState(null), { flag: 0, counts: [] }, 'nothing stored: clean');
eq([L0.statLoss(4), L0.statLoss(5), L0.statLoss(7), L0.statLoss(20)], [0, .1, .15, .2], 'the penalty: none under five short-term counts, 10 % at five, at most 20 %');
const ch = { str: 80, dex: 11, int: 10, skills: { swordsmanship: { v: 1000 }, tactics: { v: 0 } } };
const lost = L0.applyStatLoss(ch, .1);
eq([ch.str, ch.dex, ch.int, ch.skills.swordsmanship.v, ch.skills.tactics.v], [72, 10, 10, 900, 0], 'skills and stats lose the share; no stat under 10');
eq(lost.skills, 100, 'what was lost is told');
eq(typeof L0.LINES.confirm('Bo'), 'string', 'the lines exist');
if (fails) { console.log(fails + ' FAILED'); process.exit(1); } console.log('all law core checks passed');
