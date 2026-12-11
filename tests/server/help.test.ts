/* MP-08d: the help menu over the real gateway and the GM help queue over HTTP: a page carries its snapshot (place, who is
   near, only the lines that player was shown), one page at a time, the rate limit, cancel, claim / close with a reply told to
   the player, roles, the GM's goto and unstick, the self-help journey to a town and its limit, audit rows, retention and the
   account's export. The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';
import { HELP } from '../../server/src/world/help';

const GM_PW = 'test-only-gm-password';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }
async function accountOf(characterId: string) { return (await srv.db.query('select account_id from game.characters where id = $1', [characterId])).rows[0].account_id as string; }
async function gmAs(tag: string, role?: 'observer' | 'moderator' | 'admin') {
  const p = await player(tag);
  if (role) srv.app.cfg.gm.roles.set(await accountOf(p.ch.id), role);
  assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  return p;
}
const place = (id: string, x: number, y: number) => { const a = srv.app.world.actors.get(id)!; a.s.x = x; a.s.y = y; };
const helpOf = (W: WsClient, id: string) => W.wait(m => m.type === 'combat' && (m.p.k === 'help' || (m.p.k === 'refused' && m.p.what === 'help')) && m.id === id);

test('a page: snapshot of the moment, one at a time, only lines the player was shown; the queue, claim and close with a reply', async () => {
  const a = await player('Pager'), b = await player('Rude'), c = await player('Far'), d = await player('Hush');
  const A = await join(a), B = await join(b), C = await join(c), D = await join(d);
  place(a.ch.id, 100, 100); place(b.ch.id, 102, 100); place(c.ch.id, 300, 300); place(d.ch.id, 101, 101);
  D.send('ignore', { op: 'add', id: a.ch.id }); await D.wait(m => m.type === 'combat' && m.p.k === 'ignore');
  B.send('say', { t: 'go away noob' }); await A.wait(m => m.type === 'say' && m.p.t === 'go away noob');
  C.send('say', { t: 'far away words' }); await C.wait(m => m.type === 'say' && m.p.t === 'far away words');
  await sleep(100);
  for (const [p, why] of [[{ op: 'page', cat: 'harass', text: 'hi' }, 'too short'], [{ op: 'page', cat: 'harass', text: 'this one is rude', about: a.ch.id }, 'yourself'],
    [{ op: 'page', cat: 'harass', text: 'this one is rude', about: crypto.randomUUID() }, 'not here'], [{ op: 'cancel' }, 'nothing to cancel']] as const) {
    const r = A.send('help', p); assert.equal((await helpOf(A, r)).p.k, 'refused', why);
  }
  const bad = A.send('help', { op: 'page', cat: 'nope', text: 'x'.repeat(20) }); assert.equal((await A.wait(m => m.type === 'error' && m.id === bad)).p.code, 'bad_payload');
  const r1 = A.send('help', { op: 'page', cat: 'harass', text: 'He keeps\u0000 insulting   me', about: b.ch.id });
  const got = await helpOf(A, r1); assert.equal(got.p.ph, 'page'); assert.equal(got.p.page.cat, 'harass'); assert.equal(got.p.page.status, 'open'); assert.equal(got.p.page.about, b.ch.name);
  const r2 = A.send('help', { op: 'page', cat: 'bug', text: 'another thing entirely' }); assert.match((await helpOf(A, r2)).p.reason, /already have a page/);
  const st = A.send('help', { op: 'status' }); assert.equal((await helpOf(A, st)).p.page.id, got.p.page.id);
  /* a second page from another character is the same: one per character; B has none */
  const sb = B.send('help', { op: 'status' }); assert.equal((await helpOf(B, sb)).p.page, null);

  const obs = await gmAs('Seer', 'observer'), mod = await gmAs('Helper');
  assert.equal((await a.c.get('/api/gm/pages')).status, 403, 'not for players');
  const q = (await obs.c.get('/api/gm/pages')).json; assert.equal(q.counts.open >= 1, true);
  const pg = q.pages.find((x: any) => x.id === got.p.page.id); assert.ok(pg);
  assert.equal(pg.text, 'He keeps insulting me', 'control characters out, spaces collapsed');
  assert.deepEqual(pg.about, { id: b.ch.id, name: b.ch.name }); assert.equal(pg.characterName, a.ch.name); assert.ok(Math.abs(pg.at.x - 100) < 1);
  assert.ok(pg.heard.some((l: any) => l.t === 'go away noob' && l.id === b.ch.id), 'what the pager was shown');
  assert.equal(pg.heard.some((l: any) => l.t === 'far away words'), false, 'never what the pager could not hear');
  assert.ok(pg.near.some((n: any) => n.id === b.ch.id) && !pg.near.some((n: any) => n.id === c.ch.id), 'who stood near');
  /* the ignorer's page does not carry the ignored speaker's lines */
  A.send('say', { t: 'please stop' }); await B.wait(m => m.type === 'say' && m.p.t === 'please stop'); await sleep(100);
  const rd = D.send('help', { op: 'page', cat: 'harass', text: 'someone was rude to me here' }); const dp = (await helpOf(D, rd)).p.page;
  assert.equal((await obs.c.get(`/api/gm/pages/${dp.id}`)).json.page.heard.some((l: any) => l.t === 'please stop'), false);

  const cl = await obs.c.post(`/api/gm/pages/${pg.id}/claim`); assert.equal(cl.status, 403, 'an observer reads only');
  assert.equal((await mod.c.post(`/api/gm/pages/${pg.id}/close`, { note: 'talked to them' })).status, 200, 'an open page may be closed at once');
  const told = await A.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'closed'); assert.equal(told.p.reply, undefined);
  assert.equal((await mod.c.post(`/api/gm/pages/${pg.id}/close`, { note: 'again' })).status, 409);

  const r3 = A.send('help', { op: 'page', cat: 'bug', text: 'the door will not open' }); assert.match((await helpOf(A, r3)).p.reason, /a moment ago/, 'one page every 2 minutes');
  const before = HELP.pageGapMs; HELP.pageGapMs = 0;
  try {
    const r4 = A.send('help', { op: 'page', cat: 'bug', text: 'the door will not open' }); const p4 = (await helpOf(A, r4)).p.page;
    const mod2 = await gmAs('Other');
    assert.equal((await mod.c.post(`/api/gm/pages/${p4.id}/claim`)).status, 200);
    assert.equal((await A.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'claimed')).p.page.status, 'claimed');
    assert.equal((await mod2.c.post(`/api/gm/pages/${p4.id}/claim`)).status, 409, 'another GM holds it');
    assert.equal((await mod2.c.post(`/api/gm/pages/${p4.id}/close`, { note: 'mine now' })).status, 409);
    assert.equal((await mod.c.post(`/api/gm/pages/${p4.id}/close`, { note: 'x' })).status, 400, 'a note in a few words');
    assert.equal((await mod.c.post(`/api/gm/pages/${p4.id}/close`, { note: 'Fixed the door', reply: 'The door is fixed. Thank you!' })).status, 200);
    const t2 = await A.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'closed' && m.p.reply); assert.equal(t2.p.reply, 'The door is fixed. Thank you!');
    const r5 = A.send('help', { op: 'page', cat: 'other', text: 'one more question' }); assert.equal((await helpOf(A, r5)).p.ph, 'page');
    const r6 = A.send('help', { op: 'cancel' }); const c6 = await helpOf(A, r6); assert.equal(c6.p.page, null);
    assert.equal((await mod.c.get(`/api/gm/pages?status=cancelled&character=${a.ch.id}`)).json.pages.length, 1);
    assert.equal((await mod.c.get(`/api/gm/pages?status=all&about=${b.ch.id}`)).json.pages.length, 1, 'reports about one character');
  } finally { HELP.pageGapMs = before; }
  const kinds = (await srv.db.query(`select kind from game.audit_events where kind like 'gm.page%'`)).rows.map((r: any) => r.kind);
  for (const k of ['gm.pages_read', 'gm.page_read', 'gm.page_claim', 'gm.page_close']) assert.ok(kinds.includes(k), k);
  assert.ok((await srv.db.query(`select 1 from game.audit_events where kind = 'gm.forbidden'`)).rowCount, 'the observer refused is audited');
  for (const x of [A, B, C, D]) x.close();
});

test('the GM goes to a page and sends a stuck player to a town', async () => {
  const a = await player('Lost'), gm = await gmAs('Guide');
  const A = await join(a);
  assert.ok(srv.app.world.actors.get(a.ch.id)!.ch, 'the server runs characters');
  place(a.ch.id, 200, 200);
  const r = A.send('help', { op: 'page', cat: 'stuck', text: '' }); const p = (await helpOf(A, r)).p.page; assert.equal(p.cat, 'stuck');
  assert.equal((await srv.db.query('select context from game.help_pages where id = $1', [p.id])).rows[0].context.heard, undefined, 'heard lines go with reports only');
  assert.equal((await gm.c.post(`/api/gm/pages/${p.id}/goto`)).json.error.code, 'claim_first');
  assert.equal((await gm.c.post(`/api/gm/pages/${p.id}/unstick`)).json.error.code, 'claim_first');
  assert.equal((await gm.c.post(`/api/gm/pages/${p.id}/claim`)).status, 200);
  assert.equal((await gm.c.post(`/api/gm/pages/${p.id}/goto`)).json.error.code, 'not_in_world', 'the GM has no character in the world yet');
  const G = await join(gm);
  assert.equal((await gm.c.post(`/api/gm/pages/${p.id}/goto`)).status, 200);
  const g = srv.app.world.actors.get(gm.ch.id)!; assert.ok(Math.hypot(g.s.x - 200, g.s.y - 200) < 13, 'beside the page');
  const u = await gm.c.post(`/api/gm/pages/${p.id}/unstick`); assert.equal(u.status, 200); assert.ok(u.json.town);
  assert.equal((await A.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'sent')).p.msg.includes(u.json.town), true);
  const me = srv.app.world.actors.get(a.ch.id)!; assert.ok(Math.hypot(me.s.x - 200, me.s.y - 200) > 20, 'moved');
  const kinds = (await srv.db.query(`select kind from game.audit_events where kind in ('gm.page_goto', 'gm.page_unstick')`)).rows.map((x: any) => x.kind);
  assert.deepEqual(kinds.sort(), ['gm.page_goto', 'gm.page_unstick']);
  /* a GM's own page is answered by another GM: never claimed, gone to, sent to town or closed by its own account */
  const gr = G.send('help', { op: 'page', cat: 'other', text: 'a page of my own here' }); const gp = (await helpOf(G, gr)).p.page;
  for (const [what, body] of [['claim', undefined], ['goto', undefined], ['unstick', undefined], ['close', { note: 'closing my own' }]] as const)
    assert.equal((await gm.c.post(`/api/gm/pages/${gp.id}/${what}`, body)).json.error.code, 'own_page', what);
  A.close(); G.close();
});

test('the self-help journey: stand still out of combat, once every few hours per account; moving gives it up', async () => {
  const a = await player('Stuck'), b = await player('Fidget');
  const A = await join(a), B = await join(b);
  const wait = HELP.stuckWaitS; HELP.stuckWaitS = 2;
  try {
    place(b.ch.id, 210, 210);
    const rb = B.send('help', { op: 'stuck' }); assert.equal((await helpOf(B, rb)).p.ph, 'stuck');
    place(b.ch.id, 214, 210);
    assert.match((await B.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'stopped')).p.msg, /moved/);
    const sb = B.send('help', { op: 'stop' }); assert.equal((await helpOf(B, sb)).p.k, 'refused', 'nothing to stop');

    const me = srv.app.world.actors.get(a.ch.id)!;
    place(a.ch.id, 220, 220); me.lastCombat = srv.app.world.now;
    const r0 = A.send('help', { op: 'stuck' }); assert.match((await helpOf(A, r0)).p.reason, /fought too recently/);
    me.lastCombat = -99;
    const r1 = A.send('help', { op: 'stuck' }); const s1 = await helpOf(A, r1); assert.equal(s1.p.ph, 'stuck'); assert.equal(s1.p.left, 2);
    const r2 = A.send('help', { op: 'stuck' }); assert.match((await helpOf(A, r2)).p.reason, /already waiting/);
    const sent = await A.wait(m => m.type === 'combat' && m.p.k === 'help' && m.p.ph === 'sent', 6000); assert.ok(sent.p.msg);
    assert.ok(Math.hypot(me.s.x - 220, me.s.y - 220) > 20, 'helped to a town');
    await sleep(200);
    const row = (await srv.db.query(`select self_help, status, note from game.help_pages where character_id = $1`, [a.ch.id])).rows[0];
    assert.equal(row.self_help, true); assert.equal(row.status, 'closed'); assert.match(row.note, /^Self-help: sent to /);
    const r3 = A.send('help', { op: 'stuck' }); assert.match((await helpOf(A, r3)).p.reason, /once every/, 'the limit is the account\'s');
    /* self-help journeys stay out of the queue and the page count */
    const r4 = A.send('help', { op: 'page', cat: 'other', text: 'can I page after a journey' }); assert.equal((await helpOf(A, r4)).p.ph, 'page');
  } finally { HELP.stuckWaitS = wait; }
  A.close(); B.close();
});

test('retention and the account: heard lines erased after 30 days, rows after 180; export lists the account\'s pages', async () => {
  const a = await player('Keep');
  const A = await join(a);
  const r = A.send('help', { op: 'page', cat: 'other', text: 'please keep this one' }); const p = (await helpOf(A, r)).p.page;
  await srv.db.query(`update game.help_pages set context = jsonb_set(context, '{heard}', '[{"t":"x"}]'), status = 'closed', closed_at = now() - interval '31 days' where id = $1`, [p.id]);
  await srv.app.gateway['pages']!.purge();
  const left = (await srv.db.query('select context from game.help_pages where id = $1', [p.id])).rows[0]; assert.equal(left.context.heard, undefined, 'heard lines gone');
  await srv.db.query(`update game.help_pages set closed_at = now() - interval '181 days' where id = $1`, [p.id]);
  await srv.app.gateway['pages']!.purge();
  assert.equal((await srv.db.query('select 1 from game.help_pages where id = $1', [p.id])).rowCount, 0, 'row gone');
  HELP.pageGapMs = 0;
  try { const r2 = A.send('help', { op: 'page', cat: 'bug', text: 'export this one please' }); await helpOf(A, r2); } finally { HELP.pageGapMs = 120_000; }
  const open = (await srv.db.query(`select id from game.help_pages where character_id = $1 and status = 'open'`, [a.ch.id])).rows[0].id;
  await srv.db.query(`update game.help_pages set created_at = now() - interval '15 days' where id = $1`, [open]); await srv.app.gateway['pages']!.purge();
  assert.equal((await srv.db.query('select status from game.help_pages where id = $1', [open])).rows[0].status, 'cancelled', 'an unanswered page expires after 14 days');
  const ex = (await a.c.get('/api/account/export')).json; assert.equal(ex.helpPages.length, 1); assert.equal(ex.helpPages[0].text, 'export this one please');
  assert.equal('note' in ex.helpPages[0] || 'context' in ex.helpPages[0], false, 'never the GM note or the heard lines');
  A.close();
});
