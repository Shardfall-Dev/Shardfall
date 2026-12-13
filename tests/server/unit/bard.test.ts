/* MP-05-08c, the bard's songs online (server/src/world/bard.ts, World.bard, Population.pacify / entice / provoke / rile), as
   src/game.js playMusic / peaceUse / enticeUse / provokeUse and aiMon / damageMon: Musicianship first, then the bardic skill on the
   creature's window; a calmed creature goes for nobody until harmed, an enticed one walks to the bard, two provoked ones fight. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { BARD, BARD_LINES, bardWindow, bardDiff, hasInstrument } from '../../../server/src/world/bard';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const B = SF.SK.BARD;
let n = 0;
function bardCh() {
  const v = R.validateCreation({ name: 'Lyra', look: CR.defaultLook('female'), str: 35, dex: 25, int: 20, skills: [['musicianship', 50], ['peacemaking', 30], ['provocation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number) {
  const ch = bardCh();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const pop = (w: World) => w.populations.get('realm')!;
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(s.key))!;
const songs = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'bard').map(m => m[2]);
const seen = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'song').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
/* every skill check of the call answers from the list in turn (Musicianship, then the bard skill) */
function rolls(list: boolean[], run: () => void) { const orig = SF.SK.check, q = [...list]; SF.SK.check = () => ({ success: q.length ? q.shift()! : false, learn: null }); try { run(); } finally { SF.SK.check = orig; } }
const give = (a: Actor, id: string) => { const it = SF.newItem(id, 1); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); };
/* a bard with a lute on open ground, a watcher, and creatures of the kind placed around (dx, dy from the bard) */
function scene(spots: [string, number, number][] = []) {
  const { w, out } = world(); const o = openPatch(9); const p = pop(w); p.clear();
  const a = join(w, 'Lyra', o.x + .5, o.y + .5); if (!hasInstrument(SF, a.ch)) give(a, 'lute');
  setSkill(a, 'musicianship', 80); setSkill(a, 'peacemaking', 80); setSkill(a, 'enticement', 80); setSkill(a, 'provocation', 80);
  const b = join(w, 'Bo', o.x + .5, o.y + 6.5);
  const cs: Creature[] = spots.map(([type, dx, dy]) => { const c = p.spawnAt(spawner(type).key, o.x + .5 + dx, o.y + .5 + dy); assert.ok(c, type + ' placed'); return c!; });
  w.step(); return { w, out, a, b, p, cs, o };
}

test('the rules are the game’s: windows, reach, instrument, durations', () => {
  assert.deepEqual(bardWindow(SF, []), [0, 100], 'an empty field');
  assert.deepEqual(bardWindow(SF, [30, 60]), [35, 85], 'the hardest creature ±25');
  assert.equal(bardDiff({}), 30); assert.equal(bardDiff({ diff: 60 }), 60);
  assert.equal(B.range(0), 12); assert.equal(B.range(75), 19.5);
  assert.equal(B.delay, 10); assert.equal(B.failDelay, 5); assert.equal(B.enticeFor, 20); assert.equal(B.provokeFor, 30); assert.equal(B.peaceFor(80), 14);
  const ch = bardCh(); assert.ok(hasInstrument(SF, ch), 'a new bard starts with a reed lute');
});

test('protocol: bard { op } plays and calms; entice names one creature, provoke two', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'bard', p })).ok;
  for (const p of [{ op: 'play' }, { op: 'peace' }, { op: 'entice', nid: 4 }, { op: 'provoke', nid: 4, nid2: 5 }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{}, { op: 'sing' }, { op: 'play', nid: 3 }, { op: 'entice' }, { op: 'entice', nid: 3, nid2: 4 }, { op: 'provoke', nid: 3 }, { op: 'provoke', nid: 0, nid2: 3 }, { op: 'peace', x: 1 }, { op: 'entice', nid: 1.5 }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('every song needs a lute; ghosts and unknown songs are refused; a refusal spends nothing', () => {
  const { w, a } = scene();
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'lute');
  assert.equal(w.bard('Lyra', { op: 'play' }), BARD_LINES.instrument);
  give(a, 'lute'); assert.equal(w.bard('Lyra', { op: 'sing' }), 'Unknown song.');
  assert.equal(w.bard('Lyra', { op: 'entice', nid: 999999 }), 'No valid target.');
  rolls([true], () => assert.equal(w.bard('Lyra', { op: 'play' }), null));   // the refusals left the cool-down alone
  a.ghost = true; assert.equal(w.bard('Lyra', { op: 'peace' }), 'Ghosts cannot do that.');
});

test('Musicianship: a tune checked across 0-120, 5 s apart; everyone near sees the song', () => {
  const { w, out, a, b } = scene();
  let win: number[] = []; const orig = SF.SK.check; SF.SK.check = (_c: any, k: string, lo: number, hi: number) => { win = [lo, hi]; assert.equal(k, 'musicianship'); return { success: true, learn: null }; };
  try { assert.equal(w.bard('Lyra', { op: 'play' }), null); } finally { SF.SK.check = orig; }
  assert.deepEqual(win, [0, 120]);
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.tune);
  assert.equal(seen(out, b).at(-1).op, 'play'); assert.equal(seen(out, b).at(-1).a, a.nid);
  assert.match(w.bard('Lyra', { op: 'play' })!, /Musicianship is not ready \(5 s\)/);
  ticks(w, BARD.playCd + .1); rolls([false], () => assert.equal(w.bard('Lyra', { op: 'play' }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.poor); assert.equal(songs(out, a).at(-1).ok, false);
});

test('Peacemaking: every creature in reach is calmed (bosses aside); it goes for nobody until harmed or the calm ends', () => {
  const { w, out, a, b, p, cs } = scene([['orc', 4, 0], ['orc', -4, 2], ['orc', 0, 30]]);
  const [o1, o2, farOrc] = cs;
  ticks(w, 2); assert.equal(o1.state === 'stalk' || o1.state === 'tele' || o1.state === 'rec', true, 'an orc is after the bard'); assert.ok(o1.target);
  let win: number[] = []; const orig = SF.SK.check; SF.SK.check = (_c: any, k: string, lo: number, hi: number) => { if (k === 'peacemaking') win = [lo, hi]; return { success: true, learn: null }; };
  try { assert.equal(w.bard('Lyra', { op: 'peace' }), null); } finally { SF.SK.check = orig; }
  assert.deepEqual(win, [35, 85], "the orcs' window (difficulty 60 ±25)");
  const r = songs(out, a).at(-1); assert.equal(r.ok, true); assert.equal(r.n, 2); assert.equal(r.msg, BARD_LINES.calm(2)); assert.equal(r.dur, 14);
  assert.deepEqual(seen(out, b).at(-1).mons.sort(), [o1.nid, o2.nid].sort());
  for (const o of [o1, o2]) { assert.equal(o.state, 'idle'); assert.equal(o.target, 0); assert.ok(p.calm(o)); }
  assert.equal(p.calm(farOrc), false, 'out of reach');
  assert.match(w.bard('Lyra', { op: 'peace' })!, /still playing|Peacemaking is not ready/);
  ticks(w, 5); for (const o of [o1, o2]) { assert.equal(o.target, 0, 'calmed: it leaves the bard be'); assert.notEqual(o.state, 'stalk'); }
  assert.equal(a.armed, 0);
  p.hurt(o2, 1, b as any); assert.equal(p.calm(o2), false, 'a blow ends the calm'); assert.equal(o2.target, b.nid);
  ticks(w, 10); assert.equal(p.calm(o1), false, 'the calm wore off');
  o1.s.x = a.s.x + 2; o1.s.y = a.s.y;   // a standing bard is sensed close up: where the orc idled meanwhile depends on the creature stream, which any change to the world's colliders or spawners shifts
  let again = !!o1.target; for (let k = 0; k < 15 && !again; k++) { ticks(w, 1); again = !!o1.target; }   // when its next think falls depends on the creature stream too
  assert.ok(again, 'and it goes for someone again');
});

test('Peacemaking failing: nothing calmed, 5 s before the next try; on an empty field the window is 0-100', () => {
  const { w, out, a, p, cs } = scene([['orc', 4, 0]]);
  rolls([true, false], () => assert.equal(w.bard('Lyra', { op: 'peace' }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.peaceFail); assert.equal(p.calm(cs[0]), false);
  ticks(w, B.failDelay + .1);
  rolls([true, true], () => assert.equal(w.bard('Lyra', { op: 'peace' }), null));   // ready again after the shorter wait
  const e = scene(); let win: number[] = []; const orig = SF.SK.check; SF.SK.check = (_c: any, k: string, lo: number, hi: number) => { if (k === 'peacemaking') win = [lo, hi]; return { success: true, learn: null }; };
  try { assert.equal(e.w.bard('Lyra', { op: 'peace' }), null); } finally { SF.SK.check = orig; }
  assert.deepEqual(win, [0, 100]); assert.equal(songs(e.out, e.a).at(-1).msg, BARD_LINES.calm(0));
});

test('a song takes a second to play: no second bardic song meanwhile; a failed Musicianship spends no bardic check', () => {
  const { w, out, a, cs } = scene([['deer', 5, 0], ['orc', -5, 0]]);
  let asked: string[] = []; const orig = SF.SK.check; SF.SK.check = (_c: any, k: string) => { asked.push(k); return { success: false, learn: null }; };
  try { assert.equal(w.bard('Lyra', { op: 'entice', nid: cs[0].nid }), null); } finally { SF.SK.check = orig; }
  assert.deepEqual(asked, ['musicianship'], 'played poorly: Enticement is not checked'); assert.equal(songs(out, a).at(-1).msg, BARD_LINES.poor);
  assert.equal(w.bard('Lyra', { op: 'peace' }), BARD_LINES.playing);
  ticks(w, BARD.busy + .1); rolls([true, true], () => assert.equal(w.bard('Lyra', { op: 'peace' }), null));
});

test('Enticement: the creature walks to where the bard played; a failure turns a hostile one on the bard', () => {
  const { w, out, a, p, cs } = scene([['deer', 8, 0], ['orc', -6, 0]]);
  const [deer, orc] = cs; const x0 = deer.s.x;
  rolls([true, true], () => assert.equal(w.bard('Lyra', { op: 'entice', nid: deer.nid }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.enticed(deer.d.n)); assert.ok(deer.lured);
  assert.equal(Math.round(deer.lured!.until - deer.lured!.t0), B.enticeFor);
  ticks(w, 3); assert.ok(deer.s.x < x0 - 1, 'it comes towards the bard');
  ticks(w, B.delay);
  orc.state = 'idle'; orc.target = 0;
  rolls([true, false], () => assert.equal(w.bard('Lyra', { op: 'entice', nid: orc.nid }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.enticeFail); assert.equal(orc.target, a.nid); assert.equal(orc.state, 'stalk');
  void p;
});

test('Enticement and Provocation: reach, sight, bosses, pets, and the two creatures must be near each other', () => {
  const { w, a, cs } = scene([['orc', 25, 0], ['orc', 4, 0], ['orc', -8, 0], ['orc', 8, 0]]);
  const [faraway, near, west, east] = cs;
  assert.match(w.bard('Lyra', { op: 'entice', nid: faraway.nid })!, /^Move within/);
  assert.equal(w.bard('Lyra', { op: 'provoke', nid: near.nid, nid2: near.nid }), BARD_LINES.same);
  setSkill(a, 'provocation', 0);   // reach 12: east and west are 16 apart
  assert.equal(w.bard('Lyra', { op: 'provoke', nid: west.nid, nid2: east.nid }), BARD_LINES.apart);
  near.d = Object.assign({}, near.d, { boss: true }); assert.match(w.bard('Lyra', { op: 'entice', nid: near.nid })!, /cannot be swayed by music/);
});

test('Provocation: two creatures fight each other, nothing draws them off; when it wears off kin let each other be', () => {
  const { w, out, a, b, p, cs } = scene([['orc', 4, -1], ['orc', 6, 1]]);
  const [o1, o2] = cs; for (const o of cs) o.hp = o.max = 5000;   // tough enough that neither falls in 30 s
  const hp = o1.hp + o2.hp;
  rolls([true, true], () => assert.equal(w.bard('Lyra', { op: 'provoke', nid: o1.nid, nid2: o2.nid }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.provoked(o1.d.n, o2.d.n)); assert.equal(seen(out, b).at(-1).t2, o2.nid);
  assert.equal(o1.target, o2.nid); assert.equal(o2.target, o1.nid);
  ticks(w, 6);
  assert.equal(o1.target, o2.nid, 'the bard stands right there, yet it keeps to its foe'); assert.equal(o2.target, o1.nid);
  assert.ok(o1.hp + o2.hp < hp, 'they trade blows');
  p.hurt(o1, 1, b as any); assert.equal(o1.target, o2.nid, 'a blow does not draw a provoked creature off');
  ticks(w, B.provokeFor - 6 + .5);
  assert.notEqual(o1.target, o2.nid, 'the song wore off: one orc lets another be'); assert.notEqual(o2.target, o1.nid);
});

test('Provocation failing turns both on the bard; playing reveals a hidden bard', () => {
  const { w, out, a, cs } = scene([['orc', 4, -1], ['orc', 6, 1]]);
  for (const o of cs) { o.state = 'idle'; o.target = 0; }
  a.hidden = true;
  rolls([true, false], () => assert.equal(w.bard('Lyra', { op: 'provoke', nid: cs[0].nid, nid2: cs[1].nid }), null));
  assert.equal(a.hidden, false, 'revealed');
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.provokeFail);
  for (const o of cs) { assert.equal(o.target, a.nid); assert.equal(o.state, 'stalk'); }
});

/* SBX-15: Discordance, Enticement's second song (after the era): one creature, a boss too, fights worse for a while */
test('Discordance: protocol, the numbers, one creature weakened for a while; once at a time; a failure turns it on the bard', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'bard', p })).ok;
  assert.ok(ok({ op: 'discord', nid: 4 })); assert.ok(!ok({ op: 'discord' })); assert.ok(!ok({ op: 'discord', nid: 4, nid2: 5 }));
  assert.equal(B.discordPct(0), .04); assert.ok(Math.abs(B.discordPct(100) - .28) < 1e-9); assert.equal(B.discordPct(120), .28); assert.equal(B.discordFor(80), 18);
  assert.deepEqual(JSON.parse(JSON.stringify(SF.SK.discordStats({ atk: 50, def: 40, dmg: [10, 20] }, .2, 30))), { atk: 40, def: 32, ar: 24, dmg: [8, 16] });
  const { w, out, a, p, cs } = scene([['orc', 4, 0], ['orc', -5, 0]]);
  const [orc, other] = cs; const world = w as any; const d0 = world.dv(orc);
  assert.equal(d0, orc.d, 'no discord: the species itself');
  rolls([true, true], () => assert.equal(w.bard('Lyra', { op: 'discord', nid: orc.nid }), null));
  const m = songs(out, a).at(-1); assert.equal(m.msg, BARD_LINES.discorded(orc.d.n)); assert.equal(m.pct, 23); assert.equal(m.dur, 18);
  assert.ok(orc.discord && Math.abs(orc.discord.until - p.now - 18) < .1);
  const d1 = world.dv(orc); assert.ok(d1.atk < (orc.d.atk || 40) && d1.def < (orc.d.def || 30) && d1.dmg[1] <= (orc.d.dmg || [4, 7])[1], 'attack, defence and blows fall');
  const cd = world.bardCds.get('Lyra'); assert.ok(cd.discord > world.now, 'its own cool-down'); cd.discord = 0; cd.busy = 0;   // the orcs would end the bard meanwhile
  assert.equal(w.bard('Lyra', { op: 'discord', nid: orc.nid }), BARD_LINES.already(orc.d.n), 'once at a time');
  orc.discord!.until = p.now - .01; assert.equal(world.dv(orc), orc.d, 'it wears off'); assert.equal(orc.discord, undefined);
  cd.discord = 0; cd.busy = 0; other.state = 'idle'; other.target = 0;
  rolls([true, false], () => assert.equal(w.bard('Lyra', { op: 'discord', nid: other.nid }), null));
  assert.equal(songs(out, a).at(-1).msg, BARD_LINES.discordFail); assert.equal(other.target, a.nid); assert.equal(other.discord, undefined);
});
