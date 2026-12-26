'use strict';
/* Shardfall game-rules adapter (server side) — loads the game's own pure rules modules from src/ (the same files build.sh puts
   into the browser game) and exposes the few operations the server needs. No rule is re-implemented here:
     - creation validation is SF.CREATION.validate (80 stat points 10–60, three skills totalling 100, max 50, five towns,
       appearance allowlists, the name policy),
     - the starting progression is SF.CREATION.progression, the kit is SF.CREATION.kit + SF.CREATION.applyKit,
     - vitals are SF.maxHp / maxStam / maxMana, slots are SF.EQ.SLOT_IDS.
   The modules are evaluated once, in one isolated vm context, exactly as tests/creation.test.js evaluates them from the build.
   They are pure (no DOM, no network); src/rules.js holds a module-level item uid counter, which only numbers items while a
   character is being assembled — every persisted item gets a server-owned UUID from the database. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src');
// load order is build.sh's: rules → procs → skills → magery → equipment → stats → creation → dyebooks → disguise → boards → workorders → furniture → alchemy → textiles → lookdeeds → pricing → deeds
const MODULES = ['rules.js', 'procs.js', 'skills.js', 'magery.js', 'equipment.js', 'stats.js', 'creation.js', 'dyebooks.js', 'disguise.js', 'boards.js', 'workorders.js', 'furniture.js', 'alchemy.js', 'textiles.js', 'lookdeeds.js', 'pricing.js', 'deeds.js'];

let cached = null;
function load(srcDir) {
  if (cached && !srcDir) return cached;
  const dir = srcDir || SRC;
  const ctx = vm.createContext({ console, Math, Date, JSON, Object, Array, Number, String, Set, Map, WeakMap, Symbol, Error, TypeError, RangeError });
  ctx.globalThis = ctx;
  for (const f of MODULES) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const code = raw.replace(/^\s*<script>\s*/, '').replace(/<\/script>\s*$/, '');
    // rules.js exports through module.exports when it sees one; give it a module so SF is captured, then publish it globally
    const mod = { exports: {} };
    ctx.module = f === 'rules.js' ? mod : undefined;
    vm.runInContext(code, ctx, { filename: 'src/' + f });
    if (f === 'rules.js') ctx.SF = mod.exports;
  }
  delete ctx.module;
  const SF = ctx.SF;
  if (SF && typeof SF.addDeeds === 'function') SF.addDeeds(require('./housing.js'));   // MP-08h-02: the house deeds and the surveyor's rod (in the browser shared/housing.js calls it)
  /* UOR-6: ship deeds (shared/ships.js), registered exactly as the game's src/ships.js does (the client module is not loaded here) */
  for (const d of require('./ships.js').ITEMS()) { SF.ITEMS[d.id] = { id: d.id, n: d.n, kg: d.kg, cat: 'deed', trade: true, nosell: true, shipKind: d.shipKind }; SF.PRICES[d.id] = d.price; }
  if (!SF || !SF.CREATION || !SF.EQ || !SF.SK || !SF.STATS || !SF.MAGERY) throw new Error('game rules did not load');
  SF.SK.addInscription();   // the Inscription recipes, as the game adds them at load (src/game.js) and world.ts does; CRAFT-16a: so the scrolls' and the rune tome's reference prices (src/pricing.js) are the build's from the start
  const api = makeApi(SF);
  if (!srcDir) cached = api;
  return api;
}

function makeApi(SF) {
  const CR = SF.CREATION, EQ = SF.EQ;
  const RULES_VERSION = { creation: CR.VERSION, skills: SF.SK.MIGRATION, equipment: EQ.MIGRATION, combat: SF.COMBAT_MIGRATION };
  const ITEM_PROP_DENY = new Set(['uid', 'id', 'qty', '__proto__', 'constructor', 'prototype']);

  /* the canonical name key: what names are unique by within a realm (case-insensitive, spaces collapsed, NFC) */
  const nameKey = name => CR.cleanName(name).normalize('NFC').toLocaleLowerCase('en');

  /* validateCreation(payload) → SF.CREATION.validate's result. The payload is untrusted: only the creation choices are read
     (name, look, str, dex, int, skills, town). Anything else the client sends — gold, items, skill values, stats above the
     creation rules — is not part of the creation payload and is never read. */
  function validateCreation(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return CR.validate(null);
    const p = { name: payload.name, look: payload.look, str: payload.str, dex: payload.dex, int: payload.int, skills: payload.skills, town: payload.town };
    const out = CR.validate(p);
    const why = !out.field.name.length ? nameRefusal(p.name) : null;   // PL-05-02: online names others will read
    if (why) { out.field.name.push(why); out.errors.unshift(why); out.ok = false; out.value = null; }
    return out;
  }
  /* PL-05-02: an online character's name may not pass for staff or the king (Game Master, GM, Admin, Lord Scottish…), nor mix
     Latin letters with Cyrillic or Greek look-alikes ("Аsmax" with a Cyrillic А) to pass for another player. Names already
     taken are not touched; this is checked when a character is made. */
  const RESERVED_NAME = /(^|[\s'-])(gm|game ?master|gamemaster|admin|administrator|moderator|staff|seer|counselor|scottish)($|[\s'-])/i;
  function nameRefusal(name) {
    const n = String(name || '').normalize('NFKC');
    if (RESERVED_NAME.test(n)) return 'That name belongs to the realm\'s staff or its king. Choose another.';
    const latin = /\p{Script=Latin}/u.test(n), other = /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(n);
    if (latin && other) return 'A name may not mix Latin letters with Cyrillic or Greek ones. Choose another.';
    return null;
  }

  /* itemRecord(it) → { item_def, qty, props } for an item made by the rules (props: every other field, JSON-clean) */
  function itemRecord(it) {
    const props = {};
    for (const k of Object.keys(it)) if (!ITEM_PROP_DENY.has(k)) props[k] = it[k];
    return { item_def: it.id, qty: it.qty || 1, props: JSON.parse(JSON.stringify(props)) };
  }

  /* buildCharacter(value) → the complete initial state for a validated creation (value = validateCreation(p).value).
     Server-generated: progression, starter kit, vitals, spawn. Returns plain JSON-safe data plus the item records. */
  function buildCharacter(v) {
    const prog = CR.progression({ str: v.str, dex: v.dex, int: v.int, skills: v.skills });
    const equip = {}; for (const s of EQ.SLOT_IDS) equip[s] = null;
    const ch = { kind: 'player', name: v.name, str: prog.str, dex: prog.dex, int: prog.int, skills: prog.skills, statLocks: prog.statLocks,
      pack: SF.newContainer('pack', 'p1'), bank: SF.newContainer('bank', 'p1'), equip, look: Object.assign({}, v.look), hotbar: [null, null, null, null] };
    const manifest = CR.kit(v);
    const kit = CR.applyKit(ch, manifest);
    const town = CR.TOWN[v.town];
    // Saltmarsh Quay has a fixed, verified spawn. The other towns spawn beside their shrine, whose tile is placed by the game's
    // world generation (not yet run on the server): the position keeps the town and shrine until server-owned movement lands.
    const position = v.town === 'quay' ? { map: 'anniabreen', town: 'quay', x: 92.5, y: 304.5 } : { map: 'anniabreen', town: v.town, shrine: town.shrine, x: null, y: null };
    const items = [];
    let pos = 0;
    for (const s of EQ.SLOT_IDS) { const it = ch.equip[s]; if (it) items.push(Object.assign({ container: 'equip', slot: s, position: 0 }, itemRecord(it))); }
    for (const it of ch.pack.items) items.push(Object.assign({ container: 'pack', slot: null, position: pos++ }, itemRecord(it)));
    return {
      name: v.name, nameKey: nameKey(v.name), body: v.look.body, appearance: Object.assign({}, v.look),
      str: prog.str, dex: prog.dex, int: prog.int, statLocks: prog.statLocks, skills: JSON.parse(JSON.stringify(prog.skills)),
      template: v.template, startingTown: v.town, boundShrine: town.shrine,
      hp: SF.maxHp(ch), stam: SF.maxStam(ch), mana: SF.maxMana(ch),
      position, hotbar: ch.hotbar.slice(), spells: manifest.spells.slice(), kitNotes: manifest.notes.slice(), kit,
      rulesVersion: Object.assign({}, RULES_VERSION), items };
  }

  /* checkStoredItem(row) → null when an item record read back from the database still fits the rules (a known item id, a
     whole positive quantity, a single unit for anything that does not stack, a real equipment slot that the item goes in),
     else the reason. MP-02-05: a row that fails is quarantined when its character is loaded for play, never played. */
  function checkStoredItem(row) {
    const d = Object.prototype.hasOwnProperty.call(SF.ITEMS, row.item_def) ? SF.ITEMS[row.item_def] : null; if (!d) return 'unknown item';   // never 'constructor' and the like
    if (!Number.isSafeInteger(row.qty) || row.qty < 1) return 'bad quantity';
    if (!d.stack && row.qty !== 1) return 'stacked non-stackable';
    if (row.container === 'equip' && !EQ.SLOT[row.slot]) return 'bad slot';
    if (row.container === 'equip' && d.slot !== row.slot) return 'wrong slot';
    const p = row.props && typeof row.props === 'object' ? row.props : null;   // CRAFT-03: the shape of quality, mark and uses
    if (p) {
      { const h = SF.RARES.DROPS.hueFault({ id: row.item_def, rhue: p.rhue, dye: p.dye, nodye: p.nodye }); if (h) return h; }   // a rare colour: a known one, on cloth, with its own dye
      { const h = SF.RARES.DROPS.foundFault({ id: row.item_def, rhue: p.rhue, found: p.found }); if (h) return h; }   // who found it: only on a very rare or ultra rare item, in its own shape
      { const h = SF.BLESS.fault({ id: row.item_def, blessed: p.blessed, magic: p.magic, charm: p.charm }); if (h) return h; }   // a blessing: only on clothing
      if (p.quality !== undefined && !Object.prototype.hasOwnProperty.call(SF.QUALITY_SET, p.quality)) return 'bad quality';
      if (p.material !== undefined && d.furn && !(typeof p.material === 'string' && Object.prototype.hasOwnProperty.call(SF.WOOD, p.material))) return 'bad material';   // CRAFT-07: furniture is made of a wood
      if (p.maker !== undefined && (typeof p.maker !== 'string' || !p.maker || p.maker.length > 40)) return 'bad maker';
      if (p.maxu !== undefined && !(Number.isFinite(p.maxu) && p.maxu >= 1 && p.maxu <= 1000)) return 'bad uses';
      if (row.item_def === SF.ALCH.KEG) { const k = SF.ALCH.kegShape(p); if (k) return k; }   // CRAFT-09: a keg holds one kind, 1-100
      if (SF.WORK_TOOLS[row.item_def] && p.uses !== undefined && !(Number.isFinite(p.uses) && p.uses >= 0 && p.uses <= (p.maxu || (p.fine ? SF.TOOL_LEGACY_FINE : SF.TOOL_USES)))) return 'bad uses';
      if (p.material !== undefined && SF.WORK_TOOLS[row.item_def] && !(typeof p.material === 'string' && Object.prototype.hasOwnProperty.call(SF.MAT, p.material))) return 'bad material';
    }
    return null;
  }

  /* characterFromRows(row, items) — a rules-shaped character (str / dex / int, skills, equip, pack, bank) rebuilt from the
     database, for the shared rules that need one (stamina, carrying weight, armour speed). Items come back as the rules' own
     item objects ({ id, qty, …props }), each tagged with its server UUID. */
  function characterFromRows(r, items) {
    const equip = {}; for (const sl of EQ.SLOT_IDS) equip[sl] = null;
    const pack = SF.newContainer('pack', 'p1'), bank = SF.newContainer('bank', 'p1');
    for (const it of items || []) {
      const o = Object.assign({}, it.props || {}, { id: it.item_def, qty: it.qty, sid: it.id });
      if (it.container === 'equip' && EQ.SLOT[it.slot]) equip[it.slot] = o; else if (it.container === 'bank') bank.items.push(o); else pack.items.push(o);
    }
    return { kind: 'player', name: r.name, str: r.str, dex: r.dex, int: r.int, skills: r.skills, statLocks: r.stat_locks, equip, pack, bank, look: r.appearance, ghost: false };
  }

  /* public creation options for the client (allowlists the server will accept) */
  const creationOptions = () => ({ statPoints: SF.CREATE_STATS, statMin: SF.CREATE_STAT_MIN, statMax: SF.CREATE_STAT_MAX, skillPoints: SF.CREATE_SKILLS,
    skillMax: SF.CREATE_SKILL_MAX, skillSlots: SF.CREATE_SKILL_SLOTS, creatable: CR.CREATABLE.slice(), towns: CR.TOWNS.map(t => ({ id: t.id, name: t.n })),
    nameMin: CR.NAME_MIN, nameMax: CR.NAME_MAX });

  return { SF, RULES_VERSION, nameKey, validateCreation, buildCharacter, checkStoredItem, creationOptions, characterFromRows,
    itemName: id => (SF.ITEMS[id] ? SF.itemName({ id }) : id), townName: id => (CR.TOWN[id] ? CR.TOWN[id].n : id), title: ch => CR.title(ch) };
}

/* loadSim() — the world simulation core (src/world.js, SIM): pure, no DOM, no timers, no Math.random. The server uses its world
   clock, light, factions, perception and seeded random streams for the creatures (Server Creatures v1), so a creature online
   reads the time of day, sees and decides by the same rules as offline. */
let simCached = null;
function loadSim(srcDir) {
  if (simCached && !srcDir) return simCached;
  const raw = fs.readFileSync(path.join(srcDir || SRC, 'world.js'), 'utf8');
  const code = raw.replace(/^\s*<script>\s*/, '').replace(/<\/script>\s*$/, '');
  const mod = { exports: {} };
  const ctx = vm.createContext({ console, Math, JSON, Object, Array, Number, String, Set, Map, WeakMap, Symbol, Error, TypeError, RangeError, Uint32Array, Int32Array, Float64Array, module: mod, SF_LAW: require('./law.js') });   // the law core (shared/law.js) SIM.newLaw uses
  ctx.globalThis = ctx;
  vm.runInContext(code, ctx, { filename: 'src/world.js' });
  const SIM = mod.exports;
  for (const k of ['newClock', 'lightAt', 'activityOf', 'senseRange', 'detect', 'newFactions', 'FACTION_RULES', 'stream', 'newIds', 'packCreatures', 'unpackCreatures', 'newCamp', 'PATROL_CFG', 'huntGrounds', 'pickGround', 'resolveEncounter', 'scheduleAt', 'newSearch', 'smoothPath', 'newShop', 'mktTouch', 'mktBuy', 'mktSellMul', 'mktRows', 'mktLoad', 'traderCargo']) if (!SIM[k]) throw new Error('src/world.js: SIM.' + k + ' missing');
  if (!srcDir) simCached = SIM;
  return SIM;
}

module.exports = { load, loadSim };
