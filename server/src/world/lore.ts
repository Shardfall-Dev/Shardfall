/* MP-05-08d — the knowledge skills and Begging online (docs/server/LORE.md). The rules are the offline game's (src/game.js
   anatomyCheck, evalUse, ITEM_SKILL.armslore / ITEM_SKILL.taste, TASKS.appraise, forensicUse, spiritUse, begUse; src/rules.js
   SF.anatomyRead, SF.APPRAISE_TIME; src/skills.js SK.readExact / intWord / conditionWord / dmgWord / arWord / magicDmg / BEG /
   begAmount / spiritFor). This file holds the pure parts: the lines each skill tells, what each may be used on, a townsperson's
   purse. World (world.ts) checks reach, sight and cooldowns, rolls the skill (one command, so the gain is saved) and answers.
     · lore { op: 'anatomy', nid }: yourself, another character, a creature or a pet within 8 m and in sight; Anatomy 0-100.
     · lore { op: 'evalint', nid }: the same, or a townsperson (INT 40 as offline); Evaluating Intelligence 0-100.
     · item { op: 'armslore', item }: a weapon or a piece of armour in the pack or worn; Arms Lore 0-100. Reveals.
     · item { op: 'taste', item }: food, drink or a potion in the pack; Taste Identification 0-100; the piece is marked tasted. Reveals.
     · item { op: 'appraise', item }: SF.APPRAISE_TIME standing still, then Item Identification 0-100; a success names a magic
       property (the item loses unid) and the worth.
     · lore { op: 'forensic', nid? }: remains within 3 m (the chosen ones, else the nearest), else a chest within 2 m whose lock was
       picked; Forensic Evaluation 0-100. Reveals.
     · lore { op: 'spirit' }: Spirit Speak 0-100, 10 s apart; a success opens the netherworld for SK.spiritFor(skill) s. Reveals.
     · lore { op: 'beg', nid }: a townsperson (no guard) within 2.5 m and in sight, 10 s apart; Begging 0-100. A success takes
       SK.begAmount from their purse; each townsperson gives once in 10 minutes (to anyone), and a refusal holds them a minute.
       Reveals.
   Pure: no I/O, no timers; the caller owns time and randomness. */

export const LORE = { reach: 8, lag: .5, forensicReach: 3, chestReach: 2, cd: 1, spiritCd: 10, folkInt: 40, refuseHold: 60,
  purse: [3, 25] as [number, number], day: 86_400 };
export const LORE_OPS = ['anatomy', 'evalint', 'forensic', 'spirit', 'beg'];
/* the abilities' names as the game shows them (cdReady's "… is not ready") */
export const LORE_NAME: Record<string, string> = { anatomy: 'Anatomy', evalint: 'Evaluating Intelligence', armslore: 'Arms Lore', taste: 'Taste Identification',
  forensic: 'Forensic Evaluation', spirit: 'Spirit Speak', beg: 'Begging' };
/* the lines of a failed check, as offline */
export const LORE_FAIL: Record<string, string> = { evalint: 'You cannot judge their mental abilities.', armslore: 'You are not certain…', taste: 'You cannot discern anything about this.',
  appraise: 'You are not certain…', forensic: 'You cannot determine anything useful.', spirit: 'You fail to contact the netherworld.' };
export const BEG_LINES = {
  ask: ['Spare some gold, kind soul?', 'Any coin for a poor wanderer?', 'Please, a few coppers…'],
  again: ['I have already given thee something.', 'Away with thee!', 'Not again.'],
  no: ['I have nothing for thee.', 'Go find work!', 'Not today.'],
  yes: ['Here, take this.', 'Bless thee.', 'Get thee some bread.'] };
export const SPIRIT_LINE = 'You establish a connection to the netherworld.';

const cap1 = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
export const pickOf = <T>(list: T[], rng: () => number) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/* anatomyCheck: what a look at a body tells (SF.anatomyRead on the skill after the check) */
export function anatomyLine(SF: any, skill: number, self: boolean, name: string, t: { str: number; dex: number; stam: number; maxStam: number }): string {
  const r = SF.anatomyRead(skill, t);
  return `${self ? 'You look' : cap1(name || 'it') + ' looks'} ${r.strWord} (STR ${r.str[0]}–${r.str[1]}) and ${r.dexWord} (DEX ${r.dex[0]}–${r.dex[1]})${r.stam ? `, stamina ${r.stam[0]}/${r.stam[1]}` : ''}.`;
}
/* evalUse: a creature's intelligence is its species' (magic.ts creatureInt, magic.js intOf), a townsperson's 40, a character's own */
export function evalLine(SF: any, skill: number, name: string, plural: boolean, iv: number): string {
  const exact = SF.SK.readExact(skill);
  return `${cap1(name || 'They')} ${plural ? 'look' : 'looks'} ${SF.SK.intWord(iv)}${exact ? ` (INT ${Math.round(iv)}, mana about ${Math.round(iv)})` : ''}.`;
}

/* ITEM_SKILL.armslore: a weapon, or a worn piece that is no jewellery */
export function armsLoreRefusal(SF: any, it: any): string | null {
  if (!it) return 'That item is gone.';
  const d = SF.ITEMS[it.id], w = SF.weaponOf(it);
  return w || (d && d.slot && d.slot !== 'weapon' && d.cat !== 'jewelry') ? null : 'That is neither a weapon nor armor.';
}
export function armsLoreLine(SF: any, skill: number, it: any): string {
  const SK = SF.SK, w = SF.weaponOf(it), exact = SK.readExact(skill), max = it.maxc || it.omax || 100;
  let msg = `${SF.itemName(it)} ${SK.conditionWord(it.cond, max)}${skill >= 50 && it.cond !== undefined ? ` (${Math.round(it.cond)}/${max})` : ''}`;
  if (it.quality === 'exceptional') msg += ', and is of exceptional quality';
  if (w) { const md = SK.magicDmg(it), avg = (w.dmg[0] + w.dmg[1]) / 2 + md; msg += `. It ${SK.dmgWord(avg)}${exact ? ` (${w.dmg[0]}–${w.dmg[1]}${md ? ' +' + md : ''})` : ''}`; if (it.venom) msg += `. It is coated with poison (${it.venom.charges} uses)`; }
  else { const ar = SF.EQ.regionAR(it); msg += `. It ${SK.arWord(ar)}${exact ? ` (AR ${Math.round(ar)})` : ''}`; }
  return msg + '.';
}
/* ITEM_SKILL.taste: food, drink or a potion */
export function tasteRefusal(SF: any, it: any): string | null {
  if (!it) return 'That item is gone.';
  const d = SF.ITEMS[it.id]; return d && (d.use === 'eat' || d.cat === 'potion' || d.cat === 'food') ? null : 'You cannot taste that.';
}
export function tasteLine(SF: any, it: any): { msg: string; poison: number } {
  const d = SF.ITEMS[it.id], p = it.poison || d.poisonLvl || 0, word = ['', 'lesser', 'regular', 'greater', 'deadly'][p] || 'strange';
  return { poison: p, msg: p ? `It is ${d.poisonLvl ? 'a' : 'tainted with'} ${word} poison${d.poisonLvl ? ' potion' : ''}.` : d.cat === 'potion' ? `It is ${d.n.toLowerCase()}, and safe.` : 'You detect nothing unusual.' };
}
/* game.js magicName: the name a magic property shows once identified */
const MAGIC_NAMES: Record<string, string[]> = { dmg: ['', 'ruin', 'might', 'force', 'power', 'vanquishing'], acc: ['', 'accurate', 'surpassingly accurate', 'eminently accurate', 'exceedingly accurate', 'supremely accurate'],
  def: ['', 'defense', 'guarding', 'hardening', 'fortification', 'invulnerability'] };
export const magicName = (it: any) => it.magic ? (MAGIC_NAMES[it.magic.k] || [])[it.magic.l] || 'magic' : '';
/* TASKS.appraise: the worth within an error that narrows with skill, the maker, poison, a merchant's price */
export function appraiseLine(SF: any, skill: number, it: any): string {
  const d = SF.ITEMS[it.id], p = d.fam ? Math.max(1, SF.EQ.value(it)) : (SF.PRICES[it.id] || 1), err = (1 - skill / 100) * .5;
  const lo = Math.max(1, Math.round(p * .4 * (1 - err))), hi = Math.round(p * 1.2 * (1 + err));
  return `${SF.itemName(it)}${it.quality === 'exceptional' ? ' (exceptional)' : ''}${it.magic ? ' — ' + magicName(it) : ''}: ${it.maker ? 'made by ' + it.maker + ', ' : ''}${it.poison ? 'tainted with poison, ' : ''}worth about ${lo}–${hi} gold${d.trade ? '' : ', cannot be traded'}${d.trade && (d.fam || (d.wpn && d.cat === 'weapon' && d.prim)) ? ` (a merchant pays about ${SF.sellPrice(it)} gold for it)` : ''}.`;
}
export interface Appraisal { realm: string; sid: string; t1: number; x0: number; y0: number }

/* forensicUse: how long ago, in whole minutes */
export const agoWords = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m + ' minute' + (m > 1 ? 's' : '') + ' ago'; };
/* what killed a body or a creature, when a someone did: causes (poison, a trap, a flood, bleeding, the wild) name nobody */
const CAUSES = new Set(['the wild', 'bleeding', 'poison', 'trap', 'rune trap', 'flood', 'own spell', 'own flask', 'a cinder flask']);
export const killerOf = (by: string | null | undefined) => by && !CAUSES.has(by) ? by : null;
export function forensicBodyLine(skill: number, o: { mine: boolean; who: string; ago: number | null; killer: string | null; you: string }): string {
  const when = o.ago === null ? 'dead for some time' : `dead about ${agoWords(o.ago)}`;
  const by = skill >= 50 ? (o.killer ? ` ${o.killer === o.you ? 'You' : cap1(o.killer)} killed ${o.mine ? 'you' : 'it'}.` : ' You find no sign of who killed it.') : ' You cannot tell who did it.';
  return `These are the remains of ${o.mine ? 'you' : o.who}, ${when}.` + by;
}
export const forensicLockLine = (skill: number, ago: number, by: string, you: string) => `The lock was forced ${agoWords(ago)}${skill >= 40 ? ` by ${by === you ? 'you' : by}` : ''}.`;
/* the name on remains without its ending ("Orc remains", "Nim's body") */
export const remainsWho = (name: string) => name.replace(/ remains$/, '').replace(/'s body$/, '');

/* Begging: a townsperson's purse (game.js npcPack: 3-25 gold), rolled from their id and the day, so every realm's purse is the
   same and a new day fills it again. Not saved: a restart fills it too (the most a purse holds is 25 gold). */
export interface BegPurse { gold: number; day: number; at: number }
export function purseRoll(id: string, day: number): number {
  let h = 2166136261 >>> 0; const s = id + '#' + day;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const [a, b] = LORE.purse; return a + (h % (b - a + 1));
}
/* a purse as it stands on world day `day` (a new day: a fresh roll, and the hold of the last beg stays) */
export function purseNow(p: BegPurse | undefined, id: string, day: number): BegPurse {
  if (p && p.day === day) return p;
  return { gold: purseRoll(id, day), day, at: p ? p.at : 0 };
}
