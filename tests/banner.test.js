// usage: node tests/banner.test.js — the banner war's pure core (shared/banner.js, docs/design/BANNER_WAR.md row BW-01): sides and
// enemies, the resign and rejoin windows, swearing refusals, the balance rule, kill points and deficit, atrophy, gifts, ranks and
// titles, gear caps, the anti-farm rules and war-weary.
const B = require('../shared/banner.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const DAY = 864e5;

eq(B.SIDES, ['oath', 'pact'], 'two sides'); eq([B.SIDE.oath.name, B.SIDE.pact.name, B.SIDE.oath.patron], ["Crown's Oath", 'Scarlet Pact', 'Lord Scottish'], 'our own names; the King leads the Oath');
eq([B.enemies('oath', 'pact'), B.enemies('oath', 'oath'), B.enemies('oath', null), B.enemies(null, null)], [true, false, false, false], 'enemies: two sworn of different sides only');
eq([B.allied('pact', 'pact'), B.allied(null, null)], [true, false], 'allies: the same side');
eq(B.TOWNS.includes('abeerdoom'), false, 'Abeerdoom has no standard');
const m = { side: 'oath', resignAt: 1000 };
eq([B.sideNow(m, 1000 + 7 * DAY - 1), B.sideNow(m, 1000 + 7 * DAY)], ['oath', null], 'a resigning member stays sworn 7 days');
eq([B.resigning(m, 2000), B.resigning({ side: 'oath' }, 2000)], [true, false], 'resigning');
eq([B.rejoinLeft(0, 7 * DAY - 1) > 0, B.rejoinLeft(0, 7 * DAY), B.rejoinLeft(null, 5)], [true, 0, 0], 'the 7-day rejoin wait');
eq(B.balanceRefusal({ oath: 10, pact: 2 }, 'oath', 1), null, 'balance: no rule under 30 sworn');
eq(typeof B.balanceRefusal({ oath: 18, pact: 12 }, 'oath', 1), 'string', 'balance: 19 against 12 is past 1.5 times');
eq(B.balanceRefusal({ oath: 17, pact: 12 }, 'oath', 1), null, 'balance: 18 against 12 is exactly 1.5');
eq(B.balanceRefusal({ oath: 18, pact: 12 }, 'pact', 1), null, 'balance: the smaller side is always open');
eq(typeof B.balanceRefusal({ oath: 10, pact: 15 }, 'oath', 20), 'string', 'balance: a guild counts whole');
eq(B.swearRefusal({ side: 'oath' }), null, 'a plain character may swear');
eq(B.swearRefusal({ side: 'x' }), 'Choose a side.', 'a side must be named');
eq(/Greenhand/.test(B.swearRefusal({ side: 'pact', greenhand: true })), true, 'no Greenhand');
eq(/one may/i.test(B.swearRefusal({ side: 'pact', accountSworn: true })), true, 'one sworn character per account');
eq(/again in 3 days/.test(B.swearRefusal({ side: 'pact', rejoinLeft: 2.5 * DAY })), true, 'the rejoin wait is told in days');
eq([!!B.swearRefusal({ side: 'oath', murderer: true }), B.swearRefusal({ side: 'oath', murderer: true, viaGuild: true }), B.swearRefusal({ side: 'pact', murderer: true })], [true, null, null], 'reds: the Pact always, the Oath only with a guild');
eq(!!B.swearRefusal({ side: 'oath', sworn: 'pact' }), true, 'already sworn');

eq(B.killGain({ kp: 100, deficit: 0 }), { gain: 10, kp: 90, deficit: 0, marks: 400 }, '10 % of the victim\'s points, 40 marks each');
eq(B.killGain({ kp: 5, deficit: 0 }).gain, 1, 'at least 1 from a victim with 1 to 19');
eq(B.killGain({ kp: 0, deficit: 0 }), { gain: 0, kp: 0, deficit: 1, marks: 0 }, 'a fresh victim goes into deficit and gives nothing');
eq(B.killGain({ kp: 0, deficit: 3 }), { gain: 1, kp: 0, deficit: 4, marks: 0 }, 'a victim in deficit gives 1 point, no marks');
eq(B.killGain({ kp: 0, deficit: 6 }), { gain: 0, kp: 0, deficit: 6, marks: 0 }, 'a victim at the cap gives nothing');
eq([B.atrophy(200, 1), B.atrophy(12, 5), B.atrophy(8, 30)], [198, 10, 8], 'atrophy: 1 % a day (at least 1) above 10, never below 10');
eq([B.giftRefusal({ kp: 9 }, 0, true) !== null, B.giftRefusal({ kp: 10 }, 0, true), B.giftRefusal({ kp: 10, giftAt: 0 }, DAY - 1, true) !== null, B.giftRefusal({ kp: 50 }, 0, false) !== null], [true, null, true, true], 'gifts: 10 points, once a day, own side');
eq([B.rankAt(0, 100), B.rankAt(4, 100), B.rankAt(19, 100), B.rankAt(49, 100), B.rankAt(55, 100), B.rankAt(99, 100)], [10, 9, 7, 4, 3, 1], 'rank bands by place');
const r = B.ranks([{ id: 'a', kp: 50, at: 1 }, { id: 'b', kp: 0, at: 0 }, { id: 'c', kp: 50, at: 0 }]);
eq([r.c > r.a, r.b], [true, 1], 'ranks: ties go to who swore first; no points is rank 1');
eq([B.title('oath', 3), B.title('oath', 3, true), B.title('pact', 10), B.title('pact', 0)], ['Man-at-Arms', 'Woman-at-Arms', "Vharra's Chosen", 'Bloodsworn'], 'titles');
eq([B.gearCap(1), B.gearCap(5), B.gearCap(8), B.gearCap(9), B.gearCap(10), B.gearCap(1, true)], [4, 5, 6, 7, 8, 9], 'sworn gear caps by rank');
const ok = { killerAcc: 'k', killerShare: .6, victimIn: 5 * 60e3, recent: [] };
eq(B.killCounts(ok, 0), null, 'a real fight counts');
eq([B.killCounts(Object.assign({}, ok, { sameAddress: true }), 0), B.killCounts(Object.assign({}, ok, { recent: [{ acc: 'k', at: 0 }] }), 3 * 36e5 - 1), B.killCounts(Object.assign({}, ok, { killerShare: .4 }), 0), B.killCounts(Object.assign({}, ok, { victimIn: 1000 }), 0)],
  ['address', 'repeat', 'share', 'fresh'], 'anti-farm: one address, the same killer within 3 h, half the damage, two minutes in the world');
eq(B.killCounts(Object.assign({}, ok, { recent: [{ acc: 'k', at: 0 }] }), 3 * 36e5), null, 'the repeat list forgets after 3 h');
eq(B.noteGiver([{ acc: 'a', at: 0 }, { acc: 'b', at: 1 }, { acc: 'c', at: 2 }, { acc: 'd', at: 3 }, { acc: 'e', at: 4 }], 'f', 5).map(x => x.acc), ['b', 'c', 'd', 'e', 'f'], 'the givers list holds five');
eq([B.weary(B.wearyUntil(0), 20 * 60e3 - 1), B.weary(B.wearyUntil(0), 20 * 60e3), B.wearySkill(900)], [true, false, 600], 'war-weary: a third of every skill for 20 minutes');
{ // BW-04: the penalty on a character's skills, saved in the skill records, restored once, within the skill cap
  const ch = { skills: { swords: { v: 900 }, tactics: { v: 300 }, none: { v: 0 } } };
  eq(B.wearyApply(ch, 5000), [{ skill: 'swords', value: 600 }, { skill: 'tactics', value: 200 }], 'war-weary: two thirds of each skill');
  eq([ch.skills.swords.wf, ch.skills.swords.wu, ch.skills.none.wf, B.wearyUntilOf(ch)], [900, 5000, 0, 5000], 'the full value and the end ride in the skill records');
  eq(B.wearyApply(ch, 9000), [], 'a second fall only moves the end'); eq([ch.skills.swords.v, B.wearyUntilOf(ch)], [600, 9000], 'no double loss');
  eq(B.wearyRestore(ch, 8999, 7000), [], 'nothing before the end');
  ch.skills.tactics.v = 250;   // learned while weary
  eq(B.wearyRestore(ch, 9000, 7000), [{ skill: 'swords', value: 900 }, { skill: 'tactics', value: 300 }], 'back to the full values');
  eq([B.wearyUntilOf(ch), 'wf' in ch.skills.swords, 'wu' in ch.skills.swords], [0, false, false], 'the records are cleared');
  eq(B.wearyRestore(ch, 99999, 7000), [], 'restoring twice gives nothing (a restart never doubles it)');
  const capped = { skills: { a: { v: 600 }, b: { v: 100 } } }; B.wearyApply(capped, 1); capped.skills.b.v = 300;   // b grew with the room the penalty freed
  B.wearyRestore(capped, 1, 700); eq([capped.skills.a.v, capped.skills.b.v], [600, 100], 'the restored total never passes the skill cap: the growth is paid back, never a full value');
  { const sk = {}; for (const k of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) sk[k] = { v: 1000 }; sk.resist = { v: 0 }; const c7 = { skills: sk };   // review M3: seven at 1000, resist learned while weary
    B.wearyApply(c7, 1); c7.skills.resist.v = 150; B.wearyRestore(c7, 1, 7000);
    eq([['a', 'b', 'c', 'd', 'e', 'f', 'g'].every(k => c7.skills[k].v === 1000), c7.skills.resist.v], [true, 0], 'every skill comes back whole; only what grew while weary pays for the cap'); }
  { const big = { skills: { a: { v: 500, wf: 99999, wu: 1 } } }; B.wearyRestore(big, 1, 7000, 1000); eq(big.skills.a.v, 1000, 'a full value is never above one skill\'s ceiling'); }
  const red = { skills: { a: { v: 900 } } }; B.wearyApply(red, 10); B.wearyScale(red, .2); B.wearyRestore(red, 10, 7000);
  eq(red.skills.a.v, 720, 'a murderer\'s restoration penalty taken while weary stays after it');
  const grown = { skills: { a: { v: 300 } } }; B.wearyApply(grown, 10); grown.skills.a.v = 330; B.wearyScale(grown, .1); eq(grown.skills.a.v, 330, 'the scaling never cuts the live value (review L4: no double penalty)'); }
eq(typeof B.LINES.sworn('oath'), 'string', 'the lines exist');
if (fails) { console.log(fails + ' FAILED'); process.exit(1); } console.log('all banner core checks passed');
