/* Gameplay audit II, item 6: magic PvP at 200 actors. 100 duels of two mages each, both sides casting real spells through the
   gateway's commands (w.cast prep / release, w.step), reagents from the pack, real dice (fizzles happen), a mage that is low
   heals itself with Greater Mend, an empty one meditates. The first caster of each pair is the aggressor (turns grey); the other
   answers lawfully. Then the ghosts report their killers (only a murder of an innocent is reportable), the winners loot the
   bodies (w.item takeall), the dead are restored at their shrine (w.resurrect). Checked: every gold piece and item against the
   journal, reagents used = the spell.cast rows, unique item ids, no World error, and the tick time of the fight.
   Test setup, said here: the mages are veterans (Greenhand renounced), their skills and Intelligence are set, the spellbooks hold
   six spells and each pack 25 of every reagent and 150 gold; the world's spawners are off (no creature joins the duels). */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, world, join, character, setSkill, give, openSpots, timing, census, journal, conservation, ops, secs, steps, canWalk, MV, type Actor } from './2026-12-17-ga2-lib';

const MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.05', 'magery.12', 'magery.18', 'magery.29', 'magery.30', 'magery.42'];
const ATTACK = ['magery.42', 'magery.30', 'magery.18', 'magery.12', 'magery.05'];   // the strongest the mana allows

function mage(name: string) {
  const ch = character(name, [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], { str: 25, dex: 15, int: 40 });
  setSkill(ch, 'magery', 100); setSkill(ch, 'evaluatingintelligence', 100); setSkill(ch, 'meditation', 80); setSkill(ch, 'resistingspells', 60);
  ch.int = 100; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  const book = ch.pack.items.find((i: any) => i.id === 'spellbook'); book.spells = BOOK.slice().sort();
  for (const r of REGS) give(ch, r, 25);
  give(ch, 'gold', 150);
  return ch;
}

test('magic PvP: 200 mages in 100 duels, both sides casting; murders reported, bodies looted, ghosts restored; everything conserved', () => {
  const { w, L } = world({ spawners: false });
  const tally = { preps: 0, fizzles: 0, held: 0, landed: 0, heals: 0, meditations: 0, refusedPrep: {} as Record<string, number>, refusedRelease: {} as Record<string, number>, attacked: 0, phases: {} as Record<string, number> };
  w.setSink((a, t, p: any) => { if (t !== 'combat' || p.k !== 'spell' && p.k !== 'law') return; if (p.k === 'law') { if (p.ph === 'attacked') tally.attacked++; return; }
    if (p.ph === 'fizzle') tally.fizzles++; else if (p.ph === 'held') tally.held++; if (p.ph) tally.phases[p.ph] = (tally.phases[p.ph] || 0) + 1; });
  const spots = openSpots(w, 100, { r: 2, step: 24, pred: (x, y) => (w.population('realm', false) as any).los(x - 1.5, y, x + 1.5, y) });
  assert.equal(spots.length, 100, 'room for 100 duels');
  const pairs: { a: Actor; b: Actor }[] = [];
  for (let i = 0; i < 100; i++) { const s = spots[i];
    pairs.push({ a: join(w, 'Aggressor' + i, s.x - 1.5, s.y, mage('Aggressor' + i), { greenhand: GH.veteran() }), b: join(w, 'Defender' + i, s.x + 1.5, s.y, mage('Defender' + i), { greenhand: GH.veteran() }) }); }
  const all = pairs.flatMap(p => [p.a, p.b]); const ids = all.map(a => a.characterId);
  w.step();
  const c0 = census(w); const regs0 = all.reduce((s, a) => s + REGS.reduce((t, r) => t + SF.count(a.ch.pack, r), 0), 0);
  const Lw = w.lawOf('realm');
  const tm = timing(w);
  const opp = new Map<Actor, Actor>(); for (const { a, b } of pairs) { opp.set(a, b); opp.set(b, a); }
  const started = new Set<Actor>(pairs.map(p => p.a));   // the defender starts only once it has the right to answer
  /* one decision per mage per tick, as a player at the keyboard */
  const act = (m: Actor) => {
    const o = opp.get(m)!; if (m.ghost || o.ghost) return;
    if (!started.has(m)) { if (Lw.rights(m.characterId, o.characterId, w.now)) started.add(m); else return; }
    const g = m.mg as any;
    if (g.held) { const tgt = g.held.id === 'magery.29' ? m.nid : o.nid; const r = w.cast(m.characterId, { op: 'release', nid: tgt }); if (r) { tally.refusedRelease[r] = (tally.refusedRelease[r] || 0) + 1; w.cast(m.characterId, { op: 'cancel' }); } else if (tgt === o.nid) tally.landed++; else tally.heals++; return; }
    if (g.prep || g.med || w.now < g.readyAt) return;
    const max = SF.maxHp(m.ch);
    const want = m.hp < max * .4 && m.mana >= MG.SPELL['magery.29'].mp ? 'magery.29' : ATTACK.find(id => m.mana >= MG.SPELL[id].mp);
    if (!want) { if (!w.cast(m.characterId, { op: 'meditate' })) tally.meditations++; return; }
    const r = w.cast(m.characterId, { op: 'prep', spell: want });
    if (r) tally.refusedPrep[r] = (tally.refusedPrep[r] || 0) + 1; else tally.preps++;
  };
  const limit = Math.round(240 / MV.STEP); let t = 0;
  /* a ghost reports at once (the report window is LAW.reportSeconds): a defender killed by its aggressor reports a murder; an
     aggressor killed while grey has nothing to report */
  let reported = 0, refusedReport = 0, defenderUnreportable = 0; const reportWhy: Record<string, number> = {}; const reportedOf = new Set<Actor>();
  const reportNow = () => { for (const { a, b } of pairs) for (const [v, k] of [[b, a], [a, b]] as [Actor, Actor][]) {
    if (!v.ghost || reportedOf.has(v)) continue; reportedOf.add(v); const r = w.report(v.characterId, k.characterId);
    if (r === null) { reported++; assert.notEqual(w.report(v.characterId, k.characterId), null, 'a second report of the same death is refused'); }
    else { refusedReport++; reportWhy[r] = (reportWhy[r] || 0) + 1; if (v === b) defenderUnreportable++; }
  } };
  for (; t < limit; t++) { for (const m of all) act(m); w.step(); reportNow(); if (pairs.every(p => p.a.ghost || p.b.ghost)) break; }
  tm.pause();
  const fight = tm.summary();
  const deaths = all.filter(a => a.ghost), aggrDied = pairs.filter(p => p.a.ghost).length, defDied = pairs.filter(p => p.b.ghost).length, unresolved = pairs.filter(p => !p.a.ghost && !p.b.ghost).length;
  const longCounts = pairs.reduce((s, p) => s + Lw.counts(p.a.characterId, w.now).long, 0);
  const greyAfter = pairs.filter(p => Lw.notoriety(p.a.characterId, w.now) !== 'innocent').length, defendersGrey = pairs.filter(p => Lw.notoriety(p.b.characterId, w.now) !== 'innocent').length;
  /* the winners loot: walk onto the body (set down beside it) and take everything */
  let looted = 0, lootGold = 0, lootRefused: Record<string, number> = {};
  for (const { a, b } of pairs) for (const [v, k] of [[b, a], [a, b]] as [Actor, Actor][]) {
    if (!v.ghost || k.ghost) continue; const body = [...w.remains.values()].find(r => r.owner === v.characterId); if (!body) continue;
    k.s.x = body.s.x + .4; k.s.y = body.s.y; (w as any).place(k); const g = SF.count(body.cont, 'gold');
    const r = w.item(k.characterId, { op: 'takeall', from: body.nid }); if (r) { lootRefused[r] = (lootRefused[r] || 0) + 1; continue; } looted++; lootGold += g;
  }
  secs(w, 15);
  let restored = 0; for (const v of deaths) if (w.resurrect(v.characterId, 'bound') === null) restored++;
  steps(w, 4);
  const walkers = all.filter(a => !a.ghost).slice(0, 20).filter(a => canWalk(w, a)).length;
  const c1 = census(w); const es = journal(L); const cons = conservation(c0, c1, es, ids.concat(['ground']));
  const regs1 = all.reduce((s, a) => s + REGS.reduce((t, r) => t + SF.count(a.ch.pack, r), 0), 0) + [...w.remains.values()].reduce((s, r) => s + REGS.reduce((t, x) => t + SF.count(r.cont, x), 0), 0);
  const castRows = es.filter(e => e.op === 'spell.cast'); const regRows = castRows.reduce((s, e) => s + e.items.reduce((t, m) => t + m.qty, 0), 0);
  const report = { actors: 200, duels: 100, simulated: Math.round(t * MV.STEP), preps: tally.preps, held: tally.held, fizzles: tally.fizzles, landedReleases: tally.landed, selfHeals: tally.heals, meditations: tally.meditations, spellPhases: tally.phases,
    refusedPrep: tally.refusedPrep, refusedRelease: tally.refusedRelease, attackedNotices: tally.attacked, deaths: deaths.length, aggressorsDied: aggrDied, defendersDied: defDied, unresolved,
    reported, refusedReport, reportWhy, defenderUnreportable, longCountsOnAggressors: longCounts, aggressorsNotInnocent: greyAfter, defendersNotInnocent: defendersGrey, looted, lootGold, lootRefused, restored, walkersOf20: walkers,
    reagentsUsed: regs0 - regs1, castRows: castRows.length, reagentRows: regRows, journalOps: ops(es), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length, worldErrors: w.stats.errors, undoFailed: w.stats.undoFailed, tick: fight };
  console.log('GA2_MAGIC_PVP ' + JSON.stringify(report));
  assert.equal(w.stats.errors, 0, 'no World error'); assert.equal(c1.dupes.length, 0, 'no duplicated item id'); assert.equal(c1.bad.length, 0);
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold change is its journal moves'); assert.equal(cons.supplyDelta, cons.journalNet, 'gold that exists changed by sources minus sinks');
  /* the respawn tunic (protected, untradeable, no price) is put on every ghost with no journal row: counted, not a value leak */
  assert.deepEqual(cons.itemMismatch, deaths.length ? { garment: [deaths.length, 0] } : {}, 'every item id changed by what the journal made minus destroyed');
  assert.equal(longCounts, reported, 'one long-term count per accepted report');
  assert.equal(regs0 - regs1, regRows, 'reagents used = the spell.cast rows');
  assert.ok(tally.preps > 1000, 'the duels were fought with spells');
  assert.equal((tally.phases.held || 0) + (tally.phases.fizzle || 0) + (tally.phases.interrupted || 0), tally.preps, 'every preparation ended held, fizzled or interrupted');
  assert.equal(tally.phases.released, tally.landed + tally.heals, 'every release the server took was told to its caster');
  assert.equal(deaths.length, restored, 'every ghost restored at its shrine');
  assert.equal(walkers, Math.min(20, all.filter(a => !a.ghost).length), 'nobody stuck');
});
