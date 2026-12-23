export type Spot = [number, number];
export interface News { k: string; t: number; road?: string; camp?: string; boss?: string; place?: string; a?: string; b?: string; victim?: string; near?: string | null; what?: string; party?: string; name?: string; lib?: number }
export interface BardDef { id: string; name: string; look: string; stops: [string, number, number][]; songs: string[] }
export interface BardAt { i: number; phase: 'play' | 'road'; venue: string; next?: string; f: number; left: number }
export interface EncRoll { kind: string; ang: number; seed: string; people?: { role: string; names: string[]; tag: string }; beasts?: [string, number][] }
export declare const VERSION: string;
export declare function hash(s: string): number;
export declare function unit(s: string): number;
export declare function pickOf<T>(list: T[], s: string): T;
export declare function absHours(day: number, hour: number): number;
export declare const BARDS: BardDef[];
export declare const BARD_PACE: number;
export declare const BARD_EVERY: number;
export declare function cycleOf(b: BardDef): number;
export declare function bardAt(b: BardDef, h: number): BardAt;
export declare function roadKey(b: BardDef, i: number): string;
export declare function along(road: Spot[] | number[][] | undefined, f: number): { x: number; y: number; dx: number; dy: number; len: number } | null;
export declare function lengthOf(road: Spot[] | number[][]): number;
export declare function townOfVenue(v: string): string;
export declare function fill(s: string, o: Record<string, string>): string;
export declare function bardLine(b: BardDef, at: BardAt, sec: number, townName: (t: string) => string): string;
export declare const CRIERS: Record<string, string>;
export declare const CRY: { every: number; hear: number; newsHours: number; keep: number };
export declare function hourCall(hour: number, townName: string): string;
export declare const SHIPS: [string, string, string, number][];
export declare function shipLine(town: string, hour: number): string | null;
export declare function newsLine(n: News, townName: (t: string) => string): string | null;
export declare function newsOk(n: unknown): boolean;
export declare function addNews(list: News[], n: News): News[];
export declare function crierLine(town: string, townName: (t: string) => string, hour: number, absH: number, sec: number, news: News[]): string;
export declare const ENC: { cell: number; slot: number; life: number; near: number; mid: number; starter: number; peopleR: number[]; beastR: number[]; chance: number[]; hear: number; every: number };
export declare const PEOPLE: Record<string, { role: string; n: [number, number]; tag: string; names: string[]; lines: string[] }>;
export declare const KINDS: string[];
export declare function code(band: number, kind: string, starter: boolean): number;
export declare function decode(c: number): { band: number; kind: string; starter: boolean } | null;
export declare function bandOf(d: number): number;
export declare const STARTER_FAIR: string[];
export declare const BANDIT_LINES: string[];
export declare function encTypes(): string[];
export declare function encRoll(code: number, cx: number, cy: number, slot: number): EncRoll | null;
export declare function cellOf(x: number, y: number): [number, number];
export declare function codeAt(grid: { w: number; h: number; codes: number[] } | null, cx: number, cy: number): number;
export declare function plural(w: string): string;
export declare function encNews(e: EncRoll, names: Record<string, string>): string | null;
export declare function personLine(tag: string, k: number, seed: string, o: Record<string, string>): string;
export declare function stepToward(canStand: (x: number, y: number) => boolean, x: number, y: number, gx: number, gy: number, s: number): [number, number] | null;
export interface Lands { done: boolean; ids: Record<string, number>; of(x: number, y: number): number; step(budget: number): boolean }
export declare const LANDS_STEP: number;
export declare function lands(W: number, H: number, pass: (x: number, y: number) => boolean, seeds: [string, number, number][]): Lands;
export declare function nearestOnLand<T extends [string, number, number]>(list: T[], x: number, y: number, lands: Lands | null): T | null;
