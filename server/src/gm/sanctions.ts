/* PL-11-01 — bans, suspensions and mutes (docs/server/SANCTIONS.md). Table game.account_sanctions.
   A sanction is on an ACCOUNT (every character of it), always with a reason in a sentence, and named by the character a GM sees
   (characterId or exact characterName) or by the account id.
     · mute     (moderator, 'sanction'): 1 minute to 30 days. Overhead speech and notice-board posts are refused with the reason
                and the end time; the player still plays, trades and pages a GM (realtime/gateway.ts say / board).
     · suspend  (moderator, 'sanction'): 1 minute to 365 days. Sign-in refused with the reason and end time (Sessions.create),
                every session revoked, every socket closed at once with the reason (Gateway.sanctionAccount). Sessions.lookup also
                refuses any session of an account under a ban or suspension, so nothing slips through a session made elsewhere.
     · ban      (admin, 'ban'): permanent, otherwise as a suspension.
   Lifting keeps the row (lifted_at / lifted_by / lift_reason); lifting a ban needs an admin. A GM cannot sanction their own account,
   and only an admin may sanction another Game Master's account. Every apply, lift and refusal is an audit row for the GM; apply
   and lift are also rows on the target account (account.sanctioned / account.sanction_lifted), written in the same transaction
   as the sanction itself. The rows survive restarts: the server reads them, never memory. */
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import { tx, type Db } from '../db/pool';
import { audit, sanctionRow, type Sessions } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { Gateway } from '../realtime/gateway';
import { roleOf, can, type GmPermission } from './roles';

export const SANCTION_KINDS = ['ban', 'suspend', 'mute'] as const;
export type SanctionKind = typeof SANCTION_KINDS[number];
/* the longest a timed sanction may run (minutes) */
export const SANCTION_MAX_MINUTES: Record<'suspend' | 'mute', number> = { suspend: 365 * 24 * 60, mute: 30 * 24 * 60 };
const cleanReason = (t: unknown) => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
const UUID = { type: 'string', format: 'uuid' };

export function registerSanctionRoutes(app: FastifyInstance, cfg: Config, db: Db, sessions: Sessions, gateway: Gateway,
  pre: (p: GmPermission) => any[]) {
  const role = (req: any) => roleOf(cfg.gm, req.sess!.account_id);
  const refuse = async (req: any, status: number, code: string, why: string, extra: Record<string, unknown> = {}) => {
    await audit(db, req.sess!.account_id, 'gm.sanction_refused', Object.assign({ code, role: role(req) }, extra)); return fail(status, code, why);
  };
  /* the account a request names, with a character name to show */
  const target = async (b: { accountId?: string; characterId?: string; characterName?: string }) => {
    if (b.characterId || b.characterName) {
      const r = b.characterId ? await db.query('select account_id, name from game.characters where id = $1', [b.characterId])
        : await db.query('select account_id, name from game.characters where lower(name) = lower($1) and deleted_at is null order by created_at limit 2', [b.characterName]);
      if (r.rowCount !== 1) return null;
      return { accountId: r.rows[0].account_id as string, name: r.rows[0].name as string };
    }
    const r = await db.query('select id from game.accounts where id = $1', [b.accountId]); return r.rowCount ? { accountId: b.accountId!, name: null } : null;
  };
  const isGmAccount = (id: string) => roleOf(cfg.gm, id) !== null && (!!cfg.gm.accounts || cfg.gm.roles.has(id));

  app.post<{ Body: { kind: SanctionKind; reason: string; minutes?: number; accountId?: string; characterId?: string; characterName?: string } }>('/api/gm/sanctions', {
    preHandler: pre('sanction'),
    schema: { body: { type: 'object', additionalProperties: false, required: ['kind', 'reason'], properties: {
      kind: { type: 'string', enum: [...SANCTION_KINDS] }, reason: { type: 'string', minLength: 1, maxLength: 500 }, minutes: { type: 'integer', minimum: 1, maximum: SANCTION_MAX_MINUTES.suspend },
      accountId: UUID, characterId: UUID, characterName: { type: 'string', minLength: 1, maxLength: 40 } },
      oneOf: [{ required: ['accountId'] }, { required: ['characterId'] }, { required: ['characterName'] }] } },
  }, async req => {
    const b = req.body, gm = req.sess!.account_id, r = role(req), kind = b.kind;
    if (kind === 'ban' && !can(r, 'ban')) throw await refuse(req, 403, 'gm_forbidden', 'Only an admin Game Master can ban an account for good.', { kind });
    const reason = cleanReason(b.reason); if (reason.length < 8) throw await refuse(req, 400, 'bad_request', 'Give the reason in a sentence (the player is shown it).', { kind });
    let until: Date | null = null;
    if (kind !== 'ban') {
      if (!b.minutes) throw await refuse(req, 400, 'bad_request', 'Say how long, in minutes.', { kind });
      if (b.minutes > SANCTION_MAX_MINUTES[kind]) throw await refuse(req, 400, 'bad_request', kind === 'mute' ? 'A mute lasts at most 30 days.' : 'A suspension lasts at most 365 days; ban for longer.', { kind });
      until = new Date(Date.now() + b.minutes * 60_000);
    } else if (b.minutes) throw await refuse(req, 400, 'bad_request', 'A ban has no end time; use a suspension for a time.', { kind });
    const t = await target(b); if (!t) throw await refuse(req, 404, 'not_found', 'No such character or account (a name must match exactly one character).', { kind });
    if (t.accountId === gm) throw await refuse(req, 409, 'own_account', 'You cannot sanction your own account.', { kind });
    if (isGmAccount(t.accountId) && !can(r, 'ban')) throw await refuse(req, 403, 'gm_forbidden', 'Only an admin Game Master can sanction a Game Master account.', { kind, target: t.accountId });
    const row = await tx(db, async c => {
      const x = (await c.query(`insert into game.account_sanctions (account_id, kind, reason, until, created_by) values ($1, $2, $3, $4, $5) returning id, kind, reason, until, created_at`,
        [t.accountId, kind, reason, until, gm])).rows[0];
      const detail = { sanction: Number(x.id), kind, reason, until: until ? until.toISOString() : null, character: t.name };
      await audit(c, gm, 'gm.sanction', Object.assign({ role: r, account: t.accountId }, detail));
      await audit(c, t.accountId, 'account.sanctioned', Object.assign({ by: gm }, detail));
      return x;
    });
    const s = sanctionRow(row); let closed = 0;
    if (kind === 'mute') gateway.setMute(t.accountId, await sessions.muteOf(t.accountId), true);
    else { const ended = await sessions.revokeAll(t.accountId, 'sanction_' + kind); closed = gateway.sanctionAccount(t.accountId, s); req.log.warn({ gm, account: t.accountId, kind, sessions: ended.length }, 'account sanctioned'); }
    return { sanction: view(Object.assign({}, row, { account_id: t.accountId, created_by: gm })), sockets: closed };
  });

  app.post<{ Params: { id: string }; Body: { reason: string } }>('/api/gm/sanctions/:id/lift', {
    preHandler: pre('sanction'),
    schema: { params: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,15}$' } } },
      body: { type: 'object', additionalProperties: false, required: ['reason'], properties: { reason: { type: 'string', minLength: 1, maxLength: 500 } } } },
  }, async req => {
    const gm = req.sess!.account_id, r = role(req), id = Number(req.params.id);
    const reason = cleanReason(req.body.reason); if (reason.length < 8) throw await refuse(req, 400, 'bad_request', 'Give the reason in a sentence.', { sanction: id });
    const cur = (await db.query('select id, account_id, kind, lifted_at from game.account_sanctions where id = $1', [id])).rows[0];
    if (!cur) throw await refuse(req, 404, 'not_found', 'No such sanction.', { sanction: id });
    if (cur.lifted_at) throw await refuse(req, 409, 'already_lifted', 'That sanction was already lifted.', { sanction: id });
    if (cur.kind === 'ban' && !can(r, 'ban')) throw await refuse(req, 403, 'gm_forbidden', 'Only an admin Game Master can lift a ban.', { sanction: id });
    if (cur.account_id === gm) throw await refuse(req, 409, 'own_account', 'You cannot lift a sanction on your own account.', { sanction: id });
    const row = await tx(db, async c => {
      const x = (await c.query(`update game.account_sanctions set lifted_at = now(), lifted_by = $2, lift_reason = $3 where id = $1 and lifted_at is null
        returning id, account_id, kind, reason, until, created_by, created_at, lifted_at, lifted_by, lift_reason`, [id, gm, reason])).rows[0];
      if (!x) return null;
      await audit(c, gm, 'gm.sanction_lift', { role: r, sanction: id, account: x.account_id, kind: x.kind, reason });
      await audit(c, x.account_id, 'account.sanction_lifted', { by: gm, sanction: id, kind: x.kind, reason });
      return x;
    });
    if (!row) throw await refuse(req, 409, 'already_lifted', 'That sanction was already lifted.', { sanction: id });
    if (row.kind === 'mute') gateway.setMute(row.account_id, await sessions.muteOf(row.account_id), true);
    return { sanction: view(row) };
  });

  /* the sanctions (newest first): all, one account's, or only those in force */
  app.get<{ Querystring: { accountId?: string; characterId?: string; active?: string; limit?: string } }>('/api/gm/sanctions', {
    preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { accountId: UUID, characterId: UUID, active: { type: 'string', enum: ['0', '1'] }, limit: { type: 'string', pattern: '^[1-9][0-9]{0,2}$' } } } },
  }, async req => {
    const q = req.query, lim = Math.min(500, Number(q.limit) || 100);
    let acct: string | null = q.accountId ? q.accountId.toLowerCase() : null;
    if (q.characterId) { const t = await target({ characterId: q.characterId }); if (!t) throw fail(404, 'not_found', 'No such character.'); acct = t.accountId; }
    const r = await db.query(`select s.id, s.account_id, s.kind, s.reason, s.until, s.created_by, s.created_at, s.lifted_at, s.lifted_by, s.lift_reason,
        (select string_agg(c.name, ', ' order by c.created_at) from game.characters c where c.account_id = s.account_id and c.deleted_at is null) as characters
      from game.account_sanctions s where ($1::uuid is null or s.account_id = $1)
        and ($2::boolean is not true or (s.lifted_at is null and (s.until is null or s.until > now())))
      order by s.created_at desc, s.id desc limit $3`, [acct, q.active === '1', lim]);
    await audit(db, req.sess!.account_id, 'gm.sanctions_read', { rows: r.rowCount, account: acct });
    return { sanctions: r.rows.map(view) };
  });
}

function view(x: any) {
  const until = x.until ? new Date(x.until) : null, lifted = !!x.lifted_at;
  return { id: Number(x.id), accountId: x.account_id, kind: x.kind, reason: x.reason, until: until ? until.toISOString() : null,
    by: x.created_by, at: x.created_at, liftedAt: x.lifted_at ?? null, liftedBy: x.lifted_by ?? null, liftReason: x.lift_reason ?? null,
    active: !lifted && (!until || until.getTime() > Date.now()), characters: x.characters ?? undefined };
}
