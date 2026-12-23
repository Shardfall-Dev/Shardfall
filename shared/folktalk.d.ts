/* shared/folktalk.js (SF_FOLKTALK, 2026-12-23): townsfolk small talk for the hour, the sky and the town's news */
export type Sky = '' | 'rain' | 'storm' | 'fog' | 'snow';
export type News = '' | 'beast' | 'crime';
export interface TalkCtx { act: string; hour: number; sky: Sky; town: string; news: News; roof: boolean }
export declare const VERSION: string;
export declare const NEWS_S: number;
export declare const SKY_MIN: number;
export declare const RAIN_OUT: Record<string, 1>;
export declare const GREET_ACTS: Record<string, 1>;
export declare const TALK_ACTS: Record<string, 1>;
export declare function part(hour: number): 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
export declare function sky(w: { kind: string; i: number } | null | undefined): Sky;
export declare function wet(s: string): boolean;
export declare function line(ctx: TalkCtx, n: number): string;
export declare function exchange(ctx: TalkCtx, n: number): [string, string] | null;
export declare function greet(ctx: TalkCtx, n: number): string;
export declare function rainCry(n: number): string;
export declare function all(): string[];
