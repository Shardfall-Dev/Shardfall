/* SF_RAREHUES (shared/rarehues.js): rare-coloured animals, the same table offline and on the server */
export type Hue = 'ghostly' | 'sickly' | 'ember' | 'frost' | 'shadow' | 'gilded' | 'dusk';
export declare const HUES: Record<Hue, { n: string; c: string }>;
export declare const BY: Record<string, Hue[]>;
export declare const DEFAULT: Hue[];
export declare let CHANCE: number;
export declare function eligible(SF: any, type: string, d?: { boss?: unknown; scout?: unknown } | null): boolean;
export declare function list(type: string): Hue[];
export declare function ok(type: string, hue: unknown): hue is Hue;
export declare function clean(type: string, hue: unknown): Hue | undefined;
export declare function roll(SF: any, type: string, d: { boss?: unknown; scout?: unknown } | null | undefined, rng: () => number, chance?: number): Hue | null;
export declare function name(hue: string | null | undefined, n: string): string;
export declare function colour(hue: string | null | undefined): string | null;
export declare function lore(hue: string | null | undefined): string | null;
