/* shared/warband.js (SF_WARBAND): the warband event's numbers, bands, roads and words (docs/design/WARBAND.md) */
export type Spot = [number, number];
export type Phase = 'muster' | 'march' | 'stand' | 'won' | 'left';
export interface Hoard { loot: Record<string, number[]>; rare: [string, number][]; diff: number }
export interface Band { n: string; from: string; chief: string; tough: number; ranks: [string, number][]; hoard: Hoard }
export interface Path { id: string; band: string; town: string; pts: Spot[] }
export interface Chief { base: string; tint: string; mon: Record<string, any> }
export declare const VERSION: string;
export declare const CFG: { first: Spot; gap: Spot; minPlayers: number; muster: number; stand: number; pace: number; fought: number; over: number; near: number; fold: number; foldAfter: number; ring: Spot; back: Spot;
  active: number; alive: [number, number, number]; ranks: [number, number, number]; chief: [number, number, number]; weak: number; strong: number; ease: { hp: number; dmg: number; atk: number; def: number; chief: number; ranks: number; guard: number }; share: number; taken: number; owedFor: number; keep: number; farEvery: number; nearEvery: number; tellR: number };
export declare const CHIEFS: Record<string, Chief>;
export declare const BANDS: Record<string, Band>;
export declare const PATHS: Path[];
export declare const PHASES: Phase[];
export declare const LINES: { muster(b: Band, t: string): string; march(b: Band, t: string): string; stand(b: Band, t: string): string; half(b: Band): string; chief(b: Band, c: string): string; won(b: Band, c: string): string; left(b: Band, t: string): string; share(b: Band, what: string): string; small(b: Band): string };
export declare function pathById(id: string): Path | null;
export declare function townName(id: string): string;
export declare function pathLen(p: Path): number;
export declare function at(p: Path, d: number): Spot;
export declare function types(): string[];
export declare function aliveFor(b: Band, f: number): number;
export declare function ranksFor(b: Band, f: number, lvl?: number): number;
export declare function guardFor(b: Band, f: number, lvl?: number): number;
export declare function chiefHp(f: number, lvl?: number): number;
export declare function shareFor(lvl: number): number;
export declare const CRAFTS: string[];
export declare const AIDS: string[];
export declare function might(skill: (id: string) => number, maxHp: number): number;
export declare function levelFor(might: number): number;
export declare function eased<T extends { hp: number; dmg?: number[]; atk?: number; def?: number; armor?: number }>(d: T, lvl: number): T;
export declare function pick(b: Band, u: number): string;
export declare function post(i: number): Spot;
export declare function dice(seed: number): () => number;
export declare function cap(s: string): string;
export declare function cry(p: Path, ph: Phase, k: number): string | null;
export declare function viewOk(v: unknown): boolean;
