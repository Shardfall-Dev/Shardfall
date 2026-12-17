/* PL-04: the load runner plays a hosted realm only when it is the staging realm, named, and never production
   (tests/server/load/hosted-guard.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { refuseHosted, productionHosts, STAGING_HOSTS } from '../load/hosted-guard';

const ok = { LOAD_TARGET: 'staging', DATABASE_URL: 'postgres://x', SESSION_ENCRYPTION_KEY: 'k' } as NodeJS.ProcessEnv;
const prod = productionHosts();

test('the staging realm on the list is played', () => {
  assert.ok(STAGING_HOSTS.includes('anniabreen-test.fly.dev'));
  assert.equal(refuseHosted('https://anniabreen-test.fly.dev', ok), null);
  assert.equal(refuseHosted('https://anniabreen-test.fly.dev/', ok), null);
});

test('production is refused by name, whatever the other settings say', () => {
  assert.ok(prod.size >= 1, 'the production Fly app is read from server/deploy/fly.production.toml');
  for (const h of prod) assert.match(String(refuseHosted('https://' + h, { ...ok, LOAD_STAGING_HOSTS: h })), /production host/);
  for (const u of ['https://play.anniabreen.com', 'https://www.example.org', 'https://anniabreen-prod.fly.dev', 'https://live.example.org'])
    assert.match(String(refuseHosted(u, { ...ok, LOAD_STAGING_HOSTS: new URL(u).hostname })), /production host/, u);
  assert.match(String(refuseHosted('https://anniabreen-test.fly.dev', { ...ok, LOAD_ENVIRONMENT: 'production' })), /production environment/);
});

test('anything else is refused: no LOAD_TARGET, plain http, unknown hosts, missing secrets', () => {
  assert.match(String(refuseHosted('https://anniabreen-test.fly.dev', { ...ok, LOAD_TARGET: undefined })), /LOAD_TARGET=staging/);
  assert.match(String(refuseHosted('https://anniabreen-test.fly.dev', { ...ok, LOAD_TARGET: 'production' })), /LOAD_TARGET=staging/);
  assert.match(String(refuseHosted('http://anniabreen-test.fly.dev', ok)), /https/);
  assert.match(String(refuseHosted('https://someone-else.fly.dev', ok)), /not a staging realm/);
  assert.equal(refuseHosted('https://staging.example.org', { ...ok, LOAD_STAGING_HOSTS: 'staging.example.org' }), null, 'a staging host may be added by name');
  assert.match(String(refuseHosted('https://anniabreen-test.fly.dev', { ...ok, SESSION_ENCRYPTION_KEY: '' })), /SESSION_ENCRYPTION_KEY/);
  assert.match(String(refuseHosted('not a url', ok)), /not a URL/);
});
