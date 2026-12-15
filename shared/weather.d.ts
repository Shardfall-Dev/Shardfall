/* shared/weather.js (SF_WEATHER, UOR-9a): regional, seeded weather from the real clock and the place */
export type Kind = 'clear' | 'cloud' | 'rain' | 'storm' | 'fog' | 'snow';
export interface Weather { kind: Kind; i: number; wind: number; climate: string; front: number; cell: [number, number]; next: Kind }
export declare const VERSION: string;
export declare const FRONT_MS: number;
export declare const FADE_MS: number;
export declare const LIGHTNING_MS: number;
export declare const CELL: number;
export declare const KINDS: Kind[];
export declare const CLIMATE: Record<string, number[]>;
export declare function hash3(a: number, b: number, c: number): number;
export declare function climateAt(x: number, y: number): string;
export declare function cellOf(x: number, y: number): [number, number];
export declare function at(ms: number, x: number, y: number): Weather;
export declare function lightning(ms: number, x: number, y: number): number;
export declare function stormy(w: Weather | null | undefined): boolean;
export declare function wet(w: Pick<Weather, 'kind' | 'i'> | null | undefined): boolean;
export declare function describe(w: Weather | null | undefined): string;
export declare function census(climate: string, fronts: number): Record<Kind, number>;
/* SBX-13: rain on campfires */
export declare const DOUSE_S: number;
export declare const TOO_WET: string;
export declare const DOUSED: string;
export declare function douseStep(w: Pick<Weather, 'kind' | 'i'> | null | undefined, wetSince: number | null | undefined, now: number): { wetSince: number | null; out: boolean };
