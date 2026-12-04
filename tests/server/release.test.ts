/* MP-01-02: a client built from other rules, or one that says nothing, is refused at hello and never reaches a gameplay command. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, currentRelease, type TestServer } from './helpers';
import P = require('../../shared/protocol');

let srv: TestServer;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player() { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq('Rel')))).json.character; return { ...u, ch }; }

test('the welcome carries the release the server runs', async () => {
  const p = await player(); const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id });
  const wel = await w!.wait(m => m.type === 'welcome'); const cur = currentRelease();
  assert.equal(wel.p.release.rules, cur.rules); assert.equal(wel.p.release.protocol, P.PROTOCOL_VERSION); assert.equal(wel.p.release.build, cur.build); assert.ok(wel.p.release.world);
  w!.close();
});

for (const [name, release] of [['other rules', { rules: 'f'.repeat(64), build: '0.1' }], ['no release at all (an old page)', undefined]] as const) {
  test(`a forged older client with ${name} is refused before any mutation`, async () => {
    const p = await player(); const { w } = await WsClient.open(srv, p.c);
    const raw = JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'h1', p: release ? { characterId: p.ch.id, release } : { characterId: p.ch.id } });
    w!.send('', {}, raw);
    const err = await w!.wait(m => m.type === 'error'); assert.equal(err.p.code, 'release_mismatch'); assert.match(err.p.message, /out of date/i);
    assert.equal((await w!.waitClose()).code, P.CLOSE.PROTOCOL);
    assert.equal(w!.msgs.some(m => m.type === 'welcome'), false, 'never joined');
    // a command sent right behind the hello on the same socket changes nothing: no actor ever existed
    assert.equal(srv.app.world.actors.has(p.ch.id), false, 'no world actor');
    assert.ok(srv.app.gateway.counters.releaseRefused >= 1);
  });
}

test('a gameplay command before hello is refused, and a refused hello does not leave the socket open for commands', async () => {
  const p = await player(); const { w } = await WsClient.open(srv, p.c);
  w!.send('war', { on: true }); assert.equal((await w!.wait(m => m.type === 'error')).p.code, 'hello_first');
  w!.send('hello', { characterId: p.ch.id, release: { rules: '0'.repeat(64) } }); await w!.wait(m => m.type === 'error' && m.p.code === 'release_mismatch'); await w!.waitClose();
  w!.close();
});

test('a different build id with the same rules still joins (the build id is only for people)', async () => {
  const p = await player(); const { w } = await WsClient.open(srv, p.c);
  w!.send('hello', { characterId: p.ch.id, release: { rules: currentRelease().rules, build: '0.0.1' } }); await w!.wait(m => m.type === 'welcome'); w!.close();
});
