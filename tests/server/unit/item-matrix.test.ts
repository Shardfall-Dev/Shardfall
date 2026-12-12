/* QA-434 W1 item matrix: every registered item definition, in every material and quality the Game Master menu offers for it
   (src/gm.js gmFit: metals for metal gear, hides for leather, woods for wooden weapons; Poor / Normal / Exceptional for anything
   wearable), made exactly as the GM spawn makes it (SF.EQ.make), then checked
     - on the rules: a name without "undefined"/"NaN", a finite weight, value and sell price, whole durability that starts full,
       weapon damage and armour/shield protection that are finite and ordered Poor ≤ Normal ≤ Exceptional,
     - online: carried by a character in a real server World, equipped and taken off again through the World's own item command
       when it has a slot, saved as rows (rowsOf), sent through JSON like the database's jsonb, read back by the adapter's
       characterFromRows, passing the load-time stored-item check (checkStoredItem) with every field unchanged,
     - offline: the save's JSON round trip, SF.EQ.normalize and SF.EQ.audit leave it whole.
   The counts are printed so the QA report quotes what ran; nothing here is an invented number. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { rowsOf, stamp, allItems } from '../../../server/src/world/items';
import { World } from '../../../server/src/world/world';
import COL = require('../../../shared/collision');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const EQ = SF.EQ; const CR = SF.CREATION;
const QUALS = ['low', 'normal', 'exceptional'];
/* the GM menu's choices (src/gm.js gmMats, gmFit, gmCatalog) */
const gmMats = (prim: string) => prim === 'metal' ? Object.keys(EQ.METAL_ARMOR) : prim === 'hide' ? Object.keys(EQ.HIDES) : prim === 'wood' && SF.WOOD ? Object.keys(SF.WOOD) : [];
const inGmMenu = (k: string) => { const d = SF.ITEMS[k]; return !(d.cat === 'protected' || d.cat === 'quest' || EQ.LEGACY[k] || (d.slot === 'armor' && !d.fam)); };
const isGearish = (k: string) => { const d = SF.ITEMS[k]; return !d.stack && (EQ.isGear(k) || SF.WEARABLE(k)); };
function variants(k: string) {
  const d = SF.ITEMS[k];
  if (!isGearish(k)) return [{ id: k, mat: undefined as string | undefined, quality: undefined as string | undefined, qty: d.stack ? 7 : 1 }];
  const mats = gmMats(d.prim); const out = [];
  for (const m of mats.length && !d.fixedMat ? mats : [undefined]) for (const q of QUALS) out.push({ id: k, mat: m, quality: q, qty: 1 });
  return out;
}
const make = (v: ReturnType<typeof variants>[number]) => isGearish(v.id) ? EQ.make(v.id, { material: v.mat, quality: v.quality, origin: 'gm' }) : SF.newItem(v.id, v.qty);
const tag = (v: any) => `${v.id}${v.mat ? '/' + v.mat : ''}${v.quality ? '/' + v.quality : ''}`;
const fin = (x: any) => typeof x === 'number' && Number.isFinite(x);
const strip = (it: any) => { const o: any = {}; for (const k of Object.keys(it).sort()) if (k !== 'uid' && k !== 'sid') o[k] = it[k]; return JSON.parse(JSON.stringify(o)); };

let n = 0;
function strongman() {
  const v = R.validateCreation({ name: 'Matrix', look: CR.defaultLook('male'), str: 60, dex: 10, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.str = 125; ch.dex = 100; ch.int = 100;   // GM-strong: every strength requirement met, so a refusal is never the stat gate
  for (const s of Object.keys(ch.skills)) ch.skills[s].v = 1000;
  return ch;
}
function openSpot() {
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) if (stand(x, y) && stand(x + 2, y) && stand(x, y + 2)) return { x, y };
  throw new Error('no spot');
}

test('QA-434 W1: every item, material and quality holds its numbers, survives the server rows and the offline save', () => {
  const ids = Object.keys(SF.ITEMS);
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  w.setSink(() => {});
  const ch = strongman(); const o = openSpot();
  const a = w.add({ characterId: 'm', accountId: 'acc-m', realmId: 'realm', info: { characterId: 'm', name: 'Matrix', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: o, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  // take everything off so each slot is free for the piece under test
  for (const s of Object.keys(a.ch.equip)) if (a.ch.equip[s]) assert.equal(w.item('m', { op: 'unequip', slot: s }), null, 'unequip starter ' + s);
  const fails: string[] = []; const F = (v: any, why: string) => fails.push(tag(v) + ': ' + why);
  const count = { defs: ids.length, gmMenu: 0, variants: 0, gear: 0, weapons: 0, armour: 0, shields: 0, equipped: 0, rows: 0 };
  const byDef: Record<string, any[]> = {};
  for (const k of ids) {
    if (inGmMenu(k)) count.gmMenu++;
    for (const v of variants(k)) {
      count.variants++; const d = SF.ITEMS[k]; let it: any;
      try { it = make(v); } catch (e: any) { F(v, 'make threw ' + e.message); continue; }
      (byDef[k] = byDef[k] || []).push({ v, it });
      // ---- rules ----
      const nm = SF.itemName(it), full = EQ.fullName(it);
      if (typeof nm !== 'string' || !nm.trim() || /undefined|NaN|null|\[object/.test(nm + full)) F(v, 'bad name ' + JSON.stringify([nm, full]));
      if (!fin(SF.itemKg(it)) || SF.itemKg(it) < 0) F(v, 'weight ' + SF.itemKg(it));
      if (!fin(EQ.value(it)) || EQ.value(it) < 0) F(v, 'value ' + EQ.value(it));
      if (SF.sellPrice && (!fin(SF.sellPrice(it)) || SF.sellPrice(it) < 0)) F(v, 'sell price ' + SF.sellPrice(it));
      if (isGearish(k)) {
        count.gear++;
        if (v.quality && it.quality !== v.quality && SF.QUALITY_CATS[d.cat]) F(v, 'quality not kept: ' + it.quality);
        if (v.mat && it.material !== v.mat) F(v, 'material not kept: ' + it.material);
        if (it.omax !== undefined && !(Number.isSafeInteger(it.omax) && it.omax > 0 && it.cond === it.omax && it.maxc === it.omax)) F(v, 'durability ' + JSON.stringify([it.cond, it.maxc, it.omax]));
        if (d.fam && d.fam !== 'jewelry' && it.omax === undefined) F(v, 'family gear without durability');
      }
      if (d.wpn) {
        count.weapons++;
        const dm = SF.itemDamage(it); if (!dm || !fin(dm.range[0]) || !fin(dm.range[1]) || dm.range[0] > dm.range[1] || dm.range[1] <= 0) F(v, 'damage ' + JSON.stringify(dm && dm.range));
      }
      if (d.cat === 'armor' && d.fam) { count.armour++; const p = EQ.protection(it); if (!fin(p) || p < 0 || (EQ.FAMILIES[d.fam].ar > 0 && p <= 0)) F(v, 'protection ' + p); }
      if (d.cat === 'shield') { count.shields++; const p = EQ.shieldAR(it); if (!fin(p) || p <= 0) F(v, 'shield AR ' + p); }
      // ---- online: carried, worn and taken off through the World, saved as rows, read back ----
      it = JSON.parse(JSON.stringify(it)); a.ch.pack.items.push(it); stamp(SF, allItems(a.ch));
      if (d.slot && EQ.SLOT[d.slot]) {
        const r = w.item('m', { op: 'equip', item: it.sid });
        if (r !== null) F(v, 'online equip refused: ' + r);
        else if (a.ch.equip[d.slot] !== it) F(v, 'online equip put it elsewhere');
        else {
          count.equipped++;
          const rows = rowsOf(a.ch).filter(x => x.id === it.sid);
          if (rows.length !== 1 || rows[0].container !== 'equip' || rows[0].slot !== d.slot) F(v, 'worn row ' + JSON.stringify(rows));
          else { const why = R.checkStoredItem(JSON.parse(JSON.stringify(rows[0]))); if (why) F(v, 'worn row quarantined: ' + why); }
          const u = w.item('m', { op: 'unequip', slot: d.slot }); if (u !== null) F(v, 'online unequip refused: ' + u);
        }
      }
      const rows = JSON.parse(JSON.stringify(rowsOf(a.ch).filter(x => x.id === it.sid)));
      if (rows.length !== 1) { F(v, 'not in the saved rows'); } else {
        count.rows++;
        const why = R.checkStoredItem(rows[0]); if (why) F(v, 'row quarantined: ' + why);
        const back = R.characterFromRows({ name: 'x', str: 1, dex: 1, int: 1, skills: {}, stat_locks: {}, appearance: {} }, rows);
        const got = back.pack.items[0] || back.bank.items[0];
        assert.ok(got, tag(v));
        if (JSON.stringify(strip(got)) !== JSON.stringify(strip(it))) F(v, 'row round trip changed it: ' + JSON.stringify([strip(it), strip(got)]));
      }
      const i = a.ch.pack.items.indexOf(it); if (i >= 0) a.ch.pack.items.splice(i, 1); else F(v, 'left the pack');
      // ---- offline save: JSON, normalize, audit ----
      const save = JSON.parse(JSON.stringify({ pack: { items: [it] }, bank: { items: [] }, equip: {} }));
      const fx = EQ.normalize(save); const au = EQ.audit(save);
      if (fx.removed || fx.reassigned || fx.fixedQty || !au.ok || JSON.stringify(strip(save.pack.items[0])) !== JSON.stringify(strip(it))) F(v, 'offline save ' + JSON.stringify([fx, au]));
    }
  }
  // ---- quality order: Poor ≤ Normal ≤ Exceptional for durability, damage and protection, material by material ----
  for (const k of Object.keys(byDef)) {
    const list = byDef[k]; if (list.length < 3 || !list[0].v.quality) continue;
    const mats = [...new Set(list.map(x => x.v.mat))];
    for (const m of mats) {
      const q = (name: string) => list.find(x => x.v.mat === m && x.v.quality === name)?.it; const lo = q('low'), no = q('normal'), ex = q('exceptional'); if (!lo || !no || !ex) continue;
      const v = { id: k, mat: m };
      const ord = (f: (x: any) => number, what: string) => { const xs = [lo, no, ex].map(f); if (xs.every(fin) && !(xs[0] <= xs[1] && xs[1] <= xs[2])) F(v, what + ' not ordered by quality ' + JSON.stringify(xs)); };
      if (lo.omax !== undefined) ord(x => x.omax, 'durability');
      if (SF.ITEMS[k].wpn) ord(x => SF.itemDamage(x).avg, 'damage');
      if (SF.ITEMS[k].cat === 'armor' && SF.ITEMS[k].fam) ord(x => EQ.protection(x), 'protection');
      if (SF.ITEMS[k].cat === 'shield') ord(x => EQ.shieldAR(x), 'shield AR');
      ord(x => EQ.value(x), 'value');
    }
  }
  console.log('item matrix counts ' + JSON.stringify(count) + ' weapon rows ' + SF.WEAPON_ROWS.length + ' failures ' + fails.length);
  assert.deepEqual(fails, []);
});
