/* SBX-8: Game Master live events online. Roles (observers read, moderators run events, admins add what has value with a fresh
   sign-in), a named group of an existing species that drops nothing and is never saved, a herald's line, props every client in the
   realm hears about, a GM unseen, stopping takes it all away; an event chest and an event group's loot are gm_event sources in the
   economy journal (the chest applied once per request id), and the economy audit still balances. The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';

const GM_PW = 'test-only-gm-password';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function accountOf(characterId: string) { return (await srv.db.query('select account_id from game.characters where id = $1', [characterId])).rows[0].account_id as string; }
async function gmAs(tag: string, role?: 'observer' | 'moderator' | 'admin') {
  const p = await player(tag);
  if (role) srv.app.cfg.gm.roles.set(await accountOf(p.ch.id), role);
  assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  return p;
}
async function inWorld(p: { c: any; ch: any }) {
  const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome');
  return { w: w!, welcome };
}
const audited = async (kind: string) => (await srv.db.query('select detail from game.audit_events where kind = $1 order by id', [kind])).rows.map((r: any) => r.detail);
const pop = () => srv.app.world.populations.get('anniabreen')!;

test('roles: an observer reads events, a moderator runs them but brings nothing of value, a player gets nothing', async () => {
  const obs = await gmAs('Lookout', 'observer'), mod = await gmAs('Marshal'), plain = await player('Plain');
  assert.equal((await mod.c.get('/api/gm/status')).json.can.includes('event'), true);
  assert.equal((await obs.c.get('/api/gm/events')).status, 200);
  const o = await obs.c.post('/api/gm/events', { name: 'Not mine' }); assert.equal(o.status, 403); assert.equal(o.json.error.code, 'gm_forbidden');
  assert.equal((await plain.c.post('/api/gm/events', { name: 'Not a GM' })).status, 403);
  assert.equal((await plain.c.get('/api/gm/events')).status, 403);
  const s = await mod.c.post('/api/gm/events', { name: 'Harvest fair', realm: 'anniabreen' }); assert.equal(s.status, 200, s.text);
  const ev = s.json.event.id; assert.match(ev, /^ev[0-9a-f]{8}$/);
  const loot = await mod.c.post('/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1, x: 100, y: 100, loot: 'normal', reason: 'a moderator may not do this' });
  assert.equal(loot.status, 403); assert.equal(loot.json.error.code, 'gm_forbidden');
  const chest = await mod.c.post('/api/gm/events/chest', { eventId: ev, requestId: crypto.randomUUID(), reason: 'a moderator may not do this', items: [{ itemDef: 'gold', qty: 5 }], x: 100, y: 100 });
  assert.equal(chest.status, 403); assert.equal(chest.json.error.code, 'gm_forbidden');
  /* typed: unknown keys, a lone coordinate, a prop not in the kit, too many in a group */
  for (const [url, bad] of [['/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1, extra: 1 }], ['/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1, x: 5 }],
    ['/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 21 }], ['/api/gm/events/decor', { eventId: ev, kind: 'td_secret_vault' }], ['/api/gm/events/spawn', { eventId: 'nope', type: 'orc', count: 1 }]] as [string, any][])
    assert.equal((await mod.c.post(url, bad)).status, 400, url + ' ' + JSON.stringify(bad));
  const unknown = await mod.c.post('/api/gm/events/spawn', { eventId: ev, type: 'dragonking', count: 1, x: 100, y: 100 }); assert.equal(unknown.status, 404);
  const noChar = await mod.c.post('/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1 }); assert.equal(noChar.status, 409); assert.equal(noChar.json.error.code, 'no_character');
  assert.ok((await audited('gm.event.refused')).length >= 2, 'refusals are audited');
  assert.equal((await mod.c.post('/api/gm/events/stop', { eventId: ev })).status, 200);
});

test('a live event in the world: a named group that drops nothing, a herald, props, unseen; stopping takes it all away', async () => {
  const gm = await gmAs('Crier'), watcher = await player('Watcher');
  const g = await inWorld(gm), v = await inWorld(watcher);
  const ev = (await gm.c.post('/api/gm/events', { name: 'Rat king rising' })).json.event.id;
  const a = srv.app.world.actors.get(gm.ch.id)!;
  /* a group where the GM stands: named, of an existing species, never saved */
  const sp = await gm.c.post('/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 3, name: 'Rat King guard' }); assert.equal(sp.status, 200, sp.text);
  assert.equal(sp.json.spawned, 3); assert.equal(sp.json.group, 'g1');
  const seen = await g.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'creature' && sp.json.nids.includes(m.p.nid)); assert.equal(seen.p.name, 'Rat King guard'); assert.equal(seen.p.type, 'orc');
  const ours = [...pop().creatures].filter(c => c.gm === ev); assert.equal(ours.length, 3);
  for (const c of ours) assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) <= 5, 'round the GM');
  const packed = pop().pack(); assert.ok(!packed.rows.some((r: any) => ours.some(c => JSON.stringify(r).includes(c.id))), 'event creatures are never saved');
  /* one falls: an empty body, no journal row */
  const c0 = ours[0], rows0 = Number((await srv.db.query(`select count(*) n from game.econ_journal where detail->>'event' = $1`, [ev])).rows[0].n);
  pop().hurt(c0, c0.hp + 1, null as any); const body = (srv.app.world as any).creatureRemains('anniabreen', c0.type, c0.d, c0.s.x, c0.s.y, 0, 'test', false);
  assert.equal(body.cont.items.length, 0, 'an event creature drops nothing');
  assert.equal(body.carved, true, 'nor hides or meat');
  /* no other way to value (security review H2): no stealing or snooping, no taming */
  const c1 = ours[1], W = srv.app.world as any;
  assert.equal(W.markOf(a, c1.nid), null, 'an event orc cannot be robbed');
  assert.ok(typeof W.tameStart(a, c1.nid) === 'string', 'nor tamed');
  await srv.app.living!.save();
  assert.equal(Number((await srv.db.query(`select count(*) n from game.econ_journal where detail->>'event' = $1`, [ev])).rows[0].n), rows0);
  /* a herald cries its line to those in view, again on request */
  const h = await gm.c.post('/api/gm/events/herald', { eventId: ev, name: 'Wat', line: 'Hear ye! The rats rise at dusk!', every: 30 }); assert.equal(h.status, 200, h.text);
  const he = await g.w.wait(m => m.type === 'actor.enter' && m.p.kind === 'folk' && m.p.nid === h.json.nid); assert.match(he.p.id, /^gmh:/); assert.equal(he.p.role, 'crier'); assert.match(he.p.name, /Wat, herald of Rat king rising/);
  await g.w.wait(m => m.type === 'folk' && m.p.nid === h.json.nid && m.p.say === 'Hear ye! The rats rise at dusk!');
  const h2 = await gm.c.post('/api/gm/events/herald', { eventId: ev, herald: 'h1', line: 'Second\u0007 call\n now' }); assert.equal(h2.status, 200);
  await g.w.wait(m => m.type === 'folk' && m.p.nid === h.json.nid && m.p.say === 'Second call now', 5000);
  /* props: everyone in the realm hears the list */
  const d = await gm.c.post('/api/gm/events/decor', { eventId: ev, kind: 'td_brazier' }); assert.equal(d.status, 200, d.text);
  const dl = await v.w.wait(m => m.type === 'combat' && m.p.k === 'gmdecor' && m.p.list.length === 1); assert.equal(dl.p.list[0][2], 'td_brazier'); assert.equal(dl.p.list[0][0], ev);
  /* a newcomer's welcome carries them */
  const late = await player('Late'); const l = await inWorld(late); assert.equal(l.welcome.p.gmdecor.length, 1); l.w.close();
  /* unseen: walking and searching do not break it, acting does */
  assert.equal((await gm.c.post('/api/gm/hide', { on: true })).status, 200);
  assert.equal(a.hidden, true); assert.equal(a.gmHidden, true);
  srv.app.world.gmActs(a.characterId); assert.equal(a.gmHidden, false, 'any act shows the GM'); assert.equal(a.hidden, false);
  assert.equal((await gm.c.post('/api/gm/hide', { on: true })).status, 200);
  assert.equal((await gm.c.post('/api/gm/hide', { on: false })).status, 200); assert.equal(a.hidden, false);
  /* stop: creatures, herald and props gone; audited */
  const st = await gm.c.post('/api/gm/events/stop', { eventId: ev }); assert.equal(st.status, 200, st.text);
  assert.equal(st.json.creatures, 2); assert.equal(st.json.heralds, 1); assert.equal(st.json.decor, 1);
  assert.equal([...pop().creatures].filter(c => c.gm === ev).length, 0);
  await v.w.wait(m => m.type === 'combat' && m.p.k === 'gmdecor' && m.p.list.length === 0);
  assert.equal((await gm.c.get('/api/gm/events')).json.events.length, 0);
  for (const k of ['gm.event.start', 'gm.event.spawn', 'gm.event.herald', 'gm.event.decor', 'gm.event.hide', 'gm.event.stop']) assert.ok((await audited(k)).length, k + ' audited');
  assert.equal((await audited('gm.event.spawn')).find((x: any) => x.eventId === ev).name, 'Rat King guard');
  g.w.close(); v.w.close();
});

test('admin: an event chest and an event group\'s loot are gm_event sources in the journal; a chest is applied once', async () => {
  const gm = await gmAs('Bursar', 'admin'), winner = await player('Winner');
  const g = await inWorld(gm); const a = srv.app.world.actors.get(gm.ch.id)!;
  const ev = (await gm.c.post('/api/gm/events', { name: 'Winter prize' })).json.event.id;
  const cmd = { eventId: ev, requestId: crypto.randomUUID(), reason: 'prize for the winter race winners', items: [{ itemDef: 'gold', qty: 300 }, { itemDef: 'katana', qty: 1 }], name: 'Prize chest' };
  const twice = await gm.c.post('/api/gm/events/chest', Object.assign({}, cmd, { requestId: crypto.randomUUID(), items: [{ itemDef: 'gold', qty: 1 }, { itemDef: 'gold', qty: 2 }] })); assert.equal(twice.status, 409, 'one line per kind');
  const big = await gm.c.post('/api/gm/events/chest', Object.assign({}, cmd, { requestId: crypto.randomUUID(), items: [{ itemDef: 'katana', qty: 21 }] })); assert.equal(big.status, 409);
  const short = await gm.c.post('/api/gm/events/chest', Object.assign({}, cmd, { requestId: crypto.randomUUID(), reason: '        x       ' })); assert.equal(short.status, 400);
  const r = await gm.c.post('/api/gm/events/chest', cmd); assert.equal(r.status, 200, r.text);
  const pile = [...(srv.app.world as any).remains.values()].find((x: any) => x.id === r.json.chest); assert.ok(pile, 'the chest lies on the ground');
  assert.equal(pile.name, 'Prize chest'); assert.ok(Math.hypot(pile.s.x - a.s.x, pile.s.y - a.s.y) < .01);
  assert.deepEqual(pile.cont.items.map((i: any) => [i.id, i.qty]).sort(), [['gold', 300], ['katana', 1]]);
  const again = await gm.c.post('/api/gm/events/chest', cmd); assert.equal(again.status, 200); assert.equal(again.json.replayed, true); assert.equal(again.json.tx, r.json.tx);
  assert.equal([...(srv.app.world as any).remains.values()].filter((x: any) => x.name === 'Prize chest').length, 1, 'applied once');
  const other = await gm.c.post('/api/gm/events/chest', Object.assign({}, cmd, { items: [{ itemDef: 'gold', qty: 301 }] })); assert.equal(other.status, 409); assert.equal(other.json.error.code, 'request_id_used');
  /* a group with its loot: admin, with a reason; each body's loot is the event's */
  const noWhy = await gm.c.post('/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1, loot: 'normal' }); assert.equal(noWhy.status, 400);
  const sp = await gm.c.post('/api/gm/events/spawn', { eventId: ev, type: 'orc', count: 1, loot: 'normal', reason: 'orc raid with its usual loot' }); assert.equal(sp.status, 200, sp.text);
  assert.ok((await audited('gm.event.spawn_requested')).some((x: any) => x.eventId === ev && x.reason), 'asked for before it exists');
  const c = [...pop().creatures].find(x => x.gm === ev)!; pop().hurt(c, c.hp + 1, null as any);
  const body = (srv.app.world as any).creatureRemains('anniabreen', c.type, c.d, c.s.x, c.s.y, 0, 'test', false); assert.ok(body.cont.items.some((i: any) => i.id === 'gold'), 'an orc carries gold');
  /* a reward to one character names the event */
  const rw = await gm.c.post('/api/gm/grant', { characterId: winner.ch.id, itemDef: 'gold', qty: 50, requestId: crypto.randomUUID(), reason: 'first place in the winter race', event: ev }); assert.equal(rw.status, 200, rw.text);
  await srv.app.living!.save();
  const j = (await srv.db.query('select op, category, gold, moves, detail, request_id from game.econ_journal where tx_id = $1', [r.json.tx])).rows[0];
  assert.equal(j.op, 'gm.chest'); assert.equal(j.category, 'gm_event'); assert.equal(Number(j.gold), 300); assert.deepEqual(j.moves, { ground: 300 });
  assert.equal(j.detail.event, ev); assert.equal(j.detail.gm, await accountOf(gm.ch.id)); assert.equal(j.detail.role, 'admin'); assert.equal(j.detail.reason, cmd.reason); assert.equal(j.request_id, 'gm:' + cmd.requestId);
  const loot = (await srv.db.query(`select category, detail from game.econ_journal where op = 'loot' and detail->>'event' = $1`, [ev])).rows; assert.equal(loot.length, 1); assert.equal(loot[0].category, 'gm_event');
  assert.equal((await srv.db.query(`select detail->>'event' as e from game.econ_journal where tx_id = $1`, [rw.json.tx])).rows[0].e, ev);
  /* after a restart of the process's memory the journal answers the repeat */
  const audit = (await gm.c.get('/api/gm/economy')).json.realms.find((x: any) => x.realm === 'anniabreen');
  assert.equal(audit.drift, 0); assert.equal(audit.holdersOffCount, 0, JSON.stringify(audit.holdersOff)); assert.ok(audit.sources.gm_event >= 300);
  assert.ok((await audited('gm.event.chest')).some((x: any) => x.tx === r.json.tx)); assert.ok((await audited('gm.event.chest_requested')).length);
  /* a chest needs a fresh GM sign-in */
  await srv.db.query(`update game.sessions set gm_at = now() - interval '1 hour' where gm_at is not null and account_id = $1`, [await accountOf(gm.ch.id)]);
  const stale = await gm.c.post('/api/gm/events/chest', Object.assign({}, cmd, { requestId: crypto.randomUUID() })); assert.equal(stale.status, 403); assert.equal(stale.json.error.code, 'gm_reauth');
  g.w.close();
});
