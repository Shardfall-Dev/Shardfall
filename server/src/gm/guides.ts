/* UOR-9c — Greenhand guides, the Game Master side (docs/server/GUIDES.md). A guide is an account a Game Master appointed
   (game.accounts.guide_since); its characters see Greenhands' calls for a guide and may answer them (world/guides.ts runs the calls).
     GET  /api/gm/guides                              every guide, with its live characters' names        — 'read'
     POST /api/gm/guides { characterId, on }           appoint the account that plays this character (on: true) or
                                                       take the standing away (on: false)                  — 'help'
   Refused: a Game Master's own account (another GM appoints you), an account still under the Greenhand standing, a deleted
   character or account. Every change is audited (gm.guide_appoint / gm.guide_revoke) and reaches the world at once: the
   account's character in play gets or loses the guide's mark and is told. The guides' steps to a Greenhand are audited by the
   gateway (guide.goto / guide.return) through note(). */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { GmPermission } from './roles';
import GH = require('../../../shared/greenhand');

export class GuideBook {
  constructor(private db: Db) {}
  async isGuide(accountId: string): Promise<boolean> {
    const r = await this.db.query(`select guide_since from game.accounts where id = $1 and status <> 'deleted'`, [accountId]);
    return !!(r.rows[0] && r.rows[0].guide_since);
  }
  async list() {
    return (await this.db.query(`select a.id, a.guide_since, a.guide_by, coalesce(json_agg(json_build_object('id', c.id, 'name', c.name) order by c.name) filter (where c.id is not null), '[]') as chars
      from game.accounts a left join game.characters c on c.account_id = a.id and c.deleted_at is null
      where a.guide_since is not null and a.status <> 'deleted' group by a.id order by a.guide_since`)).rows;
  }
  /* the account behind a live character, with its Greenhand standing */
  async accountOf(characterId: string) {
    return (await this.db.query(`select a.id, a.guide_since, a.greenhand_s, a.greenhand_end, c.name from game.characters c join game.accounts a on a.id = c.account_id
      where c.id = $1 and c.deleted_at is null and a.status <> 'deleted'`, [characterId])).rows[0] || null;
  }
  async set(accountId: string, on: boolean, by: string) {
    await this.db.query(on ? `update game.accounts set guide_since = coalesce(guide_since, now()), guide_by = coalesce(guide_by, $2) where id = $1`
      : `update game.accounts set guide_since = null, guide_by = null where id = $1 and $2::uuid is not null`, [accountId, by]);
  }
  /* a guide's step, kept with the account's security events so a Game Master can see if the help is used as travel */
  async note(accountId: string, kind: string, detail: Record<string, unknown>) { await audit(this.db, accountId, kind, detail); }
}

/* what the routes need from the live world (the gateway) */
export interface GuideWorld { setGuide(accountId: string, on: boolean): number }

const BODY = { type: 'object', additionalProperties: false, required: ['characterId', 'on'], properties: { characterId: { type: 'string', format: 'uuid' }, on: { type: 'boolean' } } } as const;

export function registerGuideRoutes(app: FastifyInstance, db: Db, book: GuideBook, world: GuideWorld, pre: (p: GmPermission) => any[]) {
  app.get('/api/gm/guides', { preHandler: pre('read') }, async req => {
    const rows = await book.list();
    await audit(db, req.sess!.account_id, 'gm.guides_read', { rows: rows.length });
    return { guides: rows.map((r: any) => ({ accountId: r.id, since: r.guide_since, by: r.guide_by, characters: r.chars })) };
  });

  app.post<{ Body: { characterId: string; on: boolean } }>('/api/gm/guides', { preHandler: pre('help'), schema: { body: BODY } }, async req => {
    const gm = req.sess!.account_id, on = req.body.on;
    const a = await book.accountOf(req.body.characterId.toLowerCase());
    if (!a) throw fail(404, 'not_found', 'No such character.');
    if (a.id === gm) { await audit(db, gm, 'gm.guide_refused', { why: 'own', characterId: req.body.characterId }); throw fail(403, 'own_account', 'Another Game Master must change your own account.'); }
    if (on && GH.active(GH.clean({ s: a.greenhand_s, end: a.greenhand_end }))) throw fail(409, 'greenhand', 'That account is still a Greenhand: a guide must know the realm first.');
    if (!!a.guide_since === on) return { accountId: a.id, guide: on, changed: false, told: 0 };
    await book.set(a.id, on, gm);
    await audit(db, gm, on ? 'gm.guide_appoint' : 'gm.guide_revoke', { accountId: a.id, characterId: req.body.characterId, name: a.name });
    const told = world.setGuide(a.id, on);
    return { accountId: a.id, guide: on, changed: true, told };
  });
}
