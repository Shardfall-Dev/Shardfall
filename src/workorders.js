<script>
/* Shardfall work orders (SBX-3, docs/design/WORK_ORDERS.md). Pure, renderer-free, network-free. Extends the rules module (SF) with
   SF.WORK. The same file is evaluated by the server (shared/game-rules-adapter.js), so offline and online follow one set of rules.
   An idea from after the old era, under our own name (owner decision 2026-12-13, docs/STANDING_DECISIONS.md).

   A keeper who works a craft (smiths and armourers, tailors and tanners, carpenters and joiners' workshops) has work for a crafter:
     · once an hour per craft (SLOT_MS) the keeper offers one order, worked out from the crafter, the craft and the hour, so the
       page and the server see the same offer and nothing has to be stored to show it. Taking it puts a work order in the backpack:
       a plain item (`work_order`, the order in its `wo` property) that can be carried, traded, stolen or looted like a bank note;
     · a small order asks for one kind of piece (5, 10 or 15 of it), a large order for a set (three to six kinds, 5 or 10 of each).
       Either may ask for exceptional pieces or for a material (a coloured metal, a better wood), never for dragon scale;
     · only pieces a crafter made count (origin 'crafted'), at full condition, not magic, never starter gear, so bought or looted
       goods cannot be turned in. "Hand in" at any keeper of the craft takes what fits from the backpack; partial orders keep their
       count on the item;
     · a complete order is paid out of the keeper's purse (owner decision D-03: a keeper pays only what it holds; if the purse is
       short the order waits in the backpack until it refills) and gives one reward item: materials, a fine tool with more uses, a
       rare dye or a dye tub already holding one. Nothing gives a stat or a bonus to fighting.
   The pay is half the shop price of the pieces, more for exceptional, material and large orders, never above PAY_MAX (1,000, owner 2027-01-01,
   before 600): what a fresh purse holds online. Offline a fresh purse holds 600 (SIM.MKT_CFG.purse) and never refills past it, so the page
   pays no more there (W.payMax, workorders-ui.js). The purse refill (150 gold an hour a shop) stays the only place shop gold is made. */
(function (root) {
const SF = root.SF; if (!SF || !SF.RECIPES || !SF.DYE) return;

const W = { SLOT_MS: 3600000, PAY_MAX: 1000, PAY_MIN: 10, SMALL_Q: [5, 10, 15], LARGE_Q: [5, 10], LARGE_FROM: 40, LARGE_CHANCE: .25,
  EXC_FROM: 50, MAT_FROM: 65, MAT_CHANCE: .35, LINES_MAX: 6, UPGRADE: .15, TOOL_USES: 300 };
/* the crafts that hand out work, the keepers (roles) who give it, and the tool a fine one is */
W.CRAFTS = {
  smith:     { n: 'Smith', skill: 'blacksmithy', roles: ['smith', 'armourer', 'weaponsmith'], tool: 'tongs' },
  tailor:    { n: 'Tailor', skill: 'tailoring', roles: ['tailor', 'tanner'], tool: 'sewkit' },
  carpenter: { n: 'Carpenter', skill: 'carpentry', roles: ['carpenter', 'workshop'], tool: 'knife' } };
W.CRAFT_IDS = Object.keys(W.CRAFTS);
W.craftOf = role => { for (const c of W.CRAFT_IDS) if (W.CRAFTS[c].roles.includes(role)) return c; return null; };
/* the sets a large order asks for (every kind in a set is a recipe of that craft) */
W.SETS = {
  smith: { ringmail: ['ringmail_gloves', 'ringmail_sleeves', 'ringmail_leggings', 'ringmail_tunic'], chain: ['chain_coif', 'chain_leggings', 'chain_tunic'],
    plate: ['plate_gorget', 'plate_gauntlets', 'plate_arms', 'plate_leggings', 'plate_chest', 'plate_helm'], helms: ['bascinet', 'open_helm', 'norse_helm', 'closed_helm', 'great_helm'],
    shields: ['metal_shield', 'kite_shield', 'heater_shield'], blades: ['dagger', 'sword', 'broadsword', 'katana', 'scimitar', 'cutlass'],
    axes: ['axe', 'doubleaxe', 'twohandedaxe', 'executionersaxe', 'largebattleaxe'], polearms: ['shortspear', 'warfork', 'pike', 'bardiche', 'lance'],
    maces: ['scepter', 'hammerpick', 'maul', 'warmace', 'tetsubo'] },
  tailor: { leather: ['leather_cap', 'leather_gloves', 'leather_gorget', 'leather_sleeves', 'leather_leggings', 'leather_tunic'],
    studded: ['studded_gorget', 'studded_gloves', 'studded_sleeves', 'studded_leggings', 'studded_tunic'], bone: ['bone_helm', 'bone_gloves', 'bone_arms', 'bone_legs', 'bone_chest'] },
  carpenter: { staves: ['club', 'gnarledstaff', 'quarterstaff', 'blackstaff'], shields: ['buckler', 'wooden_shield'] } };
W.SET_NAMES = { ringmail: 'ringmail', chain: 'chainmail', plate: 'plate', helms: 'helm', shields: 'shield', blades: 'blade', axes: 'axe', polearms: 'polearm', maces: 'mace',
  leather: 'leather', studded: 'studded leather', bone: 'bone', staves: 'staff' };
/* rare cloth dyes, given only for work: dark enough to stay clothing, as the shop palette (SF.DYE.HUES), never sold by a keeper */
W.RARE_HUES = [['ember', 'Ember red', '#8c2f22'], ['midnight', 'Midnight blue', '#2a3264'], ['forest', 'Deep forest', '#2e5634'], ['gilt', 'Old gold', '#a5832c'], ['dusk', 'Dusk violet', '#563a6a']];
for (const [id, n, hex] of W.RARE_HUES) { SF.DYE.HUE[id] = { id, n, hex, rare: true }; SF.ITEMS[SF.DYE.POT + id] = { id: SF.DYE.POT + id, n: n + ' dye (rare)', kg: .3, stack: 1, cat: 'cloth', trade: true, nosell: true, icon: 'vial' }; }
{ const hn = SF.DYE.hueNameOf; SF.DYE.hueNameOf = it => { const h = SF.DYE.dyeOf(it), f = h && W.RARE_HUES.find(x => x[2] === h); return f ? f[1] : hn(it); }; }
/* the order itself: a plain item, never sold to a keeper, with no shop price */
SF.ITEMS.work_order = { id: 'work_order', n: 'Work order', kg: .01, cat: 'scroll', trade: true, nosell: true, icon: 'blankscroll' };

/* the pieces a craft's orders may ask for: its recipes that make a piece with quality (weapons, armour, shields), not dragon scale */
W.items = c => { const C = W.CRAFTS[c]; if (!C) return []; const out = [];
  for (const r of SF.RECIPES) { const d = SF.ITEMS[r.out]; if (r.skill !== C.skill || r.out !== r.id || !d || !SF.QUALITY_CATS[d.cat] || d.stack || d.fam === 'dragon' || out.includes(r.out)) continue; out.push(r.out); }
  return out; };
const ITEMS = {}; for (const c of W.CRAFT_IDS) ITEMS[c] = new Set(W.items(c));
W.recipe = id => SF.RECIPE[id] || null;
/* the materials an order may ask for, for a piece made of metal or wood: coloured metals and better woods (no mithril, no rare woods) */
W.mats = id => { const r = W.recipe(id); if (!r) return [];
  if (r.prim === 'metal') return SF.METALS.slice(1).map(m => m[0]).filter(m => m !== 'mithril');
  if (r.prim === 'wood') return ['oak', 'ash', 'yew']; return []; };
W.matGate = (id, m) => { const r = W.recipe(id); return r && m ? SF.workGate(r, m) : 0; };
const rank = m => { const i = SF.METALS.findIndex(x => x[0] === m); if (i >= 0) return i; const j = SF.WOODS.findIndex(x => x[0] === m); return j >= 0 ? j : 0; };

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/* a small seeded stream (mulberry32): the same offer for the same crafter, craft and hour everywhere */
W.stream = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
W.slot = now => Math.floor(now / W.SLOT_MS);
const pick = (rng, a) => a[Math.floor(rng() * a.length) % a.length];

/* the order a keeper of craft c offers a crafter (who: what tells crafters apart: the character id online, the name offline) with skill
   `sk` (whole points) in the hour of `now`; null when the crafter cannot make any piece of the craft yet */
W.offer = (who, c, sk, now) => {
  const C = typeof c === 'string' && Object.hasOwn(W.CRAFTS, c) ? W.CRAFTS[c] : null; if (!C || !Number.isFinite(sk)) return null;
  const slot = W.slot(now), rng = W.stream(hash(String(who) + '|' + c + '|' + slot)), can = [...ITEMS[c]].filter(id => W.recipe(id).min <= sk);
  if (!can.length) return null;
  let x = sk >= W.EXC_FROM && rng() < Math.min(.6, (sk - W.EXC_FROM) / 80) ? 1 : 0;
  let lines, set = null, q;
  const sets = sk >= W.LARGE_FROM ? Object.keys(W.SETS[c]).filter(s => W.SETS[c][s].filter(id => ITEMS[c].has(id) && W.recipe(id).min <= sk).length >= Math.min(3, W.SETS[c][s].length)) : [];
  if (sets.length && rng() < W.LARGE_CHANCE) { set = pick(rng, sets); lines = W.SETS[c][set].filter(id => ITEMS[c].has(id) && W.recipe(id).min <= sk); q = pick(rng, W.LARGE_Q); }
  else { const top = can.filter(id => W.recipe(id).min >= sk - 40), from = top.length ? top : can; lines = [pick(rng, from)]; q = pick(rng, W.SMALL_Q); }
  /* a material only when every piece of the order can be made of it at this skill */
  let m = null;
  if (sk >= W.MAT_FROM && rng() < W.MAT_CHANCE) { const all = W.mats(lines[0]).filter(mm => lines.every(id => W.mats(id).includes(mm) && W.matGate(id, mm) <= sk));
    if (all.length) { m = pick(rng, all); if (m === 'valorite' && rng() < .75) m = all.length > 1 ? all[all.length - 2] : m; } }
  /* an exceptional order only for pieces this crafter can make exceptional (SF.craftPlan: no chance until skill passes the piece's minimum or the metal's gate by 10, or at 100) */
  if (x && sk < 100 && !lines.every(id => sk - Math.max(W.recipe(id).min, W.matGate(id, m)) > 10)) x = 0;
  const o = { v: 1, c, k: set ? 'l' : 's', set, q, x, m, slot, lines: lines.map(i => ({ i, h: 0 })) };
  return Object.assign(o, { pay: W.pay(o), name: W.title(o) });
};
/* the gold a complete order pays; payMax: the most one pays where this runs (a page playing alone sets its own) */
W.payMax = () => W.PAY_MAX;
W.pay = o => { let g = 0; for (const l of o.lines) g += o.q * ((SF.basePrice ? SF.basePrice(l.i) : SF.PRICES[l.i]) || 1) * .5;   // CRAFT-16a: from the hand price (pay unchanged)
  g *= (o.x ? 1.5 : 1) * (o.m ? 1 + .15 * rank(o.m) : 1) * (o.k === 'l' ? 1.25 : 1);
  return Math.max(W.PAY_MIN, Math.min(W.payMax(), Math.round(g / 5) * 5)); };
const pieceName = (id, m) => { const d = SF.ITEMS[id]; return ((m ? SF.matName(m) + ' ' : '') + (d.base || d.n)).toLowerCase(); };
W.title = o => o.k === 'l' ? `${W.CRAFTS[o.c].n}'s large order: ${o.x ? 'exceptional ' : ''}${o.m ? SF.matName(o.m) + ' ' : ''}${W.SET_NAMES[o.set] || o.set} set, ${o.q} of each of ${o.lines.length}`
  : `${W.CRAFTS[o.c].n}'s order: ${o.q} × ${o.x ? 'exceptional ' : ''}${pieceName(o.lines[0].i, o.m)}`;
W.made = o => o.lines.reduce((a, l) => a + l.h, 0);
W.need = o => o.lines.length * o.q;
W.done = o => o.lines.every(l => l.h >= o.q);

/* an order read back from an item (a saved row or a traded one may hold anything): checked whole, or null */
W.read = it => {
  const o = it && it.id === 'work_order' ? it.wo : null; if (!o || typeof o !== 'object' || o.v !== 1 || typeof o.c !== 'string' || !Object.hasOwn(W.CRAFTS, o.c) || (o.k !== 's' && o.k !== 'l')) return null;
  if (!(o.x === 0 || o.x === 1) || !Number.isSafeInteger(o.slot) || !Array.isArray(o.lines) || !o.lines.length || o.lines.length > W.LINES_MAX) return null;
  if (!(o.k === 's' ? W.SMALL_Q : W.LARGE_Q).includes(o.q)) return null;
  if (o.k === 's' ? o.lines.length !== 1 || o.set !== null : !(typeof o.set === 'string' && Object.hasOwn(W.SETS[o.c], o.set))) return null;
  /* the generator never makes a large order of fewer than min(3, the set's size) pieces */
  if (o.k === 'l' && o.lines.length < Math.min(3, W.SETS[o.c][o.set].length)) return null;
  const seen = new Set();
  for (const l of o.lines) { if (!l || typeof l.i !== 'string' || !ITEMS[o.c].has(l.i) || seen.has(l.i) || !Number.isSafeInteger(l.h) || l.h < 0 || l.h > o.q) return null; seen.add(l.i);
    if (o.k === 'l' && !W.SETS[o.c][o.set].includes(l.i)) return null; }
  if (o.m !== null && !(typeof o.m === 'string' && o.lines.every(l => W.mats(l.i).includes(o.m)))) return null;
  return o;
};
/* the item for a taken offer */
W.make = o => SF.newItem('work_order', 1, { wo: { v: 1, c: o.c, k: o.k, set: o.set, q: o.q, x: o.x, m: o.m, slot: o.slot, lines: o.lines.map(l => ({ i: l.i, h: 0 })) } });
{ const base = SF.itemName; SF.itemName = it => { if (!it || it.id !== 'work_order') return base(it); const o = W.read(it); return o ? W.title(o) + ` (${W.made(o)}/${W.need(o)})` : 'Work order (spoilt)'; }; }

/* does a piece fit an order's line? made by a crafter, at full condition, of the asked quality and material, plain */
W.fits = (o, l, it) => !!it && it.id === l.i && it.qty === 1 && it.origin === 'crafted' && !it.starter && !it.magic && !it.charm && !it.blessed && !it.ench
  && (it.cond === undefined || it.cond >= (it.maxc === undefined ? 100 : it.maxc)) && (!o.x || it.quality === 'exceptional') && (!o.m || SF.matOf(it) === o.m);
/* what may be handed in from a container now: [{ it, l }] */
W.fitting = (o, c) => { const out = [], left = new Map(o.lines.map(l => [l.i, o.q - l.h]));
  for (const it of c.items) { const l = o.lines.find(x => x.i === it.id); if (!l || !(left.get(l.i) > 0) || !W.fits(o, l, it)) continue; out.push({ it, l }); left.set(l.i, left.get(l.i) - 1); }
  return out; };

/* the reward tables: one item per complete order, from the order's tier (0 small plain … 4 large, exceptional and of a material);
   a slice of orders steps one tier up. [item id, quantity, extra properties] */
const tub = col => ['dye_tub', 1, { col, uses: SF.DYE.TUB_USES }], pot = (h, n) => [SF.DYE.POT + h, n || 1];
const fine = t => [t, 1, { uses: W.TOOL_USES, maxu: W.TOOL_USES, fine: 1 }];   // CRAFT-04: a fine tool knows its maximum (sells pro rata of 300, not 100)
W.REWARDS = {
  smith: [[fine('tongs'), ['repairkit', 1], ['ingot_dull_copper', 10]],
    [['ingot_dull_copper', 15], ['ingot_shadow_iron', 15], ['ingot_copper', 15], fine('tongs')],
    [['ingot_bronze', 15], ['ingot_golden', 12], pot('ember', 2), ['repairkit', 3]],
    [['ingot_agapite', 12], ['ingot_verite', 10], tub('ember'), pot('gilt', 2)],
    [['ingot_valorite', 8], ['ingot_verite', 20], tub('gilt'), tub('midnight')]],
  tailor: [[fine('sewkit'), ['cloth', 30], ['hide_thick', 10]],
    [['silk', 15], ['hide_wolf', 10], pot('midnight'), fine('sewkit')],
    [['hide_spined', 10], ['hide_horned', 8], pot('dusk', 2), pot('forest', 2)],
    [['hide_troll', 8], ['hide_barbed', 8], tub('dusk'), tub('midnight')],
    [['hide_dragon', 6], tub('ember'), tub('gilt'), tub('forest')]],
  carpenter: [[fine('knife'), ['pine', 40], ['repairkit', 1]],
    [[SF.logId('oak'), 15], [SF.logId('ash'), 15], pot('forest'), fine('knife')],
    [[SF.logId('yew'), 12], pot('forest', 2), pot('dusk', 2), ['repairkit', 2]],
    [[SF.logId('heartwood'), 8], [SF.logId('bloodwood'), 8], tub('forest')],
    [[SF.logId('frostwood'), 10], tub('dusk'), tub('gilt')]] };
W.tier = o => Math.min(4, (o.k === 'l' ? 2 : 0) + (o.x ? 1 : 0) + (o.m ? 1 : 0));
W.rewardOf = (o, rng) => { const T = W.REWARDS[o.c]; let t = W.tier(o); if (t < 4 && rng() < W.UPGRADE) t++; const [id, n, extra] = pick(rng, T[t]);
  return SF.ITEMS[id].stack ? SF.newItem(id, n) : SF.newItem(id, 1, Object.assign({}, extra || {})); };
W.rewardName = it => it.id === 'dye_tub' && SF.DYE.tubHue(it) ? `a dye tub of ${SF.DYE.tubHue(it).n}` : it.fine ? `fine ${SF.ITEMS[it.id].n.toLowerCase()} (${it.uses} uses)` : `${it.qty > 1 ? it.qty + ' × ' : ''}${SF.itemName(it)}`;

/* taking the hour's offer. taken: the slot this crafter last took for this craft (or undefined). Returns { ok, item } or { ok: false, reason } */
W.takeRefusal = (o, taken, now) => {
  if (!o) return 'I have no work you could do yet. Come back when your hands are surer.';
  if (taken === W.slot(now)) { const m = Math.max(1, Math.ceil(((W.slot(now) + 1) * W.SLOT_MS - now) / 60000)); return `I have given you this hour's work. Come back in ${m} minute${m === 1 ? '' : 's'}.`; }
  return null;
};
W.take = (pack, o, cap) => { const it = W.make(o), r = SF.addItem(pack, it, cap); return r.ok ? { ok: true, item: it } : { ok: false, reason: 'Your pack has no room for the order.' }; };

/* hand in at a keeper of the order's craft: take what fits from the pack and count it on the order; when the order is complete and
   the purse covers the pay (purse: the gold the keeper holds, or null where keepers have no purse), pay it, give the reward and
   take the order. All or nothing: a reward that does not fit the pack puts everything back.
   Returns { ok, handed: [{ id, sid, uid }], done, paid, gold, reward, short } or { ok: false, reason } */
W.handIn = (pack, order, c, purse, rng, cap) => {
  const o = W.read(order); if (!o) return { ok: false, reason: 'That order is spoilt. No keeper will honour it.' };
  if (o.c !== c) return { ok: false, reason: `That is ${W.CRAFTS[o.c].n.toLowerCase()}'s work. Take it to one.` };
  if (pack.items.indexOf(order) < 0) return { ok: false, reason: 'That order is not in your pack.' };
  const items0 = pack.items.slice(), qty0 = items0.map(it => it.qty), wo0 = JSON.parse(JSON.stringify(order.wo));
  const undo = () => { pack.items.length = 0; items0.forEach((it, i) => { it.qty = qty0[i]; pack.items.push(it); }); order.wo = wo0; pack.ver++; };
  const fit = W.fitting(o, pack), handed = [];
  for (const { it, l } of fit) { const i = pack.items.indexOf(it); if (i < 0) continue; pack.items.splice(i, 1); l.h++; handed.push({ id: it.id, sid: it.sid, uid: it.uid }); }
  if (handed.length) pack.ver++;
  if (!W.done(o)) return handed.length ? { ok: true, handed, done: false } : { ok: false, reason: 'Nothing in your pack fits that order. Only pieces a crafter made, unworn and plain, will do.' };
  const gold = W.pay(o);
  if (purse !== null && purse !== undefined && purse < gold) return { ok: true, handed, done: true, paid: false, short: true };
  const i = pack.items.indexOf(order); pack.items.splice(i, 1);
  const reward = W.rewardOf(o, rng), r1 = SF.addItem(pack, reward, cap), r2 = r1.ok ? SF.addItem(pack, SF.newItem('gold', gold), cap) : r1;
  if (!r1.ok || !r2.ok) { undo(); return { ok: false, reason: 'Make room in your pack for the reward first.' }; }
  pack.ver++; return { ok: true, handed, done: true, paid: true, gold, reward, order: { id: 'work_order', sid: order.sid, uid: order.uid } };
};
W.LINES = { take: 'Here. Bring it to any of my trade when it is done.', part: 'Good work. Bring the rest when you have it.', paid: 'Well made, every piece. Your pay, and something for your trouble.',
  short: 'Fine work, but my purse is light today. Keep the order and come back when I have sold some.' };
SF.WORK = W;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
