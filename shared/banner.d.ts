export type Side = 'oath' | 'pact';
export interface SideInfo { id: Side; name: string; short: 'o' | 'p'; tag: string; patron: string; stronghold: string; colors: string[]; takesReds: 'guild' | 'always' }
export interface MemberLike { side: Side; resignAt?: number | null }
export declare const VERSION: string;
export declare const SIDES: Side[];
export declare const SIDE: Record<Side, SideInfo>;
export declare const LONG: Record<string, Side>;
export declare const CFG: {
  resignMs: number; rejoinMs: number; balanceFrom: number; balanceRatio: number; killShare: number; killMinFrom: number; killMinTo: number; deficitCap: number;
  atrophyAbove: number; atrophyPerDay: number; giftMin: number; giftOut: number; giftIn: number; giftEveryMs: number; marksPerKp: number; wearyMs: number; wearyFrac: number;
  repeatMs: number; repeatList: number; addressMs: number; realFightMs: number; realFightShare: number; freshMs: number;
  carryMs: number; turnMs: number; graceMs: number; heldMs: number; stealSkill: number; captureMarks: number;
};
export declare const TOWNS: string[];
export declare function isSide(s: unknown): s is Side;
export declare function other(s: Side): Side;
export declare function other(s: unknown): Side | null;
export declare function enemies(a: Side | null | undefined, b: Side | null | undefined): boolean;
export declare function allied(a: Side | null | undefined, b: Side | null | undefined): boolean;
export declare function sideNow(m: MemberLike | null | undefined, now: number): Side | null;
export declare function resigning(m: MemberLike | null | undefined, now: number): boolean;
export declare function resignLeft(m: MemberLike | null | undefined, now: number): number;
export declare function rejoinLeft(leftAt: number | null | undefined, now: number): number;
export declare function days(ms: number): number;
export declare function balanceRefusal(counts: { oath: number; pact: number }, side: Side, adding: number): string | null;
export declare function swearRefusal(o: { side: unknown; ghost?: boolean; greenhand?: boolean; murderer?: boolean; viaGuild?: boolean; accountSworn?: boolean; sworn?: Side | null; rejoinLeft?: number }): string | null;
export declare function killGain(victim: { kp: number; deficit: number }): { gain: number; kp: number; deficit: number; marks: number };
export declare function atrophy(kp: number, days: number): number;
export declare function giftRefusal(giver: { kp: number; giftAt?: number | null } | null, now: number, sameSide: boolean): string | null;
export declare function rankAt(p: number, n: number): number;
export declare function ranks(list: { id: string; kp: number; at?: number }[]): Record<string, number>;
export declare const TITLES: Record<Side, string[]>;
export declare function title(side: Side, rank: number, female?: boolean): string;
export declare function gearCap(rank: number, commander?: boolean): number;
export declare function killCounts(k: { sameAddress?: boolean; recent?: { acc: string; at: number }[]; killerAcc?: string; killerShare?: number; victimIn?: number }, now: number): null | 'address' | 'repeat' | 'share' | 'fresh';
export declare function noteGiver(recent: { acc: string; at: number }[] | null | undefined, acc: string, now: number): { acc: string; at: number }[];
export declare function wearyUntil(now: number): number;
export declare function weary(until: number | null | undefined, now: number): boolean;
export declare function wearySkill(v: number): number;
export declare function wearyApply(ch: any, until: number): { skill: string; value: number }[];
export declare function wearyUntilOf(ch: any): number;
export declare function wearyRestore(ch: any, now: number, cap?: number, max?: number): { skill: string; value: number }[];
export declare function wearyScale(ch: any, frac: number): void;
export declare const LINES: {
  sworn(s: Side): string; guildSworn(g: string, s: Side): string; joinedSide(s: Side): string; resign(s: Side, d: number): string; guildResign(g: string, s: Side, d: number): string;
  left(s: Side): string; dropped(n: string, why: string): string; weary: string; wearyEnd: string;
};
