/* Closed beta settings (server/src/auth/beta.ts): off without them, closed when only the limit is there, never a value in an error. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { betaConfig, normalizeCode } from '../../../server/src/auth/beta';

test('off without settings; the limit defaults to 50; capitals, spaces and dashes do not matter', () => {
  assert.equal(betaConfig({}), null);
  assert.equal(betaConfig({ BETA_CODE: ' ', BETA_MAX_ACCOUNTS: '' }), null);
  assert.deepEqual(betaConfig({ BETA_CODE: 'test-code 7k2' }), { code: 'TESTCODE7K2', max: 50 });
  assert.deepEqual(betaConfig({ BETA_CODE: 'TESTCODE7K2', BETA_MAX_ACCOUNTS: '0' }), { code: 'TESTCODE7K2', max: 0 });
  assert.equal(normalizeCode('  tEst-code_7k2 '), 'TESTCODE7K2');
});
test('the word "open" asks for no code and keeps the limit', () => {
  assert.deepEqual(betaConfig({ BETA_CODE: ' Open ', BETA_MAX_ACCOUNTS: '200' }), { code: null, max: 200, noCode: true });
  assert.deepEqual(betaConfig({ BETA_CODE: 'open' }), { code: null, max: 50, noCode: true });
});
test('the limit without a code closes sign-up instead of opening it', () => { assert.deepEqual(betaConfig({ BETA_MAX_ACCOUNTS: '30' }), { code: null, max: 30 }); });
test('a weak code or a bad limit stops the start, and the error does not repeat the code', () => {
  for (const c of ['short1', 'onlyletters', '1234567890']) assert.throws(() => betaConfig({ BETA_CODE: c }), (e: Error) => /BETA_CODE/.test(e.message) && !e.message.includes(c));
  for (const m of ['-1', '1.5', 'many']) assert.throws(() => betaConfig({ BETA_CODE: 'TESTCODE7K2', BETA_MAX_ACCOUNTS: m }), /BETA_MAX_ACCOUNTS/);
});
