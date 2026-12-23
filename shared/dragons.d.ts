/* shared/dragons.js (SF_DRAGONS): the dragons' breeds, lairs, breath and flight */
export interface Breath { dmg: [number, number]; el: 'fire' | 'frost' }
export interface Breed { tint: string; bite: number; flies?: boolean; mon: Record<string, any>; eco: Record<string, any> }
export interface Lair { key: string; type: string; x: number; y: number }
export declare const BREEDS: Record<string, Breed>;
export declare const LAIRS: Lair[];
export declare const LAIR: { r: number; back: [number, number]; keep: number };
export declare const BREATH: { len: number; half: number; tele: number; every: number; first: number; circle: number; floor: number };
export declare const FLIGHT: { near: number; landing: number; quiet: number; r: number; h: number; turn: number };
export declare function types(): string[];
export declare function is(type: string): boolean;
export declare function spawners(): { key: string; type: string; x: number; y: number; r: number; max: number; back: [number, number] }[];
export declare function lairNear(x: number, y: number, r: number): boolean;
export declare function inCone(ox: number, oy: number, dx: number, dy: number, x: number, y: number): boolean;
export declare function breathDmg(dmg: number[], hp: number, max: number): [number, number];
export declare function circle(t: number, k: number): { dx: number; dy: number; h: number; fx: number; fy: number };
