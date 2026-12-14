// Weapon matrix (QA III, issue #506, campaign 2): per-attack measurements of every weapon in SF.WEAPON_ROWS, over every legal
// material and quality, on the game's own rules (SF.hitChance, SF.swingDelay, SF.rawDamage, SF.typeMul × SF.PROC.innateMul, SF.mitigate,
// SF.PROC.roll / pre / post, bleeds, statuses, SF.MAGERY.reactiveHit). It extends tools/combat/weapon_sim.js (fight scenarios,
// niches) with what a whole-fight duel hides: one attack at a time, at a fixed defender, 10,000 attacks per configuration.
//   node tools/combat/weapon_matrix.js Shardfall_vX.html [--attacks 10000] [--events 100000] [--duels 1000] [--json out.json] [--md out.md]
// Seeds: every run derives its seed from a fixed base (SEED below), the weapon's index in SF.WEAPON_ROWS and the run's own offset, so a
// rerun prints the same numbers. REPORT ONLY: nothing here changes a balance number.
//
// The attack kernel follows the order of game.js swingAt → applyBlow (offline) and server/src/world/combat.ts characterSwing (online):
// stamina is spent at the swing; hit roll; on a landed hit the proc roll (cooldown armed), Rebounding Armor on the raw value (a blow it
// soaks whole stops there, its proc unapplied), damage types × innate numbers inside SF.TYPE_MUL_CAP, the 'pre' proc multiplier,
// SF.mitigate (shield or weapon parry, armour with penetration and Armour Dent, halving for a player recipient), then the proc's effects.
// What it does not model (each is listed in the report): the wide arc and Cleave splash (single target), point blank, the scimitar's
// moving cut, slayers and magic damage levels, region armour (one body AR, as SF.PROC.duel), creature hexes.
const load = require('./load.js');
const SEED = 506000;

const clamp = (lo, hi, v) => Math.max(lo, Math.min(hi, v));
const mean = xs => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sd = xs => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
const pct = (sorted, q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : NaN;

/* legal materials of a weapon: its crafting recipe's primary kind (SF.RECIPES prim, EQ.recipeMats); tools without a recipe material have none */
const legalMaterials = (SF, id) => {
  const it = Object.values(SF.ITEMS).find(d => d.wpn === id), prim = it && it.prim;
  return prim === 'metal' ? SF.METALS.map(a => a[0]) : prim === 'wood' ? SF.WOODS.map(a => a[0]) : [null];
};
/* legal qualities: SF.QUALITY_CATS covers cat 'weapon'; tools (hatchet, pickaxe, crook, knife: cat 'tool') are always normal.
   Crafting makes normal or exceptional (SF.craftOutputs); 'low' exists in EQ.QUALITY and the GM inspector only. */
const legalQualities = (SF, id) => { const it = Object.values(SF.ITEMS).find(d => d.wpn === id); return it && SF.QUALITY_CATS[it.cat] ? ['low', 'normal', 'exceptional'] : ['normal']; };
const maxCond = (SF, mat, q) => Math.max(1, Math.round(100 * (mat && SF.MAT[mat] ? SF.MAT[mat].dur : 1) * SF.EQ.QUALITY[q].dur));   // EQ.looseFields

/* the defenders. Armour is what a full suit gives on every body region (SF.EQ.regionArmor of EQ.make pieces: regular leather 12 on all six
   regions, iron plate with a plate helm 30, exceptional valorite plate 42.77 → 43), so one AR per blow equals the region pick exactly.
   (tools/combat/weapon_sim.js still uses the legacy SF.ARMOR_AR body values, leather 13 and plate 40.) def: weapon skill the hit chance meets (+ the defender weapon's innate def is folded in where a weapon is named);
   player: a player recipient (halving and the PvP proc numbers); parry/shieldAR/wParry/parryShield: SF.mitigate's parry inputs */
const TARGETS = SF => {
  const W = SF.WEAPONS, sw = W.sword.inn, wm = W.warmace.inn;
  return {
    pve_bare:   { n: 'PvE: unarmoured creature (def 55, AR 0)', def: 55, armorAR: 0, cls: 'none' },
    pve_orc:    { n: 'PvE: orc (def 55, AR 9)', def: 55, armorAR: 9, cls: 'none', mana: 0 },
    pve_troll:  { n: 'PvE: armoured troll (def 70, AR 20)', def: 70, armorAR: 20, cls: 'none' },
    pve_beast:  { n: 'PvE: dire wolf (beast, def 70, AR 4)', def: 70, armorAR: 4, cls: 'none', beast: true },
    pvp_cloth:  { n: 'PvP: mage in cloth (wrestling 80, AR 3, no shield, 100 mana)', def: 80, armorAR: 3, cls: 'cloth', player: true, mana: 100 },
    pvp_leather:{ n: 'PvP: longsword fighter, full leather suit (AR 12 every region) + buckler, Parrying 80', def: 100 + (sw.def || 0), armorAR: 12, cls: 'leather', player: true, parry: 80, shieldAR: SF.SHIELD_AR.buckler, parryShield: sw.parryShield || 0 },
    pvp_plate:  { n: 'PvP: war mace fighter, full iron plate + plate helm (AR 30 every region) + buckler, Parrying 80', def: 100 + (wm.def || 0), armorAR: 30, cls: 'plate', player: true, parry: 80, shieldAR: SF.SHIELD_AR.buckler, parryShield: wm.parryShield || 0 },
    pvp_plate_val:{ n: 'PvP: same, exceptional valorite plate (AR 43 every region)', def: 100 + (wm.def || 0), armorAR: 43, cls: 'plate', player: true, parry: 80, shieldAR: SF.SHIELD_AR.buckler, parryShield: wm.parryShield || 0 },
    pvp_plate_ns:{ n: 'PvP: iron plate fighter without a shield', def: 100 + (wm.def || 0), armorAR: 30, cls: 'plate', player: true, parry: 80, shieldAR: 0 },
    pvp_leather_ns:{ n: 'PvP: leather fighter without a shield', def: 100 + (sw.def || 0), armorAR: 12, cls: 'leather', player: true, parry: 80, shieldAR: 0 },
    pvp_leather_ward:{ n: 'PvP: leather fighter + buckler under Rebounding Armor (GM pool 25, recast the moment it is spent)', def: 100 + (sw.def || 0), armorAR: 12, cls: 'leather', player: true, parry: 80, shieldAR: SF.SHIELD_AR.buckler, parryShield: sw.parryShield || 0, ward: 25 },
    dummy:      { n: 'Proc dummy (never dodges, has mana)', def: -50, armorAR: 0, cls: 'none', mana: 100 } };
};
const GM = { skill: 100, tactics: 100, anatomy: 100, str: 100, dex: 100, maxStam: 100 };

/* one weapon, one configuration, n attacks (or until `events` landed hits when cfg.events is set). Returns the measured numbers. */
function attackRun(SF, w, cfg, T, seed) {
  const P = SF.PROC, rng = P.rng(seed), A = Object.assign({}, GM, cfg.atk || {}), inn = w.inn || {}, pvp = !!T.player;
  const tgt = { wfx: {}, ccr: {}, mana: T.mana || 0 }, cd = P.newCd();
  let stam = A.maxStam, t = 0, lastHit = -1e9, cond = cfg.cond, maxc = cfg.maxc, ward = T.ward || 0, lastFire = -1e9;
  const R = { swings: 0, hits: 0, time: 0, primary: 0, secondary: 0, bleed: 0, stam: 0, dmg: [], fires: 0, offCdRolls: 0, minGap: Infinity, gaps: [],
    parried: 0, wardAbsorbed: 0, wardFull: 0, wardFullProcs: 0, wardRecoil: 0, wardCasts: ward ? 1 : 0, armorWear: 0, weaponWear: 0, maceStam: 0, cc: 0, batches: [], firstOpen: null };
  const N = cfg.events ? Infinity : cfg.n, batch = cfg.batch || 100; let bDmg = 0, bT = 0, bSw = 0;
  const flushBleed = until => { for (const b of P.bleedDue(tgt, until)) R.bleed += b.amount; };
  while (R.swings < N && !(cfg.events && R.hits >= cfg.events)) {
    const st = cfg.pinStam !== undefined ? cfg.pinStam : stam, delay = SF.swingDelay(st, w, A.dex, A.maxStam);
    R.swings++; bSw++;
    if (cfg.pinStam === undefined) { stam = Math.max(0, stam - (w.stam || 0)); R.stam += w.stam || 0; }
    const atk = A.skill + (inn.atk || 0), chance = Math.min(1, SF.hitChance(atk, T.def));
    let next = delay, dealt = 0;
    if (rng() < chance) {
      R.hits++;
      const def = w.proc && P.DEFS[w.proc], offCd = def && def.event === 'hit' && P.ready(cd, def.id, t) && !(def.needs === 'mana' && !tgt.mana);
      const p = P.roll({ w, event: 'hit', interval: delay, skill: A.skill, now: t, cd, target: { boss: !!T.boss, mana: tgt.mana } }, rng);
      if (offCd) R.offCdRolls++;
      if (p) { R.fires++; if (lastFire > -1e8) { const g = t - lastFire; R.gaps.push(g); if (g < R.minGap) R.minGap = g; } lastFire = t; }
      const pre = P.pre(p, w, pvp);
      const raw = SF.rawDamage({ range: w.dmg, precision: pre.precision, reliable: inn.reliable, gear: (cfg.mat && SF.MAT_DMG[cfg.mat]) || 0, quality: cfg.quality, cond, maxc,
        tactics: A.tactics, anatomy: A.anatomy, str: A.str }, rng);
      let v = raw.value, full = false;
      if (ward > 0 && !w.ammo) {   // Rebounding Armor: a landed melee blow's raw value meets the pool (magic.js meleeWard, wards.ts reboundHit)
        const h = SF.MAGERY.reactiveHit(ward, Math.round(v)); ward = h.left; R.wardAbsorbed += h.absorbed; R.wardRecoil += h.recoil; v = h.through;
        if (ward <= 0) { ward = T.ward; R.wardCasts++; }   // the mage recasts at once (an upper bound on the shell's uptime)
        if (v <= 0) { full = true; R.wardFull++; if (p) R.wardFullProcs++; }
      }
      if (!full) {
        const opening = t - lastHit > P.OPENING; if (R.firstOpen === null) R.firstOpen = opening;
        const tm = Math.min(SF.TYPE_MUL_CAP[1], Math.max(SF.TYPE_MUL_CAP[0], SF.typeMul(w, T.cls) * P.innateMul(w, { cls: T.cls, hpFrac: cfg.hpFrac ?? 1, opening, beast: !!T.beast, mounted: !!A.mounted })));
        v = v * tm * pre.dmgMul;
        const m = SF.mitigate(v, { parry: T.parry || 0, shieldAR: T.shieldAR || 0, wParry: T.shieldAR ? 0 : T.wParry || 0, parryBonus: (T.shieldAR ? T.parryShield || 0 : 0) - (inn.shieldPress || 0),
          shieldMul: P.shieldMul(tgt, t), armorAR: T.armorAR, arMul: P.arMul(w, { cls: T.cls, procPen: pre.arPen, dent: P.armorMul(tgt, t) }), gap: SF.weaponGap(w), player: !!T.player, mace: !!w.mace }, rng);
        if (m.parried) { R.parried++; if (tgt.wfx.shield) tgt.wfx.shield.until = 0; }
        R.primary += m.final; dealt += m.final; R.dmg.push(m.final);
        if (T.armorAR > 0) R.armorWear += w.mace ? (m.armorWear || 0) * (inn.armorWear || 1) : .2 * (inn.armorWear || 1);
        if (w.mace) R.maceStam += (SF.MACE_STAM[0] + SF.MACE_STAM[1]) / 2 * (inn.drainMul || 1);
        for (const e of P.post(p, w, pvp, { final: m.final, raw: v })) {
          if (e.k === 'extra') { R.secondary += e.amount; dealt += e.amount; }
          else if (e.k === 'bleed') P.addBleed(tgt, 'A', e.total, e.dur, t);
          else if (e.k === 'status') { P.setStatus(tgt, e.s, e.mag, e.dur, t); }
          else if (e.k === 'cc') R.cc++;
        }
      } else R.dmg.push(0);
      // weapon wear: 25 / durability per landed blow (game.js applyBlow, combat.ts wear), the condition read by SF.wearFactor
      R.weaponWear += w.hp ? 25 / w.hp : 0; if (cfg.wearOn && cond !== undefined) cond = Math.max(0, cond - (w.hp ? 25 / w.hp : 0));
      lastHit = t;
    } else if (inn.missRecover) next = delay * (1 - inn.missRecover);   // the katana: the next swing is ready sooner after a miss
    if (cfg.pinStam === undefined) stam = Math.min(A.maxStam, stam + SF.STAM_REGEN_COMBAT * next);
    const b0 = R.bleed; flushBleed(t + next); dealt += R.bleed - b0;
    t += next; bDmg += dealt; bT += next;
    if (bSw >= batch) { R.batches.push(bDmg / bT); bDmg = 0; bT = 0; bSw = 0; }
    if (cfg.wearOn && cond !== undefined && cond <= 0) break;
  }
  R.time = t;
  const total = R.primary + R.secondary + R.bleed, ds = R.dmg.slice().sort((a, b) => a - b), bm = R.batches;
  return { swings: R.swings, hits: R.hits, hitRate: R.hits / R.swings, interval: t / R.swings, dps: total / t, dpsCi: bm.length > 1 ? 1.96 * sd(bm) / Math.sqrt(bm.length) : null,
    primaryDps: R.primary / t, secondaryShare: total ? (R.secondary + R.bleed) / total : 0, perHit: { mean: mean(R.dmg), sd: sd(R.dmg), min: ds[0], p10: pct(ds, .1), p50: pct(ds, .5), p90: pct(ds, .9), max: ds[ds.length - 1] },
    hist: histogram(ds), stamPerSwing: R.stam / R.swings, stamPerMin: R.stam / t * 60, wearPer1k: R.weaponWear / R.swings * 1000, armorWearPer1k: R.armorWear / R.swings * 1000, maceStamPerMin: R.maceStam / t * 60,
    fires: R.fires, eligible: R.hits, offCdRolls: R.offCdRolls, procPerMin: R.fires / t * 60, procPerEligible: R.fires / Math.max(1, R.hits), chanceObserved: R.fires / Math.max(1, R.offCdRolls),
    minGap: R.minGap, gapMean: mean(R.gaps), parryRate: R.hits ? R.parried / R.hits : 0, cc: R.cc,
    ward: T.ward ? { absorbedPerMin: R.wardAbsorbed / t * 60, fullShare: R.wardFull / Math.max(1, R.hits), procsLostOnFull: R.wardFullProcs, recoilPerMin: R.wardRecoil / t * 60, castsPerMin: R.wardCasts / t * 60 } : null,
    time: t };
}
function histogram(sorted) { if (!sorted.length) return []; const top = sorted[sorted.length - 1], step = Math.max(1, Math.ceil((top + 1) / 12)), h = []; for (const v of sorted) { const i = Math.floor(v / step); h[i] = (h[i] || 0) + 1; } return h.map((c, i) => [i * step, (c || 0)]); }

/* Riposte: 100,000 parry events. The Riposte wielder defends (Parrying 100, a buckler where it may carry one, else its own blade) against a
   GM longsword; each parried blow is an eligible event for its 'parry' proc, rolled after the blow resolves (game.js applyBlow riposte). */
function riposteRun(SF, w, events, seed) {
  const P = SF.PROC, rng = P.rng(seed), atkW = SF.WEAPONS.sword, cd = P.newCd(), inn = w.inn || {}, shield = !w.two && !inn.wParry ? SF.SHIELD_AR.buckler : 0;
  let t = 0, parries = 0, fires = 0, hits = 0, swings = 0, minGap = Infinity, last = -1e9, offCd = 0, stam = 100;
  while (parries < events) {
    const delay = SF.swingDelay(stam, atkW, 100, 100); swings++; stam = Math.max(0, stam - atkW.stam);
    if (rng() < SF.hitChance(100, 100 + (inn.def || 0))) {
      hits++; const raw = SF.rawDamage({ range: atkW.dmg, tactics: 100, anatomy: 100, str: 100 }, rng);
      const m = SF.mitigate(raw.value * SF.typeMul(atkW, 'leather'), { parry: 100, shieldAR: shield, wParry: shield ? 0 : inn.wParry || 0, parryBonus: shield ? inn.parryShield || 0 : 0, armorAR: 13, player: true }, rng);
      if (m.parried) { parries++; if (P.ready(cd, 'riposte', t)) offCd++;
        const rp = P.roll({ w, event: 'parry', parrySkill: 100, parryChance: m.parryChance, now: t, cd }, rng); if (rp) { fires++; if (last > -1e8) minGap = Math.min(minGap, t - last); last = t; } }
    }
    stam = Math.min(100, stam + SF.STAM_REGEN_COMBAT * delay); t += delay;
  }
  return { shield: !!shield, events: parries, swingsFaced: swings, hitsFaced: hits, parryRate: parries / hits, fires, perMin: fires / t * 60, target: w.ppm, chanceObserved: fires / Math.max(1, offCd), minGap, time: t };
}

function run(SF, o) {
  const P = SF.PROC, rows = SF.WEAPON_ROWS, ids = rows.map(r => r[0]), W = SF.WEAPONS, T = TARGETS(SF), out = { meta: {}, legal: {}, matrix: {}, targets: {}, procs: {}, normalization: {}, ripostes: {}, mounted: {}, durability: {}, pvpPanel: null };
  const idx = id => ids.indexOf(id);
  out.meta = { weapons: ids.length, attacks: o.attacks, events: o.events, duels: o.duels, seedBase: SEED, node: process.version, targets: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v.n])) };
  // 1. the full matrix: every weapon × legal material × legal quality, 10,000 attacks each, against the troll (PvE) and the plate fighter (PvP)
  for (const id of ids) {
    const mats = legalMaterials(SF, id), qs = legalQualities(SF, id); out.legal[id] = { materials: mats, qualities: qs }; out.matrix[id] = {};
    mats.forEach((mat, mi) => qs.forEach((q, qi) => {
      const key = (mat || 'none') + '/' + q, mc = maxCond(SF, mat, q), r = {};
      for (const [tk, ti] of [['pve_troll', 1], ['pvp_plate', 2]]) {
        const x = attackRun(SF, W[id], { n: o.attacks, mat, quality: q, cond: mc, maxc: mc }, T[tk], SEED + idx(id) * 1000 + mi * 31 + qi * 7 + ti * 100000);
        r[tk] = { dps: x.dps, dpsCi: x.dpsCi, hit: x.hitRate, perHit: x.perHit.mean, p10: x.perHit.p10, p90: x.perHit.p90, swings: x.swings };
      }
      r.maxCond = mc; r.hitsToBreak = mc * W[id].hp / 25; out.matrix[id][key] = r;
    }));
  }
  // 2. the selected configuration (iron, or pine for wood weapons, or none for tools; normal quality) against every target
  for (const tk in T) { if (tk === 'dummy') continue; out.targets[tk] = { n: T[tk].n, res: {} };
    for (const id of ids) { const mat = legalMaterials(SF, id)[0]; const x = attackRun(SF, W[id], { n: o.attacks, mat, quality: 'normal', cond: maxCond(SF, mat, 'normal'), maxc: maxCond(SF, mat, 'normal') }, T[tk], SEED + 7 + idx(id) * 1000 + Object.keys(T).indexOf(tk) * 50000);
      delete x.hist; out.targets[tk].res[id] = x; } }
  // histograms for the damage distribution (selected config, troll and plate)
  out.hist = {}; for (const id of ids) { const mat = legalMaterials(SF, id)[0], mc = maxCond(SF, mat, 'normal'); out.hist[id] = {};
    for (const tk of ['pve_troll', 'pvp_plate']) out.hist[id][tk] = attackRun(SF, W[id], { n: o.attacks, mat, quality: 'normal', cond: mc, maxc: mc }, T[tk], SEED + 9 + idx(id) * 1000).hist; }
  // 3. proc distributions: 100,000 eligible events (landed hits) per weapon on the dummy; Riposte: 100,000 parries
  for (const id of ids) {
    const w = W[id], def = P.DEFS[w.proc];
    if (def.event === 'parry') { out.ripostes[id] = riposteRun(SF, w, o.events, SEED + 3 + idx(id) * 1000); continue; }
    const x = attackRun(SF, w, { events: o.events, mat: legalMaterials(SF, id)[0], quality: 'normal' }, T.dummy, SEED + 5 + idx(id) * 1000);
    const interval = SF.swingDelay(100, w, 100, 100), ch = P.chance(w, interval, 100);
    out.procs[id] = { proc: w.proc, icd: def.icd, ppm: w.ppm, eligible: x.eligible, fires: x.fires, offCdRolls: x.offCdRolls, chanceFormula: ch, chanceObserved: x.chanceObserved,
      z: (x.chanceObserved - ch) / Math.sqrt(Math.max(1e-12, ch * (1 - ch) / Math.max(1, x.offCdRolls))), perMin: x.procPerMin, interval: x.interval,
      expectedPerMin: 60 / (def.icd + x.interval / Math.max(1e-9, ch)), minGap: x.minGap, gapMean: x.gapMean, cooldownRespected: x.minGap >= def.icd - 1e-9, time: x.time };
    // normalization: same 100,000 events at DEX 50 and half stamina, and at weapon skill 50 (the chance scales with skill)
    const y = attackRun(SF, w, { events: o.events, atk: { dex: 50 }, pinStam: 50 }, T.dummy, SEED + 6 + idx(id) * 1000);
    const z = attackRun(SF, w, { events: o.events, atk: { skill: 50 } }, Object.assign({}, T.dummy, { def: -50 }), SEED + 8 + idx(id) * 1000);
    out.normalization[id] = { gm: x.procPerMin, slow: y.procPerMin, slowInterval: y.interval, skill50: z.procPerMin, skill50Chance: z.chanceObserved };
  }
  // 4. mounted: every weapon ridden vs on foot (only the lance carries a mounted innate; the rest must not move)
  for (const id of ids) { const mat = legalMaterials(SF, id)[0], mc = maxCond(SF, mat, 'normal'), r = {};
    for (const tk of ['pve_troll', 'pvp_plate']) { const s = SEED + 11 + idx(id) * 1000; const a = attackRun(SF, W[id], { n: o.attacks, mat, quality: 'normal', cond: mc, maxc: mc }, T[tk], s), b = attackRun(SF, W[id], { n: o.attacks, mat, quality: 'normal', cond: mc, maxc: mc, atk: { mounted: true } }, T[tk], s);
      r[tk] = { foot: a.dps, mounted: b.dps, gain: b.dps / a.dps - 1 }; } out.mounted[id] = r; }
  // 5. durability over a lifetime: fight the troll with wear on until the weapon breaks (iron/pine normal and the best material exceptional)
  for (const id of ids) { const mats = legalMaterials(SF, id), qs = legalQualities(SF, id), best = mats.reduce((a, m) => (m && SF.MAT[m].dur) > (a && SF.MAT[a].dur || 0) ? m : a, mats[0]); out.durability[id] = {};
    for (const [mat, q] of [[mats[0], 'normal'], [best, qs.includes('exceptional') ? 'exceptional' : 'normal']]) { const mc = maxCond(SF, mat, q);
      const x = attackRun(SF, W[id], { n: 1e9, mat, quality: q, cond: mc, maxc: mc, wearOn: true }, T.pve_troll, SEED + 13 + idx(id) * 1000);
      const fresh = attackRun(SF, W[id], { n: x.swings, mat, quality: q, cond: mc, maxc: mc }, T.pve_troll, SEED + 13 + idx(id) * 1000);
      out.durability[id][(mat || 'none') + '/' + q] = { maxCond: mc, swingsToBreak: x.swings, hitsToBreak: x.hits, minutesToBreak: x.time / 60, lifetimeDmgShare: x.dps / fresh.dps }; } }
  // 6. PvP panel: whole duels (SF.PROC.duel, the engine weapon_sim.js uses) of every weapon against eight representative opponents
  if (o.duels > 0) out.pvpPanel = pvpPanel(SF, ids, o.duels);
  return out;
}
const PANEL = ['broadsword', 'sword', 'executionersaxe', 'kryss', 'spear', 'warmace', 'hammer', 'heavycrossbow'];
function pvpPanel(SF, ids, N) {
  const W = SF.WEAPONS, P = SF.PROC, res = {};
  const war = (w, armor) => ({ w, skill: 100, tactics: 100, anatomy: 100, str: 100, dex: 100, maxStam: 100, hp: 100, parry: 80, human: true, mana: 0,
    armorAR: armor === 'plate' ? 30 : 12, cls: armor, shieldAR: !w.two && !w.ammo && !(w.inn && w.inn.wParry) ? SF.SHIELD_AR.buckler : 0 });
  for (const armor of ['leather', 'plate']) { res[armor] = {};
    ids.forEach((id, i) => { res[armor][id] = {};
      PANEL.forEach((op, j) => { let a = 0, d = 0;
        for (let k = 0; k < N; k++) { const S = P.duel(war(W[id], armor), war(W[op], armor), { seed: SEED + 17 + i * 100003 + j * 7919 + k * 13 + (armor === 'plate' ? 1e7 : 0), maxT: 300 }); if (S.winner === 'A') a++; else if (S.winner === 'draw' || !S.winner) d++; }
        const p = a / N; res[armor][id][op] = { win: p, ci: 1.96 * Math.sqrt(p * (1 - p) / N), draws: d }; }); }); }
  return { panel: PANEL, duels: N, res };
}

/* objective calls. Dominant: wins more than half its duels (95 % CI clear of 50 %) against at least 7 of the 8 panel opponents in both
   armours. Inferior: Pareto-dominated by another weapon of the same skill and hands with no higher STR, on every measured axis at once
   (PvE troll DPS, PvP plate DPS, PvP leather DPS, mean panel win in leather and in plate), each gap beyond both 95 % intervals. */
function verdicts(SF, R) {
  const W = SF.WEAPONS, ids = Object.keys(R.legal), dom = [], inf = [], pan = R.pvpPanel;
  const winAvg = (id, a) => mean(Object.values(pan.res[a][id]).map(x => x.win));
  if (pan) for (const id of ids) { let ok = 0; for (const a of ['leather', 'plate']) for (const op of pan.panel) { const x = pan.res[a][id][op]; if (op !== id && x.win - x.ci > .5) ok++; }
    const need = 2 * pan.panel.filter(op => op !== id).length - 2; if (ok >= need) dom.push({ id, beaten: ok, of: 2 * pan.panel.filter(op => op !== id).length }); }
  const axes = [['pve_troll', 'dps'], ['pvp_plate', 'dps'], ['pvp_leather', 'dps']];
  for (const id of ids) for (const o of ids) { if (o === id || W[o].skill !== W[id].skill || !!W[o].two !== !!W[id].two || W[o].str > W[id].str) continue;
    let all = true; for (const [tk] of axes) { const a = R.targets[tk].res[o], b = R.targets[tk].res[id]; if (!(a.dps - a.dpsCi > b.dps + b.dpsCi)) all = false; }
    if (pan) for (const a of ['leather', 'plate']) { const ci = 1.96 * Math.sqrt(.25 / (pan.duels * pan.panel.length)); if (!(winAvg(o, a) - ci > winAvg(id, a) + ci)) all = false; }
    if (all) { const e = inf.find(x => x.id === id); if (e) e.by.push(o); else inf.push({ id, by: [o] }); } }
  return { dominant: dom, inferior: inf, winAvg: pan ? Object.fromEntries(ids.map(id => [id, { leather: winAvg(id, 'leather'), plate: winAvg(id, 'plate') }])) : null };
}

const f = (v, d = 1) => v === null || v === undefined || Number.isNaN(v) || !Number.isFinite(v) ? '—' : v.toFixed(d), pc = (v, d = 0) => (v * 100).toFixed(d) + '%';
function md(SF, R, V) {
  const W = SF.WEAPONS, ids = Object.keys(R.legal), nm = id => W[id].n;
  let s = `# Weapon matrix (QA III, issue #506, campaign 2)\n\nGenerated by \`node tools/combat/weapon_matrix.js\` (${R.meta.node}). Seeded and deterministic: base seed ${R.meta.seedBase}, per-run offsets in the tool. ${R.meta.weapons} weapons from \`SF.WEAPON_ROWS\`. **${R.meta.attacks.toLocaleString('en')} attacks per configuration; ${R.meta.events.toLocaleString('en')} eligible events per proc distribution; ${R.meta.duels} duels per PvP pairing.** ± are 95 % confidence intervals (DPS: batch means over batches of 100 attacks). Attacker: weapon skill, Tactics and Anatomy 100, STR and DEX 100, 100 stamina. Report only: no balance number is changed.\n\n`;
  s += `**Not modelled** (stated so no number is read as more than it is): Cleave splash and the wide arc (one target; tools/combat/weapon_sim.js covers groups), point blank, the scimitar's moving cut, the halberd's opening beyond the first hit and after 10 s of misses, slayers and magic damage levels, the defender's own swings, stamina drains and crowd control as damage, archers' aim time and arrow flight (the wielder stands still). Durability, DPS and procs are at full condition unless the durability section says otherwise.\n\n`;
  s += `## Selected configuration (iron or pine, normal quality) against every target\n\nDPS includes Double Strike and bleed ticks; Cleave splash and the wide arc are left out (one target). Per hit: final damage of a landed primary blow (mean, 10th–90th percentile).\n\n`;
  for (const tk in R.targets) { const T = R.targets[tk]; const order = ids.slice().sort((a, b) => T.res[b].dps - T.res[a].dps);
    s += `### ${T.n}\n\n| # | Weapon | DPS | Hit | Interval s | Per hit (p10–p90) | Extra share | Stam/min | Procs/min | Parried |${tk.includes('ward') ? ' Ward absorbed/min | Recasts/min | Fully soaked hits | Procs lost on soaked hits | Recoil/min |' : ''}\n|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|${tk.includes('ward') ? '---:|---:|---:|---:|---:|' : ''}\n`;
    order.forEach((id, i) => { const r = T.res[id]; s += `| ${i + 1} | ${nm(id)} | ${f(r.dps, 2)} ± ${f(r.dpsCi, 2)} | ${pc(r.hitRate, 1)} | ${f(r.interval, 2)} | ${f(r.perHit.mean, 1)} (${r.perHit.p10}–${r.perHit.p90}) | ${pc(r.secondaryShare)} | ${f(r.stamPerMin, 1)} | ${f(r.procPerMin, 2)} | ${pc(r.parryRate)} |${r.ward ? ` ${f(r.ward.absorbedPerMin, 1)} | ${f(r.ward.castsPerMin, 2)} | ${pc(r.ward.fullShare)} | ${r.ward.procsLostOnFull} | ${f(r.ward.recoilPerMin, 2)} |` : ''}\n`; });
    s += '\n'; }
  s += `## Shield effectiveness (PvP, buckler AR 7 at Parrying 80 vs no shield)\n\n| Weapon | Leather DPS with / without | Reduction | Plate DPS with / without | Reduction |\n|---|---:|---:|---:|---:|\n`;
  for (const id of ids) { const a = R.targets.pvp_leather.res[id], b = R.targets.pvp_leather_ns.res[id], c = R.targets.pvp_plate.res[id], d = R.targets.pvp_plate_ns.res[id];
    s += `| ${nm(id)} | ${f(a.dps, 2)} / ${f(b.dps, 2)} | ${pc(1 - a.dps / b.dps, 1)} | ${f(c.dps, 2)} / ${f(d.dps, 2)} | ${pc(1 - c.dps / d.dps, 1)} |\n`; }
  s += `\n## Armour penetration (unarmoured vs troll AR 20, PvE)\n\nShare of the unarmoured DPS kept against AR 20. Innate penetration: pickaxe 10 %, crossbow 10 %, war hammer and hammer pick 15 %, war fork 10 % of metal armour; Armour Pierce proc 30 % on its hit; floor: armour never below half (\`SF.PROC.arMul\`).\n\n| Weapon | Innate pen | Proc | DPS bare | DPS troll | Kept |\n|---|---:|---|---:|---:|---:|\n`;
  for (const id of ids.slice().sort((a, b) => R.targets.pve_troll.res[b].dps / R.targets.pve_bare.res[b].dps - R.targets.pve_troll.res[a].dps / R.targets.pve_bare.res[a].dps)) { const i = W[id].inn; s += `| ${nm(id)} | ${i.arPen ? pc(i.arPen) : i.arPenMetal ? pc(i.arPenMetal) + ' metal' : '—'} | ${SF.PROC.DEFS[W[id].proc].n} | ${f(R.targets.pve_bare.res[id].dps, 2)} | ${f(R.targets.pve_troll.res[id].dps, 2)} | ${pc(R.targets.pve_troll.res[id].dps / R.targets.pve_bare.res[id].dps, 1)} |\n`; }
  s += `\n## PvE vs PvP\n\nTroll (PvE) DPS against plate-fighter (PvP) DPS: the PvP side wears full iron plate (AR 30 on every region) with a buckler, and has the 100-skill defence, halving for a player recipient and the PvP proc numbers.\n\n| Weapon | PvE troll | PvP leather | PvP plate | PvP plate / PvE |\n|---|---:|---:|---:|---:|\n`;
  for (const id of ids) s += `| ${nm(id)} | ${f(R.targets.pve_troll.res[id].dps, 2)} | ${f(R.targets.pvp_leather.res[id].dps, 2)} | ${f(R.targets.pvp_plate.res[id].dps, 2)} | ${pc(R.targets.pvp_plate.res[id].dps / R.targets.pve_troll.res[id].dps)} |\n`;
  s += `\n## Proc distributions (${R.meta.events.toLocaleString('en')} eligible events each)\n\nDummy that never dodges and has mana (Concussion eligible). *Chance* = \`SF.PROC.chance\` at the scheduled interval; *observed* = fires / rolls made off cooldown; *z* = (observed − chance) / binomial SE. *Expected/min* = 60 / (cooldown + interval / chance). *Min gap* must be ≥ the cooldown.\n\n| Weapon | Proc | PPM | Cooldown s | Interval s | Chance | Observed | z | Fires | Procs/min | Expected/min | Min gap s | Cooldown kept |\n|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|\n`;
  for (const id in R.procs) { const p = R.procs[id]; s += `| ${nm(id)} | ${SF.PROC.DEFS[p.proc].n} | ${p.ppm} | ${p.icd} | ${f(p.interval, 2)} | ${pc(p.chanceFormula, 2)} | ${pc(p.chanceObserved, 2)} | ${f(p.z, 2)} | ${p.fires} | ${f(p.perMin, 3)} | ${f(p.expectedPerMin, 3)} | ${f(p.minGap, 2)} | ${p.cooldownRespected ? 'yes' : '**NO**'} |\n`; }
  s += `\n### Riposte (${R.meta.events.toLocaleString('en')} parries each, defending against a GM longsword, Parrying 100)\n\n| Weapon | Parries with | PPM target | Parry rate | Ripostes/min | Chance observed | Min gap s |\n|---|---|---:|---:|---:|---:|---:|\n`;
  for (const id in R.ripostes) { const r = R.ripostes[id]; s += `| ${nm(id)} | ${r.shield ? 'buckler' : 'its own blade (half chance)'} | ${r.target} | ${pc(r.parryRate, 1)} | ${f(r.perMin, 3)} | ${pc(r.chanceObserved, 2)} | ${f(r.minGap, 2)} |\n`; }
  s += `\n### Speed normalization (procs per minute, ${R.meta.events.toLocaleString('en')} events each)\n\n| Weapon | GM, DEX 100, fresh | DEX 50, stamina pinned at 50 % (interval s) | Weapon skill 50 |\n|---|---:|---:|---:|\n`;
  for (const id in R.normalization) { const n = R.normalization[id]; s += `| ${nm(id)} | ${f(n.gm, 3)} | ${f(n.slow, 3)} (${f(n.slowInterval, 2)}) | ${f(n.skill50, 3)} |\n`; }
  s += `\n## Materials and qualities (${R.meta.attacks.toLocaleString('en')} attacks per cell)\n\nDPS against the troll (PvE) and the plate fighter (PvP) for every legal material and quality. Metals and woods add a share of the roll (\`SF.MAT_DMG\`); quality adds ±10 % of the roll (\`SF.QUALITY_PCT\`). Durability (max condition) = 100 × material × quality (\`EQ.looseFields\`); hits to break = max condition × weapon durability / 25.\n\n`;
  for (const id of ids) { const m = R.matrix[id], ks = Object.keys(m); s += `**${nm(id)}** (${R.legal[id].materials[0] ? R.legal[id].materials.length + ' materials' : 'tool: no material'}, ${R.legal[id].qualities.join('/')})\n\n| Material/quality | Troll DPS | Plate DPS | Max cond | Hits to break |\n|---|---:|---:|---:|---:|\n`;
    for (const k of ks) s += `| ${k} | ${f(m[k].pve_troll.dps, 2)} ± ${f(m[k].pve_troll.dpsCi, 2)} | ${f(m[k].pvp_plate.dps, 2)} ± ${f(m[k].pvp_plate.dpsCi, 2)} | ${m[k].maxCond} | ${f(m[k].hitsToBreak, 0)} |\n`; s += '\n'; }
  s += `## Durability over a lifetime (troll, wear on until broken)\n\n| Weapon | Config | Max cond | Swings to break | Minutes of fighting | Lifetime DPS vs new |\n|---|---|---:|---:|---:|---:|\n`;
  for (const id of ids) for (const k in R.durability[id]) { const d = R.durability[id][k]; s += `| ${nm(id)} | ${k} | ${d.maxCond} | ${d.swingsToBreak} | ${f(d.minutesToBreak, 1)} | ${pc(d.lifetimeDmgShare, 1)} |\n`; }
  s += `\n## Mounted\n\n| Weapon | Troll DPS foot / mounted | Gain | Plate DPS foot / mounted | Gain |\n|---|---:|---:|---:|---:|\n`;
  for (const id of ids) { const m = R.mounted[id]; if (Math.abs(m.pve_troll.gain) > 1e-9 || Math.abs(m.pvp_plate.gain) > 1e-9) s += `| ${nm(id)} | ${f(m.pve_troll.foot, 2)} / ${f(m.pve_troll.mounted, 2)} | ${pc(m.pve_troll.gain, 1)} | ${f(m.pvp_plate.foot, 2)} / ${f(m.pvp_plate.mounted, 2)} | ${pc(m.pvp_plate.gain, 1)} |\n`; }
  s += `\nEvery other weapon: identical numbers mounted and on foot (same seed, gain 0.0 %).\n`;
  if (R.pvpPanel) { const P = R.pvpPanel; s += `\n## PvP panel (${P.duels} duels per pairing and armour, \`SF.PROC.duel\`)\n\nEach weapon against eight representative opponents, both sides GM, 100 HP, Parrying 80, buckler where legal; win rate of the row weapon.\n\n`;
    for (const a of ['leather', 'plate']) { s += `### ${a}\n\n| Weapon | ${P.panel.map(nm).join(' | ')} | Mean |\n|---|${P.panel.map(() => '---:').join('|')}|---:|\n`;
      for (const id of ids.slice().sort((x, y) => V.winAvg[y][a] - V.winAvg[x][a])) s += `| ${nm(id)} | ${P.panel.map(op => pc(P.res[a][id][op].win)).join(' | ')} | ${pc(V.winAvg[id][a], 1)} |\n`; s += '\n'; } }
  s += `## Verdicts\n\nObjectively dominant (beats at least all but two of the panel entries, both armours, 95 % CI clear of 50 %): ${V.dominant.length ? V.dominant.map(d => `${nm(d.id)} (${d.beaten}/${d.of})`).join(', ') : 'none'}.\n\nObjectively inferior (Pareto-dominated within its skill and hands by a weapon with no higher STR, on PvE troll, PvP plate and PvP leather DPS and panel win rate in both armours, every gap beyond both 95 % intervals): ${V.inferior.length ? V.inferior.map(x => `${nm(x.id)} (by ${x.by.map(nm).join(', ')})`).join('; ') : 'none'}.\n`;
  return s;
}
module.exports = { run, verdicts, md, attackRun, riposteRun, legalMaterials, legalQualities, TARGETS };
if (require.main === module) {
  const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(k); return i >= 0 ? +a[i + 1] : d; }, SF = load(a[0]), t0 = Date.now();
  const R = run(SF, { attacks: arg('--attacks', 10000), events: arg('--events', 100000), duels: arg('--duels', 1000) }), V = verdicts(SF, R);
  R.meta.seconds = (Date.now() - t0) / 1000;
  const ji = a.indexOf('--json'); if (ji >= 0) require('fs').writeFileSync(a[ji + 1], JSON.stringify({ R, V }));
  const mi = a.indexOf('--md'); if (mi >= 0) require('fs').writeFileSync(a[mi + 1], md(SF, R, V));
  console.log(`matrix in ${R.meta.seconds.toFixed(1)} s; dominant: ${V.dominant.map(d => d.id).join(', ') || 'none'}; inferior: ${V.inferior.map(x => x.id + '<' + x.by.join('/')).join(', ') || 'none'}`);
}
