/* PL-03-06 — the suspicious-activity log: where flags are written (game.suspicious_activity) and the GM routes that read and
   review them. The counting is gm/watch.ts; docs/server/SUSPICIOUS_ACTIVITY.md.
     GET  /api/gm/suspicions               (observer and up, 'read'): the flags, newest first, open ones by default, with the
                                           character's name and any sanction in force on the account; counts of open flags by signal.
     POST /api/gm/suspicions/:id/review    (moderator and up, 'sanction'): marks a flag reviewed with a note (kept in the record).
   Acting on a flag is a sanction (gm/sanctions.ts): the panel fills the character's name into the mute/suspend form.
   Alerts: every flag is a warn log line ('suspicious activity', no address) and counts in /api/metrics (suspicion.flags,
   aggregates only), which the realm watch can alert on. */
import type { FastifyInstance, FastifyBaseLogger } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { GmPermission } from './roles';
import { SuspicionWatch, SIGNALS, LABEL, type Flag } from './watch';
import { dbJson } from '../db/json';

/* the watch, writing each flag as one row (never in a game transaction: a failed write is logged and counted, nothing waits) */
export function createWatch(cfg: Config, db: Db, log: FastifyBaseLogger): SuspicionWatch {
  const w: SuspicionWatch = new SuspicionWatch(cfg.suspicion.table, cfg.suspicion.secret, (f: Flag) => {
    log.warn({ signal: f.signal, severity: f.severity, account: f.accountId, character: f.characterId, value: f.value, limit: f.limit, minutes: f.minutes }, 'suspicious activity');
    db.query(`insert into game.suspicious_activity (at, signal, severity, account_id, character_id, subject, value, "limit", minutes, detail)
      values (to_timestamp($1::double precision / 1000), $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [f.at, f.signal, f.severity, f.accountId, f.characterId, f.subject.slice(0, 80), f.value, f.limit, f.minutes, dbJson(f.detail)])
      .catch(e => { w.stats.sinkErrors++; log.error({ err: (e as Error).message, signal: f.signal }, 'writing a suspicious-activity flag failed'); });
  }, cfg.suspicion.addrSecret);
  if (cfg.env === 'production' && !cfg.suspicion.secret) log.warn('SUSPICION_THRESHOLDS is not set: the suspicious-activity log runs on the public development limits; set the secret');
  return w;
}

/* retention: reviewed rows 180 days after review, unreviewed ones after a year */
export async function purgeSuspicions(db: Db) {
  await db.query(`delete from game.suspicious_activity where (reviewed_at is not null and reviewed_at < now() - interval '180 days') or at < now() - interval '365 days'`);
}

const cleanNote = (t: unknown) => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);

export function registerSuspicionRoutes(app: FastifyInstance, db: Db, watch: SuspicionWatch | null, pre: (p: GmPermission) => any[]) {
  app.get<{ Querystring: { all?: string; signal?: string; accountId?: string; limit?: string } }>('/api/gm/suspicions', {
    preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { all: { type: 'string', enum: ['0', '1'] }, signal: { type: 'string', enum: [...SIGNALS] },
      accountId: { type: 'string', format: 'uuid' }, limit: { type: 'string', pattern: '^[1-9][0-9]{0,2}$' } } } },
  }, async req => {
    const q = req.query, lim = Math.min(500, Number(q.limit) || 100);
    const r = await db.query(`select s.id, s.at, s.signal, s.severity, s.account_id, s.character_id, s.subject, s.value, s."limit", s.minutes, s.detail,
        s.reviewed_at, s.reviewed_by, s.review_note,
        (select c.name from game.characters c where c.id = s.character_id) as character_name,
        (select string_agg(c.name, ', ' order by c.created_at) from game.characters c where c.account_id = s.account_id and c.deleted_at is null) as characters,
        (select string_agg(x.kind, ', ') from game.account_sanctions x where x.account_id = s.account_id and x.lifted_at is null and (x.until is null or x.until > now())) as sanctions
      from game.suspicious_activity s
      where ($1::boolean or s.reviewed_at is null) and ($2::text is null or s.signal = $2) and ($3::uuid is null or s.account_id = $3)
      order by s.at desc, s.id desc limit $4`, [q.all === '1', q.signal ?? null, q.accountId ?? null, lim]);
    const counts = (await db.query(`select signal, count(*)::int as n from game.suspicious_activity where reviewed_at is null group by signal`)).rows;
    await audit(db, req.sess!.account_id, 'gm.suspicions_read', { rows: r.rowCount, all: q.all === '1', signal: q.signal ?? null, account: q.accountId ?? null });
    const open: Record<string, number> = {}; for (const c of counts) open[c.signal] = c.n;
    return { flags: r.rows.map(view), open, watch: watch ? watch.info() : null };
  });

  app.post<{ Params: { id: string }; Body: { note: string } }>('/api/gm/suspicions/:id/review', {
    preHandler: pre('sanction'),
    schema: { params: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,15}$' } } },
      body: { type: 'object', additionalProperties: false, required: ['note'], properties: { note: { type: 'string', minLength: 1, maxLength: 1000 } } } },
  }, async req => {
    const gm = req.sess!.account_id, id = Number(req.params.id), note = cleanNote(req.body.note);
    if (note.length < 3) throw fail(400, 'bad_request', 'Write what you found in a few words.');
    const row = (await db.query(`update game.suspicious_activity set reviewed_at = now(), reviewed_by = $2, review_note = $3 where id = $1 and reviewed_at is null
      returning id, at, signal, severity, account_id, character_id, subject, value, "limit", minutes, detail, reviewed_at, reviewed_by, review_note`, [id, gm, note])).rows[0];
    if (!row) {
      const had = (await db.query('select 1 from game.suspicious_activity where id = $1', [id])).rowCount;
      throw fail(had ? 409 : 404, had ? 'already_reviewed' : 'not_found', had ? 'That flag was already reviewed.' : 'No such flag.');
    }
    await audit(db, gm, 'gm.suspicion_review', { flag: id, signal: row.signal, account: row.account_id, note });
    return { flag: view(row) };
  });
}

function view(x: any) {
  return { id: Number(x.id), at: x.at, signal: x.signal, label: LABEL[x.signal as keyof typeof LABEL] || x.signal, severity: x.severity,
    accountId: x.account_id, characterId: x.character_id, characterName: x.character_name ?? undefined, characters: x.characters ?? undefined,
    subject: x.subject, value: Number(x.value), limit: Number(x.limit), minutes: x.minutes, detail: x.detail || {},
    sanctions: x.sanctions ?? undefined, reviewedAt: x.reviewed_at ?? null, reviewedBy: x.reviewed_by ?? null, reviewNote: x.review_note ?? null };
}
