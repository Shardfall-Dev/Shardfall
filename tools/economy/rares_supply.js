#!/usr/bin/env node
/* The realm's supply of rare finds (docs/design/RARE_DROPS_PLAN.md §3.3): what the tables in src/furniture.js (SF.RARES.DROPS) give one
   player an hour and the whole realm a month, counted exactly (DROPS.odds and .steps, no luck in it) from the committed world export.
     node tools/economy/rares_supply.js
   ALWAYS, exit 1 when: a tier is outside its band for an hour's fighting, or a table holds anything but a cosmetic rare (gold, gear, a
   thing with a stat, a recipe or a keeper's price).
   BEFORE SWITCHING ON (exit 1 only once DROPS.ON is true, listed until then): no find may come more often than its tier's limit a
   month over every source together, and every tier a source rolls needs something of that tier to give. */
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

/* The plan's guesses about a launch realm, to be replaced by what the live realm shows. */
const REALM = {
  fighters: 60,                       // 150 online, 40 % of them fighting
  kills: 80,                          // an hour each
  spread: [.30, .45, .20, .05],       // kills by difficulty band (DROPS.BANDS); inside a band, by how many of each kind the world keeps
  dungeon: .15,                       // of those kills, in a dungeon, shared evenly over the six and over their three depths (not in the plan)
  chests: [0, .5, .25],               // opened an hour by each fighter, by chest tier (not in the plan)
  digs: 40,                           // treasure chests dug a day, evenly over map levels 1-5 (not in the plan)
  bossUp: 1                           // share of the day a boss is killed the moment it is back: 1 is the most the world can give
};
const BANDS = { 1: [.2, .5], 2: [.02, .05], 3: [0, .002] };   // finds an hour of fighting, by tier (plan §3.3)
/* most of one item a realm may see a month, over every source. Ultra is the plan's; the others are twice the plan's estimate. */
const LIMIT = { 1: 400, 2: 60, 3: 5 };
const POWER = ['slot', 'dmg', 'ar', 'arm', 'fam', 'heal', 'charges', 'spell', 'wear', 'stack'];

function model(SF, pop, R) {
  R = R || REALM; const D = SF.RARES.DROPS, day = R.fighters * R.kills * 24, who = 'player';
  const live = {}; for (const s of pop.spawners) live[s.type] = (live[s.type] || 0) + s.max;
  const bandOf = d => D.BANDS.findIndex(b => d.diff < b[0]);
  const kinds = Object.keys(live).filter(k => live[k] > 0 && pop.species[k] && !pop.species[k].boss), total = [0, 0, 0, 0];
  for (const k of kinds) total[bandOf(pop.species[k])] += live[k];
  const sources = [], put = (name, n, src, ctx) => sources.push({ name, n, src, ctx: Object.assign({ who }, ctx) });
  const dens = Object.keys(SF.RARES.POOL).filter(k => k !== 'winter'), depths = Object.keys(D.DEPTH);
  for (const type of kinds) {
    const d = pop.species[type], b = bandOf(d), n = day * R.spread[b] * live[type] / total[b];
    put('creatures', n * (1 - R.dungeon), 'kill', { type, d });
    for (const dungeon of dens) for (const depth of depths) put('creatures in dungeons', n * R.dungeon / dens.length / depths.length, 'kill', { type, d, dungeon, depth });
  }
  const bosses = [];
  for (const type of Object.keys(live)) { const d = pop.species[type]; if (d && d.boss && d.resp > 0 && live[type]) { const n = 86400 / d.resp * live[type] * R.bossUp; bosses.push({ type, n }); put('bosses', n, 'kill', { type, d }); } }
  R.chests.forEach((n, tier) => put('chests', n * R.fighters * 24, 'chest', { tier }));
  for (let level = 1; level <= 5; level++) put('dug treasure', R.digs / 5, 'treasure', { level });
  const items = {}, by = {};
  for (const s of sources) {
    const o = D.odds(s.src, s.ctx), w = by[s.name] = by[s.name] || { n: 0, finds: 0 }; w.n += s.n;
    for (const id of Object.keys(o)) { items[id] = (items[id] || 0) + s.n * o[id] * 30; w.finds += s.n * o[id]; }
  }
  /* an hour's fighting, by tier: the bands' own chances, whether or not the item exists yet */
  const hour = { 1: 0, 2: 0, 3: 0 }; D.BANDS.forEach((b, i) => b[1].forEach((c, g) => { hour[g + 1] += R.kills * R.spread[i] * c; }));
  return { D, day, hour, items, by, bosses, sources };
}

/* faults: broken now. blockers: what stands between these tables and switching them on */
function check(SF, pop, R) {
  const m = model(SF, pop, R), D = m.D, faults = [], blockers = [];
  for (const g of [1, 2, 3]) if (!(m.hour[g] >= BANDS[g][0] && m.hour[g] <= BANDS[g][1])) faults.push(`${D.GRADES[g]}: ${m.hour[g].toFixed(4)} an hour of fighting, outside ${BANDS[g].join('-')}`);
  const pools = [].concat(...Object.values(SF.RARES.POOL), ...Object.values(D.FAMILY), ...Object.values(D.REGIONS), D.CAMPS);
  for (const id of new Set(pools)) {
    const d = SF.ITEMS[id];
    if (!d) { faults.push(id + ': no such item'); continue; }
    if (!D.grade(id)) faults.push(id + ': has no tier');
    if (id === 'gold' || !d.rare || !d.nosell || SF.PRICES[id] !== 0) faults.push(id + ': a keeper would pay for it');
    if ((SF.RECIPE && SF.RECIPE[id]) || SF.EQ.isGear(id) || POWER.some(k => d[k] !== undefined)) faults.push(id + ': is gear, has a stat or can be made');
  }
  const over = {}; for (const id of Object.keys(m.items)) { const g = D.grade(id); if (m.items[id] > LIMIT[g]) (over[g] = over[g] || []).push(id); }
  for (const g of Object.keys(over)) blockers.push(`${over[g].length} finds of tier "${D.GRADES[g]}" come more than ${LIMIT[g]} times a month, the most ${Math.round(Math.max(...over[g].map(id => m.items[id])))}`);
  for (const g of [2, 3]) if (!pools.some(id => D.grade(id) === g)) blockers.push(`nothing is "${D.GRADES[g]}" yet, so that roll gives a plain rare`);
  /* a boss's ultra is its own (plan §4.4): one item for one boss */
  const busy = m.bosses.map(b => [b.type, b.n * 30 * D.BOSS[2]]).filter(b => b[1] > LIMIT[3]);
  if (busy.length) blockers.push(`a boss's own ultra would come more than ${LIMIT[3]} times a month if it is always killed on return: ` + busy.map(b => `${b[0]} ${b[1].toFixed(1)}`).join(', '));
  return Object.assign(m, { faults, blockers });
}
module.exports = { REALM, BANDS, LIMIT, model, check };

if (require.main === module) {
  const SF = require(path.join(ROOT, 'shared', 'game-rules-adapter')).load().SF, pop = require(path.join(ROOT, 'server', 'data', 'population.json'));
  const r = check(SF, pop), D = r.D;
  console.log(`rare finds are switched ${D.ON ? 'ON' : 'OFF'}; ${Math.round(r.day)} kills a day on the realm\n`);
  for (const g of [1, 2, 3]) console.log(`  ${D.GRADES[g].padEnd(11)} one per ${(1 / r.hour[g]).toFixed(g === 1 ? 1 : 0)} h of fighting   (${r.hour[g].toFixed(4)} an hour, allowed ${BANDS[g].join('-')})`);
  console.log('\n  source                     a day   finds a day'); for (const k of Object.keys(r.by)) console.log(`  ${k.padEnd(22)} ${String(Math.round(r.by[k].n)).padStart(9)} ${r.by[k].finds.toFixed(1).padStart(13)}`);
  console.log('\n  item                            tier  a month'); for (const [id, n] of Object.entries(r.items).sort((a, b) => b[1] - a[1])) console.log(`  ${id.padEnd(32)} ${D.grade(id)}  ${n.toFixed(1).padStart(8)}`);
  /* the season's own dice, on today whether or not the roll is */
  const C = SF.RARES.CH, w = r.sources.filter(s => s.src === 'kill' && !s.ctx.d.boss && s.ctx.d.diff >= C.winterDiff).reduce((a, s) => a + s.n, 0) * C.winter;
  console.log(`\n  for comparison, Hearthwake's own live roll: ${Math.round(w)} winter rares a day at these numbers (not judged here)`);
  if (r.blockers.length) console.log('\nbefore switching on:\n' + r.blockers.map(b => '  - ' + b).join('\n'));
  if (r.faults.length) console.log('\nBROKEN:\n' + r.faults.map(b => '  - ' + b).join('\n'));
  const bad = r.faults.length || (D.ON && r.blockers.length); console.log(bad ? '\nFAIL' : '\nok'); process.exit(bad ? 1 : 0);
}
