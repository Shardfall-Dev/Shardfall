/* QA programme (issue #434), journey: lawful and criminal characters online (docs/design/PVP_LAW.md, shared/law.js, server/src/world/law.ts,
   watch.ts). One chain of real commands (World.target, setWar, report, resurrect, openRemains, item take, renounceGreenhand, input and
   World.step ticks) checked at every step: Greenhand cannot PvP, war mode, a blue may fight back lawfully, grey for 2 minutes, looting a fresh
   body, murder and the ghost's report, five counts make a red, the penalty on being restored, counts decay, the town watch, and the victim
   walking and fighting again after being restored. Nothing else is touched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import LAWC = require('../../../shared/law');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0, uid = 0;
function person(strong = false) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  return { w, out };
}
/* open ground, not protected (a death there leaves a body) */
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && COL.canStand(T.world, x + 3, y) && !pop.prot(x, y) && !pop.prot(x + 3, y)) return { x, y };
  throw new Error('no spot');
}
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number, ch = person(), extra: any = {}) {
  const id = extra.id || cid();
  const a = w.add(Object.assign({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }, extra)).actor;
  a.viewing = true; return a;
}
const law = (out: [Actor, string, any][], a: Actor, ph?: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && (!ph || m[2].ph === ph)).map(m => m[2]);
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
function until(w: World, cond: () => boolean, max = 4000) { for (let i = 0; i < max && !cond(); i++) w.step(); return cond(); }
const goldOf = (c: any) => SF.count(c.pack, 'gold') + SF.count(c.bank, 'gold');
const L = (w: World) => w.lawOf('realm');
const hit = (out: [Actor, string, any][], by: Actor) => out.some(m => m[1] === 'combat' && m[2] && ['hit', 'miss', 'parry'].includes(m[2].k) && m[2].a === by.nid);
let seq = 0;
/* the character can still walk: a few input ticks east/west move it */
function canMove(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const dx of [1, -1, 0]) { for (let i = 0; i < 40; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dx ? 0 : 1, w: 1, r: false }]); w.step(); } if (Math.hypot(a.s.x - x0, a.s.y - y0) > .5) return true; }
  return false;
}

test('journey: Greenhand shield, war mode, lawful self-defence, grey for 2 min, murder, report, loot of a fresh body, red, penalty, decay, restored victim', () => {
  const { w, out } = world(), o = spot(w);
  const ann = join(w, 'Ann', o.x + .5, o.y + .5, person(true), { greenhand: GH.fresh() }), bo = join(w, 'Bo', o.x + 1.5, o.y + .5, person(), { greenhand: GH.fresh() });
  const cy = join(w, 'Cy', o.x + 2.5, o.y + .5, person(), { greenhand: GH.veteran() }), dee = join(w, 'Dee', o.x + 3.5, o.y + .5, person(), { greenhand: GH.veteran() });
  w.step();
  assert.ok(GH.active(ann.gh) && GH.active(bo.gh) && !GH.active(cy.gh));

  /* 1. Greenhand: no PvP either way, and nobody in the fight is flagged */
  assert.match(String(w.target(ann.characterId, bo.nid)), /Greenhand/); assert.match(String(w.target(bo.characterId, ann.nid)), /Greenhand/);
  assert.match(String(w.target(cy.characterId, ann.nid)), /Greenhand/, 'a veteran may not strike a Greenhand'); assert.match(String(w.target(ann.characterId, cy.nid)), /Greenhand/, 'nor the Greenhand a veteran');
  assert.equal(ann.war, false, 'a refused target takes no stance'); assert.equal(ann.armed, 0);
  /* renounce: the line twice. Ann leaves; Bo is still green so she still cannot strike Bo */
  assert.equal(w.renounceGreenhand(ann.characterId), GH.LINES.armed); assert.ok(GH.active(ann.gh), 'once is not enough');
  w.step(); assert.equal(w.renounceGreenhand(ann.characterId), GH.LINES.renounced); assert.equal(GH.active(ann.gh), false);
  assert.match(String(w.target(ann.characterId, bo.nid)), /Greenhand/, 'Bo is still a Greenhand: protected');
  assert.equal(w.renounceGreenhand(bo.characterId), GH.LINES.armed); w.step(); assert.equal(w.renounceGreenhand(bo.characterId), GH.LINES.renounced);
  assert.equal(GH.active(bo.gh), false);
  for (const a of [ann, bo]) assert.ok(canMove(w, a), a.info.name + ' can still walk after renouncing');
  assert.equal(ann.noto || 'innocent', 'innocent'); assert.equal(bo.noto || 'innocent', 'innocent');
  // keep them together again for the fight
  for (const [a, dx] of [[ann, .5], [bo, 1.5]] as [Actor, number][]) { a.s.x = o.x + dx; a.s.y = o.y + .5; (w as any).place(a); }
  const rich = SF.newItem('gold', 400); bo.ch.pack.items.push(rich); w.inventoryChanged(bo, false);
  const dagger = SF.newItem('dagger', 1); bo.ch.pack.items.push(dagger); w.inventoryChanged(bo, false);
  const gold0 = goldOf(ann.ch) + goldOf(bo.ch) + goldOf(cy.ch) + goldOf(dee.ch);

  /* 2. war mode: arming takes the stance; back to peace stands the attack down and nothing is struck, nobody becomes a criminal */
  assert.equal(w.target(ann.characterId, bo.nid), null); assert.equal(ann.war, true); assert.ok(ann.armed);
  assert.equal(w.setWar(ann.characterId, false), null); assert.equal(ann.war, false); assert.equal(ann.armed, 0, 'peace stands the attack down');
  const hp0 = bo.hp; for (let i = 0; i < 120; i++) w.step();
  assert.equal(bo.hp, hp0, 'no swing from peace'); assert.equal(hit(out, ann), false); assert.equal(ann.noto || 'innocent', 'innocent');
  assert.equal(L(w).notoriety(ann.characterId, w.now), 'innocent');

  /* 3. Ann attacks the blue Bo: grey at once, 2 minutes, Bo is told, Bo may fight back lawfully and stays blue */
  assert.equal(w.target(ann.characterId, bo.nid), null);
  assert.ok(until(w, () => law(out, ann, 'crime').length > 0, 300), 'a crime is recorded on the first swing');
  assert.equal(ann.noto, 'criminal'); assert.equal(L(w).notoriety(ann.characterId, w.now), 'criminal');
  assert.ok(Math.abs(L(w).flagLeft(ann.characterId, w.now) - LAWC.DEFAULTS.criminal) < 3, 'two minutes');
  assert.ok(law(out, bo, 'attacked').length, 'the victim hears who attacks');
  assert.equal(bo.noto || 'innocent', 'innocent');
  assert.equal(w.target(bo.characterId, ann.nid), null, 'a victim may strike back');
  assert.ok(until(w, () => hit(out, bo), 300), 'Bo swings back');
  w.step(); assert.equal(bo.noto || 'innocent', 'innocent', 'fighting back is lawful'); assert.equal(L(w).notoriety(bo.characterId, w.now), 'innocent');
  w.target(bo.characterId, null); w.target(ann.characterId, null);
  // the grey runs out after two minutes with no further crime
  skip(w, LAWC.DEFAULTS.criminal + 2); w.step(); w.step();
  assert.equal(L(w).notoriety(ann.characterId, w.now), 'innocent', 'grey for two minutes only'); assert.equal(ann.noto || 'innocent', 'innocent');
  assert.ok(canMove(w, ann) && canMove(w, bo));

  /* 4. the murder: Bo is killed; the ghost may report the killer; once */
  for (const [a, dx] of [[ann, .5], [bo, 1.5]] as [Actor, number][]) { a.s.x = o.x + dx; a.s.y = o.y + .5; (w as any).place(a); } 
  bo.hp = 2; w.step(); assert.equal(w.target(ann.characterId, bo.nid), null);
  assert.ok(until(w, () => bo.ghost), 'Bo dies'); w.target(ann.characterId, null);
  const rep = law(out, bo, 'report').pop(); assert.ok(rep && rep.list.map((x: any) => x.id).includes(ann.characterId), 'the ghost may report');
  assert.equal(L(w).counts(ann.characterId, w.now).long, 0, 'nothing counts until it is reported');
  assert.equal(w.report(bo.characterId, ann.characterId), null);
  assert.deepEqual(L(w).counts(ann.characterId, w.now), { short: 1, long: 1 }); assert.ok(law(out, ann, 'counted').length, 'the murderer is told');
  assert.match(String(w.report(bo.characterId, ann.characterId)), /no murder|cannot report/, 'one report per death');
  assert.deepEqual(L(w).counts(ann.characterId, w.now), { short: 1, long: 1 }, 'still one');
  assert.notEqual(L(w).notoriety(ann.characterId, w.now), 'murderer', 'one count is not a red');

  /* 5. loot: Bo's body. A stranger taking from an innocent's body within 90 s is a crime; later it is not */
  const body = [...w.remains.values()].find(r => r.owner === bo.characterId); assert.ok(body, 'a body stays on open ground');
  const inBody = (id: string) => body!.cont.items.find((i: any) => i.id === id);
  assert.ok(inBody('gold') && inBody('dagger'), 'the dead one\'s things are in the body');
  cy.s.x = body!.s.x; cy.s.y = body!.s.y; (w as any).place(cy); dee.s.x = body!.s.x; dee.s.y = body!.s.y; (w as any).place(dee); w.step();
  assert.equal(cy.noto || 'innocent', 'innocent');
  assert.equal(w.openRemains(cy.characterId, body!.nid), null);
  const cyGold0 = goldOf(cy.ch); const g = inBody('gold'); assert.equal(w.item(cy.characterId, { op: 'take', from: body!.nid, item: g.sid }), null);
  w.step(); assert.equal(cy.noto, 'criminal', 'looting a fresh innocent body is a crime'); assert.ok(law(out, cy, 'crime').length && law(out, bo, 'looted').length);
  assert.equal(goldOf(cy.ch) - cyGold0, g.qty, 'the gold stack is Cy\'s'); assert.ok(!body!.cont.items.some((i: any) => i.sid === g.sid), 'and no longer in the body');
  skip(w, 95); w.step();
  assert.equal(dee.noto || 'innocent', 'innocent'); const d = inBody('dagger'); assert.ok(d, 'the body outlasts 95 s');
  assert.equal(w.item(dee.characterId, { op: 'take', from: body!.nid, item: d.sid }), null);
  w.step(); assert.equal(dee.noto || 'innocent', 'innocent', 'after 90 s the body is anyone\'s: no crime');
  assert.equal(goldOf(ann.ch) + goldOf(bo.ch) + goldOf(cy.ch) + goldOf(dee.ch) + SF.count(body!.cont, 'gold'), gold0, 'gold conserved through death and loot');
  assert.equal(SF.count(dee.ch.pack, 'dagger') + SF.count(bo.ch.pack, 'dagger'), 1, 'the dagger exists once');

  /* 6. the victim is restored and keeps working: walks, fights, is blue, the report window is closed */
  skip(w, 15); assert.equal(w.resurrect(bo.characterId, 'bound'), null);
  assert.equal(bo.ghost, false); assert.ok(bo.hp > 0); assert.equal(bo.noto || 'innocent', 'innocent');
  assert.equal(law(out, bo, 'loss').length, 0, 'an innocent pays no penalty');
  assert.ok(canMove(w, bo), 'a restored victim can walk'); assert.equal(w.setWar(bo.characterId, true), null); assert.equal(bo.war, true);
  w.setWar(bo.characterId, false);

  /* 7. four more murders make five: red; the count is per death, once; the penalty on being restored */
  for (let k = 2; k <= 5; k++) {
    skip(w, 130); if (bo.ghost) { skip(w, 15); assert.equal(w.resurrect(bo.characterId, 'bound'), null); }
    bo.s.x = ann.s.x + 1; bo.s.y = ann.s.y; (w as any).place(bo); bo.hp = 2; w.step();
    assert.equal(L(w).notoriety(ann.characterId, w.now) === 'criminal', false, 'Ann is clean before each attack');
    assert.equal(w.target(ann.characterId, bo.nid), null); assert.ok(until(w, () => bo.ghost), 'killed ' + k); w.target(ann.characterId, null);
    assert.equal(w.report(bo.characterId, ann.characterId), null); assert.equal(L(w).counts(ann.characterId, w.now).long, k, 'count ' + k);
    w.step();
  }
  assert.equal(ann.noto, 'murderer'); assert.equal(w.playerPayload(ann).noto, 'm'); assert.ok(law(out, ann, 'red').length);
  const str0 = ann.ch.str, sw0 = ann.ch.skills.swordsmanship.v;
  ann.hp = 1; (w as any).damagePlayer(ann, 5, 'a fall'); assert.ok(ann.ghost); skip(w, 20);
  assert.equal(w.resurrect(ann.characterId, 'bound'), null);
  assert.equal(ann.ch.skills.swordsmanship.v, Math.floor(sw0 * (1 - LAWC.statLoss(5))), 'the 10 % penalty'); assert.ok(ann.ch.str < str0);
  assert.equal(ann.noto, 'murderer', 'still red after the penalty'); assert.ok(canMove(w, ann));

  /* 8. decay: short-term counts fade after 8 h, long-term after 40 h, only then is the red gone */
  skip(w, 8 * 3600 + 60); w.step();
  assert.deepEqual(L(w).counts(ann.characterId, w.now), { short: 0, long: 5 }); assert.equal(L(w).notoriety(ann.characterId, w.now), 'murderer', 'still red: the long-term counts stand');
  assert.equal(LAWC.statLoss(L(w).counts(ann.characterId, w.now).short), 0, 'no penalty on a later death');
  skip(w, 32 * 3600); for (let i = 0; i < 12; i++) w.step();
  assert.deepEqual(L(w).counts(ann.characterId, w.now), { short: 0, long: 0 }); assert.equal(L(w).notoriety(ann.characterId, w.now), 'innocent');
  assert.equal(ann.noto || 'innocent', 'innocent', 'the actor face follows'); assert.ok(law(out, ann, 'cleared').some((m: any) => m.msg === LAWC.LINES.faded), 'told'); assert.ok(canMove(w, ann));
});

test('journey: in town the watch takes the aggressor (not the victim), no murder for a guard\'s kill, then a red is hunted; both walk again once restored', () => {
  const { w, out } = world(); const [px, py] = WD.posts.find((p: any) => p[2] === 'mynoc')!;
  const pop = w.population('realm')!; let s: { x: number, y: number } | null = null;
  for (let k = 0; k < 64 && !s; k++) { const a = k / 64 * Math.PI * 2, x = px + Math.cos(a) * 6, y = py + Math.sin(a) * 6; if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + .8, y) && pop.los(px, py, x, y)) s = { x, y }; }
  assert.ok(s, 'open ground by the guard post');
  const ann = join(w, 'Rook', s!.x, s!.y), bo = join(w, 'Bo', s!.x + .8, s!.y); w.step();
  const guards = () => w.watches.get('realm')!.list;
  assert.equal(guards().some(g => g.foe), false, 'quiet town');
  assert.equal(w.target(ann.characterId, bo.nid), null);
  assert.ok(until(w, () => guards().some(g => g.foe === ann.characterId), 200), 'the guard sees the assault and goes for the aggressor');
  assert.equal(guards().some(g => g.foe === bo.characterId), false, 'never the victim');
  assert.equal(ann.noto, 'criminal'); w.target(ann.characterId, null);
  ann.hp = 3; // the watch finishes her; keep the flag up while the guard works
  assert.ok(until(w, () => ann.ghost, 4000), 'the watch kills the criminal');
  assert.equal(law(out, ann, 'report').length, 0, 'a guard\'s kill is no murder'); assert.equal(L(w).counts(ann.characterId, w.now).long, 0);
  until(w, () => guards().every(g => g.foe !== ann.characterId), 300);
  assert.equal(bo.ghost, false, 'the victim lives'); assert.equal(bo.noto || 'innocent', 'innocent');
  skip(w, 20); assert.equal(w.resurrect(ann.characterId, 'bound'), null); assert.equal(ann.ghost, false);
  assert.ok(canMove(w, ann) && canMove(w, bo));
  // a red walking into town is attacked on sight, a blue next to it is not
  const red = join(w, 'Red', s!.x, s!.y + .4); for (let i = 0; i < 5; i++) L(w).count(red.characterId, w.now, 'k' + i); w.step();
  assert.ok(until(w, () => red.noto === 'murderer', 20), 'red once counted'); assert.equal(red.noto, 'murderer');
  assert.ok(until(w, () => guards().some(g => g.foe === red.characterId), 300), 'the watch comes for a red');
  assert.equal(guards().some(g => g.foe === bo.characterId), false);
});
