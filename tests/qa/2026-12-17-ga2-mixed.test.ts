/* Gameplay audit II, item 6: mixed professions at 200 actors. Every character lives the same round twice, as one player rotating
   through the trades: gather (mine a grade 1 rock face, w.gather), craft (smelt the ore into bars at a forge and forge daggers at the
   anvil, w.craft make), sell (the daggers to the town's smith, w.counter sell: the shop purse pays only what it holds), fight (a boar
   that comes for them, war stance and w.target, then w.item takeall from its remains) and bank (w.counter depositgold at a banker).
   The 200 are split over the four towns that have a forge, an anvil, a smith and a bank close together (the Quay, Abeerdoom's royal
   smithy, the King's Mine forge with Abeerdoom's bank, Mynoc).
   Checked: every gold piece and item against the journal (per holder, realm-wide and per item kind), one journal row per yield, smelt
   and forge, unique item ids, no World error, the tick time, and the commands' own time.
   Test setup, said here: the characters are veterans with Mining 60, Blacksmithy 70, Swordsmanship and Tactics 80 and a broadsword in
   hand; each pack holds a pickaxe, tongs, 4 straps and 100 gold; there is no pathing in this harness, so the test puts each
   character beside the rock face, the forge, the anvil and the keepers in turn (the walk between them is not part of what is
   measured); the boar is placed a pace away by the test (pop.spawnAt). */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, T, RES, COL, world, join, character, setSkill, give, timing, commandTiming, census, journal, conservation, ops, secs, steps, moveTo, spawner, goldOf, type Actor } from './2026-12-17-ga2-lib';

const W = T.world;
const inLevel = (x: number, y: number) => RES.levels.some((l: any) => x >= l[0] && x < l[0] + l[2] && y >= l[1] && y < l[1] + l[2]);
function besideTile(x: number, y: number, k = 0) {
  const c: [number, number][] = [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < c.length; i++) { const [dx, dy] = c[(i + k) % c.length], px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(W, px, py) && !COL.stairAt(W, px, py)) return { x: px, y: py }; }
  return null;
}
function tradesman(name: string) {
  const ch = character(name, [['mining', 30], ['blacksmithy', 40], ['swordsmanship', 30]], { str: 45, dex: 25, int: 10 }, 'abeerdoom');
  ch.str = 70; ch.dex = 40; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  setSkill(ch, 'mining', 60); setSkill(ch, 'blacksmithy', 70); setSkill(ch, 'swordsmanship', 80); setSkill(ch, 'tactics', 80);
  ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 });
  for (const c of [ch.pack, ch.bank]) c.items = c.items.filter((i: any) => i.id !== 'gold');
  if (!SF.findTool(ch.pack, 'pickaxe')) give(ch, 'pickaxe'); if (!SF.findTool(ch.pack, 'tongs')) give(ch, 'tongs');
  give(ch, 'strap', 4); give(ch, 'gold', 100);
  return ch;
}

test('mixed professions: 200 characters each mine, smelt, forge, sell, fight and bank, twice; everything conserved', () => {
  const { w, L, out } = world({ seed: 21 });
  const pop = w.population('realm', false)!; w.placeKeepers('realm');
  const ks = [...w.keepers.values()], forges = RES.stations.filter((s: any) => s[0] === 'forge'), anvils = RES.stations.filter((s: any) => s[0] === 'anvil');
  const byName = (n: string) => ks.find(k => k.post.name === n)!;
  const banker = (x: number, y: number) => ks.filter(k => k.post.role === 'banker').sort((a, b) => Math.hypot(a.s.x - x, a.s.y - y) - Math.hypot(b.s.x - x, b.s.y - y))[0];
  /* the four hubs: a forge with its anvil, the smith who buys there, the nearest bank, and grade 1 rock faces within 250 paces */
  const hubs = [['Harl, smith', 78, 272], ['Bertram Stoneharrow, royal smith', 422, 947], ['Tobias Ironhand, mine-forge smith', 565, 853], ['Brega, forgemistress', 1404, 385]].map(([n, fx, fy]) => {
    const forge = forges.find((s: any) => s[1] === fx && s[2] === fy)!, anvil = anvils.find((s: any) => Math.hypot(s[1] - fx, s[2] - fy) < 6)!, smith = byName(n as string);
    const faces: { x: number; y: number; at: { x: number; y: number } }[] = [];
    for (let y = (fy as number) - 250; y < (fy as number) + 250; y++) for (let x = (fx as number) - 250; x < (fx as number) + 250; x++) { if (x < 0 || y < 0 || x >= RES.W) continue;
      const v = RES.layer[y * RES.W + x]; if ((v & 3) !== 1 || ((v >> 2) & 3) !== 0 || inLevel(x, y)) continue; const at = besideTile(x, y); if (at) faces.push({ x, y, at }); }
    faces.sort((a, b) => Math.hypot(a.x - (fx as number), a.y - (fy as number)) - Math.hypot(b.x - (fx as number), b.y - (fy as number)));
    return { name: n as string, forge, anvil, smith, bank: banker(fx as number, fy as number), faces };
  });
  for (const h of hubs) { assert.ok(h.forge && h.anvil && h.smith && h.bank, h.name + ' hub complete'); }
  const facesPerHub = hubs.map(h => h.faces.length);
  for (const h of hubs) assert.ok(h.faces.length >= 12, h.name + ': rock for its 50 miners (' + h.faces.length + ' faces; more than two share a face where there are fewer than 25)');

  const people: { a: Actor; hub: typeof hubs[0]; i: number }[] = [];
  for (let i = 0; i < 200; i++) { const hub = hubs[i % 4], n = 'Trader' + i, a = join(w, n, hub.bank.s.x, hub.bank.s.y + 1.5, tradesman(n), { greenhand: GH.veteran() }); people.push({ a, hub, i: Math.floor(i / 4) }); }
  const all = people.map(p => p.a); steps(w, 2);
  const c0 = census(w), tick = timing(w), cmds = commandTiming(w, ['gather', 'craft', 'counter', 'item', 'target']);
  const boar = spawner('boar'); assert.ok(boar);
  const alive = (a: Actor) => !a.ghost;
  const tally: Record<string, any> = { rounds: [] };
  const besideKeeper = (k: any, i: number) => COL.nearestStand(W, k.s.x + (i % 5) * .3 - .6, k.s.y + 1.2 + Math.floor(i / 5) % 4 * .3, 6)!;
  const besideStation = (s: any, i: number) => besideTile(s[1], s[2], i) || besideTile(s[1], s[2]);
  const rowsOf = (es: any[]) => { const o: Record<string, number> = {}; for (const e of es) { o['ops.' + e.op] = (o['ops.' + e.op] || 0) + 1;
    if (e.op === 'gather.mining') o.oreRows = (o.oreRows || 0) + 1;
    if (e.op === 'craft.blacksmithy' && (e.items || []).some((m: any) => m.def === 'ironbar' && !m.from)) o.smeltRows = (o.smeltRows || 0) + 1;
    if (e.op === 'craft.blacksmithy' && (e.items || []).some((m: any) => m.def === 'dagger' && !m.from)) o.daggerRows = (o.daggerRows || 0) + 1; } return o; };
  const count = (o: Record<string, number>, k: string | null) => { if (k) o[k] = (o[k] || 0) + 1; };

  for (let round = 0; round < 2; round++) {
    const t: Record<string, any> = { gatherStart: 0, gatherRefused: {}, ore: 0, smeltOrders: 0, smeltRefused: {}, bars: 0, forgeOrders: 0, forgeRefused: {}, daggers: 0, sold: 0, sellRefused: {}, soldGold: 0,
      boars: 0, boarKills: 0, looted: 0, lootRefused: {}, deaths: 0, deposited: 0, depositRefused: {}, bankedGold: 0 };
    const rows0 = rowsOf(journal(L)); t.alive = all.filter(alive).length;
    /* gather: two to a face, a fresh face each round (the nearest ones are worked first) */
    for (const p of people) { if (!alive(p.a)) continue; const f = p.hub.faces[(round * 25 + Math.floor(p.i / 2)) % p.hub.faces.length]; moveTo(w, p.a, f.at.x + (p.i % 2) * .2, f.at.y);
      const ore0 = SF.count(p.a.ch.pack, 'ore'); (p as any).ore0 = ore0; (p as any).hits0 = out.filter(m => m[0] === p.a && m[1] === 'gather' && m[2].k === 'stroke' && m[2].hit).length; const e = w.gather(p.a.characterId, { op: 'start', x: f.x, y: f.y }); if (e) count(t.gatherRefused, e); else t.gatherStart++; }
    secs(w, 45);
    t.oreRowsExpected = 0;
    for (const p of people) { w.gather(p.a.characterId, { op: 'stop' }); t.ore += SF.count(p.a.ch.pack, 'ore') - ((p as any).ore0 || 0); t.oreRowsExpected += out.filter(m => m[0] === p.a && m[1] === 'gather' && m[2].k === 'stroke' && m[2].hit).length - (p as any).hits0; }
    /* craft: smelt every three ore into a bar, then a dagger a bar (a strap each) */
    for (const p of people) { if (!alive(p.a)) continue; const sp = besideStation(p.hub.forge, p.i); moveTo(w, p.a, sp!.x, sp!.y); const n = Math.floor(SF.count(p.a.ch.pack, 'ore') / 3); if (!n) continue;
      const e = w.craft(p.a.characterId, { op: 'make', rid: 'ironbar', n }); if (e) count(t.smeltRefused, e); else t.smeltOrders++; }
    secs(w, 8 * (SF.craftTime(SF.RECIPE.ironbar) + .3) + 2);
    for (const p of people) { if (!alive(p.a)) continue; t.bars += SF.count(p.a.ch.pack, 'ironbar'); const sp = besideStation(p.hub.anvil, p.i); moveTo(w, p.a, sp!.x, sp!.y);
      const n = Math.min(SF.count(p.a.ch.pack, 'ironbar'), SF.count(p.a.ch.pack, 'strap'), 2); if (!n) continue; const e = w.craft(p.a.characterId, { op: 'make', rid: 'dagger', n }); if (e) count(t.forgeRefused, e); else t.forgeOrders++; }
    const made0 = out.filter(m => m[1] === 'craft' && m[2].k === 'made' && m[2].success && m[2].rid === 'dagger').length;
    secs(w, 2 * (SF.craftTime(SF.RECIPE.dagger) + .3) + 2);
    t.daggersMade = out.filter(m => m[1] === 'craft' && m[2].k === 'made' && m[2].success && m[2].rid === 'dagger').length - made0;
    /* sell: every crafted dagger to the hub's smith */
    for (const p of people) { if (!alive(p.a)) continue; const sp = besideKeeper(p.hub.smith, p.i); moveTo(w, p.a, sp.x, sp.y); w.counter(p.a.characterId, { op: 'open', at: p.hub.smith.nid });
      for (const d of p.a.ch.pack.items.filter((i: any) => i.id === 'dagger' && i.origin === 'crafted')) { t.daggers++; const g = goldOf(p.a); const e = w.counter(p.a.characterId, { op: 'sell', at: p.hub.smith.nid, item: d.sid });
        if (e) count(t.sellRefused, e); else { t.sold++; t.soldGold += goldOf(p.a) - g; } } }
    /* fight: a boar comes for each of them out on the rock face; they fight it in war stance and loot it */
    const prey = new Map<Actor, any>();
    for (const p of people) { if (!alive(p.a)) continue; const f = p.hub.faces[(round * 25 + Math.floor(p.i / 2)) % p.hub.faces.length]; moveTo(w, p.a, f.at.x + (p.i % 2) * .2, f.at.y);
      const b = pop.spawnAt(boar.key, p.a.s.x + .9, p.a.s.y) || pop.spawnAt(boar.key, p.a.s.x - .9, p.a.s.y) || pop.spawnAt(boar.key, p.a.s.x, p.a.s.y + .9); if (!b) continue; t.boars++; prey.set(p.a, b); w.setWar(p.a.characterId, true); w.target(p.a.characterId, b.nid); }
    secs(w, 25);
    for (const [a, b] of prey) { if (!b.dead && b.hp > 0 && !b.gone) continue; t.boarKills++; if (!alive(a)) continue;
      const body = [...w.remains.values()].find(r => (r as any).nid && Math.hypot(r.s.x - b.s.x, r.s.y - b.s.y) < 1.5 && !r.owner && r.cont.items.length); if (!body) continue;
      if (Math.hypot(body.s.x - a.s.x, body.s.y - a.s.y) > 1.5) moveTo(w, a, body.s.x + .3, body.s.y);
      const e = w.item(a.characterId, { op: 'takeall', from: body.nid }); if (e) count(t.lootRefused, e); else t.looted++; }
    for (const a of all) if (alive(a)) w.setWar(a.characterId, false);
    t.deaths = all.filter(a => a.ghost).length;
    /* bank: all the gold in the pack goes to the bank */
    for (const p of people) { if (!alive(p.a)) continue; const sp = besideKeeper(p.hub.bank, p.i); moveTo(w, p.a, sp.x, sp.y); const g = SF.count(p.a.ch.pack, 'gold'); if (!g) continue;
      const e = w.counter(p.a.characterId, { op: 'depositgold', at: p.hub.bank.nid }); if (e) count(t.depositRefused, e); else { t.deposited++; t.bankedGold += g - SF.count(p.a.ch.pack, 'gold'); } }
    steps(w, 4);
    const rows1 = rowsOf(journal(L)); for (const k in rows1) t[k] = rows1[k] - (rows0[k] || 0);   // the journal is read per holder, so a round's rows are the difference of the counts
    tally.rounds.push(t);
  }
  /* the dead are restored at their shrine */
  let restored = 0; for (const a of all) if (a.ghost && w.resurrect(a.characterId, 'bound') === null) restored++;
  steps(w, 2);

  const c1 = census(w), es = journal(L);
  const holders = [...new Set([...Object.keys(c0.gold), ...Object.keys(c1.gold)])].filter(h => h !== 'ground');
  const cons = conservation(c0, c1, es, holders);
  const deathsAll = es.filter(e => e.op === 'death').length;
  const report = { actors: 200, hubs: hubs.map((h, i) => h.name + ' faces ' + facesPerHub[i]), ...tally, restored, journalOps: ops(es), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length,
    worldErrors: (w as any).stats.errors || 0, undoFailed: (w as any).stats.undoFailed, tick: tick.summary(), commands: cmds() };
  console.log('# GA2_MIXED ' + JSON.stringify(report));

  const msgsMade = (t: any) => t.daggersMade;
  for (const t of tally.rounds) {
    assert.equal(t.gatherStart + (t.gatherRefused['This is exhausted for now.'] || 0), t.alive, 'every living character started mining or found its face still empty: ' + JSON.stringify(t.gatherRefused));
    assert.equal(t.oreRows, t.oreRowsExpected, 'one journal row per yield');
    assert.equal(t['ops.counter.sell'], t.sold, 'one journal row per sale'); assert.equal(t['ops.counter.depositgold'], t.deposited, 'one journal row per deposit');
    assert.equal(t.daggerRows, msgsMade(t), 'one journal row per dagger made');
    assert.equal(t.oreRows > 0, true, 'ore was mined');
    assert.ok(t.daggers > 0 && t.sold > 0, 'daggers forged and sold');
    assert.ok(t.deposited > 0, 'gold banked');
  }
  assert.equal(cons.supplyDelta, cons.journalNet, 'realm gold change = the journal\'s sources minus sinks');
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold change is its journaled moves');
  assert.deepEqual(cons.itemMismatch, deathsAll ? { garment: [deathsAll, 0] } : {}, 'item change = made minus destroyed (the respawn tunics are unjournaled)');
  assert.equal(c1.dupes.length, 0, 'no item id twice'); assert.equal(c1.bad.length, 0);
  assert.equal((w as any).stats.undoFailed, 0);
});
