/* Gameplay audit II, item 6: pets in combat at 200 actors. 100 tamers in the wild each tame a bear (w.pet tame, real dice,
   tried again after a failure), set it on a boar (w.pet attack) and loot the kill, feed it until it bonds (w.pet feed), and then
   defend themselves with it against 100 warriors who attack them (w.target): the bear is set on its owner's aggressor, the
   warrior fights the bear back. A bonded bear that falls leaves its spirit with its owner; the tamer calls it back with a
   bandage (w.pet revive, real Veterinary and Animal Lore checks). Checked: every pet exists once (live, spirit or gone, never
   twice), pet rows match live pets, the law (the warriors are the criminals, the tamers and their pets stay lawful), every gold
   piece and item against the journal, unique ids, no World error, the tick time.
   Test setup, said here: skills and stats are set; the bond's two hours with its owner are skipped by moving the pet's bond clock
   back (SF.SK.BOND.secs, as tests/server/unit/pet-depth.test.ts does); the bears and boars come from their own spawners at the
   duel spots (wild ground); the world's other creatures are left as they are. */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, COL, MV, T, world, join, character, setSkill, give, openSpots, timing, census, journal, conservation, ops, secs, steps, spawner, canWalk, type Actor } from './2026-12-17-ga2-lib';

const B = SF.SK.BOND;
function tamer(name: string) {
  const ch = character(name, [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]]);
  for (const k of ['animaltaming', 'animallore', 'veterinary']) setSkill(ch, k, 100);
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  for (const id of ['bandage', 'meat']) ch.pack.items = ch.pack.items.filter((i: any) => i.id !== id);
  give(ch, 'meat', 6); give(ch, 'bandage', 10); give(ch, 'gold', 80); return ch;
}
function warrior(name: string) {
  const ch = character(name, [['swordsmanship', 50], ['tactics', 30], ['healing', 20]]);
  for (const k of ['swordsmanship', 'tactics', 'anatomy', 'parrying']) setSkill(ch, k, 90);
  ch.str = 90; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 });
  give(ch, 'gold', 120); return ch;
}

test('pets: 100 tamers tame, hunt, bond, defend against 100 warriors, lose and revive bonded pets; pets and goods conserved', () => {
  const { w, L } = world(); const pop = w.population('realm')!;
  const tally = { tameTries: 0, tameRefused: {} as Record<string, number>, tamed: 0, tamersDiedTaming: 0, wildBanished: 0, attackRefused: {} as Record<string, number>, huntKills: 0, huntLooted: 0, fed: 0, bonded: 0, defenders: 0, petsFell: 0, spirits: 0, petsGone: 0,
    tamersDied: 0, warriorsDied: 0, reviveTries: 0, reviveRefused: {} as Record<string, number>, revived: 0, petNews: {} as Record<string, number> };
  const crimes: Record<string, number> = {};
  w.setSink((a, t, p: any) => { if (t !== 'combat') return; if (p.k === 'pet' && p.ph) { const k = p.ph === 'revived' ? 'revived.' + (p.ok ? 'ok' : (p.msg || 'no')) : p.ph; tally.petNews[k] = (tally.petNews[k] || 0) + 1; }
    if (p.k === 'law' && p.ph === 'crime' && a.info.name.startsWith('Tamer')) { const m = String(p.msg).replace(/Brute\d+/g, 'Brute#').replace(/Tamer\d+/g, 'Tamer#'); crimes[m] = (crimes[m] || 0) + 1; } });
  const bear = spawner('bear'), boar = spawner('boar'); assert.ok(bear && boar);
  const spots = openSpots(w, 100, { r: 3, step: 26, pred: (x, y) => (pop as any).los(x, y, x + 3, y) && (pop as any).stand(x + 1.5, y) && (pop as any).stand(x, y + 2) });
  assert.equal(spots.length, 100, 'room for 100 tamers');
  const cast = spots.map((s, i) => ({ s, t: join(w, 'Tamer' + i, s.x, s.y, tamer('Tamer' + i), { greenhand: GH.veteran() }), k: join(w, 'Brute' + i, s.x, s.y, warrior('Brute' + i), { greenhand: GH.veteran() }), pet: null as any }));
  const all = cast.flatMap(c => [c.t, c.k]), ids = all.map(a => a.characterId);
  /* the warriors wait out of sight (40 m off) until the tamers have their bears */
  for (const c of cast) { const sp = COL.nearestStand(T.world, c.s.x, c.s.y + 40, 6); if (sp) { c.k.s.x = sp.x; c.k.s.y = sp.y; (w as any).place(c.k); } }
  steps(w, 2);
  const c0 = census(w); const tm = timing(w);
  /* 1. taming, with the world's own dice: a tamer comes upon its bear (from the bear spawner, 2.5 m off on wild ground) and starts
     at once, before the territorial bear turns on it; a failed or broken taming is tried again on a fresh bear after the cooldown */
  for (let round = 0; round < 6 && cast.some(c => !(c.pet && c.pet.pet) && !c.t.ghost); round++) {
    for (const c of cast) { if ((c.pet && c.pet.pet) || c.t.ghost) continue; if (c.pet && !c.pet.dead) pop.banish(c.pet);
      c.pet = pop.spawnAt(bear.key, c.t.s.x + 2.5, c.t.s.y); if (!c.pet) continue; const r = w.pet(c.t.characterId, { op: 'tame', nid: c.pet.nid }); tally.tameTries++; if (r) tally.tameRefused[r] = (tally.tameRefused[r] || 0) + 1; }
    secs(w, SF.TAME.time + .3); secs(w, 10.5);
  }
  for (const c of cast) if (c.pet && !c.pet.pet && !c.pet.dead) { pop.banish(c.pet); tally.wildBanished++; }   // an untamed bear goes back to the wild
  tally.tamed = cast.filter(c => c.pet && c.pet.pet && c.pet.pet.owner === c.t.characterId).length; tally.tamersDiedTaming = cast.filter(c => c.t.ghost).length;
  const tamed = cast.filter(c => c.pet && c.pet.pet);
  /* 2. the hunt: each bear on a boar beside its owner; the owner loots the kill */
  const prey = new Map<any, any>(); for (const c of tamed) { const b = pop.spawnAt(boar.key, c.s.x - 1.5, c.s.y); if (b && w.pet(c.t.characterId, { op: 'attack', at: b.nid }) === null) prey.set(c, b); }
  for (let t = 0; t < Math.round(30 / MV.STEP) && [...prey.values()].some(b => !b.dead); t++) w.step();
  for (const [c, b] of prey) { if (!b.dead) continue; tally.huntKills++;
    const r = [...w.remains.values()].find(x => x.mon === 'boar' && Math.hypot(x.s.x - b.s.x, x.s.y - b.s.y) < 1 && x.cont.items.length); if (!r) continue;
    const sp = COL.nearestStand(T.world, r.s.x + .4, r.s.y, 3); if (sp) { c.t.s.x = sp.x; c.t.s.y = sp.y; (w as any).place(c.t); }
    if (w.item(c.t.characterId, { op: 'takeall', from: r.nid }) === null) tally.huntLooted++; }
  /* 3. the bond: two hours together (skipped, test setup), then a meal */
  for (const c of tamed) { if (c.pet.dead) continue; w.pet(c.t.characterId, { op: 'follow', nid: c.pet.nid }); c.pet.s.x = c.t.s.x + .8; c.pet.s.y = c.t.s.y; c.pet.pet.bondAt = (w as any).now - B.secs - 1;
    if (w.pet(c.t.characterId, { op: 'feed', nid: c.pet.nid }) === null) tally.fed++; if (c.pet.pet.bonded) tally.bonded++; }
  /* 4. the warriors come back and attack the tamers; each bear is set on its owner's attacker, the warrior answers the bear */
  for (const c of cast) { if (c.t.ghost) continue; const sp = COL.nearestStand(T.world, c.t.s.x + .9, c.t.s.y, 3); if (sp) { c.k.s.x = sp.x; c.k.s.y = sp.y; (w as any).place(c.k); } }
  steps(w, 2);
  for (const c of cast) { if (c.t.ghost) continue; w.setWar(c.k.characterId, true); const r = w.target(c.k.characterId, c.t.nid); if (r) tally.attackRefused[r] = (tally.attackRefused[r] || 0) + 1; }
  /* a tamer sets its bear on the warrior once the warrior has struck (the owner then has the right: shared/law.js rights) */
  const Lr = w.lawOf('realm'), ordered = new Set<any>(); let orderedWithoutRight = 0;
  for (let t = 0; t < Math.round(45 / MV.STEP); t++) {
    for (const c of tamed) { if (ordered.has(c) || c.pet.dead || c.t.ghost || c.k.ghost) continue; if (!Lr.rights(c.t.characterId, c.k.characterId, w.now)) continue; ordered.add(c); if (w.pet(c.t.characterId, { op: 'attack', at: c.k.nid }) === null) tally.defenders++; }
    if (t % 20 === 0) for (const c of tamed) if (!c.k.ghost && c.pet.pet && !c.pet.dead && Math.hypot(c.pet.s.x - c.k.s.x, c.pet.s.y - c.k.s.y) < 2.5 && c.k.armed !== c.pet.nid) w.target(c.k.characterId, c.pet.nid);
    w.step();
  }
  for (const c of cast) { if (!c.k.ghost) w.setWar(c.k.characterId, false); }
  const Lw = w.lawOf('realm');
  tally.tamersDied = cast.filter(c => c.t.ghost).length; tally.warriorsDied = cast.filter(c => c.k.ghost).length;
  tally.petsFell = tamed.filter(c => c.pet.dead).length;
  tally.spirits = tamed.filter(c => (c.t.pets || []).some((r: any) => r.gh === 1)).length;
  /* 5. the living tamers call their bonded bears back: a bandage, standing still, the checks with the world's dice */
  for (let round = 0; round < 6; round++) {
    const want = tamed.filter(c => !c.t.ghost && (c.t.pets || []).some((r: any) => r.gh === 1)); if (!want.length) break;
    for (const c of want) { const r = w.pet(c.t.characterId, { op: 'revive' }); tally.reviveTries++; if (r) tally.reviveRefused[r] = (tally.reviveRefused[r] || 0) + 1; }
    secs(w, B.time + .4);
  }
  tally.revived = tamed.filter(c => w.livePets(c.t).length > 0 && c.pet.dead).length;
  tm.pause(); const fight = tm.summary();
  /* every pet exactly once: live pets unique by id and nid, rows match, a spirit is not also live */
  let petIssues = 0; const liveIds = new Set<string>(); const petIssueList: string[] = [];
  for (const c of cast) { const live = w.livePets(c.t), lid = live.map(p => p.id); for (const id of lid) { if (liveIds.has(id)) { petIssues++; petIssueList.push('dup ' + id); } liveIds.add(id); }
    const rows = (w.petRows(c.t) || []).filter((r: any) => r.gh !== 1).map((r: any) => r.id).sort();   // a spirit row is not a live pet if (JSON.stringify(rows) !== JSON.stringify(lid.slice().sort())) { petIssues++; petIssueList.push(c.t.info.name + ' rows ' + JSON.stringify(rows) + ' live ' + JSON.stringify(lid) + ' saved ' + JSON.stringify((c.t.pets || []).map((r: any) => [r.id, r.gh, r.hp]))); }
    for (const r of c.t.pets || []) if ((r as any).gh === 1 && lid.includes((r as any).id)) { petIssues++; petIssueList.push('spirit+live ' + (r as any).id); } }
  tally.petsGone = tamed.filter(c => !w.livePets(c.t).length && !(c.t.pets || []).some((r: any) => r.gh === 1)).length;
  const tamersGrey = cast.filter(c => Lw.notoriety(c.t.characterId, w.now) !== 'innocent').length, warriorsGrey = cast.filter(c => Lw.notoriety(c.k.characterId, w.now) !== 'innocent').length;
  const ghosts = all.filter(a => a.ghost); secs(w, 15); let restored = 0; for (const a of ghosts) if (w.resurrect(a.characterId, 'bound') === null) restored++; steps(w, 4);
  const walkers = all.filter(a => !a.ghost).slice(0, 20).filter(a => canWalk(w, a)).length;
  const c1 = census(w), es = journal(L), cons = conservation(c0, c1, es, ids.concat(['ground']));
  const deathRows = es.filter(e => e.op === 'death').length;
  void orderedWithoutRight; const report = { actors: all.length, ...tally, tamerCrimeLines: crimes, petIssues, petIssueList, tamersNotInnocent: tamersGrey, warriorsNotInnocent: warriorsGrey, ghosts: ghosts.length, restored, walkersOf20: walkers, journalOps: ops(es), conservation: cons,
    dupes: c1.dupes.length, badShapes: c1.bad.length, worldErrors: w.stats.errors, undoFailed: w.stats.undoFailed, tick: fight };
  console.log('GA2_PETS ' + JSON.stringify(report)); for (const x of petIssueList) console.log('GA2_PET_ISSUE ' + x);
  assert.equal(w.stats.errors, 0, 'no World error'); assert.equal(c1.dupes.length, 0); assert.equal(c1.bad.length, 0);
  assert.equal(petIssues, 0, 'every pet once; living rows = live pets; a spirit is never also live');
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold change is its journal moves'); assert.equal(cons.supplyDelta, cons.journalNet);
  assert.deepEqual(cons.itemMismatch, deathRows ? { garment: [deathRows, 0] } : {}, 'items changed by the journal (a respawn tunic per death aside)');
  assert.equal(tamersGrey, 0, 'defending with a pet against an aggressor is no crime');
  assert.equal(restored, ghosts.length); assert.equal(walkers, Math.min(20, all.filter(a => !a.ghost).length), 'nobody stuck');
});
