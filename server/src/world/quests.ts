/* MP-05-10 — the optional quests online (docs/server/QUESTS.md): Abeerdoom's skill tutorials, (MP-05-10b) the Quay's guild
   quests (Dena's A Vein by the Water, Mara's Holdfast, with the pick and tongs they lend) and (MP-05-10c) Quaywarden Brann's
   A Light for the Quay (game.js qaccept, qwick, useBeacon, qturn: quest LQ1), by the offline game's own rules
   (src/game.js GQD, gqAccept, gqClaim, gqMore, questEvent, stepDone, tutTick, pickLoan, tongsLoan). The quests themselves (givers, minimums, what is
   handed over on Accept, rewards, the steps and how many each needs) are data from the build (server/data/resources.json
   `quests`, exported by tools/export-world.py from src/online.js onQuestSource); what each counting step counts is here, keyed by
   quest and step (STEP_RULES), because the game writes those as functions. A test fails if the build has a step this file
   does not know.
     · Accept at the giver: the skill minimum, the quest before it, the practice materials (all or none fit), and Hale's practice
       sword for a recruit with no melee weapon in hand or in the pack.
     · Progress only from what the server itself resolved for this character: ore mined at the King's Mine face, a bar smelted,
       an iron dagger forged at an Abeerdoom anvil (the piece's id kept, so only that one can be delivered), a practice
       creature put down by the character's own melee weapon.
     · Claim at the giver when every step holds: delivered items leave the pack, the reward goes in, and the quest is done — in
       one command and one database write with the items, so the reward is paid exactly once. Unlike offline there is no owed
       reward: a claim whose reward does not fit is refused until there is room (nothing to collect later, nothing to lose).
   Pure: no I/O, no timers. */
import { weaponOf } from './combat';
import HEARTHWAKE = require('../../../shared/hearthwake');   // the winter event (season 'hearthwake')

export interface Grant { id: string; qty: number; starter?: boolean; ifNone?: boolean; worn?: number; n?: string }   // n: its words, where SF.questGoods has set them
export interface Deliver { id: string; mat?: string; n: number; fresh?: boolean; own?: string; all?: boolean }   // all: every one carried goes, not only n
/* another way a quest can finish, once, instead of the claim at its giver (LT1): paid by someone else (npc, town, giver), or by nobody (npc null: kept) */
export interface Ending { npc: string | null; town: string | null; giver: string | null; reward: { gold: number; items: Grant[] } }
export interface StepDef { need?: number; deliver?: Deliver; have?: true; show?: true }
/* auto (RM1 and RM2, the first two errands): no giver; a new character's page asks for it and for its pay, from anywhere (World.questCounter) */
export interface QuestDef { id: string; n: string; auto?: boolean; npc: string | null; town: string | null; giver: string | null; skill: string | null; min: number; after: string | null; season?: string | null; not?: string[]; grant: Grant[]; reward: { gold: number; items: Grant[] }; steps: StepDef[]; ends?: Record<string, Ending> }
export interface Practice { key: string; q: string; step: number; type: string; n: number; name: string; hp: number; soft: [number, number]; near: number; every: number; x: number; y: number; bold?: boolean; ease?: boolean; loot?: { id: string; qty: number; pct?: number }[] }   // loot: what it carries for the character whose step its fall moves
/* MP-05-10b: the Quay's marked faces (game.js QUAY_ROCKS: Dena lends a pick there while pick's quests are active) and Mara's anvil
   (game.js QUAY_ANVIL: she lends tongs there while tongs' quests are active) */
export interface QuayData { faces: [number, number][]; anvil: [number, number] | null; pick: string[]; tongs: string[] }
/* MP-05-10c: the Shore Beacon (game.js nearBeacon: its centre and the reach to light it) */
export interface BeaconData { x: number; y: number; r: number }
export interface QuestData { quests: QuestDef[]; mine: { rect: [number, number, number, number]; mask: string } | null; anvils: [number, number][]; practice: Practice[]; melee: string[]; more: Record<string, Grant[]>; quay?: QuayData | null; beacon?: BeaconData | null }
/* one quest's state on the character (the offline Q().guild entry): s, the count of each counting step (p), when it was
   accepted (at, seconds since the epoch), the pieces made for it (own: server item ids), the top-up taken (more) */
export interface QState { s: 'active' | 'done'; p: number[]; at?: number; own?: string[]; more?: 1; end?: string }   // end: which of the quest's endings it was (QuestDef.ends); none: the giver's own
export type Quests = Record<string, QState>;
export type QEvent =
  | { type: 'harvest'; skill: string; mat: string | null; qty: number; x: number; y: number }
  | { type: 'smelt' | 'make'; out: string; mat: string | null; qty: number; anvil: boolean; sid?: string; exceptional?: boolean }
  | { type: 'kill'; mon: string; practice: string | null; wskill: string; ranged: boolean; by?: 'spell' | 'wound' | 'pet'; shared?: true }   // shared: a party member's kill beside you (PARTY_KILL); by: what struck last when it was no blow or arrow of the weapon itself (wskill '')
  /* Stage 4 starter lessons (game.js ACT buy/sell/dep/wd/train, finishFirstAid): the counter acts the server resolved, and a bandage carried through */
  | { type: 'trade'; op: 'buy' | 'sell' | 'deposit' | 'withdraw' | 'train' | 'note' | 'cash'; skill?: string; gold?: number }   // gold: the coins a deposit put into the bank box, 0 for goods or a worn piece
  | { type: 'bandage'; kind: string }
  /* Stage 5 starter lessons, batch 2: a spell cast, a creature tamed, the war stance chosen, a keeper's counter opened */
  | { type: 'cast'; spell: string } | { type: 'tame'; mon: string } | { type: 'war'; on: boolean } | { type: 'talk'; npc: string }
  /* Stage 6 starter lessons, batch 3: a campfire lit or a camp made, a hiding that worked (lumber and fishing ride on 'harvest') */
  | { type: 'camp'; op: 'lit' | 'made' } | { type: 'hide' }
  /* Stage 7 starter lessons, batch 4: a pet boarded at / collected from the stable, a worn piece mended (a crook and cooked fish ride on 'make'; notes on 'trade') */
  | { type: 'stable'; op: 'in' | 'out' } | { type: 'repair' }
  /* Stage 8 starter lessons, batch 5: a moongate, boat or ferry taken; a notice pinned; an escort taken on or brought home; a party or a guild
     joined, the guild roll read; land surveyed for a house (ok: good land); a hired vendor's goods bought; the Help page opened */
  | { type: 'voyage'; kind: string; to?: string } | { type: 'board'; op: 'pin' } | { type: 'escort'; op: 'take' | 'done' } | { type: 'party'; op: 'join' }
  | { type: 'guild'; op: 'roll' | 'join' } | { type: 'house'; op: 'survey'; ok: boolean } | { type: 'vendor'; op: 'buy' } | { type: 'help' }
  /* Stage 9 road quests, batch 6: a horse mounted (the creature kinds counted are plain 'kill' / 'tame' / 'make' / 'cast' / 'talk' events) */
  | { type: 'ride'; op: 'up' }
  | { type: 'beacon' };   // MP-05-10c: the Shore Beacon lit with a wick

export const QUESTS = { maxOwn: 20 };

/* the compiled data: quests by id, the mine mask decoded */
export interface QuestBook { D: QuestData; byId: Map<string, QuestDef>; mine: Uint8Array | null; anvil: Set<string>; quay: Set<string> }
export function questBook(D: QuestData | null | undefined): QuestBook | null {
  if (!D || !Array.isArray(D.quests) || !D.quests.length) return null;
  const mine = D.mine ? Uint8Array.from(Buffer.from(D.mine.mask, 'base64')) : null;
  return { D, byId: new Map(D.quests.map(q => [q.id, q])), mine, anvil: new Set(D.anvils.map(([x, y]) => x + ',' + y)), quay: new Set(((D.quay && D.quay.faces) || []).map(([x, y]) => x + ',' + y)) };
}
/* game.js abMineAt(x, y) > 0: a tile of the King's Mine (its mountain face or floor) */
export function inMine(B: QuestBook, x: number, y: number) {
  const m = B.D.mine; if (!m || !B.mine) return false; const [x0, y0, x1, y1] = m.rect;
  return x >= x0 && y >= y0 && x <= x1 && y <= y1 && B.mine[(y - y0) * (x1 - x0 + 1) + (x - x0)] === 1;
}
export const isAnvil = (B: QuestBook, x: number, y: number) => B.anvil.has(x + ',' + y);
/* game.js isQuayNode: one of the Quay's marked training faces */
export const isQuayFace = (B: QuestBook, x: number, y: number) => B.quay.has(x + ',' + y);
const anyActive = (ch: any, ids: string[] | undefined) => !!ids && ids.some(id => { const q = ch.quests && ch.quests[id]; return !!q && q.s === 'active'; });
/* game.js pickLoan: Dena lends a pick at a marked Quay face while A Vein by the Water or Holdfast is active (no wear: it is hers) */
export const pickLoan = (B: QuestBook | null, ch: any, x: number, y: number) => !!B && !!B.D.quay && isQuayFace(B, x, y) && anyActive(ch, B.D.quay.pick);
/* game.js tongsLoan: Mara lends her tongs at her own anvil (the station the attempt is made at) while Holdfast is active */
export const tongsLoan = (B: QuestBook | null, ch: any, st: [string, number, number] | null) => {
  const Q = B && B.D.quay; return !!Q && !!Q.anvil && !!st && st[0] === 'anvil' && st[1] === Q.anvil[0] && st[2] === Q.anvil[1] && anyActive(ch, Q.tongs);
};

/* game.js tutMelee: a melee weapon of a family Hale drills (never a bow, never bare hands) */
export const meleeOk = (B: QuestBook, w: any) => !!w && B.D.melee.includes(w.skill) && !w.ammo && w.fam !== 'Unarmed';

/* what each counting step counts (game.js GQD steps[].ev), by quest and step. A rule returns how much the event adds. */
type Rule = (e: QEvent, B: QuestBook) => number;
/* steps that do not ask for your own weapon (game.js steps[].any): a spell's kill counts too. Played as a mage (2026-12-26): the Winter Ledger is
   offered to every trade, and nothing a mage killed for it ever counted */
export const ANY_KILL = new Set(['LT1.0', 'RM1.0', 'RM2.0', 'LQ1.0', 'FT1.0', 'WL1.1', 'WL2.0', 'WL3.0', 'WL4.0', 'WL5.0', 'WL6K.1', 'WL6T.2']);
/* the Winter Ledger's dungeon steps: a party member's kill beside you counts for you too (2026-12-26, docs/design/QUEST_DIFFICULTY.md). Each
   giver says "or for company", and three friends needed three times the kills. So does your own pet's or summon's: a tamer could not play the story */
export const PARTY_KILL = new Set(['LT1.0', 'WL1.1', 'WL2.0', 'WL3.0', 'WL4.0', 'WL5.0', 'WL6K.1', 'WL6T.2']);
export const STEP_RULES: Record<string, Rule> = {
  'RM1.0': e => e.type === 'kill' && e.mon === 'rat' && e.practice === 'market' ? 1 : 0,   // Rats at the Market: any kill of yours, a spell too
  'FI1.0': (e, B) => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' && inMine(B, e.x, e.y) ? e.qty : 0,
  'FI1.1': e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0,
  'M1.0': (e, B) => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' && isQuayFace(B, e.x, e.y) ? e.qty : 0,   // MP-05-10b: A Vein by the Water
  'M1.1': e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0,
  'S1.1': e => e.type === 'make' && e.out === 'rivet' && e.mat === 'iron' ? e.qty : 0,   // MP-05-10b: Holdfast (any anvil)
  'RM2.0': e => e.type === 'kill' && e.mon === 'rat' && e.practice === 'lane' ? 1 : 0,   // The Big One
  'BW1.1': (e, B) => e.type === 'kill' && e.mon === 'rat' && e.practice === 'yard' && B.D.melee.includes(e.wskill) && !e.ranged ? 1 : 0,
  'CG1.0': (e, B) => e.type === 'kill' && e.mon === 'skeleton' && e.practice === 'grave' && B.D.melee.includes(e.wskill) && !e.ranged ? 1 : 0,
  'LT1.0': e => e.type === 'kill' && e.practice === 'letter' ? 1 : 0,   // The Stolen Letter: the thief, by blade, spell or pet
  'BK1.0': e => e.type === 'trade' && e.op === 'deposit' && (e.gold ?? 0) > 0 ? 1 : 0,   // Stage 4: A Safe Place for Gold (Aldous Penwright)
  'BK1.1': e => e.type === 'trade' && e.op === 'withdraw' ? 1 : 0,
  'FP1.0': e => e.type === 'trade' && e.op === 'buy' ? 1 : 0,   // A Fair Price (Hal Brightwater)
  'FP1.1': e => e.type === 'trade' && e.op === 'sell' ? 1 : 0,
  'BD1.0': e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0,   // Binding Wounds (Brother Cael)
  'LS1.0': e => e.type === 'trade' && e.op === 'train' ? 1 : 0,   // A Lesson Paid For (Sister Ilse)
  'MG1.0': e => e.type === 'cast' ? 1 : 0,   // Stage 5: A First Spell (Vell Arrant)
  'TM1.0': e => e.type === 'tame' && (e.mon === 'hare' || e.mon === 'rat') ? 1 : 0,   // A Gentle Hand (Rolf Tanager)
  'WM1.0': e => e.type === 'war' && e.on ? 1 : 0,   // Stand and Stand Down (Roderic Hale)
  'WM1.1': e => e.type === 'war' && !e.on ? 1 : 0,
  'LW1.0': e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0,   // The King's Peace (Hale sends you to Cael)
  'TJ1.0': e => e.type === 'harvest' && e.skill === 'lumberjacking' ? e.qty : 0,   // Stage 6: Timber for the Hearth (Edwin Hartwood)
  'FS1.0': e => e.type === 'harvest' && e.skill === 'fishing' ? e.qty : 0,   // A Line in the Water (Dunstan Reel)
  'CF1.0': e => e.type === 'camp' && e.op === 'lit' ? 1 : 0,   // A Fire in the Wild (Wendel Crane)
  'CF1.1': e => e.type === 'camp' && e.op === 'made' ? 1 : 0,
  'HD1.0': e => e.type === 'hide' ? 1 : 0,   // Out of Sight (Nell Cutter)
  /* Hearthwake (shared/hearthwake.js): Maud Ashgrove's greeting round (HW2) and the restless dead (HW3); Logs for the Long Night is a delivery */
  'HW2.0': e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0,
  'HW2.1': e => e.type === 'talk' && e.npc.startsWith('Hal Brightwater') ? 1 : 0,
  'HW2.2': e => e.type === 'talk' && e.npc.startsWith('Aldous Penwright') ? 1 : 0,
  'HW3.0': e => e.type === 'kill' && HEARTHWAKE.UNDEAD.includes(e.mon) ? 1 : 0,
  'CR1.0': e => e.type === 'make' && e.out === 'crook' ? e.qty : 0,   // Stage 7: A Shepherd's Crook (Edwin Hartwood)
  'CK1.0': e => e.type === 'make' && e.out === 'cookedfish' ? e.qty : 0,   // Fish on the Fire (Dunstan Reel)
  'NT1.0': e => e.type === 'trade' && e.op === 'note' ? 1 : 0,   // A Note for the Road (Aldous Penwright)
  'NT1.1': e => e.type === 'trade' && e.op === 'cash' ? 1 : 0,
  'ST1.0': e => e.type === 'stable' && e.op === 'in' ? 1 : 0,   // A Stall for a Friend (Rolf Tanager)
  'ST1.1': e => e.type === 'stable' && e.op === 'out' ? 1 : 0,
  'RP1.0': e => e.type === 'repair' ? 1 : 0,   // Mend What Wears (Tobias Ironhand)
  'ED1.0': e => e.type === 'make' && e.out === 'dagger' && e.mat === 'iron' && e.anvil ? e.qty : 0,
  'VY1.0': e => e.type === 'voyage' ? 1 : 0,   // Stage 8: Roads of Light and Water (Magister Vell Arrant), there and back
  'NB1.0': e => e.type === 'board' && e.op === 'pin' ? 1 : 0,   // Word on the Board (Aldous Penwright)
  'ES1.0': e => e.type === 'escort' && e.op === 'take' ? 1 : 0,   // Safe Passage (Aldous Penwright)
  'ES1.1': e => e.type === 'escort' && e.op === 'done' ? 1 : 0,
  'PT1.0': e => e.type === 'party' && e.op === 'join' ? 1 : 0,   // Shoulder to Shoulder (Roderic Hale)
  'GD1.0': e => e.type === 'guild' ? 1 : 0,   // The Roll of Guilds (Aldous Penwright): the roll read, or a guild joined
  'HS1.0': e => e.type === 'house' && e.op === 'survey' ? 1 : 0,   // A Plot of One's Own (Edwin Hartwood)
  'HS1.1': e => e.type === 'house' && e.op === 'survey' && e.ok ? 1 : 0,
  'VD1.0': e => e.type === 'vendor' && e.op === 'buy' ? 1 : 0,   // Another's Stall (Hal Brightwater)
  'HL1.0': e => e.type === 'help' ? 1 : 0,   // Where to Turn (Wendel Crane)
  /* Stage 9 road quests, batch 6 (game.js GQD MY1..ML1, FT1): mid-level work in Mynoc, Vespar, Brackenwold, Moonglen and the outer fields */
  'MY1.0': e => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' ? e.qty : 0,   // Ore for the Forge (Brega)
  'MY1.1': e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0,
  'MY2.0': e => e.type === 'kill' && e.mon === 'ratman' ? 1 : 0,   // Ratmen in the Old Workings (Tollin)
  'MY3.0': e => e.type === 'make' && e.out === 'cookedmeat' ? e.qty : 0,   // Supper for the Shift (Bess Kettleby)
  'TM2.0': e => e.type === 'tame' && e.mon === 'horse' ? 1 : 0,   // A Horse of Your Own (Wat)
  'RD1.0': e => e.type === 'ride' && e.op === 'up' ? 1 : 0,   // Saddle Up (Bree Holloway)
  'RD1.1': e => e.type === 'stable' && e.op === 'in' ? 1 : 0,
  'VS1.0': e => (e.type === 'voyage' && e.to === 'Moonglen') || (e.type === 'talk' && e.npc.startsWith('Sela')) ? 1 : 0,   // Word for Moonglen (Adda)
  'VS1.1': e => e.type === 'talk' && e.npc.startsWith('Sela') ? 1 : 0,
  'VS2.0': e => e.type === 'make' && e.out === 'bandage' ? e.qty : 0,   // Cloth for the Wounded (Merrin)
  'VS3.0': e => e.type === 'kill' && e.mon === 'skeleton' ? 1 : 0,   // The Drowned Dead (Brother Lune)
  'BR1.0': e => e.type === 'make' && e.out === 'arrow' ? e.qty : 0,   // Arrows for the Wardens (Ash)
  'ML1.0': e => e.type === 'cast' ? 1 : 0,   // The Lamps of Moonglen (Magister Orrin)
  'ML1.1': e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0,
  'FT1.0': e => e.type === 'kill' && e.mon === 'footpad' ? 1 : 0,   // Footpads in the Outer Fields (Roderic Hale)
  /* Road quests, batch 7 (game.js GQD BN1..DW1) */
  'BN1.0': e => e.type === 'voyage' && e.kind === 'ferry' ? 1 : 0,   // The Rope Across the Strait (Maeve)
  'BN1.1': e => e.type === 'talk' && e.npc.startsWith('Dorn') ? 1 : 0,
  'BN2.0': e => e.type === 'kill' && (e.mon === 'grey_wolf' || e.mon === 'timber_wolf' || e.mon === 'dire_wolf') ? 1 : e.type === 'tame' && (e.mon === 'grey_wolf' || e.mon === 'timber_wolf' || e.mon === 'dire_wolf') ? 3 : 0,   // Wolves Past the Fields: three killed, or one tamed
  'BN3.0': e => e.type === 'talk' && e.npc.startsWith('Sister Moira') ? 1 : 0,   // Rowan’s Winter Shelf
  'BN3.1': e => e.type === 'make' && e.out === 'draught_lesser' ? e.qty : 0,
  'BN4.0': e => e.type === 'talk' && (e.npc.startsWith('Old Cray') || e.npc.startsWith('Adda')) ? 1 : 0,   // The Mule Called Turnip
  'BN4.1': e => e.type === 'talk' && (e.npc.startsWith('Wat,') || e.npc.startsWith('Bess Kettleby')) ? 1 : 0,
  'MO1.0': e => e.type === 'make' && e.out === 'map_local' ? 1 : 0,   // The Tide That Keeps Its Own Time
  'MO1.1': e => e.type === 'camp' && e.op === 'made' ? 1 : 0,
  'MO1.2': e => e.type === 'talk' && e.npc.startsWith('Archivist Venn') ? 1 : 0,
  'MO2.0': e => e.type === 'hide' || (e.type === 'kill' && (e.mon === 'harpy' || e.mon === 'stone_harpy')) ? 1 : 0,   // Wings Over the Marsh Path
  'MO3.0': e => e.type === 'harvest' && e.skill === 'fishing' ? e.qty : 0,   // Fish Night at the College
  'VS4.0': e => (e.type === 'party' && e.op === 'join') || (e.type === 'board' && e.op === 'pin') ? 1 : 0,   // Nobody Walks Alone
  'VS4.1': e => e.type === 'escort' && e.op === 'take' ? 1 : 0,
  'VS4.2': e => e.type === 'escort' && e.op === 'done' ? 1 : 0,
  'DB1.0': e => e.type === 'kill' ? (e.mon === 'captain' ? 2 : e.mon === 'sentinel' ? 1 : 0) : 0,   // The dungeon stories: DB1 Sunken Bell
  'DL1.0': e => e.type === 'kill' && e.mon === 'mummy' ? 1 : 0,   // Liar’s Keep
  'DL1.1': e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0,
  'DH1.0': e => e.type === 'kill' && e.mon === 'earth_elemental' ? 1 : 0,   // Hollowdeep
  'DH1.1': e => e.type === 'talk' && e.npc.startsWith('Tollin') ? 1 : 0,
  'DG1.0': e => e.type === 'kill' ? (e.mon === 'giant_serpent' ? 2 : e.mon === 'alligator' ? 1 : 0) : 0,   // Gilt Maw
  'DG1.1': e => e.type === 'trade' && e.op === 'deposit' && (e.gold ?? 0) > 0 ? 1 : 0,
  'DS1.0': e => e.type === 'kill' ? (e.mon === 'grave_knight' ? 2 : e.mon === 'pale_wraith' ? 1 : 0) : 0,   // Sorrowstone
  'DS1.1': e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0,
  'DW1.0': e => e.type === 'kill' && e.mon.startsWith('tithe_') ? 1 : 0,   // Wyrmhold
  'DW1.1': e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0,
  /* The Winter Ledger (game.js GQD WL1..WL6C, docs/lore/THE_WINTER_LEDGER.md): six chapters, the last a choice of three */
  'WL1.0': e => e.type === 'talk' && e.npc.startsWith('Aldous Penwright') ? 1 : 0,
  'WL1.1': e => e.type === 'kill' ? (e.mon === 'bellkeeper' ? 3 : e.mon === 'captain' ? 2 : e.mon === 'sentinel' ? 1 : 0) : 0,
  'WL2.0': e => e.type === 'kill' ? (e.mon === 'false_king' ? 3 : e.mon === 'mummy' ? 1 : 0) : 0,
  'WL2.1': e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0,
  'WL3.0': e => e.type === 'kill' ? (e.mon === 'hollow_mother' ? 3 : e.mon === 'earth_elemental' ? 1 : 0) : 0,
  'WL3.1': e => e.type === 'talk' && e.npc.startsWith('Bess Kettleby') ? 1 : 0,
  'WL4.0': e => e.type === 'kill' ? (e.mon === 'gilded_wyrm' ? 2 : e.mon === 'giant_serpent' ? 1 : 0) : 0,
  'WL4.1': e => e.type === 'talk' && e.npc.startsWith('Old Cray') ? 1 : 0,
  'WL5.0': e => e.type === 'kill' ? (e.mon === 'sorrow_lich' || e.mon === 'grave_knight' ? 2 : e.mon === 'pale_wraith' ? 1 : 0) : 0,
  'WL5.1': e => e.type === 'talk' && e.npc.startsWith('Maeve') ? 1 : 0,
  'WL6K.0': e => e.type === 'talk' && e.npc.startsWith('Chamberlain Aldric Vane') ? 1 : 0,   // the crown
  'WL6K.1': e => e.type === 'kill' ? (e.mon === 'archdaemon' ? 5 : e.mon === 'tithe_high_priest' ? 4 : e.mon === 'tithe_priest' ? 2 : e.mon.startsWith('tithe_') ? 1 : 0) : 0,
  'WL6T.0': e => e.type === 'talk' && e.npc.startsWith('Quill') ? 1 : 0,   // the charter towns
  'WL6T.1': e => e.type === 'talk' && e.npc.startsWith('Maeve') ? 1 : 0,
  'WL6T.2': e => e.type === 'kill' && (e.mon.startsWith('tithe_') || e.mon === 'archdaemon') ? 1 : 0,
  'WL6T.3': e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0,
  'WL6C.0': e => e.type === 'hide' ? 1 : 0,   // the dead
  'WL6C.1': e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0,
  /* MP-05-10c: A Light for the Quay (game.js questCrabKilled: the beacon's crab down by any blow or spell of the character's own;
     useBeacon: the beacon lit) */
  'LQ1.0': e => e.type === 'kill' && e.mon === 'wreckcrab' && e.practice === 'crab' ? 1 : 0,
  'LQ1.1': e => e.type === 'beacon' ? 1 : 0,
};
/* does some step want this person spoken to? (World.givers) */
export const spokenTo = (name: string) => Object.values(STEP_RULES).some(r => r({ type: 'talk', npc: name } as QEvent, null as unknown as QuestBook) > 0);
/* steps that keep the piece they counted (game.js steps[].own): only that piece can be delivered */
const OWN_STEPS = new Set(['ED1.0']);
/* the 'have' and 'show' steps (game.js steps[].have / show), on the character as it is now */
export const STATE_RULES: Record<string, (SF: any, ch: any, B: QuestBook) => boolean> = {
  'BW1.0': (SF, ch, B) => meleeOk(B, weaponOf(SF, ch).w),
  'FI1.2': (SF, ch) => SF.count(ch.pack, 'ironbar') >= 1,
  'M1.2': (SF, ch) => SF.count(ch.pack, 'ironbar') >= 1,
  'S1.0': (SF, ch) => SF.count(ch.pack, 'ironbar') >= 1,
};
/* every step of the build's quests has a rule here (a test checks it, so a new quest in the game cannot go online half-known) */
export function unknownSteps(B: QuestBook): string[] {
  const out: string[] = [];
  for (const q of B.D.quests) q.steps.forEach((s, i) => { const k = q.id + '.' + i; if (s.need ? !STEP_RULES[k] : (s.have || s.show) ? !STATE_RULES[k] : !s.deliver) out.push(k); });
  return out;
}

/* PL-09-01: Lord Scottish's audiences (abeerdoom.js abAudience). The first is a new Abeerdoom character's first errand, so it is kept
   with the quests, under a key no quest has: p[0] counts them up to the last line that differs. The hours are the game's AB_COURT. */
export const COURT = { ID: 'COURT', OPEN: 9, CLOSE: 18, MAX: 3 };
export function audience(ch: any): { n: number; moved: boolean } {
  const qs = questsOf(ch), was = qs[COURT.ID] ? qs[COURT.ID].p[0] : 0, n = Math.min(COURT.MAX, was + 1);
  if (n !== was) qs[COURT.ID] = { s: 'done', p: [n] };
  return { n, moved: n !== was };
}

/* a quest state read back from the database: only the build's quests, only the known shape (anything else is dropped) */
export function cleanQuests(B: QuestBook | null, raw: unknown): Quests {
  const out: Quests = {}; if (!B || !raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, any>)) {
    if (id === COURT.ID) { const n = v && Array.isArray(v.p) ? v.p[0] : 0; if (Number.isSafeInteger(n) && n > 0) out[id] = { s: 'done', p: [Math.min(COURT.MAX, n)] }; continue; }
    const d = B.byId.get(id); if (!d || !v || (v.s !== 'active' && v.s !== 'done')) continue;
    const p = d.steps.map((s, i) => s.need && Array.isArray(v.p) && Number.isSafeInteger(v.p[i]) ? Math.max(0, Math.min(s.need, v.p[i])) : 0);
    const q: QState = { s: v.s, p }; if (Number.isFinite(v.at)) q.at = v.at;
    if (Array.isArray(v.own)) q.own = v.own.filter((x: unknown) => typeof x === 'string').slice(-QUESTS.maxOwn);
    if (v.more === 1) q.more = 1;
    if (v.s === 'done' && typeof v.end === 'string' && d.ends && Object.hasOwn(d.ends, v.end)) q.end = v.end;
    out[id] = q;
  }
  return out;
}
export const questsOf = (ch: any): Quests => ch.quests || (ch.quests = {});
const stateOf = (ch: any, id: string): QState | { s: 'none' } => questsOf(ch)[id] || { s: 'none' };

/* the giver (game.js gqGiver): role and town, and the name when the quest names one (two smiths work in Abeerdoom) */
export const givesAt = (d: QuestDef, post: { role: string; town: string | null; name: string }) => !d.auto && post.role === d.npc && post.town === d.town && (!d.giver || post.name.startsWith(d.giver));
/* the one who takes the quest's thing instead of its giver (game.js gqEndHere) */
export const endsAt = (d: QuestDef, end: string, post: { role: string; town: string | null; name: string }) => { const E = d.ends && Object.hasOwn(d.ends, end) ? d.ends[end] : null; return !!E && !!E.npc && post.role === E.npc && post.town === E.town && (!E.giver || post.name.startsWith(E.giver)); };
/* a quest's own thing (SF.ITEMS[id].quest) is picked up only by someone on that errand who has none (game.js questHold): it can be neither dropped nor sold */
export const questHold = (SF: any, ch: any, it: any) => { const k = SF.ITEMS[it.id] && SF.ITEMS[it.id].quest; return !!k && (stateOf(ch, k).s !== 'active' || SF.questHas(ch, it.id) > 0); };
/* does this body hold a quest's thing its killer may still take? Told to them alone (world.ts letterOn): the errand line leads to it (QA356-08) */
export const questThingFor = (SF: any, ch: any, items: any[]) => items.some(it => SF.ITEMS[it.id] && SF.ITEMS[it.id].quest && !questHold(SF, ch, it));
export const questsAt = (B: QuestBook, post: { role: string; town: string | null; name: string }) => B.D.quests.filter(d => givesAt(d, post)).map(d => d.id);

/* game.js dlvOk / dlvCount: the pieces that count for a delivery */
function dlvOk(SF: any, v: Deliver, q: QState, it: any) {
  return it.id === v.id && !it.blessed && (!v.mat || SF.matOf(it) === v.mat) && !(v.fresh && it.starter) && !(v.own && (q.own || []).length && !q.own!.includes(it.sid));
}
const dlvCount = (SF: any, ch: any, v: Deliver, q: QState) => ch.pack.items.reduce((a: number, it: any) => a + (dlvOk(SF, v, q, it) ? it.qty : 0), 0);

/* game.js stepDone */
export function stepDone(SF: any, B: QuestBook, ch: any, d: QuestDef, q: QState, i: number): boolean {
  const s = d.steps[i], k = d.id + '.' + i;
  if (s.need) return (q.p[i] || 0) >= s.need;
  if (s.have) return STATE_RULES[k](SF, ch, B) || d.steps.slice(i + 1).some((s2, j) => !!s2.need && (q.p[i + 1 + j] || 0) > 0);
  if (s.show) return STATE_RULES[k](SF, ch, B);
  if (s.deliver) return dlvCount(SF, ch, s.deliver, q) >= s.deliver.n;
  return false;
}
/* game.js gqStep: the first open step, or the number of steps when every one holds; -1 when not active */
export function currentStep(SF: any, B: QuestBook, ch: any, id: string): number {
  const d = B.byId.get(id), q = questsOf(ch)[id]; if (!d || !q || q.s !== 'active') return -1;
  for (let i = 0; i < d.steps.length; i++) if (!stepDone(SF, B, ch, d, q, i)) return i;
  return d.steps.length;
}

/* items into the pack, all or none (game.js gqGrant): the pack is put back exactly if one does not fit */
function grantAll(SF: any, ch: any, list: Grant[]): { ok: true; added: Grant[] } | { ok: false } {
  const c0 = ch.pack, snap: [any, number][] = c0.items.map((it: any) => [it, it.qty]), cap = SF.EQ.capFor(ch);
  for (const g of list) {
    const it = SF.ITEMS[g.id].stack ? SF.newItem(g.id, g.qty || 1) : SF.EQ.isGear(g.id) ? SF.EQ.make(g.id, { origin: 'npc' }) : SF.newItem(g.id, 1);
    if (g.starter) it.starter = true; if (g.worn) { it.maxc = it.maxc || 100; it.cond = Math.max(1, Math.round(it.maxc * g.worn)); }
    if (!SF.addItem(c0, it, cap).ok) { c0.items.length = 0; for (const [o, n] of snap) { o.qty = n; c0.items.push(o); } c0.ver++; return { ok: false }; }
  }
  return { ok: true, added: list.slice() };
}
const hasTool = (SF: any, ch: any, id: string) => !!SF.findTool(ch.pack, id) || (!!ch.equip && !!ch.equip.weapon && ch.equip.weapon.id === id && SF.toolUses(ch.equip.weapon) > 0);
/* game.js gqGrantList: the practice materials, without a tool you already have; Hale's sword for a recruit with no melee weapon */
export function grantList(SF: any, B: QuestBook, ch: any, d: QuestDef): Grant[] {
  const L = d.grant.filter(g => !(g.ifNone && (hasTool(SF, ch, g.id) || SF.count(ch.pack, g.id))));
  if (d.id === 'BW1' && !meleeOk(B, weaponOf(SF, ch).w) && !ch.pack.items.some((it: any) => SF.ITEMS[it.id] && SF.ITEMS[it.id].wpn && meleeOk(B, SF.weaponOf(it)))) L.push({ id: 'sword', qty: 1, starter: true });
  return L;
}

export type QResult = { ok: true; msg: string; given: Grant[]; taken: { def: string; qty: number; sid?: string }[]; gold: number } | { ok: false; reason: string };

/* game.js gqAccept. seasonOn: is the quest's season (Hearthwake) running now in this realm; a seasonal quest is taken only then */
export function accept(SF: any, B: QuestBook, ch: any, id: string, now: number, seasonOn: (season: string) => boolean = () => false): QResult {
  const d = B.byId.get(id); if (!d) return { ok: false, reason: 'There is no such work here.' };
  if (stateOf(ch, id).s !== 'none') return { ok: false, reason: 'You have already taken that work.' };
  if (d.season && !seasonOn(d.season)) return { ok: false, reason: d.season === HEARTHWAKE.ID ? `${HEARTHWAKE.NAME} is over. ${d.giver || 'The giver'} has that work again from ${HEARTHWAKE.opensText()}.` : 'That work is not offered now.' };
  if (d.skill && SF.SK.value(ch, d.skill) < d.min) return { ok: false, reason: `Needs ${SF.SKILL[d.skill].n} ${d.min}.` };
  if (d.after && stateOf(ch, d.after).s !== 'done') return { ok: false, reason: `Finish ${B.byId.get(d.after)!.n} first.` };
  /* a choice (game.js gqShut): shut for good once any of the quests it names has been taken */
  const other = (d.not || []).find(o => stateOf(ch, o).s !== 'none');
  if (other) return { ok: false, reason: `You gave your word elsewhere (${B.byId.get(other) ? B.byId.get(other)!.n : other}). This road is closed to you.` };
  const L = grantList(SF, B, ch, d), g = grantAll(SF, ch, L);
  if (!g.ok) return { ok: false, reason: 'Your pack is too full to take the practice materials. Make room first.' };
  questsOf(ch)[id] = { s: 'active', p: [], at: Math.floor(now) };
  return { ok: true, msg: `Quest accepted: ${d.n}.`, given: L, taken: [], gold: 0 };
}
/* game.js gqClaim + payPending, all at once: deliveries out, reward in, the quest done; or nothing changes */
export function claim(SF: any, B: QuestBook, ch: any, id: string, end?: string): QResult {
  const d = B.byId.get(id), q = questsOf(ch)[id]; if (!d) return { ok: false, reason: 'There is no such work here.' };
  if (!q || q.s !== 'active') return { ok: false, reason: q && q.s === 'done' ? 'That work is done and paid.' : 'You have not taken that work.' };
  if (currentStep(SF, B, ch, id) < d.steps.length) return { ok: false, reason: 'The work is not finished yet.' };
  if (end !== undefined && !(d.ends && Object.hasOwn(d.ends, end))) return { ok: false, reason: 'There is no such work here.' };
  const E = end === undefined ? d : d.ends![end], R = { gold: end !== undefined && !E.npc ? E.reward.gold : SF.questGold(ch, E.reward.gold, questsOf(ch), id, (k: string) => !!B.byId.get(k)?.auto) as number, items: (end !== undefined && !E.npc ? E.reward.items : SF.questGoods(ch, E.reward.items)) as Grant[] };   // with the reagents every quest pays a mage (src/rules.js SF.QUEST_REAG); a letter kept is paid by nobody
  const c0 = ch.pack, snap: [any, number][] = c0.items.map((it: any) => [it, it.qty]), put = () => { c0.items.length = 0; for (const [o, n] of snap) { o.qty = n; c0.items.push(o); } c0.ver++; };
  const taken: { def: string; qty: number; sid?: string }[] = [];
  for (const s of d.steps) {
    if (!s.deliver) continue; let n = s.deliver.all ? Math.max(s.deliver.n, dlvCount(SF, ch, s.deliver, q)) : s.deliver.n;
    for (let i = c0.items.length - 1; i >= 0 && n > 0; i--) {   // game.js dlvTake
      const it = c0.items[i]; if (!dlvOk(SF, s.deliver, q, it)) continue;
      const t = Math.min(n, it.qty); it.qty -= t; n -= t; taken.push({ def: it.id, qty: t, sid: it.sid }); if (it.qty <= 0) c0.items.splice(i, 1);
    }
    if (n > 0) { put(); return { ok: false, reason: 'You no longer have what was asked for.' }; }
  }
  c0.ver++;
  const L = R.items.slice(); if (R.gold) L.push({ id: 'gold', qty: R.gold });
  const g = grantAll(SF, ch, R.items.slice());   // the goods must fit; the purse never blocks a claim (QA 12-17 F3: coins past the limit go to the bank)
  if (!g.ok) { put(); return { ok: false, reason: 'Your pack is too full for the reward. Make room, then claim it.' }; }
  if (R.gold) SF.EQ.payFound(ch, R.gold);
  q.s = 'done'; if (end !== undefined) q.end = end; q.p = q.p.slice(); delete q.own; delete q.more;
  if (end !== undefined) return { ok: true, msg: `Quest complete: ${d.n}.${R.gold ? ` +${R.gold} gold.` : ''}${R.items.length ? ` You have ${R.items.map(i => i.n || SF.ITEMS[i.id].n).join(' and ')}.` : ''}`, given: L, taken, gold: R.gold };
  const what = R.items.map(i => ' and ' + (i.n ? i.n : i.qty > 1 ? i.qty + ' ' + SF.ITEMS[i.id].n.toLowerCase() + (i.id === 'nightshade' ? '' : 's') : (/s$/.test(SF.ITEMS[i.id].n) ? 'new ' : /^[aeiou]/i.test(SF.ITEMS[i.id].n) ? 'an ' : 'a ') + SF.ITEMS[i.id].n.toLowerCase()));
  return { ok: true, msg: `Quest complete: ${d.n}. +${R.gold} gold${what.join('')}.`, given: L, taken, gold: R.gold };
}
/* game.js gqMoreOk / gqMore: one top-up of practice iron, when every bar or strap is spent and no dagger came of it.
   MP-05-10c: Brann's spare wick (game.js qwick), as often as one is lost, while the beacon is still to be lit */
export function moreOk(SF: any, B: QuestBook, ch: any, id: string) {
  const q = questsOf(ch)[id]; if (!B.D.more[id] || !q || q.s !== 'active') return false;
  if (id === 'LT1') return currentStep(SF, B, ch, id) === 1 && SF.questHas(ch, 'royal_letter') < 1;   // the letter lost with the thief's body, not one still in the bank (QA356-05)
  if (id === 'LQ1') return currentStep(SF, B, ch, id) <= 1 && SF.questHas(ch, 'wick') < 1;
  return currentStep(SF, B, ch, id) === 0 && !q.more && (SF.count(ch.pack, 'ironbar') < 1 || SF.count(ch.pack, 'strap') < 1);
}
export function more(SF: any, B: QuestBook, ch: any, id: string): QResult {
  if (!moreOk(SF, B, ch, id)) return { ok: false, reason: 'There is nothing more to give you now.' };
  const L = B.D.more[id], g = grantAll(SF, ch, L); if (!g.ok) return { ok: false, reason: id === 'LQ1' ? 'You have no room for the wick.' : 'Make room in your pack first.' };
  if (id === 'LT1') return { ok: true, msg: 'The sergeant’s man picked the letter up beside the body. It is in your pack again.', given: L, taken: [], gold: 0 };
  if (id === 'LQ1') return { ok: true, msg: 'The Quaywarden hands you another wick.', given: L, taken: [], gold: 0 };
  questsOf(ch)[id].more = 1;
  return { ok: true, msg: 'Two more. Steady hands this time.', given: L, taken: [], gold: 0 };
}
/* MP-05-10c, game.js useBeacon: may this character light the Shore Beacon now, standing at (x, y) with a wick? null: yes (the
   caller uses the wick up and counts the step), else why not, in the game's words */
export function beaconRefusal(SF: any, B: QuestBook | null, ch: any, x: number, y: number, lag = .5): string | null {
  const b = B && B.D.beacon, d = B && B.byId.get('LQ1'); if (!B || !b || !d) return 'You cannot use that.';
  if (Math.hypot(x - b.x, y - b.y) > b.r + lag) return 'A wick lights the Shore Beacon. Take it there.';
  const q = questsOf(ch).LQ1;
  if (q && (q.s === 'done' || (q.p[1] || 0) >= 1)) return 'The Shore Beacon burns bright over the water.';
  if (!q) return 'A cold beacon, its wick drowned by the storm. The Quaywarden may want it lit.';
  if ((q.p[0] || 0) < 1) return 'The wreck crab will not let you near. Defeat it first.';
  return null;
}

/* what the event adds to step k ('CG1.0'), whoever is on it */
export function counts(B: QuestBook, k: string, e: QEvent): number {
  const rule = STEP_RULES[k]; if (!rule) return 0;
  return e.type === 'kill' && (e.by === 'spell' && !ANY_KILL.has(k) || (e.shared || e.by === 'pet') && !PARTY_KILL.has(k)) ? 0 : rule(e, B);
}
/* game.js questEvent: what the event adds to every active quest's counting steps. Returns the steps that moved. */
export interface Moved { id: string; i: number; n: number; need: number; done: boolean; ready: boolean }
export function questEvent(SF: any, B: QuestBook, ch: any, e: QEvent): Moved[] {
  const out: Moved[] = [], qs = ch.quests as Quests | undefined; if (!qs) return out;
  for (const id of Object.keys(qs)) {
    const q = qs[id], d = B.byId.get(id); if (!d || q.s !== 'active') continue;
    d.steps.forEach((s, i) => {
      const k = id + '.' + i; if (!s.need) return;
      const add = counts(B, k, e); if (!add) return;
      if (OWN_STEPS.has(k) && 'sid' in e && e.sid) { q.own = (q.own || []).concat(e.sid).slice(-QUESTS.maxOwn); }
      const before = q.p[i] || 0; q.p[i] = Math.min(s.need, before + add);
      if (q.p[i] !== before) out.push({ id, i, n: q.p[i], need: s.need, done: q.p[i] >= s.need && before < s.need, ready: false });
    });
  }
  for (const m of out) m.ready = currentStep(SF, B, ch, m.id) >= B.byId.get(m.id)!.steps.length;
  return out;
}
/* the practice drill this character is on now (game.js tutTick: the quest active and this its current step) */
export function drillOn(SF: any, B: QuestBook, ch: any, p: Practice) { return currentStep(SF, B, ch, p.q) === p.step; }
