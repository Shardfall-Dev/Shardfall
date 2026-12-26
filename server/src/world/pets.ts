/* MP-05-07 — taming and pets online (docs/server/PETS.md). The rules are the offline game's (src/game.js tameStart, TASKS.tame,
   petTick, petCommand, the pet save rows and petLoadPos; src/skills.js TAME_MIN, tameWindow, controlChance, PET_LIMIT):
     · Animal Taming: a creature whose kind has a taming minimum (SF.SK.TAME_MIN), not a boss, within 3 m and in sight, not
       angry at you, with a slot free (SF.SK.PET_LIMIT); 4 s standing still (SF.TAME.time) while it holds still too; then the
       skill check on the taming window (min − 25 … min + 25). Success: it accepts you as master. Failure: by its bite chance
       (MON.bite, exported as species `bite`) it turns on you. One try every 10 s.
     · A pet follows (a step behind you, catching up at once when you are more than 24 m away: stairs, recall), stays, or attacks
       the creature you name, with its own blows (beastBlow: the species' attack against the other's defence and armour). A
       creature it strikes turns on it; a pet that dies is gone (no remains), as offline.
     · Commands obey the control chance (80% Taming + 20% Animal Lore against the creature's minimum; anyone commands one of
       45 or less); a pet that cannot see you does not hear you. Release lets it go for good.
     · Pets belong to their owner's character: written with the character (game.characters.pets), out of the world while the
       owner is, back beside the owner (a pet told to stay: where it was left, if it can stand there).
   Pure: no I/O, no timers; the world (world.ts) and the population (creatures.ts) call these. */
import type { Species } from './creatures';
import { monT2A } from './combat';
import PO = require('../../../shared/petorders');   // controls C14: what follow / stay / attack / guard / halt mean, shared with the game
import DR = require('../../../shared/dragons');
import RH = require('../../../shared/rarehues');   // owner 12-19: rare coats

export const PET = {
  follow: { dx: -.8, dy: .8, near: .8, catchUp: 24 },   // petTick: the spot behind the owner, close enough, the jump to catch up
  regen: .5, calm: 6,                                    // petTick: half a point a second once it has not been hurt for a while
  tameCd: 10, still: .5,                                 // ABIL.tame cd; moving more than this ends the attempt (P.task still)
  cmdRange: 24, attackRange: 14,                         // a pet hears its owner within this; an attack names a creature within this
  max: 5,                                                // SF.SK.PET_LIMIT (read from the rules when they have it)
};
export type PetOrder = PO.Order;   // controls C14: + guard (go for whoever attacks the owner) and halt (Stop: passive until the next order), shared/petorders.js
/* pets that grow (src/skills.js SK.PET_GROW, docs/design/PET_TRAINING.md): fighting, defence (tenths of a point), tactics (tenths of a
   percent), toughness (health) */
export interface Grow { a?: number; d?: number; t?: number; h?: number }
export interface PetState { owner: string; ownerName: string; row: string; order: PetOrder; tgt: number; ready: number; loyal: number; look?: number; fedAt?: number; pack?: any[]; bondAt?: number; bonded?: boolean; gr?: Grow; grAt?: Record<string, number>; hue?: string; coat?: number; q?: number }   // gr / grAt: what it has learned and when each line last learned (SK.PET_GROW)   // SBX-14: bondAt, the world time its bond began (now − the row's bond); bonded   // UOR-5b: pack, a pack animal's own items   // MP-05-07b: fedAt, world time of its last meal (unset: now)
/* the saved row (the offline save's pets[] entry, by actor id): kept on the character, at most PET.max */
export interface PetRow { id: string; type: string; hp: number; order: PO.SavedOrder; x: number; y: number; loyal: number; fedAgo?: number; pack?: any[]; rd?: 1; bond?: number; bd?: 1; gh?: 1; gr?: Grow; hue?: string; coat?: number; q?: number }   // q: its quality grade (SK.PET_QUALITY, owner 12-19)   // hue: a rare coat (owner 12-19, shared/rarehues.js), kept for life   // gr: what it has learned (src/skills.js SK.PET_GROW)   // SBX-14: bond, seconds in the world with its owner; bd, bonded; gh, its spirit (dead, out of the world, still a follower)   // UOR-5c: rd, the horse its owner rides (out of the world, still a follower)   // UOR-5b: pack, a pack animal's items (saved here, in the same write as the character's items)   // MP-05-07b: fedAgo, seconds in the world since its last meal (the offline save's fedAgo)

/* the chance a failed attempt angers the beast (MON.bite: src/game.js for the rat, boar, hound, snapper and spider, src/ecology.js for
   the bear; the others never turn on a tamer). Not in the exported species, so kept here. */
export const BITE: Record<string, number> = { rat: .2, boar: .5, hound: .45, snapper: .6, spider: .5, bear: .5, ...Object.fromEntries(DR.types().map(t => [t, DR.BREEDS[t].bite])) };
export const tameMin =(SF: any, type: string): number | null => { const m = SF.SK.TAME_MIN[type]; return typeof m === 'number' ? m : null; };
export const petLimit = (SF: any) => (Number.isSafeInteger(SF.SK.PET_LIMIT) ? SF.SK.PET_LIMIT : PET.max);
/* SBX-14: the control slots a list of pets fills (SK.petSlots by kind; a ghost and a ridden horse count) */
export const followerSlots = (SF: any, rows: { type: string }[] | undefined) => SF.SK.slotsOf((rows || []).map(r => r.type));

/* tameStart's refusals, in its order (null: the attempt may begin) */
export function tameRefusal(SF: any, o: { type: string; d: Species; owned: boolean; called: boolean; dist: number; los: boolean; skill: number; angry: boolean; pets: number; cdLeft: number }): string | null {
  const min = tameMin(SF, o.type);
  if (o.owned) return 'That creature already has a master.';
  if (min === null || o.d.boss || o.called) return 'That creature cannot be tamed.';
  if (o.dist > SF.TAME.range) return `Move within ${SF.TAME.range} m.`;
  if (!o.los) return 'No line of sight.';
  if (o.skill < min) return `You have no chance of taming this creature (${o.d.n}: ${min.toFixed(1)}).`;
  if (o.angry) return 'The animal is too angry to continue taming.';
  const full = SF.SK.slotRefusal(o.pets, o.type); if (full) return full;   // SBX-14: o.pets, the control slots already filled
  if (o.cdLeft > 0) return 'Animal Taming is not ready (' + Math.ceil(o.cdLeft) + ' s).';
  return null;
}

/* a creature's blow at another creature (game.js strikeOne → applyBlow for a pet or a provoked creature): the species' attack
   against the other's defence, its damage range through the other's natural armour. No parry, no proc, no gain, no wear. */
/* mx (MP-05-07c, game.js fighter / applyBlow): a wild striker's dexterity and strength boon or hex (monAcc / monRaw are for kind 'mon'
   only, so a pet's own stat boons do not move its blows) and the defender's Ward of Protection (magicArmor: any creature, a pet too) */
export function beastBlow(SF: any, A: Species, D: Species, rng: () => number, mx?: { acc?: number; mul?: number; ar?: number }): { hit: boolean; dmg: number } {
  const X = mx || {};
  if (rng() >= SF.hitChance((A.atk || 40) + (X.acc || 0), D.def || 30)) return { hit: false, dmg: 0 };
  const raw = SF.rawDamage({ range: A.dmg || [4, 7], scale: 1 }, rng);
  const m = SF.mitigate(raw.value * (X.mul ?? 1), { parry: 0, braced: false, shieldAR: 0, armorAR: monT2A(D).ar + (X.ar || 0), player: false }, rng);
  return { hit: true, dmg: Math.max(0, m.final) };
}

/* the rows read back from the character (a bad row is dropped, never a crash): known kinds that can be tamed, whole numbers,
   one row per id, at most the limit */
export function cleanRows(SF: any, species: Record<string, Species>, rows: unknown): PetRow[] {
  const out: PetRow[] = []; if (!Array.isArray(rows)) return out; const seen = new Set<string>();
  for (const r of rows as any[]) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || r.id.length > 64 || seen.has(r.id) || r.st !== undefined) continue;   // st: a stabled row (cleanStabled)
    const d = species[r.type]; if (!d || tameMin(SF, r.type) === null) continue;
    const hp = Number(r.hp); if (!(hp > 0)) continue; const q = SF.SK.qualOk(r.q) && SF.SK.qualEligible(r.type, d) ? r.q as number : undefined, gr = SF.SK.growClean(r.gr, SF.SK.petBase(d, q)) as Grow | null;   // owner 12-19: training on its grade's numbers
    const x = Number(r.x), y = Number(r.y), loyal = Number(r.loyal), ago = Number(r.fedAgo), bond = Number(r.bond);
    seen.add(r.id);
    out.push({ id: r.id, type: r.type, hp: Math.min(SF.SK.petMaxHp(d, q, gr), Math.ceil(hp)), order: PO.saved(r.order), x: Number.isFinite(x) ? x : -1, y: Number.isFinite(y) ? y : -1,
      loyal: Number.isFinite(loyal) ? Math.max(0, Math.min(SF.SK.LOYALTY.max, Math.round(loyal))) : SF.SK.LOYALTY.max,
      fedAgo: Number.isFinite(ago) && ago > 0 ? Math.min(Math.round(ago), SF.SK.LOYALTY.max * SF.SK.LOYALTY.step) : 0,
      ...(isPackBeast(SF, r.type) ? { pack: cleanPack(SF, r.pack) } : {}),
      ...(r.rd === 1 && r.gh !== 1 && SF.SK.rideable && SF.SK.rideable(r.type) && !out.some(o => o.rd) ? { rd: 1 as const } : {}),   // UOR-5c: one ridden horse at most
      ...bondOf(SF, bond, r.bd, r.gh), ...(gr ? { gr } : {}), ...(RH.ok(r.type, r.hue) ? { hue: r.hue } : {}), ...(RH.coatOk(r.coat) ? { coat: r.coat } : {}), ...(q !== undefined ? { q } : {}) });   // owner 12-19: a rare coat (an unknown one is read as none)
    if (out.length >= petLimit(SF)) break;
  }
  return out;
}

/* SBX-14: a row's bond read back (seconds, capped at the bond time; bonded; a spirit only when bonded) */
function bondOf(SF: any, bond: number, bd: unknown, gh: unknown): { bond?: number; bd?: 1; gh?: 1 } {
  const o: { bond?: number; bd?: 1; gh?: 1 } = {};
  if (Number.isFinite(bond) && bond > 0) o.bond = Math.min(Math.round(bond), SF.SK.BOND.secs);
  if (bd === 1) { o.bd = 1; if (gh === 1) o.gh = 1; }
  return o;
}

/* ---------- UOR-5b: pack animals (src/skills.js SK.PACK_BEASTS, src/packbeasts.js, docs/design/STABLES.md) ---------- */
export const isPackBeast = (SF: any, type: string) => !!(SF.SK.PACK_BEASTS && SF.SK.PACK_BEASTS[type]);
/* a saved pack read back: whole, known items only (a bad one is dropped, never a crash), at most SK.PACK_STACKS stacks. No coin is
   ever loaded (SK.packLoadRefusal), so none is read back either: gold is counted only where characters keep it (auditSupply). */
export function cleanPack(SF: any, raw: unknown): any[] {
  const out: any[] = []; if (!Array.isArray(raw)) return out;
  for (const it of raw as any[]) {
    if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !SF.ITEMS[it.id] || it.id === 'gold' || it.id === 'bank_note') continue;
    const o = Object.assign({}, it); o.uid = SF.newItem('gold', 1).uid;   // a session number (the sid is the item's lasting id)
    if (!SF.itemShapeOk(o)) continue;
    out.push(o); if (out.length >= SF.SK.PACK_STACKS) break;
  }
  return out;
}
/* the weight a pack holds and may hold (SF.addItem's cap) */
export const packCap = (SF: any, type: string) => ({ slots: Infinity, kg: SF.SK.packKg(type) });

/* where a pet comes back (game.js petLoadPos): one told to stay waits where it was left when it can stand there and is not too
   far (the same pocket); otherwise beside its owner, on the first free spot of a small ring */
export function petSpot(row: PetRow, ox: number, oy: number, stand: (x: number, y: number) => boolean, taken: (x: number, y: number) => boolean): { x: number; y: number } {
  if (PO.holds(row.order) && row.x >= 0 && row.y >= 0 && Math.hypot(row.x - ox, row.y - oy) < 200 && stand(row.x, row.y) && !taken(row.x, row.y)) return { x: row.x, y: row.y };
  for (let ring = 1; ring <= 3; ring++) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + ring * .4, x = ox + Math.cos(a) * ring * .9, y = oy + Math.sin(a) * ring * .9;
    if (stand(x, y) && !taken(x, y)) return { x, y };
  }
  return { x: ox, y: oy };   // never lose a pet: worst case it stands on its owner
}

/* ---------- MP-05-07b: feeding and loyalty, Veterinary, Animal Lore, Herding (game.js petLoyaltyTick, feedPet, vetStart /
   TASKS.vet, loreUse, herdPick / herdUse; src/skills.js LOYALTY, DIET, FOOD, vetRange, vetChance, vetCureChance, HERD) ----------
     · Loyalty falls a step for every SK.LOYALTY.step seconds (10 minutes) the pet spends in the world since its last meal, from
       wonderfully happy (10). At 3 its owner hears it is hungry; a pet at 0 decides it is better off without a master and goes
       wild where it stands. It only counts while the pet is in the world (with its owner), as offline only while you play.
     · Feeding: a pet of yours within 2.5 m eats one piece of the food its kind eats (SK.DIET / SK.FOOD, the first in that list
       you carry) and is wonderfully happy again.
     · Veterinary: a bandage on a pet of yours within 1.5 m (SF.VET), 3 s; Veterinary and Animal Lore are checked (0-120); a
       poisoned pet is cured (from 60 real Veterinary and 60 real Animal Lore), else healed by vetRange at vetChance.
     · Animal Lore (0-110, every second, within 8 m): health, strength, dexterity, armour, diet, taming minimum and, for a pet,
       its mood; figures to the nearest ten (±5) below 76 skill.
     · Herding: a shepherd's crook in hand or in the pack, an animal within 8 m, a spot within 12 m of you; the check window is
       its taming minimum (else its difficulty) ± 25; it walks there and lingers up to 25 s, until it is hurt. */
export const CARE = { feedRange: 2.5, loreRange: 8, loreCd: 1, herdCd: 1, hungry: 3, reachLag: .5 };
/* the loyalty a pet fed at fedAt has now (never above what it has: only a meal raises it) */
export function loyaltyAt(SF: any, loyal: number, fedAt: number, now: number): number {
  const L = SF.SK.LOYALTY, want = L.max - Math.floor(Math.max(0, now - fedAt) / L.step);
  return Math.max(0, Math.min(loyal, want));
}
export const loyaltyWord = (SF: any, loyal: number) => SF.SK.LOYALTY.labels[Math.max(0, Math.min(SF.SK.LOYALTY.max, Math.round(loyal)))];
/* the food a kind eats that the pack holds (feedPet: the first of SK.FOOD[diet]); null diet: it will not eat */
export function petFood(SF: any, type: string, items: any[]): { diet: string | null; item: any | null } {
  const diet: string | undefined = SF.SK.DIET[type]; if (!diet) return { diet: null, item: null };
  for (const clean of [true, false]) for (const id of SF.SK.FOOD[diet] || []) { const it = items.find(i => i && i.id === id && (!clean || !i.poison)); if (it) return { diet, item: it }; }   // a clean piece before a poisoned one
  return { diet, item: null };
}
export const HUNGRY_FOR: Record<string, string> = { meat: 'wants meat', fish: 'wants fish', veg: 'wants greens or bread', any: 'is hungry' };
export const DIET_WORD: Record<string, string> = { meat: 'eats meat', fish: 'eats fish', veg: 'grazes on plants', any: 'eats anything' };
/* what Animal Lore tells (loreUse): exact figures from SK.readExact, else to the nearest ten */
export function loreReport(SF: any, type: string, d0: Species, hp: number, max: number, lore: number, loyal: number | null, pet?: PetState, q?: number) {
  const d = SF.SK.petBase(d0, q) as Species, x = monT2A(d), exact = !!SF.SK.readExact(lore), r = (v: number) => exact ? Math.round(v) : Math.round(v / 10) * 10;
  const min = tameMin(SF, type);
  return { hp: Math.round(hp), max, str: r(x.str), dex: r(x.dex), armor: d.armor || 0, exact, diet: SF.SK.DIET[type] || null, min: d.boss ? null : min, loyal: loyal === null ? undefined : loyal,
    ...(pet ? { grow: SF.SK.growWords(pet.gr, d, !!pet.bonded, exact) } : {}),
    ...(SF.SK.qualEligible(type, d0) ? { grade: SF.SK.qualWords(q), base: { hp: d.hp, atk: d.atk || 40, def: d.def || 30, dmg: d.dmg || [4, 7] }, ...(!pet && d0.tamed ? { softer: true } : {}) } : {}) };   // owner 12-19: its quality grade (SK.PET_QUALITY)   // SK.PET_GROW: what a pet has learned
}
/* herdUse's window: the taming minimum when it has one, else its difficulty */
export const herdDiff = (SF: any, type: string, d: Species) => { const m = tameMin(SF, type); return m !== null ? m : (d.diff || 30); };   // game.js monDiff
export const hasCrook = (ch: any) => !!((ch.equip && ch.equip.weapon && ch.equip.weapon.id === 'crook') || (ch.pack && ch.pack.items || []).some((i: any) => i && i.id === 'crook'));

/* ---------- UOR-5a: stables (docs/design/STABLES.md; the rules are src/skills.js SK.STABLE, the offline game's src/stables.js) ----------
   A stabled pet is a row of the same column (game.characters.pets) with st: the real time (ms) it went in. It is not in the world
   and not a follower; any stablemaster (a keeper whose role is 'stable') gives it back. */
export interface StabledRow { id: string; type: string; hp: number; st: number; name?: string; bond?: number; bd?: 1; gr?: Grow; hue?: string; coat?: number; q?: number }   // SBX-14: a stabled pet keeps its bond (and what it has learned)
export function cleanStabled(SF: any, species: Record<string, Species>, rows: unknown, live: { id: string }[] = []): StabledRow[] {
  const out: StabledRow[] = []; if (!Array.isArray(rows)) return out; const seen = new Set<string>(live.map(r => r.id));
  for (const r of rows as any[]) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || r.id.length > 64 || seen.has(r.id) || r.st === undefined) continue;
    const d = species[r.type]; if (!d || tameMin(SF, r.type) === null) continue;
    const hp = Number(r.hp), st = Number(r.st); if (!(hp > 0) || !Number.isFinite(st) || st < 0) continue;
    const q = SF.SK.qualOk(r.q) && SF.SK.qualEligible(r.type, d) ? r.q as number : undefined;   // owner 12-19: its quality grade
    seen.add(r.id); const b = bondOf(SF, Number(r.bond), r.bd, undefined), gr = SF.SK.growClean(r.gr, SF.SK.petBase(d, q)) as Grow | null;
    out.push({ id: r.id, type: r.type, hp: Math.min(SF.SK.petMaxHp(d, q, gr), Math.ceil(hp)), st: Math.round(st), ...(b.bond ? { bond: b.bond } : {}), ...(b.bd ? { bd: 1 as const } : {}), ...(gr ? { gr } : {}), ...(RH.ok(r.type, r.hue) ? { hue: r.hue } : {}), ...(RH.coatOk(r.coat) ? { coat: r.coat } : {}), ...(q !== undefined ? { q } : {}) });
    if (out.length >= SF.SK.STABLE.cap) break;
  }
  return out;
}
