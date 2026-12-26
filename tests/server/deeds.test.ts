/* Deeds on the real server (docs/design/DEEDS.md): a guest's deeds and the title it wears are saved with its progress, come back at the
   next login and on the roster, and are still there after the guest's character is read by a fresh server. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import adapter = require('../../shared/game-rules-adapter');
import { publicCharacter, CHAR_COLUMNS } from '../../server/src/characters/service';
import { startServer, Client, WsClient, creation, answered, sleep, type TestServer } from './helpers';

const RT = '/api/realms/anniabreen/characters', ENV = { GUEST_PLAY: 'true', BETA_CODE: 'open' }; let open: TestServer | null = null;
after(async () => { await open?.close(); });
async function enter(s: TestServer, c: Client, id: string) { const { w } = await WsClient.open(s, c); assert.ok(w); w!.send('hello', { characterId: id }); const hi = await w!.wait(m => m.type === 'welcome', 8000); return { w: w!, ch: hi.p.character }; }
async function until(what: string, f: () => Promise<boolean>, ms = 20_000) { const end = Date.now() + ms; while (!await f()) { if (Date.now() > end) assert.fail('timed out: ' + what); await sleep(200); } }

test('a guest\'s deeds and title are kept', async () => {
  let s = open = await startServer(ENV, { keep: true }); const c = new Client(s.base); assert.equal((await c.post('/api/auth/guest', { accept: true })).status, 200);
  const made = await c.post(RT, creation('Gst' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text); const id = made.json.character.id, craft = made.json.character.title;
  assert.deepEqual(made.json.character.deeds, { m: {}, d: {} });
  let { w, ch } = await enter(s, c, id); assert.deepEqual(ch.deeds, { m: {}, d: {} });
  assert.equal(await answered(w, 'deed' as any, { op: 'wear', title: 'liar' }).then(r => /not earned/.test(String(r))), true);
  const W = s.app.world as any, a = W.actors.get(id); W.deeds.note(a, { type: 'slain', mon: 'false_king', undead: true });
  await w.wait(m => m.type === 'combat' && m.p.k === 'deeds' && (m.p.got || []).includes('liar'), 5000);
  w.send('deed', { op: 'wear', title: 'liar' }); await w.wait(m => m.type === 'combat' && m.p.k === 'deeds' && m.p.st.w === 'liar', 5000);
  const row = async () => (await s.db.query('select deeds, quests from game.characters where id = $1', [id])).rows[0];
  /* written together with the items */
  W.inventoryChanged(a, true); await until('saved with the items', async () => (await row()).deeds.w === 'liar'); const r = await row(); assert.equal(r.deeds.m['b:false_king'], 1); assert.ok(r.deeds.d.liar > 1);
  /* and with the plain progress, when the character leaves */
  W.deeds.note(a, { type: 'harvest', skill: 'mining', mat: null, qty: 7, x: 0, y: 0 }); assert.ok(a.dirty); await (s.app.gateway as any).persist([a]); assert.equal((await row()).deeds.m.ore, 7); assert.deepEqual((await row()).quests, r.quests);
  w.close(); await s.close();
  s = open = await startServer(ENV, { dbUrl: s.dbUrl });
  const rules = adapter.load();
  const pc = publicCharacter((await s.db.query(`select ${CHAR_COLUMNS} from game.characters where id = $1`, [id])).rows[0], rules);
  assert.equal(pc.title, 'Crowncracker, ' + craft); assert.equal(pc.deeds.m.ore, 7);
  await assert.rejects(s.db.query(`update game.characters set deeds = '[]' where id = $1`, [id]), /characters_deeds_object/);
});
