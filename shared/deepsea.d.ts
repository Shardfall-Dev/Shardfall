/* shared/deepsea.js (SF_DEEPSEA, UOR-6d): deep water, its catch, bottled letters and their wrecks */
export type TileAt = (x: number, y: number) => number;
export type Catch = { k: 'wreck' } | { k: 'serpent'; type: string } | { k: 'bottle'; level: number } | { k: 'rare'; id: string } | { k: 'fish'; id: string };
export interface WreckWorld { W: number; H: number; tileAt: TileAt; water: number; stand(x: number, y: number): boolean; bad?(x: number, y: number): boolean }
export interface Letter { level: number; seed: number; tx: number; ty: number }
export declare const VERSION: string;
export declare const DEEP_R: number;
export declare const TIER: number;
export declare const WRECK_R: number;
export declare const SHORE_R: number;
export declare const SERPENT: { chance: number; storm: number; min: number; type: string };
export declare const BOTTLE: { chance: number; storm: number; min: number };
export declare const RARE: { chance: number; min: number; id: string };
export declare const WRECK: { base: number; perSkill: number };
export declare const FISH: [string, number, number][];
export declare const GUARDS: string[];
export declare const ITEMS: string[];
export declare const KEEP_OUT: [number, number, number, number][];
export declare const POCKET_MARGIN: number;
export declare function nearPocket(pockets: [number, number, number, ...unknown[]][] | null | undefined, x: number, y: number): boolean;
export declare function deep(tileAt: TileAt, water: number, x: number, y: number): boolean;
export declare function letterLevel(skill: number, rng: () => number): number;
export declare function fishOf(skill: number, rng: () => number): string;
export declare function roll(rng: () => number, o: { skill: number; storm?: boolean; town?: boolean; near?: boolean }): Catch;
export declare function mulberry(seed: number): () => number;
export declare function wreckSpot(seed: number, w: WreckWorld): { x: number; y: number } | null;
export declare function newLetter(level: number, rng: () => number, spot: (seed: number) => { x: number; y: number } | null): Letter | null;
export declare function letterNear(it: any, x: number, y: number): boolean;
export declare function letterIn(items: any[] | null | undefined, x: number, y: number): any | null;
export declare function levelOf(it: any): number;
export declare function letterText(it: any): string;
export declare const LINES: { deep: string; fish: (n: string) => string; rare: string; bottle: string; serpent: string; serpentTown: string; wreck: string; wreckLost: string };
