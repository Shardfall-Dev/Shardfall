/* The caravel's second mast blocks the deck, offline and online (shared/ships.js deckOk); the sloop has one mast */
import test from 'node:test';
import assert from 'node:assert/strict';
import SHX = require('../../../shared/ships');

test('a body cannot stand at the caravel foremast, and can beside it; the sloop has no foremast', () => {
  const c = { kind: 'caravel', x: 100, y: 100, f: 1 }, sl = { kind: 'sloop', x: 100, y: 100, f: 1 };
  assert.ok(SHX.parts('caravel').fore); assert.equal(SHX.parts('sloop').fore, null);
  assert.equal(SHX.deckOk(c, ...SHX.toWorld(c, 2.2, 0) as [number, number]), false);
  assert.equal(SHX.deckOk(c, ...SHX.toWorld(c, 2.0, 1.2) as [number, number]), true);
  assert.equal(SHX.deckOk(c, ...SHX.toWorld(c, 0, 0) as [number, number]), false, 'the main mast still blocks');
  assert.equal(SHX.deckOk(sl, ...SHX.toWorld(sl, -1.5, 0) as [number, number]), true);
});
