/* Every new character starts in Abeerdoom (owner, 2026-12-17): the server ignores any town a client sends, or none at all.
   The other test files run with START_TOWN=chosen so their fixtures can start at the Quay; this one runs the real rule. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, type TestServer } from './helpers';
import { loadConfig } from '../../server/src/config';

let srv: TestServer;
before(async () => { srv = await startServer({ START_TOWN: 'abeerdoom' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);

test('a town sent by the client is ignored: the character starts in Abeerdoom, bound to its shrine', async () => {
  const { c } = await signUp(srv);
  for (const town of ['quay', 'moonglen', 'nowhere']) {
    const r = await c.post(R, creation(uniq('Tess'), { town }));
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.character.startingTown, 'abeerdoom', town); assert.equal(r.json.character.boundShrine, 'abeerdoom', town);
  }
});

test('no town at all is fine too (new clients send none to pick)', async () => {
  const { c } = await signUp(srv);
  const p: any = creation(uniq('Wren')); delete p.town;
  const r = await c.post(R, p);
  assert.equal(r.status, 201, r.text); assert.equal(r.json.character.startingTown, 'abeerdoom');
});

test('existing characters keep their town', async () => {
  const { c } = await signUp(srv);
  const r = await c.post(R, creation(uniq('Mara'))); assert.equal(r.status, 201, r.text);
  await srv.db.query(`update game.characters set starting_town = 'vespar', bound_shrine = 'vespar' where id = $1`, [r.json.character.id]);
  const again = await c.get('/api/characters/' + r.json.character.id);
  assert.equal(again.json.character.startingTown, 'vespar');
});

test('the config refuses START_TOWN=chosen outside the test suites', async () => {
  const base = { PUBLIC_URL: 'http://localhost:1', DATABASE_URL: 'postgres://x/y', SUPABASE_AUTH_URL: 'http://a', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
  assert.equal(loadConfig(base as any).startTown, 'abeerdoom');
  assert.throws(() => loadConfig({ ...base, PUBLIC_URL: 'https://realm.example', NODE_ENV: 'production', START_TOWN: 'chosen' } as any), /START_TOWN/);
  assert.throws(() => loadConfig({ ...base, START_TOWN: 'quay' } as any), /START_TOWN/);
  assert.equal(loadConfig({ ...base, NODE_ENV: 'test', START_TOWN: 'chosen' } as any).startTown, null);
});
