/* shared/wildplaces.js (SF_WILDPLACES): the wild places, their named foes, their caches and each region's goods (docs/design/WILD_PLACES.md) */
export type Rng = () => number;
export interface Site { id: string; x: number; y: number; n: string; c: [string, string]; foe: string | null; say: string; props: [string, number, number][] }
export interface Foe { base: string; tint: string; k: number; mon: Record<string, any> }
export interface CacheState { at: number; n: number | null }
export interface Seen { n: number; left: number; near: boolean }
export type Act = { do: 'fill' } | { do: 'fade'; left: number };
export declare const VERSION: string;
export declare const CFG: { first: [number, number]; again: [number, number]; clear: number; life: number; touched: number; every: number; noticeR: number; lookR: number; keepOff: number; resp: number };
export declare const CACHE: { quiet: { gold: [number, number]; goods: number }; held: { gold: [number, number]; goods: number }; rare: number };
export declare const SPOILS: { ch: number; diff: number };
export declare const GOODS: Record<string, [string, number, number, number][]>;
export declare const FOES: Record<string, Foe>;
export declare const SITES: Site[];
export declare const ART: Record<string, string>;
export declare const LINES: { notice(n: string): string; look(s: Site): string };
export declare function byId(id: string): Site | null;
export declare function at(x: number, y: number): Site | null;
export declare function near(x: number, y: number, r: number): Site | null;
export declare function goods(region: string, n: number, rng: Rng): [string, number][];
export declare function spoils(who: string, region: string | null | undefined, d: any, rng: Rng): [string, number] | null;
export declare function fill(s: Site, region: string, rng: Rng): { gold: number; goods: [string, number][]; rare: boolean };
export declare function wait(first: boolean, rng: Rng): number;
export declare function items(SF: any, s: Site, rng: Rng): any[];
export declare function make(SF: any, id: string, q: number): any;
export declare function fresh(now: number, rng: Rng): CacheState;
export declare function think(st: CacheState, now: number, seen: Seen, rng: Rng): Act | null;
export declare function spawners(): { type: string; x: number; y: number; r: number; site: string }[];
