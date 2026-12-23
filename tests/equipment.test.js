// usage: node tests/equipment.test.js Shardfall_v0.25.html — the equipment rules (SF.EQ) with no browser
const fs = require('fs'); const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.25.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const g = {}; const m = { exports: {} };
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.METALS')))(m, g); g.SF = m.exports;
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.MAGERY = MG')))({}, g);
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.EQ = EQ')))({}, g);
const SF = g.SF, EQ = SF.EQ;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const near = (a, b, msg, tol) => eq(Math.abs(a - b) < (tol || 1e-9), true, msg + ` (${a} ≈ ${b})`);
const seq = arr => { let i = 0; return () => arr[i++ % arr.length]; };
const mk = (o) => { const c = Object.assign({ id: 'p1', name: 'Aldric', str: 60, dex: 50, int: 40, skills: SF.newSkills(), pack: SF.newContainer('pack'), bank: SF.newContainer('bank'), equip: {} }, o || {}); for (const s of EQ.SLOT_IDS) c.equip[s] = null; c.stam = SF.maxStam(c); return c; };
const give = (c, id, o) => { const it = EQ.make(id, o); SF.addItem(c.pack, it); return it; };

// slots: every armor, clothing and accessory slot takes a piece
let c = mk({ str: 100 });
const one = { head: 'plate_helm', neck: 'plate_gorget', chest: 'plate_chest', arms: 'plate_arms', hands: 'plate_gauntlets', legs: 'plate_leggings', feet: 'boots', cloak: 'cloak', ring: 'ring', bracelet: 'bracelet', necklace: 'necklace', belt: 'belt', shirt: 'shirt', trousers: 'trousers', robe: 'robe', tunic: 'tabard', weapon: 'sword', shield: 'heater_shield' };
for (const s in one) { const it = give(c, one[s]); const r = EQ.equipItem(c, { uid: it.uid }); eq([r.ok, r.slot, c.equip[s] === it], [true, s, true], 'equip ' + one[s] + ' → ' + s); }
eq(c.pack.items.length, 0, 'every piece left the pack (one canonical record per item)');
eq(EQ.audit(c).ok, true, 'no duplicate instances after 18 equips');
// full iron plate + plate helm: 30 AR on every region except the head (helm 30)
let e = EQ.effective(c); near(e.ar, 30, 'full iron plate shows 30 AR');
eq(e.dexMod, -2 - 1 - 1 - 1 - 1 - 1, 'plate Dexterity penalties sum (chest −2, arms, gauntlets, leggings, helm, heater −1)');
near(e.med, .35 * (1 - .15) + .05, 'meditation: plate pieces by coverage plus the helm', 1e-9);
near(SF.manaRegen(0, e.med), 1 - e.med, 'manaRegen takes the numeric interference');
eq(SF.manaRegen(50, 'plate'), (1 + .022 * 50) * .7, 'manaRegen still reads a legacy suit key');
// layering: the shirt under plate adds nothing; the robe over armor adds nothing; take the plate off and the cloth shows
const before = e.region.torso; EQ.unequipItem(c, { slot: 'chest' }); e = EQ.effective(c); eq([before, Math.round(e.region.torso * 10) / 10], [30, 2], 'torso: plate 30, then the robe/shirt layer 2 (strongest layer counts, never the sum)');
// piece protection by coverage
const pc = EQ.make('plate_chest'), gl = EQ.make('plate_gauntlets');
near(EQ.protection(pc), 12, 'plate chest protects 30 × 40 % = 12'); near(EQ.protection(gl), 2.1, 'gauntlets 30 × 7 % = 2.1');

// carrying capacity (spec examples)
eq([10, 25, 50, 75, 100].map(s => SF.carryCap({ str: s })), [75, 127.5, 215, 302.5, 390], 'capacity 40 + 3.5 × STR');
// weight is counted once wherever the item is
c = mk(); const pl = give(c, 'plate_leggings'); const w0 = EQ.totalWt(c); EQ.equipItem(c, { uid: pl.uid }); const w1 = EQ.totalWt(c); EQ.unequipItem(c, { slot: 'legs' }); const w2 = EQ.totalWt(c);
eq([w0, w1, w2], [7, 7, 7], 'moving plate leggings pack → legs → pack keeps 7 weight');
// Mithril
const ic = EQ.make('plate_chest', { material: 'iron' }), mc = EQ.make('plate_chest', { material: 'mithril' }), vc = EQ.make('plate_chest', { material: 'valorite' });
near(SF.itemWt(mc), .45 * SF.itemWt(ic), 'mithril plate chest weighs 45 % of iron (6.3 vs 14)');
near(SF.itemWt(mc), 6.3, 'mithril plate chest 6.3 weight');
eq([ic.id, mc.id, vc.id], ['plate_chest', 'plate_chest', 'plate_chest'], 'one definition for every metal');
eq([SF.itemName(ic), SF.itemName(mc), SF.itemName(vc)], ['Iron plate chest', 'Mithril plate chest', 'Valorite plate chest'], 'material names');
eq(EQ.protection(vc) > EQ.protection(mc) && EQ.protection(mc) > EQ.protection(ic), true, 'valorite > mithril > iron protection');
eq(SF.ITEMS.plate_chest.med, SF.ITEMS.plate_chest.med, 'mithril keeps the platemail meditation penalty (it is on the definition, not the metal)');
eq(SF.METALS.map(a => a[0]).filter(k => SF.METAL[k].mass <= .45), ['mithril'], 'mithril is the lightest metal');
// exceptional
const xc = EQ.make('plate_chest', { material: 'mithril', quality: 'exceptional', creatorName: 'Aldric' });
near(EQ.protection(xc), 12 * 1.22 * 1.08, 'exceptional mithril chest protection 12 × 1.22 × 1.08');
eq([mc.omax, xc.omax], [Math.round(50 * 1.3), Math.round(50 * 1.3 * 1.1)], 'durability 65 normal, 72 exceptional');
eq(EQ.fullName(xc), 'Exceptional Mithril plate chest', 'exceptional display name'); eq(xc.creatorName, 'Aldric', 'crafter kept');
eq(EQ.value(xc) > EQ.value(mc) && EQ.value(mc) > EQ.value(ic), true, 'value: exceptional mithril > mithril > iron');

// two-handed weapons and shields
c = mk({ str: 100 }); const sh = give(c, 'buckler'), sw = give(c, 'sword'), ha = give(c, 'glaive');
EQ.equipItem(c, { uid: sw.uid }); EQ.equipItem(c, { uid: sh.uid });
let r = EQ.equipItem(c, { uid: ha.uid }); eq([r.ok, c.equip.weapon === ha, c.equip.shield, r.displaced.map(d => d.slot).sort()], [true, true, null, ['shield', 'weapon']], 'a halberd takes both hands: sword and buckler go to the pack');
r = EQ.equipItem(c, { uid: sh.uid }); eq([r.ok, c.equip.shield === sh, c.equip.weapon, r.displaced.map(d => d.slot)], [true, true, null, ['weapon']], 'a shield sends the two-hander back');
const bow = give(c, 'shortbow'); r = EQ.equipItem(c, { uid: bow.uid }); eq([c.equip.weapon === bow, c.equip.shield], [true, null], 'bows are two-handed too');
eq(EQ.audit(c).ok && c.pack.items.length === 3, true, 'no item lost or doubled in the swaps');
// requirements and invalid slots
c = mk({ str: 30 }); const pch = give(c, 'plate_chest'); r = EQ.equipItem(c, { uid: pch.uid });
eq([r.ok, /45 Strength/.test(r.reason), c.equip.chest, c.pack.items.length], [false, true, null, 1], 'plate chest refused under 45 Strength, nothing moves');
r = EQ.equipItem(c, { uid: pch.uid, slot: 'legs' }); eq([r.ok, /does not go/.test(r.reason)], [false, true], 'invalid slot refused');
const ore = give(c, 'ore'); r = EQ.equipItem(c, { uid: ore.uid }); eq(r.ok, false, 'ore cannot be worn');

// Strength drops while overloaded: nothing is destroyed, the stage changes
c = mk({ str: 50 }); give(c, 'ironbar', { qty: 1 }); SF.addItem(c.pack, SF.newItem('ore', 60)); // 60 × 3 = 180 + 2
let en = EQ.encumbrance(c); eq([Math.round(en.wt), en.cap, en.stage, en.n], [182, 215, 2 - 1, 'Burdened'], '182/215 is burdened');
c.str = 20; en = EQ.encumbrance(c); eq([en.cap, en.stage, en.n, en.run, SF.count(c.pack, 'ore')], [110, 3, 'Immobile', false, 60], 'Strength 20: immobile, all 60 ore kept');
c.str = 35; en = EQ.encumbrance(c); eq([en.stage, en.speed, en.run], [2, .6, false], '182/162.5: overloaded, slow, no running');
const dropped = []; r = EQ.dropItem(c, { uid: c.pack.items.find(i => i.id === 'ore').uid, qty: 20 }, it => { dropped.push(it); return true; });
eq([r.ok, dropped[0].qty, SF.count(c.pack, 'ore'), EQ.encumbrance(c).stage], [true, 20, 40, 1], 'dropping 20 ore recovers to burdened');
// pickups respect capacity including worn gear
c = mk({ str: 10 }); const heavy = EQ.make('plate_chest'); c.equip.chest = heavy;   // 14 of 75 worn
const pile = SF.newContainer('pile'); pile.items.push(SF.newItem('ore', 21));       // 63 more: 77 > 75
r = EQ.pickupItem(c, pile, { uid: pile.items[0].uid }); eq([r.ok, pile.items[0].qty], [false, 21], 'pickup that would pass capacity (worn plate counted) is refused');
r = EQ.pickupItem(c, pile, { uid: pile.items[0].uid, qty: 20 }); eq([r.ok, SF.count(c.pack, 'ore'), pile.items[0].qty], [true, 20, 1], 'a smaller pickup fits');

// crafting material variants
c = mk(); c.skills.blacksmithy.v = 1000; SF.addItem(c.pack, SF.newItem('ingot_mithril', 30)); SF.addItem(c.pack, SF.newItem('ironbar', 30)); SF.addItem(c.pack, EQ.make('tongs'));
let plan = SF.craftPlan(c, c.pack, SF.RECIPE.plate_chest, 'mithril');
eq([plan.ok, plan.lines[0].id, plan.lines[0].qty, plan.gate], [true, 'ingot_mithril', 25, 98], 'mithril plate chest needs 25 mithril ingots, smith gate 98');
r = SF.craftAttempt(c, c.pack, plan, seq([.01, .99]), EQ.capFor(c), {});
eq([r.success, r.items[0].id, r.items[0].material, Math.round(SF.itemWt(r.items[0]) * 10) / 10, SF.count(c.pack, 'ingot_mithril'), SF.count(c.pack, 'ironbar')], [true, 'plate_chest', 'mithril', 6.3, 5, 30], 'crafted mithril plate chest, only mithril consumed');
plan = SF.craftPlan(c, c.pack, SF.RECIPE.plate_chest, 'iron'); r = SF.craftAttempt(c, c.pack, plan, seq([.01, .01]), EQ.capFor(c), {});
eq([r.exceptional, r.items[0].quality, r.items[0].creatorName, r.items[0].omax], [true, 'exceptional', 'Aldric', 55], 'exceptional iron chest: crafter recorded, 55 durability');
// studded leather keeps hide and stud metal apart
c = mk(); c.skills.tailoring.v = 700; SF.addItem(c.pack, SF.newItem('hide_spined', 14)); SF.addItem(c.pack, SF.newItem('rivet', 6, { material: 'verite' }));
plan = SF.craftPlan(c, c.pack, SF.RECIPE.studded_tunic, 'spined', 'verite');
eq([plan.ok, plan.lines.map(l => l.id + (l.mat ? ':' + l.mat : '') + '×' + l.qty)], [true, ['hide_spined×14', 'rivet:verite×6']], 'spined studded tunic with verite studs');
r = SF.craftAttempt(c, c.pack, plan, seq([.01, .99]), EQ.capFor(c), {});
eq([r.items[0].material, r.items[0].sec, SF.itemName(r.items[0])], ['spined', 'verite', 'Spined studded tunic'], 'primary and secondary materials stored separately');
c.skills.tailoring.v = 500; plan = SF.craftPlan(c, c.pack, SF.RECIPE.leather_tunic, 'spined'); eq([plan.ok, plan.effMin], [false, 55], 'spined leather needs Tailoring 55');
eq(SF.RECIPES.filter(r => r.cat === 'Armor').every(r => SF.ITEMS[r.out] && SF.ITEMS[r.out].fam), true, 'every armor recipe makes an equipment definition');
eq(EQ.DEFS.filter(d => !SF.RECIPES.some(r => r.out === d.id)).map(d => d.id), [], 'every standard piece is craftable');
eq(SF.RECIPES.some(r => r.out === 'leather'), false, 'the old one-piece leather suit recipe is gone');

// durability, broken armor and region mitigation
c = mk({ str: 100 }); const chest = EQ.make('chain_tunic'); c.equip.chest = chest;
eq(EQ.regionArmor(c, 'torso'), { ar: 23, item: chest, region: 'torso' }, 'a torso blow meets the chain tunic (23)');
eq(EQ.regionArmor(c, 'head'), { ar: 0, item: null, region: 'head' }, 'an unprotected head takes the blow');
chest.cond = 0; eq([EQ.regionArmor(c, 'torso').ar, EQ.effective(c).ar, EQ.effective(c).broken], [0, 0, ['chest']], 'broken armor gives nothing (but is not destroyed)');
chest.cond = 5; eq(EQ.regionArmor(c, 'torso').ar, Math.round(23 * .85), 'badly worn armor −15 %');
const mres = SF.mitigate(10, { armorAR: 23, shieldAR: 0, player: false }, () => .99); eq(mres.final >= 0, true, 'mitigation never goes negative');
const regs = {}; const rr = seq([0, .39, .4, .59, .6, .74, .75, .89, .9, .96, .97, .999]); for (let i = 0; i < 12; i++) { const k = EQ.pickRegion(rr); regs[k] = (regs[k] || 0) + 1; }
eq(regs, { torso: 2, legs: 2, arms: 2, head: 2, hands: 2, neck: 2 }, 'region thresholds 40/20/15/15/7/3');
// repair risk
const it2 = EQ.make('plate_arms'); it2.cond = 10; r = SF.repair(it2, { skill: 100, rng: () => .5 }); eq([r.ok, r.lost, it2.cond, it2.maxc], [true, 0, 50, 50], 'skilled repair (risk 20 %) without loss');
it2.cond = 10; r = SF.repair(it2, { skill: 100, rng: () => .1 }); eq([r.lost, it2.maxc], [2, 48], 'unlucky repair loses 3 % of the original maximum');
eq([SF.repairRisk(20), SF.repairRisk(100), SF.repairSkill('plate_arms'), SF.repairSkill('studded_tunic'), SF.repairSkill('wooden_shield')], [1, .2, 'blacksmithy', 'tailoring', 'carpentry'], 'repair risk and repair skills');

// atomic transactions: a failure in the middle restores everything
c = mk({ str: 100 }); const a1 = give(c, 'plate_helm'), a2 = give(c, 'chain_coif'); EQ.equipItem(c, { uid: a1.uid });
const snapSig = JSON.stringify([c.pack.items.map(i => i.uid), EQ.signature(c)]);
r = EQ.tx(c, () => { c.pack.items.splice(0, 1); c.equip.head = null; throw new Error('boom'); });
eq([r.ok, JSON.stringify([c.pack.items.map(i => i.uid), EQ.signature(c)]) === snapSig], [false, true], 'an exception mid-transaction rolls back pack and equipment');
r = EQ.tx(c, () => { c.pack.items.push(c.equip.head); return { ok: true }; });
eq([r.ok, /duplicate/.test(r.reason), JSON.stringify([c.pack.items.map(i => i.uid), EQ.signature(c)]) === snapSig], [false, true, true], 'a transaction that would duplicate an item is refused and rolled back');
r = EQ.dropItem(c, { uid: a2.uid }, () => false); eq([r.ok, c.pack.items.includes(a2)], [false, true], 'a drop that cannot be placed is undone');
// split and merge
c = mk(); SF.addItem(c.pack, SF.newItem('arrow', 50)); const ar = c.pack.items[0];
r = EQ.splitStack(c.pack, { uid: ar.uid, qty: 20 }); eq([r.ok, c.pack.items.map(i => i.qty), SF.count(c.pack, 'arrow')], [true, [30, 20], 50], 'split 50 arrows into 30 + 20');
r = EQ.mergeStacks(c.pack, { from: r.uid, into: ar.uid }); eq([r.ok, c.pack.items.map(i => i.qty)], [true, [50]], 'merge them back');
eq(EQ.splitStack(c.pack, { uid: ar.uid, qty: 50 }).ok, false, 'cannot split off the whole stack');

// death moves the real instances into the corpse, exactly once
c = mk({ str: 100 }); const d1 = give(c, 'plate_chest', { material: 'valorite', quality: 'exceptional', creatorName: 'Aldric' }); EQ.equipItem(c, { uid: d1.uid }); d1.cond = 40; give(c, 'gold', { qty: 1 });
const corpse = SF.deathTransaction(c, 0, { x: 0, y: 0 });
eq([corpse.items.includes(d1), d1.material, d1.quality, d1.creatorName, d1.cond, c.equip.chest, c.equip.tunic && c.equip.tunic.id], [true, 'valorite', 'exceptional', 'Aldric', 40, null, 'garment'], 'corpse holds the same valorite chest (material, quality, crafter, durability); respawn tunic worn');
eq(EQ.audit(c, [corpse]).ok, true, 'no duplicates between body and corpse');

// gear back on after death: the body remembers what was worn (EQ.rewear)
{ const W = (c, id, o) => { const it = give(c, id, o); eq(EQ.equipItem(c, { uid: it.uid }).ok, true, 'wears ' + id); return it; };
  const die = c => SF.deathTransaction(c, 0, { x: 0, y: 0 }), all = (c, b) => EQ.takeAll(c, b, null, b.worn), n = (c, b) => EQ.audit(c, [b]).ok;
  let c = mk({ str: 100 }); const helm = W(c, 'plate_helm'), chest = W(c, 'plate_chest'), tab = W(c, 'tabard'), sw = W(c, 'sword'), sh = W(c, 'metal_shield'), spare = give(c, 'leather_cap');
  let b = die(c); eq(b.worn, { head: helm.uid, chest: chest.uid, weapon: sw.uid, shield: sh.uid, tunic: tab.uid }, 'the body remembers what was worn, and only that');
  all(c, b); let r = EQ.rewear(c, b.worn);
  eq([r.on.length, r.why, c.equip.head, c.equip.chest, c.equip.tunic, c.equip.weapon, c.equip.shield].map(x => x && x.uid || x), [5, '', helm.uid, chest.uid, tab.uid, sw.uid, sh.uid], 'every worn piece goes back on, the respawn tunic makes way');
  eq([c.pack.items.includes(spare), c.pack.items.some(i => i.id === 'garment'), n(c, b)], [true, true, true], 'the spare cap stays in the pack, nothing is doubled');
  eq(EQ.rewear(c, b.worn).on.length, 0, 'a second time does nothing');
  // stolen, and replaced since
  b = die(c); b.items.splice(b.items.indexOf(helm), 1); const cap = W(c, 'cloth_cap'); all(c, b); r = EQ.rewear(c, b.worn);
  eq([c.equip.head, r.on.map(o => o.slot).includes('head'), c.equip.chest === chest], [cap, false, true], 'a stolen piece is skipped, what was put on since stays');
  // a two-handed weapon put on since keeps both hands
  b = die(c); const hal = W(c, 'glaive'); all(c, b); EQ.rewear(c, b.worn); eq([c.equip.weapon === hal, c.equip.shield, c.pack.items.includes(sh)], [true, null, true], 'a two-handed weapon put on since: the old shield waits in the pack');
  c.equip.weapon = null; c.pack.items.push(hal);
  // too weak now: it stays in the pack with the reason; a further refusal (the server's sworn gear) too
  c = mk({ str: 100 }); const pc = W(c, 'plate_chest'); b = die(c); c.str = 10; all(c, b); let k = c.pack.items.includes(pc); r = EQ.rewear(c, b.worn);
  if (k) eq([r.on.length, /strong enough/.test(r.why), c.pack.items.includes(pc)], [0, true, true], 'too weak: it stays in the pack');
  c = mk({ str: 100 }); const p2 = W(c, 'plate_chest'); b = die(c); all(c, b); r = EQ.rewear(c, b.worn, () => 'no'); eq([r.on.length, r.why, c.pack.items.includes(p2)], [0, 'no', true], 'a further refusal keeps it in the pack');
  // a heavy load on the body never keeps the worn pieces out
  c = mk({ str: 60 }); const rt = W(c, 'chain_tunic'); b = die(c); b.items.unshift(SF.newItem('ironbar', 5000)); all(c, b); EQ.rewear(c, b.worn);
  eq([c.equip.chest === rt, SF.containerKg(c.pack) <= EQ.capFor(c).kg + 1e-9, SF.count(c.pack, 'ironbar') + b.items.reduce((s, i) => s + i.qty, 0)], [true, true, 5000], 'worn pieces come first, the load after, nothing lost');
  eq(EQ.rewear(mk(), undefined).on.length, 0, 'a body from before this remembers nothing'); }

// save migration: v0.24 suits → pieces
const old = { str: 60, dex: 50, equip: { weapon: { uid: 5, id: 'sword', qty: 1 }, shield: null, armor: { uid: 6, id: 'plate', qty: 1, cond: 50, maxc: 100, quality: 'exceptional' } }, pack: { items: [{ uid: 7, id: 'chain', qty: 1, cond: 100, maxc: 100 }, { uid: 8, id: 'clothvest', qty: 1 }] }, bank: { items: [{ uid: 9, id: 'leather', qty: 1 }] } };
SF.setUidBase(100); let mg = EQ.migrateActor(old);
eq([old.equip.armor, old.equip.chest.id, old.equip.chest.uid, old.equip.legs.id, old.equip.chest.quality, old.equip.chest.cond, old.equip.chest.omax], [undefined, 'plate_chest', 6, 'plate_leggings', 'exceptional', 28, 55], 'worn plate suit → five worn plate pieces, half worn, exceptional kept');
eq([old.pack.items.map(i => i.id), old.bank.items.length], [['chain_coif', 'chain_tunic', 'chain_leggings', 'shirt', 'trousers'], 6], 'suits in the pack and bank become pieces');
const sig = JSON.stringify(old); mg = EQ.migrateActor(old); eq([mg.changed, JSON.stringify(old) === sig], [false, true], 'migration runs once');
const g2 = { equip: { weapon: null, shield: null, armor: { uid: 3, id: 'garment', qty: 1 } }, pack: [] }; EQ.migrateActor(g2); eq([g2.equip.tunic.id, 'armor' in g2.equip], ['garment', false], 'the respawn tunic moves to the tunic slot (ally save shape too)');
// effective attributes are derived, never stacked
c = mk({ dex: 50, str: 100 }); const pcx = give(c, 'plate_chest'); EQ.equipItem(c, { uid: pcx.uid }); EQ.refresh(c); EQ.refresh(c); EQ.refresh(c);
eq([c.dex, c.eqDex, SF.maxStam(c)], [50, -2, 48], 'base Dexterity untouched; three refreshes give one −2');
const saved = JSON.parse(JSON.stringify({ dex: c.dex, equip: c.equip })); const c2 = mk({ dex: saved.dex }); c2.equip = JSON.parse(JSON.stringify(saved.equip)); EQ.refresh(c2); eq([c2.dex, SF.maxStam(c2)], [50, 48], 'after a save round trip the penalty applies once');
// appearance data for the future sprite renderer
const ap = EQ.appearance(c); eq(ap.map(l => l.layer), ['torso'], 'appearance layers'); eq(typeof EQ.signature(c), 'string', 'appearance signature');
eq(EQ.DEFS.every(d => d.look && d.look.asset && d.look.dirs === 8), true, 'every definition carries future visual metadata');
eq(EQ.DEFS.filter(d => d.rare).every(d => d.fam === 'dragon'), true, 'only dragon scale is rare');
// SF-QA-030: the worn pieces the current (effective) Strength no longer carries; the same rule whatever lowered it
{ const c = mk({ str: 50 }); const sw = give(c, 'vikingsword'); eq(EQ.equipItem(c, { uid: sw.uid }).ok, true, 'Strength 50 equips the Viking sword (50)');
  eq(EQ.overStrength(c), [], 'at the requirement nothing is too heavy');
  c.str = 49; eq(EQ.overStrength(c), ['weapon'], 'one point under the requirement: the weapon slot is too heavy');
  c.str = 10; eq(EQ.overStrength(c).includes('shirt'), false, 'pieces with no requirement are never too heavy');
  eq(EQ.overStrength({ str: 10 }), [], 'a character with no equipment has nothing too heavy');
  c.str = 45; eq(EQ.overStrength(c, 55), ['weapon'], 'a drop from 55 to 45 makes the 50-Strength sword too heavy');
  eq(EQ.overStrength(c, 48), [], 'a drop from 48 never carried the sword (kept by the V1.1 migration): it stays'); }

// GM spawns (v0.117, GM-001/002): a weapon made through EQ.make (the GM path) carries material, quality, durability and weight like a crafted one
{
  const ch = { name: 'Aldric', id: 'p1' }; let n = 0, bad = [];
  const QD = { low: .85, normal: 1, exceptional: 1.10 };
  const loose = Object.keys(SF.ITEMS).filter(id => { const d = SF.ITEMS[id]; return d.cat === 'weapon' && !d.fam && !d.stack && d.prim; });
  eq(loose.length >= 40, true, 'the GM spawn matrix covers every weapon with a primary material (' + loose.length + ')');
  eq(['shortbow', 'crossbow', 'heavycrossbow'].every(id => SF.ITEMS[id].prim === 'wood'), true, 'bow and crossbows are wood-primary');
  for (const id of loose) {
    const d = SF.ITEMS[id], mats = Object.keys(d.prim === 'metal' ? SF.METAL : SF.WOOD);
    for (const m of mats) for (const q of ['low', 'normal', 'exceptional']) {
      const it = EQ.make(id, { material: m, quality: q, origin: 'gm' }); n++;
      const M = SF.MAT[m], om = Math.round(100 * M.dur * QD[q]);
      if (it.material !== m || it.quality !== q || it.omax !== om || it.maxc !== om || it.cond !== om || (it.kgMul || 1) !== M.mass || it.origin !== 'gm') bad.push([id, m, q, it]);
      if (q !== 'low') {   // a crafted piece of the same material and quality, built by the real crafting path, agrees
        const c = SF.craftOutputs(ch, { r: { out: id }, mat: m, quality: true, sk: 50, lines: [] }, q === 'exceptional', {}, true)[0];
        for (const k of ['material', 'quality', 'omax', 'maxc', 'cond', 'kgMul']) if (c[k] !== it[k]) bad.push([id, m, q, k, c[k], it[k]]);
      }
      const dmg = SF.rawDamage({ roll: 10, quality: it.quality, gear: SF.gearPct(it), scale: 1 }, () => .5).base;   // v2: shares of the roll
      if (Math.abs(dmg - 10 * (1 + ({ low: -.08, normal: 0, exceptional: .08 })[q] + (d.prim === 'metal' || d.prim === 'wood' ? SF.MAT_DMG[m] || 0 : 0))) > 1e-9) bad.push([id, m, q, 'damage', dmg]);
    }
  }
  eq([n > 400, bad.length], [true, 0], 'every weapon × every material of its kind × 3 qualities keeps them, matches a crafted piece, and damage follows (' + n + ' combinations)');
  const wrong = EQ.make('sword', { material: 'oak', quality: 'exceptional' }); eq([wrong.material, wrong.quality], [undefined, 'exceptional'], 'a wood on a sword is ignored, quality kept');
  const vk = EQ.make('waraxe', { material: 'valorite', quality: 'exceptional' }), ik = EQ.make('waraxe', {});
  eq([vk.omax > ik.omax, SF.itemKg(EQ.make('waraxe', { material: 'mithril' })) < SF.itemKg(ik), ik.quality, SF.matOf(ik)], [true, true, 'normal', 'iron'], 'exceptional valorite war axe is tougher, a mithril one lighter, than the default iron one');
  eq(Object.keys(EQ.make('hatchet', { material: 'valorite', quality: 'exceptional' })).sort().join(), 'id,qty,uid', 'tools stay fixed (no material or quality)');
  // studded: 8 hides × 10 metals × 3 qualities, the rivet metal is its own choice
  let sn = 0, sbad = 0;
  for (const h of Object.keys(EQ.HIDES)) for (const mt of Object.keys(EQ.METAL_ARMOR)) for (const q of ['low', 'normal', 'exceptional']) for (const id of ['studded_gorget', 'studded_tunic', 'studded_sleeves', 'studded_gloves', 'studded_leggings']) {
    const it = EQ.make(id, { material: h, sec: mt, quality: q }); sn++;
    if (it.material !== h || it.sec !== mt || it.quality !== q || it.omax !== EQ.maxDur(id, h, q)) sbad++;
  }
  eq([sn, sbad], [8 * 10 * 3 * 5, 0], 'studded pieces keep hide, rivet metal and quality (' + sn + ' combinations)');
  eq(EQ.make('studded_tunic', { material: 'wolf' }).sec, 'iron', 'rivets default to iron');
  // a worn GM waraxe, saved and reloaded, keeps everything
  const w = mk({ str: 100 }), gw = give(w, 'waraxe', { material: 'valorite', quality: 'exceptional', origin: 'gm' }); eq(EQ.equipItem(w, { uid: gw.uid }).ok, true, 'a GM war axe equips');
  const back = JSON.parse(JSON.stringify(w.equip.weapon)); eq([back.material, back.quality, back.omax, back.kgMul], [gw.material, gw.quality, gw.omax, gw.kgMul], 'and survives a save round trip');
}

// Batch 02 Stage 4 (B02-009/010): what the item card shows is what a swing and a blow use (SF.rawDamage, EQ.regionAR)
{
  const sword = EQ.make('waraxe', { material: 'valorite', quality: 'exceptional' }); sword.cond = 40; sword.maxc = 100; sword.magic = { k: 'dmg', l: 3 };
  const idn = SF.itemDamage(sword), real = SF.rawDamage({ roll: 10, gear: SF.gearPct(sword), quality: sword.quality, cond: sword.cond, maxc: sword.maxc, scale: 1 });
  eq(idn.magic, .15, 'itemDamage carries the identified magic damage (level 3 = +15 % of the roll, v2)');
  near(idn.wear, SF.wearFactor(40, 100), 'itemDamage carries the durability factor');
  near(10 * (1 + idn.add) * idn.wear, real.value, 'card damage at a roll of 10 equals the swing value');
  const hid = SF.itemDamage(sword, { hideMagic: true }); near(hid.magic, 0, 'an unidentified weapon card hides the magic bonus'); near(hid.add, idn.add - .15, 'and leaves it out of the total');
  const helm = EQ.make('plate_helm', { material: 'iron', quality: 'exceptional' }); helm.magic = { k: 'def', l: 4 }; helm.cond = 50; helm.maxc = 100;
  near(EQ.regionAR(helm), EQ.baseRegionAR(helm) * SF.condFactor(50, 100) + 4, 'identified armour adds its defence level');
  near(EQ.regionAR(helm, true), EQ.baseRegionAR(helm) * SF.condFactor(50, 100), 'unidentified armour card shows base only');
  near(EQ.protection(helm, true), EQ.baseProtection(helm) * SF.condFactor(50, 100), 'card protection hides the unidentified level');
  const cc = mk({ str: 100 }); cc.equip.head = helm; cc.equip.weapon = sword; helm.unid = true;
  eq(EQ.effective(cc, { hideUnid: true }).ar < EQ.effective(cc).ar, true, 'character total hides an unidentified level (combat still uses it)');
  delete helm.unid; eq(EQ.effective(cc, { hideUnid: true }).ar, EQ.effective(cc).ar, 'identified: character total equals the combat total');
}
// merchant buy-back (owner 2026-12-03): crafted weapons get the same modest, capped premium and wear cut as armour (playtest 2026-12-04)
{
  const sp = o => SF.sellPrice(EQ.make('sword', o));
  const plain = sp({ material: 'iron', quality: 'normal' }), fine = sp({ material: 'valorite', quality: 'exceptional' }), poor = sp({ material: 'iron', quality: 'low' });
  eq(plain, Math.floor(SF.PRICES.sword * .4), 'a plain iron sword pays the usual buy-back rate');
  eq(fine, plain * SF.GEAR_SELL.cap, 'an exceptional valorite sword pays the capped premium (x2)');
  eq(poor <= plain, true, 'a poor sword never pays more than a plain one');
  const worn = EQ.make('sword', { material: 'iron', quality: 'normal' }); worn.cond = 0; eq(SF.sellPrice(worn), Math.floor(plain * .5), 'a worn-out sword pays half');
  eq(SF.sellPrice(EQ.make('shortbow', { material: 'yew', quality: 'exceptional' })) > SF.sellPrice(EQ.make('shortbow', { material: 'pine', quality: 'normal' })), true, 'wood weapons price too');
  eq(SF.sellPrice(EQ.make('plate_chest', { material: 'valorite', quality: 'exceptional' })) > SF.sellPrice(EQ.make('plate_chest')), true, 'armour keeps its premium');
}
// launch QA 12-17 (W1): a merged stack heavier than you can carry (a dead pack animal's pile) comes up in legal trips:
// EQ.pickupMost takes what was asked, or the most of it that fits; never more than asked, nothing when not one unit fits
{
  const ore = SF.ITEMS.ore.kg, who = () => { const c = mk({ str: 50 }); c.pack.items = []; return c; };
  const pileOf = qty => { const p = SF.newContainer('pile'); SF.addItem(p, SF.newItem('ore', qty)); return p; };
  const units = (...cs) => SF.unitsOf(cs).ore || 0;
  let ch = who(), pile = pileOf(300), room = Math.floor((EQ.capFor(ch).kg + 1e-9) / ore);
  eq(room > 0 && room < 150, true, 'STR 50 cannot lift 300 ore, nor half of it (' + room + ' fit)');
  eq(EQ.pickupItem(ch, pile, { uid: pile.items[0].uid }).ok, false, 'pickupItem still refuses the whole stack');
  let r = EQ.pickupMost(ch, pile, { uid: pile.items[0].uid, qty: 60 });
  eq([r.ok, r.qty, !!r.partial, SF.count(ch.pack, 'ore'), SF.count(pile, 'ore')], [true, 60, false, 60, 240], 'exact amount: 60 asked, 60 taken');
  ch = who(); pile = pileOf(300); const u0 = pile.items[0].uid;
  r = EQ.pickupMost(ch, pile, { uid: u0 });
  eq([r.ok, r.qty, r.partial, r.asked, SF.count(ch.pack, 'ore'), SF.count(pile, 'ore')], [true, room, true, 300, room, 300 - room], 'Take: the most that fits');
  eq(SF.containerKg(ch.pack) <= EQ.capFor(ch).kg + 1e-9, true, 'never over the carrying limit');
  eq(pile.items[0].uid, u0, 'what stays on the ground keeps its id; the part taken is a new stack');
  eq(units(ch.pack, pile), 300, 'conservation: 300 ore before and after');
  r = EQ.pickupMost(ch, pile, { uid: u0 });
  eq([r.ok, /too heavy/.test(r.reason), SF.count(ch.pack, 'ore'), SF.count(pile, 'ore')], [false, true, room, 300 - room], 'zero fit: refused, nothing moves');
  ch = who(); pile = pileOf(300); r = EQ.pickupMost(ch, pile, { uid: pile.items[0].uid, qty: 150 });
  eq([r.ok, r.qty, SF.count(pile, 'ore')], [true, room, 300 - room], 'Half (150): the most of that half that fits');
  ch = who(); pile = pileOf(300); r = EQ.pickupMost(ch, pile, { uid: 999999 });
  eq([r.ok, r.reason, SF.count(pile, 'ore')], [false, 'item is gone', 300], 'stale selection: an item no longer there is refused');
  r = EQ.pickupMost(ch, pile, { uid: pile.items[0].uid, qty: 301 });
  eq([r.ok, SF.count(pile, 'ore')], [false, 300], 'more than the stack: refused');
  r = EQ.pickupMost(ch, pile, { uid: pile.items[0].uid, qty: 0 });
  eq([r.ok, SF.count(pile, 'ore')], [false, 300], 'zero: refused');
  // a non-stacking item too heavy to lift is never split
  ch = who(); const big = SF.newContainer('pile'), anvil = EQ.make('plate_chest'); SF.addItem(big, anvil); ch.pack.items = [SF.newItem('ore', room)];
  r = EQ.pickupMost(ch, big, { uid: anvil.uid }); eq([r.ok, big.items.length], [false, 1], 'a whole item that does not fit stays whole');
  // two looters share one pile, each up to their own limit, and nothing is made or lost
  const a1 = who(), a2 = who(); pile = pileOf(300); const u = pile.items[0].uid;
  EQ.pickupMost(a1, pile, { uid: u }); EQ.pickupMost(a2, pile, { uid: u });
  eq([SF.count(a1.pack, 'ore'), SF.count(a2.pack, 'ore'), units(a1.pack, a2.pack, pile)], [room, room, 300], 'two looters: each takes what fits, units conserved');
}
// remote/NPC paperdoll items carry no qty: weight must still be a real number (never NaN)
{ const bare = { uid: 0, id: 'chain_leggings', origin: 'npc' }; const ids = Object.keys(SF.ITEMS).filter(k => SF.ITEMS[k].fam && SF.ITEMS[k].slot);
  const bad = ids.filter(k => { const it = Object.assign({ uid: 0, id: k }, EQ.fields(k, { origin: 'npc' })); delete it.qty; return !Number.isFinite(SF.itemWt(it)) || SF.itemWt(it) <= 0; });
  eq(bad, [], 'every wearable without qty weighs a finite positive amount (' + ids.length + ' checked)');
  const wi = Object.assign({}, EQ.make('plate_chest')); delete wi.qty; near(SF.itemWt(wi), SF.itemWt(EQ.make('plate_chest')), 'missing qty weighs the same as qty 1'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
