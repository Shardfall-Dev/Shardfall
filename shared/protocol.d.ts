export declare const PROTOCOL_VERSION: number;
export declare const MAX_MESSAGE_BYTES: number;
export declare const TICK_MS: number;
export declare const HEARTBEAT_MS: number;
export declare const RECONNECT_GRACE_MS: number;
export declare const MAX_INPUTS: number;
export declare const INPUT_QUEUE: number;
export declare const VIEW_RADIUS: number;
export declare const CLOSE: { NORMAL: number; GOING_AWAY: number; POLICY: number; TOO_BIG: number; TRY_LATER: number; UNAUTHORIZED: number; FORBIDDEN: number; TAKEN_OVER: number; PROTOCOL: number; RATE_LIMIT: number; TOO_MANY: number; SESSION_ENDED: number };
export declare const CLIENT: string[];
export declare const SERVER: string[];
export declare const GATHER_OPS: string[];
export declare const CRAFT_OPS: string[];
export declare const HOTBAR_SLOTS: number;
export declare const KIT_SETS: number, KIT_PIECES: number, KIT_STOCK: number, KIT_QTY: number, KIT_MACROS: number, KIT_STEPS: number;   // gear sets and restocking
export declare const ITEM_OPS: string[];
export declare const COUNTER_OPS: string[];
export declare const CAST_OPS: string[];
export declare const CHEST_OPS: string[];
export declare const HIDE_OPS: string[];
export declare const LORE_OPS: string[];
export declare const TRACK_OPS: string[];   // UOR-1e
export declare const TRACK_KINDS: string[];
export declare const LOCK_OPS: string[];
export declare const SHIP_OPS: string[];
export declare const THIEF_OPS: string[];
export declare const HOUSE_OPS: string[];
export declare const HOUSE_NUDGE: string[];
export declare const HOUSE_ACCESS: string[];   // MP-08h-04
export declare const VENDOR_OPS: string[];   // UOR-4a
export declare const IGNORE_OPS: string[];   // MP-08a
export declare const IGNORE_MAX: number;
export declare const BOOK_PAGES: number;
export declare const BOOK_TEXT_MAX: number;
export declare const PARTY_OPS: string[];   // MP-08b
export declare const GUILD_OPS: string[];   // MP-08c
export declare const BANNER_OPS: string[];   // BW-03
export declare const BANNER_TOWNS: string[];   // BW-06
export declare const GUILD_FOUND_COST: number;
export declare const PARTY_MAX: number;
export declare const HELP_OPS: string[];   // MP-08d
export declare const HELP_CATS: string[];
export declare const HELP_TEXT_MAX: number;
export declare const GUIDE_OPS: string[];
export declare const GUIDE_TEXT_MAX: number;
export declare const HELP_STUCK_WAIT: number;
export declare const HELP_STUCK_HOURS: number;
export declare const BARD_OPS: string[];
export declare const PET_OPS: string[];
export declare const TRADE_OPS: string[];
export declare const RESERVED: string[];
export interface ClientMessage { type: 'hello' | 'help' | 'board' | 'voyage' | 'ping' | 'resync' | 'move' | 'target' | 'war' | 'resurrect' | 'item' | 'counter' | 'say' | 'door' | 'gather' | 'cast' | 'craft' | 'chest' | 'lever' | 'hotbar' | 'kit' | 'fixture' | 'gate' | 'pet' | 'hide' | 'ignore' | 'trade' | 'law' | 'thief' | 'bard' | 'lore' | 'track' | 'lock' | 'party' | 'guild' | 'house' | 'banner' | 'ship' | 'vendor' | 'guide' | 'contract' | 'deed'; id?: string; p: Record<string, any> }
export declare function isUuid(s: unknown): s is string;
export declare function parseClient(text: unknown): { ok: true; msg: ClientMessage } | { ok: false; code: string; message: string; id?: string };
export declare function goodText(v: unknown): boolean;
export declare function cleanJson(json: string): string;
export declare function parseServer(text: string): { ok: true; msg: any } | { ok: false; code: string };
export declare function encode(type: string, payload?: object, opts?: { id?: string; seq?: number }): string;
export declare function presenceOf(c: any): { characterId: string; name: string; body: string; appearance: any; town: string; title: string | null };
