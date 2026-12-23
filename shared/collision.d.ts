export interface World { W: number; H: number; tiles: Uint8Array; blk: Uint8Array; soft: Float32Array; rects: number[][]; ecol: Map<number, number[][]>; stairs: Stair[]; stairK: Map<number, Stair>; doors: Door[]; doorK: Map<number, number[]>; shut: Uint8Array; over: Map<number, number>; fld?: Map<number, number>; hcol?: Map<number, number[][]>; hin?: Map<number, number>; sight?: number[]; scol?: Map<number, number[][]>; smask?: Uint8Array; nShut?: number; doorBox?: number[][]; wade?: number[][]; deck?: (x: number, y: number) => boolean; meta: Record<string, unknown> }
/** [x, y, toX, toY, kind]: kind 0 a dungeon stair, 1 a house stair */
export type Stair = [number, number, number, number, number];
/** [x, y, axis, x0, y0, x1, y1]: axis 0 an X-wall door, 1 a Z-wall door; x0..y1 the closed leaf's collider */
export type Door = [number, number, number, number, number, number, number];
export declare const FORMAT: number;
export declare const BODY: number;
export declare const WATER: number;
export declare function makeWorld(o: { W: number; H: number; tiles: Uint8Array; blk: ArrayLike<number>; soft: ArrayLike<number>; rects: number[][]; stairs?: number[][]; doors?: number[][]; sight?: number[]; meta?: Record<string, unknown> }): World;
export declare function tileAt(w: World, x: number, y: number): number;
export declare function surface(stairs: ArrayLike<number>[], boxes: ArrayLike<number>[], x: number, y: number): { x: number; y: number; stair: [number, number] | null };
export declare function stairAt(w: World, x: number, y: number): Stair | null;
export declare function canStand(w: World, x: number, y: number): boolean;
export declare function moveBy(w: World, pos: { x: number; y: number }, dx: number, dy: number): number;
export declare function nearestStand(w: World, x: number, y: number, maxR?: number): { x: number; y: number } | null;
export declare function hash(w: World): string;
export declare function encode(w: World): Uint8Array;
export declare function decode(buf: Uint8Array | ArrayBuffer): World;
export declare function view(w: World): World;
/** UOR-6: the world for one body aboard a ship: deck(x, y) is the whole of where it may stand */
export declare function aboard(w: World, deck: (x: number, y: number) => boolean): World;
/** MP-05-09b: a realm's (or the prediction's) own tile at (x, y) in place of the ground's; null puts the ground's back */
export declare function setTile(w: World, x: number, y: number, t: number | null): boolean;
export declare function setDoor(w: World, i: number, open: boolean): boolean;
export declare function doorOpen(w: World, i: number): boolean;
export declare function doorMid(d: Door): [number, number];
export declare function inDoor(d: Door, x: number, y: number, r: number): boolean;
/** MP-05-06b: the solid fields standing now, [[x, y, sight], …]; fieldAt: 0 none, 1 blocks walking, 2 walking and sight */
export declare function setFields(w: World, list: number[][]): number;
export declare function setHouses(w: World, list: { walls: number[][]; floor: number[][] }[]): number;
export declare function houseLeaf(w: World, r: number[], shut: boolean): void;
export declare function houseAt(w: World, x: number, y: number): boolean;
export declare function houseSight(w: World, ax: number, ay: number, bx: number, by: number): boolean;
export declare function fieldAt(w: World, x: number, y: number): number;
/** MP-05-09g: the boxes [[x0, y0, x1, y1], …] that slow a wader (Wyrmhold's blood channels); wadeAt: does (x, y) stand in one */
export declare function setWades(w: World, list: number[][]): number;
export declare function wadeAt(w: World, x: number, y: number): boolean;
/** O-01: the town kit's sight walls (shared/collision.js) */
export declare function bucket(m: Map<number, number[][]>, W: number, r: number[], mask?: Uint8Array): void;
export declare function SIGHT_WALL(id: string): boolean;
export declare function segBox(ax: number, ay: number, bx: number, by: number, r: number[]): boolean;
export declare function sightCut(W: number, scol: Map<number, number[][]> | null | undefined, shutAt: ((k: number) => number[][] | null) | null, ax: number, ay: number, bx: number, by: number, mask?: Uint8Array | null): boolean;
export declare function sightWall(w: World, ax: number, ay: number, bx: number, by: number): boolean;
