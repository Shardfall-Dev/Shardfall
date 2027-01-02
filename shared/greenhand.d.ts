export interface Greenhand { s: number; end: null | 'time' | 'renounced' | 'veteran' }
export declare const VERSION: string;
export declare const PLAY_S: number;
export declare const LOOT_WAIT: number;
export declare const PURSE: { diff: number; gold: [number, number] };
export declare function purse(d: { boss?: boolean; diff?: number; loot?: Record<string, number[]> } | null | undefined, rng: () => number): number;
export declare const CONFIRM_S: number;
export declare const COLOR: string;
export declare const TAG: string;
export declare const RENOUNCE_LINE: string;
export declare const AID_NOTO: string[];
export declare function islands(stand: (x: number, y: number) => boolean, spots: { x: number; y: number }[], cap?: number): (Set<number> | null)[];
export declare function sameLand<T extends { x: number; y: number }>(spots: T[], isles: (Set<number> | null)[], x: number, y: number): T[];
export declare function sameSide(isles: (Set<number> | null)[], ax: number, ay: number, bx: number, by: number): boolean;
export declare function fresh(): Greenhand;
export declare function veteran(): Greenhand;
export declare function clean(g: unknown): Greenhand;
export declare function active(g: Greenhand | null | undefined): boolean;
export declare function left(g: Greenhand | null | undefined): number;
export declare const RESTORED: number;
/** seconds creatures leave alone whoever was just restored at a shrine; spareEnds: beginning this spell ends it */
export declare const SPARE_S: number;
export declare const SPARE_OK: string[];
export declare function spareEnds(sp: { tgt?: string; effect?: string; n?: string } | null | undefined): boolean;
export declare function restored(g: Greenhand | null | undefined): number;
export declare function tick(g: Greenhand, dt: number): boolean;
export declare function leftText(g: Greenhand | null | undefined): string;
export declare function isRenounce(text: unknown): boolean;
export declare function renounce(g: Greenhand, now: number, pending: number | null | undefined): 'armed' | 'renounced' | null;
export declare function harmRefusal(attackerGh: boolean, victimGh: boolean): string | null;
export declare function lootRefusal(o: { looter: string; looterGh: boolean; killer: string | null; killerGh: boolean; ago: number }): string | null;
export declare function stealRefusal(gh: boolean): string | null;
/** owner 2026-12-17: a Greenhand may not help a grey or red; null when allowed, else the prompt (LINES.aid) */
export declare function aidRefusal(helperGh: boolean, noto: string | null | undefined): string | null;
/** a two-way dealing (trade, party): me a Greenhand and them grey/red → LINES.aid; them a Greenhand and me grey/red → LINES.aidThem */
export declare function dealRefusal(o: { meGh: boolean; meNoto: string | null | undefined; themGh: boolean; themNoto: string | null | undefined }): string | null;
export declare const LINES: { welcome: string; held(n: string): string; death: string; armed: string; renounced: string; ended: string; notOne: string; aid: string; aidThem: string; spared: string; sparedOver: string };
