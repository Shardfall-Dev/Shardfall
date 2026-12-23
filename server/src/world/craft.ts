/* MP-05-05 crafting online — smelting, every recipe of the registry, quality, the maker's mark, what a failure costs, and repairs
   are the server's. The rules are the offline game's (src/rules.js SF.craftPlan / SF.craftAttempt / SF.repairPlan / SF.repair,
   src/equipment.js and src/skills.js for the rest of the registry; src/game.js craftStation / toolState / startCraft /
   finishCraft and the 'repair' task); this file holds the few lines of game.js that decide where and whether an attempt may run.
     · Stations come from the game build (server/data/resources.json `stations`, exported by tools/export-world.py from
       game.js STATIONS): a forge, an anvil (which works only with a forge burning within 2 m), a workbench, an alchemy still, a
       cooking fire. A recipe at station 'any' (Cartography, Inscription) is made where the character stands.
     · An attempt is one command on the character (MP-01-04: all or nothing): SF.craftAttempt takes the inputs and gives the
       piece, or on a failed roll takes a quarter of each input (rounded up); the tool loses one use; the skill learns inside the
       recipe's window (SK.CRAFT_WINDOW); Inscription spends the spell's mana.
   Pure apart from the state it is given: no I/O, no timers; the caller owns time and randomness. */
import { findTool, spendTool, learn, note, type Learned } from './gather';
import LOCKS = require('../../../shared/locks');   // UOR-1e: the one lock model (a crafted lockbox's key)

export const CRAFT = { reach: 2.2, forgeBy: 2.01, slack: .35, still: .5, again: .25, maxBatch: 20, combat: 6 };
export type Station = [string, number, number];
const STATION_N: Record<string, string> = { forge: 'forge', bench: 'workbench', still: 'alchemy still', fire: 'cooking fire', spin: 'spinning wheel', loom: 'loom' };   // spin, loom: CRAFT-06 home stations only (src/textiles.js)

/* game.js nearestStation: the nearest station of these kinds within reach of (x, y), or null */
export function nearestStation(list: Station[], kinds: string[], x: number, y: number, reach = CRAFT.reach + CRAFT.slack): Station | null {
  let best: Station | null = null, bd = reach;
  for (const s of list) if (kinds.includes(s[0])) { const d = Math.hypot(s[1] + .5 - x, s[2] + .5 - y); if (d <= bd) { bd = d; best = s; } }
  return best;
}
/* game.js craftStation: the station a recipe needs, in reach; a reason otherwise */
export function stationFor(list: Station[], r: any, x: number, y: number): { st: Station | null; why?: string } {
  if (r.station === 'any') return { st: ['any', Math.floor(x), Math.floor(y)] };
  if (r.station === 'anvil') {
    const a = nearestStation(list, ['anvil'], x, y); if (!a) return { st: null, why: 'Move next to an anvil.' };
    if (!list.some(s => s[0] === 'forge' && Math.hypot(s[1] - a[1], s[2] - a[2]) <= CRAFT.forgeBy)) return { st: null, why: 'This anvil needs a forge burning within 2 m.' };
    return { st: a };
  }
  const s = nearestStation(list, [r.station], x, y);
  return s ? { st: s } : { st: null, why: 'Move next to the ' + (STATION_N[r.station] || r.station) + '.' };
}

export interface CraftCmd { op: string; rid?: string; n?: number; mat?: string; sec?: string; mark?: boolean; item?: string }
export interface Plan { r: any; mat: string | null; sec: string | null; plan: any }
/* the recipe and its materials as the client named them (game.js startCraft), or a reason */
export function planFor(SF: any, ch: any, cmd: CraftCmd): Plan | string {
  const r = cmd.rid && Object.prototype.hasOwnProperty.call(SF.RECIPE, cmd.rid) ? SF.RECIPE[cmd.rid] : null; if (!r) return 'There is no such recipe.';
  let mat: string | null = null, sec: string | null = null;
  if (r.prim) { mat = cmd.mat || r.defMat; if (!validMat(SF, r.prim, mat!)) return 'That material cannot be used for this.'; }
  else if (cmd.mat) return 'That recipe takes no choice of material.';
  if (r.sec) { sec = cmd.sec || r.defSec; if (!validMat(SF, r.sec, sec!)) return 'That material cannot be used for this.'; }
  else if (cmd.sec) return 'That recipe takes no second material.';
  return { r, mat, sec, plan: SF.craftPlan(ch, ch.pack, r, mat, sec) };
}
function validMat(SF: any, prim: string, m: string) {
  const own = (o: any) => !!o && Object.prototype.hasOwnProperty.call(o, m);
  if (prim === 'metal') return own(SF.METAL); if (prim === 'wood') return own(SF.WOOD); if (prim === 'hide') return own(SF.EQ && SF.EQ.HIDES);
  return own(SF.MAT);
}
/* game.js toolState; loan (MP-05-10b, game.js tongsLoan): Mara lends her tongs at her anvil while Holdfast is active (your own are
   used first; hers wear nothing of yours) */
export function toolOf(SF: any, ch: any, r: any, loan = false): { ok: boolean; it?: any; why?: string } {
  if (!r.tool) return { ok: true }; const it = findTool(SF, ch, r.tool);
  return it ? { ok: true, it } : loan && r.tool === 'tongs' ? { ok: true } : { ok: false, why: `Needs ${String(SF.ITEMS[r.tool].n).toLowerCase()}.` };
}
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.');
/* why this attempt cannot run here and now, or null (game.js startCraft / finishCraft checks) */
export function refuseCraft(SF: any, ch: any, p: Plan, stn: { st: Station | null; why?: string }, mana: number, loan = false): string | null {
  if (!stn.st) return stn.why!;
  const t = toolOf(SF, ch, p.r, loan); if (!t.ok) return t.why!;
  if (p.r.insc) { const sp = SF.MAGERY.SPELL[p.r.insc]; if (!SF.MAGERY.bookSpells(ch.pack).has(p.r.insc)) return 'That spell is not in your spellbook.'; if (mana < sp.mp) return `You need ${sp.mp} mana to scribe ${sp.n}.`; }
  if (!p.plan.ok) return cap1(p.plan.reason);
  return null;
}

export interface Attempt {
  ok: boolean; why?: string; success?: boolean; exceptional?: boolean; items?: any[]; lost?: { id: string; mat: string | null; n: number }[];
  used: { def: string; qty: number }[]; learned: Learned[]; broke?: { sid: string; def: string } | null; lookChanged?: boolean; mana: number;
}
/* the room a recipe's by-products need besides its piece (the lockbox's key: shared/locks.js), or null */
export function byproductRoom(SF: any, r: any): { slots: number; kg: number } | null {
  return r && r.out === 'lockbox' ? { slots: 1, kg: SF.ITEMS[LOCKS.KEY].kg } : null;
}
/* one attempt (game.js finishCraft): checks already passed. Precondition failures (no room) cost nothing */
export function attempt(SF: any, ch: any, p: Plan, rng: () => number, now: number, mark: boolean, loan = false): Attempt {
  const r = p.r, out: Attempt = { ok: false, used: [], learned: [], mana: 0 };
  const tool = toolOf(SF, ch, r, loan).it, wasHeld = !!tool && ch.equip && ch.equip.weapon === tool;
  /* CR-QA-001 (docs/audits/CRAFTING_CURRENT_STATE.md): a by-product (the lockbox's key) is part of the one capacity check, so a full
     pack refuses the attempt (costing nothing) instead of ending over its limit */
  const cap = SF.EQ.capFor(ch), by = byproductRoom(SF, r);
  const res = SF.craftAttempt(ch, ch.pack, p.plan, rng, by ? { slots: cap.slots - by.slots, kg: cap.kg - by.kg } : cap, { mark });
  if (!res.ok) return Object.assign(out, { why: cap1(String(res.reason || 'not possible')) });
  out.ok = true; out.success = !!res.success; out.exceptional = !!res.exceptional;
  if (r.insc) out.mana = SF.MAGERY.SPELL[r.insc].mp;
  learn(SF, ch, r.skill, p.plan.chance, res.success, SF.SK.CRAFT_WINDOW(p.plan.diff), rng, now, out.learned);
  if (tool && spendTool(SF, ch, tool)) { out.broke = { sid: tool.sid, def: tool.id }; out.lookChanged = wasHeld; }
  if (res.success) {
    const it = res.items[0];
    if (it.id === 'lockbox') {   // a tinker's box is as hard as its maker was skilled, and its own key comes with it (shared/locks.js, UOR-1e)
      const key = SF.newItem(LOCKS.KEY, 1, LOCKS.fit(it, SF.SK.value(ch, 'tinkering'), rng, 'lockbox')); SF.addItem(ch.pack, key, null); res.items.push(key);
    }
    if (it.id === 'trapbox') Object.assign(it, { power: Math.max(1, Math.round(SF.SK.value(ch, 'tinkering'))), armed: true });
    out.items = res.items; for (const l of p.plan.lines) out.used.push({ def: l.id, qty: l.qty });
  } else { out.lost = res.lost; for (const l of res.lost) out.used.push({ def: l.id, qty: l.n }); }
  return out;
}

/* ---------- repairs (game.js ACT.repair and the 'repair' task) ---------- */
export const repairKinds = (SF: any, def: string) => SF.repairSkill(def) === 'blacksmithy' ? ['anvil', 'forge'] : ['bench'];
export function refuseRepair(SF: any, ch: any, it: any, list: Station[], x: number, y: number): string | null {
  if (!it) return 'That item is gone; nothing is repaired.';
  if (!SF.WEARABLE(it.id)) return 'That cannot be repaired.';
  const k = SF.repairSkill(it.id);
  if (!nearestStation(list, repairKinds(SF, it.id), x, y)) return k === 'blacksmithy' ? 'Repair metal at an anvil or a forge.' : 'Repair this at a workbench.';
  if (!SF.count(ch.pack, 'repairkit')) return 'You need a repair kit.';
  const rp = SF.repairPlan(it); if (!rp.ok) return cap1(rp.reason);
  return null;
}
export interface Repaired { ok: boolean; why?: string; success: boolean; maxc?: number; lost?: number; learned: Learned[] }
/* checks passed: the kit is spent, the skill checked against how worn the piece is, and on success it is mended */
export function repairOne(SF: any, ch: any, it: any, rng: () => number, now: number): Repaired {
  const out: Repaired = { ok: false, success: false, learned: [] }, k = SF.repairSkill(it.id);
  if (!SF.removeQty(ch.pack, 'repairkit', 1)) return Object.assign(out, { why: 'You need a repair kit.' });
  out.ok = true;
  const rd = SF.SK.repairDiff(it.cond === undefined ? 100 : it.cond, it.maxc || 100), before = { str: ch.str, dex: ch.dex, int: ch.int };
  const c = SF.SK.check(ch, k, rd - 25, rd + 25, { rng, now, target: 'repair', locks: ch.statLocks }); note(SF, ch, before, k, c.learn, out.learned);
  if (!c.success) return out;
  const r = SF.repair(it, { skill: SF.SK.value(ch, k), rng });
  if (!r.ok) return Object.assign(out, { why: cap1(String(r.reason)) });
  return Object.assign(out, { success: true, maxc: r.maxc, lost: r.lost || 0 });
}
