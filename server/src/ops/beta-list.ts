/* The list of who played the beta, from the beta realm to the launch realm (docs/server/BETA_KEEPSAKE.md).

     export FILE   read-only, from the beta realm: everyone who played with a confirmed e-mail address, with the names of their
                   characters. Left out: load bots, deleted accounts, banned accounts.
     import FILE   into the launch realm. Can be run again with a newer file: what is there stays, new people and names are added.
     status        how many are on this realm's list, and how many have come

   The file holds codes made from e-mail addresses and must stay private: never in the repository, a chat or a public place.
   The connection is DATABASE_URL (+ DATABASE_SSL), as for ops/backup.ts.
   Usage: npm run beta:list -- export FILE | import FILE | status */
import fs = require('node:fs');
import pg = require('pg');
import { sslFrom } from './backup';

export const FORMAT = 'anniabreen-beta-list/1';
export interface BetaList { format: string; createdAt: string; keepers: { emailKey: string; firstPlayed: string; names: { key: string; name: string }[] }[] }
type Q = { query(q: string, v?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }> };

/* also without: how many played but have no confirmed address (guests), so nobody is dropped without a word */
export async function exportList(c: Q): Promise<{ list: BetaList; without: number }> {
  const who = `a.first_played_at is not null and a.status = 'active' and a.auth_subject not like 'loadbot:%'
    and not exists (select 1 from game.account_sanctions s where s.account_id = a.id and s.kind = 'ban' and s.lifted_at is null)`;
  const rows = (await c.query(`select a.beta_email_key as key, min(a.first_played_at) as first,
      coalesce(jsonb_agg(jsonb_build_object('key', ch.name_key, 'name', ch.name) order by ch.created_at) filter (where ch.id is not null), '[]'::jsonb) as names
    from game.accounts a left join game.characters ch on ch.account_id = a.id and ch.deleted_at is null and ch.last_played_at is not null
    where ${who} and a.beta_email_key is not null and a.guest_until is null group by a.beta_email_key order by 2`)).rows;
  const without = Number((await c.query(`select count(*)::int as n from game.accounts a where ${who} and (a.beta_email_key is null or a.guest_until is not null)`)).rows[0].n);
  return { without, list: { format: FORMAT, createdAt: new Date().toISOString(), keepers: rows.map(r => ({ emailKey: r.key, firstPlayed: new Date(r.first).toISOString(), names: r.names })) } };
}

export function checkList(x: any): BetaList {
  if (!x || x.format !== FORMAT || !Array.isArray(x.keepers)) throw new Error('this is not a beta list (' + FORMAT + ')');
  for (const k of x.keepers) if (!k || !/^[0-9a-f]{64}$/.test(k.emailKey) || !Number.isFinite(Date.parse(k.firstPlayed)) || !Array.isArray(k.names)
    || k.names.some((n: any) => !n || typeof n.key !== 'string' || !n.key || typeof n.name !== 'string' || !n.name)) throw new Error('the beta list is damaged; nothing was imported');
  return x;
}

/* all or nothing. taken: names on the list that somebody else already plays under here (the doors were open before the import) */
export async function importList(c: Q, x: unknown): Promise<{ keepers: number; names: number; taken: string[] }> {
  const list = checkList(x); let keepers = 0, names = 0;
  await c.query('begin');
  try {
    for (const k of list.keepers) {
      keepers += (await c.query('insert into game.beta_keepers (email_key, first_played_at) values ($1, $2) on conflict (email_key) do nothing', [k.emailKey, k.firstPlayed])).rowCount || 0;
      for (const n of k.names) names += (await c.query('insert into game.beta_names (name_key, name, email_key) values ($1, $2, $3) on conflict (name_key) do nothing', [n.key, n.name, k.emailKey])).rowCount || 0;
    }
    const taken = (await c.query(`select distinct n.name from game.beta_names n join game.beta_keepers k on k.email_key = n.email_key
      join game.characters ch on ch.name_key = n.name_key and ch.account_id is distinct from k.account_id order by 1`)).rows.map(r => r.name);
    await c.query('commit'); return { keepers, names, taken };
  } catch (e) { await c.query('rollback'); throw e; }
}

async function main() {
  const [cmd, file] = process.argv.slice(2), url = process.env.DATABASE_URL;
  if (!['export', 'import', 'status'].includes(cmd) || (cmd !== 'status' && !file)) throw new Error('usage: npm run beta:list -- export FILE | import FILE | status');
  if (!url) throw new Error('DATABASE_URL is not set');
  const list = cmd === 'import' ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  const ssl = sslFrom(process.env.DATABASE_SSL, url), c = new pg.Client({ connectionString: url, ssl: ssl || undefined, application_name: 'shardfall-beta-list' });
  await c.connect();
  try {
    if (cmd === 'export') {
      const r = await exportList(c); fs.writeFileSync(file, JSON.stringify(r.list, null, 1) + '\n', { mode: 0o600, flag: 'wx' });
      console.log(`${r.list.keepers.length} beta players and ${r.list.keepers.reduce((n, k) => n + k.names.length, 0)} names written. Left out, no confirmed e-mail: ${r.without}. Keep the file private.`);
    } else if (cmd === 'import') {
      const r = await importList(c, list); console.log(`added ${r.keepers} beta players and ${r.names} names`);
      if (r.taken.length) console.log('ALREADY TAKEN here by somebody else: ' + r.taken.join(', '));
    } else {
      const r = (await c.query('select count(*)::int as n, count(account_id)::int as came, (select count(*)::int from game.beta_names) as names from game.beta_keepers')).rows[0];
      console.log(`${r.n} beta players on this realm's list, ${r.names} names; ${r.came} have come`);
    }
  } finally { await c.end(); }
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
