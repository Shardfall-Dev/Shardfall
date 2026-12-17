/* MP-09-02 — Game Master roles (RBAC). docs/server/GAME_MASTER.md "Roles".
   A GM session (the GM password on an allowed account, gm/routes.ts) acts with the role its account holds in GM_ROLES:
     · observer  — reads: who is online, a character's items, the economy audit, the quarantine, the GM command log, the help queue;
     · moderator — an observer who also sends notices to everyone and removes characters from the realm (the v0.44 tools), and
                   answers players' help pages (MP-08d, gm/pages.ts: claim, go to, send to a town, close), and runs live events in the
                   world (SBX-8, gm/events.ts: start and stop an event, spawn and despawn groups of existing creatures that drop
                   nothing, heralds, temporary decor, going unseen);
     · PL-11-01 (gm/sanctions.ts): moderators also mute and suspend accounts ('sanction'); only an admin bans for good or lifts
       a ban ('ban');
     · admin     — a moderator who also runs compensating transactions (grant, revoke: gm/commands.ts), which change what a
                   character holds. Admin commands also need a fresh GM sign-in (GM_ADMIN_FRESH_MINUTES, default 15).
   GM_ROLES is `uuid=role` pairs, comma-separated. An account in GM_ACCOUNT_IDS without a GM_ROLES entry is a moderator (what
   every GM could do before roles), and an account named only in GM_ROLES is allowed too. In local development with neither
   list, any signed-in account that knows the password is a moderator: admin is always named. Roles come from the host's
   configuration (read at start), never from the database, the session or the client. Pure: no I/O. */

export type GmRole = 'observer' | 'moderator' | 'admin';
export const GM_ROLES: readonly GmRole[] = ['observer', 'moderator', 'admin'];
export type GmPermission = 'read' | 'notice' | 'kick' | 'help' | 'event' | 'sanction' | 'ban' | 'compensate';
const CAN: Record<GmRole, ReadonlySet<GmPermission>> = {
  observer: new Set(['read']),
  moderator: new Set(['read', 'notice', 'kick', 'help', 'event', 'sanction']),
  admin: new Set(['read', 'notice', 'kick', 'help', 'event', 'sanction', 'ban', 'compensate']),
};
export const DEFAULT_ROLE: GmRole = 'moderator';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* GM_ROLES text → account id → role. Throws on anything malformed (a typo must never quietly grant or drop a role). */
export function parseGmRoles(raw: string | undefined): Map<string, GmRole> {
  const out = new Map<string, GmRole>();
  for (const part of (raw || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const m = /^([^=:\s]+)\s*[=:]\s*([a-z]+)$/i.exec(part);
    if (!m) throw new Error('GM_ROLES entries are account-uuid=role (observer, moderator or admin): ' + part);
    const id = m[1].toLowerCase(), role = m[2].toLowerCase() as GmRole;
    if (!UUID.test(id)) throw new Error('GM_ROLES has a value that is not an account UUID: ' + m[1]);
    if (!GM_ROLES.includes(role)) throw new Error('GM_ROLES has an unknown role (observer, moderator or admin): ' + m[2]);
    if (out.has(id) && out.get(id) !== role) throw new Error('GM_ROLES names one account twice with different roles: ' + id);
    out.set(id, role);
  }
  return out;
}

/* the role an account acts with as GM, or null when it may not be GM at all */
export function roleOf(gm: { accounts: Set<string> | null; roles: Map<string, GmRole> }, accountId: string): GmRole | null {
  const r = gm.roles.get(accountId); if (r) return r;
  if (!gm.accounts) return DEFAULT_ROLE;   // development without any list: anyone with the password (config: accounts holds both lists)
  return gm.accounts.has(accountId) ? DEFAULT_ROLE : null;
}
export const can = (role: GmRole | null, p: GmPermission) => !!role && CAN[role].has(p);
export const permissionsOf = (role: GmRole | null): GmPermission[] => role ? [...CAN[role]] : [];
