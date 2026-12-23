/* The world loop — server-authoritative movement (Server Movement v1).
   Every 50 ms tick (shared/protocol.js TICK_MS, the game's own fixed step):
   1. each character in the world consumes its queued movement intents — at most one per tick on average (an input credit
      that refills by one per tick, capped at 3 so a short network stall can catch up but never outrun real time) — and moves
      with shared/movement.js on the game's collision (shared/collision.js, server/data/world.bin.gz);
   2. interest management: a uniform grid (CELL tiles) finds who is within the view radius of each connected character;
      newcomers are announced (actor.enter), those beyond the radius plus a margin are dropped (actor.leave), and the
      positions that changed this tick are sent (state), together with your own authoritative position and the last of
      your intents the server has applied (ack), which the client uses to reconcile its prediction;
   3. the flushers send the queued messages.
   Since Server Creatures v1, step 1b runs the creatures (server/src/world/creatures.ts): one population per realm, created
   when the realm's first character enters, filled from the game's spawners; creatures share the interest grid, so they are
   announced, moved and dropped exactly like characters (actor.enter carries kind 'creature').
   Since Server Combat v1, step 1a runs the characters' fights (server/src/world/combat.ts on the shared rules): a character arms
   on a creature (target), and whenever its swing timer is ready and the creature is in reach and sight it swings; creatures strike
   back from their own loop. Health, death (a ghost), resurrection at a shrine, regeneration and the skills and stats learned in a
   fight are the server's; 'combat' events go to everyone in view.
   Since Server Items v1 the characters' items are the server's too (item commands on the shared SF.EQ rules), and remains
   (creature loot, a dead character's body, dropped piles) are bodies in the interest grid (actor.enter kind 'remains').
   Since Server Economy v1 the offline game's bankers and shopkeepers keep their posts online (server/src/world/economy.ts):
   they are bodies in the interest grid (actor.enter kind 'npc'), and every purchase, sale, deposit and withdrawal at their
   counters is a counter command checked by the server with the game's own rules and price list. Since Server Trainers v1 the
   townsfolk who teach keep their posts as well, and every lesson (counter op 'train') is game.js ACT.train on SK.trainQuote.
   Since Server Living World step 1 (docs/server/LIVING_WORLD.md) a realm does not wait for its first character: openRealm()
   makes its creatures and keepers when the server boots, the world pulse (every PULSE_TICKS) runs the abstract life of
   everything nobody is near, and server/src/world/living.ts saves and restores the world's own state.
   Nothing a client sends sets a position, a speed or a stamina value. Combat, NPCs, items and the rest are not simulated here
   yet; they will arrive as further systems in this loop, one at a time. */
import crypto = require('node:crypto');
import P = require('../../../shared/protocol');
import COL = require('../../../shared/collision');
import HEARTHWAKE = require('../../../shared/hearthwake');   // the Hearthwake winter event (its season, the Game Master's mode)
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');   // the Greenhand standing (docs/design/GREENHAND.md)
import type { Terrain } from './terrain';
import { Metrics } from '../metrics';
import { Population, type Creature, type Species, type CreatureHost, type PlayerView, type PopulationData, type Clock } from './creatures';
import type { SimApi, SimIds, SimRng } from '../../../shared/game-rules-adapter';
import adapter = require('../../../shared/game-rules-adapter');
import { characterSwing, type PvpResult } from './combat';   // PvP (docs/design/PVP_LAW.md)
import { newRealmLaw, cleanLaw, notoShort, harmers, LAW as LAWRULE, LAWC, type Noto, type Report, type LawState } from './law';   // the PvP law (shared/law.js)
import { playerSwing, creatureBlow, weaponOf, swingDelay, dexOf, secondaryOnCreature, secondaryOnCharacter, riposteRoll, monT2A, note, BOSS_WARD_SHARE, type Learned, type SwingResult, type BlowResult } from './combat';
import { cemeteryLoot } from './cemetery';
import { ITEMS, stamp, allItems, findSid, inventoryOf, publicItem, shownItem, rollLoot, wornOf, wear, type Remains, type Fig, cleanFig, type PileKind, pileKindOf } from './items';
import { Purses, PURSES } from './purses';   // D-03
import { Market } from './market';   // MP-04-01
import { buy, buyDeed, isDeedBuy, sell, sellPrice, deposit, depositGold, depositWorn, withdraw, writeNote, cashNote, stockOf, offersFor, lessonsFor, train, repairAt, type EconomyData, type Post, type Keeper, type Result } from './economy';
import { NpcHold } from './npchold';
import { UUID } from './ground';
import { GROUND, goldOf, goldIn, itemMoves, type Ledger, type ItemMove, type Category } from './ledger';
import { COAT, refuseCoat, coat, bladeVenom, type CoatTask } from './venom';
import { GATHER, EXHAUSTED, isBankDry, Nodes, spotAt, reachOf, refuseStart, refuseSurvey, resolve, survey, type ResourceData, type Spot, type Outcome, type SeaCtx, type DeepNews } from './gather';
import DS = require('../../../shared/deepsea');   // UOR-6d deep-sea fishing
import WXR = require('../../../shared/weather');   // UOR-9a: a storm over the angler (the realm's weather from the wall clock)
import { CRAFT, planFor, stationFor, refuseCraft, attempt, refuseRepair, repairOne, type CraftCmd, type Attempt, type Repaired, type Plan } from './craft';
import { WARD_EFFECTS, castWard, reboundHit, reflectFor, wardsExpire, clearWards, wardStatus, type Wards } from './wards';
import { conjureRation, castNightSight, sightExpires, clearSight, sightStatus, restoreRefusal, type Sight } from './provisions';
import { GUISE_EFFECTS, castDisguise, formOf, castForm, guiseExpires, clearGuise, shownName, shownLook, guiseLook, guiseStatus, type Guise } from './guise';   // MP-05-06b, Veiled Identity and Borrowed Form
import { areaBases } from './magic';   // MP-05-06b, the areas
import { VOYAGE, VOYAGE_LINES, sailTo, sailLine, gateLine, gateAt } from './voyages';
import { TRAVEL, TRAVEL_EFFECTS, GATE_SPELL, markRefusal, travelRefusal, blinkRefusal, runeOf, markOf, validMark, mouthOf, landingSpot, inPocket, type Gate } from './travel';
import { MAGIC, newCasting, spellOf, refusePrep, prepEnds, prepItems, spellHit, creatureSpell, creatureResist, creatureInt, evalCheck, manaRegen, cureRoll, poisonCast, manaCast, bindCast, bindBreak, pinRoot, applyStats, armorBoon, boonSecs, hexSecs, wardOf, monAcc, monRawMul, effectiveStats, statusOf, type Casting } from './magic';
import { SUMMON, SUMMONERS, summonSpawner, bossStage, bossCall, inPool, type Call } from './summons';
import { FIX, FX_EMPTY, fixtureRefusal, fixtureReward, fixtureWakes, fixtureOmen, fxSpawner, type FixtureState } from './fixtures';
import { CHEST, chestKey, trapRoll, chestLoot, springTrap, chestRefusal, trapPower, type ChestState } from './chests';
import { DIG, TRAP as TMAP_TRAP, tmapSpawner, mapSpot, nearestSpot, spotFault, chestFault, newMap, creatureMap, decodeRefusal, digMap, digStill, levelOf, chestTier, treasureLoot, validSpot, type MapMaker, type TreasureRow } from './treasure';
import { PET, BITE, tameMin, tameRefusal, beastBlow, cleanRows, cleanStabled, type StabledRow, isPackBeast, packCap, petSpot, petLimit, type PetRow, type PetOrder, type PetState, CARE, loyaltyAt, petFood, HUNGRY_FOR, loreReport, herdDiff, hasCrook, followerSlots, type Grow } from './pets';
const PETS_ALONG = 6;   // QA-028: metres; the followers beside a traveller who come along (as a ship's boarding, shipBoard)
import { CONJURE, CONJURE_EFFECTS, typeOf as conjType, speciesOf as conjSpecies, stateOf as conjState, slotsUsed, summonRefusal, pickVictim, boltOf, banishChance, type Victim } from './conjure';   // MP-05-06b, the summons
import { CONTAINERS, CONTAINER_EFFECTS, chestAt, chestSpell, unsealed, runeBurst } from './containers';   // MP-05-06b, the containers group
import { FIELDS, FIELD_EFFECTS, fieldPlan, solidList, segAt, fieldPayload, touch, solidKind, type Field } from './fields';   // MP-05-06b, the fields group
import type { Ignored } from './ignore';   // MP-08a
import HS = require('../../../shared/housing');   // MP-08h-02, player housing
import { HOUSING, applyHouses, footDistance, houseFromRow, houseAtPoint, listRef, newHouseKeyId, thingFromRow, type House, type HouseStore, type HousingMask, type HouseThing, type HouseItemWrite } from './housing';
import { ignores as ignoresOf } from './ignore';   // MP-08b: an ignored player's party invitation is dropped silently
import { Rescue, RESCUE, type Hurt, type RescueHost } from './rescue';   // ROAD_RESCUE: the passers-by can be hurt and helped
import { Escorts, escortPayload, type Journey } from './escort';   // UOR-1d: escort travellers
import { GmEvents, type GmEvent, type GmEventsHost } from './gmevents';   // SBX-8: Game Master live events
import { Altars, type AltarHost } from './altars';   // SBX-10: blood altars
import RL = require('../../../shared/roadlife');
import { WildCamps, campSites, type Site as CampSite, type WildCampHost } from './wildcamps';   // random camps in the wilds
import { RareSpots, type RareSpotHost } from './rarespots';   // rare spawns (owner 2026-12-19)
import { GM_EVENT, chestItems, cleanName, type ChestCmd } from '../gm/events';
import { Guilds, GUILD, LINES as GUILD_LINES, cleanTitle, cleanCharter, isRank, type Guild, type GuildCmd, type RelKind } from './guilds';   // MP-08c
import { Banner, BANNER, type BannerCmd, type Stone, type StdNews } from './banner';   // BW-03/04: the banner war
import type { SuspicionWatch } from '../gm/watch';   // PL-03-06
import { addrPrefix } from '../ops/addr';   // IPv6 by its /64, one helper for every per-address rule
/* BW-05: the key of the hashed addresses the anti-farm rule compares (never kept in the clear)
   (security review M6: an HMAC under BANNER_ADDR_SECRET; without it a random key for this process, so the rule then holds only since
   the last start; IPv6 by its /64, the household's prefix) */
const BANNER_KEY = process.env.BANNER_ADDR_SECRET || crypto.randomBytes(32).toString('hex');
function addrKey(ip: string): string {
  return crypto.createHmac('sha256', BANNER_KEY).update(addrPrefix(ip)).digest('hex').slice(0, 16);
}
/* BW-06: the Stealing check for a town's standard (whole skill points, as SK.check takes them): 80 has about half, 100 most */
const STD_STEAL: [number, number] = [50, 110];
import BN = require('../../../shared/banner');
/* BW-03: why a character cannot follow a guild to a side, or join a guild (you: told to the character; they: to the inviter; short:
   in the list the guildmaster sees) */
/* BW-07 / BW-08: the banner commands of the offices, the quartermaster and the healer (bannerOffice) */
const BANNER_OFFICE_OPS = new Set(['stand', 'vote', 'tithe', 'proclaim', 'appoint', 'hire', 'fire', 'tax', 'gear', 'heal']);
const BANNER_WHY = {
  you: { side: 'You are sworn to the other side.', sworn: 'You are sworn to a side: you may join only a guild sworn to the same side.', greenhand: 'A Greenhand cannot join a guild sworn to a side. Renounce your Greenhand standing first.',
    account: 'Another character of your account is sworn to a side. Only one may be.', rejoin: 'You left a side not long ago: you cannot join a sworn guild yet.', balance: 'That side has too many sworn for now.' },
  they: { side: 'they are sworn to the other side.', sworn: 'they are sworn to a side, and your guild is not.', greenhand: 'they are a Greenhand.', account: 'another character of their account is sworn.', rejoin: 'they left a side not long ago.', balance: 'your side has too many sworn for now.' },
  short: { side: 'sworn to the other side', sworn: 'sworn elsewhere', greenhand: 'a Greenhand', account: 'another character of the account is sworn', rejoin: 'left a side not long ago', balance: 'the side is full' },
} as const;
import { PARTY, LINES as PARTY_LINES, inviteRefusal, dropMember, partyLoots, greenhandsToDrop, type Party, type Invite } from './party';   // MP-08b
import { questBook, beaconRefusal, accept as questAccept, claim as questClaim, more as questMore, questEvent, currentStep, questsAt, givesAt, drillOn, isAnvil, pickLoan, tongsLoan, cleanQuests, questsOf, audience, COURT, type QuestBook, type QEvent, type QResult, type Moved } from './quests';   // MP-05-10
import { ContractBook, CONTRACTS, HOLDER as CHOLDER, unpackContracts, newContract, newParcel, rowOf as rowOfRec, type Contract, type Parcel, type Rec } from './contracts';   // SBX-4, contracts and bounties
import { VendorBook, VENDORS, unpackVendors, freshVendor, goodsView, wageOf, notePeak, rowOf as rowOfVendor, holder as vholder, type Vendor } from './vendors';   // UOR-4a, player vendors
import { safeRest, type Rest } from './logout';   // D-05: leaving the world as in the old days
import { CAMPING, carveBlade, NO_BLADE, rollSkin, carvable, nearTree, fireSpot, ownFire, type CampFire } from './camping';   // MP-05-04b / MP-05-05b
import { HIDE, REVEAL, stealthRefusal, walkQuiet, type Quiet, type Hiding } from './stealth';   // MP-05-08a
import { LORE, LORE_NAME, LORE_FAIL, BEG_LINES, SPIRIT_LINE, pickOf, anatomyLine, evalLine, armsLoreRefusal, armsLoreLine, tasteRefusal, tasteLine, magicName, appraiseLine, forensicBodyLine, forensicLockLine, remainsWho, killerOf, purseNow, type Appraisal, type BegPurse } from './lore';   // MP-05-08d
import { BARD, BARD_LINES, DISPLAY, SKILL_OF, bardDiff, bardRange, bardWindow, freshCd, hasInstrument, discordSpecies, type BardCd, type BardOp } from './bard';   // MP-05-08c
import { HUMANOID, THEFT, THEFT_LINES, rollPack, stealPick, packView, thiefRefusal } from './theft';   // MP-05-08b
import { TRACK, TRACK_KINDS, TRACK_LINES, creatureKind, nearest, freshTrack, type TrackKind, type TrackState, type Sighting } from './tracking';   // UOR-1e
import { BOX, BOX_LINES, boxOf, boxRefusal, boxPower, springDamage, type BoxJob } from './locks';   // UOR-1e
import LOCKS = require('../../../shared/locks');   // UOR-1e: the one lock model (docs/server/LOCKS.md)
import SHX = require('../../../shared/ships');   // UOR-6: player ships (docs/design/SHIPS.md)
import { SHIPS, LINES as SHIP_LINES, SHIPWRIGHT, seaOf, shipView, holdsKey, nearPlank, STOREY_SEA, type ShipState } from './ships';   // UOR-6 step 2 (docs/server/SHIPS.md)
import { castVeil, veilBroken, veilLeft, unveilChance, VEIL_LINES, type Veil } from './veil';   // MP-05-06b: Veil of Invisibility, Unveil
import { MED_LINES, refuseMeditate, medWindow, armourBlocks, medActive, learnRefusal, type Meditation } from './meditation';   // MP-05-06b
import { Townsfolk, FOLK, groundOf, smooth, type Folk, type TownsfolkData } from './townsfolk';   // MP-04-02
import { RoundBudget, type RoundCtx, type RouteSearch as RoundSearch } from './walkround';   // 2026-12-17, AI audit stage 5
import { KeeperRoutines } from './keepers';   // MP-04-02h
import { NPC_FIGHT, type Fighter, type Blow, type Merchant, type FightProfile } from './merchant';   // MP-04-01c
import * as HERALD from './herald';   // SBX-7: herald adverts at the town criers
import type { RoadHost, RoadChar } from './roadlife';   // Living World part 2
import type { Adv, AdvHost, Adventurers, FoeView, PreyView, BodyView } from './adventurers';   // MP-04-04d; MP-04-04e part 3
import { Raids, type FightRow } from './raids';   // MP-04-01c
import { Aftermath, type Watcher as SceneWatcher } from './aftermath';   // what a robbery leaves on the cart road
import { Watch, WATCH, GUARD_FIGHTER, GUARD_CLOSE, townAt, guardPayload, type Guard, type Offender, type Beast, type WatchHost, type RouteSearch } from './watch';   // MP-04-03, the town watch (the PvP law, part 2)
import { TRADE, sideOf, otherOf, offerable, fingerprint, offerView, recheck as tradeRecheck, takeOut, putIn, packGold, type Trade as PlayerTrade, type Side as TradeSide, PET_TRADE_LINES, petOfferRefusal, petsAfter, HOUSE_TRADE_LINES, houseFingerprint, type HouseTradeView } from './trade';   // MP-08h-06: a house through the window   // UOR-3g: pets through the window   // MP-06-02
import { USE, newUse, idle, useKind, potionRefusal, FA_WORD, slipNote, cap1 as capFirst, regenPerSec, flaskDamage, type UseState, type Flask } from './use';
import type { GuideFacts } from './guides';   // UOR-9c
import PO = require('../../../shared/petorders');   // controls C14: pet orders guard and halt
import RH = require('../../../shared/rarehues');   // owner 12-19: rare coats (docs/design/RARE_HUES.md)
import { treeClone } from './treeclone';   // QA #709: the undo copy of a value command
const rnd2 = (v: number) => Math.round(v * 100) / 100;

export interface Input { s: number; x: number; y: number; w: number; r?: boolean }
export interface ActorInfo { characterId: string; name: string; body: string; appearance: any; title: string | null; town: string; equip: Record<string, any> }
export interface Actor {
  kind: 'player'; nid: number; characterId: string; accountId: string; realmId: string; info: ActorInfo;
  /* the account's Greenhand standing (shared/greenhand.js), read at the hello and written with the position; ghArmed: when the
     renouncing line was first said (it must be said again within GH.CONFIRM_S) */
  gh?: GH.Greenhand; ghArmed?: number | null; ghNoted?: number;
  /* the keen hour (SK.POWER, docs/design/GAIN_SQUARES.md): true while this character's first hour of play today runs (World.keenStep) */
  keen?: boolean;
  /* UOR-9c: the account is a Greenhand guide (gm/guides.ts), read at the hello; others see gd: 1 with the guild tag */
  guide?: boolean;
  s: MV.MoveState; ctx: MV.MoveCtx; speed: number; changed: boolean;
  inputs: Input[]; lastSeq: number; credit: number; acked: number;
  viewing: boolean; known: Known; cell: number; slot: number; dirty: boolean;
  /* what decides whether an unchanged character is sent its state again (selfChanged): the values last sent, null = send at the next tick */
  lastSentSelf: unknown[] | null;
  /* combat (null ch: no combat for this character, e.g. a world without rules) */
  ch: any | null; hp: number; mana: number; ghost: boolean; ghostAt: number; bound: string | null;
  sw: { t: number; ready: boolean }; armed: number; lastCombat: number;
  /* war mode (v0.81): the combat stance. Peace is the default and is never saved; no swing is made from peace (CLAUDE.md) */
  war: boolean;
  movedAt: number; invDirty: boolean;
  /* MP-05-04: a gathering stroke or a survey under way (game.js P.task, still: moving ends it) */
  task?: GatherTask | null;
  /* MP-05-02c: poison being applied to the weapon in hand or to food (game.js P.task 'poison'; still: moving or a blow ends it) */
  coat?: CoatTask | null;
  /* MP-05-06: the spell being prepared or held, and when the hands are ready again (server/src/world/magic.ts) */
  mg: Casting;
  /* MP-05-02 (weapon procs): timed statuses and crowd-control diminishing returns a creature's weapon left on this character
     (SF.PROC wfx / ccr), how long a Paralyzing Blow holds it, and the weapon object last in hand (a change locks procs) */
  wfx?: any; ccr?: any; rootUntil?: number; pinUntil?: number; wRef?: any;   // pinUntil: a Paralyzing Blow's hold, which a wound does not break (QA III #506)
  /* MP-05-05: a crafting batch or a repair under way (game.js P.batch / the 'repair' task; still: moving or a blow ends it) */
  craft?: CraftBatch | null;
  /* MP-05-09b: a chest's lock being picked (game.js P.task 'lock', still: moving ends it) */
  pick?: PickTask | null;
  /* MP-05-03b: the hotbar the page last sent (hotbar { slots }); written with the position save, given back in the welcome */
  hotbar?: ({ k: string; id: string; ref?: string } | null)[];
  locks?: { str: string; dex: string; int: string };   // the attribute locks the player last set (hotbar { locks })
  /* MP-08h-02: when war mode last ended (houses are placed in peace), and how many houses the account owns in other realms (read at
     the hello; undefined until then, and placing waits for it) */
  peaceAt?: number; houseAway?: number; houseAwayAt?: number; houseIn?: string;   // houseAwayAt: MP-08h-06, world time of the last read of the account's houses elsewhere   // houseIn: MP-08h-04, the house whose lock downs this character was last shown (standing on its floor)
  /* MP-08a: the characters whose speech this one does not hear (server/src/world/ignore.ts); written with the position save */
  ignores?: Ignored[];
  /* MP-05-07: the character's pets as saved (server/src/world/pets.ts PetRow), refreshed from the live ones (petRows) */
  pets?: PetRow[];
  /* UOR-5a: the pets it keeps at the stables (pets.ts StabledRow), saved in the same column as the pets, with the items at a stable */
  stabled?: StabledRow[];
  /* MP-05-08a: hidden (creatures and other characters do not see it), the quiet steps Stealth gave, a hiding attempt under way */
  hidden?: boolean; quiet?: Quiet | null; hiding?: Hiding | null;
  spiritUntil?: number;   // MP-05-08d: Spirit Speak: the world second until which the netherworld is open (not saved)
  /* MP-05-08b: a steal under way (theft.ts; still: moving ends it), and whose pack it last looked into */
  stealing?: StealTask | null; snooped?: number;
  /* MP-05-06b: Veil of Invisibility (veil.ts): hidden by the spell until it ends, moves, arms, is hurt or is revealed */
  veil?: Veil | null;
  gmHidden?: boolean;   // SBX-8: a Game Master unseen (hidden that walking and searching do not break; any act shows it). Never saved.
  /* the PvP law (law.ts, docs/design/PVP_LAW.md): its flag and counts as saved (taken in at add, kept here once it left the realm's
     law at remove), its notoriety as last told, who harmed it in the aggression window, and its report on death */
  law?: LawState; noto?: Noto; harm?: Map<string, number>; report?: Report | null;
  /* BW-05: the damage a sworn character took in the last two minutes, by whom ('' for a creature, a trap, poison): the real-fight
     rule and the one who answers for a kill no character struck */
  bwLog?: { id: string; n: number; t: number }[];
  bwAddr?: string;   // BW-05: the session's hashed address (memory only)
  /* UOR-6 step 2: the ship (her nid) this character stands on: its steps stand only on her deck, and she carries it (not saved: its
     place on deck is, and a login there puts it back aboard) */
  ship?: number;
}
export interface StealTask { nid: number; std?: string; sid?: string; realm: string; t1: number; x0: number; y0: number; hid: boolean }   // hid: hidden when it began (hiding meanwhile ends it)   // MP-05-08b
export type Bag = { items: any[]; ver: number };   // MP-05-08b: a creature's rolled pack
export interface PickTask { key: string; realm: string; t1: number; x0: number; y0: number; job?: 'search' | 'disarm' | 'dig' }   // MP-05-09c: job search (Detecting Hidden) or disarm (Remove Trap); MP-05-09f: dig (key: the map's item id); none: a lock
export interface CraftBatch { op: 'make' | 'repair'; rid: string; mat: string | null; sec: string | null; mark: boolean; item?: string; left: number; made: number; realm: string; t0: number; t1: number; x0: number; y0: number }
export interface GatherTask { op: 'gather' | 'survey' | 'carve' | 'kindling'; spot: Spot; realm: string; t1: number; x0: number; y0: number; from?: number }   // carve / kindling (MP-05-04b, camping.ts): from, the remains being carved
/* MP-05-06: a spell on its way (magic.js deliver): a missile, a delayed explosion, a Mindburst; it lands at 'at' on a target that
   is still alive and in the same place (a stair cancels it, as a level change does offline) */
export interface Impact { a: Actor; sp: any; to: { kind: 'creature' | 'player' | 'guard'; nid: number }; at: number; M: number; E: number; base?: number; mode?: string; back?: boolean; lx: number; ly: number; area?: { x: number; y: number; r: number } }
export interface CastCmd { op: 'prep' | 'release' | 'cancel' | 'meditate'; spell?: string; scroll?: boolean; nid?: number; rune?: string; x?: number; y?: number; name?: string; form?: string; entry?: number; tome?: string; wand?: string; house?: string }   // house (SBX-2): the tome is that house's rune library   // entry / tome: rune tomes (UOR-1b)   // rune / x, y / name: the travel spells (travel.ts)
export interface Shot { a: Actor; nid: number; at: number; x0: number; y0: number; reach: number; r: SwingResult | null; pvp?: boolean }   // pvp: an arrow at a character, resolved where it lands (characterSwing)
/* 8x8 gain squares (src/skills.js SK.MACRO, docs/design/GAIN_SQUARES.md): a player's character → its actor, so the rules can ask
   where a gain happens. Only players are placed; adventurers' and pets' sheets are never in here, so they are never limited. A body on
   a ship's deck stands at the ship's place on the map, so sailing carries it from square to square. */
const CH_AT = new WeakMap<object, { a: Actor; w: World }>();
const locateCh = (ch: any) => { const e = ch && CH_AT.get(ch); return e ? { x: e.a.s.x, y: e.a.s.y, sect: e.a.s.sect || 0 } : null; };
const keenCh = (ch: any) => { const e = ch && CH_AT.get(ch); return !!(e && e.a.keen); };   // the keen hour (SK.POWER): set by World.keenStep
const squareCh = (ch: any, key: string) => { const e = ch && CH_AT.get(ch); if (e) e.w.squareNote(e.a, key); };
export interface CombatOpts { SF: any; seed?: number }
/* MP-08d: the shrines' towns as the help menu names them */
const TOWN_NAMES: Record<string, string> = { quay: 'the Quay', camp: 'the Ashfen shrine', mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen', southwatch: 'Southwatch', abeerdoom: 'Abeerdoom' };
export const COMBAT = { inCombat: 6, regenPerSec: .1, shrineReach: 2.5, ghostReturn: 12 };   // game.js inCombat, the unfed regeneration, nearestRes reach, ghostret wait
export type Sink = (a: Actor, type: string, payload: object) => void;
/* anything with a place in the interest grid: a character or a creature */
export type Body = Actor | Creature | Remains | Keeper | Folk | Guard;   // Folk: MP-04-02, the townsfolk; Guard: MP-04-03, the town watch
export interface VendorCmd { op: string; at?: number; item?: string; price?: number; desc?: string; qty?: number; name?: string; x?: number; y?: number }   // UOR-4a
export interface CounterCmd { op: string; at: number; itemDef?: string; item?: string; slot?: string; qty?: number; skill?: string; upTo?: number; quest?: string; act?: string; name?: string; abbr?: string; offer?: string; pet?: number; row?: string; text?: string; hours?: number; id?: number }   // text / hours / id: SBX-7 herald adverts   // pet / row: UOR-5a stables   // name / abbr: MP-08c charter; offer: UOR-1d, a traveller's id   // quest / act: MP-05-10
/* one completed counter transaction (the gateway logs it) */
export interface Trade { characterId: string; op: string; keeper: string; itemDef?: string; qty?: number; gold?: number }
/* MP-01-04: the answer to a command that threw and was put back, and the error when even that failed */
export const COMMAND_UNDONE = 'Something went wrong on the server. Nothing was changed.';
/* QA-013: a character's saved work-order hours read back from the database ({ craft: SF.WORK.slot }): only the known shape, a few
   crafts (anything else is dropped; an unknown craft is never asked for) */
export function cleanWorkOrders(raw: unknown): Record<string, number> {
  const out: Record<string, number> = Object.create(null); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [c, v] of Object.entries(raw as Record<string, unknown>).slice(0, 8)) if (/^[a-z]{1,16}$/.test(c) && Number.isSafeInteger(v) && (v as number) >= 0) out[c] = v as number;
  return out;
}
export class UndoFailed extends Error { constructor(public characterId: string, public cause: unknown) { super('a command could not be undone for ' + characterId + ': ' + ((cause as Error)?.message || cause)); } }
/* MP-02-06 — an item taken off the ground by a character whose write has not committed yet (World.taken): where it lay, as the
   saved ground row has it, and the part taken (a copy, with the ground stack's id and the quantity taken) */
export interface Taken { by: string; at: number; realmId: string; rid: string; head: { k: 'c' | 'b' | 'p' | 'h' | 's'; pk?: PileKind; sh?: unknown; ch?: string; x: number; y: number; s: number; n: string; m?: string; o?: string; on?: string; by?: string; fg?: Fig; expires: number }; item: any }
interface CommandSnapshot {
  a: Actor; ch: any; info: ActorInfo; ctx: MV.MoveCtx; stam: number; dirty: boolean; invDirty: boolean;
  remains: { r: Remains; items: any[]; expires: number; ver: number }[]; nidMark: number;
  settling: Map<string, { by: string; at: number }>; taken: Map<number, Taken>; drops: number[]; hadDrops: boolean; ledger: ReturnType<Ledger['mark']> | null;
  docking: Map<string, { by: string; at: number; r: Remains }>;   // UOR-6
}
export interface CreatureOpts { data: PopulationData; sim: SimApi; clock: Clock; seed?: number; busyRespawn?: boolean }

/* STILL_MARGIN (ground piles, 2026-12-19): a body that never moves (a pile, a corpse; not a ship) leaves a viewer only this far past
   the view radius, not LEAVE_MARGIN: a walker going to and fro at the edge of a square of piles was told each of them again and again.
   Never past the square the viewer is scanned over (span cells), whose edge is at least span × CELL away */
const STILL_MARGIN = 8;
const CELL = 16, MARK_PAD = 16, LEAVE_MARGIN = 4, MAX_CREDIT = 3, SELF_KEEPALIVE_TICKS = 20;
/* MP-05-01b: a door is used from within DOOR_REACH tiles of its middle (game.js: 1.6 by the interact key, 2.2 by a tap; a little more
   for the lag between what the client shows and where the server has you), and once per DOOR_CD seconds (game.js useDoor) */
const DOOR_REACH = 2.6, DOOR_CD = .45;
/* MP-08h-03: the house commands that change a standing house from its sign (value commands), and what every house command carries */
const HOUSE_EDITS = new Set(['name', 'doors', 'list', 'unlist', 'eject', 'rekey', 'prepay', 'pay']);   // MP-08h-05: prepay, pay (the upkeep)
const hr2 = (n: number) => Math.round(n * 100) / 100;   // MP-08h-04: a place on a house floor, to the centimetre
const HOUSE_STORE = new Set(['down', 'release', 'secure', 'access', 'put', 'take', 'turn', 'nudge', 'lift', 'bind']);   // SBX-1c: lift, a lock down raised or lowered   // SBX-2: bind, Recall scrolls into a rune library   // MP-08h-04: the house's contents; SBX-1a: arranging furniture
/* MP-08h-05 (review M3): stacks kept on all house floors of a realm together, well under ITEMS.maxPileItems (4000), so kept floors never
   stop drops elsewhere and the ground row stays bounded */
export const HOUSE_FLOOR_KEEP = 1000;
/* MP-08h-05: a house that fell and the write that removes it (its ruin piles are in transit by key until that write commits) */
export interface HouseFall { id: string; realmId: string; key: string; piles: string[]; why: 'unpaid' | 'visit' }
export interface HouseCmd { op: string; gold?: number; id?: string; deed?: string; x?: number; y?: number; side?: string; name?: string; open?: boolean; list?: string; nid?: number; ref?: string; item?: string; box?: string; access?: string; dir?: string; fine?: number }
/* QA III #506 campaign 6: the banner war's spots (stones, plinths, pedestals, side traps, a fallen standard) all stand on the ground
   floor: an upper storey or a dungeon level is its own x, y (STOREY_SEA, the pockets). A character's s.sect is its 8-way facing
   (shared/movement.js facing), never a floor, so the banner war compares every spot with this one floor and never with a facing. */
const BW_FLOOR = 0;
const GUARD_SPELLS = new Set(['direct', 'delayed_hit', 'conditional_hit', 'shared_damage']);   // BW-07: the spells that harm a side's hired guard (castAtGuard)
const FRIEND_TGT = new Set(['friend', 'anchor']);   // MP-05-07c: the target kinds that may name a pet (magic.js TGT_TEXT: yourself, a pet or a creature; an area's anchor)
/* MP-02-02 (rule 7): world rows that must be written in the same transaction as a character's items */
export interface WorldRows { snap?(): void; write(c: unknown): Promise<void>; done(): void; failed(): void }
/* MP-02-03: a snapshot for one character's own write. writer: whose transaction it is (its items in transit are written with
   it); included: filled by the ground snapshot with the world mark it was taken at */
export interface SnapCtx { writer?: string; mark?: number }
/* a recorded sink: remains that decayed with items still in them (the gateway logs it) */
export interface GroundSink { realmId: string; id: string; kind: 'corpse' | 'body' | 'pile' | 'ship'; items: number; gold: number; itemDefs: Record<string, number> }
/* SF-QA-021 (crowds): at most this many bodies are announced (actor.enter) to one viewer in one tick, nearest first; the rest
   follow over the next ticks. A first view of a crowd of 600 takes 15 ticks (0.75 s) instead of 600 messages in one flush. */
export const ENTER_PER_TICK = 40;
export const GH_TICKS = 20;   // the Greenhand clock: a second of play, counted while the character is in the world and connected
export const PULSE_TICKS = 100;   // the world pulse: every 5 s (docs/server/LIVING_WORLD.md, rule 4)
export const KEEN_TICKS = 20;   // the keen hour's play clock advances every second (SK.POWER)
/* the creatures and characters of a grid cell nobody stands in (World.kindsOf) */
const NO_KINDS: { c: Creature[]; p: Actor[] } = { c: [], p: [] };
/* what a realm keeps besides its systems: the stable actor id counter (SIM.newIds) */
export interface RealmCore { ids: SimIds }
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/* tick cost (200 players, 2026-12-18): a number as JSON writes it, for the numbers of a move row (whole numbers, and r3's, with at most
   three decimals). Writing a fraction is the costly part of JSON.stringify (the shortest digits that read back as the same number);
   for a number m / 1000 with m whole and small, those digits are m's own with the point put back and the trailing zeros dropped (no
   other string of as few digits reads back as it). Anything else (not finite, larger, more decimals) is left to JSON.stringify.
   tests/server/unit/crowd.test.ts checks it against JSON.stringify. */
/* 2026-12-23: from 0 to under 4096 (every place on the map, every pace) the two parts are looked up, not written afresh */
const WHOLE = Array.from({ length: 4096 }, (_, i) => String(i)), PART = Array.from({ length: 1000 }, (_, i) => i ? JSON.stringify(i / 1000).slice(1) : '');
export function numText(v: number): string {
  const n = Math.round(v * 1000); if (n >= 0 && n < 4096000 && n / 1000 === v) { const w = Math.floor(n / 1000), p = n - w * 1000; return p === 0 ? WHOLE[w] : WHOLE[w] + PART[p]; }
  if (Number.isInteger(v)) return v > -1e15 && v < 1e15 ? (v === 0 ? '0' : '' + v) : JSON.stringify(v);
  if (!(v > -1e9 && v < 1e9)) return JSON.stringify(v);
  const m = Math.round(v * 1000); if (m / 1000 !== v) return JSON.stringify(v);
  const a = m < 0 ? -m : m, ip = Math.floor(a / 1000), fp = a - ip * 1000;   // fp > 0: v is not whole
  const f = fp % 100 === 0 ? '' + fp / 100 : fp % 10 === 0 ? (fp < 100 ? '0' : '') + fp / 10 : (fp < 10 ? '00' : fp < 100 ? '0' : '') + fp;
  return (m < 0 ? '-' : '') + ip + '.' + f;
}
/* has what a character sees of itself changed since its last state (World.step's interest scan)? The values that decide it are the ones
   the text signature compared before (2026-12-18: kept as values, not written as text every tick for every viewer); the same answers:
   numbers compare as their text did (0 and -0 alike, NaN like NaN), and notoriety with a criminal's seconds as one text. Records
   them in v.lastSentSelf when they changed (the state is sent then) */
const SIG_N = 15;
function selfChanged(v: Actor, s: SelfView): boolean {
  const nc = s.noto === undefined && s.cl === undefined ? '' : `${s.noto ?? ''}${s.cl ?? ''}`;
  const x0 = s.x, x1 = s.y, x2 = s.sect, x3 = Math.round(s.stam * 10), x4 = s.ack, x5 = s.hp, x6 = s.ghost, x7 = s.armed, x8 = s.war, x9 = s.mana,
    x10 = s.manaMax, x11 = s.hid ? s.qs : -1, x12 = s.gh ?? 0, x13 = nc, x14 = s.sh ?? 0;
  let q = v.lastSentSelf;
  if (q !== null && same(q[0], x0) && same(q[1], x1) && same(q[2], x2) && same(q[3], x3) && same(q[4], x4) && same(q[5], x5) && same(q[6], x6) && same(q[7], x7)
    && same(q[8], x8) && same(q[9], x9) && same(q[10], x10) && same(q[11], x11) && same(q[12], x12) && same(q[13], x13) && same(q[14], x14)) return false;
  if (q === null) q = v.lastSentSelf = new Array(SIG_N);
  q[0] = x0; q[1] = x1; q[2] = x2; q[3] = x3; q[4] = x4; q[5] = x5; q[6] = x6; q[7] = x7; q[8] = x8; q[9] = x9; q[10] = x10; q[11] = x11; q[12] = x12; q[13] = x13; q[14] = x14;
  return true;
}
const same = (a: unknown, b: unknown) => a === b || (a !== a && b !== b);
/* a move row [nid, x, y, sect, speed] as JSON.stringify writes it */
export function rowText(row: number[]): string {
  if (row.length === 5 && typeof row[3] === 'number') return '[' + numText(row[0]) + ',' + numText(row[1]) + ',' + numText(row[2]) + ',' + numText(row[3]) + ',' + numText(row[4]) + ']';
  let t = '['; for (let i = 0; i < row.length; i++) { const v = row[i]; t += (i ? ',' : '') + (typeof v === 'number' ? numText(v) : JSON.stringify(v) ?? 'null'); }
  return t + ']';
}
/* SF-QA-021 (tick cost): the bodies one viewer has been shown. In a crowd every viewer checks every body near it each tick, and a
   hash lookup per pair was most of the tick, so membership is also kept in an array indexed by the body's grid slot (a small
   number the world gives a body while it is in the grid and reuses after), holding the nid of the body known there. A reused
   slot holds a different nid, so it never reads as known. */
/* the scan reports a cell's newcomers and leavers in the grid set's order (the plain per-body scan's): still bodies are settled
   first (World.scanStatic), so a cell that had both puts its part of fresh (from f0) and of gone (from g0) back in that order */
function inCellOrder(fresh: [number, Body, number][], f0: number, gone: Body[], goneRank: number[], g0: number) {
  if (fresh.length - f0 > 1) { const seg = fresh.slice(f0).sort((p, q) => p[2] - q[2]); for (let i = 0; i < seg.length; i++) fresh[f0 + i] = seg[i]; }
  if (gone.length - g0 > 1) { const ix = goneRank.slice(g0).map((r, i) => [r, i]).sort((p, q) => p[0] - q[0]); const gs = gone.slice(g0), rs = goneRank.slice(g0); for (let i = 0; i < ix.length; i++) { gone[g0 + i] = gs[ix[i][1]]; goneRank[g0 + i] = rs[ix[i][1]]; } }
}
/* a body that never moves while it is in the grid: remains (piles, loot, bodies), except a ship's, which sails */
const stillBody = (o: Body) => o.kind === 'remains' && !(o as Remains).ship;
export class Known {
  readonly bodies = new Map<number, Body>();
  private at = new Int32Array(0);
  /* the slot array itself, for the interest scan's inner loop (read only, and only while nothing is added) */
  get slots() { return this.at; }
  get size() { return this.bodies.size; }
  has(o: Body) { const s = o.slot; return s >= 0 && s < this.at.length && this.at[s] === o.nid; }
  add(o: Body) {
    this.bodies.set(o.nid, o); const s = o.slot; if (s < 0) return;
    if (s >= this.at.length) { const a = new Int32Array(Math.max(256, s + 1, this.at.length * 2)); a.set(this.at); this.at = a; }
    this.at[s] = o.nid;
    if (this.sKeys.length && o.kind === 'remains') this.unsettleStatic(o.cell);   // a pile made known outside the scan: its cell's static record is stale
  }
  private unsettleStatic(k: number) { if (k < 0) this.qVer.fill(-1); else { const i = this.sKeys.indexOf(k); if (i >= 0) this.qVer[i] = -1; } }
  delete(o: Body) {
    if (!this.bodies.delete(o.nid)) return false;
    const s = o.slot; if (s >= 0 && s < this.at.length && this.at[s] === o.nid) this.at[s] = 0;
    if (this.sKeys.length) {   // its cell is no longer wholly known
      const k = o.cell; if (k < 0) this.sVer.fill(-1); else { const i = this.sKeys.indexOf(k); if (i >= 0) this.sVer[i] = -1; }
      if (o.kind === 'remains') this.unsettleStatic(k);
    }
    return true;
  }
  /* tick cost (200 players, 2026-12-18): the grid cells this viewer knew every body of, at the cell's version (CellView.ver): for the
     cells of the square it was last scanned over (sHood, its cells' keys in sKeys), by their place in it, the version then (sVer, -1:
     none) and the bodies it counted there (sCnt, itself left out). While the cell's version stands (no body came, went, hid or showed)
     and the viewer has forgotten none of them (delete), they are all still known, and the interest scan reads only the cell's movers.
     Kept by place in the square, not by cell in a map: two array reads a cell instead of a hash lookup and a division. */
  sHood: object | null = null; sKeys: number[] = []; sVer: number[] = []; sCnt: number[] = [];
  /* ground piles at 200 players (2026-12-19, World.scanStatic): per cell of the same square, what this viewer last decided about the
     cell's still bodies (piles and bodies on the ground, CellView.ns): at the cell's still-body version (qVer, -1: none), in realm qr,
     from where it stood (qx, qy): qCnt of them known and in view, none to show or drop, and nothing would change before it moves
     sqrt(qs2) metres from there (the nearest of them to its enter or leave edge) */
  qVer: number[] = []; qCnt: number[] = []; qx: number[] = []; qy: number[] = []; qs2: number[] = []; qr: (string | null)[] = [];
  /* the viewer is scanned over another square (hood, keys in ascending order as hood lists them): the records of the cells in both
     are kept, by key */
  rehood(hood: object, keys: number[]) {
    const ok = this.sKeys, ov = this.sVer, oc = this.sCnt, n = keys.length, ver = new Array<number>(n), cnt = new Array<number>(n);
    const oq = this.qVer, oqc = this.qCnt, oqx = this.qx, oqy = this.qy, oqs = this.qs2, oqr = this.qr;
    const qv = new Array<number>(n), qc = new Array<number>(n), qx = new Array<number>(n), qy = new Array<number>(n), qs = new Array<number>(n), qr = new Array<string | null>(n);
    for (let i = 0, j = 0; i < n; i++) {
      const k = keys[i]; while (j < ok.length && ok[j] < k) j++;
      if (j < ok.length && ok[j] === k) { ver[i] = ov[j]; cnt[i] = oc[j]; qv[i] = oq[j]; qc[i] = oqc[j]; qx[i] = oqx[j]; qy[i] = oqy[j]; qs[i] = oqs[j]; qr[i] = oqr[j]; }
      else { ver[i] = -1; cnt[i] = 0; qv[i] = -1; qc[i] = 0; qx[i] = 0; qy[i] = 0; qs[i] = 0; qr[i] = null; }
    }
    this.sHood = hood; this.sKeys = keys; this.sVer = ver; this.sCnt = cnt;
    this.qVer = qv; this.qCnt = qc; this.qx = qx; this.qy = qy; this.qs2 = qs; this.qr = qr;
  }
}

/* tick cost (crowd tick): one grid cell as the interest scan sees it this tick, made once a tick and read by every viewer near it.
   Before, each viewer walked every body of every cell around it (a Set of differently shaped bodies: actors, creatures, remains,
   townsfolk, guards), so a crowd of 200 viewers over 800 bodies read 160,000 bodies' fields a tick. Nothing in the interest scan
   moves a body, hides one or changes its realm, so what the scan reads of a body (slot, nid, position, realm, moved this tick)
   is copied here once, in the cell's own order, hidden bodies left out, and each viewer reads plain arrays. x0..y1: the box of
   the bodies' positions, so a cell wholly beyond a viewer's leave radius is skipped (the bodies, not the cell's square: a body
   is only re-filed when it is placed). */
interface CellView { g: Set<Body>; key: number; ver: number; mv: number[]; nmv: number; tick: number; n: number; body: Body[]; slot: number[]; nid: number[]; x: number[]; y: number[]; realm: string[]; moved: boolean[]; row: (number[] | undefined)[];
  text: string[];   // text[i]: row[i] as JSON text, made with the row (tick cost, 2026-12-18: MOVES_TEXT)
  /* tick cost (200 players, 2026-12-18, fillView): every body of the cell (hidden ones too) in the grid set's order, with what cannot
     change while it stays in the cell (its nid, its grid slot, its kind: HK), read again from the set only when a body
     came or went (memOk false: cellChanged). A cell's bodies are of many shapes, and each field read from them is a slow lookup */
  mem: Body[]; memNid: number[]; memSlot: number[]; memHk: number[]; memOk: boolean;
  /* ver: a number new whenever the cell's bodies in view change (one comes, goes, hides or shows: place, unplace, fillView), unique
     across cells; mv[0..nmv): the indexes of the bodies that moved this tick, in order (Known.sVer) */
  x0: number; x1: number; y0: number; y1: number; realm1: string | null;
  /* ground piles at 200 players (2026-12-19): the cell's still bodies (remains that are not ships: piles, creature loot, bodies) come
     first, at 0..ns, written when the cell's bodies change and not again each tick (they never move); sver: new whenever that set
     changes (unique across cells, from viewVer); laid: the snapshot holds every body of mem at its own place (none was hidden), so while
     nobody comes or goes only places and movers are new (fillView); snid/sslot: their nids and slots then; s*: their box and realm (srealm1, smixed) */
  ns: number; sver: number; snid: number[]; sslot: number[]; rank: number[]; memRank: number[]; laid: boolean; sx0: number; sx1: number; sy0: number; sy1: number; srealm1: string | null; smixed: boolean }   // realm1: the realm of every body of the cell, null when they differ (or none)
/* tick cost (200 players, 2026-12-18): a viewer's state is written as text by the gateway (encodeState), and in a crowd most of that
   text is its move rows. The interest scan collects each viewer's rows as text beside the rows (every row is turned into text once a
   tick, with the row) and leaves the texts here for the state it is about to hand to the sink, so the gateway joins them instead of
   looking up every row's text again; it may keep them with a state it holds back (2026-12-23, Gateway.send). A single slot: the sink
   is called at once, and moves is the array the texts belong to, one each (anything else, or a moves array changed since, is written
   row by row). */
export const MOVES_TEXT: { moves: unknown; text: string[] | null } = { moves: null, text: null };

/* a viewer cell's square of grid cells (World.hood) and the versions of the regions it lies over when it was found */
interface Hood { cells: CellView[]; keys: number[]; rk: number[]; ver: number[]; gen: number }   // keys: the cells' keys (ascending); gen: World.gridGen when last found good
const REGION_SHIFT = 3;   // regions of 8 × 8 grid cells (128 tiles): a square of 7 × 7 cells lies over at most 2 × 2 of them
/* the character's own view of itself in a state (World.selfPayload); the optional fields are there only when they apply */
export interface SelfView { nid: number; x: number; y: number; sect: number; stam: number; stamMax: number; ack: number; t: number; ld: number; sc: number; sl?: number;
  hp: number; hpMax: number; ghost: boolean; armed: number; war: boolean; gh?: number; gd?: number; noto?: string; cl?: number; mana: number; manaMax: number;
  sh?: number; rd?: string; rh?: string; hid?: boolean; qs?: number; iv?: number }
export class World {
  tick = 0;
  /* health metrics (MP-03-02, server/src/metrics.ts): tick and per-system times are recorded here, the gateway and the database add theirs */
  readonly metrics = new Metrics();
  private timer: NodeJS.Timeout | null = null;
  private flushers = new Set<() => void>();
  readonly actors = new Map<string, Actor>();
  private byNid = new Map<number, Actor>();
  /* MP-05-02: weapon proc cooldowns by character id (SF.PROC.newCd): they survive a reconnect, a weapon swap and a target change,
     as offline (not a restart: the longest is 15 s). And the creatures that bleed from a weapon proc, ticked by procStep. */
  private procCds = new Map<string, any>();
  private bleeding = new Set<Creature>();
  private bleedingPc = new Set<Actor>();   // the PvP law, part 3b: characters with a weapon proc's bleed running or a Concussion's mana cap
  private venomed = new Set<Creature>();   // MP-05-06b: creatures under Inflict Poison, ticked by venomStep
  private grid = new Map<number, Set<Body>>();
  /* tick cost (200 players, 2026-12-23): the creatures and the characters of a grid cell, each in the grid set's order, gathered at the
     first look and dropped when a body comes into or leaves the cell (cellChanged). Most looks are for one kind among a cell full of
     townsfolk, piles and the rest (a creature's push apart, its look for characters, the list of creatures to step). A list is never
     changed once made, only replaced: a walk over one leaves out a body taken off the cell on the way, as a walk of the set does */
  private kinds: ({ c: Creature[]; p: Actor[] } | undefined)[] = [];   // by the cell's place on the map (cellAt); a cell off the map is gathered at every look
  private cellAt(gx: number, gy: number) { const m = this.marks || this.cellMarks(), ix = gx + MARK_PAD, iy = gy + MARK_PAD; return ix >= 0 && iy >= 0 && ix < m.cols && iy < m.rows ? iy * m.cols + ix : -1; }
  private kindsOf(gx: number, gy: number, i: number) {
    if (i >= 0) { const k = this.kinds[i]; if (k !== undefined) return k; }
    const g = this.grid.get(gy * 4096 + gx); let k = NO_KINDS;
    if (g !== undefined) { k = { c: [], p: [] }; for (const o of g) if (o.kind === 'creature') k.c.push(o as Creature); else if (o.kind === 'player') k.p.push(o as Actor); }
    if (i >= 0) this.kinds[i] = k;
    return k;
  }
  /* tick cost (200 players): activeCreatures' marks, one per grid cell of the map and a margin (MARK_PAD cells), so that a cell is
     taken once without a set lookup; gen is the call's number (a cell marked with it is taken) */
  private marks: { at: Int32Array; gen: number; cols: number; rows: number } | null = null;
  private cellMarks() {
    let m = this.marks; const w = this.terrain ? this.terrain.world : null;
    if (!m) { const cols = Math.ceil((w ? w.W : 0) / CELL) + 2 * MARK_PAD, rows = Math.ceil((w ? w.H : 0) / CELL) + 2 * MARK_PAD; m = this.marks = { at: new Int32Array(cols * rows), gen: 0, cols, rows }; this.kinds = new Array(cols * rows).fill(undefined); }
    if (++m.gen >= 0x3fffffff) { m.at.fill(0); m.gen = 1; }
    return m;
  }
  readonly populations = new Map<string, Population>();
  readonly remains = new Map<number, Remains>();
  private shots: Shot[] = [];
  private laws = new Map<string, LAWC.Law>();   // the PvP law, one per realm on the world's clock (law.ts)
  /* MP-08c: guilds, one registry per realm (server/src/world/guilds.ts), saved as the living system 'guilds' */
  private guildBooks = new Map<string, Guilds>();
  /* BW-03: the banner war, one registry per realm (server/src/world/banner.ts), saved as the living system 'banner' */
  private bannerBooks = new Map<string, Banner>();
  private bannerCds = new Map<string, number>();
  private bannerAsks = new Map<string, { side: 'oath' | 'pact'; until: number }>();   // a guildmaster who has seen who cannot follow the guild
  private heraldBooks = new Map<string, HERALD.HeraldBook>();   // SBX-7: each realm's paid adverts for its town criers (herald.ts, saved by heraldSystem)
  private boardBooks = new Map<string, any>();   // UOR-9b: each realm's notice boards (src/boards.js SF.BOARD, saved by boards.ts)
  readonly escorts = new Escorts();   // UOR-1d: the journeys characters are on (nothing of them is saved)
  readonly gmEvents: GmEvents = new GmEvents(this.gmHost());   // SBX-8: Game Master live events (nothing of them is saved)
  readonly altars: Altars = new Altars(this.altarHost());   // SBX-10: blood altars (nothing of a rite is saved)
  readonly rareSpots: RareSpots = new RareSpots(this.rareSpotHost());   // rare spawns (rarespots.ts; the waits are not saved)
  rareSpotsOn = process.env.RARE_SPOTS !== 'off';   // RARE_SPOTS=off leaves them out (a test that counts the ground)
  wildCampsOn = process.env.WILD_CAMPS === 'on';   // random camps in the wilds (wildcamps.ts): off unless asked for
  private wildCamps = new Map<string, WildCamps>();
  private campGround: CampSite[] | null = null;
  private rrng: () => number = Math.random;
  wall: () => number = () => Date.now();   // wall-clock ms: notices expire and travellers' offers turn by it (a test sets its own)
  private guildCds = new Map<string, number>();
  /* MP-08c: a founding is saved only by the living world's write (the gold with the guild row): Living sets this; without it no charter */
  guildsLive = false;
  /* MP-08c: the gateway says when a character's next write is a pair write (a trade or a theft not yet saved), which cannot carry the guilds row */
  charterBlocked: (characterId: string) => boolean = () => false;
  /* the keen hour (SK.POWER): seconds of play per character on its realm day (UTC), kept in memory only (never saved: a restart
     gives today's hour back, a small kindness); today() is the day's name, replaceable in tests */
  keen = new Map<string, { day: string; used: number }>();
  today: () => string = () => new Date().toISOString().slice(0, 10);
  private guildMade: { realmId: string; g: Guild } | null = null;   // the guild a command founded: World.command takes it back if the command throws
  private impacts: Impact[] = [];   // MP-05-06: spells on their way
  /* MP-05-03: bandages, potion cooldowns, poison and being fed, by character id (server/src/world/use.ts) */
  private uses = new Map<string, UseState>();
  private flasks: Flask[] = [];   // MP-05-03b: cinder flasks in the air
  /* the counters (Server Economy v1): keepers by nid, and which realms have theirs */
  readonly keepers = new Map<number, Keeper>();
  private keeperRealms = new Set<string>();
  /* MP-04-02h: each realm's keepers who keep a routine at their posts (server/src/world/keepers.ts) */
  readonly keeperRoutines = new Map<string, KeeperRoutines>();
  /* MP-04-02: each realm's townsfolk with a daily routine (server/src/world/townsfolk.ts), and who they are (server/data/townsfolk.json) */
  readonly folk = new Map<string, Townsfolk>();
  private folkData: TownsfolkData | null = null;
  /* MP-04-03: each realm's town watch (server/src/world/watch.ts), and when each character last cried "Guards!" */
  readonly watches = new Map<string, Watch>();
  private cries = new Map<string, number>();
  private eco: EconomyData | null = null;
  /* owner decision D-03 (MP-06-01): each realm's shop purses (server/src/world/purses.ts, docs/server/SHOP_PURSES.md) */
  readonly purses = new Map<string, Purses>();
  /* MP-04-01: each realm's living market, the shops' shelves and the towns' stores (server/src/world/market.ts, docs/server/MARKET.md) */
  readonly markets = new Map<string, Market>();
  /* MP-04-05 / MP-05-04: where the resource nodes are (server/data/resources.*), and each realm's nodes (game.js RES) */
  private res: ResourceData | null = null;
  readonly quests: QuestBook | null = null;   // MP-05-10
  private drills = new Map<string, number>();   // MP-05-10: character + drill → when its practice creatures may come again (tutTick c.next)
  readonly nodes = new Map<string, Nodes>();
  onTrade: (t: Trade) => void = () => {};
  /* a command the world tick ran itself (a gathering stroke) could not be undone: the gateway stops serving, as for a client's */
  onUndoFailed: (characterId: string, e: Error) => void = () => {};
  /* called when a character's items changed and must be saved now (the gateway writes them). ground: something passed between
     the character and the ground, so the ground is written in the same transaction (MP-02-02, rule 7) */
  onInventory: (a: Actor, ground?: boolean) => void = () => {};
  /* MP-06-02: a trade completed between a and b: both characters' items must be written in ONE transaction (the gateway links
     them until that write commits). Without a gateway each is saved on its own. */
  /* CRAFT-19a: a value change the world tick makes for a character (a crafting attempt or repair) runs through here, so the gateway
     confirms it after commit as it does a client's item command (MP-02-03): undefined = not now (the character's last change is
     still being written: try again next tick); otherwise the command's answer */
  valueTask: (characterId: string, what: string, run: () => string | null) => string | null | undefined = (_id, _what, run) => run();
  onPair: (a: Actor, b: Actor, what: 'trade' | 'steal') => void = (a, b) => { this.onInventory(a); this.onInventory(b); };   // MP-05-08b: a theft between characters is written as a trade is
  /* MP-06-02: why the two characters cannot complete a trade right now (the gateway: a write still being saved), or null */
  pairBlock: (a: Actor, b: Actor) => string | null = () => null;
  /* MP-06-02: open trades, by id and by each trader's character id */
  readonly trades = new Map<number, PlayerTrade>();
  /* MP-08h-02, player housing (housing.ts, docs/server/HOUSING.md): the houses standing in each realm by id, the housing mask and the
     houses table. Housing is on only with all three (a living world with a database): a house must be written with the deed. */
  readonly houses = new Map<string, Map<string, House>>();
  housingMask: HousingMask | null = null;
  houseStore: HouseStore | null = null;
  private tradeBy = new Map<string, PlayerTrade>();
  private tradeSeq = 0;
  private tradeCds = new Map<string, number>();
  private tradeSnubs = new Map<string, number>();   // 'target|opener' → until when the opener may not open on the target again
  /* MP-08b: parties (server/src/world/party.ts), by id and by member; standing invitations by the invited character's id */
  readonly parties = new Map<number, Party>();
  private partyBy = new Map<string, Party>();
  private invites = new Map<string, Invite>();
  private partySeq = 0;
  private partyCds = new Map<string, number>();
  /* called when remains decay with items in them: the items leave the world (a recorded sink, MP-02-02) */
  onGroundSink: (s: GroundSink) => void = () => {};
  /* MP-02-04: the economy journal (server/src/world/ledger.ts). Set by the app when a living world runs; null: nothing is recorded */
  ledger: Ledger | null = null;
  watch: SuspicionWatch | null = null;   // PL-03-06: the suspicious-activity log (gm/watch.ts): skill gains and movement intents
  private invSeq = 0;                 // counts inventoryChanged calls: did a command change anything
  private moved: ItemMove[] = [];     // the items the command being applied moved (filled by drop and take)
  private creatureOpts: CreatureOpts | null;
  private host: CreatureHost;
  private SF: any = null;
  private crng: (() => number) | SimRng = () => .5;
  private cores = new Map<string, RealmCore>();
  /* Server Living World: the abstract life of everything nobody is near, run every PULSE_TICKS (set by Living) */
  living: { pulse(dt: number): void; capture?(realmId: string, keys: string[], ctx?: SnapCtx): WorldRows | null; save?(): Promise<void> } | null = null;
  /* MP-02-03 — items in transit. An item that left a character for the ground (a drop, a death) is the character's in the
     database until that character's write commits. Until then (settling, by the character's id) it is:
       · written to the ground only in that character's own transaction (packGround's writer), never in a world save or in
         another character's write, so the ground row cannot run ahead of the dropper's items (R-04, the split-stack dupe);
       · not for anyone else to take (World.item take), so no other character's write can carry it either.
     The gateway turns tracking on (trackTransit) and clears a character's entries when a write of that character that
     snapshotted them commits (settledUpTo). mark orders the entries against snapshots. */
  readonly settling = new Map<string, { by: string; at: number }>();
  /* MP-02-06 (found by the conservation harness) — the other direction: an item TAKEN off the ground (a take, a takeall) is
     still on the ground in the database until the taker's write commits. Until then every other snapshot of the ground (a
     world save, another character's write with the ground) writes it where it lay, as if it were still there, and only the
     taker's own write leaves it out (its items carry it). Before this, such a write left it out and a crash before the
     taker's write lost it: neither with the taker nor on the ground. Cleared by settledUpTo like settling. */
  readonly taken = new Map<number, Taken>();
  private takenSeq = 0;
  /* what NPCs hold of people's things (npchold.ts, docs/server/NPC_CUSTODY.md) */
  readonly npcs = new NpcHold({ SF: () => this.SF, person: o => !!o && UUID.test(o), changed: r => this.remainsChanged(r), lying: r => this.remains.get(r.nid) === r,
    rights: r => { const o = r.owner ? this.actors.get(r.owner) : undefined; return { now: this.now, guarded: this.outlawGuarded(r.realmId, r.s.x, r.s.y), diedAt: r.at ?? -1e9, noto: r.noto, ownerGreenhand: !!o && GH.active(o.gh), killer: r.kc ?? null, killerGreenhand: !!r.kg }; },
    taking: (key, r, it) => this.tookInTransit(key, r, it, it.qty), settling: (key, items) => this.inTransit(key, items), settled: key => this.settledUpTo(key, Infinity),
    lost: (r, it) => { if (this.ledger) this.ledger.ground(r.realmId, { op: 'decay', category: 'decay', gold: 0, moves: {}, items: itemMoves([it], r.id), detail: { remains: r.id, kind: r.owner ? 'body' : 'corpse' } }); },
    log: (msg, extra) => this.onNpcRefused(msg, extra) });
  onNpcRefused: (msg: string, extra: Record<string, unknown>) => void = () => {};
  /* the ids this character has off the ground and not written yet (saveItems: none of them may be an NPC's) */
  takenSids(characterId: string) { const out: string[] = []; for (const t of this.taken.values()) if (t.by === characterId) out.push(t.item.sid); return out; }
  private trackTransit = false;
  private markSeq = 0;
  dropsBy = new Map<string, number[]>();   // MP-02-03 follow-up of MP-02-02: when each character's recent drops were made
  private nextNid = 1;
  private nextSlot = 0; private freeSlots: number[] = [];   // grid slots (Known): a body's while it is in the grid, then reused
  private cellViews = new Map<number, CellView>();   // the interest scan's snapshot of each grid cell (CellView), remade once a tick
  /* tick cost (200 players, 2026-12-18): the grid cells around one viewer's cell (the scan's square, in the scan's order, cells with
     nobody in the grid left out), by the viewer's cell. Each viewer looked up the same 49 cells in two maps every tick; now a square
     is found once and kept until a cell in it is made or emptied, and shared by every viewer standing in that cell. Whether one is
     still good is told by region versions (regions of REGION × REGION cells, gridCell counts every cell made or emptied in each):
     a square overlaps at most four regions, so a creature crossing into an empty cell costs one count, not a search of the squares */
  private hoods = new Map<number, Hood>();
  private hoodSpan = 0;
  private gridGen = 0;
  private regionVer = new Map<number, number>();
  private viewVer = 0;   // CellView.ver's counter
  /* MP-05-01b: each realm walks on its own view of the terrain (COL.view): the ground is shared, the doors are the realm's */
  private realmWorlds = new Map<string, COL.World>();
  private doorCd = new Map<string, number>();
  private gates = new Map<string, Gate[]>();   // MP-05-06b: the realm's open Rune Gates (travel.ts), live state, not saved
  private gateSeq = 0;
  private fields = new Map<string, Field[]>();   // MP-05-06b: the realm's standing magic fields (fields.ts), live state, not saved
  private fieldSeq = 0;
  /* MP-05-09b: each realm's chests by tile (server/src/world/chests.ts), the mimics that are awake, the levers thrown */
  private chestsBy = new Map<string, Map<string, ChestState>>();
  private mimics = new Map<Creature, { realm: string; key: string }>();
  private spentTreasure = 0;   // MP-05-09f: dug chests restored opened whose loot did not come back with the ground (treasureStep removes them)
  private leversOpen = new Map<string, Set<string>>();
  /* MP-05-09d: each realm's fixtures (server/src/world/fixtures.ts), each character's greed and shame per level, the called creatures that fade */
  private fixturesBy = new Map<string, FixtureState[]>();
  private fxCount = new Map<string, Record<string, number>>();
  private fxFading = new Map<Creature, { realm: string; until: number }>();
  /* MP-05-09e: the stage each summoning boss has reached and when each Tithe-priest may call again (live, not saved), each realm's flood */
  private smStage = new WeakMap<Creature, number>();
  private smNext = new WeakMap<Creature, number>();
  private floods = new Map<string, { until: number; told: Set<string> }>();
  /* MP-05-07: live pets by nid, a taming attempt under way and when each character may try again (by character id) */
  private petLive = new Map<number, Creature>();
  /* UOR-5a: the real clock the stables charge by (a week in the stable is a real week), and UOR-6d: the weather a deep-sea angler fishes in; tests set it */
  wallNow: () => number = () => Date.now();
  private stableNote: { pet: string; type: string } | null = null;
  private deedMoves: ItemMove[] | null = null;   // owner 12-19: the pet deed a stable command wrote or took   // what the last stable command moved, for its journal row
  private tames = new Map<string, { nid: number; realm: string; t1: number; x0: number; y0: number }>();
  private tameCd = new Map<string, number>();
  /* MP-05-06b: the summons of characters in the world (each also a live pet) */
  private conjured = new Set<Creature>();
  /* MP-05-07b: a Veterinary treatment under way, and when Animal Lore and Herding may be used again (by character id) */
  private vets = new Map<string, { nid: number; realm: string; t1: number; cure: boolean }>();
  private revives = new Map<string, { row: string; realm: string; t1: number; x0: number; y0: number }>();   // SBX-14: a pet's spirit being called back
  private careCd = new Map<string, { lore: number; herd: number }>();
  private bardCds = new Map<string, BardCd>();   // MP-05-08c: the bard's songs' cool-downs by character (a reconnect keeps them)
  private thiefCds = new Map<string, { snoop: number; steal: number }>();   // MP-05-08b: Snooping and Stealing cooldowns by character (a reconnect keeps them)
  private hideCds = new Map<string, { hide: number; stealth: number }>();   // MP-05-08a: Hiding and Stealth cooldowns by character (a reconnect keeps them)
  private loreCds = new Map<string, Record<string, number>>();   // MP-05-08d: the knowledge skills' and Begging's cooldowns by character (a reconnect keeps them)
  private appraisals = new Map<string, Appraisal>();   // MP-05-08d: an appraisal under way (Item Identification)
  private tracks = new Map<string, TrackState>();   // UOR-1e: each character's last Tracking list and the trail it follows (not saved)
  private boxJobs = new Map<string, BoxJob>();   // UOR-1e: a lockbox pick or a practice box disarm under way
  private begPurses = new Map<string, BegPurse>();   // MP-05-08d: what each townsperson has left to give, by realm and person (not saved)
  private devCds = new Map<string, { search: number; untrap: number }>();   // MP-05-09c: Detecting Hidden and Remove Trap cooldowns by character (a reconnect keeps them)   // realm + door → world time before which it cannot be used again (game.js d.cd)
  private sink: Sink = () => {};
  readonly viewRadius: number;
  stats = { disguises: 0, disguiseSlips: 0, contractsPosted: 0, contractsDone: 0, contractsLapsed: 0, bountiesEarned: 0, parcelsCollected: 0, houses: 0, housePasses: 0, housesFallen: 0, houseWeeksPaid: 0, houseUpkeepGold: 0, houseDebtsSettled: 0, housePrepaid: 0, housesPlaced: 0, housesRefused: 0, housesDemolished: 0, housesTransferred: 0, houseDoors: 0, houseEjects: 0, houseEdits: 0, houseStores: 0, houseItemsLoaded: 0, houseItemsSkipped: 0, errors: 0, lastTickAt: 0, ticks: 0, overruns: 0, lastStepMs: 0, maxStepMs: 0, totalStepMs: 0, inputsApplied: 0, inputsDropped: 0, stairs: 0, doors: 0, doorsRefused: 0, travels: 0, gatesOpened: 0, gateSteps: 0, voyages: 0, fieldsRaised: 0, fieldsDispelled: 0, inputsLate: 0, actors: 0, creatures: 0, creaturesActive: 0, creatureMs: 0, townsfolk: 0, guards: 0, guardKills: 0, entersDeferred: 0,
    groundUnsaved: 0, groundDecayed: 0, groundDecayedItems: 0, groundDecayedGold: 0, commandsUndone: 0, undoFailed: 0, strokes: 0, nodesRefilled: 0, crafts: 0, repairs: 0, picks: 0, searches: 0, creaturesFound: 0, creaturesUnveiled: 0, veils: 0, unveiled: 0, hideTries: 0, loreUses: 0, begged: 0, meditations: 0, hidden: 0, revealed: 0, peopleFound: 0, trapsFound: 0, trapsDisarmed: 0, chestsOpened: 0, mapsDropped: 0, mapsDecoded: 0, treasuresDug: 0, wrecks: 0, serpents: 0, trapsSprung: 0, mimicsWoken: 0, levers: 0, fixturesUsed: 0, fixturesBack: 0, fixturesWoke: 0, summoned: 0, floods: 0, floodBurns: 0, tamed: 0, petsDied: 0, petPvp: 0, petsFed: 0, petsWild: 0, vetTreated: 0, lores: 0, herded: 0, conjured: 0, banished: 0, conjuredFaded: 0, drillsRisen: 0, drillsGone: 0, carved: 0, kindling: 0, firesLit: 0, campsMade: 0, campsCleared: 0, creatureBites: 0, creatureKills: 0, tradesOpened: 0, tradesDone: 0, songs: 0, calmed: 0, enticed: 0, provoked: 0, snoops: 0, snoopsFailed: 0, steals: 0, stolen: 0, stolenFromPeople: 0, thievesCaught: 0, tracks: 0, locksTurned: 0, boxesDisarmed: 0, partiesFormed: 0, partyJoins: 0, partyLawDrops: 0, guildsFounded: 0, guildJoins: 0, guildsEnded: 0, guildWars: 0, guildWarsEnded: 0, petsStabled: 0, petsClaimed: 0, petsBought: 0, packMoves: 0, packsDropped: 0, shipsSunk: 0, shipsCarryFail: 0, wearied: 0, wearyEnded: 0, bannerKills: 0, bannerKillsVoid: 0, standardSteals: 0, standardMoves: 0, townsTaken: 0, vendorsPlaced: 0, vendorSales: 0, vendorWages: 0, vendorsQuit: 0, vendorsDismissed: 0, petsTraded: 0, housesTraded: 0, mountsRidden: 0, ridersThrown: 0, petsBonded: 0, petsGhosted: 0, petsRevived: 0, discorded: 0, petsGrew: 0 };

  constructor(public terrain: Terrain | null, opts: { viewRadius?: number; creatures?: CreatureOpts | null; combat?: CombatOpts | null; economy?: EconomyData | null; resources?: ResourceData | null; townsfolk?: TownsfolkData | null } = {}) {
    this.viewRadius = opts.viewRadius || P.VIEW_RADIUS; this.creatureOpts = opts.creatures || null;
    this.metrics.gauge('world', () => this.sizes());   // soak diagnostics: what the world holds, per sample
    if (opts.economy && opts.combat) this.eco = opts.economy;
    if (opts.resources && opts.combat) this.res = opts.resources;
    if (opts.townsfolk && opts.creatures) this.folkData = opts.townsfolk;
    this.quests = this.res && opts.economy ? questBook(this.res.quests) : null;   // MP-05-10: the optional quests (their givers are counter keepers)
    /* MP-05-09g: Wyrmhold's blood channels slow a wader (shared/movement.js); set on the ground before any realm view is made, so
       every realm shares them, and sent in the welcome (wades) so the client's prediction slows on the same steps */
    if (terrain && this.res) COL.setWades(terrain.world, this.res.wades);
    if (opts.combat && opts.creatures) { this.SF = opts.combat.SF; this.crng = opts.creatures.sim.stream(opts.combat.seed ?? 2026, 'combat'); const rr = opts.creatures.sim.stream(opts.combat.seed ?? 2026, 'rarespots'); this.rrng = () => rr(); }
    if (this.SF && this.SF.SK) { this.SF.SK.locate = locateCh; this.SF.SK.powerOf = keenCh; this.SF.SK.onSquare = squareCh; }   // 8x8 gain squares (SK.MACRO): where a player's gains count; the keen hour (SK.POWER)
    if (this.SF && this.SF.SK.addInscription) this.SF.SK.addInscription();   // MP-05-05: the Inscription recipes, as the game adds them once the spellbook is loaded
    const each = (realmId: string, x: number, y: number, r: number, fn: (b: Body) => void) => {
      const r2 = r * r, x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);   // only the cells the circle touches (MP-04-04b: a creature's push-apart looked at nine)
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const g = this.grid.get(gy * 4096 + gx); if (!g) continue;
        for (const o of g) if (o.realmId === realmId && (o.s.x - x) ** 2 + (o.s.y - y) ** 2 <= r2) fn(o);
      }
    };
    const eachOf = (creatures: boolean, realmId: string, x: number, y: number, r: number, fn: (b: any) => void) => {   // each, for one kind of body (kindsOf)
      const r2 = r * r, x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const key = gy * 4096 + gx, k = this.kindsOf(gx, gy, this.cellAt(gx, gy)), l: (Creature | Actor)[] = creatures ? k.c : k.p;
        for (let i = 0; i < l.length; i++) { const o = l[i], s = o.s, dx = s.x - x, dy = s.y - y; if (dx * dx + dy * dy <= r2 && o.realmId === realmId && o.cell === key) fn(o); }
      }
    };
    this.host = {
      nextNid: () => this.nextNid++,
      rareHue: (type, d, rng) => RH.roll(this.SF, type, d, rng),   // owner 12-19: a respawn's rare coat
      quality: (type, d, rng) => (this.SF && this.SF.SK.qualEligible(type, d) ? this.SF.SK.qualRoll(rng) : null),   // owner 12-19: SK.PET_QUALITY (a world without the game's rules raises ungraded animals)
      qualityOk: (type, q) => !!this.SF && this.SF.SK.qualOk(q) && this.SF.SK.qualEligible(type, this.creatureOpts!.data.species[type]),
      petMaxHp: (type, q, gr) => this.SF ? this.SF.SK.petMaxHp(this.creatureOpts!.data.species[type], q, gr) : this.creatureOpts!.data.species[type].hp + ((gr && gr.h) || 0),
      place: c => this.place(c),
      unplace: c => this.unplace(c),
      playersNear: (realm, x, y, r, fn) => eachOf(false, realm, x, y, r, fn),
      greenhand: p => this.isGreenhand(p), greenhandNote: (c, p) => this.greenhandNote(c, p),   // the Greenhand standing (shared/greenhand.js)
      playerByNid: nid => { const a = this.byNid.get(nid); if (a && a.kind === 'player') return a; const pc = this.petLive.get(nid); return pc && !pc.dead ? pc as unknown as PlayerView : null; },   // MP-05-07: a creature a pet struck goes for the pet
      creaturesNear: (realm, x, y, r, fn) => eachOf(true, realm, x, y, r, fn),
      bodiesNear: (realm, x, y, r, fn) => each(realm, x, y, r, fn as (b: Body) => void),   // 2026-12-14: crowd steering (townsfolk.ts crowdDir)
      activeCreatures: (realm, r, fn) => {   // every creature in a grid cell within r of one of the realm's characters, once
        /* tick cost (200 players): characters standing in the same grid cell add the same square of cells, so a cell already
           walked from is skipped (the same cells in the same order: the creatures step in the same order as before) */
        const span = Math.ceil(r / CELL), list: Creature[] = [], from = new Set<number>(), mark = this.cellMarks(), M = mark.at, gen = mark.gen, cols = mark.cols, rows = mark.rows, extra = new Set<number>();
        for (const a of this.actors.values()) { if (a.realmId !== realm) continue; const cx = Math.floor(a.s.x / CELL), cy = Math.floor(a.s.y / CELL), ck = cy * 4096 + cx; if (from.has(ck)) continue; from.add(ck);
          for (let gy = cy - span; gy <= cy + span; gy++) for (let gx = cx - span; gx <= cx + span; gx++) {   // each cell once, in the order first reached (a mark per cell of the map; a cell off the map in a set)
            const k = gy * 4096 + gx, ix = gx + MARK_PAD, iy = gy + MARK_PAD;
            if (ix >= 0 && iy >= 0 && ix < cols && iy < rows) { const i = iy * cols + ix; if (M[i] !== gen) { M[i] = gen; const l = this.kindsOf(gx, gy, i).c; for (let j = 0; j < l.length; j++) if (l[j].realmId === realm) list.push(l[j]); } }
            else if (!extra.has(k)) { extra.add(k); for (const c of this.kindsOf(gx, gy, -1).c) if (c.realmId === realm) list.push(c); }
          } }
        for (const c of list) fn(c);
      },
      actorId: (realm, prefix) => this.coreOf(realm).ids.seq(prefix),
      claimId: (realm, id) => this.coreOf(realm).ids.claim(id),
      releaseId: (realm, id) => this.coreOf(realm).ids.release(id),
      creatureStrikes: (c, nid, dmg, magic) => { const pc = this.petLive.get(nid); if (pc) this.creatureHitsPet(c, pc, dmg); else this.creatureHits(c, nid, dmg, magic); },
      petOwner: c => { const a = c.pet && this.actors.get(c.pet.owner); return a && a.realmId === c.realmId && !a.ghost ? a : null; },
      petStrikes: (c, t) => this.petHits(c, t),
      petGuardFoes: (c, o) => this.petGuardFoes(c, o),   // controls C14: guard
      petFoe: (c, nid) => this.petFoe(c, nid), petStrikesFoe: (c, nid) => this.petStrikesFoe(c, nid), petHurt: (c, dmg, from) => this.petHurt(c, dmg, from), unbound: c => this.event(c.realmId, c.s.x, c.s.y, { k: 'unbind', t: c.nid }),   // the PvP law, part 3c
      conjuredPick: c => this.conjuredPick(c),
      conjuredVictim: (c, nid) => this.conjuredVictim(c, nid),
      conjuredStrikes: (c, nid, how) => this.conjuredHits(c, nid, how),
      event: (realm, x, y, payload) => this.event(realm, x, y, payload),
      /* MP-04-04a (ecology.js ecoCampCleared): the camp's last member fell; those within view of the camp hear it fall silent */
      campCleared: (realm, cp) => { this.stats.campsCleared++; this.event(realm, cp.x, cp.y, { k: 'camp', ph: 'cleared', camp: cp.id, name: cp.name, clears: cp.clears }); },
      /* MP-04-04b: creatures against creatures (ecology.js): a blow stepped near someone, a death in a fight settled far away, and the
         rules such a fight uses (the species' accuracy against defence, armour from its T2A numbers: pets.ts beastBlow) */
      creatureBites: (c, t) => this.creatureBites(c, t),
      creatureSlain: (c, by) => { this.event(c.realmId, c.s.x, c.s.y, { k: 'death', t: c.nid, by: by ? by.nid : 0, name: c.d.n }); this.creatureRemains(c.realmId, c.type, c.d, c.s.x, c.s.y, c.s.sect, by ? by.d.n : 'the wild', !!c.practice, undefined, c.bag); },
      blowRules: () => { const SF = this.SF; return SF ? { hit: (a: number, d: number) => SF.hitChance(a, d), mit: (v: number, D: any, rng: () => number) => SF.mitigate(v, { parry: 0, braced: false, shieldAR: 0, armorAR: monT2A(D).ar, player: false, mace: false }, rng).final } : null as any; },
      /* MP-04-01c: the merchant and his guard as quarry, a creature's blow at them, the raiders of Brigand's Rest */
      folkView: (realm, nid) => { const f = this.creatureFolk(realm, nid); return f ? { nid, s: f.fr.f.s, speed: f.fr.f.speed, ghost: false } : null; },
      creatureHitsFolk: (c, nid) => this.creatureHitsFolk(c, nid),
      raidIdle: c => { const R = this.raidsOf(c.realmId); return !!R && R.idle(c); },
      creatureGone: (c, died) => { const R = this.raids.get(c.realmId); if (R) R.gone(c, died); } };
    /* 2026-12-17 (AI audit, AI-04): navigation telemetry in /api/metrics: the townsfolk's search queue (walkers waiting, the oldest
       wait, the longest without nodes now and at worst, waits of recent searches p50/p95/p99/max in seconds, the budget's use), and
       walkers stuck now; summed or maxed over the realms */
    this.metrics.gauge('nav', () => {
      const o: Record<string, number> = { pending: 0, walking: 0, stuckNow: 0, queueAgeMax: 0, starveMax: 0, starvePeak: 0, waitP50: 0, waitP95: 0, waitP99: 0, waitMax: 0, searches: 0, cached: 0, gaveUp: 0, jumps: 0, nodes: 0, fullTicks: 0, timeTicks: 0 };
      const sum = ['pending', 'walking', 'stuckNow', 'searches', 'cached', 'gaveUp', 'jumps', 'nodes', 'fullTicks', 'timeTicks'];
      for (const f of this.folk.values()) { const s = f.stats as unknown as Record<string, number>; for (const k in o) o[k] = sum.includes(k) ? o[k] + (s[k] || 0) : Math.max(o[k], s[k] || 0); }
      /* stages 1, 2, 5, 6: route plans, plans that found no way and windows without ground gained, summed over the realms (creatures:
         walks home, pets, trips; guards: pursuits and posts; round: escorts, Hale, adventurers, with the nodes their budget spent) */
      const sumOf = (rows: Iterable<Record<string, number>>, keys: string[]) => { const r: Record<string, number> = {}; for (const k of keys) r[k] = 0; for (const x of rows) for (const k of keys) r[k] += x[k] || 0; return r; };
      const creatures = sumOf([...this.populations.values()].map(p => p.stats as unknown as Record<string, number>), ['retPlans', 'retNoPath', 'retStalls', 'stuckHomes', 'petPlans', 'petNoPath', 'petStalls']);
      const guards = sumOf([...this.watches.values()].map(w => w.stats as unknown as Record<string, number>), ['routes', 'noRoute', 'deferred', 'stalls']);
      const round = sumOf([...this.rounds.values()].map(r => r.ctx.B.stats as unknown as Record<string, number>), ['plans', 'noPath', 'stalls', 'nodes']);
      return { folk: o, creatures, guards, round };
    });
  }

  start() { if (this.timer) return; let next = Date.now() + P.TICK_MS; const loop = () => { const t0 = performance.now(), late = Math.max(0, Date.now() - next); try { this.step(); } catch (e) { this.fault('tick', e); } const dt = performance.now() - t0; this.metrics.tick(dt, late); this.stats.lastStepMs = dt; this.stats.totalStepMs += dt; if (dt > this.stats.maxStepMs) this.stats.maxStepMs = dt; if (dt > P.TICK_MS) this.stats.overruns++; next += P.TICK_MS; const wait = Math.max(0, next - Date.now()); if (wait === 0) next = Date.now(); this.timer = setTimeout(loop, wait); }; this.timer = setTimeout(loop, P.TICK_MS); }
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
  /* v0.81 (Server Stability v1): one system that throws must not stop the world. Before, an exception in step() left the loop
     without its next setTimeout: the world froze for everyone until a restart. Now the failing part is skipped for this tick, the
     error is counted (stats.errors, /api/ready) and logged (the first 20, then one in a hundred), and the tick goes on. */
  onError: (where: string, e: Error) => void = (where, e) => console.error('world ' + where + ' failed:', e && e.stack || e);
  guard(where: string, fn: () => void, undo?: () => void) { const t0 = performance.now(); try { fn(); } catch (e) { this.fault(where, e); if (undo) try { undo(); } catch { /* */ } } this.metrics.system(where, performance.now() - t0); }
  /* tick cost (200 players, 2026-12-18): a system run once for every character is timed once for the whole pass, not once per
     character (two clock reads and a closure each: 800 a tick at 200 players for move, fight, magic and interest). Each character
     still runs in its own try, in the same order: a fault is counted, the character's undo runs, and the others go on, as guard. */
  guardEach(where: string, fn: (a: Actor) => void, undo?: (a: Actor) => void) {
    const t0 = performance.now();
    for (const a of this.actors.values()) { try { fn(a); } catch (e) { this.fault(where, e); if (undo) try { undo(a); } catch { /* */ } } }
    this.metrics.system(where, performance.now() - t0);
  }
  private fault(where: string, e: unknown) { const n = ++this.stats.errors; if (n <= 20 || n % 100 === 0) { try { this.onError(where, e as Error); } catch { /* the logger itself */ } } }
  onFlush(f: () => void) { this.flushers.add(f); return () => this.flushers.delete(f); }
  setSink(s: Sink) { this.sink = s; }
  /* no gameplay command other than movement has a server handler yet */
  submit(_cmd: { kind: string; characterId: string; payload: Record<string, unknown> }): boolean { return false; }

  /* a body came into or left a grid cell: the cell's snapshot takes a new version (Known.sVer) */
  private cellChanged(key: number) { const gy = Math.floor((key + 2048) / 4096), i = this.cellAt(key - gy * 4096, gy); if (i >= 0) this.kinds[i] = undefined; const cv = this.cellViews.get(key); if (cv) { cv.ver = ++this.viewVer; cv.memOk = false; cv.mem.length = 0; } }
  /* a grid cell was made or emptied: its region's version moves on, so the viewers' squares (hoods) over that region are found again
     at their next look. A cell key is gy * 4096 + gx (cellOf), gx well inside ±2048. gridGen: any cell made or emptied anywhere (a hood
     found good since none was needs no region check) */
  private gridCell(key: number) {
    this.gridGen++;
    const gy = Math.floor((key + 2048) / 4096), gx = key - gy * 4096, rk = (gy >> REGION_SHIFT) * 4096 + (gx >> REGION_SHIFT);
    this.regionVer.set(rk, (this.regionVer.get(rk) || 0) + 1);
  }
  private cellOf(x: number, y: number) { return Math.floor(y / CELL) * 4096 + Math.floor(x / CELL); }
  private place(a: Body) {
    const c = this.cellOf(a.s.x, a.s.y); if (c === a.cell) return;
    this.cellChanged(a.cell); this.cellChanged(c);
    const old = this.grid.get(a.cell); if (old) { old.delete(a); if (!old.size) { this.grid.delete(a.cell); this.cellViews.delete(a.cell); this.gridCell(a.cell); } }
    let g = this.grid.get(c); if (!g) { this.grid.set(c, g = new Set()); this.gridCell(c); } g.add(a); a.cell = c;
    if (a.slot < 0) a.slot = this.freeSlots.length ? this.freeSlots.pop()! : this.nextSlot++;
  }
  /* take a body out of the grid; everyone who could see it is told at once (a creature that sinks, a character that leaves) */
  private unplace(b: Body) {
    this.cellChanged(b.cell);
    const g = this.grid.get(b.cell); if (g) { g.delete(b); if (!g.size) { this.grid.delete(b.cell); this.cellViews.delete(b.cell); this.gridCell(b.cell); } } b.cell = -1;
    for (const v of this.actors.values()) if (v.known.delete(b) && v.viewing) this.sink(v, 'actor.leave', { nid: b.nid });
    if (b.slot >= 0) { this.freeSlots.push(b.slot); b.slot = -1; }
  }
  /* the creatures of a realm, made (and filled from the spawners) when its first character enters */
  population(realmId: string, fill = true): Population | null {
    if (!this.creatureOpts || !this.terrain) return null;
    let p = this.populations.get(realmId);
    if (!p) { const o = this.creatureOpts; p = new Population(realmId, Object.assign({}, this.terrain, { world: this.worldOf(realmId) }), o.data, o.sim, o.clock, this.host, o.seed, o.busyRespawn); this.populations.set(realmId, p); if (fill) p.fill(); this.stats.creatures = this.creatureCount(); }
    return p;
  }
  /* Server Living World: a realm is made when the server boots, not by its first character. fill false leaves the population
     empty for a restore from game.world_state (server/src/world/living.ts). */
  openRealm(realmId: string, fill = true) { const p = this.population(realmId, fill); this.placeKeepers(realmId); this.placeFolk(realmId); this.placeKeeperRoutines(realmId); this.placeWatch(realmId); return p; }
  /* the realm's actor id counter (rule 8): made on first use, or put back from the realm's saved 'core' row before any id is issued */
  coreOf(realmId: string): RealmCore {
    let c = this.cores.get(realmId);
    if (!c) { if (!this.creatureOpts) throw new Error('no world rules: actor ids need SIM'); c = { ids: this.creatureOpts.sim.newIds() }; this.cores.set(realmId, c); }
    return c;
  }
  restoreCore(realmId: string, saved: { ids: { next: number } }) {
    const had = this.cores.get(realmId); if (had && had.ids.size) throw new Error('core row: ids were already issued in ' + realmId);
    if (!this.creatureOpts) throw new Error('no world rules: actor ids need SIM');
    this.cores.set(realmId, { ids: this.creatureOpts.sim.newIds({ next: saved.ids.next }) });
  }
  /* the combat and loot dice (rule 9): their state is saved so a restart never replays the same rolls */
  dice(): number | null { return 'state' in this.crng ? this.crng.state() : null; }
  setDice(state: number) { if ('setState' in this.crng) this.crng.setState(state); }
  creatureCount() { let n = 0; for (const p of this.populations.values()) n += p.creatures.size; return n; }
  /* the time of day everyone shares (null without creatures) */
  clockInfo() { const c = this.creatureOpts && this.creatureOpts.clock; return c ? { hour: Math.round(c.hour() * 1000) / 1000, dayMinutes: c.dayMinutes, period: c.period() } : null; }

  /* the realm's walkable world: the shared terrain with the realm's own door state (MP-05-01b) */
  get wades(): number[][] { return this.terrain && this.terrain.world.wade || []; }
  worldOf(realmId: string): COL.World {
    let w = this.realmWorlds.get(realmId); if (!w) { w = COL.view(this.terrain!.world); this.realmWorlds.set(realmId, w); }
    return w;
  }
  /* where a character enters: its saved position if it can stand there, else its town's spawn, else Saltmarsh Quay */
  resolvePosition(pos: any, town: string, realmId?: string): { x: number; y: number; sect: number } {
    const t = this.terrain!, w = realmId ? this.worldOf(realmId) : t.world; const sect = Number.isInteger(pos && pos.sect) ? pos.sect : 0;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) { const p = COL.nearestStand(w, pos.x, pos.y, 12); if (p) return { x: p.x, y: p.y, sect }; }
    const sp = t.spawns[town] || t.spawns.quay; const p = COL.nearestStand(w, sp.x, sp.y, 12) || t.spawns.quay;
    return { x: p.x, y: p.y, sect };
  }

  /* add(…) a character to the world (or return it if already there: a reconnect or a takeover) */
  add(o: { characterId: string; accountId: string; realmId: string; info: ActorInfo; position: any; stam: number; ctx: MV.MoveCtx; ch?: any; hp?: number; mana?: number; ghost?: boolean; bound?: string | null; pets?: unknown; greenhand?: unknown; law?: unknown; guide?: boolean }): { actor: Actor; resumed: boolean } {
    const had = this.actors.get(o.characterId);
    if (had) {
      // a reconnect or a takeover is a new connection, and every connection numbers its movement intents from 0 (SF-QA-016):
      // the old numbering is forgotten, or a reloaded page (which starts again at 0) would have every step dropped as late
      had.viewing = true; had.known = new Known(); had.inputs = []; had.lastSeq = -1; had.acked = -1; had.credit = 0;
      // the look others see is the live one: the saved rows the hello read can be older than what the character wears (SF-QA-019)
      had.info = had.ch ? Object.assign({}, o.info, { equip: wornOf(had.ch) }) : Object.assign({}, o.info, { equip: had.info.equip });
      return { actor: had, resumed: true };
    }
    const ab = this.shipAt(o.realmId, o.position, o.ch);   // UOR-6: saved on a deck: back aboard her, or on the nearest land if she is gone
    const p = ab ? ab.at : this.resolvePosition(this.landedPosition(o.realmId, o.position), o.info.town, o.realmId);
    const a: Actor = { kind: 'player', nid: this.nextNid++, characterId: o.characterId, accountId: o.accountId, realmId: o.realmId, info: o.info,
      s: { x: p.x, y: p.y, sect: p.sect, stam: Math.min(o.stam, o.ctx.stamMax), lastDrain: -99, t: 0, sc: undefined, sl: undefined }, ctx: o.ctx, speed: 0, changed: true,
      inputs: [], lastSeq: -1, credit: 0, acked: -1, viewing: true, known: new Known(), cell: -1, slot: -1, dirty: false, lastSentSelf: null,
      gh: GH.clean(o.greenhand), ghArmed: null, guide: !!o.guide, ch: this.SF && o.ch ? o.ch : null, hp: 0, mana: o.mana ?? 0, ghost: !!o.ghost, ghostAt: this.now, bound: o.bound ?? null, sw: { t: -1e9, ready: true }, armed: 0, war: false, lastCombat: -99, movedAt: -99, invDirty: false, mg: newCasting(),
      /* 2026-12-23 (tick cost at 200 players): every field set later on some characters is here from the start, undefined as before, so
         that all characters share one object shape (as creatures do: Population.born): added one by one, in whatever order each
         player's hour went, they gave characters many shapes, and every system read them the slow way. A new
         optional field of Actor goes here too (tests/server/unit/tick-shapes.test.ts) */
      hidden: undefined, gmHidden: undefined, veil: undefined, noto: undefined, ship: undefined, rootUntil: undefined, pinUntil: undefined, keen: undefined, task: undefined, craft: undefined, pick: undefined, coat: undefined, hiding: undefined, stealing: undefined,
      wfx: undefined, ccr: undefined, wRef: undefined, quiet: undefined, houseIn: undefined, ghNoted: undefined, hotbar: undefined, locks: undefined, peaceAt: undefined, houseAway: undefined, houseAwayAt: undefined, ignores: undefined, pets: undefined, stabled: undefined,
      spiritUntil: undefined, snooped: undefined, law: undefined, harm: undefined, report: undefined, bwLog: undefined, bwAddr: undefined };
    if (a.ch) { stamp(this.SF, allItems(a.ch)); CH_AT.set(a.ch, { a, w: this }); }
    if (a.ch) { const mx = this.SF.maxHp(a.ch); a.hp = Math.min(mx, Math.max(a.ghost ? 0 : 1, o.hp ?? mx)); if (a.ghost) { a.hp = 0; a.ctx = Object.assign({}, a.ctx, { ghost: true }); } a.mana = Math.max(0, Math.min(this.SF.maxMana(a.ch), Number.isFinite(a.mana) ? a.mana : 0)); }
    if (ab) a.ship = ab.r.nid;
    this.actors.set(o.characterId, a); this.byNid.set(a.nid, a); this.place(a); this.stats.actors = this.actors.size;
    { const l = a.info.name.toLowerCase(); for (const o2 of this.actors.values()) if (o2 !== a && o2.realmId === a.realmId && this.SF && this.SF.DISGUISE && this.SF.DISGUISE.worn(o2.mg) && (o2.mg as Guise).disguise!.name.toLowerCase() === l) this.kitSlip(o2, 'off'); }   // SBX-6: a real character's name is never worn by another (review M1)
    if (this.terrain) { this.houseArrive(a); this.houseSeeThings(a); }   // MP-08h-03 (review H1): nobody enters the world inside a house that is not theirs; MP-08h-04: what it holds, if inside
    this.population(o.realmId);   // the realm's creatures, filled out of this first character's sight
    this.placeKeepers(o.realmId);   // the realm's bankers and shopkeepers at their posts
    this.placeFolk(o.realmId);   // MP-04-02: and its townsfolk, where the clock says
    this.placeKeeperRoutines(o.realmId);   // MP-04-02h: the keepers' own routines at their posts
    this.placeWatch(o.realmId);   // MP-04-03: and its guards at their posts
    if (a.ch && this.creatureOpts && o.pets !== undefined) this.petsIn(a, o.pets);   // MP-05-07: the character's pets come back beside it
    if (a.ch && a.ch.mount) { const g = a.ctx.ghost; a.ctx = Object.assign(MV.ctxFor(this.SF, a.ch), { ghost: g }); }   // UOR-5c: back in the saddle: the rider's pace
    this.lawOf(o.realmId).adopt(o.characterId, this.now, cleanLaw(o.law)); a.noto = this.notoOf(a);   // the PvP law: its flag and murder counts, aged only by time in the world
    this.guard('banner', () => this.bannerEnter(a));   // BW-03: a member of a guild that swore while it was away is checked now
    this.guard('banner', () => this.swornFade(a));   // BW-08: sworn gear whose 21 days are over is ordinary again
    if (a.ch && BN.wearyUntilOf(a.ch)) this.wearyPc.add(a.characterId);   // BW-04: still war-weary (or its time ran out while away: bannerStep gives the skills back)
    this.guard('escort', () => this.escortResume(a));   // UOR-1d: the traveller they were escorting is waiting
    if (this.housingOn) { this.guard('houseDebt', () => this.houseDebtIn(a)); this.guard('houseWarn', () => this.houseWarnIn(a)); }   // MP-08h-05: the weeks paid while away leave the bank now; a house in trouble says so
    return { actor: a, resumed: false };
  }
  /* reannounce(): forget what this character's client was shown, so the next tick sends every actor in view again (resync) */
  reannounce(characterId: string) { const a = this.actors.get(characterId); if (a) { a.known = new Known(); a.lastSentSelf = null; } }
  /* detach(): the connection dropped — the character stays where it is (reconnect grace), stops moving and receives nothing */
  detach(characterId: string) { this.tradeLeft(characterId, 'lost the connection'); const a = this.actors.get(characterId); if (a) { a.viewing = false; a.inputs = []; a.known = new Known(); a.task = null; a.craft = null; a.pick = null; a.coat = null; a.hiding = null; a.stealing = null; this.tames.delete(characterId); this.vets.delete(characterId); this.revives.delete(characterId); } }   // QA-019: and calling a spirit back
  /* remove(): the character leaves the world; everyone who could see it is told at the next tick */
  remove(characterId: string): Actor | null {
    const a = this.actors.get(characterId); if (!a) return null;
    this.tradeLeft(characterId, 'left');   // MP-06-02: an open trade ends, nothing moves
    this.partyGone(characterId);   // MP-08b: a party is not saved: leaving the world leaves it
    this.contractTaken.delete(characterId);   // SBX-4: taken hunts are not saved: leaving the world drops them
    this.guildGone(a);   // MP-08c: its standing invitations lapse (membership is saved with the realm)
    this.guard('banner', () => this.stdLeft(a));   // BW-06: leaving the world gives a carried standard back
    { const BB = this.bannerBooks.get(a.realmId); if (BB) BB.entered.delete(characterId); } this.bannerCds.delete('s|' + characterId);
    this.bannerNews.delete(characterId); this.bannerAsks.delete(characterId); this.bannerCds.delete(characterId); this.bannerCds.delete('v|' + characterId);   // BW-03
    this.petsOut(a);   // MP-05-07: its pets leave with it (their rows are written with the character)
    this.escortPark(a);   // UOR-1d: a journey waits ten minutes for its character to come back (a lost signal, a restart)
    { const L = this.lawOf(a.realmId); a.law = L.actorState(characterId, this.now); L.forget(characterId); }   // the PvP law: kept as seconds until it comes back
    this.actors.delete(characterId); this.byNid.delete(a.nid); this.tames.delete(characterId); this.vets.delete(characterId); this.revives.delete(characterId); this.careCd.delete(characterId);   // QA-019: a spirit's calling ends with its caller
    this.unplace(a);
    this.stats.actors = this.actors.size;
    return a;
  }
  /* input(): queue movement intents for a character. Older and repeated sequence numbers are ignored; the queue is bounded. */
  input(characterId: string, inputs: Input[]): number {
    const a = this.actors.get(characterId); if (!a || !a.viewing) return 0;
    if (this.watch) this.watch.note('input_flood', characterId, inputs.length, { accountId: a.accountId, characterId });   // PL-03-06: more intents than ticks
    let n = 0; const last = a.inputs.length ? a.inputs[a.inputs.length - 1].s : a.lastSeq;
    let hi = last;
    for (const i of inputs) { if (i.s <= hi) { this.stats.inputsLate++; continue; } hi = i.s; a.inputs.push(i); n++; }
    while (a.inputs.length > P.INPUT_QUEUE) { a.inputs.shift(); this.stats.inputsDropped++; }
    return n;
  }
  setCtx(characterId: string, ctx: MV.MoveCtx) { const a = this.actors.get(characterId); if (a) { a.ctx = ctx; a.s.stam = Math.min(a.s.stam, ctx.stamMax); } }
  /* the public face of an actor for actor.enter */
  enterPayload(b: Body) { return b.kind === 'creature' ? this.creaturePayload(b) : b.kind === 'remains' ? this.remainsPayload(b) : b.kind === 'npc' ? this.keeperPayload(b) : b.kind === 'folk' ? ((b as Folk).d.id.startsWith('esc:') || (b as Folk).d.id.startsWith('gmh:') || (b as Folk).d.id.startsWith('wcf:') ? escortPayload(b as Folk) : this.folk.get(b.realmId)!.payload(b as Folk)) : b.kind === 'guard' ? ((b as Guard).bs ? guardPayload(b as Guard) : this.watches.get(b.realmId)!.payload(b as Guard)) : this.playerPayload(b); }
  keeperPayload(k: Keeper) { const v = k.post.kind === 'vendor' ? this.vendorOfKeeper(k) : null; return { kind: 'npc', nid: k.nid, x: r3(k.s.x), y: r3(k.s.y), sect: 0, role: k.post.role, name: k.post.name, counter: k.post.kind, town: k.post.town, ...(v && v.quit ? { quit: true } : {}) }; }   // UOR-4a: a player vendor that quit
  remainsPayload(r: Remains) { return { kind: 'remains', ...(r.fig ? { fig: r.fig } : {}), nid: r.nid, x: r3(r.s.x), y: r3(r.s.y), sect: r.s.sect, name: r.name, mon: r.mon, pile: r.pile, owner: r.owner, ownerName: r.ownerName, left: Math.max(0, Math.round(r.expires - this.now)), full: r.cont.items.length > 0, ...(this.groundOne(r) ? { one: this.groundOne(r) } : {}), ...(r.chest ? { chest: true } : {}), ...(r.carved ? { carved: true } : {}), ...(r.ship ? { ship: shipView(r.ship, this.now) } : {}) }; }   // MP-03-03: never the items; UOR-6: a ship's face
  /* ground items (src/rules.js SF.GROUND): a pile that holds one thing shows everyone in view what it is, [item id, qty] (the old
     game's items lay in plain sight); a heap of several stays a heap whose contents only those who open it see (MP-03-03) */
  groundOne(r: Remains): [string, number] | null { if (!r.pile || r.ship) return null; const it = this.SF.GROUND.one(r.cont.items); return it ? [it.id, it.qty | 0] : null; }
  creaturePayload(c: Creature) { const pt = c.pet, sm = c.summon; return { kind: 'creature', nid: c.nid, type: c.type, name: c.practice ? c.practice.name : RH.name(c.hue, c.d.n), ...(c.hue ? { hue: c.hue } : {}), x: r3(c.s.x), y: r3(c.s.y), sect: c.s.sect, speed: r3(c.speed), hp: c.hp, max: c.max, ...(pt ? { owner: pt.owner, ownerName: pt.ownerName, order: pt.order, loyal: pt.loyal } : {}), ...(sm ? { summon: sm.sid, wild: sm.wild || undefined, ttl: Math.max(0, Math.round(sm.until - this.now)) } : {}), ...(c.shout ? { say: this.populations.get(c.realmId)?.shoutOf(c) } : {}) }; }   // MP-05-07: a pet says whose; MP-05-06b: a summon which spell; MP-04-04c: an ambusher's shout as it comes out
  playerPayload(a: Actor) { return { kind: 'player', nid: a.nid, characterId: a.characterId, name: shownName(a.mg as Guise, a.info.name), form: (a.mg as Guise).form ? (a.mg as Guise).form!.type : undefined, body: a.info.body, appearance: shownLook(a.mg as Guise, a.info.appearance), title: a.info.title, town: a.info.town, equip: a.info.equip, x: r3(a.s.x), y: r3(a.s.y), sect: a.s.sect ?? 0, speed: r3(a.speed), ghost: a.ghost, ...(GH.active(a.gh) ? { gh: true } : {}), ...(notoShort(a.noto || 'innocent') ? { noto: notoShort(a.noto || 'innocent') } : {}), ...(a.ch && a.ch.mount ? { rd: a.ch.mount, ...this.rideHue(a) } : {}), ...this.guildTag(a) }; }   // UOR-5c: rd, the kind it rides   // MP-08c: g, ga   // gh: a Greenhand's green name; noto: 'c' grey or 'm' red (absent: blue)
  /* what a character is told of itself in every state. tick cost (200 players, 2026-12-18): built field by field (it is built for every
     viewer every tick) instead of from spread pieces; the same fields in the same order, so the same object and the same text
     (tests/server/unit/crowd.test.ts) */
  selfPayload(a: Actor): SelfView {
    const s = a.s, o: SelfView = { nid: a.nid, x: s.x, y: s.y, sect: s.sect ?? 0, stam: s.stam, stamMax: a.ctx.stamMax, ack: a.acked, t: s.t, ld: s.lastDrain, sc: s.sc ?? 0 } as SelfView;
    if (s.sl && s.sl > (s.t || 0)) o.sl = s.sl;   // sl: a Hamstring's end on the movement clock (the PvP law, part 3b)
    o.hp = Math.ceil(a.hp); o.hpMax = a.ch ? this.SF.maxHp(a.ch) : 0; o.ghost = a.ghost; o.armed = a.armed; o.war = a.war;
    if (GH.active(a.gh)) o.gh = Math.ceil(GH.left(a.gh) / 60);   // gh: the Greenhand's minutes left
    if (a.guide) o.gd = 1;   // gd: a guide (UOR-9c)
    if (a.noto && a.noto !== 'innocent') { o.noto = notoShort(a.noto); if (a.noto === 'criminal') o.cl = Math.ceil(this.lawOf(a.realmId).flagLeft(a.characterId, this.now)); }   // your notoriety, and a criminal's seconds left
    o.mana = Math.floor(a.mana); o.manaMax = a.ch ? this.SF.maxMana(a.ch) : 0;   // MP-05-06: mana is the server's
    if (a.ship) o.sh = a.ship;
    if (a.ch && a.ch.mount) { o.rd = a.ch.mount; const rh = this.rideHue(a).rh; if (rh) o.rh = rh; }   // rh: a rare-coated mount's coat
    if (a.hidden) { o.hid = true; o.qs = a.quiet ? Math.max(0, a.quiet.left) : 0; if (a.veil) o.iv = veilLeft(a.veil, this.now); }   // MP-05-08a: hid, and qs the quiet steps left; MP-05-06b: iv, the veil's seconds left
    return o;
  }

  step() {
    this.tick++; this.stats.ticks++; this.stats.lastTickAt = Date.now();
    const t = this.terrain;
    if (t) {
      // 1. movement
      const zero = { x: 0, y: 0, want: 0, sprint: false };
      this.guardEach('move', a => {
        const tw = this.walkWorld(a);   // UOR-6: aboard a ship, her deck is the only ground
        a.credit = Math.min(MAX_CREDIT, a.credit + 1);
        const x0 = a.s.x, y0 = a.s.y, s0 = a.s.sect; let moved = 0, steps = 0, stair = false, sprint = false;
        while (a.inputs.length && a.credit >= 1) {
          const i = a.inputs.shift()!; a.credit -= 1; steps++;
          const held = !!(a.rootUntil && a.rootUntil > this.now);   // MP-05-02: a Paralyzing Blow holds the character where it stands; its intents are spent as standing still
          const r = MV.step(tw, a.s, held ? zero : { x: i.x, y: i.y, want: i.w, sprint: !!i.r }, a.ctx, COL);
          if (i.r && i.w > 0 && r.moved > 0) sprint = true;   // MP-05-08a: game.js playerMove, a sprint reveals
          moved += r.moved; a.lastSeq = i.s; a.acked = i.s; this.stats.inputsApplied++; if (r.stair) { stair = true; this.tookStair(a, r.stair); }
        }
        if (!steps) { const r = MV.step(tw, a.s, zero, a.ctx, COL); if (r.stair) { stair = true; this.tookStair(a, r.stair); } }   // standing still: stamina recovers (and a stair under you still takes you)
        a.speed = stair ? 0 : moved / (P.TICK_MS / 1000);
        a.changed = a.s.x !== x0 || a.s.y !== y0 || a.s.sect !== s0 || (a.speed === 0) !== (moved === 0);
        if (moved || stair) { a.dirty = true; a.movedAt = this.now; this.place(a); if (tw.hin && tw.hin.size) this.houseWalk(a, tw); }   // MP-08h-03: a banned character never stays inside; an owner's visit
        if (a.veil && (moved > 0 || stair)) this.endVeil(a, VEIL_LINES.ends);   // MP-05-06b: magic.js magicTick, moving ends the veil (a skill-hidden character stays hidden and walks on its quiet steps)
        if (moved > 0 && (a.mg as Meditation).med) this.endMeditate(a, MED_LINES.moved);   // MP-05-06b: game.js onPlayerMoved
        if (a.hidden && !a.gmHidden && moved > 0) { const why = sprint ? REVEAL.sprint : walkQuiet(this.SF, a.quiet || (a.quiet = { left: 0, acc: 0, used: false }), moved); if (why) this.reveal(a, why); }   // MP-05-08a: game.js onPlayerMoved
      }, a => { a.inputs = []; });   // a character whose step failed drops its queued intents rather than failing on them every tick
      // 1a. characters fight; arrows in flight land; remains decay
      if (this.SF) { this.guardEach('fight', a => this.fightStep(a)); this.guardEach('magic', a => this.magicStep(a), a => { a.mg.prep = null; a.mg.held = null; }); if (this.impacts.length) this.guard('spells', () => this.impactsStep(), () => { this.impacts = this.impacts.filter(i => i.at > this.now); }); this.guard('shots', () => this.shotsStep(), () => { this.shots = this.shots.filter(sh => sh.at > this.now); }); if (this.bleeding.size) this.guard('procs', () => this.procStep(), () => this.bleeding.clear()); if (this.bleedingPc.size) this.guard('procsPc', () => this.procStepPc(), () => { for (const v of this.bleedingPc) { if (v.wfx) v.wfx.bleed = []; if (v.ch) delete v.ch.manaMul; } this.bleedingPc.clear(); }); if (this.venomed.size) this.guard('venom', () => this.venomStep(), () => { for (const c of this.venomed) c.poison = undefined; this.venomed.clear(); }); if (this.flasks.length) this.guard('flasks', () => this.flaskStep(), () => { this.flasks = this.flasks.filter(f => f.at > this.now); }); if (this.fields.size) this.guard('fields', () => this.fieldStep(), () => { for (const r of this.fields.keys()) COL.setFields(this.worldOf(r), []); this.fields.clear(); }); if (this.tick % 20 === 0) this.guard('decay', () => this.decayStep()); }
      if (this.SF && this.tick % KEEN_TICKS === 0) this.guard('keen', () => this.keenStep(KEEN_TICKS * P.TICK_MS / 1000));   // the keen hour (SK.POWER)
      // 1a'. gathering strokes finish (MP-05-04); nodes whose refill time came are new again (every 5 s)
      if (this.res && this.SF) { for (const a of this.actors.values()) if (a.task) this.guard('gather', () => this.gatherStep(a), () => { a.task = null; }); if (this.tick % PULSE_TICKS === 0) this.guard('nodes', () => this.refillStep()); if (this.fires.size && this.tick % 4 === 0) this.guard('camps', () => this.campStep()); }
      // 1a''. crafting attempts and repairs finish (MP-05-05)
      if (this.craftOn) for (const a of this.actors.values()) if (a.craft) this.guard('craft', () => this.craftStep(a), () => { a.craft = null; });
      // 1a'''. chest locks picked, woken mimics' chests come back (MP-05-09b)
      if (this.chestsOn) { for (const a of this.actors.values()) if (a.pick) this.guard('chests', () => this.pickStep(a), () => { a.pick = null; }); if (this.mimics.size && this.tick % 20 === 0) this.guard('mimics', () => this.mimicStep()); if (this.spentTreasure && this.tick % 20 === 0) this.guard('treasure', () => this.treasureStep()); }
      // 1a'''. used dungeon fixtures come back out of sight, a bowl's daemon is pulled back (MP-05-09d)
      if (this.fixturesOn && this.tick % 20 === 0 && (this.fixturesBy.size || this.fxFading.size)) this.guard('fixtures', () => this.fixtureStep());
      // 1a'''. bosses and Tithe-priests call their summons, the Archdaemon's flood burns (MP-05-09e)
      if (this.summonsOn && this.tick % 20 === 10) this.guard('summons', () => this.summonStep());
      // 1a''. the summons of characters fade (MP-05-06b)
      if (this.conjuredLive && this.tick % 20 === 5) this.guard('conjured', () => this.conjuredStep());
      // 1a'''. practice creatures rise beside a character on an optional quest's drill and go when it ends (MP-05-10)
      if (this.quests && this.populations.size && this.tick % 20 === 5) this.guard('drills', () => this.drillStep());
      // 1a'''. poison applied to a blade or food finishes (MP-05-02c)
      if (this.SF) for (const a of this.actors.values()) if (a.coat) this.guard('coat', () => this.coatStep(a), () => { a.coat = null; });
      // 1a'''. hiding attempts finish (MP-05-08a)
      if (this.SF) for (const a of this.actors.values()) if (a.hiding) this.guard('hide', () => this.hideStep(a), () => { a.hiding = null; });
      // 1a'''. appraisals finish (MP-05-08d)
      if (this.appraisals.size) for (const a of this.actors.values()) if (this.appraisals.has(a.characterId)) this.guard('appraise', () => this.appraiseStep(a), () => { this.appraisals.delete(a.characterId); });
      // 1a'''. lockbox picks and practice box disarms finish, trails are followed once a second (UOR-1e)
      if (this.boxJobs.size) for (const a of this.actors.values()) if (this.boxJobs.has(a.characterId)) this.guard('locks', () => this.boxStep(a), () => { this.boxJobs.delete(a.characterId); });
      if (this.tracks.size && this.tick % TRACK.pulseTicks === 11) for (const a of this.actors.values()) if (this.tracks.get(a.characterId)?.trail) this.guard('tracking', () => this.trackStep(a), () => { const t = this.tracks.get(a.characterId); if (t) t.trail = null; });
      // 1a'''. steals land (MP-05-08b)
      if (this.SF) for (const a of this.actors.values()) if (a.stealing) this.guard('steal', () => this.stealStep(a), () => { a.stealing = null; });
      // 1a'''. open trades end when the traders part, and after a long while without a change (MP-06-02)
      if (this.trades.size && this.tick % 10 === 3) this.guard('trades', () => this.tradeStep());
      // 1a'''. party members see each other's health and place; invitations lapse (MP-08b)
      if ((this.parties.size || this.invites.size) && this.tick % PARTY.statusEvery === 7) this.guard('parties', () => this.partyStep());
      // 1a'''. guild invitations and war or alliance offers lapse (MP-08c)
      if (this.guildBooks.size && this.tick % 100 === 11) this.guard('guilds', () => this.guildStep());
      // 1a'''. banner war: resign windows that are over (BW-03)
      if ((this.bannerBooks.size || this.wearyPc.size) && this.tick % 100 === 37) this.guard('banner', () => this.bannerStep());
      // 1a'''. Game Master events: heralds with a repeating line say it again (SBX-8)
      if (this.gmEvents.events.size && this.tick % 20 === 13) this.guard('gmevents', () => this.gmEvents.step());
      if (this.populations.size && this.tick % 20 === 17) this.guard('altars', () => this.altars.step());   // SBX-10: the blood altars' rites, once a second
      if (this.rareSpotsOn && this.SF && this.terrain && this.populations.size && this.tick % (20 * 10) === 151) this.guard('rarespots', () => this.rareSpots.step());   // rare spawns, every SF.RARES.SPAWN.every s
      if (this.wildCampsOn && this.populations.size && this.tick % 20 === 9) for (const r of this.populations.keys()) this.guard('wildcamps', () => this.wildCampsOf(r).step());   // random camps, once a second; every realm, a brand-new one too (its first save is not waited for)
      // 1a'''. escort travellers follow their characters; once a second the journeys are looked at (UOR-1d)
      if (this.escorts.journeys.size) this.guard('escort', () => this.escortStep());
      // 1a'''. taming attempts finish (MP-05-07)
      if (this.tames.size) for (const a of this.actors.values()) if (this.tames.has(a.characterId)) this.guard('tame', () => this.tameStep(a), () => { this.tames.delete(a.characterId); });
      // 1a'''. pet treatments finish, pets grow hungry (MP-05-07b)
      if (this.vets.size) for (const a of this.actors.values()) if (this.vets.has(a.characterId)) this.guard('vet', () => this.vetStep(a), () => { this.vets.delete(a.characterId); });
      if (this.petLive.size && this.tick % 20 === 15) this.guard('loyalty', () => this.loyaltyStep());
      if (this.revives.size) for (const a of this.actors.values()) if (this.revives.has(a.characterId)) this.guard('revive', () => this.reviveStep(a), () => { this.revives.delete(a.characterId); });   // SBX-14
      // 1b. creatures
      if (this.populations.size) { const c0 = performance.now(); let act = 0; for (const p of this.populations.values()) { this.guard('creatures', () => p.step()); act += p.stats.active; } this.stats.creaturesActive = act; this.stats.creatures = this.creatureCount(); this.stats.creatureMs += performance.now() - c0; }
      // 1b'. townsfolk walk their day (MP-04-02)
      if (this.folk.size) for (const f of this.folk.values()) this.guard('townsfolk', () => f.step(MV.STEP));
      // 1b'. the keepers' routines at their posts (MP-04-02h)
      if (this.keeperRoutines.size) for (const r of this.keeperRoutines.values()) this.guard('keepers', () => r.step(MV.STEP));
      // 1b'. MP-04-01c: raids on the merchant (once a second inside)
      if (this.raids.size) for (const R of this.raids.values()) this.guard('raids', () => R.tick());
      if (this.aftermathOn && this.tick % 20 === 13) for (const A of this.aftermaths.values()) this.guard('aftermath', () => A.step());   // what a robbery left on the road, once a second
      // 1b''. the town watch goes for greys and reds in its towns (MP-04-03)
      if (this.watches.size && this.SF) for (const w of this.watches.values()) this.guard('watch', () => w.step(MV.STEP));
      if (this.bannerBooks.size && this.SF && this.tick % 2 === 0) this.guard('banner-traps', () => this.trapsStep());   // BW-08b: the sides' traps
      if (this.bannerGuards.size && this.SF) for (const g of this.bannerGuards.values()) this.guard('banner', () => { g.w.step(MV.STEP); for (const gd of g.w.list) if (!gd.foe && gd.hp! < gd.max!) gd.hp = Math.min(gd.max!, gd.hp! + BN.CFG.guardRegen * MV.STEP); });   // BW-07: the sides' hired guards (healing when not fighting)
      // 1b'''. player ships sail and carry everyone aboard by their own delta, after everyone's own steps (UOR-6 step 2)
      if (this.ships.size || this.carriedNow.length) this.guard('ships', () => this.shipStep(), () => { for (const r of this.ships.values()) { const sh = r.ship!; sh.cmd = null; delete sh.left; } });
      // 1c. the world pulse: the abstract life of everything nobody is near (each system guarded by Living)
      if (this.tick % GH_TICKS === 0) for (const a of this.actors.values()) if (a.viewing && GH.active(a.gh)) this.guard('greenhand', () => this.greenhandTick(a));   // a second of play for each Greenhand in the world
      if (this.SF && this.tick % 10 === 7) this.guard('law', () => this.lawStep());
      if (this.houseDoorsOpen && this.tick % 10 === 4) this.guard('housedoors', () => this.houseDoorStep());   // MP-08h-03: opened house doors swing shut   // the PvP law: notoriety changes are told, records pruned
      if (this.living && this.tick % PULSE_TICKS === 0) { const l = this.living; this.guard('pulse', () => l.pulse(PULSE_TICKS * MV.STEP)); }
      // 2. interest management and state
      const R = this.viewRadius, R2 = R * R, L2 = (R + LEAVE_MARGIN) ** 2, span = Math.ceil((R + LEAVE_MARGIN) / CELL), LS2 = Math.min(R + STILL_MARGIN, span * CELL) ** 2;
      this.guardEach('interest', v => {
        if (!v.viewing) return;
        /* SF-QA-021 (tick cost): one array read per body in range (Known.has) and no per-viewer set. The scan counts the known
           bodies still within the leave radius; only when that count falls short of everything known are the known bodies walked
           to find who left. A body leaves when it is beyond the leave radius or in another realm; one taken out of the grid was
           dropped at once (unplace). */
        const vx = v.s.x, vy = v.s.y, realm = v.realmId, known = v.known;
        const cx = Math.floor(vx / CELL), cy = Math.floor(vy / CELL); const moves: number[][] = []; let kept = 0;
        const fresh: [number, Body, number][] = [];   // in view but not yet announced to this viewer (distance², body, its place in its cell)
        const vslot = v.slot, at = known.slots, atN = at.length; const gone: Body[] = [], goneRank: number[] = [];   // known bodies the scan found beyond the leave radius or in another realm
        const mt: string[] = [];   // the move rows as text (MOVES_TEXT)
        const hd = this.hood(cx, cy, span), hood = hd.cells;
        if (known.sHood !== hd) known.rehood(hd, hd.keys);
        const sVer = known.sVer, sCnt = known.sCnt;
        for (let h = 0; h < hood.length; h++) {
          const cv = hood[h]; if (cv.tick !== this.tick) this.fillView(cv);
          const n = cv.n; if (!n) continue;
          const ex = cv.x0 > vx ? cv.x0 - vx : vx > cv.x1 ? vx - cv.x1 : 0, ey = cv.y0 > vy ? cv.y0 - vy : vy > cv.y1 ? vy - cv.y1 : 0;
          if (ex * ex + ey * ey > (cv.ns ? LS2 : L2)) continue;   // every body of the cell is beyond the leave radius (a still one's, STILL_MARGIN)
          const xs = cv.x, ys = cv.y, slots = cv.slot, nids = cv.nid, realms = cv.realm;
          /* tick cost (200 players): a cell whose bodies are all in the viewer's realm and whose box lies wholly within the view radius
             needs no realm or radius test per body (each body's distance is at most the box's farthest corner's): only known or new */
          const fx = vx - cv.x0 > cv.x1 - vx ? vx - cv.x0 : cv.x1 - vx, fy = vy - cv.y0 > cv.y1 - vy ? vy - cv.y0 : cv.y1 - vy;
          const far2 = fx * fx + fy * fy;
          /* tick cost (2026-12-18): a cell whose every body this viewer already knew at the cell's present version (Known.sVer): they are
             all still known and in view, so only its movers are read, in the cell's order, as the loops below would. A known body
             stays until it is past the leave radius, so (2026-12-23) that is the radius the cell's box has to lie in, not the view's */
          if (sVer[h] === cv.ver && cv.realm1 === realm && far2 <= L2) {
            kept += sCnt[h]; const mv = cv.mv;
            for (let j = 0, m = cv.nmv; j < m; j++) { const i = mv[j]; if (slots[i] === vslot) continue; let row = cv.row[i]; if (row === undefined) { row = cv.row[i] = this.moveRow(cv, i); cv.text[i] = rowText(row); } moves.push(row); mt.push(cv.text[i]); }
            continue;
          }
          if (cv.realm1 === realm && far2 <= R2) {
            const f0 = fresh.length; let ck = cv.ns ? this.scanStatic(known, cv, h, vx, vy, realm, R2, LS2, fresh, gone, goneRank) : 0, cf = fresh.length - f0;
            for (let i = cv.ns; i < n; i++) {
              const sl = slots[i]; if (sl === vslot) continue;
              if (sl < atN && at[sl] === nids[i]) { ck++; if (cv.moved[i]) { let row = cv.row[i]; if (row === undefined) { row = cv.row[i] = this.moveRow(cv, i); cv.text[i] = rowText(row); } moves.push(row); mt.push(cv.text[i]); } }
              else { const dx = xs[i] - vx, dy = ys[i] - vy; fresh.push([dx * dx + dy * dy, cv.body[i], cv.rank[i]]); cf++; }
            }
            kept += ck; if (cf > 1 && cv.ns) inCellOrder(fresh, f0, gone, goneRank, gone.length);
            if (!cf) { sVer[h] = cv.ver; sCnt[h] = ck; }
            continue;
          }
          const f0 = fresh.length, g0 = gone.length, k0 = kept; let self1 = 0; if (cv.ns) kept += this.scanStatic(known, cv, h, vx, vy, realm, R2, LS2, fresh, gone, goneRank);
          for (let i = cv.ns; i < n; i++) {
            const sl = slots[i]; if (sl === vslot) { self1 = 1; continue; }   // the viewer itself (a slot is one body's while it is in the grid, never below 0, so known is at[sl] === nid); hidden bodies are not in the view (MP-05-08a, MP-04-04c)
            if (realms[i] !== realm) { if (sl < atN && at[sl] === nids[i]) { gone.push(cv.body[i]); goneRank.push(cv.rank[i]); } continue; }
            const dx = xs[i] - vx, dy = ys[i] - vy, d2 = dx * dx + dy * dy;
            if (d2 > L2) { if (sl < atN && at[sl] === nids[i]) { gone.push(cv.body[i]); goneRank.push(cv.rank[i]); } continue; }   // beyond the leave radius: neither stays nor enters (a known one leaves)
            if (sl < atN && at[sl] === nids[i]) { kept++; if (cv.moved[i]) { let row = cv.row[i]; if (row === undefined) { row = cv.row[i] = this.moveRow(cv, i); cv.text[i] = rowText(row); } moves.push(row); mt.push(cv.text[i]); } }
            else if (d2 <= R2) fresh.push([d2, cv.body[i], cv.rank[i]]);
          }
          if (cv.ns) inCellOrder(fresh, f0, gone, goneRank, g0);
          if (kept - k0 === n - self1) { sVer[h] = cv.ver; sCnt[h] = kept - k0; }   // every body of the cell is known (and stays)
        }
        /* tick cost: when the bodies kept and the known ones the scan saw go are every known body, those are exactly the ones that
           leave (a known body is in the grid: unplace forgets it everywhere); otherwise (one hidden since, one in a skipped cell or
           beyond the scanned square) the known bodies are walked as before */
        if (kept < known.size && kept + gone.length === known.size) for (const o of gone) { known.delete(o); this.sink(v, 'actor.leave', { nid: o.nid }); }
        else if (kept < known.size) for (const o of known.bodies.values()) if (o.realmId !== realm || o.cell < 0 || ((o.kind === 'player' || o.kind === 'creature') && o.hidden) || (o.s.x - vx) ** 2 + (o.s.y - vy) ** 2 > (stillBody(o) ? LS2 : L2)) { known.delete(o); this.sink(v, 'actor.leave', { nid: o.nid }); }
        // SF-QA-021: newcomers are announced nearest first, ENTER_PER_TICK at a time; the others wait for the next tick
        if (fresh.length > ENTER_PER_TICK) { fresh.sort((p, q) => p[0] - q[0]); fresh.length = ENTER_PER_TICK; this.stats.entersDeferred++; }
        for (const [, o] of fresh) { known.add(o); this.sink(v, 'actor.enter', this.enterPayload(o)); }
        const self = this.selfPayload(v);
        const changed = selfChanged(v, self);   // always: it records what is sent
        if (moves.length || changed || this.tick % SELF_KEEPALIVE_TICKS === 0) { MOVES_TEXT.moves = moves; MOVES_TEXT.text = mt; try { this.sink(v, 'state', { tick: this.tick, you: self, moves }); } finally { MOVES_TEXT.moves = null; MOVES_TEXT.text = null; } }
      });
    }
    // 3. send (timed as 'send': each connection's messages of the tick in one socket write; at 200 players this is a large share of
    //    the tick outside the world's systems, so /api/metrics and the soak report show it)
    const f0 = performance.now();
    for (const f of this.flushers) try { f(); } catch (e) { console.error('flush failed', (e as Error).message); }
    if (this.flushers.size) this.metrics.system('send', performance.now() - f0);
  }

  /* the grid cells of the scan's square around cell (cx, cy), in the scan's order (row by row, west to east), as their snapshots
     (CellView, each made fresh at its first look in a tick: the scan calls fillView): kept in hoods until a cell of the square is made
     or emptied (gridCell), and shared by every viewer standing in that cell */
  private hood(cx: number, cy: number, span: number): Hood {
    if (span !== this.hoodSpan) { this.hoods.clear(); this.hoodSpan = span; }
    const hk = cy * 4096 + cx, rv = this.regionVer; let h = this.hoods.get(hk);
    if (h !== undefined) {
      if (h.gen === this.gridGen) return h;
      const rk = h.rk, ver = h.ver; let ok = true;
      for (let i = 0; i < rk.length; i++) if ((rv.get(rk[i]) || 0) !== ver[i]) { ok = false; break; }
      if (ok) { h.gen = this.gridGen; return h; }
    }
    const cells: CellView[] = [], keys: number[] = [];
    for (let gy = cy - span; gy <= cy + span; gy++) for (let gx = cx - span; gx <= cx + span; gx++) {
      const key = gy * 4096 + gx, g = this.grid.get(key); if (g) { cells.push(this.cellView(key, g)); keys.push(key); }
    }
    const rk: number[] = [], ver: number[] = [];
    for (let ry = (cy - span) >> REGION_SHIFT; ry <= (cy + span) >> REGION_SHIFT; ry++) for (let rx = (cx - span) >> REGION_SHIFT; rx <= (cx + span) >> REGION_SHIFT; rx++) { const k = ry * 4096 + rx; rk.push(k); ver.push(rv.get(k) || 0); }
    h = { cells, keys, rk, ver, gen: this.gridGen }; this.hoods.set(hk, h); return h;
  }
  /* the interest scan's snapshot of one grid cell (CellView), kept while the cell is in the grid; fillView remakes it at its first look in a tick, then it is shared */
  private cellView(key: number, g: Set<Body>): CellView {
    let cv = this.cellViews.get(key);
    if (!cv) this.cellViews.set(key, cv = { g, key, ver: ++this.viewVer, mv: [], nmv: 0, tick: -1, n: 0, body: [], slot: [], nid: [], x: [], y: [], realm: [], moved: [], row: [], text: [], mem: [], memNid: [], memSlot: [], memHk: [], memOk: false, x0: 0, x1: 0, y0: 0, y1: 0, realm1: null,
      ns: 0, sver: ++this.viewVer, snid: [], sslot: [], rank: [], memRank: [], laid: false, sx0: Infinity, sx1: -Infinity, sy0: Infinity, sy1: -Infinity, srealm1: null, smixed: false });
    return cv;
  }
  private fillView(cv: CellView) {
    const g = cv.g; cv.tick = this.tick;
    let same = true, nmv = 0; const mv = cv.mv, nids = cv.nid, slots = cv.slot;   // same: the same bodies in view, in the same grid slots, as the last snapshot
    const mem = cv.mem, memNid = cv.memNid, memSlot = cv.memSlot, memHk = cv.memHk;
    /* tick cost (2026-12-23): the same bodies at the same places as at the last fill (most cells, most ticks): only where they stand
       and who moved is read and written; one found hidden, and the whole snapshot is made again below. A row is only ever made for a
       mover, so the last movers' rows are the ones to clear */
    if (cv.laid && cv.memOk) {
      const xs = cv.x, ys = cv.y, mvd = cv.moved, row = cv.row; let x0 = cv.sx0, x1 = cv.sx1, y0 = cv.sy0, y1 = cv.sy1, k = cv.ns; const m = mem.length;
      for (let j = 0; j < cv.nmv; j++) row[mv[j]] = undefined;
      for (; k < m; k++) {
        const o = mem[k], hk = memHk[k]; let x: number, y: number, moved: boolean;
        if (hk === 1) { const c = o as Creature; if (c.hidden) break; const p = c.s; x = p.x; y = p.y; moved = !!c.changed; }
        else if (hk === 2) { const c = o as Actor; if (c.hidden) break; const p = c.s; x = p.x; y = p.y; moved = !!c.changed; }
        else { const p = o.s; x = p.x; y = p.y; moved = !!o.changed; }
        xs[k] = x; ys[k] = y; mvd[k] = moved; if (moved) mv[nmv++] = k;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x !== x || y !== y) { x0 = y0 = -Infinity; x1 = y1 = Infinity; }
      }
      if (k === m) { cv.nmv = nmv; cv.x0 = x0; cv.x1 = x1; cv.y0 = y0; cv.y1 = y1; return; }
      nmv = 0;
    }
    if (!cv.memOk) {
      /* still bodies first (ground piles at 200 players, 2026-12-19): they are written into the snapshot here, once, and the scan
         settles them per viewer by distance (scanStatic) */
      let m = 0, j = 0; const memRank = cv.memRank;   // memRank: the body's place in the grid set, the order the scan reports in (scanCell)
      for (const o of g) { if (stillBody(o)) { mem[m] = o; memNid[m] = o.nid; memSlot[m] = o.slot; memHk[m] = 0; memRank[m] = j; m++; } j++; }
      const ns = m; j = 0;
      for (const o of g) { if (!stillBody(o)) { mem[m] = o; memNid[m] = o.nid; memSlot[m] = o.slot; memHk[m] = o.kind === 'creature' ? 1 : o.kind === 'player' ? 2 : 0; memRank[m] = j; m++; } j++; }
      mem.length = memNid.length = memSlot.length = memHk.length = memRank.length = m; cv.memOk = true;
      let sameS = ns === cv.ns; for (let k = 0; sameS && k < ns; k++) if (cv.snid[k] !== memNid[k] || cv.sslot[k] !== memSlot[k]) sameS = false;
      if (!sameS) {
        same = false; cv.sver = ++this.viewVer; cv.ns = ns; cv.snid.length = cv.sslot.length = ns;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, realm1: string | null = null, mixed = false;
        for (let k = 0; k < ns; k++) {
          const o = mem[k], x = o.s.x, y = o.s.y, rl = o.realmId;
          cv.snid[k] = memNid[k]; cv.sslot[k] = memSlot[k]; cv.rank[k] = cv.memRank[k];
          cv.body[k] = o; slots[k] = memSlot[k]; nids[k] = memNid[k]; cv.x[k] = x; cv.y[k] = y; cv.realm[k] = rl; cv.moved[k] = false; cv.row[k] = undefined;
          if (realm1 === null && !mixed) realm1 = rl; else if (realm1 !== rl) { realm1 = null; mixed = true; }
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x !== x || y !== y) { x0 = y0 = -Infinity; x1 = y1 = Infinity; }
        }
        cv.sx0 = x0; cv.sx1 = x1; cv.sy0 = y0; cv.sy1 = y1; cv.srealm1 = realm1; cv.smixed = mixed;
      } else for (let k = 0; k < ns; k++) cv.rank[k] = cv.memRank[k];   // the same still bodies, maybe at other places among the rest

    }
    const ns = cv.ns; let n = ns, x0 = cv.sx0, x1 = cv.sx1, y0 = cv.sy0, y1 = cv.sy1, realm1 = cv.srealm1, mixed = cv.smixed;
    for (let k = ns, m = mem.length; k < m; k++) {
      /* tick cost (2026-12-23): creatures and characters are each read at a place of their own in the code: at one place for every kind
         of body the engine looks each field up the slow way */
      const o = mem[k], hk = memHk[k]; let x: number, y: number, moved: boolean, rl: string;
      if (hk === 1) { const c = o as Creature; if (c.hidden) continue; const p = c.s; x = p.x; y = p.y; moved = !!c.changed; rl = c.realmId; }   // MP-04-04c: a hidden creature is shown to nobody
      else if (hk === 2) { const c = o as Actor; if (c.hidden) continue; const p = c.s; x = p.x; y = p.y; moved = !!c.changed; rl = c.realmId; }   // MP-05-08a: nor a hidden character
      else { const p = o.s; x = p.x; y = p.y; moved = !!o.changed; rl = o.realmId; }
      const nid = memNid[k], sl = memSlot[k];
      if (same && (n >= cv.n || nids[n] !== nid || slots[n] !== sl)) same = false;
      if (moved) mv[nmv++] = n;
      cv.body[n] = o; slots[n] = sl; nids[n] = nid; cv.x[n] = x; cv.y[n] = y; cv.realm[n] = rl; cv.moved[n] = moved; cv.row[n] = undefined; cv.rank[n] = cv.memRank[k]; n++;
      if (realm1 === null && !mixed) realm1 = rl; else if (realm1 !== rl) { realm1 = null; mixed = true; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x !== x || y !== y) { x0 = y0 = -Infinity; x1 = y1 = Infinity; }   // a position that is not a number: never skip its cell (each viewer decides as before)
    }
    if (!same || n !== cv.n) cv.ver = ++this.viewVer;
    cv.laid = n === mem.length; cv.n = n; cv.nmv = nmv; cv.x0 = x0; cv.x1 = x1; cv.y0 = y0; cv.y1 = y1; cv.realm1 = realm1;
    if (cv.body.length > n) { cv.body.length = n; cv.row.length = n; cv.text.length = n; }   // no hold on bodies that left the cell
  }
  /* ground piles at 200 players (2026-12-19): a cell's still bodies for one viewer. Since #758 a pile lies an hour, so a busy square
     holds hundreds; every viewer near them read each one every tick (a cell's version moves whenever anyone walks in or out of it).
     Their place never changes, so what was decided for them stands until the set changes (sver) or the viewer has moved as far as
     the nearest of them was from its edge (a known one from the leave radius, an unknown one from the view radius): the same
     enters and leaves, the same tick, as reading them all. A record is kept only when none of them was to show or drop. Returns how
     many are known and stay; fresh and gone get the rest, as the scan's own loop would. */
  private scanStatic(known: Known, cv: CellView, h: number, vx: number, vy: number, realm: string, R2: number, L2: number, fresh: [number, Body, number][], gone: Body[], goneRank: number[]): number {
    const qv = known.qVer;
    if (qv[h] === cv.sver && known.qr[h] === realm) { const dx = vx - known.qx[h], dy = vy - known.qy[h]; if (dx * dx + dy * dy < known.qs2[h]) return known.qCnt[h]; }
    const at = known.slots, atN = at.length, xs = cv.x, ys = cv.y, slots = cv.slot, nids = cv.nid, realms = cv.realm, ns = cv.ns;
    const R = Math.sqrt(R2), L = Math.sqrt(L2), f0 = fresh.length, g0 = gone.length; let kept = 0, slack = Infinity;
    for (let i = 0; i < ns; i++) {
      const sl = slots[i], kn = sl < atN && at[sl] === nids[i];
      if (realms[i] !== realm) { if (kn) { gone.push(cv.body[i]); goneRank.push(cv.rank[i]); } continue; }
      const dx = xs[i] - vx, dy = ys[i] - vy, d2 = dx * dx + dy * dy;
      if (kn) { if (d2 > L2) { gone.push(cv.body[i]); goneRank.push(cv.rank[i]); } else { kept++; const m = L - Math.sqrt(d2); if (m < slack) slack = m; } }
      else if (d2 <= R2) fresh.push([d2, cv.body[i], cv.rank[i]]);
      else { const m = Math.sqrt(d2) - R; if (m < slack) slack = m; }
      if (d2 !== d2) slack = 0;   // a position that is not a number: decided afresh every tick
    }
    if (fresh.length === f0 && gone.length === g0) { qv[h] = cv.sver; known.qr[h] = realm; known.qx[h] = vx; known.qy[h] = vy; known.qs2[h] = slack * slack; known.qCnt[h] = kept; }
    else qv[h] = -1;
    return kept;
  }
  /* SF-QA-021 (tick cost): the [nid, x, y, sect, speed] row of a body that moved this tick. A crowd puts the same body in every
     nearby viewer's state, so the row is made once a tick and the same array is shared; the gateway writes each shared row as
     text once (gateway.ts, encodeState), not once per viewer. Rows are never changed after they are made. A body is in one grid cell,
     whose snapshot keeps its row for the tick (CellView.row: the scan asks for it only there), so no other store is needed (tick cost,
     2026-12-18: a map of this tick's rows was a second, slower copy of the same) */
  private moveRow(cv: CellView, i: number): number[] {
    const o = cv.body[i]; let sect: number, sp: number;
    if (o.kind === 'creature') { sect = o.s.sect ?? 0; sp = o.speed; } else { sect = o.s.sect ?? 0; sp = o.speed; }   // creatures, most of the movers, are read at a place of their own (fillView)
    return [cv.nid[i], r3(cv.x[i]), r3(cv.y[i]), sect, r3(sp)];
  }
  /* soak diagnostics (GET /api/metrics `world`): the size of every collection the world holds, and the counts that live a level down
     (creatures, ground items, the road's passers-by, aggression records), so a long run shows whatever keeps growing. Read once a
     sample, never in the tick; an object that is not a Map, Set or array is skipped */
  sizes(): Record<string, number> {
    const o: Record<string, number> = {};
    const add = (obj: any, pre: string) => { if (!obj) return; for (const k of Object.keys(obj)) { const v = obj[k]; const n = v instanceof Map || v instanceof Set ? v.size : Array.isArray(v) ? v.length : -1; if (n > 0) o[pre + k] = (o[pre + k] || 0) + n; } };
    add(this, '');
    for (const p of this.populations.values()) add(p, 'pop.');   // a level down: each realm's creatures, townsfolk, road and living world
    for (const f of this.folk.values()) { add(f, 'folk.'); add(f.roadlife, 'road.'); }
    if (this.living) add(this.living, 'living.');
    let creatures = 0, items = 0, road = 0, roadBodies = 0, folk = 0, laws = 0;
    for (const p of this.populations.values()) creatures += p.creatures.size;
    for (const r of this.remains.values()) items += r.cont && Array.isArray(r.cont.items) ? r.cont.items.length : 0;
    for (const f of this.folk.values()) { folk += (f as any).list ? (f as any).list.length : 0; const RL = f.roadlife; if (RL) { road += RL.enc.length; for (const E of RL.enc as any[]) roadBodies += E.members ? E.members.length : 0; } }
    for (const L of this.laws.values()) { try { laws += (L as any).records().length; } catch { /* */ } }
    let gridDead = 0; for (const g of this.grid.values()) for (const b of g) if (b.kind === 'creature' && (b as Creature).dead) gridDead++;   // must stay 0 (a dead creature left on the grid is stepped for ever)
    Object.assign(o, { 'creatures*': creatures, 'creaturesActive*': this.stats.creaturesActive, 'groundItems*': items, 'roadEncounters*': road, 'roadBodies*': roadBodies, 'folk*': folk, 'lawRecords*': laws, 'gridDead*': gridDead });
    return o;
  }
  get now() { return this.tick * MV.STEP; }
  get combatOn() { return !!this.SF; }
  get economyOn() { return !!(this.SF && this.eco); }
  /* Hearthwake (shared/hearthwake.js, docs/design/HEARTHWAKE.md): 'auto' follows the calendar; a Game Master (or HEARTHWAKE at
     start) forces it 'on' or 'off' for this realm. Not saved: a restart goes back to the configured mode. */
  hearthwakeMode: HEARTHWAKE.Mode = 'auto';
  setHearthwake(mode: unknown) { this.hearthwakeMode = HEARTHWAKE.cleanMode(mode); return this.hearthwakeMode; }
  hearthwakeOn(now = Date.now()) { return HEARTHWAKE.on(now, this.hearthwakeMode); }
  get heraldOn() { return !!this.eco; }   // SBX-7: adverts are hired at a bank's counter; a town without a living crier refuses them itself
  get boardsOn() { return !!(this.SF && this.SF.BOARD && this.eco); }   // UOR-9b: notice boards and escorts need the economy's bankers
  get rules(): any { return this.SF; }   // the shared rules, for the systems that save their own rows (boards.ts)
  get gatherOn() { return !!(this.SF && this.res && this.terrain); }
  get craftOn() { return !!(this.SF && this.res && this.res.stations.length); }
  /* a 'combat' event for everyone viewing within the view radius of a point */
  event(realmId: string, x: number, y: number, payload: object) {
    const r2 = this.viewRadius * this.viewRadius;
    for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId && (v.s.x - x) ** 2 + (v.s.y - y) ** 2 <= r2) this.sink(v, 'combat', payload);
    this.roadNews(realmId, payload);
  }
  /* Living World part 2 (roadlife.ts): the realm's news for its criers, taken from the events everyone near is told: a raid striking
     the merchant, a camp cleared, a boss slain (a species with the boss flag) */
  private bosses: Set<string> | null = null;
  private roadNews(realmId: string, p: any) {
    const rl = this.folk.get(realmId)?.roadlife; if (!rl || !p) return;
    if (p.k === 'raid' && p.ph === 'strike') rl.addNews({ k: 'raid', road: 'Mynoc road' });
    else if (p.k === 'camp' && p.ph === 'cleared') rl.addNews({ k: 'camp', camp: p.name || 'A brigands\' camp' });
    else if (p.k === 'death' && typeof p.name === 'string') {
      if (!this.bosses) { this.bosses = new Set(); const sp = this.creatureOpts ? this.creatureOpts.data.species : {}; for (const k in sp) if (sp[k].boss) this.bosses.add(sp[k].n); }
      if (this.bosses.has(p.name)) rl.addNews({ k: 'boss', boss: p.name });
    }
  }
  /* Living World part 2: the bards, criers and encounters' host (roadlife.ts) */
  private roadHost(realmId: string): RoadHost {
    const clock = this.creatureOpts!.clock, R2 = (this.viewRadius + FOLK.seenPad) ** 2;
    return {
      now: () => this.now, hour: () => clock.hour(), day: () => clock.day ? clock.day() : Math.floor(this.now / (clock.dayMinutes * 60)) + 1,
      world: r => this.worldOf(r), nextNid: () => this.nextNid++, place: f => this.place(f), unplace: f => this.unplace(f),
      told: (f, say) => { const m: Record<string, unknown> = say ? { nid: f.nid, act: f.act, doing: f.doing, say } : { nid: f.nid, act: f.act, doing: f.doing }; for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); },
      hears: (r, x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      seen: (r, x, y) => { for (const a of this.actors.values()) if (a.realmId === r && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= R2) return true; return false; },
      chars: r => { const out: RoadChar[] = []; for (const a of this.actors.values()) if (a.realmId === r) out.push({ nid: a.nid, x: a.s.x, y: a.s.y, ghost: !!a.ghost }); return out; },
      wild: (r, x, y) => { const p = this.populations.get(r); if (p && p.prot(x, y)) return false; return !(this.res && inPocket(this.res.pockets || [], Math.floor(x), Math.floor(y))); },
      spawn: (r, type, x, y) => { const p = this.populations.get(r); return p ? p.spawnAt('enc:' + type, x, y) : null; },
      banish: (r, c) => { const p = this.populations.get(r); if (p) p.banish(c); },
      shout: (r, c, text) => this.event(r, c.s.x, c.s.y, { k: 'guard', t: c.nid, say: text }),
      names: () => { const out: Record<string, string> = {}, sp = this.creatureOpts ? this.creatureOpts.data.species : {}; for (const k in sp) out[k] = sp[k].n; return out; },
    };
  }
  /* MP-05-07c: a living pet in the caster's realm, anyone's (magic.js isLiving: a pet is a friend spell's target, and the anchor of an
     area); the friendly spells (heal, cure, boons, Ward of Protection) and the areas' anchors reach it, never a hostile one */
  private petOf(a: Actor, nid: number) { const p = this.populations.get(a.realmId); const c = p && p.byNid.get(nid); return c && !c.dead && c.pet ? { p: p!, c } : null; }
  private creatureOf(a: Actor, nid: number) { const p = this.populations.get(a.realmId); const c = p && p.byNid.get(nid); return c && !c.dead && !c.pet && !c.hidden ? { p: p!, c } : null; }   // MP-04-04c: a hidden creature cannot be chosen (game.js legalAttack 'You cannot see it.')
  /* the PvP law, part 3c: someone else's living pet or summon (never your own: harming it is an attack on its owner under the law) */
  private foreignPet(a: Actor, nid: number) { const t = this.petOf(a, nid); return t && t.c.pet!.owner !== a.characterId ? t : null; }
  /* what a character may strike, shoot or curse: a wild creature, or someone else's pet */
  private foeOf(a: Actor, nid: number) { return this.creatureOf(a, nid) || this.foreignPet(a, nid); }
  /* the Greenhand standing between whoever would harm a pet and the pet's owner (shared/greenhand.js): a refusal line, or null */
  private petShield(by: Actor | null, c: Creature): string | null { const o = this.actors.get(c.pet!.owner); return GH.harmRefusal(by ? GH.active(by.gh) : false, o ? GH.active(o.gh) : false) || null; }
  /* an area, a wall or a flask leaves this pet alone: its maker's own pets, and wherever the Greenhand standing forbids the harm */
  private petSpared(by: Actor | null, c: Creature) { return !!c.pet && ((!!by && c.pet.owner === by.characterId) || !!this.petShield(by, c)); }
  /* target(): arm on a creature (nid) or stand down (null). Returns a refusal reason or null. */
  target(characterId: string, nid: number | null): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Combat is not available.';
    if (nid === null) { a.armed = 0; return null; }
    if (a.ghost) return 'You cannot fight now.';
    const pv = this.creatureOf(a, nid) ? null : this.characterOf(a, nid);   // PvP: another character (docs/design/PVP_LAW.md)
    const pp = pv || this.creatureOf(a, nid) ? null : this.foreignPet(a, nid);   // the PvP law, part 3c: someone else's pet
    if (!pv && !pp && !this.creatureOf(a, nid)) {
      { const hg = this.bannerGuardOf(a.realmId, nid); if (hg) { const no = this.sideGuardRefusal(a, hg.side); if (no) return no; const w0 = weaponOf(this.SF, a.ch).w; if (w0.ammo && !this.SF.count(a.ch.pack, w0.ammo)) return 'You have no ' + w0.ammo + 's.'; a.armed = nid; this.warOn(a); return null; } }   // BW-07: a hired guard of the enemy side
      if (this.SF && this.folkFighter(a.realmId, nid)) { const w0 = weaponOf(this.SF, a.ch).w; if (w0.ammo && !this.SF.count(a.ch.pack, w0.ammo)) return 'You have no ' + w0.ammo + 's.'; a.armed = nid; this.warOn(a); return null; }   // MP-04-01c: Tobin or Hale (a crime: they are innocent)
      return this.petOf(a, nid) ? 'You would not attack your own pet.' : 'No valid target.'; }
    if (pv) { const no = GH.harmRefusal(GH.active(a.gh), GH.active(pv.gh)); if (no) return no; }   // the Greenhand standing (shared/greenhand.js)
    if (pp) { const no = this.petShield(a, pp.c); if (no) return no; }
    const w = weaponOf(this.SF, a.ch).w; if (w.ammo && !this.SF.count(a.ch.pack, w.ammo)) return 'You have no ' + w.ammo + 's.';
    a.armed = nid; this.warOn(a); return null;   // arming takes the combat stance, as in the game (owToggleArm)
  }
  private warOn(a: Actor) { if (!a.war) this.questHappened(a, { type: 'war', on: true }); a.war = true; }   // Stage 5: arming takes the stance as setWar does
  /* war(): the combat stance on (true) or off (false). Back to peace stands down the attack. Ghosts are always at peace. */
  setWar(characterId: string, on: boolean): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Combat is not available.';
    if (on && a.ghost) return 'You cannot fight now.';
    if (a.war && !on) a.peaceAt = this.now;   // MP-08h-02: a house is placed only after a moment out of war mode (HOUSE.PEACE_S)
    if (a.war !== on) this.questHappened(a, { type: 'war', on });   // Stage 5: Stand and Stand Down
    a.war = on; if (!on) a.armed = 0; return null;
  }
  /* one tick of a character's fight (game.js attackTick → swingAt): the swing timer runs; an armed character swings when ready, in reach and in sight */
  private fightStep(a: Actor) {
    if (!a.ch) return; const now = this.now, SF = this.SF;
    if (this.uses.size) this.useStep(a);   // MP-05-03: a bandage at work, poison
    if (a.ghost) return;
    if (now - a.lastCombat >= COMBAT.inCombat) { const mx = SF.maxHp(a.ch), rate = regenPerSec(this.uses.get(a.characterId), now, COMBAT.regenPerSec); if (a.hp < mx && rate > 0) { const before = Math.ceil(a.hp); a.hp = Math.min(mx, a.hp + rate * MV.STEP); if (Math.ceil(a.hp) !== before) a.dirty = true; } }
    const w = weaponOf(SF, a.ch).w; SF.swingTick(a.sw, now, a.s.stam, w, dexOf(a.ch), a.ctx.stamMax);   // V1.1 timer, as game.js swingDelayOf (MP-05-02b)
    const wi = (a.ch.equip && a.ch.equip.weapon) || null;   // MP-05-02 (game.js weaponChanged): a weapon change never resets proc cooldowns, and locks procs for SF.PROC.SWAP_LOCK s
    if (a.wRef !== undefined && a.wRef !== wi) SF.PROC.swapped(this.procCd(a), now);
    a.wRef = wi;
    if (!a.armed) return;
    if (!a.war) { a.armed = 0; return; }   // no swing from peace (CLAUDE.md, war mode)
    if (a.mg.prep) return;   // game.js attackTick: no swing or shot while a spell is being prepared (a held spell does not stop one); stays armed
    { const v = this.characterOf(a, a.armed); if (v) return this.pvpSwing(a, v, w); }   // PvP: a character's swing at another (docs/design/PVP_LAW.md)
    { const hg = this.bannerGuardOf(a.realmId, a.armed); if (hg) return this.sideGuardSwing(a, hg, w); }   // BW-07: at a hired guard of the enemy side
    { const ff = this.folkFighter(a.realmId, a.armed); if (ff) return this.folkSwing(a, ff.m, ff.fr, w); }   // MP-04-01c: at Tobin or Hale
    const t = this.foeOf(a, a.armed);
    if (!t) { a.armed = 0; return; }
    if (t.c.pet) { const no = this.petShield(a, t.c); if (no) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'attack', reason: no }); return; } }   // the PvP law, part 3c: a standing can begin after arming
    const { p, c } = t, dd = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y);
    if (!a.sw.ready || dd > w.reach + .05 || !p.los(a.s.x, a.s.y, c.s.x, c.s.y)) return;   // out of reach or sight: stays armed, the swing waits
    if (w.ammo) {   // game.js swingAt for a bow: stand still to aim, one projectile per release, hit or miss
      if (this.now - a.movedAt < ((w.inn && w.inn.aim) || SF.ARCHERY.aim)) return;   // the short bow aims faster (its innate aim time, MP-05-02b)
      if (!SF.count(a.ch.pack, w.ammo)) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'shot', reason: 'You have no ' + w.ammo + 's.' }); return; }
    }
    const interval = swingDelay(SF, a.ch, a.s.stam, a.ctx.stamMax);   // the delay this swing schedules (the proc normalisation and the katana use it)
    SF.swingSpend(a.sw, now); a.lastCombat = now;
    if (a.hidden) this.reveal(a, REVEAL.swing);   // MP-05-08a: game.js swingAt   // spent before anything that can fail, so a repeating fault can't fire (or drain arrows) every tick
    if (w.stam) { a.s.stam = Math.max(0, a.s.stam - w.stam); a.changed = true; }   // V1.1 stamina per swing (SF.WEAPONS[id].stam; lighter for the low-stamina weapons)
    if (w.ammo) { SF.removeQty(a.ch.pack, w.ammo, 1); this.inventoryChanged(a, false); }
    const dx = c.s.x - a.s.x, dy = c.s.y - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true;
    // MP-05-02b: what the weapon's innate numbers read from this swing (game.js swingAt / applyBlow)
    const ix = { dist: dd, moving: c.speed > .5 || p.now - (c.movedAt ?? -99) < 1, hpFrac: c.hp / Math.max(1, c.max), beast: c.d.cls === 'animal', opening: () => SF.PROC.openingHit(a, c, now) };
    const r = playerSwing(SF, a.ch, this.dv(c), c.ward, this.crng, now, 'c' + c.nid, { cd: this.procCd(a), interval, fx: c, fxNow: p.now }, Object.assign(ix, { ar: wardOf(c.mg, p.now) }));
    if (!r.hit && w.inn && w.inn.missRecover) a.sw.t -= interval * w.inn.missRecover;   // the katana recovers faster from a miss
    this.learned(a, r.learned); this.wornOut(a, r.worn, r.broke);
    if (w.ammo) {   // the arrow lands a second later (SF.ARCHERY.flight)
      this.event(a.realmId, a.s.x, a.s.y, { k: 'shot', a: a.nid, t: c.nid, w: w.fam || 'Bow', flight: SF.ARCHERY.flight });
      this.shots.push({ a, nid: c.nid, at: now + SF.ARCHERY.flight, x0: a.s.x, y0: a.s.y, reach: w.reach, r }); return;
    }
    this.resolveSwing(a, p, c, r, w.fam || 'Unarmed');
  }
  private resolveSwing(a: Actor, p: Population, c: Creature, r: SwingResult, fam: string) {
    if (r.ward) { c.ward = Math.max(0, c.ward - r.ward); if (c.ward <= 0 && c.d.wardEvery) c.wardAt = p.now + c.d.wardEvery; }   // game.js damageMon: a broken boss ward re-forms wardEvery s later (MP-05-09)
    const hpAfter = Math.max(0, c.hp - r.dmg);
    this.event(a.realmId, c.s.x, c.s.y, { k: r.hit ? 'hit' : 'miss', a: a.nid, t: c.nid, dmg: r.dmg, ward: r.ward || undefined, hp: hpAfter, max: c.max, w: fam, proc: r.proc || undefined });
    if (r.hit && hpAfter <= 0) this.event(a.realmId, c.s.x, c.s.y, { k: 'death', t: c.nid, by: a.nid, name: c.d.n });
    const x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type;
    const drill = c.practice;
    const killed = p.hurt(c, r.hit ? r.dmg : 0, a);
    if (killed) { if (a.armed === c.nid) a.armed = 0; this.creatureRemains(a.realmId, type, d, x, y, sect, a.info.name, !!drill, a, c.bag); }
    /* MP-05-10 (game.js killMon): your own weapon's killing blow on your own practice creature counts for its drill; a pet's, a
       spell's or a bleed's kill, or one on someone else's drill, teaches nothing here. Hearthwake: any other creature your own
       weapon puts down is a kill too (practice null), as offline, for Rest for the Restless */
    if (killed && r.w && r.w.skill && (!drill || drill.owner === a.characterId)) this.questHappened(a, { type: 'kill', mon: type, practice: drill ? drill.key : null, wskill: r.w.skill, ranged: !!r.w.ammo });
    if (r.hit && r.dmg > 0) this.venomHit(a, p, c, r);   // MP-05-02c: a loaded blade poisons through the wound
    if (r.proc) this.procHit(a, p, c, r);
    /* MP-05-02b, the wide arc (crescent blade, scythe; game.js applyBlow): a melee blow that drew blood also strikes one more foe
       already fighting this character for a share of the blow, as secondary damage through that foe's own armour */
    const arc = r.w && r.w.inn && r.w.inn.arc;
    if (arc && r.hit && r.dmg > 0 && !r.w.ammo && !a.ghost) {
      const f = this.cleaveFoes(a, p, c, r.w.reach, 1)[0];
      if (f) { const n = secondaryOnCreature(this.SF, f.d, (r.av ?? r.pv) * arc, f, p.now, this.crng); this.woundCreature(a, p, f, n, 'arc'); }
    }
  }
  /* ---------- blade venom (MP-05-02c, server/src/world/venom.ts) ----------
     a landed blow that wounds spends one charge of the venom on the weapon in hand and poisons the creature (game.js applyBlow,
     SF.PROC.venomHit): the creature's poison ticks on the population's clock (venomStep), credited to this character. Everyone in
     view sees combat { k: 'venom', a, t, tier } when the poison takes; the wielder hears combat { k: 'coat', ph: 'charge', charges }
     after each charge and { k: 'coat', ph: 'spent', msg } when the last one goes. */
  private venomHit(a: Actor, p: Population, c: Creature, r: SwingResult) {
    const it = a.ch && a.ch.equip && a.ch.equip.weapon; if (!it || !it.venom || r.w !== this.SF.weaponOf(it)) return;
    const v = bladeVenom(this.SF, it, r.w, r.dmg); if (!v.tier) return;
    a.invDirty = true;   // the charge count is the weapon's: saved with the next write of this character
    if (!c.dead) {
      const np = this.SF.poisonOnto(c.poison, v.tier, p.now);
      if (np) { c.poison = { tier: np.tier, ticks: np.ticks, next: np.next, src: a.nid }; this.venomed.add(c); this.event(a.realmId, c.s.x, c.s.y, { k: 'venom', a: a.nid, t: c.nid, tier: v.tier }); }   // an equal or weaker poison leaves the running one (magic.js applyPoison)
    }
    if (v.spent) { this.sink(a, 'combat', { k: 'coat', ph: 'spent', msg: 'The venom on your weapon is spent.' }); this.inventoryChanged(a, false); }
    else this.sink(a, 'combat', { k: 'coat', ph: 'charge', charges: it.venom.charges });   // the count in the weapon's name
  }
  /* item { op: 'poison', item, into? } (game.js poisonApply): checks the potion and the target and starts the work; nothing is
     spent until it finishes (coatStep). One task at a time: it ends a gathering stroke, a crafting batch or a lock being picked. */
  private beginCoat(a: Actor, pot: string | undefined, into: string | undefined): string | null {
    const SF = this.SF, ch = a.ch, it = pot ? findSid(ch.pack.items, pot) : null, food = into ? findSid(ch.pack.items, into) : null;
    const why = refuseCoat(SF, ch, it, food, into || null); if (why) return why;
    if (a.task) this.endTask(a, null);
    if (a.craft) this.endCraft(a, null);
    if (a.pick) this.endPick(a, null);
    const w = into ? null : ch.equip.weapon, lvl = SF.ITEMS[it.id].poisonLvl;
    a.coat = { pot: it.sid, into: into || null, weapon: w ? w.sid : null, lvl, realm: a.realmId, t0: this.now, t1: this.now + COAT.time, x0: a.s.x, y0: a.s.y };
    this.sink(a, 'combat', { k: 'coat', ph: 'begin', dur: COAT.time, msg: 'You begin applying the poison (' + COAT.time + ' s).' });
    if (a.hidden) this.reveal(a, REVEAL.skill);   // MP-05-08a: game.js poisonApply, useAbilityReveal
    return null;
  }
  private endCoat(a: Actor, why: string | null) { a.coat = null; this.sink(a, 'combat', why ? { k: 'coat', ph: 'stop', msg: why } : { k: 'coat', ph: 'stop' }); }
  /* the work finishes (game.js TASKS.poison) as one command: the potion and the vial, the skill and the poisoned weapon or food
     change together, journaled ('poisoning') and saved at once, or not at all */
  private coatStep(a: Actor) {
    const t = a.coat!; if (a.ghost || !a.ch || a.realmId !== t.realm) return this.endCoat(a, null);
    if (Math.hypot(a.s.x - t.x0, a.s.y - t.y0) > COAT.still) return this.endCoat(a, 'Applying poison interrupted by movement.');
    if (this.now < t.t1) return;
    a.coat = null;
    let o: any = null, why: string | null;
    try {
      why = this.command(a.characterId, () => {
        const ch = a.ch, used: ItemMove[] = [];
        const take = (it: any) => { used.push({ def: it.id, qty: 1, sid: it.sid, from: a.characterId } as ItemMove); if (it.qty > 1) it.qty--; else ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver = (ch.pack.ver || 0) + 1; };
        o = coat(this.SF, ch, t, findSid(ch.pack.items, t.pot), t.into ? findSid(ch.pack.items, t.into) : null, this.rng, this.now, take, (b, k, r, out) => note(this.SF, ch, b, k, r, out), a.characterId);
        if (!o.ok) return o.why;
        this.learned(a, o.learned);
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'poisoning', moves: {}, items: used.concat(o.vial ? [{ def: 'vial', qty: 1, to: a.characterId } as ItemMove] : []),
          detail: { target: o.target, tier: t.lvl, success: !!o.success } });
        this.inventoryChanged(a, true);
        return null;
      });
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (why || !o || !o.ok) return this.endCoat(a, why || null);
    const msg = !o.success ? 'You fail to apply a sufficient dose of poison.' : o.wasted ? o.wasted
      : o.target === 'weapon' ? `You apply the poison. Your weapon carries it for ${o.charges} hits.` : 'You apply the poison to the food.';
    this.sink(a, 'combat', { k: 'coat', ph: 'done', success: !!o.success && !o.wasted, target: o.target, charges: o.charges, vial: o.vial, msg: o.vial ? msg : msg + ' There was no room for the empty vial.' });
  }
  /* ---------- weapon procs (MP-05-02, Weapon System V1.1, src/procs.js SF.PROC; game.js applyProcEffects / procCC / procTick) ----------
     The roll and the 'pre' procs are combat.ts's; here a fired proc does the rest, through the same descriptors (SF.PROC.post) the
     game applies, on the server's clock and stream. Every effect is told to everyone in view as combat { k: 'proc', a, t, id, … }
     (dmg: Double Strike's extra, dur: a crowd control that took, resisted / immune: one that did not), secondary damage as
     combat { k: 'wound', a, t, dmg, hp, max, why: 'proc' | 'bleed' | 'cleave' | 'riposte' }. Creature statuses run on the
     population's clock (p.now), a character's on the world's. Secondary damage never rolls a proc, poison, a gain or wear. */
  private procCd(a: Actor) { let cd = this.procCds.get(a.characterId); if (!cd) this.procCds.set(a.characterId, cd = this.SF.PROC.newCd()); return cd; }
  private procHit(a: Actor, p: Population, c: Creature, r: SwingResult) {
    const SF = this.SF, PROC = SF.PROC, def = PROC.DEFS[r.proc!], w = r.w, now = p.now; if (!def) return;
    const ev: any = { k: 'proc', a: a.nid, t: c.nid, id: def.id, n: def.n };
    if (def.pre || def.event !== 'hit') { this.event(a.realmId, c.s.x, c.s.y, ev); return; }   // Precision Hit, Crushing Blow, Armour Pierce changed the hit itself
    if (c.dead && def.id !== 'cleave') { this.event(a.realmId, c.s.x, c.s.y, ev); return; }   // the blow killed it: only Cleave still carries on
    const later: (() => void)[] = [];
    for (const e of PROC.post({ id: def.id, def }, w, false, { final: r.dmg, raw: r.pv })) {
      if (e.k === 'extra') { if (r.dmg > 0 && !c.dead) { ev.dmg = e.amount; later.push(() => this.woundCreature(a, p, c, e.amount, 'proc')); } }   // resolved damage: no second mitigation
      else if (e.k === 'bleed') { if (e.total >= 1) { PROC.addBleed(c, a.nid, e.total, e.dur, now); this.bleeding.add(c); } }
      else if (e.k === 'stam') { /* a creature fights at its natural stamina online (and offline its drained stamina slows nothing): told, nothing to drain */ }
      else if (e.k === 'status') PROC.setStatus(c, e.s, e.mag, e.dur, now);   // Armour Dent weakens its armour; Shield Disruption and Deep Wound wait for a shield or a heal it does not have
      else if (e.k === 'cc') {
        const got = PROC.ccApply(c.ccr || (c.ccr = {}), e.cc, e.dur, now, !!c.d.boss);
        if (!(got > 0)) { if (c.d.boss) ev.immune = true; else ev.resisted = true; continue; }
        ev.dur = Math.round(got * 100) / 100;
        if (e.cc === 'root') { pinRoot(this.creatureMg(c), c, now, got); c.speed = 0; }   // QA III #506: a hold a wound does not break
        else if (e.cc === 'slow') c.slowUntil = Math.max(c.slowUntil || 0, now + got);
        else if (e.cc === 'stagger' && (c.state === 'tele' || c.state === 'rec')) c.st += got;   // its wind-up or recovery runs that much longer
      }
      else if (e.k === 'cleave') { const foes = this.cleaveFoes(a, p, c, w.reach, e.n); for (const f of foes) later.push(() => this.woundCreature(a, p, f, secondaryOnCreature(SF, f.d, e.raw, f, now, this.crng), 'cleave')); ev.foes = foes.length; }
    }
    this.event(a.realmId, c.s.x, c.s.y, ev);
    for (const f of later) f();
  }
  /* game.js cleaveFoes: creatures already fighting this character, near it and near the first target, in sight (never a bystander) */
  private cleaveFoes(a: Actor, p: Population, t: { s: { x: number; y: number } }, reach: number, n: number) {
    const out: Creature[] = [];
    this.host.creaturesNear(a.realmId, t.s.x, t.s.y, 2, o => {
      if (out.length >= n || o === t || o.dead || o.pet || o.hidden || o.target !== a.nid) return;
      if (Math.hypot(o.s.x - a.s.x, o.s.y - a.s.y) > reach + .5 || !p.los(a.s.x, a.s.y, o.s.x, o.s.y)) return;
      out.push(o);
    });
    return out;
  }
  /* secondary damage on a creature (game.js damageMon): its ward soaks first (a boss ward at most half), then its hit points; it
     provokes the creature like any blow, and a kill leaves remains as one. a: the character it came from (null: one who left) */
  private woundCreature(a: Actor | null, p: Population, c: Creature, amount: number, why: string) {
    if (c.dead || !(amount > 0)) return;
    let v = Math.round(amount), ward = 0;
    if (c.ward > 0) { ward = Math.min(c.ward, c.d.boss ? Math.ceil(v * BOSS_WARD_SHARE) : v); v -= ward; c.ward -= ward; if (c.ward <= 0 && c.d.wardEvery) c.wardAt = p.now + c.d.wardEvery; }
    const hpAfter = Math.max(0, c.hp - v);
    this.event(c.realmId, c.s.x, c.s.y, { k: 'wound', a: a ? a.nid : undefined, t: c.nid, dmg: v, ward: ward || undefined, hp: hpAfter, max: c.max, why });
    if (hpAfter <= 0) this.event(c.realmId, c.s.x, c.s.y, { k: 'death', t: c.nid, by: a ? a.nid : undefined, name: c.d.n });
    const x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type;
    const killed = p.hurt(c, v, a || { nid: 0, s: c.s, speed: 0, ghost: true });
    if (killed) { if (a && a.armed === c.nid) a.armed = 0; this.creatureRemains(c.realmId, type, d, x, y, sect, a ? a.info.name : 'bleeding', !!c.practice, a || undefined, c.bag); }
  }
  /* bleed ticks (SF.PROC.bleedDue): whole points every SF.PROC.BLEED_TICK s, from the character who opened the wound */
  private procStep() {
    for (const c of this.bleeding) {
      const p = this.populations.get(c.realmId); if (c.dead || !p || !c.wfx || !(c.wfx.bleed && c.wfx.bleed.length)) { this.bleeding.delete(c); continue; }
      for (const b of this.SF.PROC.bleedDue(c, p.now)) {
        if (c.dead) break; const src = this.byNid.get(b.src);
        this.woundCreature(src && src.kind === 'player' && src.realmId === c.realmId ? src : null, p, c, b.amount, 'bleed');
      }
    }
  }
  /* a creature's weapon proc on a character (game.js applyProcEffects for a creature that fights with a weapon, SF.MON_WPN) */
  private procOnCharacter(c: Creature, a: Actor, r: BlowResult) {
    const SF = this.SF, PROC = SF.PROC, def = PROC.DEFS[r.proc!], now = this.now; if (!def) return;
    const ev: any = { k: 'proc', a: c.nid, t: a.nid, id: def.id, n: def.n };
    if (!def.pre && def.event === 'hit' && !a.ghost) for (const e of PROC.post({ id: def.id, def }, r.cw, false, { final: r.dmg, raw: r.pv })) {
      if (e.k === 'extra') { if (r.dmg > 0) { ev.dmg = e.amount; this.damagePlayer(a, e.amount, c.d.n); } }
      else if (e.k === 'stam') { const got = Math.round(PROC.drain(a, e.frac, a.ctx.stamMax, now)); if (got > 0) { a.s.stam = Math.max(0, a.s.stam - got); ev.dmg = got; a.dirty = true; } }
      else if (e.k === 'status') PROC.setStatus(a, e.s, e.mag, e.dur, now);   // Armour Dent: its armour absorbs less from the next blows (combat.ts creatureBlow)
      else if (e.k === 'cc') {
        const got = PROC.ccApply(a.ccr || (a.ccr = {}), e.cc, e.dur, now, false);
        if (!(got > 0)) { ev.resisted = true; continue; }
        ev.dur = Math.round(got * 100) / 100;
        if (e.cc === 'root') pinRoot(a.mg, a, now, got);
        else if (e.cc === 'stagger') SF.swingDelayBy(a.sw, now, a.s.stam, weaponOf(SF, a.ch).w, dexOf(a.ch), a.ctx.stamMax, got);   // the V1.1 delay the server's swing timer runs on
      }
      /* no creature weapon bleeds, slows or cleaves (SF.MON_WPN: club, cutlass, spear, maul): those descriptors do not reach a character */
    }
    this.event(a.realmId, a.s.x, a.s.y, ev);
  }
  /* arrows land (game.js arrowLands): the archer must not have moved, the target must still be alive, in range and in sight. An arrow loosed in war mode still lands after a switch to peace, as offline */
  private shotsStep() {
    if (!this.shots.length) return; const now = this.now, keep: Shot[] = [];
    for (const sh of this.shots) {
      if (sh.at > now) { keep.push(sh); continue; }
      const a = sh.a; if (!this.actors.has(a.characterId)) continue; if (a.ghost) { this.unproc(a, sh.r); continue; }   // QA-506: an archer dead before landing fired nothing (game.js arrowLands rolls only where it lands)
      if (sh.pvp) { this.pvpArrow(a, sh); continue; }   // PvP: an arrow at a character
      const t = this.foeOf(a, sh.nid); if (!t) { this.unproc(a, sh.r); continue; }   // the PvP law, part 3c: or someone else's pet; a target that fell in flight takes nothing, so the cooldown comes back
      const { p, c } = t;
      if (Math.hypot(a.s.x - sh.x0, a.s.y - sh.y0) > this.SF.ARCHERY.drift) { this.unproc(a, sh.r); this.event(a.realmId, c.s.x, c.s.y, { k: 'wide', a: a.nid, t: c.nid }); continue; }
      if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > sh.reach + .5 || !p.los(a.s.x, a.s.y, c.s.x, c.s.y)) { this.unproc(a, sh.r); this.event(a.realmId, c.s.x, c.s.y, { k: 'blocked', a: a.nid, t: c.nid }); continue; }
      this.resolveSwing(a, p, c, sh.r!, 'Bow');
    }
    this.shots = keep;
  }
  /* MP-05-02: a bow's proc is rolled as the arrow leaves (the swing's numbers); an arrow that never lands fired nothing, so the
     cooldown it armed is given back */
  private unproc(a: Actor, r: SwingResult | PvpResult | null) { if (!r) return; if (!r.proc) return; const cd = this.procCd(a); if (r.procPrev === undefined) delete cd[r.proc]; else cd[r.proc] = r.procPrev; r.proc = null; }
  /* a creature's blow lands (or misses) on a character */
  private creatureHits(c: Creature, nid: number, dmg?: number[], magic?: number, from?: Actor | null) {   // from: the owner who answers for a pet's or summon's blow (the PvP law, part 3c)
    const a = this.byNid.get(nid); if (!a || a.kind !== 'player' || !a.ch || a.ghost) return;
    /* MP-05-06 (game.js magicStrike): a creature's spell (a lich's or a boss's magic bolt, the ash wisp's fire) always lands; it is
       half the roll, halved again if the character's Resisting Spells resists it */
    const circle = magic || (!dmg && c.d.ranged && c.d.magic ? c.d.magic : 0);
    if (circle) {
      const m = creatureSpell(this.SF, c.d, dmg || c.d.dmg || [1, 1], circle, a.ch, this.crng, this.now);
      a.lastCombat = this.now; const hpAfter = Math.max(0, Math.ceil(a.hp - m.dmg));
      this.event(a.realmId, a.s.x, a.s.y, { k: 'hit', a: c.nid, t: a.nid, dmg: m.dmg, hp: hpAfter, spell: circle, resisted: m.resisted || undefined });
      this.learned(a, m.learned); this.damagePlayer(a, m.dmg, c.d.n, from); return;
    }
    const SF = this.SF, wn = !dmg && SF.MON_WPN && SF.MON_WPN[c.type], cw = wn ? SF.WEAPONS[wn] : undefined;   // MP-05-02: a creature's own blow (not a bolt) swings its weapon
    /* MP-05-06b: Rebounding Armor meets a creature's own melee blow (game.js applyBlow: not a bolt, not a ranged creature's shot) */
    const mx: any = this.blowMods(c, a); if (!dmg && !c.d.ranged) mx.ward = (v: number) => reboundHit(SF, a.mg as Wards, v, this.now);
    const soft = !dmg && c.practice ? c.practice.soft : null;   // MP-05-10: a practice creature hits for less (game.js monStrike m.soft)
    const r = creatureBlow(SF, dmg || soft ? Object.assign({}, this.dv(c), { dmg: dmg || soft }) : this.dv(c), a.ch, this.crng, this.now, 'c' + c.nid, cw, { cd: c.pcd || (c.pcd = SF.PROC.newCd()), fx: a, mana: a.mana }, mx);   // a boss's bolt: its own damage range (MP-05-09)
    a.lastCombat = this.now;
    const hpAfter = Math.max(0, Math.ceil(a.hp - r.dmg)), rb = r.rebound;
    this.event(a.realmId, a.s.x, a.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: c.nid, t: a.nid, dmg: r.dmg, hp: hpAfter, region: r.region || undefined, proc: r.proc || undefined, absorbed: rb ? rb.absorbed : undefined });
    if (rb) this.rebound(a, c, rb);
    if (r.hit && r.dmg > 0) this.damagePlayer(a, r.dmg, c.d.n, from);
    /* MP-05-03b (game.js applyBlow): a venomous creature's own blow that wounds poisons by its chance (MON[type].poison =
       [tier, chance]); a bolt never does. The cure's second of immunity holds it off (poisonOn) */
    const vn = c.d.poison; if (!dmg && r.hit && r.dmg > 0 && vn && !a.ghost && this.crng() < vn[1]) this.poisonOn(a, vn[0]);
    /* game.js applyBlow: a creature whose own blows open wounds (bleed: [total, chance, seconds]); procStepPc ticks it */
    const bl = c.d.bleed; if (!dmg && r.hit && r.dmg > 0 && bl && !a.ghost && this.crng() < bl[1]) { SF.PROC.addBleed(a, c.nid, bl[0], bl[2] || 6, this.now); this.bleedingPc.add(a); }
    this.learned(a, r.learned); this.wornOut(a, r.worn, r.broke);
    if (r.proc && !a.ghost) this.procOnCharacter(c, a, r);
    /* Riposte (game.js applyBlow, SF-QA-031): the character's weapon answers a parried blow once it has resolved, only from a
       character still standing, at a creature still standing and within the weapon's reach */
    if (r.parried && !a.ghost && !c.dead) {
      const tw = weaponOf(SF, a.ch).w, p = this.populations.get(a.realmId);
      if (p && tw.proc === 'riposte' && Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) <= tw.reach + .05) {
        const v = riposteRoll(SF, a.ch, r.parryChance, this.procCd(a), this.now, this.crng);
        if (v > 0) { const n = secondaryOnCreature(SF, c.d, v, c, p.now, this.crng); this.event(a.realmId, c.s.x, c.s.y, { k: 'proc', a: a.nid, t: c.nid, id: 'riposte', n: SF.PROC.DEFS.riposte.n, dmg: n }); this.woundCreature(a, p, c, n, 'riposte'); }
      }
    }
  }
  private damagePlayer(a: Actor, dmg: number, by: string, from?: Actor | null, slain = false) {   // slain: struck down by a person who is no character (a guard)
    if (a.ghost || dmg <= 0) return; a.hp -= dmg; a.lastCombat = this.now; a.dirty = true;
    if (bindBreak(a.mg, a, this.now)) this.event(a.realmId, a.s.x, a.s.y, { k: 'unbind', t: a.nid });   // QA III #506 (the Magery brief, game.js damagePlayer): any wound, poison too, breaks a bind; a Paralyzing Blow's hold stays
    if (from && from !== a) { (a.harm || (a.harm = new Map())).set(from.characterId, this.now); from.lastCombat = this.now; }   // PvP: who harmed it (the report on death), and both are in combat (the logout rule)
    { const BB = this.bannerBooks.get(a.realmId); if (BB && BB.members.has(a.characterId) && by !== 'poison') {   // BW-05: who hurt a sworn character, and how much (poison has no known hand: it counts neither way)
      const own = from === a || (!from && /^own /.test(by)), t = BB.now(), l = a.bwLog || (a.bwLog = []);   // its own harm is its own side's: left out of the share (security review M3)
      l.push({ id: own ? a.characterId : from && from.characterId ? from.characterId : '', n: dmg, t });
      if (l.length > 96 || t - l[0].t > BN.CFG.realFightMs) a.bwLog = l.filter(e => t - e.t <= BN.CFG.realFightMs).slice(-96); } }
    if (a.veil) this.endVeil(a, VEIL_LINES.blow);   // MP-05-06b: magic.js spellHit / magicTick, a wound breaks the veil
    const md = a.mg as Meditation; md.hitAt = this.now; if (md.med) this.endMeditate(a, MED_LINES.broken);   // MP-05-06b: game.js damagePlayer (P.lastHit, the trance broken)
    if (a.mg.prep) this.interrupt(a, 'Your preparation is interrupted!');   // game.js damagePlayer: a blow breaks a preparation (a held spell stays)
    if (a.coat) this.endCoat(a, 'Applying poison interrupted.');   // MP-05-02c: any blow or poison tick ends the work (game.js damagePlayer, P.task)
    if (a.hp > 0 && by !== 'poison' && a.ch && a.ch.mount && this.SF.SK.rideThrown(dmg, this.SF.maxHp(a.ch), this.crng())) this.rideDown(a, this.SF.SK.RIDE_LINES.thrown, 'thrown');   // UOR-5c: a heavy blow throws a rider (src/mounts.js rideHit)
    if (a.hp <= 0) this.die(a, by, from, slain);
  }
  /* death (game.js playerDies): a ghost, once. Online the belongings stay with the character until items are server-owned. */
  private die(a: Actor, by: string, from?: Actor | null, slain = false) {
    if (a.ghost) return;
    let bounty = false; { const red = this.notoOf(a) === 'murderer'; this.guard('contracts', () => { bounty = this.contractBounty(a, from, red); }); }   // SBX-4: a bounty on a murderer's head
    if (a.ch && a.ch.mount) this.guard('pets', () => this.rideDown(a, this.SF.SK.RIDE_LINES.died, 'died'));   // UOR-5c: the horse waits by the body (src/mounts.js rideDied)
    this.guard('banner', () => this.bannerFall(a, from));   // BW-05/06: kill points to the enemy who answers for it; a carried standard falls
    this.guard('banner', () => this.bannerWeary(a, by, from));   // BW-04: a sworn character felled by an enemy (or by its own hand) is war-weary
    this.lawDied(a);   // PvP: the victim may report the characters who murdered it (docs/design/PVP_LAW.md)
    this.tradeLeft(a.characterId, 'died'); a.hp = 0; a.ghost = true; a.ghostAt = this.now; a.hidden = false; a.gmHidden = false; a.quiet = null; a.hiding = null; a.stealing = null; a.veil = null; a.armed = 0; a.war = false; a.dirty = true; a.mg.prep = null; a.mg.held = null;
    a.ctx = Object.assign({}, a.ctx, { ghost: true });
    // game.js playerDies: away from protected ground the tradeable belongings stay on the body (SF.deathTransaction)
    const pop = this.populations.get(a.realmId), gh = GH.active(a.gh); const kept = gh || !!(pop && pop.prot(a.s.x, a.s.y));   // a Greenhand keeps the belongings (shared/greenhand.js)
    this.event(a.realmId, a.s.x, a.s.y, { k: 'death', t: a.nid, name: shownName(a.mg as Guise, a.info.name), by, ...(from || slain ? { bp: 1 } : {}), kept, left: kept ? 0 : Math.round(this.SF.CORPSE_LIFE), ...(gh ? { gh: true } : {}) });
    if (gh) this.greenhandGhost(a);   // kept: belongings stayed (protected ground); else they lie on the body for `left` s
    if (!kept) {
      const BBd = this.bannerBooks.get(a.realmId), bs = BBd?.sideOf(a.characterId) ?? null, nowMs = BBd ? BBd.now() : Date.now();   // BW-08: one's own sworn pieces stay with a member of their side
      const corpse = this.SF.deathTransaction(a.ch, this.now, { x: a.s.x, y: a.s.y }, bs ? (it: any) => BN.swornKept(it, a.characterId, bs, nowMs) : undefined);
      const body = this.addRemains(a.realmId, { name: a.info.name + "'s body", items: corpse.items, x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0, life: this.SF.CORPSE_LIFE, owner: a.characterId, ownerName: a.info.name, killer: killerOf(by), fig: { b: a.info.body, ap: a.info.appearance, eq: a.info.equip } });   // MP-05-08d: Forensic Evaluation names who did it
      body.at = this.now; body.noto = a.noto || 'innocent';   // PvP: an innocent's body is criminal to loot for SF.LOOT_RIGHTS s (SF.lootStatus, as offline)
      this.inTransit(a.characterId, body.cont.items);   // MP-02-03: the character's until its death is written
      if (this.ledger) { const g = goldIn(body.cont.items); this.ledger.character(a.characterId, { realm: a.realmId, op: 'death', req: null, moves: { [a.characterId]: -g, [GROUND]: g },
        items: itemMoves(body.cont.items, a.characterId, body.id), detail: { body: body.id, by } }); }   // written with the death itself (rule 7)
      this.inventoryChanged(a, true, true, true);   // the worn pieces went to the body: others must see the stripped look; the body and what the character still holds are one transaction (rule 7)
    } else if (bounty) this.lawSaveNow(a);   // QA-016 (#492): a death that kept its belongings writes too when it earned a bounty (the ghost with the parcel)
  }
  /* ---------- magic (MP-05-06, server/src/world/magic.ts) ----------
     cast(): prep (castSlot), release (releaseHeld) or cancel (cancelCast). The caster hears its own progress as combat
     { k: 'spell', ph: 'prep' | 'held' | 'fizzle' | 'faded' | 'interrupted' | 'letgo' | 'released' }; everyone in view sees the
     chant (k 'cast'), a fizzle, a missile on its way and where it lands (k 'spell' on the target, k 'mend' for a heal).
     Returns a refusal reason or null (a refused release leaves the spell held). */
  get magicOn() { return !!this.SF; }
  cast(characterId: string, cmd: CastCmd): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'Magic is not available.';
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, now = this.now;
    if (cmd.op === 'cancel') {
      if (g.prep) { this.interrupt(a, 'You stop preparing ' + MG.SPELL[g.prep.id].n + '.'); return null; }
      if (g.held) { const id = g.held.id; g.held = null; g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'letgo', id }); return null; }
      if ((g as Meditation).med) { this.endMeditate(a, MED_LINES.moved); return null; }   // MP-05-06b: Escape ends a trance too (hud-ui.js ACT.cancel)
      return 'You are not casting.';
    }
    if (cmd.op === 'meditate') return this.meditate(a);   // MP-05-06b
    if (cmd.op === 'prep' && cmd.tome !== undefined) return this.chargePrep(a, cmd);   // UOR-1b: Rune Recall on a tome's charge
    if (cmd.op === 'prep' && cmd.wand !== undefined) return this.wandPrep(a, cmd);   // UOR-7: a wand's or a worn charm's charge
    if (cmd.op === 'prep') {
      const sp = spellOf(SF, cmd.spell || ''); if (!sp) return 'That spell is not in any book.';
      const scroll = cmd.scroll === true;
      const why = refusePrep(SF, a.ch, sp, scroll, a.mana, g, now, a.ghost); if (why) return why;
      if (g.held) { this.sink(a, 'combat', { k: 'spell', ph: 'letgo', id: g.held.id }); g.held = null; }   // castSlot: a new preparation lets the held spell go
      if ((g as Meditation).med) this.endMeditate(a, null);   // MP-05-06b: magic.js castSlot ends a trance quietly
      a.mana -= sp.mp; a.dirty = true;
      g.prep = { id: sp.id, scroll, t0: now, t1: now + sp.prep, x0: a.s.x, y0: a.s.y, mp: sp.mp }; g.rid++;
      this.sink(a, 'combat', { k: 'spell', ph: 'prep', id: sp.id, dur: sp.prep, scroll: scroll || undefined });
      this.event(a.realmId, a.s.x, a.s.y, { k: 'cast', a: a.nid, id: sp.id, dur: sp.prep });   // the chant overhead and the sign, for everyone in view
      return null;
    }
    if (cmd.op !== 'release') return 'Unknown cast command.';
    if (!g.held) return g.prep ? 'The spell is not ready yet.' : 'No spell is held.';
    const selfVeil = MG.SPELL[g.held.id].effect === 'concealment' && cmd.nid === a.nid, veiled = !!a.veil;
    const heldId = g.held.id, why = this.release(a, cmd);
    if (why === null && !g.held) this.questHappened(a, { type: 'cast', spell: heldId });   // Stage 5 (src/magic.js releaseHeld): a released spell counts for A First Spell
    if (why === null && !g.held && a.hidden && !selfVeil) this.reveal(a, veiled ? VEIL_LINES.casting : REVEAL.spell);   // MP-05-08a: magic.js releaseHeld, a released spell reveals (MP-05-06b: but not the veil cast on yourself)
    return why;
  }
  /* UOR-1b: cast { op: 'prep', spell: Rune Recall, tome, entry } spends one of the tome's charges on Recall to that entry (magic.js
     castSlot with a charge): no scroll, reagents, mana or Magery; Recall's own preparation, broken by moving or a blow like any
     other (nothing is taken until it ends); the charge is spent as it ends, and the travel goes off at once (prepTick). */
  private chargePrep(a: Actor, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, now = this.now, sp = MG.SPELL[MG.TOME.RECALL];
    if (cmd.spell !== sp.id) return 'A tome charge works Rune Recall only.';
    if (a.ghost) return 'Ghosts cannot cast.';
    if (g.prep) return 'You are already preparing a spell.';
    if (now < g.readyAt) return 'Your hands are still recovering.';
    let tome: any, pack: any = a.ch.pack;
    if (cmd.house !== undefined) { const L = this.libraryTome(a, cmd.house, cmd.tome); if ('why' in L) return L.why; tome = L.it; pack = { items: [tome] }; }   // SBX-2: a house's rune library
    else tome = a.ch.pack.items.find((i: any) => i.sid === cmd.tome && i.id === 'rune_tome');
    const why = MG.chargeRefusal(pack, tome, cmd.entry); if (why) return why;
    if (g.held) { this.sink(a, 'combat', { k: 'spell', ph: 'letgo', id: g.held.id }); g.held = null; }
    if ((g as Meditation).med) this.endMeditate(a, null);
    g.prep = { id: sp.id, scroll: true, t0: now, t1: now + sp.prep, x0: a.s.x, y0: a.s.y, mp: 0, charge: cmd.house !== undefined ? { tome: cmd.tome!, entry: cmd.entry!, house: cmd.house } : { tome: cmd.tome!, entry: cmd.entry! } }; g.rid++;
    this.sink(a, 'combat', { k: 'spell', ph: 'prep', id: sp.id, dur: sp.prep, charge: true });
    this.event(a.realmId, a.s.x, a.s.y, { k: 'cast', a: a.nid, id: sp.id, dur: sp.prep });
    return null;
  }
  /* UOR-7 (src/equipment.js SF.MAGIC_LOOT; magic.js wandCast): cast { op: 'prep', spell, wand } uses one charge of a wand in the
     backpack or of a worn charged ring, bracelet, necklace or piece of clothing: the spell's own preparation (moving or a blow breaks
     it at no cost), no scroll, reagents, mana or Magery, never a fizzle; the charge is spent as it ends (magicStep) and the spell is
     held at the item's power, a worn charm's going off on its wearer at once. */
  private wandPrep(a: Actor, cmd: CastCmd): string | null {
    const SF = this.SF, ML = SF.MAGIC_LOOT, g = a.mg, now = this.now;
    if (a.ghost) return 'Ghosts cannot cast.';
    if (g.prep) return 'You are already preparing a spell.';
    if (now < g.readyAt) return 'Your hands are still recovering.';
    const it = ML.find(a.ch, cmd.wand, 'sid'), why = ML.useRefusal(a.ch, it); if (why) return why;
    const sp = spellOf(SF, cmd.spell || ''); if (!sp || sp.id !== it.charm.s) return 'That item holds another spell.';
    if (g.held) { this.sink(a, 'combat', { k: 'spell', ph: 'letgo', id: g.held.id }); g.held = null; }
    if ((g as Meditation).med) this.endMeditate(a, null);
    g.prep = { id: sp.id, scroll: true, t0: now, t1: now + sp.prep, x0: a.s.x, y0: a.s.y, mp: 0, wand: { sid: cmd.wand!, self: ML.selfCast(it) } }; g.rid++;
    this.sink(a, 'combat', { k: 'spell', ph: 'prep', id: sp.id, dur: sp.prep, charge: true });
    this.event(a.realmId, a.s.x, a.s.y, { k: 'cast', a: a.nid, id: sp.id, dur: sp.prep });
    return null;
  }
  /* cast { op: 'release' }: the held spell at its target; a refusal leaves it held */
  private release(a: Actor, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, now = this.now;
    if (a.ghost) return 'Ghosts cannot cast.';
    const sp = MG.SPELL[g.held!.id], nid = cmd.nid;
    if ((TRAVEL_EFFECTS.has(sp.effect) || GUISE_EFFECTS.has(sp.effect)) && this.stdCarrier(a)) return BN.LINES.carryOnly + ' The spell is still held.';   // BW-06: no recall, gate, blink, rune or borrowed name with a standard
    if (TRAVEL_EFFECTS.has(sp.effect)) return this.travel(a, sp, cmd);   // MP-05-06b: Blink Step, Mark Rune, Rune Recall (a rune or a point, no nid)
    if (CONTAINER_EFFECTS.has(sp.effect)) return this.chestCast(a, sp, cmd);   // MP-05-06b: the chest spells (a point at a chest, no nid)
    if (FIELD_EFFECTS.has(sp.effect)) return this.fieldCast(a, sp, cmd);   // MP-05-06b: the walls and Dispel Field (a point on the ground, no nid)
    if (CONJURE_EFFECTS.has(sp.effect)) return this.conjureCast(a, sp, cmd);   // MP-05-06b: the summons (a point) and the banishings (a summon, or an anchor)
    if (sp.effect === 'detection') return this.unveilCast(a, sp, cmd);   // MP-05-06b: Unveil (a point, or someone to centre it on)
    if (!Number.isSafeInteger(nid)) return `${sp.n} needs a target.`;
    /* the target: yourself, another character in view, or a creature (magic.js releaseHeld: isLiving) */
    let tp: Actor | null = null, tc: { p: Population; c: Creature } | null = null;
    if (nid === a.nid) tp = a;
    else { const o = this.byNid.get(nid!); if (o && o.realmId === a.realmId && o.ch && !o.hidden) tp = o; else tc = this.creatureOf(a, nid!) || (FRIEND_TGT.has(sp.tgt) ? this.petOf(a, nid!) : this.foreignPet(a, nid!)); }   // the PvP law, part 3c: someone else's pet takes a harmful spell
    if (!tp && !tc) { const hg = this.bannerGuardOf(a.realmId, nid!); if (hg) return this.castAtGuard(a, sp, hg); }   // BW-07: a side's hired guard (its sworn enemies only)
    if (!tp && !tc) return (this.petOf(a, nid!) ? `${sp.n} cannot be cast on your own pet.` : `${sp.n} needs a living target.`) + ' The spell is still held.';
    if (tc && tc.c.pet && !FRIEND_TGT.has(sp.tgt)) { const no = this.petShield(a, tc.c); if (no) return no + ' The spell is still held.'; }
    if (tp && tp !== a && !sp.hostile) { const no = this.ghAid(a, tp); if (no) return 'The spell is still held. ' + no; }   // owner 2026-12-17: a Greenhand helps no grey or red (heal, cure, boons, Night Sight, the veil, Restore Life)
    if (tc && tc.c.pet && sp.tgt === 'friend') { const no = this.ghAidPet(a, tc.c); if (no) return 'The spell is still held. ' + no; }   // owner 2026-12-17 (audit III): nor a grey or red's pet
    if (sp.effect === 'resurrection') return this.restoreLife(a, sp, tp);   // MP-05-06b: Restore Life names a ghost (provisions.ts)
    if (tp && tp.ghost) return `${sp.n} needs a living target. The spell is still held.`;
    const hostile = !!tp && tp !== a && sp.tgt === 'living';   // the PvP law, part 3: a harmful spell at another character (docs/design/PVP_LAW.md)
    if (hostile) { const no = GH.harmRefusal(GH.active(a.gh), GH.active(tp!.gh)); if (no) return no + ' The spell is still held.'; }
    if (sp.tgt === 'self' && tp !== a) return `${sp.n} ${WARD_EFFECTS.has(sp.effect) ? 'is cast on' : 'is centred on'} yourself. The spell is still held.`;   // Earthshaker; MP-05-06b: the wards
    if (GUISE_EFFECTS.has(sp.effect)) return this.guise(a, sp, cmd);   // MP-05-06b: Veiled Identity, Borrowed Form (yourself)
    if (sp.effect === 'provision') return this.conjureRations(a, sp);   // MP-05-06b: Conjure Rations (a full pack keeps it held)
    if (sp.effect === 'concealment' && !tp) return VEIL_LINES.creature;   // MP-05-06b: the veil is for characters online (veil.ts)
    if (sp.effect === 'concealment' && this.stdCarrier(tp)) return 'A standard bearer cannot be hidden. The spell is still held.';   // BW-06; audit III A3-01: refused before the spell is spent, so it stays held for another target
    const tx = tp ? tp.s.x : tc!.c.s.x, ty = tp ? tp.s.y : tc!.c.s.y;
    if (tp !== a) {
      const rng = sp.range || SF.SPELL_RANGE; if (Math.hypot(tx - a.s.x, ty - a.s.y) > rng + .5) return `Out of range (${rng} m). The spell is still held.`;   // +0.5: what the client shows trails the server a little
      const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, tx, ty)) return 'No line of sight. The spell is still held.';
    }
    /* released: the hands recover; the effect goes out */
    const pow = g.held!.pow; g.held = null; g.readyAt = now + MG.RECOVERY;
    const M = pow !== undefined ? pow : SF.SK.value(a.ch, 'magery'), E = pow !== undefined ? pow : SF.SK.value(a.ch, 'evaluatingintelligence');   // UOR-7: a charged item's spell works at the item's power
    if (hostile) {   // magic.js effectOn: a Mirror Ward turns a reflectable spell back on its caster (no attack then); otherwise it is an attack on a person
      if (reflectFor(sp, tp!.mg as Wards)) { this.kitSlip(a, 'attack'); this.event(a.realmId, tx, ty, { k: 'spell', a: a.nid, t: tp!.nid, id: sp.id, mirrored: true }); this.restat(tp!, true); tp = a; }   // SBX-6: a harmful spell turned back still slips the disguise
      else { this.lawAggress(a, tp!); (tp!.harm || (tp!.harm = new Map())).set(a.characterId, now); a.lastCombat = now; }
    }
    const to = tp ? { kind: 'player' as const, nid: tp.nid } : { kind: 'creature' as const, nid: tc!.c.nid };
    if (tp !== a) { const dx = tx - a.s.x, dy = ty - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true; }
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t: nid });
    if (sp.effect === 'heal') {
      const amt = MG.rollBase(sp.id, M, this.crng);
      if (tp) { const mx = SF.maxHp(tp.ch), b = tp.hp; tp.hp = Math.min(mx, tp.hp + amt); tp.dirty = true; this.event(a.realmId, tx, ty, { k: 'mend', a: a.nid, t: tp.nid, id: sp.id, amt: Math.round(tp.hp - b), hp: Math.ceil(tp.hp) }); }
      else { const c = tc!.c, b = c.hp; c.hp = Math.min(c.max, c.hp + amt); c.changed = true; this.event(a.realmId, tx, ty, { k: 'mend', a: a.nid, t: c.nid, id: sp.id, amt: Math.round(c.hp - b), hp: c.hp, max: c.max }); }
      return null;
    }
    if (sp.effect === 'cleanse') {   // Cure Venom (magic.js cureActor): one roll against the poison's tier
      const r = this.cureOn(tp, tc, M, 0); this.event(a.realmId, tx, ty, { k: 'spell', a: a.nid, t: nid, id: sp.id, cure: r }); return null;
    }
    if (sp.effect === 'area_cleanse') { this.cureArea(a, sp, M, tx, ty, nid!); return null; }
    if (sp.effect === 'stat_bonus' || sp.effect === 'armor_boon') { this.boon(a, sp, M, tp, tc, tx, ty); return null; }   // MP-05-06b
    if (sp.effect === 'area_armor_boon') { this.protectArea(a, sp, M, tx, ty, nid!); return null; }
    if (WARD_EFFECTS.has(sp.effect)) { this.ward(a, sp, M); return null; }   // MP-05-06b: Rebounding Armor, Mirror Ward
    if (sp.effect === 'vision') { this.nightSight(a, sp, M, tp, tx, ty, nid!); return null; }   // MP-05-06b: Night Sight
    if (sp.effect === 'concealment') { this.veilOn(a, sp, M, tp!); return null; }   // MP-05-06b: Veil of Invisibility (a standard bearer was refused above, before the spell was spent)
    if (tc) a.lastCombat = now;
    if (sp.effect === 'stat_penalty') { this.hex(a, sp, M, tp, tc); return null; }
    if (sp.effect === 'stat_penalty_area') { this.hexArea(a, sp, M, tx, ty, nid!); return null; }
    if (sp.effect === 'poison') { this.poisonSpell(a, sp, M, tp, tc); return null; }
    if (sp.effect === 'mana_attack' || sp.effect === 'mana_transfer') { this.manaSpell(a, sp, M, tp, tc); return null; }   // MP-05-06b
    if (sp.effect === 'control') { this.bindSpell(a, sp, M, tp, tc); return null; }   // MP-05-06b: Paralyzing Bind
    if (sp.effect === 'conditional_hit') {   // Mindburst: the weaker mind takes a quarter of the difference (magic.js; it may be the caster)
      const ti = tp ? tp.ch.int : creatureInt(tc!.c.d), mb = MG.mindburst(a.ch.int, ti);
      this.learned(a, evalCheck(SF, a.ch, this.crng, now));
      this.launch(a, sp, to, tx, ty, { M, E, base: mb.amount, mode: 'half_only', back: mb.victim === 'caster', none: mb.victim === 'none' || !mb.amount });
      return null;
    }
    if (sp.effect === 'shared_damage' || sp.effect === 'area_percent_hit') { this.areaSpell(a, sp, to, tx, ty, M, E); return null; }   // MP-05-06b
    this.launch(a, sp, to, tx, ty, { M, E });
    return null;
  }
  /* MP-05-06b, the travel spells (travel.ts; magic.js effectOn 'movement' and runeSpell). A refusal leaves the spell held. Everyone in
     view of an end sees spell { a, id, from: [x, y], to: [x, y], end: 0 | 1 } (the ring or puff at that end); Mark Rune is told to the
     caster alone (spell { a, id, mark: name }) with the new inventory. The move itself is resurrect's: the queued steps are dropped,
     the weapon is lowered (moveWithFollowers: P.armed = false) and the next state puts the page there like any correction. */
  private travel(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, w = this.worldOf(a.realmId), held = ' The spell is still held.';
    let to: { x: number; y: number };
    if (sp.effect === 'movement') {
      const x = cmd.x, y = cmd.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return `${sp.n} needs a point on the ground.` + held;
      const rng = sp.range || SF.SPELL_RANGE; if (Math.hypot(x! - a.s.x, y! - a.s.y) > rng + .5) return `Out of range (${rng} m).` + held;
      const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, x!, y!)) return 'No line of sight.' + held;
      let occupied = false; this.near(a.realmId, x!, y!, TRAVEL.OCCUPIED, b => { if (b !== a && (b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || (b.kind === 'player' && !(b as Actor).ghost) || (b.kind === 'creature' && !(b as Creature).dead))) occupied = true; });
      const why = blinkRefusal(w, x!, y!, occupied) || this.houseTravelRefusal(a, x!, y!); if (why) return why + held;   // MP-08h-03: never into another's house
      to = { x: x!, y: y! };
    } else {
      const r: { it: any } | { why: string } = cmd.house !== undefined ? this.libraryTome(a, cmd.house, cmd.rune) : runeOf(a.ch, cmd.rune); if ('why' in r) return r.why + held;   // SBX-2: or a house's rune library
      if (sp.effect === 'travel_preparation') {
        if (r.it.id !== 'rune') return 'Mark a rune, then put it into your tome.' + held;   // UOR-1b
        if (!this.res) return 'Runes cannot be marked on this server.' + held;
        const why = markRefusal(w, this.res.pockets || [], a.s.x, a.s.y) || this.houseTravelRefusal(a, a.s.x, a.s.y); if (why) return why + held;   // MP-08h-03: a mark inside a house only for its people
        g.held = null; g.readyAt = this.now + MG.RECOVERY;
        r.it.mark = markOf(a.s.x, a.s.y, cmd.name);
        this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id });
        this.sink(a, 'combat', { k: 'spell', a: a.nid, t: a.nid, id: sp.id, mark: r.it.mark.name });
        this.inventoryChanged(a, true);
        return null;
      }
      const mk = MG.travelMark(r.it, cmd.entry);   // UOR-1b: a rune's mark, or a tome's entry
      if (!validMark(mk)) return (r.it.id === 'rune_tome' ? 'Choose one of the runes in the tome.' : 'That rune is blank. Mark it first.') + held;
      to = { x: mk.x, y: mk.y };
      const why = travelRefusal(SF, a.ch, { ghost: a.ghost, rooted: !!(a.rootUntil && a.rootUntil > this.now) }, w, to) || this.houseTravelRefusal(a, to.x, to.y); if (why) return why + held;   // MP-08h-03: Recall and Gate never into another's house
      if (sp.id === GATE_SPELL) {   // Rune Gate: the caster stays; a pair of mouths opens for everyone in the realm (gate)
        g.held = null; g.readyAt = this.now + MG.RECOVERY;
        this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id });
        const gt: Gate = { id: ++this.gateSeq, a: { x: a.s.x, y: a.s.y }, b: to, until: this.now + MG.GATE_LIFE, by: a.nid };
        const list = this.gatesOf(a.realmId); list.push(gt); this.stats.gatesOpened++;
        const ev = this.gatePayload(gt); for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev);
        return null;
      }
    }
    g.held = null; g.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id });
    const from = [Math.round(a.s.x * 100) / 100, Math.round(a.s.y * 100) / 100], dest = [Math.round(to.x * 100) / 100, Math.round(to.y * 100) / 100];
    const ev = { k: 'spell', a: a.nid, t: a.nid, id: sp.id, from, to: dest };
    this.event(a.realmId, a.s.x, a.s.y, Object.assign({ end: 0 }, ev));   // seen where the caster leaves …
    const fol = this.followers(a, PETS_ALONG);
    a.s.x = to.x; a.s.y = to.y; a.inputs = []; a.armed = 0; a.changed = true; a.dirty = true; this.place(a); this.stats.travels++; this.petsAlong(a, fol);
    this.event(a.realmId, to.x, to.y, Object.assign({ end: 1 }, ev));   // … and where it arrives (end: which of the two the page draws)
    return null;
  }
  /* MP-05-06b, the areas (magic.js shared_damage / area_percent_hit): the centre is fixed at release (the anchor's place then; for
     Earthshaker the caster's), everyone in view sees the warning ring (missile { x, y, r, flight }), and the spell lands after its
     impact delay on the creatures inside the radius and in sight of the centre (landArea). */
  private areaSpell(a: Actor, sp: any, to: Impact['to'], x: number, y: number, M: number, E: number) {
    const r = sp.radius || 2, rx = Math.round(x * 100) / 100, ry = Math.round(y * 100) / 100;
    if (sp.effect === 'shared_damage') this.learned(a, evalCheck(this.SF, a.ch, this.crng, this.now));   // magic.js: Evaluating Intelligence learns from the cast
    const imp: Impact = { a, sp, to, at: this.now + (sp.delay || 0), M, E, lx: x, ly: y, area: { x, y, r } };
    this.event(a.realmId, x, y, { k: 'missile', a: a.nid, t: to.nid, id: sp.id, flight: sp.delay || 0, x: rx, y: ry, r });
    if (sp.delay) this.impacts.push(imp); else this.land(imp);
  }
  /* the area lands: one event for the blast (spell { a, t: anchor, id, x, y, r, area: victims, pool }), then each creature's share as
     a spell's impact (spellOnCreature: its resist, the caster's focus, its ward). A pool with nobody inside is lost, as offline. Other
     characters inside share it as magic.js areaPool does (livingNear: everyone but the caster): each share is an attack under the law
     (the PvP law, part 3b; a Greenhand is never touched and never touches). The caster is left out, as offline. */
  private landArea(i: Impact) {
    const a = i.a, sp = i.sp, ar = i.area!, p = this.populations.get(a.realmId);
    if (!this.actors.has(a.characterId) || a.ghost) return;
    const cs: Creature[] = [];
    if (p) this.host.creaturesNear(a.realmId, ar.x, ar.y, ar.r, b => { const c = b as Creature; if (!c.dead && !this.petSpared(a, c) && Math.hypot(c.s.x - ar.x, c.s.y - ar.y) <= ar.r + 1e-6 && p.los(ar.x, ar.y, c.s.x, c.s.y)) cs.push(c); });
    const ps = this.othersNear(a, a.realmId, ar.x, ar.y, ar.r, true);   // the PvP law, part 3b
    const gs = this.sideGuardsNear(a, ar.x, ar.y, ar.r);   // BW-07: a side's hired guards, when the caster is sworn to the other side
    const { pool, base } = areaBases(this.SF, sp, i.M, [...cs.map(c => ({ nid: c.nid, dist: Math.hypot(c.s.x - ar.x, c.s.y - ar.y), hp: c.hp })), ...ps.map(o => ({ nid: o.nid, dist: Math.hypot(o.s.x - ar.x, o.s.y - ar.y), hp: o.hp })), ...gs.map(h => ({ nid: h.g.nid, dist: Math.hypot(h.g.s.x - ar.x, h.g.s.y - ar.y), hp: h.g.hp ?? BN.CFG.guardHp }))], this.crng);
    this.event(a.realmId, ar.x, ar.y, { k: 'spell', a: a.nid, t: i.to.nid, id: sp.id, x: Math.round(ar.x * 100) / 100, y: Math.round(ar.y * 100) / 100, r: ar.r, area: cs.length + ps.length + gs.length, pool: pool || undefined });
    if (!cs.length && !ps.length && !gs.length) return;
    for (const h of gs) if (this.bannerGuardOf(a.realmId, h.g.nid)) this.spellOnGuard(a, sp, h, base.get(h.g.nid) ?? 0, i.M, i.E);
    a.lastCombat = this.now;
    for (const c of cs) if (!c.dead) this.spellOnCreature(a, sp, p!, c, base.get(c.nid) ?? 0, i.M, i.E);
    for (const o of ps) if (!o.ghost && this.actors.get(o.characterId) === o) { this.lawTouch(a, o); this.spellOnCharacter(a, sp, o, base.get(o.nid) ?? 0, i.M, i.E); }
  }
  private launch(a: Actor, sp: any, to: Impact['to'], tx: number, ty: number, o: { M: number; E: number; base?: number; mode?: string; back?: boolean; none?: boolean }) {
    if (o.none) { this.event(a.realmId, tx, ty, { k: 'spell', a: a.nid, t: to.nid, id: sp.id, none: true }); return; }
    const imp: Impact = { a, sp, to, at: this.now + (sp.delay || 0), M: o.M, E: o.E, base: o.base, mode: o.mode, back: o.back, lx: tx, ly: ty };
    if (sp.delay) { this.event(a.realmId, a.s.x, a.s.y, { k: 'missile', a: a.nid, t: to.nid, id: sp.id, flight: sp.delay }); this.impacts.push(imp); }
    else this.land(imp);
  }
  private impactsStep() {
    const now = this.now, due = this.impacts.filter(i => i.at <= now); if (!due.length) return;
    this.impacts = this.impacts.filter(i => i.at > now);
    for (const i of due) this.land(i);
  }
  /* one impact (magic.js spellHit): on a creature its ward soaks first (a boss ward at most half), then its hit points; on a
     character (yourself, or a Mindburst's backfire) the damage is a spell's. A target that died, left, or took a stair is missed. */
  private land(i: Impact) {
    const a = i.a, SF = this.SF, MG = SF.MAGERY, sp = i.sp, now = this.now;
    if (i.area) { this.landArea(i); return; }
    const victim: { kind: 'creature' | 'player' | 'guard'; nid: number } = i.back ? { kind: 'player', nid: a.nid } : i.to;
    if (!this.actors.has(a.characterId) || a.ghost && !i.back) return;
    if (victim.kind === 'guard') {   // BW-07: a spell at a side's hired guard (still an enemy of the caster's side when it lands)
      const hg = this.bannerGuardOf(a.realmId, victim.nid); if (!hg || this.sideGuardRefusal(a, hg.side) || Math.hypot(hg.g.s.x - i.lx, hg.g.s.y - i.ly) > 20) return;
      this.spellOnGuard(a, sp, hg, i.base ?? MG.rollBase(sp.id, i.M, this.crng), i.M, i.E, i.mode); return;
    }
    if (victim.kind === 'player') {
      const v = this.byNid.get(victim.nid); if (!v || !v.ch || v.ghost || v.realmId !== a.realmId) return;
      if (!i.back && Math.hypot(v.s.x - i.lx, v.s.y - i.ly) > 20) return;   // took a stair meanwhile
      this.spellOnCharacter(a, sp, v, i.base ?? MG.rollBase(sp.id, i.M, this.crng), i.M, i.E, i.mode, i.back);
      return;
    }
    const t = this.foeOf(a, victim.nid); if (!t) return;   // the PvP law, part 3c: or someone else's pet
    const { p, c } = t; if (Math.hypot(c.s.x - i.lx, c.s.y - i.ly) > 20) return;
    this.spellOnCreature(a, sp, p, c, i.base ?? MG.rollBase(sp.id, i.M, this.crng), i.M, i.E, i.mode);
  }
  /* a spell's impact on a character (magic.js spellHit): its Resisting Spells, the caster's focus; v === a or back: its own spell */
  private spellOnCharacter(a: Actor, sp: any, v: Actor, base: number, M: number, E: number, mode?: string, back?: boolean) {
    const r = spellHit(this.SF, sp, base, { M, E, R: this.SF.SK.value(v.ch, 'resistingspells'), mode }, this.crng, v.ch, this.now);
    this.learned(v, r.learned);
    this.event(v.realmId, v.s.x, v.s.y, { k: 'spell', a: a.nid, t: v.nid, id: sp.id, dmg: r.applied, resisted: r.resisted || undefined, hp: Math.max(0, Math.ceil(v.hp - r.applied)), back: back || undefined });
    if (r.applied > 0) this.damagePlayer(v, r.applied, back || v === a ? 'own spell' : shownName(a.mg as Guise, a.info.name), v === a ? null : a);   // PvP: who harmed it (a murder report)
  }
  /* a spell's impact on a creature (magic.js spellHit): its resist and the caster's focus, its ward first (a boss ward at most half) */
  private spellOnCreature(a: Actor, sp: any, p: Population, c: Creature, base: number, M: number, E: number, mode?: string) {
    const r = spellHit(this.SF, sp, base, { M, E, R: creatureResist(c.d), mode }, this.crng, null, this.now);
    let v = r.applied, ward = 0;
    if (c.ward > 0 && v > 0) { ward = Math.min(c.ward, c.d.boss ? Math.ceil(v * BOSS_WARD_SHARE) : v); v -= ward; c.ward -= ward; if (c.ward <= 0 && c.d.wardEvery) c.wardAt = p.now + c.d.wardEvery; }   // game.js damageMon: a spell meets the ward too
    const hpAfter = Math.max(0, c.hp - v);
    this.event(a.realmId, c.s.x, c.s.y, { k: 'spell', a: a.nid, t: c.nid, id: sp.id, dmg: v, ward: ward || undefined, resisted: r.resisted || undefined, hp: hpAfter, max: c.max });
    if (hpAfter <= 0) this.event(a.realmId, c.s.x, c.s.y, { k: 'death', t: c.nid, by: a.nid, name: c.d.n });
    const x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type;
    const killed = p.hurt(c, v, a);   // even 0 provokes it, as a blow does
    if (killed) { if (a.armed === c.nid) a.armed = 0; this.creatureRemains(a.realmId, type, d, x, y, sect, a.info.name, !!c.practice, a, c.bag); }
    const dr = c.practice; if (killed && dr && dr.owner === a.characterId) this.questHappened(a, { type: 'kill', mon: type, practice: dr.key, wskill: '', ranged: true });   // MP-05-10c: a spell counts for the beacon's crab (no melee drill takes it)
  }
  /* ---------- MP-05-06b: poison and cures ----------
     a cure on a character clears the poison the use state holds (MP-05-03) and gives the second of immunity offline's cure gives;
     on a creature it clears Inflict Poison. 'none': nothing to cure. */
  private cureOn(tp: Actor | null, tc: { p: Population; c: Creature } | null, M: number, bonus: number): 'ok' | 'fail' | 'none' {
    if (tp) {
      const u = this.uses.get(tp.characterId); if (!u || !u.poison) return 'none';
      if (!cureRoll(this.SF, M, u.poison.tier, bonus, this.crng)) return 'fail';
      u.poison = null; u.immune = this.now + 1; return 'ok';
    }
    const c = tc!.c; if (!c.poison) return 'none';
    if (!cureRoll(this.SF, M, c.poison.tier, bonus, this.crng)) return 'fail';
    c.poison = undefined; this.venomed.delete(c); return 'ok';
  }
  /* Circle of Cure (magic.js area_cleanse): everyone living within the spell's radius of the anchor and in sight of it, each with
     its own roll at +0.20; one event names the cured and the failed (the healthy are left out, as offline's quiet cure) */
  private cureArea(a: Actor, sp: any, M: number, x: number, y: number, anchor: number) {
    const p = this.populations.get(a.realmId), r = sp.radius || 2, cured: number[] = [], failed: number[] = [];
    const seen = (bx: number, by: number) => !p || p.los(x, y, bx, by);
    const tally = (nid: number, res: 'ok' | 'fail' | 'none') => { if (res === 'ok') cured.push(nid); else if (res === 'fail') failed.push(nid); };
    const ps: Actor[] = [], cs: Creature[] = [];
    this.host.playersNear(a.realmId, x, y, r, b => { const o = b as Actor; if (o.ch && !o.ghost && Math.hypot(o.s.x - x, o.s.y - y) <= r && seen(o.s.x, o.s.y) && !this.ghAid(a, o)) ps.push(o); });   // a Greenhand's ring passes over a grey or red
    if (p) this.host.creaturesNear(a.realmId, x, y, r, b => { const c = b as Creature; if (!c.dead && Math.hypot(c.s.x - x, c.s.y - y) <= r && seen(c.s.x, c.s.y) && !this.ghAidPet(a, c)) cs.push(c); });   // nor a grey or red's pet (owner 2026-12-17, audit III)
    for (const o of ps) tally(o.nid, this.cureOn(o, null, M, .2));
    for (const c of cs) tally(c.nid, this.cureOn(null, { p: p!, c }, M, .2));
    this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t: anchor, id: sp.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, r, cured, failed });
  }
  /* Inflict Poison (magic.js poisonHit): the tier by Magery, one lower when resisted (a character resists with Resisting Spells, a
     creature with its species' resist). On yourself it is the poison bandages and potions cure (MP-05-03); on a creature it ticks
     on the population's clock (venomStep) and turns the creature on the caster. Spells on other characters wait for the law. */
  private poisonSpell(a: Actor, sp: any, M: number, tp: Actor | null, tc: { p: Population; c: Creature } | null) {
    const SF = this.SF, R = tp ? SF.SK.value(tp.ch, 'resistingspells') : creatureResist(tc!.c.d);
    const r = poisonCast(SF, sp, M, R, this.crng);
    if (tp) {
      this.event(a.realmId, tp.s.x, tp.s.y, { k: 'spell', a: a.nid, t: tp.nid, id: sp.id, poison: r.tier, resisted: r.resisted || undefined });
      if (r.tier) this.poisonOn(tp, r.tier);
      return;
    }
    const { p, c } = tc!;
    if (r.tier) { const np = SF.poisonOnto(c.poison, r.tier, p.now); if (np) { c.poison = { tier: np.tier, ticks: np.ticks, next: np.next, src: a.nid }; this.venomed.add(c); } }
    this.event(a.realmId, c.s.x, c.s.y, { k: 'spell', a: a.nid, t: c.nid, id: sp.id, poison: r.tier, resisted: r.resisted || undefined });
    p.hurt(c, 0, a);   // it turns on the caster, as any spell does (magic.js aggro)
  }
  /* MP-05-06b, Drain Mana and Mana Siphon (magic.ts manaCast): on a creature (none has mana today) the roll is made, the creature
     turns on the caster and nothing moves; on yourself Drain Mana spends your own mana and Mana Siphon moves it nowhere. Other
     characters wait for the law (MP-07-00). Everyone in view hears spell { a, t, id, mana: n, resisted?, none? }. */
  private manaSpell(a: Actor, sp: any, M: number, tp: Actor | null, tc: { p: Population; c: Creature } | null) {
    const SF = this.SF, R = tp ? SF.SK.value(tp.ch, 'resistingspells') : creatureResist(tc!.c.d);
    const room = Math.max(0, SF.maxMana(a.ch) - a.mana);
    const r = manaCast(SF, sp, M, R, this.crng, tp ? Math.floor(tp.mana) : undefined, room);
    if (tp && r.n > 0) { tp.mana = Math.max(0, tp.mana - r.n); if (sp.effect === 'mana_transfer') a.mana = Math.min(SF.maxMana(a.ch), a.mana + r.n); tp.dirty = true; a.dirty = true; }
    const s = tp ? tp.s : tc!.c.s;
    this.event(a.realmId, s.x, s.y, { k: 'spell', a: a.nid, t: tp ? tp.nid : tc!.c.nid, id: sp.id, mana: r.n, resisted: r.resisted, none: r.none });
    if (tc) tc.p.hurt(tc.c, 0, a);   // it turns on the caster (magic.js aggro)
  }
  /* MP-05-06b, Paralyzing Bind (magic.ts bindCast): holds a creature where it stands (rootUntil on its population's clock, as a
     Paralyzing Blow or a Wall of Paralysis), or yourself; bosses and the freshly freed are immune. Everyone in view hears
     spell { a, t, id, bound: s, immune? }. */
  private bindSpell(a: Actor, sp: any, M: number, tp: Actor | null, tc: { p: Population; c: Creature } | null) {
    const SF = this.SF;
    if (tp) {
      const r = bindCast(SF, M, SF.SK.value(tp.ch, 'resistingspells'), true, false, tp.mg, this.now);
      if (r.dur > 0) tp.rootUntil = Math.max(tp.rootUntil || 0, this.now + r.dur);
      this.event(a.realmId, tp.s.x, tp.s.y, { k: 'spell', a: a.nid, t: tp.nid, id: sp.id, bound: Math.round(r.dur * 100) / 100, immune: r.immune, held: r.held });
      return;
    }
    const { p, c } = tc!, r = bindCast(SF, M, creatureResist(c.d), false, !!c.d.boss, this.creatureMg(c), p.now);
    if (r.dur > 0) { c.rootUntil = Math.max(c.rootUntil || 0, p.now + r.dur); c.speed = 0; }
    this.event(a.realmId, c.s.x, c.s.y, { k: 'spell', a: a.nid, t: c.nid, id: sp.id, bound: Math.round(r.dur * 100) / 100, immune: r.immune, held: r.held });
    p.hurt(c, 0, a);   // it turns on the caster (magic.js aggro)
  }
  /* poison ticks on creatures (game.js: SF.POISON[tier] every SF.POISON_GAP s, SF.POISON_TICKS times), credited to the caster
     while the caster is still in the realm; told as combat { k: 'wound', why: 'poison' } */
  private venomStep() {
    const SF = this.SF;
    for (const c of this.venomed) {
      const p = this.populations.get(c.realmId), v = c.poison; if (c.dead || !p || !v) { c.poison = undefined; this.venomed.delete(c); continue; }
      if (p.now < v.next) continue;
      v.next = p.now + SF.POISON_GAP; const src = this.byNid.get(v.src);
      this.woundCreature(src && src.kind === 'player' && src.realmId === c.realmId ? src : null, p, c, SF.POISON[v.tier] || 0, 'poison');
      if (c.dead || --v.ticks <= 0) { c.poison = undefined; this.venomed.delete(c); }
    }
  }
  /* ---------- MP-05-06b: boons and hexes (magic.ts applyStats / armorBoon / effectiveStats) ----------
     A character's statuses live on its casting state (a.mg, world clock), a creature's on c.mg (its population's clock). Everyone in
     view hears spell { a, t, id, stat: [stats], amt: ±A, dur } (none: nothing stronger took), spell { a, t, id, armor, dur } for a
     ward, and for the areas spell { a, t: anchor, id, x, y, r, hexed | warded: [nid], amt | armor, dur }. The character whose stats
     changed hears combat { k: 'status', ... } (magic.ts statusOf). */
  private creatureMg(c: Creature) { return c.mg || (c.mg = {}); }
  /* SBX-15: a creature's species as its blows read it: under Discordance its attack, defence, armour and damage are lower (bard.ts) */
  private dv(c: Creature): Species {
    const d = c.pet && !c.summon ? this.SF.SK.petGrown(this.SF.SK.petBase(c.d, c.q), c.pet.gr) as Species : c.d;   // a pet's grade (SK.PET_QUALITY, owner 12-19) and its own training (SK.PET_GROW); a wild one fights as its kind
    const g = c.discord; if (!g) return d;
    const p = this.populations.get(c.realmId); if (!p || p.now >= g.until) { c.discord = undefined; return d; }
    return discordSpecies(this.SF, d, g.pct);
  }
  /* ---------- pets that grow (src/skills.js SK.PET_GROW, docs/design/PET_TRAINING.md) ----------
     A blow between a pet (never a summon) and a worthy wild creature (not a pet, summon or practice creature; at least half as hard)
     is a chance for the pet to learn: its swing teaches fighting, its blow that lands tactics, the foe's swing defence, the foe's
     blow that lands and leaves it alive toughness. The owner hears combat { k: 'pet', ph: 'grew', t, line, msg }. */
  private petGrowFoe(pc: Creature, foe: Creature): boolean {
    return !!pc.pet && !pc.summon && !pc.dead && !foe.pet && !foe.summon && !foe.practice && this.SF.SK.growWorthy(pc.d, foe.d);
  }
  private petGrow(pc: Creature, line: 'a' | 'd' | 't' | 'h') {
    const SF = this.SF, pt = pc.pet!, b = SF.SK.petBase(pc.d, pc.q) as Species, n = SF.SK.growTry(pt, b, line, this.now, this.crng); if (!n) return;   // 20 % on its grade's numbers
    if (line === 'h') { pc.max = b.hp + (pt.gr!.h || 0); pc.hp = Math.min(pc.max, pc.hp + n); }
    this.stats.petsGrew++;
    const a = this.actors.get(pt.owner); if (!a) return; a.dirty = true;
    this.sink(a, 'combat', { k: 'pet', ph: 'grew', t: pc.nid, line, msg: SF.SK.GROW_LINE('your ' + pc.d.n.toLowerCase(), line) });
  }
  private blowMods(c: Creature, a: Actor) {
    const p = this.populations.get(c.realmId), pn = p ? p.now : 0, SF = this.SF;
    return { acc: monAcc(SF, c.mg, pn), mul: monRawMul(SF, c.mg, pn), ar: wardOf(a.mg, this.now) };
  }
  private boon(a: Actor, sp: any, M: number, tp: Actor | null, tc: { p: Population; c: Creature } | null, x: number, y: number) {
    const SF = this.SF, MG = SF.MAGERY, g = tp ? tp.mg : this.creatureMg(tc!.c), now = tp ? this.now : tc!.p.now, t = tp ? tp.nid : tc!.c.nid;
    const dur = boonSecs(SF, M);
    if (sp.effect === 'armor_boon') this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t, id: sp.id, armor: armorBoon(SF, g, M, now), dur });
    else { const A = MG.A(M), took = applyStats(SF, g, sp.stats, A, now + dur); this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t, id: sp.id, stat: [...sp.stats], amt: A, dur, none: took ? undefined : true }); }
    if (tp) this.restat(tp, true);
  }
  private hex(a: Actor, sp: any, M: number, tp: Actor | null, tc: { p: Population; c: Creature } | null) {
    const SF = this.SF, A = SF.MAGERY.A(M), R = tp ? SF.SK.value(tp.ch, 'resistingspells') : creatureResist(tc!.c.d), dur = hexSecs(SF, M, R);
    const g = tp ? tp.mg : this.creatureMg(tc!.c), now = tp ? this.now : tc!.p.now, s = tp ? tp.s : tc!.c.s;
    const took = applyStats(SF, g, sp.stats, -A, now + dur);
    this.event(a.realmId, s.x, s.y, { k: 'spell', a: a.nid, t: tp ? tp.nid : tc!.c.nid, id: sp.id, stat: [...sp.stats], amt: -A, dur, none: took ? undefined : true });
    if (tp) this.restat(tp, true); else tc!.p.hurt(tc!.c, 0, a);   // a hexed creature turns on the caster (magic.js aggro)
  }
  /* Mass Malison (magic.js stat_penalty_area): every creature and every other character (the PvP law, part 3b: each an attack under
     the law; never a Greenhand) within the radius of the anchor and in its sight, each with its own duration by its resist; the
     caster is left out, as offline */
  private hexArea(a: Actor, sp: any, M: number, x: number, y: number, anchor: number) {
    const SF = this.SF, p = this.populations.get(a.realmId), r = sp.radius || 2, A = SF.MAGERY.A(M), hexed: number[] = [], cs: Creature[] = [];
    if (p) this.host.creaturesNear(a.realmId, x, y, r, b => { const c = b as Creature; if (!c.dead && !this.petSpared(a, c) && Math.hypot(c.s.x - x, c.s.y - y) <= r && p.los(x, y, c.s.x, c.s.y)) cs.push(c); });
    for (const c of cs) { applyStats(SF, this.creatureMg(c), sp.stats, -A, p!.now + hexSecs(SF, M, creatureResist(c.d))); hexed.push(c.nid); }
    const ps = this.othersNear(a, a.realmId, x, y, r, true);
    for (const o of ps) { this.lawTouch(a, o); applyStats(SF, o.mg, sp.stats, -A, this.now + hexSecs(SF, M, SF.SK.value(o.ch, 'resistingspells'))); hexed.push(o.nid); }
    this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t: anchor, id: sp.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, r, hexed, amt: -A });
    for (const o of ps) this.restat(o, true);
    for (const c of cs) if (!c.dead) p!.hurt(c, 0, a);
  }
  /* Circle of Protection (magic.js area_armor_boon): every living character and pet within the radius of the anchor and in its sight */
  private protectArea(a: Actor, sp: any, M: number, x: number, y: number, anchor: number) {
    const SF = this.SF, p = this.populations.get(a.realmId), r = sp.radius || 3, warded: Actor[] = [];
    this.host.playersNear(a.realmId, x, y, r, b => { const o = b as Actor; if (o.ch && !o.ghost && Math.hypot(o.s.x - x, o.s.y - y) <= r && (!p || p.los(x, y, o.s.x, o.s.y)) && !this.ghAid(a, o)) warded.push(o); });   // a Greenhand's ring passes over a grey or red
    const pets: Creature[] = [];   // MP-05-07c: magic.js livingNear(e.kind !== 'mon'): the pets inside are warded too, never a wild creature
    if (p) this.host.creaturesNear(a.realmId, x, y, r, b => { const c = b as Creature; if (!c.dead && c.pet && Math.hypot(c.s.x - x, c.s.y - y) <= r && p.los(x, y, c.s.x, c.s.y) && !this.ghAidPet(a, c)) pets.push(c); });   // nor a grey or red's pet (owner 2026-12-17, audit III)
    let v = 0; for (const o of warded) { v = armorBoon(SF, o.mg, M, this.now); this.restat(o, true); }
    for (const c of pets) v = armorBoon(SF, this.creatureMg(c), M, p!.now);
    this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t: anchor, id: sp.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, r, warded: [...warded.map(o => o.nid), ...pets.map(c => c.nid)], armor: v || SF.MAGERY.armorBonus(M), dur: boonSecs(SF, M) });
  }
  /* ---------- MP-05-06b: Conjure Rations, Night Sight, Restore Life (provisions.ts) ----------
     Conjure Rations: one ration into the pack (a full pack refuses and the spell stays held), journaled 'spell.provision' and saved
     at once with the items; everyone in view sees spell { a, t, id, food }. Night Sight: the recipient's timer (status night: s left);
     everyone in view sees spell { a, t, id, night: seconds } (0 on a creature: nothing happens to it, as offline). Restore Life: a
     ghost within 2 m and in sight comes back where it stands (restore: the 'res' event, by the caster); spell { a, t, id, res: 1 }. */
  private conjureRations(a: Actor, sp: any): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg;
    const r = conjureRation(SF, a.ch, this.crng); if (!r.ok) return r.why + ' The spell is still held.';
    g.held = null; g.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t: a.nid });
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'spell.provision', items: [{ def: r.def, qty: 1, to: a.characterId }], detail: { spell: sp.id } });
    this.inventoryChanged(a, true);   // stamps the ration (its sid) and saves at once, with the journal row
    this.event(a.realmId, a.s.x, a.s.y, { k: 'spell', a: a.nid, t: a.nid, id: sp.id, food: r.def });
    return null;
  }
  private nightSight(a: Actor, sp: any, M: number, tp: Actor | null, x: number, y: number, t: number) {
    let d = 0; if (tp) { d = castNightSight(this.SF, tp.mg as Sight, M, this.now); this.restat(tp, true); }
    this.event(a.realmId, x, y, { k: 'spell', a: a.nid, t, id: sp.id, night: d });
  }
  /* MP-05-06b, Veiled Identity and Borrowed Form (guise.ts): on yourself only. Everyone in view sees spell { a, t: a, id, guise: 1 }
     (the puff and the sound) and look { t, name, form } (the name and the shape they now see: form null is the character's own);
     the caster's status carries disguise { name, left } and form { type, left }. A shape that is not one of MG.FORMS keeps the
     spell held. */
  private guise(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg as Guise, M = SF.SK.value(a.ch, 'magery');
    let type = '';
    if (sp.effect === 'transformation') { const f = formOf(SF, g, cmd.form); if (!f) return `Choose a shape: ${MG.FORMS.join(', ')}. The spell is still held.`; type = f; }
    a.mg.held = null; a.mg.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t: a.nid });
    if (SF.DISGUISE.worn(g)) { g.disguise = undefined; this.sink(a, 'combat', { k: 'disguise', ph: 'spell', msg: SF.DISGUISE.LINES.spell }); }   // SBX-6: either spell takes the place of a kit's face (no shape over a kit's face)
    const dur = sp.effect === 'disguise' ? castDisguise(SF, g, M, this.now, this.crng).dur : castForm(SF, g, M, this.now, type);
    this.restat(a, true); this.lookOut(a);   // the caster's status first: the page names the guise when the spell lands
    this.event(a.realmId, a.s.x, a.s.y, { k: 'spell', a: a.nid, t: a.nid, id: sp.id, guise: 1, dur });
    return null;
  }
  /* SBX-6, disguise kits (src/disguise.js SF.DISGUISE; docs/design/DISGUISE_KITS.md): a use of a kit in the pack puts on a borrowed
     name and face for SF.DISGUISE.DUR seconds (the same mg.disguise Veiled Identity sets, marked kit, with the changed look), the last
     use spends the kit (journaled like a potion used, no gold). Refused to a ghost, a Greenhand, a criminal, a standard bearer, a
     borrowed shape and anyone in a fight. Notoriety, counts, bounties, kill credit and bodies stay the character's own. Everyone in
     view sees look { t, name, form, look }; the wearer hears combat { k: 'disguise', ph, msg } and its status carries the face. */
  private disguiseOp(a: Actor, op: string, sid?: string): string | null {
    const SF = this.SF, K = SF.DISGUISE, g = a.mg as Guise;
    if (op === 'undisguise') { if (!K.worn(g)) return K.LINES.none; this.kitSlip(a, 'off'); return null; }
    const kit = sid ? a.ch.pack.items.find((i: any) => i.sid === sid) : null;
    const BB = this.bannerBooks.get(a.realmId), real = a.info.name.toLowerCase();
    const taken = (n: string) => { const l = n.toLowerCase(); for (const o of this.actors.values()) if (o !== a && o.realmId === a.realmId && (o.info.name.toLowerCase() === l || shownName(o.mg as Guise, o.info.name).toLowerCase() === l)) return true; return l === real; };
    const crim = this.lawOf(a.realmId).flagged(a.characterId, this.now);   // a red with a live criminal flag is a criminal here too (review M3)
    const r = K.wear(a.ch.pack, kit, { ghost: !!a.ghost, greenhand: GH.active(a.gh), noto: crim ? 'criminal' : this.notoOf(a), bearer: !!(BB && BB.carried(a.characterId)), hidden: !!(a.hidden || a.hiding),
      form: !!g.form, fighting: this.now - (a.lastCombat ?? -1e9) < K.FIGHT_S, real: a.info.name, look: a.info.appearance, taken }, () => crypto.randomInt(0, 0x100000000) / 0x100000000);   // its own unpredictable stream, never the combat one (review M2)
    if (!r.ok) return r.reason;
    if (r.gone) this.moved.push({ sid: kit.sid, def: K.ID, qty: 1, from: a.characterId });
    g.disguise = K.state(r, this.now); this.stats.disguises++;
    this.inventoryChanged(a, true);
    this.restat(a, true); this.lookOut(a);
    this.event(a.realmId, a.s.x, a.s.y, { k: 'spell', a: a.nid, t: a.nid, id: 'disguise_kit', guise: 1, dur: r.dur });   // the puff others see
    this.sink(a, 'combat', { k: 'disguise', ph: 'on', msg: K.LINES.worn(r.name, r.left) });
    return null;
  }
  /* SBX-6: a kit's disguise ends early (why: 'off', 'attack', 'guard', 'standard'); the spell's borrowed name is left alone */
  private kitSlip(a: Actor, why: string) {
    const K = this.SF.DISGUISE, g = a.mg as Guise; if (!a.ch || !K || !K.worn(g)) return;
    g.disguise = undefined; this.stats.disguiseSlips++;
    this.lookOut(a); this.restat(a, true);
    this.sink(a, 'combat', { k: 'disguise', ph: why, msg: K.LINES[why] || K.LINES.off });
  }
  /* the name and shape everyone in view now sees (a guise begins or ends) */
  private lookOut(a: Actor) { this.event(a.realmId, a.s.x, a.s.y, Object.assign({ k: 'look', t: a.nid }, guiseLook(a.mg as Guise, a.info.name, a.info.appearance))); }
  private restoreLife(a: Actor, sp: any, tp: Actor | null): string | null {
    const MG = this.SF.MAGERY, pop = this.populations.get(a.realmId);
    const d = tp ? Math.hypot(tp.s.x - a.s.x, tp.s.y - a.s.y) : 0, sight = !tp || !pop || pop.los(a.s.x, a.s.y, tp.s.x, tp.s.y);
    const why = restoreRefusal(tp && tp !== a ? { ghost: tp.ghost, character: !!tp.ch } : null, d, sp.range || 2, sight); if (why) return why;
    const t = tp!; a.mg.held = null; a.mg.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t: t.nid });
    this.event(a.realmId, t.s.x, t.s.y, { k: 'spell', a: a.nid, t: t.nid, id: sp.id, res: 1 });
    this.restore(t, shownName(a.mg as Guise, a.info.name));
    return null;
  }
  /* ---------- MP-05-06b: the wards (wards.ts) ----------
     Everyone in view hears spell { a, t: a, id, rebound: pool, dur } or spell { a, t: a, id, mirror: true }; the caster's status
     (combat { k: 'status' }) carries rebound { pool, left } and mirror (gone: spent, run out or used). A soaked blow is told on the hit as absorbed; what goes back
     to the striker is a wound { why: 'rebound' }. */
  private ward(a: Actor, sp: any, M: number) {
    const w = castWard(this.SF, a.mg as Wards, sp, M, this.now);
    this.event(a.realmId, a.s.x, a.s.y, { k: 'spell', a: a.nid, t: a.nid, id: sp.id, rebound: w.pool, dur: w.dur, mirror: w.mirror });
    this.restat(a, true);
  }
  private rebound(a: Actor, c: Creature, rb: NonNullable<BlowResult['rebound']>) {
    const p = this.populations.get(c.realmId);
    if (rb.recoil > 0 && p && !c.dead) this.woundCreature(a, p, c, rb.recoil, 'rebound');   // the retaliation cannot trigger another ward
    this.restat(a, true);
  }
  /* magic.js recomputeStats: the effective stats from the natural ones and the live channels; pools never fill on a higher cap and
     clamp down on a lower one (a living character keeps at least 1 HP); the movement context follows the stats */
  private restat(a: Actor, tell = false) {
    const SF = this.SF, r = effectiveStats(SF, a.ch, a.mg, this.now); if (!r.changed && !tell) return;
    a.hp = Math.min(a.hp, SF.maxHp(a.ch)); if (!a.ghost) a.hp = Math.max(1, a.hp);
    a.s.stam = Math.min(a.s.stam, SF.maxStam(a.ch)); a.mana = Math.min(a.mana, SF.maxMana(a.ch));
    const gh = a.ctx.ghost; a.ctx = Object.assign(MV.ctxFor(SF, a.ch), { ghost: gh }); a.dirty = true; a.changed = true;
    this.sink(a, 'combat', Object.assign(statusOf(SF, a.ch, a.mg, this.now), wardStatus(a.mg as Wards, this.now), sightStatus(a.mg as Sight, this.now), guiseStatus(a.mg as Guise, this.now), { rose: r.rose || undefined }));
  }
  /* ---------- MP-05-06b: active meditation (server/src/world/meditation.ts, game.js meditate) ----------
     cast { op: 'meditate' } tries it: refused (a combat refusal) before the check, else 5 s to the next try and the Meditation check
     against how empty the mana is. The character hears combat { k: 'meditate', ph: 'begin' | 'fail' | 'stop', msg? }; the trance
     doubles mana regeneration (capped) once settled and ends on a step, a blow, a spell prepared, hiding, death or full mana. */
  private meditate(a: Actor): string | null {
    const SF = this.SF, md = a.mg as Meditation, now = this.now;
    const no = refuseMeditate(SF, a.ch, a.mana, md, now, a.ghost); if (no) return no;
    md.medReady = now + SF.SK.MED.delay;
    if (a.hidden) this.reveal(a, REVEAL.skill);   // game.js useAbilityReveal('meditate')
    let ok = false, blocked = false;
    const why = this.command(a.characterId, () => {
      const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], w = medWindow(SF, ch, a.mana);
      const r = SF.SK.check(ch, 'meditation', w[0], w[1], { rng: this.rng, now, locks: ch.statLocks }); note(SF, ch, before, 'meditation', r.learn, learned);
      if (learned.length) this.learned(a, learned);
      ok = !!r.success; blocked = ok && armourBlocks(SF, ch); return null;
    });
    if (why) return why;
    if (!ok) { this.sink(a, 'combat', { k: 'meditate', ph: 'fail', msg: MED_LINES.fail }); return null; }
    if (blocked) { this.sink(a, 'combat', { k: 'meditate', ph: 'fail', msg: MED_LINES.armour }); return null; }
    md.med = { t0: now, x0: a.s.x, y0: a.s.y }; this.stats.meditations++;
    this.sink(a, 'combat', { k: 'meditate', ph: 'begin', msg: MED_LINES.begin });
    return null;
  }
  private endMeditate(a: Actor, why: string | null) { const md = a.mg as Meditation; if (!md.med) return; md.med = null; this.sink(a, 'combat', why ? { k: 'meditate', ph: 'stop', msg: why } : { k: 'meditate', ph: 'stop' }); }
  /* MP-05-06b: item { op: 'learn', item } (magic.js mlearn): the chosen scroll into the first spellbook in the pack; the scroll is
     used up (journaled 'item.learn' with what it took) and the book saved with its spells */
  private learnScroll(a: Actor, sid?: string): string | null {
    const ch = a.ch, it = sid ? ch.pack.items.find((i: any) => i.sid === sid) : null;
    const r = learnRefusal(this.SF, ch, it); if (typeof r === 'string') return r;
    this.useUp(a, it); r.book.spells = (r.book.spells || []).concat(r.sp.id).sort();
    this.inventoryChanged(a, true);
    this.sink(a, 'combat', { k: 'learned', id: r.sp.id, msg: `${r.sp.n} is written into your spellbook.` });
    return null;
  }
  /* UOR-1c, dye tubs (src/dyebooks.js SF.DYE): a pot of dye poured into a tub is used up (journaled like a potion used, no gold),
     a use of the tub dyes one cloth piece (worn or carried: the look is resent when a worn piece changes), and washing takes the
     dye off. The page hears combat { k: 'dye', op, msg } and the inventory. */
  private dyeOp(a: Actor, op: string, sid?: string, into?: string): string | null {
    const SF = this.SF, D = SF.DYE, ch = a.ch, inPack = (s?: string) => s ? ch.pack.items.find((i: any) => i.sid === s) : null;
    const worn = (s?: string) => s ? Object.values(ch.equip).find((i: any) => i && i.sid === s) : null;
    if (op !== 'dyepour') { const t: any = inPack(sid) || worn(sid); if (t && BN.swornOf(t, this.bannerOf(a.realmId).now())) return 'A sworn piece keeps its side\'s colours.'; }   // BW-08
    let msg: string, lookChanged = false;
    if (op === 'dyepour') {
      const pot = inPack(sid), r = D.pour(ch.pack, inPack(into), pot); if (!r.ok) return r.reason;
      this.moved.push({ sid: pot.sid, def: r.pot, qty: 1, from: a.characterId }); msg = `You pour ${r.hue.n.toLowerCase()} into the tub (${r.uses} uses).`;
    } else if (op === 'dye') {
      const it: any = inPack(sid) || worn(sid), r = D.apply(ch.pack, inPack(into), it); if (!r.ok) return r.reason;
      lookChanged = !!worn(sid); msg = `The ${SF.ITEMS[it.id].n.toLowerCase()} takes the ${r.hue.n.toLowerCase()} dye (${r.left} use${r.left === 1 ? '' : 's'} left in the tub).`;
    } else {
      const it: any = inPack(sid) || worn(sid), r = D.wash(ch.pack, it); if (!r.ok) return r.reason;
      lookChanged = !!worn(sid); msg = `You wash the dye out of the ${SF.ITEMS[it.id].n.toLowerCase()}.`;
    }
    this.inventoryChanged(a, true, lookChanged);
    this.sink(a, 'combat', { k: 'dye', op, msg });
    return null;
  }
  /* CRAFT-09, potion kegs (src/alchemy.js SF.ALCH): a potion stack poured into a keg of one kind, one quality and one maker (the vials
     come back), and potions drawn out one empty vial each. The potions stay the character's (inside the keg's properties), so
     nothing is journaled as used up; the page hears combat { k: 'keg', op, msg } and the inventory. */
  private kegOp(a: Actor, op: string, sid?: string, into?: string, qty?: number): string | null {
    const SF = this.SF, K = SF.ALCH, ch = a.ch, inPack = (s?: string) => s ? ch.pack.items.find((i: any) => i.sid === s) : null, cap = SF.EQ.capFor(ch);
    let msg: string;
    if (op === 'kegfill') { const r = K.kegFill(ch.pack, inPack(into), inPack(sid), cap); if (!r.ok) return r.reason; msg = `You pour ${r.moved} into the keg (${r.n} of ${K.KEG_CAP}).`; }
    else { const r = K.kegDraw(ch.pack, inPack(sid), qty, cap); if (!r.ok) return r.reason; msg = `You draw ${r.moved} ${SF.ITEMS[r.pot].n.toLowerCase()} from the keg (${r.n} left).`; }
    this.inventoryChanged(a, true);
    this.sink(a, 'combat', { k: 'keg', op, msg });
    return null;
  }
  /* UOR-9b, writable books (src/dyebooks.js SF.BOOK): write a page, set the title, sign. The rules clean and cut every text (control
     and bidirectional characters out, at most 14 lines and 400 characters a page); a signed book is locked for good. The page hears
     combat { k: 'book', op, msg } and the inventory (the text is an item property, saved with the book). */
  private bookOp(a: Actor, op: string, sid?: string, page?: number, text?: string): string | null {
    const SF = this.SF, B = SF.BOOK, ch = a.ch, book = sid ? ch.pack.items.find((i: any) => i.sid === sid) : null; let msg: string;
    if (op === 'bookwrite') { const r = B.write(ch.pack, book, page, text); if (!r.ok) return r.reason; msg = r.pages > r.page ? `Page ${r.page + 1} is written.` : 'The page is taken out.'; }
    else if (op === 'booktitle') { const r = B.setTitle(ch.pack, book, text); if (!r.ok) return r.reason; msg = r.title ? `The book is titled "${r.title}".` : 'The title is rubbed out.'; }
    else { const r = B.sign(ch.pack, book, a.info.name); if (!r.ok) return r.reason; msg = `You sign the book "${B.title(book)}". It can never be changed now.`; }
    this.inventoryChanged(a, true);
    this.sink(a, 'combat', { k: 'book', op, msg });
    return null;
  }
  /* UOR-1b, rune tomes (magic.js ACT.mtomeadd / mtomeout / mtomecharge; rules MG.tomeAdd / tomeTake / tomeCharge): a marked rune
     into a tome (the rune is used up), an entry out as a marked rune (a new item, within the carrying limits), Recall scrolls bound
     in as charges (used up). What is used up or made is journaled like a scroll learned (no gold); the tome is saved with its runes
     and charges as item properties. The page hears combat { k: 'tome', op, msg } and the inventory. */
  private tomeOp(a: Actor, op: string, sid?: string, into?: string, entry?: number): string | null {
    const SF = this.SF, MG = SF.MAGERY, ch = a.ch, inPack = (s?: string) => s ? ch.pack.items.find((i: any) => i.sid === s) : null;
    let msg: string;
    if (op === 'tomeadd') {
      const rune = inPack(sid), tome = inPack(into), mark = rune && rune.mark ? { sid: rune.sid, def: rune.id } : null;
      const r = MG.tomeAdd(ch.pack, tome, rune); if (!r.ok) return r.reason;
      this.moved.push({ sid: mark!.sid, def: mark!.def, qty: 1, from: a.characterId }); msg = `The rune for ${r.name} goes into the tome.`;
    } else if (op === 'tomeout') {
      const tome = inPack(sid), r = MG.tomeTake(ch.pack, tome, entry ?? -1, SF.EQ.capFor(ch)); if (!r.ok) return r.reason;
      this.moved.push({ def: 'rune', qty: 1, to: a.characterId }); msg = `You take the rune for ${r.name} out of the tome.`;
    } else {
      const tome = inPack(sid), r = MG.tomeCharge(ch.pack, tome); if (!r.ok) return r.reason;
      this.moved.push({ def: r.scroll, qty: r.n, from: a.characterId }); msg = `${r.n} scroll${r.n === 1 ? '' : 's'} bound into the tome (${MG.tomeCharges(tome)} charges).`;
    }
    this.inventoryChanged(a, true);
    this.sink(a, 'combat', { k: 'tome', op, msg });
    return null;
  }
  /* game.js interruptPrep: half the mana (rounded up) is spent, the rest comes back; nothing else was taken yet */
  private interrupt(a: Actor, why: string) {
    const g = a.mg, pr = g.prep; if (!pr) return; const MG = this.SF.MAGERY, c = MG.interruptCost(pr.mp);
    g.prep = null; g.readyAt = this.now + MG.RECOVERY;
    a.mana = Math.min(this.SF.maxMana(a.ch), a.mana + pr.mp - c); a.dirty = true;
    this.sink(a, 'combat', { k: 'spell', ph: 'interrupted', id: pr.id, reason: why, cost: c });
    this.event(a.realmId, a.s.x, a.s.y, { k: 'fizzle', a: a.nid });
  }
  /* one tick of a character's magic: mana comes back (once a second), a preparation drifts, ends, or a held spell fades */
  private magicStep(a: Actor) {
    if (!a.ch) return; const SF = this.SF, MG = SF.MAGERY, g = a.mg, now = this.now;
    if (a.ghost) { g.prep = null; g.held = null; (g as Meditation).med = null; const w = clearWards(g as Wards), ns = clearSight(g as Sight), gu = clearGuise(g as Guise); if (gu) this.lookOut(a); if (g.mods || g.armor || w || ns || gu) { g.mods = undefined; g.armor = null; this.restat(a, w || ns || gu); } return; }   // death ends every boon, hex and ward (magic.js magicTick)
    if (g.mods || g.armor || a.ch.base) this.restat(a);   // MP-05-06b: a boon or hex runs out
    if ((g as Wards).reactive && wardsExpire(g as Wards, now)) this.restat(a, true);   // Rebounding Armor's 120 s are over (the status says so)
    if ((g as Sight).night !== undefined && sightExpires(g as Sight, now)) this.restat(a, true);   // MP-05-06b: Night Sight ran out
    if (a.veil && (!a.hidden || veilBroken(a.veil, now, a.s.x, a.s.y, !!a.armed))) this.endVeil(a, VEIL_LINES.ends);   // MP-05-06b: the veil's time is up, or it moved (a stair, a travel spell) or armed
    if (((g as Guise).disguise || (g as Guise).form) && guiseExpires(g as Guise, now).length) { this.lookOut(a); this.restat(a, true); }   // MP-05-06b: a borrowed name or shape ran out
    if (this.tick % MAGIC.regenEvery === 0) {
      const mx = SF.maxMana(a.ch), md = g as Meditation;
      if (a.mana < mx) { const b = Math.floor(a.mana); a.mana = Math.min(mx, a.mana + manaRegen(SF, a.ch, MAGIC.regenEvery * MV.STEP, medActive(SF, md, now))); if (Math.floor(a.mana) !== b) a.dirty = true; } else if (a.mana > mx) a.mana = mx;
      if (md.med && a.mana >= mx) this.endMeditate(a, MED_LINES.peace);   // game.js: full mana ends the trance
    }
    if (g.held && now >= g.held.until) { const id = g.held.id; g.held = null; g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'faded', id }); }
    const pr = g.prep; if (!pr) return;
    const sp = MG.SPELL[pr.id];
    if (!sp.walk && Math.hypot(a.s.x - pr.x0, a.s.y - pr.y0) > SF.PREP_DRIFT) { this.interrupt(a, 'You moved and lost your spell preparation.'); return; }
    if (now < pr.t1) return;
    const ch0 = pr.charge;
    if (ch0) {   // UOR-1b: a tome's charge: never fizzles, teaches nothing; spent only when the recall can go
      g.prep = null; const MG2 = SF.MAGERY; let tome: any = null, pk: any = a.ch.pack, lib: House | null = null, why: string | null = null;
      if (ch0.house !== undefined) {   // SBX-2: a house's rune library: still there and still open to this character, and nobody else's spend of it unsaved
        const L = this.libraryTome(a, ch0.house, ch0.tome);
        if ('why' in L) why = L.why; else if (this.houseBusy(L.h, L.sid, a)) why = 'The rune library is busy. Try again in a moment.'; else { tome = L.it; pk = { items: [tome] }; lib = L.h; }
      } else tome = a.ch.pack.items.find((i: any) => i.sid === ch0.tome && i.id === 'rune_tome');
      why = why || MG2.chargeRefusal(pk, tome, ch0.entry);
      if (why) { g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'interrupted', id: sp.id, reason: why, cost: 0 }); return; }
      g.held = { id: sp.id, scroll: true, until: now + MG.HOLD };
      const res = this.release(a, lib ? { op: 'release', rune: ch0.tome, entry: ch0.entry, house: ch0.house } : { op: 'release', rune: ch0.tome, entry: ch0.entry });
      if (res !== null) { g.held = null; g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'interrupted', id: sp.id, reason: res.replace(' The spell is still held.', ''), cost: 0 }); return; }
      tome.charges = MG2.tomeCharges(tome) - 1;
      if (lib) this.houseTouch(lib, ch0.tome, a);   // SBX-2: the library's new count goes with this character's next write
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'spell.charge', items: [], detail: lib ? { spell: sp.id, tome: ch0.tome, left: tome.charges, house: lib.id } : { spell: sp.id, tome: ch0.tome, left: tome.charges } });
      this.inventoryChanged(a, true);
      return;
    }
    const wd = pr.wand;
    if (wd) {   // UOR-7: a wand's or a charm's charge: never fizzles, teaches nothing; spent now, journaled with what is left
      g.prep = null; const ML = SF.MAGIC_LOOT, it = ML.find(a.ch, wd.sid, 'sid'), why = ML.useRefusal(a.ch, it);
      if (why) { g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'interrupted', id: sp.id, reason: why, cost: 0 }); return; }
      it.charm.c -= 1;
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'spell.wand', items: [], detail: { spell: sp.id, item: wd.sid, def: it.id, left: it.charm.c } });
      this.inventoryChanged(a, true);
      g.held = { id: sp.id, scroll: true, until: now + MG.HOLD, pow: it.charm.p };
      this.sink(a, 'combat', { k: 'spell', ph: 'held', id: sp.id, hold: MG.HOLD });
      if (wd.self) this.cast(a.characterId, { op: 'release', nid: a.nid });   // a worn charm goes off on its wearer (magic.js wandEnds)
      return;
    }
    /* the preparation ends: the reagents (or the scroll) are taken now, fizzle or not */
    const items = prepItems(sp, pr.scroll), miss = items.filter((r: string) => !SF.count(a.ch.pack, r));
    if (miss.length) { this.interrupt(a, 'Your reagents are gone: ' + miss.map((r: string) => SF.ITEMS[r].n).join(', ') + '.'); return; }
    g.prep = null;
    for (const r of items) SF.removeQty(a.ch.pack, r, 1);
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'spell.cast', items: items.map((r: string) => ({ def: r, qty: 1, from: a.characterId })), detail: { spell: sp.id } });
    this.inventoryChanged(a, true);
    const r = prepEnds(SF, a.ch, sp, pr.scroll, this.crng, now);
    this.learned(a, r.learned);
    if (!r.ok) { g.readyAt = now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'fizzle', id: sp.id, scroll: pr.scroll || undefined }); this.event(a.realmId, a.s.x, a.s.y, { k: 'fizzle', a: a.nid }); return; }
    g.held = { id: sp.id, scroll: pr.scroll, until: now + MG.HOLD };
    this.sink(a, 'combat', { k: 'spell', ph: 'held', id: sp.id, hold: MG.HOLD });
    if (WARD_EFFECTS.has(sp.effect)) this.cast(a.characterId, { op: 'release', nid: a.nid });   // magic.js prepTick: a spell on yourself goes off as it is held
  }
  /* MP-05-01: a character took a stair (shared/movement.js did the move). A dungeon stair, like game.js worldTick, lowers the
     weapon and drops the target: nobody fights across a stair. Counted for /api/ready; the character's position is saved with
     the next positions write like any other step. */
  private tookStair(a: Actor, st: COL.Stair) {
    this.stats.stairs++;
    if (!st[4]) { a.armed = 0; }
  }
  /* MP-05-01b — doors. door(): a character opens or closes door i (its index in the world's doors, which is the game's DOORS
     order). open is the state the player wants, so two players pressing at once, or a press repeated across lag, settle on
     it instead of flipping it back. As game.js interact / useDoor: the living only (a ghost cannot), within reach of the
     doorway, one use per DOOR_CD per door, and never closed on anyone standing in it (a character, a ghost, a creature or a
     keeper), so nobody is shut inside a leaf. Everyone in the realm is told at once (door { i, open, by }), in view or not, so
     every client's prediction blocks on the same doors; a client that connects later reads them all in its welcome. Door
     state is the realm's live state and is not saved: after a restart every door stands open, as the game starts. */
  door(characterId: string, i: number, open: boolean): string | null {
    const a = this.actors.get(characterId); if (!a || !this.terrain) return 'Not available.';
    const w = this.worldOf(a.realmId), d = w.doors[i]; if (!d) return 'There is no door there.';
    if (a.ghost) return 'You cannot do that as a ghost.';
    const [mx, my] = COL.doorMid(d); if (Math.hypot(mx - a.s.x, my - a.s.y) > DOOR_REACH) return 'Walk up to the door.';
    if (COL.doorOpen(w, i) === open) return null;   // already as wanted: someone else was quicker
    const key = a.realmId + '#' + i; if (this.now < (this.doorCd.get(key) ?? -1)) return null;   // the game's debounce swallows it
    if (!open) {
      let blocked = false; const r = .3;
      this.near(a.realmId, mx, my, 2, b => { if (b.kind !== 'remains' && !(b.kind === 'creature' && b.dead) && COL.inDoor(d, b.s.x, b.s.y, r)) blocked = true; });
      if (blocked) { this.stats.doorsRefused++; return 'Something is standing in the doorway.'; }
    }
    COL.setDoor(w, i, open); this.doorCd.set(key, this.now + DOOR_CD); this.stats.doors++;
    for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'door', a.hidden || a.gmHidden ? { i, open } : { i, open, by: a.nid });   // PL-05-02: a hidden opener's nid would place it
    return null;
  }
  /* MP-05-06b — Rune Gate (travel.ts). gate(): a character standing in a mouth of open gate id steps through it (the page asked
     "Step through?"). As magic.js stepGate: the gate still open, the traveller within GATE.REACH of a mouth, travelCheck for the far
     mouth (a ghost, overweight or rooted is refused, and stays); then the traveller lands beside the far mouth (landingSpot) and is
     seen at both ends as Recall is (spell { a, id, from, to, end, gate }). Anyone may use any gate in their realm. */
  gate(characterId: string, id: number): string | null {
    const a = this.actors.get(characterId); if (!a || !this.terrain) return 'Not available.';
    const gt = this.gatesOf(a.realmId).find(x => x.id === id); if (!gt) return 'The gate is no longer there.';
    const m = mouthOf(gt, a.s.x, a.s.y); if (!m) return 'The gate is no longer there.';
    if (gt.closed && gt.closed[m.from]) return 'That gate mouth is closed.';
    if (this.stdCarrier(a)) return BN.LINES.carryOnly;   // BW-06: a standard is carried on foot   // MP-05-06b: Dispel Field closed it to new arrivals
    const w = this.worldOf(a.realmId), SF = this.SF;
    const why = (SF ? travelRefusal(SF, a.ch, { ghost: a.ghost, rooted: !!(a.rootUntil && a.rootUntil > this.now) }, w, m.to) : null) || this.houseTravelRefusal(a, m.to.x, m.to.y); if (why) return why;   // MP-08h-03: each traveller, as the house stands now
    const pop = this.populations.get(a.realmId), pockets = this.res?.pockets || [];
    const to = landingSpot(w, pockets, m.to, (x, y) => !pop || pop.los(m.to.x, m.to.y, x, y), (x, y) => { let n = false; this.near(a.realmId, x, y, TRAVEL.OCCUPIED, b => { if (b !== a && (b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || (b.kind === 'player' && !(b as Actor).ghost) || (b.kind === 'creature' && !(b as Creature).dead))) n = true; }); return n; });
    { const hw = this.houseTravelRefusal(a, to.x, to.y); if (hw) return hw; }   // MP-08h-03: where it actually lands
    const from = [Math.round(a.s.x * 100) / 100, Math.round(a.s.y * 100) / 100], dest = [Math.round(to.x * 100) / 100, Math.round(to.y * 100) / 100];
    const ev = { k: 'spell', a: a.nid, t: a.nid, id: GATE_SPELL, from, to: dest, gate: gt.id };
    this.event(a.realmId, a.s.x, a.s.y, Object.assign({ end: 0 }, ev));
    const fol = this.followers(a, PETS_ALONG);
    a.s.x = to.x; a.s.y = to.y; a.inputs = []; a.armed = 0; a.changed = true; a.dirty = true; this.place(a); this.stats.gateSteps++; this.petsAlong(a, fol);
    this.event(a.realmId, to.x, to.y, Object.assign({ end: 1 }, ev));
    return null;
  }
  /* UOR-1e — boats, ferries and the public moongates (voyages.ts, docs/server/VOYAGES.md). voyage { at }: sail with the captain or
     ferry crew 'at' (a keeper with a 'boat' post, within the counters' reach) to the far end of their route; voyage { to }: step out of
     the public moongate 'to' from the one you stand at. Returns a refusal or null. The move is the Rune Gate's: queued steps dropped,
     the weapon lowered, the next state puts the page there; the traveller hears combat { k: 'voyage', kind, to, msg }, and those in view
     of each end see them go and arrive like any body leaving or entering view. */
  voyage(characterId: string, p: { at?: number; to?: string }): string | null {
    const a = this.actors.get(characterId), V = this.res?.voyages; if (!a || !a.ch || !this.terrain || !V) return 'Boats and moongates are not online on this server.';
    const w = this.worldOf(a.realmId), SF = this.SF;
    let dest: { x: number; y: number }, kind: string, name: string, msg: string;
    if (p.at !== undefined) {
      const k = this.keeperAt(a.realmId, p.at); if (!k || k.post.kind !== 'boat') return 'There is no captain there.';
      if (Math.hypot(k.s.x - a.s.x, k.s.y - a.s.y) > (this.eco ? this.eco.reach : 4) + .5) return `Walk up to ${k.post.name.split(',')[0]} to sail.`;
      if (a.ghost) return VOYAGE_LINES.dead;
      const rt = V.routes.find(r => r.id === k.post.route); if (!rt) return VOYAGE_LINES.noRoute;
      if (this.now - a.lastCombat < VOYAGE.IN_COMBAT) return VOYAGE_LINES.fight;   // game.js inCombat
      const to = sailTo(rt, k.s.x, k.s.y); dest = { x: to.x, y: to.y }; kind = rt.kind; name = to.n; msg = sailLine(rt, to);
    } else {
      const from = gateAt(V.gates, a.s.x, a.s.y); if (!from) return VOYAGE_LINES.noGate;
      const g = V.gates.find(x => x.id === p.to); if (!g) return VOYAGE_LINES.unknownGate;
      if (g === from) return VOYAGE_LINES.same;
      dest = { x: g.land[0], y: g.land[1] }; kind = 'gate'; name = g.n; msg = gateLine(g);
    }
    if (this.stdCarrier(a)) return BN.LINES.carryOnly;   // QA-020 (BW-06 §7.2): no ferry, boat or moongate carries a standard
    const why = SF ? travelRefusal(SF, a.ch, { ghost: a.ghost, rooted: !!(a.rootUntil && a.rootUntil > this.now) }, w, dest) : null; if (why) return why;
    const fol = this.followers(a, PETS_ALONG);
    a.s.x = dest.x; a.s.y = dest.y; a.inputs = []; a.armed = 0; a.changed = true; a.dirty = true; this.place(a); this.stats.voyages++; this.petsAlong(a, fol);
    if (p.at !== undefined) this.escortCarry(a);   // UOR-1d: a ferry or a boat carries the traveller along (a moongate does not)
    this.questHappened(a, { type: 'voyage', kind });   // Stage 8: Roads of Light and Water
    this.sink(a, 'combat', { k: 'voyage', kind, to: name, msg });
    return null;
  }
  /* the open gates of a realm (expired ones dropped), and what the welcome and a resync carry of them */
  private gatesOf(realmId: string): Gate[] {
    let l = this.gates.get(realmId); if (!l) this.gates.set(realmId, l = []);
    for (let i = l.length - 1; i >= 0; i--) if (l[i].until <= this.now) l.splice(i, 1);
    return l;
  }
  private gatePayload(gt: Gate) { const r = (v: number) => Math.round(v * 100) / 100; return Object.assign({ k: 'gate', id: gt.id, a: [r(gt.a.x), r(gt.a.y)], b: [r(gt.b.x), r(gt.b.y)], ttl: Math.round((gt.until - this.now) * 10) / 10, by: gt.by }, gt.closed ? { shut: (['a', 'b'] as const).filter(k => gt.closed![k]) } : {}); }
  gatesOpen(realmId: string) { return this.gatesOf(realmId).map(gt => { const p = this.gatePayload(gt); return Object.assign({ id: p.id, a: p.a, b: p.b, ttl: p.ttl }, p.shut ? { shut: p.shut } : {}); }); }
  /* ---------- MP-05-06b, the fields (fields.ts; magic.js placeField / fieldTick / dispelField) ----------
     fieldCast(): a wall rises across the cast direction at the point, or Dispel Field closes a gate mouth or unravels one segment.
     A refusal leaves the spell held. Everyone in the realm hears a wall rise (combat { k: 'field', id, sid, kind, segs, ttl, by })
     and a segment go (combat { k: 'unfield', id, x, y }), as a gate, so every client predicts against the same stone. */
  private fieldCast(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, held = ' The spell is still held.', x = cmd.x, y = cmd.y;
    if (!this.terrain) return `${sp.n} cannot be cast here.` + held;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return `${sp.n} needs ${sp.effect === 'field_removal' ? 'a field segment or a gate mouth' : 'a point on the ground'}.` + held;
    const rng = sp.range || SF.SPELL_RANGE; if (Math.hypot(x! - a.s.x, y! - a.s.y) > rng + .5) return `Out of range (${rng} m).` + held;
    const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, x!, y!)) return 'No line of sight.' + held;
    const M = SF.SK.value(a.ch, 'magery'), E = SF.SK.value(a.ch, 'evaluatingintelligence'), list = this.fieldsOf(a.realmId);
    const spend = () => { g.held = null; g.readyAt = this.now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id }); };
    const realm = (ev: any) => { for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev); };
    if (sp.effect === 'field_removal') {
      for (const gt of this.gatesOf(a.realmId)) for (const k of ['a', 'b'] as const) {
        if ((gt.closed && gt.closed[k]) || Math.hypot(gt[k].x - x!, gt[k].y - y!) >= FIELDS.MOUTH) continue;
        spend(); gt.closed = Object.assign(gt.closed || {}, { [k]: true }); this.stats.fieldsDispelled++;
        realm({ k: 'gateshut', id: gt.id, m: k, by: a.nid }); return null;
      }
      for (const f of list) { const i = segAt(f, x!, y!); if (i < 0) continue;
        spend(); const s = f.segs.splice(i, 1)[0]; this.stats.fieldsDispelled++;
        if (!f.segs.length) list.splice(list.indexOf(f), 1);
        if (solidKind(f.kind)) this.refield(a.realmId);
        realm({ k: 'unfield', id: f.id, x: s.x, y: s.y, by: a.nid }); return null;
      }
      return 'Dispel Field needs a field segment or a gate mouth.' + held;
    }
    const occupied = (tx: number, ty: number) => { let n = false; this.near(a.realmId, tx + .5, ty + .5, 1, b => {
      const live = b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || (b.kind === 'player' && !(b as Actor).ghost) || (b.kind === 'creature' && !(b as Creature).dead);
      if (live && ((Math.floor(b.s.x) === tx && Math.floor(b.s.y) === ty) || Math.hypot(b.s.x - tx - .5, b.s.y - ty - .5) < FIELDS.OCCUPIED)) n = true; }); return n; };
    const plan = fieldPlan(SF, this.worldOf(a.realmId), sp, a.s, { x: x!, y: y! }, occupied, this.terrain.shrines || []);
    if ('why' in plan) return plan.why + held;
    spend();
    const dx = x! - a.s.x, dy = y! - a.s.y, l = Math.hypot(dx, dy); if (l > .05) { a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true; }
    const f: Field = { id: ++this.fieldSeq, sid: sp.id, kind: plan.kind, segs: plan.segs, until: this.now + MG.fieldLife(sp.id, M), M, E, by: a.nid, owner: a.characterId, occ: new Map() };
    list.push(f); this.stats.fieldsRaised++;
    if (solidKind(f.kind)) this.refield(a.realmId);
    realm(Object.assign({ k: 'field' }, fieldPayload(f, this.now)));
    return null;
  }
  /* the standing fields of a realm (expired ones dropped, the walkable view told when a solid one went) */
  private fieldsOf(realmId: string): Field[] {
    let l = this.fields.get(realmId); if (!l) this.fields.set(realmId, l = []);
    let solid = false; for (let i = l.length - 1; i >= 0; i--) if (l[i].until <= this.now) { if (solidKind(l[i].kind)) solid = true; l.splice(i, 1); }
    if (solid) this.refield(realmId);
    return l;
  }
  private refield(realmId: string) { if (this.terrain) COL.setFields(this.worldOf(realmId), solidList(this.fields.get(realmId) || [], this.now)); }
  /* what the welcome and a resync carry: every standing field of the realm */
  fieldsStanding(realmId: string) { if (!this.fields.has(realmId)) return []; return this.fieldsOf(realmId).map(f => fieldPayload(f, this.now)); }
  /* magic.js fieldTick: per cast and per walker; fire pulses at most once a second, venom tries on entering and once more after
     VENOM_RETRY s, a bind holds on entering. Walkers: the creatures (not pets), the field's own caster and every other character but a
     Greenhand (the PvP law, part 3b). */
  private fieldStep() {
    const SF = this.SF, MG = SF.MAGERY, now = this.now;
    for (const [realmId, l0] of this.fields) {
      const l = this.fieldsOf(realmId); if (!l.length) { this.fields.delete(realmId); continue; }
      const p = this.populations.get(realmId);
      for (const f of l) {
        if (solidKind(f.kind) || !f.segs.length) continue;
        const owner = this.actors.get(f.owner); const src = owner && owner.realmId === realmId && owner.ch ? owner : null;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s of f.segs) { x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x + 1); y1 = Math.max(y1, s.y + 1); }
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2 + .5;
        const cs: Creature[] = []; if (p) this.host.creaturesNear(realmId, cx, cy, r, b => { const c = b as Creature; if (!c.dead && !this.petSpared(src, c)) cs.push(c); });
        const seen = new Set<string>();
        for (const c of cs) {
          const key = 'c' + c.nid; seen.add(key);
          const t = touch(f, key, segAt(f, c.s.x, c.s.y) >= 0, now, !!c.poison); if (!t) continue;
          if ('fire' in t) {
            const res = MG.resolveHit({ mode: 'half_only', base: FIELDS.FIRE_BASE, circle: FIELDS.FIRE_CIRCLE, M: f.M, E: f.E, R: creatureResist(c.d) }, this.crng);
            if (res.applied > 0) this.woundCreature(src, p!, c, res.applied, 'fire'); else if (src) p!.hurt(c, 0, src);
          } else if ('venom' in t) {
            const resisted = this.crng() < MG.resistChance(FIELDS.VENOM_CIRCLE, f.M, creatureResist(c.d)), tier = resisted ? MG.poisonOnResist(MG.poisonTier(f.M)) : MG.poisonTier(f.M);
            if (tier) { const np = SF.poisonOnto(c.poison, tier, p!.now); if (np) { c.poison = { tier: np.tier, ticks: np.ticks, next: np.next, src: f.by }; this.venomed.add(c); } }
            this.event(realmId, c.s.x, c.s.y, { k: 'fieldhit', f: f.id, t: c.nid, kind: f.kind, poison: tier, resisted: resisted || undefined });
            if (src) p!.hurt(c, 0, src);
          } else {
            const r = bindCast(SF, f.M, creatureResist(c.d), false, !!c.d.boss, this.creatureMg(c), p!.now), dur = r.dur;   // QA III #506 (QA-023): bosses and the freshly freed are immune, and the bind starts the immunity (magic.js fieldTick)
            if (dur > 0) { c.rootUntil = Math.max(c.rootUntil || 0, p!.now + dur); c.speed = 0; }
            this.event(realmId, c.s.x, c.s.y, { k: 'fieldhit', f: f.id, t: c.nid, kind: f.kind, bound: Math.round(dur * 100) / 100, immune: r.immune, held: r.held });
            if (src) p!.hurt(c, 0, src);
          }
        }
        /* the characters at the field: its own caster, and (the PvP law, part 3b) every other one but a Greenhand, for whom the field is
           the caster's attack under the law when it touches (one who left the world blames no one) */
        if (src && f.kind === 'fire') for (const h of this.sideGuardsNear(src, cx, cy, r)) {   // BW-07: a fire wall burns a side's hired guards, when its caster is sworn against them
          const key = 'g' + h.g.nid; seen.add(key);
          const t = touch(f, key, segAt(f, h.g.s.x, h.g.s.y) >= 0, now, false); if (!t || !('fire' in t)) continue;
          const res = spellHit(SF, MG.SPELL[f.sid], FIELDS.FIRE_BASE, { M: f.M, E: f.E, R: SF.SK.value(this.guardFighter(), 'resistingspells'), mode: 'half_only', circle: FIELDS.FIRE_CIRCLE }, this.crng, null, now);
          if (this.bannerGuardOf(realmId, h.g.nid)) this.guardHurt(src, h, res.applied, { k: 'fieldhit', f: f.id, kind: f.kind });
        }
        const ps = this.othersNear(src, realmId, cx, cy, r, false, true); if (src && src.realmId === realmId) ps.push(src);
        for (const o of ps) {
          const key = 'p' + o.nid; seen.add(key);
          const t = touch(f, key, !o.ghost && segAt(f, o.s.x, o.s.y) >= 0, now, !!(this.uses.get(o.characterId) || {} as any).poison);
          if (!t) continue;
          if (o !== src) this.lawTouch(src, o);
          if ('fire' in t) {
            const res = spellHit(SF, MG.SPELL[f.sid], FIELDS.FIRE_BASE, { M: f.M, E: f.E, R: SF.SK.value(o.ch, 'resistingspells'), mode: 'half_only', circle: FIELDS.FIRE_CIRCLE }, this.crng, o.ch, now);
            this.learned(o, res.learned);
            this.event(realmId, o.s.x, o.s.y, { k: 'fieldhit', f: f.id, t: o.nid, kind: f.kind, dmg: res.applied, resisted: res.resisted || undefined });
            this.damagePlayer(o, res.applied, o === src || !src ? MG.SPELL[f.sid].n : shownName(src.mg as Guise, src.info.name), o === src ? null : src);
          } else if ('venom' in t) {
            const resisted = this.crng() < MG.resistChance(FIELDS.VENOM_CIRCLE, f.M, SF.SK.value(o.ch, 'resistingspells')), tier = resisted ? MG.poisonOnResist(MG.poisonTier(f.M)) : MG.poisonTier(f.M);
            this.event(realmId, o.s.x, o.s.y, { k: 'fieldhit', f: f.id, t: o.nid, kind: f.kind, poison: tier, resisted: resisted || undefined });
            if (tier) this.poisonOn(o, tier);
          } else {
            const r = bindCast(SF, f.M, SF.SK.value(o.ch, 'resistingspells'), true, false, o.mg, now), dur = r.dur;   // QA III #506 (QA-023): subject to the control immunity, and starts it
            if (dur > 0) o.rootUntil = Math.max(o.rootUntil || 0, now + dur);
            this.event(realmId, o.s.x, o.s.y, { k: 'fieldhit', f: f.id, t: o.nid, kind: f.kind, bound: Math.round(dur * 100) / 100, immune: r.immune, held: r.held });
          }
        }
        for (const k of f.occ.keys()) if (!seen.has(k)) f.occ.delete(k);   // gone from near the wall: a fresh entry next time
      }
    }
  }

  /* ---------- MP-08h-02: player houses (housing.ts, docs/server/HOUSING.md, docs/design/HOUSING.md sections 4 and 9.1) ----------
     A house is placed by `house { op: 'place', deed, x, y, side }`, a value command (confirmed after commit, like a purchase). The
     server checks everything (shared/housing.js placeRefusal and canPlace, the deed in the pack, the account's limit), then in one step
     takes the deed, stands the house in the realm (its walls in the realm's walkable view: COL.setHouses) and tells everyone in the
     realm; the character's item write carries the new row (Gateway.saveItems → houseWrites), so the deed and the house reach the
     database together or not at all. */
  get housingOn() { return !!(this.housingMask && this.houseStore && this.SF && this.terrain); }
  attachHousing(mask: HousingMask, store: HouseStore) { this.housingMask = mask; this.houseStore = store; if (this.wildCampsOn) this.campGroundOf(); }
  private housesLoaded = new Set<string>();
  housesOf(realmId: string) { let m = this.houses.get(realmId); if (!m) this.houses.set(realmId, m = new Map()); return m; }
  private rehouse(realmId: string) { if (this.terrain) applyHouses(this.worldOf(realmId), this.housesOf(realmId).values()); }
  /* at boot, before anyone joins: the realm's houses from the table. A row that no longer fits the rules is skipped and reported. */
  async loadHouses(realmId: string): Promise<{ loaded: number; skipped: { id: string; why: string }[] }> {
    if (!this.houseStore) return { loaded: 0, skipped: [] };
    const rows = await this.houseStore.load(realmId), m = this.housesOf(realmId), skipped: { id: string; why: string }[] = [];
    for (const r of rows) { const o = houseFromRow(r); if (!o.house) { skipped.push({ id: String(r.id), why: o.why || 'unreadable' }); continue; } m.set(o.house.id, o.house); if (r.upkeep && Number.isFinite(r.upkeep.due)) this.upWritten.set(o.house.id, this.upKey(o.house.up)); }   // MP-08h-05: a row with no upkeep yet is written at the first pass
    await this.loadHouseItems(realmId, skipped);   // MP-08h-04
    this.rehouse(realmId); this.stats.houses = [...this.houses.values()].reduce((n, x) => n + x.size, 0);
    this.housesLoaded.add(realmId);   // UOR-4a: a vendor with no house quits only once the houses are known
    return { loaded: m.size, skipped };
  }
  /* what the welcome and a resync carry: every house standing in the realm */
  housesStanding(realmId: string) { const now = this.houseClock(realmId); return [...this.housesOf(realmId).values()].map(h => this.houseView(h, now)); }
  /* what everyone sees of a house: the sign's view and (MP-08h-04) its lock downs and secure containers where they stand (no ids) */
  houseView(h: House, now = this.houseClock(h.realmId)) { return HS.view(h, now); }   // MP-08h-04 (review M1): its lock downs go only to those inside (houseSeeThings, houseWalk)
  /* MP-08h-04: a character standing on a house floor is shown what stands in it (on arrival; houseWalk on coming in) */
  houseSeeThings(a: Actor) {
    const w = this.worldOf(a.realmId); if (!w.hin || !w.hin.size || !COL.houseAt(w, a.s.x, a.s.y)) { a.houseIn = undefined; return; }
    const h = houseAtPoint(this.housesOf(a.realmId).values(), a.s.x, a.s.y); if (!h) return;
    a.houseIn = h.id; this.sink(a, 'combat', this.houseThingsEv(h, a));
  }
  /* MP-08h-05: the upkeep clock, realm seconds: the wall clock less the time the realm was down (housing.ts houseClockSystem) */
  private houseOff = new Map<string, number>();
  houseClockOff(realmId: string) { return this.houseOff.get(realmId) ?? 0; }
  setHouseClockOff(realmId: string, off: number) { this.houseOff.set(realmId, Math.max(0, Math.round(off) || 0)); }
  houseClock(realmId: string) { return Math.floor(this.wallMs() / 1000) - this.houseClockOff(realmId); }
  /* the wall clock the houses' upkeep reads (tests move it on by weeks) */
  houseWall: (() => number) | null = null;
  private wallMs() { return this.houseWall ? this.houseWall() : Date.now(); }
  /* ---------- MP-08h-05: upkeep, the visit clock and the fall (docs/design/HOUSING.md section 7, docs/server/HOUSING.md "Upkeep") ----------
     The hourly pass (the gateway's timer: houseBanksWanted, then housePass) brings every standing house up to the realm's upkeep clock
     with shared/housing.js pass: each week due is paid from the house's upkeep purse, then the owner's bank, all or nothing.
       · The owner in the world: the bank gold leaves the live bank, and the house row rides the owner's item write (dirtyBy) with one
         journal row (house.upkeep, a 'housing' sink): the fee and the week it paid are saved together or not at all.
       · The owner away: their bank cannot change while they are away, so the database's figure (bankGold, read just before the pass)
         is what it holds. The week is paid by a promise on it (up.debt), taken from the bank the moment the owner comes back
         (houseDebtIn, journaled then); the purse's part leaves at once. The house row goes in a realm write of its own (the gateway's
         houseRealmWrite) with the purse's journal rows.
     A house that falls (4 unpaid weeks, or 90 days with no visit by its owner or a co-owner) vanishes from the world at once; its lock
     downs, secure containers, their contents and the purse's gold lie in ruin piles at its middle, anyone's to take with no crime (H-6).
     The piles are in transit (settling, by 'house:<id>') until the fall's own write deletes the house row and its items and writes the
     ground in one transaction: nobody takes from them and no other write carries them until then. */
  private upWritten = new Map<string, string>();   // house id → its upkeep as last handed to a write (or as loaded)
  /* review M2: per realm, owner → the gold their fallen houses still owe from their bank (by: settled in memory by that character, gone
     from the row with its next write). The living row 'housedebts' (housing.ts houseDebtsSystem) keeps it. */
  private houseDebts = new Map<string, Map<string, { gold: number; houses: string[]; by?: string }>>();
  houseDebtsOf(realmId: string) { let m = this.houseDebts.get(realmId); if (!m) this.houseDebts.set(realmId, m = new Map()); return m; }
  houseDebtsPack(realmId: string, writer?: string) { const out: [string, number, string[]][] = []; for (const [o, d] of this.houseDebtsOf(realmId)) if (!d.by || d.by !== writer) out.push([o, d.gold, d.houses]); return { d: out }; }
  houseDebtsRestore(realmId: string, data: any) { const m = this.houseDebtsOf(realmId); m.clear(); for (const e of (data && Array.isArray(data.d) ? data.d : [])) if (Array.isArray(e) && typeof e[0] === 'string' && Number.isSafeInteger(e[1]) && e[1] > 0) m.set(e[0], { gold: e[1], houses: Array.isArray(e[2]) ? e[2].filter((x: unknown) => typeof x === 'string').slice(-8) : [] }); }
  houseDebtDue(characterId: string) { for (const m of this.houseDebts.values()) { const d = m.get(characterId); if (d && d.by === characterId) return true; } return false; }
  houseDebtWritten(characterId: string) { for (const m of this.houseDebts.values()) { const d = m.get(characterId); if (d && d.by === characterId) m.delete(characterId); } }
  private upKey(u: any) { const o = Object.assign({}, u); delete o.at; return JSON.stringify(o); }   // 'at' (the last pass) alone is no change worth a write
  private houseOwnerHere(h: House): Actor | null { const o = this.actors.get(h.owner); return o && o.ch && o.realmId === h.realmId ? o : null; }
  private houseBankDue(u: HS.Upkeep, now: number) { return now >= u.due || (u.unpaid > 0 && u.retry !== null && now >= u.retry); }
  /* the owners not in the world whose bank the pass must read: a week (or an unpaid week's daily retry) falls due on their house */
  houseBanksWanted(realmId: string): string[] {
    if (!this.housesLoaded.has(realmId) || !HS.decayOn) return [];
    const now = this.houseClock(realmId), out = new Set<string>();
    for (const h of this.housesOf(realmId).values()) if (!h.pending && !this.houseOwnerHere(h) && this.houseBankDue(h.up, now)) out.add(h.owner);
    return [...out];
  }
  /* the hourly pass over one realm. banks: the absent owners' bank gold as the database holds it (houseBanksWanted); an owner missing
     from it (the read failed) leaves that house for the next pass: nothing is skipped, the pass catches up. Returns the houses to
     write on their own (the gateway's houseRealmWrite) and the houses that fell (its houseFallWrite). */
  housePass(realmId: string, banks: Map<string, number>): { write: House[]; fell: HouseFall[] } {
    const out = { write: [] as House[], fell: [] as HouseFall[] }; if (!this.housesLoaded.has(realmId) || !this.SF) return out;
    const now = this.houseClock(realmId); this.stats.housePasses++;
    for (const h of [...this.housesOf(realmId).values()]) {
      if (h.pending) continue;   // not in the database yet: its placer's write carries it
      const o = this.houseOwnerHere(h), lm = this.ledger ? this.ledger.mark(h.owner, realmId) : null;
      const before = { up: Object.assign({}, h.up), rev: h.rev, bank: o ? structuredClone(o.ch.bank.items) : null, n: out.write.length };
      this.guard('housePass', () => this.housePassOne(h, now, banks, out), () => {   // review L2: everything back, the bank and the journal too
        h.up = before.up; h.rev = before.rev; out.write.length = before.n; if (o && before.bank) { o.ch.bank.items = before.bank; o.ch.bank.ver++; } if (lm) this.ledger!.rollback(lm);
      });
    }
    return out;
  }
  private housePassOne(h: House, now: number, banks: Map<string, number>, out: { write: House[]; fell: HouseFall[] }) {
    const SF = this.SF, o = this.houseOwnerHere(h), u = h.up, key = 'house:' + h.id;
    /* review M1 / L1: a house any character's write still owes (an edit, a prepay, contents), or whose owner's trade is unsaved, waits
       for the next pass: the pass's change then never rides a write that does not also carry its gold, and the other way round */
    if (h.unsaved.size > 0 || (h.dirtyBy.size > 0 && h.rev > h.saved) || (o && this.charBusy(o.characterId))) return;
    const away = o ? undefined : banks.get(h.owner);
    if (!o && away === undefined && HS.decayOn && this.houseBankDue(u, now)) return;   // the bank was not read: next pass
    const purse0 = Math.max(0, u.purse || 0), unpaid0 = u.unpaid || 0; let fromBank = 0;
    const bank = () => o ? SF.count(o.ch.bank, 'gold') : Math.max(0, (away || 0) - Math.max(0, u.debt || 0));
    const take = (n: number) => { fromBank += n; if (o) { if (!SF.removeQty(o.ch.bank, 'gold', n)) throw new Error('the bank held that gold a moment ago'); } else u.debt = Math.max(0, u.debt || 0) + n; };
    const r = HS.pass(u, now, bank, take), fromPurse = purse0 - Math.max(0, u.purse || 0), weeks = r.paid.length;
    if (weeks) {
      this.stats.houseWeeksPaid += weeks; this.stats.houseUpkeepGold += fromPurse + fromBank;
      if (o) { if (this.ledger) this.ledger.character(o.characterId, { realm: h.realmId, op: 'house.upkeep', req: null, category: 'housing', gold: -(fromPurse + fromBank), moves: { [o.characterId]: -fromBank, [key]: -fromPurse }, items: [], detail: { house: h.id, weeks } }); }   // one row with the owner's write, which carries the house too
      else if (fromPurse && this.ledger) this.ledger.sys(h.realmId, key, { op: 'house.upkeep', category: 'housing', gold: -fromPurse, moves: { [key]: -fromPurse }, items: [], detail: { house: h.id, weeks, owed: fromBank } });   // the bank's part leaves when the owner comes back (houseDebtIn)
    }
    if (r.fell && !(o && weeks)) { this.houseFall(h, r.fell, out.fell); return; }
    if (o && weeks) {
      h.rev++; h.dirtyBy.add(o.characterId); this.upWritten.set(h.id, this.upKey(u)); this.inventoryChanged(o, true);
      this.sink(o, 'combat', { k: 'house', op: 'upkeep', id: h.id, msg: 'Upkeep for ' + h.name + ': ' + (fromPurse + fromBank).toLocaleString('en-GB') + ' gold' + (fromPurse && fromBank ? ', from its purse and your bank.' : fromPurse ? ', from its purse.' : ', from your bank.') });
    } else if (this.upKey(u) !== this.upWritten.get(h.id)) { h.rev++; out.write.push(h); }
    if ((u.unpaid || 0) > unpaid0) this.houseTellKeepers(h, HS.warning(u, now, this.houseNear(h)) || h.name + ' could not pay its upkeep.');
  }
  /* the owner and co-owners in the world hear it */
  private houseTellKeepers(h: House, msg: string) {
    for (const id of [h.owner, ...h.lists.coowners]) { const v = this.actors.get(id); if (v && v.realmId === h.realmId) this.sink(v, 'combat', { k: 'house', op: 'upkeep', id: h.id, msg }); }
  }
  /* "north of Mynoc": the town the criers would name for the spot, if any */
  private houseNear(h: House): string | null {
    const rl = this.folk.get(h.realmId)?.roadlife; if (!rl) return null;
    try { const t = rl.nearTown(h.x, h.y); return t ? 'near ' + rl.townName(t) : null; } catch { return null; }
  }
  /* the fall (H-6): the house goes from the world now; what it held lies in ruin piles at its middle, in transit until the gateway's
     fall write commits (by 'house:<id>'). The deed is lost; the account may place a new house at once. */
  private houseFall(h: House, why: 'unpaid' | 'visit', out: HouseFall[]) {
    const SF = this.SF, realmId = h.realmId, key = 'house:' + h.id, items: any[] = [];
    for (const t of h.store.values()) items.push(SF.FURN ? SF.FURN.unplace(t.it) : t.it);   // a secure container and what it held lie side by side (SBX-1c: no height, no mirroring in a ruin)
    const purse = Math.max(0, Math.floor(h.up.purse || 0)); if (purse > 0) items.push(SF.newItem('gold', purse, null));
    this.housesOf(realmId).delete(h.id); this.rehouse(realmId); this.stats.houses = Math.max(0, this.stats.houses - 1); this.stats.housesFallen++; this.upWritten.delete(h.id);
    if (h.doorOpen) this.houseDoorsOpen = Math.max(0, this.houseDoorsOpen - 1);
    const rs = HS.rects(h.plan, h.x, h.y, h.side); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of rs) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[2]); y1 = Math.max(y1, q[3]); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, piles: string[] = [], life = Math.max(ITEMS.pileLife, ITEMS.corpseLife, HS.RUINS_LIFE_S);   // owner call 2026-12-13: ruins lie an hour
    for (let i = 0; i < items.length; i += ITEMS.pileCap) {
      const chunk = items.slice(i, i + ITEMS.pileCap), n = piles.length;
      const r = this.addRemains(realmId, { name: HS.RUINS_PREFIX + h.name, items: chunk, x: cx + (n % 3) * .6, y: cy + Math.floor(n / 3) * .6, sect: 0, life, pile: true, pk: 'ruins' });
      this.inTransit(key, chunk); piles.push(r.id);
      if (this.ledger) { const g = goldIn(chunk); this.ledger.sys(realmId, key, { op: 'house.fall', moves: { [key]: -g, [GROUND]: g }, items: itemMoves(chunk, key, r.id), detail: { house: h.id, why, owner: h.owner, pile: r.id } }); }   // a move, not a sink: the gold is on the ground now
    }
    if (!piles.length && this.ledger) this.ledger.sys(realmId, key, { op: 'house.fall', moves: {}, items: [], detail: { house: h.id, why, owner: h.owner } });
    /* review M2: the weeks an absent owner paid by promise are still owed: kept in the realm's housedebts row (written with the fall)
       and taken from their bank when they next come in (houseDebtIn) */
    const debt = Math.max(0, Math.floor(h.up.debt || 0)); if (debt) { const D = this.houseDebtsOf(realmId), d = D.get(h.owner); D.set(h.owner, { gold: (d && !d.by ? d.gold : 0) + debt, houses: [...(d ? d.houses : []), h.id].slice(-8) }); }
    const ev = { k: 'house', op: 'remove', id: h.id };
    for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) { this.sink(v, 'combat', ev); if (v.houseIn === h.id) v.houseIn = undefined; }
    this.houseTellKeepers(h, h.name + (why === 'unpaid' ? ' has fallen: four weeks of upkeep went unpaid.' : ' has fallen: nobody who keeps it came by in ' + HS.visitFall + ' days.') + (items.length ? ' What it held lies in the ruins, free for anyone to take.' : ''));
    out.push({ id: h.id, realmId, key, piles, why });
  }
  /* the gateway wrote these houses on their own (realm write) as they were at rev: the database has them */
  houseRealmWritten(list: { id: string; realmId: string; rev: number; up: string }[], ok: boolean) {
    for (const w of list) {
      const h = this.housesOf(w.realmId).get(w.id); if (h) h.realmBusy = false;   // MP-08h-06
      if (ok) { if (h && w.rev > h.saved) h.saved = w.rev; if (h && h.saved >= h.rev) h.dirtyBy.clear(); if (h && this.upWritten.get(w.id) === undefined) this.upWritten.set(w.id, w.up); }
      else if (this.upWritten.get(w.id) === w.up) this.upWritten.delete(w.id);   // written again at the next pass
    }
  }
  /* what a realm write of this house takes at its turn (null: it fell or is pending: the fall write, or its placer's, carries it) */
  houseRealmSnap(realmId: string, id: string) {
    const h = this.housesOf(realmId).get(id); if (!h || h.pending) return null;
    if (h.dirtyBy.size > 0 && h.rev > h.saved) return null;   // review M1: a character's write owes it (a prepay, a pay, a debt): that write carries the row and the journal rows
    const up = this.upKey(h.up); this.upWritten.set(id, up); h.realmBusy = true;   // MP-08h-06: not demolished or given away until this write is in
    return { h: Object.assign({}, h, { lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), up: Object.assign({}, h.up), pending: null }) as House, up };
  }
  /* the fall's write committed (or, for a retry, is still to come): its piles are the ground's now */
  houseFallWritten(f: HouseFall, mark: number) {
    this.settledUpTo(f.key, mark);
    const life = Math.max(ITEMS.pileLife, ITEMS.corpseLife, HS.RUINS_LIFE_S); for (const r of this.remains.values()) if (f.piles.includes(r.id) && r.realmId === f.realmId) r.expires = Math.max(r.expires, this.now + life);   // review L3: their time runs from now
  }
  /* the gateway says a character's items are tied up in an unsaved trade (its pair write carries no house) */
  charBusy: (characterId: string) => boolean = () => false;
  /* the owner comes into the world: the weeks paid by promise while they were away leave their bank now (one 'housing' row). A bank
     that no longer holds it all (it cannot shrink while its owner is away, so only a defect gets here) pays nothing: the weeks go back
     to unpaid, as if never paid. */
  private houseDebtIn(a: Actor) {
    if (!a.ch || !this.SF) return;
    const D = this.houseDebtsOf(a.realmId), d = D.get(a.characterId);
    if (d && !d.by && d.gold > 0) {   // review M2: a fallen house's promise: what the bank holds of it leaves now (the house is gone: no weeks to give back)
      const take = Math.min(d.gold, this.SF.count(a.ch.bank, 'gold'));
      if (take > 0 && this.SF.removeQty(a.ch.bank, 'gold', take)) {
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.upkeep', req: null, category: 'housing', gold: -take, moves: { [a.characterId]: -take }, items: [], detail: { houses: d.houses, fallen: 1, owed: d.gold } });
        this.sink(a, 'combat', { k: 'house', op: 'upkeep', id: d.houses[d.houses.length - 1] || '', msg: 'Upkeep owed by your fallen house took ' + take.toLocaleString('en-GB') + ' gold from your bank.' });
      }
      d.by = a.characterId; this.stats.houseDebtsSettled++; this.inventoryChanged(a, false);   // gone from the row only with this character's write (houseDebtDue)
    }
    for (const h of this.housesOf(a.realmId).values()) {
      const u = h.up, debt = Math.max(0, Math.floor(u.debt || 0)); if (h.owner !== a.characterId || !debt || h.pending) continue;
      const have = this.SF.count(a.ch.bank, 'gold');
      if (have >= debt) {
        if (!this.SF.removeQty(a.ch.bank, 'gold', debt)) continue;
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.upkeep', req: null, category: 'housing', gold: -debt, moves: { [a.characterId]: -debt }, items: [], detail: { house: h.id, away: 1 } });
        this.sink(a, 'combat', { k: 'house', op: 'upkeep', id: h.id, msg: 'While you were away ' + h.name + '\'s upkeep took ' + debt.toLocaleString('en-GB') + ' gold from your bank.' });
      } else {
        const weeks = Math.ceil(debt / Math.max(1, HS.upkeep(h.plan))); u.unpaid = (u.unpaid || 0) + weeks; if (u.retry === null || u.retry === undefined) u.retry = this.houseClock(a.realmId) + HS.retryEvery;
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.upkeep', req: null, moves: {}, items: [], detail: { house: h.id, short: debt, unpaid: weeks } });   // no gold moved; the house row changes with this write
      }
      u.debt = 0; h.rev++; h.dirtyBy.add(a.characterId); this.upWritten.set(h.id, this.upKey(u)); this.stats.houseDebtsSettled++;
      this.inventoryChanged(a, false);   // the next save carries the bank and the house together
    }
  }
  /* the owner or a co-owner comes into the world: a house that owes upkeep or has gone quiet says so (design 7.3) */
  private houseWarnIn(a: Actor) {
    const now = this.houseClock(a.realmId);
    for (const h of this.housesOf(a.realmId).values()) {
      if (h.owner !== a.characterId && !h.lists.coowners.includes(a.characterId)) continue;
      const msg = HS.warning(h.up, now, this.houseNear(h)); if (msg) this.sink(a, 'combat', { k: 'house', op: 'upkeep', id: h.id, warn: 1, msg });
    }
  }
  /* MP-08h-05 (the #458 open item): a pile dropped on a standing house's floor keeps (design section 6: loose items are the owner's to
     tidy; the ground's decay is paused while the house stands), up to the house's loose cap; and ruins still being written keep too */
  private groundKeeps(r: Remains): boolean {
    if (!r.pile || r.ship || r.owner || r.chest) return false;
    for (const it of r.cont.items) { const t = this.settling.get(it.sid); if (t && t.by.startsWith('house:')) return true; }
    const w = this.worldOf(r.realmId); if (!w.hin || !w.hin.size || !COL.houseAt(w, r.s.x, r.s.y)) return false;
    const h = houseAtPoint(this.housesOf(r.realmId).values(), r.s.x, r.s.y); if (!h || h.pending) return false;
    let n = 0, all = 0; const rs = HS.rects(h.plan, h.x, h.y, h.side), w0 = this.worldOf(r.realmId);   // the cap, first come first kept: the piles put down before this one count
    for (const o of this.remains.values()) if (o.nid < r.nid && o.pile && o.realmId === r.realmId && !o.ship && !o.owner && !o.chest) {
      if (HS.inside(rs, Math.floor(o.s.x), Math.floor(o.s.y))) n += o.cont.items.length;
      if (o.expires > this.now && COL.houseAt(w0, o.s.x, o.s.y)) all += o.cont.items.length;
    }
    return n + r.cont.items.length <= HS.looseCap && all + r.cont.items.length <= HOUSE_FLOOR_KEEP;   // review M3: the realm's kept floors never fill its drop limit (ITEMS.maxPileItems)
  }

  /* the gateway read how many houses the account owns in other realms */
  setHouseAway(characterId: string, n: number) { const a = this.actors.get(characterId); if (a) { a.houseAway = Math.max(0, Math.floor(n) || 0); a.houseAwayAt = this.now; } }
  /* MP-08h-06 (review H1): the gateway reads the account's houses in other realms again (setHouseAway when it answers) */
  houseAwayCheck: (characterId: string) => void = () => {};
  /* the houses this character placed whose rows are not in the database yet, and (MP-08h-03) the standing houses this character
     changed since the database last had them: every write of the character carries them */
  houseWrites(characterId: string): House[] { const out: House[] = []; for (const m of this.houses.values()) for (const h of m.values()) if (h.pending ? h.pending.by === characterId : h.dirtyBy.has(characterId) && h.rev > h.saved) out.push(h); return out; }
  hasPendingHouse(characterId: string) { for (const m of this.houses.values()) for (const h of m.values()) if (h.pending && h.pending.by === characterId) return true; return false; }
  /* a write carrying these houses (as they were at revision rev) committed */
  housesWritten(list: { id: string; realmId: string; rev: number }[]) {
    for (const w of list) { const h = this.housesOf(w.realmId).get(w.id); if (!h) { this.houseTradeLinks.delete(w.id); continue; } if (h.pending) h.pending = null; if (w.rev > h.saved) h.saved = w.rev; if (h.saved >= h.rev) h.dirtyBy.clear(); if (h.xfer && h.saved >= h.xfer.at) { this.houseTradeLinks.delete(h.id); h.xfer = null; } }   // MP-08h-06: a transfer (or a sale through trade) is the database's now
  }
  /* the database refused the row (the account already owns a house elsewhere): the house comes down and the deed goes back to its
     placer's pack (or bank if the pack cannot take it), on the very actor the gateway is writing, in the world or already gone from
     it: never lost, never doubled. The caller then writes the character again, now without the house. */
  houseRefused(houseId: string, a: Actor): boolean {
    const characterId = a.characterId;
    for (const m of this.houses.values()) { const h = m.get(houseId); if (h && h.xfer && (h.xfer as any).trade && this.houseTradeRefused(h)) return true; }   // MP-08h-06: a traded house: the whole trade goes back
    a.houseAway = Math.max(1, a.houseAway ?? 0);   // the account owns one elsewhere: no second try until the next hello reads it again
    if (this.houseTransferRefused(houseId, a)) return true;   // MP-08h-06: a transfer to this account, refused by the database
    for (const [realmId, m] of this.houses) {
      const h = m.get(houseId); if (!h || !h.pending || h.pending.by !== characterId) continue;
      m.delete(houseId); this.rehouse(realmId); this.stats.houses--;
      for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) this.sink(v, 'combat', { k: 'house', op: 'remove', id: houseId });
      const deed = h.pending.deed; h.pending = null;
      if (a.ch) for (const c of [a.ch.pack, a.ch.bank]) for (let j = c.items.length - 1; j >= 0; j--) if (c.items[j].id === LOCKS.KEY && c.items[j].keyId === h.flags.keyId) { c.items.splice(j, 1); c.ver++; }   // review L4: its keys go with it
      if (a.ch && deed) {
        const live = this.actors.get(characterId) === a;
        const r = this.SF.addItem(a.ch.pack, deed, live ? this.SF.EQ.capFor(a.ch) : undefined); if (!r.ok) this.SF.addItem(a.ch.bank, deed);
        if (this.ledger) this.ledger.character(characterId, { realm: realmId, op: 'house.refused', moves: {}, items: [{ sid: deed.sid, def: deed.id, qty: 1, from: 'house:' + houseId, to: characterId }], detail: { house: houseId } });
        if (live) { this.refreshInventory(a, false); this.sink(a, 'combat', { k: 'house', op: 'refused', id: houseId, msg: 'Your account already owns a house. The deed is back with you.' }); }
      }
      this.stats.housesRefused++;
      return true;
    }
    return false;
  }
  house(characterId: string, cmd: HouseCmd): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Houses are not available.';
    if (cmd.op === 'place') return this.housePlace(a, cmd);
    if (cmd.op === 'demolish') return this.houseDemolish(a, cmd);   // MP-08h-06
    if (cmd.op === 'transfer') return this.houseOffer(a, cmd);
    if (cmd.op === 'accept') return this.houseAccept(a, cmd);
    if (cmd.op === 'decline') return this.houseDecline(a, cmd);
    if (HOUSE_EDITS.has(cmd.op)) return this.houseEdit(a, cmd);
    if (HOUSE_STORE.has(cmd.op)) return this.houseStoreCmd(a, cmd);   // MP-08h-04
    return 'Unknown house command.';
  }
  /* the survey (design section 4.2, step 2): may this plan stand here, and if not why and on which tiles? Answered at once on the
     character's own channel, changing nothing; it needs a deed of that plan or the architect's surveyor's rod in the pack (the
     gateway paces it). The same checks as placing, so the ghost's green is the server's own word at that moment. */
  houseSurvey(characterId: string, cmd: { plan?: string; x?: number; y?: number; side?: string }): void {
    const a = this.actors.get(characterId); if (!a || !a.ch) return;
    const planId = String(cmd.plan || ''), plan = HS.plan(planId), side = String(cmd.side || '') as HS.Side, x = cmd.x, y = cmd.y;
    const answer = (ok: boolean, msg: string, reason?: string, tiles?: number[][]) =>
      this.sink(a, 'combat', { k: 'house', op: 'survey', plan: planId, x, y, side, ok, msg, ...(reason ? { reason } : {}), tiles: (tiles || []).slice(0, 400) });
    if (!this.housingOn) return answer(false, 'Houses cannot be placed on this server yet.');
    if (!plan) return answer(false, HS.TEXT.plan || 'No such plan.', 'plan');
    const SF = this.SF, items = a.ch.pack.items as any[];
    if (!items.some(it => it && (it.id === HS.SURVEY_ROD || it.id === HS.deedId(planId)) && SF.ITEMS[it.id])) return answer(false, 'You need that plan\'s deed or a surveyor\'s rod.');
    if (plan.later) return answer(false, HS.TEXT.later, 'later');
    if (!HS.SIDES.includes(side)) return answer(false, HS.TEXT.side, 'side');
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return answer(false, HS.TEXT.edge, 'edge');
    const why = this.houseWho(a, plan, x!, y!, side); if (why) return answer(false, why, 'who');
    const res = this.houseGround(a, planId, x!, y!, side, true);
    this.questHappened(a, { type: 'house', op: 'survey', ok: !!res.ok });   // Stage 8: A Plot of One's Own (a survey the rules answered; ok: good land)
    if (!res.ok) return answer(false, res.text, res.reason, res.tiles);
    answer(true, 'The land is good for a ' + plan.n.toLowerCase() + '.');
  }
  /* who may place here now (shared/housing.js placeRefusal): the account's limit (this realm's houses, pending ones too, and the
     others read at the hello), alive, at peace 10 s, within reach, not hunted by the law */
  private houseWho(a: Actor, plan: HS.Plan, x: number, y: number, side: HS.Side): string | null {
    let mine = a.houseAway ?? 0; for (const h of this.housesOf(a.realmId).values()) if (h.account === a.accountId) mine++;
    const noto = this.notoOf(a);
    return HS.placeRefusal({ dead: a.ghost, housesOfAccount: mine, criminal: noto === 'criminal', murderer: noto === 'murderer',
      warAgo: a.war ? 0 : this.now - (a.peaceAt ?? -1e9), dist: footDistance(HS.rects(plan, x, y, side), a.s.x, a.s.y) });
  }
  /* the ground (shared/housing.js canPlace): the exported mask, the other houses, and anyone but the placer standing on the
     footprint or its margin. The survey (survey true) does not see the hidden (no free Detecting Hidden); placing finds them: a
     hidden character there is revealed and the place refused, a hidden creature simply blocks it. */
  private houseGround(a: Actor, planId: string, x: number, y: number, side: HS.Side, survey = false) {
    const M = this.housingMask!;
    const occupied = (x0: number, y0: number, x1: number, y1: number) => {
      let hit = false; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2 + 1, found: Actor[] = [];
      this.near(a.realmId, cx, cy, r, b => {
        if (b === a || !(b.s.x >= x0 - .3 && b.s.x < x1 + .3 && b.s.y >= y0 - .3 && b.s.y < y1 + .3)) return;
        if ((b as any).gmHidden) return;   // SBX-8: a Game Master unseen is not in the way, and is not found
        if ((b as any).hidden) { if (survey) return; if ((b as any).kind === 'player') found.push(b as Actor); }
        hit = true;
      });
      for (const o of found) this.reveal(o, 'Someone laying out a house finds you where you hide.');
      if (!hit && this.chestsBy.has(a.realmId)) for (const c of this.chestsOf(a.realmId).values()) if (c.treasure && c.x + 1 > x0 && c.x < x1 && c.y + 1 > y0 && c.y < y1) { hit = true; break; }   // QA-026 (#506): a dug treasure chest is in the way
      return hit;
    };
    return HS.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [...this.housesOf(a.realmId).values()], occupied }, planId, x, y, side);
  }
  private housePlace(a: Actor, cmd: { deed?: string; x?: number; y?: number; side?: string }): string | null {
    if (!this.housingOn) return 'Houses cannot be placed on this server yet.';
    const ch = a.ch;
    if (a.ghost) return HS.placeRefusal({ dead: true });
    const deed = cmd.deed ? findSid(ch.pack.items, cmd.deed) : null; if (!deed) return 'That deed is not in your backpack.';
    const planId = HS.planOfDeed(deed.id); if (!planId) return 'That is not a house deed.';
    const plan = HS.plan(planId)!; if (plan.later) return HS.TEXT.later;
    const side = String(cmd.side || '') as HS.Side; if (!HS.SIDES.includes(side)) return HS.TEXT.side;
    const x = cmd.x, y = cmd.y; if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return HS.TEXT.edge;
    if (a.houseAway === undefined) return 'Your account\'s houses are still being looked up. Try again in a moment.';
    for (const t of this.trades.values()) if (sideOf(t, a.characterId)) return 'Finish or cancel your trade first.';
    const m = this.housesOf(a.realmId); if (m.size >= HOUSING.maxPerRealm) return 'The land registry of this realm is full.';
    const why = this.houseWho(a, plan, x!, y!, side); if (why) return why;
    const rs = HS.rects(plan, x!, y!, side), door = HS.doorOf(plan, x!, y!, side)!, inside = HS.inside(rs, Math.floor(a.s.x), Math.floor(a.s.y));
    const res = this.houseGround(a, planId, x!, y!, side);
    if (!res.ok) { this.sink(a, 'combat', { k: 'house', op: 'blocked', reason: res.reason, msg: res.text, tiles: res.tiles.slice(0, 100) }); return res.text; }
    /* everything checked: the deed leaves the pack and the house stands, in this one step */
    const i = ch.pack.items.indexOf(deed); if (i < 0) return 'That deed is not in your backpack.';
    if (deed.qty > 1) return 'That deed cannot be used.';   // deeds never stack; a stacked one is not a deed this build made
    const now = this.houseClock(a.realmId);
    const h: House = { id: crypto.randomUUID(), realmId: a.realmId, plan: planId, x: x!, y: y!, side, name: HS.cleanName(a.info.name + '\'s ' + plan.n.toLowerCase(), plan.n),
      owner: a.characterId, account: a.accountId, ownerName: a.info.name, lists: { coowners: [], friends: [], bans: [], names: {} }, up: HS.fresh(planId, now), createdAt: now, pending: { by: a.characterId, deed },
      flags: { keyId: newHouseKeyId(), open: false }, rev: 1, saved: 1, dirtyBy: new Set<string>(), doorOpen: false, doorUntil: 0, doorCd: 0,
      store: new Map(), unsaved: new Map(), irev: 0 };
    ch.pack.items.splice(i, 1); ch.pack.ver++;
    const keys = this.houseKeys(a, h);   // MP-08h-03: two keys come with the house, one in the pack and one in the bank (design 5.2)
    m.set(h.id, h);
    try {
      this.rehouse(a.realmId); this.stats.houses++; this.stats.housesPlaced++;
      const walled = !inside && !COL.canStand(this.worldOf(a.realmId), a.s.x, a.s.y);   // standing on the wall line itself
      if (inside || walled) { const q = HS.outside(door); a.s.x = q.x; a.s.y = q.y; a.inputs = []; a.changed = true; a.dirty = true; this.place(a); }
      stamp(this.SF, allItems(ch));   // the keys' ids, for the journal row
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.place', moves: {}, items: [{ sid: deed.sid, def: deed.id, qty: 1, from: a.characterId, to: 'house:' + h.id } as ItemMove]
        .concat(keys.map(k => ({ sid: k.sid, def: LOCKS.KEY, qty: 1, from: 'house:' + h.id, to: a.characterId } as ItemMove))), detail: { house: h.id, plan: planId, x, y, side } });
      const ev = { k: 'house', op: 'add', h: this.houseView(h, now) };   // no placer id: the whole realm hears it
      for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev);
      this.sink(a, 'combat', { k: 'house', op: 'placed', id: h.id, msg: 'Your ' + plan.n.toLowerCase() + ' stands. It is saved as soon as the server confirms.', ...(inside || walled ? { moved: [Math.round(a.s.x * 100) / 100, Math.round(a.s.y * 100) / 100] } : {}) });
      this.inventoryChanged(a, true);
    } catch (e) {   // put the realm back (the command puts the character and the journal back)
      for (const k of keys) { for (const c of [ch.pack, ch.bank]) { const j = c.items.indexOf(k); if (j >= 0) { c.items.splice(j, 1); c.ver++; } } }
      m.delete(h.id); this.stats.houses = [...this.houses.values()].reduce((n, x) => n + x.size, 0); try { this.rehouse(a.realmId); } catch { /* */ }
      for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', { k: 'house', op: 'remove', id: h.id });   // in case the add went out
      throw e;
    }
    return null;
  }
  /* ---------- MP-08h-04: what a house holds (docs/design/HOUSING.md section 6, docs/server/HOUSING.md "Contents") ----------
     Lock downs and secure containers. Every item that enters a house comes straight from the actor's backpack and every item that
     leaves it goes straight into the actor's backpack, in one step, and the actor's item write carries the house's rows for those
     items (Gateway.saveItems → houseItemWrites → HouseStore.itemsIn), so the item leaves the backpack in the database exactly when
     its house row arrives, and the other way round: never both, never neither. An item changed by one character stays that
     character's until the write carrying it commits (h.unsaved): nobody else may touch it meanwhile ('a moment'), so no two writes
     ever race over one row. Nothing in a house is reachable by stealing, snooping, Far Hand or a pick: it is in nobody's pack and not
     on the ground. Loose items dropped on a house floor stay ordinary ground piles. */
  /* at boot, with the houses: every stored item of the realm's houses (one a character also holds is left out by the query: the
     character's copy is the property). A row that no longer fits (unknown item, a container that is not there) is skipped, not
     deleted, and reported. */
  private async loadHouseItems(realmId: string, skipped: { id: string; why: string }[]) {
    const store = this.houseStore; if (!store || typeof store.loadItems !== 'function') return;
    const rules = adapter.load(), SF = rules.SF, m = this.housesOf(realmId), seen = new Set<string>(), inside: { sid: string; h: House; t: HouseThing }[] = [];
    const rows = await store.loadItems(realmId);
    if (rows.length >= HOUSING.itemLoadLimit) for (const hh of m.values()) hh.held = true; if (rows.length >= HOUSING.itemLoadLimit) skipped.push({ id: 'items', why: 'the realm\'s house items reached the load limit (' + HOUSING.itemLoadLimit + '): the rest are not served' });   // review I1
    for (const r of rows) {
      const o = thingFromRow(r), h = o ? m.get(o.house) : undefined;
      const ok = !!o && !!h && !seen.has(o.sid) && Object.prototype.hasOwnProperty.call(SF.ITEMS, o.thing.it.id) && Number.isSafeInteger(o.thing.it.qty) && o.thing.it.qty >= 1
        && rules.checkStoredItem({ item_def: o.thing.it.id, qty: o.thing.it.qty, container: 'pack', slot: null }) === null;
      if (!ok) { if (h) h.held = true; else if (r && m.get(String(r.house_id))) m.get(String(r.house_id))!.held = true; skipped.push({ id: 'item:' + String(r && r.id), why: !o ? 'unreadable house item' : !h ? 'house item of a house not standing' : 'bad house item' }); this.stats.houseItemsSkipped++; continue; }
      seen.add(o!.sid);
      if (o!.thing.st === 'in') { inside.push({ sid: o!.sid, h: h!, t: o!.thing }); continue; }
      h!.store.set(o!.sid, o!.thing); this.stats.houseItemsLoaded++;
    }
    for (const x of inside) {   // contents after their containers
      const b = x.h.store.get(x.t.box!); if (!b || b.st !== 'secure') { x.h.held = true; skipped.push({ id: 'item:' + x.sid, why: 'house item in a container that is not there' }); this.stats.houseItemsSkipped++; continue; }
      x.t.x = b.x; x.t.y = b.y; x.h.store.set(x.sid, x.t); this.stats.houseItemsLoaded++;
    }
    for (const h of m.values()) stamp(SF, [...h.store.values()].map(t => t.it));
  }
  /* what everyone in the realm sees of a house's lock downs and secure containers: the item kind and where it stands, never an id */
  /* the things event for one character: SBX-1b w: 1 when it may work at the house's crafting stations (the client's craft window) */
  private houseThingsEv(h: House, a: Actor, t = this.houseThingsView(h)) { const F = this.SF && this.SF.FURN, ev: any = { k: 'house', op: 'things', id: h.id, t }; if (F && F.stationUser && F.stationUser(this.roleIn(h, a))) ev.w = 1; return ev; }
  private houseThingsView(h: House) { const out: { d: string; x: number; y: number; s?: 1; r?: number; m?: string; z?: number }[] = []; const F = this.SF.FURN; for (const t of h.store.values()) if (t.st !== 'in') {
    if (t.st === 'secure') { const o: { d: string; x: number; y: number; s: 1; r?: number; z?: number } = { d: t.it.id, x: hr2(t.x), y: hr2(t.y), s: 1 }; if (F && F.facing(t.it)) o.r = F.facing(t.it); if (F && F.height(t.it)) o.z = F.height(t.it); out.push(o); continue; }
    const o: { d: string; x: number; y: number; r?: number; m?: string; z?: number } = { d: t.it.id, x: hr2(t.x), y: hr2(t.y) };
    if (F) { if (F.facing(t.it)) o.r = F.facing(t.it); if (F.is(t.it)) { const m = F.woodOf(t.it); if (m && F.WOODART[t.it.id]) o.m = m; } }   // SBX-1a: r, a piece of furniture's facing (SBX-1c: any lock down's, mirrored); CRAFT-07: m, the wood it is drawn in
    if (F && F.height(t.it)) o.z = F.height(t.it);   // SBX-1c: z, how high above the floor it stands
    out.push(o);
  } return out; }
  /* the house items this character changed that the database does not hold yet: every write of the character carries them */
  houseItemWrites(characterId: string): HouseItemWrite[] {
    const out: HouseItemWrite[] = [];
    for (const m of this.houses.values()) for (const h of m.values()) for (const [sid, u] of h.unsaved) {
      if (u.by !== characterId) continue;
      const t = h.store.get(sid), p = t ? publicItem(t.it) : null;
      out.push({ house: h.id, realmId: h.realmId, sid, rev: u.rev, row: t && p ? { def: p.itemDef, qty: p.qty, props: p.props, st: t.st, x: t.x, y: t.y, ...(t.box ? { box: t.box } : {}), ...(t.acc ? { acc: t.acc } : {}) } : null });
    }
    return out;
  }
  houseItemsDue(characterId: string) { for (const m of this.houses.values()) for (const h of m.values()) for (const u of h.unsaved.values()) if (u.by === characterId) return true; return false; }
  /* a write carrying these rows (as they were at revision rev) committed: those changes are the database's now */
  houseItemsWritten(list: HouseItemWrite[]) {
    for (const w of list) { const h = this.housesOf(w.realmId).get(w.house); if (!h) continue; const u = h.unsaved.get(w.sid); if (u && u.rev === w.rev) h.unsaved.delete(w.sid); }
  }
  /* someone else's change to this item is still being written */
  private houseBusy(h: House, sid: string, a: Actor) { const u = h.unsaved.get(sid); return !!u && u.by !== a.characterId; }
  private houseTouch(h: House, sid: string, a: Actor, box?: string) { h.unsaved.set(sid, box ? { by: a.characterId, rev: ++h.irev, box } : { by: a.characterId, rev: ++h.irev }); }   // box: the container it went into or came out of (review L1)
  /* house { op: 'down' | 'release' | 'secure' | 'access' | 'put' | 'take', id, item, box?, access? }: a value command (answered after
     commit). If anything throws the house's contents are put back (World.command puts the character and the journal back). */
  private houseStoreCmd(a: Actor, cmd: HouseCmd): string | null {
    if (!this.housingOn) return 'Houses are not available on this server.';
    const h = this.houseFor(a, cmd.id); if (!h) return 'That house is gone.';
    for (const t of this.trades.values()) if (sideOf(t, a.characterId)) return 'Finish or cancel your trade first.';
    const before = { store: new Map([...h.store].map(([k, t]) => [k, Object.assign({}, t)])), unsaved: new Map(h.unsaved), irev: h.irev };
    try { return this.houseStoreOp(a, h, cmd); } catch (e) { h.store = before.store; h.unsaved = before.unsaved; h.irev = before.irev; throw e; }
  }
  private houseStoreOp(a: Actor, h: House, cmd: HouseCmd): string | null {
    const SF = this.SF, ch = a.ch, role = this.roleIn(h, a), me = a.characterId, H = 'house:' + h.id;
    const rs = HS.rects(h.plan, h.x, h.y, h.side), inside = HS.inside(rs, Math.floor(a.s.x), Math.floor(a.s.y));
    const near = (t: HouseThing) => Math.hypot(t.x - a.s.x, t.y - a.s.y) <= HS.STORE.REACH;
    const cap = SF.EQ.capFor(ch), packFits = (it: any) => SF.addItem({ items: ch.pack.items.map((i: any) => Object.assign({}, i)), ver: 0 }, Object.assign({}, it), cap).ok;
    const journal = (op: string, items: ItemMove[], detail: Record<string, unknown>) => { if (this.ledger) this.ledger.character(me, { realm: a.realmId, op: 'house.' + op, moves: {}, items, detail: Object.assign({ house: h.id }, detail) }); };
    const done = (msg: string) => {
      this.stats.houseStores++; this.inventoryChanged(a, true);   // the write that carries the house rows with the backpack
      this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg });
      this.sink(a, 'combat', { k: 'house', op: 'storage', s: this.storageView(h, a) });
      if (cmd.op !== 'put' && cmd.op !== 'take' && cmd.op !== 'access' && cmd.op !== 'bind') { const t = this.houseThingsView(h); for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId && v.houseIn === h.id) this.sink(v, 'combat', this.houseThingsEv(h, v, t)); if (a.houseIn !== h.id) { a.houseIn = h.id; this.sink(a, 'combat', this.houseThingsEv(h, a, t)); } }   // review M1: only to those inside
      return null;
    };
    if (a.ghost) return 'The dead cannot do that.';
    if (h.pending) return 'The house is still being saved. Try again in a moment.';
    switch (cmd.op) {
      case 'down': case 'secure': {
        const it = typeof cmd.item === 'string' ? ch.pack.items.find((i: any) => i && i.sid === cmd.item) : null; if (!it) return 'That item is not in your backpack.';
        const secure = cmd.op === 'secure', spot = { x: hr2(a.s.x), y: hr2(a.s.y) };
        const why = HS.downRefusal({ role, inside, dead: a.ghost, pending: !!h.pending, neglected: HS.condition(h.up, this.houseClock(h.realmId)).noNewLockdowns, used: HS.storeUsed(h.store.values()), plan: h.plan, it, def: SF.ITEMS[it.id], secure })
          || (SF.itemShapeOk(it) ? null : 'That item is damaged.'); if (why) return why;
        const acc = secure ? (HS.ACCESS.includes(cmd.access as HS.Access) ? cmd.access as HS.Access : HS.STORE.ACCESS) : undefined;
        if (acc === 'owner' && role !== 'owner') return 'Only the owner may keep a container to the owner alone.';   // review L2
        ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
        for (const k of ['equipped', 'slot']) delete it[k];
        const t: HouseThing = secure ? { it, st: 'secure', x: spot.x, y: spot.y, acc } : { it, st: 'down', x: spot.x, y: spot.y };
        h.store.set(it.sid, t); this.houseTouch(h, it.sid, a);
        journal(cmd.op, [{ sid: it.sid, def: it.id, qty: it.qty, from: me, to: H } as ItemMove], secure ? { access: acc } : {});
        if (!secure && HS.isLibrary(it) && HS.isPublic(h)) this.houseNews(h);   // SBX-2: a public house's new rune library is news
        return done(secure ? 'You secure the ' + this.itemName(it) + ': it opens for ' + HS.ACCESS_N[acc!] + '.' : 'You lock down the ' + this.itemName(it) + '.');
      }
      case 'release': {
        const sid = String(cmd.item || ''), t = h.store.get(sid); if (!t || t.st === 'in') return 'That is not locked down here.';
        if (!HS.may(role, 'release')) return 'Only the owner or a co-owner may release things here.';
        if (!inside || !near(t)) return 'Walk up to it.';
        if (this.houseBusy(h, sid, a)) return 'Someone else\'s change to that is still being saved. Try again in a moment.';
        if (t.st === 'secure') { for (const x of h.store.values()) if (x.st === 'in' && x.box === sid) return 'Empty it first.';
          for (const u of h.unsaved.values()) if (u.box === sid && u.by !== a.characterId) return 'Someone else\'s change to what was in it is still being saved. Try again in a moment.'; }   // review L1: never a row left pointing at a container that is gone
        if (!packFits(t.it)) return 'Your backpack has no room for that.';
        h.store.delete(sid); this.houseTouch(h, sid, a);
        if (SF.FURN) SF.FURN.unplace(t.it);   // SBX-1c: no height in a pack; a mirrored candle stacks with its like again
        const r = SF.addItem(ch.pack, t.it, cap); if (!r.ok) throw new Error('house release: the item did not fit after all');
        journal('release', [{ sid, def: t.it.id, qty: t.it.qty, from: H, to: me } as ItemMove], {});
        return done('You release the ' + this.itemName(t.it) + ' into your backpack.');
      }
      case 'access': {
        const sid = String(cmd.box || cmd.item || ''), t = h.store.get(sid); if (!t || t.st !== 'secure') return 'That is not a secure container here.';
        if (!HS.may(role, 'access')) return 'Only the owner or a co-owner may change who opens it.';
        if (!HS.ACCESS.includes(cmd.access as HS.Access)) return 'Choose who may open it.';
        if (cmd.access === 'owner' && role !== 'owner') return 'Only the owner may keep a container to the owner alone.';
        if (t.acc === 'owner' && role !== 'owner') return 'Only the owner may change that one.';
        if (this.houseBusy(h, sid, a)) return 'Someone else\'s change to that is still being saved. Try again in a moment.';
        if (t.acc === cmd.access) return null;
        t.acc = cmd.access as HS.Access; this.houseTouch(h, sid, a);
        journal('access', [], { box: sid, access: t.acc });
        return done('It now opens for ' + HS.ACCESS_N[t.acc] + '.');
      }
      case 'turn': case 'nudge': case 'lift': {   // SBX-1a: a lock down turned one facing on, or nudged a quarter pace (SBX-1c: or a fine step, or raised or lowered; any lock down, src/furniture.js SF.FURN)
        const F = SF.FURN, sid = String(cmd.item || ''), t = h.store.get(sid); if (!t || (t.st !== 'down' && t.st !== 'secure')) return 'That is not locked down here.';
        const why = F.arrangeRefusal({ role, inside, near: near(t), it: t.it }); if (why) return why;
        if (this.houseBusy(h, sid, a)) return 'Someone else\'s change to that is still being saved. Try again in a moment.';
        const fine = cmd.fine === 1;
        if (cmd.op === 'turn') {
          const fr = F.turned(t.it); if (fr === F.facing(t.it)) return 'It looks the same from every side.';
          if (fr) t.it.fr = fr; else delete t.it.fr; this.houseTouch(h, sid, a);
          journal('turn', [], { item: sid, fr });
          return done('You turn the ' + this.itemName(t.it) + '.');
        }
        if (cmd.op === 'lift') {
          const z = F.lifted(F.height(t.it), String(cmd.dir || ''), fine); if (z === null) return cmd.dir === 'up' ? 'It will go no higher.' : 'It is on the floor.';
          F.setHeight(t.it, z); this.houseTouch(h, sid, a);
          journal('lift', [], { item: sid, z });
          return done(z ? 'You raise the ' + this.itemName(t.it) + ' (' + z.toFixed(2) + ').' : 'You set the ' + this.itemName(t.it) + ' on the floor.');
        }
        const to = F.nudged((tx: number, ty: number) => HS.inside(rs, tx, ty), t.x, t.y, String(cmd.dir || ''), fine); if (!to) return 'It will not go any further that way.';
        t.x = to.x; t.y = to.y; this.houseTouch(h, sid, a);
        if (t.st === 'secure') for (const x of h.store.values()) if (x.st === 'in' && x.box === sid) { x.x = to.x; x.y = to.y; }   // its contents stand where it stands (as on loading)
        journal('nudge', [], { item: sid, x: to.x, y: to.y });
        return done('You move the ' + this.itemName(t.it) + '.');
      }
      case 'bind': {   // SBX-2: Recall scrolls from the backpack bound into a rune library as charges (anyone who may use it: a gift to the house)
        const MG = SF.MAGERY, sid = String(cmd.item || ''), t = h.store.get(sid); if (!t || t.st !== 'down' || !HS.isLibrary(t.it)) return 'That is not a rune library here.';
        const why = HS.libraryRefusal({ role, open: HS.isPublic(h), inside, near: near(t), dead: a.ghost }); if (why) return why;
        if (this.houseBusy(h, sid, a)) return 'Someone else\'s change to that is still being saved. Try again in a moment.';
        const r = MG.tomeCharge(ch.pack, t.it, true); if (!r.ok) return r.reason;
        this.houseTouch(h, sid, a);
        journal('bind', [{ def: r.scroll, qty: r.n, from: me } as ItemMove], { item: sid, scroll: r.scroll, n: r.n, charges: MG.tomeCharges(t.it) });
        return done(r.n + ' scroll' + (r.n === 1 ? '' : 's') + ' bound into the rune library (' + MG.tomeCharges(t.it) + ' charges).');
      }
      case 'put': {
        const box = String(cmd.box || ''), b = h.store.get(box); if (!b || b.st !== 'secure') return 'That is not a secure container here.';
        const it = typeof cmd.item === 'string' ? ch.pack.items.find((i: any) => i && i.sid === cmd.item) : null; if (!it) return 'That item is not in your backpack.';
        let n = 0; for (const x of h.store.values()) if (x.st === 'in' && x.box === box) n++;
        const why = HS.putRefusal({ role, access: b.acc!, inside, n, it, def: SF.ITEMS[it.id], dead: a.ghost }) || (near(b) ? null : 'Walk up to it.') || (SF.itemShapeOk(it) ? null : 'That item is damaged.'); if (why) return why;
        if (this.houseBusy(h, box, a)) return 'Someone else\'s change to that container is still being saved. Try again in a moment.';   // its own row first: never contents of a container the database may not hold
        ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
        for (const k of ['equipped', 'slot']) delete it[k];
        h.store.set(it.sid, { it, st: 'in', x: b.x, y: b.y, box }); this.houseTouch(h, it.sid, a, box);
        journal('put', [{ sid: it.sid, def: it.id, qty: it.qty, from: me, to: H } as ItemMove], { box });
        return done('You put the ' + this.itemName(it) + ' away.');
      }
      case 'take': {
        const sid = String(cmd.item || ''), t = h.store.get(sid); if (!t || t.st !== 'in') return 'That is not in there.';
        const b = h.store.get(t.box!); if (!b || b.st !== 'secure') return 'That is not in there.';
        if (!HS.secureOpen(role, b.acc!)) return 'That container is locked to you.';
        if (!inside || !near(b)) return 'Walk up to it.';
        if (this.houseBusy(h, sid, a)) return 'Someone else\'s change to that is still being saved. Try again in a moment.';
        if (!packFits(t.it)) return 'Your backpack has no room for that.';
        h.store.delete(sid); this.houseTouch(h, sid, a, t.box);
        const r = SF.addItem(ch.pack, t.it, cap); if (!r.ok) throw new Error('house take: the item did not fit after all');
        journal('take', [{ sid, def: t.it.id, qty: t.it.qty, from: H, to: me } as ItemMove], { box: t.box });
        return done('You take the ' + this.itemName(t.it) + '.');
      }
    }
    return 'Unknown house command.';
  }
  private itemName(it: any) { const d = this.SF.ITEMS[it.id]; return String(d && d.n ? d.n : it.id).toLowerCase(); }
  /* house { op: 'storage', id }: what this character may see of the house's contents (read only, answered at once). Everyone inside
     sees the counts; the owner and co-owners see every lock down and secure container (with their ids, to release or set them); a
     secure container's contents only to those its access lets in, standing inside. */
  houseStorage(characterId: string, id: unknown): void {
    const a = this.actors.get(characterId); if (!a || !a.ch) return;
    const h = this.houseFor(a, id); if (!h) { this.sink(a, 'combat', { k: 'refused', what: 'house', reason: 'That house is gone.' }); return; }
    if (!this.atSign(a, h)) { this.sink(a, 'combat', { k: 'refused', what: 'house', reason: 'Walk up to the house.' }); return; }
    this.sink(a, 'combat', { k: 'house', op: 'storage', s: this.storageView(h, a) });
  }
  private storageView(h: House, a: Actor) {
    const role = this.roleIn(h, a), plan = HS.plan(h.plan)!, used = HS.storeUsed(h.store.values()), co = HS.may(role, 'down');
    const inside = HS.inside(HS.rects(h.plan, h.x, h.y, h.side), Math.floor(a.s.x), Math.floor(a.s.y));
    const out: any = { id: h.id, role, inside: inside ? 1 : 0, down: used.down, downCap: plan.lockdowns, secure: used.secure, secureCap: plan.secures, box: HS.STORE.BOX, reach: HS.STORE.REACH,
      neglected: HS.condition(h.up, this.houseClock(h.realmId)).noNewLockdowns ? 1 : 0, items: [] as any[], boxes: [] as any[] };
    const libOk = HS.libraryRefusal({ role, open: HS.isPublic(h), inside: true, near: true }) === null;   // SBX-2: the rune libraries this character may use
    if (libOk) out.lib = [];
    for (const [sid, t] of h.store) {
      if (t.st === 'down' && co) out.items.push(Object.assign(shownItem(this.SF, t.it, a.characterId), { x: hr2(t.x), y: hr2(t.y) }));
      if (t.st === 'down' && libOk && HS.isLibrary(t.it)) out.lib.push(Object.assign(shownItem(this.SF, t.it, a.characterId), { x: hr2(t.x), y: hr2(t.y) }));
      if (t.st !== 'secure') continue;
      const open = inside && HS.secureOpen(role, t.acc!);
      if (!co && !open) continue;
      const b: any = Object.assign(shownItem(this.SF, t.it, a.characterId), { x: hr2(t.x), y: hr2(t.y), acc: t.acc, open: open ? 1 : 0, n: 0 });
      if (open) b.in = []; for (const x of h.store.values()) if (x.st === 'in' && x.box === sid) { b.n++; if (open) b.in.push(shownItem(this.SF, x.it, a.characterId)); }
      out.boxes.push(b);
    }
    return out;
  }

  /* ---------- UOR-4a: player vendors (vendors.ts, docs/server/VENDORS.md, docs/design/VENDORS.md) ----------
     vendor { op, … }: open (look, answered at once), place (a contract from the backpack, inside a house the character owns or
     co-owns), and for the vendor's owner stock, price, take, give, collect, rename, dismiss; for anyone else buy. Every op but
     open is a value command (confirmed after commit): the change rides the character's own item write with the realm's 'vendors'
     row (Gateway.saveItems while vendorDue). One character at a time may have unsaved changes to a vendor (VendorBook.touch,
     busy). A vendor is a keeper (post kind 'vendor') in this.keepers, so it stands in the grid and is seen like a shopkeeper. */
  private vendorBooks = new Map<string, VendorBook>();
  vendorsLive = false;
  private vendorMade: (() => void) | null = null;   // a command's vendor changes, put back if it throws (World.command)
  private vendorClock = new Map<string, number>();
  vendorsOf(realmId: string): VendorBook { let B = this.vendorBooks.get(realmId); if (!B) this.vendorBooks.set(realmId, B = new VendorBook(realmId)); return B; }
  get vendorsOn() { return this.vendorsLive && this.housingOn && !!this.ledger; }
  private vendorShown(v: Omit<Vendor, 'keeper'>) { return v.name + ', ' + HS.VENDOR.TITLE; }
  private vendorKeeper(realmId: string, v: Omit<Vendor, 'keeper'>): Keeper {
    const k: Keeper = { kind: 'npc', nid: this.nextNid++, realmId, s: { x: v.x, y: v.y, sect: 0 }, speed: 0, changed: false, cell: -1, slot: -1,
      post: { key: 'pv:' + v.id, role: 'vendor', kind: 'vendor', name: this.vendorShown(v), x: v.x, y: v.y, town: null } };
    this.keepers.set(k.nid, k); this.place(k); return k;
  }
  private vendorUnkeep(v: Vendor) { if (this.keepers.get(v.keeper.nid) === v.keeper) { this.keepers.delete(v.keeper.nid); this.unplace(v.keeper); } }
  vendorOfKeeper(k: Keeper): Vendor | null { const v = this.vendorBooks.get(k.realmId)?.byNid.get(k.nid); return v && !v.gone ? v : null; }
  /* the living system's restore: the realm's vendors from their row, standing where they stood */
  restoreVendors(realmId: string, data: any) {
    const B = this.vendorsOf(realmId); for (const v of B.byId.values()) this.vendorUnkeep(v); B.clear();
    if (!this.SF) return { vendors: 0, goods: 0, dropped: 0, why: [] as string[] };
    const r = unpackVendors(data, this.SF); let goods = 0;
    for (const o of r.vendors) { o.realmId = realmId; B.add(Object.assign(o, { keeper: this.vendorKeeper(realmId, o) }) as Vendor); goods += o.goods.length; }
    B.kept = r.kept;
    return { vendors: r.vendors.length, goods, dropped: r.dropped, why: r.why };
  }
  /* a vendors row this process cannot read: kept as it was, every vendor closed (docs/server/VENDORS.md) */
  freezeVendors(realmId: string, data: unknown) {
    const B = this.vendorsOf(realmId); for (const v of B.byId.values()) this.vendorUnkeep(v); B.clear(); B.frozen = data;
  }
  /* the wage, from the living world's pulse: realm seconds by the wall clock while this process serves the realm */
  vendorPulse(realmId: string) {
    const B = this.vendorBooks.get(realmId), now = Date.now(), last = this.vendorClock.get(realmId) ?? now; this.vendorClock.set(realmId, now);
    if (!B || !B.byId.size || B.frozen) return;
    /* a vendor whose house is gone (its owner's account deleted, or demolished) stops trading: it quits, keeping goods and gold */
    if (this.houseStore && this.housesLoaded.has(realmId)) for (const v of B.byId.values()) if (!v.gone && !v.quit && !v.dirtyBy && !this.vendorHouse(v)) {
      v.quit = true; v.rev++; this.stats.vendorsQuit++; this.event(realmId, v.x, v.y, { k: 'vendor', t: v.keeper.nid, quit: true });
    }
    B.pulse((now - last) / 1000, (v, wage) => {
      if (this.ledger) this.ledger.sys(realmId, 'vendors', { op: 'vendor.wage', category: 'vendor_wage', gold: -wage, moves: { [vholder(v.id)]: -wage }, items: [], detail: { vendor: v.id, owner: v.owner } });
      this.stats.vendorWages++;
    }, (v, wage) => {
      this.stats.vendorsQuit++;
      this.event(realmId, v.x, v.y, { k: 'vendor', t: v.keeper.nid, quit: true });
      const o = this.actors.get(v.owner); if (o && o.realmId === realmId) this.sink(o, 'combat', { k: 'vendor', op: 'quit', id: v.id, msg: v.name + ' could not be paid (' + wage + ' gold a day) and has quit. Your goods wait with them: dismiss them to take everything back.' });
    });
  }
  /* the gateway: does this character's next write carry the vendors row? */
  vendorDue(characterId: string) { for (const B of this.vendorBooks.values()) if (B.due(characterId)) return true; return false; }
  vendorsSaved(characterId: string) { for (const B of this.vendorBooks.values()) B.written(characterId); }
  vendorsFailed(characterId: string) { for (const B of this.vendorBooks.values()) B.failed(characterId); }
  /* everything about a vendor a command may change, put back if the command throws */
  private vendorUndoable(B: VendorBook, v: Vendor, isNew = false) {
    if (isNew) { const prev = this.vendorMade; this.vendorMade = () => { B.drop(v); this.vendorUnkeep(v); if (prev) prev(); }; return; }
    const s = { gold: v.gold, goods: v.goods.map(g => Object.assign({}, g)), peak: v.peak, name: v.name, quit: v.quit, worked: v.worked, rev: v.rev, dirtyBy: v.dirtyBy, base: v.base, inDb: v.inDb, gone: v.gone, post: v.keeper.post }, prev = this.vendorMade;
    this.vendorMade = () => { const wasGone = v.gone; Object.assign(v, { gold: s.gold, goods: s.goods, peak: s.peak, name: s.name, quit: s.quit, worked: s.worked, rev: s.rev, dirtyBy: s.dirtyBy, base: s.base, inDb: s.inDb, gone: s.gone }); v.keeper.post = s.post;
      if (wasGone && !s.gone && !this.keepers.has(v.keeper.nid)) { this.keepers.set(v.keeper.nid, v.keeper); this.place(v.keeper); } if (prev) prev(); };
  }
  private vendorHouse(v: { realmId: string; house: string }) { return this.housesOf(v.realmId).get(v.house) || null; }
  private vendorRole(h: House | null, a: Actor): HS.Role { return h ? HS.roleOf({ owner: h.owner, account: h.account, coowners: h.lists.coowners, friends: h.lists.friends, bans: h.lists.bans }, { id: a.characterId, account: a.accountId }) : 'anyone'; }
  /* the vendor a command names, and whether this character may deal with it from where it stands */
  private vendorReach(a: Actor, nid: unknown): { v: Vendor; B: VendorBook } | string {
    if (!this.vendorsOn) return 'Vendors are not open on this server yet.';
    if (a.ghost) return 'The vendor cannot see you.';
    const B = this.vendorsOf(a.realmId); if (B.frozen) return 'The vendors are closed while their ledger is looked into.';
    const v = Number.isSafeInteger(nid) ? B.byNid.get(nid as number) : undefined;
    if (!v || v.gone) return 'There is no vendor there.';
    if (Math.hypot(v.x - a.s.x, v.y - a.s.y) > HS.VENDOR.REACH + .25) return 'Walk up to the vendor.';
    const h = this.vendorHouse(v);
    if (h) { if (!HS.inside(HS.rects(h.plan, h.x, h.y, h.side), Math.floor(a.s.x), Math.floor(a.s.y))) return 'Step inside to deal with the vendor.'; if (this.vendorRole(h, a) === 'banned') return 'You are banned from this house.'; }
    else if (v.owner !== a.characterId) return v.name + ' has no house to trade in and sells nothing.';   // fails closed: only its owner may still take everything back
    return { v, B };
  }
  /* what a character sees at a vendor: its goods and prices; its owner also sees the gold it holds and its wage */
  vendorView(a: Actor, v: Vendor, msg?: string) {
    const SF = this.SF, mine = v.owner === a.characterId, wage = wageOf(v);
    this.sink(a, 'combat', Object.assign({ k: 'vendor', op: 'view', nid: v.keeper.nid, id: v.id, name: this.vendorShown(v), owner: v.ownerName, mine, quit: v.quit, goods: goodsView(v, this.SF, a.characterId),
      purse: SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold') }, mine ? { gold: v.gold, wage, days: wage > 0 ? Math.floor(v.gold / wage) : 0, left: Math.max(0, Math.round(HS.VENDOR.DAY - v.worked)), slots: HS.VENDOR.GOODS } : {}, msg ? { msg } : {}));
  }
  vendorOpen(characterId: string, cmd: { at?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Vendors are not available.';
    const r = this.vendorReach(a, cmd.at); if (typeof r === 'string') return r;
    this.vendorView(a, r.v); return null;
  }
  vendor(characterId: string, cmd: VendorCmd): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Vendors are not available.';
    if (cmd.op === 'place') return this.vendorPlace(a, cmd);
    const r = this.vendorReach(a, cmd.at); if (typeof r === 'string') return r;
    const { v, B } = r, busy = B.busy(v, characterId); if (busy) return busy;
    if (cmd.op === 'buy') return this.vendorBuy(a, B, v, cmd);
    if (v.owner !== characterId) return 'Only the one who hired this vendor may do that.';
    return this.vendorManage(a, B, v, cmd);
  }
  private vendorPlace(a: Actor, cmd: VendorCmd): string | null {
    if (!this.vendorsOn) return 'Vendors are not open on this server yet.';
    const SF = this.SF, it = cmd.item ? findSid(a.ch.pack.items, cmd.item) : null;
    if (!it || it.id !== HS.VENDOR.CONTRACT) return 'Use a vendor contract from your backpack.';
    const x = cmd.x, y = cmd.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return 'Choose where the vendor should stand.';
    const B = this.vendorsOf(a.realmId); if (B.frozen) return 'The vendors are closed while their ledger is looked into.';
    if (B.byId.size >= VENDORS.maxPerRealm || !B.roomy()) return 'No more vendors may be hired in this realm.';
    let h: House | null = null; for (const o of this.housesOf(a.realmId).values()) if (HS.inside(HS.rects(o.plan, o.x, o.y, o.side), Math.floor(x!), Math.floor(y!))) { h = o; break; }
    if (!h) return 'A vendor stands inside a house.';
    const here = B.inHouse(h.id), near = here.some(o => Math.hypot(o.x - x!, o.y - y!) < HS.VENDOR.SPACING);
    const why = HS.vendorPlaceRefusal({ dead: a.ghost, role: this.vendorRole(h, a), pending: !!h.pending, inside: HS.vendorSpotOk(HS.rects(h.plan, h.x, h.y, h.side), x!, y!), dist: Math.hypot(a.s.x - x!, a.s.y - y!), here: here.length, cap: HS.vendorsFor(h.plan), near });
    if (why) return why;
    if (this.tradeBy.has(a.characterId)) return 'Finish your trade first.';
    const o = freshVendor({ realmId: a.realmId, house: h.id, owner: a.characterId, account: a.accountId, ownerName: a.info.name, x: r3(x!), y: r3(y!), now: Math.floor(Date.now() / 1000) });
    const v = Object.assign(o, { keeper: null as unknown as Keeper }) as Vendor;
    B.touch(v, a.characterId); v.keeper = this.vendorKeeper(a.realmId, o); B.add(v); this.vendorUndoable(B, v, true);
    a.ch.pack.items.splice(a.ch.pack.items.indexOf(it), 1); a.ch.pack.ver++;
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'vendor.place', moves: {}, items: [{ sid: it.sid, def: it.id, qty: it.qty, from: a.characterId, to: vholder(v.id) }], detail: { vendor: v.id, house: h.id, x: v.x, y: v.y } });
    this.stats.vendorsPlaced++;
    this.inventoryChanged(a, true);
    this.vendorView(a, v, v.name + ' is hired. Hand them goods to sell, and gold for their wage: ' + HS.vendorWage([]) + ' gold a day, more as the stall fills.');
    return null;
  }
  private vendorBuy(a: Actor, B: VendorBook, v: Vendor, cmd: VendorCmd): string | null {
    const SF = this.SF, ch = a.ch;
    if (v.quit) return v.name + ' has quit and sells nothing.';
    if (v.owner === a.characterId) return 'Take your own goods back instead.';
    const g = v.goods.find(x => x.it.sid === cmd.item); if (!g) return 'That is no longer for sale.';
    if (cmd.price !== g.price) return 'The price has changed: it is now ' + g.price.toLocaleString('en-GB') + ' gold.';
    if (this.tradeBy.has(a.characterId)) return 'Finish your trade first.';
    const pack = SF.count(ch.pack, 'gold'), bank = SF.count(ch.bank, 'gold'), price = g.price;
    if (pack + bank < price) return 'You have ' + (pack + bank).toLocaleString('en-GB') + ' gold with you and in the bank; that costs ' + price.toLocaleString('en-GB') + '.';
    const fromPack = Math.min(pack, price), fromBank = price - fromPack;
    /* room first, on a copy of the backpack: nothing changes unless it fits */
    const probe = { items: ch.pack.items.map((i: any) => Object.assign({}, i)), ver: 0 }; if (fromPack) SF.removeQty(probe, 'gold', fromPack);
    const fit = SF.addItem(probe, Object.assign({}, g.it), SF.EQ.capFor(ch)); if (!fit.ok) return 'Your backpack has no room for that.';
    this.vendorUndoable(B, v); B.touch(v, a.characterId);
    v.goods.splice(v.goods.indexOf(g), 1); v.gold += price;
    if (fromPack && !SF.removeQty(ch.pack, 'gold', fromPack)) throw new Error('vendor buy: pack gold vanished');
    if (fromBank && !SF.removeQty(ch.bank, 'gold', fromBank)) throw new Error('vendor buy: bank gold vanished');
    const r = SF.addItem(ch.pack, g.it, SF.EQ.capFor(ch)); if (!r.ok) throw new Error('vendor buy: the item did not fit after all');
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'vendor.buy', moves: { [a.characterId]: -price, [vholder(v.id)]: price }, items: [{ sid: g.it.sid, def: g.it.id, qty: g.it.qty, from: vholder(v.id), to: a.characterId }],
      detail: { vendor: v.id, price, ...(fromBank ? { pack: -fromPack, bank: -fromBank } : {}) } });
    this.stats.vendorSales++;
    this.questHappened(a, { type: 'vendor', op: 'buy' });   // Stage 8: Another's Stall
    this.inventoryChanged(a, true);
    const what = (g.it.qty > 1 ? g.it.qty + ' ' : '') + (SF.itemName ? SF.itemName(g.it) : g.it.id);
    this.vendorView(a, v, 'You buy ' + what + ' for ' + price.toLocaleString('en-GB') + ' gold' + (fromBank ? ' (' + fromBank.toLocaleString('en-GB') + ' from your bank)' : '') + '.');
    const o = this.actors.get(v.owner); if (o && o.realmId === a.realmId && o !== a) this.sink(o, 'combat', { k: 'vendor', op: 'sold', id: v.id, msg: v.name + ' sold ' + what + ' to ' + a.info.name + ' for ' + price.toLocaleString('en-GB') + ' gold.' });
    return null;
  }
  private vendorManage(a: Actor, B: VendorBook, v: Vendor, cmd: VendorCmd): string | null {
    const SF = this.SF, ch = a.ch, cap = SF.EQ.capFor(ch), H = vholder(v.id), me = a.characterId;
    const journal = (op: string, moves: Record<string, number>, items: { sid?: string; def: string; qty: number; from?: string; to?: string }[], detail: Record<string, unknown> = {}) => {
      if (this.ledger) this.ledger.character(me, { realm: a.realmId, op: 'vendor.' + op, moves, items, detail: Object.assign({ vendor: v.id }, detail) }); };
    switch (cmd.op) {
      case 'stock': {
        if (v.quit) return v.name + ' has quit. Dismiss them to take your goods back.';
        const it = cmd.item ? findSid(ch.pack.items, cmd.item) : null; if (!it) return 'That item is not in your backpack.';
        const why = HS.vendorGoodRefusal(it, SF.ITEMS[it.id]) || (SF.itemShapeOk(it) ? null : 'That item is damaged.'); if (why) return why;
        if (v.goods.length >= HS.VENDOR.GOODS) return v.name + ' has no room for more (' + HS.VENDOR.GOODS + ').';
        if (!HS.vendorPriceOk(cmd.price)) return 'Set a price from 1 to ' + HS.VENDOR.PRICE_MAX.toLocaleString('en-GB') + ' gold.';
        if (!B.roomy() || Buffer.byteLength(JSON.stringify(rowOfVendor(v))) + Buffer.byteLength(JSON.stringify(publicItem(it))) + 512 > VENDORS.vendorMax) return 'The vendors\' ledger has no room for more goods just now.';
        this.vendorUndoable(B, v); B.touch(v, me);
        ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
        v.goods.push({ it, price: cmd.price!, desc: HS.vendorDesc(cmd.desc) }); notePeak(v);
        journal('stock', {}, [{ sid: it.sid, def: it.id, qty: it.qty, from: me, to: H }], { price: cmd.price });
        this.inventoryChanged(a, true); this.vendorView(a, v); return null;
      }
      case 'price': {
        const g = v.goods.find(x => x.it.sid === cmd.item); if (!g) return 'That is not on the stall.';
        if (!HS.vendorPriceOk(cmd.price)) return 'Set a price from 1 to ' + HS.VENDOR.PRICE_MAX.toLocaleString('en-GB') + ' gold.';
        this.vendorUndoable(B, v); B.touch(v, me);
        if (cmd.desc !== undefined && !B.roomy()) return 'The vendors\' ledger has no room for longer descriptions just now.';
        g.price = cmd.price!; if (cmd.desc !== undefined) g.desc = HS.vendorDesc(cmd.desc); notePeak(v);
        journal('price', {}, [], { item: g.it.sid, price: g.price });
        this.inventoryChanged(a, true); this.vendorView(a, v); return null;
      }
      case 'take': {
        const g = v.goods.find(x => x.it.sid === cmd.item); if (!g) return 'That is not on the stall.';
        const fit = SF.addItem({ items: ch.pack.items.map((i: any) => Object.assign({}, i)), ver: 0 }, Object.assign({}, g.it), cap); if (!fit.ok) return 'Your backpack has no room for that.';
        this.vendorUndoable(B, v); B.touch(v, me);
        v.goods.splice(v.goods.indexOf(g), 1);
        const def = g.it.id, sid = g.it.sid, qty = g.it.qty, r = SF.addItem(ch.pack, g.it, cap); if (!r.ok) throw new Error('vendor take: the item did not fit after all');
        journal('take', {}, [{ sid, def, qty, from: H, to: me }]);
        this.inventoryChanged(a, true); this.vendorView(a, v); return null;
      }
      case 'give': {
        if (v.quit) return v.name + ' has quit. Dismiss them to take your goods back.';
        const n = cmd.qty; if (!Number.isSafeInteger(n) || n! < 1) return 'Give a whole number of gold.';
        if (SF.count(ch.pack, 'gold') < n!) return 'You do not carry that much gold.';
        this.vendorUndoable(B, v); B.touch(v, me);
        if (!SF.removeQty(ch.pack, 'gold', n)) throw new Error('vendor give: pack gold vanished');
        v.gold += n!;
        journal('give', { [me]: -n!, [H]: n! }, []);
        this.inventoryChanged(a, true); this.vendorView(a, v, v.name + ' takes ' + n!.toLocaleString('en-GB') + ' gold toward their wage.'); return null;
      }
      case 'collect': {
        const n = cmd.qty === undefined ? v.gold : cmd.qty; if (!Number.isSafeInteger(n) || n! < 1 || n! > v.gold) return v.gold ? 'Collect from 1 to ' + v.gold.toLocaleString('en-GB') + ' gold.' : v.name + ' holds no gold.';
        this.vendorUndoable(B, v); B.touch(v, me);
        v.gold -= n!; const toBank = this.vendorPay(ch, n!, cap);
        journal('collect', { [H]: -n!, [me]: n! }, [], toBank ? { bank: toBank } : {});
        this.inventoryChanged(a, true); this.vendorView(a, v, 'You collect ' + n!.toLocaleString('en-GB') + ' gold' + (toBank ? ' (' + toBank.toLocaleString('en-GB') + ' into your bank: your backpack is full)' : '') + '.'); return null;
      }
      case 'rename': {
        const nm = HS.vendorName(cmd.name, v.name); if (nm === v.name) return null;
        if (!B.roomy()) return 'The vendors\' ledger has no room for that just now.';
        this.vendorUndoable(B, v); B.touch(v, me);
        v.name = nm; v.keeper.post = Object.assign({}, v.keeper.post, { name: this.vendorShown(v) });
        journal('rename', {}, [], { name: nm });
        this.event(a.realmId, v.x, v.y, { k: 'vendor', t: v.keeper.nid, name: v.keeper.post.name });
        this.inventoryChanged(a, true); this.vendorView(a, v); return null;
      }
      case 'dismiss': {
        this.vendorUndoable(B, v); B.touch(v, me);
        const moved: { sid?: string; def: string; qty: number; from?: string; to?: string }[] = []; let banked = 0;
        for (const g of v.goods) {
          const sid = g.it.sid, def = g.it.id, qty = g.it.qty;
          const r = SF.addItem(ch.pack, g.it, cap); if (!r.ok) { const b = SF.addItem(ch.bank, g.it); if (!b.ok) throw new Error('vendor dismiss: the bank refused an item'); banked++; moved.push({ sid, def, qty, from: H, to: 'bank' }); }
          else moved.push({ sid, def, qty, from: H, to: me });
        }
        const gold = v.gold; v.goods = []; v.gold = 0; v.gone = true;
        const toBank = gold ? this.vendorPay(ch, gold, cap) : 0;
        journal('dismiss', gold ? { [H]: -gold, [me]: gold } : {}, moved, { gold, ...(banked || toBank ? { bankItems: banked, bankGold: toBank } : {}) });
        this.vendorUnkeep(v); this.stats.vendorsDismissed++;
        this.inventoryChanged(a, true);
        this.sink(a, 'combat', { k: 'vendor', op: 'gone', id: v.id, nid: v.keeper.nid, msg: v.name + ' packs up and leaves.' + (moved.length || gold ? ' You take back ' + moved.length + ' good' + (moved.length === 1 ? '' : 's') + (gold ? ' and ' + gold.toLocaleString('en-GB') + ' gold' : '') + (banked || toBank ? ' (what did not fit went to your bank)' : '') + '.' : '') });
        return null;
      }
      default: return 'Unknown vendor command.';
    }
  }
  /* gold into the backpack where it fits, the rest into the bank; returns what went to the bank */
  private vendorPay(ch: any, n: number, cap: any): number {
    const SF = this.SF; let left = n;
    const r = SF.addItem(ch.pack, SF.newItem('gold', left), cap); if (r.ok) return 0;
    let lo = 0, hi = left; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); const t = SF.addItem({ items: ch.pack.items.map((i: any) => Object.assign({}, i)), ver: 0 }, SF.newItem('gold', mid), cap); if (t.ok) lo = mid; else hi = mid - 1; }
    if (lo > 0) { const p = SF.addItem(ch.pack, SF.newItem('gold', lo), cap); if (!p.ok) throw new Error('vendor pay: the gold did not fit after all'); left -= lo; }
    const b = SF.addItem(ch.bank, SF.newItem('gold', left)); if (!b.ok) throw new Error('vendor pay: the bank refused gold');
    return left;
  }

  /* ---------- MP-08h-03: the sign, the lists, the door and its keys (docs/design/HOUSING.md section 5, docs/server/HOUSING.md) ----------
     Every rule is shared/housing.js's (roleOf, may, listRefusal, unlistRefusal, ejectRefusal, doorRefusal) and the lock is
     shared/locks.js's model: { locked: !open, keyId, nopick } — no lockpick, no Open Seal (it takes chests only) and no Unravel
     Trap reach a house door, so a key or the lists are the only way in. A change of a standing house (name, lists, lock) raises
     its revision and marks it for the item write of the character who made it (houseWrites), so a rekey's fee and the new lock
     reach the database together. A change while the house is not yet in the database is refused (the placing write goes first). */
  private houseDoorsOpen = 0;
  private houseKeys(a: Actor, h: House): any[] {
    const SF = this.SF, lbl = h.name.slice(0, HS.KEY_LBL_MAX), out: any[] = [];
    for (let n = 0; n < HS.KEYS_AT_PLACING; n++) {
      const k = SF.newItem(LOCKS.KEY, 1, LOCKS.keyFields({ keyId: h.flags.keyId }, lbl)); out.push(k);
      if (n === 0 && SF.addItem(a.ch.pack, k, SF.EQ.capFor(a.ch)).ok) continue;
      SF.addItem(a.ch.bank, k);   // the bank always takes a key (the second key, and the first when the pack is full)
    }
    return out;
  }
  /* the house this character means: by id, in its realm, standing */
  private houseFor(a: Actor, id: unknown): House | null { return typeof id === 'string' ? this.housesOf(a.realmId).get(id) ?? null : null; }
  /* SBX-2: a rune library this character may use now: a rune tome locked down in house hid, the character inside it and within
     HS.LIBRARY.REACH of the tome, the house public or the character one of its people (HS.libraryRefusal); the ban list always wins */
  private libraryTome(a: Actor, hid: unknown, sid: unknown): { it: any; h: House; sid: string } | { why: string } {
    if (!this.housingOn) return { why: 'Houses are not available on this server.' };
    const h = this.houseFor(a, hid); if (!h) return { why: 'That house is gone.' };
    const t = typeof sid === 'string' ? h.store.get(sid) : undefined;
    if (!t || t.st !== 'down' || !HS.isLibrary(t.it)) return { why: 'That rune library is not here any more.' };
    const inside = HS.inside(HS.rects(h.plan, h.x, h.y, h.side), Math.floor(a.s.x), Math.floor(a.s.y)), near = Math.hypot(t.x - a.s.x, t.y - a.s.y) <= HS.LIBRARY.REACH;
    const why = HS.libraryRefusal({ role: this.roleIn(h, a), open: HS.isPublic(h), inside, near, dead: a.ghost }); if (why) return { why };
    return { it: t.it, h, sid: sid as string };
  }
  /* SBX-2: the nearest town's crier calls a public house (and its rune library) for a few game hours (roadlife.ts news) */
  private houseNews(h: House) {
    const rl = this.folk.get(h.realmId)?.roadlife; if (!rl) return;
    const c = HS.rects(h.plan, h.x, h.y, h.side)[0], lib = [...h.store.values()].some(t => t.st === 'down' && HS.isLibrary(t.it));
    rl.addNews({ k: 'house', name: h.name, near: rl.nearTown((c[0] + c[2]) / 2, (c[1] + c[3]) / 2), ...(lib ? { lib: 1 } : {}) });
  }
  /* within reach of the sign (the point outside the door) or inside the footprint */
  private atSign(a: Actor, h: House) {
    const rs = HS.rects(h.plan, h.x, h.y, h.side); if (HS.inside(rs, Math.floor(a.s.x), Math.floor(a.s.y))) return true;
    const q = HS.outside(HS.doorOf(h.plan, h.x, h.y, h.side)!); return Math.hypot(q.x - a.s.x, q.y - a.s.y) <= HS.SIGN_REACH + .5;
  }
  private roleIn(h: House, a: Actor) { return HS.roleOf({ owner: h.owner, account: h.account, ...h.lists }, { id: a.characterId, account: a.accountId }); }
  private houseKeyIn(a: Actor, h: House) { return !!LOCKS.keyIn(a.ch ? a.ch.pack.items : [], HS.lockOf(h)); }
  /* what the sign shows this character (house { op: 'sign', id }): everyone sees the name, owner and condition; the owner and
     co-owners see the lists (opaque references and names, never ids) and the door setting */
  houseSign(characterId: string, id: unknown): void {
    const a = this.actors.get(characterId); if (!a || !a.ch) return;
    const h = this.houseFor(a, id); if (!h) { this.sink(a, 'combat', { k: 'refused', what: 'house', reason: 'That house is gone.' }); return; }
    if (!this.atSign(a, h)) { this.sink(a, 'combat', { k: 'refused', what: 'house', reason: 'Walk up to the sign.' }); return; }
    this.sink(a, 'combat', { k: 'house', op: 'sign', s: this.signView(h, a) });
  }
  private signView(h: House, a: Actor) {
    const role = this.roleIn(h, a), now = this.houseClock(h.realmId), plan = HS.plan(h.plan)!;
    const out: any = { id: h.id, name: h.name, owner: h.ownerName, plan: plan.n, cond: HS.condition(h.up, now).n, role, doors: h.flags.open ? 'open' : 'locked', door: h.doorOpen ? 1 : 0,
      pending: h.pending ? 1 : 0, key: this.houseKeyIn(a, h) ? 1 : 0, caps: HS.CAPS, fee: HS.REKEY_FEE };
    if (HS.may(role, 'refresh')) {   // MP-08h-05: the upkeep, for the owner and co-owners (design 7)
      const c = HS.condition(h.up, now), wk = HS.upkeep(h.plan);
      out.up = { week: wk, purse: Math.max(0, h.up.purse || 0), room: HS.prepayRoom(h.up), weeks: HS.prepayWeeks, unpaid: c.unpaid, owed: c.owed, due: Math.max(0, Math.ceil((h.up.due - now) / HS.DAY)),
        quiet: Math.max(0, Math.floor((now - h.up.visited) / HS.DAY)), left: c.days, noDown: c.noNewLockdowns ? 1 : 0, debt: Math.max(0, h.up.debt || 0), frozen: HS.decayOn ? 0 : 1 };
    }
    if (HS.may(role, 'friends')) {
      const names = h.lists.names || {}, ent = (cid: string) => ({ ref: listRef(h.id, cid), name: names[cid] || 'Someone', you: cid === a.characterId ? 1 : 0 });
      out.lists = { coowners: h.lists.coowners.map(ent), friends: h.lists.friends.map(ent), bans: h.lists.bans.map(ent) };
    } else if (role === 'friend' && h.lists.friends.includes(a.characterId)) out.lists = { friends: [{ ref: listRef(h.id, a.characterId), name: (h.lists.names || {})[a.characterId] || a.info.name, you: 1 }], coowners: [], bans: [] };
    return out;
  }
  /* someone in view by nid, in the same realm, living or dead, never hidden (nobody chooses whom they cannot see) */
  private houseTarget(a: Actor, nid: unknown): Actor | null {
    const t = typeof nid === 'number' ? this.byNid.get(nid) : undefined;
    if (!t || t.kind !== 'player' || t.realmId !== a.realmId || t.hidden || t.veil) return null;   // review H1: a lingering (disconnected) body may be put out or banned too
    return Math.hypot(t.s.x - a.s.x, t.s.y - a.s.y) <= this.viewRadius ? t : null;
  }
  /* the sign's changes: name, doors (open to all or locked), list / unlist, eject, rekey. A value command: answered after commit. */
  private houseEdit(a: Actor, cmd: HouseCmd): string | null {
    if (!this.housingOn) return 'Houses are not available on this server.';
    const h = this.houseFor(a, cmd.id); if (!h) return 'That house is gone.';
    if (a.ghost) return 'The dead cannot do that.';
    if (!this.atSign(a, h)) return 'Walk up to the sign, or step inside.';
    if (h.pending) return 'The house is still being saved. Try again in a moment.';
    const before = { name: h.name, lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), up: Object.assign({}, h.up), rev: h.rev, dirtyBy: new Set(h.dirtyBy) };   // review M3: World.command puts the character back, this puts the house back
    try { return this.houseEditOp(a, h, cmd); } catch (e) { Object.assign(h, before); throw e; }
  }
  private houseEditOp(a: Actor, h: House, cmd: HouseCmd): string | null {
    const role = this.roleIn(h, a), SF = this.SF;
    const who = { id: a.characterId, account: a.accountId }, lists = { owner: h.owner, account: h.account, ...h.lists };
    let say = '', journal: { op: string; gold?: number; moves?: Record<string, number>; items?: ItemMove[]; detail?: Record<string, unknown> } | null = null;
    switch (cmd.op) {
      case 'name': {
        if (!HS.may(role, 'name')) return 'Only the owner may name the house.';
        const name = HS.cleanName(cmd.name, h.name); if (name === h.name) return null;
        h.name = name; say = 'The sign now reads ' + name + '.'; break;
      }
      case 'doors': {
        if (!HS.may(role, 'doors')) return 'Only the owner may change the doors.';
        const open = cmd.open === true; if (h.flags.open === open) return null;
        h.flags.open = open; say = open ? 'Your house is open to the public: anyone may come in (the banned never). The town crier will call it.' : 'Your house is private again: only your people and a key open its doors.';
        if (open) this.houseNews(h); break;   // SBX-2: a public house is called by the nearest town's crier
      }
      case 'list': {
        const list = String(cmd.list || ''), t = this.houseTarget(a, cmd.nid);
        const why = HS.listRefusal(lists, list, who, t ? { id: t.characterId, account: t.accountId } : null); if (why) return why;
        if (list === 'bans') {   // a ban reaches only someone in the house or at its door (design 5.1)
          const rs = HS.rects(h.plan, h.x, h.y, h.side), inside = HS.inside(rs, Math.floor(t!.s.x), Math.floor(t!.s.y));
          if (!inside && !HS.nearDoor(HS.doorOf(h.plan, h.x, h.y, h.side)!, t!.s.x, t!.s.y, HS.SIGN_REACH + 1)) return 'They must be in the house or at its door to be banned.';
        }
        const id = t!.characterId, drop = (l: string[]) => { const j = l.indexOf(id); if (j >= 0) l.splice(j, 1); };
        if (list === 'coowners') { drop(h.lists.friends); drop(h.lists.bans); } else if (list === 'friends') drop(h.lists.bans); else drop(h.lists.friends);   // one list each
        (h.lists as any)[list].push(id); (h.lists.names || (h.lists.names = {}))[id] = HS.listName(shownName(t!.mg as Guise, t!.info.name));
        say = HS.listName(shownName(t!.mg as Guise, t!.info.name)) + (list === 'coowners' ? ' is now a co-owner.' : list === 'friends' ? ' is now a friend of the house.' : ' is banned from the house.');
        if (list === 'bans') this.houseEject(h, t!, 'You are banned from this house.');
        if (t !== a) this.sink(t!, 'combat', { k: 'house', op: 'listed', id: h.id, list, msg: list === 'coowners' ? 'You are now a co-owner of ' + h.name + '.' : list === 'friends' ? 'You are now a friend of ' + h.name + '.' : 'You are banned from ' + h.name + '.' });
        break;
      }
      case 'unlist': {
        const list = String(cmd.list || ''), l = (h.lists as any)[list] as string[] | undefined;
        const id = Array.isArray(l) ? l.find(c => listRef(h.id, c) === cmd.ref) : undefined;
        if (!id || (id !== a.characterId && !HS.may(role, 'friends'))) return HS.may(role, 'friends') ? 'They are not on that list.' : 'Only the owner or a co-owner may do that.';   // review L3: no membership oracle for strangers
        const why = HS.unlistRefusal(lists, list, who, id); if (why) return why;
        l!.splice(l!.indexOf(id), 1); const nm = (h.lists.names || {})[id] || 'Someone'; if (h.lists.names && !h.lists.coowners.includes(id) && !h.lists.friends.includes(id) && !h.lists.bans.includes(id)) delete h.lists.names[id];
        say = id === a.characterId ? 'You are no longer on the house\'s ' + (list === 'coowners' ? 'co-owners.' : 'friends.') : nm + (list === 'bans' ? ' may come in again.' : ' is off the list.');
        break;
      }
      case 'eject': {
        const t = this.houseTarget(a, cmd.nid); if (!t) return 'Choose someone in view.';
        const why = HS.ejectRefusal(lists, who, { id: t.characterId, account: t.accountId }); if (why) return why;
        const rs = HS.rects(h.plan, h.x, h.y, h.side); if (!HS.inside(rs, Math.floor(t.s.x), Math.floor(t.s.y)) && !HS.inDoorway(HS.doorOf(h.plan, h.x, h.y, h.side)!, t.s.x, t.s.y)) return 'They are not in the house.';
        this.houseEject(h, t, 'You are put out of the house.'); this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg: 'You put ' + shownName(t.mg as Guise, t.info.name) + ' out.' });
        return null;   // nothing saved: an eject moves someone, it changes no row (and is not an attack)
      }
      case 'rekey': {
        if (!HS.may(role, 'rekey')) return 'Only the owner may change the locks.';
        const fee = HS.REKEY_FEE, inPack = SF.count(a.ch.pack, 'gold'), inBank = SF.count(a.ch.bank, 'gold');
        if (inPack + inBank < fee) return 'A locksmith wants ' + fee + ' gold to change the locks (backpack first, then bank).';
        const fp = Math.min(inPack, fee);
        if (fp && !SF.removeQty(a.ch.pack, 'gold', fp)) return 'Not enough gold.';
        if (fee - fp && !SF.removeQty(a.ch.bank, 'gold', fee - fp)) { if (fp) SF.addItem(a.ch.pack, SF.newItem('gold', fp, null)); return 'Not enough gold.'; }
        h.flags.keyId = newHouseKeyId();   // every old key is now useless
        const keys = this.houseKeys(a, h); stamp(SF, allItems(a.ch));
        journal = { op: 'house.rekey', gold: -fee, items: keys.map(k => ({ sid: k.sid, def: LOCKS.KEY, qty: 1, from: 'house:' + h.id, to: a.characterId } as ItemMove)), detail: { house: h.id } };
        say = 'The locks are changed: every old key is useless. Two new keys: one in your backpack (or bank), one in your bank.';
        break;
      }
      /* MP-08h-05 (design 7.1): gold from the backpack into the house's upkeep purse, up to prepayWeeks weeks ahead (a move: the purse
         is the house's, holder 'house:<id>'); and every unpaid week at once (backpack, then bank: a 'housing' sink) */
      case 'prepay': {
        if (!HS.may(role, 'refresh')) return 'Only the owner or a co-owner may pay the upkeep.';
        const room = HS.prepayRoom(h.up), inPack = SF.count(a.ch.pack, 'gold');
        if (!room) return 'The purse already holds ' + HS.prepayWeeks + ' weeks of upkeep.';
        const want = Number.isSafeInteger(cmd.gold) && cmd.gold! > 0 ? cmd.gold! : room, n = Math.min(want, room, inPack);
        if (n < 1) return 'You carry no gold to put in the purse.';
        if (!SF.removeQty(a.ch.pack, 'gold', n)) return 'Not enough gold.';
        h.up.purse = Math.max(0, h.up.purse || 0) + n; this.stats.housePrepaid += n;
        journal = { op: 'house.prepay', gold: 0, moves: { [a.characterId]: -n, ['house:' + h.id]: n }, detail: { house: h.id } };
        const wk = Math.floor(h.up.purse / Math.max(1, HS.upkeep(h.plan)));
        say = n.toLocaleString('en-GB') + ' gold into the upkeep purse. It holds ' + h.up.purse.toLocaleString('en-GB') + ' gold: ' + wk + ' week' + (wk === 1 ? '' : 's') + ' of upkeep.';
        break;
      }
      case 'pay': {
        if (!HS.may(role, 'refresh')) return 'Only the owner or a co-owner may pay the upkeep.';
        const owed = (h.up.unpaid || 0) * HS.upkeep(h.plan); if (!owed) return 'Nothing is owed.';
        const inPack = SF.count(a.ch.pack, 'gold'), inBank = SF.count(a.ch.bank, 'gold');
        if (inPack + inBank < owed) return 'The house owes ' + owed.toLocaleString('en-GB') + ' gold (backpack first, then bank). You have ' + (inPack + inBank).toLocaleString('en-GB') + '.';
        const fp = Math.min(inPack, owed);
        if (fp && !SF.removeQty(a.ch.pack, 'gold', fp)) return 'Not enough gold.';
        if (owed - fp && !SF.removeQty(a.ch.bank, 'gold', owed - fp)) { if (fp) SF.addItem(a.ch.pack, SF.newItem('gold', fp, null)); return 'Not enough gold.'; }
        if (HS.payArrears(h.up, owed) !== owed) throw new Error('arrears changed under the payment');
        this.stats.houseWeeksPaid += owed / Math.max(1, HS.upkeep(h.plan)); this.stats.houseUpkeepGold += owed;
        journal = { op: 'house.upkeep', gold: -owed, detail: { house: h.id, arrears: 1 } };
        say = 'Paid ' + owed.toLocaleString('en-GB') + ' gold: the upkeep of ' + h.name + ' is clear.';
        break;
      }
      default: return 'Unknown house command.';
    }
    if (cmd.op === 'prepay' || cmd.op === 'pay') { HS.visit(h.up, this.houseClock(h.realmId)); this.upWritten.set(h.id, this.upKey(h.up)); }   // paying at the sign is a visit too; this write carries the upkeep
    h.rev++; h.dirtyBy.add(a.characterId); this.stats.houseEdits++;   // every editor's next write carries the house until the database has this revision (review M2)
    if (this.ledger) this.ledger.character(a.characterId, journal ? { realm: a.realmId, op: journal.op, category: 'housing', gold: journal.gold || 0, moves: journal.moves || { [a.characterId]: journal.gold || 0 }, items: journal.items || [], detail: journal.detail || {} }
      : { realm: a.realmId, op: 'house.' + cmd.op, moves: {}, items: [], detail: { house: h.id } });   // a list or sign change: a row with no gold, so the write that carries it is journaled too
    if (cmd.op === 'name' || cmd.op === 'doors') { const ev = { k: 'house', op: 'add', h: this.houseView(h) }; for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev); }
    this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg: say });
    this.sink(a, 'combat', { k: 'house', op: 'sign', s: this.signView(h, a) });
    this.inventoryChanged(a, true);   // the write that carries the house's new revision (and the fee and keys of a rekey)
    return null;
  }
  /* ---------- MP-08h-06: demolish to a deed, transfer, sale (docs/design/HOUSING.md section 8, docs/server/HOUSING.md) ----------
     Demolish: the owner, standing inside, a minute out of combat, the house empty of lock downs and secure containers, no vendors and
     nothing owed. The house comes down now; its deed (and the upkeep purse's gold) go into the owner's pack (else the bank), and the
     owner's next item write deletes the row in the same transaction (houseDeletes → HouseStore.demolishIn): both or neither.
     Transfer: the owner offers the house at the sign to someone standing by; they accept within H.TRANSFER.OFFER_S. The house is theirs
     at once: lists cleared, a new lock, two new keys; their item write carries the row with its new owner (updateIn). If the database
     refuses it (their account owns a house in another realm, houses_one_per_account) everything goes back (houseTransferRefused).
     Both need a house nobody's write still owes (no unsaved edit, contents, purse rows, realm write or earlier transfer). */
  private houseGone = new Map<string, { id: string; realmId: string; owner: string }[]>();
  private houseOffers = new Map<string, { from: string; to: string; until: number }>();
  /* the demolished houses whose rows this character's next write deletes */
  houseDeletes(characterId: string) { return this.houseGone.get(characterId) || []; }
  houseDeletesWritten(characterId: string, list: { id: string }[]) {
    const l = this.houseGone.get(characterId); if (!l) return; const done = new Set(list.map(x => x.id));
    const rest = l.filter(x => !done.has(x.id)); if (rest.length) this.houseGone.set(characterId, rest); else this.houseGone.delete(characterId);
  }
  /* something still owes this house to the database */
  private houseOwed(h: House) {
    return h.unsaved.size > 0 || h.rev > h.saved || !!h.realmBusy || !!h.xfer || (this.ledger ? this.ledger.hasSys(h.realmId, 'house:' + h.id) : false);
  }
  private handsOf(h: House) {
    const B = this.vendorBooks.get(h.realmId);
    return { pending: !!h.pending, busy: this.houseOwed(h), unpaid: h.up.unpaid || 0, debt: Math.max(0, h.up.debt || 0), vendors: B ? B.inHouse(h.id).length : 0 };
  }
  private houseDemolish(a: Actor, cmd: HouseCmd): string | null {
    if (!this.housingOn) return 'Houses are not available on this server.';
    const h = this.houseFor(a, cmd.id); if (!h) return 'That house is gone.';
    const ch = a.ch, SF = this.SF, rs = HS.rects(h.plan, h.x, h.y, h.side);
    const why = HS.demolishRefusal({ role: this.roleIn(h, a), dead: a.ghost, inside: HS.inside(rs, Math.floor(a.s.x), Math.floor(a.s.y)),
      combatAgo: a.war ? 0 : this.now - a.lastCombat, stored: h.store.size, held: !!h.held, ...this.handsOf(h) });
    if (why) return why;
    /* review M1: the running week's share is paid now (purse, then pack, then bank: a 'housing' sink), so taking a house down and
       placing it again never skips a fee */
    const owe = HS.decayOn ? HS.weekSoFar(h.up, this.houseClock(h.realmId)) : 0, purse0 = Math.max(0, Math.floor(h.up.purse || 0));
    const fromPurse = Math.min(purse0, owe), rest = owe - fromPurse, inPack = this.SF.count(a.ch.pack, 'gold'), inBank = this.SF.count(a.ch.bank, 'gold');
    if (rest > inPack + inBank) return 'Taking it down settles this week\'s upkeep so far: ' + owe.toLocaleString('en-GB') + ' gold (purse, then backpack, then bank).';
    for (const t of this.trades.values()) if (sideOf(t, a.characterId)) return 'Finish or cancel your trade first.';
    const deed = SF.newItem(HS.deedId(h.plan), 1, null), purse = purse0 - fromPurse, key = 'house:' + h.id;
    if (!SF.ITEMS[deed.id]) return 'That house has no deed in this build.';
    const fp = Math.min(inPack, rest);
    if (fp && !SF.removeQty(ch.pack, 'gold', fp)) return 'Not enough gold.';
    if (rest - fp && !SF.removeQty(ch.bank, 'gold', rest - fp)) throw new Error('the bank held that gold a moment ago');   // World.command puts the pack back
    const m = this.housesOf(a.realmId), offers = this.houseOffers.get(h.id), upW = this.upWritten.get(h.id);
    const put = (it: any) => { if (!SF.addItem(ch.pack, it, SF.EQ.capFor(ch)).ok) SF.addItem(ch.bank, it); };
    m.delete(h.id); this.houseOffers.delete(h.id);
    const gone = this.houseGone.get(a.characterId) || [];
    try {
      this.rehouse(a.realmId); this.stats.houses = Math.max(0, this.stats.houses - 1); this.stats.housesDemolished++; this.upWritten.delete(h.id);
      if (h.doorOpen) this.houseDoorsOpen = Math.max(0, this.houseDoorsOpen - 1);
      put(deed); if (purse) put(SF.newItem('gold', purse, null));
      stamp(SF, allItems(ch));
      gone.push({ id: h.id, realmId: h.realmId, owner: h.owner }); this.houseGone.set(a.characterId, gone);
      if (owe && this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.upkeep', category: 'housing', gold: -owe, moves: { [key]: -fromPurse, [a.characterId]: -rest }, items: [], detail: { house: h.id, part: 1 } });
      if (owe) { this.stats.houseUpkeepGold += owe; }
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.demolish', moves: purse ? { [key]: -purse, [a.characterId]: purse } : {},
        items: [{ sid: deed.sid, def: deed.id, qty: 1, from: key, to: a.characterId } as ItemMove], detail: { house: h.id, plan: h.plan } });   // a move: the deed and the purse come back, no gold made or lost
      const ev = { k: 'house', op: 'remove', id: h.id };
      for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) { this.sink(v, 'combat', ev); if (v.houseIn === h.id) v.houseIn = undefined; }
      this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg: (owe ? 'This week\'s upkeep so far: ' + owe.toLocaleString('en-GB') + ' gold. ' : '') + 'The house folds back into its deed' + (purse ? ', and the upkeep purse\'s ' + purse.toLocaleString('en-GB') + ' gold is yours again.' : '.') + ' It is in your backpack (or bank).' });
      this.inventoryChanged(a, true);
    } catch (e) {   // put the realm back (World.command puts the character and the journal back)
      m.set(h.id, h); if (offers) this.houseOffers.set(h.id, offers); if (upW !== undefined) this.upWritten.set(h.id, upW);
      const l = this.houseGone.get(a.characterId); if (l) { const j = l.findIndex(x => x.id === h.id); if (j >= 0) l.splice(j, 1); if (!l.length) this.houseGone.delete(a.characterId); }
      this.stats.houses = [...this.houses.values()].reduce((n, x) => n + x.size, 0); try { this.rehouse(a.realmId); } catch { /* */ }
      const ev = { k: 'house', op: 'add', h: this.houseView(h) }; for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev);
      throw e;
    }
    return null;
  }
  /* the checks a transfer needs, at the offer and again at the accept */
  private transferWhy(h: House, o: Actor, t: Actor | null): string | null {
    let mine = t ? (t.houseAway ?? 0) : 0;
    if (t) for (const x of this.housesOf(t.realmId).values()) if (x.account === t.accountId && x.id !== h.id) mine++;
    return HS.transferRefusal({ role: this.roleIn(h, o), dead: o.ghost, target: !!t, self: !!t && t.characterId === o.characterId, targetDead: !!t && t.ghost,
      dist: t ? Math.hypot(t.s.x - o.s.x, t.s.y - o.s.y) : Infinity, targetHouses: mine, targetKnown: !!t && t.houseAway !== undefined, ...this.handsOf(h) });
  }
  private houseOffer(a: Actor, cmd: HouseCmd): string | null {
    if (!this.housingOn) return 'Houses are not available on this server.';
    const h = this.houseFor(a, cmd.id); if (!h) return 'That house is gone.';
    if (!this.atSign(a, h)) return 'Walk up to the sign, or step inside.';
    const t = this.houseTarget(a, cmd.nid);
    const why = this.transferWhy(h, a, t); if (why) return why;
    const live = this.houseOffers.get(h.id); if (live && live.until >= this.now) return 'Wait for an answer to your offer (' + Math.ceil(live.until - this.now) + ' s).';   // review L2: no stream of offers
    for (const tr of this.trades.values()) if (sideOf(tr, a.characterId)) return 'Finish or cancel your trade first.';   // MP-08h-06: the title deed may be in it
    this.houseOffers.set(h.id, { from: a.characterId, to: t!.characterId, until: this.now + HS.TRANSFER.OFFER_S });
    const plan = HS.plan(h.plan)!, tn = shownName(t!.mg as Guise, t!.info.name);
    this.sink(t!, 'combat', { k: 'house', op: 'offer', id: h.id, name: h.name, plan: plan.n, from: shownName(a.mg as Guise, a.info.name), s: HS.TRANSFER.OFFER_S });
    this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg: 'You offer ' + h.name + ' to ' + tn + '. They have ' + HS.TRANSFER.OFFER_S + ' seconds to accept.' });
    return null;   // nothing changes until they accept
  }
  private houseDecline(a: Actor, cmd: HouseCmd): string | null {
    const id = typeof cmd.id === 'string' ? cmd.id : '', o = this.houseOffers.get(id);
    if (!o || o.to !== a.characterId) return 'That offer is gone.';
    this.houseOffers.delete(id); const f = this.actors.get(o.from);
    if (f) this.sink(f, 'combat', { k: 'house', op: 'done', id, msg: shownName(a.mg as Guise, a.info.name) + ' declines the house.' });
    return null;
  }
  private houseAccept(a: Actor, cmd: HouseCmd): string | null {
    if (!this.housingOn) return 'Houses are not available on this server.';
    const h = this.houseFor(a, cmd.id), o = h ? this.houseOffers.get(h.id) : undefined;
    if (!h || !o || o.to !== a.characterId || o.until < this.now) { if (h && o && o.to === a.characterId) this.houseOffers.delete(h.id); return 'That offer is gone.'; }
    const f = this.actors.get(o.from);
    if (!f || !f.ch || f.realmId !== a.realmId || h.owner !== f.characterId) { this.houseOffers.delete(h.id); return 'That offer is gone.'; }
    const why = this.transferWhy(h, f, a); if (why) return why;
    for (const t of this.trades.values()) if (sideOf(t, a.characterId) || sideOf(t, f.characterId)) return 'Finish the trade first.';
    if (this.charBusy(f.characterId)) return 'The owner\'s last trade is still being saved. Try again in a moment.';
    const SF = this.SF, key = 'house:' + h.id;
    const prev = { owner: h.owner, account: h.account, ownerName: h.ownerName, name: h.name, lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), rev: h.rev };
    const before = { dirtyBy: new Set(h.dirtyBy), up: Object.assign({}, h.up) };
    this.houseOffers.delete(h.id);
    let keys: any[] = [];
    try {
      h.owner = a.characterId; h.account = a.accountId; h.ownerName = a.info.name; h.name = HS.nameAfter(h.name, prev.ownerName, a.info.name, h.plan) || h.name;   // owner call 2026-12-13: a default name follows the new owner
      h.lists = { coowners: [], friends: [], bans: [], names: {} }; h.flags = { keyId: newHouseKeyId(), open: false };   // the old keys open nothing now
      HS.visit(h.up, this.houseClock(h.realmId));
      keys = this.houseKeys(a, h); stamp(SF, allItems(a.ch));
      h.rev++; h.dirtyBy = new Set([a.characterId]); this.upWritten.set(h.id, this.upKey(h.up)); this.stats.housesTransferred++;
      const e = this.ledger ? this.ledger.character(a.characterId, { realm: a.realmId, op: 'house.transfer', moves: {}, items: keys.map(k => ({ sid: k.sid, def: LOCKS.KEY, qty: 1, from: key, to: a.characterId } as ItemMove)),
        detail: { house: h.id, from: prev.owner, fromAccount: prev.account } }) : null;
      h.xfer = { by: a.characterId, at: h.rev, tx: e ? e.tx : null, keys: keys.map(k => k.sid), prev };
      const ev = { k: 'house', op: 'add', h: this.houseView(h) };
      for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev);
      this.sink(a, 'combat', { k: 'house', op: 'done', id: h.id, msg: h.name + ' is yours. The locks are new: two keys, one in your backpack (or bank) and one in your bank.' });
      this.sink(f, 'combat', { k: 'house', op: 'done', id: h.id, msg: h.name + ' now belongs to ' + shownName(a.mg as Guise, a.info.name) + '.' });
      this.inventoryChanged(a, true);
    } catch (e) {
      for (const k of keys) for (const c of [a.ch.pack, a.ch.bank]) { const j = c.items.indexOf(k); if (j >= 0) { c.items.splice(j, 1); c.ver++; } }
      Object.assign(h, { owner: prev.owner, account: prev.account, ownerName: prev.ownerName, name: prev.name ?? h.name, lists: prev.lists, flags: prev.flags, rev: prev.rev, dirtyBy: before.dirtyBy, up: before.up, xfer: null });
      throw e;
    }
    return null;
  }
  /* the database refused a transfer (the new owner's account owns a house elsewhere): the house goes back to who had it, as it was;
     the new owner's keys and the journal row go with it. The caller writes the character again, now without the house. */
  private houseTransferRefused(houseId: string, a: Actor): boolean {
    for (const m of this.houses.values()) {
      const h = m.get(houseId); if (!h || !h.xfer || h.xfer.by !== a.characterId) continue;
      const x = h.xfer, p = x.prev;
      if (a.ch) for (const c of [a.ch.pack, a.ch.bank]) for (let j = c.items.length - 1; j >= 0; j--) if (x.keys.includes(c.items[j].sid)) { c.items.splice(j, 1); c.ver++; }
      if (x.tx && this.ledger) this.ledger.dropCharacter(a.characterId, x.tx);
      Object.assign(h, { owner: p.owner, account: p.account, ownerName: p.ownerName, name: p.name ?? h.name, lists: p.lists, flags: p.flags, rev: p.rev, xfer: null }); h.saved = Math.max(h.saved, p.rev); h.dirtyBy.clear();
      const ev = { k: 'house', op: 'add', h: this.houseView(h) }; for (const v of this.actors.values()) if (v.viewing && v.realmId === h.realmId) this.sink(v, 'combat', ev);
      if (this.actors.get(a.characterId) === a) { this.refreshInventory(a, false); this.sink(a, 'combat', { k: 'house', op: 'refused', id: houseId, msg: 'Your account already owns a house: ' + h.name + ' stays with its owner.' }); }
      const f = this.actors.get(p.owner); if (f) this.sink(f, 'combat', { k: 'house', op: 'done', id: houseId, msg: h.name + ' could not pass on: their account already owns a house. It is still yours.' });
      this.stats.housesRefused++;
      return true;
    }
    return false;
  }
  /* someone is put outside the door (an eject, a ban, a banned character walking in): a move like a resurrection's, never an attack */
  private houseEject(h: House, t: Actor, msg: string) {
    const rs = HS.rects(h.plan, h.x, h.y, h.side), door = HS.doorOf(h.plan, h.x, h.y, h.side)!;
    if (!HS.inside(rs, Math.floor(t.s.x), Math.floor(t.s.y)) && !HS.inDoorway(door, t.s.x, t.s.y)) return;   // review M4: the doorway too
    const o = HS.outside(door), q = door.axis === 'x' ? { x: o.x, y: o.y + (door.side === 'S' ? .8 : -.8) } : { x: o.x + (door.side === 'E' ? .8 : -.8), y: o.y };   // clear of the leaf
    t.s.x = q.x; t.s.y = q.y; t.inputs = []; t.changed = true; t.dirty = true; this.place(t); this.stats.houseEjects++;
    this.sink(t, 'combat', { k: 'house', op: 'ejected', id: h.id, msg, to: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100] });
  }
  /* after a step onto a house floor: a banned character is put out at once; the owner or a co-owner coming in counts as a visit */
  private houseWalk(a: Actor, w: COL.World) {
    if (!COL.houseAt(w, a.s.x, a.s.y)) { a.houseIn = undefined; return; }
    const h = houseAtPoint(this.housesOf(a.realmId).values(), a.s.x, a.s.y); if (!h) { a.houseIn = undefined; return; }
    if (a.houseIn !== h.id) { a.houseIn = h.id; this.sink(a, 'combat', this.houseThingsEv(h, a)); }   // MP-08h-04 (review M1): shown on coming in, never realm-wide
    const role = this.roleIn(h, a);
    if (role === 'banned') { this.houseEject(h, a, 'You are banned from this house.'); return; }
    if (this.stdCarrier(a)) { this.houseEject(h, a, 'No roof hides a town\'s standard.'); return; }   // BW-06 (security review M4): a bearer stays under the sky
    if (HS.may(role, 'refresh')) HS.visit(h.up, this.houseClock(h.realmId));   // kept in memory; written with the house's next change (MP-08h-05 owns the clock)
  }
  /* a character comes into the world on a house floor: unless it is the owner, a co-owner or a friend, it stands outside the door */
  private houseArrive(a: Actor) {
    const w = this.worldOf(a.realmId); if (!w.hin || !w.hin.size || !COL.houseAt(w, a.s.x, a.s.y)) return;
    const h = houseAtPoint(this.housesOf(a.realmId).values(), a.s.x, a.s.y); if (!h || HS.may(this.roleIn(h, a), 'travel')) return;
    const q = HS.outside(HS.doorOf(h.plan, h.x, h.y, h.side)!); a.s.x = q.x; a.s.y = q.y; a.changed = true; a.dirty = true; this.place(a);
  }
  /* house { op: 'door', id, open }: the house's door, live state like the world's doors (not saved: shut at every start). Opening
     needs doorRefusal (inside, doors open to all, a friend or better, or a key of this house in the pack); closing is anyone's, never
     on someone in the doorway. Everyone in the realm hears combat { k: 'house', op: 'door', id, open } (the walls change). */
  houseDoor(characterId: string, id: unknown, open: boolean): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.terrain) return 'Not available.';
    const h = this.houseFor(a, id); if (!h) return 'That house is gone.';
    if (a.ghost) return 'You cannot do that as a ghost.';
    const door = HS.doorOf(h.plan, h.x, h.y, h.side)!; if (!HS.nearDoor(door, a.s.x, a.s.y)) return 'Walk up to the door.';
    if (h.doorOpen === open) return null;
    if (this.now < h.doorCd) return null;   // review M1: one use per door per DOOR_CD, as the world's doors
    if (open) {
      const inside = HS.inside(HS.rects(h.plan, h.x, h.y, h.side), Math.floor(a.s.x), Math.floor(a.s.y));
      const role = this.roleIn(h, a), why = HS.doorRefusal({ role, inside, open: h.flags.open, hasKey: !inside && !HS.may(role, 'door') && this.houseKeyIn(a, h) });
      if (why) return why;
      if (!inside && HS.may(role, 'refresh')) HS.visit(h.up, this.houseClock(h.realmId));
      h.doorOpen = true; h.doorUntil = this.now + HS.DOOR_OPEN_S; this.houseDoorsOpen++;
    } else {
      if (this.houseDoorBlocked(h, door)) return 'Something is standing in the doorway.';
      h.doorOpen = false; this.houseDoorsOpen = Math.max(0, this.houseDoorsOpen - 1);
    }
    this.stats.houseDoors++; h.doorCd = this.now + DOOR_CD; COL.houseLeaf(this.worldOf(a.realmId), HS.doorLeaf(door), !h.doorOpen);   // review M1: only this door's leaf changes
    const ev = { k: 'house', op: 'door', id: h.id, open: h.doorOpen, by: a.nid }; for (const v of this.actors.values()) if (v.viewing && v.realmId === a.realmId) this.sink(v, 'combat', ev);
    return null;
  }
  private houseDoorBlocked(h: House, door: HS.Door, push = false) {
    const [mx, my] = HS.doorMid(door); let blocked = false; const out: Actor[] = [];
    this.near(h.realmId, mx, my, 2, b => { if (b.kind === 'remains' || (b.kind === 'creature' && (b as Creature).dead) || !HS.inDoorway(door, b.s.x, b.s.y)) return;
      if (push && b.kind === 'player' && ((b as Actor).ghost || this.roleIn(h, b as Actor) === 'banned')) { out.push(b as Actor); return; }   // review M4: a ghost or a banned body never props the door
      blocked = true; });
    for (const t of out) this.houseEject(h, t, 'You are moved out of the doorway.');
    return blocked;
  }
  /* opened house doors swing shut after HS.DOOR_OPEN_S (a little later if someone stands in the doorway) */
  private houseDoorStep() {
    let open = 0;
    for (const [realmId, m] of this.houses) {
      for (const h of m.values()) { if (!h.doorOpen) continue;
        if (this.now < h.doorUntil) { open++; continue; }
        const door = HS.doorOf(h.plan, h.x, h.y, h.side)!;
        if (this.houseDoorBlocked(h, door, true)) { h.doorUntil = this.now + 2; open++; continue; }
        h.doorOpen = false; COL.houseLeaf(this.worldOf(realmId), HS.doorLeaf(door), true);
        const ev = { k: 'house', op: 'door', id: h.id, open: false }; for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) this.sink(v, 'combat', ev);
      }
    }
    this.houseDoorsOpen = open;
  }
  /* travel (design 5.3): Blink Step, Rune Recall, Rune Gate and Mark Rune never end (or mark) inside a house unless the traveller is
     its owner, a co-owner or a friend. A gate is refused when its far mouth stands in a house the caster may not enter, and each
     traveller is checked again when stepping through. */
  houseTravelRefusal(a: Actor, x: number, y: number): string | null {
    if (!this.terrain) return null; const w = this.worldOf(a.realmId); if (!w.hin || !w.hin.size || !COL.houseAt(w, x, y)) return null;
    const h = houseAtPoint(this.housesOf(a.realmId).values(), x, y); if (!h) return null;
    return HS.may(this.roleIn(h, a), 'travel') ? null : 'That place is inside someone else\'s house.';
  }
  /* D-05 (design 9.1): inside a house where the character is owner, co-owner or friend counts as a safe rest */
  private houseRest(a: Actor): boolean {
    if (!this.terrain) return false; const w = this.worldOf(a.realmId); if (!w.hin || !w.hin.size || !COL.houseAt(w, a.s.x, a.s.y)) return false;
    const h = houseAtPoint(this.housesOf(a.realmId).values(), a.s.x, a.s.y); return !!h && !h.pending && HS.may(this.roleIn(h, a), 'logout');
  }

  /* the doors that stand closed in a realm (for the welcome and a resync) */
  doorsShut(realmId: string): number[] { if (!this.terrain) return []; const w = this.worldOf(realmId), out: number[] = []; for (let i = 0; i < w.shut.length; i++) if (w.shut[i]) out.push(i); return out; }
  /* every body of a realm within r of a point, in the grid */
  private near(realmId: string, x: number, y: number, r: number, fn: (b: Body) => void) {
    const span = Math.ceil(r / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), r2 = r * r;
    for (let gy = cy - span; gy <= cy + span; gy++) for (let gx = cx - span; gx <= cx + span; gx++) {
      const g = this.grid.get(gy * 4096 + gx); if (g) for (const o of g) if (o.realmId === realmId && (o.s.x - x) ** 2 + (o.s.y - y) ** 2 <= r2) fn(o);
    }
  }
  /* ---------- the Greenhand standing (shared/greenhand.js, docs/design/GREENHAND.md) ----------
     The account's: read at the hello (Characters.greenhandOf), counted here a second at a time while the character is in the
     world and connected, written with the position (Characters.savePositions, never lowered). */
  private greenhandTick(a: Actor) {
    const g = a.gh!; const m0 = Math.floor(g.s / 60);
    if (GH.tick(g, GH_TICKS * MV.STEP)) { a.dirty = true; this.greenhandOver(a, 'ended', GH.LINES.ended); return; }
    if (Math.floor(g.s / 60) !== m0) a.dirty = true;   // the minute count is saved with the next position write
  }
  /* the standing is over: the character is told, and everyone in view sees the name lose its green */
  private greenhandOver(a: Actor, ph: 'ended' | 'renounced', msg: string) {
    a.ghArmed = null; a.dirty = true; a.lastSentSelf = null;
    this.sink(a, 'combat', { k: 'gh', ph, t: a.nid, msg });
    this.event(a.realmId, a.s.x, a.s.y, { k: 'gh', ph, t: a.nid, off: true });
  }
  /* the renouncing line (the gateway hears it before the chat limiter): said twice within GH.CONFIRM_S. The answer for the speaker */
  renounceGreenhand(characterId: string): string {
    const a = this.actors.get(characterId); if (!a || !a.gh) return GH.LINES.notOne;
    const r = GH.renounce(a.gh, this.now, a.ghArmed);
    if (!r) { this.sink(a, 'combat', { k: 'gh', ph: 'none', t: a.nid, msg: GH.LINES.notOne }); return GH.LINES.notOne; }
    if (r === 'armed') { a.ghArmed = this.now; this.sink(a, 'combat', { k: 'gh', ph: 'armed', t: a.nid, msg: GH.LINES.armed }); return GH.LINES.armed; }
    this.greenhandOver(a, 'renounced', GH.LINES.renounced); return GH.LINES.renounced;
  }
  /* a Greenhand's ghost is carried to the nearest shrine (game.js nearestRes), where it may be restored */
  private greenhandGhost(a: Actor) {
    const t = this.terrain; if (!t || !t.shrines.length) return;
    let best = t.shrines[0], bd = Infinity; for (const sh of t.shrines) { const d = Math.hypot(sh.x + .5 - a.s.x, sh.y + .5 - a.s.y); if (d < bd) { bd = d; best = sh; } }
    const q = COL.nearestStand(t.world, best.x + .5, best.y + 1.7, 12) || { x: best.x + .5, y: best.y + 1.7 };
    a.s.x = q.x; a.s.y = q.y; a.inputs = []; a.changed = true; this.place(a);
    this.sink(a, 'combat', { k: 'gh', ph: 'death', t: a.nid });
  }
  /* creatures.ts: is this character a Greenhand (creatures that would attack on sight hold back)? */
  private isGreenhand(p: PlayerView) { const a = this.byNid.get(p.nid); return !!a && a.kind === 'player' && GH.active(a.gh); }
  /* creatures.ts: a creature held back from a Greenhand: the character is told, at most every 8 s (the classic journal line) */
  private greenhandNote(c: Creature, p: PlayerView) {
    const a = this.byNid.get(p.nid); if (!a || this.now - (a.ghNoted ?? -1e9) <= 8) return;
    a.ghNoted = this.now; this.sink(a, 'combat', { k: 'gh', ph: 'held', t: a.nid, msg: GH.LINES.held(c.d.n) });
  }
  /* may this character look into or take from remains? A Greenhand's kill is theirs; a Greenhand waits two minutes for another's */
  private lootRefusal(a: Actor, r: Remains): string | null {
    if (!r.mon || !r.kc) return null;
    const killer = this.actors.get(r.kc);
    return GH.lootRefusal({ looter: a.characterId, looterGh: GH.active(a.gh), killer: r.kc, killerGh: !!r.kg && !!killer && GH.active(killer.gh), ago: this.now - (r.at ?? -1e9) });
  }
  /* ---------- the PvP law (docs/design/PVP_LAW.md, law.ts, shared/law.js) ----------
     As in the old days: blue innocents, grey criminals (two minutes), red murderers (five long-term counts). Every swing at another
     character is an aggression record; swinging at an innocent you have no right over makes you a criminal; one who attacks you may
     be fought back lawfully. A character killed by those with no right over it may report each of them once (law { op: 'report',
     id }) while it is a ghost: each report is a murder count. A murderer with five short-term counts loses part of its skills and
     stats when it is restored. Taking from an innocent's body in its first SF.LOOT_RIGHTS seconds is a crime. Guards: part 2, MP-04-03 (watch.ts, placeWatch). */
  lawOf(realmId: string): LAWC.Law { let L = this.laws.get(realmId); if (!L) { this.laws.set(realmId, L = newRealmLaw()); const G = this.guildsOf(realmId), BB = this.bannerOf(realmId); L.atWar = (a: string, v: string) => G.atWar(a, v) || BB.enemies(a, v); } return L; }   // MP-08c: guild wars are lawful; BW-04: so are enemies in the banner war
  private notoOf(a: Actor): Noto { return this.lawOf(a.realmId).notoriety(a.characterId, this.now); }
  /* owner, 2026-12-17 (PL-05 O-03): a Greenhand may not help a criminal or a murderer: no heal, cure, boon, ward, bandage or return
     to life (shared/greenhand.js aidRefusal). null when a may help t, else the prompt (say the revoking line twice) */
  private ghAid(a: Actor, t: Actor): string | null { return t === a || !GH.active(a.gh) ? null : GH.aidRefusal(true, this.notoOf(t)); }
  /* owner 2026-12-17 (gameplay audit III): a Greenhand helps no grey or red's pet either; its owner's standing counts (an owner not in
     the world has no pets out; your own pet is always yours to help) */
  private ghAidPet(a: Actor, c: Creature): string | null { if (!c.pet || c.pet.owner === a.characterId || !GH.active(a.gh)) return null; const o = this.actors.get(c.pet.owner); return o ? this.ghAid(a, o) : null; }
  /* the same for dealing both ways (a trade, a party): a Greenhand with a grey or red, whichever of the two asks */
  private ghDeal(a: Actor, b: Actor): string | null {
    if (!GH.active(a.gh) && !GH.active(b.gh)) return null;
    return GH.dealRefusal({ meGh: GH.active(a.gh), meNoto: this.notoOf(a), themGh: GH.active(b.gh), themNoto: this.notoOf(b) });
  }
  /* the law row the gateway writes with the position: live while the character is in the world, else what it took out with it */
  lawRow(a: Actor): LawState { return this.actors.get(a.characterId) === a ? this.lawOf(a.realmId).actorState(a.characterId, this.now) : (a.law || { flag: 0, counts: [] }); }
  /* MP-07-01: a crime or a murder count goes to the database at once, with the character's items and progress (the gateway's
     items write carries the law row), not with the next 30 s position save: a crash right after a kill, a report or a theft
     never forgets it. A take from a body needs no call: its own items write carries the looter's crime. */
  private lawSaveNow(a: Actor) { if (a.ch && this.actors.get(a.characterId) === a) { a.invDirty = false; this.onInventory(a, false); } }
  /* another living character this one may choose as a target: in the same realm, seen, not itself */
  private characterOf(a: Actor, nid: number): Actor | null {
    const v = this.byNid.get(nid); return v && v.kind === 'player' && v !== a && v.ch && !v.ghost && !v.hidden && v.realmId === a.realmId ? v : null;
  }
  /* a change of notoriety is told to everyone in view (combat { k: 'noto', t, n }) and to the character in words */
  private lawCheck(a: Actor) {
    const n = this.notoOf(a), was = a.noto || 'innocent'; if (n === was) return; a.noto = n; a.dirty = true;
    this.event(a.realmId, a.s.x, a.s.y, { k: 'noto', t: a.nid, n: LAWC.SHORT[n] });
    const msg = n === 'murderer' ? LAWC.LINES.red : was === 'murderer' ? LAWC.LINES.faded : n === 'innocent' && was === 'criminal' ? LAWC.LINES.pardoned : null;
    if (msg) this.sink(a, 'combat', { k: 'law', ph: n === 'murderer' ? 'red' : 'cleared', msg });
  }
  private lawStep() {
    for (const a of this.actors.values()) this.lawCheck(a);
    if (this.tick % 200 === 7) for (const L of this.laws.values()) L.prune(this.now);
  }
  /* a swing (or an arrow, or later a spell) at another character: the aggression record, a crime against an innocent, the victim told */
  /* the PvP law, part 3c: by: a's pet or summon struck (a answers for it: lawSide); pet: it was v's pet that was struck (an attack on
     v, as the aggressor rule reads "you, or your pet") */
  private lawAggress(a: Actor, v: Actor, how?: { by?: Creature; pet?: Creature }) {
    const L = this.lawOf(a.realmId), before = this.notoOf(a);
    const r = L.aggress(a.characterId, v.characterId, this.now); if (!r) return;
    this.kitSlip(a, 'attack');   // SBX-6: a kit's disguise slips as you (or your pet) strike a person
    v.lastCombat = this.now;   // being attacked is combat (the logout rule)
    const an = shownName(a.mg as Guise, a.info.name), vn = shownName(v.mg as Guise, v.info.name), bn = how && how.by ? how.by.d.n : '', pn = how && how.pet ? how.pet.d.n : '';
    if (r.fresh) this.sink(v, 'combat', { k: 'law', ph: 'attacked', t: a.nid, msg: pn ? `${an} is attacking your ${pn}!` : bn ? `${an}'s ${bn} is attacking you!` : `${an} is attacking you!` });
    if (r.crime && r.fresh) { this.sink(a, 'combat', { k: 'law', ph: 'crime', msg: before !== 'innocent' ? LAWC.LINES.renewed : pn ? LAWC.LINES.criminalPet(vn, pn) : bn ? LAWC.LINES.criminalBy(bn, vn) : LAWC.LINES.criminal(vn) }); this.lawCheck(a); this.witnessed(a); this.lawSaveNow(a); }
  }
  /* the PvP law, part 3b: the other characters an area, a field, a flask or a trap of a's reaches around (x, y): living, seen, in the
     same realm, within r (and in sight of the centre when los is given), never a itself, and never where the Greenhand standing
     forbids harm either way (shared/greenhand.js). a null (its maker left the world): everyone but the Greenhands. hidden: a hidden
     character is caught too (a field, a flask's burst: things that touch, where an aimed area needs its victims seen) */
  private othersNear(a: Actor | null, realmId: string, x: number, y: number, r: number, los: boolean, hidden = false): Actor[] {
    const out: Actor[] = [], p = los ? this.populations.get(realmId) : null;
    this.host.playersNear(realmId, x, y, r, b => { const o = b as Actor;
      if (o === a || !o.ch || o.ghost || (o.hidden && !hidden) || o.realmId !== realmId || Math.hypot(o.s.x - x, o.s.y - y) > r + 1e-6) return;
      if (p && !p.los(x, y, o.s.x, o.s.y)) return;
      if (GH.harmRefusal(a ? GH.active(a.gh) : false, GH.active(o.gh))) return;
      out.push(o); });
    return out;
  }
  /* a's area, field, flask or trap touches another character: an attack under the law, as a blow or a single-target spell is (the
     aggression record, a crime against an innocent, the victim told, the harm counted for a murder report). by null: no one to blame */
  private lawTouch(by: Actor | null, v: Actor, pet?: Creature) {   // pet: by's pet or summon did it (the PvP law, part 3c)
    if (!by || by === v || this.actors.get(by.characterId) !== by || by.realmId !== v.realmId) return;
    this.lawAggress(by, v, pet ? { by: pet } : undefined); (v.harm || (v.harm = new Map())).set(by.characterId, this.now); by.lastCombat = this.now;
  }
  /* one tick of a character fighting another: as fightStep for a creature (reach, sight, the bow's aim, ammunition, stamina) */
  private pvpSwing(a: Actor, v: Actor, w: any) {
    const SF = this.SF, now = this.now, pop = this.populations.get(a.realmId), dd = Math.hypot(v.s.x - a.s.x, v.s.y - a.s.y);
    { const no = GH.harmRefusal(GH.active(a.gh), GH.active(v.gh)); if (no) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'attack', reason: no }); return; } }   // a standing can begin after arming
    if (!a.sw.ready || dd > w.reach + .05 || (pop && !pop.los(a.s.x, a.s.y, v.s.x, v.s.y))) return;
    if (w.ammo) {
      if (now - a.movedAt < ((w.inn && w.inn.aim) || SF.ARCHERY.aim)) return;
      if (!SF.count(a.ch.pack, w.ammo)) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'shot', reason: 'You have no ' + w.ammo + 's.' }); return; }
    }
    const interval = swingDelay(SF, a.ch, a.s.stam, a.ctx.stamMax);
    SF.swingSpend(a.sw, now); a.lastCombat = now;
    if (a.hidden) this.reveal(a, REVEAL.swing);
    if (w.stam) { a.s.stam = Math.max(0, a.s.stam - w.stam); a.changed = true; }
    if (w.ammo) { SF.removeQty(a.ch.pack, w.ammo, 1); this.inventoryChanged(a, false); }
    const dx = v.s.x - a.s.x, dy = v.s.y - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true;
    this.lawAggress(a, v);   // hit or miss, every swing at a person is an aggression record (game.js swingAt → lawAggress)
    if (w.ammo) {
      this.event(a.realmId, a.s.x, a.s.y, { k: 'shot', a: a.nid, t: v.nid, w: w.fam || 'Bow', flight: SF.ARCHERY.flight });
      this.shots.push({ a, nid: v.nid, at: now + SF.ARCHERY.flight, x0: a.s.x, y0: a.s.y, reach: w.reach, r: null, pvp: true }); return;
    }
    this.pvpBlow(a, v, interval, false, dd);
  }
  private pvpArrow(a: Actor, sh: Shot) {
    const v = this.characterOf(a, sh.nid); if (!v) return; const pop = this.populations.get(a.realmId);
    if (Math.hypot(a.s.x - sh.x0, a.s.y - sh.y0) > this.SF.ARCHERY.drift) { this.event(a.realmId, v.s.x, v.s.y, { k: 'wide', a: a.nid, t: v.nid }); return; }
    const dd = Math.hypot(v.s.x - a.s.x, v.s.y - a.s.y);
    if (dd > sh.reach + .5 || (pop && !pop.los(a.s.x, a.s.y, v.s.x, v.s.y))) { this.event(a.realmId, v.s.x, v.s.y, { k: 'blocked', a: a.nid, t: v.nid }); return; }
    this.pvpBlow(a, v, swingDelay(this.SF, a.ch, a.s.stam, a.ctx.stamMax), true, dd);
  }
  /* the blow lands (combat.ts characterSwing): both learn, both wear, the struck one may be poisoned by a loaded blade, a mace tires it */
  private pvpBlow(a: Actor, v: Actor, interval: number, ranged: boolean, dd: number) {
    const SF = this.SF, now = this.now;
    const r = characterSwing(SF, a.ch, v.ch, this.crng, now, 'p' + v.nid, { cd: this.procCd(a), interval, fx: v, fxNow: now, mana: v.mana },
      { dist: dd, moving: v.speed > .5 || now - v.movedAt < 1, hpFrac: v.hp / Math.max(1, SF.maxHp(v.ch)), opening: () => SF.PROC.openingHit(a, v, now), ranged, fx: v, dAr: wardOf(v.mg, now),
        ward: ranged ? undefined : (x: number) => reboundHit(SF, v.mg as Wards, x, now) });
    if (!r.hit && r.w.inn && r.w.inn.missRecover && !ranged) a.sw.t -= interval * r.w.inn.missRecover;
    this.learned(a, r.learnedBy); this.wornOut(a, r.wornBy, r.brokeBy);
    this.learned(v, r.learned); this.wornOut(v, r.worn, r.broke);
    const hpAfter = Math.max(0, Math.ceil(v.hp - r.dmg)), rb = r.rebound;
    this.event(a.realmId, v.s.x, v.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: a.nid, t: v.nid, dmg: r.dmg, hp: hpAfter, region: r.region || undefined, w: ranged ? 'Bow' : r.w.fam || 'Unarmed', proc: r.proc || undefined, absorbed: rb ? rb.absorbed : undefined, pvp: 1 });
    if (rb) { if (rb.recoil > 0) this.damagePlayer(a, rb.recoil, shownName(v.mg as Guise, v.info.name), v); this.restat(v, true); }   // Rebounding Armor returns part of the blow
    if (!(r.hit && r.dmg > 0)) { if (r.hit && r.proc && !v.ghost) this.pvpProc(a, v, r); this.pvpRiposte(a, v, r); return; }   // game.js applyBlow: a parried or absorbed blow still carries its proc, then the riposte
    if (r.w.mace && !v.ghost) { const lo = SF.MACE_STAM[0], hi = SF.MACE_STAM[1]; v.s.stam = Math.max(0, v.s.stam - Math.round((lo + this.crng() * (hi - lo)) * ((r.w.inn && r.w.inn.drainMul) || 1))); v.changed = true; }   // a mace tires the struck (game.js applyBlow)
    const it = r.it; if (it && it.venom && it === (a.ch.equip && a.ch.equip.weapon)) {   // a loaded blade poisons through the wound (SF.PROC.venomHit, as on a creature)
      const bv = bladeVenom(SF, it, r.w, r.dmg); if (bv.tier) { a.invDirty = true; this.poisonOn(v, bv.tier);
        if (bv.spent) { this.sink(a, 'combat', { k: 'coat', ph: 'spent', msg: 'The venom on your weapon is spent.' }); this.inventoryChanged(a, false); } else this.sink(a, 'combat', { k: 'coat', ph: 'charge', charges: it.venom.charges }); }
    }
    this.damagePlayer(v, r.dmg, shownName(a.mg as Guise, a.info.name), a);
    if (r.proc && (!v.ghost || r.proc === 'cleave')) this.pvpProc(a, v, r);   // the PvP law, part 3b: what the fired proc does next (game.js applyProcEffects, the PvP numbers)
    /* the wide arc (crescent blade, scythe; game.js applyBlow): one creature already fighting this character also takes a share */
    const arc = r.w && r.w.inn && r.w.inn.arc, pop = this.populations.get(a.realmId);
    if (arc && !ranged && !a.ghost && pop) { const f = this.cleaveFoes(a, pop, v, r.w.reach, 1)[0]; if (f) this.woundCreature(a, pop, f, secondaryOnCreature(SF, f.d, (r.pv || 0) * arc, f, pop.now, this.crng), 'arc'); }
    this.pvpRiposte(a, v, r);
  }
  /* ---------- the PvP law, part 3b: weapon procs and Riposte between characters (game.js applyProcEffects / procCC / riposte) ----------
     A fired 'post' proc does on a character what it does offline with the PvP numbers (SF.PROC.post(…, pvp = true)): Double Strike's
     share, a bleed ticking from the striker (procStepPc), a stamina drain, Armour Dent / Shield Disruption / Deep Wound / Concussion
     (the mana cap, never saved), and crowd control with its diminishing returns: a root holds the character, Hamstring slows its
     steps (s.sl, the movement clock, shared/movement.js), Stagger delays its next swing. Cleave strikes the creatures already
     fighting the striker, as offline (never a bystander, so a swing cannot start a crime by itself). Everyone in view sees
     combat { k: 'proc', a, t, id, n, dmg?, dur?, resisted?, foes? }. */
  private pvpProc(a: Actor, v: Actor, r: any) {
    const SF = this.SF, PROC = SF.PROC, def = PROC.DEFS[r.proc!], w = r.w, now = this.now; if (!def) return;
    const ev: any = { k: 'proc', a: a.nid, t: v.nid, id: def.id, n: def.n }, who = shownName(a.mg as Guise, a.info.name);
    if (def.pre || def.event !== 'hit') { this.event(a.realmId, v.s.x, v.s.y, ev); return; }   // Precision Hit, Crushing Blow, Armour Pierce changed the hit itself
    const later: (() => void)[] = [], pop = this.populations.get(a.realmId);
    for (const e of PROC.post({ id: def.id, def }, w, true, { final: r.dmg, raw: r.pv || 0 })) {
      if (e.k === 'extra') { if (r.dmg > 0 && !v.ghost) { ev.dmg = e.amount; later.push(() => { if (!v.ghost) this.damagePlayer(v, e.amount, who, a); }); } }   // resolved damage: no second mitigation
      else if (e.k === 'bleed') { if (e.total >= 1 && !v.ghost) { PROC.addBleed(v, a.nid, e.total, e.dur, now); this.bleedingPc.add(v); } }
      else if (e.k === 'stam') { if (!v.ghost) { const got = Math.round(PROC.drain(v, e.frac, v.ctx.stamMax, now)); if (got > 0) { v.s.stam = Math.max(0, v.s.stam - got); ev.dmg = got; v.changed = true; v.dirty = true; } } }
      else if (e.k === 'status') {
        if (v.ghost) continue; PROC.setStatus(v, e.s, e.mag, e.dur, now);
        if (e.s === 'conc' && v.ch) { v.ch.manaMul = 1 - e.mag; v.mana = Math.min(v.mana, SF.maxMana(v.ch)); this.bleedingPc.add(v); v.dirty = true; }   // the mana cap lifts when the status ends (procStepPc), never refilled
      }
      else if (e.k === 'cc') {
        if (v.ghost) continue;
        const got = PROC.ccApply(v.ccr || (v.ccr = {}), e.cc, e.dur, now, false);
        if (!(got > 0)) { ev.resisted = true; continue; }
        ev.dur = Math.round(got * 100) / 100;
        if (e.cc === 'root') pinRoot(v.mg, v, now, got);
        else if (e.cc === 'slow') { v.s.sl = Math.max(v.s.sl || 0, (v.s.t || 0) + got); v.changed = true; }
        else if (e.cc === 'stagger') SF.swingDelayBy(v.sw, now, v.s.stam, weaponOf(SF, v.ch).w, dexOf(v.ch), v.ctx.stamMax, got);
      }
      else if (e.k === 'cleave' && pop) { const foes = this.cleaveFoes(a, pop, v, w.reach, e.n); for (const f of foes) later.push(() => this.woundCreature(a, pop, f, secondaryOnCreature(SF, f.d, e.raw, f, pop.now, this.crng), 'cleave')); ev.foes = foes.length; }
    }
    this.event(a.realmId, v.s.x, v.s.y, ev);
    for (const f of later) f();
  }
  /* Riposte (game.js applyBlow riposte, SF-QA-031): the struck character's Riposte weapon answers a parried blow once it resolved, only
     from a defender still standing, at an attacker still standing and in its reach. Fighting back is lawful (the aggressor rule) */
  private pvpRiposte(a: Actor, v: Actor, r: any) {
    if (!r.parried || v.ghost || a.ghost) return;
    const SF = this.SF, tw = weaponOf(SF, v.ch).w; if (tw.proc !== 'riposte' || Math.hypot(a.s.x - v.s.x, a.s.y - v.s.y) > tw.reach + .05) return;
    const val = riposteRoll(SF, v.ch, r.parryChance, this.procCd(v), this.now, this.crng); if (!(val > 0)) return;
    const n = secondaryOnCharacter(SF, a.ch, val, a, this.now, wardOf(a.mg, this.now), this.crng);
    this.lawAggress(v, a);
    this.event(v.realmId, a.s.x, a.s.y, { k: 'proc', a: v.nid, t: a.nid, id: 'riposte', n: SF.PROC.DEFS.riposte.n, dmg: n });
    if (n > 0) this.damagePlayer(a, n, shownName(v.mg as Guise, v.info.name), v);
  }
  /* bleed ticks on characters (SF.PROC.bleedDue): whole points every SF.PROC.BLEED_TICK s from the character who opened the wound (a
     wound from one who left still bleeds, credited to no one); a Concussion's mana cap lifts when its status ends */
  private procStepPc() {
    const SF = this.SF, now = this.now;
    for (const v of this.bleedingPc) {
      if (this.actors.get(v.characterId) !== v || !v.ch) { this.bleedingPc.delete(v); continue; }
      if (v.ghost && v.wfx) v.wfx.bleed = [];   // death ends the bleeding (game.js fighterAlive)
      if (v.ch.manaMul && !SF.PROC.active(v, 'conc', now)) { delete v.ch.manaMul; v.dirty = true; }
      const bl = v.wfx && v.wfx.bleed;
      if (bl && bl.length) for (const b of SF.PROC.bleedDue(v, now)) {
        if (v.ghost) break; const src = this.byNid.get(b.src), by = src && src.kind === 'player' && src.realmId === v.realmId && src !== v ? src : null;
        this.event(v.realmId, v.s.x, v.s.y, { k: 'wound', a: by ? by.nid : undefined, t: v.nid, dmg: b.amount, hp: Math.max(0, Math.ceil(v.hp - b.amount)), why: 'bleed' });
        this.damagePlayer(v, b.amount, by ? shownName(by.mg as Guise, by.info.name) : 'bleeding', by);
      }
      if (!(v.wfx && v.wfx.bleed && v.wfx.bleed.length) && !v.ch.manaMul) this.bleedingPc.delete(v);
    }
  }
  /* death: the characters who harmed it in the aggression window and had no right to may be reported, each once */
  private lawDied(a: Actor) {
    const L = this.lawOf(a.realmId), ids = LAWC.reportable(L, a.characterId, harmers(a.harm, this.now), this.now); a.harm = undefined; a.report = null;
    const list = ids.map(id => { const k = this.actors.get(id); return { id, name: k ? shownName(k.mg as Guise, k.info.name) : 'someone' }; });
    if (!list.length) return;
    a.report = { key: a.characterId + '@' + Math.round(this.now * 100), at: this.now, list };
    this.sink(a, 'combat', { k: 'law', ph: 'report', list });
  }
  /* law { op: 'report', id }: a ghost reports one of its murderers (the classic report on death). A killer in the world gets the
     count at once; one that has left gets it written to its row (offlineCount, PL-05-02). Returns a refusal or null. */
  offlineCount?: (characterId: string, realmId: string) => void;
  report(characterId: string, id: string): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Not available.';
    const r = a.report; if (!r || this.now - r.at > LAWRULE.reportSeconds) { a.report = null; return 'There is no murder of yours left to report.'; }
    const i = r.list.findIndex(o => o.id === id); if (i < 0) return 'You cannot report that one.';
    const who = r.list[i], k = this.actors.get(id);
    if (!k && this.offlineCount) {   /* PL-05-02: the killer left the world (an inn, its own secure camp: at once even after a fight, D-05):
      the count is still counted once per death here and written to its row, which its next hello reads */
      r.list.splice(i, 1); if (!r.list.length) a.report = null;
      const L = this.lawOf(a.realmId), res = L.count(id, this.now, r.key + ':' + id); L.forget(id); L.reported();
      if (res.counted) this.offlineCount(id, a.realmId);
      this.sink(a, 'combat', { k: 'law', ph: 'reported', msg: LAWC.LINES.report(who.name), list: a.report ? a.report.list : [] });
      return null;
    }
    if (!k || k.realmId !== a.realmId) return `${who.name} has left the world; the report cannot reach them now.`;
    r.list.splice(i, 1); if (!r.list.length) a.report = null;
    const L = this.lawOf(a.realmId), res = L.count(id, this.now, r.key + ':' + id); L.reported();
    this.sink(a, 'combat', { k: 'law', ph: 'reported', msg: LAWC.LINES.report(who.name), list: a.report ? a.report.list : [] });
    if (res.counted) { const rl = this.folk.get(a.realmId)?.roadlife; if (rl) rl.addNews({ k: 'murder', victim: shownName(a.mg as Guise, a.info.name), near: rl.nearTown(a.s.x, a.s.y) });   // Living World part 2: the criers call it
      k.dirty = true; this.lawSaveNow(k); this.sink(k, 'combat', { k: 'law', ph: 'counted', msg: LAWC.LINES.reported(shownName(a.mg as Guise, a.info.name), res.short || 0, res.long || 0) }); this.lawCheck(k); }
    return null;
  }
  /* restored to life: the report is over, and a murderer with five or more short-term counts pays the classic penalty */
  private lawRestored(a: Actor) {
    a.report = null; if (!a.ch) return;
    const frac = LAWC.statLoss(this.lawOf(a.realmId).counts(a.characterId, this.now).short); if (!frac) return;
    const before: Record<string, number> = {}; for (const k in a.ch.skills || {}) before[k] = a.ch.skills[k].v;
    BN.wearyScale(a.ch, frac);   // BW-04: while war-weary the full values shrink too (the larger penalty shows)
    const lost = LAWC.applyStatLoss(a.ch, frac), out: Learned[] = [];
    for (const k in a.ch.skills || {}) if (a.ch.skills[k].v !== before[k]) out.push({ skill: k, value: a.ch.skills[k].v });
    const any = out[0] ? out[0].skill : Object.keys(a.ch.skills || {})[0];
    for (const s in lost.stats) if (any) out.push({ skill: any, value: a.ch.skills[any].v, stat: s });
    this.sink(a, 'combat', { k: 'law', ph: 'loss', msg: LAWC.LINES.loss(frac) });
    this.learned(a, out); a.dirty = true;
  }
  /* may this character look into or take from these remains? Full loot: anyone may take from another character's body; a Greenhand
     may not while it would be a crime (shared/greenhand.js: no criminal acts), and the Greenhand loot rules for kills stand */
  private bodyRefusal(a: Actor, r: Remains): string | null {
    if (r.owner && r.owner !== a.characterId && GH.active(a.gh) && !this.SF.lootStatus({ diedAt: r.at ?? -1e9, owner: r.owner }, a.characterId, this.now).lawful && (r.noto || 'innocent') === 'innocent' && !this.partyLoot(r.owner, a.characterId))   // MP-08c: a guild war does not open bodies to a Greenhand, whom no enemy may touch
      return `As a Greenhand you may not loot ${r.ownerName || 'someone'}'s body yet.`;
    return this.lootRefusal(a, r);
  }
  /* something was taken from a body: inside its loot-rights window an innocent's body is a crime, at most once every 10 s per looter */
  private lawLooted(a: Actor, r: Remains) {
    if (!r.owner || r.owner === a.characterId || (r.noto || 'innocent') !== 'innocent') return;
    if (this.SF.lootStatus({ diedAt: r.at ?? -1e9, owner: r.owner }, a.characterId, this.now).lawful) return;
    if (this.partyLoot(r.owner, a.characterId)) return;   // MP-08b: a member who lets the party loot them
    if (this.guildsOf(a.realmId).atWar(a.characterId, r.owner)) return;   // MP-08c: an enemy's body in a guild war is fair game
    if (this.bannerOf(a.realmId).enemies(a.characterId, r.owner)) return;   // BW-04: and an enemy's in the banner war
    const L = this.lawOf(a.realmId), before = this.notoOf(a), last = (r as any).crimeBy && (r as any).crimeBy[a.characterId];
    if (last !== undefined && this.now - last < 10) return; ((r as any).crimeBy || ((r as any).crimeBy = {}))[a.characterId] = this.now;
    L.crime(a.characterId, this.now, 'looting');
    this.sink(a, 'combat', { k: 'law', ph: 'crime', msg: before === 'innocent' ? LAWC.LINES.looted(r.ownerName || 'someone') : LAWC.LINES.renewed });
    const o = this.actors.get(r.owner); if (o) this.sink(o, 'combat', { k: 'law', ph: 'looted', msg: `${shownName(a.mg as Guise, a.info.name)} is looting your body!` });
    this.lawCheck(a); this.witnessed(a);
  }
  /* ---------- MP-04-03, the town watch (server/src/world/watch.ts; the PvP law, part 2) ----------
     The realm's guards stand at their posts (resources.json watch). Each tick they look for greys and reds in their town, answer
     cries, walk at them and swing their glaives; a character they kill is slain by the guard (no murder: the watch has the right). */
  placeWatch(realmId: string) {
    const d = this.res && this.res.watch; if (!d || !d.posts.length || !this.terrain || this.watches.has(realmId)) return;
    const walk = (this.SF ? this.SF.WALK : 4.1) * MV.MOVE_SCALE;
    const w = new Watch(realmId, d, this.watchHostFor(realmId), walk);
    this.watches.set(realmId, w); this.stats.guards = [...this.watches.values()].reduce((n, x) => n + x.list.length, 0);
  }
  /* the world's side of a watch (the town's, or a side's hired guards, BW-07) */
  private watchHostFor(_realmId: string): WatchHost {
    const R2 = (this.viewRadius + FOLK.seenPad) ** 2;
    return {
      now: () => this.now, world: r => this.worldOf(r), nextNid: () => this.nextNid++, place: g => this.place(g),
      seen: (r, x, y) => { for (const a of this.actors.values()) if (a.realmId === r && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= R2) return true; return false; },
      los: (r, x0, y0, x1, y1) => { const p = this.populations.get(r); return !p || p.los(x0, y0, x1, y1); },
      offenders: (r, x, y, rad) => { const out: Offender[] = [], A = this.advsOf(r); this.near(r, x, y, rad, b => { const o = b.kind === 'player' ? this.offenderOf(b as Actor) : b.kind === 'folk' && A ? this.outlawOffender(r, A.of(b.nid)) : null; if (o) out.push(o); }); return out; },   // MP-04-04e part 3: an outlaw too
      offender: (r, id) => { const a = this.actors.get(id); if (a) return a.realmId === r ? this.offenderOf(a) : null; const A = this.advsOf(r); return A ? this.outlawOffender(r, A.byId(id)) : null; },
      reach: () => this.guardReach(),
      strike: (g, o, dd) => this.guardStrike(g, o, dd),
      told: (g, say) => this.event(g.realmId, g.s.x, g.s.y, { k: 'guard', t: g.nid, say }),
      threats: (g, rad) => this.guardThreats(g, rad),
      beast: (r, nid) => { const p = this.populations.get(r), c = p && p.byNid.get(nid); return c && this.beastFoe(c, p!) ? { nid, x: c.s.x, y: c.s.y } : null; },
      strikeBeast: (g, nid, dd) => this.guardStrikeBeast(g, nid, dd),
      /* MP-04-03c: Abeerdoom's shift guards keep the world clock, are heard handing over and open doors as the townsfolk do */
      hour: () => this.creatureOpts ? this.creatureOpts.clock.hour() : null,
      hears: (r, x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      door: (r, i, open, g) => this.folkDoor(r, i, open, g),
      route: (_r, sx0, sy0, gx0, gy0, ok, pad, nodes) => this.guardRoute(sx0, sy0, gx0, gy0, ok, pad, nodes),
    };
  }
  /* 2026-12-17 (AI-03): a guard's tile path (watch.ts GNAV): the game's own search on the townsfolk's ground (every door open as
     exported), narrowed by the guard's ok (his jurisdiction, what stands there now), smoothed; tile centres, the goal itself last */
  private guardRoute(x0: number, y0: number, x1: number, y1: number, ok: (x: number, y: number) => boolean, pad: number, nodes: number): RouteSearch | null {
    if (!this.terrain || !this.creatureOpts) return null;
    const G = groundOf(this.terrain.world), [sx, sy] = G.snap(x0, y0), [gx, gy] = G.snap(x1, y1), W = G.w.W, H = G.w.H;
    const S = this.creatureOpts.sim.newSearch({ sx, sy, gx, gy, passable: (x: number, y: number) => G.passable(x, y) && ok(x, y), canStep: G.canStep, minCost: 1, maxNodes: nodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
    const r: RouteSearch = { status: 'running', expanded: 0, path: null, step: (n: number) => {
      if (r.status !== 'running') return r.status;
      const st = S.step(n); r.expanded = S.expanded;
      if (st === 'found' && S.path) { const p = smooth(S.path, (ax: number, ay: number, bx: number, by: number) => G.clear(ax, ay, bx, by) && ok(ax, ay) && ok(bx, by)).map(([x, y]: number[]) => [x + .5, y + .5] as [number, number]); p.push([x1, y1]); r.path = p; }
      return r.status = st === 'found' && !S.path ? 'failed' : st; } };
    return r;
  }
  /* MP-04-03b: a creature the watch may keep fighting (npcThreat's first test): alive, wild, not hidden, not calmed by a song, not a
     practice drill (Hale's yard rats are the recruit's drill: the watch stands back) */
  private beastFoe(c: Creature, p: Population) { return !c.dead && !c.pet && !c.summon && !c.hidden && !c.practice && !p.calm(c); }
  /* creatures that threaten a guard's town (src/npcfight.js npcThreat): fighting a character, a pet or a townsperson (stalking it,
     winding up or recovering), or hostile to townsfolk within 5 m of him. Looked for only where a character could see the guard. */
  private guardThreats(g: Guard, rad: number): Beast[] {
    const p = this.populations.get(g.realmId), out: Beast[] = []; if (!p) return out;
    const R2 = (this.viewRadius + FOLK.seenPad) ** 2; let seen = false;
    for (const a of this.actors.values()) if (a.realmId === g.realmId && (a.s.x - g.s.x) ** 2 + (a.s.y - g.s.y) ** 2 <= R2) { seen = true; break; }
    if (!seen) return out;
    this.near(g.realmId, g.s.x, g.s.y, rad, b => {
      if (b.kind !== 'creature') return; const c = b as Creature; if (!this.beastFoe(c, p)) return;
      let ok = false;
      if (c.target && (c.state === 'stalk' || c.state === 'tele' || c.state === 'rec')) {
        const t = this.byNid.get(c.target), pc = p.byNid.get(c.target);
        ok = (!!t && t.kind === 'player') || (!!pc && !pc.dead && !!pc.pet) || !!this.folkFighter(g.realmId, c.target);
      }
      if (!ok) ok = Math.hypot(c.s.x - g.s.x, c.s.y - g.s.y) < GUARD_CLOSE && p.enemyOf(c.d, 'citizens');
      if (ok) out.push({ nid: c.nid, x: c.s.x, y: c.s.y });
    });
    return out;
  }
  /* the guard's swing at a creature (guardFightTick → swingAt): his own swing timer, the one blow resolver against the species; a
     kill leaves remains anyone may loot (no character's kill). The creature does not turn on him (online nobody can harm a guard). */
  private guardStrikeBeast(g: Guard, nid: number, dd: number) {
    const SF = this.SF, now = this.now, p = this.populations.get(g.realmId), c = p && p.byNid.get(nid); if (!c || !p || !this.beastFoe(c, p)) return;
    const ch = this.guardFighter(), w = weaponOf(SF, ch).w, mx = SF.maxStam(ch);
    if (!g.sw) g.sw = { t: -1e9, ready: true }; SF.swingTick(g.sw, now, mx, w, ch.dex, mx); if (!g.sw.ready) return;
    SF.swingSpend(g.sw, now);
    const r = playerSwing(SF, ch, this.dv(c), c.ward, this.crng, now, 'c' + c.nid, undefined, { dist: dd, moving: c.speed > .5, hpFrac: c.hp / Math.max(1, c.max), ar: wardOf(c.mg, p.now) });
    if (r.ward) c.ward = Math.max(0, c.ward - r.ward);
    const hpAfter = Math.max(0, c.hp - r.dmg), x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type, bag = c.bag;
    this.event(g.realmId, x, y, { k: r.hit ? 'hit' : 'miss', a: g.nid, t: c.nid, dmg: r.dmg, hp: hpAfter, max: c.max, w: 'Polearm' });
    if (r.hit && hpAfter <= 0) this.event(g.realmId, x, y, { k: 'death', t: c.nid, by: g.nid, name: d.n });
    if (p.hurt(c, r.hit ? r.dmg : 0, { nid: g.nid, s: g.s, speed: g.speed, ghost: false } as any, false)) {
      g.beast = 0; this.stats.guardKills++;
      this.creatureRemains(g.realmId, type, d, x, y, sect, g.name.split(',')[0], false, undefined, bag);
    }
  }
  /* a character the watch may fight now (src/law.js lawGuardTarget): alive, in the world, not hidden, grey or red */
  private offenderOf(a: Actor): Offender | null {
    if (!a.ch || a.ghost || a.hidden || this.actors.get(a.characterId) !== a) return null;
    const n = this.notoOf(a); return n === 'criminal' || n === 'murderer' ? { id: a.characterId, nid: a.nid, x: a.s.x, y: a.s.y, noto: n } : null;
  }
  private guardCh: any = null;
  /* the guard as a fighter (src/npcfight.js npcArm with NPC_FIGHT.guard), made fresh for each swing so nothing it learns carries over */
  private guardFighter() {
    const SF = this.SF, F = GUARD_FIGHTER, skills = SF.newSkills(); for (const k in F.skills) if (skills[k]) skills[k].v = F.skills[k] * 10;
    return { str: F.str, dex: F.dex, int: F.int, skills, statLocks: {}, equip: { weapon: { id: F.weapon, qty: 1, cond: 100, maxc: 100, omax: 100, origin: 'npc' } } };
  }
  private guardReach() { if (!this.guardCh) this.guardCh = this.guardFighter(); return weaponOf(this.SF, this.guardCh).w.reach; }
  /* the guard's swing (guardFightTick → swingAt): his own swing timer, then the one blow resolver against the character */
  private guardStrike(g: Guard, o: Offender, dd: number) {
    const SF = this.SF, now = this.now, v = this.actors.get(o.id); if (!v || !v.ch) { this.guardStrikeOutlaw(g, o, dd); return; }
    const ch = this.guardFighter(), w = weaponOf(SF, ch).w, mx = SF.maxStam(ch);
    if (!g.sw) g.sw = { t: -1e9, ready: true }; SF.swingTick(g.sw, now, mx, w, ch.dex, mx); if (!g.sw.ready) return;
    SF.swingSpend(g.sw, now); v.lastCombat = now;
    const r = characterSwing(SF, ch, v.ch, this.crng, now, 'p' + v.nid, undefined, { dist: dd, moving: v.speed > .5 || now - v.movedAt < 1, hpFrac: v.hp / Math.max(1, SF.maxHp(v.ch)), fx: v, dAr: wardOf(v.mg, now),
      ward: (x: number) => reboundHit(SF, v.mg as Wards, x, now) });
    this.learned(v, r.learned); this.wornOut(v, r.worn, r.broke);
    const hpAfter = Math.max(0, Math.ceil(v.hp - r.dmg)), rb = r.rebound;
    this.event(g.realmId, v.s.x, v.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: g.nid, t: v.nid, dmg: r.dmg, hp: hpAfter, region: r.region || undefined, w: r.w.fam || 'Polearm', absorbed: rb ? rb.absorbed : undefined });
    if (rb) this.restat(v, true);   // Rebounding Armor turns part of the blow; the watch takes no harm from it (nobody can harm a guard online)
    if (r.hit) this.kitSlip(v, 'guard');   // SBX-6: the watch tears a kit's disguise off
    if (r.hit && r.dmg > 0) this.damagePlayer(v, r.dmg, g.name, null, true);
  }
  /* MP-04-04e part 3: the guard's swing at an outlaw (an NPC criminal: guards react to it as to you, src/npcdeath.js) */
  private guardStrikeOutlaw(g: Guard, o: Offender, dd: number) {
    const A = this.advsOf(g.realmId), a = A && A.byId(o.id), ff = a && this.folkFighter(g.realmId, a.f.nid); if (!ff) return;
    const SF = this.SF, now = this.now, ch = this.guardFighter(), w = weaponOf(SF, ch).w, mx = SF.maxStam(ch);
    if (!g.sw) g.sw = { t: -1e9, ready: true }; SF.swingTick(g.sw, now, mx, w, ch.dex, mx); if (!g.sw.ready) return; SF.swingSpend(g.sw, now);
    const fr = ff.fr, f = fr.f, r = characterSwing(SF, ch, this.npcCh(fr), this.crng, now, 'f' + f.nid, undefined, { dist: dd, moving: f.speed > .5, hpFrac: fr.hp / Math.max(1, fr.max) });
    this.event(g.realmId, f.s.x, f.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: g.nid, t: f.nid, dmg: r.dmg, hp: Math.max(0, Math.ceil(fr.hp - r.dmg)), max: fr.max, w: r.w.fam || 'Polearm' });
    ff.m.hurt(fr, r.hit ? r.dmg : 0, { nid: g.nid, name: g.name, creature: false, raider: false, raiders: 0 });
  }
  /* a crime someone sees (src/law.js lawWitness): a guard who sees it within LAW_WITNESS goes for the offender; a townsperson who
     sees it cries for the guards (one cry is enough). The victim, a character, calls them by saying "Guards!" */
  private witnessed(a: Actor) {
    const W = this.watches.get(a.realmId), o = W && this.offenderOf(a); if (!W || !o) return;
    const r = W.d.witness, pop = this.populations.get(a.realmId), sees = (x: number, y: number) => !pop || pop.los(x, y, a.s.x, a.s.y);
    for (const g of W.list) if (!g.foe && !g.beast && Math.hypot(g.s.x - a.s.x, g.s.y - a.s.y) <= r && sees(g.s.x, g.s.y)) W.engage(g, o);
    let cry: Folk | null = null; this.near(a.realmId, a.s.x, a.s.y, r, b => { if (!cry && b.kind === 'folk' && sees(b.s.x, b.s.y)) cry = b as Folk; });
    const f = cry as Folk | null; if (f) { this.event(a.realmId, f.s.x, f.s.y, { k: 'guard', t: f.nid, say: o.noto === 'murderer' ? 'Murder! Guards!' : 'Guards! Guards!' }); W.call(f.s.x, f.s.y, o, f.d.town); }
  }
  /* "Guards!" said overhead (src/law.js lawCallOut): once every 6 s, only in a guarded town, only for a grey or red the speaker can
     see within 18 m. The speaker is told what came of it. */
  cry(characterId: string) {
    const a = this.actors.get(characterId), W = a && this.watches.get(a.realmId); if (!a || !a.ch || a.ghost || !W) return;
    const last = this.cries.get(characterId); if (last !== undefined && this.now - last < WATCH.cryGap) return; this.cries.set(characterId, this.now);
    const tell = (msg: string) => this.sink(a, 'combat', { k: 'law', ph: 'cry', msg });
    if (!townAt(W.d, a.s.x, a.s.y)) return tell(LAWC.LINES.noGuards);
    const pop = this.populations.get(a.realmId); let foe: Offender | null = null, bd = 18;
    this.near(a.realmId, a.s.x, a.s.y, bd, b => { if (b.kind !== 'player' || b === a) return; const o = this.offenderOf(b as Actor), d = Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y); if (o && d < bd && (!pop || pop.los(a.s.x, a.s.y, b.s.x, b.s.y))) { bd = d; foe = o; } });
    if (!foe) return tell(LAWC.LINES.noCriminal);
    tell(W.call(a.s.x, a.s.y, foe) ? LAWC.LINES.watchComes : LAWC.LINES.noReach);
  }
  /* resurrect(): at a shrine within reach ('shrine'), or back at the bound shrine after the wait ('bound') — game.js interact / ghostret → resurrect */
  resurrect(characterId: string, at: 'shrine' | 'bound'): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.terrain) return 'Not available.';
    if (!a.ghost) return 'You are alive.';
    const shrines = this.terrain.shrines.map(s => ({ id: s.id, x: s.x + .5, y: s.y + .5 }));
    if (at === 'shrine') {
      const near = shrines.some(s => Math.hypot(s.x - a.s.x, s.y - a.s.y) <= COMBAT.shrineReach);
      if (!near) return 'Walk to a shrine to be restored.';
    } else {
      if (this.now - a.ghostAt < COMBAT.ghostReturn) return 'Wait a moment before returning.';
      const s = shrines.find(z => z.id === a.bound) || shrines[0]; if (!s) return 'No shrine.';
      const q = COL.nearestStand(this.terrain.world, s.x, s.y + 1.2, 12) || { x: s.x, y: s.y + 1.2 };
      a.s.x = q.x; a.s.y = q.y; a.inputs = []; a.changed = true; this.place(a);
    }
    const SF = this.SF; a.ghost = false; a.ctx = Object.assign({}, a.ctx, { ghost: false });
    this.lawRestored(a);   // PvP: a murderer's penalty, and the report is over
    a.hp = Math.ceil(SF.maxHp(a.ch) * .25); a.s.stam = Math.ceil(SF.maxStam(a.ch) * .2); a.mana = Math.ceil(SF.maxMana(a.ch) * .2); a.dirty = true; a.lastCombat = -99;
    this.event(a.realmId, a.s.x, a.s.y, { k: 'res', t: a.nid, name: shownName(a.mg as Guise, a.info.name) });
    return null;
  }
  /* ---------- MP-08d: the help menu (help.ts; the gateway runs it, gm/pages.ts answers pages) ---------- */
  /* what the self-help journey and a page need to know about a character in the world, or null */
  helpState(characterId: string) {
    const a = this.actors.get(characterId); if (!a) return null;
    const SF = this.SF, heavy = !!(SF && a.ch && SF.EQ.encumbrance(a.ch).ratio > 1 + 1e-9);   // magic.js travelCheck's weight rule, as Rune Recall
    const upstairs = a.s.x >= 2100 && a.s.x < 2600 && a.s.y >= 12 && a.s.y < 120;   // STOREY_SEA (src/storeys.js): an upper floor, never a place to be stuck
    return { realmId: a.realmId, x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0, ghost: !!a.ghost, criminal: a.noto === 'criminal', lastCombat: a.lastCombat,
      sinceCombatS: a.lastCombat <= -99 ? Infinity : this.now - a.lastCombat, rooted: !!(a.rootUntil && a.rootUntil > this.now), heavy, upstairs };
  }
  /* move a character to the nearest place to stand at (x, y) in its realm, as a travel spell moves it (queued steps dropped,
     weapon lowered, the next state puts the page there). False when there is nowhere to stand. */
  helpMove(characterId: string, x: number, y: number): boolean {
    const a = this.actors.get(characterId); if (!a || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const q = COL.nearestStand(this.worldOf(a.realmId), x, y, 12); if (!q) return false;
    const fol = this.followers(a, PETS_ALONG);
    a.s.x = q.x; a.s.y = q.y; a.s.sect = 0; a.inputs = []; a.armed = 0; a.changed = true; a.dirty = true; this.place(a); this.petsAlong(a, fol);
    return true;
  }
  /* ---------- SBX-10: blood altars (altars.ts; the rules in shared/altars.js) ---------- */
  private altarHost(): AltarHost {
    return {
      now: () => this.now, realms: () => [...this.populations.keys()],
      chars: r => { const out: { x: number; y: number; ghost: boolean }[] = []; for (const a of this.actors.values()) if (a.realmId === r) out.push({ x: a.s.x, y: a.s.y, ghost: !!a.ghost }); return out; },
      spawn: (r, type, x, y) => { const p = this.populations.get(r); if (!p || p.prot(x, y) || (this.res && inPocket(this.res.pockets || [], Math.floor(x), Math.floor(y)))) return null; return p.spawnAt('alt:' + type, x, y); },
      banish: (r, c) => { const p = this.populations.get(r); if (p) p.banish(c); },
      alive: (r, c) => { const p = this.populations.get(r); return !!p && !c.dead && p.creatures.has(c); },
      tell: (r, x, y, rad, payload) => { const r2 = rad * rad; for (const v of this.actors.values()) if (v.viewing && v.realmId === r && (v.s.x - x) ** 2 + (v.s.y - y) ** 2 <= r2) this.sink(v, 'combat', payload); },
      bossName: type => { const sp = this.creatureOpts ? this.creatureOpts.data.species[type] : null; return sp ? sp.n : type; },
    };
  }
  /* ---------- random camps in the wilds (wildcamps.ts) ---------- */
  wildCampsOf(realmId: string): WildCamps {
    let w = this.wildCamps.get(realmId);
    if (!w) { const o = this.creatureOpts!; w = new WildCamps(realmId, this.wildCampHost(realmId), o.sim.stream(o.seed ?? 2026, 'wildcamps:' + realmId), this.wildCampsOn); this.wildCamps.set(realmId, w); }
    return w;
  }
  /* where a camp could stand: looked for once, when the housing mask arrives at boot */
  private campGroundOf(): CampSite[] {
    if (!this.campGround) { const rl = this.folkData && this.folkData.roadlife; if (!this.terrain || !this.housingMask || !rl || !this.creatureOpts) return []; this.campGround = campSites(this.terrain.world, this.housingMask, rl, this.creatureOpts.data); }
    return this.campGround;
  }
  private wildCampHost(r: string): WildCampHost {
    const road = () => this.folk.get(r)?.roadlife;
    return {
      now: () => this.now, pop: () => this.populations.get(r) || null, sites: () => this.campGroundOf(),
      land: (x, y) => { const rl = road(); return rl ? rl.landOf(x, y) : 0; },
      stand: (x, y) => { const w = this.worldOf(r); return COL.canStand(w, x, y) && !COL.houseAt(w, x, y); },
      starter: (x, y) => { const g = this.folkData?.roadlife?.grid, c = g ? RL.decode(RL.codeAt(g, ...RL.cellOf(x, y))) : null; return !!c && c.starter; },
      houseAt: (x, y) => COL.houseAt(this.worldOf(r), x, y),
      anyone: (x, y, rad) => { const r2 = rad * rad; for (const a of this.actors.values()) if (a.realmId === r && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= r2) return true; return false; },
      watchers: () => { const out: { key: object; x: number; y: number; send(p: object): void }[] = []; for (const v of this.actors.values()) if (v.viewing && v.realmId === r) out.push({ key: v.known, x: v.s.x, y: v.s.y, send: p => this.sink(v, 'combat', p) }); return out; },
      hears: (x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      cleared: (x, y, id, name) => this.event(r, x, y, { k: 'camp', ph: 'cleared', camp: id, name }),
      nextNid: () => this.nextNid++, place: f => this.place(f), unplace: f => this.unplace(f),
      say: (f, say) => { const m = { nid: f.nid, act: f.act, doing: f.doing, say }; for (const v of this.actors.values()) if (v.viewing && v.realmId === r && v.known.has(f)) this.sink(v, 'folk', m); },
    };
  }
  /* ---------- rare spawns (rarespots.ts; rules src/furniture.js SF.RARES.SPOTS) ---------- */
  private rareSpotHost(): RareSpotHost {
    return {
      now: () => this.now, realms: () => [...this.populations.keys()], rules: () => this.SF, rng: () => this.rrng(),
      lyingAt: (r, x, y) => { for (const g of this.remains.values()) if (g.realmId === r && g.pile && g.pk === 'rare' && g.cont.items.length && Math.abs(g.s.x - x) < .01 && Math.abs(g.s.y - y) < .01) return g.nid; return null; },
      alive: (r, nid) => { const g = this.remains.get(nid); return !!g && g.realmId === r && g.cont.items.length > 0 && g.expires > this.now; },
      place: (r, spot, x, y, item) => {
        const g = this.addRemains(r, { name: this.SF.RARES.SPAWN.name, items: [item], x, y, sect: 0, life: this.SF.RARES.SPAWN.life, pile: true, pk: 'rare' });
        if (this.ledger) this.ledger.ground(r, { op: 'rare.spawn', category: 'loot', gold: 0, moves: {}, items: itemMoves(g.cont.items, undefined, g.id), detail: { remains: g.id, spot } });
        return g.nid;
      },
    };
  }
  /* ---------- SBX-8: Game Master live events (gmevents.ts; the rules and limits in gm/events.ts) ---------- */
  private gmHost(): GmEventsHost {
    const inMap = (r: string, x: number, y: number) => { const w = this.worldOf(r); return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < w.W && y < w.H; };
    return {
      now: () => this.now, nextNid: () => this.nextNid++,
      stand: (r, x, y) => { const p = this.populations.get(r); return !!p && inMap(r, x, y) && p.petStand(x, y); },
      standFolk: (r, x, y) => { if (!inMap(r, x, y)) return false; const w = this.worldOf(r); return COL.canStand(w, x, y) && !COL.houseAt(w, x, y); },
      spawn: (r, type, x, y, o) => { const p = this.populations.get(r); return p ? p.gmAt(type, x, y, o) : null; },
      banish: (r, c) => { const p = this.populations.get(r); if (p) p.banish(c); },
      alive: (r, c) => { const p = this.populations.get(r); return !!p && !c.dead && p.creatures.has(c); },
      place: f => this.place(f), unplace: f => this.unplace(f),
      told: (f, say) => { const m = { nid: f.nid, act: f.act, doing: f.doing, say }; for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); },
      decorChanged: r => { const list = this.gmEvents.decorOf(r); for (const v of this.actors.values()) if (v.realmId === r) this.sink(v, 'combat', { k: 'gmdecor', list }); },
    };
  }
  /* any command but walking shows a Game Master unseen (security review M3: no stealing, looting, ordering pets or carrying a standard unseen) */
  gmActs(characterId: string) { const a = this.actors.get(characterId); if (a && a.gmHidden) this.reveal(a, 'You act, and are seen.'); }
  /* what an event's decor a character entering a realm is shown (the gateway's welcome) */
  gmDecorOf(realmId: string) { return this.gmEvents.decorOf(realmId); }
  /* a Game Master's own character goes unseen, or shows itself again. Returns a refusal, or null. */
  gmHide(characterId: string, on: boolean): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Enter the world with one of your characters first.';
    if (!on) { if (!a.gmHidden) return 'You are not unseen.'; this.reveal(a, 'You show yourself.'); return null; }
    if (a.ghost) return 'A ghost cannot go unseen.';
    a.hidden = true; a.gmHidden = true; a.hiding = null; a.quiet = { left: 0, acc: 0, used: false }; a.armed = 0; a.dirty = true;
    const p = this.populations.get(a.realmId);
    if (p) for (const c of p.creatures.values()) if (c.target === a.nid && !c.pet) { c.state = 'return'; c.target = 0; c.why = 'lost its quarry'; }   // as finishHide
    this.sink(a, 'combat', { k: 'hide', ph: 'hidden', msg: 'You are unseen (Game Master). Walking keeps you unseen; attacking, casting and skills show you.' });
    return null;
  }
  /* an event chest: the items (made by gm/events.ts chestItems) lie in a pile at the point; its journal row is the realm's ground
     transaction (op gm.chest, category gm_event: a source) written with the ground row that first holds them, and it keeps the
     request id. Returns the pile's id and the row's transaction id, or a refusal. */
  gmChest(e: GmEvent, cmd: ChestCmd, x: number, y: number, gm: { accountId: string; role: string }, req: string, fp: string, reason: string): { ok: true; tx: string; chest: string; gold: number } | { ok: false; why: string; code: string } {
    if (!this.SF || !this.ledger) return { ok: false, why: 'The economy journal is not running on this server.', code: 'no_journal' };
    if (this.gmEvents.get(e.id) !== e) return { ok: false, why: 'That event has stopped.', code: 'not_found' };
    if (e.chests.length >= GM_EVENT.chestsMax) return { ok: false, why: `An event sets out at most ${GM_EVENT.chestsMax} chests.`, code: 'too_many' };
    const w = this.worldOf(e.realm); if (!(x >= 0 && y >= 0 && x < w.W && y < w.H) || !COL.canStand(w, x, y) || COL.houseAt(w, x, y)) return { ok: false, why: 'There is no room for a chest there.', code: 'no_room' };
    const items = chestItems(this.SF, cmd.items); if (typeof items === 'string') return { ok: false, why: items, code: 'refused' };
    const nm = cleanName(cmd.name, GM_EVENT.nameMax) || e.name + ' chest';
    const r = this.addRemains(e.realm, { name: nm, items, x, y, sect: 0, life: GM_EVENT.chestLife, pile: true, pk: 'gm' });
    const g = goldIn(items);
    const en = this.ledger.ground(e.realm, { op: 'gm.chest', category: 'gm_event', gold: g, moves: { [GROUND]: g }, items: itemMoves(items, undefined, r.id),
      detail: { gm: gm.accountId, role: gm.role, reason, event: e.id, eventName: e.name, remains: r.id, cmd: fp } });
    en.req = req;   // the request id (gm:<uuid>) is kept on the row: a repeat after a restart is answered from the journal
    e.chests.push(r.id); this.gmEvents.stats.chests++;
    return { ok: true, tx: en.tx, chest: r.id, gold: g };
  }
  /* the self-help journey's end: beside the nearest town shrine (from a dungeon level or another sealed pocket: the capital) */
  helpTownOf(characterId: string): { name: string; x: number; y: number } | null {
    const a = this.actors.get(characterId), t = this.terrain; if (!a || !t || !t.shrines.length) return null;
    const pocket = !!this.res && inPocket(this.res.pockets || [], Math.floor(a.s.x), Math.floor(a.s.y));
    let best = pocket ? t.shrines.find(sh => sh.id === 'abeerdoom') || null : null;
    if (!best) { let bd = Infinity; for (const sh of t.shrines) { const d = Math.hypot(sh.x + .5 - a.s.x, sh.y + .5 - a.s.y); if (d < bd) { bd = d; best = sh; } } }
    return best ? { name: TOWN_NAMES[best.id] || best.id, x: best.x + .5, y: best.y + 1.7 } : null;
  }
  /* ---------- UOR-9c: Greenhand guides (guides.ts; the gateway runs the calls, gm/guides.ts appoints) ---------- */
  /* what the guide rules need to know about a character in the world, or null */
  guideFacts(characterId: string): GuideFacts | null {
    const a = this.actors.get(characterId), h = this.helpState(characterId); if (!a || !h) return null;
    return { realmId: h.realmId, x: h.x, y: h.y, ghost: h.ghost, criminal: h.criminal, murderer: a.noto === 'murderer', sinceCombatS: h.sinceCombatS, rooted: h.rooted, heavy: h.heavy,
      upstairs: h.upstairs, pocket: !!this.res && inPocket(this.res.pockets || [], Math.floor(a.s.x), Math.floor(a.s.y)), aboard: !!a.ship, standard: this.standardBound(characterId),
      greenhand: GH.active(a.gh), guide: !!a.guide };
  }
  /* a guide never steps into a house it may not enter (the travel spells' rule) */
  guideHouseRefusal(characterId: string, x: number, y: number): string | null { const a = this.actors.get(characterId); return a ? this.houseTravelRefusal(a, x, y) : 'Not in the world.'; }
  /* a Game Master appointed the account (or took it away): its character in the world is marked (or not) for everyone in view,
     and told. The number of characters told. */
  setGuide(accountId: string, on: boolean): number {
    let n = 0;
    for (const a of this.actors.values()) {
      if (a.accountId !== accountId || !!a.guide === on) continue;
      a.guide = on; a.lastSentSelf = null; n++;
      this.guildRetag(a.characterId);
      this.sink(a, 'combat', { k: 'guide', ph: on ? 'appointed' : 'revoked', msg: on ? 'A Game Master has made you a guide. Greenhands who call for a guide will show in your Help window.' : 'You are no longer a guide.' });
    }
    return n;
  }
  helpTown(characterId: string): { town: string } | null {
    const to = this.helpTownOf(characterId); if (!to || !this.helpMove(characterId, to.x, to.y)) return null;
    return { town: to.name };
  }
  /* skills and stats learned in a fight: told to the character, saved, and the movement context follows a changed Dexterity */
  /* the keen hour (SK.POWER): every viewing character's play clock runs on; tells it when its hour begins and ends */
  keenStep(dt: number) {
    const SK = this.SF.SK, day = this.today();
    for (const a of this.actors.values()) {
      if (!a.ch || !a.viewing) continue;
      const r = SK.powerClock(this.keen.get(a.characterId), day, dt); this.keen.set(a.characterId, r.st); a.keen = r.on;
      if (r.began) this.sink(a, 'combat', { k: 'keen', on: true, t: a.nid, msg: SK.POWER_LINES.begins });
      if (r.ended) this.sink(a, 'combat', { k: 'keen', on: false, t: a.nid, msg: SK.POWER_LINES.ends });
    }
    if (this.keen.size > this.actors.size * 4 + 256) for (const [id, st] of this.keen) if (st.day !== day) this.keen.delete(id);   // yesterday's clocks
  }
  /* 8x8 gain squares (SK.MACRO): the first time in a while a gain is held back where the character stands */
  squareNote(a: Actor, key: string) { if (this.actors.get(a.characterId) === a) this.sink(a, 'combat', { k: 'square', skill: key, t: a.nid }); }
  private learned(a: Actor, list: Learned[]) {
    if (!list.length) return; a.dirty = true; let stat = false;
    if (this.watch) this.watch.note('skill_gain', a.characterId, list.length, { accountId: a.accountId, characterId: a.characterId }, { last: list[list.length - 1].skill });   // PL-03-06: gains by use (a lesson is not here)
    for (const l of list) { if (l.stat) stat = true; this.sink(a, 'gain', l.stat ? { skill: l.skill, value: l.value, stat: l.stat, statValue: a.ch[l.stat] } : { skill: l.skill, value: l.value }); }
    if (stat) { const g = a.ctx.ghost; a.ctx = Object.assign(MV.ctxFor(this.SF, a.ch), { ghost: g }); }
  }
  /* ---------- MP-05-07: taming and pets (server/src/world/pets.ts, docs/server/PETS.md) ----------
     pet { op: 'tame', nid } starts a taming attempt (4 s standing still), pet { op: 'stop' } ends it; pet { op: 'follow' | 'stay',
     nid? } and pet { op: 'attack', nid?, at } command one pet (nid) or all of them; pet { op: 'release', nid } lets one go. The owner
     hears combat { k: 'pet', ph, ... }; everyone in view sees a pet's blows and its death like a creature's. Returns a refusal. */
  get petsOn() { return !!(this.SF && this.creatureOpts && this.terrain); }
  pet(characterId: string, cmd: { op: string; nid?: number; at?: number; x?: number; y?: number; item?: string; qty?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.petsOn) return 'Pets are not online on this server.';
    if (cmd.op === 'stop') { if (this.tames.has(characterId)) this.endTame(a, null); if (this.vets.has(characterId)) this.endVet(a, null); if (this.revives.has(characterId)) this.endRevive(a, null); return null; }
    if (a.ghost) return 'You cannot do that now.';
    if (cmd.op === 'tame') return this.tameStart(a, cmd.nid as number);
    if (cmd.op === 'feed') return this.feedPet(a, cmd.nid as number);   // MP-05-07b
    if (cmd.op === 'vet') return this.vetStart(a, cmd.nid as number);
    if (cmd.op === 'lore') return this.loreUse(a, cmd.nid as number);
    if (cmd.op === 'herd') return this.herdUse(a, cmd.nid as number, cmd.x, cmd.y);
    if (cmd.op === 'release') return this.releasePet(a, cmd.nid as number);
    if (cmd.op === 'pack' || cmd.op === 'load' || cmd.op === 'unload') return this.packOp(a, cmd);   // UOR-5b
    if (cmd.op === 'ride' || cmd.op === 'dismount') return this.rideOp(a, cmd);   // UOR-5c
    if (cmd.op === 'revive') return this.reviveStart(a);   // SBX-14: call the first spirit back
    if (cmd.op === 'free') return this.freeSpirit(a);       // SBX-14: let the first spirit go
    return this.petCommand(a, cmd.op as PetOrder, cmd.nid, cmd.at);
  }
  /* the character's live pets, and its rows refreshed from them (what the position save writes) */
  livePets(a: Actor): Creature[] { const out: Creature[] = []; for (const c of this.petLive.values()) if (c.pet!.owner === a.characterId) out.push(c); return out; }
  petRows(a: Actor): PetRow[] | undefined {
    if (!a.pets) return undefined;
    for (const c of this.livePets(a)) { const r = a.pets.find(o => o.id === c.pet!.row); if (r) { r.hp = Math.max(1, Math.ceil(c.hp)); r.x = rnd2(c.s.x); r.y = rnd2(c.s.y); r.order = PO.saved(c.pet!.order); r.loyal = c.pet!.loyal; r.fedAgo = Math.max(0, Math.round(this.now - (c.pet!.fedAt ?? this.now))); if (c.pet!.pack) r.pack = c.pet!.pack; this.bondRow(c, r); } }   // UOR-5b: the pack is the live one
    return a.pets;
  }
  /* SBX-14: a live pet's bond written onto its row (seconds in the world with its owner, capped; bonded) and read back as state */
  private bondRow(c: Creature, r: PetRow) {
    const pt = c.pet!; if (c.summon) return;
    if (pt.gr) r.gr = pt.gr;   // what it has learned (SK.PET_GROW)
    if (pt.bonded) { r.bd = 1; delete r.bond; return; }
    const secs = Math.max(0, Math.round(this.now - (pt.bondAt ?? this.now))); if (secs > 0) r.bond = Math.min(secs, this.SF.SK.BOND.secs);
  }
  private bondState(r: { bond?: number; bd?: 1; gr?: Grow; hue?: string; q?: number }) { return { bondAt: this.now - (r.bond || 0), bonded: r.bd === 1, ...(r.gr ? { gr: r.gr } : {}), ...(r.hue ? { hue: r.hue } : {}), ...(r.q !== undefined ? { q: r.q } : {}) }; }   // q: its quality grade (owner 12-19)   // gr: SK.PET_GROW; hue: its rare coat (owner 12-19)
  /* owner 12-19: the rare coat of the horse a character rides ({ rh } on its payload and ride news), or nothing */
  private rideHue(a: Actor): { rh?: string } { const r = this.rideRow(a); return r && r.hue ? { rh: r.hue } : {}; }
  /* what the character's pets column holds: the live rows (petRows) and, UOR-5a, the stabled ones (pets.ts StabledRow) */
  savedPets(a: Actor): (PetRow | StabledRow)[] | undefined {
    const live = this.petRows(a); if (!live) return undefined;
    return a.stabled && a.stabled.length ? (live as (PetRow | StabledRow)[]).concat(a.stabled) : live;
  }
  private petsIn(a: Actor, raw: unknown) {
    const p = this.population(a.realmId); if (!p) return;
    const rows = cleanRows(this.SF, this.creatureOpts!.data.species, raw); a.pets = [];
    a.stabled = cleanStabled(this.SF, this.creatureOpts!.data.species, raw, rows);   // UOR-5a
    const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
    a.ch.mount = undefined;
    for (const r of rows) {
      if (r.rd && a.ghost) { delete r.rd; r.order = 'stay'; }   // UOR-5c: a ghost does not ride: the horse waits beside it
      if (r.rd) { a.pets.push(r); a.ch.mount = r.type; continue; }   // UOR-5c: in the saddle, out of the world
      if (r.gh) { a.pets.push(r); continue; }   // SBX-14: a spirit stays with its owner, out of the world
      const at = petSpot(r, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      const c = p.petAt(r.type, at.x, at.y, r.hp, { owner: a.characterId, ownerName: a.info.name, row: r.id, order: r.order, tgt: 0, ready: 0, loyal: r.loyal, fedAt: this.now - (r.fedAgo || 0), ...this.bondState(r), ...(r.pack ? { pack: r.pack } : {}) }, r.id);
      if (c) { r.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); if (r.pack) stamp(this.SF, r.pack, new Set(allItems(a.ch).map((i: any) => i.sid))); }   // UOR-5b: a pack's ids never share one with the character's
      a.pets.push(r);   // one that cannot stand anywhere near stays on the character and comes back next time
    }
  }
  private petsOut(a: Actor) {
    this.petRows(a);
    for (const c of this.livePets(a)) { this.petLive.delete(c.nid); const p = this.populations.get(c.realmId); if (p) p.banish(c); }
  }
  private tameStart(a: Actor, nid: number): string | null {
    const p = this.populations.get(a.realmId), c = p && p.byNid.get(nid); if (!p || !c || c.dead) return 'No valid target.';
    if (this.tames.has(a.characterId)) return 'You are already taming.';
    const SF = this.SF, k = c.sp.key, called = k.startsWith('sm:') || k.startsWith('fx:') || k.startsWith('mimic:') || (k.startsWith('gm:') && !(c.gm && c.hue));   // SBX-8: an event creature is never a pet, except (owner 12-19) a Game Master's rare-coated animal, the event's prize
    const why = tameRefusal(SF, { type: c.type, d: c.d, owned: !!c.pet, called, dist: Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y), los: p.los(a.s.x, a.s.y, c.s.x, c.s.y),
      skill: SF.SK.value(a.ch, 'animaltaming'), angry: c.target === a.nid && c.state !== 'idle' && c.state !== 'return', pets: followerSlots(SF, a.pets), cdLeft: (this.tameCd.get(a.characterId) ?? -1e9) - this.now });
    if (why) return why;
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.pick) this.endPick(a, null); if (this.vets.has(a.characterId)) this.endVet(a, null);   // one task at a time (game.js P.task)
    this.tameCd.set(a.characterId, this.now + PET.tameCd);
    c.held = p.now + SF.TAME.time + .5;   // game.js m.taming: it holds still for the attempt
    this.tames.set(a.characterId, { nid, realm: a.realmId, t1: this.now + SF.TAME.time, x0: a.s.x, y0: a.s.y });
    this.sink(a, 'combat', { k: 'pet', ph: 'taming', t: nid, dur: SF.TAME.time });
    return null;
  }
  private endTame(a: Actor, why: string | null) {
    const t = this.tames.get(a.characterId); this.tames.delete(a.characterId);
    const p = t && this.populations.get(t.realm), c = p && p.byNid.get(t!.nid); if (c && !c.pet) c.held = 0;
    this.sink(a, 'combat', why ? { k: 'pet', ph: 'stop', msg: why } : { k: 'pet', ph: 'stop' });
  }
  private tameStep(a: Actor) {
    const t = this.tames.get(a.characterId)!; if (a.ghost || !a.ch || a.realmId !== t.realm) return this.endTame(a, null);
    if (Math.hypot(a.s.x - t.x0, a.s.y - t.y0) > PET.still) return this.endTame(a, 'You stop taming.');
    if (this.now < t.t1) return;
    const SF = this.SF, p = this.populations.get(t.realm), c = p && p.byNid.get(t.nid);
    if (!p || !c || c.dead || c.pet) return this.endTame(a, 'The creature is gone.');
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > SF.TAME.range + .5) return this.endTame(a, 'You are too far away to continue taming.');
    if (c.target === a.nid && c.state !== 'idle' && c.state !== 'return') return this.endTame(a, 'The animal is too angry to continue taming.');
    { const full = SF.SK.slotRefusal(followerSlots(SF, a.pets), c.type); if (full) return this.endTame(a, full); }   // SBX-14: control slots
    this.tames.delete(a.characterId); c.held = 0;
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], [lo, hi] = SF.SK.tameWindow(tameMin(SF, c.type) ?? 0);
        const r = SF.SK.check(ch, 'animaltaming', lo, hi, { rng: this.rng, now: this.now, target: 'tame', locks: ch.statLocks }); note(SF, ch, before, 'animaltaming', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; return null;
      });
      if (why) return this.endTame(a, why);
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (!ok) {   // TASKS.tame: by its bite chance the beast turns on you
      const bit = this.crng() < (BITE[c.type] || 0); if (bit) { c.state = 'stalk'; c.target = a.nid; c.why = 'angered by a tamer'; }
      this.sink(a, 'combat', { k: 'pet', ph: 'failed', t: c.nid, angry: bit || undefined }); return;
    }
    const row: PetRow = { id: c.id, type: c.type, hp: Math.ceil(c.hp), order: 'follow', x: rnd2(c.s.x), y: rnd2(c.s.y), loyal: SF.SK.LOYALTY.max, fedAgo: 0, ...(c.hue ? { hue: c.hue } : {}), ...(c.q !== undefined ? { q: c.q } : {}) };   // owner 12-19: its rare coat and its quality grade go on the row
    p.adopt(c, { owner: a.characterId, ownerName: a.info.name, row: c.id, order: 'follow', tgt: 0, ready: 0, loyal: row.loyal, fedAt: this.now, bondAt: this.now, bonded: false, ...(c.hue ? { hue: c.hue } : {}), ...(c.q !== undefined ? { q: c.q } : {}) });
    { const mx = SF.SK.petMaxHp(c.d, c.q, undefined); if (mx !== c.max) { c.hp = Math.max(1, Math.min(mx, Math.round(c.hp * mx / Math.max(1, c.max)))); c.max = mx; } }   // owner 12-19: a tame animal's health is its grade's (SK.PET_QUALITY)
    (a.pets || (a.pets = [])).push(row); this.petLive.set(c.nid, c); a.dirty = true; this.stats.tamed++;
    this.questHappened(a, { type: 'tame', mon: c.type });   // Stage 5 (game.js tame): A Gentle Hand
    this.sink(a, 'combat', { k: 'pet', ph: 'tamed', t: c.nid, type: c.type, ...(c.hue ? { hue: c.hue } : {}) });
  }
  private petCommand(a: Actor, op: PetOrder, nid: number | undefined, at: number | undefined): string | null {
    const mine = this.livePets(a).filter(c => !(c.summon && c.summon.wild)); if (!mine.length) return 'You have no pets here.';   // MP-05-06b: a wild summon hears nobody
    const list = nid === undefined ? mine : mine.filter(c => c.nid === nid); if (!list.length) return 'That is not your pet.';
    let tgt = 0;
    if (op === 'attack') {
      /* a creature, or (the PvP law, part 3c) another character or someone else's pet: the pets' attack is yours under the law */
      const t = at === undefined ? null : this.creatureOf(a, at), v = t || at === undefined ? null : this.characterOf(a, at), fp = t || v || at === undefined ? null : this.foreignPet(a, at);
      if (!t && !v && !fp) return 'Select a creature or someone for your pets to attack.';
      const no = v ? GH.harmRefusal(GH.active(a.gh), GH.active(v.gh)) : fp ? this.petShield(a, fp.c) : null; if (no) return no;
      const at2 = t ? t.c.s : v ? v.s : fp!.c.s;
      if (Math.hypot(at2.x - a.s.x, at2.y - a.s.y) > PET.attackRange) return t || fp ? 'That creature is too far away.' : 'They are too far away.';
      tgt = at!;
    }
    const SF = this.SF, p = this.populations.get(a.realmId)!, taming = SF.SK.value(a.ch, 'animaltaming'), lore = SF.SK.value(a.ch, 'animallore');
    for (const c of list) {   // petCommand: a pet that cannot see you does not hear you; a harder one obeys by the control chance
      if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > PET.cmdRange || !p.los(a.s.x, a.s.y, c.s.x, c.s.y)) { this.sink(a, 'combat', { k: 'pet', ph: 'unseen', t: c.nid }); continue; }
      if (!c.summon && this.crng() > SF.SK.controlChance(taming, lore, tameMin(SF, c.type) ?? 0, c.pet!.loyal)) { this.sink(a, 'combat', { k: 'pet', ph: 'balked', t: c.nid }); continue; }   // a summon obeys at once
      c.pet!.order = op; c.pet!.tgt = tgt; c.pet!.look = 0;   // controls C14: guard looks at once; halt drops the target (tgt 0)
      this.sink(a, 'combat', { k: 'pet', ph: 'order', t: c.nid, order: op, at: tgt || undefined });
    }
    a.dirty = true; return null;
  }
  private releasePet(a: Actor, nid: number): string | null {
    const c = this.livePets(a).find(o => o.nid === nid); if (!c) return 'That is not your pet.';
    this.dropPet(a, c); this.sink(a, 'combat', { k: 'pet', ph: 'released', t: nid, type: c.type }); return null;
  }
  /* ---------- UOR-5b: pack animals (pets.ts isPackBeast / cleanPack, src/packbeasts.js, docs/design/STABLES.md) ----------
     pet { op: 'pack', nid } shows one of your pack animals' packs; pet { op: 'load' | 'unload', nid, item, qty? } moves a stack from
     your backpack into it or back, within SK.PACK_REACH (SF.transfer, its weight cap SK.packKg; SK.packLoadRefusal: no coin, no
     starter things, at most SK.PACK_STACKS stacks). The pack lives on the pet (PetState.pack) and is saved in the pet rows, which
     go with the character's items (gateway progressOf): a move is one write. The owner hears combat { k: 'pet', ph: 'pack', t,
     type, items, kg, cap }. */
  private packView(c: Creature) {
    const SF = this.SF, items = c.pet!.pack || [];
    return { k: 'pet', ph: 'pack', t: c.nid, type: c.type, items: items.map((it: any) => shownItem(SF, it)), kg: Math.round(SF.containerKg({ items }) * 100) / 100, cap: SF.SK.packKg(c.type) };
  }
  /* ---------- UOR-5c: mounts (docs/design/MOUNTS.md; the rules are src/skills.js SK.RIDE, the offline game's src/mounts.js) ----------
     pet { op: 'ride', nid } mounts one of your horses within SK.RIDE.reach: it leaves the world and its row stays in the
     character's pets column with rd: 1 (still a follower, written with the character, no migration); a.ch.mount holds its kind,
     which shared/movement.js ctxFor reads for the rider's pace and combat.ts for the lance's charge. pet { op: 'dismount' } puts
     it back beside you, following; a heavy blow (SK.rideThrown) or your death puts it back told to stay. Everyone in view hears
     combat { k: 'ride', t: nid, rd } (rd: the kind ridden, '' on foot); the rider also gets msg and why. */
  rideRow(a: Actor): PetRow | undefined { return a.pets ? a.pets.find(r => r.rd === 1) : undefined; }
  private rideOp(a: Actor, cmd: { op: string; nid?: number }): string | null {
    const SF = this.SF, RL = SF.SK.RIDE_LINES, sp = this.creatureOpts!.data.species;
    if (!a.pets) return 'Pets are not online on this server.';
    if (cmd.op === 'dismount') { if (!this.rideRow(a)) return 'You are not riding.'; this.rideDown(a, RL.down, 'down'); return null; }
    if (this.stdCarrier(a)) return BN.LINES.carryOnly;   // QA-020 (BW-06 §7.2): a standard bearer never rides a beast
    const c = typeof cmd.nid === 'number' ? this.petLive.get(cmd.nid) : undefined, mine = !!c && c.pet!.owner === a.characterId && !c.summon;
    const why = SF.SK.rideRefusal({ ghost: a.ghost, mounted: !!this.rideRow(a), pet: mine, type: c && c.type, dead: !!c && (c.dead || c.hp <= 0), ship: !!a.ship,
      far: mine && (c!.realmId !== a.realmId || Math.hypot(c!.s.x - a.s.x, c!.s.y - a.s.y) > SF.SK.RIDE.reach + .05) });
    if (why) return why;
    this.petRows(a); const row = a.pets.find(r => r.id === c!.pet!.row); if (!row) return 'You cannot ride that.';
    if (this.tames.has(a.characterId)) this.endTame(a, null);
    row.rd = 1; this.petLive.delete(c!.nid); const cp = this.populations.get(c!.realmId); if (cp) cp.banish(c!);
    this.stats.mountsRidden++;
    this.rideSet(a, row.type, RL.up((sp[row.type] && sp[row.type].n) || row.type), 'up');
    this.questHappened(a, { type: 'ride', op: 'up' });   // batch 6: Saddle Up
    return null;
  }
  /* the horse steps back into the world beside its rider: following after a dismount, told to stay after a fall or a death */
  private rideDown(a: Actor, msg: string, why: 'down' | 'thrown' | 'died') {
    const row = this.rideRow(a); if (!row) { if (a.ch && a.ch.mount) this.rideSet(a, null, msg, why); return; }
    delete row.rd; row.order = why === 'down' ? 'follow' : 'stay';
    const p = this.populations.get(a.realmId), taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
    if (p) {
      const at = petSpot({ ...row, x: -1, y: -1 }, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      const c = p.petAt(row.type, at.x, at.y, row.hp, { owner: a.characterId, ownerName: a.info.name, row: row.id, order: row.order, tgt: 0, ready: 0, loyal: row.loyal, fedAt: this.now - (row.fedAgo || 0), ...this.bondState(row) }, row.id);
      if (c) { row.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); row.x = rnd2(c.s.x); row.y = rnd2(c.s.y); }   // one that cannot stand anywhere near stays on the character and comes back next time (petsIn)
    }
    if (why === 'thrown') this.stats.ridersThrown++;
    this.rideSet(a, null, msg, why);
  }
  private rideSet(a: Actor, type: string | null, msg: string, why: string) {
    a.ch.mount = type || undefined;
    const g = a.ctx.ghost; a.ctx = Object.assign(MV.ctxFor(this.SF, a.ch), { ghost: g }); a.dirty = true; a.changed = true;
    const rh = type ? this.rideHue(a) : {};   // owner 12-19: a rare coat
    this.event(a.realmId, a.s.x, a.s.y, { k: 'ride', t: a.nid, rd: type || '', ...rh });
    this.sink(a, 'combat', { k: 'ride', t: a.nid, rd: type || '', ...rh, msg, why, own: 1 });
  }
  private packOp(a: Actor, cmd: { op: string; nid?: number; item?: string; qty?: number }): string | null {
    const SF = this.SF, c = this.nearPet(a, cmd.nid as number);
    if (!c || !isPackBeast(SF, c.type) || c.summon) return 'Tap one of your pack animals first.';
    if (c.realmId !== a.realmId || Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > SF.SK.PACK_REACH + CARE.reachLag) return 'Move within ' + SF.SK.PACK_REACH + ' m.';
    const pack = c.pet!.pack || (c.pet!.pack = []);
    if (cmd.op !== 'pack') {
      const from = cmd.op === 'load' ? a.ch.pack : { items: pack }, to = cmd.op === 'load' ? { items: pack } : a.ch.pack;
      const it = findSid(from.items, String(cmd.item)); if (!it) return 'That item is gone.';
      if (cmd.op === 'load') { const no = SF.SK.packLoadRefusal(it, pack); if (no) return no; }
      const r = SF.transfer(from, to, it.uid, cmd.qty, { cap: cmd.op === 'load' ? packCap(SF, c.type) : SF.EQ.capFor(a.ch) });
      if (!r.ok) { const why = String(r.reason || 'that cannot be moved'); return why.charAt(0).toUpperCase() + why.slice(1).replace('to carry', cmd.op === 'load' ? 'for it to carry' : 'to carry') + '.'; }
      const seen = new Set<string>(allItems(a.ch).map((i: any) => i.sid).filter((x: any) => typeof x === 'string'));
      stamp(SF, pack.filter((i: any) => typeof i.sid !== 'string' || seen.has(i.sid)), new Set([...seen, ...pack.map((i: any) => i.sid).filter((x: any) => typeof x === 'string')]));   // a split-off part gets its own id
      this.stats.packMoves++; this.inventoryChanged(a, true);   // the pet rows (and the pack) go with the items
    }
    this.sink(a, 'combat', this.packView(c));
    return null;
  }
  /* its pack falls where it stands: a pile anyone may take (full loot), written with the owner's items and pet rows (rule 7) */
  private packDrop(a: Actor | undefined, c: Creature) {
    const pt = c.pet; if (!pt || !pt.pack || !pt.pack.length) return;
    const items = pt.pack; pt.pack = [];
    const r = this.addRemains(c.realmId, { name: ((c.d && c.d.n) || 'pack animal') + '’s pack', items, x: c.s.x, y: c.s.y, sect: c.s.sect ?? 0, life: ITEMS.pileLife, pile: true, pk: 'pack' });
    this.stats.packsDropped++;
    if (!a) return;
    this.inTransit(a.characterId, r.cont.items);
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'packdrop', req: null, moves: {}, items: itemMoves(r.cont.items, a.characterId, r.id), detail: { pile: r.id, pet: pt.row, type: c.type } });
    if (a.pets) { const row = a.pets.find(o => o.id === pt.row); if (row) row.pack = []; }
    this.inventoryChanged(a, true, false, true);
  }
  private dropPet(a: Actor | undefined, c: Creature) {
    this.packDrop(a, c);   // UOR-5b: a pack animal that dies or is let go leaves its pack where it stood
    this.petLive.delete(c.nid); this.conjured.delete(c); c.dead = true; const p = this.populations.get(c.realmId); if (p) p.banish(c);
    if (a && a.pets && !c.summon) { a.pets = a.pets.filter(r => r.id !== c.pet!.row); a.dirty = true; }   // a summon was never saved
  }
  /* ---------- SBX-14: bonded pets (src/skills.js SK.BOND, docs/server/PETS.md) ----------
     A bonded pet that dies leaves the world but keeps its row with gh: 1 (its spirit: still a follower, filling its slots, written
     with the character). pet { op: 'revive' } calls the first spirit back: a bandage, 80 real Veterinary and 80 real Animal Lore,
     SK.BOND.time seconds standing still, then Veterinary and Animal Lore checked (0-120) and SK.vetChance; it comes back beside its
     owner with SK.BOND.hp of its health. pet { op: 'free' } lets the first spirit go. The owner hears combat { k: 'pet', ph: 'died',
     ghost: true } | 'reviving' | 'revived' | 'freed'. */
  private ghostPet(a: Actor, c: Creature) {
    this.petRows(a); const row = a.pets!.find(r => r.id === c.pet!.row)!;
    this.packDrop(a, c);   // UOR-5b: its pack is anyone's, as for any pet that dies
    this.petLive.delete(c.nid); c.dead = true; const p = this.populations.get(c.realmId); if (p) p.banish(c);
    row.gh = 1; row.hp = 1; row.order = 'follow'; row.x = -1; row.y = -1; delete row.rd; a.dirty = true; this.stats.petsGhosted++;
    if (this.revives.size) for (const [id, v] of this.revives) if (v.row === row.id) this.revives.delete(id);
    this.sink(a, 'combat', { k: 'pet', ph: 'died', t: c.nid, type: c.type, ghost: true, msg: this.SF.SK.BOND_LINES.ghost('your ' + c.d.n.toLowerCase()) });
  }
  private reviveStart(a: Actor): string | null {
    const SF = this.SF, L = SF.SK.BOND_LINES, row = a.pets && a.pets.find(r => r.gh === 1); if (!row) return L.none;
    if (this.revives.has(a.characterId)) return 'You are already calling a spirit back.';
    const why = SF.SK.reviveRefusal(SF.SK.base(a.ch, 'veterinary'), SF.SK.base(a.ch, 'animallore'), SF.count(a.ch.pack, 'bandage')); if (why) return why;
    if (this.tames.has(a.characterId)) this.endTame(a, null); if (this.vets.has(a.characterId)) this.endVet(a, null);
    this.revives.set(a.characterId, { row: row.id, realm: a.realmId, t1: this.now + SF.SK.BOND.time, x0: a.s.x, y0: a.s.y });
    this.sink(a, 'combat', { k: 'pet', ph: 'reviving', type: row.type, dur: SF.SK.BOND.time });
    return null;
  }
  private endRevive(a: Actor, why: string | null) { this.revives.delete(a.characterId); this.sink(a, 'combat', why ? { k: 'pet', ph: 'revived', ok: false, msg: why } : { k: 'pet', ph: 'revived', ok: false }); }
  private reviveStep(a: Actor) {
    const v = this.revives.get(a.characterId)!; if (a.ghost || !a.ch || a.realmId !== v.realm) return this.endRevive(a, null);
    if (Math.hypot(a.s.x - v.x0, a.s.y - v.y0) > PET.still) return this.endRevive(a, 'You stop calling the spirit.');
    if (this.now < v.t1) return;
    this.revives.delete(a.characterId);
    const SF = this.SF, L = SF.SK.BOND_LINES, row = a.pets && a.pets.find(r => r.id === v.row && r.gh === 1), p = this.populations.get(a.realmId), sp = this.creatureOpts!.data.species;
    if (!row || !p || !sp[row.type]) return this.endRevive(a, L.none);
    const band = a.ch.pack.items.find((i: any) => i && i.id === 'bandage'); if (!band) return this.endRevive(a, 'You have no bandage left.');
    /* QA-019 (#492): where it will stand is found before the bandage and the rolls are spent, so a spirit that has no room beside
       its owner costs nothing and stays a spirit (offline it always finds a spot: game.js TASKS.revive) */
    const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
    const at = petSpot({ ...row, x: -1, y: -1 }, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
    if (!p.petStand(at.x, at.y)) return this.endRevive(a, 'There is no room here for your pet.');
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        this.moved = []; this.useUp(a, band);
        let pass = true;
        for (const k of ['veterinary', 'animallore']) { const r = SF.SK.check(ch, k, 0, 120, { rng: this.rng, now: this.now, target: 'revive', locks: ch.statLocks }); note(SF, ch, before, k, r.learn, learned); if (!r.success) pass = false; }
        if (learned.length) this.learned(a, learned);
        ok = pass && this.crng() < SF.SK.vetChance(SF.SK.value(ch, 'veterinary'));
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'pet.vet', moves: {}, items: this.moved, detail: { pet: row.id, revive: ok } });
        this.moved = []; this.inventoryChanged(a, true);
        return null;
      });
      if (why) return this.endRevive(a, why);
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (!ok) { this.sink(a, 'combat', { k: 'pet', ph: 'revived', ok: false, msg: L.fail }); return; }
    const hp = Math.max(1, Math.round(sp[row.type].hp * SF.SK.BOND.hp));
    const c = p.petAt(row.type, at.x, at.y, hp, { owner: a.characterId, ownerName: a.info.name, row: row.id, order: 'follow', tgt: 0, ready: 0, loyal: row.loyal, fedAt: this.now - (row.fedAgo || 0), bondAt: this.now, bonded: true, ...(row.gr ? { gr: row.gr } : {}), ...(row.hue ? { hue: row.hue } : {}), ...(isPackBeast(SF, row.type) ? { pack: [] } : {}) }, row.id);
    if (!c) return this.endRevive(a, 'There is no room here for your pet.');
    delete row.gh; row.hp = hp; row.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); row.x = rnd2(c.s.x); row.y = rnd2(c.s.y); if (row.pack) row.pack = [];
    a.dirty = true; this.stats.petsRevived++;
    this.sink(a, 'combat', { k: 'pet', ph: 'revived', ok: true, t: c.nid, type: row.type, msg: L.back('your ' + sp[row.type].n.toLowerCase()) });
  }
  private freeSpirit(a: Actor): string | null {
    const SF = this.SF, L = SF.SK.BOND_LINES, row = a.pets && a.pets.find(r => r.gh === 1); if (!row) return L.none;
    if (this.revives.has(a.characterId)) this.endRevive(a, null);
    a.pets = a.pets!.filter(r => r !== row); a.dirty = true;
    const sp = this.creatureOpts!.data.species, n = 'your ' + ((sp[row.type] && sp[row.type].n) || row.type).toLowerCase();
    this.sink(a, 'combat', { k: 'pet', ph: 'freed', type: row.type, msg: L.freed(n) });
    return null;
  }
  /* ---------- MP-05-07b: feeding and loyalty, Veterinary, Animal Lore, Herding (server/src/world/pets.ts CARE) ----------
     pet { op: 'feed', nid } feeds a pet of yours; pet { op: 'vet', nid } bandages one (3 s; pet { op: 'stop' } ends it); pet {
     op: 'lore', nid } studies any creature; pet { op: 'herd', nid, x, y } sends a wild animal to a spot. The owner hears combat
     { k: 'pet', ph: 'fed' | 'treating' | 'treated' | 'lore' | 'herd' | 'mood' | 'wild', ... }. */
  private careCdOf(a: Actor) { let c = this.careCd.get(a.characterId); if (!c) { c = { lore: -1e9, herd: -1e9 }; this.careCd.set(a.characterId, c); } return c; }
  private nearPet(a: Actor, nid: number) { const c = this.livePets(a).find(o => o.nid === nid); return c && !c.dead ? c : null; }
  private skillLook(a: Actor, keys: [string, number, number][], target: string, chain = false): boolean[] | string {   // the checks of one use, learned as offline (skillCheck); chain: each only after the one before succeeded (MP-05-08c: Musicianship first)
    const SF = this.SF, ch = a.ch, out: boolean[] = [];
    const why = this.command(a.characterId, () => {
      const before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
      for (const [k, lo, hi] of keys) { if (chain && out.length && !out[out.length - 1]) { out.push(false); continue; } const r = SF.SK.check(ch, k, lo, hi, { rng: this.rng, now: this.now, target, locks: ch.statLocks }); note(SF, ch, before, k, r.learn, learned); out.push(!!r.success); }
      if (learned.length) this.learned(a, learned);
      return null;
    });
    return why || out;
  }
  /* feedPet: one piece of the food its kind eats, from the pack; loyalty back to the top */
  private feedPet(a: Actor, nid: number): string | null {
    const c = this.nearPet(a, nid); if (!c) return 'That is not your pet.';
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > CARE.feedRange + CARE.reachLag) return 'Move closer to feed it.';
    const SF = this.SF, f = petFood(SF, c.type, a.ch.pack.items), nm = 'Your ' + c.d.n.toLowerCase();
    if (!f.diet) return nm + ' will not eat.';
    if (!f.item) return `${nm} ${HUNGRY_FOR[f.diet]}.`;
    const food = f.item.id;
    const why = this.command(a.characterId, () => {
      this.moved = []; this.useUp(a, f.item);
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'pet.feed', moves: {}, items: this.moved, detail: { pet: c.id } });   // what it ate leaves the economy
      this.moved = []; this.inventoryChanged(a, true);
      return null;
    });
    if (why) return why;
    c.pet!.loyal = SF.SK.LOYALTY.max; c.pet!.fedAt = this.now; a.dirty = true; this.stats.petsFed++;
    this.sink(a, 'combat', { k: 'pet', ph: 'fed', t: c.nid, food, loyal: c.pet!.loyal });
    const pt = c.pet!; if (!c.summon && SF.SK.bondReady(this.now - (pt.bondAt ?? this.now), !!pt.bonded)) {   // SBX-14: the meal that seals the bond
      pt.bonded = true; const row = a.pets && a.pets.find(r => r.id === pt.row); if (row) { row.bd = 1; delete row.bond; }
      this.stats.petsBonded++; this.sink(a, 'combat', { k: 'pet', ph: 'bonded', t: c.nid, type: c.type, msg: SF.SK.BOND_LINES.bonded('your ' + c.d.n.toLowerCase()) });
    }
    return null;
  }
  /* vetStart: a bandage on a hurt or poisoned pet of yours, 3 s. The bandage is used when the treatment lands. */
  private vetStart(a: Actor, nid: number): string | null {
    const c = this.nearPet(a, nid); if (!c) return 'That is not your pet.';
    if (this.vets.has(a.characterId)) return 'You are already treating a pet.';
    const SF = this.SF;
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > SF.VET.range + .3 + CARE.reachLag) return `Move within ${SF.VET.range} m of your pet.`;
    if (!SF.count(a.ch.pack, 'bandage')) return 'You need a bandage.';
    const cure = !!c.poison; if (!cure && c.hp >= c.max) return 'That pet is not hurt.';
    if (this.tames.has(a.characterId)) this.endTame(a, null);
    this.vets.set(a.characterId, { nid, realm: a.realmId, t1: this.now + SF.VET.time, cure });
    this.sink(a, 'combat', { k: 'pet', ph: 'treating', t: nid, dur: SF.VET.time, cure: cure || undefined });
    return null;
  }
  private endVet(a: Actor, why: string | null) { this.vets.delete(a.characterId); this.sink(a, 'combat', why ? { k: 'pet', ph: 'treated', msg: why } : { k: 'pet', ph: 'treated' }); }
  /* TASKS.vet: still a living pet of yours, still close; Veterinary and Animal Lore checked; cure (60 / 60 real) or heal */
  private vetStep(a: Actor) {
    const v = this.vets.get(a.characterId)!; if (a.ghost || !a.ch || a.realmId !== v.realm) return this.endVet(a, null);
    if (this.now < v.t1) return;
    this.vets.delete(a.characterId);
    const SF = this.SF, c = this.nearPet(a, v.nid), done = (msg: string, x: object = {}) => this.sink(a, 'combat', Object.assign({ k: 'pet', ph: 'treated', t: v.nid, msg }, x));
    if (!c || !(c.hp > 0)) return done('Your patient is beyond help.');
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > SF.VET.range + .3 + CARE.reachLag) return done('You did not stay close enough to your patient.');
    const band = a.ch.pack.items.find((i: any) => i && i.id === 'bandage'); if (!band) return done('You have no bandage left.');
    const name = 'your ' + c.d.n.toLowerCase();
    let res: { kind: 'cure' | 'curefail' | 'unskilled' | 'fail' | 'heal'; amt?: number } = { kind: 'fail' };
    try {
      const why = this.command(a.characterId, () => {
        const ch = a.ch, vet = SF.SK.value(ch, 'veterinary'), lore = SF.SK.value(ch, 'animallore'), before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        this.moved = []; this.useUp(a, band);
        for (const k of ['veterinary', 'animallore']) { const r = SF.SK.check(ch, k, 0, 120, { rng: this.rng, now: this.now, target: 'vet', locks: ch.statLocks }); note(SF, ch, before, k, r.learn, learned); }
        if (learned.length) this.learned(a, learned);
        if (v.cure && c.poison) { const chn = SF.SK.vetCureChance(SF.SK.base(ch, 'veterinary'), SF.SK.base(ch, 'animallore')); res = !chn ? { kind: 'unskilled' } : this.crng() < chn ? { kind: 'cure' } : { kind: 'curefail' }; }
        else if (this.crng() >= SF.SK.vetChance(vet)) res = { kind: 'fail' };
        else { const [lo, hi] = SF.SK.vetRange(vet, lore); res = { kind: 'heal', amt: lo + Math.floor(this.crng() * (hi - lo + 1)) }; }
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'pet.vet', moves: {}, items: this.moved, detail: { pet: c.id } });
        this.moved = []; this.inventoryChanged(a, true);
        return null;
      });
      if (why) return done(why);
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    this.stats.vetTreated++;
    if (res.kind === 'unskilled') return done('Curing a pet needs 60 Veterinary and 60 Animal Lore.');
    if (res.kind === 'curefail') return done('You fail to cure the poison.');
    if (res.kind === 'cure') { c.poison = undefined; this.event(c.realmId, c.s.x, c.s.y, { k: 'cured', a: a.nid, t: c.nid }); return done(`You cure ${name}.`, { cured: true }); }
    if (res.kind === 'fail') return done('You fail to stop the bleeding.');
    const b = c.hp; c.hp = Math.min(c.max, c.hp + (res.amt || 0)); const amt = Math.round(c.hp - b);
    this.event(c.realmId, c.s.x, c.s.y, { k: 'heal', a: a.nid, t: c.nid, amt, hp: Math.ceil(c.hp) });
    return done(`You treat ${name} for ${amt}.`, { amt });
  }
  /* loreUse: any creature within 8 m, once a second; Animal Lore 0-110 */
  private loreUse(a: Actor, nid: number): string | null {
    const p = this.populations.get(a.realmId), c = p && p.byNid.get(nid); if (!p || !c || c.dead) return 'No valid target.';
    const cd = this.careCdOf(a); if (cd.lore > this.now) return 'Animal Lore is not ready.';
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > CARE.loreRange + CARE.reachLag) return `Move within ${CARE.loreRange} m.`;
    cd.lore = this.now + CARE.loreCd; this.stats.lores++;
    const r = this.skillLook(a, [['animallore', 0, 110]], 'lore'); if (typeof r === 'string') return r;
    if (!r[0]) { this.sink(a, 'combat', { k: 'pet', ph: 'lore', t: nid, ok: false }); return null; }
    const pt = c.pet, mine = !!pt && pt.owner === a.characterId;
    const name = pt ? (mine ? 'your ' : (pt.ownerName || 'someone') + "'s ") + c.d.n.toLowerCase() : c.d.n;
    this.sink(a, 'combat', Object.assign({ k: 'pet', ph: 'lore', t: nid, ok: true, type: c.type, name }, loreReport(this.SF, c.type, c.d, c.hp, c.max, this.SF.SK.value(a.ch, 'animallore'), pt ? pt.loyal : null, pt && !c.summon ? pt : undefined, c.summon ? undefined : c.q)));
    return null;
  }
  /* herdPick / herdUse: a crook, a wild animal within 8 m, a spot within 12 m of you; Herding on its window */
  private herdUse(a: Actor, nid: number, x: number | undefined, y: number | undefined): string | null {
    const SF = this.SF, H = SF.SK.HERD;
    if (!hasCrook(a.ch)) return "You need a shepherd's crook (Carpentry makes them).";
    const p = this.populations.get(a.realmId), c = p && p.byNid.get(nid); if (!p || !c || c.dead) return 'No valid target.';
    if (c.pet || c.d.cls !== 'animal') return 'You can only herd animals.';
    if (Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > H.range + CARE.reachLag) return `Move within ${H.range} m.`;
    if (x === undefined || y === undefined) return 'Choose where the animal should go.';
    if (Math.hypot(x - a.s.x, y - a.s.y) > H.dest + CARE.reachLag) return 'That is too far away.';
    const cd = this.careCdOf(a); if (cd.herd > this.now) return 'Herding is not ready.';
    cd.herd = this.now + CARE.herdCd;
    if (a.hidden) this.reveal(a, REVEAL.skill);   // MP-05-08a: game.js herdUse, useAbilityReveal
    const [lo, hi] = SF.SK.herdWindow(herdDiff(SF, c.type, c.d)), r = this.skillLook(a, [['herding', lo, hi]], 'herd'); if (typeof r === 'string') return r;
    if (!r[0]) { this.sink(a, 'combat', { k: 'pet', ph: 'herd', t: nid, ok: false }); return null; }
    p.herd(c, x, y, H.walk); this.stats.herded++;
    this.sink(a, 'combat', { k: 'pet', ph: 'herd', t: nid, ok: true, type: c.type, x: rnd2(x), y: rnd2(y) });
    return null;
  }
  /* petLoyaltyTick, once a second: a tamed pet of a character in the world loses a step per 10 minutes since its last meal; at 3
     its owner hears it is hungry, at 0 it goes wild (summons and pets nobody keeps are left alone) */
  private loyaltyStep() {
    const SF = this.SF;
    for (const c of [...this.petLive.values()]) {
      const pt = c.pet!, a = this.actors.get(pt.owner); if (!a || !a.pets || !a.pets.some(r => r.id === pt.row)) continue;
      if (pt.fedAt === undefined) pt.fedAt = this.now;
      const l = loyaltyAt(SF, pt.loyal, pt.fedAt, this.now); if (l >= pt.loyal) continue;
      pt.loyal = l; a.dirty = true;
      this.sink(a, 'combat', { k: 'pet', ph: 'mood', t: c.nid, loyal: l, hungry: l === CARE.hungry || undefined });
      if (l > 0) continue;
      const p = this.populations.get(c.realmId), nid = c.nid, type = c.type;
      this.packDrop(a, c); this.petLive.delete(nid); a.pets = a.pets.filter(r => r.id !== pt.row); this.stats.petsWild++;   // UOR-5b: it sheds its pack
      if (!p || !p.unadopt(c)) c.dead = true;
      this.sink(a, 'combat', { k: 'pet', ph: 'wild', t: nid, type });
    }
  }
  /* a creature's blow at a pet (game.js strikeOne on a pet): the species against the species; a pet at 0 is gone (killMon: no remains) */
  private creatureHitsPet(c: Creature, pc: Creature, dmg?: number[]) {
    if (pc.dead) return; const p = this.populations.get(pc.realmId); if (!p) return;
    const grow = this.petGrowFoe(pc, c); if (grow) this.petGrow(pc, 'd');   // SK.PET_GROW: a worthy foe's swing teaches defence
    const r = beastBlow(this.SF, dmg ? Object.assign({}, this.dv(c), { dmg }) : this.dv(c), this.dv(pc), this.crng, { acc: monAcc(this.SF, c.mg, p.now), mul: monRawMul(this.SF, c.mg, p.now), ar: wardOf(pc.mg, p.now) }), hpAfter = Math.max(0, Math.ceil(pc.hp - r.dmg));
    this.event(pc.realmId, pc.s.x, pc.s.y, { k: r.hit ? 'hit' : 'miss', a: c.nid, t: pc.nid, dmg: r.dmg, hp: hpAfter, max: pc.max });
    if (!r.hit || r.dmg <= 0) return;
    if (hpAfter <= 0) this.event(pc.realmId, pc.s.x, pc.s.y, { k: 'death', t: pc.nid, by: c.nid, name: pc.d.n });
    this.petHurt(pc, r.dmg, c as unknown as PlayerView);
    const bl = c.d.bleed; if (bl && !pc.dead && this.crng() < bl[1]) { this.SF.PROC.addBleed(pc, c.nid, bl[0], bl[2] || 6, p.now); this.bleeding.add(pc); }   // game.js applyBlow: the flayers' wound, on a pet too
    if (grow && pc.hp > 0 && !pc.dead) this.petGrow(pc, 'h');   // and one that lands and leaves it standing, toughness
  }
  /* ---------- the PvP law, part 3c: pets and summons against characters, characters against pets (docs/design/PVP_LAW.md) ----------
     Every harm that reaches a pet comes here (Population.hurt hands it over; a wild creature's blow too): whoever answers for it (a
     character, or the owner of the pet or summon that struck) attacks the pet's owner under the law, as offline (src/law.js lawSide)
     and as the aggressor rule reads ("whoever attacks you, or your pet"): a crime against an innocent's pet, a right for its owner to
     fight back. Killing a pet is never a murder. A pet at 0 is gone without remains (game.js killMon on a pet). The callers emit the
     blow and the death; this returns false so their remains and kill credit, which are for wild creatures, never follow. */
  private petHurt(pc: Creature, dmg: number, from: PlayerView | null): boolean {
    const p = this.populations.get(pc.realmId); if (pc.dead || !p) return false;
    const by = this.blameOf(from), o = this.actors.get(pc.pet!.owner);
    if (by && o && by !== o && o.realmId === by.realmId) {
      if (this.petShield(by, pc)) return false;   // a Greenhand's pet is never harmed by another, nor another's by a Greenhand
      const fp = from && (from as unknown as Creature).kind === 'creature' ? from as unknown as Creature : undefined;
      this.lawAggress(by, o, { pet: pc, by: fp && fp.pet ? fp : undefined }); by.lastCombat = this.now;
    }
    pc.lastHurt = p.now;
    if (dmg > 0) pc.hp -= dmg;
    if (pc.hp <= 0) {
      pc.hp = 0; this.stats.petsDied++;
      if (o && o.pets && pc.pet!.bonded && !pc.summon && o.pets.some(r => r.id === pc.pet!.row)) { this.ghostPet(o, pc); return false; }   // SBX-14: a bonded pet's spirit stays
      if (o) this.sink(o, 'combat', { k: 'pet', ph: 'died', t: pc.nid, type: pc.type }); this.dropPet(o, pc);
    }
    return false;
  }
  /* who answers for a harm: a character itself, or the owner (in the same realm) of the pet or summon that did it; else no one */
  private blameOf(from: PlayerView | null | undefined): Actor | null {
    if (!from || !from.nid) return null;
    const b = from as unknown as Actor; if (b.kind === 'player') return this.actors.get(b.characterId) === b ? b : null;
    const c = from as unknown as Creature; if (c.kind !== 'creature' || !c.pet) return null;
    const o = this.actors.get(c.pet.owner); return o && o.realmId === c.realmId ? o : null;
  }
  /* where a character, or someone else's pet, that a pet or controlled summon was set on stands; null once it is no lawful, living,
     seen foe for it (a Greenhand neither sets a pet on anyone nor is set upon) */
  /* controls C14, guard (shared/petorders.js): the characters who harmed this pet's owner in the last GUARD.memory seconds, standing
     within GUARD.radius of the owner, and a lawful foe for the pet (petFoe: alive, seen, not the owner, no Greenhand refusal) */
  private petGuardFoes(c: Creature, o: { nid: number }): { id: number; x: number; y: number }[] {
    const a = this.byNid.get(o.nid), out: { id: number; x: number; y: number }[] = []; if (!a || !a.harm) return out;
    for (const [cid, at] of a.harm) {
      if (!PO.guardFresh(at, this.now)) continue; const v = this.actors.get(cid); if (!v || v === a) continue;
      const s = this.petFoe(c, v.nid); if (s) out.push({ id: v.nid, x: s.x, y: s.y });
    }
    return out;
  }
  private petFoe(c: Creature, nid: number): { x: number; y: number } | null {
    const o = this.actors.get(c.pet!.owner), by = o && o.realmId === c.realmId ? o : null, v = this.byNid.get(nid);
    if (v && v.kind === 'player') return v.ch && !v.ghost && !v.hidden && v.realmId === c.realmId && v.characterId !== c.pet!.owner && !GH.harmRefusal(by ? GH.active(by.gh) : false, GH.active(v.gh)) ? v.s : null;
    const t = this.petLive.get(nid);
    return t && t !== c && !t.dead && t.realmId === c.realmId && t.pet!.owner !== c.pet!.owner && !this.petShield(by, t) ? t.s : null;
  }
  /* a pet's blow at the character or the other pet it was set on */
  private petStrikesFoe(c: Creature, nid: number) {
    if (c.dead) return; const v = this.byNid.get(nid);
    if (v && v.kind === 'player') { this.petAtCharacter(c, v); return; }
    const t = this.petLive.get(nid); if (t && !t.dead && t.realmId === c.realmId) this.petHits(c, t);
  }
  /* a pet's or a summon's blow or bolt at a character who is not its owner: the owner's attack under the law (the aggression record,
     a crime against an innocent, the harm counted for a murder report), then the creature's own blow as any creature's. A Greenhand
     is never struck by another's pet or summon, and a Greenhand's strikes no one. An owner who left blames no one. */
  private petAtCharacter(c: Creature, v: Actor, dmg?: number[], magic?: number) {
    if (!v.ch || v.ghost || v.realmId !== c.realmId) return;
    const o = this.actors.get(c.pet!.owner), by = o && o.realmId === c.realmId && o !== v ? o : null;
    if (GH.harmRefusal(by ? GH.active(by.gh) : false, GH.active(v.gh))) return;
    if (by) this.lawTouch(by, v, c);
    this.stats.petPvp++;
    this.creatureHits(c, v.nid, dmg, magic, by);
  }
  /* MP-04-04b: a wild creature's blow at another (game.js strikeOne between creatures): the species against the species, as a pet's
     blow; the struck one turns on it (or bolts); one that falls leaves remains and its killer, if it hunts that kind, feeds */
  private creatureBites(c: Creature, t: Creature) {
    const p = this.populations.get(t.realmId); if (!p || t.dead || !this.SF) return;
    const r = beastBlow(this.SF, this.dv(c), this.dv(t), this.crng, { acc: monAcc(this.SF, c.mg, p.now), mul: monRawMul(this.SF, c.mg, p.now), ar: wardOf(t.mg, p.now) }); let v = r.dmg, ward = 0;
    if (r.hit && t.ward > 0) { ward = Math.min(t.ward, t.d.boss ? Math.ceil(v * BOSS_WARD_SHARE) : v); v -= ward; t.ward -= ward; if (t.ward <= 0 && t.d.wardEvery) t.wardAt = p.now + t.d.wardEvery; }
    const hpAfter = Math.max(0, t.hp - (r.hit ? v : 0));
    this.event(t.realmId, t.s.x, t.s.y, { k: r.hit ? 'hit' : 'miss', a: c.nid, t: t.nid, dmg: r.hit ? v : 0, ward: ward || undefined, hp: hpAfter, max: t.max });
    if (r.hit && hpAfter <= 0) this.event(t.realmId, t.s.x, t.s.y, { k: 'death', t: t.nid, by: c.nid, name: t.d.n });
    const x = t.s.x, y = t.s.y, sect = t.s.sect, d = t.d, type = t.type; this.stats.creatureBites++;
    if (p.hurt(t, r.hit ? v : 0, c as unknown as PlayerView)) { this.stats.creatureKills++; this.creatureRemains(t.realmId, type, d, x, y, sect, c.d.n, false, undefined, t.bag); p.fed(c, t); }
  }
  /* a pet's blow at the creature it was set on: as a character's would land (ward, provocation, death, remains), credited to its owner.
     roll: a blow or bolt already rolled (a summon's, MP-05-06b); spell: it was a bolt of that circle. Returns what landed. */
  private petHits(pc: Creature, t: Creature, roll?: { hit: boolean; dmg: number; spell?: number; resisted?: boolean }): number {
    const p = this.populations.get(t.realmId); if (!p || t.dead) return 0;
    const grow = !roll && this.petGrowFoe(pc, t); if (grow) this.petGrow(pc, 'a');   // SK.PET_GROW: its own swing at a worthy foe teaches fighting
    const r: { hit: boolean; dmg: number; spell?: number; resisted?: boolean } = roll || beastBlow(this.SF, this.dv(pc), this.dv(t), this.crng, { ar: wardOf(t.mg, p.now) }); let v = r.dmg, ward = 0;
    if (grow && r.hit && r.dmg > 0) this.petGrow(pc, 't');   // and a blow that lands, tactics
    if (r.hit && t.ward > 0) { ward = Math.min(t.ward, t.d.boss ? Math.ceil(v * BOSS_WARD_SHARE) : v); v -= ward; t.ward -= ward; if (t.ward <= 0 && t.d.wardEvery) t.wardAt = p.now + t.d.wardEvery; }
    const hpAfter = Math.max(0, t.hp - v);
    this.event(t.realmId, t.s.x, t.s.y, { k: r.hit ? 'hit' : 'miss', a: pc.nid, t: t.nid, dmg: v, ward: ward || undefined, hp: hpAfter, max: t.max, spell: r.spell || undefined, resisted: r.resisted || undefined });
    if (r.hit && hpAfter <= 0) this.event(t.realmId, t.s.x, t.s.y, { k: 'death', t: t.nid, by: pc.nid, name: t.d.n });
    const x = t.s.x, y = t.s.y, sect = t.s.sect, d = t.d, type = t.type;
    if (p.hurt(t, r.hit ? v : 0, pc as unknown as PlayerView)) { const o = this.actors.get(pc.pet!.owner); if (o && o.armed === t.nid) o.armed = 0; this.creatureRemains(t.realmId, type, d, x, y, sect, pc.pet!.ownerName, !!t.practice, o, t.bag); }
    return r.hit ? v : 0;
  }
  /* ---------- MP-05-06b: the summons (conjure.ts; magic.js summonAt, summonTarget, summonTick, summonMelee, summonRanged, banish) ----------
     A summon is a live pet with c.summon: it is called at a point (cast { op: 'release', x, y }), everyone in view sees
     combat { k: 'conjure', a, t, id, x, y, wild?, ttl } and then a creature with summon: id. Banish Summon names one of your summons
     (nid), Mass Banishment an anchor (nid) or a point; everyone in view sees combat { k: 'spell', …, banished: [nid…], held: [nid…] }
     and combat { k: 'banished', t, why: 'banished' | 'faded' } as each one goes. A refusal leaves the spell held. */
  private conjureCast(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, held = ' The spell is still held.', p = this.populations.get(a.realmId);
    if (!p || !this.petsOn) return `${sp.n} cannot be cast here.` + held;
    const M = SF.SK.value(a.ch, 'magery'), rng = sp.range || SF.SPELL_RANGE;
    const reach = (x: number, y: number) => Math.hypot(x - a.s.x, y - a.s.y) > rng + .5 ? `Out of range (${rng} m).` + held : !p.los(a.s.x, a.s.y, x, y) ? 'No line of sight.' + held : this.houseTravelRefusal(a, x, y) ? 'Nothing may be called up inside someone else\'s house.' + held : null;   // MP-08h-03 (review M6)
    const spend = (x: number, y: number, t?: number) => {
      g.held = null; g.readyAt = this.now + MG.RECOVERY; this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t });
      const dx = x - a.s.x, dy = y - a.s.y, l = Math.hypot(dx, dy); if (l > .05) { a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true; }
    };
    const mine = (c: Creature | undefined): c is Creature => !!c && !!c.summon && !c.dead && c.realmId === a.realmId && c.pet!.owner === a.characterId;
    if (sp.effect === 'summon') {
      const x = cmd.x, y = cmd.y;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return `${sp.n} needs ${sp.tgt === 'adjacent' ? 'free ground next to you' : 'a point on the ground'}.` + held;
      const far = reach(x!, y!); if (far) return far;
      let taken = false; this.near(a.realmId, x!, y!, 1, b => {
        const live = b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || (b.kind === 'player' && !(b as Actor).ghost) || (b.kind === 'creature' && !(b as Creature).dead);
        if (live && Math.hypot(b.s.x - x!, b.s.y - y!) < CONJURE.free) taken = true; });
      const free = !taken && p.petStand(x!, y!) && !COL.stairAt(this.worldOf(a.realmId), x!, y!);
      const why = summonRefusal(SF, sp, slotsUsed(this.livePets(a)), free); if (why) return why + held;
      const type = conjType(sp, this.crng), d = conjSpecies(sp, type, this.creatureOpts!.data.species[type]), st = conjState(SF, sp, M, this.now);
      const c = p.conjure(type, d, x!, y!, { owner: a.characterId, ownerName: a.info.name, row: '', order: 'follow', tgt: 0, ready: 0, loyal: SF.SK.LOYALTY.max }, st);
      if (!c) return 'Choose free ground to summon on.' + held;
      c.pet!.row = c.id; spend(x!, y!); this.petLive.set(c.nid, c); this.conjured.add(c); this.stats.conjured++; a.lastCombat = this.now;
      this.event(a.realmId, x!, y!, { k: 'conjure', a: a.nid, t: c.nid, id: sp.id, x: rnd2(x!), y: rnd2(y!), wild: st.wild || undefined, ttl: Math.round(st.until - this.now) });
      return null;
    }
    if (sp.effect === 'dispel') {   // Banish Summon: one summon
      const c = Number.isSafeInteger(cmd.nid) ? this.petLive.get(cmd.nid!) : undefined;
      if (!c || !c.summon || c.dead || c.realmId !== a.realmId) return 'Only a summoned creature can be banished.' + held;
      if (!mine(c)) { const no = this.petShield(a, c); if (no) return no + held; }   // the PvP law, part 3c: another's summon is its caster's to defend
      const far = reach(c.s.x, c.s.y); if (far) return far;
      spend(c.s.x, c.s.y, c.nid);
      if (!mine(c)) this.banishAggress(a, c);
      const ok = this.crng() < banishChance(SF, M, c.summon, false);
      this.event(a.realmId, c.s.x, c.s.y, { k: 'spell', a: a.nid, t: c.nid, id: sp.id, banished: ok ? [c.nid] : [], held: ok ? [] : [c.nid] });
      if (ok) this.banishConjured(c, 'banished');
      return null;
    }
    /* Mass Banishment: every summon of yours within the radius of the anchor (yourself, a creature, a summon) or of a point */
    let x = cmd.x, y = cmd.y, anchor = 0;
    if (Number.isSafeInteger(cmd.nid)) {
      const b = this.byNid.get(cmd.nid!), c = p.byNid.get(cmd.nid!);
      if (b && b.kind === 'player' && b.realmId === a.realmId && !(b as Actor).ghost) { x = b.s.x; y = b.s.y; anchor = b.nid; }
      else if (c && !c.dead) { x = c.s.x; y = c.s.y; anchor = c.nid; }
      else return `${sp.n} needs ground or a creature.` + held;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return `${sp.n} needs ground or a creature.` + held;
    if (anchor !== a.nid) { const far = reach(x!, y!); if (far) return far; }
    spend(x!, y!, anchor || undefined);
    const r = sp.radius || 3, gone: Creature[] = [], kept: number[] = [];
    for (const c of this.conjured) if (!c.dead && c.realmId === a.realmId && (mine(c) || !this.petShield(a, c)) && Math.hypot(c.s.x - x!, c.s.y - y!) <= r + 1e-6) {   // the PvP law, part 3c: anyone's summons
      if (!mine(c)) this.banishAggress(a, c);
      if (this.crng() < banishChance(SF, M, c.summon!, true)) gone.push(c); else kept.push(c.nid);
    }
    this.event(a.realmId, x!, y!, { k: 'spell', a: a.nid, t: anchor || undefined, id: sp.id, x: rnd2(x!), y: rnd2(y!), r, banished: gone.map(c => c.nid), held: kept });
    for (const c of gone) this.banishConjured(c, 'banished');
    return null;
  }
  /* the PvP law, part 3c: banishing someone else's summon is an attack on its caster, as any harm to their pet (petHurt), whether it
     goes or holds */
  private banishAggress(a: Actor, c: Creature) { const o = this.actors.get(c.pet!.owner); if (o && o !== a && o.realmId === a.realmId) { this.lawAggress(a, o, { pet: c }); a.lastCombat = this.now; } }
  private banishConjured(c: Creature, why: 'banished' | 'faded') {
    if (c.dead) return; this.event(c.realmId, c.s.x, c.s.y, { k: 'banished', t: c.nid, why, name: c.d.n });
    if (why === 'faded') this.stats.conjuredFaded++; else this.stats.banished++;
    this.dropPet(this.actors.get(c.pet!.owner), c);
  }
  /* once a second: a summon whose time is up fades (summonTick: p.until) */
  private conjuredStep() { for (const c of [...this.conjured]) { if (c.dead) this.conjured.delete(c); else if (this.now >= c.summon!.until) this.banishConjured(c, 'faded'); } }
  private get conjuredLive() { return this.conjured.size > 0; }
  /* summonTarget: within 6 m, by Tactics (the blades) or Intelligence (the vortex), then the nearest: any creature or pet, its own
     caster, and (the PvP law, part 3c) any other character, as offline (magic.js summonTarget: everyone living). Its harm to another
     character or another's pet is its caster's attack under the law; a Greenhand is never picked by another's summon, and a
     Greenhand's summon picks no other character. Nobody hidden (a veil hides too) is picked. */
  private conjuredPick(c: Creature): number {
    const SF = this.SF, sm = c.summon!, out: Victim[] = [], R = CONJURE.hunt, mind = sm.prio === 'intellect';
    this.host.creaturesNear(c.realmId, c.s.x, c.s.y, R, b => {
      const o = b as Creature; if (o === c || o.dead || o.hidden) return;
      if (o.pet && this.petShield(this.blameOf(c as unknown as PlayerView), o)) return;
      const dd = Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y); if (dd <= R) out.push({ nid: o.nid, score: mind ? creatureInt(o.d) : (o.d.atk || 40), dist: dd });
    });
    this.host.playersNear(c.realmId, c.s.x, c.s.y, R, b => {
      const v = b as Actor; if (!this.conjuredMay(c, v)) return;
      const dd = Math.hypot(v.s.x - c.s.x, v.s.y - c.s.y); if (dd <= R) out.push({ nid: v.nid, score: mind ? v.ch.int : SF.SK.value(v.ch, 'tactics'), dist: dd });
    });
    return pickVictim(out);
  }
  /* may this summon go for this character: living, seen, here; its own caster always, another unless the Greenhand standing forbids */
  private conjuredMay(c: Creature, v: Actor): boolean {
    if (v.kind !== 'player' || !v.ch || v.ghost || v.hidden || v.realmId !== c.realmId) return false;   // MP-05-08a: a wild summon loses the hidden
    if (v.characterId === c.pet!.owner) return true;
    const by = this.blameOf(c as unknown as PlayerView); return !GH.harmRefusal(by ? GH.active(by.gh) : false, GH.active(v.gh));
  }
  private conjuredVictim(c: Creature, nid: number): { x: number; y: number } | null {
    const p = this.populations.get(c.realmId), t = p && p.byNid.get(nid);
    if (t) return t.dead || t.hidden || t === c || (t.pet && this.petShield(this.blameOf(c as unknown as PlayerView), t)) ? null : t.s;
    const o = this.byNid.get(nid);
    return o && this.conjuredMay(c, o) ? o.s : null;
  }
  /* summonMelee / summonRanged: at a creature as a pet's blow lands (credited to the caster); at its own caster as a creature's */
  private conjuredHits(c: Creature, nid: number, how: 'melee' | 'ranged') {
    const SF = this.SF, sm = c.summon!, p = this.populations.get(c.realmId); if (!p || c.dead) return;
    const t = p.byNid.get(nid);
    if (how === 'ranged') this.event(c.realmId, c.s.x, c.s.y, { k: 'bolt', a: c.nid, x: rnd2((t || this.byNid.get(nid) || c).s.x), y: rnd2((t || this.byNid.get(nid) || c).s.y), flight: .3 });
    if (t) {
      if (t.dead || t === c || (t.pet && this.petShield(this.blameOf(c as unknown as PlayerView), t))) return;   // the PvP law, part 3c: a pet too (petHurt: its owner attacked)
      if (how === 'ranged') { const b = boltOf(SF, sm, t.d.def || 30, creatureResist(t.d), this.crng); this.petHits(c, t, { hit: b.hit, dmg: b.dmg, spell: sm.circle, resisted: b.resisted }); return; }
      const v = this.petHits(c, t), vn = c.d.poison;
      if (v > 0 && vn && !t.dead && this.crng() < vn[1]) { const np = SF.poisonOnto(t.poison, vn[0], p.now); if (np) { const o = this.actors.get(c.pet!.owner); t.poison = { tier: np.tier, ticks: np.ticks, next: np.next, src: o ? o.nid : c.nid }; this.venomed.add(t); } }
      return;
    }
    const o = this.byNid.get(nid); if (!o || !this.conjuredMay(c, o)) return;
    const dmg = how === 'ranged' && sm.ranged ? [sm.ranged[0], sm.ranged[1]] : undefined, circle = dmg ? sm.circle : undefined;
    if (o.characterId === c.pet!.owner) this.creatureHits(c, nid, dmg, circle);   // a wild summon at its own caster: no one else to blame
    else this.petAtCharacter(c, o, dmg, circle);   // the PvP law, part 3c: at anyone else, its caster's attack
  }
  /* ---------- UOR-6 step 2: player ships (ships.ts, docs/server/SHIPS.md, docs/design/SHIPS.md) ----------
     A ship is ground: Remains with a `ship` state (her hold is the remains' items), saved in the realm's ground row, so whatever
     passes between a character and her (the deed placing her, a stow, a take, dry-docking) rides that character's item write with
     the ground (rule 7). Her place is the server's: she sails in the ships tick and carries whoever is aboard. */
  readonly ships = new Map<number, Remains>();
  /* a ship dry-docked by a character whose write (with the deed) has not committed: every other snapshot of the ground still holds
     her, so the database never has the deed and the ship together, nor neither */
  readonly docking = new Map<string, { by: string; at: number; r: Remains }>();
  private carriedNow: Remains[] = [];   // bodies and piles carried this tick (their move rows go out once)
  private shipSeaC: SHX.Sea | null = null;
  get shipsOn() { return !!(this.SF && this.terrain && this.res); }   // the sea needs the exported pockets (never a ship in a sealed pocket)
  private shipSea(): SHX.Sea { return this.shipSeaC || (this.shipSeaC = seaOf(this.terrain!.world, this.res ? this.res.pockets as any : [])); }
  /* the ships of a realm (their states), for the rules' "other ships" */
  private shipStates(realmId: string): ShipState[] { const out: ShipState[] = []; for (const r of this.ships.values()) if (r.realmId === realmId) out.push(r.ship!); return out; }
  /* ground a character not aboard may stand on in this realm (a plank's landing, the shore) */
  private landStand(realmId: string) { const w = this.worldOf(realmId); return (x: number, y: number) => COL.canStand(w, x, y) && !COL.stairAt(w, x, y); }
  /* the world a character's own steps walk: aboard, only her deck */
  private walkWorld(a: Actor): COL.World {
    const w = this.worldOf(a.realmId); if (!a.ship) return w;
    const r = this.ships.get(a.ship); if (!r || r.realmId !== a.realmId) { a.ship = undefined; return w; }
    const sh = r.ship!; return COL.aboard(w, (x, y) => SHX.deckOk(sh, x, y));
  }
  /* the ship a character stands on, if still there */
  private shipOn(a: Actor): Remains | null { const r = a.ship ? this.ships.get(a.ship) : undefined; return r && r.realmId === a.realmId ? r : null; }
  /* the ship to act on: the one aboard, the one named (within reach of a plank), or the one whose plank is nearest within reach */
  private shipNear(a: Actor, nid?: number): Remains | null {
    const on = this.shipOn(a); if (on && (nid === undefined || nid === on.nid)) return on;
    if (nid !== undefined) { const r = this.ships.get(nid); return r && r.realmId === a.realmId && nearPlank(r.ship!, a.s.x, a.s.y).d <= SHX.BOARD_REACH + .5 ? r : null; }
    let best: Remains | null = null, bd = SHX.BOARD_REACH + .5;
    for (const r of this.ships.values()) if (r.realmId === a.realmId) { const d = nearPlank(r.ship!, a.s.x, a.s.y).d; if (d <= bd) { bd = d; best = r; } }
    return best;
  }
  /* why this character cannot reach this ship's hold now (take: a Greenhand may not take from another player's hold), or null */
  private holdRefusal(a: Actor, r: Remains, take: boolean): string | null {
    const sh = r.ship!; if (a.ghost) return 'Ghosts cannot handle items.';
    if (a.ship !== r.nid) return SHIP_LINES.holdFrom;
    if (this.settling.has('ship:' + r.id)) return 'She is still being launched. Try again in a moment.';   // her placing is not written yet (security review)
    const h = SHX.holdAt(sh); if (Math.hypot(h[0] - a.s.x, h[1] - a.s.y) > SHX.HOLD_REACH + .5) return SHIP_LINES.hatch;
    if (take && GH.active(a.gh) && sh.owner !== a.characterId) return SHIP_LINES.greenhand;   // docs/design/SHIPS.md §6.4
    return null;
  }
  /* everyone in view hears how she stands now (and what the tillerman said, if anything) */
  private tellShip(r: Remains, msg?: string) { this.event(r.realmId, r.s.x, r.s.y, Object.assign({ k: 'ship', nid: r.nid }, shipView(r.ship!, this.now), msg ? { msg } : {})); }
  private tillerSay(r: Remains, t: string | null) { if (!t) return; r.ship!.say = { t, until: this.now + SHIPS.sayS }; this.tellShip(r); }
  private shipTell(a: Actor, msg: string, extra: object = {}) { this.sink(a, 'combat', Object.assign({ k: 'ship', ph: 'note', msg }, extra)); }
  /* does anything of this ship's hold, or the ship herself, wait on a character's write? (she is never docked or sunk meanwhile) */
  private shipBusy(r: Remains): boolean {
    if (this.settling.has('ship:' + r.id)) return true;
    for (const it of r.cont.items) if (this.settling.has(it.sid)) return true;
    for (const t of this.taken.values()) if (t.rid === r.id) return true;
    return false;
  }
  /* put a body on a deck spot (board) or ashore (leave, sink, dock): its place, the grid, a move row */
  private shipPut(b: Actor | Creature, at: [number, number], r: Remains | null) {
    b.s.x = at[0]; b.s.y = at[1]; b.changed = true; this.place(b);
    if (b.kind === 'player') { b.ship = r ? r.nid : undefined; b.dirty = true; b.inputs = []; }
  }
  /* where a character put off a ship lands: standable ground within SHIPS.landReach of (x, y), else its own town (QA-009) */
  private ashore(a: Actor, x: number, y: number): [number, number] {
    const l = SHX.landNear(x, y, SHIPS.landReach, this.landStand(a.realmId)); if (l) return l;
    const p = this.resolvePosition(null, a.info.town, a.realmId); return [p.x, p.y];
  }
  /* the pets of this character that follow it, within reach */
  private followers(a: Actor, reach: number): Creature[] {
    const out: Creature[] = []; for (const c of this.petLive.values()) if (c.pet && c.pet.owner === a.characterId && c.realmId === a.realmId && !c.dead && !PO.holds(c.pet.order) && Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) <= reach) out.push(c); return out;
  }
  /* QA-028 (issue #506): the pets that followed a traveller arrive with them, as offline (src/magic.js moveWithFollowers). The pet's own
     catch-up (pets.ts follow.catchUp) only runs for creatures within ACTIVE_RADIUS of a character, so after a moongate, a ferry or a
     long Recall or Gate a pet left behind stood dormant until its owner logged out and in. fol: followers(a, PETS_ALONG), taken before
     the move; one that is held (rooted) stays; each lands on the nearest free ground beside the owner. */
  private petsAlong(a: Actor, fol: Creature[]) {
    const p = this.populations.get(a.realmId); if (!p || !fol.length) return;
    const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
    for (const c of fol) {
      if (c.dead || (c.rootUntil && c.rootUntil > p.now)) continue;
      const at = petSpot({ order: 'follow', x: -1, y: -1 } as PetRow, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      c.s.x = at.x; c.s.y = at.y; c.changed = true; this.place(c);
    }
  }
  /* bodies standing in a ship's hull (characters aboard, her pets, bodies and piles on deck), by kind */
  private onBoard(r: Remains) {
    const sh = r.ship!, rect = SHX.rect(sh.kind, sh.x, sh.y, sh.f);
    const people: Actor[] = [], pets: Creature[] = [], things: Remains[] = [];
    for (const a of this.actors.values()) if (a.ship === r.nid) people.push(a);
    for (const c of this.petLive.values()) if (c.realmId === r.realmId && !c.dead && SHX.inRect(rect, c.s.x, c.s.y)) pets.push(c);
    const land = this.landStand(r.realmId);
    for (const o of this.remains.values()) if (o !== r && !o.ship && o.realmId === r.realmId && SHX.inRect(rect, o.s.x, o.s.y) && !land(o.s.x, o.s.y)) things.push(o);   // on her deck: never a body on the pier beside her (security review)
    return { people, pets, things };
  }
  /* a saved place on a deck: back aboard (where she lies now), else null */
  /* (security review: never from land beside a hull, and never onto a locked ship whose key the character does not carry: the
     place saved is a place, not a right to be aboard; whoever is refused lands on the nearest shore) */
  private shipAt(realmId: string, pos: any, ch?: any): { r: Remains; at: { x: number; y: number; sect: number } } | null {
    if (!this.ships.size || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !this.terrain) return null;
    if (COL.canStand(this.worldOf(realmId), pos.x, pos.y)) return null;   // standing ground: never aboard from there
    for (const r of this.ships.values()) {
      if (r.realmId !== realmId) continue; const sh = r.ship!;
      if (!SHX.inRect(SHX.rect(sh.kind, sh.x, sh.y, sh.f), pos.x, pos.y)) continue;
      if (sh.locked && !(ch && holdsKey(ch.pack.items, sh))) continue;
      const p = SHX.deckOk(sh, pos.x, pos.y) ? [pos.x, pos.y] : SHX.boardSpot(sh, pos.x, pos.y); if (!p) continue;
      return { r, at: { x: p[0], y: p[1], sect: Number.isInteger(pos.sect) ? pos.sect : 0 } };
    }
    return null;
  }
  /* a saved place at sea with no ship under it (she sailed on, sank or was docked meanwhile): the nearest land (docs §6.5) */
  private landedPosition(realmId: string, pos: any) {
    if (!this.terrain || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return pos;
    const w = this.worldOf(realmId); if (COL.canStand(w, pos.x, pos.y) || COL.tileAt(w, Math.floor(pos.x), Math.floor(pos.y)) !== COL.WATER) return pos;
    const land = SHX.landNear(pos.x, pos.y, SHIPS.landReach, this.landStand(realmId)); return land ? Object.assign({}, pos, { x: land[0], y: land[1] }) : pos;
  }

  /* ship(): a ship command that moves no item (board, leave, plank, lock, order). Returns a refusal or null. */
  ship(characterId: string, p: { op: string; nid?: number; text?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !this.shipsOn) return 'Ships are not available.';
    switch (p.op) {
      case 'board': return this.shipBoard(a, p.nid);
      case 'leave': return this.shipLeave(a);
      case 'plank': return this.shipPlank(a, p.nid);
      case 'lock': return this.shipLock(a, p.nid);
      case 'order': { const o = SHX.parse(p.text); if (!o) return 'The tillerman does not understand.'; return this.shipOrder(a, o); }
    }
    return 'Unknown ship command.';
  }
  /* shipValue(): a ship command that moves items (place from a deed, dock back into one), confirmed after its write commits */
  shipValue(characterId: string, p: { op: string; nid?: number; item?: string; x?: number; y?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.shipsOn) return 'Ships are not available.';
    if (p.op === 'place') return this.shipPlace(a, p.item, p.x, p.y);
    if (p.op === 'dock') return this.shipDock(a, p.nid);
    return this.ship(characterId, p);
  }
  /* an order said aloud (the gateway's say): true when it was an order to the tillerman of the ship the speaker stands on */
  /* is this line an order to the tillerman of the ship this character stands on? (the gateway lets it repeat) */
  shipOrderIn(characterId: string, text: string): boolean { const a = this.actors.get(characterId); return !!(a && this.shipOn(a) && SHX.parse(text)); }
  shipHears(characterId: string, text: string): boolean {
    const a = this.actors.get(characterId); if (!a || !this.shipOn(a)) return false;
    const o = SHX.parse(text); if (!o) return false; this.shipOrder(a, o); return true;
  }
  private shipBoard(a: Actor, nid?: number): string | null {
    if (a.ship) return 'You are already aboard.';
    if (a.ch && a.ch.mount) return this.SF.SK.RIDE_LINES.board;   // UOR-5c: never ride onto a deck
    if (this.stdCarrier(a)) return BN.LINES.carryOnly;   // QA-020 (BW-06 §7.2): a standard bearer never rides a ship
    if (a.rootUntil && a.rootUntil > this.now) return 'You cannot move.';   // a Paralyzing Blow is not escaped by a plank
    const r = this.shipNear(a, nid); if (!r) return SHIP_LINES.noShip; const sh = r.ship!;
    const pl = nearPlank(sh, a.s.x, a.s.y); if (pl.d > SHX.BOARD_REACH + .5) return SHIP_LINES.plank;
    const key = !a.ghost && !!a.ch && holdsKey(a.ch.pack.items, sh);
    if (!sh.planks[pl.i]) { if (sh.locked && !key) return SHIP_LINES.locked; sh.locked = false; sh.planks[pl.i] = true; }
    const taken: number[][] = []; for (const o of this.actors.values()) if (o.ship === r.nid) taken.push([o.s.x, o.s.y]);
    const at = SHX.boardSpot(sh, a.s.x, a.s.y, taken); if (!at) return SHIP_LINES.noRoom;
    const pets = a.ghost ? [] : this.followers(a, 6);
    this.shipPut(a, at, r); taken.push(at);
    for (const c of pets) { const q = SHX.boardSpot(sh, at[0], at[1], taken); if (!q) break; this.shipPut(c, q, r); taken.push(q); }
    if (key) sh.used = this.now;
    this.tellShip(r); this.shipTell(a, SHIP_LINES.boarded(sh.name, key), { ph: 'board', nid: r.nid }); return null;
  }
  private shipLeave(a: Actor): string | null {
    const r = this.shipOn(a); if (!r) return SHIP_LINES.notAboard; const sh = r.ship!;
    if (a.rootUntil && a.rootUntil > this.now) return 'You cannot move.';
    const pl = nearPlank(sh, a.s.x, a.s.y); if (pl.d > SHX.BOARD_REACH + .5) return SHIP_LINES.plankShore;
    const key = !a.ghost && !!a.ch && holdsKey(a.ch.pack.items, sh);
    if (!sh.planks[pl.i] && sh.locked && !key) return SHIP_LINES.locked;
    const stand = this.landStand(a.realmId), land = SHX.landNear(pl.x, pl.y, SHX.LAND_REACH, stand); if (!land) return SHIP_LINES.noLand;
    if (!sh.planks[pl.i]) { sh.locked = false; sh.planks[pl.i] = true; }
    const pets = this.onBoard(r).pets.filter(c => c.pet && c.pet.owner === a.characterId && !PO.holds(c.pet.order));
    this.shipPut(a, land, null);
    for (const c of pets) this.shipPut(c, SHX.landNear(land[0], land[1], 2.5, stand) || land, null);
    this.tellShip(r); this.shipTell(a, 'You step ashore.', { ph: 'leave', nid: r.nid }); return null;
  }
  private shipPlank(a: Actor, nid?: number): string | null {
    const r = this.shipNear(a, nid); if (!r) return SHIP_LINES.noShip; const sh = r.ship!;
    const pl = nearPlank(sh, a.s.x, a.s.y); if (pl.d > SHX.BOARD_REACH + .5) return SHIP_LINES.plank;
    if (sh.planks[pl.i]) sh.planks[pl.i] = false;
    else { const key = !a.ghost && !!a.ch && holdsKey(a.ch.pack.items, sh); if (sh.locked && !key) return SHIP_LINES.locked; sh.locked = false; sh.planks[pl.i] = true; }
    this.tellShip(r); return null;
  }
  private shipLock(a: Actor, nid?: number): string | null {
    const r = this.shipNear(a, nid); if (!r) return SHIP_LINES.noShip; const sh = r.ship!;
    if (a.ghost || !a.ch || !holdsKey(a.ch.pack.items, sh)) return SHIP_LINES.needKey;
    if (a.ship !== r.nid && nearPlank(sh, a.s.x, a.s.y).d > SHX.BOARD_REACH + .5) return SHIP_LINES.plank;
    if (sh.locked) sh.locked = false; else { sh.locked = true; sh.planks = [false, false]; }
    sh.used = this.now; this.tellShip(r, sh.locked ? 'You close and lock her planks.' : 'You unlock her planks.'); return null;
  }
  /* an order to the tillerman: only from aboard, and only the one with her key in the pack is obeyed (docs §3) */
  private shipOrder(a: Actor, o: SHX.Order): string | null {
    const r = this.shipOn(a); if (!r) return SHIP_LINES.notAboard; const sh = r.ship!;
    if (a.ghost || !a.ch || !holdsKey(a.ch.pack.items, sh)) { this.tillerSay(r, SHX.LINES.notCaptain); return null; }
    sh.used = this.now;
    const before = this.onBoard(r), res = SHX.order(sh, o, this.shipSea(), this.shipStates(r.realmId));
    if (res.turn) {   // a turn carries everyone aboard to the same place on the turned deck
      r.s.x = sh.x; r.s.y = sh.y; r.s.sect = sh.f; r.changed = true; this.place(r);
      for (const b of [...before.people, ...before.pets] as (Actor | Creature)[]) { const q = res.turn(b.s.x, b.s.y); b.s.x = q[0]; b.s.y = q[1]; b.changed = true; this.place(b); if (b.kind === 'player') b.dirty = true; }
      for (const t of before.things) { const q = res.turn(t.s.x, t.s.y); t.s.x = q[0]; t.s.y = q[1]; t.changed = true; this.place(t); this.carriedNow.push(t); }
      this.carriedNow.push(r);
    }
    this.tillerSay(r, res.line); return null;
  }
  /* placing a ship from her deed (docs §1): on deep water beside land, within reach, one per character; two keys, pack and bank */
  private shipPlace(a: Actor, sid: string | undefined, x: number | undefined, y: number | undefined): string | null {
    const SF = this.SF, ch = a.ch;
    if (a.ghost) return SHIP_LINES.placeGhost; if (a.ship) return 'Go ashore to launch a ship.';
    const deed = sid ? findSid(ch.pack.items, sid) : null, kid = deed && SHX.kindOfDeed(deed.id); if (!deed || !kid) return 'That is not a ship deed in your backpack.';
    let mine = 0, here = 0; for (const r of this.ships.values()) { if (r.ship!.owner === a.characterId) mine++; if (r.realmId === a.realmId) here++; }
    for (const d of this.docking.values()) if (d.r.ship!.owner === a.characterId && d.by !== a.characterId) mine++;   // docked by someone else, not yet written: still hers
    if (mine >= SHX.MAX_SHIPS) return SHIP_LINES.own;
    if (here >= SHIPS.maxPerRealm) return 'There is no room left on the sea.';
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 'Nowhere to place her.';
    const pl = SHX.place(this.shipSea(), kid, x!, y!, a.s, this.landStand(a.realmId), this.shipStates(a.realmId)); if (!pl.ok) return pl.reason!;
    const k = SHX.kind(kid)!, lbl = k.n.toLowerCase(), keyId = this.shipKeyId(a.realmId);
    const sh: ShipState = { id: '', kind: kid, x: pl.x!, y: pl.y!, f: pl.f!, anchor: true, cmd: null, planks: [false, false], locked: true, keyId,
      name: (a.info.name + '\'s ' + lbl).slice(0, 40), owner: a.characterId, ownerName: a.info.name, used: this.now };
    ch.pack.items.splice(ch.pack.items.indexOf(deed), 1); ch.pack.ver = (ch.pack.ver || 0) + 1;
    const k1 = SF.newItem(LOCKS.KEY, 1, LOCKS.keyFields({ keyId }, lbl)), k2 = SF.newItem(LOCKS.KEY, 1, LOCKS.keyFields({ keyId }, lbl));
    ch.pack.items.push(k1); ch.bank.items.push(k2); stamp(SF, allItems(ch));
    const r = this.addRemains(a.realmId, { name: sh.name, items: [], x: sh.x, y: sh.y, sect: sh.f, life: Infinity, ship: sh });
    if (this.trackTransit) this.settling.set('ship:' + r.id, { by: a.characterId, at: ++this.markSeq });   // her deed is still in the saved pack until this write commits
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'ship.place', moves: {}, items: [{ sid: deed.sid, def: deed.id, qty: 1, from: a.characterId, to: r.id }, { sid: k1.sid, def: LOCKS.KEY, qty: 1, to: a.characterId }, { sid: k2.sid, def: LOCKS.KEY, qty: 1, to: 'bank' }], detail: { ship: r.id, kind: kid, x: sh.x, y: sh.y } });
    this.inventoryChanged(a, true, false, true);   // the ship and the placer's items: one transaction (rule 7)
    this.tillerSay(r, 'Ready when you are, captain.');
    this.shipTell(a, SHIP_LINES.placed(sh.name, SHX.FACE_N[sh.f]), { ph: 'placed', nid: r.nid }); return null;
  }
  /* dry dock (docs §4): the key holder, by a plank beside land, with an empty hold and nobody else aboard, turns her into her deed */
  private shipDock(a: Actor, nid?: number): string | null {
    const SF = this.SF, ch = a.ch;
    const r = this.shipNear(a, nid); if (!r) return SHIP_LINES.noShip; const sh = r.ship!;
    if (a.ghost || !holdsKey(ch.pack.items, sh)) return SHIP_LINES.needKey;
    if (r.cont.items.length) return SHIP_LINES.emptyHold;
    if (this.shipBusy(r)) return SHIP_LINES.settling;
    const on = this.onBoard(r);
    if (on.people.some(o => o !== a)) return SHIP_LINES.crew;
    /* owner 2026-12-17 (gameplay audit II, deck fights): an emptied body or pile on her deck no longer blocks dry-docking; it is set
       down on the shore by the plank. Anything still holding items blocks, so nothing on deck vanishes with her. */
    const loose = on.things.filter(t => t.cont.items.length === 0);
    if (loose.length < on.things.length || on.pets.some(c => !c.pet || c.pet.owner !== a.characterId)) return SHIP_LINES.deckClear;
    const pl = nearPlank(sh, a.s.x, a.s.y), stand = this.landStand(a.realmId), land = a.ship === r.nid ? SHX.landNear(pl.x, pl.y, SHX.LAND_REACH, stand) : null;
    if (pl.d > SHX.BOARD_REACH + .5 || (a.ship === r.nid && !land)) return SHIP_LINES.alongside;
    if (land) this.shipPut(a, land, null);
    for (const c of on.pets) this.shipPut(c, SHX.landNear(a.s.x, a.s.y, 2.5, stand) || [a.s.x, a.s.y], null);
    for (const t of loose) { const q = SHX.landNear(a.s.x, a.s.y, 2.5, stand) || [a.s.x, a.s.y]; t.s.x = q[0]; t.s.y = q[1]; t.changed = true; this.place(t); this.carriedNow.push(t); }
    const gone: ItemMove[] = [];
    for (const [c, where] of [[ch.pack, a.characterId], [ch.bank, 'bank']] as [any, string][]) { const ks = c.items.filter((it: any) => it.id === LOCKS.KEY && it.keyId === sh.keyId); for (const it of ks) { c.items.splice(c.items.indexOf(it), 1); gone.push({ sid: it.sid, def: it.id, qty: 1, from: where }); } if (ks.length) c.ver = (c.ver || 0) + 1; }
    const deed = SF.newItem(SHX.deedId(sh.kind), 1); ch.pack.items.push(deed); stamp(SF, allItems(ch));
    if (this.trackTransit) this.docking.set(r.id, { by: a.characterId, at: ++this.markSeq, r });   // until this write commits, every other snapshot still holds her
    this.removeRemains(r);
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'ship.dock', moves: {}, items: gone.concat([{ sid: deed.sid, def: deed.id, qty: 1, from: r.id, to: a.characterId }]), detail: { ship: r.id, kind: sh.kind } });
    this.inventoryChanged(a, true, false, true);
    this.shipTell(a, SHIP_LINES.docked(sh.name), { ph: 'docked' }); return null;
  }
  /* the hold (docs §2): stowing from the pack, from her deck by the hatch, within her stacks and weight; a stack is never merged
     into one already there (what someone stows is in transit, as a drop, until that character's write commits) */
  /* a ship's key id: from the operating system's randomness, never the seeded world stream (whose ids repeat on every boot of a
     public repository's code), and never one a ship already has (security review) */
  private shipKeyId(realmId: string): string {
    for (;;) { const id = LOCKS.newKeyId(() => crypto.randomInt(0, 2 ** 32) / 2 ** 32); let used = false; for (const r of this.ships.values()) if (r.ship!.keyId === id) used = true; for (const d of this.docking.values()) if (d.r.ship!.keyId === id) used = true; if (!used) { void realmId; return id; } }
  }
  /* what a hold's contents weigh in the saved ground row (JSON bytes) */
  private holdBytes(r: Remains): number { return JSON.stringify(r.cont.items).length; }
  private holdStow(a: Actor, from: number | undefined, sid: string | undefined, qty: number | undefined): string | null {
    const SF = this.SF, EQ = SF.EQ, ch = a.ch, r = from !== undefined ? this.ships.get(from) : undefined;
    if (!r || r.realmId !== a.realmId) return SHIP_LINES.noShip;
    { const no = this.holdRefusal(a, r, false); if (no) return no; }
    const it = sid ? findSid(ch.pack.items, sid) : null; if (!it) return 'That item is not in your backpack.';
    const k = SHX.kind(r.ship!.kind)!, q = qty ?? it.qty; if (!SF.validQty(q) || q > it.qty) return 'Invalid quantity.';
    if (r.cont.items.length >= k.hold.slots) return SHIP_LINES.holdFull;
    if (SF.containerKg(r.cont) + SF.itemKg(Object.assign({}, it, { qty: q })) + (it.items ? SF.containerKg(it) : 0) > k.hold.kg + 1e-9) return SHIP_LINES.holdHeavy;
    /* bytes (security review): the holds live in the realm's one ground row, so what they hold is bounded in size, per item, per
       hold and for the realm's holds together, or written books could push the row past its limit and stop ground saves */
    { const b = JSON.stringify(it).length; if (b > SHIPS.itemBytes || this.holdBytes(r) + b > SHIPS.holdBytes) return SHIP_LINES.holdBulk;
      let all = b; for (const o of this.ships.values()) if (o.realmId === r.realmId) all += this.holdBytes(o); if (all > SHIPS.realmHoldBytes) return SHIP_LINES.seaFull; }
    let out: any = null;
    const res = EQ.dropItem(ch, { uid: it.uid, qty: q }, (o: any) => { out = o; r.cont.items.push(o); return true; });
    if (!res.ok) { if (out) throw new Error('a stow was placed in the hold, then refused: ' + res.reason); const m = String(res.reason || 'not possible'); return m.charAt(0).toUpperCase() + m.slice(1) + '.'; }
    stamp(SF, r.cont.items, new Set(allItems(ch).map((i: any) => i.sid)));
    this.inTransit(a.characterId, [out]);   // still the stower's until the stower's write commits (as a drop)
    this.moved = itemMoves([out], a.characterId, r.id);
    if (holdsKey(ch.pack.items, r.ship!)) r.ship!.used = this.now;
    r.watch.add(a.characterId);
    this.inventoryChanged(a, true, false, true); this.remainsChanged(r); return null;
  }
  /* Bram Keelson's counter (kind 'ship'): deeds for gold from the pack, then the bank (all or nothing); an unplaced deed bought back */
  private shipwrightCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    const SF = this.SF, ch = a.ch;
    if (this.notoOf(a) === 'murderer') return LAWC.LINES.vendor;
    const view = () => ({ nid: k.nid, kind: 'ship', role: k.post.role, name: k.post.name, gold: SF.count(ch.pack, 'gold'), bank: SF.count(ch.bank, 'gold'),
      kinds: Object.entries(SHX.KINDS).map(([id, d]) => ({ itemDef: SHX.deedId(id), n: d.n, L: d.L, B: d.B, hold: d.hold, price: d.price })), buyBack: SHX.BUY_BACK, decayDays: SHX.DECAY_DAYS });
    if (cmd.op === 'open') { this.sink(a, 'counter', view()); return null; }
    if (cmd.op === 'buy') {
      const kid = SHX.kindOfDeed(cmd.itemDef); if (!kid || (cmd.qty ?? 1) !== 1) return 'Bram builds one ship at a time.';
      const price = SHX.kind(kid)!.price, inPack = SF.count(ch.pack, 'gold'), inBank = SF.count(ch.bank, 'gold');
      if (inPack + inBank < price) return `A ${SHX.kind(kid)!.n.toLowerCase()} deed costs ${price} gold (pack and bank together).`;
      const p0 = Math.min(inPack, price); if (p0) SF.removeQty(ch.pack, 'gold', p0); if (price - p0) SF.removeQty(ch.bank, 'gold', price - p0);
      ch.pack.items.push(SF.newItem(SHX.deedId(kid), 1));   // one stone: always taken (the coins it cost weighed more)
      this.inventoryChanged(a, true); this.sink(a, 'counter', Object.assign(view(), { say: 'May she sail true. Mind the shoals.' }));
      this.onTrade({ characterId: a.characterId, op: 'buy', keeper: k.post.key, itemDef: cmd.itemDef, qty: 1, gold: -price }); return null;
    }
    if (cmd.op === 'sell') {
      const it = cmd.item ? findSid(ch.pack.items, cmd.item) : null, kid = it && SHX.kindOfDeed(it.id); if (!it || !kid) return 'Bram buys back only an unplaced ship deed from your backpack.';
      const g = Math.floor(SHX.kind(kid)!.price * SHX.BUY_BACK);
      const heavy = SF.EQ.payRefused(ch, it, 1, g); if (heavy) return heavy;   // QA 12-17 F3 ('refuse' policy only)
      ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver = (ch.pack.ver || 0) + 1; const paid = SF.EQ.payGold(ch, g);   // never past the carrying limit: overflow to the bank
      this.inventoryChanged(a, true); this.sink(a, 'counter', Object.assign(view(), { say: `I will take her back for ${g} gold.` + (paid.bank ? ' ' + SF.EQ.payNote(paid) : '') }));
      this.onTrade({ characterId: a.characterId, op: 'sell', keeper: k.post.key, itemDef: it.id, qty: 1, gold: g }); return null;
    }
    return 'Bram builds and buys back ships; that is all.';
  }
  /* the ships tick: each sails by the rules and carries those aboard by her delta; then wear (every 5 s) */
  private shipStep() {
    for (const t of this.carriedNow) t.changed = false; this.carriedNow = [];
    const sea = this.shipSea();
    /* one pass over the characters (never characters × ships): whoever a spell, a shrine or a stair took off her hull is no longer aboard */
    for (const a of this.actors.values()) { if (a.ship === undefined) continue; const r = this.ships.get(a.ship), sh = r && r.ship;
      if (!r || !sh || a.realmId !== r.realmId || !SHX.inRect(SHX.rect(sh.kind, sh.x, sh.y, sh.f), a.s.x, a.s.y, SHIPS.carryPad)) a.ship = undefined; }
    for (const r of this.ships.values()) {
      const sh = r.ship!;
      if (sh.anchor || !sh.cmd) continue;
      const on = this.onBoard(r), m = SHX.step(sh, MV.STEP, sea, this.shipStates(r.realmId));
      if (m.dx || m.dy) {
        r.s.x = sh.x; r.s.y = sh.y; r.changed = true; this.place(r); this.carriedNow.push(r);
        for (const a of on.people) { a.s.x += m.dx; a.s.y += m.dy; a.changed = true; a.dirty = true;
          if (!SHX.deckOk(sh, a.s.x, a.s.y)) { const q = SHX.boardSpot(sh, a.s.x, a.s.y); if (q) { a.s.x = q[0]; a.s.y = q[1]; } else { this.stats.shipsCarryFail++; a.ship = undefined; const l = this.ashore(a, a.s.x, a.s.y); a.s.x = l[0]; a.s.y = l[1]; } }   // never off her deck: the land check on every passenger (docs §6.6)
          this.place(a); }   // QA-010: the grid follows the final place, after any correction
        for (const c of on.pets) { c.s.x += m.dx; c.s.y += m.dy; c.changed = true; this.place(c); }
        for (const t of on.things) { t.s.x += m.dx; t.s.y += m.dy; t.changed = true; this.place(t); this.carriedNow.push(t); }
      }
      if (m.stop === 'blocked') this.tillerSay(r, SHX.LINES.blocked); else if (m.stop === 'arrived') this.tillerSay(r, SHX.LINES.arrived);
      else if (!sh.cmd) this.tellShip(r);
    }
    if (this.tick % SHIPS.wearEveryTicks === 0) this.shipWear();
  }
  /* wear (docs §4): a ship left unused by her key holder DECAY_DAYS days of realm time sinks with her hold (a recorded sink, as
     remains that decay); anyone aboard goes ashore. Never while something of her waits on a character's write. */
  private shipWear() {
    for (const r of [...this.ships.values()]) {
      const sh = r.ship!; if (!SHX.sinks(sh, this.now) || this.shipBusy(r)) continue;
      const on = this.onBoard(r), stand = this.landStand(r.realmId);
      /* QA-009: everyone aboard goes ashore, however far out she lies: the nearest land within reach, else a character's own town
         and a pet beside its master (never left standing in the open sea, where nobody can walk) */
      for (const a of on.people) this.shipPut(a, this.ashore(a, sh.x, sh.y), null);
      for (const c of on.pets) { const l = SHX.landNear(sh.x, sh.y, SHIPS.landReach, stand); const o = l ? null : c.pet ? this.actors.get(c.pet.owner) : undefined;
        if (l) this.shipPut(c, l, null); else if (o && o.realmId === c.realmId && !o.ship) this.shipPut(c, SHX.landNear(o.s.x, o.s.y, 2.5, stand) || [o.s.x, o.s.y], null); }
      this.event(r.realmId, r.s.x, r.s.y, { k: 'ship', nid: r.nid, ph: 'sunk', msg: SHIP_LINES.sunk(sh.name) });
      this.stats.shipsSunk++; r.expires = this.now;   // the decay step takes her and her hold out of the world (journaled as decay)
      this.ships.delete(r.nid);
    }
  }
  /* the docked ships others' snapshots still hold (ground.ts), and the ships of a realm for the welcome */
  dockingBack(realmId: string, writer?: string): Remains[] { const out: Remains[] = []; for (const d of this.docking.values()) if (d.r.realmId === realmId && d.by !== writer) out.push(d.r); return out; }

  /* ---------- items in transit (MP-02-03) ---------- */
  setTransitTracking(on: boolean) { this.trackTransit = on; if (!on) { this.settling.clear(); this.taken.clear(); } }
  mark() { return this.markSeq; }
  private inTransit(characterId: string, items: any[]) { if (!this.trackTransit) return; const at = ++this.markSeq; for (const it of items) if (it && it.sid) this.settling.set(it.sid, { by: characterId, at }); }
  hasTransit(characterId: string) { for (const v of this.settling.values()) if (v.by === characterId) return true; for (const v of this.taken.values()) if (v.by === characterId) return true; for (const v of this.docking.values()) if (v.by === characterId) return true; return false; }
  /* a write of this character that snapshotted the world at `mark` committed: everything it had in transit up to then is written */
  settledUpTo(characterId: string, mark: number) {
    for (const [sid, v] of [...this.settling]) if (v.by === characterId && v.at <= mark) this.settling.delete(sid);
    for (const [k, v] of [...this.taken]) if (v.by === characterId && v.at <= mark) this.taken.delete(k);
    for (const [k, v] of [...this.docking]) if (v.by === characterId && v.at <= mark) this.docking.delete(k);   // UOR-6: a dry-docked ship is the deed's now
  }
  /* MP-02-06: a part of a remains' stack (or all of it) went to a character whose write has not committed */
  private tookInTransit(characterId: string, r: Remains, copy: any, qty: number) {
    if (!this.trackTransit || !(qty > 0) || typeof copy.sid !== 'string') return;
    const head: Taken['head'] = { k: r.ship ? 's' : r.pile ? 'p' : r.owner ? 'b' : r.chest ? 'h' : 'c', x: r.s.x, y: r.s.y, s: r.s.sect, n: r.name, expires: r.expires };
    if (r.ship) head.sh = Object.assign({}, r.ship, { planks: r.ship.planks.slice() as [boolean, boolean] });   // UOR-6: her state, should she leave memory before the take is written
    if (r.chest) head.ch = r.chest; if (r.pk) head.pk = r.pk;
    if (r.mon) head.m = r.mon; if (r.owner) head.o = r.owner; if (r.ownerName) head.on = r.ownerName; if (r.killer) head.by = r.killer; if (r.fig) head.fg = r.fig;
    copy.qty = qty;
    this.taken.set(++this.takenSeq, { by: characterId, at: ++this.markSeq, realmId: r.realmId, rid: r.id, head, item: copy });
  }
  /* what a snapshot of the realm's ground by `writer` puts back where it lay: every take in transit but the writer's own */
  takenBack(realmId: string, writer?: string): Taken[] { const out: Taken[] = []; for (const t of this.taken.values()) if (t.realmId === realmId && t.by !== writer) out.push(t); return out; }
  takenSettling(): Taken[] { return [...this.taken.values()]; }
  /* ---------- items (Server Items v1) ---------- */
  private addRemains(realmId: string, o: { name: string; items: any[]; x: number; y: number; sect: number; life: number; mon?: string | null; owner?: string | null; ownerName?: string | null; pile?: boolean; pk?: PileKind; killer?: string | null; id?: string; chest?: string; ship?: ShipState; fig?: Fig }) {
    stamp(this.SF, o.items);
    const id = o.id || this.coreOf(realmId).ids.seq(o.ship ? 'ship' : o.pile ? 'pile' : 'corpse');   // the stable id, kept through a restart (rule 8)
    const r: Remains = { id, until: 0, untilOf: NaN, kind: 'remains', nid: this.nextNid++, realmId, s: { x: o.x, y: o.y, sect: o.sect }, speed: 0, changed: false, cell: -1, slot: -1,
      cont: { cid: 'r' + this.nextNid, kind: o.pile ? 'pile' : 'corpse', items: o.items, ver: 0 }, name: o.name, mon: o.mon ?? null, owner: o.owner ?? null, ownerName: o.ownerName ?? null,
      expires: this.now + o.life, pile: !!o.pile, killer: o.killer ?? null, ...(cleanFig(o.fig) ? { fig: cleanFig(o.fig) } : {}), watch: new Set(), fullSent: o.items.length > 0, died: this.now };
    if (o.pile) r.pk = o.pk || pileKindOf(o.name);   // QA-1812: a pile of no stated kind is known by its name (only 'drop' takes another's drop)
    if (o.chest) { const c = this.chestsOf(realmId).get(o.chest); if (c && !c.gone && !c.open) { r.chest = o.chest; c.open = r.nid; } }   // MP-05-09b: an open chest's loot
    if (o.ship) { o.ship.id = id; r.ship = o.ship; r.expires = Infinity; r.cont.kind = 'hold'; r.fullSent = true; this.ships.set(r.nid, r); }   // UOR-6: a ship (her hold, never decaying by the clock)
    this.remains.set(r.nid, r); this.place(r); return r;
  }
  private creatureRemains(realmId: string, type: string, d: any, x: number, y: number, sect: number, killer: string, drill = false, by?: Actor, bag?: Bag): Remains {
    if (d.gmEv && !d.gmLoot) drill = true;   // SBX-8: an event's creature drops nothing unless an admin raised it with its loot
    const items = drill ? [] : rollLoot(this.SF, d, this.crng, bag ? bag.items : undefined, { type, winter: this.hearthwakeOn() });   // MP-05-08b: a pack that was snooped or robbed is what the body holds (game.js killMon m.pack2): nothing stolen comes back   // MP-05-10: a practice creature leaves an empty body (game.js killMon: kills that give no credit must not farm loot)
    if (!drill) { if (this.cemeterySpawners(realmId, type).some(s => Math.hypot(s.x - x, s.y - y) <= s.r + 8)) items.push(...cemeteryLoot(this.SF, type, this.crng as () => number)); }   // a town cemetery's first loot (game.js cemLoot): a creature of a cemetery spawner, near it, as offline's m.sp.cem
    const lvl = !drill && this.res && this.terrain ? creatureMap(d, this.crng) : 0; if (lvl) { const m = this.mapMaker(realmId, this.crng)(lvl); if (m) { items.push(m); this.stats.mapsDropped++; } }   // MP-05-09f: game.js killMon's treasure maps
    const r = this.addRemains(realmId, { name: d.n + ' remains', items, x, y, sect, life: d.boss ? ITEMS.bossCorpseLife : ITEMS.corpseLife, mon: type, killer });
    if (d.gmEv && !d.gmLoot) r.carved = true;   // SBX-8: nor hides or meat from an event creature raised without its loot
    if (by) { r.kc = by.characterId; r.kg = GH.active(by.gh); r.at = this.now; }   // the Greenhand loot rules (lootRefusal): whose kill, and when
    if (this.ledger && items.length) { const g = goldIn(items), ev = d.gmEv ? { event: d.gmEv, gm: d.gmBy } : {}; this.ledger.ground(realmId, { op: 'loot', category: d.gmEv ? 'gm_event' : 'loot', gold: g, moves: { [GROUND]: g }, items: itemMoves(items, undefined, r.id), detail: Object.assign({ remains: r.id, mon: type, killer }, ev) }); }   // SBX-8: an event creature's loot is the event's (gm_event)   // a source, written with the ground row that first holds it
    return r;
  }
  /* GA2 (gameplay audit II, tick spikes): a realm's town-cemetery spawners by species, so a death does not walk all ~1,700 spawners.
     Spawners are only ever added (gm:, tut:, pets), never cemetery ones after load; the list is rebuilt when their count changes. */
  private cemSp = new Map<string, { pop: unknown; n: number; by: Map<string, { x: number; y: number; r: number }[]> }>();
  private cemeterySpawners(realmId: string, type: string) {
    const pop = this.populations.get(realmId); if (!pop) return [];
    let c = this.cemSp.get(realmId);
    if (!c || c.pop !== pop || c.n !== pop.spawners.length) {
      c = { pop, n: pop.spawners.length, by: new Map() };
      for (const s of pop.spawners) if (s.region?.startsWith('cemetery:')) { const l = c.by.get(s.type); if (l) l.push(s); else c.by.set(s.type, [s]); }
      this.cemSp.set(realmId, c);
    }
    return c.by.get(type) || [];
  }
  private removeRemains(r: Remains) {
    this.remains.delete(r.nid); this.unplace(r); const c = this.cores.get(r.realmId); if (c) c.ids.release(r.id);
    if (r.ship) { this.ships.delete(r.nid); this.settling.delete('ship:' + r.id); for (const a of this.actors.values()) if (a.ship === r.nid) a.ship = undefined; }   // UOR-6
    if (r.chest) { const ch = this.chestsOf(r.realmId).get(r.chest); if (ch && ch.open === r.nid) { if (ch.treasure) this.dropTreasure(r.realmId, ch); else { ch.open = 0; ch.trap = trapRoll(ch.tier, this.rng, ch.trapMin); ch.seen = undefined; ch.unsealed = 0; } } }   // game.js chestRelock: shut again, a new trap roll; a dug treasure chest is gone (MP-05-09f)
    for (const it of r.cont.items) this.settling.delete(it.sid);   // decayed with it: nothing of it is in transit any more
  }
  /* MP-02-02 (server/src/world/ground.ts): the ground of a realm cleared before a restore, and put back from its saved row */
  clearRemains(realmId: string) { for (const r of [...this.remains.values()]) if (r.realmId === realmId) this.removeRemains(r); }
  /* one saved remains back on the ground under its own id; null if that id is already in the world */
  putRemains(realmId: string, o: { id: string; name: string; items: any[]; x: number; y: number; sect: number; life: number; mon?: string | null; owner?: string | null; ownerName?: string | null; pile?: boolean; pk?: PileKind; killer?: string | null; chest?: string; ship?: ShipState; fig?: Fig }): Remains | null {
    if (!this.SF) throw new Error('no item rules: the ground cannot be restored');
    if (!this.coreOf(realmId).ids.claim(o.id)) return null;
    const r = this.addRemains(realmId, o); r.died = undefined; return r;   // MP-05-08d: when it fell is not saved (Forensic Evaluation: 'dead for some time')
  }
  knownChest(realmId: string, key: string) { const c = this.chestsOf(realmId).get(key); return !!c && !c.gone && !c.open; }
  knownSpecies(type: string) { return !!(this.creatureOpts && Object.prototype.hasOwnProperty.call(this.creatureOpts.data.species, type)); }
  /* owner 12-19: may a Game Master raise this kind in this rare coat? (a tameable animal, a coat its kind can wear) */
  hueFits(type: string, hue: string) { return this.knownSpecies(type) && RH.eligible(this.SF, type, this.creatureOpts!.data.species[type]) && RH.ok(type, hue); }
  /* a boot check (ground.ts auditGround): items on the ground that a character also holds are taken off the ground */
  groundSids(): string[] { const out: string[] = []; for (const r of this.remains.values()) for (const it of r.cont.items) out.push(it.sid); return out; }
  forgetGroundItems(sids: Set<string>) {
    let n = 0;
    for (const r of this.remains.values()) { const k = r.cont.items.length; r.cont.items = r.cont.items.filter((it: any) => !sids.has(it.sid)); if (r.cont.items.length !== k) { n += k - r.cont.items.length; r.cont.ver++; } }
    for (const r of [...this.remains.values()]) if (r.pile && !r.cont.items.length) this.removeRemains(r);
    return n;
  }
  private decayStep() {
    const now = this.now;
    for (const r of [...this.remains.values()]) {
      if (!(now >= r.expires || (r.pile && !r.cont.items.length))) continue;
      if (this.npcs.owes(r)) { r.expires = now + 5; continue; }
      if (r.cont.items.length && this.housesLoaded.size && this.groundKeeps(r)) { r.expires = now + ITEMS.pileLife; continue; }   // MP-08h-05: kept on a standing house's floor (or ruins still being written)
      if (r.cont.items.length) {   // a recorded sink: what decays with the remains leaves the world
        const itemDefs: Record<string, number> = {}; let gold = 0;
        for (const it of r.cont.items) { itemDefs[it.id] = (itemDefs[it.id] || 0) + it.qty; if (it.id === 'gold') gold += it.qty; }
        this.stats.groundDecayed++; this.stats.groundDecayedItems += r.cont.items.length; this.stats.groundDecayedGold += gold;
        try { this.onGroundSink({ realmId: r.realmId, id: r.id, kind: r.ship ? 'ship' : r.pile ? 'pile' : r.owner ? 'body' : 'corpse', items: r.cont.items.length, gold, itemDefs }); } catch { /* a listener never stops the decay */ }
        /* MP-02-04: a sink, written with the ground row that no longer holds it. Items in transit (a body or pile whose owner's
           write has not committed) are still the character's in the database and in the journal, so they leave from there */
        if (this.ledger) {
          const own = new Map<string, any[]>(), mine: any[] = [];
          for (const it of r.cont.items) { const t = this.settling.get(it.sid); if (t) { let l = own.get(t.by); if (!l) own.set(t.by, l = []); l.push(it); } else mine.push(it); }
          if (mine.length) { const g = goldIn(mine); this.ledger.ground(r.realmId, { op: 'decay', category: 'decay', gold: -g, moves: { [GROUND]: -g }, items: itemMoves(mine, r.id), detail: { remains: r.id, kind: r.ship ? 'ship' : r.pile ? 'pile' : r.owner ? 'body' : 'corpse' } }); }
          for (const [by, list] of own) { const g = goldIn(list); this.ledger.character(by, { realm: r.realmId, op: 'decay', req: null, category: 'decay', gold: -g, moves: { [GROUND]: -g }, items: itemMoves(list, r.id), detail: { remains: r.id, inTransit: true } }); }   // after its own drop or death row, in the same write
        }
      }
      this.removeRemains(r);
    }
  }
  /* the remains' contents changed: everyone in view gets the new list; an emptied pile goes */
  private remainsChanged(r: Remains) {
    r.cont.ver++;
    if (r.pile && !r.cont.items.length) { this.removeRemains(r); return; }
    this.tellRemains(r);
  }
  /* MP-03-03 (R-19): what lies in remains is told only to those looking into them. A watcher who is gone, a ghost, in another
     realm or beyond openReach (plus a step) stops watching and learns nothing more; everyone else in view hears only when the
     remains go from holding something to empty or back (the glint the game draws), never what. */
  private tellRemains(r: Remains) {
    const items = r.cont.items.map((it: any) => shownItem(this.SF, it)), full = items.length > 0, reach2 = (ITEMS.openReach + 1) ** 2;
    for (const id of [...r.watch]) {
      const v = this.actors.get(id);
      if (!v || !v.viewing || v.ghost || v.realmId !== r.realmId || !v.known.has(r) || (r.ship ? this.holdRefusal(v, r, false) !== null : (v.s.x - r.s.x) ** 2 + (v.s.y - r.s.y) ** 2 > reach2)) { r.watch.delete(id); continue; }   // UOR-6: a hold's watchers stay aboard by the hatch
      this.sink(v, 'remains', { nid: r.nid, full, items });
    }
    const one = this.groundOne(r), oneKey = one ? one[0] + ':' + one[1] : '';   // ground items: what a lone thing is, and how many
    if (full === r.fullSent && oneKey === (r.oneSent || '')) return; r.fullSent = full; r.oneSent = oneKey;
    const r2 = this.viewRadius * this.viewRadius;
    for (const v of this.actors.values()) if (v.viewing && !r.watch.has(v.characterId) && v.realmId === r.realmId && v.known.has(r) && (v.s.x - r.s.x) ** 2 + (v.s.y - r.s.y) ** 2 <= r2) this.sink(v, 'remains', one ? { nid: r.nid, full, one } : { nid: r.nid, full });
  }
  /* MP-03-03: a character looks into remains beside it (the same right as taking: its own body, or anyone's loot and piles) and
     from then on hears their contents while it stays within openReach. Changes nothing, so it is never saved or confirmed. */
  openRemains(characterId: string, nid: number | undefined): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Items are not available.';
    if (a.ghost) return 'Ghosts cannot handle items.';
    const r = nid !== undefined ? this.remains.get(nid) : undefined;
    if (!r || r.realmId !== a.realmId || !a.known.has(r)) return 'Those remains are gone.';
    if (r.ship) { const no = this.holdRefusal(a, r, false); if (no) return no; if (holdsKey(a.ch.pack.items, r.ship)) r.ship.used = this.now; }   // UOR-6: a ship's hold, from her deck by the hatch
    else if (Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) > ITEMS.openReach) return 'Move closer to look inside.';
    { const no = this.bodyRefusal(a, r); if (no) return no; }   // PvP: anyone may look into another character's body (full loot); a Greenhand only where it is lawful
    { const no = this.lootRefusal(a, r); if (no) return no; }   // the Greenhand loot rules
    r.watch.add(characterId);
    this.sink(a, 'remains', Object.assign({ nid: r.nid, full: r.cont.items.length > 0, items: r.cont.items.map((it: any) => shownItem(this.SF, it, a.characterId)), open: true }, r.chest ? { chest: true } : {}));
    return null;
  }
  /* after any change to a character's items: identities fixed, movement follows the weight, the owner gets the new inventory,
     others see the new look if a worn piece changed, and the items are saved (now, or with the next save for wear and arrows) */
  inventoryChanged(a: Actor, now: boolean, lookChanged = false, ground = false) {
    this.refreshInventory(a, lookChanged);
    if (now) { a.invDirty = false; this.onInventory(a, ground); } else a.invDirty = true;
  }
  /* everything inventoryChanged does but the save (MP-06-02: a completed trade saves both characters as one write) */
  private refreshInventory(a: Actor, lookChanged: boolean) {
    this.invSeq++;
    stamp(this.SF, allItems(a.ch));
    const g = a.ctx.ghost; a.ctx = Object.assign(MV.ctxFor(this.SF, a.ch), { ghost: g }); a.s.stam = Math.min(a.s.stam, a.ctx.stamMax);
    this.sink(a, 'inv', inventoryOf(a.ch, this.SF, a.characterId));
    if (lookChanged) { a.info = Object.assign({}, a.info, { equip: wornOf(a.ch) }); this.event(a.realmId, a.s.x, a.s.y, { k: 'look', t: a.nid, equip: a.info.equip }); }
    if (this.tradeBy.size) { const t = this.tradeBy.get(a.characterId); if (t) this.tradeRecheckOf(t, a); }   // MP-06-02: an offered item that left the backpack leaves the offer
  }
  private wornOut(a: Actor, worn: boolean, broke: any[]) {
    if (!worn) return; a.invDirty = true;
    if (broke.length) { for (const it of broke) this.sink(a, 'combat', { k: 'broke', t: a.nid, item: it.sid, itemDef: it.id }); this.inventoryChanged(a, true, true); }
  }
  /* item(): one item command from a character, validated by the shared rules. Returns a refusal reason or null.
     MP-02-04: a command that changed anything is one journal row, written with the character's items: what moved, and the
     gold that went between the character and the ground (a drop, a take). */
  item(characterId: string, cmd: { op: string; item?: string; into?: string; slot?: string; qty?: number; from?: number; on?: number; x?: number; y?: number; entry?: number; page?: number; text?: string }): string | null {
    const a = this.actors.get(characterId); if (!this.ledger || !a || !a.ch) return this.itemOp(characterId, cmd);
    const seq = this.invSeq, g0 = goldOf(this.SF, a.ch); this.moved = [];
    const why = this.itemOp(characterId, cmd);
    /* only what crosses the character's edge (a drop, a take) is journaled: equip, split and merge move nothing economic */
    const ground = cmd.op === 'drop' || cmd.op === 'take' || cmd.op === 'takeall' || cmd.op === 'stow';   // UOR-6: into a ship's hold
    if ((cmd.op === 'use' || cmd.op === 'learn' || cmd.op.startsWith('tome') || cmd.op === 'dyepour' || cmd.op === 'disguise') && this.invSeq !== seq && this.moved.length) {   // MP-05-03: what was used up leaves the economy (no gold); MP-05-06b: a scroll learned; UOR-1b: a rune into or out of a tome, scrolls bound in as charges
      this.ledger.character(characterId, { realm: a.realmId, op: 'item.' + cmd.op, moves: {}, items: this.moved, detail: cmd.on !== undefined ? { on: cmd.on } : {} });
    } else if (ground && this.invSeq !== seq) {
      const d = goldOf(this.SF, a.ch) - g0;
      const r = cmd.op !== 'drop' && cmd.from !== undefined ? this.remains.get(cmd.from) : undefined;
      this.ledger.character(characterId, { realm: a.realmId, op: 'item.' + cmd.op, moves: { [characterId]: d, [GROUND]: -d }, items: this.moved,
        detail: Object.assign({}, r ? { remains: r.id } : {}, why ? { partial: true } : {}) });
    }
    this.moved = [];
    return why;
  }
  private itemOp(characterId: string, cmd: { op: string; item?: string; into?: string; slot?: string; qty?: number; from?: number; on?: number; x?: number; y?: number; entry?: number; page?: number; text?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'Items are not available.';
    const SF = this.SF, EQ = SF.EQ, ch = a.ch, cap1 = (r: any) => { const m = String(r && r.reason || 'not possible'); return m.charAt(0).toUpperCase() + m.slice(1) + '.'; };
    if (a.ghost) return 'Ghosts cannot handle items.';
    const own = (sid?: string) => sid ? findSid(allItems(ch), sid) : null;
    const remainsNear = () => {
      const r = cmd.from !== undefined ? this.remains.get(cmd.from) : undefined;
      if (!r || r.realmId !== a.realmId) return { err: 'Those remains are gone.' };
      if (r.ship) { const no = this.holdRefusal(a, r, true); if (no) return { err: no }; }   // UOR-6: a ship's hold, from her deck by the hatch
      else if (Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) > ITEMS.reach) return { err: 'Move within 2 m.' };
      { const no = this.bodyRefusal(a, r); if (no) return { err: no }; }   // PvP: full loot (docs/design/PVP_LAW.md)
      { const no = this.lootRefusal(a, r); if (no) return { err: no }; }   // the Greenhand loot rules
      return { r };
    };
    switch (cmd.op) {
      case 'poison': return this.beginCoat(a, cmd.item, cmd.into);   // MP-05-02c: a poison potion on the weapon in hand or on food
      case 'decode': return this.decodeMap(a, cmd.item);   // MP-05-09f: a treasure map read with Cartography
      case 'dig': return this.beginDig(a, cmd.item);       // MP-05-09f: digging at a decoded map's spot
      case 'carve': return this.beginCarve(a, cmd.from);   // MP-05-04b: carving a creature's remains
      case 'learn': return this.learnScroll(a, cmd.item);  // MP-05-06b: a spell scroll into the spellbook
      case 'dyepour': case 'dye': case 'undye': return this.dyeOp(a, cmd.op, cmd.item, cmd.into);   // UOR-1c: dye tubs
      case 'kegfill': case 'kegdraw': return this.kegOp(a, cmd.op, cmd.item, cmd.into, cmd.qty);   // CRAFT-09: potion kegs
      case 'disguise': case 'undisguise': return this.disguiseOp(a, cmd.op, cmd.item);   // SBX-6: disguise kits
      case 'bookwrite': case 'booktitle': case 'booksign': return this.bookOp(a, cmd.op, cmd.item, cmd.page, cmd.text);   // UOR-9b: writable books
      case 'tomeadd': case 'tomeout': case 'tomecharge': return this.tomeOp(a, cmd.op, cmd.item, cmd.into, cmd.entry);   // UOR-1b: rune tomes
      case 'armslore': case 'taste': return this.itemLore(a, cmd.op, cmd.item);   // MP-05-08d: Arms Lore, Taste Identification
      case 'appraise': return this.appraiseStart(a, cmd.item);   // MP-05-08d: Item Identification
      case 'equip': {
        const it = own(cmd.item); if (!it) return 'That item is gone.';
        { const no = this.swornEquipRefusal(a, it, cmd.slot); if (no) return no; }   // BW-08: sworn gear is the side's, within the rank's cap
        const r = EQ.equipItem(ch, { uid: it.uid, slot: cmd.slot }); if (!r.ok) return cap1(r);
        this.inventoryChanged(a, true, true); return null;
      }
      case 'unequip': {
        if (!cmd.slot || !Object.hasOwn(EQ.SLOT, cmd.slot)) return 'No such slot.';
        const r = EQ.unequipItem(ch, { slot: cmd.slot }); if (!r.ok) return cap1(r);
        this.inventoryChanged(a, true, true); return null;
      }
      case 'drop': {
        const it = own(cmd.item); if (!it) return 'That item is gone.'; const worn = Object.values(ch.equip).includes(it);
        /* ground items (owner 2026-12-19, src/rules.js SF.GROUND): every drop lies by itself as the thing it is, never folded into a
           heap; it is set down on a small spiral round the dropper's feet (n: what of theirs already lies there), on standing ground */
        let pile: Remains | null = null, lying = 0, n = 0;
        for (const r of this.remains.values()) if (r.pile && r.realmId === a.realmId) { lying += r.cont.items.length; if (r.pk === 'drop' && Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) < ITEMS.pileJoin) n++; }
        const T = this.terrain ? this.worldOf(a.realmId) : null, put: number[] = SF.GROUND.place(a.s.x, a.s.y, n, (x: number, y: number) => !T || COL.canStand(T, x, y));
        if (lying >= ITEMS.maxPileItems) return 'There is no room left on the ground.';
        /* MP-02-02 follow-up: one character cannot keep the realm's drop limit full by itself (each drop also renews its pile) */
        const recent = (this.dropsBy.get(a.characterId) || []).filter(t => t > this.now - ITEMS.pileLife);
        if (recent.length >= ITEMS.dropsPerLife) { this.dropsBy.set(a.characterId, recent); return 'You have left enough lying about. Wait a while before dropping more.'; }
        let dropped: any = null;
        const res = EQ.dropItem(ch, { uid: it.uid, qty: cmd.qty }, (out: any) => {
          dropped = out;
          pile = this.addRemains(a.realmId, { name: 'dropped items', items: [out], x: put[0], y: put[1], sect: 0, life: ITEMS.pileLife, pile: true, pk: 'drop' });
          return true;
        });
        /* MP-01-04: the rules catch an exception in their own transaction and put the pack back, but the pile already holds the
           item: thrown on, so the command's undo takes it off the ground again (never in both places) */
        if (!res.ok) { if (dropped) throw new Error('a drop was placed on the ground, then refused: ' + res.reason); return cap1(res); }
        stamp(this.SF, pile!.cont.items, new Set(allItems(ch).map((i: any) => i.sid)));   // a split-off stack gets its own id
        recent.push(this.now); this.dropsBy.set(a.characterId, recent);
        this.inTransit(a.characterId, [dropped]);   // MP-02-03: still the dropper's until the dropper's write commits
        this.moved = itemMoves([dropped], a.characterId, pile!.id);
        this.inventoryChanged(a, true, worn, true); this.remainsChanged(pile!); return null;   // the pile and the dropper's items: one transaction (rule 7)
      }
      case 'take': case 'takeall': {
        const n = remainsNear(); if (n.err) return n.err; const r = n.r!;
        r.watch.add(a.characterId);   // MP-03-03: one who takes from it sees what is left (it held a UUID it could only have been shown)
        const all = cmd.op === 'takeall' ? r.cont.items.slice() : [findSid(r.cont.items, cmd.item || '')].filter(Boolean);
        if (!all.length) return cmd.op === 'takeall' ? 'Nothing left to take.' : 'That item is gone.';
        /* MP-02-03: what someone else has only just put down is theirs until their write commits (a few milliseconds) */
        /* MP-02-06 review: a stack part of which someone else took and has not written yet waits too, so one id is never saved with
           two takers (the second taker's write would carry the id while the first's part is still only on the saved ground) */
        const takenBy = new Set<string>(); for (const t of this.taken.values()) if (t.by !== a.characterId) takenBy.add(t.item.sid);
        const mine = (it: any) => { const t = this.settling.get(it.sid); return (!t || t.by === a.characterId) && !takenBy.has(it.sid); };
        const list = all.filter(mine), busy = all.length - list.length;
        if (!list.length) return 'That was only just put down. Try again in a moment.';
        let took = 0, why = busy ? 'Some of it was only just put down. Try again in a moment.' : '', part = '';
        /* launch QA 12-17: a stack too heavy to lift whole gives the most of it that fits (EQ.pickupMost), so a dead or released pack
           animal's merged load comes up in trips; Take all no longer stops at a refusal: every stack that fits whole first, in order (a
           light valuable behind a heavy stack is not left), then the most of each one still there (src/equipment.js EQ.takeAll) */
        const takeOne = (it: any, q: number | undefined, most: boolean) => {
          const before = it.qty, copy = this.trackTransit ? structuredClone(it) : null, res = (most ? EQ.pickupMost : EQ.pickupItem)(ch, r.cont, q === undefined ? { uid: it.uid } : { uid: it.uid, qty: q });
          if (!res.ok) return res;
          took++; const n = r.cont.items.includes(it) ? before - it.qty : before;
          this.moved.push({ sid: copy ? copy.sid : it.sid, def: it.id, qty: n, from: r.id, to: a.characterId });
          if (copy) this.tookInTransit(a.characterId, r, copy, n);   // MP-02-06: still on the saved ground until this write commits
          if (res.partial && cmd.op === 'take') part = 'You take ' + res.qty + ' of ' + res.asked + ': the rest is too heavy to carry.';
          return res;
        };
        if (cmd.op === 'take') { const res = takeOne(list[0], cmd.qty, true); if (!res.ok) why = cap1(res); }
        else {
          const refused: any[] = []; let first = '';
          for (const it of list) { const res = takeOne(it, undefined, false); if (!res.ok) { refused.push(it); if (!first) first = cap1(res); } }
          for (const it of refused) if (r.cont.items.includes(it)) takeOne(it, undefined, true);
          if (refused.some(it => r.cont.items.includes(it))) why = why || first;
        }
        if (took) { stamp(this.SF, allItems(ch), new Set(r.cont.items.map((i: any) => i.sid))); this.inventoryChanged(a, true, false, true); this.remainsChanged(r); this.lawLooted(a, r); }   // PvP: looting an innocent's body in its first SF.LOOT_RIGHTS s is a crime   // SF-QA-014: a part taken never shares an id with what stays on the ground
        return took ? (why && cmd.op === 'takeall' ? 'Some is left: ' + why : part || null) : why || 'Not possible.';
      }
      case 'split': {
        const it = own(cmd.item); if (!it || !ch.pack.items.includes(it)) return 'That item is not in your backpack.';
        const r = EQ.splitStack(ch.pack, { uid: it.uid, qty: cmd.qty }); if (!r.ok) return cap1(r);
        this.inventoryChanged(a, true); return null;
      }
      case 'merge': {
        const f = own(cmd.item), t = own(cmd.into); if (!f || !t) return 'That item is gone.';
        const r = EQ.mergeStacks(ch.pack, { from: f.uid, into: t.uid }); if (!r.ok) return cap1(r);
        this.inventoryChanged(a, true); return null;
      }
      case 'open': return this.openRemains(characterId, cmd.from);   // MP-03-03: looks, moves nothing
      case 'stow': return this.holdStow(a, cmd.from, cmd.item, cmd.qty);   // UOR-6: into a ship's hold
      case 'use': return this.useItem(a, cmd.item, cmd.on, cmd.x !== undefined && cmd.y !== undefined ? { x: cmd.x, y: cmd.y } : undefined);   // MP-05-03: a bandage, a potion, food; MP-05-03b: a thrown flask
      case 'mergeall': { const n = EQ.mergeAll(ch.pack); if (n) this.inventoryChanged(a, true); return n ? null : 'Nothing to merge.'; }
      default: return 'Unknown item command.';
    }
  }
  /* ---------- using things: bandages, potions, food (MP-05-03, server/src/world/use.ts) ---------- */
  private useOf(characterId: string) { let u = this.uses.get(characterId); if (!u) { u = newUse(); this.uses.set(characterId, u); } return u; }
  /* the patient as SF.firstAidCheck sees it (game.js patientState): a character, alive or a ghost */
  private patientOf(t: Actor) { const u = this.uses.get(t.characterId); return { ghost: t.ghost, poisoned: !!(u && u.poison), hp: Math.ceil(t.hp), max: this.SF.maxHp(t.ch), isPlayer: true }; }
  private sightOf(a: Actor, t: Actor) { const p = this.populations.get(a.realmId); return !p || p.los(a.s.x, a.s.y, t.s.x, t.s.y); }
  /* one of the named stack is used up (the stack the player chose, as game.js eat with a uid) */
  private useUp(a: Actor, it: any) {
    const pack = a.ch.pack; this.moved.push({ sid: it.sid, def: it.id, qty: 1, from: a.characterId });
    if (it.qty > 1) it.qty--; else pack.items.splice(pack.items.indexOf(it), 1);
    pack.ver = (pack.ver || 0) + 1;
  }
  private poisonOn(a: Actor, tier: number) {
    const u = this.useOf(a.characterId); if (u.immune > this.now) return;   // game.js applyPoison: a second's immunity after a cure
    const p = this.SF.poisonOnto(u.poison, tier, this.now); if (!p) return;
    u.poison = p; this.sink(a, 'combat', { k: 'use', id: 'poison', ph: 'poisoned', tier, msg: 'You are poisoned!' });
  }
  /* item { op: 'use' }: game.js firstAid / useConsumable / eat on the server's own item. Returns a refusal reason or null. */
  private useItem(a: Actor, sid: string | undefined, on: number | undefined, at?: { x: number; y: number }): string | null {
    const SF = this.SF, ch = a.ch, now = this.now;
    const it = sid ? findSid(ch.pack.items, sid) : null; if (!it) return 'That item is not in your backpack.';
    if (it.id === 'wick' && !at && on === undefined) return this.lightBeacon(a, it);   // MP-05-10c
    const kind = useKind(SF, it.id); if (!kind) return 'You cannot use that.';
    const had = this.uses.get(a.characterId), u = this.useOf(a.characterId);
    const keep = { hp: a.hp, mana: a.mana, stam: a.s.stam, u: structuredClone(u), flasks: this.flasks.length };   // MP-01-04: the command undo restores the items; this, the rest
    if (at && !(kind === 'potion' && SF.CONSUMABLES[it.id] && SF.CONSUMABLES[it.id].blast)) { if (!had) this.uses.delete(a.characterId); return 'Only a flask is thrown.'; }
    try {
      if (kind === 'bandage' && on !== undefined && this.rescueOf(a.realmId)?.patient(on)) {   // ROAD_RESCUE: a hurt passer-by
        const no = this.tendRoad(a, it, u, this.rescueOf(a.realmId)!.patient(on)!); if (no) { if (!had) this.uses.delete(a.characterId); return no; }
      } else if (kind === 'bandage') {
        let t: Actor = a;
        if (on !== undefined && on !== a.nid) { const o = this.byNid.get(on); if (!o || o.kind !== 'player' || o.realmId !== a.realmId || !o.ch || o.hidden) return 'Bandages treat you or another character. Choose one first.'; t = o; }
        const self = t === a, d = self ? 0 : Math.max(0, Math.hypot(t.s.x - a.s.x, t.s.y - a.s.y) - USE.reachLag);
        const c = SF.firstAidCheck(this.patientOf(t), { self, dist: d, bandages: SF.count(ch.pack, 'bandage'), busy: !!(u.band && u.band.healer === a.nid) });
        if (!c.ok) return c.reason;
        if (!self && !this.sightOf(a, t)) return 'You cannot reach your patient from here.';
        if (!self) { const no = this.ghAid(a, t); if (no) return no; }   // owner 2026-12-17: a Greenhand tends no grey or red
        this.useUp(a, it);
        u.band = { id: (u.band ? u.band.id : 0) + 1, healer: a.nid, on: t.nid, self, kind: c.kind, t0: now, t1: now + c.time, slips: 0 }; u.hp = a.hp;
        const who = self ? 'yourself' : t.info.name;
        this.sink(a, 'combat', { k: 'use', id: 'bandage', ph: 'begin', kind: c.kind, dur: c.time, t: t.nid, msg: `You begin applying a ${FA_WORD[c.kind]} to ${who} (${c.time} s).` });
        if (!self) this.sink(t, 'combat', { k: 'use', id: 'bandage', ph: 'tended', kind: c.kind, dur: c.time, a: a.nid, msg: `${shownName(a.mg as Guise, a.info.name)} begins to tend to you.` });
      } else if (kind === 'potion' && SF.CONSUMABLES[it.id].blast) {   // MP-05-03b: the cinder flask (game.js throwFlask)
        const c = SF.CONSUMABLES[it.id], no = (why: string) => { if (!had) this.uses.delete(a.characterId); return why; };
        if (!at) return no('Choose the ground to throw the ' + String(c.n).toLowerCase() + ' at.');
        const why = potionRefusal(SF, it.id, u, now); if (why) return no(why);
        if (Math.hypot(at.x - a.s.x, at.y - a.s.y) > USE.throwRange + USE.reachLag) return no('Too far to throw.');
        const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, at.x, at.y)) return no('You cannot throw it there.');
        this.useUp(a, it); u.gap = now + SF.CONSUME_GAP; u.cd[c.fam] = now + c.cd;
        const f: Flask = { by: a.characterId, nid: a.nid, realm: a.realmId, x: at.x, y: at.y, r: c.radius, dmg: flaskDamage(c, SF.SK.value(ch, 'alchemy')), at: now + c.fuse };
        this.flasks.push(f);
        this.sink(a, 'combat', { k: 'use', id: it.id, ph: 'done', cd: c.cd, msg: 'You throw the ' + String(c.n).toLowerCase() + '.' });
        this.event(a.realmId, a.s.x, a.s.y, { k: 'flask', a: a.nid, x: rnd2(at.x), y: rnd2(at.y), r: c.radius, fuse: c.fuse });
      } else if (kind === 'potion') {
        const c = SF.CONSUMABLES[it.id], why = potionRefusal(SF, it.id, u, now) || (c.cure && SF.ALCH.cureOf(c, u.poison) === 'weak' ? SF.ALCH.WEAK : null); if (why) { if (!had) this.uses.delete(a.characterId); return why; }
        const mul = SF.ALCH.mult(it, c);   // CRAFT-09 (src/alchemy.js): an exceptional heal, refresh or mana potion restores +5 %, read before it is spent
        this.useUp(a, it); u.gap = now + SF.CONSUME_GAP; u.cd[c.fam] = now + c.cd;
        let amt = 0, msg = 'You drink the ' + String(c.n).toLowerCase() + '.';
        if (c.heal) { const b = a.hp; a.hp = Math.min(SF.maxHp(ch), a.hp + c.heal * mul * SF.PROC.healMul(a, now)); amt = Math.round(a.hp - b); }   // a Deep Wound (MP-05-02) halves healing, as offline
        if (c.stam) a.s.stam = Math.min(a.ctx.stamMax, a.s.stam + c.stam * mul);
        if (c.mana) a.mana = Math.min(SF.maxMana(ch), a.mana + c.mana * mul);
        if (c.stat) { applyStats(SF, a.mg, [c.stat], c.amt, now + c.dur); this.restat(a, true); }   // CRAFT-09 elixirs: one strongest boon per stat (MG.applyStatMod), so never on top of a spell
        if (c.night) { const g = a.mg as Sight; g.night = Math.max(g.night || 0, now + c.night); this.restat(a, true); }   // CRAFT-09 night sight potion (provisions.ts Sight)
        if (c.cure && u.poison) { u.poison = null; u.immune = now + 1; msg = 'The antidote clears the poison.'; this.event(a.realmId, a.s.x, a.s.y, { k: 'cured', a: a.nid, t: a.nid }); }
        a.dirty = true;
        this.sink(a, 'combat', { k: 'use', id: it.id, ph: 'done', amt: amt || undefined, cd: c.cd, msg });
        if (amt) this.event(a.realmId, a.s.x, a.s.y, { k: 'heal', a: a.nid, t: a.nid, amt, hp: Math.ceil(a.hp) });
      } else {
        const lvl = Math.min(4, Math.max(0, Math.floor(+it.poison || 0)));
        const fedFor = USE.fedFor * (SF.fedFor(it) / SF.FED_FOR);   // CRAFT-03: exceptional food lasts longer (SF.QPROFILE)
        this.useUp(a, it); u.fed = now + fedFor;
        this.sink(a, 'combat', { k: 'use', id: it.id, ph: 'done', fed: fedFor, msg: 'You eat. Out of combat you recover health faster for 5 minutes.' });
        if (lvl) { this.poisonOn(a, lvl); this.sink(a, 'combat', { k: 'use', id: it.id, ph: 'note', msg: 'The food tastes strange…' }); }
      }
      this.inventoryChanged(a, true);
      return null;
    } catch (e) { a.hp = keep.hp; a.mana = keep.mana; a.s.stam = keep.stam; this.flasks.length = keep.flasks; if (had) this.uses.set(a.characterId, keep.u); else this.uses.delete(a.characterId); throw e; }
  }
  /* MP-05-10c (game.js useBeacon): a dry wick used at the Shore Beacon lights it for this character's A Light for the Quay —
     the wick used up and the step counted in one write */
  private lightBeacon(a: Actor, it: any): string | null {
    const why = beaconRefusal(this.SF, this.quests, a.ch, a.s.x, a.s.y); if (why) return why;
    this.useUp(a, it); this.questHappened(a, { type: 'beacon' }, true);
    this.inventoryChanged(a, true);
    return null;
  }
  /* MP-05-03b: a cinder flask bursts (game.js throwFlask): every creature within its radius takes the burst (credited to the
     thrower while it is still in the realm), the thrower half when standing in it; never another character */
  private flaskStep() {
    const now = this.now, due = this.flasks.filter(f => f.at <= now); if (!due.length) return;
    this.flasks = this.flasks.filter(f => f.at > now);
    for (const f of due) {
      const a = this.actors.get(f.by), by = a && a.realmId === f.realm ? a : null, p = this.populations.get(f.realm);
      this.event(f.realm, f.x, f.y, { k: 'boom', a: f.nid, x: rnd2(f.x), y: rnd2(f.y), r: f.r });
      if (p) { const cs: Creature[] = []; this.host.creaturesNear(f.realm, f.x, f.y, f.r, b => { const c = b as Creature; if (!c.dead && !this.petSpared(by, c) && Math.hypot(c.s.x - f.x, c.s.y - f.y) <= f.r) cs.push(c); }); for (const c of cs) this.woundCreature(by, p, c, f.dmg, 'flask'); }
      /* the PvP law, part 3b: another character caught in the burst takes the whole blast, as a creature does (game.js throwFlask;
         the thrower half), and it is the thrower's attack under the law (never a Greenhand; one who left the world blames no one) */
      for (const o of this.othersNear(by || null, f.realm, f.x, f.y, f.r, false, true)) {
        if (o === by) continue; this.lawTouch(by, o);
        this.event(o.realmId, o.s.x, o.s.y, { k: 'hit', a: by ? by.nid : undefined, t: o.nid, dmg: f.dmg, hp: Math.max(0, Math.ceil(o.hp - f.dmg)), why: 'flask' });
        this.damagePlayer(o, f.dmg, by ? shownName(by.mg as Guise, by.info.name) : 'a cinder flask', by);
      }
      if (by) for (const h of this.sideGuardsNear(by, f.x, f.y, f.r)) if (this.bannerGuardOf(by.realmId, h.g.nid)) this.guardHurt(by, h, f.dmg, { k: 'hit', why: 'flask' });   // BW-07: a side's hired guards, from its sworn enemies
      if (by && by.ch && !by.ghost && Math.hypot(by.s.x - f.x, by.s.y - f.y) <= f.r) {
        const own = Math.round(f.dmg / 2);
        this.event(by.realmId, by.s.x, by.s.y, { k: 'hit', a: by.nid, t: by.nid, dmg: own, hp: Math.max(0, Math.ceil(by.hp - own)), why: 'flask' });
        this.damagePlayer(by, own, 'own flask');
      }
    }
  }
  /* MP-05-03b: hotbar { slots } (protocol-checked): the page's hotbar, kept on the actor and written with the next position save.
     An item or a spell the game does not know becomes an empty slot; an action is the page's own (its abilities), kept as named. */
  setHotbar(characterId: string, slots: ({ k: string; id: string; ref?: string } | null)[], locks?: { str: string; dex: string; int: string }): string | null {
    const a = this.actors.get(characterId); if (!a) return 'Not in the world.';
    if (locks) { a.locks = { str: locks.str, dex: locks.dex, int: locks.int }; if (a.ch) a.ch.statLocks = { ...a.locks }; }   // read by every skill use (SF.SK, ctx.locks)
    const SF = this.SF, own = (id: string) => !!SF && Object.hasOwn(SF.ITEMS, id), uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const known = (s: { k: string; id: string; ref?: string }) => !SF || (s.k === 'item' ? own(s.id) : s.k === 'eq' ? own(s.id) && !!SF.ITEMS[s.id].slot && typeof s.ref === 'string' && uuid.test(s.ref) : s.k === 'spell' ? !!((SF.SPELL && SF.SPELL[s.id]) || (SF.MAGERY && SF.MAGERY.SPELL && SF.MAGERY.SPELL[SF.MAGERY.translate(String(s.id))])) : true);
    /* controls C7: { k: 'eq', id, ref } is a shortcut to one item (ref, its item id). Kept as written and never acted on here: a press is an
       ordinary item equip, which looks for ref in this character's own backpack, so a stale or foreign ref is refused there */
    a.hotbar = slots.map(s => s && known(s) ? (s.k === 'eq' ? { k: 'eq', id: s.id, ref: String(s.ref) } : { k: s.k, id: s.id }) : null); a.dirty = true;
    return null;
  }
  /* each tick, for a character with something going on: a slip when a blow landed, poison, a bandage that is done */
  private useStep(a: Actor) {
    const u = this.uses.get(a.characterId); if (!u) return; const SF = this.SF, now = this.now;
    if (u.band && u.band.healer !== a.nid) u.band = null;   // a new connection: the application ended with the old one
    if (a.ghost) { u.band = null; u.poison = null; u.hp = -1; if (idle(u, now)) this.uses.delete(a.characterId); return; }   // death ends both (game.js playerDies)
    if (u.band && u.hp >= 0 && a.hp < u.hp - 1e-9) {   // game.js slipBandage: any damage to the healer while it works
      u.band.slips++; this.sink(a, 'combat', { k: 'use', id: 'bandage', ph: 'slip', slips: u.band.slips, msg: u.band.slips === 1 ? 'Your fingers slip!' : undefined });
    }
    if (u.poison && now >= u.poison.next) {
      const p = u.poison; p.next = now + SF.POISON_GAP; const dmg = SF.POISON[p.tier] || 0;
      this.event(a.realmId, a.s.x, a.s.y, { k: 'poison', t: a.nid, dmg, hp: Math.max(0, Math.ceil(a.hp - dmg)) });
      this.damagePlayer(a, dmg, 'poison');
      if (a.ghost) { u.poison = null; u.band = null; u.hp = -1; return; }
      if (u.poison && --u.poison.ticks <= 0) { u.poison = null; this.sink(a, 'combat', { k: 'use', id: 'poison', ph: 'poisonfades', msg: 'The poison wears off.' }); }
    }
    u.hp = a.hp;
    if (u.band && now >= u.band.t1) this.finishBandage(a, u);
    if (idle(u, now)) this.uses.delete(a.characterId);
  }
  /* ROAD_RESCUE (rescue.ts): the same treatment for a hurt passer-by: the bandage, its time, the slips, the chance, what it heals and
     what it teaches are the ones for another character */
  private roadState(h: Hurt) { return { ghost: false, poisoned: false, hp: Math.ceil(h.fr.hp), max: h.fr.max, isPlayer: false }; }
  private roadReach(a: Actor, h: Hurt) { const p = this.populations.get(a.realmId); return !p || p.los(a.s.x, a.s.y, h.f.s.x, h.f.s.y); }
  private tendRoad(a: Actor, it: any, u: UseState, h: Hurt): string | null {
    const SF = this.SF, d = Math.max(0, Math.hypot(h.f.s.x - a.s.x, h.f.s.y - a.s.y) - USE.reachLag), who = Rescue.nameOf(h.f);
    const c = SF.firstAidCheck(this.roadState(h), { self: false, dist: d, bandages: SF.count(a.ch.pack, 'bandage'), busy: !!(u.band && u.band.healer === a.nid) });
    if (!c.ok) return c.reason; if (!this.roadReach(a, h)) return 'You cannot reach your patient from here.';
    this.useUp(a, it);
    u.band = { id: (u.band ? u.band.id : 0) + 1, healer: a.nid, on: h.f.nid, self: false, kind: c.kind, t0: this.now, t1: this.now + c.time, slips: 0 }; u.hp = a.hp;
    this.sink(a, 'combat', { k: 'use', id: 'bandage', ph: 'begin', kind: c.kind, dur: c.time, t: h.f.nid, msg: `You begin applying a bandage to ${who} (${c.time} s).` });
    return null;
  }
  private finishRoad(a: Actor, b: NonNullable<UseState['band']>, h: Hurt, tell: (msg: string, x?: object) => void) {
    const SF = this.SF, K = SF.SK, ch = a.ch, who = Rescue.nameOf(h.f), t = h.f.nid;
    if (Math.hypot(h.f.s.x - a.s.x, h.f.s.y - a.s.y) > SF.FIRST_AID.range + USE.reachLag || !this.roadReach(a, h)) return tell(`${who} moved out of reach; the bandage is wasted.`);
    if (h.fr.hp >= h.fr.max) return tell(`${who} no longer needs treatment.`);   // somebody else was quicker
    this.questHappened(a, { type: 'bandage', kind: b.kind });
    const r = SF.firstAidResolve({ kind: 'heal', heal: K.value(ch, 'healing'), ana: K.value(ch, 'anatomy'), slips: b.slips, missing: h.fr.max - h.fr.hp }, this.crng);
    const learned: Learned[] = [], ctx = { rng: this.crng, now: this.now, target: 'f' + t, locks: ch.statLocks };
    if (r.chance > 0) { for (const k of ['healing', 'anatomy']) { const bf = { str: ch.str, dex: ch.dex, int: ch.int }; note(SF, ch, bf, k, K.check(ch, k, USE.learnWindow[0], USE.learnWindow[1], ctx).learn, learned); } this.learned(a, learned); }
    const sl = slipNote(b.slips); if (!r.success) return tell(`You fail to stop the bleeding${sl}.`, { t });
    const amt = this.rescueOf(a.realmId)!.heal(h, r.amount, shownName(a.mg as Guise, a.info.name));
    this.event(h.f.realmId, h.f.s.x, h.f.s.y, { k: 'heal', a: a.nid, t, amt, hp: Math.ceil(h.fr.hp) });
    return tell(`You heal ${who} for ${amt} HP${sl}.`, { t, amt });
  }
  /* game.js finishFirstAid: the patient is checked again, then the treatment is resolved and teaches */
  private finishBandage(a: Actor, u: UseState) {
    const SF = this.SF, b = u.band!; u.band = null;
    const o = b.self ? a : this.byNid.get(b.on), t = o && o.kind === 'player' && o.ch && o.realmId === a.realmId ? o : null;
    const tell = (msg: string, x: object = {}) => this.sink(a, 'combat', Object.assign({ k: 'use', id: 'bandage', ph: 'done', kind: b.kind, msg }, x));
    if (!t) { const h = b.self ? null : this.rescueOf(a.realmId)?.patient(b.on); return h ? this.finishRoad(a, b, h, tell) : tell('Your patient is gone; the bandage is wasted.'); }
    const who = b.self ? 'yourself' : t.info.name, Who = capFirst(who);
    if (!b.self && this.ghAid(a, t)) return tell(GH.LINES.aid);   // the patient turned grey or red while being tended: the bandage is wasted
    if (!b.self && (Math.hypot(t.s.x - a.s.x, t.s.y - a.s.y) > SF.FIRST_AID.range + USE.reachLag || !this.sightOf(a, t))) return tell(`${Who} moved out of reach; the ${FA_WORD[b.kind]} is wasted.`);
    const st = this.patientOf(t), now = SF.firstAidKind(st);
    if (now !== b.kind) return tell(b.kind === 'res' ? `${Who} is no longer a ghost.` : now === 'res' ? `${Who} died before you finished.` : now === 'cure' ? `${Who} was poisoned before you finished; this bandage was for wounds.` : now === 'heal' ? 'The poison is already gone; this bandage was for poison.' : `${Who} no longer needs treatment.`);
    this.questHappened(a, { type: 'bandage', kind: b.kind });   // Stage 4 (game.js finishFirstAid): a treatment carried through counts for Binding Wounds
    const ch = a.ch, real = b.kind !== 'heal', K = SF.SK;
    const heal = real ? K.base(ch, 'healing') : K.value(ch, 'healing'), ana = real ? K.base(ch, 'anatomy') : K.value(ch, 'anatomy');   // cure and resurrection: the 60/60 and 80/80 thresholds read real skill
    const r = SF.firstAidResolve({ kind: b.kind, heal, ana, slips: b.slips, missing: st.max - st.hp }, this.crng);
    if (r.chance > 0) {   // each real treatment teaches (game.js: skillCheck 0-120 on Healing and Anatomy)
      const learned: Learned[] = [], ctx = { rng: this.crng, now: this.now, target: 'p' + t.nid, locks: ch.statLocks };
      for (const k of ['healing', 'anatomy']) { const bf = { str: ch.str, dex: ch.dex, int: ch.int }; note(SF, ch, bf, k, K.check(ch, k, USE.learnWindow[0], USE.learnWindow[1], ctx).learn, learned); }
      this.learned(a, learned);
    }
    const sl = slipNote(b.slips), told = (m: string) => { if (!b.self) this.sink(t, 'combat', { k: 'use', id: 'bandage', ph: 'done', kind: b.kind, a: a.nid, msg: m }); };
    if (b.kind === 'heal') {
      if (!r.success) return tell(`You fail to stop the bleeding${sl}.`, { t: t.nid });
      const before = t.hp; t.hp = Math.min(st.max, t.hp + Math.max(1, Math.round(r.amount * SF.PROC.healMul(t, this.now)))); t.dirty = true; const amt = Math.round(t.hp - before);
      this.event(t.realmId, t.s.x, t.s.y, { k: 'heal', a: a.nid, t: t.nid, amt, hp: Math.ceil(t.hp) });
      told(`${shownName(a.mg as Guise, a.info.name)} heals you for ${amt} HP.`);
      return tell(r.note === 'barely' ? `You apply the bandage, but it barely helps${sl}.` : `You heal ${who} for ${amt} HP${sl}.`, { t: t.nid, amt });
    }
    if (b.kind === 'cure') {
      if (r.note === 'unskilled') return tell('Curing poison needs 60 Healing and 60 Anatomy. The bandage does nothing.');
      if (!r.success) return tell(`You fail to cure the poison${sl}.`, { t: t.nid });
      const tu = this.uses.get(t.characterId); if (tu) { tu.poison = null; tu.immune = this.now + 1; }
      this.event(t.realmId, t.s.x, t.s.y, { k: 'cured', a: a.nid, t: t.nid });
      told(`${shownName(a.mg as Guise, a.info.name)} cures you of poison.`);
      return tell(`You cure ${who} of poison${sl}.`, { t: t.nid });
    }
    if (r.note === 'unskilled') return tell('Resurrection needs 80 Healing and 80 Anatomy. The ghost stays a ghost.');
    if (!r.success) return tell(`You fail to bring ${who} back${sl}.`, { t: t.nid });
    this.restore(t, shownName(a.mg as Guise, a.info.name));
    return tell(`You bring ${who} back to life${sl}.`, { t: t.nid });
  }
  /* a ghost restored where it stands (a bandage, MP-05-03), as at a shrine: 25 % health, 20 % stamina and mana */
  private restore(a: Actor, by: string) {
    const SF = this.SF; a.ghost = false; a.ctx = Object.assign({}, a.ctx, { ghost: false });
    this.lawRestored(a);   // PvP: a murderer's penalty, and the report is over
    a.hp = Math.ceil(SF.maxHp(a.ch) * .25); a.s.stam = Math.ceil(SF.maxStam(a.ch) * .2); a.mana = Math.ceil(SF.maxMana(a.ch) * .2); a.dirty = true; a.lastCombat = -99;
    this.event(a.realmId, a.s.x, a.s.y, { k: 'res', t: a.nid, name: shownName(a.mg as Guise, a.info.name), by });
  }
  /* ---------- gathering (MP-04-05 resource nodes, MP-05-04 mining, lumberjacking, foraging, fishing) ----------
     A client names a tile (gather { op: 'start' | 'survey' | 'stop', x, y }); the server checks it as game.js startGather /
     startSurvey does (a node or water there, within reach, the tool, the grade's skill minimum, stock left, not overweight) and
     starts the task. The character must stand still: moving ends it. When its time is up the stroke is resolved on the shared
     rules (server/src/world/gather.ts resolve) as one command (all or nothing, MP-01-04): the yield goes into the backpack within
     the carrying capacity, the tool wears, the skill may rise, the node loses a stroke, and the items are saved at once with one
     journal row (op 'gather.<skill>'). Then, like the offline game, the next stroke starts by itself while the character stays,
     the node lasts and nothing stops it. Everyone in view is told when a node is emptied or comes back (combat { k: 'node' }). */
  /* D-03: a realm's shop purses (null without the economy), keyed by the shop's post key */
  pursesOf(realmId: string): Purses | null {
    if (!this.eco) return null; const eco = this.eco;
    let p = this.purses.get(realmId); if (!p) this.purses.set(realmId, p = new Purses(() => this.shopPostsOf(realmId).map(x => x.key), () => this.now)); return p;   // MP-04-01d: the merchant's stall keeps a purse too
  }
  /* MP-04-01: a realm's living market (null without the economy, the rules or the clock) */
  marketOf(realmId: string): Market | null {
    if (!this.eco || !this.SF || !this.creatureOpts) return null; const clock = this.creatureOpts.clock;
    let m = this.markets.get(realmId); if (!m) this.markets.set(realmId, m = new Market(this.SF, this.creatureOpts.sim, this.eco, () => this.now, () => clock.dayMinutes * 60 / 24)); return m;
  }
  shopPosts(): Post[] { return this.eco ? this.eco.posts.filter(p => p.kind === 'shop') : []; }
  /* MP-04-01d: a realm's shop counters with the travelling merchant's stall (its shelf and purse are saved with the others) */
  shopPostsOf(realmId: string): Post[] { const m = this.folk.get(realmId)?.merchant; return m && this.eco ? this.shopPosts().concat([m.stall]) : this.shopPosts(); }
  /* MP-04-01d: the counter at nid: a keeper at its post, or the travelling merchant at his stall (his body is the counter: it moves
     with him; whether it is open is asked on every command, Merchant.stallShut) */
  private stallKeepers = new Map<string, Keeper>();
  keeperAt(realmId: string, nid: number): Keeper | null {
    const k = this.keepers.get(nid); if (k) return k.realmId === realmId ? k : null;
    const m = this.folk.get(realmId)?.merchant; if (!m || !this.eco || m.tobin.nid !== nid) return null;
    let sk = this.stallKeepers.get(realmId);
    if (!sk || sk.nid !== nid) this.stallKeepers.set(realmId, sk = { kind: 'npc', nid, realmId, s: m.tobin.s, speed: 0, changed: false, cell: -1, slot: -1, post: m.stall });
    sk.s = m.tobin.s; return sk;
  }
  nodesOf(realmId: string): Nodes | null {
    if (!this.res || !this.SF) return null;
    let n = this.nodes.get(realmId); if (!n) this.nodes.set(realmId, n = new Nodes(this.res, this.SF)); return n;
  }
  private spot(x: unknown, y: unknown): Spot | null {
    const w = this.terrain!.world; return spotAt(this.res!, (tx, ty) => COL.tileAt(w, tx, ty), x as number, y as number, true);
  }
  gather(characterId: string, cmd: { op: string; x?: number; y?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.gatherOn) return 'Gathering is not available.';
    if (cmd.op === 'stop') { if (a.task) this.endTask(a, null); return null; }
    if (a.ghost) return 'Ghosts cannot gather.';
    if (cmd.op === 'camp') return this.campUse(a);   // MP-05-05b: game.js campUse
    const s = this.spot(cmd.x, cmd.y); if (!s) return 'There is nothing to gather there.';
    if (cmd.op === 'survey' && s.skill !== 'mining' && s.skill !== 'lumberjacking') return 'There is nothing to survey there.';
    if (Math.hypot(s.x + .5 - a.s.x, s.y + .5 - a.s.y) > reachOf(s) + GATHER.slack) return `Move within ${reachOf(s)} m.`;
    const nodes = this.nodesOf(a.realmId)!, st = s.skill === 'fishing' ? null : nodes.stock(s, this.now, this.rng);
    const bank = cmd.op === 'survey' ? null : nodes.bank(s, this.now, this.rng);   // the square's shared bank (SF.BANK)
    const why = cmd.op === 'survey' ? refuseSurvey(this.SF, a.ch, s, st!) : refuseStart(this.SF, a.ch, s, st, this.pickLent(a, s), bank, this.now);
    if (cmd.op !== 'survey' && st && (!why || (st.n <= 0 && why === EXHAUSTED) || isBankDry(why))) nodes.crowd.worked(a.characterId, s, this.now);   // busy ground (regrowth.ts): one at a spent node or dry square still counts
    if (why) { if (a.task) this.endTask(a, null); return why; }
    if (a.craft) this.endCraft(a, null);   // MP-05-05: one task at a time (game.js P.task): a stroke replaces a batch
    if (a.coat) this.endCoat(a, null);   // MP-05-02c: so does applying poison
    this.startTask(a, cmd.op === 'survey' ? 'survey' : 'gather', s, 0);
    return null;
  }
  private get rng(): () => number { return this.crng; }
  private startTask(a: Actor, op: 'gather' | 'survey', s: Spot, wait: number) {
    const dur = op === 'survey' ? GATHER.surveyTime : this.SF.GATHER_TIME[s.skill];
    a.task = { op, spot: s, realm: a.realmId, t1: this.now + wait + dur, x0: a.s.x, y0: a.s.y };
    const st = s.skill === 'fishing' ? null : this.nodesOf(a.realmId)!.peek(s.x, s.y);
    this.sink(a, 'gather', Object.assign({ k: 'start', op, skill: s.skill, x: s.x, y: s.y, tier: s.tier, wait, dur }, st ? { node: { gen: st.gen, n: st.n, max: st.max } } : {}));
  }
  private endTask(a: Actor, why: string | null) { a.task = null; this.sink(a, 'gather', why ? { k: 'stop', reason: why } : { k: 'stop' }); }
  private gatherStep(a: Actor) {
    const t = a.task!; if (a.ghost || !a.ch || a.realmId !== t.realm) return this.endTask(a, null);
    if (Math.hypot(a.s.x - t.x0, a.s.y - t.y0) > GATHER.still) return this.endTask(a, null);   // still: walking half a tile away ends it (game.js task.still)
    if (this.now < t.t1) return;
    if (t.op === 'carve' || t.op === 'kindling') { a.task = null; return t.op === 'carve' ? this.carveStep(a, t) : this.kindlingStep(a); }   // MP-05-04b / MP-05-05b
    a.task = null; const s = t.spot, nodes = this.nodesOf(a.realmId)!;
    if (t.op === 'survey') {
      const st = nodes.stock(s, this.now, this.rng), why = refuseSurvey(this.SF, a.ch, s, st);
      if (why) return this.endTask(a, why);
      const bk = nodes.bank(s, this.now, this.rng);   // SF.BANK: what the square around still holds (the offline survey says the same)
      this.sink(a, 'gather', Object.assign({ k: 'survey', skill: s.skill, x: s.x, y: s.y, tier: s.tier }, survey(this.SF, a.ch, s, st), bk ? { ground: bk.n, groundLeft: bk.n > 0 || !bk.t ? 0 : Math.max(1, Math.ceil((bk.t - this.now) / 60)) } : {}));
      return;
    }
    let o: Outcome | null = null, why: string | null;
    try { why = this.command(a.characterId, () => { o = this.stroke(a, s); return o.ok ? null : o.why || null; }); }
    catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (!o) return this.endTask(a, why);   // undone (COMMAND_UNDONE)
    const r: Outcome = o; this.stats.strokes++;
    if (!r.ok) return this.endTask(a, r.why || null);
    this.sink(a, 'gather', { k: 'stroke', skill: r.skill, x: r.x, y: r.y, tier: s.tier, hit: r.hit ?? true, item: r.item ?? null, qty: r.qty ?? 0, mat: r.mat ?? null, rare: !!r.rare, q: r.q ?? 0,
      shards: r.shards ?? 0, shardsLost: !!r.shardsLost, broke: r.broke ? r.broke.def : null, full: r.full ? r.why : null, node: r.node ?? null, exhausted: !!r.exhausted, deep: r.deep ?? null });
    if (r.deep) this.deepAfter(a, r.deep);   // UOR-6d: the wreck's chest and the serpent are the world's
    /* the next stroke by itself (game.js finishStroke / finishGather: again) while the character stays, the node lasts and the rest allows */
    if (r.exhausted) return this.endTask(a, null);
    if (a.ghost || Math.hypot(s.x + .5 - a.s.x, s.y + .5 - a.s.y) > reachOf(s) + GATHER.slack) return this.endTask(a, null);
    const st = s.skill === 'fishing' ? null : nodes.stock(s, this.now, this.rng), no = refuseStart(this.SF, a.ch, s, st, this.pickLent(a, s), nodes.bank(s, this.now, this.rng), this.now);
    if (no) return this.endTask(a, no);
    this.startTask(a, 'gather', s, GATHER.again);
  }
  /* one stroke as a command: the character's items and skills change together, journaled and saved, or not at all */
  private stroke(a: Actor, s: Spot): Outcome {
    const nodes = this.nodesOf(a.realmId)!, st = s.skill === 'fishing' ? null : nodes.stock(s, this.now, this.rng);
    const sea = s.skill === 'fishing' && s.tier === DS.TIER ? this.seaOf(a) : null;   // UOR-6d
    if (st) nodes.crowd.worked(a.characterId, s, this.now);
    const bank = nodes.bank(s, this.now, this.rng);   // SF.BANK: the square's shared bank, its timer started by the cycle's first take
    const o = resolve(this.SF, a.ch, s, st, st ? nodes.refillNow(s, this.now) : 0, this.res!, this.rng, this.now, this.pickLent(a, s), sea, bank, bank && !bank.t ? nodes.bankRefillNow(s, this.now, this.rng) : 0);
    if (!o.ok) return o;
    if (o.learned.length) this.learned(a, o.learned);
    if (o.added.length || o.broke || o.removed) {
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'gather.' + s.skill, items: o.added.map(i => ({ def: i.def, qty: i.qty, to: a.characterId })).concat(o.broke ? [{ def: o.broke.def, qty: 1, sid: o.broke.sid, from: a.characterId } as any] : [], (o.removed || []).map(i => ({ def: i.def, qty: i.qty, sid: i.sid, from: a.characterId } as any))),
        detail: Object.assign({ x: s.x, y: s.y }, o.broke ? { broke: o.broke.def } : {}, o.deep ? { deep: o.deep.k } : {}) });
      if (o.item && o.qty && !(o.deep && o.deep.k === 'bottle')) this.questHappened(a, { type: 'harvest', skill: s.skill, mat: o.mat ?? null, qty: o.qty, x: s.x, y: s.y }, true);   // MP-05-10 (game.js finishStroke questEvent): saved with the same write
      this.inventoryChanged(a, true, !!o.lookChanged);
    } else if (o.worn) { a.invDirty = true; this.sink(a, 'inv', inventoryOf(a.ch, this.SF, a.characterId)); }   // a tool's use: saved with the next save, like wear
    if (o.exhausted) this.event(a.realmId, s.x + .5, s.y + .5, { k: 'node', x: s.x, y: s.y, empty: true });
    return o;
  }
  /* ---------- deep-sea fishing (UOR-6d, shared/deepsea.js, src/deepsea.js) ----------
     A cast into deep water is resolved by gather.ts deepCatch with what the world knows here: a storm over the angler (shared/
     weather.js from the wall clock, the same sky the pages draw), whether the angler stands on town ground, the ground beside them
     where a chest or a serpent can come ashore, and how to place a new bottled letter's wreck (deep water within reach of standable
     ground, outside town ground and the pockets, from the letter's own seed). After the command: a wreck's chest stands ashore as a
     dug treasure chest of the letter's level (the treasure system keeps it through a restart; level 3 and up bring a serpent), and
     a serpent that took the line comes ashore after the angler (spawner tm:giant_serpent). */
  private seaOf(a: Actor): SeaCtx {
    const w = this.terrain!.world, pop = this.populations.get(a.realmId), prot = (x: number, y: number) => !!pop && pop.prot(x, y);
    const chests = this.chestsOf(a.realmId), pockets = this.res!.pockets || [], water = this.res!.water;
    const shore = (() => { const px = Math.floor(a.s.x), py = Math.floor(a.s.y);
      for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = px + dx, y = py + dy;
        if (COL.tileAt(w, x, y) === water || chests.has(chestKey(x, y)) || COL.stairAt(w, x + .5, y + .5) || !COL.canStand(w, x + .5, y + .5)) continue; return { x, y }; }
      return null; })();
    const stand = (x: number, y: number) => COL.tileAt(w, x, y) !== water && COL.canStand(w, x + .5, y + .5) && !prot(x + .5, y + .5);
    const spot = (seed: number) => DS.wreckSpot(seed, { W: w.W, H: w.H, tileAt: (x, y) => COL.tileAt(w, x, y), water, stand, bad: (x, y) => DS.nearPocket(pockets, x, y) });
    return { storm: WXR.stormy(WXR.at(this.wallNow(), a.s.x, a.s.y)), town: prot(a.s.x, a.s.y), shore, letter: lvl => DS.newLetter(lvl, this.rng, spot) };
  }
  private deepAfter(a: Actor, d: DeepNews) {
    if (d.k === 'serpent') { this.seaSerpent(a); this.stats.serpents++; return; }
    if (d.k !== 'wreck') return;
    const key = chestKey(d.x, d.y), chests = this.chestsOf(a.realmId); if (chests.has(key)) return;
    const c: ChestState = { i: -1, x: d.x, y: d.y, tier: chestTier(d.level), trap: TMAP_TRAP[d.level], trapMin: 0, mimic: false, open: 0, gone: false, back: 0, mon: 0, treasure: d.level };
    chests.set(key, c); this.setTiles(a.realmId, [[d.x, d.y, this.res!.devices.CH]]); this.stats.wrecks++;
    const woke: [number, string][] = []; const pop = this.populations.get(a.realmId);
    if (d.level >= 3 && !(pop && pop.prot(a.s.x, a.s.y))) { const m = this.seaSerpent(a); if (m) woke.push([m.nid, DS.SERPENT.type]); }
    this.event(a.realmId, d.x + .5, d.y + .5, { k: 'treasure', x: d.x, y: d.y, lvl: d.level, by: a.nid, woke });
  }
  private seaSerpent(a: Actor): Creature | null {
    const p = this.populations.get(a.realmId); if (!p) return null;
    let mon: Creature | null = null;
    for (let r = 1; r <= 4 && !mon; r++) for (let k = 0; k < 8 && !mon; k++) { const ang = k * Math.PI / 4, x = a.s.x + Math.cos(ang) * r, y = a.s.y + Math.sin(ang) * r;
      if (COL.tileAt(this.terrain!.world, Math.floor(x), Math.floor(y)) === this.res!.water) continue; mon = p.spawnAt(tmapSpawner(DS.SERPENT.type), x, y); }
    if (mon) { mon.state = 'stalk'; mon.target = a.nid; mon.why = 'rose from the deep'; }
    return mon;
  }
  /* MP-05-10b (game.js gatherTool / tongsLoan): Dena's pick at a marked Quay face, Mara's tongs at her anvil, while their quests are active */
  private pickLent(a: Actor, s: Spot) { return s.skill === 'mining' && pickLoan(this.quests, a.ch, s.x, s.y); }
  private tongsLent(a: Actor, stn: { st: [string, number, number] | null }) { return tongsLoan(this.quests, a.ch, stn.st); }
  private refillStep() {
    for (const [realm, n] of this.nodes) for (const [x, y] of n.refilled(this.now)) { this.stats.nodesRefilled++; this.event(realm, x + .5, y + .5, { k: 'node', x, y, empty: false }); }
  }
  /* ---------- carving, kindling and campfires (MP-05-04b / MP-05-05b, server/src/world/camping.ts, docs/server/CAMPING.md) ----------
     item { op: 'carve', from } carves a creature's remains beside you (any blade, no skill, once per remains): SF.GATHER_TIME.carve
     standing still, then what the species gives goes into the pack as one command (saved at once, journaled 'carve'); what the
     pack cannot hold is left in a pile at your feet (game.js give). gather { op: 'camp' } is game.js campUse: by your own secure
     fire with a bedroll, make camp; by your own fire, how long until it is secure; with kindling, light a fire (one kindling, a
     Camping check); else, with a blade by a tree, cut kindling (1.5 s). Those working hear gather { k: 'start', op: 'carve' |
     'kindling', x, y, dur } then gather { k: 'carved', from, items, left } / { k: 'kindling', qty, left } or gather { k: 'stop',
     reason? }; the camp's news is gather { k: 'camp', ph: 'lit' | 'fail' | 'wait' | 'secure' | 'made' | 'out', x?, y?, left? }.
     A fire is the realm's: its fire-pit tile reaches everyone (tiles) and it is a cooking fire for anyone (stationsOf) until
     it dies. Fires are not saved: a restart puts them out, as a reload does offline. */
  readonly fires = new Map<string, CampFire[]>();
  private firesOf(realmId: string) { let l = this.fires.get(realmId); if (!l) this.fires.set(realmId, l = []); return l; }
  /* the realm's crafting stations: the world's own, then its burning campfires (game.js STATIONS.push(c.st)) */
  stationsOf(realmId: string, a?: Actor): [string, number, number][] {
    const st0 = this.res ? this.res.stations : [], l = this.fires.get(realmId);
    const st = l && l.length ? st0.concat(l.map(c => ['fire', c.x, c.y] as [string, number, number])) : st0;
    const home = a ? this.homeStations(a) : null;   // SBX-1b: and the stations locked down in the house this character stands in, if it may use them
    return home && home.ok.length ? st.concat(home.ok) : st;
  }
  /* SBX-1b (src/furniture.js SF.FURN.stationOf): the crafting stations locked down in the house a character stands in, as station
     tuples (the tile whose middle is the piece's spot, as game.js STATIONS has them): ok for the owner, co-owners and friends, no for
     anyone else (shown only to say why). Only the house you stand in: a station never works through a wall. */
  homeStations(a: Actor): { ok: [string, number, number][]; no: [string, number, number][] } {
    const F = this.SF && this.SF.FURN, out = { ok: [] as [string, number, number][], no: [] as [string, number, number][] }; if (!F || !F.stationOf) return out;
    const h = houseAtPoint(this.housesOf(a.realmId).values(), a.s.x, a.s.y); if (!h) return out;
    const l = F.stationUser(this.roleIn(h, a)) ? out.ok : out.no;
    for (const t of h.store.values()) { const k = t.st === 'down' ? F.stationOf(t.it.id) : null; if (k) l.push([k, t.x - .5, t.y - .5]); }
    return out;
  }
  /* craft.ts stationFor with this character's home stations, and the house's own reason when only someone else's station is in reach */
  private stationForA(a: Actor, st: [string, number, number][], r: any): { st: [string, number, number] | null; why?: string } {
    const sn = stationFor(st, r, a.s.x, a.s.y); if (sn.st) return sn;
    const no = this.homeStations(a).no; return no.length && stationFor(st.concat(no), r, a.s.x, a.s.y).st ? { st: null, why: this.SF.FURN.STATION_NO } : sn;
  }
  private speciesOf(type: string | null) { return type && this.creatureOpts && Object.prototype.hasOwnProperty.call(this.creatureOpts.data.species, type) ? this.creatureOpts.data.species[type] : undefined; }
  /* game.js skin: the remains in reach and sight, a creature's, not yet carved, a blade */
  private carveRefusal(a: Actor, r: Remains | undefined, reach: number): string | null {
    if (!r || r.realmId !== a.realmId || !a.known.has(r)) return 'The remains are gone.';
    if (!r.mon || r.owner || r.pile || r.chest || !carvable(this.speciesOf(r.mon))) return 'There is nothing to carve there.';
    if (Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) > reach) return 'Move within 2 m.';
    const p = this.populations.get(a.realmId); if (p && !p.los(a.s.x, a.s.y, r.s.x, r.s.y)) return 'No line of sight.';
    if (r.carved) return 'Already carved.';
    if (!carveBlade(this.SF, a.ch)) return NO_BLADE;
    return null;
  }
  private beginCarve(a: Actor, from: number | undefined): string | null {
    if (!this.gatherOn) return 'Carving is not available.';
    const r = from !== undefined ? this.remains.get(from) : undefined, why = this.carveRefusal(a, r, CAMPING.carveReach); if (why) return why;
    if (a.task && a.task.op === 'carve' && a.task.from === from) return null;   // already at it
    this.startCamp(a, 'carve', Math.floor(r!.s.x), Math.floor(r!.s.y), this.SF.GATHER_TIME.carve, from);
    return null;
  }
  /* one task at a time (game.js P.task): carving or cutting kindling replaces a stroke, a batch, poison work, a lock or a dig */
  private startCamp(a: Actor, op: 'carve' | 'kindling', x: number, y: number, dur: number, from?: number) {
    if (a.craft) this.endCraft(a, null); if (a.coat) this.endCoat(a, null); if (a.pick) this.endPick(a, null);
    a.task = Object.assign({ op, spot: { skill: 'forage', tier: 0, x, y, tile: -1 } as Spot, realm: a.realmId, t1: this.now + dur, x0: a.s.x, y0: a.s.y }, from !== undefined ? { from } : {});
    this.sink(a, 'gather', Object.assign({ k: 'start', op, x, y, wait: 0, dur }, from !== undefined ? { from } : {}));
  }
  /* what does not fit in the pack is left at the worker's feet (game.js give / dropPile), a recorded source on the ground */
  private leaveAtFeet(a: Actor, left: any[], detail: object) {
    if (!left.length) return;
    const r = this.addRemains(a.realmId, { name: 'dropped items', items: left, x: a.s.x, y: a.s.y, sect: 0, life: ITEMS.pileLife, pile: true, pk: 'drop' });
    if (this.ledger) this.ledger.ground(a.realmId, { op: 'loot', category: 'loot', gold: 0, moves: {}, items: itemMoves(left, undefined, r.id), detail: Object.assign({ remains: r.id }, detail) });
  }
  /* game.js finishSkin: checked again (the remains, reach, the blade), then the parts as one command */
  private carveStep(a: Actor, t: GatherTask) {
    const r = t.from !== undefined ? this.remains.get(t.from) : undefined, no = this.carveRefusal(a, r, CAMPING.carveReach + CAMPING.carveSlack);
    if (no) return this.endTask(a, no === 'Already carved.' ? no : no === NO_BLADE ? 'You no longer have a blade to carve with.' : no);
    const SF = this.SF, parts = rollSkin(SF, this.speciesOf(r!.mon)!.skin, this.rng), got: [string, number][] = [], left: any[] = [];
    const why = this.command(a.characterId, () => {
      const moved: ItemMove[] = [];
      for (const [id, q] of parts) { if (SF.addItem(a.ch.pack, SF.newItem(id, q), SF.EQ.capFor(a.ch)).ok) { moved.push({ def: id, qty: q, to: a.characterId }); got.push([id, q]); } else left.push(SF.newItem(id, q)); }
      if (this.ledger && moved.length) this.ledger.character(a.characterId, { realm: a.realmId, op: 'carve', moves: {}, items: moved, detail: { remains: r!.id, mon: r!.mon } });
      if (moved.length) this.inventoryChanged(a, true);
      return null;
    });
    if (why) return this.endTask(a, why);
    r!.carved = true; this.stats.carved++;
    this.leaveAtFeet(a, left, { carve: r!.id });
    this.sink(a, 'gather', { k: 'carved', from: r!.nid, mon: r!.mon, items: got, left: left.map(i => [i.id, i.qty]) });
    this.event(a.realmId, r!.s.x, r!.s.y, { k: 'carved', t: r!.nid });   // everyone in view: the Carve button goes
  }
  /* TASKS.kindling: one kindling (the blade and the tree are checked again) */
  private kindlingStep(a: Actor) {
    if (!carveBlade(this.SF, a.ch)) return this.endTask(a, 'You no longer have a blade.');
    if (!nearTree((x, y) => COL.tileAt(this.worldOf(a.realmId), x, y), this.res!.devices.TR ?? 1, a.s.x, a.s.y)) return this.endTask(a, 'There is no tree within reach.');
    const SF = this.SF, left: any[] = [];
    const why = this.command(a.characterId, () => {
      if (SF.addItem(a.ch.pack, SF.newItem('kindling', 1), SF.EQ.capFor(a.ch)).ok) {
        if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'kindling', moves: {}, items: [{ def: 'kindling', qty: 1, to: a.characterId } as ItemMove], detail: {} });
        this.inventoryChanged(a, true);
      } else left.push(SF.newItem('kindling', 1));
      return null;
    });
    if (why) return this.endTask(a, why);
    this.stats.kindling++; this.leaveAtFeet(a, left, { kindling: true });
    this.sink(a, 'gather', { k: 'kindling', qty: 1, left: left.length > 0 });
  }
  /* D-05 (logout.ts): where this character rests safely right now (an inn out of combat, or its own secure camp with a bedroll), or
     null: then a player who leaves leaves it in the world for the linger time. A character not in the world rests nowhere. */
  restOf(characterId: string): Rest {
    const a = this.actors.get(characterId); if (!a) return null;
    const CAMP = this.SF && this.SF.SK && this.SF.SK.CAMP, fire = CAMP && a.ch ? ownFire(this.firesOf(a.realmId), CAMP.range, a.s.x, a.s.y, a.characterId) : null;
    const camp = !!(fire && fire.secureAt <= this.now && this.SF.count(a.ch.pack, 'bedroll'));
    return safeRest({ inns: this.res ? this.res.inns : [], x: a.s.x, y: a.s.y, now: this.now, lastCombat: a.lastCombat <= -99 ? -Infinity : a.lastCombat, camp, greenhand: GH.active(a.gh), house: this.houseRest(a) });   // MP-08h-03: one's own (or a friend's) house is an inn; -99: never fought (or since a resurrection)
  }
  /* game.js campUse */
  private campUse(a: Actor): string | null {
    const SF = this.SF, CAMP = SF.SK.CAMP, list = this.firesOf(a.realmId), fire = ownFire(list, CAMP.range, a.s.x, a.s.y, a.characterId);
    if (fire && fire.secureAt <= this.now && SF.count(a.ch.pack, 'bedroll')) {   // game.js makeCamp: online the place is always kept; it is saved with the next position save
      a.dirty = true; this.stats.campsMade++;
      this.questHappened(a, { type: 'camp', op: 'made' });   // Stage 6 (game.js makeCamp): A Fire in the Wild
      this.sink(a, 'gather', { k: 'camp', ph: 'made', x: fire.x, y: fire.y }); return null;
    }
    if (fire && fire.secureAt <= this.now) { this.sink(a, 'gather', { k: 'camp', ph: 'secure', x: fire.x, y: fire.y, bedroll: false }); return null; }
    if (fire) { this.sink(a, 'gather', { k: 'camp', ph: 'wait', x: fire.x, y: fire.y, left: Math.ceil(fire.secureAt - this.now) }); return null; }
    if (SF.count(a.ch.pack, 'kindling')) return this.lightKindling(a);
    const tree = nearTree((x, y) => COL.tileAt(this.worldOf(a.realmId), x, y), this.res!.devices.TR ?? 1, a.s.x, a.s.y);
    if (tree && carveBlade(SF, a.ch)) {
      if (a.task && a.task.op === 'kindling') return null;
      if (a.task) this.endTask(a, null);
      this.startCamp(a, 'kindling', tree.x, tree.y, CAMPING.kindlingTime); return null;
    }
    return 'You need kindling: cut some from a tree with a blade, or buy it from a provisioner.';
  }
  /* game.js lightKindling: never inside a dungeon level; a free tile beside you; one kindling spent, then the Camping check */
  private lightKindling(a: Actor): string | null {
    const SF = this.SF, R = this.res!, w = this.worldOf(a.realmId), list = this.firesOf(a.realmId);
    if (inPocket(R.pockets, Math.floor(a.s.x), Math.floor(a.s.y))) return 'You cannot light a fire here.';
    if (list.length >= CAMPING.maxFires) return 'You cannot light a fire here.';   // a bound on the realm's live state, not a game rule
    const FP = R.devices.FP ?? 18, chests = this.chestsOf(a.realmId), st = this.stationsOf(a.realmId);
    const free = (x: number, y: number) => {
      const t = COL.tileAt(w, x, y); if (w.blk[t] || t === R.water || t === FP || t === R.devices.CH || t === R.devices.CF) return false;
      if (st.some(s => s[1] === x && s[2] === y) || chests.has(chestKey(x, y)) || COL.stairAt(w, x + .5, y + .5)) return false;
      let busy = false; this.near(a.realmId, x + .5, y + .5, 1.5, b => { if ((b.kind === 'player' || b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || (b.kind === 'creature' && !(b as Creature).dead)) && Math.floor(b.s.x) === x && Math.floor(b.s.y) === y) busy = true; });
      return !busy;
    };
    const spot = fireSpot(a.s.x, a.s.y, free); if (!spot) return 'There is no room for a fire here.';
    if (this.campWet(spot.x, spot.y)) return WXR.TOO_WET;   // SBX-13: game.js lightKindling, kindling will not catch in the rain (none spent)
    if (a.hidden) this.reveal(a, REVEAL.skill);   // MP-05-08a: game.js lightKindling, useAbilityReveal('camp')
    let ok = false;
    const why = this.command(a.characterId, () => {
      const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
      this.moved = []; const k = ch.pack.items.find((i: any) => i.id === 'kindling'); this.useUp(a, k);
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'camp.light', moves: {}, items: this.moved, detail: {} });   // the kindling leaves the economy
      this.moved = [];
      const r = SF.SK.check(ch, 'camping', 0, 100, { rng: this.rng, now: this.now, target: 'camp', locks: ch.statLocks }); note(SF, ch, before, 'camping', r.learn, learned);
      ok = !!r.success || !!(this.quests && ch.quests?.CF1?.s === 'active' && currentStep(SF, this.quests, ch, 'CF1') < 2);   // game.js lightKindling: Wendel's own kindling catches while his errand is open (a beginner's chance is about 1 in 100)
      if (learned.length) this.learned(a, learned);
      this.inventoryChanged(a, true);
      return null;
    });
    if (why) return why;
    if (!ok) { this.sink(a, 'gather', { k: 'camp', ph: 'fail' }); return null; }
    const CAMP = SF.SK.CAMP, c: CampFire = { x: spot.x, y: spot.y, by: a.characterId, until: this.now + CAMP.life, secureAt: this.now + CAMP.secureAfter, said: false };
    list.push(c); this.stats.firesLit++;
    this.setTiles(a.realmId, [[c.x, c.y, FP]]);
    this.questHappened(a, { type: 'camp', op: 'lit' });   // Stage 6 (game.js lightKindling)
    this.sink(a, 'gather', { k: 'camp', ph: 'lit', x: c.x, y: c.y, life: CAMP.life, secure: CAMP.secureAfter });
    this.event(a.realmId, c.x + .5, c.y + .5, { k: 'campfire', x: c.x, y: c.y, by: a.nid, on: true });
    return null;
  }
  /* SBX-13: is it raining on this tile (shared/weather.js from the wall clock, the sky the pages draw)? Upper floors have no weather */
  private campWet(x: number, y: number): boolean {
    if (x >= STOREY_SEA.x0 && x <= STOREY_SEA.x1 && y >= STOREY_SEA.y0 && y <= STOREY_SEA.y1) return false;
    return WXR.wet(WXR.at(this.wallNow(), x + .5, y + .5));
  }
  /* game.js campTick: the lighter must stay by the fire for it to become secure; a fire dies after its life, or once the rain has
     stood on it WXR.DOUSE_S seconds (SBX-13) */
  private campStep() {
    const CAMP = this.SF.SK.CAMP;
    for (const [realm, list] of this.fires) {
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i], a = this.actors.get(c.by), by = a && a.realmId === realm && !a.ghost && Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) <= CAMP.range ? a : null;
        const dw = WXR.douseStep(this.campWet(c.x, c.y) ? { kind: 'rain', i: 1 } : null, c.wetSince, this.now); c.wetSince = dw.wetSince;
        if (dw.out) { c.until = this.now - 1; c.doused = true; }
        if (!by && c.secureAt > this.now) c.secureAt = this.now + CAMP.secureAfter;   // walking off starts the wait again
        if (by && !c.said && c.secureAt <= this.now) { c.said = true; this.sink(by, 'gather', { k: 'camp', ph: 'secure', x: c.x, y: c.y, bedroll: !!this.SF.count(by.ch.pack, 'bedroll') }); }
        if (this.now > c.until) {
          list.splice(i, 1); this.setTiles(realm, [[c.x, c.y, null]]);
          if (a && a.realmId === realm) this.sink(a, 'gather', { k: 'camp', ph: c.doused ? 'doused' : 'out', x: c.x, y: c.y });
          this.event(realm, c.x + .5, c.y + .5, { k: 'campfire', x: c.x, y: c.y, on: false });
        }
      }
      if (!list.length) this.fires.delete(realm);
    }
  }
  /* ---------- crafting (MP-05-05: smelting, every registry recipe, quality, the maker's mark, failures, repairs) ----------
     A client names a recipe, its materials, how many to make (1-20) and whether exceptional pieces carry its mark
     (craft { op: 'make', rid, n, mat?, sec?, mark? }), or an item to mend (craft { op: 'repair', item }), or ends the work
     (craft { op: 'stop' }). The server checks what game.js startCraft checks (alive, not in combat, the station in reach, the
     tool, the skill, the inputs, for Inscription the spellbook and the mana) and starts the batch. Each attempt, when its time is
     up, is checked again and resolved on the shared rules (server/src/world/craft.ts attempt) as one command (all or nothing,
     MP-01-04): inputs and piece, the tool's use, the skill; saved at once with one journal row (op 'craft.<skill>'). The batch
     goes on while the character stays and nothing hits them; moving, a blow, a ghost, a stairway or running short ends it. */
  private craftItemOf(ch: any, sid: string | undefined) { if (!sid) return null; return findSid(ch.pack.items, sid) || Object.values(ch.equip || {}).find((e: any) => e && e.sid === sid) || null; }
  craft(characterId: string, cmd: CraftCmd): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.craftOn) return 'Crafting is not available.';
    if (cmd.op === 'stop') { if (a.craft) this.endCraft(a, null); return null; }
    if (a.ghost) return 'Ghosts cannot craft.';
    if (this.now - a.lastCombat < CRAFT.combat) return 'Not while you are in combat.';
    const SF = this.SF, st = this.stationsOf(a.realmId, a);
    if (cmd.op === 'repair') {
      const it = this.craftItemOf(a.ch, cmd.item), why = refuseRepair(SF, a.ch, it, st, a.s.x, a.s.y); if (why) return why;
      this.beginCraft(a, { op: 'repair', rid: '', mat: null, sec: null, mark: false, item: cmd.item, left: 1, made: 0 }, SF.CRAFT_TIME, 0);
      return null;
    }
    if (cmd.op !== 'make') return 'Unknown craft command.';
    const p = planFor(SF, a.ch, cmd); if (typeof p === 'string') return p;
    const sn = this.stationForA(a, st, p.r), why = refuseCraft(SF, a.ch, p, sn, a.mana, this.tongsLent(a, sn)); if (why) return why;
    const n = Math.max(1, Math.min(CRAFT.maxBatch, Math.floor(cmd.n ?? 1)));
    this.beginCraft(a, { op: 'make', rid: p.r.id, mat: p.mat, sec: p.sec, mark: !!cmd.mark, left: n, made: 0 }, SF.craftTime(p.r), 0);
    return null;
  }
  private beginCraft(a: Actor, b: Omit<CraftBatch, 'realm' | 't0' | 't1' | 'x0' | 'y0'>, dur: number, wait: number) {
    if (a.task) this.endTask(a, null);   // one task at a time: a batch replaces a stroke (game.js startCraft)
    const prev = a.craft;
    a.craft = Object.assign({}, b, { realm: a.realmId, t0: prev && wait ? prev.t0 : this.now, t1: this.now + wait + dur, x0: prev && wait ? prev.x0 : a.s.x, y0: prev && wait ? prev.y0 : a.s.y });
    this.sink(a, 'craft', Object.assign({ k: 'start', op: b.op, left: b.left, made: b.made, wait, dur }, b.op === 'make' ? { rid: b.rid, mat: b.mat, sec: b.sec } : { item: b.item }));
  }
  private endCraft(a: Actor, why: string | null) { a.craft = null; this.sink(a, 'craft', why ? { k: 'stop', reason: why } : { k: 'stop' }); }
  private craftStep(a: Actor) {
    const b = a.craft!; if (a.ghost || !a.ch || a.realmId !== b.realm) return this.endCraft(a, null);
    if (Math.hypot(a.s.x - b.x0, a.s.y - b.y0) > CRAFT.still) return this.endCraft(a, 'You moved, so the work stops.');
    if (a.lastCombat >= b.t0) return this.endCraft(a, 'You are under attack: the work stops.');
    if (this.now < b.t1) return;
    const SF = this.SF, st = this.stationsOf(a.realmId, a);
    if (b.op === 'repair') {
      const it = this.craftItemOf(a.ch, b.item), no = refuseRepair(SF, a.ch, it, st, a.s.x, a.s.y); if (no) return this.endCraft(a, no);
      let o: Repaired | null = null, why: string | null;
      let w: string | null | undefined;
      try { w = this.valueTask(a.characterId, 'craft', () => this.command(a.characterId, () => { o = this.repairCommand(a, it); return o.ok ? null : o.why || null; })); }
      catch (e) { if (!(e instanceof UndoFailed)) throw e; a.craft = null; this.onUndoFailed(a.characterId, e); return; }
      if (w === undefined) return;   // CRAFT-19a: the last change is still being written; the repair waits a tick
      why = w;
      const r = o as Repaired | null; if (!r || !r.ok) return this.endCraft(a, why || null);
      this.stats.repairs++;
      this.sink(a, 'craft', { k: 'repaired', item: b.item, itemDef: it.id, success: r.success, maxc: r.maxc ?? null, lost: r.lost ?? 0 });
      return this.endCraft(a, null);
    }
    const p = planFor(SF, a.ch, { op: 'make', rid: b.rid, mat: b.mat ?? undefined, sec: b.sec ?? undefined });
    if (typeof p === 'string') return this.endCraft(a, p);
    const sn = this.stationForA(a, st, p.r), no = refuseCraft(SF, a.ch, p, sn, a.mana, this.tongsLent(a, sn)); if (no) return this.endCraft(a, 'Stopped: ' + no);
    let o: Attempt | null = null, why: string | null;
    let w: string | null | undefined;
    try { w = this.valueTask(a.characterId, 'craft', () => this.command(a.characterId, () => { o = this.craftCommand(a, p, b.mark, this.tongsLent(a, sn)); return o.ok ? null : o.why || null; })); }
    catch (e) { if (!(e instanceof UndoFailed)) throw e; a.craft = null; this.onUndoFailed(a.characterId, e); return; }
    if (w === undefined) return;   // CRAFT-19a: the character's last change is still being written; the attempt waits a tick (nothing ran)
    why = w;
    const r = o as Attempt | null; if (!r || !r.ok) return this.endCraft(a, why ? 'Stopped: ' + why : null);
    if (r.mana) { a.mana = Math.max(0, a.mana - r.mana); a.dirty = true; }   // v0.68.1: once per real attempt, after every check passed
    this.stats.crafts++; b.left--; if (r.success) b.made++;
    const it = r.success ? r.items![0] : null;
    this.sink(a, 'craft', { k: 'made', rid: p.r.id, success: !!r.success, exceptional: !!r.exceptional, item: it ? { itemDef: it.id, qty: it.qty, props: publicItem(it).props } : null,
      lost: (r.lost || []).map(l => ({ itemDef: l.id, mat: l.mat, qty: l.n })), broke: r.broke ? r.broke.def : null, left: b.left, made: b.made, mana: r.mana ? Math.round(a.mana) : undefined });
    if (b.left <= 0) return this.endCraft(a, null);
    const p2 = planFor(SF, a.ch, { op: 'make', rid: b.rid, mat: b.mat ?? undefined, sec: b.sec ?? undefined });
    const sn2 = typeof p2 === 'string' ? null : this.stationForA(a, st, p2.r), no2 = typeof p2 === 'string' ? p2 : refuseCraft(SF, a.ch, p2, sn2!, a.mana, this.tongsLent(a, sn2!));
    if (no2) return this.endCraft(a, 'Batch stopped: ' + no2);
    this.beginCraft(a, b, SF.craftTime(p.r), CRAFT.again);
  }
  /* one attempt as a command: inputs, piece, tool and skill change together, journaled and saved, or not at all */
  private craftCommand(a: Actor, pl: Plan, mark: boolean, loan = false): Attempt {
    const o = attempt(this.SF, a.ch, pl, this.rng, this.now, mark, loan); if (!o.ok) return o;
    if (o.learned.length) this.learned(a, o.learned);
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'craft.' + pl.r.skill,
      items: o.used.map(u => ({ def: u.def, qty: u.qty, from: a.characterId } as ItemMove)).concat((o.items || []).map((i: any) => ({ def: i.id, qty: i.qty, to: a.characterId } as ItemMove)))
        .concat(o.broke ? [{ def: o.broke.def, qty: 1, sid: o.broke.sid, from: a.characterId }] : []),
      detail: Object.assign({ recipe: pl.r.id, success: !!o.success }, pl.mat ? { mat: pl.mat } : {}, pl.sec ? { sec: pl.sec } : {}, o.exceptional ? { exceptional: true } : {}, o.broke ? { broke: o.broke.def } : {}) });
    this.inventoryChanged(a, true, !!o.lookChanged);   // stamps the new piece (its sid) and saves at once, with the journal row
    /* MP-05-10 (game.js finishCraft questEvent): a piece made counts for a quest step; stamped above, so the piece's id is known, and
       the quest state goes into the write just asked for (it snapshots when its turn comes) */
    const it = o.success && o.items && o.items[0];
    if (it && this.quests) { const st = stationFor(this.stationsOf(a.realmId, a), pl.r, a.s.x, a.s.y).st;
      this.questHappened(a, { type: pl.r.cat === 'Smelt' ? 'smelt' : 'make', out: pl.r.out, mat: this.SF.matOf(it) || null, qty: it.qty, anvil: !!st && st[0] === 'anvil' && isAnvil(this.quests, st[1], st[2]), sid: it.sid }, true); }
    return o;
  }
  private repairCommand(a: Actor, it: any): Repaired {
    const o = repairOne(this.SF, a.ch, it, this.rng, this.now); if (!o.ok) return o;
    if (o.learned.length) this.learned(a, o.learned);
    if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'craft.repair', items: [{ def: 'repairkit', qty: 1, from: a.characterId }],
      detail: Object.assign({ item: it.sid, def: it.id, success: o.success }, o.success ? { maxc: o.maxc, lost: o.lost } : {}) });
    if (o.success) this.questHappened(a, { type: 'repair' }, true);   // Stage 7: Mend What Wears (saved with the write just asked for, like a piece made)
    this.inventoryChanged(a, true);
    return o;
  }
  /* ---------- counters (Server Economy v1) ---------- */
  /* ---------- dungeon devices, first group (MP-05-09b: chests, their traps, the mimics, Liar's Keep's levers) ----------
     server/src/world/chests.ts holds the rules. A character beside a chest sends chest { op: 'open', x, y }: an open chest is
     looked into (openRemains), a mimic wakes, a locked one needs a lockpick and starts the pick (a.pick, SF.LOCK_TIME standing
     still). The pick is one command (MP-01-04): Lockpicking checked and learned, a broken pick journaled and saved at once. A
     picked lock lifts the lid outside it: the loot is a source on the ground (journal 'loot', with the ground row, as a
     creature's), an armed trap fires on the picker, and the picker is shown the loot. Chest state is the realm's live state:
     an open chest is its remains, which go through a restart with the ground (ground.ts kind 'h'); the rest (traps rolled
     since, woken mimics, thrown levers) starts again as the world makes it. */
  get chestsOn() { return !!(this.SF && this.res && this.terrain && this.res.chests.length); }
  chestsOf(realmId: string): Map<string, ChestState> {
    let m = this.chestsBy.get(realmId);
    if (!m) { m = new Map(); if (this.res) this.res.chests.forEach(([x, y, tier, trapMin, mimic], i) => m!.set(chestKey(x, y), { i, x, y, tier, trap: trapRoll(tier, this.rng, trapMin), trapMin, mimic: !!mimic, open: 0, gone: false, back: 0, mon: 0 })); this.chestsBy.set(realmId, m); }
    return m;
  }
  chest(characterId: string, cmd: { op: string; x?: number; y?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.chestsOn) return 'Chests are not online on this server.';
    if (cmd.op === 'stop') { if (a.pick) this.endPick(a, null); return null; }
    if (a.ghost) return 'Ghosts cannot handle items.';
    if (cmd.op === 'search') return this.search(a);   // MP-05-09c
    if (cmd.op === 'untrap') return this.untrap(a, cmd.x as number, cmd.y as number);
    const key = chestKey(cmd.x as number, cmd.y as number), c0 = this.chestsOf(a.realmId).get(key), c = c0 && c0.spent && !c0.open ? undefined : c0;   // MP-05-09f: a spent treasure chest is about to go
    const why = chestRefusal(this.SF, a.ch, c, a.s.x, a.s.y, characterId, this.now); if (why) return why;
    if (c!.open && c!.rtrap) { this.springRune(a.realmId, c!, a); if (a.ghost) return null; }   // MP-05-06b: magic.js openChest: a rune trap fires as the chest is looked into
    if (c!.open) { const r = this.remains.get(c!.open); if (r && !a.known.has(r)) { r.watch.add(characterId); this.sink(a, 'remains', { nid: r.nid, full: r.cont.items.length > 0, items: r.cont.items.map((it: any) => shownItem(this.SF, it, a.characterId)), open: true, chest: true }); return null; } return this.openRemains(characterId, c!.open); }
    if (c!.mimic) {   // src/liarskeep.js lkInteract: a mimic its waker found warns once first (MP-05-09c)
      const w = c!.seen && c!.seen.get(characterId);
      if (w !== undefined && !(w > this.now)) { c!.seen!.set(characterId, this.now + CHEST.mimicWarn); this.sink(a, 'chest', { k: 'breathes', x: c!.x, y: c!.y }); return null; }
      return this.wakeMimic(a, c!);
    }
    if (unsealed(c!, this.now)) { if (a.pick) this.endPick(a, null); this.liftLid(a, c!); return null; }   // MP-05-06b: Open Seal undid the lock: the lid lifts (SF-QA-011)
    if (a.pick && a.pick.key === key) return null;   // already at it
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null);   // one task at a time (game.js P.task)
    const dur = this.SF.LOCK_TIME;
    a.pick = { key, realm: a.realmId, t1: this.now + dur, x0: a.s.x, y0: a.s.y };
    this.sink(a, 'chest', { k: 'pick', x: c!.x, y: c!.y, dur });
    return null;
  }
  private endPick(a: Actor, why: string | null) { a.pick = null; this.sink(a, 'chest', why ? { k: 'stop', reason: why } : { k: 'stop' }); }
  private pickStep(a: Actor) {
    const t = a.pick!; if (a.ghost || !a.ch || a.realmId !== t.realm) return this.endPick(a, null);
    if (Math.hypot(a.s.x - t.x0, a.s.y - t.y0) > CHEST.still) return this.endPick(a, null);   // still: moving ends it
    if (this.now < t.t1) return;
    try { if (t.job === 'search') return this.searchStep(a); if (t.job === 'disarm') return this.disarmStep(a, t); if (t.job === 'dig') return this.digStep(a, t); }   // MP-05-09c, MP-05-09f
    catch (e) { if (!(e instanceof UndoFailed)) throw e; a.pick = null; this.onUndoFailed(a.characterId, e); return; }
    a.pick = null; const c = this.chestsOf(a.realmId).get(t.key);
    /* SF-QA-013: the pick lands only on the same chest, still locked, still in reach, with a pick still in the pack */
    if (!c || c.gone || Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) > 2.5) return this.endPick(a, 'You are no longer at that lock.');
    if (c.open) return this.endPick(a, 'That lock is already open.');
    if (!this.SF.count(a.ch.pack, 'lockpick')) return this.endPick(a, 'You no longer have a lockpick.');
    let ok = false, broke = false;
    try {
      const why = this.command(a.characterId, () => {
        const SF = this.SF, ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], d = SF.CHEST_DIFF[c.tier], [lo, hi] = SF.SK.lockWindow(d);
        const r = SF.SK.check(ch, 'lockpicking', lo, hi, { rng: this.rng, now: this.now, target: 'lock', locks: ch.statLocks }); note(SF, ch, before, 'lockpicking', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        this.stats.picks++; ok = !!r.success;
        if (!ok && this.rng() < CHEST.breakPick) {
          const it = ch.pack.items.find((i: any) => i.id === 'lockpick');
          if (it && SF.removeQty(ch.pack, 'lockpick', 1)) {
            broke = true;
            if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'chest.pick', moves: {}, items: [{ sid: it.sid, def: 'lockpick', qty: 1, from: a.characterId }], detail: { x: c.x, y: c.y, broke: true } });
            this.inventoryChanged(a, true);
          }
        }
        return null;
      });
      if (why) return this.endPick(a, why);
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (!ok) return this.endPick(a, broke ? 'You broke the lockpick.' : 'You are unable to pick the lock.');
    c.picked = { by: shownName(a.mg as Guise, a.info.name), at: this.now };   // MP-05-08d: Forensic Evaluation reads who forced it (game.js c.picked)
    this.sink(a, 'chest', { k: 'picked', x: c.x, y: c.y });
    this.liftLid(a, c);
  }
  /* game.js liftLid: the loot is rolled once, an armed trap fires, the picker sees what lies inside */
  private liftLid(a: Actor, c: ChestState) {
    const map = this.mapMaker(a.realmId, this.rng);
    const items = c.treasure ? treasureLoot(this.SF, c.treasure, this.rng, map) : chestLoot(this.SF, c.tier, this.rng, map);   // MP-05-09f: game.js treasureLoot, and the maps chests hold
    const r = this.addRemains(a.realmId, { name: c.treasure ? 'treasure chest' : 'chest', items, x: c.x + .5, y: c.y + .5, sect: 0, life: CHEST.life, chest: chestKey(c.x, c.y) });
    if (!r.chest) { this.removeRemains(r); return; }   // never: the chest was checked shut a moment ago
    this.stats.chestsOpened++; this.stats.mapsDropped += items.filter((i: any) => i.id === 'tmap').length;
    if (this.ledger && items.length) { const g = goldIn(items); this.ledger.ground(a.realmId, { op: 'loot', category: 'loot', gold: g, moves: { [GROUND]: g }, items: itemMoves(items, undefined, r.id), detail: Object.assign({ remains: r.id, chest: r.chest, tier: c.tier }, c.treasure ? { treasure: c.treasure } : {}) }); }   // a source, written with the ground row that first holds it
    c.unsealed = 0;
    if (c.trap) {
      this.springChest(a, c);
    }
    if (c.rtrap) this.springRune(a.realmId, c, a);   // MP-05-06b: then a rune trap (magic.js openChest)
    if (a.ghost) return;   // a trap that killed the opener shows the ghost nothing; the contents stay in the chest
    r.watch.add(a.characterId);
    this.sink(a, 'remains', { nid: r.nid, full: r.cont.items.length > 0, items: r.cont.items.map((it: any) => shownItem(this.SF, it, a.characterId)), open: true, chest: true });
  }
  /* MP-05-06b, the chest spells (containers.ts; magic.js chestSpell). The release names a point near a chest, within the spell's
     range and in sight; a refusal leaves the spell held. Everyone in view of the chest sees spell { a, id, chest: [x, y], res, need?, sprung? }. */
  private chestCast(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, held = ' The spell is still held.', x = cmd.x, y = cmd.y;
    if (!this.chestsOn) return `${sp.n} has no chests to work on here.` + held;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return `${sp.n} needs a chest.` + held;
    const rng = sp.range || SF.SPELL_RANGE; if (Math.hypot(x! - a.s.x, y! - a.s.y) > rng + .5) return `Out of range (${rng} m).` + held;
    const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, x!, y!)) return 'No line of sight.' + held;
    const c = chestAt(this.chestsOf(a.realmId).values(), x!, y!); if (!c) return `${sp.n} needs ${sp.effect === 'object_use' ? 'a chest latch' : 'a chest'}.` + held;
    const M = SF.SK.value(a.ch, 'magery'), E = SF.SK.value(a.ch, 'evaluatingintelligence');
    const r = chestSpell(sp, c, M, E, a.characterId, this.now); if ('held' in r) return r.held + held;
    const sprung = r.res === 'touch' && !!c.rtrap;
    g.held = null; g.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id });
    this.event(a.realmId, c.x + .5, c.y + .5, Object.assign({ k: 'spell', a: a.nid, id: sp.id, chest: [c.x, c.y], res: r.res }, r.need ? { need: r.need } : {}, sprung ? { sprung: true } : {}));
    if (sprung) this.springRune(a.realmId, c, null);   // Far Hand: the spark fires at the latch
    return null;
  }
  /* magic.js springRuneTrap: one charge, on the opener (or, from afar, on whoever stands within REMOTE of the latch). On anyone but
     its setter it is the setter's attack under the law (the PvP law, part 3b); a Greenhand is spared, as anywhere. Everyone in view sees
     trap { x, y, how: 'rune', t?, dmg?, resisted? }. */
  private springRune(realmId: string, c: ChestState, opener: Actor | null) {
    const tr = c.rtrap; if (!tr) return; c.rtrap = null; this.stats.trapsSprung++;
    const cx = c.x + .5, cy = c.y + .5;
    let v: Actor | null = opener && !opener.ghost && Math.hypot(opener.s.x - cx, opener.s.y - cy) <= CONTAINERS.OPENER ? opener : null;
    if (!opener) { let bd = CONTAINERS.REMOTE; this.near(realmId, cx, cy, CONTAINERS.REMOTE, b => { if (b.kind !== 'player') return; const p = b as Actor, d = Math.hypot(p.s.x - cx, p.s.y - cy); if (!p.ghost && p.ch && d <= bd) { bd = d; v = p; } }); }
    const setter = this.actors.get(tr.by), by = setter && setter.realmId === realmId ? setter : null;
    if (v && (v as Actor).characterId !== tr.by && GH.harmRefusal(by ? GH.active(by.gh) : false, GH.active((v as Actor).gh))) v = null;   // the PvP law, part 3b: a Greenhand is never harmed by another's trap, and a Greenhand's trap harms no one else
    if (!v) { this.event(realmId, cx, cy, { k: 'trap', x: c.x, y: c.y, how: 'rune' }); return; }
    const t = v as Actor, b = runeBurst(this.SF, tr, this.SF.SK.value(t.ch, 'resistingspells'), this.crng);
    this.event(realmId, cx, cy, Object.assign({ k: 'trap', x: c.x, y: c.y, how: 'rune', t: t.nid, dmg: b.dmg }, b.resisted ? { resisted: true } : {}));
    if (t.characterId !== tr.by) this.lawTouch(by, t);   // the PvP law, part 3b: another's rune trap is the setter's attack (one who left the world blames no one)
    this.damagePlayer(t, b.dmg, 'rune trap', t.characterId !== tr.by ? by : null);
  }
  /* game.js springChestTrap: the trap is spent on whoever set it off (the opener, or a failed disarmer) */
  private springChest(a: Actor, c: ChestState) {
    const p = c.trap, s = springTrap(p, this.rng); c.trap = 0; c.seen = undefined; this.stats.trapsSprung++;
    this.event(a.realmId, c.x + .5, c.y + .5, Object.assign({ k: 'trap', x: c.x, y: c.y, t: a.nid, how: s.how }, s.how === 'boom' ? { dmg: s.dmg } : {}));
    if (s.how === 'boom') this.damagePlayer(a, s.dmg, 'trap'); else this.poisonOn(a, s.tier);
  }
  /* ---------- MP-05-08a: Hiding and Stealth (server/src/world/stealth.ts, docs/server/STEALTH.md) ----------
     hide { op: 'hide' | 'stealth' | 'stop' }. The character hears combat { k: 'hide', ph: 'begin' | 'hidden' | 'fail' | 'quiet' |
     'revealed' | 'stop', msg?, dur?, steps? }; state.you carries hid (and qs, the quiet steps left) while it is hidden. */
  get stealthOn() { return !!this.SF; }
  hide(characterId: string, op: string): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'Hiding is not available.';
    if (op === 'stop') { if (a.hiding) this.endHide(a, null); return null; }
    if (a.ghost) return 'Ghosts cannot do that.';
    if (this.stdCarrier(a)) return BN.LINES.carryOnly;   // BW-06: a standard bearer cannot hide or move unseen
    if (op === 'stealth') return this.stealthUse(a);
    if (op !== 'hide') return 'Unknown hide command.';
    if (a.hidden) return 'You are already hidden.';
    if (a.hiding) return null;   // already at it
    const cd = this.hideCd(a); if (this.now < cd.hide) return `You must wait to perform another action (${Math.ceil(cd.hide - this.now)} s).`;
    if (this.pursuedClose(a)) return "You can't seem to hide right now.";   // game.js hide: a creature on you within 2 m and in sight
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.pick) this.endPick(a, null); if (a.coat) this.endCoat(a, null);   // one task at a time (game.js P.task)
    if ((a.mg as Meditation).med) this.endMeditate(a, MED_LINES.focus);   // MP-05-06b: game.js hide
    a.hiding = { realm: a.realmId, t1: this.now + HIDE.wind, x0: a.s.x, y0: a.s.y };
    this.sink(a, 'combat', { k: 'hide', ph: 'begin', dur: HIDE.wind });
    return null;
  }
  private hideCd(a: Actor) { let c = this.hideCds.get(a.characterId); if (!c) this.hideCds.set(a.characterId, c = { hide: 0, stealth: 0 }); return c; }
  private pursuedClose(a: Actor) {
    const p = this.populations.get(a.realmId); if (!p) return false; let close = false;
    this.near(a.realmId, a.s.x, a.s.y, HIDE.near, b => { if (close || b.kind !== 'creature') return; const c = b as Creature; if (!c.dead && !c.pet && c.target === a.nid && (c.state === 'stalk' || c.state === 'tele' || c.state === 'rec') && p.los(c.s.x, c.s.y, a.s.x, a.s.y)) close = true; });
    return close;
  }
  private endHide(a: Actor, why: string | null) { a.hiding = null; this.sink(a, 'combat', why ? { k: 'hide', ph: 'stop', msg: why } : { k: 'hide', ph: 'stop' }); }
  /* game.js finishHide: the attempt, 10 s before the next; a success hides and every creature on the character loses it */
  private hideStep(a: Actor) {
    const h = a.hiding!; if (a.ghost || !a.ch || a.realmId !== h.realm) { a.hiding = null; return; }
    if (Math.hypot(a.s.x - h.x0, a.s.y - h.y0) > HIDE.still) return this.endHide(a, 'Hiding interrupted by movement.');
    if (this.now < h.t1) return;
    a.hiding = null; this.hideCd(a).hide = this.now + HIDE.cd;
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const SF = this.SF, ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        const r = SF.SK.check(ch, 'hiding', 0, 100, { rng: this.rng, now: this.now, target: 'hide', locks: ch.statLocks }); note(SF, ch, before, 'hiding', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; return null;
      });
      if (why) return this.sink(a, 'combat', { k: 'hide', ph: 'stop', msg: why });
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    this.stats.hideTries++;
    if (!ok) return this.sink(a, 'combat', { k: 'hide', ph: 'fail', msg: "You can't seem to hide here." });
    a.hidden = true; a.quiet = { left: 0, acc: 0, used: false }; a.dirty = true; this.stats.hidden++;
    this.questHappened(a, { type: 'hide' });   // Stage 6 (game.js finishHide): Out of Sight
    const p = this.populations.get(a.realmId);
    if (p) for (const c of p.creatures.values()) if (c.target === a.nid && !c.pet) { c.state = 'return'; c.target = 0; c.why = 'lost its quarry'; }   // game.js finishHide
    if (a.armed) a.armed = 0;
    this.sink(a, 'combat', { k: 'hide', ph: 'hidden', msg: 'You have hidden yourself well. Moving reveals you unless you use Stealth; attacking, casting and most skills reveal you.' });
  }
  /* game.js stealthUse: 10 s apart; a success gives quiet steps, a failure reveals */
  private stealthUse(a: Actor): string | null {
    const SF = this.SF, ch = a.ch, no = stealthRefusal(SF, ch, !!a.hidden); if (no) return no;
    const cd = this.hideCd(a); if (this.now < cd.stealth) return `Stealth is not ready (${Math.ceil(cd.stealth - this.now)} s).`;
    cd.stealth = this.now + HIDE.stealthCd;
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], [lo, hi] = SF.SK.stealthWindow(SF.EQ.effective(ch).ar || 0);
        const r = SF.SK.check(ch, 'stealth', lo, hi, { rng: this.rng, now: this.now, target: 'stealth', locks: ch.statLocks }); note(SF, ch, before, 'stealth', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; return null;
      });
      if (why) return why;
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return null; }
    if (!ok) { this.reveal(a, REVEAL.stealth); return null; }
    const steps = SF.SK.stealthSteps(SF.SK.value(ch, 'stealth'));
    a.quiet = { left: steps, acc: 0, used: true }; a.dirty = true;
    this.sink(a, 'combat', { k: 'hide', ph: 'quiet', steps, msg: `You begin to move quietly: ${steps} step${steps > 1 ? 's' : ''}.` });
    return null;
  }
  /* ---------- MP-05-08d: the knowledge skills and Begging (lore.ts, docs/server/LORE.md) ----------
     lore { op: 'anatomy' | 'evalint' | 'forensic' | 'spirit' | 'beg', nid? } and item { op: 'armslore' | 'taste' | 'appraise', item }.
     The character hears combat { k: 'lore', op, ok, msg, … } (an appraisal first ph: 'begin', dur); a refusal is the return value. */
  get loreOn() { return !!this.SF; }
  get voyagesOn() { return !!(this.res && this.res.voyages && this.terrain); }   // UOR-1e: boats, ferries and moongates (voyage)
  private loreCdOf(a: Actor) { let c = this.loreCds.get(a.characterId); if (!c) this.loreCds.set(a.characterId, c = {}); return c; }
  /* game.js cdReady: a skill once in so many seconds (refused, it says how long) */
  private loreReady(a: Actor, op: string, cd: number): string | null {
    const c = this.loreCdOf(a), t = c[op] || 0; if (this.now < t) return `${LORE_NAME[op] || op} is not ready (${Math.ceil(t - this.now)} s).`;
    c[op] = this.now + cd; return null;
  }
  /* one skill roll as a command (its gain saved), with an item change inside it when it succeeds */
  private loreRoll(a: Actor, skill: string, target: string, onSuccess?: () => boolean): boolean | string {
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const SF = this.SF, ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        const r = SF.SK.check(ch, skill, 0, 100, { rng: this.rng, now: this.now, target, locks: ch.statLocks }); note(SF, ch, before, skill, r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; const changed = ok && onSuccess ? onSuccess() : false;
        if (changed) this.inventoryChanged(a, true);
        return null;
      });
      if (why) return why;
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return 'That could not be done.'; }
    this.stats.loreUses++; return ok;
  }
  private loreSay(a: Actor, op: string, ok: boolean, msg: string, x: object = {}) { this.sink(a, 'combat', Object.assign({ k: 'lore', op, ok, msg }, x)); }
  /* who a nid names for Anatomy and Evaluating Intelligence: yourself, another character, a creature or a pet, a townsperson */
  private loreTarget(a: Actor, nid: number | undefined, folk: boolean): { name: string; x: number; y: number; who: 'self' | 'char' | 'mon' | 'folk'; v?: Actor; c?: Creature } | string {
    if (!nid) return 'Select a creature or person first.';
    if (nid === a.nid) return { name: shownName(a.mg as Guise, a.info.name), x: a.s.x, y: a.s.y, who: 'self', v: a };
    const v = this.characterOf(a, nid); if (v) return { name: shownName(v.mg as Guise, v.info.name), x: v.s.x, y: v.s.y, who: 'char', v };
    const p = this.populations.get(a.realmId), c = p && p.byNid.get(nid);
    if (c && !c.dead && !c.hidden) { const pt = c.pet, name = pt ? (pt.owner === a.characterId ? 'your ' : (pt.ownerName || 'someone') + "'s ") + c.d.n.toLowerCase() : c.d.n; return { name, x: c.s.x, y: c.s.y, who: 'mon', c }; }
    if (folk) { const t = this.folk.get(a.realmId), f = t && t.byNid.get(nid); if (f) return { name: f.d.name.split(',')[0], x: f.s.x, y: f.s.y, who: 'folk' }; }
    return 'No valid target.';
  }
  private loreReach(a: Actor, x: number, y: number, r: number): string | null {
    if (Math.hypot(x - a.s.x, y - a.s.y) > r + LORE.lag) return `Move within ${Math.round(r * 10) / 10} m.`;
    const p = this.populations.get(a.realmId); if (p && !p.los(a.s.x, a.s.y, x, y)) return 'No line of sight.';
    return null;
  }
  lore(characterId: string, cmd: { op: string; nid?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'That skill is not available.';
    if (a.ghost) return 'Ghosts cannot do that.';
    switch (cmd.op) {
      case 'anatomy': return this.anatomyUse(a, cmd.nid);
      case 'evalint': return this.evalUse(a, cmd.nid);
      case 'forensic': return this.forensicUse(a, cmd.nid);
      case 'spirit': return this.spiritUse(a);
      case 'beg': return this.begUse(a, cmd.nid);
    }
    return 'Unknown skill.';
  }
  /* game.js anatomyCheck: a living body within 8 m and in sight; Anatomy learned, then read on the skill it has now */
  private anatomyUse(a: Actor, nid: number | undefined): string | null {
    const t = this.loreTarget(a, nid, false); if (typeof t === 'string') return t === 'No valid target.' ? 'Select a living creature or person for Anatomy.' : t;
    if (t.who !== 'self') { const no = this.loreReach(a, t.x, t.y, LORE.reach); if (no) return 'Move closer to study them.'; }
    const busy = this.loreReady(a, 'anatomy', LORE.cd); if (busy) return busy;
    const r = this.loreRoll(a, 'anatomy', 'anatomy'); if (typeof r === 'string') return r;
    const SF = this.SF, ana = SF.SK.value(a.ch, 'anatomy');
    const tv = t.v ? { str: t.v.ch.str, dex: t.v.ch.dex, stam: t.v.s.stam, maxStam: t.v.ch.dex } : (() => { const x = monT2A(t.c!.d); return { str: x.str, dex: x.dex, stam: x.dex, maxStam: x.dex }; })();
    this.loreSay(a, 'anatomy', true, anatomyLine(SF, ana, t.who === 'self', t.name, tv), { t: nid });
    return null;
  }
  /* game.js evalUse: anyone within 8 m and in sight, townsfolk too */
  private evalUse(a: Actor, nid: number | undefined): string | null {
    const t = this.loreTarget(a, nid, true); if (typeof t === 'string') return t === 'No valid target.' ? 'Tap a creature or person to judge.' : t;
    const busy = this.loreReady(a, 'evalint', LORE.cd); if (busy) return busy;
    if (t.who !== 'self') { const no = this.loreReach(a, t.x, t.y, LORE.reach); if (no) return no; }
    const r = this.loreRoll(a, 'evaluatingintelligence', 'evalint'); if (typeof r === 'string') return r;
    if (!r) { this.loreSay(a, 'evalint', false, LORE_FAIL.evalint, { t: nid }); return null; }
    const iv = t.v ? t.v.ch.int : t.who === 'folk' ? LORE.folkInt : creatureInt(t.c!.d);
    this.loreSay(a, 'evalint', true, evalLine(this.SF, this.SF.SK.value(a.ch, 'evaluatingintelligence'), t.name, t.who === 'char' || t.who === 'folk', iv), { t: nid });
    return null;
  }
  /* ITEM_SKILL.armslore and ITEM_SKILL.taste (item ops): the piece in the pack (Arms Lore: or worn) */
  private itemLore(a: Actor, op: 'armslore' | 'taste', sid: string | undefined): string | null {
    const SF = this.SF, ch = a.ch, it = sid ? (op === 'armslore' ? findSid(allItems(ch), sid) : findSid(ch.pack.items, sid)) : null;
    const no = op === 'armslore' ? armsLoreRefusal(SF, it) : tasteRefusal(SF, it); if (no) return no;
    const busy = this.loreReady(a, op, LORE.cd); if (busy) return busy;
    if (a.hidden) this.reveal(a, REVEAL.skill);   // game.js useAbilityReveal
    const r = this.loreRoll(a, op === 'armslore' ? 'armslore' : 'tasteidentification', op, op === 'taste' ? () => { if (it.tasted) return false; it.tasted = true; ch.pack.ver = (ch.pack.ver || 0) + 1; return true; } : undefined);
    if (typeof r === 'string') return r;
    if (!r) { this.loreSay(a, op, false, LORE_FAIL[op], { item: it.sid }); return null; }
    if (op === 'armslore') this.loreSay(a, op, true, armsLoreLine(SF, SF.SK.value(ch, 'armslore'), it), { item: it.sid });
    else { const tl = tasteLine(SF, it); this.loreSay(a, op, true, tl.msg, { item: it.sid, poison: tl.poison }); }
    return null;
  }
  /* game.js appraise: SF.APPRAISE_TIME standing still; the roll when it is up (appraiseStep) */
  private appraiseStart(a: Actor, sid: string | undefined): string | null {
    const it = sid ? findSid(a.ch.pack.items, sid) : null; if (!it || !this.SF.ITEMS[it.id]) return 'That item is gone.';
    if (this.appraisals.has(a.characterId)) return 'You are already appraising something.';
    this.appraisals.set(a.characterId, { realm: a.realmId, sid: it.sid, t1: this.now + this.SF.APPRAISE_TIME, x0: a.s.x, y0: a.s.y });
    this.sink(a, 'combat', { k: 'lore', op: 'appraise', ph: 'begin', item: it.sid, dur: this.SF.APPRAISE_TIME });
    return null;
  }
  private appraiseStep(a: Actor) {
    const t = this.appraisals.get(a.characterId)!; if (a.ghost || !a.ch || a.realmId !== t.realm) { this.appraisals.delete(a.characterId); return; }
    if (Math.hypot(a.s.x - t.x0, a.s.y - t.y0) > HIDE.still) { this.appraisals.delete(a.characterId); return this.loreSay(a, 'appraise', false, 'Appraising interrupted by movement.', { ph: 'stop' }); }
    if (this.now < t.t1) return;
    this.appraisals.delete(a.characterId);
    const SF = this.SF, ch = a.ch, it = findSid(ch.pack.items, t.sid); if (!it) return this.loreSay(a, 'appraise', false, 'That item is gone.', { ph: 'stop' });
    const r = this.loreRoll(a, 'itemidentification', 'appraise', () => { if (!it.unid) return false; delete it.unid; ch.pack.ver = (ch.pack.ver || 0) + 1; return true; });
    if (typeof r === 'string') return this.loreSay(a, 'appraise', false, r, { ph: 'stop' });
    if (!r) return this.loreSay(a, 'appraise', false, LORE_FAIL.appraise, { item: it.sid });
    this.loreSay(a, 'appraise', true, appraiseLine(SF, SF.SK.value(ch, 'itemidentification'), it), { item: it.sid, magic: magicName(SF, it) || undefined });
  }
  /* game.js forensicUse: remains within 3 m (the chosen ones, else the nearest), else a chest within 2 m whose lock was forced */
  private forensicUse(a: Actor, nid: number | undefined): string | null {
    const body = (() => {
      const ok = (r: Remains | undefined) => !!r && r.realmId === a.realmId && !r.pile && !r.chest && !r.ship && Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) <= LORE.forensicReach + LORE.lag;
      if (nid !== undefined) { const r = this.remains.get(nid); if (ok(r)) return r!; }
      let best: Remains | null = null, bd = 1e9;
      for (const r of this.remains.values()) if (ok(r)) { const d = Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y); if (d < bd) { bd = d; best = r; } }
      return best;
    })();
    let chest: ChestState | null = null;
    if (!body && this.chestsOn) { let bd = 1e9; for (const c of this.chestsOf(a.realmId).values()) { const d = Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y); if (c.picked && !c.gone && d <= LORE.chestReach + LORE.lag && d < bd) { bd = d; chest = c; } } }
    if (!body && !chest) return 'Examine a body, or a chest whose lock was forced.';
    const busy = this.loreReady(a, 'forensic', LORE.cd); if (busy) return busy;
    if (a.hidden) this.reveal(a, REVEAL.skill);
    const r = this.loreRoll(a, 'forensicevaluation', 'forensic'); if (typeof r === 'string') return r;
    if (!r) { this.loreSay(a, 'forensic', false, LORE_FAIL.forensic); return null; }
    const s = this.SF.SK.value(a.ch, 'forensicevaluation'), you = a.info.name;
    if (body) {
      const mine = body.owner === a.characterId;
      this.loreSay(a, 'forensic', true, forensicBodyLine(s, { mine, who: remainsWho(body.name), ago: body.died !== undefined ? this.now - body.died : null, killer: killerOf(body.killer), you }), { t: body.nid });
    } else this.loreSay(a, 'forensic', true, forensicLockLine(s, this.now - chest!.picked!.at, chest!.picked!.by, you), { x: chest!.x, y: chest!.y });
    return null;
  }
  /* game.js spiritUse: 10 s apart; a success opens the netherworld for SK.spiritFor(skill) s (the page hears the dead) */
  private spiritUse(a: Actor): string | null {
    const busy = this.loreReady(a, 'spirit', LORE.spiritCd); if (busy) return busy;
    if (a.hidden) this.reveal(a, REVEAL.skill);
    const r = this.loreRoll(a, 'spiritspeak', 'spirit'); if (typeof r === 'string') return r;
    if (!r) { this.loreSay(a, 'spirit', false, LORE_FAIL.spirit); return null; }
    const d = this.SF.SK.spiritFor(this.SF.SK.value(a.ch, 'spiritspeak')); a.spiritUntil = this.now + d;
    this.loreSay(a, 'spirit', true, SPIRIT_LINE, { dur: d });
    return null;
  }
  /* game.js begUse: a townsperson (no guard) within 2.5 m and in sight, 10 s apart. Each gives once in 10 minutes; a refusal holds
     them a minute. A success is gold from their purse (a source: journal 'beg', category begging). */
  private begUse(a: Actor, nid: number | undefined): string | null {
    const SF = this.SF, B = SF.SK.BEG, t = this.folk.get(a.realmId), f = nid && t ? t.byNid.get(nid) : undefined;
    if (!f || f.d.role === 'guard' || f.d.prof === 'guard') return 'Tap the person to beg from.';
    const no = this.loreReach(a, f.s.x, f.s.y, B.range); if (no) return no;
    const busy = this.loreReady(a, 'beg', B.delay); if (busy) return busy;
    if (a.hidden) this.reveal(a, REVEAL.skill);
    const key = a.realmId + '|' + f.d.id, day = Math.floor(this.now / LORE.day), name = f.d.name.split(',')[0];
    const p = purseNow(this.begPurses.get(key), f.d.id, day); this.begPurses.set(key, p);
    if (this.now < p.at) { this.loreSay(a, 'beg', false, '', { t: nid, reply: pickOf(BEG_LINES.again, this.rng) }); return null; }
    const ask = pickOf(BEG_LINES.ask, this.rng);
    let g = 0;
    const r = this.loreRoll(a, 'begging', 'beg', () => {
      if (!p.gold) return false;
      g = SF.SK.begAmount(SF.SK.value(a.ch, 'begging'), p.gold, this.rng);
      SF.EQ.payFound(a.ch, g);   // QA 12-17 F3: never past the carrying limit, the overflow goes to the bank
      if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'beg', category: 'begging', gold: g, moves: { [a.characterId]: g }, items: [{ def: 'gold', qty: g, to: a.characterId }], detail: { folk: f.d.id } });
      return true;
    });
    if (typeof r === 'string') return r;
    if (!r || !g) { p.at = this.now + LORE.refuseHold; this.loreSay(a, 'beg', false, '', { t: nid, ask, reply: pickOf(BEG_LINES.no, this.rng) }); return null; }
    p.gold -= g; p.at = this.now + B.perPerson; this.stats.begged += g;
    this.loreSay(a, 'beg', true, `${name} gives you ${g} gold.`, { t: nid, ask, reply: pickOf(BEG_LINES.yes, this.rng), gold: g });
    return null;
  }
  /* ---------- UOR-1e: Tracking (tracking.ts, docs/server/TRACKING.md) ----------
     track { op: 'look', kind } | { op: 'follow', nid } | { op: 'stop' }. The character hears combat { k: 'track', ph, … }; a refusal
     is the return value. */
  get trackOn() { return !!this.SF; }
  private trackOf(a: Actor) { let t = this.tracks.get(a.characterId); if (!t) this.tracks.set(a.characterId, t = freshTrack()); return t; }
  private trackSay(a: Actor, ph: string, x: object = {}) { this.sink(a, 'combat', Object.assign({ k: 'track', ph }, x)); }
  track(characterId: string, cmd: { op: string; kind?: string; nid?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'Tracking is not available.';
    const t = this.trackOf(a);
    if (cmd.op === 'stop') { if (t.trail) { t.trail = null; this.trackSay(a, 'stop'); } return null; }
    if (a.ghost) return 'Ghosts cannot do that.';
    if (cmd.op === 'follow') return this.trackFollow(a, t, cmd.nid);
    if (cmd.op !== 'look' || !TRACK_KINDS.includes(cmd.kind as TrackKind)) return 'Choose animals, monsters or people.';
    const cd = this.loreCdOf(a); if (this.now < (cd.track || 0)) return TRACK_LINES.wait(Math.ceil(cd.track - this.now));
    cd.track = this.now + TRACK.cd;   // game.js skillDelay('track', 10); Tracking keeps a hidden tracker hidden (KEEPS_HIDDEN)
    const r = this.loreRoll(a, 'tracking', 'track'); if (typeof r === 'string') return r;
    this.stats.tracks++;
    const kind = cmd.kind as TrackKind, list = r ? this.trackList(a, kind, this.SF.SK.trackRange(this.SF.SK.value(a.ch, 'tracking'))) : [];
    t.kind = kind; t.list = list.map(o => o.nid); t.listUntil = this.now + TRACK.listFor;
    const prints = r && kind === 'people' && this.aftermathOn ? this.aftermathOf(a.realmId).read(this.sceneWatcher(a), this.SF.SK.value(a.ch, 'tracking')) : null;   // a robbery's trail close by (aftermath.ts)
    if (!list.length) { this.trackSay(a, 'list', { kind, ok: !!r, list: [], msg: prints || TRACK_LINES.none }); return null; }
    if (prints) this.sink(a, 'combat', { k: 'road', ph: 'read', say: prints });
    this.trackSay(a, 'list', { kind, ok: true, list: list.map(o => ({ nid: o.nid, name: o.name, x: r3(o.x), y: r3(o.y), d: Math.round(o.d) })) });
    return null;
  }
  /* game.js trackList: everyone of that kind within range, nearest first */
  private trackList(a: Actor, kind: TrackKind, range: number): Sighting[] {
    const out: Sighting[] = [];
    this.near(a.realmId, a.s.x, a.s.y, range, b => { if (b === a) return; const w = this.trackWho(b); if (w && w.kind === kind) out.push({ nid: b.nid, name: w.name, x: b.s.x, y: b.s.y, d: Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y) }); });
    return nearest(out);
  }
  /* what kind of trail a body leaves, and its name, or null (game.js trackKind: offline 'npc' and allies are people) */
  private trackWho(b: Body): { kind: TrackKind; name: string } | null {
    if (b.cell === -1) return null;
    switch (b.kind) {
      case 'player': { const v = b as Actor; return v.ch && !v.ghost && !v.hidden ? { kind: 'people', name: shownName(v.mg as Guise, v.info.name) } : null; }
      case 'creature': { const c = b as Creature, k = creatureKind(c); return k ? { kind: k, name: c.d.n } : null; }
      case 'folk': return { kind: 'people', name: (b as Folk).d.name.split(',')[0] };
      case 'guard': return { kind: 'people', name: (b as Guard).name };
      case 'npc': return { kind: 'people', name: (b as Keeper).post.name };
    }
    return null;
  }
  private trackBody(realmId: string, nid: number): Body | null {
    const v = this.byNid.get(nid); if (v && v.kind === 'player') return v.realmId === realmId ? v : null;
    let found: Body | null = null;
    const c = this.populations.get(realmId)?.byNid.get(nid); if (c) return c;
    const f = this.folk.get(realmId)?.byNid.get(nid); if (f) return f;
    for (const g of this.grid.values()) { for (const o of g) if (o.nid === nid && o.realmId === realmId) { found = o; break; } if (found) break; }   // a guard or a shopkeeper (rare: once per follow)
    return found;
  }
  /* game.js trackFollow: one of the last list, followed for TRACK.follow seconds within 1.5 × the range */
  private trackFollow(a: Actor, t: TrackState, nid: number | undefined): string | null {
    if (!nid || !t.list.includes(nid) || this.now > t.listUntil) return 'Look for tracks first, then choose whose trail to follow.';
    const b = this.trackBody(a.realmId, nid), w = b && this.trackWho(b); if (!b || !w) return TRACK_LINES.lost;
    t.trail = { nid, until: this.now + TRACK.follow, range: this.SF.SK.trackRange(this.SF.SK.value(a.ch, 'tracking')) * TRACK.rangeMul, name: w.name, body: b };
    this.trackSay(a, 'trail', { nid, name: w.name, x: r3(b.s.x), y: r3(b.s.y), d: Math.round(Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y)), msg: TRACK_LINES.found(w.name) });
    return null;
  }
  /* game.js trackUpdate, once a second for each trail */
  private trackStep(a: Actor) {
    const t = this.tracks.get(a.characterId), tr = t && t.trail; if (!tr) return;
    const b = a.ghost || tr.body.realmId !== a.realmId ? null : tr.body as Body, w = b && this.trackWho(b), d = b ? Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y) : 1e9;
    if (!b || !w || d > tr.range || this.now > tr.until) { t!.trail = null; this.trackSay(a, 'cold', { nid: tr.nid, msg: TRACK_LINES.cold }); return; }
    this.trackSay(a, 'trail', { nid: tr.nid, name: tr.name, x: r3(b.s.x), y: r3(b.s.y), d: Math.round(d) });
  }
  /* ---------- UOR-1e: lockboxes, keys and practice boxes (locks.ts on shared/locks.js, docs/server/LOCKS.md) ----------
     lock { op: 'lock' | 'unlock' | 'pick' | 'arm' | 'untrap' | 'stop', item }. The character hears combat { k: 'lock', op, ok, msg,
     item, ph? }; a refusal is the return value. */
  get locksOn() { return !!this.SF; }
  private lockSay(a: Actor, op: string, ok: boolean, msg: string, x: object = {}) { this.sink(a, 'combat', Object.assign({ k: 'lock', op, ok, msg }, x)); }
  lockCmd(characterId: string, cmd: { op: string; item?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'Locks are not available.';
    if (cmd.op === 'stop') { const j = this.boxJobs.get(characterId); if (j) { this.boxJobs.delete(characterId); this.lockSay(a, j.op, false, '', { ph: 'stop', item: j.sid }); } return null; }
    if (a.ghost) return 'Ghosts cannot handle items.';
    const SF = this.SF, it = boxOf(SF, a.ch, cmd.item, cmd.op === 'arm' || cmd.op === 'untrap' ? 'trappable' : 'lockable'); if (typeof it === 'string') return it;
    const no = boxRefusal(SF, a.ch, cmd.op, it); if (no) return no;
    if (cmd.op === 'lock' || cmd.op === 'unlock' || cmd.op === 'arm') {
      let msg = '';
      const why = this.command(a.characterId, () => {
        if (cmd.op === 'lock') { LOCKS.lock(it); msg = LOCKS.LINES.locked(LOCKS.level(it)); }
        else if (cmd.op === 'unlock') { LOCKS.unlock(it); msg = LOCKS.LINES.unlocked; }
        else { it.armed = true; it.power = boxPower(it); msg = BOX_LINES.armed(it.power); }
        a.ch.pack.ver = (a.ch.pack.ver || 0) + 1; this.inventoryChanged(a, true); return null;
      });
      if (why) return why;
      this.stats.locksTurned++; this.lockSay(a, cmd.op, true, msg, { item: it.sid }); return null;
    }
    const j = this.boxJobs.get(characterId); if (j) return j.sid === it.sid && j.op === cmd.op ? null : BOX_LINES.busy;
    if (cmd.op === 'untrap') { const cd = this.devCd(characterId); if (this.now < cd.untrap) return `Remove Trap is not ready (${Math.ceil(cd.untrap - this.now)} s).`; cd.untrap = this.now + BOX.untrapCd; }   // game.js cdReady('untrap', 10), shared with chests
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.pick) this.endPick(a, null); if (a.coat) this.endCoat(a, null);   // one task at a time (game.js P.task)
    if (a.hidden) this.reveal(a, REVEAL.skill);   // game.js useAbilityReveal: Lockpicking and Remove Trap reveal
    const dur = cmd.op === 'pick' ? SF.LOCK_TIME : BOX.untrapTime;
    this.boxJobs.set(characterId, { op: cmd.op as 'pick' | 'untrap', realm: a.realmId, sid: it.sid, t1: this.now + dur, x0: a.s.x, y0: a.s.y });
    this.lockSay(a, cmd.op, true, '', { ph: 'begin', item: it.sid, dur });
    return null;
  }
  private boxStep(a: Actor) {
    const j = this.boxJobs.get(a.characterId)!; if (a.ghost || !a.ch || a.realmId !== j.realm) { this.boxJobs.delete(a.characterId); return; }
    if (Math.hypot(a.s.x - j.x0, a.s.y - j.y0) > BOX.still) { this.boxJobs.delete(a.characterId); return this.lockSay(a, j.op, false, BOX_LINES.moved, { ph: 'stop', item: j.sid }); }
    if (this.now < j.t1) return;
    this.boxJobs.delete(a.characterId);
    /* SF-QA-013: a stale completion (the box gone, opened or disarmed meanwhile, no lockpick left) changes nothing */
    const SF = this.SF, ch = a.ch, it = boxOf(SF, ch, j.sid, j.op === 'pick' ? 'lockable' : 'trappable');
    const stale = typeof it === 'string' ? it : boxRefusal(SF, ch, j.op, it); if (stale) return this.lockSay(a, j.op, false, stale === LOCKS.LINES.noPick ? LOCKS.LINES.lost : stale, { ph: 'stop', item: j.sid });
    let ok = false, broke = false, sprung = false;
    try {
      const why = this.command(a.characterId, () => {
        const before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], skill = j.op === 'pick' ? 'lockpicking' : 'removetrap';
        const [lo, hi] = j.op === 'pick' ? SF.SK.lockWindow(LOCKS.level(it)) : SF.SK.trapWindow(boxPower(it));
        const r = SF.SK.check(ch, skill, lo, hi, { rng: this.rng, now: this.now, target: j.op === 'pick' ? 'lock' : 'untrap', locks: ch.statLocks }); note(SF, ch, before, skill, r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success;
        if (j.op === 'pick') {
          this.stats.picks++;
          if (ok) LOCKS.picked(it, shownName(a.mg as Guise, a.info.name), this.now);
          else if (LOCKS.breaks(this.rng())) {
            const pick = ch.pack.items.find((i: any) => i.id === 'lockpick');
            if (pick && SF.removeQty(ch.pack, 'lockpick', 1)) {
              broke = true;
              if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'lock.pick', moves: {}, items: [{ sid: pick.sid, def: 'lockpick', qty: 1, from: a.characterId }], detail: { box: it.sid, broke: true } });
            }
          }
        } else if (ok) { it.armed = false; this.stats.boxesDisarmed++; }
        else if (this.rng() < BOX.breakTrap) { it.armed = false; sprung = true; }
        if (ok || broke || sprung) { ch.pack.ver = (ch.pack.ver || 0) + 1; this.inventoryChanged(a, true); }
        return null;
      });
      if (why) return this.lockSay(a, j.op, false, why, { ph: 'stop', item: j.sid });
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (j.op === 'pick') return this.lockSay(a, 'pick', ok, ok ? LOCKS.LINES.yield : broke ? LOCKS.LINES.broke : LOCKS.LINES.fail, { item: j.sid });
    if (ok) return this.lockSay(a, 'untrap', true, BOX_LINES.disarmed, { item: j.sid });
    if (!sprung) return this.lockSay(a, 'untrap', false, BOX_LINES.failTrap, { item: j.sid });
    this.lockSay(a, 'untrap', false, BOX_LINES.sprung, { item: j.sid, sprung: true });
    this.damagePlayer(a, springDamage(it), 'practice box');
  }
  /* ---------- MP-05-08b: Snooping and Stealing (server/src/world/theft.ts, docs/server/THEFT.md) ----------
     thief { op: 'snoop' | 'steal' | 'stop', nid?, item? }. The thief hears combat { k: 'theft', ph: 'pack' (nid, name, items: what a
     snoop saw, sent again after each steal from it) | 'peek' (a failed snoop) | 'begin' (dur) | 'stop' (msg) | 'done' (ok, caught?,
     msg, itemDef?, qty?) }; the one robbed or snooped on, when it notices, combat { k: 'theft', ph: 'noticed', t, msg }; a creature
     that catches a thief shouts { k: 'shout', t, say }. */
  get theftOn() { return !!this.SF; }
  thief(characterId: string, cmd: { op: string; nid?: number; item?: string; standard?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.SF) return 'Snooping and Stealing are not available.';
    if (cmd.op === 'stop') { if (a.stealing) this.endSteal(a, null); return null; }
    if (a.ghost) return 'Ghosts cannot do that.';
    if (cmd.op === 'steal' && typeof cmd.standard === 'string') return this.stdStealStart(a, cmd.standard);   // BW-06: a town's standard
    if (!Number.isSafeInteger(cmd.nid)) return 'Choose whose pack.';
    if (cmd.op === 'snoop') return this.snoop(a, cmd.nid!);
    if (cmd.op === 'steal') return this.stealStart(a, cmd.nid!, cmd.item);
    return 'Unknown thief command.';
  }
  private thiefCd(a: Actor) { let c = this.thiefCds.get(a.characterId); if (!c) this.thiefCds.set(a.characterId, c = { snoop: 0, steal: 0 }); return c; }
  /* whose pack: a living humanoid creature nobody owns, or another living character in view (game.js packOwner) */
  private markOf(a: Actor, nid: number): { c: Creature; p: Population; v?: undefined; s: { x: number; y: number }; name: string } | { v: Actor; c?: undefined; s: { x: number; y: number }; name: string } | null {
    const t = this.creatureOf(a, nid); if (t) return HUMANOID[t.c.type] && !t.c.practice && !t.c.gm ? { c: t.c, p: t.p, s: t.c.s, name: t.c.d.n } : null;   // SBX-8: no snooping or stealing from a Game Master's event creature (its pack would be new value)
    const v = this.characterOf(a, nid); return v ? { v, s: v.s, name: shownName(v.mg as Guise, v.info.name) } : null;
  }
  /* game.js inReach: within reach and in sight */
  private theftReach(a: Actor, at: { x: number; y: number }, slack = 0): string | null {
    const r = this.SF.SK.STEAL.range; if (Math.hypot(at.x - a.s.x, at.y - a.s.y) > r + slack) return `Move within ${Math.round(r * 10) / 10} m.`;
    const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, at.x, at.y)) return 'No line of sight.';
    return null;
  }
  /* a creature's pack, rolled the first time it is needed (game.js npcPack); broken items are dropped */
  private bagOf(c: Creature): Bag {
    if (!c.bag) { const items = rollPack(this.SF, c.d as any, this.crng); stamp(this.SF, items); c.bag = { items, ver: 0 }; }
    else if (c.bag.items.some((it: any) => !this.SF.itemShapeOk(it))) c.bag.items = c.bag.items.filter((it: any) => this.SF.itemShapeOk(it));
    return c.bag;
  }
  private packSeen(a: Actor, nid: number, m: NonNullable<ReturnType<World['markOf']>>) {
    const items = m.c ? this.bagOf(m.c).items : m.v!.ch.pack.items;
    a.snooped = nid; this.sink(a, 'combat', { k: 'theft', ph: 'pack', nid, name: m.name, items: packView(this.SF, items, (it: any) => shownItem(this.SF, it)) });
  }
  /* game.js snoopUse: a second apart; reveals; Snooping across 0-100; a failure is noticed */
  private snoop(a: Actor, nid: number): string | null {
    const SF = this.SF, cd = this.thiefCd(a); if (this.now < cd.snoop) return `Snooping is not ready (${Math.ceil(cd.snoop - this.now)} s).`;
    const m = this.markOf(a, nid); if (!m) return 'You cannot look into that.';
    { const no = this.theftReach(a, m.s); if (no) return no; }
    cd.snoop = this.now + THEFT.snoopCd;
    if (a.hidden) this.reveal(a, THEFT_LINES.reveal);   // snooping unhides (UOSA)
    if ((a.mg as Meditation).med) this.endMeditate(a, MED_LINES.focus);
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        const r = SF.SK.check(ch, 'snooping', 0, 100, { rng: this.rng, now: this.now, target: 'snoop', locks: ch.statLocks }); note(SF, ch, before, 'snooping', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; return null;
      });
      if (why) return why;
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return null; }
    this.stats.snoops++;
    if (!ok) {
      this.stats.snoopsFailed++; this.sink(a, 'combat', { k: 'theft', ph: 'peek', msg: THEFT_LINES.peek });
      if (m.c) { if (!m.c.target) m.p.provoked(m.c, a.nid, 'caught a snoop'); }   // game.js snoopUse: one after nobody turns on you
      else this.sink(m.v!, 'combat', { k: 'theft', ph: 'noticed', t: a.nid, msg: THEFT_LINES.noticedSnoop(shownName(a.mg as Guise, a.info.name)) });
      return null;
    }
    this.packSeen(a, nid, m);
    return null;
  }
  /* game.js stealStart: a Greenhand never steals and is never stolen from; 10 s between attempts; 1 s standing still */
  private stealStart(a: Actor, nid: number, sid?: string): string | null {
    const SF = this.SF; { const no = thiefRefusal(GH, !!a.ghost, GH.active(a.gh)); if (no) return no; }
    const m = this.markOf(a, nid); if (!m) return 'You cannot steal from that.';
    { const no = this.theftReach(a, m.s); if (no) return no; }
    if (m.c && m.c.target === a.nid) return THEFT_LINES.watching;
    if (m.v && GH.active(m.v.gh)) return THEFT_LINES.greenhandVictim;
    if (a.stealing) return null;   // already at it
    const cd = this.thiefCd(a); if (this.now < cd.steal) return `Stealing is not ready (${Math.ceil(cd.steal - this.now)} s).`;
    cd.steal = this.now + SF.SK.STEAL.delay;
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.pick) this.endPick(a, null); if (a.coat) this.endCoat(a, null); if (a.hiding) this.endHide(a, null);   // one task at a time (game.js P.task)
    if ((a.mg as Meditation).med) this.endMeditate(a, MED_LINES.focus);
    a.stealing = { nid, sid, realm: a.realmId, t1: this.now + THEFT.wind, x0: a.s.x, y0: a.s.y, hid: !!a.hidden };
    this.sink(a, 'combat', { k: 'theft', ph: 'begin', dur: THEFT.wind });
    return null;
  }
  private endSteal(a: Actor, why: string | null) { a.stealing = null; this.sink(a, 'combat', why ? { k: 'theft', ph: 'stop', msg: why } : { k: 'theft', ph: 'stop' }); }
  /* game.js TASKS.steal: the item, the check and the notice. From a character, both characters' items move all or nothing in memory
     and are then written as one transaction (onPair), as a trade is; from a creature, the thief's items are written at once. */
  private stealStep(a: Actor) {
    const s = a.stealing!; if (a.ghost || !a.ch || a.realmId !== s.realm) { a.stealing = null; return; }
    if (Math.hypot(a.s.x - s.x0, a.s.y - s.y0) > THEFT.still) return this.endSteal(a, THEFT_LINES.moved);
    if (a.task || a.craft || a.pick || a.coat || a.hiding || this.tames.has(a.characterId) || (!s.hid && a.hidden)) return this.endSteal(a, THEFT_LINES.other);   // one task at a time (game.js P.task): another one, or hiding, gives the steal up (security review)
    if (this.now < s.t1) return;
    a.stealing = null;
    if (s.std) return this.stdStealLand(a, s.std);   // BW-06
    const SF = this.SF, m = this.markOf(a, s.nid);
    if (!m || this.theftReach(a, m.s, THEFT.slack)) return this.endSteal(a, THEFT_LINES.slips);
    const v = m.v || null;
    if (v) {
      if (GH.active(v.gh)) return this.endSteal(a, THEFT_LINES.greenhandVictim);
      const block = this.hasTransit(a.characterId) || this.hasTransit(v.characterId) ? 'Something is still being saved. Try again in a moment.' : this.pairBlock(a, v);
      if (block) { this.thiefCd(a).steal = 0; return this.endSteal(a, block.replace('Accept again', 'Try again')); }   // nothing was tried: the next attempt may come at once (security review: a victim's write in flight must not cost the thief its 10 s)
    }
    const bag = m.c ? this.bagOf(m.c) : null, from = v ? v.ch.pack : bag!;
    let snapA: any, snapV: any = null, bag0: any[] | null = null, marks: ReturnType<Ledger['mark']>[] = [];
    try {
      snapA = structuredClone(a.ch); if (v) snapV = structuredClone(v.ch); if (bag) bag0 = structuredClone(bag.items);
      marks = this.ledger ? [this.ledger.mark(a.characterId, a.realmId)].concat(v ? [this.ledger.mark(v.characterId, v.realmId)] : []) : [];
    } catch (e) { this.fault('steal', e); return this.endSteal(a, 'The steal could not be completed.'); }
    const putBack = () => {
      for (const [x, s0] of ([[a, snapA]] as [Actor, any][]).concat(v ? [[v, snapV]] : [])) { for (const k of Object.keys(x.ch)) if (!(k in s0)) delete x.ch[k]; Object.assign(x.ch, s0); }
      if (bag && bag0) { bag.items = bag0; bag.ver++; }
      for (const mk of marks) this.ledger!.rollback(mk);
    };
    let took: { def: string; qty: number; name: string } | null = null, ok = false, caught = false, why: string | null = null;
    try {
      const ch = a.ch, skill = SF.SK.value(ch, 'stealing'), pick = stealPick(SF, from.items, s.sid, skill, this.crng);
      if ('why' in pick) return this.endSteal(a, pick.why);   // nothing rolled, nothing changed (game.js TASKS.steal)
      const before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], [lo, hi] = SF.SK.stealWindow(pick.stones);
      const r = SF.SK.check(ch, 'stealing', lo, hi, { rng: this.rng, now: this.now, target: 'steal', locks: ch.statLocks }); note(SF, ch, before, 'stealing', r.learn, learned);
      ok = !!r.success; caught = this.crng() < SF.SK.caughtChance(skill);
      if (ok) {
        const it = pick.it, def = it.id, whole = pick.qty === it.qty, sid = whole && typeof it.sid === 'string' ? it.sid : undefined, name = SF.itemName(Object.assign({}, it, { qty: pick.qty }));
        const gA0 = goldOf(SF, ch), gV0 = v ? goldOf(SF, v.ch) : 0;
        const t = SF.transfer(from, ch.pack, it.uid, pick.qty, { cap: SF.EQ.capFor(ch) });
        if (!t.ok) why = String(t.reason || 'You cannot carry that.');
        else {
          /* a part split off arrives without an id: it gets one no item of either side holds */
          const used = new Set<string>(allItems(ch).concat(v ? allItems(v.ch) : bag!.items).map((i: any) => i.sid).filter((x: any) => typeof x === 'string'));
          stamp(SF, allItems(ch).filter((i: any) => typeof i.sid !== 'string'), used);
          const dA = goldOf(SF, ch) - gA0, move: ItemMove = Object.assign(sid ? { sid } : {}, { def, qty: pick.qty, to: a.characterId }) as ItemMove;
          if (v) {
            const dV = goldOf(SF, v.ch) - gV0; if (dA + dV !== 0) throw new Error(`a theft did not conserve gold (${dA} + ${dV})`);
            move.from = v.characterId;
            if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'steal', req: null, moves: { [a.characterId]: dA, [v.characterId]: dV }, items: [move], detail: { from: v.characterId } });
          } else {
            bag!.ver++;
            if (this.ledger) this.ledger.character(a.characterId, { realm: a.realmId, op: 'steal', category: 'loot', gold: dA, moves: { [a.characterId]: dA }, items: [move], detail: { mon: m.c!.type, creature: m.c!.id } });   // a source: the pack was never in the economy
          }
          took = { def, qty: pick.qty, name };
        }
      }
      if (learned.length) this.learned(a, learned);
    } catch (e) {
      this.fault('steal', e);
      try { putBack(); } catch (e2) { this.fault('steal undo', e2); this.stats.undoFailed++; this.onUndoFailed(a.characterId, new UndoFailed(a.characterId, e2)); return; }
      return this.endSteal(a, 'The steal could not be completed.');
    }
    this.stats.steals++;
    /* the write is handed over FIRST (as tradeCommit does); the notices after it never stop the law from seeing a caught thief */
    if (took) {
      this.stats.stolen++;
      if (v) { this.stats.stolenFromPeople++; a.invDirty = false; v.invDirty = false; this.onPair(a, v, 'steal'); }
      else { a.invDirty = false; this.onInventory(a); }
    }
    try {
      if (took) { this.refreshInventory(a, false); if (v) this.refreshInventory(v, false); }
      this.sink(a, 'combat', Object.assign({ k: 'theft', ph: 'done', ok: !!took, msg: took ? THEFT_LINES.stole(took.qty, took.name) : why || THEFT_LINES.fail }, took ? { itemDef: took.def, qty: took.qty } : {}, caught ? { caught: true } : {}));
    } catch (e) { this.fault('steal notice', e); }
    if (caught) this.caughtStealing(a, m);
    try { if (a.snooped === s.nid && !a.ghost) { const m2 = this.markOf(a, s.nid); if (m2) this.packSeen(a, s.nid, m2); } } catch (e) { this.fault('steal notice', e); }   // the snoop window shows what is left
  }
  /* MP-05-08b (security review): a creature pack restored from the population row gets new item ids. The row is saved every minute,
     apart from the thieves' writes: after a crash it can still hold an item a thief took, and its old session uids mean nothing to
     this process. Bag items were never in the economy, so nothing refers to them. */
  freshBags(realmId: string) {
    const p = this.populations.get(realmId); if (!p || !this.SF) return;
    for (const c of p.creatures) if (c.bag) { c.bag.items = c.bag.items.filter((it: any) => it && this.SF.ITEMS[it.id]).map((it: any) => { const o = Object.assign({}, it); delete o.uid; delete o.sid; return o; }); stamp(this.SF, c.bag.items); c.bag.items = c.bag.items.filter((it: any) => this.SF.itemShapeOk(it)); }
  }
  /* game.js TASKS.steal 'caught': revealed; a creature turns on the thief and shouts; a character notices, and it is a crime */
  private caughtStealing(a: Actor, m: NonNullable<ReturnType<World['markOf']>>) {
    this.stats.thievesCaught++;
    this.reveal(a, THEFT_LINES.caught);
    if (m.c) { m.p.provoked(m.c, a.nid, 'caught a thief'); this.event(a.realmId, m.c.s.x, m.c.s.y, { k: 'shout', t: m.c.nid, say: 'Thief!' }); return; }
    const v = m.v!, an = shownName(a.mg as Guise, a.info.name);
    this.sink(v, 'combat', { k: 'theft', ph: 'noticed', t: a.nid, msg: THEFT_LINES.noticedSteal(an) });
    const L = this.lawOf(a.realmId), before = this.notoOf(a);   // the PvP law: stealing caught in the act is a crime (docs/design/PVP_LAW.md)
    L.crime(a.characterId, this.now, 'theft');
    this.sink(a, 'combat', { k: 'law', ph: 'crime', msg: before === 'innocent' ? THEFT_LINES.crime(m.name) : LAWC.LINES.renewed });
    this.lawCheck(a); this.witnessed(a); this.lawSaveNow(a);
  }
  /* ---------- MP-05-06b: Veil of Invisibility and Unveil (veil.ts) ----------
     The veiled character is hidden as by Hiding (everything that reveals it ends the veil) and hears combat { k: 'hide', ph: 'hidden',
     msg, veil: seconds }; state.you carries iv, the seconds left. A veil that ends without revealing (the character was hidden by the
     skill before it) is told as combat { k: 'hide', ph: 'veil', msg }. Everyone in view sees spell { a, t, id, veil: seconds } (the
     shimmer, just before the character leaves their view) and, for Unveil, spell { a, id, x, y, unveil: how many were found }. */
  private veilOn(a: Actor, sp: any, M: number, t: Actor) {
    const v = castVeil(this.SF, M, this.now, t.s.x, t.s.y, !!t.hidden, t.veil), d = Math.round(v.until - this.now);
    this.event(a.realmId, t.s.x, t.s.y, { k: 'spell', a: a.nid, t: t.nid, id: sp.id, veil: d });
    t.veil = v; t.hiding = null; t.armed = 0; t.dirty = true; this.stats.veils++;
    if (!t.hidden) { t.hidden = true; t.quiet = { left: 0, acc: 0, used: false }; }
    const p = this.populations.get(t.realmId);
    if (p) for (const c of p.creatures.values()) if (c.target === t.nid && !c.pet) { c.state = 'return'; c.target = 0; c.why = 'lost its quarry'; }   // magic.js effectOn 'concealment', as game.js finishHide
    this.sink(t, 'combat', { k: 'hide', ph: 'hidden', msg: t === a ? VEIL_LINES.cast : VEIL_LINES.given(a.info.name), veil: d });
  }
  /* the veil ends: the character is revealed if the spell hid it, else it stays hidden by its skill */
  private endVeil(a: Actor, msg: string) {
    const v = a.veil; if (!v) return; a.veil = null; a.dirty = true;
    if (v.own && a.hidden) this.reveal(a, msg); else this.sink(a, 'combat', { k: 'hide', ph: 'veil', msg });
  }
  /* magic.js unveil: a sweep of the spell's radius around a point (or a character or creature it is centred on) */
  private unveilCast(a: Actor, sp: any, cmd: CastCmd): string | null {
    const SF = this.SF, MG = SF.MAGERY, held = ' The spell is still held.';
    let x: number, y: number;
    if (Number.isSafeInteger(cmd.nid)) {
      const nid = cmd.nid!, o = nid === a.nid ? a : this.byNid.get(nid);
      if (o && o.kind === 'player' && o.realmId === a.realmId && (o === a || !(o as Actor).hidden)) { x = o.s.x; y = o.s.y; }
      else { const c = this.creatureOf(a, nid) || this.petOf(a, nid); if (!c) return `${sp.n} needs a point on the ground or someone to centre it on.` + held; x = c.c.s.x; y = c.c.s.y; }
    } else if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y)) { x = cmd.x!; y = cmd.y!; }
    else return `${sp.n} needs a point on the ground or someone to centre it on.` + held;
    const rng = sp.range || SF.SPELL_RANGE; if (Math.hypot(x - a.s.x, y - a.s.y) > rng + .5) return `Out of range (${rng} m).` + held;
    const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, x, y)) return 'No line of sight.' + held;
    a.mg.held = null; a.mg.readyAt = this.now + MG.RECOVERY;
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id });
    const M = SF.SK.value(a.ch, 'magery'), det = SF.SK.value(a.ch, 'detectinghidden'), r = sp.radius || 3, near: Actor[] = [];
    this.near(a.realmId, x, y, r, b => { if (b.kind === 'player' && b !== a && (b as Actor).hidden && !(b as Actor).gmHidden && Math.hypot(b.s.x - x, b.s.y - y) <= r) near.push(b as Actor); });   // SBX-8: nor Unveil
    let n = 0;
    for (const b of near) {
      let hit = false;
      if (b.veil) { const own = b.veil.own; b.veil = null; hit = true; if (own) { this.reveal(b, VEIL_LINES.unveiled); n++; continue; } this.sink(b, 'combat', { k: 'hide', ph: 'veil', msg: VEIL_LINES.unveiled }); }   // magical invisibility ends automatically
      if (b.ch && this.crng() < unveilChance(SF, M, det, b.ch)) { this.reveal(b, REVEAL.found); hit = true; }   // Hiding: the roll
      if (hit) n++;
    }
    /* MP-04-04c (magic.js unveil): each hidden creature in the radius comes out on MG.revealChance against its difficulty */
    const mons: Creature[] = []; let m = 0;
    if (pop) this.host.creaturesNear(a.realmId, x, y, r, c => { if (c.hidden && !c.dead && Math.hypot(c.s.x - x, c.s.y - y) <= r) mons.push(c); });
    for (const c of mons) if (this.crng() < MG.revealChance(M, det, c.d.diff || 40, 0) && pop!.reveal(c)) { m++; this.stats.creaturesUnveiled++; }
    this.stats.unveiled += n;
    this.event(a.realmId, x, y, Object.assign({ k: 'spell', a: a.nid, id: sp.id, x: r3(x), y: r3(y), r, unveil: n }, m ? { mons: m } : {}));
    return null;
  }
  /* ---------- MP-05-08c: the bard's songs (server/src/world/bard.ts, docs/server/BARD.md) ----------
     bard { op: 'play' | 'peace' | 'entice' | 'provoke', nid?, nid2? }. The bard hears combat { k: 'bard', op, ok, msg, n? }; everyone
     in view sees combat { k: 'song', a, op, ok, t?, t2?, mons? } (mons: the creatures calmed). Returns a refusal (nothing spent). */
  get bardOn() { return !!(this.SF && this.creatureOpts); }
  bard(characterId: string, cmd: { op: string; nid?: number; nid2?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.bardOn) return 'Bard skills are not online on this server.';
    if (a.ghost) return 'Ghosts cannot do that.';
    const op = cmd.op as BardOp; if (!SKILL_OF[op]) return 'Unknown song.';
    const SF = this.SF, ch = a.ch, p = this.populations.get(a.realmId); if (!p) return 'Bard skills are not online here.';
    if (!hasInstrument(SF, ch)) return BARD_LINES.instrument;
    let cd = this.bardCds.get(characterId); if (!cd) this.bardCds.set(characterId, cd = freshCd());
    if (op !== 'play' && this.now < cd.busy) return BARD_LINES.playing;
    if (this.now < cd[op]) return BARD_LINES.notReady(DISPLAY[op], cd[op] - this.now);
    const skill = SKILL_OF[op], range = bardRange(SF, SF.SK.value(ch, skill)) + BARD.reachLag, B = SF.SK.BARD;
    const inSong = (c: Creature) => Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) <= range;
    /* a wild creature the song may name: alive, not a pet, a summon or a drill, not hidden, within reach and in sight */
    const named = (nid: number | undefined): Creature | string => {
      const c = typeof nid === 'number' ? p.byNid.get(nid) : undefined;
      if (!c || c.dead || c.pet || c.practice || c.hidden) return 'No valid target.';
      if (c.d.boss && op !== 'discord') return BARD_LINES.boss(c.d.n);   // SBX-15: Discordance reaches a boss too
      if (op === 'discord' && c.discord && p.now < c.discord.until) return BARD_LINES.already(c.d.n);
      if (!inSong(c)) return `Move within ${Math.round((range - BARD.reachLag) * 10) / 10} m.`;
      if (!p.los(a.s.x, a.s.y, c.s.x, c.s.y)) return 'No line of sight.';
      return c;
    };
    let t1: Creature | null = null, t2: Creature | null = null, near: Creature[] = [];
    if (op === 'entice' || op === 'provoke' || op === 'discord') { const r = named(cmd.nid); if (typeof r === 'string') return r; t1 = r; }
    if (op === 'provoke') {
      if (cmd.nid2 === cmd.nid) return BARD_LINES.same;
      const r = named(cmd.nid2); if (typeof r === 'string') return r; t2 = r;
      if (Math.hypot(t1!.s.x - t2.s.x, t1!.s.y - t2.s.y) > range) return BARD_LINES.apart;
    }
    if (op === 'peace') this.near(a.realmId, a.s.x, a.s.y, range, b => { if (b.kind !== 'creature') return; const c = b as Creature; if (!c.dead && !c.pet && !c.practice && !c.hidden && !c.d.boss && c.realmId === a.realmId && inSong(c)) near.push(c); });
    /* the song is played: the cool-down starts, a hidden bard is seen, and the checks are rolled (Musicianship, then the skill) */
    cd[op] = this.now + (op === 'play' ? BARD.playCd : B.delay); if (op !== 'play') cd.busy = this.now + BARD.busy;
    if (a.hidden) this.reveal(a, REVEAL.skill);   // game.js useAbilityReveal
    const keys: [string, number, number][] = [['musicianship', B.musicWin[0], B.musicWin[1]]];
    if (op !== 'play') { const [lo, hi] = op === 'peace' ? bardWindow(SF, near.map(c => bardDiff(c.d))) : bardWindow(SF, [t1!, t2].filter(Boolean).map(c => bardDiff(c!.d))); keys.push([skill, lo, hi]); }
    const r = this.skillLook(a, keys, 'bard.' + op, true); if (typeof r === 'string') { cd[op] = 0; cd.busy = 0; return r; }
    this.stats.songs++;
    const tell = (ok: boolean, msg: string, x: object = {}) => this.sink(a, 'combat', Object.assign({ k: 'bard', op, ok, msg }, x));
    const show = (ok: boolean, x: object = {}) => this.event(a.realmId, a.s.x, a.s.y, Object.assign({ k: 'song', a: a.nid, op, ok }, x));
    const failed = (msg: string) => { if (op !== 'play') cd![op] = this.now + B.failDelay; show(false); tell(false, msg); return null; };   // game.js bardFail
    if (!r[0]) return failed(BARD_LINES.poor);
    if (op === 'play') { show(true); tell(true, BARD_LINES.tune); return null; }
    if (!r[1]) {
      if (op === 'peace') return failed(BARD_LINES.peaceFail);
      if (op === 'entice') { if (!t1!.target && p.playerFoe(t1!) && !t1!.pet) p.rile(t1!, a.nid); return failed(BARD_LINES.enticeFail); }
      if (op === 'discord') { if (!t1!.target && p.playerFoe(t1!) && !t1!.pet) p.rile(t1!, a.nid); return failed(BARD_LINES.discordFail); }   // SBX-15: as a failed Enticement
      p.rile(t1!, a.nid); p.rile(t2!, a.nid); return failed(BARD_LINES.provokeFail);
    }
    if (op === 'peace') {
      const secs = B.peaceFor(SF.SK.value(ch, 'peacemaking'));
      for (const c of near) p.pacify(c, secs);
      for (const c of this.livePets(a)) if (PO.fights(c.pet!.order)) { if (c.pet!.order === 'attack') c.pet!.order = 'follow'; c.pet!.tgt = 0; }   // game.js peaceUse: your pets stop fighting (a guard keeps guarding)
      a.armed = 0; this.stats.calmed += near.length;
      show(true, { mons: near.map(c => c.nid), r: Math.round(range * 10) / 10 }); tell(true, BARD_LINES.calm(near.length), { n: near.length, dur: Math.round(secs * 10) / 10 });
      return null;
    }
    if (op === 'discord') {   // SBX-15: the creature's attack, defence, armour and blows fall for a while (src/skills.js SK.BARD.discordPct)
      const sk = SF.SK.value(ch, 'enticement'), secs = B.discordFor(sk), pct = B.discordPct(sk);
      t1!.discord = { until: p.now + secs, pct }; this.stats.discorded++;
      show(true, { t: t1!.nid }); tell(true, BARD_LINES.discorded(t1!.d.n), { t: t1!.nid, dur: Math.round(secs * 10) / 10, pct: Math.round(pct * 100) });
      return null;
    }
    if (op === 'entice') {
      p.entice(t1!, a.s.x, a.s.y, B.enticeFor); this.stats.enticed++;
      show(true, { t: t1!.nid }); tell(true, BARD_LINES.enticed(t1!.d.n), { t: t1!.nid });
      return null;
    }
    p.provoke(t1!, t2!, B.provokeFor); this.stats.provoked++;
    show(true, { t: t1!.nid, t2: t2!.nid }); tell(true, BARD_LINES.provoked(t1!.d.n, t2!.d.n), { t: t1!.nid, t2: t2!.nid });
    return null;
  }
  /* game.js reveal: the character is seen again (everyone in view is shown it at the next tick) */
  private reveal(a: Actor, msg: string) {
    a.veil = null;   // MP-05-06b: whatever reveals a character ends its veil
    a.gmHidden = false;   // SBX-8: a Game Master who acts is seen
    if (!a.hidden) return; a.hidden = false; a.quiet = null; a.dirty = true; this.stats.revealed++;
    this.sink(a, 'combat', { k: 'hide', ph: 'revealed', msg });
  }
  /* MP-05-09c: Detecting Hidden (game.js ABIL detect → TASKS.search) and Remove Trap (game.js untrapUse → TASKS.disarm) on chests */
  private devCd(id: string) { let c = this.devCds.get(id); if (!c) this.devCds.set(id, c = { search: 0, untrap: 0 }); return c; }
  private startJob(a: Actor, job: 'search' | 'disarm', key: string, dur: number, x: number, y: number) {
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null);   // one task at a time (game.js P.task)
    a.pick = { key, realm: a.realmId, t1: this.now + dur, x0: a.s.x, y0: a.s.y, job };
    this.sink(a, 'chest', { k: 'pick', job, x, y, dur });
  }
  private search(a: Actor): string | null {
    const cd = this.devCd(a.characterId); if (this.now < cd.search) return `Detect Hidden is not ready (${Math.ceil(cd.search - this.now)} s).`;
    if (a.pick && a.pick.job === 'search') return null;
    cd.search = this.now + CHEST.searchCd;
    this.startJob(a, 'search', '', this.SF.SEARCH.wind, Math.floor(a.s.x), Math.floor(a.s.y));
    return null;
  }
  private untrap(a: Actor, x: number, y: number): string | null {
    const SF = this.SF, ch = a.ch;
    if (SF.SK.base(ch, 'lockpicking') < CHEST.untrapNeed || SF.SK.base(ch, 'detectinghidden') < CHEST.untrapNeed) return `Remove Trap needs ${CHEST.untrapNeed} real Lockpicking and ${CHEST.untrapNeed} real Detecting Hidden.`;
    const key = chestKey(x, y), c = this.chestsOf(a.realmId).get(key);
    if (!c || c.gone) return 'There is no known trap here.';
    if (Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) > CHEST.reach + CHEST.slack) return 'Walk up to the chest.';
    if (!trapPower(c)) return 'There is no known trap here.';   // game.js: the cooldown is given back
    const cd = this.devCd(a.characterId); if (this.now < cd.untrap) return `Remove Trap is not ready (${Math.ceil(cd.untrap - this.now)} s).`;
    if (a.pick && a.pick.job === 'disarm' && a.pick.key === key) return null;
    cd.untrap = this.now + CHEST.untrapCd;
    if (!c.seen || !c.seen.has(a.characterId)) return 'You see no trap on this chest. (Detecting Hidden may find one.)';
    if (c.mimic) return 'That is no trap you can disarm. Something under that lid breathes.';   // offline a mimic's 45 could be "disarmed" and it still woke: online it is refused
    this.startJob(a, 'disarm', key, CHEST.untrapTime, c.x, c.y);
    return null;
  }
  /* game.js TASKS.search: Detecting Hidden checked in 0-100 and learned; on a success every chest trap and mimic within
     SK.detectRadius that the searcher's skill beats is found, for this character only */
  private searchStep(a: Actor) {
    const SF = this.SF, found: number[][] = [], seen: Actor[] = [], mons: Creature[] = []; let ok = false, people = 0;
    const why = this.command(a.characterId, () => {
      const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
      const r = SF.SK.check(ch, 'detectinghidden', 0, 100, { rng: this.rng, now: this.now, target: 'search', locks: ch.statLocks }); note(SF, ch, before, 'detectinghidden', r.learn, learned);
      if (learned.length) this.learned(a, learned);
      this.stats.searches++; ok = !!r.success; if (!ok) return null;
      const det = SF.SK.value(ch, 'detectinghidden'), rad = SF.SK.detectRadius(det);
      for (const c of this.chestsOf(a.realmId).values()) {
        const pw = trapPower(c); if (!pw || (c.seen && c.seen.has(a.characterId)) || Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) > rad) continue;
        if (!SF.SK.detectBeats(det, pw, this.rng)) continue;
        (c.seen || (c.seen = new Map())).set(a.characterId, 0); found.push(c.mimic ? [c.x, c.y, pw, 1] : [c.x, c.y, pw]); this.stats.trapsFound++;
      }
      /* MP-05-08a: hidden characters within the radius whose Hiding the search beats are revealed (game.js TASKS.search, as for
         hidden creatures) */
      this.near(a.realmId, a.s.x, a.s.y, rad, b => {
        if (b.kind !== 'player' || b === a || !b.hidden || b.gmHidden) return;   // SBX-8: no search finds a Game Master unseen
        if (!SF.SK.detectBeats(det, b.ch ? SF.SK.value(b.ch, 'hiding') : 0, this.rng)) return;
        seen.push(b); people++;
      });
      /* MP-04-04c (game.js TASKS.search): hidden creatures within the radius whose hiding the search beats (the species' hide, else
         0.8 of its difficulty) come out */
      this.near(a.realmId, a.s.x, a.s.y, rad, b => {
        if (b.kind !== 'creature' || !b.hidden || b.dead) return;
        if (SF.SK.detectBeats(det, b.d.hide || (b.d.diff || 30) * .8, this.rng)) mons.push(b);
      });
      return null;
    });
    if (why) return this.endPick(a, why);
    for (const b of seen) { this.reveal(b, REVEAL.found); this.stats.peopleFound++; }
    const pop = this.populations.get(a.realmId); if (pop) for (const c of mons) if (pop.reveal(c)) this.stats.creaturesFound++;   // MP-04-04c
    a.pick = null;
    const det = SF.SK.value(a.ch, 'detectinghidden');
    this.sink(a, 'chest', Object.assign({ k: 'found', ok, r: Math.round(SF.SK.detectRadius(det) * 10) / 10, list: found }, people ? { people } : {}, mons.length ? { mons: mons.length } : {}));   // mons: hidden creatures found (MP-04-04c)   // people: hidden characters revealed (MP-05-08a)
  }
  /* game.js TASKS.disarm: the same chest, still trapped, shut and in reach (SF-QA-027), or nothing happens; Remove Trap checked in
     SK.trapWindow(power) and learned; a success clears the trap, a failure springs it three times in ten */
  private disarmStep(a: Actor, t: PickTask) {
    a.pick = null; const c = this.chestsOf(a.realmId).get(t.key);
    if (!c || !trapPower(c) || c.mimic || Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) > 2.5) return this.endPick(a, 'That trap is no longer there to disarm.');
    let ok = false;
    const pw = c.trap, why = this.command(a.characterId, () => {
      const SF = this.SF, ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], [lo, hi] = SF.SK.trapWindow(pw);
      const r = SF.SK.check(ch, 'removetrap', lo, hi, { rng: this.rng, now: this.now, target: 'trap', locks: ch.statLocks }); note(SF, ch, before, 'removetrap', r.learn, learned);
      if (learned.length) this.learned(a, learned);
      ok = !!r.success; return null;
    });
    if (why) return this.endPick(a, why);
    if (ok) { c.trap = 0; c.seen = undefined; this.stats.trapsDisarmed++; this.sink(a, 'chest', { k: 'disarmed', x: c.x, y: c.y }); return; }
    if (this.rng() < CHEST.springOnFail) { this.sink(a, 'chest', { k: 'stop' }); this.springChest(a, c); return; }
    this.endPick(a, 'You fail to safely remove the trap.');
  }
  /* src/liarskeep.js lkSpring: the chest is gone and a mimic stands where it stood, on whoever woke it */
  private wakeMimic(a: Actor, c: ChestState): string | null {
    const p = this.population(a.realmId); if (!p) return 'The lid will not budge.';
    this.setTiles(a.realmId, [[c.x, c.y, this.res!.devices.CF]]);
    const m = p.spawnAt('mimic:' + chestKey(c.x, c.y), c.x + .5, c.y + .5);
    if (!m) { this.setTiles(a.realmId, [[c.x, c.y, null]]); return 'The lid will not budge.'; }
    m.state = 'stalk'; m.target = a.nid; m.why = 'woken';
    c.gone = true; c.mon = m.nid; c.back = this.now + CHEST.mimicBack; this.mimics.set(m, { realm: a.realmId, key: chestKey(c.x, c.y) }); this.stats.mimicsWoken++;
    this.event(a.realmId, c.x + .5, c.y + .5, { k: 'mimic', x: c.x, y: c.y, t: m.nid, by: a.nid });
    return null;
  }
  /* src/liarskeep.js lkTick: a woken mimic's chest comes back once its time is up, the mimic is dead or gone and nobody is near */
  private mimicStep() {
    for (const [m, o] of [...this.mimics]) {
      const p = this.populations.get(o.realm), c = this.chestsOf(o.realm).get(o.key);
      if (!c) { this.mimics.delete(m); continue; }
      if ((p && p.creatures.has(m)) || this.now < c.back) continue;
      let near = false; for (const v of this.actors.values()) if (v.realmId === o.realm && Math.hypot(v.s.x - c.x - .5, v.s.y - c.y - .5) < CHEST.mimicClear) { near = true; break; }
      if (near) continue;
      this.mimics.delete(m); c.gone = false; c.mon = 0; c.back = 0; c.trap = 45; c.seen = undefined;
      this.setTiles(o.realm, [[c.x, c.y, null]]);
    }
  }
  /* ---------- treasure maps (MP-05-09f, server/src/world/treasure.ts) ----------
     Maps drop from strong creatures, bosses, third-tier chests and dug treasure; item { op: 'decode' } reads one with Cartography,
     item { op: 'dig' } digs at its spot (a.pick with job 'dig', DIG.time standing still). A dug chest is an ordinary chest of the
     realm's (chestsOf, picked and trapped as any) with c.treasure set; its loot is treasureLoot and it is gone when that decays. The
     'treasure' world system keeps the dug chests through a restart (treasureRows / restoreTreasure). */
  private mapMaker(realmId: string, rng: () => number): MapMaker {
    const s = this.spotRules(realmId);
    return lvl => newMap(this.SF, lvl, rng, seed => mapSpot(seed, s.w, s.pockets, s.prot, s.base));
  }
  /* QA-025/026 (#506): the rules a map's spot and a dug chest keep in a realm (treasure.ts spotFault): the realm's view (its houses,
     its doors), the dungeon levels, its protected ground, the world's own ground for roomy */
  private spotRules(realmId: string) {
    const pop = this.populations.get(realmId);
    return { w: this.worldOf(realmId), base: this.terrain!.world, pockets: this.res?.pockets || [], prot: (x: number, y: number) => !!pop && pop.prot(x, y) };
  }
  /* QA-026: a decoded map whose spot no longer keeps the rules (a house built over it, ground that changed) points at the nearest
     spot that does, and the page pins it; false when it was fine. The caller saves (the map is in the character's items). */
  private repointMap(a: Actor, it: any): boolean {
    const s = this.spotRules(a.realmId);
    const why = spotFault(s.w, s.pockets, s.prot, it.tx, it.ty, s.base); if (!why) return false;
    const at = nearestSpot(s.w, s.pockets, s.prot, it.tx, it.ty, 40, s.base); if (!at) return false;
    it.tx = at.x; it.ty = at.y; a.ch.pack.ver = (a.ch.pack.ver || 0) + 1;
    this.sink(a, 'chest', { k: 'decoded', item: it.sid, x: at.x, y: at.y, lvl: levelOf(it), moved: true, msg: `The ground the map showed has changed. It now shows a spot near ${at.x}, ${at.y}, pinned on your map.` });
    return true;
  }
  /* game.js ITEM_SKILL.decode: a pen, the level's floor, then Cartography checked and learned; a success marks the map decoded.
     One command (MP-01-04): the decoded map and the skill are written together. */
  private decodeMap(a: Actor, sid: string | undefined): string | null {
    if (!this.terrain || !this.res) return 'Treasure maps are not online on this server.';
    const SF = this.SF, ch = a.ch, it = sid ? findSid(ch.pack.items, sid) : null;
    if (it && it.id === 'tmap' && it.decoded && !it.dug && validSpot(it, this.terrain.world.W, this.terrain.world.H)) {   // QA-026: an old map whose spot no longer keeps the rules
      let moved = false; const bad = this.command(a.characterId, () => { moved = this.repointMap(a, it); if (moved) this.inventoryChanged(a, true); return null; });
      if (bad) return bad; if (moved) return null;
    }
    const why = decodeRefusal(SF, ch, it); if (why) return why;
    const lvl = levelOf(it), win = SF.SK.tmapWindow(lvl), w = this.terrain.world;
    const spot = validSpot(it, w.W, w.H) ? null : (() => { const seed = Number.isSafeInteger(it.seed) ? it.seed : Math.floor(this.rng() * 1e9), s = this.spotRules(a.realmId); return { seed, at: mapSpot(seed, s.w, s.pockets, s.prot, s.base) }; })();
    if (spot && !spot.at) return 'The map shows no place in these lands.';   // QA-025: a map made without a spot, in a world with none
    if (a.hidden) this.reveal(a, REVEAL.skill);   // MP-05-08a: game.js ITEM_SKILL.decode, useAbilityReveal('draw')
    let ok = false;
    try {
      const bad = this.command(a.characterId, () => {
        const before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        const r = SF.SK.check(ch, 'cartography', win[0], win[1], { rng: this.rng, now: this.now, target: 'tmap', locks: ch.statLocks }); note(SF, ch, before, 'cartography', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success;
        if (ok) {
          if (spot) { it.seed = spot.seed; it.tx = spot.at!.x; it.ty = spot.at!.y; }   // a map made without a spot (a game master's) gets one now
          it.level = lvl; it.decoded = true; ch.pack.ver = (ch.pack.ver || 0) + 1; this.stats.mapsDecoded++;
        }
        if (ok || learned.length) this.inventoryChanged(a, true);
        return null;
      });
      if (bad) return bad;
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return null; }
    this.sink(a, 'chest', ok ? { k: 'decoded', item: it.sid, x: it.tx, y: it.ty, lvl, msg: `You decode the map: treasure lies near ${it.tx}, ${it.ty}. It is pinned on your map.` }
      : { k: 'decoded', item: it.sid, fail: true, msg: 'You fail to make anything of the map.' });
    return null;
  }
  /* game.js digUse: a decoded map's spot within reach and a pickaxe; the digging is DIG.time standing still (pickStep → digStep) */
  private beginDig(a: Actor, sid: string | undefined): string | null {
    if (!this.chestsOn) return 'Treasure maps are not online on this server.';
    const m = digMap(a.ch, sid, a.s.x, a.s.y); if ('why' in m) return m.why;
    if (a.pick && a.pick.job === 'dig') return null;   // already at it
    { let moved = false; const bad = this.command(a.characterId, () => { moved = this.repointMap(a, m.it); if (moved) this.inventoryChanged(a, true); return null; });   // QA-026: a house over the spot, or ground that changed
      if (bad) return bad; if (moved) return null; }
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.coat) this.endCoat(a, null); if (a.pick) a.pick = null;   // one task at a time (game.js P.task)
    a.pick = { key: m.it.sid, realm: a.realmId, t1: this.now + DIG.time, x0: a.s.x, y0: a.s.y, job: 'dig' };
    this.sink(a, 'chest', { k: 'pick', job: 'dig', x: m.it.tx, y: m.it.ty, dur: DIG.time });
    return null;
  }
  /* game.js treasureUp: the map is dug (saved at once), a locked chest stands on the spot with the level's trap, and its guardians
     rise and go for the digger. Everyone near sees combat { k: 'treasure', x, y, lvl, by, woke }; the chest tile reaches the whole
     realm as a device's tile does (tiles). */
  private digStep(a: Actor, t: PickTask) {
    a.pick = null;
    const m = digStill(a.ch, t.key, a.s.x, a.s.y); if ('why' in m) return this.endPick(a, m.why);
    const it = m.it, lvl = levelOf(it), x = it.tx, y = it.ty, key = chestKey(x, y), chests = this.chestsOf(a.realmId);
    if (chests.has(key)) return this.endPick(a, 'A chest already stands on that spot.');
    { const r = this.spotRules(a.realmId); if (spotFault(r.w, r.pockets, r.prot, x, y, r.base)) return this.endPick(a, 'The ground here has changed. Read the map again.'); }   // QA-026: never a chest where none may stand
    /* QA-024 (#506): the dug mark and the chest are one write. The chest stands before the save is asked for, and the save carries
       the ground and with it the 'treasure' row (Living.capture), so the database holds both or neither: a crash before the
       minute's world save no longer loses the chest, and a failed item write no longer leaves the chest beside an undug map. */
    const c: ChestState = { i: -1, x, y, tier: chestTier(lvl), trap: TMAP_TRAP[lvl], trapMin: 0, mimic: false, open: 0, gone: false, back: 0, mon: 0, treasure: lvl };
    let found = false;
    const why = this.command(a.characterId, () => {
      /* #506 campaign 4 parity: game.js TASKS.dig, a Mining check against the level's window (SK.digWindow); a failure finds nothing
         yet and leaves the map as it was (what it teaches is saved) */
      const SF = this.SF, ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [], win = SF.SK.digWindow(lvl);
      const r = SF.SK.check(ch, 'mining', win[0], win[1], { rng: this.rng, now: this.now, target: 'dig', locks: ch.statLocks }); note(SF, ch, before, 'mining', r.learn, learned);
      if (learned.length) this.learned(a, learned);
      found = !!r.success;
      if (found) { it.dug = true; a.ch.pack.ver = (a.ch.pack.ver || 0) + 1; chests.set(key, c); }
      if (found || learned.length) this.inventoryChanged(a, true, false, found);
      return null;
    });
    if (why) { if (chests.get(key) === c) chests.delete(key); return this.endPick(a, why); }   // undone: no chest either
    if (!found) return this.endPick(a, 'You dig, but find nothing yet. Keep digging.');
    this.setTiles(a.realmId, [[x, y, this.res!.devices.CH]]); this.stats.treasuresDug++;
    const p = this.populations.get(a.realmId), woke: [number, string][] = [];
    if (p) for (const g of this.SF.SK.TMAP_GUARDS[lvl] || []) {
      let mon: Creature | null = null;
      for (const [gx, gy] of [[x + .5 + (this.rng() - .5) * 4, y + .5 + (this.rng() - .5) * 4], [x + .5, y + 1.5], [a.s.x, a.s.y]]) if ((mon = p.spawnAt(tmapSpawner(g), gx, gy))) break;
      if (!mon) continue;
      mon.state = 'stalk'; mon.target = a.nid; mon.why = 'guards its treasure'; woke.push([mon.nid, g]);
    }
    this.sink(a, 'chest', { k: 'dug', item: it.sid, x, y, lvl });
    this.event(a.realmId, x + .5, y + .5, { k: 'treasure', x, y, lvl, by: a.nid, woke });
  }
  /* a dug chest whose loot decayed (or that came back opened without it): gone, its tile the ground's own again */
  private dropTreasure(realmId: string, c: ChestState) {
    const m = this.chestsOf(realmId), key = chestKey(c.x, c.y); if (m.get(key) !== c) return;
    m.delete(key); this.setTiles(realmId, [[c.x, c.y, null]]);
  }
  private treasureStep() {
    this.spentTreasure = 0;
    for (const [realm, m] of this.chestsBy) for (const c of [...m.values()]) if (c.treasure && c.spent && !c.open) this.dropTreasure(realm, c);
  }
  /* the 'treasure' world system (treasure.ts treasureSystem): the realm's dug chests, [x, y, level, trap, opened] */
  treasureRows(realmId: string): TreasureRow[] {
    const out: TreasureRow[] = []; if (!this.chestsBy.has(realmId)) return out;
    for (const c of this.chestsOf(realmId).values()) if (c.treasure) out.push([c.x, c.y, c.treasure, c.trap, c.open || c.spent ? 1 : 0]);
    return out;
  }
  /* before the ground (an opened chest's loot, ground.ts kind 'h', finds its chest shut and opens it again) */
  /* QA-026 (#506): a row whose chest can no longer stand where it is (treasure.ts chestFault: the world changed under it to water or
     a wall, a stair, a doorway) is a legitimate reward in the wrong place: it moves to the nearest spot that keeps a map's rules (moved,
     within 200 m), never deleted. Town ground, a dungeon level or an islet leave it where it is (a wreck's chest comes ashore beside its
     angler, wherever that is). A broken row or a second chest on one spot is dropped, as before. An opened one moves too: its loot (ground.ts kind 'h') finds no chest and the treasure step
     removes it, as before. */
  restoreTreasure(realmId: string, rows: TreasureRow[]): { restored: number; dropped: number; moved: number } {
    const out = { restored: 0, dropped: 0, moved: 0 };
    if (!this.chestsOn) { out.dropped = rows.length; return out; }
    const m = this.chestsOf(realmId), w = this.terrain!.world, s = this.spotRules(realmId);
    for (const r of rows) {
      const ok = Array.isArray(r) && r.slice(0, 3).every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[0] < w.W && r[1] < w.H && r[2] >= 1 && r[2] <= 5 && Number.isFinite(r[3]) && r[3] >= 0 && r[3] <= 200;
      if (!ok || m.has(chestKey(r[0], r[1]))) { out.dropped++; continue; }
      let x = r[0], y = r[1];
      if (chestFault(s.w, x, y)) {
        const at = nearestSpot(s.w, s.pockets, s.prot, x, y, 200, s.base);
        if (!at || m.has(chestKey(at.x, at.y))) { out.dropped++; continue; }
        x = at.x; y = at.y; out.moved++;
      }
      const c: ChestState = { i: -1, x, y, tier: chestTier(r[2]), trap: r[3], trapMin: 0, mimic: false, open: 0, gone: false, back: 0, mon: 0, treasure: r[2] };
      if (r[4]) { c.spent = true; this.spentTreasure++; }
      m.set(chestKey(c.x, c.y), c); this.setTiles(realmId, [[c.x, c.y, this.res!.devices.CH]]); out.restored++;
    }
    return out;
  }
  /* ---------- dungeon fixtures (MP-05-09d: Gilt Maw's hoards, Sorrowstone's tombs and shrines, Wyrmhold's cages and bowls) ----------
     server/src/world/fixtures.ts holds the rules. A character beside one sends fixture { i } (an index into resources.json
     fixtures.list). A pile, a tomb, a cage or a bowl pays as one command (MP-01-04): gold and goods into the backpack, journaled as
     a 'loot' source on the character and saved at once; what the pack cannot hold lies in a pile at the fixture (a ground source).
     A shrine heals, cures and forgives the level's shame. The fixture is then used for the realm (fixture { k: 'state', i, used }
     to everyone in it) and calls what it calls. Live state, not saved: after a restart every fixture stands as the world makes it. */
  get fixturesOn() { return !!(this.SF && this.res && this.res.fixtures && this.res.fixtures.list.length); }
  private fixturesOf(realmId: string): FixtureState[] {
    let l = this.fixturesBy.get(realmId);
    if (!l) { l = this.res!.fixtures.list.map(([kind, x, y, zone], i) => ({ i, kind, x, y, zone, used: false, back: 0 })); this.fixturesBy.set(realmId, l); }
    return l;
  }
  /* the fixtures used in a realm now (welcome, resync) */
  fixturesUsed(realmId: string): number[] { const l = this.fixturesBy.get(realmId); return l ? l.filter(f => f.used).map(f => f.i) : []; }
  private fxState(realmId: string, f: FixtureState) { for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) this.sink(v, 'fixture', { k: 'state', i: f.i, used: f.used }); }
  fixture(characterId: string, i: number): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.fixturesOn) return 'That is not online on this server.';
    if (a.ghost) return 'You cannot do that as a ghost.';
    const f = this.fixturesOf(a.realmId)[i], why = fixtureRefusal(f, a.s.x, a.s.y); if (why) return why;
    if (f.used) { this.sink(a, 'fixture', { k: 'empty', i, msg: FX_EMPTY[f.kind] }); return null; }
    const cnt = this.fxCount.get(characterId) || {}; this.fxCount.set(characterId, cnt);
    if (f.kind === 'shrine') {   // srPray: health, mana and stamina full, poison gone, the level's shame forgiven
      const SF = this.SF, was = cnt[f.zone] || 0; cnt[f.zone] = 0;
      a.hp = Math.max(a.hp, SF.maxHp(a.ch)); a.mana = Math.max(a.mana, SF.maxMana(a.ch)); a.s.stam = Math.max(a.s.stam, SF.maxStam(a.ch)); a.dirty = true;
      const u = this.uses.get(characterId); if (u && u.poison) { u.poison = null; u.immune = this.now + 1; }
      this.useFixture(a.realmId, f); this.sink(a, 'fixture', { k: 'prayed', i, was });
      this.event(a.realmId, f.x, f.y, { k: 'fixture', i, kind: f.kind, by: a.nid, woke: [] });
      return null;
    }
    const F = this.res!.fixtures, pay = fixtureReward(F, f, this.rng), left: any[] = [];
    const no = this.command(characterId, () => {
      const SF = this.SF, ch = a.ch, moved: ItemMove[] = [];
      if (pay.gold) { SF.EQ.payFound(ch, pay.gold); moved.push({ def: 'gold', qty: pay.gold, to: characterId }); }   // QA 12-17 F3: never past the carrying limit, the overflow goes to the bank
      for (const [id, q] of pay.goods) { const it = SF.newItem(id, q); if (SF.addItem(ch.pack, it, SF.EQ.capFor(ch)).ok) moved.push({ def: id, qty: q, to: characterId }); else left.push(SF.newItem(id, q)); }
      if (this.ledger) this.ledger.character(characterId, { realm: a.realmId, op: 'fixture.' + f.kind, category: 'loot', gold: pay.gold, moves: { [characterId]: pay.gold }, items: moved, detail: { i, zone: f.zone } });
      this.inventoryChanged(a, true);
      return null;
    });
    if (no) return no;
    if (left.length) {   // game.js give: what the pack cannot hold is left on the ground
      const r = this.addRemains(a.realmId, { name: 'pile', items: left, x: f.x, y: f.y, sect: 0, life: ITEMS.pileLife, pile: true, pk: 'fixture' });
      if (this.ledger) this.ledger.ground(a.realmId, { op: 'loot', category: 'loot', gold: 0, moves: {}, items: itemMoves(left, undefined, r.id), detail: { remains: r.id, fixture: i } });
    }
    const count = (f.kind === 'hoard' || f.kind === 'tomb') ? (cnt[f.zone] = (cnt[f.zone] || 0) + 1) : 0;
    this.useFixture(a.realmId, f);
    const woke: [number, string][] = [], p = this.population(a.realmId);
    for (const [type, dx, dy, fade] of fixtureWakes(F, f, count, this.rng)) {
      if (!p) break;
      let m: Creature | null = null; for (const [x, y] of [[f.x + dx, f.y + dy], [f.x, f.y + 1], [f.x, f.y]]) if ((m = p.spawnAt(fxSpawner(f, type), x, y))) break;
      if (!m) continue;
      m.state = 'stalk'; m.target = a.nid; m.why = 'woken'; woke.push([m.nid, type]); this.stats.fixturesWoke++;
      if (fade) this.fxFading.set(m, { realm: a.realmId, until: this.now + fade });
    }
    const omen = fixtureOmen(f, count);
    if (omen.curse) this.poisonOn(a, omen.curse);
    this.sink(a, 'fixture', Object.assign({ k: 'took', i, gold: pay.gold, goods: pay.goods, left: left.length > 0 }, omen.warn ? { warn: true } : {}, omen.curse ? { curse: omen.curse } : {}, omen.mourn ? { mourn: true } : {}));
    this.event(a.realmId, f.x, f.y, { k: 'fixture', i, kind: f.kind, by: a.nid, woke });
    return null;
  }
  private useFixture(realmId: string, f: FixtureState) { f.used = true; f.back = this.now + FIX.back[f.kind]; this.stats.fixturesUsed++; this.fxState(realmId, f); }
  /* gmTick / srTick / whTick: a used fixture comes back once its time is up and nobody is within FIX.clear m; a level's greed is
     forgiven when all its piles are back; a bowl's bound daemon is pulled back after its time */
  private fixtureStep() {
    this.fadeCalled();
    for (const [realm, list] of this.fixturesBy) for (const f of list) {
      if (!f.used || this.now < f.back) continue;
      let near = false; for (const v of this.actors.values()) if (v.realmId === realm && Math.hypot(v.s.x - f.x, v.s.y - f.y) < FIX.clear) { near = true; break; }
      if (near) continue;
      f.used = false; f.back = 0; this.stats.fixturesBack++; this.fxState(realm, f);
      if (f.kind === 'hoard' && !list.some(q => q.kind === 'hoard' && q.zone === f.zone && q.used)) for (const c of this.fxCount.values()) if (c[f.zone]) c[f.zone] = 0;
    }
  }
  /* a called creature (a bowl's daemon, a boss's or a priest's summons) is pulled back once its time is up */
  private fadeCalled() {
    for (const [m, o] of [...this.fxFading]) {
      const p = this.populations.get(o.realm);
      if (!p || !p.creatures.has(m)) { this.fxFading.delete(m); continue; }
      if (this.now < o.until) continue;
      this.fxFading.delete(m); this.event(o.realm, m.s.x, m.s.y, { k: 'banished', t: m.nid }); p.banish(m);
    }
  }
  /* ---------- dungeon summons (MP-05-09e: the Gilded Wyrm's brood, the Lich's risen knights, the Archdaemon's flood and bound
     daemons, the Tithe-priests' bound daemons) ----------
     server/src/world/summons.ts holds the rules. Once a second every summoner in a realm is looked at: a boss past a life stage
     calls (each stage once), a priest in a fight calls when its 40 s are up. The called stalk the summoner's target and are
     pulled back after their time (fxFading). The flood is the realm's: everyone near the altar is told (combat { k: 'flood',
     left }), and anyone standing in a pool burns 12 a second (combat { k: 'burn' }). */
  get summonsOn() { return !!(this.SF && this.res && this.res.summons && this.populations.size); }
  private summonStep() {
    this.fadeCalled();
    const D = this.res!.summons, set = new Set(SUMMONERS);
    for (const [realm, p] of this.populations) {
      for (const c of p.creatures) {
        if (c.dead || c.gm || !set.has(c.type)) continue;   // SBX-8: an event's boss or priest calls nobody (its brood would carry loot) and floods nothing
        if (c.type === 'tithe_priest' || c.type === 'tithe_high_priest') {   // whTick: a priest fighting a character near calls a bound daemon
          if (c.state === 'idle' || c.state === 'return' || this.now < (this.smNext.get(c) || 0)) continue;
          const t = this.host.playerByNid(c.target) as Actor | null;
          if (!t || t.ghost || t.realmId !== realm || Math.hypot(t.s.x - c.s.x, t.s.y - c.s.y) > SUMMON.priest.range) continue;
          this.smNext.set(c, this.now + SUMMON.priest.every);
          this.callUp(realm, c, '*By the Tithe, rise!*', { type: 'bound_daemon', fade: SUMMON.bound.fade, at: [[c.s.x + SUMMON.priest.dx, c.s.y + SUMMON.priest.dy]] });
          continue;
        }
        const stage = bossStage(c.type, c.hp, c.max), was = this.smStage.get(c) || 0; if (stage <= was) continue;
        this.smStage.set(c, stage);
        for (let s = was + 1; s <= stage; s++) {
          const b = bossCall(c.type, s, c.s.x, c.s.y, D); if (!b) continue;
          if (b.flood) { this.floods.set(realm, { until: this.now + SUMMON.flood.lasts, told: new Set() }); this.stats.floods++; this.event(realm, c.s.x, c.s.y, { k: 'summon', a: c.nid, kind: c.type, stage: s, say: b.say, woke: [] }); }
          else this.callUp(realm, c, b.say, b.call!, s);
        }
      }
      const f = this.floods.get(realm); if (!f) continue;
      if (this.now >= f.until) { this.floods.delete(realm); continue; }
      const at = D.altar || D.pools[0];
      for (const a of this.actors.values()) {
        if (a.realmId !== realm || !at) continue;
        if (a.viewing && !f.told.has(a.characterId) && Math.hypot(a.s.x - at[0], a.s.y - at[1]) <= this.viewRadius) { f.told.add(a.characterId); this.sink(a, 'combat', { k: 'flood', left: Math.ceil(f.until - this.now) }); }
        if (a.ghost || !inPool(D, a.s.x, a.s.y)) continue;
        this.stats.floodBurns++; this.event(realm, a.s.x, a.s.y, { k: 'burn', t: a.nid, dmg: SUMMON.flood.burn }); this.damagePlayer(a, SUMMON.flood.burn, 'flood');
      }
    }
  }
  private callUp(realm: string, c: Creature, say: string, call: Call, stage = 0) {
    const p = this.populations.get(realm); if (!p) return;
    const woke: [number, string][] = [], key = summonSpawner(call.type), t = this.host.playerByNid(c.target) as Actor | null;
    for (const at of call.at) {
      let m: Creature | null = null; for (const [x, y] of [at, [c.s.x, c.s.y + 1], [c.s.x, c.s.y]]) if ((m = p.spawnAt(key, x, y))) break;
      if (!m) continue;
      if (t && !t.ghost) { m.state = 'stalk'; m.target = t.nid; m.why = 'called'; }
      woke.push([m.nid, call.type]); this.stats.summoned++;
      this.fxFading.set(m, { realm, until: this.now + call.fade });
    }
    this.event(realm, c.s.x, c.s.y, { k: 'summon', a: c.nid, kind: c.type, stage, say, woke });
  }
  /* src/liarskeep.js lkInteract: a reveal lever opens its zone's false wall, for the whole realm */
  lever(characterId: string, i: number): string | null {
    const a = this.actors.get(characterId); if (!a || !this.chestsOn) return 'Not available.';
    const l = this.res!.devices.levers[i]; if (!l) return 'There is no lever there.';
    if (a.ghost) return 'You cannot do that as a ghost.';
    if (Math.hypot(l[0] - a.s.x, l[1] - a.s.y) > CHEST.leverReach + CHEST.slack) return 'Walk up to the lever.';
    let open = this.leversOpen.get(a.realmId); if (!open) this.leversOpen.set(a.realmId, open = new Set());
    if (open.has(l[2])) return 'The lever is thrown. The false wall stands open.';
    open.add(l[2]); this.stats.levers++;
    this.setTiles(a.realmId, this.res!.devices.walls.filter(w => w[0] === l[2]).map(w => [w[1], w[2], this.res!.devices.CF] as [number, number, number]));
    this.event(a.realmId, l[0], l[1], { k: 'lever', i, zone: l[2], by: a.nid });
    return null;
  }
  /* the realm's own ground where a device changed it: set on its walkable view (creatures and characters walk on it alike) and
     told to everyone in the realm, as doors are; t null puts the ground's own tile back */
  private setTiles(realmId: string, list: [number, number, number | null][]) {
    const w = this.worldOf(realmId), set: number[][] = [];
    for (const [x, y, t] of list) { if (!COL.setTile(w, x, y, t)) continue; set.push([x, y, t === null ? w.tiles[y * w.W + x] : t]); }
    if (!set.length) return;
    for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) this.sink(v, 'tiles', { set });
  }
  /* what a device changed in a realm's ground, as [x, y, t] (for the welcome and a resync) */
  tilesOf(realmId: string): number[][] {
    if (!this.terrain || !this.realmWorlds.has(realmId)) return [];
    const w = this.worldOf(realmId), out: number[][] = []; for (const [k, t] of w.over) out.push([k % w.W, Math.floor(k / w.W), t]); return out;
  }
  /* ---------- MP-04-01c: the travelling merchant and his guard fight, die and come back; raids on his cart (raids.ts) ----------
     Tobin and Hale fight as the offline game's NPC combatants (src/npcfight.js npcArm: NPC_FIGHT's stats, skills, weapon and clothes),
     through the one blow resolver: a creature's blow at them is creatureBlow against that outfit, a character's swing is
     characterSwing (a crime: both are innocent, so the law marks the attacker grey, and killing one is a murder count), Hale's glaive
     at a creature is playerSwing and at a character characterSwing (as a guard's, guardStrike). A death leaves a body with what he
     wore and carried (npcDies: the clothes, the weapon, Tobin's cargo and purse; loot rights as an innocent's body). */
  readonly raids = new Map<string, Raids>();
  aftermathOn = false;   // ROAD_AFTERMATH (aftermath.ts): set before the realms open
  readonly aftermaths = new Map<string, Aftermath>();
  rescueOn = false;   // ROAD_RESCUE (rescue.ts): set before the realms open
  private rescueOf(realmId: string): Rescue | null { const rl = this.rescueOn ? this.folk.get(realmId)?.roadlife : null; return rl ? rl.rescue : null; }
  private rescueHost(): RescueHost {
    return {
      now: () => this.now, threaten: h => this.roadThreat(h),
      tell: (f, hp, say) => { const m: Record<string, unknown> = { nid: f.nid, act: f.act, doing: f.doing, hp: Math.ceil(hp) }; if (say) m.say = say; for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); },
      foe: (realmId, nid) => { const c = this.populations.get(realmId)?.byNid.get(nid); return c && !c.hidden ? { x: c.s.x, y: c.s.y, dead: c.dead } : null; },
      hears: (r, x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; } };
  }
  /* the creatures about a passer-by: one that sees them, with no character nearer to it, goes for them (as for an escorted traveller, escortStep) */
  private roadThreat(h: Hurt): boolean {
    const f = h.f, pop = this.populations.get(f.realmId); if (!pop || pop.prot(f.s.x, f.s.y)) return false; let upon = false;
    const chars: Actor[] = []; this.near(f.realmId, f.s.x, f.s.y, RESCUE.nerveR * 2, b => { if (b.kind === 'player' && !(b as Actor).ghost && !(b as Actor).hidden) chars.push(b as Actor); });
    this.near(f.realmId, f.s.x, f.s.y, RESCUE.nerveR, b => {
      if (b.kind !== 'creature') return; const c = b as Creature; if (c.dead || c.pet || c.summon || c.practice || (c.d.temper !== 'hostile' && c.d.temper !== 'territorial')) return;
      const d = Math.hypot(c.s.x - f.s.x, c.s.y - f.s.y); if (d > Math.max(2, c.d.aggro || 4)) return;
      if (c.target !== f.nid && chars.some(a => Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) <= d)) return;
      if (pop.los(c.s.x, c.s.y, f.s.x, f.s.y)) { pop.lureFolk(c, f.nid, 3, c.d.f === 'criminals'); if (c.target === f.nid && d < RESCUE.upon) upon = true; }   // brigands rob whom they meet
    });
    return upon;
  }
  private merchantOf(realmId: string): Merchant | null { const t = this.folk.get(realmId); return t ? t.merchant : null; }
  private folkFighter(realmId: string, nid: number): { m: { hurt(fr: Fighter, dmg: number, by: Blow | null): boolean }; fr: Fighter } | null {
    const m = this.merchantOf(realmId), fr = m && m.combatant(nid); if (fr) return { m: m!, fr };
    const A = this.advsOf(realmId), af = A && A.combatant(nid); return af ? { m: A!, fr: af } : null;   // MP-04-04d: an adventurer
  }
  /* who a creature may go after or strike besides a character: Tobin, Hale, an adventurer (folkFighter), an escorted traveller (UOR-1d), or a passer-by (rescue.ts).
     Characters' swings never read the travellers (folkFighter alone): only creatures can hurt one. */
  private creatureFolk(realmId: string, nid: number): { m: { hurt(fr: Fighter, dmg: number, by: Blow | null): boolean }; fr: Fighter } | null {
    const ff = this.folkFighter(realmId, nid); if (ff) return ff;
    const j = this.escorts.byNid.get(nid); if (j) return j.f.realmId === realmId ? { m: { hurt: (fr, dmg, by) => this.escortHurt(j, dmg, by) }, fr: j.fr } : null;
    const R = this.rescueOf(realmId), h = R && R.target(nid); return h ? { m: { hurt: (_fr, dmg, by) => R!.hurt(h, dmg, by) }, fr: h.fr } : null;   // ROAD_RESCUE: a passer-by
  }
  advsOf(realmId: string): Adventurers | null { const t = this.folk.get(realmId); return t ? t.adventurers : null; }
  /* the NPC's fighting profile: NPC_FIGHT for Tobin and Hale, SIM.ADV_STYLES for an adventurer (advMake) */
  private npcProfile(x: 'trader' | 'guard' | Fighter): FightProfile {
    if (typeof x === 'string') return NPC_FIGHT[x]; if (x.prof !== 'adventurer') return NPC_FIGHT[x.prof];
    const D = (this.creatureOpts!.sim.ADV_STYLES as any)[x.style!];
    return { str: D.str, dex: D.dex, int: D.int, hp: 1, weapon: D.weapon || null, shield: D.shield || null, skills: D.skills, wear: D.wear };
  }
  /* the NPC as a fighter (npcArm), made fresh for each blow so nothing carries over (as guardFighter). MP-04-04e: an adventurer keeps
     its own (fr.ch, made once): the blow resolver's learning and wear land on it, so it learns its skills and stats and wears its kit
     as the offline adventurer (game.js swingAt / applyBlow advLearn, advCheck, wear) */
  private npcCh(prof: 'trader' | 'guard' | Fighter) {
    if (typeof prof !== 'string' && prof.prof === 'adventurer') { if (!prof.ch) { prof.ch = this.npcChMake(prof); delete prof.ch.statLocks; } return prof.ch; }   // no stat locks: every stat may rise, as offline (advLearn)
    return this.npcChMake(prof);
  }
  private npcChMake(prof: 'trader' | 'guard' | Fighter) {
    const SF = this.SF, F = this.npcProfile(prof), skills = SF.newSkills(), equip: any = {}; for (const k in F.skills) if (skills[k]) skills[k].v = F.skills[k] * 10;
    for (const sl of SF.EQ.SLOT_IDS) equip[sl] = null; if (F.weapon) equip.weapon = SF.EQ.make(F.weapon, { origin: 'npc' });
    for (const id of F.shield ? [F.shield, ...F.wear] : F.wear) { const d = SF.ITEMS[id]; if (d && d.slot && equip[d.slot] === null) equip[d.slot] = SF.EQ.make(id, { origin: 'npc' }); }
    return { str: F.str, dex: F.dex, int: F.int, skills, statLocks: {}, equip };
  }
  private npcMaxHp(prof: 'trader' | 'guard') { return Math.round(this.SF.maxHp(this.npcCh(prof)) * NPC_FIGHT[prof].hp); }
  /* a creature's blow at Tobin or Hale (game.js strikeOne → damageNpc) */
  private creatureHitsFolk(c: Creature, nid: number) {
    const ff = this.creatureFolk(c.realmId, nid); if (!ff || !this.SF) return;   // UOR-1d: or an escorted traveller
    const { m, fr } = ff, SF = this.SF, wn = SF.MON_WPN && SF.MON_WPN[c.type], cw = wn ? SF.WEAPONS[wn] : undefined;
    const r = creatureBlow(SF, this.dv(c), this.npcCh(fr), this.crng, this.now, 'f' + nid, cw);
    const hpAfter = Math.max(0, Math.ceil(fr.hp - r.dmg));
    this.event(c.realmId, fr.f.s.x, fr.f.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: c.nid, t: nid, dmg: r.dmg, hp: hpAfter, max: fr.max });
    const R = this.raids.get(c.realmId), by: Blow = { nid: c.nid, name: c.d.n, creature: true, raider: !!c.raid, raiders: R ? R.onHim(nid) : 0, id: c.id };
    if (m.hurt(fr, r.hit ? r.dmg : 0, by) && c.target === nid) { c.target = 0; c.state = 'return'; }
  }
  /* a character's swing at Tobin or Hale (fightStep → swingAt; game.js lawAggress on an NPC: a crime against an innocent). A bow's
     arrow lands at once here (no flight is tracked for them). */
  private folkSwing(a: Actor, m: { hurt(fr: Fighter, dmg: number, by: Blow | null): boolean }, fr: Fighter, w: any) {
    const SF = this.SF, now = this.now, f = fr.f, pop = this.populations.get(a.realmId), dd = Math.hypot(f.s.x - a.s.x, f.s.y - a.s.y);
    if (!a.sw.ready || dd > w.reach + .05 || (pop && !pop.los(a.s.x, a.s.y, f.s.x, f.s.y))) return;
    if (w.ammo) {
      if (now - a.movedAt < ((w.inn && w.inn.aim) || SF.ARCHERY.aim)) return;
      if (!SF.count(a.ch.pack, w.ammo)) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'shot', reason: 'You have no ' + w.ammo + 's.' }); return; }
    }
    const interval = swingDelay(SF, a.ch, a.s.stam, a.ctx.stamMax);
    SF.swingSpend(a.sw, now); a.lastCombat = now;
    if (a.hidden) this.reveal(a, REVEAL.swing);
    if (w.stam) { a.s.stam = Math.max(0, a.s.stam - w.stam); a.changed = true; }
    if (w.ammo) { SF.removeQty(a.ch.pack, w.ammo, 1); this.inventoryChanged(a, false); }
    const dx = f.s.x - a.s.x, dy = f.s.y - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true;
    this.lawAggressNpc(a, f);
    const ch = this.npcCh(fr), r = characterSwing(SF, a.ch, ch, this.crng, now, 'f' + f.nid, { cd: this.procCd(a), interval }, { dist: dd, moving: f.speed > .5, hpFrac: fr.hp / Math.max(1, fr.max), ranged: !!w.ammo });
    this.learned(a, r.learnedBy); this.wornOut(a, r.wornBy, r.brokeBy);
    const hpAfter = Math.max(0, Math.ceil(fr.hp - r.dmg));
    this.event(a.realmId, f.s.x, f.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: a.nid, t: f.nid, dmg: r.dmg, hp: hpAfter, max: fr.max, w: w.ammo ? 'Bow' : r.w.fam || 'Unarmed' });
    if (m.hurt(fr, r.hit ? r.dmg : 0, { nid: a.nid, name: a.info.name, creature: false, raider: false, raiders: 0, id: a.characterId }) && a.armed === f.nid) a.armed = 0;
  }
  /* the aggression record and the crime (shared/law.js: an innocent NPC), the attacker told; guards who see it come (witnessed) */
  private lawAggressNpc(a: Actor, f: Folk) {
    const L = this.lawOf(a.realmId), before = this.notoOf(a), r = L.aggress(a.characterId, f.d.id, this.now); if (!r) return;
    this.kitSlip(a, 'attack');   // SBX-6: striking a townsperson too
    if (r.crime && r.fresh) { this.sink(a, 'combat', { k: 'law', ph: 'crime', msg: before !== 'innocent' ? LAWC.LINES.renewed : LAWC.LINES.criminal(f.d.name.split(',')[0]) }); this.lawCheck(a); this.witnessed(a); this.lawSaveNow(a); }
  }
  /* Hale's swing at his foe (guardFightTick → swingAt): a creature or a character, on his own swing timer */
  private escortSwing(fr: Fighter, nid: number, dd: number) {
    const SF = this.SF, now = this.now, f = fr.f, ch = this.npcCh(fr.prof === 'adventurer' ? fr : 'guard'), w = weaponOf(SF, ch).w, mx = SF.maxStam(ch), fam = fr.prof === 'adventurer' ? (w.ammo ? 'Bow' : w.fam || 'Unarmed') : 'Polearm';
    SF.swingTick(fr.sw, now, mx, w, ch.dex, mx); if (!fr.sw.ready) return; SF.swingSpend(fr.sw, now);
    const t = this.creatureOf({ realmId: f.realmId } as Actor, nid);
    if (t) {
      const { p, c } = t; if (!p.los(f.s.x, f.s.y, c.s.x, c.s.y)) return;
      const r = playerSwing(SF, ch, this.dv(c), c.ward, this.crng, now, 'c' + c.nid, undefined, { dist: dd, moving: c.speed > .5, hpFrac: c.hp / Math.max(1, c.max), ar: wardOf(c.mg, p.now) });
      if (r.ward) c.ward = Math.max(0, c.ward - r.ward);
      const hpAfter = Math.max(0, c.hp - r.dmg), x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type;
      this.event(f.realmId, x, y, { k: r.hit ? 'hit' : 'miss', a: f.nid, t: c.nid, dmg: r.dmg, hp: hpAfter, max: c.max, w: fam });
      if (r.hit && hpAfter <= 0) this.event(f.realmId, x, y, { k: 'death', t: c.nid, by: f.nid, name: d.n });
      if (p.hurt(c, r.hit ? r.dmg : 0, { nid: f.nid, s: f.s, speed: f.speed, ghost: false })) { fr.foe = 0; const rm = this.creatureRemains(f.realmId, type, d, x, y, sect, f.d.name.split(',')[0], false, undefined, c.bag); if (fr.prof === 'adventurer') this.advKilled(f.realmId, f.nid, rm); }
      return;
    }
    const ff = this.folkFighter(f.realmId, nid); if (ff && ff.fr !== fr) { this.folkStrikesFolk(fr, ch, ff, dd, fam); return; }   // MP-04-04e part 3: a person of the world (an outlaw and its prey)
    const v = this.byNid.get(nid); if (!v || v.kind !== 'player' || !v.ch || v.ghost) { fr.foe = 0; return; }
    const A = this.advsOf(f.realmId), me = A && A.of(f.nid), crim = me && me.d.crim ? me : null;
    if (crim) {   // MP-04-04e part 3: an outlaw's attack on a character (lawAggress with the outlaw as the aggressor: grey on an innocent; the victim may fight back)
      const res = this.lawOf(f.realmId).aggress(crim.d.id, v.characterId, now);
      if (res && res.fresh) { this.sink(v, 'combat', { k: 'law', ph: 'attacked', t: f.nid, msg: `${f.d.name.split(',')[0]} is attacking you!` }); if (res.crime) this.outlawWitnessed(f.realmId, crim); }
    }
    const r = characterSwing(SF, ch, v.ch, this.crng, now, 'p' + v.nid, undefined, { dist: dd, moving: v.speed > .5 || now - v.movedAt < 1, hpFrac: v.hp / Math.max(1, SF.maxHp(v.ch)), fx: v, dAr: wardOf(v.mg, now), ward: (x: number) => reboundHit(SF, v.mg as Wards, x, now) });
    v.lastCombat = now; this.learned(v, r.learned); this.wornOut(v, r.worn, r.broke);
    this.event(f.realmId, v.s.x, v.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: f.nid, t: v.nid, dmg: r.dmg, hp: Math.max(0, Math.ceil(v.hp - r.dmg)), region: r.region || undefined, w: fam });
    if (r.rebound) this.restat(v, true);
    if (r.hit && r.dmg > 0) this.damagePlayer(v, r.dmg, f.d.name.split(',')[0], null, true);   // slain by the caravan guard: the law gave him the right (no murder)
    if (crim && v.ghost) { const L = this.lawOf(f.realmId); L.murder(crim.d.id, v.characterId, now, v.characterId + '@' + Math.round(now * 100)); fr.foe = 0; }   // MP-04-04e part 3: the outlaw's murder count (lawDowned; nobody need report an NPC)
  }
  /* MP-04-04e part 3: an NPC's blow at another (an outlaw at its prey, an adventurer or Hale at an outlaw): the one blow resolver
     between their two outfits; an adventurer's attack goes on the realm's law (lawAggress), so an outlaw striking an innocent is grey */
  private folkStrikesFolk(fr: Fighter, ch: any, ff: { m: { hurt(fr: Fighter, dmg: number, by: Blow | null): boolean }; fr: Fighter }, dd: number, fam: string) {
    const SF = this.SF, now = this.now, f = fr.f, t = ff.fr, tf = t.f, pop = this.populations.get(f.realmId);
    if (pop && !pop.los(f.s.x, f.s.y, tf.s.x, tf.s.y)) return;
    const A = this.advsOf(f.realmId), me = A && A.of(f.nid);
    if (me) { const res = this.lawOf(f.realmId).aggress(me.d.id, tf.d.id, now); if (res && res.crime && me.d.crim) this.outlawWitnessed(f.realmId, me); }
    const r = characterSwing(SF, ch, this.npcCh(t), this.crng, now, 'f' + tf.nid, undefined, { dist: dd, moving: tf.speed > .5, hpFrac: t.hp / Math.max(1, t.max) });
    this.event(f.realmId, tf.s.x, tf.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: f.nid, t: tf.nid, dmg: r.dmg, hp: Math.max(0, Math.ceil(t.hp - r.dmg)), max: t.max, w: fam });
    if (ff.m.hurt(t, r.hit ? r.dmg : 0, { nid: f.nid, name: f.d.name.split(',')[0], creature: false, raider: false, raiders: 0, id: f.d.id })) fr.foe = 0;
  }
  /* whatever attacks Tobin or Hale within r of the cart (npcThreat / lawGuardTarget): a creature fighting either, or a character the
     law makes a target (grey or red) that struck either of them; the nearest */
  private escortFoe(realmId: string, tobin: Folk, hale: Folk, r: number): number {
    const m = this.merchantOf(realmId), pop = this.populations.get(realmId); if (!m) return 0;
    const o = m.tobinUp ? tobin.s : hale.s, ids = new Set([tobin.nid, hale.nid]), L = this.lawOf(realmId), A = this.advsOf(realmId); let best = 0, bd = Infinity;
    this.near(realmId, o.x, o.y, r, b => {
      let ok = false;
      if (b.kind === 'creature') { const c = b as Creature; ok = !c.dead && !c.hidden && !c.pet && ids.has(c.target) && (c.state === 'stalk' || c.state === 'tele' || c.state === 'rec'); }
      else if (b.kind === 'player') { const a = b as Actor; ok = !!a.ch && !a.ghost && !a.hidden && this.notoOf(a) !== 'innocent' && L.records(a.characterId).some(x => x.attacker === a.characterId && (x.victim === tobin.d.id || x.victim === hale.d.id) && this.now < x.expires); }
      else if (b.kind === 'folk') { const x = A && A.of(b.nid); ok = !!x && !!x.d.crim && x.fr.dead === null && ids.has(x.fr.foe); }   // MP-04-04e part 3: an outlaw on either of them
      if (!ok) return; const d = Math.hypot(b.s.x - hale.s.x, b.s.y - hale.s.y); if (d < bd && (!pop || pop.los(hale.s.x, hale.s.y, b.s.x, b.s.y))) { bd = d; best = b.nid; }
    });
    return best;
  }
  private escortFoeAt(realmId: string, nid: number): { x: number; y: number } | null {
    const t = this.creatureOf({ realmId } as Actor, nid); if (t) return t.c.s;
    const o = this.outlawOf(realmId, nid); if (o) return o.fr.dead === null ? o.f.s : null;   // MP-04-04e part 3
    const v = this.byNid.get(nid); return v && v.kind === 'player' && v.ch && !v.ghost && !v.hidden && v.realmId === realmId && this.notoOf(v) !== 'innocent' ? v.s : null;
  }
  /* npcDies: the body, with what he wore and carried; a murder count for a character who killed him with no right to */
  private folkDied(realmId: string, fr: Fighter, by: Blow | null, cargo: { id: string; qty: number; cond?: number }[], gold: number): string {
    const SF = this.SF, f = fr.f, F = this.npcProfile(fr), items: any[] = [];
    if (fr.prof === 'adventurer' && fr.ch) { const eq = fr.ch.equip; for (const sl of Object.keys(eq)) if (eq[sl]) { items.push(eq[sl]); eq[sl] = null; } }   // MP-04-04e: what it really wore, worn as it is; off its back
    else for (const id of [F.weapon, F.shield, ...F.wear]) if (id && SF.ITEMS[id]) items.push(SF.EQ.make(id, { origin: 'npc' }));
    for (const c of cargo) if (SF.ITEMS[c.id] && c.qty > 0) {   // MP-04-04e: an adventurer's loot keeps its wear
      if (SF.EQ.isGear(c.id)) { for (let k = 0; k < c.qty; k++) { const it = SF.EQ.make(c.id, { origin: 'loot' }); if (Number.isFinite(c.cond) && it.omax) it.cond = Math.max(1, Math.min(it.omax, Math.round(c.cond!))); items.push(it); } }
      else items.push(SF.newItem(c.id, c.qty));
    }
    const purse = Math.floor(this.creatureOpts!.sim.npcdPurse(fr.prof, fr.prof === 'trader' || fr.prof === 'adventurer' ? gold : NaN, this.crng(), undefined)); if (purse > 0) items.push(SF.newItem('gold', purse));
    const first = f.d.name.split(',')[0];
    const r = this.addRemains(realmId, { name: first + "'s body", items, x: f.s.x, y: f.s.y, sect: f.s.sect, life: ITEMS.corpseLife, owner: f.d.id, ownerName: first, killer: by ? by.name : null });
    r.at = this.now;   // an innocent's body: loot rights (lawLooted)
    this.npcs.died(f.d.id, r);
    if (fr.prof === 'adventurer') { const n = this.lawOf(realmId).notoriety(f.d.id, this.now) as Noto; if (n !== 'innocent') r.noto = n; }   // MP-04-04e part 3: an outlaw's body, grey or red, is anyone's
    if (this.ledger && items.length) { const g = goldIn(items); this.ledger.ground(realmId, { op: 'loot', category: 'loot', gold: g, moves: { [GROUND]: g }, items: itemMoves(items, undefined, r.id), detail: { remains: r.id, npc: f.d.id, killer: by ? by.name : null } }); }
    this.event(realmId, f.s.x, f.s.y, { k: 'death', t: f.nid, name: first });
    const a = by && !by.creature && by.id ? this.actors.get(by.id) : null;
    if (a && a.realmId === realmId) {   // lawDowned: an innocent killed unlawfully reports a murder, once per death
      const L = this.lawOf(realmId), mr = L.murder(a.characterId, f.d.id, this.now, f.d.id + '@' + this.now.toFixed(2));
      if (mr.counted) { this.sink(a, 'combat', { k: 'law', ph: 'reported', msg: LAWC.LINES.reported(first, mr.short ?? 0, mr.long ?? 0) }); this.lawCheck(a); this.lawSaveNow(a); }
    } else if (by && !by.creature && by.id) { const k = this.advsOf(realmId)?.byId(by.id); if (k) this.lawOf(realmId).murder(k.d.id, f.d.id, this.now, f.d.id + '@' + this.now.toFixed(2)); }   // MP-04-04e part 3: an outlaw's murder of an innocent NPC
    for (const p of this.populations.values()) if (p.realmId === realmId) for (const c of p.creatures) if (c.target === f.nid) { c.target = 0; if (c.state === 'stalk') c.state = 'return'; }
    for (const v of this.actors.values()) if (v.armed === f.nid) v.armed = 0;
    return r.id;
  }
  /* the merchant abandons his cart (ambMerchantHit): the cargo, real items, on the road as a pile */
  private dropCargo(realmId: string, x: number, y: number, cargo: { id: string; qty: number }[]): string | null {
    const SF = this.SF, items: any[] = []; for (const c of cargo) if (SF.ITEMS[c.id] && c.qty > 0) items.push(SF.newItem(c.id, c.qty)); if (!items.length) return null;
    const r = this.addRemains(realmId, { name: "Tobin's cargo", items, x, y, sect: 0, life: ITEMS.corpseLife, pile: true, pk: 'cargo' });
    if (this.ledger) this.ledger.ground(realmId, { op: 'cargo', items: itemMoves(items, undefined, r.id), detail: { remains: r.id, what: 'the merchant abandoned his cargo' } });
    return r.id;
  }
  private remainsById(realmId: string, id: string): Remains | null { for (const r of this.remains.values()) if (r.realmId === realmId && r.id === id) return r; return null; }
  /* what he takes back onto the cart (ambTraderDetour): the goods of his pile that are not on their way somewhere */
  private takeBackCargo(realmId: string, id: string): { id: string; qty: number }[] {
    const r = this.remainsById(realmId, id); if (!r || r.pk !== 'cargo') return [];   // QA-1812-03: only his own cargo pile
    const got = r.cont.items.filter((it: any) => !this.settling.has(it.sid) && it.id !== 'gold' && this.eco && this.eco.prices[it.id] !== undefined); if (!got.length) return [];
    r.cont.items = r.cont.items.filter((it: any) => !got.includes(it));
    if (this.ledger) this.ledger.ground(realmId, { op: 'cargo', items: itemMoves(got, r.id), detail: { remains: r.id, what: 'the merchant took his goods back' } });
    this.remainsChanged(r); return got.map((it: any) => ({ id: it.id, qty: it.qty }));
  }
  /* a raider's share (ambTake: SIM.shareLoot, dearest first) out of the goods or the body: off the ground, carried off by the raid */
  private raiderTakes(c: Creature, id: string, share: number): any[] {
    const r = this.remainsById(c.realmId, id); if (!r) return [];
    const free = r.cont.items.filter((it: any) => !this.settling.has(it.sid)), n = Math.ceil(free.length / Math.max(1, share)); if (!n) return [];
    const P0 = this.eco ? this.eco.prices : {} as Record<string, number>;
    const mine = this.creatureOpts!.sim.shareLoot(free, Math.max(1, share), (it: any) => P0[it.id] || (it.id === 'gold' ? 1 : 0))[0].slice(0, n);
    r.cont.items = r.cont.items.filter((it: any) => !mine.includes(it));
    if (this.ledger) { const g = goldIn(mine); this.ledger.ground(c.realmId, { op: 'plunder', category: 'plunder', gold: -g, moves: { [GROUND]: -g }, items: itemMoves(mine, r.id), detail: { remains: r.id, raider: c.id } }); }   // a sink: the raid carries it off the ground
    this.remainsChanged(r); return mine;
  }
  /* a fallen raider's haul (ambSave: what it carried lies where it falls) */
  private raidDrop(realmId: string, x: number, y: number, items: any[], who: string) {
    if (!items.length || !this.SF) return;
    const r = this.addRemains(realmId, { name: 'stolen goods', items, x, y, sect: 0, life: ITEMS.corpseLife, pile: true, pk: 'stolen' });
    if (this.ledger) { const g = goldIn(items); this.ledger.ground(realmId, { op: 'loot', category: 'loot', gold: g, moves: { [GROUND]: g }, items: itemMoves(items, undefined, r.id), detail: { remains: r.id, raider: who } }); }
  }
  /* SIM.resolveEncounter's numbers for Tobin or Hale (combat.ts playerFighter: the weapon skill, its damage scaled by Tactics,
     Anatomy and Strength, the swing delay, the armour worn) */
  private fightRow(fr: Fighter): FightRow | null {
    const SF = this.SF; if (!SF) return null; const ch = this.npcCh(fr), w = weaponOf(SF, ch).w, K = SF.SK, sc = SF.damageScale({ tactics: K.value(ch, 'tactics'), anatomy: K.value(ch, 'anatomy'), str: ch.str });
    const mx = SF.maxStam(ch), ar = Math.round(SF.EQ.effective(ch).ar);
    return { atk: K.value(ch, w.skill), def: K.value(ch, w.skill), dmg: [Math.max(1, Math.round(w.dmg[0] * sc)), Math.max(1, Math.round(w.dmg[1] * sc))], every: SF.swingDelay(mx, w, ch.dex, mx), speed: (SF.WALK || 4.1) * .6, d: { n: fr.f.d.name, hp: fr.max, ar } as any };
  }
  /* the merchant's host for blows, deaths and the cargo (merchant.ts MerchantHost) */
  private merchantFightHost(realmId: string) {
    if (!this.SF) return undefined;
    return {
      maxHp: (prof: 'trader' | 'guard') => this.npcMaxHp(prof),
      unplace: (f: Folk) => this.unplace(f),
      died: (fr: Fighter, by: Blow | null, cargo: { id: string; qty: number }[], gold: number) => { this.folkDied(realmId, fr, by, cargo, gold); if (fr.prof === 'trader') this.roadScene(realmId, fr.f.s.x, fr.f.s.y, 'body'); },
      dropCargo: (r: string, x: number, y: number, cargo: { id: string; qty: number }[]) => { const id = this.dropCargo(r, x, y, cargo); if (id) this.roadScene(r, x, y, 'cart'); return id; },
      pileAt: (r: string, id: string) => { const p = this.remainsById(r, id); return p ? { x: p.s.x, y: p.s.y, n: p.cont.items.length } : null; },
      takeBack: (r: string, id: string) => this.takeBackCargo(r, id),
      escortFoe: (r: string, t: Folk, h: Folk, rad: number) => this.escortFoe(r, t, h, rad),
      foeAt: (r: string, nid: number) => this.escortFoeAt(r, nid),
      escortSwing: (fr: Fighter, nid: number, dd: number) => this.escortSwing(fr, nid, dd),
      reach: (prof: 'trader' | 'guard') => weaponOf(this.SF, this.npcCh(prof)).w.reach,
      departed: () => { const R = this.raidsOf(realmId); if (R) R.departed(); },
      cried: (x: number, y: number) => this.advCry(realmId, x, y),   // MP-04-04d (ambCallHelp)
      raiding: () => { const R = this.raids.get(realmId); return !!R && R.on; },
      hostileNear: (r: string, x: number, y: number, rad: number) => { const pop = this.populations.get(r); let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'creature' && !n) { const c = b as Creature; if (!c.dead && !c.pet && !c.hidden && pop && pop.enemyOf(c.d, 'citizens')) n = true; } }); return n; },
      npcd: () => { const C = this.creatureOpts!.sim.NPCD_CFG; return { back: C.back, unseen: C.unseen }; },
    };
  }
  /* ---------- MP-04-04d: the wandering adventurers (adventurers.ts) ----------
     They fight as the offline game's adventurers (advMake: SIM.ADV_STYLES' stats, skills, weapon, shield and armour) through the same
     blow resolver as Tobin and Hale (npcCh, escortSwing, creatureHitsFolk, folkSwing, folkDied); a spell lands through spellHit with
     the creature's resist; a fight with nobody near is settled by SIM.resolveEncounter (as the raids, fightRow). */
  private advCry(realmId: string, x: number, y: number) { const A = this.advsOf(realmId); if (A) A.cry(x, y); }
  /* ---------- MP-04-04e part 3: the Ashfen outlaws (src/npcdeath.js, SIM.CRIM_CFG) ---------- */
  private outlawOf(realmId: string, nid: number): Adv | null { const A = this.advsOf(realmId), a = A && A.of(nid); return a && a.d.crim ? a : null; }
  /* a grey or red outlaw, alive, as the watch's target (offenderOf) */
  private outlawOffender(realmId: string, a: Adv | null): Offender | null {
    if (!a || !a.d.crim || a.fr.dead !== null) return null; const n = this.lawOf(realmId).notoriety(a.d.id, this.now);
    return n === 'criminal' || n === 'murderer' ? { id: a.d.id, nid: a.f.nid, x: a.f.s.x, y: a.f.s.y, noto: n } : null;
  }
  /* crimGuarded: a guard of the watch near enough to see it, or the town's own ground (lawRegion not 'wild') */
  private outlawGuarded(realmId: string, x: number, y: number): boolean {
    const W = this.watches.get(realmId); if (!W) return false; if (townAt(W.d, x, y)) return true;
    const r = this.creatureOpts!.sim.CRIM_CFG.guardWary, pop = this.populations.get(realmId);
    for (const g of W.list) if (Math.hypot(g.s.x - x, g.s.y - y) < r && (!pop || pop.los(g.s.x, g.s.y, x, y))) return true;
    return false;
  }
  /* a crime the watch sees (lawWitness): a guard near enough goes for the outlaw */
  private outlawWitnessed(realmId: string, a: Adv) {
    const W = this.watches.get(realmId), o = W && this.outlawOffender(realmId, a); if (!W || !o) return;
    const pop = this.populations.get(realmId), sees = (x: number, y: number) => !pop || pop.los(x, y, a.f.s.x, a.f.s.y);
    for (const g of W.list) if (!g.foe && !g.beast && Math.hypot(g.s.x - a.f.s.x, g.s.y - a.f.s.y) <= W.d.witness && sees(g.s.x, g.s.y)) W.engage(g, o);
  }
  /* crimPreyFor's candidates: characters (never a Greenhand, src/greenhand.js), Tobin and the lawful adventurers, never a guard (Hale),
     never on protected ground, in sight; ratio: their strength over its own (ecoPower: a character's health × 9, an NPC's × 8) */
  private outlawPrey(realmId: string, a: Adv, rad: number): PreyView[] {
    const pop = this.populations.get(realmId), out: PreyView[] = []; if (!pop) return out;
    const x = a.f.s.x, y = a.f.s.y, mine = Math.max(1, a.fr.hp) * 8, A = this.advsOf(realmId);
    const add = (nid: number, id: string, px: number, py: number, power: number, hpF: number) => {
      const d = Math.hypot(px - x, py - y); if (d > rad || pop.prot(px, py) || !pop.los(x, y, px, py)) return;
      out.push({ nid, id, x: px, y: py, dist: d, ratio: power / mine, guarded: this.outlawGuarded(realmId, px, py), hpF });
    };
    this.near(realmId, x, y, rad, b => {
      if (b.kind === 'player') { const v = b as Actor; if (!v.ch || v.ghost || v.hidden || GH.active(v.gh) || this.actors.get(v.characterId) !== v) return; add(v.nid, v.characterId, v.s.x, v.s.y, Math.max(1, v.hp) * 9, v.hp / Math.max(1, this.SF.maxHp(v.ch))); return; }
      if (b.kind !== 'folk' || b === a.f) return; const ff = this.folkFighter(realmId, b.nid); if (!ff) return;
      const o = A && A.of(b.nid); if (o ? !!o.d.crim : ff.fr.prof === 'guard') return;
      add(b.nid, (b as Folk).d.id, b.s.x, b.s.y, Math.max(1, ff.fr.hp) * 8, ff.fr.hp / Math.max(1, ff.fr.max));
    });
    return out;
  }
  /* crimBodyFor's candidates: people's bodies (a character's or an NPC's, not its own) with something it wants; lawful: it may take
     from it now (a grey or red's body, or past the loot-rights window, SF.lootStatus) */
  private outlawBodies(realmId: string, a: Adv, rad: number, want: (it: any) => boolean): BodyView[] {
    const out: BodyView[] = [], x = a.f.s.x, y = a.f.s.y;
    for (const r of this.remains.values()) {
      if (r.realmId !== realmId || r.pile || r.mon || !r.owner || r.owner === a.d.id) continue;
      const d = Math.hypot(r.s.x - x, r.s.y - y); if (d > rad) continue;
      const n = r.cont.items.filter((it: any) => !this.settling.has(it.sid) && want(it)).length; if (!n) continue;
      const lawful = (r.noto || 'innocent') !== 'innocent' || this.SF.lootStatus({ diedAt: r.at ?? -1e9, owner: r.owner }, a.d.id, this.now).lawful;
      out.push({ key: r.id, x: r.s.x, y: r.s.y, dist: d, items: n, lawful, guarded: this.outlawGuarded(realmId, r.s.x, r.s.y) });
    }
    return out;
  }
  /* npcdLooted / lawLooted: taking from an innocent's body inside its loot rights is a crime (grey); its owner, a character, is told */
  private outlawRobs(realmId: string, a: Adv, id: string) {
    const r = this.remainsById(realmId, id); if (!r || !r.owner || r.owner === a.d.id || (r.noto || 'innocent') !== 'innocent') return;
    if (this.SF.lootStatus({ diedAt: r.at ?? -1e9, owner: r.owner }, a.d.id, this.now).lawful) return;
    this.outlawCrime(realmId, a, r.owner);
  }
  private outlawCrime(realmId: string, a: Adv, owner: string) {
    this.lawOf(realmId).crime(a.d.id, this.now, 'looting');
    const o = this.actors.get(owner); if (o && o.realmId === realmId) this.sink(o, 'combat', { k: 'law', ph: 'looted', msg: `${a.d.name.split(',')[0]} is looting your body!` });
    this.outlawWitnessed(realmId, a);
  }
  /* expPrey: the nearest creature on the party's level (its box), alive, not a boss, within the weaker one's means, not near a character */
  private expPrey(realmId: string, box: number[], cap: number, x: number, y: number): { nid: number; name: string; x: number; y: number } | null {
    const pop = this.populations.get(realmId); if (!pop) return null; let best: Creature | null = null, bd = Infinity;
    for (const c of pop.creatures) {
      if (c.dead || c.pet || c.summon || c.hidden || c.practice || c.d.boss || c.sp.boss) continue;
      if (c.s.x < box[0] || c.s.y < box[1] || c.s.x >= box[2] || c.s.y >= box[3] || (c.d.diff || 30) > cap) continue;
      let near = false; for (const v of this.actors.values()) if (v.realmId === realmId && !v.ghost && Math.hypot(c.s.x - v.s.x, c.s.y - v.s.y) < 50) { near = true; break; }
      if (near) continue; const dd = Math.hypot(c.s.x - x, c.s.y - y); if (dd < bd) { bd = dd; best = c; }
    }
    return best ? { nid: best.nid, name: best.d.n, x: best.s.x, y: best.s.y } : null;
  }
  private advHost(realmId: string): AdvHost | undefined {
    if (!this.SF || !this.creatureOpts) return undefined;
    const clock = this.creatureOpts.clock, R2 = (this.viewRadius + FOLK.seenPad) ** 2;
    return {
      now: () => this.now, hour: () => clock.hour(), world: r => this.worldOf(r), nextNid: () => this.nextNid++, place: f => this.place(f), unplace: f => this.unplace(f), round: r => this.roundOf(r),
      seen: (r, x, y) => { for (const a of this.actors.values()) if (a.realmId === r && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= R2) return true; return false; },
      hears: (r, x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      told: (f, say) => { const m: Record<string, unknown> = say ? { nid: f.nid, act: f.act, doing: f.doing, say } : { nid: f.nid, act: f.act, doing: f.doing }; for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); },
      maxHp: fr => Math.max(1, Math.round(this.SF.maxHp(this.npcCh(fr)) * this.npcProfile(fr).hp)),
      reach: fr => { const w = weaponOf(this.SF, this.npcCh(fr)).w; return { reach: w.reach, ammo: !!w.ammo }; },
      foes: (a, rad) => this.advFoes(realmId, a, rad),
      foeAt: (r, nid) => { const p = this.populations.get(r), c = p && p.byNid.get(nid); if (c && !c.dead && !c.pet && !c.hidden) return c.s; const v = this.byNid.get(nid); if (v && v.kind === 'player') return v.ch && !v.ghost && !v.hidden && v.realmId === r ? v.s : null;
        const ff = this.folkFighter(r, nid); return ff ? ff.fr.f.s : null; },   // MP-04-04e part 3: a person of the world too (an outlaw, its prey)
      rights: (a, nid) => { const L = this.lawOf(realmId), v = this.byNid.get(nid);
        if (v && v.kind === 'player') { if (!v.ch) return false; const id = v.characterId; return L.records(id).some(x => x.attacker === id && x.victim === a.d.id && this.now < x.expires); }
        const o = this.outlawOf(realmId, nid); return !!o && (L.notoriety(o.d.id, this.now) !== 'innocent' || L.rights(a.d.id, o.d.id, this.now)); },   // MP-04-04e part 3: an outlaw who struck it, or one grey or red
      swing: (fr, nid, dd) => this.escortSwing(fr, nid, dd),
      spell: (a, sp, nid, M, E) => this.advSpell(realmId, a, sp, nid, M, E),
      settle: (a, nid) => this.advSettle(realmId, a, nid),
      died: (fr, by, gold, items) => this.folkDied(realmId, fr, by, items, gold),
      loot: (a, id, want, kg) => this.advLoot(realmId, a, id, want, kg),
      sell: (a, it) => this.advSell(realmId, a, it),
      prices: (a, ids) => this.advPrices(realmId, a, ids),
      purchase: (a, id, qty, gold) => this.advPurchase(realmId, a, id, qty, gold),
      /* MP-04-04e part 2: wear and repairs, the ghost's walk to a healer and back to its body */
      repaid: (a, gold) => this.advRepaid(realmId, a, gold),
      healers: () => this.advHealers(),
      bodyAt: id => { const r = this.remainsById(realmId, id); return r ? { x: r.s.x, y: r.s.y } : null; },
      reclaim: (a, id) => this.advReclaim(realmId, a, id),
      make: id => this.SF.EQ.make(id, { origin: 'npc' }),
      merchantOut: () => { const m = this.merchantOf(realmId); return !!m && m.st.phase === 'travel' && (!m.fights || m.tobinUp); },
      /* MP-04-04e part 3: the Ashfen outlaws (src/npcdeath.js crimPreyFor, crimBodyFor, npcdLooted) on the realm's law, the outlaw's id its actor */
      prey: (a, rad) => this.outlawPrey(realmId, a, rad),
      bodies: (a, rad, want) => this.outlawBodies(realmId, a, rad, want),
      robbing: (a, id) => { if (!this.npcs.on) this.outlawRobs(realmId, a, id); },   // with custody on the crime follows what was taken (advLoot)
      heldKg: a => this.npcs.kg(realmId, a.d.id),
      noto: a => this.lawOf(realmId).notoriety(a.d.id, this.now) as Noto,
      notoTold: a => this.event(realmId, a.f.s.x, a.f.s.y, { k: 'noto', t: a.f.nid, n: LAWC.SHORT[this.lawOf(realmId).notoriety(a.d.id, this.now) as Noto] }),
      lawState: a => this.lawOf(realmId).actorState(a.d.id, this.now),
      lawAdopt: (a, s) => this.lawOf(realmId).adopt(a.d.id, this.now, s),
      /* MP-04-04e part 3: dungeon expeditions (src/expeditions.js advPower, expPrey) */
      power: a => { const A = this.advsOf(realmId), w = weaponOf(this.SF, this.npcCh(a.fr)).w; return Math.max(A ? A.skill(a, w.skill) : 0, A && A.caster(a) ? A.skill(a, 'magery') : 0); },
      preyIn: (a, box, cap, x, y) => this.expPrey(realmId, box, cap, x, y),
      rng: this.creatureOpts.sim.stream((this.creatureOpts.seed ?? 2026) + 29, 'adventurers:' + realmId),
      SF: this.SF };
  }
  /* ---------- MP-04-04e: the adventurers' loot, market and bank ---------- */
  private advKilled(realmId: string, nid: number, r: Remains) { const A = this.advsOf(realmId); if (A) A.killed(nid, { id: r.id, x: r.s.x, y: r.s.y, n: r.cont.items.length }); }
  /* advLoot: what it wants from its own kill's remains, within what it can carry, off the ground. Not money supply any more (an NPC's
     purse is not a holder): a sink 'scavenge', as the raiders' 'plunder'; back on the ground as 'loot' when its body falls */
  private advLoot(realmId: string, a: Adv, id: string, want: (it: any) => boolean, kg: number): any[] | null {
    const r = this.remainsById(realmId, id); if (!r) return null; const SF = this.SF, got: any[] = []; let left = kg;
    for (const it of r.cont.items) {
      if (this.settling.has(it.sid) || !want(it)) continue;
      const w = it.id === 'gold' ? 0 : SF.itemKg(it); if (w > left) break; left -= w; got.push(it);
    }
    if (!got.length) return got;
    if (this.npcs.on) {   // people's things stay themselves (npchold.ts); the crime comes with what is taken, once it is
      const { rest, search } = this.npcs.take(r, this.npcTaker(realmId, a, r), got, () => { if (r.owner) this.outlawCrime(realmId, a, r.owner); });
      if (rest.length) { search.told = true; this.outlawRobs(realmId, a, id); }
      if (!rest.length) return rest; got.splice(0, got.length, ...rest);
    }
    r.cont.items = r.cont.items.filter((it: any) => !got.includes(it));
    if (this.ledger) { const g = goldIn(got); this.ledger.ground(realmId, { op: 'scavenge', category: 'scavenge', gold: -g, moves: { [GROUND]: -g }, items: itemMoves(got, r.id), detail: { remains: r.id, adventurer: a.d.id } }); }
    this.remainsChanged(r); return got;
  }
  /* where it takes from: with nobody near its walk to the body is not played out (lootStep), so it stands at the body */
  private npcTaker(realmId: string, a: Adv, r: Remains) {
    const A = this.advsOf(realmId), at = A && A.seen(a) ? a.f.s : r.s;
    return { npc: a.d.id, name: a.d.name, outlaw: !!a.d.crim, x: at.x, y: at.y, reach: ITEMS.openReach };
  }
  /* the shop counters of its town (economy.json posts), with the living market and D-03's purses; the town it lives in now (it may
     have moved on, MP-04-04e part 2) */
  private advShops(realmId: string, a: Adv) { const m = this.marketOf(realmId), P = this.pursesOf(realmId); return m && P ? { m, P, posts: this.shopPosts().filter(p => p.town === a.town) } : null; }
  /* advRepair: the price of a repair goes to its town's smith (else its armourer, else its tinker) up to the purse's cap (D-03: the
     rest leaves, as a purchase's); a town with none of them is paid outside. Returns what went into a purse. */
  private advRepaid(realmId: string, a: Adv, gold: number): number {
    const S = this.advShops(realmId, a); if (!S || !(gold > 0)) return 0;
    const p = ['smith', 'armourer', 'tinker'].map(r => S.posts.find(q => q.role === r)).find(q => !!q); if (!p) return 0;
    const purse = S.P.of(p.key), g0 = purse.g; purse.g = Math.min(PURSES.cap, purse.g + gold); return Math.max(0, purse.g - g0);
  }
  /* the healers who raise the dead (economy.json posts, role 'healer': the offline advHealer finds the nearest townsperson healer) */
  private advHealers(): { x: number; y: number }[] { return this.eco ? this.eco.posts.filter(p => p.role === 'healer').map(p => ({ x: p.x, y: p.y })) : []; }
  /* advReclaim: everything left on its own body, off the ground (its gold a 'scavenge' sink again, as when it looted it); null: gone */
  private advReclaim(realmId: string, a: Adv, id: string): any[] | null {
    const r = this.remainsById(realmId, id); if (!r) return null;
    let got = r.cont.items.filter((it: any) => !this.settling.has(it.sid)); if (!got.length) return got;
    if (this.npcs.on) { got = this.npcs.take(r, this.npcTaker(realmId, a, r), got, () => {}).rest; if (!got.length) return got; }
    else if (r.kept) got = got.filter((it: any) => !r.kept!.includes(it.sid));   // turned off: what it held for others stays on the body, for its owner
    r.cont.items = r.cont.items.filter((it: any) => !got.includes(it));
    if (this.ledger) { const g = goldIn(got); this.ledger.ground(realmId, { op: 'scavenge', category: 'scavenge', gold: -g, moves: { [GROUND]: -g }, items: itemMoves(got, r.id), detail: { remains: r.id, adventurer: a.d.id, own: true } }); }
    this.remainsChanged(r); return got;
  }
  /* advSell (mktAdvSell): to a keeper of its town who deals in it (onto the shelf), else to any counter of the town as a character
     may; at the market's buy-back price, paid from the keeper's purse, only what it covers (D-03) */
  private advSell(realmId: string, a: Adv, it: any): { n: number; gold: number } | null {
    const S = this.advShops(realmId, a); if (!S || !this.eco) return { n: 0, gold: 0 };
    if (sellPrice(this.SF, this.eco, it, 1) === null) return null;
    const order = S.posts.filter(p => S.m.def(p, it.id)).concat(S.posts.filter(p => !S.m.def(p, it.id)));
    let n = 0, gold = 0;
    for (const p of order) {
      const left = it.qty - n; if (left <= 0) break;
      const each = sellPrice(this.SF, this.eco, it, S.m.def(p, it.id) ? S.m.sellMul(p, it.id) : 1, S.m.townMul(p, it.id)); if (each === null || each <= 0) continue;
      const purse = S.P.of(p.key), q = Math.min(left, Math.floor(Math.max(0, purse.g) / each)); if (q < 1) continue;
      purse.g = Math.max(0, purse.g - each * q); S.m.sold(p, it.id, q); n += q; gold += each * q;
    }
    return { n, gold };
  }
  /* mktTownPrices: today's cheapest price on a shelf of its town that has one, else the list price */
  private advPrices(realmId: string, a: Adv, ids: string[]): Record<string, number> {
    const S = this.advShops(realmId, a), out: Record<string, number> = {};
    for (const id of ids) {
      let best = Infinity; if (S) for (const p of S.posts) { if (!S.m.def(p, id) || S.m.have(p, id) <= 0) continue; const v = S.m.price(p, id); if (v !== null && v < best) best = v; }
      const list = this.SF.PRICES[id]; if (best < Infinity) out[id] = best; else if (list > 0) out[id] = list;
    }
    return out;
  }
  /* mktAdvPurchase: off the shelves of its town's keepers who deal in it, cheapest first, each keeper once per order; the price into
     the keeper's purse up to its cap (D-03: the rest leaves). null: no keeper in town deals in it (bought from outside) */
  private advPurchase(realmId: string, a: Adv, id: string, qty: number, gold: number): { qty: number; cost: number } | null {
    const S = this.advShops(realmId, a); if (!S) return null; const ks = S.posts.filter(p => S.m.def(p, id)); if (!ks.length) return null;
    const out = { qty: 0, cost: 0 }, tried = new Set<string>(); let left = Math.max(0, gold);
    while (out.qty < qty) {
      let best: Post | null = null, bp = Infinity;
      for (const p of ks) { if (tried.has(p.key) || S.m.have(p, id) <= 0) continue; const v = S.m.price(p, id); if (v !== null && v < bp) { bp = v; best = p; } }
      if (!best || bp > left) break; tried.add(best.key);
      const r = S.m.buyUpTo(best, id, qty - out.qty, left); if (!r.qty) continue;
      const purse = S.P.of(best.key); purse.g = Math.min(PURSES.cap, purse.g + r.cost);
      out.qty += r.qty; out.cost += r.cost; left -= r.cost;
    }
    return out;
  }
  /* advFoes: the creatures in sight it might fight, with what SIM.advTarget weighs (ecology.js ecoPower: health × average blow per swing) */
  private advFoes(realmId: string, a: Adv, rad: number): FoeView[] {
    const pop = this.populations.get(realmId), out: FoeView[] = []; if (!pop) return out;
    const me = a.f.nid, x = a.f.s.x, y = a.f.s.y, m = this.merchantOf(realmId), A = this.advsOf(realmId);
    const friend = (nid: number) => { if (m && (nid === m.tobin.nid || (m.hale && nid === m.hale.nid))) return true; if (A && A.combatant(nid) && !A.of(nid)!.d.crim) return true; const v = this.byNid.get(nid); return !!v && v.kind === 'player' && !!v.ch && !v.ghost && v.hp < this.SF.maxHp(v.ch) * .6; };
    this.near(realmId, x, y, rad, b => {
      if (b.kind !== 'creature') return; const c = b as Creature; if (c.dead || c.pet || c.hidden || (c.pacified || 0) > pop.now) return;
      const busy = c.state === 'stalk' || c.state === 'tele' || c.state === 'rec', onMe = busy && c.target === me, onFriend = !onMe && busy && !!c.target && friend(c.target);
      if (!onMe && !onFriend && c.d.temper === 'passive') return;
      if (!onMe && (pop.prot(c.s.x, c.s.y) || !pop.los(x, y, c.s.x, c.s.y))) return;
      const d = c.d, dmg = d.dmg || [1, 2];
      out.push({ nid: c.nid, x: c.s.x, y: c.s.y, hp: c.hp, max: c.max, power: Math.max(1, c.hp) * (dmg[0] + dmg[1]) / 2 / Math.max(.8, (d.tele || .6) + (d.rec || 1.2)), onMe, onFriend, hostile: pop.enemyOf(d, 'citizens'), live: pop.live(c), creature: true });
    });
    return out;
  }
  /* advSpellHit: the circle's resist against the creature's (or the character's) Resisting Spells, Evaluating Intelligence focus */
  private advSpell(realmId: string, a: Adv, sp: any, nid: number, M: number, E: number) {
    const SF = this.SF, MG = SF.MAGERY, f = a.f, base = MG.rollBase(sp.id, M, this.crng), pop = this.populations.get(realmId), c = pop && pop.byNid.get(nid);
    if (c && !c.dead && !c.pet && !c.hidden) {
      if (!pop!.los(f.s.x, f.s.y, c.s.x, c.s.y)) return;
      const r = spellHit(SF, sp, base, { M, E, R: creatureResist(c.d) }, this.crng, null, this.now), hpAfter = Math.max(0, c.hp - r.applied), x = c.s.x, y = c.s.y, sect = c.s.sect, d = c.d, type = c.type;
      this.event(realmId, x, y, { k: r.applied > 0 ? 'hit' : 'miss', a: f.nid, t: c.nid, dmg: r.applied, hp: hpAfter, max: c.max, w: 'Magic', spell: sp.id });
      if (hpAfter <= 0) this.event(realmId, x, y, { k: 'death', t: c.nid, by: f.nid, name: d.n });
      if (pop!.hurt(c, r.applied, { nid: f.nid, s: f.s, speed: f.speed, ghost: false })) { a.fr.foe = 0; this.advKilled(realmId, f.nid, this.creatureRemains(realmId, type, d, x, y, sect, f.d.name.split(',')[0], false, undefined, c.bag)); }
      return;
    }
    const ff = this.folkFighter(realmId, nid);
    if (ff && ff.fr !== a.fr) {   // MP-04-04e part 3: a spell at an outlaw (or an outlaw's at its prey)
      const t = ff.fr, tf = t.f; if (pop && !pop.los(f.s.x, f.s.y, tf.s.x, tf.s.y)) return;
      const res = this.lawOf(realmId).aggress(a.d.id, tf.d.id, this.now); if (res && res.crime && a.d.crim) this.outlawWitnessed(realmId, a);
      const r = spellHit(SF, sp, base, { M, E, R: SF.SK.value(this.npcCh(t), 'resistingspells') }, this.crng, null, this.now);
      this.event(realmId, tf.s.x, tf.s.y, { k: r.applied > 0 ? 'hit' : 'miss', a: f.nid, t: tf.nid, dmg: r.applied, hp: Math.max(0, Math.ceil(t.hp - r.applied)), max: t.max, w: 'Magic', spell: sp.id });
      if (ff.m.hurt(t, r.applied, { nid: f.nid, name: f.d.name.split(',')[0], creature: false, raider: false, raiders: 0, id: f.d.id })) a.fr.foe = 0;
      return;
    }
    const v = this.byNid.get(nid); if (!v || v.kind !== 'player' || !v.ch || v.ghost || v.realmId !== realmId) return;
    const r = spellHit(SF, sp, base, { M, E, R: SF.SK.value(v.ch, 'resistingspells') }, this.crng, v.ch, this.now); this.learned(v, r.learned); v.lastCombat = this.now;
    this.event(realmId, v.s.x, v.s.y, { k: r.applied > 0 ? 'hit' : 'miss', a: f.nid, t: v.nid, dmg: r.applied, hp: Math.max(0, Math.ceil(v.hp - r.applied)), w: 'Magic', spell: sp.id });
    if (r.applied > 0) this.damagePlayer(v, r.applied, f.d.name.split(',')[0], null, true);   // self-defence: the law gave it the right
  }
  /* a fight with nobody near, settled at once (SIM.resolveEncounter, as the raids): the adventurer against the creature it fights */
  private advSettle(realmId: string, a: Adv, nid: number): 'won' | 'lost' | 'fled' | 'stood' | null {
    const pop = this.populations.get(realmId), c = pop && pop.byNid.get(nid), A = this.advsOf(realmId), SF = this.SF; if (!pop || !c || c.dead || c.pet || pop.live(c) || !A) return null;
    const fr = a.fr, row = this.fightRow(fr); if (!row) return null;
    if (a.D.style === 'mage' && a.sup.reagent > 0) {   // a mage fights with its spells: its best attack's roll, at its cast time
      const MG = SF.MAGERY, M = fr.ch && fr.ch.skills.magery ? fr.ch.skills.magery.v / 10 : (a.D.skills && a.D.skills.magery) || 0, id = ['magery.42', 'magery.30', 'magery.18', 'magery.05'].find(s => (a.D.spells || []).includes(s) && MG.bookChance(MG.SPELL[s], M) >= .5);
      if (id) { const sp = MG.SPELL[id]; row.atk = M; row.dmg = [MG.rollBase(id, M, () => 0), MG.rollBase(id, M, () => .999)]; row.every = sp.prep + MG.RECOVERY + .4; }
    }
    const d = c.d, rules = { hit: (x: number, y: number) => SF.hitChance(x, y), mit: (v: number, f: any) => SF.mitigate(v, { parry: 0, braced: false, shieldAR: 0, armorAR: monT2A(f.d).ar, player: false, mace: false }, this.crng).final };
    const rows: any[] = [
      { id: 'adv', side: 'a', hp: fr.hp, max: fr.max, atk: row.atk, def: row.def, dmg: row.dmg, every: row.every, speed: row.speed, flee: this.creatureOpts!.sim.ADV_CFG.fleeAt * (1.6 - a.d.courage), timid: false, target: 'c', d: row.d },
      { id: 'c', side: 'b', hp: c.hp, max: c.max, atk: d.atk || 40, def: d.def || 30, dmg: d.dmg || [1, 2], every: (d.tele || .6) + (d.rec || 1.2), speed: d.speed || 3, flee: d.flee || 0, timid: d.temper === 'timid', target: 'adv', d }];
    const res = this.creatureOpts!.sim.resolveEncounter(rows, { rng: this.crng, hit: rules.hit, mit: rules.mit }, this.creatureOpts!.sim.PATROL_CFG);
    const ra = res.rows.find(r => r.id === 'adv')!, rc = res.rows.find(r => r.id === 'c')!;
    this.advSettleBlows(a, ra.blows || 0, rc.blows || 0, row.atk, d.def || 30);
    if (rc.out === 'dead') { const x = c.s.x, y = c.s.y, sect = c.s.sect, type = c.type; if (pop.hurt(c, c.hp, { nid: a.f.nid, s: a.f.s, speed: 0, ghost: false })) this.advKilled(realmId, a.f.nid, this.creatureRemains(realmId, type, d, x, y, sect, a.d.name.split(',')[0], false, undefined, c.bag)); }
    else { if (rc.hp < c.hp) c.lastHurt = pop.now; c.hp = Math.max(1, Math.min(c.max, rc.hp)); if (c.target === a.f.nid) { c.target = 0; c.state = 'idle'; } }
    const lost = Math.max(0, fr.hp - ra.hp);
    if (ra.out === 'dead' || lost > 0) { if (A.hurt(fr, ra.out === 'dead' ? fr.hp : lost, { nid: c.nid, name: d.n, creature: true, raider: false, raiders: 0, id: c.id })) return 'lost'; }
    return rc.out === 'dead' ? 'won' : ra.out === 'fled' ? 'fled' : 'stood';
  }
  /* MP-04-04e part 2: what the blows of a settled fight teach and wear, as the stepped ones would (game.js swingAt advLearn / advCheck
     and applyBlow wear): each blow it landed learns its weapon skill (a mage: Magery) at the fight's hit chance, Tactics and Anatomy,
     and wears its weapon 25 / its durability; each blow it took wears a piece of its armour 0.2 */
  private advSettleBlows(a: Adv, landed: number, taken: number, atk: number, def: number) {
    const SF = this.SF, ch = this.npcCh(a.fr), ctx = { rng: this.crng, now: this.now }, { w, it } = weaponOf(SF, ch), mage = a.D.style === 'mage', hc = SF.hitChance(atk, def);
    for (let k = 0; k < Math.min(landed, 40); k++) {
      SF.SK.use(ch, mage ? 'magery' : w.skill, hc, true, ctx);
      if (!mage) { SF.SK.check(ch, 'tactics', 0, 100, ctx); SF.SK.check(ch, 'anatomy', 0, 100, ctx); if (it && w.hp) wear(SF, it, 25 / w.hp); }
    }
    const armour = SF.EQ.SLOT_IDS.filter((sl: string) => sl !== 'weapon' && ch.equip[sl] && SF.WEARABLE(ch.equip[sl].id));
    for (let k = 0; k < Math.min(taken, 40) && armour.length; k++) wear(SF, ch.equip[armour[Math.floor(this.crng() * armour.length)]], .2);
  }
  /* ---------- what a robbery leaves on the cart road (aftermath.ts, ROAD_AFTERMATH) ---------- */
  aftermathOf(realmId: string): Aftermath {
    let a = this.aftermaths.get(realmId); if (a) return a;
    a = new Aftermath(realmId, {
      wall: () => this.wall(), stand: (x, y) => COL.canStand(this.worldOf(realmId), x, y),
      raid: () => this.raids.get(realmId)?.raid || null, way: () => this.raids.get(realmId)?.data.path || [],
      watchers: () => { const out: SceneWatcher[] = []; for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) out.push(this.sceneWatcher(v)); return out; },
    });
    this.aftermaths.set(realmId, a); return a;
  }
  private sceneWatcher(v: Actor): SceneWatcher { return { key: v.known, x: v.s.x, y: v.s.y, send: p => this.sink(v, 'combat', p) }; }
  /* only on the open road: not at his market, nor on guarded ground, where the town clears up */
  private roadScene(realmId: string, x: number, y: number, what: 'cart' | 'body') {
    if (!this.aftermathOn) return; const m = this.merchantOf(realmId), pop = this.populations.get(realmId); if (!m || m.st.phase !== 'travel' || (pop && pop.prot(x, y))) return;
    this.aftermathOf(realmId).incident(x, y, what, m.heading);
  }
  /* the realm's raids (made once its creatures and the merchant are there and the merchant has a raiding camp) */
  raidsOf(realmId: string): Raids | null {
    const have = this.raids.get(realmId); if (have) return have;
    const m = this.merchantOf(realmId), pop = this.populations.get(realmId), o = this.creatureOpts;
    if (!m || !m.data.raid || !pop || !o || !this.SF || !pop.camps.has(m.data.raid.camp)) return null;
    const R = new Raids(realmId, m.data.raid, o.sim, {
      now: () => this.now, pop: () => this.populations.get(realmId) || null, merchant: () => this.merchantOf(realmId),
      near: (x, y, r) => { let n = false; this.near(realmId, x, y, r, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      los: (ax, ay, bx, by) => { const p = this.populations.get(realmId); return !p || p.los(ax, ay, bx, by); },
      say: (c, text) => this.event(realmId, c.s.x, c.s.y, { k: 'guard', t: c.nid, say: text }),
      pileAt: id => { const p = this.remainsById(realmId, id); return p ? { x: p.s.x, y: p.s.y, n: p.cont.items.length } : null; },
      bodyOf: (npcId, x, y, r) => { for (const b of this.remains.values()) if (b.realmId === realmId && b.owner === npcId && b.cont.items.length && Math.hypot(b.s.x - x, b.s.y - y) < r) return b.id; return null; },
      take: (c, id, share) => this.raiderTakes(c, id, share),
      drop: (x, y, items, who) => this.raidDrop(realmId, x, y, items, who),
      fightRow: fr => this.fightRow(fr),
      blowRules: () => this.host.blowRules ? this.host.blowRules() : null,
      struck: (fr, dmg, by) => { const mm = this.merchantOf(realmId); const R2 = this.raids.get(realmId); if (mm) mm.hurt(fr, dmg, by ? { nid: by.nid, name: by.d.n, creature: true, raider: true, raiders: R2 && R2.raid ? R2.raid.members.length : 1, id: by.id } : null); },
      validItem: it => !!it && typeof it === 'object' && typeof it.id === 'string' && !!this.SF.ITEMS[it.id] && Number.isSafeInteger(it.qty) && it.qty > 0 && typeof it.sid === 'string',
      event: (x, y, payload) => this.event(realmId, x, y, payload),
    }, o.sim.stream((o.seed ?? 2026) + 29, 'raids:' + realmId));
    this.raids.set(realmId, R); return R;
  }
  /* MP-04-02 — the realm's townsfolk (server/src/world/townsfolk.ts), made with the realm and standing where the clock says. They
     are seen from the view radius and its leave margin: beyond that nobody sees them jump to where their day takes them. */
  placeFolk(realmId: string) {
    if (!this.folkData || !this.terrain || !this.creatureOpts || this.folk.has(realmId)) return;
    const clock = this.creatureOpts.clock, R2 = (this.viewRadius + FOLK.seenPad) ** 2, walk = (this.SF ? this.SF.WALK : 4.1) * FOLK.pace;
    const t = new Townsfolk(realmId, this.terrain.world, this.folkData, this.creatureOpts.sim, {
      now: () => this.now, hour: () => clock.hour(), hourSeconds: () => clock.dayMinutes * 60 / 24, day: () => clock.day ? clock.day() : Math.floor(this.now / (clock.dayMinutes * 60)), world: r => this.worldOf(r), nextNid: () => this.nextNid++, place: f => this.place(f),
      seen: (r, x, y) => { for (const a of this.actors.values()) if (a.realmId === r && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= R2) return true; return false; },
      door: (r, i, open, f) => this.folkDoor(r, i, open, f), round: r => this.roundOf(r),
      told: (f, say, swing) => { const m: Record<string, unknown> = say ? { nid: f.nid, act: f.act, doing: f.doing, say } : { nid: f.nid, act: f.act, doing: f.doing }; if (f.seated) m.sit = 1; if (swing) m.swing = 1; if (f.d.prof === 'carter') m.cart = f.carry;   /* MP-04-02f */ if (f.d.prof === 'trader') { const mm = this.folk.get(f.realmId)?.merchant; if (mm && mm.st.dest) m.dest = mm.st.dest; }   /* MP-04-01b */ for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); },   // MP-04-02c: sit, on an inn chair
      /* MP-04-02b (game.js lifeDanger): the nearest live creature, not a pet, that would fight a citizen, within r and in sight */
      danger: (r, x, y, rad) => {
        const pop = this.populations.get(r); if (!pop) return null; let best: Creature | null = null, bd = rad;
        this.near(r, x, y, rad, b => { if (b.kind !== 'creature') return; const c = b as Creature; if (c.dead || c.pet || !pop.enemyOf(c.d, 'citizens')) return; const d = Math.hypot(c.s.x - x, c.s.y - y); if (d < bd && pop.los(x, y, c.s.x, c.s.y)) { bd = d; best = c; } });
        const c = best as Creature | null; return c ? { nid: c.nid, x: c.s.x, y: c.s.y } : null;
      },
      hears: (r, x, y, rad) => { let n = false; this.near(r, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      stroke: (r, x, y, skill, rad) => this.folkStroke(r, x, y, skill, rad),
      near: (r, x, y, rad, fn) => this.near(r, x, y, rad, fn as (b: Body) => void),   // 2026-12-14: crowd steering (townsfolk.ts crowdDir)
      piles: () => { const m = this.marketOf(realmId); return m ? m.stores.mynoc as any : null; },   // MP-04-01: Mynoc's piles are the market's stores
      sold: (town, item, q) => { const m = this.marketOf(realmId); if (m) m.store(town, item, q); },
      /* MP-04-01b: the travelling merchant (server/src/world/merchant.ts) unloads onto the town's shelves, at the build's prices */
      ...(this.eco && this.SF ? { deliver: (town: string, cargo: { id: string; qty: number }[]) => { const m = this.marketOf(realmId); return m ? m.deliver(this.shopPosts(), town, cargo) : 0; },
        prices: () => this.eco!.prices, validItem: (id: string) => !!this.SF.ITEMS[id], rng: this.creatureOpts.sim.stream((this.creatureOpts.seed ?? 2026) + 23, 'merchant:' + realmId), fight: this.merchantFightHost(realmId) } : {}),
      ...(this.SF ? { adv: this.advHost(realmId), road: this.roadHost(realmId) } : {}) }, walk);   // MP-04-04d: the wandering adventurers; Living World part 2: bards, criers, encounters
    if (t.roadlife) t.roadlife.advert = (town, k, now) => HERALD.callFor(this.heraldOf(realmId), town, k, now);   // SBX-7: a paid advert in place of a crier's flavour call
    if (t.roadlife && this.rescueOn) t.roadlife.rescue = new Rescue(realmId, this.rescueHost());   // ROAD_RESCUE
    this.folk.set(realmId, t); this.stats.townsfolk = [...this.folk.values()].reduce((n, x) => n + x.list.length, 0);
  }
  /* MP-04-02h: the realm's keepers who keep a routine of their own (Brega's forge, the veteran's drill, the fiddler's sets), made
     once the realm has its keepers and townsfolk. Seen as the townsfolk are; what they do goes out as folk { nid, act, doing, say?,
     swing? } to those who see them; a customer within the counter's reach holds Brega's round */
  placeKeeperRoutines(realmId: string) {
    const list = this.folkData?.keepers; if (!list || !list.length || !this.eco || !this.terrain || !this.creatureOpts || this.keeperRoutines.has(realmId)) return;
    const clock = this.creatureOpts.clock, R2 = (this.viewRadius + FOLK.seenPad) ** 2, walk = (this.SF ? this.SF.WALK : 4.1) * FOLK.pace, reach = this.eco.reach + .5;
    const mine = [...this.keepers.values()].filter(k => k.realmId === realmId);
    const r = new KeeperRoutines(realmId, this.terrain.world, mine, list, this.folkData!.lines, {
      now: () => this.now, hour: () => clock.hour(), world: rr => this.worldOf(rr), place: k => this.place(k),
      seen: (rr, x, y) => { for (const a of this.actors.values()) if (a.realmId === rr && (a.s.x - x) ** 2 + (a.s.y - y) ** 2 <= R2) return true; return false; },
      hears: (rr, x, y, rad) => { let n = false; this.near(rr, x, y, rad, b => { if (b.kind === 'player' && !(b as Actor).ghost) n = true; }); return n; },
      customer: k => { let n = false; this.near(k.realmId, k.s.x, k.s.y, reach, b => { if (b.kind === 'player' && !(b as Actor).ghost && Math.hypot(b.s.x - k.s.x, b.s.y - k.s.y) <= reach) n = true; }); return n; },
      audience: (rr, x, y, rad) => { let n = 0; this.near(rr, x, y, rad, b => { if (b.kind === 'folk' && (b as Folk).doing === 'social' && Math.hypot(b.s.x - x, b.s.y - y) <= rad) n++; }); return n; },
      told: (k, act, say, swing) => { const m: Record<string, unknown> = { nid: k.nid, act, doing: act }; if (say) m.say = say; if (swing) m.swing = 1; for (const v of this.actors.values()) if (v.viewing && v.realmId === k.realmId && v.known.has(k)) this.sink(v, 'folk', m); },
    }, walk);
    if (r.list.length) this.keeperRoutines.set(realmId, r);
  }
  /* MP-04-02d (townlife.js lifeGather): a townsperson's stroke at work takes one from the nearest stocked rock face or tree of the
     realm within r, the same nodes the players work (a fresh one rolls its specialty on its own stream, so the players' dice do not
     move); the one that runs dry is told to everyone in view, as for a character's stroke. False: nothing stocked within reach. */
  private folkRng: (() => number) | null = null;
  private folkStroke(realmId: string, x: number, y: number, skill: 'mining' | 'lumberjacking', rad: number): boolean {
    const nodes = this.nodesOf(realmId); if (!nodes || !this.terrain) return false;
    const w = this.terrain.world, tileAt = (tx: number, ty: number) => COL.tileAt(w, tx, ty);
    let best: Spot | null = null, bd = Infinity;
    for (let ty = Math.floor(y - rad); ty <= Math.floor(y + rad); ty++) for (let tx = Math.floor(x - rad); tx <= Math.floor(x + rad); tx++) {
      const d = Math.hypot(tx + .5 - x, ty + .5 - y); if (d > rad || d >= bd) continue;
      const s = spotAt(this.res!, tileAt, tx, ty, false); if (!s || s.skill !== skill) continue;
      const o = nodes.peek(tx, ty); if (o && o.n <= 0 && this.now <= o.t) continue;   // exhausted until its refill
      best = s; bd = d;
    }
    if (!best) return false;
    if (!this.folkRng) this.folkRng = this.creatureOpts ? this.creatureOpts.sim.stream((this.creatureOpts.seed ?? 2026) + 17, 'folk-nodes') : () => .5;
    const st = nodes.stock(best, this.now, this.folkRng); if (st.n <= 0) return false;
    st.n--; if (st.n <= 0) { st.t = this.now + nodes.refillNow(best, this.now); this.event(realmId, best.x + .5, best.y + .5, { k: 'node', x: best.x, y: best.y, empty: true }); }
    return true;
  }
  /* a townsperson opens a shut door in its way, or closes one it opened behind it (game.js navStep / navCloseDoors): the same
     debounce as a character's door and never shut on anyone standing in it; everyone in the realm hears it, as for a character */
  private folkDoor(realmId: string, i: number, open: boolean, f: Folk | Guard): boolean {   // MP-04-03c: a shift guard's too
    const w = this.worldOf(realmId), d = w.doors[i]; if (!d) return false;
    if (COL.doorOpen(w, i) === open) return true;
    const key = realmId + '#' + i; if (this.now < (this.doorCd.get(key) ?? -1)) return false;
    if (!open) {
      const [mx, my] = COL.doorMid(d); let blocked = false;
      this.near(realmId, mx, my, 2, b => { if (b !== f && b.kind !== 'remains' && !(b.kind === 'creature' && b.dead) && COL.inDoor(d, b.s.x, b.s.y, .3)) blocked = true; });
      if (blocked) return false;
    }
    COL.setDoor(w, i, open); this.doorCd.set(key, this.now + DOOR_CD); this.stats.doors++;
    for (const v of this.actors.values()) if (v.viewing && v.realmId === realmId) this.sink(v, 'door', { i, open, by: f.nid });
    return true;
  }
  placeKeepers(realmId: string) {
    if (!this.eco || this.keeperRealms.has(realmId)) return; this.keeperRealms.add(realmId);
    for (const post of this.eco.posts) {
      const k: Keeper = { kind: 'npc', nid: this.nextNid++, realmId, s: { x: post.x, y: post.y, sect: 0 }, speed: 0, changed: false, cell: -1, slot: -1, post };
      this.keepers.set(k.nid, k); this.place(k);
    }
  }
  /* what the character sees at a keeper's counter: a shop's stock and what it would pay for each backpack item, or the bank */
  counterView(a: Actor, k: Keeper) {
    const SF = this.SF, base = { nid: k.nid, kind: k.post.kind, role: k.post.role, name: k.post.name };
    if (k.post.kind === 'bank') return Object.assign(base, { bank: a.ch.bank.items.map((it: any) => shownItem(SF, it, a.characterId)), gold: SF.count(a.ch.bank, 'gold') }, this.heraldView(a, k));
    const lessons = lessonsFor(SF, k.post, a.ch), teach = lessons.length ? { lessons } : {};   // Server Trainers v1
    const work = this.quests && questsAt(this.quests, k.post).length ? { quests: questsOf(a.ch) } : {};   // MP-05-10: a giver's counter carries the character's quests
    const stable = k.post.role === 'stable' && this.petsOn && a.pets ? { stable: this.stableView(a) } : {};   // UOR-5a: a stablemaster's counter carries the stable
    if (k.post.kind === 'trainer' || k.post.kind === 'quest') return Object.assign(base, teach, { gold: SF.count(a.ch.pack, 'gold') }, work, stable);   // MP-05-10b: a 'quest' post gives work only
    const mk = this.marketOf(k.realmId);   // MP-04-01: today's shelf and prices, and what this keeper pays for each good it sells
    const tx = this.bannerTax(k.realmId, k.post.town);   // BW-07: a held town's tax on what the shop sells (the page adds it to the prices)
    const orders = this.orderView(a, k.post), wo = orders ? { orders } : {};   // SBX-3: a crafting keeper's work orders
    return Object.assign(base, { stock: stockOf(SF, this.eco!, k.post, mk), offers: offersFor(SF, this.eco!, a.ch, mk ? id => mk.sellMul(k.post, id) : undefined, k.post, mk ? id => mk.townMul(k.post, id) : undefined, mk ? id => mk.cargoEach(k.post, id) : undefined), gold: SF.count(a.ch.pack, 'gold'), purse: this.pursesOf(k.realmId)!.gold(k.post.key) }, tx ? { tax: tx.pct } : {}, teach, work, wo);   // D-03: what the keeper can pay
  }
  /* counter(): one counter command — open, buy, sell, deposit, depositgold, depositworn, withdraw, train — at the keeper 'at'.
     The live situation is checked every time (game.js atCounter): alive, the keeper exists in this realm, within reach, and
     the right kind of counter. Returns a refusal reason or null; on success the inventory is saved and the counter redrawn. */
  counter(characterId: string, cmd: CounterCmd): string | null {
    const a = this.actors.get(characterId); if (!this.ledger || cmd.op === 'open' || !a || !a.ch) return this.counterOp(characterId, cmd);
    /* MP-02-04: one journal row per counter transaction, written with the character's items. A purchase or a lesson is a sink,
       a sale a source (paid from the shop's purse: owner decision D-03); the bank moves gold within the character */
    const SF = this.SF, seq = this.invSeq, g0 = goldOf(SF, a.ch), p0 = SF.count(a.ch.pack, 'gold'), sold = cmd.op === 'sell' && cmd.item ? findSid(a.ch.pack.items, cmd.item) : null;
    const soldDef = sold ? sold.id : null, soldQ0 = sold ? sold.qty : 0, k = this.keeperAt(a.realmId, cmd.at);
    const cashed = cmd.op === 'cash' && cmd.item ? findSid(a.ch.pack.items, cmd.item) || findSid(a.ch.bank.items, cmd.item) : null, noteVal = cashed ? SF.noteValue(cashed) : 0;   // UOR-1a
    const bank0 = this.bankBefore(a.ch, cmd);   // QA v0.311 P2: what a bank move takes, read before it happens
    const why = this.counterOp(characterId, cmd);
    if (!why && this.invSeq !== seq) {
      const d = goldOf(SF, a.ch) - g0, dp = SF.count(a.ch.pack, 'gold') - p0;
      let category: Category | null = cmd.op === 'buy' ? (k && isDeedBuy(k.post, cmd.itemDef) ? 'housing' : 'shop_buy') : cmd.op === 'sell' ? 'shop_sell' : cmd.op === 'train' ? 'training' : cmd.op === 'repair' ? 'repair' : cmd.op === 'quest' ? 'quest'
        : cmd.op === 'note' ? 'note_write' : cmd.op === 'cash' ? 'note_cash' : cmd.op === 'charter' ? 'guild_found' : cmd.op === 'herald' ? 'herald' : cmd.op === 'escort' && cmd.act === 'claim' ? 'escort' : cmd.op === 'stable' || cmd.op === 'claim' || cmd.op === 'beast' || cmd.op === 'petdeed' || cmd.op === 'petclaim' ? 'stable' : cmd.op === 'order' ? 'work_order' : null;   // UOR-5a/5b: stable fees and pack animals   // UOR-1d: an escort's fee is a source   // MP-08c: founding a guild is a sink; MP-05-10: a quest's purse is a source; UOR-1a: writing a bank note takes its gold out of the supply, cashing puts it back; MP-08h-02: a house deed from an architect is a sink
      if (k && (k.post.kind as string) === 'ship' && category) category = cmd.op === 'buy' ? 'ship_buy' : 'ship_sell';   // UOR-6: a deed bought from the shipwright (a sink), one sold back (a source)
      const items: ItemMove[] = cmd.op === 'buy' ? [{ def: String(cmd.itemDef), qty: cmd.qty ?? 1, to: characterId }]
        : cmd.op === 'sell' && soldDef ? [{ sid: cmd.item, def: soldDef, qty: a.ch.pack.items.includes(sold) ? soldQ0 - sold.qty : soldQ0, from: characterId }]   // QA #492: what was sold (a short purse buys part of a stack: economy.ts sell), not what was asked
        : bank0 ? this.bankMoved(a.ch, bank0) : cmd.op === 'quest' ? this.questMoves : (cmd.op === 'petdeed' || cmd.op === 'petclaim') && this.deedMoves ? this.deedMoves
        : cmd.op === 'repair' && cmd.item ? [] : cmd.op === 'order' ? this.orderMoves : cmd.op === 'note' ? [{ def: 'bank_note', qty: 1, to: characterId }] : cmd.op === 'cash' && cashed ? [{ sid: cmd.item, def: 'bank_note', qty: 1, from: characterId }] : [];
      this.ledger.character(characterId, { realm: a.realmId, op: 'counter.' + cmd.op, category: category && d ? category : null, gold: category ? d : 0, moves: { [characterId]: d }, items,
        detail: Object.assign({ keeper: k ? k.post.key : null }, cmd.op === 'charter' ? { guild: this.lastCharter } : {}, dp !== d ? { pack: dp, bank: d - dp } : {}, cmd.op === 'train' && cmd.skill ? { skill: cmd.skill } : {}, cmd.op === 'quest' ? { quest: cmd.quest, act: cmd.act } : {}, cmd.op === 'depositworn' && cmd.slot ? { slot: cmd.slot } : {}, cmd.op === 'repair' ? { item: cmd.item } : {}, cmd.op === 'note' || cmd.op === 'cash' ? { note: cmd.op === 'note' ? -d : noteVal } : {}, (cmd.op === 'stable' || cmd.op === 'claim' || cmd.op === 'beast' || cmd.op === 'petdeed' || cmd.op === 'petclaim') && this.stableNote ? this.stableNote : {}) });
    }
    return why;
  }
  /* QA v0.311 P2: a bank move's journal items are read from the stacks as they were BEFORE the move and as they are after it, never
     from the command alone: a part withdrawn leaves a smaller remainder behind its id, and a stack merged away retires its id. One
     item per source stack that moved: sid = the source's id, qty = the units that actually moved, into = the id of the stack they
     are in now (the same id for a whole stack that moved, the stack it merged into, or a part's new id). deposit / withdraw /
     depositgold / depositworn; anything else is not a bank move (null). */
  private bankBefore(ch: any, cmd: CounterCmd): { from: 'pack' | 'bank' | 'worn'; to: 'pack' | 'bank'; src: { it: any; sid: string; def: string; qty: number }[]; dest: Map<any, number> } | null {
    if (!ch) return null;
    const one = (it: any) => it ? [{ it, sid: String(it.sid), def: String(it.id), qty: it.qty | 0 }] : [];
    let from: 'pack' | 'bank' | 'worn', to: 'pack' | 'bank', src: { it: any; sid: string; def: string; qty: number }[];
    if (cmd.op === 'deposit') { from = 'pack'; to = 'bank'; src = one(cmd.item ? findSid(ch.pack.items, cmd.item) : null); }
    else if (cmd.op === 'withdraw') { from = 'bank'; to = 'pack'; src = one(cmd.item ? findSid(ch.bank.items, cmd.item) : null); }
    else if (cmd.op === 'depositgold') { from = 'pack'; to = 'bank'; src = ch.pack.items.filter((i: any) => i.id === 'gold').flatMap(one); }
    else if (cmd.op === 'depositworn') { from = 'worn'; to = 'bank'; src = one(cmd.slot && Object.hasOwn(ch.equip, cmd.slot) ? ch.equip[cmd.slot] : null); }
    else return null;
    const defs = new Set(src.map(x => x.def)), dest = new Map<any, number>();
    for (const it of ch[to].items) if (defs.has(it.id)) dest.set(it, it.qty);
    return { from, to, src, dest };
  }
  private bankMoved(ch: any, b: NonNullable<ReturnType<World['bankBefore']>>): ItemMove[] {
    const out: ItemMove[] = [], claimed = new Map<any, number>();
    const still = (it: any) => b.from === 'worn' ? Object.values(ch.equip).includes(it) : ch[b.from].items.includes(it);
    for (const s of b.src) {
      const n = still(s.it) ? s.qty - s.it.qty : s.qty; if (!(n > 0)) continue;
      // where the units are now: the same object moved whole, else a stack of the def that grew (or is new) by at least n units
      // not yet claimed by another source (two pack gold stacks may merge into one bank stack)
      const grew = (o: any) => o.qty - (b.dest.get(o) ?? 0) - (claimed.get(o) ?? 0);
      const into: any = ch[b.to].items.includes(s.it) ? s.it : ch[b.to].items.find((o: any) => o.id === s.def && grew(o) >= n) || null;
      if (into) claimed.set(into, (claimed.get(into) ?? 0) + n);
      const m: ItemMove = { sid: s.sid, def: s.def, qty: n, from: b.from, to: b.to }; if (into && typeof into.sid === 'string') m.into = into.sid;
      out.push(m);
    }
    return out;
  }
  /* PL-09-01: a 'talk' post says only words (the page has them); the king's carries which audience this is, 0 when the court has risen */
  private talkView(a: Actor, k: Keeper) {
    const o = { nid: k.nid, kind: k.post.kind, role: k.post.role, name: k.post.name }; if (k.post.role !== 'king') return o;
    const h = this.clockInfo()?.hour ?? 12; if (h < COURT.OPEN || h >= COURT.CLOSE) return Object.assign(o, { aud: 0 });
    const r = audience(a.ch); if (r.moved) a.dirty = true;
    return Object.assign(o, { aud: r.n });
  }
  /* PL-09-01: where the quest givers stand, for the welcome (their actors reach a page only in view) */
  givers() { const B = this.quests; return B && this.eco ? this.eco.posts.filter(p => questsAt(B, p).length).map(p => ({ role: p.role, name: p.name, town: p.town, x: p.x, y: p.y })) : []; }
  private counterOp(characterId: string, cmd: CounterCmd): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch || !this.eco) return 'Counters are not available.';
    if (a.ghost) return 'The keeper cannot see you.';
    const k = this.keeperAt(a.realmId, cmd.at); if (!k) return 'There is no one at that counter.';
    const shut = k.post.role === 'trader' && !this.keepers.has(k.nid) ? this.folk.get(a.realmId)?.merchant?.stallShut() : null; if (shut) return shut;   // MP-04-01d: the merchant trades only at a market, alive
    if (Math.hypot(k.s.x - a.s.x, k.s.y - a.s.y) > this.eco.reach + .5) return 'You are no longer at the counter.';
    const SF = this.SF, ch = a.ch, post = k.post;
    if (post.kind === 'boat') return 'Speak to the captain to sail.';   // UOR-1e: a captain keeps no counter (voyage)
    if (post.kind === 'vendor') return 'Deal with a hired vendor through its own window.';   // UOR-4a: vendor { op }, never a counter
    if (cmd.op === 'quest') return this.questCounter(a, k, cmd);   // MP-05-10
    if ((post.kind as string) === 'ship') return this.shipwrightCounter(a, k, cmd);   // UOR-6: Bram Keelson's deeds
    if (cmd.op === 'charter') return this.guildCharter(a, k, cmd);   // MP-08c: founding a guild at a bank
    if (cmd.op === 'herald') return this.heraldCounter(a, k, cmd);   // SBX-7: an advert for the town's crier, arranged at a bank
    if (cmd.op === 'escort') return this.escortCounter(a, k, cmd);   // UOR-1d: a traveller's request at a bank
    if ((post.kind === 'shop' || post.kind === 'trainer') && this.notoOf(a) === 'murderer') return LAWC.LINES.vendor;   // the PvP law: shopkeepers and trainers will not deal with a murderer (src/law.js lawRefuses); the bank still serves
    if (cmd.op === 'order') return this.orderCounter(a, k, cmd);   // SBX-3: crafting work orders (after the murderer check: a keeper gives a red no work)
    if (cmd.op === 'stable' || cmd.op === 'claim' || cmd.op === 'beast' || cmd.op === 'petdeed' || cmd.op === 'petclaim') return this.stableCounter(a, k, cmd);   // UOR-5a; pet deeds (owner 12-19)
    const bankOnly = ['deposit', 'depositgold', 'depositworn', 'withdraw', 'note', 'cash'], shopOnly = ['buy', 'sell'];
    if (bankOnly.includes(cmd.op) && post.kind !== 'bank') return 'This keeper keeps no bank.';
    if (shopOnly.includes(cmd.op) && post.kind !== 'shop') return 'This keeper does not trade.';
    let r: Result, look = false; const pack = (sid?: string) => sid ? findSid(ch.pack.items, sid) : null;
    const taxNow = cmd.op === 'buy' && post.kind === 'shop' && !isDeedBuy(post, cmd.itemDef) ? this.bannerTax(k.realmId, post.town) : null;   // BW-07
    switch (cmd.op) {
      case 'open': this.questHappened(a, { type: 'talk', npc: k.post.name }); if (post.kind === 'talk') { this.sink(a, 'counter', this.talkView(a, k)); return null; } this.sink(a, 'counter', this.counterView(a, k)); return null;   // Stage 5: The King's Peace sends you to speak to someone
      case 'buy': r = isDeedBuy(post, cmd.itemDef) ? buyDeed(SF, ch, post, cmd.itemDef!, cmd.qty ?? 1)   // MP-08h-02: an architect's deed, at the plan's price, a sink
        : buy(SF, this.eco, ch, post, cmd.itemDef || '', cmd.qty ?? 1, post.kind === 'shop' ? this.pursesOf(k.realmId)!.of(post.key) : undefined, post.kind === 'shop' ? this.marketOf(k.realmId) : null, taxNow ? { pct: taxNow.pct, canFund: g => this.bannerOf(k.realmId).treasury[taxNow.side] >= g } : undefined);   // MP-04-01: off the shelf; BW-07: a held town's tax
        if (r.ok && r.tax && taxNow) { const BB = this.bannerOf(k.realmId); BB.taxPaid(taxNow.side, r.tax); if (this.ledger) this.ledger.ground(k.realmId, { op: 'banner.tax', detail: { town: post.town, side: taxNow.side, keeper: post.key, by: characterId, marks: r.tax, treasury: BB.treasury[taxNow.side] } }); }
        break;
      case 'sell': { const it = pack(cmd.item); r = it ? sell(SF, this.eco, ch, post, it, cmd.qty, post.kind === 'shop' ? this.pursesOf(k.realmId)!.of(post.key) : undefined, post.kind === 'shop' ? this.marketOf(k.realmId) : null) : { ok: false, reason: 'That item is not in your backpack.' }; break; }   // D-03: paid from the shop's purse; MP-04-01: onto the shelf
      case 'deposit': { const it = pack(cmd.item); r = it ? deposit(SF, ch, it) : { ok: false, reason: 'That item is not in your backpack.' }; break; }
      case 'depositgold': r = depositGold(SF, ch); break;
      case 'depositworn': r = depositWorn(SF, ch, cmd.slot || ''); look = r.ok; break;
      case 'withdraw': { const it = cmd.item ? findSid(ch.bank.items, cmd.item) : null; r = withdraw(SF, ch, it, cmd.qty); break; }
      case 'note': r = writeNote(SF, ch, cmd.qty ?? 0); break;   // UOR-1a: qty is the note's value
      case 'cash': { const it = cmd.item ? findSid(ch.pack.items, cmd.item) || findSid(ch.bank.items, cmd.item) : null; r = it ? cashNote(SF, ch, it) : { ok: false, reason: 'That note is not with you.' }; break; }
      case 'train': r = train(SF, ch, post, cmd.skill || '', cmd.upTo); break;   // Server Trainers v1
      case 'repair': r = repairAt(SF, ch, post, this.craftItemOf(ch, cmd.item), this.rng, post.kind === 'shop' ? this.pursesOf(k.realmId)!.of(post.key) : undefined); look = r.ok; break;   // gold sinks: a paid repair at a crafting keeper (SF.NPC_REPAIR)
      default: return 'Unknown counter command.';
    }
    if (!r.ok) return r.reason;
    this.questHappened(a, { type: 'trade', op: cmd.op === 'depositgold' || cmd.op === 'depositworn' ? 'deposit' : cmd.op as 'buy' | 'sell' | 'deposit' | 'withdraw' | 'train' | 'note' | 'cash', skill: r.skill });   // Stage 4 (game.js ACT buy/sell/dep/wd/train): the starter lessons count what the counter did
    if (r.skill) { a.dirty = true; this.sink(a, 'gain', { skill: r.skill, value: r.to, lesson: { from: r.from, price: -(r.gold || 0), full: r.full, keeper: post.name } }); }
    this.inventoryChanged(a, true, look);
    this.sink(a, 'counter', r.note ? Object.assign(this.counterView(a, k), { say: r.note }) : this.counterView(a, k));   // D-03: 'That is all I can pay for today.'
    this.onTrade({ characterId, op: cmd.op, keeper: post.key, itemDef: cmd.itemDef || r.skill, qty: cmd.qty ?? (r.skill ? (r.to! - r.from!) : undefined), gold: r.gold });
    return null;
  }
  /* ---------- SBX-3: crafting work orders (docs/design/WORK_ORDERS.md; the rules are src/workorders.js SF.WORK) ----------
     A shop keeper who works a craft offers the hour's order (SF.WORK.offer: the character, the craft, its skill and the hour, so the
     page shows exactly what the server gives). counter { op: 'order', act: 'take' } puts it in the backpack as a work_order item
     (once an hour per craft and character: ch.wo { craft: the hour taken }, saved with the order item in the character's one write
     (game.characters.work_orders, QA-013), so a restart within the hour does not offer the hour's order again);
     act 'fill' with the order's item id hands in what fits from the backpack and, once complete, pays it from the keeper's purse
     (D-03: a short purse keeps the order waiting) with one reward item. Confirmed after commit; the pay is journaled 'work_order'. */
  private orderMoves: ItemMove[] = [];
  private woTaken(a: Actor, c: string): number | undefined { const t = a.ch && a.ch.wo; return t && Object.prototype.hasOwnProperty.call(t, c) ? t[c] : undefined; }   // the hour (SF.WORK.slot) this craft's order was last taken
  private orderView(a: Actor, post: Post) {
    const W = this.SF.WORK, c = W && post.kind === 'shop' ? W.craftOf(post.role) : null; if (!c || !a.ch) return null;
    const now = this.wallNow(), o = W.offer(a.characterId, c, this.SF.sv(a.ch, W.CRAFTS[c].skill), now);
    return { craft: c, offer: o, why: W.takeRefusal(o, this.woTaken(a, c), now) };
  }
  private orderCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    this.orderMoves = [];
    const SF = this.SF, W = SF.WORK, post = k.post, c = W && post.kind === 'shop' ? W.craftOf(post.role) : null;
    if (!c) return 'This keeper has no work to give.';
    const ch = a.ch, now = this.wallNow(); let line: string, gold = 0;
    if (cmd.act === 'take') {
      const o = W.offer(a.characterId, c, SF.sv(ch, W.CRAFTS[c].skill), now), why = W.takeRefusal(o, this.woTaken(a, c), now); if (why) return why;
      const r = W.take(ch.pack, o, SF.EQ.capFor(ch)); if (!r.ok) return r.reason;
      (ch.wo || (ch.wo = {}))[c] = o.slot; this.orderMoves = [{ def: 'work_order', qty: 1, to: a.characterId }]; line = W.LINES.take;
    } else if (cmd.act === 'fill') {
      const it = cmd.item ? findSid(ch.pack.items, cmd.item) : null; if (!it) return 'That order is not in your backpack.';
      const purse = this.pursesOf(k.realmId)!.of(post.key);
      const r = W.handIn(ch.pack, it, c, Math.floor(purse.g), this.rng, SF.EQ.capFor(ch)); if (!r.ok) return r.reason;
      this.orderMoves = r.handed.map((h: any) => ({ sid: h.sid, def: h.id, qty: 1, from: a.characterId } as ItemMove));
      if (r.paid) {
        purse.g = Math.max(0, purse.g - r.gold); gold = r.gold;   // D-03: the pay comes out of what the keeper holds; nothing is made here
        this.orderMoves.push({ sid: cmd.item, def: 'work_order', qty: 1, from: a.characterId }, { def: r.reward.id, qty: r.reward.qty, to: a.characterId });
        line = `${W.LINES.paid} (${r.gold} gold and ${W.rewardName(r.reward)})`;
      } else line = r.short ? W.LINES.short : W.LINES.part;
    } else return 'Unknown order command.';
    this.inventoryChanged(a, true);
    this.sink(a, 'counter', Object.assign(this.counterView(a, k), { say: line }));
    this.onTrade({ characterId: a.characterId, op: 'order.' + cmd.act, keeper: post.key, itemDef: 'work_order', gold: gold || undefined });
    return null;
  }
  /* ---------- UOR-5a: stables (docs/design/STABLES.md; the rules are src/skills.js SK.STABLE, the offline src/stables.js) ----------
     At a stablemaster (a keeper whose role is 'stable') a character leaves a pet of its own (counter { op: 'stable', pet: nid }:
     within SK.STABLE.reach of the character, not a summon, a free stable slot by SK.stableMaxOf, SK.STABLE.fee gold from the bank
     then the backpack) or takes one back at any stable (counter { op: 'claim', row }: a free follower slot, SK.stableDue gold for
     the days past its paid week; it comes out fed, following, beside the character). The fee, the pet leaving or entering the world
     and the pet rows are one write (the pet rows go with the items: gateway progressOf), journaled 'stable' (a sink). */
  private stableView(a: Actor) {
    const SF = this.SF, S = SF.SK.STABLE, sp = this.creatureOpts!.data.species, now = this.wallNow(), nm = (t: string, hue?: string) => 'your ' + RH.name(hue, (sp[t] && sp[t].n) || t);   // owner 12-19: in its rare coat
    return { max: SF.SK.stableMaxOf(a.ch), fee: S.fee,
      rows: (a.stabled || []).map(r => ({ id: r.id, type: r.type, name: nm(r.type, r.hue), ...(r.hue ? { hue: r.hue } : {}), days: Math.floor(Math.max(0, now - r.st) / S.DAY), due: SF.SK.stableDue(r.st, now) })),
      pets: this.livePets(a).filter(c => !c.summon).map(c => ({ p: c.nid, type: c.type, name: nm(c.type, c.hue), far: c.realmId !== a.realmId || Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > S.reach, loaded: !!(c.pet!.pack && c.pet!.pack.length) })),
      sells: Object.keys(SF.SK.PACK_BEASTS || {}).concat(Object.keys(SF.SK.MOUNTS || {})).filter(t => sp[t]).map(t => { const B = SF.SK.beastForSale(t); return { t, name: B.n, price: B.price, ...(B.wt ? { wt: B.wt } : {}) }; }) };   // UOR-5c: and the riding horse   // UOR-5b: the pack animals for sale
  }
  private stableCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    const SF = this.SF, S = SF.SK.STABLE, L = SF.SK.STABLE_LINES, ch = a.ch; this.stableNote = null;
    if (k.post.role !== 'stable') return 'This keeper keeps no stable.';
    const p = this.populations.get(a.realmId); if (!this.petsOn || !a.pets || !p) return 'Pets are not online on this server.';
    const st = a.stabled || (a.stabled = []), sp = this.creatureOpts!.data.species; let line: string; this.deedMoves = null;
    if (cmd.op === 'stable') {
      const c = typeof cmd.pet === 'number' ? this.petLive.get(cmd.pet) : undefined, mine = !!c && c.pet!.owner === a.characterId && !c.summon;
      const why = SF.SK.stableRefusal({ pet: !!c && c.pet!.owner === a.characterId, summon: !!(c && c.summon), dead: !!c && (c.dead || c.hp <= 0), far: mine && (c!.realmId !== a.realmId || Math.hypot(c!.s.x - a.s.x, c!.s.y - a.s.y) > S.reach),
        loaded: !!(c && c.pet!.pack && c.pet!.pack.length), stabled: st.length, max: SF.SK.stableMaxOf(ch), funds: SF.SK.stableFunds(ch) });
      if (why) return why;
      this.petRows(a); const row = c!.pet!.row;
      if (!SF.SK.stablePay(ch, S.fee).ok) return L.owe(S.fee);
      { const lr = a.pets.find(r => r.id === row); st.push({ id: row, type: c!.type, ...(c!.hue ? { hue: c!.hue } : {}), ...(c!.q !== undefined ? { q: c!.q } : {}), hp: Math.max(1, Math.ceil(c!.hp)), st: this.wallNow(), ...(lr && lr.bd ? { bd: 1 as const } : lr && lr.bond ? { bond: lr.bond } : {}), ...(c!.pet!.gr ? { gr: c!.pet!.gr } : {}) }); }   // SBX-14: the bond goes with it (and SK.PET_GROW, what it has learned)
      a.pets = a.pets.filter(r => r.id !== row); this.petLive.delete(c!.nid); const cp = this.populations.get(c!.realmId); if (cp) cp.banish(c!);
      this.tames.delete(a.characterId); this.stableNote = { pet: row, type: c!.type }; this.stats.petsStabled++;
      line = L.inn(((sp[c!.type] && sp[c!.type].n) || c!.type));
    } else if (cmd.op === 'beast') {   // UOR-5b: a pack animal, tame and following, for its price from the backpack
      const t = String(cmd.itemDef), B = SF.SK.beastForSale(t), pk = isPackBeast(SF, t);   // UOR-5c: or a riding horse (no pack)
      const why = sp[t] ? SF.SK.packBuyRefusal({ type: t, pets: followerSlots(SF, a.pets), gold: SF.count(ch.pack, 'gold') }) : 'I have no such animal.'; if (why) return why;
      SF.removeQty(ch.pack, 'gold', B.price);
      const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
      const row: PetRow = { id: '', type: t, hp: sp[t].hp, order: 'follow', x: -1, y: -1, loyal: SF.SK.LOYALTY.max, fedAgo: 0, ...(pk ? { pack: [] } : {}) };
      const at = petSpot(row, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      const c = p.petAt(t, at.x, at.y, sp[t].hp, { owner: a.characterId, ownerName: a.info.name, row: '', order: 'follow', tgt: 0, ready: 0, loyal: SF.SK.LOYALTY.max, fedAt: this.now, ...(pk ? { pack: row.pack } : {}) });
      if (!c) { SF.addItem(ch.pack, SF.newItem('gold', B.price)); return 'There is no room here for the animal.'; }
      row.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); row.x = rnd2(c.s.x); row.y = rnd2(c.s.y); a.pets.push(row);
      this.stableNote = { pet: row.id, type: t }; this.stats.petsBought++;
      line = pk ? L.sold(B.n) : SF.SK.RIDE_LINES.sold;
    } else if (cmd.op === 'petdeed') {   // owner 12-19: a stabled pet into a deed (its keep paid to the day; the bond stays behind)
      const DL = SF.SK.PET_DEED_LINES, i = st.findIndex(r => r.id === cmd.row); if (i < 0) return DL.none;
      const r = st[i], due = SF.SK.stableDue(r.st, this.wallNow());
      const it = SF.SK.petDeedItem(r, RH.name(r.hue, (sp[r.type] && sp[r.type].n) || r.type));
      { const cap = SF.EQ.capFor(ch); if (ch.pack.items.length >= cap.slots || SF.containerKg(ch.pack) + SF.itemKg(it) > cap.kg + 1e-9) return DL.room; }
      if (!SF.SK.stablePay(ch, due).ok) return L.owe(due);
      SF.addItem(ch.pack, it, SF.EQ.capFor(ch)); st.splice(i, 1);
      this.stableNote = { pet: r.id, type: r.type }; this.deedMoves = [{ def: 'pet_deed', qty: 1, to: a.characterId }];
      line = DL.made(RH.name(r.hue, (sp[r.type] && sp[r.type].n) || r.type));
    } else if (cmd.op === 'petclaim') {   // owner 12-19: the animal out of a deed in the backpack, at any stable
      const DL = SF.SK.PET_DEED_LINES, it = cmd.item ? findSid(ch.pack.items, cmd.item) : null;
      const r = it ? SF.SK.petDeedPet(it, (t: string) => !!sp[t]) : null; if (!r) return it ? DL.bad : 'That deed is not in your backpack.';
      if (SF.SK.slotRefusal(followerSlots(SF, a.pets), r.type)) return L.full;
      const d = sp[r.type], q = SF.SK.qualOk(r.q) && SF.SK.qualEligible(r.type, d) ? r.q as number : undefined, gr = SF.SK.growClean(r.gr, SF.SK.petBase(d, q)) as Grow | null, hue = RH.clean(r.type, r.hue);
      const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
      const row: PetRow = { id: '', type: r.type, hp: Math.min(r.hp, SF.SK.petMaxHp(d, q, gr)), order: 'follow', x: -1, y: -1, loyal: SF.SK.LOYALTY.max, fedAgo: 0, ...(gr ? { gr } : {}), ...(hue ? { hue } : {}), ...(q !== undefined ? { q } : {}) };
      const at = petSpot(row, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      const c = p.petAt(r.type, at.x, at.y, row.hp, { owner: a.characterId, ownerName: a.info.name, row: '', order: 'follow', tgt: 0, ready: 0, loyal: SF.SK.LOYALTY.max, fedAt: this.now, ...this.bondState(row), ...(isPackBeast(SF, r.type) ? { pack: [] } : {}) });
      if (!c) return 'There is no room here for the animal.';
      ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
      row.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); row.x = rnd2(c.s.x); row.y = rnd2(c.s.y); a.pets.push(row);
      this.stableNote = { pet: row.id, type: r.type }; this.deedMoves = [{ sid: cmd.item, def: 'pet_deed', qty: 1, from: a.characterId }]; this.stats.petsClaimed++;
      line = DL.out(r.n);
    } else {
      const i = st.findIndex(r => r.id === cmd.row); if (i < 0) return L.none;
      const r = st[i]; if (SF.SK.slotRefusal(followerSlots(SF, a.pets), r.type)) return L.full;   // SBX-14: control slots
      const due = SF.SK.stableDue(r.st, this.wallNow()); if (!SF.SK.stablePay(ch, due).ok) return L.owe(due);
      const taken = (x: number, y: number) => { for (const o of this.petLive.values()) if (o.realmId === a.realmId && Math.hypot(o.s.x - x, o.s.y - y) < .45) return true; return false; };
      const row: PetRow = { id: r.id, type: r.type, hp: r.hp, order: 'follow', x: -1, y: -1, loyal: SF.SK.LOYALTY.max, fedAgo: 0, ...(r.bd ? { bd: 1 as const } : r.bond ? { bond: r.bond } : {}), ...(r.gr ? { gr: r.gr } : {}), ...(r.hue ? { hue: r.hue } : {}), ...(r.q !== undefined ? { q: r.q } : {}) };
      const at = petSpot(row, a.s.x, a.s.y, (x, y) => p.petStand(x, y), taken);
      const c = p.petAt(r.type, at.x, at.y, r.hp, { owner: a.characterId, ownerName: a.info.name, row: r.id, order: 'follow', tgt: 0, ready: 0, loyal: SF.SK.LOYALTY.max, fedAt: this.now, ...this.bondState(row), ...(isPackBeast(SF, r.type) ? { pack: [] } : {}) }, r.id);
      if (c) { row.id = c.id; c.pet!.row = c.id; this.petLive.set(c.nid, c); row.x = rnd2(c.s.x); row.y = rnd2(c.s.y); }
      st.splice(i, 1); a.pets.push(row);   // one that cannot stand anywhere near stays on the character and comes back next time (petsIn)
      this.stableNote = { pet: row.id, type: r.type }; this.stats.petsClaimed++;
      line = L.out(((sp[r.type] && sp[r.type].n) || r.type));
    }
    if (cmd.op === 'stable' || cmd.op === 'claim') this.questHappened(a, { type: 'stable', op: cmd.op === 'stable' ? 'in' : 'out' });   // Stage 7: A Stall for a Friend
    this.inventoryChanged(a, true);
    this.sink(a, 'counter', Object.assign(this.counterView(a, k), { say: line }));
    this.onTrade({ characterId: a.characterId, op: 'stable.' + cmd.op, keeper: k.post.key, itemDef: this.stableNote!.type });
    return null;
  }
  /* ---------- MP-05-10: the optional quests (server/src/world/quests.ts, docs/server/QUESTS.md) ----------
     Accept, claim and the top-up of practice iron are counter commands at the giver (op 'quest', act 'accept' | 'claim' | 'more'):
     confirmed after commit like a purchase, journaled (a claim's purse is a 'quest' source), and the quest state goes into the
     same write as the items, so a reward is paid once. */
  private questMoves: ItemMove[] = [];
  private questCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    const B = this.quests, d = B && cmd.quest ? B.byId.get(cmd.quest) : undefined;
    this.questMoves = [];
    if (!B || !d || !givesAt(d, k.post)) return 'There is no such work here.';
    const SF = this.SF, ch = a.ch;
    const r: QResult = cmd.act === 'accept' ? questAccept(SF, B, ch, d.id, Date.now() / 1000, season => season === HEARTHWAKE.ID && this.hearthwakeOn()) : cmd.act === 'claim' ? questClaim(SF, B, ch, d.id) : cmd.act === 'more' ? questMore(SF, B, ch, d.id) : { ok: false, reason: 'Unknown quest command.' };
    if (!r.ok) return r.reason;
    this.questMoves = r.given.filter(g => g.id !== 'gold').map(g => ({ def: g.id, qty: g.qty, to: a.characterId } as ItemMove)).concat(r.taken.map(t => ({ def: t.def, qty: t.qty, sid: t.sid, from: a.characterId })));
    this.inventoryChanged(a, true);
    this.sink(a, 'combat', { k: 'quest', ph: cmd.act === 'accept' ? 'accepted' : cmd.act === 'claim' ? 'done' : 'more', id: d.id, msg: r.msg, quests: questsOf(ch) });
    this.sink(a, 'counter', this.counterView(a, k));
    this.onTrade({ characterId: a.characterId, op: 'quest.' + cmd.act, keeper: k.post.key, itemDef: d.id, gold: r.gold || undefined });
    if (cmd.act === 'accept') this.drills.delete(a.characterId);
    return null;
  }
  /* what the server resolved for this character moved a quest step (game.js questEvent). saved: inside a command whose write
     carries the quest state; else (a kill) the character's next progress save does */
  /* Stage 8: the Help page was opened (gateway help { op: 'status' }): Where to Turn */
  helpOpened(characterId: string) { const a = this.actors.get(characterId); if (a && a.kind === 'player') this.questHappened(a, { type: 'help' }); }
  private questHappened(a: Actor, e: QEvent, saved = false) {
    if (e.type === 'kill' && !e.practice && this.contractTaken.size) this.guard('contracts', () => this.contractKill(a, e.mon));   // SBX-4: a taken hunt counts the kill
    if (!this.quests || !a.ch || !a.ch.quests) return;
    const moved: Moved[] = questEvent(this.SF, this.quests, a.ch, e); if (!moved.length) return;
    if (!saved) a.dirty = true;
    for (const m of moved) this.sink(a, 'combat', { k: 'quest', ph: 'step', id: m.id, i: m.i, n: m.n, need: m.need, done: m.done, ready: m.ready, quests: questsOf(a.ch) });
  }
  /* game.js tutTick, once a second: a character on a drill's step and within its reach of the spot gets the drill's creatures (a
     lost one comes back after the drill's wait); a creature whose character left the step, went far, or left the world goes,
     unless it is still fighting that character */
  private practiceLive = new Map<number, { c: Creature; p: Population }>();
  private drillStep() {
    const B = this.quests!, SF = this.SF;
    for (const [nid, { c, p }] of this.practiceLive) {
      const dr = c.practice!, a = this.actors.get(dr.owner), P0 = B.D.practice.find(x => x.key === dr.key);
      if (c.dead || !p.byNid.has(nid)) { this.practiceLive.delete(nid); continue; }
      const keep = !!a && !!a.ch && !!P0 && a.realmId === c.realmId && !a.ghost && drillOn(SF, B, a.ch, P0) && Math.hypot(a.s.x - P0.x, a.s.y - P0.y) <= P0.near * 2.5;
      if (!keep && !(a && c.target === a.nid && !a.ghost && a.realmId === c.realmId)) { p.banish(c); this.practiceLive.delete(nid); this.stats.drillsGone++; }
    }
    for (const a of this.actors.values()) {
      if (!a.ch || a.ghost || !a.ch.quests) continue;
      const p = this.populations.get(a.realmId); if (!p) continue;
      for (const P0 of B.D.practice) {
        if (!drillOn(SF, B, a.ch, P0) || Math.hypot(a.s.x - P0.x, a.s.y - P0.y) > P0.near) continue;
        let mine = 0; for (const v of this.practiceLive.values()) if (v.c.practice!.owner === a.characterId && v.c.practice!.key === P0.key) mine++;
        const key = a.characterId + '|' + P0.key;
        if (mine >= P0.n || this.now < (this.drills.get(key) ?? -1e9)) continue;
        this.drills.set(key, this.now + P0.every);   // the whole drill at once; a lost one comes back after `every` seconds
        for (let i = 0, j = mine; i < 14 && j < P0.n; i++) {   // game.js tutSpawn's places around the spot
          const ang = (i * 2.4) % (Math.PI * 2), r = i ? 1 + (i % 3) : 0, x = P0.x + Math.cos(ang) * r, y = P0.y + Math.sin(ang) * r;
          if (Math.hypot(a.s.x - x, a.s.y - y) < 1.2) continue;
          let crowd = false; this.near(a.realmId, x, y, .8, b => { if (b.kind === 'creature' || b.kind === 'npc' || b.kind === 'folk' || b.kind === 'guard' || b.kind === 'player') crowd = true; }); if (crowd) continue;
          const c = p.practiceAt(P0.key, x, y, { owner: a.characterId, hp: P0.hp, soft: P0.soft, name: P0.name });
          if (c) { this.practiceLive.set(c.nid, { c, p }); this.stats.drillsRisen++; j++; }
        }
      }
    }
  }
  /* ---------- MP-06-02: secure two-party trade (server/src/world/trade.ts, docs/server/TRADE.md) ----------
     trade { op: 'open', nid } with another character within TRADE.reach; then on an open trade (id): add { item, qty? },
     remove { item }, gold { gold }, accept { rev }, unaccept, cancel. Both traders hear trade { k: 'open' | 'state', id, rev,
     with: { nid, name }, mine: { items, gold, ok }, theirs: { items, gold, ok } } after every change, trade { k: 'done', id,
     got, gave } when it completes (then combat { k: 'saved' | 'unsaved', what: 'trade' } from the gateway once the database
     holds it) and trade { k: 'closed', id, why } when it ends without one. Returns a refusal reason or null. */
  get tradeOn() { return !!this.SF; }
  trade(characterId: string, p: { op: string; nid?: number; id?: number; item?: string; qty?: number; gold?: number; rev?: number; pet?: number; house?: string }): string | null {
    const a = this.actors.get(characterId); if (!this.SF || !a || !a.ch) return 'Trading is not available.';
    if (p.op === 'open') return this.tradeOpen(a, p.nid);
    const t = this.tradeBy.get(characterId);
    if (!t || t.id !== p.id) return 'That trade is over.';
    const me = sideOf(t, characterId)!, SF = this.SF;
    switch (p.op) {
      case 'cancel':
        if (t.b.id === characterId) this.tradeSnubs.set(t.b.id + '|' + t.a.id, this.now + TRADE.snub);   // the one it was opened on said no: not again for a while
        this.tradeEnd(t, `${this.tradeName(a)} cancelled the trade.`); return null;
      case 'unaccept': if (me.ok) { me.ok = false; this.tradeSend(t, 'state'); } return null;
      case 'add': {
        if (a.ghost) return 'Ghosts cannot trade.';
        const r = offerable(SF, a.ch, p.item || ''); if (!r.it) return r.why!;
        const q = p.qty === undefined ? r.it.qty : p.qty;
        if (!(Number.isSafeInteger(q) && q >= 1 && q <= r.it.qty)) return 'You do not have that many.';
        if (q < r.it.qty && !SF.ITEMS[r.it.id].stack) return 'That does not split.';
        const had = me.items.find(o => o.sid === r.it.sid), fp = fingerprint(r.it);
        if (had) { if (had.qty === q && had.fp === fp) return null; had.qty = q; had.fp = fp; }
        else { if (me.items.length >= TRADE.maxItems) return `At most ${TRADE.maxItems} things on one side.`; me.items.push({ sid: r.it.sid, qty: q, fp }); }
        this.tradeChanged(t); return null;
      }
      case 'remove': {
        const i = me.items.findIndex(o => o.sid === p.item); if (i < 0) return 'That is not on your side.';
        me.items.splice(i, 1); this.tradeChanged(t); return null;
      }
      case 'pet': {   // UOR-3g: one of your live pets on your side (the era's pet deed in the window)
        if (a.ghost) return 'Ghosts cannot trade.';
        if (!this.petsOn || !a.pets) return 'Pets are not online on this server.';
        const nid = p.pet; if (!Number.isSafeInteger(nid)) return PET_TRADE_LINES.notMine;
        const list = me.pets || (me.pets = []);
        if (list.some(o => o.nid === nid)) return PET_TRADE_LINES.already;
        if (list.length >= petLimit(SF)) return PET_TRADE_LINES.many(petLimit(SF));
        const c = this.petLive.get(nid as number), why = this.petTradeRefusal(a, c); if (why) return why;
        list.push({ nid: c!.nid, row: c!.pet!.row, type: c!.type });
        this.tradeChanged(t); return null;
      }
      case 'unpet': {
        const list = me.pets || [], i = list.findIndex(o => o.nid === p.pet); if (i < 0) return PET_TRADE_LINES.notOffered;
        list.splice(i, 1); this.tradeChanged(t); return null;
      }
      case 'house': {   // MP-08h-06: the title deed of your standing house on your side (the era's sale through trade)
        if (a.ghost) return 'Ghosts cannot trade.';
        if (!this.housingOn) return 'Houses are not available on this server.';
        if (me.house) return me.house.id === p.house ? HOUSE_TRADE_LINES.already : HOUSE_TRADE_LINES.both;
        if (otherOf(t, characterId).house) return HOUSE_TRADE_LINES.both;
        const h = this.houseFor(a, p.house); if (!h || h.pending) return HOUSE_TRADE_LINES.gone;
        const B = this.actors.get(otherOf(t, characterId).id) || null;
        const why = this.houseTradeWhy(h, a, B, true); if (why) return why;
        const o = this.houseOffers.get(h.id); if (o && o.until >= this.now) return HOUSE_TRADE_LINES.offerLive;
        me.house = { id: h.id, fp: this.houseTradeFp(h), at: this.now };
        if (B) this.houseAwayCheck(B.characterId);   // review H1: the buyer's houses in other realms read again; the commit waits for it
        this.tradeChanged(t); return null;
      }
      case 'unhouse': {
        if (!me.house || (p.house !== undefined && me.house.id !== p.house)) return HOUSE_TRADE_LINES.notOffered;
        me.house = null; this.tradeChanged(t); return null;
      }
      case 'gold': {
        const g = p.gold ?? 0, have = packGold(SF, a.ch);
        if (!(Number.isSafeInteger(g) && g >= 0)) return 'Offer a whole number of gold.';
        if (g > have) return `You carry only ${have} gold.`;
        if (g === me.gold) return null;
        me.gold = g; this.tradeChanged(t); return null;
      }
      case 'accept': {
        if (a.ghost) return 'Ghosts cannot trade.';
        if (p.rev !== t.rev) return 'The offer changed. Look again before you accept.';
        if (this.now - t.at < TRADE.settle) return 'The offer just changed. Look again before you accept.';
        const them = otherOf(t, characterId);
        if (!me.items.length && !me.gold && !(me.pets && me.pets.length) && !me.house && !them.items.length && !them.gold && !(them.pets && them.pets.length) && !them.house) return 'Nothing is offered yet.';
        me.ok = true;
        if (t.a.ok && t.b.ok) return this.tradeCommit(t);
        this.tradeSend(t, 'state'); return null;
      }
      default: return 'Unknown trade command.';
    }
  }
  /* ---------- MP-08b, parties (server/src/world/party.ts; docs/server/SOCIAL.md "Parties") ---------- */
  /* may `looter` take from `owner`'s body without a crime because they share a party and the owner allows it? */
  partyLoot(owner: string, looter: string) {
    if (!partyLoots(this.partyBy.get(owner), owner, looter)) return false;
    /* GP-03: fail closed between the moment a member turns grey or red and partyStep taking the Greenhand out: no party loot between a
       Greenhand and a grey or red, either way */
    const o = this.actors.get(owner), l = this.actors.get(looter);
    return !(o && l && this.ghDeal(o, l));
  }
  partyOf(characterId: string): Party | undefined { return this.partyBy.get(characterId); }
  party(characterId: string, p: { op: string; nid?: number; id?: string; on?: boolean }): string | null {
    const a = this.actors.get(characterId); if (!a || a.kind !== 'player') return 'Parties are not available.';
    const mine = this.partyBy.get(characterId);
    switch (p.op) {
      case 'invite': {
        const b = p.nid !== undefined ? this.byNid.get(p.nid) : undefined;
        if (!b || b.kind !== 'player' || b === a || b.realmId !== a.realmId || !a.known.has(b)) return 'Choose another player to invite.';
        const why = inviteRefusal(mine, characterId, this.partyBy.get(b.characterId)); if (why) return why;
        { const no = this.ghDeal(a, b); if (no) return no; }   // owner 2026-12-17: a Greenhand joins no grey or red
        if (!b.viewing) return `${this.tradeName(b)} cannot answer right now.`;
        const cd = this.partyCds.get(characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment before you invite again.';
        this.partyCds.set(characterId, this.now + PARTY.inviteCd);
        const id = mine ? mine.id : 0, name = this.tradeName(a);
        this.sink(a, 'combat', { k: 'party', ...this.partyView(mine), msg: PARTY_LINES.invited(this.tradeName(b)) });
        if (ignoresOf(b.ignores, characterId)) return null;   // ignored: the invitation goes nowhere, and nobody is told
        const inv: Invite = { party: id, from: characterId, fromName: name, to: b.characterId, until: this.now + PARTY.inviteFor };
        this.invites.set(b.characterId, inv);
        this.sink(b, 'combat', { k: 'pinvite', from: a.nid, name, until: PARTY.inviteFor, msg: PARTY_LINES.invitedYou(name) });
        return null;
      }
      case 'accept': case 'decline': {
        const inv = this.invites.get(characterId); this.invites.delete(characterId);
        if (!inv || inv.until < this.now) return 'Nobody is inviting you to a party.';
        const from = this.actors.get(inv.from);
        if (p.op === 'decline') { if (from) this.sink(from, 'combat', { k: 'party', ...this.partyView(this.partyBy.get(inv.from)), msg: PARTY_LINES.declined(this.tradeName(a)) }); return null; }
        if (mine) return 'Leave your party first.';
        if (!from || from.realmId !== a.realmId) return `${inv.fromName} is no longer here.`;
        let pt = this.partyBy.get(inv.from);
        if ((inv.party && (!pt || pt.id !== inv.party)) || (pt && pt.leader !== inv.from)) return 'That invitation is no longer good.';   // the party it was for is gone, or the inviter no longer leads one
        if (pt && pt.members.length >= P.PARTY_MAX) return 'That party is full.';
        for (const m of pt ? pt.members : [{ id: inv.from }]) { const o = this.actors.get(m.id); const no = o ? this.ghDeal(a, o) : null; if (no) return no; }   // owner 2026-12-17: no Greenhand in a party with a grey or red
        if (!pt) { pt = { id: ++this.partySeq, realmId: a.realmId, leader: inv.from, members: [{ id: inv.from, loot: false }] }; this.parties.set(pt.id, pt); this.partyBy.set(inv.from, pt); this.stats.partiesFormed++; }
        pt.members.push({ id: characterId, loot: false }); this.partyBy.set(characterId, pt); this.stats.partyJoins++;
        this.questHappened(a, { type: 'party', op: 'join' }); this.questHappened(from, { type: 'party', op: 'join' });   // Stage 8: Shoulder to Shoulder (the joiner and the one who asked)
        this.partyTell(pt, PARTY_LINES.joined(this.tradeName(a)), characterId);
        this.sink(a, 'combat', { k: 'party', ...this.partyView(pt), msg: PARTY_LINES.youJoined(inv.fromName) });
        this.partyStatus(pt);
        return null;
      }
      case 'leave': if (!mine) return 'You are not in a party.'; this.partyDrop(mine, characterId, 'left'); return null;
      case 'remove': {
        if (!mine) return 'You are not in a party.';
        if (mine.leader !== characterId) return 'Only the leader can remove a member.';
        if (p.id === characterId) return 'Leave the party instead.';
        if (!mine.members.some(m => m.id === p.id)) return 'They are not in your party.';
        this.partyDrop(mine, p.id!, 'removed'); return null;
      }
      case 'loot': {
        if (!mine) return 'You are not in a party.';
        const m = mine.members.find(x => x.id === characterId)!; m.loot = !!p.on;
        this.partyTell(mine, '', characterId);
        this.sink(a, 'combat', { k: 'party', ...this.partyView(mine), msg: m.loot ? PARTY_LINES.lootOn : PARTY_LINES.lootOff });
        return null;
      }
    }
    return 'Unknown party command.';
  }
  /* what a member's page is told: the party, or no party (members: []) */
  private partyView(pt: Party | undefined) {
    if (!pt) return { id: 0, leader: null, members: [] as unknown[] };
    return { id: pt.id, leader: pt.leader, members: pt.members.map(m => { const o = this.actors.get(m.id); return { id: m.id, nid: o ? o.nid : 0, name: o ? o.info.name : '', loot: m.loot }; }) };
  }
  /* every member but `skip` hears the party as it is now, with a line */
  private partyTell(pt: Party, msg: string, skip?: string) {
    const v = this.partyView(pt);
    for (const m of pt.members) { if (m.id === skip) continue; const o = this.actors.get(m.id); if (o) this.sink(o, 'combat', msg ? { k: 'party', ...v, msg } : { k: 'party', ...v }); }
  }
  /* a member leaves (left, removed, or gone from the world); a party of one ends */
  private partyDrop(pt: Party, id: string, how: 'left' | 'removed' | 'gone' | 'law') {
    const o = this.actors.get(id), name = o ? o.info.name : 'Someone';
    const r = dropMember(pt, id); this.partyBy.delete(id);
    if (o && how !== 'gone') this.sink(o, 'combat', { k: 'party', ...this.partyView(undefined), msg: how === 'removed' ? PARTY_LINES.youRemoved : how === 'law' ? PARTY_LINES.greenhandLeft : PARTY_LINES.youLeft });
    if (r.ended) {
      this.parties.delete(pt.id);
      for (const m of pt.members) { this.partyBy.delete(m.id); const x = this.actors.get(m.id); if (x) this.sink(x, 'combat', { k: 'party', ...this.partyView(undefined), msg: (how === 'removed' ? PARTY_LINES.removed(name) : PARTY_LINES.left(name)) + ' ' + PARTY_LINES.disbanded }); }
      pt.members = [];
      for (const [to, inv] of this.invites) if (inv.party === pt.id) this.invites.delete(to);
      return;
    }
    const lead = r.leader ? this.actors.get(r.leader) : null;
    this.partyTell(pt, (how === 'removed' ? PARTY_LINES.removed(name) : PARTY_LINES.left(name)) + (lead ? ' ' + PARTY_LINES.leads(lead.info.name) : ''));
    if (r.leader) for (const [to, inv] of this.invites) if (inv.party === pt.id) this.invites.delete(to);   // the old leader's invitations lapse
  }
  /* GP-03 (owner 2026-12-17, no Greenhand in a party with a grey or red): a member turned grey or red, so the party's Greenhands leave it,
     told why; the standing itself is never touched here (giving it up is the player's own act, the revoking line said twice) */
  private partyLaw(pt: Party) {
    const gh = (id: string) => { const o = this.actors.get(id); return !!o && GH.active(o.gh); };
    const bad = (id: string) => { const o = this.actors.get(id); return !!o && GH.AID_NOTO.includes(this.notoOf(o)); };
    for (const id of greenhandsToDrop(pt, gh, bad)) { if (!pt.members.some(m => m.id === id)) continue; this.partyDrop(pt, id, 'law'); this.stats.partyLawDrops++; }
  }
  /* the character left the world: out of its party, its invitations gone */
  private partyGone(characterId: string) {
    this.invites.delete(characterId); this.partyCds.delete(characterId);
    for (const [to, inv] of this.invites) if (inv.from === characterId) this.invites.delete(to);
    const pt = this.partyBy.get(characterId); if (pt) this.partyDrop(pt, characterId, 'gone');
  }
  /* each member hears the others' health and place (those in its realm): [nid, hp %, x, y, ghost] */
  private partyStatus(pt: Party) {
    const rows: [Actor, (number)[]][] = [];
    for (const m of pt.members) { const o = this.actors.get(m.id); if (!o) continue; const max = o.ch ? this.SF.maxHp(o.ch) : 0; rows.push([o, [o.nid, max > 0 ? Math.max(0, Math.min(100, Math.round(o.hp / max * 100))) : 0, Math.round(o.s.x * 10) / 10, Math.round(o.s.y * 10) / 10, o.ghost ? 1 : 0]]); }
    for (const [o] of rows) if (o.viewing) { const m = rows.filter(([x]) => x !== o && x.realmId === o.realmId).map(([, r]) => r); this.sink(o, 'combat', { k: 'pstat', m }); }
  }
  private partyStep() {
    for (const [to, inv] of this.invites) if (inv.until < this.now) this.invites.delete(to);
    for (const pt of [...this.parties.values()]) this.partyLaw(pt);
    for (const pt of this.parties.values()) this.partyStatus(pt);
  }
  /* ---------- MP-08c, guilds and guild wars (server/src/world/guilds.ts; docs/server/GUILDS.md) ---------- */
  /* ---------- UOR-9b notice boards, UOR-1d escort journeys (src/boards.js SF.BOARD / SF.ESCORT, docs/server/BOARDS.md) ----------
     Every town's bank keeps a board. board { op: 'read' | 'post' | 'remove', at } is checked against the banker at `at` (alive,
     within reach, a bank with a town); the answer is combat { k: 'board', town, posts, trips, rest, esc }. A journey is taken, paid
     and dropped at a bank counter (op 'escort'); its traveller is a 'folk' body that follows the character's trail. */
  heraldOf(realmId: string) { let b = this.heraldBooks.get(realmId); if (!b) this.heraldBooks.set(realmId, b = HERALD.create()); return b; }
  /* the herald's view carried by a bank's counter: the fees, the limits, this account's own adverts (never anybody else's account) */
  private heraldView(a: Actor, k: Keeper) {
    const town = this.SF && this.SF.BOARD ? this.SF.BOARD.townOf(k.post) : null, rl = this.folk.get(a.realmId)?.roadlife;
    const crier = town && rl ? rl.criers.find(c => c.town === town) : null; if (!town || !crier) return {};
    const now = Date.now(), H = this.heraldOf(a.realmId);
    return { herald: { town, crier: crier.f.d.name, fees: HERALD.HERALD.fees, hours: HERALD.HERALD.hours, textMin: HERALD.HERALD.textMin, textMax: HERALD.HERALD.textMax, perWho: HERALD.HERALD.perWho, here: HERALD.countIn(H, town, now), cap: HERALD.HERALD.perTown, mine: HERALD.mine(H, a.accountId, now) } };
  }
  /* counter { op: 'herald', act: 'hire', text, hours } | { act: 'cancel', id } at a bank: the bank sends word to its town's crier. The fee
     leaves the bank's gold first, then the pack's (journaled 'herald', a sink); a call-off is free and not refunded. */
  private heraldCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    const town = this.SF && this.SF.BOARD ? this.SF.BOARD.townOf(k.post) : null; if (k.post.kind !== 'bank' || !town) return 'Adverts are arranged at a town bank.';
    const rl = this.folk.get(a.realmId)?.roadlife, towns = rl ? rl.criers.map(c => c.town) : []; if (!rl || !towns.includes(town)) return 'No crier is crying in this town now.';
    const H = this.heraldOf(a.realmId), now = Date.now(), refresh = (say: string) => this.sink(a, 'counter', Object.assign(this.counterView(a, k), { say }));
    if (cmd.act === 'cancel') {
      const r = HERALD.cancel(H, Number(cmd.id), a.accountId, false); if (!r.ok) return r.reason;
      refresh('"I will cry it no more," says the clerk.'); return null;
    }
    if (cmd.act !== 'hire') return 'Say whether to hire a crier or call one off.';
    if (this.notoOf(a) === 'murderer') return 'The crier will not cry for a murderer.';
    const by = shownName(a.mg as Guise, a.info.name), r = HERALD.hireCheck(H, { town, towns, who: a.accountId, by, text: cmd.text, hours: cmd.hours, now }); if (!r.ok) return r.reason;
    const SF = this.SF, ch = a.ch, bank = ch.bank ? SF.count(ch.bank, 'gold') : 0, pack = SF.count(ch.pack, 'gold');
    if (bank + pack < r.fee) return `That advert costs ${r.fee} gold, from your bank or your pack.`;
    const fromBank = Math.min(bank, r.fee), fromPack = r.fee - fromBank;
    if ((fromBank && !SF.removeQty(ch.bank, 'gold', fromBank)) || (fromPack && !SF.removeQty(ch.pack, 'gold', fromPack))) throw new Error('herald: counted gold could not be taken');   // put back by World.command
    const ad = HERALD.hire(H, { town, who: a.accountId, by, text: r.text, hours: r.hours, now, pending: a.characterId }), crier = rl.criers.find(c => c.town === town);
    try {
      this.inventoryChanged(a, true);
      refresh(`"Paid," says the clerk. ${crier ? crier.f.d.name.split(',')[0] : 'The crier'} will cry your words for ${r.hours} hour${r.hours === 1 ? '' : 's'}.`);
      this.onTrade({ characterId: a.characterId, op: 'herald', keeper: k.post.key, itemDef: 'herald:' + town, gold: -r.fee });
    } catch (e) { HERALD.cancel(H, ad.id, a.accountId, true); throw e; }   // the gold comes back with the snapshot; the advert must not stay
    return null;
  }
  /* QA-018 (campaign H): does this character's next write carry its realm's herald row (an advert it paid for that the database does
     not hold yet)? Then the fee and the advert go in one transaction, as a guild charter's gold and guild row do (the gateway). */
  heraldDue(characterId: string): boolean { for (const H of this.heraldBooks.values()) if (HERALD.pendingFor(H, characterId)) return true; return false; }
  heraldSaved(characterId: string) { for (const H of this.heraldBooks.values()) HERALD.settled(H, characterId); }
  /* a Game Master reads or removes (gm/heralds.ts): every advert of the realm with its author's account, or one taken down */
  gmHeralds(realmId: string) { return this.heraldOf(realmId).ads.map(p => ({ id: p.id, town: p.town, at: p.at, exp: p.exp, text: p.text, by: p.by, account: p.who })); }
  gmHeraldRemove(realmId: string, id: number) { const r = HERALD.cancel(this.heraldOf(realmId), id, '', true); return r.ok ? r.ad : null; }
  boardsOf(realmId: string) { if (!this.SF || !this.SF.BOARD) return null; let b = this.boardBooks.get(realmId); if (!b) this.boardBooks.set(realmId, b = this.SF.BOARD.create()); return b; }
  private bankOf(a: Actor, nid: number): { k: Keeper; town: string } | string {
    if (!this.eco || !this.SF || !this.SF.BOARD) return 'The board is not available.';
    if (a.ghost) return 'The keeper cannot see you.';
    const k = this.keeperAt(a.realmId, nid); if (!k) return 'There is no one at that counter.';
    if (Math.hypot(k.s.x - a.s.x, k.s.y - a.s.y) > this.eco.reach + .5) return 'You are no longer at the counter.';
    const town = this.SF.BOARD.townOf(k.post); if (!town || k.post.kind !== 'bank') return 'This keeper keeps no notice board.';
    return { k, town };
  }
  private boardView(a: Actor, town: string, msg?: string) {
    const SF = this.SF, B = SF.BOARD, E = SF.ESCORT, now = this.wall(), st = this.boardsOf(a.realmId), j = this.escorts.journeys.get(a.characterId);
    const trips = E.TOWNS[town] ? E.offers(town, now).map((o: any) => ({ id: o.id, kind: o.kind, name: o.name, to: o.to, toName: E.TOWNS[o.to].n, pay: o.pay, secs: o.secs, isle: !!E.TOWNS[o.to].isle || !!E.TOWNS[town].isle })) : [];
    const rest = Math.max(0, Math.ceil(((this.escorts.rest.get(a.characterId) || 0) - now) / 1000));
    const esc = j ? { name: j.st.name, kind: j.st.kind, to: j.st.to, toName: E.TOWNS[j.st.to].n, pay: E.fee(j.st), nerve: j.st.nerve, hp: j.st.hp, max: j.st.max, left: Math.max(0, Math.round((j.st.deadline - now) / 1000)) } : null;
    return { k: 'board', town, townName: B.NAMES[town], posts: B.view(st, town, now, a.accountId), trips, rest, esc, ...this.contractView(a, town), ...(msg ? { msg } : {}) };   // SBX-4: the contracts
  }
  board(characterId: string, cmd: { op: string; at: number; title?: string; text?: string; id?: number }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'The board is not available.';
    const r = this.bankOf(a, cmd.at); if (typeof r === 'string') return r;
    const B = this.SF.BOARD, st = this.boardsOf(a.realmId), now = this.wall(); let msg: string | undefined;
    if (cmd.op === 'post') {
      const p = B.post(st, { town: r.town, title: cmd.title, body: cmd.text, by: a.info.name, who: a.accountId, now }); if (!p.ok) return p.reason;
      this.questHappened(a, { type: 'board', op: 'pin' });   // Stage 8: Word on the Board
      msg = 'Your notice is pinned. It stays up ' + B.DAYS + ' days.';
    } else if (cmd.op === 'remove') {
      const q = st.posts.find((x: any) => x.id === cmd.id); if (q && q.town !== r.town) return 'That notice is not on this board.';
      const p = B.remove(st, cmd.id, a.accountId, false); if (!p.ok) return p.reason; msg = 'The notice is taken down.';
    }
    this.sink(a, 'combat', this.boardView(a, r.town, msg)); return null;
  }
  /* a Game Master reads or removes (gm/notices.ts): every notice of the realm with its author's account, or one taken down */
  gmNotices(realmId: string) { const st = this.boardsOf(realmId); return st ? st.posts.map((p: any) => ({ id: p.id, town: p.town, at: p.at, exp: p.exp, title: p.title, body: p.body, by: p.by, account: p.who })) : []; }
  gmNoticeRemove(realmId: string, id: number) { const st = this.boardsOf(realmId); if (!st) return null; const r = this.SF.BOARD.remove(st, id, '', true); return r.ok ? r.post : null; }

  /* ---------- SBX-4: contracts and bounties on the boards (contracts.ts, src/boards.js SF.CONTRACT, docs/server/CONTRACTS.md) ----------
     contract { op, at, … } at a bank with a board: post, cancel, deliver, claim (a hunt), collect (what the bank keeps for you) are
     value commands (confirmed after commit): the gold, the goods and the realm's 'contracts' row go in the character's own item write
     (Gateway.saveItems while contractDue). take and drop (a hunt) change nothing saved and are answered at once. A board's view
     (combat { k: 'board' }) carries the contracts that concern it and what the bank keeps for the reader. */
  private contractBooks = new Map<string, ContractBook>();
  contractsLive = false;
  private contractMade: (() => void) | null = null;   // a command's record changes, put back if it throws (World.command)
  private contractTaken = new Map<string, Map<string, number>>();   // hunts a character has taken: contract id → kills counted (not saved)
  private contractClock = new Map<string, number>();
  get contractsOn() { return this.contractsLive && this.boardsOn && !!this.ledger; }
  contractsOf(realmId: string): ContractBook { let B = this.contractBooks.get(realmId); if (!B) this.contractBooks.set(realmId, B = new ContractBook(realmId)); return B; }
  restoreContracts(realmId: string, data: any) {
    const B = this.contractsOf(realmId); B.clear();
    if (!this.SF || !this.SF.CONTRACT) return { contracts: 0, parcels: 0, kept: 0, why: [] as string[] };
    const r = unpackContracts(data, this.SF); for (const x of r.records) B.add(x); B.kept = r.kept;
    return { contracts: r.records.filter(x => x.k === 'c').length, parcels: r.records.filter(x => x.k === 'o').length, kept: r.kept.length, why: r.why };
  }
  freezeContracts(realmId: string, data: unknown) { const B = this.contractsOf(realmId); B.clear(); B.frozen = data; }
  contractDue(characterId: string) { for (const B of this.contractBooks.values()) if (B.due(characterId)) return true; return false; }
  contractsSaved(characterId: string) { for (const B of this.contractBooks.values()) B.written(characterId); }
  contractsFailed(characterId: string) { for (const B of this.contractBooks.values()) B.failed(characterId); }
  /* everything about a record a command may change, put back if the command throws */
  private contractUndoable(B: ContractBook, r: Rec, isNew = false) {
    const prev = this.contractMade;
    if (isNew) { this.contractMade = () => { B.byId.delete(r.id); if (prev) prev(); }; return; }
    const s = { rev: r.rev, dirtyBy: r.dirtyBy, base: r.base, inDb: r.inDb, gone: r.gone, sent: r.sent, goods: r.k === 'o' ? r.goods.slice() : null, gold: r.k === 'o' ? r.gold : 0 };
    this.contractMade = () => { Object.assign(r, { rev: s.rev, dirtyBy: s.dirtyBy, base: s.base, inDb: s.inDb, gone: s.gone, sent: s.sent }); if (r.k === 'o') { r.goods = s.goods!; r.gold = s.gold; } if (!B.byId.has(r.id)) B.add(r); if (prev) prev(); };
  }
  /* the world's own changes, in the living world's pulse: lapsed contracts become parcels for their posters (the reward stays in the
     row), earned bounties whose contract was busy are paid out once it is clean */
  contractPulse(realmId: string) {
    const B = this.contractBooks.get(realmId), now = this.wall(); if (!B || B.frozen || !this.SF || !this.SF.CONTRACT) return;
    const last = this.contractClock.get(realmId) ?? 0; if (now - last < CONTRACTS.pulseEvery * 1000 && !B.wins.length) return; this.contractClock.set(realmId, now);
    for (const w of B.wins.splice(0)) {
      const c = B.byId.get(w.id); if (!c || c.gone || c.k !== 'c') continue;
      if (c.dirtyBy) { B.wins.push(w); continue; }
      /* QA-016 (#492): the killer's own write carries the parcel (both or neither); only a killer no longer in this realm leaves it to
         the world's next save */
      const k = this.actors.get(w.killer), by = k && k.ch && k.realmId === realmId ? k : null;
      this.contractWin(B, c, w, by); if (by) this.lawSaveNow(by);
    }
    for (const c of B.contracts()) if (!c.dirtyBy && c.exp <= now) {
      const p = newParcel({ owner: c.owner, acct: c.acct, gold: c.reward, goods: [], why: 'lapsed', title: this.SF.CONTRACT.title(c), at: now });
      B.replace(c, p); this.stats.contractsLapsed++;
      const o = this.actors.get(c.owner); if (o && o.realmId === realmId) this.sink(o, 'combat', { k: 'contract', ph: 'lapsed', msg: `Your contract "${this.SF.CONTRACT.title(c)}" has lapsed. The bank keeps its ${c.reward.toLocaleString('en-GB')} gold for you: collect it at any bank.` });
    }
  }
  /* by: the character whose next item write carries the change (QA-016, #492: the target's death write, or the killer's own write
     for a win that waited on a busy contract), so the bounty is earned in the same transaction as what earned it, both or neither;
     null: a world change, carried by the world's next save */
  private contractWin(B: ContractBook, c: Contract, w: { killer: string; acct: string; name: string }, by: Actor | null = null) {
    const p = newParcel({ owner: w.killer, acct: w.acct, gold: c.reward, goods: [], why: 'bounty', title: this.SF.CONTRACT.title(c), at: this.wall() });
    if (by) { B.touch(c, by.characterId); c.gone = true; B.touch(p, by.characterId); B.add(p); }
    else B.replace(c, p);
    this.stats.bountiesEarned++;
    const k = this.actors.get(w.killer); if (k && k.realmId === B.realmId) this.sink(k, 'combat', { k: 'contract', ph: 'bounty', msg: `The bounty on ${c.tn} is yours: ${c.reward.toLocaleString('en-GB')} gold waits for you at any bank.` });
    const o = this.actors.get(c.owner); if (o && o.realmId === B.realmId && o.characterId !== w.killer) this.sink(o, 'combat', { k: 'contract', ph: 'bounty', msg: `${c.tn} has been brought down. Your bounty is paid to ${w.name}.` });
  }
  /* die(): a murderer slain by another account's character earns every bounty on its head (a busy one once it is clean). QA-016
     (#492): the bounty is earned in the target's own death write (the ghost, the body and the contracts row in one transaction), so a
     crash either keeps the death and the parcel or neither; never a death with its bounty still open, nor a bounty paid for a death
     the database never held. Returns whether that write now carries a bounty. */
  private contractBounty(a: Actor, from: Actor | null | undefined, red: boolean): boolean {
    if (!this.contractsOn || !red || !from || from === a || from.kind !== 'player' || !from.ch || !a.ch) return false;
    const B = this.contractBooks.get(a.realmId); if (!B || B.frozen) return false; const C = this.SF.CONTRACT; let carried = false;
    for (const c of B.contracts()) {
      if (!C.bountyEarned(c, { target: a.characterId, red, killer: from.characterId, killerAcct: from.accountId })) continue;
      const w = { id: c.id, killer: from.characterId, acct: from.accountId, name: from.info.name };
      if (c.dirtyBy) B.wins.push(w); else { this.contractWin(B, c, w, a); carried = true; }
    }
    return carried;
  }
  /* a creature this character killed counts for every hunt it has taken of that kind */
  private contractKill(a: Actor, mon: string) {
    const t = this.contractTaken.get(a.characterId); if (!t || !t.size) return; const B = this.contractBooks.get(a.realmId); if (!B) return;
    for (const [id, got] of t) {
      const c = B.byId.get(id); if (!c || c.gone || c.k !== 'c') { t.delete(id); continue; }
      if (!this.SF.CONTRACT.huntCounts(c, mon) || got >= c.n!) continue;
      t.set(id, got + 1);
      this.sink(a, 'combat', { k: 'contract', ph: 'kill', id, got: got + 1, n: c.n, msg: `Hunt for ${c.by}: ${got + 1} of ${c.n} ${this.SF.CONTRACT.HUNT[c.mon!]}.${got + 1 >= c.n! ? ' Claim the reward at the board in ' + this.SF.BOARD.NAMES[c.town] + '.' : ''}` });
    }
  }
  /* what a board shows of the contracts: posted here, deliveries bound here, and every bounty in the realm; and what the bank keeps
     for the reader (parcels), and the hunts it has taken */
  private contractView(a: Actor, town: string) {
    if (!this.contractsOn || !this.SF.CONTRACT) return {};
    const C = this.SF.CONTRACT, B = this.contractsOf(a.realmId), now = this.wall(), t = this.contractTaken.get(a.characterId);
    if (B.frozen) return { contracts: [], closed: true };
    const list = B.contracts().filter(c => c.exp > now && (c.town === town || (c.kind === 'deliver' && c.to === town) || c.kind === 'bounty'))
      .sort((x, y) => y.at - x.at).slice(0, 60).map(c => C.view(c, now, a.accountId, t && t.has(c.id) ? t.get(c.id) : undefined));
    let gold = 0, goods = 0, n = 0; for (const p of B.parcels(a.characterId)) { gold += p.gold; goods += p.goods.length; n++; }
    return { contracts: list, owed: { n, gold, goods } };
  }
  /* why the clerk will not deal with this record now; else null */
  private contractRecord(B: ContractBook, id: unknown, me: string): Contract | string {
    const c = typeof id === 'string' ? B.byId.get(id) : undefined; if (!c || c.gone || c.k !== 'c') return 'That contract is gone from the board.';
    return B.busy(c, me) || c;
  }
  /* look-only ops (no gold moves): take or drop a hunt */
  contractLook(characterId: string, cmd: { op: string; at: number; id?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'The board is not available.';
    if (!this.contractsOn) return 'Contracts are not posted on this server.';
    const r = this.bankOf(a, cmd.at); if (typeof r === 'string') return r;
    const B = this.contractsOf(a.realmId); if (B.frozen) return 'The contracts are closed while their ledger is looked into.';
    let t = this.contractTaken.get(characterId); const C = this.SF.CONTRACT;
    if (cmd.op === 'drop' && t && typeof cmd.id === 'string' && t.delete(cmd.id)) { this.sink(a, 'combat', this.boardView(a, r.town, 'You drop the hunt.')); return null; }   // also one that is gone from the board
    const c = this.contractRecord(B, cmd.id, characterId); if (typeof c === 'string') return c;
    if (c.kind !== 'hunt') return 'Only a hunt is taken up; a delivery or a bounty is simply done.';
    if (cmd.op === 'take') {
      if (c.acct === a.accountId) return 'You cannot take up your own contract.';
      if (c.town !== r.town) return 'Take up a hunt at the board it was posted on.';
      if (t && t.has(c.id)) return 'You have taken that hunt already.';
      if (t && t.size >= C.TAKEN_MAX) return `You have ${C.TAKEN_MAX} hunts taken up already. Drop one first.`;
      if (!t) this.contractTaken.set(characterId, t = new Map()); t.set(c.id, 0);
      this.sink(a, 'combat', this.boardView(a, r.town, `You take up the hunt: ${c.n} ${C.HUNT[c.mon!]}. Only kills from now on count.`)); return null;
    }
    if (!t || !t.delete(c.id)) return 'You have not taken that hunt.';
    this.sink(a, 'combat', this.boardView(a, r.town, 'You drop the hunt.')); return null;
  }
  /* the value ops: post, cancel, deliver, claim, collect */
  contract(characterId: string, cmd: { op: string; at: number; id?: string; kind?: string; reward?: number; item?: string; qty?: number; to?: string; mon?: string; n?: number; target?: string; note?: string }): string | null {
    const a = this.actors.get(characterId); if (!a || !a.ch) return 'The board is not available.';
    if (!this.contractsOn) return 'Contracts are not posted on this server.';
    if (cmd.op === 'take' || cmd.op === 'drop') return this.contractLook(characterId, cmd);
    const r = this.bankOf(a, cmd.at); if (typeof r === 'string') return r;
    const B = this.contractsOf(a.realmId); if (B.frozen) return 'The contracts are closed while their ledger is looked into.';
    if (this.tradeBy.has(characterId)) return 'Finish your trade first.';
    const SF = this.SF, C = SF.CONTRACT, ch = a.ch, me = characterId, now = this.wall(), H = CHOLDER;
    const journal = (op: string, o: { category?: Category; gold?: number; moves: Record<string, number>; items?: ItemMove[]; detail?: Record<string, unknown> }) => {
      if (this.ledger) this.ledger.character(me, { realm: a.realmId, op: 'contract.' + op, category: o.category ?? null, gold: o.gold ?? 0, moves: o.moves, items: o.items || [], detail: o.detail || {} }); };
    /* gold into the bank box (no cap: a bank takes any gold) */
    const pay = (n: number) => { if (n > 0) SF.addItem(ch.bank, SF.newItem('gold', n)); };
    const done = (msg: string) => { this.inventoryChanged(a, true); this.sink(a, 'combat', this.boardView(a, r.town, msg)); return null; };
    switch (cmd.op) {
      case 'post': {
        const kind = String(cmd.kind || ''), reward = cmd.reward as number;
        const mine = B.contracts().filter(c => c.acct === a.accountId && c.town === r.town).length, here = B.contracts().filter(c => c.town === r.town).length;
        let target: { name: string; red: boolean; sameAccount: boolean } | null = null, ta: Actor | null = null;
        if (kind === 'bounty') {
          const key = String(cmd.target || '').trim().toLowerCase();
          for (const o of this.actors.values()) if (o.kind === 'player' && o.ch && o.realmId === a.realmId && o.info.name.toLowerCase() === key) { ta = o; break; }
          if (ta) target = { name: ta.info.name, red: this.notoOf(ta) === 'murderer', sameAccount: ta.accountId === a.accountId };
        }
        const bank = SF.count(ch.bank, 'gold'), packG = SF.count(ch.pack, 'gold');
        const why = C.postRefusal({ kind, reward, gold: bank + packG, town: r.town, item: cmd.item, qty: cmd.qty, to: cmd.to, mon: cmd.mon, n: cmd.n, target, mine, here }); if (why) return why;
        if (B.parcels(me).length >= C.PARCELS_MAX) return 'The bank keeps too much for you already. Collect it first.';   // review M3: the ledger never fills with what nobody collects
        if (!B.roomy()) return 'The clerk has no room in the ledger just now.';
        const fee = C.fee(reward), cost = reward + fee, fromBank = Math.min(bank, cost), fromPack = cost - fromBank;
        const c = newContract({ kind: kind as Contract['kind'], town: r.town, owner: me, acct: a.accountId, by: SF.BOOK.clean(a.info.name, C.BY, 1) || 'Someone', at: now, exp: now + C.TTL_MS, reward, fee, note: C.note(cmd.note),
          ...(kind === 'deliver' ? { item: cmd.item, qty: cmd.qty, to: cmd.to } : kind === 'hunt' ? { mon: cmd.mon, n: cmd.n } : { target: ta!.characterId, tn: ta!.info.name.slice(0, 64), tacct: ta!.accountId }) });
        B.touch(c, me); B.add(c); this.contractUndoable(B, c, true);
        if ((fromBank && !SF.removeQty(ch.bank, 'gold', fromBank)) || (fromPack && !SF.removeQty(ch.pack, 'gold', fromPack))) throw new Error('contract post: counted gold could not be taken');   // put back by World.command
        journal('post', { category: 'contract_fee', gold: -fee, moves: { [me]: -cost, [H]: reward }, detail: { contract: c.id, kind, town: r.town, reward, fee, ...(fromPack ? { pack: -fromPack, bank: -fromBank } : {}) } });
        this.stats.contractsPosted++;
        return done(`Your contract is posted: ${C.title(c)}. The clerk holds the ${reward.toLocaleString('en-GB')} gold reward and keeps a fee of ${fee}.`);
      }
      case 'cancel': {
        const c = this.contractRecord(B, cmd.id, me); if (typeof c === 'string') return c;
        if (c.owner !== me) return 'Only the one who posted it may take a contract down.';
        if (c.kind === 'hunt') for (const t of this.contractTaken.values()) if (t.has(c.id)) return 'Someone has taken up that hunt. It stays until it is done or lapses.';
        this.contractUndoable(B, c); B.touch(c, me); c.gone = true; pay(c.reward);
        journal('cancel', { moves: { [H]: -c.reward, [me]: c.reward }, detail: { contract: c.id, kind: c.kind } });
        return done(`You take the contract down. The reward of ${c.reward.toLocaleString('en-GB')} gold is back in your bank; the fee is the clerk's.`);
      }
      case 'claim': {
        const c = this.contractRecord(B, cmd.id, me); if (typeof c === 'string') return c;
        if (c.kind !== 'hunt') return 'Only a hunt is claimed this way.';
        if (c.town !== r.town) return `Claim it at the board in ${SF.BOARD.NAMES[c.town]}.`;
        const t = this.contractTaken.get(me), got = t ? t.get(c.id) : undefined;
        if (got === undefined) return 'You have not taken up that hunt.';
        if (got < c.n!) return `You have ${got} of ${c.n} ${C.HUNT[c.mon!]}.`;
        if (c.exp <= now) return 'That contract has lapsed.';
        this.contractUndoable(B, c); { const prev = this.contractMade, n0 = got; this.contractMade = () => { t!.set(c.id, n0); if (prev) prev(); }; }   // an undone claim keeps the kills counted
        B.touch(c, me); c.gone = true; pay(c.reward); t!.delete(c.id);
        journal('claim', { moves: { [H]: -c.reward, [me]: c.reward }, detail: { contract: c.id, kind: 'hunt', poster: c.owner } });
        this.stats.contractsDone++; this.contractTell(c, `${a.info.name} has finished your hunt (${C.title(c)}).`);
        return done(`The clerk pays the hunt: ${c.reward.toLocaleString('en-GB')} gold into your bank.`);
      }
      case 'deliver': {
        const c = this.contractRecord(B, cmd.id, me); if (typeof c === 'string') return c;
        if (c.kind !== 'deliver') return 'That contract wants no goods.';
        if (c.acct === a.accountId) return 'You cannot fill your own contract.';
        if (c.to !== r.town) return `The goods go to the bank in ${SF.BOARD.NAMES[c.to!]}.`;
        if (c.exp <= now) return 'That contract has lapsed.';
        const have = C.countIn(ch.pack.items, c.item); if (have < c.qty!) return `You have ${have} of the ${c.qty} wanted in your backpack.`;
        if (B.parcels(c.owner).length >= C.PARCELS_MAX) return 'The clerk has no room for more of that poster\'s goods until they collect what waits for them.';
        if (!B.roomy()) return 'The clerk has no room in the ledger just now.';
        stamp(SF, allItems(ch));   // every piece has its id, for the journal and the parcel
        const goods = this.contractTakeGoods(ch.pack, c.item!, c.qty!); if (C.countIn(goods, c.item) !== c.qty) throw new Error('contract deliver: the goods did not count up');
        const p = newParcel({ owner: c.owner, acct: c.acct, gold: 0, goods, why: 'goods', title: C.title(c), at: now });
        this.contractUndoable(B, c); B.touch(c, me); c.gone = true;
        B.touch(p, me); B.add(p); this.contractUndoable(B, p, true); pay(c.reward);
        journal('deliver', { moves: { [H]: -c.reward, [me]: c.reward }, items: goods.map(it => ({ sid: it.sid, def: it.id, qty: it.qty, from: me, to: H })), detail: { contract: c.id, kind: 'deliver', poster: c.owner, parcel: p.id } });
        this.stats.contractsDone++; this.contractTell(c, `${a.info.name} has delivered your ${C.title(c).replace(/^Wanted: /, '')}. The goods wait for you at any bank.`);
        return done(`You hand over the goods. The clerk pays ${c.reward.toLocaleString('en-GB')} gold into your bank.`);
      }
      case 'collect': {
        const mine = B.parcels(me); if (!mine.length) return 'The bank keeps nothing for you.';
        for (const p of mine) { const busy = B.busy(p, me); if (busy) return busy; }
        let gold = 0, n = 0; const items: ItemMove[] = [];
        for (const p of mine) {
          this.contractUndoable(B, p); B.touch(p, me); p.gone = true; gold += p.gold; n += p.goods.length;
          for (const it of p.goods) {
            items.push({ sid: it.sid, def: it.id, qty: it.qty, from: H, to: me });
            /* a copy: a stack merged into it must never reach back into the parcel (review: undo). QA-017 (#492): a bank box takes any
               piece today (no cap), but if it ever refuses one the whole collection is put back by World.command, never half-done */
            const r = SF.addItem(ch.bank, structuredClone(it)); if (!r || !r.ok) throw new Error('contract collect: the bank box refused a piece (' + (r && r.reason) + ')');
          }
        }
        pay(gold); this.stats.parcelsCollected += mine.length;
        journal('collect', { moves: { [H]: -gold, [me]: gold }, items, detail: { parcels: mine.map(p => p.id) } });
        return done(`The clerk puts ${gold ? gold.toLocaleString('en-GB') + ' gold' : ''}${gold && n ? ' and ' : ''}${n ? n + ' lot' + (n === 1 ? '' : 's') + ' of goods' : ''} in your bank box.`);
      }
      default: return 'Unknown contract command.';
    }
  }
  /* the goods leave the backpack: whole pieces and stacks keep their ids; a stack split for the last part leaves a new piece */
  private contractTakeGoods(pack: any, def: string, qty: number): any[] {
    const SF = this.SF, stack = !!SF.ITEMS[def].stack, out: any[] = []; let left = qty;
    for (let i = pack.items.length - 1; i >= 0 && left > 0; i--) {
      const it = pack.items[i]; if (it.id !== def || (it.items && it.items.length)) continue;
      const n = stack ? it.qty : 1;
      if (n <= left) { pack.items.splice(i, 1); out.push(it); left -= n; continue; }
      const part = Object.assign({}, it, { qty: left, uid: SF.newItem('gold', 1).uid, sid: crypto.randomUUID() }); it.qty -= left; out.push(part); left = 0;
    }
    pack.ver++; return out;
  }
  private contractTell(c: Contract, msg: string) { const o = this.actors.get(c.owner); if (o) this.sink(o, 'combat', { k: 'contract', ph: 'done', msg }); }
  /* a line said overhead by a body that is not a keeper or a townsperson with a routine: those who see it hear it */
  private folkSay(f: any, text: string) { const m = { nid: f.nid, act: f.act, doing: f.doing, say: text }; for (const v of this.actors.values()) if (v.viewing && v.realmId === f.realmId && v.known.has(f)) this.sink(v, 'folk', m); }
  private escortCounter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    const SF = this.SF, E = SF.ESCORT, town = SF.BOARD && SF.BOARD.townOf(k.post); if (!town || k.post.kind !== 'bank') return 'This keeper takes no travellers.';
    const now = this.wall(), j = this.escorts.journeys.get(a.characterId);
    if (cmd.act === 'take') {
      if (!E.TOWNS[town]) return 'No traveller asks for an escort from here.';
      const why = E.takeRefusal(j ? j.st : null, now, town, cmd.offer, this.escorts.rest.get(a.characterId)); if (why) return why;
      const o = E.offer(cmd.offer, now), st = E.start(o, now), jj = this.escorts.begin(a.characterId, st, this.nextNid++, a.realmId, a.s.x, a.s.y, E.KINDS[o.kind].n, this.worldOf(a.realmId));
      this.place(jj.f); this.folkSay(jj.f, E.KINDS[o.kind].say); this.questHappened(a, { type: 'escort', op: 'take' });   // Stage 8: Safe Passage
      this.sink(a, 'combat', this.boardView(a, town, `${o.name} will pay ${o.pay} gold at the bank in ${E.TOWNS[o.to].n} if you bring them safely. Walk on; they follow.`)); return null;
    }
    if (cmd.act === 'drop') {
      if (!j) return 'You are not escorting anyone.'; const nm = j.st.name; this.escortEnd(a.characterId, 'dropped');
      this.sink(a, 'combat', this.boardView(a, town, `You send ${nm} on their own way.`)); return null;
    }
    const near = !!j && Math.hypot(j.f.s.x - a.s.x, j.f.s.y - a.s.y) <= E.NEAR;
    const why = E.claimRefusal(j ? j.st : null, now, town, near); if (why) return why;
    const fee = E.fee(j!.st), paid = SF.EQ.payFound(a.ch, fee);   // QA 12-17 F3: what does not fit goes to the bank, never past the limit
    this.inventoryChanged(a, true); const nm = j!.st.name; this.folkSay(j!.f, E.LINES.thanks); this.escortEnd(a.characterId, 'claimed'); this.questHappened(a, { type: 'escort', op: 'done' });
    this.sink(a, 'combat', this.boardView(a, town, `${nm} is safely in ${E.TOWNS[town].n}. The clerk counts out ${fee} gold.${paid.bank ? ' ' + SF.EQ.payNote(paid) : ''}`)); return null;
  }
  /* end a journey: its traveller leaves the grid. why: 'claimed' | 'dropped' | a SF.ESCORT.END key | null (the character is leaving: nobody to tell) */
  escortEnd(characterId: string, why: string | null): boolean {
    const j = this.escorts.journeys.get(characterId); if (!j) return false;
    this.escorts.forget(characterId); this.unplace(j.f);
    const E = this.SF && this.SF.ESCORT; if (!E) return true; const a = this.actors.get(characterId);
    if (why && E.rest(why) > 0) this.escorts.rest.set(characterId, this.wall() + E.rest(why));
    if (a && why && why !== 'claimed' && why !== 'dropped') this.sink(a, 'combat', { k: 'escort', ph: 'ended', msg: `${j.st.name} ${E.END[why] || 'has gone.'}` });
    return true;
  }
  /* a creature's blow lands on a traveller (creatureHitsFolk): true when they are gone (the creature turns away). A cry for help now and
     then; at no health left the escort fails ('slain': no rest to wait out). */
  private escortHurt(j: Journey, dmg: number, by: Blow | null): boolean {
    const E = this.SF.ESCORT, id = j.cid; if (this.escorts.journeys.get(id) !== j) return true;
    const r = E.hurt(j.st, dmg); j.fr.hp = j.st.hp; j.fr.lastHit = this.now / 1000;
    if (r.end) { this.folkSay(j.f, E.LINES.slain); this.escortEnd(id, 'slain'); return true; }
    if (dmg > 0 && this.tick % 40 < 20) this.folkSay(j.f, 'Help! Help me!');
    return false;
  }
  /* the character leaves the world: the journey is set down, to come back at their next entry (escortsSystem keeps it across a restart). A
     ghost or a journey that has run out is simply over. */
  private escortPark(a: Actor) {
    const j = this.escorts.journeys.get(a.characterId); if (!j) return; const E = this.SF && this.SF.ESCORT;
    if (E && !a.ghost && j.st.hp > 0 && this.wall() < j.st.deadline) this.escorts.parked.set(a.characterId, { st: JSON.parse(JSON.stringify(j.st)), at: this.wall(), realm: a.realmId });
    this.escortEnd(a.characterId, null);
  }
  /* the character is back: a journey parked within ten minutes steps out beside them, its time not having run meanwhile */
  private escortResume(a: Actor) {
    const pk = this.escorts.parked.get(a.characterId); if (!pk) return; this.escorts.parked.delete(a.characterId);
    const E = this.SF && this.SF.ESCORT; if (!E || pk.realm !== a.realmId || a.ghost || this.escorts.journeys.has(a.characterId)) return;
    const st = E.resume({ st: pk.st, at: pk.at }, this.wall()); if (!st) return;
    const j = this.escorts.begin(a.characterId, st, this.nextNid++, a.realmId, a.s.x, a.s.y, E.KINDS[st.kind].n, this.worldOf(a.realmId));
    this.place(j.f); this.folkSay(j.f, E.LINES.back);
    this.sink(a, 'combat', { k: 'escort', ph: 'back', msg: `${st.name} is waiting for you, bound for ${E.TOWNS[st.to].n}.` });
  }
  /* a ferry or a boat carried the character: the traveller sails with them */
  private escortCarry(a: Actor) {
    const j = this.escorts.journeys.get(a.characterId); if (!j) return;
    this.escorts.carry(j, this.worldOf(a.realmId), a.s.x, a.s.y); this.place(j.f);
  }
  /* the journeys on now in a realm, for escortsSystem's snapshot */
  escortRows(realmId: string): { cid: string; st: any }[] { const out: { cid: string; st: any }[] = []; for (const [cid, j] of this.escorts.journeys) if (j.f.realmId === realmId) out.push({ cid, st: j.st }); return out; }
  /* 2026-12-17 (AI audit stage 5, walkround.ts): a realm's walks round for escorted travellers and Hale: this tick's small budget
     (begun at the first walker of the tick) and the router, the game's own search on the townsfolk's ground (every door open as
     exported) narrowed to where a body can stand in the realm now, smoothed; tile centres, the goal itself last */
  private rounds = new Map<string, { tick: number; ctx: RoundCtx }>();
  private roundOf(realmId: string): RoundCtx {
    let r = this.rounds.get(realmId);
    if (!r) { r = { tick: -1, ctx: { now: 0, B: new RoundBudget(), route: (x0, y0, x1, y1, pad, nodes) => this.folkRoute(realmId, x0, y0, x1, y1, pad, nodes) } }; this.rounds.set(realmId, r); }
    if (r.tick !== this.tick) { r.tick = this.tick; r.ctx.B.begin(); }
    r.ctx.now = this.now; return r.ctx;
  }
  private folkRoute(realmId: string, x0: number, y0: number, x1: number, y1: number, pad: number, nodes: number): RoundSearch | null {
    if (!this.terrain || !this.creatureOpts) return null;
    const w = this.worldOf(realmId), G = groundOf(this.terrain.world), ok = (x: number, y: number) => COL.canStand(w, x + .5, y + .5);
    const [sx, sy] = G.snap(x0, y0), [gx, gy] = G.snap(x1, y1), W = G.w.W, H = G.w.H;
    const S = this.creatureOpts.sim.newSearch({ sx, sy, gx, gy, passable: (x: number, y: number) => G.passable(x, y) && ok(x, y), canStep: G.canStep, minCost: 1, maxNodes: nodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
    const r: RoundSearch = { status: 'running', expanded: 0, path: null, step: (n: number) => {
      if (r.status !== 'running') return r.status;
      const st = S.step(n); r.expanded = S.expanded;
      if (st === 'found' && S.path) { const p = smooth(S.path, (ax: number, ay: number, bx: number, by: number) => G.clear(ax, ay, bx, by) && ok(ax, ay) && ok(bx, by)).map(([x, y]: number[]) => [x + .5, y + .5] as [number, number]); p.push([x1, y1]); r.path = p; }
      return r.status = st === 'found' && !S.path ? 'failed' : st; } };
    return r;
  }
  private escortStep() {
    const SF = this.SF, E = SF.ESCORT, dt = MV.STEP, pace = SF.WALK * E.SPEED * MV.MOVE_SCALE, now = this.wall(), sec = this.tick % 20 === 9;
    for (const [id, j] of [...this.escorts.journeys]) {
      const a = this.actors.get(id); if (!a || !a.ch) { this.escortEnd(id, null); continue; }
      if (this.escorts.walk(j, a.s.x, a.s.y, this.worldOf(a.realmId), dt, pace, this.roundOf(a.realmId))) this.place(j.f);
      if (!sec) continue;
      if (a.ghost) { this.folkSay(j.f, E.LINES.bolt); this.escortEnd(id, 'lost'); continue; }
      const d = Math.hypot(j.f.s.x - a.s.x, j.f.s.y - a.s.y); j.far = d > E.LOST ? j.far + 1 : 0;
      let threat = false; const pop = this.populations.get(a.realmId), prot = pop ? pop.prot(j.f.s.x, j.f.s.y) : false;
      this.near(a.realmId, j.f.s.x, j.f.s.y, E.NERVE_R, b => { if (b.kind === 'creature') { const c = b as Creature; if (!c.dead && !c.pet && !c.summon && !c.practice && (c.d.temper === 'hostile' || c.d.temper === 'territorial')) {
        threat = true;   // UOR-1d: it goes for the traveller when they are the nearer of the two (unless they stand on protected ground)
        const dt2 = Math.hypot(c.s.x - j.f.s.x, c.s.y - j.f.s.y), dp = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y);
        if (pop && !prot && dt2 <= Math.max(2, c.d.aggro || 4) && (dt2 < dp || c.target === j.f.nid) && pop.los(c.s.x, c.s.y, j.f.s.x, j.f.s.y)) pop.lureFolk(c, j.f.nid, 3);
      } } });
      const r = E.tick(j.st, now, threat, j.far);
      if (r.line) { this.folkSay(j.f, r.line); this.sink(a, 'combat', { k: 'escort', ph: 'nerve', nerve: j.st.nerve, msg: `${j.st.name} is frightened (nerve ${j.st.nerve} of ${E.NERVE}). The fee shrinks.` }); }
      if (r.end) { this.folkSay(j.f, r.end === 'late' ? E.LINES.late : E.LINES.bolt); this.escortEnd(id, r.end); }
    }
  }
  guildsOf(realmId: string): Guilds { let G = this.guildBooks.get(realmId); if (!G) this.guildBooks.set(realmId, G = new Guilds()); return G; }
  /* what a player's public face carries: g (its guild) and ga (the abbreviation, unless the member hides it); nothing while it
     wears a borrowed name (Veiled Identity hides the guild as the classic incognito did) */
  private guildTag(a: Actor): { g?: number; ga?: string; bs?: 'o' | 'p'; sc?: string } {
    if (!a.characterId) return {};
    { const BB = this.bannerBooks.get(a.realmId), cs = BB && BB.carried(a.characterId); if (cs) { const side = BB!.sideOf(a.characterId, true);   // BW-06: a carrier is seen by everyone, its side too (it cannot hide)
      return Object.assign(this.guildTagOf(a), side ? { bs: BN.SIDE[side].short } : {}, { sc: cs.town }); } }
    if (a.mg && ((a.mg as Guise).disguise || (a.mg as Guise).form)) return {};
    return this.guildTagOf(a);
  }
  private guildTagOf(a: Actor): { g?: number; ga?: string; bs?: 'o' | 'p'; gd?: 1 } {
    const BB = this.bannerBooks.get(a.realmId), side = BB ? BB.sideOf(a.characterId) : null, bs: { bs?: 'o' | 'p'; gd?: 1 } = side ? { bs: BN.SIDE[side].short } : {};   // BW-04: [Oath] or [Pact]; hidden by a borrowed name as the guild is
    if (a.guide) bs.gd = 1;   // UOR-9c: a Greenhand guide's mark, hidden by a borrowed name as the guild is
    const G = this.guildBooks.get(a.realmId), g = G && G.of(a.characterId); if (!g) return bs;
    const m = G!.member(g, a.characterId); return Object.assign(m && m.show ? { g: g.id, ga: g.abbr } : { g: g.id }, bs);
  }
  /* the gateway: does this character's next write carry its realm's guild row (a founding not yet in the database)? */
  guildDue(characterId: string): boolean { for (const G of this.guildBooks.values()) if (G.pendingFor(characterId)) return true; return false; }
  /* review (atomic swearing): does this character's next write carry its realm's banner row (war marks spent on a sworn piece that
     the database does not hold yet)? Then the row and the piece go in one transaction, as a founding's gold and guild row do. */
  bannerDue(characterId: string): boolean { for (const BB of this.bannerBooks.values()) if (BB.heldFor(characterId)) return true; return false; }
  bannerWritten(characterId: string, ok: boolean) { for (const BB of this.bannerBooks.values()) { if (ok) BB.heldWritten(characterId); else BB.heldFailed(characterId); } }
  /* that write committed: the guild is real; its members are told */
  guildSaved(characterId: string) {
    for (const [realmId, G] of this.guildBooks) for (const g of G.settled(characterId)) this.guildTell(realmId, g);
  }
  private guildOnline = (id: string) => this.actors.has(id);
  /* the character's own page: its guild (or none) */
  sendGuild(characterId: string, msg?: string) {
    const a = this.actors.get(characterId); if (!a || a.kind !== 'player') return;
    const G = this.guildsOf(a.realmId), g = G.of(characterId);
    this.sink(a, 'combat', Object.assign({ k: 'guild', g: g ? G.view(g, characterId, this.guildOnline) : null }, msg ? { msg } : {}));
  }
  /* every member in the world hears the guild as it is now; skip: one who is told separately */
  private guildTell(realmId: string, g: Guild, msg?: string, skip?: string) {
    const G = this.guildsOf(realmId);
    for (const m of g.members) { if (m.id === skip) continue; const o = this.actors.get(m.id); if (o && o.realmId === realmId) this.sink(o, 'combat', Object.assign({ k: 'guild', g: G.view(g, m.id, this.guildOnline) }, msg ? { msg } : {})); }
  }
  /* someone's guild changed: everyone in view redraws its name (and the law's colours) */
  private guildRetag(characterId: string) { const a = this.actors.get(characterId); if (a && a.kind === 'player') this.event(a.realmId, a.s.x, a.s.y, Object.assign({ k: 'gtag', t: a.nid }, this.guildTag(a))); }
  private lastCharter: { id: number; name: string; abbr: string } | null = null;
  /* counter { op: 'charter', name, abbr } at a bank: pay GUILD.foundCost (the bank's gold first, then the pack's) and found the guild.
     The gold and the guild row go to the database in one transaction (the gateway's write carries 'guilds' while guildDue). */
  private guildCharter(a: Actor, k: Keeper, cmd: CounterCmd): string | null {
    if (k.post.kind !== 'bank') return 'Guild charters are registered at a bank.';
    if (!this.guildsLive) return 'The guild registry is closed on this server.';
    if (this.charterBlocked(a.characterId)) return 'Finish saving your last trade first, then try again.';
    const G = this.guildsOf(a.realmId), r = G.foundRefusal(a.characterId, cmd.name, cmd.abbr); if ('why' in r) return r.why;
    { const BB = this.bannerOf(a.realmId), rec = BB.members.get(a.characterId); if (rec && rec.resignAt !== null) return 'You are leaving your side. Found a guild once your oath has run out.'; }   // BW-03: never a sworn character in a guild of no side
    const SF = this.SF, ch = a.ch, cost = GUILD.foundCost, bank = ch.bank ? SF.count(ch.bank, 'gold') : 0, pack = SF.count(ch.pack, 'gold');
    if (bank + pack < cost) return `A guild charter costs ${cost} gold, from your bank or your pack.`;
    const fromBank = Math.min(bank, cost), fromPack = cost - fromBank;
    if ((fromBank && !SF.removeQty(ch.bank, 'gold', fromBank)) || (fromPack && !SF.removeQty(ch.pack, 'gold', fromPack))) throw new Error('charter: counted gold could not be taken');   // put back by World.command
    const g = G.found({ id: a.characterId, name: a.info.name }, r.name, r.abbr, Date.now()); this.guildMade = { realmId: a.realmId, g };
    try {
      this.lastCharter = { id: g.id, name: g.name, abbr: g.abbr };
      this.inventoryChanged(a, true);
      this.sink(a, 'counter', Object.assign(this.counterView(a, k), { say: GUILD_LINES.founded(g.name, g.abbr) }));
      this.sendGuild(a.characterId, GUILD_LINES.founded(g.name, g.abbr)); this.guildRetag(a.characterId);
      { const BB = this.bannerOf(a.realmId), rec = BB.members.get(a.characterId); if (rec && !BN.resigning(rec, Date.now())) { BB.enlist(g.id, rec.side); rec.guild = g.id; this.sendBanner(a.characterId); } }   // BW-03: a sworn founder's guild is sworn to its side (saved with the guild's own row write and the next world save)
      this.onTrade({ characterId: a.characterId, op: 'charter', keeper: k.post.key, itemDef: 'guild:' + g.abbr, gold: -cost });
      this.stats.guildsFounded++; this.questHappened(a, { type: 'guild', op: 'join' });   // Stage 8: founding counts as joining (The Roll of Guilds)
    } catch (e) { G.unfound(g); this.bannerOf(a.realmId).prune(x => G.byId.has(x)); this.guildMade = null; throw e; }   // the gold comes back with the snapshot; the guild must not stay (nor its oath, BW-03)
    return null;
  }
  guild(characterId: string, p: GuildCmd): string | null {
    const a = this.actors.get(characterId); if (!a || a.kind !== 'player' || !a.ch) return 'Guilds are not available.';
    const G = this.guildsOf(a.realmId), mine = G.of(characterId), now = Date.now(), name = a.info.name;
    const master = () => !mine ? 'You are not in a guild.' : G.member(mine, characterId)!.rank !== 'master' ? 'Only the guildmaster can do that.' : null;
    switch (p.op) {
      case 'view': this.sendGuild(characterId); return null;
      case 'dir': { const cd = this.guildCds.get('dir|' + characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment.'; this.guildCds.set('dir|' + characterId, this.now + 1); this.sink(a, 'combat', { k: 'gdir', list: G.directory() }); this.questHappened(a, { type: 'guild', op: 'roll' }); return null; }   // Stage 8: The Roll of Guilds
      case 'invite': {
        const b = p.nid !== undefined ? this.byNid.get(p.nid) : undefined;
        if (!b || b.kind !== 'player' || b === a || b.realmId !== a.realmId || !a.known.has(b) || !b.ch) return 'Choose another player to invite.';
        const why = G.inviteRefusal(mine, characterId, b.characterId); if (why) return why;
        const bw = this.bannerJoinRefusal(b, mine!); if (bw) return `${this.tradeName(b)} cannot join your guild: ${BANNER_WHY.they[bw]}`;   // BW-03: a sworn guild takes no Greenhand and no one sworn elsewhere
        if (!b.viewing) return `${this.tradeName(b)} cannot answer right now.`;
        const cd = this.guildCds.get(characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment before you invite again.';
        this.guildCds.set(characterId, this.now + GUILD.inviteCd);
        this.sink(a, 'combat', { k: 'guild', g: G.view(mine!, characterId, this.guildOnline), msg: GUILD_LINES.invited(this.tradeName(b)) });
        const held = G.invites.get(b.characterId); if (held && held.until >= this.now && held.from !== characterId) return `${this.tradeName(b)} is considering another invitation.`;   // never replaced while it stands
        if (ignoresOf(b.ignores, characterId)) return null;   // ignored: the invitation goes nowhere, and nobody is told (MP-08a)
        G.invites.set(b.characterId, { guild: mine!.id, from: characterId, fromName: this.tradeName(a), to: b.characterId, until: this.now + GUILD.inviteFor });
        const gs = this.bannerOf(a.realmId).guildSide(mine!.id);   // BW-03: joining a sworn guild swears you to its side: the invitation says so
        this.sink(b, 'combat', Object.assign({ k: 'ginvite', from: a.nid, name: this.tradeName(a), guild: mine!.name, abbr: mine!.abbr, until: GUILD.inviteFor, msg: GUILD_LINES.invitedYou(this.tradeName(a), mine!.name) + (gs ? ` The guild is sworn to the ${BN.SIDE[gs].name}: joining swears you to it, its enemies may kill you anywhere, and leaving takes 7 days.` : '') }, gs ? { side: gs } : {}));
        return null;
      }
      case 'accept': case 'decline': {
        const inv = G.invites.get(characterId); G.invites.delete(characterId);
        if (!inv || inv.until < this.now) return 'Nobody is inviting you to a guild.';
        const g = G.byId.get(inv.guild), from = this.actors.get(inv.from);
        if (p.op === 'decline') { if (from && g) this.sink(from, 'combat', { k: 'guild', g: G.view(g, inv.from, this.guildOnline), msg: GUILD_LINES.declined(this.tradeName(a)) }); return null; }   // the name the inviter saw
        if (!g) return 'That guild is no more.';
        const inviter = G.member(g, inv.from); if (!inviter || inviter.rank === 'member') return 'That invitation is no longer good.';   // the inviter left the guild or lost the right to invite
        const bw = this.bannerJoinRefusal(a, g); if (bw) return BANNER_WHY.you[bw];   // BW-03
        const why = G.join(g, { id: characterId, name }, now); if (why) return why;
        this.stats.guildJoins++; this.questHappened(a, { type: 'guild', op: 'join' });   // Stage 8: The Roll of Guilds
        this.bannerJoined(a, g);   // BW-03: joining a sworn guild swears you to its side
        this.guildTell(a.realmId, g, GUILD_LINES.joined(name), characterId);
        this.sendGuild(characterId, GUILD_LINES.youJoined(g.name)); this.guildRetag(characterId);
        return null;
      }
      case 'resign': {
        if (!mine) return 'You are not in a guild.';
        if (mine.pending === characterId) return 'Your charter is still being sealed. Try again in a moment.';
        return this.guildDrop(a.realmId, mine, characterId, 'resigned');
      }
      case 'remove': {
        if (!mine) return 'You are not in a guild.';
        const why = G.removeRefusal(mine, characterId, p.id!); if (why) return why;
        if (mine.pending === p.id) return 'The founder cannot be removed before the charter is sealed.';
        return this.guildDrop(a.realmId, mine, p.id!, 'removed');
      }
      case 'rank': {
        if (!mine || !isRank(p.rank)) return 'You are not in a guild.';
        const t = G.member(mine, p.id!); const why = G.setRank(mine, characterId, p.id!, p.rank); if (why) return why;
        this.guildTell(a.realmId, mine, p.rank === 'master' ? GUILD_LINES.master(t!.name) : GUILD_LINES.rank(t!.name, p.rank));
        return null;
      }
      case 'title': {
        if (!mine) return 'You are not in a guild.';
        const t = G.member(mine, p.id!), title = cleanTitle(p.title); const why = G.setTitle(mine, characterId, p.id!, title); if (why) return why;
        this.guildTell(a.realmId, mine, GUILD_LINES.title(t!.name, title)); return null;
      }
      case 'charter': { const no = master(); if (no) return no; mine!.charter = cleanCharter(p.text); this.guildTell(a.realmId, mine!, GUILD_LINES.charter); return null; }
      case 'show': {
        if (!mine) return 'You are not in a guild.';
        G.member(mine, characterId)!.show = !!p.on; this.sendGuild(characterId, p.on ? GUILD_LINES.showOn : GUILD_LINES.showOff); this.guildRetag(characterId); return null;
      }
      case 'declare': case 'answer': case 'withdraw': case 'end': {
        const no = master(); if (no) return no;
        const dcd = this.guildCds.get('dip|' + characterId) ?? -1e9; if (this.now < dcd) return 'Wait a moment before you send another word to a guild.';
        this.guildCds.set('dip|' + characterId, this.now + GUILD.dipCd);
        const other = G.byId.get(p.g!), k = p.k as RelKind;
        if (k === 'ally' && (p.op === 'declare' || (p.op === 'answer' && p.yes)) && other && BN.enemies(this.bannerOf(a.realmId).guildSide(mine!.id), this.bannerOf(a.realmId).guildSide(other.id))) return 'A guild cannot ally with a guild sworn to the other side.';   // BW-03
        if (p.op === 'declare') {
          const r = G.offer(mine!, other, k, now); if ('why' in r) return r.why;
          if (r.done === 'accepted') this.guildRelated(a.realmId, mine!, other!, k);
          else { this.guildTell(a.realmId, mine!, k === 'war' ? GUILD_LINES.warOffer(other!.name) : GUILD_LINES.allyOffer(other!.name)); this.guildTell(a.realmId, other!, k === 'war' ? GUILD_LINES.warOffered(mine!.name) : GUILD_LINES.allyOffered(mine!.name)); }
          return null;
        }
        if (p.op === 'answer') {
          const why = G.answer(mine!, other, k, !!p.yes); if (why) return why;
          if (p.yes) this.guildRelated(a.realmId, mine!, other!, k);
          else { this.guildTell(a.realmId, other!, GUILD_LINES.refusedOffer(mine!.name, k)); this.guildTell(a.realmId, mine!); }
          return null;
        }
        if (p.op === 'withdraw') { const why = G.withdraw(mine!, other, k); if (why) return why; this.guildTell(a.realmId, mine!, GUILD_LINES.withdrawn(other!.name, k)); this.guildTell(a.realmId, other!); return null; }
        const why = G.end(mine!, other, k, now); if (why) return why;
        if (k === 'war') this.stats.guildWarsEnded++;
        this.guildTell(a.realmId, mine!, k === 'war' ? GUILD_LINES.peace(other!.name) : GUILD_LINES.allyEnd(other!.name));
        this.guildTell(a.realmId, other!, k === 'war' ? GUILD_LINES.peace(mine!.name) : GUILD_LINES.allyEnd(mine!.name));
        return null;
      }
    }
    return 'Unknown guild command.';
  }
  /* two guilds now stand at war or allied: both are told (their pages recolour the names they see from the view) */
  private guildRelated(realmId: string, a: Guild, b: Guild, k: RelKind) {
    if (k === 'war') { this.stats.guildWars++; const rl = this.folk.get(realmId)?.roadlife; if (rl) rl.addNews({ k: 'war', a: b.name, b: a.name }); }   // Living World part 2: the criers call it (b declared, a accepted)
    this.guildTell(realmId, a, k === 'war' ? GUILD_LINES.atWar(b.name) : GUILD_LINES.allied(b.name));
    this.guildTell(realmId, b, k === 'war' ? GUILD_LINES.atWar(a.name) : GUILD_LINES.allied(a.name));
  }
  /* a member leaves: told, the guild told (a new master named), the name redrawn; the last one out ends the guild */
  private guildDrop(realmId: string, g: Guild, id: string, how: 'resigned' | 'removed'): null {
    const G = this.guildsOf(realmId), m = G.member(g, id)!, rels = G.relationsOf(g.id), r = G.leave(g, id);
    const o = this.actors.get(id);
    { const BB = this.bannerOf(realmId), rec = BB.members.get(id); if (rec && rec.guild === g.id && BB.resign(id)) { if (o) this.sendBanner(id, BN.LINES.resign(rec.side, BN.days(BN.CFG.resignMs))); this.bannerSave(); }   // BW-03: leaving a sworn guild is leaving its side (after the 7 days)
      if (r.ended && BB.guilds.has(g.id)) { BB.unenlist(g.id); this.bannerSave(); } }
    if (o) this.sink(o, 'combat', { k: 'guild', g: null, msg: how === 'removed' ? GUILD_LINES.youRemoved(g.name) : GUILD_LINES.youResigned(g.name) });
    this.guildRetag(id);
    if (r.ended) { this.stats.guildsEnded++; for (const x of rels) { const og = G.byId.get(x.id); if (og) this.guildTell(realmId, og, GUILD_LINES.ended(g.name)); } return null; }
    this.guildTell(realmId, g, (how === 'removed' ? GUILD_LINES.removed(m.name) : GUILD_LINES.resigned(m.name)) + (r.newMaster ? ' ' + GUILD_LINES.master(r.newMaster.name) : ''));
    return null;
  }
  /* the character left the world: invitations from or to it lapse; members still in the world see it as away */
  private guildGone(a: Actor) {
    const G = this.guildBooks.get(a.realmId); if (!G) return;
    G.invites.delete(a.characterId); this.guildCds.delete(a.characterId); this.guildCds.delete('dir|' + a.characterId); this.guildCds.delete('dip|' + a.characterId);
    for (const [to, inv] of G.invites) if (inv.from === a.characterId) G.invites.delete(to);
  }
  /* ---------- BW-03 / BW-04, the banner war (server/src/world/banner.ts; shared/banner.js; docs/design/BANNER_WAR.md) ---------- */
  bannerOf(realmId: string): Banner {
    let B = this.bannerBooks.get(realmId); if (B) return B;
    this.bannerBooks.set(realmId, B = new Banner());
    /* the banner stones, exported with the world (BW-02 places them in the strongholds); none yet: nobody can swear */
    const st = this.res && (this.res as any).banner && Array.isArray((this.res as any).banner.stones) ? (this.res as any).banner.stones : [];
    B.stones = st.filter((x: any) => x && BN.isSide(x.side) && Number.isFinite(x.x) && Number.isFinite(x.y)).map((x: any): Stone => ({ side: x.side, x: x.x, y: x.y, sect: Number.isSafeInteger(x.sect) ? x.sect : 0 }));
    const bw = this.res && (this.res as any).banner, sect = (x: any) => Number.isSafeInteger(x.sect) ? x.sect : 0;   // BW-06: where standards stand and turn
    B.plinths = (bw && Array.isArray(bw.plinths) ? bw.plinths : []).filter((x: any) => x && BN.isSide(x.side) && Number.isFinite(x.x) && Number.isFinite(x.y)).map((x: any): Stone => ({ side: x.side, x: x.x, y: x.y, sect: sect(x) }));
    B.pedestals = (bw && Array.isArray(bw.pedestals) ? bw.pedestals : []).filter((x: any) => x && BN.TOWNS.includes(x.town) && Number.isFinite(x.x) && Number.isFinite(x.y)).map((x: any) => ({ town: x.town, x: x.x, y: x.y, sect: sect(x) }));
    return B;
  }
  /* write the banner row now (a swearing or a resignation): Living writes what changed, in its turn in the save queue */
  private bannerSave() { const l = this.living; if (l && l.save) void l.save().then(() => l.save!()).catch(() => {}); }   // a save already under way may have taken its snapshot before the change: one more after it
  /* the delete refusal: is this character sworn, resigning or lingering in any realm right now? */
  bannerHolds(characterId: string): boolean { for (const B of this.bannerBooks.values()) if (B.holds(characterId)) return true; return false; }
  /* the character's own banner page */
  sendBanner(characterId: string, msg?: string, extra?: Record<string, unknown>) {
    const a = this.actors.get(characterId); if (!a || a.kind !== 'player') return;
    this.sink(a, 'combat', Object.assign({ k: 'banner', b: this.bannerOf(a.realmId).view(characterId, a.info.body === 'female') }, extra || {}, msg ? { msg } : {}));
  }
  private bannerRetag(id: string) { this.guildRetag(id); }
  /* why this character may not be (or become) sworn to `side` as a guild member: null, or a key of BANNER_WHY */
  private bannerCannot(a: Actor, side: 'oath' | 'pact'): keyof typeof BANNER_WHY.you | null {
    const BB = this.bannerOf(a.realmId), mine = BB.sideOf(a.characterId);
    if (mine) return mine === side ? null : 'side';
    if (BB.members.has(a.characterId)) return 'rejoin';   // its window is over and the law still lingers: never revived, never another side
    if (GH.active(a.gh)) return 'greenhand';
    if (BB.accountSworn(a.accountId, a.characterId)) return 'account';
    if (BB.rejoinLeft(a.characterId) > 0) return 'rejoin';
    return null;
  }
  /* may `a` join guild g? (a sworn guild: its side's rules and the balance; a guild of no side: never a sworn character) */
  private bannerJoinRefusal(a: Actor, g: Guild): keyof typeof BANNER_WHY.you | null {
    const BB = this.bannerOf(a.realmId), side = BB.guildSide(g.id);
    if (!side) return BB.sideOf(a.characterId) ? 'sworn' : null;
    const no = this.bannerCannot(a, side); if (no) return no;
    if (!BB.sideOf(a.characterId) && BN.balanceRefusal(BB.counts(), side, 1)) return 'balance';
    return null;
  }
  /* `a` joined guild g (or g swore while `a` was in it): sworn to g's side, or its resignation called off */
  private bannerJoined(a: Actor, g: Guild, quiet = false) {
    const BB = this.bannerOf(a.realmId), side = BB.guildSide(g.id); if (!side) return;
    const rec = BB.members.get(a.characterId);
    if (rec && (rec.side !== side || !BB.sideOf(a.characterId))) return;   // never revive a record of the other side, or one whose window is over
    if (rec) { rec.guild = g.id; rec.resignAt = null; } else if (!BB.swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, side, g.id)) return;
    if (quiet) this.bannerNews.set(a.characterId, BN.LINES.joinedSide(side)); else { this.sendBanner(a.characterId, BN.LINES.joinedSide(side)); this.bannerRetag(a.characterId); }
    this.bannerSave();
  }
  private bannerNews = new Map<string, string>();   // what a character entering the world is told once its page is ready (welcomeBanner)
  /* the gateway, after the welcome: the character's standing, and what changed while it was away */
  welcomeBanner(characterId: string) { const msg = this.bannerNews.get(characterId); this.bannerNews.delete(characterId); this.sendBanner(characterId, msg); }
  /* the character comes into the world: its record learns its name; a member of a guild that swore while it was away follows the
     guild now, or is removed from it (a Greenhand, another character of its account sworn, the rejoin wait, the other side) */
  private bannerEnter(a: Actor) {
    if (!a.characterId) return;
    const BB = this.bannerOf(a.realmId), rec = BB.members.get(a.characterId); if (rec) rec.name = a.info.name.slice(0, 40);
    BB.entered.set(a.characterId, BB.now());   // BW-05: a kill on someone who has only just come in counts for nothing
    const G = this.guildBooks.get(a.realmId), g = G && G.of(a.characterId), side = g ? BB.guildSide(g.id) : null;
    if (!g || !side || (rec && rec.guild === g.id && !rec.resignAt)) return;
    const no = this.bannerCannot(a, side);
    if (no) { if (g.pending === a.characterId) return; this.guildDrop(a.realmId, g, a.characterId, 'removed'); this.bannerNews.set(a.characterId, BN.LINES.dropped('You', BANNER_WHY.short[no])); return; }
    this.bannerJoined(a, g, true);
  }
  private bannerStep() {
    for (const id of [...this.wearyPc]) { const a = this.actors.get(id); if (!a || !a.ch) { this.wearyPc.delete(id); continue; }   // BW-04: war-weariness over
      if (Date.now() < BN.wearyUntilOf(a.ch)) continue; this.wearyPc.delete(id);
      const back = BN.wearyRestore(a.ch, Date.now(), this.SF ? this.SF.SKILL_CAP : undefined, this.SF ? this.SF.SKILL_MAX : undefined); a.dirty = true; this.learned(a, back as Learned[]); this.sendBanner(id, BN.LINES.wearyEnd, { weary: 0 }); this.stats.wearyEnded++; }
    for (const [realmId, BB] of this.bannerBooks) for (const m of BB.expire()) { const o = this.actors.get(m.id); if (o && o.realmId === realmId) { this.sendBanner(m.id, BN.LINES.left(m.side)); this.bannerRetag(m.id); } }
    for (const [id, ask] of this.bannerAsks) if (ask.until < this.now) this.bannerAsks.delete(id);
    for (const [realmId, BB] of this.bannerBooks) {
      if (this.tick % 1200 === 37) { BB.atrophy();   // BW-05: once a minute is plenty for a daily decay
        for (const c of this.actors.values()) if (c.realmId === realmId && c.viewing && c.bwAddr && c.accountId) BB.noteAddress(c.accountId, c.bwAddr);   // a session that stays on keeps its address fresh (review M6)
        for (const [id, t] of this.stdLock) if (t <= BB.now()) this.stdLock.delete(id); }
      /* BW-06: a carrier who is no longer connected (the logout linger), stands under a roof, or is no longer sworn gives the standard
         back; then the timers (the hour's carry, the day's turning) */
      for (const st of BB.standards.values()) {
        if (st.state !== 'carried') continue;
        const c = st.carrier ? this.actors.get(st.carrier) : undefined;
        if (!c || c.realmId !== realmId || c.ghost || !BB.sideOf(c.characterId)) { const who = st.carrier; this.stdNews(realmId, BB.giveBack(st)); if (who) this.bannerRetag(who); continue; }
        const h = houseAtPoint(this.housesOf(realmId).values(), c.s.x, c.s.y); if (h) this.houseEject(h, c, 'No roof hides a town\'s standard.');   // a backstop: houseWalk puts a bearer out at once
      }
      const carriers: string[] = []; for (const st of BB.standards.values()) if (st.state === 'carried' && st.carrier) carriers.push(st.carrier);
      for (const n of BB.standardsStep()) this.stdNews(realmId, n);
      for (const id of carriers) if (!BB.carried(id)) this.bannerRetag(id);
      /* BW-07: the offices' days (elections, guards' upkeep) and the hired guards in step with the held towns */
      const news = BB.officesStep(); for (const n of news) this.officeNews(realmId, BB, n);
      if (news.length) this.bannerSave();
      this.bannerGuardsSync(realmId);
    }
  }
  /* BW-04 (design §10): a sworn character killed by an enemy (its blow, its pet's or summon's, its spell, field, flask or trap: `from`
     answers for all of them) or by its own hand (its own flask or spell) loses a third of every skill for 20 minutes of real time (so
     does one who dies to anything while an enemy harmed it in the last two minutes). The
     full values ride in the skill records ({ v, wf, wu }), so the penalty is saved with the skills in the death's own write and a
     restart neither clears nor doubles it (shared/banner.js wearyApply / wearyRestore). Not on death to creatures, the unsworn or one's
     own side. */
  private wearyPc = new Set<string>();
  private bannerWeary(a: Actor, by: string, from?: Actor | null) {
    if (!a.ch || !a.characterId) return; const BB = this.bannerBooks.get(a.realmId); if (!BB || !BB.sideOf(a.characterId, true)) return;
    /* own hand: no one answers for the blow and the cause is the character's own flask or spell (never a killer's name: `by` is
       a name when someone answers for it). An enemy: the one who answers for the last blow, or any enemy who harmed it in the law's
       aggression window (so dying to poison, a field or a creature in the middle of the fight is no way out). */
    const self = from === a || (!from && (by === 'own flask' || by === 'own spell'));
    let enemy = !!(from && from !== a && from.characterId && BB.enemies(a.characterId, from.characterId));
    if (!enemy && a.harm) for (const [id, t] of a.harm) if (this.now - t <= LAWC.DEFAULTS.aggression && BB.enemies(a.characterId, id)) { enemy = true; break; }
    if (!self && !enemy) return;
    const until = Date.now() + BN.CFG.wearyMs, out = BN.wearyApply(a.ch, until);
    this.wearyPc.add(a.characterId); a.dirty = true; this.stats.wearied++;
    if (out.length) this.learned(a, out as Learned[]);
    this.sendBanner(a.characterId, BN.LINES.weary, { weary: Math.round(BN.CFG.wearyMs / 1000) });
  }
  /* ---------- BW-05: kill points, war marks and the anti-farm rules (design §5, §9, §11) ----------
     A sworn character's death to an enemy moves points: the enemy who struck it down (its blow, pet, spell, field, flask or trap:
     `from`), or, when no character did (a creature, poison), the enemy who did it the most harm in the last two minutes. The kill
     counts only when the two accounts were never seen on one address in the last day (the hashed address, never kept in the clear;
     such a kill goes in the economy journal as banner.farm for a Game Master), the victim did not give that account points in the
     last 3 hours, the killer's side did at least half of the victim's damage in those two minutes, and the victim had been in the
     world 2 minutes. Marks (40 a point, none from a victim in deficit) are written to the economy journal (banner.marks). */
  bannerAddress(characterId: string, ip: string) {
    const a = this.actors.get(characterId); if (!a || !a.accountId || !ip) return;
    const h = addrKey(ip); a.bwAddr = h;   // kept on the actor (in memory) so a long session is noted again (bannerStep)
    this.bannerOf(a.realmId).noteAddress(a.accountId, h);
  }
  private bannerFall(a: Actor, from?: Actor | null) {
    const BB = this.bannerBooks.get(a.realmId); if (!BB || !a.characterId) return;
    { const st = BB.carried(a.characterId); if (st) { this.stdNews(a.realmId, BB.drop(st, { x: a.s.x, y: a.s.y, sect: BW_FLOOR }), a); this.bannerRetag(a.characterId); } }   // BW-06: the standard falls with its bearer
    const vs = BB.sideOf(a.characterId), log = a.bwLog; a.bwLog = undefined; if (!vs) return;
    const now = BB.now(), sideOf = (id: string) => BB.sideOf(id);
    const kid = from && from !== a && from.characterId && BN.enemies(vs, BB.sideOf(from.characterId)) ? from.characterId : BN.topEnemy(log, vs, sideOf, now);
    const k = kid ? BB.members.get(kid) : undefined, v = BB.members.get(a.characterId); if (!k || !v || !kid) return;
    const why = BN.killCounts({ sameAddress: BB.sameAddress(k.acc, v.acc), recent: v.rec, killerAcc: k.acc, killerShare: BN.fightShare(log, k.side, sideOf, now, vs), victimIn: now - (BB.entered.get(a.characterId) ?? now) }, now);
    const ko = this.actors.get(kid), kname = ko ? shownName(ko.mg as Guise, ko.info.name) : k.name;
    if (why) {
      this.stats.bannerKillsVoid++;
      if (why === 'address' && this.ledger) this.ledger.ground(a.realmId, { op: 'banner.farm', detail: { killer: kid, victim: a.characterId, why } });   // for a Game Master's eye
      if (ko && ko.realmId === a.realmId) this.sendBanner(kid, BN.LINES.noPoints[why]);
      return;
    }
    const r = BB.kill(kid, a.characterId); if (!r) return;
    this.stats.bannerKills++;
    if ((r.marks || r.tithe) && this.ledger) this.ledger.ground(a.realmId, { op: 'banner.marks', detail: { to: kid, marks: r.marks, tithe: r.tithe, kp: r.gain, victim: a.characterId, side: k.side } });   // BW-07: the tithe went to the treasury
    if (ko && ko.realmId === a.realmId) this.sendBanner(kid, BN.LINES.kill(shownName(a.mg as Guise, a.info.name), r.gain, r.marks));
    this.sendBanner(a.characterId, BN.LINES.killed(kname, r.gain));
  }

  /* ---------- BW-06: the town standards (design §7) ----------
     A standard is not an item: it is a state in the realm's banner row (banner.ts). Steal it from its pedestal, or from an enemy's
     plinth, with thief { op: 'steal', standard } (Stealing 80.0, a second standing still, the theft check; a failure reveals the thief
     and the realm hears of it). Its bearer cannot hide, move unseen, wear a borrowed name or face, be veiled, recall, gate, blink or use
     a rune, and gives it back by leaving the world (the logout linger included), going under a roof, or letting its hour run out.
     The bearer's death drops it; any sworn character may take it up (banner { op: 'take' }). banner { op: 'place' } sets it on the
     bearer's side's plinth (it turns a day) or, once turned, on its town's pedestal: the town is held three days and the side's
     treasury earns 10,000 marks. Every move is told over the realm (combat { k: 'standards', list, msg }: msg to the sworn). */
  stdCarrier(a: Actor | null | undefined): string | null { if (!a || !a.characterId) return null; const BB = this.bannerBooks.get(a.realmId), st = BB && BB.carried(a.characterId); return st ? st.town : null; }
  /* for the systems still to come (ships, mounts): may this character board or mount? */
  standardBound(characterId: string): boolean { const a = this.actors.get(characterId); return !!this.stdCarrier(a); }
  private stdNews(realmId: string, n: StdNews, who?: Actor) {
    const BB = this.bannerOf(realmId), T = BN.TOWN_NAME[n.town] || n.town, side = (n.side ?? null) as 'oath' | 'pact' | null, name = who ? shownName(who.mg as Guise, who.info.name) : 'Someone';
    const msg = n.k === 'stolen' ? (side ? BN.LINES.stolen(T, name, side) + ' ' + BN.LINES.toward(T, side) : '') : n.k === 'picked' ? BN.LINES.picked(T, name) : n.k === 'dropped' ? BN.LINES.fell(T)
      : n.k === 'plinth' && side ? BN.LINES.plinth(T, side) : n.k === 'turned' && side ? BN.LINES.turned(T, side) : n.k === 'captured' && side ? BN.LINES.captured(T, side) : n.k === 'rescued' ? BN.LINES.rescued(T) : BN.LINES.returned(T);
    this.stats.standardMoves++; if (n.k === 'captured') this.stats.townsTaken++;
    const list = BB.standardsView();
    for (const v of this.actors.values()) if (v.kind === 'player' && v.realmId === realmId && v.viewing) this.sink(v, 'combat', Object.assign({ k: 'standards', list }, msg && BB.sideOf(v.characterId) ? { msg } : {}));
    if (n.k === 'captured' || n.k === 'plinth' || n.k === 'rescued' || n.k === 'turned') this.bannerSave();   // written at once (design §12)
    if (n.k === 'captured') this.bannerGuardsSync(realmId);   // the old holder's guards go at once
    if (n.k === 'captured' && this.ledger && side) this.ledger.ground(realmId, { op: 'banner.capture', detail: { town: n.town, side, marks: BN.CFG.captureMarks, treasury: BB.treasury[side] } });
  }
  /* ---------- BW-07 / BW-08: offices, the quartermaster and the side's healer (design §8, §9) ----------
     Done at your side's banner stone in its stronghold, or at the pedestal of a town your side holds (the town's offices there):
       stand / vote { id }: the commander's election (rank 6 and up; banner.ts officesStep runs the days); tithe { pct }: the
       commander's share of the side's war marks for its treasury; proclaim { text }: the commander's line to every sworn member of
       the side in the world, once an hour; appoint { town, office, to? }: the commander names (or, without `to`, removes) a held
       town's sheriff or steward; hire / fire { town }: the sheriff (or commander) hires a guard of the side for that standard from
       the treasury (upkeep daily) or sends one home; tax { town, pct }: the steward (or commander) sets the town's tax on shop sales;
       gear { item }: the quartermaster swears one of your pieces to your side for 21 days, for war marks (kept at death, side only,
       rank caps); heal: the side's healer restores your ghost (stone only). Treasury and marks moves are journaled (gold 0). */
  private bannerOffice(a: Actor, BB: Banner, p: BannerCmd): string | null {
    const id = a.characterId, rec = BB.active(id);
    if (p.op === 'heal') return this.bannerHeal(a, BB);
    if (!rec) return 'Only a sworn member of a side, not leaving it, may do that.';
    if (a.ghost) return 'Ghosts cannot do that.';
    const side = rec.side, sect = BW_FLOOR, atStone = BB.stoneNear(side, a.s.x, a.s.y, sect);
    const ped = atStone ? null : BB.pedestalNear(a.s.x, a.s.y, sect, BANNER.reach), atTown = !!ped && BB.standard(ped.town)?.holder === side;
    if (!atStone && !atTown) return `Stand at the banner stone in ${BN.SIDE[side].stronghold}, or at the standard of a town your side holds.`;
    /* review: at a held town's standard only that town's own offices and the quartermaster; the side's own business is at its stone */
    if (!atStone && (['stand', 'vote', 'tithe', 'proclaim'].includes(p.op) || (['appoint', 'hire', 'fire', 'tax'].includes(p.op) && p.town !== ped!.town))) return `Do that at the banner stone in ${BN.SIDE[side].stronghold}${p.town ? ' or at that town\'s standard' : ''}.`;
    const realmId = a.realmId, journal = (op: string, detail: Record<string, unknown>) => { if (this.ledger) this.ledger.ground(realmId, { op, detail: Object.assign({ by: id, side }, detail) }); };
    let why: string | null = null, msg: string | undefined;
    switch (p.op) {
      case 'stand': why = BB.stand(id); msg = BN.LINES.stood(side); break;
      case 'vote': { const c = typeof p.id === 'string' ? p.id : ''; why = BB.vote(id, c); msg = BN.LINES.voted(BB.members.get(c)?.name || 'them'); break; }
      case 'tithe': why = BB.setTithe(id, p.pct as number); if (!why) { msg = BN.LINES.tithe(p.pct as number); journal('banner.tithe', { pct: p.pct }); this.sideTell(realmId, side, msg); } break;
      case 'proclaim': {
        const text = BN.cleanLine(p.text); if (!text) return 'Say something.';
        why = BB.proclaim(id); if (!why) { this.sideTell(realmId, side, `${BN.SIDE[side].name}, from your commander ${rec.name}: ${text}`, id); msg = 'The side hears you.'; journal('banner.proclaim', { text }); } break;
      }
      case 'appoint': {
        const town = p.town || '', office = p.office === 'steward' ? 'steward' : 'sheriff';
        let to: string | null = null;
        if (p.to !== undefined) { const b = this.byNid.get(p.to); if (!b || b.kind !== 'player' || b.realmId !== realmId || !a.known.has(b)) return 'Choose a member of your side you can see.'; to = (b as Actor).characterId; }
        why = BB.appoint(id, town, office, to);
        if (!why) { const T = BN.TOWN_NAME[town] || town; msg = to ? `${BB.members.get(to)?.name || 'They'} is now ${office} of ${T}.` : `${T} has no ${office} now.`; journal('banner.appoint', { town, office, to });
          if (to && to !== id) this.sendBanner(to, BN.LINES.appointed(office, T)); }
        break;
      }
      case 'hire': case 'fire': {
        const town = p.town || '', t0 = BB.treasury[side]; why = BB.hire(id, town, p.op === 'hire' ? 1 : -1);
        if (!why) { const n = BB.heldTown(town, side)!.guards; msg = BN.LINES.hired(BN.TOWN_NAME[town] || town, n); journal('banner.' + p.op, { town, guards: n, marks: BB.treasury[side] - t0, treasury: BB.treasury[side] }); this.bannerGuardsSync(realmId); }
        break;
      }
      case 'tax': why = BB.setTax(id, p.town || '', p.pct as number); if (!why) { msg = BN.LINES.tax(BN.TOWN_NAME[p.town || ''] || '', p.pct as number); journal('banner.taxset', { town: p.town, pct: p.pct }); this.sideTell(realmId, side, msg); } break;
      case 'gear': return this.bannerGear(a, BB, rec, p.item);
      default: return 'Unknown banner command.';
    }
    if (why) return why;
    this.sendBanner(id, msg); this.bannerSave(); return null;
  }
  private officeNews(realmId: string, BB: Banner, n: { k: string; side: 'oath' | 'pact'; town?: string; who?: string; n?: number }) {
    const msg = n.k === 'electOpen' ? BN.LINES.electOpen(n.side) : n.k === 'voteOpen' ? BN.LINES.voteOpen(n.side) : n.k === 'noCands' ? BN.LINES.noCands(n.side)
      : n.k === 'elected' ? BN.LINES.elected(n.side, BB.members.get(n.who || '')?.name || 'Someone') : n.k === 'unpaid' ? BN.LINES.unpaid(BN.TOWN_NAME[n.town || ''] || '', n.n || 0) : '';
    if (msg) this.sideTell(realmId, n.side, msg);
    if (this.ledger && (n.k === 'elected' || n.k === 'unpaid')) this.ledger.ground(realmId, { op: 'banner.' + n.k, detail: { side: n.side, town: n.town, who: n.who, n: n.n, treasury: BB.treasury[n.side] } });
    if (n.k === 'elected' && n.who) this.bannerRetag(n.who);
  }
  /* a line to every sworn member of a side in the realm (the journal, never a chat window) */
  private sideTell(realmId: string, side: 'oath' | 'pact', msg: string, from?: string) {
    const BB = this.bannerOf(realmId);
    for (const v of this.actors.values()) if (v.kind === 'player' && v.realmId === realmId && v.viewing && BB.sideOf(v.characterId) === side && !(from && ignoresOf(v.ignores, from))) this.sendBanner(v.characterId, msg);   // a commander you ignore is not heard
  }
  /* BW-08: the side's healer at its banner stone restores a ghost of the side (the Pact's restores murderers too: as any healer
     online does, the murderer's restoration penalty still applies, PvP law) */
  private bannerHeal(a: Actor, BB: Banner): string | null {
    if (!a.ghost) return 'You are alive.';
    const side = BB.sideOf(a.characterId); if (!side) return 'The healer here restores only the sworn of this side.';
    const st = BB.stones.find(s => s.side === side && (s.sect ?? 0) === BW_FLOOR && Math.hypot(s.x - a.s.x, s.y - a.s.y) <= BN.CFG.healerReach);
    if (!st) return `Walk to the banner stone in ${BN.SIDE[side].stronghold}: its healer restores the side's dead.`;
    if (side === 'oath' && this.notoOf(a) === 'murderer') return 'The Crown\'s healer will not restore a murderer.';
    this.restore(a, BN.SIDE[side].stronghold);
    this.sendBanner(a.characterId, BN.LINES.restored(side)); return null;
  }
  /* BW-08: the quartermaster swears a piece of yours (in the pack or worn) to your side for war marks */
  private bannerGear(a: Actor, BB: Banner, rec: { side: 'oath' | 'pact'; marks: number; id: string }, sid?: string): string | null {
    const SF = this.SF; if (!SF || !a.ch) return 'The quartermaster is not here.';
    const ch = a.ch, it: any = sid ? (ch.pack.items.find((i: any) => i.sid === sid) || Object.values(ch.equip).find((i: any) => i && i.sid === sid)) : null;
    if (!it) return 'Choose a piece of yours.';
    const d = SF.ITEMS[it.id], cost = BN.gearCostOf(d); if (!cost) return 'The quartermaster swears weapons, armour and clothing only.';
    if (it.starter || it.nodye) return 'That piece cannot be sworn.';
    const now = BB.now(), was = BN.swornOf(it, now); if (was && was.side !== rec.side) return 'That piece is sworn to the other side.';
    const worn = Object.values(ch.equip).includes(it);
    if (worn && !was) { const cap = BN.gearCap(BB.rank(a.characterId), BB.isCommander(a.characterId)); if (this.swornWorn(ch, undefined, now) >= cap) return `Your rank lets you wear ${cap} sworn pieces at once: take it off first.`; }   // review M1
    if (rec.marks < cost) return `Swearing that costs ${cost} war marks; you have ${rec.marks}.`;
    if (this.charterBlocked(a.characterId)) return 'Finish saving your last trade first, then try again.';   // a trade's pair write never carries the banner row
    const before = { sworn: it.sworn, dye: it.dye, marks: rec.marks };
    /* atomic (review M2): the debit is held (BB.hold) until this character's own item write, which carries the banner row with the
       sworn piece, commits (the gateway: bannerDue / bannerWritten); no other save writes it before then */
    rec.marks -= cost; BB.hold(a.characterId, cost); it.sworn = { side: rec.side, by: a.characterId, until: now + BN.CFG.swornMs }; it.dye = BN.SIDE[rec.side].colors[0];
    try { this.inventoryChanged(a, true, worn); }
    catch (e) { rec.marks = before.marks; BB.unhold(a.characterId, cost); if (before.sworn === undefined) delete it.sworn; else it.sworn = before.sworn; if (before.dye === undefined) delete it.dye; else it.dye = before.dye; throw e; }   // nothing half done
    if (this.ledger) this.ledger.ground(a.realmId, { op: 'banner.gear', detail: { by: a.characterId, side: rec.side, item: it.sid, def: it.id, marks: -cost } });
    this.sendBanner(a.characterId, BN.LINES.swornGear(d.n.toLowerCase(), rec.side, cost)); return null;
  }
  /* BW-08: the oath on a piece fades after its days: the mark and the side's colour go (saved with the next inventory write) */
  private swornFade(a: Actor) {
    if (!a.ch) return; const now = this.bannerOf(a.realmId).now(); let n = 0;
    for (const it of [...a.ch.pack.items, ...a.ch.bank.items, ...Object.values(a.ch.equip || {})] as any[]) if (it && it.sworn && !BN.swornOf(it, now)) { delete it.sworn; delete it.dye; n++; }
    if (n) a.invDirty = true;   // written with the next inventory save; the welcome's inventory already shows it plain
  }
  /* BW-08: worn sworn pieces (rules: shared/banner.js swornWearRefusal) */
  swornWorn(ch: any, except?: string, now = Date.now()): number { let n = 0; for (const s of Object.keys(ch.equip || {})) { const it = ch.equip[s]; if (it && s !== except && BN.swornOf(it, now)) n++; } return n; }
  private swornEquipRefusal(a: Actor, it: any, slot?: string): string | null {
    const BB = this.bannerOf(a.realmId), now = BB.now(); if (!BN.swornOf(it, now)) return null;
    const side = BB.sideOf(a.characterId), d = this.SF.ITEMS[it.id];
    return BN.swornWearRefusal(it, side, now, this.swornWorn(a.ch, slot || (d && d.slot), now), BN.gearCap(BB.rank(a.characterId), BB.isCommander(a.characterId)));
  }
  /* BW-07: the side's hired guards at each held town's standard: one small watch per realm and town (watch.ts, the same guard), whose
     only foes are the side's enemies within guardRange of the standard. Rebuilt when the number changes; nothing saved but the count. */
  private bannerGuards = new Map<string, { side: 'oath' | 'pact'; n: number; w: Watch }>();
  private bannerGuardsSync(realmId: string) {
    const BB = this.bannerBooks.get(realmId); if (!BB || !this.terrain) return;
    const want = new Map(BB.guardsWanted().map(g => [g.town, g]));
    for (const [key, g] of this.bannerGuards) {
      const [r, town] = key.split('|'); if (r !== realmId) continue; const x = want.get(town);
      if (!x || x.side !== g.side || x.n !== g.n) { for (const gd of g.w.list) this.unplace(gd); this.bannerGuards.delete(key); }
    }
    for (const [town, x] of want) {
      const key = realmId + '|' + town; if (this.bannerGuards.has(key)) continue;
      const ped = BB.pedestals.find(q => q.town === town); if (!ped) continue;
      const w = this.worldOf(realmId), posts: [number, number, string, string][] = [];
      for (let i = 0; i < x.n; i++) { const ang = i / x.n * Math.PI * 2 + .4, q = COL.nearestStand(w, ped.x + Math.cos(ang) * 2.4, ped.y + Math.sin(ang) * 2.4, 4) || { x: ped.x, y: ped.y + 1.5 };
        posts.push([q.x, q.y, town, `${x.side === 'oath' ? 'Oath' : 'Pact'} guard, ${BN.SIDE[x.side].name}`]); }
      const side = x.side, R = BN.CFG.guardRange, data = { posts, jur: { [town]: { c: [ped.x, ped.y] as [number, number], r: R } }, sight: R, call: 0, wide: 0, witness: 0 };
      const foes = (r: string, px: number, py: number, rad: number) => { const out: Offender[] = []; this.near(r, px, py, rad, b => { const o = b.kind === 'player' ? this.sideFoe(b as Actor, side) : null; if (o) out.push(o); }); return out; };
      const host = this.watchHostFor(realmId);
      const wch = new Watch(realmId, data, Object.assign({}, host, {
        offenders: foes,
        offender: (r: string, cid: string) => { const v = this.actors.get(cid); return v && v.realmId === r ? this.sideFoe(v, side) : null; },
        threats: () => [], beast: () => null, hour: () => null,
      }), (this.SF ? this.SF.WALK : 4.1) * MV.MOVE_SCALE);
      for (const g of wch.list) { g.bs = BN.SIDE[side].short; g.hp = g.max = BN.CFG.guardHp; }
      this.bannerGuards.set(key, { side, n: x.n, w: wch });
    }
  }
  /* BW-07 (review: killable, as the classic sides' guards): the hired guard with this nid, its town and its side */
  /* ---------- BW-08b: side traps (docs/design/BANNER_WAR.md §9; rules shared/banner.js TRAPS) ----------
     banner { op: 'trap', kind } sets one at your feet: a sworn member (not leaving) with Tinkering 90, in a town the side holds (near its
     standard) or the side's stronghold (near its stone), at most 15 a side, 3 m apart. It costs war marks, iron and for two kinds a
     potion; the marks are held and the trap is pending until the setter's own item write (the gateway carries the banner row with
     it), so a crash keeps neither or both. A trap springs on an enemy of its side who walks onto it (saw, spike: that one; gas and
     explosion: every enemy within its reach) and is spent; nobody else sets it off. Its side sees every one of its traps; an enemy
     sees one within Detecting Hidden / 25 m (50 at least). banner { op: 'disarm', trap }: the setter or the commander takes one of
     the side's up; an enemy who sees it disarms it with Remove Trap 80 (a failure sets it off on them). */
  private trapPlaceOf(BB: Banner, side: 'oath' | 'pact', a: Actor): 'town' | 'fort' | null {
    const sect = BW_FLOOR;
    if (BB.stones.some(s => s.side === side && (s.sect ?? 0) === sect && Math.hypot(s.x - a.s.x, s.y - a.s.y) <= BN.CFG.trapFortR)) return 'fort';
    if (BB.pedestals.some(p => (p.sect ?? 0) === sect && BB.standard(p.town)?.holder === side && Math.hypot(p.x - a.s.x, p.y - a.s.y) <= BN.CFG.trapTownR)) return 'town';
    return null;
  }
  private bannerTrap(a: Actor, BB: Banner, kind?: string): string | null {
    const SF = this.SF, id = a.characterId, rec = BB.active(id); if (!SF || !a.ch) return 'The banner war is not available.';
    if (!rec) return 'Only a sworn member of a side, not leaving it, may set its traps.';
    if (a.ghost) return 'Ghosts cannot do that.';
    if (!kind || !BN.isTrapKind(kind)) return 'There is no such trap.';
    const side = rec.side, T = BN.TRAPS[kind], ch = a.ch, sect = BW_FLOOR;
    const why = BN.trapPlaceRefusal(kind, this.trapPlaceOf(BB, side, a), BB.trapsOf(side).length, SF.SK.value(ch, 'tinkering')); if (why) return why;
    if (BB.traps.some(t => Math.hypot(t.x - a.s.x, t.y - a.s.y) < BN.CFG.trapSpacing)) return 'There is a trap too close to here.';
    if (BB.pedestals.some(q => Math.hypot(q.x - a.s.x, q.y - a.s.y) < 1.5) || BB.stones.some(q => Math.hypot(q.x - a.s.x, q.y - a.s.y) < 1.5)) return 'Not right at the stone or the standard.';
    if (rec.marks < T.marks) return `A ${T.n} costs ${T.marks} war marks; you have ${rec.marks}.`;
    if (SF.count(ch.pack, 'ironbar') < T.iron) return `A ${T.n} takes ${T.iron} iron ingots.`;
    if (T.item && SF.count(ch.pack, T.item) < 1) return `A ${T.n} takes ${SF.ITEMS[T.item] ? 'a ' + SF.ITEMS[T.item].n.toLowerCase() : T.item}.`;
    if (this.charterBlocked(id)) return 'Finish saving your last trade first, then try again.';
    if (!SF.removeQty(ch.pack, 'ironbar', T.iron) || (T.item && !SF.removeQty(ch.pack, T.item, 1))) throw new Error('trap: counted goods could not be taken');   // put back by World.command
    rec.marks -= T.marks; BB.hold(id, T.marks);
    const t = BB.addTrap({ side, kind, x: Math.round(a.s.x * 100) / 100, y: Math.round(a.s.y * 100) / 100, sect, by: id, at: BB.now(), pending: id });
    try { this.inventoryChanged(a, true); }
    catch (e) { rec.marks += T.marks; BB.unhold(id, T.marks); BB.dropTrap(t.id); throw e; }
    BB.trapsVersion++;
    if (this.ledger) this.ledger.ground(a.realmId, { op: 'banner.trap', detail: { by: id, side, kind, trap: t.id, x: t.x, y: t.y, marks: -T.marks, iron: -T.iron, item: T.item || undefined } });
    this.sendBanner(id, BN.LINES.trapSet(T.n, T.marks)); this.trapsTell(a.realmId, true); return null;
  }
  private bannerDisarm(a: Actor, BB: Banner, tid?: number): string | null {
    const SF = this.SF, id = a.characterId; if (!SF || !a.ch) return 'The banner war is not available.';
    if (a.ghost) return 'Ghosts cannot do that.';
    const t = BB.traps.find(x => x.id === tid); if (!t || !this.trapSeen(a, BB, t)) return 'There is no trap there that you can see.';
    if (Math.hypot(t.x - a.s.x, t.y - a.s.y) > BN.CFG.trapReach) return 'Stand beside the trap.';
    const T = BN.TRAPS[t.kind], mine = BB.sideOf(id, true), journal = (op: string, d: Record<string, unknown>) => { if (this.ledger) this.ledger.ground(a.realmId, { op, detail: Object.assign({ by: id, side: t.side, kind: t.kind, trap: t.id }, d) }); };
    if (mine === t.side) {
      if (t.by !== id && !BB.isCommander(id)) return 'Only the one who set it, or the commander, may take it up.';
      BB.dropTrap(t.id); BB.trapsVersion++; journal('banner.trap_gone', {}); this.sendBanner(id, BN.LINES.trapGone(T.n)); this.trapsTell(a.realmId, true); this.bannerSave(); return null;
    }
    const chance = BN.trapRemoveChance(SF.SK.value(a.ch, 'removetrap')); if (chance <= 0) return `Disarming it needs Remove Trap ${BN.CFG.trapRemoveSkill}.`;
    if (this.crng() < chance) { BB.dropTrap(t.id); BB.trapsVersion++; journal('banner.trap_disarmed', {}); this.sendBanner(id, BN.LINES.trapDisarmed(T.n)); this.trapsTell(a.realmId, true); this.bannerSave(); return null; }
    this.trapSpring(a.realmId, BB, t, a); return null;
  }
  /* may this character see that trap? its own side always; an enemy within its Detecting Hidden reach */
  private trapSeen(a: Actor, BB: Banner, t: { side: 'oath' | 'pact'; x: number; y: number; sect: number }) {
    const mine = BB.sideOf(a.characterId, true); if (mine === t.side) return true;
    return Math.hypot(t.x - a.s.x, t.y - a.s.y) <= BN.trapSpotRange(this.SF.SK.value(a.ch, 'detectinghidden'));
  }
  /* what each sworn character sees: combat { k: 'btraps', list: [{ id, kind, side, x, y, mine }] } when it changes (all: every one now) */
  private trapSig = new Map<string, string>();
  private trapsTell(realmId: string, all = false) {
    const BB = this.bannerBooks.get(realmId); if (!BB) return;
    for (const v of this.actors.values()) {
      if (v.realmId !== realmId || !v.viewing || !v.ch) continue;
      const side = BB.sideOf(v.characterId, true); if (!side && !this.trapSig.has(v.characterId)) continue;
      const list = side ? BB.traps.filter(t => this.trapSeen(v, BB, t) && (t.side !== side || Math.hypot(t.x - v.s.x, t.y - v.s.y) < 80)).slice(0, 40) : [];
      const sig = list.map(t => t.id).join(','); if (!all && this.trapSig.get(v.characterId) === sig) continue;
      if (!all && !list.length && !this.trapSig.has(v.characterId)) continue;
      this.trapSig.set(v.characterId, sig);
      this.sink(v, 'combat', { k: 'btraps', list: list.map(t => ({ id: t.id, kind: t.kind, side: t.side, x: t.x, y: t.y, sect: t.sect, mine: t.side === side })) });
    }
  }
  /* the traps' tick: an enemy of its side on it sets it off */
  private trapsStep() {
    for (const [realmId, BB] of this.bannerBooks) {
      if (!BB.traps.length) continue;
      for (const t of BB.traps.slice()) {
        let hit: Actor | null = null;
        this.near(realmId, t.x, t.y, 1, b => { if (hit || b.kind !== 'player') return; const v = b as Actor; if (this.trapFoe(BB, t, v) && Math.hypot(v.s.x - t.x, v.s.y - t.y) <= BN.TRAPS[t.kind].r && Math.hypot(v.s.x - t.x, v.s.y - t.y) <= .9) hit = v; });
        if (hit) this.trapSpring(realmId, BB, t, hit);
      }
      if (this.tick % 20 === 3) this.trapsTell(realmId);
    }
  }
  private trapFoe(BB: Banner, t: { side: 'oath' | 'pact' }, v: Actor) {
    return !!v.ch && !v.ghost && this.actors.get(v.characterId) === v && BN.enemies(t.side, BB.sideOf(v.characterId, true));
  }
  /* it goes off: on the one who sprang it (saw, spike) or every enemy within its reach (gas: poison; explosion: a blast); spent */
  private trapSpring(realmId: string, BB: Banner, t: NonNullable<Banner['traps'][number]>, by: Actor) {
    if (!BB.dropTrap(t.id)) return; BB.trapsVersion++;
    const T = BN.TRAPS[t.kind], setter = this.actors.get(t.by), from = setter && setter.realmId === realmId && setter.ch ? setter : null;
    this.event(realmId, t.x, t.y, { k: 'btrap', kind: t.kind, x: t.x, y: t.y, r: T.r });
    const hit: Actor[] = [by];
    if (t.kind === 'gas' || t.kind === 'explosion') this.near(realmId, t.x, t.y, T.r + 1, b => { const v = b as Actor; if (b.kind === 'player' && v !== by && this.trapFoe(BB, t, v) && Math.hypot(v.s.x - t.x, v.s.y - t.y) <= T.r) hit.push(v); });
    for (const v of hit) {
      this.sendBanner(v.characterId, BN.LINES.trapSprung(T.n));
      if (t.kind === 'gas') { this.poisonOn(v, T.poison || 2); continue; }
      const dmg = BN.trapDamage(t.kind, this.crng);
      this.event(realmId, v.s.x, v.s.y, { k: 'hit', t: v.nid, dmg, hp: Math.max(0, Math.ceil(v.hp - dmg)), why: 'trap' });
      this.damagePlayer(v, dmg, from ? shownName(from.mg as Guise, from.info.name) : 'a ' + T.n, from);
    }
    if (this.ledger) this.ledger.ground(realmId, { op: 'banner.trap_sprung', detail: { side: t.side, kind: t.kind, trap: t.id, by: by.characterId, hit: hit.length } });
    this.sideTell(realmId, t.side, BN.LINES.trapSpent(T.n));
    this.trapsTell(realmId, true); this.bannerSave();
  }
  /* BW-07: spells at a side's hired guard, under the same rule as a blade (sideGuardRefusal): a harmful spell that deals damage (a
     bolt, Mindburst, an area centred on him) lands as on a character (his Resisting Spells); spells that do something else to a
     living target (poison, hexes, binds, mana) do nothing to him and stay held. Areas reach him only from his side's sworn enemies. */
  private castAtGuard(a: Actor, sp: any, hg: NonNullable<ReturnType<World['bannerGuardOf']>>): string | null {
    const SF = this.SF, MG = SF.MAGERY, g = a.mg, held = ' The spell is still held.';
    if ((sp.tgt !== 'living' && sp.tgt !== 'anchor') || !GUARD_SPELLS.has(sp.effect)) return `${sp.n} has no hold on a guard.` + held;
    const no = this.sideGuardRefusal(a, hg.side); if (no) return no + held;
    const tx = hg.g.s.x, ty = hg.g.s.y, rng = sp.range || SF.SPELL_RANGE;
    if (Math.hypot(tx - a.s.x, ty - a.s.y) > rng + .5) return `Out of range (${rng} m).` + held;
    const pop = this.populations.get(a.realmId); if (pop && !pop.los(a.s.x, a.s.y, tx, ty)) return 'No line of sight.' + held;
    const pow = g.held!.pow; g.held = null; g.readyAt = this.now + MG.RECOVERY; a.lastCombat = this.now;
    this.kitSlip(a, 'attack');   // SBX-6: a spell at a hired guard is a blow too
    const M = pow !== undefined ? pow : SF.SK.value(a.ch, 'magery'), E = pow !== undefined ? pow : SF.SK.value(a.ch, 'evaluatingintelligence');
    const to = { kind: 'guard' as const, nid: hg.g.nid };
    { const dx = tx - a.s.x, dy = ty - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true; }
    this.sink(a, 'combat', { k: 'spell', ph: 'released', id: sp.id, t: hg.g.nid });
    if (!hg.g.foe && !hg.g.beast) { hg.g.foe = a.characterId; hg.g.foeSeen = this.now; }   // he turns on the caster
    if (sp.effect === 'conditional_hit') {
      const mb = MG.mindburst(a.ch.int, this.guardFighter().int);
      this.learned(a, evalCheck(SF, a.ch, this.crng, this.now));
      this.launch(a, sp, to, tx, ty, { M, E, base: mb.amount, mode: 'half_only', back: mb.victim === 'caster', none: mb.victim === 'none' || !mb.amount });
      return null;
    }
    if (sp.effect === 'shared_damage' || sp.effect === 'area_percent_hit') { this.areaSpell(a, sp, to, tx, ty, M, E); return null; }
    this.launch(a, sp, to, tx, ty, { M, E }); return null;
  }
  /* the hired guards inside an area whose side the caster is sworn against */
  private sideGuardsNear(a: Actor, x: number, y: number, r: number) {
    const out: NonNullable<ReturnType<World['bannerGuardOf']>>[] = []; if (!this.bannerGuards.size) return out;
    const pop = this.populations.get(a.realmId);
    for (const [key, e] of this.bannerGuards) {
      if (!key.startsWith(a.realmId + '|') || this.sideGuardRefusal(a, e.side)) continue;
      for (const g of e.w.list) if (Math.hypot(g.s.x - x, g.s.y - y) <= r + 1e-6 && (!pop || pop.los(x, y, g.s.x, g.s.y))) out.push({ key, town: key.slice(a.realmId.length + 1), side: e.side, e, g });
    }
    return out;
  }
  /* a spell's impact on a hired guard (as spellOnCharacter: the guard's own Resisting Spells); at 0 he falls (sideGuardSlain) */
  private spellOnGuard(a: Actor, sp: any, hg: NonNullable<ReturnType<World['bannerGuardOf']>>, base: number, M: number, E: number, mode?: string) {
    const g = hg.g, ch = this.guardFighter(), max = g.max ?? BN.CFG.guardHp, hp = g.hp ?? max;
    const r = spellHit(this.SF, sp, base, { M, E, R: this.SF.SK.value(ch, 'resistingspells'), mode }, this.crng, null, this.now);
    this.guardHurt(a, hg, r.applied, { k: 'spell', id: sp.id, resisted: r.resisted || undefined });
  }
  /* harm to a hired guard from a spell, a field or a flask (ev: the event's own fields); he turns on the one who did it */
  private guardHurt(a: Actor, hg: NonNullable<ReturnType<World['bannerGuardOf']>>, dmg: number, ev: Record<string, unknown>) {
    const g = hg.g, max = g.max ?? BN.CFG.guardHp, left = Math.max(0, (g.hp ?? max) - Math.max(0, dmg)); g.hp = left;
    this.event(a.realmId, g.s.x, g.s.y, Object.assign({ a: a.nid, t: g.nid, dmg, hp: Math.ceil(left), max }, ev));
    if (!g.foe && !g.beast) { g.foe = a.characterId; g.foeSeen = this.now; }
    if (left <= 0) this.sideGuardSlain(a, hg);
  }
  private bannerGuardOf(realmId: string, nid: number): { key: string; town: string; side: 'oath' | 'pact'; e: { side: 'oath' | 'pact'; n: number; w: Watch }; g: Guard } | null {
    if (!nid || !this.bannerGuards.size) return null;
    for (const [key, e] of this.bannerGuards) { if (!key.startsWith(realmId + '|')) continue; const g = e.w.list.find(x => x.nid === nid); if (g) return { key, town: key.slice(realmId.length + 1), side: e.side, e, g }; }
    return null;
  }
  /* only the side's sworn enemies may strike its guards (an attack on them is war, not a crime: the law is not asked) */
  private sideGuardRefusal(a: Actor, side: 'oath' | 'pact'): string | null {
    if (a.ghost || !a.ch) return 'You cannot fight now.';
    const BB = this.bannerBooks.get(a.realmId), mine = BB ? BB.sideOf(a.characterId, true) : null;
    return BN.enemies(side, mine) ? null : `Only the sworn enemies of the ${BN.SIDE[side].name} may strike its guards.`;
  }
  /* a character's swing at a hired guard (as folkSwing): the guard turns on the attacker; at 0 he falls: no body, no points, no
     marks; the town has one guard fewer, and the next is a new hire from the treasury (Banner.guardSlain, hire) */
  private sideGuardSwing(a: Actor, hg: NonNullable<ReturnType<World['bannerGuardOf']>>, w: any) {
    const SF = this.SF, now = this.now, g = hg.g, dd = Math.hypot(g.s.x - a.s.x, g.s.y - a.s.y), pop = this.populations.get(a.realmId);
    { const no = this.sideGuardRefusal(a, hg.side); if (no) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'attack', reason: no }); return; } }   // resigned meanwhile
    if (!a.sw.ready || dd > w.reach + .05 || (pop && !pop.los(a.s.x, a.s.y, g.s.x, g.s.y))) return;
    if (w.ammo) {
      if (now - a.movedAt < ((w.inn && w.inn.aim) || SF.ARCHERY.aim)) return;
      if (!SF.count(a.ch.pack, w.ammo)) { a.armed = 0; this.sink(a, 'combat', { k: 'refused', what: 'shot', reason: 'You have no ' + w.ammo + 's.' }); return; }
    }
    const interval = swingDelay(SF, a.ch, a.s.stam, a.ctx.stamMax);
    SF.swingSpend(a.sw, now); a.lastCombat = now;
    if (a.hidden) this.reveal(a, REVEAL.swing);
    this.kitSlip(a, 'attack');   // SBX-6: striking a hired guard slips a kit's disguise
    if (w.stam) { a.s.stam = Math.max(0, a.s.stam - w.stam); a.changed = true; }
    if (w.ammo) { SF.removeQty(a.ch.pack, w.ammo, 1); this.inventoryChanged(a, false); }
    const dx = g.s.x - a.s.x, dy = g.s.y - a.s.y, l = Math.hypot(dx, dy) || 1; a.s.sect = MV.facing(a.s.sect, dx / l, dy / l) ?? a.s.sect; a.changed = true;
    const max = g.max ?? BN.CFG.guardHp, hp = g.hp ?? max;
    const r = characterSwing(SF, a.ch, this.guardFighter(), this.crng, now, 'g' + g.nid, { cd: this.procCd(a), interval }, { dist: dd, moving: g.speed > .5, hpFrac: hp / Math.max(1, max), ranged: !!w.ammo });
    this.learned(a, r.learnedBy); this.wornOut(a, r.wornBy, r.brokeBy);
    const dmg = r.hit ? Math.max(0, r.dmg) : 0, left = Math.max(0, hp - dmg);
    this.event(a.realmId, g.s.x, g.s.y, { k: !r.hit ? 'miss' : r.parried ? 'parry' : 'hit', a: a.nid, t: g.nid, dmg: r.dmg, hp: Math.ceil(left), max, w: w.ammo ? 'Bow' : r.w.fam || 'Unarmed' });
    g.hp = left;
    if (g.foe !== a.characterId && !g.beast) { g.foe = a.characterId; g.foeSeen = now; }   // he turns on whoever strikes him
    if (left <= 0) this.sideGuardSlain(a, hg);
  }
  private sideGuardSlain(by: Actor, hg: NonNullable<ReturnType<World['bannerGuardOf']>>) {
    const realmId = by.realmId, g = hg.g, BB = this.bannerOf(realmId);
    this.event(realmId, g.s.x, g.s.y, { k: 'death', t: g.nid, by: by.nid, name: g.name });
    const i = hg.e.w.list.indexOf(g); if (i >= 0) hg.e.w.list.splice(i, 1); this.unplace(g); by.armed = 0;
    const n = BB.guardSlain(hg.town);
    if (n === null || n === 0 || !hg.e.w.list.length) { for (const gd of hg.e.w.list) this.unplace(gd); this.bannerGuards.delete(hg.key); } else hg.e.n = n;   // the rest stay as they are (no fresh hit points from a rebuild)
    if (this.ledger) this.ledger.ground(realmId, { op: 'banner.guard_slain', detail: { town: hg.town, side: hg.side, by: by.characterId, guards: n ?? 0 } });
    this.sideTell(realmId, hg.side, BN.LINES.guardSlain(BN.TOWN_NAME[hg.town] || hg.town, n ?? 0));
    this.bannerSave();
  }
  /* an enemy of the side a hired guard may fight: alive, seen (not hidden), sworn to the other side */
  private sideFoe(v: Actor, side: 'oath' | 'pact'): Offender | null {
    if (!v.ch || v.ghost || v.hidden || this.actors.get(v.characterId) !== v) return null;
    const BB = this.bannerBooks.get(v.realmId); if (!BB || !BN.enemies(side, BB.sideOf(v.characterId, true))) return null;
    if (BB.now() - (BB.entered.get(v.characterId) ?? 0) < BN.CFG.freshMs) return null;   // review: not the moment it comes into the world
    return { id: v.characterId, nid: v.nid, x: v.s.x, y: v.s.y, noto: 'criminal' };
  }
  /* BW-07: a shop's sale in a held town carries the town's tax (percent of the price): + goes to the holder's treasury, − comes out of it */
  private bannerTax(realmId: string, town: string | null): { side: 'oath' | 'pact'; pct: number } | null { const BB = this.bannerBooks.get(realmId); return BB ? BB.taxOf(town) : null; }
  /* the gateway, after the welcome: where the standards are (everyone sees the pedestals and the plinths) */
  welcomeStandards(characterId: string) { const a = this.actors.get(characterId); if (!a || a.kind !== 'player') return; this.sink(a, 'combat', { k: 'standards', list: this.bannerOf(a.realmId).standardsView() }); }
  /* leaving the world (after the logout linger: the bearer's body stays 5 minutes, attackable, the standard with it) gives it back;
     that character may not take a standard for 10 minutes (no steal, log out, steal again: review L7) */
  private stdLock = new Map<string, number>();
  private stdLeft(a: Actor) {
    const BB = this.bannerBooks.get(a.realmId), st = BB && BB.carried(a.characterId); if (!st) return;
    this.stdLock.set(a.characterId, BB!.now() + BANNER.stealLockMs);
    this.stdNews(a.realmId, BB!.giveBack(st));
  }
  /* QA-020 (§7.2): a standard is carried on foot, so it is never taken up from a saddle or a deck */
  private stdOnFoot(a: Actor): string | null { return this.rideRow(a) || (a.ch && a.ch.mount) ? BN.LINES.footMounted : a.ship ? BN.LINES.footAboard : null; }
  private stdLocked(a: Actor): string | null { const t = this.stdLock.get(a.characterId), BB = this.bannerBooks.get(a.realmId); return t && BB && BB.now() < t ? 'You gave a standard up by leaving the world. Wait a while before you take one again.' : null; }
  /* taking it up: no hiding, no veil, no borrowed name or face (the bearer is seen by all) */
  private stdBare(a: Actor) {
    if (a.hiding) this.endHide(a, null);
    if (a.veil) this.endVeil(a, 'You cannot stay unseen bearing a standard.');
    if (a.hidden) this.reveal(a, 'You cannot stay hidden bearing a standard.');
    if (a.quiet) a.quiet = null;
    this.kitSlip(a, 'standard');   // SBX-6: a kit's disguise, with its own line
    if (clearGuise(a.mg as Guise)) { this.lookOut(a); this.restat(a, true); }
  }
  private stdWhere(a: Actor, town: string) {
    const BB = this.bannerOf(a.realmId), st = BB.standard(town), here = BB.standardAt(a.s.x, a.s.y, BW_FLOOR, BANNER.stdReach);
    void here; return { BB, st, here: !!st && BB.standardNear(st, a.s.x, a.s.y, BW_FLOOR, BANNER.stdReach) };   // the named standard's own spot (several may share a plinth: review M2)
  }
  private stdStealStart(a: Actor, town: string): string | null {
    const SF = this.SF; { const no = thiefRefusal(GH, !!a.ghost, GH.active(a.gh)); if (no) return no; }
    const { BB, st, here } = this.stdWhere(a, town); if (!st || !here) return 'Stand beside the standard to take it.';
    const side = BB.sideOf(a.characterId); if (!side) return 'Only the sworn may take a town\'s standard.';
    if (BB.carried(a.characterId)) return 'You carry a standard already.';
    { const lk = this.stdLocked(a) || this.stdOnFoot(a); if (lk) return lk; }
    const why = BN.stealRefusal(st, side, BB.now(), Math.round(SF.SK.value(a.ch, 'stealing') * 10)); if (why) return why;
    if (!BN.stealNeedsSkill(st, side)) return this.banner(a.characterId, { op: 'take', town });
    if (a.stealing) return null;
    const cd = this.thiefCd(a); if (this.now < cd.steal) return `Stealing is not ready (${Math.ceil(cd.steal - this.now)} s).`;
    cd.steal = this.now + SF.SK.STEAL.delay;
    if (a.task) this.endTask(a, null); if (a.craft) this.endCraft(a, null); if (a.pick) this.endPick(a, null); if (a.coat) this.endCoat(a, null); if (a.hiding) this.endHide(a, null);
    if ((a.mg as Meditation).med) this.endMeditate(a, MED_LINES.focus);
    a.stealing = { nid: 0, std: town, realm: a.realmId, t1: this.now + THEFT.wind, x0: a.s.x, y0: a.s.y, hid: !!a.hidden };
    this.sink(a, 'combat', { k: 'theft', ph: 'begin', dur: THEFT.wind });
    return null;
  }
  private stdStealLand(a: Actor, town: string) {
    const SF = this.SF, { BB, st, here } = this.stdWhere(a, town), side = BB.sideOf(a.characterId);
    if (!st || !here || !side || BB.carried(a.characterId)) return this.endSteal(a, THEFT_LINES.slips);
    { const ft = this.stdOnFoot(a); if (ft) return this.endSteal(a, ft); }   // QA-020: mounted or boarded during the wind-up
    { const why = BN.stealRefusal(st, side, BB.now(), Math.round(SF.SK.value(a.ch, 'stealing') * 10)); if (why) return this.endSteal(a, why); }
    let ok = false;
    try {
      const why = this.command(a.characterId, () => {
        const ch = a.ch, before = { str: ch.str, dex: ch.dex, int: ch.int }, learned: Learned[] = [];
        const r = SF.SK.check(ch, 'stealing', STD_STEAL[0], STD_STEAL[1], { rng: this.rng, now: this.now, target: 'standard', locks: ch.statLocks }); note(SF, ch, before, 'stealing', r.learn, learned);
        if (learned.length) this.learned(a, learned);
        ok = !!r.success; return null;
      });
      if (why) return this.endSteal(a, why);
    } catch (e) { if (!(e instanceof UndoFailed)) throw e; this.onUndoFailed(a.characterId, e); return; }
    if (!ok) {   // a caught theft: revealed, and the realm's sworn hear of it (no crime: the town guard stays out of the war)
      this.stats.standardSteals++;
      this.sink(a, 'combat', { k: 'theft', ph: 'done', ok: false, caught: true, msg: 'You fail to take the standard, and are seen.' });
      if (a.hidden) this.reveal(a, THEFT_LINES.caught);
      const T = BN.TOWN_NAME[town] || town, nm = shownName(a.mg as Guise, a.info.name);
      for (const v of this.actors.values()) if (v.kind === 'player' && v.realmId === a.realmId && v.viewing && BB.sideOf(v.characterId)) this.sink(v, 'combat', { k: 'standards', list: BB.standardsView(), msg: `${nm} was seen trying to take the standard of ${T}.` });
      return;
    }
    this.stats.standardSteals++;
    this.stdBare(a);
    this.sink(a, 'combat', { k: 'theft', ph: 'done', ok: true, msg: `You take the standard of ${BN.TOWN_NAME[town] || town}. Carry it to your plinth within the hour.` });
    this.stdNews(a.realmId, BB.take(st, a.characterId, side), a); this.bannerRetag(a.characterId);
  }

  /* banner { op: 'view' | 'swear' | 'resign' | 'give' | 'take' | 'place', side?, confirm?, to? } */
  banner(characterId: string, p: BannerCmd): string | null {
    const a = this.actors.get(characterId); if (!a || a.kind !== 'player' || !a.ch) return 'The banner war is not available.';
    const BB = this.bannerOf(a.realmId), now = Date.now();
    if (p.op === 'view') { const cd = this.bannerCds.get('v|' + characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment.'; this.bannerCds.set('v|' + characterId, this.now + BANNER.viewCd); this.sendBanner(characterId); return null; }
    if (p.op === 'take' || p.op === 'place') {   // BW-06
      if (a.ghost) return 'Ghosts cannot do that.';
      const cd = this.bannerCds.get('s|' + characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment.'; this.bannerCds.set('s|' + characterId, this.now + 1);
      const side = BB.sideOf(characterId); if (!side) return 'Only the sworn may bear a town\'s standard.';
      const sect = BW_FLOOR;
      if (p.op === 'take') {
        if (BB.carried(characterId)) return 'You carry a standard already.';
        { const lk = this.stdLocked(a) || this.stdOnFoot(a); if (lk) return lk; }
        const named = p.town ? BB.standard(p.town) : undefined; if (p.town && !named) return 'There is no such standard.';
        const st = named ? (BB.standardNear(named, a.s.x, a.s.y, sect, BANNER.stdReach) ? named : null) : BB.standardAt(a.s.x, a.s.y, sect, BANNER.stdReach); if (!st) return 'Stand beside a standard to take it up.';
        const why = BN.stealRefusal(st, side, BB.now(), 1000); if (why) return why;
        if (BN.stealNeedsSkill(st, side)) return 'That standard must be stolen: use Stealing on it.';
        this.stdBare(a); this.stdNews(a.realmId, BB.take(st, characterId, side), a); this.bannerRetag(characterId);
        this.sendBanner(characterId, `You take up the standard of ${BN.TOWN_NAME[st.town] || st.town}.`);
        return null;
      }
      const st = BB.carried(characterId); if (!st) return 'You carry no standard.';
      const pl = BB.plinthNear(a.s.x, a.s.y, sect, BANNER.stdReach), pd = pl ? null : BB.pedestalNear(a.s.x, a.s.y, sect, BANNER.stdReach);
      if (!pl && !pd) return 'Stand at your side\'s plinth, or at the standard\'s own pedestal in its town.';
      const where = pl ? { plinth: pl.side } : { pedestal: pd!.town }, why = BN.placeRefusal(st, side, where); if (why) return why;
      this.stdNews(a.realmId, pl ? BB.toPlinth(st, side) : BB.toPedestal(st, side), a); this.bannerRetag(characterId);
      return null;
    }
    if (p.op === 'trap' || p.op === 'disarm') {   // BW-08b: side traps
      const tc = this.bannerCds.get('t|' + characterId) ?? -1e9; if (this.now < tc) return 'Wait a moment.'; this.bannerCds.set('t|' + characterId, this.now + 1);
      return p.op === 'trap' ? this.bannerTrap(a, BB, p.kind) : this.bannerDisarm(a, BB, p.trap);
    }
    const cd = this.bannerCds.get(characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment.';
    if (p.op === 'give') {   // BW-05: once a day, 5 points of yours become 4 of a member of your side's
      const b = p.to !== undefined ? this.byNid.get(p.to) : undefined;
      if (!b || b.kind !== 'player' || b === a || b.realmId !== a.realmId || !a.known.has(b)) return 'Choose a member of your side you can see.';
      this.bannerCds.set(characterId, this.now + BANNER.giveCd);
      const why = BB.give(characterId, (b as Actor).characterId); if (why) return why;
      if (this.ledger) this.ledger.ground(a.realmId, { op: 'banner.gift', detail: { from: characterId, to: (b as Actor).characterId, out: BN.CFG.giftOut, in: BN.CFG.giftIn } });
      this.sendBanner(characterId, BN.LINES.given(this.tradeName(b as Actor), BN.CFG.giftOut)); this.sendBanner((b as Actor).characterId, BN.LINES.gotGift(this.tradeName(a), BN.CFG.giftIn));
      return null;
    }
    if (p.op === 'resign') {
      const rec = BB.members.get(characterId); if (!rec || !BB.sideOf(characterId)) return 'You are not sworn to a side.';
      if (BN.resigning(rec, now)) return `You are already leaving the ${BN.SIDE[rec.side].name}.`;
      const G = this.guildsOf(a.realmId), g = G.of(characterId);
      if (rec.guild && BB.guildSide(rec.guild)) {
        if (!g || g.id !== rec.guild || G.member(g, characterId)!.rank !== 'master') return 'Your guild is sworn: leave the guild to leave its side, or ask your guildmaster.';
        this.bannerCds.set(characterId, this.now + BANNER.swearCd);
        for (const m of BB.unenlist(g.id)) { this.sendBanner(m.id, BN.LINES.guildResign(g.name, m.side, BN.days(BN.CFG.resignMs))); this.bannerRetag(m.id); }
        this.bannerSave(); return null;
      }
      this.bannerCds.set(characterId, this.now + BANNER.swearCd);
      BB.resign(characterId); this.sendBanner(characterId, BN.LINES.resign(rec.side, BN.days(BN.CFG.resignMs))); this.bannerSave(); return null;
    }
    if (BANNER_OFFICE_OPS.has(p.op)) { this.bannerCds.set(characterId, this.now + 1); return this.bannerOffice(a, BB, p); }   // BW-07 / BW-08
    if (p.op !== 'swear') return 'Unknown banner command.';
    const side = p.side; if (!BN.isSide(side)) return 'Choose a side.';
    if (a.ghost) return 'The dead swear no oaths.';
    if (!BB.stoneNear(side, a.s.x, a.s.y, BW_FLOOR)) return `Swear at the ${BN.SIDE[side].name}'s banner stone in ${BN.SIDE[side].stronghold}.`;
    this.bannerCds.set(characterId, this.now + BANNER.swearCd);
    const G = this.guildsOf(a.realmId), g = G.of(characterId), murderer = this.notoOf(a) === 'murderer';
    const base = { side, ghost: !!a.ghost, greenhand: GH.active(a.gh), murderer, accountSworn: BB.accountSworn(a.accountId, characterId), sworn: BB.sideOf(characterId), rejoinLeft: BB.rejoinLeft(characterId) };
    if (!g) {
      const why = BN.swearRefusal(base) || BN.balanceRefusal(BB.counts(), side, 1); if (why) return why;
      if (!BB.swear({ id: characterId, acc: a.accountId, name: a.info.name }, side, null)) return 'The banner stone holds no more names in this realm.';
      this.sendBanner(characterId, BN.LINES.sworn(side)); this.bannerRetag(characterId); this.bannerSave(); return null;
    }
    /* a guild swears whole, by its master; the master first sees who cannot follow, then confirms */
    if (G.member(g, characterId)!.rank !== 'master') return 'Only your guildmaster can swear your guild to a side.';
    if (g.pending) return 'Your charter is still being sealed. Try again in a moment.';
    if (BB.guildSide(g.id)) return `Your guild is already sworn to the ${BN.SIDE[BB.guildSide(g.id)!].name}.`;
    for (const r of G.relationsOf(g.id)) if (r.k === 'ally' && BN.enemies(side, BB.guildSide(r.id))) return `End your alliance with ${G.byId.get(r.id)?.name || 'that guild'} first: it is sworn to the other side.`;
    const why = BN.swearRefusal(Object.assign(base, { viaGuild: true })); if (why) return why;
    const drop: { id: string; name: string; why: string }[] = [], come: Actor[] = []; let later = 0;
    for (const m of g.members) {
      if (m.id === characterId) continue;
      const o = this.actors.get(m.id);
      if (!o || o.realmId !== a.realmId) { later++; continue; }
      const no = this.bannerCannot(o, side); if (no) drop.push({ id: m.id, name: m.name, why: BANNER_WHY.short[no] }); else come.push(o);
    }
    const bal = BN.balanceRefusal(BB.counts(), side, 1 + come.length + later); if (bal) return bal;
    const ask = this.bannerAsks.get(characterId);
    if (!p.confirm || !ask || ask.side !== side || ask.until < this.now) {
      this.bannerAsks.set(characterId, { side, until: this.now + 60 });
      this.sendBanner(characterId, undefined, { ask: { side, guild: g.name, drop, later, come: come.length } }); return null;
    }
    this.bannerAsks.delete(characterId);
    for (const d of drop) { this.guildDrop(a.realmId, g, d.id, 'removed'); this.guildTell(a.realmId, g, BN.LINES.dropped(d.name, d.why)); this.sendBanner(d.id, BN.LINES.dropped('You', d.why)); }
    BB.enlist(g.id, side);
    for (const [to, inv] of G.invites) if (inv.guild === g.id) G.invites.delete(to);   // an invitation made before the oath did not say so: it lapses
    for (const o of [a, ...come]) this.bannerJoined(o, g);
    this.guildTell(a.realmId, g, BN.LINES.guildSworn(g.name, side));
    return null;
  }
  private guildStep() {
    const now = Date.now();
    for (const [realmId, G] of this.guildBooks) {
      for (const [to, inv] of G.invites) if (inv.until < this.now) G.invites.delete(to);
      for (const o of G.lapse(now)) { const x = G.byId.get(o.from), y = G.byId.get(o.to); if (x) this.guildTell(realmId, x); if (y) this.guildTell(realmId, y); }
    }
  }
  private tradeName(a: Actor) { return shownName(a.mg as Guise, a.info.name); }
  private tradeOpen(a: Actor, nid?: number): string | null {
    if (a.ghost) return 'Ghosts cannot trade.';
    if (this.tradeBy.has(a.characterId)) return 'You are already trading.';
    const b = nid !== undefined ? this.byNid.get(nid) : undefined;
    if (!b || b.kind !== 'player' || b === a || b.realmId !== a.realmId || !a.known.has(b)) return 'Choose another player to trade with.';
    if (b.ghost) return 'You cannot trade with a ghost.';
    if (!b.known.has(a) || a.hidden) return 'They cannot see you.';
    { const no = this.ghDeal(a, b); if (no) return no; }   // owner 2026-12-17: a Greenhand deals with no grey or red
    if ((this.tradeSnubs.get(b.characterId + '|' + a.characterId) ?? -1e9) > this.now) return `${this.tradeName(b)} does not want to trade right now.`;
    if (!b.ch || !b.viewing) return `${this.tradeName(b)} cannot trade right now.`;
    if (this.tradeBy.has(b.characterId)) return `${this.tradeName(b)} is already trading.`;
    if (Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y) > TRADE.reach) return `Walk up to ${this.tradeName(b)} to trade.`;
    const cd = this.tradeCds.get(a.characterId) ?? -1e9; if (this.now < cd) return 'Wait a moment before you open another trade.';
    this.tradeCds.set(a.characterId, this.now + TRADE.openCd);
    const t: PlayerTrade = { id: ++this.tradeSeq, realmId: a.realmId, a: { id: a.characterId, items: [], gold: 0, ok: false }, b: { id: b.characterId, items: [], gold: 0, ok: false }, rev: 1, at: this.now };
    this.trades.set(t.id, t); this.tradeBy.set(a.characterId, t); this.tradeBy.set(b.characterId, t); this.stats.tradesOpened++;
    this.tradeSend(t, 'open'); return null;
  }
  /* what each trader sees: its own side as mine, the other's as theirs */
  private tradeSend(t: PlayerTrade, k: 'open' | 'state') {
    const A = this.actors.get(t.a.id), B = this.actors.get(t.b.id); if (!A || !B) return;
    const va = Object.assign(offerView(this.SF, A.ch, t.a), this.petOfferView(t.a), this.houseOfferView(t.a)), vb = Object.assign(offerView(this.SF, B.ch, t.b), this.petOfferView(t.b), this.houseOfferView(t.b));   // UOR-3g: pets: the deeds on each side; MP-08h-06: a house's title deed
    this.sink(A, 'trade', Object.assign({ k, id: t.id, rev: t.rev, with: { nid: B.nid, name: this.tradeName(B) }, mine: va, theirs: vb }, this.houseTradeable(A, t.a)));
    this.sink(B, 'trade', Object.assign({ k, id: t.id, rev: t.rev, with: { nid: A.nid, name: this.tradeName(A) }, mine: vb, theirs: va }, this.houseTradeable(B, t.b)));
  }
  /* any change to either side is a new revision and takes both acceptances back */
  private tradeChanged(t: PlayerTrade) { t.rev++; t.a.ok = false; t.b.ok = false; t.at = this.now; this.tradeSend(t, 'state'); }
  private tradeEnd(t: PlayerTrade, why: string) {
    if (this.trades.get(t.id) !== t) return;
    this.trades.delete(t.id); if (this.tradeBy.get(t.a.id) === t) this.tradeBy.delete(t.a.id); if (this.tradeBy.get(t.b.id) === t) this.tradeBy.delete(t.b.id);
    for (const id of [t.a.id, t.b.id]) { const x = this.actors.get(id); if (x) this.sink(x, 'trade', { k: 'closed', id: t.id, why }); }
  }
  private tradeLeft(characterId: string, how: string) {
    const t = this.tradeBy.get(characterId); if (!t) return;
    const a = this.actors.get(characterId); this.tradeEnd(t, `${a ? this.tradeName(a) : 'The other trader'} ${how}. The trade is cancelled.`);
  }
  private tradeRecheckOf(t: PlayerTrade, a: Actor) {
    const s = sideOf(t, a.characterId); if (!s) return;
    if (tradeRecheck(this.SF, a.ch, s)) this.tradeChanged(t);
  }
  /* every half second: the traders still together, alive and connected; an untouched trade closes after TRADE.idle */
  private tradeStep() {
    if (this.tradeSnubs.size > 1000) for (const [k, u] of this.tradeSnubs) if (u <= this.now) this.tradeSnubs.delete(k);
    for (const t of [...this.trades.values()]) {
      const A = this.actors.get(t.a.id), B = this.actors.get(t.b.id);
      if (!A || !B || A.ghost || B.ghost || !A.viewing || !B.viewing || A.realmId !== B.realmId) { this.tradeEnd(t, 'The trade is cancelled.'); continue; }
      if (Math.hypot(A.s.x - B.s.x, A.s.y - B.s.y) > TRADE.keep) { this.tradeEnd(t, 'You moved apart. The trade is cancelled.'); continue; }
      if (this.now - t.at > TRADE.idle) { this.tradeEnd(t, 'The trade window closed: nothing changed for five minutes.'); continue; }
      if (this.petOffersRecheck(t) || this.houseOffersRecheck(t)) this.tradeChanged(t);   // UOR-3g: a pet that died, wandered off, went hungry or was stabled leaves the offer; MP-08h-06: a house that fell, owes upkeep or changed
    }
  }
  /* ---------- UOR-3g: pets through the trade window (docs/server/TRADE.md "Pets") ----------
     The era's secure pet trading (Feb 2000): a pet of yours, alive, beside you, content enough (TRADE.petLoyal) and not a summon,
     a ridden horse or a loaded pack animal, goes on your side as a deed; when both accept, it changes master with the items, and
     both characters' pet rows go into the same one write as the items (gateway progressOf carries savedPets). */
  private petTradeRefusal(a: Actor, c: Creature | undefined): string | null {
    const mine = !!c && !!c.pet && c.pet.owner === a.characterId;
    return petOfferRefusal({ found: !!c, mine, summon: !!(c && c.summon), dead: !!c && (c.dead || c.hp <= 0), sameRealm: !!c && c.realmId === a.realmId,
      dist: c ? Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) : Infinity, loyal: c && c.pet ? c.pet.loyal : 0, packed: !!(c && c.pet && c.pet.pack && c.pet.pack.length),
      ridden: mine && !!a.pets && !a.pets.some(r => r.id === c!.pet!.row) });
  }
  private petOfferView(s: TradeSide) {
    if (!s.pets || !s.pets.length) return {};
    const sp: Record<string, { n?: string }> = this.creatureOpts ? this.creatureOpts.data.species : {};
    return { pets: s.pets.map(o => { const c = this.petLive.get(o.nid); return { nid: o.nid, type: o.type, name: RH.name(c && c.hue, (sp[o.type] && sp[o.type].n) || o.type), ...(c && c.hue ? { hue: c.hue } : {}), loyal: c && c.pet ? c.pet.loyal : 0 }; }) };   // owner 12-19: a rare coat is named on the offer
  }
  /* the pets still offerable on both sides; those that are not leave the offer. true when an offer changed */
  private petOffersRecheck(t: PlayerTrade): boolean {
    let changed = false;
    for (const s of [t.a, t.b]) {
      if (!s.pets || !s.pets.length) continue;
      const a = this.actors.get(s.id);
      for (let i = s.pets.length - 1; i >= 0; i--) {
        const o = s.pets[i], c = this.petLive.get(o.nid);
        if (!a || !c || c.pet!.row !== o.row || this.petTradeRefusal(a, c)) { s.pets.splice(i, 1); changed = true; }
      }
    }
    return changed;
  }
  /* both accepted this revision: both offers move in one step, all or nothing in memory, then both characters' items are
     written as one transaction (onPair). A refusal (no room, something gone, a write still being saved) puts everything back
     and takes the acceptances back; nothing moved and the trade stays open. */
  private tradeCommit(t: PlayerTrade): string | null {
    const SF = this.SF, A = this.actors.get(t.a.id), B = this.actors.get(t.b.id);
    const undoAccept = (why: string) => { t.a.ok = false; t.b.ok = false; this.tradeSend(t, 'state'); return why; };
    if (!A || !B || !A.ch || !B.ch || A.ghost || B.ghost) { this.tradeEnd(t, 'The trade is cancelled.'); return null; }
    if (Math.hypot(A.s.x - B.s.x, A.s.y - B.s.y) > TRADE.reach + .5) return undoAccept('Stand together to trade.');
    if (this.hasTransit(A.characterId) || this.hasTransit(B.characterId)) return undoAccept('Something you dropped or picked up is still being saved. Accept again in a moment.');
    let snapA: any = null, snapB: any = null, marks: ReturnType<Ledger['mark']>[] = [];
    try {
      const block = this.pairBlock(A, B); if (block) return undoAccept(block);
      { const no = this.ghDeal(A, B); if (no) { this.tradeEnd(t, no); return null; } }   // one of them turned grey or red with the window open
      if (tradeRecheck(SF, A.ch, t.a) || tradeRecheck(SF, B.ch, t.b) || this.petOffersRecheck(t) || this.houseOffersRecheck(t)) { this.tradeChanged(t); return 'The offer changed. Look again before you accept.'; }
      /* MP-08h-06: a house on either side: every check of a transfer again (nothing owed or unsaved, no vendors, the receiver's
         account owns no house), now, with both standing here */
      for (const [s, G, R] of [[t.a, A, B], [t.b, B, A]] as [TradeSide, Actor, Actor][]) {
        if (!s.house) continue;
        const h = this.housesOf(G.realmId).get(s.house.id); if (!h) return undoAccept(HOUSE_TRADE_LINES.gone);
        const why = this.houseTradeWhy(h, G, R, false); if (why) return undoAccept(why);
        if (!(R.houseAwayAt !== undefined && R.houseAwayAt >= (s.house.at ?? Infinity))) { this.houseAwayCheck(R.characterId); s.house.at = this.now; return undoAccept('Checking that ' + this.tradeName(R) + ' can take a house. Accept again in a moment.'); }   // review H1
      }
      /* UOR-3g: each keeps at most the follower limit after the trade (a ridden horse is a follower; stabled pets are not) */
      const pa = (t.a.pets || []).length, pb = (t.b.pets || []).length;
      if (pa || pb) {
        if (!A.pets || !B.pets) return undoAccept('Pets are not online on this server.');
        /* SBX-14: counted in control slots, and only for a side that takes a pet in (one kept over the limit from before stays) */
        const sa = followerSlots(SF, t.a.pets), sb = followerSlots(SF, t.b.pets);
        if (pa && petsAfter(followerSlots(SF, B.pets), sb, sa) > petLimit(SF)) return undoAccept(PET_TRADE_LINES.full(this.tradeName(B)));
        if (pb && petsAfter(followerSlots(SF, A.pets), sa, sb) > petLimit(SF)) return undoAccept(PET_TRADE_LINES.full(this.tradeName(A)));
      }
      /* all or nothing in memory: copies of both characters and the journal marks; an exception or a refusal puts them back */
      snapA = structuredClone(A.ch); snapB = structuredClone(B.ch);
      marks = this.ledger ? [this.ledger.mark(A.characterId, A.realmId), this.ledger.mark(B.characterId, B.realmId)] : [];
    } catch (e) { this.fault('trade', e); return undoAccept('The trade could not be completed.'); }
    const petsA0 = A.pets ? A.pets.slice() : undefined, petsB0 = B.pets ? B.pets.slice() : undefined, petStates: [Creature, PetState][] = [];   // UOR-3g: what a pet move changes, to put back
    const houseUndo: (() => void)[] = [];   // MP-08h-06: a house moved, to put back
    const putBack = () => {
      for (const u of houseUndo.splice(0).reverse()) u();
      for (const [x, s0] of [[A, snapA], [B, snapB]] as [Actor, any][]) { for (const k of Object.keys(x.ch)) if (!(k in s0)) delete x.ch[k]; Object.assign(x.ch, s0); }
      for (const m of marks) this.ledger!.rollback(m);
      A.pets = petsA0; B.pets = petsB0; for (const [c, st] of petStates) c.pet = st;
    };
    let moved: ItemMove[] = [], why: string | null = null, petMoves: { pet: string; type: string; from: string; to: string }[] = [];
    let houseMoves: { house: string; plan: string; name: string; from: string; to: string; keys: any[] }[] = [], tradeRow: { tx: string } | null = null;
    const gA0 = goldOf(SF, A.ch), gB0 = goldOf(SF, B.ch);
    try {
      const outA = takeOut(SF, A.ch, t.a), outB = takeOut(SF, B.ch, t.b);
      if (!outA.ok) why = outA.why; else if (!outB.ok) why = outB.why;
      else {
        const inB = putIn(SF, outA.box, B.ch, A.characterId, B.characterId);
        if (!inB.ok) why = `${this.tradeName(B)} cannot take that: ${inB.why}.`;
        else {
          const inA = putIn(SF, outB.box, A.ch, B.characterId, A.characterId);
          if (!inA.ok) why = `${this.tradeName(A)} cannot take that: ${inA.why}.`;
          else moved = inB.moved.concat(inA.moved);
        }
      }
      if (why) { putBack(); return undoAccept(why); }
      petMoves = this.tradePetsMove(A, B, t.a, petStates).concat(this.tradePetsMove(B, A, t.b, petStates));   // UOR-3g: after the items, which can still refuse
      houseMoves = this.tradeHouseMove(A, B, t.a, houseUndo).concat(this.tradeHouseMove(B, A, t.b, houseUndo));   // MP-08h-06: the house last: its keys are the receiver's
      /* a split part arrives without an id: it gets one no item of either trader holds */
      const seen = new Set<string>(allItems(A.ch).concat(allItems(B.ch)).map((i: any) => i.sid).filter((x: any) => typeof x === 'string'));
      const fresh = (ch: any) => allItems(ch).filter((i: any) => typeof i.sid !== 'string');
      const used = new Set(seen); stamp(SF, fresh(A.ch), used); stamp(SF, fresh(B.ch), used);
      const dA = goldOf(SF, A.ch) - gA0, dB = goldOf(SF, B.ch) - gB0;
      if (dA + dB !== 0) throw new Error(`a trade did not conserve gold (${dA} + ${dB})`);
      const keyMoves = houseMoves.flatMap(x => x.keys.map(k => ({ sid: k.sid, def: LOCKS.KEY, qty: 1, from: 'house:' + x.house, to: x.to } as ItemMove)));   // MP-08h-06: the new owner's two keys
      if (this.ledger) tradeRow = this.ledger.character(A.characterId, { realm: A.realmId, op: 'trade', req: null, moves: { [A.characterId]: dA, [B.characterId]: dB }, items: moved.concat(keyMoves), detail: Object.assign({ trade: t.id, with: B.characterId }, petMoves.length ? { pets: petMoves } : {}, houseMoves.length ? { houses: houseMoves.map(x => ({ house: x.house, plan: x.plan, from: x.from, to: x.to })) } : {}) });
    } catch (e) {
      this.fault('trade', e);
      try { putBack(); } catch (e2) { this.fault('trade undo', e2); this.stats.undoFailed++; this.onUndoFailed(A.characterId, new UndoFailed(A.characterId, e2)); return COMMAND_UNDONE; }
      return undoAccept('The trade could not be completed.');
    }
    /* done: both are handed to the save as one write FIRST (the gateway links them, so no later write of either can land alone),
       then the trade window closes and both see what changed hands and their new backpacks */
    this.trades.delete(t.id); this.tradeBy.delete(A.characterId); this.tradeBy.delete(B.characterId); this.stats.tradesDone++;
    A.invDirty = false; B.invDirty = false;
    if (petMoves.length) this.stats.petsTraded += petMoves.length;
    /* MP-08h-06: the house is the new owner's in memory; the pair write carries its row (gateway pairJob → houseWrites). Until that
       commits, neither trader runs a value command (houseTradeOwed), and if the database refuses the row (the receiver's account
       placed a house in another realm meanwhile) the whole trade is put back (houseTradeRefused) */
    for (const x of houseMoves) {
      const h = this.housesOf(A.realmId).get(x.house);
      if (h && h.xfer) { h.xfer.tx = tradeRow ? tradeRow.tx : null; h.xfer.txBy = A.characterId; (h.xfer as any).trade = Object.assign((h.xfer as any).trade || {}, { A, B, snapA, snapB, petsA0, petsB0, petStates, id: t.id, after: this.houseTradeState(A, B) }); }
      this.houseTradeLinks.set(x.house, [A.characterId, B.characterId]);
      this.houseOffers.delete(x.house); this.stats.housesTraded++; this.stats.housesTransferred++;
    }
    this.onPair(A, B, 'trade');
    try {
      const list = (m: ItemMove[], to: string) => m.filter(x => x.to === to).map(x => ({ itemDef: x.def, qty: x.qty }));
      const pl = (to: string) => petMoves.filter(x => x.to === to).map(x => ({ type: x.type }));   // UOR-3g
      const pv = (got: string, gave: string) => (petMoves.length ? { pets: { got: pl(got), gave: pl(gave) } } : {});
      const hl = (to: string) => houseMoves.filter(x => x.to === to).map(x => ({ id: x.house, name: x.name }));   // MP-08h-06
      const hv = (got: string, gave: string) => (houseMoves.length ? { houses: { got: hl(got), gave: hl(gave) } } : {});
      this.sink(A, 'trade', Object.assign({ k: 'done', id: t.id, got: list(moved, A.characterId), gave: list(moved, B.characterId) }, pv(A.characterId, B.characterId), hv(A.characterId, B.characterId)));
      this.sink(B, 'trade', Object.assign({ k: 'done', id: t.id, got: list(moved, B.characterId), gave: list(moved, A.characterId) }, pv(B.characterId, A.characterId), hv(B.characterId, A.characterId)));
      for (const x of houseMoves) {   // everyone in the realm sees the sign's new owner
        const h = this.housesOf(A.realmId).get(x.house); if (!h) continue;
        const ev = { k: 'house', op: 'add', h: this.houseView(h) }; for (const v of this.actors.values()) if (v.viewing && v.realmId === A.realmId) this.sink(v, 'combat', ev);
      }
      for (const [c] of petStates) {
        const pp = this.populations.get(c.realmId); if (pp) pp.reown(c);
        /* whoever was fighting it under the old master stands down: a swing or a pet's order kept would now be an attack on the new one */
        for (const x of this.actors.values()) if (x.armed === c.nid) x.armed = 0;
        for (const o of this.petLive.values()) if (o.pet && o.pet.tgt === c.nid) { if (o.pet.order === 'attack') o.pet.order = 'follow'; o.pet.tgt = 0; }   // controls C14: a guard keeps guarding
      }   // everyone meets the pet again as the new master's
      this.refreshInventory(A, false); this.refreshInventory(B, false);
    } catch (e) { this.fault('trade notice', e); }
    return null;
  }
  /* ---------- MP-08h-06 (UOR-3g): a house through the trade window (docs/server/TRADE.md "Houses") ----------
     The owner's standing house goes on its side as a title deed; on the commit it passes as a transfer does (houseAccept): lists
     cleared, a new lock, two keys for the new owner, the contents, purse and clocks kept. */
  private houseTradeLinks = new Map<string, string[]>();   // house id → its two traders, until the trade's write commits
  /* a trader whose house sale is not in the database yet: nothing that can change its belongings until it is (the gateway refuses
     every such message), so the trade can be put back exactly if the database refuses the house */
  houseTradeOwed(characterId: string) { for (const l of this.houseTradeLinks.values()) if (l.includes(characterId)) return true; return false; }
  /* what both traders hold, to see at a refusal that nothing moved through them since the commit (review H1) */
  private houseTradeState(A: Actor, B: Actor) {
    const box = (c: any) => c.items.map((i: any) => (i.sid || '') + ':' + i.id + ':' + i.qty).sort().join(',');
    return [A, B].map(o => [o.ghost ? 1 : 0, o.ch ? box(o.ch.pack) : '', o.ch ? box(o.ch.bank) : '', (o.pets || []).map(r => r.id).sort().join(','), o.ch && o.ch.mount ? 1 : 0].join('|')).join('#');
  }
  /* why `G` cannot sell or give house `h` to `R` now (offer: at the offer, when an unsaved house is refused too) */
  private houseTradeWhy(h: House, G: Actor, R: Actor | null, offer: boolean): string | null {
    if (h.owner !== G.characterId || this.roleIn(h, G) !== 'owner') return HOUSE_TRADE_LINES.notMine;
    if (h.realmId !== G.realmId) return HOUSE_TRADE_LINES.gone;
    let mine = R ? (R.houseAway ?? 0) : 0;
    if (R) for (const x of this.housesOf(R.realmId).values()) if (x.account === R.accountId && x.id !== h.id) mine++;
    if (R && R.accountId === G.accountId) mine = 0;   // between two characters of one account the house stays the account's one
    void offer;
    const why = HS.transferRefusal({ role: this.roleIn(h, G), dead: G.ghost, target: !!R, self: !!R && R.characterId === G.characterId, targetDead: !!R && R.ghost,
      dist: 0, targetHouses: mine, targetKnown: !!R && R.houseAway !== undefined, ...this.handsOf(h) });
    return why === 'They cannot take a house now.' || why === 'They cannot take a house just now. Try again in a moment.' ? 'They cannot take a house right now.' : why;   // review L4: one line, never whether their account owns one
  }
  private houseTradeShown(h: House): HouseTradeView {
    const now = this.houseClock(h.realmId), plan = HS.plan(h.plan), fee = HS.upkeep(h.plan), purse = Math.max(0, Math.floor(h.up.purse || 0));
    return { id: h.id, name: h.name, plan: plan ? plan.n : h.plan, x: Math.round(h.x), y: Math.round(h.y), cond: HS.condition(h.up, now).n, things: h.store.size, purse, fee, weeks: fee > 0 ? Math.floor(purse / fee) : 0 };
  }
  private houseTradeFp(h: House) {
    const c = [...h.store.entries()].map(([sid, x]) => sid + ':' + x.it.id + ':' + x.it.qty + ':' + x.st + ':' + (x.box || '') + ':' + (x.acc || '')).sort().join(',');
    const v = this.houseTradeShown(h); return houseFingerprint(Object.assign({}, v, { cond: '' }), c + '|' + h.rev);   // the condition word moves with the clock: not a change
  }
  private houseOfferView(s: TradeSide) {
    if (!s.house) return {};
    const h = this.housesOf(this.actors.get(s.id)?.realmId ?? '').get(s.house.id);
    return h ? { house: this.houseTradeShown(h) } : {};
  }
  /* the house this trader could put on its side (its own, in this realm), told only to itself */
  private houseTradeable(a: Actor, s: TradeSide) {
    if (!this.housingOn || s.house) return {};
    for (const h of this.housesOf(a.realmId).values()) if (h.owner === a.characterId && !h.pending) return { myHouse: { id: h.id, name: h.name } };
    return {};
  }
  /* the offered houses still offerable; one that fell, changed owner, owes upkeep or took a vendor leaves the offer, and one that
     changed (contents, name, purse) is a new revision with its new fingerprint. true when an offer changed */
  private houseOffersRecheck(t: PlayerTrade): boolean {
    let changed = false;
    for (const s of [t.a, t.b]) {
      if (!s.house) continue;
      const G = this.actors.get(s.id), h = G ? this.housesOf(G.realmId).get(s.house.id) : undefined;
      if (!G || !h || h.pending || h.owner !== G.characterId || (h.up.unpaid || 0) > 0 || Math.max(0, h.up.debt || 0) > 0 || this.handsOf(h).vendors > 0) { s.house = null; changed = true; continue; }
      const fp = this.houseTradeFp(h); if (fp !== s.house.fp) { s.house.fp = fp; changed = true; }
    }
    return changed;
  }
  /* the house on `s` passes from `G` to `R` (houseAccept's transfer); `undo` gets how to put it back */
  private tradeHouseMove(G: Actor, R: Actor, s: TradeSide, undo: (() => void)[]) {
    if (!s.house) return [];
    const h = this.housesOf(G.realmId).get(s.house.id);
    if (!h || h.owner !== G.characterId || h.xfer) throw new Error('an offered house is no longer its owner\'s');
    const prev = { owner: h.owner, account: h.account, ownerName: h.ownerName, name: h.name, lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), rev: h.rev };
    const before = { dirtyBy: new Set(h.dirtyBy), up: Object.assign({}, h.up), up0: this.upWritten.get(h.id) };
    undo.push(() => {
      Object.assign(h, { owner: prev.owner, account: prev.account, ownerName: prev.ownerName, name: prev.name ?? h.name, lists: prev.lists, flags: prev.flags, rev: prev.rev, dirtyBy: before.dirtyBy, up: before.up, xfer: null });
      if (before.up0 === undefined) this.upWritten.delete(h.id); else this.upWritten.set(h.id, before.up0);
    });
    h.owner = R.characterId; h.account = R.accountId; h.ownerName = R.info.name; h.name = HS.nameAfter(h.name, prev.ownerName, R.info.name, h.plan) || h.name;   // owner call 2026-12-13
    h.lists = { coowners: [], friends: [], bans: [], names: {} }; h.flags = { keyId: newHouseKeyId(), open: false };   // the old keys open nothing now
    HS.visit(h.up, this.houseClock(h.realmId));
    const keys = this.houseKeys(R, h);   // the receiver's snapshot puts them back with the rest
    h.rev++; h.dirtyBy = new Set([R.characterId]); this.upWritten.set(h.id, this.upKey(h.up));
    h.xfer = { by: R.characterId, at: h.rev, tx: null, keys: [], prev, trade: { up: before.up, up0: before.up0 } };
    return [{ house: h.id, plan: h.plan, name: h.name, from: G.characterId, to: R.characterId, keys }];
  }
  /* the database refused a traded house (the receiver's account owns a house elsewhere): the whole trade is put back as it was
     before it, both characters' packs and banks, the pets, the house and the journal row; the gateway then writes both again. Value
     commands were refused meanwhile (houseTradeOwed), so nothing else moved through their containers. */
  private houseTradeRefused(h: House): boolean {
    const x = h.xfer as any; if (!x || !x.trade) return false;
    const T = x.trade, A: Actor = T.A, B: Actor = T.B, p = x.prev;
    /* review H1: something changed what they hold since the commit (a death, a thief, a message the gateway did not hold back): putting
       the snapshots back could copy it, so memory is not trusted: the process stops serving and saving, and the database (which holds
       the state from before the trade) is the truth */
    if (this.houseTradeState(A, B) !== T.after) { this.houseTradeLinks.delete(h.id); this.stats.undoFailed++; this.onUndoFailed(A.characterId, new UndoFailed(A.characterId, new Error('a refused house trade cannot be put back: a trader\'s belongings changed since the commit'))); return true; }
    for (const [o, s0] of [[A, T.snapA], [B, T.snapB]] as [Actor, any][]) { if (!o.ch) continue; o.ch.pack = s0.pack; o.ch.bank = s0.bank; o.ch.pack.ver = (o.ch.pack.ver || 0) + 1; o.ch.bank.ver = (o.ch.bank.ver || 0) + 1; }
    A.pets = T.petsA0; B.pets = T.petsB0;
    for (const [c, st] of T.petStates as [Creature, PetState][]) { c.pet = st; const pp = this.populations.get(c.realmId); if (pp) pp.reown(c); }
    if (x.tx && this.ledger) this.ledger.dropCharacter(x.txBy || A.characterId, x.tx);
    const R = x.by === A.characterId ? A : B, G = R === A ? B : A;
    Object.assign(h, { owner: p.owner, account: p.account, ownerName: p.ownerName, name: p.name ?? h.name, lists: p.lists, flags: p.flags, rev: p.rev, xfer: null, up: T.up }); h.saved = Math.max(h.saved, p.rev); h.dirtyBy.clear();
    if (T.up0 === undefined) this.upWritten.delete(h.id); else this.upWritten.set(h.id, T.up0);   // review L2
    R.houseAway = Math.max(1, R.houseAway ?? 0);
    this.houseTradeLinks.delete(h.id);
    this.stats.housesRefused++; this.stats.housesTraded = Math.max(0, this.stats.housesTraded - 1);
    try {
      const ev = { k: 'house', op: 'add', h: this.houseView(h) }; for (const v of this.actors.values()) if (v.viewing && v.realmId === h.realmId) this.sink(v, 'combat', ev);
      for (const o of [A, B]) if (this.actors.get(o.characterId) === o) {
        this.refreshInventory(o, false);
        this.sink(o, 'combat', { k: 'house', op: 'refused', id: h.id, msg: o === R ? 'Your account already owns a house: the trade for ' + h.name + ' is undone. Everything went back.' : h.name + ' could not pass on: their account already owns a house. The trade is undone and the house is still yours.' });
      }
      void G;
    } catch (e) { this.fault('house trade undo notice', e); }
    return true;
  }
  /* UOR-3g: the offered pets of one side change master: from `G`'s rows to `R`'s, following the new master, loyalty and hunger kept.
     Records each pet's old state in `undo` (tradeCommit's putBack restores the rows and the states) */
  private tradePetsMove(G: Actor, R: Actor, s: TradeSide, undo: [Creature, PetState][]) {
    const out: { pet: string; type: string; from: string; to: string }[] = [];
    if (!s.pets || !s.pets.length) return out;
    this.petRows(G);
    for (const o of s.pets) {
      const c = this.petLive.get(o.nid);
      if (!c || !c.pet || c.pet.owner !== G.characterId || c.pet.row !== o.row) throw new Error('an offered pet is no longer its owner\'s');
      const i = G.pets!.findIndex(r => r.id === o.row); if (i < 0) throw new Error('an offered pet has no row');
      const row = G.pets![i];
      undo.push([c, c.pet]);
      G.pets = G.pets!.filter(r => r !== row);
      const moved: PetRow = Object.assign({}, row, { order: 'follow' as const }); delete moved.bond; delete moved.bd;   // SBX-14: a pet that changes hands starts its bond again
      R.pets = R.pets!.concat([moved]);
      c.pet = Object.assign({}, c.pet, { owner: R.characterId, ownerName: R.info.name, order: 'follow' as PetOrder, tgt: 0, bondAt: this.now, bonded: false });
      out.push({ pet: row.id, type: row.type, from: G.characterId, to: R.characterId });
    }
    return out;
  }
  /* ---------- MP-01-04 (R-10): a value command is all or nothing in memory ----------
     An item or counter command changes the character's containers, the ground near it, what is in transit and its drop
     record. If the shared rules or the world throw half-way (a bug), the half-moved state must never be played or saved: the
     command runs on a copy of everything it can touch, and an exception puts all of it back and answers COMMAND_UNDONE. A
     write it already asked for is still queued, but it snapshots when its turn comes (after this), so it writes the restored
     state. If even the restore throws, UndoFailed is raised: memory is no longer trusted, and the gateway stops this process
     from serving and saving (the database still holds the state from before the command). */
  command(characterId: string, run: () => string | null, changes = true): string | null {
    const a = this.actors.get(characterId);
    let snap: CommandSnapshot | null = null;
    try { if (changes && a && a.ch) snap = this.snapshotFor(a); }   // changes false: a look (counter 'open'), nothing to put back
    catch (e) { this.fault('command snapshot', e); return COMMAND_UNDONE; }   // nothing ran yet: nothing changed
    this.guildMade = null; this.vendorMade = null; this.contractMade = null;
    try { const r = run(); this.vendorMade = null; this.contractMade = null; return r; }
    catch (e) {
      this.fault('command', e); this.stats.commandsUndone++;
      if (this.guildMade) { const m = this.guildMade as { realmId: string; g: Guild }; this.guildsOf(m.realmId).unfound(m.g); const G2 = this.guildsOf(m.realmId); this.bannerOf(m.realmId).prune(x => G2.byId.has(x)); this.guildMade = null; }   // MP-08c: a founding put back with its gold
      const cm = this.contractMade as (() => void) | null; if (cm) { this.contractMade = null; try { cm(); } catch (e4) { this.fault('contract undo', e4); this.stats.undoFailed++; throw new UndoFailed(characterId, e4); } }   // SBX-4
      const vm = this.vendorMade as (() => void) | null; if (vm) { this.vendorMade = null; try { vm(); } catch (e3) { this.fault('vendor undo', e3); this.stats.undoFailed++; throw new UndoFailed(characterId, e3); } }   // UOR-4a
      if (snap) { try { this.restoreFrom(snap); } catch (e2) { this.fault('command undo', e2); this.stats.undoFailed++; throw new UndoFailed(characterId, e2); } }
      return COMMAND_UNDONE;
    }
  }
  private snapshotFor(a: Actor): CommandSnapshot {
    const near = Math.max(ITEMS.pileJoin, ITEMS.reach, ITEMS.openReach) + 1, here: Remains[] = [];
    for (const r of this.remains.values()) {
      if (r.realmId !== a.realmId) continue;
      if (Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) <= (r.ship ? near + SHIPS.bodyReach : near)) here.push(r);   // UOR-6: a ship's hatch and planks lie away from her middle
    }
    return {
      a, ch: treeClone(a.ch), info: a.info, ctx: a.ctx, stam: a.s.stam, dirty: a.dirty, invDirty: a.invDirty,
      remains: here.map(r => ({ r, items: treeClone(r.cont.items), expires: r.expires, ver: r.cont.ver })), nidMark: this.nextNid,
      ledger: this.ledger ? this.ledger.mark(a.characterId, a.realmId) : null,
      settling: new Map(this.settling), taken: new Map(this.taken), docking: new Map(this.docking), drops: (this.dropsBy.get(a.characterId) || []).slice(), hadDrops: this.dropsBy.has(a.characterId),
    };
  }
  private restoreFrom(s: CommandSnapshot) {
    const a = s.a;
    /* the character: its own object keeps its identity (others hold the actor, not the containers) */
    for (const k of Object.keys(a.ch)) if (!(k in s.ch)) delete a.ch[k];
    Object.assign(a.ch, s.ch);
    const lookChanged = a.info !== s.info;
    a.info = s.info; a.ctx = s.ctx; a.s.stam = s.stam; a.dirty = s.dirty; a.invDirty = s.invDirty;
    /* the ground: remains the command made go, remains it emptied (and so removed) come back, with what they held */
    for (const r of [...this.remains.values()]) if (r.nid >= s.nidMark) this.removeRemains(r);   // nids only grow: these are new
    for (const o of s.remains) {
      const r = o.r; r.cont.items = o.items; r.expires = o.expires; r.cont.ver = Math.max(o.ver, r.cont.ver) + 1;
      if (!this.remains.has(r.nid)) { this.coreOf(r.realmId).ids.claim(r.id); this.remains.set(r.nid, r); this.place(r); if (r.ship) this.ships.set(r.nid, r); }   // UOR-6: a ship docked by the command comes back
    }
    this.settling.clear(); for (const [k, v] of s.settling) this.settling.set(k, v);
    this.taken.clear(); for (const [k, v] of s.taken) this.taken.set(k, v);
    this.docking.clear(); for (const [k, v] of s.docking) this.docking.set(k, v);
    if (s.hadDrops) this.dropsBy.set(a.characterId, s.drops); else this.dropsBy.delete(a.characterId);
    if (s.ledger && this.ledger) this.ledger.rollback(s.ledger);   // MP-02-04: no journal row for what did not happen
    /* everyone who saw a part of it is told how things stand again. The state is whole by now: a failure to tell is only a
       fault, never an UndoFailed (a lesson's 'gain' already sent is corrected by the next inventory or counter view) */
    try { this.tellRestored(s, lookChanged); } catch (e) { this.fault('command undo notice', e); }
  }
  private tellRestored(s: CommandSnapshot, lookChanged: boolean) {
    const a = s.a;
    this.sink(a, 'inv', inventoryOf(a.ch, this.SF, a.characterId));
    if (lookChanged) this.event(a.realmId, a.s.x, a.s.y, { k: 'look', t: a.nid, equip: a.info.equip });
    for (const o of s.remains) if (this.remains.has(o.r.nid)) this.tellRemains(o.r);   // MP-03-03: contents to its watchers only
  }
  /* the live inventory for a character that just (re)joined: the welcome's snapshot comes from the database, which can trail memory */
  sendInventory(characterId: string) { const a = this.actors.get(characterId); if (a && a.ch) this.sink(a, 'inv', inventoryOf(a.ch, this.SF, a.characterId)); }
  /* characters whose items changed through wear or arrows since they were last saved */
  takeInvDirty(): Actor[] { const out: Actor[] = []; for (const a of this.actors.values()) if (a.invDirty) { a.invDirty = false; out.push(a); } return out; }
  /* characters whose position changed since they were last saved */
  takeDirty(): Actor[] { const out: Actor[] = []; for (const a of this.actors.values()) if (a.dirty) { a.dirty = false; out.push(a); } return out; }
}
