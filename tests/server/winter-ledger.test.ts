/* The Winter Ledger (game.js GQD WL1 .. WL6C, docs/lore/THE_WINTER_LEDGER.md) played online from the first word to the last by
   three characters at once, one for each ending. Everything goes over the WebSocket or the server's own commands: chapters taken and
   paid at the givers' counters, talks at the counters, and blades put to the creatures the dungeons themselves keep, where they stand
   (their life is lowered first, the way there is not walked). On the road the story meets what a real evening meets:
     · each chapter waits for the one before; two claims sent together pay once; a claim again pays nothing;
     · a line that drops in the middle of a chapter, and a character that leaves the world and comes back;
     · a server restarted in the middle of a chapter, and one killed (kill -9) just after a chapter was paid and an ending chosen;
     · the ending taken shuts the other two, before and after it is paid, and after a restart. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { ADMIN_DB, startServer, creation, WsClient, Client, answered, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const ENDINGS = { WL6K: 'Aldous Penwright', WL6T: 'Tollin', WL6C: 'Sister Ilse' } as Record<string, string>;
const SKILLS = ['swordsmanship', 'tactics', 'anatomy', 'healing', 'hiding', 'parrying', 'magicresist'];
let srv: TestServer, dbName = ''; const open: TestServer[] = [];
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
async function boot() { srv = await startServer({}, { dbUrl: srv?.dbUrl, keep: true }); open.push(srv); dbName = srv.dbUrl.replace(/^.*\//, ''); }
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function until(what: string, f: () => boolean, ms = 30_000, tick?: () => void) {
  const end = Date.now() + ms; while (!f()) { if (Date.now() > end) assert.fail('timed out: ' + what); tick?.(); await sleep(40); }
}
const taken = new Set<number>();   // creatures one of the three is already on

class Teller {
  w!: WsClient; id = ''; paid = 0; readonly uid = 'wl-' + crypto.randomUUID();
  constructor(readonly tag: string) {}
  get W(): any { return srv.app.world; } get SF(): any { return this.W.SF; } get a(): any { return this.W.actors.get(this.id); }
  async enter() {
    const s = await srv.app.sessions.create({ user: { id: this.uid }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
    const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
    if (!this.id) {
      const made = await c.post(RT, creation(uniq(this.tag))); assert.equal(made.status, 201, made.text); this.id = made.json.character.id;
      await srv.db.query('update game.characters set skills = skills || $2::jsonb where id = $1', [this.id, JSON.stringify(Object.fromEntries(SKILLS.map(k => [k, { v: 1000, lock: 'locked' }])))]);
    }
    const { w } = await WsClient.open(srv, c); assert.ok(w, 'upgrade'); this.w = w!; w!.send('hello', { characterId: this.id });
    const m = await w!.wait(x => x.type === 'welcome', 10_000); this.a.gh = { s: 0, end: 'veteran' }; return m.p.character.quests as Record<string, any>;
  }
  /* leaves the world altogether: its writes are done and nothing of it is left in memory */
  async leave() { this.w.close(); await until(this.tag + ' leaves', () => !this.a, 40_000); }
  /* the line drops without a goodbye and the same character comes straight back */
  async drop() { this.w.ws.terminate(); return this.enter(); }
  step(q: string, i: number): number { return this.a.ch.quests?.[q]?.p?.[i] ?? 0; }
  state(q: string) { return this.a.ch.quests?.[q]?.s; }
  count(def: string): number { return this.SF.count(this.a.ch.pack, def); }
  give(def: string, n = 1) { const r = this.SF.addItem(this.a.ch.pack, this.SF.newItem(def, n)); assert.ok(r.ok, def + ': ' + r.reason); this.W.inventoryChanged(this.a, true); }
  heal() { assert.ok(!this.a.ghost, this.tag + ' fell'); this.a.hp = this.SF.maxHp(this.a.ch); }
  at(x: number, y: number) { this.a.s.x = x; this.a.s.y = y; }
  beside(name: string) {
    const k: any = [...this.W.keepers.values()].find((o: any) => o.realmId === REALM && o.post.name.startsWith(name)); assert.ok(k, 'keeper ' + name);
    const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 4)!; this.at(p.x, p.y); this.heal(); return k;
  }
  quest(giver: string, quest: string, act: string) { const k = this.beside(giver); return answered(this.w, 'counter', { op: 'quest', at: k.nid, quest, act }); }
  async talk(name: string) { const k = this.beside(name); assert.equal(await answered(this.w, 'counter', { op: 'open', at: k.nid }), null, 'talk to ' + name); }
  async accept(q: string, giver: string) { assert.equal(await this.quest(giver, q, 'accept'), null, q + ' accept'); assert.equal(this.state(q), 'active'); assert.equal((await this.row())[q].s, 'active', q + ' is saved'); }
  async row() { return (await srv.db.query('select quests from game.characters where id = $1', [this.id])).rows[0].quests as Record<string, any>; }
  async gold() { return Number((await srv.db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = 'gold'`, [this.id])).rows[0].n); }
  /* paid once: two claims sent together, then one more */
  async claim(q: string, giver: string) {
    const def = this.W.quests.byId.get(q), g0 = this.count('gold'), it = def.reward.items[0], n0 = this.count(it.id), k = this.beside(giver), p = { op: 'quest', at: k.nid, quest: q, act: 'claim' };
    const both = await Promise.all([answered(this.w, 'counter', p), answered(this.w, 'counter', p)]);
    assert.equal(both.filter(r => r === null).length, 1, q + ': one claim is paid, ' + JSON.stringify(both));
    assert.match(String(await answered(this.w, 'counter', p)), /done and paid/);
    assert.equal(this.count('gold') - g0, def.reward.gold, q + ' pays its gold once'); assert.equal(this.count(it.id) - n0, it.qty, q + ' pays its goods once');
    assert.equal((await this.row())[q].s, 'done', q + ' is saved as done'); this.paid += def.reward.gold;
  }
  async refused(q: string, giver: string, why: RegExp) { assert.match(String(await this.quest(giver, q, 'accept')), why); assert.equal(this.state(q), undefined); }
  /* one of the kind the realm keeps in its dungeons, put down by this character's own blade where it stands */
  async kill(type: string, n = 1) {
    if (!this.a.ch.equip.weapon) this.give('sword');
    const pop = this.W.population(REALM), key = pop.data.spawners.filter((s: any) => s.type === type && String(s.region).startsWith('dungeon:') && s.max > 0); assert.ok(key.length, type + ' lives in a dungeon');
    for (let done = 0, tries = 0; done < n; tries++) {
      assert.ok(tries < n + 6, 'kills of ' + type); let c: any = null;
      await until('a ' + type + ' in its dungeon', () => !!(c = [...pop.byNid.values()].find((o: any) => o.type === type && !o.dead && !taken.has(o.nid) && key.some((s: any) => Math.hypot(s.x - o.s.x, s.y - o.s.y) < 40))), 20_000,
        () => { const s = key[tries % key.length]; const p = COL.nearestStand(T.world, s.x, s.y, 4); if (p) this.at(p.x, p.y); this.heal(); });
      taken.add(c.nid);
      await until('kill ' + type, () => c.dead, 60_000, () => {
        this.heal(); if (c.dead) return; c.ward = 0; if (c.hp > 1) c.hp = 1; const p = COL.nearestStand(T.world, c.s.x - .9, c.s.y, 1.2) || c.s; if (Math.hypot(c.s.x - this.a.s.x, c.s.y - this.a.s.y) > 1.2) this.at(p.x, p.y);
        if (this.a.armed !== c.nid) this.W.target(this.id, c.nid); });
      await sleep(100); if (this.w.msgs.some(m => m.type === 'combat' && m.p.k === 'death' && m.p.t === c.nid && m.p.by === this.a.nid)) done++;
    }
    this.W.setWar(this.id, false); this.beside('Sister Ilse');
  }
  async bind(q: string, i: number, n: number) {
    this.W.setWar(this.id, false); this.beside('Sister Ilse'); let sent = 0;
    await until(q + ' wounds', () => this.step(q, i) >= n, 90_000, () => {
      const b = this.a.ch.pack.items.find((o: any) => o.id === 'bandage'); if (!b) return this.give('bandage', 10);
      if (!this.W.uses.get(this.id)?.band && Date.now() > sent) { sent = Date.now() + 500; this.a.hp = this.SF.maxHp(this.a.ch) - 25; this.w.send('item', { op: 'use', item: b.sid }); } });
  }
}
const K = new Teller('Crown'), M = new Teller('Towns'), C = new Teller('Candle'), all = [K, M, C];

test('chapters one and two, a dropped line and a character that leaves in the middle of them', async () => {
  await boot();
  await Promise.all(all.map(async (p, i) => {
    assert.deepEqual(await p.enter(), {});
    await p.refused('WL2', 'Archivist Venn', /Finish The Winter Ledger: A Clerk’s Last Breath first/); await p.refused('WL6K', 'Aldous Penwright', /Finish/);
    await p.accept('WL1', 'Sister Ilse'); await p.talk('Aldous Penwright'); assert.match(String(await p.quest('Sister Ilse', 'WL1', 'claim')), /not finished/);
    if (i === 1) await p.kill('bellkeeper');
    else {
      await p.kill('sentinel'); assert.equal(p.step('WL1', 1), 1);
      const back = await p.drop(); assert.deepEqual(back.WL1.p.slice(0, 2), [1, 1], 'the welcome after a dropped line has the count');
      await p.kill('captain');
    }
    assert.equal(p.step('WL1', 1), 3); await p.claim('WL1', 'Sister Ilse');
    await p.accept('WL2', 'Archivist Venn');
    if (i === 0) await p.kill('false_king'); else await p.kill('mummy', 2);
    const n = p.step('WL2', 0); assert.equal(n, i === 0 ? 3 : 2);
    await p.leave(); const q = await p.enter(); assert.equal(q.WL1.s, 'done'); assert.equal(q.WL2.p[0], n, 'left and came back: the count is kept');
    if (i) await p.kill('mummy'); await p.talk('Astronomer Iska'); await p.claim('WL2', 'Archivist Venn');
  }));
});

test('chapters three to five, with the server restarted in the middle of the third', async () => {
  await Promise.all(all.map(async p => { await p.accept('WL3', 'Tollin'); await p.talk('Bess Kettleby'); if (p !== C) await p.kill('earth_elemental'); }));
  await srv.close(); taken.clear(); await boot();
  await Promise.all(all.map(async p => {
    const q = await p.enter(); assert.equal(q.WL2.s, 'done'); assert.deepEqual([q.WL3.s, q.WL3.p[0] || 0, q.WL3.p[1]], ['active', p === C ? 0 : 1, 1], 'the restart kept the chapter as it stood');
    assert.match(String(await p.quest('Archivist Venn', 'WL2', 'claim')), /done and paid/);
    if (p === C) await p.kill('hollow_mother'); else await p.kill('earth_elemental', 2);
    await p.claim('WL3', 'Tollin');
    await p.accept('WL4', 'Quill'); if (p === M) await p.kill('gilded_wyrm'); else await p.kill('giant_serpent', 3); await p.talk('Old Cray'); await p.claim('WL4', 'Quill');
    await p.accept('WL5', 'Old Rowan'); if (p === K) await p.kill('sorrow_lich'); else if (p === M) await p.kill('grave_knight'); else await p.kill('pale_wraith', 2);
    await p.talk('Maeve'); await p.claim('WL5', 'Old Rowan');
  }));
});

test('the choice: each of the three endings shuts the other two, survives a crash, is finished and paid once', async () => {
  const mine = new Map([[K, 'WL6K'], [M, 'WL6T'], [C, 'WL6C']]);
  const shut = async (p: Teller) => { for (const [q, giver] of Object.entries(ENDINGS)) if (q !== mine.get(p)) await p.refused(q, giver, /gave your word elsewhere/); };
  await Promise.all(all.map(async p => { const q = mine.get(p)!; await p.accept(q, ENDINGS[q]); await shut(p); }));
  /* kill -9 with nothing said goodbye to: what was answered 'saved' is there, the choice above all */
  const gold = await Promise.all(all.map(p => p.gold()));
  srv.app.world.stop(); srv.app.living!.stop(); (srv.app.gateway as any).onFenced(); taken.clear(); await boot();
  await Promise.all(all.map(async (p, i) => {
    const q = mine.get(p)!, had = await p.enter(); assert.equal(had.WL5.s, 'done'); assert.equal(had[q].s, 'active', 'the ending chosen is kept'); assert.equal(await p.gold(), gold[i], 'no purse lost or paid again');
    await shut(p); assert.match(String(await p.quest('Old Rowan', 'WL5', 'claim')), /done and paid/);
    if (p === K) { await p.talk('Chamberlain Aldric Vane'); await p.kill('tithe_high_priest'); await p.kill('tithe_acolyte'); }
    if (p === M) { await p.talk('Quill'); await p.talk('Maeve'); await p.kill('tithe_flayer'); await p.kill('tithe_priest'); await p.bind(q, 3, 3); }
    if (p === C) {
      p.W.setWar(p.id, false); p.beside('Sister Ilse'); p.a.lastCombat = -99;
      await until('hidden three times', () => p.step(q, 0) >= 3, 90_000, () => { p.heal(); if (p.a.hidden) p.a.hidden = false; p.W.hide(p.id, 'hide'); });
      await p.bind(q, 1, 4);
    }
    await p.claim(q, ENDINGS[q]); await shut(p);
  }));
  assert.deepEqual(all.map(p => p.paid), [280, 265, 240], 'what the whole story paid');
  await Promise.all(all.map(p => p.leave())); await srv.close(); taken.clear(); await boot();
  for (const p of all) {
    const q = await p.enter(), done = Object.keys(q).filter(k => /^WL/.test(k) && q[k].s === 'done').sort();
    assert.deepEqual(done, ['WL1', 'WL2', 'WL3', 'WL4', 'WL5', mine.get(p)!]); await shut(p);
    const j = (await srv.db.query(`select gold from game.econ_journal where actor = $1 and op = 'counter.quest' and gold > 0`, [p.id])).rows.map(r => Number(r.gold));
    assert.equal(j.length, 6, 'six purses in the journal'); assert.equal(j.reduce((a, b) => a + b, 0), p.paid);
  }
});
