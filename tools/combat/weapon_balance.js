// Weapon balance scorecard (Weapon Balance v2, docs/combat/WEAPON_BALANCE_V2.md): measures every weapon in SF.WEAPON_ROWS in the
// named situations of the design and checks the owner's balance targets (B1–B9 in the doc). Pure rules code: SF.PROC.duel (the engine
// tools/combat/weapon_sim.js and the matrix panel use), so damage, armour, parry, procs, bleeds, venom and gear follow the game exactly.
//   node tools/combat/weapon_balance.js Shardfall_vX.html [--n 60] [--json out.json] [--md out.md]
// --n: runs per weapon and situation (sustained runs are 120 s each against a foe that cannot die; duels are whole fights).
// Seeded and deterministic: a rerun prints the same numbers. Exit code 1 when a target fails (the reduced test in tests/procs.test.js
// runs a smaller pass of the same checks).
const load = require('./load.js');
const SEED = 520000;
const mean = xs => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const median = xs => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };

/* the people in the situations. Armour is what a full suit gives on every body region (SF.EQ.regionArmor): leather 12, iron plate 30,
   exceptional valorite plate 43 (QA III #506). Every fighter is GM: weapon skill, Tactics, Anatomy 100, STR and DEX 100, Parrying 80. */
const fighter = (SF, w, o) => Object.assign({ w, skill: 100, tactics: 100, anatomy: 100, str: 100, dex: 100, maxStam: 100, hp: 100, parry: 80, human: true, mana: 0,
  armorAR: 12, cls: 'leather', shieldAR: SF.WEAPON_SHIELD ? SF.WEAPON_SHIELD(w) : (!w.two && !w.ammo && !(w.inn && w.inn.wParry) ? SF.SHIELD_AR.buckler : 0) }, o || {});
const nat = (SF, lo, hi, int) => ({ id: 'natural', dmg: [lo, hi], int, proc: null, ppm: 0, types: SF.parseTypes('C10'), inn: {}, reach: 1.5, stam: 0 });
const SITUATIONS = SF => ({
  pve_armoured: { n: 'PvE, armoured creature (troll: def 70, AR 20)', foe: () => ({ w: nat(SF, 14, 22, 2.6), skill: 75, def: 70, armorAR: 20, cls: 'none', human: false }) },
  pve_soft:     { n: 'PvE, lightly armoured creature (orc: def 55, AR 9)', foe: () => ({ w: nat(SF, 9, 14, 2.2), skill: 60, def: 55, armorAR: 9, cls: 'none', human: false }) },
  pve_beast:    { n: 'PvE, beast (dire wolf: def 70, AR 4)', foe: () => ({ w: nat(SF, 8, 12, 1.6), skill: 70, def: 70, armorAR: 4, cls: 'none', human: false, beast: true }) },
  pve_group:    { n: 'PvE, a pack of three orcs (damage to all three)', foe: () => ({ w: nat(SF, 9, 14, 2.2), skill: 60, def: 55, armorAR: 9, cls: 'none', human: false }), opts: { extraFoes: 2 } },
  pve_venom:    { n: 'PvE, troll, greater poison on the blade', foe: () => ({ w: nat(SF, 14, 22, 2.6), skill: 75, def: 70, armorAR: 20, cls: 'none', human: false }), opts: { venom: 3 } },
  pvp_cloth:    { n: 'PvP, mage in cloth (Wrestling 80, AR 3, no shield)', foe: () => fighter(SF, SF.WEAPONS.unarmed, { skill: 80, armorAR: 3, cls: 'cloth', shieldAR: 0, parry: 0, mana: 100, maxMana: 100 }) },
  pvp_leather:  { n: 'PvP, longsword fighter in leather (AR 12) with a buckler', foe: () => fighter(SF, SF.WEAPONS.sword, { armorAR: 12, cls: 'leather' }) },
  pvp_chase:    { n: 'PvP, chasing a leather fighter who keeps breaking away (out of reach 30% of the time)', foe: () => fighter(SF, SF.WEAPONS.sword, { armorAR: 12, cls: 'leather' }), opts: { move: .3 } },
  pvp_plate:    { n: 'PvP, war mace fighter in iron plate (AR 30) with a buckler', foe: () => fighter(SF, SF.WEAPONS.warmace, { armorAR: 30, cls: 'plate' }) },
  pvp_valorite: { n: 'PvP, the same in exceptional valorite plate (AR 43)', foe: () => fighter(SF, SF.WEAPONS.warmace, { armorAR: 43, cls: 'plate' }) },
  pvp_venom:    { n: 'PvP, plate fighter, deadly poison on the blade', foe: () => fighter(SF, SF.WEAPONS.warmace, { armorAR: 30, cls: 'plate' }), opts: { venom: 4 } } });
const PANEL = ['broadsword', 'sword', 'executionersaxe', 'kryss', 'spear', 'warmace', 'hammer', 'heavycrossbow'];
const TOOLS = ['hatchet', 'pickaxe', 'crook', 'knife'];   // cat 'tool': no quality, a trade first (the skinning knife, the crook, the axes of the trades)
const LIGHT = ['dagger', 'butcherknife', 'sai', 'club'];   // the light class: cheap, fast, poison or parry carriers (their own single-target band)

/* one weapon in one situation: the damage it deals per second over 120 s against a foe that cannot die */
function sustained(SF, w, sit, n, seed, gear) {
  const P = SF.PROC, out = []; let poison = 0;
  for (let i = 0; i < n; i++) {
    const foe = Object.assign(sit.foe(), { hp: 1e9 }), me = fighter(SF, w, Object.assign({ hp: 1e9 }, gear || {}));
    const S = P.duel(me, foe, Object.assign({ seed: seed + i * 7919, maxT: 120, dummy: true }, sit.opts || {}));
    out.push((S.dmg.A + (S.cleaveDmg || 0)) / S.t); poison += (S.poisonDmg || 0) / S.t;
  }
  return { dps: mean(out), poison: poison / n };
}
/* burst: what lands in the first 5 seconds of a fight against the leather fighter (the alpha strike, the halberd's opening) */
function burst(SF, w, n, seed) {
  const P = SF.PROC, out = []; const S0 = SITUATIONS(SF).pvp_leather;
  for (let i = 0; i < n; i++) { const S = P.duel(fighter(SF, w, { hp: 1e9 }), Object.assign(S0.foe(), { hp: 1e9 }), { seed: seed + i * 104729, maxT: 5, dummy: true }); out.push(S.dmg.A); }
  return mean(out);
}
/* defence: damage per second the wielder takes from a GM longsword (both in leather; the wielder carries a buckler where its weapon allows) */
function defence(SF, w, n, seed) {
  const P = SF.PROC, out = [];
  for (let i = 0; i < n; i++) { const S = P.duel(fighter(SF, w, { hp: 1e9 }), fighter(SF, SF.WEAPONS.sword, { hp: 1e9 }), { seed: seed + i * 7907, maxT: 120, dummy: true }); out.push(S.dmg.B / S.t); }
  return mean(out);
}
/* the duel panel (the QA III matrix definition): whole fights, 100 HP each, both GM with Parrying 80 and a buckler where legal */
function panel(SF, w, n, seed) {
  const P = SF.PROC, W = SF.WEAPONS, r = {};
  for (const armor of ['leather', 'plate']) { r[armor] = {};
    PANEL.forEach((op, j) => { let a = 0; for (let k = 0; k < n; k++) { const ar = armor === 'plate' ? 30 : 12;
      const S = P.duel(fighter(SF, w, { armorAR: ar, cls: armor }), fighter(SF, W[op], { armorAR: ar, cls: armor }), { seed: seed + j * 7919 + k * 13 + (armor === 'plate' ? 1e7 : 0), maxT: 300 });
      if (S.winner === 'A') a++; else if (S.winner === 'draw' || !S.winner) a += .5; }
      r[armor][op] = a / n; }); }
  return r;
}
/* the gear gap: the same weapon from plain iron (or pine) to the best exceptional material, PvE troll and PvP plate */
function gearGap(SF, id, n, seed) {
  const W = SF.WEAPONS, w = W[id], it = Object.values(SF.ITEMS).find(d => d.wpn === id), prim = it && it.prim, sit = SITUATIONS(SF);
  if (prim !== 'metal' && prim !== 'wood') return null;
  const mats = prim === 'metal' ? SF.METALS.map(a => a[0]) : SF.WOODS.map(a => a[0]), base = mats[0], r = { prim, mats: {} };
  const plain = { pve: sustained(SF, w, sit.pve_armoured, n, seed, { material: base, quality: 'normal' }).dps, pvp: sustained(SF, w, sit.pvp_plate, n, seed + 1, { material: base, quality: 'normal' }).dps };
  for (const m of mats) for (const q of ['normal', 'exceptional']) {
    const g = { material: m, quality: q }, pve = sustained(SF, w, sit.pve_armoured, n, seed, g).dps, pvp = sustained(SF, w, sit.pvp_plate, n, seed + 1, g).dps;
    r.mats[m + '/' + q] = { pve: pve / plain.pve, pvp: plain.pvp > 0 ? pvp / plain.pvp : null }; }
  r.best = Object.entries(r.mats).filter(([k]) => k.endsWith('/exceptional')).reduce((a, [k, v]) => v.pve > a[1].pve ? [k, v] : a, ['', { pve: 0 }]);
  return r;
}

function run(SF, o) {
  const W = SF.WEAPONS, ids = SF.WEAPON_ROWS.map(r => r[0]).filter(id => !o.only || o.only.includes(id)),   /* o.only: these weapons; o.sits: these situations only */ sit = SITUATIONS(SF), n = o.n, R = { n, ids, sit: {}, w: {} };
  for (const k in sit) R.sit[k] = sit[k].n;
  ids.forEach((id, i) => {
    const w = W[id], x = {};
    for (const k in sit) { if (o.sits && !o.sits.includes(k)) continue; const s = sustained(SF, w, sit[k], n, SEED + i * 1000 + Object.keys(sit).indexOf(k) * 50000); x[k] = s.dps; if (k.endsWith('venom')) x[k + '_poison'] = s.poison; }
    x.economy = (x.pve_soft + x.pvp_leather) / 2 / Math.max(1, w.price) * 100;   // damage per second per 100 gold: what a lost weapon costs under full loot
    if (o.sits) { R.w[id] = x; return; }
    x.burst = burst(SF, w, n * 4, SEED + 3 + i * 1000); x.defence = defence(SF, w, n, SEED + 5 + i * 1000);
    x.panel = o.duels ? panel(SF, w, o.duels, SEED + 7 + i * 100003) : null;
    if (x.panel) for (const a of ['leather', 'plate']) x['win_' + a] = mean(PANEL.filter(op => op !== id).map(op => x.panel[a][op]));
    R.w[id] = x;
  });
  if (o.gear) { R.gear = {}; for (const id of o.gear) R.gear[id] = gearGap(SF, id, n, SEED + 11 + ids.indexOf(id) * 1000); }
  return R;
}

/* ---------------- the targets (docs/combat/WEAPON_BALANCE_V2.md §3); each returns { id, ok, text, rows } ---------------- */
const AXES = ['pve_armoured', 'pve_soft', 'pve_beast', 'pve_group', 'pve_venom', 'pvp_cloth', 'pvp_leather', 'pvp_chase', 'pvp_plate', 'pvp_valorite', 'pvp_venom', 'burst', 'defence', 'economy'];
const better = (k, a, b) => k === 'defence' ? a < b : a > b;          // defence is damage taken: lower is better
const groupOf = (SF, id) => { const w = SF.WEAPONS[id]; return w.skill + (w.ammo ? '' : w.two ? '/2h' : '/1h'); };
function targets(SF, R, T) {
  const W = SF.WEAPONS, ids = R.ids, X = R.w, out = [], fighting = ids.filter(id => !TOOLS.includes(id)), med = k => median(fighting.map(id => X[id][k]));
  const add = (id, ok, text, rows) => out.push({ id, ok, text, rows: rows || [] });
  // B1 single-target spread: PvE armoured DPS, every fighting weapon within [lo, hi] × the median; tools at least toolLo
  { const m = med('pve_armoured'), bad = []; for (const id of ids) { const r = X[id].pve_armoured / m, lo = TOOLS.includes(id) ? T.toolLo : LIGHT.includes(id) ? T.lightLo : T.pveLo; if (r < lo || r > T.pveHi) bad.push(`${W[id].n} ${r.toFixed(2)}`); }
    add('B1', !bad.length, `PvE single-target DPS within ${T.pveLo}–${T.pveHi} × the median (light class ≥ ${T.lightLo}, tools ≥ ${T.toolLo})`, bad); }
  // B2 nothing is useless against plate: PvP plate DPS ≥ plateLo × median for every weapon; with deadly poison the poison weapons reach venomLo
  { const m = med('pvp_plate'), bad = []; for (const id of ids) { const r = X[id].pvp_plate / m, rv = X[id].pvp_venom / m; if (r < T.plateLo && !(W[id].poison && rv >= T.venomLo)) bad.push(`${W[id].n} ${r.toFixed(2)} (poisoned ${rv.toFixed(2)})`); }
    add('B2', !bad.length, `PvP plate DPS ≥ ${T.plateLo} × the median, or ≥ ${T.venomLo} with deadly poison for a blade that carries it`, bad); }
  // B3 the duel panel: no weapon wins more than winHi or less than winLo of its duels on average, in either armour
  if (X[ids[0]].panel) { const bad = []; for (const id of ids) for (const a of ['leather', 'plate']) { const v = X[id]['win_' + a]; if (v > T.winHi || (v < T.winLo && !TOOLS.includes(id))) bad.push(`${W[id].n} ${a} ${(v * 100).toFixed(0)}%`); }
    add('B3', !bad.length, `mean duel-panel win rate within ${T.winLo * 100}–${T.winHi * 100}% in leather and in plate (tools exempt below)`, bad); }
  // B4 not strictly dominated: no weapon is worse than another of its skill and handedness, needing no more STR, on every axis (margin T.pareto)
  { const bad = []; for (const id of ids) for (const o of ids) { if (o === id || groupOf(SF, o) !== groupOf(SF, id) || W[o].str > W[id].str) continue;
      if (AXES.every(k => k === 'defence' ? X[o][k] < X[id][k] * (1 - T.pareto) : X[o][k] > X[id][k] * (1 + T.pareto) || (X[o][k] === 0 && X[id][k] === 0 && false))) bad.push(`${W[id].n} < ${W[o].n}`); }
    add('B4', !bad.length, `no weapon strictly dominated within its skill and hands (every situation worse by more than ${T.pareto * 100}%)`, bad); }
  // B5 a niche for everyone: in the top 3 of its skill and hands in at least one situation, or within T.nicheTol of the best there
  { const bad = [], niches = {}; for (const id of ids) { const peers = ids.filter(o => groupOf(SF, o) === groupOf(SF, id)); niches[id] = [];
      for (const k of AXES) { if (k.endsWith('venom') && !W[id].poison) continue; const ord = peers.slice().sort((a, b) => better(k, X[a][k], X[b][k]) ? -1 : 1), rank = ord.indexOf(id);
        if (rank < 3) niches[id].push(k + ' #' + (rank + 1)); }
      if (!niches[id].length && !TOOLS.includes(id)) bad.push(W[id].n); }
    R.niches = niches; add('B5', !bad.length, 'every weapon in the top 3 of its skill and hands in at least one situation (tools: their trade is the niche)', bad); }
  // B6 no weapon dominant: the single best of its skill and hands (groups of 5 or more) in at most domMax of the situations
  { const bad = []; for (const id of ids) { const peers = ids.filter(o => groupOf(SF, o) === groupOf(SF, id)); if (peers.length < 5) continue; const c = (R.niches[id] || []).filter(x => x.endsWith('#1')).length, of = AXES.length;
      if (c / of > T.domMax) bad.push(`${W[id].n} ${c}/${of}`); }
    add('B6', !bad.length, `no weapon the single best of its skill and hands (groups of 5 or more) in more than ${T.domMax * 100}% of the situations`, bad); }
  // B7 the gear gap (full loot): the best exceptional material over plain iron or pine
  if (R.gear) { const bad = []; for (const id in R.gear) { const g = R.gear[id]; if (!g) continue; const b = g.best[1]; if (b.pve > 1 + T.gearPve || b.pvp > 1 + T.gearPvp) bad.push(`${W[id].n} ${g.best[0]} PvE ×${b.pve.toFixed(2)} PvP plate ×${(b.pvp || 0).toFixed(2)}`);
      const steps = (g.prim === 'metal' ? SF.METALS : SF.WOODS).map(a => a[0]).map(m => g.mats[m + '/normal'].pve); for (let i = 1; i < steps.length; i++) if (steps[i] < steps[i - 1] - .02 && (g.prim === 'metal' ? SF.METALS : SF.WOODS)[i][3] > (g.prim === 'metal' ? SF.METALS : SF.WOODS)[i - 1][3]) bad.push(`${W[id].n}: a harder material hits softer`);
      const top = g.prim === 'metal' ? ['valorite', 'mithril'] : ['heartwood', 'bloodwood', 'frostwood'], best = Math.max(...Object.values(g.mats).map(v => v.pve));
      for (const m of top) if (g.mats[m + '/exceptional'].pve < best - .03) bad.push(`${W[id].n}: ${m} is not a top material`);
      if (Math.max(...steps) < 1 + T.matMin) bad.push(`${W[id].n}: materials add less than ${T.matMin * 100}%`); }
    add('B7', !bad.length, `gear gap: best exceptional material ≤ +${T.gearPve * 100}% PvE and ≤ +${T.gearPvp * 100}% PvP plate over plain; harder materials never weaker; top-tier metals and woods equal; materials add ≥ +${T.matMin * 100}%`, bad); }
  return out;
}
const TARGETS = { pveLo: .75, pveHi: 1.3, lightLo: .6, toolLo: .5, plateLo: .35, venomLo: .7, winLo: .2, winHi: .75, pareto: .03, domMax: .5, gearPve: .33, gearPvp: .45, matMin: .05 };

const f = (v, d = 2) => v === null || v === undefined || Number.isNaN(v) ? '—' : v.toFixed(d);
function md(SF, R, V, title) {
  const W = SF.WEAPONS, ids = R.ids, X = R.w, fighting = ids.filter(id => !TOOLS.includes(id));
  let s = `# ${title || 'Weapon balance scorecard'}\n\nGenerated by \`node tools/combat/weapon_balance.js\` (${R.n} sustained runs of 120 s per weapon and situation${R.w[ids[0]].panel ? ', duel panel' : ''}). Seeded and deterministic. Every fighter is GM (weapon skill, Tactics, Anatomy 100, STR and DEX 100, Parrying 80), with plain iron or pine at normal quality. DPS is damage per second against a foe that cannot die; *defence* is the damage per second the wielder takes from a GM longsword (lower is better).\n\n`;
  s += `## Targets\n\n| | Target | Result | Out of band |\n|---|---|---|---|\n`;
  for (const t of V) s += `| ${t.id} | ${t.text} | ${t.ok ? 'pass' : '**fail**'} | ${t.rows.slice(0, 12).join('; ') || '—'} |\n`;
  s += `\n## Per weapon\n\n| Weapon | Skill | Hands | PvE troll | PvE orc | Beast | Pack of 3 | Troll, poisoned | Mage | Leather | Chase | Plate | Valorite plate | Plate, poisoned | Burst 5 s | Damage taken | Win leather | Win plate |\n|---|---|---|${'---:|'.repeat(16)}\n`;
  for (const id of ids) { const x = X[id]; s += `| ${W[id].n} | ${SF.SKILL[W[id].skill].n} | ${W[id].ammo ? 'bow' : W[id].two ? 2 : 1} | ${f(x.pve_armoured)} | ${f(x.pve_soft)} | ${f(x.pve_beast)} | ${f(x.pve_group)} | ${f(x.pve_venom)} | ${f(x.pvp_cloth)} | ${f(x.pvp_leather)} | ${f(x.pvp_chase)} | ${f(x.pvp_plate)} | ${f(x.pvp_valorite)} | ${f(x.pvp_venom)} | ${f(x.burst, 1)} | ${f(x.defence)} | ${x.panel ? (x.win_leather * 100).toFixed(0) + '%' : '—'} | ${x.panel ? (x.win_plate * 100).toFixed(0) + '%' : '—'} |\n`; }
  s += `\nMedians of the ${fighting.length} fighting weapons (tools left out): ` + ['pve_armoured', 'pvp_leather', 'pvp_plate'].map(k => `${k} ${f(median(fighting.map(id => X[id][k])))}`).join(', ') + '.\n';
  if (R.niches) { s += `\n## Where each weapon is a top-3 pick in its skill and hands\n\n| Weapon | Situations |\n|---|---|\n`; for (const id of ids) s += `| ${W[id].n} | ${R.niches[id].join(', ') || '**none**'} |\n`; }
  if (R.gear) { s += `\n## Gear gap (DPS relative to plain iron or pine, normal quality)\n\n| Weapon | Material | Normal PvE | Normal PvP plate | Exceptional PvE | Exceptional PvP plate |\n|---|---|---:|---:|---:|---:|\n`;
    for (const id in R.gear) { const g = R.gear[id]; if (!g) continue; for (const m of (g.prim === 'metal' ? SF.METALS : SF.WOODS).map(a => a[0])) { const a = g.mats[m + '/normal'], b = g.mats[m + '/exceptional']; s += `| ${W[id].n} | ${SF.MAT[m].n} | ×${f(a.pve)} | ×${f(a.pvp)} | ×${f(b.pve)} | ×${f(b.pvp)} |\n`; } } }
  return s;
}
module.exports = { run, targets, md, TARGETS, SITUATIONS, PANEL, TOOLS, LIGHT };
if (require.main === module) {
  const a = process.argv.slice(2), file = a[0], arg = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, SF = load(file), t0 = Date.now();
  const n = +arg('--n', 60), duels = +arg('--duels', 200), gear = arg('--gear', 'broadsword,dagger,hammer,kryss,mace,shortbow,heavycrossbow,quarterstaff').split(',').filter(Boolean);
  const R = run(SF, { n, duels, gear }), V = targets(SF, R, TARGETS);
  const ji = a.indexOf('--json'); if (ji >= 0) require('fs').writeFileSync(a[ji + 1], JSON.stringify({ R, V }, null, 1));
  const mi = a.indexOf('--md'); if (mi >= 0) require('fs').writeFileSync(a[mi + 1], md(SF, R, V, arg('--title')));
  for (const t of V) console.log(`${t.id} ${t.ok ? 'pass' : 'FAIL'}: ${t.text}${t.rows.length ? '\n    ' + t.rows.join('\n    ') : ''}`);
  console.log(`scorecard in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exitCode = V.every(t => t.ok) ? 0 : 1;
}
