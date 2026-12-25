/* UOR-9c: Greenhand guides over the real gateway and the GM routes: a Game Master appoints an account (refused for a Greenhand
   or the GM's own account), the guide's mark reaches the world at once, a Greenhand calls, every guide in the realm sees it, one
   takes it, steps once to the Greenhand's side (never while fresh from a fight) and back, finishes; leaving and revoking hand the
   call back. The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';
import { GUIDE, LINES } from '../../server/src/world/guides';

const GM_PW = 'test-only-gm-password';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function accountOf(characterId: string) { return (await srv.db.query('select account_id from game.characters where id = $1', [characterId])).rows[0].account_id as string; }
/* a new account is a Greenhand; veteran: true makes it one that has played before */
async function player(tag: string, veteran = false) {
  const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character;
  if (veteran) await srv.db.query(`update game.accounts set greenhand_end = 'veteran' where id = $1`, [await accountOf(ch.id)]);
  return Object.assign(u, { ch });
}
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }
async function gmAs(tag: string) { const p = await player(tag, true); assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200); return p; }
const place = (id: string, x: number, y: number) => { const a = srv.app.world.actors.get(id)!; a.s.x = x; a.s.y = y; };
const actor = (id: string) => srv.app.world.actors.get(id)!;
const guideOf = (W: WsClient, id: string) => W.wait(m => m.type === 'combat' && (m.p.k === 'guide' || (m.p.k === 'refused' && m.p.what === 'guide')) && m.id === id);
const told = (W: WsClient, re: RegExp) => W.wait(m => m.type === 'combat' && m.p.k === 'guide' && typeof m.p.msg === 'string' && re.test(m.p.msg));

test('appointing: GM only, never a Greenhand or the GM\'s own account; the mark reaches the world and the list', async () => {
  const gm = await gmAs('Warden'), g = await player('Sage', true), gh = await player('Sprout');
  const G = await join(g);
  assert.equal((await g.c.post('/api/gm/guides', { characterId: g.ch.id, on: true })).status, 403, 'a player cannot appoint');
  assert.equal((await gm.c.post('/api/gm/guides', { characterId: gh.ch.id, on: true })).json.error.code, 'greenhand');
  assert.equal((await gm.c.post('/api/gm/guides', { characterId: gm.ch.id, on: true })).json.error.code, 'own_account');
  assert.equal((await gm.c.post('/api/gm/guides', { characterId: crypto.randomUUID(), on: true })).status, 404);
  const r = await gm.c.post('/api/gm/guides', { characterId: g.ch.id, on: true }); assert.equal(r.status, 200); assert.equal(r.json.told, 1);
  assert.match((await G.wait(m => m.type === 'combat' && m.p.k === 'guide' && m.p.ph === 'appointed')).p.msg, /made you a guide/);
  assert.equal(actor(g.ch.id).guide, true);
  assert.equal((await gm.c.post('/api/gm/guides', { characterId: g.ch.id, on: true })).json.changed, false, 'twice changes nothing');
  const list = (await gm.c.get('/api/gm/guides')).json.guides; const row = list.find((x: any) => x.accountId === r.json.accountId);
  assert.ok(row && row.characters.some((x: any) => x.id === g.ch.id && x.name === g.ch.name));
  /* the mark comes back with the next hello (read from the account) */
  G.close(); await srv.app.gateway['removeEntry'](srv.app.gateway['presence'].get(g.ch.id)!);
  const G2 = await join(g); assert.equal(actor(g.ch.id).guide, true, 'read at the hello');
  const kinds = (await srv.db.query(`select kind from game.audit_events where kind like 'gm.guide%'`)).rows.map((x: any) => x.kind);
  assert.ok(kinds.includes('gm.guide_appoint') && kinds.includes('gm.guide_refused') && kinds.includes('gm.guides_read'));
  assert.equal((await gm.c.post('/api/gm/guides', { characterId: g.ch.id, on: false })).status, 200);
  await G2.wait(m => m.type === 'combat' && m.p.k === 'guide' && m.p.ph === 'revoked'); assert.equal(actor(g.ch.id).guide, false);
  G2.close();
});

test('a call: only Greenhands; guides see it, one takes it, steps once to the side and back, finishes', async () => {
  const gm = await gmAs('Keeper'), g = await player('Mentor', true), g2 = await player('Tutor', true), gh = await player('Newt'), vet = await player('Old', true);
  for (const x of [g, g2]) assert.equal((await gm.c.post('/api/gm/guides', { characterId: x.ch.id, on: true })).status, 200);
  const G = await join(g), G2 = await join(g2), H = await join(gh), V = await join(vet);
  place(g.ch.id, 200, 200); place(g2.ch.id, 205, 200); place(gh.ch.id, 260, 230);
  const v1 = V.send('guide', { op: 'call', text: 'help' }); assert.equal((await guideOf(V, v1)).p.reason, LINES.notGreenhand);
  const v2 = V.send('guide', { op: 'take', id: 1 }); assert.equal((await guideOf(V, v2)).p.reason, LINES.notGuide);
  const s0 = G.send('guide', { op: 'status' }); const st = (await guideOf(G, s0)).p; assert.equal(st.me, true); assert.deepEqual(st.calls, []);

  const c1 = H.send('guide', { op: 'call', text: 'Where\u0000 can I   train?' }); const mine = (await guideOf(H, c1)).p;
  assert.equal(mine.call.status, 'waiting'); assert.match(mine.msg, /^Your call is out\./); assert.doesNotMatch(mine.msg, /\d|guides? (is|are)/);   // no count for players (owner, 2026-12-25)
  const seen = await told(G2, /asks for a guide/); assert.equal(seen.p.calls[0].name, gh.ch.name); assert.equal(seen.p.calls[0].text, 'Where can I train?');
  const id = seen.p.calls[0].id;
  const c2 = H.send('guide', { op: 'call', text: 'again' }); assert.equal((await guideOf(H, c2)).p.reason, LINES.hasCall);

  const t1 = G.send('guide', { op: 'take', id }); const held = (await guideOf(G, t1)).p.held; assert.equal(held.name, gh.ch.name); assert.ok(held.at);
  assert.match((await told(H, /is on the way/)).p.call.guide, new RegExp(g.ch.name));
  const t2 = G2.send('guide', { op: 'take', id }); assert.equal((await guideOf(G2, t2)).p.reason, LINES.taken);

  actor(g.ch.id).lastCombat = srv.app.world.now;
  const s1 = G.send('guide', { op: 'goto' }); assert.equal((await guideOf(G, s1)).p.reason, LINES.fought);
  actor(g.ch.id).lastCombat = -99;
  const s2 = G.send('guide', { op: 'goto' }); const went = (await guideOf(G, s2)).p; assert.equal(went.held.went, true); assert.ok(went.back > 0);
  assert.ok(Math.hypot(actor(g.ch.id).s.x - 260, actor(g.ch.id).s.y - 230) < 13, 'beside the Greenhand');
  await told(H, /is beside you/);
  const s3 = G.send('guide', { op: 'goto' }); assert.equal((await guideOf(G, s3)).p.reason, LINES.wentAlready);
  const b1 = G.send('guide', { op: 'return' }); assert.equal((await guideOf(G, b1)).p.back, undefined);
  assert.ok(Math.hypot(actor(g.ch.id).s.x - 200, actor(g.ch.id).s.y - 200) < 13, 'back where it was');
  const b2 = G.send('guide', { op: 'return' }); assert.equal((await guideOf(G, b2)).p.reason, LINES.noReturn);
  const d1 = G.send('guide', { op: 'done' }); assert.equal((await guideOf(G, d1)).p.held, null);
  assert.equal((await told(H, /finished guiding you/)).p.call, null);
  /* the gateway writes each step's audit row without waiting for it (void guides.note): give the last one a moment to land */
  const acc = await accountOf(g.ch.id); let steps: string[] = [];
  for (let i = 0; i < 40; i++) { steps = (await srv.db.query(`select kind from game.audit_events where kind like 'guide.%' and account_id = $1`, [acc])).rows.map((x: any) => x.kind).sort(); if (steps.length >= 2) break; await new Promise(r => setTimeout(r, 50)); }
  assert.deepEqual(steps, ['guide.goto', 'guide.return'], 'the steps are kept for the Game Masters');
  for (const x of [G, G2, H, V]) x.close();
});

test('leaving and revoking hand the call back; a call expires; stepping never into a dungeon level', async () => {
  const gm = await gmAs('Steward'), g = await player('Lamp', true), g2 = await player('Torch', true), gh = await player('Fern');
  for (const x of [g, g2]) await gm.c.post('/api/gm/guides', { characterId: x.ch.id, on: true });
  const G = await join(g), G2 = await join(g2), H = await join(gh);
  place(gh.ch.id, 240, 240);
  const gap = GUIDE.callGapMs; GUIDE.callGapMs = 0;
  try {
    const c1 = H.send('guide', { op: 'call', text: '' }); const call = (await guideOf(H, c1)).p.call;
    const t1 = G.send('guide', { op: 'take', id: call.id }); await guideOf(G, t1);
    /* revoked while guiding: the call waits again */
    await gm.c.post('/api/gm/guides', { characterId: g.ch.id, on: false });
    assert.equal((await told(H, /called away/)).p.call.status, 'waiting');
    const t2 = G2.send('guide', { op: 'take', id: call.id }); assert.equal((await guideOf(G2, t2)).p.held.id, call.id);
    /* a Greenhand down a dungeon level is walked to, not stepped to */
    const pk = (srv.app.world as any).res?.pockets?.[0];
    if (pk) {
      place(gh.ch.id, pk[0] + pk[2] / 2, pk[1] + pk[2] / 2);
      const s = G2.send('guide', { op: 'goto' }); assert.equal((await guideOf(G2, s)).p.reason, LINES.ghPocket);
      place(gh.ch.id, 240, 240);
    }
    /* the guide leaves the world: the call waits again */
    G2.close(); await srv.app.gateway['removeEntry'](srv.app.gateway['presence'].get(g2.ch.id)!);
    assert.equal((await told(H, /left the world/)).p.call.status, 'waiting');
    /* expiry */
    const desk = srv.app.gateway.guideDesk; desk.calls.get(call.id)!.until = Date.now() - 1; srv.app.gateway['guideExpire']();
    assert.equal((await told(H, /could come in time/)).p.call, null);
    /* the Greenhand leaves: its call is gone */
    const c3 = H.send('guide', { op: 'call', text: 'one more' }); await guideOf(H, c3);
    H.close(); await srv.app.gateway['removeEntry'](srv.app.gateway['presence'].get(gh.ch.id)!);
    assert.equal(desk.callOf(gh.ch.id), null);
  } finally { GUIDE.callGapMs = gap; }
  G.close();
});
