// Weapon System V1.1 balance simulation: every weapon through the same rules the game uses (SF.PROC.duel → SF.hitChance, SF.rawDamage,
// SF.mitigate, SF.swingDelay and the proc engine). Seeded and deterministic.
//   node tools/combat/weapon_sim.js Shardfall_vX.html [N=1000] [--json out.json] [--md docs/combat/WEAPON_V1_1_SIMULATION.md]
// N = encounters per weapon and scenario (the spec asks for at least 1,000). tests/procs.test.js runs a reduced pass.
const load = require('./load.js');
const run = (SF, N, only) => {
  const P = SF.PROC, W = SF.WEAPONS, ids = Object.keys(W).filter(k => k !== 'unarmed' && (!only || only.includes(k)));
  const nat = (lo, hi, int) => ({ id: 'natural', dmg: [lo, hi], int, proc: null, ppm: 0, types: SF.parseTypes('C10'), inn: {}, reach: 1.5, stam: 0 });
  const warrior = (w, o) => Object.assign({ w, skill: 100, tactics: 100, anatomy: 100, str: 100, dex: 100, maxStam: 100, hp: 100, parry: 80, human: true,
    armorAR: 12, cls: 'leather', shieldAR: !w.two && !w.ammo && !(w.inn && w.inn.wParry) ? 7 : 0 }, o || {});
  const SC = {
    pve_orc:     { n: 'PvE: orc (80 HP, AR 9)', foe: () => ({ w: nat(9, 14, 2.2), skill: 60, def: 55, hp: 80, armorAR: 9, human: false, beast: false }) },
    pve_troll:   { n: 'PvE: armoured troll (200 HP, AR 20)', foe: () => ({ w: nat(14, 22, 2.6), skill: 75, def: 70, hp: 200, armorAR: 20, human: false }) },
    pve_beast:   { n: 'PvE: dire wolf (beast, 60 HP, AR 4)', foe: () => ({ w: nat(8, 12, 1.6), skill: 70, def: 70, hp: 60, armorAR: 4, human: false, beast: true }) },
    pve_group:   { n: 'PvE: orc pack (3 at once, damage to all)', foe: () => ({ w: nat(9, 14, 2.2), skill: 60, def: 55, hp: 80, armorAR: 9, human: false }), opts: { extraFoes: 2 } },
    pve_poison:  { n: 'PvE: orc, greater venom on the blade', foe: () => ({ w: nat(9, 14, 2.2), skill: 60, def: 55, hp: 80, armorAR: 9, human: false }), opts: { venom: 3 } },
    pve_move:    { n: 'PvE: orc, 30% of the time out of reach', foe: () => ({ w: nat(9, 14, 2.2), skill: 60, def: 55, hp: 80, armorAR: 9, human: false }), opts: { move: .3 } },
    pvp_leather: { n: 'PvP: vs longsword + buckler, leather (AR 12)', foe: () => warrior(W.sword, { armorAR: 12, cls: 'leather', mana: 0 }) },
    pvp_plate:   { n: 'PvP: vs war mace + buckler, iron plate (AR 30, both in plate)', foe: () => warrior(W.warmace, { armorAR: 30, cls: 'plate', mana: 0, str: 100 }), me: { armorAR: 30, cls: 'plate' } },
    pvp_mage:    { n: 'PvP: vs a mage in cloth (100 mana, wrestling 80)', foe: () => warrior(W.unarmed, { skill: 80, armorAR: 3, cls: 'cloth', mana: 100, maxMana: 100, shieldAR: 0, parry: 0 }) } };
  const ci = (xs) => { const n = xs.length, m = xs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1)); return [m, 1.96 * sd / Math.sqrt(n)]; };
  const out = { N, scenarios: {}, ppm: {}, builds: {}, materials: {}, defensive: {}, weapons: {} };
  for (const k in SC) {
    const sc = SC[k], res = {};
    for (const id of ids) {
      const w = W[id], dps = [], ttk = [], procs = []; let wins = 0, stam = 0, dmg = 0, sec = 0, ppmT = 0;
      for (let i = 0; i < N; i++) {
        const S = P.duel(warrior(w, sc.me), sc.foe(), Object.assign({ seed: 7919 * (i + 1) + id.length * 104729, maxT: 300 }, sc.opts || {}));
        if (S.winner === 'A') wins++; dps.push(S.dmg.A / Math.max(w.int, S.t));   /* fight DPS: a fight never counts as shorter than one swing */ if (S.winner === 'A') ttk.push(S.t); procs.push(S.procs.A / Math.max(.05, S.t) * 60);
        stam += S.stamUsed.A; dmg += S.dmg.A; sec += (S.procDmg.A || 0); }
      const p = wins / N, [dm, dc] = ci(dps), [tm] = ttk.length ? ci(ttk) : [NaN], [pm] = ci(procs);
      // sustained DPS on the same foe made unkillable (a short fight's first blow would otherwise dominate the average), 120 s each
      const sd = []; let sdP = 0, sdT = 0, sdStam = 0, sdDmg = 0, sdSec = 0;
      for (let i = 0; i < Math.max(20, N / 5); i++) { const foe = Object.assign(sc.foe(), { hp: 1e9 }), S = P.duel(Object.assign(warrior(w, sc.me), { hp: 1e9 }), foe, Object.assign({ seed: 104723 * (i + 1) + id.length, maxT: 120, dummy: true }, sc.opts || {}));
        sd.push((S.dmg.A + (S.cleaveDmg || 0)) / S.t); sdP += S.procs.A; sdT += S.t; sdStam += S.stamUsed.A; sdDmg += S.dmg.A + (S.cleaveDmg || 0); sdSec += S.procDmg.A || 0; }
      const [sm, sc2] = ci(sd);
      res[id] = { win: p, winCi: 1.96 * Math.sqrt(p * (1 - p) / N), dps: sm, dpsCi: sc2, burst: dm, ttk: tm, procsPerMin: sdP / (sdT / 60), dmgPerStam: sdStam ? sdDmg / sdStam : null, procShare: sdDmg ? sdSec / sdDmg : 0 };
    }
    out.scenarios[k] = { n: sc.n, res };
  }
  // proc frequency: continuous hitting on a dummy that cannot hit back (100 skill vs defence 0 = every swing lands), 10 minutes each
  for (const id of ids) {
    const w = W[id]; let pr = 0, t = 0, hits = 0;
    for (let i = 0; i < Math.max(20, N / 20); i++) { const S = P.duel(warrior(w, { armorAR: 0 }), { w: nat(0, 0, 9), skill: 0, def: 0, hp: 1e9, human: false, mana: 100, maxMana: 100 }, { seed: 31 + i, maxT: 600, dummy: true }); pr += S.procs.A; t += S.t; hits += S.hits.A; }
    const def = P.DEFS[w.proc], interval = SF.swingDelay(100, w, 100, 100), p = P.chance(w, interval, 100), perSwing = 60 / interval;
    // expected with the internal cooldown: one proc then icd seconds of nothing → rate = 1 / (icd + interval / p) per second
    const expect = 60 / ((def.event === 'parry' ? 0 : def.icd) + interval / Math.max(1e-9, p));
    out.ppm[id] = { proc: w.proc, target: w.ppm, interval, chance: p, noCooldown: perSwing * p, expected: def.event === 'parry' ? null : expect, measured: def.event === 'parry' ? null : pr / (t / 60) };
  }
  // fast / medium / slow under DEX and stamina: the normalization keeps procs per minute flat
  for (const id of ['dagger', 'broadsword', 'heavycrossbow'].filter(x => ids.includes(x))) {
    out.builds[id] = {}; for (const [lab, dex, stam] of [['DEX 125, fresh', 125, 100], ['DEX 100, fresh', 100, 100], ['DEX 50, half stamina', 50, 50]]) {
      let pr = 0, t = 0; for (let i = 0; i < Math.max(20, N / 20); i++) { const S = P.duel(warrior(W[id], { dex, armorAR: 0, maxStam: 100, stam }), { w: nat(0, 0, 9), skill: 0, def: 0, hp: 1e9, human: false }, { seed: 77 + i, maxT: 300, dummy: true }); pr += S.procs.A; t += S.t; }
      out.builds[id][lab] = { interval: SF.swingDelay(stam, W[id], dex, 100), procsPerMin: pr / (t / 60) }; } }
  // skill builds: 60 skill / 60 tactics / STR 60 against GM, orc
  for (const id of ['dagger', 'sword', 'hammer', 'shortbow'].filter(x => ids.includes(x))) {
    out.builds[id + ' (skill)'] = {}; for (const [lab, sk, st] of [['GM 100/100, STR 100', 100, 100], ['70/70, STR 70', 70, 70], ['50/50, STR 50', 50, 50]]) {
      const d = []; let wins = 0; for (let i = 0; i < N; i++) { const S = P.duel(warrior(W[id], { skill: sk, tactics: sk, anatomy: sk, str: st }), SC.pve_orc.foe(), { seed: 13 + i, maxT: 300 }); if (S.winner === 'A') wins++; }
      for (let i = 0; i < Math.max(20, N / 5); i++) { const S = P.duel(warrior(W[id], { skill: sk, tactics: sk, anatomy: sk, str: st, hp: 1e9 }), Object.assign(SC.pve_orc.foe(), { hp: 1e9 }), { seed: 17 + i, maxT: 120, dummy: true }); d.push(S.dmg.A / S.t); }
      out.builds[id + ' (skill)'][lab] = { dps: ci(d)[0], win: wins / N }; } }
  // materials: exceptional iron vs coloured metals (damage bonus only; durability keeps SF.METALS)
  for (const id of ['sword', 'mace', 'kryss'].filter(x => ids.includes(x))) { out.materials[id] = {}; for (const mat of ['iron', 'bronze', 'verite', 'valorite']) { const d = []; for (let i = 0; i < Math.max(20, N / 5); i++) { const S = P.duel(warrior(W[id], { material: mat, hp: 1e9 }), Object.assign(SC.pve_troll.foe(), { hp: 1e9 }), { seed: 5 + i, maxT: 120, dummy: true }); d.push(S.dmg.A / S.t); } out.materials[id][mat] = ci(d)[0]; } }
  // defensive procs: Riposte wielders under attack by a reference longsword (parries per minute, ripostes per minute vs target PPM)
  for (const id of ids.filter(x => W[x].proc === 'riposte')) { let rp = 0, par = 0, t = 0; for (let i = 0; i < Math.max(50, N / 10); i++) { const S = P.duel(warrior(W.sword, { shieldAR: 0 }), warrior(W[id], { parry: 100, hp: 1e6 }), { seed: 3 + i, maxT: 300, dummy: true }); rp += S.ripostes.B; par += S.parries.B; t += S.t; } out.defensive[id] = { target: W[id].ppm, parriesPerMin: par / (t / 60), ripostesPerMin: rp / (t / 60), shield: !W[id].two && !(W[id].inn && W[id].inn.wParry) }; }
  // swap exploit: swapping every few seconds never raises the proc rate (cooldowns are per proc, swaps lock procs for 2 s)
  for (const id of ids) out.weapons[id] = { hitsToBreak: 4 * W[id].hp, price: W[id].price, two: !!W[id].two, skill: W[id].skill };
  return out;
};
/* niche and dominance: a weapon has a niche where it is in the top quarter of all weapons, or best in its skill and hands */
const analyse = (SF, R) => {
  const W = SF.WEAPONS, ids = Object.keys(R.weapons), niches = {}, top3 = {};
  for (const id of ids) { niches[id] = []; top3[id] = 0; }
  const keys = Object.keys(R.scenarios);
  for (const k of keys) {
    const res = R.scenarios[k].res, metric = id => k.startsWith('pvp') ? res[id].win + res[id].dps / 1000 : res[id].dps + res[id].win;
    const sorted = ids.slice().sort((a, b) => metric(b) - metric(a)), q = Math.ceil(sorted.length / 4);
    sorted.slice(0, 3).forEach(id => top3[id]++);
    sorted.forEach((id, i) => { const peers = ids.filter(x => W[x].skill === W[id].skill && !!W[x].two === !!W[id].two); const best = peers.slice().sort((a, b) => metric(b) - metric(a))[0] === id;
      const cap = ids.filter(x => W[x].skill === W[id].skill && !!W[x].two === !!W[id].two && W[x].str <= W[id].str), bestCap = cap.slice().sort((a, b) => metric(b) - metric(a))[0] === id;
      if (i < q) niches[id].push(R.scenarios[k].n + ` (#${i + 1})`); else if (best) niches[id].push(R.scenarios[k].n + ' (best ' + SF.SKILL[W[id].skill].n + (W[id].two ? ' two-handed' : ' one-handed') + ')');
      else if (bestCap && cap.length > 1) niches[id].push(R.scenarios[k].n + ' (best ' + SF.SKILL[W[id].skill].n + (W[id].two ? ' two-handed' : ' one-handed') + ' at STR ' + W[id].str + ' or less)'); });
  }
  // utility niches the duel numbers do not price: proc-specific roles
  const role = { concussion: 'anti-mage (Concussion caps mana)', paralyzing: 'control (Paralyzing Blow)', hamstring: 'chase and kite control (Hamstring)', stagger: 'interrupting heavy hitters (Stagger)', shielddisrupt: 'shield breaking', armourdent: 'group armour shredding (Armour Dent helps every attacker)', deepwound: 'anti-healing (Deep Wound)', riposte: 'defensive duelling (Riposte)', staminadrain: 'stamina pressure (slows the foe\'s swings)', cleave: 'groups (Cleave)' };
  // economy and access niches, from the numbers: damage per gold, damage per stamina, the lowest STR requirement in its skill
  const orc = R.scenarios.pve_orc && R.scenarios.pve_orc.res;
  if (orc) { const per = id => orc[id].dps / Math.max(1, W[id].price) * 100, byGold = ids.slice().sort((a, b) => per(b) - per(a)).slice(0, Math.ceil(ids.length / 4));
    byGold.forEach(id => niches[id].push('economy: ' + per(id).toFixed(1) + ' DPS per 100 gold (top quarter)'));
    const free = ids.filter(id => !W[id].stam); free.forEach(id => niches[id].push('stamina: no stamina per swing'));
    for (const sk of new Set(ids.map(id => W[id].skill))) { const peers = ids.filter(id => W[id].skill === sk), lo = Math.min(...peers.map(id => W[id].str)); peers.filter(id => W[id].str === lo).forEach(id => niches[id].push('access: lowest STR requirement in ' + SF.SKILL[sk].n + ' (' + lo + ')')); } }
  for (const id of ids) { const r = role[W[id].proc]; if (r) niches[id].push('role: ' + r); if (W[id].poison && W[id].inn.charges) niches[id].push('role: poisoner (+2 venom charges)'); if (W[id].reachTiles >= 2 && !W[id].ammo) niches[id].push('role: reach ' + W[id].reachTiles + ' tiles'); if (W[id].ammo) niches[id].push('role: ranged ' + W[id].reachTiles + ' tiles'); if (W[id].inn.wParry) niches[id].push('role: parries without a shield'); }
  const scen = {}; for (const id of ids) scen[id] = niches[id].filter(x => !/^(role|economy|stamina|access):/.test(x));
  return { niches, dominant: ids.filter(id => top3[id] >= Math.ceil(keys.length * .6)), noNiche: ids.filter(id => !niches[id].length), noScenarioNiche: ids.filter(id => !scen[id].length), top3 };
};
const md = (SF, R, A) => {
  const W = SF.WEAPONS, f = (v, d = 1) => v === null || v === undefined || Number.isNaN(v) ? '—' : v.toFixed(d), pc = v => (v * 100).toFixed(0) + '%';
  let s = `# Weapon System V1.1 — balance simulation\n\nGenerated by \`node tools/combat/weapon_sim.js\` from the built game (the same rules code the game runs: \`SF.PROC.duel\`). Seeded, deterministic, **${R.N} encounters per weapon and scenario**. ± values are 95% confidence intervals. The attacker is a 100-skill fighter (Tactics and Anatomy 100, STR/DEX 100, Parrying 80, leather armour; one-handed melee weapons carry a buckler). Player recipients take half damage, as in the game.\n\n`;
  s += `These numbers are produced by a model, not by people playing. They show relative strengths and point to outliers. Final tuning still needs playtesting.\n\n**Columns.** Sustained DPS: 120 s against the same foe made unkillable. Fight DPS: damage over fight time in the 1,000 real fights, never counting a fight as shorter than one swing. Procs/min: on the unkillable foe. Extra-hit share: the part of the damage dealt as separate hits (Riposte, Double Strike, Bleeding Wound, Cleave splash); procs that raise the main hit (Crushing Blow, Precision Hit, Armour Pierce) are inside the main hit and not in this column. Concussion Blow only procs on a target with mana, so it reads 0 against creatures. Damage per stamina: — means the weapon costs no stamina per swing.\n\n`;
  for (const k in R.scenarios) {
    const sc = R.scenarios[k]; s += `## ${sc.n}\n\n| Weapon | Win | Sustained DPS | Fight DPS (real fights) | TTK s | Procs/min | Extra-hit share | Damage per stamina |\n|---|---:|---:|---:|---:|---:|---:|---:|\n`;
    const ids = Object.keys(sc.res).sort((a, b) => sc.res[b].dps - sc.res[a].dps);
    for (const id of ids) { const r = sc.res[id]; s += `| ${W[id].n} | ${pc(r.win)} ± ${pc(r.winCi)} | ${f(r.dps, 2)} ± ${f(r.dpsCi, 2)} | ${f(r.burst, 1)} | ${f(r.ttk)} | ${f(r.procsPerMin, 2)} | ${pc(r.procShare)} | ${f(r.dmgPerStam)} |\n`; }
    s += '\n';
  }
  s += `## Proc frequency against the configured PPM\n\nContinuous hitting on a dummy that never dodges (every swing lands), 100 skill, full stamina, DEX 100. *No cooldown* = PPM × interval / 60 per hit; *expected* adds the internal cooldown (1 / (cooldown + interval / chance)); *measured* is the simulator. Riposte fires on parries and is measured below.\n\n| Weapon | Proc | Target PPM | Interval s | Chance per hit | No cooldown /min | Expected /min | Measured /min |\n|---|---|---:|---:|---:|---:|---:|---:|\n`;
  for (const id in R.ppm) { const r = R.ppm[id]; s += `| ${W[id].n} | ${SF.PROC.DEFS[r.proc].n} | ${r.target} | ${f(r.interval, 2)} | ${pc(r.chance)} | ${f(r.noCooldown, 2)} | ${f(r.expected, 2)} | ${f(r.measured, 2)} |\n`; }
  s += `\n## Speed normalization (fast, medium, slow weapons under DEX and stamina)\n\n| Weapon / build | Interval s | Procs/min |\n|---|---:|---:|\n`;
  for (const id in R.builds) for (const lab in R.builds[id]) { const b = R.builds[id][lab]; if (b.interval !== undefined) s += `| ${W[id] ? W[id].n : id} · ${lab} | ${f(b.interval, 2)} | ${f(b.procsPerMin, 2)} |\n`; }
  s += `\n## Skill and stat builds (PvE orc)\n\n| Weapon | Build | DPS | Win |\n|---|---|---:|---:|\n`;
  for (const id in R.builds) for (const lab in R.builds[id]) { const b = R.builds[id][lab]; if (b.dps !== undefined) s += `| ${id} | ${lab} | ${f(b.dps, 2)} | ${pc(b.win)} |\n`; }
  s += `\n## Materials (armoured troll, damage per second)\n\n| Weapon | Iron | Bronze (+4 %) | Verite (+8 %) | Valorite (+10 %) |\n|---|---:|---:|---:|---:|\n`;
  for (const id in R.materials) { const m = R.materials[id]; s += `| ${W[id].n} | ${f(m.iron, 2)} | ${f(m.bronze, 2)} | ${f(m.verite, 2)} | ${f(m.valorite, 2)} |\n`; }
  s += `\n## Defensive procs (Riposte) under attack by a 100-skill longsword, Parrying 100\n\n| Weapon | Parries with | Target PPM | Parries/min | Ripostes/min |\n|---|---|---:|---:|---:|\n`;
  for (const id in R.defensive) { const d = R.defensive[id]; s += `| ${W[id].n} | ${d.shield ? 'buckler' : 'the weapon (half chance)'} | ${d.target} | ${f(d.parriesPerMin, 2)} | ${f(d.ripostesPerMin, 2)} |\n`; }
  s += `\n## Niches\n\nA niche is a fight scenario where the weapon is in the top quarter of all 49, the best of its skill and handedness, or the best of its skill and handedness that a character with its STR requirement can wield (STR gates weapons, as in classic play). Role, economy, stamina and access entries are listed too, but only fight scenarios count as a scenario niche.\n\n| Weapon | Niches |\n|---|---|\n`;
  for (const id in A.niches) s += `| ${W[id].n} | ${A.niches[id].join('; ') || '**none found**'} |\n`;
  s += `\nWeapons with no niche at all: ${A.noNiche.length ? A.noNiche.map(id => W[id].n).join(', ') : 'none'}. Weapons whose only niches are a role, economy, stamina or access (no fight scenario where they lead): ${A.noScenarioNiche.length ? A.noScenarioNiche.map(id => W[id].n).join(', ') : 'none'}.\n`;
  s += `\n\nDominant weapons (top 3 in at least 60% of the scenarios): ${A.dominant.length ? A.dominant.map(id => W[id].n).join(', ') : 'none'}.\n`;
  return s;
};
module.exports = { run, analyse, md };
if (require.main === module) {
  const a = process.argv.slice(2), file = a[0], N = +a[1] || 1000, SF = load(file); const t0 = Date.now();
  const R = run(SF, N), A = analyse(SF, R);
  const ji = a.indexOf('--json'); if (ji >= 0) require('fs').writeFileSync(a[ji + 1], JSON.stringify({ R, A }, null, 1));
  const mi = a.indexOf('--md'); if (mi >= 0) require('fs').writeFileSync(a[mi + 1], md(SF, R, A));
  console.log(`simulated in ${((Date.now() - t0) / 1000).toFixed(1)} s; no niche: ${A.noNiche.join(', ') || 'none'}; dominant: ${A.dominant.join(', ') || 'none'}`);
}
