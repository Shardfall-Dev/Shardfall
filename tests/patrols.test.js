// usage: node tests/patrols.test.js Shardfall_v0.53.html — the pure camp-patrol rules (src/world.js, Living World phase 7 step 2).
// Roads made walkable (densify), patrol routes along a road (patrolRoute: from the point nearest the trail end, spacing, length,
// the other direction when one is too short, never into blocked ground), hunting grounds (huntGrounds / pickGround: prey spawners
// at a real distance, best stocked first, spread out) and distant fights settled from the creatures' own numbers
// (resolveEncounter: bounded, deterministic for a seed, the stronger side usually wins, the dead have a killer, prey can get away).
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.53.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const src = scripts.find(t => t.includes('SIM.VERSION'));
const m = { exports: {} }; new Function('module', 'globalThis', src)(m, {}); const SIM = m.exports;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const C = SIM.PATROL_CFG;
const seeded = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- roads
const road = SIM.densify([[0, 0], [200, 0], [200, 100]], 4);
eq(road.length > 70 && road.every((p, i) => !i || Math.hypot(p[0] - road[i - 1][0], p[1] - road[i - 1][1]) <= 4.0001), true, 'densify: points at most 4 m apart along the whole polyline');
eq(SIM.densify([[0, 0], null, [NaN, 3], [8, 0]], 4).length, 3, 'densify skips broken points');

// ---- patrol routes
const r1 = SIM.patrolRoute(road, { x: 50, y: 10 }, 100, 1, null, C);
eq(r1.dir, 1, 'a route follows the asked direction when there is road enough');
eq([r1.pts[0].x, r1.pts[0].y], [48, 0], 'it starts at the road point nearest the trail end');
eq(r1.pts.slice(1).every((p, i) => { const q = r1.pts[i]; return Math.hypot(p.x - q.x, p.y - q.y) <= C.spacing + 4.01; }), true, `a waypoint every ${C.spacing} m or so`);
const run = r1.pts.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - r1.pts[i].x, p.y - r1.pts[i].y), 0);
eq(run >= 90 && run <= 104, true, `about the asked length along the road (${Math.round(run)} m for 100)`);
const r2 = SIM.patrolRoute(road, { x: 5, y: 3 }, 100, -1, null, C);
eq(r2.dir, 1, 'too little road behind the trail end: the route turns the other way');
const r3 = SIM.patrolRoute(road, { x: 50, y: 10 }, 100, 1, (x, y) => x > 110, C);
eq(r3.pts.every(p => p.x <= 110), true, 'never into blocked ground (a town\'s jurisdiction, water): the route stops before it');
eq(SIM.patrolRoute(road, { x: 50, y: 500 }, 100, 1, null, C), null, `a trail end more than ${C.joinMax} m from the road: no road route`);
eq(SIM.patrolRoute(road, { x: 50, y: 10 }, 100, 1, () => true, C), null, 'a road that is blocked everywhere: no route');
const turn = SIM.patrolRoute(road, { x: 190, y: 5 }, 120, 1, null, C);
eq(turn.pts[turn.pts.length - 1].x === 200 && turn.pts[turn.pts.length - 1].y > 60, true, 'a route follows the road round its bends');

// ---- hunting grounds
const den = { x: 0, y: 0 }, sp = [{ x: 30, y: 0, n: 5, type: 'deer' }, { x: 80, y: 0, n: 3, type: 'deer' }, { x: 85, y: 5, n: 2, type: 'hare' }, { x: 0, y: 120, n: 1, type: 'hare' },
  { x: -100, y: 0, n: 2, type: 'boar' }, { x: 0, y: -400, n: 9, type: 'deer' }, { x: 60, y: 60, n: 4, type: 'troll' }];
const gr = SIM.huntGrounds(den, sp, ['deer', 'hare', 'boar'], C);
eq(gr.every(g => g.d >= C.ground[0] && g.d <= C.ground[1]), true, `grounds lie ${C.ground[0]}–${C.ground[1]} m from the den (not on its doorstep, not across the map)`);
eq(gr.length <= C.grounds && gr.every((g, i) => gr.every((h, j) => i === j || Math.hypot(g.x - h.x, g.y - h.y) >= 25)), true, 'at most ' + C.grounds + ' grounds, spread out');
eq([gr[0].x, gr[0].y], [80, 0], 'the best stocked, nearest ground first');
eq(gr.some(g => g.x === 60 && g.y === 60), false, 'only spawners of its prey count');
const picks = {}; const rp = seeded(3); for (let i = 0; i < 2000; i++) { const g = SIM.pickGround(gr, rp()); picks[g.x + ',' + g.y] = (picks[g.x + ',' + g.y] || 0) + 1; }
eq(Object.keys(picks).length === gr.length && picks['80,0'] > picks['-100,0'], true, 'every ground gets visits, the richer more often');
eq(SIM.pickGround([], .5), null, 'no grounds: no pick');

// ---- distant fights
const hit = (a, d) => Math.max(0, Math.min(1, (a + 50) / (2 * (d + 50))));
const wolf = (id, side) => ({ id, side, hp: 70, max: 70, atk: 65, def: 60, dmg: [8, 12], every: 1.55, speed: 4.8, flee: .2 });
const deer = (id, side) => ({ id, side, hp: 40, max: 40, atk: 20, def: 30, dmg: [2, 4], every: 2, speed: 4.6, timid: true });
const troll = (id, side) => ({ id, side, hp: 200, max: 200, atk: 70, def: 60, dmg: [16, 24], every: 2.2, speed: 3.6 });
const res1 = SIM.resolveEncounter([wolf('w1', 'a'), troll('t', 'b')], { rng: seeded(9), hit }, C), res1b = SIM.resolveEncounter([wolf('w1', 'a'), troll('t', 'b')], { rng: seeded(9), hit }, C);
eq(JSON.stringify(res1) === JSON.stringify(res1b), true, 'the same seed settles a fight the same way');
eq(res1.secs <= C.encTime, true, `bounded: never more than ${C.encTime} s of fight`);
let trollWins = 0, wolfDeaths = 0, killers = true; for (let s = 1; s <= 200; s++) { const r = SIM.resolveEncounter([wolf('w1', 'a'), troll('t', 'b')], { rng: seeded(s), hit }, C); if (r.winner === 'b') trollWins++; for (const x of r.rows) if (x.out === 'dead') { if (x.id === 'w1') wolfDeaths++; if (!x.killer) killers = false; } }
eq(trollWins > 150, true, `a lone wolf against a troll: the troll wins most fights (${trollWins}/200)`);
eq(killers, true, 'every death has a killer');
let caught = 0, away = 0; for (let s = 1; s <= 300; s++) { const r = SIM.resolveEncounter([wolf('w1', 'a'), wolf('w2', 'a'), deer('d', 'b')], { rng: seeded(s), hit }, C); const d = r.rows.find(x => x.id === 'd'); if (d.out === 'dead') caught++; if (d.out === 'fled') away++; }
eq(caught > 20 && away > 20 && caught + away === 300, true, `two wolves on a deer: sometimes caught (${caught}), sometimes it gets away (${away}); never a stand-off`);
const r4 = SIM.resolveEncounter([deer('d1', 'a'), deer('d2', 'b')], { rng: seeded(1), hit }, C);
eq(r4.rows.every(x => x.out !== 'dead' && x.hp === 40 && x.blows === 0), true, 'two timid creatures never fight: nobody is hurt');
const big = SIM.resolveEncounter([troll('t', 'a'), troll('u', 'b')], { rng: seeded(2), hit, mit: () => 0 }, C);
eq(big.winner === null && big.secs === C.encTime && big.rows.every(x => x.out === 'stood'), true, 'a fight nobody can win is called off at the time limit (a draw)');
eq(SIM.resolveEncounter([wolf('w', 'a'), Object.assign(wolf('x', 'c'), {}), null, { id: 'z', side: 'b', hp: 0 }], { rng: seeded(1), hit }, C).rows.length, 1, 'bad rows and the dead are left out');
const mit = SIM.resolveEncounter([wolf('w1', 'a'), troll('t', 'b')], { rng: seeded(9), hit, mit: () => 0 }, C);
eq(mit.rows.every(x => x.hp === (x.id === 'w1' ? 70 : 200) || x.out === 'fled'), true, 'armour that takes every blow: nobody is hurt');

console.log(fails ? fails + ' FAILED' : 'all patrol rules pass'); process.exit(fails ? 1 : 0);
