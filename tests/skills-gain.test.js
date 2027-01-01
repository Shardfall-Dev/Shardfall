// Phase B: skill checks and gains, stats, creation, trainers. Run through tests/skills.test.js (it loads the build).
const T = require('./skills.test.js'); const { SF, SK, eq, near, seq, mulberry } = T;
const ch = (sk, st) => { const c = Object.assign({ id: 'p1', name: 'Tess', str: 0, dex: 0, int: 0, skills: SF.newSkills(), pack: SF.newContainer('pack') }, st || {}); for (const k in sk || {}) c.skills[k].v = Math.round(sk[k] * 10); return c; };

/* windows */
eq([0, 30, 50, 80, 90, 99.9, 100].map(v => +SK.windowChance(v, 0, 100).toFixed(3)), [0, .3, .5, .8, .9, .999, 1], 'window [0,100] chance at 0/30/50/80/90/99.9/100');
eq([SK.windowChance(10, 20, 60), SK.windowChance(60, 20, 60)], [0, 1], 'below min impossible, at max certain');
near(SK.gainChance(0, .5, true), (1 + .25) / 2, 'gain chance at 0 real, 50% success');
near(SK.gainChance(999, .999, true), .01, 'gain chance never below 1%');
near(SK.gainChance(500, .5, false), (.5 + .1) / 2, 'a failure teaches a little less');

/* checks at 0/30/50/80/90/99.9/100: a [0,100] use is a challenge until 100.0 and teaches nothing at 100.0 */
for (const v of [0, 30, 50, 80, 90, 99.9]) { const c = ch({ hiding: v }); const r = SK.check(c, 'hiding', 0, 100, { rng: () => 0 }); eq([r.success, r.learn.gained, c.skills.hiding.v > Math.round(v * 10)], [v > 0, true, true], `hiding ${v}: an eligible use can teach`); }
{ const c = ch({ hiding: 100 }); const r = SK.check(c, 'hiding', 0, 100, { rng: () => 0 }); eq([r.success, r.learn.gained, c.skills.hiding.v], [true, false, 1000], 'at 100.0 nothing more to learn'); }
{ const c = ch({ hiding: 99.9 }); SK.check(c, 'hiding', 0, 100, { rng: () => 0 }); eq(c.skills.hiding.v, 1000, '99.9 → 100.0 and never past it'); }
{ const c = ch({ magery: 40 }); const r = SK.check(c, 'magery', ...SK.magCircleWindow(1), { rng: () => 0 }); eq(r.learn.reason, 'too easy to learn from', 'a first-circle spell stops teaching at 20.0'); }
{ const c = ch({ magery: 99.9 }); const w = SK.magCircleWindow(8); eq(w, [80, 120], 'eighth circle teaches 80 … 120'); const r = SK.check(c, 'magery', w[0], w[1], { rng: () => 0 }); eq(r.learn.gained, true, 'eighth circle still teaches at 99.9'); }
/* fast gains under 10.0: every eligible use teaches 0.1 – 0.4 */
{ const c = ch({}); const r = SK.learn(c, 'cooking', .5, false, { rng: seq([.99, .99]) }); eq([r.gained, r.amount], [true, 4], 'under 10.0 a use always teaches, up to 0.4'); }
/* no same-target limit and no recipe taper: 2000 uses on one target keep teaching */
{ const c = ch({ tactics: 50 }); const rng = mulberry(7); let gains = 0; for (let i = 0; i < 2000; i++) { const r = SK.check(c, 'tactics', 0, 100, { rng, target: 'mon:1', now: i }); if (r.learn.gained) gains++; }
  eq(gains > 100 && c.skills.tactics.v > 600, true, `repeating one target keeps teaching (${gains} gains, ${c.skills.tactics.v / 10})`); }
eq(SK.POLICY.antiMacro, false, 'the anti-automation hook is off');
/* locks */
{ const c = ch({ tactics: 50 }); c.skills.tactics.lock = 'hold'; eq(SK.learn(c, 'tactics', .5, true, { rng: () => 0 }).reason, 'skill is on Hold', 'hold blocks'); c.skills.tactics.lock = 'lower'; eq(SK.learn(c, 'tactics', .5, true, { rng: () => 0 }).reason, 'skill is set to Lower', 'lower blocks'); }
/* cap transfer: at 700.0 a gain takes from a skill set to lower, and never adds without one */
{ const c = ch({ tactics: 100, swordsmanship: 100, anatomy: 100, healing: 100, parrying: 100, magery: 100, mining: 99.9 }); c.skills.mining.v = 1000; c.skills.cooking.v = 0; c.skills.tactics.v = 990;
  eq(SF.totalSkill(c), 6990, 'set up at 699.0');
  c.skills.alchemy.v = 10; eq(SF.totalSkill(c), 7000, 'at 700.0');
  let r = SK.learn(c, 'alchemy', .5, true, { rng: () => 0 }); eq([r.gained, r.reason, SF.totalSkill(c)], [false, 'skill cap 700 reached: set a skill to Lower', 7000], 'at the cap with nothing lowered: no gain');
  c.skills.mining.lock = 'lower'; r = SK.learn(c, 'alchemy', .5, true, { rng: () => 0 }); eq([r.gained, r.lowered, SF.totalSkill(c) <= 7000, c.skills.mining.v < 1000], [true, 'mining', true, true], 'a lowered skill pays for the gain, total stays 700.0'); }
/* two skills set to Lower pay for one gain when the first is nearly empty: both are named, or the page keeps showing the second too high (hunt 2027-01-01) */
{ const c = ch({ tactics: 100, swordsmanship: 100, anatomy: 100, healing: 100, parrying: 100, magery: 100, mining: 99, cooking: .2 }); c.skills.cooking.v = 2; c.skills.alchemy.v = 8; eq(SF.totalSkill(c), 7000, 'at 700.0'); c.skills.cooking.lock = c.skills.mining.lock = 'lower'; c.lowerRank = ['cooking', 'mining'];
  const r = SK.learn(c, 'alchemy', .5, true, { rng: () => .99, stats: { str: 50, dex: 50, int: 50 } }); eq([r.gained, r.amount, r.loweredAll, c.skills.cooking.v, c.skills.mining.v, SF.totalSkill(c)], [true, 4, ['cooking', 'mining'], 0, 988, 7000], 'both donors are named'); }
/* stats: gain on skill gain, 100 per stat, 225 total with atrophy, never below 10 */
{ const c = ch({ blacksmithy: 50 }, { str: 50, dex: 50, int: 50 }); const r = SK.learn(c, 'blacksmithy', .5, true, { rng: () => 0 }); eq([r.stat && r.stat.stat, c.str], ['str', 51], 'Blacksmithy raises Strength'); }
{ const c = ch({ magery: 50 }, { str: 100, dex: 25, int: 100 }); const r = SK.learn(c, 'magery', .5, true, { rng: () => 0 }); eq([c.int, r.stat], [100, null], 'a stat at 100 stays'); }
{ const c = ch({ magery: 50 }, { str: 100, dex: 50, int: 75, statLocks: { str: 'lower', dex: 'raise', int: 'raise' } }); const r = SK.learn(c, 'magery', .5, true, { rng: () => 0 }); eq([c.int, c.str + c.dex + c.int, r.stat.lowered], [76, 225, 'str'], 'at 225 a gain takes a point from the stat set to Lower'); }
{ const c = ch({ magery: 50 }, { str: 100, dex: 50, int: 75, statLocks: { str: 'raise', dex: 'raise', int: 'raise' } }); const r = SK.learn(c, 'magery', .5, true, { rng: () => 0 }); eq([c.int, c.str + c.dex + c.int, r.stat], [75, 225, null], 'at 225 with nothing set to Lower: no stat gain'); }
{ const c = ch({ magery: 50 }, { str: 50, dex: 50, int: 50, statLocks: { str: 'raise', dex: 'raise', int: 'hold' } }); const r = SK.learn(c, 'magery', .5, true, { rng: () => 0 }); eq([c.int, r.stat], [50, null], 'a held stat does not rise'); }
{ const c = ch({ magery: 50 }, { str: 120, dex: 50, int: 55, statLocks: { str: 'lower', dex: 'lower', int: 'raise' } }); SK.learn(c, 'magery', .5, true, { rng: () => 0 }); eq([c.str, c.dex, c.int], [119, 50, 56], 'the highest stat set to Lower gives the point'); }
{ const c = ch({ magery: 50 }, { str: 10, dex: 10, int: 205 }); eq(SK.raiseStat(c, 'int', { str: 'lower', dex: 'lower', int: 'raise' }), null, 'nothing to lower below 10: no gain'); }
{ const c = ch({ tactics: 100 }, { str: 50 }); const r = SK.learn(c, 'tactics', .5, true, { rng: () => 0 }); eq([r.gained, c.str], [false, 51], 'stats still rise from a skill at 100.0'); }
{ const c = ch({ begging: 50 }, { str: 50, dex: 50, int: 50 }); SK.learn(c, 'begging', .5, true, { rng: () => 0 }); eq([c.str, c.dex, c.int], [50, 50, 50], 'Begging moves no stat'); }
{ const c = ch({ tactics: 40 }, { str: 50 }); const rng = mulberry(3); for (let i = 0; i < 3000; i++) SK.check(c, 'tactics', 0, 100, { rng }); eq(c.str > 60 && c.str <= 100, true, `training Tactics builds Strength (${c.str})`); }
/* real and displayed */
{ const c = ch({ magery: 50 }, { int: 100 }); eq([SK.base(c, 'magery'), SK.value(c, 'magery')], [50, 52.5], 'displayed Magery 52.5 over real 50.0 at INT 100'); c.skills.magery.v = 1000; eq(SK.value(c, 'magery'), 100, 'no lift at 100.0'); eq(SK.value(ch({ tactics: 50 }, { str: 100 }), 'tactics'), 50, 'Tactics takes no stat lift'); }
eq(SF.totalSkill(ch({ magery: 50 }, { int: 100 })), 500, 'the 700 total counts real values only');
/* creation */
eq(SK.validateCreation({ str: 60, dex: 10, int: 10, skills: { magery: 50, meditation: 50 } }), [], '60/10/10 with two 50s is valid');
eq(SK.validateCreation({ str: 55, dex: 45, int: 50, skills: {} }).length > 0, true, 'the old 150-point spread is refused');
eq(SK.validateCreation({ str: 61, dex: 10, int: 9, skills: {} }).length, 1, 'stats stay within 10–60');
eq(SK.validateCreation({ str: 40, dex: 20, int: 20, skills: { magery: 30, tactics: 30, wrestling: 20, healing: 20 } }), ['Choose at most 3 starting skills.'], 'at most three skills');
eq(SK.validateCreation({ str: 40, dex: 20, int: 20, skills: { stealth: 50 } }), ['Stealth and Remove Trap cannot be starting skills.'], 'no Stealth at creation');
/* trainers */
{ const c = ch({ magery: 12 }); let q = SK.trainQuote(c, 'magery', 1000, false); eq([q.ok, q.tenths, q.price, q.to], [true, 210, 210, 330], 'a mage teaches 12.0 → 33.0 for 210 gold');
  q = SK.trainQuote(c, 'magery', 50, false); eq([q.tenths, q.to], [50, 170], 'fifty gold buys five points'); SK.train(c, 'magery', 50, false); eq(c.skills.magery.v, 170, 'lesson applied');
  c.skills.magery.v = 330; eq(SK.trainQuote(c, 'magery', 999, false).reason, 'You already know all I can teach.', 'no lessons past 33.0');
  // owner 2026-12-03: the player chooses how far (upTo, tenths); the price is known first and a chosen lesson is all or nothing
  const d = ch({ tactics: 0 }); q = SK.trainQuote(d, 'tactics', 1000, false, 20); eq([q.ok, q.tenths, q.price, q.to], [true, 20, 20, 20], 'train to 2.0: 2.0 points for 20 gold');
  q = SK.trainQuote(d, 'tactics', 1000, false, 200); eq([q.tenths, q.price], [200, 200], 'train to 20.0 for 200 gold');
  q = SK.trainQuote(d, 'tactics', 1000, false, 999); eq([q.to, q.price], [330, 330], 'a target past 33.0 stops at the trainer cap');
  q = SK.trainQuote(d, 'tactics', 100, false, 330); eq([q.ok, q.price, q.short, q.reason], [false, 330, true, 'That lesson costs 330 gold.'], 'a lesson the purse cannot pay is refused with its price, not shortened');
  SK.train(d, 'tactics', 100, false, 330); eq(d.skills.tactics.v, 0, 'a refused lesson teaches nothing');
  SK.train(d, 'tactics', 100, false, 50); eq(d.skills.tactics.v, 50, 'train to 5.0 with 100 gold');
  eq(SK.trainQuote(d, 'tactics', 100, false, 50).reason, 'Thou knowest that much already.', 'a target at or under the skill teaches nothing');
  eq(SK.trainQuote(d, 'tactics', 0, true, 120).price, 0, 'a free lesson to a chosen value costs nothing');
  eq(SK.trainQuote(ch({}), 'stealth', 999, false).ok, false, 'Stealth lessons need 80 Hiding first'); eq(SK.trainQuote(ch({ hiding: 80 }), 'stealth', 999, false).ok, true, 'and then work');
  const h = ch({ tactics: 0 }); h.skills.tactics.lock = 'hold'; eq(SK.trainQuote(h, 'tactics', 999, false).ok, false, 'a held skill cannot be taught'); }
eq(Object.values(SK.TRAINERS).flat().filter(k => !SF.SKILL[k]), [], 'every trainer teaches real skills');
eq(Object.keys(SF.SKILL).filter(k => !Object.values(SK.TRAINERS).some(l => l.includes(k))), [], 'every one of the 49 skills has a teacher somewhere');
/* crafting: every trade skill has a recipe (with its material choices) that still teaches at 99.9 */
const MATS = r => r.prim === 'metal' ? SF.METALS.map(m => m[0]) : r.prim === 'wood' ? SF.WOODS.map(w => w[0]) : r.prim === 'hide' ? (SF.HIDES || []).map(h => h[0] || h.id).concat([undefined]) : [undefined];
const topWin = {}; for (const r of SF.RECIPES) for (const m of MATS(r)) { let p; try { p = SF.craftPlan(ch({ [r.skill]: 99.9 }), SF.newContainer('pack'), r, m); } catch (e) { continue; } const w = SK.CRAFT_WINDOW(p.diff); topWin[r.skill] = Math.max(topWin[r.skill] || 0, w[1]); }
for (const k of ['alchemy', 'blacksmithy', 'bowcraft', 'carpentry', 'cooking', 'tailoring', 'tinkering']) eq((topWin[k] || 0) > 100, true, `${SF.SKILL[k].n}: a recipe still teaches at 99.9 (window top ${topWin[k]})`);
/* SF-QA-012: near the 700.0 cap a gain fills the free space first; skills set to Lower pay only the rest (never below 0, never more than needed) */
{ const near = (total, lowers, roll) => { const c = ch({}); const six = ['tactics', 'swordsmanship', 'anatomy', 'healing', 'parrying', 'magery']; six.forEach(k => c.skills[k].v = 1000);
    let rest = total - 6000 - lowers.reduce((a, l) => a + l[1], 0); for (const k of ['mining', 'carpentry', 'tailoring']) { const v = Math.min(rest, 1000); c.skills[k].v = v; rest -= v; }
    for (const [k, v] of lowers) { c.skills[k].v = v; c.skills[k].lock = 'lower'; }
    c.skills.cooking.v = 0; const w = SF.totalSkill(c); return { c, w, r: SK.learn(c, 'cooking', .5, true, { rng: () => roll }) }; };
  // roll .99 -> 1 + floor(.99*4) = 4 tenths
  let t = near(6998, [], .99); eq([t.r.gained, t.r.amount, SF.totalSkill(t.c)], [true, 2, 7000], '699.8, no donor: a 0.4 roll gains the 0.2 that is free');
  t = near(6997, [], .99); eq([t.r.amount, SF.totalSkill(t.c)], [3, 7000], '699.7, no donor: gains 0.3');
  t = near(6999, [], .99); eq([t.r.amount, SF.totalSkill(t.c)], [1, 7000], '699.9, no donor: gains 0.1');
  t = near(7000, [], .99); eq([t.r.gained, t.r.reason, SF.totalSkill(t.c)], [false, 'skill cap 700 reached: set a skill to Lower', 7000], 'exactly 700.0, no donor: no gain');
  t = near(6998, [['carpentry', 500]], .99); eq([t.r.amount, t.r.lowered, t.c.skills.carpentry.v, SF.totalSkill(t.c)], [4, 'carpentry', 498, 7000], '699.8 with a donor: 2 free + only 2 taken from the donor');
  t = near(6999, [['carpentry', 500]], .5); eq([t.r.amount, t.c.skills.carpentry.v], [3, 498], 'roll .5 -> 3 tenths: 1 free, 2 from the donor');
  t = near(7000, [['carpentry', 500]], .99); eq([t.r.amount, t.c.skills.carpentry.v, SF.totalSkill(t.c)], [4, 496, 7000], 'at 700.0 the donor pays the whole gain');
  t = near(6998, [['carpentry', 1]], .99); eq([t.r.amount, t.c.skills.carpentry.v, SF.totalSkill(t.c)], [3, 0, 7000], 'a donor holding 0.1 gives only that: 2 free + 1');
  t = near(6998, [['carpentry', 1], ['tailoring', 500]], .99); eq([t.r.amount, t.c.skills.carpentry.v, t.c.skills.tailoring.v, SF.totalSkill(t.c)], [4, 0, 499, 7000], 'several donors: the first is drained, the next pays the remainder');
  t = near(6998, [['carpentry', 0]], .99); eq([t.r.amount, t.c.skills.carpentry.v], [2, 0], 'a donor at 0 is skipped');
  for (const roll of [0, .25, .5, .99]) { const x = near(6998, [['carpentry', 500]], roll); eq([SF.totalSkill(x.c) <= 7000, x.c.skills.carpentry.v >= 0], [true, true], `roll ${roll}: the total never passes 700.0`); }
  t = near(6995, [], .99); eq([t.r.amount, SF.totalSkill(t.c)], [4, 6999], 'room for the whole roll: nothing clamped');
  const c = ch({ tactics: 99.9 }); const r = SK.learn(c, 'tactics', .5, true, { rng: () => 0 }); eq([r.amount, c.skills.tactics.v], [1, 1000], 'the per-skill cap of 100.0 still clamps'); }
{ const c = ch({ blacksmithy: 50 }, { str: 50, dex: 50, int: 50 }); for (const k of ['tactics', 'swordsmanship', 'anatomy', 'healing', 'parrying', 'magery']) c.skills[k].v = 1000; c.skills.blacksmithy.v = 998; c.skills.mining.v = 0;
  eq(SF.totalSkill(c), 6998, 'natural stat set up'); const r = SK.learn(c, 'blacksmithy', .5, true, { rng: () => 0 }); eq([r.stat && r.stat.stat, c.str], ['str', 51], 'a partial skill gain still lets the stats rise'); }
