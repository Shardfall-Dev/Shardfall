'use strict';
/* Online, the page holds every button it does not know (src/online.js, the capture click filter). Twice a working button was
   lost that way: no recipe could be opened online because a merge dropped the line for OW_CRAFT_UI, and the attribute locks were
   never on any list. This reads the source: every data-a a panel can draw is named in online.js, or listed here as offline only,
   and every OW_* list is really used by something. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'src'), online = fs.readFileSync(path.join(SRC, 'online.js'), 'utf8');
const OFFLINE_ONLY = new Set([
  'allycmd',                                        // the hired companion
  'hudmenu', 'mgo',                                 // the offline corner menu, hidden online (the online bar opens the same windows)
  'qpay', 'gqpay',                                  // rewards kept back for lack of room: online the server hands them over itself
  'pool',                                           // the old saves' skill reform
  'savenow', 'wipe', 'wipe2', 'saveexport', 'saveretry',                       // the save on this device
  'hobuy', 'hodemolish', 'hodown', 'honame', 'hopay', 'hoprepay', 'horelease', 'hosell', 'hosignback', 'hostore',   // houses offline (src/housing-offline.js); online src/housing-ui.js
]);
test('every panel button is known online or offline only on purpose', () => {
  const held = [];
  for (const f of fs.readdirSync(SRC)) {
    if (!f.endsWith('.js') || f === 'online.js' || /-art|^assets/.test(f)) continue;
    for (const m of fs.readFileSync(path.join(SRC, f), 'utf8').matchAll(/(?:\bbtn\(|data-a=)\\?["']([a-z][A-Za-z0-9]*)["']/g))
      if (!OFFLINE_ONLY.has(m[1]) && !online.includes(`'${m[1]}'`)) held.push(`${m[1]} (${f})`);
  }
  assert.deepStrictEqual([...new Set(held)], [], 'the online click filter holds these buttons');
});
test('a phone online can open the journal and the skills: no key for them there', () => {
  const ui = online.match(/^const OW_UI = new Set\(\[([^\]]*)\]/m)[1], bar = online.slice(online.indexOf('function owBar(')).split('\n}')[0];
  for (const a of ['journal', 'skills', 'bag', 'eqwin']) assert.ok(ui.includes(`'${a}'`), a + ' is held by the click filter');
  for (const m of bar.matchAll(/data-a="([a-z]+)"/g)) assert.ok(online.includes(`'${m[1]}'`), m[1]);
  assert.match(bar, /data-a="skills"/);
  assert.match(online, /P\.ghost = true; P\.prep = P\.held = null;/);   // a spell held at death no longer stays under the ghost's feet
  assert.match(fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), /classList\.contains\('online'\); ob\.hidden = !o && !jl;/);   // with nothing tracked the errand line stays, as the way into the journal
});
test('every online action list is used', () => {
  const names = [...online.matchAll(/^const (OW_[A-Z_]+) = /gm)].map(m => m[1]); assert.ok(names.includes('OW_CRAFT_UI'));
  assert.deepStrictEqual(names.filter(n => online.match(new RegExp(`\\b${n}\\b`, 'g')).length < 2), []);
});
test('a hello the server cannot answer yet is tried again, not the end of the connection', () => {
  const lines = online.split('\n').filter(l => l.includes("m.id === 'hello'")); assert.equal(lines.length, 2);
  assert.match(lines[0], /m\.p\.code === 'try_later'\) \{ L\.status = 'reconnecting';/); assert.doesNotMatch(lines[0], /L\.stop/); assert.match(lines[1], /L\.stop = true/);
});
test('a server restart is not the end of the connection: no Disconnected window over the running game', () => {
  const kicked = online.split('\n').find(l => l.includes("m.type === 'kicked'")); assert.ok(kicked);
  assert.match(kicked, /'server_restart'\) \{ L\.stop = false; L\.status = 'reconnecting';/);
});
test('every Use button of the Skills window reaches an online action', () => {
  const game = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), ids = [...game.match(/const SKILL_ABIL = \{([^}]*)\}/)[1].matchAll(/: '([a-z]+)'/g)].map(m => m[1]); assert.ok(ids.length > 25);
  assert.match(online, /dataset\.a === 'skuse' && SKILL_ABIL\[fb\.dataset\.k\]\)[^\n]*owRunEntry\(\{ k: 'act', id: SKILL_ABIL/);
  const run = online.slice(online.indexOf('function owRunEntry(')).split('\n}')[0], sets = [...online.matchAll(/^const (OW_[A-Z_]+) = ([^\n]*)/gm)].filter(m => run.includes(m[1])).map(m => m[0]).join('\n');
  const known = id => run.includes(`'${id}'`) || new RegExp(`'${id}'|\\b${id}:`).test(sets);
  assert.deepStrictEqual(ids.filter(id => !known(id)), [], 'skills whose Use button does nothing online');
  const clicks = online.slice(online.indexOf("window.addEventListener('click'") + 1), page = [...game.match(/const ABIL_LIST = \[[\s\S]*?\n(?=function )/)[0].matchAll(/\['([a-z]+)', /g)].map(m => m[1]); assert.ok(page.length > 25);
  const pressed = [...clicks.matchAll(/^.*dataset\.a === 'abil'.*$/gm)].map(m => m[0]).join('\n'), sets2 = [...online.matchAll(/^const (OW_[A-Z_]+) = ([^\n]*)/gm)].filter(m => pressed.includes(m[1])).map(m => m[0]).join('\n');
  assert.deepStrictEqual(page.filter(id => !pressed.includes(`'${id}'`) && !new RegExp(`'${id}'|\\b${id}:`).test(sets2)), [], 'the Abilities page: a Use button that does nothing online');
});

/* a name written somewhere in online.js is not enough: 'report', 'lock' and 'open' were, and their buttons were still held */
test('no panel button is held by the online click filter', () => {
  const sets = {}; for (const m of online.matchAll(/^const (OW_[A-Z_]+) = new Set\(\[([\s\S]*?)\]\);/gm)) sets[m[1]] = [...m[2].replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').matchAll(/'([^']+)'/g)].map(x => x[1]);
  const at = online.lastIndexOf("document.addEventListener('click', e => {"), filter = online.slice(at, online.indexOf('Not available online yet', at)), known = new Set();
  for (const k in sets) if (filter.includes(k) || k === 'OW_ACTIONS') sets[k].forEach(a => known.add(a));
  for (const m of filter.matchAll(/dataset\.a === '([^']+)'/g)) known.add(m[1]);
  assert.ok(known.size > 150, 'the filter was read');
  const held = new Set();
  for (const f of fs.readdirSync(SRC)) {
    if (!/\.(js|html)$/.test(f) || f === 'online.js' || /-art|^assets/.test(f)) continue;
    for (const m of fs.readFileSync(path.join(SRC, f), 'utf8').matchAll(/(?:\bbtn\(|data-a=)\\?["']([a-z][A-Za-z0-9]*)["']/g)) if (!OFFLINE_ONLY.has(m[1]) && !known.has(m[1])) held.add(`${m[1]} (${f})`);
  }
  assert.deepStrictEqual([...held], []);
});
test('Cancel can stop every piece of work the server times', () => {
  const kinds = new Set([...online.matchAll(/P\.task = \{ kind: '([a-z]+)', online/g)].map(m => m[1])); assert.ok(kinds.size > 8);
  const stop = online.match(/const OW_TASK_STOP = \{([^}]*)\}/)[1], quick = ['poison', 'owappraise'];   // two seconds each; walking ends them
  assert.deepStrictEqual([...kinds].filter(k => !quick.includes(k) && !new RegExp(`\\b${k}:`).test(stop)), []);
});

/* a full hour as a new player, 2026-12-25: in war mode with no target, the second rat bit for half a minute and nothing struck back */
test('a creature that strikes you in war mode becomes your target, unless you chose otherwise', () => {
  const at = online.indexOf('function owWarDefend('), src = online.slice(at, online.indexOf('\n}', at) + 2), rat = { kind: 'mon', nid: 7, hp: 5 }, other = { kind: 'mon', nid: 8, hp: 5 };
  const run = (P, a = rat) => { let armed = null; const ONW = { combat: true, remotes: new Map([[7, rat], [8, other], [9, a]]) }; new Function('P', 'ONW', 'owArmMon', src + '; return owWarDefend;')(P, ONW, t => { armed = t; })(a); return armed; };
  assert.equal(run({ war: true }), rat); assert.equal(run({ war: true, sel: { kind: 'corpse' } }), rat);
  assert.equal(run({ war: false }), null, 'never from peace'); assert.equal(run({ war: true, armed: true }), null); assert.equal(run({ war: true, ghost: true }), null);
  assert.equal(run({ war: true, calmOn: rat }), null, 'the attack you called off stays off'); assert.equal(run({ war: true, sel: other }), null, 'you chose another');
  assert.equal(run({ war: true }, { kind: 'mon', nid: 9, hp: 5, ownedBy: 'x' }), null, 'never a pet'); assert.equal(run({ war: true }, { kind: 'remote', nid: 9, hp: 5 }), null, 'never a person');
  assert.ok(online.split('\n').some(l => l.includes('owWarDefend(a); refreshHud();')), 'the blow that lands calls it');
});

/* the rest of online play, 2026-12-26 */
test('turning a phone upright never puts the "sideways" screen over a running online game', () => {
  const game = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), src = game.match(/const rotNeeded = \(\) => ([^;]*);/)[1];
  const need = (VW, VH, ONW) => new Function('VW', 'VH', 'ROTOK', 'ONW', 'return ' + src)(VW, VH, false, ONW);
  assert.equal(need(390, 844, null), true); assert.equal(need(390, 844, {}), false); assert.equal(need(844, 390, null), false);
});
test('a release online names one pet of yours, twice', () => {
  const game = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), at = game.indexOf('let PET_SURE = null;'), src = game.slice(at, game.indexOf('\n}', at) + 2), P = {}, said = [];
  const run = new Function('P', 'log', 'let GT = 0; ' + src + '; return { petRelease, wait: s => { GT += s; } };')(P, t => said.push(t));
  const a = { kind: 'pet', name: 'your horse' }, b = { kind: 'pet', name: 'your wolf' }, theirs = { kind: 'pet', foreign: true, name: "Ann's hound" };
  P.sel = theirs; assert.equal(run.petRelease([a]), null); assert.equal(run.petRelease([a]), null, "somebody else's creature never lets yours go");
  P.sel = null; assert.equal(run.petRelease([a, b]), null); assert.equal(run.petRelease([a, b]), null, 'one of two is never guessed');
  P.sel = a; assert.equal(run.petRelease([a, b]), null); run.wait(5); assert.equal(run.petRelease([a, b]), null, 'the question lapses'); assert.equal(run.petRelease([a, b]), a);
  assert.equal(run.petRelease([a, b], b), b, 'the Pets window has asked already'); assert.ok(online.includes("petRelease(mine, only)"));
});
test('the house plan bar lies under an open window and over the action bar; a ghost\'s bar holds one report button less', () => {
  const css = fs.readFileSync(path.join(SRC, 'head.html'), 'utf8'), z = +css.match(/#hsbar\{[^}]*z-index:(\d+)/)[1];
  assert.ok(z > 9 && z < 11, 'z-index ' + z); assert.match(css, /#hsbar\{[^}]*width:max-content/); assert.match(css, /#owbar \.ccb\[data-ow=report\]\{display:none\}/);
});
/* whose pet an overhead name says it is (src/nameplate.js relation) */
const npSrc = fs.readFileSync(path.join(SRC, 'nameplate.js'), 'utf8').replace(/<\/?script[^>]*>/g, '');
const npMod = { exports: {} }; require('node:vm').runInNewContext(npSrc, { module: npMod, globalThis: {} }); const NP = npMod.exports;
test('your pet and summon are green; another player\'s is grey, and red only when it is after you or hears nobody', () => {
  const rel = f => { const r = NP.relation(f); return [r.rel, r.tag]; };
  assert.deepStrictEqual(rel({ kind: 'pet', owned: true }), ['owned', '(tame)']); assert.deepStrictEqual(rel({ kind: 'pet', owned: true, summon: true }), ['owned', '(summoned)']);
  assert.deepStrictEqual(rel({ kind: 'mon', foreign: true }), ['neutral', null], 'a dire wolf at its master\'s heel is no enemy');
  assert.deepStrictEqual(rel({ kind: 'pet', foreign: true, summon: true }), ['neutral', '(summoned)']); assert.deepStrictEqual(rel({ kind: 'pet', foreign: true, summon: true, hostile: true }), ['hostile', '(summoned)']);
  assert.deepStrictEqual(rel({ kind: 'mon', hostile: true }), ['hostile', null]);
});
test('the realm\'s changed ground is read before the online state exists: a new chest and a chest that is gone', () => {
  const at = online.indexOf('const OW_HIDDEN'), src = online.slice(at, online.indexOf('\n}', online.indexOf('function owTiles(', at)) + 2), T = { CH: 9, FP: 8, WL: 7, GR: 1 }, map = [1, 9, 1, 9], CHESTS = new Map([[1, { x: 1, tier: 2 }], [3, { x: 3, treasure: 1 }]]);
  const { owTiles: tiles, owTilesAll } = new Function('ONW', 'T', 'W', 'CHESTS', 'STATIONS', 'VOID', 'tAt', 'tSet', 'SF_COLLISION', src + '; return { owTiles, owTilesAll };')(null, T, 4, CHESTS, [], [], x => map[x], (x, y, t) => { map[x] = t; }, { setTile() { } });
  tiles({}, [[0, 0, T.CH], [1, 0, T.GR], [3, 0, T.GR]]);
  assert.ok(CHESTS.get(0).treasure); assert.ok(!CHESTS.has(1)); assert.ok(!CHESTS.has(3));
  tiles({}, [[1, 0, T.CH]]); assert.equal(CHESTS.get(1).tier, 2, 'the same chest comes back');
  tiles({}, [[1, 0, T.GR], [2, 0, T.FP]]); owTilesAll({}, [[2, 0, T.FP]]);   // a reconnect: only the fire is still there
  assert.deepStrictEqual(map, [1, 9, 8, 9]); assert.ok(!CHESTS.has(0)); assert.equal(CHESTS.get(1).tier, 2);
  owTilesAll({}, []); assert.deepStrictEqual(map, [1, 9, 1, 9], 'a restarted realm has the ground of the world');
});
test('your own body with your things in it comes before the chest you fell beside', () => {
  const game = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), at = game.indexOf('function ownBodyNear()'), P = { x: 0, y: 0, sel: null }, ents = [];
  const near = new Function('P', 'ents', 'dist', game.slice(at, game.indexOf('\n}', at) + 2) + '; return ownBodyNear;')(P, ents, (a, b) => Math.hypot(a.x - b.x, a.y - b.y));
  const body = (o) => Object.assign({ kind: 'corpse', mine: true, full: true, x: 1, y: 0, cont: { items: [] } }, o), own = body({}), wolf = body({ mine: false, x: .5 });
  ents.push(wolf, body({ full: false }), body({ x: 3 })); assert.equal(near(), null, 'a bare one, a far one and a wolf are not it');
  ents.push(own); assert.equal(near(), own); P.sel = wolf; assert.equal(near(), null, 'a body chosen by hand stays chosen');
  const act = online.slice(online.indexOf('function owInteract(')); assert.ok(act.indexOf('ownBodyNear()') < act.indexOf('owDevice()'));
});

/* new-player QA 2026-12-27 (NPE-02): Attack stood down a fight the game itself had armed, and Q then Attack stood down instead of moving on */
test('Attack never stands down a blow the game armed for you, and goes to another creature you selected', () => {
  const game = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'), a = game.indexOf('function armMash()'), src = game.slice(a, game.indexOf('\n}', a) + 2);
  const rat = { kind: 'mon', name: 'one', hp: 5 }, two = { kind: 'mon', name: 'two', hp: 5 };
  for (const net of [false, true]) {
    const press = (P, now = 100) => { let to = null; const r = new Function('P', 'performance', 'tgtOnline', 'tgtAttack', 'armNext', 'armedLine', 'log', 'isAlly', 'const ARM_MASH = 1.2; let armPressAt = -9; ' + src + '; return armMash();')(P, { now: () => now * 1000 }, () => net, t => { to = t; }, () => null, () => '', () => { }, e => !!e.ally); return [r, to]; };
    let P = { armed: true, armT: rat, sel: rat, armAuto: rat };
    assert.deepStrictEqual(press(P), [true, null], 'the first press keeps the attack war mode began'); assert.deepStrictEqual(press(P), [false, null], 'the next press, after a pause, stands it down as before');
    P = { armed: true, armT: net ? null : rat, sel: rat, armAuto: rat }; assert.deepStrictEqual(press(P), [true, null], 'also before the server has answered');
    assert.deepStrictEqual(press({ armed: true, armT: rat, sel: two }), [true, two], 'the one you selected');
    assert.deepStrictEqual(press({ armed: true, armT: rat, sel: rat }), [false, null], 'your own attack: one press stands it down');
    for (const no of [{ kind: 'npc', hp: 9 }, { kind: 'remote', hp: 9 }, { ...two, ownedBy: 'x' }, { ...two, ally: 1 }, { ...two, hp: 0 }, { ...two, hidden: true }]) assert.deepStrictEqual(press({ armed: true, armT: rat, sel: no }), [false, null], 'never a person, a pet, an ally, the dead or the hidden');
    assert.deepStrictEqual(press({ armed: false, sel: rat }), [false, null]);
  }
});

/* seven journeys, 2026-12-29: online nothing showed the bandage going on, and the help line went on asking for it */
test('a bandage under way is shown online: begun, slipped, done, and never by someone else’s hands', () => {
  const at = online.indexOf('function owUseNews('), src = online.slice(at, online.indexOf('\n}', at) + 2), P = {}, rat = { name: 'Ann' };
  const news = new Function('P', 'GT', 'snd', 'floater', 'log', 'refreshHud', 'SF', src + '; return owUseNews;')(P, 100, () => { }, () => { }, () => { }, () => { }, { CONSUMABLES: {}, ITEMS: {} });
  news({ id: 'bandage', ph: 'begin', kind: 'heal', dur: 15, t: 4 }, P, P); assert.deepEqual([P.bandage.self, P.bandage.e, P.bandage.t0, P.bandage.t1, P.bandage.kind], [true, P, 100, 115, 'heal']);
  news({ id: 'bandage', ph: 'slip', slips: 2 }, P); assert.equal(P.bandage.slips, 2);
  news({ id: 'bandage', ph: 'done', a: 9, msg: 'Bo heals you for 9 HP.' }, rat, P); assert.ok(P.bandage, 'another healer’s word does not end your own');
  news({ id: 'bandage', ph: 'done', msg: 'You heal yourself for 12 HP.' }, P, P); assert.equal(P.bandage, null);
  news({ id: 'bandage', ph: 'begin', kind: 'cure', dur: 5, t: 9 }, P, rat); assert.deepEqual([P.bandage.self, P.bandage.e.name], [false, 'Ann']);
  news({ id: 'bandage', ph: 'tended', a: 9 }, rat, P); assert.equal(P.bandage.e.name, 'Ann');
});
