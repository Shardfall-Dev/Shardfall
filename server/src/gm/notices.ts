/* UOR-9b — a Game Master's reach over the notice boards (docs/server/BOARDS.md). Players pin and take down their own notices at a
   bank (gateway: board { op }); a Game Master with the 'notice' permission (a moderator or an admin) can read every notice of a
   realm, with the author's account, and take any one down:
     GET  /api/gm/notices?realm=              every notice (observers too: 'read')
     POST /api/gm/notices/:id/remove {realm}  take one down (audited, gm.notice_remove)
   The realm defaults to the first open realm. Nothing is told to the author: the notice is simply not there next time the board is read. */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { GmPermission } from './roles';

export interface NoticeWorld { noticeList(realm: string): any[]; noticeRemove(realm: string, id: number): any | null }

export function registerNoticeRoutes(app: FastifyInstance, db: Db, world: NoticeWorld, realms: () => string[], pre: (p: GmPermission) => any[]) {
  const realmOf = (r?: string) => { const open = realms(); const id = r || open[0]; if (!id || !open.includes(id)) throw fail(404, 'no_realm', 'No such realm.'); return id; };
  const REALM = { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' };
  app.get<{ Querystring: { realm?: string } }>('/api/gm/notices', { preHandler: pre('read'), schema: { querystring: { type: 'object', additionalProperties: false, properties: { realm: REALM } } } }, async req => {
    const realm = realmOf(req.query.realm), list = world.noticeList(realm);
    await audit(db, req.sess!.account_id, 'gm.notices_read', { realm, rows: list.length });
    return { realm, notices: list };
  });
  app.post<{ Params: { id: string }; Body: { realm?: string } }>('/api/gm/notices/:id/remove', { preHandler: pre('notice'),
    schema: { params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,9}$' } } }, body: { type: ['object', 'null'], additionalProperties: false, properties: { realm: REALM } } } }, async req => {
    const realm = realmOf(req.body?.realm), p = world.noticeRemove(realm, Number(req.params.id));
    if (!p) throw fail(404, 'not_found', 'No such notice.');
    await audit(db, req.sess!.account_id, 'gm.notice_remove', { realm, notice: p.id, town: p.town, title: String(p.title).slice(0, 60), author: p.by, account: p.who });
    return { removed: p.id };
  });
}
