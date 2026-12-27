/* ---------- the action catalogue (controls programme stage C6, docs/design/CONTROLS_PROGRAMME.md; coverage matrix in
   docs/controls/ACTION_COVERAGE.md) ----------
   Every meaningful active thing a character can do, as one registry entry: a stable id (the key-binding id, `act:…`, `ui:…` or
   `spell:…`), the hotbar entry that puts it on the bar ({ k: 'act' | 'item' | 'spell', id }, what the server's hotbar takes), a
   name, a category (the Controls panel's), an icon from the game's own art (a spell sign, a backpack icon; a lettered disc where
   no art exists yet), a description, what it targets, its kind (direct, targeted, station, gather, window, contextual) and why it
   cannot be used right now. Actions that already existed (abilities, spells, the fixed keys) keep their own code paths; this
   file only describes them. The new ones (crafting at a station, gathering, smelting, consumables, pet commands, more windows,
   cancel cast) run through the same functions the buttons and Interact already use: offline the game's own, online only the
   server's commands (owGatherAt, owUse, owPetCmd, the crafting window whose Make asks the server). Nothing here adds a rule.
   Passive skills (weapon skills, Tactics, Parrying, Resisting Spells, Magery itself) stay passive: they have no entry.
   Hooks (all late-bound, so this file can sit anywhere after src/keys.js): kbDefs (the catalogue's actions become bindable),
   inputOffline / inputOnline (a key, a pad button), useEntry / owRunEntry (a hotbar slot), and abInfo when the bottom bar
   (src/actionbar.js) is in the build (names, descriptions and icons for the new entries). */
const ACTC = { list: null, byId: new Map(), byBar: new Map(), sig: '' };
const ACT_CATS = ['Combat', 'Targeting', 'Magery', 'Skills', 'Equipment', 'Consumables', 'Crafting', 'Gathering', 'Pets', 'Mounts', 'Interaction', 'Interface'];
/* skills that are only ever used through something else: never a Use entry (owner rule: passives and procs stay passive) */
const ACT_PASSIVE = { parrying: 'raised by blocking with a shield', tactics: 'raised by fighting', archery: 'used by firing a bow', swordsmanship: 'used by swinging a blade',
  macefighting: 'used by swinging a mace', fencing: 'used by thrusting a fencing weapon', wrestling: 'used by fighting bare-handed', resistingspells: 'raised by being hit by spells' };
/* abilities (game.js ABIL and the hide / track / meditate built-ins): category, target and kind */
const ACT_ABIL = {
  bandother: ['Consumables', 'the selected ally, player ghost or pet', 'targeted', 'Bandage someone you have selected. Never picks a stranger by itself.'],
  anatomy: ['Skills', 'the selected creature or person', 'targeted', 'Judge the strength and dexterity of what you have selected.'],
  evalint: ['Skills', 'a creature or person (pick)', 'targeted', 'Judge the mind of a creature or person.'],
  hide: ['Skills', 'none', 'direct', 'Try to hide from sight.'], stealth: ['Skills', 'none', 'direct', 'While hidden, move a few steps unseen (80 Hiding).'],
  detect: ['Skills', 'around you', 'direct', 'Search for hidden people and traps around you.'], track: ['Skills', 'none', 'window', 'Look for creatures and people nearby.'],
  meditate: ['Magery', 'none', 'direct', 'Sit still and recover mana.'], tame: ['Skills', 'a creature (pick)', 'targeted', 'Tame the creature you pick.'],
  lore: ['Skills', 'a creature (pick)', 'targeted', 'Study a creature: health, stats, diet, taming.'], vet: ['Pets', 'one of your pets (pick)', 'targeted', 'Bandage a pet (Veterinary).'],
  feed: ['Pets', 'one of your pets (pick)', 'targeted', 'Feed a pet from your backpack.'], herd: ['Skills', 'a creature (pick)', 'targeted', 'Herd an animal with a shepherd\'s crook.'],
  play: ['Skills', 'none', 'direct', 'Play your instrument (Musicianship).'], peace: ['Skills', 'around you', 'direct', 'Calm the creatures around you (Peacemaking).'],
  entice: ['Skills', 'a creature (pick)', 'targeted', 'Lure a creature toward you (Enticement).'], discordance: ['Skills', 'a creature (pick)', 'targeted', 'Unsettle a creature (Discordance).'],
  provoke: ['Skills', 'two creatures (pick)', 'targeted', 'Turn one creature on another (Provocation).'], callpet: ['Pets', 'your bonded pet\'s spirit', 'direct', 'Call a bonded pet back with a bandage.'],
  freepet: ['Pets', 'your bonded pet\'s spirit', 'direct', 'Let a bonded pet\'s spirit go.'], snoop: ['Skills', 'the selected person or creature', 'targeted', 'Look into someone\'s pack (Snooping).'],
  steal: ['Skills', 'a person or creature (pick)', 'targeted', 'Steal from someone (Stealing). A crime.'], poison: ['Skills', 'your weapon or food (window)', 'window', 'Apply poison to a weapon or food.'],
  picklock: ['Skills', 'a locked chest or door beside you', 'contextual', 'Pick the lock beside you.'], untrap: ['Skills', 'a trapped chest beside you', 'contextual', 'Disarm the trap beside you.'],
  beg: ['Skills', 'the selected person', 'targeted', 'Beg for coins.'], camp: ['Skills', 'kindling in your backpack', 'direct', 'Light a campfire.'],
  forensic: ['Skills', 'remains (pick)', 'targeted', 'Find out who killed someone.'], spirit: ['Skills', 'none', 'direct', 'Hear the dead (Spirit Speak).'],
  armslore: ['Skills', 'a weapon or armour (pick)', 'targeted', 'Judge a weapon or a piece of armour.'], itemid: ['Skills', 'an item (pick)', 'targeted', 'Identify an item.'],
  taste: ['Skills', 'food or a potion (pick)', 'targeted', 'Taste for poison.'], trap: ['Skills', 'the ground where you stand', 'direct', 'Set a tinker\'s snare.'],
  dig: ['Interaction', 'your decoded treasure map', 'contextual', 'Dig for treasure at the spot your map shows.'],
  draw: ['Crafting', 'none', 'window', 'Draw maps (Cartography) where you stand.'], scribe: ['Crafting', 'none', 'window', 'Write scrolls (Inscription) where you stand.'],
};
const ACT_FIXED = [   // the actions keys.js already runs: described here, their code stays there
  ['act:arm', 'Attack (arm your swings)', 'Combat', 'the selected creature or person', 'direct', 'Arm your swings at what you have selected (from the combat stance). Space: while a bar action (a held spell, a skill such as Animal Taming) waits for its target, Space uses it on your selection instead.'],
  ['act:war', 'War / Peace', 'Combat', 'none', 'direct', 'Switch between the peace and the combat stance.'],
  ['act:cycle', 'Next hostile', 'Targeting', 'none', 'direct', 'Select the next hostile near you: creatures, and anyone attacking you or a criminal. Townsfolk and other players are under Next person. Never attacks or releases a spell.'],
  ['act:interact', 'Interact (talk, gather, loot, doors, stations)', 'Interaction', 'what is beside you', 'contextual', 'Do the obvious thing with what is beside you.'],
  ['act:firstaid', 'Bandage yourself', 'Consumables', 'yourself', 'direct', 'Bandage yourself. Needs a bandage.'],
  ['act:ride', 'Mount or dismount', 'Mounts', 'your horse', 'direct', 'Mount your horse, or get down.'],
];
/* windows: the ui: ids keys.js opens (KB_UIOPEN gets the new ones); on the bar they are act:ui_<name> */
const ACT_WIN = [['character', 'Character (paper doll)', 'Interface'], ['bag', 'Backpack', 'Interface'], ['journal', 'Journal and quests', 'Interface'], ['spells', 'Spellbook', 'Magery'],
  ['skills', 'Skills', 'Interface'], ['map', 'World map', 'Interface'], ['menu', 'Options', 'Interface'], ['log', 'Event log', 'Interface'], ['abilities', 'Abilities list', 'Interface'],
  ['help', 'How to play', 'Interface'], ['keys', 'Controls (key bindings)', 'Interface']];
for (const w of ['abilities', 'help', 'keys']) KB_UIOPEN['ui:' + w] = w;
/* gathering: what Interact does, for one skill only (never another node kind) */
const ACT_GATHER = [['mining', 'Mine', 'pickaxe', 'rock face'], ['lumberjacking', 'Chop wood', 'hatchet', 'tree'], ['fishing', 'Fish', 'rod', 'water'], ['forage', 'Forage for reagents', null, 'reagent plant']];
/* crafting at a station: the crafting window the station opens, on this skill's recipes */
const ACT_CRAFT = [['blacksmithy', 'Blacksmithy', 'tongs'], ['tailoring', 'Tailoring', 'sewkit'], ['carpentry', 'Carpentry', 'knife'], ['bowcraft', 'Bowcraft and Fletching', 'knife'],
  ['tinkering', 'Tinkering', 'tongs'], ['alchemy', 'Alchemy', 'vial'], ['cooking', 'Cooking', 'cookedmeat']];
const ACT_STN_N = { forge: 'a forge', anvil: 'an anvil', bench: 'a workbench', still: 'an alchemy still', fire: 'a cooking fire', spin: 'a spinning wheel', loom: 'a loom' };
/* the tamer's orders (controls C14, the Pets window src/petwin.js; meanings in shared/petorders.js): [id suffix, name, what it does, order].
   act:pet_attack and act:pet_dismiss keep their ids from C6 (saved keys, bar slots and pad positions still point at them): they are the
   window's All Kill and Release. Guard and Stop are new orders, offline and on the server. */
const ACT_PETS = [['attack', 'Pets: all kill (attack my selection)', 'Your pets (or the selected one) attack what you have selected. The PvP law judges it as yours.', 'attack'],
  ['guard', 'Pets: all guard me', 'Your pets (or the selected one) follow you and go for whoever attacks you.', 'guard'],
  ['follow', 'Pets: all follow me', 'Your pets (or the selected one) follow you.', 'follow'], ['stay', 'Pets: all stay', 'Your pets (or the selected one) stay where they are.', 'stay'],
  ['stop', 'Pets: all stop (peace)', 'Your pets (or the selected one) stop fighting and stand passive until your next order.', 'halt'],
  ['dismiss', 'Pets: release the selected pet', 'Release the selected pet into the wild: press twice. It is gone for good.', 'dismiss']];
const actNoOnline = what => { if (typeof inputNo === 'function') return inputNo(what); log(what + ' is not available online yet.', '#ffb070'); };
const actGhost = () => { if (P.ghost) { log('Ghosts cannot do that.', '#ffb070'); return true; } return false; };
const actHas = id => typeof findTool === 'function' ? !!findTool(id) : SF.count(P.pack, id) > 0;
/* ---- gathering ---- */
function actGatherNode(skill) {
  const reach = n => Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y) <= (skill === 'fishing' ? 8 : 2), sel = P.sel;
  if (sel && sel.kind === 'node' && sel.skill === skill && reach(sel)) return sel;
  if (skill !== 'fishing') { for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const n = nodeAt(Math.floor(P.x) + dx, Math.floor(P.y) + dy); if (n && n.skill === skill && reach(n)) return n; } return null; }
  for (let r = 1; r <= 7; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = Math.floor(P.x + Math.cos(a) * r), y = Math.floor(P.y + Math.sin(a) * r); if (tAt(x, y) === T.WA) return { kind: 'node', x, y, t: T.WA, skill: 'fishing', name: 'fishing water' }; }
  return null;
}
function actGather(skill) {
  if (actGhost()) return; const g = ACT_GATHER.find(x => x[0] === skill);
  if (ONW && !ONW.gather) return actNoOnline(g[1]);
  if (g[2] && !actHas(g[2])) return log('You need a ' + SF.ITEMS[g[2]].n.toLowerCase() + ' to ' + g[1].toLowerCase() + '.', '#ffb070');
  const n = actGatherNode(skill); if (!n) return log('No ' + g[3] + ' within reach. Walk next to one' + (skill === 'fishing' ? ' (water within 7 m).' : '.'), '#ffb070');
  P.sel = n; return ONW ? owGatherAt(n) : startGather(n);
}
/* ---- crafting: the station's window, on this skill's recipes; the window's Make is what crafts (server online) ---- */
function actStations(skill) { const s = new Set(); for (const r of SF.RECIPES) if (r.skill === skill && r.station !== 'any') s.add(r.station); return [...s]; }
function actCraft(skill, name, tool) {
  if (P.ghost) return log('Ghosts cannot craft.', '#ffb070');
  if (ONW && !ONW.craft) return actNoOnline(name);
  const kinds = actStations(skill), st = nearestStation(kinds);
  if (!st) {
    if (typeof fnStationRefused === 'function' && fnStationRefused(kinds)) return;   // SBX-1b: someone else's house station says why
    const need = tool && SF.ITEMS[tool] && !actHas(tool) && skill !== 'cooking' && skill !== 'alchemy' ? ' You will also need ' + (tool === 'tongs' ? '' : 'a ') + SF.ITEMS[tool].n.toLowerCase() + '.' : '';
    return log(name + ' is done at ' + kinds.map(k => ACT_STN_N[k] || k).join(' or ') + '. Walk next to one.' + need, '#ffb070');
  }
  openCraft(st.k, !!st.home);
  const fam = FAMILY[st.k] || [st.k], r = SF.RECIPES.find(q => q.skill === skill && fam.includes(q.station) && (!FAMILY_SKILL[st.k] || q.skill === FAMILY_SKILL[st.k]));
  if (r && CUI) { CUI.cat = recipeCat(r); CUI.rid = null; renderPanel(true); }
}
/* ---- consumables: one from the backpack (online the server picks it and decides) ---- */
function actConsume(id) {
  if (!SF.ITEMS[id]) return;
  if (ONW) return ONW.items ? owUse(id) : actNoOnline('Using items');
  return useEntry({ k: 'item', id });
}
function actPet(c, one) { if (!actPetsHere()) return log('You have no pets here.', '#ffb070'); if (ONW) return ONW.pets ? owPetCmd(c, one) : actNoOnline('Pet commands'); return petCommand(c, one); }   // one: a pet of yours (the Pets window's row, controls C14)
const actPetsHere = () => ents.some(e => e.kind === 'pet' && !e.gone && !e.foreign && !(e.summon && e.summon.wild));
/* ---- building the catalogue (once per character; cheap to rebuild) ---- */
function actAdd(o) { if (ACTC.byId.has(o.id)) return; o.bar = o.bar || null; ACTC.list.push(o); ACTC.byId.set(o.id, o); if (o.bar) ACTC.byBar.set(o.bar.k + ':' + o.bar.id, o); }
function actBuild() {
  ACTC.list = []; ACTC.byId = new Map(); ACTC.byBar = new Map();
  for (const [id, n, cat, tgt, kind, desc] of ACT_FIXED) actAdd({ id, n, cat, tgt, kind, desc, icon: { glyph: n }, bar: { k: 'act', id: id.slice(4) === 'firstaid' ? 'firstaid' : id.slice(4) }, own: false });
  if (typeof TGT_DEFS !== 'undefined') for (const [id, n] of TGT_DEFS) actAdd({ id, n, cat: 'Targeting', tgt: 'selection and history', kind: 'direct', desc: n + '. Selecting never attacks or releases a spell by itself (src/targeting.js).', icon: { glyph: n }, bar: { k: 'act', id: 'tgt_' + id.slice(4) }, own: false, targ: true });   // stage C8 + C9
  for (const [w, n, cat] of ACT_WIN) actAdd({ id: 'ui:' + w, n, cat, tgt: 'none', kind: 'window', desc: 'Open or close the ' + n.toLowerCase().replace(/ \(.*\)/, '') + ' window.', icon: { glyph: n }, bar: { k: 'act', id: 'ui_' + w }, own: false, win: w });
  const abilIds = (typeof ABIL_LIST !== 'undefined' ? ABIL_LIST.map(a => a[0]) : []).concat(Object.keys(ACT_ABIL)).filter((v, i, a) => a.indexOf(v) === i);
  for (const a of abilIds) {
    if (!(ABIL[a] || ['hide', 'track', 'meditate'].includes(a))) continue; const m = ACT_ABIL[a] || ['Skills', 'none', 'direct', ''];
    const ln = (typeof ABIL_LIST !== 'undefined' && ABIL_LIST.find(x => x[0] === a)) || null, n = ABIL[a] ? ABIL[a].n : ln ? ln[1].replace(/ \(.*\)$/, '') : cap1(a);
    actAdd({ id: 'act:' + a, n, cat: m[0], tgt: m[1], kind: m[2], desc: m[3], icon: { glyph: n }, bar: { k: 'act', id: a }, own: ['draw', 'scribe', 'poison'].includes(a), abil: a, cd: ABIL[a] && ABIL[a].cd });
  }
  actAdd({ id: 'act:spell_cancel', n: 'Cancel or let go of the spell', cat: 'Magery', tgt: 'none', kind: 'direct', desc: 'Stop preparing, or let a held spell go unreleased (Escape does the same).', icon: { glyph: 'Cancel spell' }, bar: { k: 'act', id: 'spell_cancel' }, own: true, run: () => cancelCast() });
  for (const sp of (typeof MG !== 'undefined' ? MG.SPELLS : [])) if (!sp.legacy) actAdd({ id: 'spell:' + sp.id, n: sp.n, cat: 'Magery', tgt: sp.tgt || sp.target || 'none', kind: sp.tgt && sp.tgt !== 'self' && sp.tgt !== 'none' ? 'targeted' : 'direct', desc: (sp.desc || '') + (sp.circle ? ' Circle ' + sp.circle + ', ' + sp.mp + ' mana.' : ''), icon: { spell: sp.id }, bar: { k: 'spell', id: sp.id }, own: false, spell: sp.id });
  const cons = Object.keys(SF.ITEMS).filter(id => SF.CONSUMABLES[id] || SF.ITEMS[id].use === 'eat');
  for (const id of cons) actAdd({ id: 'act:use_' + id, n: (SF.ITEMS[id].use === 'eat' ? 'Eat: ' : 'Use: ') + SF.ITEMS[id].n, cat: 'Consumables', tgt: 'yourself', kind: 'direct', desc: SF.CONSUMABLES[id] ? 'Drink or use one ' + SF.ITEMS[id].n.toLowerCase() + ' from your backpack (shares its family\'s timer).' : 'Eat one ' + SF.ITEMS[id].n.toLowerCase() + ' from your backpack.', icon: { item: id }, bar: { k: 'item', id }, own: true, item: id, run: () => actConsume(id) });
  for (const [sk, n, tool] of ACT_CRAFT) actAdd({ id: 'act:craft_' + sk, n, cat: 'Crafting', tgt: 'a station beside you', kind: 'station', desc: 'Open the ' + n + ' recipes at ' + actStations(sk).map(k => ACT_STN_N[k] || k).join(' or ') + ' beside you. Making still checks tools, materials and skill.', icon: { item: tool }, bar: { k: 'act', id: 'craft_' + sk }, own: true, skill: sk, run: () => actCraft(sk, n, tool) });
  actAdd({ id: 'act:smelt', n: 'Smelt ore', cat: 'Crafting', tgt: 'a forge beside you', kind: 'station', desc: 'Open the forge\'s smelting recipes (Mining).', icon: { item: 'ore' in SF.ITEMS ? 'ore' : 'pickaxe' }, bar: { k: 'act', id: 'smelt' }, own: true, skill: 'mining', run: () => actCraft('mining', 'Smelting', null) });
  for (const [sk, n, tool, what] of ACT_GATHER) actAdd({ id: 'act:gather_' + sk, n, cat: 'Gathering', tgt: 'the nearest ' + what + ' (or the selected one)', kind: 'gather', desc: n + ': the nearest ' + what + ' in reach' + (tool ? ', with a ' + SF.ITEMS[tool].n.toLowerCase() : '') + '.', icon: tool ? { item: tool } : { glyph: n }, bar: { k: 'act', id: 'gather_' + sk }, own: true, skill: sk, run: () => actGather(sk) });
  for (const [c, n, desc, o] of ACT_PETS) actAdd({ id: 'act:pet_' + c, n, cat: 'Pets', tgt: c === 'attack' ? 'your selection' : 'your pets', kind: c === 'attack' ? 'targeted' : 'direct', desc, icon: { glyph: n.replace('Pets: ', '').replace(/ \(.*\)$/, '') }, bar: { k: 'act', id: 'pet_' + c }, own: true, pet: o, run: () => actPet(o) });
  actAdd({ id: 'act:pet_pack', n: 'Open the pack animal\'s pack', cat: 'Pets', tgt: 'the selected pack animal', kind: 'targeted', desc: 'Open the pack of the pack animal you have selected.', icon: { glyph: 'Pack' }, bar: { k: 'act', id: 'pet_pack' }, own: true, run: () => ONW ? (ONW.pets ? owPackAct('beastopen', {}) : actNoOnline('Pack animals')) : (ACT.beastopen ? ACT.beastopen({}) : null) });
  return ACTC.list;
}
function actionList() { const k = P ? String(P.charId || P.name) : ''; if (!ACTC.list || ACTC.sig !== k) { ACTC.sig = k; actBuild(); } return ACTC.list; }
const actionOf = id => { actionList(); return ACTC.byId.get(id) || null; };
const actionOfBar = s => { if (!s) return null; actionList(); return ACTC.byBar.get(s.k + ':' + s.id) || null; };
/* why an action cannot be used right now ('' when it can): shown on the bar and in the picker; pressing still explains */
function actionAvail(id) {
  const a = actionOf(id); if (!a || !P) return 'Unknown action.';
  if (P.ghost && !/^ui:/.test(id) && id !== 'act:interact') return 'Ghosts cannot do that.';
  if (a.spell) { let k = true; try { k = knownSpells().has(a.spell); } catch (_) { } if (!k) return 'Not in your spellbook.'; const sp = SF.SPELL[a.spell]; if (sp && P.mana < sp.mp) return 'Not enough mana.'; return ''; }
  if (a.item) { if (!SF.count(P.pack, a.item)) return 'You have none.'; if (ONW && !ONW.items) return 'Not available on this server.'; return ''; }
  if (a.kind === 'station') { if (ONW && !ONW.craft) return 'Not available on this server.'; return nearestStation(actStations(a.skill)) ? '' : 'Needs ' + actStations(a.skill).map(k => ACT_STN_N[k] || k).join(' or ') + ' beside you.'; }
  if (a.kind === 'gather') { if (ONW && !ONW.gather) return 'Not available on this server.'; const g = ACT_GATHER.find(x => x[0] === a.skill); if (g[2] && !actHas(g[2])) return 'Needs a ' + SF.ITEMS[g[2]].n.toLowerCase() + '.'; return ''; }
  if (a.avail) return a.avail();   // an action that knows its own reason (gear sets and restocking, src/loadout.js)
  if (/^act:pet_/.test(id)) return actPetsHere() ? '' : 'You have no pets here.';
  if (id === 'act:firstaid' || id === 'act:bandother') return SF.count(P.pack, 'bandage') ? '' : 'You have no bandages.';
  if (a.abil && a.cd && P.cdA && P.cdA[a.abil] > GT) return 'Ready in ' + Math.ceil(P.cdA[a.abil] - GT) + ' s.';
  return '';
}
/* every skill: the actions that use it, or why it has none (passive) — the coverage matrix and its test read this */
function actSkillCover() {
  const out = {};
  for (const k of Object.keys(SF.SKILL)) {
    const ids = [], ab = typeof SKILL_ABIL !== 'undefined' ? SKILL_ABIL[k] : null, add = id => { if (actionOf(id) && !ids.includes(id)) ids.push(id); };
    if (ab) add('act:' + ab); add('act:craft_' + k); add('act:gather_' + k);
    if (k === 'mining') add('act:smelt'); if (k === 'healing') { add('act:firstaid'); add('act:bandother'); } if (k === 'magery') add('ui:spells'); if (k === 'meditation') add('act:meditate');
    out[k] = { n: SF.SKILL[k].n, ids, passive: ACT_PASSIVE[k] || null };
  }
  return out;
}
/* the action itself: what a key, a pad button and a hotbar slot reach for the catalogue's own entries */
function actRun(a) {
  if (a.run) return a.run();
  if (a.win) return inputUi('ui:' + a.win, a.win);
  if (!a.abil) return null;
  if (!ONW) return ABIL[a.abil] ? ABIL[a.abil].fn() : null;   // offline: the ability's own function, as its Use button
  /* online: abilities the online hotbar did not route yet, through the same calls as their buttons (src/online.js click capture) */
  if (a.abil === 'draw' || a.abil === 'scribe') { if (!ONW.craft) return actNoOnline(a.n); if (a.abil === 'scribe') SF.SK.addInscription(); return openCraft(a.abil === 'scribe' ? 'scribe' : 'map'); }
  if (a.abil === 'poison') return ONW.items ? ABIL.poison.fn() : actNoOnline(a.n);
  return null;
}
/* ---- hooks ---- */
{ const base = kbDefs; kbDefs = function () {
  const out = base.apply(this, arguments), have = new Set(out.map(d => d[0])), add = [];
  try { for (const a of actionList()) if (!have.has(a.id) && !/^spell:/.test(a.id)) add.push([a.id, a.n, null, a.cat, false, null]); } catch (_) { }
  add.sort((x, y) => ACT_CATS.indexOf(x[3]) - ACT_CATS.indexOf(y[3]));
  return out.concat(add);
}; }
{ const base = inputOffline; inputOffline = function (id) { const a = actionOf(id); if (a && a.own && !(SCREEN && a.win !== 'map')) return actRun(a); return base.apply(this, arguments); }; }
{ const base = inputOnline; inputOnline = function (id) { const a = actionOf(id); if (a && a.own && !(SCREEN && a.win !== 'map')) return actRun(a); return base.apply(this, arguments); }; }
/* a hotbar slot: the new act entries (and windows) through the catalogue; everything else as before */
function actBarRun(s) {
  if (!s || s.k !== 'act') return false; const a = actionOfBar(s); if (!a) return false;
  if (a.win) { inputUi(a.id, a.win); return true; }
  if (a.own && a.id !== 'act:firstaid') { actRun(a); return true; }
  if (a.targ || /^act:(arm|war|cycle|interact|ride|firstaid)$/.test(a.id)) { (ONW ? inputOnline : inputOffline)(a.id); return true; }
  return false;
}
{ const base = useEntry; useEntry = function (s) { if (actBarRun(s)) return; return base.apply(this, arguments); }; }
{ const base = owRunEntry; owRunEntry = function (s) { if (actBarRun(s)) return; return base.apply(this, arguments); }; }
/* the bottom bar's slot description, when the bar is in the build: names, descriptions and icons for the catalogue's entries */
function actIconGlyph(n) { return String(n || '?').replace(/^(Pets|Use|Eat): /, '').replace(/\b(the|of|a|an|and|or|your|my)\b/gi, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase(); }
if (typeof abInfo === 'function') { const base = abInfo; abInfo = function (s) {   // eslint-disable-line no-func-assign
  const o = base.apply(this, arguments), a = s && s.k === 'act' ? actionOfBar(s) : null; if (!o || !a || (ABIL[s.id] && !a.own)) return o;
  o.name = a.n; o.desc = a.desc || o.desc; if (a.icon && a.icon.item && SF.ITEMS[a.icon.item]) o.iconItem = a.icon.item; o.icon = actIconGlyph(a.n);
  const why = actionAvail(a.id); if (why && a.kind !== 'window' && !o.flags.includes('missing')) o.flags.push('missing'); if (why) o.sub = why;
  return o;
}; }
/* the bottom bar's picker, when the bar is in the build: every catalogue action it did not list yet, by category (spells stay the
   bar's own list: the ones in your book) */
if (typeof abChoices === 'function') { const base = abChoices; abChoices = function () {   // eslint-disable-line no-func-assign
  const out = base.apply(this, arguments), seen = new Set(out.map(c => c.k + ':' + c.id)), add = [];
  try { for (const a of actionList()) { if (a.spell) continue; const k = a.bar.k + ':' + a.bar.id; if (seen.has(k)) continue; seen.add(k); add.push({ g: a.cat, k: a.bar.k, id: a.bar.id, n: a.n, s: actionAvail(a.id) ? 'not now' : '' }); } } catch (_) { }
  add.sort((x, y) => ACT_CATS.indexOf(x.g) - ACT_CATS.indexOf(y.g));
  return out.concat(add);
}; }
if (window.__SF) Object.assign(window.__SF, { ACTC, actionList, actionOf, actionOfBar, actionAvail, actBuild, ACT_PASSIVE, kbDefs, actSkillCover, actBarChoices: () => typeof abChoices === 'function' ? abChoices() : null,
  actReset: () => { PICKT = null; AIM = null; }, actState: () => ({ panel: $('#panel') && !$('#panel').hidden ? PANEL : null, cui: CUI && PANEL === 'craft' ? { st: CUI.st, cat: CUI.cat } : null, task: P && P.task ? P.task.kind : null, pick: !!PICKT, prep: P && P.prep ? P.prep.sp.id : null, held: P && P.held ? P.held.sp.id : null }) });
