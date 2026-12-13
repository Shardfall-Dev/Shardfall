// usage: node tests/bestiary2.test.js Shardfall_v0.58.html — Bestiary 2.0 data checks (docs/bestiary/).
// The catalogue (docs/bestiary/catalogue.json) is well formed and keeps official, community and Shardfall values apart;
// the reference numbers the game derives batch 1 from (B2_REF in src/bestiary2.js) are exactly the catalogue's (official
// first where it has a value); every batch-1 creature is catalogued as b1; every Shardfall id the catalogue names exists.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.58.html', 'utf8');
const cat = JSON.parse(fs.readFileSync(path.join(root, 'docs/bestiary/catalogue.json'), 'utf8'));
let fails = 0; const ok = (c, msg, d) => { if (!c) { fails++; console.log('FAIL', msg, d !== undefined ? JSON.stringify(d) : ''); } else console.log('ok  ', msg); };
const grab = name => { const m = html.match(new RegExp('const ' + name + ' = (\\{[\\s\\S]*?\\});\\n')); return m ? Function('return ' + m[1])() : null; };
const REF = grab('B2_REF'); ok(!!REF, 'B2_REF is in the build');
const B2src = html.match(/const B2 = (\{[\s\S]*?\});\n/); ok(!!B2src, 'B2 is in the build');
const B2 = Function('return ' + B2src[1])();
const A = Object.fromEntries(cat.archetypes.map(e => [e.id, e]));
// catalogue shape
ok(cat.schema === 'shardfall.bestiary.catalogue/1', 'catalogue schema');
ok(cat.archetypes.length >= 200, `catalogue lists ${cat.archetypes.length} archetypes`);
ok(new Set(cat.archetypes.map(e => e.id)).size === cat.archetypes.length, 'archetype ids are unique');
ok(cat.archetypes.every(e => ['official', 'community', 'shardfall'].every(k => !e[k] || typeof e[k] === 'object')), 'provenance blocks are objects');
ok(cat.archetypes.every(e => !e.official || /uo\.com/.test(e.official.source)), 'every official block cites uo.com');
ok(cat.archetypes.every(e => !e.community || /^community:/.test(e.community.source)), 'every community block is labelled community');
ok(cat.archetypes.every(e => e.era === 'shardfall' || e.eraBasis === 'unverified' || e.eraBasis.startsWith('source:')), 'era tags say whether they are sourced');
ok(cat.archetypes.filter(e => e.status === 'live' || e.status === 'b1' || e.status === 'art1').every(e => e.shardfall.length), 'live and batch-1 archetypes name their Shardfall ids');
// reference numbers = catalogue numbers
const mid = v => Array.isArray(v) ? (v[0] + v[1]) / 2 : v;
for (const id in REF) {
  const e = A[id], r = REF[id]; if (!e) { ok(false, `${id}: catalogued`); continue; }
  const hits = mid(e.official ? e.official.hits : e.community.hits), dmg = mid(e.official ? e.official.damage : e.community.damage);
  ok(Math.abs(r.hits - hits) < .01 && Math.abs(r.dmg - dmg) < .01, `${id}: hits and damage match the catalogue (${e.official ? 'official' : 'community'})`, [r.hits, hits, r.dmg, dmg]);
  const sk = e.community.skills || {}, melee = Math.max(mid(sk.Wrestling || 0), mid(sk.Swords || 0));
  ok(Math.abs(r.melee - melee) < .01 && Math.abs(r.mr - mid(sk.MagicResist || 0)) < .01 && Math.abs(r.mag - mid(sk.Magery || 0)) < .01, `${id}: skills match the community values`);
  ok(r.fame === e.community.fame, `${id}: fame matches`);
  const tame = e.official ? e.official.tameMin[0] : e.community.minTameSkill;
  ok(r.tame === tame, `${id}: taming minimum matches (official first)`, [r.tame, tame]);
  ok(r.src === (e.official ? 'official+community' : 'community'), `${id}: provenance label is right`);
}
for (const id in B2) { ok(A[id] && (A[id].status === 'b1' || A[id].status === 'art1') && A[id].shardfall.includes(id), `${id}: catalogued as batch 1`); ok(!!REF[id] && !!REF[B2[id].baseRef || B2[id].base], `${id}: has its own and its base's reference`); }
// Shardfall ids named by the catalogue exist in the game
const live = cat.archetypes.flatMap(e => e.shardfall);
const MONsrc = ['rat', 'boar', 'hound', 'snapper', 'spider', 'smuggler', 'wisp', 'sentinel', 'captain', 'bellkeeper', 'slime', 'dire_wolf', 'giant_spider', 'orc', 'lizardman', 'harpy', 'gargoyle', 'troll', 'ettin', 'earth_elemental', 'lich_lord', 'deer', 'hare', 'bear', 'wreckcrab', 'skeleton', 'bandit'];
for (const id of MONsrc) ok(live.includes(id), `existing creature ${id} is in the catalogue`);
for (const id of live) ok(MONsrc.includes(id) || B2[id], `catalogue id ${id} exists in the game`);
// every creature the offline game can tame has the same taming minimum and diet in src/skills.js, which the server loads (it never loads bestiary2)
{
  const SKsrc = html.match(/SK\.B2_TAME = (\{[^\n]*\});/); ok(!!SKsrc, 'SK.B2_TAME is in the build');
  const T = SKsrc ? Function('return ' + SKsrc[1])() : {};
  const baseTame = Function('return ' + html.match(/SK\.TAME_MIN = (\{[^\n]*\});/)[1])();
  const want = {}; for (const id in B2) { const b = B2[id].base; if (baseTame[b] !== undefined && REF[id] && REF[id].tame !== undefined) want[id] = [b, REF[id].tame]; }
  ok(JSON.stringify(Object.keys(want).sort()) === JSON.stringify(Object.keys(T).sort()), 'server taming table lists exactly the offline-tameable Bestiary 2.0 kinds', { want: Object.keys(want), have: Object.keys(T) });
  ok(Object.keys(want).every(id => T[id] && T[id][0] === want[id][0] && T[id][1] === want[id][1]), 'server taming minimums equal the offline ones (B2_REF)');
  const pop = JSON.parse(fs.readFileSync(path.join(root, 'server/data/population.json'), 'utf8')).species;
  ok(Object.keys(T).every(id => pop[id]), 'every tameable kind is a species in the server population data', Object.keys(T).filter(id => !pop[id]));
}
console.log(fails ? `\n${fails} FAILED` : '\nall bestiary 2.0 data checks passed'); process.exit(fails ? 1 : 0);
