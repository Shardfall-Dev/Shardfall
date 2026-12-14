/* SBX-7 — a Game Master's reach over the town criers' paid adverts (docs/server/HERALD.md). Players hire an advert at a bank
   (counter { op: 'herald' }); a Game Master with the 'notice' permission (a moderator or an admin) can read every advert of a realm,
   with its author's account, and take any one down:
     GET  /api/gm/heralds?realm=              every advert (observers too: 'read')
     POST /api/gm/heralds/:id/remove {realm}  take one down (audited, gm.herald_remove)
   Nothing is refunded or told to the author: the crier simply stops. A compensation, if one is owed, is the GM's own (gm_grant).
   Players report an advert like any other behaviour, through the help menu's "Report a player". */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { GmPermission } from './roles';

export interface HeraldWorld { heraldList(realm: string): any[]; heraldRemove(realm: string, id: number): any | null }

export function registerHeraldRoutes(app: FastifyInstance, db: Db, world: HeraldWorld, realms: () => string[], pre: (p: GmPermission) => any[]) {
  const realmOf = (r?: string) => { const open = realms(); const id = r || open[0]; if (!id || !open.includes(id)) throw fail(404, 'no_realm', 'No such realm.'); return id; };
  const REALM = { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' };
  app.get<{ Querystring: { realm?: string } }>('/api/gm/heralds', { preHandler: pre('read'), schema: { querystring: { type: 'object', additionalProperties: false, properties: { realm: REALM } } } }, async req => {
    const realm = realmOf(req.query.realm), list = world.heraldList(realm);
    await audit(db, req.sess!.account_id, 'gm.heralds_read', { realm, rows: list.length });
    return { realm, adverts: list };
  });
  app.post<{ Params: { id: string }; Body: { realm?: string } }>('/api/gm/heralds/:id/remove', { preHandler: pre('notice'),
    schema: { params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,9}$' } } }, body: { type: ['object', 'null'], additionalProperties: false, properties: { realm: REALM } } } }, async req => {
    const realm = realmOf(req.body?.realm), a = world.heraldRemove(realm, Number(req.params.id));
    if (!a) throw fail(404, 'not_found', 'No such advert.');
    await audit(db, req.sess!.account_id, 'gm.herald_remove', { realm, advert: a.id, town: a.town, text: String(a.text).slice(0, 90), author: a.by, account: a.who });
    return { removed: a.id };
  });
}
