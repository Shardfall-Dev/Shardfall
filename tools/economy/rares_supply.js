#!/usr/bin/env node
/* The realm's supply of rare finds (docs/design/RARE_DROPS_PLAN.md §3.3): what the tables in src/furniture.js (SF.RARES.DROPS) give one
   player an hour and the whole realm a month, counted exactly (DROPS.odds and .steps, no luck in it) from the committed world export.
     node tools/economy/rares_supply.js
   ALWAYS, exit 1 when: a tier is outside its band for an hour's fighting, or a table holds anything but a cosmetic rare (gold, gear, a
   thing with a stat, a recipe or a keeper's price).
   BEFORE SWITCHING ON (exit 1 only once DROPS.ON is true, listed until then): no find may come more often than its tier's limit a
   month over every source together, and every tier needs finds of its own wherever it is rolled. */
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

/* The plan's guesses about a launch realm, to be replaced by what the live realm shows. */
const REALM = {
  fighters: 60,                       // 150 online, 40 % of them fighting
  kills: 80,                          // an hour each
  spread: [.30, .45, .20, .05],       // kills by difficulty band (DROPS.BANDS); inside a band, by how many creatures each of the world's spawners keeps
  chests: [0, .5, .25],               // opened an hour by each fighter, by chest tier (not in the plan)
  digs: 40,                           // treasure chests dug a day, evenly over map levels 1-5 (not in the plan)
  caches: 1,                          // share of the wild places' caches (shared/wildplaces.js) taken the moment they are full: 1 is the most the world can give
  bossUp: 1                           // share of the day a boss is killed the moment it is back: 1 is the most the world can give
};
const BANDS = { 1: [.2, .5], 2: [.02, .05], 3: [0, .002] };   // finds an hour of fighting, by tier (plan §3.3)
/* most of one item a realm may see a month, over every source. Ultra is the plan's; the others are twice the plan's estimate. */
const LIMIT = { 1: 400, 2: 60, 3: 5 };
const WP = require('../../shared/wildplaces');   // the wild places: their named foes and caches
const POWER = ['slot', 'dmg', 'ar', 'arm', 'fam', 'heal', 'charges', 'spell', 'wear', 'stack'];

function model(SF, pop, R) {
  R = R || REALM; const D = SF.RARES.DROPS, day = R.fighters * R.kills * 24, who = 'player';
  const bandOf = d => D.BANDS.findIndex(b => d.diff < b[0]), total = [0, 0, 0, 0];
  const live = pop.spawners.filter(s => s.max > 0 && pop.species[s.type]), wild = live.filter(s => !pop.species[s.type].boss && !WP.FOES[s.type]);
  for (const s of wild) total[bandOf(pop.species[s.type])] += s.max;
  const sources = [], put = (name, n, src, ctx) => sources.push({ name, n, src, ctx: Object.assign({ who }, ctx) });
  for (const { type, max, x, y } of wild) {
    const d = pop.species[type], b = bandOf(d);
    put(D.place(x, y).dungeon ? 'creatures in dungeons' : 'creatures of the wilds', day * R.spread[b] * max / total[b], 'kill', { type, d, x, y });
  }
  const bosses = [];
  for (const { type, max, x, y } of live) { const d = pop.species[type]; if (d.boss && d.resp > 0) { const n = 86400 / d.resp * max * R.bossUp; bosses.push({ type, n }); put('bosses', n, 'kill', { type, d, x, y }); } }
  /* a named foe is counted as a boss is, by how often it can be killed at all, not by a share of the hour's kills */
  for (const { type, max, x, y } of live) if (WP.FOES[type]) put('named foes', 86400 / pop.species[type].resp * max * R.bossUp, 'kill', { type, d: pop.species[type], x, y });
  R.chests.forEach((n, tier) => put('chests', n * R.fighters * 24, 'chest', { tier }));
  for (let level = 1; level <= 5; level++) put('dug treasure', R.digs / 5, 'treasure', { level });
  const items = {}, by = {}, short = { 2: [0, 0], 3: [0, 0] };   // short: the rolls a month of each tier, and those whose pool has nothing of it
  for (const s of sources) {
    for (const st of D.steps(s.src, s.ctx)) for (const g of [2, 3]) { const n = s.n * st.ch[g - 1] * 30; short[g][0] += n; if (!st.pool.some(id => D.grade(id) === g)) short[g][1] += n; }
    const o = D.odds(s.src, s.ctx), w = by[s.name] = by[s.name] || { n: 0, finds: 0 }; w.n += s.n;
    for (const id of Object.keys(o)) { items[id] = (items[id] || 0) + s.n * o[id] * 30; w.finds += s.n * o[id]; }
  }
  /* the wild places' caches: now and then one of their region's plain rares (WP.items) */
  { const n = 86400 / ((WP.CFG.again[0] + WP.CFG.again[1]) / 2) * R.caches, w = by["wild places' caches"] = { n: 0, finds: 0 };
    for (const s of WP.SITES) { const l = (D.REGIONS[D.place(s.x, s.y).region] || []).filter(id => D.grade(id) === 1); w.n += n; if (l.length) w.finds += n * WP.CACHE.rare; for (const id of l) items[id] = (items[id] || 0) + n * WP.CACHE.rare * 30 / l.length; } }
  /* an hour's fighting, by tier: the bands' own chances, whether or not the item exists yet */
  const hour = { 1: 0, 2: 0, 3: 0 }; D.BANDS.forEach((b, i) => b[1].forEach((c, g) => { hour[g + 1] += R.kills * R.spread[i] * c; }));
  return { D, day, hour, items, by, bosses, sources, short };
}

/* faults: broken now. blockers: what stands between these tables and switching them on */
function check(SF, pop, R) {
  const m = model(SF, pop, R), D = m.D, faults = [], blockers = [];
  for (const g of [1, 2, 3]) if (!(m.hour[g] >= BANDS[g][0] && m.hour[g] <= BANDS[g][1])) faults.push(`${D.GRADES[g]}: ${m.hour[g].toFixed(4)} an hour of fighting, outside ${BANDS[g].join('-')}`);
  const pools = [].concat(...Object.values(SF.RARES.POOL), ...Object.values(D.DENS), ...Object.values(D.FAMILY), ...Object.values(D.REGIONS), D.CAMPS);
  for (const id of new Set(pools)) {
    if (D.cloth(id)) {   // a rare colour: plain cloth, no better than the tailor's, and no keeper pays for it
      const it = D.take({ v: 1, id }), same = SF.EQ.make(it.id, { origin: 'loot' });
      if (SF.npcSellRefusal(it) === null) faults.push(id + ': a keeper would pay for it');
      if (it.magic || it.charm || Object.keys(same).some(k => k !== 'uid' && same[k] !== it[k])) faults.push(id + ': is more than the plain piece');
      continue;
    }
    const d = SF.ITEMS[id];
    if (!d) { faults.push(id + ': no such item'); continue; }
    if (!D.grade(id)) faults.push(id + ': has no tier');
    if (id === 'gold' || !d.rare || !d.nosell || SF.PRICES[id] !== 0) faults.push(id + ': a keeper would pay for it');
    if ((SF.RECIPE && SF.RECIPE[id]) || SF.EQ.isGear(id) || POWER.some(k => d[k] !== undefined)) faults.push(id + ': is gear, has a stat or can be made');
  }
  const over = {}; for (const id of Object.keys(m.items)) { const g = D.grade(id); if (m.items[id] > LIMIT[g]) (over[g] = over[g] || []).push(id); }
  for (const g of Object.keys(over)) blockers.push(`${over[g].length} finds of tier "${D.GRADES[g]}" come more than ${LIMIT[g]} times a month, the most ${Math.round(Math.max(...over[g].map(id => m.items[id])))}`);
  for (const g of [2, 3]) if (m.short[g][1] > .5) blockers.push(`${Math.round(m.short[g][1])} of ${Math.round(m.short[g][0])} "${D.GRADES[g]}" rolls a month happen where nothing of that tier is made yet, and give the tier below`);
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
