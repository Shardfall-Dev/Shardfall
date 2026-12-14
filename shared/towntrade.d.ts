/* shared/towntrade.js (SF_TOWNTRADE, SBX-5): town price gaps, one factor per town and kind of good */
export type Kind = 'fish' | 'metal' | 'wood' | 'hide' | 'cloth' | 'food' | 'alchemy' | 'magic';
export declare const VERSION: string;
export declare const FMIN: number;
export declare const FMAX: number;
export declare const KINDS: Record<Kind, string>;
export declare const TOWNS: Record<string, Partial<Record<Kind, number>>>;
export declare const ALIAS: Record<string, string>;
export declare function townOf(town: string | null | undefined): string | null;
export declare function kindOf(id: string, d: any, w?: any): Kind | null;
export declare function mul(town: string | null | undefined, kind: string | null | undefined): number;
export declare function mulOf(SF: any, town: string | null | undefined, id: string): number;
export declare function note(town: string | null | undefined): string;
