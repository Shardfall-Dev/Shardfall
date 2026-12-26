/* /api/realms, /api/characters — the online roster. Creation takes only the creation choices; the server answers with the
   authoritative character (stats, skills, starter equipment with server item ids). */
import { rateKey } from '../ops/addr';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { makeGuards } from '../auth/guard';
import { fail } from '../auth/guard';
import type { Characters } from './service';
import type { RulesApi } from '../../../shared/game-rules-adapter';
import P = require('../../../shared/protocol');

const REALM = { type: 'string', pattern: '^[a-z0-9-]{2,32}$' } as const;
const UUID = { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' } as const;
// the creation payload: exactly the choices a player makes in the creator. Unknown fields (gold, items, skill values…) are refused.
const LOOK = { type: 'object', additionalProperties: false, required: ['body', 'skinTone', 'hairStyle', 'hairColor', 'facialHairStyle', 'facialHairColor', 'clothingColor', 'cloak'],
  properties: Object.fromEntries(['body', 'skinTone', 'hairStyle', 'hairColor', 'facialHairStyle', 'facialHairColor', 'clothingColor', 'cloak'].map(k => [k, { type: 'string', maxLength: 24 }])) } as const;
const CREATE = { type: 'object', additionalProperties: false, required: ['name', 'look', 'str', 'dex', 'int', 'skills'], properties: {
  name: { type: 'string', maxLength: 64 }, look: LOOK, str: { type: 'integer' }, dex: { type: 'integer' }, int: { type: 'integer' },
  skills: { type: 'array', maxItems: 8, items: { type: 'array', minItems: 2, maxItems: 2, items: [{ type: ['string', 'null'], maxLength: 40 }, { type: 'integer' }] } },
  town: { type: 'string', maxLength: 24 } } } as const;

/* per address (PL-05-02): the limit runs before the session is checked, so a key taken from the cookie let a client send a new
   made-up cookie with each request, get a fresh budget each time and make the server look every one up in the database */
const perAddress = rateKey;   // IPv6 by its /64 (anticheat audit 2026-12-18, O-04)

export function registerCharacterRoutes(app: FastifyInstance, chars: Characters, rules: RulesApi, guards: ReturnType<typeof makeGuards>, onCharacterGone: (id: string) => void,
  deleteRefusal: (id: string) => string | null = () => null, onCreated: (accountId: string) => void = () => {}) {
  app.get('/api/creation-options', async () => rules.creationOptions());

  app.get('/api/realms', { preHandler: guards.requireSession({ guest: true }) }, async req => ({ realms: await chars.realms(req.sess!.account_id) }));

  app.get<{ Params: { realmId: string } }>('/api/realms/:realmId/characters', { preHandler: guards.requireSession({ guest: true }), schema: { params: { type: 'object', properties: { realmId: REALM } } } },
    async (req) => chars.roster(req.sess!.account_id, req.params.realmId));

  app.post<{ Params: { realmId: string }; Body: unknown }>('/api/realms/:realmId/characters', { preHandler: guards.requireSession({ guest: true }), config: { rateLimit: { max: 60, timeWindow: '1 minute', keyGenerator: perAddress } },
    schema: { params: { type: 'object', properties: { realmId: REALM } }, body: CREATE, headers: { type: 'object', properties: { 'idempotency-key': UUID } } } },
    async (req, reply) => {
      const key = req.headers['idempotency-key']; const creationKey = typeof key === 'string' && P.isUuid(key) ? key : null;
      const r = await chars.create(req.sess!.account_id, req.params.realmId, req.body, creationKey);
      if (!r.replayed) onCreated(req.sess!.account_id);
      reply.code(r.replayed ? 200 : 201);
      return { character: r.character, replayed: r.replayed, notes: (r as any).notes || [] };
    });

  app.get<{ Params: { id: string } }>('/api/characters/:id', { preHandler: guards.requireSession({ guest: true }), schema: { params: { type: 'object', properties: { id: UUID } } } },
    async (req) => {
      const c = await chars.snapshot(req.sess!.account_id, req.params.id); if (!c) throw fail(404, 'not_found', 'Character not found.');
      return { character: c };
    });

  app.post<{ Params: { id: string }; Body: { confirmName: string } }>('/api/characters/:id/delete', { preHandler: guards.requireSession({ guest: true }), schema: { params: { type: 'object', properties: { id: UUID } }, body: { type: 'object', additionalProperties: false, required: ['confirmName'], properties: { confirmName: { type: 'string', maxLength: 64 } } } } },
    async (req) => {
      /* PL-05-02: not while the character is in the world (playing or lingering after a logout, D-05) or still being saved */
      const why = deleteRefusal(req.params.id);
      if (why === 'in_world') throw fail(409, 'in_world', 'This character is still in the world. Leave the world (and wait until it has left) before deleting it.');
      if (why) throw fail(409, 'saving', 'This character is still being saved. Try again in a moment.');
      const r = await chars.remove(req.sess!.account_id, req.params.id, req.body.confirmName); onCharacterGone(req.params.id); return r;
    });

  app.post<{ Params: { id: string } }>('/api/characters/:id/restore', { preHandler: guards.requireSession({ guest: true }), schema: { params: { type: 'object', properties: { id: UUID } } } },
    async (req) => chars.restore(req.sess!.account_id, req.params.id));
}
