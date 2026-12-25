/* What beta players keep (docs/server/BETA_KEEPSAKE.md): the cape and title have no power and cannot change hands, and the code made
   from an e-mail address is the same on every realm. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import { emailKey, provenEmail } from '../../../server/src/accounts/beta-keepsake';
import { checkList, FORMAT } from '../../../server/src/ops/beta-list';

const rules = adapter.load() as any, SF = rules.SF as any;

test('the beta cape is a plain cape in its own colour, bound to its character', () => {
  const it = SF.BETA_KEEPSAKE.make(), d = SF.ITEMS[it.id], plain = SF.ITEMS.cape;
  assert.equal(it.id, 'beta_cape'); assert.equal(it.rhue, 'beta'); assert.equal(d.slot, plain.slot);
  assert.equal(d.trade, false); assert.ok(d.nosell); assert.equal(d.price, 0);
  for (const k of ['ar', 'wt', 'str', 'dex', 'int', 'dur']) assert.deepEqual(d[k], plain[k], k + ' is a plain cape\'s');
});
test('the title', () => {
  const skills = {}, plain = rules.title({ skills }), beta = rules.title({ skills, honour: 'beta' });
  assert.equal(beta, 'Beta Veteran, ' + plain); assert.equal(rules.title({ skills, honour: 'nothing' }), plain);
});
test('the code of an address: capitals and spaces do not matter, and it never changes between versions', async () => {
  assert.equal(await emailKey(' Some.One@Example.com '), await emailKey('some.one@example.com'));
  assert.notEqual(await emailKey('some.one@example.com'), await emailKey('someone@example.com'));
  assert.equal(await emailKey('some.one@example.com'), '49141d81632d3ec1e73e406dc9b31859b709e34b2b4787b24cedcda5a99fadfa');   // the list made in the beta must match at launch: never change this
});
test('only a confirmed address that is not our own test counts', () => {
  assert.equal(provenEmail({ id: 'x', email: 'a@b.c' } as any), null);
  assert.equal(provenEmail({ id: 'x', email: '', email_confirmed_at: '2026-01-01' } as any), null);
  assert.equal(provenEmail({ id: 'x', email: 'anniabreen+1@b.c', email_confirmed_at: '2026-01-01' } as any), null);
  assert.equal(provenEmail({ id: 'x', email: 'A@b.c', email_confirmed_at: '2026-01-01' } as any), 'a@b.c');
});
test('a damaged list is refused whole', () => {
  assert.throws(() => checkList({}), /not a beta list/);
  assert.throws(() => checkList({ format: FORMAT, keepers: [{ emailKey: 'abc', firstPlayed: '2026-01-01', names: [] }] }), /damaged/);
});
