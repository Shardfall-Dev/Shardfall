/* shared/altars.js (SF_ALTARS, SBX-10): the blood altars' sites, bosses and the rite's rules */
export type Spot = [number, number];
export type Phase = 'idle' | 'rite' | 'boss' | 'cool';
export interface Site { id: string; n: string; kind: string; x: number; y: number; stages: [string, number, number][]; boss: string }
export interface Boss { base: string; tint: string; mon: Record<string, any> }
export interface State { ph: Phase; stage: number; kills: number; made: number; serial: number; quiet: number; next: number; at: number; up: boolean; until: number }
export interface Sense { wake: boolean; near: boolean; alive: number; boss: boolean }
export interface Act { do: 'wake' | 'stage' | 'spawn' | 'boss' | 'fail' | 'cooled' | 'won'; type?: string; stage?: number; last?: boolean }
export interface View { id: string; ph: Phase; stage: number; kills: number; need: number; left: number }
export declare const VERSION: string;
export declare function hash(s: string): number;
export declare function unit(s: string): number;
export declare const CFG: { wakeR: number; holdR: number; leave: number; ring: [number, number]; every: number; bossAfter: number; cool: number; tellR: number; stateEvery: number };
export declare const SITES: Site[];
export declare function byId(id: string): Site | null;
export declare const BOSSES: Record<string, Boss>;
export declare function types(): string[];
export declare const LINES: { wake(n: string): string; stage: string[]; boss(b: string): string; won(n: string): string; failed(n: string): string; cold(n: string): string; idle(n: string): string };
export declare function fresh(): State;
export declare function need(site: Site, st: State): number;
export declare function view(site: Site, st: State, now: number): View;
export declare function viewOk(v: unknown): boolean;
export declare function think(site: Site, st: State, now: number, sense: Sense): Act[];
export declare function unspawn(st: State, boss: boolean): void;
export declare function killed(site: Site, st: State, now: number, boss: boolean): Act[];
export declare function spots(site: Site, n: number, k?: number): Spot[];
export declare function bossSpots(site: Site): Spot[];
export declare function lineOf(site: Site, act: Act, bossName?: string): string | null;
export declare function cap(s: string): string;
