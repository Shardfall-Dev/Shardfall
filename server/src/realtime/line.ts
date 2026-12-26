/* The waiting line's routes (waitline.ts, docs/server/WAITING_LINE.md). join takes a session like any other change; poll and leave carry
   the ticket join gave, so a question reads no database. A ticket opens nothing by itself: the socket still needs the account's
   session, and the place is the account's. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import { checkMutationOrigin, fail, type makeGuards } from '../auth/guard';
import type { Gateway } from './gateway';

const ticket = { body: { type: 'object', required: ['ticket'], additionalProperties: false, properties: { ticket: { type: 'string', minLength: 1, maxLength: 64 } } } };
const quiet = { logLevel: 'warn' as const };   // a line of thousands asks some 60 times a second: no log rows for that

export function registerLineRoutes(app: FastifyInstance, cfg: Config, guards: ReturnType<typeof makeGuards>, gateway: Gateway) {
  app.post('/api/line/join', { ...quiet, preHandler: guards.requireSession({ guest: true }) }, async req => gateway.lineJoin(req.sess!, req.ip));
  app.post('/api/line/poll', { ...quiet, schema: ticket }, async (req: FastifyRequest) => {
    checkMutationOrigin(cfg, req);
    const t = gateway.lineAsk((req.body as { ticket: string }).ticket, req.ip); if (!t) throw fail(404, 'no_place', 'That place in the line is gone.');
    return t;
  });
  app.post('/api/line/leave', { ...quiet, schema: ticket }, async (req: FastifyRequest) => { checkMutationOrigin(cfg, req); gateway.line.leave((req.body as { ticket: string }).ticket); return { ok: true }; });
}
