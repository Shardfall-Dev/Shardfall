import type { World } from './collision';
export interface MoveInput { x: number; y: number; want: number; sprint?: boolean }
export interface MoveState { x: number; y: number; stam: number; lastDrain?: number; sect?: number; t?: number; sc?: number; sl?: number }
export interface MoveCtx { walk: number; sprint: number; drain: number; regen: number; delay: number; stamMax: number; armourSpd: number; enc: { speed: number; stam: number; run: boolean }; ghost: boolean; ride?: boolean }
export declare const STEP: number;
export declare const STAIR_CD: number[];
export declare const MOVE_SCALE: number;
export declare const SHALLOWS: number;
export declare const WADE: number;
export declare const SLOW: number;
export declare function cleanInput(i: unknown): { x: number; y: number; want: number; sprint: boolean };
export declare function facing(sect: number | undefined, vx: number, vy: number): number | undefined;
export declare const EASE: { lip: number; reach: number; ahead: number; straight: number };
export declare function walk(can: (x: number, y: number) => boolean, pos: { x: number; y: number }, dx: number, dy: number): number;
export declare function step(world: World, s: MoveState, input: MoveInput, ctx: MoveCtx, COL: any): { moved: number; speed: number; sprinting: boolean; stair: [number, number, number, number, number] | null };
export declare function ctxFor(SF: any, ch: any): MoveCtx;
export declare const PREY: { burst: number; burstT: number; run: number; rest: number; limp: number };
export declare function preyFlee(speed: number, since: number, fresh: boolean, hurt: boolean): number;
export declare const FLEE: { look: number[]; turns: number[]; hold: number; window: number; gain: number; calm: number };
export declare function fleeStuck(o: { fleeProg?: { t: number; x: number; y: number } | null }, x: number, y: number, t: number): boolean;
export declare function fleeWay(ux: number, uy: number, open: (dx: number, dy: number) => boolean, side?: number): [number, number, number] | null;
export declare const PACK: { near: number; ring: number; close: number; on: number; step: number; slots: number[] };
export declare function packSlot(n: number): number;
export declare function packFlank(tx: number, ty: number, lx: number, ly: number, x: number, y: number, slot: number, reach: number): [number, number] | null;
export declare const FETCH: { kinds: Record<string, number>; cry: Record<string, string>; near: number; call: number; max: number; run: number; come: number; look: number; rest: number; behind: number; soft: number; gates: number[][] };
export declare function fetchRange(type: string, hx: number, hy: number): number;
export declare function fetchOpen(x: number, y: number, hx: number, hy: number, fx: number, fy: number): boolean;
export interface SideRec { held?: boolean; still?: boolean; t?: number; x?: number; y?: number; ax?: number; ay?: number; path?: number; tx?: number; ty?: number }
export declare const SIDE: { window: number; path: number; net: number; goal: number; away: number; go: number; stop: number; drift: number };
export declare function sideOk(J: SideRec, x: number, y: number, tx: number, ty: number): boolean;
export declare function sideStay(J: SideRec, s: number, x0: number, y0: number, x: number, y: number): boolean;
export declare function sideNote(J: SideRec, now: number, side: boolean, x0: number, y0: number, x: number, y: number, tx: number, ty: number): void;
export declare const CROWD: { look: number; lookT: number; lookMax: number; pass: number; body: number; turn: number; hold: number; ease: number; push: number; centre: number; quiet: number; free: number; atGoal: number };
export interface CrowdState { side?: number; until?: number; off?: number; quiet?: number }
export declare function crowdSteer(st: CrowdState, x: number, y: number, dx: number, dy: number, buf: ArrayLike<number>, n: number, now: number, dt: number, reach?: number, spd?: number): [number, number];
export declare function crowdLook(spd?: number): number;
export declare function crowdSeek(spd?: number): number;
