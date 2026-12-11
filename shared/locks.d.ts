/* shared/locks.js (SF_LOCKS): the one lock model (lockboxes now; house doors and secure containers later) */
export interface Lock { locked?: boolean; lockLvl?: number; keyId?: string; nopick?: boolean; picked?: { by: string; at: number } }
export interface KeyFields { keyId: string; lbl: string }
export declare const VERSION: string;
export declare const KEY: string;
export declare const DEFAULT_LVL: number;
export declare const BREAK: number;
export declare const KEY_RE: RegExp;
export declare function newKeyId(rng: () => number): string;
export declare function validKeyId(id: unknown): boolean;
export declare function level(lock: Lock | null | undefined): number;
export declare function fits(key: any, lock: Lock | null | undefined): boolean;
export declare function keyIn(items: any[] | null | undefined, lock: Lock | null | undefined): any | null;
export declare function keyFields(lock: Lock, lbl?: string): KeyFields;
export declare function fit(lock: Lock, lvl: number, rng: () => number, lbl?: string): KeyFields;
export declare function keyName(key: any): string;
export declare function lockRefusal(lock: Lock | null | undefined, items: any[] | null | undefined): string | null;
export declare function lock(lock: Lock): void;
export declare function unlockRefusal(lock: Lock | null | undefined, items: any[] | null | undefined): string | null;
export declare function unlock(lock: Lock): void;
export declare function pickRefusal(lock: Lock | null | undefined): string | null;
export declare function picked(lock: Lock, by: string, at: number): void;
export declare function breaks(roll: number): boolean;
export declare const LINES: { yield: string; fail: string; broke: string; noPick: string; lost: string; locked: (lvl: number) => string; unlocked: string; moved: string };
