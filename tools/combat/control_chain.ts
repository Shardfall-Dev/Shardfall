/* QA III (issue #506) campaign 1: how long can attackers keep one character rooted? A seeded tick simulator (50 ms, MG.TICK) over the
   game's own rules: spell timings, mana and recovery from SF.MAGERY (Paralyzing Bind magery.38, Wall of Paralysis magery.47), the bind
   and immunity rules from server/src/world/magic.ts (bindCast, bindBreak, pinRoot), and the Paralyzing Blow from SF.PROC (roll, ccApply
   with its shared diminishing returns), swing timing SF.swingDelay and SF.hitChance for a GM pike wielder.
     node --import tsx tools/combat/control_chain.ts [N=2000] [--json out.json]
   Each attacker plays the strongest timing it can: a mage holds its prepared spell and lets it go on the last tick before the victim's
   feet would be free (or the first tick after the immunity ends); a wall goes under the victim whenever it is free (a fresh entry).
   rules 'v0302' is the online server as merged in v0.302 (a wound never breaks a bind; a wall ignores and does not start the immunity);
   rules 'refresh' is PR #518's first commit (a wound breaks a bind, a wall honours the immunity, but a bind on the bound refreshes it);
   rules 'now' is the game as this branch leaves it, online and offline: also no refresh while bound (docs/STANDING_DECISIONS.md
   2026-12-14), straight from server/src/world/magic.ts bindCast. The victim never dies (hp is not
   modelled), never moves out of reach and never casts (Blink Step, which is allowed while rooted, is reported separately). */
import adapter = require('../../shared/game-rules-adapter');
import fs = require('node:fs');
import { bindCast, bindBreak, pinRoot } from '../../server/src/world/magic';

const SF = adapter.load().SF, MG = SF.MAGERY, PROC = SF.PROC, TICK = MG.TICK, SPAN = 60;
type Rules = 'v0302' | 'refresh' | 'now';
/* bindCast as merged up to v0.302 and in #518's first commit: a bind on the bound refreshes it (the later end wins) */
function bindCastRefresh(R: number, st: { bindEnd?: number }, now: number): { dur: number; immune?: true } {
  if (st.bindEnd !== undefined && now >= st.bindEnd && now < st.bindEnd + MG.CONTROL_IMMUNE) return { dur: 0, immune: true };
  const dur = MG.ceilTick(MG.bindDuration(true, M, R));
  st.bindEnd = Math.max(st.bindEnd !== undefined && now < st.bindEnd ? st.bindEnd : 0, now + dur);
  return { dur };
}
const cast = (rules: Rules, R: number, st: { bindEnd?: number }, now: number) => rules === 'now' ? bindCast(SF, M, R, true, false, st, now) : bindCastRefresh(R, st, now);
interface Victim { R: number; rootUntil?: number; pinUntil?: number; st: { bindEnd?: number }; ccr: any }
interface Mage { kind: 'bind' | 'wall'; mana: number; prepEnd: number; held: boolean; readyAt: number; casts: number }
interface Warrior { next: number; cd: any; hits: number; pins: number }
const rng32 = (seed: number) => PROC.rng(seed);
const rooted = (v: Victim, t: number) => !!(v.rootUntil && v.rootUntil > t + 1e-9);
const immune = (v: Victim, t: number) => v.st.bindEnd !== undefined && t >= v.st.bindEnd && t < v.st.bindEnd + MG.CONTROL_IMMUNE;
function mage(kind: 'bind' | 'wall'): Mage { return { kind, mana: 100, prepEnd: -1, held: false, readyAt: 0, casts: 0 }; }
const SPELL = { bind: MG.SPELL['magery.38'], wall: MG.SPELL['magery.47'] };
const M = 100, REGEN = SF.SK.manaRegen(100, 100, 0, false);   // GM mage, 100 int, 100 meditation, passive regeneration
function run(seed: number, who: string[], R: number, rules: Rules) {
  const rng = rng32(seed), v: Victim = { R, st: {}, ccr: {} };
  const mages = who.filter(k => k === 'bind' || k === 'wall').map(k => mage(k as 'bind' | 'wall'));
  const pike = SF.WEAPONS.pike, warriors: Warrior[] = who.filter(k => k === 'pike').map(() => ({ next: rng() * 2, cd: PROC.newCd(), hits: 0, pins: 0 }));
  let rootT = 0, run0 = -1, longest = 0, wounds = 0;
  const steps = Math.round(SPAN / TICK);
  for (let i = 0; i < steps; i++) {
    const t = i * TICK;
    for (const m of mages) {
      m.mana = Math.min(100, m.mana + REGEN * TICK); const sp = SPELL[m.kind];
      if (!m.held && m.prepEnd < 0 && t >= m.readyAt && m.mana >= sp.mp) { m.mana -= sp.mp; m.prepEnd = t + sp.prep; }
      if (m.prepEnd >= 0 && t >= m.prepEnd - 1e-9) { m.prepEnd = -1; m.held = true; }
      if (!m.held) continue;
      const free = !rooted(v, t + TICK);   // the feet would be free on the next tick
      const fx = rules !== 'v0302', bound = rules === 'now' && v.st.bindEnd !== undefined && t < v.st.bindEnd;   // nothing to gain: bindCast would answer held
      if (m.kind === 'bind') {
        if (!free || bound || immune(v, t)) continue;   // bindCast refuses the immune in both rule sets: wait for it to end
        const r = cast(rules, v.R, v.st, t); if (r.dur > 0) v.rootUntil = Math.max(v.rootUntil || 0, t + r.dur);
      } else {
        if (!free || bound || (fx && immune(v, t))) continue;
        if (fx) { const r = cast(rules, v.R, v.st, t); if (r.dur > 0) v.rootUntil = Math.max(v.rootUntil || 0, t + r.dur); }
        else v.rootUntil = Math.max(v.rootUntil || 0, t + MG.ceilTick(MG.bindDuration(true, M, v.R)));   // v0.302 fieldStep: no immunity, no bindEnd
      }
      m.held = false; m.readyAt = t + MG.RECOVERY; m.casts++;
    }
    for (const w of warriors) {
      if (t < w.next) continue;
      const iv = SF.swingDelay(100, pike, 100, 100); w.next = t + iv;
      if (rng() >= SF.hitChance(100, 100)) continue;
      w.hits++; wounds++;
      if (rules !== 'v0302') bindBreak(v.st, v, t);   // the wound first, then the blow's proc (World PvP blow order)
      const p = PROC.roll({ w: pike, event: 'hit', interval: iv, skill: 100, now: t, cd: w.cd, target: {} }, rng);
      if (p) { const got = PROC.ccApply(v.ccr, 'root', PROC.durOf(p.def, true), t, false); if (got > 0) { w.pins++; if (rules !== 'v0302') pinRoot(v.st, v, t, got); else v.rootUntil = Math.max(v.rootUntil || 0, t + got); } }
    }
    const r = rooted(v, t);
    if (r) { rootT += TICK; if (run0 < 0) run0 = t; longest = Math.max(longest, t + TICK - run0); } else run0 = -1;
  }
  return { share: rootT / SPAN, longest, casts: mages.map(m => m.casts), wounds, pins: warriors.reduce((n, w) => n + w.pins, 0) };
}
const SCEN: [string, string[]][] = [
  ['1v1 bind mage', ['bind']], ['1v1 wall mage', ['wall']], ['1v1 pike', ['pike']],
  ['2v1 bind + pike', ['bind', 'pike']], ['2v1 bind + wall', ['bind', 'wall']], ['2v1 two bind mages', ['bind', 'bind']],
  ['3v1 bind + wall + pike', ['bind', 'wall', 'pike']], ['3v1 two bind mages + pike', ['bind', 'bind', 'pike']], ['4v1 two bind + two wall', ['bind', 'bind', 'wall', 'wall']]];
const N = +(process.argv[2] || 2000), jsonAt = process.argv.indexOf('--json'), out: any = { N, span: SPAN, tick: TICK, seeds: `seed = 7919 * (i + 1) + 31 * scenario + R`, rows: [] };
const pct = (xs: number[], q: number) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
console.log(`control chains, ${N} seeded 60 s fights per row (tick ${TICK} s); share = rooted time / 60 s; longest = longest unbroken root`);
console.log('scenario'.padEnd(30) + 'R    rules   share(mean)  longest(mean / p99 / max)  binds+walls  pins');
SCEN.forEach(([name, who], si) => { for (const R of [0, 100]) for (const rules of ['v0302', 'refresh', 'now'] as Rules[]) {
  const sh: number[] = [], lg: number[] = []; let casts = 0, pins = 0;
  for (let i = 0; i < N; i++) { const r = run(7919 * (i + 1) + 31 * si + R, who, R, rules); sh.push(r.share); lg.push(r.longest); casts += r.casts.reduce((a, b) => a + b, 0); pins += r.pins; }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const row = { scenario: name, who, R, rules, share: mean(sh), longest: mean(lg), longestP99: pct(lg, .99), longestMax: Math.max(...lg), castsPerFight: casts / N, pinsPerFight: pins / N };
  out.rows.push(row);
  console.log(name.padEnd(30) + String(R).padEnd(5) + rules.padEnd(10) + (100 * row.share).toFixed(1).padStart(8) + ' %   ' + row.longest.toFixed(2).padStart(7) + ' / ' + row.longestP99.toFixed(2).padStart(6) + ' / ' + row.longestMax.toFixed(2).padStart(6) + ' s   ' + row.castsPerFight.toFixed(1).padStart(8) + '   ' + row.pinsPerFight.toFixed(2).padStart(5));
} });
if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
