/* What a rehearsal counts besides the conservation invariants (tests/server/conservation/invariants.ts: gold against the journal, every
   item id in one place, retry keys once): characters, their skills, pets, houses, what the houses hold, and ships. Read from the
   database itself, never through the server. */
import type pg = require('pg');
export interface Census { chars: Map<string, { skills: Record<string, number>; pets: string[]; red: boolean }>; houses: Map<string, string>; houseItems: Map<string, number>; ships: Map<string, string>; items: number; gold: number }

export async function census(db: pg.Pool, realm: string): Promise<Census> {
  const ch = (await db.query(`select id::text, skills, pets, law from game.characters where realm_id = $1 and deleted_at is null`, [realm])).rows;
  const chars: Census['chars'] = new Map(ch.map(r => [r.id, { skills: Object.fromEntries(Object.entries<any>(r.skills || {}).map(([k, v]) => [k, Number(v?.v ?? v) || 0])), pets: (r.pets || []).map((p: any) => String(p.id)), red: (r.law?.counts || []).length >= 5 }]));
  const houses = new Map<string, string>((await db.query(`select id::text, owner_id::text as o from game.houses where realm_id = $1`, [realm])).rows.map(r => [r.id, r.o]));
  const houseItems = new Map<string, number>((await db.query(`select hi.id::text, hi.qty from game.house_items hi join game.houses h on h.id = hi.house_id where h.realm_id = $1`, [realm])).rows.map(r => [r.id, Number(r.qty)]));
  const ships = new Map<string, string>((await db.query(`select r->>'id' as id, r->'sh' as sh from game.world_state w, jsonb_array_elements(w.data->'rows') r where w.realm_id = $1 and w.key = 'ground' and r->>'k' = 's'`, [realm])).rows.map(r => [r.id, String(r.sh?.ow ?? '')]));
  const t = (await db.query(`select count(*)::int as n, coalesce(sum(case when item_def = 'gold' then qty else 0 end), 0)::bigint as g from game.items i join game.characters c on c.id = i.character_id where c.realm_id = $1`, [realm])).rows[0];
  return { chars, houses, houseItems, ships, items: t.n, gold: Number(t.g) };
}

/* what must hold between an earlier census (or what players were told) and a later one. Houses: these bots never give one up. A pet can
   die or run away, so a missing one is reported, not failed; the same pet with two masters fails. Skills only climb for anyone who
   did not die a murderer (the PvP law takes a share). */
export function compare(was: Census, now: Census): { fails: string[]; notes: string[] } {
  const fails: string[] = [], notes: string[] = [];
  const gone = [...was.chars.keys()].filter(id => !now.chars.has(id)); if (gone.length) fails.push(`${gone.length} characters are gone`);
  let lower = 0, sample = ''; for (const [id, c] of was.chars) { const n = now.chars.get(id); if (!n || n.red || c.red) continue; for (const [k, v] of Object.entries(c.skills)) if ((n.skills[k] ?? 0) < v) { lower++; sample = sample || `${id} ${k} ${v} → ${n.skills[k]}`; } }
  if (lower) fails.push(`${lower} skills are lower than they were saved (${sample})`);
  const owner = new Map<string, string>(); for (const [id, c] of now.chars) for (const p of c.pets) { if (owner.has(p)) fails.push(`pet ${p} has two masters`); owner.set(p, id); }
  const lostPets = [...was.chars].flatMap(([id, c]) => c.pets.filter(p => !now.chars.get(id)?.pets.includes(p))).length; if (lostPets) notes.push(`${lostPets} of ${[...was.chars.values()].reduce((n, c) => n + c.pets.length, 0)} pets no longer with their master (died, let go or wandered)`);
  for (const [id, o] of was.houses) { if (!now.houses.has(id)) fails.push(`house ${id} is gone`); else if (now.houses.get(id) !== o) fails.push(`house ${id} changed owner`); }
  const byOwner = new Map<string, number>(); for (const o of now.houses.values()) byOwner.set(o, (byOwner.get(o) || 0) + 1); for (const [o, n] of byOwner) if (n > 1) fails.push(`${o} owns ${n} houses`);
  return { fails, notes };
}
