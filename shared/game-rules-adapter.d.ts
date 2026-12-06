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
  checkStoredItem(row: { item_def: string; qty: number; container: string; slot: string | null }): string | null;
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
  /* Server Living World: stable actor ids and the offline save's creature rows (src/world.js) */
  newIds(saved?: { next: number }): SimIds;
  packCreatures(list: SimCreatureRow[]): unknown[][];
  unpackCreatures(rows: unknown, o: { validType(t: unknown): boolean; capOf(spawnerKey: unknown): number; maxHp(t: string): number }): { list: SimCreatureRow[]; dropped: number; why: Record<string, number> };
  /* MP-04-02 (townsfolk): daily schedules and the tile path search (src/world.js) */
  scheduleAt(blocks: unknown[][], hour: number): { act: string; place: string; from: number; to: number; i: number } | null;
  newSearch(o: SimSearchOpts): SimSearch;
  smoothPath(path: number[][], clear: (ax: number, ay: number, bx: number, by: number) => boolean): number[][];
}
export interface SimSearchOpts { sx: number; sy: number; gx: number; gy: number; passable(x: number, y: number): boolean; canStep?(x: number, y: number, nx: number, ny: number): boolean; cost?(x: number, y: number): number; minCost?: number; maxNodes?: number; goalR?: number; bounds?: number[] }
export interface SimSearch { status: 'running' | 'found' | 'failed'; path: number[][] | null; expanded: number; reason: string | null; step(budget: number): 'running' | 'found' | 'failed' }
export interface SimRng { (): number; state(): number; setState(s: number): void }
export interface SimIds { named(prefix: string, name: string): string; seq(prefix: string): string; claim(id: string): boolean; release(id: string): void; has(id: string): boolean; save(): { next: number }; readonly size: number }
export interface SimCreatureRow { id: string; type: string; sp: string; x: number; y: number; hp: number; hx: number; hy: number; pack?: number; lead?: boolean; hidden?: boolean; purse?: number; fedAgo?: number }
export declare function loadSim(srcDir?: string): SimApi;
