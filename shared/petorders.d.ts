/* SF_PETORDERS (shared/petorders.js): what each pet order means, the same offline and on the server */
export type Order = 'follow' | 'stay' | 'attack' | 'guard' | 'halt';
export type SavedOrder = 'follow' | 'stay' | 'guard' | 'halt';
export interface Spot { x: number; y: number }
export declare const ORDERS: Order[];
export declare const SAVED: SavedOrder[];
export declare const GUARD: { radius: number; leash: number; look: number; memory: number };
export declare const SAY: Record<Order, string>;
export declare const LABEL: Record<Order, string>;
export declare function ok(o: unknown): o is Order;
export declare function fights(o: unknown): boolean;
export declare function holds(o: unknown): boolean;
export declare function saved(o: unknown): SavedOrder;
export declare function guardPick<T extends Spot & { id: string | number }>(owner: Spot, list: T[]): T | null;
export declare function guardKeeps(owner: Spot, t: Spot | null | undefined): boolean;
export declare function guardFresh(at: number, now: number): boolean;
/* follow: each of an owner's followers has its own spot behind them (k: its place among them, 0 the first) */
export declare const SPOT: { near: number; gap: number; at: [number, number][] };
export declare function followSpot(x: number, y: number, k: number): Spot;
