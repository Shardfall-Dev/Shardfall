export interface LawCfg { criminal: number; aggression: number; shortDecay: number; longDecay: number; red: number; maxRecords: number; maxDeaths: number }
export interface LawRec { attacker: string; victim: string; owner: string | null; victimOwner: string | null; t: number; region: string | null; lawful: boolean; selfDefence: boolean; expires: number }
export interface Law {
  cfg: LawCfg; stats: { aggressions: number; unlawful: number; crimes: number; murders: number; reports: number };
  flagged(id: string, t: number): boolean;
  flagLeft(id: string, t: number): number;
  counts(id: string, t: number): { short: number; long: number };
  notoriety(id: string, t: number): 'innocent' | 'criminal' | 'murderer';
  rights(a: string, v: string, t: number): boolean;
  atWar: ((a: string, v: string) => boolean) | null;   // MP-08c: guild wars (set by the server realm law)
  lawfulAttack(a: string, v: string, t: number, owner?: string | null): boolean;
  aggress(a: string, v: string, t: number, o?: { owner?: string | null; victimOwner?: string | null; region?: string | null; human?: boolean }): { rec: LawRec; crime: boolean; fresh: boolean } | null;
  crime(id: string, t: number, what?: string): boolean;
  isMurder(k: string, v: string, t: number, owner?: string | null): boolean;
  murder(k: string, v: string, t: number, key: string, owner?: string | null): { counted: boolean; dup?: boolean; short?: number; long?: number; red?: boolean };
  count(who: string, t: number, key: string): { counted: boolean; dup?: boolean; short?: number; long?: number; red?: boolean };
  reported(): void;
  records(id?: string): LawRec[];
  prune(t: number): void;
  clear(id: string): void;
  actorState(id: string, t: number): { flag: number; counts: number[] };
  adopt(id: string, t: number, s: unknown): void;
  forget(id: string): void;
  save(t?: number): any;
}
export declare const VERSION: string;
export declare const DEFAULTS: LawCfg;
export declare const NOTORIETY: Record<string, string>;
export declare const COLOR: Record<string, string>;
export declare const SHORT: { innocent: 'i'; criminal: 'c'; murderer: 'm' };
export declare const LONG: Record<string, 'innocent' | 'criminal' | 'murderer'>;
export declare const MAX_COUNTS: number;
export declare const STAT_FLOOR: number;
export declare function newLaw(saved?: any, cfg?: Partial<LawCfg>): Law;
export declare function cleanState(s: unknown): { flag: number; counts: number[] };
export declare function statLoss(shortCounts: number): number;
export declare function applyStatLoss(ch: any, frac: number): { frac: number; stats: Record<string, number>; skills: number };
export declare function reportable(L: Law, victim: string, harmers: string[], t: number): string[];
export declare const LINES: {
  criminal(n: string): string; criminalPet(n: string, p: string): string; criminalBy(p: string, n: string): string; confirmPet(n: string, p: string): string; looted(n: string): string; renewed: string; pardoned: string; red: string; faded: string;
  reported(n: string, s: number, l: number): string; report(n: string): string; confirm(n: string): string; confirmSpell(n: string, sp: string): string; loss(p: number): string;
  noGuards: string; noCriminal: string; watchComes: string; noReach: string; vendor: string;
};
