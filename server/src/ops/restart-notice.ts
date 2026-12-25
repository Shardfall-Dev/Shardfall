/* The restart notice (docs/server/DEPLOYMENT.md "Warning players before a deploy"): the deploy tells everyone online that the
   server is about to restart. It can say two fixed sentences and nothing else: no text, name or command is taken from the caller.
     GET  /api/ops/restart-notice               how many players are connected (deploy.sh asks first whether this server can announce)
     POST /api/ops/restart-notice {minutes}     5 or 1: says it to everyone online and answers how many heard it
   Who may call it: only a process on the Machine itself (deploy.sh, through `fly ssh console`, which needs the Fly token). The
   connection must come from this computer (Fly's proxy never does; everyone else is told 404), and it must carry a key derived
   from SESSION_ENCRYPTION_KEY, which only the Machine holds. So there is no secret to set up, and the key never leaves the Machine. */
import crypto = require('node:crypto');
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import { fail } from '../auth/guard';
import { safeEqual } from '../auth/crypto';

export const NOTICE_PATH = '/api/ops/restart-notice';
export const restartKey = (sessionKey: Buffer) => crypto.createHmac('sha256', sessionKey).update('shardfall/restart-notice/v1').digest('hex');   // deploy.sh derives the same one on the Machine
export const restartText = (minutes: 5 | 1) => `The server restarts for an update in ${minutes === 1 ? '1 minute' : minutes + ' minutes'}.`;
export const isLocal = (address: string | undefined) => address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';

export function registerRestartNotice(app: FastifyInstance, cfg: Pick<Config, 'sessionKey'>, say: { realmNotice(text: string): number; online(): number }): void {
  const want = restartKey(cfg.sessionKey);
  const onRequest = async (req: any) => {
    if (!isLocal(req.socket.remoteAddress)) throw fail(404, 'not_found', 'Not found.');   // the socket's own peer, never a forwarded header
    if (!safeEqual(String(req.headers.authorization || ''), 'Bearer ' + want)) throw fail(401, 'unauthorized', 'The restart key is required.');
  };
  app.get(NOTICE_PATH, { onRequest }, async () => ({ online: say.online() }));
  app.post<{ Body: { minutes: 5 | 1 } }>(NOTICE_PATH, { onRequest,
    schema: { body: { type: 'object', additionalProperties: false, required: ['minutes'], properties: { minutes: { type: 'integer', enum: [5, 1] } } } } },
  async req => {
    const online = say.realmNotice(restartText(req.body.minutes));
    req.log.info({ minutes: req.body.minutes, online }, 'restart announced');
    return { online };
  });
}
