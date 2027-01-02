/* ================= GAME: actors, intents, combat, magic, gathering, crafting, death ================= */
const MON = {
  rat:   { n: 'dock rat',    col: '#7a6a62', size: .7,  h: 34, hp: 20, atk: 22, def: 20, dmg: [3, 6],  reach: 1.15, tele: .45, rec: 1.3,  speed: 3.6, aggro: 6,   leash: 16, armor: 4,  diff: 15, loot: { gold: [2, 9] }, skin: { hide: [1, 1] } },
  boar:  { n: 'reed boar',   col: '#6e4c34', size: 1.15, h: 46, hp: 55, atk: 40, def: 38, dmg: [8, 12], reach: 1.4,  tele: .8,  rec: 1.9,  speed: 4.5, aggro: 4.5, leash: 20, armor: 14, diff: 40, loot: { gold: [0, 4] }, skin: { hide_thick: [3, 3], sinew: [1, 2], meat: [2, 2] } },
  hound: { n: 'marsh hound', col: '#5c645a', size: 1,   h: 46, hp: 46, atk: 58, def: 55, dmg: [6, 9],  reach: 1.3,  tele: .42, rec: 1.05, speed: 4.6, aggro: 9,   leash: 26, armor: 10, diff: 60, loot: { gold: [3, 14], reedash: [0, 2] }, skin: { hide: [2, 2], sinew: [2, 2], meat: [1, 1] } } };
Object.assign(MON.rat, { tame: 25, bite: .2 }); Object.assign(MON.boar, { tame: 55, bite: .5 }); Object.assign(MON.hound, { tame: 55, bite: .45 });
Object.assign(MON, {
  snapper:   { n: 'mud snapper', col: '#5e5a38', size: 1.05, h: 34, hp: 60, atk: 45, def: 50, dmg: [9, 14], reach: 1.2, tele: .7, rec: 1.6, speed: 2.8, aggro: 4, leash: 14, armor: 30, diff: 50, tame: 80, strong: 1, bite: .6, loot: { shelldust: [1, 3] }, skin: { hide_thick: [2, 2], meat: [2, 3] } },
  spider:    { n: 'mire spider', col: '#2a2630', size: .95, h: 30, hp: 40, atk: 55, def: 50, dmg: [5, 8], reach: 1.2, tele: .5, rec: 1.1, speed: 4.3, aggro: 7, leash: 20, armor: 8, diff: 55, poison: [1, .35], tame: 80, strong: 1, bite: .5, loot: { silk: [2, 4], marshroot: [0, 2] }, skin: { sinew: [1, 2] } },
  smuggler:  { n: 'brine smuggler', scout: '#6a2a2a', size: 1, h: 66, hp: 60, atk: 55, def: 55, dmg: [7, 11], reach: 1.3, tele: .35, rec: .95, speed: 4.2, aggro: 7, leash: 22, armor: 20, diff: 55, hideChance: .5, purse: [10, 30], loot: { gold: [8, 25], bandage: [0, 3], lockpick: [0, 2], arrow: [0, 8] } },
  wisp:      { n: 'ash wisp', col: '#ff8a30', size: .8, h: 40, hp: 30, atk: 60, def: 45, dmg: [9, 13], reach: 7, tele: .8, rec: 1.6, speed: 3.4, aggro: 9, leash: 18, armor: 0, diff: 60, ranged: 1, keep: 4, loot: { reedash: [2, 4], lanternoil: [1, 2] } },
  sentinel:  { n: 'bell sentinel', col: '#7a6a48', size: 1.3, h: 70, hp: 120, atk: 65, def: 70, dmg: [12, 18], reach: 1.6, tele: 1.1, rec: 2.2, speed: 3.2, aggro: 6, leash: 16, armor: 40, diff: 75, ward: 20, loot: { ironbar: [1, 3], bellshard: [0, 1], gold: [10, 30] }, rare: [['mace', .2], ['waraxe', .1]] },
  captain:   { n: 'drowned captain', scout: '#1e4a5a', size: 1.1, h: 70, hp: 160, atk: 75, def: 75, dmg: [14, 20], reach: 1.6, tele: .6, rec: 1.3, speed: 4.0, aggro: 8, leash: 20, armor: 25, diff: 85, loot: { gold: [60, 120], bellshard: [1, 2], draught: [0, 2] }, rare: [['chain_tunic', .25], ['glaive', .2], ['crossbow', .15], ['heavycrossbow', .1]] },
  bellkeeper:{ n: 'the Bellkeeper', col: '#8a6a30', size: 2.2, h: 120, hp: 450, atk: 90, def: 80, dmg: [26, 36], reach: 2.6, tele: 1.2, rec: 1.3, speed: 2.6, aggro: 12, leash: 14, armor: 35, diff: 95, boss: 1, aoe: 2.6, ward: 40, wardEvery: 20, ranged2: { dmg: [16, 24], range: 9, tele: 1.0 }, loot: { gold: [300, 500], bellshard: [3, 6], blacksalt: [4, 8] }, rare: [['plate_chest', .5], ['plate_leggings', .35], ['great_helm', .2], ['glaive', .3]] } });
/* Bestiary v1 creatures (art: src/bestiary-art.js). Stats are provisional placeholders on the existing tiers; spawn placement and balance are separate work, so none are in SPAWNS yet. h = sprite height in px. */
Object.assign(MON, {
  slime:           { n: 'bog slime',       size: .8,  h: 42,  hp: 35,  atk: 35, def: 25, dmg: [4, 7],   reach: 1.1, tele: .7,  rec: 1.4, speed: 2.2, aggro: 5,  leash: 14, armor: 2,  diff: 30, poison: [1, .25], loot: { gold: [0, 6], marshroot: [0, 2] } },
  dire_wolf:       { n: 'dire wolf',       size: 1.05, h: 70, hp: 70,  atk: 65, def: 60, dmg: [8, 12],  reach: 1.3, tele: .45, rec: 1.1, speed: 4.8, aggro: 10, leash: 26, armor: 12, diff: 65, loot: { gold: [0, 6] }, skin: { hide_wolf: [2, 3], sinew: [2, 2], meat: [2, 2], bone: [1, 2] } },
  giant_spider:    { n: 'giant spider',    size: 1.2, h: 66,  hp: 75,  atk: 62, def: 55, dmg: [8, 12],  reach: 1.3, tele: .55, rec: 1.2, speed: 4.2, aggro: 7,  leash: 20, armor: 12, diff: 65, poison: [2, .35], loot: { silk: [3, 6] }, skin: { sinew: [1, 2] } },
  orc:             { n: 'orc',             size: 1.05, h: 82, hp: 80,  atk: 60, def: 55, dmg: [9, 14],  reach: 1.4, tele: .6,  rec: 1.3, speed: 4.0, aggro: 8,  leash: 22, armor: 22, diff: 60, loot: { gold: [10, 30], bandage: [0, 2] } },
  lizardman:       { n: 'lizardman',       size: 1,   h: 92,  hp: 75,  atk: 62, def: 60, dmg: [8, 13],  reach: 1.6, tele: .55, rec: 1.2, speed: 4.3, aggro: 8,  leash: 22, armor: 18, diff: 60, loot: { gold: [8, 24] }, skin: { hide_spined: [2, 3] } },
  harpy:           { n: 'harpy',           size: 1.05, h: 84, hp: 65,  atk: 60, def: 62, dmg: [7, 11],  reach: 1.3, tele: .5,  rec: 1.1, speed: 4.8, aggro: 9,  leash: 24, armor: 8,  diff: 60, loot: { gold: [5, 20] }, skin: { meat: [1, 2], feather: [10, 20] } },
  gargoyle:        { n: 'gargoyle',        size: 1.2, h: 78,  hp: 110, atk: 68, def: 68, dmg: [11, 16], reach: 1.4, tele: .75, rec: 1.6, speed: 3.8, aggro: 8,  leash: 18, armor: 36, diff: 72, loot: { gold: [20, 50], ironbar: [0, 2] }, skin: { hide_barbed: [1, 3] } },
  troll:           { n: 'troll',           size: 1.8, h: 125, artScale: 1.3,  hp: 160, atk: 70, def: 60, dmg: [14, 20], reach: 1.6, tele: .9,  rec: 1.8, speed: 3.6, aggro: 7,  leash: 18, armor: 24, diff: 78, loot: { gold: [25, 60] }, skin: { hide_troll: [4, 5], meat: [3, 4], bone: [2, 3] } },
  ettin:           { n: 'ettin',           size: 2, h: 141, artScale: 1.5,  hp: 190, atk: 72, def: 62, dmg: [15, 22], reach: 1.7, tele: 1.0, rec: 2.0, speed: 3.4, aggro: 7,  leash: 18, armor: 26, diff: 80, loot: { gold: [30, 70] }, skin: { hide_horned: [2, 4], bone: [2, 4] } },
  earth_elemental: { n: 'earth elemental', size: 1.5, h: 100, hp: 220, atk: 70, def: 70, dmg: [14, 21], reach: 1.6, tele: 1.1, rec: 2.1, speed: 2.6, aggro: 6,  leash: 14, armor: 45, diff: 82, loot: { gold: [10, 40], ironbar: [1, 4] } },
  lich_lord:       { n: 'the Lich Lord',   size: 2, h: 138, artScale: 1.3, hp: 520, atk: 90, def: 82, dmg: [24, 34], reach: 1.8, tele: .9, rec: 1.2, speed: 3.0, aggro: 12, leash: 16, armor: 30, diff: 95, boss: 1, fallLine: 'The cold light leaves its eyes.', ranged2: { dmg: [18, 26], range: 9, tele: 1.0 }, loot: { gold: [300, 500], bellshard: [2, 4], blacksalt: [3, 6], bone: [6, 10] }, rare: [['plate_chest', .4]] } });
Object.assign(MON.wisp, { magic: 4 }); MON.lich_lord.ranged2.magic = 6;   // the wisp's fire and the Lich Lord's bolt are spells (circles 4 and 6) for Resisting Spells
const SPAWNS = [
  { type: 'rat', x: 80, y: 246, r: 18, max: 5 }, { type: 'rat', x: 80, y: 356, r: 18, max: 5 }, { type: 'rat', x: 150, y: 300, r: 16, max: 4 },
  { type: 'boar', x: 215, y: 300, r: 42, max: 9 }, { type: 'boar', x: 290, y: 250, r: 40, max: 7 }, { type: 'boar', x: 300, y: 350, r: 36, max: 6 },
  { type: 'snapper', x: 455, y: 345, r: 26, max: 5 }, { type: 'spider', x: 505, y: 255, r: 26, max: 5 }, { type: 'wisp', x: 440, y: 300, r: 30, max: 4 },
  { type: 'smuggler', x: 232, y: 284, r: 7, max: 2 }, { type: 'smuggler', x: 318, y: 308, r: 7, max: 2 }, { type: 'smuggler', x: 395, y: 282, r: 7, max: 2 },
  { type: 'hound', x: 420, y: 330, r: 34, max: 7, pack: 2 }, { type: 'hound', x: 440, y: 250, r: 34, max: 7, pack: 2 }, { type: 'hound', x: 520, y: 320, r: 30, max: 5, pack: 3 }];
for (const s of SPAWNS) { s.n = 0; s.next = 0; }
const $ = s => document.querySelector(s);
let ONW = null;   /* online world session (src/online.js): set while playing online; the offline game never sets it */
let R = Math.random; const rnd = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = v => (v / 10).toFixed(1);
let MOVE_SCALE = SF.MOVE_SCALE; /* the one world speed constant (src/rules.js): spec speeds are m/s; this maps them onto the tile scale. Player, townsfolk and creatures scale together. */
let GT = 0, P = null, AIM = null, TRACKS = null, NID = 1;
const ents = [], FX = [], EFX = [], LOG = [], SKLOG = [];
const JOY = { on: false, x0: 0, y0: 0, x: 0, y: 0, sprint: false };
const RMB = { on: false, x: 0, y: 0 }, RMB_DEAD = 14;   /* right mouse button held over the world (desktop): walk toward the cursor, CSS px; no movement within RMB_DEAD of your feet */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sv = k => SF.SK.value(P, k);            // displayed skill (real + a small stat lift): what every check uses
const svReal = k => SF.SK.base(P, k);        // real skill: prerequisites, trainers, the 700 cap
/* ---------- Living World Phase 1: every actor has a stable id, an archetype and a controller (src/world.js, docs/WORLD_SIMULATION_PROGRESS.md) ----------
   WS is this world's SIM state, made at boot. Corpses and piles are world objects, not actors. Species classes are data; an unlisted creature is a monster. */
let WS = null;
const SPECIES_CLASS = { rat: 'animal', boar: 'animal', hound: 'animal', snapper: 'animal', wreckcrab: 'animal', spider: 'animal', giant_spider: 'animal', dire_wolf: 'animal', smuggler: 'criminal' };
const MERCHANT_ROLES = { banker: 1, campbank: 1 };
function archetypeOf(e) {
  if (e === P) return 'player';
  switch (e.kind) {
    case 'npc': return e.role === 'guard' ? 'guard' : e.role === 'adventurer' ? 'adventurer' : MERCHANT_ROLES[e.role] || SHOPS[e.role] ? 'merchant' : 'civilian';
    case 'ally': return 'hireling';
    case 'pet': return e.summon || !e.type ? 'summon' : 'pet';
    case 'mon': return SPECIES_CLASS[e.type] || 'monster';
  }
  return null;
}
function idKey(e, a) {
  if (a === 'player') return { id: 'player:' + (e.id || 'p1') };
  if (a === 'hireling') return { prefix: 'npc', name: e.aid || e.name };
  if (e.roadId) return { id: e.roadId };   // a passer-by on the road (src/roadlife.js): not a named townsperson
  if (e.kind === 'npc') return { prefix: 'npc', name: e.name };
  if (e.restoreId) return { id: e.restoreId, prefix: 'mon:' + (e.type || 'x') };   // a saved creature keeps its id (phase 6)
  const prefix = (e.kind === 'pet' ? (a === 'summon' ? 'summon' : 'pet') : 'mon') + ':' + (e.type || 'x');
  if (e.kind === 'pet' && e.savedAid) { const id = e.savedAid; delete e.savedAid; return { id, prefix }; }   // a loaded pet keeps its actor id (v0.33.1); a taken id falls back to a new one
  return { prefix };
}
/* give an entity its id and controller; re-derive the controller when it changes kind (a tamed creature keeps its id) */
function simAdopt(e) {
  if (!WS || !e || e.gone) return null; const a = archetypeOf(e); if (!a) return null;
  if (!e.actorId) { WS.adopt(e, a, idKey(e, a)); simEmit('ActorSpawned', { actor: e.actorId, archetype: a, species: e.type || e.role || null, x: e.x, y: e.y }); }
  else if (e.archetype !== a) { e.archetype = a; e.ctrl = SIM.controllerFor(a); }
  return e.ctrl;
}
function simEmit(type, d) { if (!WS) return null; try { return WS.bus.emit(type, d); } catch (err) { console.error(err); return null; } }
const aidOf = e => e ? e === P ? (P.actorId || 'player') : e.actorId || null : null;
const addEnt = o => { o.id = NID++; o.speed = 0; ents.push(o); simAdopt(o); if (o.allyBody) ALLY_BODY.gen++; if (o.advBody) ADV_BODY.gen++; return o; };
/* the hireling's body (v0.97): looked up once per new body instead of a scan of every entity on every step (thousands with the busier wilds) */
const ALLY_BODY = { gen: 0 }, ADV_BODY = { gen: 0 };   // ADV_BODY: the same for the adventurers' bodies (advBodyOf, src/adventurers.js)
function allyBodyOf(a) { let b = a._body; if (b && !b.gone && b.allyBody === a.aid) return b; if (a._bodyGen === ALLY_BODY.gen) return null;
  a._bodyGen = ALLY_BODY.gen; b = ents.find(e => e.allyBody === a.aid && !e.gone) || null; a._body = b; return b; }
const rmEnt = e => { const i = ents.indexOf(e); if (i >= 0) ents.splice(i, 1); e.gone = true; if (e._gk !== undefined) ECOS.grid.remove(e); if (e.kind === 'mon' && e.sp && !e.dead) ecoLeft(e); if (WS && e.actorId && WS.reg.get(e.actorId) === e) { WS.drop(e); simEmit('ActorRemoved', { actor: e.actorId, dead: !!e.dead }); } };
const alive = e => e && !e.gone && !e.dead;
/* a chance as a percentage with up to two decimals; only zeroes after the decimal point are dropped (v0.68.1: 40% used to read 4%) */
const pctText = v => { let t = (v * 100).toFixed(2); if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, ''); return t + '%'; };
/* people carry their notoriety colour (src/law.js) */
function relColor(e) { return e && e.kind !== 'corpse' ? npRel(e).color : '#d8d0c0'; }   // the overhead-name colour (v0.58): rings and the minimap agree with the names
/* the facts an overhead name shows (src/nameplate.js): notoriety from the law, ownership, and whether a creature will fight you */
function npHostile(m) {
  if (!(m.hp > 0) || m.pacified > GT) return false; const t = m.target;
  if (t && (t === P || t.kind === 'pet' || t.kind === 'ally' || t.owner === P || !!t.summon)) return true;
  return typeof ecoEnemy === 'function' ? !!ecoEnemy(m, P) : !!MON[m.type] && (MON[m.type].aggro || 0) > 0;
}
function npRel(e) {
  const foreign = !!e.ownedBy && (e.kind === 'mon' || !!e.foreign), owned = e !== P && !foreign && (e.kind === 'pet' || e.kind === 'ally' || !!e.summon || e.owner === P), human = e === P || e.kind === 'npc' || e.kind === 'remote', d = e.kind === 'mon' ? MON[e.type] : null;
  return NPL.relation({ self: e === P, kind: e.kind, owned, foreign, summon: !!e.summon, hireling: e.kind === 'ally', noto: human && !owned ? (notoOf(e) || 'innocent') : null,
    hostile: foreign ? e.hp > 0 && (e.target === P || !!(e.summon && e.summon.wild)) : !!d && npHostile(e), boss: !!(d && d.boss), hidden: e === P && !!P.hidden, ghost: !!e.ghost && e !== P, greenhand: e === P ? ghActive() : e.kind === 'remote' && !!e.gh, guide: e === P ? typeof owGuideMe === 'function' && owGuideMe() : e.kind === 'remote' && !!e.gd, guild: typeof owGuildStanding === 'function' ? owGuildStanding(e) : null });   // MP-08c: guildmates and allies green, enemies orange
}

/* ---------- log ---------- */
function log(t, c, kind) { LOG.push({ t, c: c || '#e8e2d2', at: GT, kind: kind || 'sys' }); if (LOG.length > 300) LOG.shift(); renderLog(); if (typeof winNote === 'function') winNote(t, c); }
/* a line a newcomer has to have time to read (the first errand, how to walk): it stays for `keep` seconds instead of the usual 12 */
function logKeep(t, c, keep) { log(t, c); LOG[LOG.length - 1].keep = keep; }
function floater(x, y, t, c) { FX.push({ k: 'txt', x, y, t, c, t0: GT, dur: 1.1 }); }
const CHATR = SF_CHAT;
function say(e, t, secs, spoken) { e.say = { t, until: GT + (secs || 3), spoken: !!spoken }; }   // NPC barks (3 s) and spoken lines (SF_CHAT.seconds)
/* ---------- skill checks (src/skills.js, SF.SK): every use goes through one of these and lands in the skill log ---------- */
const STAT_NAME = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' };
const skillTen = (from, to) => Math.floor(to / 100 + 1e-6) > Math.floor(from / 100 + 1e-6);   // owner, 2026-12-24: the gain sound is for each full ten (10.0, 20.0 … 100.0) only; values are in tenths
function noteLearn(key, r) {
  if (!r) return r;
  SKLOG.push({ k: key, at: GT, r: r.gained ? `+${f1(r.amount)} → ${f1(P.skills[key].v)}` + (r.lowered ? ` (−${f1(r.loweredAmount || r.amount)} ${(r.loweredAll || [r.lowered]).map(k => SF.SKILL[k].n).join(', ')})` : '') : r.reason || '' }); if (SKLOG.length > 80) SKLOG.shift();
  if (r.gained) { log(`${SF.SKILL[key].n} +${f1(r.amount)} (${f1(P.skills[key].v)})`, '#7fd4ff', 'skill'); if (skillTen(P.skills[key].v - r.amount, P.skills[key].v)) snd('skill.gain'); }
  if (r.stat && P.base && typeof recomputeStats === 'function') recomputeStats();
  if (r.stat) { log(`Your ${STAT_NAME[r.stat.stat]} rises to ${r.stat.value}.` + (r.stat.lowered ? ` Your ${STAT_NAME[r.stat.lowered]} falls to ${(P.base || P)[r.stat.lowered]} (it is set to Lower, and 225 is the most anyone can hold).` : ''), '#ffe08a', 'skill');
    simEmit('StatChanged', { actor: aidOf(P), stat: r.stat.stat, value: r.stat.value, lowered: r.stat.lowered || null, skill: key });
    eqChanged(); }   // a Strength point given up: recomputeStats (src/magic.js) has already put away what it made too heavy
  return r;
}
/* Strength falling under a worn piece's requirement (a buff ending, a hex, a point given up at the 225 cap) puts the piece back in the
   backpack, never on the ground (SF-QA-030; recomputeStats in src/magic.js calls this whenever the effective Strength drops) */
function strDropped(from) { if (!P || P.ghost || !P.equip) return; for (const sl of SF.EQ.overStrength(P, from)) { const it = P.equip[sl]; if (unequipTo(sl)) log(`${iname(it)} is too heavy for your Strength now; you put it in your backpack.`, '#ffb070'); } }
const skCtx = ctx => Object.assign({ rng: R, now: GT, stats: P.base || P, locks: P.statLocks, at: { x: P.x, y: P.y, sect: P.sect || 0 }, power: keenOn() }, ctx || {});   // at: where the 8x8 gain squares count (SK.MACRO)   // stat gains land on the unbuffed stats (src/magic.js keeps buffs on top)
/* the keen hour (SF.SK.POWER): the first hour of play each local day learns faster. Its clock lives beside the save, never in it
   (localStorage 'shardfall.keenhour': { name, day, used }), so old saves load as they are; online the server keeps its own. */
const KEEN = { st: null, name: null, dirty: 0, today: () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); } };
function keenLoad() { if (KEEN.name === P.name) return; KEEN.name = P.name; KEEN.st = null; try { const j = JSON.parse(localStorage.getItem('shardfall.keenhour') || 'null'); if (j && j.name === P.name && typeof j.day === 'string' && Number.isFinite(j.used)) KEEN.st = { day: j.day, used: j.used }; } catch (e) { } }
function keenStore() { KEEN.dirty = 0; try { localStorage.setItem('shardfall.keenhour', JSON.stringify({ name: P.name, day: KEEN.st.day, used: Math.round(KEEN.st.used) })); } catch (e) { } }
function keenTick(dt) {
  if (ONW || !P) return; keenLoad();
  const r = SF.SK.powerClock(KEEN.st, KEEN.today(), dt); KEEN.st = r.st; KEEN.dirty += dt;
  if (r.began) log(SF.SK.POWER_LINES.begins, '#ffe08a', 'skill'); if (r.ended) log(SF.SK.POWER_LINES.ends, '#ffe08a', 'skill');
  if (r.began || r.ended || KEEN.dirty >= 15) keenStore();
}
const keenOn = () => !ONW && !!KEEN.st && KEEN.name === (P && P.name) && KEEN.st.day === KEEN.today() && SF.SK.POWER.on && KEEN.st.used < SF.SK.POWER.seconds;
/* the 8x8 gain squares (SF.SK.MACRO): a word the first time in a while a gain is held back where you stand */
SF.SK.onSquare = (ch, key) => { if (ch === P && !ONW) log(`You feel you have learned all you can of ${SF.SKILL[key].n} here for now. Move on a little way.`, '#b8c8d8', 'skill'); };
/* a use checked against a difficulty window [min, max] in skill points: returns whether it succeeded; teaches when it was a challenge */
function skillCheck(key, min, max, ctx) { const r = SF.SK.check(P, key, min, max, skCtx(ctx)); noteLearn(key, r.learn); return r.success; }
/* the action rolled its own success with chance `chance`; teach from it (optionally only inside a window) */
function skillUse(key, chance, success, ctx, win) { return noteLearn(key, SF.SK.use(P, key, chance, success, skCtx(ctx), win)); }
/* interim shape for uses reworked in later phases: a difficulty d teaches across d − 50 … d + 50 */
function gain(key, diff, ctx) { const v = sv(key), ch = SF.SK.windowChance(v, diff - 50, diff + 50); return skillUse(key, ch, true, ctx); }

/* ---------- sound: src/audio.js (SFXA) plays the sound pack; this section decides what plays and where ---------- */
let AC = null, muted = false;   // AC is SFXA's shared AudioContext once a gesture unlocks it; muted persists in SETTINGS
const SND = { gainAt: -9, hurtAt: -9, stepAcc: 0, zone: null, ambNext: 0, ambPos: null, grp: {}, musWant: undefined, musAt: 0, musFirst: 0, scCur: null, scKey: '', scNext: 0, scSt: 0, scState: null };
const snd = (ev, o) => { WFX.heard(ev, null, o); return SFXA.play(ev, o); };                                                     // UI and the player's own sounds: centred
const sndAt = (ev, at, o) => { WFX.heard(ev, at, o); return SFXA.play(ev, Object.assign({ pos: { x: at.x, y: at.y }, ent: at.kind ? at : null, key: at.id }, o || {})); };   // WFX.heard: the picture of the same action (src/worldfx.js)
const sndOnce = (k, cd) => { if (GT < (SND.grp[k] || 0)) return false; SND.grp[k] = GT + cd; return true; };   // group cooldown
/* a world sound is heard only near the player, never from hidden foes, other levels or rooms out of sight */
SFXA.where = (p, e) => {
  if (!P) return null; const d = Math.hypot(p.x - P.x, p.y - P.y);
  if (e && e !== P && e.hidden) return null;
  const lv = levelAt(Math.floor(P.x), Math.floor(P.y)); if (lv !== levelAt(Math.floor(p.x), Math.floor(p.y))) return null;
  if (d > 5 && (lv || (e && e.kind === 'mon')) && !los(P, p)) return null;
  const sx = (SX(p.x, p.y) - SX(P.x, P.y)) / CAM.f; let pan = cl(sx / Math.max(160, VW * .5), -1, 1) * .85; if (d < 2) pan *= d / 2;
  return { d, pan };
};
/* Weapon System V1.1: creatures that fight with a weapon roll that weapon's automatic proc through the same engine (their damage stays
   their own). Orcs club and maul, smugglers and the drowned captain cut, lizardmen thrust, trolls maul. Kept apart from MON so the
   bestiary tables can grow without touching it. */
const MON_WPN = SF.MON_WPN;   // src/rules.js since MP-05-02: the server rolls these creatures' weapon procs too
SFXA.onUnlock(ctx => { AC = ctx; SFXA.warm(['step.stone', 'step.wood', 'step.grass', 'step.dirt', 'step.sand', 'swing.sword', 'swing.dagger', 'swing.glaive', 'swing.hammer', 'swing.unarmed', 'hit.flesh', 'hit.bone', 'door.wood.open', 'door.wood.close', 'rat.alert', 'rat.attack', 'rat.death', 'skeleton.alert', 'skeleton.attack', 'skeleton.death']); });
const ARMORED = { snapper: 1, wreckcrab: 1, sentinel: 1, bellkeeper: 1, captain: 1 };   // shell or plate
const CRE = { rat: 'rat', skeleton: 'skeleton', hound: 'hound', boar: 'boar', wreckcrab: 'crab', snapper: 'crab', spider: 'spider', wisp: 'wisp' };
function hurtVoice(g) { if (GT - SND.hurtAt < .8) return; SND.hurtAt = GT; snd('player.hurt', { gain: g }); }
/* one impact owner for every blow: hx = { w: weapon, area, quiet, blocked } */
function hitSound(t, kind, src, hx, lethal) {   // the one place every wound passes: its sound, and its sparks and blood (VFX.hit, src/spellfx.js)
  if (!(hx && hx.drawn)) try { VFX.hit(t, src, kind, hx, lethal); } catch (e) { }
  hx = hx || {}; const me = t === P;
  if (kind === 'spell') { if (me && !lethal) hurtVoice(.8); return; }   // spells sound at their own effect
  if (kind === 'poison') { if (me && !lethal) hurtVoice(.45); return; }  // a tick is not a blow
  if (kind === 'bleed') { if (me && !lethal) hurtVoice(.35); return; }   // a bleed tick (Weapon System V1.1) is not a blow either
  if (!hx.quiet && !hx.area) {
    let ev = 'hit.flesh';
    if (hx.blocked) ev = 'block.shield';
    else if (me) ev = metalTorso(P) ? 'hit.armor' : 'hit.flesh';
    else if (t.type === 'skeleton' || (MON[t.type] || {}).art === 'skeleton') ev = 'hit.bone';
    else if (ARMORED[t.type]) ev = 'hit.armor';
    else if (hx.w && (hx.w.fam === 'Hammer' || hx.w.fam === 'Unarmed')) ev = 'hit.blunt';
    if (me) snd(ev, { key: 'impP' }); else sndAt(ev, t, { key: 'imp' + t.id });
  }
  if (me && !lethal) hurtVoice(hx.area ? .8 : 1);
}
function swingSound(s) {
  const fam = s.w.fam; if (s.w.ammo) return;   // bows sound at release
  s.snd = snd('swing.' + fam.toLowerCase(), { key: 'P', peakIn: s.t1 - GT, late: .05, valid: () => P.swing === s || s.resolved });
}
/* a voice serves several kinds: VOICE[type] = [pitch, loudness], so an ogre is deeper than a troll (the table is in src/worldsound.js) */
const VOICE = {}, creOpt = (m, o) => { const v = VOICE[m.type]; o = o || {}; if (v) { o.rate = v[0]; o.gain = (o.gain === undefined ? 1 : o.gain) * v[1]; } return o; };
const deathSound = m => { const sp = CRE[m.type]; if (sp && SFXA.has(sp + '.death')) sndAt(sp + '.death', m, creOpt(m, { prio: 4 })); };
/* creature cues: alert on entering aggro on the player, attack-specific wind-up on the telegraph */
function monSound(m, s0) {
  const sp = CRE[m.type], s = m.state, d = MON[m.type];
  if ((s0 === 'idle' || s0 === 'return') && (s === 'chase' || s === 'tele') && m.target === P && sp && SFXA.has(sp + '.alert')) sndAt(sp + '.alert', m, creOpt(m));
  if (s === 'tele' && s0 !== 'tele') { const ev = d.boss && m.mode === 'aoe' ? d.aoeSnd || 'boss.bell' : m.mode !== 'r2' && sp && SFXA.has(sp + '.attack') ? sp + '.attack' : 'combat.warn'; sndAt(ev, m, creOpt(m)); }
}
function surfaceStep(px, py) {
  const x = Math.floor(px), y = Math.floor(py), t = tAt(x, y);
  if (t === T.BR) return 'step.wood';                                    // timber boardwalk over water
  const b = insideBuildTile(x, y); if (b && b.floor) return b.floor === 'floor_timber' ? 'step.wood' : 'step.stone';
  if (t === T.FL) return 'step.wood'; if (t === T.CF || t === T.SD || t === T.SU) return 'step.stone';
  const g = envGroundId(t, x, y, 0) || '';
  if (typeof hwSnowAt === 'function' && hwSnowAt(x, y)) return 'step.snow';   // the snow cover of Hearthwake
  return /shallow|water/.test(g) ? 'step.water' : /cobble/.test(g) ? 'step.stone' : /sand/.test(g) ? 'step.sand' : /mud/.test(g) ? 'step.mud' : /dirt/.test(g) ? 'step.dirt' : 'step.grass';
}
/* footfalls follow the Walk clip: two per 8-frame cycle at its speed-scaled frame rate (presentation only, not stepBudget) */
function stepSound(m) {
  if (P.ghost) { SND.stepAcc = 0; return; }
  const sp = Math.max(.5, P.speed), stride = sp * 4 / (12 * Math.min(1.4, Math.max(.7, sp / 5)));
  SND.stepAcc += m; if (SND.stepAcc < stride) return; SND.stepAcc %= stride;
  snd(surfaceStep(P.x, P.y), { key: 'P', gain: P.hidden ? .4 : 1 });
}
const CRAFT_SND = { tailoring: 'craft.stitch', carpentry: 'craft.saw', bowcraft: 'craft.fletch', alchemy: 'craft.alchemy', cooking: 'craft.cook', tinkering: 'craft.tinker', inscription: 'craft.stitch', cartography: 'craft.stitch' };
function craftSound(r, ok) { if (!sndOnce('craft', .5)) return; snd(!ok ? 'craft.fail' : recipeCat(r) === 'Smelt' ? 'craft.smelt' : CRAFT_SND[r.skill] || (r.station === 'anvil' ? 'craft.smith' : 'craft.saw')); }
/* spell effects sound at the target or ground point: by spell where it has a clear voice, else by effect, else magic.release */
const SPELL_SND = { mend: 'magic.heal', gmend: 'magic.heal.great', cleanse: 'magic.heal', stoneveil: 'magic.ward', step: 'magic.blink', lantern: 'magic.blink', siltbind: 'magic.root', venom: 'magic.poison', hex: 'magic.hex', unweave: 'magic.dispel', reedling: 'magic.summon', ember: 'magic.fire', cinderseal: 'magic.fire', bellfire: 'magic.fire', saltstorm: 'magic.storm', tidelance: 'magic.frost',
  'magery.29': 'magic.heal.great', 'magery.18': 'magic.fireball', 'magery.28': 'magic.fire', 'magery.51': 'magic.fire', 'magery.30': 'magic.storm', 'magery.49': 'magic.storm', 'magery.55': 'magic.storm', 'magery.43': 'combat.blast', 'magery.37': 'magic.hex', 'magery.23': 'door.unlock', 'magery.14': 'magic.dispel', 'magery.24': 'magic.ward', 'magery.50': 'magic.ward',
  'magery.02': 'magic.bless', 'magery.05': 'magic.bolt', 'magery.42': 'magic.bolt', 'magery.12': 'magic.harm', 'magery.21': 'magic.rune', 'magery.57': 'magic.quake', 'magery.59': 'player.revive' };
const EFFECT_SND = { heal: 'magic.heal', armor_boon: 'magic.ward', area_armor_boon: 'magic.ward', melee_ward: 'magic.ward', spell_ward: 'magic.ward', movement: 'magic.blink', travel: 'magic.blink', control: 'magic.root', control_field: 'magic.root', poison: 'magic.poison', poison_field: 'magic.poison', stat_penalty: 'magic.hex', stat_penalty_area: 'magic.hex', dispel: 'magic.dispel', area_dispel: 'magic.dispel', field_removal: 'magic.dispel', summon: 'magic.summon',
  vision: 'magic.bless', stat_bonus: 'magic.bless', cleanse: 'magic.cleanse', area_cleanse: 'magic.cleanse', trap: 'magic.rune', lock: 'magic.rune', travel_preparation: 'magic.rune', mana_attack: 'magic.drain', mana_transfer: 'magic.drain', disguise: 'magic.veil', concealment: 'magic.veil', transformation: 'magic.veil', detection: 'magic.reveal' };
const DELIVERED = { direct: 1, delayed_hit: 1, conditional_hit: 1, poison: 1, shared_damage: 1, area_percent_hit: 1, cleanse: 1, area_cleanse: 1 };   // these sound where and when they land
const spellSnd = (sp, at) => { sndAt(SPELL_SND[sp.id] || EFFECT_SND[sp.effect] || 'magic.release', at, { key: 'spell' }); try { VFX.land(sp, at); } catch (e) { } };   // the sound, and the spell's own look where it lands (src/spellfx.js)
/* a spell that travels sounds as it leaves the hand: the ball of fire roars off, everything else keeps the soft release */
const launchSnd = sp => sp && sp.id === 'magery.18' ? 'magic.fireball.fly' : 'magic.release';
/* soundtrack by area (assets/music/v2.0.0): the town, the shore, the open road, the marsh, the ruins.
   A new area's track starts after a few seconds there, so walking along a border does not flip it back and forth. */
const ZONE_MUSIC = { quay: '01-saltmarsh-home', homes: '01-saltmarsh-home', beacon: '02-lanterns-on-the-quay', safe: '05-beyond-the-tidegate', roads: '05-beyond-the-tidegate', cross: '05-beyond-the-tidegate', pine: '05-beyond-the-tidegate',
  ford: '03-mist-on-the-causeway', silt: '03-mist-on-the-causeway', ashfen: '03-mist-on-the-causeway', camp: '03-mist-on-the-causeway', wreck: '03-mist-on-the-causeway',
  bell: '04-the-empty-watch', bell1: '04-the-empty-watch', bell2: '04-the-empty-watch', bell3: '04-the-empty-watch' };
Object.assign(ZONE_MUSIC, ANN_ZONE_MUSIC); ZONE_MUSIC.cem_quay = '04-the-empty-watch';
/* the second score ("s2-" ids): an area asks for a short playlist by place and hour; each cue plays through once,
   then another from the list (never the same one twice running) takes over with the usual crossfade. Missing cues fall back to ZONE_MUSIC. */
const SCORE_WYRM = ['s2-boss'], SCORE_DUNGEON = ['s2-dungeon', '04-the-empty-watch'];
const CITY_THEME = { abeerdoom: 's2-city-abeerdoom', mynoc: 's2-city-mynoc', mine: 's2-city-mynoc', vespar: 's2-city-vespar', skara: 's2-city-brackenwold', skaraland: 's2-city-brackenwold', moonglen: 's2-city-moonglen' };
const uniq = l => l.filter((v, i) => v && l.indexOf(v) === i);
function scoreList(z, st) {
  const base = ZONE_MUSIC[z] || null;
  if (!st) return base ? [base] : [];
  const night = st.hour >= 21 || st.hour < 5, ok = l => uniq(l).filter(i => typeof MUSIC !== 'undefined' && MUSIC[i]), city = CITY_THEME[z];
  if (st.fight && !st.inside) {   // a fight in the last few seconds: a combat cue by place
    if (st.dungeon) return ok(st.dg === 'wyrmhold' ? SCORE_WYRM.concat(['s2-fight-boss']) : st.dg === 'bell' ? ['s2-fight-2'] : ['s2-fight-boss', 's2-fight-2']);
    return ok(['s2-fight-1', 's2-fight-2']);
  }
  if (st.dungeon) return st.dg === 'bell' ? ok([base || '04-the-empty-watch']) : st.dg === 'wyrmhold' && st.depth > 1 ? ok(SCORE_WYRM) : ok(SCORE_DUNGEON);
  if (st.inside === 'inn') return ok(['s2-inn']);
  if (st.inside) return ok(night ? ['s2-town-night'] : [city || base]);   // houses keep the town's tune, softly
  if (st.town) return ok(st.water > .25 ? ['s2-sea', city, base] : night ? ['s2-town-night', city, base] : z === 'abeerdoom' ? [city, 's2-court', 's2-town-day', base] : [city, 's2-town-day', base]);
  if (st.water > .45) return ok(['s2-sea', base]);
  if (night) return ok(['s2-wilds-night', base]);
  const road = z === 'safe' || z === 'roads' || z === 'cross' || z === 'crownlands';
  return ok(road ? ['s2-travel-1', 's2-road', 's2-travel-2', base] : ['s2-wilds-day', 's2-travel-2', base, 's2-travel-1']);
}
function scorePick(list) {
  const key = list.join('|'), cur = SND.scCur;
  if (key === SND.scKey && list.includes(cur) && GT < SND.scNext) return cur;
  SND.scKey = key; if (!list.length) return null;
  let c = cur; if (!list.includes(c) || GT >= SND.scNext) { const alt = list.length > 1 ? list.filter(i => i !== cur) : list; c = alt[Math.floor(SFXA.rand() * alt.length)]; }
  SND.scCur = c; SND.scNext = GT + ((MUSIC[c] && MUSIC[c].loopEnd) || 90) + 3; return c;
}
function musicTick(z) {
  let want = null;
  if (!P.ghost) {
    if (GT >= SND.scSt) { SND.scSt = GT + 1; try { SND.scState = SFXA.ambState && SFXA.ambState(); } catch (e) { SND.scState = null; } }
    if (SND.scState) SND.scState.fight = GT - (P.lastCombat || -99) < 10;
    want = scorePick(scoreList(z, SND.scState)) || ZONE_MUSIC[z] || null;
  }
  if (want !== SND.musWant) { SND.musWant = want; SND.musAt = GT + (want && /^s2-fight/.test(want) ? .4 : SFXA.musicNow || SND.musFirst ? 3 : 0); SND.musFirst = 1; }
  if (GT >= SND.musAt) SFXA.music(SND.musWant);
}
/* what src/ambience.js needs to know about the place, polled four times a second there (also online); null while no world runs */
const AMB_WINDY = { beacon: 1, pine: 1, ridge: 1, greyspine: 1, barrows: 1, reach: 1, ford: 0 }, AMB_FOREST = { pine: 1, woods: 1, mglen: 1, vale: 1 };
SFXA.ambState = () => {
  if (typeof P === 'undefined' || !P || !P.x) return null;
  const at = viewPos(), x = Math.floor(at.x), y = Math.floor(at.y), L = levelOf(x, y), z = zoneAt(x, y), nm = ZONE_NAME[z] || '';   // upstairs: the house below, or the inn's bedrooms had surf and the sea's tune (their pocket lies in open water)
  const frac = f => { let n = 0, c = 0; for (let dy = -12; dy <= 12; dy += 4) for (let dx = -12; dx <= 12; dx += 4) { c++; if (f(tAt(x + dx, y + dy))) n++; } return n / c; };
  let forge = null; for (const s of STATIONS) if (s.k === 'forge' || s.k === 'anvil') { const dx = s.x + .5 - at.x, dy = s.y + .5 - at.y, d = Math.hypot(dx, dy); if (d < 24 && (!forge || d < forge.d)) forge = { dx, dy, d }; }
  const b = L ? null : insideBuildTile(x, y);
  return { zone: z, hour: hourOfDay(), ghost: !!P.ghost, town: /protected/.test(nm), dungeon: !!L, dg: L ? L.dg : null, depth: L ? LEVELS.filter(l => l.dg === L.dg && l.id <= L.id).length : 0,
    inside: b ? (/inn|tavern/.test((b.kind || '') + (b.role || '') + (b.svc || '')) ? 'inn' : 'house') : null, water: L ? 0 : frac(t => t === T.WA), marsh: L ? 0 : frac(t => t === T.SH || t === T.RB || t === T.MR),
    windy: !!AMB_WINDY[z], forest: !!AMB_FOREST[z], forge: L ? null : forge, combat: inCombat() };
};
/* per frame: drop cancelled scheduled sounds, clear stale ones on a zone change, schedule sparse ambience */
function sndTick() {
  SFXA.tick(); if (!P) return; worldSoundTick();
  const x = Math.floor(P.x), y = Math.floor(P.y), z = zoneAt(x, y);
  musicTick(z);
  if (GT >= (SND.fireAt || 0)) {   // every fire near you crackles for as long as you stand by it (the three nearest); a forge keeps its own sparse cue below
    SND.fireAt = GT + .25; if (!levelAt(x, y)) STATIONS.filter(s => s.k === 'fire' && Math.abs(s.x - P.x) < 12 && Math.abs(s.y - P.y) < 12).map(s => [Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y), s]).sort((a, b) => a[0] - b[0]).slice(0, 3)
      .forEach(([, s], i) => SFXA.bed('fire' + s.x + ',' + s.y, 'world.fire', { pos: { x: s.x + .5, y: s.y + .5 }, range: 11, gain: 1 / (1 + i) }));
  }
  if (z !== SND.zone) { if (SND.zone !== null) SFXA.cancelPending(); SND.zone = z; SND.ambNext = GT + 2; }
  if (GT < SND.ambNext || !AC) return; if (storeyOf(P.x, P.y)) { SND.ambNext = GT + 4; return; } /* nothing near an upper floor but the open water its pocket lies in */ const r = SFXA.rand; SND.ambNext = GT + 4 + r() * 6;
  const near = (test, rad) => { for (let k = 0; k < 28; k++) { const a = r() * 6.283, d = 3 + r() * rad, tx = Math.floor(P.x + Math.cos(a) * d), ty = Math.floor(P.y + Math.sin(a) * d); if (test(tAt(tx, ty), tx, ty)) return { x: tx + .5, y: ty + .5 }; } return null; };
  const still = SND.ambPos && Math.hypot(P.x - SND.ambPos.x, P.y - SND.ambPos.y) < 4, opts = [], lv = levelAt(x, y);
  if (lv) { const p = near(t => t === T.CF, 12); if (p) opts.push(['world.drip', p, 3]); }
  else {
    const fire = STATIONS.find(s => s.k === 'forge' && Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) < 7); if (fire) opts.push(['world.hearth', { x: fire.x + .5, y: fire.y + .5 }, 4]);
    const wa = near(t => t === T.WA, 13); if (wa) { opts.push(['world.surf', wa, 2]); if (z === 'quay' || z === 'beacon' || z === 'wreck') opts.push(['world.gull', { x: wa.x + (r() - .5) * 6, y: wa.y + (r() - .5) * 6 }, 1]); }
    if (z === 'ashfen' || z === 'silt' || z === 'ford' || z === 'camp') { const m = near(t => t === T.SH || t === T.RB || t === T.MR, 10); if (m) opts.push(['world.marsh', m, 2]); }
    if (z === 'beacon' || z === 'pine') opts.push(['world.wind', { x: P.x + (r() - .5) * 8, y: P.y + (r() - .5) * 8 }, 1]);
    if (z === 'bell' && !still) opts.push(['world.bell', { x: ZONES.bellsite.cx + .5, y: ZONES.bellsite.cy + .5 }, 1, 1]);   // landmark: not again while you stand still
  }
  if (!opts.length) return; let tot = 0; for (const o of opts) tot += o[2]; let k = r() * tot, o = opts[0]; for (const c of opts) { k -= c[2]; if (k <= 0) { o = c; break; } }
  if (SFXA.play(o[0], { pos: o[1], amb: true, key: 'amb' }) && o[3]) SND.ambPos = { x: P.x, y: P.y };
}

/* ---------- player ---------- */
/* newChar(o): the player object. A new character comes from a validated creation (SF.CREATION.validate → value): its skill
   points become tenths once (SF.CREATION.progression), every other skill starts at 0.0, every lock at Raise. A loaded character
   passes skills: {} and its saved fields are laid over this. */
function newChar(o) {
  const c = { kind: 'player', pid: 'p1', name: o.name, x: 92.5, y: 304.5, sect: 0, str: o.str, dex: o.dex, int: o.int, skills: SF.newSkills(), pack: SF.newContainer('pack', 'p1'), bank: SF.newContainer('bank', 'p1'), equip: emptyEquip(), eqMig: SF.EQ.MIGRATION, look: o.look || {}, bound: 'quay', freeLessons: 0, hotbar: [null, null, null, null], sw: SF.newSwing(), combatMig: SF.COMBAT_MIGRATION, t2aMig: SF.SK.MIGRATION };
  c.id = 'p1'; Object.assign(c, SF.CREATION.progression({ str: o.str, dex: o.dex, int: o.int, skills: o.skills || {} }, (Math.random() * 4294967296) >>> 0));
  c.hp = SF.maxHp(c); c.stam = SF.maxStam(c); c.mana = SF.maxMana(c); c.greenhand = CC.testVeteran ? SF_GREENHAND.veteran() : SF_GREENHAND.fresh(); return c;   // a new character is a Greenhand (src/greenhand.js)
}
/* the starter kit (SF.CREATION.kit / applyKit): granted once, only for a committed new character */
function starterKit(v) {
  const r = SF.CREATION.applyKit(P, SF.CREATION.kit(v)); for (const n of SF.CREATION.kit(v).notes) log(n, '#ffb070');
  if (!r.ok) console.warn('starter kit over the light load', r);
}
/* equipment and weight (src/equipment.js, SF.EQ). Weight is shown in weight units (SF.WU per authored kg); worn gear counts. */
const emptyEquip = () => { const e = {}; for (const s of SF.EQ.SLOT_IDS) e[s] = null; return e; };
const cap = () => SF.EQ.capFor(P);
const carryWt = () => SF.EQ.totalWt(P);
const encumb = () => SF.EQ.encumbrance(P);
const overweight = () => encumb().ratio > 1 + 1e-9;
const metalTorso = a => { const it = a.equip && (a.equip.chest || a.equip.robe); const d = it && SF.ITEMS[it.id]; return !!(d && d.fam && ['ringmail', 'chain', 'plate', 'dragon'].includes(d.fam)); };
const fmtWt = v => (Math.round(v * 10) / 10).toFixed(1);
/* the one carried-weight line every panel shows: everything carried and worn against the carrying limit, in weight units */
const carriedText = () => { const en = encumb(); return `${fmtWt(en.wt)} / ${fmtWt(en.cap)} weight`; };
function wear(it, amt, quiet) { if (!it || !SF.WEARABLE(it.id) || it.rhue) return; if (it.cond === undefined) { it.cond = 100; it.maxc = 100; } const before = it.cond; it.cond = Math.max(0, it.cond - amt); if (quiet) return; const lim = .2 * (it.maxc || 100); if (before >= lim && it.cond < lim) log(SF.itemName(it) + ' is badly worn (−15%). Repair it soon.', '#ffb070'); if (before > 0 && it.cond <= 0) log(SF.itemName(it) + ' has broken and gives no benefit.', '#ff6a5a'); }
const inCombat = () => GT - (P.lastCombat || -99) < 6;
function give(id, q, extra) { const r = SF.addItem(P.pack, SF.newItem(id, q, extra), cap()); if (!r.ok) { log('Your pack is full: ' + r.reason + '. ' + SF.ITEMS[id].n + ' left on the ground.', '#ffb070'); dropPile(SF.newItem(id, q, extra)); } return r.ok; }
/* Batch 02 B02-001/011: items you drop join only an unexpired heap of your own dropped items (never a merchant's cargo pile or raiders' goods),
   and joining renews the heap's lifetime to a full 600 s, so a fresh drop never vanishes with the old pile's last seconds. */
/* ground items (owner 2026-12-19, src/rules.js SF.GROUND): every drop lies by itself as the thing it is (never folded into a heap), set down
   on a small spiral round your feet, on standing ground, for SF.GROUND.life seconds (the old game's hour) */
function dropPile(it) { const n = ents.filter(e => e.kind === 'corpse' && e.pile && !e.cargo && !e.gone && e.name === 'dropped items' && Math.hypot(e.x - P.x, e.y - P.y) < 1).length, [x, y] = SF.GROUND.place(P.x, P.y, n, (x2, y2) => canStand(P, x2, y2));
  const cont = SF.newContainer('pile'); cont.items.push(it); return addEnt({ kind: 'corpse', pile: true, name: 'dropped items', x, y, cont, expires: GT + SF.GROUND.life }); }

/* ---------- movement ---------- */
/* trees, rock faces and shrubs block only at the trunk or boulder (v0.20), so a walker can thread a wood or a rock field */
const SOFT = new Float32Array(64);
function blkCorner(x, y) { const t = tAt(Math.floor(x), Math.floor(y)); return !!(BLK[t] && !SOFT[t]); }
function canStand(e, x, y) { const r = .26; if (SHIPV && SHIPV.list.length) { const sv = shipStand(e, x, y); if (sv !== null) return sv; }   /* player ships (src/ships.js): a deck is ground only for those aboard */ if (colBlocked(x, y, r)) return false; if (FIELDS.length && fieldBlocks(x, y)) return false; if (blkCorner(x - r, y - r) || blkCorner(x + r, y - r) || blkCorner(x - r, y + r) || blkCorner(x + r, y + r)) return false;   // the four corners (unrolled, no arrays per call: v0.97)
  const fx = Math.floor(x), fy = Math.floor(y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const h = SOFT[tAt(fx + dx, fy + dy)]; if (h && Math.abs(x - fx - dx - .5) < h + r && Math.abs(y - fy - dy - .5) < h + r) return false; }
  if (e.kind === 'mon' && !e.quest && protAt(x, y)) return false; return true; }
function moveBy(e, dx, dy) { let moved = 0; if (canStand(e, e.x + dx, e.y)) { e.x += dx; moved += Math.abs(dx); } if (canStand(e, e.x, e.y + dy)) { e.y += dy; moved += Math.abs(dy); } return moved; }
/* a long move in short pieces (v0.97): an actor stepped with a long dt (tier B, the creature pace) slides round a fence or wall
   instead of jumping across it; a normal 50 ms step is one piece, exactly moveBy */
function moveSplit(e, dx, dy, by = moveBy) { const l = Math.hypot(dx, dy); if (l <= .3) return by(e, dx, dy); const n = Math.ceil(l / .3); let mv = 0; for (let k = 0; k < n; k++) mv += by(e, dx / n, dy / n); return mv; }
/* whoever walks after you (a pet, an escorted traveller) takes a doorway the way you do (shared/movement.js walk; issue #732) */
function walkBy(e, dx, dy) { return SF_MOVEMENT.walk((x, y) => canStand(e, x, y), e, dx, dy); }
/* Interact found nothing: say who, or which door, is only a step or two out of reach, so a newcomer knows to walk up to them. Never somebody
   behind a wall, and the door when it is the nearer of the two: at the barracks' marked exit it named a watchwoman (QA-04, 2026-12-29) */
function nothingHere() {
  const d = nearDoor(3.6), n = ents.filter(e => !e.gone && !e.far && e.kind === 'npc' && e.name && dist(e, P) <= 6 && los(P, e) && !(d && doorDist(d) <= dist(e, P))).sort((a, b) => (b === P.sel) - (a === P.sel) || dist(a, P) - dist(b, P))[0];
  return n ? 'Step closer to ' + n.name.split(',')[0] + ' to talk.' : d ? (d.open ? 'The door stands open: walk through.' : 'Step closer to the door to open it.') : STAIRS.some(o => Math.hypot(o.x + .5 - P.x, o.y + .5 - P.y) < 4) ? 'Walk onto the stairs to take them.' : 'Nothing to interact with here.';
}
/* one step straight on, or to the side when blocked; never to and fro on the spot (SF_MOVEMENT.SIDE). Returns the ground covered, the
   sidestep's too, so a body sliding along a wall is drawn walking */
function sideStep(e, dx, dy, s, tx, ty) {
  const J = e._side || (e._side = {}), x0 = e.x, y0 = e.y, ok = SF_MOVEMENT.sideOk(J, x0, y0, tx, ty); let mv = moveSplit(e, dx, dy, e.kind === 'pet' ? walkBy : moveBy); const side = ok && mv < s * .3;
  if (!ok) { if (!SF_MOVEMENT.sideStay(J, s, x0, y0, e.x, e.y)) return mv; e.x = x0; e.y = y0; return 0; }   // held: no way on, so it stands
  if (side) mv += moveSplit(e, -dy, dx);
  if (side || J.t !== undefined) SF_MOVEMENT.sideNote(J, GT, side, x0, y0, e.x, e.y, tx, ty); return mv;
}
function los(a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / .25); for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n; if (LOSB[tAt(Math.floor(x), Math.floor(y))]) return false; if (FIELDS.length && fieldBlocksSight(x, y)) return false; for (const f of EFX) if (f.k === 'cloud' && Math.hypot(x - f.x, y - f.y) < f.r && !(Math.hypot(a.x - f.x, a.y - f.y) < f.r && Math.hypot(b.x - f.x, b.y - f.y) < f.r)) return false; }
  return !SF_COLLISION.sightCut(W, SCOL, DOORS_SHUT > 0 ? losShutAt : null, a.x, a.y, b.x, b.y, SMASK); }   // O-01: town walls and shut doors (the server's Population.los asks the same)
/* the closed doors' leaves on tile k (los), or null */
function losShutAt(k) { const ds = DOORK.get(k); if (!ds) return null; let o = null; for (const d of ds) if (!d.open) (o || (o = [])).push(d.col); return o; }
/* phones (a finger, and a short side under 500 CSS px): the slim target bar, walk-then-talk and windows kept off the stick's side */
const phoneUI = () => Math.min(innerWidth, innerHeight) <= 500 && matchMedia('(pointer: coarse)').matches;
/* Talk on a phone walks you there first. Only your own walk intent is steered, so online the server moves you as ever; the
   stick, a key or another target ends it */
const WALKTO = { t: null };
function walkToTalk(t, reach, run) {
  const s0 = navSnap(Math.floor(P.x), Math.floor(P.y)), g0 = navSnap(Math.floor(t.x), Math.floor(t.y)), pad = 30;
  const r = SIM.findPath({ sx: s0[0], sy: s0[1], gx: g0[0], gy: g0[1], passable: navPass({ doors: false }), canStep: navCanStep({ doors: false }), cost: navCost, minCost: .7, maxNodes: 8000, goalR: 1.5,
    bounds: [Math.min(P.x, t.x) - pad, Math.min(P.y, t.y) - pad, Math.max(P.x, t.x) + pad, Math.max(P.y, t.y) + pad] });
  if (r.status !== 'found') return false;
  Object.assign(WALKTO, { t, reach, run, path: r.path, i: 0, at: GT, x: P.x, y: P.y }); return true;
}
function walkToStep() {
  const w = WALKTO, t = w.t; if (!t) return null;
  if (P.sel !== t || t.gone || P.dead || P.ghost) { w.t = null; return null; }
  const d = dist(t, P); if (d <= w.reach - .3 && los(P, t)) { w.t = null; setTimeout(w.run, 0); return null; }
  if (Math.hypot(P.x - w.x, P.y - w.y) > .4) { w.x = P.x; w.y = P.y; w.at = GT; }
  else if (GT - w.at > 1.5) { w.t = null; log('Walk closer to ' + String(t.name).split(',')[0] + '.', '#ffb070'); return null; }
  while (w.i < w.path.length - 1 && Math.hypot(w.path[w.i][0] + .5 - P.x, w.path[w.i][1] + .5 - P.y) < .6) w.i++;
  const last = w.i >= w.path.length - 1, p = w.path[w.i], tx = (last ? t.x : p[0] + .5) - P.x, ty = (last ? t.y : p[1] + .5) - P.y, m = Math.hypot(tx, ty) || 1;
  return { vx: tx / m, vy: ty / m };
}
/* the target bar's Talk / Trade / Bank. On a phone: walk up first if need be, and put the bar away once the talk starts, so it
   never lies over what is said */
function phoneTact(reach, run) {
  const t = P.sel; if (!phoneUI() || !t || t.kind !== 'npc' || P.ghost) return run();
  const R = reach(t); if ((dist(t, P) > R || !los(P, t)) && walkToTalk(t, R, () => phoneTact(reach, run))) return;
  const close = dist(t, P) <= R && los(P, t);
  run(); if (close && P.sel === t && !P.armed) tgtClear('talk');
}
function moveIntent() {
  let vx = 0, vy = 0, want = 0;
  if (SCREEN) return { vx, vy, want, sprint: false };   // QA 2026-12-18 UX-10: nobody walks blind behind the full-screen world map (keys, stick, right mouse); online the world goes on
  if (JOY.on && !P.dead) { const jx = JOY.x - JOY.x0, jy = JOY.y - JOY.y0, m = Math.hypot(jx, jy); if (m > 10) { const tx = jx / HW + jy / HH, ty = jy / HH - jx / HW, tm = Math.hypot(tx, ty); vx = tx / tm; vy = ty / tm; want = Math.min(1, m / 56); JOY.sprint = !!P.sprintOn || (SETTINGS.stickSprint && m > 70); } }
  else if (typeof gpIntent === 'function' && GP.on && (GP.x || GP.y) && !P.dead && !CHAT.open) { const g = gpIntent(); if (g) { vx = g.vx; vy = g.vy; want = g.want; JOY.sprint = g.sprint; } }   // a controller's left stick (src/gamepad.js)
  else if (RMB.on && !P.dead && !CHAT.open) {   /* UO-style mouse walking (v0.82): hold the right button and walk toward the cursor; hold Shift to run */
    const ps = { x: (SX(P.x, P.y) - CAM.x) / CAM.f, y: (SY(P.x, P.y) - CAM.y) / CAM.f }, jx = RMB.x - ps.x, jy = RMB.y - ps.y, m = Math.hypot(jx, jy);
    if (m > RMB_DEAD) { const tx = jx / HW + jy / HH, ty = jy / HH - jx / HW, tm = Math.hypot(tx, ty); vx = tx / tm; vy = ty / tm; want = 1; JOY.sprint = !!KEYS.sprint || !!P.sprintOn; } }
  else if (KEYS.any) { const sx = (KEYS.r ? 1 : 0) - (KEYS.l ? 1 : 0), sy = (KEYS.d ? 1 : 0) - (KEYS.u ? 1 : 0); if (sx || sy) { const tx = sx + sy, ty = sy - sx, tm = Math.hypot(tx, ty); vx = tx / tm; vy = ty / tm; want = 1; JOY.sprint = !!KEYS.sprint || !!P.sprintOn; } }   // the eight key directions follow the tile grid, as in the classic client: W+D walks straight along a street (it walked the 45° screen diagonal, a third of a step sideways, so doorways caught the jamb; QA 2026-12-18); one key is unchanged
  if (want > 0) WALKTO.t = null;
  else { const to = walkToStep(); if (to) return { vx: to.vx, vy: to.vy, want: 1, sprint: false }; }
  return { vx, vy, want, sprint: JOY.sprint && want > 0 && !P.ghost };
}
function playerMove(dt) {
  const mi = moveIntent(), vx = mi.vx, vy = mi.vy, want = mi.want;
  let sprint = mi.sprint;
  const enc = encumb(); if (sprint && (P.stam <= 0 || !enc.run || P.prep)) sprint = false;
  if (enc.speed <= 0 && want > 0 && GT - (P.immobileMsg || -99) > 4) { P.immobileMsg = GT; log('You carry too much to move. Drop something.', '#ffb070'); }
  if (P.hidden && sprint) reveal('You sprint and are revealed.');
  const RD = P.mount && !P.ghost ? SF.SK.RIDE : null;   // UOR-5c: a rider walks at a foot run and gallops faster (shared/movement.js ctxFor, the same numbers online)
  let sp = (sprint ? SF.SPRINT * (RD ? RD.sprint : 1) : SF.WALK * (RD ? RD.walk : 1)) * (want > .25 ? 1 : .6) * MOVE_SCALE;
  sp *= (1 - SF.EQ.effective(P).spd) * enc.speed;
  if (tAt(Math.floor(P.x), Math.floor(P.y)) === T.SH) sp *= .8;
  if (P.prep && P.prep.sp.walk) sp = Math.min(sp, SF.WALK * MOVE_SCALE * P.prep.sp.walk);
  if (P.rooted > GT) sp = 0; if (P.slowUntil > GT) sp *= 1 - SF.TRAP.slow;
  if (P.opening) sp = 0;
  const dx = vx * sp * dt, dy = vy * sp * dt; const moved = (dx || dy) ? SF_MOVEMENT.walk((x, y) => canStand(P, x, y), P, dx, dy) : 0;
  P.speed = moved / Math.max(dt, 1e-6); P.sprinting = !!(sprint && moved > 0); updateFacing(P, vx * want, vy * want);   // sprinting: the 3D run clip (P.speed is per-axis, so it reads higher on diagonals)
  if (sprint && moved > 0) { P.stam = Math.max(0, P.stam - SF.SPRINT_DRAIN * (RD ? RD.drain : 1) * enc.stam * dt); P.lastDrain = GT; if (P.stam <= 0 && P.sprintOn) { P.sprintOn = false; log('Out of stamina. Sprint off.', '#ffb070'); } }
  if (moved > 0) onPlayerMoved(moved);
}
function onPlayerMoved(m) {
  stepSound(m);
  P.movedAt = GT;                                                                     // archery: the shot needs SF.ARCHERY.aim s standing still
  if (P.meditating) { P.meditating = null; log('You stop meditating.'); }
  if (P.prep && !P.prep.sp.walk && Math.hypot(P.x - P.prep.x0, P.y - P.prep.y0) > SF.PREP_DRIFT) interruptPrep('You moved and lost your spell preparation.');
  if (P.task && P.task.still && Math.hypot(P.x - P.task.x0, P.y - P.task.y0) > .5) { log(P.task.label + ' interrupted by movement.'); P.task = null; }
  if (P.hidden) { P.stepAcc = (P.stepAcc || 0) + m; while (P.stepAcc >= SF.SK.STEALTH.stepLen) { P.stepAcc -= SF.SK.STEALTH.stepLen; P.stepBudget--; if (P.stepBudget < 0) { reveal(P.stealthUsed ? 'You run out of quiet steps and are revealed.' : 'You move and are revealed. (Stealth lets a hidden thief walk.)'); break; } } }
  if (P.lootOpen && dist(P.lootOpen, P) > 3) { closePanel(); P.lootOpen = null; }
  else if (P.lootOpen && PANEL === 'loot' && (dist(P.lootOpen, P) > 2) !== lootFar) { lootFar = dist(P.lootOpen, P) > 2; renderPanel(); }   // the out-of-reach note follows you
  if (P.batch && Math.hypot(P.x - P.batch.x0, P.y - P.batch.y0) > .5) stopBatch('You moved; the batch stops.');
  if (PANEL === 'craft' && CUI && Math.hypot(P.x - CUI.x0, P.y - CUI.y0) > .5) closePanel();
}

/* ---------- damage & death ---------- */
function damagePlayer(amt, src, kind, hx) {
  if (P.ghost || amt <= 0 || (typeof gmGod === 'function' && gmGod())) return; P.lastCombat = GT; P.lastHit = GT;   // gmGod: Game Master god mode (src/gm.js)
  if (src && src !== P && (src.role === 'guard' || (src.life && src.life.prof === 'guard')) && typeof disguiseEnd === 'function') disguiseEnd('guard');   // SBX-6: the watch tears a kit's disguise off
  if (P.veil && P.veil.until > GT && kind === 'phys') { const a = Math.min(P.veil.left, amt.raw || 0); P.veil.left -= a; }
  P.hp -= amt; simEmit('ActorDamaged', { actor: aidOf(P), source: aidOf(src), amount: amt, kind: kind || 'phys', x: P.x, y: P.y }); floater(P.x, P.y, '-' + amt, '#ff6a5a'); hitSound(P, kind, src, hx, P.hp <= 0);
  if (P.prep) interruptPrep(kind === 'poison' ? 'Poison breaks your concentration.' : 'Your preparation is interrupted!');
  if (P.rooted > GT && !(P.pinHold > GT)) P.rooted = 0;                              // a Paralyzing Blow holds for its whole duration
  if (P.bandage && kind !== 'poison') slipBandage(src);                               // a blow makes the healer's fingers slip; the timer runs on
  if (P.task && P.task.kind === 'vet' && kind !== 'poison') { P.task.t1 += .25; }
  else if (P.task && P.task.kind !== 'vet') { log(P.task.label + ' interrupted.'); P.task = null; }
  if (P.meditating) { P.meditating = null; log('Your meditation is broken.'); }
  if (P.batch || PANEL === 'craft') stopBatch(P.batch ? 'Combat stops your work.' : '');
  if (P.hidden && src && dist(src, P) <= 1) reveal('You are discovered!');
  if (P.hp > 0 && kind !== 'poison') warDefend(src);
  if (P.hp > 0 && kind !== 'poison' && typeof rideHit === 'function') rideHit(amt);   // UOR-5c: a heavy blow may throw a rider (src/mounts.js)
  if (P.hp <= 0) playerDies(src);
}
function playerDies(src) {
  if (P.ghost) return;                                                                            // death resolves exactly once
  if (typeof rideDied === 'function') rideDied();   // UOR-5c: the horse waits by the body (src/mounts.js)
  simEmit('ActorKilled', { actor: aidOf(P), killer: aidOf(src), x: P.x, y: P.y }); lawPlayerDied(src);   // an unlawful killer can be reported from the ghost window
  P.hp = 0; P.ghost = true; P.ghostAt = GT; P.opening = 0; if (P.lootOpen || PANEL === 'loot') { closePanel(); P.lootOpen = null; } P.armed = false; P.war = false; P.drawn = false; P.sel = null; P.prep = null; P.held = null; P.task = null; if (P.bandage) { P.bandDone = P.bandage.id; P.bandage = null; } P.hidden = false; P.poison = null; P.meditating = null; AIM = null; P.batch = null; if (PANEL === 'craft') closePanel();
  const gh = ghActive(), protectedRoad = protAt(P.x, P.y) || gh; P.deathSafe = !!protectedRoad;   // a Greenhand keeps the belongings (src/greenhand.js)
  if (!protectedRoad) { const look = SF.GEAR.snapshot({ look: P.look, equip: Object.fromEntries(Object.entries(P.equip).filter(([, i]) => i && !i.blessed)) }), corpse = SF.deathTransaction(P, GT, { x: P.x, y: P.y });   // the look is taken before the items move; blessed clothes stay on their owner
  addEnt({ kind: 'corpse', mine: true, name: 'your body', x: P.x, y: P.y, cont: corpse, expires: corpse.expires, gear: look, t0: GT, sect: P.sect || 0 }); }
  for (const e of ents) if (e.target === P) { e.target = null; e.state = 'return'; }
  log(`You have died${diedTo(src && (src.name || 'foe'))}. ${gh ? 'Your belongings stay with you.' : protectedRoad ? 'Your belongings stay with you on this protected road.' : 'Your tradeable belongings stay on your body for 12 minutes.'}`, '#ff6a5a'); SFXA.cancelPending(); snd('player.death');
  if (gh) ghDeath();   // the ghost is carried to the nearest healer or shrine
  save(); refreshHud(); renderPanel();
}
/* the body the ghost HUD points at: a body that still carries gear beats an emptied one; nearest first, then the newest */
function ghostBody() {
  const mine = ents.filter(e => e.mine && e.kind === 'corpse' && !e.gone && e.expires > GT);
  const key = e => [e.cont && (e.cont.items.length || e.full) ? 0 : 1, dist(e, P), -(e.t0 || 0)];
  mine.sort((a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; });
  return mine[0] || null;
}
/* ' to an orc', ' to the Hollow Mother', ' to Captain Vane', ' of poison': the end of "You have died" */
function diedTo(n, other) { return !n ? '' : /^own /.test(n) ? ' to ' + (other ? 'their ' : 'your ') + n : n === 'poison' || n === 'bleeding' ? ' of ' + n : ' to ' + (/^(the|an?) /i.test(n) || /^[A-Z]/.test(n) ? n : (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n); }
/* above ground: where this place lies in the world outside a dungeon or an upper floor, and the stair that leads there (SF_COLLISION.surface) */
let SURF_ST = null, SURF_BOX = null;
function surfaceOf(x, y, to) {
  if (!SURF_ST || SURF_ST.n !== STAIRS.length) { SURF_ST = STAIRS.map(s => [s.x, s.y, s.to.x, s.to.y]); SURF_ST.n = STAIRS.length; SURF_BOX = LEVELS.map(L => [L.x0, L.y0, L.x0 + LV, L.y0 + LV]); if (typeof STOREY_SEA !== 'undefined') SURF_BOX.push([STOREY_SEA.x0, STOREY_SEA.y0, STOREY_SEA.x1, STOREY_SEA.y1]); }
  return SF_COLLISION.surface(SURF_ST, SURF_BOX, x, y, to);
}
/* howFar(x, y): how far off a place is, in words: "140 m" over the ground when you stand on the same ground (an upper floor counts as the
   house under it), else the name of where it is ("in Wyrmhold 4"). Never the metres across the sealed pockets of the map: a party
   member in a dungeon was "2143 m" off, and so was the goal seen from upstairs (2026-12-27). */
function howFar(x, y) {
  const lv = (a, b) => levelAt(Math.floor(a), Math.floor(b)), on = (a, b) => { const s = storeyOf(a, b); return s ? storeyHostPt(s, a, b) : { x: a, y: b }; };
  if (lv(x, y) === lv(P.x, P.y)) { const a = on(P.x, P.y), b = on(x, y); return Math.round(Math.hypot(a.x - b.x, a.y - b.y)) + ' m'; }
  const z = ZONE_NAME[zoneAt(Math.floor(x), Math.floor(y))]; return z ? 'in ' + z.replace(/ · (wilderness|protected)$/, '') : 'underground';
}
const awayWords = (x, y) => { const t = howFar(x, y); return / m$/.test(t) ? t + ' away' : t; };
/* nearestRes(o): the nearest shrine or healer to o, a place above ground */
let SHRINE_ISLES = null;
function nearestRes(o = surfaceOf(P.x, P.y)) {
  const spots = SHRINES.map(s => ({ x: s.x + .5, y: s.y + .5, n: s.n }));
  if (!SHRINE_ISLES || SHRINE_ISLES.length !== spots.length) SHRINE_ISLES = SF_GREENHAND.islands((x, y) => canStand(P, x, y), spots);   // never across water
  const reach = SF_GREENHAND.sameLand(spots, SHRINE_ISLES, o.x, o.y);
  let best = null, bd = 1e9; for (const s of reach) { const d = Math.hypot(s.x - o.x, s.y - o.y); if (d < bd) { bd = d; best = s; } } for (const e of ents) if (e.kind === 'npc' && e.role === 'healer' && SF_GREENHAND.sameSide(SHRINE_ISLES, o.x, o.y, e.x, e.y)) { const d = dist(e, o); if (d < bd) { bd = d; best = { x: e.x, y: e.y, n: 'healer' } } } return best; }
/* a legal place to wake up (QA B02-004): open ground a body can stand on, no creature or townsperson underfoot, off the shrine
   stone itself and, at a shrine, inside the 2.5 m reach so the ghost can still be restored again. Nearest to the wanted spot first. */
function restSpot(cx, cy, prefX, prefY, minD, maxD) {
  const free = (x, y) => canStand(P, x, y) && !occupied(x, y, P) && Math.hypot(x - cx, y - cy) >= minD && Math.hypot(x - cx, y - cy) <= maxD;
  if (free(prefX, prefY)) return { x: prefX, y: prefY };
  for (const lim of [maxD, maxD + 2]) { let best = null, bd = 1e9;
    for (let dy = -lim; dy <= lim; dy += .5) for (let dx = -lim; dx <= lim; dx += .5) { const x = cx + dx, y = cy + dy; if (Math.hypot(dx, dy) > lim) continue;
      if (canStand(P, x, y) && !occupied(x, y, P) && Math.hypot(dx, dy) >= minD) { const d = Math.hypot(x - prefX, y - prefY); if (d < bd) { bd = d; best = { x, y }; } } }
    if (best) return best; }
  return { x: prefX, y: prefY };   // nowhere better: the old spot (never a failed wake-up)
}
function resurrect(where) {
  if (!P.ghost) return;
  if (where) { const sp = restSpot(where.x, where.y, where.x, where.y + 1.2, 1, 2.4); P.x = sp.x; P.y = sp.y; }
  else if (!canStand(P, P.x, P.y) || occupied(P.x, P.y, P)) { const sp = restSpot(P.x, P.y, P.x, P.y, 0, 2.5); P.x = sp.x; P.y = sp.y; }
  const body = ghostBody(), safe = !!P.deathSafe; P.deathSafe = false;
  P.ghost = false; P.report = null; P.sparedUntil = GT + GH.SPARE_S; lawRestoredLoss();   // a murderer with five short-term counts pays the classic penalty (shared/law.js statLoss)
  P.hp = Math.ceil(SF.maxHp(P) * GH.restored(P.greenhand)); P.stam = Math.ceil(SF.maxStam(P) * .2); P.mana = Math.ceil(SF.maxMana(P) * .2);
  const tail = safe ? ' You kept your belongings: nothing was left on a body.' : body && body.cont.items.length ? ` Your body still holds your belongings, ${awayWords(body.x, body.y)}.` : body ? ' Your body is already empty.' : ' Your body has crumbled away; whatever it held is gone.';
  FX.push({ k: 'ring', x: P.x, y: P.y, c: '#fff2b0', t0: GT, dur: .8 }); log(GH.LINES.spared, '#7ee08a'); log(`You are restored to life at ${Math.round(100 * GH.restored(P.greenhand))}% health.` + tail, '#ffe08a'); snd('player.revive'); save(); refreshHud();
}

/* ---------- physical combat: one resolver for every swing and shot (UO Second Age rules, issue #3) ----------
   Touch, keyboard, auto-attack, the ally, pets, summons and creatures all go through swingAt / strikeOne → applyBlow.
   The rules (hit chance, dice, damage stages, swing timer, archery) live in src/rules.js; this block adapts them to actors. */
const isAlly = e => !!e && e.kind === 'ally';
const isPlayerLike = e => e === P || isAlly(e);
const fighterAlive = e => !!e && (e === P ? !P.ghost : isAlly(e) ? !e.ghost && !e.gone : e.kind === 'npc' ? npcUp(e) : alive(e));   // townsfolk fight only with a profile (phase 5) and not while knocked down
const skOf = (a, k) => a === P ? sv(k) : a.skills && a.skills[k] ? a.skills[k].v / 10 : 0;
let SHOTID = 0;
/* creature numbers the T2A rules need: natural armor rating, strength and dexterity (tuning, see docs/combat/STATUS.md) */
function monT2A(d) { if (!d._t2a) d._t2a = { ar: d.ar !== undefined ? d.ar : Math.round((d.armor || 0) * .4), str: d.str || cl(d.hp, 10, 100), dex: d.dex || cl(Math.round((d.speed || 3) * 20), 10, 100) }; return d._t2a; }
function weaponOfActor(a) {
  const it = a.equip && a.equip.weapon; if (!it) return SF.WEAPONS.unarmed;
  if (it.cond !== undefined && it.cond <= 0) return SF.WEAPONS.unarmed;                // a broken weapon fights as fists
  return SF.weaponOf(it) || SF.WEAPONS.unarmed;
}
const wDef = () => weaponOfActor(P);
const weaponLabel = a => { const w = weaponOfActor(a), it = a.equip && a.equip.weapon; return w === SF.WEAPONS.unarmed ? (it ? SF.itemName(it) + ' (broken)' : 'Fists') : SF.itemName(it); };
/* everything a blow needs from one side, read fresh for every swing */
function fighter(a) {
  if (isPlayerLike(a) || npcCombatant(a)) {   // townsfolk fight like Wren: weapon, skills and worn armor (src/npcfight.js)
    const w = weaponOfActor(a), it = w === SF.WEAPONS.unarmed ? null : a.equip.weapon, sh = a.equip.shield;
    // armor is resolved per blow on the struck body region (applyBlow → regionHit); armorAR here is the expected summary for display
    return { a, player: true, w, it, atk: skOf(a, w.skill) + SF.SK.magicAcc(it) + ((w.inn && w.inn.atk) || 0), def: skOf(a, w.skill) + ((w.inn && w.inn.def) || 0), tactics: skOf(a, 'tactics'), anatomy: skOf(a, 'anatomy'), str: a.str,
      armorAR: Math.round(SF.EQ.effective(a).ar) + magicArmor(a), armorItem: null, regions: true,
      shieldAR: sh && SF.ITEMS[sh.id].slot === 'shield' ? Math.round(SF.EQ.shieldAR(sh)) : 0, shieldItem: sh, parry: skOf(a, 'parrying'), braced: false,
      diff: Math.max(10, Math.round(skOf(a, w.skill))) };
  }
  if (a.summon) { const s = a.summon; return { a, player: false, w: { id: 'summon', reach: (s.melee && s.melee[3]) || 1.3 }, atk: ACC, def: 30, range: s.melee ? [s.melee[0], s.melee[1]] : [1, 2], scale: 1, armorAR: 0, shieldAR: 0, diff: 40 }; }
  const d0 = MON[a.type] || { def: 30, atk: 50, armor: 10, dmg: [4, 7], reach: 1.1, diff: 30, hp: 30 }, d = a.kind === 'pet' ? SKD.petGrown(SKD.petBase(d0, a.q), a.gr) : d0, x = monT2A(d);   // its grade's starting numbers (SK.PET_QUALITY), then   // a pet's own training (SK.PET_GROW)
  return { a, player: false, w: { id: 'natural', reach: d.reach }, cw: MON_WPN[a.type] ? SF.WEAPONS[MON_WPN[a.type]] : null, atk: (d.atk || 40) + (a.kind === 'mon' ? monAcc(a) : 0), def: d.def || 30, range: d.dmg, scale: 1,
    armorAR: Math.round(x.ar) + magicArmor(a), shieldAR: 0, diff: d.diff || 30, ...(a.discord && a.discord.until > GT ? discordFighter(d, x, a) : {}) };
}
/* SBX-15: Discordance on a creature (discordUse): its attack, defence, armour and blows fall by its share while it lasts */
function discordFighter(d, x, a) { const g = SKD.discordStats(d, a.discord.pct, x.ar); return { atk: g.atk + (a.kind === 'mon' ? monAcc(a) : 0), def: g.def, range: g.dmg, armorAR: g.ar + magicArmor(a) }; }
const armorVal = () => fighter(P).armorAR;
const defRating = () => sv(wDef().skill);
function stamOf(a) { return a === P || isAlly(a) ? a.stam : a.stam !== undefined ? a.stam : monT2A(MON[a.type] || {}).dex; }
function drainStam(a, n) { if (a === P || isAlly(a)) a.stam = Math.max(0, a.stam - n); else if (a.type) { const x = monT2A(MON[a.type]); a.stam = Math.max(0, (a.stam !== undefined ? a.stam : x.dex) - n); } }
/* legality is checked before anything is spent: a bad target, range or sight never costs a swing or an arrow */
function legalAttack(a, t, w) {
  if (!fighterAlive(a)) return 'You cannot fight now.'; if (!fighterAlive(t) || t === a) return 'No valid target.';
  if (t.hidden && t !== P) return 'You cannot see it.';
  if (a === P) { const no = ghHarmRefusal(t); if (no) return no; }   // a Greenhand harms no innocent (src/greenhand.js)
  if (dist(a, t) > w.reach + .05) return 'Out of reach.'; if (!los(a, t)) return 'No line of sight.';
  return null;
}
function provoke(t, a) { if (t.kind !== 'mon' || !alive(t)) return; t.lastHitBy = a; if (!t.target) { t.target = a; if (t.state === 'idle') t.state = 'chase'; } t.hidden = false; }
function missFx(t, a) { try { FEEL.miss(a, t); } catch (e) { }   /* the over-reach and the sway aside (src/fightfeel.js) */ floater(t.x, t.y, t === P ? 'dodge' : 'miss', '#c8c8c8'); if (t && t.kind === 'mon' && a && a !== t) monProvoked(t, a); }
/* v0.43.1: any attack on a creature, hit or miss, is aggression. A creature heading home turns and fights from where it stands
   (its pursuit is measured from here, not from its old chase start), and it does not heal while someone is attacking it. */
function monProvoked(m, src) {
  if (!alive(m)) return; m.aggroT = GT; m.retStuck = 0; m.retProg = null;
  if (m.state !== 'return' || !src || !src.kind && src !== P) return;
  m.anchor = { x: m.x, y: m.y }; m.nav = null; if (!m.target) { m.target = src; m.chaseKind = 'attack'; m.provoked = 0; } m.state = 'chase';
}
/* calm enough to heal on the way home: nobody has attacked it for 10 s and no enemy player stands close by */
function monCalm(m) { return GT - (m.aggroT ?? -99) > 10 && GT - (m.hitT ?? -99) > 10 && !(!P.ghost && !P.dead && dist(m, P) < 12 && ecoEnemy(m, P)); }   // a whiff: the swing sound alone
/* sound for a swing or a release, at the attacker; misses get this alone, impacts come from hitSound */
function swingSound(a, w) {
  const ev = w.ammo ? (w.ammo === 'bolt' ? 'crossbow.release' : 'bow.release') : 'swing.' + (w.fam || 'Unarmed').toLowerCase();
  if (!SFXA.has(ev)) return; if (a === P) snd(ev, { key: 'P' }); else sndAt(ev, a, { key: 'sw' + a.id });
}
/* a blow that does no harm still makes a sound: a shield parry or armor that takes it all */
function noHarmSound(t, parried) { const ev = parried ? 'block.shield' : 'hit.armor'; if (t === P) snd(ev, { gain: .5, key: 'impP' }); else sndAt(ev, t, { gain: .5, key: 'imp' + t.id }); }
const wardSound = t => { if (sndOnce('veil' + (t.id || 'P'), .6)) { if (t === P) snd('magic.ward', { gain: .6 }); else sndAt('magic.ward', t, { gain: .6 }); } };
/* the shared damage entry: a swing, a shot, a spell or a creature's blow reaches any actor (player, hireling, creature, pet) through here */
function damageActor(t, amt, kind, src, hx) { if (t === P) return damagePlayer(amt, src === P ? null : src, kind, hx); if (isAlly(t)) return damageAlly(t, amt, src, kind, hx); if (t && t.kind === 'npc') return damageNpc(t, amt, kind, src, hx); return damageMon(t, amt, kind, src, hx); }
/* ---------- Weapon System V1.1: automatic procs (src/procs.js SF.PROC) ----------
   No weapon ability is ever pressed. The weapon in hand names its proc; a successful primary hit (or a successful parry, for Riposte)
   rolls it on the proc stream below, which only this resolver draws from. Cooldowns live on the attacker (procCdOf), keyed by proc,
   so swapping weapons, changing targets or reloading never resets them; a weapon change locks procs for SF.PROC.SWAP_LOCK s. */
let PR = SF.PROC.rng((Date.now() ^ 0x5bd1e995) >>> 0);
const procSeed = s => { PR = SF.PROC.rng(s >>> 0); };                                  // tests and simulations reseed the stream
const procCdOf = a => a.procCd || (a.procCd = SF.PROC.newCd());
const humanish = e => !!e && (e === P || isAlly(e) || e.kind === 'npc');
const pvpOf = (a, t) => humanish(a) && humanish(t);
const isBossT = t => !!(t && t.kind === 'mon' && MON[t.type] && MON[t.type].boss);
const manaOfT = t => t === P ? P.mana : (isAlly(t) || t.kind === 'npc') && t.mana > 0 ? t.mana : 0;
function dexOf(a) { return a.kind === 'mon' || a.kind === 'pet' ? monT2A(MON[a.type] || {}).dex : (a.dex || 0) + (a.eqDex || 0); }
function maxStamOf(a) { return a.kind === 'mon' || a.kind === 'pet' ? monT2A(MON[a.type] || {}).dex : SF.maxStam(a); }
function swingDelayOf(a, w) { return SF.swingDelay(stamOf(a), w || weaponOfActor(a), dexOf(a), maxStamOf(a)); }
/* the armour class of the struck piece, for the damage-type table (SF.ARMOR_TYPE_MUL) */
function armorClassOf(it) {
  if (!it) return 'none'; const d = SF.ITEMS[it.id] || {}, fam = d.fam && SF.EQ.FAMILIES && SF.EQ.FAMILIES[d.fam], k = (fam && (fam.cls || fam.id)) || d.fam || d.armor || it.id;
  for (const key in SF.ARMOR_CLASS_OF) if (String(k).toLowerCase().indexOf(key) >= 0 || String(it.id).indexOf(key) >= 0) return SF.ARMOR_CLASS_OF[key];
  return 'cloth';
}
/* small overhead word, a journal line when you are involved, a subtle sound */
function procFeedback(a, t, def, extra) {
  try { VFX.proc(def.id, a, t); } catch (e) { }
  floater(t.x, t.y - .3, def.n, a === P ? '#ffe08a' : t === P ? '#ffb07a' : '#e0d0b0');
  if (a === P) log(`${def.n}${extra ? ' — ' + extra : ''}.`, '#ffe08a', 'combat'); else if (t === P) log(`${procWho(a)}: ${def.n}${extra ? ' — ' + extra : ''}.`, '#ffb07a', 'combat');
  if (def.snd && SFXA.has(def.snd)) { if (t === P || a === P) snd(def.snd, { gain: .35, key: 'proc' }); else sndAt(def.snd, t, { gain: .3, key: 'proc' + t.id }); }
}
/* a creature's name in a sentence: 'the orc', but 'the Bellkeeper' and 'Grudmaw the Red' as they stand (never 'the the Bellkeeper') */
const theN = n => /^(the |[A-Z])/.test(n) ? n : 'the ' + n, TheN = n => { const s = theN(n); return s[0].toUpperCase() + s.slice(1); };
const procWho = a => a === P ? 'You' : isAlly(a) ? a.name : a.kind === 'mon' ? TheN((MON[a.type] && MON[a.type].n) || 'creature') : String(a.name || 'Someone').split(',')[0];
/* secondary damage (Double Strike, Cleave, the wide arc, Riposte, bleeding): the target's own armour and halving, once; never a proc,
   never poison, never a skill gain, never weapon wear */
function secondaryBlow(a, t, value, kind, w) {
  if (!fighterAlive(t) || !(value > 0)) return 0; const D = fighter(t);
  if (D.regions) { const rg = SF.EQ.regionArmor(t, SF.EQ.pickRegion(R)); D.armorAR = rg.ar + magicArmor(t); }
  const m = SF.mitigate(value, { armorAR: D.armorAR, arMul: SF.PROC.armorMul(t, GT), player: D.player }, R);
  if (m.final > 0) damageActor(t, m.final, kind || 'phys', a, { quiet: true, w }); return m.final;   // w: the weapon whose proc or arc dealt it (kill credit, B03-007)
}
/* foes a cleave or a wide arc may also strike: creatures already fighting the attacker, near it and near the first target (never
   bystanders, townsfolk or pets, so a swing cannot start a crime or a fight by itself) */
function cleaveFoes(a, t, reach, n) {
  const out = []; for (const e of ents) { if (out.length >= n) break; if (e === t || e.kind !== 'mon' || !alive(e) || e.hidden) continue;
    if (!(e.target === a || e.lastHitBy === a)) continue; if (dist(a, e) > reach + .5 || Math.hypot(e.x - t.x, e.y - t.y) > 2) continue; if (!los(a, e)) continue; out.push(e); }
  return out;
}
/* crowd control and timed statuses from a fired proc */
function procCC(a, t, e, def, pvp) {
  const got = SF.PROC.ccApply(t.ccr || (t.ccr = {}), e.cc, e.dur, GT, isBossT(t));
  if (!(got > 0)) { floater(t.x, t.y - .3, isBossT(t) ? 'immune' : 'resisted', '#c8c8c8'); return 0; }
  if (e.cc === 'root') { t.rooted = Math.max(t.rooted || 0, GT + got); t.pinHold = GT + got; if (t.kind === 'mon') t.speed = 0; }
  else if (e.cc === 'slow') t.slowUntil = Math.max(t.slowUntil || 0, GT + got);
  else if (e.cc === 'stagger') { if (t.sw) SF.swingDelayBy(t.sw, GT, stamOf(t), weaponOfActor(t), dexOf(t), maxStamOf(t), got); else if (t.kind === 'mon' && (t.state === 'rec' || t.state === 'windup' || t.state === 'tele')) t.st = (t.st || GT) + got; }
  return got;
}
function applyProcEffects(A, t, p, m, v, pvp) {
  const a = A.a, w = A.w; let extra = '';
  for (const e of SF.PROC.post(p, w, pvp, { final: m.final, raw: v })) {
    if (e.k === 'extra') { if (m.final > 0 && fighterAlive(t)) { damageActor(t, e.amount, 'phys', a, { quiet: true, w }); extra = e.amount + ' more'; } }   // resolved damage: no second mitigation
    else if (e.k === 'bleed') { if (e.total >= 1) SF.PROC.addBleed(t, a, e.total, e.dur, GT); }
    else if (e.k === 'stam') { const got = SF.PROC.drain(t, e.frac, maxStamOf(t), GT); drainStam(t, Math.round(got)); }
    else if (e.k === 'status') { SF.PROC.setStatus(t, e.s, e.mag, e.dur, GT); if (e.s === 'conc') { t.manaMul = 1 - e.mag; if (t === P) P.mana = Math.min(P.mana, SF.maxMana(P)); else if (t.mana !== undefined) t.mana = Math.min(t.mana, SF.maxMana(t)); } }
    else if (e.k === 'cc') procCC(a, t, e, p.def, pvp);
    else if (e.k === 'cleave') { for (const f of cleaveFoes(a, t, w.reach, e.n)) { secondaryBlow(a, f, e.raw, 'phys', w); provoke(f, a); } }
  }
  procFeedback(a, t, p.def, extra);
}
/* every frame: bleed ticks (secondary damage) and expired statuses (Concussion ends without refilling mana) */
/* actors that carry weapon-proc effects (v0.97): procTick visits these, not every entity in the world on every step. The same order
   as the old scan of [P, ...ents]: the player first, then the entities in list order (the player again among them). */
const PROC_ACTORS = new Set();
{ const fx = SF.PROC.fx; SF.PROC.fx = t => { if (t) PROC_ACTORS.add(t); return fx(t); }; }
function procActors() {   // the actors with a bleed running or a mana multiplier to clear: the only ones the old scan acted on
  const out = []; for (const t of PROC_ACTORS) { if (t === P) continue; if (t.gone || !t.wfx || !((t.wfx.bleed && t.wfx.bleed.length) || t.manaMul)) { PROC_ACTORS.delete(t); continue; } out.push(t); }
  if (out.length > 1) { const ix = new Map(out.map(t => [t, ents.indexOf(t)])); out.sort((a, b) => ix.get(a) - ix.get(b)); }
  if (P && P.wfx) { out.unshift(P); const i = ents.indexOf(P); if (i >= 0) { let k = 1; while (k < out.length && ents.indexOf(out[k]) < i) k++; out.splice(k, 0, P); } }
  return out; }
function procTick() {
  for (const t of procActors()) {
    if (!t || !t.wfx) continue;
    if (t.wfx.bleed && t.wfx.bleed.length) for (const b of SF.PROC.bleedDue(t, GT)) if (fighterAlive(t)) damageActor(t, b.amount, 'bleed', b.src && !b.src.gone ? b.src : null);
    if (t.manaMul && !SF.PROC.active(t, 'conc', GT)) delete t.manaMul;
  }
}
/* one landed blow. A = attacker view (taken at the swing or the release), t = recipient. Returns the stage record.
   opt.ranged, opt.area as before. Only a primary blow rolls the weapon's proc (secondary damage goes through secondaryBlow). */
function applyBlow(A, t, opt) {
  opt = opt || {}; if (!fighterAlive(t)) return null; const a = A.a, D = fighter(t), pvp = pvpOf(a, t), w = A.w || {};
  /* B03-010: a blow resolved for an attacker already dead (a creature's bolt still in the air) deals its damage and nothing else:
     no proc, no venom charge, no creature poison, no skill gain, no weapon wear, no wide arc. The dead take no actions. */
  const live = fighterAlive(a);
  // the proc roll: a player-like fighter's weapon, or a creature that fights with one (MON_WPN). Skill = its weapon skill (creatures: attack rating)
  let p = null; const pw = A.player ? w : A.cw;
  if (live && pw && pw.proc) p = SF.PROC.roll({ w: pw, event: 'hit', interval: A.interval || (A.player ? swingDelayOf(a, pw) : 2.5), skill: A.player ? skOf(a, pw.skill) : Math.min(100, A.atk), now: GT, cd: procCdOf(a), target: { boss: isBossT(t), mana: manaOfT(t) > 0 } }, PR);
  const pre = SF.PROC.pre(p, pw || w, pvp);
  const raw = SF.rawDamage(A.player ? { range: w.dmg, precision: pre.precision, reliable: w.inn && w.inn.reliable, gear: SF.gearPct(A.it), quality: A.it && A.it.quality, cond: A.it && A.it.cond, maxc: A.it && A.it.maxc, tactics: A.tactics, anatomy: A.anatomy, str: A.str } : { range: A.range, scale: A.scale, precision: pre.precision }, R);
  let v = raw.value;
  if (A.player && A.it && A.it.magic && A.it.magic.s && t.kind === 'mon') v *= SF.MAGIC_LOOT.slayMul(A.it, ecoP(t.type).f, isBossT(t));   // UOR-7: a slayer weapon against its family
  if (!A.player && a.kind === 'mon') { v = monRaw(a, v); if (a.hexUntil > GT) v *= .88; }   // strength hex/boon and Dampening Hex on the striker
  if (t === P && !opt.ranged && a !== P) { v = meleeWard(a, v); if (v <= 0) { wardSound(t); return { raw, final: 0, warded: true }; } }   // Rebounding Armor
  if (t === P && P.veil && P.veil.until > GT && P.veil.left > 0) { const s = Math.min(P.veil.left, v); P.veil.left -= s; v -= s; if (s) floater(P.x, P.y, 'veil ' + Math.round(s), '#c8b890'); if (v <= 0) { wardSound(t); return { raw, final: 0, warded: true }; } }
  if (D.regions) { const rg = SF.EQ.regionArmor(t, SF.EQ.pickRegion(R)); D.armorAR = rg.ar + magicArmor(t); D.armorItem = rg.item; D.region = rg.region; }   // one body region per blow; unprotected regions take it bare
  // V1.1 damage types against the struck armour, innate damage numbers, Crushing Blow; all modifiers together stay in SF.TYPE_MUL_CAP
  const cls = D.regions ? armorClassOf(D.armorItem) : 'none';
  if (A.player && w.types) { const hpF = t === P ? P.hp / SF.maxHp(P) : t.hp / Math.max(1, t.max || (MON[t.type] && MON[t.type].hp) || t.hp);
    const op = SF.PROC.openingHit(a, t, GT);   // per attacker and per defender (v0.68.1)
    v *= Math.min(SF.TYPE_MUL_CAP[1], Math.max(SF.TYPE_MUL_CAP[0], SF.typeMul(w, cls) * SF.PROC.innateMul(w, { cls, hpFrac: hpF, opening: op, beast: isAnimal(t), mounted: a === P && !!P.mount }))); }   // mounted: UOR-5c, the lance's charge
  v *= pre.dmgMul;
  const tw = D.player ? D.w : null, ti = (tw && tw.inn) || {};
  const m = SF.mitigate(v, { parry: D.parry, braced: false, shieldAR: D.shieldAR, wParry: D.shieldAR > 0 ? 0 : ti.wParry || 0, parryBonus: (D.shieldAR > 0 ? ti.parryShield || 0 : 0) - ((w.inn && w.inn.shieldPress) || 0),
    shieldMul: SF.PROC.shieldMul(t, GT), armorAR: D.armorAR, arMul: SF.PROC.arMul(A.player ? w : {}, { cls, procPen: pre.arPen, dent: SF.PROC.armorMul(t, GT) }), gap: A.player ? SF.weaponGap(w) : 0, player: D.player, mace: !!w.mace }, R); m.region = D.region; m.proc = p && p.id;
  // side effects, each once: parry check and shield wear, armor wear (mace: half what it absorbed), weapon wear, stamina drain, gains
  if (D.shieldAR > 0 || m.parryChance !== undefined) { if (t === P) skillUse('parrying', m.parryChance, m.parried); else if (t.adv) advLearn(t, 'parrying', m.parryChance, m.parried); if (m.parried) { if (D.shieldAR > 0) wear(D.shieldItem, .3, t !== P); floater(t.x, t.y, 'parry', '#cfe8ff'); if (t.wfx && t.wfx.shield) t.wfx.shield.until = 0; } }
  const aw = (w.inn && w.inn.armorWear) || 1;
  if (D.armorItem) { if (w.mace) { if (m.armorWear > 0) wear(D.armorItem, m.armorWear * aw, t !== P); } else wear(D.armorItem, .2 * aw, t !== P); }   // quiet: only your own gear reports wear in the log
  if (w.mace) drainStam(t, Math.round(rnd(SF.MACE_STAM[0], SF.MACE_STAM[1]) * ((w.inn && w.inn.drainMul) || 1)));
  if (live && a.adv) { advCheck(a, 'tactics'); advCheck(a, 'anatomy'); if (A.it && w.hp) wear(A.it, 25 / w.hp, true); }
  if (live && a === P) { skillCheck('tactics', 0, 100); skillCheck('anatomy', 0, 100); if (A.it && w.hp) wear(A.it, 25 / w.hp); }
  m.raw = raw;
  /* Riposte (SF-QA-031, the contract SF.PROC.duel follows since v0.68.1): the defender's weapon answers a successful parry (its own
     proc, its own cooldown) AFTER the blow it parried has resolved, and only from a defender still standing, at an attacker still
     standing and in its reach. A blow that kills the defender arms no riposte, so one exchange never kills both sides. */
  const riposte = () => {
    if (!(m.parried && tw && tw.proc === 'riposte' && fighterAlive(t) && fighterAlive(a) && dist(a, t) <= tw.reach + .05)) return;
    const rp = SF.PROC.roll({ w: tw, event: 'parry', parrySkill: D.parry, parryChance: m.parryChance, now: GT, cd: procCdOf(t) }, PR);
    if (rp) { const rr = SF.rawDamage({ range: tw.dmg, tactics: D.tactics, anatomy: D.anatomy, str: D.str, gear: D.it ? SF.MAT_DMG[SF.matOf(D.it)] || 0 : 0 }, R); const n = secondaryBlow(t, a, rr.value * (ti.riposteMul || rp.def.mag), 'phys', tw); procFeedback(t, a, rp.def, n ? n + ' damage' : ''); }
  };
  if (m.final <= 0) { floater(t.x, t.y, m.parried ? 'parried' : 'absorbed', '#c8c8c8'); noHarmSound(t, m.parried); if (p && p.def.event === 'hit' && !p.def.pre) applyProcEffects(A, t, p, m, v, pvp); else if (p) procFeedback(a, t, p.def, ''); riposte(); return m; }
  const hx = { w, area: !!opt.area, blocked: !!m.parried, ranged: !!opt.ranged };   // hx.w: the weapon that dealt this blow, whatever is in hand when it lands (B03-007)
  damageActor(t, m.final, 'phys', a, hx);
  // a loaded blade poisons through the wound only (SF.PROC.venomHit, shared with the simulator): a blow parried or absorbed to 0 spends no charge
  if (live && a === P) { const it = A.it, vt = SF.PROC.venomHit(it && it.venom, w, m.final); if (vt) { if (fighterAlive(t)) applyPoison(t, vt, P); if (!it.venom.charges) { delete it.venom; log('The venom on your weapon is spent.'); } } }
  if (live && !A.player && a.kind === 'mon') { const d = MON[a.type]; if (d && d.poison && R() < d.poison[1] && !(t === P && P.poisonImmune > GT)) applyPoison(t, d.poison[0], a); }
  // a creature whose blows open wounds (bleed: [total, chance, seconds], Wyrmhold's flayers): secondary damage over time, as a weapon's bleed
  if (live && !A.player && a.kind === 'mon') { const d = MON[a.type]; if (d && d.bleed && fighterAlive(t) && R() < d.bleed[1]) SF.PROC.addBleed(t, a, d.bleed[0], d.bleed[2] || 6, GT); }
  if (p) { if (p.def.pre) procFeedback(a, t, p.def, ''); else if (fighterAlive(t) || p.id === 'cleave') applyProcEffects(A, t, p, m, v, pvp); }
  // the wide arc (crescent blade, scythe): one more foe takes a share of every hit, as secondary damage
  if (live && A.player && w.inn && w.inn.arc && !opt.ranged) { const f = cleaveFoes(a, t, w.reach, 1)[0]; if (f) secondaryBlow(a, f, v * w.inn.arc, 'phys', w); }
  riposte();
  return m;
}
/* a ready, legal swing (or bow release) by the player or the ally. Returns false when nothing was spent. */
function swingAt(a, t) {
  const w = weaponOfActor(a); if (!a.sw || !a.sw.ready) return false;
  if (legalAttack(a, t, w)) return false;
  if (w.ammo) {
    if (GT - (a.movedAt || -99) < ((w.inn && w.inn.aim) || SF.ARCHERY.aim)) return false;   // stop to aim: the timer ran while moving, the shot waits
    const pack = a.pack; if (!SF.count(pack, w.ammo)) { if (a === P && (!P.ammoWarn || GT > P.ammoWarn)) { P.ammoWarn = GT + 3; log('You have no ' + w.ammo + 's.', '#ffb070'); } return false; }
    SF.removeQty(pack, w.ammo, 1);                                                     // exactly one projectile per release, hit or miss
  }
  if (lawHuman(t)) lawAggress(a, t);                                                   // every swing at a person is an aggression record (src/law.js)
  if (t.adv) advProvoked(t, a);                                                         // an adventurer answers the swing, hit or miss (src/adventurers.js)
  if (a === P && P.hidden) reveal('You attack and are revealed.');
  if (a === P && !P.drawn && !w.ammo && w.fam !== 'Unarmed') snd('weapon.draw', { key: 'Pdraw', gain: .7 });
  const interval = swingDelayOf(a, w);                                                 // the delay this swing schedules: the proc normalization uses it
  SF.swingSpend(a.sw, GT); a.lastCombat = GT; if (a === P) { P.lastCombat = GT; P.drawn = true; P.drawing = 0; }
  if (w.stam) drainStam(a, w.stam);                                                   // V1.1 stamina per swing (SF.WEAPONS[id].stam)
  faceToward(a, t.x, t.y); const A = fighter(a), D = fighter(t); A.interval = interval;
  const pb = w.long && dist(a, t) < SF.POINT_BLANK.melee || w.ammo && dist(a, t) < SF.POINT_BLANK.ranged ? SF.POINT_BLANK.mul : 1;   // long weapons and bows at point blank
  const mv = w.inn && w.inn.moveHit && (GT - (t.movedAt ?? -99) < 1 || (t.speed || 0) > .5) ? w.inn.moveHit : 0;   // the scimitar cuts on the move
  const chance = Math.min(1, SF.hitChance(A.atk, D.def) * pb + mv), hit = R() < chance;
  if (a === P) skillUse(w.skill, chance, hit);                                            // the hit chance is the challenge: a sure hit teaches nothing
  else if (a.adv) advLearn(a, w.skill, chance, hit);                                     // NPC adventurers learn by the same rule (src/adventurers.js)
  if (!hit && w.inn && w.inn.missRecover) a.sw.t -= interval * w.inn.missRecover;        // the katana recovers faster from a miss
  if (a === P) { playOnce((w.fam || 'Unarmed') + '_Attack', 0); P.lunge = .001; } else a.lunge = .001;
  provoke(t, a); swingSound(a, w);
  if (w.ammo) { const s = { id: ++SHOTID, a, t, w, A, hit, x0: a.x - (a.swayX || 0), y0: a.y - (a.swayY || 0), at: GT + SF.ARCHERY.flight }; a.shots = (a.shots || 0) + 1;
    const bolt = w.ammo === 'bolt', o = VFX.shot(a, t.x, t.y, bolt) || a;   // the archer's release pose and where the arrow leaves the bow (src/spellfx.js)
    EFX.push(VFX.track({ k: 'proj', x: o.x, y: o.y, tx: t.x, ty: t.y, t0: GT, t1: s.at, col: '#e8dcc0', arrow: bolt ? 'bolt' : 'arrow', z0: 52, tz: VFX.ctrZ(t), hit, at: s.at, fn: () => arrowLands(s) })); return true; }
  FX.push({ k: 'slash', x: t.x, y: t.y, t0: GT, dur: .2 }); VFX.swing(a, t, w.fam);
  if (hit) applyBlow(A, t); else missFx(t, a);
  return true;
}
/* the arrow lands one second after release: the archer must still be alive and must not have moved, the target must still be alive,
   in range and in sight. B03-010: an archer who dies while the arrow is in the air loses it (no damage, wear, gain or kill credit to a ghost). */
function arrowLands(s) {
  const a = s.a, t = s.t; a.shots = Math.max(0, (a.shots || 1) - 1);
  if (!fighterAlive(a)) return;
  if (!fighterAlive(t)) { if (a === P) log('Your target fell before the shot landed.', '#a8a8a8'); return; }
  if (Math.hypot(a.x - (a.swayX || 0) - s.x0, a.y - (a.swayY || 0) - s.y0) > SF.ARCHERY.drift) { floater(t.x, t.y, 'wide', '#c8c8c8'); if (a === P) log('You moved while the shot was in the air; it goes wide.', '#a8a8a8'); return; }
  if (dist(a, t) > s.w.reach + .5 || !los(a, t)) { floater(t.x, t.y, 'blocked', '#c8c8c8'); if (a === P) log('Your shot is blocked.', '#a8a8a8'); return; }
  sndAt('projectile.land', t, { key: 'arrow' + t.id, gain: s.hit ? .7 : 1 });   // into the target, or into the ground beside it
  if (!s.hit) return missFx(t, a);
  applyBlow(s.A, t, { ranged: true });
}

/* ---------- player attack (armed basic attack: never moves, never acquires) ---------- */
/* aim assist on an explicit press: nearest living creature that is on screen and in line of sight */
function nearestVisibleEnemy(maxD) {
  let best = null, bd = maxD || 15;
  for (const e of ents) { if (e.kind !== 'mon' || !alive(e) || e.hidden) continue; const d = dist(e, P); if (d >= bd || !los(P, e)) continue;
    const q = pxOf(e.x, e.y), sx = (q[0] - CAM.x) / CAM.f, sy = (q[1] - CAM.y) / CAM.f; if (sx < 0 || sy < 0 || sx > VW || sy > VH) continue; bd = d; best = e; }
  return best;
}
/* a selected townsperson stays the target; aim assist only ever picks creatures */
/* the first press of Attack with nobody chosen: the errand's own foe near you comes before a hare that happens to stand closer (the letter thief,
   2026-12-27). Anything that means you harm and is nearer keeps its place. Both games (online owToggleArm) */
function errandFoe(t) { const f = drillAbout(); return f && f !== t && los(P, f) && !(t && ['hostile', 'territorial'].includes((ecoP(t.type) || {}).temper)) ? f : t; }
function autoTarget() { if (P.sel && (P.sel.kind === 'mon' && alive(P.sel) || npcUp(P.sel))) return P.sel; const t = errandFoe(nearestVisibleEnemy()); if (t) { P.sel = t; t.nameUntil = GT + 3; } return t; }
/* ---------- war mode (classic): the combat stance ----------
   Peace mode is the default (a new session always starts in peace; the flag is never saved). Only in war mode does the
   player swing: the weapon comes up (the stance clip), Attack and the second tap on a creature engage, and a creature
   that strikes you while you have no target becomes your target. Peace mode lowers the weapon and ends the attack; taps
   in peace mode only ever select. Spells, skills and bandages work in either mode. Tab toggles it (the classic key),
   the War button on the HUD and the paperdoll do the same on a phone. */
function setWar(on, why) {
  on = !!on; if (on && P.ghost) return false; if (!!P.war === on) return true;
  P.war = on; P.warAt = GT; if (why !== 'quiet') questEvent({ type: 'war', on });   // Stage 5: Stand Easy counts the stance the player chose
  if (on) { const w = wDef(); if (!P.drawn && w.fam !== 'Unarmed') snd('weapon.draw', { key: 'Pdraw', gain: .7 }); P.drawn = true; P.drawing = 0; if (why !== 'quiet') log('War mode.', '#ff9a7a'); }
  else { P.armed = false; P.armT = null; P.armConfirm = null; P.calmOn = null; stowWeapon(); if (why !== 'quiet') log('Peace mode.', '#9fd0ff'); }
  return true;
}
function toggleWar() { if (P.ghost) return; setWar(!P.war); }
/* you swing by yourself once in reach: from farther off the line says to walk up (or, with a bow, that you are out of range) */
function armedLine(t) { const w = wDef(), d = dist(t, P); return 'Attack armed on ' + t.name + '.' + (w && w.reach && d > w.reach + .3 ? w.ammo ? ' Out of range: move closer.' : ' Walk up to it: you strike by yourself.' : ''); }
/* engage a chosen target from the combat stance; attacking an innocent is a crime, so it asks once */
function armOn(t) {
  if (P.ghost || !t) return false;
  { const no = ghHarmRefusal(t); if (no) { log(no, '#ffb070'); return false; } }   // src/greenhand.js
  if (t.kind === 'npc' && notoOf(t) === 'innocent' && !LAW.rights(aidOf(P), aidOf(t), GT)) {
    if (!(P.armConfirm && P.armConfirm.t === t && GT < P.armConfirm.until)) { P.armConfirm = { t, until: GT + 4 }; log(`Attacking ${t.name.split(',')[0]} is a crime: you will be a criminal and the guards will come. Press Attack again to do it.`, '#ffb070'); return false; }
  }
  ghSpareEnd(); setWar(true, 'quiet'); P.sel = t; P.armT = t; P.armConfirm = null; P.calmOn = null; P.armed = true; log(armedLine(t)); return true;
}
/* a newcomer hammers the attack key (first ten minutes, 2026-12-23): every second press stood the attack down again, so they stood
   two steps from their first rat pressing Space and nothing ever happened. A press of the key or the button that follows another
   within ARM_MASH seconds never stands the attack down; one press after a pause does, as before. Escape, Cancel, × and Peace are
   untouched, and so is code that calls toggleArm itself.
   Two more presses never stand it down (new-player QA 2026-12-27, NPE-02): one while another creature is selected goes to that one, and the
   first one after war mode struck back by itself (P.armAuto) only takes over the attack that is already on. */
const ARM_MASH = 1.2; let armPressAt = -9;
function armMash() {
  const t = performance.now() / 1000, fast = t - armPressAt < ARM_MASH; armPressAt = t; if (!P.armed) return false;
  const own = P.armAuto, on = P.armT || (own && P.sel === own ? own : tgtOnline() ? null : P.sel), pick = P.sel; P.armAuto = null;
  if (on && pick && pick !== on && pick.kind === 'mon' && pick.hp > 0 && !pick.gone && !pick.hidden && !pick.ownedBy && !isAlly(pick)) { tgtAttack(pick); return true; }
  if (own && own === on) { log(armedLine(on)); return true; }
  if (!fast) return false; const n = armNext(); if (n) tgtAttack(n); return true;
}
/* the attack stays on a creature that has run off while another one strikes you: hammering the key did nothing for as long as you hammered it
   (walked 2026-12-26, two bandits on the road to Vespar). With the armed one out of reach, a press goes to the enemy beside you: the one you
   have selected, else the nearest */
function armNext() {
  if (tgtOnline() && performance.now() - (ONW.warAt || -1e9) < 1500) return null;   // the server has not answered the last press yet
  const on = P.armT || (tgtOnline() ? null : P.sel), w = wDef(); if (on && dist(on, P) <= Math.max(8, (w && w.reach || 0) + 3)) return null;
  const near = e => e && e !== on && e.kind === 'mon' && e.hp > 0 && !e.hidden && !e.ownedBy && !isAlly(e) && dist(e, P) < 4 && los(P, e);
  return near(P.sel) ? P.sel : [...ents].filter(near).sort((a, b) => dist(a, P) - dist(b, P))[0] || null;
}
/* Attack (Space, the HUD button): in peace mode it takes the combat stance first, then engages */
function toggleArm() {
  if (P.ghost) return;
  if (P.armed) { P.calmOn = P.armT || P.sel; P.armed = false; P.armT = null; log('Attack disarmed.'); return; }
  const t = autoTarget();
  if (!t) { log('No creature in sight to attack.', '#ffb070'); return; }
  armOn(t);
}
/* a creature that strikes you while you stand in war mode with no target becomes your target (classic auto-defend) */
function warDefend(src) {
  if (!P.war || P.armed || P.ghost || !src || src === P || P.prep || P.held) return;
  if (!(src.kind === 'mon' || src.kind === 'npc') || !fighterAlive(src) || src.hidden || isAlly(src)) return;
  if (src === P.calmOn) return;                                                            // you called off the attack on this one yourself (Attack, Escape, Cancel, ×): it stays off until you engage again
  if (P.sel && P.sel !== src && fighterAlive(P.sel) && P.sel.kind !== 'corpse') return;   // you chose someone else: keep them
  P.sel = src; P.armT = src; P.armed = true; P.armAuto = src;   // the next press of Attack keeps it (armMash)
}
/* presentation-only one-shot clip; simulation timing stays authoritative */
function playOnce(clip, contactIn) { P.once = { clip, t0: GT, tc: GT + (contactIn || 0) }; }
function stowWeapon() { if (!P.drawn) return 0; if (wDef().fam !== 'Unarmed') snd('weapon.stow', { key: 'P' }); P.drawn = false; P.drawing = 0; return SF.SWAP_TIME; }
function weaponChanged() { SF.swingEquip(P.sw, GT, P.stam, wDef(), dexOf(P), maxStamOf(P)); SF.PROC.swapped(procCdOf(P), GT); P.drawn = false; }   // a swap never resets proc cooldowns and locks procs briefly
function attackTick() {
  SF.swingTick(P.sw, GT, P.stam, wDef(), dexOf(P), maxStamOf(P));
  if (!P.armed || P.ghost) return; const t = P.armT || P.sel;   // controls C8: the swing keeps the target you armed it on while the selection moves (src/targeting.js)
  if (!P.war) setWar(true, 'quiet');                                                     // armed implies the combat stance: nobody swings from peace
  if (!fighterAlive(t) || (t.kind !== 'mon' && !npcUp(t)) || t.hidden) { P.armed = false; P.armT = null; return; }   // never moves on to someone else
  if (dist(t, P) > 44) { P.armed = false; P.armT = null; log('Your target got away.', '#ffb070'); return; }   // out of sight, as the server lets go of it (world.ts fightStep)
  if (P.prep || P.opening) return;
  swingAt(P, t);
}

function damageMon(m, amt, kind, src, hx) {
  if (isAlly(m)) return damageAlly(m, amt, src, kind, hx);
  if (!alive(m)) return; src = src || P; m.hitT = GT; m.lastHurt = GT; monProvoked(m, src); if (src === P || lawSide(src)) { m.ghStruck = GT; ghSpareEnd(); } if (m.pacified > GT && src === P) m.pacified = 0;   // an attack breaks Peacemaking and Enticement
  if (m.ward > 0 && kind !== 'poison') { const md = MON[m.type] || {}, a = Math.min(m.ward, md.boss ? Math.ceil(amt * SF.BOSS_WARD_SHARE) : amt); m.ward -= a; amt -= a; floater(m.x, m.y, 'ward ' + a, '#e8d090'); if (m.ward <= 0) { floater(m.x, m.y, 'ward broken', '#e8d090'); if (md.wardEvery) m.wardAt = GT + md.wardEvery; }   /* a boss ward takes only part of each blow and re-forms wardEvery seconds after it breaks, so it can never swallow a fighter's whole damage */ if (amt <= 0) { if (sndOnce('ward' + m.id, .6)) sndAt('magic.ward', m, { gain: .6 }); return; } }
  m.hp -= amt; simEmit('ActorDamaged', { actor: aidOf(m), source: aidOf(src), amount: amt, kind: kind || 'phys', x: m.x, y: m.y }); floater(m.x, m.y, String(amt), kind === 'spell' ? '#c8a0ff' : kind === 'poison' ? '#7be07b' : '#ffd27a'); hitSound(m, kind, src, hx, m.hp <= 0); if (src === P || (src && (src.kind === 'pet' || src.kind === 'ally'))) { P.lastCombat = GT; m.pHit = GT; }   // pHit: you had a hand in it, so no adventurer claims the body
  m.pacified = 0; if (m.rooted > GT && !(m.pinHold > GT)) m.rooted = 0;
  if (m.hidden) m.hidden = false;
  if (!m.target || m.target === P && src && (src.kind === 'pet' || src.kind === 'ally') && R() < .3 || (m.provoked && m.provoked < GT)) { m.target = src.kind ? src : P; m.chaseKind = 'attack'; m.provoked = 0; m.state = m.state === 'idle' || m.state === 'return' ? 'chase' : m.state; }
  if (m.hp > 0) ecoHurt(m, src);
  if (m.hp <= 0) { m._kind = kind || 'phys'; killMon(m, src, hx); }
}

const rareWho = () => (ghActive() ? 'greenhand' : 'player');   // who a rare find would go to (SF.RARES.DROPS)
/* a find as it drops (DROPS on): its found-by line, and its spawner runs dry for a while after a very rare or ultra rare one (the server: rarefinds.ts) */
function rareFound(it, x, y, sp) { const D = SF.RARES.DROPS; if (!it || !D.ON) return; D.sign(it, P.name, x, y, new Date().toISOString().slice(0, 10)); const dry = D.dried(D.grade(it), GT); if (dry && sp) sp.rareDry = dry; }
const drillHaul = m => { const c = typeof m.quest === 'string' && TUT_PRACTICE[m.quest]; return c && c.loot && gqStep(c.q) === c.step ? c : null; };   // what a practice foe carries for this character's errand (the server: world.ts creatureRemains)
function killMon(m, src, hx) {
  if (m._killed) return; m._killed = true;                                                       // death resolves exactly once: one corpse, one loot roll
  simEmit('ActorKilled', { actor: aidOf(m), killer: aidOf(src), species: m.type || null, x: m.x, y: m.y });
  deathSound(m);
  m.dead = true; rmEnt(m); ecoDied(m, src); if (m.sp) m.sp.n--; const d = MON[m.type]; const mine = src === P || (src && (src.kind === 'pet' || src.kind === 'ally'));
  if (m.kind === 'pet') { if (typeof packDrop === 'function') packDrop(m, 'Its pack falls to the ground.');
    if (m.bonded && m.type && !m.summon) { (P.petGhosts || (P.petGhosts = [])).push(petGhostOf(m)); log(SKD.BOND_LINES.ghost(m.name || d.n), '#c8b0ff'); return; }   // SBX-14: a bonded pet's spirit stays with you
    log((m.name || d.n) + ' has died.', '#ff6a5a'); return; }   // UOR-5b: a pack animal's pack is anyone's (full loot)   // UOR-5b: a pack animal's pack is anyone's (full loot)
  if (m.quest === true) questCrabKilled();
  if (mine && !m.quest && !m.summon) deedNote({ type: 'slain', mon: m.type, undead: ecoP(m.type).f === 'undead' });   // a deed counts whatever struck last: your blade, spell, wound or pet
  const kw = hx && hx.w;   // B03-007: the weapon that dealt the killing blow (a bow whose arrow lands after a swap to a sword is still the bow), never the one in hand now
  const haul = drillHaul(m);   // read before the kill moves the step it belongs to
  if (src === P && m._kind === 'phys' && kw && kw.skill) questEvent({ type: 'kill', mon: m.type, practice: m.quest || null, wskill: kw.skill, ranged: !!(kw.ammo || hx.ranged) });
  else if (src === P) questEvent({ type: 'kill', mon: m.type, practice: m.quest || null, wskill: '', ranged: true, by: ['bleed', 'poison'].includes(m._kind) ? 'wound' : 'spell' });   // a spell counts where the step does not ask for your own weapon (steps[].any)
  else if (src && src.kind === 'pet' && !P.ghost && dist(m, P) <= 20) questEvent({ type: 'kill', mon: m.type, practice: m.quest || null, wskill: '', ranged: true, by: 'pet' });   // your pet or summon beside you: only where the step says so (steps[].pet)
  // a guard's kill teaches nothing here
  const cont = SF.newContainer('corpse'); const drill = typeof m.quest === 'string', bare = drill && !(haul && gqStep(haul.q) !== haul.step);   // bare: nothing on it (all but one with loot, for the character whose step this kill moved)   // a tutorial's practice creature leaves an empty body with nothing to carve, under its own name, whoever killed it: a drill that comes back must not farm loot, hides or meat (Codex QA 12-23)
  if (!bare && drill) for (const l of haul.loot) cont.items.push(lootItem(l.id, l.qty, l.pct || 100));
  if (drill) { /* no other loot, rare drop, map or purse */ } else if (m.pack2) cont.items.push(...m.pack2.items); else for (const k in d.loot) { const q = rnd(d.loot[k][0], d.loot[k][1]); if (q > 0) cont.items.push(lootItem(k, q, 100)); }   // a pack that was snooped or robbed is what the body holds: nothing stolen comes back
  for (const [id, ch] of drill ? [] : d.rare || []) if (R() < ch) cont.items.push(magicLoot(lootItem(id, 1, rnd(60, 100)), d.boss ? 5 : 3, d.boss ? 1 : .35));
  if (!drill) { const k = SF.STARTER_KIT.roll(d, R); if (k) cont.items.push(lootItem(k.id, 1, k.pct)); }   // a footpad's worn leather (SF.STARTER_KIT, src/wilds.js wildsBand)
  if (!drill && m.kind === 'mon') { const xi = SF.MAGIC_LOOT.tierDrop(d, R); if (xi) cont.items.push(xi); }   // UOR-7: one more magic item now and then, by the creature's tier
  if (!drill && m.kind === 'mon' && SF.RARES) { const ri = SF.RARES.kill(m.type, d, R, typeof hwOn === 'function' && hwOn(), { who: mine ? rareWho() : '', family: ecoP(m.type).f, x: m.x, y: m.y, dry: SF.RARES.DROPS.dryOf(m.sp && m.sp.rareDry, GT) }); if (ri) { rareFound(ri, m.x, m.y, m.sp); cont.items.push(ri); } }   // SBX-9: now and then a rare decoration (src/furniture.js SF.RARES)
  if (m.sp && m.sp.cem && !drill) cemLoot(cont, m);   // a town cemetery's first loot (src/cemeteries.js)
  if (!drill && (d.boss || d.diff >= 75) && R() < (d.boss ? 1 : .15)) { const m = newTreasureMap(d.boss ? 4 + (R() < .5 ? 1 : 0) : 1 + Math.floor(R() * 3)); if (m) cont.items.push(m); }   // treasure maps from strong foes
  if (m.purse && !drill) cont.items.push(SF.newItem('gold', m.purse));
  if (!drill && mine && m.kind === 'mon' && ghActive()) { const q = SF_GREENHAND.purse(d, R); if (q > 0) { const g = cont.items.find(i => i.id === 'gold'); if (g) g.qty += q; else cont.items.push(SF.newItem('gold', q)); } }   // one heap of coins: a new player's kill carries a little more (shared/greenhand.js PURSE; the server: items.ts rollLoot)
  if (!drill && m.kind === 'mon') { const g = SF_WILDPLACES.spoils(mine ? 'player' : '', SF.RARES.DROPS.place(m.x, m.y).region, d, R); if (g && SF.ITEMS[g[0]]) cont.items.push(SF_WILDPLACES.make(SF, g[0], g[1])); }   // what this region is known for, now and then (shared/wildplaces.js GOODS; the server: items.ts rollLoot)
  const corpse = addEnt({ kind: 'corpse', mon: m.type, ...(m.hue ? { hue: m.hue } : {}), sect: m.sect || 0, t0: GT, killer: src ? (src === P ? P.name : src.name || (MON[src.type] || {}).n || null) : null, killKind: src && src.kind, byP: !!mine, name: (drill && m.name || d.n).replace(/^the /, '') + ' remains', x: m.x, y: m.y, cont, expires: GT + (d.boss ? 600 : 240), skinned: drill || !d.skin, ...(bare ? { drill: true } : {}), gear: d.scout ? gearSnapOf(m) : null, ...(d.scout ? { fell: m.actorId } : {}), vari: m.vari });
  if (corpse && src && src.adv && !m.pHit) { corpse.advKill = src.actorId; src.adv.rec.kills++; ADV.stats.kills++; }   // its own kill: it may loot it (src/adventurers.js)
  if (bare && mine) drillBare();
  if (corpse && (P.sel === m || src === P) && mine && !bare) { P.sel = corpse; if (!P.lootHinted && cont.items.length) { P.lootHinted = true; log('Tap the body (or press Interact) beside it to loot.', '#ffe08a'); } }   // the hint waits for a first body that holds something: a practice rat's is empty on purpose
  for (const e of ents) if (e.target === m) { e.target = null; if (e.kind === 'mon') e.state = 'return'; }
  if (P.sel === m) { P.sel = mine || bare ? null : corpse; if (!P.armT || P.armT === m) P.armed = false; }   // a swing armed on someone else (controls C8) goes on
  if (mine) { log((d.boss || d.named ? 'You have felled ' : 'You slay the ') + (typeof m.quest === 'string' && m.name || d.n) + '.', '#ffe08a'); if (d.boss) { say(P, d.fallLine || 'The bell falls silent.'); } }
  else if (src && src.kind === 'mon' && dist(m, P) < 22) log(`A ${MON[src.type].n} kills a ${d.n}.`, '#b6a68a');
  else if (src && src.kind === 'npc' && dist(m, P) < 22) log(`${(src.name || 'A guard').split(',')[0]} kills ${theN(d.n)}.`, '#b6a68a');   // guards fight back (phase 5)   // creatures fight each other (Living World phase 3)
}

/* ---------- monsters: telegraph → committed strike → recovery ---------- */
/* a chase (2026-12-14, owner: "pathfinding in general must be bugged"): straight at the quarry, as before; once that gets it nowhere for
   half a second (a fence, a wall or a building between them) it follows the navigator round (a short local search, aimed again as
   the quarry moves) until the line is clear again, so the cemetery dead no longer press against the fence after someone outside it. A quarry it cannot reach within the
   search box (inside a town it may not enter, across water) is given up after MON_CHASE.giveUp s: true, and it goes home. */
const MON_CHASE = { recheck: .25, replan: 1, moved: 2, pad: 24, nodes: 12000, giveUp: 4 };
function monChaseStep(m, t, spd, step, dt) {
  const C = m.chaseNav || (m.chaseNav = { clearAt: 0, clear: true, at: 0, failT: 0, sp: null });
  if (!C.clear && GT >= C.clearAt) { C.clearAt = GT + MON_CHASE.recheck; C.clear = segFree(m.x, m.y, t.x, t.y, false) && canStand(m, t.x, t.y); }   // routing: straight again once no wall is between and it may stand where the quarry is (not a town's protected ground, not water)
  let n = m.nav && m.nav.goal.name === 'chase' ? m.nav : null;
  if (C.clear) { if (n) m.nav = null; C.failT = 0; step(t.x, t.y, spd);
    if (!C.sp || m.rooted > GT) C.sp = { t: GT, x: m.x, y: m.y };
    else if (GT - C.sp.t >= .5) { const stuck = Math.hypot(m.x - C.sp.x, m.y - C.sp.y) < spd * MOVE_SCALE * .12; C.sp = null;
      if (stuck && t.kind === 'mon') { if ((C.stalls = (C.stalls || 0) + 1) >= 4) { C.stalls = 0; ECOS.chaseGaveUp = (ECOS.chaseGaveUp || 0) + 1; return true; } }   // a hunt of another creature: no search (the wilds hold hundreds), it gives up after 2 s held
      else if (stuck) { C.clear = false; C.clearAt = GT + 2; } else C.stalls = 0; }   // straight but not getting on (a fence, a wall, a post, the edge of a town): route, for 2 s at least (open ground costs no line test at all)
    return false; }
  if (m.rooted > GT) { m.speed = 0; return false; }
  if (m.slowUntil > GT) spd *= .75;
  if (GT >= C.at && (!n || n.state !== 'moving' || Math.hypot(n.goal.x - t.x, n.goal.y - t.y) > MON_CHASE.moved)) {
    C.at = GT + MON_CHASE.replan; n = navTo(m, t.x, t.y, { direct: true, doors: false, avoidProt: true, noWiden: true, speed: spd, name: 'chase', skip: t, pad: MON_CHASE.pad, maxNodes: MON_CHASE.nodes }); }
  if (n && n.state === 'moving') { n.o.speed = spd; navStep(m, dt); if (n.state !== 'failed') { if (n.wp) C.failT = 0; return false; } }   // only a path found clears the give-up clock (a fresh search each second would never let it run)
  if (n && (n.state === 'failed' || n.state === 'done')) { if (!C.failT) C.failT = GT; if (GT - C.failT > MON_CHASE.giveUp) { C.failT = 0; ECOS.chaseGaveUp = (ECOS.chaseGaveUp || 0) + 1; return true; } }   // done but not beside it yet: as near as it can get
  step(t.x, t.y, spd);   // no path (yet), or as near as the path goes: straight on, as before, until it gives up
  return false;
}
function aiMon(m, dt) {
  const d = MON[m.type], pr = ecoP(m.type); m.speed = 0; let t = m.target;
  if (t && (t.gone || t.dead || t.ghost || (t === P && (P.ghost || P.hidden)) || (t.kind === 'npc' && !ecoTargetable(m, t)) || (m.provoked && GT > m.provoked && t.kind === 'mon' && !ecoEnemy(m, t)))) { m.target = t = null; m.provoked = 0; if (m.state !== 'idle' && m.state !== 'flee') m.state = 'return'; }
  const seeP = () => !(m.pacified > GT) && ecoSeesPlayer(m);   // perception (Living World phase 3): night, sleep and Hiding count; only enemies and territorial creatures
  let anchor, home, hunting, pursuit; const frame = () => { anchor = m.anchor || m.home; home = Math.hypot(m.x - anchor.x, m.y - anchor.y); hunting = m.chaseKind === 'hunt' || !!(m.raid && m.raid.phase === 'strike'); pursuit = (pr.pur || d.leash) * (hunting ? 2 : 1); }; frame();   // a hunt may run further than a territorial chase
  const step = (tx, ty, spd, away) => { if (m.rooted > GT) return; let dx = tx - m.x, dy = ty - m.y; if (away) { dx = -dx; dy = -dy; } const l = Math.hypot(dx, dy); if (l < .05) return; const s = Math.min(l, spd * MOVE_SCALE * (m.slowUntil > GT ? .75 : 1) * dt); let mv = -1;
    if (!away && m.state !== 'idle' && !(m._side && m._side.held)) { const [ux, uy] = crowdDir(m, dx / l, dy / l, dt, tx, ty, t, spd * MOVE_SCALE, m.state === 'chase'); if (ux !== dx / l || uy !== dy / l) { const x0 = m.x, y0 = m.y; mv = moveSplit(m, ux * s, uy * s); if (mv < s * SF_MOVEMENT.CROWD.free) { m.x = x0; m.y = y0; mv = -1; } } }   // 2026-12-14: round a packmate or a passer-by in the way, never round its quarry, and on the hunt round its packmates alone (src/living.js crowdDir); not while grazing or wandering about home (ecoSeparate)
    if (mv < 0) mv = sideStep(m, dx / l * s, dy / l * s, s, tx, ty); m.speed = mv / dt; updateFacing(m, dx, dy); };
  if (d.ward && d.wardEvery && !(m.ward > 0) && GT > (m.wardAt || 0) && m.state === 'chase') { m.wardAt = GT + d.wardEvery; m.ward = d.ward; say(m, '*the bell hums: ward*'); }
  if (m.taming > GT && !((m.lastHurt || 0) > m.taming - SF.TAME.time - .5) && (m.target !== P || (m.state !== 'tele' && m.state !== 'strike' && m.state !== 'rec'))) { if (m.target !== P) m.state = 'idle'; return; }   // a creature being tamed holds still for the attempt (Shardfall: timid wildlife would otherwise bolt), also one that was coming for you, once its blow is done; a blow at it ends that
  if (m.lured) { if (GT > m.lured.until || m.lastHurt > m.lured.t0) m.lured = null; else { m.target = null; m.state = 'idle'; const dl = Math.hypot(m.lured.x - m.x, m.lured.y - m.y); if (dl > 1.6) step(m.lured.x, m.lured.y, d.speed * .7); else if (!m.lured.arrived) m.lured.arrived = m.lured.until = Math.min(m.lured.until, GT + 5); return; } }   // Enticement: drawn to the bard, then lingers
  if (m.hidden && dist(m, P) < 2.4 && !P.ghost && !P.hidden && ecoEnemy(m, P) && !ghHeld(m, true)) { m.hidden = false; m.target = P; m.state = 'tele'; m.st = GT; if (m.sortie) ecoSortieEnd(m); say(m, 'Ambush!'); }
  if (d.flies && drgFly(m)) { m.speed = 0; return; }   // a dragon over its lair (src/dragons.js)
  if (d.breath && (m.state === 'chase' || m.state === 'tele' || m.state === 'rec')) drgFight(m);
  if (m.state !== 'tele' && m.state !== 'strike' && !(m.fetch && m.state === 'flee')) { ecoThink(m); t = m.target; frame(); }   // the decision may have chosen a new target
  switch (m.state) {
    case 'idle': if (m.hidden && !m.sortie) break; if (seeP()) { m.target = P; m.state = 'chase'; if (m.sortie) ecoSortieEnd(m); m.anchor = m.anchor || { x: m.x, y: m.y }; break; } if (m.pacified > GT) break; ecoIdle(m, dt, step); break;
    case 'chase': {
      if (m.sortie) ecoSortieEnd(m);
      if (m.pacified > GT) { m.state = 'idle'; m.target = null; break; }
      const rt = m.nav && m.nav.goal.name === 'chase' && m.nav.state === 'moving', C = m.chaseNav; if (C && t === P && los(m, P)) C.seenAt = GT;   // going round a fence or a corner: the way is longer than the line, and a corner hides you a moment
      if (!t || home > pursuit || (t === P && !(dist(m, P) < d.leash * (rt ? 1.5 : 1) && (los(m, P) || rt && C && GT - (C.seenAt || 0) < 3))) || (t !== P && dist(m, t) > Math.max(d.leash, 14) * (hunting ? 1.3 : 1))) { m.state = 'return'; m.target = null; break; }
      if (d.breath && drgDraws(m, t)) break;
      const dd = dist(m, t); const far = d.ranged2 && dd > d.reach + .5 && dd <= d.ranged2.range;
      if (d.ranged && dd < (d.keep || 0) - .5) { step(t.x, t.y, d.speed, true); break; }
      if (far && GT > (m.r2At || 0) && los(m, t)) { m.state = 'tele'; m.st = GT; m.mode = 'r2'; m.aim = { x: t.x, y: t.y }; faceToward(m, t.x, t.y); break; }
      if (dd <= d.reach * .92 && (!d.ranged || los(m, t))) { m.state = 'tele'; m.st = GT; m.mode = d.aoe ? 'aoe' : d.ranged ? 'shot' : 'melee'; m.aim = { x: t.x, y: t.y }; faceToward(m, t.x, t.y); }
      else { let round = false; const L = m.leader;   // 2026-12-23 (shared/movement.js packFlank; the server's creatures.ts 'stalk'): a pack surrounds you. Its leader comes straight on, each follower takes its own side; never a Greenhand, and straight on where the way round is shut or the leader has fallen
        if (L && L !== m && t === P && L.target === P && !L.gone && !L.dead && !(m.chaseNav && m.chaseNav.clear === false) && !ghActive()) {
          const g = SF_MOVEMENT.packFlank(P.x, P.y, L.x, L.y, m.x, m.y, SF_MOVEMENT.packSlot(m.id), d.reach);
          if (g && canStand(m, g[0], g[1])) { const x0 = m.x, y0 = m.y; step(g[0], g[1], d.speed); round = Math.hypot(m.x - x0, m.y - y0) > d.speed * MOVE_SCALE * dt * .5; if (round) ECOS.flanks = (ECOS.flanks || 0) + 1; } }
        if (!round && monChaseStep(m, t, d.speed * (hunting ? 1.25 : 1), step, dt)) { m.state = 'return'; m.target = null; m.nav = null; } }   // a hunting predator puts on a burst; no way to its quarry: it gives up
    } break;
    case 'tele': { const tt = m.mode === 'breath' ? DRR.BREATH.tele : m.mode === 'r2' ? d.ranged2.tele : d.tele; if (t && m.mode !== 'aoe' && m.mode !== 'breath') faceToward(m, t.x, t.y);
      if (hunting && t && (t.kind === 'mon' || (m.raid && t.kind === 'npc')) && m.mode === 'melee' && dist(m, t) > d.reach * .6) { step(t.x, t.y, d.speed * 1.25); faceToward(m, t.x, t.y); }   /* a pounce: a hunter keeps after fleeing prey through its wind-up (creature prey, and a raider's NPC quarry since v0.46; the player can still sidestep a telegraph) */ if (m.atkSt !== m.st) { m.atkSt = m.st; m.atkRow = m.sect || 0; } if (GT - m.st >= tt) { m.state = 'strike'; m.st = GT; m.impactT = GT; monStrike(m, t); } } break;
    case 'strike': if (GT - m.st > .15) { m.state = 'rec'; m.st = GT; } break;
    case 'rec': if (GT - m.st >= d.rec * (monT2A(d).dex + 100) / (stamOf(m) + 100)) m.state = m.target ? 'chase' : 'return'; break;   // a winded creature recovers slower (same stamina term as the swing formula)
    case 'flee': { if (m.fetch && ecoFetchStep(m, step, dt)) break;   // for help, not just away (src/ecology.js)
      // run from a threat until it is out of sight or the scare wears off, then go home (§10: retreat, return to habitat)
      const th = m.threat, gone = !th || th.gone || th.dead || th.ghost, dd = gone ? 99 : dist(m, th), safe = Math.max(d.aggro * 1.4, (pr.flight || 6) * 1.6);
      if (gone || (GT > m.fleeUntil && dd > safe) || dd > safe * 1.8) { m.state = 'return'; m.threat = null; m.fleeT0 = 0; if (m.mind) m.mind.act = null; break; }
      if (!m.fleeT0 || GT - m.fleeT0 > 20) m.fleeT0 = GT; const x0 = m.x, y0 = m.y;
      let fs = d.speed * (pr.temper === 'timid' ? (GT - m.fleeT0 < 3 ? 1 : .7) : m.fleeDone ? .7 : .85);   // prey tires after its first sprint; a badly wounded fighter limps (v0.43.1: a walking player can catch it)
      if (pr.temper === 'timid' && (th === P || th.kind === 'pet')) {   // running from you: one short burst under your run, then slower than your walk (shared/movement.js preyFlee)
        const since = GT - m.fleeT0, fresh = !(m.preyTired > GT); if (!fresh || since >= SF_MOVEMENT.PREY.burstT) m.preyTired = GT + SF_MOVEMENT.PREY.rest;
        fs = SF_MOVEMENT.preyFlee(d.speed, since, fresh, m.hp < m.max * .5); }
      const ax = m.x - th.x, ay = m.y - th.y, al = Math.hypot(ax, ay);   // 2026-12-17: at a river or a wall it turns along it (or darts past you out of a corner) instead of pressing into it (shared/movement.js fleeWay)
      const w = al > .05 ? SF_MOVEMENT.fleeWay(ax / al, ay / al, (ox, oy) => canStand(m, m.x + ox, m.y + oy), m.fleeSideT > GT ? m.fleeSide : 0) : null;
      if (w && w[2]) { m.fleeSide = w[2]; m.fleeSideT = GT + SF_MOVEMENT.FLEE.hold; }
      if (w) step(m.x - w[0] * 10, m.y - w[1] * 10, fs, true); else step(th.x, th.y, fs, true);
      if (Math.hypot(m.x - x0, m.y - y0) < .01 * dt * 60) step(m.home.x, m.home.y, Math.min(d.speed, fs * 1.1));   // cornered: break for home
      if (!(m.rooted > GT) && SF_MOVEMENT.fleeStuck(m, m.x, m.y, GT)) {   // 2026-12-18: a flight that has got nowhere in 1.5 s (a cove, a dead end) is given up: it finds its way home round what hemmed it in, and that fright is ignored a few seconds (shared/movement.js fleeStuck; ecoApply)
        m.state = 'return'; m.threat = null; m.fleeT0 = 0; m.fleeProg = null; m.cornerUntil = GT + SF_MOVEMENT.FLEE.calm; m.retStuck = Math.max(1, m.retStuck || 0); m.retProg = null; m.nav = null; if (m.mind) m.mind.act = null; ECOS.cornered = (ECOS.cornered || 0) + 1; }
    } break;
    case 'return': {   // v0.43.1: walks home (slower than you walk), finds its way round trees, heals only when nobody is fighting it
      const hd = Math.hypot(m.x - m.home.x, m.y - m.home.y), calm = monCalm(m), rs = d.speed * .75;
      if (hd > 20 || m.retStuck) { if (!m.nav || m.nav.goal.name !== 'home' || m.nav.state === 'failed') { if (!m.nav || m.nav.state !== 'failed' || GT > (m.navRetry || 0)) { const k = hd > 55 ? 50 / hd : 1, g = k < 1 ? navSnap(Math.floor(m.x + (m.home.x - m.x) * k), Math.floor(m.y + (m.home.y - m.y) * k), 4).map(v => v + .5) : [m.home.x, m.home.y]; ecoNav(m, g[0], g[1], { doors: false, avoidProt: true, speed: rs, name: 'home', direct: hd <= 20 }); m.navRetry = GT + 6; /* legs of at most 50 m: never a continent-wide path */ } } if (m.nav && m.nav.state === 'moving') navStep(m, dt); else { if (m.nav && m.nav.state === 'done') m.nav = null; step(m.home.x, m.home.y, rs); } }
      else { m.nav = null; step(m.home.x, m.home.y, rs); }
      /* stuck (a tree trunk, a rock): no ground gained for 1.5 s switches to the navigator; stuck for ~12 s and out of your sight, it is put back home */
      if (!m.retProg) m.retProg = { t: GT, d: hd };
      else if (GT - m.retProg.t >= 1.5) { if (hd < m.retProg.d - .3) m.retStuck = m.retStuck ? 1 : 0; else m.retStuck = (m.retStuck || 0) + 1; m.retProg = { t: GT, d: hd }; }
      if (m.retStuck >= 8 && calm && (P.ghost || dist(m, P) > 24 || !los(m, P))) { m.x = m.home.x; m.y = m.home.y; m.nav = null; ECOS.stuckHomes = (ECOS.stuckHomes || 0) + 1; }
      if (calm) m.hp = Math.min(m.max, m.hp + m.max * .05 * dt);
      const hd2 = Math.hypot(m.x - m.home.x, m.y - m.home.y);
      if (hd2 < 1.2) { m.state = 'idle'; m.anchor = null; m.rally = null; m.chaseKind = null; m.fleeDone = false; m.nav = null; m.retStuck = 0; m.retProg = null; if (calm) m.hp = m.max; if (d.hideChance && R() < d.hideChance) m.hidden = true; }
      else if (seeP() && hd2 < d.leash * .6) { m.target = P; m.state = 'chase'; m.nav = null; m.retStuck = 0; m.retProg = null; } } break;
  }
  ecoSeparate(m);
}
/* resolve a committed creature attack against whatever it targets: the player, a pet, or a provoked creature */
function monStrike(m, t) {
  if (m.mode === 'breath') { drgBreath(m); return; }   // a dragon's cone, whether its quarry is still there or not (src/dragons.js)
  const d = MON[m.type]; if (!t || t.gone || t.dead) return;
  if (m.mode === 'aoe') { if (!VFX.slam(m, d.aoe)) FX.push({ k: 'boom', x: m.x, y: m.y, r: d.aoe, t0: GT, dur: .5 }); sndAt('combat.blast', m); const vs = new Set([P, ...ents.filter(e => e.kind === 'pet' || (isAlly(e) && !e.ghost))]); if (t !== m && fighterAlive(t)) vs.add(t);   // v0.68.1: the creature's own target (a provoked creature) is a victim too; a Set resolves each victim once
    for (const v of vs) { if (v === P && (P.ghost || P.hidden)) continue; if (Math.hypot(v.x - m.x, v.y - m.y) <= d.aoe) strikeOne(m, v, d.dmg, false, true); } return; }
  if (m.mode === 'shot' || m.mode === 'r2') { const r = m.mode === 'r2' ? d.ranged2 : d; if (m.mode === 'r2') m.r2At = GT + 5; const aim = m.aim, tt = Math.hypot(aim.x - m.x, aim.y - m.y) / 14; EFX.push({ k: 'proj', x: m.x, y: m.y, tx: aim.x, ty: aim.y, t0: GT, t1: GT + tt, col: d.boss ? '#ffd070' : d.boltCol || '#ff8a30', big: 1, at: GT + tt, fn: () => { if (alive(m) || true) { const hitT = Math.hypot(t.x - aim.x, t.y - aim.y) < 1.1 && !(t === P && (P.ghost || P.hidden)); if (hitT) { if (r.magic) magicStrike(m, t, r.dmg, r.magic); else strikeOne(m, t, r.dmg, true); } else floater(aim.x, aim.y, 'dodged', '#c8c8c8'); } } }); return; }
  const dd = dist(m, t); if (dd > d.reach + .35 || !los(m, t)) return;
  if (m.quest === 'market' && t === P && P.hp <= TUT_BOLD.floor) return floater(P.x, P.y, 'miss', '#c8c8c8');   // the first errand cannot kill
  strikeOne(m, t, m.soft || d.dmg);   // m.soft: a tutorial's practice creature (tutSpawn) hits for less
}
/* a creature's spell (the ash wisp's fire, the Lich Lord's bolt): no armor, no parry; Resisting Spells halves it and is taught by it,
   up to the ceiling the spell's circle allows (src/skills.js SK.resistMaxFor). Players take half creature damage, as with blows. */
function magicStrike(m, t, dmgR, circle) {
  if (!fighterAlive(t) || (t === P && P.hidden)) return; let dmg = rnd(dmgR[0], dmgR[1]);
  if (t === P) { const ch = SF.MAGERY.resistChance(circle, monDiff(m), sv('resistingspells')); if (ch > 0 && svReal('resistingspells') < SF.SK.resistMaxFor(circle)) skillCheck('resistingspells', 0, 120);
    const res = R() < ch; dmg = Math.max(1, Math.round(dmg / 2 * (res ? .5 : 1))); if (res) floater(P.x, P.y, 'resisted', '#c8a0ff'); log(`${TheN(MON[m.type].n)}'s ${m.mode === 'breath' ? 'breath burns' : 'spell strikes'} you: ${dmg}${res ? ' (resisted)' : ''}.`, '#ff9a8a', 'combat'); }
  damageActor(t, dmg, 'spell', m);
}
function strikeOne(m, t, dmgR, ranged, area) {
  if (!fighterAlive(t) || (t === P && P.hidden)) return;
  const A = fighter(m); if (dmgR) A.range = dmgR;
  const D = fighter(t), grow = petGrowFight(m, t);
  if (grow) petGrow(grow.pet, grow.mine ? 'a' : 'd');
  if (R() >= SF.hitChance(A.atk, D.def)) { missFx(t, m); return; }
  const r = applyBlow(A, t, { ranged: !!ranged, area: !!area });
  if (grow && r && r.final > 0) { if (grow.mine) petGrow(grow.pet, 't'); else if (alive(grow.pet)) petGrow(grow.pet, 'h'); }
}
/* pets that grow (src/skills.js SK.PET_GROW): a blow between your pet and a worthy wild creature teaches the pet; mine: the pet struck */
function petGrowFight(m, t) {
  const pet = m.kind === 'pet' ? m : t.kind === 'pet' ? t : null, foe = pet === m ? t : m;
  if (!pet || pet.summon || !pet.type || !MON[pet.type] || foe.kind !== 'mon' || foe.quest || foe.summon || !MON[foe.type]) return null;
  return SKD.growWorthy(MON[pet.type], MON[foe.type]) ? { pet, mine: pet === m } : null;
}
function petGrow(p, line) {
  const d = SKD.petBase(MON[p.type], p.q), n = SKD.growTry(p, d, line, GT, R); if (!n) return;   // 20 % on its grade's numbers (SK.PET_QUALITY)
  if (line === 'h') { p.max = d.hp + p.gr.h; p.hp = Math.min(p.max, p.hp + n); }
  floater(p.x, p.y, 'learned', '#c8e0ff'); log(SKD.GROW_LINE(p.name || 'your ' + d.n, line), '#c8e0ff');
}

/* ---------- the ally: Wren, a quay sellsword. A local combatant fixture that fights with the same rules, can be bandaged, dies to a ghost and returns ---------- */
const ALLY_POST = { x: 97.5, y: 308.5 };
function makeAlly(sv0) {
  const a = addEnt({ kind: 'ally', aid: 'wren', name: 'Wren', x: ALLY_POST.x, y: ALLY_POST.y, sect: 2, str: 60, dex: 55, int: 30, skills: SF.newSkills(), pack: SF.newContainer('pack', 'wren'), order: 'wait', sw: SF.newSwing() });
  for (const [k, v] of [['swordsmanship', 55], ['tactics', 55], ['anatomy', 40], ['parrying', 40], ['wrestling', 30]]) a.skills[k].v = v * 10;
  a.equip = { weapon: SF.newItem('sword', 1, { cond: 100, maxc: 100, omax: 100 }), shield: SF.newItem('buckler', 1, { cond: 100, maxc: 100, omax: 100 }), }; Object.assign(a.equip, emptyEquip(), { weapon: a.equip.weapon, shield: a.equip.shield }); for (const id of ['leather_cap', 'leather_gorget', 'leather_tunic', 'leather_sleeves', 'leather_gloves', 'leather_leggings', 'shirt', 'trousers', 'boots']) { const it = SF.EQ.make(id, { origin: 'npc' }); a.equip[SF.ITEMS[id].slot] = it; } a.eqMig = SF.EQ.MIGRATION;
  a.max = SF.maxHp(a); a.hp = Math.round(a.max * .55); a.stam = a.dex;          // she starts nursing a wound
  if (sv0) { for (const k of ['x', 'y', 'hp', 'stam', 'ghost', 'ghostAt', 'order', 'poison', 'skills']) if (sv0[k] !== undefined) a[k] = sv0[k]; if (sv0.equip) a.equip = Object.assign(emptyEquip(), sv0.equip); if (sv0.pack) a.pack.items = sv0.pack; if (a.ghost && Number.isFinite(sv0.ghostLeft)) a.ghostAt = GT - (SF.ALLY_GHOST_WAIT - sv0.ghostLeft); }
  if (!canStand(a, a.x, a.y)) { a.x = ALLY_POST.x; a.y = ALLY_POST.y; }
  return a;
}
SF.ALLY_GHOST_WAIT = 180;
SF.BOSS_WARD_SHARE = .5;   // a boss ward (the Bellkeeper's bell hum, the Hollow Mother's stone skin) absorbs at most half of each blow
const ALLY_OF = { e: null, gen: -1 };   // the hireling, remembered (weak-device pass: it sits near the end of ~3,400 actors and was found by a scan several times a step)
const allyOf = () => { const c = ALLY_OF.e; if (c && !c.gone && isAlly(c)) return c; if (!c && ALLY_OF.gen === NID) return null; ALLY_OF.gen = NID; return ALLY_OF.e = ents.find(e => isAlly(e) && !e.gone) || null; };   // NID moves whenever an actor is made
function damageAlly(a, amt, src, kind, hx) {
  if (!isAlly(a) || a.ghost || amt <= 0) return; a.hp -= amt; a.lastHit = GT; a.lastCombat = GT; simEmit('ActorDamaged', { actor: aidOf(a), source: aidOf(src), amount: amt, kind: kind || 'phys', x: a.x, y: a.y });
  floater(a.x, a.y, '-' + amt, kind === 'poison' ? '#7be07b' : '#ff8a6a'); hitSound(a, kind, src, hx, a.hp <= 0);
  if (src && src.kind === 'mon' && alive(src) && !a.foe) a.foe = src;
  if (a.hp <= 0) allyDies(a, src);
}
function allyDies(a, src) {
  if (a.ghost) return;                                                                            // death resolves exactly once
  simEmit('ActorKilled', { actor: aidOf(a), killer: aidOf(src), x: a.x, y: a.y });
  a.hp = 0; a.ghost = true; a.ghostAt = GT; a.poison = null; a.foe = null; a.reviveOffer = null;
  const look = gearSnapOf(a), body = SF.deathTransaction(a, GT, { x: a.x, y: a.y }); body.owner = a.aid;
  addEnt({ kind: 'corpse', allyBody: a.aid, name: a.name + "'s body", x: a.x, y: a.y, cont: body, expires: body.expires, gear: look, t0: GT, sect: a.sect || 0 });
  for (const e of ents) if (e.target === a) { e.target = null; if (e.kind === 'mon') e.state = 'return'; }
  log(`${a.name} has fallen${src && src.name ? ' to a ' + src.name : ''}. Her ghost waits by her body; bandages (Healing and Anatomy 80) or a resurrection spell can bring her back.`, '#ff8a6a'); sndAt('player.death', a, { gain: .8 });
}
/* back to life at 25 % health (the shared resurrection rule); the owner takes her gear back from her own body if it is in reach */
function allyResurrect(a, how, where) {
  if (!a.ghost) return; if (where) { a.x = where.x; a.y = where.y; }
  a.ghost = false; a.hp = Math.ceil(a.max * .25); a.stam = Math.ceil(a.dex * .2); a.reviveOffer = null;
  allyReclaim(a, 3);
  FX.push({ k: 'ring', x: a.x, y: a.y, c: '#fff2b0', t0: GT, dur: .8 }); log(`${a.name} returns to life (${how}).`, '#ffe08a'); sndAt('player.revive', a);
}
function allyReclaim(a, reach) {
  const body = allyBodyOf(a); if (!body || dist(body, a) > reach) return !!body;
  for (const it of body.cont.items.slice()) { const s = SF.ITEMS[it.id].slot; if (s && (!a.equip[s] || a.equip[s].id === 'garment')) { if (a.equip[s]) a.pack.items.push(a.equip[s]); a.equip[s] = it; } else a.pack.items.push(it); }
  body.cont.items = []; rmEnt(body); if (P.lootOpen === body) { closePanel(); P.lootOpen = null; } say(a, 'Got my gear back.'); return false;
}
function allyStep(a, tx, ty, dt) { const dx = tx - a.x, dy = ty - a.y, l = Math.hypot(dx, dy); if (l < .05 || a.rooted > GT) { a.speed = 0; return; } const s = Math.min(l, SF.WALK * MOVE_SCALE * dt * (a.slowUntil > GT ? 1 - SF.TRAP.slow : 1)), mv = sideStep(a, dx / l * s, dy / l * s, s, tx, ty); a.speed = mv / Math.max(dt, 1e-6); if (mv > 0) a.movedAt = GT; updateFacing(a, dx, dy); }
function allyTick(a, dt) {
  if (a.lunge) { a.lunge += dt / .2; if (a.lunge >= 1) a.lunge = 0; }
  if (a.ghost) { a.speed = 0;
    if (a.reviveOffer && a.reviveOffer.until > GT) return allyResurrect(a, 'a resurrection spell');
    if (GT - a.ghostAt > SF.ALLY_GHOST_WAIT) { const h = ents.find(e => e.kind === 'npc' && e.role === 'healer'); allyResurrect(a, 'restored by ' + (h ? h.name : 'a healer'), h ? { x: h.x + .8, y: h.y + .8 } : ALLY_POST); a.order = 'wait'; }
    return; }
  if (a.poison && GT >= a.poison.next) { a.poison.next = GT + SF.POISON_GAP; damageAlly(a, SF.POISON[a.poison.tier], null, 'poison'); if (a.poison && --a.poison.ticks <= 0) a.poison = null; if (a.ghost) return; }
  const fight = GT - (a.lastCombat || -99) < 6;
  if (GT - (a.lastHit || -99) > .75) a.stam = Math.min(a.dex, a.stam + (fight ? SF.STAM_REGEN_COMBAT : SF.STAM_REGEN) * dt);
  if (!fight && !a.poison) a.hp = Math.min(a.max, a.hp + .1 * dt);
  SF.swingTick(a.sw, GT, a.stam, weaponOfActor(a), dexOf(a), maxStamOf(a));
  // choose a foe: whatever she is already fighting, else (following) your armed target or anything after you or her
  let t = a.foe && alive(a.foe) && a.foe.kind === 'mon' && !a.foe.hidden && dist(a, a.foe) < 14 ? a.foe : null;
  if (!t && a.order === 'follow') { if (P.armed && P.sel && P.sel.kind === 'mon' && alive(P.sel) && dist(P.sel, a) < 10) t = P.sel;
    else { let bd = 8; t = null; ECOS.grid.query(a.x, a.y, 8, e => { if (e.kind === 'mon' && alive(e) && !e.hidden && (e.target === P || e.target === a)) { const dd = dist(e, a); if (dd < bd || (dd === bd && t && e.id < t.id)) { bd = dd; t = e; } } }); } }   // through the spatial index (v0.97), not every entity
  if (!t && a.order === 'wait') { let first = null; ECOS.grid.query(a.x, a.y, 6, e => { if (e.kind === 'mon' && alive(e) && e.target === a && dist(e, a) < 6 && (!first || e.id < first.id)) first = e; }); t = first; }
  a.foe = t;
  if (!t) { const b = allyBodyOf(a); if (b) { if (dist(a, b) > 1.2) allyStep(a, b.x, b.y, dt); else allyReclaim(a, 1.5); return; } }
  if (t) { const w = weaponOfActor(a); if (dist(a, t) > w.reach * .9 || !los(a, t)) allyStep(a, t.x, t.y, dt); else { a.speed = 0; faceToward(a, t.x, t.y); swingAt(a, t); } return; }
  if (a.order === 'follow' && !P.ghost) { if (dist(a, P) > 1.8) allyStep(a, P.x - .9, P.y + .9, dt); else a.speed = 0; if (dist(a, P) > 30) { a.x = P.x - .8; a.y = P.y + .8; } }
  else if (a.order === 'wait' && a.home && Math.hypot(a.home.x - a.x, a.home.y - a.y) > .6) allyStep(a, a.home.x, a.home.y, dt); else a.speed = 0;
}
function allyCommand(c) {
  const a = P.sel && isAlly(P.sel) ? P.sel : allyOf(); if (!a || a.ghost) return;
  if (c === 'follow') { a.order = 'follow'; say(a, 'Right behind you.'); }
  else { a.order = 'wait'; a.home = { x: a.x, y: a.y }; a.foe = null; say(a, 'I will hold here.'); }
}
function allySave() { const a = allyOf(); if (!a) return null; return { x: a.x, y: a.y, hp: a.hp, stam: a.stam, ghost: !!a.ghost, ghostLeft: a.ghost ? Math.max(0, SF.ALLY_GHOST_WAIT - (GT - a.ghostAt)) : undefined, order: a.order, poison: a.poison || null, skills: a.skills, equip: a.equip, pack: a.pack.items,
  body: (() => { const b = allyBodyOf(a); return b ? { x: b.x, y: b.y, items: b.cont.items, left: b.expires - GT, diedAgo: GT - b.cont.diedAt } : null; })() }; }
/* spawnTick (populations, camps, regions) lives in src/ecology.js since Living World phase 3 */
/* ---------- magic: prepare → hold → release lives in src/magic.js (castSlot, prepTick, releaseHeld, interruptPrep, TIMERS/at) ---------- */

/* ---------- abilities: bandage, consumables, hide, track, meditate ---------- */
/* ---------- First Aid: Healing with bandages (UO Second Age delays and thresholds, issue #3) ----------
   One application at a time, linked to its healer and patient from the first tap to completion. The bandage is spent only after
   validation; completion re-checks life state and reach and never pays out a different treatment. Damage to the healer slips. */
const FA_WORD = { heal: 'bandage', cure: 'cure', res: 'resurrection' };
function patientState(e) {
  if (e === P) return { ghost: !!P.ghost, poisoned: !!P.poison, hp: P.hp, max: SF.maxHp(P), isPlayer: true };
  if (isAlly(e) && !e.gone) return { ghost: !!e.ghost, poisoned: !!e.poison, hp: e.hp, max: e.max, isPlayer: true };
  if (e && e.kind === 'pet') return { pet: true };
  return null;
}
const patientName = e => e === P ? 'yourself' : e.name;
function firstAid(e) {
  if (P.ghost) return log('Ghosts cannot apply bandages.', '#ffb070');
  e = e || P; const self = e === P, st = patientState(e);
  if (!st) return log('Bandages treat you, an ally or a player ghost. Select one first.', '#ffb070');
  const c = SF.firstAidCheck(st, { self, dist: self ? 0 : dist(P, e), bandages: SF.count(P.pack, 'bandage'), busy: !!P.bandage });
  if (!c.ok) return log(c.reason, '#ffb070');
  if (!self && !los(P, e)) return log('You cannot reach your patient from here.', '#ffb070');
  if (!self) { const no = ghAidRefusal(e); if (no) return log(no, '#ffb070'); }   // owner 2026-12-17: a Greenhand tends no grey or red (src/greenhand.js)
  SF.removeQty(P.pack, 'bandage', 1); snd('item.bandage', { key: 'P' }); P.bandSeq = (P.bandSeq || 0) + 1;
  P.bandage = { id: P.bandSeq, e, kind: c.kind, self, t0: GT, t1: GT + c.time, slips: 0 };
  log(`You begin applying a ${FA_WORD[c.kind]} to ${patientName(e)} (${c.time} s).`, '#9fe0a8');
  save();
}
function firstAidOther() {
  const s = P.sel; if (s && s !== P && patientState(s)) return firstAid(s);
  const near = ents.filter(e => isAlly(e) && !e.gone && dist(e, P) <= SF.FIRST_AID.range).sort((a, b) => dist(a, P) - dist(b, P))[0];
  if (near) { P.sel = near; return firstAid(near); }
  log('Tap an ally or a player ghost, then press Bandage other.', '#ffb070');
}
function slipBandage(src) { if (!P.bandage) return; P.bandage.slips++; floater(P.x, P.y, 'fingers slip', '#ffcf7a'); if (P.bandage.slips === 1) log('Your fingers slip!', '#ffcf7a'); }
function finishFirstAid() {
  const b = P.bandage; P.bandage = null; P.bandDone = b.id; const e = b.e, who = patientName(e);
  const st = e && !e.gone ? patientState(e) : null;
  const out = (m, c) => { log(m, c || '#ffb070'); save(); return m; };
  if (!st) return out('Your patient is gone; the bandage is wasted.');
  if (!b.self && (dist(P, e) > SF.FIRST_AID.range || !los(P, e))) { floater(P.x, P.y, 'out of reach', '#ffb070'); return out(`${cap1(who)} moved out of reach; the ${FA_WORD[b.kind]} is wasted.`); }
  const now = SF.firstAidKind(st);
  if (now !== b.kind) return out(b.kind === 'res' ? `${cap1(who)} is no longer a ghost.` : now === 'res' ? `${cap1(who)} died before you finished.` : now === 'cure' ? `${cap1(who)} was poisoned before you finished; this bandage was for wounds.` : now === 'heal' ? `The poison is already gone; this bandage was for poison.` : `${cap1(who)} no longer needs treatment.`);
  questEvent({ type: 'bandage', kind: b.kind });   // a treatment carried through counts for Brother Cael's quest, whatever the dice say
  const real = b.kind !== 'heal', heal = real ? svReal('healing') : sv('healing'), ana = real ? svReal('anatomy') : sv('anatomy');   // cure and resurrection: the 60/60 and 80/80 thresholds read real skill
  const r = SF.firstAidResolve({ kind: b.kind, heal, ana, slips: b.slips, missing: st.max - st.hp }, R);
  if (r.chance > 0) { skillCheck('healing', 0, 120); skillCheck('anatomy', 0, 120); }    // each real treatment teaches (a sure heal still teaches up to 100.0); one the healer cannot attempt does not
  const sl = b.slips ? ` (${b.slips} slip${b.slips > 1 ? 's' : ''})` : '';
  if (b.kind === 'heal') {
    if (!r.success) { floater(e.x, e.y, 'no effect', '#c8c8c8'); return out(`You fail to heal ${who}${sl}.`); }
    r.amount = Math.max(1, Math.round(r.amount * SF.PROC.healMul(e, GT))); e.hp = Math.min(st.max, e.hp + r.amount); floater(e.x, e.y, '+' + r.amount, '#7ee08a'); FX.push({ k: 'heal', x: e.x, y: e.y, t0: GT, dur: .8 });
    return out(r.note === 'barely' ? `You apply the bandage, but it barely helps${sl}.` : `You heal ${who === 'yourself' ? 'yourself' : who} for ${r.amount} HP${sl}.`, '#7ee08a');
  }
  if (b.kind === 'cure') {
    if (r.note === 'unskilled') return out('Curing poison needs 60 Healing and 60 Anatomy. The bandage does nothing.');
    if (!r.success) { floater(e.x, e.y, 'cure fails', '#c8c8c8'); return out(`You fail to cure the poison${sl}.`); }
    e.poison = null; if (e === P) P.poisonImmune = GT + 1; floater(e.x, e.y, 'cured', '#7ee08a'); VFX.drink(e, '#6fc070'); return out(`You cure ${who === 'yourself' ? 'yourself' : who} of poison${sl}.`, '#7ee08a');
  }
  if (r.note === 'unskilled') return out('Resurrection needs 80 Healing and 80 Anatomy. The ghost stays a ghost.');
  if (!r.success) { floater(e.x, e.y, 'fails', '#c8c8c8'); return out(`You fail to bring ${who} back${sl}.`); }
  allyResurrect(e, 'your bandages'); save(); return 'res';
}
function bandageTick() {
  const b = P.bandage; if (!b) return;
  if (P.ghost) { P.bandage = null; return; }
  if (GT >= b.t1) finishFirstAid();
}
/* persisted with the save so a reload can neither lose nor repeat an application */
function bandageSave() { const b = P.bandage; if (!b) return null; return { id: b.id, pid: b.self ? 'P' : b.e.aid, kind: b.kind, self: b.self, left: Math.max(0, b.t1 - GT), dur: b.t1 - b.t0, slips: b.slips }; }
function bandageLoad(s) {
  if (!s || s.id <= (P.bandDone || 0)) return;                                       // already completed before this save: never twice
  const e = s.pid === 'P' ? P : ents.find(x => isAlly(x) && x.aid === s.pid); if (!e) { P.bandDone = s.id; return; }
  P.bandage = { id: s.id, e, kind: s.kind, self: s.self, t0: GT - (s.dur - s.left), t1: GT + s.left, slips: s.slips || 0 };
}
/* active Anatomy: a read of a living target's strength and dexterity, and stamina from 80 */
function anatomyCheck() {
  const t = P.sel; if (!t || !(t === P || fighterAlive(t)) || !(t === P || t.kind === 'mon' || t.kind === 'pet' || isAlly(t))) return log('Select a living creature or person for Anatomy.', '#ffb070');
  if (t !== P && (dist(t, P) > 8 || !los(P, t))) return log('Move closer to study them.', '#ffb070');
  const d = t.type ? MON[t.type] : null, x = d ? monT2A(d) : null;
  const tv = t === P || isAlly(t) ? { str: t.str, dex: t.dex, stam: t.stam, maxStam: t.dex } : { str: x.str, dex: x.dex, stam: stamOf(t), maxStam: x.dex };
  skillCheck('anatomy', 0, 100); const ana = sv('anatomy');
  const r = SF.anatomyRead(ana, tv);
  log(`${t === P ? 'You look' : cap1(t.name || 'it') + ' looks'} ${r.strWord} (STR ${r.str[0]}–${r.str[1]}) and ${r.dexWord} (DEX ${r.dex[0]}–${r.dex[1]})${r.stam ? `, stamina ${r.stam[0]}/${r.stam[1]}` : ''}.`, '#e8d8b0');
}
/* the colour a draught gives off (VFX.drink) */
const SF_DRINK = c => c.heal ? '#d8584a' : c.cure ? '#d89a3a' : c.mana ? '#5a86d8' : c.stam ? '#d8c04a' : c.night ? '#c8c8e8' : c.stat === 'str' ? '#e8e0d0' : '#6ab0c8';
function useConsumable(id, uid) {
  const c = SF.CONSUMABLES[id]; if (P.ghost) return; if (!SF.count(P.pack, id)) return log('You have no ' + SF.ITEMS[id].n.toLowerCase() + '.', '#ffb070');
  P.cd = P.cd || {}; if (GT < (P.consumeGap || 0)) return log('Too soon after your last consumable.');
  if (GT < (P.cd[c.fam] || 0)) return log(c.n + ' is on cooldown (' + Math.ceil(P.cd[c.fam] - GT) + ' s).');
  if (c.blast) { AIM = { kind: 'flask', r: c.radius, range: 9, fn: pt => throwFlask(pt, id) }; log('Tap the ground to throw the ' + c.n.toLowerCase() + '.'); return; }
  /* CRAFT-09 (src/alchemy.js): the drink comes from one stack (the one chosen, else the last), and its quality is read from it */
  const it = SF.ALCH.pickDose(P.pack, id, uid), mul = SF.ALCH.mult(it, c);
  if (c.cure && SF.ALCH.cureOf(c, P.poison) === 'weak') return log(SF.ALCH.WEAK, '#ffb070');
  SF.ALCH.spendDose(P.pack, it); P.consumeGap = GT + SF.CONSUME_GAP; P.cd[c.fam] = GT + c.cd; snd('item.drink', { key: 'P' }); VFX.drink(P, SF_DRINK(c));
  if (c.heal) { const b = P.hp; P.hp = Math.min(SF.maxHp(P), P.hp + c.heal * mul * SF.PROC.healMul(P, GT)); floater(P.x, P.y, '+' + Math.round(P.hp - b), '#7ee08a'); }
  if (c.stam) P.stam = Math.min(SF.maxStam(P), P.stam + c.stam * mul); if (c.mana) P.mana = Math.min(SF.maxMana(P), P.mana + c.mana * mul); if (c.cure && P.poison) { P.poison = null; log('The antidote clears the poison.'); }
  if (c.stat) { applyStats(P, [c.stat], c.amt, GT + c.dur); log('You feel ' + (c.stat === 'str' ? 'stronger' : 'quicker') + ' (+' + c.amt + ' for ' + c.dur + ' s).', '#9fe8ff'); }   // one strongest boon per stat (MG.applyStatMod): never stacks with a spell
  if (c.night) { const g = mgOf(P); g.night = Math.max(g.night || 0, GT + c.night); floater(P.x, P.y, 'night sight', '#fff0a0'); }
}
function throwFlask(pt, id) {
  id = id || 'cinder'; const c = SF.CONSUMABLES[id]; P.cd = P.cd || {};
  if (P.ghost) { AIM = null; return; }
  if (Math.hypot(pt.x - P.x, pt.y - P.y) > 9) return log('Too far to throw.');
  /* the flask is committed on release (SF-QA-008): the pack, the gap and the cooldown are checked again, and the item must really leave the pack before anything is scheduled */
  AIM = null;
  if (GT < (P.consumeGap || 0)) return log('Too soon after your last consumable.');
  if (GT < (P.cd.flask || 0)) return log(c.n + ' is on cooldown (' + Math.ceil(P.cd.flask - GT) + ' s).');
  if (!SF.count(P.pack, id) || !SF.removeQty(P.pack, id, 1)) return log('You no longer have the ' + c.n.toLowerCase() + '.', '#ffb070');
  P.consumeGap = GT + SF.CONSUME_GAP; P.cd.flask = GT + c.cd;
  const f = { k: 'flask', sx: P.x, sy: P.y, x: pt.x, y: pt.y, r: c.radius, t0: GT, until: GT + c.fuse + .5 }; EFX.push(f);
  at(c.fuse, () => { FX.push({ k: 'boom', x: pt.x, y: pt.y, r: c.radius, t0: GT, dur: .5 }); sndAt('combat.blast', pt); const dmg = c.blast + Math.round(5 * sv('alchemy') / 100); for (const m of ents.slice()) if (m.kind === 'mon' && alive(m) && Math.hypot(m.x - pt.x, m.y - pt.y) <= c.radius) damageMon(m, dmg, 'phys', P, { area: 1 }); if (Math.hypot(P.x - pt.x, P.y - pt.y) <= c.radius) damagePlayer(Math.round(dmg / 2), null, 'phys', { area: 1 }); });
}
function eat(id, uid) { const pz = uid ? findU(P.pack, uid) : P.pack.items.find(i => i.id === id && !i.poison) || P.pack.items.find(i => i.id === id && !eqTainted(i)); if (!uid && !pz && P.pack.items.some(i => i.id === id)) return log('Only tainted ' + SF.ITEMS[id].n.toLowerCase() + ' is left. Eat it from your backpack if you mean to.', '#ffb070'); if (!pz || pz.id !== id) return;   /* uid: the very stack chosen in the backpack (v0.61.3); none (the hotbar or a key): clean food only (controls C7: a shortcut never picks a stack you know is tainted) */ const lvl = pz.poison || 0; if (pz.qty > 1) { pz.qty--; P.pack.ver++; } else { P.pack.items.splice(P.pack.items.indexOf(pz), 1); P.pack.ver++; }
  if (lvl) { applyPoison(P, Math.min(4, lvl)); log('The food tastes strange…', '#7be07b'); } snd('item.eat', { key: 'P' }); P.fed = GT + SF.fedFor(pz); log('You eat. Out of combat you recover health faster for 5 minutes.', '#7ee08a'); }
function hide() {
  if (P.ghost || P.hidden) return; if (cdLeft('hide') > 0) return log('You must wait to perform another action (' + Math.ceil(cdLeft('hide')) + ' s).');
  if (ents.some(e => e.kind === 'mon' && alive(e) && e.target === P && dist(e, P) <= 2 && los(e, P))) return log('You can\'t seem to hide right now.', '#ffb070');
  if (P.meditating) { P.meditating = null; log('You lose your focus.'); }
  P.task = { kind: 'hide', label: 'Hiding', t0: GT, t1: GT + .7, still: true, x0: P.x, y0: P.y };
}
function finishHide() {
  skillDelay('hide', 10); const ok = skillCheck('hiding', 0, 100) || gq('HD1').s === 'active' && gqStep('HD1') < 1;   // Hiding: a check across 0–100 (classic), 10 s between attempts; Nell's first lesson (HD1) works, as Wendel's kindling catches
  if (!ok) return log('You can\'t seem to hide here.', '#a8a8a8');
  P.hidden = true; VFX.hide(P); questEvent({ type: 'hide' }); P.stepBudget = 0; P.stepAcc = 0; P.stealthUsed = false; log('You have hidden yourself well. Moving reveals you unless you use Stealth; attacking, casting and most skills reveal you.', '#9fd0ff');
  for (const m of ents) if (m.target === P) { m.target = null; m.state = 'return'; }
}
function reveal(msg) { if (!P.hidden) return; P.hidden = false; P.stepBudget = 0; log(msg || 'You are revealed.', '#ffb070'); }
/* Tracking: choose animals, monsters or people, then one of them; an arrow follows that trail until it goes cold */
function track() { if (P.ghost) return; if (cdLeft('track') > 0) return log('You must wait to track again (' + Math.ceil(cdLeft('track')) + ' s).'); openPanel('track'); }
function trackKind(e) { if (e.kind === 'npc' || isAlly(e)) return 'people'; if (e.kind !== 'mon' || !alive(e)) return null; return SPECIES_CLASS[e.type] === 'animal' ? 'animals' : HUMANOID[e.type] ? 'people' : 'monsters'; }
function trackList(kind) { const range = SF.SK.trackRange(sv('tracking')); return ents.filter(e => e !== P && !e.gone && trackKind(e) === kind && dist(e, P) <= range).sort((a, b) => dist(a, P) - dist(b, P)).slice(0, 8); }
function trackStart(kind) {
  skillDelay('track', 10); useAbilityReveal('track');
  if (!skillCheck('tracking', 0, 100)) { closePanel(); return log('You see no evidence of those in the area.', '#a8a8a8'); }
  TRACKUI = { kind, list: trackList(kind) }; if (!TRACKUI.list.length) { closePanel(); return log('You see no evidence of those in the area.'); } renderPanel();
}
function trackFollow(e) { P.trackT = { e, until: GT + 90, range: SF.SK.trackRange(sv('tracking')) * 1.5 }; closePanel(); log(`You find the trail of ${e.name || (MON[e.type] || {}).n || 'someone'}.`, '#9fd0ff'); trackUpdate(); }
function trackUpdate() {
  const t = P.trackT; if (!t) { if (TRACKS && TRACKS.follow) TRACKS = null; return; }
  const e = t.e, d = !e.gone && !e.dead ? dist(e, P) : 1e9;
  if (d > t.range || GT > t.until) { P.trackT = null; TRACKS = null; return log('The trail goes cold.', '#a8a8a8'); }
  const sx = (e.x - P.x) - (e.y - P.y), sy = ((e.x - P.x) + (e.y - P.y)) * .5, a = Math.atan2(sy, sx) * 180 / Math.PI;
  TRACKS = { follow: true, until: GT + 1, list: [{ bearing: a + 90, label: `${e.name || (MON[e.type] || {}).n} · ${Math.round(d)} m` }] };
}
let TRACKUI = null;
/* Meditation: passive regeneration always; active meditation is a check against how empty you are (see SF.SK.manaRegen) */
function meditate() {
  if (P.ghost) return; if (P.mana >= SF.maxMana(P)) return log('You are at peace.');
  if (cdLeft('meditate') > 0) return log('You must wait to meditate again (' + Math.ceil(cdLeft('meditate')) + ' s).');
  if (GT - (P.lastHit || -99) < SF.MEDITATE_DELAY) return log('You cannot focus your concentration under fire.', '#ffb070');
  if (P.equip.weapon || P.equip.shield) return log('You cannot meditate with anything in your hands.', '#ffb070');
  skillDelay('meditate', SF.SK.MED.delay); useAbilityReveal('meditate');
  const pct = P.mana / SF.maxMana(P) * 100, w = SF.SK.medWindow(pct);
  if (!skillCheck('meditation', w[0], w[1])) return log('You cannot focus your concentration.', '#a8a8a8');
  if (SF.EQ.effective(P).med >= SF.SK.MED.armorBlocks) return log('Regenerative forces cannot penetrate your armor.', '#ffb070');
  P.meditating = { t0: GT, gained: 0 }; log('You enter a meditative trance. Moving or acting stops it.', '#9fd0ff');
}
/* the hotbar: 12 positions (the server's HOTBAR_SLOTS), four pages of three on the round bar (controls stage 1; saves from before
   kept 9, the rest arrive empty). Filling is idempotent and never moves or drops a slot. */
const HOTBAR_SLOTS = 12, HOTBAR_PAGES = HOTBAR_SLOTS / 3;
const HOTBAR_BARS = 4, HOTBAR_ALL = HOTBAR_SLOTS * HOTBAR_BARS;   // the main bar (P.hotbar[0..11]) and up to three more bars of twelve (src/actionbar.js; [12..47]), all kept by the server
function hotbarFill(c) { if (!Array.isArray(c.hotbar)) c.hotbar = []; while (c.hotbar.length < HOTBAR_ALL) c.hotbar.push(null); return c.hotbar; }
function useSlot(i) { const s = P.hotbar[i]; if (!s) { openPanel('bag'); return; } return useEntry(s); }
function useEntry(s) {   // one hotbar-style entry {k, id}: also what a bound key runs (src/keys.js)
  if (s.k === 'eq') return eqRunEntry(s);   // controls C7: this very item (src/equipslots.js)
  if (s.k === 'spell') return castSlot(s.id);
  if (s.k === 'act' && ABIL[s.id]) return ABIL[s.id].fn();
  if (s.k === 'act') return ({ hide, track, meditate, brace: () => log('Braced Guard is retired: Anniabreen has no pressed combat abilities (Weapon System V1.1). Parries and Riposte happen on their own.', '#ffb070') }[s.id] || (() => { }))();
  if (s.k === 'item') { if (s.id === 'bandage') return firstAid(P); if (SF.CONSUMABLES[s.id]) return useConsumable(s.id); if (SF.ITEMS[s.id].use === 'eat') return eat(s.id); }
}
function slotLabel(s) { if (!s) return ['+', 'empty']; if (s.k === 'eq') { const f = eqFind(s.ref); return [f.it ? SF.itemName(f.it) : (SF.ITEMS[s.id] || { n: '?' }).n, f.where === 'equip' ? 'worn' : f.where === 'pack' ? '' : 'missing']; } if (s.k === 'spell') return [SF.SPELL[s.id].n, SF.SPELL[s.id].mp + ' mp']; if (s.k === 'act') return [ABIL[s.id] ? ABIL[s.id].n : ({ hide: 'Hide', track: 'Track', meditate: 'Meditate', brace: 'Brace' }[s.id] || (actionOfBar(s) || { n: s.id }).n), ABIL[s.id] && ABIL[s.id].cd && P.cdA && P.cdA[s.id] > GT ? Math.ceil(P.cdA[s.id] - GT) + 's' : '']; return [s.id === 'bandage' ? 'Bandage self' : SF.ITEMS[s.id].n.replace('Healing draught', 'Draught'), '×' + SF.count(P.pack, s.id)]; }

/* ---------- world interaction: gather, skin, fish, loot, NPCs, shrines, stations ---------- */
function nodeAt(x, y) { const t = tAt(x, y); return NODE[t] ? { kind: 'node', x, y, t, skill: NODE[t], name: NODE_NAME[t] } : abMineNode(x, y, t); }   // v0.77: the King's Mine is mined UO-style, mountain and floor (src/abeerdoom.js)
function nearestStation(kinds) { let best = null, bd = 9; for (const s of STATIONS) if (kinds.includes(s.k) && (!s.home || fnStationOk(s))) { const d = Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y); if (d < bd) { bd = d; best = s; } } return bd <= 2.2 ? best : null; }
/* a keeper you have dealt with stays your selection, so a smith who bought iron and stepped to the anvil got the shop again at every
   Interact. Once their window has been open, a station nearer than they are comes first; a tap on them makes them the choice again */
let SERVED = null;   // whom you dealt with last
/* beside a fire, a forge or a bench: it comes before water nobody chose, so a catch can be cooked at the campfire you lit on the shore */
const atStation = () => !!nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']);
function stationFirst(n) {
  if (!SERVED || SERVED !== n) return false;
  const s = nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']); return !!s && Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) < dist(n, P);
}
/* your own body beside you with things still in it comes before all else E could mean: fallen at a locked chest, a lever or a
   station, the key went to the chest ("You need lockpicks") while the picks lay in the body. Another body chosen by hand stays chosen. */
function ownBodyNear() {
  if (P.sel && P.sel.kind === 'corpse' && !P.sel.gone && dist(P.sel, P) <= 2) return null;
  let best = null, bd = 2; for (const e of ents) if (e.kind === 'corpse' && e.mine && !e.gone && !e.pile && (e.full || (e.cont && e.cont.items.length))) { const d = dist(e, P); if (d <= bd) { bd = d; best = e; } }
  return best;
}
function interact() {
  if (AIM) { AIM = null; return; }
  if (P.ghost) { const r = nearestRes(); if (r && Math.hypot(r.x - P.x, r.y - P.y) <= 2.5) return resurrect(); return log('Walk to a shrine or healer to be restored. Follow the golden arrow.'); }
  { const b = ownBodyNear(); if (b) { P.sel = b; return openCorpse(b); } }
  if (nearBeacon()) return useBeacon();
  if (annInteract()) return;
  if (typeof shipInteract === 'function' && !shipFishing() && shipInteract()) return;   // player ships: board, the hold, go ashore (src/ships.js)
  const dr = nearDoor(); if (dr && !nearerThanDoor(dr, doorDist(dr))) return useDoor(dr);
  if (interactExtra()) return;
  const sel = P.sel;
  if (sel && sel.kind === 'corpse' && dist(sel, P) <= 2) return openCorpse(sel);
  if (sel && sel.kind === 'npc' && dist(sel, P) <= 2.5 && !stationFirst(sel) && !errandHere(sel)) return talk(sel);
  if (sel && sel.kind === 'node' && !(sel.auto && atStation()) && !(sel.auto && ents.some(e => !e.gone && (e.kind === 'npc' || e.kind === 'corpse') && dist(e, P) <= 2))) { const d = Math.hypot(sel.x + .5 - P.x, sel.y + .5 - P.y); if (d <= (sel.skill === 'fishing' ? 8 : 2)) return startGather(sel); }   // out of reach: fall through to what is next to you
  /* the errand's own person, in reach, before whoever stands nearer: beside Hale the watch answered instead, beside Tobias his forge opened */
  { const n = errandPerson(); if (n) { P.sel = n; return talk(n); } }
  // nearest thing in reach
  const near = ents.filter(e => !e.gone && !drillBody(e) && ((e.kind === 'corpse' && dist(e, P) <= 2) || (e.kind === 'npc' && dist(e, P) <= 2.5))).sort((a, b) => dist(a, P) - dist(b, P))[0];
  const stn0 = nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']);
  if (near && !errandHere(near) && !(stn0 && near.kind === 'npc' && Math.hypot(stn0.x + .5 - P.x, stn0.y + .5 - P.y) < dist(near, P))) { P.sel = near; return near.kind === 'corpse' ? openCorpse(near) : talk(near); }
  for (const s of SHRINES) if (Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) <= 2.2) { P.bound = s.id; log('Your soul is bound to the ' + s.n + '.', '#ffe08a'); return; }
  const st = nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']); if (st) return openCraft(st.k, !!st.home);
  if (typeof fnStationRefused === 'function' && fnStationRefused()) return;   // SBX-1b: someone else's house station
  { const n = errandNode(); if (n) { P.sel = n; return startGather(n); } }   // what the errand asks for, before a nearer tree or crop
  for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const n = nodeAt(Math.floor(P.x) + dx, Math.floor(P.y) + dy); if (n && n.skill !== 'fishing' && Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) <= 2) { P.sel = n; return startGather(n); } }
  for (let r = 1; r <= 7; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = Math.floor(P.x + Math.cos(a) * r), y = Math.floor(P.y + Math.sin(a) * r); if (fishWater(x, y) && SF.count(P.pack, 'rod')) { const n = { kind: 'node', x, y, t: T.WA, skill: 'fishing', name: 'fishing water', auto: true }; P.sel = n; return startGather(n); } }   // auto: water nobody chose, so a ferryman beside you comes before it next time
  if (sel && sel.kind === 'node') return log('Move closer to the ' + (sel.skill === 'mining' || sel.skill === 'lumberjacking' ? nodeLabel(sel) : sel.name) + '.');
  log(nothingHere());
}
/* QA-21 (QA PR #708): How to play reads the keys the player has now and the rules' own numbers, never a copy of old ones */
function helpKeys() {
  const k = (id, def) => { const v = typeof kbKeyOf === 'function' ? kbKeyOf(id, def) : def; return v ? (typeof kbLabel === 'function' ? kbLabel(v) : v.toUpperCase()) : 'unbound'; };
  return `Keyboard and mouse: WASD/arrows move, or hold the right mouse button to walk toward the pointer; ${esc(k('mv:sprint', 'shift'))} runs. A selected target has a ring at its feet; the one you are attacking is outlined in red. Keys: ${esc(k('act:arm', ' '))} attack, ${esc(k('act:war', 'tab'))} war or peace, ${esc(k('act:cycle', 'q'))} / ${esc(k('tgt:prevhostile', 'shift+q'))} next / previous hostile and ${esc(k('tgt:nextperson', 'shift+e'))} next person (selects only), ${esc(k('tgt:current', 't'))} releases a held spell on the selection, ${esc(k('tgt:last', 'g'))} on your last target (or selects it), ${esc(k('tgt:self', 'shift+g'))} on yourself, Enter chat, ${esc(k('act:interact', 'e'))} interact (the target card's own button acts on that target only), ${esc(k('act:firstaid', 'f'))} bandage self, ${esc(k('slot:1', '1'))} to ${esc(k('slot:' + HOTBAR_SLOTS, '='))} action bar slots, Esc lets a held spell go, then cancels. Windows: ${esc(k('ui:character', 'c'))} character, ${esc(k('ui:bag', 'b'))} backpack, ${esc(k('ui:journal', 'l'))} journal, ${esc(k('ui:spells', 'p'))} spellbook, ${esc(k('ui:skills', 'k'))} skills, ${esc(k('ui:map', 'm'))} map, ${esc(k('ui:menu', 'o'))} options. Options &gt; Controls lets you give any spell, ability or slot its own key.`;
}
/* QA-19 (QA PR #708): the target card's own button (Talk / Trade / Bank / Loot / Mine / Fish…) acts on that target and nothing else.
   E (interact above) stays contextual. Out of reach or out of sight it says so: it never falls through to a door, a shrine, a chest,
   a station or the nearest node. Reaches are the contextual ones (2.5 m a person, 2 m remains, 2 m a node, 8 m fishing water). */
/* water you could cast into from where you stand: upstairs there is none, only the open sea its pocket lies in */
const fishWater = (x, y) => tAt(x, y) === T.WA && !storeyOf(P.x, P.y);
function tgtActReach(t) { return t.kind === 'npc' ? 2.5 : t.kind === 'corpse' ? 2 : t.kind === 'node' ? (t.skill === 'fishing' ? 8 : 2) : 0; }
function tgtActDist(t) { return t.kind === 'node' ? Math.hypot(t.x + .5 - P.x, t.y + .5 - P.y) : dist(t, P); }
function tgtActName(t) { return t.kind === 'node' ? (t.skill === 'mining' || t.skill === 'lumberjacking' ? nodeLabel(t) : t.name) : String(t.name || 'them').split(',')[0]; }
function tgtActRefusal(t) {   // null when the target is one this button may act on now, otherwise what the player is told
  if (!t || t === P || t.gone || !tgtActReach(t)) return 'Select someone or something first.';
  const nm = tgtActName(t);
  if (t.kind === 'npc' && (t.dead || t.ghost && !t.adv)) return 'There is no one there to talk to.';
  if (tgtActDist(t) > tgtActReach(t)) return t.kind === 'npc' ? `Walk up to ${nm} first.` : t.kind === 'corpse' ? 'Walk next to the remains to loot them.' : 'Move closer to the ' + nm + '.';
  if (t.kind === 'npc' && !los(P, t)) return `You cannot see ${nm} from here.`;   // remains check sight in lootGuard; a node is a rock, tree or water
  return null;
}
function targetAction(t) {
  if (!P) return; t = t || P.sel;
  if (AIM) AIM = null;   // the button press replaces a pending ground aim, as E does
  const no = tgtActRefusal(t); if (no) return log(no, '#ffb070');
  if (t.kind === 'npc') return talk(t);
  if (t.kind === 'corpse') return openCorpse(t);
  if (t.kind === 'node') { if (P.ghost) return; return startGather(t); }
}
/* is something other than the door the more likely intent? explicit selection in reach, or anything usable nearer.
   An open door waits for whoever and whatever is in reach on your side of it (E beside a shopkeeper kept swinging their door shut);
   from the doorstep, or within a metre of the doorway, only what is nearer than the door comes first, so it still closes and opens. In the
   doorway itself you cannot shut it (Interact beside a keeper by their door only said that something stood in the doorway), so it waits */
const inDoorway = d => !!d.col && P.x + .3 > d.col[0] && P.x - .3 < d.col[2] && P.y + .3 > d.col[1] && P.y - .3 < d.col[3];
function doorYields(d, dd, x, y) { return d.open && (inDoorway(d) || (dd > 1 && (d.axis === 'z' ? (x - d.x) * (P.x - d.x) > 0 : (y - d.y) * (P.y - d.y) > 0))) ? 9 : dd; }
/* the shut door the golden arrow leads through: Interact beside it opens it, whoever stands by it (the barracks' watch stands a step from theirs) */
function wayDoorShut(d) { if (!d || d.open || P.ghost) return false; const o = questObjective(), v = o && !o.way && o.at && Number.isFinite(o.at.x) && arrowVia(o.at.kind ? o.at.x : o.at.x + .5, o.at.kind ? o.at.y : o.at.y + .5); return !!v && v.door === d; }
/* somebody you have dealt with already stays selected when their window closes: from then on they come before a door only when they are nearer than
   it. A buyer at a shut shop door got the shop again at every press, for as long as they pressed (2026-12-29). Picking them anew clears it (SERVED) */
const doorAfter = (n, d, dd) => !!d && SERVED === n && dist(n, P) > doorYields(d, dd, n.x, n.y);
function nearerThanDoor(dr, dd) {
  const sel = P.sel; if (sel && ((sel.kind === 'corpse' && dist(sel, P) <= 2) || (sel.kind === 'npc' && dist(sel, P) <= 2.5 && !doorAfter(sel, dr, dd)) || (sel.kind === 'node' && Math.hypot(sel.x + .5 - P.x, sel.y + .5 - P.y) <= 2))) return true;
  if (wayDoorShut(dr)) return false;
  for (const e of ents) if (!e.gone && !drillBody(e) && ((e.kind === 'corpse' && dist(e, P) <= 2) || (e.kind === 'npc' && dist(e, P) <= 2.5)) && dist(e, P) <= doorYields(dr, dd, e.x, e.y)) return true;   // ties go to the person or object
  for (const c of CHESTS.values()) { const d = Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y); if (d <= 2 && d <= doorYields(dr, dd, c.x + .5, c.y + .5)) return true; }
  for (const st of STATIONS) { const d = Math.hypot(st.x + .5 - P.x, st.y + .5 - P.y); if (d <= 2.2 && d <= doorYields(dr, dd, st.x + .5, st.y + .5)) return true; }
  return false;
}
function startGather(n) {
  if (P.ghost) return; const tl = gatherTool(n);
  if (!tl.ok) return log('You need a ' + SF.ITEMS[tl.id].n.toLowerCase() + '.', '#ffb070');
  if (n.skill !== 'fishing') { const tier = nodeTier(n.x, n.y), nm = nodeLabel(n); if (n.skill !== 'forage' && sv(n.skill) < SF.NODE_TIER_MIN[tier]) return log(`This ${nm} is grade ${tier + 1}; it needs ${SF.SKILL[n.skill].n} ${SF.NODE_TIER_MIN[tier]}.`, '#ffb070'); if (nodeStock(n.x, n.y).n <= 0) return log('This ' + nm + ' is exhausted for now.'); }
  if (overweight()) return log('You are carrying too much.', '#ffb070');
  const bk = bankOf(n.skill, n.x, n.y); if (bk && bk.n <= 0) return log(bankDryNote(n.skill, bk), '#ffb070');   // the 8 m square is worked out (SF.BANK)
  P.task = { kind: 'gather', node: n, label: n.skill === 'forage' ? 'Foraging' : n.skill === 'fishing' && typeof dsDeep === 'function' && dsDeep(n.x, n.y) ? 'Deep-sea fishing' : SF.SKILL[n.skill].n, t0: GT, t1: GT + SF.GATHER_TIME[n.skill], still: true, x0: P.x, y0: P.y }; faceToward(P, n.x + .5, n.y + .5);
  if (n.skill === 'fishing') snd('fish.cast', { key: 'P' });   // the committed cast
}
function fishCheck(diff) { const ch = SF.opposed(sv('fishing'), diff), ok = R() < ch; skillUse('fishing', ch, ok, null, SF.SK.HARVEST.common); return ok; }
function finishGather(n) {
  if (n.skill === 'mining' || n.skill === 'lumberjacking') return finishStroke(n);
  const sk = n.skill, sea = sk === 'fishing' && typeof dsDeep === 'function' && dsDeep(n.x, n.y), tier = sea ? SF_DEEPSEA.TIER : sk === 'fishing' ? (Math.hypot(n.x - 92, n.y - 300) < 120 ? 0 : 1) : nodeTier(n.x, n.y), diff = SF.NODE_TIER_DIFF[tier];   // UOR-6d: deep water is the third grade (src/deepsea.js)
  const fbk = sk === 'fishing' ? bankOf('fishing', n.x, n.y) : null; if (fbk && fbk.n <= 0) return log(bankDryNote('fishing', fbk), '#ffb070');
  if (sk === 'fishing') { const rod = findTool('rod'); if (!rod) return log('You need a fishing rod.', '#ffb070'); if (spendTool(rod)) log('Your fishing rod snaps.', '#ff6a5a'); }
  if (sk === 'fishing' && !fishCheck(diff)) { log('Nothing bites.'); return again(); }   // forage: picking reagents takes no skill in the Second Age
  if (fbk) SF.bankTake(fbk, GT, SF.bankRefill('fishing', R, 0));   // a bite takes from these waters' bank (SF.BANK)
  if (sea) { dsCatch(n); return again(); }   // UOR-6d: the deep sea's own catch
  if (sk === 'fishing') { give('fish', 1, tier ? { q: tier } : null); simEmit('ResourceGathered', { actor: aidOf(P), skill: sk, item: 'fish', qty: 1, x: n.x, y: n.y }); log('You land a brine perch.'); questEvent({ type: 'harvest', skill: 'fishing', mat: null, qty: 1 }); snd('fish.catch', { key: 'P' }); return again(); }
  const st = nodeStock(n.x, n.y); st.n--; if (st.n <= 0) st.t = GT + 300;
  const out = NODE_OUT[n.t]; const q = sk === 'forage' ? 1 + (tier >= 2 ? 1 : 0) : 1; give(out, q, tier ? { q: tier } : null); simEmit('ResourceGathered', { actor: aidOf(P), skill: sk, item: out, qty: q, node: n.y * W + n.x, x: n.x, y: n.y });
  if (sk === 'mining' && R() < .12) give('ironshard', 2);
  log(`You gather ${q} ${SF.ITEMS[out].n.toLowerCase()}${tier ? ' (grade ' + (tier + 1) + ')' : ''}.`); sndAt('gather.forage', { x: n.x + .5, y: n.y + .5 });
  if (st.n <= 0) { log('The ' + n.name + ' is exhausted.'); return; }
  again();
  function again() { at(.15, () => { if (!P.task && !P.ghost && P.sel === n && Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) <= (sk === 'fishing' ? 8 : 2) && !overweight() && P.speed < .1) startGather(n); }); }
}
/* carving a corpse: any blade does it and it takes no skill (the Second Age had no Skinning skill); hides, meat, sinew and bone as before */
const carveBlade = () => { const w = P.equip.weapon && SF.weaponOf(P.equip.weapon); return (findTool('knife') || SF.count(P.pack, 'knife') || SF.count(P.pack, 'dagger') || (w && (w.skill === 'swordsmanship' || w.skill === 'fencing'))) ? true : false; };
/* every physical loot or carve step goes through here (v0.106): alive, the body still there, in reach, in sight. A ghost touches nothing. */
function lootGuard(c, reach, quiet) {
  const no = (m, close) => { if (close && P.lootOpen) { closePanel(); P.lootOpen = null; } if (!quiet) log(m, '#ffb070'); return false; };
  if (P.ghost) return no('You are a ghost: your hands pass through the remains.', true);
  if (!c || c.gone || (c.kind === 'corpse' && GT > c.expires)) return no('The remains are gone.', true);
  if (c.kind === 'chest') { const lc = CHESTS.get(Math.floor(c.y) * W + Math.floor(c.x)); if (!lc || !lc.open || lc.cont !== c.cont || GT > lc.refill) return no('The chest has locked again.', true); }   // B02-006: the window holds a snapshot; the live chest must still be this open one
  if (dist(c, P) > reach) return no('Move within ' + Math.round(reach) + ' m.');
  if (!los(P, c)) return no('No line of sight.');
  const gh = ghLootRefusal(c); if (gh) return no(gh, true);   // a Greenhand and another's kill (src/greenhand.js)
  return true;
}
function skin(c) {
  if (!lootGuard(c, 2)) return; if (!carveBlade()) return log('You need a blade to carve with: a skinning knife, a dagger or an edged weapon in hand.', '#ffb070'); if (c.skinned) return log('Already carved.');
  P.task = { kind: 'skin', corpse: c, label: 'Carving', t0: GT, t1: GT + SF.GATHER_TIME.carve, still: true, x0: P.x, y0: P.y };
}
function finishSkin(c) {
  if (!c || c.skinned || !lootGuard(c, 2.5)) return;   // gone, expired, already carved, ghost or out of reach: no reward
  if (!carveBlade()) return log('You no longer have a blade to carve with.', '#ffb070');   // SF-QA-028: the blade must still be there when the carve lands
  const d = MON[c.mon]; c.skinned = true; sndAt('skin.cut', c);
  for (const k in d.skin) { const q = rnd(d.skin[k][0], d.skin[k][1]); if (q) give(k, q); } log('You carve the ' + d.n + '.'); renderPanel();
}
/* ground items: one thing lying there is picked up at once (the whole stack, into the pack), as the old game's drag from the ground */
function pickUpGround(c) {
  if (c.online) { if (typeof owPickUp === 'function') owPickUp(c); return; }
  if (!lootGuard(c, 2)) return; const one = groundOne(c); if (!one) return;
  const nm = SF.GROUND.name(one), res = SF.EQ.takeAll(P, c.cont);
  if (res.why) { log(cap1(res.why) + '.', '#ffb070'); return; }
  if (res.took.length) { snd(one.id === 'gold' ? 'loot.coin' : 'loot.rummage'); log('You pick up ' + nm + '.'); if (SF.RARES.is(one)) log(['', 'A rare find!', 'A very rare find!', 'An ultra rare find!'][SF.RARES.DROPS.grade(one) || 1], ['', '#ffe08a', '#c79bff', '#ffcf3a'][SF.RARES.DROPS.grade(one) || 1]); npcdLooted(c, P); eqChanged(); save(); }
}
/* a practice creature's body holds nothing (so a drill that comes back cannot farm): said once, and Interact beside one says so instead of
   opening an empty window (new-player QA 2026-12-27, NPE-03) */
let DRILL_SAID = false;
function drillBare() { if (DRILL_SAID) return; DRILL_SAID = true; log('Nothing on it: what an errand sets on you carries nothing. What you kill in the wild does: press Interact beside the body.', '#b6a68a'); }
const drillBody = e => !!e && e.kind === 'corpse' && !!e.drill && !e.cont.items.length;
function openCorpse(c) {
  if (groundOne(c)) return pickUpGround(c);
  if (drillBody(c)) return log(`Nothing on the ${c.name}.`);
  if (!lootGuard(c, 2)) return;
  const tok = P.opening = GT + .35; at(.35, () => { if (P.opening !== tok) return; P.opening = 0; if (lootGuard(c, 3, true)) { P.lootOpen = c; openPanel('loot'); sndAt('loot.rummage', c); } });
}
function talk(n) { SERVED = n; if (n.escort) { say(n, pick(['Lead on, I will keep close.', 'Mind the road.', 'How far is it?']), 3); return; }   /* UOR-1d */ if (lawRefuses(n)) return; if (!P.ghost && n.name) questEvent({ type: 'talk', npc: n.name });   /* Stage 5: a starter errand can send you to speak to someone */ if (advTalk(n)) return; if (rlTalk(n)) return; if (n.dev) return say(n, n.nav && n.nav.state === 'moving' ? 'On my way to ' + (n.nav.goal.name || 'somewhere') + '.' : 'Just passing through.'); if (!P.ghost && teachesHere(n)) { P.talkTo = n; return openPanel('trainer'); } if (lifeTalk(n)) return; if (annTalk(n)) return; if (n.role === 'assay' || n.role === 'qsmith') { if (P.ghost) return; P.talkTo = n; return openPanel('guild'); } if (n.role === 'quaywarden') { if (P.ghost) return resurrect(); P.talkTo = n; return openPanel('quest'); } if (n.role === 'healer' || n.role === 'guard') { if (P.ghost) return resurrect(); say(n, n.role === 'guard' ? 'Keep the peace inside the Quay.' : 'Rest easy. Bind at the shrine if you travel.'); return; } P.talkTo = n; openPanel(n.role === 'banker' || n.role === 'campbank' ? 'bank' : n.role === 'trainer' ? 'trainer' : 'shop'); }

/* ---------- world population ---------- */
function populate() {
  const B = r => BUILD.find(b => b.role === r);
  const npc = (role, name, x, y) => addEnt({ kind: 'npc', role, name, x, y, sect: 0 });
  npc('banker', 'Odile, banker', B('banker').cx, B('banker').cy + 1.5); npc('smith', 'Harl, smith', B('smith').cx + 2, B('smith').cy + 1.5);
  npc('trainer', 'Master Vey, trainer', B('trainer').cx, B('trainer').cy + 1); npc('workshop', 'Pell, bowyer', B('workshop').cx, B('workshop').cy - 1.5);
  npc('apothecary', 'Sorrel, apothecary', B('apothecary').cx, B('apothecary').cy - 1.5); npc('provisioner', 'Gus, provisioner', B('provisioner').cx, B('provisioner').cy - 1.5);
  npc('qsmith', 'Mara, quay smith', B('smith').x + 6.6, B('smith').y + 1.6); npc('assay', 'Dena, assaymaster', 81.5, 283.5);
  npc('healer', 'Sister Maud, healer', 94.5, 302.5); npc('quaywarden', 'Quaywarden Brann', 98.5, 305.5);
  for (const [x, y] of [[129.5, 297.5], [129.5, 303.5], [116.5, 260.5], [116.5, 340.5], [55.5, 285.5]]) npc('guard', 'Quay warden', x, y);
  const c = ZONES.camp; npc('healer', 'Old Fenna, camp healer', c.cx + 2.5, c.cy + 1.5); npc('campbank', 'Crow, camp strongbox', c.cx - 3.5, c.cy - 3.5); npc('outlaw', 'Mags, fence', c.cx + 3.5, c.cy - 3.5);
  annPopulate(npc);
  lifePopulate(npc); advPopulate(npc);   // advPopulate: the NPC adventurers (v0.36, src/adventurers.js)   // Living World phase 4: homes, workplaces, routines, residents, guard patrols, the travelling merchant (src/townlife.js)
  if (!ecoRestore()) for (let i = 0; i < 12; i++) { for (const s of SPAWNS) s.next = 0; spawnTick(true); }   // a save with its creatures brings them back (phase 6); otherwise the world fills fresh
  storeyLodgers(npc);   // the King's Rest's guests, who sleep upstairs (src/storeys.js); last, so no older actor's id moves
  rlPopulate(npc);   // Living World part 2: the town criers and travelling bards (src/roadlife.js), after every older actor
  abVesparMate(npc);   // the royal packet's mate at Vespar, who sails it back to the Royal Docks (src/abeerdoom.js); after the lodgers and the road folk, so no older actor's id moves
  if (typeof stablePopulate === 'function') stablePopulate(npc);
  abTinker(npc);   // src/abeerdoom.js; after every older actor, so no id moves
  abLateTeachers(npc);   // the beggar and the watch's tracker (src/abeerdoom.js); after the tinker
  if (typeof altReset === 'function') altReset();   // SBX-10: every blood altar idle (a rite is never saved; no actor is made here)   // UOR-5a: Vespar's and Moonglen's stablemasters (src/stables.js), after everyone older (the town criers and bards too)
}
const SHOPS = { provisioner: ['hatchet', 'pickaxe', 'knife', 'rod', 'tongs', 'sewkit', 'cloth', 'vial', 'bandage', 'lanternoil', 'cookedmeat', 'shirt', 'trousers', 'shoes', 'cloak', 'lute', 'lockpick', 'repairkit'], smith: ['dagger', 'kryss', 'spear', 'sword', 'battleaxe', 'glaive', 'mace', 'waraxe', 'hammer', 'ironbar', 'ringmail_tunic', 'ringmail_sleeves', 'ringmail_gloves', 'ringmail_leggings', 'chain_coif', 'chain_tunic', 'chain_leggings', 'plate_gorget', 'plate_chest', 'plate_arms', 'plate_gauntlets', 'plate_leggings', 'bascinet', 'open_helm', 'closed_helm', 'plate_helm', 'buckler', 'metal_shield', 'kite_shield'], workshop: ['shortbow', 'crossbow', 'heavycrossbow', 'arrow', 'bolt', 'pine', 'buckler', 'wooden_shield', 'strap', 'trapkit', 'repairkit'], apothecary: ['reedash', 'shelldust', 'marshroot', 'lanternoil', 'blacksalt', 'vial', 'draught', 'antidote', 'manatonic', 'stamtonic', 'cinder'], outlaw: ['bandage', 'draught', 'arrow', 'cookedmeat', 'cloth', 'vial', 'reedash', 'marshroot', 'knife', 'dagger', 'lockpick', 'venom', 'trapkit'] };
/* Weapon System V1.1: the 33 new weapons are sold where their trade is (smith: metal, workshop: wood and ammo weapons, provisioner: kitchen blades) */
for (const id of SF.WEAPON_NEW) { const w = SF.WEAPONS[id], shop = ['cleaver', 'butcherknife'].includes(id) ? 'provisioner' : w.ammo || w.mat !== 'metal' ? 'workshop' : 'smith'; if (SHOPS[shop] && !SHOPS[shop].includes(id)) SHOPS[shop].splice(SHOPS[shop].indexOf(shop === 'smith' ? 'ironbar' : shop === 'workshop' ? 'arrow' : 'rod'), 0, id); }
Object.assign(SHOPS, ANN_SHOPS);
/* v0.30 skill supplies: kindling and bedrolls, blank maps and scrolls, pens, crooks, poisons and the practice boxes */
for (const [role, ids] of [['provisioner', ['kindling', 'bedroll', 'crook', 'blankmap']], ['scholar', ['blankmap', 'mappen', 'blankscroll', 'scribepen']], ['mage', ['blankscroll', 'scribepen']], ['reagents', ['blankscroll']],
  ['tinker', ['mappen', 'scribepen', 'lockbox', 'trapbox', 'lockpick']], ['apothecary', ['poison_lesser', 'venom']], ['outlaw', ['lockpick', 'poison_lesser', 'venom']]]) if (SHOPS[role]) for (const id of ids) if (!SHOPS[role].includes(id)) SHOPS[role].push(id);
for (const role in SHOPS) SHOPS[role] = SF.npcStock(SHOPS[role]);   // CRAFT-16a (owner 2026-12-16): plate, chain tunics and leggings, closed helms and great weapons come from players only
SF.SK.addInscription();   // one Inscription recipe per Magery spell (needs src/magery.js, loaded before the game)

/* ---------- main tick ---------- */
let spawnT = 0, saveT = 0;
function update(dt) {
  if (ONW) return onlineStep(dt);
  GT += dt; ghTick(dt); keenTick(dt);   // Greenhand: seconds of play (src/greenhand.js); the keen hour (SF.SK.POWER)
  for (let i = TIMERS.length - 1; i >= 0; i--) if (GT >= TIMERS[i].t) { const t = TIMERS.splice(i, 1)[0]; try { t.fn(); } catch (e) { console.error(e); } }
  for (let i = EFX.length - 1; i >= 0; i--) { const f = EFX[i]; if (f.at && GT >= f.at) { f.at = 0; try { f.fn && f.fn(); } catch (e) { console.error(e); } if (f.k !== 'flask') { EFX.splice(i, 1); continue; } } if (f.until && GT > f.until) EFX.splice(i, 1); else if (f.k === 'proj' && GT > f.t1 + .05) EFX.splice(i, 1); }
  for (let i = FX.length - 1; i >= 0; i--) if (GT - FX[i].t0 > FX[i].dur) FX.splice(i, 1);
  if (!P) return;
  deedTick();
  magicTick(dt);
  playerMove(dt); if (P.lunge) { P.lunge += dt / .2; if (P.lunge >= 1) P.lunge = 0; }
  if (!P.ghost) {
    attackTick(); prepTick(); bandageTick();
    if (P.task && GT >= P.task.t1) { const t = P.task; P.task = null; ({ hide: finishHide, gather: () => finishGather(t.node), skin: () => finishSkin(t.corpse), craft: () => finishCraft(t), ...TASKS }[t.kind] || (() => { }))(t); }
    worldTick(dt); questTick(); annTick(dt);
    // stamina
    const sMax = SF.maxStam(P); if (GT - (P.lastDrain || -9) > SF.STAM_DELAY) P.stam = Math.min(sMax, P.stam + (inCombat() ? SF.STAM_REGEN_COMBAT : SF.STAM_REGEN) * dt);
    // mana
    const medI = SF.EQ.effective(P).med, mr = SF.SK.manaRegen(P.int, sv('meditation'), medI, !!(P.meditating && GT - P.meditating.t0 > SF.MEDITATE_SETTLE));   // Second Age regeneration (src/skills.js)
    const mb = P.mana; P.mana = Math.min(SF.maxMana(P), P.mana + mr * dt); if (P.meditating) { P.meditating.gained += P.mana - mb; if (P.mana >= SF.maxMana(P)) { P.meditating = null; log('You are at peace.'); } }
    trackUpdate(); petLoyaltyTick(); campTick(); spiritTick();
    // health: slow out-of-combat recovery, faster when fed
    if (!inCombat() && !P.poison) P.hp = Math.min(SF.maxHp(P), P.hp + (P.fed > GT ? 1 : .1) * dt);
    if (P.poison && GT >= P.poison.next) { P.poison.next = GT + SF.POISON_GAP; damagePlayer(SF.POISON[P.poison.tier], null, 'poison'); if (P.poison && --P.poison.ticks <= 0) P.poison = null; }
  } else stairStep();   // a ghost still takes stairs (QA #506)
  procTick(); lawTick(); advWorldTick(); npcdTick(); ambTick(); rlTick(dt); altTick(); if (typeof rsTick === 'function') rsTick(); wpTick(); navTick(); ecoTick(); bdTick(dt);   /* UOR-1d: an escorted traveller walks your trail (src/boards-ui.js) */ const aiT0 = DEV.on ? performance.now() : 0;
  const dzEp = tierBegin();   // dozing tier C actors are skipped with a few compares (src/tiers.js)
  for (const e of ents.slice()) {                                    // every actor is driven by its controller; corpses are objects that decay
    if (e._dz === dzEp && tierDozes(e)) continue;
    if (e.gone || e === P || e.escort) continue;   // an escorted traveller is driven by bdTick, not by a routine
    if (e._paceLeft > 0 && monPaceSkip(e, dt)) continue;   // a creature off screen on its slower pace (MON_PACE)
    if (e.kind === 'corpse') { if (e.pile && !e.online && !e.cargo && e.cont && !e.cont.items.length && P.lootOpen !== e) { rmEnt(e); continue; }   /* ground items: a pile picked clean is gone */ if (GT > e.expires) { if (e.mine) log('Your body has crumbled to dust, and everything on it is gone.', '#ff6a5a'); rmEnt(e); if (P.task && P.task.corpse === e) { P.task = null; log('The remains crumble away before you finish carving.', '#ffb070'); } if (P.lootOpen === e) { closePanel(); P.lootOpen = null; } } continue; }
    const tick = CONTROL[WS ? simAdopt(e) : SIM.controllerFor(archetypeOf(e))]; if (tick) { const td = tierStep(e, dt); if (td) tick(e, td); }   // simulation tiers A/B/C (src/tiers.js)
  }
  if (DEV.on) DEV.aiMs = DEV.aiMs * .95 + (performance.now() - aiT0) * .05;
  sndTick();
  if (GT - spawnT > 1) { spawnT = GT; spawnTick(); }
  ecoGridSync();   // the index matches where everyone ended the step (see ecology.js)
  if (GT - saveT > 15) { saveT = GT; save(); }   // save() reports a failure itself, once until a save succeeds again
}
/* controllers (master spec §3). The player's controller is the input code above (playerMove, attackTick, prepTick); creatures run
   monsterTick and the ecosystem (ecology.js); townsfolk, merchants and guards follow their routines in townlife.js (lifeTick). */
/* creature pace (v0.97, the busier wilds), after the passive and active AI speeds of a classic shard: a creature well away from the
   player (beyond MON_PACE.r metres, off screen) acts on every few steps with the time saved up: calm (idle, roaming, resting,
   following a calm leader) every 16th step (0.8 s; a classic shard put creatures with no player in their sector to sleep
   altogether); busy (fleeing, walking home, feeding, or fighting another creature or an NPC)
   every 4th (0.2 s), the classic active AI speed. It still roams, thinks (ecoThink keeps its own clock), hunts, flees, fights and
   answers calls by the same rules. Anything that changes its state or its target (a call for help, its leader's chase, an
   attack) or the player coming near wakes it on the next step; a fight with the player, a trip, a raid, a lure, poison or a quest
   keeps it on every step. The update loop skips a paced creature with a few checks, so thousands of wild creatures cost little.
   With the simulation tiers on (src/tiers.js) tier B and C already pace everything beyond MON_PACE.r = SIM.TIER.A, so this only
   runs with ?tiers=off; ?pace=off steps every creature every step. */
const MON_PACE = { on: !/[?&#]pace=off\b/.test(location.search + location.hash), calm: 16, busy: 4, r: SIM.TIER.A, margin: 4, skipped: 0 };
function monPaceOne(m) {
  if (m.sortie || m.raid || m.lured || m.poison || m.dev || m.quest || m.taming > GT) return 0; const t = m.target;
  if (t) return t === P || t.kind === 'pet' || t.kind === 'ally' || t.owner === P || t.summon ? 0 : MON_PACE.busy;   // a fight that involves you or yours runs every step
  return m.state === 'idle' ? (m.feed ? MON_PACE.busy : MON_PACE.calm) : MON_PACE.busy;
}
function monPace(m) {
  if (!MON_PACE.on || !P || m.gone || TIER.on) return 0; let n = monPaceOne(m); if (!n) return 0;
  const L = m.leader; if (L && L !== m && !L.gone) { const l = monPaceOne(L); if (!l) return 0; n = Math.min(n, l); }
  const dx = m.x - P.x, dy = m.y - P.y, r = MON_PACE.r + MON_PACE.margin; return dx * dx + dy * dy > r * r ? n : 0;   // the margin: the player cannot close it before the creature's next turn
}
/* the update loop's check: true skips this step (its time is saved for the next one it acts on) */
function monPaceSkip(e, dt) {
  const dx = e.x - P.x, dy = e.y - P.y, L = e.leader;
  if (e.state === e._paceSt && e.target === e._paceTg && dx * dx + dy * dy > MON_PACE.r * MON_PACE.r && !(e.target && (e.target.gone || e.target.dead))
    && (!L || L === e || L.gone || (L.state === e._paceLst && L.target === e._paceLtg))) { e._paceLeft--; e._paceDt += dt; MON_PACE.skipped++; return true; }
  e._paceLeft = 0; return false;
}
function monsterTick(e, dt) {
  if (e._paceDt) { dt = Math.min(dt + e._paceDt, MON_PACE.calm * .05 + .05); e._paceDt = 0; }
  if (e.stam !== undefined && GT - (e.hitT || -9) > .75) e.stam = Math.min(monT2A(MON[e.type]).dex, e.stam + 3 * dt); const s0 = e.state; aiMon(e, dt); if (e.state !== s0) monSound(e, s0); ecoSoundTick(e);
  if (e.poison && GT >= e.poison.next) { e.poison.next = GT + SF.POISON_GAP; damageMon(e, SF.POISON[e.poison.tier], 'poison', e.poisonBy); if (e.poison && --e.poison.ticks <= 0) e.poison = null; }
  const pace = monPace(e); if (pace) { e._paceLeft = e._paceLeft === undefined ? e.id % pace : pace - 1; e._paceSt = e.state; e._paceTg = e.target; e._paceLst = e.leader && e.leader.state; e._paceLtg = e.leader && e.leader.target; e._paceDt = 0; } else e._paceLeft = 0;
}
const CONTROL = { CivilianAI: (e, dt) => lifeTick(e, dt), MerchantAI: (e, dt) => lifeTick(e, dt), GuardAI: (e, dt) => lifeTick(e, dt), MonsterAI: monsterTick, AnimalAI: monsterTick, CriminalAI: monsterTick, PetAI: (e, dt) => petTick(e, dt), SummonAI: (e, dt) => petTick(e, dt), HirelingAI: (e, dt) => allyTick(e, dt), AdventurerAI: (e, dt) => advTick(e, dt) };   // AdventurerAI: v0.36 (src/adventurers.js)
/* a pet's or a summon's walk to a goal that moves: the creature it was sent at, or the spot beside you (2026-12-19, owner: "sent my
   animal to fight, got stuck on fence"; server creatures.ts followTo). Straight while that gains ground or the line is open (a quarry
   or an owner walking off is not a fence); once a second gains less than PET_NAV.gain m with a fence or a wall on the line, it walks
   round on the navigator (one local search through the shared search queue, src/living.js navTo; aimed again once the goal has moved
   PET_NAV.moved m) until the line is clear again, so it goes in by a gate instead of pressing on the railings. Never a jump. A goal it
   cannot reach (no way within the search box, as near as the way goes and still held) for PET_NAV.giveUp s: true, and the caller gives
   up on it. The walk's record (p.petNav, p.nav) is never saved. */
const PET_NAV = { window: 1, gain: .3, recheck: .25, replan: 1, moved: 2, pad: 24, nodes: 12000, giveUp: 4, rest: 10 };
function petWalk(p, gx, gy, spd, dt, skip) {
  const F = p.petNav || (p.petNav = { prog: null, route: false, clearAt: 0, at: 0, failT: 0 });
  if (F.prog && GT - F.prog.t > PET_NAV.window * 3) { F.prog = null; F.route = false; F.failT = 0; p.nav = null; }   // a walk begun afresh (it stood beside its goal, or stayed)
  const straight = () => { const dx = gx - p.x, dy = gy - p.y, l = Math.hypot(dx, dy); if (l < .05) { p.speed = 0; return; } const s = Math.min(l, spd * MOVE_SCALE * dt);
    const mv = sideStep(p, dx / l * s, dy / l * s, s, gx, gy); p.speed = mv / dt; updateFacing(p, dx, dy); };   // the creature's step: sidestep when blocked (aiMon step)
  if (F.route && GT >= F.clearAt) { F.clearAt = GT + PET_NAV.recheck; if (segFree(p.x, p.y, gx, gy, false) && canStand(p, gx, gy)) { F.route = false; F.failT = 0; F.prog = null; p.nav = null; } }   // round the corner with the goal in the open: straight again
  if (!F.route) {
    const d = Math.hypot(gx - p.x, gy - p.y);
    if (!F.prog) F.prog = { t: GT, d };
    else if (GT - F.prog.t >= PET_NAV.window) { if (!(d < F.prog.d - PET_NAV.gain) && !segFree(p.x, p.y, gx, gy, false)) { F.route = true; F.clearAt = GT + PET_NAV.recheck; F.at = 0; PETNAV.stalls++; } F.prog = { t: GT, d }; }   // held by something in the way
    if (!F.route) { straight(); return false; }
  }
  F.prog = { t: GT, d: Math.hypot(gx - p.x, gy - p.y) };
  let n = p.nav && p.nav.goal.name === 'pet' ? p.nav : null;
  if (GT >= F.at && (!n || n.state !== 'moving' || Math.hypot(n.goal.x - gx, n.goal.y - gy) > PET_NAV.moved)) {
    F.at = GT + PET_NAV.replan; n = navTo(p, gx, gy, { direct: true, doors: false, noWiden: true, speed: spd, name: 'pet', skip, pad: PET_NAV.pad, maxNodes: PET_NAV.nodes }); PETNAV.plans++; }
  if (n && n.state === 'moving') { n.o.speed = spd; navStep(p, dt); if (n.state !== 'failed') { if (n.wp) F.failT = 0; return false; } }   // only a path found clears the give-up clock
  if (!F.failT) F.failT = GT; if (GT - F.failT > PET_NAV.giveUp) { F.failT = 0; F.route = false; F.prog = null; p.nav = null; PETNAV.gaveUp++; return true; }
  straight(); return false;   // no path (yet), or as near as the path goes: straight on until it gives up
}
const PETNAV = { plans: 0, stalls: 0, gaveUp: 0 };
/* no way to the creature it was sent at: an attack order ends and it comes back to you; a guarding pet lets that one be and keeps
   guarding, looking again only after PET_NAV.rest s (else it would pick the same one at once) */
function petNoWay(p, t) {
  const who = p.name || 'your ' + ((MON[p.type] || {}).n || 'pet'), what = (MON[t.type] || {}).n || 'creature';
  log(`${cap1(who)} cannot find a way to the ${what}.`, '#ffb070'); p.tgt = null;
  if (p.order === 'attack') p.order = 'follow'; else p.look = GT + PET_NAV.rest;
}   // counts for the tests (tests/world-smoke/petfence.py)
/* the spot a following pet makes for (2026-12-19, owner: "two horses follow me, one is on top of the other"): each of your followers
   its own spot behind you (shared/petorders.js followSpot), by its place among them this step (pets are stepped in one order); a spot
   in a wall or water gives way to the first one */
const PETSPOT = { t: -1, n: 0 };
function petSpot(p) {
  if (PETSPOT.t !== GT) { PETSPOT.t = GT; PETSPOT.n = 0; }
  const s = SF_PETORDERS.followSpot(P.x, P.y, PETSPOT.n++); return canStand(p, s.x, s.y) ? s : SF_PETORDERS.followSpot(P.x, P.y, 0);
}
function petTick(p, dt) {
  if (p.summon) return summonTick(p, dt);
  if (p.until && GT > p.until) { rmEnt(p); log('The Reedling sinks back into the reeds.'); return; }
  const d = MON[p.type] || { speed: 5, reach: 1.1, rec: 1.4, atk: 50, dmg: [4, 7] };
  if (p.order === 'guard') petGuardLook(p);   // controls C14: whoever attacks you (shared/petorders.js)
  const t = SF_PETORDERS.fights(p.order) && alive(p.tgt) && p.tgt.kind === 'mon' ? p.tgt : null; if (p.order === 'attack' && !t) p.order = 'follow'; if (p.order === 'guard' && !t) p.tgt = null;
  const goal = t || (SF_PETORDERS.holds(p.order) ? null : petSpot(p));
  if (goal) { const dd = Math.hypot(goal.x - p.x, goal.y - p.y); const far = Math.hypot(P.x - p.x, P.y - p.y);
    const rooted = p.rooted > GT, slowed = p.slowUntil > GT;   // v0.68.1: root holds a pet in place, slow cuts its pace (as for creatures), on every movement path
    if (!t && far > 24 && !rooted && !slowed) { p.x = goal.x; p.y = goal.y; }
    if (rooted) p.speed = 0;
    else if (dd > (t ? d.reach * .9 : SF_PETORDERS.SPOT.near)) { if (petWalk(p, goal.x, goal.y, d.speed * (slowed ? 1 - SF.TRAP.slow : 1), dt, t) && t) petNoWay(p, t); }   // 2026-12-19: round a fence and in by the gate (petWalk)
    else { p.speed = 0; p.petNav = null; if (p.nav && p.nav.goal.name === 'pet') p.nav = null; } }
  else p.speed = 0;
  if (t && dist(p, t) <= d.reach + .2 && los(p, t) && GT > (p.ready || 0)) { p.ready = GT + ((d.tamed && d.tamed.rec) || d.rec) + .4; p.state = 'strike'; p.atkRow = p.sect || 0; p.impactT = GT; at(.15, () => p.state = ''); if (!(d.breath && drgPetBreath(p, t))) strikeOne(p, t); }   // atkRow / impactT only drive the bestiary impact → recover pose
  if (p.poison && GT >= p.poison.next) { p.poison.next = GT + SF.POISON_GAP; petPoisonHurt(p, SF.POISON[p.poison.tier]); if (p.poison && --p.poison.ticks <= 0) p.poison = null; }   // v0.68.1: pets take poison on the normal schedule
  if (alive(p) && p.hp < p.max && !inCombat() && !p.poison) p.hp = Math.min(p.max, p.hp + .5 * dt);   // no healing while the poison runs
}
/* controls C14, guard (shared/petorders.js): keep the one it fights while it stays within GUARD.leash of you; otherwise, once a second,
   the nearest creature hunting you within GUARD.radius */
function petGuardLook(p) {
  const G = SF_PETORDERS.GUARD;
  if (p.tgt && alive(p.tgt) && p.tgt.kind === 'mon' && SF_PETORDERS.guardKeeps(P, p.tgt)) return; p.tgt = null;
  if (P.ghost || P.dead || GT < (p.look || 0)) return; p.look = GT + G.look;
  const list = []; for (const e of ents) if (e !== p && e.kind === 'mon' && alive(e) && e.target === P && e.state !== 'flee' && Math.hypot(e.x - P.x, e.y - P.y) <= G.radius) list.push(e);
  p.tgt = SF_PETORDERS.guardPick(P, list);
}
/* one poison tick on your pet: damage only (no provocation, no blame on you); a lethal tick ends in killMon, which resolves death once */
function petPoisonHurt(p, amt) {
  if (!alive(p) || amt <= 0) return; p.hp -= amt; p.hitT = GT; p.lastHurt = GT;
  simEmit('ActorDamaged', { actor: aidOf(p), source: null, amount: amt, kind: 'poison', x: p.x, y: p.y }); floater(p.x, p.y, String(amt), '#7be07b');
  if (p.hp <= 0) { p.poison = null; killMon(p, null); }
}

/* ================= WORLD: the island slice ================= */
const W = 2620, H = 1520, SW = 600;   // v0.23: Saltmarsh keeps its 600×600 slice at the origin; Anniabreen (stretched) lies east of it (src/anniabreen.js), the new lands south (src/frontier.js)
const T = { G: 0, TR: 1, WA: 2, RK: 3, SA: 4, RD: 5, FL: 6, WL: 7, DI: 8, SH: 9, FG: 10, AN: 11, BR: 12, DR: 13, AK: 14, LP: 15, BN: 16, ST: 17, FP: 18, RB: 19, SB: 20, HB: 21, SC: 22, FN: 23, BL: 24, MR: 25, SD: 26, SU: 27, CH: 28, CF: 29 };
const BLK = new Uint8Array(64); for (const t of [T.TR, T.WA, T.RK, T.WL, T.FG, T.AN, T.AK, T.LP, T.BN, T.ST, T.FP, T.FN, T.BL, T.MR, T.CH]) BLK[t] = 1;
const LOSB = new Uint8Array(64); SOFT[T.TR] = .2; SOFT[T.RK] = .22; SOFT[T.MR] = .16; for (const t of [T.WL, T.RK, T.FG, T.BL]) LOSB[t] = 1;     // trees and reeds are foliage: no LOS block
const NODE = { [T.TR]: 'lumberjacking', [T.RK]: 'mining', [T.RB]: 'forage', [T.SB]: 'forage', [T.HB]: 'forage', [T.SC]: 'forage' };   // forage: reagent picking, an activity with no skill (T2A)
const NODE_OUT = { [T.TR]: 'pine', [T.RK]: 'ore', [T.RB]: 'reedash', [T.SB]: 'shelldust', [T.HB]: 'marshroot', [T.SC]: 'blacksalt' };
const NODE_NAME = { [T.TR]: 'tree', [T.RK]: 'rock face', [T.RB]: 'reed bed', [T.SB]: 'shell bank', [T.HB]: 'marshroot clump', [T.SC]: 'salt crust' };
const map = new Uint8Array(W * H);
const tAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.WA : map[y * W + x];
let MAPV = 0;   // bumped on every tile change: the ground cache (GCACHE) redraws when it moves
const tSet = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) { map[y * W + x] = t; MAPV++; } };
const blockedAt = (fx, fy) => BLK[tAt(Math.floor(fx), Math.floor(fy))] === 1;
const ZONES = {
  quay: { n: 'Saltmarsh Quay', x0: 56, y0: 262, x1: 128, y1: 338, guarded: true },
  camp: { n: 'Ashfen outlaw camp', cx: 472, cy: 290, r: 13 },
  bell: { n: 'old bell ruin', cx: 360, cy: 172, r: 12 },   // the Sunken Bell's first ruin in Ashfen: abandoned with the old start, its way down moved to Abeerdoom (zone 'bellruin')
  bellsite: { n: 'Sunken Bell', cx: 244, cy: 1164, r: 6 },   // the Sunken Bell's ruin on the harbour shore south-west of Abeerdoom's West Gate (genBellSite)
  homes: { n: 'Homestead Belt (leases in M3)', x0: 230, y0: 80, x1: 420, y1: 128 } };
/* dungeon levels: sealed 90×90 pockets of the one world map, reached by stairs (no loading screen). dg: which dungeon · zone: its zone id ·
   grade: the mining grade of its rock faces. The Sunken Bell's three come first; Hollowdeep's are added by src/hollowdeep.js (v0.91). */
const LEVELS = [{ id: 1, x0: 6, y0: 6, dg: 'bell', zone: 'bell1', name: 'Sunken Bell 1' }, { id: 2, x0: 506, y0: 6, dg: 'bell', zone: 'bell2', name: 'Sunken Bell 2' }, { id: 3, x0: 6, y0: 506, dg: 'bell', zone: 'bell3', name: 'Sunken Bell 3' }], LV = 90;
function levelOf(x, y) { for (const L of LEVELS) if (x >= L.x0 && x < L.x0 + LV && y >= L.y0 && y < L.y0 + LV) return L; return null; }
function levelAt(x, y) { const L = levelOf(x, y); return L ? L.id : 0; }
function zoneAt(x, y) {
  const lv = levelOf(x, y); if (lv) return lv.zone;
  { const st = storeyOf(x, y); if (st) return zoneAt(x - st.dx, y - st.dy); }   // upstairs is the town it stands in
  if (Math.hypot(x - ZONES.bellsite.cx, y - ZONES.bellsite.cy) < ZONES.bellsite.r + 4) return 'bell';
  if (x >= SW || y >= SW) return annZone(x, y);
  const cz = cemZoneAt(x, y); if (cz) return cz;
  const q = ZONES.quay; if (x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) return 'quay';
  if (protAt(x, y)) return Math.hypot(x - LM.beacon.x, y - LM.beacon.y) < 12 ? 'beacon' : 'safe';
  if (Math.hypot(x - LM.cross.x, y - LM.cross.y) < 16) return 'cross';
  if (Math.abs(x - riverX(y)) < 10 && Math.abs(y - 300) < 14) return 'ford';
  if (Math.hypot(x - LM.wreck.x, y - LM.wreck.y) < 24) return 'wreck';
  if (Math.hypot(x - ZONES.camp.cx, y - ZONES.camp.cy) < ZONES.camp.r + 2) return 'camp';
  if (Math.hypot(x - ZONES.bell.cx, y - ZONES.bell.cy) < ZONES.bell.r + 4) return 'bellruin';
  if (Math.hypot(x - LM.pine.x, y - LM.pine.y) < 50) return 'pine';
  if (x > 400 && y > 370) return 'silt';
  const h = ZONES.homes; if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return 'homes';
  if (x > 375) return 'ashfen';
  return 'roads';
}
const ZONE_NAME = { bell1: 'Sunken Bell · upper vault', bell2: 'Sunken Bell · drowned nave', bell3: 'Sunken Bell · bell chamber', quay: 'Saltmarsh Quay · protected', beacon: 'Shore Beacon · protected', safe: 'Protected road', cross: 'Brine Crossroads · wilderness', ford: 'Reedwater Ford · wilderness', wreck: 'Wreck Strand · wilderness', pine: 'Pinewatch Woods · wilderness', silt: 'Siltmarsh · wilderness', camp: 'Ashfen outlaw camp · unguarded', bell: 'Sunken Bell · wilderness', bellruin: 'Old bell ruin · wilderness', homes: 'Homestead Belt', ashfen: 'Ashfen · wilderness', roads: 'Brine Roads · wilderness' };
Object.assign(ZONE_NAME, ANN_ZONE_NAME); ZONE_NAME.cem_quay = 'Quayside Cemetery · wilderness';
/* node tier by distance from the Quay: 0 (diff 15), 1 (45), 2 (70), rare 3 (85) */
function nodeTier(x, y) {
  if (isQuayNode(x, y)) return 0;
  { const ab = abMineTier(x, y); if (ab >= 0) return ab; }
  { const ab = abGroveTier(x, y); if (ab >= 0) return ab; }
  const dl = levelOf(x, y); if (dl && dl.grade !== undefined) return dl.grade;   // Hollowdeep's faces: their level's grade (src/hollowdeep.js)
  if (x >= SW) return annTier(x, y);
  const h = hash(x, y); if (h % 41 === 0) return 3;
  const z = zoneAt(x, y); const lv = levelAt(x, y); if (lv) return Math.min(3, lv); if (z === 'ashfen' || z === 'camp') return 2;
  const d = Math.hypot(x - 92, y - 300); return d < 110 ? 0 : 1;
}
const SHRINES = [{ id: 'quay', n: 'Quay shrine', x: 92, y: 300 }, { id: 'camp', n: 'Ashfen shrine', x: 472, y: 290 }];
const BUILD = [], LIGHTS = [], STATIONS = [];
function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
/* The world is always built in the same order from the same seeds. It takes seconds on a phone, so it is written as steps (a yield between two
   of them): genWorld() does all that is left at once; worldAhead() does it a step at a time while the player is still choosing a character. */
let WORLD_GEN = null, WORLD_AT = 0;
const WORLD_STEPS = 20;   // one more than the yields genWorldSteps makes (only the loading bar reads it)
function worldStep() {
  if (worldStep.err) throw worldStep.err; if (!WORLD_GEN) WORLD_GEN = genWorldSteps();
  let d; try { d = WORLD_GEN.next().done; } catch (e) { worldStep.err = e; throw e; }   // a generator that threw calls itself done: a half-built world must never pass for a whole one
  if (d) { WORLD_AT = WORLD_STEPS; worldStep.done = true; } else WORLD_AT = Math.min(WORLD_AT + 1, WORLD_STEPS - 1);
}
function genWorld() { while (!worldStep.done) worldStep(); }
const WORLD_SLICE = 24;   // ms of building between two rests: the character list stays alive under the finger
/* resolves when the world stands. hurry(): true once somebody waits for it (no rests between the steps then) */
function worldAhead(hurry) {
  return worldAhead.on || (worldAhead.on = new Promise((res, rej) => { const go = () => { const end = performance.now() + WORLD_SLICE; try { while (!worldStep.done && performance.now() < end) worldStep(); } catch (e) { return rej(e); } if (worldStep.done) return res(); setTimeout(go, hurry && hurry() ? 0 : 16); }; setTimeout(go, 0); }));
}
function* genWorldSteps() {
  const r = mulberry(1999);
  const noise = cell => { const gw = Math.ceil(SW / cell) + 2, g = []; for (let i = 0; i < gw * gw; i++) g.push(r()); const s = t => t * t * (3 - 2 * t); return (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), u = s(fx - ix), v = s(fy - iy), a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }; };
  const nCoast = noise(40), nFor = noise(14), nFor2 = noise(5), nRock = noise(11), nMarsh = noise(9), nMarsh2 = noise(4);
  map.fill(T.WA);
  for (let y = 0; y < SW; y++) for (let x = 0; x < SW; x++) {
    const dx = (x - 305) / 255, dy = (y - 300) / 235, d = Math.hypot(dx, dy) + (nCoast(x, y) - .5) * .22;
    let t = T.G;
    if (d > 1) t = T.WA; else if (d > .955) t = T.SA;
    else {
      const f = nFor(x, y) * .7 + nFor2(x, y) * .3;
      if (x > 378) {   // Ashfen wetlands
        const m = nMarsh(x, y) * .7 + nMarsh2(x, y) * .3;
        if (m < .28) t = T.WA; else if (m < .45) t = T.SH; else if (m > .7 && r() < .5) t = T.RB; else if (r() < .02) t = T.HB; else if (r() < .012) t = T.MR; else if (m > .6 && m < .64 && r() < .4) t = T.SC; else t = T.G;
      } else if (nRock(x, y) > .74 && x > 150) t = T.RK;
      else if (f > .58 && r() < .78) t = T.TR; else if (r() < .015) t = T.TR;
    }
    map[y * W + x] = t;
  }
  // shell banks along beaches
  for (let y = 1; y < SW - 1; y++) for (let x = 1; x < SW - 1; x++) if (map[y * W + x] === T.SA && r() < .04) map[y * W + x] = T.SB;
  const disc = (cx, cy, rad, fn) => { for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) { const d = Math.hypot(x - cx, y - cy) / rad; if (d <= 1) fn(x, y, d); } };
  // Lantern Quay
  const q = ZONES.quay;
  for (let y = q.y0 - 4; y <= q.y1 + 4; y++) for (let x = q.x0 - 14; x <= q.x1 + 4; x++) { if (x < q.x0 - 2) tSet(x, y, y >= 284 && y <= 316 ? T.WA : (tAt(x, y) === T.WA ? T.WA : T.SA)); else tSet(x, y, T.G); }
  for (let x = q.x0; x <= q.x1; x++) { if (x < 116 || x > 120) tSet(x, q.y0, T.FN); if (x < 116 || x > 120) tSet(x, q.y1, T.FN); }
  for (let y = q.y0; y <= q.y1; y++) { if (y < 298 || y > 302) tSet(q.x1, y, T.FN); if (y < 282 || y > 318) tSet(q.x0, y, T.FN); }
  // docks
  for (const py of [288, 289, 311, 312]) for (let x = 36; x < q.x0; x++) tSet(x, py, T.BR);
  for (let y = 288; y <= 312; y++) for (const px of [36, 37]) tSet(px, y, T.BR);
  for (let y = 286; y <= 314; y++) for (const px of [q.x0, q.x0 + 1]) tSet(px, y, T.RD);   // cobbled quayside where the piers land (v0.17)
  const carve = (pts, w, tile) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) { const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n); for (let oy = 0; oy < w; oy++) for (let ox = 0; ox < w; ox++) { const t = tAt(x + ox, y + oy); if ([T.FL, T.DR, T.AK, T.WL].includes(t)) continue; if (t === T.FN) { tSet(x + ox, y + oy, tile); continue; } tSet(x + ox, y + oy, t === T.WA || t === T.BR ? T.BR : (t === T.SH ? T.BR : tile)); } } } };
  // plaza and town roads
  disc(92, 300, 7, (x, y) => tSet(x, y, T.RD));
  carve([[q.x0, 299], [q.x1 + 1, 299]], 3, T.RD); carve([[117, q.y0], [117, q.y1 + 1]], 3, T.RD); carve([[92, 300], [92, q.y0 + 3]], 2, T.RD); carve([[92, 300], [92, q.y1 - 3]], 2, T.RD);
  const bld = (x, y, w, h, doorSide, role, mat) => {
    const d = 4, yy0 = doorSide === 'S' ? y + h - d : y; const b = kitBuilding(x, yy0, w, d, doorSide, mat, role); const dx = x + (w >> 1);
    const step = doorSide === 'S' ? 1 : -1; for (let k = 0; k < 30; k++) { const yy = (doorSide === 'S' ? yy0 + d : yy0 - 1) + k * step, t = tAt(dx, yy); if (t === T.RD || t === T.WL || t === T.FN || t === T.FL) break; tSet(dx, yy, T.RD); tSet(dx + 1, yy, T.RD); }
  };
  bld(62, 266, 11, 9, 'S', 'banker', 'stone'); bld(76, 266, 12, 9, 'S', 'smith', 'stone'); bld(96, 266, 12, 9, 'S', 'trainer', 'stone');
  bld(62, 324, 11, 9, 'N', 'workshop', 'timber'); bld(76, 324, 11, 9, 'N', 'apothecary', 'timber'); bld(96, 324, 12, 9, 'N', 'provisioner', 'timber');
  const B = r => BUILD.find(b => b.role === r);
  { const b = B('smith'); tSet(b.x + 2, b.y + 1, T.FG); tSet(b.x + 4, b.y + 1, T.AN); STATIONS.push({ k: 'forge', x: b.x + 2, y: b.y + 1 }, { k: 'anvil', x: b.x + 4, y: b.y + 1 }); }
  { const b = B('workshop'); tSet(b.x + 2, b.y + 2, T.BN); tSet(b.x + 7, b.y + 2, T.BN); STATIONS.push({ k: 'bench', x: b.x + 2, y: b.y + 2 }, { k: 'bench', x: b.x + 7, y: b.y + 2 }); }
  { const b = B('apothecary'); tSet(b.x + 2, b.y + 2, T.ST); STATIONS.push({ k: 'still', x: b.x + 2, y: b.y + 2 }); tSet(b.x + 8, b.y + 2, T.FP); STATIONS.push({ k: 'fire', x: b.x + 8, y: b.y + 2 }); }
  tSet(92, 300, T.AK);
  for (const [x, y] of [[86, 294], [98, 294], [86, 306], [98, 306], [116, 294], [116, 306], [127, 296], [127, 304]]) { if (!BLK[tAt(x, y)]) tSet(x, y, T.LP); }
  // practice ring marker (M2) — dirt circle
  disc(110, 314, 4, (x, y, d) => { if (tAt(x, y) === T.G) tSet(x, y, d > .8 ? T.FN : T.DI); }); tSet(106, 314, T.DI); tSet(114, 314, T.DI);
  // Brine Roads: quick road and two slower cover trails
  yield; genBrine(r, carve, disc); dressQuay(); yield;
  // thin forests: kit trees have wide canopies
  // v0.20: a quarter of the trees and few boulders stay (Pinewatch included); with trunk-only collision, woods and rock fields are walkable
  for (let y = 0; y < SW; y++) for (let x = 0; x < SW; x++) { const t = map[y * W + x]; if ((t !== T.TR && t !== T.RK) || levelAt(x, y)) continue; const h = hash(x, y);
    if (t === T.TR ? h % 4 !== 0 : (h % 3 !== 0 || hash(x + 1, y) % 2 === 0 || hash(x, y + 1) % 2 === 0 && (x + y) % 2)) map[y * W + x] = t === T.TR && hash(x + 7, y) % 17 === 0 ? T.MR : T.G; }
  // ruins along the road: poor sight lines
  for (const [cx, cy] of [[232, 284], [318, 308], [270, 318], [395, 282]]) for (let i = 0; i < 16; i++) { const x = cx + Math.floor(r() * 9) - 4, y = cy + Math.floor(r() * 7) - 3; if (tAt(x, y) === T.G || tAt(x, y) === T.TR) tSet(x, y, T.WL); }
  // Ashfen outlaw camp
  const c = ZONES.camp; disc(c.cx, c.cy, c.r, (x, y, d) => tSet(x, y, d > .9 ? T.FN : T.DI));
  for (let k = -1; k <= 1; k++) { tSet(c.cx - c.r, c.cy + k, T.DI); tSet(c.cx - c.r + 1, c.cy + k, T.DI); tSet(c.cx + c.r, c.cy + k, T.DI); tSet(c.cx + c.r - 1, c.cy + k, T.DI); }
  carve([[459, 290], [c.cx - c.r + 2, 290]], 3, T.RD);
  tSet(c.cx, c.cy, T.AK); tSet(c.cx + 5, c.cy + 4, T.FP); STATIONS.push({ k: 'fire', x: c.cx + 5, y: c.cy + 4 }); tSet(c.cx - 5, c.cy + 5, T.BN); STATIONS.push({ k: 'bench', x: c.cx - 5, y: c.cy + 5 });
  LIGHTS.push({ x: c.cx + 5, y: c.cy + 4, r: 6 });
  /* the old bell ruin (the Sunken Bell's first way down): still carved with the same draws, so the dungeon and everything after it stay put; its stair
     is rubble now and the way down is the new ruin by Abeerdoom (genBellSite). The north Ashfen hatch below still leads to level 1. */
  const b = ZONES.bell; disc(b.cx, b.cy, b.r, (x, y, d) => tSet(x, y, d > .82 ? (r() < .7 ? T.WL : T.DI) : T.DI)); tSet(b.cx, b.cy, T.DI); tSet(b.cx + 1, b.cy - 1, T.BL); for (let k = 0; k < 3; k++) tSet(b.cx - b.r + k, b.cy, T.DI);
  disc(432, 216, 3.5, (x, y) => tSet(x, y, T.DI)); tSet(432, 216, T.SD); carve([[432, 219], [432, 250], [440, 276]], 1, T.DI);
  genDungeon(r, carve); yield;
  for (const [x, y] of [[234, 288], [320, 304], [397, 279]]) placeChest(x, y, 0);
  placeChest(470, 300, 1); placeChest(362, 168, 0);
  // Homestead Belt lease plots (decor)
  for (let px = 240; px < 410; px += 26) for (const py of [88, 108]) for (let i = 0; i < 14; i++) for (let j = 0; j < 12; j++) { if (tAt(px + i, py + j) === T.WA) continue; const e = i === 0 || j === 0 || i === 13 || j === 11; if (e && !(i === 6 || i === 7)) tSet(px + i, py + j, T.FN); else if (!e) tSet(px + i, py + j, T.G); }
  placeQuayNodes();
  yield* genAnniabreen(carve, disc); yield; yield* genFrontier(carve, disc); yield; yield* genAbeerdoom(carve, disc); yield;   // v0.77: the Crownlands and the royal capital (src/abeerdoom.js)
  genHollowdeep();   // Hollowdeep's three levels and its open mouth (src/hollowdeep.js; own seeded stream, nothing else moves)
  yield; genLiarsKeep();   // Liar's Keep's three levels and its open door (src/liarskeep.js; own seeded stream, after Hollowdeep, nothing else moves)
  yield; genGiltMaw();   // Gilt Maw's three levels and its open cave (src/giltmaw.js; own seeded stream, after Liar's Keep, nothing else moves)
  yield; genSorrowstone();   // Sorrowstone's four levels and its open crypt (src/sorrowstone.js; own seeded stream, after Gilt Maw, nothing else moves)
  yield; genWyrmhold();   // Wyrmhold's four levels and its open cave (src/wyrmhold.js; own seeded stream, after Sorrowstone, nothing else moves)
  yield; genCemeteries();   // a cemetery outside every town (src/cemeteries.js; fixed plots, no dice), before the decoration fills the towns
  yield; yield* townDecor(); yield;   // the town decoration kit: street furniture, greenery, yards and shop displays (src/towndecor.js)
  genShopSigns();   // a painted hanging sign beside every shop's door, the same in every town (src/shopicons.js; props only, no dice)
  if (KIT_PROOF) kitProof();   // developer flag ?kit=proof: the mining-kit street corner (src/envkit.js)
  yield; wtrInit();   // moving water (src/water.js), before the terrain kit paints any shore
  wgInit(); yield;   // world terrain kit: materials and blended transitions (src/envkit-world.js)
  yield* ecoGenerate(); yield;   // Living World phase 3: habitat regions, wildlife spawners, camps (own seeded stream: the map is unchanged)
  genBellSite();   // the Sunken Bell's entrance by Abeerdoom: after every population, on its own stream, so no spawner moves
  genStoreys();   // two-storey buildings: upper floors in sealed sea pockets, stairs, lifted roofs (src/storeys.js; fixed data, no dice, after everything else)
  genStrongholds();   // BW-02: the banner war's two strongholds and the four town standards (src/banner.js; last of all, nothing else moves)
  genDragons();   // the dragons' lairs, only while they are on (src/dragons.js; spawners only, last of all)
  genAltars();   // SBX-10: the four blood altars' stones (src/altars.js; props only, nothing blocks, no tile changes, after everything else)
  genWildPlaces();   // the wild places: pictures and their named foes' spawners (src/wildplaces.js; nothing blocks, no tile changes, last of the spawners)
  yield; homeFurnish();   // furnished homes and inns (src/homefurnish.js): pictures only, no colliders, no dice, after the stairs have taken their places
  yield; royalDress();   // the royal castle (src/royalcastle.js): pictures only
  yield; yield* streetLife();   // market goods and street furniture, town by town (src/streetlife.js): pictures only, no colliders, no dice
  yield; dungeonFurnish();   // each dungeon's own things (src/dungeonfurnish.js): pictures only, after everything else
  yield; scolBuild();   // O-01: the sight walls where they finally stand
  yield; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = map[y * W + x]; if (t === T.LP) LIGHTS.push({ x, y, r: 5 }); if (t === T.FG) LIGHTS.push({ x, y, r: 4 }); if (t === T.AK) LIGHTS.push({ x, y, r: 4 }); }
  if (typeof hwOn === 'function' && hwOn()) { yield; yield* hwMaskSteps(); }   // the feast's snow (src/hearthwake.js), else worked out when it first falls
}
const RES = new Map();

/* ---- Sunken Bell: three levels with two surface exits ---- */
const STAIRS = [], CHESTS = new Map(), VOID = new Uint8Array(W * H);
/* dungeon chests of the second and third tier are trapped half the time (power 40 / 70): Detecting Hidden finds it, Remove Trap clears it */
function chestTrapRoll(c) { c.trap = Math.max(c.trapMin || 0, c.tier >= 1 && R() < .5 ? [0, 40, 70][c.tier] : 0); c.trapSeen = false; return c; }   // MP-05-09b: a dungeon chest's floor (trapMin) holds when it relocks
function placeChest(x, y, tier) { for (let k = 0; k < 8; k++) { const xx = x + (k % 3) - 1, yy = y + Math.floor(k / 3) - 1; const t = tAt(xx, yy); if (!BLK[t] && t !== T.WA && t !== T.SD && t !== T.SU) { tSet(xx, yy, T.CH); CHESTS.set(yy * W + xx, chestTrapRoll({ x: xx, y: yy, tier, open: false, refill: 0 })); return; } } }
function genDungeon(r, carve) {
  const rooms = {};
  for (const L of LEVELS) { if (L.dg !== 'bell') continue;
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) tSet(x, y, T.WL);
    const R2 = []; let tries = 0;
    while (R2.length < 9 && tries++ < 400) { const w = 8 + Math.floor(r() * 8), h = 7 + Math.floor(r() * 7), x = L.x0 + 3 + Math.floor(r() * (LV - w - 6)), y = L.y0 + 3 + Math.floor(r() * (LV - h - 6)); if (R2.some(o => x < o.x + o.w + 3 && x + w + 3 > o.x && y < o.y + o.h + 3 && y + h + 3 > o.y)) continue; R2.push({ x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) }); }
    if (L.id === 3) { const bx = L.x0 + 50, by = L.y0 + 50; R2.push({ x: bx, y: by, w: 20, h: 18, cx: bx + 10, cy: by + 9, boss: true }); }
    R2.sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy));
    for (const o of R2) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tSet(x, y, T.CF);
    for (let i = 0; i < R2.length - 1; i++) { const a = R2[i], b = R2[i + 1]; for (const [x, y] of lpath(a.cx, a.cy, b.cx, b.cy)) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (tAt(x + ox, y + oy) === T.WL) tSet(x + ox, y + oy, T.CF); }
    for (const o of R2) { tSet(o.x + 1, o.y + 1, T.LP); if (r() < .5) tSet(o.x + o.w - 2, o.y + o.h - 2, T.LP); if (!o.boss && r() < .45) for (let k = 0; k < 3; k++) { const x = o.x + 1 + Math.floor(r() * (o.w - 2)), y = o.y + 1 + Math.floor(r() * (o.h - 2)); if (tAt(x, y) === T.CF) tSet(x, y, T.RK); } }
    rooms[L.id] = R2;
    (DUNF.bell = DUNF.bell || {})[L.id] = R2;
  }
  for (const L of LEVELS) if (L.dg === 'bell') for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) !== T.WL) continue; let near = false; for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const t = tAt(x + dx, y + dy); if (t !== T.WL) { near = true; break; } } if (!near) VOID[y * W + x] = 1; }
  const link = (ax, ay, bx, by) => { STAIRS.push({ x: ax, y: ay, to: { x: bx + .5, y: by + 1.6 } }); };
  const st = (o, t) => { const x = o.cx, y = o.cy; tSet(x, y, t); return [x, y]; };
  const L1 = rooms[1], L2 = rooms[2], L3 = rooms[3];
  const e1 = st(L1[0], T.SU), e2 = st(L1[L1.length - 1], T.SU), d1 = st(L1[Math.floor(L1.length / 2)], T.SD);
  const u2 = st(L2[0], T.SU), d2 = st(L2[L2.length - 1], T.SD), u3 = st(L3[0], T.SU);
  const bs = ZONES.bellsite; link(bs.cx, bs.cy, e1[0], e1[1]); link(e1[0], e1[1], bs.cx, bs.cy); link(432, 216, e2[0], e2[1]); link(e2[0], e2[1], 432, 216);
  link(d1[0], d1[1], u2[0], u2[1]); link(u2[0], u2[1], d1[0], d1[1]); link(d2[0], d2[1], u3[0], u3[1]); link(u3[0], u3[1], d2[0], d2[1]);
  const mk = (o, type, max, extra) => SPAWNS.push(Object.assign({ type, x: o.cx + .5, y: o.cy + .5, r: Math.min(o.w, o.h) / 2 - 1, max, n: 0, next: 0 }, extra || {}));
  const rc = mulberry(2027), rpick = a => a[Math.floor(rc() * a.length)];   // dungeon spawn types and chests: their own seeded stream (Living World Phase 1), the same in every session; the map stream r is untouched
  L1.forEach((o, i) => { if (i === 0 || i === L1.length - 1) return; mk(o, rpick(['spider', 'smuggler', 'skeleton', 'skeleton']), 2); if (rc() < .5) placeChest(o.x + 2, o.y + o.h - 2, i % 2 ? 1 : 0); });
  L2.forEach((o, i) => { if (i === 0) return; mk(o, rpick(['wisp', 'sentinel', 'skeleton']), 2); if (rc() < .5) placeChest(o.x + 2, o.y + o.h - 2, 1); });
  L3.forEach((o, i) => { if (i === 0) return; if (o.boss) { mk(o, 'bellkeeper', 1, { r: 1, delay: 600, boss: true }); placeChest(o.x + 2, o.y + 2, 2); placeChest(o.x + o.w - 3, o.y + 2, 2); return; } mk(o, rpick(['sentinel', 'captain', 'wisp']), i % 3 === 0 ? 1 : 2); if (rc() < .5) placeChest(o.x + 2, o.y + o.h - 2, 2); });
  /* the drowned chapel's dressing (Blender kit bell-v1, src/envkit-art-bell.js, plus a few keep-v1 and hollowdeep-v1 pieces): nets and kelp and barrels
     up top, pews and chains and barnacle columns below, anchors, ribs and lamps round the bell chamber; deeper is bleaker (own stream) */
  const BELL = [['sb_net', 2], ['sb_net_heap', 2], ['sb_kelp_a', 2], ['sb_kelp_b', 3], ['sb_barrel', 2], ['sb_barrel_tipped', 1], ['sb_pew', 2], ['sb_pew_broken', 2], ['sb_lantern', 2], ['sb_shells', 2], ['sb_weed', 4],
    ['kp_rubble', 2], ['hd_bones', 2], ['hd_puddle', 2], ['kp_candelabra', 1]];
  const BELL2 = BELL.concat([['sb_pillar', 2], ['sb_pillar_broken', 2], ['sb_chain', 2], ['sb_ribs', 1]]), BELL3 = BELL.concat([['sb_pillar', 3], ['sb_pillar_broken', 1], ['sb_anchor', 2], ['sb_ribs', 2], ['sb_chain', 2], ['kp_statue', 1]]);
  const BELLB = [['sb_altar', 3], ['sb_bell', 3], ['sb_pillar', 5], ['sb_anchor', 2], ['sb_ribs', 2], ['sb_lantern', 3], ['sb_chain', 2], ['sb_kelp_a', 2], ['sb_weed', 3], ['kp_candelabra', 2]];
  for (const L of LEVELS) if (L.dg === 'bell') dunDress(rooms[L.id], 'bell' + L.id, 7300 + L.id, L.id === 3 ? BELL3 : L.id === 2 ? BELL2 : BELL, L.id === 1 ? 5 : 7, BELLB, null, 'sb_altar');   // playtest 12-14: the altar art never came up by chance in the bell chamber
}
/* Dungeon dressing from the Blender kits (keep-v1, hollowdeep-v1): a few extra props in every hall, from their own seeded stream and laid after
   the creatures and chests, so no layout, spawner or chest moves. kinds = [[sprite id, weight], ...]; never on the hall's central cross (the passages) or where the optional avoid(x, y) says no (Wyrmhold's blood channels stay clear to wade),
   on a stair, a chest, a lamp or water, and never two props closer than 1.5 tiles. Skips ids whose art is missing (older builds). */
function dunDress(rooms, zone, seed, kinds, per, bossKinds, avoid, centre) {   // centre: the boss hall's first piece is always this one (same draws, so nothing else moves)
  const rr = mulberry(seed), ok = kinds.filter(k => ENV_SPR[k[0]]); if (!ok.length) return 0; const tot = ok.reduce((a, k) => a + k[1], 0), used = [];
  const free = (x, y) => tAt(x, y) === T.CF && !STAIRS.some(o => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
  const clear = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = tAt(x + dx, y + dy); if (t === T.CH || t === T.LP || t === T.SU || t === T.SD) return false; } return true; };
  const pick = (list, t) => { let q = rr() * t; for (const k of list) { q -= k[1]; if (q <= 0) return k[0]; } return list[0][0]; };
  let n = 0;
  rooms.forEach((o, i) => { const boss = !!o.boss, want = boss ? 8 : (i === 0 ? 2 : per + Math.floor(rr() * 3)), list = boss && bossKinds ? bossKinds.filter(k => ENV_SPR[k[0]]) : ok, lt = list.reduce((a, k) => a + k[1], 0);
    if (!list.length) return;
    for (let k = 0, made = 0; made < want && k < 60; k++) { const x = o.x + 1 + Math.floor(rr() * (o.w - 2)), y = o.y + 1 + Math.floor(rr() * (o.h - 2));
      if (!free(x, y) || !clear(x, y) || Math.abs(x - o.cx) <= 1 || Math.abs(y - o.cy) <= 1 || (avoid && avoid(x, y))) continue; if (used.some(u => Math.hypot(u[0] - x, u[1] - y) < 1.5)) continue;
      const id = boss && centre && !made && ENV_SPR[centre] ? (pick(list, lt), centre) : pick(list, lt), px = x + .5, py = y + .5, p = place(id, px, py, { col: !!ENV_COL[id] }); p.dun = 1; used.push([x, y]); made++; n++; } });
  return n;
}
/* the Sunken Bell's ruin by Abeerdoom (owner, 2026-12-03: the beginner dungeon belongs near the capital, where every character starts):
   a broken ring of old stones on the harbour shore south-west of the West Gate, the fallen bell beside the stair down, a lamp and a signpost,
   and a dirt path up to the West Road. Its own seeded stream; laid after every population, and no stone goes where a spawner stands. */
function genBellSite() {
  const b = ZONES.bellsite, r = mulberry(5021), spawnNear = (x, y) => SPAWNS.some(s => Math.hypot(s.x - x - .5, s.y - y - .5) < 2);
  for (const [x, y] of lpath(b.cx, b.cy - b.r, 238, 1106)) for (const ox of [0, 1]) { const t = tAt(x + ox, y); if (t === T.G || t === T.TR) tSet(x + ox, y, T.DI); }
  for (let y = b.cy - b.r - 3; y <= b.cy + b.r + 3; y++) for (let x = b.cx - b.r - 3; x <= b.cx + b.r + 3; x++) if (tAt(x, y) === T.TR && Math.hypot(x - b.cx, y - b.cy) < b.r + 3) tSet(x, y, T.G);   // a clearing round the stones
  for (let y = b.cy - b.r - 1; y <= b.cy + b.r + 1; y++) for (let x = b.cx - b.r - 1; x <= b.cx + b.r + 1; x++) { const d = Math.hypot(x - b.cx, y - b.cy) / b.r; if (d > 1.05 || tAt(x, y) === T.WA) continue;
    const gap = Math.abs(x - b.cx) <= 1 && y < b.cy;   // the way in from the path
    tSet(x, y, d > .8 && !gap && r() < .55 && !spawnNear(x, y) ? T.WL : T.DI); }
  tSet(b.cx, b.cy, T.SD); tSet(b.cx + 1, b.cy - 1, T.BL); tSet(b.cx - 3, b.cy + 2, T.LP);
  if (ENV_SPR.en_bell) place('en_bell', b.cx - .5, b.cy - 2.8, { col: true });
  flm('sign', b.cx - 1.5, b.cy - b.r - 1.5, { col: .12 }); ANN.signs.push({ x: b.cx - 1.5, y: b.cy - b.r - 1.5, lines: ['The Sunken Bell', '↓ the way down: three levels to the Bellkeeper', '↑ the West Road · Abeerdoom'] });
}
function lpath(x0, y0, x1, y1) { const out = []; let x = x0, y = y0; while (x !== x1) { out.push([x, y]); x += Math.sign(x1 - x); } while (y !== y1) { out.push([x, y]); y += Math.sign(y1 - y); } out.push([x, y]); return out; }

/* ================= ENVIRONMENT KIT: Saltmarsh art, modular buildings, edge colliders ================= */
// ENV_ATLAS {cat: dataURI}; ENV_SPR {id: [cat, ax, ay, w, h, px, py]} come from build.py (environment_manifest.json)
const ENVI = {}; let ENVOK = false, ENVI_FAIL;
/* Each atlas is decoded before it counts as loaded, and one that fails (a phone short of memory, an interrupted decode) is loaded again up to
   three times; envDraw skips a sprite whose atlas is missing, so a lost atlas used to show as a building with no walls (Discord report,
   2026-12-19: Abeerdoom's West Bank on an Android phone). After the last try the game goes on and says so once in the console. */
ENVI_FAIL = [];
/* Packed (SF_ART.remote) the atlases are files: the ones every first screen needs come first (ENV_START, only a hint: an atlas that is missing
   from it is fetched the moment something of it is drawn, and the ground is painted again when it lands), the rest once the world is quiet. */
const ENV_START = ['ground', 'world', 'world2', 'nature', 'props', 'walkways', 'buildings', 'fences', 'town', 'mining', 'abgrey', 'trees', 'trees2'];
let ENVN = 0, envStartOk; const ENVQ = {}, ENV_FIRST = new Promise(r => { envStartOk = r; });   // ENVN: late atlases the ground layer had to leave out (part of the ground cache's key)
function envWant(c, o) {
  if (ENVQ[c] || !ENV_ATLAS[c]) return ENVQ[c]; let tries = 3;
  const load = () => SF_ART.ready(SF_ART.img(ENV_ATLAS[c], o)).then(im => { if (im) { ENVI[c] = im; if (ENVOK && GCACHE.miss.has(c)) ENVN++; return; }
    if (tries-- > 0) return new Promise(r => setTimeout(r, 250)).then(load); ENVI_FAIL.push(c); console.warn('environment art "' + c + '" did not load'); });
  return ENVQ[c] = load();
}
const envIm = c => ENVI[c] || (GCACHE.painting && GCACHE.miss.add(c), ENVQ[c] || envWant(c, { count: true }), null);   // the atlas, or null while it is on its way
{ const all = Object.keys(ENV_ATLAS), first = SF_ART.remote ? all.filter(c => ENV_START.includes(c)) : all;
  Promise.all(first.map(c => envWant(c, { count: true }))).then(() => { ENVOK = true; envStartOk(); });
  for (const c of all) if (!first.includes(c)) SF_ART.whenQuiet(() => SF_ART.saver() ? null : envWant(c, { low: true })); }
const HPX = 39.19;   // screen px per world unit of height
function envDraw(g, id, wx, wy, h, alpha) {
  const fire = VFX.FIRES[id]; const s = ENV_SPR[fire ? VFX.fireCold(id) : id]; if (!s) return; const im = envIm(s[0]); if (!im) return;
  const X = Math.round(SX(wx, wy) - s[5]), Y = Math.round(SY(wx, wy) - (h || 0) * HPX - s[6]);
  if (COVER.on && !(alpha < 1) && coversYou(X, Y, s[3], s[4])) alpha = .45;
  if (GCACHE.painting) { const b = GCACHE.box; if (X > b[2] + 8 || Y > b[3] + 8 || X + s[3] < b[0] - 8 || Y + s[4] < b[1] - 8) return; }   // the ground is painted a block at a time (gcPaint)
  if (s[7]) return envDrawFlip(g, im, s, X, Y, alpha);
  const sw = typeof wxSway === 'function' ? wxSway(id, wx, wy, s[6]) : 0;   // trees lean with the wind, feet still (src/weather-fx.js)
  if (alpha !== undefined && alpha < 1) { const a = g.globalAlpha; g.globalAlpha = a * alpha; if (sw) wxLeaning(g, im, s[1], s[2], s[3], s[4], X, Y, sw); else g.drawImage(im, s[1], s[2], s[3], s[4], X, Y, s[3], s[4]); g.globalAlpha = a; }
  else if (sw) wxLeaning(g, im, s[1], s[2], s[3], s[4], X, Y, sw);
  else g.drawImage(im, s[1], s[2], s[3], s[4], X, Y, s[3], s[4]);
  if (fire) VFX.fireOver(g, id, X + s[5], Y + s[6]);
}
/* Mirrored sprites: in the 2:1 isometric view a left-right mirror swaps the world X and Y axes, so a roof or gable drawn with its
   ridge along X ("\\" on screen) becomes the same piece with its ridge along Y ("/"). kitMirror('roof_slate_far_x') registers
   'roof_slate_far_z' pointing at the same atlas cell, flagged [7] = 1; envDraw draws it from a mirrored copy of the atlas. */
function kitMirror(id) {
  const zid = id.replace(/_x(_b)?$/, '_z$1'); if (zid === id || ENV_SPR[zid]) return zid; const s = ENV_SPR[id]; if (!s) return id;
  ENV_SPR[zid] = [s[0], s[1], s[2], s[3], s[4], s[3] - s[5], s[6], 1]; return zid;
}
const ENVM = {};
function envDrawFlip(g, im, s, X, Y, alpha) {
  let m = ENVM[s[0]]; if (!m) { if (!im.width) return; m = ENVM[s[0]] = document.createElement('canvas'); m.width = im.width; m.height = im.height; const c = m.getContext('2d'); c.translate(im.width, 0); c.scale(-1, 1); c.drawImage(im, 0, 0); }
  const sx = m.width - s[1] - s[3], a = g.globalAlpha; if (alpha !== undefined && alpha < 1) g.globalAlpha = a * alpha;
  g.drawImage(m, sx, s[2], s[3], s[4], X, Y, s[3], s[4]); g.globalAlpha = a;
}
/* ---- edge colliders (walls, props) bucketed per tile ---- */
const ECOL = new Map();
function addCol(x0, y0, x1, y1) { const r = [x0, y0, x1, y1]; for (let y = Math.floor(y0 - .5); y <= Math.floor(y1 + .5); y++) for (let x = Math.floor(x0 - .5); x <= Math.floor(x1 + .5); x++) { const k = y * W + x; let a = ECOL.get(k); if (!a) ECOL.set(k, a = []); a.push(r); } return r; }
function colBlocked(x, y, r) { const k = Math.floor(y) * W + Math.floor(x), a = ECOL.get(k); if (a) for (const c of a) if (x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return true;
  const ds = DOORK.get(k); if (ds) for (const d of ds) { const c = d.col; if (!d.open && x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return true; } return false; }
function addSprCol(id, ax, ay) { const m = ENV_COL[id]; if (!m) return; const wall = SF_COLLISION.SIGHT_WALL(id); for (const c of m) { const r = addCol(ax + c[0], ay + c[1], ax + c[2], ay + c[3]); if (wall) SIGHT_R.add(r); } }
/* O-01 (PL-05 audit, 2026-12-17): the town kit's walls and corner posts stop sight as they stop walking (SF_COLLISION.SIGHT_WALL);
   SIGHT_R marks them (for the export too: src/online.js onWorldSource, the world's sight list); SCOL buckets them per tile for
   los, built once the world stands (genWorld's end: the Anniabreen stretch moves colliders after they are placed) */
const SCOL = new Map(), SIGHT_R = new Set();
let SMASK = null, DOORS_SHUT = 0;   // SMASK: 1 on every tile with a sight wall bucketed; DOORS_SHUT: closed doors (setDoor), 0 = los skips doors
function scolBuild() { SCOL.clear(); SMASK = new Uint8Array(W * H); for (const r of SIGHT_R) SF_COLLISION.bucket(SCOL, W, r, SMASK); }
/* ---- placed pieces bucketed per tile; each has its own sort depth ---- */
const PIECES = new Map();
function place(id, x, y, o) { o = o || {}; const p = { id, x, y, h: o.h || 0, d: o.d !== undefined ? o.d : x + y, grp: o.grp || null, near: !!o.near, roof: !!o.roof }; const bx = o.bx !== undefined ? o.bx : x, by = o.by !== undefined ? o.by : y; const k = Math.floor(by) * W + Math.floor(bx); let a = PIECES.get(k); if (!a) PIECES.set(k, a = []); a.push(p); if (o.col) addSprCol(id, x, y); return p; }
const KBUILD = [];
/* ---- doors: each kit doorway keeps its placed leaf. Open by default (older saves have no door state); a closed
   leaf swaps to door_closed_x and adds its own edge collider. The frame's side colliders never change. ---- */
const DOORS = [], DOORK = new Map();
function regDoor(x, y, leaf, mat, axis) {
  axis = axis || 'x'; const m = ENV_COL['door_closed_' + axis][0], d = { x, y, key: x + ',' + y, leaf, openId: leaf.id, mat, axis, open: true, cd: 0, col: [x + m[0], y + m[1], x + m[2], y + m[3]] };
  for (let ty = Math.floor(d.col[1] - .5); ty <= Math.floor(d.col[3] + .5); ty++) for (let tx = Math.floor(d.col[0] - .5); tx <= Math.floor(d.col[2] + .5); tx++) { const k = ty * W + tx; let a = DOORK.get(k); if (!a) DOORK.set(k, a = []); a.push(d); }
  DOORS.push(d); return d;
}
/* the middle of a doorway: an X-wall door spans x..x+1 on its edge y; a Z-wall door (east or west wall) spans y..y+1 on its edge x */
const doorMid = d => d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y];
function setDoor(d, open) { if (d.open !== open) { NAV.epoch++; DOORS_SHUT += open ? -1 : 1; } d.open = open; d.leaf.id = open ? d.openId : 'door_closed_' + (d.axis || 'x'); if (P && P.cx) { P.cx.doors = P.cx.doors || {}; if (open) delete P.cx.doors[d.key]; else P.cx.doors[d.key] = 0; } }
function applyDoorState() { const st = (P.cx && P.cx.doors) || {}; for (const d of DOORS) setDoor(d, st[d.key] !== 0); }
const doorDist = d => { const [mx, my] = doorMid(d); return Math.hypot(mx - P.x, my - P.y); };
function nearDoor(r) { let best = null, bd = r || 1.6; for (const d of DOORS) { const dd = doorDist(d); if (dd < bd) { bd = dd; best = d; } } return best; }
/* one toggle per accepted action; repeats within the debounce are swallowed; never closes on an actor */
function useDoor(d) {
  if (GT < d.cd) return; d.cd = GT + .45;
  if (d.house && typeof hoDoorRefused === 'function') { const why = hoDoorRefused(d); if (why) return log(why, '#ffb070'); }   // MP-08h-08: a player house's door (src/housing-offline.js)
  if (d.open) { const c = d.col, r = .3; if (ents.some(e => !e.gone && e.kind !== 'corpse' && !(e === P && P.ghost) && e.x + r > c[0] && e.x - r < c[2] && e.y + r > c[1] && e.y - r < c[3])) return log('Something is standing in the doorway.', '#ffb070'); }
  setDoor(d, !d.open); sndAt(d.open ? 'door.' + d.mat + '.open' : 'door.' + d.mat + '.close', { x: d.x + .1, y: d.y }, { key: 'door' + d.key });
}
/* which door, if any, a screen tap lands on: the leaf stands about one storey above its edge */
/* a tap on a door in reach is for the door, though the shop's sign hangs across it on screen: a buyer shut in with a keeper read the sign at every click (2026-12-30) */
const doorTapNear = w => { const d = doorAtScreen(w.wx, w.wy); return !!d && doorDist(d) <= 2.2; };
function doorAtScreen(wx, wy) { for (const d of DOORS) { const [mx, my] = doorMid(d), X = SX(mx, my), Y = SY(mx, my); if (Math.abs(wx - X) < 22 && wy < Y + 8 && wy > Y - 76) return d; } return null; }
/* A modular building: floor cells [x, x+w) × [y, y+d) with d even; walls on grid edges; gabled roof pairs along X; door on the south or north edge */
/* o (optional): open = 'S' or 'N' (true = the door side): that wall is left open (forge, stalls, sheds) with timber posts
   every three tiles and a beam (kit art when the material has it); chimney = [x, y, id] places a stack */
function kitBuilding(x, y, w, d, doorSide, mat, role, o) {
  if (((doorSide === 'E' || doorSide === 'W') && !(o && o.gable)) || (o && o.turn && (doorSide === 'S' || doorSide === 'N'))) return kitBuildingZ(x, y, w, d, doorSide, mat, role, o);
  o = o || {}; const K = o.kmat || kitMat(mat), wall = K.wall, B = { x, y, w, h: d, role, cx: x + w / 2, cy: y + d / 2, kit: true, mat };   // o.kmat: a material set of its own (a player house's look, src/houselooks.js)
  const open = o.open === true ? doorSide : o.open, openY = open === 'S' ? y + d : open === 'N' ? y : null, kitOpen = !!ENV_SPR.post_timber;
  const gab = o.gable && (doorSide === 'E' || doorSide === 'W');   // gable door: on a short end wall (east or west) of the ridge-along-X building
  const doorX = !doorSide ? null : gab ? (doorSide === 'E' ? x + w : x) : o.doorAt !== undefined ? o.doorAt : x + (w >> 1), doorY = gab ? (o.doorAt !== undefined ? o.doorAt : y + (d >> 1)) : doorSide === 'S' ? y + d : y;
  B.door = !doorSide ? null : gab ? { x: doorX, y: doorY, side: doorSide, open: false, axis: 'z' } : { x: doorX, y: doorY, side: doorSide, open: !!open };
  const cut = kitCut(o.cut, x, y, w, d), corner0 = o.skipCorners || null;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) tSet(x + i, y + j, T.FL);
  B.floor = K.floor;
  const grp = B; const near = (ex, ey, axis) => axis === 'x' ? ey === y + d : ex === x + w;
  const alt = (id, n) => (n & 1) && ENV_SPR[id + '_b'] ? id + '_b' : id; // half-period texture variant on odd tiles
  for (let i = 0; i < w; i++) for (const ey of [y, y + d]) {
    if (ey === openY) {
      if (kitOpen && ENV_SPR.beam_timber_x) place('beam_timber_x', x + i, ey, { d: x + i + .5 + ey, grp, near: ey === y + d });
      if (i && i % 3 === 0) place(kitOpen ? 'post_timber' : K.corner, x + i, ey, { d: x + i + ey + .02, grp, near: ey === y + d, col: true });
      continue; }
    if (cut('x', x + i, ey)) continue;
    const isDoor = !gab && ey === doorY && x + i === doorX; const win = !isDoor && (i % 3 === 1);
    const id = isDoor ? `wall_${wall}_doorframe_x` : win ? `wall_${wall}_window_x` : `wall_${wall}_x`;
    place(alt(id, x + i), x + i, ey, { d: x + i + .5 + ey, grp, near: near(x + i, ey, 'x'), col: true });
    if (isDoor) { regDoor(x + i, ey, place(doorSide === 'S' ? 'door_open_left_x' : 'door_open_right_x', x + i, ey, { d: x + i + .52 + ey, grp, near: near(x + i, ey, 'x') }), K.door); if (doorSide === 'S') { place('foundation_step_x', x + i, ey, { d: x + i + ey + .3 }); place('lantern_wall_lit', x + i + .88, ey + .12, { h: 1.58, d: x + i + ey + 1.05, grp, near: true }); LIGHTS.push({ x: x + i + 1, y: ey + .3, r: 4 }); } }
  }
  for (let j = 0; j < d; j++) for (const ex of [x, x + w]) { if (cut('z', ex, y + j)) continue; const isDoor = gab && ex === doorX && y + j === doorY, win = !isDoor && j % 2 === 1, id = isDoor ? `wall_${wall}_doorframe_z` : `wall_${wall}_${win ? 'window_' : ''}z`;
    place(alt(ENV_SPR[id] ? id : `wall_${wall}_z`, y + j), ex, y + j, { d: ex + y + j + .5, grp, near: near(ex, y + j, 'z'), col: true });
    if (isDoor) { regDoor(ex, y + j, place(doorSide === 'E' ? 'door_open_left_z' : 'door_open_right_z', ex, y + j, { d: ex + y + j + .52, grp, near: near(ex, y + j, 'z') }), K.door, 'z');
      if (doorSide === 'E') { place('foundation_step_z', ex, y + j, { d: ex + y + j + .3 }); place('lantern_wall_lit', ex + .12, y + j + .88, { h: 1.58, d: ex + y + j + 1.05, grp, near: true }); LIGHTS.push({ x: ex + .3, y: y + j + 1, r: 4 }); } } }
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + d], [x + w, y + d]]) if (!(corner0 && corner0.has(cx + ',' + cy))) place(cy === openY && kitOpen ? 'post_timber' : K.corner, cx, cy, { d: cx + cy + .02, grp, near: cx === x + w || cy === y + d, col: true });
  // roof: gabled pairs along X, back to front; drawn as one group just behind the front corner
  const vF = K.vergeFar || K.roofFar.replace('roof_slate_', 'roof_slate_verge_'), vN = K.vergeNear || K.roofNear.replace('roof_slate_', 'roof_slate_verge_'), KIT_VALLEY = K.valley || KIT_VALLEY0;   // slate overhang past each gable
  const joinW = o.join === 'W' && o.valley, va = o.valley && o.valley.a0 !== undefined ? o.valley : null;   // L wings: see kitBuildingL
  const roof = []; for (let z = y; z < y + d; z += 2) {
    // back to front: the far gable end and its verge first, so the slopes cover it; the near gable end and its verge last
    if (joinW) roof.push([alt(KIT_VALLEY.c, x - 1), x - 1, z], [alt(KIT_VALLEY.d, x - 1), x - 1, z + 1]);   // the wing's half of the valley, on the main roof's last column
    else { if (vF && ENV_SPR[vF]) roof.push([vF, x - .16, z], [vN, x - .16, z + 1]);
      roof.push([K.gableFar, x, z], [K.gableNear, x, z + 1]); }
    for (let i = 0; i < w; i++) { roof.push([alt(K.roofFar, x + i), x + i, z]);
      const vi = va && z + 2 >= y + d && x + i >= va.a0 && x + i < va.a1 ? (x + i - va.a0) & 1 : -1;   // the main roof's half of the valley over a wing
      roof.push([alt(vi < 0 ? K.roofNear : vi ? KIT_VALLEY.b : KIT_VALLEY.a, x + i), x + i, z + 1]); }
    roof.push([K.gableFar, x + w, z], [K.gableNear, x + w, z + 1]);
    if (vF === K.roofFar) roof.push([vF, x + w - 1 / 32, z], [vN, x + w - 1 / 32, z + 1]);   // a shingle roof reaches past the gable with one more tile: a pixel of overlap, or the gable shows through the joint as a dotted line
    if (vF && ENV_SPR[vF]) roof.push([vF, x + w, z], [vN, x + w, z + 1]); }
  if (o.chimney === false) { } else if (o.chimney) roof.push([o.chimney[2] || K.chimney, o.chimney[0], o.chimney[1]]); else if (K.chimney && mat !== 'whitewash') roof.push([K.chimney, x + .45, y + .8]);
  B.roof = roof; place('__roof', x, y, { d: x + w + y + d - .4, grp, roof: true, bx: x + (w >> 1), by: y + (d >> 1) });
  KBUILD.push(B); BUILD.push(B); return B;
}
/* The same building turned a quarter: ridge and long walls along Y ("/" on screen), door on the east or west wall (doorSide 'E' / 'W').
   w (along X) must be even: the gabled roof pairs run along Y. Walls use the kit's own _z / _x art; the roof and gables are the X
   pieces mirrored (kitMirror), which is exactly the X building with the world X and Y swapped. Mirrored slopes sit on the long Z
   walls and mirrored gables on the short X walls, so they are lifted or lowered by the height difference between those walls. */
function kitBuildingZ(x, y, w, d, doorSide, mat, role, o) {
  o = o || {}; const K = o.kmat || kitMat(mat), wall = K.wall, B = { x, y, w, h: d, role, cx: x + w / 2, cy: y + d / 2, kit: true, mat, axis: 'z' };
  const open = o.open === true ? doorSide : o.open, openX = open === 'E' ? x + w : open === 'W' ? x : null, kitOpen = !!ENV_SPR.post_timber;
  const gab = doorSide === 'S' || doorSide === 'N';   // gable door: on a short end wall (south or north), as the unturned building's door
  const doorX = !doorSide ? null : gab ? (o.doorAt !== undefined ? o.doorAt : x + (w >> 1)) : doorSide === 'E' ? x + w : x, doorY = gab ? (doorSide === 'S' ? y + d : y) : o.doorAt !== undefined ? o.doorAt : y + (d >> 1);
  B.door = !doorSide ? null : { x: doorX, y: doorY, side: doorSide, open: !!open, axis: gab ? 'x' : 'z' };
  const cut = kitCut(o.cut, x, y, w, d), corner0 = o.skipCorners || null;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) tSet(x + i, y + j, T.FL);
  B.floor = K.floor;
  const grp = B, alt = (id, n) => (n & 1) && ENV_SPR[id + '_b'] ? id + '_b' : id;
  // the long walls (west and east), door and windows; the east wall is the near one the camera sees
  for (let j = 0; j < d; j++) for (const ex of [x, x + w]) {
    if (ex === openX) {
      if (kitOpen && ENV_SPR.beam_timber_x) place(kitMirror('beam_timber_x'), ex, y + j, { d: ex + y + j + .5, grp, near: ex === x + w });
      if (j && j % 3 === 0) place(kitOpen ? 'post_timber' : K.corner, ex, y + j, { d: ex + y + j + .02, grp, near: ex === x + w, col: true });
      continue; }
    if (cut('z', ex, y + j)) continue;
    const isDoor = !gab && ex === doorX && y + j === doorY, win = !isDoor && (j % 3 === 1);
    const id = isDoor ? `wall_${wall}_doorframe_z` : win ? `wall_${wall}_window_z` : `wall_${wall}_z`;
    place(alt(ENV_SPR[id] ? id : `wall_${wall}_z`, y + j), ex, y + j, { d: ex + y + j + .5, grp, near: ex === x + w, col: true });
    if (isDoor) { regDoor(ex, y + j, place(doorSide === 'E' ? 'door_open_left_z' : 'door_open_right_z', ex, y + j, { d: ex + y + j + .52, grp, near: ex === x + w }), K.door, 'z');
      if (doorSide === 'E') { place('foundation_step_z', ex, y + j, { d: ex + y + j + .3 }); place('lantern_wall_lit', ex + .12, y + j + .88, { h: 1.58, d: ex + y + j + 1.05, grp, near: true }); LIGHTS.push({ x: ex + .3, y: y + j + 1, r: 4 }); } }
  }
  // the short gable-end walls (north and south)
  for (let i = 0; i < w; i++) for (const ey of [y, y + d]) { if (cut('x', x + i, ey)) continue; const isDoor = gab && ey === doorY && x + i === doorX, win = !isDoor && i % 2 === 1, id = isDoor ? `wall_${wall}_doorframe_x` : `wall_${wall}_${win ? 'window_' : ''}x`;
    place(alt(id, x + i), x + i, ey, { d: x + i + ey + .5, grp, near: ey === y + d, col: true });
    if (isDoor) { regDoor(x + i, ey, place(doorSide === 'S' ? 'door_open_left_x' : 'door_open_right_x', x + i, ey, { d: x + i + .52 + ey, grp, near: ey === y + d }), K.door);
      if (doorSide === 'S') { place('foundation_step_x', x + i, ey, { d: x + i + ey + .3 }); place('lantern_wall_lit', x + i + .88, ey + .12, { h: 1.58, d: x + i + ey + 1.05, grp, near: true }); LIGHTS.push({ x: x + i + 1, y: ey + .3, r: 4 }); } } }
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + d], [x + w, y + d]]) if (!(corner0 && corner0.has(cx + ',' + cy))) place(cx === openX && kitOpen ? 'post_timber' : K.corner, cx, cy, { d: cx + cy + .02, grp, near: cx === x + w || cy === y + d, col: true });
  // roof: the X building's pieces mirrored, pairs along Y, back (west) to front (east)
  const wx = ENV_SPR[`wall_${wall}_x`], wz = ENV_SPR[`wall_${wall}_z`], lift = wx && wz ? (wz[6] - wx[6]) / 32 : 0;   // + : the Z walls stand taller
  const M = kitMirror, rF = M(K.roofFar), rN = M(K.roofNear), gF = M(K.gableFar), gN = M(K.gableNear);
  const vF0 = K.vergeFar || K.roofFar.replace('roof_slate_', 'roof_slate_verge_'), vF = ENV_SPR[vF0] ? M(vF0) : null, vN = vF ? M(K.vergeNear || K.roofNear.replace('roof_slate_', 'roof_slate_verge_')) : null, KIT_VALLEY = K.valley || KIT_VALLEY0;
  const S = (id, px, py, up) => [id, px - up, py - up];   // raise a piece by `up` (x+y) units: SY drops 2·HH px per unit
  const joinN = o.join === 'N' && o.valley, va = o.valley && o.valley.a0 !== undefined ? o.valley : null;   // L wings: see kitBuildingL
  const roof = []; for (let z = x; z < x + w; z += 2) {
    if (joinN) roof.push(S(M(alt(KIT_VALLEY.c, y - 1)), z, y - 1, lift), S(M(alt(KIT_VALLEY.d, y - 1)), z + 1, y - 1, lift));   // the wing's half of the valley, on the main roof's last row
    else { if (vF) roof.push(S(vF, z, y - .16, lift), S(vN, z + 1, y - .16, lift));
      roof.push(S(gF, z, y, -lift), S(gN, z + 1, y, -lift)); }
    for (let j = 0; j < d; j++) { roof.push(S(alt(rF, y + j), z, y + j, lift));
      const vj = va && z + 2 >= x + w && y + j >= va.a0 && y + j < va.a1 ? (y + j - va.a0) & 1 : -1;   // the main roof's half of the valley beside a wing
      roof.push(S(vj < 0 ? alt(rN, y + j) : M(alt(vj ? KIT_VALLEY.b : KIT_VALLEY.a, y + j)), z + 1, y + j, lift)); }
    roof.push(S(gF, z, y + d, -lift), S(gN, z + 1, y + d, -lift));
    if (vF0 === K.roofFar && vF) roof.push(S(vF, z, y + d - 1 / 32, lift), S(vN, z + 1, y + d - 1 / 32, lift));   // as in kitBuilding: no gable showing through the joint
    if (vF) roof.push(S(vF, z, y + d, lift), S(vN, z + 1, y + d, lift)); }
  if (o.chimney === false) { } else if (o.chimney) roof.push([o.chimney[2] || K.chimney, o.chimney[0], o.chimney[1]]); else if (K.chimney && mat !== 'whitewash') roof.push([K.chimney, x + .8, y + .45]);
  B.roof = roof; place('__roof', x, y, { d: x + w + y + d - .4, grp, roof: true, bx: x + (w >> 1), by: y + (d >> 1) });
  KBUILD.push(B); BUILD.push(B); return B;
}
/* L-shaped buildings (Building shapes Stage 3, docs/design/BUILDING_SHAPES.md). A main block plus one wing at right angles, sharing
   floor and walls: the main block's wall is left open where the wing joins, and the two roofs meet in valleys. Roofs are 2-tile
   gabled pairs, so a wing's ridges run into the main block's last ridge: on that row the tiles are valley pieces (KIT_VALLEY,
   tools/envkit roof_cut), the main roof's half (a / b) and the wing's half (c / d) drawn mirrored with the wing's own roof, so the
   wing's slopes keep the light of its other mirrored tiles. Two layouts, mirror images of each other:
   - main block unturned (ridge along X): the wing hangs south (towards the camera) from its west or east end, ridge along Y;
   - main block turned (o.turn, ridge along Y): the wing runs east from its north or south end, ridge along X.
   o.wing = { at: 'W' | 'E' (unturned main) or 'N' | 'S' (turned main), w, d, door }; wing.w is even (unturned main) and wing.d
   even (turned main), as for any building of that orientation. doorSide / o.doorAt place the main block's door; it must sit on wall
   the wing does not cover. wing.door: 'S' | 'E' | 'W' (south wing) or 'E' | 'S' | 'N' (east wing), or none.
   The wing is its own KBUILD record (role 'wing', .main = the main block): rectangle tests, floors and decor see both rectangles;
   insideBuild answers with the main block, so the whole roof fades together. Needs the slate roof (the kit's valley art); other
   roofs get the same footprint with the wing's gable butted against the main eave. */
const KIT_VALLEY0 = { a: 'roof_slate_valley_a_x', b: 'roof_slate_valley_b_x', c: 'roof_slate_valley_c_x', d: 'roof_slate_valley_d_x' };
function kitCut(c, x, y, w, d) {
  if (!c) return () => false; const a0 = c.a0 !== undefined ? c.a0 : -1e9, a1 = c.a1 !== undefined ? c.a1 : 1e9;
  if (c.side === 'S' || c.side === 'N') { const ey0 = c.side === 'S' ? y + d : y; return (ax, ex, ey) => ax === 'x' && ey === ey0 && ex >= a0 && ex < a1; }
  const ex0 = c.side === 'E' ? x + w : x; return (ax, ex, ey) => ax === 'z' && ex === ex0 && ey >= a0 && ey < a1;
}
function kitBuildingL(x, y, w, d, doorSide, mat, role, o) {
  const wg = o.wing, K = o.kmat || kitMat(mat), KIT_VALLEY = K.valley || KIT_VALLEY0, slate = (K.roofFar === 'roof_slate_far_x' || !!K.valley) && ['a', 'b', 'c', 'd'].every(k => !!ENV_SPR[KIT_VALLEY[k]]);
  const base = Object.assign({}, o); delete base.wing; delete base.turn;
  const corners = (bx, by, bw, bd) => new Set([[bx, by], [bx + bw, by], [bx, by + bd], [bx + bw, by + bd]].map(c => c[0] + ',' + c[1]));
  let A, Wg; const turned = !!o.turn || ((doorSide === 'E' || doorSide === 'W') && !o.gable);   // as kitBuilding decides: an east or west door turns the block
  if (!turned) {   // main ridge along X; the wing hangs south from one end
    const wx = wg.at === 'E' ? x + w - wg.w : x, wy = y + d;
    A = kitBuilding(x, y, w, d, doorSide, mat, role, Object.assign(base, { cut: { side: 'S', a0: wx, a1: wx + wg.w }, valley: slate && { a0: wx, a1: wx + wg.w } }));
    Wg = kitBuildingZ(wx, wy, wg.w, wg.d, wg.door || null, mat, 'wing', { join: 'N', valley: slate, cut: { side: 'N' }, skipCorners: corners(x, y, w, d), chimney: false, kmat: o.kmat });
  } else {         // main ridge along Y; the wing runs east from one end
    const wy = wg.at === 'S' ? y + d - wg.d : y, wx = x + w;
    A = kitBuildingZ(x, y, w, d, doorSide, mat, role, Object.assign(base, { cut: { side: 'E', a0: wy, a1: wy + wg.d }, valley: slate && { a0: wy, a1: wy + wg.d } }));
    Wg = kitBuilding(wx, wy, wg.w, wg.d, wg.door || null, mat, 'wing', { join: 'W', valley: slate, cut: { side: 'W' }, skipCorners: corners(x, y, w, d), gable: wg.door === 'E', chimney: false, kmat: o.kmat });
  }
  Wg.main = A; Wg.floor = A.floor; A.wings = [Wg]; A.lshape = turned ? 'E' + wg.at : 'S' + wg.at;
  return A;
}
if (typeof window !== 'undefined') window.__KIT = { kitBuilding, kitBuildingL, envDraw, ENV_SPR, SX: (x, y) => SX(x, y), SY: (x, y) => SY(x, y) };   // test and survey hook (screenshots of both orientations)
function insideBuild(px, py) { for (const b of KBUILD) if (px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h) return b.main || b; return null; }   // an L wing answers with its main block
/* ---- ground mapping ---- */
const VAR = h => (h % 7 === 0 ? 2 : h % 5 === 0 ? 3 : 1);
function envGroundId(t, x, y, wf) {
  const h = hash(x, y);
  switch (t) {
    case T.G: case T.TR: case T.RK: case T.BS: case T.BC: return 'ground_grass_' + VAR(h);
    case T.DI: case T.BL: case T.CH: case T.FP: return 'ground_dirt_' + VAR(h);
    case T.RD: case T.AK: case T.LP: case T.SBR: return 'ground_cobble_' + VAR(h);
    case T.GV: return 'ground_grass_' + VAR(h);
    case T.CP: return 'ground_dirt_' + VAR(h);
    case T.SA: case T.SB: case T.SC: return 'ground_sand_' + VAR(h);
    case T.HB: return 'ground_mud_' + VAR(h);
    case T.MR: case T.RB: return 'ground_mud_' + VAR(h);
    case T.SH: return 'ground_water_shallow_' + (h % 3 + 1);
    case T.WA: case T.BR: return 'ground_water_' + (h % 3 + 1);
    case T.FL: case T.DR: case T.FG: case T.AN: case T.BN: case T.ST: case T.FN: return insideBuildTile(x, y) ? 'ground_cobble_1' : 'ground_grass_1';
  }
  return null;
}
function insideBuildTile(x, y) { for (const b of KBUILD) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b; return null; }
const isWet = t => t === T.WA || t === T.SH || t === T.BR || t === T.SBR;
/* overlays drawn after the whole ground pass: shorelines, floors, decks */
function envOverlay(g, t, x, y) {
  if (kitOverlay(g, t, x, y) && !insideBuildTile(x, y)) return;
  if (t === T.FL || t === T.DR || t === T.FG || t === T.AN || t === T.BN || t === T.ST) { const b = insideBuildTile(x, y); if (b) return envDraw(g, kitFloorId(b.floor, x, y), x, y); }
  if (t === T.BR) { const ax = tAt(x - 1, y) === T.BR || tAt(x + 1, y) === T.BR, az = tAt(x, y - 1) === T.BR || tAt(x, y + 1) === T.BR; envDraw(g, ax && !az ? 'boardwalk_straight_x' : az && !ax ? 'boardwalk_straight_z' : 'pier_platform', x, y); return; }
  if (t === T.SB || t === T.SC) { const X = Math.round(SX(x + .5, y + .5)), Y = Math.round(SY(x + .5, y + .5)), h = hash(x, y); g.fillStyle = t === T.SB ? '#efe6d2' : '#f4f4f0'; for (let k = 0; k < 6; k++) g.fillRect(X - 12 + ((h >> (k * 3)) % 24), Y - 5 + ((h >> (k * 2 + 1)) % 10), t === T.SB ? 3 : 4, 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X - 4, Y + 2, 8, 1); }
  if (worldOverlay(g, t, x, y)) return;   // the world kit blends shorelines and every other edge itself
  if (!isWet(t) && levelAt(x, y) === 0) { const m = (isWet(tAt(x - 1, y)) ? 1 : 0) | (isWet(tAt(x + 1, y)) ? 2 : 0) | (isWet(tAt(x, y - 1)) ? 4 : 0) | (isWet(tAt(x, y + 1)) ? 8 : 0); if (m) envDraw(g, 'shore_sand_' + String(m).padStart(2, '0'), x, y); }
}
/* ---- tall tiles drawn with kit sprites ---- */
function envTall(g, t, x, y) {
  if (cemTall(g, t, x, y)) return true;   // cemetery kit fences and headstones (src/cemeteries.js)
  if (abTall(g, t, x, y)) return true;   // Abeerdoom's cemetery: the cemetery kit's iron fence and headstones (src/abeerdoom.js)
  if (worldTall(g, t, x, y)) return true;   // world kit trees and cliffs (src/envkit-world.js)
  const h = hash(x, y), cx = x + .5, cy = y + .5;
  const station = t === T.FG ? 'forge_hearth' : t === T.AN ? 'anvil_stump' : t === T.BN ? 'int_workbench' : t === T.ST ? 'td_alchemy_table' : t === T.FP ? 'cp_fire' : t === T.AK ? 'rm_shrine' : t === 31 ? 'rm_boundary' : null;
  if (station && ENV_SPR[station]) { envDraw(g, station, cx, cy); return true; }
  if (t === T.TR) { const o = RES.get(y * W + x); if (o && o.n <= 0) { envDraw(g, 'stump_cut', cx, cy); return true; } const z = zoneAt(x, y); const pool = (z === 'pine' || z === 'homes' ? ['tree_salt_pine', 'tree_nspruce_a', 'tree_salt_pine', 'tree_nspruce_b', 'tree_salt_pine', 'tree_autumn_birch', 'tree_nspruce_e'] : z === 'ashfen' || z === 'silt' || z === 'camp' ? ['tree_dead_snag', 'tree_ndead_a', 'tree_marsh_oak', 'tree_nbog_b', 'tree_dead_snag'] : ['tree_salt_pine', 'tree_nspruce_a', 'tree_marsh_oak', 'tree_noak_b', 'tree_salt_pine', 'tree_nspruce_d', 'tree_autumn_birch', 'tree_naspen_b', 'tree_salt_pine', 'tree_nspruce_b']).filter(id => ENV_SPR[id]); envDraw(g, pool[h % pool.length], cx + ((h >> 4) % 5 - 2) * .05, cy); return true; }
  if (t === T.RK) { const o = RES.get(y * W + x), sv0 = P && P.cx && o && P.cx.survey[y * W + x]; envDraw(g, 'boulder_moss', cx, cy); if (o && o.n <= 0) { g.fillStyle = 'rgba(30,28,26,.55)'; g.fillRect(Math.round(SX(cx, cy)) - 10, Math.round(SY(cx, cy)) - 20, 20, 3); return true; } if (isQuayNode(x, y)) { g.fillStyle = '#ffd23a'; g.fillRect(Math.round(SX(cx, cy)) + 9, Math.round(SY(cx, cy)) - 30, 2, 12); g.fillRect(Math.round(SX(cx, cy)) + 11, Math.round(SY(cx, cy)) - 30, 6, 4); } g.fillStyle = sv0 && sv0.gen === o.gen && sv0.id ? SF.METAL[sv0.id].col : '#b08a50'; g.fillRect(Math.round(SX(cx, cy)) - 6, Math.round(SY(cx, cy)) - 18, 3, 2); g.fillRect(Math.round(SX(cx, cy)) + 4, Math.round(SY(cx, cy)) - 12, 2, 2); return true; }
  if (t === T.RB) { envDraw(g, 'reeds_salt', cx - .15, cy); envDraw(g, 'reeds_salt', cx + .2, cy + .15); return true; }
  if (t === T.MR) { envDraw(g, 'shrub_marsh', cx, cy); return true; }
  if (t === T.HB) { envDraw(g, 'shrub_marsh', cx, cy); g.fillStyle = '#c8e070'; g.fillRect(Math.round(SX(cx, cy)) - 2, Math.round(SY(cx, cy)) - 20, 3, 3); return true; }
  if (t === T.LP) { envDraw(g, 'lantern_post', cx, cy); return true; }
  if (t === T.CH && !levelAt(x, y)) { envDraw(g, 'chest_iron', cx, cy); return true; }
  if (t === T.FN) { const fx = tAt(x - 1, y) === T.FN || tAt(x + 1, y) === T.FN, fz = tAt(x, y - 1) === T.FN || tAt(x, y + 1) === T.FN, stone = insideQuayBox(x, y);
    const k = stone ? 'stone' : 'wood'; if (fx) envDraw(g, `fence_${k}_x`, x, cy); if (fz) envDraw(g, `fence_${k}_z`, cx, y); envDraw(g, `fence_${k}_post`, cx, cy); return true; }
  return false;
}
function insideQuayBox(x, y) { const q = ZONES.quay; return x >= q.x0 - 1 && x <= q.x1 + 1 && y >= q.y0 - 1 && y <= q.y1 + 1; }
const PIECE_IN = { f: -1, x: 0, y: 0, b: null };   // the building the player stands in, looked up once a frame, not once for every wall in view
function drawPiece(g, p) { COVER.on = !p.roof && (!p.grp || !!p.draw) && coverAim(p.d); try { drawPieceOf(g, p); } finally { COVER.on = false; } }
/* whatever stands in front of you and covers you fades (.45), as walls, roofs, trees and lamps already did: a statue, a market stall, a
   shop's bookcase or hearth seen through its faded wall, a tower (2027-01-01: you vanished behind some 1,200 spots of the towns and
   dungeons). Only what hides the whole body does, head to knee, so a table or a fence in front of you stays solid. COVER.x, y: your feet on screen */
const COVER = { on: false, x: 0, y: 0 };
const LM_COVER = { gate: [28, 96], cart_scale: [64, 110], bw_stone: [16, 80] };   // landmarks painted in code: half width and height of what can stand over you
function coverAim(d) {
  if (!P || P.gone) return false; const vx = VIEW ? P.x - VIEW.dx : P.x, vy = VIEW ? P.y - VIEW.dy : P.y; if (d <= vx + vy || d > vx + vy + 18) return false;
  COVER.x = SX(vx, vy); COVER.y = SY(vx, vy) - (VIEW ? STOREY_PX : 0); return true;
}
const coversYou = (X, Y, w, h) => { const m = Math.min(4, w * .08); return X + m <= COVER.x - 6 && X + w - m >= COVER.x + 6 && Y <= COVER.y - 46 && Y + h >= COVER.y - 14; };
function drawPieceOf(g, p) {
  if (p.draw) {
    const b = COVER.on && LM_COVER[p.lm]; if (!b || !coversYou(SX(p.x, p.y) - b[0], SY(p.x, p.y) - b[1], 2 * b[0], b[1])) return p.draw(g, p);
    const a = g.globalAlpha; g.globalAlpha = a * .45; try { return p.draw(g, p); } finally { g.globalAlpha = a; }
  }
  const fade = tallHides(p);
  if (P && (PIECE_IN.f !== NPM.frame || PIECE_IN.x !== P.x || PIECE_IN.y !== P.y)) { PIECE_IN.f = NPM.frame; PIECE_IN.x = P.x; PIECE_IN.y = P.y; PIECE_IN.b = insideBuild(P.x, P.y); }
  const ST = VIEW, inB = P && (ST ? ST.host : PIECE_IN.b), G = p.grp && (p.grp.main || p.grp);   // an L wing fades with its main block; upstairs you are in the storey's host
  if (G && G.storey && storeyHides(p, G, inB, ST)) return;   // two storeys (src/storeys.js): the floor you are not on stays hidden
  if (p.roof) { const inside = inB === G, lift = G.storey ? STOREY_H : 0; if (inside && lift) return; for (const [id, x, y] of p.grp.roof) envDraw(g, id, x, y, lift, inside ? .12 : roofTileHides(p.grp, x, y, lift) ? .3 : 1); return; }
  const al = p.part ? (wallHides(p) ? .3 : 1) : p.near && inB === G && (!ST || p.up) ? .35 : p.grp && inB !== G && wallHides(p) ? .3 : fade ? .45 : 1;
  envDraw(g, p.id, p.x, p.y, p.h, al); DAYL.pane(g, p, al);   // a lit window (src/daylight.js)   // a partition upstairs fades only over you
}
/* A player outside a building but hidden behind it (a door on the north, far side, or walking round the back) sees the roof and the
   far walls over them fade, like standing inside. Screen test: a piece drawn after the player whose sprite reaches up over the player. */
/* a lamp post or a town tree that stands in front of you fades as the wild trees do: a newcomer fought the first rats behind one (NPE-04) */
const TALL_PROP = /lamp|lantern|tree|pine|fir/;
const tallHides = p => !p.grp && !p.wall && TALL_PROP.test(p.id || '') && hidesPlayer(p.x, p.y, p.d, 5, .9);
const HIDE_REACH = 5.5;   // storey + roof height in (x+y) units: HH = 16 px per unit
function hidesPlayer(wx, wy, d, reach, wide) {
  if (!P) return false; const px = VIEW ? P.x - VIEW.dx : P.x, py = VIEW ? P.y - VIEW.dy : P.y;   // upstairs: from the place over the host building
  const du = (wx - wy) - (px - py), ds = (wx + wy) - (px + py);
  return d > px + py && Math.abs(du) <= (wide || 1.1) && ds > 0.05 && ds <= reach;
}
function wallHides(p) { return hidesPlayer(p.x + .5, p.y, p.d, 4.5 + (p.up ? STOREY_PX / HH : 0)); }   // an upper wall reaches a storey higher
/* roof tiles over the player fade tile by tile, so only the part of a building the player is behind goes see-through */
function roofTileHides(b, x, y, lift) { const u = lift ? STOREY_PX / HH : 0, vp = VIEW ? { x: P.x - VIEW.dx, y: P.y - VIEW.dy } : P; return P && vp.x > b.x - 3 - u && vp.x < b.x + b.w + 3 + u && vp.y > b.y - 8 - u && vp.y < b.y + b.h + 1 && hidesPlayer(x + .5, y + .5, b.x + b.w + b.y + b.h - .4, HIDE_REACH + 2 + u, 4.5) && Math.hypot(x - vp.x, y - vp.y) < 8 + u; }
/* ---- town dressing: props with small colliders ---- */
function dressQuay() {
  const prop = (id, x, y) => place(id, x, y, { col: true });
  for (const [x, y] of [[40.5, 286.6], [44.5, 286.7], [50.4, 290.3], [40.6, 313.4], [47.3, 310.3]]) prop((x * 7 | 0) % 2 ? 'barrel_dock' : 'crate_shipping', x, y);
  for (const [x, y] of [[38.2, 287.3], [38.3, 312.4], [55.6, 289.6], [55.6, 310.6]]) prop('bollards_rope', x, y);
  for (const [x, y] of [[36.1, 288.1], [36.1, 313.9], [56.9, 288.1], [56.9, 313.9], [36.1, 300.5]]) place('dock_piling', x, y);
  place('net_fishing', 45.2, 289.4); place('net_fishing', 49.6, 311.6);
  place('sign_pier', 58.5, 295.5, { col: true });
  place('awning_market', 104.5, 318.6); prop('barrel_dock', 102.6, 319.2); prop('crate_shipping', 107.2, 318.9);
  prop('barrel_dock', 74.6, 276.6); prop('crate_shipping', 89.4, 276.6); prop('barrel_dock', 60.6, 322.6);
  place('stump_cut', 121.4, 318.4, { col: true }); place('shrub_marsh', 60.5, 300.5); place('shrub_marsh', 124.5, 284.5);
}

/* ================= CONTENT (M3 offline): dungeon travel, chests, traps, pets, bard, stealth, theft, venom, appraisal, repair ================= */
const TRAPS = [];
/* ================= skills in the world: every active skill's real action (rules: src/skills.js SF.SK; status: docs/skills/STATUS.md) =================
   One usage delay per skill (P.cdA), checks through skillCheck/skillUse, targets by selection or by a tap after a prompt (pickTarget). */
const SKD = SF.SK;
/* owner 12-19 (shared/rarehues.js): a rare coat travels with its animal: { hue } to spread into a pet, a save row, a ghost or a stable row, or nothing */
const rareHue = e => { const h = e && SF_RAREHUES.clean(e.type, e.hue), c = !e ? null : SF_RAREHUES.coatOk(e.coat) ? e.coat : e.kind === 'pet' ? SF_RAREHUES.coatOf(e.id) : null; return Object.assign(h ? { hue: h } : {}, c !== null ? { coat: c } : {}, e && SF.SK.qualOk(e.q) ? { q: e.q } : {}); };   // owner 12-19: its rare coat and (SK.PET_QUALITY) its quality grade travel together, and the ordinary coat it wears (its id is new each time it steps back into the world, and the coat came from the id)
const rareAlpha = e => (e && e.hue && SF_RAREHUES.ok(e.type || e.mon, e.hue) ? SF_RAREHUES.alpha(e.hue) : 1);   // the spectral coat (ultra rare) is half see-through
const petNameOf = (type, hue) => 'your ' + SF_RAREHUES.name(SF_RAREHUES.clean(type, hue), MON[type].n);
const ITEM_SKILL = {};   // item-target skills (Arms Lore, Taste Identification, treasure maps) register here; itemSkill() dispatches
const cdLeft = id => Math.max(0, ((P.cdA || {})[id] || 0) - GT);
function skillDelay(id, s) { P.cdA = P.cdA || {}; P.cdA[id] = GT + s; }
const hasInstrument = () => SF.count(P.pack, 'lute') > 0;
const monDiff = m => (MON[m.type] && MON[m.type].diff) || 30;
const HUMANOID = { smuggler: 1, bandit: 1, footpad: 1, captain: 1, orc: 1, lizardman: 1, np_brask: 1, np_marra: 1 };          // creatures that carry a pack worth snooping
const isAnimal = m => m && m.kind === 'mon' && SPECIES_CLASS[m.type] === 'animal';
const packOwner = e => e && !e.gone && ((e.kind === 'mon' && alive(e) && HUMANOID[e.type]) || (e.kind === 'npc' && e.role !== 'guard' && !e.dev));
/* a prompt for a creature or person: uses the current selection when it fits, otherwise waits for the next tap (15 s, Escape cancels) */
function pickTarget(prompt, ok, fn, useSel) {
  if (useSel !== false && P.sel && ok(P.sel)) return fn(P.sel);
  PICKT = { prompt, ok, fn, until: GT + 15 }; log(prompt, '#9fd0ff');
}
function pickTap(hits) {
  if (!PICKT) return false; if (GT > PICKT.until) { PICKT = null; return false; }
  const e = hits.find(PICKT.ok); if (!e) { log('That is not a valid target. ' + PICKT.prompt, '#ffb070'); return true; }
  const f = PICKT.fn; PICKT = null; P.sel = e; f(e); return true;
}
const inReach = (e, r) => { if (dist(e, P) > r) { log(`Move within ${Math.round(r * 10) / 10} m.`, '#ffb070'); return false; } if (!los(P, e)) { log('No line of sight.', '#ffb070'); return false; } return true; };
// ---- pets: tamed creatures and summons. Summons keep their Magery control slots; tamed pets have no classic cap (a safety limit here)
const petSlotsUsed = () => ents.filter(e => e.kind === 'pet' && !e.gone).reduce((a, p) => a + (p.slots || 1), 0);
const tamedPets = () => ents.filter(e => e.kind === 'pet' && !e.gone && e.type && !e.summon);
const petCount = () => SKD.slotsOf(tamedPets().map(p => p.type).concat(P && P.mount ? [P.mount.type] : [], ((P && P.petGhosts) || []).map(g => g.type)));   // SBX-14: the control slots filled (SK.petSlots by kind); UOR-5c: the horse you ride and (SBX-14) a bonded pet's spirit still fill theirs
const tameMin = type => SKD.TAME_MIN[type] !== undefined ? SKD.TAME_MIN[type] : null;
const loyaltyWord = p => SKD.LOYALTY.labels[Math.max(0, Math.min(10, Math.round(p.loyal === undefined ? 10 : p.loyal)))];
function cdReady(id, cd) { P.cdA = P.cdA || {}; if (GT < (P.cdA[id] || 0)) { log((ABIL[id] ? ABIL[id].n : cap1(id)) + ' is not ready (' + Math.ceil(P.cdA[id] - GT) + ' s).'); return false; } if (cd) P.cdA[id] = GT + cd; return true; }
/* actions that reveal a hidden player (the classic rule: using most skills unhides you; Hiding, Stealth, Detect, Snooping-unhides, Stealing do not) */
const KEEPS_HIDDEN = { stealth: 1, detect: 1, steal: 1, track: 1, hide: 1 };
function useAbilityReveal(id) { if (P.hidden && !KEEPS_HIDDEN[id]) reveal('You use a skill and are revealed.'); }
const ABIL = {
  bandother: { n: 'Bandage other', fn: () => firstAidOther() },
  anatomy: { n: 'Anatomy', cd: 1, fn: () => { if (cdReady('anatomy', 1)) anatomyCheck(); } },
  stealth: { n: 'Stealth', cd: 10, fn: () => stealthUse() },
  detect: { n: 'Detect Hidden', cd: 10, fn: () => { if (P.ghost || !cdReady('detect', 10)) return; P.task = { kind: 'search', label: 'Searching', t0: GT, t1: GT + SF.SEARCH.wind, still: true, x0: P.x, y0: P.y }; } },
  tame: { n: 'Animal Taming', cd: 10, fn: () => pickTarget('Tap the creature you want to tame.', e => e.kind === 'mon' && alive(e), tameStart) },
  lore: { n: 'Animal Lore', cd: 1, fn: () => pickTarget('Tap a creature to study.', e => (e.kind === 'mon' || e.kind === 'pet') && alive(e) && !!e.type, loreUse) },
  vet: { n: 'Veterinary', fn: () => pickTarget('Tap the pet to treat.', e => e.kind === 'pet' && alive(e) && !!e.type, vetStart) },
  feed: { n: 'Feed pet', fn: () => pickTarget('Tap the pet to feed.', e => e.kind === 'pet' && !e.gone && !!e.type, feedPet) },
  play: { n: 'Musicianship', cd: 5, fn: () => playMusic() },
  peace: { n: 'Peacemaking', cd: SKD.BARD.delay, fn: () => peaceUse() },
  entice: { n: 'Enticement', cd: SKD.BARD.delay, fn: () => pickTarget('Tap the creature to lure.', e => e.kind === 'mon' && alive(e), enticeUse) },
  provoke: { n: 'Provocation', cd: SKD.BARD.delay, fn: () => provokeStart() },
  discordance: { n: 'Discordance', cd: SKD.BARD.delay, fn: () => pickTarget('Tap the creature to unsettle.', e => e.kind === 'mon' && alive(e), discordUse) },   // SBX-15: Enticement's second song
  callpet: { n: 'Call back a pet', fn: () => reviveStart() },   // SBX-14: a bonded pet's spirit
  freepet: { n: 'Let a pet\'s spirit go', fn: () => freeSpirit() },
  steal: { n: 'Stealing', cd: SKD.STEAL.delay, fn: () => pickTarget('Tap the person or creature to steal from (or steal from a pack you have snooped).', packOwner, e => stealStart(e, null)) },
  poison: { n: 'Poisoning', fn: () => { P.talkTo = null; openPanel('poison'); } },
  picklock: { n: 'Lockpicking', fn: () => lockUse() },
  untrap: { n: 'Remove Trap', cd: 10, fn: () => untrapUse() },
  evalint: { n: 'Evaluating Intelligence', cd: 1, fn: () => pickTarget('Tap a creature or person to judge.', e => (e.kind === 'mon' || e.kind === 'pet' || e.kind === 'npc' || isAlly(e)) && !e.gone, evalUse) },
  trap: { n: 'Set snare', fn: () => { if (!SF.count(P.pack, 'trapkit')) return log('You need a snare kit (Tinkering makes them).', '#ffb070'); if (TRAPS.filter(t => t.owner === 'P').length >= SF.TRAP.max) return log('You already have two snares set.', '#ffb070'); if (TRAPS.some(t => Math.hypot(t.x - P.x, t.y - P.y) < SF.TRAP.spacing)) return log('Snares must be at least 4 m apart.', '#ffb070'); P.task = { kind: 'trap', label: 'Setting snare', t0: GT, t1: GT + SF.TRAP.place, still: true, x0: P.x, y0: P.y }; } } };

/* ---- Hiding and Stealth ---- */
function stealthUse() {
  if (P.ghost) return; if (!P.hidden) return log('You must be hidden to use Stealth.', '#ffb070');
  if (svReal('hiding') < SKD.STEALTH.needHiding) return log(`Stealth needs ${SKD.STEALTH.needHiding} real Hiding.`, '#ffb070');
  const ar = SF.EQ.effective(P).ar; if (ar > SKD.STEALTH.maxAR) return log('You could not hope to move quietly wearing this much armor.', '#ffb070');
  if (!cdReady('stealth', 10)) return;
  const w = SKD.stealthWindow(ar);
  if (skillCheck('stealth', w[0], w[1])) { P.stepBudget = SKD.stealthSteps(sv('stealth')); P.stepAcc = 0; P.stealthUsed = true; log(`You begin to move quietly: ${P.stepBudget} step${P.stepBudget > 1 ? 's' : ''}.`, '#9fd0ff'); }
  else reveal('You fail to move quietly and are revealed.');
}
/* ---- Animal Taming ---- */
/* too angry to tame: it is after you because you struck it, or because an attempt failed badly (SF.TAME). One that goes for you only on sight is not */
const tameAngry = m => m.target === P && m.state !== 'idle' && (GT - (m.lastHurt || -1e9) < SF.TAME.anger || (m.spurned || 0) > GT);
function tameStart(m) {
  const d = MON[m.type], min = tameMin(m.type);
  if (min === null || d.boss || d.scout || m.quest) return log('That creature cannot be tamed.', '#ffb070');   // m.quest: a practice creature comes back for nothing, so it is never a pet either
  if (!inReach(m, SF.TAME.range)) return;
  if (sv('animaltaming') < min) return log(`You have no chance of taming this creature (${d.n}: ${min.toFixed(1)}).`, '#ffb070');
  if (tameAngry(m)) return log('The animal is too angry to continue taming.', '#ffb070');
  { const full = SKD.slotRefusal(petCount(), m.type); if (full) return log(full, '#ffb070'); }   // SBX-14: control slots
  if (!cdReady('tame', 10)) return;
  m.taming = GT + SF.TAME.time + .5; P.task = { kind: 'tame', m, label: 'Taming ' + d.n, t0: GT, t1: GT + SF.TAME.time, still: true, x0: P.x, y0: P.y }; say(P, pick(['I always wanted a ' + d.n + ' like you.', 'Good ' + d.n + '.', 'Here ' + d.n + '.', 'I won\'t hurt you.']));
}
/* ---- Animal Lore ---- */
function loreUse(m) {
  if (!cdReady('lore', 1) || !inReach(m, 8)) return; const d = MON[m.type], ok = skillCheck('animallore', 0, 110);
  if (!ok) return log('You can\'t think of anything you know offhand.', '#a8a8a8');
  const x = monT2A(SKD.petBase(d, m.q)), exact = SKD.readExact(sv('animallore')), r = v => exact ? Math.round(v) : Math.round(v / 10) * 10 + '±5';
  const diet = { meat: 'eats meat', fish: 'eats fish', veg: 'grazes on plants', any: 'eats anything' }[SKD.DIET[m.type]] || 'cannot be fed';
  const min = tameMin(m.type);
  log(`${cap1(m.name || d.n)}: health ${Math.round(m.hp)}/${m.max || d.hp}, STR ${r(x.str)}, DEX ${r(x.dex)}, armor ${d.armor}; ${diet}; ${min === null ? 'cannot be tamed' : 'tamable from ' + min.toFixed(1)}${m.kind === 'pet' ? '; seems ' + loyaltyWord(m) : ''}${m.kind === 'pet' && !m.summon ? '; ' + SKD.growWords(m.gr, SKD.petBase(d, m.q), !!m.bonded, exact) : ''}.`, '#e8d8b0');
  if (SKD.qualEligible(m.type, d) && !m.summon) { const b = SKD.petBase(d, m.q); log(`Its build: ${SKD.qualWords(m.q)}; it starts with health ${b.hp}, fighting ${b.atk || 40}, defence ${b.def || 30}, blows ${(b.dmg || [4, 7]).join('-')}.${m.kind !== 'pet' && d.tamed ? ' ' + SKD.SOFTER : ''}`, '#e8d8b0'); }   // owner 12-19: the quality grade (SK.PET_QUALITY)   // SK.PET_GROW: what it has learned
  { const hl = SF_RAREHUES.lore(SF_RAREHUES.clean(m.type, m.hue)); if (hl) log(hl, '#ffe08a'); }   // owner 12-19: a rare coat (cosmetic)
}
/* ---- Veterinary: bandage a pet ---- */
function vetStart(p) {
  if (!inReach(p, SF.VET.range + .3)) return; if (!SF.count(P.pack, 'bandage')) return log('You need a bandage.', '#ffb070');
  const poisoned = !!p.poison; if (!poisoned && p.hp >= p.max) return log('That pet is not hurt.');
  SF.removeQty(P.pack, 'bandage', 1); P.task = { kind: 'vet', p, cure: poisoned, label: (poisoned ? 'Curing ' : 'Treating ') + p.name, t0: GT, t1: GT + SF.VET.time };
}
function feedPet(p) {
  if (!inReach(p, 2.5)) return; const diet = SKD.DIET[p.type]; if (!diet) return log(cap1(p.name) + ' will not eat.', '#ffb070');
  const food = SKD.FOOD[diet].find(id => SF.count(P.pack, id)); if (!food) return log(`${cap1(p.name)} ${{ meat: 'wants meat', fish: 'wants fish', veg: 'wants greens or bread', any: 'is hungry' }[diet]}.`, '#ffb070');
  SF.removeQty(P.pack, food, 1); p.loyal = SKD.LOYALTY.max; p.fedAt = GT; floater(p.x, p.y, 'munch', '#7ee08a'); log(`${cap1(p.name)} eats the ${SF.ITEMS[food].n.toLowerCase()} and looks ${loyaltyWord(p)}.`, '#7ee08a');
  if (!p.summon && SKD.bondReady(GT - (p.bondAt ?? GT), !!p.bonded)) { p.bonded = true; floater(p.x, p.y, 'bonded', '#ffe08a'); log(SKD.BOND_LINES.bonded(p.name), '#ffe08a'); }   // SBX-14: the meal that seals the bond
}
/* ---- SBX-14: a bonded pet's spirit (src/skills.js SK.BOND): kept on you (P.petGhosts, saved with the character), filling its
   control slots, until you call it back with a bandage (80 real Veterinary and Animal Lore, 10 s standing still) or let it go ---- */
function petGhostOf(m) { return { type: m.type, ...rareHue(m), name: m.name, aid: aidOf(m), owner: m.owner || P.charId || null, loyal: m.loyal, fedAgo: Math.max(0, GT - (m.fedAt || GT)), ...(m.gr ? { gr: m.gr } : {}) }; }
function reviveStart() {
  const g = (P.petGhosts || [])[0]; if (!g) return log(SKD.BOND_LINES.none, '#ffb070'); if (P.ghost) return;
  const why = SKD.reviveRefusal(svReal('veterinary'), svReal('animallore'), SF.count(P.pack, 'bandage')); if (why) return log(why, '#ffb070');
  P.task = { kind: 'revive', g, label: 'Calling ' + g.name + ' back', t0: GT, t1: GT + SKD.BOND.time, still: true, x0: P.x, y0: P.y };
}
function freeSpirit() {
  const g = (P.petGhosts || [])[0]; if (!g) return log(SKD.BOND_LINES.none, '#ffb070');
  P.petGhosts.shift(); log(SKD.BOND_LINES.freed(g.name), '#c8b0ff'); save();
}
/* ---- the bard ---- */
function bardReady(id) {
  if (!hasInstrument()) { log('You need an instrument (a reed lute from the provisioner).', '#ffb070'); return false; }
  if (GT < (P.bardReady || 0)) { log('You are still playing.', '#ffb070'); return false; }
  return true;
}
const music = () => skillCheck('musicianship', SKD.BARD.musicWin[0], SKD.BARD.musicWin[1]);
function bardFail(id) { skillDelay(id, SKD.BARD.failDelay); }
function playMusic() {
  if (!bardReady('play') || !cdReady('play', 5)) return; useAbilityReveal('play');
  snd('bard.lullaby', { key: 'P', gain: .6 }); if (music()) log('You play a pleasant tune.', '#c8e0ff'); else log('You play poorly, and there is no effect.', '#a8a8a8');
}
function peaceUse() {
  if (!bardReady('peace') || !cdReady('peace', SKD.BARD.delay)) return; useAbilityReveal('peace'); P.bardReady = GT + 1;
  const rad = SKD.BARD.range(sv('peacemaking')), near = ents.filter(e => e.kind === 'mon' && alive(e) && dist(e, P) <= rad && !MON[e.type].boss);
  const diff = near.length ? Math.max(...near.map(monDiff)) : null;
  snd('bard.lullaby', { key: 'P' });
  if (!music()) { bardFail('peace'); return log('You play poorly, and there is no effect.', '#a8a8a8'); }
  const ok = diff === null ? skillCheck('peacemaking', 0, 100) : skillCheck('peacemaking', ...SKD.bardWindow(diff));
  if (!ok) { bardFail('peace'); return log('You attempt to calm everyone, but fail.', '#ffb070'); }
  const until = GT + SKD.BARD.peaceFor(sv('peacemaking'));
  for (const m of near) { m.pacified = until; m.target = null; m.provoked = 0; if (m.state !== 'flee') m.state = 'idle'; floater(m.x, m.y, 'calmed', '#9fd0ff'); }
  for (const e of ents) if (e.kind === 'pet' && SF_PETORDERS.fights(e.order)) { if (e.order === 'attack') e.order = 'follow'; e.tgt = null; }   // a guard keeps guarding
  P.armed = false; FX.push({ k: 'ring', x: P.x, y: P.y, c: '#9fd0ff', t0: GT, dur: 1 });
  log(near.length ? `You play hypnotic music, calming ${near.length} creature${near.length > 1 ? 's' : ''} around you.` : 'You play hypnotic music. All is calm.', '#9fd0ff');
}
function enticeUse(m) {
  if (MON[m.type].boss) return log(cap1(MON[m.type].n) + ' cannot be swayed by music.', '#ffb070');
  if (!bardReady('entice') || !inReach(m, SKD.BARD.range(sv('enticement'))) || !cdReady('entice', SKD.BARD.delay)) return; useAbilityReveal('entice'); P.bardReady = GT + 1;
  snd('bard.discord', { key: 'P' });
  if (!music()) { bardFail('entice'); return log('You play poorly, and there is no effect.', '#a8a8a8'); }
  if (!skillCheck('enticement', ...SKD.bardWindow(monDiff(m)))) { bardFail('entice'); log('Your music fails to attract the creature, and it notices you.', '#ffb070'); if (!m.target && ecoEnemy(m, P)) { m.target = P; m.state = 'chase'; } return; }
  m.lured = { x: P.x, y: P.y, t0: GT, until: GT + SKD.BARD.enticeFor }; m.target = null; m.state = 'idle'; floater(m.x, m.y, 'enticed', '#c8e0ff'); log(`The ${MON[m.type].n} is drawn to your music.`, '#c8e0ff');
}
/* SBX-15: Discordance, Enticement's second song (after the era): one creature, a boss too, fights worse for a while */
function discordUse(m) {
  if (m.discord && m.discord.until > GT) return log(`The ${MON[m.type].n} is already in discord.`, '#ffb070');
  if (!bardReady('discordance') || !inReach(m, SKD.BARD.range(sv('enticement'))) || !cdReady('discordance', SKD.BARD.delay)) return; useAbilityReveal('discordance'); P.bardReady = GT + 1;
  snd('bard.discord', { key: 'P' });
  if (!music()) { bardFail('discordance'); return log('You play poorly, and there is no effect.', '#a8a8a8'); }
  if (!skillCheck('enticement', ...SKD.bardWindow(monDiff(m)))) { bardFail('discordance'); log('Your music fails to unsettle the creature, and it notices you.', '#ffb070'); if (!m.target && ecoEnemy(m, P)) { m.target = P; m.state = 'chase'; } return; }
  const sk = sv('enticement'); m.discord = { until: GT + SKD.BARD.discordFor(sk), pct: SKD.BARD.discordPct(sk) };
  floater(m.x, m.y, 'discord', '#d8a0ff'); log(`Your jarring music unsettles the ${MON[m.type].n}: it fights worse.`, '#d8a0ff');
}
function provokeStart() {
  if (!bardReady('provoke')) return; if (cdLeft('provoke') > 0) return log('Provocation is not ready (' + Math.ceil(cdLeft('provoke')) + ' s).');
  const ok = e => e.kind === 'mon' && alive(e) && !MON[e.type].boss;
  pickTarget('Tap the creature to provoke.', ok, a => {
    if (!inReach(a, SKD.BARD.range(sv('provocation')))) return;
    pickTarget(`Tap the creature to set the ${MON[a.type].n} against.`, e => ok(e) && e !== a, b => provokeUse(a, b), false);
  }, false);
}
function provokeUse(a, b) {   // B02-007: the second tap is the final selection: the bard must still reach and see both creatures now
  if (!alive(a) || !alive(b)) return; if (dist(a, b) > SKD.BARD.range(sv('provocation'))) return log('Those two are too far apart.', '#ffb070');
  const rg = SKD.BARD.range(sv('provocation')); if (!inReach(a, rg) || !inReach(b, rg)) return;
  if (!cdReady('provoke', SKD.BARD.delay)) return; useAbilityReveal('provoke'); P.bardReady = GT + 1; snd('bard.provoke', { key: 'P' });
  if (!music()) { bardFail('provoke'); return log('You play poorly, and there is no effect.', '#a8a8a8'); }
  if (!skillCheck('provocation', ...SKD.bardWindow(Math.max(monDiff(a), monDiff(b))))) {
    bardFail('provoke'); log('Your music fails to incite enough anger. They turn on you!', '#ff8a6a');
    for (const m of [a, b]) { m.target = P; m.state = 'chase'; m.pacified = 0; } return;
  }
  const until = GT + SKD.BARD.provokeFor;
  a.target = b; a.provoked = until; a.state = 'chase'; a.pacified = 0; b.target = a; b.provoked = until; b.state = 'chase'; b.pacified = 0;
  floater(a.x, a.y, 'provoked!', '#ff9a6a'); log(`You play your music and the ${MON[a.type].n} turns on the ${MON[b.type].n}.`, '#ff9a6a');
}
/* ---- Evaluating Intelligence ---- */
function evalUse(t) {
  if (!cdReady('evalint', 1) || !inReach(t, 8)) return; if (!skillCheck('evaluatingintelligence', 0, 100)) return log('You cannot judge their mental abilities.', '#a8a8a8');
  const iv = t === P ? P.int : t.kind === 'npc' ? 40 : isAlly(t) ? t.int : intOf(t), mx = t.kind === 'mon' || t.kind === 'pet' ? iv : iv, exact = SKD.readExact(sv('evaluatingintelligence'));
  log(`${cap1(t.name || (MON[t.type] || {}).n || 'They')} ${t.kind === 'npc' || isAlly(t) ? 'look' : 'looks'} ${SKD.intWord(iv)}${exact ? ` (INT ${Math.round(iv)}, mana about ${Math.round(mx)})` : ''}.`, '#e8d8b0');
}
/* ---- Lockpicking and Remove Trap: dungeon chests, tinker's lockboxes and trapped practice boxes ---- */
const nearChest = () => [...CHESTS.values()].find(c => Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) <= 2);
function lockUse(item) {
  if (!SF.count(P.pack, 'lockpick')) return log('You need lockpicks.', '#ffb070');
  const c = item ? null : nearChest(), box = item || (!c && P.pack.items.find(i => i.id === 'lockbox' && i.locked));
  if (c && !c.open) { if (c.unsealed > GT) return log('That lock is already undone. Open the chest.', '#ffb070'); P.task = { kind: 'lock', chest: c, label: 'Picking lock', t0: GT, t1: GT + SF.LOCK_TIME, still: true, x0: P.x, y0: P.y }; sndAt('lock.pick', { x: c.x + .5, y: c.y + .5 }); return; }
  if (box) { if (!box.locked) return log('That box is not locked. Lock it first.', '#ffb070'); P.task = { kind: 'lock', box, label: 'Picking lock', t0: GT, t1: GT + SF.LOCK_TIME, still: true, x0: P.x, y0: P.y }; snd('lock.pick', { key: 'P' }); return; }
  log('Stand at a locked chest, or carry a locked tinker\'s lockbox.', '#ffb070');
}
function untrapUse(item, snare) {   // snare: a revealed world snare already chosen (Interact); v0.68.1 both controls share these checks
  if (svReal('lockpicking') < 50 || svReal('detectinghidden') < 50) return log('Remove Trap needs 50 real Lockpicking and 50 real Detecting Hidden.', '#ffb070');
  const c = item || snare ? null : nearChest(), sn = snare || !item && TRAPS.find(t => !t.hidden && t.owner !== 'P' && Math.hypot(t.x - P.x, t.y - P.y) <= 2), box = item || (!c && !sn && P.pack.items.find(i => i.id === 'trapbox' && i.armed));
  if (!cdReady('untrap', 10)) return;
  if (c && c.trap && !c.open) { if (!c.trapSeen) return log('You see no trap on this chest. (Detecting Hidden may find one.)', '#ffb070'); P.task = { kind: 'disarm', chest: c, label: 'Disarming', t0: GT, t1: GT + 2, still: true, x0: P.x, y0: P.y }; return; }
  if (sn) { P.task = { kind: 'disarm', trap: sn, label: 'Disarming', t0: GT, t1: GT + SF.TRAP.place, still: true, x0: P.x, y0: P.y }; return; }
  if (box) { if (!box.armed) return log('That box is not armed. Arm it first.', '#ffb070'); P.task = { kind: 'disarm', box, label: 'Disarming', t0: GT, t1: GT + 2, still: true, x0: P.x, y0: P.y }; return; }
  P.cdA.untrap = 0; log('There is no known trap here.', '#ffb070');
}
/* ---- Stealing (and Snooping's open pack, phase D) ---- */
/* Townsfolk packs (snooped or robbed) persist: a rolled pack is saved by actor id (the save's `npcPacks`), so a reload brings back
   exactly what is left, never a refilled pack. An NPC adventurer's pack is its real pack (src/adventurers.js, saved with it). When a
   townsperson dies the pack is spent (not on the body); they come back with a new pack (packGen: a different roll). */
const NPCPACK = { orphans: {} };   // saved rows whose NPC is not in the world at load (kept for the next save)
const npcPackKey = e => e && e.kind === 'npc' && !e.adv && !e.online && !e.dev && e.actorId ? e.actorId : null;
const npcPackItems = a => Array.isArray(a) ? a.filter(it => it && SF.ITEMS[it.id] && it.qty > 0 && Number.isFinite(it.uid) && it.uid > 0) : [];
function npcPacksSave() {
  const out = Object.assign({}, NPCPACK.orphans), seen = new Set();
  for (const e of [...ents, ...(typeof LIFE !== 'undefined' ? LIFE.npcs : [])]) { const k = npcPackKey(e); if (!k || seen.has(k)) continue; seen.add(k); delete out[k];
    if (!e.pack2 && !(e.packGen > 0)) continue; const r = {}; if (e.pack2) r.items = e.pack2.items; if (e.packGen > 0) r.gen = e.packGen; out[k] = r; }
  return out;
}
function npcPacksLoad(s) {
  NPCPACK.orphans = {}; if (!s || typeof s !== 'object' || Array.isArray(s)) return; const by = new Map();
  for (const e of [...ents, ...(typeof LIFE !== 'undefined' ? LIFE.npcs : [])]) { const k = npcPackKey(e); if (k && !by.has(k)) by.set(k, e); }
  for (const k in s) { const r = s[k]; if (!r || typeof r !== 'object') continue; const e = by.get(k), gen = Number.isFinite(r.gen) && r.gen > 0 ? Math.floor(r.gen) : 0, items = Array.isArray(r.items) ? npcPackItems(r.items) : null;
    if (!e) { NPCPACK.orphans[k] = Object.assign({}, items ? { items } : {}, gen ? { gen } : {}); continue; }
    if (gen) e.packGen = gen; if (items) { const c = SF.newContainer('pack', k); c.items = items; e.pack2 = c; } }
}
function npcPacksScan(scan) { for (const e of [...ents, ...(typeof LIFE !== 'undefined' ? LIFE.npcs : [])]) if (npcPackKey(e) && e.pack2) e.pack2.items.forEach(scan); for (const k in NPCPACK.orphans) (NPCPACK.orphans[k].items || []).forEach(scan); }
/* a townsperson dies: their rolled pack (role goods, often shop stock) is not put on the body (SF-QA-003: the body holds what they
   wore and a purse); it is spent, and the one who comes back carries a new pack (a new roll), never the robbed one refilled */
function npcPackSpent(e) { if (!npcPackKey(e)) return; delete e.pack2; e.packGen = (e.packGen || 0) + 1; }
function npcPack(e) {
  if (e.adv && e.pack) return e.pack;   // an adventurer's own pack: what you steal is gone from it, and it is saved with them
  if (e.pack2) return e.pack2; const rng = mulberry(hash(e.id * 977 + (e.actorId ? e.actorId.length : 0) + (e.packGen || 0) * 7919, 41)), c = SF.newContainer('pack', e.actorId || e.id), add = (id, a, b) => { const q = a + Math.floor(rng() * (b - a + 1)); if (q > 0) c.items.push(SF.newItem(id, q, SF.ITEMS[id].stack ? null : { cond: 100 })); };
  if (e.kind === 'mon') { const d = MON[e.type]; for (const k in d.loot) add(k, d.loot[k][0], d.loot[k][1]); if (e.purse) { c.items.push(SF.newItem('gold', e.purse)); e.purse = 0; } }
  else { add('gold', 3, 25); const role = { apothecary: ['vial', 'marshroot'], reagents: ['blacksalt', 'shelldust'], mage: ['blankscroll', 'black_pearl'], smith: ['ironshard', 'rivet'], tinker: ['lockpick', 'ironshard'], provisioner: ['bandage', 'travelloaf'], fishmonger: ['fish', 'fish'], healer: ['bandage', 'bandage'], innkeeper: ['cookedmeat', 'softcheese'], tailor: ['cloth', 'strap'], scholar: ['blankmap', 'blankscroll'] }[e.role] || ['travelloaf', 'softcheese'];
    add(role[0], 1, 4); add(role[1], 0, 3); if (rng() < .3) add('bandage', 1, 3); }
  return (e.pack2 = c);
}
function stealStart(e, it) {
  { const no = SF_GREENHAND.stealRefusal(ghActive()); if (no) return log(no, '#ffb070'); }   // src/greenhand.js
  if (!inReach(e, SKD.STEAL.range)) return; if (e.kind === 'mon' && e.target === P) return log('They are watching you too closely.', '#ffb070');
  if (!cdReady('steal', SKD.STEAL.delay)) return;
  P.task = { kind: 'steal', e, uid: it ? it.uid : null, label: 'Stealing', t0: GT, t1: GT + 1, still: true, x0: P.x, y0: P.y };
}
function crime(victim, what) {   // the law (src/law.js): the criminal flag, witnesses, the guards
  lawCrime(P, victim, what);
  if (victim.kind === 'npc' && !victim.life) { say(victim, pick(['Thief!', 'Guards! A thief!', 'Stop, thief!'])); const g = ents.find(o => o.kind === 'npc' && o.role === 'guard' && !o.life && dist(o, P) < 18); if (g) say(g, 'You there! Keep your hands to yourself.'); }   // Quay folk have no life yet: they only shout
}
/* ---- Poisoning (the panel lists potions × targets) ---- */
const poisonPotions = () => P.pack.items.filter(i => SF.ITEMS[i.id].poisonLvl);
const poisonableWeapon = () => { const w = P.equip.weapon, d = w && SF.weaponOf(w); return d && d.poison ? w : null; };   // V1.1: SF.WEAPONS[id].poison (blades and points)
function poisonApply(potUid, target) {
  const pot = findU(P.pack, potUid); if (!pot) return; const lvl = SF.ITEMS[pot.id].poisonLvl, w = SKD.POISON_WIN[lvl];
  let tgt = null; if (target === 'weapon') tgt = poisonableWeapon(); else tgt = findU(P.pack, +target);
  if (!tgt) return log(target === 'weapon' ? 'Only a bladed or piercing weapon in hand can carry poison.' : 'That food is gone.', '#ffb070');
  closePanel(); useAbilityReveal('poison');
  P.task = { kind: 'poison', pot: pot.id, lvl, target, tuid: tgt.uid, win: w, label: 'Applying poison', t0: GT, t1: GT + 2, still: true, x0: P.x, y0: P.y };
}

const TASKS = {
  search: () => { const det = sv('detectinghidden'), ok = skillCheck('detectinghidden', 0, 100), r = SKD.detectRadius(det); let found = 0;
    if (ok) {
      for (const m of ents) if (m.kind === 'mon' && m.hidden && dist(m, P) <= r && SKD.detectBeats(det, MON[m.type].hide || monDiff(m) * .8, R)) { m.hidden = false; found++; floater(m.x, m.y, 'found!', '#ffe08a'); }
      for (const t of TRAPS) if (t.hidden && Math.hypot(t.x - P.x, t.y - P.y) <= r && SKD.detectBeats(det, t.diff, R)) { t.hidden = false; found++; }
      for (const c of CHESTS.values()) if (c.trap && !c.trapSeen && !c.open && Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) <= r && SKD.detectBeats(det, c.trap, R)) { c.trapSeen = true; found++; floater(c.x + .5, c.y + .5, 'trapped!', '#ffe08a'); }
    }
    log(found ? `You uncover ${found} hidden thing${found > 1 ? 's' : ''}.` : ok ? 'You can see nothing hidden there.' : 'You fail to see anything hidden.', found ? '#ffe08a' : undefined); FX.push({ k: 'ring', x: P.x, y: P.y, c: '#ffe08a', t0: GT, dur: .8, r }); },
  tame: t => { const m = t.m, d = MON[m.type], min = tameMin(m.type); if (!alive(m) || dist(m, P) > SF.TAME.range + .5) return log('You are too far away to continue taming.');
    if (tameAngry(m) || (m.lastHurt || 0) > t.t0) return log('The animal is too angry to continue taming.', '#ffb070');   // struck meanwhile, by anyone
    if (skillCheck('animaltaming', ...SKD.tameWindow(min))) { m.kind = 'pet'; if (m.sp) { m.sp.n--; if (m.sp.camp) m.sp.camp.removed(); m.sp = null; } if (m.sortie) ecoSortieEnd(m); m.leader = null; m.order = 'follow'; m.slots = 1; m.loyal = SKD.LOYALTY.max; m.fedAt = GT; m.bondAt = GT; m.bonded = false; m.name = petNameOf(m.type, m.hue); { const b = SKD.petMaxHp(MON[m.type], m.q, m.gr); m.hp = Math.min(b, Math.round(m.hp * b / Math.max(1, m.max || b))); m.max = b; } m.state = ''; m.target = null; m.hidden = false; m.lured = null; for (const e of ents) if (e.target === m) { e.target = null; e.state = 'return'; } P.sel = m; simAdopt(m); log(`It seems to accept you as master.`, '#7ee08a'); if (m.hue) log(`Its ${SF_RAREHUES.gradeName(m.hue)} ${SF_RAREHUES.HUES[m.hue].n} coat is yours now; it keeps it for life.`, '#ffe08a'); questEvent({ type: 'tame', mon: m.type }); }
    else { log('You fail to tame the creature.'); if (R() < d.bite) { m.target = P; m.state = 'chase'; m.spurned = GT + SF.TAME.spurned; log('You seem to anger the beast!', '#ff8a6a'); } } },
  revive: t => { const g = t.g, i = (P.petGhosts || []).indexOf(g); if (i < 0) return;   // SBX-14: the spirit comes back beside you
    if (!SF.count(P.pack, 'bandage')) return log('You have no bandage left.', '#ffb070'); SF.removeQty(P.pack, 'bandage', 1);
    const a1 = skillCheck('veterinary', 0, 120), a2 = skillCheck('animallore', 0, 120);
    if (!a1 || !a2 || R() >= SKD.vetChance(sv('veterinary'))) return log(SKD.BOND_LINES.fail, '#a8a8a8');
    const d = MON[g.type]; if (!d) return; const at = petFreeSpot(P.x + .8, P.y + .8, g.type) || { x: P.x, y: P.y }, hp = Math.max(1, Math.round(SKD.tamedOf(d).hp * SKD.BOND.hp));
    P.petGhosts.splice(i, 1);
    const gr = SKD.growClean(g.gr, SKD.petBase(d, g.q));   // it keeps what it learned (SK.PET_GROW)
    const e = addEnt({ kind: 'pet', type: g.type, ...rareHue(g), name: g.name, x: at.x, y: at.y, hp, max: SKD.petMaxHp(d, g.q, gr), ...(gr ? { gr } : {}), state: '', home: { x: at.x, y: at.y }, sect: P.sect || 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: g.loyal === undefined ? SKD.LOYALTY.max : g.loyal, fedAt: GT - (g.fedAgo || 0), bondAt: GT, bonded: true, savedAid: typeof g.aid === 'string' ? g.aid : null, owner: g.owner || P.charId || null, ...(d.pack ? { cont: SF.newContainer('beast', null) } : {}) });
    floater(e.x, e.y, 'revived', '#ffe08a'); log(SKD.BOND_LINES.back(g.name), '#ffe08a'); save(); },
  vet: t => { const p = t.p;   // B02-012: the patient must still be a living pet of yours when the treatment lands (bandage returned, no roll)
    if (p.gone || p.dead || p.kind !== 'pet' || !(p.hp > 0)) { give('bandage', 1); return log(p.gone || p.dead || !(p.hp > 0) ? 'Your patient is beyond help.' : 'That creature is no longer your pet.', '#ffb070'); }
    if (dist(p, P) > SF.VET.range + .3) return log('You did not stay close enough to your patient.');
    const vet = sv('veterinary'), lore = sv('animallore');
    if (t.cure) { const ch = SKD.vetCureChance(svReal('veterinary'), svReal('animallore')); skillCheck('veterinary', 0, 120); skillCheck('animallore', 0, 120); if (!ch) return log('Curing a pet needs 60 Veterinary and 60 Animal Lore.', '#ffb070'); if (R() < ch) { p.poison = null; floater(p.x, p.y, 'cured', '#7ee08a'); log(`You cure ${p.name}.`, '#7ee08a'); } else log('You fail to cure the poison.'); return; }
    skillCheck('veterinary', 0, 120); skillCheck('animallore', 0, 120);
    if (R() >= SKD.vetChance(vet)) return log(`You fail to heal ${p.name}.`);
    const [lo, hi] = SKD.vetRange(vet, lore), b = p.hp; p.hp = Math.min(p.max, p.hp + lo + Math.floor(R() * (hi - lo + 1))); floater(p.x, p.y, '+' + Math.round(p.hp - b), '#7ee08a'); log(`You treat ${p.name} for ${Math.round(p.hp - b)}.`, '#7ee08a'); },
  steal: t => { const e = t.e; if (e.gone || (e.kind === 'mon' && !alive(e)) || dist(e, P) > SKD.STEAL.range + .3) return log('Your mark slips away.');
    const pack = npcPack(e), items = pack.items.filter(i => SF.ITEMS[i.id].trade && !i.blessed);   // blessed clothes cannot be stolen (SF.BLESS)
    const it = t.uid ? items.find(i => i.uid === t.uid) : items[Math.floor(R() * items.length)];
    if (!it) return log(t.uid ? 'That is no longer there.' : 'Their pack is empty.');
    const unitW = SF.unitWt(it); let qty = 1;   // GA2-01: the item's own weight (material, contents)
    if (SF.ITEMS[it.id].stack && it.qty > 1) { const mx = Math.max(1, Math.min(it.qty, Math.floor((sv('stealing') / 10) / Math.max(unitW, 1e-6)))); qty = 1 + Math.floor(R() * mx); }
    const stones = unitW * qty; if (stones > SKD.STEAL.maxStones) return log('That is too heavy to steal.', '#ffb070');
    const ok = skillCheck('stealing', ...SKD.stealWindow(stones)), caught = R() < SKD.caughtChance(sv('stealing'));
    if (ok) { const take = qty === it.qty ? it : Object.assign({}, it, { uid: undefined, qty }); const nw = take === it ? it : SF.newItem(it.id, qty, Object.fromEntries(Object.entries(it).filter(([k]) => !['uid', 'id', 'qty'].includes(k))));
      const r = SF.addItem(P.pack, nw, cap()); if (!r.ok) return log(r.reason, '#ffb070'); if (take === it) pack.items.splice(pack.items.indexOf(it), 1); else it.qty -= qty; pack.ver++;
      log(`You steal ${qty > 1 ? qty + ' × ' : ''}${SF.itemName(nw).toLowerCase()}.`, '#ffe08a'); snd('loot.coin', { gain: .5 }); }
    else log('You fail to steal the item.', '#ffb070');
    if (caught) { reveal('You are noticed stealing!'); if (e.kind === 'mon') { e.hidden = false; e.target = P; e.state = 'chase'; say(e, 'Thief!'); } else crime(e, 'theft'); }
    if (PANEL === 'snoop') renderPanel(); },
  poison: t => { if (!SF.removeQty(P.pack, t.pot, 1)) return; give('vial', 1);
    const ok = skillCheck('poisoning', t.win[0], t.win[1]);
    if (!ok) return log('You fail to apply a sufficient dose of poison.', '#ffb070');
    if (t.target === 'weapon') { const w = poisonableWeapon(); if (!w || w.uid !== t.tuid) return log('Your weapon is no longer in hand; the dose is wasted.'); w.venom = { tier: t.lvl, charges: SKD.poisonCharges(t.lvl) + (((SF.weaponOf(w) || {}).inn || {}).charges || 0) }; /* V1.1: the dagger and butcher knife hold two more */ log(`You apply the poison. Your weapon carries it for ${w.venom.charges} hits.`, '#7be07b'); }
    else { const f = findU(P.pack, t.tuid); if (!f) return log('That food is gone; the dose is wasted.', '#ffb070');
      /* B03-009: one unit splits off carrying what the stack had (condition, material) and the poison; it adds nothing to the pack, so weight and slots cannot change and nothing is lost */
      if (f.qty > 1) { f.qty--; P.pack.ver++; SF.addItem(P.pack, SF.newItem(f.id, 1, Object.assign(Object.fromEntries(Object.entries(f).filter(([k]) => !['uid', 'id', 'qty', 'sid'].includes(k))), { poison: t.lvl }))); } else f.poison = t.lvl; log('You apply the poison to the food.', '#7be07b'); } },
  trap: () => { if (!SF.removeQty(P.pack, 'trapkit', 1)) return log('You no longer have a snare kit. No snare is set.', '#ffb070'); snd('trap.set', { key: 'P' }); TRAPS.push({ x: P.x, y: P.y, owner: 'P', hidden: false, armedAt: GT + SF.TRAP.arm, until: GT + SF.TRAP.life, diff: 40 }); log('Snare set. It arms in a second and lasts 3 minutes.'); },
  disarm: t => {
    // SF-QA-027: the target must still be the same armed, present thing within reach, or nothing happens (no roll, no reward, no spring)
    const here = (x, y) => Math.hypot(x - P.x, y - P.y) <= 2.5;
    if (P.ghost || (t.trap ? !TRAPS.includes(t.trap) || !here(t.trap.x, t.trap.y)
      : t.chest ? CHESTS.get(t.chest.y * W + t.chest.x) !== t.chest || !t.chest.trap || t.chest.open || !here(t.chest.x + .5, t.chest.y + .5)
      : !t.box || !findU(P.pack, t.box.uid) || !t.box.armed)) return log('That trap is no longer there to disarm.', '#ffb070');
    const pw = t.trap ? t.trap.diff : t.chest ? t.chest.trap : t.box ? t.box.power : 0, ok = skillCheck('removetrap', ...SKD.trapWindow(pw));
    if (ok) { if (t.trap) { TRAPS.splice(TRAPS.indexOf(t.trap), 1); give('ironshard', 1); log('You disarm the snare and salvage a shard.'); } else if (t.chest) { t.chest.trap = 0; t.chest.trapSeen = false; log('You successfully render the trap harmless.', '#7ee08a'); } else { t.box.armed = false; P.pack.ver++; log('You disarm the practice box.', '#7ee08a'); } return; }
    if (R() < .3) { if (t.trap) { TRAPS.splice(TRAPS.indexOf(t.trap), 1); springOnPlayer(); } else if (t.chest) springChestTrap(t.chest); else { t.box.armed = false; P.pack.ver++; springBox(t.box); } }
    else log('You fail to safely remove the trap.', '#ffb070'); },
  lock: t => {
    if (t.chest) { const c = t.chest, diff = SF.CHEST_DIFF[c.tier];
      // SF-QA-013: the pick lands only on the same chest, still locked, still in reach, with a pick still in the pack; a stale
      // completion changes nothing (no skill roll, no trap, no loot)
      if (P.ghost || CHESTS.get(c.y * W + c.x) !== c || Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) > 2.5) return log('You are no longer at that lock.', '#ffb070');
      if (c.open || c.unsealed > GT) return log('That lock is already open.', '#ffb070');
      if (!SF.count(P.pack, 'lockpick')) return log('You no longer have a lockpick.', '#ffb070');
      if (skillCheck('lockpicking', ...SKD.lockWindow(diff))) { c.picked = { by: P.name, at: GT }; log('The lock quickly yields to your skill.', '#ffe08a'); sndAt('door.unlock', { x: c.x + .5, y: c.y + .5 }); liftLid(c); }
      else { if (R() < .3) { SF.removeQty(P.pack, 'lockpick', 1); log('You broke the lockpick.'); } else log('You are unable to pick the lock.'); } return; }
    const b = t.box; if (P.ghost || !b || !findU(P.pack, b.uid) || !b.locked) return;   // SF-QA-013: a stale completion does nothing
    if (!SF.count(P.pack, 'lockpick')) return log('You no longer have a lockpick.', '#ffb070');
    if (skillCheck('lockpicking', ...SKD.lockWindow(SF_LOCKS.level(b)))) { SF_LOCKS.picked(b, P.name, GT); P.pack.ver++; log(SF_LOCKS.LINES.yield, '#ffe08a'); snd('door.unlock', { key: 'P' }); }
    else { if (SF_LOCKS.breaks(R())) { SF.removeQty(P.pack, 'lockpick', 1); log(SF_LOCKS.LINES.broke); } else log(SF_LOCKS.LINES.fail); } },
  appraise: t => { const it = t.item, d = SF.ITEMS[it.id], p = d.fam ? Math.max(1, SF.EQ.value(it)) : (SF.PRICES[it.id] || 1); const ok = skillCheck('itemidentification', 0, 100);
    if (!ok) return log('You are not certain…', '#a8a8a8'); const err = (1 - sv('itemidentification') / 100) * .5;
    if (it.unid) { delete it.unid; P.pack.ver++; }
    const lo = Math.max(1, Math.round(p * .4 * (1 - err))), hi = Math.round(p * 1.2 * (1 + err));
    log(`${SF.itemName(it)}${it.quality === 'exceptional' ? ' (exceptional)' : ''}${it.magic || it.charm ? ' — ' + magicName(it) : ''}: ${it.maker ? 'made by ' + it.maker + ', ' : ''}${it.poison ? 'tainted with poison, ' : ''}worth about ${lo}–${hi} gold${d.trade ? '' : ', cannot be traded'}${d.trade && (d.fam || (d.wpn && d.cat === 'weapon' && d.prim)) ? ` (a merchant pays about ${SF.sellPrice(it)} gold for it)` : ''}.`, '#e8d8b0'); },
  repair: t => { const it = t.item, k = SF.repairSkill(it.id);
    // SF-QA-029: the same item still has to be in the pack or worn, the station still in reach and the kit still held, before any kit is used or skill rolled
    const f = SF.EQ.find(P, it.uid); if (P.ghost || !f || f.item !== it) return log('That item is gone; nothing is repaired.', '#ffb070');
    if (!nearestStation(k === 'blacksmithy' ? ['anvil', 'forge'] : ['bench'])) return log(k === 'blacksmithy' ? 'You are no longer at the smithy anvil.' : 'You are no longer at a workbench.', '#ffb070');
    if (!SF.count(P.pack, 'repairkit')) return log('You no longer have a repair kit.', '#ffb070');
    const rp = SF.repairPlan(it); if (!rp.ok) return log(cap1(rp.reason), '#ffb070'); if (!SF.removeQty(P.pack, 'repairkit', 1)) return log('You need a repair kit.');
    const rd = SF.SK.repairDiff(it.cond === undefined ? 100 : it.cond, it.maxc || 100);   // a badly worn piece is harder to mend (−25 … 100)
    if (skillCheck(k, rd - 25, rd + 25)) { const r = SF.EQ.repairItem(P, { uid: it.uid, skill: sv(k), rng: R }); if (r.ok) questEvent({ type: 'repair' }); log(r.ok ? `Repaired to ${r.maxc}/${r.maxc}.` + (r.lost ? ` The maximum drops by ${r.lost}.` : ' The maximum holds.') : r.reason, r.ok ? '#7ee08a' : '#ffb070'); } else log('The repair fails and the kit is used up.', '#ffb070'); renderPanel(); } };
const magicName = it => SF.MAGIC_LOOT.describe(it);   // UOR-7: Shardfall's own tier names (src/equipment.js SF.MAGIC_LOOT.NAMES)
/* chest traps (dungeon chests of the second and third tier): a poison needle or an explosion when the lid opens untouched */
function springChestTrap(c) { const p = c.trap; c.trap = 0; c.trapSeen = false; snd('trap.spring', { key: 'P' }); if (R() < .5) { damagePlayer(Math.round(p / 4), null, 'phys', { quiet: 1 }); log('The chest explodes in your face!', '#ff8a6a'); WFX.trap('fire', c.x + .5, c.y + .5); FX.push({ k: 'boom', x: c.x + .5, y: c.y + .5, r: .8, t0: GT, dur: .5 }); } else { applyPoison(P, p >= 70 ? 3 : 2); log('A poison needle pricks your finger!', '#7be07b'); WFX.trap('gas', c.x + .5, c.y + .5); } }
function springBox(b) { snd('trap.spring', { key: 'P' }); damagePlayer(Math.max(2, Math.round((b.power || 20) / 10)), null, 'phys', { quiet: 1 }); log('The practice box snaps shut on your fingers!', '#ff8a6a'); WFX.trap('teeth', P.x, P.y); }
/* ================= the ten skills Shardfall lacked (Phase D): Arms Lore, Begging, Camping, Cartography, Forensic Evaluation,
   Herding, Inscription, Snooping, Spirit Speak, Taste Identification; plus magic loot for Item Identification ================= */
/* magic loot: some rare drops and the best chest finds carry a hidden property (SK.rollMagic); Item Identification names it */
function magicLoot(it, lvlMax, chance) { if (!it || R() >= chance) return it; SF.MAGIC_LOOT.enchant(it, lvlMax, R); return it; }   // UOR-7: properties, durability, slayers, charges
/* a treasure map points at open, walkable wilderness away from towns (deterministic from the map's own seed). QA-025/026 (#506), as
   the server's treasure.ts spotFault: never a stair, a doorway, an upper storey or a house, and only ground that joins the walkable
   world (TMAP_ROOM tiles: the world's sealed cliff plateaus and islets are at most 318, its smallest town ground 8,518; about 1 map in
   1,000 pointed at a plateau nobody could walk to). When 400 tries fail every tile is scanned in order from a start the same stream
   picks; null (no map) when the world has no spot at all, never the old unchecked (300, 300). */
const TMAP_ROOM = 1000; let TMAP_ROOMY = null;   // per tile: 0 unknown, 1 joins the walkable world, 2 sealed
function tmapRoomy(x, y) {
  const M = TMAP_ROOMY || (TMAP_ROOMY = new Uint8Array(W * H)), k0 = y * W + x; if (M[k0]) return M[k0] === 1;
  const st = (tx, ty) => tx >= 0 && ty >= 0 && tx < W && ty < H && canStand({ kind: 'player' }, tx + .5, ty + .5);
  if (!st(x, y)) return false;
  const seen = new Set([k0]), q = [k0];
  while (q.length && seen.size < TMAP_ROOM) { const k = q.pop(), cx = k % W, cy = (k - cx) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, nk = ny * W + nx; if (seen.has(nk) || !st(nx, ny)) continue;
      if (M[nk] === 1) { for (const j of seen) M[j] = 1; return true; } seen.add(nk); q.push(nk); } }
  const v = seen.size >= TMAP_ROOM ? 1 : 2; for (const j of seen) M[j] = v; return v === 1;
}
function tmapFault(x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= W || y >= H) return 'edge';
  const t = tAt(x, y); if (BLK[t] || t === T.WA || !canStand(P, x + .5, y + .5)) return 'stand';
  if (STAIRS.some(o => Math.floor(o.x) === x && Math.floor(o.y) === y)) return 'stair';
  if (levelAt(x, y) || (typeof storeyOf === 'function' && storeyOf(x, y))) return 'pocket';
  if (protAt(x + .5, y + .5)) return 'prot';
  if (DOORK.has(y * W + x)) return 'door';
  if (typeof HO !== 'undefined' && HO.list.some(h => hoRects(h).some(r => x + 1 > r[0] && x < r[2] && y + 1 > r[1] && y < r[3]))) return 'house';
  if (!tmapRoomy(x, y)) return 'sealed';
  return '';
}
/* QA-026: why a chest standing at (x, y) cannot stay (treasure.ts chestFault): ground no one may stand on, a stair, a doorway. Town
   ground or an islet leave it be: a wreck's chest comes ashore beside its angler, wherever that is. */
function tmapChestFault(x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= W || y >= H) return 'edge';
  const t = tAt(x, y); if (BLK[t] || t === T.WA || !canStand(P, x + .5, y + .5)) return 'stand';
  if (STAIRS.some(o => Math.floor(o.x) === x && Math.floor(o.y) === y)) return 'stair';
  if (DOORK.has(y * W + x)) return 'door';
  return '';
}
function tmapSpot(seed) {
  const rng = mulberry(seed);
  for (let k = 0; k < 400; k++) { const x = Math.floor(rng() * W), y = Math.floor(rng() * H); if (!tmapFault(x, y)) return { x, y }; }
  const N = W * H, start = Math.floor(rng() * N);
  for (let i = 0; i < N; i++) { const k = (start + i) % N, x = k % W, y = (k - x) / W; if (!tmapFault(x, y)) return { x, y }; }
  return null;
}
/* QA-026: the nearest spot to (x, y) that keeps the rules, ring by ring (treasure.ts nearestSpot) */
function tmapNearest(x, y, maxR) {
  for (let r = 0; r <= (maxR || 40); r++) { let best = null, bd = Infinity;
    for (let ty = y - r; ty <= y + r; ty++) for (let tx = x - r; tx <= x + r; tx++) { if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) !== r) continue; const d = Math.hypot(tx - x, ty - y); if (d >= bd || tmapFault(tx, ty)) continue; best = { x: tx, y: ty }; bd = d; }
    if (best) return best; }
  return null;
}
function newTreasureMap(lvl) {
  const seed = Math.floor(R() * 1e9), at = tmapSpot(seed); if (!at) return null;
  return SF.newItem('tmap', 1, { level: lvl, seed, tx: at.x, ty: at.y });
}
/* QA-026: a decoded map whose spot no longer keeps the rules (your house built over it) points at the nearest spot that does */
function tmapRepoint(it) {
  if (!it.decoded || it.dug || !tmapFault(it.tx, it.ty)) return false;
  const at = tmapNearest(it.tx, it.ty, 40); if (!at) return false;
  it.tx = at.x; it.ty = at.y; P.pack.ver++; P.cx.pins = (P.cx.pins || []).filter(p => p.k !== 'tmap:' + it.uid); P.cx.pins.push({ k: 'tmap:' + it.uid, n: `Treasure (level ${it.level})`, x: it.tx, y: it.ty });
  log(`The ground the map showed has changed. It now shows a spot near ${it.tx}, ${it.ty}, pinned on your map.`, '#ffe08a'); return true;
}
Object.assign(ABIL, {
  armslore: { n: 'Arms Lore', cd: 1, fn: () => { const w = P.equip.weapon || P.equip.chest; if (w) return itemSkill('armslore', w.uid, true); log('Choose a weapon or piece of armor in your backpack (Arms Lore).'); openPanel('bag'); } },
  itemid: { n: 'Item Identification', fn: () => { log('Choose an item in your backpack and press Identify.'); openPanel('bag'); } },
  taste: { n: 'Taste Identification', cd: 1, fn: () => { log('Choose food, drink or a potion in your backpack and press Taste.'); openPanel('bag'); } },
  beg: { n: 'Begging', cd: SKD.BEG.delay, fn: () => pickTarget('Tap the person to beg from.', e => e.kind === 'npc' && e.role !== 'guard' && !e.dev && !e.gone, begUse) },
  camp: { n: 'Camping', fn: () => campUse() },
  forensic: { n: 'Forensic Evaluation', cd: 1, fn: () => forensicUse() },
  herd: { n: 'Herding', cd: 1, fn: () => { if (!SF.count(P.pack, 'crook') && !(P.equip.weapon && P.equip.weapon.id === 'crook')) return log('You need a shepherd\'s crook (Carpentry makes them).', '#ffb070'); pickTarget('Tap the animal to herd.', e => isAnimal(e), herdPick); } },
  snoop: { n: 'Snooping', cd: 1, fn: () => pickTarget('Tap the person or creature whose pack you want to look into.', packOwner, snoopUse) },
  spirit: { n: 'Spirit Speak', cd: 10, fn: () => spiritUse() },
  draw: { n: 'Cartography', fn: () => openCraft('map') },
  scribe: { n: 'Inscription', fn: () => { SF.SK.addInscription(); openCraft('scribe'); } },
  dig: { n: 'Dig for treasure', fn: () => digUse() } });
/* ---- Arms Lore and Taste Identification (item targets) ---- */
ITEM_SKILL.armslore = it => {
  const d = SF.ITEMS[it.id], w = SF.weaponOf(it); if (!w && !(d.slot && d.slot !== 'weapon' && d.cat !== 'jewelry')) return log('That is neither a weapon nor armor.', '#ffb070');
  if (!cdReady('armslore', 1)) return; useAbilityReveal('armslore'); if (!skillCheck('armslore', 0, 100)) return log('You are not certain…', '#a8a8a8');
  const s = sv('armslore'), exact = SKD.readExact(s), max = it.maxc || it.omax || 100;
  let msg = `${SF.itemName(it)} ${SKD.conditionWord(it.cond, max)}${s >= 50 && it.cond !== undefined ? ` (${Math.round(it.cond)}/${max})` : ''}`;
  if (it.quality === 'exceptional') msg += ', and is of exceptional quality';
  if (w) { const md = SKD.magicDmg(it), avg = (w.dmg[0] + w.dmg[1]) / 2 * (1 + md); msg += `. It ${SKD.dmgWord(avg)}${exact ? ` (${w.dmg[0]}–${w.dmg[1]}${md ? ' +' + Math.round(md * 100) + ' %' : ''})` : ''}`; if (it.venom) msg += `. It is coated with poison (${it.venom.charges} uses)`; }
  else { const ar = SF.EQ.regionAR(it); msg += `. It ${SKD.arWord(ar)}${exact ? ` (AR ${Math.round(ar)})` : ''}`; }
  log(msg + '.', '#e8d8b0');
};
ITEM_SKILL.taste = it => {
  const d = SF.ITEMS[it.id]; if (!(d.use === 'eat' || d.cat === 'potion' || d.cat === 'food')) return log('You cannot taste that.', '#ffb070');
  if (!cdReady('taste', 1)) return; useAbilityReveal('taste'); if (!skillCheck('tasteidentification', 0, 100)) return log('You cannot discern anything about this.', '#a8a8a8');
  it.tasted = true; P.pack.ver++;
  const p = it.poison || d.poisonLvl || 0, word = ['', 'lesser', 'regular', 'greater', 'deadly'][p];
  log(p ? `It is ${d.poisonLvl ? 'a' : 'tainted with'} ${word} poison${d.poisonLvl ? ' potion' : ''}.` : d.cat === 'potion' ? `It is ${SF.ITEMS[it.id].n.toLowerCase()}, and safe.` : 'You detect nothing unusual.', p ? '#7be07b' : '#e8d8b0');
};
/* ---- Begging ---- */
function begUse(n) {
  if (!inReach(n, SKD.BEG.range) || !cdReady('beg', SKD.BEG.delay)) return; useAbilityReveal('beg');
  if (GT < (n.begAt || 0)) return say(n, pick(['I have already given thee something.', 'Away with thee!', 'Not again.']));
  say(P, pick(['Spare some gold, kind soul?', 'Any coin for a poor wanderer?', 'Please, a few coppers…']));
  const pack = npcPack(n), purse = SF.count(pack, 'gold');
  if (!skillCheck('begging', 0, 100) || !purse) { n.begAt = GT + 60; return say(n, pick(['I have nothing for thee.', 'Go find work!', 'Not today.'])); }
  const g = SKD.begAmount(sv('begging'), purse, R); SF.removeQty(pack, 'gold', g); give('gold', g); n.begAt = GT + SKD.BEG.perPerson;
  say(n, pick(['Here, take this.', 'Bless thee.', 'Get thee some bread.'])); log(`${n.name.split(',')[0]} gives you ${g} gold.`, '#ffe08a');
}
/* ---- Camping: kindling, campfires, secure camps ---- */
const CAMPS = [];
function campUse() {
  const fire = CAMPS.find(c => Math.hypot(c.x - P.x, c.y - P.y) <= SKD.CAMP.range);
  if (fire && fire.secureAt <= GT && SF.count(P.pack, 'bedroll')) return makeCamp(fire);
  if (fire && fire.secureAt <= GT) return log('Your camp is secure. With a bedroll you could make camp here.', '#9fd0ff');
  if (fire) return log(`Stay by your fire a little longer (${Math.ceil(fire.secureAt - GT)} s) and the camp will be secure.`);
  if (SF.count(P.pack, 'kindling')) return lightKindling();
  const tree = nearTree(); if (tree && carveBlade()) { P.task = { kind: 'kindling', label: 'Cutting kindling', t0: GT, t1: GT + 1.5, still: true, x0: P.x, y0: P.y }; return; }
  log('You need kindling: cut some from a tree with a blade, or buy it from a provisioner.', '#ffb070');
}
function nearTree() { for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.floor(P.x) + dx, y = Math.floor(P.y) + dy; if (tAt(x, y) === T.TR) return { x, y }; } return null; }
function lightKindling() {
  if (levelAt(Math.floor(P.x), Math.floor(P.y))) return log('You cannot light a fire here.', '#ffb070');
  const spot = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => [Math.floor(P.x) + dx, Math.floor(P.y) + dy]).find(([x, y]) => !BLK[tAt(x, y)] && tAt(x, y) !== T.WA && !STATIONS.some(s => s.x === x && s.y === y) && !CHESTS.has(y * W + x));
  if (!spot) return log('There is no room for a fire here.', '#ffb070'); const [fx, fy] = spot;
  if (campWet(fx, fy)) return log(SF_WEATHER.TOO_WET, '#a8c4e0');   // SBX-13: kindling will not catch in the rain (no kindling spent)
  useAbilityReveal('camp'); SF.removeQty(P.pack, 'kindling', 1);
  if (!skillCheck('camping', 0, 100) && !(gq('CF1').s === 'active' && gqStep('CF1') < 2)) return log('You fail to ignite the campfire.', '#a8a8a8');
  const c = { x: fx + .5, y: fy + .5, t0: GT, until: GT + SKD.CAMP.life, secureAt: GT + SKD.CAMP.secureAfter, under: tAt(fx, fy), st: { k: 'fire', x: fx, y: fy, camp: true } };
  tSet(fx, fy, T.FP); CAMPS.push(c); STATIONS.push(c.st); sndAt('world.hearth', c, { gain: .6 });   // the existing fire-pit tile is the campfire
  questEvent({ type: 'camp', op: 'lit' }); log('The kindling catches. You can cook here; stay close and the camp will be secure.', '#ffd090');
}
function makeCamp(c) { P.camp = { x: P.x, y: P.y, at: GT }; questEvent({ type: 'camp', op: 'made' }); save(); log('You feel it would be safe to rest here. You make camp; the game is saved and you will wake here.', '#9fd0ff'); }
/* SBX-13: is it raining on this tile (shared/weather.js wet; src/weather.js wxAt, which has no weather in sealed pockets)? */
function campWet(x, y) { return typeof wxAt === 'function' && SF_WEATHER.wet(wxAt(x + .5, y + .5)); }
function campTick() {
  for (let i = CAMPS.length - 1; i >= 0; i--) { const c = CAMPS[i];
    const dw = SF_WEATHER.douseStep(typeof wxAt === 'function' ? wxAt(c.x, c.y) : null, c.wetSince, GT); c.wetSince = dw.wetSince;   // SBX-13: rain puts the fire out
    if (dw.out) { c.until = GT - 1; c.doused = true; }
    if (Math.hypot(c.x - P.x, c.y - P.y) > SKD.CAMP.range && c.secureAt > GT) c.secureAt = GT + SKD.CAMP.secureAfter;   // you must stay by it for the camp to become secure
    if (!c.said && c.secureAt <= GT && Math.hypot(c.x - P.x, c.y - P.y) <= SKD.CAMP.range) { c.said = 1; log('Your camp is now secure.', '#9fd0ff'); }
    if (GT > c.until) { CAMPS.splice(i, 1); const k = STATIONS.indexOf(c.st); if (k >= 0) STATIONS.splice(k, 1); if (tAt(c.st.x, c.st.y) === T.FP) tSet(c.st.x, c.st.y, c.under); log(c.doused ? SF_WEATHER.DOUSED : 'Your campfire dies down.', '#a8a8a8'); } }
}
/* ---- Cartography: drawing maps is crafting (station: anywhere, a mapmaker's pen); treasure maps decode, then you dig ---- */
ITEM_SKILL.decode = it => {
  if (it.decoded && !it.dug && tmapRepoint(it)) return;
  if (it.decoded) return log(`The map shows a spot near ${it.tx}, ${it.ty}. It is pinned on your map.`);
  if (!SF.count(P.pack, 'mappen')) return log('You need a mapmaker\'s pen to decode a map.', '#ffb070');
  const w = SKD.tmapWindow(it.level || 1); if (sv('cartography') < w[0]) return log(`You cannot make anything of this level ${it.level} map yet.`, '#ffb070');
  useAbilityReveal('draw'); if (!skillCheck('cartography', w[0], w[1])) return log('You fail to make anything of the map.', '#a8a8a8');
  it.decoded = true; P.pack.ver++; P.cx.pins = P.cx.pins || []; P.cx.pins.push({ k: 'tmap:' + it.uid, n: `Treasure (level ${it.level})`, x: it.tx, y: it.ty }); log(`You decode the map: treasure lies near ${it.tx}, ${it.ty}. It is pinned on your map.`, '#ffe08a');
};
function digUse() {
  const it = P.pack.items.find(i => i.id === 'tmap' && i.decoded && !i.dug && Math.hypot(i.tx + .5 - P.x, i.ty + .5 - P.y) <= 3);
  if (!it) return log('You are not near the spot on any decoded map.', '#ffb070');
  if (!SF.count(P.pack, 'pickaxe') && !(P.equip.weapon && P.equip.weapon.id === 'pickaxe')) return log('You need a pickaxe to dig.', '#ffb070');
  if (tmapRepoint(it)) return;   // QA-026
  P.task = { kind: 'dig', map: it, label: 'Digging', t0: GT, t1: GT + 3, still: true, x0: P.x, y0: P.y };
}
const TMAP_TRAP = [0, 30, 45, 60, 75, 90];   // a dug chest's trap by map level
function treasureUp(it) {
  if (tmapFault(it.tx, it.ty) && !CHESTS.has(it.ty * W + it.tx)) return log('The ground here has changed. Read the map again.', '#ffb070');   // QA-026: never a chest where none may stand
  const lvl = it.level || 1, tier = lvl >= 3 ? 2 : 1, x = it.tx, y = it.ty; it.dug = true; P.pack.ver++;
  const under = tAt(x, y); tSet(x, y, T.CH); const c = { x, y, tier, open: false, refill: 0, treasure: lvl, under, trap: TMAP_TRAP[lvl], trapSeen: false };
  CHESTS.set(y * W + x, c);   // saved by treasureSave (v0.61.3: every dug chest, with its trap; was one P.cx.tchest)
  for (const g of SKD.TMAP_GUARDS[lvl]) { const m = spawnMon(g, x - P.x + (R() - .5) * 4, y - P.y + (R() - .5) * 4); if (m) { m.target = P; m.state = 'chase'; } }
  deedNote({ type: 'treasure' });
  log('You dig up a treasure chest! Its guardians rise to defend it.', '#ffe08a'); sndAt('gather.mine', { x: x + .5, y: y + .5 });
}
function treasureLoot(c) { const cont = chestLoot(c.tier), g = SKD.TMAP_GOLD[c.treasure]; cont.items.push(SF.newItem('gold', rnd(g[0], g[1]))); for (let i = 0; i < c.treasure; i++) { const id = pick(['kryss', 'battleaxe', 'spear', 'mace', 'waraxe', 'chain_tunic', 'plate_arms', 'kite_shield', 'closed_helm'].concat(SF.WEAPON_NEW)); const it = lootItem(id, 1, rnd(70, 100)); magicLoot(it, c.treasure, .8); cont.items.push(it); }
  { const xi = SF.MAGIC_LOOT.treasureExtra(c.treasure, R); if (xi) cont.items.push(xi); }   // UOR-7
  if (R() < .3) { const m = newTreasureMap(Math.min(5, c.treasure + 1)); if (m) cont.items.push(m); }
  if (SF.RARES) { const ri = SF.RARES.treasure(c.treasure, R, rareWho(), cont.items.some(SF.RARES.is)); if (ri) { rareFound(ri, P.x, P.y); cont.items.push(ri); } }   // SBX-9: a rare decoration in the hoard, now and then
  return cont; }
/* ---- Forensic Evaluation ---- */
function forensicUse() {
  if (!cdReady('forensic', 1)) return;
  const body = P.sel && P.sel.kind === 'corpse' && dist(P.sel, P) <= 3 ? P.sel : ents.filter(e => e.kind === 'corpse' && !e.gone && dist(e, P) <= 3).sort((a, b) => dist(a, P) - dist(b, P))[0];
  const chest = !body && nearChest(), box = !body && !chest && P.pack.items.find(i => i.id === 'lockbox' && i.picked);
  if (!body && !(chest && chest.picked) && !box) return log('Examine a body, or a chest or box whose lock was forced.', '#ffb070');
  useAbilityReveal('forensic'); if (!skillCheck('forensicevaluation', 0, 100)) return log('You cannot determine anything useful.', '#a8a8a8');
  const s = sv('forensicevaluation'), ago = t => { const m = Math.max(1, Math.round((GT - t) / 60)); return m + ' minute' + (m > 1 ? 's' : '') + ' ago'; };
  if (body) { const who = body.mine ? 'you' : body.name.replace(/ remains$/, ''); log(`These are the remains of ${who}, dead about ${ago(body.t0 || body.cont && body.cont.diedAt || GT)}.` + (s >= 50 ? (body.killer ? ` ${body.killer === P.name ? 'You' : cap1(body.killer)} killed ${body.mine ? 'you' : 'it'}.` : ' You find no sign of who killed it.') : ' You cannot tell who did it.'), '#e8d8b0'); return; }
  const p = (chest && chest.picked) || box.picked; log(`The lock was forced ${ago(p.at)}${s >= 40 ? ` by ${p.by === P.name ? 'you' : p.by}` : ''}.`, '#e8d8b0');
}
/* ---- Herding ---- */
function herdPick(m) {
  if (!inReach(m, SKD.HERD.range)) return;
  AIM = { range: SKD.HERD.dest, r: .6, ok: true, fn: pt => { AIM = null; herdUse(m, pt); }, pt: null, herd: true }; log('Tap where the animal should go.', '#9fd0ff');
}
function herdUse(m, pt) {
  if (!alive(m) || !cdReady('herd', 1)) return; useAbilityReveal('herd'); const d = tameMin(m.type) !== null ? tameMin(m.type) : monDiff(m);
  if (!skillCheck('herding', ...SKD.herdWindow(d))) return log('You don\'t seem to be able to persuade that to move.', '#a8a8a8');
  m.lured = { x: pt.x, y: pt.y, t0: GT, until: GT + SKD.HERD.walk }; m.target = null; m.state = 'idle'; floater(m.x, m.y, 'herded', '#c8e0ff'); log(`The ${MON[m.type].n} is herded toward the spot.`, '#c8e0ff');
}
/* ---- Snooping ---- */
let SNOOP = null;
function snoopUse(e) {
  if (!inReach(e, SKD.STEAL.range) || !cdReady('snoop', 1)) return;
  if (P.hidden) reveal('You reveal yourself as you reach for their pack.');   // snooping unhides (UOSA)
  if (!skillCheck('snooping', 0, 100)) { log('You fail to peek into the container.', '#ffb070');
    if (e.kind === 'npc') say(e, pick(['Keep thy hands to thyself!', 'What dost thou think thou art doing?'])); else if (!e.target) { e.target = P; e.state = 'chase'; } return; }
  SNOOP = e; npcPack(e); openPanel('snoop');
}
/* ---- Spirit Speak ---- */
function spiritUse() {
  if (!cdReady('spirit', 10)) return; useAbilityReveal('spirit');
  if (!skillCheck('spiritspeak', 0, 100)) return log('You fail to contact the netherworld.', '#a8a8a8');
  P.spiritUntil = GT + SKD.spiritFor(sv('spiritspeak')); log('You establish a connection to the netherworld.', '#c8b0ff');
}
const GHOST_LINES = ['I was a fisher here, before the bell rang for me.', 'Dig where the reeds grow thin, by the old cairn…', 'Tell my brother I kept the ring.', 'The Bellkeeper does not sleep.', 'Do not trust the drowned captain\'s maps.', 'Bandage your wounds before the night comes.'];
function ghostSpeech(e, line) { if (P.spiritUntil > GT || P.ghost) say(e, line); else say(e, pick(['OOooOOoo', 'oOOoooO', 'OOoo… oOOo'])); }
function spiritTick() {
  const al = allyOf(); if (al && al.ghost && dist(al, P) < 12 && GT > (al.ghostSay || 0)) { al.ghostSay = GT + 14; ghostSpeech(al, pick(['Take me to a healer, or bandage me back.', 'It is so cold here…', 'Do not leave me behind.'])); }
  const hr = hourOfDay(); if (P.spiritUntil > GT && GT > (P.whisperAt || 0) && (hr < 5 || hr > 21)) {
    const g = ECOS && ECOS.regions ? [...ECOS.regions.values()].find(r => r.kind === 'graveyard' && Math.hypot(r.x - P.x, r.y - P.y) < 18) : null;
    if (g && P.spiritUntil > GT && GT > (P.whisperAt || 0)) { P.whisperAt = GT + 25; log('A spirit whispers: “' + pick(GHOST_LINES) + '”', '#c8b0ff'); }
  }
}
TASKS.kindling = () => { give('kindling', 1); log('You cut some kindling.'); };
TASKS.dig = t => { const it = t.map; const w = SKD.digWindow(it.level || 1);
  if (!skillCheck('mining', w[0], w[1])) return log('You dig, but find nothing yet. Keep digging.', '#a8a8a8'); treasureUp(it); };
/* a found item: gear arrives as a proper instance (material, durability), worn to pct % of its maximum */
function lootItem(id, q, pct) { if (SF.EQ.isGear(id)) { const it = SF.EQ.make(id, { origin: 'loot' }); if (it.omax) it.cond = Math.max(1, Math.round(it.omax * pct / 100)); return it; } return SF.newItem(id, q, SF.WEARABLE(id) ? { cond: pct, maxc: 100 } : null); }
function chestLoot(tier) { const c = SF.newContainer('chest'); const add = (id, a, b) => { const q = rnd(a, b); if (q > 0) c.items.push(lootItem(id, q, rnd(70, 100))); };
  if (tier === 0) { add('gold', 15, 40); add('bandage', 2, 5); add(pick(Object.values(SF.REAGENT)), 2, 5); }
  if (tier === 1) { add('gold', 40, 90); add('draught', 0, 1); add('ironbar', 1, 2); add('lockpick', 1, 3); add(pick(Object.values(SF.REAGENT)), 3, 6); }
  if (tier === 2) { add('gold', 100, 200); add('bellshard', 1, 2); add('draught', 1, 2); if (R() < .35) add(pick(['chain_tunic', 'glaive', 'crossbow', 'studded_tunic', 'kryss', 'battleaxe', 'spear', 'norse_helm', 'kite_shield', 'ringmail_leggings']), 1, 1); for (const it of c.items) magicLoot(it, 3, .5); if (R() < .2) { const m = newTreasureMap(1 + Math.floor(R() * 2)); if (m) c.items.push(m); } }
  if (tier >= 1) { const xi = SF.MAGIC_LOOT.chestExtra(tier, R); if (xi) c.items.push(xi); }   // UOR-7: now and then a wand, a charged ring or a magic piece
  if (SF.RARES) { const ri = SF.RARES.chest(tier, R, rareWho()); if (ri) { rareFound(ri, P.x, P.y); c.items.push(ri); } }   // SBX-9: a deep chest's rare decoration, now and then
  return c; }
/* v0.61.3: dug treasure chests through a reload. Each chest still in the world is kept by its tile: level, tier, the ground under it,
   its trap and whether the trap was found. An opened chest's contents (their real uids) and relock time travel in the save's
   `chests` rows like any opened chest; one whose time ran out is gone, as it would have been. Older saves had one P.cx.tchest
   (unopened only, no trap): it comes back with its level's trap. */
function treasureSave() { const out = []; for (const c of CHESTS.values()) if (c.treasure) out.push({ x: c.x, y: c.y, tier: c.tier, lvl: c.treasure, under: c.under, trap: c.trap || 0, trapSeen: !!c.trapSeen, opened: !!c.open }); return out; }
function treasureLoad(cx, rows) {
  const list = cx && Array.isArray(cx.tchests) ? cx.tchests : cx && cx.tchest && !cx.tchest.opened ? [Object.assign({ trap: TMAP_TRAP[cx.tchest.lvl] || 0 }, cx.tchest)] : [];
  const live = new Set(); for (const r of rows || []) if (Array.isArray(r) && r[1] > 0) live.add(+r[0]);
  for (const t of list) { if (!t || !Number.isInteger(t.x) || !Number.isInteger(t.y) || t.x < 0 || t.y < 0 || t.x >= W || t.y >= H || !(t.lvl >= 1 && t.lvl <= 5)) continue;
    const k = t.y * W + t.x; if (t.opened && !live.has(k)) continue; const was = CHESTS.get(k); if (was && !was.treasure) continue;
    let x = t.x, y = t.y, under = Number.isFinite(t.under) ? t.under : T.G;
    if (!t.opened && !was && tAt(x, y) !== T.CH && tmapChestFault(x, y)) {   // QA-026 (#506): the world changed under an unopened chest (water, a wall, a stair, a doorway): it moves to the nearest spot that keeps a map's rules, never lost
      const at = tmapNearest(x, y, 200); if (!at || CHESTS.has(at.y * W + at.x)) continue; x = at.x; y = at.y; under = tAt(x, y); }
    tSet(x, y, T.CH); CHESTS.set(y * W + x, { x, y, tier: t.tier === 2 ? 2 : 1, open: false, refill: 0, treasure: t.lvl, under, trap: Math.max(0, +t.trap || 0), trapSeen: !!t.trapSeen }); }
}
/* SF-QA-011/013: the one physical opening of a locked chest's lid, whatever undid the lock (a picked lock, or Open Seal and then
   Interact). The loot is rolled once and never again while the chest stays open; an armed ordinary trap fires once, before anything
   shows; a rune trap fires in openChest. */
function liftLid(c) { c.open = true; c.unsealed = 0; c.refill = GT + 600; if (!c.cont) c.cont = c.treasure ? treasureLoot(c) : chestLoot(c.tier); if (c.trap) springChestTrap(c); openChest(c, true); }
/* a chest whose open time ran out relocks with a new trap roll (a dug treasure chest is gone instead: false) */
function chestRelock(c) { if (c.treasure) { CHESTS.delete(c.y * W + c.x); tSet(c.x, c.y, c.under); return false; } c.open = false; c.cont = null; c.unsealed = 0; chestTrapRoll(c); return true; }
/* fresh: the lid actually opens; otherwise this only reopens the loot panel of an open chest (UI only). A trap that killed the
   opener shows the ghost nothing; the contents stay in the chest. */
function openChest(c, fresh) { springRuneTrap(c, false); if (P.ghost) return; P.lootOpen = { kind: 'chest', x: c.x + .5, y: c.y + .5, cont: c.cont, name: 'chest', expires: c.refill }; openPanel('loot'); if (fresh) sndAt('chest.open', P.lootOpen, { delay: .3 }); else snd('ui.open'); }
function springOnPlayer() { snd('trap.spring', { key: 'P' }); damagePlayer(SF.TRAP.dmg, null, 'phys', { quiet: 1 }); P.slowUntil = GT + SF.TRAP.slowFor; log('A snare bites your leg! Slowed.', '#ff8a6a'); WFX.trap('teeth', P.x, P.y); }
function interactExtra() {
  // chests
  for (const c of CHESTS.values()) { if (Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) > 2) continue;
    if (c.open && GT > c.refill && !chestRelock(c)) continue;
    if (!c.open && c.unsealed > GT) { liftLid(c); return true; }   // Open Seal undid the lock: the lid lifts and an armed trap fires (SF-QA-011)
    if (!c.open && c.trap && !SF.count(P.pack, 'lockpick') && c.trapSeen) { log(`A locked and trapped chest (trap ${c.trap}). Remove Trap, then pick the lock.`, '#ffb070'); return true; }
    if (c.open) { openChest(c); return true; }
    if (!SF.count(P.pack, 'lockpick')) { log(`A locked chest (difficulty ${SF.CHEST_DIFF[c.tier]}). You need lockpicks.`, '#ffb070'); return true; }
    P.task = { kind: 'lock', chest: c, label: 'Picking lock', t0: GT, t1: GT + SF.LOCK_TIME, still: true, x0: P.x, y0: P.y }; sndAt('lock.pick', { x: c.x + .5, y: c.y + .5 }); return true; }
  // revealed snares
  const tr = TRAPS.find(t => !t.hidden && t.owner !== 'P' && Math.hypot(t.x - P.x, t.y - P.y) <= 2);
  if (tr) { untrapUse(null, tr); return true; }   // v0.68.1: the same requirements and cooldown as the Remove Trap button
  return false;
}
/* v0.68.1: who takes the stairs with you, chosen where you stand before you move: your own pets close by (6 m, in sight) that are
   following or fighting for you. A pet told to Stay, a rooted one, or one left further away stays where it is. */
function stairFollowers() { return ents.filter(p => p.kind === 'pet' && !p.gone && !p.dead && !SF_PETORDERS.holds(p.order) && !(p.rooted > GT) && dist(p, P) <= 6 && los(P, p)); }
/* stairs between the surface and the dungeon levels (and a house stair). A ghost takes them too, as the server's step does (shared/movement.js), so a ghost can walk out of a dungeon. */
function stairStep() {
  const tx = Math.floor(P.x), ty = Math.floor(P.y), t = tAt(tx, ty);
  const hs = STOREY_STAIRK.size ? STOREY_STAIRK.get(ty * W + tx) : null;   // a house stair (src/storeys.js): no fade, you keep your target
  if ((t === T.SD || t === T.SU || hs) && GT > (P.stairCd || 0)) { const x0 = P.x, y0 = P.y, s = hs || STAIRS.find(o => o.x === tx && o.y === ty); if (s && hs) { P.stairCd = GT + .8; const fol = stairFollowers(); P.x = s.to.x; P.y = s.to.y; const placed = [P]; for (const p of fol) { const sp = landingSpot(P, { x: P.x, y: P.y }, p, placed) || { x: P.x, y: P.y }; p.x = sp.x; p.y = sp.y; placed.push(p); } }
    else if (s) { P.stairCd = GT + 1.5; P.stairT = GT; const fol = stairFollowers(); P.x = s.to.x; P.y = s.to.y; const placed = [P]; for (const p of fol) { const sp = landingSpot(P, { x: P.x - .6, y: P.y + .6 }, p, placed) || { x: P.x, y: P.y }; p.x = sp.x; p.y = sp.y; placed.push(p); } P.armed = false; P.sel = null; FX.push({ k: 'puff', x: P.x, y: P.y, t0: GT, dur: .5 }); log((ZONE_NAME[zoneAt(Math.floor(P.x), Math.floor(P.y))] || 'You climb out') + '.', '#ffe08a'); }
    if (s && typeof BDS !== 'undefined' && BDS.esc && Math.hypot(BDS.esc.e.x - x0, BDS.esc.e.y - y0) <= 24) bdCarry(); }   // a traveller in your care takes the stair with you, as online (world.ts tookStair)
}
function worldTick(dt) {
  if (typeof shipsTick === 'function') shipsTick(dt);   // player ships sail and carry everyone aboard (src/ships.js)
  if (typeof hoTick === 'function') hoTick();   // MP-08h-08: the offline house's visits, upkeep and fall (src/housing-offline.js)
  stairStep();
  // snares
  for (let i = TRAPS.length - 1; i >= 0; i--) { const tr = TRAPS[i]; if (tr.until && GT > tr.until) { TRAPS.splice(i, 1); continue; } if (GT < (tr.armedAt || 0)) continue;
    if (tr.owner !== 'P' && !P.ghost && Math.hypot(tr.x - P.x, tr.y - P.y) < .6) { TRAPS.splice(i, 1); springOnPlayer(); continue; }
    if (tr.owner === 'P') for (const m of ents) if (m.kind === 'mon' && alive(m) && Math.hypot(tr.x - m.x, tr.y - m.y) < .7) { TRAPS.splice(i, 1); WFX.trap('teeth', m.x, m.y); m.slowUntil = GT + SF.TRAP.slowFor; floater(m.x, m.y, 'snared', '#e8d090'); sndAt('trap.spring', tr); damageMon(m, SF.TRAP.dmg, 'phys', P, { quiet: 1 }); break; } }
}
function seedTraps() { for (const [cx, cy] of [[232, 288], [318, 304], [395, 284], [300, 288], [360, 178]]) for (let k = 0; k < 2; k++) { const x = cx + (R() - .5) * 8, y = cy + (R() - .5) * 6; if (!BLK[tAt(Math.floor(x), Math.floor(y))]) TRAPS.push({ x, y, owner: 'world', hidden: true, armedAt: 0, until: 0, diff: 40 }); } }

/* ================= BRINE ROADS: landmarks, protected roads, starter quest, area map ================= */
const LM = {
  quay:   { n: 'Saltmarsh Quay',  x: 92,  y: 300 },
  beacon: { n: 'Shore Beacon',    x: 134, y: 164 },
  gate:   { n: 'Brine Road Gate', x: 245, y: 376 },
  cross:  { n: 'Brine Crossroads', x: 300, y: 300 },
  pine:   { n: 'Pinewatch Woods', x: 300, y: 165 },
  ford:   { n: 'Reedwater Ford',  x: 420, y: 300 },
  silt:   { n: 'Siltmarsh',       x: 448, y: 420 },
  wreck:  { n: 'Wreck Strand',    x: 540, y: 330 } };
const ROUTE = {
  lantern: [[118, 262], [121, 236], [126, 208], [130, 184], [134, 170]],
  brine: [[128, 300], [168, 318], [208, 348], [245, 376]],
  brine2: [[245, 376], [272, 346], [300, 300]] };
const PROT = new Uint8Array(W * H);
const protAt = (x, y) => x >= 0 && y >= 0 && x < W && y < H && PROT[Math.floor(y) * W + Math.floor(x)] === 1;
const riverX = y => 420 + Math.round(7 * Math.sin(y / 23));
T.BC = 30; T.BS = 31; BLK[T.BC] = 1; BLK[T.BS] = 1;
/* Anniabreen tiles (v0.20): cliff, stone bridge deck, grave, crop rows */
T.CL = 32; T.SBR = 33; T.GV = 34; T.CP = 35; BLK[T.CL] = 1; LOSB[T.CL] = 1;
/* CRAFT-06 (src/textiles.js): the farms' crop rows are flax, picked like a reed bed (forage: no skill, no tool); online the server reads
   what a forage ground gives from resources.json forage, exported from NODE / NODE_OUT (src/online.js onResourceSource) */
NODE[T.CP] = 'forage'; NODE_OUT[T.CP] = 'flax'; NODE_NAME[T.CP] = 'flax row';
/* Abeerdoom (v0.77): castle curtain wall, tall dressed grey stone (src/abeerdoom.js draws it) */
T.CW = 36; BLK[T.CW] = 1; LOSB[T.CW] = 1; BLK[T.GV] = 1;
const QUEST_CRAB = { x: LM.beacon.x + 4.5, y: LM.beacon.y + 4.5 };
const BEACON_REWARD = { bandage: 5, gold: 40 };   // Brann's reward for A Light for the Quay (also the server's, src/online.js onQuestSource)

function genBrine(r, carve, disc) {
  const L = LM;
  // river with one crossable ford
  for (let y = 130; y < 560; y++) { const rx = riverX(y); for (let x = rx - 4; x <= rx + 4; x++) { const t = tAt(x, y); if (t === T.WA && Math.abs(x - rx) > 1) continue; tSet(x, y, Math.abs(x - rx) <= 1 ? T.WA : T.SH); } }
  // roads
  carve(ROUTE.lantern, 2, T.RD); carve(ROUTE.brine, 3, T.RD); carve(ROUTE.brine2, 3, T.RD);
  disc(L.cross.x, L.cross.y, 6, (x, y) => tSet(x, y, T.RD)); tSet(L.cross.x + 6, L.cross.y - 6, T.LP);
  L.ford.x = riverX(300);
  carve([[300, 300], [360, 298], [L.ford.x - 6, 300]], 3, T.RD); carve([[L.ford.x + 5, 298], [459, 290]], 3, T.RD);
  for (let y = 296; y <= 304; y++) for (let x = L.ford.x - 5; x <= L.ford.x + 5; x++) tSet(x, y, T.SH);
  // Pinewatch Woods: dense pines, a loop trail, and a trail down to the ford
  disc(L.pine.x, L.pine.y, 46, (x, y) => { if (tAt(x, y) === T.G && r() < .5) tSet(x, y, T.TR); });
  const ring = []; for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2; ring.push([Math.round(L.pine.x + Math.cos(a) * 27), Math.round(L.pine.y + Math.sin(a) * 24)]); }
  carve(ring, 2, T.DI); carve([[300, 294], [300, 250], [300, 165]], 2, T.DI); disc(L.pine.x, L.pine.y, 4, (x, y) => tSet(x, y, T.DI));
  carve([[327, 168], [352, 205], [382, 248], [L.ford.x - 5, 295]], 2, T.DI);
  // Siltmarsh and Wreck Strand trails
  carve([[L.ford.x + 5, 304], [436, 350], [448, 398], [448, 420]], 2, T.DI);
  carve([[448, 420], [492, 398], [522, 364], [537, 336]], 2, T.DI);
  carve([[L.ford.x + 5, 296], [450, 262], [500, 244], [532, 274], [540, 322]], 2, T.DI);
  disc(L.silt.x, L.silt.y, 5, (x, y) => tSet(x, y, T.DI));
  disc(L.wreck.x, L.wreck.y, 13, (x, y) => { const t = tAt(x, y); if (t !== T.WA) tSet(x, y, r() < .06 ? T.SB : T.SA); });
  for (const [wx, wy, len] of [[542, 320, 9], [534, 338, 7]]) for (let i = 0; i < len; i++) { if (i % 3 !== 1) { tSet(wx + i, wy, T.WL); tSet(wx + i, wy + 3, T.WL); } tSet(wx + i, wy + 1, T.FL); tSet(wx + i, wy + 2, T.FL); }
  // Shore Beacon headland
  disc(L.beacon.x, L.beacon.y, 9, (x, y, d) => tSet(x, y, d < .5 ? T.DI : d > .85 ? T.SA : T.G)); tSet(L.beacon.x, L.beacon.y, T.BC);
  // protected area: the Quay, Lantern Road, the beacon headland, and Brine Road up to the gate
  const q = ZONES.quay; for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++) PROT[y * W + x] = 1;
  const along = (pts, fn) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2); for (let k = 0; k <= n; k++) fn(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, x1 - x0, y1 - y0, k, i); } };
  const mark = (cx, cy, rad) => { for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) if (Math.hypot(x + .5 - cx, y + .5 - cy) <= rad && x >= 0 && y >= 0 && x < W && y < H) PROT[y * W + x] = 1; };
  along(ROUTE.lantern, (x, y) => mark(x + 1, y + 1, 5)); along(ROUTE.brine, (x, y) => mark(x + 1.5, y + 1.5, 5)); mark(L.beacon.x + .5, L.beacon.y + .5, 11);
  const g = L.gate, p = ROUTE.brine[ROUTE.brine.length - 2], dl = Math.hypot(g.x - p[0], g.y - p[1]), dx = (g.x - p[0]) / dl, dy = (g.y - p[1]) / dl; L.gate.dx = dx; L.gate.dy = dy;
  for (let y = g.y - 9; y <= g.y + 9; y++) for (let x = g.x - 9; x <= g.x + 9; x++) if ((x + .5 - g.x - 1.5) * dx + (y + .5 - g.y - 1.5) * dy > 0) PROT[y * W + x] = 0;
  // gate pillars and lamps across the road at the boundary
  for (const s of [-1, 1]) { const ox = -dy * s, oy = dx * s; const at = k => [Math.round(g.x + 1.5 + ox * k), Math.round(g.y + 1.5 + oy * k)]; const [lx, ly] = at(3.6); tSet(lx, ly, T.LP); for (const k of [4.8, 5.8]) { const [wx, wy] = at(k); tSet(wx, wy, T.WL); } }
  // boundary stones along the protected roads
  const stone = (x, y) => { x = Math.round(x); y = Math.round(y); const t = tAt(x, y); if (t === T.G || t === T.SA || t === T.TR || t === T.DI) tSet(x, y, T.BS); };
  for (const route of [ROUTE.lantern, ROUTE.brine]) along(route, (x, y, ddx, ddy, k) => { if (k % 14 !== 7) return; const l = Math.hypot(ddx, ddy); const nx = -ddy / l, ny = ddx / l; stone(x + 1 + nx * 5.2, y + 1 + ny * 5.2); stone(x + 1 - nx * 5.2, y + 1 - ny * 5.2); });
}

/* ---------- starter quest: A Light for the Quay ---------- */
MON.wreckcrab = { n: 'wreck crab', col: '#c0502a', size: .9, h: 28, hp: 34, atk: 35, def: 30, dmg: [3, 6], reach: 1.2, tele: .6, rec: 1.4, speed: 2.4, aggro: 6, leash: 9, armor: 15, diff: 30, loot: { shelldust: [1, 2], gold: [2, 6] }, skin: { meat: [1, 1] } };
MON.skeleton = { n: 'drowned skeleton', col: '#c8b890', size: 1, h: 60, hp: 55, atk: 58, def: 50, dmg: [7, 11], reach: 1.3, tele: .5, rec: 1.1, speed: 3.6, aggro: 7, leash: 18, armor: 12, diff: 55, loot: { gold: [4, 16], bellshard: [0, 1], bone: [2, 5] } };
SPAWNS.push({ type: 'skeleton', x: 540, y: 330, r: 11, max: 3, n: 0, next: 0 });
// T2A halves damage to players at the end of a blow; creature damage ranges double so PvE threat stays near v0.16 (tuning)
for (const k in MON) { const d = MON[k]; if (d._x2) continue; d._x2 = 1; d.dmg = d.dmg.map(v => v * 2); if (d.ranged2) d.ranged2.dmg = d.ranged2.dmg.map(v => v * 2); }
const Q = () => P.quest || (P.quest = { beacon: 0 });
const hasWick = () => SF.count(P.pack, 'wick') > 0;
const crabAlive = () => ents.find(e => e.kind === 'mon' && e.quest === true && !e.gone && e.hp > 0);
function questObjective() { const g = teachObjective() || guildObjective(); if (g) return g; const a = abObjective(); return a !== undefined ? a : beaconObjective(); }   // v0.77: a character who starts in Abeerdoom is first sent to court (src/abeerdoom.js)
function beaconObjective() {
  const s = Q().beacon;
  if (s === 0) return { t: 'Speak to the Quaywarden', at: QW() };
  if (s === 1) { if (!hasWick()) return { t: 'Get a new wick from the Quaywarden', at: QW() }; return { t: !Q().crabDead ? 'Defeat the wreck crab at the Shore Beacon' : 'Light the Shore Beacon', at: LM.beacon }; }
  if (s === 2) return { t: 'Return to the Quaywarden', at: QW() };
  if (s === 3) return { t: 'Head east to Brine Road Gate', at: LM.gate };
  return null;
}
/* Brann's buttons act only while you still stand with him (the panel closes when you walk off), and his reward obeys the pack's
   weight and slot caps: what does not fit stays owed in quest.owed, is collected from him later, and is paid exactly once */
function atBrann() { const n = P.talkTo; if (n && n.role === 'quaywarden' && !n.gone && !P.ghost && dist(n, P) <= 4) return true; log('You are too far from the Quaywarden.', '#ffb070'); closePanel(); return false; }
const beaconOwed = () => { const o = Q().owed; return !!o && Object.keys(o).some(k => o[k] > 0); };
const owedText = o => Object.keys(o).filter(k => o[k] > 0).map(k => k === 'gold' ? o[k] + ' gold' : o[k] + ' ' + SF.ITEMS[k].n.toLowerCase() + (o[k] > 1 && k !== 'nightshade' ? 's' : '')).join(' and ');
function payBeacon(quiet) { const o = Q().owed; if (!o) return; const got = {};
  for (const k of ['bandage', ...SF.QUEST_REAG.give.map(g => g[0]), 'gold']) { if (!(o[k] > 0)) continue; if (SF.addItem(P.pack, SF.newItem(k, o[k]), cap()).ok) { got[k] = o[k]; o[k] = 0; } }
  if (Object.keys(got).length) { log('You receive ' + owedText(got) + '.', '#7ee08a'); if (!quiet) snd('loot.coin'); }
  if (beaconOwed()) log('Your pack is full. The Quaywarden keeps ' + owedText(o) + ' for you: speak to him when you have room.', '#ffb070'); else delete Q().owed; }
function QW() { return ents.find(e => e.role === 'quaywarden') || { x: 97, y: 303 }; }
function questTick() {
  const q = Q(); if (!P || P.ghost) return;
  if (q.beacon === 1 && !q.crabDead && !crabAlive()) { const d = MON.wreckcrab; addEnt({ kind: 'mon', type: 'wreckcrab', quest: true, name: d.n, x: QUEST_CRAB.x, y: QUEST_CRAB.y, hp: d.hp, max: d.hp, state: 'idle', home: { x: QUEST_CRAB.x, y: QUEST_CRAB.y }, sect: 0, ward: 0, purse: 0 }); }
  if (q.beacon === 3 && !protAt(P.x, P.y) && Math.hypot(P.x - LM.gate.x, P.y - LM.gate.y) < 14) { q.beacon = 4; log('You pass Brine Road Gate. Full-loot wilderness rules apply out here' + (ghKeeps() ? '. ' + ghKeeps() : ': die and everything you carry stays on your body.'), '#ff9a6a'); save(); }
  tutTick();
}
function questCrabKilled() { Q().crabDead = true; log('The wreck crab scuttles no more. Interact with the beacon to light it.', '#ffe08a'); save(); }
function nearBeacon() { return Math.hypot(P.x - LM.beacon.x - .5, P.y - LM.beacon.y - .5) <= 2.4; }
function useBeacon() {
  const q = Q();
  if (q.beacon >= 2) return log('The Shore Beacon burns bright over the water.');
  if (q.beacon === 0) return log('A cold beacon, its wick drowned by the storm. The Quaywarden may want it lit.');
  if (!q.crabDead) return log('The wreck crab will not let you near. Defeat it first.', '#ffb070');
  if (!hasWick()) return log('You need a dry wick. The Quaywarden can spare another.', '#ffb070');
  SF.removeQty(P.pack, 'wick', 1); q.beacon = 2; FX.push({ k: 'puff', x: LM.beacon.x + .5, y: LM.beacon.y + .5, t0: GT, dur: 1 }); sndAt('world.beacon', { x: LM.beacon.x + .5, y: LM.beacon.y + .5 });
  log('The beacon catches and roars to life. Return to the Quaywarden.', '#ffe08a'); save();
}
const QW_TEXT = '“The last storm put out our shore beacon. Take this wick up Lantern Road, light the beacon, and come back. Stick to the road. Beyond the boundary stones, you’re on your own.”';
function questPanel() {
  const n = P.talkTo; if (!n || n.role !== 'quaywarden' || dist(n, P) > 4) return null;   // walking off closes it, like a shop counter
  const s = Q().beacon; let body = '', btns = '';
  if (s === 0) { body = `<p>${QW_TEXT}</p>`; btns = btn('qaccept', 'Accept: A Light for the Quay', null, 'ac'); }
  else if (s === 1) { body = hasWick() ? '<p>“The beacon stands at the end of Lantern Road, north along the coast. Mind the crabs.”</p>' : '<p>“Lost the wick? Here, I keep spares.”</p>'; if (!hasWick()) btns = btn('qwick', 'Take a new wick', null, 'ac'); }
  else if (s === 2) { body = '<p>“I saw it from the docks. Good work. Take these for the road.”</p>'; btns = btn('qturn', 'Claim reward', null, 'ac'); }
  else if (beaconOwed()) { body = '<p>“Kept it for you. Here.”</p>'; btns = btn('qpay', 'Collect ' + owedText(Q().owed), null, 'ac'); }
  else body = '<p>“Brine Road runs east to the gate. Past the gate pillars the guards can’t help you: whatever you carry stays on your body if you fall. Bank what you can’t afford to lose.”</p>';
  return ['Quaywarden Brann', body + `<div class="row">${btns}</div>`];
}
/* the journal (L). Its "Tracked" line is questObjective(), the same objective the HUD chip, the map and the guide arrow show, so the
   three never disagree. An Abeerdoom character gets an Abeerdoom tab (court, what next, where the guard protects you); the Saltmarsh
   errand stays in its own tab and is only "now" for a character who took it. */
const abHome = () => !!(P.created && P.created.town === 'abeerdoom');
/* journalNow, capitalJournal, quayJournal and journalPanel live in src/journal.js, with the list of all work (guildJournal) */

/* ---------- screens: menu and area map ---------- */
let SCREEN = null;
function openScreen(k) {
  closePanel(); SCREEN = k; PT = null; RMB.on = false; JOY.on = false;   // QA 2026-12-18 UX-10: held walking keys stay held (moveIntent stands still behind a screen), so letting go or closing the map behaves
  if (typeof closeMenu === 'function') closeMenu(true); document.body.classList.add('scr-open'); $('#mapScr').hidden = k !== 'map';
  if (k === 'map') { mapOpened(); sizeMap(); mapStart(); drawMap(); }
}
function closeScreen() { SCREEN = null; document.body.classList.remove('scr-open'); $('#mapScr').hidden = true; }
const MV = { s: 1, ox: 0, oy: 0 }; let mapBase = null, mapProt = null;
/* buildMapImgs and drawMap (the chart itself) live in src/worldmap.js */
function sizeMap() { const c = $('#mapc'), r = c.getBoundingClientRect(); c.width = Math.round(r.width * DPR); c.height = Math.round(r.height * DPR); }
/* Fit frames the land you are on (Saltmarsh or Anniabreen); World shows both */
/* v0.93: both maps are turned 45° to match the isometric camera, as UO's radar is: screen-left on the map is screen-left in
   the world, and north points up-right. MV holds the view in the turned frame (u, v) = MAPROT(x, y). */
const MAPK = Math.SQRT1_2, MAPROT = (x, y) => [(x - y) * MAPK, (x + y) * MAPK];
function mapPt(x, y) { const [u, v] = MAPROT(x, y); return [(u - MV.ox) * MV.s, (v - MV.oy) * MV.s]; }
function mapFit(all) { const c = $('#mapc'); const b = all ? [0, 0, W, H] : P && (P.x >= SW || P.y >= SW) ? ANN_BOUNDS : [35, 40, 575, 560];
  const cs = [MAPROT(b[0], b[1]), MAPROT(b[2], b[1]), MAPROT(b[0], b[3]), MAPROT(b[2], b[3])], us = cs.map(q => q[0]), vs = cs.map(q => q[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  MV.s = Math.min(c.width / (u1 - u0), c.height / (v1 - v0)); MV.ox = (u0 + u1) / 2 - c.width / 2 / MV.s; MV.oy = (v0 + v1) / 2 - c.height / 2 / MV.s; }
{ const ptrs = new Map(); let last = null;
  const mc = () => $('#mapc');
  const st = () => { const v = [...ptrs.values()]; if (v.length === 1) return { x: v[0].x, y: v[0].y, d: 0 }; const [a, b] = v; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  addEventListener('DOMContentLoaded', () => { });
  setTimeout(() => { const c = mc(); if (!c) return;
    c.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); c.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX * DPR, y: e.clientY * DPR }); last = st(); });
    c.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId)) return; e.preventDefault(); ptrs.set(e.pointerId, { x: e.clientX * DPR, y: e.clientY * DPR }); const n = st();
      if (last) { if (n.d && last.d) { const k = n.d / last.d, wx = n.x / MV.s + MV.ox, wy = n.y / MV.s + MV.oy; MV.s = Math.max(.4, Math.min(14, MV.s * k)); MV.ox = wx - n.x / MV.s; MV.oy = wy - n.y / MV.s; } MV.ox -= (n.x - last.x) / MV.s; MV.oy -= (n.y - last.y) / MV.s; }
      last = n; drawMap(false, true); });
    const up = e => { ptrs.delete(e.pointerId); last = ptrs.size ? st() : null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaY < 0 ? 1.15 : 1 / 1.15, x = e.offsetX * DPR, y = e.offsetY * DPR, wx = x / MV.s + MV.ox, wy = y / MV.s + MV.oy; MV.s = Math.max(.4, Math.min(14, MV.s * k)); MV.ox = wx - x / MV.s; MV.oy = wy - y / MV.s; drawMap(false, true); }, { passive: false });
  }, 0); }

/* ---------- contextual HUD buttons ---------- */
function canInteract() {
  if (P.ghost) { const r = nearestRes(); return !!(r && Math.hypot(r.x - P.x, r.y - P.y) <= 2.5); }
  if (nearBeacon() || nearDoor() || annCanInteract()) return true;
  for (const e of ents) { if (e === P || e.gone || e.hidden || drillBody(e)) continue; const d = Math.hypot(e.x - P.x, e.y - P.y); if ((e.kind === 'npc' && d <= 2.5) || (e.kind === 'corpse' && d <= 2) || (e.kind === 'pet' && d <= 1.5 && false)) return true; }
  for (const c of CHESTS.values()) if (Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y) <= 2) return true;
  for (const s of STATIONS) if (Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) <= 2) return true;
  const sel = P.sel; if (sel && sel.kind === 'node') return true;
  const fx = Math.floor(P.x), fy = Math.floor(P.y); for (let y = fy - 1; y <= fy + 1; y++) for (let x = fx - 1; x <= fx + 1; x++) { const t = tAt(x, y); if (NODE[t] || t === T.SD || t === T.SU) return true; if (t === T.WA && SF.count(P.pack, 'rod') && fishWater(x, y)) return true; }
  return false;
}
/* where the HUD stands, for the golden arrow; read a few times a second */
const ARW = { at: -1e9, r: [], last: null };
/* where message lines can be seen: older ones run out over the top of the log's box and are cut there, but still have a place on the page */
function logRects() { const el = document.getElementById('log'); if (!el || el.hidden) return []; const box = el.getBoundingClientRect(), cut = getComputedStyle(el).overflowY !== 'visible';
  return [...el.children].map(e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, top: cut ? Math.max(r.top, box.top) : r.top, bottom: cut ? Math.min(r.bottom, box.bottom) : r.bottom }; }).filter(r => r.width && r.bottom > r.top); }
function arrowHud() {
  const now = performance.now(); if (now - ARW.at < 300) return ARW.r; ARW.at = now; ARW.r = [];
  for (const el of document.querySelectorAll('#me,#obj,#owbar,#topr,#tgt,#abar,#abar .abtg button,#abar .qbtab,#abar .pftab,#act button,#b-say')) { const r = el.getBoundingClientRect(); if (r.width && r.height && getComputedStyle(el).visibility !== 'hidden') ARW.r.push(r); }
  const lg = document.getElementById('log'); if (lg && !lg.classList.contains('hush')) ARW.r.push(...logRects());
  return ARW.r;
}
function questMarkers(g, S) {
  const o = questObjective(); const mk = (wx, wy, ch, h) => { const [x, y] = S(wx, wy); const yy = y - h / CAM.f - 14 + Math.sin(GT * 4) * 3; g.font = `bold 22px ${PXF}`; g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeText(ch, x, yy); g.fillStyle = '#ffd23a'; g.fillText(ch, x, yy); };
  const s = Q().beacon, qw = ents.find(e => e.role === 'quaywarden');
  if (qw && (s === 0 || s === 2 || (s === 1 && !hasWick()) || beaconOwed())) mk(qw.x, qw.y, s === 2 || beaconOwed() ? '?' : '!', 94);
  if (s === 1 && hasWick()) mk(LM.beacon.x + .5, LM.beacon.y + .5, '!', 70);
  for (const G of GUILDS) { if (!G.npc) continue; const n = gqNpc(GQD[G.q[0]]); if (!n || n.gone || n.far) continue; let ch = null;
    for (const id of G.q) { const q = gq(id), d = GQD[id]; if (gqSeasonOff(id)) continue; if (gqReady(id) || (q.s === 'done' && gqOwed(id))) { ch = '?'; break; } if (!ch && q.s === 'none' && sv(d.skill) >= d.min && (!d.after || gq(d.after).s === 'done') && !gqShut(id) && !workWaits(id)) ch = '!'; }
    if (ch) mk(n.x, n.y, ch, 94); }
  for (const id in gqAll()) if (GQD[id] && GQD[id].ends && GQD[id].ends.sell && gqReady(id)) { const n = gqNpc(GQD[id].ends.sell); if (n && !n.gone && !n.far) mk(n.x, n.y, '?', 94); }   // the other one who would take it
  const lead = o && (o.id || o.lead);   // lead: an errand that is no quest (the court) has the arrow too: its line said to follow one and there was none
  if (!lead || !o.at || P.ghost) return;
  /* the arrow on the edge of the view toward what is out of it: a golden head, the name and the metres. Both keep off the HUD: on a
     phone held sideways an errand to the south had its arrow under the action bar, held upright under Interact. The head comes in along
     its line until it is clear, else stands a little aside and still points the way; the words take the first clear place around it. */
  /* In view it stands over the goal and points down at it (2026-12-27). It used to go out there and leave a small "!": told to follow the arrow,
     newcomers stopped where it vanished, one at the very door of the Great Hall. A goal under a box of the HUD counts as out of view. h: how tall the goal is */
  const arrow = (wx, wy, name, h = 54, hide = 1.5) => { const d = Math.hypot(wx - P.x, wy - P.y), [tx, ty] = S(wx, wy), [px, py] = S(P.x, P.y); if (d <= hide) return;
    const a = Math.atan2(ty - py, tx - px), t = (name ? name + ' · ' : '') + Math.round(d) + ' m', R0 = arrowHud(), hit = (l, u, r, b) => l < 0 || u < 0 || r > VW || b > VH || R0.some(q => l < q.right && r > q.left && u < q.bottom && b > q.top);
    const top = ty - h / CAM.f - 58 - (o.at.say && o.at.say.until > GT ? 52 : 0) + Math.sin(GT * 4) * 3;   // over what they are saying, never across it
    if (tx > 40 && tx < VW - 40 && ty < VH - 70 && !hit(tx - 16, top - 16, tx + 16, top + 20) && !hit(tx - 10, ty - 10, tx + 10, ty)) {
      g.save(); g.translate(tx, top); g.rotate(Math.PI / 2); g.fillStyle = '#ffd23a'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -12); g.lineTo(-4, 0); g.lineTo(-10, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
      g.font = `bold 12px ${PXF}`; g.lineWidth = 3; const hw = g.measureText(t).width / 2 + 3, x = cl(tx, hw + 3, Math.max(hw + 3, VW - hw - 3)), at = [top - 16, top + 4].map((y, i) => i ? [tx + 20 + hw, y] : [x, y]).concat([[tx - 20 - hw, top + 4]]), [lx, ly] = at.find(q => !hit(q[0] - hw, q[1] - 11, q[0] + hw, q[1] + 4)) || at[0];
      g.strokeStyle = '#000'; g.strokeText(t, lx, ly); g.fillStyle = '#ffd23a'; g.fillText(t, lx, ly); ARW.last = { head: [tx, top], text: [lx - hw, ly - 11, lx + hw, ly + 4], t, over: true }; return; }
    const far = Math.min(VW, VH) * .34, spot = (t, r) => [VW / 2 + Math.cos(t) * r, VH / 2 + Math.sin(t) * r]; let c = null;
    for (const da of [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.5, -1.5]) { for (let r = far; r >= 50 && !c; r -= 8) { const q = spot(a + da, r); if (!hit(q[0] - 16, q[1] - 16, q[0] + 16, q[1] + 16)) c = q; } if (c) break; }
    const [cx, cy] = c || spot(a, far);
    g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = '#ffd23a'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -12); g.lineTo(-4, 0); g.lineTo(-10, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.font = `bold 12px ${PXF}`; g.lineWidth = 3; const hw = g.measureText(t).width / 2 + 3, mid = cl(cx, hw + 3, Math.max(hw + 3, VW - hw - 3)), at = [[mid, cy + 26], [cx + 22 + hw, cy + 4], [cx - 22 - hw, cy + 4], [mid, cy - 20], [cx + 22 + hw, cy - 14], [cx + 22 + hw, cy + 22], [cx - 22 - hw, cy - 14], [cx - 22 - hw, cy + 22], [mid, cy - 38], [mid, cy + 44]], me = playerKeepOut(), own = q => q[0] - hw < me.right + 40 && q[0] + hw > me.left - 40 && q[1] - 11 < me.bottom && q[1] + 4 > me.top - 16,   /* nor over your own name */
      ok = at.filter(q => !hit(q[0] - hw, q[1] - 11, q[0] + hw, q[1] + 4)), [lx, ly] = ok.find(q => !own(q)) || ok[0] || at[0];
    g.strokeStyle = '#000'; g.strokeText(t, lx, ly); g.fillStyle = '#ffd23a'; g.fillText(t, lx, ly); ARW.last = { head: [cx, cy], text: [lx - hw, ly - 11, lx + hw, ly + 4], t }; };
  /* underground or upstairs, with the errand out in the open: the stairs that lead there. The straight line pointed at a dungeon's wall */
  const T1 = o.way || (o.at.kind ? o.at : { x: o.at.x + .5, y: o.at.y + .5 }), up = surfaceOf(P.x, P.y, T1).stair; if (up && !surfaceOf(T1.x, T1.y).stair) { mk(up[0] + .5, up[1] + .5, '!', 54); arrow(up[0] + .5, up[1] + .5, 'the way out'); return; }
  { const via = arrowWay(o);   // a way in to find first (a gate, a corner, a moongate, a door; src/leads.js): the straight line ended at a wall
    if (via) { mk(via.x, via.y, '!', 54); arrow(via.x, via.y, via.n, 54, via.near ? .15 : 1.5); }   // in a doorway the next step is under a metre off, and it is still shown
    else if (!o.at.kind) { mk(o.at.x + .5, o.at.y + .5, '!', 54); arrow(o.at.x + .5, o.at.y + .5, (o.at.name || '').split(',')[0]); }
    else if (o.at.kind === 'npc') { if (o.lead) mk(o.at.x, o.at.y, '!', 94); arrow(o.at.x, o.at.y, o.at.name.split(',')[0], 94); }
    else if (o.at.kind === 'mon') arrow(o.at.x, o.at.y, o.at.name, 40); }
}
/* the arrow's way through a doorway (first ten minutes, 2026-12-23). Straight at its goal it led a newcomer into the wall of the room
   they stood in (from the throne to the barracks: into the Great Hall's corner) or to the back wall of the house the goal is in.
   Inside a building the goal is not in: that building's door first. Outside the building the goal is in: its door. Else null. */
function arrowVia(tx, ty) {
  const here = insideBuild(P.x, P.y), there = insideBuild(tx, ty); if (here === there) return null;
  const b = here || there, d = b && b.door; if (!d || !d.side) return null;
  const z = s => s === 'E' || s === 'W', w = DOORS.find(q => q.x === d.x && q.y === d.y && z(d.side) === (q.axis === 'z')), [x, y] = w ? doorMid(w) : [d.x + .5, d.y + .5];   // the doorway itself (QA-04): the mark stood two metres out in the yard, where Interact reached no door
  const near = Math.hypot(x - P.x, y - P.y) <= 1.5, ns = d.side === 'N' || d.side === 'S', o = !near ? 0 : Math.abs(ns ? x - P.x : y - P.y) > .3 ? (here ? -.9 : .9) : here ? 1.7 : -1.2;   // at the doorway: square before it, then a step on through it, so the next leg starts on the far side of the wall
  return { x: x + (d.side === 'E' ? o : d.side === 'W' ? -o : 0), y: y + (d.side === 'S' ? o : d.side === 'N' ? -o : 0), n: here ? 'The door' : (b.n || 'The door'), door: w, near, out: !!here };
}

/* ================= RENDERING: low-res isometric buffer, fixed camera (yaw 45°, ~2:1 pitch) ================= */
const cv = $('#c'), mctx = cv.getContext('2d', { alpha: false }); let ctx = null;   // both screen canvases are opaque: every frame covers them, and a plain copy is cheaper than a blend
let VW = 1, VH = 1, DPR = 1, ZOOM = .7, DP = 2, CVK = 1; const ZOOMS = [.5, .7, 1, 1.3];
/* phones draw at most this many back-buffer pixels (v0.43, SIM.backBuffer); ?bb=full keeps the whole-number divisor everywhere, as before */
const BB_BUDGET = /[?&#]bb=full\b/.test(location.search + location.hash) ? 0 : 600000;
const HW = 32, HH = 16, TW = 64, TH = 32;
const SX = (x, y) => (x - y) * HW, SY = (x, y) => (x + y) * HH;          // continuous world (m) -> world px
const LB = document.createElement('canvas'), lbx = LB.getContext('2d', { alpha: false }); ctx = lbx;
const lc = document.createElement('canvas'), lctx = lc.getContext('2d');
/* the light map's resolution divisor (src/living.js drawLight); ?lightq=1 draws it at full resolution as before */
const LIGHT_Q = /[?&#]lightq=1\b/.test(location.search + location.hash) ? 1 : 2;
/* ---- overhead names (v0.58, SF.NAMEPLATE in src/nameplate.js): the real drawn top of every actor ----
   While an actor is drawn, every drawImage into the back buffer is measured against the opaque box of the source pixels
   (cached per image and source rectangle), through the current transform, so the name sits over the sprite actually on
   screen: the tall Ludo orc, a rat, a downed townsman, the layered humans, the bestiary sheets and the procedural beasts alike. */
const NPL = SF.NAMEPLATE, NPM = { on: false, minY: Infinity, frame: 0, bb: new WeakMap(), sc: null, sg: null, w: new Map(), pool: [], n: 0 };
const npDraw = lbx.drawImage;
lbx.drawImage = function () { if (NPM.on) npTrack(this, arguments); return npDraw.apply(this, arguments); };
function npBox(img, sx, sy, sw, sh) {
  if (!img || !(sw > 0) || !(sh > 0)) return null; const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih) return null;   // not decoded yet: not cached
  if (img.npAs) img = img.npAs; let per = NPM.bb.get(img); if (!per) { per = new Map(); NPM.bb.set(img, per); }
  const k = sx + ',' + sy + ',' + sw + ',' + sh + '|' + iw + 'x' + ih; let b = per.get(k); if (b !== undefined) return b;
  b = null; try {
    const w = Math.max(1, Math.round(sw)), h = Math.max(1, Math.round(sh));
    if (!NPM.sc) { NPM.sc = document.createElement('canvas'); NPM.sg = NPM.sc.getContext('2d', { willReadFrequently: true }); }
    if (NPM.sc.width < w || NPM.sc.height < h) { NPM.sc.width = Math.max(NPM.sc.width, w); NPM.sc.height = Math.max(NPM.sc.height, h); }
    const g = NPM.sg; g.clearRect(0, 0, w, h); g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); const a = g.getImageData(0, 0, w, h).data;
    let t = -1, bm = -1, l = w, r = -1;
    for (let y = 0; y < h && t < 0; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 40) { t = y; break; }
    if (t >= 0) { for (let y = h - 1; y >= t && bm < 0; y--) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 40) { bm = y; break; }
      for (let y = t; y <= bm; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; }
      b = [l * sw / w, t * sh / h, (r + 1) * sw / w, (bm + 1) * sh / h]; }
  } catch (err) { b = null; }   // unreadable pixels: the actor falls back to its table height
  per.set(k, b); return b;
}
function npTrack(g, a) {
  const img = a[0]; if (!img) return; const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; let sx = 0, sy = 0, sw = iw, sh = ih, dx, dy, dw, dh;
  if (a.length >= 9) { sx = a[1]; sy = a[2]; sw = a[3]; sh = a[4]; dx = a[5]; dy = a[6]; dw = a[7]; dh = a[8]; } else if (a.length >= 5) { dx = a[1]; dy = a[2]; dw = a[3]; dh = a[4]; } else { dx = a[1]; dy = a[2]; dw = sw; dh = sh; }
  const b = npBox(img, sx, sy, sw, sh); if (!b) return; const m = g.getTransform(), kx = dw / sw, ky = dh / sh;
  const x0 = dx + b[0] * kx, x1 = dx + b[2] * kx, y0 = dy + b[1] * ky, y1 = dy + b[3] * ky;
  const t = Math.min(m.b * x0 + m.d * y0, m.b * x1 + m.d * y0, m.b * x0 + m.d * y1, m.b * x1 + m.d * y1) + m.f; if (t < NPM.minY) NPM.minY = t;
}
let CAM = { x: 0, y: 0, f: 1 };
function resize() {
  DPR = Math.min(3, window.devicePixelRatio || 1); VW = innerWidth; VH = innerHeight; const pw = Math.round(VW * DPR), ph = Math.round(VH * DPR);
  DP = SIM.backBuffer(VW, VH, DPR, ZOOM, { budget: BB_BUDGET, phone: Math.min(VW, VH) < 600 }); DP = detlDivisor(DP, pw, ph); LB.width = Math.ceil(pw / DP); LB.height = Math.ceil(ph / DP);
  CVK = detlScale(DPR, DP); cv.width = Math.round(pw * CVK); cv.height = Math.round(ph * CVK);   // CVK: a slow phone's coarser screen canvas (src/detail.js); the back buffer, and so the view, never changes
  lc.width = Math.ceil(LB.width / LIGHT_Q); lc.height = Math.ceil(LB.height / LIGHT_Q);
  document.body.classList.toggle('portrait', VH > VW);
}
/* ---- tiles ---- */
const TC = {}, TT = 32;
function mk(fn) { const c = document.createElement('canvas'); c.width = c.height = TT; const g = c.getContext('2d'); fn(g); return c; }
function dia(sq) { const c = document.createElement('canvas'); c.width = 68; c.height = 36; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.setTransform(34 / TT, 18 / TT, -34 / TT, 18 / TT, 34, 0); g.drawImage(sq, 0, 0); return c; }
function spk(g, base, cols, n) { g.fillStyle = base; g.fillRect(0, 0, TT, TT); for (let i = 0; i < n; i++) { g.fillStyle = pick(cols); g.fillRect(rnd(0, TT - 1), rnd(0, TT - 1), 1, 1); } }
function buildTiles() {
  const v = 4, D = a => a.map(c => dia(c)), V = f => D([...Array(v)].map(() => mk(f)));
  TC.g = V(g => { spk(g, '#4a8a3c', ['#56984a', '#3f7a34', '#5fa452', '#467f39'], 150); for (let i = 0; i < 5; i++) { g.fillStyle = '#6cb45c'; g.fillRect(rnd(2, 28), rnd(2, 28), 1, 2); } if (R() < .3) { g.fillStyle = pick(['#f0d860', '#e8a0c0', '#ffffff']); g.fillRect(rnd(3, 28), rnd(3, 28), 1, 1); } });
  TC.sa = V(g => spk(g, '#d8c08a', ['#e6d2a2', '#c4a874', '#d0b680'], 110));
  TC.di = V(g => spk(g, '#7c5c3c', ['#8a6a48', '#684a2e', '#74563a'], 130));
  TC.rd = V(g => { g.fillStyle = '#6a665e'; g.fillRect(0, 0, TT, TT); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = pick(['#a6a094', '#928c80', '#b4ae9e', '#9a9488']); g.fillRect(x * 4 + (y % 2) * 2, y * 4, 3, 3); } });
  TC.fl = V(g => { for (let y = 0; y < 8; y++) { g.fillStyle = pick(['#a06a3a', '#925e32', '#ac7642']); g.fillRect(0, y * 4, TT, 3); g.fillStyle = '#5a3418'; g.fillRect(0, y * 4 + 3, TT, 1); g.fillRect(rnd(2, 29), y * 4, 1, 3); } });
  TC.rk = V(g => spk(g, '#6e6862', ['#7c766e', '#5c5650', '#86807a'], 120));
  TC.sh = [0, 1, 2].map(f => V(g => { spk(g, '#4a6e58', ['#56806a', '#3e5e4a', '#5a7a5c'], 90); g.fillStyle = 'rgba(120,180,200,.35)'; for (let i = 0; i < 4; i++) g.fillRect((rnd(0, 26) + f * 5) % TT, rnd(0, 30), rnd(3, 6), 1); }));
  TC.wa = [0, 1, 2].map(f => V(g => { g.fillStyle = '#1e5a96'; g.fillRect(0, 0, TT, TT); g.fillStyle = '#2a6eb0'; for (let i = 0; i < 6; i++) g.fillRect(rnd(0, 26), (i * 5 + f * 2) % TT, rnd(3, 6), 1); g.fillStyle = '#9ccaf0'; for (let i = 0; i < 2; i++) g.fillRect((f * 9 + rnd(0, 20)) % TT, (f * 5 + i * 13 + 7) % TT, 2, 1); }));
  TC.br = D([mk(g => { g.fillStyle = '#1e5a96'; g.fillRect(0, 0, TT, TT); for (let x = 0; x < 8; x++) { g.fillStyle = pick(['#9a6a3c', '#8a5c30']); g.fillRect(x * 4, 0, 3, TT); g.fillStyle = '#4e2e14'; g.fillRect(x * 4 + 3, 0, 1, TT); } })]);
  TC.dr = D([mk(g => { g.fillStyle = '#a06a3a'; g.fillRect(0, 0, TT, TT); g.fillStyle = '#4a2810'; g.fillRect(4, 4, 24, 24); g.fillStyle = '#e8c040'; g.fillRect(20, 14, 3, 3); })]);
  TC.sb = V(g => { spk(g, '#d8c08a', ['#e6d2a2', '#c4a874'], 80); for (let i = 0; i < 7; i++) { g.fillStyle = pick(['#f4ece0', '#e8c8c0', '#d0d8e0']); const x = rnd(4, 26), y = rnd(4, 26); g.fillRect(x, y, 3, 2); g.fillStyle = '#9a8a78'; g.fillRect(x, y + 2, 3, 1); } });
  TC.sc = V(g => { spk(g, '#6a5e52', ['#7a6e60'], 60); for (let i = 0; i < 30; i++) { g.fillStyle = pick(['#e8e4dc', '#cfc8bc', '#2e2a28']); g.fillRect(rnd(4, 27), rnd(4, 27), 2, 1); } });
  TC.cf = V(g => { spk(g, '#3a3632', ['#46423c', '#2e2a26', '#4e4840'], 140); for (let i = 0; i < 3; i++) { g.fillStyle = '#5a554e'; g.fillRect(rnd(2, 26), rnd(2, 26), 4, 3); } });
  TC.sd = D([mk(g => { g.fillStyle = '#1a1612'; g.fillRect(0, 0, TT, TT); for (let i = 0; i < 6; i++) { g.fillStyle = shade('#7a6e60', -i * 14); g.fillRect(2 + i * 2, 2 + i * 4, TT - 4 - i * 4, 3); } })]);
  TC.su = D([mk(g => { g.fillStyle = '#4a443c'; g.fillRect(0, 0, TT, TT); for (let i = 0; i < 6; i++) { g.fillStyle = shade('#9a8e7e', -(5 - i) * 10); g.fillRect(2, 2 + i * 5, TT - 4, 3); } g.fillStyle = '#ffd678'; g.fillRect(14, 14, 4, 4); })]);
  TC.hb = V(g => { spk(g, '#4a6e48', ['#56805a', '#3e5e40'], 80); for (let i = 0; i < 6; i++) { const x = rnd(6, 24), y = rnd(6, 24); g.fillStyle = '#8a4a2a'; g.fillRect(x, y, 2, 3); g.fillStyle = '#7ac050'; g.fillRect(x - 1, y - 2, 4, 2); } });
}
function ground(t, x, y, wf) {
  const h = hash(x, y) & 3;
  switch (t) { case T.WA: return TC.wa[wf][h]; case T.SH: case T.RB: case T.MR: return TC.sh[wf][h]; case T.SA: return TC.sa[h]; case T.SB: return TC.sb[h]; case T.SC: return TC.sc[h]; case T.HB: return TC.hb[h];
    case T.DI: case T.BL: return TC.di[h]; case T.CF: return TC.cf[h]; case T.SD: return TC.sd[0]; case T.SU: return TC.su[0]; case T.CH: return levelAt(x, y) ? TC.cf[h] : TC.di[h]; case T.RD: case T.AK: case T.LP: return TC.rd[h]; case T.FL: case T.FG: case T.AN: case T.WL: case T.CW: case T.BN: case T.ST: return TC.fl[h]; case T.RK: case T.CL: return TC.rk[h]; case T.SBR: return TC.rd[h]; case T.CP: return TC.di[h]; case T.BR: return TC.br[0]; case T.DR: return TC.dr[0]; case T.FP: return TC.di[h]; default: return TC.g[h]; }
}
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill(); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function block(g, x, y, h, top, lf, rf) { const tx = SX(x, y), ty = SY(x, y); const Tt = [tx, ty], Rr = [tx + HW, ty + HH], B = [tx, ty + TH], L = [tx - HW, ty + HH];
  g.fillStyle = lf; poly(g, [L, B, [B[0], B[1] - h], [L[0], L[1] - h]]); g.fillStyle = rf; poly(g, [B, Rr, [Rr[0], Rr[1] - h], [B[0], B[1] - h]]);
  g.fillStyle = top; poly(g, [[Tt[0], Tt[1] - h], [Rr[0], Rr[1] - h], [B[0], B[1] - h], [L[0], L[1] - h]]); return { T: Tt, Rr, B, L }; }
function inFront(x, y) { if (!P) return false; const d = (x + y + 1) - (P.x + P.y), s = Math.abs((x - y) - (P.x - P.y)); return d > 0 && d <= 5 && s <= d + 1.5; }
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16); const r = cl((n >> 16) + amt, 0, 255), gg = cl((n >> 8 & 255) + amt, 0, 255), b = cl((n & 255) + amt, 0, 255); return `rgb(${r},${gg},${b})`; }
function drawTall(t, x, y) {
  const g = ctx, h = hash(x, y), cx = SX(x + .5, y + .5), cy = SY(x + .5, y + .5); g.save();
  if ((t === T.WL || t === T.CW || t === T.TR || t === T.RK || t === T.MR || t === T.CL) && inFront(x, y)) g.globalAlpha = .4;
  if (t === T.TR) {   // pine
    const s = .85 + (h % 5) * .06, st = nodeStock(x, y).n <= 0; g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(cx + 6, cy + 2, 20 * s, 8 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#4e331b'; g.fillRect(cx - 3, cy - (st ? 10 : 22), 6, st ? 11 : 23);
    if (st) { g.fillStyle = '#c8a070'; g.beginPath(); g.ellipse(cx, cy - 10, 3, 1.5, 0, 0, 7); g.fill(); g.restore(); return; }
    const cols = h % 3 === 0 ? ['#1c4a2a', '#286036', '#3a7a46'] : ['#1f5230', '#2c6a3a', '#43884e'];
    for (let i = 0; i < 4; i++) { const w = (26 - i * 5) * s, yy = cy - 18 * s - i * 13 * s; g.fillStyle = cols[0]; poly(g, [[cx - w, yy], [cx + w, yy], [cx, yy - 22 * s]]); g.fillStyle = cols[1]; poly(g, [[cx - w * .8, yy - 2], [cx + w * .1, yy - 2], [cx, yy - 20 * s]]); g.fillStyle = cols[2]; g.fillRect(cx - w * .5, yy - 6 * s, 3, 2); }
  } else if (t === T.MR) { g.strokeStyle = '#3a3028'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 1, cy - 34); g.moveTo(cx, cy - 20); g.lineTo(cx - 10, cy - 30); g.moveTo(cx + 1, cy - 28); g.lineTo(cx + 10, cy - 40); g.stroke(); }
  else if (t === T.CW) abWallTile(g, x, y);
  else if (t === T.WL && ENV_SPR.rm_wall_a) envDraw(g, h % 2 ? 'rm_wall_a' : 'rm_wall_b', x + .5, y + .5);
  else if (t === T.WL) { const Hh = 38, p = block(g, x, y, Hh, '#b4ac9c', '#8a8274', '#6a625a'); g.strokeStyle = 'rgba(40,30,24,.5)'; g.lineWidth = 1.5; for (let i = 1; i < 4; i++) { const o = Hh * i / 4; g.beginPath(); g.moveTo(p.L[0], p.L[1] - o); g.lineTo(p.B[0], p.B[1] - o); g.lineTo(p.Rr[0], p.Rr[1] - o); g.stroke(); } }
  else if (t === T.FN) { const p = block(g, x, y, 10, '#9a7448', '#7a5634', '#5e4028'); g.fillStyle = '#6a4a2a'; g.fillRect(cx - 2, cy - 22, 4, 18); }
  else if (t === T.RK) { const Hh = 16 + (h % 5) * 7, p = block(g, x, y, Hh, ['#7e766c', '#746c64', '#888076'][h % 3], '#5e5850', '#48423c'); const ax = p.T[0] + ((h >> 3) % 24 - 12), ay = p.T[1] + HH - Hh - 10 - ((h >> 6) % 12); g.fillStyle = '#8e867c'; poly(g, [[p.L[0], p.L[1] - Hh], [ax, ay], [p.B[0], p.B[1] - Hh]]); g.fillStyle = '#66605a'; poly(g, [[ax, ay], [p.Rr[0], p.Rr[1] - Hh], [p.B[0], p.B[1] - Hh]]);
    if (nodeTier(x, y) >= 0 && nodeStock(x, y).n > 0 && h % 3 === 0) { g.fillStyle = ['#c87850', '#d0a050', '#a0c0e0', '#e0d070'][nodeTier(x, y)]; g.fillRect(ax - 4, ay + 8, 3, 2); g.fillRect(ax + 3, ay + 12, 2, 2); } }
  else if (t === T.RB) { if (nodeStock(x, y).n > 0) for (let i = 0; i < 9; i++) { const ox = ((h >> i) % 26) - 13, oy = ((h >> (i + 3)) % 10) - 5, ht = 14 + (h >> (i * 2)) % 10; g.strokeStyle = i % 2 ? '#8aa040' : '#6a8a30'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + ox, cy + oy); g.lineTo(cx + ox + 2, cy + oy - ht); g.stroke(); g.fillStyle = '#6a4a28'; g.fillRect(cx + ox + 1, cy + oy - ht - 4, 3, 5); } }
  else if (t === T.FG) { const p = block(g, x, y, 24, '#3a1e16', '#8a4030', '#62301e'); const fl = Math.sin(GT * 11 + x) * .5 + .5, mx = (p.L[0] + p.B[0]) / 2, my = (p.L[1] + p.B[1]) / 2 - 12; g.fillStyle = '#1a0d08'; poly(g, [[mx - 10, my - 2], [mx + 8, my + 7], [mx + 8, my + 16], [mx - 10, my + 7]]); g.fillStyle = `rgb(255,${120 + fl * 90 | 0},40)`; poly(g, [[mx - 7, my + 3], [mx + 5, my + 9], [mx + 5, my + 14], [mx - 7, my + 8]]); }
  else if (t === T.AN) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx, cy, 16, 6, 0, 0, 7); g.fill(); g.fillStyle = '#3a3d42'; g.fillRect(cx - 6, cy - 16, 12, 16); g.fillStyle = '#585c62'; poly(g, [[cx - 18, cy - 22], [cx + 16, cy - 22], [cx + 12, cy - 15], [cx - 12, cy - 15]]); g.fillStyle = '#80858c'; g.fillRect(cx - 16, cy - 22, 30, 2); }
  else if (t === T.BN) { const p = block(g, x, y, 14, '#b07c44', '#8a5c30', '#6a4422'); g.fillStyle = '#d8d0c0'; g.fillRect(p.T[0] - 8, p.T[1] + 8 - 14, 10, 3); g.fillStyle = '#5a5a60'; g.fillRect(p.T[0] + 4, p.T[1] + 12 - 14, 6, 2); }
  else if (t === T.ST) { const p = block(g, x, y, 12, '#8a6a4a', '#6a4e34', '#523a26'); g.fillStyle = '#7ab0c0'; g.beginPath(); g.arc(cx - 4, cy - 22, 6, 0, 7); g.fill(); g.fillStyle = '#c8e8f0'; g.fillRect(cx - 6, cy - 26, 2, 2); g.strokeStyle = '#a07040'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + 2, cy - 24); g.lineTo(cx + 12, cy - 30); g.stroke(); }
  else if (t === T.FP && VFX.pxHas('campfire') && ENV_SPR.cp_fire) envDraw(g, 'cp_fire', x + .5, y + .5);   // the painted fire pit with a moving flame (VFX.FIRES)
  else if (t === T.FP) { g.fillStyle = '#3a3028'; g.beginPath(); g.ellipse(cx, cy, 14, 6, 0, 0, 7); g.fill(); g.fillStyle = '#7a7068'; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.fillRect(cx + Math.cos(a) * 12 - 2, cy + Math.sin(a) * 5 - 2, 4, 3); } const f = Math.sin(GT * 12 + x); g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(cx - 8, cy); g.quadraticCurveTo(cx, cy - 22 - f * 4, cx + 8, cy); g.fill(); g.fillStyle = '#ffd34a'; g.beginPath(); g.moveTo(cx - 4, cy); g.quadraticCurveTo(cx, cy - 11 + f * 2, cx + 4, cy); g.fill(); }
  else if (t === 30) { // Shore Beacon: stone tower with an iron fire basket
    if (ENV_SPR.rm_beacon) envDraw(g, 'rm_beacon', x + .5, y + .5); else {
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy, 16, 7, 0, 0, 7); g.fill(); block(g, x, y, 10, '#8a8478', '#6e685e', '#58524a');
    g.fillStyle = '#8e8878'; poly(g, [[cx - 9, cy - 8], [cx + 9, cy - 8], [cx + 6, cy - 54], [cx - 6, cy - 54]]); g.fillStyle = '#6e685e'; poly(g, [[cx + 1, cy - 8], [cx + 9, cy - 8], [cx + 6, cy - 54], [cx + 1, cy - 54]]);
    g.fillStyle = '#2a2420'; g.fillRect(cx - 9, cy - 62, 18, 8); g.fillStyle = '#4a4038'; g.fillRect(cx - 10, cy - 64, 20, 3);
    }
    if (P && P.quest && P.quest.beacon >= 2) { const fl = Math.sin(GT * 12) * 2; g.fillStyle = '#ff7a20'; poly(g, [[cx - 8, cy - 63], [cx + 8, cy - 63], [cx + 2, cy - 82 + fl], [cx - 3, cy - 76]]); g.fillStyle = '#ffe070'; poly(g, [[cx - 4, cy - 63], [cx + 4, cy - 63], [cx, cy - 74 - fl]]); g.fillStyle = 'rgba(255,180,60,.18)'; g.beginPath(); g.arc(cx, cy - 70, 26, 0, 7); g.fill(); }
  }
  else if (t === 31) { // boundary stone
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy, 7, 3, 0, 0, 7); g.fill(); g.fillStyle = '#a8a090'; poly(g, [[cx - 5, cy], [cx + 5, cy], [cx + 4, cy - 16], [cx, cy - 19], [cx - 4, cy - 16]]); g.fillStyle = '#86806e'; poly(g, [[cx + 1, cy], [cx + 5, cy], [cx + 4, cy - 16], [cx + 1, cy - 18]]); g.fillStyle = '#d0503a'; g.fillRect(cx - 2, cy - 12, 3, 5);
  }
  else if (t === T.AK) { // shrine: lantern obelisk (original design)
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy, 16, 7, 0, 0, 7); g.fill(); const p = block(g, x, y, 8, '#9a9488', '#7a746a', '#5e5850');
    g.fillStyle = '#c8c0b0'; poly(g, [[cx - 7, cy - 6], [cx + 7, cy - 6], [cx + 4, cy - 46], [cx - 4, cy - 46]]); g.fillStyle = '#a49c8e'; poly(g, [[cx + 1, cy - 6], [cx + 7, cy - 6], [cx + 4, cy - 46], [cx + 1, cy - 46]]);
    const gl = .6 + .4 * Math.sin(GT * 3); g.fillStyle = `rgba(255,214,120,${gl})`; g.fillRect(cx - 5, cy - 58, 10, 10); g.fillStyle = '#5a5040'; g.fillRect(cx - 7, cy - 60, 14, 2); g.fillRect(cx - 7, cy - 48, 14, 2); }
  else if (t === T.LP) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy, 9, 4, 0, 0, 7); g.fill(); g.fillStyle = '#2a2522'; g.fillRect(cx - 2, cy - 44, 4, 44); g.fillStyle = '#ffd27a'; g.fillRect(cx - 6, cy - 56, 12, 12); g.strokeStyle = '#2a2522'; g.lineWidth = 2; g.strokeRect(cx - 6, cy - 56, 12, 12); }
  else if (t === T.CH) { const c = CHESTS.get(y * W + x); const p = block(g, x, y, 14, c && c.open ? '#3a2a18' : '#8a5a2a', '#6a4220', '#4e3016'); g.fillStyle = '#c8a040'; g.fillRect(cx - 2, cy - 12, 4, 5); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(p.L[0] + 4, p.L[1] - 9, 22, 2); }
  else if (t === T.CL || t === T.GV || t === T.CP) drawAnnTile(g, t, x, y, h, cx, cy);
  else if (t === T.BL) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy, 22, 9, 0, 0, 7); g.fill(); g.fillStyle = '#5a6a5a'; g.beginPath(); g.moveTo(cx - 20, cy - 4); g.quadraticCurveTo(cx - 18, cy - 40, cx, cy - 44); g.quadraticCurveTo(cx + 18, cy - 40, cx + 20, cy - 4); g.closePath(); g.fill(); g.fillStyle = '#7a8a6a'; g.fillRect(cx - 12, cy - 36, 6, 20); g.fillStyle = '#2a3a2a'; g.fillRect(cx - 4, cy - 10, 8, 8); }
  g.restore();
}
const TALL = new Uint8Array(64); for (const t of [30, 31, T.CL, T.GV, T.CP, T.HB, T.CH, T.TR, T.WL, 36, T.RK, T.FG, T.AN, T.AK, T.LP, T.BN, T.ST, T.FP, T.RB, T.FN, T.BL, T.MR]) TALL[t] = 1;

/* ---- facing: screen-direction sectors (the rows of every figure sheet) ---- */
const SECT_ANG = [90, 135, 180, 225, 270, 315, 0, 45];   // atlas order S, SW, W, NW, N, NE, E, SE (screen angles, y down)
function angDiff(a, b) { let d = ((a - b) % 360 + 540) % 360 - 180; return Math.abs(d); }
/* quantise projected movement into 8 sectors with 5° hysteresis; keep last facing below a speed threshold */
function updateFacing(e, vx, vy) {
  const sp = Math.hypot(vx, vy); if (sp < .35) return;
  const sx = vx - vy, sy = (vx + vy) * .5; let ang = Math.atan2(sy, sx) * 180 / Math.PI; if (ang < 0) ang += 360;
  if (e.sect !== undefined && angDiff(ang, SECT_ANG[e.sect]) <= 22.5 + 5) return;
  e.sect = ((Math.round((ang - 90) / 45) % 8) + 8) % 8;
}
function faceToward(e, tx, ty) { const vx = tx - e.x, vy = ty - e.y; const s = e.sect; e.sect = undefined; updateFacing(e, vx, vy); if (e.sect === undefined) e.sect = s || 0; }
function weaponFam() { return wDef().fam; }
/* the combat stance clip: a dedicated stance clip when the art has one, else the family's ready pose, else bare-handed, else idle */
const stanceClip = fam => [fam + '_Stance', fam + '_Ready', 'Unarmed_Ready'].find(k => ANIM_CLIPS[k]) || 'Idle';
function playerClip() {
  const fam = weaponFam(), held = P.war;                                                  // the combat stance is war mode (weapon raised); peace holds it low
  if (P.once) { const c = ANIM_CLIPS[P.once.clip]; if (c) { const mk = c.mk || 0; let f = GT < P.once.tc ? Math.floor(mk * (GT - P.once.t0) / Math.max(.01, P.once.tc - P.once.t0)) : mk + Math.floor((GT - P.once.tc) * 15); if (f < c.n) return [P.once.clip, Math.max(0, f)]; } P.once = null; }
  if (P.prep && GT >= P.prep.t0) return ['CastPrepare', Math.min(5, Math.floor(6 * (GT - P.prep.t0) / Math.max(.05, P.prep.t1 - P.prep.t0)))];
  const mv = P.speed > .3;
  if (P.held && !held) return ['CastHold', Math.floor(GT * 8) % 4];
  if (mv) { const k = held && fam !== 'Unarmed' ? fam + '_Walk' : 'Walk'; return [k, Math.floor(GT * 12 * Math.min(1.4, Math.max(.7, P.speed / 5))) % 8]; }
  if (held) return [stanceClip(fam), Math.floor(GT * 4) % ((ANIM_CLIPS[stanceClip(fam)] || { n: 1 }).n || 1)];
  return ['Idle', 0];
}
/* ---- the 3D player (tools/art-pipeline/build_hero3d.py → src/hero3d-art.js; sheets beside the build under HERO3D.base). Same
   128 px / feet (64,106) contract as the Scout sheets. The outfit sheet comes from the worn chest piece (plate, chain/ringmail,
   leather/studded; else a tunic-slot garment → work clothes; else common clothes) and the body chosen at creation; the held weapon
   is a second sheet drawn over it (rendered with the body as holdout, so arm and hand still cover it). Missing sheets fall back to
   the Scout sheets below. ?hero3d=0 turns it off. */
// Off with ?hero3d=0, and when the page is opened from disk (file://): there every loaded sheet counts as cross-origin and
// would taint the game canvas, so getImageData (nameplates, picking) would throw. Served builds (Pages, http.server) use it.
/* when each species and each figure sheet was last needed, by the clock of artNear (below) */
const BSU = {}, BSMEM = { max: (() => { try { return matchMedia('(pointer:coarse)').matches ? 64e6 : 192e6; } catch (_) { return 96e6; } })(), idle: 30000, next: 0, gone: 0 }; let bsNow = 0;
const H3 = { img: {}, use: {}, rec: null, mine: null, face: {}, miss: 0, off: (() => { try { return location.protocol === 'file:' || new URLSearchParams(location.search).get('hero3d') === '0'; } catch (_) { return false; } })() };
function h3Outfit() {
  const q = P.equip || {}, ch = (q.chest && q.chest.id) || '';
  if (/^plate/.test(ch)) return 'plate'; if (/^(chain|ringmail)/.test(ch)) return 'chain'; if (/^(leather|studded|bone|dragon)/.test(ch)) return 'leather';
  return q.tunic ? 'work' : 'common';
}
/* per-piece armour (UO paperdoll stacking): every dressed set is also rendered one slot at a time (piece_<set>_<slot> sheets,
   tools/art-pipeline/build_hero3d.py "pieces"), so a plate chest over leather leggings shows exactly that. Each slot takes the set
   of the armour worn there; an empty armour slot shows the clothes under it (the chest's own set when the chest is cloth, else
   common clothes), feet follow armoured leggings, and the head always comes from HERO3D.pieces.head_from so the face never
   changes. Bone and dragon armour have piece sets of their own (bone plates lashed over leather; dragon is the same geometry in
   red scale until it gets its own art); with sheets that lack them they fall back to leather. The gorget has no piece (the neck
   belongs to the chest). */
const h3Set = it => {
  const id = (it && it.id) || '', own = s => HERO3D.pieces && HERO3D.pieces.sets.indexOf(s) >= 0 ? s : 'leather';
  return /^plate/.test(id) ? 'plate' : /^(chain|ringmail)/.test(id) ? 'chain' : /^bone/.test(id) ? own('bone') : /^dragon/.test(id) ? own('dragon') : /^(leather|studded)/.test(id) ? 'leather' : null;
};
function h3Pieces() {
  const q = P.equip || {}, PC = HERO3D.pieces; if (!PC) return null; const ch = h3Outfit(), cloth = ch === 'common' || ch === 'work' ? ch : 'common', chest = h3Set(q.chest) || ch;
  const legs = h3Set(q.legs), has = x => PC.sets.indexOf(x) >= 0, shod = q.feet && /^(boots|shoes)$/.test(q.feet.id) && has(q.feet.id) ? q.feet.id : null, gloved = q.hands && q.hands.id === 'cloth_gloves' && has('cloth') ? 'cloth' : null;   // worn boots, shoes and cloth gloves draw their own pieces (shoes and boots over any leggings; no gauntlet piece wins over cloth gloves)
  const S = { legs: legs || cloth, feet: shod || legs || cloth, chest, arms: h3Set(q.arms) || cloth, hands: h3Set(q.hands) || gloved || cloth };
  S[PC.head_slot] = PC.head_from; return PC.order.map(sl => 'piece_' + S[sl] + '_' + sl);
}
/* worn clothes the piece sheets do not cover (v0.116): the robe, the tabard and the cloak have whole-outfit sheets (the v1.1 outfits, as the
   wardrobe uses for NPCs), so the player draws them too. A robe (nothing armoured on the chest) is the robe outfit in the robe's cloth colour;
   a tabard over mail is the tabard outfit; a cloak over leather or cloth is the hooded-cloak outfit. They only replace the stacked pieces when
   no worn armour piece belongs to another set (a plate gauntlet under a robe sleeve keeps the pieces), so mixed gear never changes silently. */
function h3Whole() {
  const q = P.equip || {}, have = HERO3D.have[h3Body()] || {}, ch = h3Outfit(), sets = ['legs', 'arms', 'hands'].map(s => h3Set(q[s])).filter(Boolean);
  const same = o => sets.every(s => s === o), hex = it => { const d = it && typeof it.dye === 'string' && /^#[0-9a-f]{6}$/i.test(it.dye) ? it.dye : null; return d || (SF.GEAR && SF.GEAR.clothHex ? SF.GEAR.clothHex(P.look) : null); };
  if (q.robe && !q.chest && have.outfit_robe && sets.length === 0) return { job: 'outfit_robe', mode: 'robe', shirt: hex(q.robe) };
  if (q.tunic && q.tunic.id === 'tabard' && have.outfit_tabard && (ch === 'chain' ? same('chain') : (ch === 'work' || ch === 'common') && sets.length === 0)) return { job: 'outfit_tabard', mode: 'light', shirt: hex(q.tunic) };   // QA 2026-12-18: a tabard over plain clothes drew the work apron (its icon and the doll are a tabard)
  if (q.cloak && capeArt(q.cloak.id) !== 'cape' && !q.robe && (ch === 'leather' || ch === 'common') && have.outfit_cloak && (ch === 'leather' ? same('leather') : sets.length === 0)) { const dy = q.cloak && typeof q.cloak.dye === 'string' && /^#[0-9a-f]{6}$/i.test(q.cloak.dye) ? q.cloak.dye : P.look && !P.look.cloakHex && SF.GEAR ? SF.GEAR.cloakHex(P.look) : null; return { job: 'outfit_cloak', mode: dy ? 'cloak' : null, shirt: dy }; }   // a dyed cloak takes its dye; a player's undyed one the cloak colour picked in the creator (GEAR.cloakHex, sea teal by default), as the paper doll and icon say. Only the cape is tinted (n3Tint 'cloak'): the clothes under it keep theirs
  return null;
}
/* the colours the worn cloth takes (v0.117): the creator's clothing colour for the shirt, a dyed pair of trousers for the legs; null when nothing tints */
function h3ClothTint() {
  const q = P.equip || {}, ok = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : null;
  const s = ok(q.shirt && q.shirt.dye) || (SF.GEAR && SF.GEAR.clothHex ? ok(SF.GEAR.clothHex(P.look)) : null), t = ok(q.trousers && q.trousers.dye);
  return s || t ? { s, t } : null;
}
function h3Body() { const b = P.look && P.look.body === 'female' ? 'female' : 'male'; return HERO3D.have[b] ? b : 'male'; }
function h3Weapon() {
  const w = P.equip && P.equip.weapon; if (!w) return null; const m = h3WeaponLook(w.id); return m ? 'weapon_' + m[0] : null;
}
/* v0.91: which 3D weapon sheet an item is drawn with. Its own model first; a Weapon System V1.1 weapon without a model of its own
   borrows the model of its stand-in (SF.WEAPON_ICON_STANDIN: the War Mace draws the war mace model, a Katana the longsword, a
   Pike the spear...), which always shares its attack family, so the swing clip exists. Anything still unlisted takes its family's
   weapon, never a tool: before v0.91 it took the first model of its family in the table, so every mace drew the pickaxe. */
const H3_FAMILY_LOOK = { Sword: 'sword', Glaive: 'glaive', Dagger: 'dagger', Hammer: 'hammer', Shortbow: 'shortbow', Crossbow: 'crossbow' };
function h3WeaponLook(id) {
  const W = HERO3D.weapons, own = W[id]; if (own) return own; const s = W[SF.WEAPON_ICON_STANDIN[id]], fam = SF.WEAPONS[id] && SF.WEAPONS[id].fam;
  if (s && (!fam || s[1] === fam)) return s; return W[H3_FAMILY_LOOK[fam]] || null;
}
/* the frame box of a clip: size and feet anchor. Falls, knockback, the saddle and the polearm lunge do not fit the 128 px cell,
   so those sheets are rendered with a bigger frame or a lower anchor (tools/art-pipeline/configs/hero3d_v1.json clips.X.box) */
function h3Box(clip) { const b = (HERO3D.clips[clip] || {}).box, c = HERO3D.cell, a = HERO3D.anchor; return b ? { w: b[0], h: b[1], x: b[2], y: b[3] } : { w: c[0], h: c[1], x: a[0], y: a[1] }; }
/* the Hit clip's root motion: the Blender flinch carries the whole figure up to 28 px away from its feet, but the shadow and the
   ground stay put (a hit body jumped off its shadow). H3_HIT[body][direction][frame] = [dx, dy] that brings the feet of the
   base outfit back onto frame 0's; every layer (body, armour, weapon, cape, hair) is drawn at the same point, so it shifts as one.
   Measured from the sheets (lowest 8 rows of the common outfit), so a re-render needs the table again. */
const H3_HIT = {"male":[[[0,0],[1,16],[-2,27],[1,28]],[[0,0],[-33,13],[-35,19],[-38,20]],[[0,0],[-44,-2],[-47,3],[-55,1]],[[0,0],[-25,-16],[-36,-13],[-35,-19]],[[0,0],[0,-19],[-11,-28],[-2,-27]],[[0,0],[23,-13],[32,-21],[37,-20]],[[0,0],[31,-3],[56,-2],[55,0]],[[0,0],[25,10],[40,19],[39,20]]],"female":[[[0,0],[1,16],[-1,26],[2,27]],[[0,0],[-31,13],[-34,18],[-30,20]],[[0,0],[-42,-2],[-46,3],[-53,1]],[[0,0],[-25,-15],[-36,-12],[-35,-18]],[[0,0],[-1,-20],[-11,-27],[-2,-27]],[[0,0],[23,-12],[31,-21],[36,-19]],[[0,0],[30,-2],[54,-2],[53,0]],[[0,0],[23,9],[38,17],[38,18]]]};
function h3HitShift(body, clip, dir, fr) { if (clip !== 'Hit') return null; const t = (H3_HIT[body] || H3_HIT.male)[dir || 0]; return t && t[Math.min(fr | 0, t.length - 1)] || null; }
/* packed page: your own figure standing, walking and running, asked for before the cover lifts (true once all three are in), and the stance and blow clips when the world is quiet */
const artOwn = clip => { FIG.late = 0; h3Ahead(P, clip, true); if (FIG.late) return false; const c = document.createElement('canvas'); c.width = c.height = 8; H3.miss = 0; drawFigure3D(c.getContext('2d'), P, clip, 0, P.sect || 0, 0, 0); return !H3.miss; };
function artMine() {
  if (!artMine.on) { artMine.on = true; SF_ART.whenQuiet(() => { const w = P && P.equip && P.equip.weapon, fam = w && SF.WEAPONS[w.id] && SF.WEAPONS[w.id].fam; for (const c of ['WarIdle', 'WarWalk', 'WarRun', 'Hit', HERO3D.families[fam]]) if (c && HERO3D.clips[c]) h3Ahead(P, c, true); }); }
  return H3.off || typeof HERO3D === 'undefined' || ['Idle', 'Walk', 'Run'].map(artOwn).every(Boolean);
}
function h3Sheet(body, job, clip) {
  const H = HERO3D.have[body]; if (!H || !H[job] || H[job].indexOf(clip) < 0) return null; const k = body + '/' + job + '/' + clip; H3.use[k] = bsNow; if (H3.rec) H3.rec.add(job);
  const s = H3.img[k] || (H3.img[k] = new FigSheet(body, job, clip)); if (!s.ready) { H3.miss++; return null; } return s;   // cut to its paint when first drawn from (src/figcuts.js)
}
/* a drawn figure turned into a ghost: pale blue and half see-through (your own, and other people's in src/npc3d.js) */
function h3Shade(a) {
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const l = (a[i] + a[i + 1] + a[i + 2]) / 3; a[i] = l * .7 + 60; a[i + 1] = l * .8 + 80; a[i + 2] = l + 110; a[i + 3] = 150; }
}
/* gait (v0.118, animation overhaul): the walk and run cycles advance with the ground an actor covers, not with the clock, so the
   feet stay planted at any speed (slowed, encumbered, sprinting, a hasted NPC). HERO3D.clips[c].stride is the tiles one full
   cycle covers (two steps), measured on the rendered clip; GAIT_STRIDE is the fallback for sheets that predate it. The phase
   lives on the actor (e._gait), starts at a per-actor offset so a crowd never steps in unison, and a jump of more than two tiles
   (teleport, stairs, recall) does not spin it. v is the smoothed ground speed in tiles per second, measured the same way. */
const GAIT_STRIDE = { Walk: 2.0, WarWalk: 1.8, Run: 2.6, WarRun: 2.2 };
function gaitSeed(e) { const id = e && (e.id ?? e.actorId); if (typeof id === 'number' && isFinite(id)) return ((id * .37) % 1 + 1) % 1; let h = 0; for (const ch of String(id ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; }
function gaitOf(e) {
  let g = e._gait; if (!g) g = e._gait = { x: e.x, y: e.y, t: GT, ph: gaitSeed(e), v: 0 };
  const d = Math.hypot(e.x - g.x, e.y - g.y), dt = GT - g.t; if (dt <= 0 && d === 0) return g;
  g.x = e.x; g.y = e.y; g.t = GT; if (d > 2) return g;
  g.d = d; if (dt > 0) g.v += (d / dt - g.v) * Math.min(1, dt * 6);
  return g;
}
function gaitFrame(e, clip) {
  const C = HERO3D.clips[clip] || { n: 1 }, g = gaitOf(e), st = C.stride || GAIT_STRIDE[clip] || 1.6;
  if (g.d) { g.ph = (g.ph + g.d / st) % 1; g.d = 0; }
  return Math.floor(g.ph * C.n) % C.n;
}
const gaitRun = e => e === P ? !!P.sprinting : gaitOf(e).v > (SF.WALK + SF.SPRINT) * .5 * MOVE_SCALE;   // NPCs: faster than halfway to a sprint
/* the Scout clip the simulation picked → the 3D clip and frame (visual only; timing stays the simulation's) */
function h3Clip(k, f) {
  const n = c => (HERO3D.clips[c] || { n: 1 }).n, has = c => !!HERO3D.clips[c], scaled = (c, src) => Math.min(n(c) - 1, Math.floor(f * n(c) / Math.max(1, src)));
  if (k === 'Walk') { const c = gaitRun(P) ? 'Run' : 'Walk'; return [c, gaitFrame(P, c)]; }
  if (/_Walk$/.test(k)) { const c = gaitRun(P) && has('WarRun') ? 'WarRun' : 'WarWalk'; return [c, gaitFrame(P, c)]; }
  if (/_Ready$/.test(k)) return ['WarIdle', h3Loop('WarIdle', P)];
  if (/_Attack$/.test(k)) { const c = ANIM_CLIPS[k], a = HERO3D.families[k.replace(/_Attack$/, '')] || 'Bash1h'; return [a, scaled(a, c ? c.n : 8)]; }
  if (/^Cast/.test(k)) { const o = { CastPrepare: [0, 6, 3], CastHold: [3, 4, 2], CastRelease: [5, 8, 3] }[k] || [0, 8, 8]; return ['Cast1h', Math.min(n('Cast1h') - 1, o[0] + Math.floor(f * o[2] / o[1]))]; }
  const ht = GT - (P.lastHit ?? -99); if (ht >= 0 && ht < .3 && has('Hit')) return ['Hit', Math.min(n('Hit') - 1, Math.floor(ht / .3 * n('Hit')))];   // a flinch when struck standing still
  return ['Idle', h3Loop('Idle', P)];
}
/* a looping clip by the clock at its own frame rate, offset per actor (idles breathe out of step) */
function h3Loop(c, e) { const C = HERO3D.clips[c] || { n: 1, fps: 4 }; return Math.floor(GT * (C.fps || 4) + gaitSeed(e) * C.n) % C.n; }
/* work at a node or the anvil (tools/art-pipeline/build_work_moves.py): the clip, and the tool that takes the weapon's place while
   the shield is put away. The blow lands as src/worldfx.js throws the chips: gathering strikes fall every .35 of the task (frame 6 of
   the loop), hammer blows at the anvil on the beats it records in the task (frame 5 of today's swing, where that swing hits) */
const H3_WORKC = ['Mine', 'Chop', 'Fish'];   // fetched when somebody works, never beforehand, and let go like any other sheet afterwards (docs/qa/PHONE_MEMORY_PASS.md)
const H3_WORK = { mine: ['Mine', 'weapon_pickaxe', 5], chop: ['Chop', 'weapon_hatchet', 5], fish: ['Fish', 'weapon_rod', 0], anvil: ['Bash1h', 'weapon_war_hammer', 4] };
function h3WorkAt(kind, t0, t1, beat, next) {
  const w = H3_WORK[kind]; if (!w || GT < t0 || GT > t1) return null;
  const [clip, tool, hit] = w; if (kind === 'fish') return [clip, Math.min(7, Math.floor((GT - t0) * 6)), tool];   // one cast, then the line is held
  let ph;
  if (kind === 'anvil') {
    if (beat !== undefined && beat >= t0 && next > beat) ph = (GT - beat) / (next - beat);
    else { const m = ((GT - t0 - .3) % 1.155 + 1.155) % 1.155; ph = m < .605 ? m / .605 : (m - .605) / .55; }   // worldfx's beats: from .3 s in, .605 s and .55 s in turn
  } else ph = (GT - t0) / Math.max(.1, (t1 - t0) * .35);
  return [clip, (Math.floor(Math.max(0, ph) * 8) + hit) % 8, tool];
}
function h3TaskKind(t) {
  if (!t) return null;
  if (t.kind === 'gather' && t.node) return { mining: 'mine', lumberjacking: 'chop', fishing: 'fish' }[t.node.skill] || null;
  if (t.kind === 'craft' || t.kind === 'repair') { const r = SF.RECIPE && SF.RECIPE[t.r]; return r && r.station === 'anvil' ? 'anvil' : null; }
  return null;
}
/* every layer of the figure has its sheet of a work clip: until then (and for a look without one) the figure stands as before */
function h3WorkReady(body, clip, tool) {
  const q = P.equip || {}, wh = h3Whole(), pcs = !wh && h3Pieces(), L = P.look || {};
  const jobs = [...(wh ? [wh.job] : pcs || ['outfit_' + h3Outfit()]), tool, n3HelmJob(q.head && q.head.id), n3NeckJob(q.neck && q.neck.id), n3BeltJob(q.belt && q.belt.id), q.cloak ? capeJob(q.cloak.id) : null,
    wh && HERO3D.pieces ? 'piece_' + HERO3D.pieces.head_from + '_' + HERO3D.pieces.head_slot : null];
  for (const [pre, st] of [['hair_', L.hairStyle], ['beard_', L.facialHairStyle]]) if (st && (HERO3D.have[body] || {})[pre + st]) jobs.push(pre + st);
  return jobs.filter(Boolean).map(j => {
    const s = h3Sheet(body, j, clip); if (!s || P.tool || s.rows || s.bg < 0) return !!s; figSoon(s, true); return !!s.rows; }).every(Boolean);   // your own: unpacked in the background too (other people's figures: h3Ahead)
}
const H3_CORE = ['Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'WarRun', 'Hit', 'Death'];
function drawPlayer3D(g, e, x, y, still) {
  if (H3.off || typeof HERO3D === 'undefined') return false;
  const body = h3Body(), [k, f] = P.ghost ? [e.speed > .3 ? 'Walk' : 'Idle', 0] : playerClip();
  let [clip, fr] = e.clipAt ? e.clipAt : still ? ['Idle', 0] : h3Clip(k, f), tool = P.tool || null;   // e.clipAt = [clip, frame]: the graphics sweep (tests/gm-smoke/clips.py) draws any clip frame; P.tool: a figure at work (drawFigure3D)
  if (!e.clipAt && !still && !P.ghost && !(P.speed > .3) && !P.once && !P.prep && !P.held && clip !== 'Hit') {
    const t = P.task, w = t && h3WorkAt(h3TaskKind(t), t.t0, t.t1, t.beat, t.beatNext); if (w) [clip, fr, tool] = w;
  }
  if (tool && !h3WorkReady(body, clip, tool)) { clip = 'Idle'; fr = 0; tool = null; }
  if (e === P && !still && !e.clipAt && !P.ghost && H3.shown && !tool && clip !== H3.last) {   // you begin something whose sheets were closed meanwhile: a moment longer in what you did before, while they are unpacked in the background
    FIG.late = 0; h3Ahead(P, clip, true); const now = performance.now(); if (FIG.late && H3.last && now - (H3.lateAt || (H3.lateAt = now)) < 300) { clip = H3.last; fr = Math.min(fr, figFrames(clip) - 1); } else { H3.last = clip; H3.lateAt = 0; }
  }
  const job = 'outfit_' + h3Outfit(), w0 = P.ghost ? null : h3Weapon(), wj = P.ghost ? null : tool || w0, pcs = P.ghost ? null : h3Pieces(), whj = P.ghost ? null : h3Whole(), pk = body + job + w0 + pcs + (whj ? whj.job : '');
  const q0 = P.equip || {}, pk2 = pk + (q0.head ? q0.head.id : '') + (q0.shield ? q0.shield.id : '') + (q0.neck ? q0.neck.id : '') + (q0.belt ? q0.belt.id : '') + (q0.cloak ? q0.cloak.id : '') + (still ? clip : '');
  const pre = still || e !== P ? 'preOf' : 'pre';   // another person's picture and your own remember apart: they took turns, so every townsman dressed asked for all of your own sheets anew
  if (H3[pre] !== pk2 && !(SF_ART.remote && e.clipAt)) { H3[pre] = pk2; const js = [job, w0, whj && whj.job, P.ghost ? null : n3HelmJob(q0.head && q0.head.id), P.ghost ? null : n3ShieldJob(q0.shield && q0.shield.id), P.ghost ? null : n3NeckJob(q0.neck && q0.neck.id), P.ghost ? null : n3BeltJob(q0.belt && q0.belt.id), P.ghost ? null : capeJob(q0.cloak && q0.cloak.id)].concat(pcs || []), atk = HERO3D.families[(SF.WEAPONS[q0.weapon && q0.weapon.id] || {}).fam] || 'Bash1h';   // still: another person's picture (n3FigureFrame): the clips people use, not the bow and spell clips of everyone in sight
    if (!still && e === P) { H3.mine = [body, js]; H3.atk = atk; H3.spare = pcs ? job : null; }   // spare: the whole outfit, which pieces are worn instead of
    const all = () => { for (const j of js) for (const c of (j && HERO3D.have[body][j]) || []) if (still ? H3_CORE.includes(c) || c === atk || c === clip : !H3_WORKC.includes(c)) { h3Sheet(body, j, c); if (!still && e === P && (H3_CORE.includes(c) || c === atk) && c !== 'Death' && j !== H3.spare) figSoon(H3.img[body + '/' + j + '/' + c], false, true); } }; if (SF_ART.st.quiet) all(); else SF_ART.whenQuiet(all); }   // load every clip of this look at once: no Scout flicker on the first swing. Packed page: only for your own figure in the world, once the town's pictures are in; a character on the list asks for the one clip it stands in
  const hs = h3HitShift(body, clip, e.sect, fr); if (hs) { x += hs[0]; y += hs[1]; }   // a flinch stays on its shadow
  if (!still && e === P && !H3.shown && !P.ghost) { FIG.late = 0; h3Ahead(P, clip, true); if (FIG.late) return false; H3.shown = true; }   // the very first look at yourself: a moment later, but unpacked in the background like everyone else
  const B = h3Box(clip), X = Math.round(x - B.x), Y = Math.round(y - B.y); g.imageSmoothingEnabled = false;
  const wh = P.ghost ? null : h3Whole(), whim = wh && h3Sheet(body, wh.job, clip);
  const tn = P.ghost || N3.noTint || clip === 'Death' ? null : h3ClothTint();   // creator shirt colour (and dyed trousers) tint the worn linen
  const hairJ = HERO3D.pieces ? 'piece_' + HERO3D.pieces.head_from + '_' + HERO3D.pieces.head_slot : '', hairMode = P.ghost ? 0 : h3HairMode(P.equip && P.equip.head);   // a helmet hides the hair (the head piece carries the face and the hair together)
  const hairIm = hairJ && !wh ? h3Sheet(body, hairJ, clip) : null, LK0 = P.ghost ? null : h3LookOf(P);
  const L0 = (!P.ghost && P.look) || {}, hairOv = !hairMode && h3HairSheet(body, 'hair_', L0.hairStyle, clip), beardOv = hairMode !== 2 && h3HairSheet(body, 'beard_', L0.facialHairStyle, clip);
  const LK = LK0 && hairOv && !wh ? Object.assign({}, LK0, { bald: true, key: LK0.key + '/bare' }) : LK0;   // another hairstyle: the rendered hair comes off under it
  const ps = !wh && pcs && pcs.map(j => { const r = ((j, im) => {
    if (!im) return im;
    if (j === hairJ && hairMode) { if (hairMode === 2) return { skip: true }; const fs = LK && h3HeadStrip(body, clip, im, e.sect || 0, LK, true); return { tint: fs || h3FaceStrip(body + '/' + j + '/' + clip, clip, im, e.sect || 0) }; }
    if (j === hairJ && LK) { const hs = h3HeadStrip(body, clip, im, e.sect || 0, LK, false); return hs ? { tint: hs } : im; }   // the creator's hair colour, bald, skin tone
    if (LK && LK.skin && /^piece_(common|work)_hands$/.test(j)) { const t0 = tn ? n3Strip({ key: 'pl' + body + j + tn.s + tn.t, body, shirt: tn.s, trous: tn.t, force: true }, clip, e.sect || 0, im) : null; return h3SkinEntry(body + '/' + j + '/' + clip + (t0 ? tn.s + tn.t : ''), t0 ? { tint: t0 } : im, clip, e.sect || 0, LK.skin); }   // 2: closed helm, nothing of the head shows; 1: open helm, coif or cap, the face only
    const pm = /^piece_(leather|chain|plate|boots|shoes)_(legs|feet|chest|arms|hands)$/.exec(j), mit = pm && (P.equip || {})[/^(boots|shoes)$/.test(pm[1]) ? 'feet' : pm[2] === 'feet' ? 'legs' : pm[2]];   // GM-003: armour pieces in their material (feet follow the leggings; worn boots and shoes take their own hide)
    if (pm) { const st = mit ? matStrip(body + '/' + j + '/' + clip, im, e.sect || 0, matTintSpec(mit), true) : null; return st ? { tint: st } : im; }
    if (!tn || !/^piece_(common|work)_/.test(j)) return im; const st = n3Strip({ key: 'pl' + body + j + tn.s + tn.t, body, shirt: tn.s, trous: tn.t, force: true }, clip, e.sect || 0, im); return st ? { tint: st } : im; })(j, h3Sheet(body, j, clip)); return r && j !== hairJ && hairIm ? h3Unhair(r, hairIm, clip, e.sect || 0) : r; });
  if (whim) { const st = wh.shirt && !N3.noTint ? n3Strip({ key: 'pl' + body + wh.job + wh.shirt, body, shirt: wh.shirt, trous: null, mode: wh.mode, force: true }, clip, e.sect || 0, whim) : null; figBlit(g, st || whim, clip, fr, e.sect || 0, X, Y);   // robe, tabard or cloak outfit
    /* QA 2026-12-18: the whole-outfit sheets are rendered bald, so a player in the default hairstyle lost their hair (and its colour) under
       a robe or a cloak. Their own head piece goes back on top (face only under an open helm, nothing under a closed one); another
       hairstyle is drawn as its overlay below, as before. */
    if (hairJ && hairMode !== 2 && !hairOv) { const him = h3Sheet(body, hairJ, clip); if (him) { const hs = LK ? h3HeadStrip(body, clip, him, e.sect || 0, LK, hairMode === 1) : null, fs = !hs && hairMode === 1 ? h3FaceStrip(body + '/' + hairJ + '/' + clip, clip, him, e.sect || 0) : null, t = hs || fs; figBlit(g, t || him, clip, fr, e.sect || 0, X, Y); } } }
  else if (ps && ps.every(Boolean)) { const c = h3Stack(ps, clip, fr, e.sect || 0), b = c.ext; g.drawImage(c, X - 1, Y - 1); if (FIG.ext) figSeen(X + b[0] - 2, Y + b[1] - 2, X + b[2], Y + b[3]); }   // every piece of this clip loaded: the stacked figure
  else { const im = h3Sheet(body, job, clip); if (!im) return false; const st = P.ghost ? h3LookCache('ghost/' + im.k + '/' + (e.sect || 0), () => { const d = figPx(im, clip, e.sect || 0); h3Shade(d.data); return figCut(d, im, clip, e.sect || 0); }) : tn && /^outfit_(common|work)$/.test(job) ? n3Strip({ key: 'pl' + body + job + tn.s + tn.t, body, shirt: tn.s, trous: tn.t, force: true }, clip, e.sect || 0, im) : null; figBlit(g, st || im, clip, fr, e.sect || 0, X, Y); }   // else the whole outfit (ghosts, sets not split yet)
  const q = P.equip || {}, hj = P.ghost ? null : n3HelmJob(q.head && q.head.id), nj = P.ghost ? null : n3NeckJob(q.neck && q.neck.id), bj = P.ghost ? null : n3BeltJob(q.belt && q.belt.id), sj = P.ghost || tool || (q.weapon && EQ.twoHanded(q.weapon)) ? null : n3ShieldJob(q.shield && q.shield.id);
  const over = (j, it) => matOver(g, body, j, clip, fr, e.sect || 0, it, X, Y, true);   // v0.88: shield, weapon, helmet overlays (src/npc3d.js), each in its material (src/mattint.js)
  if (!P.ghost && q.cloak) capeOver(g, body, capeJob(q.cloak.id), clip, fr, e.sect || 0, q.cloak, P.look, X, Y, !!(still || e.clipAt));   // the back cape: over the figure, under the neck, belt, hair, shield, weapon and helmet
  over(nj, q.neck); over(bj, q.belt); h3Hair(g, body, clip, fr, e.sect || 0, beardOv, L0.facialHairColor, X, Y); h3Hair(g, body, clip, fr, e.sect || 0, hairOv, L0.hairColor, X, Y); over(sj, q.shield); over(wj, q.weapon); over(hj, q.head);   // neck and belt first: the helmet, weapon and shield sit over them
  return true;
}
/* have every sheet a character's figure is made of in a clip unpacked in the background (the list drawPlayer3D draws from); FIG.late counts those
   that are not yet. now: it waits to be drawn */
function h3Ahead(ch, clip, now, keep) {
  const P0 = P; P = Object.assign({ equip: {}, ghost: false }, ch);
  try {
    const q = P.equip || {}, L = P.look || {}, body = h3Body(), wh = h3Whole(), pcs = h3Pieces(), hm = h3HairMode(q.head), head = HERO3D.pieces ? 'piece_' + HERO3D.pieces.head_from + '_' + HERO3D.pieces.head_slot : null;
    const own = wh ? [wh.job, hm === 2 ? null : head] : pcs || ['outfit_' + h3Outfit()], hair = !hm && L.hairStyle && 'hair_' + L.hairStyle, beard = hm !== 2 && L.facialHairStyle && 'beard_' + L.facialHairStyle;
    for (const j of own.concat(hair, beard, P.tool || h3Weapon(), n3HelmJob(q.head && q.head.id), P.tool || q.weapon && EQ.twoHanded(q.weapon) ? null : n3ShieldJob(q.shield && q.shield.id), n3NeckJob(q.neck && q.neck.id), n3BeltJob(q.belt && q.belt.id), capeJob(q.cloak && q.cloak.id))) {
      if (!j) continue; const s = h3Sheet(body, j, clip) || H3.img[body + '/' + j + '/' + clip]; if (s && s.rows) s.t = performance.now(); else if (s && !keep && s.bg >= 0) { if (s.ready) FIG.late++; figSoon(s, now); } }   // open and wanted by somebody near: in use. A finished figure is drawn from its own strip, so its sheets looked idle, were closed 20 s later and opened again within the second, for as long as the budget was full (docs/qa/PHONE_STUTTER.md)
  } finally { P = P0; }
}
/* another character's figure through the very same code (the creator's world preview): drawPlayer3D reads the player, so the
   character stands in for P during the call. ch = { look, equip }; clip and frame are given. */
function drawFigure3D(g, ch, clip, fr, sect, x, y) {
  const P0 = P; P = Object.assign({ equip: {}, ghost: false }, ch);
  try { return drawPlayer3D(g, { sect, speed: 0, clipAt: [clip, fr] }, x, y, true); } finally { P = P0; }
}
/* creator hairstyles and beards: grey overlay sheets (tools/art-pipeline/blender/make_hair.py) tinted with the chosen colour */
function h3HairSheet(body, pre, style, clip) { const im = style ? h3Sheet(body, pre + style, clip) : null; return im && { im, key: body + '/' + pre + style + '/' + clip }; }
function h3Hair(g, body, clip, fr, sect, ov, colorId, x, y) {
  if (!ov) return; const col = (SF.CREATION && SF.CREATION.HCOL_ID[colorId] || {}).hex || '#3b2618';
  const c = h3LookCache(ov.key + '/' + sect + '/' + col, () => {
    const d = figPx(ov.im, clip, sect), a = d.data, T = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16)); let ls = 0, ln = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 40) { const l = h3Lum(a, i); if (l > 40) { ls += l; ln++; } }
    const ref = ln ? ls / ln : 80;
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] <= 40) continue; const k = h3Lum(a, i) / ref; for (let j = 0; j < 3; j++) { const v = k > 1 ? T[j] + (255 - T[j]) * Math.min(.35, (k - 1) * .3) : T[j] * k; a[i + j] = v > 255 ? 255 : v; } }
    return figCut(d, ov.im, clip, sect);
  });
  if (c) figBlit(g, c, clip, fr, sect, x, y);
}
/* stack one frame of each piece back to front, then outline the whole figure once (piece sheets carry no outline, so no seams
   are drawn inside the body); the pack step's outline is 1 px, 4-neighbour, in the same brown */
/* hair under helmets: enclosed helmets (their sheets cover the whole head) drop the head piece; open ones, the coif and the caps keep only
   the face: the head piece's hair pixels (darker, browner than skin) are erased, so no hair pokes out round the helmet. */
const H3_CLOSED = /^(closed_helm|plate_helm|great_helm|bone_helm|dragon_helm)$/, H3_OPEN = /^(open_helm|norse_helm|bascinet|chain_coif|leather_cap|cloth_cap)$/;
function h3HairMode(it) { const id = it && it.id; return !id || !HERO3D.helmets || !HERO3D.helmets[id] ? 0 : H3_CLOSED.test(id) ? 2 : H3_OPEN.test(id) ? 1 : 0; }
function h3FaceStrip(key, clip, im, sect) {
  const k = key + '#' + sect; let c = H3.face[k]; if (c) return c;
  const d = figPx(im, clip, sect), a = d.data;
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const r = a[i], gg = a[i + 1], b = a[i + 2]; if (!((r >= 140 && r - b >= 48) || (r + gg + b) / 3 >= 160)) a[i + 3] = 0; }
  return H3.face[k] = figCut(d, im, clip, sect);
}
/* the creator's look on the 3D figure (hair colour, bald, skin tone). The sheets are rendered with one head (one hairstyle, light skin,
   brown hair) and no beards, so the look is applied to the head piece's pixels (h3HeadStrip below): hair takes the chosen colour
   keeping its shading, bald turns it into scalp, and skin pixels (face and the bare hands) shift from the rendered light tone
   to the chosen tone. Other hairstyles and beards are overlay
   sheets (h3Hair below). Strips are kept in a bounded cache (the creator can click through
   every colour). */
const H3_SKIN0 = [0xd0, 0xa0, 0x80];   // CR.SKIN 'light': the tone the sheets were rendered in
function h3LookOf(ch) {
  const L = ch && ch.look, C = SF.CREATION; if (!L || !C) return null;
  const hx = h => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null; };
  const sk = hx((C.SKIN_ID[L.skinTone] || {}).hex), hc = hx((C.HCOL_ID[L.hairColor] || {}).hex), bald = L.hairStyle === 'bald';
  const skin = sk && (sk[0] !== H3_SKIN0[0] || sk[1] !== H3_SKIN0[1] || sk[2] !== H3_SKIN0[2]) ? sk.map((v, i) => v / H3_SKIN0[i]) : null;
  if (!skin && !hc && !bald) return null;
  return { skin, hair: hc, bald, key: (L.skinTone || '') + '/' + (bald ? 'bald' : L.hairColor || '') };
}
function h3LookCache(k, make) {
  if (!H3.looks) H3.looks = new Map(); let c = H3.looks.get(k); if (c) { H3.looks.delete(k); H3.looks.set(k, c); return c; }
  c = make(); if (!c) return null; H3.looks.set(k, c); while (H3.looks.size > 160) H3.looks.delete(H3.looks.keys().next().value); return c;
}
const h3Lum = (a, i) => a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114;
const h3Skin = (a, i, F) => { for (let j = 0; j < 3; j++) { const v = a[i + j] * F[j]; a[i + j] = v > 255 ? 255 : v; } };
/* the woman's rendered head has a hair knot: a bare head loses it. Only what a small disc fits inside is kept (a morphological
   opening), which drops the knot and leaves the round of the head. */
const H3_DISC = []; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 18) H3_DISC.push([x, y]);
function h3TrimKnot(a, w) {
  const n = a.length >> 2, m = new Uint8Array(n), keep = new Uint8Array(n), px = [];
  for (let p = 0; p < n; p++) if (a[p * 4 + 3] > 40) { m[p] = 1; px.push(p); }
  for (const p of px) if (H3_DISC.every(([x, y]) => m[p + y * w + x])) for (const [x, y] of H3_DISC) keep[p + y * w + x] = 1;
  for (const p of px) if (!keep[p]) a[p * 4 + 3] = 0;
}
/* the head piece in the look. Hair is told from skin by its colour (the sheets' skin is light and warm, the hair dim). Bald,
   another hairstyle's bare head and the head under an open helmet (faceOnly) paint the hair pixels as skin with their own
   shading, so the head is always whole. (They used to be copied from the hairless outfit_common_helmed render, but strip_hair.py
   took most of that head away with the hair, so bald figures had no head.) */
function h3HeadStrip(body, clip, im, sect, LK, faceOnly) {
  return h3LookCache(body + '/' + clip + '/' + sect + '/' + (LK ? LK.key : '') + (faceOnly ? '/face' : ''), () => {
    const d = figPx(im, clip, sect), w = d.width, a = d.data, F = LK && LK.skin, T = LK && LK.hair;
    const hair = new Uint8Array(a.length >> 2), sum = [0, 0, 0]; let ls = 0, ln = 0, sn = 0;
    for (let i = 0, p = 0; i < a.length; i += 4, p++) {
      if (a[i + 3] <= 40) continue; const l = h3Lum(a, i);
      if (a[i] - a[i + 2] >= 40 && l >= 95) { sum[0] += a[i]; sum[1] += a[i + 1]; sum[2] += a[i + 2]; sn++; } else { hair[p] = 1; ls += l; ln++; }
    }
    const lref = ln ? ls / ln : 80, scalp = sn ? sum.map(v => v / sn) : H3_SKIN0.map(v => v * .7);
    for (let i = 0, p = 0; i < a.length; i += 4, p++) {
      if (a[i + 3] <= 40) continue;
      if (hair[p] && (faceOnly || (LK && LK.bald))) { const k = Math.max(.8, Math.min(1.15, h3Lum(a, i) / lref)); for (let j = 0; j < 3; j++) a[i + j] = Math.min(255, scalp[j] * k); if (F) h3Skin(a, i, F); continue; }
      if (hair[p]) { if (!T) continue; const k = h3Lum(a, i) / lref; for (let j = 0; j < 3; j++) { const v = k > 1 ? T[j] + (255 - T[j]) * Math.min(.35, (k - 1) * .3) : T[j] * k; a[i + j] = v > 255 ? 255 : v; } continue; }
      if (F) h3Skin(a, i, F);
    }
    if (body === 'female' && (faceOnly || (LK && LK.bald))) h3TrimKnot(a, w);
    return figCut(d, im, clip, sect);
  });
}
/* the bare hands of the common and work clothes in the skin tone (entry: a sheet, or { tint } a one-row strip) */
function h3SkinEntry(key, entry, clip, sect, F) {
  const src = entry.tint || entry; if (!src || !src.width) return entry;
  const out = h3LookCache('sk/' + key + '/' + sect + '/' + F.join(','), () => {
    const d = figPx(src, clip, sect), a = d.data;
    for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const r = a[i], b = a[i + 2]; if (r - b >= 30 && r >= a[i + 1]) h3Skin(a, i, F); }   // warm skin; cuffs and outline stay
    return figCut(d, src, clip, sect);
  });
  return out ? { tint: out } : entry;
}
/* every non-common armour set's piece sheets carry a copy of the head with that set's own hair, bigger than the real head piece, so hair
   showed round helmets and above plate and mail. The real head (HERO3D.pieces.head_from) is the one head: hair-coloured pixels of the
   other pieces that lie in that head's box (a few px wider, down to the jaw) are erased; the head piece draws last and covers the rest. */
const hairBoxes = (im, clip, sect) => { const k = 'hb' + im.k + sect; let b = H3.face[k]; if (b) return b; const B = h3Box(clip), C = B.w, H = B.h, n = Math.floor(im.width / C), a = figPx(im, clip, sect).data; b = H3.face[k] = [];
  for (let f = 0; f < n; f++) { let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < H; y++) for (let x = f * C; x < f * C + C; x++) if (a[(y * im.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } b.push(x1 < 0 ? null : [x0 - f * C, x1 - f * C, y0, y1]); }
  return b; };
function h3Unhair(entry, hairIm, clip, sect) {
  const src = entry.tint || entry; if (!hairIm.complete && !hairIm.width) return entry; const k = 'uh' + sect, key = entry.tint ? src : src; if (!H3.uh) H3.uh = new WeakMap(); let m = H3.uh.get(key); if (m && m[k]) { m[k].t = performance.now(); return m[k]; }
  const B = h3Box(clip), C = B.w, H = B.h, boxes = hairBoxes(hairIm, clip, sect), d = figPx(src, clip, sect), w = d.width, a = d.data;
  boxes.forEach((bx, f) => { if (!bx) return; const xa = Math.max(0, bx[0] - 5), xb = Math.min(C - 1, bx[1] + 5), ya = Math.max(0, bx[2] - 9), yb = bx[3] - 6;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const i = (y * w + f * C + x) * 4; if (!a[i + 3]) continue; const r = a[i], gg = a[i + 1], b = a[i + 2], L = .299 * r + .587 * gg + .114 * b;
      if (L < 62 && y <= bx[2] + 6 || r >= gg && gg >= b * .9 && L < 150 && r - b >= (L < 90 ? 7 : 14)) a[i + 3] = 0; } });   // L < 62: the very dark edge of the extra head, above the shoulders
  const out = { tint: figCut(d, src, clip, sect), t: performance.now() }; if (!m) H3.uh.set(key, m = {}); m[k] = out; h3UnhairKeep(m, k, out); return out;
}
/* Closed beta review, 2026-12-23: these copies were kept for as long as their sheet, one for every sheet and facing ever drawn:
   89 MB after two and a half minutes in Abeerdoom on a phone-sized page, and rising with every new outfit in view. A phone's
   browser ends a page that holds too much. (Since the sheets are cut to their paint these copies are about a tenth of the size, and so is the limit.) Past H3_UH_MAXPX the copies not drawn for longest go (never one drawn in the last
   few seconds, so a full screen of figures is not made again every frame); a copy that is wanted again is made again. */
const H3_UH_MAXPX = (() => { try { return matchMedia('(pointer:coarse)').matches ? 1.5e6 : 5e6; } catch (_) { return 3e6; } })(), H3_UH_FRESH = 4000;
function h3UnhairKeep(m, k, out) {
  const L = H3.uhL || (H3.uhL = []); L.push({ m, k, out }); H3.uhPx = (H3.uhPx || 0) + out.tint.width * out.tint.height; if (H3.uhPx <= H3_UH_MAXPX) return;
  const now = performance.now(); L.sort((a, b) => a.out.t - b.out.t); let n = 0;
  while (n < L.length && H3.uhPx > H3_UH_MAXPX * .75 && now - L[n].out.t > H3_UH_FRESH) { const e = L[n++], c = e.out.tint; if (e.m[e.k] === e.out) delete e.m[e.k]; H3.uhPx -= c.width * c.height; setTimeout(() => { c.width = c.height = 0; }, 0); }   // emptied after this frame's drawing: Safari frees a canvas late otherwise
  if (n) L.splice(0, n);
}
/* the stacked figure, kept: the last 64 pictures by exactly which pieces they were made of (a piece's sheet or tinted strip is never redrawn in place) and
   which frame, so standing and walking stack each frame once instead of 60 times a second */
const H3K = [];
function h3Stack(ps, clip, fr, dir) {
  const src = ps.filter(im => !im.skip).map(im => im.tint || im), B = h3Box(clip), k = fr + ',' + dir + ',' + B.w + ',' + B.h;
  for (let i = H3K.length - 1; i >= 0; i--) { const q = H3K[i]; if (q.k === k && q.src.length === src.length && q.src.every((s, j) => s === src[j])) return q.c; }
  const e0 = FIG.ext, ext = FIG.ext = [Infinity, Infinity, -Infinity, -Infinity], o = h3StackNew(ps, clip, fr, dir, B), c = document.createElement('canvas'); FIG.ext = e0; c.ext = ext; c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); c.npAs = o;   // npAs: the overhead name measures one figure, as it always did
  if (H3K.length > 63) H3K.shift(); H3K.push({ k, src, c }); return c;
}
function h3StackNew(ps, clip, fr, dir, B) {
  const W = B.w, H = B.h; if (!H3.cv) { H3.cv = document.createElement('canvas'); H3.ov = document.createElement('canvas'); }
  if (H3.cv.width !== W + 2 || H3.cv.height !== H + 2) { H3.cv.width = H3.ov.width = W + 2; H3.cv.height = H3.ov.height = H + 2; }
  const a = H3.cv.getContext('2d'), o = H3.ov.getContext('2d'); a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, W + 2, H + 2); a.imageSmoothingEnabled = false;
  for (const im of ps) if (!im.skip) figBlit(a, im.tint || im, clip, fr, dir, 1, 1);
  o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, W + 2, H + 2); for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) o.drawImage(H3.cv, dx - 1, dy - 1);
  o.globalCompositeOperation = 'source-in'; o.fillStyle = '#1c140e'; o.fillRect(0, 0, W + 2, H + 2); o.globalCompositeOperation = 'source-over'; o.drawImage(H3.cv, 0, 0); return H3.ov;
}
/* the paper doll (GM equipment Stage 4): the character's own world figure, front view (row S, first idle frame), drawn by the very
   code the world uses, so every worn piece (helm, coif, gorget, chest, arms, gloves, legs, belt, shield, weapon, cloak, robe, tabard)
   layers on the body in its material colour, and the doll and the world can never disagree. Returns 0 when it cannot draw (hero3d
   off, e.g. file://), 1 when the figure is drawn but a sheet is still loading (the caller repaints shortly), 2 when complete. */
function paintPlayerDoll(cv) {
  if (!cv || !P || H3.off || typeof HERO3D === 'undefined') return 0; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); H3.miss = 0;
  const ok = drawPlayer3D(g, { sect: 0, speed: 0 }, cv.width / 2, cv.height - 10, true); return H3.miss ? 1 : ok ? 2 : 0;
}
/* ---- creatures: vector art baked to hard pixels with an outline ---- */
const SPR = new Map();
function outlined(src, col) { const o = document.createElement('canvas'); o.width = src.width + 2; o.height = src.height + 2; const g = o.getContext('2d'); const s = document.createElement('canvas'); s.width = src.width; s.height = src.height; const sg = s.getContext('2d'); sg.drawImage(src, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = col || 'rgba(20,12,16,.95)'; sg.fillRect(0, 0, s.width, s.height); for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(s, dx, dy); g.drawImage(src, 1, 1); return o; }
function pixelize(c) { const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 110) { a[i + 3] = 0; continue; } a[i + 3] = 255; for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, Math.round(a[i + k] / 16) * 16); } g.putImageData(d, 0, 0); return c; }
function beastArt(g, type, fr, atk, col) {
  const ph = [0, 1, 0, -1][fr], c = col || MON[type].col;
  const leg = (x, y, l, o) => { g.strokeStyle = shade(c, -35); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ph * 2 * o, y + l); g.stroke(); };
  if (type === 'rat') { g.strokeStyle = '#c89a90'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-9, -6); g.quadraticCurveTo(-18, -2, -22, -8 + ph * 2); g.stroke(); leg(-5, -6, 6, 1); leg(5, -6, 6, -1); g.fillStyle = c; g.beginPath(); g.ellipse(0, -9, 11, 6, 0, 0, 7); g.fill(); g.fillStyle = shade(c, 25); g.beginPath(); g.ellipse(-2, -12, 7, 2.5, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(12 + atk * 3, -10, 6, 4.5, 0, 0, 7); g.fill(); g.fillStyle = '#e0a0a0'; g.beginPath(); g.arc(10 + atk * 3, -15, 2.5, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(14 + atk * 3, -12, 2, 2); g.fillStyle = '#f0e0d0'; g.fillRect(17 + atk * 3, -8, 2, 2); }
  if (type === 'boar') { leg(-11, -10, 10, 1); leg(-5, -10, 10, -1); leg(6, -10, 10, -1); leg(12, -10, 10, 1); g.fillStyle = c; g.beginPath(); g.ellipse(0, -16, 17, 10, 0, 0, 7); g.fill(); g.fillStyle = shade(c, -25); for (let i = -12; i < 10; i += 3) g.fillRect(i, -27 + Math.abs(i) * .1, 2, 5); g.fillStyle = c; g.beginPath(); g.ellipse(18 + atk * 4, -14 + atk * 2, 9, 7, 0, 0, 7); g.fill(); g.fillStyle = shade(c, -40); g.beginPath(); g.ellipse(25 + atk * 4, -11 + atk * 2, 3.5, 3, 0, 0, 7); g.fill(); g.fillStyle = '#f0ead8'; g.fillRect(22 + atk * 4, -9 + atk * 2, 4, 2); g.fillRect(23 + atk * 4, -11 + atk * 2, 2, 3); g.fillStyle = '#111'; g.fillRect(19 + atk * 4, -17 + atk * 2, 2, 2); g.fillStyle = shade(c, -20); g.beginPath(); g.moveTo(14 + atk * 4, -20); g.lineTo(16 + atk * 4, -26); g.lineTo(19 + atk * 4, -20); g.fill(); }
  if (type === 'wreckcrab') { for (const s2 of [-1, 1]) for (let k = 0; k < 3; k++) { g.strokeStyle = shade(c, -40); g.lineWidth = 2; g.beginPath(); g.moveTo(s2 * 6, -7 + k * 2); g.lineTo(s2 * (13 + ph), -3 + k * 2); g.lineTo(s2 * 15, 1 + k); g.stroke(); }
    g.fillStyle = c; g.beginPath(); g.ellipse(0, -9, 11, 7, 0, 0, 7); g.fill(); g.fillStyle = shade(c, 25); g.beginPath(); g.ellipse(-2, -11, 7, 3, 0, 0, 7); g.fill();
    for (const s2 of [-1, 1]) { g.fillStyle = shade(c, -10); g.beginPath(); g.ellipse(s2 * 12, -16 - atk * 3, 5, 4, s2 * .5, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(s2 * 3 - 1, -17, 2, 3); } }
  if (type === 'snapper') { leg(-10, -6, 6, 1); leg(10, -6, 6, -1); g.fillStyle = shade(c, -25); g.beginPath(); g.ellipse(0, -9, 17, 9, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(0, -12, 15, 8, 0, 0, 7); g.fill(); g.strokeStyle = shade(c, -45); g.lineWidth = 1.5; for (const [a, b] of [[-8, -14], [0, -17], [8, -14]]) { g.beginPath(); g.ellipse(a, b, 4, 3, 0, 0, 7); g.stroke(); } g.fillStyle = '#7a8a50'; g.beginPath(); g.ellipse(18 + atk * 5, -8, 6, 4.5, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(20 + atk * 5, -10, 2, 2); g.fillStyle = '#e8e0c0'; if (atk) g.fillRect(23 + atk * 5, -7, 3, 2); }
  if (type === 'spider') { g.strokeStyle = shade(c, 15); g.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = -.9 + i * .6, o = i % 2 ? ph : -ph; g.beginPath(); g.moveTo(0, -9); g.lineTo(Math.cos(a) * 11, -15 + i * 3); g.lineTo(Math.cos(a) * 17, -1 + o * 2); g.moveTo(0, -9); g.lineTo(-Math.cos(a) * 11, -15 + i * 3); g.lineTo(-Math.cos(a) * 17, -1 - o * 2); g.stroke(); } g.fillStyle = c; g.beginPath(); g.ellipse(-5, -10, 9, 7, 0, 0, 7); g.fill(); g.fillStyle = '#5a8a3a'; g.fillRect(-9, -13, 7, 2); g.fillRect(-7, -9, 4, 2); g.fillStyle = c; g.beginPath(); g.arc(6 + atk * 3, -10, 5, 0, 7); g.fill(); g.fillStyle = '#9cff6a'; g.fillRect(8 + atk * 3, -12, 2, 2); g.fillRect(10 + atk * 3, -11, 1.5, 1.5); }
  if (type === 'wisp') { const f = Math.sin(fr * 1.6) * 2; g.fillStyle = 'rgba(255,140,40,.35)'; g.beginPath(); g.arc(0, -22 + f, 13, 0, 7); g.fill(); g.fillStyle = '#ff8a30'; g.beginPath(); g.moveTo(-7, -16 + f); g.quadraticCurveTo(0, -40 + f - atk * 4, 7, -16 + f); g.quadraticCurveTo(0, -8 + f, -7, -16 + f); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(0, -19 + f, 4, 0, 7); g.fill(); g.fillStyle = '#5a2010'; g.fillRect(-2, -21 + f, 1.5, 2); g.fillRect(1, -21 + f, 1.5, 2); }
  if (type === 'sentinel') { g.fillStyle = shade(c, -30); g.fillRect(-9, -12, 7, 12 + ph); g.fillRect(2, -12, 7, 12 - ph); g.fillStyle = c; g.fillRect(-13, -40, 26, 30); g.fillStyle = shade(c, 30); g.fillRect(-13, -40, 26, 4); g.fillStyle = shade(c, -20); g.fillRect(-19, -38 + atk * 6, 7, 22); g.fillRect(12, -38 - atk * 10, 7, 22); g.fillStyle = '#b8903a'; g.beginPath(); g.moveTo(-8, -40); g.quadraticCurveTo(0, -58, 8, -40); g.closePath(); g.fill(); g.fillStyle = '#ffd060'; g.fillRect(-4, -33, 8, 3); }
  if (type === 'bellkeeper') { g.fillStyle = shade(c, -35); g.fillRect(-14, -14, 10, 14 + ph); g.fillRect(4, -14, 10, 14 - ph); g.fillStyle = c; g.beginPath(); g.moveTo(-26, -14); g.quadraticCurveTo(-24, -60, 0, -66); g.quadraticCurveTo(24, -60, 26, -14); g.closePath(); g.fill(); g.fillStyle = shade(c, 35); g.beginPath(); g.moveTo(-18, -20); g.quadraticCurveTo(-16, -54, -4, -60); g.lineTo(-8, -20); g.fill(); g.fillStyle = shade(c, -45); g.fillRect(-26, -18, 52, 5); g.fillStyle = '#3a2a10'; g.beginPath(); g.arc(0, -10 + atk * 4, 6, 0, 7); g.fill(); g.fillStyle = '#ffcc40'; g.fillRect(-10, -44, 6, 4); g.fillRect(4, -44, 6, 4); g.fillStyle = shade(c, -20); g.fillRect(-36, -50 + atk * 12, 10, 30); g.fillRect(26, -50 - atk * 14, 10, 30); }
  if (type === 'hound') { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(-13, -16); g.quadraticCurveTo(-22, -20, -24, -12 + ph); g.stroke(); leg(-9, -11, 11, 1); leg(-4, -11, 11, -1); leg(6, -11, 11, -1); leg(11, -11, 11, 1); g.fillStyle = c; g.beginPath(); g.ellipse(0, -16, 15, 7, 0, 0, 7); g.fill(); g.fillStyle = shade(c, 30); g.beginPath(); g.ellipse(-2, -20, 10, 3, 0, 0, 7); g.fill(); g.fillStyle = shade(c, -30); for (let i = -10; i < 8; i += 4) g.fillRect(i, -15, 2, 4); g.fillStyle = c; g.beginPath(); g.ellipse(17 + atk * 4, -21 + atk * 3, 7, 5.5, -.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(23 + atk * 4, -19 + atk * 3, 5, 3, 0, 0, 7); g.fill(); g.fillStyle = shade(c, -30); g.beginPath(); g.moveTo(13 + atk * 4, -25); g.lineTo(15 + atk * 4, -32); g.lineTo(18 + atk * 4, -25); g.fill(); g.fillStyle = '#ffd24a'; g.fillRect(19 + atk * 4, -23 + atk * 3, 2, 2); if (atk) { g.fillStyle = '#fff'; g.fillRect(24 + atk * 4, -17 + atk * 3, 3, 2); } }
}
/* Living World phase 3 wildlife (src/ecology.js): drawn in code in the kit's palette until sheets exist (asset backlog) */
function wildArt(g, type, fr, atk, col) {
  const ph = [0, 1, 0, -1][fr], c = col || MON[type].col;
  const leg = (x, y, l, o, w) => { g.strokeStyle = shade(c, -40); g.lineWidth = w || 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ph * 2.5 * o, y + l); g.stroke(); };
  if (type === 'deer') { leg(-10, -18, 18, 1); leg(-6, -18, 18, -1); leg(7, -18, 18, -1); leg(11, -18, 18, 1);
    g.fillStyle = c; g.beginPath(); g.ellipse(0, -22, 15, 7.5, 0, 0, 7); g.fill(); g.fillStyle = '#efe2c8'; g.beginPath(); g.ellipse(-14, -23, 3, 3.5, 0, 0, 7); g.fill();
    g.fillStyle = shade(c, 22); g.beginPath(); g.ellipse(1, -26, 10, 3, 0, 0, 7); g.fill(); g.fillStyle = shade(c, -15); for (const [x, y] of [[-6, -21], [-1, -24], [4, -21]]) g.fillRect(x, y, 2, 2);
    g.fillStyle = c; g.beginPath(); g.moveTo(10, -26); g.lineTo(16 + atk * 2, -38); g.lineTo(21 + atk * 2, -36); g.lineTo(15, -22); g.fill(); g.beginPath(); g.ellipse(20 + atk * 3, -38, 6, 3.6, -.3, 0, 7); g.fill();
    g.fillStyle = '#111'; g.fillRect(21 + atk * 3, -40, 2, 2); g.fillRect(25 + atk * 3, -37, 2, 1.5);
    g.strokeStyle = '#d8c8a0'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(18, -41); g.lineTo(15, -50); g.moveTo(16, -46); g.lineTo(11, -49); g.moveTo(21, -41); g.lineTo(24, -51); g.moveTo(23, -47); g.lineTo(28, -49); g.stroke(); }
  if (type === 'hare') { const hop = Math.abs(ph) * 3; g.fillStyle = shade(c, -20); g.beginPath(); g.ellipse(-6, -4 - hop * .3, 5, 3, 0, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.ellipse(0, -8 - hop, 9, 6, 0, 0, 7); g.fill(); g.fillStyle = '#f0e8dc'; g.beginPath(); g.arc(-9, -9 - hop, 2.6, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.ellipse(8, -12 - hop, 4.5, 4, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(6, -21 - hop, 1.8, 6, -.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(9, -21 - hop, 1.8, 6, .15, 0, 7); g.fill();
    g.fillStyle = '#d8a8a0'; g.fillRect(6, -24 - hop, 1, 4); g.fillStyle = '#111'; g.fillRect(10, -14 - hop, 1.6, 1.6); }
  if (type === 'bear') { leg(-12, -14, 13, 1, 5); leg(-5, -14, 13, -1, 5); leg(7, -14, 13, -1, 5); leg(13, -14, 13, 1, 5);
    g.fillStyle = c; g.beginPath(); g.ellipse(0, -22, 20, 13, 0, 0, 7); g.fill(); g.fillStyle = shade(c, 18); g.beginPath(); g.ellipse(-3, -29, 13, 4, 0, 0, 7); g.fill();
    g.fillStyle = shade(c, -18); g.beginPath(); g.ellipse(-4, -33, 9, 5, 0, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.ellipse(20 + atk * 5, -24 + atk * 2, 9.5, 8, 0, 0, 7); g.fill(); g.beginPath(); g.arc(15 + atk * 5, -32 + atk * 2, 3, 0, 7); g.arc(23 + atk * 5, -32 + atk * 2, 3, 0, 7); g.fill();
    g.fillStyle = '#c8a880'; g.beginPath(); g.ellipse(27 + atk * 5, -21 + atk * 2, 4.5, 3.5, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(29 + atk * 5, -23 + atk * 2, 2.5, 2); g.fillRect(21 + atk * 5, -27 + atk * 2, 2, 2);
    if (atk) { g.fillStyle = '#f0ead8'; g.fillRect(26 + atk * 5, -18 + atk * 2, 4, 2); } }
}
function beastSprite(e) {
  const mv = e.speed > .3, fr = mv ? Math.floor(GT * 9) % 4 : 0, atk = e.state === 'strike' ? 1 : 0, face = (SECT_ANG[e.sect || 0] > 90 && SECT_ANG[e.sect || 0] < 270) ? -1 : 1;
  const hc = e.hue && SF_RAREHUES.ok(e.type, e.hue) ? SF_RAREHUES.colour(e.hue) : null;   // owner 12-19: a rare coat paints procedural art too
  const k = e.type + fr + atk + face + (hc || ''); let s = SPR.get(k); if (s) return s;
  const md = MON[e.type], at = md.art || e.type, sc = (md.art ? md.artScale || 1 : 1) * ({ deer: 1.35, bear: 1.2 }[at] || 1);   // Bestiary 2.0 variants (src/bestiary2.js) draw their base's shape in their own colour and size
  const dm = ({ bellkeeper: [180, 150, 90, 140], sentinel: [100, 100, 50, 92], bear: [100, 84, 46, 72], deer: [80, 84, 40, 76] }[at] || [72, 60, 36, 54]).map(v => Math.round(v * sc));
  const c = document.createElement('canvas'); c.width = dm[0]; c.height = dm[1]; const g = c.getContext('2d'); g.translate(dm[2], dm[3]); g.scale(face * 1.25 * sc, 1.25 * sc); if (at === 'deer' || at === 'hare' || at === 'bear') wildArt(g, at, fr, atk, hc || md.col); else beastArt(g, at, fr, atk, hc || md.col);
  s = outlined(pixelize(c)); s.ox = dm[2] + 1; s.oy = dm[3] + 1; SPR.set(k, s); return s;
}
const ADV_COL = { navy: '#2a3a6a', wine: '#6a2a32', forest: '#2f5a32', plum: '#5a2a6a', oatmeal: '#8a7a5a', charcoal: '#2e2e30', ochre: '#7a5a22' };   // charcoal, ochre: the outlaws (v0.39)
const NPC_COL = { traveller: '#3a6a5a', assay: '#4a6a7a', qsmith: '#7a3a22', banker: '#2a3a8a', smith: '#6a4a2a', trainer: '#8a2a2a', workshop: '#6a6a2a', apothecary: '#5a2a6a', provisioner: '#8a6a2a', guard: '#5a5a62', healer: '#d8d0c0', outlaw: '#3a2a22' };
/* ---- 8-direction creature sheets: rows S,SW,W,NW,N,NE,E,SE; cols 0-3 walk, 4 wind-up, 5 strike, 6 hit, 7 dead ---- */
const MSI = {}; for (const k in MON_SHEETS) { SF_ART.whenQuiet(() => { const im = SF_ART.img(MON_SHEETS[k].src, { low: true }); im.onload = () => { MSI[k] = im; }; if (im.complete && im.naturalWidth) MSI[k] = im; }); }
function sheetFrame(e) {
  if (e.state === 'tele') return 4; if (e.state === 'strike' || (e.state === 'rec' && GT - (e.st || 0) < .25)) return 5;
  if (e.hitT && GT - e.hitT < .16) return 6; if (e.speed > .3) return Math.floor(GT * 9 + e.id) % 4; return 0;
}
function drawSheet(g, type, row, col, x, y) { const im = MSI[type], m = MON_SHEETS[type]; if (!im) return false; g.imageSmoothingEnabled = false; g.drawImage(im, col * m.cw, (row || 0) * m.ch, m.cw, m.ch, Math.round(x - m.fx), Math.round(y - m.fy + 2), m.cw, m.ch); return true; }
/* ---- Bestiary sheets, v1.0.0 + v1.1.0 + v1.2.0 merged (src/bestiary-art.js): 160 px cells, rows S..SE, cols stepA, neutral, stepB, wind-up, impact; pivot from the manifest.
   Poses follow the simulation: 'tele' shows wind-up, the strike event (impactT) starts the impact → recover timing, movement plays the walk cycle.
   Facing is latched for the whole attack. Drawn unprocessed (no outline, tint or alpha threshold) so baked rims and glints survive. ---- */
const BSI = {}, BSM = {}, BMOB = {}; for (const m of BESTIARY.mobs) BMOB[m.id] = m;
/* a creature that keeps older standing art can carry a death strip of its own (BESTIARY.death, tools/art-pipeline/death_strips.py):
   it is registered as the sheet "<id>~dead", a layout with nothing but its death, and decoded the first time such a body is on screen */
for (const id in BESTIARY.death || {}) { const d = BESTIARY.death[id], k = id + '~dead', frames = d.durationMs.map((v, i) => i);
  BESTIARY.src[k] = d.src; BMOB[k] = { id: k, layout: { columns: frames, animations: { death: { frames, durationMs: d.durationMs, loop: false } } } }; }
const BALIAS = {};   // variant creature id → the sheet it draws (src/bestiary2.js): a Bestiary 2.0 variant uses its base's sheet, layout and mask in its own colour
/* Sheets of the first three packs are small and decode at start. A creature with its own layout (v1.2.0 on: 30-odd columns, 20+ MB once decoded)
   is decoded the first time it is on screen, so the phone holds only the species it is looking at; until then the older art is drawn. */
const BSL = {}, BSR = {};
/* A wide sheet drawn from directly makes the browser thrash when several are on screen (24 creatures of two 5600 px sheets: 3.3 ms against 0.2 ms at 4x
   slowdown). So each sheet is also cut into one canvas per facing row (5600 x 160); drawing from those stays fast whatever the mix of species. */
function bsRows(src) {
  const F = BESTIARY.frame, n = Math.round(src.height / F.height || src.naturalHeight / F.height), W = src.naturalWidth || src.width, rows = [];
  for (let r = 0; r < n; r++) { const c = document.createElement('canvas'); c.width = W; c.height = F.height; c.getContext('2d').drawImage(src, 0, r * F.height, W, F.height, 0, 0, W, F.height); rows.push(c); }
  return rows;
}
/* Phone memory pass, 2026-12-24 (docs/qa/PHONE_MEMORY_PASS.md): one wide sheet is 26 to 37 MB of pixels, about 85 % of them empty, and with its rows
   and its colour mask a species held three times that for as long as the page was open; a walk through the wilds left 570 MB of canvases behind.
   Now only the painted part of each cell is kept (BESTIARY.box, measured by tools/embed_bestiary.py), side by side in one canvas per facing,
   and the mask the same way; the sheet itself is let go as soon as they are cut. row.ix = where each column's part starts in the canvas,
   row.bx = its box in the cell [left, top, width, height] four by four. BSI[k] of such a species only says that it is there, and its size. */
const BSBOX = {};
function bsBoxes(k) { if (BSBOX[k] !== undefined) return BSBOX[k]; const b = BESTIARY.box && BESTIARY.box[k]; return (BSBOX[k] = b ? Uint8Array.from(atob(b), ch => ch.charCodeAt(0)) : null); }
/* on the screen now and not cut up yet. In the background a sheet takes several frames to arrive; one that nobody has seen before cannot wait for
   that (older art would show meanwhile), so its <img> is asked for as well and the first to arrive is taken. Packed page: the line decides */
const BSWANT = new Set(), BSNOW = {}, bsUrgent = t => { const k = BALIAS[t] || t; BSWANT.add(k); if (BSNOW[k] && !BSR[k] && !SF_ART.remote) { const f = BSNOW[k]; delete BSNOW[k]; f(); } return false; };
async function bsPack(src, B, k) {
  const F = BESTIARY.frame, sw = src.naturalWidth || src.width, n = Math.round((src.naturalHeight || src.height) / F.height), N = Math.round(sw / F.width), rows = [];
  for (let r = 0; r < n; r++) {
    if (r && !BSWANT.has(k)) await new Promise(ok => setTimeout(ok, 0));   // a facing at a time, so no frame waits for all eight; at once when somebody is looking at it
    const bx = B.subarray(r * N * 4, (r + 1) * N * 4), ix = new Int32Array(N); let w = 0, h = 1; for (let q = 0; q < N; q++) { ix[q] = w; w += bx[q * 4 + 2]; h = Math.max(h, bx[q * 4 + 3]); }
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.ix = ix; c.bx = bx; const g = c.getContext('2d');
    for (let q = 0; q < N; q++) { const [x, y, bw, bh] = bx.subarray(q * 4, q * 4 + 4); g.drawImage(src, q * F.width + x, r * F.height + y, bw, bh, ix[q], 0, bw, bh); }
    rows.push(c); }
  if (src.close) src.close(); return rows;
}
/* the pixels of a wide sheet, decoded off the main thread where the browser can: as an <img> it was decoded in the middle of the frame that first
   drew it, a tenth of a second or more on a phone. An <img> still does it where that fails (and asks again for a file lost on the line) */
const bsImg = src => new Promise((ok, no) => { const im = SF_ART.img(src); im.onload = () => ok(im); im.onerror = () => no(new Error('lost')); });
const bsPixels = src => (typeof createImageBitmap === 'function' ? fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => createImageBitmap(b)) : Promise.reject(new Error('no createImageBitmap')))
  .catch(() => bsImg(src));
/* a species that was let go keeps two cells a facing, standing and lying dead (0.1 to 2 MB): met again after a jump across the map
   it stands still for the moment its sheet takes, instead of being drawn in older art. row.map: which kept cell stands in for each column */
function bsStub(k, rows) {
  const A = BMOB[k].layout.animations, dead = A.death ? A.death.frames : [], last = dead[dead.length - 1], idle = A.idle ? A.idle.frames[0] : dead.length ? last : 0;
  return rows.map(R => { const N = R.ix.length, keep = last == null || last === idle ? [idle] : [idle, last], bx = new Uint8Array(N * 4), ix = new Int32Array(N), map = new Uint8Array(N), at = {}, c = document.createElement('canvas'); let w = 0, h = 1;
    for (const q of keep) { at[q] = w; w += R.bx[q * 4 + 2]; h = Math.max(h, R.bx[q * 4 + 3]); } c.width = w; c.height = h; const g = c.getContext('2d');
    for (const q of keep) { const bw = R.bx[q * 4 + 2], bh = R.bx[q * 4 + 3]; g.drawImage(R, R.ix[q], 0, bw, bh, at[q], 0, bw, bh); }
    for (let q = 0; q < N; q++) { const o = map[q] = dead.includes(q) ? last : idle; ix[q] = at[o]; bx.set(R.bx.subarray(o * 4, o * 4 + 4), q * 4); }
    c.ix = ix; c.bx = bx; c.map = map; return c; });
}
const bsShut = im => ({ naturalWidth: im.naturalWidth || im.width, naturalHeight: im.naturalHeight || im.height, width: im.width, height: im.height, packed: true });
/* a species' rows in another colour (b2TintSheet, src/bestiary2.js): a small sheet as a whole, a packed one row by row */
function bsTintAs(id, k, tint) {
  if (BSI[k].packed) { BSI[id] = bsShut(BSI[k]); BSR[id] = BSR[k].map(r => { const c = b2TintSheet(r, tint); c.ix = r.ix; c.bx = r.bx; return c; }); }
  else { BSI[id] = b2TintSheet(BSI[k], tint); BSR[id] = bsRows(BSI[id]); }
}
/* one cell out of a species' rows (or its mask's), at ox, oy, as if the whole frame were drawn there */
function bsPart(g, row, col, ox, oy) {
  const F = BESTIARY.frame; if (!row.ix) { g.drawImage(row, col * F.width, 0, F.width, F.height, ox, oy, F.width, F.height); return; }
  const [x, y, w, h] = row.bx.subarray(col * 4, col * 4 + 4); g.drawImage(row, row.ix[col], 0, w, h, ox + x, oy + y, w, h);
}
/* ... on a frame of its own: what is drawn at another size is resampled from the whole frame, so its edges stay as they were */
let bsFullC = null;
function bsFull(img, col, ox, oy) {
  const F = BESTIARY.frame, c = bsFullC || (bsFullC = document.createElement('canvas')); if (c.width !== F.width) { c.width = F.width; c.height = F.height; }
  const g = c.getContext('2d'); g.clearRect(0, 0, F.width, F.height); if (col == null) g.drawImage(img, ox, oy); else bsPart(g, img, col, 0, 0); return c;
}
function bsSync(k) { for (const a in BALIAS) if (BALIAS[a] === k) { if (BSR[k]) BSR[a] = BSR[k]; if (BSI[k]) BSI[a] = BSI[k]; if (BSM[k]) BSM[a] = BSM[k]; } }   // a variant shares its base's decoded sheet rows, sheet and mask
function bsLoad(k) {
  if (BALIAS[k]) { bsLoad(BALIAS[k]); bsSync(BALIAS[k]); return; }
  if (BSL[k] || !BESTIARY.src[k]) return; BSL[k] = 1;
  BSU[k] = performance.now(); const box = bsBoxes(k), src = BESTIARY.src[k], msk = BESTIARY.mask && BESTIARY.mask[k], lost = what => () => { BSF[k] = 1; console.warn('bestiary ' + what + ' failed to load:', k); };
  if (box) {
    /* one of the two pictures, from whichever way brings it first; the other way's is thrown away */
    const one = u => { let done = false; const cut = im => { if (done) { if (im.close) im.close(); return new Promise(() => { }); } done = true; const shut = bsShut(im); return bsPack(im, box, k).then(R => [R, shut]); };
      return new Promise((ok, no) => { bsPixels(u).then(cut).then(ok, no); now.push(() => bsImg(u).then(cut).then(ok, () => { })); }); }, now = [];
    const art = one(src), mask = msk ? one(msk) : null, put = ([R, shut]) => { BSR[k] = R; BSI[k] = shut; BSWANT.delete(k); delete BSNOW[k]; bsSync(k); }, putM = ([M]) => { BSM[k] = M; bsSync(k); };
    BSNOW[k] = () => now.forEach(f => f());
    if (BSR[k]) Promise.all([art, mask]).then(([a, M]) => { put(a); if (M) putM(M); }).catch(lost('sheet'));   // back again: sheet and mask together, or the new cells would take their colours from the mask of the kept ones
    else { art.then(put).catch(lost('sheet')); if (mask) mask.then(putM).catch(lost('mask')); }
    return; }
  const im = SF_ART.img(src); im.onload = () => { BSR[k] = bsRows(im); BSI[k] = im; bsSync(k); }; im.onerror = lost('sheet');
  if (msk) { const mk = SF_ART.img(msk); mk.onload = () => { BSM[k] = mk; bsSync(k); }; mk.onerror = lost('mask'); }
}
/* packed page: a creature whose sheet (or colour mask) is still on its way over the network is its shadow for that moment, never older art or the wrong colour; one that is lost for good falls back as before */
const BSF = {}, bsComing = t => { if (!SF_ART.remote) return false; const k = BALIAS[t] || t; return !!(BESTIARY.src[k] && BSL[k] && !BSF[k] && (!BSI[k] || (BESTIARY.mask && BESTIARY.mask[k] && !BSM[k]))); };
const bsWarm = t => { if (!SF_ART.remote) return; const k = BALIAS[t] || t; if (BESTIARY.src[k] && !BSL[k]) { SF_ART.warm(BESTIARY.src[k]); if (BESTIARY.mask) SF_ART.warm(BESTIARY.mask[k]); } };   // it came into range: fetch, decode only when it is on the screen
for (const k in BESTIARY.src) if (!(BMOB[k] && BMOB[k].layout)) SF_ART.whenQuiet(() => bsLoad(k));
const BA = BESTIARY.animations, BWALK = BA.walk.durationMs.reduce((a, b) => a + b, 0);
/* creatures from bestiary v1.2.0 on (Ludo model + clips, rendered in Blender) carry their own layout: more frames per animation, a hit
   reaction and a death whose last frame is the corpse. Their walk advances with the distance actually moved (walk.strideTiles = tiles per
   cycle), so the feet never slide whatever the speed. Colour variants recolour the R-masked pixels (skin) of a cached copy, keeping the
   painted light and shade (luminance-preserving, like the equipment masks); the mask never changes the leather, metal or eyes. */
/* war mode for anyone: the player's toggle; a creature or townsperson is in its combat stance while it is engaged */
function warOf(e) { if (!e) return false; if (e === P) return !!P.war; if (e.kind === 'mon') return !!(e.target && e.state !== 'return' && e.state !== 'idle' && alive(e)); return !!e.foe; }
const bsLayout = t => (BMOB[t] && BMOB[t].layout) || null;
const bsTone = (c, t) => t > 1 ? c + (255 - c) * Math.min(1, (t - 1) * .55) : c * t;
function bsVariantOf(e) { const hue = e.hue && SF_RAREHUES.ok(e.type || e.mon, e.hue) ? e.hue : null; if (hue) return 'h:' + hue;   // owner 12-19: a rare coat is a variant of its own, never one of the ordinary coats
  const md = MON[e.type || e.mon]; if (md && md.bsVari != null) return md.bsVari; const vs = BMOB[e.type || e.mon] && BMOB[e.type || e.mon].variants; if (!vs || vs.length < 2) return 0; if (e.vari == null) e.vari = (SF_RAREHUES.coatOk(e.coat) ? e.coat : SF_RAREHUES.coatOf(e.id)) % vs.length; return e.vari; }
/* Colour variants recolour the R-masked pixels one 160 px cell at a time, the first time that cell is drawn (a small LRU of cells), so a variant
   costs a few cells of memory rather than a second copy of a 28 MB sheet. The mean luminance of the masked pixels is measured once per species,
   at embed time (BESTIARY.maskRef); a sheet embedded without it is measured here the first time. */
const BSC = new Map(), BSREF = {};
/* a variant's record: one of the species' ordinary coats (an index), or a rare coat ('h:<hue>', shared/rarehues.js), painted in its colour */
const bsSpirit = v => { const [, c, a] = v.split(':'); return { id: v, primary: c, rare: 1, a: +a }; };   // 's:#rrggbb:alpha', a conjured elemental (src/magic.js SUMMON_ART)
const bsVr = (type, v) => typeof v === 'string' && v.startsWith('s:') ? bsSpirit(v) : typeof v === 'string' ? (v.startsWith('h:') && SF_RAREHUES.colour(v.slice(2)) ? { id: v, primary: SF_RAREHUES.colour(v.slice(2)), rare: 1, a: SF_RAREHUES.alpha(v.slice(2)) } : null) : v && BMOB[type] && BMOB[type].variants ? BMOB[type].variants[v] : null;
const bsAlpha = vr => !vr ? 1 : vr.a != null ? vr.a : (cmMat(vr.id) || {}).a || 1;   // how solid a variant is drawn: a rare coat's own, else its material's
function bsRef(type) {
  type = BALIAS[type] || type;
  if (BSREF[type] != null) return BSREF[type];
  const pre = BESTIARY.maskRef && BESTIARY.maskRef[type]; if (pre != null) return (BSREF[type] = pre);   // measured by tools/embed_bestiary.py: no 28 MB read-back stall
  const im = BSI[type], w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(BSM[type], 0, 0); const M = g.getImageData(0, 0, w, h).data; g.clearRect(0, 0, w, h); g.drawImage(im, 0, 0); const A = g.getImageData(0, 0, w, h).data;
  let ls = 0, lw = 0; for (let i = 0; i < A.length; i += 4) { if (!A[i + 3] || !M[i]) continue; const wp = M[i] / 255; ls += (.299 * A[i] + .587 * A[i + 1] + .114 * A[i + 2]) * wp; lw += wp; }
  c.width = c.height = 1; return (BSREF[type] = lw ? ls / lw : 128);
}
function bsCell(type, v, row, col) {
  const key = type + '#' + v + '#' + row + '#' + col; let c = BSC.get(key); if (c) { BSC.delete(key); BSC.set(key, c); return c; }
  const F = BESTIARY.frame, W = F.width, H = F.height, vr = bsVr(type, v), mk = BSM[type], ref = mk ? bsRef(type) : 0, Pc = [1, 3, 5].map(j => parseInt(vr.primary.slice(j, j + 2), 16));
  const R0 = BSR[type][row], [ox, oy, w, h] = R0.ix ? R0.bx.subarray(col * 4, col * 4 + 4) : [0, 0, W, H];   // only the painted part (c.ox, c.oy: where it sits in the frame)
  c = document.createElement('canvas'); c.width = w; c.height = h; c.ox = ox; c.oy = oy; const g = c.getContext('2d', { willReadFrequently: true });
  let M = null; if (mk) { if (mk[row]) bsPart(g, mk[row], col, -ox, -oy); else g.drawImage(mk, col * W, row * H, W, H, 0, 0, W, H); M = g.getImageData(0, 0, w, h).data; g.clearRect(0, 0, w, h); }
  bsPart(g, R0, col, -ox, -oy); const d = g.getImageData(0, 0, w, h), A = d.data;
  let rf = ref; if (!M) { let ls = 0, n = 0; for (let i = 0; i < A.length; i += 4) if (A[i + 3] > 128) { ls += .299 * A[i] + .587 * A[i + 1] + .114 * A[i + 2]; n++; } rf = n ? ls / n : 128; }   // a sheet with no colour mask (a rare coat only): the whole body, by this cell's own mean
  const mt = cmMat(vr.id), gl = mt && mt.gloss || 1, Sc = mt && mt.shade ? [1, 3, 5].map(j => parseInt(mt.shade.slice(j, j + 2), 16)) : null;   // a painted boss's material (src/creature-motion.js CMAT): deeper shadows of their own colour
  for (let i = 0; i < A.length; i += 4) { if (!A[i + 3] || (M && !M[i])) continue; const wp = M ? M[i] / 255 : .72; let t = (.299 * A[i] + .587 * A[i + 1] + .114 * A[i + 2]) / rf; if (gl !== 1) t = Math.pow(t, gl);
    if (Sc && t < 1) { const k = Math.sqrt(t); for (let j = 0; j < 3; j++) A[i + j] = A[i + j] * (1 - wp) + (Sc[j] + (Pc[j] - Sc[j]) * t) * k * wp; }
    else for (let j = 0; j < 3; j++) A[i + j] = A[i + j] * (1 - wp) + bsTone(Pc[j], t) * wp; }
  g.putImageData(d, 0, 0); BSC.set(key, c); if (BSC.size > 500) BSC.delete(BSC.keys().next().value); return c;
}
/* A creature drawn larger or smaller than its art (artScale: the great bosses at up to 2.3, the lesser wolves at .86) was stretched pixel by
   pixel on every draw, which leaves blocks of uneven size on a big body and drops pixels on a small one. Each cell is now resampled once to
   the size it is drawn at (smooth, then its inner detail sharpened again; edges keep their own softness) and kept in a cache bounded by
   memory, oldest out first. A phone on low detail (src/detail.js) skips the sharpening, which is the only read-back. */
const BSS = new Map(), BSSM = { bytes: 0, max: Math.min(innerWidth, innerHeight) < 600 ? 16e6 : 40e6 };
/* a coloured creature whose colour mask is still loading: it is drawn in its plain colours until then */
const bsPlain = (type, vr) => { const k = BALIAS[type] || type; return !!(vr && vr.primary && !vr.rare && !BSM[type] && BESTIARY.mask && BESTIARY.mask[k] && !BSF[k]); };
/* where a cell's creature is in its frame (its first and last painted column and row), read once per cell of a species' sheet */
const BSBX = new Map();
function bsBox(type, row, col) {
  type = BALIAS[type] || type; const key = type + '#' + row + '#' + col; let b = BSBX.get(key); if (b) return b;
  const R0 = BSR[type][row]; if (R0.ix) { const [x, y, w, h] = R0.bx.subarray(col * 4, col * 4 + 4); BSBX.set(key, b = [x, y, x + w - 1, y + h - 1]); return b; }
  const F = BESTIARY.frame, W = F.width, H = F.height, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(BSR[type][row], col * W, 0, W, H, 0, 0, W, H); const A = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (A[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  b = x1 < 0 ? [0, 0, 0, 0] : [x0, y0, x1, y1]; BSBX.set(key, b); return b;
}
/* Only the part of the frame the creature fills is kept (most of a cell is empty): a phone's 16 MB held 110 whole cells, too few for a mixed
   crowd, so every frame made the same cells again. c.ox, c.oy: where the kept part sits in the full cell. whole: keep the full cell (cmDraw). */
function bsScaled(type, v, row, col, dw, dh, whole) {
  const key = type + '#' + v + '#' + row + '#' + col + '#' + dw + 'x' + dh + (whole ? 'w' : ''); let c = BSS.get(key); if (c) { BSS.delete(key); BSS.set(key, c); return c; }
  const F = BESTIARY.frame, vr = bsVr(type, v), low = typeof detlMode === 'function' && (detlMode() === 'low' || DETL.lv >= 2);
  let ox = 0, oy = 0, w = dw, h = dh;
  if (!whole) { const b = bsBox(type, row, col), k = dw / F.width, m = Math.ceil(2 * k) + 2; ox = Math.max(0, Math.floor(b[0] * k) - m); oy = Math.max(0, Math.floor(b[1] * k) - m); w = Math.min(dw, Math.ceil((b[2] + 1) * k) + m) - ox; h = Math.min(dh, Math.ceil((b[3] + 1) * k) + m) - oy; }   // the smoothing reaches two source pixels out
  c = document.createElement('canvas'); c.width = w; c.height = h; c.ox = ox; c.oy = oy; const g = c.getContext('2d', low ? undefined : { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (vr && vr.primary && (BSM[type] || vr.rare) && BSI[type]) { const q = bsCell(type, v, row, col); g.drawImage(bsFull(q, null, q.ox, q.oy), 0, 0, F.width, F.height, -ox, -oy, dw, dh); }
  else g.drawImage(bsFull(BSR[type][row], col), 0, 0, F.width, F.height, -ox, -oy, dw, dh);
  if (!low) { const d = g.getImageData(0, 0, w, h), A = d.data, B = new Uint8ClampedArray(A), w4 = w * 4, k = dw > F.width ? .9 : .45;
    for (let y = 1; y < h - 1; y++) for (let i = y * w4 + 4, e = (y + 1) * w4 - 4; i < e; i += 4) { if (B[i + 3] < 200 || B[i - 1] < 200 || B[i + 7] < 200 || B[i + 3 - w4] < 200 || B[i + 3 + w4] < 200) continue;
      for (let j = 0; j < 3; j++) A[i + j] = B[i + j] + (B[i + j] - (B[i + j - 4] + B[i + j + 4] + B[i + j - w4] + B[i + j + w4]) / 4) * k; }
    g.putImageData(d, 0, 0); }
  if (bsPlain(type, vr)) return c;   // drawn plain for now, never kept that way
  BSS.set(key, c); BSSM.bytes += w * h * 4;
  while (BSSM.bytes > BSSM.max && BSS.size > 1) { const k0 = BSS.keys().next().value, c0 = BSS.get(k0); BSSM.bytes -= c0.width * c0.height * 4; BSS.delete(k0); }
  return c;
}
/* where one cell of a species' sheet is drawn from, at the size asked for: [image, x of the part kept, its offset in the cell (x, y), its size]; recoloured by the variant when it has one.
   Made once for each cell and kept with its picture: this runs for every creature in every frame, and a fresh list each time cost a phone more than the drawing */
function bsSrc(type, v, row, col, dw, dh, whole) {
  const F = BESTIARY.frame, vr = bsVr(type, v), R0 = BSR[type][row]; BSU[BALIAS[type] || type] = bsNow; if (R0.map) { col = R0.map[col]; bsUrgent(type); }
  if (dw !== F.width || dh !== F.height) { const c = bsScaled(type, v, row, col, dw, dh, whole); return c.at || (c.at = [c, 0, c.ox, c.oy, c.width, c.height]); }
  if (vr && vr.primary && (BSM[type] || vr.rare) && BSI[type]) { const c = bsCell(type, v, row, col); return c.at || (c.at = [c, 0, c.ox, c.oy, c.width, c.height]); }
  if (R0.ix) { const at = R0.at || (R0.at = []), q = col * 4, B = R0.bx; return at[col] || (at[col] = [R0, R0.ix[col], B[q], B[q + 1], B[q + 2], B[q + 3]]); }
  return [BSR[type][row], col * F.width, 0, 0, dw, dh];
}
function bsBlit(g, type, v, row, col, dx, dy, dw, dh) {   // one cell of a species' sheet, recoloured by the variant when it has one
  const vr = bsVr(type, v), src = bsSrc(type, v, row, col, dw, dh), al = bsAlpha(vr);
  const a0 = g.globalAlpha; if (al < 1) g.globalAlpha = a0 * al;   // owner 12-19: the ultra-rare spectral coat is half see-through
  g.drawImage(src[0], src[1], 0, src[4], src[5], dx + src[2], dy + src[3], src[4], src[5]);
  g.globalAlpha = a0;
}
function bsTimed(an, ms, hold) { let f = 0; for (; f < an.frames.length - 1; f++) { if (ms < an.durationMs[f]) break; ms -= an.durationMs[f]; } return hold || ms < an.durationMs[f] ? an.frames[f] : null; }
function bsLayoutPose(e, L) {
  const A = L.animations, row = e.sect || 0, at = A.attack;
  if (at && e.state === 'tele') { const d = MON[e.type], tt = (e.mode === 'r2' && d.ranged2 ? d.ranged2.tele : d.tele) || .6, pre = at.frames.slice(0, at.contactIndex), p = cl((GT - e.st) / tt, 0, .999);
    return { row: e.atkSt === e.st ? e.atkRow : row, col: pre[Math.floor(p * pre.length)], ph: 'windup' }; }
  if (at && e.impactT != null) { let ms = (GT - e.impactT) * 1000; for (let i = at.contactIndex; i < at.frames.length; i++) { if (ms < at.durationMs[i]) return { row: e.atkRow ?? row, col: at.frames[i], ph: i === at.contactIndex ? 'impact' : 'recover' }; ms -= at.durationMs[i]; } }
  if (A.hit && e.hitT != null) { const c = bsTimed(A.hit, (GT - e.hitT) * 1000); if (c != null) return { row, col: c, ph: 'hit' }; }
  const war = warOf(e);                                                                  // engaged: the stance clips when the pack has them (ready / stancewalk), else idle and walk
  if (A.walk && e.speed > .3) { const run = A.run && (e.run ?? e.speed > 3.5), w = run ? A.run : (war && A.stancewalk) || A.walk, n = w.frames.length;
    const f = w.strideTiles ? Math.floor((((e._wd || 0) / w.strideTiles) % 1) * n) % n : Math.floor(((GT * 1000 + (e.id || 0) * 37) % w.durationMs.reduce((a, b) => a + b, 0)) / (w.durationMs[0] || 100)) % n;
    return { row, col: w.frames[f], ph: run ? 'run' : 'walk', step: f }; }
  const I = (war && (A.stance || A.ready)) || A.idle || { frames: [0], durationMs: [1000] }, tot = I.durationMs.reduce((a, b) => a + b, 0);
  const q = cmIdle(I, (GT * 1000 + (e.id || 0) * 53) % tot);   // the frame, and how far it has melted into the next (src/creature-motion.js)
  return { row, col: q.col, nx: q.nx, mix: q.mix, ph: war && I !== A.idle ? 'stance' : 'idle' };
}
function bestiaryPose(e) { return cmTurn(e, bestiaryPose0(e)); }   // a creature turns through the facings between (src/creature-motion.js)
function bestiaryPose0(e) {
  const L = bsLayout(e.type);
  if (L) { if (e._wx != null) e._wd = (e._wd || 0) + cmStride(e, L, Math.min(1, Math.hypot(e.x - e._wx, e.y - e._wy))); e._wx = e.x; e._wy = e.y;   // distance walked, for stride-locked walks (a charge keeps a pace its legs can have: src/creature-motion.js)
    return bsLayoutPose(e, L); }
  const atk = BA.attack, ci = atk.contactIndex, row = e.sect || 0;
  if (e.state === 'tele') return { row: e.atkSt === e.st ? e.atkRow : row, col: atk.frames[ci - 1], ph: 'windup' };
  if (e.impactT != null) { let ms = (GT - e.impactT) * 1000; for (let i = ci; i < atk.frames.length; i++) { if (ms < atk.durationMs[i]) return { row: e.atkRow ?? row, col: atk.frames[i], ph: i === ci ? 'impact' : 'recover' }; ms -= atk.durationMs[i]; } }
  return cmPose(e, row);   // walking and standing: src/creature-motion.js (steps follow the ground covered; a standing creature breathes)
}
function drawBestiary(g, e, x, y) {
  if (!BSR[e.type]) return false; const F = BESTIARY.frame, s = MON[e.type].artScale || 1;
  const p = bestiaryPose(e); e.pose = p;
  g.imageSmoothingEnabled = false;
  if (!cmDraw(g, e, p, x, y, s)) bsBlit(g, e.type, bsVariantOf(e), p.row, p.col, Math.round(x - F.pivot[0] * s), Math.round(y - F.pivot[1] * s), Math.round(F.width * s), Math.round(F.height * s));
  if (e.rooted > GT && !VFX.stateReady(e)) { g.fillStyle = 'rgba(120,90,50,.6)'; g.fillRect(x - 12, y - 4, 24, 4); }
  return true;
}
/* a layout creature's remains: its death animation from the moment it fell, then the settled last frame (the corpse) */
/* the sheet a body is drawn from: the creature's own, or the death strip of the art it wears (a recoloured variant tints a copy) */
function bsDeadKey(id) {
  if (bsLayout(id)) return id;
  const md = MON[id], base = BMOB[id + '~dead'] ? id : md && (md.deathOf || md.art), k = base + '~dead'; if (!BMOB[k]) return id;
  if (base === id || !md.tint) { bsLoad(k); return k; }
  const own = id + '~dead'; if (BSI[own]) return own;
  bsLoad(k); if (!BSI[k]) return k;
  bsTintAs(own, k, md.tint); BMOB[own] = BMOB[k]; BSL[own] = 1; return own;
}
function drawBestiaryCorpse(g, e, x, y) {
  const key = bsDeadKey(e.mon); bsLoad(key);
  const L = bsLayout(key), D = L && L.animations.death; if (!D || !BSR[key]) return false; const F = BESTIARY.frame, s = MON[e.mon].artScale || 1;
  const col = bsTimed(D, (GT - (e.t0 || 0)) * 1000, true); g.imageSmoothingEnabled = false;
  bsBlit(g, key, bsVariantOf(e), e.sect || 0, col, Math.round(x - F.pivot[0] * s), Math.round(y - F.pivot[1] * s), Math.round(F.width * s), Math.round(F.height * s));
  if (e.cont && (e.cont.items.length || e.full)) { const tw = (Math.sin(GT * 5 + e.x) + 1) / 2; g.fillStyle = `rgba(255,224,120,${.4 + .6 * tw})`; g.fillRect(Math.round(x + 9), Math.round(y - 12), 2, 2); }
  return true;
}
/* what is far away is let go (phone memory pass, 2026-12-24). Once a second everything near the screen (well past its edge, a few seconds' walk)
   says which species it needs: those are loaded before they are seen and kept. Past a budget the species nobody near has needed for half a
   minute go, the longest unused first; they come back the same way. A body, a mount and its rider's half count like the creature. */
const bsBytes = k => [BSR[k], BSM[k]].reduce((n, R) => n + (Array.isArray(R) ? R.reduce((a, c) => a + c.width * c.height * 4, 0) : 0), 0);
function bsNeed(t) { const k = BALIAS[t] || t; if (k.endsWith('~dead')) { if (BSI[k]) BSU[k] = bsNow; return; } if (!BESTIARY.src[k] || !bsLayout(k)) return; BSU[k] = bsNow; if (!BSL[k]) bsLoad(k); }
function bsDrop(k) {
  const all = [BSR[k], BSM[k]].filter(Array.isArray).flat(), as = [k, ...Object.keys(BALIAS).filter(a => BALIAS[a] === k)], own = !BESTIARY.src[k];   // own: a recoloured death strip, made again from its base
  const R = own ? null : bsStub(k, BSR[k]), M = R && BSM[k] ? bsStub(k, BSM[k]) : null;
  for (const a of as) if (R) { BSR[a] = R; if (M) BSM[a] = M; } else { delete BSR[a]; delete BSI[a]; } delete BSL[k]; delete BSU[k]; BSMEM.gone++;
  setTimeout(() => { for (const c of all) c.width = c.height = 0; }, 0);   // emptied after this frame's drawing: Safari frees a canvas late otherwise
}
function artNear() {
  bsNow = performance.now(); if (bsNow < BSMEM.next || !P) return; BSMEM.next = bsNow + 1000;
  const x0 = CAM.x - 500, y0 = CAM.y - 400, x1 = CAM.x + LB.width + 500, y1 = CAM.y + LB.height + 500;
  for (const e of ents) { if (e.gone || !(e === P || e.type || e.mon || e.mount || e.form || e.actorId || e.kind === 'remote')) continue; const [x, y] = pxOf(e.x, e.y); if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (e.kind === 'corpse') { if (e.mon) bsNeed(BMOB[e.mon + '~dead'] ? e.mon + '~dead' : e.mon); } else if ((e.kind === 'mon' || e.kind === 'pet') && e.type) bsNeed(e.type);
    const m = e === P ? P.mount && P.mount.type : e.mount; if (typeof m === 'string') { bsNeed(m); if (RIDE_ART.over[m]) bsNeed(RIDE_ART.over[m]); } if (typeof e.form === 'string') bsNeed(e.form);
    if (typeof n3Near === 'function') n3Near(e); }
  if (P.mount && P.mount.type) { bsNeed(P.mount.type); if (RIDE_ART.over[P.mount.type]) bsNeed(RIDE_ART.over[P.mount.type]); } if (P.mg && P.mg.form) bsNeed(P.mg.form.type);
  let sum = 0; const old = []; for (const k in BSR) { if (BALIAS[k]) continue; const n = bsBytes(k); if (!n || !(bsLayout(k) || BESTIARY.src[k])) continue; if (!BSR[k][0].ix || BSR[k][0].map || (BESTIARY.mask && BESTIARY.mask[k] && !BSM[k])) continue; sum += n; if (bsNow - (BSU[k] || 0) > BSMEM.idle && (BESTIARY.src[k] || k.endsWith('~dead'))) old.push([BSU[k] || 0, k, n]); }
  old.sort((a, b) => a[0] - b[0]); for (const [, k, n] of old) { if (sum <= BSMEM.max) break; bsDrop(k); sum -= n; }
  h3Far();
}
/* the figure sheets the same way: every clip of every piece anybody ever wore stayed loaded (975 sheets, 90 MB before decoding, after seven
   minutes). Past H3FAR.max those that nobody near has worn for a minute and a half go; people coming near have theirs asked for again (n3Near, src/npc3d.js). The
   whole outfits' standing and walking sheets always stay: a person is drawn from them while the pieces load. */
const H3FAR = { max: (() => { try { return matchMedia('(pointer:coarse)').matches ? 600 : 1400; } catch (_) { return 700; } })(), idle: 90000, gone: 0 };
/* your own sheets for what you do now (at peace: standing, walking, running; at war: those of war) stay open and are not counted in the budget of
   figcuts.js. All your clips together are more than that whole budget on a phone, so they were closed and unpacked again without end */
function h3Keep() {
  FIG.own = 0; if (!H3.mine || !P || P.ghost) return; const set = new Set(P.war ? ['WarIdle', 'WarWalk', 'WarRun', 'Hit', H3.atk] : ['Idle', 'Walk', 'Run']); if (H3.last) set.add(H3.last);
  for (const j of new Set(H3.mine[1])) if (j && j !== H3.spare) for (const c of set) { const s = H3.img[H3.mine[0] + '/' + j + '/' + c]; if (!s) continue; s.t = bsNow; if (s.rows) FIG.own += s.c.width * s.c.height; else figSoon(s, false, true); }
}
function h3Far() {
  if (H3.mine) for (const j of H3.mine[1]) for (const c of (j && HERO3D.have[H3.mine[0]][j]) || []) if (!H3_WORKC.includes(c)) H3.use[H3.mine[0] + '/' + j + '/' + c] = bsNow;   // your own: never
  h3Keep(); figTidy(bsNow); const ks = Object.keys(H3.img); let over = ks.length - H3FAR.max; if (over <= 0) return;
  for (const [t, k] of ks.map(k => [H3.use[k] || 0, k]).sort((a, b) => a[0] - b[0])) { if (over <= 0 || bsNow - t < H3FAR.idle) break; if (/\/outfit_.*\/(Idle|Walk)$/.test(k)) continue; H3.img[k].close(); delete H3.img[k]; delete H3.use[k]; H3FAR.gone++; over--; }
}
/* draws one actor and records its real height above the feet for its overhead name (e._nh, back-buffer px; rises fast, settles slowly) */
function drawEnt(e) {
  if (e.towing && typeof mynocTow === 'function') mynocTow(e, false);   // a towed cart behind its puller (not part of the puller's name height)
  const c0 = ctx; NPM.on = ctx === lbx; NPM.minY = Infinity; try { drawEnt0(e); } finally { NPM.on = false; ctx = c0; }
  e._npF = NPM.frame; if (NPM.minY === Infinity) return; if (e._flF === NPM.frame && e._nh) return;   // a knocked body keeps its name where it was (src/fightfeel.js)
  const h = cl(pxOf(e.x, e.y)[1] - CAM.y - NPM.minY, 6, 420); e._nh = e._nh ? e._nh + (h - e._nh) * (h > e._nh ? .5 : .08) : h;
}
/* the creature or person you are attacking (armed on it) gets a red outline around its sprite (v0.82); a target you only selected
   keeps the ground ring. The sprite is drawn into a scratch canvas with the back buffer's own transform, its silhouette is laid
   down in red one back-buffer pixel out in all eight directions, then the sprite goes on top. Overhead-name heights are still measured (offset back). */
const OUTL = { c: null, g: null, s: null, sg: null, ox: 0, oy: 0, W: 384, H: 384, col: '#ff2a1a', k: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] };
function attackOutlined(e) { return !!P && P.armed && (P.armT || P.sel) === e && e !== P && !P.ghost && !e.gone; }
function olBegin(g0, x, y) {
  const O = OUTL; if (!O.c) { O.c = document.createElement('canvas'); O.c.width = O.W; O.c.height = O.H; O.g = O.c.getContext('2d'); O.s = document.createElement('canvas'); O.s.width = O.W; O.s.height = O.H; O.sg = O.s.getContext('2d');
    O.g.drawImage = function () { if (NPM.on) npTrack(this, arguments); return npDraw.apply(this, arguments); }; }   // name heights keep tracking inside the scratch canvas
  const m = g0.getTransform(), fx = m.a * x + m.c * y + m.e, fy = m.b * x + m.d * y + m.f; O.ox = Math.round(fx - O.W / 2); O.oy = Math.round(fy - O.H * .83);
  const g = O.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, O.W, O.H);
  g.setTransform(m.a, m.b, m.c, m.d, m.e - O.ox, m.f - O.oy); g.globalAlpha = g0.globalAlpha; g.imageSmoothingEnabled = false; O.my = NPM.minY; NPM.minY = Infinity; return g;
}
function olEnd(g0, bare, flash) {   // bare: no outline, only the sprite; flash: 0-1, the sprite whitened for the instant a blow lands (src/fightfeel.js)
  const O = OUTL, s = O.sg; O.g.setTransform(1, 0, 0, 1, 0, 0);
  if (flash > 0) { O.g.globalCompositeOperation = 'source-atop'; O.g.globalAlpha = Math.min(1, flash); O.g.fillStyle = '#fff6e0'; O.g.fillRect(0, 0, O.W, O.H); O.g.globalAlpha = 1; O.g.globalCompositeOperation = 'source-over'; }
  if (bare) { g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.globalAlpha = 1; g0.imageSmoothingEnabled = false; npDraw.call(g0, O.c, O.ox, O.oy); g0.restore(); NPM.minY = Math.min(O.my, NPM.minY === Infinity ? Infinity : NPM.minY + O.oy); return; }
  s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, O.W, O.H); s.drawImage(O.c, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = O.col; s.fillRect(0, 0, O.W, O.H); s.globalCompositeOperation = 'source-over';
  g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.globalAlpha = 1; g0.imageSmoothingEnabled = false;
  for (const [dx, dy] of OUTL.k) npDraw.call(g0, O.s, O.ox + dx, O.oy + dy);
  npDraw.call(g0, O.c, O.ox, O.oy); g0.restore();
  NPM.minY = Math.min(O.my, NPM.minY === Infinity ? Infinity : NPM.minY + O.oy);
}
function drawEnt0(e) {
  let x = SX(e.x, e.y), y = SY(e.x, e.y); let g = ctx; g.save(); const g0 = g;
  const fly = e.kind === 'mon' && e.flyT !== undefined || e.aloft ? drgOffset(e) : null; if (fly) { x += fly.ox; y += fly.oy; }   // a dragon in the air: over its circle, its shadow below (src/dragons.js)
  if (e.hidden && e === P) g.globalAlpha = .45;
  const big = (e.kind === 'mon' || e.kind === 'pet') && e.type ? MON[e.type].size : 1;
  DAYL.shadow(g, x, y, big); if (fly) y -= fly.up;
  if (e.kind === 'mon' && e.state === 'tele' && e.mode === 'breath') { if (e.aim) drgDrawTele(g, e); }
  else if (e.kind === 'mon' && e.state === 'tele') { const d = MON[e.type], tt = e.mode === 'r2' ? d.ranged2.tele : d.tele, p = cl((GT - e.st) / tt, 0, 1); g.strokeStyle = `rgba(255,60,40,${.5 + p * .5})`; g.lineWidth = 2;
    if ((e.mode === 'shot' || e.mode === 'r2') && e.aim) { const ax = SX(e.aim.x, e.aim.y), ay = SY(e.aim.x, e.aim.y); g.beginPath(); g.ellipse(ax, ay, 26, 13, 0, 0, 7); g.stroke(); g.fillStyle = `rgba(255,60,40,${p * .35})`; g.beginPath(); g.ellipse(ax, ay, 26 * p, 13 * p, 0, 0, 7); g.fill(); }
    else { const rr = (e.mode === 'aoe' ? d.aoe : d.reach) * HW * 1.2; g.beginPath(); g.ellipse(x, y, rr, rr / 2, 0, 0, 7); g.stroke(); g.fillStyle = `rgba(255,60,40,${p * .25})`; g.beginPath(); g.ellipse(x, y, rr * p, rr * p / 2, 0, 0, 7); g.fill(); } }
  if (e.ward > 0 && !VFX.stateReady(e)) { g.strokeStyle = 'rgba(255,220,120,.8)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y - 20 * big, 22 * big, 30 * big, 0, 0, 7); g.stroke(); }
  if (e.kind === 'pet') { g.strokeStyle = '#5aa8ff'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 14 * big, 7 * big, 0, 0, 7); g.stroke(); }
  if (P.sel === e && !P.ghost) { g.strokeStyle = relColor(e); g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 20 * big, 10 * big, 0, 0, 7); g.stroke(); }
  else if (!P.ghost && typeof tgtIsLast === 'function' && tgtIsLast(e)) { g.save(); g.strokeStyle = relColor(e); g.globalAlpha = .7; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.ellipse(x, y, 20 * big, 10 * big, 0, 0, 7); g.stroke(); g.restore(); }   // controls C8: your last target, a dashed ring
  const fp = FEEL.pose(e), fla = fp && ctx === lbx && big <= 3 ? fp.flash : 0; if (fp) { FEEL.apply(g, fp, x, y); e._flF = NPM.frame; }   // the weight of a blow: knocked, stepping in, giving under it (src/fightfeel.js); the shadow and the rings stay
  const ol = attackOutlined(e) && ctx === lbx; if (ol || fla > 0) { g = ctx = olBegin(g0, x, y); }   // the attacked target: sprite into the scratch canvas (ctx too: some renderers draw on ctx)
  const rt = (e === P || e.kind === 'remote') && typeof rideTypeOf === 'function' ? rideTypeOf(e) : null, rs = rt ? rideSeat(g, e, rt, x, y) : null;   // UOR-5c: a rider: the horse, then the rider in its saddle (src/mounts.js)
  if ((e.kind === 'player' || e.kind === 'remote') && drawForm(g, e, x, y)) { }
  else if (drawGearActor(g, e, x, y)) { }                                            // layered equipment renderer (src/gear-render.js), when on
  else if (drawNpc3D(g, e, x, y)) { }                                               // NPCs, the hireling and human enemies on the 3D sprites (src/npc3d.js, v0.88)
  // a human whose 3D sheets are still loading (or off: ?hero3d=0, a page opened from disk) is drawn as just its shadow, never as an old sprite
  else if (e.kind === 'remote' || e.kind === 'ally' || e.kind === 'npc' || (e.kind === 'mon' && MON[e.type].scout)) { }
  else if (e.kind === 'player') drawPlayer3D(g, e, x, y);                              // the player: the 3D sheets (drawPlayer3D); nothing but the shadow until they load
  // creature art, best first: a decoded bestiary sheet, a legacy MON_SHEETS sheet, the scout tint, then procedural art.
  // A sheet that is still decoding (or failed to load) falls through, so a creature is never drawn invisible.
  else if ((e.kind === 'mon' || (e.kind === 'pet' && e.type)) && (BSL[e.type] || bsLoad(e.type), BSI[e.type] || bsUrgent(e.type)) && !bsComing(e.type) && drawBestiary(g, e, x, y)) { }
  else if ((e.kind === 'mon' || (e.kind === 'pet' && e.type)) && bsComing(e.type)) { }
  else if ((e.kind === 'mon' || (e.kind === 'pet' && e.type)) && MSI[e.type]) { const a0 = g.globalAlpha; g.globalAlpha = a0 * rareAlpha(e); drawSheet(g, e.type, e.sect, sheetFrame(e), x, y); g.globalAlpha = a0; }
  else if (e.kind === 'mon' || (e.kind === 'pet' && e.type)) { const s = beastSprite(e), a0 = g.globalAlpha; g.imageSmoothingEnabled = false; g.globalAlpha = a0 * rareAlpha(e); g.drawImage(s, Math.round(x - s.ox), Math.round(y - s.oy)); g.globalAlpha = a0; if (e.rooted > GT) { g.fillStyle = 'rgba(120,90,50,.6)'; g.fillRect(x - 12, y - 4, 24, 4); } }
  else if (e.summon) drawSummon(g, e, x, y);
  else if (e.kind === 'pet') { g.globalAlpha = .85; g.fillStyle = '#7ab060'; g.beginPath(); g.ellipse(x, y - 14, 8, 12, 0, 0, 7); g.fill(); g.fillStyle = '#c8e890'; g.fillRect(x - 4, y - 20, 2, 2); g.fillRect(x + 2, y - 20, 2, 2); g.strokeStyle = '#5a8a40'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, y - 24); g.lineTo(x - 10, y - 36); g.moveTo(x + 5, y - 24); g.lineTo(x + 9, y - 38); g.stroke(); }
  if (rs) rideSeatEnd(g, e, rs);
  if (ol || fla > 0) { ctx = lbx; olEnd(g0, !ol, fla); }
  if ((e === P || e.kind === 'remote') && typeof owStdDraw === 'function') owStdDraw(g0, e, x, y);   // BW-06: a town's standard over the bearer's shoulder
  if (e.ward > 0 || e.rooted > GT) VFX.state(g0, e, x, y, big);                       // a ward that stands, roots that hold
  g0.restore(); if (e.towing && typeof mynocTow === 'function') mynocTow(e, true);   // a towed cart in front of its puller (src/mynoc.js)
}
function drawCorpse(e) {   // a fresh body still carries its last blow: knocked along it, lit by it (src/fightfeel.js)
  if (!e.pile && !e.chestKey && !e.online && GT - (e.t0 || -9) < .4) FEEL.fell(e, corpseIsPerson(e) && !corpseIsScout(e));
  const fp = e._flC ? FEEL.corpse(e) : null; if (!fp) return drawCorpse0(e);
  const g = ctx; g.save(); g.translate(fp.dx, fp.dy); try { drawCorpse0(e); } finally { g.restore(); }
}
function drawCorpse0(e) {
  const g = ctx, x = SX(e.x, e.y), y = SY(e.x, e.y);
  if (!e.pile && !e.chestKey && !e._pxFell && !e.online && GT - (e.t0 || -9) < .4) VFX.fell(e, corpseIsPerson(e) && !corpseIsScout(e));   // dust, and a person's soul (online: the death event does it)
  if (!e.pile && !e.chestKey) drawBlood(g, e, x, y);                                // a pool under every body (src/corpses.js)
  if (corpseIsPerson(e) && drawHeroCorpse(g, e, x, y)) { corpseGlint(g, e, x, y); return; }   // the person themselves, lying down: their Death clip's last frame
  if (e.gear && drawGearCorpse(e)) return;                                           // the owner's last appearance (src/gear-render.js)
  if (e.mon && (drawBestiaryCorpse(g, e, x, y) || bsComing(e.mon))) return;
  if (e.mon && MSI[e.mon]) { drawSheet(g, e.mon, e.sect, GT - (e.t0 || 0) < .3 ? 6 : 7, x, y); if (e.cont && (e.cont.items.length || e.full)) { const tw = (Math.sin(GT * 5 + e.x) + 1) / 2; g.fillStyle = `rgba(255,224,120,${.4 + .6 * tw})`; g.fillRect(Math.round(x + 9), Math.round(y - 12), 2, 2); } return; }
  if (e.mon) { const s = Math.max(.8, Math.min(2, MON[e.mon].size || 1)), px = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x + a * s), Math.round(y + b * s), Math.ceil(w * s), Math.ceil(h * s)); };
    g.fillStyle = 'rgba(110,10,10,.4)'; g.beginPath(); g.ellipse(x, y, 13 * s, 5 * s, 0, 0, 7); g.fill();
    const B = '#e8e0c8', D = '#9a9078', K = '#2a2018';
    for (let k = -5; k <= 5; k++) { px(k - 1, -1 - Math.round(k * .45), 2, 2, B); px(k - 1, -2 + Math.round(k * .45), 2, 2, B); }
    px(-7, -4, 2, 2, B); px(4, -5, 2, 2, B); px(-7, 1, 2, 2, B); px(4, 2, 2, 2, B);
    px(-3, -10, 7, 5, B); px(-2, -11, 5, 1, B); px(-2, -5, 5, 2, D); px(-2, -8, 2, 2, K); px(1, -8, 2, 2, K); px(0, -5, 1, 1, K);
    if (e.cont && (e.cont.items.length || e.full)) { const tw = (Math.sin(GT * 5 + e.x) + 1) / 2; g.fillStyle = `rgba(255,224,120,${.4 + .6 * tw})`; g.fillRect(Math.round(x + 7 * s), Math.round(y - 12 * s), 2, 2); g.fillRect(Math.round(x + 7 * s) - 2, Math.round(y - 12 * s), 6, 1 > 0 ? 1 : 0); }
    if (e.skinned && MON[e.mon].skin) px(-1, 1, 3, 2, '#a04030'); return; }
  if (e.pile) { drawPile(g, e, x, y); return; }   // dropped goods, cargo, ruins, GM prize chests: a heap of things, never a body
  g.fillStyle = 'rgba(120,0,0,.35)'; g.beginPath(); g.ellipse(x + 3, y + 2, 15, 6, 0, 0, 7); g.fill();
  g.save(); g.translate(x, y - 3); g.scale(1, .5); g.rotate(-1.4); g.fillStyle = '#2a4a48'; g.fillRect(-7, -12, 14, 20); g.fillStyle = '#d8a880'; g.beginPath(); g.arc(0, -16, 6, 0, 7); g.fill(); g.fillStyle = '#6a4a2a'; g.fillRect(-6, 8, 5, 10); g.fillRect(1, 8, 5, 10); g.restore();
  if (e.mine) { g.fillStyle = '#f0c94a'; g.fillRect(x - 2, y - 30 + Math.sin(GT * 4) * 3, 4, 10); g.beginPath(); g.moveTo(x - 6, y - 20 + Math.sin(GT * 4) * 3); g.lineTo(x + 6, y - 20 + Math.sin(GT * 4) * 3); g.lineTo(x, y - 13 + Math.sin(GT * 4) * 3); g.fill(); }
}
/* ground items (src/rules.js SF.GROUND): the one thing a pile holds, { id, qty } or null. Offline from its contents; online the server
   says (remains one: [id, qty]) since nobody but a looker is told what lies inside */
function groundOne(e) {
  if (!e || !e.pile || e.ship) return null;
  if (e.online) return e.one && SF.ITEMS[e.one[0]] ? { id: e.one[0], qty: e.one[1] | 0 } : null;
  return SF.GROUND.one(e.cont && e.cont.items);
}
const groundName = e => { const o = groundOne(e); return o ? SF.GROUND.name(o) : e.name; };
let groundIcons = null;
/* a thing on the ground, drawn as its backpack picture (BAG_ICONS), with a soft shadow and the faint glint of something to pick up */
function drawGroundItem(g, e, x, y, it) {
  if (typeof BAG_ICONS === 'undefined') return false; const d = SF.ITEMS[it.id], r = BAG_ICONS.rect[it.id] || (d && d.icon && BAG_ICONS.rect[d.icon]); if (!r) return false;
  if (!groundIcons) { groundIcons = SF_ART.img(BAG_ICONS.src); } if (!groundIcons.complete || !groundIcons.naturalWidth) return false;
  const z = d && (d.rare || d.furn) ? 32 : 26;   // a rare or a piece of furniture a little larger than a dagger
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y + 1, z * .42, z * .16, 0, 0, 7); g.fill();
  g.drawImage(groundIcons, r[0], r[1], r[2], r[3], Math.round(x - z / 2), Math.round(y - z * .82), z, z);
  if (d && d.rare) { const tw = (Math.sin(GT * 3 + e.x * 7) + 1) / 2; g.fillStyle = `rgba(255,236,150,${.25 + .55 * tw})`; g.fillRect(Math.round(x + z * .32), Math.round(y - z * .78), 2, 2); }
  return true;
}
function drawPile(g, e, x, y) {   // a ground pile (kind corpse, pile): a small crate and a sack with a glint while it holds anything
  { const one = groundOne(e); if (one && drawGroundItem(g, e, x, y, one)) return; }   // one thing lies there: drawn as itself
  if (wpArt(e)) envDraw(g, wpArt(e), e.x, e.y);   // a wild place's cache (src/wildplaces.js)
  else if (ENV_SPR.rm_heap) envDraw(g, 'rm_heap', e.x, e.y);
  else {
    const px = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x + a), Math.round(y + b), w, h); };
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x, y + 1, 14, 5, 0, 0, 7); g.fill();
    px(-11, -10, 12, 10, '#7a5430'); px(-11, -12, 12, 2, '#9a6c3c'); px(-11, -6, 12, 1, '#4e341c'); px(-6, -12, 2, 12, '#4e341c');
    g.fillStyle = '#b89a68'; g.beginPath(); g.ellipse(x + 5, y - 5, 7, 6, 0, 0, 7); g.fill(); px(3, -13, 4, 3, '#8a7048'); px(2, -11, 6, 1, '#5a4428');
  }
  const full = (e.cont && e.cont.items && e.cont.items.length) || e.full;
  if (full) { const tw = (Math.sin(GT * 5 + e.x) + 1) / 2; g.fillStyle = `rgba(255,224,120,${.4 + .6 * tw})`; g.fillRect(Math.round(x - 3), Math.round(y - 15), 2, 2); }
}
function drawEffects() {
  const g = ctx; VFX.begin(); drawMagicFx(g);
  for (const tr of TRAPS) { if (tr.hidden) continue; const X = SX(tr.x, tr.y), Y = SY(tr.x, tr.y); if (ENV_SPR.rm_snare) { if (tr.owner === 'P') { g.strokeStyle = 'rgba(138,192,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(X, Y, 16, 8, 0, 0, 7); g.stroke(); } envDraw(g, 'rm_snare', tr.x, tr.y); continue; } g.strokeStyle = tr.owner === 'P' ? '#8ac0ff' : '#c8c8c8'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, 9, 4.5, 0, 0, 7); g.stroke(); g.fillStyle = '#9a9a9a'; for (let i = -2; i <= 2; i++) g.fillRect(X + i * 3 - 1, Y - 4, 2, 4); }
  for (const f of EFX) {
    const X = SX(f.x, f.y), Y = SY(f.x, f.y);
    if (VFX.efx(g, f, X, Y)) continue;
    if (f.k === 'groundwarn') { const p = cl((GT - f.t0) / (f.at - f.t0), 0, 1); g.strokeStyle = 'rgba(255,220,120,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, f.r * HW * 1.41, f.r * HH * 1.41, 0, 0, 7); g.stroke(); g.fillStyle = `rgba(255,200,80,${.15 + p * .3})`; g.fill(); }
    if (f.k === 'cloud') { g.fillStyle = 'rgba(20,16,30,.7)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(X + Math.cos(i + GT) * f.r * 18, Y - 10 + Math.sin(i * 2 + GT) * f.r * 6, f.r * 14, f.r * 9, 0, 0, 7); g.fill(); } }
    if (f.k === 'root') { g.strokeStyle = 'rgba(140,110,60,.8)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, f.r * HW * 1.41, f.r * HH * 1.41, 0, 0, 7); g.stroke(); }
    if (f.k === 'mark' && f.e && !f.e.gone) { const ex = SX(f.e.x, f.e.y), ey = SY(f.e.x, f.e.y) - 52; g.fillStyle = f.col || '#ff7a30'; g.save(); g.translate(ex, ey); g.rotate(GT * 3); g.fillRect(-5, -5, 10, 10); g.restore(); }
    if (f.k === 'proj') { const p = cl((GT - f.t0) / (f.t1 - f.t0), 0, 1); const ax = SX(f.x, f.y), ay = SY(f.x, f.y) - 30, bx = SX(f.tx, f.ty), by = SY(f.tx, f.ty) - 30; g.fillStyle = f.col; g.beginPath(); g.arc(ax + (bx - ax) * p, ay + (by - ay) * p - Math.sin(p * Math.PI) * (f.arc || 0), f.big ? 4 : 2, 0, 7); g.fill(); }
    if (f.k === 'flask') { const p = cl((GT - f.t0) / .5, 0, 1); const ax = SX(f.sx, f.sy), ay = SY(f.sx, f.sy) - 30; g.fillStyle = '#c05020'; g.beginPath(); g.arc(ax + (X - ax) * p, ay + (Y - ay) * p - Math.sin(p * Math.PI) * 30, 3, 0, 7); g.fill(); if (p >= 1) { g.strokeStyle = 'rgba(255,120,40,.9)'; g.beginPath(); g.ellipse(X, Y, f.r * HW * 1.41, f.r * HH * 1.41, 0, 0, 7); g.stroke(); } }
  }
  for (const f of FX) {
    const p = (GT - f.t0) / f.dur, X = SX(f.x, f.y), Y = SY(f.x, f.y);
    if (VFX.fx(g, f, X, Y)) continue;
    if (f.k === 'ring') { g.strokeStyle = f.c; g.globalAlpha = 1 - p; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, 8 + p * 28, 4 + p * 14, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    if (f.k === 'breath') { drgDrawBreath(g, f, p); continue; }
    if (f.k === 'boom') { g.fillStyle = `rgba(255,${150 - p * 100 | 0},40,${1 - p})`; g.beginPath(); g.ellipse(X, Y - 8, (f.r || 1.5) * 30 * (.4 + p), (f.r || 1.5) * 15 * (.4 + p), 0, 0, 7); g.fill(); }
    if (f.k === 'puff') { g.fillStyle = `rgba(210,210,230,${(1 - p) * .6})`; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(X + Math.cos(i * 1.3) * p * 16, Y - 24 - p * 18, 5 + p * 5, 0, 7); g.fill(); } }
    if (f.k === 'slash') { g.strokeStyle = `rgba(255,255,255,${1 - p})`; g.lineWidth = 2; g.beginPath(); g.arc(X, Y - 24, 14, -1 + p, .6 + p); g.stroke(); }
    if (f.k === 'heal') { g.fillStyle = `rgba(120,240,140,${1 - p})`; for (let i = 0; i < 4; i++) g.fillRect(X - 10 + i * 6, Y - 30 - p * 24 - i * 3, 3, 3); }
    if (f.k === 'bolt') { g.strokeStyle = `rgba(200,230,255,${1 - p})`; g.lineWidth = 2; g.beginPath(); let x = X, y = Y - 160; g.moveTo(x, y); while (y < Y - 8) { x += rnd(-8, 8); y += 18; g.lineTo(x, y); } g.stroke(); }
  }
  VFX.drawStuck(g); VFX.draw(g);   // timed effects and particles, over everything above (src/spellfx.js)
}
function hourOfDay() { return WS ? WS.clock.hourAt(GT) : (GT / 60 + 9) % 24; }   // the world clock (src/world.js, src/living.js)
function darkness() { return lightNow().dark; }   // kept for callers; the light model is lightNow() in src/living.js
const PXF = '"Anniabreen Digits", "Pixelify Sans", ui-monospace, monospace';
/* ---- layers that follow the camera (docs/qa/PHONE_STUTTER.md) ----
   What lies still on the ground is painted once into a canvas larger than the view and copied from it each frame. The canvas is cut into
   LAYB px blocks and wraps round: a block that falls behind you is painted over with the one that comes into reach ahead, in its place, so
   nothing is ever moved. Blocks are painted one a frame, before they are seen, those you walk towards first. Until 24 December the
   whole uncovered strip was painted in one frame each time you had walked four tiles: the stutter "every few steps" on a warm phone.
   A new key (another map, snow, view size) paints what is in view at once.
   paint(L, [x, y, w, h]): paints that rectangle of world pixels; L.x, L.y is the world pixel at the canvas's own 0, 0 for it. */
const LAYB = 128;
function newLayer(alpha) { return { alpha, c: null, g: null, x: 0, y: 0, cols: 0, rows: 0, key: null, bx: null, by: null, camX: 0, camY: 0, vx: 0, vy: 0, builds: 0, scrolls: 0, last: 0 }; }   // builds: painted anew; scrolls: blocks painted ahead; last: blocks painted this frame
const layMod = (v, n) => ((v % n) + n) % n;
function layPaint(L, paint, bx, by, nx, ny) {   // nx by ny blocks that do not run over the canvas's edge
  const cx = layMod(bx, L.cols), cy = layMod(by, L.rows); L.x = (bx - cx) * LAYB; L.y = (by - cy) * LAYB; paint(L, [bx * LAYB, by * LAYB, nx * LAYB, ny * LAYB]); L.last += nx * ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (cy + j) * L.cols + cx + i; L.bx[k] = bx + i; L.by[k] = by + j; }
}
/* true once everything in view is there; behind the loading cover (slow) a fifth of the view is painted a frame */
function layReady(L, camX, camY, vw, vh, key, paint, slow) {
  const cols = Math.ceil(vw / LAYB) + 3, rows = Math.ceil(vh / LAYB) + 3; L.last = 0;
  if (!L.c) { L.c = document.createElement('canvas'); L.g = L.c.getContext('2d', { alpha: L.alpha }); }
  if (L.cols !== cols || L.rows !== rows) { L.cols = cols; L.rows = rows; L.c.width = cols * LAYB; L.c.height = rows * LAYB; L.bx = new Int32Array(cols * rows); L.by = new Int32Array(cols * rows); L.key = null; }
  if (L.key !== key) { L.key = key; L.bx.fill(0x7fffffff); L.builds++; }
  const has = (x, y) => { const k = layMod(y, rows) * cols + layMod(x, cols); return L.bx[k] === x && L.by[k] === y; };
  const x0 = Math.floor(camX / LAYB), y0 = Math.floor(camY / LAYB), x1 = Math.ceil((camX + vw) / LAYB) - 1, y1 = Math.ceil((camY + vh) / LAYB) - 1, miss = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!has(x, y)) miss.push([x, y]);
  const jump = Math.abs(camX - L.camX) > vw || Math.abs(camY - L.camY) > vh; L.vx = jump ? 0 : L.vx * .8 + (camX - L.camX) * .2; L.vy = jump ? 0 : L.vy * .8 + (camY - L.camY) * .2; L.camX = camX; L.camY = camY;
  if (miss.length) {
    if (slow) { for (const m of miss.splice(0, Math.ceil((x1 - x0 + 1) * (y1 - y0 + 1) / GC_STRIPS))) layPaint(L, paint, m[0], m[1], 1, 1); return !miss.length; }
    if (miss.length < 8) for (const m of miss) layPaint(L, paint, m[0], m[1], 1, 1);
    else {   // most of the view: in the (at most four) pieces the canvas's edges cut it into, which is less work than block by block
      const cut = (a, b, n) => { const e = (Math.floor(a / n) + 1) * n; return e > b ? [[a, b]] : [[a, e - 1], [e, b]]; };
      for (const [ya, yb] of cut(y0, y1, rows)) for (const [xa, xb] of cut(x0, x1, cols)) if (miss.some(([x, y]) => x >= xa && x <= xb && y >= ya && y <= yb)) layPaint(L, paint, xa, ya, xb - xa + 1, yb - ya + 1);
    }
    return true;
  }
  /* one block round the view: which comes into sight first, in frames, as the camera moves now */
  const next = [], when = (gap, v) => v > .05 ? gap / v : 1e4 + gap;
  for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { if (x >= x0 && x <= x1 && y >= y0 && y <= y1 || has(x, y)) continue;
    next.push([Math.max(x < x0 ? when(camX - x0 * LAYB, -L.vx) : x > x1 ? when(x * LAYB - camX - vw, L.vx) : 0, y < y0 ? when(camY - y0 * LAYB, -L.vy) : y > y1 ? when(y * LAYB - camY - vh, L.vy) : 0), x, y]); }
  if (!next.length) return true; next.sort((a, b) => a[0] - b[0]);
  let n = 1; next.forEach((q, i) => { n = Math.max(n, Math.ceil((i + 1) / Math.max(1, q[0]))); });   // more only when they would come too late (few frames a second, a galloping horse)
  for (const q of next.slice(0, n)) { layPaint(L, paint, q[1], q[2], 1, 1); L.scrolls++; }
  return true;
}
/* the rectangle x, y, w, h (world pixels, painted before) copied into g at the same world pixels */
function layCopy(L, g, x, y, w, h) {
  const cw = L.cols * LAYB, ch = L.rows * LAYB;
  for (let yy = y; yy < y + h;) { const sy = layMod(yy, ch), hh = Math.min(ch - sy, y + h - yy); for (let xx = x; xx < x + w;) { const sx = layMod(xx, cw), ww = Math.min(cw - sx, x + w - xx); g.drawImage(L.c, sx, sy, ww, hh, xx, yy, ww, hh); xx += ww; } yy += hh; }
}
/* ---- the ground cache (performance pass, Deck and phones): ground tiles, their overlays (shorelines, verges, floors) and the
   Hearthwake ground snow do not change from frame to frame, so they are drawn once into such a layer and copied each frame (a few drawImage
   instead of ~1200). A block is drawn clipped, with every tile that touches it, in the same order as the whole. The whole layer is
   redrawn when the map, a building, the snow or the view size changes. Overworld and dungeons (those whose fallback water moves are drawn
   every frame). ?gcache=off draws the ground every frame as before. Pixel-identical: every tile lands on the same whole pixel, and a clipped
   redraw equals a full one. */
const GCACHE = Object.assign(newLayer(false), { on: !/[?&#]gcache=off\b/.test(location.search + location.hash), mask: null, maskN: 0, moves: new Set(), miss: new Set(), painting: false, box: [0, 0, 0, 0], copy: (g, x, y, w, h) => layCopy(GCACHE, g, x, y, w, h) });   // miss: atlases a painted tile wanted that were not in yet (only their arrival redraws the layer: every late atlas used to, a dozen whole redraws in the first seconds online); moves: dungeon levels with floor tiles that change by themselves (fallback water, no kit art), drawn every frame as before; box: what is being painted, so that envDraw leaves out what lies outside it
const GC_STRIPS = 5;   // a new layer is drawn in about this many frames while the loading cover hides the world
function tileBounds(cx, cy, w, h) {
  const inv = (sx, sy) => [(sx / HW + sy / HH) / 2, (sy / HH - sx / HW) / 2], cs = [inv(cx, cy), inv(cx + w, cy), inv(cx, cy + h), inv(cx + w, cy + h)];
  return [Math.floor(Math.min(...cs.map(c => c[0]))) - 2, Math.ceil(Math.max(...cs.map(c => c[0]))) + 4, Math.floor(Math.min(...cs.map(c => c[1]))) - 2, Math.ceil(Math.max(...cs.map(c => c[1]))) + 4];
}
/* draws the ground passes for the world-pixel rectangle r ([x, y, w, h], inside the layer) into the layer g, clipped to it */
function gcPaint(g, r, up, dun) { GCACHE.painting = true; GCACHE.box = [r[0], r[1], r[0] + r[2], r[1] + r[3]]; try { gcTiles(g, r, up, dun); } finally { GCACHE.painting = false; } }
function gcTiles(g, r, up, dun) {
  const C = GCACHE, [cx, cy, w, h] = r; g.save(); g.setTransform(1, 0, 0, 1, -C.x, -C.y); g.beginPath(); g.rect(cx, cy, w, h); g.clip();
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = dun ? '#000' : '#0a1a30'; g.fillRect(cx, cy, w, h); g.imageSmoothingEnabled = false;
  const hit = (X, Y) => X >= cx - 96 && X <= cx + w + 96 && Y >= cy - 96 && Y <= cy + h + 64;
  const [x0, x1, y0, y1] = tileBounds(cx - 96, cy - 96, w + 192, h + 160);
  if (dun) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (!hit(X, Y) || VOID[y * W + x] || levelAt(x, y) !== dun) continue; const t = tAt(x, y), gid = dunGroundId(t, x, y); if (gid) envDraw(g, gid, x, y); else { g.drawImage(ground(t, x, y, 0), X - 34, Y - 2); if (t === T.WA || t === T.SH || t === T.RB || t === T.MR) GCACHE.moves.add(dun); } if (gid) dunGroundOver(g, t, x, y); }
    dunfGround(g, dun, cx, cy, w, h); g.restore(); return;   // what lies on the floor (src/dungeonfurnish.js) never moves either
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (!hit(X, Y)) continue; const t = tAt(x, y), gid = kitGroundId(t, x, y) || worldGroundId(t, x, y) || envGroundId(t, x, y, 0); if (gid) envDraw(g, gid, x, y); else g.drawImage(ground(t, x, y, 0), X - 34, Y - 2); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (!hit(X, Y)) continue; envOverlay(g, tAt(x, y), x, y); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (!hit(X, Y)) continue; worldDecor(g, tAt(x, y), x, y); }
  if (typeof hwGround === 'function') hwGround(g, x0, x1, y0, y1, cx, cy, w, h, hit);   // only the tiles that touch the strips (a scroll used to repaint the whole layer's snow)
  g.restore();
}
function groundCached(g0, camX, camY, vw, vh, up, dun) {
  const C = GCACHE, hwOn = typeof HWK !== 'undefined', hw = hwOn ? (HWK.applied ? 1 : 0) + (SETTINGS.snow !== false ? 2 : 0) : 0; if (hwOn && HWK.mask !== C.mask) { C.mask = HWK.mask; C.maskN++; }
  const key = MAPV + '|' + ENVN + '|' + KBUILD.length + '|' + (typeof WG !== 'undefined' && WG.on ? 1 : 0) + '|' + hw + '|' + C.maskN + '|' + (up ? 1 : 0) + '|' + vw + 'x' + vh + '|' + (dun || 0); if (C.key !== key) C.miss.clear();
  if (!layReady(C, camX, camY, vw, vh, key, (L, r) => gcPaint(L.g, r, up, dun), SF_ART.covered())) return false;   // not whole yet
  layCopy(C, g0, camX, camY, vw, vh); return true;
}
function render() {
  if (!P) return; if (DETL.dirty) detlApply(); artNear(); const LW = LB.width, LH = LB.height, vw = LW, vh = LH;
  /* upstairs (src/storeys.js) the camera looks at the place over the host building, a storey up: the town is drawn in its own frame (camX, camY);
     the pocket's people in theirs (CAM, which input, names and effects use), so a pocket point lands exactly over its host point */
  const ST = VIEW = storeyView(), sox = ST ? ST.dx : 0, soy = ST ? ST.dy : 0, slift = ST ? STOREY_PX : 0, pvx = P.x - sox, pvy = P.y - soy;
  let camX = SX(pvx, pvy) - vw / 2, camY = SY(pvx, pvy) - slift - 34 - vh / 2; camX = Math.round(camX); camY = Math.round(camY); { const fk = FEEL.cam(); if (fk) { camX += fk[0]; camY += fk[1]; } }   /* the camera's kick when a blow lands (src/fightfeel.js) */ CAM.x = camX + SX(sox, soy); CAM.y = camY + SY(sox, soy) + slift; CAM.f = DPR / DP; NPM.frame++;
  const inDun = levelAt(Math.floor(pvx), Math.floor(pvy)); ctx.setTransform(1, 0, 0, 1, 0, 0); if (!ENVOK || !GCACHE.on || GCACHE.moves.has(inDun)) { ctx.fillStyle = inDun ? '#000' : '#0a1a30'; ctx.fillRect(0, 0, LW, LH); }   /* the ground cache covers every pixel itself */
  ctx.setTransform(1, 0, 0, 1, -camX, -camY); ctx.imageSmoothingEnabled = false;
  const inv = (sx, sy) => [(sx / HW + sy / HH) / 2, (sy / HH - sx / HW) / 2]; const cs = [inv(camX, camY), inv(camX + vw, camY), inv(camX, camY + vh), inv(camX + vw, camY + vh)];
  const x0 = Math.floor(Math.min(...cs.map(c => c[0]))) - 2, x1 = Math.ceil(Math.max(...cs.map(c => c[0]))) + 4, y0 = Math.floor(Math.min(...cs.map(c => c[1]))) - 2, y1 = Math.ceil(Math.max(...cs.map(c => c[1]))) + 4;
  const wf = Math.floor(GT * 2) % 3, vis = []; DAYL.frame(inDun);
  const gc = ENVOK && GCACHE.on;   // the ground, its overlays and the ground snow come from the ground cache (one blit, not ~1200); a dungeon's floor too, unless its tiles move (gcDun)
  if (gc && inDun && !GCACHE.moves.has(inDun) && !groundCached(ctx, camX, camY, vw, vh, false, inDun)) return;   // behind the loading cover the ground goes in strips, and nothing else is drawn until it is whole
  if (gc && !inDun) { if (!groundCached(ctx, camX, camY, vw, vh, !!ST, 0)) return; } else if (!gc || GCACHE.moves.has(inDun)) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y >= camY + vh + TH) continue; if (inDun && (VOID[y * W + x] || levelAt(x, y) !== inDun)) continue; const t = tAt(x, y); { const gid = ENVOK ? (!inDun ? (kitGroundId(t, x, y) || worldGroundId(t, x, y) || envGroundId(t, x, y, wf)) : dunGroundId(t, x, y)) : null; if (gid) { envDraw(ctx, gid, x, y); if (inDun) dunGroundOver(ctx, t, x, y); } else ctx.drawImage(ground(t, x, y, wf), X - 34, Y - 2); } }
  if (ENVOK && !inDun) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y > camY + vh + TH) continue; envOverlay(ctx, tAt(x, y), x, y); }
  if (ENVOK && !inDun) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y > camY + vh + TH) continue; worldDecor(ctx, tAt(x, y), x, y); }
  if (!inDun && typeof hwGround === 'function') hwGround(ctx, x0, x1, y0, y1, camX, camY, vw, vh);   // Hearthwake: snow on the ground in towns (src/hearthwake.js)
  }
  if (ENVOK && inDun && !(gc && !GCACHE.moves.has(inDun))) dunfGround(ctx, inDun, camX, camY, vw, vh);   // what lies on a dungeon's floor (src/dungeonfurnish.js)
  if (inDun) DMOOD.ground(ctx, camX, camY, vw, vh);   // the mist on a dungeon's floor (src/dungeonmood.js)
  if (!inDun && !ST && typeof wxGround === 'function') wxGround(ctx, camX, camY, vw, vh);   // wet ground, puddles, settled snow, grass tufts (src/weather-fx.js); the surf runs over it
  if (ENVOK && !inDun && !ST) waterDraw(ctx, camX, camY, vw, vh);   // moving surf over the still water (src/water.js)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y > camY + vh + 120) continue; if (inDun && (VOID[y * W + x] || levelAt(x, y) !== inDun)) continue; const t = tAt(x, y); if (TALL[t]) vis.push({ d: x + y + 1, x, y, t }); else if (inDun && t === T.SU) vis.push({ d: x + y + .3, x, y, t }); const k = y * W + x, pc = PIECES.get(k); if (pc) { const inF = ST && ST.foot.has(k); for (const p of pc) if (!inDun || p.dun) { if (ST && !p.up && (inF || storeyUnder(ST, p))) { if (p.stair === ST) vis.push({ d: ST.host.x + ST.host.y - 2.5, p }); continue; } vis.push({ d: p.d, p }); } } }   // underground: only a level's own props (p.dun), and nothing outside the level
  if (!inDun && !ST) royalTall(vis, camX, camY, vw, vh);   // castle towers whose foot is just out of view (src/royalcastle.js)
  if (ENVOK && inDun) dunfVis(vis, inDun, camX, camY, vw, vh);
  DAYL.ground(ctx, { x: camX, y: camY, w: vw, h: vh, st: !!ST });   // buildings' shadows (src/daylight.js)
  if (!inDun && !ST) harbourDraw(ctx, vis, camX, camY, vw, vh);   // pier dressing, rowing boats and gulls (src/harbour.js)
  if (SHIPV && SHIPV.list.length && !inDun && !ST) shipsDraw(ctx, vis, camX, camY, vw, vh);
  WFX.frame(ctx, vis, { x: camX, y: camY, w: vw, h: vh, dun: !!inDun, st: !!ST });   // work, water and weather on the ground (src/worldfx.js)   // player ships (src/ships.js): hull and deck on the water, mast and tillerman among the actors
  if (ST) for (const k of ST.foot) if (!ST.hole || !ST.hole.has(k)) { const x = k % W, y = (k - x) / W; vis.push({ d: x + y - 2, fl: [x, y] }); }   // the upper floor, under everything on it
  const eSt = e => STOREYK.size ? storeyOf(e.x, e.y) : null, inPk = (e, es) => ST ? (es === ST ? 1 : es || ST.foot.has(Math.floor(e.y) * W + Math.floor(e.x)) ? -1 : 0) : es ? -1 : 0;   // 1: upstairs with you, -1: out of sight
  for (const e of ents) if (e.kind === 'corpse' && !e.gone) { if (!ST) { const X = SX(e.x, e.y) - camX, Y = SY(e.x, e.y) - camY; if (X < -100 || X > vw + 100 || Y < -20 || Y > vh + 120) continue; }   /* off screen: skip before the storey lookup (perf) */ const pk = inPk(e, eSt(e)); if (pk < 0) continue; if (pk) { ctx.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y); drawCorpse(e); ctx.setTransform(1, 0, 0, 1, -camX, -camY); } else drawCorpse(e); }
  for (const e of ents) { if (e.kind === 'corpse' || e.gone) continue; if (e.hidden && e !== P) continue; if (!ST) { const X = SX(e.x, e.y) - camX, Y = SY(e.x, e.y) - camY; if (X < -100 || X > vw + 100 || Y < -20 || Y > vh + 120) continue; }   /* off screen: skip before the storey lookup (perf) */ const pk = inPk(e, eSt(e)); if (pk < 0) continue; const X = SX(e.x, e.y) - (pk ? CAM.x : camX), Y = SY(e.x, e.y) - (pk ? CAM.y : camY); if (X < -100 || X > vw + 100 || Y < -20 || Y > vh + 120) continue; vis.push({ d: e.x + e.y - (pk ? sox + soy : 0), e, pk }); }
  if (ST) ctx.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y); VFX.drawGround(ctx); if (ST) ctx.setTransform(1, 0, 0, 1, -camX, -camY);   // seals and gates lie under everybody's feet
  vis.sort((a, b) => a.d - b.d); for (const v of vis) { if (v.e) { if (v.pk) { ctx.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y); drawEnt(v.e); ctx.setTransform(1, 0, 0, 1, -camX, -camY); } else drawEnt(v.e); } else if (v.p) drawPiece(ctx, v.p); else if (v.fl) envDraw(ctx, ST.host.floor, v.fl[0], v.fl[1], STOREY_H); else { const kit = ENVOK && !inDun; if (kit && v.t === T.TR && inFront(v.x, v.y)) ctx.globalAlpha = .45; if (!(kit && envTall(ctx, v.t, v.x, v.y)) && !(inDun && ENVOK && dunTall(ctx, v.t, v.x, v.y))) drawTall(v.t, v.x, v.y); ctx.globalAlpha = 1; } }
  if (ST) ctx.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y); drawEffects();
  drawLight(LW, LH, CAM.x, CAM.y); WFX.after(ctx); if (typeof hwFall === 'function') hwFall(LW, LH, camX, camY, inDun || !!ST); if (typeof wxDraw === 'function') wxDraw(ctx, LW, LH); devDraw(camX, camY);   // Hearthwake: falling snow (src/hearthwake.js); UOR-9a: weather over the scene (src/weather.js)
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.imageSmoothingEnabled = CVK < 1; mctx.drawImage(LB, 0, 0, LW * DP * CVK, LH * DP * CVK);
  drawOverlay(CAM.x, CAM.y);
}
/* ---- overhead names, health bars, telegraphs and speech: one screen-space pass after the world (v0.58, src/nameplate.js) ----
   On by default for every actor drawn this frame (Menu → Names turns it back to the old rule: the selected actor and people nearby).
   Hidden and invisible actors get nothing, since only actors the renderer drew can have a label, and a ghost sees only its own name (§4).
   Labels keep a fixed CSS size at every zoom and on phones, sit over the measured sprite top (drawEnt, e._nh) and step upwards
   out of each other's way in a fixed priority order: the selected actor, you, whoever is attacking you, then by distance. */
function npName(e) { const n = e === P ? disguiseShownName() : e.name || (e.type && MON[e.type] ? MON[e.type].n : ''); if (e._npN0 !== n) { e._npN0 = n; e._npN = NPL.clean(n); } return e._npN; }
function npW(font, t) { const k = font + '|' + t; let w = NPM.w.get(k); if (w === undefined) { if (NPM.w.size > 3000) NPM.w.clear(); w = mctx.measureText(t).width; NPM.w.set(k, w); } return w; }
/* a name as a small picture, drawn once and copied while its words, colour and fade stay the same: stroking letters is the dearest text there is.
   The picture holds the screen's own pixels and its middle falls on a whole point, as the label's does, so the letters land exactly where they did. */
const NPIC = { m: new Map(), px: 0, MAX: 4e6 };
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { NPIC.m.clear(); NPIC.px = 0; NPM.w.clear(); });   // drawn or measured before the game's own letters had loaded
function npPic(text, color, a, font, fs) {
  const k = DPR * CVK, key = text + '|' + color + '|' + a + '|' + font + '|' + k; let c = NPIC.m.get(key); if (c) return c;
  if (NPIC.px > NPIC.MAX) { NPIC.m.clear(); NPIC.px = 0; }
  const hw = Math.ceil(npW(font, text) / 2) + 4, h = fs + 10; c = document.createElement('canvas'); c.width = Math.ceil(hw * 2 * k); c.height = Math.ceil(h * k); c.hw = hw; c.up = fs + 6; NPIC.px += c.width * c.height;
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.font = font; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineJoin = 'round'; g.lineWidth = 3; g.globalAlpha = a;
  g.strokeStyle = 'rgba(0,0,10,.92)'; g.strokeText(text, hw, c.up); g.fillStyle = color; g.fillText(text, hw, c.up); NPIC.m.set(key, c); return c;
}
function npOverlay(g, S) {
  const L = NPM.pool, all = SETTINGS.names !== false, fs = Math.min(VW, VH) < 600 ? 12 : 13, font = `600 ${fs}px ${PXF}`; let n = 0; g.font = font;
  /* a newcomer's first fights (NPE-04): while an errand's practice creature is about, the townsfolk's names stand back and their small talk waits */
  const drill = drillAbout(), errand = drill ? questObjective() : null;
  const pIn = insideBuild(P.x, P.y);   // v0.58.1: an actor under a roof is named only to someone inside the same building (the roof fades only then), as in UO
  for (const e of ents) {
    if (e.gone) continue; const isC = e.kind === 'corpse', self = e === P;
    if (isC) { if (P.ghost || !(e === P.sel || e.mine || e.allyBody)) continue; }             // remains keep their own interaction rule
    else if (e._npF !== NPM.frame) continue;   // not drawn this frame, so never named (NPL.visible's rule), checked before building its facts: thousands of off-screen actors a frame
    else if (!NPL.visible({ self, gone: e.gone, dead: !!e.dead, hidden: !!e.hidden, invisible: e.invisUntil > GT, drawn: e._npF === NPM.frame, viewerGhost: !!P.ghost })) continue;
    if (!self) { const ib = insideBuild(e.x, e.y); if (ib && ib !== pIn) continue; }
    const [x, fy] = S(e.x, e.y), hh = isC ? 18 : (e._nh || (e.type && MON[e.type] ? MON[e.type].h : 74)), top = fy - hh / CAM.f - 2;
    if (x < -150 || x > VW + 150 || top < -60 || top > VH + 80) continue;
    const sel = e === P.sel, back = drill && !sel && (e.kind === 'npc' || e.kind === 'ally') && !(errand && errand.at === e), near = (e.kind === 'npc' || e.kind === 'ally') && Math.hypot(e.x - P.x, e.y - P.y) < 7;
    const named = isC || sel || (all ? true : near || e.kind === 'remote'), tele = e.kind === 'mon' && e.state === 'tele', say = !!(e.say && e.say.until > GT) && !back;
    const bar = !isC && !self && (e.kind === 'mon' || e.kind === 'pet' || (e.kind === 'ally' && !e.ghost)) && e.max > 0 && (e.hp < e.max || sel);
    if (!named && !bar && !tele && !say) continue;
    const r = isC ? { color: NPL.COLORS.corpse, tag: null } : npRel(e); let text = named ? npName(e) : ''; if (text && typeof owGuildAbbr === 'function') { const ab = owGuildAbbr(e); if (ab) text += ' [' + NPL.clean(ab, 4) + ']'; } if (text && typeof owBannerTag === 'function') { const bt = owBannerTag(e); if (bt) text += ' [' + bt + ']'; } if (text && r.tag) text += ' ' + r.tag;   // MP-08c: [ABBR]; BW-04: [Oath] or [Pact]
    const lb = L[n] || (L[n] = {}); n++;
    lb.e = e; lb.x = Math.round(x); lb.y = Math.round(top); lb.text = text; lb.color = r.color; lb.glow = typeof owStdCarrier === 'function' && !!owStdCarrier(e); lb.bar = bar; lb.tele = tele; lb.say = say; lb.dim = (self && !!P.hidden) || (!!e.ghost && !self) || back;   // BW-06: glow = a standard bearer's name glows purple
    lb.w = Math.max(text ? npW(font, text) + 4 : 0, bar ? 36 : 0, tele ? 12 : 0); lb.h = (text ? fs + 2 : 0) + (bar ? 6 : 0) + (tele ? 18 : 0);
    if (say) {   // QA-12 (PR #690): the speech bubble is part of the label's box, so bubbles and names step out of each other's way too
      g.font = `13px ${PXF}`; const sw = VH < 500 && VW > VH ? 280 : 190; if (e.say._w !== e.say.t || e.say._s !== sw) { e.say._w = e.say.t; e.say._s = sw; e.say._l = CHATR.wrap(e.say.t, s => g.measureText(s).width, sw); }   // wider on a phone held sideways: a tall bubble hid whoever spoke
      lb.sw = Math.max(...e.say._l.map(s => g.measureText(s).width)) + 12; lb.sh = e.say._l.length * 16 + 4; lb.w = Math.max(lb.w, lb.sw); lb.h += lb.sh + 1; g.font = font;
    }
    lb.pri = sel ? 0 : self ? 1 : (tele || (e.kind === 'mon' && e.target === P)) ? 2 : isC ? 4 : say ? 2.5 : 3; lb.d = Math.round(Math.hypot(e.x - P.x, e.y - P.y) * 100); lb.key = String(e.actorId || e.aid || e.id || e.name || ''); lb.oy = 0; lb.crowded = false;
  }
  L.length = n; NPL.layout(L, { gap: 1, maxShift: 10 }); NPM.shown = n;
  if (L.some(l => l.say) && phoneUI()) speechClear(L); else if (SPQ.hush) speechHush(false);
  g.textAlign = 'center'; g.lineJoin = 'round';
  for (const lb of L) {
    const e = lb.e; let b = lb.y - lb.oy; g.globalAlpha = lb.dim ? .6 : lb.crowded ? .8 : 1;
    if (lb.bar) { const w = 34, f = cl(e.hp / e.max, 0, 1); g.fillStyle = '#000'; g.fillRect(lb.x - w / 2 - 1, b - 5, w + 2, 6); g.fillStyle = f > .5 ? '#5fd068' : f > .25 ? '#f0c040' : '#f04848'; g.fillRect(lb.x - w / 2, b - 4, w * f, 4); b -= 6; }
    if (lb.text && !lb.glow) { const c = npPic(lb.text, lb.color, g.globalAlpha, font, fs), a = g.globalAlpha, k = DPR * CVK; g.globalAlpha = 1; g.drawImage(c, Math.round((lb.x - c.hw) * k) / k, Math.round((b + 1 - c.up) * k) / k, c.width / k, c.height / k); g.globalAlpha = a; b -= fs + 2; }
    else if (lb.text) { g.font = font; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,10,.92)'; if (lb.glow) { g.save(); g.shadowColor = '#b070ff'; g.shadowBlur = 10; g.strokeText(lb.text, lb.x, b + 1); g.restore(); } else g.strokeText(lb.text, lb.x, b + 1); g.fillStyle = lb.color; g.fillText(lb.text, lb.x, b + 1); b -= fs + 2; }
    if (lb.tele) { g.font = `bold 18px ${PXF}`; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText('!', lb.x, b + 2); g.fillStyle = '#ff5040'; g.fillText('!', lb.x, b + 2); b -= 18; }
    g.textBaseline = 'alphabetic';
    lb.sb = b;
  }
  for (let i = L.length - 1; i >= 0; i--) {   // 2026-12-24: what is said is drawn after every name and bar, the nearest speaker last, so nothing in a crowded inn covers a speech bubble
    const lb = L[i], e = lb.e, b = lb.sb;
    if (lb.say) { g.globalAlpha = 1; g.font = `13px ${PXF}`; const sp = !!e.say.spoken;
      const ls = e.say._l, lh = 16, tw = lb.sw, th = lb.sh, ty = b - 6 - th + 18; g.fillStyle = sp ? 'rgba(20,16,6,.9)' : 'rgba(14,20,36,.88)'; g.fillRect(lb.x - tw / 2, ty - 13, tw, th); g.strokeStyle = sp ? '#ffd060' : '#c8a860'; g.lineWidth = 1; g.strokeRect(lb.x - tw / 2 + .5, ty - 12.5, tw - 1, th - 1); g.fillStyle = sp ? '#fff2b8' : '#f2ecdc'; ls.forEach((l, i) => g.fillText(l, lb.x, ty + i * lh)); }
  }
  g.globalAlpha = 1; g.textBaseline = 'alphabetic';
}
/* on a phone nothing covers what is being said: a bubble is moved below (or beside) the top bar, the status panel, the errand
   line, the minimap and the target bar, and kept on the screen. The message lines lie over the world too: a bubble steps below them
   when that is a small step, otherwise they fade until the speaker is done (a line lives 12 s, a bubble 3) */
const SPQ = { hush: false, box: null };   // box: where the last bubble was drawn (tests)
function speechHush(on) { if (SPQ.hush === on) return; SPQ.hush = on; const el = $('#log'); if (el) el.classList.toggle('hush', on); }
function speechClear(L) {
  const boxes = []; for (const q of ['#owbar', '#me', '#obj', '#topr', '#tgt']) { const el = $(q); if (!el || el.hidden) continue; const r = el.getBoundingClientRect(); if (r.width && r.height && r.top < VH / 2) boxes.push(r); }
  const lines = logRects(), ab = $('#abar'), floor = ab && !ab.hidden ? ab.getBoundingClientRect().top || VH : VH; let hush = false;
  for (const lb of L) { if (!lb.say) continue;
    const hw = lb.sw / 2; lb.x = Math.round(cl(lb.x, hw + 4, VW - hw - 4));
    let top = lb.y - lb.oy - lb.h; const was = top;
    for (let k = 0; k < 2; k++) for (const r of boxes) if (lb.x + hw > r.left && lb.x - hw < r.right && top < r.bottom + 2 && top + lb.sh > r.top) top = r.bottom + 2;
    if (top < 4) top = 4;
    const over = r => lb.x + hw > r.left && lb.x - hw < r.right && top < r.bottom && top + lb.sh > r.top, base = top;
    for (const r of lines) if (over(r)) top = r.bottom + 2;
    if (top - base > 44 || top + lb.sh > floor) { top = base; hush = hush || lines.some(over); }
    lb.y += Math.round(top - was); SPQ.box = [lb.x - hw, top, lb.x + hw, top + lb.sh];
  }
  speechHush(hush);
}
/* crisp text overlay in CSS pixels. Ghosts get no names, health or enemy information (§4). */
function drawOverlay(camX, camY) {
  const g = mctx; g.setTransform(DPR * CVK, 0, 0, DPR * CVK, 0, 0); const S = (wx, wy) => { const q = pxOf(wx, wy); return [(q[0] - camX) / CAM.f, (q[1] - camY) / CAM.f]; }; g.textAlign = 'center';
  const [px, py] = S(P.x, P.y);
  annOverlay(g, S);
  npOverlay(g, S);
  { const k = GT - (P.stairT ?? -9); if (k >= 0 && k < .55) { g.fillStyle = `rgba(0,0,0,${(1 - k / .55).toFixed(3)})`; g.fillRect(0, 0, VW, VH); } }   // a short fade from black after a stair (same map, no loading)
  for (const f of FX) { if (f.k !== 'txt') continue; const p = (GT - f.t0) / f.dur; const [x, y] = S(f.x, f.y); g.font = `bold 15px ${PXF}`; g.globalAlpha = 1 - p * p; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(f.t, x, y - 80 - p * 26); g.fillStyle = f.c; g.fillText(f.t, x, y - 80 - p * 26); g.globalAlpha = 1; }
  questMarkers(g, S);
  if (typeof HSU !== 'undefined') { hsFrame(); hsDrawThings(g, S); if (HSU.on) hsDrawGhost(g, S); }   // MP-08h-04: lock downs where they stand   // MP-08h-02: the house's survey ghost; MP-08h-03: the House sign button (src/housing-ui.js)
  if (typeof hoFrame === 'function') hoFrame(g, S);   // MP-08h-08: the offline house's sign button and lock downs (src/housing-offline.js)
  // ground-aim reticle preview
  if (AIM && AIM.pt) { const [x, y] = S(AIM.pt.x, AIM.pt.y); const ok = AIM.ok; g.strokeStyle = ok ? '#ffe08a' : '#ff5050'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, AIM.r * HW * 1.41 / CAM.f, AIM.r * HH * 1.41 / CAM.f, 0, 0, 7); g.stroke(); g.setLineDash([4, 4]); g.beginPath(); g.ellipse(px, py, AIM.range * HW * 1.41 / CAM.f, AIM.range * HH * 1.41 / CAM.f, 0, 0, 7); g.stroke(); g.setLineDash([]); }
  // action bars under the player
  const bar = (lbl, p, col, row) => { const y = py + 14 + row * 20; g.fillStyle = 'rgba(10,14,30,.88)'; g.fillRect(px - 52, y, 104, 16); g.strokeStyle = '#c8a860'; g.lineWidth = 1; g.strokeRect(px - 51.5, y + .5, 103, 15); g.fillStyle = col; g.fillRect(px - 50, y + 11, 100 * cl(p, 0, 1), 3); g.font = `11px ${PXF}`; g.fillStyle = '#fff'; g.fillText(lbl, px, y + 10); };
  let row = 0;
  if (P.prep) bar((P.prep.sp.legacy ? 'Preparing ' : '“' + P.prep.sp.chant + '” · ') + P.prep.sp.n, (GT - P.prep.t0) / (P.prep.t1 - P.prep.t0), '#b070ff', row++);
  if (P.held) { const left = Math.max(0, P.held.until - GT); bar(`Holding ${P.held.sp.n} · ${Math.ceil(left)} s`, left / MG.HOLD, '#ffd060', row++); }
  if (P.bandage) { const b = P.bandage; bar(`${{ heal: 'Bandaging', cure: 'Curing', res: 'Resurrecting' }[b.kind]} ${b.self ? 'self' : b.e.name} · ${Math.max(0, b.t1 - GT).toFixed(1)} s${b.slips ? ' · slips ' + b.slips : ''}`, (GT - b.t0) / (b.t1 - b.t0), '#7ee08a', row++); }
  { const w = wDef(); if (P.armed && w.ammo && !P.ghost) { const aim = (w.inn && w.inn.aim) || SF.ARCHERY.aim, left = SF.swingLeft(P.sw, GT, P.stam, w, dexOf(P), maxStamOf(P)), still = GT - (P.movedAt || -99); bar(left > 0 ? `Reloading ${left.toFixed(1)} s` : still < aim ? 'Stop to aim' : 'Aimed', left > 0 ? 1 - left / swingDelayOf(P, w) : Math.min(1, still / aim), '#ffb060', row++); } }
  if (P.task) bar(P.task.label, (GT - P.task.t0) / (P.task.t1 - P.task.t0), '#6ec6ff', row++);
  if (P.ghost) { g.fillStyle = 'rgba(40,50,80,.28)'; g.fillRect(0, 0, VW, VH); const up = surfaceOf(P.x, P.y).stair, r = up ? { x: up[0] + .5, y: up[1] + .5, n: 'the way out' } : nearestRes(); if (r) { const [tx, ty] = S(r.x, r.y); const d = Math.round(Math.hypot(r.x - P.x, r.y - P.y)); const a = Math.atan2(ty - py, tx - px); const rad = Math.min(VW, VH) * .32, cx = VW / 2 + Math.cos(a) * rad, cy = VH / 2 + Math.sin(a) * rad; const on = tx > 30 && tx < VW - 30 && ty > 60 && ty < VH - 60;
      if (on) { g.save(); g.translate(tx, ty - 90 - 6 * Math.sin(GT * 5)); g.fillStyle = '#f0c94a'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 14); g.lineTo(-11, -2); g.lineTo(-4, -2); g.lineTo(-4, -14); g.lineTo(4, -14); g.lineTo(4, -2); g.lineTo(11, -2); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      if (d > 2) { const pul = 1 + .12 * Math.sin(GT * 6); g.save(); g.translate(cx, cy); g.rotate(a); g.scale(pul, pul); g.fillStyle = '#f0c94a'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(22, 0); g.lineTo(-12, -15); g.lineTo(-5, 0); g.lineTo(-12, 15); g.closePath(); g.fill(); g.stroke(); g.restore(); g.font = `bold 13px ${PXF}`; g.lineWidth = 3; g.strokeStyle = '#000'; const lb = r.n + ' · ' + d + ' m'; g.strokeText(lb, cx, cy + 32); g.fillStyle = '#f0c94a'; g.fillText(lb, cx, cy + 32); } } }
  if (TRACKS && TRACKS.until > GT) for (const t of TRACKS.list) { const a = (t.bearing - 90) * Math.PI / 180, rad = Math.min(VW, VH) * .38, cx = VW / 2 + Math.cos(a) * rad, cy = VH / 2 + Math.sin(a) * rad * .8; g.fillStyle = 'rgba(110,198,255,.9)'; g.font = `12px ${PXF}`; g.fillText(t.label, cx, cy); }
  if (JOY.on) { g.globalAlpha = .45; g.strokeStyle = '#c8a860'; g.lineWidth = 2; g.beginPath(); g.arc(JOY.x0, JOY.y0, 56, 0, 7); g.stroke(); const vx = JOY.x - JOY.x0, vy = JOY.y - JOY.y0, m = Math.min(56, Math.hypot(vx, vy)) / (Math.hypot(vx, vy) || 1); g.fillStyle = JOY.sprint ? '#ffd060' : '#6ec6ff'; g.beginPath(); g.arc(JOY.x0 + vx * m, JOY.y0 + vy * m, 20, 0, 7); g.fill(); g.globalAlpha = 1; }
}
/* the map's colours, one pixel a tile. The small map shows about 41 tiles round you, so only a window of MINI_W tiles is kept (the whole realm was 16 MB) */
let miniCol = null, miniCtx = null, miniWin = null; const MINI_W = 160;
function buildMini() { miniCol = { 30: [255, 190, 80], 31: [220, 80, 60], [T.G]: [74, 138, 60], [T.TR]: [30, 80, 44], [T.WA]: [30, 90, 150], [T.RK]: [110, 104, 98], [T.SA]: [216, 192, 138], [T.RD]: [150, 144, 132], [T.FL]: [160, 106, 58], [T.WL]: [180, 172, 156], [T.CW]: [150, 148, 142], [T.DI]: [124, 92, 60], [T.SH]: [74, 110, 88], [T.FG]: [200, 90, 40], [T.AN]: [60, 60, 60], [T.BR]: [154, 106, 60], [T.DR]: [74, 40, 16], [T.AK]: [255, 214, 120], [T.LP]: [255, 210, 122], [T.BN]: [176, 124, 68], [T.ST]: [138, 106, 74], [T.FP]: [255, 120, 30], [T.RB]: [138, 160, 64], [T.SB]: [240, 230, 210], [T.HB]: [122, 192, 80], [T.SC]: [220, 216, 206], [T.FN]: [154, 116, 72], [T.BL]: [90, 106, 90], [T.MR]: [58, 48, 40], [T.CL]: [92, 84, 76], [T.CF]: [70, 64, 58], [T.SBR]: [196, 188, 170], [T.GV]: [120, 130, 110], [T.CP]: [150, 130, 70] };
  miniWin = null; miniCtx = $('#mini').getContext('2d'); }
function miniPixels(x0, y0, w, h) {
  const id = new ImageData(w, h), d = id.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const c = miniCol[map[Y * W + X]]; if (c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } d[i + 3] = 255; }
  return id;
}
function miniAround(px, py) {
  const m = miniWin; if (m && Math.abs(px - m.x - MINI_W / 2) < 24 && Math.abs(py - m.y - MINI_W / 2) < 24) return m; const c = m ? m.c : document.createElement('canvas'); if (!m) c.width = c.height = MINI_W;
  const x = Math.round(px) - MINI_W / 2, y = Math.round(py) - MINI_W / 2; c.getContext('2d').putImageData(miniPixels(x, y, MINI_W, MINI_W), 0, 0); return miniWin = { c, x, y };
}
function drawMini() {
  if (!miniCtx || !P) return; const s = miniCtx.canvas.width, K = s / 180, sc = 2.2 * K, g = miniCtx; g.save(); g.clearRect(0, 0, s, s); g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); g.clip(); g.fillStyle = '#0a1a30'; g.fillRect(0, 0, s, s); g.imageSmoothingEnabled = false;   // K: the canvas is drawn at 2× (380 px) so the big computer minimap stays sharp; the view still spans the same ground
  g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); g.scale(sc, sc); const VP = viewPos(); const MW = miniAround(VP.x, VP.y); g.drawImage(MW.c, MW.x - VP.x, MW.y - VP.y);   // upstairs: the place over the building   // turned 45° like the camera and the full map (v0.93): north is up-right, as on UO's radar
  annMiniDraw(g);
  shopMiniDraw(g, sc);   // shop and service badges (v0.87)
  wbMini(g, VP);   // the warband (src/warband.js)
  if (typeof owPartyMini === 'function') owPartyMini(g, VP);   // MP-08b: your party online
  if (!P.ghost) for (const e of ents) { if (e.gone || e === P || e.hidden) continue; if (e.kind !== 'mon' && e.kind !== 'npc' && e.kind !== 'ally' && !(e.kind === 'corpse' && e.mine)) continue; const dx = e.x - VP.x, dy = e.y - VP.y; if (Math.abs(dx) > 45 || Math.abs(dy) > 45) continue; g.fillStyle = e.kind === 'corpse' ? '#f0c94a' : relColor(e); g.fillRect(dx - 1, dy - 1, 2, 2); }
  for (const sh of SHRINES) { g.fillStyle = '#ffd678'; g.fillRect(sh.x - VP.x - 2, sh.y - VP.y - 2, 4, 4); }
  g.restore(); g.strokeStyle = '#c8a860'; g.lineWidth = 3 * K; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1.5 * K, 0, 7); g.stroke();
  const [ux, uy] = mapHeading(P); g.save(); g.translate(s / 2, s / 2); g.scale(K, K); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(ux * 9, uy * 9); g.lineTo(-ux * 6 - uy * 6, -uy * 6 + ux * 6); g.lineTo(-ux * 2, -uy * 2); g.lineTo(-ux * 6 + uy * 6, -uy * 6 - ux * 6); g.closePath(); g.stroke(); g.fill(); g.restore();
  compassN(g, s / 2 + (s / 2 - 13 * K) * MAPK, s / 2 - (s / 2 - 13 * K) * MAPK, 11 * K);   // north sits up-right on the turned map
}
/* the player's facing as a world (map) direction; screen sectors are isometric */
function headingOf(e) { const a = SECT_ANG[e.sect || 0] * Math.PI / 180, hx = (Math.cos(a) + 2 * Math.sin(a)) / 2, hy = (2 * Math.sin(a) - Math.cos(a)) / 2, hl = Math.hypot(hx, hy) || 1; return [hx / hl, hy / hl]; }
/* the facing on the turned maps: the world heading turned 45° the same way as the maps */
function mapHeading(e) { const [hx, hy] = headingOf(e); return MAPROT(hx, hy); }
function compassN(g, x, y, f) { g.save(); g.font = `bold ${f}px ${PXF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(10,20,40,.85)'; g.beginPath(); g.arc(x, y, f * .85, 0, 7); g.fill(); g.strokeStyle = '#c8a860'; g.lineWidth = Math.max(1, f / 8); g.stroke(); g.fillStyle = '#ffe9b0'; g.fillText('N', x, y + 1); g.restore(); }

/* ================= UI: HUD, panels, touch input, creation, persistence ================= */
const KEYS = {};
/* held direction keys, each physical key on its own (controls stage 1): W and Up both held, letting go of one keeps walking north.
   Keyed by the key's place (e.code), so Shift pressed or let go mid-walk (w / W) cannot leave a direction stuck. */
const HELD = new Map();
function keyMove(e, dir, down) {   // dir: 'u' 'd' 'l' 'r' from the binding (src/keys.js kbMoveDir)
  const id = e.code || String(e.key || '').toLowerCase();
  if (down) { if (!dir) return; HELD.set(id, dir); } else if (!HELD.delete(id)) return;
  KEYS.u = KEYS.d = KEYS.l = KEYS.r = 0; for (const v of HELD.values()) KEYS[v] = 1; KEYS.any = KEYS.u || KEYS.d || KEYS.l || KEYS.r;
}
const SETTINGS = { mirror: false, stickSprint: false };   // also sprintToggle (the run key switches running on and off), padDead / padDeadR (controller stick dead zones, 0-1)
/* the run keys held right now, each on its own (the first and second run key, Shift by default); a toggled run is P.sprintOn like the Sprint button */
const RUNK = new Set();
try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('shardfall.settings') || '{}')); } catch (e) { }
// v0.91 (owner decision 2026-11-29): the backpack is a UO container by default, items lying freely on the bag with no squares around them.
// A Grid choice saved before v0.91 is reset once; choosing Grid again in Options sticks.
const saveSettings = () => { try { localStorage.setItem('shardfall.settings', JSON.stringify(SETTINGS)); } catch (e) { } };
if (!(SETTINGS.bagStyleV >= 2)) { delete SETTINGS.bagStyle; SETTINGS.bagStyleV = 2; saveSettings(); }
muted = !!SETTINGS.muted; SFXA.setMuted(muted);   // mute persists with the other settings
SFXA.scoreOn = typeof MUSIC !== 'undefined' && !!MUSIC['s2-inn'];   // the second score is present: it replaces the synthesised moods
SFXA.musicOn = SETTINGS.music !== false;           // music on unless turned off in the menu
SFXA.setVolume('music', SETTINGS.musicVol === undefined ? 1 : SETTINGS.musicVol / 100); SFXA.setVolume('amb', SETTINGS.ambVol === undefined ? 1 : SETTINGS.ambVol / 100);   // Options sliders, 0 to 100

document.addEventListener('input', e => { const t = e.target; if (!t || !t.dataset || !t.dataset.vol) return; const v = Math.max(0, Math.min(100, +t.value || 0)); SETTINGS[t.dataset.vol === 'amb' ? 'ambVol' : 'musicVol'] = v; saveSettings(); SFXA.setVolume(t.dataset.vol, v / 100); });
/* ---------- HUD ---------- */
/* the HUD is refreshed eight times a second and mostly says what it said before. Writing the same words again still makes the browser lay
   the box out and paint it, and Safari's engine paid for every one (docs/qa/IPHONE_SAFARI.md): write only what changed. */
function setTxt(el, v) { v = String(v ?? ''); if (el.textContent !== v) el.textContent = v; }
function bar(id, v, m, lbl) { const el = $(id), w = cl(v / m * 100, 0, 100) + '%', i = el.querySelector('i'); if (i._w !== w) i.style.width = i._w = w; setTxt(el.querySelector('span'), lbl + ' ' + Math.floor(v) + '/' + m); }
function refreshHud() {
  if (!P) return; leadHurt(); eqTick(); bar('#hp', P.hp, SF.maxHp(P), 'HP'); bar('#sp', P.stam, SF.maxStam(P), 'ST'); bar('#mp', P.mana, SF.maxMana(P), 'MP');
  { const pn = $('#pname'), tag = P.name + (P.ghost ? ' · ghost' : (disguiseWorn() ? ' · as ' + P.mg.disguise.name : '') + lawNameTag()); if (pn.textContent !== tag) { pn.textContent = tag; pn.classList.toggle('long', tag.length > 16); } pn.style.color = P.ghost ? '' : notoOf(P) !== 'criminal' && notoOf(P) !== 'murderer' && ghActive() ? SF_GREENHAND.COLOR : notoColor(P); }   // your notoriety: blue, grey (criminal, with the time left) or red
  const chips = []; if (P.hidden) chips.push(`hidden ${Math.max(0, P.stepBudget)} steps`); if (P.poison) chips.push('poisoned'); if (P.skillPool > 0) chips.push(f1(P.skillPool) + ' skill points to place'); if (P.meditating) chips.push('meditating'); if (P.war) chips.push('war mode'); if (P.veil && P.veil.until > GT && P.veil.left > 0) chips.push('stoneveil ' + Math.round(P.veil.left)); if (P.fed > GT) chips.push('fed'); { const en = encumb(); if (en.stage) chips.push(en.n.toLowerCase()); } if (inCombat() && !P.ghost) chips.push('in combat'); if (!P.ghost) chips.push(...magicChips());
  setTxt($('#chips'), chips.join(' · '));
  { const z = zoneAt(Math.floor(P.x), Math.floor(P.y)); setTxt($('#zone'), (z === 'abeerdoom' && !protAt(P.x, P.y) ? 'Abeerdoom outskirts · wilderness' : ZONE_NAME[z]) || ''); }   // the city's box reaches past its walls and gates: only guarded ground says protected
  { const ck = $('#clock'); setTxt(ck, clockText()); ck.title = PERIOD_NAME[SIM.periodOf(hourOfDay())] + ' · day ' + (WS ? WS.clock.dayAt(GT) : 1); }
  const sb = $('#b-run'); sb.classList.toggle('on', !!P.sprintOn); setTxt(sb, P.sprintOn ? 'Sprint on' : 'Sprint');
  if (typeof rideHud === 'function') rideHud();   // UOR-5c: Dismount shows only while riding
  { const wb = $('#b-war'); if (wb) { wb.classList.toggle('on', !!P.war); setTxt(wb, P.war ? 'War' : 'Peace'); wb.setAttribute('aria-pressed', P.war ? 'true' : 'false'); } document.body.classList.toggle('warmode', !!P.war); }
  const ab = $('#b-atk'); ab.classList.toggle('on', !!P.armed); setTxt(ab.querySelector('b'), P.armed ? 'Armed' : 'Attack'); { const w = wDef(), left = SF.swingLeft(P.sw, GT, P.stam, w, dexOf(P), maxStamOf(P)); setTxt(ab.querySelector('small'), weaponLabel(P) + (left > 0 ? ' · ' + left.toFixed(1) + ' s' : ' · ready')); }
  P.hbPage = P.hbPage || 0; setTxt($('#b-page'), 'Bar ' + (P.hbPage + 1) + '/' + HOTBAR_PAGES);
  document.querySelectorAll('.slot').forEach((b, i0) => { const i = i0 + P.hbPage * 3; const s = P.hotbar[i]; const [a, c] = slotLabel(s); setTxt(b.querySelector('b'), a); setTxt(b.querySelector('small'), c); const held = s && s.k === 'spell' && P.held && P.held.sp.id === s.id, prep = s && s.k === 'spell' && P.prep && P.prep.sp.id === s.id; b.classList.toggle('held', !!held); b.classList.toggle('prep', !!prep); let cd = 0; if (s && s.k === 'item' && SF.CONSUMABLES[s.id] && P.cd) cd = Math.max(0, (P.cd[SF.CONSUMABLES[s.id].fam] || 0) - GT); setTxt(b.querySelector('em'), cd ? Math.ceil(cd) : ''); }); magicSlots();
  const g = $('#ghost'); g.hidden = !P.ghost;
  if (P.ghost) { const left = 12 - (GT - P.ghostAt); const s = SHRINES.find(z => z.id === P.bound); const body = ghostBody(), away = !body && typeof owBodies === 'function' && owBodies()[0]; setTxt(g.querySelector('p'), (away ? `Your body lies ${owBodyWhere(away)}, crumbling in ${Math.ceil((away.until - GT) / 60)} min. ` : body ? `Your body is ${awayWords(body.x, body.y)}, crumbling in ${Math.ceil((body.expires - GT) / 60)} min. ` : '') + 'Walk to a shrine or healer, or return to your bound shrine.'); const b = g.querySelector('button'); b.disabled = left > 0; setTxt(b, left > 0 ? `Return to ${s.n} in ${Math.ceil(left)} s` : `Return to ${s.n} now`);  const rb = g.querySelector('[data-a=report]'); rb.hidden = !P.report; if (P.report) setTxt(rb, 'Report murder by ' + P.report.name); }
  $('#b-int').hidden = !canInteract(); $('#b-cancel').hidden = !((AIM && !P.held) || P.task);
  const o = questObjective(), ob = $('#obj'), jl = !o && document.body.classList.contains('online'); ob.hidden = !o && !jl; if (o || jl) setTxt(ob.querySelector('span'), o ? o.t : 'Journal'); newTipHud(ob);   // online there is no menu button, so with nothing tracked this line stays as the way into the journal (a phone has no L key)
  document.body.classList.toggle('pan-open', !!PANEL && !['loot', 'picker', 'quest'].includes(PANEL));
  if (SCREEN === 'map') drawMap();
  renderTarget();
}
function renderTarget() {
  const el = $('#tgt'), t = P.sel; if (!t || t.gone || P.ghost) { el.hidden = true; return; } el.hidden = false; let body = '', btns = '';
  if (t === P) { body = `<b>${esc(P.name)}</b> <span class="note">self · heals and bandages land here</span>`; btns = btn('useitem', 'Bandage self', { id: 'bandage' }) + btn('abil', 'Anatomy', { id: 'anatomy' }); }
  else if (t.kind === 'ally') { const f = t.ghost ? 0 : cl(t.hp / t.max, 0, 1); body = `<span class="badge neu">●</span><b>${esc(t.name)}</b> <span class="note">${t.ghost ? 'ghost · waiting to be resurrected' : (t.poison ? 'poisoned · ' : '') + Math.ceil(t.hp) + '/' + t.max + ' HP · ' + (t.order === 'follow' ? 'following' : 'holding')} · ${dist(t, P).toFixed(1)} m</span>${t.ghost ? '' : `<div class="bar sm"><i style="width:${f * 100}%;background:${f > .5 ? '#5fd068' : '#f0c040'}"></i></div>`}`;
    btns = btn('bandother', t.ghost ? 'Bandage: resurrect ' + esc(t.name) : t.poison ? 'Bandage: cure ' + esc(t.name) : 'Bandage ' + esc(t.name), {}, 'ac') + (t.ghost ? '' : btn('allycmd', t.order === 'follow' ? 'Hold here' : 'Follow me', { c: t.order === 'follow' ? 'wait' : 'follow' }) + btn('abil', 'Anatomy', { id: 'anatomy' })); }
  else if (t.kind === 'mon') { const f = cl(t.hp / t.max, 0, 1), d = MON[t.type]; const st = { idle: 'calm', chase: 'hostile', tele: 'winding up!', strike: 'striking', rec: 'recovering', return: 'leashing back' }[t.state];
    body = `<span class="badge att" title="attackable">◆</span><b>${esc(t.name)}</b> <span class="note">${st} · ${dist(t, P).toFixed(1)} m</span><div class="bar sm"><i style="width:${f * 100}%;background:${f > .5 ? '#5fd068' : f > .25 ? '#f0c040' : '#f04848'}"></i></div>`;
    const d2 = MON[t.type]; if (ents.some(e => e.kind === 'pet' && !e.gone)) btns += btn('petcmd', 'Pets attack', { c: 'attack' }, 'on'); if (tameMin(t.type) !== null && !d2.boss) btns += btn('abil', 'Tame', { id: 'tame' }) + btn('abil', 'Lore', { id: 'lore' }); if (isAnimal(t) && (SF.count(P.pack, 'crook') || (P.equip.weapon && P.equip.weapon.id === 'crook'))) btns += btn('abil', 'Herd', { id: 'herd' }); if (SF.count(P.pack, 'lute') && !d2.boss) btns += btn('abil', 'Entice', { id: 'entice' }) + btn('abil', 'Provoke', { id: 'provoke' }); if (SF.count(P.pack, 'lute')) btns += btn('abil', 'Discord', { id: 'discordance' }); if (packOwner(t) && t.target !== P) btns += btn('abil', 'Snoop', { id: 'snoop' }) + btn('abil', 'Steal', { id: 'steal' }); btns += btn('abil', 'Anatomy', { id: 'anatomy' }); if (t.ward > 0) body += ` <span class="note">ward ${t.ward}</span>`; }
  else if (t.kind === 'pet') { const f = cl(t.hp / t.max, 0, 1); body = `<span class="badge neu">●</span><b>${esc(t.name)}</b> <span class="note">${SF_PETORDERS.LABEL[t.order] || t.order}${t.type ? ' · ' + loyaltyWord(t) : ''}</span><div class="bar sm"><i style="width:${f * 100}%;background:#5fd068"></i></div>`; btns = btn('petcmd', 'Follow', { c: 'follow' }) + btn('petcmd', 'Stay', { c: 'stay' }) + (t.type ? btn('abil', 'Treat', { id: 'vet' }) + btn('abil', 'Feed', { id: 'feed' }) : '') + (t.type && MON[t.type] && MON[t.type].pack ? btn('beastopen', 'Pack', {}, 'ac') : '') + (t.type && SF.SK.rideable(t.type) ? btn('ride', 'Ride', {}, 'ac') : '') + btn('petcmd', 'Dismiss', { c: 'dismiss' }); }   // Pack: UOR-5b
  else if (t.kind === 'npc') { body = `<span class="badge neu" title="neutral">●</span><b>${esc(t.name)}</b>`; btns = `<button class="btn sm ac" data-a="tact">Talk</button>` + (packOwner(t) ? btn('abil', 'Beg', { id: 'beg' }) + btn('abil', 'Snoop', { id: 'snoop' }) + btn('abil', 'Steal', { id: 'steal' }) : ''); }
  else if (t.kind === 'corpse' && groundOne(t)) { const o = groundOne(t), d = SF.ITEMS[o.id]; body = `<b>${esc(groundName(t))}</b> <span class="note">${d && d.rare ? 'a rare · ' : ''}on the ground · ${dist(t, P).toFixed(1)} m</span>`; btns = `<button class="btn sm ac" data-a="tact">Pick up</button>`; }   // ground items
  else if (t.kind === 'corpse') { const ls = t.cont && Number.isFinite(t.cont.diedAt) ? SF.lootStatus(t.cont, P.id, GT) : { label: '' }; body = `<b>${esc(t.name)}</b> <span class="note">${t.mine ? ls.label + ' · ' : ''}${t.cont && !(t.online && !t.opened) ? t.cont.items.length + ' stacks' : t.full ? 'something inside' : ''} · ${dist(t, P).toFixed(1)} m</span>`; btns = `<button class="btn sm ac" data-a="tact">Open</button>${t.mon && !t.skinned ? '<button class="btn sm" data-a="skin">Carve</button>' : ''}${btn('abil', 'Examine', { id: 'forensic' })}`; }
  else if (t.kind === 'node') { const tier = t.skill === 'fishing' ? 0 : nodeTier(t.x, t.y), rw = t.skill === 'mining' || t.skill === 'lumberjacking'; const st = t.skill === 'fishing' ? '' : ' · ' + (rw ? nodeNote(t) : `${nodeStock(t.x, t.y).n} left`) + (isQuayNode(t.x, t.y) ? ' · training' : ''); body = `<b>${esc(cap1(rw ? nodeLabel(t) : t.name))}</b> <span class="note">${t.skill === 'forage' ? 'reagents · grade ' + (tier + 1) : SF.SKILL[t.skill].n + ' · grade ' + (tier + 1) + ' (needs ' + SF.NODE_TIER_MIN[tier] + ')'}${st} · ${Math.hypot(t.x + .5 - P.x, t.y + .5 - P.y).toFixed(1)} m</span>`; btns = `<button class="btn sm ac" data-a="tact">Gather</button>` + (rw ? `<button class="btn sm" data-a="survey">${t.skill === 'mining' ? 'Survey' : 'Read grain'}</button>` : ''); }
  const html = `<div class="trow">${body}<button class="x" data-a="desel" aria-label="Clear target">×</button></div>${btns ? '<div class="acts">' + btns + '</div>' : ''}`; if (el._h !== html) { el.innerHTML = html; el._h = html; }
}
const cap1 = s => s[0].toUpperCase() + s.slice(1);
/* QAF-070: the same line said again right after itself is shown once with a count; LOG itself keeps every line */
function logFold(ls) { const out = []; for (const l of ls) { const p = out[out.length - 1]; if (p && p.l.t === l.t && p.l.c === l.c) p.n++; else out.push({ l, n: 1 }); } return out; }
const logTxt = f => esc(f.l.t) + (f.n > 1 ? ` <span class="note">×${f.n}</span>` : '');
/* a phone shows the newest three lines and each sentence once (owner, 2026-12-28: "You dismount / You mount your horse" three times over, and a log as tall as the screen) */
function logShown(f) { return phoneUI() ? f.filter((a, i) => !f.some((b, j) => j > i && b.l.t === a.l.t)).slice(-3) : f.slice(-6); }
function renderLog() { const el = $('#log'); if (!el) return; const html = logShown(logFold(LOG.filter(l => GT - l.at < (l.keep || (l.kind === 'gm' ? 60 : 12))))).map(f => `<div style="color:${f.l.c}">${logTxt(f)}</div>`).join(''); if (el._h !== html || (html && !el.firstChild)) { el.innerHTML = html; el._h = html; } }

/* ---------- panels ---------- */
let PANEL = null, PTAB = null, ASSIGN = null, lootFar = false;   // lootFar: the open loot window is out of reach (2 m), its note shown
function resetInput() { PT = PT2 = null; JOY.on = false; JOY.sprint = false; RMB.on = false; HELD.clear(); RUNK.clear(); for (const key in KEYS) KEYS[key] = 0; }
addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => { if (document.hidden) resetInput(); });   // a hidden tab never hears the key going up
function openPanel(k, tab) { if (k === 'gear') { openCharacter(); return; } PANEL = k; PTAB = tab || null; LEAD.all = null; if (k === 'help' && P && P.cx && !(typeof ONW !== 'undefined' && ONW)) questEvent({ type: 'help' }); renderPanel(true); }   // batch 5: Where to Turn (online the server counts the Help page)   // v0.64: Gear, Equip and the paper doll are one Character window   // QA 2026-12-18 UX-05: a window opening never lets go of a held walking key, the right mouse or the stick (UO style: windows are not modal; a text field, chat, blur and a hidden tab still release them)
function closePanel() { PANEL = null; const el = $('#panel'); el.hidden = true; el._h = ''; if (P) P.lootOpen = null; }
const btn = (a, label, data, cls) => `<button class="btn sm ${cls || ''}" data-a="${a}"${Object.entries(data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${label}</button>`;
const iname = it => (it.qty > 1 ? it.qty + ' × ' : '') + SF.itemName(it) + (it.q ? ` (grade ${it.q + 1})` : '') + (it.quality === 'exceptional' ? ' · exceptional' : '') + (it.maker ? ` · by ${it.maker}` : '') + (SF.WORK_TOOLS[it.id] && !SF.ITEMS[it.id].stack ? ` · ${SF.toolUses(it)} uses` : '') + (it.cond !== undefined && SF.WEARABLE(it.id) ? ` · ${Math.round(it.cond)}/${it.maxc || 100}${it.cond <= 0 ? ' broken' : it.cond < .2 * (it.maxc || 100) ? ' worn' : ''}` : '') + (it.venom ? ` · venom ×${it.venom.charges}` : '') + (SF.weaponOf(it) ? ` · ${SF.weaponSkillName(it)}` : '');
function renderPanel(top) {
  if (!PANEL || !P) return; const el = $('#panel'); let r = null; try { r = PANELS[PANEL] && PANELS[PANEL](); } catch (e) { console.error(e); }   // a panel that fails to build closes cleanly instead of leaving the HUD hidden
  if (!r) { closePanel(); return; }
  const html = `<div class="ph sfh"><b>${esc(r[0])}</b>${r[2] || ''}<button class="x" data-a="close" aria-label="Close ${esc(r[0])}">×</button></div><div class="pb">${r[1]}</div>`; if (!top && el._h === html && !el.hidden) return;
  const sb = el.querySelector('.pb'); const st = sb && !top ? sb.scrollTop : 0, kind = PANEL, fresh = el.hidden || el.dataset.kind !== kind; el.dataset.kind = kind; el.innerHTML = html; el._h = html; el.hidden = false; el.querySelector('.pb').scrollTop = st;
  if (typeof placePanel === 'function') placePanel(fresh);
}
let bagSort = 'Category', bagUid = null;
const bagSymbols = { weapon:'⚔', shield:'⛨', armor:'♜', coin:'◉', ore:'◆', metal:'▰', timber:'▥', reagent:'✧', potion:'⚗', tool:'⚒', food:'❧', medic:'✚', ammo:'➶', cloth:'▧' };
/* Backpack icons v1.0.1 (src/backpack-icons.js): one atlas, looked up by the item's id; the atlas is set once as a CSS background
   so each tile only carries its offset. Items without a painted icon keep the category glyph. */
{ const st = document.createElement('style'); st.textContent = '.bagico{background-image:url(' + BAG_ICONS.src + ')}'; document.head.appendChild(st); }
function bagIcon(it, size) {
  const d = SF.ITEMS[it.id] || {}, r = BAG_ICONS.rect[it.id] || (d.icon && BAG_ICONS.rect[d.icon]);   // v0.91: a weapon without its own icon shows its stand-in's (SF.WEAPON_ICON_STANDIN), never the glyph
  if (!r) return '<i class="bagglyph" aria-hidden="true" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .6) + 'px">' + (bagSymbols[SF.ITEMS[it.id].cat] || '◇') + '</i>';
  const k = size / r[2];
  return '<i class="bagico" aria-hidden="true" data-icon="' + esc(it.id) + '" style="width:' + size + 'px;height:' + size + 'px;background-size:' + BAG_ICONS.w * k + 'px ' + BAG_ICONS.h * k + 'px;background-position:' + -r[0] * k + 'px ' + -r[1] * k + 'px"></i>';
}

// the same atlas tile, small, in front of item rows elsewhere (Character, loot, bank, shops, crafting)
const rowIcon = it => SF.ITEMS[it.id] ? bagIcon(it, 28) : '';

function bagStats(it) {
  const def = SF.ITEMS[it.id], weapon = SF.WEAPONS[def.wpn];
  const lines = [iname(it), cap1(def.cat || 'item') + ' · ' + SF.itemKg(it).toFixed(2) + ' kg'];
  if (weapon) { lines.push('Base damage ' + weapon.dmg.join('–') + ' · Reach ' + weapon.reach + ' m'); lines.push(SF.SKILL[weapon.skill].n + ' · ' + weapon.int.toFixed(1) + ' s · STR ' + weapon.str + (weapon.two ? ' · two-handed' : '')); if (weapon.proc) lines.push('Automatic: ' + SF.PROC.DEFS[weapon.proc].n); }
  if (def.armor && SF.ARMOR[def.armor] !== undefined) lines.push('Base armor ' + SF.ARMOR[def.armor]);
  if (!def.trade) lines.push('Protected');
  return '<div class="baghead">' + bagIcon(it, 56) + '<span>' + esc(lines[0]) + '</span></div>' + lines.slice(1).map(line => '<span>' + esc(line) + '</span>').join('');
}

function itemSkill(k, u, worn) {
  const it = findU(P.pack, u) || (worn ? Object.values(P.equip).find(x => x && x.uid === u) : null); if (!it) return; closePanel();
  if (k === 'picklock') return lockUse(it);
  if (k === 'untrap') return untrapUse(it);
  if (k === 'lockup') { const no = SF_LOCKS.lockRefusal(it, P.pack.items); if (no) return log(no, '#ffb070'); SF_LOCKS.lock(it); P.pack.ver++; snd('door.unlock', { key: 'P', gain: .5 }); return log(SF_LOCKS.LINES.locked(SF_LOCKS.level(it))); }
  if (k === 'unlock') { const no = SF_LOCKS.unlockRefusal(it, P.pack.items); if (no) return log(no, '#ffb070'); SF_LOCKS.unlock(it); P.pack.ver++; snd('door.unlock', { key: 'P', gain: .5 }); return log(SF_LOCKS.LINES.unlocked, '#ffe08a'); }
  if (k === 'arm') { it.armed = true; it.power = it.power || 20; P.pack.ver++; return log(`You arm the box's trap (power ${it.power}).`); }
  if (ITEM_SKILL[k]) return ITEM_SKILL[k](it);
}
function bagActions(it) {
  const d = SF.ITEMS[it.id]; let a = '';
  if (d.slot) a += btn('equip', 'Equip', { u: it.uid });
  if (d.use === 'consume') a += btn('useitem', 'Use', { id: it.id });
  if (d.use === 'bandage') a += btn('useitem', 'Bandage self', { id: it.id }) + btn('bandother', 'Bandage other', {});
  if (d.use === 'eat') a += btn('useitem', 'Eat', { id: it.id, u: it.uid });
  if ((d.deed || d.survey) && typeof hsBagBtn === 'function') a += hsBagBtn(it);   // MP-08h-02: place a house, survey land (online)
  if (d.vendor && typeof vnBagBtn === 'function') a += vnBagBtn(it);   // UOR-4a: place a vendor (online)
  if (d.use || SF.CONSUMABLES[it.id]) a += btn('assign', 'Slot', { k: 'item', id: it.id });
  if (d.use === 'bandage') a += btn('assign', 'Slot other', { k: 'act', id: 'bandother' });
  if (SF.WEARABLE(it.id) && (it.cond !== undefined && it.cond < (it.maxc || 100))) a += btn('repair', 'Repair', { u: it.uid });
  a += magicItemActions(it) + dyebooksItemActions(it) + kegItemActions(it) + disguiseItemActions(it) + (typeof shipItemActions === 'function' ? shipItemActions(it) : '');   // UOR-1c / UOR-9b; UOR-6 ship deeds
  a += btn('appraise', 'Identify', { u: it.uid });
  if (it.id === 'lockbox') a += it.locked ? (SF_LOCKS.keyIn(P.pack.items, it) ? btn('skitem', 'Unlock', { k: 'unlock', u: it.uid }) : '') + btn('skitem', 'Pick lock', { k: 'picklock', u: it.uid }) : btn('skitem', 'Lock', { k: 'lockup', u: it.uid });   // a key that fits opens it (shared/locks.js)
  if (it.id === 'trapbox') a += it.armed ? btn('skitem', 'Remove trap', { k: 'untrap', u: it.uid }) : btn('skitem', 'Arm', { k: 'arm', u: it.uid });
  if (d.poisonLvl) a += btn('abil', 'Poison…', { id: 'poison' });
  if (SF.weaponOf(it) || (d.slot && d.slot !== 'weapon' && d.cat !== 'jewelry')) a += btn('skitem', 'Arms Lore', { k: 'armslore', u: it.uid });
  if (d.use === 'eat' || d.cat === 'potion') a += btn('skitem', 'Taste', { k: 'taste', u: it.uid });
  if (d.quest && GQD[d.quest].ends && gqReady(d.quest)) a += btn('gqkeep', GQD[d.quest].ends.keep.btn, { q: d.quest });   // an errand's thing may be kept instead of handed in (GQD.LT1)
  if (it.id === 'sosnote') a += btn('dsread', 'Read', { u: it.uid });   // UOR-6d (src/deepsea.js)
  if (it.id === 'tmap') a += btn('skitem', it.decoded ? 'Where?' : 'Decode', { k: 'decode', u: it.uid }) + (it.decoded && !it.dug ? btn('abil', 'Dig', { id: 'dig' }) : '');
  if (it.id === 'kindling') a += btn('abil', 'Light', { id: 'camp' });
  if (it.id === 'bedroll') a += btn('abil', 'Make camp', { id: 'camp' });   // beside your own secure fire; without one the camp lines say what is missing
  if (d.trade) a += btn('drop', 'Drop', { u: it.uid });
  return a;
}
/* ---------- the Skills page: classic groups, real or displayed values to 0.1, locks, search, one-tap use, help, prerequisites ---------- */
const SKUI = { real: false, q: '', closed: {} };
let PICKT = null;   // a pending creature/item target for a skill (src: pickTarget)
// skill → ability id for the one-tap Use button (abilities live in ABIL, or are the hide/track/meditate built-ins)
const SKILL_ABIL = { anatomy: 'anatomy', hiding: 'hide', tracking: 'track', meditation: 'meditate', detectinghidden: 'detect', animaltaming: 'tame', veterinary: 'vet',
  peacemaking: 'peace', enticement: 'entice', provocation: 'provoke', stealing: 'steal', poisoning: 'poison', stealth: 'stealth', animallore: 'lore', evaluatingintelligence: 'evalint',
  itemidentification: 'itemid', armslore: 'armslore', musicianship: 'play', begging: 'beg', camping: 'camp', forensicevaluation: 'forensic', herding: 'herd', snooping: 'snoop',
  spiritspeak: 'spirit', tasteidentification: 'taste', lockpicking: 'picklock', removetrap: 'untrap', cartography: 'draw', inscription: 'scribe' };
const ABIL_LIST = [['bandother', 'Bandage other (Healing: an ally or a player ghost)'], ['anatomy', 'Anatomy'], ['evalint', 'Evaluating Intelligence'], ['hide', 'Hiding'], ['stealth', 'Stealth (while hidden, 80 Hiding)'],
  ['detect', 'Detecting Hidden'], ['track', 'Tracking'], ['meditate', 'Meditation'], ['tame', 'Animal Taming'], ['lore', 'Animal Lore'], ['vet', 'Veterinary'], ['feed', 'Feed a pet'], ['herd', 'Herding (crook)'],
  ['play', 'Musicianship'], ['peace', 'Peacemaking'], ['entice', 'Enticement'], ['discordance', 'Discordance (Enticement)'], ['provoke', 'Provocation'], ['callpet', 'Call back a pet\'s spirit (Veterinary)'], ['freepet', 'Let a pet\'s spirit go'], ['snoop', 'Snooping'], ['steal', 'Stealing'], ['poison', 'Poisoning'], ['picklock', 'Lockpicking'],
  ['untrap', 'Remove Trap'], ['beg', 'Begging'], ['camp', 'Camping'], ['forensic', 'Forensic Evaluation'], ['spirit', 'Spirit Speak'], ['armslore', 'Arms Lore'], ['itemid', 'Item Identification'], ['taste', 'Taste Identification'],
  ['trap', 'Set a snare (a tinker\'s snare kit)']];
function useAbility(id) { if (ABIL[id]) return ABIL[id].fn(); const f = { hide, track, meditate }[id]; if (f) return f(); }
function skillsPanel() {
  const tot = SF.totalSkill(P), q = SKUI.q.trim().toLowerCase();
  let h = `<div class="sktop"><input id="skq" type="search" placeholder="Search skills" value="${esc(SKUI.q)}" autocomplete="off" aria-label="Search skills">${btn('skview', SKUI.real ? 'Showing real' : 'Showing displayed')}</div>`;
  h += ghLine();   // Greenhand time left (src/greenhand.js)
  h += `<div class="note">Real total ${f1(tot)} / 700.0 · ▲ raise · ■ hold · ▼ lower (gives points back at the cap). ${SKUI.real ? 'Real values: what you trained.' : 'Displayed values include a small lift from your stats; the real value counts toward 700.'}</div>`;
  if (P.skillPool > 0) h += `<div class="sec">Skill reform</div><p class="note">${f1(P.skillPool)} trained points from skills that merged or were retired are waiting. Tap +1.0 on a skill to place them (never past 100.0 or the 700.0 total).</p>`;
  const tch = teachMap();
  const trained = g => SF.SKILLS.some(sk => sk[2] === g && P.skills[sk[0]].v > 0);   // groups holding something you have trained come first: a new character's three skills sat under 'Miscellaneous' and 'Combat' among 49 rows
  for (const [g, gn] of SF.SKILL_GROUPS.slice().sort((a, b) => trained(b[0]) - trained(a[0]))) {
    const rows = SF.SKILLS.filter(sk => sk[2] === g && (!q || sk[1].toLowerCase().includes(q) || (SF.SKILL_TIP[sk[0]] || '').toLowerCase().includes(q)));
    if (!rows.length) continue; const sum = rows.reduce((a, sk) => a + P.skills[sk[0]].v, 0), shut = SKUI.closed[g] && !q;
    h += `<button class="skgrp" data-a="skgrp" data-g="${g}" aria-expanded="${!shut}">${shut ? '▸' : '▾'} ${gn} <span class="note">${f1(sum)}</span></button>`;
    if (shut) continue;
    rows.sort((a, b) => (P.skills[b[0]].v > 0) - (P.skills[a[0]].v > 0));   // what you have trained leads its group
    for (const [k, n] of rows) {
      const s = P.skills[k], D = SF.SKILL[k], lk = s.lock === 'raise' ? '▲' : s.lock === 'hold' ? '■' : '▼', v = SKUI.real ? s.v / 10 : sv(k), ab = SKILL_ABIL[k];
      const badge = D.state === 'pending' ? ' <span class="badge pend">pending</span>' : D.state === 'partial' ? ' <span class="badge part">partial</span>' : '';
      const req = SF.SK.REQUIRES[k] && !SF.SK.meetsReq(P, k) ? ` <span class="badge req">needs ${esc(SF.SK.reqText(k))}</span>` : '';
      h += `<div class="row ${D.live ? '' : 'na'}" title="${esc(D.help)}">${D.live && typeof tuSquare === 'function' ? tuSquare(k) : ''}<span class="nm">${n}${badge}${req}<br><span class="note">${esc(D.help)}</span>${teachLine(k, tch)}</span><span class="v">${v.toFixed(1)}</span>${P.skillPool > 0 && s.v < SF.SKILL_MAX ? btn('pool', '+1.0', { k }) : ''}${D.live && ab && (ABIL[ab] || ['hide', 'track', 'meditate'].includes(ab)) ? btn('skuse', 'Use', { k }) : ''}${btn('lock', lk, { k })}</div>`;
    }
  }
  h += '<div class="sec">Recent skill checks</div>' + (SKLOG.slice(-14).reverse().map(l => `<div class="note">${SF.SKILL[l.k].n}: ${esc(l.r)}</div>`).join('') || '<p class="note">None yet.</p>');
  return ['Skills', h];
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'skq') { SKUI.q = e.target.value; renderPanel(); } });
/* ---------- NPC trainers (src/skills.js SK.TRAINERS): each profession teaches its own skills up to 33.0 at 1 gold per 0.1 ----------
   The player chooses how far each lesson goes (owner, 2026-12-03: "2 or 20 or 33", the trainer's limit 33.0): a "Train to" value
   per skill, quick picks, and the price shown before paying. A lesson is paid in full or not given; it never takes the whole purse. */
const trainerRole = n => n && n.role;
const teachesHere = n => !!(SF.SK.TRAINERS[trainerRole(n)] && !SHOPS[n.role] && !(n.life && n.life.doing === 'sleep'));
const TRUI = {};   // per skill: the value (tenths) the player wants to reach; kept while the panel redraws
/* unchosen, a lesson goes to 33.0 when the purse pays for it, else as far as the purse goes; the price is shown either way */
/* unchosen, a lesson buys about 30% of the purse (3.0 for a new character's 100 gold) so food and bandages stay affordable; the quick picks reach further */
const trainTo = k => { const v = P.skills[k] ? P.skills[k].v : 0, t = TRUI[k]; if (Number.isFinite(t) && t > v) return Math.min(SF.SK.TRAIN_CAP, t);
  const gold = SF.count(P.pack, 'gold'), afford = P.freeLessons > 0 ? SF.SK.TRAIN_CAP : v + Math.min(Math.floor(gold / SF.SK.TRAIN_PRICE), Math.max(1, Math.floor(gold * .3 / SF.SK.TRAIN_PRICE))); return afford > v ? Math.min(SF.SK.TRAIN_CAP, afford) : SF.SK.TRAIN_CAP; };
function trainQuoteUI(k) { return SF.SK.trainQuote(P, k, SF.count(P.pack, 'gold'), P.freeLessons > 0, trainTo(k)); }
function trainOffer(k) { const q = trainQuoteUI(k);
  if (q.ok) return { ok: true, text: `+${f1(q.tenths)} to ${f1(q.to)} · ${q.price ? q.price + ' gold, ' + (SF.count(P.pack, 'gold') - q.price) + ' left' : 'free'}` };
  return { ok: false, text: q.short ? `+${f1(q.tenths)} costs ${q.price} gold; thou hast ${SF.count(P.pack, 'gold')}` : q.reason }; }
function trainerRows(n) {
  const gold = SF.count(P.pack, 'gold'), free = P.freeLessons > 0, cap = f1(SF.SK.TRAIN_CAP);
  let h = `<p class="note">Choose how far each lesson goes, up to ${cap}. One gold for each tenth of a point; the price is shown before you pay. Skills on Hold or Lower cannot be taught.${free ? ` You still have ${P.freeLessons} free lesson${P.freeLessons > 1 ? 's' : ''} from before.` : ''}</p>`;
  for (const k of SF.SK.TRAINERS[trainerRole(n)] || []) {
    const s = P.skills[k], top = SF.SK.trainQuote(P, k, 1e9, true);   // can this skill be taught at all (lock, 33.0, 700 cap, prerequisites)?
    if (!top.ok) { h += `<div class="row trn-row"><span class="nm">${SF.SKILL[k].n} <span class="note">${f1(s.v)}</span><br><span class="note">${esc(top.reason)}</span></span></div>`; continue; }
    const to = trainTo(k), o = trainOffer(k), plus = t => Math.min(top.to, s.v + t), afford = free ? top.to : Math.min(top.to, s.v + Math.floor(gold / SF.SK.TRAIN_PRICE));
    const seen = new Set([top.to]), chip = (t, label, last) => { if (t <= s.v || (!last && seen.has(t))) return ''; seen.add(t); return btn('trto', label, { k, t }, t === to ? 'on' : ''); };
    h += `<div class="row trn-row"><span class="nm">${SF.SKILL[k].n} <span class="note">${f1(s.v)}</span><br>`
      + `<label class="note">Train to <input class="trn" type="number" inputmode="decimal" data-k="${k}" min="${f1(s.v + 1)}" max="${f1(top.to)}" step="0.1" value="${f1(Math.min(to, top.to))}" aria-label="Train ${esc(SF.SKILL[k].n)} to"></label> `
      + chip(plus(10), '+1') + chip(plus(50), '+5') + chip(plus(100), '+10') + (afford > s.v && afford < top.to ? chip(afford, 'Purse') : '') + chip(top.to, f1(top.to), true)
      + `<br><span class="note" id="trq-${k}">${esc(o.text)}</span></span><span class="v">${o.ok ? btn('train', 'Learn', { k }) : btn('train', 'Learn', { k }).replace('<button', '<button disabled')}</span></div>`;
  }
  return h;
}
/* typing a value updates the price in place (a redraw would take the focus away) */
document.addEventListener('input', e => { const t = e.target; if (!t || !t.classList || !t.classList.contains('trn') || !P) return; const k = t.dataset.k; if (!P.skills[k]) return;
  const v = parseFloat(String(t.value).replace(',', '.')); TRUI[k] = Number.isFinite(v) ? Math.round(v * 10) : NaN;
  const o = trainOffer(k), q = document.getElementById('trq-' + k), b = t.closest('.row') && t.closest('.row').querySelector('[data-a=train]');
  if (q) q.textContent = o.text; if (b) b.disabled = !o.ok; });
/* what a new Abeerdoom character is pointed to by the skills it chose; suggestions only: nothing is accepted until you speak to the giver.
   k: { skill: points }; quiet: the journal's list without the lines (a later login online) */
function startRecs(k, quiet) {
  const recs = [], say = (t, q) => { if (!quiet && (!q || gq(q).s === 'none')) log(t, '#ffe08a'); };   // q: a lesson already taken or done is not offered again (its line came after the reward)
  if (k.mining > 0) { recs.push({ q: 'FI1', skills: ['Mining'] }); say('You chose Mining. Greta Delve, the mine foreman, offers First Iron at the King’s Mine, north-east of the city. Open the journal to track her, or ignore it: the court and the whole realm stay open.', 'FI1'); }
  const fight = TUT_MELEE.filter(s => k[s] > 0); if (fight.length) { recs.push({ q: 'BW1', skills: fight.map(s => SF.SKILL[s].n) }); say(`You chose ${fight.map(s => SF.SKILL[s].n).join(' and ')}. Sergeant-at-arms Roderic Hale drills recruits at the Royal Barracks in the castle courtyard: A Blade for the Watch. Open the journal to track him.`, 'BW1'); }
  if (k.blacksmithy > 0) { recs.push({ q: 'ED1', skills: ['Blacksmithy'] }); say('You chose Blacksmithy. Tobias Ironhand at the mine forge offers An Edge for Hammer & Mail. Open the journal to track him.', 'ED1'); }
  if (k.magery > 0) { recs.push({ q: 'MG1', skills: ['Magery'] }); say('You chose Magery. Magister Vell Arrant at the Azure Spire offers A First Spell. Open the journal to track him.', 'MG1'); }
  /* everyone else is sent to one person too (2026-12-23): the giver for their strongest skill that has starter work, else the banker,
     whose lesson every newcomer in a full-loot land needs. Before, an archer, a tamer, a rogue or a bard left the court with no one to go to. */
  if (!recs.length) { const more = { animaltaming: 'TM1', archery: 'WM1', healing: 'BD1', hiding: 'HD1', stealing: 'HD1', lockpicking: 'HD1', lumberjacking: 'TJ1', carpentry: 'TJ1', fishing: 'FS1', camping: 'CF1', cooking: 'FS1', bowcraft: 'TJ1', veterinary: 'TM1', animallore: 'TM1' };
    const T = Object.keys(k).filter(s => k[s] > 0).sort((a, b) => k[b] - k[a])[0], tm = T && !more[T] && teachMap()[T]; if (tm) say(`You chose ${SF.SKILL[T].n}. ${tm.n.name.split(',')[0]} teaches it; the Skills window shows the way, and to a teacher of any other skill.`);   // a trade with no starter errand: its own teacher at least (a visitor asked where the tinker was)
    const top = Object.keys(more).filter(s => k[s] > 0 && GQD[more[s]]).sort((a, b) => k[b] - k[a])[0], q = top ? more[top] : (GQD.BK1 ? 'BK1' : null);
    if (q) { const d = GQD[q], G = GUILDS.find(g => g.k === d.guild) || {}, who = (G.giver || G.who || 'A keeper').split(',')[0];
      recs.push({ q, skills: top ? [SF.SKILL[top].n] : [] }); say(`${top ? 'You chose ' + SF.SKILL[top].n + '. ' : ''}${who} ${G.where || 'in the city'} offers ${d.n}. Open the journal to track ${top ? 'them' : 'the bank'}, or ignore it: the whole realm stays open.`, q); } }
  if (recs.length) P.cx.recs = recs;
  return recs;
}
/* trainer onboarding: the nearest teacher (an arms trainer first), with a compass word and what they teach. short: help-panel form. */
function trainerHint(short) {
  /* QA-032: first the nearest teacher of a skill this character already has and can still learn (a mage is sent to the mage, not the barracks); else the old rule, an arms trainer first */
  const teaches = e => !e.gone && e.kind === 'npc' && SF.SK.TRAINERS[e.role] && e.role !== 'guard' && e.role !== 'outlaw';
  const mine = k => { const s = P.skills[k]; return !!s && s.v > 0 && SF.SK.trainQuote(P, k, 1e9, true).ok; };
  let best = null, bd = 1e9;
  for (const e of ents) { if (!teaches(e) || !SF.SK.TRAINERS[e.role].some(mine)) continue; const d = dist(e, P); if (d < bd) { bd = d; best = e; } }
  if (!best || bd > 400) { best = null; bd = 1e9; const teach = e => !e.gone && e.kind === 'npc' && SF.SK.TRAINERS[e.role] && !SHOPS[e.role] && e.role !== 'guard' && e.role !== 'outlaw';
    for (const arms of [true, false]) { for (const e of ents) { if (!teach(e) || (arms && e.role !== 'trainer')) continue; const d = dist(e, P); if (d < bd) { bd = d; best = e; } } if (best && bd <= 160) break; } }
  if (!best || bd > 400) return short ? '' : 'Townsfolk teach the skills of their trade for gold. Tap one to see what they teach.';
  const who = best.name.split(',')[0], where = bd < 6 ? 'right beside you' : `${Math.round(bd)} paces ${mypDirection(best.x - P.x, best.y - P.y)} of here`;
  const list = SF.SK.TRAINERS[best.role].slice(), sk = list.sort((a, b) => (mine(b) ? 1 : 0) - (mine(a) ? 1 : 0)).slice(0, 4).map(k => SF.SKILL[k].n).join(', ');
  /* QA-22 (QA PR #708): a character whose chosen skills are all past what teachers offer (a Blacksmith: Blacksmithy and Mining 50) is
     not sent to an unrelated teacher as if that were the next step. Lead with the work that raises those skills (the creator's
     suggestions, the same ones the journal lists), then name the teacher as optional, for a second line of skills. */
  const own = Object.keys(P.skills).filter(k => SF.SKILL[k] && P.skills[k].v > 0), past = own.filter(k => !mine(k)).sort((a, b) => P.skills[b].v - P.skills[a].v);
  if (own.length && !own.some(mine) && !SF.SK.TRAINERS[best.role].some(k => own.includes(k))) {
    const nm = past.slice(0, 3).map(k => SF.SKILL[k].n), names = nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0];
    const givers = []; for (const r of (P.cx && P.cx.recs) || []) { const d = GQD[r.q], n = d && gq(r.q).s !== 'done' ? gqNpc(d) : null; if (n && !givers.includes(n.name.split(',')[0])) givers.push(n.name.split(',')[0]); }
    const work = givers.length ? `${givers.join(' and ')} ${givers.length > 1 ? 'have' : 'has'} work that raises them (open the journal to track them)` : 'mine, craft and practise to raise them';
    return short ? `Your ${names} are already past what teachers offer (${f1(SF.SK.TRAIN_CAP)}). Optional: ${who} (${where} now) teaches ${sk}.`
      : `Your ${names} ${nm.length > 1 ? 'are' : 'is'} already past what townsfolk teach (${f1(SF.SK.TRAIN_CAP)}), so ${nm.length > 1 ? 'they rise' : 'it rises'} by working: ${work}. Optional, for a second line of skills: ${who}, ${where}, teaches ${sk} for gold.`;
  }
  return short ? `${who} (${where} now) teaches ${sk}.` : `Townsfolk teach their trade's skills for gold, up to ${f1(SF.SK.TRAIN_CAP)}. ${who}, ${where}, teaches ${sk}: tap them, choose how far to learn and see the price before you pay.`;
}
/* A trainer who also gives starter work (Hale has four tasks, Brother Cael two) shows Lessons and Work as tabs, as a shop does: the work used to sit under the whole lesson list, a screen or four down on a phone. Work opens first when something is ready to hand in or pay out. */
function trainerPanel() { const n = P.talkTo; if (!npcAvail(n) || dist(n, P) > 4) return null; const work = gqHere(n), gold = `<div class="note" style="text-align:right">${SF.count(P.pack, 'gold')} gold</div>`;
  const stab = typeof stableBlock === 'function' ? stableBlock(n) : '';   // UOR-5a: a stablemaster's panel opens with the stable
  if (!work.length) return [n.name, gold + stab + trainerRows(n)];
  const tab = PTAB === 'work' || PTAB === 'learn' ? PTAB : (work.some(id => gqReady(id) || (gq(id).s === 'done' && gqOwed(id)) || (id === (P.cx && P.cx.track) && gq(id).s === 'none')) ? 'work' : 'learn');   // the work you were sent here for opens first; online sets PTAB 'buy' for every counter
  PTAB = tab;   // sticky: after a hand-in the next task (or the pay-out) stays on screen instead of the panel flipping back to the lessons
  return [n.name, `<div class="tabs">${btn('tab', stab ? 'Stable' : 'Lessons', { t: 'learn' }, tab === 'learn' ? 'ac' : '')}${btn('tab', 'Work' + (work.some(id => workOffer(id) && !workWaits(id)) ? ' !' : ''), { t: 'work' }, tab === 'work' ? 'ac' : '')}<span class="note" style="margin-left:auto">${SF.count(P.pack, 'gold')} gold</span></div>` + (tab === 'work' ? workHtml(n, work) : stab + trainerRows(n))]; }
/* natural attributes with their locks (src/stats.js). Effective values (spells, equipment) show beside when they differ. */
function statRowsHtml() { const b = SF.STATS.natural(P), L = P.statLocks || SF.STATS.newLocks(), sym = { raise: '▲', hold: '■', lower: '▼' };
  return SF.STATS.KEYS.map(k => { const eff = k === 'dex' ? P.dex + (P.eqDex || 0) : P[k]; const tip = SF.STATS.NAME[k] + ' is trained by ' + SF.STATS.trainedBy(k).join(', ');
    return `<span title="${esc(tip)}">${SF.STATS.NAME[k]}</span><span><button class="lk lk-${L[k]}" data-a="statlock" data-k="${k}" aria-label="${SF.STATS.NAME[k]} lock: ${L[k]} (tap to change)" title="${L[k]}">${sym[L[k]]}</button> ${b[k]}${eff !== b[k] ? ` <span class="note">(${eff} now)</span>` : ''}</span>`; }).join(''); }
const PANELS = {
  skills: () => skillsPanel(),
  spells: () => spellbookPanel(),
  keys: () => keysPanel(),
  abilities: () => ['Abilities', `<p class="note">Use now or put an action on a hotbar slot. Every skill with a use is here; the Skills page has the same Use buttons.</p>` + ABIL_LIST.filter(([id]) => ABIL[id] || ['hide', 'track', 'meditate'].includes(id)).map(([id, n]) => `<div class="row"><span class="nm">${n}${cdLeft(id) > 0 ? ` <span class="note">${Math.ceil(cdLeft(id))} s</span>` : ''}</span>${btn('abil', 'Use', { id })}${btn('assign', 'Slot', { k: 'act', id })}</div>`).join('')],
  snoop: () => { const e = SNOOP; if (!e || e.gone || dist(e, P) > SF.SK.STEAL.range + .5) { SNOOP = null; return null; } const pack = npcPack(e);
    return [`${cap1(e.name || (MON[e.type] || {}).n)}'s pack`, '<p class="note">You peek inside. Stealing an item takes a moment, and you may be noticed.</p>' + (pack.items.map(it => `<div class="row">${rowIcon(it)}<span class="nm">${esc(SF.itemName(it))}${it.qty > 1 ? ' ×' + it.qty : ''}</span><span class="v">${SF.unitWt(it).toFixed(1)} wt</span>${SF.ITEMS[it.id].trade ? btn('stealit', 'Steal', { u: it.uid }) : ''}</div>`).join('') || '<p class="note">Empty.</p>')]; },
  track: () => { const n = sv('tracking'); let h = `<p class="note">Range about ${Math.round(SF.SK.trackRange(n))} m. Choose what to look for, then whose trail to follow.</p><div class="grid2">${Object.entries(SF.SK.TRACK_KINDS).map(([k, l]) => btn('trackk', l, { k }, TRACKUI && TRACKUI.kind === k ? 'ac' : '')).join('')}</div>`;
    if (TRACKUI) h += TRACKUI.list.filter(e => !e.gone).map((e, i) => `<div class="row"><span class="nm">${esc(cap1(e.name || (MON[e.type] || {}).n || 'someone'))}</span><span class="v">${Math.round(dist(e, P))} m</span>${btn('trackf', 'Follow', { i })}</div>`).join('');
    return ['Tracking', h]; },
  poison: () => { const pots = poisonPotions(), w = poisonableWeapon(), foods = P.pack.items.filter(i => SF.ITEMS[i.id].use === 'eat' && !i.poison);
    if (!pots.length) return ['Poisoning', '<p class="note">You have no poison potions. Alchemy makes them at a still (lesser, regular, greater, deadly).</p>'];
    let h = '<p class="note">Choose a poison and what to apply it to: a bladed or piercing weapon in hand, or food. The potion is used whether or not you succeed.</p>';
    for (const p of pots) { const lvl = SF.ITEMS[p.id].poisonLvl, win = SF.SK.POISON_WIN[lvl]; h += `<div class="sec">${esc(SF.ITEMS[p.id].n)} ×${p.qty} <span class="note">Poisoning ${win[0]}–${win[1]}</span></div><div class="row">`;
      h += w ? btn('poisonapply', 'On ' + esc(SF.itemName(w)), { u: p.uid, t: 'weapon' }) : '<span class="note">No bladed or piercing weapon in hand.</span>';
      for (const f of foods.slice(0, 4)) h += btn('poisonapply', 'On ' + esc(SF.ITEMS[f.id].n), { u: p.uid, t: f.uid }); h += '</div>'; }
    return ['Poisoning', h]; },
  assign: () => ['Choose a slot', `<p class="note">Assign ${esc(ASSIGN.k === 'spell' ? SF.SPELL[ASSIGN.id].n : ASSIGN.k === 'item' ? SF.ITEMS[ASSIGN.id].n : (ABIL[ASSIGN.id] ? ABIL[ASSIGN.id].n : (actionOfBar(ASSIGN) || { n: ASSIGN.id }).n))} to:</p><div class="grid2">${P.hotbar.map((_, i) => btn('setslot', 'Slot ' + (i + 1) + ': ' + esc(slotLabel(P.hotbar[i])[0]), { i })).join('')}</div>`],
  loot: () => { const c = P.lootOpen; if (!c || c.gone) return null; const ls = c.cont && Number.isFinite(c.cont.diedAt) ? SF.lootStatus(c.cont, P.id, GT) : { label: '' }; let h = `<div class="note">${c.mine ? 'Your body · ' : ''}${ls.label ? esc(ls.label) + ' · ' : ''}${c.kind === 'chest' ? 'relocks' : 'crumbles'} in ${Math.ceil((c.expires - GT) / 60)} min · carrying ${carriedText()}</div>`;
    if (dist(c, P) > 2) h += '<p class="note" style="color:#ffb070">Out of reach: move within 2 m to take anything.</p>';
    if (!c.cont.items.length) h += '<p class="note">Empty.</p>'; else h += btn('takeall', 'Take all', {}, 'ac');
    for (const it of c.cont.items) h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${btn('take', 'Take', { u: it.uid })}${it.qty > 1 ? btn('take', 'Half', { u: it.uid, half: 1 }) : ''}</div>`;
    if (c.mon && !c.skinned) h += '<p>' + btn('skin', 'Carve the remains', {}) + '</p>';
    return [cap1(c.name), h]; },
  bank: () => { const bw = P.talkTo && npcAvail(P.talkTo) ? gqHere(P.talkTo) : [], bankNow = id => gq(id).s === 'active' || (gq(id).s === 'done' && (gqOwed(id) || leadTop(id)));   /* the banker's work: what is in hand on top (to claim it) or was just handed in (with what comes next), the rest under your own things */ let h = `<div class="note">Bank storage is safe when you die. One account at every bank in Anniabreen, and at a camp's strongbox.</div>${btn('depgold', 'Deposit all gold', {}, 'ac')}${leadFirst(bw.filter(id => bankNow(id))).map(gqBlock).join('')}<div class="sec">Bank (${SF.count(P.bank, 'gold')} gold)</div>`;
    h += noteRow();   // UOR-1a: write a bank note
    if (!P.bank.items.length) h += '<p class="note">Empty.</p>'; for (const it of P.bank.items) h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${it.id === 'bank_note' ? btn('notecash', 'Cash', { u: it.uid }, 'ac') : ''}${it.qty > 1 && SF.ITEMS[it.id].stack ? `<input id="bankq-${it.uid}" type="number" inputmode="numeric" min="1" max="${it.qty}" step="1" value="${Math.max(1, Math.floor(it.qty / 2))}" style="width:5em" aria-label="How many to take out">${btn('wd', 'Take', { u: it.uid, part: 1 })}` : ''}${btn('wd', it.qty > 1 ? 'Take all' : 'Withdraw', { u: it.uid })}</div>`;
    h += '<div class="sec">Pack</div>'; for (const it of P.pack.items) if (SF.ITEMS[it.id].trade) h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${it.id === 'bank_note' ? btn('notecash', 'Cash', { u: it.uid }, 'ac') : ''}${btn('dep', 'Deposit', { u: it.uid })}</div>`;
    for (const s of SF.EQ.SLOT_IDS) { const it = P.equip[s]; if (it && SF.ITEMS[it.id].trade) h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))} <span class="note">worn</span></span>${btn('depeq', 'Deposit', { s })}</div>`; }
    const open = id => gq(id).s === 'none' && (!GQD[id].after || gq(GQD[id].after).s === 'done') && !gqShut(id); h += [...bw.filter(open), ...bw.filter(id => !open(id) && !bankNow(id))].map(gqBlock).join('');   // offers, then what is still locked or done
    return [P.talkTo ? P.talkTo.name : 'Bank', h]; },
  shop: () => { const n = P.talkTo; if (!npcAvail(n) || dist(n, P) > 4) return null; const stock = mktShopIds(n), work = gqHere(n), oc = typeof owShopNums === 'function' ? owShopNums(n) : null; const tab = PTAB || (work.some(id => gqReady(id) || (gq(id).s === 'done' && gqOwed(id)) || (id === (P.cx && P.cx.track) && gq(id).s === 'none')) ? 'work' : 'buy'); PTAB = tab;   /* sticky, as the trainer's: the keeper's last words after a hand-in stay up instead of flipping to Buy */ let h = `<div class="tabs">${btn('tab', 'Buy', { t: 'buy' }, tab === 'buy' ? 'ac' : '')}${btn('tab', 'Sell', { t: 'sell' }, tab === 'sell' ? 'ac' : '')}${SF.SK.TRAINERS[n.role] ? btn('tab', 'Lessons', { t: 'learn' }, tab === 'learn' ? 'ac' : '') : ''}${work.length ? btn('tab', 'Work' + (work.some(id => gq(id).s === 'none' && !gqShut(id)) ? ' !' : ''), { t: 'work' }, tab === 'work' ? 'ac' : '') : ''}${SF.NPC_REPAIR.roles[n.role] ? btn('tab', 'Repair', { t: 'repair' }, tab === 'repair' ? 'ac' : '') : ''}${typeof woCraft === 'function' && woCraft(n) ? btn('tab', 'Orders', { t: 'orders' }, tab === 'orders' ? 'ac' : '') : ''}<span class="note" style="margin-left:auto">${SF.count(P.pack, 'gold')} gold${tab === 'sell' && (oc ? oc.purse !== undefined : mktPurse(n) !== null) ? ' · keeper has ' + (oc ? oc.purse : mktPurse(n)) : ''}</span></div>`;
    { const tn = (tab === 'buy' || tab === 'sell') && typeof mktTradeNote === 'function' ? mktTradeNote(n) : ''; if (tn) h += `<div class="note">${esc(tn)}</div>`; }   // SBX-5: what this town has plenty of and lacks (shared/towntrade.js)
    if (tab === 'work') h += workHtml(n, work);
    else if (tab === 'learn') h += trainerRows(n);
    else if (tab === 'orders') h += woRows(n);   // crafting work orders (SBX-3, src/workorders-ui.js)
    else if (tab === 'repair') h += mypRepairRows();   // paid repairs at a crafting keeper (SF.NPC_REPAIR; src/mynoc-people.js)
    else if (tab === 'buy') for (const id of oc && oc.stock ? oc.stock.map(r => r.itemDef) : stock) { const p = oc && oc.stock ? oc.stock.find(r => r.itemDef === id).price : mktPriceOf(n, id), left = oc && oc.stock ? (oc.stock.find(r => r.itemDef === id).left || '') : mktLeft(n, id), out = left === 'sold out'; const st = SF.ITEMS[id].stack; h += `<div class="row">${rowIcon({ id })}<span class="nm">${esc(SF.itemName({ id, qty: 1 }))}${SF.shopPoor(id) ? ' <span class="note">Poor, shop-made</span>' : ''}${left ? ` <span class="note">${left}</span>` : ''}</span><span class="v">${p} gp</span>${out ? '' : btn('buy', 'Buy', { id, n: 1 })}${st && !out ? btn('buy', '×10', { id, n: 10 }) : ''}</div>`; }   // v0.92: today's price and what is left (src/market.js); online the server's shelf (MP-04-01)
    else { const kept = P.pack.items.filter(it => it.starter && SF.ITEMS[it.id] && SF.ITEMS[it.id].trade); if (kept.length) h += `<div class="note" data-sellnote="starter">Starter gear is never bought back: ${esc([...new Set(kept.map(it => SF.ITEMS[it.id].n))].join(', '))}.</div>`; }   // QA-20: say why those are missing instead of offering them
    if (tab === 'sell') for (const it of P.pack.items) { if (SF.npcSellRefusal(it)) continue; const p = oc && oc.offers ? oc.offers[it.sid] : mktSellPrice(n, it); if (p === undefined) continue; h += `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${SF.LOT_RATE[it.id] !== undefined && !(it.magic || it.charm) ? `<span class="v">${SF.lotGold(it, it.qty, p)} gp for ${it.qty}</span>${SF.lotGold(it, it.qty, p) >= 1 ? btn('sell', 'All', { u: it.uid, all: 1 }) : ''}` : `<span class="v">${p} gp ea</span>${btn('sell', 'Sell 1', { u: it.uid })}${it.qty > 1 ? btn('sell', 'All', { u: it.uid, all: 1 }) : ''}`}</div>`; }   // GP-01: a good under a coin each is sold by the lot
    return [n.name, h]; },
  trainer: () => trainerPanel(),
  log: () => ['Combat and system log', logFold(LOG.slice(-150)).reverse().map(f => `<div style="color:${f.l.c};padding:2px 0">${logTxt(f)}</div>`).join('')],
  picker: () => ['Which one?', PICK.map((e, i) => `<div class="row"><span class="nm">${esc(e.name)}</span><span class="v">${dist(e, P).toFixed(1)} m</span>${btn('pick', 'Select', { i })}</div>`).join('')],
  menu: () => optionsPanel(),
  quest: () => questPanel(), journal: () => journalPanel(),
  help: () => ['How to play', `<p><b>Move</b> with the floating stick on the left. Press <b>Sprint</b> to run faster; it drains ${SF.SPRINT_DRAIN} stamina a second (${SF.SPRINT_DRAIN * SF.EQ.ENCUMBRANCE[1].stam} with a heavy pack) and switches off when you run out. Tapping the world never moves you.</p><p><b>Target</b> by tapping a creature, person, corpse or resource, or press <b>Target</b> to cycle nearby creatures. Tap your portrait to target yourself.</p><p><b>Attack</b> arms your basic attack on the selected creature or person; with nothing selected it picks the nearest creature you can see (never a person). Enemy spells do the same. You swing whenever it is in reach and your weapon is ready. It never chases, picks targets, casts or loots for you. <b>Cancel</b> disarms and stops actions.</p><p><b>Combat</b> follows the classic rules: your weapon skill against the defender's sets the hit chance; Tactics, Anatomy and Strength set the damage; armor absorbs part of each blow; a shield parries with half your Parrying as a percent. Swing speed comes from the weapon and your current stamina. Bows and crossbows reload while you move, but you must stand still to aim, and the shot lands a second later.</p><p><b>First Aid</b>: the bandage slot treats you (${SF.firstAidTime('heal', true)} s; poison ${SF.firstAidTime('cure', true)} s). Tap an ally or a ghost and press <b>Bandage</b> to treat them (${SF.firstAidTime('heal', false)} s; poison ${SF.firstAidTime('cure', false)} s; resurrection ${SF.firstAidTime('res', false)} s at ${SF.FIRST_AID.resMin} Healing and Anatomy). Being hit makes your fingers slip and the bandage heal less. Wren, a sellsword by the plaza, will follow you if asked.</p><p><b>Spells</b>: tap a spell slot to prepare (stand still), it is then held for ${MG.HOLD} s; tap a target or tap the slot again to release, or Esc to let it go. Ground spells need a tap on the ground. Casting stows your weapon.</p><p><b>Interact</b> gathers, opens bodies and chests, disarms revealed snares, talks and uses stations in reach. The Sunken Bell, a drowned ruin on the shore just south-west of Abeerdoom's West Gate, leads down three levels to the Bellkeeper (an old hatch in north Ashfen still reaches its upper vault). Hollowdeep, the old mine in the Northern Ridge, goes three levels down to the Hollow Mother: each level is harder than the one above, and its rock faces hold better ore. The miners' old camp by its stairs still has a forge and an anvil.</p><p><b>Menu → Abilities</b> holds every skill you can use: Detect Hidden, Animal Taming, pet care, the bardic skills, Stealing, Poisoning and more. The <b>action bar</b> has ${HOTBAR_SLOTS} slots: drag a spell, skill or item onto one (on a phone, long press a slot).</p><p><b>Law</b>: your name is blue while innocent, grey while a criminal and red as a murderer. Attacking an innocent townsperson (press Attack twice to confirm) or being caught stealing makes you a criminal for two minutes: witnesses shout for the guards, and guards fight criminals and murderers inside their town. Anyone who attacks you first may be fought back lawfully. Killing an innocent is reported as a murder; five murders within 40 hours of play make you red, and townsfolk will not deal with you. The dead leave a body with what they carried: taking from an innocent's body in its first 90 seconds is a crime too. Townsfolk who die are back home ten minutes later. Beware the outlaws of the Ashfen camp: a cutthroat who preys on lone travellers in the wild, and a cutpurse who robs the dead. Once they are grey or red, anyone may fight them.</p><p><b>Death</b> in the wilderness leaves tradeable gear on your body for ${Math.round(SF.CORPSE_LIFE / 60)} minutes. On protected roads you keep your gear. Walk to a shrine or healer, or wait 12 s to return to your bound shrine. Bank what you cannot afford to lose.</p><p><b>Crafting</b>: Interact at the forge, anvil, bench, still or fire. Pick a category, then a recipe: the detail shows every input, the metal, your odds and what a failure costs before you commit. Mining and Blacksmithy mentors stand by the public forge.</p><p><b>Skills</b> are the 49 classic ones. They rise from real use while the task is still a challenge for you, to ${SF.SKILL_MAX / 10} each and ${SF.SKILL_CAP / 10} in all; set one to Lower to make room at the cap. Your Strength, Dexterity and Intelligence grow with the skills that use them (${SF.STAT_CAP} in all). Townsfolk teach their trades up to ${f1(SF.SK.TRAIN_CAP)} for a gold piece a tenth: tap a teacher, choose how far to learn (2.0, 20.0, 33.0…) and see the price before you pay. ${esc(trainerHint(true))}</p><p class="note">${helpKeys()}</p><p>Questions, ideas, or people to play with:</p>${sfDiscordHtml()}`] };
/* Options (v0.64): grouped settings; every earlier switch is still here with the same action */
function optionsPanel() {
  const seg = (a, cur, opts) => `<span class="seg" role="group">${opts.map(([v, l]) => btn(a, l, { v }, String(cur) === String(v) ? 'ac' : '')).join('')}</span>`;
  const row = (label, ctl, note) => `<div class="optrow"><span class="nm">${label}${note ? `<br><span class="note">${note}</span>` : ''}</span>${ctl}</div>`;
  const onoff = (a, on) => btn(a, on ? 'On' : 'Off', {}, on ? 'ac' : '');
  let h = '<div class="sec">Interface</div>';
  h += row('Backpack style', seg('optbag', SETTINGS.bagStyle === 'grid' ? 'grid' : 'classic', [['classic', 'Classic'], ['grid', 'Grid']]), 'Classic: a leather bag where items lie where you put them, as in the old game. Grid: tidy tiles with names. Switching never changes what you carry.');
  h += row('Window size', seg('optscale', uiScale(), [[.85, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Handheld']]), 'Handheld: bigger windows, health bars, log and buttons for a small sharp screen such as a Steam Deck.');
  h += row('Action bars', btn('abbars', 'Bars, size, spacing'), 'Show up to three more bars of twelve, horizontal or vertical; choose size and spacing, then Move bars to put them anywhere.');
  h += row('Movable windows', onoff('optmove', SETTINGS.winMove !== false), 'Drag a window by its title bar.');
  h += row('Remember window positions', onoff('optremember', SETTINGS.winRemember !== false));
  h += row('Window layout', btn('optreset', 'Reset layout'), 'Puts every window back in its first place. Classic bag arrangements are kept.');
  h += '<div class="sec">Controls</div><div class="grid2">' + btn('zoom', 'Zoom ×' + ZOOM) + btn('names', SETTINGS.names === false ? 'Names: off' : 'Names: on') + btn('mirror', SETTINGS.mirror ? 'Right-handed layout' : 'Left-handed layout') + btn('sprintt', SETTINGS.stickSprint ? 'Stick sprint: on (push far)' : 'Stick sprint: off (button only)') + btn('open', 'Controls', { p: 'keys' }) + btn('open', 'Abilities', { p: 'abilities' }) + '</div>';
  h += row('Controls hint', onoff('opthint', SETTINGS.ctrlHint !== false), 'A small box on the left that shows which key or controller button does what, for the window you have open.');
  h += row('Winter snow', onoff('optsnow', SETTINGS.snow !== false), 'During Hearthwake (18 December to 6 January): falling snow, and snow on the ground in towns. Turn it off on a slow phone; the festive lights stay.');
  h += row('Reduced gore', onoff('optgore', SETTINGS.gore === 'reduced'), 'Blood becomes dark water everywhere, Wyrmhold\'s severed heads carved wooden effigies, its carcasses sacks. Nothing else changes.');
  h += row('Reduced effects', onoff('optfx', SETTINGS.fx === 'reduced'), 'Fewer sparks, no bursts of light and no camera shake when a blow lands: calmer for the eyes, and lighter work for a slow phone.');
  if (typeof wxOptionRow === 'function') h += wxOptionRow(row, seg);   // UOR-9a (src/weather.js)
  if (typeof ONW !== 'undefined' && ONW && ONW.ignores) {   // MP-08a: online, the players whose speech you do not hear
    h += '<div class="sec">Ignored players</div>' + (ONW.ignores.length ? ONW.ignores.map(e => `<div class="row"><span class="nm">${esc(e.name || 'Someone')}</span>${btn('ignore', 'Hear again', { id: e.id, op: 'remove' })}</div>`).join('') : '<p class="note">Nobody. Choose another player, press ⋯ and Ignore to stop hearing what they say.</p>');
  }
  if (typeof ONW !== 'undefined' && ONW) h += '<div class="sec">Help</div>' + row('Game Masters', btn('hpopen', 'Page a Game Master'), 'Stuck, someone harassing you, a bug: page a Game Master, or ask to be helped to the nearest town.');   // MP-08d
  h += '<div class="sec">Sound</div><div class="grid2">' + btn('mute', muted ? 'Sound off' : 'Sound on') + btn('music', SFXA.musicOn ? 'Music on' : 'Music off') + '</div>'
    + `<div class="row"><span class="nm">Ambience</span><input type="range" min="0" max="100" step="5" data-vol="amb" value="${SETTINGS.ambVol === undefined ? 100 : SETTINGS.ambVol}" aria-label="Ambience volume"></div><div class="row"><span class="nm">Music</span><input type="range" min="0" max="100" step="5" data-vol="music" value="${SETTINGS.musicVol === undefined ? 100 : SETTINGS.musicVol}" aria-label="Music volume"></div><p class="note">Ambience is the wind, water, crowds and the world around you; music is the score.</p>`;
  h += '<div class="sec">Game</div><div class="grid2">' + (typeof ONW !== 'undefined' && ONW ? '' : btn('savenow', 'Save now')) + btn('open', 'How to play', { p: 'help' }) + btn('open', 'Event log', { p: 'log' }) + '</div>';
  if (!(typeof ONW !== 'undefined' && ONW)) h += `<p class="note" style="margin-top:12px">Anniabreen Online web slice · offline M1. ${btn('wipe', 'Delete character', {}, 'on')}</p>`;
  h += '<p class="note">Credits: some of the hit, fire, lightning and moongate effects are made with pixelfx, © 2026 Patch and © 2026 Hugo Duprez, MIT License.</p>';
  return ['Options', h];
}
let PICK = [];
function uiOpen(k) { openPanel(k); snd('ui.open'); }   // deliberate panel changes only, never on re-render

/* ---------- actions ---------- */
const findU = (c, u) => c.items.find(it => it.uid === +u);
const ACT = {
  bagsort: d => { bagSort = d.s; renderPanel(); },
  baginspect: d => { bagUid = bagUid === d.u ? null : d.u; renderPanel(); },
  close: () => { closePanel(); snd('ui.close'); }, open: d => uiOpen(d.p), bag: () => uiOpen('bag'), gear: () => uiOpen('gear'), skills: () => uiOpen('skills'), spells: () => uiOpen('spells'), menu: () => uiOpen('menu'), logp: () => uiOpen('log'),
  hudmenu: () => { toggleMenu(); }, map: () => { closeMenu(); openScreen('map'); snd('ui.open'); }, scrclose: () => { closeMenu(); closeScreen(); snd('ui.close'); }, mapfit: () => { mapFit(); drawMap(); }, mapall: () => { mapFit(true); drawMap(); }, mapme: () => { mapFindMe(); drawMap(); }, mapgoal: () => { mapShowGoal(); drawMap(); }, mapnear: () => { mapNearToggle(); drawMap(); }, mapgo: d => { mapGo(d.i); drawMap(); }, journal: () => { closeScreen(); uiOpen('journal'); },
  mgo: d => { closeMenu(true); closeScreen(); if (d.p === 'eqwin') openCharacter(); else ACT[d.p](); },
  qaccept: () => { if (Q().beacon !== 0) return; if (!atBrann()) return; const r = SF.addItem(P.pack, SF.newItem('wick', 1), cap()); if (!r.ok) return log(`You have no room for the wick (${r.reason}).`, '#ffb070');
    Q().beacon = 1; snd('quest.accept'); log('Quest accepted: A Light for the Quay. You receive a dry wick.', '#ffe08a'); say(P.talkTo || QW(), 'Lantern Road, north. Stick to the road.'); closePanel(); save(); },
  qwick: () => { if (Q().beacon !== 1 || hasWick()) return; if (!atBrann()) return; const r = SF.addItem(P.pack, SF.newItem('wick', 1), cap()); if (!r.ok) return log(`You have no room for the wick (${r.reason}).`, '#ffb070'); log('The Quaywarden hands you another wick.', '#ffe08a'); closePanel(); save(); },
  qturn: () => { if (Q().beacon !== 2) return; if (!atBrann()) return; const q = Q(); q.beacon = 3; q.owed = Object.assign({}, BEACON_REWARD); for (const i of SF.questGoods(P, [])) q.owed[i.id] = i.qty;   // done before paying: one reward only; what does not fit waits with Brann
    snd('quest.complete'); log('Quest complete: A Light for the Quay.', '#7ee08a'); payBeacon(true); log('Brine Road runs east to the gate. Past the gate pillars, full-loot wilderness rules begin.', '#ffb070'); save(); renderPanel(true); },
  qpay: () => { if (!atBrann()) return; payBeacon(); save(); renderPanel(true); },
  atk: () => { if (!armMash()) toggleArm(); }, war: () => toggleWar(), interact, tact: () => phoneTact(tgtActReach, () => targetAction(P.sel)), bandother: () => firstAidOther(), allycmd: d => allyCommand(d.c),
  pool: d => { const n = SF.assignPool(P, d.k, 10); if (n) { log(`${SF.SKILL[d.k].n} +${f1(n)} from the skill reform (${f1(P.skillPool)} left).`, '#7fd4ff'); save(); } else log('That skill or your total is at its cap.', '#ffb070'); renderPanel(); }, cancel: () => { if (P.armed) P.calmOn = P.armT || P.sel; P.armed = false; P.armT = null; if (P.prep || P.held) cancelCast(); AIM = null; if (PICKT) { PICKT = null; log("Targeting cancelled."); } P.batch = null; if (P.task) { log(P.task.label + ' cancelled.'); P.task = null; } P.meditating = null; },
  cycle: () => { const L = ents.filter(e => e.kind === 'mon' && alive(e) && dist(e, P) < 16 && los(P, e)).sort((a, b) => dist(a, P) - dist(b, P)); if (!L.length) return log('No creatures in sight.'); const i = L.indexOf(P.sel); P.sel = L[(i + 1) % L.length]; },
  slot: d => useSlot(+d.i + (P.hbPage || 0) * 3), page: () => { P.hbPage = ((P.hbPage || 0) + 1) % HOTBAR_PAGES; },
  abil: d => { useAbility(d.id); },
  trackk: d => trackStart(d.k), trackf: d => { const e = TRACKUI && TRACKUI.list[+d.i]; if (e) trackFollow(e); },
  poisonapply: d => poisonApply(+d.u, d.t),
  stealit: d => { const e = SNOOP; if (!e) return; const it = npcPack(e).items.find(i => i.uid === +d.u); if (it) stealStart(e, it); },
  skitem: d => itemSkill(d.k, +d.u), petcmd: d => petCommand(d.c), appraise: d => { const it = findU(P.pack, d.u); if (!it) return; closePanel(); P.task = { kind: 'appraise', item: it, label: 'Appraising', t0: GT, t1: GT + SF.APPRAISE_TIME, still: true, x0: P.x, y0: P.y }; },
  repair: d => { const it = findU(P.pack, d.u) || Object.values(P.equip).find(e => e && e.uid === +d.u); if (!it) return; const k = SF.repairSkill(it.id); const st = nearestStation(k === 'blacksmithy' ? ['anvil', 'forge'] : ['bench']); if (!st) return log(k === 'blacksmithy' ? 'Repair metal at an anvil or a forge.' : 'Repair this at a workbench.', '#ffb070'); if (!SF.count(P.pack, 'repairkit')) return log('You need a repair kit.', '#ffb070'); const rp = SF.repairPlan(it); if (!rp.ok) return log(cap1(rp.reason), '#ffb070'); P.task = { kind: 'repair', item: it, label: 'Repairing', t0: GT, t1: GT + SF.CRAFT_TIME, still: true, x0: P.x, y0: P.y }; }, self: () => { P.sel = P; if (P.held && SF.SPELL[P.held.sp.id].t === 'ally') releaseHeld(P); },
  desel: () => { if (P.armed) P.calmOn = P.armT || P.sel; P.sel = null; P.armed = false; P.armT = null; }, report: () => { lawReport(); refreshHud(); }, ghostret: () => { if (GT - P.ghostAt >= 12) { const s = SHRINES.find(z => z.id === P.bound); resurrect({ x: s.x + .5, y: s.y + .5 }); } },
  equip: d => { equipUid(d.u, d.slot); renderPanel(); },
  uneq: d => { unequipTo(d.s); renderPanel(); }, useitem: d => { const def = SF.ITEMS[d.id]; if (!def) return; if (d.id === 'bandage') firstAid(P); else if (def.use === 'eat') eat(d.id, d.u ? +d.u : undefined); else useConsumable(d.id, d.u ? +d.u : undefined); renderPanel(); },   // u: the backpack stack chosen (v0.61.3)
  drop: d => { const r = SF.EQ.dropItem(P, { uid: d.u, qty: d.q ? +d.q : undefined }, it => { dropPile(it); return true; }); if (!r.ok) log(cap1(r.reason) + '.', '#ffb070'); else { if (r.from !== 'pack' && r.from === 'weapon') weaponChanged(); snd('loot.rummage'); bagUid = null; eqChanged(); } renderPanel(); },
  assign: d => { ASSIGN = { k: d.k, id: d.id }; openPanel('assign'); }, setslot: d => { P.hotbar[+d.i] = ASSIGN; closePanel(); },
  lock: d => { const s = P.skills[d.k]; s.lock = s.lock === 'raise' ? 'hold' : s.lock === 'hold' ? 'lower' : 'raise'; renderPanel(); },
  cast: d => { closePanel(); castSlot(d.s); },
  take: d => { const c = P.lootOpen; if (!lootGuard(c, 2)) { renderPanel(); return; } const it = findU(c.cont, d.u); if (!it) { log('That item is gone.', '#ffb070'); renderPanel(); return; } if (questHold(it)) return log(QUEST_HOLD, '#ffb070'); const id = it.id, r = SF.EQ.pickupMost(P, c.cont, { uid: it.uid, qty: d.half ? Math.ceil(it.qty / 2) : it.qty }); if (!r.ok) log(cap1(r.reason) + '.', '#ffb070'); else { if (id === 'gold') snd('loot.coin'); rewearFrom(c, [it.uid]); if (r.partial) log('You take ' + r.qty + ' of ' + r.asked + ': the rest is too heavy to carry.', '#ffb070'); npcdLooted(c, P); /* a person's body: robbing an innocent inside its loot-rights window is a crime (src/npcdeath.js) */ } renderPanel(); if (c.mine || c.pile || c.kind === 'chest') save(); },   // launch QA 12-17: the most that fits, so a dead pack animal's merged load comes up in trips
  takeall: () => { const c = P.lootOpen; if (!c) return; if (!lootGuard(c, 2)) { renderPanel(); return; } let n = 0, gold = 0, why = ''; const res = SF.EQ.takeAll(P, c.cont, it => !questHold(it), c.mine ? c.cont.worn : null); for (const t of res.took) { n++; if (t.id === 'gold') gold++; } why = res.why; if (why) log((n ? 'Some is left: ' : '') + cap1(why) + '.', '#ffb070'); if (n) { snd(gold ? 'loot.coin' : 'loot.rummage'); npcdLooted(c, P); rewearFrom(c, res.took.map(t => t.uid)); } /* one cue for the whole transfer; Take all is looting too (v0.39) */ renderPanel(); if (c.mine || c.pile || c.kind === 'chest') save(); },   // launch QA 12-17: past a refusal, whole things first, then the most of the rest
  skin: () => { const c = P.lootOpen || P.sel; if (c && c.mon && !P.ghost && dist(c, P) <= 2) skin(c); else if (P.ghost) lootGuard(c, 2); else log('Stand by the remains.'); },
  depgold: () => { let g = 0; for (const it of P.pack.items.filter(i => i.id === 'gold')) { const q = it.qty; if (SF.transfer(P.pack, P.bank, it.uid, q).ok) g += q; } if (g) { snd('loot.coin'); questEvent({ type: 'trade', op: 'deposit', gold: g }); } save(); renderPanel(); },
  dep: d => { const it = findU(P.pack, d.u), q = it ? it.qty : 0, no = SF.keepRefusal(it); if (no) return log(no, '#ffb070'); if (it && SF.transfer(P.pack, P.bank, it.uid, q).ok) questEvent({ type: 'trade', op: 'deposit', gold: it.id === 'gold' ? q : 0 }); save(); renderPanel(); },
  depeq: d => { const no = SF.keepRefusal(P.equip[d.s]); if (no) return log(no, '#ffb070'); const r = SF.EQ.unequipItem(P, { slot: d.s }); if (!r.ok) return; if (SF.transfer(P.pack, P.bank, r.uid).ok) questEvent({ type: 'trade', op: 'deposit', gold: 0 }); if (d.s === 'weapon') weaponChanged(); save(); renderPanel(); },
  notewrite: () => { const el = document.getElementById('notegold'), n = el ? Math.floor(+el.value) : 0; const r = SF.writeNote(P.bank, P.pack, n, cap()); if (!r.ok) { log(r.reason, '#ffb070'); return; } NOTE_UI.v = n; questEvent({ type: 'trade', op: 'note' }); log(`The banker writes you a note for ${SF.goldText(n)} gold.`, '#ffe08a'); snd('ui.page'); save(); renderPanel(); },
  notecash: d => { const from = findU(P.pack, d.u) ? P.pack : P.bank, it = findU(from, d.u); const r = SF.cashNote(from, it, P.bank); if (!r.ok) { log(r.reason, '#ffb070'); return; } questEvent({ type: 'trade', op: 'cash' }); log(`The banker cashes your note: ${SF.goldText(r.gold)} gold into your bank.`, '#ffe08a'); snd('loot.coin'); save(); renderPanel(); },
  wd: d => { const it = findU(P.bank, d.u); if (!it) return; const n = bankTakeQty(it, d); if (n === null) return; const r = SF.transfer(P.bank, P.pack, it.uid, n, { cap: cap() }); if (!r.ok) log(r.reason, '#ffb070'); else questEvent({ type: 'trade', op: 'withdraw' }); save(); renderPanel(); },
  tab: d => { PTAB = d.t; renderPanel(true); snd('ui.page'); },
  buy: d => { const q = mktBuy(P.talkTo, d.id, +d.n, SF.count(P.pack, 'gold')); if (!q.ok) { renderPanel(); return log(q.reason, '#ffb070'); } const p = q.cost; const it = SF.shopItem(d.id, +d.n); // CRAFT-16a: shop gear and work tools are Poor and shop-made (src/pricing.js); v0.92: from the keeper's real stock at today's price (src/market.js); v0.68.1: pay first, then check the pack as it will really be (the coins weigh too); both happen or neither does
    const pk = P.pack, order = pk.items.slice(), coins = order.filter(i => i.id === 'gold').map(i => [i, i.qty]);
    if (!SF.removeQty(pk, 'gold', p)) { if (q.undo) q.undo(); return log('Not enough gold.', '#ffb070'); }
    const r = SF.addItem(pk, it, cap()); if (!r.ok) { for (const [i, n] of coins) i.qty = n; pk.items.length = 0; pk.items.push(...order); pk.ver++; if (q.undo) q.undo(); return log(r.reason, '#ffb070'); }
    snd('loot.coin'); logBought([[d.id, +d.n]], p); questEvent({ type: 'trade', op: 'buy' }); renderPanel(); },
  statlock: d => { const k = d.k; if (!SF.STATS.KEYS.includes(k)) return; const cur = (P.statLocks || SF.STATS.newLocks())[k]; SF.STATS.setLock(P, k, SF.STATS.cycleLock(cur)); save(); eqChanged(); renderPanel(); },
  nrepair: d => { mypRepair(d); renderPanel(); },
  wotake: () => { woTake(); renderPanel(); }, wofill: d => { woFill(d); renderPanel(); },   // work orders (SBX-3, src/workorders-ui.js)
  sell: d => { const it = findU(P.pack, d.u); if (!it) return; { const no = SF.npcSellRefusal(it); if (no) return log(no, '#ffb070'); }   /* QA-20: one rule with the Sell tab and the server (src/pricing.js); CRAFT-16a, no keeper buys a deed */ const want = d.all ? it.qty : 1, heavy = SF.EQ.payRefused(P, it, want, SF.lotGold(it, want, mktSellPrice(P.talkTo, it))); if (heavy) return log(heavy, '#ffb070');   /* QA 12-17 F3 ('refuse' policy only): before the market moves */ const q = mktSell(P.talkTo, it, want); if (!q.ok) { say(P.talkTo, q.reason); return log(q.reason, '#ffb070'); } const n = q.qty, g = q.gold; if (q.short) say(P.talkTo, 'That is all I can pay for today.'); it.qty -= n; if (it.qty <= 0) P.pack.items.splice(P.pack.items.indexOf(it), 1); P.pack.ver++; const paid = SF.EQ.payGold(P, g); if (paid.bank) log(SF.EQ.payNote(paid), '#ffe08a'); snd('loot.coin');   /* QA launch 2026-12-17 finding 3: never past the carrying limit (SF.PAYOUT_OVERFLOW, src/equipment.js) */ questEvent({ type: 'trade', op: 'sell' }); renderPanel(); },
  train: d => { const n = P.talkTo; if (!n || dist(n, P) > 4 || !(SF.SK.TRAINERS[trainerRole(n)] || []).includes(d.k)) return log('Speak to a teacher of that skill.', '#ffb070');
    if (d.t !== undefined) TRUI[d.k] = +d.t;
    const free = P.freeLessons > 0, q = SF.SK.train(P, d.k, SF.count(P.pack, 'gold'), free, trainTo(d.k)); if (!q.ok) { say(n, q.reason); log(q.reason, '#ffb070'); return renderPanel(); }
    if (q.price) SF.removeQty(P.pack, 'gold', q.price); else P.freeLessons--;
    delete TRUI[d.k]; say(n, q.full ? 'That is all I can teach thee.' : 'Practise what I have shown thee.'); log(`${n.name.split(',')[0]} teaches you ${SF.SKILL[d.k].n}: ${f1(q.to - q.tenths)} → ${f1(q.to)}${q.price ? ' for ' + q.price + ' gold' : ' (a free lesson)'}.`, '#7fd4ff'); snd('loot.coin'); questEvent({ type: 'trade', op: 'train', skill: d.k }); save(); renderPanel(); },
  trto: d => { if (!P.skills[d.k]) return; TRUI[d.k] = +d.t; renderPanel(); },
  skgrp: d => { SKUI.closed[d.g] = !SKUI.closed[d.g]; renderPanel(); },
  skview: () => { SKUI.real = !SKUI.real; renderPanel(); },
  skuse: d => { const id = SKILL_ABIL[d.k]; if (!id) return; closePanel(); useAbility(id); },
  craft: d => { startCraft(d.r, +(d.n || 1)); },
  pick: d => { P.sel = PICK[+d.i]; closePanel(); },
  petatk: () => petCommand('attack'),
  zoom: () => { ZOOM = ZOOMS[(ZOOMS.indexOf(ZOOM) + 1) % ZOOMS.length]; resize(); renderPanel(); }, mirror: () => { SETTINGS.mirror = !SETTINGS.mirror; document.body.classList.toggle('mirror', SETTINGS.mirror); saveSettings(); renderPanel(); },
  speak: () => chatOpen(),
  names: () => { SETTINGS.names = SETTINGS.names === false; saveSettings(); renderPanel(); },
  opthint: () => { SETTINGS.ctrlHint = SETTINGS.ctrlHint === false; saveSettings(); renderPanel(); },   // src/gamepad.js controls hint
  optsnow: () => { SETTINGS.snow = SETTINGS.snow === false; saveSettings(); renderPanel(); },   // Hearthwake (src/hearthwake.js)
  optdetail: d => { detlSet(d.v === 'full' || d.v === 'low' ? d.v : 'auto'); saveSettings(); renderPanel(); },   // src/detail.js
  optfx: () => { SETTINGS.fx = SETTINGS.fx === 'reduced' ? 'full' : 'reduced'; saveSettings(); renderPanel(); },
  optgore: () => { SETTINGS.gore = SETTINGS.gore === 'reduced' ? 'full' : 'reduced'; saveSettings(); if (typeof whGoreApply === 'function') whGoreApply(); renderPanel(); },
  sprintt: () => { SETTINGS.stickSprint = !SETTINGS.stickSprint; saveSettings(); renderPanel(); }, sprint: () => { if (P.ghost) return; if (!P.sprintOn && P.stam < 5) return log('Too tired to sprint.', '#ffb070'); P.sprintOn = !P.sprintOn; }, mute: () => { muted = !muted; SETTINGS.muted = muted; saveSettings(); SFXA.setMuted(muted); renderPanel(); }, music: () => { SFXA.musicOn = !SFXA.musicOn; SETTINGS.music = SFXA.musicOn; saveSettings(); renderPanel(); }, savenow: () => { log(save() ? 'Saved.' : 'Save failed. Check browser storage.'); },
  wipe: () => { const el = $('#panel .pb'); if (!el.querySelector('[data-a=wipe2]')) el.insertAdjacentHTML('beforeend', '<p>Delete this character for good? ' + btn('wipe2', 'Yes, delete', {}, 'on') + '</p>'); }, wipe2: () => { const why = wipeRefused(); if (why) { closePanel(); return log(why, '#ff6a5a'); } try { localStorage.removeItem(SAVEKEY); deletingSave = true; } catch (e) { return log('Could not delete the saved character.'); } location.reload(); },
  rotok: () => { $('#rot').hidden = true; ROTOK = true; },
  saveretry: () => { saveFailShown = false; if (!save() && !saveLocked) log('Still not saved: browser storage is full or blocked.', '#ff6a5a'); }, saveexport: () => saveExportNow() };
let ROTOK = false;
/* counter actions re-check the live situation, not just that a button was drawn: alive, the right panel still open, the same
   keeper still there and within reach, and for a purchase a whole quantity of something this keeper sells. */
/* UOR-1a: the bank panel's note writer (offline and online: the same row; online the server writes it) */
const NOTE_UI = { v: 0 };
/* #492: part of a stack out of the bank (as a stack split in the pack): the amount typed in the row (bankq-<uid>), or 'all'.
   null (and a word in the log) for a nonsense amount; the whole stack when it is not a part */
function bankTakeQty(it, d) {
  if (!d.part) return it.qty;
  const el = document.getElementById('bankq-' + it.uid), n = el ? Math.floor(+el.value) : NaN;
  if (!(n >= 1 && n <= it.qty)) { log('Take between 1 and ' + it.qty + '.', '#ffb070'); return null; }
  return n;
}
/* QA v0.311 P1: the same part-of-a-stack control for a pack animal's pack and a ship's hold: a number field (<pfx>-<uid>) set to what
   fits where it goes, a button that moves that many (data-part) and one for the whole stack. A merged load too heavy to lift at once
   then comes out in legal trips, on old saves too. partQty: undefined = the whole stack, null (and a word in the log) = nonsense */
function partField(pfx, it, fit, label) {
  if (!(it.qty > 1 && SF.ITEMS[it.id].stack)) return '';
  return `<input id="${pfx}-${it.uid}" type="number" inputmode="numeric" min="1" max="${it.qty}" step="1" value="${Math.max(1, Math.min(it.qty, fit))}" style="width:4.6em" aria-label="${esc(label)}">`;
}
function partQty(pfx, it, d) {
  if (!d || !d.part) return undefined;
  const el = document.getElementById(pfx + '-' + it.uid), n = el ? Math.floor(+el.value) : NaN;
  if (!(n >= 1 && n <= it.qty)) { log('Choose between 1 and ' + it.qty + '.', '#ffb070'); return null; }
  return n;
}
function noteRow() {
  const have = SF.count(P.bank, 'gold'), mx = Math.min(SF.NOTE.MAX, have);
  if (mx < SF.NOTE.MIN) return `<p class="note">Bank notes: a banker writes a note for ${SF.goldText(SF.NOTE.MIN)} to ${SF.goldText(SF.NOTE.MAX)} gold from your bank; any banker cashes it back. Your bank needs ${SF.goldText(SF.NOTE.MIN)} gold first.</p>`;
  const v = Math.max(SF.NOTE.MIN, Math.min(mx, NOTE_UI.v || SF.NOTE.MIN));
  return `<div class="row"><span class="nm">Write a bank note for <input id="notegold" type="number" inputmode="numeric" min="${SF.NOTE.MIN}" max="${mx}" step="1" value="${v}" style="width:7em" aria-label="Gold on the note"> gold <span class="note">(from your bank; any banker cashes it)</span></span>${btn('notewrite', 'Write note', {}, 'ac')}</div>`;
}
const COUNTER_ACT = { depgold: 'bank', dep: 'bank', depeq: 'bank', wd: 'bank', notewrite: 'bank', notecash: 'bank', buy: 'shop', sell: 'shop', train: 'trainer' };
/* v0.61.3: a lesson is bought from whoever teaches it (SF.SK.TRAINERS by role): a teacher's own Lessons panel (Master Vey, the
   guards) or the Lessons tab of a shopkeeper who also teaches (Harl the smith). */
function atCounter(kind) { const n = P && P.talkTo; if (!n || !P || P.ghost || !npcAvail(n) || dist(n, P) > 4) return false;
  if (kind === 'trainer') return !!SF.SK.TRAINERS[trainerRole(n)] && (PANEL === 'trainer' || (PANEL === 'shop' && !!SHOPS[n.role]));
  return PANEL === kind && (kind === 'bank' ? !!MERCHANT_ROLES[n.role] : !!SHOPS[n.role]); }
for (const k in COUNTER_ACT) { const fn = ACT[k]; ACT[k] = d => { d = d || {};
  if (!atCounter(COUNTER_ACT[k])) { log('You are no longer at the counter.', '#ffb070'); closePanel(); return; }
  if (k === 'buy' && (!SF.validQty(+d.n) || !mktShopIds(P.talkTo).includes(d.id))) return log('That is not for sale here.', '#ffb070');
  if (k === 'buy' && !(SF.ITEMS[d.id] && SF.ITEMS[d.id].stack) && +d.n !== 1) return log('That is sold one at a time.', '#ffb070');
  if (k === 'train' && !(SF.SK.TRAINERS[trainerRole(P.talkTo)] || []).includes(d.k)) return log('Speak to a teacher of that skill.', '#ffb070');
  return fn(d); }; }

/* ================= THE QUAY TRADES (crafting guide build step 1): nodes, survey, crafting preview, Dena and Mara ================= */
/* ---------- Quay training nodes: permanent common locations in the protected Quay ---------- */
const QUAY_ROCKS = [[74, 281], [77, 281], [74, 284], [77, 284]];
const QUAY_TREES = [[106, 281], [109, 281], [106, 284], [109, 284]];
const QUAY_NODE = new Set();
function placeQuayNodes() {
  for (const [x, y] of QUAY_ROCKS) { tSet(x, y, T.RK); QUAY_NODE.add(y * W + x); }
  for (const [x, y] of QUAY_TREES) { tSet(x, y, T.TR); QUAY_NODE.add(y * W + x); }
}
const isQuayNode = (x, y) => QUAY_NODE.has(y * W + x);
const anvilHasForge = a => STATIONS.some(s => s.k === 'forge' && (!s.home || fnStationOk(s)) && Math.hypot(s.x - a.x, s.y - a.y) <= 2.01);
/* the station a recipe needs, in reach; null with a reason otherwise */
function craftStation(r) {
  if (r.station === 'any') { if (r.insc) { const sp = SF.MAGERY.SPELL[r.insc]; if (!SF.MAGERY.bookSpells(P.pack).has(r.insc)) return { st: null, why: 'That spell is not in your spellbook.', short: 'not in your book' }; if (P.mana < sp.mp) return { st: null, why: `You need ${sp.mp} mana to scribe it.`, short: sp.mp + ' mana' }; } return { st: { k: 'any', x: Math.floor(P.x), y: Math.floor(P.y) } }; }
  if (r.station === 'anvil') { const a = nearestStation(['anvil']); if (!a) return { st: null, why: typeof fnStationRefused === 'function' && fnStationRefused(['anvil'], true) || 'Move next to an anvil.' }; if (!anvilHasForge(a)) return { st: null, why: 'This anvil needs a forge burning within 2 m.' }; return { st: a }; }
  const s = nearestStation([r.station]); return s ? { st: s } : { st: null, why: typeof fnStationRefused === 'function' && fnStationRefused([r.station], true) || 'Move next to the ' + ({ forge: 'forge', bench: 'workbench', still: 'alchemy still', fire: 'cooking fire', spin: 'spinning wheel', loom: 'loom' }[r.station] || r.station) + '.' };
}
const QUAY_ANVIL = () => STATIONS.find(s => s.k === 'anvil');
const QUAY_FORGE = () => STATIONS.find(s => s.k === 'forge');

/* ---------- node generations (§3): one specialty per generation, stock and refill from the region table ---------- */
function nodeRegion(x, y) { return SF.REGIONS[nodeTier(x, y)]; }
function newNode(x, y, kind, gen) {
  if (kind === 'mining' || kind === 'lumberjacking') { const reg = nodeRegion(x, y), dl = kind === 'mining' && levelOf(x, y), dt = dl && SF.DUNGEON_ORE[dl.zone];   // a dungeon level with its own ore table (Hollowdeep: better ore deeper)
    const tab = dt ? dt.ore : kind === 'mining' ? reg.ore : reg.wood, n = dt ? dt.stock : reg.stock; return { gen, n, max: n, t: 0, spec: SF.rollTable(tab, R) }; }
  const n = 6 + (hash(x, y) % 6); return { gen, n, max: n, t: 0 };
}
function nodeStock(x, y) {
  const k = y * W + x; let o = RES.get(k);
  if (o && o.n <= 0 && GT > o.t) { o = newNode(x, y, NODE[tAt(x, y)], (o.gen || 0) + 1); RES.set(k, o); }
  if (!o) { o = newNode(x, y, NODE[tAt(x, y)], 1); RES.set(k, o); }
  return o;
}
/* ground banks (SF.BANK, docs/design/GROUND_BANKS.md): one shared bank per 8 m square and kind (ore, wood, fish) on top of each node's
   own stock. Not saved: a reload finds every square full (the server keeps its realm's banks through a restart). */
const BANKS = new Map();
function bankOf(skill, x, y) {
  const k = SF.bankKey(skill, x, y); if (k < 0) return null;
  let b = SF.bankLive(BANKS.get(k), GT);
  if (!b) { b = SF.bankNew(skill, skill === 'fishing' ? 0 : nodeStock(x, y).max, R); BANKS.set(k, b); }
  return b;
}
const bankDryNote = (skill, b) => SF.bankDry(skill, Math.max(1, Math.ceil((b.t - GT) / 60)));
const surveyOf = (x, y) => { const s = P.cx.survey[y * W + x], o = RES.get(y * W + x); return s && o && s.gen === o.gen ? s : null; };
function nodeLabel(n) {
  if (n.skill !== 'mining' && n.skill !== 'lumberjacking') return n.name;
  const sv0 = surveyOf(n.x, n.y); const seam = n.skill === 'mining';
  if (!sv0) return seam ? 'rock face' : 'tree';
  if (!sv0.id) return seam ? 'unidentified seam' : 'unfamiliar grain';
  return seam ? SF.METAL[sv0.id].n + ' seam' : SF.WOOD[sv0.id].short + ' tree';
}
function nodeNote(n) {
  const st = nodeStock(n.x, n.y), sv0 = surveyOf(n.x, n.y);
  const bk = SF.bankLive(BANKS.get(SF.bankKey(n.skill, n.x, n.y)), GT);
  return (sv0 ? `${st.n}/${st.max} strokes` : SF.stockLabel(st.n, st.max)) + (st.n <= 0 ? ` · refills in ${Math.max(1, Math.ceil((st.t - GT) / 60))} min` : bk && bk.n <= 0 ? ` · ground worked out, back in ${Math.max(1, Math.ceil((bk.t - GT) / 60))} min` : '');
}
/* tool or a guild loan at the marked Quay faces */
/* a work tool in the pack or in your hand (a hatchet can be wielded and still chop) */
function findTool(id) { const it = SF.findTool(P.pack, id); if (it) return it; const w = P.equip.weapon; return w && w.id === id && SF.toolUses(w) > 0 ? w : null; }
function spendTool(it) { if (P.equip.weapon === it) { it.uses = SF.toolUses(it) - 1; if (it.uses <= 0) { P.equip.weapon = null; weaponChanged(); return true; } return false; } return SF.spendTool(P.pack, it); }
function gatherTool(n) {
  const id = { lumberjacking: 'hatchet', mining: 'pickaxe', fishing: 'rod' }[n.skill]; if (!id) return { ok: true };
  const it = findTool(id); if (it) return { ok: true, it, id };
  if (n.skill === 'mining' && isQuayNode(n.x, n.y) && pickLoan()) return { ok: true, loan: 'Dena\'s pick', id };
  return { ok: false, id };
}
const pickLoan = () => gq('M1').s === 'active' || gq('S1').s === 'active';
const tongsLoan = st => gq('S1').s === 'active' && st && st === QUAY_ANVIL();

/* one resolved stroke at a rock face or tree */
function finishStroke(n) {
  const sk = n.skill, tier = nodeTier(n.x, n.y), diff = SF.NODE_TIER_DIFF[tier], st = nodeStock(n.x, n.y), nm = nodeLabel(n);
  if (st.n <= 0) return log('This ' + nm + ' is exhausted for now.');
  const bk = bankOf(sk, n.x, n.y); if (bk.n <= 0) return log(bankDryNote(sk, bk), '#ffb070');
  const tl = gatherTool(n); if (!tl.ok) return log('You need a ' + SF.ITEMS[tl.id].n.toLowerCase() + '.', '#ffb070');
  const s = sv(sk), hch = SF.opposed(s, diff), hit = R() < hch;
  let win = SF.SK.HARVEST.common;
  if (hit) {
    const mat = SF.strokeMaterial(sk, st.spec, s, R), id = sk === 'mining' ? SF.oreId(mat) : SF.logId(mat), q = SF.STROKE_YIELD[sk];
    const add = SF.addItem(P.pack, SF.newItem(id, q), cap());
    if (!add.ok) { log(`No room for ${q} ${SF.ITEMS[id].n.toLowerCase()}: ${add.reason}. Nothing was taken.`, '#ffb070'); return; }   // commit nothing
    if (mat !== SF.commonOf(sk)) win = SF.SK.HARVEST.rare(SF.gateFor(sk, mat));   // a coloured ore or rare wood teaches from its gate − 40
    st.n--; if (st.n <= 0) st.t = GT + nodeRegion(n.x, n.y).refill;
    SF.bankTake(bk, GT, SF.bankRefill(sk, R, nodeRegion(n.x, n.y).refill));   // the square's shared bank (SF.BANK)
    log(`You ${sk === 'mining' ? 'break loose' : 'fell'} ${q} ${SF.ITEMS[id].n.toLowerCase()}${sk !== 'mining' && q > 1 ? 's' : ''}${mat !== SF.commonOf(sk) ? '!' : '.'}`, mat !== SF.commonOf(sk) ? '#ffe08a' : undefined);
    if (sk === 'mining' && R() < .12) { const r2 = SF.addItem(P.pack, SF.newItem('ironshard', 2), cap()); if (r2.ok) log('Two iron shards come away with it.'); else log('Two iron shards fell away: no room.', '#a8a8a8'); }
    questEvent({ type: 'harvest', skill: sk, mat, qty: q, quay: isQuayNode(n.x, n.y), mine: abMineAt(n.x, n.y) > 0 }); simEmit('ResourceGathered', { actor: aidOf(P), skill: sk, item: id, qty: q, node: n.y * W + n.x, x: n.x, y: n.y });
  } else log({ lumberjacking: 'You chop but get nothing usable.', mining: 'You break loose rock but no ore.' }[sk]);
  sndAt(sk === 'mining' ? 'gather.mine' : 'gather.chop', { x: n.x + .5, y: n.y + .5 }); skillUse(sk, hch, hit, null, win);
  if (tl.it && spendTool(tl.it)) log('Your ' + SF.ITEMS[tl.id].n.toLowerCase() + ' breaks.', '#ff6a5a');
  if (st.n <= 0) { log('The ' + nm + ' is exhausted.'); if (sk === 'lumberjacking') sndAt('gather.treefall', { x: n.x + .5, y: n.y + .5 }, { delay: .25 }); return; }
  if (bk.n <= 0) { log(bankDryNote(sk, bk), '#e8d8b0'); return; }
  at(.15, () => { if (!P.task && !P.ghost && P.sel === n && Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) <= 2 && !overweight() && P.speed < .1) startGather(n); });
}
/* survey / read the grain: 2 s, needs the tool, no cost, no skill gain */
function startSurvey(n) {
  if (P.ghost || !n || (n.skill !== 'mining' && n.skill !== 'lumberjacking')) return;
  if (Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) > 2) return log('Move within 2 m.');
  const tl = gatherTool(n); if (!tl.ok) return log('Surveying needs a ' + SF.ITEMS[tl.id].n.toLowerCase() + '.', '#ffb070');
  const tier = nodeTier(n.x, n.y); if (sv(n.skill) < SF.NODE_TIER_MIN[tier]) return log(`This ground needs ${SF.SKILL[n.skill].n} ${SF.NODE_TIER_MIN[tier]}.`, '#ffb070');
  if (nodeStock(n.x, n.y).n <= 0) return log('Nothing left to read here until it refills.');
  P.task = { kind: 'survey', node: n, label: n.skill === 'mining' ? 'Surveying' : 'Reading the grain', t0: GT, t1: GT + 2, still: true, x0: P.x, y0: P.y }; faceToward(P, n.x + .5, n.y + .5);
}
TASKS.survey = t => {
  const n = t.node, st = nodeStock(n.x, n.y), k = n.y * W + n.x, gateOk = sv(n.skill) >= SF.gateFor(n.skill, st.spec);
  P.cx.survey[k] = { gen: st.gen, id: gateOk ? st.spec : null };
  const nm = nodeLabel(n); if (gateOk) P.cx.vein = { x: n.x, y: n.y, n: cap1(nm) };
  const bk = bankOf(n.skill, n.x, n.y), gnd = bk.n > 0 ? ` The ground around it has about ${bk.n} more in it.` : ' ' + bankDryNote(n.skill, bk);   // SF.BANK
  log((gateOk ? `${cap1(nm)}: ${st.n} of ${st.max} strokes left.` : `An ${nm}: ${st.n} of ${st.max} strokes left. You cannot yet tell what it holds.`) + gnd, '#e8d8b0');
  questEvent({ type: 'survey', skill: n.skill, key: k, gen: st.gen, tier: nodeTier(n.x, n.y) });
};

/* ---------- guild quests (§8): a sibling dictionary beside quest.beacon ---------- */
const GUILDS = [
  { k: 'abmine', n: 'The King’s Mine', npc: 'miner', town: 'abeerdoom', who: 'Greta Delve, mine foreman', where: 'at the King’s Mine', buys: 'Teaches mining. Her miners work the mountain face by the mine mouth and smelt at the mine forge.', q: ['FI1'] },
  { k: 'abbarracks', n: 'The Royal Barracks', npc: 'trainer', town: 'abeerdoom', who: 'Sergeant-at-arms Roderic Hale', where: 'in the Royal Barracks, in the castle courtyard', buys: 'Teaches the weapon skills. Drills recruits for the watch in the yard by the barracks.', q: ['LT1', 'BW1', 'CG1', 'WM1', 'LW1', 'PT1', 'FT1'] },
  { k: 'abforgeyard', n: 'The Mine Forge', npc: 'smith', town: 'abeerdoom', who: 'Tobias Ironhand, mine-forge smith', where: 'at the mine forge, west of the King’s Mine mouth', buys: 'Teaches smithing. Forges blades for Hammer & Mail.', q: ['ED1', 'RP1'] },
  { k: 'abbank', n: 'The West Bank', npc: 'banker', town: 'abeerdoom', who: 'Aldous Penwright, West Bank banker', where: 'at the West Bank, on the Exchange', buys: 'Keeps your gold and goods safe, at every bank in Anniabreen.', q: ['BK1', 'NT1', 'NB1', 'ES1', 'GD1', 'WL6K'] },
  { k: 'abprov', n: 'Brightwater Provisions', npc: 'provisioner', town: 'abeerdoom', who: 'Hal Brightwater, provisioner', where: 'at Brightwater Provisions, by the Exchange', buys: 'Sells tools and supplies, and buys what you carry in.', q: ['FP1', 'VD1'] },
  { k: 'abwhite', n: 'House of the White Hand', npc: 'healer', town: 'abeerdoom', who: 'Brother Cael, healer', where: 'at the House of the White Hand', buys: 'Teaches healing and tends the hurt.', q: ['BD1'] },
  { k: 'abmercy', n: 'Mercy House', npc: 'healer', town: 'abeerdoom', who: 'Sister Ilse, healer', where: 'at Mercy House', buys: 'Teaches healing, and speaks for the dead.', q: ['LS1', 'DS1', 'WL1', 'WL6C'] },
  { k: 'abspire', n: 'The Azure Spire', npc: 'mage', town: 'abeerdoom', who: 'Magister Vell Arrant, mage', where: 'at the Azure Spire', buys: 'Teaches Magery, Evaluating Intelligence and Meditation.', q: ['MG1', 'VY1'] },
  { k: 'abmews', n: 'The King’s Mews', npc: 'stable', town: 'abeerdoom', who: 'Rolf Tanager, stablemaster', where: 'at the King’s Mews', buys: 'Teaches taming, lore, veterinary and herding.', q: ['TM1', 'ST1'] },
  { k: 'abjoinery', n: 'Hartwood’s Joinery', npc: 'carpenter', town: 'abeerdoom', who: 'Edwin Hartwood, joiner', where: 'at Hartwood’s Joinery', buys: 'Sells hatchets, boards and shields, and wants good timber.', q: ['TJ1', 'CR1', 'HS1'] },
  { k: 'abfishhall', n: 'Netmenders’ Fish Hall', npc: 'fishmonger', town: 'abeerdoom', giver: 'Dunstan Reel', who: 'Dunstan Reel, fishmonger', where: 'at the Netmenders’ Fish Hall', buys: 'Buys fresh fish, and sells rods.', q: ['FS1', 'CK1'] },
  { k: 'aboutfit', n: 'The Exchange Hall outfitters', npc: 'outfitter', town: 'abeerdoom', who: 'Wendel Crane, outfitter', where: 'at the Exchange Hall', buys: 'Sells bedrolls, kindling and travel gear.', q: ['CF1', 'HL1'] },
  { k: 'abkingsrest', n: 'The King’s Rest', npc: 'innkeeper', town: 'abeerdoom', giver: 'Maud Ashgrove', season: 'hearthwake', who: 'Maud Ashgrove, innkeeper', where: 'at the King’s Rest inn', buys: 'Keeps the King’s Rest, and its great hearth, which burns till dawn on the longest night.', q: ['HW1', 'HW2', 'HW3'] },   // Hearthwake (winter event, shared/hearthwake.js): shown only while the feast runs
  { k: 'abdock', n: 'The Docks', npc: 'rogue', town: 'abeerdoom', who: 'Nell Cutter, dock fixer', where: 'on the Silver Net quay', buys: 'Teaches hiding, stealth, locks, traps, theft and poisons, no questions asked.', q: ['HD1'] },
  /* Road quests, batch 6 (mid-level work in the other towns, using the newer systems): Mynoc, Vespar, Brackenwold, Moonglen, and the outer fields round Abeerdoom */
  { k: 'myforge', n: 'The Mynoc Forge', npc: 'smith', town: 'mynoc', who: 'Brega, forgemistress', where: 'at the Mynoc forge', buys: 'Sells and mends metalwork, and wants iron for the rail-gang.', q: ['MY1'], road: true },
  { k: 'mystores', n: 'Mine Stores', npc: 'miner', town: 'mynoc', who: 'Tollin, mine stores', where: 'at the Mynoc mine stores', buys: 'Sells picks and lamps, and keeps the old workings in his ledger.', q: ['MY2', 'WL3', 'WL6T'], road: true },
  { k: 'mytable', n: 'The Kettleby Table', npc: 'innkeeper', town: 'mynoc', who: 'Bess Kettleby, publican', where: 'at the Mynoc inn', buys: 'Feeds the shift: meals, ale and a bed.', q: ['MY3'], road: true },
  { k: 'mystable', n: 'Mynoc Stable Yard', npc: 'stable', town: 'mynoc', who: 'Wat, stablehand', where: 'at the Mynoc stable yard', buys: 'Teaches taming and boards animals.', q: ['TM2'], road: true },
  { k: 'vsstable', n: 'Vespar Stables', npc: 'stable', town: 'vespar', who: 'Bree Holloway, stablemistress', where: 'at the Vespar stables', buys: 'Teaches taming, sells riding horses and boards pets.', q: ['RD1'], road: true },
  { k: 'vssupply', n: 'Adda’s Supplies', npc: 'provisioner', town: 'vespar', who: 'Adda, supplies', where: 'at Adda’s supplies in Vespar', buys: 'Sells tools and supplies, and buys what you carry in.', q: ['VS1', 'VS4'], road: true },
  { k: 'vstailor', n: 'Merrin’s Needle', npc: 'tailor', town: 'vespar', who: 'Merrin, tailor', where: 'at Merrin’s shop in Vespar', buys: 'Sells cloth goods and teaches Tailoring.', q: ['VS2'], road: true },
  { k: 'vshouse', n: 'Brother Lune’s House', npc: 'healer', town: 'vespar', who: 'Brother Lune, healer', where: 'at the Vespar healing house', buys: 'Teaches healing and tends the hurt.', q: ['VS3'], road: true },
  { k: 'brfletch', n: 'Ash the Fletcher', npc: 'fletcher', town: 'skara', who: 'Ash, fletcher', where: 'at Ash’s fletchery in Brackenwold', buys: 'Sells bows, arrows and feathers for fletching.', q: ['BR1'], road: true },
  { k: 'mgorrin', n: 'The Moonglen College', npc: 'mage', town: 'moonglen', who: 'Magister Orrin, mage', where: 'at the Moonglen college', buys: 'Teaches Magery and sells spell scrolls.', q: ['ML1'], road: true },
  /* Road quests, batch 7 (players past their first hours): Brackenwold, Moonglen and a few neighbours, and one story for each dungeon */
  { k: 'brinn', n: 'Maeve’s Inn', npc: 'innkeeper', town: 'skara', who: 'Maeve, innkeeper', where: 'at the Brackenwold inn', buys: 'Feeds the rangers and hears everything that crosses the strait.', q: ['BN1'], road: true },
  { k: 'brrangers', n: 'The Ranger Post', npc: 'ranger', town: 'skaraland', who: 'Ranger-captain Hale', where: 'on the mainland side of the Brackenwold ferry', buys: 'Sells bows and trap kits, and keeps the forest road.', q: ['BN2'], road: true },
  { k: 'brheal', n: 'Old Rowan’s Hut', npc: 'healer', town: 'skara', who: 'Old Rowan, healer', where: 'in Brackenwold', buys: 'Teaches healing and tends the rangers.', q: ['BN3', 'WL5'], road: true },
  { k: 'brstable', n: 'The Landing Paddock', npc: 'stable', town: 'skaraland', who: 'Dorn, stablehand', where: 'at the paddock across the Brackenwold ferry', buys: 'Teaches taming and boards animals.', q: ['BN4'], road: true },
  { k: 'mgsky', n: 'The Observatory', npc: 'scholar', town: 'moonglen', who: 'Astronomer Iska', where: 'at the Moonglen observatory (up by night, asleep through the morning)', buys: 'Teaches what the sky and the tides will let you learn.', q: ['MO1'], road: true },
  { k: 'mgnettle', n: 'Nettle’s Reagents', npc: 'reagents', town: 'moonglen', who: 'Nettle, reagent seller', where: 'at the Moonglen reagent stall', buys: 'Sells reagents, fresh from the marsh.', q: ['MO2'], road: true },
  { k: 'mginn', n: 'The College Inn', npc: 'innkeeper', town: 'moonglen', who: 'Pell, innkeeper', where: 'at the Moonglen inn', buys: 'Feeds students who forget to eat.', q: ['MO3'], road: true },
  { k: 'mglibrary', n: 'The Tower Library', npc: 'scholar', town: 'moonglen', who: 'Archivist Venn', where: 'at the Moonglen tower library', buys: 'Keeps the college’s books, and some of its keys.', q: ['DL1', 'WL2'], road: true },
  { k: 'mgheal', n: 'Sister Moira’s House', npc: 'healer', town: 'moonglen', who: 'Sister Moira, healer', where: 'at the Moonglen healing house', buys: 'Teaches healing and tends the hurt.', q: ['DW1'], road: true },
  { k: 'abdocktavern', n: 'Salt Hanna’s', npc: 'innkeeper', town: 'abeerdoom', giver: 'Salt Hanna', who: 'Salt Hanna, tavern keeper', where: 'at the tavern by the royal docks', buys: 'Pours for sailors and dockers.', q: ['DB1'], road: true },
  { k: 'myward', n: 'The Quiet Ward', npc: 'healer', town: 'mynoc', who: 'Sister Ewe, healer', where: 'at the Mynoc ward', buys: 'Teaches healing and tends the hurt.', q: ['DH1'], road: true },
  { k: 'vsbank', n: 'The Vespar Bank', npc: 'banker', town: 'vespar', who: 'Quill, Vespar banker', where: 'at the Vespar bank', buys: 'Keeps your gold and goods safe, at every bank in Anniabreen.', q: ['DG1', 'WL4'], road: true },
  { k: 'mining', n: 'Mining', npc: 'assay', who: 'Dena, assaymaster', buys: 'Buys named ore and ingots, and pays for prospecting.', q: ['M1'] },
  { k: 'smithing', n: 'Blacksmithing', npc: 'qsmith', who: 'Mara, quay smith', buys: 'Buys fittings and arms, and orders repairs.', q: ['S1'] },
  { k: 'woodworking', n: 'Woodworking', who: 'Elin, timber scaler', buys: 'Buys boards, handles and seasoned stock.', later: true },
  { k: 'carpentry', n: 'Carpentry', who: 'Oren, joiner', buys: 'Buys furniture, shields and building kits.', later: true }];
const GQD = {
  /* the first minute (owner 2026-12-24, new players left before their first fight): taken by itself when a new character steps out in
     Abeerdoom, and paid by itself (auto: no giver, no window). The rats come at you (TUT_PRACTICE.market bold), any kill of yours counts. */
  RM1: { id: 'RM1', guild: 'abbarracks', npc: null, town: 'abeerdoom', auto: true, skill: null, min: 0, plain: true, n: 'Rats at the Market',
    say: '“Rats! Rats at the stalls! Three of them!”',
    steps: [
      { t: 'Put down 3 market rats: press Attack and walk up to one', short: 'Put down the market rats', need: 3, any: true, ev: e => e.type === 'kill' && e.mon === 'rat' && e.practice === 'market' ? 1 : 0, at: () => marketRat() || TUT_SPOT.market() }],
    reward: { gold: 15, items: [{ id: 'leather_cap', qty: 1, starter: true }] }, done: '“Well struck! Here, for your trouble.”' },
  /* the second minute (2026-12-27): the walk from the rats to the king was 170 m with
     nothing on it. So the rats' big one stands on the way there, up the lane from the stalls, with something more to wear. Auto as RM1. */
  RM2: { id: 'RM2', guild: 'abbarracks', npc: null, town: 'abeerdoom', auto: true, after: 'RM1', skill: null, min: 0, plain: true, n: 'The Big One',
    say: '“That was the litter. There goes the big one, up the lane!”',
    steps: [
      { t: 'Put down the big rat in the lane north of the stalls', short: 'Put down the big rat', need: 1, any: true, ev: e => e.type === 'kill' && e.mon === 'rat' && e.practice === 'lane' ? 1 : 0, at: () => marketRat('big grey rat') || TUT_SPOT.lane() }],
    reward: { gold: 25, items: [{ id: 'leather_gloves', qty: 1, starter: true }] }, done: '“That is the last of them! Wear these, you have earned them.”' },
  /* the first real adventure (owner, 2026-12-27, docs/design/STOLEN_LETTER.md): a thief outside the North Gate with a letter and his own small
     loot, then a choice nobody makes for you. Claimed at Hale it is returned; ends: the other two ways it can finish, each once, instead */
  LT1: { id: 'LT1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'tactics', min: 0, plain: true, n: 'The Stolen Letter',
    say: '“A letter went from the king’s own table this morning, seal and all. My gate watch saw a man run out by the North Gate with it. He has gone to ground on the grass west of the road, short of the cemetery. He will fight, so mind yourself. What he took from others is yours. The letter I want back, unopened.”',
    grant: [],
    steps: [
      { t: 'Find the thief on the grass outside the North Gate and put him down', short: 'Put down the letter thief', need: 1, any: true, pet: true, ev: e => e.type === 'kill' && e.practice === 'letter' ? 1 : 0, at: () => marketRat('letter thief') || TUT_SPOT.letter() },
      { t: () => 'Take the letter from his body, then choose: hand it to Sergeant Hale, sell it to Nell Cutter on the Silver Net quay, or press it in your bag and break the seal to keep it', short: () => lacking('royal_letter', 1) ? (letterBanked() ? 'Take the letter out of your bank' : thiefBody() ? 'Take the letter from the thief’s body' : 'Ask Sergeant Hale about the letter') : 'Return the letter to Hale, sell it, or keep it', deliver: { id: 'royal_letter', n: 1, all: true }, at: () => (lacking('royal_letter', 1) && (letterBanked() ? gqNpc(LETTER_BANK) : thiefBody())) || gqNpc(GQD.LT1) }],
    reward: { gold: 35, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Seal whole. Good. I will tell the king who brought it, and that you did not ask what was in it.”',
    ends: {
      sell: { npc: 'rogue', town: 'abeerdoom', giver: 'Nell Cutter', btn: 'Sell the letter for 50 gold', reward: { gold: 50, items: [] },
        say: '“Is that the king’s own wax? Put it away, not out here. Fifty gold, and I never saw your face. Hale would thank you for it, of course. Thanks are cheap.”',
        done: '“Pleasure. By Friday someone in Vespar will know what the king had for breakfast. You were never here.”', home: '“No letter? Then it is sold by now, and we will read it in Vespar with everyone else. I hope the thief was not the only one paid.”' },
      keep: { btn: 'Break the seal and keep it', reward: { gold: 0, items: [{ id: 'royal_letter_open', qty: 1 }] }, sure: 'Break the king’s seal? Then neither Hale nor Nell will take it. Press again to break it.',
        done: '“No letter on him, you say. Hm. You have wax on your thumb.”' } },
    next: 'Hale pays for footpads too, further out from the gates (Footpads in the Outer Fields).' },
  M1: { id: 'M1', guild: 'mining', npc: 'assay', skill: 'mining', min: 0, n: 'A Vein by the Water',
    say: '“That dark line above the tide is iron. Bring up enough for one bar.”',
    steps: [
      { t: 'Mine 3 iron ore at a marked Quay face (Dena lends a pick there)', short: 'Mine iron ore at the marked faces', need: 3, ev: e => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' && e.quay ? e.qty : 0, at: () => markedFace() },
      { t: 'Smelt 1 iron bar at the public forge', short: 'Smelt an iron bar', need: 1, ev: e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0, at: () => QUAY_FORGE() },
      { t: 'Show Dena an iron bar (you keep it)', short: 'Show Dena your bar', show: () => SF.count(P.pack, 'ironbar') >= 1, at: () => gqNpc(GQD.M1) }],
    reward: { gold: 12, pins: ['quarry', 'forge'] }, done: '“Good clean bar. Keep it — the first one is always yours. Mara pays for rivets, if you want to see it worked.”',
    next: 'A Map That Pays (Mining 30) opens in a later build.' },
  S1: { id: 'S1', guild: 'smithing', npc: 'qsmith', skill: 'blacksmithy', min: 0, n: 'Holdfast',
    say: '“The next tide will pull that ring out. I need four good iron rivets.”',
    steps: [
      { t: 'Get 1 iron bar: Harl sells them, or mine 3 ore at a marked Quay face and smelt it', short: 'Get an iron bar', have: () => SF.count(P.pack, 'ironbar') >= 1, at: () => SF.count(P.pack, 'ore') >= 3 ? QUAY_FORGE() : markedFace() },
      { t: 'Forge 8 iron rivets at the anvil (Mara lends tongs there)', short: 'Forge iron rivets', need: 8, ev: e => e.type === 'make' && e.out === 'rivet' && e.mat === 'iron' ? e.qty : 0, at: () => QUAY_ANVIL() },
      { t: 'Give Mara 4 iron rivets (keep the other four)', short: 'Give Mara 4 rivets', deliver: { id: 'rivet', mat: 'iron', n: 4 }, at: () => gqNpc(GQD.S1) }],
    reward: { gold: 15, pins: ['anvil'], ledger: true }, done: '“That will hold. Keep the other four — a carpenter will want them for hinges. Here is my supply ledger.”',
    next: 'An Edge for Brine Road (Blacksmithy 20) opens in a later build.' },
  /* Abeerdoom skill tutorial 1 (docs/design/ABEERDOOM_TUTORIAL_QUEUE.md): any character may take it, a pure miner included. Smelting rolls Blacksmithy, not Mining, so the step
     shows the real chance and a failed try (which costs 1 ore) is answered by pointing back to the same mine face. Same state dictionary as the Quay guild quests: no save change. */
  FI1: { id: 'FI1', guild: 'abmine', npc: 'miner', town: 'abeerdoom', skill: 'mining', min: 0, n: 'First Iron',
    say: '“Everyone who swings a pick here starts the same way: ore, then a bar. Here is a pick, if you have none. Work the mountain face by the mine mouth until you have three iron ore, smelt a bar at the mine forge, and show it to me. I will give you a fresh pick and a purse for it. Keep the bar.”',
    grant: [{ id: 'pickaxe', qty: 1, starter: true, ifNone: true }],   // as Edwin lends a hatchet: a fighter had to buy one first
    steps: [
      { t: 'Mine 3 iron ore with a pickaxe at the mountain face by the King’s Mine mouth', short: 'Mine iron ore at the King’s Mine face', need: 3, ev: e => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' && e.mine ? e.qty : 0, at: () => abMineFace() },
      { t: () => `Smelt 1 iron bar at the mine forge, west of the mine mouth (${abSmeltPct()}% per try for you; a failed try uses up 1 ore, so mine more at the same face if you run short)`, short: () => `Smelt an iron bar at the mine forge (${abSmeltPct()}% a try)`, need: 1, ev: e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0, at: () => SF.countMat(P.pack, 'ore', 'iron') >= 3 ? abMineForge() : abMineFace() },
      { t: 'Show Greta Delve an iron bar (you keep it)', short: 'Show Greta your bar', show: () => SF.count(P.pack, 'ironbar') >= 1, at: () => gqNpc(GQD.FI1) }],
    reward: { gold: 20, items: [{ id: 'pickaxe', starter: true }], pins: ['abmine', 'abforge'] }, done: '“Good clean bar. The pick is yours, and the purse. Tobias Ironhand at the mine forge turns bars into blades, if you want to see it worked.”',
    next: 'Tobias Ironhand at the mine forge offers An Edge for Hammer & Mail (Blacksmithy 10).' },
  /* Abeerdoom skill tutorials 2 (Stage 2, docs/design/ABEERDOOM_TUTORIAL_QUEUE.md). Practice creatures (tutSpawn) rise only for a character
     on the step, are never saved and hit softly; a kill counts only by your own weapon (questEvent 'kill' from killMon), never a guard's. */
  BW1: { id: 'BW1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'swordsmanship', min: 0, n: 'A Blade for the Watch',
    say: '“The watch needs hands that know a blade. Rats nest under the barracks floor and come up into the yard: put down two of them. Wild beasts leave a Greenhand be, but these come at you first. Weapon in hand, and in war mode, mind: nobody swings from peace. My men stay out of it. A rat counts only if your own steel kills it.”',
    steps: [
      { t: 'Take a weapon in hand: a sword (Hale lends one if you have none), a mace or a spear', short: 'Equip a sword', have: () => tutMelee(wDef()), at: () => gqNpc(GQD.BW1) },
      { t: () => `Go out to the practice yard south of the barracks, enter war mode (${tutWarKey()}) and defeat 2 rats with your weapon`, short: 'Defeat rats in the barracks yard', need: 2, ev: e => e.type === 'kill' && e.mon === 'rat' && e.practice === 'yard' && TUT_MELEE.includes(e.wskill) ? 1 : 0, at: () => TUT_SPOT.yard() }],
    reward: { gold: 15, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Clean work. Bandages for the next fight; it will hit harder. If you want a real test, the dead walk in the cemetery past the north road. Ask me about the Cemetery Gate.”',
    next: 'The Cemetery Gate: Hale’s optional follow-up, one skeleton, a purse on its body and 15 gold.' },
  CG1: { id: 'CG1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', after: 'BW1', skill: 'swordsmanship', min: 0, n: 'The Cemetery Gate',
    say: '“The cemetery past the north road is unguarded ground. One restless skeleton haunts the gate itself. Put it down with your own weapon, take the purse it was buried with, and report back. Go by day: at night the dead rise in numbers. If it goes badly, run east out of the gate; the watch post stands just outside and the dead do not cross into the city.”',
    steps: [
      { t: () => `Defeat the restless skeleton at the cemetery gate, north of the castle, and take the purse off its body (${tutDay() ? 'daylight now: a good time' : 'it is night: more of the dead are up, better wait for day'}; retreat east to the watch post if you are hurt)`, short: 'Defeat the restless skeleton at the cemetery gate', need: 1, ev: e => e.type === 'kill' && e.mon === 'skeleton' && e.practice === 'grave' && TUT_MELEE.includes(e.wskill) ? 1 : 0, at: () => TUT_SPOT.grave() }],
    reward: { gold: 15 }, done: '“That is a soldier’s work. The watch will know your name.”',
    next: 'Hale pays for footpads too, out past the fields (Footpads in the Outer Fields).' },
  ED1: { id: 'ED1', guild: 'abforgeyard', npc: 'smith', town: 'abeerdoom', giver: 'Tobias Ironhand', skill: 'blacksmithy', min: 10, n: 'An Edge for Hammer & Mail',
    say: '“Hammer & Mail sells what I forge, and I take no edge from a stranger without seeing it made. Here are practice bars and straps; tongs too, if you have none. Stand by my anvil, open crafting, choose Weapons, then Dagger, in iron, and forge one. Bring it to me.”',
    grant: [{ id: 'ironbar', qty: 3 }, { id: 'strap', qty: 3 }, { id: 'tongs', qty: 1, starter: true, ifNone: true }],
    under: 'Below Blacksmithy 10 the dagger is beyond you. Buy a lesson from me (Lessons), or forge rivets until you reach 10, then come back.',
    steps: [
      { t: () => `Forge 1 iron dagger at the mine forge anvil with tongs (${tutDaggerPct()}% a try for you; a failed try uses up the bar and the strap)`, short: () => `Forge an iron dagger at the mine forge (${tutDaggerPct()}% a try)`, need: 1, ev: e => e.type === 'make' && e.out === 'dagger' && e.mat === 'iron' && e.stn === 'anvil' && e.town === 'abeerdoom' ? e.qty : 0, own: e => e.uid, at: () => TUT_SPOT.anvil() },
      { t: 'Give Tobias Ironhand the dagger you forged', short: 'Give Tobias the dagger', deliver: { id: 'dagger', mat: 'iron', n: 1, fresh: true, own: 'ED1' }, at: () => gqNpc(GQD.ED1) }],
    reward: { gold: 20, items: [{ id: 'tongs', starter: true }] }, done: '“A true edge. That one goes on Hammer & Mail’s rack. Take the purse, and fresh tongs: yours are worn by now.”',
    next: 'Tobias keeps bigger jobs under Orders, a batch of work at one price.' },
  /* Starter lessons (Stage 4): short errands that teach how the town's services work. plain: no skill header (no skill is asked for). Their steps count
     the counter's own acts (questEvent 'trade': buy, sell, deposit (gold: the coins that went in, 0 for anything else), withdraw, train; 'bandage': a treatment carried through), online too (server/src/world/quests.ts). */
  BK1: { id: 'BK1', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', skill: 'itemidentification', min: 0, plain: true, n: 'A Safe Place for Gold',
    say: '“What is in the bank is safe when you die, and safe from thieves. Gold in your pack is not, and neither is a purse in a corpse’s hand. Here are twenty gold as a start: put them into the bank with Deposit all gold, then take something out again, so you know the way both ways. Every bank in Anniabreen holds the same account.”',
    grant: [{ id: 'gold', qty: 20 }],
    steps: [
      { t: 'Deposit gold into your bank box (open the bank and press Deposit all gold)', short: 'Deposit gold in the bank', need: 1, ev: e => e.type === 'trade' && e.op === 'deposit' && e.gold > 0 ? 1 : 0, at: () => gqNpc(GQD.BK1) },
      { t: 'Take something out of your bank box (press Take, Take all or Withdraw beside it)', short: 'Take something out of the bank', need: 1, ev: e => e.type === 'trade' && e.op === 'withdraw' ? 1 : 0, at: () => gqNpc(GQD.BK1) }],
    reward: { gold: 10 }, done: '“There. Keep a purse for the road and the rest here. Wear nothing you cannot afford to lose where the dead can take it.”',
    next: 'Hal Brightwater at Brightwater Provisions teaches buying and selling (A Fair Price).' },
  FP1: { id: 'FP1', guild: 'abprov', npc: 'provisioner', town: 'abeerdoom', giver: 'Hal Brightwater', skill: 'itemidentification', min: 0, plain: true, n: 'A Fair Price',
    say: '“A shop sells at one price and buys at a lower one: that gap is how I eat. Learn it with your own coin. I give you twenty gold: buy one thing at my counter, then sell something back to me, and see what the difference is. Prices move with what is on the shelves, so look before you pay. A shopkeeper only has so much gold in his till, too.”',
    grant: [{ id: 'gold', qty: 20 }],
    steps: [
      { t: 'Buy anything at Hal’s counter (open the Buy tab)', short: 'Buy something from Hal', need: 1, ev: e => e.type === 'trade' && e.op === 'buy' ? 1 : 0, at: () => gqNpc(GQD.FP1) },
      { t: 'Sell something back to Hal (the Sell tab shows what he pays for each thing you carry; starter gear is never bought back)', short: 'Sell something to Hal', need: 1, ev: e => e.type === 'trade' && e.op === 'sell' ? 1 : 0, at: () => gqNpc(GQD.FP1) }],
    reward: { gold: 10 }, done: '“Now you know what a shop pays and asks. Sell loot where the price is best, and never carry your savings to a fight.”',
    next: 'Brother Cael at the House of the White Hand teaches the bandage (Binding Wounds).' },
  BD1: { id: 'BD1', guild: 'abwhite', npc: 'healer', town: 'abeerdoom', giver: 'Brother Cael', skill: 'healing', min: 0, plain: true, n: 'Binding Wounds',
    say: '“A bandage is the cheapest healer there is. Use it on yourself, or on a friend, standing close and in sight; it takes a few heartbeats and a blow will spoil it. Cure poison and raise the fallen come with skill, later. Here are three bandages. Hurt yourself in an honest fight first: the dock rats in the fields outside the city walls will oblige, once you strike one. Then bind two wounds and come back.”',
    grant: [{ id: 'bandage', qty: 3 }],
    steps: [
      { t: 'Bind 2 wounds with a bandage: use it from your pack on yourself or a hurt friend, and stay still while it works', short: 'Bind two wounds', need: 2, ev: e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0, at: () => P.hp < SF.maxHp(P) ? null : haunt(['rat'], 'Rats to fight') || gqNpc(GQD.BD1) }],
    reward: { gold: 10, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Steady hands. Healing grows with every wound you bind, and Anatomy makes each bandage count for more. Sister Ilse at Mercy House will tell you about the dead.”',
    next: 'Sister Ilse at Mercy House offers A Lesson Paid For and speaks of death.' },
  LS1: { id: 'LS1', guild: 'abmercy', npc: 'healer', town: 'abeerdoom', giver: 'Sister Ilse', skill: 'healing', min: 0, plain: true, n: 'A Lesson Paid For',
    say: '“Skill is learned by doing, and by being taught. Any teacher in the city will sell you a lesson: you choose how far it goes, and see the price before you pay. A teacher takes you only to 33 points, no further. Here are twenty gold: buy a lesson from me or any teacher. And if you ever die, you walk on as a ghost: go to a healer such as Brother Cael or myself, and ask to be restored. Your belongings wait on your body.”',
    grant: [{ id: 'gold', qty: 20 }],
    steps: [
      { t: 'Buy a lesson from any teacher (open Lessons, pick a skill, choose how many points)', short: 'Buy a lesson from a teacher', need: 1, ev: e => e.type === 'trade' && e.op === 'train' ? 1 : 0, at: () => gqNpc(GQD.LS1) }],
    reward: { gold: 10 }, done: '“Good. Practise what you were taught. And remember the way back if the dead take you: the nearest healer will restore you.”',
    next: 'Sister Ilse has a longer story to tell (The Winter Ledger).' },
  /* Starter lessons, batch 2 (Stage 5): magic, taming, the war stance and the law. Steps count questEvent 'cast', 'tame', 'war' and 'talk' (server/src/world/quests.ts too). */
  MG1: { id: 'MG1', guild: 'abspire', npc: 'mage', town: 'abeerdoom', giver: 'Magister Vell Arrant', skill: 'magery', min: 1.1, under: 'Buy a lesson from a teacher first (Lessons, then Magery).', n: 'A First Spell',
    say: '“A spell wants three things: mana, a page in your spellbook, and one of each reagent it names. Cast it and the reagents are spent; a spell that is cut short gives them back, but not all the mana. Stand still while you prepare it: a step or a blow breaks it. Once it is ready, walk and run as you like; it stays with you for about half a minute, until you release it at a target. Here are reagents for Lesser Mend and Arcane Arrow, the two spells in a mage’s first book. Open your spellbook, choose one and cast it. Nim Halloway sells reagents on the square, and meditation brings the mana back.”',
    grant: [{ id: 'garlic', qty: 2, ifNone: true }, { id: 'ginseng', qty: 2, ifNone: true }, { id: 'spider_silk', qty: 2, ifNone: true }, { id: 'black_pearl', qty: 2, ifNone: true }, { id: 'nightshade', qty: 2, ifNone: true }],
    steps: [
      { t: 'Cast any spell from your spellbook (prepare it, then tap a target; Lesser Mend works on yourself). Is the book empty? The Magister sells scrolls: open one from your pack and press Learn. A spell can fizzle; Nim Halloway sells more reagents', short: 'Cast a spell', need: 1, ev: e => e.type === 'cast' ? 1 : 0, at: () => gqNpc(GQD.MG1) }],
    reward: { gold: 15, items: [{ id: 'black_pearl', qty: 10, n: '10 black pearls' }, { id: 'nightshade', qty: 10, n: '10 nightshade' }] }, done: '“There is the first of many. Here are pearls and nightshade for ten more Arcane Arrows; make them count. Keep reagents in your pack, and read scrolls to learn the spells your book lacks. Later circles bring the Mark Rune and Rune Recall that carry you home.”',
    next: 'Rolf Tanager at the King’s Mews teaches taming (A Gentle Hand).' },
  TM1: { id: 'TM1', guild: 'abmews', npc: 'stable', town: 'abeerdoom', giver: 'Rolf Tanager', skill: 'animaltaming', min: 0, plain: true, n: 'A Gentle Hand',
    say: '“A beast will follow one who has won it. Start small: a hare, or a rat, which need no skill at all. Stand still beside it, say nothing foolish and let the taming run its few seconds; a wild creature that bites may turn on you if you fail. A tamed beast keeps its own hunger and loyalty: feed it, or it drifts back to the wild. You may keep a few. The fields outside the city gates are full of hares.”',
    grant: [],
    steps: [
      { t: 'Tame a hare or a rat (a hare bolts, but tires in a few seconds: run after it, press Tame within 3 m and stand still until it accepts you)', short: 'Tame a hare or rat', need: 1, ev: e => e.type === 'tame' && (e.mon === 'hare' || e.mon === 'rat') ? 1 : 0, at: () => haunt(['hare', 'rat'], 'Hares') || gqNpc(GQD.TM1) }],
    reward: { gold: 15 }, done: '“It follows you. Good. Larger beasts need more skill, and more patience. Ask me about lore, if you wish to know what a creature eats.”',
    next: 'Rolf also teaches the stable (A Stall for a Friend).' },
  WM1: { id: 'WM1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'swordsmanship', min: 0, plain: true, n: 'Stand and Stand Down',
    say: '“A weapon is drawn only in war mode. Peace is the default; nobody swings in peace, so you cannot start a brawl by accident. Press Tab (the Peace button on a phone, which then reads War) to go to war, pick a target, and Q cycles between targets. A soldier who cannot stand down is a danger to his own side: go to war now, then back to peace.”',
    grant: [],
    steps: [
      { t: () => `Enter war mode (${tutWarKey()})`, short: 'Enter war mode', need: 1, ev: e => e.type === 'war' && e.on ? 1 : 0, at: () => gqNpc(GQD.WM1) },
      { t: () => `Stand down to peace mode again (${tutWarKey()})`, short: 'Return to peace', need: 1, ev: e => e.type === 'war' && !e.on ? 1 : 0, at: () => gqNpc(GQD.WM1) }],
    reward: { gold: 10 }, done: '“Good. Peace is where you rest and trade; war is where you fight. Never forget which you are in.”',
    next: 'The Sergeant also teaches the King’s law (The King’s Peace).' },
  LW1: { id: 'LW1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'swordsmanship', min: 0, plain: true, n: 'The King’s Peace',
    say: '“Hear the law. A name in blue is an honest person. Strike an honest person unprovoked and you turn grey for a time, and the guards will cut you down in town. Kill one and you earn a count of murder; five counts and your name goes red, and you are hunted. Defend yourself and you stay clean. Full loot is the rule of this land: what you carry, a killer may take. New arrivals have it easier: your first five hours of play you are a Greenhand, with a green name; beasts hold back unless you strike them, you keep your belongings if you die, and no one may harm you or be harmed by you. Say you renounce it twice if you want it gone. Now go and tell Brother Cael at the House of the White Hand that I sent you. The healers raise the dead, and he will tell you what it costs.”',
    grant: [],
    steps: [
      { t: 'Speak to Brother Cael at the House of the White Hand', short: 'Visit Brother Cael', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0, at: () => gqNpc(GQD.BD1) }],
    reward: { gold: 10 }, done: '“Then you know the law, and where the dead are raised. Walk lawfully, and the watch is your friend.”',
    next: 'Hale drills recruits in the yard, too (A Blade for the Watch).' },
  /* Starter lessons, batch 3 (Stage 6): gathering, the road and the shadows. Steps count questEvent 'harvest' (lumber, fishing), 'camp' {op: lit | made} and 'hide' (server/src/world/quests.ts too). */
  TJ1: { id: 'TJ1', guild: 'abjoinery', npc: 'carpenter', town: 'abeerdoom', giver: 'Edwin Hartwood', skill: 'lumberjacking', min: 0, plain: true, n: 'Timber for the Hearth',
    say: '“Every beam in this city was a tree once. Walk out through any gate to where the pines stand, take a hatchet (here is one, if you have none), face a tree and chop: each stroke may fell a log or nothing at all, and a tree gives out after a while and grows back. Fell three logs and show me the work. Better wood needs more skill, and the heavy ones are best left to a stronger back.”',
    grant: [{ id: 'hatchet', qty: 1, ifNone: true }],
    steps: [
      { t: 'Fell 3 logs from trees outside the city walls (select a tree with the hatchet in your pack and keep chopping)', short: 'Fell 3 logs', need: 3, ev: e => e.type === 'harvest' && e.skill === 'lumberjacking' ? e.qty : 0, at: () => grounds('lumberjacking', 'Trees') || gqNpc(GQD.TJ1) }],
    reward: { gold: 12 }, done: '“Straight and clean. Sell the logs to a bowyer or a smith’s yard, or keep them: planks and arrows start there.”',
    next: 'Dunstan Reel at the Fish Hall teaches the rod (A Line in the Water).' },
  FS1: { id: 'FS1', guild: 'abfishhall', npc: 'fishmonger', town: 'abeerdoom', giver: 'Dunstan Reel', skill: 'fishing', min: 0, plain: true, n: 'A Line in the Water',
    say: '“A rod, a bit of patience and open water: that is all of it. Stand on the bank or the quay, select the water and cast; stay still while you wait, since a step spoils the cast. Some casts bring nothing. A rod wears out with use, too. Here is one if you have none. Land two fish and bring the smell of the quay to my door.”',
    grant: [{ id: 'rod', qty: 1, ifNone: true }],
    steps: [
      { t: 'Land 2 fish (select open water with a rod in your pack, cast and wait)', short: 'Land 2 fish', need: 2, ev: e => e.type === 'harvest' && e.skill === 'fishing' ? e.qty : 0, at: () => grounds('fishing', 'Fishing water') || gqNpc(GQD.FS1) }],
    reward: { gold: 12 }, done: '“Good fish. Cooked at a fire they feed you and heal a little; I buy them raw, too.”',
    next: 'Wendel Crane at the Exchange Hall teaches the road (A Fire in the Wild).' },
  CF1: { id: 'CF1', guild: 'aboutfit', npc: 'outfitter', town: 'abeerdoom', giver: 'Wendel Crane', skill: 'camping', min: 0, plain: true, n: 'A Fire in the Wild',
    say: '“A traveller who cannot make a fire dies of his own foolishness. Out in the wilds, use the kindling: it lights a campfire on a free tile beside you, and a fire cooks and mends and keeps off the dark. Stay close to it a while and the camp becomes secure; with a bedroll you may then make camp. A character who sleeps at their own secure camp, or in an inn, leaves the world at once when they log out, safe; anywhere else the body lingers a few minutes, and anyone may strike it. Kindling is here, and a bedroll if you have none. Light a fire outside the gates, then make camp.”',
    grant: [{ id: 'kindling', qty: 4 }, { id: 'bedroll', qty: 1, ifNone: true }],
    steps: [
      { t: 'Light a campfire outside the city (use the kindling; Wendel’s is dry and catches, later on it can fail)', short: 'Light a campfire', need: 1, ev: e => e.type === 'camp' && e.op === 'lit' ? 1 : 0, at: () => openCountry(GQD.CF1) },
      { t: 'Stay by your fire until the camp is secure, then use the bedroll to make camp', short: 'Make camp by your fire', need: 1, ev: e => e.type === 'camp' && e.op === 'made' ? 1 : 0, at: () => openCountry(GQD.CF1) }],
    reward: { gold: 15 }, done: '“Now you can cross the wilds and sleep without fear of the road. Never camp on a dungeon stair, and never leave your pack unwatched.”',
    next: 'Nell Cutter on the Silver Net quay teaches keeping out of sight (Out of Sight).' },
  HD1: { id: 'HD1', guild: 'abdock', npc: 'rogue', town: 'abeerdoom', giver: 'Nell Cutter', skill: 'hiding', min: 0, plain: true, n: 'Out of Sight',
    say: '“Folk look where they expect to look. Stand still, use Hiding, and for a few heartbeats you are not there; later it may fail, and you wait ten seconds before the next try. Hidden, you slip past creatures that have not yet marked you, but moving, fighting, casting and most skills show you again, and a creature already on your heels will not be fooled. Stealth, later, lets you walk a few paces unseen. Try it right here, in the shade of the quay.”',
    grant: [],
    steps: [
      { t: 'Hide yourself (open Skills, press Use beside Hiding and stay still; Nell’s shade hides you the first time, later on it can fail)', short: 'Hide successfully', need: 1, ev: e => e.type === 'hide' ? 1 : 0, at: () => gqNpc(GQD.HD1) }],
    reward: { gold: 10 }, done: '“There, and gone. Keep that for the day you need to be somewhere else. Mind the watch: I never saw you.”',
    next: 'Salt Hanna by the royal docks has work for a seasoned blade (The Bell Under the Boats).' },
  /* Starter lessons, batch 4 (Stage 7): the crafting bench, the cooking fire, the banker's notes, the stable and worn gear. Steps count questEvent
     'make' (crook, cooked fish), 'trade' {op: note | cash}, 'stable' {op: in | out} and 'repair' (server/src/world/quests.ts too). */
  CR1: { id: 'CR1', guild: 'abjoinery', npc: 'carpenter', town: 'abeerdoom', giver: 'Edwin Hartwood', after: 'TJ1', skill: 'carpentry', min: 0, plain: true, n: 'A Shepherd’s Crook',
    say: '“Logs are only the start. A joiner’s work is done at a workbench: stand beside one, open crafting, pick Carpentry and choose what to make. A try takes three logs, and a failed one spoils one of them. Here are six logs and a knife (if you have none). Make a shepherd’s crook at the bench in my shop; a tamer will thank you for it.”',
    grant: [{ id: 'pine', qty: 6 }, { id: 'knife', qty: 1, ifNone: true }],
    steps: [
      { t: 'Make a shepherd’s crook at a workbench (crafting, Carpentry, Shepherd’s crook; a failed try spoils one log)', short: 'Make a crook at a bench', need: 1, ev: e => e.type === 'make' && e.out === 'crook' ? e.qty : 0, at: () => workplace(['bench'], GQD.CR1, 'Workbench') }],
    reward: { gold: 12 }, done: '“A fair crook. Keep it, sell it, or hand it to a tamer. Better pieces take more skill and better wood.”',
    next: 'Dunstan Reel at the Fish Hall shows what a cooking fire is for (Fish on the Fire).' },
  CK1: { id: 'CK1', guild: 'abfishhall', npc: 'fishmonger', town: 'abeerdoom', giver: 'Dunstan Reel', after: 'FS1', skill: 'cooking', min: 0, plain: true, n: 'Fish on the Fire',
    say: '“A raw fish is half a meal. Stand beside any cooking fire, such as a kitchen hearth, an inn fire or your own campfire, open crafting, pick Cooking and cook the fish. Cooked food heals a little and sells for more. Here are two fish from the morning’s catch, and kindling in case you want a fire of your own outside the walls. Cook one for me.”',
    grant: [{ id: 'fish', qty: 2 }, { id: 'kindling', qty: 2 }],
    steps: [
      { t: 'Cook a fish at a fire (the Castle Kitchens hearth, or a campfire of your own outside the walls; stand beside it, open crafting, Cooking, Grilled perch)', short: 'Cook a fish at the castle hearth', need: 1, ev: e => e.type === 'make' && e.out === 'cookedfish' ? e.qty : 0, at: () => abHearth() || gqNpc(GQD.CK1) }],   // the Fish Hall has no fire: show the way to the Castle Kitchens hearth
    reward: { gold: 10 }, done: '“Hot and good. Eat it when you are hurt, or sell it. Stews and pies come with practice.”',
    next: 'Bess Kettleby at the Mynoc inn wants supper for a whole shift (Supper for the Shift).' },
  NT1: { id: 'NT1', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', after: 'BK1', skill: 'itemidentification', min: 0, plain: true, n: 'A Note for the Road',
    say: '“Gold is heavy and a killer may take it from your body. A bank note is a signed paper for a sum of your gold from the bank: write one here at the counter, carry it, hand it to a friend or a shop and whoever holds it may cash it at any banker. Write a note for a small sum, then cash it back. Mind that a note can be lost or stolen, like anything you carry.”',
    grant: [],
    steps: [
      { t: 'Write a bank note at the banker’s counter (Notes, choose a sum)', short: 'Write a bank note', need: 1, ev: e => e.type === 'trade' && e.op === 'note' ? 1 : 0, at: () => gqNpc(GQD.NT1) },
      { t: 'Cash a bank note at the counter (it can be yours or a friend’s)', short: 'Cash a bank note', need: 1, ev: e => e.type === 'trade' && e.op === 'cash' ? 1 : 0, at: () => gqNpc(GQD.NT1) }],
    reward: { gold: 10 }, done: '“Signed, sealed and cashed. Pay a large debt with a note and your pack stays light.”',
    next: 'Aldous also explains the notice board (Word on the Board).' },
  ST1: { id: 'ST1', guild: 'abmews', npc: 'stable', town: 'abeerdoom', giver: 'Rolf Tanager', after: 'TM1', skill: 'animaltaming', min: 0, plain: true, n: 'A Stall for a Friend',
    say: '“A tamed beast cannot go everywhere with you: dungeons and some roads are no place for it. Leave it in my stable for a fee (thirty gold, and a little each day past the first week); it waits for you in the stall and any stablemaster in the realm will hand it back. Bring your tamed hare or rat near me, open the stable here and board it. Then collect it again.”',
    grant: [],
    steps: [
      { t: 'Board a tamed pet in the stable (talk to Rolf, then Stable; the pet must be close by; the fee is 30 gold)', short: 'Stable a pet', need: 1, ev: e => e.type === 'stable' && e.op === 'in' ? 1 : 0, at: () => gqNpc(GQD.ST1) },
      { t: 'Collect it again from the stable', short: 'Collect your pet', need: 1, ev: e => e.type === 'stable' && e.op === 'out' ? 1 : 0, at: () => gqNpc(GQD.ST1) }],
    reward: { gold: 30 }, done: '“Fed and rested. The fee is on me this once: it is a good habit to leave a hurt beast with a stablemaster.”',
    next: 'Wat at the Mynoc stable yard knows horses (A Horse of Your Own).' },
  RP1: { id: 'RP1', guild: 'abforgeyard', npc: 'smith', town: 'abeerdoom', giver: 'Tobias Ironhand', skill: 'blacksmithy', min: 0, plain: true, n: 'Mend What Wears',
    say: '“Gear wears: every blow you take, every swing you make, takes a little off. See the condition in your pack. A worn piece protects less and breaks in the end, and each mending costs it a little of its best. Metal is mended at a forge or anvil with a repair kit, wood and cloth at a bench. Here is a chipped practice dagger, no good to a buyer, and three repair kits (a try can fail and uses up its kit). Take it to the anvil at the mine forge and mend it. Do not wait until your own gear is nearly gone.”',
    grant: [{ id: 'dagger', qty: 1, starter: true, worn: .85 }, { id: 'repairkit', qty: 3 }],   // .85: at Blacksmithy 0 a try succeeds about 6 in 10 (at .55 the repair difficulty put a new character at 0 %, so the 3 kits were always lost)
    steps: [
      { t: 'Mend the chipped practice dagger at an anvil or forge with a repair kit (use the repair option on it in your pack; gear of your own wears the same way)', short: 'Mend the practice dagger', need: 1, ev: e => e.type === 'repair' ? 1 : 0, at: () => workplace(['forge', 'anvil'], GQD.RP1, 'Forge') }],
    reward: { gold: 15 }, done: '“Good as it will get. Mend early, mend often, and buy new when the maximum falls too low.”',
    next: 'Tobias also wants a blade forged (An Edge for Hammer & Mail).' },
  /* Starter lessons, batch 5 (Stage 8): travel by moongate, boat or ferry, the bank's notice board and escorts, parties, guilds, house
     land, hired vendors and Help. Steps count questEvent 'voyage' {kind}, 'board' {op: pin}, 'escort' {op: take | done}, 'party' {op: join},
     'guild' {op: roll | join}, 'house' {op: survey, ok}, 'vendor' {op: buy} and 'help' (server/src/world/quests.ts too). online: the
     work is given only in the online realm (parties, guilds, houses and hired vendors are not in the offline game). */
  VY1: { id: 'VY1', guild: 'abspire', npc: 'mage', town: 'abeerdoom', giver: 'Magister Vell Arrant', skill: 'magery', min: 0, plain: true, n: 'Roads of Light and Water',
    say: '“Walking is honest, but the realm is wide. Three roads save your legs: the public moongates, which shimmer outside every great town (ours stands east of the East Gate); the boats and ferries, whose crews carry you for nothing; and, one day, your own runes. Step through the gate, look about you, and come back the same way. Mind that a gate will not take you in the middle of a fight, nor a ghost.”',
    grant: [],
    steps: [
      { t: 'Travel by moongate, boat or ferry, there and back (walk into the shimmer east of the East Gate and choose a town; or talk to a captain or ferry hand)', short: 'Travel by gate or boat, there and back', need: 2, ev: e => e.type === 'voyage' ? 1 : 0, at: () => crossing(GQD.VY1) }],
    reward: { gold: 15 }, done: '“There and back, and not a blister. The gates go to every great town; learn their names.”',
    next: 'Adda in Vespar has word to send to Moonglen (Word for Moonglen).' },
  NB1: { id: 'NB1', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', after: 'BK1', skill: 'itemidentification', min: 0, plain: true, n: 'Word on the Board',
    say: '“Every bank keeps a notice board. Folk pin what they sell, what they seek and who they are looking for; it stays up a week. Open the board here at my counter (Notice board), give your notice a title and a few honest words, and pin it. Mind your words: the whole town reads them.”',
    grant: [],
    steps: [
      { t: 'Pin a notice on the bank’s board (talk to the banker, Notice board, a title and a few words, Pin)', short: 'Pin a notice', need: 1, ev: e => e.type === 'board' && e.op === 'pin' ? 1 : 0, at: () => gqNpc(GQD.NB1) }],
    reward: { gold: 10 }, done: '“Pinned and read already, I should think. Look at the board when you pass: work is often waiting there.”',
    next: 'Aldous also knows travellers who need an escort (Safe Passage).' },
  ES1: { id: 'ES1', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', after: 'NB1', skill: 'tactics', min: 0, plain: true, n: 'Safe Passage',
    say: '“The board also lists travellers who will pay to be walked to another town: a merchant, a pilgrim, now and then a noble. Take one on, keep them close and alive, and the banker at the other end pays you their fee. They lose their nerve if beasts come near, and they will not wait for ever. The road to Brackenwold is the gentlest.”',
    grant: [],
    steps: [
      { t: 'Take on a traveller at a bank’s notice board (Notice board, Escort)', short: 'Take on a traveller', need: 1, ev: e => e.type === 'escort' && e.op === 'take' ? 1 : 0, at: () => gqNpc(GQD.ES1) },
      { t: 'Bring a traveller safely to the bank of the town they asked for, then claim the fee there (ferries and boats carry them, a moongate does not)', short: 'Bring a traveller safely', need: 1, ev: e => e.type === 'escort' && e.op === 'done' ? 1 : 0, at: () => escortBank(GQD.ES1) }],
    reward: { gold: 20 }, done: '“Delivered whole, and paid at the far end. Honest work, and the roads are safer for it.”',
    next: 'The notice board at every bank has more travellers.' },
  PT1: { id: 'PT1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'tactics', min: 0, plain: true, online: true, n: 'Shoulder to Shoulder',
    say: '“Nobody clears a crypt alone. Choose another adventurer, press ⋯ and Invite to party, or say yes when one asks you. A party shares what it sees: members on the map, their health, and loot rights you set yourselves. Find a friend in the yard and stand together. This is work for the online realm, where other folk walk.”',
    grant: [],
    steps: [
      { t: 'Join a party, or have someone join yours (choose a player, ⋯, Invite to party; or accept an invitation)', short: 'Join a party', need: 1, ev: e => e.type === 'party' && e.op === 'join' ? 1 : 0, at: () => gqNpc(GQD.PT1) }],
    reward: { gold: 15 }, done: '“Two blades, one fight. Keep the habit, and keep each other standing.”',
    next: 'Hale pays for footpads, and company helps (Footpads in the Outer Fields).' },
  GD1: { id: 'GD1', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', after: 'BK1', skill: 'itemidentification', min: 0, plain: true, online: true, n: 'The Roll of Guilds',
    say: '“A guild is a sworn company: its name over your head, its fellows at your side, its wars fought lawfully. Every guild’s Charter Stone sits in the bank’s registry, and anyone may read the roll. Open it here at my counter (Guild charter, Read the guild roll). If a guild takes your fancy, ask its master or an officer to invite you. This is work for the online realm.”',
    grant: [],
    steps: [
      { t: 'Read the roll of guilds at a bank (talk to the banker, Guild charter, Read the guild roll), or join a guild', short: 'Read the guild roll', need: 1, ev: e => e.type === 'guild' ? 1 : 0, at: () => gqNpc(GQD.GD1) }],
    reward: { gold: 10 }, done: '“Choose slowly: a guild at war is a guild whose enemies may strike you anywhere, in town too.”',
    next: 'Edwin Hartwood knows about plots and houses (A Plot of One’s Own).' },
  HS1: { id: 'HS1', guild: 'abjoinery', npc: 'carpenter', town: 'abeerdoom', giver: 'Edwin Hartwood', skill: 'carpentry', min: 0, plain: true, online: true, n: 'A Plot of One’s Own',
    say: '“One day you will want walls of your own. Houses stand on open wild land: never in a town, never on guarded ground nor the starter fields by our gates, and only one to an account. Before you buy a deed, walk the land with a surveyor’s rod: it shows where a house may stand and why not. Here is a rod, if you have none. Use it from your pack, walk past the farms, and find good land. This is work for the online realm.”',
    grant: [{ id: 'survey_rod', qty: 1, ifNone: true }],
    steps: [
      { t: 'Survey the land with a surveyor’s rod (Survey land on the rod in your pack, then walk or tap the ground)', short: 'Survey land with the rod', need: 1, ev: e => e.type === 'house' && e.op === 'survey' ? 1 : 0, at: () => gqNpc(GQD.HS1) },
      { t: 'Find a spot where the rod shows the land is good for a house (out past the starter fields, on open wild ground; the nearest is well north of the city)', short: 'Find land good for a house', need: 1, ev: e => e.type === 'house' && e.op === 'survey' && e.ok ? 1 : 0, at: () => gqNpc(GQD.HS1) }],
    reward: { gold: 15 }, done: '“Good land, and you found it yourself. Deeds come from the architect in Mynoc; the upkeep is weekly, so mind your bank.”',
    next: 'Hal Brightwater knows about hired vendors (Another’s Stall).' },
  VD1: { id: 'VD1', guild: 'abprov', npc: 'provisioner', town: 'abeerdoom', giver: 'Hal Brightwater', after: 'FP1', skill: 'itemidentification', min: 0, plain: true, online: true, n: 'Another’s Stall',
    say: '“Not every shop is mine. Folk who own a house hire vendors to sell for them while they are away, at whatever price they set. Talk to a hired vendor, look over the goods and buy something, even something small. Prices are the owner’s, not the market’s: compare before you pay. This is work for the online realm.”',
    grant: [],
    steps: [
      { t: 'Buy something from a player’s hired vendor (they stand in players’ houses with the door open to all, and players pay the town criers to call out where: talk to the vendor, choose an item, Buy)', short: 'Buy from a hired vendor', need: 1, ev: e => e.type === 'vendor' && e.op === 'buy' ? 1 : 0, at: () => hiredVendor() }],
    reward: { gold: 10 }, done: '“A fair deal, I hope. Hire your own vendor one day, and you can sell while you sleep.”',
    next: 'Wendel Crane shows where to turn for help (Where to Turn).' },
  HL1: { id: 'HL1', guild: 'aboutfit', npc: 'outfitter', town: 'abeerdoom', giver: 'Wendel Crane', skill: 'camping', min: 0, plain: true, n: 'Where to Turn',
    say: '“Before the road, know where to turn when it goes wrong. The menu holds a How to play page (Options, How to play) with the keys and the rules. In the online realm the Help button on the bar pages a Game Master, reports someone who harasses you, or walks you to the nearest town if you are truly stuck. Open it once, so you know where it is.”',
    grant: [],
    steps: [
      { t: 'Open Help (Options, How to play; in the online realm the Help button on the bar)', short: 'Open Help', need: 1, ev: e => e.type === 'help' ? 1 : 0, at: () => gqNpc(GQD.HL1) }],
    reward: { gold: 10 }, done: '“Good. Nobody is ever truly lost while someone can hear them call.”',
    next: 'Wendel also teaches the campfire (A Fire in the Wild).' },
  /* Road quests, batch 6 (Stage 9): mid-level work outside the starter lessons. Mynoc (iron for the forge, the old workings, the
     miners' supper, a horse of your own), Vespar (saddle and stable, word for Moonglen, bandage cloth, the drowned dead), Brackenwold
     (arrows), Moonglen (the college lamps) and Abeerdoom's outer fields (footpads). Each asks for a skill minimum, so a fresh
     character does not meet them before the starter lessons. They count the events the earlier batches added, plus 'ride'
     { op: 'up' } (a horse mounted) and a plain 'kill' by your own blade of a creature type (server/src/world/quests.ts too). */
  MY1: { id: 'MY1', guild: 'myforge', npc: 'smith', town: 'mynoc', giver: 'Brega', skill: 'mining', min: 10, n: 'Ore for the Forge',
    say: '“The rail-gang eats iron faster than the seams give it up. Dig me six iron ore, smelt three bars from it, and bring the bars here. Mind the vein: a seam gives only so many strokes, then it wants a rest. I pay for iron, not for stories.”',
    grant: [{ id: 'pickaxe', qty: 1, ifNone: true }],
    steps: [
      { t: 'Mine 6 iron ore (any iron vein; Mynoc’s mountain is the nearest)', short: 'Mine 6 iron ore', need: 6, ev: e => e.type === 'harvest' && e.skill === 'mining' && e.mat === 'iron' ? e.qty : 0, at: () => grounds('mining', 'Rock face') || gqNpc(GQD.MY1) },
      { t: 'Smelt 3 iron bars at a forge', short: 'Smelt 3 iron bars', need: 3, ev: e => e.type === 'smelt' && e.mat === 'iron' ? e.qty : 0, at: () => workplace(['forge'], GQD.MY1, 'Forge') },
      { t: 'Give Brega 3 iron bars', short: 'Give Brega 3 bars', deliver: { id: 'ironbar', n: 3 }, at: () => gqNpc(GQD.MY1) }],
    reward: { gold: 40 }, done: '“Sound bars. That is a week of rails, near enough. Come back when you can dig the dull ore too.”',
    next: 'Tollin at the mine stores wants the old workings cleared (Ratmen in the Old Workings).' },
  MY2: { id: 'MY2', guild: 'mystores', npc: 'miner', town: 'mynoc', giver: 'Tollin', skill: 'tactics', min: 10, n: 'Ratmen in the Old Workings',
    say: '“Something moved into the old workings after the lower gallery fell in: ratmen, a dozen of them, and they steal timber and lamp oil by the barrel. They will not leave on asking. Put three of them down with your own blade or spear and I will stand you a purse. Go armed, go with food, and do not fight in the dark more than you must.”',
    grant: [],
    steps: [
      { t: 'Defeat 3 ratmen with your own weapon (they live round the old workings outside Mynoc)', short: 'Defeat 3 ratmen', need: 3, ev: e => e.type === 'kill' && e.mon === 'ratman' ? 1 : 0, at: () => haunt(['ratman'], 'Ratmen') || gqNpc(GQD.MY2) }],
    reward: { gold: 35, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Quieter already. Here: bandages, for the next gallery. The deeper you go, the better the ore, and the worse the neighbours.”',
    next: 'Bess Kettleby at the inn wants supper for the shift (Supper for the Shift).' },
  MY3: { id: 'MY3', guild: 'mytable', npc: 'innkeeper', town: 'mynoc', giver: 'Bess Kettleby', skill: 'cooking', min: 10, n: 'Supper for the Shift',
    say: '“Forty miners come off the shift hungry and I have one spit. Cook me four helpings of roast at a fire, and bring them in while they are hot. Meat you hunt yourself: hares, deer, boar, anything that has not got teeth for you first. I pay in coin.”',
    grant: [],
    steps: [
      { t: 'Cook 4 slices of meat at a fire', short: 'Cook 4 slices of meat', need: 4, ev: e => e.type === 'make' && e.out === 'cookedmeat' ? e.qty : 0, at: () => { if (lacking('meat', 1)) return haunt(['hare', 'deer', 'boar'], 'Game to hunt') || gqNpc(GQD.MY3); const f = workplace(['fire'], GQD.MY3, 'Cooking fire'); return f && f.role ? openCountry(GQD.MY3) : f; } },   // Mynoc has no public fire: a campfire outside the walls
      { t: 'Give Bess 4 cooked slices', short: 'Give Bess 4 slices', deliver: { id: 'cookedmeat', n: 4 }, at: () => gqNpc(GQD.MY3) }],
    reward: { gold: 30 }, done: '“Hot and plain, the way they like it. Sit down, you have earned a bench.”',
    next: 'Wat at the stable yard knows horses (A Horse of Your Own).' },
  TM2: { id: 'TM2', guild: 'mystable', npc: 'stable', town: 'mynoc', giver: 'Wat', skill: 'animaltaming', min: 25, n: 'A Horse of Your Own',
    say: '“A hare is a lesson, a horse is a trade. The wild horses of the plains are wary and quick, and a horse that will not take to you will bolt. Find one, keep your distance until it settles, and use your Taming on it. Stand still beside it until it accepts you, and be gentle. Then go see Bree Holloway in Vespar about the saddle.”',
    grant: [],
    steps: [
      { t: 'Tame a horse (a plains animal; it takes Animal Taming 29 or more to be sure of it)', short: 'Tame a horse', need: 1, ev: e => e.type === 'tame' && e.mon === 'horse' ? 1 : 0, at: () => haunt(['horse'], 'Wild horses') || gqNpc(GQD.TM2) }],
    reward: { gold: 40 }, done: '“There is your horse. Feed it, and keep its loyalty up; a neglected beast walks off. Bree in Vespar will show you the saddle.”',
    next: 'Saddle Up (Bree Holloway, Vespar) follows.' },
  RD1: { id: 'RD1', guild: 'vsstable', npc: 'stable', town: 'vespar', giver: 'Bree Holloway', after: 'TM2', skill: 'animaltaming', min: 25, n: 'Saddle Up',
    say: '“A tamed horse is a rider’s horse. Stand beside it and press Ride, or press R near it: you mount, the horse leaves the world and travels with you through stairs and gates, and you walk at a run and gallop faster still. A hard blow can throw you, and a thrown rider walks home. Mount your horse, then board it in my stable for the night, and collect it again whenever you like.”',
    grant: [],
    steps: [
      { t: 'Ride your tamed horse (stand beside it, then press Ride or R)', short: 'Ride a horse', need: 1, ev: e => e.type === 'ride' && e.op === 'up' ? 1 : 0, at: () => gqNpc(GQD.RD1) },
      { t: 'Board a pet in the stable (the fee is 30 gold; the pet must be close by)', short: 'Stable a pet', need: 1, ev: e => e.type === 'stable' && e.op === 'in' ? 1 : 0, at: () => gqNpc(GQD.RD1) }],
    reward: { gold: 45 }, done: '“Good seat. That fee is refunded once; after that a stable is a bed like any other. Every stablemaster in the realm will hand your horse back.”',
    next: 'Adda in Vespar has word to send to Moonglen (Word for Moonglen).' },
  VS1: { id: 'VS1', guild: 'vssupply', npc: 'provisioner', town: 'vespar', giver: 'Adda', skill: 'itemidentification', min: 0, plain: true, n: 'Word for Moonglen',
    say: '“The college at Moonglen has not paid its last order, and my carter is down with fever. Go yourself: Captain Rhea’s boat from the Vespar landing will take you, or any moongate. Find Sela at the college bank and tell her Adda’s account is open. Come back with her word.”',
    grant: [],
    steps: [
      { t: 'Travel to Moonglen by boat or moongate', short: 'Travel to Moonglen', need: 1, ev: e => (e.type === 'voyage' && e.to === 'Moonglen') || (e.type === 'talk' && e.npc.startsWith('Sela')) ? 1 : 0, at: () => gqNpc({ npc: 'banker', town: 'moonglen', giver: 'Sela' }) },
      { t: 'Speak to Sela at the Moonglen college bank', short: 'Speak to Sela', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Sela') ? 1 : 0, at: () => gqNpc({ npc: 'banker', town: 'moonglen', giver: 'Sela' }) }],
    reward: { gold: 30 }, done: '“Paid and settled, you say? Then you have saved me a week. Here, for the boat fare.”',
    next: 'Magister Orrin at the college wants the lamps lit (The Lamps of Moonglen).' },
  VS2: { id: 'VS2', guild: 'vstailor', npc: 'tailor', town: 'vespar', giver: 'Merrin', skill: 'tailoring', min: 10, n: 'Cloth for the Wounded',
    say: '“Brother Lune is out of bandages again, and I am out of patience. Cut and roll ten of them at a bench, in Abeerdoom if you have none nearer: two cloth makes five, and a try can fail. Bring me five for his shelf and keep the rest for yourself.”',
    grant: [{ id: 'sewkit', qty: 1, ifNone: true }],
    steps: [
      { t: 'Make 10 bandages at a workbench (2 cloth makes 5; a sewing kit is lent if you have none; Vespar has no bench, but Abeerdoom’s workshops do, one moongate away)', short: 'Make 10 bandages', need: 10, ev: e => e.type === 'make' && e.out === 'bandage' ? e.qty : 0, at: () => workplace(['bench'], GQD.VS2, 'Workbench') },
      { t: 'Give Merrin 5 bandages (keep the rest)', short: 'Give Merrin 5 bandages', deliver: { id: 'bandage', n: 5 }, at: () => gqNpc(GQD.VS2) }],
    reward: { gold: 35 }, done: '“Neat work. Lune will pass them round the infirmary by supper.”',
    next: 'Brother Lune at the Vespar healing house needs a fighter (The Drowned Dead).' },
  VS3: { id: 'VS3', guild: 'vshouse', npc: 'healer', town: 'vespar', giver: 'Brother Lune', skill: 'tactics', min: 15, n: 'The Drowned Dead',
    say: '“The sea gives back what it cannot keep. Drowned skeletons walk out of the cemetery earth and the Sunken Bell’s lower stairs, and they will not lie still for prayers alone. Put four of them to rest with your own weapon: strike in war mode, and bind your wounds between fights. I will not ask what you find on them.”',
    grant: [],
    steps: [
      { t: 'Defeat 4 drowned skeletons with your own weapon (cemeteries and the Sunken Bell)', short: 'Defeat 4 skeletons', need: 4, ev: e => e.type === 'kill' && e.mon === 'skeleton' ? 1 : 0, at: () => haunt(['skeleton'], 'Skeletons') || gqNpc(GQD.VS3) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Rest well, poor souls. Take these; you will bleed more than you think.”',
    next: 'Quill at the Vespar bank has work for a veteran (Count What You Take).' },
  BR1: { id: 'BR1', guild: 'brfletch', npc: 'fletcher', town: 'skara', giver: 'Ash', skill: 'bowcraft', min: 10, n: 'Arrows for the Wardens',
    say: '“The wardens of the Brackenwold road shoot faster than I fletch. Forty arrows to the batch at a workbench: a knife, a bundle of shafts cut from a log, ten feathers and a shard for the heads, and fifteen of them come to me. My own bench is firewood since the frost; Abeerdoom has plenty. The rest are yours to loose at whatever deserves it.”',
    grant: [{ id: 'knife', qty: 1, ifNone: true }, { id: 'feather', qty: 10, ifNone: true }, { id: 'ironshard', qty: 1, ifNone: true }],
    steps: [
      { t: 'Make 20 arrows at a workbench (cut a bundle of shafts from a pine log, then 10 feathers and an iron shard, which is cut from an iron bar at an anvil; a knife, feathers and one shard are lent if you have none; the nearest benches are in Abeerdoom)', short: 'Make 20 arrows', need: 20, ev: e => e.type === 'make' && e.out === 'arrow' ? e.qty : 0, at: () => workplace(['bench'], GQD.BR1, 'Workbench') },
      { t: 'Give Ash 15 arrows (keep the rest)', short: 'Give Ash 15 arrows', deliver: { id: 'arrow', n: 15 }, at: () => gqNpc(GQD.BR1) }],
    reward: { gold: 40 }, done: '“Straight, and well fletched. The wardens will be glad of them.”',
    next: 'Maeve at the inn needs a rope mended (The Rope Across the Strait).' },
  ML1: { id: 'ML1', guild: 'mgorrin', npc: 'mage', town: 'moonglen', giver: 'Magister Orrin', skill: 'magery', min: 20, n: 'The Lamps of Moonglen',
    say: '“Moonglen keeps its lamps lit by working, not by habit: every night someone from the college casts a light over the quad, and we are short of hands. Cast three spells of your own choosing, anything you have in your book and the reagents for, and then go and hear Astronomer Iska on why the lamps matter. Tell her I sent you.”',
    grant: [],
    steps: [
      { t: 'Cast 3 spells from your spellbook (prepare, then tap a target)', short: 'Cast 3 spells', need: 3, ev: e => e.type === 'cast' ? 1 : 0, at: () => gqNpc(GQD.ML1) },
      { t: 'Speak to Astronomer Iska at the Moonglen college', short: 'Speak to Iska', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0, at: () => gqNpc(GQD.MO1) }],
    reward: { gold: 45, items: [{ id: 'black_pearl', qty: 10, n: '10 black pearls' }, { id: 'nightshade', qty: 10, n: '10 nightshade' }] }, done: '“She told you about the long dusk, I expect. Good. The lamps are lit; the college thanks you, and pays its casters in reagents too.”',
    next: 'Astronomer Iska has a question about the tide (The Tide That Keeps Its Own Time).' },
  FT1: { id: 'FT1', guild: 'abbarracks', npc: 'trainer', town: 'abeerdoom', giver: 'Sergeant-at-arms Roderic Hale', skill: 'tactics', min: 10, n: 'Footpads in the Outer Fields',
    say: '“Footpads have taken to the fields outside our gates, a few within sight of the walls and more further out: ragged men in worn leather, no match for a soldier but plenty for a traveller alone. Put three of them down with your own weapon. They carry little, but what they carry is worn starter leather, and a purse. Stay in war mode, mind your health, and fall back to the gates if it goes wrong.”',
    grant: [],
    steps: [
      { t: 'Defeat 3 footpads (the nearest keep to the fields 70 m and more outside Abeerdoom’s gates; most are further out)', short: 'Defeat 3 footpads', need: 3, any: true, ev: e => e.type === 'kill' && e.mon === 'footpad' ? 1 : 0, at: () => haunt(['footpad'], 'Footpads') || gqNpc(GQD.FT1) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Roads quieter already. The watch owes you one, and so do the farmers.”',
    next: 'Salt Hanna by the royal docks has darker work (The Bell Under the Boats).' },
  BN1: { id: 'BN1', guild: 'brinn', npc: 'innkeeper', town: 'skara', giver: 'Maeve', skill: 'tactics', min: 0, plain: true, n: 'The Rope Across the Strait',
    say: '“Don’t tell Wenna I said so, but that ferry rope is more knot than rope. She will not hear it from me. Go over on the ferry and look at it, then ask Dorn at the far paddock what it needs. He splices it every spring and grumbles about it till summer. It will be sinew, I expect. Deer and wolves have it, if you carry a skinning knife.”',
    grant: [{ id: 'knife', qty: 1, ifNone: true }],
    steps: [
      { t: 'Ride the ferry across the strait', short: 'Cross on the ferry', need: 1, ev: e => e.type === 'voyage' && e.kind === 'ferry' ? 1 : 0, at: () => crossing(GQD.BN1, 'ferry') },
      { t: 'Ask Dorn, the stablehand across the water, what the rope needs', short: 'Speak to Dorn', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Dorn') ? 1 : 0, at: () => gqNpc({ npc: 'stable', town: 'skaraland', giver: 'Dorn' }) },
      { t: 'Bring Maeve 4 sinew (carve deer, boar or wolves with a knife; a knife is lent if you have none)', short: 'Bring Maeve 4 sinew', deliver: { id: 'sinew', n: 4 }, at: () => (lacking('sinew', 4) && haunt(['deer', 'boar'], 'Deer')) || gqNpc(GQD.BN1) }],
    reward: { gold: 40 }, done: '“Good long strands. I shall say a traveller left them, and Wenna can be grateful to nobody in particular.”',
    next: 'The strait will hold another season.' },
  BN2: { id: 'BN2', guild: 'brrangers', npc: 'ranger', town: 'skaraland', giver: 'Ranger-captain Hale', skill: 'tactics', min: 20, n: 'Wolves Past the Fields',
    say: '“A woodcutter’s girl came in last night without her basket and with all her fingers, which is luck. The pack has grown bold past the fields. You can thin it, with your own weapon, three wolves. Or, if you have the gift, win one over: a wolf that follows a person teaches the rest to keep off. Either will do me. I do not care how the road gets quiet.”',
    grant: [],
    steps: [
      { t: 'Defeat 3 wolves with your own weapon, or tame 1 wolf instead', short: 'Defeat 3 wolves or tame 1', need: 3, ev: e => e.type === 'kill' && ['grey_wolf', 'timber_wolf', 'dire_wolf'].includes(e.mon) ? 1 : e.type === 'tame' && ['grey_wolf', 'timber_wolf', 'dire_wolf'].includes(e.mon) ? 3 : 0, at: () => haunt(['grey_wolf', 'timber_wolf'], 'Wolves') || gqNpc(GQD.BN2) }],
    reward: { gold: 40, items: [{ id: 'arrow', qty: 20, n: '20 arrows' }] }, done: '“The girl has gone back for her basket. I told her to take her father. Here, something for the road.”',
    next: 'The rangers will remember who helped.' },
  BN3: { id: 'BN3', guild: 'brheal', npc: 'healer', town: 'skara', giver: 'Old Rowan', skill: 'alchemy', min: 0, plain: true, n: 'Rowan’s Winter Shelf',
    say: '“The shelf is bare and the rangers will not stop falling out of trees. I had a better draught than mine once, from Sister Moira at Moonglen. Go and ask how she brews it, then brew two for me. A marshroot and a vial each, at a still. The root grows in the wet ground by Moonglen, and there are stills in Abeerdoom. Spoil one and you try again. I did, for years.”',
    grant: [{ id: 'vial', qty: 2, ifNone: true }],
    steps: [
      { t: 'Ask Sister Moira at Moonglen how she brews it', short: 'Speak to Sister Moira', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Sister Moira') ? 1 : 0, at: () => gqNpc({ npc: 'healer', town: 'moonglen', giver: 'Sister Moira' }) },
      { t: 'Brew 2 lesser healing draughts at a still (1 marshroot and 1 vial each; marshroot is picked near Moonglen and Abeerdoom, and the nearest stills are in Abeerdoom)', short: 'Brew 2 lesser draughts', need: 2, ev: e => e.type === 'make' && e.out === 'draught_lesser' ? e.qty : 0, at: () => (lacking('marshroot', Math.max(1, 2 - (gq('BN3').p[1] || 0))) && patch('marshroot', 'Marshroot')) || workplace(['still'], GQD.BN3, 'Still') },
      { t: 'Give Old Rowan 2 lesser healing draughts', short: 'Give Rowan 2 draughts', deliver: { id: 'draught_lesser', n: 2 }, at: () => gqNpc(GQD.BN3) }],
    reward: { gold: 35, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Moira always did stir it widdershins. Take these linens; I have more cloth than sense.”',
    next: 'The shelf will last till the thaw.' },
  BN4: { id: 'BN4', guild: 'brstable', npc: 'stable', town: 'skaraland', giver: 'Dorn', skill: 'tracking', min: 0, plain: true, n: 'The Mule Called Turnip',
    say: '“You have heard the criers: lost, one grey mule, answers to Turnip. He is mine. Every town says it saw him, which cannot all be true. Ask at Vespar first, Old Cray at the fish hall or Adda at the supplies, whichever you like. Then try Mynoc, Wat at the stables or Bess at the inn. Somebody is selling grey mules and calling them mine.”',
    grant: [],
    steps: [
      { t: 'Ask about Turnip in Vespar: Old Cray or Adda', short: 'Ask in Vespar', need: 1, ev: e => e.type === 'talk' && (e.npc.startsWith('Old Cray') || e.npc.startsWith('Adda')) ? 1 : 0, at: () => gqNpc({ npc: 'fishmonger', town: 'vespar', giver: 'Old Cray' }) },
      { t: 'Ask about Turnip in Mynoc: Wat or Bess Kettleby', short: 'Ask in Mynoc', need: 1, ev: e => e.type === 'talk' && (e.npc.startsWith('Wat,') || e.npc.startsWith('Bess Kettleby')) ? 1 : 0, at: () => gqNpc({ npc: 'stable', town: 'mynoc', giver: 'Wat' }) }],
    reward: { gold: 30 }, done: '“Sold twice in Vespar, lent once in Mynoc, and this morning he walked into my own paddock and ate my hat. Your pay, for the boot leather.”',
    next: 'He will wander again. He always does.' },
  MO1: { id: 'MO1', guild: 'mgsky', npc: 'scholar', town: 'moonglen', giver: 'Astronomer Iska', skill: 'cartography', min: 0, plain: true, n: 'The Tide That Keeps Its Own Time',
    say: '“An astronomer before me swore the causeway tide does not follow the moon. She walked out to measure it and did not come back, and her tables still do not match. I want a fresh reading. Draw a chart of where you stand, sit out a while by a fire of your own, and then take the chart to Archivist Venn, who has her tables.”',
    grant: [{ id: 'mappen', qty: 1, ifNone: true }, { id: 'blankmap', qty: 1, ifNone: true }],
    steps: [
      { t: 'Draw a local map (Cartography; a mapping pen and a blank map are lent if you have none)', short: 'Draw a local map', need: 1, ev: e => e.type === 'make' && e.out === 'map_local' ? 1 : 0, at: () => gqNpc(GQD.MO1) },
      { t: 'Light a campfire and make camp with a bedroll while you watch the water', short: 'Make camp', need: 1, ev: e => e.type === 'camp' && e.op === 'made' ? 1 : 0, at: () => openCountry(GQD.MO1) },
      { t: 'Compare your chart with her tables: speak to Archivist Venn', short: 'Speak to Venn', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Archivist Venn') ? 1 : 0, at: () => gqNpc({ npc: 'scholar', town: 'moonglen', giver: 'Archivist Venn' }) }],
    reward: { gold: 35 }, done: '“It is out by the same hour hers was. Forty years apart. I shall sleep badly, and thank you for it.”',
    next: 'The college will keep your reading beside hers.' },
  MO2: { id: 'MO2', guild: 'mgnettle', npc: 'reagents', town: 'moonglen', giver: 'Nettle', skill: 'tactics', min: 0, plain: true, n: 'Wings Over the Marsh Path',
    say: '“My marshroot comes off the low ground, and my gatherer will not go since the harpies started calling to him by name. Put three of them down yourself, or if you are no fighter, practise going unseen until you can slip past them: hide three times where you stand. Then bring me the roots he did not.”',
    grant: [],
    steps: [
      { t: 'Defeat 3 harpies with your own weapon, or hide successfully 3 times instead', short: 'Defeat 3 harpies or hide 3 times', need: 3, ev: e => e.type === 'hide' || (e.type === 'kill' && (e.mon === 'harpy' || e.mon === 'stone_harpy')) ? 1 : 0, at: () => haunt(['harpy', 'stone_harpy'], 'Harpies') || gqNpc(GQD.MO2) },
      { t: 'Bring Nettle 4 marshroot (picked in the wet ground near Moonglen, or bought from Sorrel at Saltmarsh Quay)', short: 'Bring Nettle 4 marshroot', deliver: { id: 'marshroot', n: 4 }, at: () => (lacking('marshroot', 4) && patch('marshroot', 'Marshroot')) || gqNpc(GQD.MO2) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Muddy, whole, and nobody carried off. That is better than he ever managed.”',
    next: 'The stall is stocked again.' },
  MO3: { id: 'MO3', guild: 'mginn', npc: 'innkeeper', town: 'moonglen', giver: 'Pell', skill: 'fishing', min: 0, plain: true, n: 'Fish Night at the College',
    say: '“Once a week the students eat something that is not bread and argument. The boat has not brought fish, so it falls to whoever will stand on the shore. Land four, cook them over a campfire outside the town, and bring them hot. Here is kindling. The observatory eats last and complains first.”',
    grant: [{ id: 'rod', qty: 1, ifNone: true }, { id: 'kindling', qty: 3, ifNone: true }],
    steps: [
      { t: 'Land 4 fish (select open water with a rod in your pack; a rod is lent if you have none)', short: 'Land 4 fish', need: 4, ev: e => e.type === 'harvest' && e.skill === 'fishing' ? e.qty : 0, at: () => grounds('fishing', 'Fishing water') || gqNpc(GQD.MO3) },
      { t: 'Give Pell 4 cooked fish (cook them at any fire: light the kindling outside the town for your own)', short: 'Give Pell 4 cooked fish', deliver: { id: 'cookedfish', n: 4 }, at: () => lacking('cookedfish', 4) ? openCountry(GQD.MO3) : gqNpc(GQD.MO3) }],
    reward: { gold: 35 }, done: '“Listen to that: nobody is disputing anything. Sit, there is a plate for you.”',
    next: 'Come by on fish night.' },
  VS4: { id: 'VS4', guild: 'vssupply', npc: 'provisioner', town: 'vespar', giver: 'Adda', skill: 'tactics', min: 0, plain: true, n: 'Nobody Walks Alone',
    say: '“Three carts left short of hands this week and I will not lose a fourth. Find company before you set out: join a party, or if there is nobody about, pin a notice on a bank’s board so the next one knows there is work. Then take on a traveller from the board and see them all the way to the town they ask for.”',
    grant: [],
    steps: [
      { t: 'Join a party, or pin a notice on a bank’s notice board', short: 'Join a party or pin a notice', need: 1, ev: e => (e.type === 'party' && e.op === 'join') || (e.type === 'board' && e.op === 'pin') ? 1 : 0, at: () => gqNpc(GQD.VS4) },
      { t: 'Take on a traveller at a bank’s notice board (Notice board, Escort)', short: 'Take on a traveller', need: 1, ev: e => e.type === 'escort' && e.op === 'take' ? 1 : 0, at: () => gqNpc({ npc: 'banker', town: 'vespar', giver: 'Quill' }) },
      { t: 'Bring the traveller safely to the bank of the town they asked for, then claim the fee there', short: 'Bring the traveller safely', need: 1, ev: e => e.type === 'escort' && e.op === 'done' ? 1 : 0, at: () => escortBank({ npc: 'banker', town: 'vespar', giver: 'Quill' }) }],
    reward: { gold: 35 }, done: '“Arrived with both boots. You would be surprised how seldom I hear that. Here, on top of their fee.”',
    next: 'Adda will ask for you by name.' },
  DB1: { id: 'DB1', guild: 'abdocktavern', npc: 'innkeeper', town: 'abeerdoom', giver: 'Salt Hanna', arms: true, skill: 'tactics', min: 40, n: 'The Bell Under the Boats',
    say: '“My Coll heard the bell three nights running, and a man who hears it does not sail. He has not earned a coin since. The stair is on the shore south-west of the West Gate. Go down and quiet what guards it: two of the bell sentinels on the second floor, or one drowned captain below them if you are that sort. Then I can tell him it has stopped, and not be lying.”',
    grant: [],
    steps: [
      { t: 'In the Sunken Bell, defeat 2 bell sentinels, or 1 drowned captain instead, with your own weapon', short: 'Quiet the bell’s guard', need: 2, ev: e => e.type === 'kill' ? (e.mon === 'captain' ? 2 : e.mon === 'sentinel' ? 1 : 0) : 0, at: () => delve(['sentinel', 'captain'], 244.5, 1165) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“He slept. Snored, even. I had forgotten how loud he is. Bless you, and take these for your own bruises.”',
    next: 'The boats go out tomorrow.' },
  DL1: { id: 'DL1', guild: 'mglibrary', npc: 'scholar', town: 'moonglen', giver: 'Archivist Venn', arms: true, skill: 'tactics', min: 45, n: 'Mind the Mirrors',
    say: '“The founders sealed a man in that tower who called himself King of Anniabreen, and we have kept the key ever since. Lately the pages about him turn themselves. Go to Liar’s Keep, at the north tip, and put down three of the wrapped dead on the mirror stair. Do not believe anything said to you there. Then tell Astronomer Iska what you saw; she doubts me.”',
    grant: [],
    steps: [
      { t: 'Defeat 3 mummies with your own weapon (Liar’s Keep, second floor)', short: 'Defeat 3 mummies', need: 3, ev: e => e.type === 'kill' && e.mon === 'mummy' ? 1 : 0, at: () => delve(['mummy'], 2348.5, 597.5) },
      { t: 'Tell Astronomer Iska what you saw', short: 'Speak to Iska', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0, at: () => gqNpc({ npc: 'scholar', town: 'moonglen', giver: 'Astronomer Iska' }) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“She believes it, coming from you. That is mildly insulting. The pages have stopped, for now.”',
    next: 'The key stays with the college.' },
  DH1: { id: 'DH1', guild: 'myward', npc: 'healer', town: 'mynoc', giver: 'Sister Ewe', arms: true, skill: 'tactics', min: 55, n: 'The Lantern That Came Back',
    say: '“Twelve went down Hollowdeep to learn why the ore moved, and the lantern came up the shaft alone. My grandmother held it. I would have someone answer for them. Break two of the earth elementals, the ones that walk like the hill got up, then tell Tollin at the mine stores. He keeps the ledger and there is a line in it still open.”',
    grant: [],
    steps: [
      { t: 'Defeat 2 earth elementals with your own weapon (Hollowdeep, or the high ridges)', short: 'Defeat 2 earth elementals', need: 2, ev: e => e.type === 'kill' && e.mon === 'earth_elemental' ? 1 : 0, at: () => delve(['earth_elemental'], 1699.5, 260.5) },
      { t: 'Tell Tollin at the Mynoc mine stores, for his ledger', short: 'Speak to Tollin', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Tollin') ? 1 : 0, at: () => gqNpc({ npc: 'miner', town: 'mynoc', giver: 'Tollin' }) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“He drew the line through. Then he sat a long while. So did I.”',
    next: 'Mynoc will not forget it.' },
  DG1: { id: 'DG1', guild: 'vsbank', npc: 'banker', town: 'vespar', giver: 'Quill', arms: true, skill: 'tactics', min: 65, n: 'Count What You Take',
    say: '“My family’s strongroom went into the Maw with half of Vespar’s. I do not ask for it back; we swear by it now. I ask that the nest be thinned before it comes up the road. Alligators and great serpents, in the cliffs north-east of town. Serpents count double. Whatever you carry out, count it, and put some in the bank where I can see it.”',
    grant: [],
    steps: [
      { t: 'Thin the Maw’s nest with your own weapon: alligators count 1, giant serpents count 2', short: 'Thin the nest', need: 4, ev: e => e.type === 'kill' ? (e.mon === 'giant_serpent' ? 2 : e.mon === 'alligator' ? 1 : 0) : 0, at: () => delve(['giant_serpent', 'alligator'], 1923.5, 606.5) },
      { t: 'Deposit gold at any bank', short: 'Deposit gold', need: 1, ev: e => e.type === 'trade' && e.op === 'deposit' && e.gold > 0 ? 1 : 0, at: () => gqNpc(GQD.DG1) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Counted, entered and witnessed. A man who takes one heap is lucky. You seem to have taken none you cannot account for.”',
    next: 'The bank remembers its friends.' },
  DS1: { id: 'DS1', guild: 'abmercy', npc: 'healer', town: 'abeerdoom', giver: 'Sister Ilse', arms: true, skill: 'tactics', min: 70, n: 'Names in the Keeper’s Book',
    say: '“A woman came to me with a dream and a name her family had not said in a hundred years. It is written in Sorrowstone, they say, with those who wronged the dead. Go to the crypt in Mirefen. Lay three of its mourners to rest: a pale wraith counts once, a grave knight twice. Rob no tomb. Then ask Brother Cael to light a candle for her.”',
    grant: [],
    steps: [
      { t: 'In Sorrowstone, lay the mourners to rest with your own weapon: pale wraiths count 1, grave knights 2', short: 'Lay the mourners to rest', need: 3, ev: e => e.type === 'kill' ? (e.mon === 'grave_knight' ? 2 : e.mon === 'pale_wraith' ? 1 : 0) : 0, at: () => delve(['pale_wraith', 'grave_knight'], 842.5, 1428.5) },
      { t: 'Ask Brother Cael to light a candle', short: 'Speak to Brother Cael', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0, at: () => gqNpc({ npc: 'healer', town: 'abeerdoom', giver: 'Brother Cael' }) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 10, n: '10 bandages' }] }, done: '“She says she did not dream last night. I did not ask what that means to her. Bind yourself; you look as if you carried it back.”',
    next: 'The candle is still burning.' },
  DW1: { id: 'DW1', guild: 'mgheal', npc: 'healer', town: 'moonglen', giver: 'Sister Moira', arms: true, skill: 'tactics', min: 80, n: 'Those Who Asked for Bread',
    say: '“Two students went south to the old fortress in Greyspine because someone told them it feeds the hungry. It does, and it takes a tithe for it. I cannot swear to either banner, but I can ask you. Break three of the Tithe, acolytes or worse. Bring bandages: bind three wounds, yours or anyone’s you find.”',
    grant: [],
    steps: [
      { t: 'In Wyrmhold, defeat 3 of the Crimson Tithe with your own weapon', short: 'Defeat 3 of the Tithe', need: 3, ev: e => e.type === 'kill' && e.mon.startsWith('tithe_') ? 1 : 0, at: () => delve(TITHE, 1985.5, 1206.5) },
      { t: 'Bind 3 wounds with bandages, your own or another’s', short: 'Bind 3 wounds', need: 3, ev: e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0, at: () => gqNpc(GQD.DW1) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 10, n: '10 bandages' }] }, done: '“One of them has written. He is coming home, thin and ashamed, which is the best way to come home. Thank you.”',
    next: 'The road south is a little safer.' },
  /* The Winter Ledger (docs/lore/THE_WINTER_LEDGER.md): one story in six chapters, through Abeerdoom, Moonglen, Mynoc, Vespar and
     Brackenwold and all six dungeons, each chapter after the one before. The last chapter is a choice of three (not: the other
     two): the crown, the charter towns or the dead. Whichever is taken first shuts the others for good, and each ends differently. */
  WL1: { id: 'WL1', guild: 'abmercy', npc: 'healer', town: 'abeerdoom', giver: 'Sister Ilse', skill: 'tactics', min: 0, fit: 40, plain: true, n: 'The Winter Ledger: A Clerk’s Last Breath',
    say: '“Eustace Hewett died in my care last night. A lifetime an under-clerk at the Exchange, and nobody came to sit with him. The dead name those who wronged them. He named himself. ‘The winter was paid for twice,’ he said, ‘and the second time is my doing. Ask Penwright for the Winter Ledger. Ask my brother for the ring.’ His brother Padrig was a fisher, and the bell took his boat years ago. Aldous Penwright keeps the ledger at the West Bank. Padrig you will find under the harbour, south-west of the West Gate, and the drowned will not speak while the bell’s guard walks.”',
    grant: [],
    steps: [
      { t: 'Ask Aldous Penwright at the West Bank about the Winter Ledger', short: 'Speak to Aldous Penwright', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Aldous Penwright') ? 1 : 0, at: () => gqNpc({ npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright' }) },
      { t: 'In the Sunken Bell, quiet the bell’s guard so the drowned can speak: a bell sentinel counts 1, a drowned captain 2, the Bellkeeper 3 (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Quiet the bell’s guard', need: 3, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'bellkeeper' ? 3 : e.mon === 'captain' ? 2 : e.mon === 'sentinel' ? 1 : 0) : 0, at: () => delve(['sentinel', 'captain', 'bellkeeper'], 244.5, 1165) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Penwright told you a leaf is cut from the book, then. He has known for years and asked nobody. And Padrig kept the ring; I heard him say so. It is no clerk’s ring. The face is cut backwards, like a thing copied in a glass. I know one place that ever dealt in such work, and the college keeps its key.”',
    next: 'Next chapter: Archivist Venn, at the Moonglen tower library.' },
  WL2: { id: 'WL2', guild: 'mglibrary', npc: 'scholar', town: 'moonglen', giver: 'Archivist Venn', after: 'WL1', skill: 'tactics', min: 0, fit: 75, plain: true, n: 'The Winter Ledger: A Seal Seen in a Glass',
    say: '“A backwards seal. Yes. The man in the tower had a seal-cutter, and it is written that no writ under his seal was ever doubted, whoever’s name it carried. A clerk from Abeerdoom came to read those pages the spring after the Long Winter. I let him. I let anyone. Go up the mirror stair in Liar’s Keep and see what he saw; the wrapped dead will object. Then take the date on the clerk’s writ to Astronomer Iska. She will know what the sky was doing that night, and she will not care what it means.”',
    grant: [],
    steps: [
      { t: 'In Liar’s Keep, at Moonglen’s north tip, clear the mirror stair: a mummy counts 1, the False King 3 (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Clear the mirror stair', need: 3, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'false_king' ? 3 : e.mon === 'mummy' ? 1 : 0) : 0, at: () => delve(['mummy', 'false_king'], 2348.5, 597.5) },
      { t: 'Ask Astronomer Iska about the night the writ was sealed (she keeps the stars’ hours)', short: 'Speak to Iska', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Astronomer Iska') ? 1 : 0, at: () => gqNpc({ npc: 'scholar', town: 'moonglen', giver: 'Astronomer Iska' }) }],
    reward: { gold: 40, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“So he copied the levy seal in a mirror and wrote himself a second weighing. And Iska says the causeway ice broke three nights before the date on his writ. I do not know what to do with that, so I shall file it. The writ was false. The carts it moved were real, and Mynoc’s ore went first. Tollin weighs every cart that leaves the hill.”',
    next: 'Next chapter: Tollin, at the Mynoc mine stores.' },
  WL3: { id: 'WL3', guild: 'mystores', npc: 'miner', town: 'mynoc', giver: 'Tollin', after: 'WL2', skill: 'tactics', min: 0, fit: 55, plain: true, n: 'The Winter Ledger: Twice Weighed',
    say: '“The Winter Levy. Mynoc paid in ore, and I have the receipt from the Exchange, every cart. Then there is the second weighing, every season since, under the same seal. No receipt. My father marked those carts ‘for the hill’ and would not say which hill. Paper was dear, so the carters’ tallies are cut in the wall of the old camp in Hollowdeep, down the first stair. The hill does not like being read. And ask Bess Kettleby where those carters went when they had drunk their pay. She forgets nothing that owes her.”',
    grant: [],
    steps: [
      { t: 'In Hollowdeep, under the Northern Ridge, break what guards the old camp: an earth elemental counts 1, the Hollow Mother 3 (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Reach the camp wall', need: 3, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'hollow_mother' ? 3 : e.mon === 'earth_elemental' ? 1 : 0) : 0, at: () => delve(['earth_elemental', 'hollow_mother'], 1699.5, 260.5) },
      { t: 'Ask Bess Kettleby at the Mynoc inn about the carters', short: 'Speak to Bess Kettleby', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Bess Kettleby') ? 1 : 0, at: () => gqNpc({ npc: 'innkeeper', town: 'mynoc', giver: 'Bess Kettleby' }) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“East. The tallies say east and Bess says east, by Vespar, with a factor’s man riding the tailboard. Ore does not go east. There is nothing east but Greyspine and what sits in it. We dug that out of the hill and sent it there, and never asked, because the seal was good. Quill at the Vespar bank knows every factor’s house and what it swears by.”',
    next: 'Next chapter: Quill, at the Vespar bank.' },
  WL4: { id: 'WL4', guild: 'vsbank', npc: 'banker', town: 'vespar', giver: 'Quill', after: 'WL3', skill: 'tactics', min: 0, fit: 95, plain: true, n: 'The Winter Ledger: By the Maw',
    say: '“A house that carries for a forged seal keeps two sets of books, and the old families kept their second books where they kept their gold: in the counting rooms, in the cliff. The house is gone into the Maw with the rest. The books may not be. Thin the serpents on the way down and read what you can; I want the account, not the gold. And take these five antidotes: their bite is slow poison, and a draught the moment you are bitten is worth more down there than any bandage. Then ask Old Cray at the fish hall what the bargemen say. A factor lies in ink. A bargeman only lies about fish.”',
    grant: [{ id: 'antidote', qty: 5 }],   // easier for now (owner, 2026-12-27): with these and two serpents instead of three, one person in iron chain comes back (docs/design/QUEST_DIFFICULTY.md)
    steps: [
      { t: 'In the Gilt Maw, in the cliffs north-east of Vespar, reach the counting rooms’ books: a giant serpent counts 1, the Gilded Wyrm is enough by itself (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Reach the second books', need: 2, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'gilded_wyrm' ? 2 : e.mon === 'giant_serpent' ? 1 : 0) : 0, at: () => delve(['giant_serpent', 'gilded_wyrm'], 1923.5, 606.5) },
      { t: 'Ask Old Cray at the Vespar fish hall what the bargemen say', short: 'Speak to Old Cray', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Old Cray') ? 1 : 0, at: () => gqNpc({ npc: 'fishmonger', town: 'vespar', giver: 'Old Cray' }) }],
    reward: { gold: 45, items: [{ id: 'bandage', qty: 5, n: '5 bandages' }] }, done: '“Every season: ore sold here for coin, coin by barge to the east landing, a cart into Greyspine. And the entry, in a Vespar hand, is one word. Tithe. No house of ours writes that word unless it is the plain truth and they are afraid to write another. The surety on the account is a Brackenwold name. Hewett. Go and ask the island who the Hewetts were.”',
    next: 'Next chapter: Old Rowan, the healer at Brackenwold.' },
  WL5: { id: 'WL5', guild: 'brheal', npc: 'healer', town: 'skara', giver: 'Old Rowan', after: 'WL4', skill: 'tactics', min: 0, fit: 100, band: true, plain: true, n: 'The Winter Ledger: The Name She Wrote',
    say: '“I buried the Hewetts. Mother and daughter, in the Long Winter, with the strait frozen and the king’s sledges not yet come. They came, mind. Four days after. Eustace was clerking in the city and walked in at the thaw with a sack of grain on his back and nobody left to eat it. We kept the old custom: the daughter was buried with the name of the one who wronged her, and such names go to the keeper in Mirefen. I never asked whose she wrote. Go down into Sorrowstone and find out. Rob nothing. And Maeve has a letter he left at the inn, for whoever came asking.”',
    grant: [],
    steps: [
      { t: 'In Sorrowstone, in Mirefen, lay its mourners to rest until the keeper’s book lies open: a pale wraith counts 1, a grave knight or the Lich of Sorrowstone 2 (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Read the keeper’s book', need: 2, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'sorrow_lich' || e.mon === 'grave_knight' ? 2 : e.mon === 'pale_wraith' ? 1 : 0) : 0, at: () => delve(['pale_wraith', 'grave_knight', 'sorrow_lich'], 842.5, 1428.5) },
      { t: 'Ask Maeve at the Brackenwold inn for the letter Eustace Hewett left', short: 'Speak to Maeve', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Maeve') ? 1 : 0, at: () => gqNpc({ npc: 'innkeeper', town: 'skara', giver: 'Maeve' }) }],
    reward: { gold: 50, items: [{ id: 'bandage', qty: 10, n: '10 bandages' }] }, done: '“She wrote his. Eustace. For leaving. And here is his own hand: that winter, not knowing they were dead, he walked to Greyspine and asked the Red Altar to lift the snow. It said yes. It named a tithe. He would not pay in blood, so he forged the second weighing and paid in the towns’ coin, every season since, for a thaw the astronomer says had already begun. Now he is dead, the coin has stopped, and the Tithe is taking its due off the eastern road the way it always has. The cut leaf is folded in the letter. It is yours now, and so is what becomes of it.”',
    next: 'Three people will take the leaf, and you can give it to only one. Aldous Penwright at the West Bank would put it before the crown. Tollin at Mynoc would read it to the charter towns. Sister Ilse at Mercy House would burn it.' },
  WL6K: { id: 'WL6K', guild: 'abbank', npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright', after: 'WL5', not: ['WL6T', 'WL6C'], skill: 'tactics', min: 0, fit: 100, band: true, plain: true, n: 'The Winter Ledger: The Crown’s Leaf',
    say: '“So that is what was cut out of my book. A leaf of the Winter Ledger belongs in the ledger, and the ledger is the crown’s. Take it up to Chamberlain Aldric Vane in the Great Hall. The king will strike the second weighing, and he will do it quietly; the towns need never learn their coin went to Greyspine, and the song about the Long Winter can stay as it is. Then the crown will want the Tithe’s collectors answered. If you choose this, you choose it for good: the towns will not hear it from you, and the leaf will not burn.”',
    grant: [],
    steps: [
      { t: 'Bring the leaf to Chamberlain Aldric Vane in the Great Hall (the court sits from nine bells until six)', short: 'Speak to the Chamberlain', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Chamberlain Aldric Vane') ? 1 : 0, at: () => gqNpc({ npc: 'chamberlain', town: 'abeerdoom', giver: 'Chamberlain Aldric Vane' }) },
      { t: 'In Wyrmhold, in Greyspine, answer the Tithe’s collectors in the king’s name: an acolyte or flayer counts 1, a priest 2, the high priest 4, the Archdaemon 5 (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Answer the Tithe’s collectors', need: 5, any: true, pet: true, ev: e => e.type === 'kill' ? (e.mon === 'archdaemon' ? 5 : e.mon === 'tithe_high_priest' ? 4 : e.mon === 'tithe_priest' ? 2 : e.mon.startsWith('tithe_') ? 1 : 0) : 0, at: () => delve(TITHE, 1985.5, 1206.5) }],
    reward: { gold: 60, items: [{ id: 'bandage', qty: 10, n: '10 bandages' }] }, done: '“The leaf is back in the book, under the royal seal this time, the right way round. The second weighing is struck from the rolls and no reason given. The towns will find the next levy lighter and thank the weather. The Chamberlain asked your name and wrote it down himself. He said only what the king says: a crown is a promise kept every day. This one was a long time late, and it was kept.”',
    next: 'The crown remembers. Nobody else will ever know what for.' },
  WL6T: { id: 'WL6T', guild: 'mystores', npc: 'miner', town: 'mynoc', giver: 'Tollin', after: 'WL5', not: ['WL6K', 'WL6C'], skill: 'tactics', min: 0, fit: 80, plain: true, n: 'The Winter Ledger: Read at the Charter Hall',
    say: '“Give it here. No. Read it to me. … All these years of our ore, to that place, under the king’s seal, and the king not knowing. I will read this out at the Charter Hall with the shift standing. But the other towns must hear it the same day, or it is only Mynoc grumbling again. Carry word to Quill at Vespar and Maeve at Brackenwold. Then go east. There are people in those cages because our coin stopped coming, and that is on us too. If you choose this, you choose it for good: it cannot be made quiet again, and the song about the Long Winter will not sound the same.”',
    grant: [],
    steps: [
      { t: 'Carry word to Quill at the Vespar bank', short: 'Speak to Quill', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Quill') ? 1 : 0, at: () => gqNpc({ npc: 'banker', town: 'vespar', giver: 'Quill' }) },
      { t: 'Carry word to Maeve at the Brackenwold inn', short: 'Speak to Maeve', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Maeve') ? 1 : 0, at: () => gqNpc({ npc: 'innkeeper', town: 'skara', giver: 'Maeve' }) },
      { t: 'In Wyrmhold, in Greyspine, break 2 of the Crimson Tithe to reach the cages (the last blow must be yours, your pet’s or that of a party member beside you)', short: 'Break 2 of the Tithe', need: 2, any: true, pet: true, ev: e => e.type === 'kill' && (e.mon.startsWith('tithe_') || e.mon === 'archdaemon') ? 1 : 0, at: () => delve(TITHE, 1985.5, 1206.5) },
      { t: 'Bind 3 wounds with bandages, the captives’ or your own', short: 'Bind 3 wounds', need: 3, ev: e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0, at: () => ({ x: 1985.5, y: 1206.5 }) }],
    reward: { gold: 45, items: [{ id: 'arrow', qty: 20, n: '20 arrows' }] }, done: '“Read out in four towns on one day. Vespar wants its tolls back, Brackenwold its timber, and nobody sang about the Long Winter in Bess’s tonight. The crown has struck the second weighing; it could hardly do less. I am told the king read the leaf twice and asked who brought it, and was not angry. The shift passed a hat for you. It is not much. It is ours, and for once we know where it is going.”',
    next: 'The charter towns know what they paid, and who told them.' },
  WL6C: { id: 'WL6C', guild: 'abmercy', npc: 'healer', town: 'abeerdoom', giver: 'Sister Ilse', after: 'WL5', not: ['WL6K', 'WL6T'], skill: 'healing', min: 0, plain: true, n: 'The Winter Ledger: A Candle for a Clerk',
    say: '“He named himself. That is a confession, and a confession is made to be forgiven, not filed. Put this before the crown and it is a line in a ledger again. Read it in the towns and they will hate a dead man, and doubt a winter’s kindness that was real: the sledges did come. I would burn the leaf at a mourning candle and let the keeper have his name with the rest. The forgery dies with the forger; nobody will collect a second weighing now. But the cages are still full. Go to Wyrmhold and spill nothing more on that floor: pass unseen, and bind whoever you find. If you choose this, you choose it for good, and nobody living will ever thank you.”',
    grant: [],
    steps: [
      { t: 'In Wyrmhold, in Greyspine, pass unseen: hide successfully 3 times (the Hiding skill; Nell Cutter by the royal docks teaches it)', short: 'Hide 3 times', need: 3, ev: e => e.type === 'hide' ? 1 : 0, at: () => ({ x: 1985.5, y: 1206.5 }) },
      { t: 'Bind 4 wounds with bandages, the captives’ or your own', short: 'Bind 4 wounds', need: 4, ev: e => e.type === 'bandage' && e.kind === 'heal' ? 1 : 0, at: () => ({ x: 1985.5, y: 1206.5 }) }],
    reward: { gold: 20, items: [{ id: 'bandage', qty: 15, n: '15 bandages' }] }, done: '“The leaf is ash, and I lit the candle from it. Penwright’s book is a page short, as it has been since the thaw, and he will go on not asking. The towns will keep their song. Eustace Hewett has a candle in the Hall of Lanterns with his mother’s and his sister’s on either side, and that is all the judgment he gets. I have nothing to pay you with but linen. Take it. You will use it on someone.”',
    next: 'Nobody living knows. The dead do.' },
  /* Hearthwake (the winter launch event, shared/hearthwake.js, docs/design/HEARTHWAKE.md): Maud Ashgrove's three errands, in order,
     offered only while the feast runs (season); once taken they can be finished after it. Deliveries leave the pack (a sink), the
     greetings count 'talk', the restless dead count 'kill' by your own weapon (server/src/world/quests.ts too). */
  HW1: { id: 'HW1', guild: 'abkingsrest', npc: 'innkeeper', town: 'abeerdoom', giver: 'Maud Ashgrove', skill: 'lumberjacking', min: 0, plain: true, season: 'hearthwake', n: 'Logs for the Long Night',
    say: '“Hearthwake is on us, love. On the longest night every hearth in Anniabreen burns till dawn, so the restless dead find no cold house to creep into, and the King’s Rest keeps the biggest fire in the city. The woodpile never lasts. Bring me four pine logs: chop them in the woods outside the gates (here is a hatchet, if you have none), or buy them, I won’t ask.”',
    grant: [{ id: 'hatchet', qty: 1, ifNone: true }],
    steps: [
      { t: 'Bring Maud 4 pine logs (fell them outside the city walls with a hatchet)', short: 'Bring 4 pine logs', deliver: { id: 'pine', n: 4 }, at: () => (lacking('pine', 4) && grounds('lumberjacking', 'Trees')) || gqNpc(GQD.HW1) }],
    reward: { gold: 15 }, done: '“That’ll see us to midnight at least. Bless you. Sit by it a while, you’ve earned the warmth.”',
    next: 'Maud has a greeting to send round the city (The Hearthwake Greeting).' },
  HW2: { id: 'HW2', guild: 'abkingsrest', npc: 'innkeeper', town: 'abeerdoom', giver: 'Maud Ashgrove', skill: 'lumberjacking', min: 0, plain: true, season: 'hearthwake', after: 'HW1', n: 'The Hearthwake Greeting',
    say: '“Old custom: on Hearthwake you carry the greeting to your neighbours, “warm hearth till dawn”, and they owe you a smile for it. My legs won’t do the rounds this year. Take it for me to Brother Cael at the House of the White Hand, Hal Brightwater at his provisions on the Exchange, and Aldous Penwright at the West Bank. Speak to each of them.”',
    grant: [],
    steps: [
      { t: 'Carry the greeting to Brother Cael at the House of the White Hand', short: 'Greet Brother Cael', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Brother Cael') ? 1 : 0, at: () => gqNpc(GQD.BD1) },
      { t: 'Carry the greeting to Hal Brightwater at Brightwater Provisions', short: 'Greet Hal Brightwater', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Hal Brightwater') ? 1 : 0, at: () => gqNpc(GQD.FP1) },
      { t: 'Carry the greeting to Aldous Penwright at the West Bank', short: 'Greet Aldous Penwright', need: 1, ev: e => e.type === 'talk' && e.npc.startsWith('Aldous Penwright') ? 1 : 0, at: () => gqNpc(GQD.BK1) }],
    reward: { gold: 10, items: [{ id: 'cookedmeat', qty: 2, n: 'two slices of roast for the road' }] }, done: '“They all sent it back, did they? Good. Here, roast from the spit, for the road.”',
    next: 'Maud has one more errand, for the longest night itself (Rest for the Restless).' },
  HW3: { id: 'HW3', guild: 'abkingsrest', npc: 'innkeeper', town: 'abeerdoom', giver: 'Maud Ashgrove', skill: 'lumberjacking', min: 0, plain: true, season: 'hearthwake', after: 'HW2', n: 'Rest for the Restless',
    say: '“Here is the part the children aren’t told. The dead in the cemetery past the north road feel the cold more than we do, and on the long nights they walk. Every Hearthwake someone goes out and lays a few of them back to rest, so the city can keep its feast. Put two of the restless dead down with your own weapon. Go by daylight if you can, and come back to the fire.”',
    grant: [],
    steps: [
      { t: 'Lay 2 of the restless dead to rest with your own weapon (skeletons, zombies, ghouls: the cemetery north of the city)', short: 'Lay 2 restless dead to rest', need: 2, ev: e => e.type === 'kill' && SF_HEARTHWAKE.UNDEAD.includes(e.mon) ? 1 : 0, at: () => TUT_SPOT.grave() }],
    reward: { gold: 25, items: [{ id: 'hearthstar', qty: 1, n: 'a Hearthwake star' }] }, done: '“Then the city sleeps warm tonight, thanks to you. Take this: a Hearthwake star, carved and gilded. Hang it in your window, and whoever is lost will find the way home.”',
    next: 'Warm hearth till dawn. Hearthwake comes again next winter.' } };
/* Stage 2 helpers: the melee weapon families Hale drills, the war-mode key, day and night, the dagger chance, and where the work is */
const TUT_MELEE = ['swordsmanship', 'macefighting', 'fencing'];
const tutMelee = w => !!w && TUT_MELEE.includes(w.skill) && !w.ammo && w.fam !== 'Unarmed';
const tutWarKey = () => 'Tab on a keyboard, the Peace button on a phone';
const tutDay = () => { const h = typeof hourOfDay === 'function' ? hourOfDay() : 12; return h >= 6 && h < 20; };
const tutDaggerPct = () => Math.round(SF.craftPlan(P, P.pack, SF.RECIPE.dagger, 'iron').chance * 100);
const TUT_SPOT = {
  market: () => ({ x: 406.5, y: 1052 }),   // Exchange Square, a few steps west of where a new character arrives: open ground, with the shrine out of the way
  lane: () => ({ x: 415.5, y: 1033 }),   // where the lane to the castle leaves the square
  yard: () => { const a = (typeof AB_PLAN !== 'undefined' && AB_PLAN.anchors.barracks_door) || [351.5, 959.4]; return { x: a[0] - 7, y: a[1] + 3.6 }; },   // the grass yard south of the barracks, west of the path
  grave: () => { const g = (typeof AB_PLAN !== 'undefined' && AB_PLAN.grave) || [292, 808, 356, 872], c = (typeof AB_CEM !== 'undefined' && AB_CEM.gate) || [839, 840]; return { x: g[2] - 8.5, y: c[0] + 1 }; },   // just inside the gate in the east fence
  letter: () => ({ x: 336.5, y: 901.5 }),   // open grass outside the North Gate, between the castle's back wall and the cemetery's south fence, off guarded ground
  anvil: () => { const a = (typeof AB !== 'undefined' && AB.anchors && AB.anchors.mine_forge) || { x: 566.5, y: 855.6 }, f = STATIONS.find(t => t.k === 'anvil' && t.town === 'abeerdoom' && Math.hypot(t.x + .5 - a.x, t.y + .5 - a.y) < 6); return f ? { x: f.x, y: f.y + 1 } : { x: a.x, y: a.y }; } };
/* the practice creatures: two yard rats while the rat step is open and you are near; one weakened skeleton at the cemetery gate while the
   follow-up is open. quest-flagged (never saved, always simulated near you, allowed on guarded ground like the wreck crab); gone when the step is done */
const TUT_PRACTICE = {
  market: { q: 'RM1', step: 0, type: 'rat', n: 3, name: 'market rat', hp: 14, soft: [2, 4], near: 30, every: 6, bold: true, ease: true },   // bold: they come at you, and their bites never bring you under TUT_BOLD.floor
  lane: { q: 'RM2', step: 0, type: 'rat', n: 1, name: 'big grey rat', hp: 28, soft: [3, 5], near: 34, every: 6, bold: true, ease: true },
  yard: { q: 'BW1', step: 1, type: 'rat', n: 2, name: 'barracks rat', hp: 14, soft: [2, 4], near: 30, every: 6, ease: true },
  grave: { q: 'CG1', step: 0, type: 'skeleton', n: 1, name: 'restless skeleton', hp: 30, soft: [4, 8], near: 26, every: 20, loot: [{ id: 'gold', qty: 15 }] },   // paid where the work is: the longest walk of the first errands gave nothing until you were back (2026-12-30)
  /* a practice foe with something on it (loot; the skeleton above too): it is there only for the character whose step that very blow moved, so it is paid out once.
     Not bold: nothing holds his blows back at the end, and he can kill. talk: what he says when you come near, and when he is losing */
  letter: { q: 'LT1', step: 0, type: 'footpad', n: 1, name: 'letter thief', hp: 36, soft: [3, 6], near: 34, every: 20, ease: true,
    loot: [{ id: 'royal_letter', qty: 1 }, { id: 'gold', qty: 18 }, { id: 'bandage', qty: 4 }, { id: 'leather_leggings', qty: 1, pct: 60 }],
    talk: ['You are not the watch. Walk on, friend.', 'It is only paper! Nell at the docks pays for paper!'] } };
const TUT_BOLD = { near: 6.5, wait: 10, floor: 12 };   // a bold practice creature goes for its character this near, or this many seconds after it rose; it stops wounding at floor hit points (the server: world.ts drillStep)
const marketRat = (name = 'market rat') => { let b = null, bd = 25; for (const e of ents) if (e.kind === 'mon' && e.name === name && !e.gone && !e.dead && e.hp > 0) { const d = dist(e, P); if (d < bd) { bd = d; b = e; } } return b; };
/* the first errand of a new character (offline; online src/online.js owOpening asks the server for the same) */
function tutOpening() { if (!P.created || P.created.town !== 'abeerdoom' || !ghActive() || gq('RM1').s !== 'none') return; gqAll().RM1 = { s: 'active', p: [], at: GT }; P.cx.track = 'RM1'; }
/* the body that holds this character's letter, and no other (QA356-08): offline what lies in it is known; online the server marks it for the one whose
   kill it was while the letter is on it (world.ts letterOn). Another hunter's thief, or one emptied but for his bandages, leads nobody anywhere */
const thiefBody = () => { let b = null, bd = 40; for (const e of ents) if (e.kind === 'corpse' && !e.gone && /^letter thief/.test(e.name || '') && (e.online ? e.letter : e.cont && e.cont.items.some(i => i.id === 'royal_letter')) && dist(e, P) < bd) { bd = dist(e, P); b = e; } return b; };
const LETTER_BANK = { npc: 'banker', town: 'abeerdoom', giver: 'Aldous Penwright' }, letterBanked = () => !!P.bank && SF.count(P.bank, 'royal_letter') > 0;
/* what a practice foe says, once each (both games: tutTick, and online owAutoPay's second) */
const DRILL_TALK = new WeakMap(), QUEST_HOLD = 'That is no use to you: leave it.';
function drillTalk() {
  for (const k in TUT_PRACTICE) { const c = TUT_PRACTICE[k]; if (!c.talk || gq(c.q).s !== 'active' || gqStep(c.q) !== c.step) continue; const m = marketRat(c.name); if (!m || dist(m, P) > 11) continue;
    const said = DRILL_TALK.get(m) || 0, now = m.hp < (m.max || m.hp) * .5 ? 2 : 1; if (now > said) { DRILL_TALK.set(m, now); say(m, c.talk[now - 1], 5); } }
}
/* a quest's own thing (SF.ITEMS[id].quest) is picked up only by someone on that errand who has none: it cannot be dropped or sold, so in any other pack it would stay for good */
const questHold = it => { const k = SF.ITEMS[it.id] && SF.ITEMS[it.id].quest; return !!k && (gq(k).s !== 'active' || SF.questHas(P, it.id) > 0); };
const OPENING_LINES = { rats: touch => `Rats at the market stalls! ${newFight(touch)}`, cap: 'Open your Bag and put on the leather cap you were given.', big: 'One more, a big one, ran up the lane. Follow the golden arrow!' };
function tutTick() {
  autoOwed(); drillTalk(); leadOnWay();
  if (gqReady('RM1')) { gqClaim('RM1'); if (gq('RM1').s === 'done') { if (!gqOwed('RM1')) log(OPENING_LINES.cap, '#ffe08a'); if (ghActive() && gq('RM2').s === 'none' && !((P.cx.abAud || {}).n > 0)) { gqAll().RM2 = { s: 'active', p: [], at: GT }; P.cx.track = 'RM2'; logKeep(OPENING_LINES.big, '#ffe08a', 30); } refreshHud(); } }
  if (gqReady('RM2')) { gqClaim('RM2'); refreshHud(); }
  if (gq('RM1').s === 'active' || gq('RM2').s === 'active') for (const m of ents) if (m.kind === 'mon' && (m.quest === 'market' || m.quest === 'lane') && m.target !== P && !m.gone && !m.dead && !P.ghost && (dist(m, P) < TUT_BOLD.near || GT - m.rose > TUT_BOLD.wait)) { m.target = P; m.state = 'chase'; }   // you, never the townsman beside you
  const by = {}; for (const e of ents) if (e.quest && e.kind === 'mon' && !e.gone && !e.dead && TUT_PRACTICE[e.quest]) (by[e.quest] || (by[e.quest] = [])).push(e);   // one pass over the actors for every drill (performance pass)
  for (const k in TUT_PRACTICE) { const c = TUT_PRACTICE[k], q = gq(c.q), on = q.s === 'active' && gqStep(c.q) === c.step && MON[c.type], at = TUT_SPOT[k](), mine = by[k] || [];
    if (!on || Math.hypot(P.x - at.x, P.y - at.y) > c.near * 2.5) { for (const m of mine) if (!m.target || !on) rmEnt(m); continue; }
    const n = Math.max(0, c.n - (q.p[c.step] || 0));   // no more than the errand still asks for: a third rat came at a recruit whose two were done
    if (Math.hypot(P.x - at.x, P.y - at.y) > c.near || mine.length >= n || GT < (TUT_PRACTICE[k].next || 0)) continue;
    c.next = GT + c.every; for (let i = mine.length; i < n; i++) tutSpawn(k, c, at, i); }   // the whole drill at once; a lost one comes back after c.every seconds
}
/* ease: a practice rat is as tough as the hand that must put it down is skilled (SF.practiceHp; the server: world.ts drillStep) */
const drillHp = c => c.ease ? SF.practiceHp(c.hp, sv(wDef().skill)) : c.hp;
function tutSpawn(k, c, at, j) {
  for (let i = j || 0; i < 14; i++) { const a = (i * 2.4) % (Math.PI * 2), r = i ? 1 + (i % 3) : 0, x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r; if (!canStand({ kind: 'mon', quest: k }, x, y) || Math.hypot(P.x - x, P.y - y) < 1.2 || ents.some(e => (e.kind === 'mon' || e.kind === 'npc' || e.kind === 'pet') && !e.gone && !e.dead && Math.hypot(e.x - x, e.y - y) < .8)) continue;   // never on top of you or of another actor
    return addEnt({ kind: 'mon', type: c.type, quest: k, name: c.name, x, y, hp: drillHp(c), max: drillHp(c), soft: c.soft, rose: GT, state: 'idle', home: { x, y }, sect: 0, ward: 0, purse: 0 }); }
  return null;
}
/* a save from v0.356 may hold a second sealed letter, put in the bank and asked for again: the spare goes, the one in use and any opened one stay */
function questTidy() {
  const g = gqAll(), rows = [P.pack, P.bank].flatMap(c => ((c && c.items) || []).map(it => ({ id: it.id, it, c, bank: c === P.bank })));
  for (const r of SF.questSpare(rows, q => (g[q] || {}).s === 'active')) { r.c.items.splice(r.c.items.indexOf(r.it), 1); r.c.ver++; }
}
function gqAll() { const q = Q(); return q.guild || (q.guild = {}); }
function gq(id) { const g = gqAll(); return g[id] || { s: 'none' }; }
const markedFace = () => { const [x, y] = QUAY_ROCKS[1]; return { x, y }; };
/* the giver of a quest: a quest that names a town (Abeerdoom's Greta) finds its NPC there, so Mynoc's miner is never mistaken for her */
const gqGiver = (d, n) => n.role === d.npc && (!d.town || n.town === d.town) && (!d.giver || (n.name || '').startsWith(d.giver));   // two smiths work in Abeerdoom: the quest names its own
const gqNpc = d => ents.find(e => e.kind === 'npc' && gqGiver(d, e)) || owGiver(d);   // owGiver: online, their post while they are out of view (src/online.js)
const stepShort = s => typeof s.short === 'function' ? s.short() : s.short;
const stepText = s => typeof s.t === 'function' ? s.t() : s.t;
const abMineFace = () => { const a = (typeof AB !== 'undefined' && AB.anchors && AB.anchors.mine_mouth) || { x: 591.5, y: 846.6 }; return { x: a.x, y: a.y - 1.5 }; };
const abMineForge = () => { const a = (typeof AB !== 'undefined' && AB.anchors && AB.anchors.mine_forge) || { x: 566.5, y: 855.6 }, f = STATIONS.find(t => t.k === 'forge' && t.town === 'abeerdoom' && Math.hypot(t.x + .5 - a.x, t.y + .5 - a.y) < 6); return f ? { x: f.x, y: f.y + 1 } : { x: a.x, y: a.y }; };   // the forge itself, so the guide arrow leads to a spot where crafting works
const abHearth = () => { const f = STATIONS.find(t => t.k === 'fire' && t.town === 'abeerdoom'); return f ? { x: f.x + .5, y: f.y + 1.6 } : null; };   // the Castle Kitchens hearth (src/abeerdoom.js), the capital's public cooking fire
const abSmeltPct = () => Math.round(SF.craftPlan(P, P.pack, SF.RECIPE.ironbar, 'iron').chance * 100);
/* step completion. Counter steps observe committed actions after acceptance. */
function stepDone(d, q, i) {
  const s = d.steps[i];
  if (s.need) return (q.p[i] || 0) >= s.need;
  if (s.have) return s.have() || d.steps.slice(i + 1).some((s2, j) => s2.need && (q.p[i + 1 + j] || 0) > 0);
  if (s.show) return s.show();
  if (s.deliver) return dlvCount(s.deliver) >= s.deliver.n;
  return false;
}
const dlvOk = (v, it) => it.id === v.id && !it.blessed && (!v.mat || SF.matOf(it) === v.mat) && !(v.fresh && it.starter) && !(v.own && (gq(v.own).own || []).length && !gq(v.own).own.includes(it.sid || it.uid));   // online the server keeps its own item ids (sid): comparing the page's uid never matched, and An Edge for Hammer & Mail could not be handed in   // own: only the piece this quest saw you make (an older save with none recorded keeps the fresh rule)   // fresh: never the starter kit's own copy
const dlvCount = v => P.pack.items.reduce((a, it) => a + (dlvOk(v, it) ? it.qty : 0), 0);
function dlvTake(v) { if (dlvCount(v) < v.n) return false; let n = v.all ? dlvCount(v) : v.n; const c = P.pack; for (let i = c.items.length - 1; i >= 0 && n > 0; i--) { const it = c.items[i]; if (!dlvOk(v, it)) continue; const t = Math.min(n, it.qty); it.qty -= t; n -= t; if (it.qty <= 0) c.items.splice(i, 1); } c.ver++; return true; }
function gqStep(id) { const d = GQD[id], q = gq(id); if (q.s !== 'active') return -1; for (let i = 0; i < d.steps.length; i++) if (!stepDone(d, q, i)) return i; return d.steps.length; }
/* taken, and the work is elsewhere: the giver's window goes, so the arrow and the world are seen (on a phone it covers everything) */
const gqAway = id => { const s = GQD[id] && GQD[id].steps[gqStep(id)], a = s && s.at(), n = P.talkTo; return !!a && a !== n && Math.hypot(a.x - P.x, a.y - P.y) > 5; };
const gqReady = id => gq(id).s === 'active' && gqStep(id) >= GQD[id].steps.length;
function questEvent(e) {
  deedNote(e);   // src/deeds-ui.js; kills are told by killMon
  P.cx.eid = (P.cx.eid || 0) + 1; e.eid = P.cx.eid;
  if (e.type === 'kill' && !e.practice && typeof bdTfKill === 'function') bdTfKill(e.mon);   // SBX-4: the townsfolk's hunts taken up at a board
  for (const id in GQD) { const q = gq(id); if (q.s !== 'active') continue; const d = GQD[id]; let moved = false;
    d.steps.forEach((s, i) => { if (!s.ev || e.by === 'spell' && !s.any || e.by === 'pet' && !s.pet) return; const add = s.ev(e); if (!add) return; if (s.own && e.uid) (q.own = q.own || []).push(e.uid); const before = q.p[i] || 0; q.p[i] = Math.min(s.need, before + add); if (q.p[i] !== before) { moved = true; if (q.p[i] >= s.need && before < s.need) log(`${d.n}: ${stepShort(s)} — done.`, '#ffe08a'); } });
    if (moved && !d.auto && gqReady(id)) log(`${d.n}: return to ${GUILDS.find(g => g.k === d.guild).who.split(',')[0]}.`, '#ffe08a'); }
}
/* a guild quest's buttons act only beside its giver (the same rule as Brann's and the shop counters) */
/* B03-012: one rule for every counter and quest button: the person must still be there, awake and on their feet, and within 4 m */
const npcAvail = n => !!n && !n.gone && !n.ghost && !n.downed && !n.npcDead && !(n.life && n.life.doing === 'sleep' && n.life.goal && n.life.goal.act === 'sleep');
function gqAt(id) { const d = GQD[id], n = P.talkTo; if (d && npcAvail(n) && !P.ghost && gqGiver(d, n) && dist(n, P) <= 4) return true; log('You are too far away.', '#ffb070'); closePanel(); return false; }
function gqAccept(id) {
  const d = GQD[id]; if (gq(id).s !== 'none') return; if (gqSeasonOff(id)) return log(`${SF_HEARTHWAKE.NAME} is over. ${d.giver || 'The giver'} has that work again from ${SF_HEARTHWAKE.opensText()}.`, '#ffb070'); if (sv(d.skill) < d.min) return log(`Needs ${SF.SKILL[d.skill].n} ${d.min}.`, '#ffb070');
  if (d.after && gq(d.after).s !== 'done') return log(`Finish ${GQD[d.after].n} first.`, '#ffb070');
  if (gqShut(id)) return log(gqShutText(id), '#ffb070');
  if (gqOnlineOnly(id)) return log(GQ_ONLINE_ONLY, '#ffb070');
  if (!gqGrant(gqGrantList(d))) return log('Your pack is too full to take the practice materials. Make room first.', '#ffb070');
  gqAll()[id] = { s: 'active', p: [], at: GT }; P.cx.track = id; snd('quest.accept');
  log(`Quest accepted: ${d.n}.`, '#ffe08a'); if (id === 'BW1') log(`Hale points out of the door: “The yard, south of the barracks. ${tutMelee(wDef()) ? 'Weapon in hand, war mode, and go.' : 'Take the sword from your pack in hand first.'}”`, '#b6a68a'); if (id === 'CG1') log(tutDay() ? 'The cemetery gate is north of the castle, past the north road. Daylight: a good time to go.' : 'It is night. More of the dead walk in the cemetery now; Hale would wait for day.', '#b6a68a'); if (id === 'ED1') log('Tobias’s anvil stands beside the mine forge. Open crafting there: Weapons, then Dagger, in iron.', '#b6a68a'); if (id === 'FI1') log('Take your own pickaxe to the mountain face by the King’s Mine mouth. Hal Brightwater sells one if you have none.', '#b6a68a'); if (id === 'M1' || id === 'S1') log('You may use the guild pick at the marked Quay faces' + (id === 'S1' ? ', and Mara\'s tongs at her anvil.' : '.'), '#b6a68a');
  if (typeof BDS !== 'undefined' && BDS.esc) questEvent({ type: 'escort', op: 'take' });   // the traveller taken on before the work was asked for counts (server quests: World.questCounter)
  if (id === 'RD1' && P.mount) questEvent({ type: 'ride', op: 'up' });   // and so does the horse you came on: a rider at Bree's was told to ride a horse
  save(); if (PANEL && P.talkTo && gqAway(id)) closePanel(); else renderPanel(true);
}
/* the reward and the last words of the way it ended (GQD[id].ends: sell, keep); without one, the giver's own */
const gqEnd = id => (GQD[id].ends || {})[gq(id).end] || null, gqPrize = (d, end) => { const E = end ? d.ends[end] : null, r = (E || d).reward; return E && !E.npc ? r : Object.assign({}, r, { gold: SF.questGold(P, r.gold || 0, gqAll(), d.id, k => !!(GQD[k] && GQD[k].auto)), items: SF.questGoods(P, r.items) }); };   // with the reagents every quest pays a mage (SF.QUEST_REAG); a letter kept is paid by nobody
/* the one who takes it instead of the giver: here, and is there something to hand over */
const gqEndHere = (id, n) => { const E = GQD[id].ends && GQD[id].ends.sell; return !!E && !!n && gqGiver(E, n); };
const gqPaidText = R => (R.gold ? ` +${R.gold} gold` : '') + (R.items || []).map((i, k) => (k || R.gold ? ' and ' : ' You have ') + (i.n || SF.ITEMS[i.id].n)).join('');
function gqClaim(id, end) {
  const d = GQD[id], q = gq(id); if (q.s !== 'active' || !gqReady(id) || (end && !(d.ends && d.ends[end]))) return; const R = gqPrize(d, end);
  for (const s of d.steps) if (s.deliver && !dlvTake(s.deliver)) return log('You no longer have what was asked for.', '#ffb070');
  q.s = 'done'; if (end) q.end = end; q.doneAt = GT; q.pending = R.gold; if ((R.items || []).length) q.pendingItems = R.items.map(i => Object.assign({}, i));     // mark complete before paying: one reward only
  for (const p of d.reward.pins || []) addPin(p);
  if (d.reward.ledger) P.cx.ledger = true;
  const led = P.cx.track === id; if (led) P.cx.track = null;
  log(end ? `Quest complete: ${d.n}.${gqPaidText(R)}.` : `Quest complete: ${d.n}. +${R.gold} gold${R.items.map(i => ' and ' + (i.n || (/s$/.test(SF.ITEMS[i.id].n) ? 'new ' : /^[aeiou]/i.test(SF.ITEMS[i.id].n) ? 'an ' : 'a ') + SF.ITEMS[i.id].n.toLowerCase())).join('')}.`, '#7ee08a'); snd('quest.complete'); payPending(id, true); LEAD.last = id; if (led || !P.cx.track) gqLead(id); save(); renderPanel(true);
}
/* what a quest hands over on Accept: Hale's practice sword for a recruit with no melee weapon, Tobias's bars, straps and (when you have none) tongs.
   All of it goes in or none of it does, so a full pack never half-starts a quest. */
function gqGrantList(d) { const L = (d.grant || []).filter(g => !(g.ifNone && (findTool(g.id) || SF.count(P.pack, g.id)))); if (d.id === 'BW1' && !tutMelee(wDef()) && !P.pack.items.some(it => SF.ITEMS[it.id].wpn && tutMelee(SF.weaponOf(it)))) L.push({ id: 'sword', qty: 1, starter: true }); return L; }
function gqGrant(L) { const added = [], c0 = P.pack, snap = c0.items.map(it => [it, it.qty]);   // snapshot: a refused grant puts the pack back exactly (same stacks, same metadata), never by item type
  for (const g of L) { const it = SF.ITEMS[g.id].stack ? SF.newItem(g.id, g.qty || 1) : SF.EQ.isGear(g.id) ? SF.EQ.make(g.id, { origin: 'npc' }) : SF.newItem(g.id, 1); if (g.starter) it.starter = true; if (g.worn) { it.maxc = it.maxc || 100; it.cond = Math.max(1, Math.round(it.maxc * g.worn)); }
    if (!SF.addItem(P.pack, it, cap()).ok) { c0.items.length = 0; for (const [o, q] of snap) { o.qty = q; c0.items.push(o); } c0.ver++; return false; } added.push(g); }
  if (added.length) log('You receive ' + added.map(g => (g.qty || 1) + ' ' + SF.ITEMS[g.id].n.toLowerCase()).join(', ') + '.', '#7ee08a');
  return true; }
const gqOwed = id => { const q = gq(id); return !!(q.pending || (q.pendingItems && q.pendingItems.length)); };
/* each part of the reward leaves the owed list only once it is in the pack, so a full pack never loses it and a second claim pays nothing */
function payPending(id, quiet) { const q = gq(id); if (!gqOwed(id)) return; let full = false;
  while (q.pendingItems && q.pendingItems.length) { const w = q.pendingItems[0], it = SF.newItem(w.id, w.qty || 1); if (w.starter) it.starter = true; const r = SF.addItem(P.pack, it, cap()); if (!r.ok) { full = true; break; } q.pendingItems.shift(); if (!quiet) snd('loot.coin'); }
  if (!full && q.pending) { const r = SF.EQ.payFound(P, q.pending); q.pending = 0; if (!quiet) snd('loot.coin'); if (r.bank && !quiet) log(SF.EQ.payNote(r), '#ffe08a'); }   // QA 12-17 F3: the purse never blocks a claim and never passes the limit; the overflow goes to the bank
  if (full) log(GQD[id].auto ? 'Your pack is full: the rest of your reward waits. It comes as soon as there is room, or press Claim in the journal.' : 'Your pack is full. Collect the reward from the mentor when you have room.', '#ffb070');
  return !full; }
/* the opening errands have no giver to go back to (new-player QA 2026-12-27, NPE-06): what a full pack kept back is tried again whenever the pack
   changes, and the journal has a Claim button. Paid once either way: each part leaves the owed list only as it goes in */
const AUTO_PAY = {};
/* room can come without the number of things changing: a sword put away for a dagger, a strength potion, a belt pouch (QA356-04). So: what is carried,
   piece by piece, and what may be carried. Online the page's stand-ins for a pack are new with every message, so its version says nothing */
const owedSig = () => { const c = cap(); return c.kg + '/' + c.slots + ':' + P.pack.items.map(i => i.id + '*' + i.qty + '*' + (i.kgMul || 1)).join(); };
/* does all of it go in together? tried on a copy */
const owedFits = list => { const c = { items: P.pack.items.map(i => Object.assign({}, i)), ver: 0 }; return list.every(w => SF.addItem(c, SF.newItem(w.id, w.qty || 1), cap()).ok); };
function autoOwed() {
  for (const id of autoQuests()) {
    const sig = owedSig(); if (gq(id).s !== 'done' || !gqOwed(id) || AUTO_PAY[id] === sig) continue; AUTO_PAY[id] = sig;
    const w = (gq(id).pendingItems || [])[0]; if (w && !owedFits([w])) continue;
    if (payPending(id, true)) { log(`${GQD[id].n}: the rest of your reward is in your pack.`, '#7ee08a'); snd('loot.coin'); save(); if (PANEL) renderPanel(true); }
  }
}
const autoQuests = () => Object.keys(GQD).filter(id => GQD[id].auto);
const PIN_AT = { abmine: () => Object.assign({ n: 'King’s Mine face' }, abMineFace()), abforge: () => Object.assign({ n: 'Mine forge' }, abMineForge()), quarry: () => ({ n: 'Quay quarry', x: 75.5, y: 282.5 }), forge: () => ({ n: 'Public forge', x: QUAY_FORGE().x, y: QUAY_FORGE().y }), anvil: () => ({ n: 'Mara\'s anvil', x: QUAY_ANVIL().x, y: QUAY_ANVIL().y }) };
function addPin(k) { P.cx.pins = P.cx.pins || []; if (!P.cx.pins.some(p => p.k === k)) { const o = PIN_AT[k](); P.cx.pins.push({ k, n: o.n, x: o.x, y: o.y }); } }
/* the tracked objective drives the HUD chip, map marker and the guide arrow */
function guildObjective() { const o = guildGoal(), w = o && o.at ? (o.at.role ? giverWay(o.at) : placeWay(o.at)) : null; return w ? Object.assign(o, { way: w }) : o; }   // a person or a place far off or over the water: the moongate, boat or ferry first (src/leads.js)
function guildGoal() {
  const id = P.cx && P.cx.track; if (!id || !GQD[id]) return null; const d = GQD[id], q = gq(id);
  if (q.s === 'none') { const n = gqNpc(d); return { t: `Speak to ${n ? n.name.split(',')[0] : 'the mentor'}`, at: n, id }; }
  if (q.s !== 'active') return null;
  const i = gqStep(id); if (d.auto && i >= d.steps.length) return null; if (i >= d.steps.length) { const n = gqNpc(d); return { t: d.ends ? stepShort(d.steps[i - 1]) : `Return to ${n ? n.name.split(',')[0] : 'the mentor'}`, at: n, id }; }   // ends: the arrow shows the giver, the line says it is one way of three
  const s = d.steps[i]; return { t: stepShort(s) + (s.need ? ` · ${Math.min(q.p[i] || 0, s.need)}/${s.need}` : ''), at: s.at(), id };
}
const rwItem = i => i.n || 'a fresh ' + SF.ITEMS[i.id].n.toLowerCase();
function gqRewardText(d) { return `${gqPrize(d).gold} gold${gqPrize(d).items.map(i => ' and ' + rwItem(i)).join('')}`; }
/* the skill a quest belongs to, in words: "Mining 0" beside its name read like part of the name */
const gqSkillText = d => d.plain ? '' : SF.SKILL[d.skill].n + (d.min > 0 ? ` ${d.min} or more` : ', no skill needed yet');
/* one line for a purchase: what, how many and the price ("You buy 20 bandages for 60 gold."); got: [item id, how many] pairs */
function logBought(got, price) {
  const what = got.map(([id, n]) => (n > 1 ? n + ' × ' : '') + ((SF.ITEMS[id] || {}).n || id)).join(' and ');
  log(`Bought ${what}${price > 0 ? ` for ${SF.goldText(price)} gold` : ''}.`, '#ffe08a');
}
function gqBlock(id) {
  if (gqSeasonOff(id)) return '';
  const d = GQD[id], q = gq(id); let h = `<div class="sec">${esc(d.n)}${d.plain ? '' : ` <span class="note">· ${gqSkillText(d)}</span>`}</div>`;
  if (gqEndHere(id, P.talkTo)) { const E = d.ends.sell; return h + (q.s === 'done' ? `<p>${E.done}</p>` : `<p>${E.say}</p><div class="row">${btn('gqsell', E.btn, { q: id }, 'ac')}</div>`); }
  if (q.s === 'done' && gqEnd(id)) return h + `<p>${gqEnd(id).home || gqEnd(id).done}</p><p class="note">${esc(d.next)}</p>` + (LEAD.last === id ? leadCard() : '');
  if (q.s === 'none' && d.after && gq(d.after).s !== 'done') return h + `<p class="note">After ${esc(GQD[d.after].n)}.</p>`;
  if (q.s === 'none' && gqShut(id)) return h + `<p class="note">${esc(gqShutText(id))}</p>`;
  if (q.s === 'none') { h += `<p>${d.say}</p>`; if (d.town) h += `<p class="note">Steps: ${d.steps.map(s => esc(stepShort(s))).join('; ')}. Reward: ${esc(gqRewardText(d))}.</p>`; if (gqWarnText(id)) h += `<p class="warn">${esc(gqWarnText(id))}</p>`; h += gqOnlineOnly(id) ? `<p class="note">${esc(GQ_ONLINE_ONLY)}</p>` : sv(d.skill) >= d.min ? `<div class="row">${btn('gqacc', 'Accept: ' + d.n, { q: id }, 'ac')}</div>` : `<p class="note">${d.under ? esc(d.under) + ' ' : ''}Come back at ${SF.SKILL[d.skill].n} ${d.min} (you have ${sv(d.skill).toFixed(1)}).</p>`; }
  else if (q.s === 'active') { h += stepList(id); h += gqReady(id) ? `<div class="row">${btn('gqclaim', d.steps.some(s => s.deliver) ? 'Hand over and claim' : 'Show and claim', { q: id }, 'ac')}</div>` : `<p class="note">${esc(npcTip(id))}</p>`; if (gqMoreOk(id)) h += `<div class="row">${btn('gqmore', id === 'LT1' ? 'Say the letter is lost' : 'Ask for more practice iron', { q: id })}</div>`; }
  else { h += `<p>${d.done}</p>`; if (gqOwed(id)) h += `<div class="row">${btn('gqpay', 'Collect ' + (q.pending ? q.pending + ' gold' : 'your reward') + ((q.pendingItems || []).length ? ' and ' + q.pendingItems.map(i => i.n || SF.ITEMS[i.id].n.toLowerCase()).join(', ') : ''), { q: id }, 'ac')}</div>`; h += `<p class="note">${esc(d.next)}</p>`; if (LEAD.last === id) h += leadCard(); }
  return h;
}
function guildPanel() {
  const n = P.talkTo; if (!npcAvail(n) || dist(n, P) > 4) return null; const G = GUILDS.find(g => g.npc === n.role && !g.town); let h = `<p class="note">${esc(G.buys)}</p>`;
  for (const id of leadFirst(G.q)) h += gqBlock(id);
  if (n.role === 'qsmith' && P.cx.ledger) h += ledgerHtml();
  return [n.name, h];
}
/* a giver who also teaches or sells (Greta Delve) keeps her lessons; her quest sits under them */
const gqHere = n => Object.keys(GQD).filter(id => GQD[id].town && (gqGiver(GQD[id], n) || (gqEndHere(id, n) && (gqReady(id) || gq(id).end === 'sell'))) && !gqSeasonOff(id));
/* Hearthwake (shared/hearthwake.js): a seasonal quest not yet taken is offered only while its feast runs (src/hearthwake.js hwOn) */
/* batch 5: parties, guilds, houses and hired vendors live only in the online realm; offline their work is shown, never taken */
const GQ_ONLINE_ONLY = 'This work is given in the online realm only.';
/* a choice (GQD[id].not): work that is shut for good once any of the quests it names has been taken, so two givers can ask for
   opposite things and the character's word, once given, holds (server quests.ts accept) */
function gqShut(id) { const d = GQD[id]; return !!(d && d.not && gq(id).s === 'none' && d.not.some(o => gq(o).s !== 'none')); }
function gqShutText(id) { const o = GQD[id].not.find(k => gq(k).s !== 'none'); return `You gave your word elsewhere (${GQD[o].n}). This road is closed to you.`; }
function gqOnlineOnly(id) { const d = GQD[id]; return !!(d && d.online && !(typeof ONW !== 'undefined' && ONW)); }
function gqSeasonOff(id) { const d = GQD[id]; return !!(d && d.season && gq(id).s === 'none' && !(typeof hwOn === 'function' && hwOn())); }
/* Tobias tops up the practice iron once, when every bar or strap he gave is spent and no dagger came of it */
const gqMoreOk = id => id === 'LT1' ? gqStep(id) === 1 && !SF.questHas(P, 'royal_letter') : id === 'ED1' && gq(id).s === 'active' && gqStep(id) === 0 && !gq(id).more && (SF.count(P.pack, 'ironbar') < 1 || SF.count(P.pack, 'strap') < 1);
const GQ_MORE = { ED1: [{ id: 'ironbar', qty: 2 }, { id: 'strap', qty: 2 }], LT1: [{ id: 'royal_letter', qty: 1 }] };   // the one top-up of practice iron (also the server's, MP-05-10: exported with the quests)
function gqMore(id) { if (!gqMoreOk(id)) return; if (!gqGrant(GQ_MORE[id])) return log('Make room in your pack first.', '#ffb070'); if (id === 'LT1') say(P.talkTo, 'Lost? My man picked it up beside the body. Here. Now, what will you do with it?', 5); else { gq(id).more = 1; say(P.talkTo, 'Two more. Steady hands this time.'); } save(); renderPanel(true); }
/* it cannot be undone, so it is asked once: the second press within six seconds does it (game and online) */
let KEEP_SURE = -9;
function gqKeepSure(id) { if (!GQD[id] || !GQD[id].ends || !gqReady(id) || P.ghost) return false; if (GT - KEEP_SURE < 6 && GT >= KEEP_SURE) { KEEP_SURE = -9; return true; } KEEP_SURE = GT; log(GQD[id].ends.keep.sure, '#ffb070'); return false; }
function npcTip(id) {
  const st = GQD[id].steps[gqStep(id)], dv = st && st.deliver;   // the piece asked for is in your hand, or gone: say which ("Let me see it" left a player with the dagger equipped, or sold, with no way on)
  if (dv && P.equip.weapon && dlvOk(dv, P.equip.weapon)) return '“You have it in your hand. Put it away in your pack, then give it here.”';
  if (id === 'ED1' && dv && !dlvCount(dv) && gq(id).p[0] >= 1) return '“Not in your pack? Then forge me another, in iron.”';
  if (id === 'LT1') return gqStep(id) === 1 && letterBanked() ? '“In your bank, you say? Then fetch it here.”' : gqStep(id) === 0 ? '“North Gate, then the grass west of the road. Go with bandages, and hit first.”' : '“He is down? Then where is the letter?”';
  if (id === 'BW1') return gqStep(id) === 0 ? '“Take the sword in hand first. Open your pack and equip it.”' : '“The yard, south of the barracks. War mode, then strike.”';
  if (id === 'CG1') return tutDay() ? '“North of the castle, past the north road. The gate is in the east fence.”' : '“Night now. The dead are up in numbers; I would wait for daylight.”';
  if (id === 'ED1') { const i = gqStep(id); return i === 0 ? (findTool('tongs') ? '“My anvil, beside the forge. Weapons, then Dagger, in iron.”' : '“No tongs? Hal Brightwater sells them on the square.”') : '“Let me see it.”'; }
  if (id === 'FI1') { const i = gqStep(id), ore = SF.countMat(P.pack, 'ore', 'iron'); return i === 0 ? (findTool('pickaxe') ? '“Right at the mine mouth, on the mountain face. Swing at the rock.”' : '“No pick? Hal Brightwater sells them on the square.”') : i === 1 ? (ore >= 3 ? '“The mine forge is west of here. Open crafting at the forge and smelt iron.”' : '“A bad smelt eats an ore. Back to the same face for another three.”') : '“Show me the bar, and keep it.”'; }
  if (id === 'BK1') return gqStep(id) === 0 ? '“Open the bank here and press Deposit all gold.”' : '“Now take something out: Take or Take all beside your gold, Withdraw beside a single thing.”';
  if (id === 'FP1') return gqStep(id) === 0 ? '“Talk to Hal and open the Buy tab.”' : '“Open the Sell tab; sell back what you bought. Not starter gear.”';
  if (id === 'HW1') return SF.count(P.pack, 'pine') >= 4 ? '“Lovely, hand them over.”' : findTool('hatchet') ? '“Out through any gate to the pines. Four logs, love.”' : '“No hatchet? Hal Brightwater sells them, or buy the logs.”';
  if (id === 'HW2') return ['“Brother Cael, at the House of the White Hand.”', '“Hal Brightwater, on the Exchange.”', '“Aldous Penwright, at the West Bank.”'][Math.max(0, gqStep(id))] || '“Back to me, then.”';
  if (id === 'HW3') return tutDay() ? '“The cemetery past the north road. Daylight is kinder.”' : '“Night now. The dead are up in numbers; mind yourself out there.”';
  if (id === 'BD1') return SF.count(P.pack, 'bandage') ? '“Use a bandage from your pack. You must be hurt to be bound.”' : '“Out of bandages? Hal Brightwater sells them.”';
  if (id === 'MG1') return '“Open your spellbook, tap a spell, then tap a target (yourself for Lesser Mend). You need the reagents and the mana.”';
  if (id === 'TM1') return '“Hares and rats need no skill. Use Taming, stand still beside it.”';
  if (id === 'WM1') return gqStep(id) === 0 ? `“Go to war: ${tutWarKey()}.”` : '“Now back to peace.”';
  if (id === 'LW1') return '“The House of the White Hand: Brother Cael.”';
  if (id === 'LS1') return '“Open the teacher’s Learn list, choose how many points, and pay.”';
  if (id === 'M1') return findTool('pickaxe') ? 'The marked faces are just west of here.' : 'No pick? Use mine at the marked faces just west of here.';
  if (id === 'S1') { const i = gqStep(id); return i === 0 ? '“Harl sells bars for 16 gold, or Dena will show you the quarry.”' : i === 1 ? '“Stand between the forge and my anvil. Mind your bar — a bad strike wastes it.”' : '“Four, and the rest are yours.”'; }
  return '';
}
function stepList(id) {
  const d = GQD[id], q = gq(id), cur = gqStep(id);
  return '<ol class="steps">' + d.steps.map((s, i) => { const ok = stepDone(d, q, i); const prog = s.need ? ` <span class="note">${Math.min(q.p[i] || 0, s.need)}/${s.need}</span>` : s.deliver ? ` <span class="note">${SF.countMat(P.pack, s.deliver.id, s.deliver.mat)} in pack</span>` : ''; return `<li class="${ok ? 'ok' : i === cur ? 'cur' : ''}">${esc(stepText(s))}${prog}</li>`; }).join('') + '</ol>';
}
function ledgerHtml() {
  return `<div class="sec">Supply ledger</div><div class="kv"><span>Iron bar</span><span>Harl, smith · ${SF.PRICES.ironbar} g</span><span>Leather strap</span><span>Pell, bowyer · ${SF.PRICES.strap} g</span><span>Pickaxe</span><span>Gus, provisioner · ${SF.PRICES.pickaxe} g</span><span>Smith tongs</span><span>Gus, provisioner · ${SF.PRICES.tongs} g</span><span>Repair kit</span><span>Gus or Pell · ${SF.PRICES.repairkit} g</span><span>Coloured ore</span><span>Miners only. No shop sells it.</span></div>`;
}
/* the creator's recommendations (P.cx.recs, written once at creation from the chosen skills) are shown by gqRecHtml in src/journal.js */

/* ---------- crafting: category → recipe → detail with the full preview (§4.1, §10 compact mobile) ---------- */
let CUI = null;
const FAMILY = { forge: ['forge', 'anvil'], anvil: ['forge', 'anvil'], bench: ['bench'], still: ['still'], fire: ['fire'], spin: ['spin'], loom: ['loom'], map: ['any'], scribe: ['any'] };   // spin, loom: CRAFT-06 home stations (src/textiles.js)
const FAMILY_SKILL = { map: 'cartography', scribe: 'inscription' };
const STATION_N = { forge: 'Public forge and anvil', anvil: 'Public forge and anvil', bench: 'Workbench', still: 'Alchemy still', fire: 'Cooking fire', spin: 'Spinning wheel', loom: 'Loom', map: 'Cartography', scribe: 'Inscription' };
const recipeCat = r => r.cat || SF.SKILL[r.skill].n;
const recipeName = r => r.name || SF.ITEMS[r.out].n;
function openCraft(k, home) { CUI = { st: k, cat: null, rid: null, mat: null, n: 10, x0: P.x, y0: P.y, home: !!home }; openPanel('craft'); }
function craftList() { return SF.RECIPES.filter(r => FAMILY[CUI.st].includes(r.station) && (!FAMILY_SKILL[CUI.st] || r.skill === FAMILY_SKILL[CUI.st])); }
function toolState(r, stn) {
  if (!r.tool) return { ok: true, t: '' };
  const it = findTool(r.tool); if (it) return { ok: true, it, t: `${SF.ITEMS[r.tool].n} · ${SF.toolUses(it)} uses left` };
  if (r.tool === 'tongs' && gq('S1').s === 'active') return { ok: !!tongsLoan(stn), loan: true, t: tongsLoan(stn) ? 'Mara lends her tongs at this anvil' : 'Mara lends tongs only at her anvil' };
  return { ok: false, t: `Needs ${SF.ITEMS[r.tool].n.toLowerCase()} (Gus sells them)` };
}
function rowStatus(r) {
  const p = SF.craftPlan(P, P.pack, r, CUI.mat && r.prim ? CUI.mat : null);
  if (p.sk < p.effMin) return ['needs ' + SF.SKILL[r.skill].n + ' ' + p.effMin, 'na'];
  if (p.missing.length) return ['missing inputs', 'miss'];
  const stn = craftStation(r); if (!stn.st) return [stn.short || 'at the ' + r.station, 'miss'];
  if (!toolState(r, stn.st).ok) return ['need ' + SF.ITEMS[r.tool].n.toLowerCase(), 'miss'];
  return [Math.round(p.chance * 100) + '%', 'ok'];
}
/* the page a station opens on: a forge or anvil with ore in your pack and no bars opens on Smelt (Fittings said "missing inputs" on every row) */
const cwFirstCat = cats => cats.includes('Smelt') && (CUI.st === 'forge' || (P.pack.items.some(i => SF.ITEMS[i.id].cat === 'ore') && !SF.count(P.pack, 'ironbar'))) ? 'Smelt' : CUI.st === 'anvil' && cats.includes('Fittings') ? 'Fittings' : cats[0];
function craftPanel() {
  if (!CUI) return null; const list = craftList();
  if (CUI.rid) return craftDetail(SF.RECIPE[CUI.rid]);
  const cats = [...new Set(list.map(recipeCat))]; if (!CUI.cat || !cats.includes(CUI.cat)) CUI.cat = cwFirstCat(cats);
  let h = `<div class="tabs">${cats.map(c => btn('ccat', c, { c }, c === CUI.cat ? 'ac' : '')).join('')}</div>`;
  for (const r of list.filter(r => recipeCat(r) === CUI.cat)) { const [st, cls] = rowStatus(r); const q = r.qty > 1 ? ` ×${r.qty}` : '';
    h += `<button class="crow ${cls}" data-a="crec" data-r="${r.id}">${rowIcon({ id: r.out })}<span class="nm">${esc(recipeName(r))}${q}<br><span class="note">${SF.SKILL[r.skill].n} ${r.min}${r.prim ? '+ · any metal' : ''}${r.fixedMat && r.fixedMat !== 'iron' ? ' · ' + SF.METAL[r.fixedMat].n : ''}</span></span><span class="v">${esc(st)}</span><span class="chev">›</span></button>`; }
  return [(CUI.home && typeof FN_HOME_N !== 'undefined' && FN_HOME_N[CUI.st]) || STATION_N[CUI.st], h + `<p class="note">Failed attempts lose a quarter of each input, rounded up. Skill minimums are hard limits.</p>`];
}
function craftDetail(r) {
  const stn = craftStation(r), tool = toolState(r, stn.st), mats = r.prim === 'metal' ? SF.METALS.map(a => a[0]) : null;
  if (mats && !CUI.mat) CUI.mat = r.defMat;
  const p = SF.craftPlan(P, P.pack, r, mats ? CUI.mat : null), pct = pctText;
  const why = p.reason || (!stn.st ? stn.why : !tool.ok ? tool.t : ''), can = !why;
  let h = `<div class="tabs">${btn('cback', '‹ Back')}<b class="dt">${esc(recipeName(r))}</b><span class="note" style="margin-left:auto">${p.sk < p.effMin ? 'too hard' : pct(p.chance) + ' success' + (p.quality ? ' · ' + pct(p.perExc) + ' exceptional' : '')}</span></div>`;
  if (mats) h += `<div class="note">Metal</div><div class="mats">${mats.map(m => { const M = SF.METAL[m], have = SF.count(P.pack, SF.ingotId(m)), lock = sv(r.skill) < Math.max(r.min, M.smith); return `<button class="mat ${m === CUI.mat ? 'on' : ''} ${lock ? 'lk' : ''}" data-a="cmat" data-m="${m}"><i style="background:${M.col}"></i>${M.n}<small>${lock ? 'Smith ' + Math.max(r.min, M.smith) : have + ' ingot' + (have === 1 ? '' : 's')}</small></button>`; }).join('')}</div>`;
  h += `<div class="mk">${can ? '' : `<p class="warn" style="margin:2px 0">${esc(cap1(why))}</p>`}<div class="row">${btn('cmake', 'Make 1', { n: 1 }, can ? 'ac' : '')}${btn('cmake', 'Make 5', { n: 5 })}<span class="step">${btn('cn', '−', { d: -1 })}<b>${CUI.n}</b>${btn('cn', '+', { d: 1 })}</span>${btn('cmake', 'Make ' + CUI.n, { n: CUI.n })}</div></div>`;
  h += '<div class="sec">Inputs per attempt</div>';
  for (const l of p.lines) { const nm = (l.mat ? SF.matName(l.mat) + ' ' : '') + SF.ITEMS[l.id].n.toLowerCase(); h += `<div class="row">${rowIcon({ id: l.id })}<span class="nm">${l.qty} × ${esc(nm)}</span><span class="v ${l.have < l.qty ? 'warn' : ''}">have ${l.have}${l.have < l.qty ? ' · need ' + (l.qty - l.have) : ''}</span></div>`; }
  if (r.tool) h += `<div class="row"><span class="nm">Tool</span><span class="v ${tool.ok ? '' : 'warn'}">${esc(tool.t)}${tool.it ? ' · 1 use per attempt' : ''}</span></div>`;
  h += `<div class="row"><span class="nm">Station</span><span class="v ${stn.st ? '' : 'warn'}">${stn.st ? (r.station === 'anvil' ? 'anvil, forge alongside ✓' : r.station + ' ✓') : esc(stn.why)}</span></div>`;
  const gateTxt = p.gate > r.min ? ` · ${SF.matName(p.mat)} needs ${p.gate}` : '';
  h += `<div class="sec">Odds</div><div class="kv"><span>Skill</span><span class="${p.sk < p.effMin ? 'warn' : ''}">${SF.SKILL[r.skill].n} ${p.sk.toFixed(1)} · minimum ${r.min}${gateTxt}</span><span>Difficulty</span><span>${p.diff}</span><span>Success</span><span>${p.sk < p.effMin ? '—' : pct(p.chance)}</span>`;
  if (p.quality) h += `<span>Exceptional</span><span>${p.sk < p.effMin ? '—' : pct(p.perExc) + ' per attempt (' + pct(p.exc) + ' of successes)'}</span>`;
  h += `<span>On failure</span><span>lose ${p.lines.map(l => l.fail + ' ' + SF.ITEMS[l.id].n.toLowerCase()).join(', ')}${r.tool && tool.it ? ', 1 tool use' : ''}</span>`;
  const outs = SF.craftOutputs(P, p, false, {}, true), o = outs[0], kg = SF.itemKg(o);
  let ot = `${o.qty > 1 ? o.qty + ' × ' : ''}${SF.itemName(o)} · ${kg.toFixed(2)} kg`; if (p.quality && o.omax) ot += ` · condition ${o.omax}${p.exc > 0 ? ' (' + SF.craftOutputs(P, p, true, {}, true)[0].omax + ' if exceptional)' : ''}`;
  h += `<span>You make</span><span>${esc(ot)}</span><span>Time</span><span>${SF.craftTime(r)} s each</span></div>`;
  if (p.quality && p.sk >= 100 && SF.QPROFILE[p.qp].mark) h += `<div class="row"><span class="nm">Maker's mark on exceptional pieces</span>${btn('cmark', P.cx.mark ? 'On' : 'Off', {}, P.cx.mark ? 'ac' : '')}</div>`;
  h += '<p class="note">A batch stops if you move, take damage, cancel or run short. Up to 20 attempts.</p>';
  return ['Crafting', h];
}
/* batch: one cancel token per batch, re-checked at the start and end of every attempt */
function startCraft(id, n, mat, sec) {
  const r = SF.RECIPE[id]; if (!r || P.ghost) return; mat = r.prim ? (mat || r.defMat) : null; sec = r.sec ? (sec || r.defSec) : null;
  if (inCombat()) return log('Not while you are in combat.', '#ffb070');
  if (P.task && P.task.kind !== 'craft') return log('Finish ' + P.task.label.toLowerCase() + ' first.', '#ffb070');
  if (P.task) P.task = null;   // a new batch replaces the old one; the unresolved attempt costs nothing
  const stn = craftStation(r); if (!stn.st) return log(stn.why, '#ffb070');
  const tool = toolState(r, stn.st); if (!tool.ok) return log(tool.t + '.', '#ffb070');
  const p = SF.craftPlan(P, P.pack, r, mat, sec); if (!p.ok) return log(cap1(p.reason) + '.', '#ffb070');
  P.batch = { token: (P.batch && P.batch.token || 0) + 1, rid: id, mat, sec, left: Math.max(1, Math.min(20, n || 1)), made: 0, x0: P.x, y0: P.y };
  nextAttempt();
}
function nextAttempt() {
  const b = P.batch; if (!b || P.task) return; const r = SF.RECIPE[b.rid];
  P.task = { kind: 'craft', r: b.rid, mat: b.mat, sec: b.sec, token: b.token, label: `${recipeName(r)}${b.left > 1 ? ' · ' + b.left + ' left' : ''}`, t0: GT, t1: GT + SF.craftTime(r), still: true, x0: P.x, y0: P.y };
}
function finishCraft(t) {
  const b = P.batch; if (!b || b.token !== t.token) return;
  const r = SF.RECIPE[t.r], stn = craftStation(r), tool = toolState(r, stn.st);
  if (!stn.st) { P.batch = null; return log(stn.why, '#ffb070'); }
  if (!tool.ok) { P.batch = null; return log(tool.t + '.', '#ffb070'); }
  const isp = r.insc && SF.MAGERY.SPELL[r.insc]; if (isp && P.mana < isp.mp) { P.batch = null; return log(`You need ${isp.mp} mana to scribe ${isp.n}.`, '#ffb070'); }
  const c0 = cap(), keyRoom = r.out === 'lockbox' ? SF.ITEMS[SF_LOCKS.KEY].kg : 0;   // CR-QA-001: the lockbox's key is inside the one capacity check (server craft.ts byproductRoom)
  const p = SF.craftPlan(P, P.pack, r, t.mat, t.sec), res = SF.craftAttempt(P, P.pack, p, R, keyRoom ? { slots: c0.slots - 1, kg: c0.kg - keyRoom } : c0, { mark: !!P.cx.mark });
  if (!res.ok) { P.batch = null; log('Stopped: ' + res.reason + '.', '#ffb070'); renderPanel(); return; }   // a refused attempt (materials gone, no room) costs nothing
  if (isp) P.mana -= isp.mp;   // v0.68.1: Inscription spends the spell's mana once per real attempt (success or failed roll), after every check passed
  craftSound(r, res.success);
  skillUse(r.skill, p.chance, res.success, null, SF.SK.CRAFT_WINDOW(p.diff));   // every attempt teaches while the recipe is still a challenge
  if (tool.it && spendTool(tool.it)) log('Your ' + SF.ITEMS[r.tool].n.toLowerCase() + ' wear out and break.', '#ff6a5a');
  if (res.success) { const it = res.items[0]; b.made++; if (it.id === 'lockbox') SF.addItem(P.pack, SF.newItem(SF_LOCKS.KEY, 1, SF_LOCKS.fit(it, sv('tinkering'), R, 'lockbox')), null);   // its own key comes with it (shared/locks.js)
    if (it.id === 'trapbox') Object.assign(it, { power: Math.max(1, Math.round(sv('tinkering'))), armed: true });   // a tinker's box is as hard as its maker was skilled
    log(`You make ${it.qty > 1 ? it.qty + ' × ' : ''}${SF.itemName(it).toLowerCase()}${res.exceptional ? ' — exceptional work!' : '.'}`, res.exceptional ? '#ffe08a' : '#e8e2d2');
    questEvent({ type: recipeCat(r) === 'Smelt' ? 'smelt' : 'make', rid: r.id, out: r.out, mat: SF.matOf(it), qty: it.qty, exceptional: res.exceptional, uid: it.uid, stn: stn.st.k, town: stn.st.town || null });
    simEmit('ItemCrafted', { actor: aidOf(P), recipe: r.id, item: it.id, qty: it.qty, uid: it.uid, exceptional: !!res.exceptional }); }
  else log('You fail and lose ' + res.lost.map(l => l.n + ' ' + SF.ITEMS[l.id].n.toLowerCase()).join(', ') + '.', '#ffb070');
  b.left--; renderPanel();
  if (b.left > 0) at(.25, () => { if (P.batch && P.batch.token === b.token && !P.ghost) { const p2 = SF.craftPlan(P, P.pack, r, t.mat, t.sec); if (!p2.ok) { log('Batch stopped: ' + p2.reason + '.', '#ffb070'); P.batch = null; return; } nextAttempt(); } });
  else P.batch = null;
}
function stopBatch(why) { if (P.batch) { P.batch = null; if (why) log(why, '#ffb070'); } if (PANEL === 'craft' && CUI && CUI.rid) closePanel(); }
Object.assign(ACT, {
  ccat: d => { CUI.cat = d.c; renderPanel(true); snd('ui.page'); }, crec: d => { CUI.rid = d.r; renderPanel(true); snd('ui.page'); }, cback: () => { CUI.rid = null; renderPanel(true); snd('ui.page'); },
  cmat: d => { CUI.mat = d.m; renderPanel(); }, cn: d => { CUI.n = cl(CUI.n + +d.d, 1, 20); renderPanel(); }, cmark: () => { P.cx.mark = !P.cx.mark; renderPanel(); },
  cmake: d => { startCraft(CUI.rid, +d.n, CUI.mat, CUI.sec); renderPanel(); },
  survey: () => startSurvey(P.sel),
  gqacc: d => gqAt(d.q) && gqAccept(d.q), gqclaim: d => gqAt(d.q) && gqClaim(d.q), gqpay: d => { if (!gqAt(d.q)) return; payPending(d.q); save(); renderPanel(true); },
  gqmore: d => gqAt(d.q) && gqMore(d.q),
  gqsell: d => { const n = P.talkTo; if (gqEndHere(d.q, n) && npcAvail(n) && !P.ghost && dist(n, P) <= 4) gqClaim(d.q, 'sell'); else log('You are too far away.', '#ffb070'); },
  gqkeep: d => { if (gqKeepSure(d.q)) gqClaim(d.q, 'keep'); },
  gqauto: d => { if (!GQD[d.q] || !GQD[d.q].auto) return; if (tgtOnline()) owAutoQuest('claim', d.q); else { if (gqReady(d.q)) gqClaim(d.q); else payPending(d.q); save(); renderPanel(true); } },   // the opening errands' own Claim button
  gqrechide: () => { P.cx.recHide = true; save(); renderPanel(true); },
  gqmoreall: () => { if (P.talkTo) LEAD.all = P.talkTo.name; renderPanel(); snd('ui.page'); },   // a giver's other work (src/leads.js workHtml)
  gqgo: d => leadGo(d.q),
  gqtrack: d => { P.cx.track = P.cx.track === d.q ? null : d.q; LEAD.off = !P.cx.track; TEACH = null; renderPanel(true); },
  skteach: d => teachGo(d.k), skteachstop: () => { TEACH = null; renderPanel(true); refreshHud(); },
  jtab: d => { PTAB = d.t; if (d.t === 'deeds') deedAsk(); renderPanel(true); snd('ui.page'); } });
PANELS.craft = craftPanel; PANELS.guild = guildPanel;

/* ---------- save migration v1 → v2 (§10): additive, backed up once ---------- */
function migrateSave(s, raw) {
  if (!s) return s;
  if (s.v < 2) migrateV2(s, raw);
  if (s.v < 3) {   // combat reform (issue #3): skill keys, displaced points, a pre-migration snapshot — once
    try { if (raw && !localStorage.getItem(SAVEKEY + '.precombat')) localStorage.setItem(SAVEKEY + '.precombat', raw); } catch (e) { }
    const r = SF.migrateCombatSkills(s.char); s.char.hotbar = s.char.hotbar || [];
    if (!s.char.hotbar.some(h => h && h.k === 'act' && h.id === 'bandother')) { const i = s.char.hotbar.findIndex((h, k) => !h && k > 0); if (i >= 0) s.char.hotbar[i] = { k: 'act', id: 'bandother' }; else if (s.char.hotbar.length < 9) s.char.hotbar.push({ k: 'act', id: 'bandother' }); }
    s.combatReform = r; s.v = 3;
  }
  if (s.v < 4) {   // v0.20 Anniabreen: the grid widened from 600 to W tiles; tile-keyed node and survey records move with it
    const re = k => { k = +k; return Math.floor(k / 600) * 2100 + k % 600; };   // the v0.20 grid width; v6 moves these on to the current one
    s.nodes = (s.nodes || []).map(n => [re(n[0])].concat(n.slice(1)));
    const sv = s.char.cx && s.char.cx.survey; if (sv) { const o = {}; for (const k in sv) o[re(k)] = sv[k]; s.char.cx.survey = o; }
    s.v = 4;
  }
  if (s.v < 5) {   // v0.21 Living World Phase 1: additive. `sim` (world seed, actor-id counter) starts fresh; nothing existing changes, so no snapshot is needed
    s.sim = s.sim || null; s.v = 5;
  }
  if (s.v < 6) migrateV6(s, raw);
  if (s.v < 7) migrateV7(s, raw);
  if (s.v < 8) migrateV8(s, raw);
  if (s.v < 9) migrateV9(s, raw);
  if (s.v < 10) migrateV10(s, raw);
  if (s.v < 11) migrateV11(s, raw);
  return s;
}
/* MP-08h-08 (save v11): player houses offline (src/housing-offline.js). Additive: the save gains `houses`, an empty list; nothing
   existing changes. A snapshot of the old save is kept once (.prev10), so a v10 build can still be gone back to. */
function migrateV11(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.prev10')) localStorage.setItem(SAVEKEY + '.prev10', raw); } catch (e) { }
  s.houses = Array.isArray(s.houses) ? s.houses : []; s.v = 11;
}
/* v0.61 Weapon System V1.1 (save v10): item ids, materials, quality, makers and wear are untouched; the weapon numbers live in the
   registry. Two handedness changes follow the spec: the pickaxe and the crook are now two-handed, so a shield worn beside one goes back
   to the pack (the ally's too); the hatchet became one-handed, which needs nothing. Weapons whose STR requirement rose stay equipped.
   Proc cooldowns are saved from now on (char.procCd, seconds left). A snapshot of the old save is kept once (.prev9). */
function migrateV10(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.prev9')) localStorage.setItem(SAVEKEY + '.prev9', raw); } catch (e) { }
  s.weaponReform = SF.migrateWeaponsV11(s.char, s.char.pack && s.char.pack.items);
  if (s.ally && s.ally.equip && Array.isArray(s.ally.pack)) SF.migrateWeaponsV11(s.ally, s.ally.pack);
  s.v = 10;
}
/* v0.30 Second Age skills: 41 Shardfall skills become the 49 classic ones (src/skills.js SF.SK.migrateSkills). Values move in tenths with
   their locks; Skinning and Foraging points (and any collision) wait in the recoverable skill pool; hotbar actions follow. Once, with a snapshot. */
function migrateV8(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.pret2a')) localStorage.setItem(SAVEKEY + '.pret2a', raw); } catch (e) { }
  const r = SF.SK.migrateSkills(s.char);
  if (s.ally && s.ally.skills) SF.SK.migrateSkills(s.ally, { pool: false });   // a companion has no pool; her removed points simply lapse (she had none)
  s.t2aReform = r; s.v = 8;
}
/* v0.33 character creation v2 (save v9): additive and idempotent. The appearance gains its new fields (a v1 cloak colour becomes its cloak
   id; unknown fields are kept), attributes gain locks and the gain state (src/stats.js), the character a stable id. Saved
   attributes, skills, locks, items, position, quests and world are untouched: creation limits never apply to an existing
   character, and nothing is granted. A snapshot of the old save is kept once. */
function migrateV9(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.prev8')) localStorage.setItem(SAVEKEY + '.prev8', raw); } catch (e) { }
  const c = s.char; c.look = SF.CREATION.normalizeLook(c.look);
  const fixes = SF.STATS.migrateChar(c); if (fixes.some(f => !/^(locks|lock )/.test(f))) s.statRepair = fixes;
  if (!c.charId) c.charId = newCharId(); s.v = 9;
}
const newCharId = () => 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
/* v0.23 world expansion: the grid grew from 2100 × 900 to W × H and Anniabreen was stretched (annStretch). Everything saved at
   an Anniabreen position follows it: towns move by whole tiles, so town records stay exact; wilderness resource and survey
   records are dropped (that ground was redrawn). A snapshot of the old save is kept once. */
function migrateV6(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.prev5')) localStorage.setItem(SAVEKEY + '.prev5', raw); } catch (e) { }
  const OW = 2100, ann = x => x >= AO;
  const pos = o => { if (o && Number.isFinite(o.x) && ann(o.x)) { const [x, y] = annWarp(o.x - AO, o.y); o.x = x; o.y = y; } };
  const key = k => { k = +k; const x = k % OW, y = Math.floor(k / OW); if (!ann(x)) return y * W + x; if (!annRigidAt(x - AO, y)) return null; const [nx, ny] = annWarp(x - AO, y); return Math.round(ny) * W + Math.round(nx); };
  const c = s.char; pos(c);
  s.nodes = (s.nodes || []).map(n => { const k = key(n[0]); return k === null ? null : [k].concat(n.slice(1)); }).filter(Boolean);
  if (c.cx && c.cx.survey) { const o = {}; for (const k in c.cx.survey) { const nk = key(k); if (nk !== null) o[nk] = c.cx.survey[k]; } c.cx.survey = o; }
  if (c.cx && c.cx.doors) { const o = {}; for (const k in c.cx.doors) { const [x, y] = k.split(',').map(Number); if (ann(x)) { const [nx, ny] = annWarp(x - AO, y); o[Math.round(nx) + ',' + Math.round(ny)] = c.cx.doors[k]; } else o[k] = c.cx.doors[k]; } c.cx.doors = o; }
  for (const pn of (c.cx && c.cx.pins) || []) pos(pn);
  for (const co of s.corpses || []) pos(co);
  if (s.ally) { pos(s.ally); if (s.ally.body) pos(s.ally.body); }
  const rune = it => { if (it && it.mark) pos(it.mark); };
  for (const k of ['pack', 'bank']) if (c[k]) c[k].items.forEach(rune); for (const k in c.equip || {}) rune(c.equip[k]); for (const co of s.corpses || []) (co.items || []).forEach(rune);
  if (s.ally) (s.ally.pack || []).forEach(rune);
  s.worldMoved = true; s.v = 6;
}
/* v0.25 equipment: the single armor slot becomes individual pieces (head … feet, clothing layers, accessories). A worn suit
   becomes its pieces, worn; suits in the pack, bank, ally and corpses become pieces too. Material, quality, crafter and the worn
   fraction carry over. Idempotent (eqMig); a snapshot of the old save is kept once. */
function migrateV7(s, raw) {
  try { if (raw && !localStorage.getItem(SAVEKEY + '.prev6')) localStorage.setItem(SAVEKEY + '.prev6', raw); } catch (e) { }
  let mx = s.uid || 1; const scan = it => { if (it && it.uid >= mx) mx = it.uid + 1; if (it && it.items) it.items.forEach(scan); };   // new pieces must not reuse an id already in the save
  const c = s.char; for (const k of ['pack', 'bank']) if (c[k]) c[k].items.forEach(scan); Object.values(c.equip || {}).forEach(scan); for (const co of s.corpses || []) (co.items || []).forEach(scan);
  if (s.ally) { Object.values(s.ally.equip || {}).forEach(scan); (s.ally.pack || []).forEach(scan); if (s.ally.body) s.ally.body.items.forEach(scan); }
  SF.setUidBase(mx);
  s.equipReform = SF.EQ.migrateActor(s.char);
  if (s.ally) { SF.EQ.migrateActor(s.ally); if (s.ally.body) SF.EQ.expandList(s.ally.body.items); }
  for (const co of s.corpses || []) SF.EQ.expandList(co.items);
  s.uid = 0; s.v = 7;   // boot takes the id counter from SF (setUidBase keeps the larger value)
}
function migrateV2(s, raw) {
  const walk = fn => { const c = s.char; for (const k of ['pack', 'bank']) if (c[k]) c[k].items.forEach(fn); for (const k in c.equip || {}) if (c.equip[k]) fn(c.equip[k]); for (const co of s.corpses || []) co.items.forEach(fn); };
  walk(it => {
    const d = SF.ITEMS[it.id]; if (!d) return;
    if (SF.WEARABLE(it.id) && it.cond !== undefined && it.omax === undefined) { it.omax = Math.max(100, it.maxc || 100); if (it.maxc === undefined) it.maxc = 100; if (!it.origin) it.origin = 'unknown'; }
    if (SF.WORK_TOOLS[it.id] && !d.stack && it.uses === undefined) it.uses = SF.toolMaxUses(it);   // CRAFT-04: never a refill: only a tool with no count gets its maximum
  });
  s.char.quest = s.char.quest || { beacon: 0 }; s.char.quest.guild = s.char.quest.guild || {};
  s.char.cx = s.char.cx || {}; s.v = 2;
  try { if (raw && !localStorage.getItem(SAVEKEY + '.backup')) localStorage.setItem(SAVEKEY + '.backup', raw); } catch (e) { }
}

function petLoyaltyTick() {
  for (const p of tamedPets()) {
    if (p.loyal === undefined) { p.loyal = SF.SK.LOYALTY.max; p.fedAt = GT; }
    const want = SF.SK.LOYALTY.max - Math.floor((GT - (p.fedAt || GT)) / SF.SK.LOYALTY.step);
    if (want < p.loyal) { p.loyal = Math.max(0, want); if (p.loyal === 3) log(`${cap1(p.name)} looks hungry. (Feed pet)`, '#ffb070'); }
    if (p.loyal <= 0) { log(`${cap1(p.name)} seems to have decided that it is better off without a master!`, '#ff8a6a'); p.kind = 'mon'; p.name = undefined; p.order = null; p.loyal = undefined; p.home = { x: p.x, y: p.y }; p.state = 'return'; if (P.sel === p) P.sel = null; simAdopt(p); if (typeof packDrop === 'function') packDrop(p, 'It sheds its pack.'); }   // UOR-5b
  }
}
/* which pet a release means, or null. It is gone for good, so it is never a guess: another's creature on the card is refused, one of several must
   be chosen, and the same pet has to be named twice within 4 s (the Pets window, `only`, asked already; a summons just fades). Game and online */
let PET_SURE = null;
const petSureOf = p => !!PET_SURE && PET_SURE.p === p && GT < PET_SURE.until;
function petRelease(mine, only) {
  if (only && mine.includes(only)) return only;
  const s = P.sel, p = s && s.kind === 'pet' ? s : mine.length === 1 ? mine[0] : null;
  if (!p) { log('Select the pet to release first.', '#9fd0ff'); return null; }
  if (!mine.includes(p)) { log('That one is not yours to release.', '#ffb070'); return null; }
  if (p.summon || petSureOf(p)) { PET_SURE = null; return p; }
  PET_SURE = { p, until: GT + 4 }; log('Press it again to let ' + p.name + ' go for good.', '#ffb070'); return null;
}
function petCommand(c, only) {   // only: one pet of yours (the Pets window's row), else the selected pet, else all of them
  const pets = ents.filter(e => e.kind === 'pet' && !e.gone); if (!pets.length) return;
  const one = only && pets.includes(only) ? only : P.sel && P.sel.kind === 'pet' ? P.sel : null;
  if (c === 'dismiss') { const p = petRelease(pets, only); if (!p) return; if (typeof packDrop === 'function') packDrop(p, 'You take its pack off and leave it on the ground.'); rmEnt(p); if (P.sel === p) P.sel = null; log(cap1(p.name) + (p.summon ? ' fades away.' : ' is released into the wild.')); return; }
  if (!SF_PETORDERS.ok(c)) return;
  const tgt = c === 'attack' ? P.sel : null; if (c === 'attack' && (!tgt || tgt.kind !== 'mon')) return log('Select a creature for your pets to attack.'); if (tgt) ghSpareEnd();
  for (const p of (one ? [one] : pets)) { if (!los(P, p)) { log(p.name + ' cannot see you.'); continue; }
    const min = p.type ? tameMin(p.type) : null, ch = min === null ? 1 : SF.SK.controlChance(sv('animaltaming'), sv('animallore'), min, p.loyal);   // 80% Taming + 20% Animal Lore against the creature (src/skills.js)
    if (R() > ch) { log(`${cap1(p.name)} looks at you and winces.`); continue; } p.order = c; p.tgt = tgt; p.look = 0;   // controls C14: guard looks at once, halt drops the target
  }
  say(P, SF_PETORDERS.SAY[c]); }
function unequipTo(s) { if (ONW && ONW.items) return owUnequip(s);   // online: the server holds the items (src/online.js)
  const r = SF.EQ.unequipItem(P, { slot: s }); if (!r.ok) return false; snd('item.equip'); if (s === 'weapon') weaponChanged(); eqChanged(); return true; }
/* the one equip path for every control (button, double-click, drag, context menu): a validated, atomic command */
function equipUid(u, slot) {
  if (ONW && ONW.items) return owEquip(u, slot);   // online: the server holds the items (src/online.js)
  if (P.ghost) return log('Ghosts cannot handle equipment.', '#ffb070');
  const r = SF.EQ.equipItem(P, { uid: u, slot: slot || undefined });
  if (!r.ok) { log(cap1(r.reason) + '.', '#ffb070'); return false; }
  snd('item.equip'); if (r.slot === 'weapon' || r.displaced.some(x => x.slot === 'weapon')) weaponChanged(); eqChanged(); return true;
}
/* the pieces just taken (uids) from your own body that you wore when you fell go back on (EQ.rewear); online the server does it */
function rewearFrom(c, uids) {
  if (!c.mine || !c.cont.worn) return; const back = {}; for (const s in c.cont.worn) if (uids.includes(c.cont.worn[s])) back[s] = c.cont.worn[s];
  const r = SF.EQ.rewear(P, back);
  if (r.on.length) { snd('item.equip'); if (r.on.some(o => o.slot === 'weapon')) weaponChanged(); eqChanged(); log(SF.EQ.rewearLine(r.on.length, r.on[0].item.id), '#ffe08a'); }
  if (r.why) log(cap1(r.why) + '.', '#ffb070');
}
document.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (!b) return; const f = ACT[b.dataset.a]; if (f && P) { ev.preventDefault(); try { f(b.dataset, b); } catch (e) { console.error(e); } refreshHud(); } });

/* ---------- touch / mouse input ---------- */
function screenToWorld(sx, sy) { const wx = sx * CAM.f + CAM.x, wy = sy * CAM.f + CAM.y; return { x: (wx / HW + wy / HH) / 2, y: (wy / HH - wx / HW) / 2, wx, wy }; }
function hitEnts(wx, wy) { const out = []; for (const e of ents) { if (e === P || e.gone || e.hidden || storeyHiddenE(e)) continue; const [X, Y] = pxOf(e.x, e.y); const h = e.kind === 'corpse' ? 0 : e.type && MON[e.type] ? MON[e.type].h : 66; const cy = Y - h * .5, r = e.kind === 'corpse' ? 16 : Math.max(18, h * .55); const d = Math.hypot(wx - X, wy - cy); if (d < r) out.push({ e, d: d + (e.kind === 'corpse' ? 12 : 0) }); } return out.sort((a, b) => a.d - b.d).map(o => o.e); }
/* a tap on yourself: at your feet, or on your own body (hitEnts leaves you out) */
function tapOnSelf(w) { const [X, Y] = pxOf(P.x, P.y); return Math.hypot(w.x - P.x, w.y - P.y) < .7 || Math.hypot(w.wx - X, w.wy - (Y - 33)) < 36; }
function tallAt(wx, wy) { const fx = (wx / HW + wy / HH) / 2, fy = (wy / HH - wx / HW) / 2; for (let k = 3; k >= 0; k--) { const x0 = Math.floor(fx) + k, y0 = Math.floor(fy) + k; for (const [ax, ay] of [[x0, y0], [x0 + 1, y0], [x0, y0 + 1]]) { const t = tAt(ax, ay); const hh = { [T.TR]: 80, [T.RK]: 46, [T.RB]: 30 }[t]; if (!hh) continue; const cx = SX(ax + .5, ay + .5), cy = SY(ax + .5, ay + .5); if (Math.abs(wx - cx) < HW * .8 && wy > cy - hh && wy < cy + HH * .7) return { x: ax, y: ay }; } } return null; }
function tapWorld(sx, sy) {
  if (SERVED && P) { const w = screenToWorld(sx, sy); if (hitEnts(w.wx, w.wy)[0] === SERVED) SERVED = null; }
  if (ONW) { if (P) owTap(sx, sy); return; }   // online: selection only (src/online.js)
  if (!P || CHAT.open) return; const w = screenToWorld(sx, sy);
  if (AIM) { const pt = { x: w.x, y: w.y }; if (Math.hypot(pt.x - P.x, pt.y - P.y) > AIM.range) return log('Out of range.', '#ffb070'); return AIM.fn(pt); }
  if (P.ghost) return;
  const hits = hitEnts(w.wx, w.wy);
  if (P.held && heldTap(hits, w)) return;
  if (PICKT && hits.length && pickTap(hits)) return;   // a skill waiting for its target
  if (hits.length > 1 && hits[0].kind !== hits[1].kind && Math.abs(dist(hits[0], hits[1])) < .8) { PICK = hits.slice(0, 5); return openPanel('picker'); }
  if (hits.length) { if (hits[0].kind === 'corpse') { P.sel = hits[0]; if (dist(hits[0], P) <= 2.2) return interact(); return log('Walk next to the remains to loot them.'); }
    const again = P.sel === hits[0], quick = performance.now() - (P._selAt || 0) < 700; P.sel = hits[0]; P._selAt = performance.now(); if (P.sel.kind === 'mon') P.sel.nameUntil = GT + 3;
    if (again && quick && typeof rideDbl === 'function' && rideDbl(hits[0])) return;   // 2026-12-19 (owner: "dbl click to mount like in UO"): double-click your own horse and you mount it (src/mounts.js)
    if (again && quick && !P.war && typeof openPaperdoll === 'function' && openPaperdoll(hits[0])) return;   // in peace, the classic double-click on a person opens their paper doll (src/paperdoll.js)
    if (again && P.war && !(P.armed && (P.armT || P.sel) === hits[0]) && (hits[0].kind === 'mon' && alive(hits[0]) && !isAlly(hits[0]) || hits[0].kind === 'npc' && npcUp(hits[0]))) armOn(hits[0]);   // war mode: the second tap attacks (the classic double-click); in peace a tap only selects
    return; }
  if (typeof shipTap === 'function' && shipTap(w)) return;   // a tap on a ship's deck (src/ships.js)
  if (!doorTapNear(w) && signTap(w)) return;   // a tap on a shop sign names the shop (src/shopicons.js)
  const dr = doorAtScreen(w.wx, w.wy); if (dr) { if (doorDist(dr) <= 2.2) return useDoor(dr); return log('Walk up to the door.'); }
  const tl = tallAt(w.wx, w.wy); const tx = tl ? tl.x : Math.floor(w.x), ty = tl ? tl.y : Math.floor(w.y);
  const n = nodeAt(tx, ty); if (n) { P.sel = n; return; }
  if (fishWater(tx, ty) && SF.count(P.pack, 'rod')) { P.sel = { kind: 'node', x: tx, y: ty, t: T.WA, skill: 'fishing', name: 'fishing water' }; return; }
}
let PT = null, PT2 = null;   // PT2: a second finger on the world while the first one walks; it taps (a target, a held spell's mark), it never steers
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button === 2) { e.preventDefault(); if (!P || CHAT.open) return; RMB.on = true; RMB.x = e.clientX; RMB.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) { } return; }   // right button: UO mouse walking, never a tap
  if (P && PT && PT.joy && !PT2 && e.pointerType !== 'mouse') { PT2 = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
  if (!P || PT) return; const leftZone = (SETTINGS.mirror ? e.clientX > VW * .55 : e.clientX < VW * .45) || (e.pointerType !== 'mouse' && phoneUI() && !!(PANEL || SETTINGS.eqOpen));   // a phone with a window open: a drag on any free ground walks, whichever side
  PT = { id: e.pointerId, x: e.clientX, y: e.clientY, joy: leftZone, moved: false }; if (leftZone) { JOY.x0 = e.clientX; JOY.y0 = e.clientY; JOY.x = e.clientX; JOY.y = e.clientY; }
  try { cv.setPointerCapture(e.pointerId); } catch (_) { } e.preventDefault();
});
cv.addEventListener('pointermove', e => { if (!PT || e.pointerId !== PT.id) return; if (PT.joy) { JOY.x = e.clientX; JOY.y = e.clientY; if (!PT.moved && Math.hypot(e.clientX - PT.x, e.clientY - PT.y) > 10) { PT.moved = true; JOY.on = true; } } else if (AIM) { const w = screenToWorld(e.clientX, e.clientY); AIM.pt = { x: w.x, y: w.y }; } });
const pend = e => { if (!PT || e.pointerId !== PT.id) return; if (!PT.moved) tapWorld(PT.x, PT.y); PT = null; JOY.on = false; JOY.sprint = false; refreshHud(); };
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => { if (!PT2 || e.pointerId !== PT2.id) return; const t = PT2; PT2 = null; if (ev === 'pointerup' && P && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 24) { tapWorld(t.x, t.y); refreshHud(); } });
cv.addEventListener('pointerup', pend); cv.addEventListener('pointercancel', () => { PT = null; JOY.on = false; });
/* a phone: the paper doll lies where the walking thumb is, so a drag that starts on its figure or bare parts is the stick too (its
   slots, buttons and title bar keep their own touches) */
document.addEventListener('pointerdown', e => {
  if (!P || PT || e.pointerType === 'mouse' || !phoneUI() || !e.target.closest('#eqwin') || e.target.closest('button,[data-a],.eqs,.eqh,input,summary,.eqdet')) return;
  PT = { id: e.pointerId, x: e.clientX, y: e.clientY, joy: true, moved: false, doll: true }; JOY.x0 = JOY.x = e.clientX; JOY.y0 = JOY.y = e.clientY;
  e.preventDefault();
});
document.addEventListener('pointermove', e => { if (!PT || !PT.doll || e.pointerId !== PT.id) return; JOY.x = e.clientX; JOY.y = e.clientY; if (!PT.moved && Math.hypot(e.clientX - PT.x, e.clientY - PT.y) > 10) { PT.moved = true; JOY.on = true; } });
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => { if (PT && PT.doll && e.pointerId === PT.id) { PT = null; JOY.on = false; JOY.sprint = false; } });
/* the right button walks for as long as it is held, wherever the pointer goes; any release (or losing the window) stops; the browser menu never opens over the world */
addEventListener('pointermove', e => { if (!RMB.on || e.pointerType !== 'mouse') return; RMB.x = e.clientX; RMB.y = e.clientY; if (!(e.buttons & 2)) RMB.on = false; }, true);
addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && (e.button === 2 || !(e.buttons & 2))) RMB.on = false; }, true);
addEventListener('blur', () => { RMB.on = false; }); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousemove', e => { if (AIM && !PT) { const w = screenToWorld(e.clientX, e.clientY); AIM.pt = { x: w.x, y: w.y }; } });
const KM = { ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd', ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r' };
/* ---------- overhead chat (v0.59): Enter (or the Say button on phones) opens a one-line input; Enter says it, Escape cancels ---------- */
const CHAT = { open: false, lim: SF_CHAT.limiter(), net: null };
function chatOpen() {
  if (!P || P.dead || CHAT.open || SCREEN) return; CHAT.open = true; resetInput(); const f = $('#chatbox'), i = $('#chatin'); f.hidden = false; i.value = ''; i.focus({ preventScroll: true });
  if (window.visualViewport) { const k = () => f.style.setProperty('--kb', Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'); CHAT.kb = k; for (const ev of ['resize', 'scroll']) visualViewport.addEventListener(ev, k); k(); }   // Safari moves the view up after it has opened the keyboard, which is a scroll
}
function chatClose() { if (!CHAT.open) return; CHAT.open = false; const i = $('#chatin'); i.blur(); $('#chatbox').hidden = true; if (window.visualViewport && CHAT.kb) { for (const ev of ['resize', 'scroll']) visualViewport.removeEventListener(ev, CHAT.kb); CHAT.kb = null; } resetInput(); }
function chatSay(raw) {
  const t = SF_CHAT.clean(raw); if (!t) return;
  if (P.ghost) { say(P, 'Ooo…', 3, true); return; }      // a ghost only moans, as in UO
  if (ghSaid(t)) { say(P, t, SF_CHAT.seconds(t), true); return; }   // the Greenhand renouncing line (src/greenhand.js); said twice, so before the repeat guard
  if (!ONW && typeof shipHeard === 'function' && shipHeard(t)) { say(P, t, SF_CHAT.seconds(t), true); return; }   // an order to your ship's tillerman (src/ships.js): orders repeat, so before the repeat guard
  if (ONW && P.ship && SF_SHIPS.parse(t) && CHAT.net && CHAT.net(t)) return;   // online: an order aloud aboard (the server's tillerman hears it; never held back as a repeat)
  const r = CHAT.lim.take(performance.now(), t); if (!r.ok) return log(r.reason === 'repeat' ? 'You just said that.' : 'You are speaking too fast.', '#ffb070');
  if (CHAT.net && CHAT.net(t)) return;                  // online: the server decides who hears it and sends it back (chatHear)
  say(P, t, SF_CHAT.seconds(t), true); chatKeep(P.charId, P.name, t, true);   // offline: your own line over your head, and in the log
  if (/\bguards?\b/i.test(t)) lawCallOut();                // UO: "Guards!" brings the watch for a criminal you can see (src/law.js)
}
/* a line the server delivered: { characterId, name, t, ms }; shown over that character's head */
function chatHear(l) {
  if (!P || !l || typeof l.t !== 'string') return; const t = SF_CHAT.clean(l.t); if (!t) return;
  if (typeof owIgnoring === 'function' && owIgnoring(l.characterId)) return;   // MP-08a: someone you ignore (the server sends none)
  const own = P.charId === l.characterId; chatKeep(l.characterId, l.name, t, own);
  const e = own ? P : ents.find(x => !x.gone && (x.characterId || x.charId) === l.characterId); if (e) say(e, t, Math.min(SF_CHAT.SHOW_MAX, (l.ms || 4000) / 1000), true);
}
/* ---------- the chat log (owner, 2026-12-28: "if u miss message from someone u can't see it") ----------
   What people said where you could hear it, to read back on a press. It is filled only by chatHear and your own lines, so it never
   holds more than you heard (range, ignore and a ghost's moans are already decided). Kept in memory, never saved or sent; cleared on
   reload and when another character enters. No window stands on screen: the button by the minimap opens it. */
const CHLOG = { who: null, lines: [], unread: 0, max: 100 };
function chatLogOwn() { const who = P ? P.charId || P.name : null; if (who !== CHLOG.who) { CHLOG.who = who; CHLOG.lines = []; CHLOG.unread = 0; } }   // one character's ears are not another's
const chatLogOpen = () => PANEL === 'chat' && !$('#panel').hidden;
function chatKeep(id, name, t, own) {
  chatLogOwn(); CHLOG.lines.push({ id, name: own ? 'You' : SF_CHAT.clean(String(name || ''), 40) || 'Someone', t, own: !!own, at: Date.now() }); if (CHLOG.lines.length > CHLOG.max) CHLOG.lines.shift();
  if (chatLogOpen()) renderPanel(); else if (!own) CHLOG.unread++;
  chatLogHud();
}
function chatLogHud() {
  const b = $('#b-heard'); if (!b || !P) return; chatLogOwn(); if (chatLogOpen()) CHLOG.unread = 0;
  const n = CHLOG.unread, hide = !document.body.classList.contains('online') && !CHLOG.lines.length;   // alone offline, nothing to read until something has been said
  if (b.hidden !== hide) b.hidden = hide;
  if (b._n !== n) { b._n = n; const i = b.querySelector('i'); i.textContent = n > 99 ? '99+' : n; i.hidden = !n; b.classList.toggle('new', !!n); b.setAttribute('aria-label', 'Chat log' + (n ? ', ' + n + ' new' : '')); }
}
PANELS.chat = () => {
  chatLogOwn(); const two = v => String(v).padStart(2, '0'), heard = CHLOG.lines.filter(l => l.own || !(typeof owIgnoring === 'function' && owIgnoring(l.id)));
  const rows = heard.slice().reverse().map(l => { const d = new Date(l.at); return `<div class="chl${l.own ? ' own' : ''}"><span class="note">${two(d.getHours())}:${two(d.getMinutes())}</span> <b>${esc(l.name)}</b>: ${esc(l.t)}</div>`; }).join('');
  return ['Chat log', (rows || '<p class="note">Nothing heard yet.</p>') + '<p class="note">Newest first. Only what was said near you, since you opened the game.</p>'];
};
ACT.chatlog = () => { if (chatLogOpen()) { closePanel(); snd('ui.close'); return; } openPanel('chat'); CHLOG.unread = 0; chatLogHud(); };
document.addEventListener('submit', e => { if (e.target.id !== 'chatbox') return; e.preventDefault(); const v = $('#chatin').value; chatClose(); chatSay(v); });
addEventListener('keydown', e => { if (!CHAT.open || e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); chatClose(); }, true);
$('#chatin').addEventListener('blur', () => setTimeout(() => { if (CHAT.open && document.activeElement !== $('#chatin') && !$('#chatbox').matches(':hover')) chatClose(); }, 150));
/* Enter opens chat when the keyboard is on the world: the page, the canvas or a window's own frame (C and B focus their frame), never a
   control inside a window (Enter presses that) nor while a confirming popup (quantity, item menu) is open */
function chatKeyFree(t) { if (UIPOP.stack.some(q => !/^(pdwin|itip)/.test(q.id))) return false; if (!t || t === document.body || t === document.documentElement || t.id === 'c') return true; return !!(t.matches && t.matches('#panel,#eqwin,.sfwin,.pdwin,#hud') ); }
/* a mouse click or a tap on a button hands the keys back to the game: the button kept the focus, so Enter (speech) and Space (attack)
   pressed it again, and what you then typed ran hotkeys. A press from the keyboard or a controller (detail 0) keeps its place. */
document.addEventListener('click', e => { if (!P || !e.detail || !e.target.closest) return; const b = e.target.closest('button'); if (b && b === document.activeElement) b.blur(); }, true);
addEventListener('keydown', e => { if (!P || e.target.matches('input,select,textarea') || e.target.isContentEditable) return;
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !SCREEN && chatKeyFree(e.target)) { e.preventDefault(); chatOpen(); return; }   // QA 2026-12-18 UX-06: Enter speaks with ordinary windows open; a focused button or link keeps its Enter
  // v0.90: UO style, windows never take WASD or Shift away; only a focused text field does (handled at the top of this listener)
  const md = kbMoveDir(e); if (md) { keyMove(e, md, true); e.preventDefault(); }   // walking: the keys chosen in Options > Controls (W A S D and the arrows by default), each key on its own
  if (e.key === 'Shift') KEYS.shift = 1;
  if (kbSprintHit(e)) { if (!/^(Shift|Control|Alt)$/.test(e.key)) e.preventDefault(); if (SETTINGS.sprintToggle) { if (!e.repeat) ACT.sprint(); } else { RUNK.add(e.code || e.key); KEYS.sprint = 1; } }   // the run key: held, or once to switch running on and off (the Sprint button's own rule)
  // every other gameplay key, the fixed ones too (Space arms, Tab war / peace, 1 2 3 the visible hotbar slots): one resolver and one
  // adapter per action, offline and online, once per physical press (src/keys.js)
  if (keyDispatch(e)) { refreshHud(); return; }
  if (e.key !== 'Escape') { if (SCREEN || PANEL) refreshHud(); return; }
  if (SCREEN || PANEL) { e.preventDefault(); if (SCREEN) closeScreen(); else closePanel(); snd('ui.close'); refreshHud(); return; }
  escapeWorld(); closePanel(); refreshHud(); });   // v0.29: cancel first, then clear the target (src/hud-ui.js)
addEventListener('keyup', e => { if (e.key === 'Tab') KEYS.tabHeld = 0; keyMove(e, null, false); if (e.key === 'Shift') KEYS.shift = 0; if (RUNK.delete(e.code || e.key) && !RUNK.size) KEYS.sprint = 0; });
/* QA-434 W3: the turn-sideways gate is for phones in portrait, and once the player has chosen to play on it stays away (it came back on every entry, and on tablets) */
const rotNeeded = () => VH > VW && Math.min(VW, VH) < 600 && !ROTOK && !ONW;   // online plays upright too (its own layout): turning the phone or a keyboard opening must not put this screen over a fight
addEventListener('resize', () => { resize(); if (SCREEN === 'map') { sizeMap(); mapFit(); drawMap(); } $('#rot').hidden = !(P && rotNeeded()); });
/* Safari can report the old size while a phone is being turned, and can leave the page pushed up after its keyboard has gone */
addEventListener('orientationchange', () => { for (const ms of [250, 800]) setTimeout(() => { if (innerWidth !== VW || innerHeight !== VH) dispatchEvent(new Event('resize')); }, ms); });
addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement, v = window.visualViewport; if (a && a.matches && a.matches('input,textarea,select')) return; if (scrollY || (v && v.scale === 1 && v.offsetTop > 0)) scrollTo(0, 0); }, 120));

/* ---------- persistence: one atomic write per save ---------- */
/* What persists (v0.28.2): the character (pack, bank, equipment), your body, your dropped piles (with their time left), chests
   you opened (their remaining contents and the time until they relock and refill), your pets, Wren, resource nodes, the world
   clock, camps and town life. A spell being prepared counts as interrupted by the reload (reagents back, half the mana spent,
   exactly as Cancel); a held spell fades (its cost was already paid). Poison resumes where it was. Creature remains and other
   statuses (boons, hexes, wards, fields, summons) are not saved: see docs/magery/STATUS.md. */
let deletingSave = false, saveLocked = false, saveFailShown = false;
const SAVEKEY = 'shardfall.save.v1', SAVE_VERSION = 11, TAB_ID = Math.random().toString(36).slice(2);
/* v0.33.1: SAVE.expect is the stored save this tab last read or wrote (undefined until the game runs). Before each write the stored
   value is compared with it: if another tab replaced or deleted the save meanwhile, this tab stops saving instead of bringing back a
   character that was deleted or replaced. SAVE.unsaved: the last write failed (storage full or blocked), shown by #unsaved. */
const SAVE = { expect: undefined, unsaved: false };
function save() {
  if (!P || deletingSave || saveLocked || ONW) return false; try {
    let cur; try { cur = localStorage.getItem(SAVEKEY); } catch (x) { cur = undefined; }   // storage unreadable: the write below fails and says so
    if (cur !== undefined && SAVE.expect !== undefined && cur !== SAVE.expect) { saveLock(cur === null ? 'deleted' : 'replaced'); return false; }
    const raw = JSON.stringify(saveData()); localStorage.setItem(SAVEKEY, raw); SAVE.expect = raw;
    DEV.lastSave = { ok: true, at: GT }; if (SAVE.unsaved && typeof log === 'function') log('Your game is saved again.', '#7ee08a'); saveFailShown = false; saveState(false); return true;
  } catch (e) { DEV.lastSave = { ok: false, at: GT, err: String(e && e.name || e) }; saveState(true); if (!saveFailShown) { saveFailShown = true; console.warn('save failed', e); if (typeof log === 'function') log('Your game could not be saved (browser storage is full or blocked). Free some space or export your save.', '#ff6a5a'); } return false; }
}
/* the unsaved notice: shown while the last write failed, with Export (the current game as a file) and Retry */
function saveState(failed) { SAVE.unsaved = failed; const el = typeof document !== 'undefined' && document.getElementById('unsaved'); if (el) el.hidden = !failed || saveLocked; }
function saveLock(why) {
  if (saveLocked) return; saveLocked = true; saveState(SAVE.unsaved);
  log(why === 'deleted' ? 'This character was deleted in another tab. This tab has stopped saving so it cannot bring it back; reload to continue.'
    : why === 'replaced' ? 'The saved game was replaced in another tab. This tab has stopped saving so it cannot overwrite it; reload to continue.'
    : 'Anniabreen Online was opened in another tab. This tab has stopped saving; close it or reload it to continue here.', '#ff6a5a');
}
/* v0.61.3: Delete character removes the stored save only while it is still this tab's character. The check is made when Yes is
   pressed, against the stored value itself, so a tab that missed the storage event (or was already locked) never deletes the
   character another tab created or loaded since. '' when deleting is allowed, else the reason shown to the player. */
function wipeRefused() {
  let cur; try { cur = localStorage.getItem(SAVEKEY); } catch (e) { return 'Could not read the saved character, so nothing was deleted.'; }
  if (cur === null) return '';                                               // nothing stored: deleting changes nothing
  if (SAVE.expect !== undefined && cur === SAVE.expect && !saveLocked) return '';
  saveLock(SAVE.expect === undefined ? 'tab' : 'replaced');
  return 'The saved game now belongs to another tab or character, so nothing was deleted. Reload to continue with it.';
}
function saveExportNow() { if (!P || ONW) return;   /* online the server holds the character: no local export (it would carry server item ids) */ try { exportSave(JSON.stringify(saveData()), 'Anniabreen_' + String(P.name || 'character').replace(/[^\p{L}\p{N}_-]+/gu, '_') + '_unsaved.json'); } catch (e) { console.warn(e); } }
function saveData() {
  {
    const c = {}; for (const k of ['name', 'x', 'y', 'str', 'dex', 'int', 'hp', 'stam', 'mana', 'skills', 'pack', 'bank', 'equip', 'look', 'bound', 'quest', 'freeLessons', 'hotbar', 'ghost', 'ghostAt', 'gainLog', 'recipeN', 'cx', 'skillPool', 'combatMig', 't2aMig', 'camp', 'eqMig', 'bandSeq', 'bandDone', 'lowerRank', 'statLocks', 'charId', 'created', 'report', 'deathSafe', 'greenhand', 'stabled', 'mount', 'kit']) c[k] = P[k];   // kit: gear sets and the restock list (src/loadout.js); an older save has none and starts with empty lists   // stabled: UOR-5a, pets kept at the stables (src/stables.js)
    c.cx = Object.assign({}, P.cx, { tchests: treasureSave() }); delete c.cx.tchest;   // v0.61.3: every dug treasure chest
    if (typeof shipsSave === 'function') c.cx.ships = shipsSave();   // UOR-6: player ships and their holds (src/ships.js)
    c.bandage = bandageSave();
    c.procCd = SF.PROC.cdSave(P.procCd, GT);   // V1.1: proc cooldowns survive a reload (seconds left)
    c.consumeCd = SF.consumeCdSave(P.cd, P.consumeGap, GT);   // SF-QA-010: potion and flask cooldowns and the shared gap survive a reload (seconds left)
    c.prepEscrow = P.prep ? { id: P.prep.sp.id, items: P.prep.escrow.items.slice(), mana: P.prep.escrow.mana } : null;
    c.poisonState = P.poison ? { tier: P.poison.tier, ticks: P.poison.ticks, in: Math.max(0, Math.round((P.poison.next - GT) * 10) / 10) } : null;
    if (P.base) Object.assign(c, P.base); if (P.base && P.str > P.base.str) c.strBuffed = P.str;   // statuses are not saved: on load the buff is over (SF-QA-030)
    c.magery = { mig: (P.mg && P.mg.mig) || 0 };
    c.petGhosts = (P.petGhosts || []).slice(0, SKD.BOND.ghosts);   // SBX-14: bonded pets' spirits
    const corpses = ents.filter(e => e.mine && !e.gone).map(e => ({ x: e.x, y: e.y, items: e.cont.items, left: e.expires - GT, diedAgo: GT - e.cont.diedAt, ...(e.cont.worn ? { worn: e.cont.worn } : {}), ...(e.gear ? { gear: e.gear, sect: e.sect || 0 } : {}) }));
    const piles = ents.filter(e => e.kind === 'corpse' && e.pile && !e.gone && e.cont.items.length && e.expires > GT).map(e => ({ x: e.x, y: e.y, items: e.cont.items, left: Math.round((e.expires - GT) * 10) / 10, ...(e.cargo ? { cargo: e.cargo, name: e.name } : {}), ...(e.name === SF.RARES.SPAWN.name ? { rk: 1 } : {}), ...(e.wp ? { wp: e.wp } : {}) }));   // rk: a rare spot's find (src/furniture-ui.js rsTick)   // cargo: v0.61.3, the merchant's abandoned goods keep their link to him
    const chests = []; for (const [k, ch] of CHESTS) if (ch.open && ch.refill > GT) chests.push([k, Math.round((ch.refill - GT) * 10) / 10, ch.cont ? ch.cont.items : []]);
    let maxUid = 0; const scan = it => { if (it && it.uid > maxUid) maxUid = it.uid; if (it && Array.isArray(it.items)) it.items.forEach(scan); }; P.pack.items.forEach(scan); P.bank.items.forEach(scan); Object.values(P.equip).forEach(scan); corpses.forEach(c2 => c2.items.forEach(scan)); ents.forEach(e2 => { if (e2.kind === 'pet' && e2.cont) e2.cont.items.forEach(scan); }); piles.forEach(c2 => c2.items.forEach(scan)); chests.forEach(c2 => c2[2].forEach(scan));
    const pets = ents.filter(e => e.kind === 'pet' && e.type && !e.summon && !e.gone && e.hp > 0).map(e => ({ type: e.type, ...rareHue(e), hp: e.hp, order: SF_PETORDERS.saved(e.order), slots: e.slots, name: e.name, dx: e.x - P.x, dy: e.y - P.y, x: e.x, y: e.y, aid: e.actorId || null, owner: e.owner || P.charId || null, loyal: e.loyal, fedAgo: GT - (e.fedAt || GT), ...(e.bonded ? { bd: 1 } : { bond: Math.min(SKD.BOND.secs, Math.max(0, Math.round(GT - (e.bondAt ?? GT)))) }), ...(e.cont ? { pack: e.cont.items } : {}), ...(e.gr ? { gr: e.gr } : {}) }));   // gr: what it has learned (SK.PET_GROW)   // SBX-14: bond, bd   // pack: UOR-5b, a pack animal's own pack   // v0.33.1: x/y (where a staying pet waits), aid (its actor id) and owner; dx/dy stay for older builds
    const nodes = []; for (const [k, o] of RES) nodes.push([k, o.gen || 1, o.spec || 0, o.n, o.max || 0, Math.round(o.t * 10) / 10]);
    const ally = allySave(); if (ally) { Object.values(ally.equip || {}).forEach(scan); ally.pack.forEach(scan); if (ally.body) ally.body.items.forEach(scan); }
    npcdScanItems(scan); remainsScan(scan); if (typeof hoScan === 'function') hoScan(scan);   /* MP-08h-08: what is locked down in the house */ if (typeof shipsScan === 'function') shipsScan(scan); lifeScanItems(scan); ecoScanItems(scan); npcPacksScan(scan);   // townsfolk bodies (v0.39), creature remains and the merchant's cargo (v0.43), rolled creature (SF-QA-024) and townsfolk packs: real uids
    const adv = advSave(); advScanItems(adv, scan);   // NPC adventurers (v0.36): their items carry real uids
    return { v: SAVE_VERSION, char: c, corpses, piles, chests, pets, nodes, ally, sim: WS ? WS.save() : null, eco: ecoSave(), life: lifeSave(), adv, npcPacks: npcPacksSave(), remains: remainsSave(), houses: typeof hoSave === 'function' ? hoSave() : [], rareSpots: typeof rsSave === 'function' ? rsSave() : null, wildPlaces: wpSave(), uid: maxUid + 1, gt: GT, savedAt: Date.now(), tab: TAB_ID };
  }
}
/* another tab of the same game wrote the save: stop saving here so the two never overwrite each other's progress */
/* v0.33.1: also when another tab deletes the save or clears storage (key null), so a stale tab never recreates a deleted character */
addEventListener('storage', e => { if ((e.key !== SAVEKEY && e.key !== null) || !P || saveLocked || deletingSave) return;
  if (e.key === null || e.newValue === null) return saveLock('deleted');
  let o = null; try { o = JSON.parse(e.newValue); } catch (x) { }
  if (!o || !o.tab || o.tab !== TAB_ID) saveLock('tab'); });
/* validateSave: '' when the parsed save is safe to boot, else a plain reason. post: after migration, the full current shape */
function validateSave(s, post) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'it is not an Anniabreen Online save';
  if (!Number.isFinite(s.v) || s.v < 1) return 'it has no save version';
  if (s.v > SAVE_VERSION) return `it was made by a newer version of Anniabreen Online (save format ${s.v}, this build reads up to ${SAVE_VERSION})`;
  const c = s.char; if (!c || typeof c !== 'object' || Array.isArray(c)) return 'the character is missing';
  if (typeof c.name !== 'string' || !c.name.trim()) return 'the character has no name';
  for (const k of ['x', 'y', 'str', 'dex', 'int']) if (!Number.isFinite(c[k])) return `the character's ${k} is not a number`;
  for (const k of ['pack', 'bank']) if (!c[k] || typeof c[k] !== 'object' || !Array.isArray(c[k].items)) return `the ${k} is missing`;
  if (s.gt !== undefined && s.gt !== null && !Number.isFinite(s.gt)) return 'the world time is not a number';
  if (post) { if (!c.equip || typeof c.equip !== 'object' || Array.isArray(c.equip)) return 'the equipment is missing'; if (!c.skills || typeof c.skills !== 'object') return 'the skills are missing'; }
  return '';
}
/* readSave: { raw, save, problem }. save is set only when it parses and passes the pre-migration check */
function readSave(key) {
  let raw = null; try { raw = localStorage.getItem(key || SAVEKEY); } catch (e) { return { raw: null, save: null, problem: 'browser storage is not available' }; }
  if (!raw) return { raw: null, save: null, problem: '' };
  let s; try { s = JSON.parse(raw); } catch (e) { return { raw, save: null, problem: 'the save is damaged (it does not read as data)' }; }
  const problem = validateSave(s); return { raw, save: problem ? null : s, problem };
}
function loadSave() { return readSave().save; }
function backupRaw(suffix, raw) { try { if (raw) localStorage.setItem(SAVEKEY + suffix, raw); return true; } catch (e) { return false; } }
function exportSave(raw, name) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' })); a.download = name || 'shardfall-save.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0); } catch (e) { console.warn(e); } }
/* the world-side containers of a save (piles and opened chests) and in-flight spell preparation and poison */
function worldItemsLoad(saved) {
  for (const pl of saved.piles || []) { if (!pl || !Array.isArray(pl.items) || !pl.items.length || !(pl.left > 0) || !Number.isFinite(pl.x) || !Number.isFinite(pl.y)) continue;
    { const w = typeof pl.wp === 'string' ? SF_WILDPLACES.byId(pl.wp) : null; if (w) { wpPut(w, pl.items, pl.left); continue; } }   // a wild place's cache
    const cont = SF.newContainer('pile'); cont.items = pl.items; const cargo = typeof pl.cargo === 'string' && pl.cargo ? pl.cargo : null; if (cargo) cont.owner = cargo;
    addEnt(Object.assign({ kind: 'corpse', pile: true, name: cargo ? String(pl.name || 'cargo').slice(0, 40) : pl.rk === 1 ? SF.RARES.SPAWN.name : 'dropped items', x: pl.x, y: pl.y, cont, expires: GT + pl.left }, cargo ? { cargo } : {})); }
  wpLoad(saved.wildPlaces);   // the wild places' caches (src/wildplaces.js; a save without them starts every wait afresh)
  if (typeof rsLoad === 'function') rsLoad(saved.rareSpots);   // rare spots' waits (src/furniture-ui.js)
  for (const row of saved.chests || []) { if (!Array.isArray(row)) continue; const [k, left, items] = row; const ch = CHESTS.get(+k); if (!ch || !(left > 0)) continue;
    ch.open = true; ch.refill = GT + left; ch.cont = SF.newContainer('chest'); ch.cont.items = Array.isArray(items) ? items : []; }
}
function statusLoad(c) {
  const pe = c.prepEscrow; delete P.prepEscrow;
  if (pe && Array.isArray(pe.items) && Number.isFinite(pe.mana)) {                  // the reload interrupts the preparation, once
    for (const r of pe.items) if (SF.ITEMS[r]) give(r, 1);
    const cost = SF.MAGERY.interruptCost(pe.mana); P.mana = Math.min(SF.maxMana(P), Math.max(0, P.mana) + pe.mana - cost);
    P.spellReadyAt = GT + SF.MAGERY.RECOVERY; log(`The spell you were preparing was interrupted (−${cost} mana; reagents back).`, '#ffb070'); }
  const ps = c.poisonState; delete P.poisonState; P.poison = null;
  if (ps && SF.POISON[ps.tier] !== undefined && Number.isSafeInteger(ps.ticks) && ps.ticks > 0) P.poison = { tier: ps.tier, ticks: ps.ticks, next: GT + Math.max(0, Math.min(SF.POISON_GAP, +ps.in || 0)) };
}
/* numeric repair after a load: a damaged value never crashes the game */
function sanitizeChar() {
  const fin = (v, d) => Number.isFinite(v) ? v : d;
  P.hp = Math.min(SF.maxHp(P), Math.max(0, fin(P.hp, SF.maxHp(P)))); P.stam = Math.min(SF.maxStam(P), Math.max(0, fin(P.stam, SF.maxStam(P)))); P.mana = Math.min(SF.maxMana(P), Math.max(0, fin(P.mana, SF.maxMana(P))));
  if (!Array.isArray(P.hotbar)) P.hotbar = []; hotbarFill(P); P.kit = SF_LOADOUT.clean(SF, P.kit); P.freeLessons = fin(P.freeLessons, 0); P.skillPool = fin(P.skillPool, 0);
}

/* ---------- boot ---------- (the character creator and the title screen are src/creation-ui.js) */
const CC = { bootErr: '', dirty: false };   // bootErr: why the saved game could not be loaded, shown on the title screen
/* v0.61.3: a failure inside boot itself (world restoration, not just migration) can leave the page half set up: the world generated,
   some actors placed, a partial player. Such a page is never reused. The reason is carried in session storage, tied to the exact
   stored save by a checksum, and the page reloads clean into the recovery screen, where Restore, Export and Delete work as usual. */
const BOOT_ERR_KEY = 'shardfall.booterr';
function rawSig(raw) { let h = 0x811c9dc5; for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 0x01000193); } return raw.length + ':' + (h >>> 0).toString(36); }
function bootErrCarried() {
  try { const v = sessionStorage.getItem(BOOT_ERR_KEY); if (!v) return ''; sessionStorage.removeItem(BOOT_ERR_KEY); const o = JSON.parse(v), raw = localStorage.getItem(SAVEKEY);
    return o && typeof o.err === 'string' && raw && o.sig === rawSig(raw) ? o.err : ''; } catch (e) { return ''; }
}
CC.bootErr = bootErrCarried();
/* bootSaved: migrate a copy, validate the result, boot, and only once the game runs keep the raw save as the last good one. Any failure,
   in migration or anywhere in boot, leaves the stored save and the last good backup untouched and returns to the start screen with the
   reason, instead of running on half-restored data. */
function bootSaved(rs) {
  let s;
  try { s = migrateSave(JSON.parse(rs.raw), rs.raw); const bad = validateSave(s, true); if (bad) throw new Error(bad); }
  catch (e) { console.error('save could not be loaded', e); try { if (localStorage.getItem(SAVEKEY) !== rs.raw) localStorage.setItem(SAVEKEY, rs.raw); } catch (x) { } CC.bootErr = String(e && e.message || e); showRecovery(); return false; }
  CC.bootErr = ''; SAVE.expect = rs.raw;
  try { if (!boot(s)) throw new Error('the game did not start'); }
  catch (e) { console.error('save could not be loaded', e); bootAbort(rs.raw, 'it could not be restored (' + String(e && e.message || e) + ')'); return false; }
  backupRaw('.lastgood', rs.raw); return true;
}
function bootAbort(raw, why) {
  P = null; SAVE.expect = undefined; CC.bootErr = why; CC.dirty = true;     // nothing more is saved from this page
  try { sessionStorage.setItem(BOOT_ERR_KEY, JSON.stringify({ err: why, sig: rawSig(raw) })); location.reload(); return; } catch (e) { }
  try { $('#cc').hidden = false; } catch (e) { } showRecovery();           // no session storage: the recovery screen here; its buttons reload first
}
function showRecovery() { CCD.screen = 'home'; ccRender(); }
/* where a saved pet appears (v0.33.1). A pet told to stay waits where it was left: the saved x/y, or for saves from before v0.33.1
   the character's saved position plus the saved offset (the same point). It is checked to be on the map and on standable ground;
   otherwise, and for a following pet, it appears beside you as before (offset kept when it was near, else one step east). */
function petFreeSpot(ox, oy, kind) {                                         // nearest legal tile to (ox, oy): bounded, deterministic ring search, no two pets on one spot
  const spot = { kind: 'pet', type: kind }, taken = (x, y) => ents.some(e => e.kind === 'pet' && !e.gone && Math.hypot(e.x - x, e.y - y) < .45);
  for (let r = 0; r <= 5; r += .5) for (let k = 0, n = r ? Math.round(r * 8) : 1; k < n; k++) {
    const a = k / n * Math.PI * 2, x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r;
    if (x >= 0 && y >= 0 && x < W && y < H && canStand(spot, x, y) && !taken(x, y)) return { x, y }; }
  return null;
}
function petLoadPos(pt, c) {
  const fin = Number.isFinite, near = Math.hypot(pt.dx || 0, pt.dy || 0) < 12, beside = { x: P.x + (near && fin(pt.dx) ? pt.dx : 1), y: P.y + (near && fin(pt.dy) ? pt.dy : 0) };
  const legal = p => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H && canStand({ kind: 'pet', type: pt.type }, p.x, p.y) && !ents.some(e => e.kind === 'pet' && !e.gone && Math.hypot(e.x - p.x, e.y - p.y) < .45);
  if (SF_PETORDERS.holds(pt.order)) {
    const x = fin(pt.x) ? pt.x : c && fin(c.x) && fin(pt.dx) ? c.x + pt.dx : NaN, y = fin(pt.y) ? pt.y : c && fin(c.y) && fin(pt.dy) ? c.y + pt.dy : NaN;
    if (fin(x) && fin(y) && legal({ x, y })) return { x, y };
    const nearSaved = fin(x) && fin(y) && x >= 0 && y >= 0 && x < W && y < H ? petFreeSpot(x, y, pt.type) : null;   // a Stay pet keeps to its own place when a legal tile is close by
    if (nearSaved && Math.hypot(nearSaved.x - x, nearSaved.y - y) <= 3) return nearSaved;
  }
  if (legal(beside)) return beside;
  return petFreeSpot(P.x, P.y, pt.type) || { x: P.x, y: P.y };               // never lose a pet: worst case it stands on the player
}
/* ---------- boot ---------- (the character creator is src/creation-ui.js) */
/* boot(saved) continues a saved character; boot(null, payload) creates one from a creation payload, which is validated here
   again with the same SF.CREATION.validate the creator uses. Returns true once the game runs. A failed creation leaves the
   existing save untouched: nothing is written until the new character is complete. */
function boot(saved, fresh) {
  if (P) return false;                                                       // the game is already running (a double submit)
  let cv0 = null; if (!saved) { cv0 = SF.CREATION.validate(fresh); if (!cv0.ok) { console.warn('creation rejected', cv0.errors); return false; } cv0 = cv0.value; }
  genWorld(); buildTiles(); buildMini(); resize();
  if (saved) { for (const row of saved.nodes || []) { if (!Array.isArray(row)) continue; const [k, gen, spec, n, max, t] = row; RES.set(k, { gen, spec: spec || undefined, n, max, t }); }
    const c = saved.char; P = newChar({ name: c.name, str: c.str, dex: c.dex, int: c.int, skills: {}, look: c.look }); Object.assign(P, c); ghLoad(c); P.equip = Object.assign(emptyEquip(), P.equip); delete P.equip.armor; SF.setUidBase(saved.uid || 1); GT = saved.gt || 0;
    for (const k of Object.keys(SF.newSkills())) if (!P.skills[k]) P.skills[k] = { v: 0, lock: 'raise' };
    for (const co of saved.corpses || []) { if (!co || !Array.isArray(co.items)) continue; const cont = SF.newContainer('corpse', 'p1'); cont.items = co.items; cont.diedAt = GT - (co.diedAgo ?? 999); cont.expires = GT + co.left; if (co.worn && typeof co.worn === 'object') cont.worn = co.worn; addEnt({ kind: 'corpse', mine: true, name: 'your body', x: co.x, y: co.y, cont, expires: GT + co.left, gear: SF.GEAR.restore(co.gear), sect: co.sect || 0 }); }
    if (P.ghost && !Number.isFinite(c.ghostAt)) P.ghostAt = GT - 12;
    treasureLoad(c.cx, saved.chests); worldItemsLoad(saved); sanitizeChar(); questTidy();   // dug treasure chests first, so an opened one takes its saved contents
    { const extra = ents.filter(e => e.kind === 'corpse' && e.cont && (e.mine || e.pile)).map(e => e.cont).concat([...CHESTS.values()].filter(ch => ch.cont).map(ch => ch.cont));
      const nr = SF.EQ.normalize(P, extra); if (nr.reassigned + nr.fixedQty + nr.removed) console.warn('inventory repaired on load', nr); } }
  else {
    P = newChar(cv0); P.look = Object.assign({}, cv0.look); P.charId = newCharId(); P.created = { v: SF.CREATION.VERSION, template: cv0.template, town: cv0.town };
    const tr = SF.CREATION.townReady(cv0.town, { shrines: SHRINES, npcs: ANN.npcs, stand: (x, y) => canStand(P, x, y) });
    if (tr.ok) { P.x = tr.spawn.x; P.y = tr.spawn.y; P.bound = tr.bound; } else { P.created.town = 'quay'; log(`${SF.CREATION.TOWN[cv0.town].n} is not ready (${tr.reason}); you start at Saltmarsh Quay.`, '#ffb070'); }
    starterKit(cv0);
  }
  P.cx = Object.assign({ survey: {}, pins: [], track: null, mark: false, doors: {} }, P.cx || {}); P.batch = null; applyDoorState();
  if (!saved && P.created && P.created.town === 'abeerdoom' && cv0.skills) startRecs(cv0.skills, ghActive());   // a Greenhand's line comes after the opening errand, below
  delete P.cx.tchest; delete P.cx.tchests;   // dug treasure chests were restored with the world (treasureLoad); saveData writes them afresh
  if (typeof shipsLoad === 'function') shipsLoad(saved ? P.cx.ships : null); delete P.cx.ships;
  if (typeof hoLoad === 'function') hoLoad(saved ? saved.houses : null);   // MP-08h-08: the house stands again before the stuck-in-a-wall check   // UOR-6: ships come back before the stuck-in-a-wall check (someone aboard stands on a deck)
  if (saved && !canStand(P, P.x, P.y)) { find: for (let r = 1; r <= 12; r++) for (let a = 0; a < 16; a++) { const x = P.x + Math.cos(a / 8 * Math.PI) * r, y = P.y + Math.sin(a / 8 * Math.PI) * r; if (canStand(P, x, y)) { P.x = x; P.y = y; break find; } } }   // never load into a wall or a tree
  WS = SIM.create({ clock: () => GT, saved: saved && saved.sim, onError: e => console.error(e) }); simAdopt(P);   // actor ids continue from the save
  if (!saved) simEmit('CharacterCreated', { actor: aidOf(P), charId: P.charId, template: P.created.template, town: P.created.town, body: P.look.body });
  if (saved && !(saved.sim && saved.sim.clock)) WS.clock.setHour(GT, (GT / 60 + 9) % 24);   // older saves keep the hour they were at; from now on a day lasts 120 minutes
  NAV.walk = null; NAV.edge = null; NAV.graph = null; NAV.build = null; devInit();
  ents.unshift(P); hotbarFill(P); P.sect = P.sect || 0; P.drawn = false; P.war = false; P.sw = SF.newSwing(); P.procCd = SF.PROC.cdLoad(saved && saved.char && saved.char.procCd, GT); { const cc = SF.consumeCdLoad(saved && saved.char && saved.char.consumeCd, GT); P.cd = cc.cd; P.consumeGap = cc.gap; delete P.consumeCd; } P.wfx = null; P.ccr = null; P.movedAt = -99; while (P.hotbar.length < 9) P.hotbar.push(null); Q(); ecoLoad(saved && saved.eco); populate(); lifeLoad(saved && saved.life); advLoad(saved && saved.adv); npcPacksLoad(saved && saved.npcPacks); remainsLoad(saved && saved.remains); seedTraps();
  { const al = makeAlly(saved && saved.ally); const bd = saved && saved.ally && saved.ally.body; if (bd && bd.left > 0) { const cont = SF.newContainer('corpse', al.aid); cont.items = bd.items; cont.diedAt = GT - (bd.diedAgo ?? 999); cont.expires = GT + bd.left; addEnt({ kind: 'corpse', allyBody: al.aid, name: al.name + "'s body", x: bd.x, y: bd.y, cont, expires: GT + bd.left }); } }
  P.bandage = null; if (saved) bandageLoad(saved.char.bandage); P.prep = null; P.held = null; if (saved) statusLoad(saved.char);          // an application in flight resumes once, never twice
  if (saved) for (const pt of saved.pets || []) { if (!pt) continue; const d = MON[pt.type]; if (!d) continue; const at = petLoadPos(pt, saved.char);
    const gr = SKD.growClean(pt.gr, SKD.petBase(d, pt.q)), mx = SKD.petMaxHp(d, pt.q, gr);   // what it has learned (SK.PET_GROW) on its grade (SK.PET_QUALITY)
    addEnt({ kind: 'pet', type: pt.type, ...rareHue(pt), name: pt.name || petNameOf(pt.type, pt.hue), x: at.x, y: at.y, hp: Math.min(pt.hp, mx), max: mx, ...(gr ? { gr } : {}), state: '', home: { x: at.x, y: at.y }, sect: 0, ward: 0, order: SF_PETORDERS.saved(pt.order), slots: pt.slots || 1, target: null, loyal: pt.loyal === undefined ? SF.SK.LOYALTY.max : pt.loyal, fedAt: GT - (pt.fedAgo || 0), bondAt: GT - (+pt.bond > 0 ? Math.min(+pt.bond, SKD.BOND.secs) : 0), bonded: pt.bd === 1, savedAid: typeof pt.aid === 'string' ? pt.aid : null, owner: pt.owner || P.charId || null, ...(d.pack ? { cont: Object.assign(SF.newContainer('beast', null), { items: Array.isArray(pt.pack) ? pt.pack.filter(SF.itemShapeOk) : [] }) } : {}) }); }   // UOR-5b: a pack animal's pack   // SBX-14: bond, bd
  P.petGhosts = (saved && Array.isArray(saved.char.petGhosts) ? saved.char.petGhosts : []).filter(g => g && MON[g.type] && tameMin(g.type) !== null && typeof g.name === 'string').slice(0, SKD.BOND.ghosts);   // SBX-14
  if (typeof rideLoad === 'function') { if (!saved) P.mount = null; rideLoad(); rideHud(); }   // UOR-5c: the horse you ride (char.mount, src/mounts.js)
  mageryBoot(saved);
  SF_ART.cover(artMine);
  $('#cc').hidden = true; document.body.classList.toggle('mirror', SETTINGS.mirror); try { SFXA.inWorld(); } catch (e) { }
  const startTown = !saved && P.created && P.created.town !== 'quay' ? SF.CREATION.TOWN[P.created.town].n : null;
  log(saved ? 'Welcome back, ' + P.name + '.' : 'Welcome to ' + (startTown || 'Saltmarsh Quay') + ', ' + P.name + '. Bank what you cannot afford to lose.', '#ffe08a'); if (!saved && ghActive() && startTown !== 'Abeerdoom') log(SF_GREENHAND.LINES.welcome, '#7ee08a');   // a loaded game is never "welcomed" to the Quay (an Abeerdoom or Mynoc character was)
  const touchFirst = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);   // playtest 2026-12-11: computers were told about a left stick
  log(touchFirst ? 'Left stick moves; the Sprint button runs. Tap to target. You fight only in war mode: War (Tab) raises your weapon, Attack takes the stance and arms your swings. Interact gathers, loots and talks.'
    : 'W A S D or holding the right mouse button walks; Shift runs. Click to target. You fight only in war mode: Tab raises your weapon, Space arms your swings on the target. E gathers, loots and talks.', '#b6a68a');
  if (P.ghost) log('You are a ghost. Follow the golden arrow to a shrine or healer.', '#ff6a5a');
  if (saved && saved.t2aReform && saved.t2aReform.changed) { log('Your skills now follow the Second Age: 49 classic skills under their own names. Every trained point moved with them.', '#ffe08a'); if (saved.t2aReform.displaced) log(`Skinning and Foraging are activities now, not skills: their ${f1(saved.t2aReform.displaced)} points wait on your Skills page to be placed.`, '#ffe08a'); }
  if (saved && saved.combatReform && saved.combatReform.changed) { log('The combat skills now follow the Second Age: Swordsmanship, Mace Fighting, Fencing, Archery, Wrestling, Parrying and Healing. Your trained points moved with them.', '#ffe08a'); if (P.skillPool > 0) log(`${f1(P.skillPool)} points from merged skills wait on your Skills page.`, '#ffe08a'); }
  if (saved && P.camp) log('You wake at your camp, rested.', '#9fd0ff');
  if (!saved && !startTown) log('Wren, a quay sellsword, nurses a wound by the plaza. Tap her to bandage her or ask her to follow you.', '#b6a68a');
  /* the opening errand has the first half minute to itself, as online (owWelcome): eight lines at once were read by nobody (NPE-07) */
  if (!saved) { tutOpening(); const who = P, later = gq('RM1').s === 'active' ? (t, f) => at(t, () => { if (P === who) f(); }) : (t, f) => f();
    if (startTown === 'Abeerdoom' && ghActive()) later(32, () => logKeep(SF_GREENHAND.LINES.welcome, '#7ee08a', 20));
    later(60, () => { if (startTown === 'Abeerdoom' && ghActive() && cv0.skills && !((P.cx.abAud || {}).n > 0)) startRecs(cv0.skills); log('Your attributes and skills grow as you use them. No trainer sells attributes.', '#b6a68a'); log(trainerHint(), '#b6a68a'); }); }   // trainer onboarding: who teaches near the start, and where
  if (saved && saved.statRepair) log('Some saved attribute values were out of range and have been repaired: ' + saved.statRepair.join(', ') + '.', '#ffb070');
  if (!saved && gq('RM1').s === 'active') logKeep(OPENING_LINES.rats(touchFirst), '#ffe08a', 40);
  $('#rot').hidden = !rotNeeded(); const stored = save(); refreshHud();
  if (!saved && !stored && !saveLocked) log(P.name + ' has not been saved: browser storage is full or blocked. Your previous save, if any, is unchanged. Use Export to keep this character, or Retry once there is space.', '#ff6a5a');   // v0.33.1: a new character is never shown as saved when it is not
  return true;
}
let last = performance.now(), hudT = 0;
/* frame errors: each stage (simulation, drawing, HUD) is isolated so one failing stage does not stop the others; each distinct
   error is logged a bounded number of times, and a stage that keeps failing tells the player once. Counts: __SF.FRAME_ERR */
const FRAME_ERR = { n: 0, by: {}, msgs: new Map(), shown: false };
function frameErr(stage, e) {
  const m = stage + ': ' + String(e && e.message || e); FRAME_ERR.n++; const b = FRAME_ERR.by[stage] = FRAME_ERR.by[stage] || { n: 0, streak: 0 }; b.n++; b.streak++;
  const seen = FRAME_ERR.msgs.get(m) || 0; FRAME_ERR.msgs.set(m, seen + 1); if (FRAME_ERR.msgs.size > 50) FRAME_ERR.msgs.delete(FRAME_ERR.msgs.keys().next().value);
  if (seen < 3) console.error('[' + stage + ']', e); else if (seen === 3) console.error('[' + stage + '] repeating, further copies not logged:', m);
  if (b.streak === 120 && !FRAME_ERR.shown && P) { FRAME_ERR.shown = true; try { log('The game keeps hitting an error (' + m + '). Your last save is safe; reloading the page usually clears it.', '#ff6a5a'); } catch (x) { } }
}
const frameOk = stage => { const b = FRAME_ERR.by[stage]; if (b) b.streak = 0; };
function loop(t) { if (detlSkip(t)) { requestAnimationFrame(loop); return; }   // a fast screen: not every refresh is drawn (src/detail.js)
  const dt = Math.min(.5, (t - last) / 1000); last = t;
  NAV.until = performance.now() + NAV_FRAME_MS;
  try { if (!SIMPAUSE) { const r = STEPPER.advance(dt, s => { simStep(s); DEV.steps++; }); ALPHA = r.alpha; } frameOk('sim'); } catch (e) { frameErr('sim', e); }
  NAV.until = Infinity;
  try { if (DEV.on) devFrame(dt); renderInterp(); if (DEV.open && t - (DEV.panelT || 0) > 300) { DEV.panelT = t; devRender(); } frameOk('draw'); } catch (e) { frameErr('draw', e); }
  try { if (P && t - hudT > 120) { hudT = t; refreshHud(); drawMini(); if (PANEL === 'loot' || PANEL === 'shop') renderPanel(); renderLog(); chatLogHud(); } frameOk('hud'); } catch (e) { frameErr('hud', e); }
  try { if (P && !NAV.graph && !(typeof ONW !== 'undefined' && ONW)) navWarm(2); frameOk('nav'); } catch (e) { frameErr('nav', e); }   // the travel graph a little per frame: built whole when the first traveller set out, it stopped the game for a second or more (src/living.js)
  requestAnimationFrame(loop); }
addEventListener('visibilitychange', () => { if (document.hidden) { resetInput(); save(); } else { last = performance.now(); STEPPER.reset(); resetInput(); } });   // the world pauses while the game is hidden; held keys and the stick are released (their key-up never arrives)
addEventListener('blur', () => resetInput());
/* dev/test hook: put a creature beside the player, e.g. __SF.spawnMon('lich_lord'). Not used by normal play. */
function spawnMon(type, dx = 3, dy = 0) { const d = MON[type]; if (!d) return null; let x = P.x + dx, y = P.y + dy;
  for (let r = 0; r < 6 && BLK[tAt(Math.floor(x), Math.floor(y))]; r += .5) for (let a = 0; a < 8; a++) { const nx = P.x + dx + Math.cos(a * Math.PI / 4) * r, ny = P.y + dy + Math.sin(a * Math.PI / 4) * r; if (!BLK[tAt(Math.floor(nx), Math.floor(ny))]) { x = nx; y = ny; break; } }
  return addEnt({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x, y }, sect: 0, ward: 0 }); }
/* __SF is a development and test hook (the browser suites drive the game through it). It is not a security boundary: anything
   here is reachable from the console in an offline single-player game, and a multiplayer server must not trust the client. */
window.__SF = { HIDE: { PIECES, drawPiece, SX, SY, CAM }, segFree, workHtml, companyNear, leadOnWay, tameStart, npcCallGuards, ablClearLine, swingDelayOf, abKingWords, abLetterWords, gqBlock, howFar, signText, BDS, gqLead, gqNextLead, placeWay, patch, errandNode, errandHere, doorYields, gqChoices, leadCard, giverWay, haunt, grounds, delve, workplace, crossing, gqTooHard, gqWarnText, gqAll, gqClaim, drillTalk, questHold, teachMap, LEAD, leadHurt, FIG, figPx, figWhole, figRow, h3Sheet, ARW, SPQ, logRects, log, BSU, BSL, pxOf, BSMEM, H3FAR, bsBytes, bsDrop, bsBlit, bsNeed, artNear, get DRG() { return DRG; }, get DRR() { return DRR; }, drgLift, drgNews, GCACHE, layCopy, LIGHT_Q, trainerHint, paintPlayerDoll, WILDS, h3ClothTint, MON_PACE, EXP, LEVELS, MKT, REC, expDev, expEnd, expLoad, expPrey, expRegister, expRegisterBell, expSave, expStart, expTick, mktBuy, mktDefs, mktDeliver, mktDev, mktKeepers, mktLeft, mktLoad, mktPriceOf, mktSave, mktSell, mktSellPrice, mktShop, mktTick, mktTownPrices, mktShopIds, mktDemandSave, mktDemandLoad, patGatherAdv, patSettleAdv, recDev, recHealers, recRegen, recSeek, recTick, bsLoad, drawBestiary, bsVariantOf, BALIAS, BSR, BSM, BMOB, B2, B2_REF, B2_LOG, B2_SITES, MSI, SKD, ARMORED, SPECIES_CLASS, CHAT, chatOpen, chatClose, chatSay, chatHear, NPM, npRel, NPL, MYNOC_PLAN, AB_PLAN, AB, abZone, abAudience, abCourtOpen, abObjective, questObjective, abMineAt, missFx, monCalm, ecoSortieEnd, PATROL, patPlan, patRoute, patGround, patEncTick, patGather, patSettle, patDev, patRoads, AMB, ambTick, ambStart, ambSpot, ambRoad, ambCamp, ambEscort, ambOnDepart, ambSave, ambLoad, ambDev, escortThink, REMAINS, remainsSave, remainsLoad, traderUnload, get DP() { return DP; }, get DPR() { return DPR; }, get ZOOM() { return ZOOM; }, BB_BUDGET, LB, SAVE, saveData, get saveLocked() { return saveLocked; }, NPCD, CRIM, npcDies, npcdReturn, npcdTick, npcdLooted, npcdById, npcdSave, npcdLoad, crimPreyFor, crimBodyFor, lawOutlawSeen, advGeo, ADV, npcUp, advTick, advThink, advDamaged, advDies, advResurrect, advCast, advSave, advLoad, advInspect, advDev, advPickGround, advTalk, advLooted, advById, advChoice: advSpellChoice, get LAW() { return LAW; }, LAWF, LAW_WITNESS, lawAggress, lawCallOut, lawCrime, lawWitness, lawDowned, lawReport, lawRefuses, lawGuardTarget, lawRegion, notoOf, notoColor, lawSave, lawLoad, toggleArm, attackTick, FRAME_ERR, SHRINES, los, NPCF, NPC_FIGHT, NPC_DOWN_TIME, npcArm, damageNpc, npcEngage, npcCombatant, npcUp, npcSave, ecoTargetable, readSave, validateSave, get WS() { return WS; }, dist, closePanel, lifeSave, LIFE, LIFE_SCHED, lifeTick, lifeResume, lifeInspect, lifeTownGeo, lifeTalk, talk, ECO, ECOS, ECO_FACTIONS, factionOf, ecoThink, ecoInspect, ecoRegionCounts, ecoSave, ecoEnemy, ecoSeesPlayer, spawnTick, ecoTick, rmEnt, ecoP, ecoActivity, ecoSenseOf, ecoSenseCtx, get CRE() { return CRE; }, sndAt, beastSprite, FRONT, annWarp, annUnwarp, ANN_RIGID, get ANN_BOUNDS() { return ANN_BOUNDS; }, STAIRS, KBUILD, insideBuild, NAV, navTo, navStep, navStatic, navRequest, navTick, navGraph, navWarm, navPlaces, devTraveller, lightNow, hourOfDay, STEPPER, simStep, get ALPHA() { return ALPHA; }, DEV, setDoor, SIM, simAdopt, archetypeOf, damageActor, aidOf, CONTROL, inspect: e => SIM.inspect(e, e ? Object.assign({ tick: e === P || !!CONTROL[e.ctrl] }, e === P ? { hp: [Math.round(P.hp), SF.maxHp(P)] } : null) : null), LOG, spawnMon, ANN, annTravel, annGateTo, get miniImg() { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(miniPixels(0, 0, W, H), 0, 0); return c; }, canStand, drawMap, openScreen, closeScreen, get SCREEN() { return SCREEN; }, get PANEL_K() { return PANEL; }, GW: W, GH: H, BESTIARY, bestiaryPose, get BSI() { return BSI; }, aiMon, setRng: f => { R = f || Math.random; procSeed(f ? 0x9e3779b9 : (Date.now() ^ 0x5bd1e995)); }, RES, BANKS, bankOf, gq, GQD, gqStep, gqReady, gqHere, tutTick, TUT_SPOT, TUT_PRACTICE, questEvent, startCraft, startSurvey, finishStroke, migrateSave, save, get CUI() { return CUI; }, CHLOG, chatLogHud, isQuayNode, QUAY_ROCKS, QUAY_TREES, guildObjective, moveBy, BUILD, LM, protAt, surfaceOf, zoneAt, BLK, levelAt, get Q() { return Q(); }, get P() { return P; }, ents, update, render, tapWorld, interact, useSlot, castSlot, toggleArm, ACT, MON, SF, get GT() { return GT; }, get CAM() { return CAM; }, startGather, nodeAt, CHESTS, TRAPS, openPanel, get PANEL() { return PANEL; }, get AIM() { return AIM; }, releaseHeld, tAt, T, finishGather, nodeStock, SHRINES, STATIONS, damagePlayer, DOORS, useDoor, surfaceStep, damageMon, killMon, addEnt, openCorpse, JOY, firstAid, firstAidOther, finishFirstAid, swingAt, strikeOne, applyBlow, fighter, allyOf, allyDies, damageAlly, allyCommand, anatomyCheck, weaponChanged, findTool, makeAlly, FX, EFX, tSet, refreshHud, SPAWNS, screenOf: e => ({ x: (SX(e.x, e.y) - CAM.x) / CAM.f, y: (SY(e.x, e.y) - CAM.y) / CAM.f }), get W() { return wDef(); }, procSeed, toggleWar, setWar, warOf, armOn, warDefend, stanceClip, playerClip, HERO3D: typeof HERO3D !== 'undefined' ? HERO3D : null, H3, gaitOf, gaitFrame, h3Outfit, h3Pieces, h3Whole, h3Stack, h3Body, h3Weapon, h3Clip, drawPlayer3D, TD, PIECES, MAPROT, MV, mapPt, drawNpc3D, finishCraft, interactExtra, monStrike, pctText, petTick, petSpot, PETNAV, PET_NAV, stairFollowers, worldTick, scoreList, scorePick, skipGT: d => { GT += d; }, KEEN, keenTick, keenOn, skillUse, npName, disguiseEnd, disguiseWear, disguiseShownName, disguiseShownLook, lawFace };   // SBX-6: disguise kits (tests/magery-smoke/disguise.js)
window.__SF.envArt = () => ({ got: Object.keys(ENVI).length, all: Object.keys(ENV_ATLAS).length, fail: ENVI_FAIL.slice() });   // tests/web-pack
window.__SF.mktPurse = mktPurse;   // tests: the keeper's market purse (SBX-3 work orders smoke)
Object.assign(window.__SF, { newTip, newFight, tipSpell, drillAbout, autoOwed, owAutoPay, questTidy, thiefBody });   // tests: the newcomer's line and what belongs to an errand (tests/world-smoke/guidance.py)
Object.assign(window.__SF, { drawBlood, drawHeroCorpse, corpseIsPerson, drawFigure3D });   // tests: corpses (src/corpses.js)
window.__SF.petGrowDev = { petGrow, petGrowFight, loreUse };   // tests: pets that grow (SK.PET_GROW, tests/pet-smoke)
Object.assign(window.__SF, { RL, RLG, rlDev, rlTick, rlGrid, rlPlan, rlNews, rlBardPos, rlEncStart, rlTownName, rlNearestTown });   // Living World part 2 (src/roadlife.js)
Object.assign(window.__SF, { SHOPS, MYP, ABL, mypSellRate, mypRepair, mypPopulate, VFX, WFX, FEEL });   
Object.assign(window.__SF, { ACT, dropPile, lootGuard, ghostBody, playerDies, resurrect, finishSkin, skin, tameStart, rmEnt, addEnt });   // loot/carve guards (v0.106), for the browser suites   // Mynoc's people (src/mynoc-people.js)
Object.assign(window.__SF, { CEMETERIES, CEM_LOG, CEM_SPAWNS, CEM_LOOT, CEM_LICH_DELAY, cemAt, cemLoot, cemZoneAt, killMon, ecoNight, ENV_SPR }); Object.defineProperty(window.__SF, 'CEMK', { get: () => CEMK });   // town cemeteries (src/cemeteries.js)   // Mynoc's people (src/mynoc-people.js)
Object.assign(window.__SF, { TIER, TIER_DOZE, tierStep, tierBusy, tierInspect, tierMeasure, ECO_POP, ecoRestore, ecoSpawnKeys, ecoLoad });   // Living World phase 6 (src/tiers.js, src/ecology.js)
Object.defineProperties(window.__SF, { PICKT: { get: () => PICKT }, TRACKS: { get: () => TRACKS }, TRACKUI: { get: () => TRACKUI } });   // live views (Object.assign would copy a getter's value)
Object.defineProperties(window.__SF, { WAYR: { get: () => WAYR }, PANEL: { get: () => PANEL }, SIGN: { get: () => SIGN }, arrowWay: { get: () => arrowWay }, arrowVia: { get: () => arrowVia }, nearDoor: { get: () => nearDoor }, doorTapNear: { get: () => doorTapNear }, nothingHere: { get: () => nothingHere }, wayRound: { get: () => wayRound }, wayDoorShut: { get: () => wayDoorShut }, ghKeeps: { get: () => ghKeeps }, wmGoal: { get: () => wmGoal } });   // arrow-way and door helpers (tests/world-smoke/arrow_way.py)
Object.assign(window.__SF, { skillCheck, skillUse, noteLearn, SKUI, SKLOG, useAbility, ABIL, TASKS, pickTap, tameStart, loreUse, vetStart, feedPet, peaceUse, enticeUse, discordUse, reviveStart, freeSpirit, fighter, provokeStart, provokeUse, stealStart, npcPack, npcPacksSave, NPCPACK, poisonApply, lockUse, untrapUse, stealthUse, hide, finishHide, reveal, trackStart, trackFollow, magicStrike, petLoyaltyTick, petCommand, evalUse, meditate, playMusic, tamedPets, chestTrapRoll, itemSkill, eat, CHESTS, cdLeft, onPlayerMoved, begUse, campUse, lightKindling, makeCamp, forensicUse, herdPick, herdUse, snoopUse, spiritUse, digUse, treasureUp, newTreasureMap, tmapFault, magicLoot, CAMPS, ITEM_SKILL, ghostSpeech, killMon, MG: SF.MAGERY });
