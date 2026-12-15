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
export interface CargoRow { home: string; role: string; want: Record<string, number> }
export type DemandBook = Record<string, Record<string, { n: number; t: number }>>;
export declare const CARGO: Record<string, CargoRow>;
export declare const TRADE: { BUY: number; BUY_LO: number; BUY_TOP: number; DEPTH: number; FLOOR: number; DRAIN: number; WANT_MAX: number };
export declare function isCargo(id: unknown): boolean;
export declare function cargoFor(town: string | null | undefined, role: string): string[];
export declare function want(town: string | null | undefined, id: string): number;
export declare function demandNow(rec: { n: number; t: number } | undefined, now: number, hourLen: number): number;
export declare function cargoEach(price: number, want: number, n: number): number;
export declare function cargoQuote(price: number, want: number, n0: number, qty: number, gold?: number): { qty: number; gold: number };
export declare function demandOf(book: DemandBook, town: string | null | undefined, id: string, now: number, hourLen: number): number;
export declare function demandAdd(book: DemandBook, town: string | null | undefined, id: string, q: number, now: number, hourLen: number): void;
export declare function demandSave(book: DemandBook, now: number, hourLen: number): DemandBook;
export declare function demandLoad(data: unknown): DemandBook;
export declare function boundPerHour(price: number, want: number): number;
