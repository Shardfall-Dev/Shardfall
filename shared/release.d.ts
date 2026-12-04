export interface Manifest { format: number; build: string | null; note: string; protocol: number; rules: { sha256: string; files: string[] };
  world: { hash: string; sha256: string }; content: { population: string; ground: string; economy: string }; schema: { latest: string | null; count: number } }
export const RULES_FILES: string[];
export const MANIFEST_PATH: string;
export function buildId(root: string): string | null;
export function rulesHash(root: string): string;
export function manifest(root: string): Manifest;
export function clientBlock(root: string, build: string): string;
export function serialize(m: Manifest): string;
