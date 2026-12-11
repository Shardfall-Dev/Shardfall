/* shared/hearthwake.js (SF_HEARTHWAKE): the Hearthwake winter event, its calendar window and Game Master modes */
export type Mode = 'auto' | 'on' | 'off';
export declare const ID: string;
export declare const NAME: string;
export declare const WINDOW: { from: [number, number]; to: [number, number] };
export declare const MODES: Mode[];
export declare const QUESTS: string[];
export declare const KEEPSAKE: string;
export declare const UNDEAD: string[];
export declare function inWindow(when: Date | number): boolean;
export declare function cleanMode(mode: unknown): Mode;
export declare function on(when: Date | number, mode?: unknown): boolean;
export declare function opensText(): string;
export declare function isSeasonal(d: { season?: string | null } | null | undefined): boolean;
