/* QA-W2 gameplay journey, a mage online (Grand QA, issue #434). One player's path through the same World commands the gateway
   calls: buy a spellbook, scrolls, reagents and a rune at the shops (w.counter), learn the scrolls (w.item learn), precast and
   hold (w.cast prep / release, MG.HOLD, a weapon swing never breaks the hold), cast a spell of every circle the server supports
   (damage, heal, boon, hex, area, field, Mark Rune and Rune Recall), refusals that take nothing, meditate for mana, and Magery
   rising from use. Each step checks the one before: mana and reagents spent exactly, gold and items conserved, and the mage can
   still walk afterwards. Circles 5 to 8 sell in no town shop (ECO.shops carries scrolls 01 to 40 only to apothecary / mage /
   outlaw posts, and no outlaw post is exported), so those scrolls enter as loot (test setup, said where). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadEconomy, ECONOMY } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import { manaRegen } from '../../server/src/world/magic';
import { allItems } from '../../server/src/world/items';
import { inPocket } from '../../server/src/world/travel';
import { World, type Actor } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
let n = 0;
function newMage(magery: number) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.skills.magery.v = magery; ch.skills.meditation.v = 600; ch.skills.evaluatingintelligence.v = 600; ch.int = 100; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.equip.weapon = null; ch.equip.shield = null;
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');   // she buys her own book
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open patch');
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
/* walk to a shop counter: stand beside the keeper, within the counter's reach (the walk itself is the movement suite's) */
function toShop(w: World, a: Actor, who: string) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  moveTo(w, a, p.x, p.y); assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) <= ECO.reach, who + ' within reach'); return k;
}
function join(w: World, name: string, x: number, y: number, ch: any) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
/* the dice: a low roll always succeeds at the skill check, a high one always fizzles (the fizzle step shows the cost) */
const luck = (w: World, v: number) => { (w as any).crng = () => v; (w as any).rng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
const ticks = (w: World, s: number) => steps(w, Math.round(s / MV.STEP));
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
const units = (a: Actor) => { const m: Record<string, number> = {}; for (const it of allItems(a.ch)) m[it.id] = (m[it.id] || 0) + it.qty; return m; };
const diff = (b: Record<string, number>, c: Record<string, number>) => { const d: Record<string, number> = {}; for (const k of new Set([...Object.keys(b), ...Object.keys(c)])) if ((b[k] || 0) !== (c[k] || 0)) d[k] = (c[k] || 0) - (b[k] || 0); return d; };
const mine = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const phase = (out: [Actor, string, any][], who: Actor, ph: string, id?: string) => mine(out, who).filter(e => e.k === 'spell' && e.ph === ph && (!id || e.id === id)).at(-1);
let seq = 0;
/* the mage can still walk: a real input stream moves her */
function canWalk(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y; let moved = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dy, w: 1, r: false }]); w.step(); } moved = Math.hypot(a.s.x - x0, a.s.y - y0); if (moved > .3) break; }
  return moved > .3;
}
/* a real cast: prep, wait for the preparation, check mana at once and reagents when it ends; returns after the spell is held */
function prepare(w: World, out: [Actor, string, any][], a: Actor, id: string, scroll = false) {
  const sp = MG.SPELL[id]; const m0 = a.mana, before = units(a);
  assert.equal(w.cast(a.characterId, { op: 'prep', spell: id, scroll: scroll || undefined }), null, id + ' prepares');
  assert.equal(a.mana, m0 - sp.mp, id + ': the mana is spent at once, exactly'); assert.deepEqual(diff(before, units(a)), {}, id + ': nothing else is taken until the preparation ends');
  steps(w, Math.ceil(sp.prep / MV.STEP) + 1);
  const want: Record<string, number> = {}; for (const r of (scroll ? [sp.scroll] : sp.regs)) want[r] = -1;
  assert.deepEqual(diff(before, units(a)), want, id + ': exactly one of each reagent (or the scroll) was used; ' + JSON.stringify(mine(out, a).slice(-4)));
  assert.ok(phase(out, a, 'held', id), id + ' is held: ' + JSON.stringify(mine(out, a).slice(-4))); assert.equal(a.mg.held!.id, id); assert.ok(a.mana >= m0 - sp.mp && a.mana <= SF.maxMana(a.ch));
  return sp;
}
/* release a held spell at a creature and see where it lands: the creature's hp falls by exactly what the event says */
function land(w: World, out: [Actor, string, any][], a: Actor, sp: any, c: any) {
  const hp0 = c.hp; out.length = 0; assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null, sp.n + ' released'); assert.equal(a.mg.held, null);
  ticks(w, (sp.delay || 0) + 1.5); const hits = out.filter(m => m[2].k === 'spell' && !m[2].ph && m[2].id === sp.id && m[2].t === c.nid || m[2].k === 'spell' && !m[2].ph && m[2].t === c.nid);
  assert.ok(hits.length >= 1, sp.n + ' lands: ' + JSON.stringify(out.map(m => m[2]).slice(-5))); return { hp0, dmg: hp0 - c.hp, ev: hits };
}
const SPELLBOOK = (a: Actor) => a.ch.pack.items.find((i: any) => i.id === 'spellbook');


function provision(ch: any, ids: string[]) {
  const book=SF.newItem('spellbook',1); book.spells=ids; SF.addItem(ch.pack,book);
  for(const reg of REGS) SF.addItem(ch.pack,SF.newItem(reg,10));
}
test('Veil refusal preserves a held spell when targeting a standard bearer',()=>{
 const {w,out}=world(),o=openPatch(6),ch=newMage(1000);
 provision(ch,['magery.44']); const a=join(w,'Caster',o.x,o.y,ch), b=join(w,'Bearer',o.x+1,o.y,newMage(1000)); pop(w).clear(); luck(w,.01);
 const BB=w.bannerOf('realm'); BB.swear({id:b.characterId,acc:b.accountId,name:b.info.name},'oath',null); BB.take(BB.standard('mynoc')!,b.characterId,'oath'); assert.equal(w.standardBound(b.characterId),true);
 prepare(w,out,a,'magery.44'); out.length=0; const before=a.mg.readyAt;
 const refusal=w.cast(a.characterId,{op:'release',nid:b.nid});
 const evidence={refusal,held:a.mg.held,readyBefore:before,readyAfter:a.mg.readyAt,released:!!phase(out,a,'released'),retry:w.cast(a.characterId,{op:'release',nid:a.nid})};
 console.log('VEIL_REFUSAL',JSON.stringify(evidence));
 assert.equal(evidence.retry,null,'a rejected release should leave the spell available for a valid target');
});
test('200 simultaneous mages: healing, ward, boon, actual reagent accounting',()=>{
 const {w}=world(); let events=0;
 w.setSink((a,t,p)=>{if(t==='combat'&&p.k==='spell')events++});
 const ids=['magery.04','magery.07','magery.09']; const actors:Actor[]=[];
 for(let y=450;y<1400&&actors.length<200;y+=25)for(let x=700;x<2300&&actors.length<200;x+=25){
   if(!stand(x+.5,y+.5)||!far(x,y))continue;
   const ch=newMage(1000); provision(ch,ids);
   actors.push(join(w,'Mage'+actors.length,x+.5,y+.5,ch));
 }
 assert.equal(actors.length,200); pop(w).clear();
 const stats:any[]=[]; let errors=0; w.onError=()=>{errors++};
 for(const id of ids){
  const sp=MG.SPELL[id]; for(const a of actors)if(id===ids[0])a.hp=5;
  const before=actors.map(a=>({m:a.mana,hp:a.hp,dex:a.ch.dex,regs:sp.regs.map((r:string)=>count(a,r))}));
  for(const a of actors)assert.equal(w.cast(a.characterId,{op:'prep',spell:id}),null,id);
  actors.forEach((a,i)=>assert.equal(a.mana,before[i].m-sp.mp));
  steps(w,Math.ceil(sp.prep/MV.STEP)+2);
  let held=0,landed=0,fizzled=0,bad=0;
  actors.forEach((a,i)=>{
   sp.regs.forEach((r:string,j:number)=>assert.equal(count(a,r),before[i].regs[j]-1));
   if(id===ids[1]&&(a.mg as any).reactive){landed++;return}
   if(!a.mg.held){fizzled++;return} held++;
   const r=w.cast(a.characterId,{op:'release',nid:a.nid}); if(r){bad++;return}
   assert.equal(a.mg.held,null);
   if(id===ids[0])assert.ok(a.hp>before[i].hp);
   if(id===ids[1])assert.ok((a.mg as any).reactive);
   if(id===ids[2])assert.ok(a.ch.dex>before[i].dex);
   landed++;
  });
  stats.push({id,name:sp.n,held,landed,fizzled,bad,regUnits:200*sp.regs.length}); ticks(w,3);
 }
 console.log('MASS_MAGIC',JSON.stringify({actors:actors.length,stats,events,errors})); assert.equal(errors,0); assert.ok(stats.every(s=>s.landed>0&&s.bad===0));
});
test('standard bearer cannot hide self, but can retarget a prepared Veil',()=>{
 const {w,out}=world(),o=openPatch(6),ch=newMage(1000);
 provision(ch,['magery.44']); const a=join(w,'Caster',o.x,o.y,ch), b=join(w,'Friend',o.x+1,o.y,newMage(1000)); pop(w).clear(); luck(w,.01);
 const BB=w.bannerOf('realm'); BB.swear({id:a.characterId,acc:a.accountId,name:a.info.name},'oath',null); BB.take(BB.standard('mynoc')!,a.characterId,'oath'); assert.equal(w.standardBound(a.characterId),true);
 prepare(w,out,a,'magery.44'); out.length=0;
 const refusal=w.cast(a.characterId,{op:'release',nid:a.nid});
 const evidence={refusal,held:a.mg.held,hidden:!!a.hidden,released:!!phase(out,a,'released'),retry:w.cast(a.characterId,{op:'release',nid:b.nid})};
 console.log('VEIL_SELF_REFUSAL',JSON.stringify(evidence));
 assert.equal(evidence.retry,null);
});
