// usage: node tests/procs.test.js Shardfall_vX.html — Weapon System V1.1: the canonical 49-weapon registry, automatic procs (SF.PROC),
// their normalization, cooldowns, crowd-control resistance, caps, the save migration and a reduced seeded balance simulation. No browser.
const SF = require('../tools/combat/load.js')(process.argv[2] || 'Shardfall_v0.60.html'), P = SF.PROC, W = SF.WEAPONS;
const SIM = require('../tools/combat/weapon_sim.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const near = (a, b, msg, e) => eq(Math.abs(a - b) <= (e || 1e-9), true, `${msg} (${a} ≈ ${b})`);
const seq = arr => { let i = 0; return () => arr[i++ % arr.length]; };
const ids = Object.keys(W).filter(k => k !== 'unarmed');

// ---- registry: 49 canonical weapons, every field, every proc assigned, no pressed abilities
eq(ids.length, 49, '49 canonical weapons (plus fists)');
eq(ids.filter(id => !W[id].proc || !P.DEFS[W[id].proc] || !(W[id].ppm > 0)), [], 'every weapon has one automatic proc with a PPM');
eq(Object.keys(P.DEFS).sort(), ['armourdent', 'armourpierce', 'bleeding', 'cleave', 'concussion', 'crushing', 'deepwound', 'doublestrike', 'hamstring', 'paralyzing', 'precision', 'riposte', 'shielddisrupt', 'stagger', 'staminadrain'], 'the 15 proc effects of the spec');
eq(Object.values(P.DEFS).filter(d => d.event !== 'hit' && d.event !== 'parry'), [], 'procs fire only on hits or parries');
eq(ids.filter(id => ['ability', 'abilities', 'active', 'primary', 'secondary', 'button', 'hotkey', 'combo'].some(k => k in W[id])), [], 'no weapon carries a manual ability, button, hotkey or combo');
const FIELDS = ['skill', 'hands', 'dmg', 'int', 'str', 'dex', 'reach', 'reachTiles', 'stam', 'types', 'inn', 'innText', 'proc', 'ppm', 'poison', 'mat', 'hp', 'rig', 'fam', 'price'];
eq(ids.filter(id => FIELDS.some(f => W[id][f] === undefined)), [], 'every weapon has skill, hands, damage, interval, STR/DEX, reach, stamina, damage types, innate, proc, poison, material, durability, art and price');
eq(ids.filter(id => Math.abs(Object.values(W[id].types).reduce((a, b) => a + b, 0) - 1) > 1e-9), [], 'damage types add up to 100%');
eq(ids.filter(id => Object.keys(W[id].inn).some(k => !SF.INNATE_KEYS.includes(k))), [], 'innate properties use the known numeric keys');
// reconciliation: the 15 existing weapon ids and the crook keep their items, 33 new items
const OLD = ['sword', 'glaive', 'battleaxe', 'hatchet', 'knife', 'pickaxe', 'hammer', 'mace', 'waraxe', 'dagger', 'kryss', 'spear', 'shortbow', 'crossbow', 'heavycrossbow'];
eq(OLD.map(id => SF.ITEMS[id].wpn === id && !!W[id]), OLD.map(() => true), 'the 15 existing weapon items keep their ids and point at their registry rows');
eq([W.sword.n, W.glaive.n, W.hammer.n, W.knife.n, W.shortbow.n, SF.ITEMS.sword.n, SF.ITEMS.glaive.n], ['Longsword', 'Halberd', 'War Hammer', 'Skinning Knife', 'Bow', 'Iron sword', 'Glaive'], 'existing items keep their names; the registry names the profile');
eq([SF.ITEMS.crook.wpn, SF.ITEMS.crook.tool, SF.ITEMS.hatchet.tool, SF.ITEMS.pickaxe.tool, SF.ITEMS.knife.tool], ['crook', 'herding', 'lumberjacking', 'mining', 'carve'], 'the crook becomes a weapon and stays the herding tool; work tools stay tools');
eq(SF.WEAPON_NEW.length, 33, '33 new weapon items'); eq(SF.WEAPON_NEW.filter(id => !SF.ITEMS[id] || SF.ITEMS[id].wpn !== id || !SF.ITEMS[id].slot), [], 'each new item is wieldable and names its registry row');
eq(ids.filter(id => !SF.PRICES[id]), [], 'every weapon has a price');
eq(ids.filter(id => !SF.ITEMS[id].icon && !['sword', 'glaive', 'battleaxe', 'hatchet', 'knife', 'pickaxe', 'hammer', 'mace', 'waraxe', 'dagger', 'kryss', 'spear', 'shortbow', 'crossbow', 'heavycrossbow'].includes(id)), [], 'every weapon without a painted icon names a stand-in icon');
eq(SF.WEAPON_NEW.filter(id => !SF.RECIPE[id]), [], 'every new weapon can be crafted (blacksmithy, carpentry or bowcraft)');
eq(SF.RECIPES.filter(r => r.gen === 'v1.1' && !SF.WEAPON_NEW.includes(r.out)).map(r => r.out), [], 'existing weapons keep their recipes (none generated for them)');
eq([SF.RECIPE.club.skill, SF.RECIPE.compositebow.skill, SF.RECIPE.broadsword.skill, SF.repairSkill('quarterstaff'), SF.repairSkill('compositebow'), SF.repairSkill('katana')], ['carpentry', 'bowcraft', 'blacksmithy', 'carpentry', 'bowcraft', 'blacksmithy'], 'crafting and repair skills follow the material');
eq([W.glaive.reachTiles, W.pike.reachTiles, W.sword.reachTiles, W.shortbow.reachTiles, W.heavycrossbow.reachTiles, W.repeatingcrossbow.reachTiles, W.pike.reach], [2, 3, 1, 9, 12, 7, 3.5], 'reach: halberd 2 tiles, pike 3, normal melee 1, bow 9, heavy crossbow 12, repeating 7 (3.5 m)');
eq([W.dagger.poison, W.kryss.poison, W.butcherknife.poison, W.mace.poison, W.shortbow.poison, W.glaive.poison], [true, true, true, false, false, false], 'poison only on blades and points (not maces, bows or the chopping halberd)');

// ---- damage types, materials, innate numbers
near(SF.typeMul(W.mace, 'plate'), 1.1, 'crush against plate 110% (v2)'); near(SF.typeMul(W.katana, 'plate'), .9 * .9 + .1 * .95, 'mostly slash against plate (v2: slash 90%)'); near(SF.typeMul(W.sword, 'none'), 1, 'no armour: 100%');
near(SF.typeMul(W.kryss, 'leather'), 1.10 * 1.10, 'the kryss adds 10% to pierce (v2)');
eq([SF.MAT_DMG.iron, SF.MAT_DMG.verite, SF.MAT_DMG.valorite, SF.MAT_DMG.mithril], [0, .06, .08, .08], 'metal damage share (v2): iron 0, verite +6 %, valorite and mithril +8 %');
eq([SF.MAT_DMG.pine, SF.MAT_DMG.yew, SF.MAT_DMG.heartwood, SF.MAT_DMG.bloodwood, SF.MAT_DMG.frostwood], [0, .05, .08, .08, .08], 'wood damage share (v2): pine 0, yew +5 %, the three rare woods +8 %');
{ let up = true; for (const L of [SF.METALS, SF.WOODS]) for (let i = 1; i < L.length; i++) if (L[i][3] > L[i - 1][3] && SF.MAT_DMG[L[i][0]] < SF.MAT_DMG[L[i - 1][0]]) up = false; eq(up, true, 'a material that needs more skill to work never hits softer'); }
near(SF.rawDamage({ roll: 20, gear: SF.MAT_DMG.valorite, quality: 'exceptional', scale: 1 }).value, 20 * 1.16, 'gear stacks on the roll: exceptional valorite +16 %');
// armour gaps (v2): armour takes at most 1 − SF.weaponGap(w) of a player's weapon blow; daggers find more
eq(SF.mitigate(20, { armorAR: 40, gap: .25 }, () => .99).final, 5, 'a blow of 20 into AR 40 keeps 25 % through the gap');
eq(SF.mitigate(20, { armorAR: 40 }, () => .99).final, 0, 'without a gap (a creature\'s blow) the same armour stops it');
near(SF.weaponGap(W.dagger), SF.WEAPON_GAP + W.dagger.inn.gap, 'the dagger adds its own gap to the base');
eq(SF.rawDamage({ range: [10, 20], precision: true, roll: undefined, scale: 1 }, () => 0).roll, 18, 'Precision Hit rolls in the top 25% (10–20 → 18–20)');
eq(SF.rawDamage({ range: [10, 20], reliable: true, scale: 1 }, seq([0, .999])).roll, 15, 'the mace averages two rolls');
near(P.arMul(W.hammer, { cls: 'plate' }), .9, 'war hammer ignores 10% of armour (v2)'); near(P.arMul(W.warfork, { cls: 'chain' }), .7, 'the war fork finds gaps in chain (v2: 30%)'); near(P.arMul(W.warfork, { cls: 'leather' }), 1, '…not in leather');
near(P.arMul(W.hammer, { cls: 'plate', procPen: .3, dent: .9 }), Math.max(.5, (1 - .4) * .9), 'penetration and dent combine, capped');
near(P.innateMul(W.executionersaxe, { hpFrac: .3 }), 1.15, 'executioner\'s axe +15% under 35% health'); near(P.innateMul(W.knife, { beast: true }), 1.25, 'skinning knife +25% on beasts (v2)'); near(P.innateMul(W.cleaver, { cls: 'cloth' }), 1.2, 'cleaver +20% on cloth (v2)'); near(P.innateMul(W.cleaver, { cls: 'none' }), 1, '…but not on a creature\'s hide (v2)');
let r = SF.mitigate(30, { parry: 100, wParry: 8, armorAR: 0, player: false }, seq([.24, 0])); eq([r.parryChance, r.parried, r.weaponParry, r.shield], [.25, true, true, 4], 'a quarterstaff parries at half the chance (25% at Parrying 100) with its own AR');
r = SF.mitigate(30, { parry: 100, shieldAR: 8, shieldMul: .75, armorAR: 0, player: false }, seq([0, .999])); eq(r.shield, 6, 'Shield Disruption: the next block absorbs 25% less (8 → 6)');
r = SF.mitigate(30, { parry: 100, shieldAR: 7, parryBonus: -5, armorAR: 0, player: false }, seq([.46])); eq([r.parryChance, r.parried], [.45, false], 'shield pressure lowers the parry chance by 5 points');
eq(SF.mitigate(30, { armorAR: 40, arMul: .7, player: false }, () => 0).armor, 14, 'Armour Pierce: 40 AR acts as 28 (absorbs 14–28)');

eq(Object.values(P.DEFS).filter(d => typeof d.n !== 'string' || !d.text).map(d => d.id), [], 'every proc has a display name and a tooltip text');

// ---- the proc chance: speed-normalized, bounded, skill-scaled
eq(P.roll({ w: W.sword, event: 'hit', interval: 3, skill: 100, now: 0, cd: {} }, () => 0), null, 'Riposte never rolls on a hit');
near(P.chance(W.broadsword, 2.5, 100), 3 * 2.5 / 60, 'chance = PPM × interval / 60 (broadsword at 2.5 s: 12.5%)');
near(P.chance(W.broadsword, 2.5, 50), 3 * 2.5 / 60 / 2, 'half skill, half chance'); near(P.chance(W.broadsword, 2.5, 150), 3 * 2.5 / 60, 'skill above 100 adds nothing');
eq(P.chance({ proc: 'crushing', ppm: 100 }, 10, 100), P.MAX_CHANCE, 'bounded at 75%');
{ // normalized per swing: a dagger accelerated by DEX and a slow heavy crossbow both reach their PPM with no cooldown in the way
  const rate = (w, dex, stam) => { const iv = SF.swingDelay(stam, w, dex, 100), rng = P.rng(9); let n = 0; const swings = Math.round(3600 / iv); for (let i = 0; i < swings; i++) if (rng() < P.chance(w, iv, 100)) n++; return n / 60; };
  near(rate(W.dagger, 125, 100), 3.5, 'dagger at DEX 125 (1.25 s) ≈ 3.5 procs per minute before cooldowns', .35);
  near(rate(W.dagger, 25, 40), 3.5, 'dagger at DEX 25, 40% stamina (slower) ≈ 3.5 per minute', .35);
  near(rate(W.heavycrossbow, 100, 100), 2.5, 'heavy crossbow ≈ 2.5 per minute', .35); near(rate(W.sword === W.sword && W.broadsword, 100, 100), 3, 'broadsword ≈ 3 per minute', .35); }
// rolls, cooldowns and swaps
{ const cd = P.newCd(); let p = P.roll({ w: W.broadsword, event: 'hit', interval: 2.5, skill: 100, now: 10, cd }, () => 0); eq([p && p.id, cd.precision], ['precision', 13], 'a proc fires and arms its 3 s cooldown');
  eq(P.roll({ w: W.broadsword, event: 'hit', interval: 2.5, skill: 100, now: 12.9, cd }, () => 0), null, 'nothing during the cooldown, even on a sure roll');
  eq(P.roll({ w: W.dagger, event: 'hit', interval: 1.5, skill: 100, now: 12, cd }, () => 0), null, 'swapping to another Precision weapon does not reset the cooldown (per proc, not per weapon)');
  eq(!!P.roll({ w: W.broadsword, event: 'hit', interval: 2.5, skill: 100, now: 13, cd }, () => 0), true, 'ready again at 3 s');
  P.swapped(cd, 20); eq(P.roll({ w: W.mace, event: 'hit', interval: 2.5, skill: 100, now: 21.9, cd }, () => 0), null, 'a weapon change locks every proc for 2 s');
  eq(!!P.roll({ w: W.mace, event: 'hit', interval: 2.5, skill: 100, now: 22, cd }, () => 0), true, '…then the new weapon can proc');
  const saved = P.cdSave(cd, 22), back = P.cdLoad(JSON.parse(JSON.stringify(saved)), 100); eq([saved.crushing, back.crushing], [5, 105], 'cooldowns survive a save and reload as seconds left');
  eq(Object.keys(P.cdLoad({ crushing: 1e9, bogus: 3, riposte: -1, _swap: 1 }, 0)), ['_swap'], 'a tampered save cannot set huge, unknown or negative cooldowns');
  eq(P.roll({ w: W.glaive, event: 'hit', interval: 4, skill: 100, now: 0, cd: P.newCd(), target: { mana: 0 } }, () => 0), null, 'Concussion needs a target with mana (no roll, no cooldown)');
  let calls = 0; P.roll({ w: W.glaive, event: 'hit', interval: 4, skill: 100, now: 0, cd: P.newCd(), target: { mana: 0 } }, () => { calls++; return 0; }); eq(calls, 0, '…and draws nothing from the stream');
  const cd2 = P.newCd(), rp = P.roll({ w: W.cutlass, event: 'parry', parrySkill: 100, parryChance: .25, now: 0, cd: cd2 }, () => 0); eq([rp && rp.id, cd2.riposte], ['riposte', 5], 'Riposte fires on a parry and has its own 5 s cooldown'); }
// no banking: idle time, misses and target switches change nothing
eq([P.chance(W.mace, 2.5, 100), P.chance(W.mace, 2.5, 100)], [P.chance(W.mace, 2.5, 100), 2.5 * 2.5 / 60], 'the chance has no memory: idle time or misses never raise it');
// crowd control, stacking and caps
{ const ccr = {}; eq([P.ccApply(ccr, 'root', 1.25, 0), P.ccApply(ccr, 'root', 1.25, 1), P.ccApply(ccr, 'root', 1.25, 2), P.ccApply(ccr, 'root', 1.25, 3)], [1.25, .625, .3125, 0], 'shared diminishing returns: full, half, quarter, then resisted');
  eq(P.ccApply(ccr, 'root', 1.25, 18.1), 1.25, 'the window ends 15 s after the last application');
  eq([P.ccApply({}, 'root', 1.25, 0, true), P.ccApply({}, 'slow', 3, 0, true), P.ccApply({}, 'stagger', .4, 0, true)], [0, 0, .2], 'bosses ignore immobilization and slows and take half stagger');
  const t = {}; P.addBleed(t, 'a', 30, 6, 0); P.addBleed(t, 'b', 30, 6, 0); P.addBleed(t, 'c', 30, 6, 0); eq(t.wfx.bleed.length, 2, 'at most two bleeds on one target');
  P.addBleed(t, 'c', 12, 6, 1); eq(t.wfx.bleed.filter(b => b.src === 'c').length, 1, 'a repeat from the same source refreshes, never stacks');
  const t2 = {}; P.addBleed(t2, 'a', 9, 6, 0); eq([P.bleedDue(t2, 2), P.bleedDue(t2, 6).map(x => x.amount)], [[{ src: 'a', amount: 3 }], [3, 3]], 'a bleed ticks every 2 s and deals its whole total');
  const t3 = {}; eq([P.drain(t3, .06, 100, 0), P.drain(t3, .06, 100, 1), P.drain(t3, .06, 100, 2), P.drain(t3, .06, 100, 3), P.drain(t3, .06, 100, 4)].map(x => Math.round(x * 10) / 10), [6, 6, 6, 6, 1], 'stamina drains cap at 25% of maximum per 10 s');
  const t4 = {}; P.setStatus(t4, 'dent', .1, 6, 0); P.setStatus(t4, 'dent', .1, 6, 3); near(P.armorMul(t4, 5), .9, 'Armour Dent refreshes, never stacks'); near(P.armorMul(t4, 9.1), 1, 'and ends');
  P.setStatus(t4, 'deep', .25, 5, 0); near(P.healMul(t4, 1), .75, 'Deep Wound: 25% less healing'); }
{ const post = P.post({ id: 'doublestrike', def: P.DEFS.doublestrike }, W.katana, false, { final: 20, raw: 40 }); eq(post, [{ k: 'extra', amount: 8 }], 'Double Strike: 40% of the resolved hit');
  eq(P.post({ id: 'doublestrike', def: P.DEFS.doublestrike }, W.katana, true, { final: 20, raw: 40 }), [{ k: 'extra', amount: 6 }], 'PvP: 30%');
  eq(P.post({ id: 'bleeding', def: P.DEFS.bleeding }, W.scimitar, false, { final: 20, raw: 40 })[0].total, 6, 'Bleeding Wound: 30% of the resolved hit over 6 s');
  eq(P.post({ id: 'cleave', def: P.DEFS.cleave }, W.doubleaxe, false, { final: 20, raw: 40 }), [{ k: 'cleave', raw: 24, n: 3 }], 'Cleave carries pre-mitigation damage (double axe 60%, v2) to up to 3 foes, each through its own armour');
  eq(P.pre({ id: 'crushing', def: P.DEFS.crushing }, W.warmace, false).dmgMul, 1.6, 'Crushing Blow +50%, war mace +60%'); eq(P.pre({ id: 'crushing', def: P.DEFS.crushing }, W.mace, true).dmgMul, 1.35, 'PvP +35%');
  eq(P.post({ id: 'stagger', def: P.DEFS.stagger }, W.scepter, false, { final: 5, raw: 9 }), [{ k: 'cc', cc: 'stagger', dur: .4 }], 'Stagger delays the next attack by 0.4 s');
  eq(P.post({ id: 'precision', def: P.DEFS.precision }, W.dagger, false, { final: 5, raw: 9 }), [], 'secondary descriptors never contain another proc roll');
  eq(P.post({ id: 'doublestrike', def: P.DEFS.doublestrike }, W.katana, false, { final: 100, raw: 100 })[0].amount <= 100 * P.BURST_CAP, true, 'proc burst is capped at 60% of the hit'); }
// the save migration
{ const c = { equip: { weapon: { id: 'pickaxe', uid: 1 }, shield: { id: 'buckler', uid: 2 } } }, pack = []; const out = SF.migrateWeaponsV11(c, pack);
  eq([c.equip.shield, pack.map(i => i.id), out.moved], [null, ['buckler'], ['buckler']], 'v10 migration: a shield beside the now two-handed pickaxe moves to the pack');
  const c2 = { equip: { weapon: { id: 'hatchet', uid: 1 }, shield: { id: 'buckler', uid: 2 } } }; SF.migrateWeaponsV11(c2, []); eq(c2.equip.shield.id, 'buckler', 'the hatchet is one-handed now: its shield stays');
  eq(SF.migrateWeaponsV11(c, pack).moved, [], 'idempotent'); }

// ---- the duel engine and a reduced seeded simulation (the full report: tools/combat/weapon_sim.js, 1,000 encounters each)
{ const a = P.duel({ w: W.katana }, { w: W.mace, human: true }, { seed: 42 }), b = P.duel({ w: W.katana }, { w: W.mace, human: true }, { seed: 42 }); eq(JSON.stringify(a), JSON.stringify(b), 'a seeded duel is deterministic'); }
{ const S = P.duel({ w: W.broadsword, armorAR: 0 }, { w: { dmg: [0, 0], int: 9, inn: {}, types: SF.parseTypes('C10') }, skill: 0, def: 0, hp: 1e9, human: false }, { seed: 5, maxT: 3000, dummy: true, swapAt: 100 });
  eq(S.procs.A > 0 && S.procs.A / (S.t / 60) <= W.broadsword.ppm, true, 'over 50 minutes of continuous hitting the rate stays at or under the configured PPM (cooldowns apply)'); }
// v0.68.1 audit: lethal damage resolves before the fallen side attacks again (primary blow, riposte, damage over time), and Stagger
// delays the pending swing when it resolves (live swing-timer semantics, SF.swingDelayBy), for a ready and a charging swing
{ const bare = o => Object.assign({ w: W.sword, hp: 1, parry: 0, shieldAR: 0, armorAR: 0 }, o), hit = () => 0;
  let S = P.duel(bare({}), bare({}), { rng: hit });
  eq([S.winner, S.swings.B, S.dmg.B], ['A', 0, 0], 'two 1-HP swordsmen, every blow lands: the one killed by the first resolved blow never swings');
  S = P.duel(bare({}), bare({ hp: 1000, parry: 100, shieldAR: 1 }), { rng: hit, maxT: 3 });
  eq([S.winner, S.ripostes.B, S.swings.B], ['B', 1, 0], 'a riposte that kills the attacker ends the fight: the riposter does not also swing at a corpse');
  S = P.duel(bare({ hp: 1000 }), bare({ hp: 1, parry: 100, shieldAR: 1 }), { rng: hit, maxT: 3 });
  eq([S.winner, S.dmg.B, S.swings.B], ['A', 0, 0], 'a parried blow that still kills the defender: no riposte damage and no swing from the fallen defender');
  let n = 0; S = P.duel(bare({ w: W.dagger, hp: 1000 }), bare({ w: W.club, hp: 16 }), { rng: () => (n++ < 4 ? 0 : .999), maxT: 12, venom: 4 });
  eq([S.winner, Math.round(S.t * 100) / 100, S.swings.B], ['A', 2, 1], 'a poison tick that kills in the same step the victim is ready: the victim does not swing (one swing at 0 s, none at 2 s)');
  const sc = bare({ w: W.scepter, hp: 1000 }), swd = bare({ hp: 1000 }), stg = P.DEFS.stagger.pvp.dur;
  eq([P.duel(sc, swd, { rng: hit, maxT: stg - .05 }).swings.B, P.duel(sc, swd, { rng: hit, maxT: stg + .1 }).swings.B], [0, 1], `a Scepter staggering a ready swordsman at 0 s: his swing waits ${stg} s, then lands`);
  const chg = T => { let k = 0; return P.duel(sc, swd, { rng: () => (k++ === 0 ? .999 : 0), maxT: T }).swings.B; };   // the Scepter's first blow misses; its 2.25 s blow lands while the 2.5 s swing is charging
  eq([chg(2.5 + stg - .1), chg(2.5 + stg + .15)], [1, 2], 'a Scepter staggering a charging swing pushes that same swing back (2.5 s → 2.8 s), not the one after'); }
{ const a = {}, b = {}, x = {}, y = {}, op = []; for (const [t, at] of [[a, 0], [b, 1], [a, 2]]) op.push(P.openingHit(x, t, at)); eq(op, [true, true, false], 'Halberd opening per attacker and defender: A → B → A inside ten seconds is true, true, false');
  eq([P.openingHit(x, a, 11.9), P.openingHit(x, a, 22), P.openingHit(y, a, 22)], [false, true, true], 'a hit inside ten seconds refreshes the window; ten seconds without a hit on A makes A an opening again; another attacker has its own log'); }
// SF-QA-031: one contract for live applyBlow and the simulator (the matched browser fixture is tests/combat-smoke/parity.js)
{ const v = { tier: 3, charges: 2 };
  eq([P.venomHit(v, W.dagger, 0), v.charges, P.venomHit(v, W.dagger, 5), v.charges, P.venomHit(v, W.mace, 5), v.charges], [0, 2, 3, 1, 0, 1], 'a loaded blade poisons through the wound only: a blow parried or absorbed to 0 spends no charge; a blunt weapon carries none');
  eq([P.venomHit(null, W.dagger, 5), P.venomHit({ tier: 2, charges: 0 }, W.dagger, 5)], [0, 0], 'no venom, or a spent one, poisons nobody');
  const g = SF.POISON_GAP, a = SF.poisonOnto(null, 2, 10);
  eq([a, SF.poisonOnto(a, 2, 11), SF.poisonOnto(a, 1, 11), SF.poisonOnto(a, 3, 11), SF.poisonOnto(null, 0, 1)], [{ tier: 2, ticks: SF.POISON_TICKS, next: 10 + g }, null, null, { tier: 3, ticks: SF.POISON_TICKS, next: 10 + g }, null], 'poison: new starts its clock, equal or weaker changes nothing, stronger replaces and keeps the pending tick');
  const bare = o => Object.assign({ w: W.sword, hp: 1, parry: 0, shieldAR: 0, armorAR: 0 }, o), dummy = { w: { dmg: [0, 0], int: 9, inn: {}, types: SF.parseTypes('C10') }, skill: 0, def: 0, hp: 1e6, human: false };
  let S = P.duel(bare({ w: W.dagger, hp: 1e6, human: false }), Object.assign({}, dummy, { armorAR: 1000 }), { rng: () => .01, maxT: 6, venom: 3 });   // human: false, so no armour gap (v2): every blow is absorbed whole
  eq([S.hits.A > 2, S.dmg.A, S.poisonDmg || 0], [true, 0, 0], 'simulator: blows absorbed to 0 by armour never poison');
  S = P.duel(bare({ w: Object.assign({}, W.dagger, { proc: null }), hp: 1e6 }), dummy, { rng: () => .01, maxT: 8, venom: 1 });
  eq([S.swings.A > 4, (S.poisonDmg || 0) / SF.POISON[1]], [true, 3], 'simulator: a dagger hitting faster than the poison gap does not restart the poison: it ticks at 2, 4 and 6 s as in the game');
  const ppc = P.parryProcChance; P.parryProcChance = () => 1;
  try { S = P.duel(bare({}), bare({ parry: 100, shieldAR: 1 }), { rng: () => 0, maxT: .05 });
    eq([S.winner, S.ripostes.B, S.procs.B, S.dmg.B], ['A', 0, 0, 0], 'simulator: a parried blow that kills the riposting defender arms no riposte (no proc counted, no cooldown)');
    S = P.duel(bare({ hp: 1e6 }), bare({ hp: 1e6, parry: 100, shieldAR: 1 }), { rng: () => 0, maxT: .05 });
    eq([S.ripostes.B, S.dmg.A > 0, S.dmg.B > 0], [1, true, true], 'simulator: a parried blow the defender survives lands, then the riposte answers it'); }
  finally { P.parryProcChance = ppc; } }
const R = SIM.run(SF, 40), A = SIM.analyse(SF, R);
eq(Object.keys(R.scenarios).length >= 8, true, 'scenarios: PvE single, armoured, beast, group, poison, movement; PvP leather, plate, mage');
eq(ids.filter(id => R.ppm[id].measured !== null && !(R.ppm[id].measured <= R.ppm[id].noCooldown * 1.1 && R.ppm[id].measured >= R.ppm[id].expected * .75)), [], 'measured proc rates sit between the cooldown-adjusted expectation and the no-cooldown PPM');
eq(Object.values(R.defensive).every(d => d.ripostesPerMin > 0 && d.ripostesPerMin <= d.target * 1.1), true, 'Riposte fires under attack and stays at or under its PPM');
eq(A.noNiche, [], 'every weapon has a niche (scenario, role, economy, stamina or access)');
eq(A.dominant, [], 'no weapon is top 3 in most scenarios');
// QA III (#506): the per-attack weapon matrix (tools/combat/weapon_matrix.js; the full run is 10,000 attacks per configuration, 100,000 proc events)
{ const MX = require('../tools/combat/weapon_matrix.js'), T = MX.TARGETS(SF);
  eq([MX.legalMaterials(SF, 'sword').length, MX.legalMaterials(SF, 'club').length, MX.legalMaterials(SF, 'hatchet'), MX.legalQualities(SF, 'knife'), MX.legalQualities(SF, 'kryss')],
    [SF.METALS.length, SF.WOODS.length, [null], ['normal'], ['low', 'normal', 'exceptional']], 'matrix: metal weapons take every metal, wood weapons every wood, tools none; tools are always normal quality');
  const run = (id, cfg, tk, seed) => MX.attackRun(SF, W[id], Object.assign({ n: 2000 }, cfg), T[tk], seed);
  eq(JSON.stringify(run('katana', {}, 'pvp_leather', 9)), JSON.stringify(run('katana', {}, 'pvp_leather', 9)), 'matrix: a seeded attack run is deterministic');
  for (const id of ['broadsword', 'hammer', 'repeatingcrossbow']) { const x = MX.attackRun(SF, W[id], { events: 20000 }, T.dummy, 77), ch = P.chance(W[id], SF.swingDelay(100, W[id], 100, 100), 100);
    eq([Math.abs(x.chanceObserved - ch) / Math.sqrt(ch * (1 - ch) / x.offCdRolls) < 4, x.minGap >= P.DEFS[W[id].proc].icd - 1e-9], [true, true], `matrix: ${id} fires at SF.PROC.chance off cooldown and never inside its cooldown`); }
  const moved = ids.filter(id => run(id, { atk: { mounted: true } }, 'pve_troll', 3).dps !== run(id, {}, 'pve_troll', 3).dps);
  eq(moved, ['lance'], 'matrix: riding changes the damage of the lance only (its mounted charge)'); }
// Weapon Balance v2 (docs/combat/WEAPON_BALANCE_V2.md): a reduced scorecard pass of tools/combat/weapon_balance.js. The full run (80 runs,
// 300-duel panel) is in docs/combat/WEAPON_BALANCE_V2_SCORECARD.md; here the targets that do not need the duel panel, on 8 runs each.
{ const B = require('../tools/combat/weapon_balance.js'), R = B.run(SF, { n: 8, duels: 0, gear: ['broadsword', 'dagger', 'shortbow'] }), V = B.targets(SF, R, B.TARGETS);
  for (const t of V.filter(x => ['B1', 'B2', 'B4', 'B7'].includes(x.id))) eq([t.id, t.ok, t.rows], [t.id, true, []], 'balance target ' + t.id + ': ' + t.text);
  const med = k => { const v = ids.filter(id => !B.TOOLS.includes(id)).map(id => R.w[id][k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  eq(['dagger', 'butcherknife', 'knife', 'katana', 'cutlass'].filter(id => R.w[id].pvp_plate < .35 * med('pvp_plate')), [], 'light blades get through plate (QA III: 0 % of duels before v2)');
  const G = B.run(SF, { n: 40, duels: 0, only: ['axe', 'crescentblade', 'scythe'], sits: ['pve_soft', 'pve_group'] }), pack = id => G.w[id].pve_group / G.w[id].pve_soft;   // what a pack adds over one foe
  eq(['crescentblade', 'scythe'].map(id => pack(id) > pack('axe') + .07), [true, true], 'the wide-arc blades gain far more than the axe against a pack (QA III: Pareto-inferior before v2)'); }
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
