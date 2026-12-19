/* SBX-8 — /api/gm/events*: Game Master live events online (gm/events.ts has the rules; world/gmevents.ts the state).
   Every route needs a GM sign-in and the role's permission: 'read' to list the events, 'event' (moderator, admin) to run them, and
   'compensate' (admin) with a fresh GM sign-in (GM_ADMIN_FRESH_MINUTES) for anything that brings value into the world: an event
   chest, a group raised with its loot. Every request is written to game.audit_events (gm.event.<op>, or gm.event.refused with the
   reason), and a chest is applied once per request id (in flight here, done in this process, or already in the journal).
   A point is x and y in the realm's tiles, or, left out, where the GM's own character stands; the realm is the GM's character's,
   or `realm` when starting an event without one in play. */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/pool';
import { audit } from '../auth/sessions';
import { fail } from '../auth/guard';
import type { Gateway } from '../realtime/gateway';
import { roleOf, type GmPermission, type GmRole } from './roles';
import { gmKey, cleanReason } from './commands';
import { GM_EVENT, START_SCHEMA, STOP_SCHEMA, SPAWN_SCHEMA, DESPAWN_SCHEMA, HERALD_SCHEMA, HERALD_GONE_SCHEMA, DECOR_SCHEMA, DECOR_GONE_SCHEMA, HIDE_SCHEMA, CHEST_SCHEMA,
  newEventId, cleanLine, chestFingerprint, type ChestCmd } from './events';

type Pre = (p: GmPermission) => any[];
export function registerEventRoutes(app: FastifyInstance, db: Db, gateway: Gateway, realms: () => string[], pre: Pre, need: (p: GmPermission) => (req: any) => Promise<void>, fresh: (req: any) => Promise<void>, gmCfg: { accounts: Set<string> | null; roles: Map<string, GmRole> }) {
    const acct = (req: any) => req.sess!.account_id as string;
  const role = (req: any) => roleOf(gmCfg, acct(req))!;
  const refuse = async (req: any, op: string, status: number, code: string, why: string, extra: Record<string, unknown> = {}) => {
    await audit(db, acct(req), 'gm.event.refused', Object.assign({ role: role(req), op, code, why }, extra));
    return fail(status, code, why);
  };
  const statusOf = (code: string) => code === 'not_found' ? 404 : code === 'bad_request' ? 400 : code === 'no_journal' ? 503 : 409;
  /* the event, in a realm this server runs */
  const eventOf = async (req: any, op: string, id: string) => {
    const e = gateway.gmEvents.get(id); if (!e) throw await refuse(req, op, 404, 'not_found', 'No such event is running.', { eventId: id });
    return e;
  };
  /* the point: given, or the GM's character's (which must be in the event's realm) */
  const pointOf = async (req: any, op: string, realm: string, b: { x?: number; y?: number }) => {
    if (typeof b.x === 'number' && typeof b.y === 'number') return { x: b.x, y: b.y };
    const me = gateway.gmSelf(acct(req));
    if (!me) throw await refuse(req, op, 409, 'no_character', 'Give a point, or enter the world with one of your characters to use where you stand.');
    if (me.realmId !== realm) throw await refuse(req, op, 409, 'other_realm', 'Your character is in another realm.');
    return { x: me.x, y: me.y };
  };
  const done = async (req: any, op: string, detail: Record<string, unknown>) => { await audit(db, acct(req), 'gm.event.' + op, Object.assign({ role: role(req) }, detail)); };

  app.get('/api/gm/events', { preHandler: pre('read') }, async () => ({ events: gateway.gmEvents.list(), limits: GM_EVENT }));

  app.post<{ Body: { name: string; realm?: string } }>('/api/gm/events', { preHandler: pre('event'), schema: { body: START_SCHEMA } }, async req => {
    const me = gateway.gmSelf(acct(req)), realm = req.body.realm || (me ? me.realmId : realms()[0]);
    if (!realm || !realms().includes(realm)) throw await refuse(req, 'start', 404, 'not_found', 'This server does not run that realm.', { realm });
    const r = gateway.gmEvents.start(realm, req.body.name, { accountId: acct(req), role: role(req) }, newEventId());
    if (!r.ok) throw await refuse(req, 'start', statusOf(r.code || ''), r.code || 'refused', r.why, { realm });
    await done(req, 'start', { eventId: r.v.id, realm, name: r.v.name });
    req.log.warn({ gm: acct(req), event: r.v.id, realm }, 'game master event started');
    return { event: gateway.gmEvents.view(r.v) };
  });

  app.post<{ Body: { eventId: string } }>('/api/gm/events/stop', { preHandler: pre('event'), schema: { body: STOP_SCHEMA } }, async req => {
    const e = await eventOf(req, 'stop', req.body.eventId), r = gateway.gmEvents.stop(e.id);
    if (!r.ok) throw await refuse(req, 'stop', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id });
    await done(req, 'stop', Object.assign({ eventId: e.id, realm: e.realm, name: e.name }, r.v));
    return Object.assign({ stopped: true }, r.v);
  });

  /* a named group of one existing species; with loot only for an admin with a fresh sign-in, and with a reason */
  const spawnPre = async (req: any) => { if ((req.body as any)?.loot === 'normal') { await need('compensate')(req); await fresh(req); } };
  app.post<{ Body: { eventId: string; type: string; count: number; name?: string; x?: number; y?: number; loot?: 'none' | 'normal'; reason?: string; hue?: string } }>('/api/gm/events/spawn',
    { preHandler: [...pre('event'), spawnPre], schema: { body: SPAWN_SCHEMA } }, async req => {
      const b = req.body, e = await eventOf(req, 'spawn', b.eventId), loot = b.loot === 'normal';
      if (!gateway.gmKnownSpecies(b.type)) throw await refuse(req, 'spawn', 404, 'not_found', 'No creature is called that.', { eventId: e.id, type: b.type });
      if (b.hue && !gateway.gmHueFits(b.type, b.hue)) throw await refuse(req, 'spawn', 400, 'bad_request', 'That creature cannot wear that rare coat.', { eventId: e.id, type: b.type, hue: b.hue });   // owner 12-19
      const reason = loot ? cleanReason(b.reason || '') : '';
      if (loot && reason.length < 8) throw await refuse(req, 'spawn', 400, 'bad_request', 'Give the reason the group carries its loot, in a sentence.', { eventId: e.id });
      const p = await pointOf(req, 'spawn', e.realm, b);
      if (loot) await done(req, 'spawn_requested', { eventId: e.id, realm: e.realm, type: b.type, count: b.count, loot, reason, x: p.x, y: p.y });   // security review M4: written before any value exists
      const r = gateway.gmEvents.spawn(e, { type: b.type, count: b.count, name: b.name || '', x: p.x, y: p.y, loot, gm: acct(req), ...(b.hue ? { hue: b.hue } : {}) });
      if (!r.ok) throw await refuse(req, 'spawn', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id, type: b.type, count: b.count });
      await done(req, 'spawn', Object.assign({ eventId: e.id, realm: e.realm, group: r.v.id, type: b.type, asked: b.count, spawned: r.v.members.length, name: r.v.name || null, loot, x: r.v.x, y: r.v.y }, b.hue ? { hue: b.hue } : {}, loot ? { reason } : {}));
      return { group: r.v.id, spawned: r.v.members.length, nids: r.v.members.map(c => c.nid) };
    });
  app.post<{ Body: { eventId: string; group: string } }>('/api/gm/events/despawn', { preHandler: pre('event'), schema: { body: DESPAWN_SCHEMA } }, async req => {
    const e = await eventOf(req, 'despawn', req.body.eventId), r = gateway.gmEvents.despawn(e, req.body.group);
    if (!r.ok) throw await refuse(req, 'despawn', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id, group: req.body.group });
    await done(req, 'despawn', { eventId: e.id, group: req.body.group, removed: r.v });
    return { removed: r.v };
  });

  app.post<{ Body: { eventId: string; herald?: string; name?: string; line: string; every?: number; x?: number; y?: number } }>('/api/gm/events/herald', { preHandler: pre('event'), schema: { body: HERALD_SCHEMA } }, async req => {
    const b = req.body, e = await eventOf(req, 'herald', b.eventId), p = b.herald ? { x: 0, y: 0 } : await pointOf(req, 'herald', e.realm, b);
    const r = gateway.gmEvents.herald(e, { herald: b.herald, name: b.name, line: b.line, every: b.every, x: p.x, y: p.y });
    if (!r.ok) throw await refuse(req, 'herald', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id });
    await done(req, 'herald', { eventId: e.id, herald: r.v.id, line: r.v.line, every: r.v.every });
    return { herald: r.v.id, nid: r.v.f.nid };
  });
  app.post<{ Body: { eventId: string; herald: string } }>('/api/gm/events/herald/remove', { preHandler: pre('event'), schema: { body: HERALD_GONE_SCHEMA } }, async req => {
    const e = await eventOf(req, 'herald_remove', req.body.eventId), r = gateway.gmEvents.heraldGone(e, req.body.herald);
    if (!r.ok) throw await refuse(req, 'herald_remove', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id });
    await done(req, 'herald_remove', { eventId: e.id, herald: req.body.herald });
    return { removed: true };
  });

  app.post<{ Body: { eventId: string; kind: string; x?: number; y?: number } }>('/api/gm/events/decor', { preHandler: pre('event'), schema: { body: DECOR_SCHEMA } }, async req => {
    const b = req.body, e = await eventOf(req, 'decor', b.eventId), p = await pointOf(req, 'decor', e.realm, b);
    const r = gateway.gmEvents.decorAdd(e, b.kind, p.x, p.y);
    if (!r.ok) throw await refuse(req, 'decor', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id, kind: b.kind });
    await done(req, 'decor', { eventId: e.id, decor: r.v.id, kind: r.v.kind, x: r.v.x, y: r.v.y });
    return { decor: r.v.id };
  });
  app.post<{ Body: { eventId: string; decor: string } }>('/api/gm/events/decor/remove', { preHandler: pre('event'), schema: { body: DECOR_GONE_SCHEMA } }, async req => {
    const e = await eventOf(req, 'decor_remove', req.body.eventId), r = gateway.gmEvents.decorGone(e, req.body.decor);
    if (!r.ok) throw await refuse(req, 'decor_remove', statusOf(r.code || ''), r.code || 'refused', r.why, { eventId: e.id });
    await done(req, 'decor_remove', { eventId: e.id, decor: req.body.decor });
    return { removed: true };
  });

  /* unseen: the GM's own character, in any realm (no event needed) */
  app.post<{ Body: { on: boolean } }>('/api/gm/hide', { preHandler: pre('event'), schema: { body: HIDE_SCHEMA } }, async req => {
    const why = gateway.gmHide(acct(req), req.body.on);
    if (why) throw await refuse(req, 'hide', 409, 'refused', why, { on: req.body.on });
    await done(req, 'hide', { on: req.body.on, characterId: gateway.gmSelf(acct(req))?.characterId ?? null });
    return { unseen: req.body.on };
  });

  /* an event chest: admin, fresh sign-in, a reason, a request id applied once */
  const inflight = new Set<string>();
  const made = new Map<string, { tx: string; fp: string; chest: string }>();
  app.post<{ Body: ChestCmd }>('/api/gm/events/chest', { preHandler: [...pre('compensate'), fresh], schema: { body: CHEST_SCHEMA } }, async req => {
    const b = Object.assign({}, req.body, { requestId: req.body.requestId.toLowerCase() }), key = b.requestId, fp = chestFingerprint(b), reason = cleanReason(b.reason);
    const replay = async (tx: string, chest: string | null) => { await done(req, 'chest_replayed', { eventId: b.eventId, requestId: key, tx }); return { done: true, replayed: true, tx, chest }; };
    const mem = made.get(key);
    if (mem) { if (mem.fp !== fp) throw await refuse(req, 'chest', 409, 'request_id_used', 'That request id was used for another command.', { requestId: key }); return replay(mem.tx, mem.chest); }
    if (inflight.has(key)) throw await refuse(req, 'chest', 409, 'in_progress', 'That command is still being applied.', { requestId: key });
    inflight.add(key);
    try {
      const prev = (await db.query(`select tx_id, detail->>'cmd' as fp, detail->>'remains' as chest from game.econ_journal where request_id = $1 and op like 'gm.%' limit 1`, [gmKey(key)])).rows[0];
      if (prev) { if (prev.fp !== fp) throw await refuse(req, 'chest', 409, 'request_id_used', 'That request id was used for another command.', { requestId: key }); return replay(prev.tx_id, prev.chest); }
      if (reason.length < 8) throw await refuse(req, 'chest', 400, 'bad_request', 'Give the reason in a sentence.', { requestId: key });
      const e = await eventOf(req, 'chest', b.eventId), p = await pointOf(req, 'chest', e.realm, b);
      await done(req, 'chest_requested', { eventId: e.id, requestId: key, reason, items: b.items, name: b.name ? cleanLine(b.name, GM_EVENT.nameMax) : null, x: p.x, y: p.y });
      const r = gateway.gmChest(e, b, p.x, p.y, { accountId: acct(req), role: role(req) }, gmKey(key), fp, reason);
      if (!r.ok) throw await refuse(req, 'chest', statusOf(r.code), r.code, r.why, { eventId: e.id, requestId: key });
      made.set(key, { tx: r.tx, fp, chest: r.chest }); while (made.size > 10_000) made.delete(made.keys().next().value!);
      await done(req, 'chest', { eventId: e.id, requestId: key, tx: r.tx, chest: r.chest, gold: r.gold });
      req.log.warn({ gm: acct(req), event: e.id, tx: r.tx, gold: r.gold }, 'game master event chest');
      return { done: true, tx: r.tx, chest: r.chest };
    } finally { inflight.delete(key); }
  });
}
