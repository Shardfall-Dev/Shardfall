<script>
/* Shardfall automatic weapon procs (SF.PROC) — Weapon System V1.1, docs/combat/WEAPON_SYSTEM_V1_1.md. Pure, renderer-free,
   network-free, deterministic when given an rng: the same code runs in the game, in node tests and (later) on the server.
   There are no manually activated weapon abilities. A weapon names one automatic proc in the canonical registry (SF.WEAPONS[id].proc,
   .ppm); this module decides whether it fires and what it does:
     chance  = clamp(PPM × scheduledInterval / 60 × clamp(weaponSkill / 100, 0, 1), 0, MAX_CHANCE)   (speed-normalized: a fast or
               DEX/stamina-accelerated weapon rolls more often at a lower chance, so procs per minute stay at the target)
     events  = a successful primary melee or ranged hit ('hit'), or a successful parry by the wielder ('parry', Riposte).
               Misses, movement, idle time and target switching roll nothing, so nothing is banked.
     cooldown= per attacker and per proc id (not per weapon), kept across weapon swaps, target changes and reloads; after any weapon
               change no proc can fire for SWAP_LOCK seconds.
   Effects are descriptors applied through the shared damage and status paths; secondary damage (Double Strike, Cleave, Riposte,
   bleeding) never rolls procs, poison or gains. Crowd control shares one diminishing-returns state per target across every
   attacker; bosses ignore immobilization and slows and take half stagger. */
(function (SF) {
const PROC = {};
const clamp = (lo, hi, v) => Math.max(lo, Math.min(hi, v));
PROC.MAX_CHANCE = .75;
PROC.SWAP_LOCK = 2;                 // s after a weapon change in which no weapon proc fires (weapon-swap exploit guard)
PROC.CC_WINDOW = 15;                // s: crowd-control diminishing returns window, shared across attackers
PROC.CC_STEPS = [1, .5, .25];       // 1st, 2nd, 3rd application in the window; a 4th is resisted
PROC.BLEED_MAX = 2;                 // concurrent bleeds on one target (one per source, a repeat refreshes)
PROC.BLEED_TICK = 2;                // s between bleed ticks
PROC.DRAIN_CAP = .25;               // share of maximum stamina procs may drain from one target per DRAIN_WINDOW
PROC.DRAIN_WINDOW = 10;
PROC.BURST_CAP = .6;                // extra damage a proc adds to one hit, as a share of the hit's resolved damage
PROC.PARRY_REF = 60 / (2.75 / .75); // reference incoming hits per minute for Riposte calibration (2.75 s swings, 75 % hits)
PROC.WOUNDED = .35;                 // "wounded" = under 35 % health (Executioner's Axe)
PROC.OPENING = 10;                  // s without a hit on that target before the next hit is an "opening" (Halberd)
/* opening hits are tracked per attacker AND per defender (v0.68.1): A -> B -> A inside 10 s is opening, opening, not opening.
   Both levels are WeakMaps, so a despawned attacker or target is never kept alive by the log, and nothing needs pruning. */
PROC.OPEN_LOG = new WeakMap();
PROC.openingHit = (a, t, now) => {
  let m = PROC.OPEN_LOG.get(a); if (!m) PROC.OPEN_LOG.set(a, m = new WeakMap());
  const last = m.get(t), op = !(last !== undefined && now - last < PROC.OPENING); m.set(t, now); return op;
};
/* proc definitions. mag/dur are PvE; pvp overrides them where they differ. cc: crowd-control category (shared DR). stack: how repeats behave.
   msg: the small overhead word; snd: the existing sound event used (subtle gain). */
PROC.DEFS = {
  crushing:      { n: 'Crushing Blow',     event: 'hit',   icd: 5,  mag: .5,  pvp: { mag: .35 }, pre: true, text: '+50% damage on this hit (PvP +35%).', snd: 'hit.blunt' },
  concussion:    { n: 'Concussion Blow',   event: 'hit',   icd: 15, mag: .2,  dur: 8, pvp: { mag: .15 }, needs: 'mana', stack: 'refresh', text: '−20% maximum mana for 8 s (PvP −15%); current mana is clamped and not refilled.', snd: 'hit.blunt' },
  paralyzing:    { n: 'Paralyzing Blow',   event: 'hit',   icd: 12, dur: 1.25, pvp: { dur: 1 }, cc: 'root', immune: ['boss'], text: 'Immobilizes for 1.25 s (PvP 1 s).', snd: 'magic.root' },
  armourpierce:  { n: 'Armour Pierce',     event: 'hit',   icd: 3,  mag: .3,  pre: true, text: 'Ignores 30% of the target\'s armour on this hit.', snd: 'hit.armor' },
  bleeding:      { n: 'Bleeding Wound',    event: 'hit',   icd: 6,  mag: .3,  dur: 6, pvp: { mag: .25 }, stack: 'source', text: 'Bleeds 30% of the hit over 6 s (PvP 25%).', snd: 'hit.flesh' },
  doublestrike:  { n: 'Double Strike',     event: 'hit',   icd: 5,  mag: .4,  pvp: { mag: .3 }, text: 'Strikes again for 40% of the hit (PvP 30%).', snd: 'hit.flesh' },
  staminadrain:  { n: 'Stamina Drain',     event: 'hit',   icd: 5,  mag: .06, pvp: { mag: .05 }, text: 'Drains 6% of maximum stamina (PvP 5%); capped per target.', snd: 'hit.blunt' },
  armourdent:    { n: 'Armour Dent',       event: 'hit',   icd: 8,  mag: .1,  dur: 6, stack: 'refresh', text: '−10% armour effectiveness for 6 s.', snd: 'hit.armor' },
  shielddisrupt: { n: 'Shield Disruption', event: 'hit',   icd: 6,  mag: .25, dur: 6, stack: 'refresh', text: 'The target\'s next block within 6 s absorbs 25% less.', snd: 'block.shield' },
  deepwound:     { n: 'Deep Wound',        event: 'hit',   icd: 10, mag: .25, dur: 5, stack: 'refresh', text: '−25% healing received for 5 s.', snd: 'hit.flesh' },
  cleave:        { n: 'Cleave',            event: 'hit',   icd: 4,  mag: .35, targets: 3, text: 'Up to 3 nearby foes take 35% of the hit, through their own armour.', snd: 'hit.flesh' },
  hamstring:     { n: 'Hamstring',         event: 'hit',   icd: 10, mag: .25, dur: 3, pvp: { dur: 2.5 }, cc: 'slow', immune: ['boss'], text: '−25% movement speed for 3 s (PvP 2.5 s).', snd: 'hit.flesh' },
  riposte:       { n: 'Riposte',           event: 'parry', icd: 5,  mag: .5,  text: 'After a successful parry, counterattacks for 50% damage.', snd: 'parry.steel' },
  precision:     { n: 'Precision Hit',     event: 'hit',   icd: 3,  pre: true, text: 'Damage rolls in the top 25% of the range.', snd: 'hit.flesh' },
  stagger:       { n: 'Stagger',           event: 'hit',   icd: 8,  dur: .4, pvp: { dur: .3 }, cc: 'stagger', text: 'Delays the target\'s next attack by 0.4 s (PvP 0.3 s; bosses half).', snd: 'hit.blunt' } };
for (const k in PROC.DEFS) PROC.DEFS[k].id = k;
PROC.magOf = (def, pvp) => (pvp && def.pvp && def.pvp.mag !== undefined ? def.pvp.mag : def.mag) || 0;
PROC.durOf = (def, pvp) => (pvp && def.pvp && def.pvp.dur !== undefined ? def.pvp.dur : def.dur) || 0;
/* seeded, deterministic rng (mulberry32): the authority owns the stream; clients never predict procs */
PROC.rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/* the speed-normalized chance for one eligible hit. interval = the swing delay actually scheduled for this swing (SF.swingDelay) */
PROC.chance = (w, interval, skill) => !w || !w.proc ? 0 : clamp(0, PROC.MAX_CHANCE, w.ppm * interval / 60 * clamp(0, 1, (skill || 0) / 100));
/* Riposte: chance per successful parry, calibrated so a defender meeting the reference attacker reaches its PPM (tests measure it) */
PROC.parryProcChance = (w, parrySkill, parryChance) => !w || !w.proc ? 0 : clamp(0, PROC.MAX_CHANCE, w.ppm / (PROC.PARRY_REF * Math.max(.1, parryChance || 0)) * clamp(0, 1, (parrySkill || 0) / 100));
/* cooldown state: one plain object per attacker, { procId: readyAt, _swap: lockedUntil }. Survives swaps; saved as remaining seconds. */
PROC.newCd = () => ({});
PROC.ready = (cd, id, now) => !!cd && !(now < (cd[id] || -1e9)) && !(now < (cd._swap || -1e9));
PROC.swapped = (cd, now) => { if (cd) cd._swap = Math.max(cd._swap || -1e9, now + PROC.SWAP_LOCK); };
PROC.cdSave = (cd, now) => { const o = {}; for (const k in cd || {}) { const left = Math.round((cd[k] - now) * 100) / 100; if (left > 0) o[k] = left; } return o; };
PROC.cdLoad = (o, now) => { const cd = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const k in o) { const v = +o[k]; if ((k === '_swap' || PROC.DEFS[k]) && v > 0 && v < 120) cd[k] = now + v; } return cd; };
/* roll the weapon's proc for one event. o = { w, event, interval, skill, parrySkill, parryChance, now, cd, target: {boss, mana} }.
   Returns { id, def } (cooldown armed) or null. Ineligible targets (no mana for Concussion) never consume the roll or the cooldown. */
PROC.roll = (o, rng) => {
  const w = o.w, def = w && w.proc && PROC.DEFS[w.proc]; if (!def || def.event !== o.event) return null;
  if (!PROC.ready(o.cd, def.id, o.now)) return null;
  if (def.needs === 'mana' && !(o.target && o.target.mana)) return null;
  const ch = o.event === 'parry' ? PROC.parryProcChance(w, o.parrySkill, o.parryChance) : PROC.chance(w, o.interval, o.skill);
  if (!(rng() < ch)) return null;
  o.cd[def.id] = o.now + def.icd; return { id: def.id, def, chance: ch };
};
/* crowd control with shared diminishing returns. ccr = the target's state object; returns the duration actually applied (0 = resisted) */
PROC.ccApply = (ccr, cat, dur, now, boss) => {
  if (!cat || !(dur > 0)) return dur || 0;
  if (boss && (cat === 'root' || cat === 'slow')) return 0;
  if (boss && cat === 'stagger') dur *= .5;
  const s = ccr[cat] = ccr[cat] && now < ccr[cat].until ? ccr[cat] : { n: 0, until: 0 };
  if (s.n >= PROC.CC_STEPS.length) return 0;
  const d = dur * PROC.CC_STEPS[s.n]; s.n++; s.until = now + PROC.CC_WINDOW; return d;
};
/* modifications before the damage roll and mitigation for a fired 'pre' proc (and the wielder's innate numbers) */
PROC.pre = (p, w, pvp) => {
  const m = { precision: false, dmgMul: 1, arPen: 0 };
  if (!p) return m;
  if (p.id === 'precision') m.precision = true;
  if (p.id === 'crushing') m.dmgMul = 1 + PROC.magOf(p.def, pvp) + ((w.inn && w.inn.crushMul) || 0);
  if (p.id === 'armourpierce') m.arPen = PROC.magOf(p.def, pvp);
  return m;
};
/* after the primary hit resolved to `final` damage (and `raw` before mitigation): what the proc does next, as descriptors the caller
   applies through its shared paths. Nothing here can roll another proc. */
PROC.post = (p, w, pvp, hit) => {
  const out = []; if (!p) return out; const def = p.def, mag = PROC.magOf(def, pvp), dur = PROC.durOf(def, pvp), cap = hit.final * PROC.BURST_CAP;
  switch (p.id) {
    case 'bleeding': out.push({ k: 'bleed', total: Math.min(cap, hit.final * mag), dur }); break;
    case 'doublestrike': out.push({ k: 'extra', amount: Math.max(1, Math.round(Math.min(cap, hit.final * mag))) }); break;
    case 'staminadrain': out.push({ k: 'stam', frac: mag * ((w.inn && w.inn.drainMul) || 1) }); break;
    case 'armourdent': out.push({ k: 'status', s: 'dent', mag, dur }); break;
    case 'shielddisrupt': out.push({ k: 'status', s: 'shield', mag, dur }); break;
    case 'deepwound': out.push({ k: 'status', s: 'deep', mag, dur }); if (w.inn && w.inn.deepBleed) out.push({ k: 'bleed', total: hit.final * w.inn.deepBleed, dur: 6 }); break;
    case 'concussion': out.push({ k: 'status', s: 'conc', mag, dur }); break;
    case 'cleave': out.push({ k: 'cleave', raw: hit.raw * ((w.inn && w.inn.cleaveMul) || mag), n: def.targets }); break;
    case 'hamstring': out.push({ k: 'cc', cc: 'slow', mag, dur }); break;
    case 'paralyzing': out.push({ k: 'cc', cc: 'root', dur }); break;
    case 'stagger': out.push({ k: 'cc', cc: 'stagger', dur }); break;
  }
  return out;
};
/* target-side status bookkeeping shared by the game and the simulator. t.wfx holds timed statuses, t.ccr the crowd-control DR. */
PROC.fx = t => t.wfx || (t.wfx = {});
PROC.active = (t, s, now) => { const f = t.wfx && t.wfx[s]; return f && now < f.until ? f : null; };
PROC.setStatus = (t, s, mag, dur, now) => { const f = PROC.fx(t); f[s] = { mag, until: now + dur }; return f[s]; };   // refresh, never stack
PROC.addBleed = (t, src, total, dur, now) => {
  const f = PROC.fx(t), L = (f.bleed || []).filter(b => b.left > 0 && b.src !== src), ticks = Math.max(1, Math.round(dur / PROC.BLEED_TICK));
  if (L.length >= PROC.BLEED_MAX) L.sort((a, b) => a.until - b.until).shift();       // the oldest other bleed gives way
  const b = { src, per: total / ticks, left: ticks, next: now + PROC.BLEED_TICK, until: now + dur, carry: 0 }; L.push(b); f.bleed = L; return b;
};
/* whole-point bleed ticks due by `now`: [{src, amount}] (fractions carry to the next tick) */
PROC.bleedDue = (t, now) => {
  const f = t.wfx, out = []; if (!f || !f.bleed) return out;
  for (const b of f.bleed) while (b.left > 0 && now >= b.next) { b.left--; b.next += PROC.BLEED_TICK; const v = b.per + b.carry, n = Math.floor(v + 1e-9); b.carry = v - n; if (n > 0) out.push({ src: b.src, amount: n }); }
  f.bleed = f.bleed.filter(b => b.left > 0); return out;
};
/* stamina drained by procs: capped per target per window, so no build can drain without limit */
PROC.drain = (t, frac, maxStam, now) => {
  const f = PROC.fx(t), win = f.drain && now < f.drain.until ? f.drain : (f.drain = { used: 0, until: now + PROC.DRAIN_WINDOW });
  const want = frac * maxStam, room = Math.max(0, PROC.DRAIN_CAP * maxStam - win.used), got = Math.min(want, room); win.used += got; return got;
};
PROC.healMul = (t, now) => { const d = PROC.active(t, 'deep', now); return d ? 1 - d.mag : 1; };
PROC.armorMul = (t, now) => { const d = PROC.active(t, 'dent', now); return d ? 1 - d.mag : 1; };
PROC.shieldMul = (t, now) => { const d = PROC.active(t, 'shield', now); return d ? 1 - d.mag : 1; };
/* the innate damage multiplier for one hit, from the weapon's numbers and the target (cls = struck armour class) */
PROC.innateMul = (w, o) => {
  const i = w.inn || {}; let m = 1;
  if (i.light && (o.cls === 'cloth' || o.cls === 'leather')) m += i.light;   // v2: worn light armour only (the cleaver), not a creature's hide
  if (i.wounded && o.hpFrac < PROC.WOUNDED) m += i.wounded;
  if (i.opening && o.opening) m += i.opening;
  if (i.beast && o.beast) m += i.beast;
  if (i.mounted && o.mounted) m += i.mounted;   // UOR-5c: the lance's mounted charge, while its wielder rides
  return m;
};
/* armour effectiveness multiplier for one hit: innate penetration + proc penetration + dent, never below half */
PROC.arMul = (w, o) => { const i = w.inn || {}; const pen = (i.arPen || 0) + (i.arPenMetal && SF.METAL_ARMOR[o.cls] ? i.arPenMetal : 0) + (o.procPen || 0); return Math.max(.5, (1 - Math.min(.5, pen)) * (o.dent || 1)); };
/* a loaded blade on a landed primary blow (pure; live applyBlow and PROC.duel): the venom enters through the wound, so only a blow that
   still deals damage after parry and armour (final > 0) spends a charge and returns the tier to apply; anything else returns 0 */
PROC.venomHit = (v, w, final) => { if (!v || !(v.charges > 0) || !(w && w.poison) || !(final > 0)) return 0; v.charges--; return v.tier; };
PROC.describe = w => { const d = w && w.proc && PROC.DEFS[w.proc]; return d ? d.n + ': ' + d.text : ''; };

/* ---------------- the balance simulator (pure; tools/weapon_sim.js writes the report, tests run a reduced pass) ----------------
   A fighter: { w, skill, tactics, anatomy, str, dex, stam, maxStam, hp, parry, shieldAR, armorAR, cls, human, mana, material, boss, cd }.
   A duel steps a fixed 0.05 s clock; both sides follow the real swing timer (SF.swingDelay), hit chance, damage stages, the proc
   engine and the status rules above. opts: { maxT, move (share of time out of reach, the swing timer keeps running), rng, swapAt }. */
PROC.fighter = o => Object.assign({ skill: 100, tactics: 100, anatomy: 100, str: 100, dex: 100, maxStam: 100, hp: 100, parry: 0, shieldAR: 0, armorAR: 0, cls: 'none',
  human: true, mana: 0, material: 'iron', boss: false, def: undefined }, o, { cd: PROC.newCd(), wfx: {}, ccr: {}, sw: SF.newSwing(), t0hit: -1e9 });
PROC.duel = (A0, B0, opts) => {
  opts = opts || {}; const rng = opts.rng || PROC.rng(opts.seed || 1), dt = .05, maxT = opts.maxT || 600, pvp = A0.human && B0.human;
  const A = PROC.fighter(A0), B = PROC.fighter(B0); if (opts.venom && A.w.poison) A.venom = { tier: opts.venom, charges: (SF.SK && SF.SK.poisonCharges ? SF.SK.poisonCharges(opts.venom) : SF.VENOM_CHARGES) + ((A.w.inn && A.w.inn.charges) || 0) }; A.stam = A.stam ?? A.maxStam; B.stam = B.stam ?? B.maxStam; A.hpMax = A.hp; B.hpMax = B.hp;
  const S = { t: 0, procs: { A: 0, B: 0 }, eligible: { A: 0, B: 0 }, swings: { A: 0, B: 0 }, hits: { A: 0, B: 0 }, dmg: { A: 0, B: 0 }, procDmg: { A: 0, B: 0 }, stamUsed: { A: 0, B: 0 }, ripostes: { A: 0, B: 0 }, parries: { A: 0, B: 0 }, winner: null };
  const side = x => x === A ? 'A' : 'B';
  const deal = (src, t, n, primary) => { n = Math.max(0, Math.round(n)); t.hp -= n; S.dmg[side(src)] += n; if (!primary) S.procDmg[side(src)] += n; };
  const swing = (a, d, now) => {
    const k = side(a), w = a.w, delay = SF.swingDelay(a.stam, w, a.dex, a.maxStam); S.swings[k]++;
    SF.swingSpend(a.sw, now); a.stam = Math.max(0, a.stam - (w.stam || 0)); S.stamUsed[k] += w.stam || 0;
    const atk = a.skill + ((w.inn && w.inn.atk) || 0), def = (d.def !== undefined ? d.def : d.skill) + ((d.w && d.w.inn && d.w.inn.def) || 0);
    const moving = opts.move && ((now % 10) / 10 - opts.move) >= 0 && ((now % 10) / 10 - opts.move) < .1;   // the foe just closed in again
    if (!(rng() < Math.min(1, SF.hitChance(atk, def) + (moving && w.inn && w.inn.moveHit ? w.inn.moveHit : 0)))) { if (w.inn && w.inn.missRecover) a.sw.t -= delay * w.inn.missRecover; return; }
    S.hits[k]++; S.eligible[k]++;
    const p = PROC.roll({ w, event: 'hit', interval: delay, skill: a.skill, now, cd: a.cd, target: { boss: d.boss, mana: d.mana } }, rng); if (p) S.procs[k]++;
    const pre = PROC.pre(p, w, pvp), tm = Math.min(SF.TYPE_MUL_CAP[1], Math.max(SF.TYPE_MUL_CAP[0], SF.typeMul(w, d.cls) * PROC.innateMul(w, { cls: d.cls, hpFrac: d.hp / d.hpMax, opening: now - (a.t0hit || -1e9) > PROC.OPENING, beast: d.beast, mounted: a.mounted })));
    const raw = SF.rawDamage({ range: w.dmg, precision: pre.precision, reliable: w.inn && w.inn.reliable, gear: SF.MAT_DMG[a.material] || 0, quality: a.quality, tactics: a.tactics, anatomy: a.anatomy, str: a.str }, rng);
    const v = raw.value * pre.dmgMul * tm; a.t0hit = now;
    const m = SF.mitigate(v, { parry: d.parry, shieldAR: d.shieldAR, wParry: d.shieldAR ? 0 : (d.w && d.w.inn && d.w.inn.wParry) || 0, parryBonus: (d.shieldAR ? (d.w && d.w.inn && d.w.inn.parryShield) || 0 : 0) - ((w.inn && w.inn.shieldPress) || 0),
      shieldMul: PROC.shieldMul(d, now), armorAR: d.armorAR, arMul: PROC.arMul(w, { cls: d.cls, procPen: pre.arPen, dent: PROC.armorMul(d, now) }), gap: a.human ? SF.weaponGap(w) : 0, player: d.human }, rng);
    if (m.parried) { S.parries[side(d)]++; if (d.wfx.shield) d.wfx.shield.until = 0; }
    deal(a, d, m.final, true);
    const vt = PROC.venomHit(a.venom, w, m.final);   // a loaded blade (Poisoning): through the wound only; an equal tier keeps the running poison
    if (vt) { const np = SF.poisonOnto(d.poisonS, vt, now); if (np) d.poisonS = Object.assign(np, { src: k }); }
    for (const e of PROC.post(p, w, pvp, { final: m.final, raw: v })) {
      if (e.k === 'extra') deal(a, d, e.amount, false);
      else if (e.k === 'bleed') PROC.addBleed(d, k, e.total, e.dur, now);
      else if (e.k === 'stam') d.stam = Math.max(0, d.stam - PROC.drain(d, e.frac, d.maxStam, now));
      else if (e.k === 'status') { PROC.setStatus(d, e.s, e.mag, e.dur, now); if (e.s === 'conc') d.mana = Math.min(d.mana, d.maxMana * (1 - e.mag)); }
      else if (e.k === 'cc') { const got = PROC.ccApply(d.ccr, e.cc, e.dur, now, d.boss); if (e.cc === 'stagger' && got > 0) SF.swingDelayBy(d.sw, now, d.stam, d.w, d.dex, d.maxStam, got);   /* v0.68.1: the pending swing, now, as live (SF.swingDelayBy): a ready swing waits `got`, a charging one is pushed back */ if (e.cc === 'root' && got > 0) d.rootUntil = now + got; if (e.cc === 'slow' && got > 0) d.slowUntil = now + got; }
      else if (e.k === 'cleave') { const extra = opts.extraFoes || 0; for (let i = 0; i < Math.min(extra, e.n); i++) { const cm = SF.mitigate(e.raw, { armorAR: d.armorAR, player: d.human }, rng); S.procDmg[k] += cm.final; S.cleaveDmg = (S.cleaveDmg || 0) + cm.final; } }
    }
    if (w.inn && w.inn.arc && opts.extraFoes) { const am = SF.mitigate(v * w.inn.arc, { armorAR: d.armorAR, player: d.human }, rng); S.procDmg[k] += am.final; S.cleaveDmg = (S.cleaveDmg || 0) + am.final; }
    // the riposte answers the blow (v0.68.1, SF-QA-031: the same order as live applyBlow): it rolls once the blow and its proc have
    // resolved, and only from a defender still standing at an attacker still standing, so a lethal blow arms no riposte
    if (m.parried && d.hp > 0 && a.hp > 0) {
      const rp = PROC.roll({ w: d.w, event: 'parry', parrySkill: d.parry, parryChance: m.parryChance, now, cd: d.cd }, rng);
      if (rp) { S.procs[side(d)]++; S.ripostes[side(d)]++; const rr = SF.rawDamage({ range: d.w.dmg, gear: SF.MAT_DMG[d.material] || 0, tactics: d.tactics, anatomy: d.anatomy, str: d.str }, rng); const rm = SF.mitigate(rr.value * ((d.w.inn && d.w.inn.riposteMul) || rp.def.mag), { armorAR: a.armorAR, arMul: PROC.armorMul(a, now), player: a.human }, rng); deal(d, a, rm.final, false); } }
  };
  /* movement: the attacker (A) spends `move` of each 10 s cycle out of reach; a rooted or slowed side closes the distance later.
     Ranged weapons fire from range, so the defender's melee waits until it closes (only modelled for melee vs ranged). */
  /* v2: a reach weapon (spears, polearms, 2–3 tiles) keeps a foe who breaks away in reach longer: 30 % less time out of reach per extra tile */
  const reachShare = w => w && !w.ammo && w.reachTiles >= 2 ? Math.max(.4, 1 - .3 * (w.reachTiles - 1)) : 1;
  const inReach = (now, x, w) => { const mv = (opts.move || 0) * reachShare(w), ph = (now % 10) / 10; let out = ph < mv; if (out && x.rootUntil > now) out = true; if (x.slowUntil > now && ph < mv * 1.33) out = true; return !out; };
  for (let now = 0; now < maxT; now += dt) {
    S.t = now;
    for (const [a, d] of [[A, B], [B, A]]) {
      SF.swingTick(a.sw, now, a.stam, a.w, a.dex, a.maxStam);
      a.stam = Math.min(a.maxStam, a.stam + 3 * dt);                              // SF.STAM_REGEN_COMBAT
      if (opts.swapAt && a === A && Math.abs(now - opts.swapAt) < dt / 2) { PROC.swapped(A.cd, now); SF.swingEquip(A.sw, now, A.stam, A.w, A.dex, A.maxStam); }
      for (const b of PROC.bleedDue(d, now)) { if (d.hp <= 0) break; deal(b.src === 'A' ? A : B, d, b.amount, false); }
      if (d.hp > 0 && d.poisonS && now >= d.poisonS.next) { const ps = d.poisonS; ps.next += SF.POISON_GAP; deal(ps.src === 'A' ? A : B, d, SF.POISON[ps.tier], false); S.poisonDmg = (S.poisonDmg || 0) + SF.POISON[ps.tier]; if (--ps.ticks <= 0) d.poisonS = null; }
      if (A.hp <= 0 || B.hp <= 0) break;                                       // v0.68.1: lethal damage resolves before anyone starts another attack
      const ranged = !!a.w.ammo, reach = ranged || inReach(now, a === A ? B : A, a.w);
      if (a.sw.ready && reach && !(a.rootUntil > now && !ranged && !inReach(now, a))) swing(a, d, now);
      if (A.hp <= 0 || B.hp <= 0) break;                                       // a killing blow (or riposte) ends the step: the fallen side never swings back
    }
    if (A.hp <= 0 || B.hp <= 0) { S.winner = A.hp <= 0 && B.hp <= 0 ? 'draw' : A.hp <= 0 ? 'B' : 'A'; break; }
    if (opts.dummy && S.t >= maxT) break;
  }
  S.ttk = S.t; return S;
};
SF.PROC = PROC;
})(typeof SF !== 'undefined' ? SF : globalThis.SF);
</script>
