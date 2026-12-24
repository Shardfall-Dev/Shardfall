/* shared/housing.js (SF_HOUSING): player housing's pure rules, docs/design/HOUSING.md (MP-08h-01) */
export type Side = 'S' | 'E' | 'N' | 'W';
export type Rect = [number, number, number, number];
export type Role = 'owner' | 'coowner' | 'friend' | 'anyone' | 'banned';
export type Access = 'owner' | 'coowner' | 'friend' | 'anyone';
export interface Plan { n: string; mat: string; l?: boolean; later?: boolean; foot: Record<Side, [number, number, number, number][]>; lockdowns: number; secures: number; price: number; upkeep: number }
export interface PlacedHouse { id?: string; plan: string; x: number; y: number; side: Side }
export interface PlaceWorld { W: number; H: number; mask: Uint8Array; houses?: PlacedHouse[]; occupied?: (x0: number, y0: number, x1: number, y1: number) => boolean }
export type PlaceResult = { ok: true; rects: Rect[] } | { ok: false; reason: string; text: string; tiles: [number, number][] };
export interface HouseLists { owner: string; account?: string; coowners?: string[]; friends?: string[]; bans?: string[] }
export interface Who { id: string; account?: string }
export interface Upkeep { plan: string; placed: number; at?: number; due: number; unpaid: number; retry: number | null; purse: number; visited: number; debt?: number }   // debt (MP-08h-05): weeks paid from an absent owner's bank, taken when the owner comes back
export interface Condition { id: string; n: string; unpaid: number; owed: number; days: number | null; noNewLockdowns: boolean; warn: boolean }
/* looks (docs/design/HOUSE_LOOKS.md) */
export type Look = Record<string, string>;
export declare const LOOK: Record<string, { n: string; opts: Record<string, string>; only?: string[] }>, LOOK_KEYS: string[];
export declare function lookKeys(planId: string): string[];
export declare function cleanLook(planId: string, raw: unknown): Look | null;
export declare function lookOf(look: Look | null | undefined, k: string): string | null;
export declare const LOOK_DEEDS: Record<string, Record<string, string>>;
export declare function lookDeed(k: string, c: string): string | null;
export declare function lookDeeds(planId: string, was: Look | null | undefined, look: Look | null | undefined): string[];
export declare function lookKey(look: Look | null | undefined): string;
export declare const VERSION: string;
export declare const MARGIN: number, TOWN_GAP: number, NEAR_GAP: number, GROVE: number, HOUSE_GAP: number, PLACE_REACH: number, SIGN_REACH: number, PEACE_S: number, OP_PACE_MS: number,
  MAX_PER_ACCOUNT: number, KEYS_AT_PLACING: number, REKEY_FEE: number, looseCap: number, RUINS_LIFE_S: number, RUINS_PREFIX: string, DAY: number, WEEK: number, upkeepRate: number, prepayWeeks: number, unpaidFall: number,
  visitFall: number, retryEvery: number;
export declare let decayOn: boolean;
export declare const CAPS: { coowners: number; friends: number; bans: number };
export declare const PLANS: Record<string, Plan>;
export declare const SIDES: Side[];
export declare const R: Record<'ok' | 'water' | 'ground' | 'road' | 'town' | 'starter' | 'pocket' | 'island' | 'spawn' | 'node' | 'site' | 'edge', number>;
export declare const TEXT: Record<string, string>;
export declare const ROLES: Role[];
export declare const ACTS: Record<string, Role>;
export declare const ACCESS: Access[];
export declare const FEE_STAGES: { id: string; n: string }[];
export declare const VISIT_STAGES: [number, string, string | null][];
export declare function plan(id: string): Plan | null;
export declare function deedId(id: string): string;
export declare function planOfDeed(itemId: unknown): string | null;
export declare function rects(plan: string | Plan, x: number, y: number, side: Side): Rect[];
export declare function bounds(rs: Rect[]): Rect;
export declare function inside(rs: Rect[], x: number, y: number): boolean;
export declare function gap(a: Rect[], b: Rect[]): number;
export declare function reasonName(code: number): string;
export declare function near(W: number, H: number, src: Uint8Array, r: number): Uint8Array;
export declare function maskFrom(o: { W: number; H: number; base: Uint8Array; town?: Uint8Array; starter?: { x: number; y: number; r: number }[];
  near?: Partial<Record<'road' | 'spawn' | 'node' | 'site', Uint8Array | [number, number][]>> }): Uint8Array;
export declare function packMask(m: Uint8Array): string;
export declare function unpackMask(s: string, n: number): Uint8Array;
export declare function canPlace(world: PlaceWorld, planId: string, x: number, y: number, side: string): PlaceResult;
export declare function placeRefusal(o: { dead?: boolean; housesOfAccount?: number; criminal?: boolean; murderer?: boolean; warAgo?: number | null; dist?: number; greenhand?: boolean } | null): string | null;
/* MP-08h-06: demolish, transfer, buy-back */
export declare const DEMOLISH_PEACE_S: number, BUYBACK_RATE: number;
export declare const TRANSFER: { REACH: number; OFFER_S: number };
export declare function buyBack(planId: string): number | null;
export declare function weekSoFar(u: Upkeep, now: number): number;
export interface HandsState { pending?: boolean; busy?: boolean; unpaid?: number; debt?: number; vendors?: number }
export declare function demolishRefusal(o: HandsState & { role: Role; dead?: boolean; inside?: boolean; combatAgo?: number; stored?: number; held?: boolean }): string | null;
export declare function transferRefusal(o: HandsState & { role: Role; dead?: boolean; target?: boolean; self?: boolean; targetDead?: boolean; dist?: number; targetHouses?: number; targetKnown?: boolean }): string | null;
export declare function roleOf(house: HouseLists | null, who: Who | null): Role;
export declare function may(role: Role, act: string): boolean;
export declare function secureOpen(role: Role, access: string): boolean;
export declare function listRefusal(house: HouseLists, list: string, by: Who, target: Who | null): string | null;
export declare function upkeep(planId: string): number;
export declare function fresh(planId: string, now: number): Upkeep;
export declare function charge(fee: number, purse: number, bank: number): { purse: number; bank: number } | null;
export declare function prepayRoom(h: Upkeep): number;
export declare function pass(h: Upkeep, now: number, bank?: () => number, takeBank?: (n: number) => void): { paid: number[]; unpaid: number; fell: null | 'unpaid' | 'visit' };
export declare function payArrears(h: Upkeep, gold: number): number;
export declare function visit(h: Upkeep, now: number): void;
export declare function feeStage(unpaid: number): { id: string; n: string };
export declare function visitStage(days: number): { id: string; n: string | null };
export declare function condition(h: Pick<Upkeep, 'plan' | 'unpaid' | 'due' | 'visited'>, now: number): Condition;
export declare function warning(h: Pick<Upkeep, 'plan' | 'unpaid' | 'due' | 'visited'>, now: number, near?: string | null): string | null;
/* MP-08h-02 */
export declare const SURVEY_ROD: string, SURVEY_PRICE: number, WALL: number, NAME_MAX: number;
export interface Door { x: number; y: number; axis: 'x' | 'z'; side: Side }
export declare function doorOf(plan: string | Plan, x: number, y: number, side: Side | string): Door | null;
export declare function outside(door: Door): { x: number; y: number };
export declare function walls(plan: string | Plan, x: number, y: number, side: Side | string, shut?: boolean): Rect[];
export declare function view(h: { id: string; plan: string; x: number; y: number; side: string; name: string; ownerName: string; up?: Upkeep; doorOpen?: boolean; flags?: { open?: boolean } }, now: number): { id: string; plan: string; x: number; y: number; side: string; name: string; owner: string; cond: string; door: number; pub?: number };
export declare function cleanName(s: unknown, fallback?: string): string;
export declare function defaultName(ownerName: string, planId: string): string | null;
export declare function nameAfter(name: string, oldOwner: string, newOwner: string, planId: string): string | null;
/* MP-08h-03 */
export declare const DOOR_REACH: number, DOOR_OPEN_S: number, KEY_LBL_MAX: number, LIST_NAME_MAX: number;
export declare function doorLeaf(door: Door): Rect;
export declare function doorMid(door: Door): [number, number];
export declare function nearDoor(door: Door, px: number, py: number, r?: number): boolean;
export declare function inDoorway(door: Door, px: number, py: number, r?: number): boolean;
export declare function lockOf(house: { flags?: { open?: boolean; keyId?: string } }): { locked: boolean; keyId?: string; nopick: true };
export declare function doorRefusal(o: { role: Role; inside?: boolean; open?: boolean; hasKey?: boolean } | null): string | null;
export declare function ejectRefusal(house: HouseLists, by: Who, target: Who): string | null;
export declare function unlistRefusal(house: HouseLists, list: string, by: Who, targetId: string): string | null;
export declare function listName(s: unknown): string;
/* UOR-4a: player vendors */
export declare const VENDOR: { CONTRACT: string; PRICE: number; WAGE_BASE: number; WAGE_PER: number; DAY: number; GOODS: number; PRICE_MAX: number; DESC_MAX: number; NAME_MAX: number;
  REACH: number; PLACE_REACH: number; WALL_GAP: number; SPACING: number; PER_PLAN: Record<string, number>; NAMES: string[]; TITLE: string; RESERVED: RegExp };
export declare function vendorsFor(planId: string): number;
export declare function vendorWage(goods: { price: number }[]): number;
export declare function vendorDays(gold: number, goods: { price: number }[]): number;
export declare function vendorPriceOk(n: unknown): boolean;
export declare function vendorDesc(s: unknown): string;
export declare function vendorName(s: unknown, fallback?: string): string;
export declare function wellFormed(s: unknown): boolean;
export declare function vendorFirstName(id: string): string;
export declare function vendorGoodRefusal(it: any, def: any): string | null;
export declare function vendorPlaceRefusal(o: { role: Role; inside: boolean; dist?: number; here: number; cap: number; near?: boolean; dead?: boolean; pending?: boolean } | null): string | null;
export declare function vendorSpotOk(rs: Rect[], x: number, y: number): boolean;
/* MP-08h-04: contents (lock downs and secure containers) */
export declare const STORE: { BOX: number; REACH: number; BOXES: string[]; ACCESS: Access };
export declare const ACCESS_N: Record<Access, string>;
/* SBX-2: public houses and rune libraries */
export declare const LIBRARY: { REACH: number; TOME: string };
export declare function isLibrary(it: unknown): boolean;
export declare function libraryRefusal(o: { role: Role; open?: boolean; inside?: boolean; near?: boolean; dead?: boolean } | null): string | null;
export declare function isPublic(h: { flags?: { open?: boolean } } | null | undefined): boolean;
export declare function isBox(it: unknown): boolean;
export declare function storeUsed(list: Iterable<{ st: string }> | { st: string }[]): { down: number; secure: number };
export declare function storeItemRefusal(it: any, def: any): string | null;
export declare function downRefusal(o: { role: Role; inside?: boolean; dead?: boolean; pending?: boolean; neglected?: boolean; used?: { down: number; secure: number }; plan: string; it: any; def: any; secure?: boolean } | null): string | null;
export declare function putRefusal(o: { role: Role; access: string; inside?: boolean; n?: number; it: any; def: any; dead?: boolean } | null): string | null;
