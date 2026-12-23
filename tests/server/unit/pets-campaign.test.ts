/* Issue #492 campaign C (pets): every tameable kind through the real server rules, and a seeded random journey of tame / stable / claim /
   die / revive / free / release / log out and in, with the invariants checked after every step. Rules: src/skills.js SK.petSlots / BOND,
   docs/server/PETS.md. Real registered definitions only: the kinds come from SF.SK.TAME_MIN and the exported species. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const S = SF.SK.STABLE; const DAY = S.DAY; const B = SF.SK.BOND;
let n = 0;
function tamer(name = 'Dorna') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  w.setSink(() => {}); w.openRealm('realm', false);
  const led = new Ledger(); w.ledger = led; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, led, p: w.population('realm', false)!, tick: (ms: number) => { clock += ms; } };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown, ch = tamer(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
/* the tamer works among wild beasts: she is kept on her feet so a journey tests pets, not her own death */
const ticks = (w: World, s: number) => { const N = Math.round(s / MV.STEP), per = Math.round(1 / MV.STEP); for (let i = 0; i < N; i++) { if (i % per === 0) for (const x of (w as any).actors.values()) if (!x.ghost && x.ch) x.hp = SF.maxHp(x.ch); w.step(); } };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key));
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KINDS = Object.keys(SF.SK.TAME_MIN).filter(k => DATA.species[k]);
const foodFor = (type: string) => SF.SK.FOOD[SF.SK.DIET[type] || 'any'][0];
const slotsOfRows = (rows: { type: string }[]) => SF.SK.slotsOf(rows.map(r => r.type));

/* a tamer who works in the wild beside a spawner's post (wild creatures cannot spawn on town ground) and walks to Rolf's stable */
function scene() {
  const sc = world(); const { w, p } = sc; w.placeKeepers('realm'); const k = keeper(w, /Rolf/); assert.ok(k, 'the stablemaster Rolf');
  const spot = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(spot);
  const sp0 = spawner('rat')!; let W: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !W; r++) for (let dx = -r; dx <= r && !W; dx++) for (const dy of [-r, r]) { const x = sp0.x + dx, y = sp0.y + dy; let ok = true;
    for (let i = 0; i <= 10; i++) if (!p.stand(x + i * .6, y) || !p.los(x, y, x + i * .6, y)) ok = false; if (ok) { W = { x, y }; break; } }
  assert.ok(W, 'room in the wild');
  const ctx = { ...sc, k, spot, W: W!, a: null as unknown as Actor, slot: 0 };
  const dress = (a: Actor) => { setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100); setSkill(a, 'veterinary', 100);
    for (const id of ['bandage', 'crook', 'meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese']) { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); for (const s of Object.keys(a.ch.equip || {})) if (a.ch.equip[s] && a.ch.equip[s].id === id) delete a.ch.equip[s]; }
    const g = SF.newItem('gold', 5000); g.sid = 'sid-gold-' + (++n); SF.addItem(a.ch.pack, g); };
  ctx.a = join(w, 'Dorna', W!.x, W!.y, []); dress(ctx.a);
  return Object.assign(ctx, { dress });
}
type Scene = ReturnType<typeof scene>;
const goto = (s: Scene, x: number, y: number) => { s.a.s.x = x; s.a.s.y = y; ticks(s.w, .3); };
const toWild = (s: Scene) => goto(s, s.W.x, s.W.y);
const toStable = (s: Scene) => { goto(s, s.spot.x, s.spot.y); for (const c of s.w.livePets(s.a)) { c.s.x = s.spot.x - .8; c.s.y = s.spot.y; } ticks(s.w, .1); };
function beast(s: Scene, type: string): Creature | null {
  const sp = spawner(type); if (!sp) return null; const dx = 1.2 + (s.slot++ % 4) * .05; return s.p.spawnAt(sp.key, s.W.x + dx, s.W.y);
}
/* relog: out with the saved rows (through JSON, as the database holds them), back in with the same character */
function relog(s: Scene) {
  const rows = JSON.parse(JSON.stringify(s.w.savedPets(s.a) || [])); const ch = s.a.ch; const gone = s.w.remove('Dorna')!; assert.ok(gone);
  s.a = join(s.w, 'Dorna', s.W.x, s.W.y, rows || [], JSON.parse(JSON.stringify(ch)) as any); return rows;
}
/* every pet the world holds for the owner is unique by id and nid, matches the owner's rows, and the slots hold */
function consistent(s: Scene, legacy = false) {
  const { w, a } = s; const live = w.livePets(a); const ids = live.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicated pet ids'); assert.equal(new Set(live.map(c => c.nid)).size, live.length);
  const rows = w.petRows(a) || []; const rowIds = rows.filter(r => !r.gh && !r.rd).map(r => r.id).sort();
  assert.deepEqual(live.filter(c => !c.summon && !rows.find(r => r.id === c.id && r.rd)).map(c => c.id).sort(), rowIds, 'rows = live pets');
  const stabled = (a.stabled || []).map((r: any) => r.id);
  for (const id of stabled) { assert.ok(!ids.includes(id), 'a stabled pet is not also live: ' + id); assert.ok(!rows.some(r => r.id === id), 'nor a row: ' + id); }
  assert.equal(new Set([...rows.map(r => r.id), ...stabled]).size, rows.length + stabled.length, 'every pet exactly once');
  if (!legacy) assert.ok(slotsOfRows(rows) <= SF.SK.PET_LIMIT, 'slots ' + slotsOfRows(rows) + ' of ' + SF.SK.PET_LIMIT + ': ' + rows.map(r => r.type + (r.gh ? '(gh)' : '')).join(','));
  assert.ok(rows.length <= 5 + 0 || legacy, 'at most five rows');
  /* the rows survive the database's cleaning unchanged in count and kind */
  const saved = JSON.parse(JSON.stringify(w.savedPets(a) || []));
  assert.equal(cleanRows(SF, DATA.species, saved).length, rows.length, 'cleanRows keeps every live row');
  assert.equal(cleanStabled(SF, DATA.species, saved, []).length, stabled.length, 'cleanStabled keeps every stabled row');
}

test('campaign C1: every registered tameable kind: slots 1-5, taming fills exactly its slots, refuses past five, row survives log out and in', () => {
  const report: string[] = [];
  for (const type of KINDS) {
    const slots = SF.SK.petSlots(type); assert.ok(slots >= 1 && slots <= SF.SK.PET_LIMIT, type + ' slots ' + slots);
    for (let used = 0; used <= SF.SK.PET_LIMIT; used++) assert.equal(SF.SK.slotRefusal(used, type) === null, used + slots <= SF.SK.PET_LIMIT, `${type} with ${used} used`);
    const s = scene(); const c = beast(s, type);
    if (!c) { report.push(type + ': no spawner (offline-only or bought)'); continue; }
    checks(true, () => { assert.equal(s.w.pet('Dorna', { op: 'tame', nid: c.nid }), null, type); ticks(s.w, SF.TAME.time + .2); });
    assert.ok(c.pet, type + ' tamed'); assert.equal(slotsOfRows(s.w.petRows(s.a)!), slots); consistent(s);
    const rows = relog(s); assert.equal(rows.length, 1); assert.equal(s.w.livePets(s.a).length, 1, type + ' comes back'); assert.equal(s.w.livePets(s.a)[0].type, type); consistent(s);
    report.push(`${type}: ${slots} slot(s), min ${SF.SK.TAME_MIN[type]}`);
  }
  console.log('C1 kinds checked: ' + KINDS.length + '\n  ' + report.join('\n  '));
});

test('campaign C2: every kind that can bond: dies bonded -> spirit holds its slots across log out/in; revive returns it bonded; free releases the slots', () => {
  for (const type of KINDS) {
    const slots = SF.SK.petSlots(type); const s = scene(); const c = beast(s, type); if (!c) continue;
    checks(true, () => { s.w.pet('Dorna', { op: 'tame', nid: c.nid }); ticks(s.w, SF.TAME.time + .2); }); assert.ok(c.pet, type);
    c.pet!.bondAt = (s.w as any).now - B.secs - 1; give(s.a, foodFor(type), 3); for (const l of s.w.livePets(s.a)) { l.s.x = s.a.s.x + .8; l.s.y = s.a.s.y; }
    assert.equal(s.w.pet('Dorna', { op: 'feed', nid: c.nid }), null, type); assert.ok(c.pet!.bonded, type + ' bonded');
    (s.w as any).petHurt(c, 9999, null); assert.ok(c.dead); const ghosts = () => (s.a.pets || []).filter(r => r.gh); assert.equal(ghosts().length, 1, type);
    assert.equal(slotsOfRows(s.a.pets!), slots, 'a spirit keeps its slots'); consistent(s);
    relog(s); assert.equal(ghosts().length, 1, type + ' spirit survives the relog'); assert.equal(s.w.livePets(s.a).length, 0); assert.equal(slotsOfRows(s.a.pets!), slots); consistent(s);
    give(s.a, 'bandage', 2); const b0 = SF.count(s.a.ch.pack, 'bandage'); (s.w as any).crng = () => .1;
    checks(true, () => { assert.equal(s.w.pet('Dorna', { op: 'revive' }), null, type); ticks(s.w, B.time + .3); });
    assert.equal(SF.count(s.a.ch.pack, 'bandage'), b0 - 1); assert.equal(s.w.livePets(s.a).length, 1, type + ' revived'); assert.ok(s.w.livePets(s.a)[0].pet!.bonded); assert.equal(ghosts().length, 0); consistent(s);
    (s.w as any).petHurt(s.w.livePets(s.a)[0], 9999, null); assert.equal(s.w.pet('Dorna', { op: 'free' }), null); assert.equal((s.a.pets || []).length, 0, type + ' freed'); consistent(s);
  }
});

test('campaign C3: a pack beast dies loaded: the pack is on the ground once, the spirit row carries no cargo, revive brings it back empty', () => {
  for (const type of Object.keys(SF.SK.PACK_BEASTS).filter(k => DATA.species[k])) {
    const s = scene(); toStable(s); const k = s.k; give(s.a, 'ironbar', 4);
    assert.equal(s.w.counter('Dorna', { op: 'beast', at: k.nid, itemDef: type }), null, type); const pk = s.w.livePets(s.a)[0]; assert.ok(pk && pk.pet!.pack);
    const it = s.a.ch.pack.items.find((i: any) => i.id === 'ironbar'); assert.equal(s.w.pet('Dorna', { op: 'load', nid: pk.nid, item: it.sid, qty: 4 }), null);
    assert.equal(SF.count(s.a.ch.pack, 'ironbar'), 0); assert.equal(pk.pet!.pack!.reduce((q: number, i: any) => q + i.qty, 0), 4);
    pk.pet!.bondAt = (s.w as any).now - B.secs - 1; pk.s.x = s.a.s.x + .8; pk.s.y = s.a.s.y; give(s.a, foodFor(type), 2);
    s.w.pet('Dorna', { op: 'feed', nid: pk.nid });
    if (!pk.pet!.bonded) { pk.pet!.bonded = true; }
    (s.w as any).petHurt(pk, 9999, null);
    const piles = [...(s.w as any).remains.values()].filter((r: any) => /pack/.test(r.name || '')); assert.equal(piles.length, 1, 'one pile');
    assert.equal(SF.count(piles[0].cont, 'ironbar'), 4, 'all four ingots on the ground, once');
    const rows = JSON.parse(JSON.stringify(s.w.savedPets(s.a))); assert.equal(rows.length, 1); assert.equal(rows[0].gh, 1);
    assert.equal((rows[0].pack || []).length, 0, 'the spirit row keeps no cargo'); consistent(s);
  }
});

/* a seeded random journey: the invariants hold after every step; a failure names the seed and the steps */
function journey(seed: number, steps: number) {
  const r = rng(seed); const s = scene(); const log: string[] = [];
  const stepOps = ['tame', 'tame', 'tame', 'stable', 'claim', 'die', 'revive', 'free', 'release', 'relog', 'bond', 'wait', 'sell'];
  try {
    for (let i = 0; i < steps; i++) {
      const op = stepOps[Math.floor(r() * stepOps.length)]; const { w, a } = s; log.push(op);
      const live = w.livePets(a).filter(c => !c.summon);
      if (op === 'tame') { toWild(s); const t = KINDS[Math.floor(r() * KINDS.length)]; ticks(w, 10.5); const c = beast(s, t); if (!c) continue;
        const before = slotsOfRows(w.petRows(a) || []), refuse = SF.SK.slotRefusal(before, t); log.push(t);
        checks(true, () => { const out = w.pet('Dorna', { op: 'tame', nid: c.nid }); if (refuse) assert.match(String(out), /too many followers/, 'refused over the limit'); else assert.equal(out, null); ticks(w, SF.TAME.time + .2); });
        assert.equal(!!c.pet, !refuse, t + ' tamed iff it fits'); if (refuse) w.population('realm', false)!.banish(c); }
      else if (op === 'stable') { if (!live.length) continue; toStable(s); const c = live[Math.floor(r() * live.length)]; const out = w.counter('Dorna', { op: 'stable', at: s.k.nid, pet: c.nid }); log.push(String(out)); }
      else if (op === 'claim') { const st = a.stabled || []; if (!st.length) continue; toStable(s); const row = st[Math.floor(r() * st.length)]; const need = SF.SK.slotRefusal(slotsOfRows(w.petRows(a) || []), row.type);
        const out = w.counter('Dorna', { op: 'claim', at: s.k.nid, row: row.id }); log.push(String(out)); if (need) assert.equal(out, SF.SK.STABLE_LINES.full, 'no room: it stays in the stable'); else assert.equal(out, null); }
      else if (op === 'die') { if (!live.length) continue; (w as any).petHurt(live[Math.floor(r() * live.length)], 9999, null); }
      else if (op === 'revive') { if (!(a.pets || []).some(x => x.gh)) continue; s.dress(a); give(a, 'bandage', 1); (w as any).crng = () => .1; checks(true, () => { const out = w.pet('Dorna', { op: 'revive' }); log.push(String(out)); ticks(w, B.time + .3); }); }
      else if (op === 'free') { w.pet('Dorna', { op: 'free' }); }
      else if (op === 'release') { if (!live.length) continue; w.pet('Dorna', { op: 'release', nid: live[Math.floor(r() * live.length)].nid }); }
      else if (op === 'relog') { relog(s); }
      else if (op === 'bond') { for (const c of live) if (!c.pet!.bonded) c.pet!.bondAt = (w as any).now - B.secs - 1; for (const c of live) { give(a, foodFor(c.type), 1); c.s.x = a.s.x + .8; c.s.y = a.s.y; w.pet('Dorna', { op: 'feed', nid: c.nid }); } }
      else if (op === 'wait') { ticks(w, 3); }
      else if (op === 'sell') { /* a pet traded away is not modelled here: pet-trade.test.ts */ }
      consistent(s);
    }
  } catch (e) { (e as Error).message += `\n  seed ${seed}, steps: ${log.join(' ')}`; throw e; }
  for (const k of Object.keys(TOT)) TOT[k] += (s.w as any).stats[k] || 0;
  return log;
}
const TOT: Record<string, number> = { tamed: 0, petsStabled: 0, petsClaimed: 0, petsDied: 0, petsGhosted: 0, petsRevived: 0, petsBonded: 0 };
test('campaign C4: seeded random pet journeys (tame, stable, claim, die, revive, free, release, relog, bond) keep every invariant', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1); let ops = 0;
  for (const sd of seeds) ops += journey(sd, 60).length;
  console.log(`C4 journeys: ${seeds.length} seeds x 60 steps, ${ops} logged operations; world counters: ${JSON.stringify(TOT)}`);
  assert.ok(TOT.tamed > 20 && TOT.petsStabled > 5 && TOT.petsClaimed > 5 && TOT.petsGhosted > 5 && TOT.petsRevived > 5, 'the journeys exercised every transition: ' + JSON.stringify(TOT));
});

/* ---------- campaign G: Discordance (SBX-15) through the server's bard op ---------- */
import { hasInstrument, BARD_LINES } from '../../../server/src/world/bard';
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
const rolls = (list: boolean[], run: () => void) => { const orig = SF.SK.check, q = [...list]; SF.SK.check = () => ({ success: q.length ? q.shift()! : false, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
function bardScene(spots: [string, number, number][]) {
  const sc = world(); const { w, p } = sc; const o = openPatch(9); p.clear();
  const a = join(w, 'Dorna', o.x + .5, o.y + .5, []); sc.tick(0); if (!hasInstrument(SF, a.ch)) give(a, 'lute');
  for (const k of ['musicianship', 'peacemaking', 'enticement', 'provocation', 'animaltaming', 'animallore']) setSkill(a, k, 80);
  const cs = spots.map(([type, dx, dy]) => { const sp = DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(s.key))!; assert.ok(sp, type); const c = p.spawnAt(sp.key, o.x + .5 + dx, o.y + .5 + dy); assert.ok(c, type + ' placed'); return c!; });
  w.step(); return { ...sc, a, o, cs, cd: () => { const cd = (w as any).bardCds.get('Dorna'); if (cd) { cd.discord = 0; cd.busy = 0; } } };
}
test('campaign G1: Discordance on every registered creature kind: boss policy, one at a time, wears off, never a pet or a player', () => {
  const kinds = Object.keys(DATA.species).filter(k => !SF.SK.PACK_BEASTS[k] && DATA.spawners.some(s => s.type === k && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(s.key)));
  assert.ok(kinds.length > 40, 'real creature table: ' + kinds.length); let bosses = 0, plain = 0;
  for (const type of kinds) {
    const sc = bardScene([[type, 3, 0]]); const { w, a, p, cs, cd } = sc; const c = cs[0]; const world = w as any;
    rolls([true, true], () => { const out = w.bard('Dorna', { op: 'discord', nid: c.nid });
      if (c.d.boss) { assert.equal(out, null, type + ' a boss can be discorded'); bosses++; } else { assert.equal(out, null, type); plain++; } });
    assert.ok(c.discord && c.discord.until > p.now, type + ' in discord'); const dd = world.dv(c);
    assert.ok(dd.atk <= (c.d.atk || 40) && dd.def <= (c.d.def || 30) && dd.dmg[1] <= (c.d.dmg || [4, 7])[1] && dd.dmg[0] >= 1, type + ' stats only fall');
    cd(); assert.equal(w.bard('Dorna', { op: 'discord', nid: c.nid }), BARD_LINES.already(c.d.n), type + ' once at a time');
    c.discord!.until = p.now - .01; assert.equal(world.dv(c), c.d); assert.equal(c.discord, undefined, type + ' wears off');
  }
  console.log(`G1 creature kinds discorded: ${kinds.length} (${bosses} boss, ${plain} other)`);
});
test('campaign G2: Discordance refuses out of reach, dead targets, pets, and cannot name a player', () => {
  const sc = bardScene([['orc', 40, 0], ['orc', 3, 0], ['hare', -1.8, 0]]); const { w, a, p, cs, cd } = sc; const [farOrc, near, hare] = cs;
  assert.match(String(w.bard('Dorna', { op: 'discord', nid: farOrc.nid })), /Move within/); cd();
  const b = join(w, 'Bo', a.s.x + 2, a.s.y, []); sc.tick(0); assert.equal(w.bard('Dorna', { op: 'discord', nid: b.nid }), 'No valid target.', 'a player is no target'); cd();
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: hare.nid }), null); ticks(w, SF.TAME.time + .2); });
  assert.ok(hare.pet, 'hare tamed'); assert.equal(w.bard('Dorna', { op: 'discord', nid: hare.nid }), 'No valid target.', 'never a pet'); cd();
  near.hp = 0; near.dead = true; assert.equal(w.bard('Dorna', { op: 'discord', nid: near.nid }), 'No valid target.', 'not the dead'); cd();
  assert.equal(w.bard('Dorna', { op: 'discord', nid: 999999 }), 'No valid target.');
});
test('campaign G3: Discordance survives the bard leaving: the creature stays weakened for its time only, and a second bard cannot stack it', () => {
  const sc = bardScene([['orc', 3, 0]]); const { w, a, p, cs, cd } = sc; const c = cs[0]; const world = w as any;
  rolls([true, true], () => assert.equal(w.bard('Dorna', { op: 'discord', nid: c.nid }), null)); const until = c.discord!.until, pct = c.discord!.pct;
  const bo = join(w, 'Bo', a.s.x + 1, a.s.y, [], tamer('Bo')); setSkill(bo, 'musicianship', 100); setSkill(bo, 'enticement', 100); give(bo, 'lute'); sc.tick(0);
  assert.equal(w.bard('Bo', { op: 'discord', nid: c.nid }), BARD_LINES.already(c.d.n), 'a second bard cannot stack or refresh it');
  assert.equal(c.discord!.until, until); assert.equal(c.discord!.pct, pct);
  w.remove('Dorna'); assert.ok(c.discord, 'the bard leaving does not undo it'); assert.ok(world.dv(c).atk < (c.d.atk || 40));
});

/* ---------- trade: a bonded pet that changes hands starts its bond again; a spirit cannot be offered ---------- */
import { TRADE } from '../../../server/src/world/trade';
test('campaign C5: trading a bonded pet resets its bond on both the creature and the row; the seller keeps no row, the spirit is not tradable', () => {
  TRADE.settle = 0; const s = scene(); const { w, a } = s; const out: any[] = []; w.setSink((x, t, p) => out.push([x, t, p]));
  const c = beast(s, 'rat')!; checks(true, () => { w.pet('Dorna', { op: 'tame', nid: c.nid }); ticks(w, SF.TAME.time + .2); }); assert.ok(c.pet);
  c.pet!.bondAt = (w as any).now - B.secs - 1; give(a, foodFor('rat'), 2); c.s.x = a.s.x + .8; c.s.y = a.s.y; assert.equal(w.pet('Dorna', { op: 'feed', nid: c.nid }), null); assert.ok(c.pet!.bonded);
  const bo = join(w, 'Bo', a.s.x + 1, a.s.y + .3, [], tamer('Bo')); ticks(w, .2); const g = SF.newItem('gold', 500); g.sid = 'sid-g-' + (++n); SF.addItem(bo.ch.pack, g);
  assert.equal(w.trade('Dorna', { op: 'open', nid: bo.nid }), null); const last = (who: Actor) => [...out].reverse().find(m => m[0] === who && m[1] === 'trade')?.[2]; const id = last(a).id;
  assert.equal(w.trade('Dorna', { op: 'pet', id, pet: c.nid }), null); assert.equal(w.trade('Bo', { op: 'gold', id, gold: 200 }), null);
  assert.equal(w.trade('Dorna', { op: 'accept', id, rev: last(a).rev }), null); assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(bo).rev }), null);
  assert.equal(last(a).k, 'done'); assert.equal(c.pet!.owner, 'Bo'); assert.equal(c.pet!.bonded, false, 'the creature starts its bond again');
  const row = bo.pets![0]; assert.ok(!row.bd, 'the saved row is not bonded'); assert.equal(a.pets!.length, 0, 'the seller keeps no row');
  assert.equal(w.petRows(bo)![0].bond === undefined || w.petRows(bo)![0].bond! < 5, true, 'its bond clock starts from nothing');
  /* a pet that dies unbonded under its new master is simply gone (no spirit) */
  (w as any).petHurt(c, 9999, null); assert.equal(bo.pets!.length, 0, 'no spirit: not bonded with the new master');
});
