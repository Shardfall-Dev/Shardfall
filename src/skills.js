<script>
/* Shardfall skill engine (SF.SK) — pure, renderer-free, network-free, deterministic when given an rng.
   The Second Age skill system: the 49-skill registry lives in src/rules.js (SF.SKILL_DEFS); this module holds the save
   migration to it, the skill checks and gains, stat gains, real and displayed values, trainers and the per-skill rules.
   Design and audit: docs/skills/T2A_SKILL_PARITY_v1.md. Status of every skill: docs/skills/STATUS.md.
   Runs in the browser (after rules.js, extends globalThis.SF) and in node for tests. */
(function (SF) {
'use strict';
const SK = {};
const clamp = SF.clamp;

/* ================= Phase A: migration to the 49-skill registry (save v8) ================= */
SK.MIGRATION = 1;
// old Shardfall id → classic id (19 renamed or reworked skills). Values move in integer tenths with their locks.
SK.RENAME = { spellcraft: 'magery', focus: 'evaluatingintelligence', wardcraft: 'resistingspells', venomcraft: 'poisoning', concealment: 'hiding',
  shadowstep: 'stealth', search: 'detectinghidden', pickpocketing: 'stealing', lockwork: 'lockpicking', trapcraft: 'removetrap', taming: 'animaltaming',
  beasthandling: 'animallore', lullaby: 'peacemaking', discord: 'enticement', woodcutting: 'lumberjacking', smithing: 'blacksmithy', fletching: 'bowcraft',
  engineering: 'tinkering', appraisal: 'itemidentification' };
// skills that are no longer skills: their trained points go to the recoverable pool; the activities stay (carving, foraging)
SK.REMOVED = ['skinning', 'foraging'];
// hotbar and ability ids that changed with the skills (sound ids such as bard.discord stay as they are)
SK.ACTION_RENAME = { lullaby: 'peace', discord: 'entice', pick: 'steal', coat: 'poison', search: 'detect' };
SK.mapKey = k => SK.RENAME[k] || k;

/* migrate one skill holder (the player or a saved companion). Idempotent: a second run changes nothing. Conserves every tenth:
   (sum after) + (points moved to the pool) === (sum before). Never pushes a skill past 100.0 or the total past 700.0. */
SK.migrateSkills = (c, opt) => {
  opt = opt || {};
  if (!c || !c.skills || (c.t2aMig || 0) >= SK.MIGRATION) return { changed: false };
  const sk = c.skills, sum = o => Object.values(o).reduce((a, s) => a + ((s && s.v) || 0), 0), before = sum(sk);
  const out = { changed: true, moved: [], pooled: [], displaced: 0 };
  for (const old of Object.keys(sk)) {
    const s = sk[old];
    if (SK.REMOVED.includes(old)) { delete sk[old]; const v = (s && s.v) || 0; if (v) { out.pooled.push({ from: old, v }); out.displaced += v; } continue; }
    const to = SK.RENAME[old]; if (!to) continue;
    delete sk[old]; out.moved.push(old + '→' + to);
    const cur = sk[to], v = (s && s.v) || 0;
    if (!cur) { sk[to] = { v, lock: (s && s.lock) || 'raise' }; continue; }
    const keep = Math.max(v, cur.v || 0), lo = Math.min(v, cur.v || 0);   // a collision keeps the higher value; the other goes to the pool
    sk[to] = v > (cur.v || 0) ? { v, lock: (s && s.lock) || 'raise' } : cur; out.pooled.push({ from: old, to, v: lo, kept: keep }); out.displaced += lo;
  }
  for (const k of Object.keys(sk)) if (!SF.SKILL[k]) { const v = (sk[k] && sk[k].v) || 0; delete sk[k]; if (v) { out.pooled.push({ from: k, v }); out.displaced += v; } }   // anything unknown is kept as pool points
  for (const k of Object.keys(SF.SKILL)) if (!sk[k]) sk[k] = { v: 0, lock: 'raise' };
  for (const k in sk) { const s = sk[k]; s.v = Math.max(0, Math.min(SF.SKILL_MAX, Math.round(s.v || 0))); if (!['raise', 'hold', 'lower'].includes(s.lock)) s.lock = 'raise'; }
  if (opt.pool !== false) c.skillPool = (c.skillPool || 0) + out.displaced;
  if (c.gainLog) { const g = {}; for (const key in c.gainLog) { const i = key.indexOf('|'), k0 = i < 0 ? key : key.slice(0, i); if (SK.REMOVED.includes(k0)) continue; const nk = SK.mapKey(k0) + (i < 0 ? '' : key.slice(i)); g[nk] = (g[nk] || []).concat(c.gainLog[key]); } c.gainLog = g; }
  if (Array.isArray(c.lowerRank)) c.lowerRank = [...new Set(c.lowerRank.filter(k => !SK.REMOVED.includes(k)).map(SK.mapKey).filter(k => SF.SKILL[k]))];
  if (Array.isArray(c.hotbar)) c.hotbar = c.hotbar.map(h => h && h.k === 'act' && SK.ACTION_RENAME[h.id] ? Object.assign({}, h, { id: SK.ACTION_RENAME[h.id] }) : h);
  delete c.recipeN;                      // the permanent per-recipe taper is gone (phase B)
  c.t2aMig = SK.MIGRATION;
  out.total = sum(sk); out.conserved = out.total + out.displaced === before;
  return out;
};

/* ================= Phase B: skill checks, gains, stats, real and displayed values, trainers ================= */
/* Real (base) skill is what was trained: it alone counts toward the 700.0 cap, gates prerequisites (Stealth needs 80 real Hiding)
   and is what trainers and the migration move. The displayed (effective) skill adds a small lift from the stats each skill leans on,
   fading to nothing at 100.0. Reconstruction: classic clients separated real and modified values; the size of the stat lift here
   (at most SK.STAT_BONUS points, at stat 100 and skill 0) is a Shardfall tuning choice, not a verified patch value. */
SK.STAT_BONUS = 5;
SK.base = (ch, k) => ch && ch.skills && ch.skills[k] ? ch.skills[k].v / 10 : 0;
SK.bonusTenths = (ch, k) => {
  const d = SF.SKILL[k], s = ch && ch.skills && ch.skills[k]; if (!d || !s) return 0;
  const w = d.bonus, tw = w.str + w.dex + w.int; if (!tw) return 0;
  const avg = ((ch.str || 0) * w.str + (ch.dex || 0) * w.dex + (ch.int || 0) * w.int) / tw;
  return Math.max(0, Math.floor(SK.STAT_BONUS * 10 * clamp(0, 100, avg) / 100 * (1 - s.v / SF.SKILL_MAX) + 1e-9));
};
SK.value = (ch, k) => { const s = ch && ch.skills && ch.skills[k]; if (!s) return (ch && ch.sk && ch.sk[k]) || 0; return Math.min(SF.SKILL_MAX, s.v + SK.bonusTenths(ch, k)) / 10; };
SF.sv = SK.value;                                   // every rules caller (crafting plans, …) uses the displayed value

/* ---------- gains (RunUO-style reconstruction of the classic check; docs/skills/STATUS.md) ----------
   A use is checked against a window [min, max] in skill points: below min the attempt cannot succeed and teaches nothing; at or
   above max it cannot fail and teaches nothing ("no challenge"); between, the success chance is (value − min) / (max − min).
   An eligible use teaches with chance gc = ((cap − real)/cap + (1 − chance) × (success ? .5 : .2)) / 2 × rate, never below 1%.
   Under 10.0 real every eligible use teaches 0.1–0.4. No same-target limit and no recipe taper: repetition is how you train.
   SK.POLICY is a separate, switched-off anti-automation hook for a future multiplayer server; progression never depends on it. */
SK.GAIN = { rate: 1, floor: .01, fastBelow: 100 };   // rate: single-player tuning multiplier (documented config, 1 = reference)
/* a skill that learns more readily than the reference (docs/design/TAMING_PACE.md): [factor, up to this real skill, factor at 100.0], falling
   evenly between the two. Animal Taming gets one try in ten seconds and a walk to the next animal, where a sword gets a swing every two
   or three, so at the reference chance it was by far the slowest skill of all (2026-12-27: "would discourage people"). The gain's size,
   its 1 % floor, the gain squares and the keen hour are as for every skill. */
SK.GAIN.ease = { animaltaming: [3, 60, 1.5] };
SK.gainEase = (key, real10) => { const e = SK.GAIN.ease[key]; if (!e) return 1; const v = real10 / 10; return v <= e[1] ? e[0] : e[0] + (e[2] - e[0]) * Math.min(1, (v - e[1]) / (SF.SKILL_MAX / 10 - e[1])); };
SK.POLICY = { antiMacro: false, window: 600, max: 3 };
/* 8x8 gain squares (owner, 2026-12-18, "8x8 uo read about this"; docs/design/GAIN_SQUARES.md): the old game's anti-macro rule. The
   land is cut into SK.MACRO.size-metre squares; in one square a character gains a skill at most SK.MACRO.allowance times in
   SK.MACRO.window seconds, then that skill learns nothing more there until the oldest of those gains is that old. Walk (or sail) to
   another square and it teaches again: a ship's deck moves through the squares with her. Only a character the host can place counts
   (offline the player, ctx.at; online the server's players through SK.locate), so creatures, adventurers and townsfolk never do.
   Skills under SK.MACRO.from tenths (the fast early gains), the weapon skills, Tactics, Parrying and the crafts are never limited.
   Kept in memory only (never saved): logging out and back in forgets it, as a few minutes of waiting would. */
SK.MACRO = { on: true, size: 8, allowance: 3, window: 300, from: 100,
  free: new Set(['swordsmanship', 'macefighting', 'fencing', 'archery', 'wrestling', 'tactics', 'parrying',
    'alchemy', 'blacksmithy', 'bowcraft', 'carpentry', 'cartography', 'cooking', 'inscription', 'tailoring', 'tinkering']) };
SK.MACRO_REASON = 'this place has taught you all it can for now';
SK.onSquare = null;   // host hook: (ch, key, ctx) the first time in a window a gain was held back by its square (the server tells the player)
SK.locate = null;   // host hook (the server): ch → { x, y, sect } for a character it places, else null
const MACRO_LOG = new WeakMap();   // ch → Map('skill|sect|sx|sy' → gain times)
SK.squareOf = (at, size) => { const S = size || SK.MACRO.size; return (at.sect || 0) + '|' + Math.floor(at.x / S) + '|' + Math.floor(at.y / S); };
/* would a gain of `key` here be refused (1, or 2 the first time in a window), or is it allowed and counted (false)? */
SK.macroLimited = (ch, key, s, ctx) => {
  const M = SK.MACRO; if (!M.on || M.free.has(key) || !(s.v >= M.from)) return false;
  const at = ctx.at || (SK.locate && SK.locate(ch)); if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return false;
  const now = Number.isFinite(ctx.now) ? ctx.now : 0;
  let log = MACRO_LOG.get(ch); if (!log) MACRO_LOG.set(ch, log = new Map());
  const k = key + '|' + SK.squareOf(at), L = (log.get(k) || []).filter(t => now - t < M.window && now >= t);
  if (log.size > 64) for (const [kk, v] of log) if (!v.length || now - v[v.length - 1] >= M.window) log.delete(kk);   // forget old squares
  if (L.length >= M.allowance) { log.set(k, L); const tk = k + '!', told = log.get(tk), first = !told || now - told[0] >= M.window || now < told[0]; if (first) log.set(tk, [now]); return first ? 2 : 1; }   // 2: the first refusal here in a while (worth a word to the player)
  L.push(now); log.set(k, L); return false;
};
SK.macroForget = ch => { MACRO_LOG.delete(ch); };
/* the keen hour (owner, 2026-12-18, "Yes, power hour too"; docs/design/GAIN_SQUARES.md): each character's first SK.POWER.seconds of
   play every day learns SK.POWER.mult times as readily (the chance of a gain, never its size; capped at certain). Gain, walk on a square,
   gain again: the old run works best inside it. The host keeps the clock outside the save (offline localStorage, online the server's
   memory) and says whether it runs through ctx.power or SK.powerOf. SK.powerClock is the one clock both use. */
SK.POWER = { on: true, seconds: 3600, mult: 3 };
SK.POWER_LINES = { begins: 'Your keen hour begins: for your next hour of play today, your skills grow much faster.', ends: 'Your keen hour is over for today. It comes back tomorrow.' };
SK.powerOf = null;   // host hook (the server): ch → true while its keen hour runs
/* advance a day's clock by dt seconds of play: returns { st, on, began, ended } (st is a fresh { day, used } on a new day) */
SK.powerClock = (st, day, dt) => {
  const fresh = !st || st.day !== day; if (fresh) st = { day, used: 0 };
  const T = SK.POWER.seconds, was = st.used < T; st.used = Math.min(T + 1, st.used + Math.max(0, dt || 0));
  return { st, on: SK.POWER.on && st.used < T, began: SK.POWER.on && fresh && st.used < T, ended: SK.POWER.on && was && st.used >= T };
};
SK.powerGc = (gc, on) => on && SK.POWER.on ? Math.min(1, gc * SK.POWER.mult) : gc;
SK.windowChance = (value, min, max) => value < min ? 0 : value >= max ? 1 : (value - min) / (max - min);
SK.gainChance = (real10, chance, success, key) => Math.min(1, Math.max(SK.GAIN.floor, ((SF.SKILL_MAX - real10) / SF.SKILL_MAX + (1 - chance) * (success ? .5 : .2)) / 2 * SK.GAIN.rate * (key ? SK.gainEase(key, real10) : 1)));
/* learn from one eligible use. Returns { gained, amount, lowered, stat, reason }. ctx = { rng, now, target } */
SK.learn = (ch, key, chance, success, ctx) => {
  ctx = ctx || {}; const rng = ctx.rng || Math.random, s = ch.skills && ch.skills[key], out = { gained: false, chance, success };
  if (!s) { out.reason = 'unknown skill'; return out; }
  if (s.lock !== 'raise') { out.reason = s.lock === 'hold' ? 'skill is on Hold' : 'skill is set to Lower'; return out; }
  if (SK.POLICY.antiMacro && ctx.target) {               // off by default; a future server may switch it on
    ch.gainLog = ch.gainLog || {}; const k = key + '|' + ctx.target, L = (ch.gainLog[k] || []).filter(t => ctx.now - t < SK.POLICY.window);
    if (L.length >= SK.POLICY.max) { ch.gainLog[k] = L; out.reason = 'anti-automation limit'; return out; } L.push(ctx.now); ch.gainLog[k] = L;
  }
  const power = ctx.power !== undefined ? !!ctx.power : !!(SK.powerOf && SK.powerOf(ch));
  const gc = SK.powerGc(SK.gainChance(s.v, chance, success, key), power); out.gc = gc; if (power) out.power = true;   // the keen hour
  if (!(s.v < SK.GAIN.fastBelow || rng() < gc)) { out.reason = 'no gain this time'; return out; }
  { const lim = SK.macroLimited(ch, key, s, ctx); if (lim) { out.reason = SK.MACRO_REASON; out.square = lim; if (lim === 2 && SK.onSquare) SK.onSquare(ch, key, ctx); return out; } }   // 8x8 gain squares: move on
  // the gain event: the skill rises if it can, and the stats may rise with it (stats can still rise at 100.0 or at the 700 cap)
  if (s.v < SF.SKILL_MAX) {
    let amt = s.v < SK.GAIN.fastBelow ? 1 + Math.floor(rng() * 4) : 1; amt = Math.min(amt, SF.SKILL_MAX - s.v);
    if (SF.totalSkill(ch) + amt > SF.SKILL_CAP) {   // near the cap: free space first, then skills set to Lower pay only what is still missing (never below 0)
      let need = amt - Math.max(0, SF.SKILL_CAP - SF.totalSkill(ch));
      for (const dn of (ch.lowerRank || []).concat(Object.keys(ch.skills))) {
        if (need <= 0) break; const d = ch.skills[dn]; if (dn === key || !d || d.lock !== 'lower' || !(d.v > 0)) continue;
        const take = Math.min(need, d.v); d.v -= take; need -= take; out.lowered = out.lowered || dn; (out.loweredAll = out.loweredAll || []).push(dn); out.loweredAmount = (out.loweredAmount || 0) + take;   // an atomic transfer
      }
      amt -= need; if (amt <= 0) { amt = 0; out.reason = 'skill cap 700 reached: set a skill to Lower'; }
    }
    if (amt > 0) { s.v += amt; out.gained = true; out.amount = amt; out.value = s.v; }
  } else out.reason = 'skill is at 100';
  const st = SK.statGain(ctx.stats || ch.base || ch, key, rng, ctx.locks || ch.statLocks); if (st) out.stat = st;   // ctx.stats (or ch.base, the server's): the unbuffed stats when temporary effects are active
  return out;
};
/* a check against a window: rolls success, then learns if the use was a challenge. Returns { success, chance, learn } */
SK.check = (ch, key, min, max, ctx) => {
  ctx = ctx || {}; const rng = ctx.rng || Math.random, v = SK.value(ch, key), chance = SK.windowChance(v, min, max);
  if (v < min) return { success: false, chance: 0, learn: { gained: false, reason: 'too difficult to learn from' } };   // at exactly min the attempt fails but still teaches
  if (chance >= 1) return { success: true, chance: 1, learn: { gained: false, reason: 'too easy to learn from' } };
  const success = rng() < chance; return { success, chance, learn: SK.learn(ch, key, chance, success, ctx) };
};
/* learning when the action decided success itself (a swing's hit chance, a resist roll …), still bounded by an optional window */
SK.use = (ch, key, chance, success, ctx, win) => {
  if (win) { const w = SK.windowChance(SK.value(ch, key), win[0], win[1]); if (w <= 0 || w >= 1) return { gained: false, reason: w <= 0 ? 'too difficult to learn from' : 'too easy to learn from' }; }
  if (!(chance >= 0)) return { gained: false, reason: 'too difficult to learn from' };
  if (chance >= 1) return { gained: false, reason: 'too easy to learn from' };
  return SK.learn(ch, key, chance, success, ctx);
};

/* ---------- natural attribute progression ----------
   Each gain event may raise the stats its skill leans on: chance weight / 33.3 per stat (SF.SKILL[k].gain). A stat stops at 100.
   Stat locks (docs/stats/STAT_SYSTEM_REWORK_v1.0.md, src/stats.js): only a stat set to Raise gains; at the 225 total a gain moves
   exactly one point from the highest stat set to Lower (above 10), and with none set to Lower nothing changes. Without locks
   (an old caller) every stat counts as Raise and nothing is lowered. Stats never fall below 10. */
SK.STAT_DIV = 33.3;
SK.statTotal = ch => (ch.str || 0) + (ch.dex || 0) + (ch.int || 0);
SK.statGain = (ch, key, rng, locks) => {
  const d = SF.SKILL[key]; if (!d) return null;
  for (const st of ['str', 'dex', 'int']) { const w = d.gain[st]; if (w > 0 && rng() < w / SK.STAT_DIV) { const r = SK.raiseStat(ch, st, locks); if (r) return r; } }
  return null;
};
/* the stat that gives a point at the cap: the highest natural stat set to Lower above 10, never `not`; ties go Strength, Dexterity,
   Intelligence (Shardfall tuning, docs/stats/STAT_SYSTEM_REWORK_v1.0.md §Stat locks) */
SK.statDonor = (b, locks, not) => { let best = null; for (const s of ['str', 'dex', 'int']) if (s !== not && locks && locks[s] === 'lower' && b[s] > SF.STAT_MIN && (!best || b[s] > b[best])) best = s; return best; };
SK.raiseStat = (ch, st, locks) => {
  if (locks && locks[st] !== 'raise') return null;
  if ((ch[st] || 0) >= SF.STAT_MAX) return null;
  let lowered = null;
  if (SK.statTotal(ch) + 1 > SF.STAT_CAP) {
    lowered = SK.statDonor(ch, locks, st); if (!lowered) return null;
    ch[lowered]--;
  }
  ch[st] = (ch[st] || 0) + 1; return { stat: st, value: ch[st], lowered, lowValue: lowered ? ch[lowered] : undefined };
};

/* ---------- character creation (late 1999): 80 stat points, each 10–60; up to three different skills, 100 points, at most 50 each ----------
   Source: UOSA examples (60/10/10 style spreads); Stealth and Remove Trap cannot be starting skills (they need trained prerequisites). */
SK.CREATE = { stats: 80, statMin: 10, statMax: 60, skills: 100, skillMax: 50, count: 3, banned: ['stealth', 'removetrap'] };
SK.validateCreation = o => {
  const e = [], C = SK.CREATE, st = [o.str, o.dex, o.int];
  if (st.some(v => !Number.isInteger(v))) e.push('Stats must be whole numbers.');
  if (st.reduce((a, b) => a + b, 0) !== C.stats) e.push(`Spend exactly ${C.stats} stat points.`);
  if (st.some(v => v < C.statMin || v > C.statMax)) e.push(`Each stat must be between ${C.statMin} and ${C.statMax}.`);
  const sk = Object.entries(o.skills || {}).filter(([, v]) => v > 0);
  if (sk.length > C.count) e.push(`Choose at most ${C.count} starting skills.`);
  if (sk.reduce((a, [, v]) => a + v, 0) > C.skills) e.push(`Starting skills may total at most ${C.skills}.`);
  if (sk.some(([k, v]) => !SF.SKILL[k] || v > C.skillMax || !Number.isInteger(v))) e.push(`Each starting skill is at most ${C.skillMax}.`);
  if (sk.some(([k]) => C.banned.includes(k))) e.push('Stealth and Remove Trap cannot be starting skills.');
  return e;
};
SF.validateCreation = SK.validateCreation;
SF.SKILL_NOCREATE = { stealth: 'Stealth needs Hiding 80 first and cannot be a starting skill.', removetrap: 'Remove Trap needs Lockpicking and Detecting Hidden first and cannot be a starting skill.' };
/* skillKey: a skill id, an old Shardfall id (SK.RENAME) or a display name ('Animal Taming') → the runtime key, else null */
SF.skillKey = id => { if (typeof id !== 'string' || !id) return null; if (SF.SKILL[id]) return id; const m = SK.RENAME[id]; if (m && SF.SKILL[m]) return m;
  const n = id.toLowerCase().replace(/[^a-z]/g, ''); if (SF.SKILL[n]) return n; if (SK.RENAME[n] && SF.SKILL[SK.RENAME[n]]) return SK.RENAME[n]; const d = Object.values(SF.SKILL).find(x => x.n.toLowerCase().replace(/[^a-z]/g, '') === n); return d ? d.k : null; };
Object.assign(SF, { CREATE_STATS: SK.CREATE.stats, CREATE_STAT_MIN: SK.CREATE.statMin, CREATE_STAT_MAX: SK.CREATE.statMax, CREATE_SKILLS: SK.CREATE.skills, CREATE_SKILL_MAX: SK.CREATE.skillMax, CREATE_SKILL_SLOTS: SK.CREATE.count });

/* ---------- NPC trainers ----------
   Townsfolk teach their profession's skills (UOSA NPC trainer table, mapped onto Shardfall's people), up to 33.0 (owner, 2026-12-03),
   at one gold per 0.1 point taught (reconstruction of the classic "the price is …" offer). The player chooses how far a lesson goes
   (upTo: the value to reach, in tenths) and sees its price first; a lesson with a chosen target is paid in full or not given, so a
   lesson never quietly takes the whole purse. Without upTo (older online clients) a smaller purse buys a shorter lesson. No one
   sells stats. */
SK.TRAIN_CAP = 330;   // tenths
SK.TRAIN_PRICE = 1;   // gold per tenth
SK.TRAINERS = {
  trainer: ['swordsmanship', 'macefighting', 'fencing', 'wrestling', 'tactics', 'parrying', 'archery'],
  guard: ['swordsmanship', 'macefighting', 'fencing', 'wrestling', 'tactics', 'parrying'],
  smith: ['blacksmithy', 'armslore', 'mining'], miner: ['mining'], tailor: ['tailoring'], tinker: ['tinkering'], fishmonger: ['fishing'],
  workshop: ['bowcraft', 'carpentry', 'lumberjacking'], carpenter: ['carpentry', 'lumberjacking'],   // Abeerdoom's joiner (SF-QA-034)
  rogue: ['hiding', 'lockpicking', 'stealing', 'snooping', 'stealth', 'removetrap', 'poisoning'],   // the dock fixer in Abeerdoom: a shady teacher, not a hostile outlaw (SF-QA-034); no guild behind her, anyone may learn
  beggar: ['begging'], tracker: ['tracking', 'detectinghidden'],   // Abeerdoom's beggar and the watch's tracker (src/abeerdoom.js abLateTeachers): no shop
  fletcher: ['bowcraft'],
  apothecary: ['alchemy', 'tasteidentification'], reagents: ['alchemy', 'tasteidentification'],
  healer: ['anatomy', 'healing', 'forensicevaluation', 'spiritspeak'],
  mage: ['magery', 'meditation', 'inscription', 'evaluatingintelligence', 'resistingspells'],
  ranger: ['archery', 'camping', 'tracking', 'detectinghidden', 'tactics'],
  stable: ['animaltaming', 'animallore', 'veterinary', 'herding'],
  scholar: ['cartography', 'itemidentification', 'inscription'],
  innkeeper: ['cooking', 'musicianship', 'peacemaking', 'provocation', 'enticement'],
  provisioner: ['camping', 'cooking'],
  armourer: ['blacksmithy', 'armslore'], musician: ['musicianship', 'peacemaking', 'provocation', 'enticement'], weighmaster: ['mining', 'itemidentification'],   // Mynoc's trades (v0.55, src/mynoc-people.js)
  butcher: ['cooking'], tanner: ['tailoring'],
  outlaw: ['hiding', 'stealth', 'stealing', 'snooping', 'lockpicking', 'poisoning', 'removetrap', 'detectinghidden', 'begging', 'fencing'] };
SK.REQUIRES = { stealth: [['hiding', 80]], removetrap: [['lockpicking', 50], ['detectinghidden', 50]] };   // real skill
SK.meetsReq = (ch, k) => (SK.REQUIRES[k] || []).every(([r, n]) => SK.base(ch, r) >= n);
SK.reqText = k => (SK.REQUIRES[k] || []).map(([r, n]) => `${n} ${SF.SKILL[r].n}`).join(' and ');
/* what a trainer can teach this character in one lesson: tenths and price. upTo (tenths, optional) is the value the player chose
   to reach; with it the lesson is all or nothing, without it gold limits the lesson. */
SK.trainQuote = (ch, k, gold, free, upTo) => {
  const s = ch.skills[k]; if (!s) return { ok: false, reason: 'unknown skill' };
  if (s.lock !== 'raise') return { ok: false, reason: 'Set that skill to raise first.' };
  if (s.v >= SK.TRAIN_CAP) return { ok: false, reason: 'You already know all I can teach.' };
  if (!SK.meetsReq(ch, k)) return { ok: false, reason: `First learn ${SK.reqText(k)}.` };
  const chosen = upTo !== undefined && upTo !== null;
  if (chosen && !Number.isFinite(upTo)) return { ok: false, reason: 'Name how far thou wouldst learn.' };
  const target = chosen ? Math.min(SK.TRAIN_CAP, Math.round(upTo)) : SK.TRAIN_CAP;
  if (target <= s.v) return { ok: false, reason: 'Thou knowest that much already.' };
  let n = target - s.v; n = Math.min(n, SF.SKILL_CAP - SF.totalSkill(ch));
  if (n <= 0) return { ok: false, reason: 'That would pass the 700 cap.' };
  if (!free && chosen && gold < n * SK.TRAIN_PRICE) return { ok: false, reason: `That lesson costs ${n * SK.TRAIN_PRICE} gold.`, tenths: n, price: n * SK.TRAIN_PRICE, short: true };
  if (!free) n = Math.min(n, Math.floor(gold / SK.TRAIN_PRICE));
  if (n <= 0) return { ok: false, reason: 'You cannot afford even a short lesson.' };
  return { ok: true, tenths: n, price: free ? 0 : n * SK.TRAIN_PRICE, to: s.v + n, full: s.v + n >= SK.TRAIN_CAP };
};
SK.train = (ch, k, gold, free, upTo) => { const q = SK.trainQuote(ch, k, gold, free, upTo); if (!q.ok) return q; ch.skills[k].v += q.tenths; return q; };

/* ---------- difficulty windows for common uses ---------- */
SK.CRAFT_WINDOW = diff => [diff - 44, diff + 36];            // matches SF.craftChance (.55 at diff, 0 at −44, 1 at +36)
SK.repairDiff = (cond, max) => 125 * clamp(0, 1, (max - cond) / Math.max(1, max)) - 25;   // RunUO GetRepairDifficulty in skill points
SK.HARVEST = { common: [0, 100], rare: g => [g - 40, g + 40] }; // ordinary ore/logs/fish teach to 100; coloured materials from their gate − 40 to + 40
SK.magCircleWindow = circle => { const avg = (100 / 7) * (circle - 1); return [avg - 20, avg + 20]; };   // circle 1 −20…20 … circle 8 80…120
SK.resistMaxFor = circle => circle * 10 + (1 + Math.floor((circle - 1) / 6)) * 25;   // resist teaches only below this for a spell of that circle

/* ================= Phase C: rules for the reworked skills (pure; the game wires them in src/game.js) ================= */
/* Meditation (UOSA "Guide to Meditation"): passive regeneration from 1 mana / 7 s (full plate, or 0 INT and 0 skill) to 1 mana / s
   (cloth, 100 INT, 100 Meditation); active meditation doubles it, at most 2 mana / s. Metal armor (interference ≥ .10, the studded
   tunic and anything heavier) or a weapon or shield in hand stops active meditation. Starting it is a skill check whose difficulty
   follows how empty you are: it teaches between (90 − skill) % and (120 − skill) % mana. */
SK.EXT = { bracedGuard: false };   // retired with Weapon System V1.1 (no pressed combat abilities); kept false so old code paths stay inert
SK.MED = { min: 1 / 7, max: 1, activeCap: 2, armorFull: .35, armorBlocks: .10, delay: 5 };
SK.manaRegen = (int, med, interference, active) => {
  const f = clamp(0, 1, 1 - (interference || 0) / SK.MED.armorFull), r = SK.MED.min + (SK.MED.max - SK.MED.min) * clamp(0, 1, ((int || 0) + (med || 0)) / 200) * f;
  return active ? Math.min(SK.MED.activeCap, 2 * r) : r;
};
SK.medWindow = manaPct => { const d = 100 - manaPct; return [d - 10, d + 20]; };
/* Hiding and Stealth (UOSA Stealth): hiding is a check across 0–100; walking while hidden reveals you unless you use Stealth, which
   needs 80 real Hiding and grants one step per 10 points of Stealth. Armor makes Stealth harder: the check runs from −20 + 2×AR to
   80 + 2×AR (RunUO pre-AoS; matches the UOSA advice to add armor as the skill rises, 10+ AR to reach 100); above 18 AR (UOSA)
   you cannot move hidden at all. */
SK.STEALTH = { maxAR: 18, needHiding: 80, stepLen: .8 };
SK.stealthWindow = ar => { const a = Math.max(0, ar || 0); return [-20 + 2 * a, 80 + 2 * a]; };
SK.stealthSteps = s => Math.max(1, Math.floor(s / 10));
/* Detecting Hidden: range skill/10 tiles (at least 1); each hidden thing in range is an opposed roll, each side ±10 */
SK.detectRadius = s => 1 + s / 10;
SK.detectBeats = (det, hide, rng) => det + Math.floor(rng() * 21) - 10 >= hide + Math.floor(rng() * 21) - 10;
/* Tracking: classic range 10 + skill/10 tiles; Shardfall's terrain is drawn at about 2.5 m per classic tile for this purpose */
SK.trackRange = s => (10 + s / 10) * 2.5;
SK.TRACK_KINDS = { animals: 'Animals', monsters: 'Monsters', people: 'People' };
/* Animal Taming. v0.54 (owner's decision, 2026-11-28: easier taming): creatures with a UO match use the current official uo.com
   first-owner minimum (docs/bestiary/sources/uo-com_tameable-creatures_2026-11-28.tsv; below 0 counts as 0); Shardfall originals
   (hound, wreckcrab, spider, snapper) keep their places. The old T2A community table (UOSA) stays as a reference: SK.TAME_MIN_UOSA. */
SK.TAME_MIN = { hare: 0, rat: 0, deer: 23.1, hound: 35.1, boar: 29.1, wreckcrab: 41.1, bear: 41.1, spider: 59.1, giant_spider: 59.1, snapper: 77.1, dire_wolf: 83.1 };
SK.TAME_MIN_UOSA = { hare: 0, rat: 0, deer: 23.6, hound: 35.1, boar: 35, wreckcrab: 41.1, bear: 59.1, spider: 59.1, giant_spider: 71.1, snapper: 77.1, dire_wolf: 83.1 };   // reference only, not used
SK.tameWindow = min => [min - 25, min + 25];      // you need the minimum to try; it teaches up to 25 points past it
/* control: creatures needing 45 or less obey anyone; harder ones check 80% Taming + 20% Animal Lore against their minimum
   (RunUO's pre-AoS weighting: 70% at par, ±0.6 / 1.4 points per tenth above / below, 20–99%), minus 1% per loyalty step lost */
SK.controlChance = (taming, lore, min, loyalty) => {
  if (min <= 45) return 1;
  const w = (4 * taming + lore) / 5, d = w - min; let c = .70 + (d > 0 ? d * .06 : d * .14);
  c = clamp(.20, .99, c) - (SK.LOYALTY.max - (loyalty === undefined ? SK.LOYALTY.max : loyalty)) * .01; return clamp(0, 1, c);
};
/* pets must be fed: loyalty falls a step every 10 minutes and a meal of the right kind restores it; at 0 the pet goes wild */
SK.LOYALTY = { max: 10, step: 600, labels: ['confused', 'extremely unhappy', 'rather unhappy', 'unhappy', 'somewhat content', 'content', 'happy', 'rather happy', 'very happy', 'extremely happy', 'wonderfully happy'] };
SK.DIET = { hare: 'veg', deer: 'veg', boar: 'veg', rat: 'any', bear: 'any', hound: 'meat', dire_wolf: 'meat', snapper: 'fish', wreckcrab: 'fish', spider: 'meat', giant_spider: 'meat' };
/* Bestiary 2.0 kinds that are tameable (src/bestiary2.js copies the same minimum and diet from the base kind when it builds the species; the server
   never loads bestiary2, so the table lives here for both). id: [base kind, official taming minimum]. tests/bestiary2.test.js keeps it equal to B2_REF. */
SK.B2_TAME = { great_hart: ['deer', 59.1], black_bear: ['bear', 35.1], grizzly_bear: ['bear', 59.1], timber_wolf: ['dire_wolf', 23.1], grey_wolf: ['dire_wolf', 53.1], dread_spider: ['giant_spider', 95.1], cougar: ['dire_wolf', 41.1], horse: ['deer', 29.1], cow: ['deer', 11.1], sheep: ['deer', 11.1], alligator: ['bear', 47.1] };
/* Dragons (shared/dragons.js, owner 2026-12-23): the official uo.com minimums of the drake, the dragon and the white wyrm. The kinds always
   exist so that a tame one is never lost; the wild ones come only with the dragons' switch. */
Object.assign(SK.TAME_MIN, { moor_drake: 84.3, cinder_dragon: 93.9, rime_dragon: 96.3 }); for (const k of ['moor_drake', 'cinder_dragon', 'rime_dragon']) SK.DIET[k] = 'meat';
for (const k in SK.B2_TAME) { SK.TAME_MIN[k] = SK.B2_TAME[k][1]; if (SK.DIET[SK.B2_TAME[k][0]]) SK.DIET[k] = SK.DIET[SK.B2_TAME[k][0]]; }
SK.FOOD = { meat: ['meat', 'cookedmeat'], fish: ['fish', 'cookedfish'], veg: ['marshroot', 'travelloaf'], any: ['meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese'] };
SK.PET_LIMIT = 5;   // Shardfall deviation: the Second Age had no follower cap; a single-player simulation keeps at most five tamed pets
/* Control slots (SBX-14; sizes rebalanced for launch, owner 2026-12-23: "balanced but good too"): PET_LIMIT is the number of follower
   slots, and a tamed pet fills as many as its kind is worth in a fight (by the damage it does fully trained, not its taming minimum),
   so the best five-slot pack is about 20 to 40 % ahead of a well-armed grandmaster warrior. A kind not listed fills 1. The horse you
   ride still fills its slot. Pets kept from before stay even when they fill more than five; only a new pet (tamed, claimed, bought or
   traded) has to fit. Summons keep their own Magery count (SF.TAME.slots). */
SK.PET_SLOTS = { boar: 2, hound: 2, black_bear: 2, spider: 2, giant_spider: 2, great_hart: 2, snapper: 2,
  bear: 3, alligator: 3, grizzly_bear: 3, dire_wolf: 3, dread_spider: 4, moor_drake: 4, cinder_dragon: 5, rime_dragon: 5 };
SK.petSlots = type => SK.PET_SLOTS[type] || 1;
SK.slotsOf = types => (types || []).reduce((n, t) => n + SK.petSlots(t), 0);
/* null when a pet of this kind fits beside the ones kept (used: the slots they fill), else the refusal */
SK.slotRefusal = (used, type) => used + SK.petSlots(type) <= SK.PET_LIMIT ? null
  : 'You have too many followers to control that creature: it needs ' + SK.petSlots(type) + ' control slot' + (SK.petSlots(type) === 1 ? '' : 's') + ' and you have ' + Math.max(0, SK.PET_LIMIT - used) + ' free (yours fill ' + used + ' of ' + SK.PET_LIMIT + ').';
/* Bonding (SBX-14): a tamed pet that has spent BOND.secs (two hours of play) in the world with its owner bonds at its next meal. A
   bonded pet that dies is not lost: its spirit stays with its owner (out of the world, still filling its slots) until the owner calls
   it back with a bandage (BOND.time seconds, BOND.vet real Veterinary and BOND.lore real Animal Lore) or lets it go. It comes back with
   BOND.hp of its health. A pet that changes hands (a trade) starts its bond again; a stabled pet keeps what it had. */
SK.BOND = { secs: 7200, vet: 80, lore: 80, time: 10, hp: .1, ghosts: 5 };
SK.bondReady = (secs, bonded) => !bonded && secs >= SK.BOND.secs;
SK.reviveRefusal = (vet, lore, bandages) => vet < SK.BOND.vet || lore < SK.BOND.lore ? 'Calling a pet\'s spirit back needs ' + SK.BOND.vet + ' Veterinary and ' + SK.BOND.lore + ' Animal Lore.'
  : bandages < 1 ? 'You need a bandage.' : null;
SK.BOND_LINES = { bonded: n => cap1s(n) + ' has bonded with you!', ghost: n => cap1s(n) + ' has died, but its spirit stays with you. “Call back a pet” (Bind keys, Pets) returns it, with a bandage, ' + SK.BOND.vet + ' Veterinary and ' + SK.BOND.lore + ' Animal Lore.',
  back: n => cap1s(n) + ' is called back to life!', fail: 'You fail to call the spirit back.', freed: n => 'The spirit of ' + n + ' fades away.', none: 'You have no pet spirit with you.' };
function cap1s(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
/* Pets that grow (docs/design/PET_TRAINING.md): as in the classic era, a tamed pet slowly gets better at what it does by doing it.
   Four lines, each a pet's own, saved on its row as gr { a, d, t, h } (whole numbers):
     a  fighting   tenths of a point on its attack (hit chance)        gained on a swing of its own at a worthy wild foe
     d  defence    tenths of a point on its defence (being missed)     gained on a worthy wild foe's swing at it
     t  tactics    tenths of a percent on its blows                    gained on a blow of its own that lands on a worthy foe
     h  toughness  whole points of health                             gained when a worthy foe's blow lands and it lives
   Only real fights teach: a wild creature (never a pet, a summon, a character or a tutorial's practice creature) whose difficulty is
   at least half the pet's own. Each line learns at most once a minute (GROW.cd, in the world's seconds), by a chance that falls as it
   nears its limit. The limit is the species' own number raised by GROW.cap (20 %); a pet that has not bonded reaches only half of
   that (GROW.unbonded): a wolf grows into a better wolf, never into anything else. Growth stays with the pet through stables, riding,
   death as a spirit and a change of owner (a new owner's unbonded pet keeps what it learned but learns no further past the half).
   The game (src/game.js fighter, strikeOne) and the server (server/src/world/world.ts dv, petHits, creatureHitsPet) share these. */
SK.PET_GROW = { cap: .2, unbonded: .5, cd: 60, chance: .25, floor: .04, worthy: .5, hpChance: .35, step: { a: 1, d: 1, t: 2, h: 1 },
  names: { a: 'fighting', d: 'defence', t: 'tactics', h: 'toughness' } };
SK.GROW_LINES = ['a', 'd', 't', 'h'];
/* Pet quality (owner 12-19: "Ordinary, weak, etc, z 8 roznych … rzadki legendary"; "te weak do legendary to oczywiscie skille wyjsciowe
   ktore mozna potem podniesc o 20%"; docs/design/PET_QUALITY.md). Every tameable animal the world raises (the boot fill and every
   respawn, offline and online) is born to one of eight grades, from Weak to Legendary, the higher ones much rarer. The grade sets the
   pet's STARTING fighting, defence, blows and health (mult, on its species' numbers); training (SK.PET_GROW) then raises those
   starting numbers by up to its 20 %. Animal Lore names the grade and shows the numbers, so a tamer can hunt for a strong one; a
   pet deed (SK.PET_DEED_LINES) shows them too. The grade stays with the animal for life (tamed, stabled, deeded, traded). A wild
   animal fights as its species (the grade matters once it is tamed), so no hunting ground and no boss changes. A pet from before
   grades, a bought pack or riding animal and a summon are Ordinary. Legendary + fully trained = species × 1.15 × 1.2 ≈ 1.38. */
SK.PET_QUALITY = {
  names: ['Weak', 'Poor', 'Ordinary', 'Fine', 'Strong', 'Superior', 'Exceptional', 'Legendary'],
  mult: [-.12, -.06, 0, .03, .06, .09, .12, .15],
  odds: [.15, .25, .35, .15, .07, .025, .0045, .0005],   // sums to 1: Legendary one animal in 2,000, Exceptional one in about 220
  ordinary: 2,
};
SK.qualOk = q => Number.isSafeInteger(q) && q >= 0 && q < SK.PET_QUALITY.names.length;
SK.qualRoll = rng => { const o = SK.PET_QUALITY.odds; let r = rng(); for (let i = 0; i < o.length; i++) { if (r < o[i]) return i; r -= o[i]; } return SK.PET_QUALITY.ordinary; };
/* a kind that is another beast once tame (d.tamed: a dragon bites softer than a wild one, shared/dragons.js): its numbers as a pet.
   One object a kind, without `tamed`, so asking twice changes nothing */
const TAMED = new WeakMap();
SK.tamedOf = d => { if (!d || !d.tamed) return d; let t = TAMED.get(d); if (!t) { t = Object.assign({}, d, d.tamed); t.tamed = undefined; TAMED.set(d, t); } return t; };
SK.SOFTER = 'Those are its numbers once tame: a tame one fights softer than a wild one.';
/* the species as this grade's animal starts: attack, defence, blows and health scaled (d unchanged for Ordinary or no grade) */
SK.petBase = (d, q) => {
  d = SK.tamedOf(d); if (!d || !SK.qualOk(q) || q === SK.PET_QUALITY.ordinary) return d; const m = 1 + SK.PET_QUALITY.mult[q], dmg = d.dmg || [4, 7];
  return Object.assign({}, d, { atk: Math.round((d.atk || 40) * m * 10) / 10, def: Math.round((d.def || 30) * m * 10) / 10, dmg: [Math.max(1, Math.round(dmg[0] * m)), Math.max(1, Math.round(dmg[1] * m))], hp: Math.max(1, Math.round((d.hp || 30) * m)) });
};
/* a pet's most health: its grade's, plus the toughness it has learned */
SK.petMaxHp = (d, q, gr) => (SK.petBase(d, q) || {}).hp + ((gr && gr.h) || 0);
/* what Animal Lore says of the grade: "Superior (+9 % on its starting numbers)" */
SK.qualWords = q => { if (!SK.qualOk(q)) q = SK.PET_QUALITY.ordinary; const m = SK.PET_QUALITY.mult[q]; return SK.PET_QUALITY.names[q] + (m ? ' (' + (m > 0 ? '+' : '') + Math.round(m * 100) + ' % on its starting numbers)' : ''); };
/* may this kind be born to a grade: a tameable kind that is not a pack animal, a riding animal for sale or a boss */
SK.qualEligible = (type, d) => typeof SK.TAME_MIN[type] === 'number' && !(SK.PACK_BEASTS && SK.PACK_BEASTS[type]) && !(d && (d.boss || d.scout));
/* the most a species can gain on each line (bonded: the full limit, else half) */
SK.growCaps = (d, bonded) => { const G = SK.PET_GROW, k = G.cap * (bonded ? 1 : G.unbonded); d = d || {};
  return { a: Math.floor((d.atk || 40) * k * 10), d: Math.floor((d.def || 30) * k * 10), t: Math.floor(k * 1000), h: Math.floor((d.hp || 30) * k) }; };
/* a saved gr read back: whole numbers within the bonded limit, nothing for an empty or bad one (never a crash) */
SK.growClean = (raw, d) => {
  if (!raw || typeof raw !== 'object' || !d) return null; const cap = SK.growCaps(d, true), o = {}; let any = false;
  for (const k of SK.GROW_LINES) { const v = Math.floor(Number(raw[k])); if (Number.isFinite(v) && v > 0) { o[k] = Math.min(v, cap[k]); any = true; } }
  return any ? o : null;
};
/* the species as a grown pet fights: attack, defence, blows and health raised by what it has learned */
SK.petGrown = (d, gr) => {
  if (!d || !gr) return d; const m = 1 + (gr.t || 0) / 1000, dmg = d.dmg || [4, 7];
  return Object.assign({}, d, { atk: (d.atk || 40) + (gr.a || 0) / 10, def: (d.def || 30) + (gr.d || 0) / 10, dmg: [Math.round(dmg[0] * m), Math.round(dmg[1] * m)], hp: (d.hp || 30) + (gr.h || 0) });
};
/* is this foe worth learning from: a wild creature at least half as hard as the pet */
SK.growWorthy = (petD, foeD) => !!petD && !!foeD && (foeD.diff || 30) >= (petD.diff || 30) * SK.PET_GROW.worthy;
/* one chance to learn on `line`. pet: the live pet's state (gr, grAt: when each line last learned, bonded); d: its species; now: the
   world's seconds. Changes pet.gr / pet.grAt and returns what it gained (0: nothing) */
SK.growTry = (pet, d, line, now, rng) => {
  const G = SK.PET_GROW; if (!pet || !d || !G.step[line]) return 0;
  const at = pet.grAt || (pet.grAt = {}); if (at[line] !== undefined && now - at[line] < G.cd) return 0;
  const cap = SK.growCaps(d, !!pet.bonded)[line], cur = (pet.gr && pet.gr[line]) || 0; if (cur >= cap) return 0;
  const p = Math.max(G.floor, G.chance * (1 - cur / cap)) * (line === 'h' ? G.hpChance : 1);
  if (rng() >= p) return 0;
  const n = Math.min(G.step[line], cap - cur); at[line] = now; pet.gr = Object.assign({}, pet.gr, { [line]: cur + n }); return n;
};
/* what Animal Lore says of it (exact: tenths, else whole numbers) */
SK.growWords = (gr, d, bonded, exact) => {
  const g = gr || {}, cap = SK.growCaps(d, true), f = v => exact ? (v / 10).toFixed(1) : String(Math.round(v / 10));
  if (!SK.GROW_LINES.some(k => g[k] > 0)) return 'untrained';
  const have = SK.GROW_LINES.reduce((n, k) => n + (g[k] || 0) / Math.max(1, cap[k]), 0) / SK.GROW_LINES.length;
  return 'fighting +' + f(g.a || 0) + ', defence +' + f(g.d || 0) + ', tactics +' + f(g.t || 0) + '%, toughness +' + (g.h || 0)
    + ' (' + Math.round(have * 100) + '% of what it can learn' + (bonded ? '' : '; it learns no further than half until it bonds') + ')';
};
SK.GROW_LINE = (n, line) => cap1s(n) + ' grows more skilled at ' + SK.PET_GROW.names[line] + '.';
/* Stables (UOR-5a, docs/design/STABLES.md): the classic animal trainer. A stablemaster keeps tamed pets you leave with him and
   gives them back at any stable in the realm (stables share one ledger, as in the era). How many he keeps for you is the era's
   rule (RunUO pre-AoS GetMaxStabled): 2, 3 at Taming + Animal Lore + Veterinary 160, 4 at 200, 5 at 240, and one more for every
   ten points past 90 of each of the three skills at 100 or above. The fee is the era's 30 gold for a real week, paid when the pet
   goes in; a pet left longer costs 5 gold for each further real day, at most 150, paid when it comes out (Shardfall's addition:
   the era charged once). Fees come out of the bank first, then the backpack, as the era's trainer drew on the bank. A claimed pet
   comes out wonderfully happy (fed). Summons are never stabled. Pure: the game and the server pass the clock (real ms). */
SK.STABLE = { fee: 30, paidDays: 7, dayFee: 5, maxDue: 150, reach: 8, cap: 15, DAY: 86400000 };   // cap: past any reachable count (8 at three 100s); 5 pets + 15 stabled fit the pets column's 20 rows (characters_pets_array)
SK.stableMax = (taming, lore, vet) => {
  const s = taming + lore + vet; let m = s >= 240 ? 5 : s >= 200 ? 4 : s >= 160 ? 3 : 2;
  for (const v of [taming, lore, vet]) if (v >= 100) m += Math.floor((v - 90) / 10);
  return Math.min(SK.STABLE.cap, m);
};
SK.stableMaxOf = ch => SK.stableMax(SK.value(ch, 'animaltaming'), SK.value(ch, 'animallore'), SK.value(ch, 'veterinary'));
/* a dragon eats for three: its stall costs three times everyone else's, going in and by the day */
SK.STABLE_MULT = { moor_drake: 3, cinder_dragon: 3, rime_dragon: 3 };
SK.stableFee = type => SK.STABLE.fee * (SK.STABLE_MULT[type] || 1);
/* what a pet stabled at `since` owes when it is claimed at `now` (whole real days past the paid week) */
SK.stableDue = (since, now, type) => { const S = SK.STABLE, d = Math.floor(Math.max(0, now - since) / S.DAY) - S.paidDays; return d > 0 ? Math.min(S.maxDue, d * S.dayFee) * (SK.STABLE_MULT[type] || 1) : 0; };
SK.stableFunds = ch => SF.count(ch.bank, 'gold') + SF.count(ch.pack, 'gold');
/* take n gold, the bank first then the backpack; all or nothing. { ok, bank, pack } */
SK.stablePay = (ch, n) => {
  if (!(n > 0)) return { ok: true, bank: 0, pack: 0 };
  const b = Math.min(n, SF.count(ch.bank, 'gold')); if (b + SF.count(ch.pack, 'gold') < n) return { ok: false, bank: 0, pack: 0 };
  if (b) SF.removeQty(ch.bank, 'gold', b); if (n - b) SF.removeQty(ch.pack, 'gold', n - b);
  return { ok: true, bank: b, pack: n - b };
};
/* whether a pet may go in: null, or the stablemaster's refusal */
SK.stableRefusal = o => {
  if (!o.pet || o.summon) return 'I cannot stable that.';
  if (o.dead) return 'That creature is dead.';
  if (o.far) return 'Bring the animal closer, within ' + SK.STABLE.reach + ' m.';
  if (o.loaded) return 'You need to unload your pet.';
  if (o.stabled >= o.max) return 'You have too many pets in the stables!';
  const fee = SK.stableFee(o.type); if (o.funds < fee) return 'Thou dost not have the ' + fee + ' gold to stable this pet.';
  return null;
};
/* Pack animals (UOR-5b, docs/design/STABLES.md): a pack horse and a pack mule (the era's pack horse and pack llama under Shardfall's
   names), sold tame by any stablemaster for gold from the backpack, as the era's animal trainer sold them. Each follows like any pet
   and carries a pack of its own: wt is how much it carries in weight units (the era's 1,600 stones for the pack horse; the mule
   less, and cheaper). A pack animal that dies, goes wild or is let go drops its pack on the ground for anyone (full loot). A loaded
   one is not stabled ("You need to unload your pet."). The era's taming minimum for both is 11.1; they eat greens and bread. */
SK.PACK_BEASTS = { pack_horse: { price: 630, wt: 1600, n: 'pack horse' }, pack_mule: { price: 490, wt: 1200, n: 'pack mule' } };
SK.PACK_REACH = 2.5;   // m: loading or unloading the pack
for (const k in SK.PACK_BEASTS) { SK.TAME_MIN[k] = 11.1; SK.DIET[k] = 'veg'; }
SK.packKg = type => SK.PACK_BEASTS[type] ? SK.PACK_BEASTS[type].wt / SF.WU : 0;
SK.PACK_STACKS = 60;   // separate stacks one pack animal carries (also bounds the saved row online)
/* what a pack animal will not take (null: it may go in): coin and notes stay with you (online, gold is counted where characters
   keep it), as do a starter's things and the journal */
SK.packLoadRefusal = (it, items) => {
  if (!it || !SF.ITEMS[it.id]) return 'That cannot go in its pack.';
  if (it.id === 'gold' || it.id === 'bank_note') return 'Keep thy coin about thee: it will not carry gold.';
  if (!SF.ITEMS[it.id].trade || it.starter || it.id === 'journal') return 'That cannot go in its pack.';
  if (items && items.length >= SK.PACK_STACKS && !items.some(o => SF.canStack(o, it))) return 'Its pack holds no more.';
  return null;
};
/* a pack animal for sale here: null, or the stablemaster's refusal */
SK.packBuyRefusal = o => {
  const B = SK.PACK_BEASTS[o.type] || (SK.MOUNTS && SK.MOUNTS[o.type]);   // UOR-5c: the riding horse too
  if (!B) return 'I have no such animal.';
  if (SK.slotRefusal(o.pets, o.type)) return 'You have too many followers to take another animal.';   // o.pets: the control slots filled (SBX-14)
  if (o.gold < B.price) return 'Thou canst not afford a ' + B.n + '.';
  return null;
};
SK.STABLE_LINES = {
  inn: n => 'Very well, thy ' + n + ' is stabled. Thou mayst claim it back at any stable in the realm.',
  out: n => 'Here thy ' + n + ' is. It is well fed and rested.',
  none: 'But I have no animals stabled with me at the moment!',
  full: 'You have too many followers to claim that pet.',
  owe: g => 'Thou owest ' + g + ' gold for the keep of that pet, and hast not got it.',
  sold: n => 'Here is thy ' + n + '. Treat it well; it will carry what thou canst not.',
};
/* Pet deeds (owner 12-19, "mamy deed na horse?"; docs/design/PET_DEEDS.md): the era's way to sell a pet as an item. A stablemaster
   writes a deed for a pet you keep in his stable (its keep paid up to the day); the pet leaves the stable and lives in the deed: a
   plain item you may carry, bank, trade, put on a player vendor or give away. Whoever brings the deed to any stablemaster takes the
   animal out of it, as if claiming it from the stable (a free follower place; it comes out fed and following). What travels in the
   deed: its kind, health, rare coat, quality grade and what it has learned (SK.PET_GROW). Its bond never does: a pet that changes hands
   bonds again (as the trade window). No merchant buys a deed (nosell); it weighs as a house deed. */
SF.ITEMS.pet_deed = { id: 'pet_deed', n: 'Pet deed', kg: .1, cat: 'deed', icon: 'vendor_contract', trade: true, nosell: true };
SK.PET_DEED_LINES = {
  made: n => 'Here is the deed for thy ' + n + '. Whoever brings it to any stable in the realm may claim the animal.',
  out: n => 'Here is the ' + n + ' this deed names. It is well fed and rested.',
  bad: 'This deed names no animal I can find.',
  room: 'Thy pack has no room for the deed.',
  none: SK.STABLE_LINES.none,
};
/* the pet a deed holds, read back and checked: { type, hp, n, hue?, q?, gr? } or null (known: a kind the stables keep) */
SK.petDeedPet = (it, known) => {
  const p = it && it.id === 'pet_deed' && it.pet; if (!p || typeof p !== 'object' || typeof p.type !== 'string' || !/^[a-z_]{1,32}$/.test(p.type) || typeof SK.TAME_MIN[p.type] !== 'number' || (known && !known(p.type))) return null;
  const hp = Math.floor(Number(p.hp)); if (!(hp >= 1 && hp <= 100000)) return null;
  const n = typeof p.n === 'string' && /^[A-Za-z' -]{1,48}$/.test(p.n) ? p.n : null; if (!n) return null;
  return { type: p.type, hp, n, ...(typeof p.hue === 'string' ? { hue: p.hue } : {}), ...(Number.isSafeInteger(p.coat) ? { coat: p.coat } : {}), ...(Number.isSafeInteger(p.q) ? { q: p.q } : {}), ...(p.gr && typeof p.gr === 'object' ? { gr: p.gr } : {}) };
};
/* a new deed for a stabled row (n: what it is called, "gilded horse"): the row's kind, health, coat, grade and training, never its bond */
SK.petDeedItem = (r, n) => SF.newItem('pet_deed', 1, { pet: { type: r.type, hp: Math.max(1, Math.floor(r.hp)), n: String(n).replace(/[^A-Za-z' -]/g, '').slice(0, 48) || 'animal', ...(r.hue ? { hue: r.hue } : {}), ...(Number.isSafeInteger(r.coat) ? { coat: r.coat } : {}), ...(Number.isSafeInteger(r.q) ? { q: r.q } : {}), ...(r.gr ? { gr: Object.assign({}, r.gr) } : {}) } });
{ const base = SF.itemName; SF.itemName = it => { if (!it || it.id !== 'pet_deed') return base(it); const p = SK.petDeedPet(it); return 'Pet deed · ' + (p ? p.n + (SK.qualOk(p.q) ? ' (' + SK.PET_QUALITY.names[p.q] + ')' : '') : 'spoilt'); }; }
/* what a pet deed tells whoever reads it (owner 12-19: "jak sprawdzisz deed … powinien powiedziec jakie ma staty i skille"): its grade,
   its numbers as it would come out (grade and training) and what it has learned. d: its species. [label, value] pairs. */
SK.petDeedLines = (it, d) => {
  const p = SK.petDeedPet(it); if (!p || !d) return [['Pet deed', 'spoilt']];
  const q = SK.qualOk(p.q) ? p.q : SK.PET_QUALITY.ordinary, b = SK.petBase(d, q), gr = SK.growClean(p.gr, b), g = SK.petGrown(b, gr), dmg = g.dmg || [4, 7];
  return [['Animal', p.n], ['Grade', SK.qualWords(q)], ['Health', Math.min(p.hp, SK.petMaxHp(d, q, gr)) + ' / ' + SK.petMaxHp(d, q, gr)], ['Fighting', String(Math.round((g.atk || 40) * 10) / 10)], ['Defence', String(Math.round((g.def || 30) * 10) / 10)],
    ['Blows', dmg[0] + '–' + dmg[1]], ['Armour', String(d.armor || 0)], ['Trained', SK.growWords(gr, b, true, true).replace(/ \(.*$/, '')], ['Bond', 'none: it bonds with its new owner']];
};
/* Mounts (UOR-5c, docs/design/MOUNTS.md): riding a horse, the era's way, under Shardfall's own names. A tamed horse of yours within
   RIDE.reach: tap it and press Ride (or R). While you ride, the horse is out of the world and goes where you go (stairs, recall,
   gates); it still counts as a follower. A mounted walk is a foot run (RIDE.walk = SF.SPRINT / SF.WALK), a gallop is RIDE.sprint
   times a foot run's pace and costs RIDE.drain of a foot run's stamina; the pace still goes through SF.MOVE_SCALE
   (shared/movement.js ctxFor), never per actor. You are thrown (Shardfall's choice for "dismount on heavy hits") by a single
   blow of at least RIDE.heavy of your maximum hits, with chance RIDE.throw; you dismount when you die (the horse waits by your
   body, told to stay) and never ride a ship's deck. Casting from the saddle is allowed, as in the era. The lance's mounted bonus
   (src/rules.js innate `mounted`) applies while riding. Every stablemaster sells a riding horse, tame, for its price from the
   backpack (SK.MOUNTS), as the era's animal trainer did. */
SK.MOUNTS = { horse: { price: 550, n: 'riding horse' } };
SK.TAME_MIN.horse = 29.1; SK.DIET.horse = 'veg';   // the horse's official minimum (uo.com; offline src/bestiary2.js sets the same from its catalogue row), here too so the server knows it: a horse online is tamed, ridden and saved like any pet
SK.RIDE = { reach: 2, walk: SF.SPRINT / SF.WALK, sprint: 1.45, drain: .5, heavy: .25, throw: .35 };
SK.rideable = type => !!SK.MOUNTS[type];
/* mounting: null, or the reason it is refused (in this order) */
SK.rideRefusal = o => {
  if (o.ghost) return 'Ghosts cannot ride.';
  if (o.mounted) return 'You are already riding.';
  if (!o.pet) return 'Tap one of your horses first.';
  if (!SK.rideable(o.type)) return 'You cannot ride that.';
  if (o.dead) return 'That creature is dead.';
  if (o.ship) return 'There is no room to ride on a ship.';
  if (o.far) return 'Walk up to your horse, within ' + SK.RIDE.reach + ' m.';
  return null;
};
/* a blow that throws a rider: at least RIDE.heavy of the rider's max hits in one blow, then the roll */
SK.rideThrown = (dmg, maxHp, roll) => dmg > 0 && dmg >= maxHp * SK.RIDE.heavy && roll < SK.RIDE.throw;
/* a horse for sale here (the stablemaster's panel and counter): the pack animals and the riding horse */
SK.beastForSale = type => SK.PACK_BEASTS[type] || SK.MOUNTS[type] || null;
SK.RIDE_LINES = {
  up: n => 'You mount your ' + n + '.',
  down: 'You dismount.',
  thrown: 'The blow knocks you from your mount!',
  died: 'Your horse shies away from your body and waits.',
  theirs: who => 'That horse belongs to ' + (who || 'someone else') + '. Only its owner can ride it, until they give it to you through Trade.',
  yours: 'The horse is yours to ride: stand beside it and double-tap it, or select it and press Ride.',
  board: 'Dismount before you board a ship.',
  sold: 'Here is thy riding horse. Tap it and press Ride; thou shalt cover twice the ground.',
};
/* Veterinary: bandages on pets heal like First Aid with Veterinary and Animal Lore; poison is cured from 60 / 60 (real). No pet
   resurrection by bandage in this era. */
SK.vetRange = (vet, lore) => SF.healRange(vet, lore);
SK.vetChance = vet => clamp(0, 1, (vet + 10) / 100);
SK.vetCureChance = (vet, lore) => vet < 60 || lore < 60 ? 0 : clamp(0, 1, .80 + (Math.min(vet, lore) - 60) / 200);
/* the bard: every song is a Musicianship check (0–120), then the bardic skill against the creature's difficulty (±25).
   Range 8 + skill/15 classic tiles (Shardfall: ×1.5 m). Peacemaking is the Second Age area song (targeted peace came later). */
SK.BARD = { musicWin: [0, 120], range: s => (8 + s / 15) * 1.5, peaceFor: s => 6 + s / 10, enticeFor: 20, provokeFor: 30, delay: 10, failDelay: 5,
  /* Discordance (SBX-15, after the era: the later skill that took Enticement's place, played here as Enticement's second song): one
     creature's attack, defence, armour and blows fall by discordPct of themselves for discordFor seconds. Bosses can be discorded. */
  discordFor: s => 10 + s / 10, discordPct: s => clamp(.04, .28, .04 + s * .0024) };
/* a creature's numbers under Discordance (d: its species row; ar: its armour rating): attack, defence, armour and damage range */
SK.discordStats = (d, pct, ar) => { const k = 1 - pct, dm = d.dmg || [4, 7];
  return { atk: Math.round((d.atk || 40) * k), def: Math.round((d.def || 30) * k), ar: Math.round(ar * k), dmg: [Math.max(1, Math.round(dm[0] * k)), Math.max(1, Math.round(dm[1] * k))] }; };
SK.bardWindow = diff => [diff - 25, diff + 25];
/* Stealing (RunUO pre-AoS): weight up to 10 stones; check window from weight ×10 − 22.5 to +27.5; independently, a thief with
   skill s is noticed with chance (150 − s) / 150. A stack yields up to skill/10 ÷ unit weight. Weights: Shardfall weight units. */
SK.STEAL = { maxStones: 10, range: 1.5, delay: 10 };
SK.stealWindow = stones => { const w = Math.ceil(stones) * 10; return [w - 22.5, w + 27.5]; };
SK.caughtChance = s => clamp(0, 1, (150 - s) / 150);
/* Poisoning: the potion's strength sets the window (lesser 0–60, regular 30–70, greater 50–90, deadly 80–120); a bladed or
   piercing weapon takes 18 / 16 / 14 / 12 charges; food holds it until eaten. The potion is used either way. */
SK.POISON_WIN = { 1: [0, 60], 2: [30, 70], 3: [50, 90], 4: [80, 120] };
SK.poisonCharges = lvl => 20 - 2 * lvl;
/* Lockpicking (RunUO lock levels): a lock of difficulty d teaches from d − 10 to d + 40. Remove Trap: a trap of power p teaches from p
   to p + 30 and needs 50 real Lockpicking and 50 real Detecting Hidden. */
SK.lockWindow = d => [d - 10, d + 40];
SK.trapWindow = p => [p, p + 30];
/* Evaluating Intelligence and Animal Lore: what the skill lets you read. Coarse words sharpen into numbers with skill. */
SK.INT_WORDS = ['slightly less intelligent than a rock', 'fairly stupid', 'not the brightest', 'about average', 'moderately intelligent', 'very intelligent', 'extraordinarily intelligent', 'like a formidable intellect', 'like a definite genius', 'superhumanly intelligent'];
SK.intWord = v => SK.INT_WORDS[Math.min(SK.INT_WORDS.length - 1, Math.floor(clamp(0, 99.9, v) / 10))];
SK.readExact = s => s >= 76;   // classic: exact figures show from about 76

/* ================= supporting content: items and recipes that give every skill a road to 100.0 =================
   Recipes keep the existing crafting rules (SF.craftPlan): difficulty, success, failure loss, quality. New items use existing
   materials (wood, metal, hides, reagents, fish, meat). Item and recipe ids are new; no existing id changes meaning. */
const ITEM = (id, o) => { SF.ITEMS[id] = Object.assign({ id, trade: true }, o); };
const PRICE = o => Object.assign(SF.PRICES, o);
// alchemy: four strengths of poison (the old Mire venom vial is the regular one) and a greater healing draught
SF.ITEMS.venom.n = 'Poison potion'; SF.ITEMS.venom.poisonLvl = 2;
ITEM('poison_lesser', { n: 'Lesser poison potion', kg: .2, stack: 1, cat: 'potion', poisonLvl: 1 });
ITEM('poison_greater', { n: 'Greater poison potion', kg: .2, stack: 1, cat: 'potion', poisonLvl: 3 });
ITEM('poison_deadly', { n: 'Deadly poison potion', kg: .2, stack: 1, cat: 'potion', poisonLvl: 4 });
ITEM('greater_draught', { n: 'Greater healing draught', kg: .3, stack: 1, cat: 'potion', use: 'consume' });
SF.CONSUMABLES.greater_draught = { n: 'Greater healing draught', heal: 40, cd: 16, fam: 'heal' };
// cooking: meals from fish, meat and marshroot
ITEM('fishstew', { n: 'Fish stew', kg: .5, stack: 1, cat: 'food', use: 'eat' });
ITEM('meatpie', { n: 'Marsh pie', kg: .5, stack: 1, cat: 'food', use: 'eat' });
ITEM('feast', { n: 'Saltmarsh feast', kg: 1.2, stack: 1, cat: 'food', use: 'eat' });
// tinkering: practice boxes for Lockpicking and Remove Trap, instruments of the trade, and tools for the new skills
ITEM('lockbox', { n: 'Tinker\'s lockbox', kg: 3, cat: 'tool', lockable: true });
ITEM('trapbox', { n: 'Trapped practice box', kg: 3, cat: 'tool', trappable: true });
ITEM('key', { n: 'Key', kg: .1, cat: 'tool' });   // shared/locks.js: { keyId, lbl }; never stacks (each opens its own lock)
{ const keyless = SF.itemName; SF.itemName = it => it.id === 'key' ? (it.lbl ? it.lbl.charAt(0).toUpperCase() + it.lbl.slice(1) + ' key' : 'Key') : keyless(it); }
// CRAFT-08: tinker's components. One item id each, the metal rides on the stack (like rivets and hinges).
ITEM('gear', { n: 'Gear', base: 'gear', kg: .2, stack: 1, cat: 'fitting', matItem: 'metal', trade: true });
ITEM('spring', { n: 'Spring', base: 'spring', kg: .1, stack: 1, cat: 'fitting', matItem: 'metal', trade: true });
ITEM('sextant', { n: 'Sextant', kg: 1, stack: 1, cat: 'tool' });
ITEM('spyglass', { n: 'Spyglass', kg: 1, stack: 1, cat: 'tool' });
ITEM('clockwork', { n: 'Clockwork movement', kg: 1.5, stack: 1, cat: 'tool' });
ITEM('mappen', { n: 'Mapmaker\'s pen', kg: .1, cat: 'tool', tool: 'cartography' });
ITEM('scribepen', { n: 'Scribe\'s pen', kg: .1, cat: 'tool', tool: 'inscription' });
// carpentry: the shepherd's crook (Herding)
ITEM('crook', { n: 'Shepherd\'s crook', kg: 2, cat: 'tool', tool: 'herding', slot: 'weapon', wpn: 'crook', icon: 'spear' });   // V1.1: also a Mace Fighting weapon (SF.WEAPONS.crook)
// cartography and inscription stock, camping supplies
ITEM('blankmap', { n: 'Blank map', kg: .05, stack: 1, cat: 'scroll' });
ITEM('map_local', { n: 'Local map', kg: .05, stack: 1, cat: 'scroll' });
ITEM('map_city', { n: 'City map', kg: .05, stack: 1, cat: 'scroll' });
ITEM('map_sea', { n: 'Sea chart', kg: .05, stack: 1, cat: 'scroll' });
ITEM('map_world', { n: 'World map', kg: .05, stack: 1, cat: 'scroll' });
ITEM('blankscroll', { n: 'Blank scroll', kg: .05, stack: 1, cat: 'scroll' });
ITEM('kindling', { n: 'Kindling', kg: .5, stack: 1, cat: 'timber' });
ITEM('bedroll', { n: 'Bedroll', kg: 2, cat: 'tool' });
PRICE({ gear: 2, spring: 3, poison_lesser: 12, poison_greater: 45, poison_deadly: 90, greater_draught: 60, fishstew: 12, meatpie: 18, feast: 45, lockbox: 40, key: 2, trapbox: 45, sextant: 70, spyglass: 90, clockwork: 140,
  mappen: 10, scribepen: 10, crook: 15, blankmap: 4, map_local: 18, map_city: 35, map_sea: 60, map_world: 110, blankscroll: 3, kindling: 2, bedroll: 25 });
const RX = o => SF.RECIPES.push(o);
RX({ id: 'poison_lesser', out: 'poison_lesser', qty: 1, skill: 'alchemy', min: 0, diff: 15, station: 'still', inputs: { blacksalt: 1, vial: 1 } });
SF.RECIPE.venom && Object.assign(SF.RECIPES.find(r => r.id === 'venom'), { name: 'Poison potion', min: 15, diff: 35 });
RX({ id: 'poison_greater', out: 'poison_greater', qty: 1, skill: 'alchemy', min: 55, diff: 70, station: 'still', inputs: { blacksalt: 2, marshroot: 1, vial: 1 } });
RX({ id: 'poison_deadly', out: 'poison_deadly', qty: 1, skill: 'alchemy', min: 90, diff: 100, station: 'still', inputs: { blacksalt: 3, nightshade: 2, vial: 1 } });
RX({ id: 'greater_draught', out: 'greater_draught', qty: 1, skill: 'alchemy', min: 55, diff: 75, station: 'still', inputs: { shelldust: 2, marshroot: 2, ginseng: 1, vial: 1 } });
RX({ id: 'fishstew', out: 'fishstew', qty: 1, skill: 'cooking', min: 25, diff: 45, station: 'fire', inputs: { fish: 2, marshroot: 1 } });
RX({ id: 'meatpie', out: 'meatpie', qty: 1, skill: 'cooking', min: 45, diff: 65, station: 'fire', inputs: { meat: 2, marshroot: 1, travelloaf: 1 } });
RX({ id: 'feast', out: 'feast', qty: 1, skill: 'cooking', min: 70, diff: 88, station: 'fire', inputs: { meat: 2, fish: 2, softcheese: 1, travelloaf: 1 } });
RX({ id: 'bolts', name: 'Bolts', out: 'bolt', qty: 20, skill: 'bowcraft', min: 0, diff: 20, station: 'bench', tool: 'knife', inputs: { pine: 1, ironshard: 1 } });
RX({ id: 'crossbow', name: 'Crossbow', out: 'crossbow', qty: 1, skill: 'bowcraft', min: 60, station: 'bench', tool: 'knife', prim: 'wood', defMat: 'pine', diff: 75, lines: [{ form: 'log', qty: 7 }, { item: 'sinew', qty: 2 }] });
RX({ id: 'heavycrossbow', name: 'Heavy crossbow', out: 'heavycrossbow', qty: 1, skill: 'bowcraft', min: 80, station: 'bench', tool: 'knife', prim: 'wood', defMat: 'pine', diff: 92, lines: [{ form: 'log', qty: 10 }, { item: 'sinew', qty: 3 }] });
RX({ id: 'lockbox', name: 'Tinker\'s lockbox', out: 'lockbox', qty: 1, skill: 'tinkering', min: 20, diff: 45, station: 'bench', tool: 'tongs', inputs: { ironbar: 2, pine: 2 } });
RX({ id: 'trapbox', name: 'Trapped practice box', out: 'trapbox', qty: 1, skill: 'tinkering', min: 30, diff: 55, station: 'bench', tool: 'tongs', inputs: { ironbar: 2, pine: 2, ironshard: 3 } });
RX({ id: 'mappen', name: 'Mapmaker\'s pen', out: 'mappen', qty: 1, skill: 'tinkering', min: 0, diff: 20, station: 'bench', tool: 'tongs', inputs: { ironshard: 2 } });
RX({ id: 'scribepen', name: 'Scribe\'s pen', out: 'scribepen', qty: 1, skill: 'tinkering', min: 0, diff: 20, station: 'bench', tool: 'tongs', inputs: { ironshard: 2 } });
RX({ id: 'sextant', name: 'Sextant', out: 'sextant', qty: 1, skill: 'tinkering', min: 50, diff: 70, station: 'bench', tool: 'tongs', inputs: { ironbar: 2, gear: 2, ironshard: 2 } });
RX({ id: 'spyglass', name: 'Spyglass', out: 'spyglass', qty: 1, skill: 'tinkering', min: 65, diff: 82, station: 'bench', tool: 'tongs', inputs: { ironbar: 2, gear: 3, spring: 1, ironshard: 2 } });
RX({ id: 'clockwork', name: 'Clockwork movement', out: 'clockwork', qty: 1, skill: 'tinkering', min: 80, diff: 95, station: 'bench', tool: 'tongs', inputs: { ironbar: 2, gear: 6, spring: 4, ironshard: 2 } });
/* CRAFT-04 (docs/design/CRAFTING_TOOL_SYSTEM.md section 3): the six work tools are player-made. Metal tools take any metal for the
   head (the handle is plain pine), the rod any wood; the material only sets maximum uses and weight (SF.TOOL_DEF, SF.toolMaxFor). */
RX({ id: 'tool_pickaxe', name: 'Pickaxe', out: 'pickaxe', qty: 1, skill: 'tinkering', min: 20, diff: 40, station: 'bench', tool: 'tongs', cat: 'Tools', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }, { item: 'pine', qty: 1 }] });
RX({ id: 'tool_hatchet', name: 'Hatchet', out: 'hatchet', qty: 1, skill: 'tinkering', min: 20, diff: 40, station: 'bench', tool: 'tongs', cat: 'Tools', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }, { item: 'pine', qty: 1 }] });
RX({ id: 'tool_tongs', name: 'Smith tongs', out: 'tongs', qty: 1, skill: 'tinkering', min: 30, diff: 50, station: 'bench', tool: 'tongs', cat: 'Tools', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }] });
RX({ id: 'tool_knife', name: 'Skinning knife', out: 'knife', qty: 1, skill: 'tinkering', min: 10, diff: 30, station: 'bench', tool: 'tongs', cat: 'Tools', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }, { item: 'strap', qty: 1 }] });
RX({ id: 'tool_sewkit', name: 'Sewing kit', out: 'sewkit', qty: 1, skill: 'tailoring', min: 10, diff: 25, station: 'bench', tool: 'sewkit', cat: 'Tools', inputs: { ironshard: 2, cloth: 2 } });
RX({ id: 'tool_rod', name: 'Fishing rod', out: 'rod', qty: 1, skill: 'bowcraft', min: 15, diff: 35, station: 'bench', tool: 'knife', cat: 'Tools', prim: 'wood', defMat: 'pine', lines: [{ form: 'log', qty: 3 }, { item: 'sinew', qty: 1 }] });
RX({ id: 'crook', name: 'Shepherd\'s crook', out: 'crook', qty: 1, skill: 'carpentry', min: 0, diff: 20, station: 'bench', tool: 'knife', inputs: { pine: 3 } });
// the shortbow becomes a wood-primary recipe like the crossbows, so rarer woods make harder, better bows
{ const sb = SF.RECIPES.find(r => r.id === 'shortbow'); Object.assign(sb, { name: 'Bow', prim: 'wood', defMat: 'pine', lines: [{ form: 'log', qty: 4 }, { item: 'sinew', qty: 1 }] }); delete sb.inputs; }
/* CRAFT-10 (docs/design/CRAFTING_BOWCRAFT.md): fletching becomes a chain. A log of any wood is cut into a bundle of forty shafts; a bundle,
   ten feathers (each split into the vanes of four arrows) and an iron shard for the heads make 40 arrows or bolts. Feathers come from
   carving harpies, and fletchers keep them on the shelf as the safety net for crafters who never fight. The bundle takes no material (any
   log does; the wood gate still applies, so pine is the sensible log) and is a commodity: an exceptional bundle is prestige only, never a
   better arrow. Ammunition stays prestige only when exceptional (SF.QPROFILE consumable_combat). Shafts come in bundles because a price
   is whole gold: one shaft at a gold would make an arrow cost two. At GM forty arrows cost under twenty gold of inputs, so no shop buys
   them back (src/pricing.js coinFloor) and the list price stays 1. Icons are stand-ins until the owner's art. */
SF.FLETCH = { OUT: 40, BUNDLES: 1, FEATHERS: 10, HEADS: 1 };
ITEM('shaft', { n: 'Bundle of shafts', kg: .4, stack: 1, cat: 'timber', icon: 'kindling', qp: 'commodity' });
ITEM('feather', { n: 'Feather', kg: .01, stack: 1, cat: 'hide', icon: 'scribepen' });
PRICE({ shaft: 3, feather: 1 });
RX({ id: 'shafts', name: 'Bundle of shafts', out: 'shaft', qty: 1, skill: 'bowcraft', min: 0, diff: 10, station: 'bench', tool: 'knife', cat: 'Fletching', prim: 'wood', defMat: 'pine', lines: [{ form: 'log', qty: 1 }] });
for (const id of ['arrows', 'bolts']) { const r = SF.RECIPES.find(x => x.id === id); Object.assign(r, { name: id === 'arrows' ? 'Arrows' : 'Bolts', cat: 'Fletching', qty: SF.FLETCH.OUT, inputs: { shaft: SF.FLETCH.BUNDLES, feather: SF.FLETCH.FEATHERS, ironshard: SF.FLETCH.HEADS } }); }
/* CRAFT-08 (docs/design/CRAFTING_TINKERING.md): the industrial backbone. Gears and springs (any metal) and a tinker's own hinges feed the
   instruments; the top of the skill (spyglass, clockwork) no longer needs loot-only bell-bronze shards, so Tinkering trains to 100 on ordinary iron. */
RX({ id: 'tink_gear', name: 'Gears', out: 'gear', qty: 4, skill: 'tinkering', min: 20, diff: 45, station: 'bench', tool: 'tongs', cat: 'Components', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }] });
RX({ id: 'tink_spring', name: 'Springs', out: 'spring', qty: 4, skill: 'tinkering', min: 35, diff: 60, station: 'bench', tool: 'tongs', cat: 'Components', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }] });
RX({ id: 'tink_hinges', name: 'Hinges', out: 'hinge', qty: 4, skill: 'tinkering', min: 10, diff: 35, station: 'bench', tool: 'tongs', cat: 'Components', prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 1 }] });
SF.reindexRecipes();

/* ================= Phase D: the ten skills the Second Age had and Shardfall lacked ================= */
/* Arms Lore: condition, quality and how hard a weapon hits or how well armor protects; exact figures from about 76 */
SK.CONDITION_WORDS = ['is in danger of falling apart', 'is badly damaged', 'is fairly worn', 'has some wear', 'is in good shape', 'is in full repair'];
SK.conditionWord = (cond, max) => SK.CONDITION_WORDS[Math.min(5, Math.floor(clamp(0, 1, (cond === undefined ? 1 : cond / (max || 100))) * 5.999))];
SK.DMG_WORDS = ['does almost no damage', 'does very little damage', 'does little damage', 'does fair damage', 'does considerable damage', 'is a very dangerous weapon', 'is an extremely deadly weapon'];
SK.AR_WORDS = ['offers no defense', 'offers little defense', 'offers fair defense', 'offers good defense', 'offers great defense', 'offers superb defense', 'offers excellent defense'];
SK.dmgWord = avg => SK.DMG_WORDS[Math.min(6, Math.floor(avg / 6))];
SK.arWord = ar => SK.AR_WORDS[Math.min(6, Math.floor(ar / 6))];
/* Begging: once in a while per person; skill decides the coins (from what they actually carry) */
SK.BEG = { range: 2.5, perPerson: 600, delay: 10 };
SK.begAmount = (s, purse, rng) => Math.min(purse, 1 + Math.floor(s / 10) + Math.floor(rng() * 3));
/* Camping: kindling lights a campfire (a cooking fire for two minutes); after 30 s beside it the camp is secure, and a bedroll
   lets you make camp: the game saves there and you wake there. No travel. */
SK.CAMP = { life: 120, secureAfter: 30, range: 4, kindlingRange: 2 };
/* Cartography: four map grades from blank maps; treasure maps of five levels to decode (RunUO pre-AoS minimums −3 / 41 / 51 / 61 / 70,
   each teaching 60 points past its minimum); digging is a Mining check by level; the chest is locked and trapped. */
SK.TMAP_MIN = [null, -3, 41, 51, 61, 70];
SK.tmapWindow = lvl => [SK.TMAP_MIN[lvl], SK.TMAP_MIN[lvl] + 60];
SK.digWindow = lvl => { const m = (lvl - 1) * 15; return [m, m + 50]; };
SK.TMAP_GUARDS = [null, ['skeleton'], ['skeleton', 'skeleton'], ['orc', 'skeleton', 'skeleton'], ['troll', 'orc', 'skeleton'], ['earth_elemental', 'troll', 'skeleton']];
SK.TMAP_GOLD = [null, [150, 300], [300, 600], [500, 900], [800, 1400], [1200, 2000]];
/* Forensic Evaluation: the body's killer from 50, the time always; a forced lock names who picked it */
/* Herding: an animal, then a destination; the creature's difficulty sets the window */
SK.HERD = { range: 8, dest: 12, walk: 25 };
SK.herdWindow = d => [d - 25, d + 25];
/* Inscription: a spell in your book, a blank scroll, its reagents and its mana; the circle sets the difficulty */
SK.inscDiff = circle => circle * 12.5 - 5;
SK.inscMin = circle => Math.max(0, (circle - 2) * 12.5);
/* Spirit Speak: for a minute and more you understand the dead */
SK.spiritFor = s => 60 + s;
/* magic loot (Item Identification reveals it; it works either way). Weapons: damage +1/+3/+5/+7/+9 (honed … doomwrought; names and the rest of the magic loot in src/equipment.js SF.MAGIC_LOOT) or accuracy
   +5 … +25 skill; armor: +1 … +5 AR on the piece (Shardfall scale for region armor). Unidentified until identified. */
SK.MAGIC_DMG = SF.MAGIC_DMG;
SK.rollMagic = (id, lvlMax, rng) => {
  const d = SF.ITEMS[id]; if (!d) return null; const l = 1 + Math.floor(rng() * Math.max(1, lvlMax));
  if (d.wpn) return { k: rng() < .6 ? 'dmg' : 'acc', l: Math.min(5, l) };
  if (d.slot && d.slot !== 'weapon' && d.cat !== 'jewelry') return { k: 'def', l: Math.min(5, l) };
  return null;
};
SK.magicDmg = it => it && it.magic && it.magic.k === 'dmg' ? SK.MAGIC_DMG[it.magic.l] || 0 : 0;
SK.magicAcc = it => it && it.magic && it.magic.k === 'acc' ? it.magic.l * 5 : 0;
SK.magicDef = it => it && it.magic && it.magic.k === 'def' ? it.magic.l : 0;
/* inscription recipes: one per Magery spell, built once the spellbook data is loaded (src/magery.js) */
SK.addInscription = () => {
  const MG = SF.MAGERY; if (!MG || SF.RECIPE.insc_magery_01 || SF.RECIPES.some(r => r.insc)) return;
  for (const sp of MG.SPELLS) { if (sp.legacy || !sp.circle) continue; const inputs = { blankscroll: 1 }; for (const r of sp.regs || []) inputs[r] = (inputs[r] || 0) + 1;
    SF.RECIPES.push({ id: 'insc_' + sp.id.replace('.', '_'), name: 'Scroll: ' + sp.n, out: sp.scroll, qty: 1, skill: 'inscription', min: SK.inscMin(sp.circle), diff: SK.inscDiff(sp.circle), station: 'any', tool: 'scribepen', cat: 'Circle ' + sp.circle, insc: sp.id, inputs }); }
  if (SF.RECIPES_TOME && !SF.RECIPE.insc_rune_tome) SF.RECIPES.push(Object.assign({}, SF.RECIPES_TOME));   // UOR-1b: the rune tome (src/magery.js)
  SF.reindexRecipes();
  if (SF.applyRefPrices) SF.applyRefPrices();   // CRAFT-16a: the scrolls' reference prices and buy-back caps (src/pricing.js)
};
/* cartography recipes */
SF.RECIPES.push(
  { id: 'map_local', name: 'Local map', out: 'map_local', qty: 1, skill: 'cartography', min: 0, diff: 20, station: 'any', tool: 'mappen', cat: 'Maps', inputs: { blankmap: 1 } },
  { id: 'map_city', name: 'City map', out: 'map_city', qty: 1, skill: 'cartography', min: 20, diff: 45, station: 'any', tool: 'mappen', cat: 'Maps', inputs: { blankmap: 1 } },
  { id: 'map_sea', name: 'Sea chart', out: 'map_sea', qty: 1, skill: 'cartography', min: 35, diff: 60, station: 'any', tool: 'mappen', cat: 'Maps', inputs: { blankmap: 1 } },
  { id: 'map_world', name: 'World map', out: 'map_world', qty: 1, skill: 'cartography', min: 50, diff: 75, station: 'any', tool: 'mappen', cat: 'Maps', inputs: { blankmap: 2 } });
SF.ITEMS.tmap = { id: 'tmap', n: 'Tattered treasure map', kg: .05, cat: 'scroll', trade: true }; SF.PRICES.tmap = 30;
/* UOR-6d deep-sea fishing (shared/deepsea.js SF_DEEPSEA): the fish of deep water, the crownscale (a prize for fishmongers), the bottled
   letter that points to a wreck (sosnote { level, seed, tx, ty }), and a sea steak grilled from any of the three deep-sea fish */
ITEM('seacod', { n: 'Grey sea cod', kg: 1.2, stack: 1, cat: 'food', icon: 'fish' });
ITEM('silverjack', { n: 'Silverjack', kg: 1, stack: 1, cat: 'food', icon: 'fish' });
ITEM('blackeel', { n: 'Blackwater eel', kg: .9, stack: 1, cat: 'food', icon: 'fish' });
ITEM('crownscale', { n: 'Crownscale', kg: 6, cat: 'food', icon: 'fish' });
ITEM('seasteak', { n: 'Grilled sea steak', kg: .4, stack: 1, cat: 'food', use: 'eat', icon: 'cookedfish' });
ITEM('sosnote', { n: 'Bottled letter', kg: .1, cat: 'scroll', icon: 'tmap' });
Object.assign(SF.PRICES, { seacod: 8, silverjack: 12, blackeel: 14, crownscale: 150, seasteak: 16, sosnote: 40 });
for (const f of ['seacod', 'silverjack', 'blackeel']) RX({ id: 'seasteak_' + f, name: 'Grilled sea steak', out: 'seasteak', qty: 2, skill: 'cooking', min: 20, diff: 40, station: 'fire', inputs: { [f]: 1 } });
SF.reindexRecipes();

/* ================= every skill's road from 0 to 100.0 in this build (checked by tests/skills-mech.test.js) =================
   Each entry lists difficulty windows the game really offers (from its recipes, creatures and objects). A road exists when, from
   the trainer's 33.0 (or 0), some window still teaches at every value up to 99.9. CREATURE_DIFF mirrors MON[*].diff in src/game.js
   (a browser test checks they agree). */
SK.CREATURE_DIFF = { rat: 15, hare: 15, boar: 40, hound: 60, deer: 30, wreckcrab: 30, snapper: 50, spider: 55, smuggler: 55, wisp: 60, skeleton: 55, sentinel: 75, captain: 85, bellkeeper: 95, slime: 30, dire_wolf: 65, giant_spider: 65, orc: 60, lizardman: 60, harpy: 60, gargoyle: 72, troll: 78, ettin: 80, earth_elemental: 82, bear: 68, lich_lord: 95 };
SK.routes = () => {
  const R = {}, add = (k, w, why) => (R[k] = R[k] || []).push([w[0], w[1], why]);
  const open = (k, why, top) => add(k, [0, top || 100], why);
  const diffs = Object.entries(SK.CREATURE_DIFF);
  // combat: hit chance (atk + 50) / (2 (def + 50)) stays under 1 against defenders of 50+ at any skill up to 100
  for (const k of ['swordsmanship', 'macefighting', 'fencing', 'archery', 'wrestling']) add(k, [0, 150], 'swings at a creature of defence 50 or more');
  open('tactics', 'every hit'); open('anatomy', 'every hit, and studying a target'); add('parrying', [0, 1000], 'blocking with a shield (chance never reaches 100%)');
  add('healing', [0, 120], 'every treatment'); open('itemidentification', 'identifying an item'); open('armslore', 'judging a weapon or armor');
  open('hiding', 'hiding'); for (const ar of [0, 6, 12, 16]) add('stealth', SK.stealthWindow(ar), 'stealth at ' + ar + ' AR'); open('detectinghidden', 'searching'); open('tracking', 'tracking');
  open('begging', 'begging townsfolk'); open('camping', 'lighting kindling'); open('forensicevaluation', 'examining bodies and forced locks'); open('snooping', 'snooping packs');
  open('spiritspeak', 'listening to the dead'); open('tasteidentification', 'tasting food and potions'); open('evaluatingintelligence', 'judging minds and casting damage spells');
  add('animallore', [0, 110], 'studying creatures'); add('veterinary', [0, 120], 'treating pets'); add('musicianship', SK.BARD.musicWin, 'every song');
  for (const [t, m] of Object.entries(SK.TAME_MIN)) add('animaltaming', SK.tameWindow(m), 'taming a ' + t);
  for (const [t, d] of diffs) { for (const k of ['peacemaking', 'enticement', 'provocation']) add(k, SK.bardWindow(d), 'a ' + t); add('herding', SK.herdWindow(SK.TAME_MIN[t] !== undefined ? SK.TAME_MIN[t] : d), 'herding a ' + t); }
  add('peacemaking', [0, 100], 'calming an empty field');
  for (let s = 0; s <= 100; s += 10) add('meditation', SK.medWindow(100 - s), `meditating at ${100 - s}% mana`);
  for (let st = 1; st <= 10; st++) add('stealing', SK.stealWindow(st), `a ${st}-stone item`);
  for (const l of [1, 2, 3, 4]) add('poisoning', SK.POISON_WIN[l], 'poison strength ' + l);
  for (let d = 10; d <= 100; d += 5) add('lockpicking', SK.lockWindow(d), 'a lock of ' + d);
  for (let p = 0; p <= 100; p += 5) add('removetrap', SK.trapWindow(p), 'a trap of power ' + p);
  for (let c = 1; c <= 8; c++) add('magery', SK.magCircleWindow(c), 'circle ' + c);
  for (let c = 1; c <= 8; c++) add('resistingspells', [0, Math.min(120, SK.resistMaxFor(c))], 'spells of circle ' + c);
  for (let l = 1; l <= 5; l++) add('cartography', SK.tmapWindow(l), 'treasure map level ' + l);
  add('fishing', SK.HARVEST.common, 'fish'); add('mining', SK.HARVEST.common, 'iron ore'); add('lumberjacking', SK.HARVEST.common, 'pine');
  for (const r of SF.RECIPES) if (r.diff !== undefined || r.min !== undefined) { const d = r.diff !== undefined ? r.diff : Math.min(100, (r.min || 0) + 15); add(r.skill, SK.CRAFT_WINDOW(d), 'craft ' + (r.name || r.id)); if (r.prim === 'metal' || r.prim === 'wood') add(r.skill, SK.CRAFT_WINDOW(100), 'craft ' + (r.name || r.id) + ' in the rarest material'); }
  for (const k of ['mining', 'lumberjacking']) for (const g of [65, 80, 95, 100]) add(k, SK.HARVEST.rare(g), 'rare material ' + g);
  return R;
};
SK.roadTo100 = (k, from) => {   // returns the first value (in tenths) with no teaching window, or null when 0/30 → 100.0 is open
  const W = (SK.routes()[k] || []); for (let v = from === undefined ? 0 : from; v < SF.SKILL_MAX; v++) { const x = v / 10; if (!W.some(([a, b]) => x >= a && x < b)) return v; } return null;
};

if (typeof module !== 'undefined' && module.exports) module.exports = SK;
SF.SK = SK;
})(typeof SF !== 'undefined' ? SF : globalThis.SF);
</script>
