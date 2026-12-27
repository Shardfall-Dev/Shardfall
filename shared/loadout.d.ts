/* SF_LOADOUT (shared/loadout.js): gear sets and restocking, the same rules offline and on the server */
export type Piece = [string, string];                  // item kind, the item's own id
export interface GearSet { n: string; it: Record<string, Piece> }
export type StockRow = [string, number];               // item kind, how many to carry
export interface Macro { n: string; s: string[] }       // a name, its steps (action ids); one press runs one step, on the page only
export interface Kit { sets: (GearSet | null)[]; stock: StockRow[]; macros: (Macro | null)[] }
export interface Dressed { on: any[]; worn: number; gone: number; refused: { item: any; why: string }[] }
export interface Restocked { got: [string, number][]; short: [string, number, 'bank' | 'heavy'][]; full: boolean }
export declare const SETS: number, STOCK_MAX: number, QTY_MAX: number, NAME_MAX: number, FIGHT: number;
export declare const LINES: { fight: string; bank: string; none: string };
export declare function empty(): Kit;
export declare function refOk(r: unknown): boolean;
export declare const MACROS: number, STEPS: number;
export declare function canStep(id: unknown): boolean;
export declare function canStock(SF: any, id: unknown): boolean;
export declare function name(n: unknown): string;
export declare function clean(SF: any, v: unknown): Kit;
export declare function fighting(lastCombat: number, now: number): boolean;
export declare function dress(SF: any, ch: any, items: any[], may?: (it: any, slot: string) => string | null): Dressed;
export declare function dressLine(SF: any, name: string, r: Dressed): string;
export declare function tainted(it: any): boolean;
export declare function carried(ch: any, id: string): number;
export declare function restock(SF: any, ch: any, list: StockRow[]): Restocked;
export declare function restockLine(SF: any, r: Restocked): string;
