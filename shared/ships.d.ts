/* shared/ships.js (SF_SHIPS): the pure rules of player ships (docs/design/SHIPS.md, UOR-6) */
export interface Kind { n: string; L: number; B: number; hold: { slots: number; kg: number }; speed: number; price: number }
export interface Sea { W: number; H: number; water(tx: number, ty: number): boolean; pockets?: number[][] }
/** a ship's live state (what the rules read and change) */
export interface Ship { id?: string; kind: string; x: number; y: number; f: number; anchor?: boolean; cmd?: string | null; left?: number; used?: number }
export type Rect = [number, number, number, number];
export interface Order { op: 'move' | 'stop' | 'turn' | 'anchor'; move?: string; one?: boolean; q?: number; down?: boolean }
export interface Clean { id: string; kind: string; x: number; y: number; f: number; anchor: boolean; planks: [boolean, boolean]; locked: boolean; keyId: string | null; name: string; owner: string | null; used: number; hold: any[] }
export declare const VERSION: string;
export declare const PLACE_REACH: number;
export declare const BOARD_REACH: number;
export declare const LAND_REACH: number;
export declare const HELM_REACH: number;
export declare const HOLD_REACH: number;
export declare const POCKET_GAP: number;
export declare const BODY: number;
export declare const SIDE_SPEED: number;
export declare const DAY: number;
export declare const DECAY_DAYS: number;
export declare const STAGES: [number, string][];
export declare const KEYS_AT_PLACING: number;
export declare const MAX_SHIPS: number;
export declare const BUY_BACK: number;
export declare const KINDS: Record<string, Kind>;
export declare const DIRS: number[][];
export declare const FACE_N: string[];
export declare const MOVES: Record<string, [number, number]>;
export declare const SWEEP: number;
export declare function move(c: unknown): [number, number] | null;
export declare const LINES: Record<string, string>;
export declare function kind(id: string): Kind | null;
export declare function deedId(id: string): string;
export declare function kindOfDeed(itemId: unknown): string | null;
export declare function keyTag(keyId: string): string;
export declare function ITEMS(): { id: string; n: string; kg: number; cat: string; price: number; shipKind: string }[];
export declare function bow(f: number): number[];
export declare function star(f: number): number[];
export declare function toLocal(s: Ship, x: number, y: number): [number, number];
export declare function toWorld(s: Ship, a: number, b: number): [number, number];
export declare function rect(kind: string | Kind, x: number, y: number, f: number): Rect;
export declare function inRect(r: Rect | number[], x: number, y: number, pad?: number): boolean;
export declare function overlap(p: Rect | number[], q: Rect | number[]): boolean;
export declare function parts(kind: string | Kind): { mast: number[]; fore: number[] | null; hold: number[]; tiller: number[]; planks: number[][] };
export declare function plankAt(s: Ship, i: number): [number, number];
export declare function holdAt(s: Ship): [number, number];
export declare function tillerAt(s: Ship): [number, number];
export declare function deckOk(s: Ship, x: number, y: number, r?: number): boolean;
export declare function onDeck(s: Ship, x: number, y: number): boolean;
export declare const NAV_R: number;
export declare function openSea(W: number, H: number, water: (tx: number, ty: number) => boolean, R?: number): Uint8Array;
export declare function tileOk(sea: Sea, tx: number, ty: number): boolean;
export declare function clearRefusal(sea: Sea, kind: string | Kind, x: number, y: number, f: number, others?: (Ship | null)[], selfId?: string): string | null;
export declare function place(sea: Sea, kind: string, x: number, y: number, from: { x: number; y: number } | null, stand: (x: number, y: number) => boolean, others?: Ship[]): { ok: boolean; f?: number; x?: number; y?: number; reason?: string };
export declare function landNear(x: number, y: number, reach: number, stand: (x: number, y: number) => boolean): [number, number] | null;
export declare function boardSpot(s: Ship, fx: number, fy: number, taken?: number[][]): [number, number] | null;
export declare function step(s: Ship, dt: number, sea: Sea, others?: Ship[]): { dx: number; dy: number; stop: null | 'blocked' | 'arrived' };
export declare function snap(s: Ship, sea?: Sea, others?: Ship[]): void;
export declare function turn(s: Ship, q: number, sea: Sea, others?: Ship[]): ((x: number, y: number) => [number, number]) | null;
export declare function parse(text: unknown): Order | null;
export declare function order(s: Ship, o: Order, sea: Sea, others?: Ship[]): { line: string | null; turn?: (x: number, y: number) => [number, number] };
export declare function days(s: { used?: number }, now: number): number;
export declare function condition(s: { used?: number }, now: number): string;
export declare function sinks(s: { used?: number }, now: number): boolean;
export declare function clean(o: unknown): Clean | null;
