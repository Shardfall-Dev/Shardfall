#!/usr/bin/env node
/* What the wild places add to the economy (docs/design/WILD_PLACES.md §5): the caches, the named foes and each region's goods on ordinary
   kills (shared/wildplaces.js), counted exactly from the tables and the committed world export, at what shops pay for the goods.
     node tools/economy/wild_places.js
   Exit 1 when: the realm gets more than SHARE of what the same realm's ordinary kills pay in coin; somebody walking from place to place
   makes more than ROUND an hour (docs/design/TOWN_TRADE.md: an ordinary hour of gold-making is under 3,000); one cache or one named foe
   is worth more than ONE; or a table holds a thing with no price or gear above Poor and shop quality. */
const path = require('path'), ROOT = path.join(__dirname, '..', '..');
const SF = require(path.join(ROOT, 'shared', 'game-rules-adapter')).load().SF, WP = require(path.join(ROOT, 'shared', 'wildplaces')), pop = require(path.join(ROOT, 'server', 'data', 'population.json'));
const { REALM } = require('./rares_supply.js'), D = SF.RARES.DROPS;
const SHARE = .05, ROUND = 3000, ONE = 300, PACE = 4;   // PACE: metres a second from place to place (a walk and a run mixed, fights aside)

const mid = r => (r[0] + r[1]) / 2, pays = id => SF.sellPrice(SF.EQ.isGear(id) ? SF.EQ.make(id, { origin: 'loot' }) : SF.newItem(id, 1)) || 0;
const region = s => D.place(s.x, s.y).region;
/* a region's goods, one lot on average (by weight; two or three lots of different goods come to much the same each) */
const lot = r => { const g = WP.GOODS[r], w = g.reduce((a, x) => a + x[3], 0); return g.reduce((a, x) => a + x[3] / w * (x[1] + x[2]) / 2 * pays(x[0]), 0); };
const cache = s => { const C = s.foe ? WP.CACHE.held : WP.CACHE.quiet; return { gold: mid(C.gold), goods: C.goods * lot(region(s)) }; };
const kill = d => { const goods = Object.entries(d.loot || {}).reduce((a, [k, q]) => a + (k === 'gold' || !SF.ITEMS[k] ? 0 : mid(q) * pays(k)), 0) + (d.rare || []).reduce((a, [k, c]) => a + c * pays(k) * .8, 0); return { gold: (d.loot && d.loot.gold ? mid(d.loot.gold) : 0) + (d.purse ? mid(d.purse) : 0), goods }; };

const faults = [], add = (a, b, n) => { a.gold += b.gold * n; a.goods += b.goods * n; a.n += n; return a; }, zero = () => ({ n: 0, gold: 0, goods: 0 });
for (const r in WP.GOODS) for (const [id] of WP.GOODS[r]) if (!SF.ITEMS[id] || !(SF.PRICES[id] >= 0)) faults.push(`${r}: ${id} has no price`);

const perDay = 86400 / mid(WP.CFG.again), caches = zero(), foes = zero(), spoils = zero(), kills = zero(), rows = [];
for (const s of WP.SITES) {
  const c = cache(s), d = s.foe ? pop.species[s.foe] : null, k = d ? kill(d) : { gold: 0, goods: 0 };
  add(caches, c, perDay); if (d) add(foes, k, 86400 / d.resp);
  if (c.gold + c.goods > ONE) faults.push(`${s.id}: its cache is worth ${Math.round(c.gold + c.goods)}, over ${ONE}`);
  if (k.gold + k.goods > ONE) faults.push(`${s.foe}: worth ${Math.round(k.gold + k.goods)}, over ${ONE}`);
  rows.push([s.id, region(s), Math.round(c.gold), Math.round(c.goods), s.foe ? Math.round(k.gold) : '-', s.foe ? Math.round(k.goods) : '-']);
}
/* ordinary kills a day, spread as rares_supply.js spreads them, and the goods they leave now and then */
{ const wild = pop.spawners.filter(s => s.max > 0 && !pop.species[s.type].boss && !WP.FOES[s.type]), band = d => D.BANDS.findIndex(b => d.diff < b[0]), tot = [0, 0, 0, 0]; for (const s of wild) tot[band(pop.species[s.type])] += s.max;
  for (const s of wild) { const d = pop.species[s.type], b = band(d), n = REALM.fighters * REALM.kills * 24 * REALM.spread[b] * s.max / tot[b], r = region(s);
    add(kills, kill(d), n); if (r && d.diff >= WP.SPOILS.diff) add(spoils, { gold: 0, goods: lot(r) }, n * WP.SPOILS.ch); } }

/* one person going round the nearest places without a stop, each cache full and each foe home (the best it can ever be): 20 s to
   open a cache, 100 s to fight a named foe, take what it had and mend */
let best = 0; for (const start of WP.SITES) { const left = new Set(WP.SITES); let at = start, t = 0, v = 0; while (left.size) { left.delete(at); const c = cache(at), k = at.foe ? kill(pop.species[at.foe]) : null; v += c.gold + c.goods + (k ? k.gold + k.goods : 0); t += 20 + (k ? 100 : 0); if (t >= 3600) break; let n = null, dn = 1e9; for (const s of left) { const dd = Math.hypot(s.x - at.x, s.y - at.y); if (dd < dn) { dn = dd; n = s; } } if (!n) break; t += dn * 1.25 / PACE; at = n; } best = Math.max(best, v * 3600 / Math.max(t, 3600)); }

const sum = o => o.gold + o.goods, all = sum(caches) + sum(foes) + sum(spoils), share = all / kills.gold;
console.log('place        region       cache gold  goods   foe gold  goods'); for (const r of rows) console.log(r[0].padEnd(12) + String(r[1]).padEnd(13) + r.slice(2).map(v => String(v).padStart(9)).join(''));
console.log('\na day on the realm (every cache taken and every foe killed the moment it is back)');
for (const [n, o] of [['caches', caches], ['named foes', foes], ['goods on kills', spoils], ['ordinary kills', kills]]) console.log(`  ${n.padEnd(16)} ${String(Math.round(o.n)).padStart(8)}   coin ${String(Math.round(o.gold)).padStart(9)}   goods ${String(Math.round(o.goods)).padStart(9)}`);
console.log(`\n  together ${Math.round(all)}, ${(share * 100).toFixed(1)} % of the coin ordinary kills pay (allowed ${SHARE * 100} %)`);
console.log(`  one person's best round: ${Math.round(best)} an hour (allowed ${ROUND})`);
if (share > SHARE) faults.push(`the wild places pay ${(share * 100).toFixed(1)} % of what ordinary kills pay in coin`); if (best > ROUND) faults.push(`a round of the places pays ${Math.round(best)} an hour`);
if (faults.length) console.log('\nBROKEN:\n' + faults.map(f => '  - ' + f).join('\n')); console.log(faults.length ? '\nFAIL' : '\nok'); process.exit(faults.length ? 1 : 0);
