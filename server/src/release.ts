/* Release compatibility (MP-01-02, shared/release.js). The server knows which rules and protocol it runs, computed from the
   sources on its own disk, and compares them with the committed manifest (server/data/release.json) at start-up. A browser
   says in its hello which rules it was built from (SF_RELEASE); a client whose rules hash or protocol differs, or that says
   nothing, is refused before it can join, so it never reaches a gameplay command. The build id is for display only. */
import fs = require('node:fs');
import path = require('node:path');
import R = require('../../shared/release');
import P = require('../../shared/protocol');
import type { Db } from './db/pool';

export interface Release { build: string | null; protocol: number; rules: string; world: string; commit: string | null; manifest: R.Manifest | null; problems: string[] }

export const UPDATE_MESSAGE = 'This page is out of date. Reload the page to get the current version of the game.';

/* what this server runs; `problems` lists every way the committed manifest disagrees with the files on disk */
export function loadRelease(root: string, env: NodeJS.ProcessEnv = process.env): Release {
  const live = R.manifest(root); const problems: string[] = [];
  let committed: R.Manifest | null = null;
  try { committed = JSON.parse(fs.readFileSync(path.join(root, R.MANIFEST_PATH), 'utf8')); } catch { problems.push(R.MANIFEST_PATH + ' is missing or unreadable'); }
  if (committed && JSON.stringify(committed) !== JSON.stringify(live)) {
    const keys = (Object.keys(live) as (keyof R.Manifest)[]).filter(k => JSON.stringify(committed![k]) !== JSON.stringify(live[k]));
    problems.push(R.MANIFEST_PATH + ' differs from this build in: ' + keys.join(', ') + ' (node tools/release-manifest.js)');
  }
  const commit = (env.GIT_COMMIT || env.SOURCE_COMMIT || '').trim().slice(0, 40) || null;
  return { build: live.build, protocol: P.PROTOCOL_VERSION, rules: live.rules.sha256, world: live.world.hash, commit, manifest: committed, problems };
}

/* why a hello is refused, or null when the client may join */
export function refuseClient(rel: Release, client: unknown): string | null {
  const c = client as { rules?: unknown } | null | undefined;
  if (!c || typeof c !== 'object' || typeof c.rules !== 'string') return 'no release';
  return c.rules === rel.rules ? null : 'rules differ';
}

/* the database must carry the newest migration the manifest names (migrations run before the server starts: npm run migrate) */
export async function checkSchema(db: Db, rel: Release): Promise<string | null> {
  const want = rel.manifest?.schema.latest; if (!want) return null;
  try {
    const r = await db.query('select max(version) as v from game_meta.schema_migrations');
    const have = r.rows[0]?.v as string | null;
    return have && have >= want ? null : `the database is at migration ${have || 'none'}, this release needs ${want} (npm run migrate)`;
  } catch (e) { return 'the database schema could not be read: ' + (e as Error).message; }
}
