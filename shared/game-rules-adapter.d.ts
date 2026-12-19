export interface ItemRecord { container: 'pack' | 'bank' | 'equip'; slot: string | null; position: number; item_def: string; qty: number; props: Record<string, unknown> }
export interface BuiltCharacter {
  name: string; nameKey: string; body: 'male' | 'female'; appearance: Record<string, string>;
  str: number; dex: number; int: number; statLocks: Record<string, string>; skills: Record<string, { v: number; lock: string }>;
  template: string; startingTown: string; boundShrine: string; hp: number; stam: number; mana: number;
  position: Record<string, unknown>; hotbar: unknown[]; spells: string[]; kitNotes: string[]; kit: { ok: boolean; weight: number; cap: number; stage: number };
  rulesVersion: Record<string, number>; items: ItemRecord[];
}
export interface CreationResult { ok: boolean; errors: string[]; field: Record<string, string[]>; value: any }
export interface RulesApi {
  SF: any; RULES_VERSION: Record<string, number>;
  nameKey(name: string): string;
  validateCreation(payload: unknown): CreationResult;
  buildCharacter(value: any): BuiltCharacter;
  checkStoredItem(row: { item_def: string; qty: number; container: string; slot: string | null; props?: Record<string, unknown> | null }): string | null;
  creationOptions(): Record<string, unknown>;
  characterFromRows(row: any, items: any[]): any;
  itemName(id: string): string; townName(id: string): string; title(ch: any): string;
}
export declare function load(srcDir?: string): RulesApi;
export interface SimClock { hourAt(t: number): number; dayAt(t: number): number; periodAt(t: number): string; secondsPerHour(): number; readonly dayMinutes: number }
export interface SimFactions { hostile(a: string, b: string): boolean; friendly(a: string, b: string): boolean }
export interface SimApi {
  CLOCK: { dayMinutes: number; startHour: number };
  newClock(saved?: { dayMinutes?: number; offset?: number }, cfg?: { dayMinutes?: number; startHour?: number }): SimClock;
  lightAt(hour: number): { dark: number; period: string };
  activityOf(hours: string, period: string): 'active' | 'rest' | 'sleep';
  senseRange(p: { sight: number; hear: number; nightVision: number }, c: { dark: number; activity: string; alert: boolean }): { sight: number; hear: number };
  detect(p: { sight: number; hear: number; nightVision: number }, c: { dark: number; activity: string; alert: boolean }, d: number, o: { los: boolean; moving: boolean; noisy: boolean; hidden: boolean }): 'seen' | 'heard' | null;
  newFactions(rules: unknown, opt?: unknown): SimFactions; FACTION_RULES: unknown;
  stream(seed: number, name: string): SimRng;
  /* MP-04-01: the living market's pure rules (src/world.js, Living World phase 7), used by server/src/world/market.ts */
  MKT_CFG: { restock: number; decay: number; lo: number; hi: number; slope: number; sellLo: number; sellHi: number; sellSlope: number; min: number; minStack: number; trickle: number; purse: number; purseCap: number; purseRefill: number; perInput: number };
  mktTarget(price: number, stack: boolean): number;
  mktEssential(id: string, isReagent: boolean): boolean;
  /* MP-04-01b: what the travelling merchant loads for a leg (src/world.js SIM.traderCargo), used by server/src/world/merchant.ts */
  traderCargo(stock: string[], prices: Record<string, number>, rnd: () => number, value?: number): { id: string; qty: number }[];
  /* MP-04-01c: the raids on the merchant and NPC deaths (src/world.js), used by server/src/world/raids.ts and merchant.ts */
  AMB_CFG: { gap: [number, number]; first: [number, number]; size: number; minSize: number; shock: number; sight: number; wait: number; reach: number; drop: number; clear: number; escortR: number; escortWait: number; help: number; recover: number; hurt: number };
  raidReady(s: { now: number; at: number | null; members: number; cargo: number; leaving: boolean; escortNear: boolean; cleared: boolean }, cfg?: unknown): { go: boolean; why: string };
  raidWithdraw(s: { phase: string; start: number; alive: number; fit: number; waited?: number; merchantDist?: number; merchantSafe?: boolean; plunder?: number; carrying?: boolean }, cfg?: unknown): string | null;
  cargoDrop(hpF: number, cargo: number, raiders: number, cfg?: unknown): boolean;
  shareLoot<T>(items: T[], n: number, price?: (it: T) => number): T[][];
  NPCD_CFG: { back: number; unseen: number };
  /* MP-04-04d: the wandering adventurers (src/world.js, Living World phase 5), used by server/src/world/adventurers.ts */
  ADV_CFG: { res: string; ghostWait: number; fleeAt: number; bandageAt: number; potionAt: number; healSpellAt: number; returnValue: number; stock: { bandage: number; draught: number; arrow: number; reagent: number };
    short: { bandage: number; arrow: number; reagent: number }; repairBelow: number; hunt: { min: number; max: number }; sight: number; leash: number; searchFor: number; grounds: number; dayStart: number; nightAt: number };
  ADV_STYLES: Record<string, { style: string; str: number; dex: number; int: number; skills: Record<string, number>; weapon: string | null; shield: string | null; wear: string[]; kit: Record<string, number>; cloth: string; spells?: string[]; crim?: string }>;
  ADV_ROSTER: [string, string, string, number, string][];
  advChoose(s: unknown, cfg?: unknown): { act: 'flee' | 'fight' | 'town' | 'return' | 'hunt'; why: string[] };
  advTarget<C extends { id: unknown; dist: number; hpF: number; ratio: number; onMe: boolean; onFriend: boolean; hostile: boolean }>(cands: C[], courage: number, sight: number): C | null;
  advSpell(s: unknown, spells: string[], info: (id: string) => any): { id: string; self: boolean } | null;
  advShopping(style: string, have: Record<string, number>, gold: number, prices: Record<string, number>, reagents: string[], cfg?: unknown): { buys: { id: string; qty: number; cost: number }[]; left: number };   // MP-04-04e
  npcdPurse(prof: string | undefined, own: number | undefined, rnd: number, cfg?: unknown): number;
  /* MP-04-04e part 3: the Ashfen outlaws and dungeon expeditions (src/world.js), used by adventurers.ts and expeditions.ts */
  CRIM_CFG: { preyRatio: number; preyOnPlayer: boolean; crimeGap: number; bodySight: number; guardWary: number; sight: number };
  crimPrey<C extends { id: unknown; dist: number; ratio: number; guarded: boolean; hpF?: number }>(cands: C[], cfg?: unknown): C | null;
  crimBody<C extends { key: unknown; dist: number; lawful: boolean; items: number; guarded: boolean }>(cands: C[], cfg?: unknown): C | null;
  EXP_CFG: { every: number; rest: number; kills: number; levelKills: number; time: number; levelTime: number; retreatAt: number; supplies: { bandage: number; reagent: number; arrow: number };
    extra: { bandage: number; draught: number; arrow: number; reagent: number }; power: number[]; follow: number; haul: number; chance: number; overrun: number };
  expReady(s: unknown, cfg?: unknown): { ok: boolean; why?: string; deep?: number };
  expNext(s: unknown, cfg?: unknown): { act: 'retreat' | 'deeper' | 'stay'; why: string };
  /* Server Living World: stable actor ids and the offline save's creature rows (src/world.js) */
  newIds(saved?: { next: number }): SimIds;
  packCreatures(list: SimCreatureRow[]): unknown[][];
  unpackCreatures(rows: unknown, o: { validType(t: unknown): boolean; capOf(spawnerKey: unknown): number; maxHp(t: string): number; validHue?(type: string, hue: unknown): boolean; validQ?(type: string, q: number): boolean }): { list: SimCreatureRow[]; dropped: number; why: Record<string, number> };
  /* MP-04-04a: a camp's clearance record (src/world.js SIM.newCamp), times in the caller's seconds */
  newCamp(def: { id: string; cap: number; recover?: number; trickle?: number }, saved?: SimCampSave): SimCamp;
  /* MP-04-04b: camp trips and distant fights (src/world.js, Living World phase 7 step 2) */
  PATROL_CFG: { spacing: number; minAlong: number; legTime: number; joinMax: number; ground: number[]; grounds: number; encEvery: number; encMax: number; encGroup: number; encTick: number; encTime: number; escape: number };
  huntGrounds(den: { x: number; y: number }, spawns: { x: number; y: number; n: number; type: string }[], prey: string[] | null, cfg?: unknown): { x: number; y: number; n: number; d: number }[];
  pickGround<G extends { n: number }>(grounds: G[], r: number): G | null;
  resolveEncounter<R extends { id: string; side: 'a' | 'b'; hp: number }>(fighters: R[], o: { rng: () => number; hit?(atk: number, def: number): number; mit?(v: number, f: R): number }, cfg?: unknown):
    { secs: number; winner: 'a' | 'b' | null; rows: { id: string; hp: number; out: 'dead' | 'fled' | 'stood'; killer: string | null; blows: number; used: number }[] };
  /* MP-04-02 (townsfolk): daily schedules and the tile path search (src/world.js) */
  scheduleAt(blocks: unknown[][], hour: number): { act: string; place: string; from: number; to: number; i: number } | null;
  newSearch(o: SimSearchOpts): SimSearch;
  smoothPath(path: number[][], clear: (ax: number, ay: number, bx: number, by: number) => boolean): number[][];
}
export interface SimCampSave { ever?: boolean; cleared?: boolean; clearedAt?: number | null; nextAt?: number; clears?: number }
export interface SimCamp {
  readonly id: string; readonly cap: number; readonly recover: number; readonly trickle: number;
  alive: number; ever: boolean; cleared: boolean; clearedAt: number | null; nextAt: number; clears: number;
  recovering(t: number): boolean; canSpawn(t: number): boolean;
  spawned(t: number): 'recovering' | 'recovered' | null; died(t: number): 'cleared' | null; removed(): void; save(): SimCampSave;
}
export interface SimSearchOpts { sx: number; sy: number; gx: number; gy: number; passable(x: number, y: number): boolean; canStep?(x: number, y: number, nx: number, ny: number): boolean; cost?(x: number, y: number): number; minCost?: number; maxNodes?: number; goalR?: number; bounds?: number[] }
export interface SimSearch { status: 'running' | 'found' | 'failed'; path: number[][] | null; expanded: number; reason: string | null; step(budget: number): 'running' | 'found' | 'failed' }
export interface SimRng { (): number; state(): number; setState(s: number): void }
export interface SimIds { named(prefix: string, name: string): string; seq(prefix: string): string; claim(id: string): boolean; release(id: string): void; has(id: string): boolean; save(): { next: number }; readonly size: number }
export interface SimCreatureRow { id: string; type: string; sp: string; x: number; y: number; hp: number; hx: number; hy: number; pack?: number; lead?: boolean; hidden?: boolean; purse?: number; fedAgo?: number; bag?: any[]; hue?: string; q?: number }   // bag: a rolled pack (SF-QA-024; online MP-05-08b); hue: a rare coat (shared/rarehues.js)
export declare function loadSim(srcDir?: string): SimApi;
