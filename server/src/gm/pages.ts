/* MP-08d — the GM help queue (docs/server/HELP.md). Players page from the game (gateway: help { op: 'page' }); the pages wait
   here, in game.help_pages, with what the server saw when they were filed. Game Masters read the queue and act on it:
     GET  /api/gm/pages?status=&about=&character=&limit=   the queue (default: open and claimed, oldest first)   — 'read'
     GET  /api/gm/pages/:id                                one page with its heard lines                         — 'read'
     POST /api/gm/pages/:id/claim                          take it (the player is told a GM has it)              — 'help'
     POST /api/gm/pages/:id/goto                           move your own character in play to where it was filed — 'help'
     POST /api/gm/pages/:id/unstick                        send the paging character to the nearest town         — 'help'
     POST /api/gm/pages/:id/close { note, reply? }         close it with a note (reply: a line the player is shown) — 'help'
   Every route is audited (game.audit_events, kind gm.page_*). The player never sees the note, who claimed the page or the
   heard lines. Retention: purge() erases a closed page's heard lines after 30 days and the row after 180. */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/pool';
import { isUniqueViolation } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { GmPermission } from './roles';
import { HELP, cleanText } from '../world/help';
import { dbJson } from '../db/json';

export const RETAIN = { heardDays: 30, rowDays: 180, staleClaimMinutes: 30, openDays: 14 };
const COLS = `id, realm_id, account_id, character_id, character_name, category, text, about_id, about_name, x, y, sect, context, self_help, status,
  created_at, claimed_by, claimed_at, closed_by, closed_at, note, reply`;

export interface NewPage { realmId: string; accountId: string; characterId: string; characterName: string; category: string; text: string;
  aboutId?: string | null; aboutName?: string | null; x: number | null; y: number | null; sect: number | null; context: Record<string, unknown> }

export class HelpPages {
  constructor(private db: Db) {}
  /* the character's page that is still waiting (open or claimed), or null */
  async openOf(characterId: string) { return (await this.db.query(`select ${COLS} from game.help_pages where character_id = $1 and status in ('open', 'claimed') limit 1`, [characterId])).rows[0] || null; }
  /* the account's pages filed in the last 24 hours (self-help journeys not counted), newest first, as { at: ms } */
  async recent(accountId: string) {
    return (await this.db.query(`select created_at from game.help_pages where account_id = $1 and not self_help and created_at > now() - interval '24 hours' order by created_at desc limit 50`, [accountId])).rows.map((r: any) => ({ at: new Date(r.created_at).getTime() }));
  }
  /* when the account last took the self-help journey (ms), or null */
  async lastStuck(accountId: string): Promise<number | null> {
    const r = (await this.db.query(`select max(created_at) as at from game.help_pages where account_id = $1 and self_help`, [accountId])).rows[0];
    return r && r.at ? new Date(r.at).getTime() : null;
  }
  /* file a page; null when the character already has one waiting (the unique index decides, so two at once cannot both land) */
  async create(p: NewPage) {
    try {
      return (await this.db.query(`insert into game.help_pages (realm_id, account_id, character_id, character_name, category, text, about_id, about_name, x, y, sect, context)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning ${COLS}`,
      [p.realmId, p.accountId, p.characterId, p.characterName.slice(0, 40), p.category, p.text, p.aboutId || null, p.aboutName ? p.aboutName.slice(0, 40) : null, p.x, p.y, p.sect, dbJson(p.context)])).rows[0];
    } catch (e) { if (isUniqueViolation(e, 'help_pages_one_open')) return null; throw e; }
  }
  /* a self-help journey taken: a closed row of its own (the record and the 6-hour limit) */
  async selfHelp(p: Omit<NewPage, 'category' | 'text' | 'context'>, town: string) {
    await this.db.query(`insert into game.help_pages (realm_id, account_id, character_id, character_name, category, text, x, y, sect, self_help, status, closed_at, note)
      values ($1, $2, $3, $4, 'stuck', '', $5, $6, $7, true, 'closed', now(), $8)`, [p.realmId, p.accountId, p.characterId, p.characterName.slice(0, 40), p.x, p.y, p.sect, ('Self-help: sent to ' + town).slice(0, 1000)]);
  }
  async cancel(characterId: string) { return (await this.db.query(`update game.help_pages set status = 'cancelled', closed_at = now() where character_id = $1 and status in ('open', 'claimed') returning ${COLS}`, [characterId])).rows[0] || null; }
  async get(id: number) { return (await this.db.query(`select ${COLS} from game.help_pages where id = $1`, [id])).rows[0] || null; }
  async list(f: { status: string; about?: string; character?: string; limit: number }) {
    const st = f.status === 'active' ? ['open', 'claimed'] : f.status === 'all' ? ['open', 'claimed', 'closed', 'cancelled'] : [f.status];
    const order = f.status === 'active' || f.status === 'open' ? 'created_at asc, id asc' : 'created_at desc, id desc';   // the queue: oldest first
    return (await this.db.query(`select ${COLS} from game.help_pages where status = any($1) and ($2::uuid is null or about_id = $2) and ($3::uuid is null or character_id = $3)
      and (not self_help or $3::uuid is not null or $4) order by ${order} limit $5`, [st, f.about || null, f.character || null, f.status === 'all' || f.status === 'closed', f.limit])).rows;
  }
  async counts() {
    const r = (await this.db.query(`select status, count(*) as n from game.help_pages where status in ('open', 'claimed') group by status`)).rows;
    const o: Record<string, number> = { open: 0, claimed: 0 }; for (const x of r) o[x.status] = Number(x.n); return o;
  }
  /* take a page: an open one, one this GM already holds (claiming again changes nothing), or one another GM took more than
     RETAIN.staleClaimMinutes ago and left (a GM who went away never strands a page); a fresh claim by another GM is refused */
  async claim(id: number, gm: string) {
    return (await this.db.query(`update game.help_pages set status = 'claimed', claimed_by = $2, claimed_at = case when claimed_by = $2 then claimed_at else now() end
      where id = $1 and (status = 'open' or (status = 'claimed' and (claimed_by = $2 or claimed_at < now() - ($3 || ' minutes')::interval))) returning ${COLS}`, [id, gm, String(RETAIN.staleClaimMinutes)])).rows[0] || null;
  }
  async close(id: number, gm: string, note: string, reply: string | null) {
    return (await this.db.query(`update game.help_pages set status = 'closed', closed_by = $2, closed_at = now(), note = $3, reply = $4, claimed_by = coalesce(claimed_by, $2), claimed_at = coalesce(claimed_at, now())
      where id = $1 and (status = 'open' or (status = 'claimed' and claimed_by = $2)) returning ${COLS}`, [id, gm, note, reply])).rows[0] || null;
  }
  /* retention: a page nobody answered closes itself after RETAIN.openDays; a closed or cancelled page's heard lines go after
     RETAIN.heardDays, the row after RETAIN.rowDays */
  async purge() {
    await this.db.query(`update game.help_pages set status = 'cancelled', closed_at = now(), note = 'Expired: not answered in time.' where status in ('open', 'claimed') and created_at < now() - ($1 || ' days')::interval`, [String(RETAIN.openDays)]);
    const a = await this.db.query(`update game.help_pages set context = context - 'heard' where status in ('closed', 'cancelled') and context ? 'heard' and closed_at < now() - ($1 || ' days')::interval`, [String(RETAIN.heardDays)]);
    const b = await this.db.query(`delete from game.help_pages where status in ('closed', 'cancelled') and closed_at < now() - ($1 || ' days')::interval`, [String(RETAIN.rowDays)]);
    return { heard: a.rowCount || 0, rows: b.rowCount || 0 };
  }
}

/* a row as a GM sees it */
export function gmView(r: any) {
  return { id: Number(r.id), realm: r.realm_id, accountId: r.account_id, characterId: r.character_id, characterName: r.character_name, category: r.category, text: r.text,
    about: r.about_id ? { id: r.about_id, name: r.about_name } : null, at: r.x === null ? null : { x: r.x, y: r.y, sect: r.sect }, heard: Array.isArray(r.context?.heard) ? r.context.heard : [],
    near: Array.isArray(r.context?.near) ? r.context.near : [], selfHelp: r.self_help, status: r.status, createdAt: r.created_at, claimedBy: r.claimed_by, claimedAt: r.claimed_at,
    closedBy: r.closed_by, closedAt: r.closed_at, note: r.note, reply: r.reply };
}

/* what the routes need from the gateway (the live world) */
export interface PageWorld {
  helpNotice(characterId: string, payload: Record<string, unknown>): boolean;
  gmGoto(accountId: string, realmId: string, x: number, y: number): string | null;
  helpUnstick(characterId: string): { town: string } | { why: string };
}

const ID = { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,15}$' } } } as const;

export function registerPageRoutes(app: FastifyInstance, db: Db, pages: HelpPages, world: PageWorld, pre: (p: GmPermission) => any[]) {
  const pageOf = async (raw: string) => { const id = Number(raw); const r = Number.isSafeInteger(id) ? await pages.get(id) : null; if (!r) throw fail(404, 'not_found', 'No such page.'); return r; };
  /* a GM never answers a page of their own account, and moves a character (their own to it, or the player to town) only for a
     page that is waiting and that they hold: the routes are help, not a private teleport */
  const notOwn = async (req: any, r: any, what: string) => { if (r.account_id === req.sess!.account_id) { await audit(db, req.sess!.account_id, 'gm.page_refused', { page: Number(r.id), why: 'own', what }); throw fail(403, 'own_page', 'Another Game Master must answer your own page.'); } };
  const held = (req: any, r: any) => { if (r.status !== 'claimed' || r.claimed_by !== req.sess!.account_id) throw fail(409, 'claim_first', r.status === 'open' || r.status === 'claimed' ? 'Claim the page first.' : 'That page is closed.'); };

  app.get<{ Querystring: { status?: string; about?: string; character?: string; limit?: string } }>('/api/gm/pages', { preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, properties: {
      status: { type: 'string', enum: ['active', 'open', 'claimed', 'closed', 'cancelled', 'all'] }, about: { type: 'string', format: 'uuid' }, character: { type: 'string', format: 'uuid' },
      limit: { type: 'string', pattern: '^[1-9][0-9]{0,2}$' } } } } },
  async req => {
    const q = req.query, lim = Math.min(500, Number(q.limit) || 100);
    const rows = await pages.list({ status: q.status || 'active', about: q.about?.toLowerCase(), character: q.character?.toLowerCase(), limit: lim });
    await audit(db, req.sess!.account_id, 'gm.pages_read', { status: q.status || 'active', about: q.about || null, character: q.character || null, rows: rows.length });
    return { counts: await pages.counts(), pages: rows.map(gmView) };
  });

  app.get<{ Params: { id: string } }>('/api/gm/pages/:id', { preHandler: pre('read'), schema: { params: ID } }, async req => {
    const r = await pageOf(req.params.id); await audit(db, req.sess!.account_id, 'gm.page_read', { page: Number(r.id) }); return { page: gmView(r) };
  });

  app.post<{ Params: { id: string } }>('/api/gm/pages/:id/claim', { preHandler: pre('help'), schema: { params: ID } }, async req => {
    const gm = req.sess!.account_id, before = await pageOf(req.params.id); await notOwn(req, before, 'claim');
    const r = await pages.claim(Number(before.id), gm);
    if (!r) throw fail(409, 'page_taken', before.status === 'claimed' ? 'Another Game Master has that page.' : 'That page is no longer waiting.');
    await audit(db, gm, 'gm.page_claim', { page: Number(r.id), characterId: r.character_id });
    if (before.status === 'open') world.helpNotice(r.character_id, { k: 'help', ph: 'claimed', msg: 'A Game Master has your page and will be with you soon.', page: { id: Number(r.id), cat: r.category, status: r.status, at: new Date(r.created_at).toISOString() } });
    return { page: gmView(r) };
  });

  app.post<{ Params: { id: string } }>('/api/gm/pages/:id/goto', { preHandler: pre('help'), schema: { params: ID } }, async req => {
    const gm = req.sess!.account_id, r = await pageOf(req.params.id); await notOwn(req, r, 'goto'); held(req, r);
    if (r.x === null || r.y === null) throw fail(409, 'no_place', 'That page has no place to go to.');
    const why = world.gmGoto(gm, r.realm_id, r.x, r.y);
    if (why) throw fail(409, 'not_in_world', why);
    await audit(db, gm, 'gm.page_goto', { page: Number(r.id), realm: r.realm_id, x: r.x, y: r.y });
    return { moved: true };
  });

  app.post<{ Params: { id: string } }>('/api/gm/pages/:id/unstick', { preHandler: pre('help'), schema: { params: ID } }, async req => {
    const gm = req.sess!.account_id, r = await pageOf(req.params.id); await notOwn(req, r, 'unstick'); held(req, r);
    const out = world.helpUnstick(r.character_id);
    if ('why' in out) throw fail(409, 'not_in_world', out.why);
    await audit(db, gm, 'gm.page_unstick', { page: Number(r.id), characterId: r.character_id, town: out.town });
    return { moved: true, town: out.town };
  });

  app.post<{ Params: { id: string }; Body: { note: string; reply?: string } }>('/api/gm/pages/:id/close', { preHandler: pre('help'), schema: { params: ID,
    body: { type: 'object', additionalProperties: false, required: ['note'], properties: { note: { type: 'string', minLength: 1, maxLength: HELP.noteMax }, reply: { type: 'string', maxLength: HELP.replyMax } } } } },
  async req => {
    const gm = req.sess!.account_id, before = await pageOf(req.params.id); await notOwn(req, before, 'close');
    const note = cleanText(req.body.note, HELP.noteMax), reply = cleanText(req.body.reply, HELP.replyMax) || null;
    if (note.length < 3) throw fail(400, 'bad_request', 'Write what was done in a few words.');
    const r = await pages.close(Number(before.id), gm, note, reply);
    if (!r) throw fail(409, before.status === 'claimed' && before.claimed_by !== gm ? 'page_taken' : 'page_closed', before.status === 'claimed' && before.claimed_by !== gm ? 'Another Game Master has that page: claim it first.' : 'That page is no longer waiting.');
    await audit(db, gm, 'gm.page_close', { page: Number(r.id), characterId: r.character_id, replied: !!reply });
    world.helpNotice(r.character_id, Object.assign({ k: 'help', ph: 'closed', msg: 'A Game Master has closed your page.', page: null }, reply ? { reply } : {}));
    return { page: gmView(r) };
  });
}
