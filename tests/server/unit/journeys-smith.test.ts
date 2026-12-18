/* QA-W2 (Grand QA, issue #434): a gameplay journey of a miner who becomes a blacksmith and then a merchant, driven through the World
   commands the gateway calls (counter, gather, craft, item, step): buy a pickaxe, mine real nodes at the King's Mine (the mining gates
   hold), smelt at the forge, forge a piece at the anvil, check what is stamped on it, wear it down and repair it, sell it to an NPC
   merchant (SF.GEAR_SELL premium, never above x2; shop purses pay only what they hold), and balance pack + bank gold exactly, against
   the economy journal, at the end of every step. */
import TT = require('../../../shared/towntrade');
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy, ECONOMY } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function newcomer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['mining', 25], ['blacksmithy', 50], ['armslore', 25]], town: 'abeerdoom' }); assert.ok(v.ok, JSON.stringify(v));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  return { ch, b };
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false); w.placeKeepers('realm');
  w.keenStep = () => {};   // a normal day after the keen hour: its faster gains would move this journey's timed face (tests/server/unit/gain-squares.test.ts covers it)
  const ledger = new Ledger(); w.ledger = ledger;
  return { w, out, saved, ledger };
}
function join(w: World, name: string, ch: any, b: any) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: b.startingTown, equip: {} }, position: b.position, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: b.boundShrine }).actor;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function standBeside(w: World, a: Actor, who: string) {
  const k = keeper(w, who); assert.ok(k, who + ' keeps a post'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p);
  a.s.x = p.x; a.s.y = p.y; (w as any).place(a); return k;
}
function besideTile(x: number, y: number, r = 1.6) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py) && Math.hypot(dx, dy) <= r) return { x: px, y: py }; }
  return null;
}
const putAt = (w: World, a: Actor, p: { x: number; y: number }) => { a.s.x = p.x; a.s.y = p.y; (w as any).place(a); };
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (ch: any) => SF.count(ch.pack, 'gold') + SF.count(ch.bank, 'gold');
const items = (ch: any) => ch.pack.items.concat(ch.bank.items, Object.values(ch.equip).filter(Boolean));
let seq = 0;
function canWalk(w: World, a: Actor, what: string) {
  const x0 = a.s.x, y0 = a.s.y; let best = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    putAt(w, a, { x: x0, y: y0 });
    for (let i = 0; i < 6; i++) { w.input(a.characterId, [{ s: ++seq, x: dx, y: dy, w: 1 } as any]); w.step(); }
    best = Math.max(best, Math.hypot(a.s.x - x0, a.s.y - y0));
  }
  putAt(w, a, { x: x0, y: y0 }); w.step();
  assert.ok(best > .2, what + ': the character can still move (moved ' + best.toFixed(2) + ')');
}
function uniqueSids(ch: any, what: string) {
  const seen = new Set<string>(); for (const it of items(ch)) { if (!it.sid) continue; assert.ok(!seen.has(it.sid), what + ': duplicate sid ' + it.sid + ' (' + it.id + ')'); seen.add(it.sid); }
}
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const lastCounter = (out: [Actor, string, any][], a: Actor) => msgs(out, a, 'counter').at(-1);
/* the journal's gold for one character, over the categories that move the supply */
const journalGold = (rows: any[]) => rows.reduce((s, e) => s + (e.category ? e.gold : 0), 0);

test('journey 2: a miner becomes a blacksmith and sells his work: ore, bars, a forged piece, wear, repair, a sale, the purse, and the gold adds up', () => {
  const { w, out, saved, ledger } = world(); const { ch, b } = newcomer('Garrick'); const a = join(w, 'Garrick', ch, b); w.step();
  const skill0 = Object.fromEntries(Object.entries(ch.skills).map(([k, v]: any) => [k, v.v]));
  let book = gold(ch); // what the character holds (pack + bank)
  const ledgerStep = (what: string, expectDelta: number | [number, number] | null = null) => {
    const rows = ledger.takeCharacter('Garrick'), d = journalGold(rows), now = gold(ch);
    assert.equal(now - book, d, what + ': the purse moved by exactly what the journal recorded (' + (now - book) + ' vs ' + d + ')');
    if (Array.isArray(expectDelta)) assert.ok(now - book <= expectDelta[0] && now - book >= expectDelta[1], what + ': gold change ' + (now - book) + ' within ' + expectDelta);   // the living market moves each unit's price
    else if (expectDelta !== null) assert.equal(now - book, expectDelta, what + ': expected gold change');
    book = now; uniqueSids(ch, what); return rows;
  };
  assert.equal(book, 100); assert.ok(ch.equip.weapon || true);
  canWalk(w, a, 'at the start');

  /* ---- 1. buy a pickaxe, tongs and a repair kit from the mine foreman ---- */
  const greta = standBeside(w, a, 'Greta Delve, mine foreman'); assert.equal(w.counter('Garrick', { op: 'open', at: greta.nid }), null);
  const stock = lastCounter(out, a).stock; for (const id of ['pickaxe', 'tongs', 'repairkit']) assert.ok(stock.some((s: any) => s.itemDef === id), 'Greta sells ' + id);
  const gp = (id: string) => stock.find((s: any) => s.itemDef === id).price;
  const picks0 = SF.count(ch.pack, 'pickaxe'); const purseG0 = w.pursesOf('realm')!.gold(greta.post.key);
  assert.equal(w.counter('Garrick', { op: 'buy', at: greta.nid, itemDef: 'pickaxe', qty: 1 }), null);
  const pickPaid = gp('pickaxe'); ledgerStep('buying the pickaxe', -pickPaid);
  assert.equal(SF.count(ch.pack, 'pickaxe') + (ch.equip.weapon && ch.equip.weapon.id === 'pickaxe' ? 1 : 0), picks0 + 1);
  assert.equal(w.pursesOf('realm')!.gold(greta.post.key), Math.min(3000, purseG0 + pickPaid), 'the price goes into her purse');
  assert.equal(w.counter('Garrick', { op: 'buy', at: greta.nid, itemDef: 'repairkit', qty: 2 }), null); ledgerStep('buying repair kits', [-2 * gp('repairkit'), -4 * gp('repairkit')]);
  if (!SF.findTool(ch.pack, 'tongs')) { assert.equal(w.counter('Garrick', { op: 'buy', at: greta.nid, itemDef: 'tongs', qty: 1 }), null); ledgerStep('buying tongs', -gp('tongs')); }
  const pick = ch.pack.items.find((i: any) => i.id === 'pickaxe' && !i.starter) || ch.pack.items.find((i: any) => i.id === 'pickaxe'); assert.ok(pick && pick.sid, 'a pickaxe with its persistent id');
  assert.equal(SF.toolUses(pick), SF.toolMaxFor('pickaxe', 'iron', 'low'), 'a new pick has all its uses (CRAFT-16a: a shop pick is Poor, 75)'); assert.equal(pick.quality, 'low');
  /* a bought tool is not "starter gear": the merchant would take it back, the starter one is refused */
  const starter = ch.pack.items.find((i: any) => i.starter && i.id === 'pickaxe');
  if (starter) assert.match(w.counter('Garrick', { op: 'sell', at: greta.nid, item: starter.sid })!, /starter/);
  canWalk(w, a, 'after shopping');

  /* ---- 2. the mining gates: a grade 2 face needs Mining 30 (this miner has 25) ---- */
  const inLevel = (x: number, y: number) => RES.levels.some((l: any) => x >= l[0] && x < l[0] + l[2] && y >= l[1] && y < l[1] + l[2]);
  const faces: { x: number; y: number; tier: number; at: { x: number; y: number } }[] = [];
  for (let y = 790; y < 860; y++) for (let x = 560; x < 640; x++) { const v = RES.layer[y * RES.W + x]; if ((v & 3) !== 1 || inLevel(x, y)) continue; const at = besideTile(x, y); if (at) faces.push({ x, y, tier: (v >> 2) & 3, at }); }
  const low = faces.find(f => f.tier === 0)!, high = faces.find(f => f.tier === 1)!; assert.ok(low && high, 'a grade 1 and a grade 2 face at the King\'s Mine');
  assert.equal(ch.skills.mining.v, 250); assert.ok(SF.SK.value(ch, 'mining') < SF.NODE_TIER_MIN[1], 'below the grade 2 gate');
  putAt(w, a, high.at); canWalk(w, a, 'at the rock');
  assert.equal(w.gather('Garrick', { op: 'start', x: high.x, y: high.y }), `This is grade 2; it needs Mining ${SF.NODE_TIER_MIN[1]}.`);
  assert.equal(a.task ?? null, null, 'a refused start leaves no task'); assert.equal(SF.count(ch.pack, 'ore'), 0);

  /* ---- 3. mine a grade 1 face until it is empty ---- */
  putAt(w, a, low.at); const m0 = ch.skills.mining.v;
  assert.equal(w.gather('Garrick', { op: 'start', x: low.x, y: low.y }), null); ticks(w, 150);
  const node = w.nodesOf('realm')!.peek(low.x, low.y)!; assert.equal(node.n, 0, 'the face is exhausted'); assert.ok(node.max > 0);
  const hits = msgs(out, a, 'gather').filter(m => m.k === 'stroke' && m.hit).length; assert.equal(hits, node.max, 'one yield per unit of stock');
  const ore = SF.count(ch.pack, 'ore'); assert.equal(ore, hits * SF.STROKE_YIELD.mining, 'iron ore only at a grade 1 face');
  assert.ok(ch.skills.mining.v >= m0, 'mining only rises'); assert.ok(saved.filter(s => s === 'Garrick').length >= hits, 'every yield saved at once');
  const wornPick = items(ch).find((i: any) => i.sid === pick.sid) || (ch.equip.weapon && ch.equip.weapon.id === 'pickaxe' ? ch.equip.weapon : null);
  const used = msgs(out, a, 'gather').filter(m => m.k === 'stroke').length; assert.ok(used >= hits);
  const mrows = ledger.takeCharacter('Garrick').filter(e => e.op === 'gather.mining'); assert.equal(mrows.length, hits, 'one journal row per yield');
  assert.equal(mrows.reduce((s, e) => s + e.items.filter((i: any) => i.def === 'ore').reduce((t: number, i: any) => t + i.qty, 0), 0), ore);
  assert.equal(book, gold(ch), 'mining moves no gold'); uniqueSids(ch, 'after mining'); canWalk(w, a, 'after mining'); void wornPick;
  /* a second face if the first gave too little for a sword's worth of bars */
  let faceNo = 1; for (const f of faces.filter(f => f.tier === 0 && !(f.x === low.x && f.y === low.y)).slice(0, 6)) { if (SF.count(ch.pack, 'ore') >= 18) break; putAt(w, a, f.at); if (w.gather('Garrick', { op: 'start', x: f.x, y: f.y }) === null) { ticks(w, 150); faceNo++; } }
  ledger.takeCharacter('Garrick'); assert.ok(SF.count(ch.pack, 'ore') >= 9, 'ore for at least three bars from ' + faceNo + ' face(s): ' + SF.count(ch.pack, 'ore'));
  assert.equal(SF.toolUses(items(ch).find((i: any) => i.sid === pick.sid) || pick) <= SF.TOOL_USES, true);

  /* ---- 4. smelt at the mine forge ---- */
  const forge = RES.stations.find((s: any) => s[0] === 'forge' && Math.hypot(s[1] - 565, s[2] - 853) < 3)!, anvil = RES.stations.find((s: any) => s[0] === 'anvil' && Math.hypot(s[1] - 567, s[2] - 853) < 3)!; assert.ok(forge && anvil);
  const smith = besideTile(forge[1], forge[2])!; putAt(w, a, smith); (w as any).crng = () => .01;
  const oreIn = SF.count(ch.pack, 'ore'), bars = Math.floor(oreIn / 3); assert.ok(bars >= 3);
  assert.equal(w.craft('Garrick', { op: 'make', rid: 'ironbar', n: bars }), null); ticks(w, bars * (SF.craftTime(SF.RECIPE.ironbar) + .3) + 2);
  assert.equal(SF.count(ch.pack, 'ironbar'), bars, 'a bar for every three ore'); assert.equal(SF.count(ch.pack, 'ore'), oreIn - bars * 3);
  const srows = ledger.takeCharacter('Garrick').filter(e => e.op === 'craft.blacksmithy'); assert.equal(srows.length, bars, 'one journal row per smelt');
  assert.equal(gold(ch), book); uniqueSids(ch, 'after smelting'); canWalk(w, a, 'after smelting');
  /* the way to a far forge is closed to a far man */
  const far = { x: 300, y: 300 }; const hereAt = { x: a.s.x, y: a.s.y }; putAt(w, a, far); assert.equal(w.craft('Garrick', { op: 'make', rid: 'ironbar' }), 'Move next to the forge.'); putAt(w, a, hereAt);

  /* ---- 5. straps from the tanner, then the anvil ---- */
  const tanner = standBeside(w, a, 'Brisk Morrow, tanner'); assert.equal(w.counter('Garrick', { op: 'open', at: tanner.nid }), null);
  const strapPrice = lastCounter(out, a).stock.find((s: any) => s.itemDef === 'strap').price;
  assert.equal(w.counter('Garrick', { op: 'buy', at: tanner.nid, itemDef: 'strap', qty: 3 }), null); ledgerStep('buying straps', [-3 * strapPrice, -6 * strapPrice]);
  assert.equal(SF.count(ch.pack, 'strap'), 3);
  const bar0 = SF.count(ch.pack, 'ironbar'); putAt(w, a, besideTile(anvil[1], anvil[2])!);
  const b0 = ch.skills.blacksmithy.v;
  assert.equal(w.craft('Garrick', { op: 'make', rid: 'sword', mark: true }), null); ticks(w, SF.craftTime(SF.RECIPE.sword) + .3);
  const made = msgs(out, a, 'craft').filter(m => m.k === 'made').at(-1); assert.ok(made && made.success, 'the sword came off the anvil');
  assert.equal(SF.count(ch.pack, 'ironbar'), bar0 - 3, 'three bars used'); assert.equal(SF.count(ch.pack, 'strap'), 2, 'one strap used');
  const blade = ch.pack.items.find((i: any) => i.id === 'sword' && i.origin === 'crafted'); assert.ok(blade && blade.sid, 'the piece has its persistent id');
  assert.equal(blade.material, 'iron'); assert.ok(['normal', 'exceptional'].includes(blade.quality), 'quality: ' + blade.quality);
  assert.equal(blade.origin, 'crafted'); assert.equal(blade.creatorName, 'Garrick'); assert.equal(blade.maker, undefined, 'the maker\'s mark needs Blacksmithy 100 as well as exceptional work (this smith has 50)');
  assert.ok(blade.maxc > 0 && blade.cond === blade.maxc, 'new work is whole: ' + blade.cond + '/' + blade.maxc); assert.ok(blade.omax >= blade.maxc, 'the original maximum is recorded');
  const tongs = SF.findTool(ch.pack, 'tongs'); assert.ok(tongs && SF.toolUses(tongs) < SF.TOOL_USES, 'the tongs wore');
  assert.ok(ch.skills.blacksmithy.v >= b0, 'blacksmithy only rises'); assert.equal(gold(ch), book);
  /* a piece beyond the smith's skill is refused: a mithril blade needs the gold standard */
  assert.match(w.craft('Garrick', { op: 'make', rid: 'sword', mat: 'mithril' })!, /Mithril needs Blacksmithy/);
  ledger.takeCharacter('Garrick'); canWalk(w, a, 'after forging');

  /* ---- 6. wear it down, then repair it at the anvil with a kit ---- */
  const kits = SF.count(ch.pack, 'repairkit'); const hadMaxc = blade.maxc; blade.cond = Math.floor(hadMaxc * .4); w.inventoryChanged(a, false);
  const sellBefore = SF.sellPrice(blade, ECONOMY.sellRate); const rep = w.craft('Garrick', { op: 'repair', item: blade.sid }); assert.equal(rep, null); ticks(w, SF.CRAFT_TIME + .3);
  const rmsg = msgs(out, a, 'craft').filter(m => m.k === 'repaired').at(-1); assert.ok(rmsg && rmsg.success, 'repaired'); assert.equal(blade.cond, blade.maxc, 'whole again');
  assert.ok(blade.maxc <= hadMaxc && blade.maxc >= hadMaxc - 5, 'a repair costs at most a little of the maximum: ' + hadMaxc + ' -> ' + blade.maxc); assert.equal(SF.count(ch.pack, 'repairkit'), kits - 1, 'a kit used');
  assert.ok(SF.sellPrice(blade, ECONOMY.sellRate) >= sellBefore, 'a mended blade is worth no less than a worn one');
  assert.equal(ledger.takeCharacter('Garrick').filter(e => e.op === 'craft.repair').length, 1); assert.match(w.craft('Garrick', { op: 'repair', item: blade.sid })!, /full condition/);
  (w as any).crng = undefined; delete (w as any).crng;

  /* ---- 7. sell to an NPC merchant: the price is the game's, the purse pays only what it holds ---- */
  const toby = standBeside(w, a, 'Tobias Ironhand, mine-forge smith'); assert.equal(w.counter('Garrick', { op: 'open', at: toby.nid }), null);
  const offer = lastCounter(out, a).offers[blade.sid]; assert.equal(offer, SF.sellPrice(blade, ECONOMY.sellRate * TT.mulOf(SF, toby.post.town, blade.id)), 'the counter shows what it will pay (SBX-5: at its town\'s rate for metalwork)');
  const plainOne = SF.sellPrice(SF.newItem('sword', 1, { cond: 100, maxc: 100 }), ECONOMY.sellRate * TT.mulOf(SF, toby.post.town, 'sword')); assert.ok(offer <= 2 * plainOne, 'never above x2 the base price: ' + offer + ' vs ' + plainOne);
  const purse = w.pursesOf('realm')!.of(toby.post.key); const pg0 = Math.floor(purse.g);
  assert.equal(w.counter('Garrick', { op: 'sell', at: toby.nid, item: blade.sid }), null); const g1 = ledgerStep('selling the sword', offer);
  assert.equal(Math.floor(w.pursesOf('realm')!.gold(toby.post.key)), pg0 - offer, 'the purse paid it'); assert.ok(!items(ch).some((i: any) => i.sid === blade.sid), 'the sword left the pack');
  assert.equal(g1.filter(e => e.op === 'counter.sell' && e.category === 'shop_sell').length, 1);
  assert.match(w.counter('Garrick', { op: 'sell', at: toby.nid, item: blade.sid })!, /not in your backpack/, 'no second sale of the same piece');
  /* the x2 cap: a valorite exceptional sword is dear, but never worth more than twice the plain one */
  const rich = SF.newItem('sword', 1, { cond: 100, maxc: 100, material: 'valorite', quality: 'exceptional' }); ch.pack.items.push(rich); w.inventoryChanged(a, true);
  const richOffer = SF.sellPrice(rich, ECONOMY.sellRate); assert.ok(richOffer > plainOne && richOffer <= 2 * plainOne, 'premium for rare metal, capped: ' + richOffer + ' vs ' + plainOne);
  assert.equal(w.counter('Garrick', { op: 'open', at: toby.nid }), null); const shown = lastCounter(out, a).offers[rich.sid];   // the shelf now holds one sword of the first sale: a glut pays a little less (src/market.js)
  assert.ok(shown > 0 && shown <= richOffer, 'the market curve only trims the gear price: ' + shown + ' vs ' + richOffer);
  assert.equal(w.counter('Garrick', { op: 'sell', at: toby.nid, item: rich.sid }), null); ledgerStep('selling the valorite sword', shown);
  /* a purse that cannot pay: all or nothing for one piece; for a stack, as many as it holds, the rest stays in the pack */
  const left = SF.count(ch.pack, 'ironbar'); assert.ok(left >= 0);
  SF.addItem(ch.pack, SF.newItem('ironbar', 9)); w.inventoryChanged(a, true); const bar = ch.pack.items.find((i: any) => i.id === 'ironbar')!; const inPack = bar.qty;
  const unit = SF.sellPrice(SF.newItem('ironbar', 1), ECONOMY.sellRate); assert.ok(unit > 0);
  const pp = w.pursesOf('realm')!.of(toby.post.key); pp.g = unit - 1;
  assert.match(w.counter('Garrick', { op: 'sell', at: toby.nid, item: bar.sid, qty: 3 })!, /cannot|can't|afford|pay|purse|coin|gold/i, 'a purse that holds less than one unit pays nothing');
  assert.equal(bar.qty, inPack, 'and takes nothing'); assert.equal(gold(ch), book);
  pp.g = unit * 2 + Math.floor(unit / 2); const before = gold(ch);
  assert.equal(w.counter('Garrick', { op: 'sell', at: toby.nid, item: bar.sid, qty: 5 }), null);
  assert.equal(gold(ch) - before, unit * 2, 'two paid for, no more than the purse held'); assert.equal(ch.pack.items.find((i: any) => i.id === 'ironbar')!.qty, inPack - 2, 'three kept in the pack');
  assert.ok(lastCounter(out, a).say, 'the keeper says it can pay no more'); assert.ok(w.pursesOf('realm')!.of(toby.post.key).g >= 0);
  ledgerStep('a part sale', unit * 2); canWalk(w, a, 'after selling');

  /* ---- 8. the till: bank everything, and the books agree ---- */
  const bank = standBeside(w, a, 'Aldous Penwright, West Bank banker'); const total = gold(ch);
  assert.equal(w.counter('Garrick', { op: 'depositgold', at: bank.nid }), null); assert.equal(SF.count(ch.pack, 'gold'), 0); assert.equal(SF.count(ch.bank, 'gold'), total);
  ledgerStep('banking', 0);
  const spent = 100 - total; assert.ok(total > 0);
  const kept = items(ch).filter((i: any) => i.id !== 'gold'); for (const i of kept) assert.ok(i.qty >= 1 && Number.isInteger(i.qty), 'sane quantity ' + i.id);
  assert.ok(Object.entries(ch.skills).every(([k, v]: any) => v.v >= (skill0 as any)[k]), 'no skill fell during the whole journey'); assert.ok(SF.totalSkill(ch) <= SF.SKILL_CAP);
  void spent;
});
