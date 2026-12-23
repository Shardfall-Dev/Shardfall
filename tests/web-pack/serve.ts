/* Serves a build the way the realm server does (server/src/webgame.ts), without a database: tests/web-pack/run.py.
   usage: node --import tsx tests/web-pack/serve.ts <root> <build> <port>   (the single file, without the pack, on port + 1) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { registerGame } from '../../server/src/webgame';
const [root, build, port] = process.argv.slice(2);
(async () => {
  const app = Fastify(), pack = await registerGame(app, root, build, false); if (!pack) throw new Error('web/ holds no pack of ' + build + ': run node tools/web/pack.js');
  await app.listen({ port: Number(port), host: '127.0.0.1' });
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-single-')); for (const f of [build, 'assets']) fs.symlinkSync(path.join(root, f), path.join(bare, f));   // the same build where no web/ lies beside it
  const one = Fastify(); if (await registerGame(one, bare, build, false)) throw new Error('the single file was served packed'); await one.listen({ port: Number(port) + 1, host: '127.0.0.1' }); console.log('ready');
})().catch(e => { console.error(e); process.exit(1); });
