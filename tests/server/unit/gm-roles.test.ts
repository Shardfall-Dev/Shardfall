/* MP-09-02: Game Master roles (server/src/gm/roles.ts) and the compensation rules (server/src/gm/commands.ts) on a rules
   character: a grant is whole or refused, a revoke takes exactly what it names, and the journal row names the GM and the reason. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import adapter = require('../../../shared/game-rules-adapter');
import { parseGmRoles, roleOf, can, permissionsOf } from '../../../server/src/gm/roles';
import { applyGrant, applyRevoke, journalOf, gmKey, fingerprint, normalise, GM_LIMITS, type GrantCmd, type RevokeCmd } from '../../../server/src/gm/commands';
import { loadConfig } from '../../../server/src/config';
import { hashGmPassword } from '../../../server/src/gm/password';

const R = adapter.load(); const SF = R.SF;
const A = crypto.randomUUID(), B = crypto.randomUUID(), C = crypto.randomUUID();
function hero() {
  const v = R.validateCreation({ name: 'Ilse', look: SF.CREATION.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  return ch;
}
const base = (o: Partial<GrantCmd>): GrantCmd => Object.assign({ op: 'grant' as const, characterId: A, requestId: crypto.randomUUID(), reason: 'lost to the crash on the 5th', itemDef: 'gold', qty: 100 }, o);

test('GM_ROLES parses account=role pairs and refuses anything malformed', () => {
  const m = parseGmRoles(` ${A}=admin, ${B.toUpperCase()}:observer `);
  assert.equal(m.get(A), 'admin'); assert.equal(m.get(B), 'observer');
  assert.equal(parseGmRoles('').size, 0); assert.equal(parseGmRoles(undefined).size, 0);
  assert.throws(() => parseGmRoles('not-a-uuid=admin'), /not an account UUID/);
  assert.throws(() => parseGmRoles(`${A}=god`), /unknown role/);
  assert.throws(() => parseGmRoles(`${A}`), /account-uuid=role/);
  assert.throws(() => parseGmRoles(`${A}=admin,${A}=observer`), /twice/);
});

test('roles: observer reads, moderator notices and kicks, admin compensates; listed accounts default to moderator', () => {
  const gm = { accounts: new Set([A, B, C]), roles: new Map([[A, 'admin' as const], [B, 'observer' as const]]) };
  assert.equal(roleOf(gm, A), 'admin'); assert.equal(roleOf(gm, B), 'observer'); assert.equal(roleOf(gm, C), 'moderator');
  assert.equal(roleOf(gm, crypto.randomUUID()), null, 'not listed: not a GM');
  assert.equal(roleOf({ accounts: null, roles: new Map() }, crypto.randomUUID()), 'moderator', 'development without lists: never admin');
  assert.ok(can('observer', 'read')); assert.ok(!can('observer', 'notice')); assert.ok(!can('observer', 'kick')); assert.ok(!can('observer', 'compensate'));
  assert.ok(can('moderator', 'kick')); assert.ok(!can('moderator', 'compensate'));
  assert.ok(can('admin', 'compensate')); assert.ok(!can(null, 'read'));
  assert.deepEqual(permissionsOf('admin').sort(), ['ban', 'compensate', 'event', 'help', 'kick', 'notice', 'read', 'sanction']);
  assert.ok(can('moderator', 'sanction')); assert.ok(!can('moderator', 'ban')); assert.ok(!can('observer', 'sanction'));   // PL-11-01
  assert.ok(can('moderator', 'event')); assert.ok(!can('observer', 'event'));   // SBX-8: live events
});

test('config: GM_ROLES accounts are allowed; production with only GM_ROLES starts; a bad role stops the server', async () => {
  const h = await hashGmPassword('test-gm-password-1', { logN: 14 });
  const env = { NODE_ENV: 'production', PUBLIC_URL: 'https://play.example.org', DATABASE_URL: 'postgres://x@db.example.org/x', SUPABASE_AUTH_URL: 'https://auth.example.org', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'), GM_PASSWORD_HASH: h };
  const cfg = loadConfig(Object.assign({}, env, { GM_ROLES: `${A}=admin` }) as any);
  assert.ok(cfg.gm.accounts!.has(A)); assert.equal(cfg.gm.roles.get(A), 'admin'); assert.equal(cfg.gm.adminFreshMs, 15 * 60_000);
  assert.throws(() => loadConfig(Object.assign({}, env, { GM_ROLES: `${A}=owner` }) as any), /unknown role/);
  assert.throws(() => loadConfig(env as any), /GM_ACCOUNT_IDS/);
});

test('grant: gold and stacks join the pack, pieces are made one by one, a pack that cannot carry it refuses whole', () => {
  const ch = hero(), g0 = SF.count(ch.pack, 'gold');
  const r = applyGrant(SF, ch, A, base({ qty: 250 })); assert.ok(r.ok);
  assert.equal(SF.count(ch.pack, 'gold'), g0 + 250);
  if (r.ok) { assert.equal(r.applied.gold, 250); assert.deepEqual(r.applied.items, [{ def: 'gold', qty: 250, to: A }]); }
  const n = ch.bank.items.length;
  const s = applyGrant(SF, ch, A, base({ itemDef: 'katana', qty: 2, container: 'bank' })); assert.ok(s.ok);
  assert.equal(ch.bank.items.length, n + 2); assert.ok(ch.bank.items.slice(-2).every((it: any) => it.id === 'katana' && it.qty === 1));
  const before = JSON.stringify(ch.pack.items);
  const heavy = applyGrant(SF, ch, A, base({ itemDef: 'ore', qty: GM_LIMITS.stackMax })); assert.equal(heavy.ok, false); if (!heavy.ok) assert.match(heavy.why, /bank/);
  assert.equal(JSON.stringify(ch.pack.items), before, 'nothing moved');
  assert.equal(applyGrant(SF, ch, A, base({ itemDef: 'constructor' })).ok, false, 'never an inherited name');
  assert.equal(applyGrant(SF, ch, A, base({ itemDef: 'katana', qty: GM_LIMITS.unitsMax + 1 })).ok, false);
  assert.equal(applyGrant(SF, ch, A, base({ qty: GM_LIMITS.goldMax + 1 })).ok, false);
  assert.equal(applyGrant(SF, ch, A, base({ qty: 1.5 })).ok, false);
});

test('revoke: part of a stack, a whole item, a worn piece; nothing it does not hold', () => {
  const ch = hero(); const gold = ch.pack.items.find((it: any) => it.id === 'gold'); assert.ok(gold, 'the starter purse');
  const g0 = gold.qty;
  const cmd = (o: Partial<RevokeCmd>): RevokeCmd => Object.assign({ op: 'revoke' as const, characterId: A, requestId: crypto.randomUUID(), reason: 'duplicated by the 5 Dec fault', itemId: gold.sid }, o);
  const r = applyRevoke(SF, ch, A, cmd({ qty: 3 })); assert.ok(r.ok); assert.equal(gold.qty, g0 - 3);
  if (r.ok) assert.equal(r.applied.gold, -3);
  assert.equal(applyRevoke(SF, ch, A, cmd({ qty: g0 })).ok, false, 'not more than there is');
  assert.equal(applyRevoke(SF, ch, A, cmd({ itemId: crypto.randomUUID() })).ok, false);
  const slot = Object.keys(ch.equip).find(s => ch.equip[s]); assert.ok(slot, 'something worn');
  const worn = ch.equip[slot!]; const w = applyRevoke(SF, ch, A, cmd({ itemId: worn.sid.toUpperCase(), qty: undefined }));
  assert.ok(w.ok); assert.equal(ch.equip[slot!], null); if (w.ok) { assert.equal(w.applied.look, true); assert.equal(w.applied.gold, 0); }
  const all = applyRevoke(SF, ch, A, cmd({ qty: undefined })); assert.ok(all.ok); assert.equal(SF.count(ch.pack, 'gold'), 0);
});

test('the journal row of a compensation: source or sink, the GM, the role, the reason and what it corrects', () => {
  const tx = crypto.randomUUID(), c = base({ qty: 40, reason: '  refund\nfor the  lost katana ', compensates: tx });
  const j = journalOf(c, { items: [{ def: 'gold', qty: 40, to: A }], gold: 40, look: false }, { accountId: B, role: 'admin' });
  assert.equal(j.op, 'gm.grant'); assert.equal(j.category, 'gm_grant'); assert.equal(j.gold, 40); assert.deepEqual(j.moves, { [A]: 40 });
  assert.equal(j.req, gmKey(c.requestId)); assert.match(j.req, /^gm:[0-9a-f-]{36}$/);
  assert.deepEqual(j.detail, { gm: B, role: 'admin', reason: 'refund for the lost katana', cmd: fingerprint(c), compensates: tx });
  assert.notEqual(fingerprint(c), fingerprint(Object.assign({}, c, { qty: 41 })), 'another quantity is another command');
  assert.equal(fingerprint(c), fingerprint(Object.assign({}, c, { reason: 'other words' })), 'the reason is not part of it');
  assert.equal(normalise(Object.assign({}, c, { characterId: A.toUpperCase() })).characterId, A);
  const k = journalOf({ op: 'revoke', characterId: A, requestId: crypto.randomUUID(), reason: 'a duplicate sword', itemId: crypto.randomUUID() }, { items: [], gold: 0, look: false }, { accountId: B, role: 'admin' });
  assert.equal(k.category, null, 'an item without gold moves no money');
});
